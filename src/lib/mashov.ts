/**
 * Taking in students' details from Mashov: the Excel files the inclusion coordinator exports from Mashov and uploads.
 * Shared by the browser (reading the file, the preview) and the server (checking and saving).
 *
 * 1. The browser reads the sheet into a grid of cells (the xlsx library, in components/MashovImport.tsx),
 *    finds the header row and guesses which column is which (findHeader); she can correct each column.
 * 2. rowsFrom turns each line into a PupilRow: only the details the file has, cleaned (ID number, class, dates, phones).
 * 3. planImport matches each row to a student by ID number (or, in a file with no ID numbers, by name and class),
 *    and works out who is new, what changed and what can't be taken in. The server runs it again on its own data
 *    before saving, with every row checked again (cleanRow): it never trusts what the browser sent.
 */
import type { Parent, Pupil, Student } from '../types';
import { GRADE_ORDER, type Pupils, type School } from '../config/demoSchool';
import { validId } from './util';

/** A detail a column can hold. */
export type FieldKey =
  | 'id' | 'last' | 'first' | 'full' | 'cls' | 'grade' | 'num' | 'birth' | 'country' | 'aliya' | 'city' | 'street'
  | 'p1name' | 'p1id' | 'p1phone' | 'p1mail' | 'p2name' | 'p2id' | 'p2phone' | 'p2mail'
  | 'attPct' | 'attDays' | 'attLates' | 'attHw';

/** Each detail's name, in the order of the column menu. */
export const FIELD_LABEL: Record<FieldKey, string> = {
  id: 'תעודת זהות של התלמיד/ה',
  last: 'שם משפחה',
  first: 'שם פרטי',
  full: 'שם מלא (משפחה ופרטי בעמודה אחת)',
  cls: 'כיתה (למשל ח׳2)',
  grade: 'שכבה בלבד (ז׳, ח׳, ט׳)',
  num: 'מספר הכיתה בשכבה (מקבילה)',
  birth: 'תאריך לידה',
  country: 'ארץ לידה',
  aliya: 'תאריך עלייה',
  city: 'יישוב',
  street: 'כתובת (רחוב ומספר)',
  p1name: 'הורה 1: שם',
  p1id: 'הורה 1: תעודת זהות',
  p1phone: 'הורה 1: טלפון',
  p1mail: 'הורה 1: דוא״ל',
  p2name: 'הורה 2: שם',
  p2id: 'הורה 2: תעודת זהות',
  p2phone: 'הורה 2: טלפון',
  p2mail: 'הורה 2: דוא״ל',
  attPct: 'אחוז נוכחות',
  attDays: 'ימי חיסור',
  attLates: 'איחורים',
  attHw: 'חוסר שיעורי בית',
};
export const FIELDS = Object.keys(FIELD_LABEL) as FieldKey[];

/** One student's line from the file, cleaned: only the details the file had. */
export interface PupilRow {
  /** the line in the sheet (1 is the first), to point at it in the preview */
  line: number;
  id?: string;
  first?: string;
  last?: string;
  /** "ח׳2" */
  cls?: string;
  birth?: string;
  country?: string;
  aliya?: string;
  city?: string;
  street?: string;
  p1?: Partial<Parent>;
  p2?: Partial<Parent>;
  att?: Partial<Student['att']>;
  /** why the line can't be taken in as it is (an ID number that isn't valid, a class outside the middle school) */
  bad?: string;
}

/* ---- the header row ---- */

