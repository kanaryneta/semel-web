/**
 * Reading and saving the school's data (see src/lib/sync.ts for the shape).
 * Every read is filtered, and every change checked, by the person's permissions (access.ts).
 */
import { PREF_KEYS, DISPLAY_KEYS, SCHOOL_KEYS, apply, safePath, type Op, type Patch, type Snapshot } from '../src/lib/sync';
import type { StudentRecord } from '../src/types';
import { accessFor, type Access } from './access';
import { prisma } from './db';
import type { Prisma } from './generated/prisma/client';
import { PREFIX } from './files';
import { SCHOOL, ensureSeeded } from './school';

export { Denied } from './access';

/** Changes saved a moment before "since" may still have been on their way: ask a little back. */
const OVERLAP_MS = 15_000;

const asJson = (x: unknown) => x as Prisma.InputJsonValue;
const pick = (o: Record<string, unknown>, keys: readonly string[]) => Object.fromEntries(keys.filter((k) => k in o).map((k) => [k, o[k]]));

/** The school and every student's file as they are now, and the person's permissions over them. */
async function current(tz: string) {
  await ensureSeeded();
  const [school, files] = await Promise.all([
    prisma.schoolDoc.findUniqueOrThrow({ where: { school: SCHOOL } }),
    prisma.studentFile.findMany({ where: { school: SCHOOL }, orderBy: { sid: 'asc' } }),
  ]);
  const recs: StudentRecord[] = [];
  files.forEach((f) => { recs[f.sid] = f.data as unknown as StudentRecord; });
  const data = school.data as Record<string, unknown>;
  return { school, data, files, recs, access: accessFor(data, recs, tz) };
}

/** This person's permissions, with the school's data as it is now. */
export async function accessOf(tz: string): Promise<Access> {
  return (await current(tz)).access;
}

const recsFor =(access: Access, rows: { sid: number; data: unknown }[]) =>
  Object.fromEntries(rows.map((r) => [String(r.sid), access.recFor(r.sid, r.data as StudentRecord)]));

/** Everything this person may see, or (with `since`) what changed since then. */
export async function load(tz: string, since: Date | null): Promise<Snapshot> {
  const now = new Date();
  const [{ school, data, files, access }, prefs] = await Promise.all([current(tz), since ? null : prisma.prefs.findUnique({ where: { tz } })]);
  const after = since && new Date(since.getTime() - OVERLAP_MS);
  // when the school changed (an assignment, the list), what she may see may have changed too: send every file again
  const schoolChanged = !after || school.updatedAt > after;
  const rows = schoolChanged ? files : files.filter((f) => f.updatedAt > after);
  return {
    now: now.toISOString(),
    me: tz,
    ...(schoolChanged && { school: pick(access.schoolFor(data), SCHOOL_KEYS) }),
    ...(rows.length && { recs: recsFor(access, rows) }),
    ...(!since && { prefs: (prefs?.data as Record<string, unknown>) ?? {} }),
    ...(process.env.SEMEL_DEMO === '1' && { demo: true }),
    ...(!since && { files: PREFIX }),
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
 * (with what others changed meanwhile, as she may see them), for the app to take in.
 * A change she may not make refuses the whole patch (Denied).
 */
export async function save(tz: string, patch: Patch): Promise<Pick<Snapshot, 'now' | 'school' | 'recs'>> {
  const { access } = await current(tz);
  return prisma.$transaction(async (tx) => {
    const out: Pick<Snapshot, 'now' | 'school' | 'recs'> = { now: new Date().toISOString() };

    if (patch.school && Object.keys(patch.school).length) {
      const [row] = await tx.$queryRaw<{ data: Record<string, unknown> }[]>`SELECT data FROM "SchoolDoc" WHERE school = ${SCHOOL} FOR UPDATE`;
      const cur = row?.data ?? {};
      // the yearly move up runs once: if someone else already moved the school up, this browser is behind
      const next = patch.school.school as { year?: number } | undefined;
      const was = cur.school as { year?: number } | undefined;
      if (next?.year !== undefined && was?.year !== undefined) {
        // the move up (it always writes `rolled`) goes to a later year; any other change (the filling deadline) keeps the year
        const movesUp = 'rolled' in patch.school;
        if (movesUp ? next.year <= was.year : next.year !== was.year) throw new Conflict('year');
      }
      const data = { ...cur, ...access.checkSchool(cur, patch.school) };
      await tx.schoolDoc.update({ where: { school: SCHOOL }, data: { data: asJson(data), version: { increment: 1 }, updatedBy: tz } });
      // people taken off the staff: their password, sign-ins and notifications to the phone go too (if she comes back, she gets a new temporary password)
      if ('users' in patch.school) {
        const now = new Set(((data.users as { tz: string }[] | undefined) ?? []).map((u) => u.tz));
        const gone = ((cur.users as { tz: string }[] | undefined) ?? []).map((u) => u.tz).filter((t) => !now.has(t));
        if (gone.length) {
          await tx.account.deleteMany({ where: { tz: { in: gone } } });
          await tx.pushSub.deleteMany({ where: { tz: { in: gone } } });
          await tx.auditLog.createMany({ data: gone.map((t) => ({ tz, action: 'staff-removed', target: `staff:${t}` })) });
        }
      }
      out.school = pick(access.schoolFor(data), SCHOOL_KEYS);
    }

    const sids = Object.keys(patch.recs ?? {}).map(Number);
    if (sids.length) {
      const rows = await tx.$queryRaw<{ sid: number; data: Record<string, unknown> }[]>`
        SELECT sid, data FROM "StudentFile" WHERE school = ${SCHOOL} AND sid = ANY(${sids}::int[]) FOR UPDATE`;
      const have = new Map(rows.map((r) => [r.sid, r.data]));
      out.recs = {};
      for (const sid of sids) {
        const data = access.applyRec(sid, have.get(sid) ?? {}, patch.recs![String(sid)], apply);
        if (have.has(sid)) await tx.studentFile.update({ where: { school_sid: { school: SCHOOL, sid } }, data: { data: asJson(data), version: { increment: 1 }, updatedBy: tz } });
        else await tx.studentFile.create({ data: { school: SCHOOL, sid, data: asJson(data), updatedBy: tz } });
        out.recs[String(sid)] = access.recFor(sid, data as unknown as StudentRecord);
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
