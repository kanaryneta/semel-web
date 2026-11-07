/**
 * Reading and saving the school's data (see src/lib/sync.ts for the shape).
 *
 * Still to come: what each person may read and change is checked in the app only.
 * Until the server checks it too, only demo data may be kept here.
 */
import { PREF_KEYS, DISPLAY_KEYS, SCHOOL_KEYS, apply, safePath, type Op, type Patch, type Snapshot } from '../src/lib/sync';
import { prisma } from './db';
import type { Prisma } from './generated/prisma/client';
import { SCHOOL, ensureSeeded } from './school';

/** Changes saved a moment before "since" may still have been on their way: ask a little back. */
const OVERLAP_MS = 15_000;

const asJson = (x: unknown) => x as Prisma.InputJsonValue;
const pick = (o: Record<string, unknown>, keys: readonly string[]) => Object.fromEntries(keys.filter((k) => k in o).map((k) => [k, o[k]]));

/** Everything this person needs, or (with `since`) what changed since then. */
export async function load(tz: string, since: Date | null): Promise<Snapshot> {
  await ensureSeeded();
  const now = new Date();
  const after = since && new Date(since.getTime() - OVERLAP_MS);
  const [school, recs, prefs] = await Promise.all([
    prisma.schoolDoc.findFirst({ where: { school: SCHOOL, ...(after && { updatedAt: { gt: after } }) } }),
    prisma.studentFile.findMany({ where: { school: SCHOOL, ...(after && { updatedAt: { gt: after } }) }, orderBy: { sid: 'asc' } }),
    since ? null : prisma.prefs.findUnique({ where: { tz } }),
  ]);
  return {
    now: now.toISOString(),
    me: tz,
    ...(school && { school: pick(school.data as Record<string, unknown>, SCHOOL_KEYS) }),
    ...(recs.length && { recs: Object.fromEntries(recs.map((r) => [String(r.sid), r.data])) }),
    ...(!since && { prefs: (prefs?.data as Record<string, unknown>) ?? {} }),
    ...(process.env.SEMEL_DEMO === '1' && { demo: true }),
  };
}

export class Conflict extends Error {}
export class BadPatch extends Error {}

/** Checks the patch's shape: only known keys, sane paths, student numbers. */
export function checkPatch(x: unknown): Patch {
  if (typeof x !== 'object' || x === null) throw new BadPatch('no patch');
  const p = x as Patch;
  const okKeys = (o: unknown, keys: readonly string[]) => o === undefined || (typeof o === 'object' && o !== null && Object.keys(o).every((k) => keys.includes(k)));
  if (!okKeys(p.school, SCHOOL_KEYS) || !okKeys(p.prefs, [...PREF_KEYS, ...DISPLAY_KEYS])) throw new BadPatch('unknown key');
  if (p.recs !== undefined) {
    if (typeof p.recs !== 'object' || p.recs === null) throw new BadPatch('recs');
    for (const [sid, ops] of Object.entries(p.recs)) {
      if (!/^\d{1,5}$/.test(sid) || !Array.isArray(ops) || ops.length > 5000) throw new BadPatch('recs');
      if (!ops.every((o: Op) => safePath(o?.p) && (o.d === 1 || 'v' in o))) throw new BadPatch('op');
    }
  }
  return p;
}

/**
 * Saves a patch in one transaction, and returns the files and school data as they are now
 * (with what others changed meanwhile), for the app to take in.
 */
export async function save(tz: string, patch: Patch): Promise<Pick<Snapshot, 'now' | 'school' | 'recs'>> {
  await ensureSeeded();
  return prisma.$transaction(async (tx) => {
    const out: Pick<Snapshot, 'now' | 'school' | 'recs'> = { now: new Date().toISOString() };

    if (patch.school && Object.keys(patch.school).length) {
      const [row] = await tx.$queryRaw<{ data: Record<string, unknown> }[]>`SELECT data FROM "SchoolDoc" WHERE school = ${SCHOOL} FOR UPDATE`;
      const cur = row?.data ?? {};
      // the yearly move up runs once: if someone else already moved the school up, this browser is behind
      const next = patch.school.school as { year?: number } | undefined;
      const was = cur.school as { year?: number } | undefined;
      // (the school year changes only in the move up)
      if (next?.year !== undefined && was?.year !== undefined && next.year <= was.year) throw new Conflict('year');
      const data = { ...cur, ...patch.school };
      await tx.schoolDoc.update({ where: { school: SCHOOL }, data: { data: asJson(data), version: { increment: 1 }, updatedBy: tz } });
      out.school = pick(data, SCHOOL_KEYS);
    }

    const sids = Object.keys(patch.recs ?? {}).map(Number);
    if (sids.length) {
      const rows = await tx.$queryRaw<{ sid: number; data: Record<string, unknown> }[]>`
        SELECT sid, data FROM "StudentFile" WHERE school = ${SCHOOL} AND sid = ANY(${sids}::int[]) FOR UPDATE`;
      const have = new Map(rows.map((r) => [r.sid, r.data]));
      out.recs = {};
      for (const sid of sids) {
        const data = apply(have.get(sid) ?? {}, patch.recs![String(sid)]);
        if (have.has(sid)) await tx.studentFile.update({ where: { school_sid: { school: SCHOOL, sid } }, data: { data: asJson(data), version: { increment: 1 }, updatedBy: tz } });
        else await tx.studentFile.create({ data: { school: SCHOOL, sid, data: asJson(data), updatedBy: tz } });
        out.recs[String(sid)] = data;
      }
    }

    if (patch.prefs && Object.keys(patch.prefs).length) {
      const cur = (await tx.prefs.findUnique({ where: { tz } }))?.data as Record<string, unknown> | undefined;
      const data = { ...cur, ...patch.prefs };
      await tx.prefs.upsert({ where: { tz }, create: { tz, data: asJson(data) }, update: { data: asJson(data) } });
    }

    if (sids.length || patch.school) {
      const what = [...(patch.school ? [`school:${Object.keys(patch.school).join(',')}`] : []), ...(sids.length ? [`students:${sids.join(',')}`] : [])].join(' ');
      await tx.auditLog.create({ data: { tz, action: 'edit', target: what.slice(0, 500) } });
    }
    return out;
  }, { timeout: 30_000, maxWait: 10_000 });
}
