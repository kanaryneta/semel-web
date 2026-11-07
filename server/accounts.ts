/**
 * Signing in: ID number and password. The first time (or after a forgotten password) the person types
 * the one-time code the inclusion coordinator gave her, and chooses her own password.
 *
 * After 5 wrong tries in a row the sign-in is locked for 15 minutes.
 * The errors don't say whether the ID number is on the staff: only that the details are wrong.
 */
import { prisma } from './db';
import { schoolData, staffMember } from './school';
import type { User } from '../src/types';
import { hashSecret, newCode, passwordProblem, sameSecret, verifySecret } from './secrets';

export const MAX_TRIES = 5;
export const LOCK_MS = 15 * 60_000;
export const CODE_DAYS = 7;

/** `setup`: signed in with the setup code from Vercel (written in the audit log) */
export type SignIn = { ok: true; setup?: boolean } | { ok: false; status: number; error: string };

const WRONG: SignIn = { ok: false, status: 401, error: 'תעודת הזהות או הסיסמה לא נכונות.' };
const WRONG_CODE: SignIn = { ok: false, status: 401, error: 'תעודת הזהות או הקוד לא נכונים, או שתוקף הקוד עבר. בקשו מרכזת ההכלה קוד חדש.' };
const locked = (until: Date): SignIn => ({
  ok: false, status: 429,
  error: `הכניסה נחסמה לזמן קצר אחרי ${MAX_TRIES} ניסיונות שגויים. נסו שוב בעוד ${Math.max(1, Math.ceil((until.getTime() - Date.now()) / 60_000))} דקות.`,
});

async function wrongTry(tz: string, failed: number) {
  const n = failed + 1;
  const data = n >= MAX_TRIES ? { failed: 0, lockedUntil: new Date(Date.now() + LOCK_MS) } : { failed: n };
  // (a coordinator trying the setup code may have no account yet: the tries still count)
  await prisma.account.upsert({ where: { tz }, create: { tz, ...data }, update: data });
}

/**
 * The setup code, for a new database where nobody has a password yet: SEMEL_SETUP_CODE in Vercel
 * (10 to 20 digits, kept secret). Only the inclusion coordinator may use it, and only until one of the
 * coordinators has chosen a password; from then on she gives everyone their codes, and the setup code does nothing.
 */
async function setupCodeOpen(school: Record<string, unknown>, tz: string): Promise<boolean> {
  const users = (school.users as User[] | undefined) ?? [];
  if (!/^\d{10,20}$/.test(process.env.SEMEL_SETUP_CODE ?? '')) return false;
  const coordinators = users.filter((u) => u.role === 'hachala').map((u) => u.tz);
  if (!coordinators.includes(tz)) return false;
  return !(await prisma.account.count({ where: { tz: { in: coordinators }, passwordHash: { not: null } } }));
}

export async function signIn(tz: string, password: string): Promise<SignIn> {
  const onStaff = !!staffMember(await schoolData(), tz);
  const acc = onStaff ? await prisma.account.findUnique({ where: { tz } }) : null;
  if (acc?.lockedUntil && acc.lockedUntil > new Date()) return locked(acc.lockedUntil);
  const ok = await verifySecret(password, acc?.passwordHash);
  if (!acc || !ok) {
    if (acc) await wrongTry(tz, acc.failed);
    return WRONG;
  }
  await prisma.account.update({ where: { tz }, data: { failed: 0, lockedUntil: null } });
  return { ok: true };
}

/** The first sign-in, or a new password: the code from the coordinator, and the password the person chose. */
export async function setPassword(tz: string, code: string, password: string): Promise<SignIn> {
  const problem = passwordProblem(password, tz);
  if (problem) return { ok: false, status: 400, error: problem };
  const school = await schoolData();
  const onStaff = !!staffMember(school, tz);
  const acc = onStaff ? await prisma.account.findUnique({ where: { tz } }) : null;
  if (acc?.lockedUntil && acc.lockedUntil > new Date()) return locked(acc.lockedUntil);
  const digits = code.replace(/\D/g, '');
  const fresh = !!acc?.codeExpires && acc.codeExpires > new Date();
  const setup = onStaff && (await setupCodeOpen(school, tz));
  const ok = (await verifySecret(digits, fresh ? acc?.codeHash : null)) || (setup && sameSecret(digits, process.env.SEMEL_SETUP_CODE!));
  if (!onStaff || !ok) {
    if (acc || setup) await wrongTry(tz, acc?.failed ?? 0);
    return WRONG_CODE;
  }
  const data = { passwordHash: await hashSecret(password), passwordSetAt: new Date(), codeHash: null, codeExpires: null, failed: 0, lockedUntil: null };
  await prisma.$transaction([
    prisma.account.upsert({ where: { tz }, create: { tz, ...data }, update: data }),
    // a new password signs out every other browser
    prisma.session.deleteMany({ where: { tz } }),
  ]);
  return { ok: true, setup: setup && !fresh };
}

/** A new one-time code for this person (the coordinator gives it to her). Her current password keeps working until she uses it. */
export async function issueCode(tz: string): Promise<{ code: string; expires: Date }> {
  const code = newCode();
  const expires = new Date(Date.now() + CODE_DAYS * 86_400_000);
  const codeHash = await hashSecret(code);
  await prisma.account.upsert({
    where: { tz },
    create: { tz, codeHash, codeExpires: expires },
    update: { codeHash, codeExpires: expires, failed: 0, lockedUntil: null },
  });
  return { code, expires };
}

/** Whether each person already chose a password, or has a code waiting (for the staff page). */
export async function accountStates(): Promise<Record<string, 'password' | 'code' | 'none'>> {
  const rows = await prisma.account.findMany({ select: { tz: true, passwordHash: true, codeExpires: true } });
  const now = new Date();
  return Object.fromEntries(rows.map((r) => [r.tz, r.passwordHash ? 'password' : r.codeExpires && r.codeExpires > now ? 'code' : 'none']));
}
