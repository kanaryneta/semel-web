import { isDemo, resetAll } from '../../../../server/demo';
import { fail, json, sameOrigin } from '../../../../server/http';
import { schoolData, staffMember } from '../../../../server/school';
import { hasRole } from '../../../../src/config/demoSchool';
import { audit, currentTz } from '../../../../server/session';

/** Back to the demo's start, for everyone. Only on a demo server (SEMEL_DEMO=1), and only by the inclusion coordinator. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, 'הבקשה נחסמה.');
  if (!isDemo()) return fail(403, 'זה לא שרת הדגמה.');
  const tz = await currentTz(req);
  if (!tz) return fail(401, 'צריך להיכנס שוב.');
  if (!hasRole(staffMember(await schoolData(), tz), 'hachala')) return fail(403, 'רק רכזת ההכלה יכולה לאפס את נתוני ההדגמה.');
  await resetAll(tz);
  await audit(req, tz, 'demo-reset');
  return json({ ok: true });
}
