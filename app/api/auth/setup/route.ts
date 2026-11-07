import { setPassword } from '../../../../server/accounts';
import { body, fail, json, sameOrigin, tzOf } from '../../../../server/http';
import { audit, startSession } from '../../../../server/session';

/** The first sign-in (or after a forgotten password): ID number, the coordinator's code, and a new password. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, 'הבקשה נחסמה.');
  const b = await body<{ tz?: string; code?: string; password?: string }>(req, 10_000);
  const tz = tzOf(b?.tz);
  if (!tz || typeof b?.code !== 'string' || typeof b.password !== 'string') return fail(400, 'הקלידו תעודת זהות, את הקוד ואת הסיסמה החדשה.');
  const r = await setPassword(tz, b.code, b.password);
  await audit(req, tz, r.ok ? (r.setup ? 'password-set-with-setup-code' : 'password-set') : 'password-set-failed');
  if (!r.ok) return fail(r.status, r.error);
  return json({ ok: true }, 200, { 'Set-Cookie': await startSession(tz) });
}
