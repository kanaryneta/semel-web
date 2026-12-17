import { body, endpointOf, fail, json, sameOrigin } from '../../../server/http';
import { subscribe, unsubscribe, vapidKeys } from '../../../server/push';
import { schoolData, staffMember } from '../../../server/school';
import { audit, currentTz } from '../../../server/session';

/** The signed-in person (תעודת זהות), if she is on the staff. */
async function who(req: Request): Promise<string | null> {
  const tz = await currentTz(req);
  return tz && staffMember(await schoolData(), tz) ? tz : null;
}

/** The server's public key, for the browser to subscribe with. */
export async function GET(req: Request) {
  if (!(await who(req))) return fail(401, 'צריך להיכנס שוב.');
  return json({ key: (await vapidKeys()).publicKey });
}

type Sub = { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
const str = (x: unknown, max: number) => (typeof x === 'string' && x.length > 0 && x.length <= max ? x : null);


/** This device gets her notifications: { endpoint, keys: { p256dh, auth } } (the browser's PushSubscription). */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, 'הבקשה נחסמה.');
  const tz = await who(req);
  if (!tz) return fail(401, 'צריך להיכנס שוב.');
  const b = await body<Sub>(req, 5000);
  const endpoint = str(b?.endpoint, 1000), p256dh = str(b?.keys?.p256dh, 200), auth = str(b?.keys?.auth, 100);
  if (!endpoint || !p256dh || !auth || !endpoint.startsWith('https://')) return fail(400, 'הדפדפן לא שלח פרטי הרשמה תקינים.');
  await subscribe(tz, { endpoint, p256dh, auth });
  await audit(req, tz, 'push-on');
  return json({ ok: true });
}

/** Notifications off on this device: { endpoint }. */
export async function DELETE(req: Request) {
  if (!sameOrigin(req)) return fail(403, 'הבקשה נחסמה.');
  const tz = await who(req);
  if (!tz) return fail(401, 'צריך להיכנס שוב.');
  const endpoint = endpointOf(await body(req, 5000));
  if (!endpoint) return fail(400, 'חסרים פרטי המכשיר.');
  await unsubscribe(tz, endpoint);
  await audit(req, tz, 'push-off');
  return json({ ok: true });
}