// (not "אבי": it is also a name, and a parent called אבי is not a header)
const P1_WORDS = ['אב', 'האב', 'אבא'];
const P2_WORDS = ['אם', 'האם', 'אמא'];
/** "ת.ז. הורה 1" → "תז הורה 1" */
export const normHeader = (h: unknown) =>
  String(h ?? '').replace(/["'״׳`.:_()\[\]\\]/g, '').replace(/[-/]/g, ' ').replace(/\s+/g, ' ').trim();

/** The detail a column header names, or null. */
export function guessField(header: unknown): FieldKey | null {
  const h = normHeader(header);
  if (!h) return null;
  const words = h.split(' ');
  const has = (...ws: string[]) => ws.some((w) => words.includes(w));
  const isId = /תז|זהות/.test(h);
  const isPhone = /טלפון|נייד|פלאפון|סלולרי|טל$/.test(h);
  const isMail = /דואל|מייל|email|mail|דוא ל/i.test(h);
  // a parent: "הורה 1", "שם האב", "נייד אם"
  const parent = /הורה ?(1|א)(?=\s|$)|הורה ראשון/.test(h) || has(...P1_WORDS) ? 'p1' : /הורה ?(2|ב)(?=\s|$)|הורה שני/.test(h) || has(...P2_WORDS) ? 'p2' : null;
  if (parent) return `${parent}${isId ? 'id' : isPhone ? 'phone' : isMail ? 'mail' : 'name'}` as FieldKey;
  // the student's own phone or email: not in the file
  if (isMail || isPhone) return null;
  if (/נוכחות/.test(h)) return 'attPct';
  if (/חיסור|היעדר|העדר/.test(h)) return 'attDays';
  if (/איחור/.test(h)) return 'attLates';
  if (/שיעורי בית|ללא ש ?ב|חוסר ש ?ב/.test(h) || has('שב')) return 'attHw';
  if (isId) return 'id';
  if (/משפחה/.test(h) && !/פרטי/.test(h)) return 'last';
  if (/פרטי/.test(h) && !/משפחה/.test(h)) return 'first';
  if (/ארץ|מדינ/.test(h)) return 'country';
  if (/עלי/.test(h)) return 'aliya';
  if (/לידה/.test(h)) return 'birth';
  if (/מקביל|מספר כית|מס כית/.test(h)) return 'num';
  if (/כית|כתה/.test(h)) return 'cls';
  if (/שכב/.test(h)) return 'grade';
  if (/ישוב|יישוב|עיר/.test(h)) return 'city';
  if (/כתובת|רחוב/.test(h)) return 'street';
  if (/^(שם|שם ה?תלמיד(ה)?|שם מלא|ה?תלמיד(ה)?|שם משפחה ושם פרטי|שם משפחה ופרטי)$/.test(h)) return 'full';
  return null;
}

/** Which column holds which detail (-1 for none), by the column's place. */
export type ColumnMap = (FieldKey | null)[];

/**
 * The header row: of the first 20 lines, the one that names the most details (Mashov puts a title and a date above it).
 * Returns its place and a guess for each column, or null when no line names two details.
 */
export function findHeader<K extends string = FieldKey>(grid: unknown[][], guess: (h: unknown) => K | null = guessField as (h: unknown) => K | null): { row: number; map: (K | null)[] } | null {
  let best = -1, bestN = 1, bestMap: (K | null)[] = [];
  for (let row = 0; row < Math.min(20, grid.length); row++) {
    const map: (K | null)[] = [];
    const seen = new Set<K>();
    (grid[row] ?? []).forEach((c, k) => {
      const f = guess(c);
      map[k] = f && !seen.has(f) ? f : null;
      if (f) seen.add(f);
    });
    if (seen.size > bestN) { best = row; bestN = seen.size; bestMap = map; }
  }
  if (best < 0) return null;
  const width = Math.max(...grid.slice(best, best + 50).map((r) => r?.length ?? 0));
  return { row: best, map: Array.from({ length: width }, (_, k) => bestMap[k] ?? null) };
}

/* ---- cleaning one cell ---- */

const MAX = 80;
export const text = (x: unknown) => String(x ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX);
const pad2 = (n: number) => String(n).padStart(2, '0');

/** The 9 digits of an ID number ('' when there aren't 5 to 9 digits). Excel drops the zeros in front: they come back. */
export function cleanId(x: unknown): string {
  const d = (typeof x === 'number' ? String(Math.round(x)) : String(x ?? '')).replace(/\D/g, '');
  return d.length >= 5 && d.length <= 9 ? d.padStart(9, '0') : '';
}

/** Why an ID number isn't valid, in words that say what to fix (the number as the file has it). */
export function idProblem(x: unknown): string {
  const raw = typeof x === 'number' ? String(Math.round(x)) : text(x);
  const d = raw.replace(/\D/g, '');
  if (!d) return 'אין תעודת זהות';
  if (d.length < 5 || d.length > 9) return `תעודת זהות לא תקינה (${raw}): צריכות להיות בה 9 ספרות, ויש ${d.length}`;
  return d.length < 9
    ? `תעודת זהות לא תקינה (${raw}): יש בה רק ${d.length} ספרות, וספרת הביקורת לא מתאימה. כנראה חסרה ספרה`
    : `תעודת זהות לא תקינה (${raw}): ספרת הביקורת (האחרונה) לא מתאימה. כנראה ספרה אחת הוקלדה לא נכון`;
}

/** A grade by its letter or its number: "ח", "ח׳", "8" → "ח׳" (null: not ז׳–ט׳; '' when empty). */
export function gradeLetter(x: unknown): string | null {
  const g = String(x ?? '').replace(/["'״׳`\s]/g, '');
  if (!g) return '';
  const byNum: Record<string, string> = { '7': 'ז', '8': 'ח', '9': 'ט' };
  const L = byNum[g] ?? g;
  return ['ז', 'ח', 'ט'].includes(L) ? `${L}׳` : null;
}

/**
 * A class as the system writes it: "ח'2", "ח' 2", "ח-2", "ח2", "8/2", "ח׳ 2" → "ח׳2".
 * '' when empty; null when it isn't a class of the middle school (י׳1, or something else).
 */
export function cleanClass(x: unknown, num?: unknown): string | null {
  const raw = String(x ?? '').trim();
  if (!raw && (num === undefined || String(num).trim() === '')) return '';
  if (num !== undefined && String(num).trim() !== '') {
    const g = gradeLetter(raw);
    const n = String(num).replace(/\D/g, '');
    return g && /^\d{1,2}$/.test(n) && +n > 0 ? g + +n : null;
  }
  const m = raw.match(/^([א-ת]{1,2}|\d{1,2})\s*["'״׳`]?\s*[-/.\s]?\s*(\d{1,2})$/);
  if (!m) return null;
  const g = gradeLetter(m[1]);
  return g && +m[2] > 0 ? g + +m[2] : null;
}

/** A date as dd.mm.yyyy: from Excel's own date, its day number, or "3/5/2012", "03.05.12", "2012-05-03". '' when it isn't a date. */
export function cleanDate(x: unknown): string {
  if (x instanceof Date && !Number.isNaN(x.getTime())) return `${pad2(x.getDate())}.${pad2(x.getMonth() + 1)}.${x.getFullYear()}`;
  if (typeof x === 'number' && x > 1000 && x < 80000) {
    // Excel's day number: days since 30.12.1899
    const d = new Date(Date.UTC(1899, 11, 30) + Math.round(x) * 86400000);
    return `${pad2(d.getUTCDate())}.${pad2(d.getUTCMonth() + 1)}.${d.getUTCFullYear()}`;
  }
  const s = String(x ?? '').trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return okDate(+m[3], +m[2], +m[1]);
  m = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2}|\d{4})$/);
  if (m) return okDate(+m[1], +m[2], m[3].length === 2 ? 2000 + +m[3] - (+m[3] > 40 ? 100 : 0) : +m[3]);
  return '';
}
const okDate = (d: number, mo: number, y: number) => (d >= 1 && d <= 31 && mo >= 1 && mo <= 12 && y >= 1900 && y <= 2100 ? `${pad2(d)}.${pad2(mo)}.${y}` : '');

/** The date of aliya as the file shows it: "08.2019" (a whole date keeps only its month), or a year. */
export function cleanAliya(x: unknown): string {
  const s = String(x ?? '').trim();
  if (/^\d{4}$/.test(s)) return s;
  const m = s.match(/^(\d{1,2})[./-](\d{4})$/);
  if (m && +m[1] >= 1 && +m[1] <= 12) return `${pad2(+m[1])}.${m[2]}`;
  const d = cleanDate(x);
  return d ? d.slice(3) : '';
}

/** A phone number: "0501234567" → "050-1234567"; the 0 Excel dropped comes back. Anything else as it was. */
export function cleanPhone(x: unknown): string {
  const raw = typeof x === 'number' ? String(x) : text(x);
  let d = raw.replace(/\D/g, '');
  if (/^5\d{8}$/.test(d) || /^[2-489]\d{7}$/.test(d)) d = '0' + d;
  if (/^05\d{8}$/.test(d)) return `${d.slice(0, 3)}-${d.slice(3)}`;
  if (/^0[2-489]\d{7}$/.test(d)) return `${d.slice(0, 2)}-${d.slice(2)}`;
  if (/^07\d{8}$/.test(d)) return `${d.slice(0, 3)}-${d.slice(3)}`;
  return raw.slice(0, 20);
}

export const cleanMail = (x: unknown) => { const s = text(x).toLowerCase(); return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? s : ''; };

/** A count (days, lates): a whole number from 0 up, or undefined. */
function cleanCount(x: unknown): number | undefined {
  const n = typeof x === 'number' ? x : parseFloat(String(x ?? '').replace(/[^\d.]/g, ''));
  return Number.isFinite(n) && n >= 0 && n < 10000 ? Math.round(n) : undefined;
}
/** Attendance in percent: "95%", 95, and Excel's 0.95 (a cell formatted as percent) → 95. */
function cleanPct(x: unknown): number | undefined {
  const s = String(x ?? '');
  let n = typeof x === 'number' ? x : parseFloat(s.replace(/[^\d.]/g, ''));
  if (!Number.isFinite(n)) return undefined;
  if (typeof x === 'number' && n > 0 && n <= 1 && !Number.isInteger(n)) n *= 100;
  return n >= 0 && n <= 100 ? Math.round(n) : undefined;
}

/* ---- a line of the file ---- */

/**
 * The header again (a sheet that repeats it on each page): most of its columns name their own detail.
 * One cell that happens to look like a header (a parent called "אבא") doesn't make a header.
 */
export function headerAgain<K extends string>(cells: unknown[], map: (K | null)[], guess: (h: unknown) => K | null) {
  const mapped = map.filter(Boolean).length;
  const asHeader = map.filter((f, k) => f && guess(cells[k]) === f).length;
  return asHeader >= 2 && asHeader * 2 >= mapped;
}

/** A full name in one cell: "כהן דנה" (family first) or "דנה כהן". */
export function splitName(full: unknown, familyFirst = true): { first: string; last: string } {
  const words = text(full).split(' ').filter(Boolean);
  if (words.length < 2) return { first: words[0] ?? '', last: '' };
  return familyFirst ? { first: words[words.length - 1], last: words.slice(0, -1).join(' ') } : { first: words[0], last: words.slice(1).join(' ') };
}

/** The details of each line, by the columns she chose. `familyFirst`: in a full-name column the family name comes first ("כהן דנה"). */
export function rowsFrom(grid: unknown[][], headerRow: number, map: ColumnMap, familyFirst = true): PupilRow[] {
  const col = (f: FieldKey) => map.indexOf(f);
  const out: PupilRow[] = [];
  for (let r = headerRow + 1; r < grid.length; r++) {
    const cells = grid[r] ?? [];
    const v = (f: FieldKey) => { const k = col(f); return k < 0 ? undefined : cells[k]; };
    const used = map.map((f, k) => (f ? cells[k] : undefined)).filter((c) => c !== undefined && c !== null && String(c).trim() !== '');
    if (!used.length) continue;
    if (headerAgain(cells, map, guessField)) continue;
    const row = toRow({
      line: r + 1, id: v('id'), first: v('first'), last: v('last'), full: v('full'), familyFirst,
      cls: v('cls'), grade: v('grade'), num: v('num'), birth: v('birth'), country: v('country'), aliya: v('aliya'), city: v('city'), street: v('street'),
      p1: { name: v('p1name'), id: v('p1id'), phone: v('p1phone'), mail: v('p1mail') },
      p2: { name: v('p2name'), id: v('p2id'), phone: v('p2phone'), mail: v('p2mail') },
      att: { pct: v('attPct'), days: v('attDays'), lates: v('attLates'), hw: v('attHw') },
      has: { ...Object.fromEntries(FIELDS.map((f) => [f, col(f) >= 0])) } as Record<FieldKey, boolean>,
    });
    out.push(row);
  }
  return out;
}

interface RawRow {
  line: number;
  id?: unknown; first?: unknown; last?: unknown; full?: unknown; familyFirst?: boolean;
  cls?: unknown; grade?: unknown; num?: unknown; birth?: unknown; country?: unknown; aliya?: unknown; city?: unknown; street?: unknown;
  p1?: Record<string, unknown>; p2?: Record<string, unknown>; att?: Record<string, unknown>;
  has: Record<FieldKey, boolean>;
}

/** Drops the details that came out empty. */
function compact<T extends object>(o: T): Partial<T> | undefined {
  const e = Object.entries(o).filter(([, x]) => x !== undefined && x !== '');
  return e.length ? (Object.fromEntries(e) as Partial<T>) : undefined;
}

function toRow(x: RawRow): PupilRow {
  const row: PupilRow = { line: x.line };
  const bad: string[] = [];
  if (x.has.id) {
    const id = cleanId(x.id);
    if (!id || !validId(id)) bad.push(idProblem(x.id));
    else row.id = id;
  }
  let first = text(x.first), last = text(x.last);
  if (!first && !last && x.full !== undefined) ({ first, last } = splitName(x.full, x.familyFirst !== false));
  if (first) row.first = first;
  if (last) row.last = last;
  if (x.has.cls || x.has.grade) {
    const cls = x.has.cls ? cleanClass(x.cls, x.has.num ? x.num : undefined) : cleanClass(x.grade, x.num);
    const shown = text(x.has.cls ? x.cls : x.grade) + (x.has.num ? ` ${text(x.num)}` : '');
    if (cls === null) bad.push(`כיתה שלא בחטיבת הביניים (${shown.trim()})`);
    else if (cls) row.cls = cls;
  }
  const birth = cleanDate(x.birth);
  if (birth) row.birth = birth;
  else if (x.has.birth && text(x.birth)) bad.push(`תאריך לידה לא מובן (${text(x.birth)})`);
  const country = text(x.country), aliya = cleanAliya(x.aliya), city = text(x.city), street = text(x.street);
  if (country) row.country = country;
  if (aliya) row.aliya = aliya;
  if (city) row.city = city;
  if (street) row.street = street;
  for (const k of ['p1', 'p2'] as const) {
    const p = x[k] ?? {};
    const pid = cleanId(p.id);
    const par = compact({ name: text(p.name), id: pid && validId(pid) ? pid : '', phone: cleanPhone(p.phone), mail: cleanMail(p.mail) });
    if (par) row[k] = par;
  }
  const a = x.att ?? {};
  const att = compact({ pct: cleanPct(a.pct), days: cleanCount(a.days), lates: cleanCount(a.lates), hw: cleanCount(a.hw) });
  if (att) row.att = att;
  if (bad.length) row.bad = bad.join(' · ');
  return row;
}

/**
 * A row as the server received it, checked again: only known details, each in its own shape. null: not a row.
 * (The browser already cleaned it; the server doesn't count on that.)
 */
export function cleanRow(x: unknown): PupilRow | null {
  if (typeof x !== 'object' || x === null) return null;
  const o = x as Record<string, unknown>;
  const line = Number(o.line);
  if (!Number.isInteger(line) || line < 1 || line > 100000) return null;
  const obj = (k: string) => (typeof o[k] === 'object' && o[k] !== null ? (o[k] as Record<string, unknown>) : {});
  const has = Object.fromEntries(FIELDS.map((f) => [f, false])) as Record<FieldKey, boolean>;
  has.id = o.id !== undefined;
  has.cls = o.cls !== undefined;
  has.birth = o.birth !== undefined;
  const row = toRow({
    line, id: o.id, first: o.first, last: o.last, cls: o.cls, birth: o.birth, country: o.country, aliya: o.aliya, city: o.city, street: o.street,
    p1: obj('p1'), p2: obj('p2'), att: obj('att'), has,
  });
  if (typeof o.bad === 'string' && o.bad) row.bad = [row.bad, text(o.bad)].filter(Boolean).join(' · ');
  return row;
}

/* ---- matching and the plan ---- */

export interface PlanLine { sid: number; name: string; cls: string; line: number }
export interface ImportPlan {
  /** students who weren't in the system */
  added: PlanLine[];
  /** students whose details changed, and which */
  updated: (PlanLine & { fields: string[] })[];
  /** students already exactly as in the file */
  same: number;
  /** lines that can't be taken in, and why */
  problems: { line: number; name: string; why: string }[];
  /** classes the file has that the school didn't have yet */
  newClasses: string[];
  /** the students' details from Mashov after the upload (the school's "pupils") */
  pupils: Pupils;
  /** the school's classes after the upload */
  classes: string[];
}

const nameKey = (first?: string, last?: string) => `${first ?? ''} ${last ?? ''}`.replace(/\s+/g, ' ').trim();
const byGradeThenNum = (a: string, b: string) => GRADE_ORDER.indexOf(a.replace(/\d+$/, '')) - GRADE_ORDER.indexOf(b.replace(/\d+$/, '')) || +a.replace(/\D/g, '') - +b.replace(/\D/g, '');

/** What changes in a student: the names of the details that differ. */
function changedFields(st: Student | undefined, row: PupilRow): string[] {
  const f: string[] = [];
  const diff = (a: unknown, b: unknown) => b !== undefined && String(a ?? '') !== String(b);
  if (diff(st?.first, row.first) || diff(st?.last, row.last)) f.push('שם');
  if (diff(st?.cls, row.cls)) f.push('כיתה');
  if (diff(st?.birth, row.birth)) f.push('תאריך לידה');
  if (diff(st?.country, row.country) || diff(st?.aliya, row.aliya)) f.push('ארץ לידה ועלייה');
  if (diff(st?.city, row.city) || diff(st?.street, row.street)) f.push('כתובת');
  for (const [k, label] of [['p1', 'הורה 1'], ['p2', 'הורה 2']] as const) {
    if (Object.entries(row[k] ?? {}).some(([kk, v]) => diff(st?.[k]?.[kk as keyof Parent], v))) f.push(label);
  }
  if (Object.entries(row.att ?? {}).some(([kk, v]) => diff(st?.att?.[kk as keyof Student['att']], v))) f.push('נוכחות');
  return f;
}

/**
 * Who each row is, and what the upload would change. Nothing is changed here: the result says what to save.
 * - a row with an ID number: the student with that number; none, a new student (needs a name and a class);
 * - a row without one (an attendance report): the one student with that name (and class, if the file has it);
 * - only the details the file has change; a student the file doesn't list stays as she is.
 */
export function planImport(rows: PupilRow[], ctx: { students: Student[]; pupils: Pupils; school: School; today: string }): ImportPlan {
  const pupils: Pupils = JSON.parse(JSON.stringify(ctx.pupils));
  const classes = [...ctx.school.classes];
  const plan: ImportPlan = { added: [], updated: [], same: 0, problems: [], newClasses: [], pupils, classes };
  const byId = new Map(ctx.students.filter((s) => s.id).map((s) => [s.id, s]));
  const byName = new Map<string, Student[]>();
  ctx.students.filter((s) => s.cls).forEach((s) => { const k = nameKey(s.first, s.last); byName.set(k, [...(byName.get(k) ?? []), s]); });
  let next = Math.max(ctx.students.length, ...Object.keys(pupils).map((k) => +k + 1));
  const seen = new Map<string, number>();

  for (const row of rows) {
    const name = nameKey(row.first, row.last) || (row.id ? `ת״ז ${row.id}` : '—');
    const problem = (why: string) => plan.problems.push({ line: row.line, name, why });
    if (row.bad) { problem(row.bad); continue; }
    const key = row.id ?? `${nameKey(row.first, row.last)}|${row.cls ?? ''}`;
    if (seen.has(key)) { problem(`מופיע/ה פעמיים בקובץ (גם בשורה ${seen.get(key)})`); continue; }
    seen.set(key, row.line);

    let st: Student | undefined;
    if (row.id) st = byId.get(row.id);
    else {
      const k = nameKey(row.first, row.last);
      if (!k) { problem('אין תעודת זהות ואין שם: אי אפשר לדעת מי זה/זו'); continue; }
      const hits = (byName.get(k) ?? []).filter((s) => !row.cls || s.cls === row.cls);
      if (hits.length !== 1) { problem(hits.length ? 'יש יותר מתלמיד/ה אחד/ת בשם הזה. צריך עמודה של תעודת זהות' : 'לא נמצא/ה במערכת. תלמיד/ה חדש/ה נקלט/ת רק עם תעודת זהות'); continue; }
      st = hits[0];
    }

    if (!st) {
      const miss = [!row.first && 'שם פרטי', !row.last && 'שם משפחה', !row.cls && 'כיתה'].filter(Boolean);
      if (miss.length) { problem(`תלמיד/ה חדש/ה בלי ${miss.join(', ')}`); continue; }
    }
    if (row.cls && !classes.includes(row.cls)) { classes.push(row.cls); plan.newClasses.push(row.cls); }

    const fields = changedFields(st, row);
    if (st && !fields.length) { plan.same++; continue; }
    const sid = st ? st.i : next++;
    const was: Pupil = pupils[String(sid)] ?? { id: st?.id ?? row.id!, first: st?.first ?? '', last: st?.last ?? '', at: ctx.today };
    const { line: _l, bad: _b, p1, p2, att, cls, ...rest } = row;
    const p: Pupil = { ...was, ...rest, at: ctx.today };
    if (cls) { p.cls = cls; p.year = ctx.school.year; }
    if (p1) p.p1 = { ...was.p1, ...p1 };
    if (p2) p.p2 = { ...was.p2, ...p2 };
    if (att) p.att = { ...was.att, ...att };
    pupils[String(sid)] = p;
    const line: PlanLine = { sid, name: nameKey(p.first, p.last), cls: cls ?? st?.cls ?? '', line: row.line };
    if (st) plan.updated.push({ ...line, fields }); else plan.added.push(line);
  }
  classes.sort(byGradeThenNum);
  plan.newClasses.sort(byGradeThenNum);
  return plan;
}

/** The plan without the data to save: what the preview shows. */
export type PlanSummary = Omit<ImportPlan, 'pupils' | 'classes'>;
export const summary = ({ pupils: _p, classes: _c, ...rest }: ImportPlan): PlanSummary => rest;

/** The most rows one upload takes. */
export const MAX_ROWS = 3000;
