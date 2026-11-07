/**
 * A check of signing in, temporary passwords, the setup code and the limit per network address, against the development database only (semel_dev):
 *   npx tsx --env-file=.env scripts/test-passwords.ts
 * The accounts it touches are put back as they were at the end (their sessions are signed out).
 */
import { askReset, changePassword, resetPassword, setPassword, signIn, tempProblem } from '../server/accounts';
import { prisma } from '../server/db';
import { passwordProblem } from '../server/secrets';
import { IP_MAX_FAILS, ipBlocked } from '../server/session';
import { changeSchool, schoolData } from '../server/school';
import type { ResetAsk, User } from '../src/types';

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
  const savedAsks = (await schoolData()).resetAsks;
  const asksOf = async (tz: string) => (((await schoolData()).resetAsks as ResetAsk[] | undefined) ?? []).filter((a) => a.tz === tz).length;
  try {
    // "שכחתי את הסיסמה": a request in the coordinators' bell
    await changeSchool((d) => ({ ...d, resetAsks: [] }));
    check('forgot: a teacher\'s request is added', (await askReset(teacher.tz)) && (await asksOf(teacher.tz)) === 1);
    check('forgot: asking again the same day adds nothing', !(await askReset(teacher.tz)) && (await asksOf(teacher.tz)) === 1);
    check('forgot: an ID number not on the staff adds nothing', !(await askReset('000000018')));

    // the coordinator makes up a temporary password
    check('temporary: 123456 is refused', !!tempProblem('123456', teacher.tz));
    check('temporary: the ID number is refused', !!tempProblem(teacher.tz, teacher.tz));
    check('temporary: aaaaaa is refused', !!tempProblem('aaaaaa', teacher.tz));
    check('temporary: shorter than 6 is refused', !!tempProblem('k7#q2', teacher.tz));
    check('temporary: "dana2026" is fine', tempProblem('dana2026', teacher.tz) === null);
    const r = await resetPassword(teacher.tz, 'dana2026');
    check('the coordinator resets the password', !('error' in r));
    check('forgot: the reset clears her request', (await asksOf(teacher.tz)) === 0);

    // the teacher signs in with it, on the usual page
    const first = await signIn(teacher.tz, 'dana2026');
    check('signing in with it asks for a new password (no session yet)', !first.ok && 'mustChange' in first && first.mustChange === true);
    const wrong = await signIn(teacher.tz, 'dana2027');
    check('a wrong password is refused', !wrong.ok && !('mustChange' in wrong && wrong.mustChange));
    check('the new password can\'t be the temporary one', !(await setPassword(teacher.tz, 'dana2026', 'dana2026')).ok);
    check('the new password needs 8 characters', !(await setPassword(teacher.tz, 'dana2026', 'Short-1')).ok);
    check('the new password needs a capital letter', !(await setPassword(teacher.tz, 'dana2026', 'teacher-pass-9')).ok);
    check('the new password needs a digit', !(await setPassword(teacher.tz, 'dana2026', 'Teacher-pass')).ok);
    check('the rules: a Hebrew password with a capital and a digit is fine', passwordProblem('סיסמהA1טובה', teacher.tz) === null);
    check('with a wrong temporary password, no new password', !(await setPassword(teacher.tz, 'wrong-temp', 'Teacher-pass-9')).ok);
    check('she chooses her own password', (await setPassword(teacher.tz, 'dana2026', 'Teacher-pass-9')).ok);
    check('then she signs in with it', (await signIn(teacher.tz, 'Teacher-pass-9')).ok);
    const again = await signIn(teacher.tz, 'dana2026');
    check('the temporary password works only once', !again.ok && !('mustChange' in again && again.mustChange));

    // changing her own password from the menu
    check('change: a wrong current password is refused', !(await changePassword(teacher.tz, 'nope-nope', 'Teacher-pass-10')).ok);
    check('change: with the current password', (await changePassword(teacher.tz, 'Teacher-pass-9', 'Teacher-pass-10')).ok);
    check('change: the old one stops working', !(await signIn(teacher.tz, 'Teacher-pass-9')).ok);
    check('change: the new one works', (await signIn(teacher.tz, 'Teacher-pass-10')).ok);

    // the setup code, on a database where no coordinator has a password
    check('setup code: closed while a coordinator has a password', !('mustChange' in (await signIn(coord.tz, SETUP))));
    await prisma.account.deleteMany({ where: { tz: coord.tz } });
    check('setup code: not for a teacher', !('mustChange' in (await signIn(teacher.tz, SETUP))));
    const s1 = await signIn(coord.tz, SETUP);
    check('setup code: asks the coordinator for a new password', !s1.ok && 'mustChange' in s1 && s1.mustChange === true);
    check('setup code: she chooses her own password', (await setPassword(coord.tz, SETUP, 'Coord-pass-1')).ok);
    check('setup code: then closed', !('mustChange' in (await signIn(coord.tz, SETUP))));

    // many wrong sign-ins from one network address (a documentation address, never a real one)
    const IP = '203.0.113.77';
    const from = (ip: string) => new Request('http://localhost/api/auth/login', { headers: { 'x-forwarded-for': ip } });
    const fails = (n: number) => prisma.auditLog.createMany({ data: Array.from({ length: n }, () => ({ action: 'login-failed', ip: IP, tz: teacher.tz })) });
    await fails(IP_MAX_FAILS - 1);
    check(`address: ${IP_MAX_FAILS - 1} wrong tries are still fine`, (await ipBlocked(from(IP))) === 0);
    await fails(1);
    check(`address: ${IP_MAX_FAILS} wrong tries stop it for a while`, (await ipBlocked(from(IP))) > 0);
    check('address: another address is not stopped', (await ipBlocked(from('203.0.113.78'))) === 0);
    await prisma.auditLog.deleteMany({ where: { ip: IP } });
  } finally {
    await changeSchool((d) => ({ ...d, resetAsks: savedAsks ?? [] }));
    await prisma.auditLog.deleteMany({ where: { ip: '203.0.113.77' } });
    await prisma.account.deleteMany({ where: { tz: { in: [coord.tz, teacher.tz] } } });
    for (const a of saved) await prisma.account.create({ data: { ...a, failed: 0, lockedUntil: null } });
  }
  console.log(failed ? `\n${failed} FAILED` : '\nall passed');
  process.exitCode = failed ? 1 : 0;
}

main().finally(() => prisma.$disconnect());
