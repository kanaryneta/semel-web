/**
 * Signing in: full name (chosen from the staff list), ID number and password.
 *
 * A new teacher, or one who forgot her password, gets a temporary password from the inclusion coordinator
 * ("איפוס סיסמה" in the staff pool: the coordinator makes it up and tells her). She signs in with it on the usual
 * sign-in page, and must first choose a password only she knows. A temporary password works once, for 7 days.
 * On a new database the coordinator's own first temporary password is SEMEL_SETUP_CODE (set in Vercel).
 *
 * After 5 wrong tries in a row the sign-in is locked for 15 minutes.
 * The errors don't say whether the ID number is on the staff, or which detail was wrong: only that the details are wrong.
 * A name that isn't the one on the staff list for that ID number counts as a wrong try, like a wrong password.
 * Passwords are kept only as scrypt hashes (the account's `codeHash` holds the temporary one).
 */
import { prisma } from './db';
import { schoolData, staffMember } from './school';
import { hasRole } from '../src/config/demoSchool';
import type { User } from '../src/types';
import { hashSecret, passwordProblem, sameSecret, verifySecret } from './secrets';

export const MAX_TRIES = 5;
export const LOCK_MS = 15 * 60_000;
export const TEMP_DAYS = 7;

/**
 * ok: signed in. mustChange: the password was a temporary one, so she chooses her own first (not signed in yet).
 * `setup`: it was the setup code from Vercel (written in the audit log).
 */
export type SignIn =
  | { ok: true; setup?: boolean }
  | { ok: false; mustChange: true; setup?: boolean }
  | { ok: false; mustChange?: false; status: number; error: string };

const WRONG: SignIn = { ok: false, status: 401, error: 'השם, תעודת הזהות או הסיסמה לא נכונים.' };

