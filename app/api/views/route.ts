import { accessOf } from '../../../server/data';
import { body, fail, json, sameOrigin } from '../../../server/http';
import { audit, currentTz } from '../../../server/session';

/** Writes in the audit log that the signed-in person opened a file: { target: "student:12" } or { target: "archive:<key>" }. Only a file she may see. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, 'הבקשה נחסמה.');
  const tz = await currentTz(req);
  if (!tz) return fail(401, 'צריך להיכנס שוב.');
  const target = (await body<{ target?: unknown }>(req, 1000))?.target;
  const [, kind, key] = (typeof target === 'string' && /^(student|archive):(.{1,100})$/.exec(target)) || [];
  if (!kind) return fail(400, 'הבקשה לא במבנה הנכון.');
  const access = await accessOf(tz);
  const ok = kind === 'student'
    ? /^\d+$/.test(key) && access.sees(Number(key))
    : access.s.archiveFiles().some((f) => f.key === key);
  if (!ok) return fail(404, 'התיק לא נמצא.');
  await audit(req, tz, 'view', `${kind}:${key}`);
  return json({ ok: true });
}
