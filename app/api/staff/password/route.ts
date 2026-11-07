import { accountStates, resetPassword } from '../../../../server/accounts';
import { body, fail, json, sameOrigin, tzOf } from '../../../../server/http';
import { schoolData, staffMember } from '../../../../server/school';
import { hasRole } from '../../../../src/config/demoSchool';
import { audit, currentTz } from '../../../../server/session';

/** Only the inclusion coordinator resets passwords. */
async function coordinator(req: Request): Promise<{ tz: string; school: Record<string, unknown> } | Response> {
  const tz = await currentTz(req);
  if (!tz) return fail(401, 'צריך להיכנס שוב.');
  const school = await schoolData();
  if (!hasRole(staffMember(school, tz), 'hachala')) return fail(403, 'רק רכזת ההכלה מאפסת סיסמאות.');
  return { tz, school };
}

/** Who already chose a password, and who has a temporary one waiting. */
export async function GET(req: Request) {
  const c = await coordinator(req);
  if (c instanceof Response) return c;
  return json(await accountStates());
}

/**
 * Resets a teacher's password to a temporary one the coordinator made up: { tz, temp }.
 * The teacher signs in with it once and chooses her own. Not for the coordinator herself (she changes hers in her menu).
 */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, 'הבקשה נחסמה.');
  const c = await coordinator(req);
  if (c instanceof Response) return c;
  const b = await body<{ tz?: string; temp?: string }>(req, 2000);
  const tz = tzOf(b?.tz);
  if (!tz || !staffMember(c.school, tz)) return fail(404, 'המורה לא ברשימת הצוות.');
  if (tz === c.tz) return fail(400, 'את הסיסמה שלך משנים ב״שינוי סיסמה״ בתפריט האישי.');
  if (typeof b?.temp !== 'string') return fail(400, 'כתבו סיסמה זמנית.');
  const r = await resetPassword(tz, b.temp);
  if ('error' in r) return fail(400, r.error);
  await audit(req, c.tz, 'password-reset', `staff:${tz}`);
  return json({ expires: r.expires.toISOString() });
}
