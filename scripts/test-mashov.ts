/**
 * A check of taking in students from Mashov (src/lib/mashov.ts), with no database:
 *   npx tsx scripts/test-mashov.ts
 * It builds an Excel file shaped like a Mashov export (a title above the headers, ID numbers that lost their zeros,
 * "ח' 2" classes, dates and phones as Excel keeps them), reads it the way the browser does, and follows it through
 * the plan, the students' list and the server's permissions.
 */
import * as XLSX from 'xlsx';
import { BASE_SCHOOL, ROLES, SEED_ASSIGN, SEED_REMOVED, SEED_SEMEL, SEED_USERS, STUDENTS, applySchool, type Pupils } from '../src/config/demoSchool';
import { cleanClass, cleanDate, cleanPhone, findHeader, guessField, planImport, rowsFrom } from '../src/lib/mashov';
import { makeId } from '../src/lib/util';
import { accessFor, Denied } from '../server/access';
import { seed } from '../src/lib/seed';

let failed = 0;
const check = (name: string, ok: boolean, more = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !more ? '' : `  (${more})`}`); if (!ok) failed++; };

// ---- single cells ----
check('header: ת.ז. → id', guessField('ת.ז.') === 'id');
check('header: "שם האב" → parent 1 name', guessField('שם האב') === 'p1name');
check('header: "נייד אם" → parent 2 phone', guessField('נייד אם') === 'p2phone');
check('header: "ת.ז. הורה 1" → parent 1 id', guessField('ת.ז. הורה 1') === 'p1id');
check('header: "דוא"ל הורה 2" → parent 2 mail', guessField('דוא"ל הורה 2') === 'p2mail');
check('header: "שם התלמיד" → full name', guessField('שם התלמיד') === 'full');
check('header: "ארץ לידה" before "לידה"', guessField('ארץ לידה') === 'country' && guessField('תאריך לידה') === 'birth');
check('header: "מקבילה" / "שכבה"', guessField('מקבילה') === 'num' && guessField('שכבה') === 'grade');
check('header: "חוסר ש"ב" → homework', guessField('חוסר ש"ב') === 'attHw');
check('header: the student\'s own phone is not taken', guessField('טלפון נייד') === null);
check('class: ח\' 2 / ח-2 / 8/2 / ח׳2', ["ח' 2", 'ח-2', '8/2', 'ח׳2', 'ח2'].every((c) => cleanClass(c) === 'ח׳2'));
check('class: grade and number columns', cleanClass("ז'", 3) === 'ז׳3' && cleanClass(9, '1') === 'ט׳1');
check('class: outside the middle school', cleanClass('י 2') === null && cleanClass('יא1') === null);
check('date: text and Excel day number', cleanDate('3/5/2012') === '03.05.2012' && cleanDate(41033) === '04.05.2012');
check('phone: the dropped 0 comes back', cleanPhone(501234567) === '050-1234567' && cleanPhone('03-1234567') === '03-1234567');

// ---- a file shaped like a Mashov export ----
const newId = makeId('04456781');
const zeroId = makeId('01234567'); // starts with 0: Excel keeps it as a number without it
const demo = STUDENTS[0];
const sheet = [
  ['דוח פרטי תלמידים - חטיבת ביניים'],
  ['הופק בתאריך 08/11/2026'],
  [],
  ['ת.ז.', 'שם משפחה', 'שם פרטי', 'כיתה', 'תאריך לידה', 'יישוב', 'כתובת', 'שם האב', 'נייד אב', 'שם האם', 'נייד אם', '% נוכחות'],
  [+newId, 'לוי', 'דנה', "ז' 3", new Date(2013, 4, 4), 'רחובות', 'הרצל 1', 'משה לוי', 501112222, 'רינה לוי', '052-3334444', 0.93],
  [+zeroId, 'כהן', 'עמית', 'ח-5', '12/01/2012', 'נס ציונה', '', '', '', '', '', ''],
  [+demo.id, demo.last, demo.first, demo.cls, demo.birth, 'לוד', demo.street, '', '', '', '', ''],
  ['123456789', 'שגוי', 'מספר', "ח' 1", '', '', '', '', '', '', '', ''],
  [+makeId('05556667'), 'בלי', 'כיתה', '', '', '', '', '', '', '', '', ''],
  [+newId, 'לוי', 'דנה', "ז' 3", '', '', '', '', '', '', '', ''],
  ['ת.ז.', 'שם משפחה', 'שם פרטי', 'כיתה', 'תאריך לידה', 'יישוב', 'כתובת', 'שם האב', 'נייד אב', 'שם האם', 'נייד אם', '% נוכחות'],
];
const wb = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(sheet, { cellDates: true }), 'תלמידים');
const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
const back = XLSX.read(buf, { type: 'array', cellDates: true });
const grid = XLSX.utils.sheet_to_json<unknown[]>(back.Sheets[back.SheetNames[0]], { header: 1, raw: true, defval: '', blankrows: true });

const h = findHeader(grid);
check('the header row is found under the title', h?.row === 3, String(h?.row));
check('every column is recognized', !!h && h.map.slice(0, 12).every(Boolean), JSON.stringify(h?.map));
const rows = rowsFrom(grid, h!.row, h!.map);
check('the repeated header line is skipped', rows.length === 6, String(rows.length));
const dana = rows[0];
check('ID number, class, date, phone, percent are cleaned', dana.id === newId && dana.cls === 'ז׳3' && dana.birth === '04.05.2013' && dana.p1?.phone === '050-1112222' && dana.att?.pct === 93, JSON.stringify(dana));
check('the zero in front of an ID number comes back', rows[1].id === zeroId && rows[1].cls === 'ח׳5', JSON.stringify(rows[1]));
check('a parent called "אבי" or "אבא" is not taken for a header', rowsFrom([['שם פרטי', 'שם משפחה', 'שם האב'], ['דנה', 'לוי', 'אבי לוי'], ['רון', 'כהן', 'אבא']], 0, ['first', 'last', 'p1name']).length === 2);
check('a wrong ID number is marked', !!rows[3].bad && /תעודת זהות/.test(rows[3].bad!));

// ---- the plan ----
applySchool(BASE_SCHOOL);
const n0 = STUDENTS.length;
const plan = planImport(rows, { students: STUDENTS, pupils: {}, school: BASE_SCHOOL, today: '2026-11-08' });
check('two new students', plan.added.length === 2 && plan.added.every((p) => p.sid >= n0), JSON.stringify(plan.added));
check('the demo student is updated (city only)', plan.updated.length === 1 && plan.updated[0].sid === 0 && plan.updated[0].fields.join() === 'כתובת', JSON.stringify(plan.updated));
check('three lines can\'t be taken in (wrong ID, no class, twice)', plan.problems.length === 3, JSON.stringify(plan.problems));
check('ח׳5 is a new class', plan.newClasses.join() === 'ח׳5' && plan.classes.includes('ח׳5'));

// ---- the students' list with the details in place ----
const school = { ...BASE_SCHOOL, classes: plan.classes };
applySchool(school, plan.pupils);
const danaSt = STUDENTS.find((st) => st.id === newId);
check('the new student is in her class', danaSt?.cls === 'ז׳3' && danaSt.first === 'דנה' && danaSt.p1.name === 'משה לוי');
check('the demo student keeps her other details', STUDENTS[0].city === 'לוד' && STUDENTS[0].p1.name === demo.p1.name);
applySchool({ ...school, year: school.year + 1, shift: 1 }, plan.pupils);
check('a year later she is a grade up', STUDENTS.find((st) => st.id === newId)?.cls === 'ח׳3');
applySchool(BASE_SCHOOL);
check('without the details, back to the demo\'s list', STUDENTS.length === n0 && STUDENTS[0].city === demo.city);

// the same file again: nothing more to change
applySchool(school, plan.pupils);
const again = planImport(rows, { students: STUDENTS, pupils: plan.pupils, school, today: '2026-11-09' });
check('uploading the same file again changes nothing', !again.added.length && !again.updated.length && again.same === 3, JSON.stringify({ a: again.added, u: again.updated, s: again.same }));

// an attendance report with names and no ID numbers
const att = planImport([{ line: 2, first: 'דנה', last: 'לוי', cls: 'ז׳3', att: { days: 4 } }, { line: 3, first: 'אין', last: 'כזה', att: { days: 1 } }],
  { students: STUDENTS, pupils: plan.pupils, school, today: '2026-11-09' });
check('without ID numbers: matched by name and class', att.updated.length === 1 && att.updated[0].fields.join() === 'נוכחות' && att.problems.length === 1);

// ---- the server's permissions ----
const data: Record<string, unknown> = {
  school, users: SEED_USERS, assign: SEED_ASSIGN, semel: SEED_SEMEL, removed: SEED_REMOVED, pupils: plan.pupils as Pupils,
};
applySchool(BASE_SCHOOL);
const recs = seed();
const english = accessFor(data, recs, ROLES.english.id);
const out = english.schoolFor(data).pupils as Pupils;
const danaSid = String(plan.added.find((p) => p.name === 'דנה לוי')!.sid);
check('a teacher gets the name and class only of a student whose file she doesn\'t see', out[danaSid].first === 'דנה' && !out[danaSid].p1 && out[danaSid].id === '');
const coord = accessFor(data, recs, ROLES.hachala.id);
check('the inclusion coordinator gets all of it', (coord.schoolFor(data).pupils as Pupils)[danaSid].p1?.name === 'משה לוי');
let denied = false;
try { coord.checkSchool(data, { pupils: {} }); } catch (e) { denied = e instanceof Denied; }
check('no one changes the details in a patch, not even the coordinator', denied);
check('sending them unchanged is fine', (() => { try { coord.checkSchool(data, { pupils: data.pupils }); return true; } catch { return false; } })());

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
