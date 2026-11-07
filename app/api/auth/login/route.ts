import { signIn } from '../../../../server/accounts';
import { body, fail, json, sameOrigin, tzOf } from '../../../../server/http';
import { audit, startSession } from '../../../../server/session';

/**
 * Sign in with full name, ID number and password (the name must be the one on the staff list for that ID number).
 * With a temporary password the answer is { mustChange: true } and no session: she chooses her own first (/api/auth/setup).
 */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, 'הבקשה נחסמה.');
  const b = await body<{ name?: string; tz?: string; password?: string }>(req, 10_000);
  const tz = tzOf(b?.tz);
  if (!tz || typeof b?.password !== 'string' || !b.password || typeof b.name !== 'string' || !b.name.trim()) return fail(400, 'מלאו שם מלא, תעודת זהות וסיסמה.');
  const r = await signIn(tz, b.password, b.name);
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
