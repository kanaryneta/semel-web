/**
 * Signing in: ID number and password.
 *
 * A new teacher, or one who forgot her password, gets a temporary password from the inclusion coordinator
 * ("איפוס סיסמה" in the staff pool: the coordinator makes it up and tells her). She signs in with it on the usual
 * sign-in page, and must first choose a password only she knows. A temporary password works once, for 7 days.
 * On a new database the coordinator's own first temporary password is SEMEL_SETUP_CODE (set in Vercel).
 *
 * After 5 wrong tries in a row the sign-in is locked for 15 minutes.
 * The errors don't say whether the ID number is on the staff, or which detail was wrong: only that the details are wrong.
 * (There used to be a full-name field too. A name isn't a secret, and its list of the staff's names had to be open
 * to anyone before signing in, so it was dropped.) Many wrong tries from one network are stopped too: see session.ts.
 * Passwords are kept only as scrypt hashes (the account's `codeHash` holds the temporary one).
 */
import { prisma } from './db';
import { changeSchool, schoolData, staffMember } from './school';
import { hasRole } from '../src/config/demoSchool';
import type { ResetAsk, User } from '../src/types';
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

const WRONG: SignIn = { ok: false, status: 401, error: 'תעודת הזהות או הסיסמה לא נכונות.' };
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
async function check(tz: string, password: string) {
  const school = await schoolData();
  const onStaff = !!staffMember(school, tz);
  const acc = onStaff ? await prisma.account.findUnique({ where: { tz } }) : null;
  const isLocked = !!acc?.lockedUntil && acc.lockedUntil > new Date();
  const own = !isLocked && (await verifySecret(password, acc?.passwordHash));
  const tempFresh = !!acc?.codeExpires && acc.codeExpires > new Date();
  const temp = !isLocked && !own && (await verifySecret(password.trim(), tempFresh ? acc?.codeHash : null));
  const setupOpen = onStaff && !own && !temp && (await setupCodeOpen(school, tz));
  const setup = !isLocked && setupOpen && sameSecret(password.trim(), process.env.SEMEL_SETUP_CODE!);
  return { onStaff, acc, isLocked, own, temp, setup, counts: !!acc || setupOpen };
}

/** Sign in with ID number and password (her own, or a temporary one: then she must choose her own first). */
export async function signIn(tz: string, password: string): Promise<SignIn> {
  const c = await check(tz, password);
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
  await clearResetAsks(tz);
  return { expires };
}

/** A request stays in the coordinators' bell this long; the same teacher asks again only after a day. */
export const ASK_DAYS = 7;
const ASK_AGAIN_MS = 86_400_000;

/**
 * "שכחתי את הסיסמה": the teacher with this ID number asks the inclusion coordinator for a temporary password.
 * Nothing happens for an ID number that isn't on the staff (and the page says the same either way).
 * Returns whether a new request was added.
 */
export async function askReset(tz: string): Promise<boolean> {
  let added = false;
  const now = Date.now();
  await changeSchool((data) => {
    if (!staffMember(data, tz)) return null;
    const asks = ((data.resetAsks as ResetAsk[] | undefined) ?? []).filter((a) => now - new Date(a.at).getTime() < ASK_DAYS * 86_400_000);
    if (asks.some((a) => a.tz === tz && now - new Date(a.at).getTime() < ASK_AGAIN_MS)) return null;
    added = true;
    return { ...data, resetAsks: [...asks.filter((a) => a.tz !== tz), { tz, at: new Date(now).toISOString() }] };
  });
  return added;
}

/** Her password was reset: her request leaves the bell. */
export async function clearResetAsks(tz: string, by?: string) {
  await changeSchool((data) => {
    const asks = (data.resetAsks as ResetAsk[] | undefined) ?? [];
    return asks.some((a) => a.tz === tz) ? { ...data, resetAsks: asks.filter((a) => a.tz !== tz) } : null;
  }, by);
}

/** Whether each person already chose a password, or has a temporary one waiting (for the staff pool). */
export async function accountStates(): Promise<Record<string, 'password' | 'temp' | 'none'>> {
  const rows = await prisma.account.findMany({ select: { tz: true, passwordHash: true, codeExpires: true } });
  const now = new Date();
  return Object.fromEntries(rows.map((r) => [r.tz, r.passwordHash ? 'password' : r.codeExpires && r.codeExpires > now ? 'temp' : 'none']));
}
