import { dailyReset, demoPeople, isDemo } from '../../../../server/demo';
import { prisma } from '../../../../server/db';
import { body, fail, json, sameOrigin, tzOf } from '../../../../server/http';
import { schoolData, staffMember } from '../../../../server/school';
import { audit, startSession } from '../../../../server/session';

/**
 * Quick sign-in to the demo, without a password, as one of the demo's made-up staff.
 * Only on a demo server (SEMEL_DEMO=1): the real school's site answers 404, whatever the page sends.
 * Only the made-up people from the code, and only while they are on the staff list.
 */
export async function POST(req: Request) {
  if (!isDemo()) return fail(404, 'לא נמצא.');
  if (!sameOrigin(req)) return fail(403, 'הבקשה נחסמה.');
  const b = await body<{ tz?: string }>(req, 1_000);
  const tz = tzOf(b?.tz);
  if (!tz || !demoPeople().some((p) => p.tz === tz)) return fail(400, 'זה לא אחד המשתמשים לדוגמה.');
  // once a day, while nobody is in it, the demo goes back to its start
  await dailyReset().catch((e) => console.error('demo daily reset', e));
  if (!staffMember(await schoolData(), tz)) return fail(403, 'המשתמש הזה הוסר מרשימת הצוות בהדגמה. בחרו מישהו אחר.');
  // a session belongs to an account (without a password: the quick sign-in needs none)
  await prisma.account.upsert({ where: { tz }, create: { tz }, update: {} });
  await audit(req, tz, 'login-demo');
  return json({ ok: true }, 200, { 'Set-Cookie': await startSession(tz) });
}
