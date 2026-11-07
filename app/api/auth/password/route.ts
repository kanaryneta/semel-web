import { changePassword } from '../../../../server/accounts';
import { body, fail, json, sameOrigin } from '../../../../server/http';
import { audit, currentTz } from '../../../../server/session';

/** The signed-in person changes her own password: the current one and the new one. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, 'הבקשה נחסמה.');
  const tz = await currentTz(req);
  if (!tz) return fail(401, 'צריך להיכנס שוב.');
  const b = await body<{ current?: string; next?: string }>(req, 10_000);
  if (typeof b?.current !== 'string' || typeof b.next !== 'string') return fail(400, 'הקלידו את הסיסמה הנוכחית ואת החדשה.');
  const r = await changePassword(tz, b.current, b.next);
  if (!r.ok) {
    await audit(req, tz, 'password-change-failed');
    return r.mustChange ? fail(400, 'משהו השתבש. נסו שוב.') : fail(r.status, r.error);
  }
  await audit(req, tz, 'password-changed');
  return json({ ok: true });
}
