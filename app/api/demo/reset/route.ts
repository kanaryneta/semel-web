import { del, list } from '@vercel/blob';
import { PREFIX, blobReady } from '../../../../server/files';
import { fail, json, sameOrigin } from '../../../../server/http';
import { resetDemo, schoolData, staffMember } from '../../../../server/school';
import { hasRole } from '../../../../src/config/demoSchool';
import { audit, currentTz } from '../../../../server/session';

/** Back to the demo's start, for everyone. Only on a demo server (SEMEL_DEMO=1), and only by the inclusion coordinator. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, 'הבקשה נחסמה.');
  if (process.env.SEMEL_DEMO !== '1') return fail(403, 'זה לא שרת הדגמה.');
  const tz = await currentTz(req);
  if (!tz) return fail(401, 'צריך להיכנס שוב.');
  if (!hasRole(staffMember(await schoolData(), tz), 'hachala')) return fail(403, 'רק רכזת ההכלה יכולה לאפס את נתוני ההדגמה.');
  await resetDemo(tz);
  // and the files in the students' folders, of this environment only
  if (blobReady()) {
    let cursor: string | undefined;
    do {
      const page = await list({ prefix: PREFIX, cursor, limit: 1000 });
      if (page.blobs.length) await del(page.blobs.map((b) => b.url));
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);
  }
  await audit(req, tz, 'demo-reset');
  return json({ ok: true });
}
