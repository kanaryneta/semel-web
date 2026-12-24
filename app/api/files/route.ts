import { del, get } from '@vercel/blob';
import { accessOf } from '../../../server/data';
import { blobReady, placeOf } from '../../../server/files';
import { fail, json, sameOrigin } from '../../../server/http';
import { audit, currentTz } from '../../../server/session';

/** Opens a file in a student's folder: ?id=<the file's id>&name=<its name, for saving>. Only for who may see that page. */
export async function GET(req: Request) {
  if (!blobReady()) return fail(503, 'שמירת קבצים בשרת עוד לא הוגדרה.');
  const tz = await currentTz(req);
  if (!tz) return fail(401, 'צריך להיכנס שוב.');
  const q = new URL(req.url).searchParams;
  const id = q.get('id');
  const at = placeOf(id);
  const access = at && (await accessOf(tz));
  if (!at || !access || !access.seesPage(at.sid, at.sec) || !access.lists(at.sid, at.sec, id!)) return fail(404, 'הקובץ לא נמצא.');
  const r = await get(id!, { access: 'private' }).catch(() => null);
  if (!r || r.statusCode !== 200 || !r.stream) return fail(404, 'הקובץ לא נמצא.');
  // taken hold of at once: left alone while the log is written, Node may cancel it, and the file would arrive empty
  const body = r.stream.pipeThrough(new TransformStream());
  // every opening of a file is written in the audit log; the small picture in the list under a name of its own
  await audit(req, tz, q.get('preview') === '1' ? 'file-preview' : 'file-open', id!);
  const name = (q.get('name') || 'קובץ').slice(0, 120);
  return new Response(body, {
    headers: {
      'Content-Type': r.blob.contentType || 'application/octet-stream',
      'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(name)}`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

/** Deletes a file: only who fills that page. */
export async function DELETE(req: Request) {
  if (!blobReady()) return fail(503, 'שמירת קבצים בשרת עוד לא הוגדרה.');
  if (!sameOrigin(req)) return fail(403, 'הבקשה נחסמה.');
  const tz = await currentTz(req);
  if (!tz) return fail(401, 'צריך להיכנס שוב.');
  const id = new URL(req.url).searchParams.get('id');
  const at = placeOf(id);
  if (!at || !(await accessOf(tz)).edits(at.sid, at.sec)) return fail(403, 'אין לך הרשאה למחוק את הקובץ.');
  await del(id!).catch(() => {});
  await audit(req, tz, 'file-delete', id!);
  return json({ ok: true });
}
