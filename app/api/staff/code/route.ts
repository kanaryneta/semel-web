import { accountStates, issueCode } from '../../../../server/accounts';
import { body, fail, json, sameOrigin, tzOf } from '../../../../server/http';
import { schoolData, staffMember } from '../../../../server/school';
import { audit, currentTz } from '../../../../server/session';

/** Only the inclusion coordinator gives sign-in codes. */
async function coordinator(req: Request): Promise<{ tz: string; school: Record<string, unknown> } | Response> {
  const tz = await currentTz(req);
  if (!tz) return fail(401, 'צריך להיכנס שוב.');
  const school = await schoolData();
  if (staffMember(school, tz)?.role !== 'hachala') return fail(403, 'רק רכזת ההכלה נותנת קודי כניסה.');
  return { tz, school };
}

/** Who already chose a password, and who has a code waiting. */
export async function GET(req: Request) {
  const c = await coordinator(req);
  if (c instanceof Response) return c;
  return json(await accountStates());
}

/** A new one-time code for a person on the staff: for her first sign-in, or after she forgot her password. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, 'הבקשה נחסמה.');
  const c = await coordinator(req);
  if (c instanceof Response) return c;
  const tz = tzOf((await body<{ tz?: string }>(req, 1000))?.tz);
  if (!tz || !staffMember(c.school, tz)) return fail(404, 'המורה לא ברשימת הצוות.');
  const { code, expires } = await issueCode(tz);
  await audit(req, c.tz, 'code-issued', `staff:${tz}`);
  return json({ code, expires: expires.toISOString() });
}
