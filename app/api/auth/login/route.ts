import { signIn } from '../../../../server/accounts';
import { body, fail, json, sameOrigin, tzOf } from '../../../../server/http';
import { audit, ipBlocked, startSession } from '../../../../server/session';

/**
 * Sign in with ID number and password.
 * With a temporary password the answer is { mustChange: true } and no session: she chooses her own first (/api/auth/setup).
 */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, 'הבקשה נחסמה.');
  const wait = await ipBlocked(req);
  if (wait) return fail(429, `היו יותר מדי ניסיונות כניסה שגויים מהרשת הזו. נסו שוב בעוד ${wait} דקות.`);
  const b = await body<{ tz?: string; password?: string }>(req, 10_000);
  const tz = tzOf(b?.tz);
  if (!tz || typeof b?.password !== 'string' || !b.password) return fail(400, 'מלאו תעודת זהות וסיסמה.');
  const r = await signIn(tz, b.password);
  if (r.ok) {
    await audit(req, tz, 'login');
    return json({ ok: true }, 200, { 'Set-Cookie': await startSession(tz) });
  }
  if (r.mustChange) {
    await audit(req, tz, r.setup ? 'login-setup-code' : 'login-temporary-password');
    return json({ mustChange: true });
  }
  await audit(req, tz, 'login-failed');
  return fail(r.status, r.error);
}
