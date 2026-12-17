import { after } from 'next/server';
import { askReset } from '../../../../server/accounts';
import { body, fail, json, sameOrigin, tzOf } from '../../../../server/http';
import { pushNewSafe } from '../../../../server/push';
import { askBlocked, audit } from '../../../../server/session';

/**
 * "שכחתי את הסיסמה" on the sign-in page: { tz }. The inclusion coordinator gets a request in her bell
 * and gives a temporary password, as she does today. The answer is the same whether or not the ID number
 * is on the staff, so the page doesn't tell who is.
 */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, 'הבקשה נחסמה.');
  const wait = await askBlocked(req);
  if (wait) return fail(429, `נשלחו יותר מדי בקשות מהרשת הזו. נסו שוב בעוד ${wait} דקות.`);
  const b = await body<{ tz?: string }>(req, 2000);
  const tz = tzOf(b?.tz);
  if (!tz) return fail(400, 'הקלידו את מספר תעודת הזהות.');
  const added = await askReset(tz);
  await audit(req, null, 'reset-asked', `staff:${tz}${added ? '' : ' (not added)'}`);
  if (added) after(() => pushNewSafe(null));
  return json({ ok: true });
}
