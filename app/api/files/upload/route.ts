import { handleUpload, type HandleUploadBody } from '@vercel/blob/client';
import { accessOf } from '../../../../server/data';
import { DEMO_MAX_BYTES, DEMO_MAX_UPLOADS, isDemo } from '../../../../server/demo';
import { MAX_BYTES, TYPES, blobReady, placeOf } from '../../../../server/files';
import { fail, json, sameOrigin } from '../../../../server/http';
import { audit, currentTz, ipWait } from '../../../../server/session';

/**
 * Gives the browser a short-lived permission to upload one file straight to Blob
 * (a server function takes at most 4.5 MB, and scans are bigger), only into a page she fills.
 * The file's id is then written in the student's file like any other change, and checked there again.
 */
export async function POST(req: Request) {
  if (!blobReady()) return fail(503, 'שמירת קבצים בשרת עוד לא הוגדרה.');
  if (!sameOrigin(req)) return fail(403, 'הבקשה נחסמה.');
  const tz = await currentTz(req);
  if (!tz) return fail(401, 'צריך להיכנס שוב.');
  // the demo is open to anyone: smaller files, and not too many
  const demo = isDemo();
  const wait = demo ? await ipWait(req, ['file-upload'], DEMO_MAX_UPLOADS, 3600_000) : 0;
  if (wait) return fail(429, `בגרסת ההדגמה אפשר להעלות עד ${DEMO_MAX_UPLOADS} קבצים בשעה. נסו שוב בעוד ${wait} דקות.`);
  const body = (await req.json().catch(() => null)) as HandleUploadBody | null;
  if (!body) return fail(400, 'בקשה לא תקינה.');
  try {
    const result = await handleUpload({
      body,
      request: req,
      onBeforeGenerateToken: async (pathname) => {
        const at = placeOf(pathname);
        if (!at || !(await accessOf(tz)).edits(at.sid, at.sec)) throw new Error('denied');
        await audit(req, tz, 'file-upload', pathname);
        return { allowedContentTypes: TYPES, maximumSizeInBytes: demo ? DEMO_MAX_BYTES : MAX_BYTES, addRandomSuffix: true };
      },
    });
    return json(result);
  } catch (e) {
    return (e as Error).message === 'denied'
      ? fail(403, 'אין לך הרשאה להוסיף קבצים לעמוד הזה.')
      : fail(400, 'לא הצלחנו להעלות את הקובץ. נסו שוב.');
  }
}
