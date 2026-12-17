import { body, endpointOf, fail, json, sameOrigin } from '../../../../server/http';
import { deviceState } from '../../../../server/push';
import { schoolData, staffMember } from '../../../../server/school';
import { currentTz } from '../../../../server/session';

/**
 * Whether this device gets the signed-in person's notifications: { endpoint } → { state: 'mine' | 'none' | 'other' }.
 * 'other': it got someone else's, and from now on it doesn't (the device is hers now).
 */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, 'הבקשה נחסמה.');
  const tz = await currentTz(req);
  if (!tz || !staffMember(await schoolData(), tz)) return fail(401, 'צריך להיכנס שוב.');
  const endpoint = endpointOf(await body(req, 5000));
  if (!endpoint) return fail(400, 'חסרים פרטי המכשיר.');
  return json({ state: await deviceState(tz, endpoint) });
}
