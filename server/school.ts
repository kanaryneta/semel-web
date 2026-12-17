/**
 * The school's data on the server: what it starts with (the demo school, for now), and who is on the staff.
 */
import type { User } from '../src/types';
import { BASE_SCHOOL, SEED_ASSIGN, SEED_MY_TAGS, SEED_REMOVED, SEED_SEMEL, SEED_USERS, applySchool } from '../src/config/demoSchool';
import { seed } from '../src/lib/seed';
import { prisma } from './db';
import type { Prisma } from './generated/prisma/client';

export const SCHOOL = 'main';

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const asJson = (x: unknown) => x as Prisma.InputJsonValue;

/** The demo school's start, as the app's freshData() makes it in the browser. */
function demoStart() {
  applySchool(BASE_SCHOOL);
  return {
    school: { school: clone(BASE_SCHOOL), users: clone(SEED_USERS), assign: clone(SEED_ASSIGN), semel: clone(SEED_SEMEL), removed: clone(SEED_REMOVED) },
    recs: seed(),
    prefs: Object.entries(SEED_MY_TAGS).map(([tz, myTags]) => ({ tz, data: { myTags } })),
  };
}

/** Puts the demo school in an empty database (does nothing when the school is already there). */
export async function ensureSeeded() {
  if (await prisma.schoolDoc.findUnique({ where: { school: SCHOOL }, select: { school: true } })) return;
  const d = demoStart();
  await prisma.$transaction([
    prisma.schoolDoc.createMany({ data: [{ school: SCHOOL, data: asJson(d.school) }], skipDuplicates: true }),
    prisma.studentFile.createMany({ data: d.recs.map((r, sid) => ({ school: SCHOOL, sid, data: asJson(r) })), skipDuplicates: true }),
    prisma.prefs.createMany({ data: d.prefs.map((p) => ({ tz: p.tz, data: asJson(p.data) })), skipDuplicates: true }),
  ]);
}

/** Back to the demo's start: the school, the files, everyone's settings and notifications to the phone. Sign-ins (passwords) stay. */
export async function resetDemo(tz: string) {
  const d = demoStart();
  await prisma.$transaction([
    prisma.studentFile.deleteMany({ where: { school: SCHOOL } }),
    prisma.prefs.deleteMany({}),
    prisma.pushSub.deleteMany({}),
    prisma.pushSent.deleteMany({}),
    prisma.schoolDoc.upsert({ where: { school: SCHOOL }, create: { school: SCHOOL, data: asJson(d.school), updatedBy: tz }, update: { data: asJson(d.school), version: { increment: 1 }, updatedBy: tz } }),
    prisma.studentFile.createMany({ data: d.recs.map((r, sid) => ({ school: SCHOOL, sid, data: asJson(r), updatedBy: tz })) }),
    prisma.prefs.createMany({ data: d.prefs.map((p) => ({ tz: p.tz, data: asJson(p.data) })) }),
  ]);
}

export async function schoolData(): Promise<Record<string, unknown>> {
  await ensureSeeded();
  const row = await prisma.schoolDoc.findUniqueOrThrow({ where: { school: SCHOOL } });
  return row.data as Record<string, unknown>;
}

/**
 * Changes the school's data on the server itself (not from an app's patch), in one transaction:
 * `change` gets the data as it is now and returns it changed, or null to leave it.
 * The version moves on, so every app takes the change in on its next sync.
 */
export async function changeSchool(change: (data: Record<string, unknown>) => Record<string, unknown> | null, by?: string) {
  await ensureSeeded();
  await prisma.$transaction(async (tx) => {
    const [row] = await tx.$queryRaw<{ data: Record<string, unknown> }[]>`SELECT data FROM "SchoolDoc" WHERE school = ${SCHOOL} FOR UPDATE`;
    const next = change(row?.data ?? {});
    if (next) await tx.schoolDoc.update({ where: { school: SCHOOL }, data: { data: asJson(next), version: { increment: 1 }, updatedBy: by ?? null } });
  });
}

/** The person on the school's staff list, or undefined (someone taken off the staff can't sign in). */
export function staffMember(school: Record<string, unknown>, tz: string): User | undefined {
  return ((school.users as User[] | undefined) ?? []).find((u) => u.tz === tz);
}
