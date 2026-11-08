import { body, fail, json, sameOrigin } from '../../../../server/http';
import { importPupils } from '../../../../server/pupils';
import { schoolData, staffMember } from '../../../../server/school';
import { audit, currentTz } from '../../../../server/session';
import { hasRole } from '../../../../src/config/demoSchool';
import { MAX_ROWS, cleanRow, type PupilRow } from '../../../../src/lib/mashov';

/**
 * The inclusion coordinator takes in students' details from a Mashov file: { rows, save }.
 * Without `save`: what it would change (the preview). With it: saves, and every app takes it in on its next sync.
 */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, 'הבקשה נחסמה.');
  const tz = await currentTz(req);
  if (!tz) return fail(401, 'צריך להיכנס שוב.');
  if (!hasRole(staffMember(await schoolData(), tz), 'hachala')) return fail(403, 'רק רכזת ההכלה קולטת תלמידים ממשוב.');
  const b = await body<{ rows?: unknown; save?: unknown }>(req, 6_000_000);
  if (!b || !Array.isArray(b.rows) || !b.rows.length) return fail(400, 'בקובץ לא נמצאו שורות של תלמידים.');
  if (b.rows.length > MAX_ROWS) return fail(400, `בקובץ יותר מ-${MAX_ROWS} שורות. מחלקים אותו לכמה קבצים.`);
  const rows = b.rows.map(cleanRow);
  if (rows.some((r) => !r)) return fail(400, 'הקובץ לא נקלט: הוא לא במבנה הנכון.');
  const save = b.save === true;
  const out = await importPupils(tz, rows as PupilRow[], save);
  if (save && (out.added.length || out.updated.length)) await audit(req, tz, 'mashov-import', `added:${out.added.length} updated:${out.updated.length} classes:${out.newClasses.join(',')}`.slice(0, 500));
  return json(out);
}