/** "שרה  לוי" and "שרה לוי", or with and without a geresh: the same name. */
const nameKey = (x: string) => x.replace(/["״׳']/g, '').replace(/\s+/g, ' ').trim();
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
 * coordinators has chosen a password; from then on she gives everyone their temporary passwords, and it does nothing.
 */
async function setupCodeOpen(school: Record<string, unknown>, tz: string): Promise<boolean> {
  const users = (school.users as User[] | undefined) ?? [];
  if (!/^\d{10,20}$/.test(process.env.SEMEL_SETUP_CODE ?? '')) return false;
  const coordinators = users.filter((u) => hasRole(u, 'hachala')).map((u) => u.tz);
  if (!coordinators.includes(tz)) return false;
  return !(await prisma.account.count({ where: { tz: { in: coordinators }, passwordHash: { not: null } } }));
}

/** Checks the password against her own, her temporary one and the setup code. */
async function check(tz: string, password: string, name?: string) {
  const school = await schoolData();
  const member = staffMember(school, tz);
  const onStaff = !!member;
  // at sign-in the name must be hers too (a wrong name is a wrong try); choosing a password after a temporary one doesn't ask for it again
  const nameOk = name === undefined || (!!member && nameKey(member.name) === nameKey(name));
  const acc = onStaff ? await prisma.account.findUnique({ where: { tz } }) : null;
  const isLocked = !!acc?.lockedUntil && acc.lockedUntil > new Date();
  const own = !isLocked && (await verifySecret(password, acc?.passwordHash)) && nameOk;
  const tempFresh = !!acc?.codeExpires && acc.codeExpires > new Date();
  const temp = !isLocked && !own && (await verifySecret(password.trim(), tempFresh ? acc?.codeHash : null)) && nameOk;
  const setupOpen = onStaff && !own && !temp && (await setupCodeOpen(school, tz));
  const setup = !isLocked && nameOk && setupOpen && sameSecret(password.trim(), process.env.SEMEL_SETUP_CODE!);
  return { onStaff, acc, isLocked, own, temp, setup, counts: !!acc || setupOpen };
}

/** Sign in with full name, ID number and password (her own, or a temporary one: then she must choose her own first). */
export async function signIn(tz: string, password: string, name: string): Promise<SignIn> {
  const c = await check(tz, password, name);
  if (c.isLocked) return locked(c.acc!.lockedUntil!);
  if (!c.onStaff || (!c.own && !c.temp && !c.setup)) {
    if (c.counts) await wrongTry(tz, c.acc?.failed ?? 0);
    return WRONG;
  }
  if (c.own) {
    await prisma.account.update({ where: { tz }, data: { failed: 0, lockedUntil: null } });
    return { ok: true };
  }
  return { ok: false, mustChange: true, setup: c.setup };
}

/** After signing in with a temporary password: the password she chose. The temporary one is checked again. */
export async function setPassword(tz: string, temp: string, password: string): Promise<SignIn> {
  const problem = passwordProblem(password, tz);
  if (problem) return { ok: false, status: 400, error: problem };
  if (password.trim() === temp.trim()) return { ok: false, status: 400, error: 'בחרו סיסמה אחרת מהסיסמה הזמנית.' };
  const c = await check(tz, temp);
  if (c.isLocked) return locked(c.acc!.lockedUntil!);
  if (!c.onStaff || (!c.temp && !c.setup)) {
    if (c.counts) await wrongTry(tz, c.acc?.failed ?? 0);
    return { ok: false, status: 401, error: 'הסיסמה הזמנית לא נכונה, או שתוקפה עבר. בקשו מרכזת ההכלה לאפס את הסיסמה שוב.' };
  }
  const data = { passwordHash: await hashSecret(password), passwordSetAt: new Date(), codeHash: null, codeExpires: null, failed: 0, lockedUntil: null };
  await prisma.$transaction([
    prisma.account.upsert({ where: { tz }, create: { tz, ...data }, update: data }),
    // a new password signs out every other browser
    prisma.session.deleteMany({ where: { tz } }),
  ]);
  return { ok: true, setup: c.setup };
}

/** A signed-in person changes her own password: the current one, and the new one. */
export async function changePassword(tz: string, current: string, next: string): Promise<SignIn> {
  const acc = await prisma.account.findUnique({ where: { tz } });
  if (acc?.lockedUntil && acc.lockedUntil > new Date()) return locked(acc.lockedUntil);
  if (!acc || !(await verifySecret(current, acc.passwordHash))) {
    if (acc) await wrongTry(tz, acc.failed);
    return { ok: false, status: 401, error: 'הסיסמה הנוכחית לא נכונה.' };
  }
  const problem = passwordProblem(next, tz);
  if (problem) return { ok: false, status: 400, error: problem };
  if (next === current) return { ok: false, status: 400, error: 'הסיסמה החדשה זהה לנוכחית.' };
  await prisma.account.update({ where: { tz }, data: { passwordHash: await hashSecret(next), passwordSetAt: new Date(), failed: 0, lockedUntil: null } });
  return { ok: true };
}

/** What a temporary password must be: something that can't be guessed (it is the key to the files until it is changed). */
export function tempProblem(temp: string, tz: string): string | null {
  const t = temp.trim();
  if (t.length < 6) return 'הסיסמה הזמנית צריכה להיות באורך 6 תווים לפחות.';
  if (t.length > 40) return 'הסיסמה הזמנית ארוכה מדי.';
  if (t.replace(/\D/g, '') === tz || tz.endsWith(t)) return 'הסיסמה הזמנית לא יכולה להיות מספר תעודת הזהות.';
  const easy = /^(.)\1+$/.test(t) || '01234567890'.includes(t) || '09876543210'.includes(t)
    || ['abcdef', 'qwerty', 'password', 'semel', 'סמל', 'שלום'].some((w) => t.toLowerCase().startsWith(w));
  if (easy) return 'הסיסמה הזמנית קלה מדי לניחוש (כמו 123456). בחרו משהו אחר.';
  return null;
}

/**
 * The coordinator resets a teacher's password: the temporary password she made up, for 7 days.
 * The teacher's old password stops working, and her open sessions end.
 */
export async function resetPassword(tz: string, temp: string): Promise<{ expires: Date } | { error: string }> {
  const problem = tempProblem(temp, tz);
  if (problem) return { error: problem };
  const expires = new Date(Date.now() + TEMP_DAYS * 86_400_000);
  const codeHash = await hashSecret(temp.trim());
  await prisma.$transaction([
    prisma.account.upsert({
      where: { tz },
      create: { tz, codeHash, codeExpires: expires },
      update: { passwordHash: null, codeHash, codeExpires: expires, failed: 0, lockedUntil: null },
    }),
    prisma.session.deleteMany({ where: { tz } }),
  ]);
  return { expires };
}

/** Whether each person already chose a password, or has a temporary one waiting (for the staff pool). */
export async function accountStates(): Promise<Record<string, 'password' | 'temp' | 'none'>> {
  const rows = await prisma.account.findMany({ select: { tz: true, passwordHash: true, codeExpires: true } });
  const now = new Date();
  return Object.fromEntries(rows.map((r) => [r.tz, r.passwordHash ? 'password' : r.codeExpires && r.codeExpires > now ? 'temp' : 'none']));
}
