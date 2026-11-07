/**
 * Passwords, one-time codes and session tokens.
 * Passwords and codes are kept only as a scrypt hash (slow on purpose, with a random salt per person),
 * so even someone holding a copy of the database can't read them or quickly guess them.
 */
import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual, type ScryptOptions } from 'node:crypto';
import { MIN_LENGTH, passwordRules } from '../src/lib/password';

const COST = 15; // N = 2^15
const OPTS: ScryptOptions = { N: 2 ** COST, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

function derive(secret: string, salt: Buffer): Promise<Buffer> {
  return new Promise((ok, fail) => scrypt(secret.normalize('NFKC'), salt, 32, OPTS, (e, key) => (e ? fail(e) : ok(key))));
}

/** "scrypt$15$<salt>$<hash>" */
export async function hashSecret(secret: string): Promise<string> {
  const salt = randomBytes(16);
  return `scrypt$${COST}$${salt.toString('base64url')}$${(await derive(secret, salt)).toString('base64url')}`;
}

export async function verifySecret(secret: string, stored: string | null | undefined): Promise<boolean> {
  const [kind, cost, salt, hash] = (stored ?? '').split('$');
  if (kind !== 'scrypt' || Number(cost) !== COST || !salt || !hash) {
    // the same work as a real check, so the answer's timing doesn't tell whether the person has a password
    await derive(secret, randomBytes(16));
    return false;
  }
  const want = Buffer.from(hash, 'base64url');
  const got = await derive(secret, Buffer.from(salt, 'base64url'));
  return got.length === want.length && timingSafeEqual(got, want);
}

/** Compares two secrets in constant time (the answer's timing doesn't tell how much of it was right). */
export function sameSecret(a: string, b: string): boolean {
  const x = createHash('sha256').update(a).digest();
  const y = createHash('sha256').update(b).digest();
  return timingSafeEqual(x, y);
}

/** A random token for the session cookie. */
export const newToken = () => randomBytes(32).toString('base64url');
/** The database keeps only this, never the token itself. */
export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
/** A one-time code of 8 digits. */
export const newCode = () => String(randomInt(0, 100_000_000)).padStart(8, '0');

/**
 * What a new password must be: the rules the screens show (src/lib/password.ts: a capital letter, a digit,
 * at least 8 characters), and not the ID number.
 */
export function passwordProblem(pw: string, tz: string): string | null {
  if (pw.length > 200) return 'הסיסמה ארוכה מדי.';
  const missing = passwordRules(pw).filter((r) => !r.ok).map((r) => (r.key === 'length' ? `לפחות ${MIN_LENGTH} תווים` : r.text));
  if (missing.length) return `בסיסמה חסר: ${missing.join(', ')}.`;
  if (pw.replace(/\D/g, '') === tz) return 'הסיסמה לא יכולה להיות מספר תעודת הזהות.';
  return null;
}
