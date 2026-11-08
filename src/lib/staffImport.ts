/**
 * Taking in the staff from an Excel file (exported from Mashov or kept by the school): who each teacher is,
 * her roles, phone and email, and the class she is homeroom teacher of.
 * The inclusion coordinator uploads it in "שיבוץ מורים"; the browser reads the sheet (components/ExcelImport.tsx),
 * and what to save goes to the server as a change to the staff list, which only she may make (server/access.ts).
 *
 * - A teacher is matched by her ID number. One who isn't in the system yet is added.
 * - A teacher already in the system keeps her name and her assignments: the file adds roles she didn't have,
 *   and updates her phone, email and form of address. Nothing is taken away, and no one is removed.
 */
import type { RoleKey, User } from '../types';
import { GRADE_ORDER, PER_GRADE, ROLE_LABEL, ROLE_ORDER, SHORT_M, rolesOf, setRoles, type Assignment } from '../config/demoSchool';
import { cleanClass, cleanId, cleanMail, cleanPhone, gradeLetter, headerAgain, normHeader, splitName, text } from './mashov';
import { validId } from './util';

export type TFieldKey = 'tz' | 'last' | 'first' | 'full' | 'roles' | 'grades' | 'homeroom' | 'phone' | 'mail' | 'gender';

export const TFIELD_LABEL: Record<TFieldKey, string> = {
  tz: 'תעודת זהות',
  last: 'שם משפחה',
  first: 'שם פרטי',
  full: 'שם מלא (משפחה ופרטי בעמודה אחת)',
  roles: 'תפקיד (אפשר כמה, למשל "יועצת, מורה לאנגלית")',
  grades: 'שכבה (לרכזת שכבה וליועצת)',
  homeroom: 'מחנך/ת של כיתה (למשל ח׳2)',
  phone: 'טלפון נייד',
  mail: 'דוא״ל',
  gender: 'לשון פנייה (זכר / נקבה)',
};
export const TFIELDS = Object.keys(TFIELD_LABEL) as TFieldKey[];

/** The detail a column header of a staff file names, or null. */
export function guessTeacherField(header: unknown): TFieldKey | null {
  const h = normHeader(header);
  if (!h) return null;
  if (/תז|זהות/.test(h)) return 'tz';
  if (/דואל|מייל|email|mail/i.test(h)) return 'mail';
  if (/טלפון|נייד|פלאפון|סלולרי/.test(h)) return 'phone';
  if (/^מין$|מגדר|לשון פני|זכר|נקבה/.test(h)) return 'gender';
  if (/משפחה/.test(h) && !/פרטי/.test(h)) return 'last';
  if (/פרטי/.test(h) && !/משפחה/.test(h)) return 'first';
  if (/מחנכ|מחנך|כיתת חינוך|^חינוך$|^כית|^כתה/.test(h)) return 'homeroom';
  if (/שכב/.test(h)) return 'grades';
  if (/תפקיד|משרה|מקצוע|הגדרה/.test(h)) return 'roles';
  if (/^(שם|שם ה?מורה|שם ה?עובד(ת)?|שם מלא|ה?מורה|ה?עובד(ת)?|איש צוות)$/.test(h)) return 'full';
  return null;
}

/** The roles a cell names: "מחנכת ומורה למתמטיקה", "יועצת שכבה", "מת\"לית". null: something not understood. */
export function parseRoles(x: unknown): RoleKey[] | null {
  const h = normHeader(x);
  if (!h) return [];
  const out = new Set<RoleKey>();
  if (/הכלה/.test(h)) out.add('hachala');
  if (/רכז\S* ?שכב|רכזת שכבה|רכז שכבה/.test(h)) out.add('rakezet');
  if (/יועצ|יועץ/.test(h)) out.add('yoetzet');
  if (/מתל|לקוי/.test(h)) out.add('matal');
  if (/פסיכולוג/.test(h)) out.add('psych');
  if (/מחנכ|מחנך/.test(h)) out.add('mechanech');
  if (/אנגלית/.test(h)) out.add('english');
  if (/שילוב/.test(h)) out.add('shiluv');
  if (/סל אישי/.test(h)) out.add('sal');
  // a teacher of any other subject (history, science, a subject coordinator): in the system, a subject teacher (מורה)
  if (/מתמטיקה|חשבון/.test(h) || (!out.size && /מורה|מקצוע|הוראה|רכז/.test(h))) out.add('morah');
  return out.size ? ROLE_ORDER.filter((r) => out.has(r)) : null;
}

