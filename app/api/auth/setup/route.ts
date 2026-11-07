import { setPassword } from '../../../../server/accounts';
import { body, fail, json, sameOrigin, tzOf } from '../../../../server/http';
import { audit, ipBlocked, startSession } from '../../../../server/session';

/** After signing in with a temporary password: ID number, the temporary password again, and the password she chose. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, 'הבקשה נחסמה.');
  const wait = await ipBlocked(req);
  if (wait) return fail(429, `היו יותר מדי ניסיונות כניסה שגויים מהרשת הזו. נסו שוב בעוד ${wait} דקות.`);
  const b = await body<{ tz?: string; temp?: string; password?: string }>(req, 10_000);
  const tz = tzOf(b?.tz);
  if (!tz || typeof b?.temp !== 'string' || typeof b.password !== 'string') return fail(400, 'הקלידו את הסיסמה החדשה פעמיים.');
  const r = await setPassword(tz, b.temp, b.password);
  if (!r.ok) {
    if (!r.mustChange) {
      await audit(req, tz, 'password-set-failed');
      return fail(r.status, r.error);
    }
    return fail(400, 'משהו השתבש. נסו שוב.');
  }
  await audit(req, tz, r.setup ? 'password-set-with-setup-code' : 'password-set');
  return json({ ok: true }, 200, { 'Set-Cookie': await startSession(tz) });
}
