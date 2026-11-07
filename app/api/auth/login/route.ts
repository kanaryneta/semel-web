import { signIn } from '../../../../server/accounts';
import { body, fail, json, sameOrigin, tzOf } from '../../../../server/http';
import { audit, startSession } from '../../../../server/session';

/** Sign in with ID number and password. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, 'הבקשה נחסמה.');
  const b = await body<{ tz?: string; password?: string }>(req, 10_000);
  const tz = tzOf(b?.tz);
  if (!tz || typeof b?.password !== 'string' || !b.password) return fail(400, 'הקלידו תעודת זהות וסיסמה.');
  const r = await signIn(tz, b.password);
  await audit(req, tz, r.ok ? 'login' : 'login-failed');
  if (!r.ok) return fail(r.status, r.error);
  return json({ ok: true }, 200, { 'Set-Cookie': await startSession(tz) });
}
