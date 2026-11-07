/**
 * A check of the setup code, against the development database only (semel_dev): `npx tsx --env-file=.env scripts/test-setup-code.ts`
 * The coordinator's account is put back as it was at the end (her sessions are signed out).
 */
import { setPassword } from '../server/accounts';
import { prisma } from '../server/db';
import { schoolData } from '../server/school';
import type { User } from '../src/types';

const CODE = '482910375612';

async function main() {
  if (!/semel_dev/.test(process.env.DATABASE_URL ?? '')) throw new Error('only on semel_dev');
  process.env.SEMEL_SETUP_CODE = CODE;
  const users = (await schoolData()).users as User[];
  const coord = users.find((u) => u.role === 'hachala')!;
  const teacher = users.find((u) => u.role === 'english')!;
  const saved = await prisma.account.findUnique({ where: { tz: coord.tz } });
  const savedTeacher = await prisma.account.findUnique({ where: { tz: teacher.tz } });
  const check = (name: string, ok: boolean) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`); if (!ok) process.exitCode = 1; };
  try {
    // 1. the coordinator already has a password: the setup code does nothing
    check('closed while a coordinator has a password', !(await setPassword(coord.tz, CODE, 'Another-pass-1')).ok);

    // 2. a new database: nobody has a password
    await prisma.account.deleteMany({ where: { tz: coord.tz } });
    check('not for a teacher who is not the coordinator', !(await setPassword(teacher.tz, CODE, 'Teacher-pass-1')).ok);
    check('a wrong setup code is refused', !(await setPassword(coord.tz, '111111111111', 'Coord-pass-1')).ok);
    const failed = (await prisma.account.findUnique({ where: { tz: coord.tz } }))?.failed;
    check('the wrong try is counted', failed === 1);
    const r = await setPassword(coord.tz, CODE, 'Coord-pass-1');
    check('the coordinator sets a password with it', r.ok && 'setup' in r && !!r.setup);

    // 3. from now on it is closed
    check('closed after the first coordinator chose a password', !(await setPassword(coord.tz, CODE, 'Coord-pass-2')).ok);
  } finally {
    // put both accounts back as they were
    await prisma.account.deleteMany({ where: { tz: { in: [coord.tz, teacher.tz] } } });
    if (saved) await prisma.account.create({ data: { ...saved, failed: 0, lockedUntil: null } });
    if (savedTeacher) await prisma.account.create({ data: savedTeacher });
  }
}

main().finally(() => prisma.$disconnect());
