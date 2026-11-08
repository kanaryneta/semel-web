/**
 * Taking in students' details from Mashov on the server (the rules are in src/lib/mashov.ts).
 * The plan is worked out again here, on the school's data as it is now, and saved in one transaction:
 * the details (the school's "pupils"), the new classes, and an empty file for each new student.
 */
import { BASE_SCHOOL, STUDENTS, applySchool, type Pupils, type School } from '../src/config/demoSchool';
import { emptyRec } from '../src/lib/logic';
import { planImport, summary, type PlanSummary, type PupilRow } from '../src/lib/mashov';
import { todayISO } from '../src/lib/util';
import { prisma } from './db';
import type { Prisma } from './generated/prisma/client';
import { SCHOOL, ensureSeeded } from './school';

const asJson = (x: unknown) => x as Prisma.InputJsonValue;

/** What the rows change; `save`: and saves it. */
export async function importPupils(tz: string, rows: PupilRow[], save: boolean): Promise<PlanSummary> {
  await ensureSeeded();
  return prisma.$transaction(async (tx) => {
    const [row] = save
      ? await tx.$queryRaw<{ data: Record<string, unknown> }[]>`SELECT data FROM "SchoolDoc" WHERE school = ${SCHOOL} FOR UPDATE`
      : await tx.$queryRaw<{ data: Record<string, unknown> }[]>`SELECT data FROM "SchoolDoc" WHERE school = ${SCHOOL}`;
    const data = row?.data ?? {};
    const school = (data.school as School | undefined) ?? BASE_SCHOOL;
    const pupils = (data.pupils as Pupils | undefined) ?? {};
    applySchool(school, pupils);
    const plan = planImport(rows, { students: STUDENTS, pupils, school, today: todayISO() });
    if (save && (plan.added.length || plan.updated.length)) {
      const next = { ...data, pupils: plan.pupils, school: { ...school, classes: plan.classes } };
      await tx.schoolDoc.update({ where: { school: SCHOOL }, data: { data: asJson(next), version: { increment: 1 }, updatedBy: tz } });
      if (plan.added.length) {
        await tx.studentFile.createMany({ data: plan.added.map((p) => ({ school: SCHOOL, sid: p.sid, data: asJson(emptyRec()), updatedBy: tz })), skipDuplicates: true });
      }
    }
    return summary(plan);
  }, { timeout: 30_000, maxWait: 10_000 });
}
