/**
 * A check of signing in, temporary passwords and the setup code, against the development database only (semel_dev):
 *   npx tsx --env-file=.env scripts/test-passwords.ts
 * The accounts it touches are put back as they were at the end (their sessions are signed out).
 */
import { changePassword, resetPassword, setPassword, signIn, tempProblem } from '../server/accounts';
import { prisma } from '../server/db';
import { schoolData } from '../server/school';
import type { User } from '../src/types';

const SETUP = '482910375612';
let failed = 0;
const check = (name: string, ok: boolean) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`); if (!ok) failed++; };

async function main() {
  if (!/semel_dev/.test(process.env.DATABASE_URL ?? '')) throw new Error('only on semel_dev');
  process.env.SEMEL_SETUP_CODE = SETUP;
  const users = (await schoolData()).users as User[];
  const coord = users.find((u) => u.role === 'hachala')!;
  const teacher = users.find((u) => u.role === 'english')!;
  const saved = await prisma.account.findMany({ where: { tz: { in: [coord.tz, teacher.tz] } } });
  try {
    // the coordinator makes up a temporary password
    check('temporary: 123456 is refused', !!tempProblem('123456', teacher.tz));
    check('temporary: the ID number is refused', !!tempProblem(teacher.tz, teacher.tz));
    check('temporary: aaaaaa is refused', !!tempProblem('aaaaaa', teacher.tz));
    check('temporary: shorter than 6 is refused', !!tempProblem('k7#q2', teacher.tz));
    check('temporary: "dana2026" is fine', tempProblem('dana2026', teacher.tz) === null);
    const r = await resetPassword(teacher.tz, 'dana2026');
    check('the coordinator resets the password', !('error' in r));

    // the teacher signs in with it, on the usual page
    const first = await signIn(teacher.tz, 'dana2026', teacher.name);
    check('signing in with it asks for a new password (no session yet)', !first.ok && 'mustChange' in first && first.mustChange === true);
    const wrong = await signIn(teacher.tz, 'dana2027', teacher.name);
    check('a wrong password is refused', !wrong.ok && !('mustChange' in wrong && wrong.mustChange));
    check('the new password can\'t be the temporary one', !(await setPassword(teacher.tz, 'dana2026', 'dana2026')).ok);
    check('the new password needs 8 characters', !(await setPassword(teacher.tz, 'dana2026', 'short')).ok);
    check('with a wrong temporary password, no new password', !(await setPassword(teacher.tz, 'wrong-temp', 'Teacher-pass-9')).ok);
    check('she chooses her own password', (await setPassword(teacher.tz, 'dana2026', 'Teacher-pass-9')).ok);
    check('then she signs in with it', (await signIn(teacher.tz, 'Teacher-pass-9', teacher.name)).ok);
    check('with someone else\'s name, the right password is refused', !(await signIn(teacher.tz, 'Teacher-pass-9', coord.name)).ok);
    check('the name with extra spaces still works', (await signIn(teacher.tz, 'Teacher-pass-9', `  ${teacher.name.replace(' ', '  ')} `)).ok);
    const again = await signIn(teacher.tz, 'dana2026', teacher.name);
    check('the temporary password works only once', !again.ok && !('mustChange' in again && again.mustChange));

    // changing her own password from the menu
    check('change: a wrong current password is refused', !(await changePassword(teacher.tz, 'nope-nope', 'Teacher-pass-10')).ok);
    check('change: with the current password', (await changePassword(teacher.tz, 'Teacher-pass-9', 'Teacher-pass-10')).ok);
    check('change: the old one stops working', !(await signIn(teacher.tz, 'Teacher-pass-9', teacher.name)).ok);
    check('change: the new one works', (await signIn(teacher.tz, 'Teacher-pass-10', teacher.name)).ok);

    // the setup code, on a database where no coordinator has a password
    check('setup code: closed while a coordinator has a password', !('mustChange' in (await signIn(coord.tz, SETUP, coord.name))));
    await prisma.account.deleteMany({ where: { tz: coord.tz } });
    check('setup code: not for a teacher', !('mustChange' in (await signIn(teacher.tz, SETUP, teacher.name))));
    const s1 = await signIn(coord.tz, SETUP, coord.name);
    check('setup code: asks the coordinator for a new password', !s1.ok && 'mustChange' in s1 && s1.mustChange === true);
    check('setup code: she chooses her own password', (await setPassword(coord.tz, SETUP, 'Coord-pass-1')).ok);
    check('setup code: then closed', !('mustChange' in (await signIn(coord.tz, SETUP, coord.name))));
  } finally {
    await prisma.account.deleteMany({ where: { tz: { in: [coord.tz, teacher.tz] } } });
    for (const a of saved) await prisma.account.create({ data: { ...a, failed: 0, lockedUntil: null } });
  }
  console.log(failed ? `\n${failed} FAILED` : '\nall passed');
  process.exitCode = failed ? 1 : 0;
}

main().finally(() => prisma.$disconnect());
