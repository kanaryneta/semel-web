/**
 * A check of taking in teachers from an Excel file (src/lib/staffImport.ts), with no database:
 *   npx tsx scripts/test-staff-import.ts
 */
import * as XLSX from 'xlsx';
import { ALL_CLASSES, BASE_SCHOOL, ROLES, SEED_ASSIGN, SEED_USERS, applySchool, rolesOf } from '../src/config/demoSchool';
import { findHeader } from '../src/lib/mashov';
import { guessTeacherField, parseGrades, parseRoles, planTeachers, teacherRowsFrom } from '../src/lib/staffImport';
import { makeId } from '../src/lib/util';

let failed = 0;
const check = (name: string, ok: boolean, more = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !more ? '' : `  (${more})`}`); if (!ok) failed++; };

// ---- single cells ----
check('header: ת.ז. / תפקיד / דוא"ל / נייד', guessTeacherField('ת.ז.') === 'tz' && guessTeacherField('תפקיד') === 'roles' && guessTeacherField('דוא"ל') === 'mail' && guessTeacherField('טלפון נייד') === 'phone');
check('header: מחנך/ת כיתה → homeroom; שכבה → grades', guessTeacherField('מחנך/ת כיתה') === 'homeroom' && guessTeacherField('שכבה') === 'grades');
check('header: שם המורה → full name; מין → gender', guessTeacherField('שם המורה') === 'full' && guessTeacherField('מין') === 'gender');
check('roles: "מחנכת ומורה למתמטיקה"', parseRoles('מחנכת ומורה למתמטיקה')?.join() === 'mechanech,morah');
check('roles: "יועצת, מורה לאנגלית"', parseRoles('יועצת, מורה לאנגלית')?.join() === 'yoetzet,english');
check('roles: מת"לית / רכזת שכבה / רכזת הכלה', parseRoles('מת"לית')?.join() === 'matal' && parseRoles('רכזת שכבה')?.join() === 'rakezet' && parseRoles('רכזת הכלה')?.join() === 'hachala');
check('roles: "מורה" alone is a subject teacher', parseRoles('מורה')?.join() === 'morah');
check('roles: something unknown', parseRoles('שרת') === null);
check('roles: other subjects and a subject coordinator are subject teachers', ['מורה להיסטוריה', 'מורה לחינוך גופני', 'רכזת מדעים'].every((t) => parseRoles(t)?.join() === 'morah'));
check('a history teacher is shown as "מורה", not as a maths teacher', planTeachers(teacherRowsFrom([['ת.ז.', 'שם פרטי', 'שם משפחה', 'תפקיד'], [makeId('07788990'), 'דן', 'כץ', 'מורה להיסטוריה']], 0, ['tz', 'first', 'last', 'roles']), { users: [], assign: [], classes: [], me: 'x', today: '2026-11-08' }).added[0]?.sub === 'מורה');
check('grades: "ז, ח" / "ח׳ וט׳" / 9', parseGrades('ז, ח')?.join() === 'ז׳,ח׳' && parseGrades('ח׳ וט׳')?.join() === 'ח׳,ט׳' && parseGrades(9)?.join() === 'ט׳');

// ---- a staff file ----
applySchool(BASE_SCHOOL);
const homeroomH1 = SEED_ASSIGN.find((a) => a.cls === 'ח׳1' && a.hat === 'homeroom')!.who;
const english = SEED_USERS.find((u) => u.tz === ROLES.english.id)!;
const t1 = makeId('21345678'), t2 = makeId('31122334'), t3 = makeId('04455667');
const sheet = [
  ['רשימת עובדי הוראה'],
  [],
  ['ת.ז.', 'שם פרטי', 'שם משפחה', 'תפקיד', 'שכבה', 'מחנך/ת כיתה', 'טלפון נייד', 'דוא"ל', 'מין'],
  [+t1, 'מירי', 'אלון', 'מחנכת', '', 'ח׳1', '0521234567', 'miri@school.org.il', 'נקבה'],
  [+t2, 'יגאל', 'שמיר', 'יועץ', 'ט', '', '050-7654321', '', 'זכר'],
  [+english.tz, english.name.split(' ')[0], english.name.split(' ').slice(1).join(' '), 'מורה לאנגלית, רכז שכבה', 'ח', '', '', 'david@school.org.il', ''],
  [+t3, 'רינת', 'בר', 'רכזת שכבה', '', '', '', '', ''],
  ['123456789', 'שגוי', 'מספר', 'מורה', '', '', '', '', ''],
  [+makeId('05566778'), 'נועה', 'כהן', 'מורה', '', 'י׳1', '', '', ''],
  [+t1, 'מירי', 'אלון', 'מחנכת', '', '', '', '', ''],
  [+makeId('06677889'), 'רוני', 'רז', 'מחנכת', '', '', '', '', ''],
];
const wb = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(sheet), 'צוות');
const back = XLSX.read(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }), { type: 'array' });
const grid = XLSX.utils.sheet_to_json<unknown[]>(back.Sheets[back.SheetNames[0]], { header: 1, raw: true, defval: '', blankrows: true });
const h = findHeader(grid, guessTeacherField);
check('the header row is found', h?.row === 2 && h.map.slice(0, 9).every(Boolean), JSON.stringify(h));
const rows = teacherRowsFrom(grid, h!.row, h!.map);
check('every line is read', rows.length === 8, String(rows.length));
check('phone and email cleaned', rows[0].phone === '052-1234567' && rows[0].mail === 'miri@school.org.il' && rows[0].homeroom?.join() === 'ח׳1');
check('an 8-digit ID number says a digit is missing', /חסרה ספרה/.test(teacherRowsFrom([['ת.ז.'], [24843055]], 0, ['tz'])[0].bad ?? ''));
check('a class outside the middle school is marked', /כיתה/.test(rows[5].bad ?? ''), JSON.stringify(rows[5]));

// first without deciding: ח׳1 already has a homeroom teacher, so it is asked about and left as it is
const asked = planTeachers(rows, { users: SEED_USERS, assign: SEED_ASSIGN, classes: ALL_CLASSES, me: 'בשמת כנרי', today: '2026-11-08' });
const conflict = asked.conflicts[0];
check('ח׳1 having a homeroom teacher is asked about', asked.conflicts.length === 1 && conflict.kind === 'taken' && conflict.cls === 'ח׳1' && conflict.other === homeroomH1, JSON.stringify(asked.conflicts));
check('without ticking it, ח׳1 keeps its teacher and מירי comes in without the class',
  asked.assign.some((a) => a.cls === 'ח׳1' && a.hat === 'homeroom' && a.who === homeroomH1) && asked.added[0].sub.includes('בלי השיבוץ ל-ח׳1'.replace('-', '')) && rolesOf(asked.users.find((u) => u.tz === t1)!).join() === 'morah');
const plan = planTeachers(rows, { users: SEED_USERS, assign: SEED_ASSIGN, classes: ALL_CLASSES, me: 'בשמת כנרי', today: '2026-11-08', replace: new Set([conflict.key]) });
check('new teachers: מירי, יגאל and רוני', plan.added.map((a) => a.name).join() === 'מירי אלון,יגאל שמיר,רוני רז', JSON.stringify(plan.added));
check('מירי takes ח׳1 from its homeroom teacher', plan.added[0].sub.includes(`במקום ${homeroomH1}`) && plan.assign.some((a) => a.cls === 'ח׳1' && a.hat === 'homeroom' && a.who === 'מירי אלון'));
const miri = plan.users.find((u) => u.tz === t1)!;
check('מירי is a homeroom teacher, with her email and the last digits of her phone', rolesOf(miri).join() === 'mechanech' && miri.mail === 'miri@school.org.il' && miri.phone === '4567');
const yigal = plan.users.find((u) => u.tz === t2)!;
check('יגאל: counsellor of ט׳, addressed as a man', rolesOf(yigal).join() === 'yoetzet' && yigal.grades?.yoetzet?.join() === 'ט׳' && yigal.male === true);
const roni = plan.users.find((u) => u.tz === makeId('06677889'))!;
check('"מחנכת" with no class waits as a teacher', rolesOf(roni).join() === 'morah' && plan.added[2].sub.includes('משבצים לכיתה'));
const david = plan.users.find((u) => u.tz === english.tz)!;
check('the English teacher keeps his name, gains the grade coordinator role and an email', david.name === english.name && rolesOf(david).includes('english') && rolesOf(david).includes('rakezet') && david.grades?.rakezet?.join() === 'ח׳' && david.mail === 'david@school.org.il');
check('his update lists what changed', plan.updated.length === 1 && plan.updated[0].fields.some((f) => f.includes('רכז')) && plan.updated[0].fields.includes('דוא״ל'), JSON.stringify(plan.updated));
check('problems: grade coordinator with no grade, wrong ID, unknown class, twice', plan.problems.length === 4, JSON.stringify(plan.problems));
check('no one was removed', plan.users.length === SEED_USERS.length + 3);

// the same file again: nothing more to change
const again = planTeachers(rows, { users: plan.users, assign: plan.assign, classes: ALL_CLASSES, me: 'בשמת כנרי', today: '2026-11-09' });
check('the second time there is nothing to ask', !again.conflicts.length, JSON.stringify(again.conflicts));

// a homeroom teacher of one class whom the file gives another class: asked whether to move her
const hr = SEED_ASSIGN.find((a) => a.cls === 'ח׳2' && a.hat === 'homeroom')!.who;
const hrUser = SEED_USERS.find((u) => u.name === hr)!;
const moveRows = [{ line: 2, tz: hrUser.tz, homeroom: ['ח׳4'] }];
const ctxM = { users: SEED_USERS, assign: SEED_ASSIGN.filter((a) => !(a.cls === 'ח׳4' && a.hat === 'homeroom')), classes: ALL_CLASSES, me: 'x', today: '2026-11-08' };
const notMoved = planTeachers(moveRows, ctxM);
check('a teacher who already has a class: asked before moving', notMoved.conflicts.length === 1 && notMoved.conflicts[0].kind === 'moves' && notMoved.conflicts[0].other === 'ח׳2' && notMoved.same === 1 && !notMoved.assign.some((a) => a.cls === 'ח׳4' && a.hat === 'homeroom'), JSON.stringify(notMoved));
const moved = planTeachers(moveRows, { ...ctxM, replace: new Set([notMoved.conflicts[0].key]) });
check('ticked: she moves, and her old class is left without a homeroom teacher', moved.assign.some((a) => a.cls === 'ח׳4' && a.hat === 'homeroom' && a.who === hr) && !moved.assign.some((a) => a.cls === 'ח׳2' && a.hat === 'homeroom') && moved.updated[0]?.fields.some((f) => f.includes('עוזב/ת את ח׳2')), JSON.stringify(moved.updated));
check('uploading the same file again changes nothing', !again.added.length && !again.updated.length && again.same === 4, JSON.stringify({ a: again.added, u: again.updated, s: again.same }));

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
