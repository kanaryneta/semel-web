import { after } from 'next/server';
import { BadPatch, Conflict, Denied, checkPatch, load, save } from '../../../server/data';
import { body, fail, json, sameOrigin } from '../../../server/http';
import { schoolData, staffMember } from '../../../server/school';
import { pushNewSafe } from '../../../server/push';
import { audit, currentTz, endSession } from '../../../server/session';

/** The signed-in person (תעודת זהות), if she is still on the staff; otherwise the answer to send. */
async function who(req: Request): Promise<string | Response> {
  const tz = await currentTz(req);
  const gone = !tz ? 'צריך להיכנס שוב.' : !staffMember(await schoolData(), tz) ? 'את/ה כבר לא ברשימת הצוות של בית הספר.' : null;
  if (gone) return fail(401, gone, {}, { 'Set-Cookie': await endSession(req) });
  return tz!;
}

/** Everything (the first load), or ?since=<time> for what changed since then. */
export async function GET(req: Request) {
  const tz = await who(req);
  if (tz instanceof Response) return tz;
  const s = new URL(req.url).searchParams.get('since');
  const since = s ? new Date(s) : null;
  if (since && Number.isNaN(since.getTime())) return fail(400, 'since');
  return json(await load(tz, since));
}

/** Saves changes (see src/lib/sync.ts). */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, 'הבקשה נחסמה.');
  const tz = await who(req);
  if (tz instanceof Response) return tz;
  try {
    const patch = checkPatch(await body(req));
    const out = await save(tz, patch);
    // what this change put in other people's bells goes to their phones too (after the answer, not holding it up)
    if (patch.school || patch.recs) after(() => pushNewSafe(tz));
    return json(out);
  } catch (e) {
    if (e instanceof Conflict) return fail(409, 'מישהו אחר כבר העביר את בית הספר לשנה הבאה. הנתונים נטענים מחדש.');
    if (e instanceof BadPatch) return fail(400, 'השינוי לא נשמר: הוא לא במבנה הנכון.');
    if (e instanceof Denied) {
      await audit(req, tz, 'edit-denied', e.message.slice(0, 200));
      return fail(403, 'השינוי לא נשמר: אין לך הרשאה לשנות את זה. הנתונים נטענים מחדש.');
    }
    throw e;
  }
}