/** "ח", "ז, ח", "ח׳ וט׳", "8" → the grades, in order. null: something that isn't ז׳–ט׳. */
export function parseGrades(x: unknown): string[] | null {
  const parts = text(x).replace(/ו(?=[זחט]['׳"]?\b|[זחט]['׳"]?$)/g, ' ').split(/[\s,;/|+]+/).filter(Boolean);
  const gs: string[] = [];
  for (const p of parts) { const g = gradeLetter(p); if (g === null) return null; if (g) gs.push(g); }
  return GRADE_ORDER.filter((g) => gs.includes(g));
}

/** One teacher's line from the file, cleaned. */
export interface TeacherRow {
  line: number;
  tz?: string;
  first?: string;
  last?: string;
  roles?: RoleKey[];
  grades?: string[];
  /** the classes she is homeroom teacher of */
  homeroom?: string[];
  /** mobile number, 05X-XXXXXXX */
  phone?: string;
  mail?: string;
  male?: boolean;
  /** a subject teacher of something other than maths ("מורה להיסטוריה"): shown as "מורה", not "מורה למתמטיקה" */
  otherSubject?: boolean;
  bad?: string;
}

/** The details of each line, by the columns she chose. */
export function teacherRowsFrom(grid: unknown[][], headerRow: number, map: (TFieldKey | null)[], familyFirst = true): TeacherRow[] {
  const col = (f: TFieldKey) => map.indexOf(f);
  const out: TeacherRow[] = [];
  for (let r = headerRow + 1; r < grid.length; r++) {
    const cells = grid[r] ?? [];
    const v = (f: TFieldKey) => { const k = col(f); return k < 0 ? undefined : cells[k]; };
    if (!map.some((f, k) => f && text(cells[k]))) continue;
    if (headerAgain(cells, map, guessTeacherField)) continue;
    const row: TeacherRow = { line: r + 1 };
    const bad: string[] = [];
    if (col('tz') >= 0) {
      const tz = cleanId(v('tz'));
      if (!tz || !validId(tz)) bad.push(`תעודת זהות לא תקינה (${text(v('tz')) || 'ריק'})`);
      else row.tz = tz;
    }
    let first = text(v('first')), last = text(v('last'));
    if (!first && !last && col('full') >= 0) ({ first, last } = splitName(v('full'), familyFirst));
    if (first) row.first = first;
    if (last) row.last = last;
    if (col('roles') >= 0 && text(v('roles'))) {
      const rs = parseRoles(v('roles'));
      if (!rs) bad.push(`תפקיד לא מוכר (${text(v('roles'))})`);
      else if (rs.length) row.roles = rs;
      if (rs?.includes('morah') && !/מתמטיקה|חשבון/.test(normHeader(v('roles')))) row.otherSubject = true;
    }
    if (col('grades') >= 0 && text(v('grades'))) {
      const gs = parseGrades(v('grades'));
      if (!gs) bad.push(`שכבה לא מוכרת (${text(v('grades'))})`);
      else if (gs.length) row.grades = gs;
    }
    if (col('homeroom') >= 0 && text(v('homeroom'))) {
      const cs = text(v('homeroom')).split(/[,;|+]|\s+ו(?=[זחט])/).map((c) => cleanClass(c.trim()));
      if (cs.some((c) => c === null)) bad.push(`כיתה לא מוכרת (${text(v('homeroom'))})`);
      else row.homeroom = [...new Set(cs.filter(Boolean) as string[])];
    }
    if (col('phone') >= 0 && text(v('phone'))) {
      const ph = cleanPhone(v('phone'));
      if (!/^05\d-\d{7}$/.test(ph)) bad.push(`טלפון נייד לא תקין (${text(v('phone'))})`);
      else row.phone = ph;
    }
    if (col('mail') >= 0 && text(v('mail'))) {
      const m = cleanMail(v('mail'));
      if (!m) bad.push(`דוא״ל לא תקין (${text(v('mail'))})`);
      else row.mail = m;
    }
    if (col('gender') >= 0 && text(v('gender'))) {
      const g = normHeader(v('gender')).toLowerCase();
      if (/^(ז|זכר|בן|m|male|גבר)$/.test(g)) row.male = true;
      else if (/^(נ|נקבה|בת|f|female|אישה)$/.test(g)) row.male = false;
      else bad.push(`לשון פנייה לא מובנת (${text(v('gender'))})`);
    }
    if (bad.length) row.bad = bad.join(' · ');
    out.push(row);
  }
  return out;
}

export interface TeacherPlan {
  added: { tz: string; name: string; sub: string; line: number }[];
  updated: { tz: string; name: string; sub: string; line: number; fields: string[] }[];
  same: number;
  problems: { line: number; name: string; why: string }[];
  /** the staff list and the assignments after the upload */
  users: User[];
  assign: Assignment[];
}

/** "יועצת, מורה לאנגלית" (for a man: "יועץ") */
const roleList = (rks: RoleKey[], male?: boolean, otherSubject?: boolean) =>
  rks.map((r) => (r === 'morah' && otherSubject ? 'מורה' : male && SHORT_M[r] && r !== 'mechanech' ? SHORT_M[r] : ROLE_LABEL[r])).join(', ');

/**
 * Who each row is, and what the upload would change. Nothing is changed here: the result says what to save.
 * `classes`: the school's classes (a homeroom class must be one of them).
 */
export function planTeachers(rows: TeacherRow[], ctx: { users: User[]; assign: Assignment[]; classes: string[]; me: string; today: string }): TeacherPlan {
  const users: User[] = JSON.parse(JSON.stringify(ctx.users));
  let assign: Assignment[] = JSON.parse(JSON.stringify(ctx.assign));
  const plan: TeacherPlan = { added: [], updated: [], same: 0, problems: [], users, assign };
  const seenTz = new Map<string, number>();
  const homeBy = new Map<string, number>();

  for (const row of rows) {
    const name = `${row.first ?? ''} ${row.last ?? ''}`.trim() || (row.tz ? `ת״ז ${row.tz}` : '—');
    const problem = (why: string) => plan.problems.push({ line: row.line, name, why });
    if (row.bad) { problem(row.bad); continue; }
    if (!row.tz) { problem('אין תעודת זהות: איתה המורה נכנס/ת למערכת'); continue; }
    if (seenTz.has(row.tz)) { problem(`מופיע/ה פעמיים בקובץ (גם בשורה ${seenTz.get(row.tz)})`); continue; }
    seenTz.set(row.tz, row.line);
    const missing = (row.homeroom ?? []).filter((c) => !ctx.classes.includes(c));
    if (missing.length) { problem(`אין במערכת כיתה ${missing.join(', ')}. קולטים קודם את התלמידים, ואז הכיתה נוספת`); continue; }
    const twice = (row.homeroom ?? []).find((c) => homeBy.has(c));
    if (twice) { problem(`גם בשורה ${homeBy.get(twice)} יש מחנך/ת לכיתה ${twice}`); continue; }

    const u = users.find((x) => x.tz === row.tz);
    const was = u ? rolesOf(u) : [];
    // the roles she will have: what she had, what the file adds, and homeroom teacher of the classes it gives
    const want = [...new Set([...was, ...(row.roles ?? []), ...(row.homeroom?.length ? ['mechanech' as RoleKey] : [])])];
    // a homeroom teacher is one who has a class: "מחנכת" with no class in the file or in the system waits for one, as a teacher
    const hasHome = !!row.homeroom?.length || (!!u && assign.some((a) => a.who === u.name && a.hat === 'homeroom'));
    const noClass = want.includes('mechanech') && !hasHome;
    const kept = want.filter((r) => r !== 'mechanech' || hasHome);
    const many = kept.length > 1 ? kept.filter((r) => r !== 'morah' || (row.roles ?? []).includes('morah') || was.includes('morah')) : kept;
    const roles: RoleKey[] = many.length ? many : ['morah'];
    const per = roles.filter((r) => PER_GRADE.includes(r));
    const grades = (r: RoleKey) => GRADE_ORDER.filter((g) => (row.grades ?? []).includes(g) || (u?.grades?.[r] ?? []).includes(g));
    const noGrade = per.filter((r) => !grades(r).length);
    if (noGrade.length) { problem(`חסרה שכבה ל${roleList(noGrade)}: עמודה של שכבה (ז׳, ח׳ או ט׳)`); continue; }

    if (!u) {
      if (!row.first || !row.last) { problem(`מורה חדש/ה בלי ${[!row.first && 'שם פרטי', !row.last && 'שם משפחה'].filter(Boolean).join(' ו')}`); continue; }
      const full = `${row.first} ${row.last}`;
      if (users.some((x) => x.name === full)) { problem(`כבר יש במערכת מורה בשם ${full}, עם תעודת זהות אחרת`); continue; }
      const nu: User = {
        tz: row.tz, name: full, first: row.first, role: 'morah', phone: (row.phone ?? '').replace(/\D/g, '').slice(-4),
        ...(row.mail && { mail: row.mail }), ...(row.male && { male: true }), addedBy: ctx.me, addedOn: ctx.today,
      };
      setRoles(nu, roles);
      if (per.length) nu.grades = Object.fromEntries(per.map((r) => [r, grades(r)]));
      users.push(nu);
      const replaced = setHomeroom(row, nu.name);
      plan.added.push({ tz: row.tz, name: full, sub: roleList(rolesOf(nu), nu.male, row.otherSubject) + homeNote(row, replaced) + (noClass ? ' (מחנך/ת: משבצים לכיתה אחר כך)' : ''), line: row.line });
      continue;
    }

    const fields: string[] = [];
    const added = roles.filter((r) => !was.includes(r));
    if (added.length) fields.push(`תפקיד: ${roleList(added, u.male, row.otherSubject)}`);
    const moreGrades = per.filter((r) => grades(r).join() !== (u.grades?.[r] ?? []).join());
    if (moreGrades.length) fields.push('שכבה');
    const ph = row.phone?.replace(/\D/g, '').slice(-4);
    if (ph && ph !== u.phone) fields.push('טלפון');
    if (row.mail && row.mail !== u.mail) fields.push('דוא״ל');
    if (row.male !== undefined && row.male !== !!u.male) fields.push('לשון פנייה');
    const newHome = (row.homeroom ?? []).filter((c) => !assign.some((a) => a.cls === c && a.hat === 'homeroom' && a.who === u.name));
    const prev = newHome.map((c) => assign.find((a) => a.cls === c && a.hat === 'homeroom')?.who).filter(Boolean);
    if (newHome.length) fields.push(`מחנך/ת ${newHome.join(', ')}${prev.length ? ` במקום ${prev.join(', ')}` : ''}`);
    (row.homeroom ?? []).forEach((c) => homeBy.set(c, row.line));
    if (!fields.length) { plan.same++; continue; }
    if (added.length) setRoles(u, roles);
    if (per.length) u.grades = { ...u.grades, ...Object.fromEntries(per.map((r) => [r, grades(r)])) };
    if (ph) u.phone = ph;
    if (row.mail) u.mail = row.mail;
    if (row.male === true) u.male = true;
    if (row.male === false) delete u.male;
    setHomeroom(row, u.name);
    plan.updated.push({ tz: row.tz, name: u.name, sub: roleList(rolesOf(u), u.male, row.otherSubject), line: row.line, fields });
  }
  plan.assign = assign;
  return plan;

  /** Makes her the homeroom teacher of the row's classes; returns who had them. */
  function setHomeroom(row: TeacherRow, who: string): string[] {
    const had: string[] = [];
    for (const c of row.homeroom ?? []) {
      homeBy.set(c, row.line);
      const was = assign.find((a) => a.cls === c && a.hat === 'homeroom')?.who;
      if (was && was !== who) had.push(was);
      assign = [...assign.filter((a) => !(a.cls === c && a.hat === 'homeroom')), { cls: c, hat: 'homeroom', who }];
    }
    return had;
  }
  function homeNote(row: TeacherRow, had: string[]) {
    return row.homeroom?.length ? ` · מחנך/ת ${row.homeroom.join(', ')}${had.length ? ` במקום ${had.join(', ')}` : ''}` : '';
  }
}

export type TeacherSummary = Omit<TeacherPlan, 'users' | 'assign'>;
