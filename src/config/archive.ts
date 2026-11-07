/**
 * The archive: Semel files of students who finished ט׳. A file covers three years (ז׳, ח׳, ט׳);
 * at the end of ט׳ (30.6) it closes and moves here, read only.
 * Invented for the demo: six past cohorts. In the real system the closed files come from the server.
 */
import type { DomainKey } from '../types';
import { DOMAIN_ORDER } from './tik';
import { makeId, rng } from '../lib/util';

/** School years, oldest first. A cohort that finished ט׳ in YEARS[g] was in ז׳ in YEARS[g - 2]. */
export const YEARS = ['תשע״ט', 'תש״ף', 'תשפ״א', 'תשפ״ב', 'תשפ״ג', 'תשפ״ד', 'תשפ״ה', 'תשפ״ו', 'תשפ״ז', 'תשפ״ח', 'תשפ״ט', 'תש״ץ', 'תשצ״א', 'תשצ״ב', 'תשצ״ג', 'תשצ״ד', 'תשצ״ה'];
/** The Gregorian year a school year ends in (תשע״ט → 2019). */
export const gregOf = (year: string) => 2019 + YEARS.indexOf(year);
/** The school year that starts in this Gregorian year (2026 → תשפ״ז). */
export const yearLabel = (start: number) => YEARS[start + 1 - 2019] ?? String(start);

export type Grade = 'ז׳' | 'ח׳' | 'ט׳';
export const GRADES: Grade[] = ['ז׳', 'ח׳', 'ט׳'];

export interface ArchiveYear {
  grade: Grade;
  year: string;
  /** e.g. "ח׳2" */
  cls: string;
  homeroom: string;
}

export interface ArchivedFile {
  key: string;
  first: string;
  last: string;
  id: string;
  /** unknown for files closed by the system (the demo's students have no gender) */
  gender?: 'בן' | 'בת';
  /** dd.mm.yyyy */
  birth: string;
  city: string;
  /** one row per year in the middle school; a student who came later has fewer */
  years: ArchiveYear[];
  /** the year they finished ט׳ (the cohort) */
  grad: string;
  counsellor: string;
  matal: string;
  /** the domains on page 20, "תחומים לחיזוק" */
  weak: DomainKey[];
  strong: DomainKey[];
  /** the kind of the latest diagnosis, if any */
  diagnosis?: string;
  interventions: number;
  /** the team's decision at the end of ט׳ */
  decision: string;
  /** where they went after ט׳ */
  next: string;
  files: number;
  /** ISO date the file closed */
  closed: string;
}

/* ---- homeroom teachers: a teacher takes a class in ז׳ and goes with it to ט׳, then starts again in ז׳ ---- */
/** Track = grad year index % 3. Track 0 is today's ח׳ (they finish in תשפ״ח), so its teachers match the current school. */
const TRACKS: string[][] = [
  ['יעל שושן', 'אורי בן דוד', 'רונית לוי', 'מורן אלקיים'],
  ['חנה ויס', 'אלי דנינו', 'גלית אשכנזי', 'עופר לב'],
  ['שי נחמיאס', 'מרים כץ', 'תומר אביטל', 'דפנה ירון'],
];
/** Teachers who have since left, in the older cohorts: [grad year, class number, who] */
const FORMER: [string, number, string][] = [
  ['תשפ״א', 1, 'סיגלית ברק'], ['תשפ״א', 4, 'יגאל שמעוני'], ['תשפ״ב', 2, 'רחל אוחנה'], ['תשפ״ג', 4, 'בתיה לרנר'],
];
/** In ט׳ a class sometimes gets a new homeroom teacher: [grad year, class number, who] */
const NEW_IN_T: [string, number, string][] = [
  ['תשפ״ב', 4, 'עדי מור'], ['תשפ״ד', 2, 'נעמה פרידמן'], ['תשפ״ו', 1, 'אבי רז'], ['תשפ״ג', 3, 'אורי בן דוד'],
];
function homeroomOf(grad: string, n: number, grade: Grade): string {
  if (grade === 'ט׳') { const t = NEW_IN_T.find(([y, c]) => y === grad && c === n); if (t) return t[2]; }
  const f = FORMER.find(([y, c]) => y === grad && c === n);
  return f ? f[2] : TRACKS[YEARS.indexOf(grad) % 3][n - 1];
}

const GIRLS = ['נועה', 'מאיה', 'תמר', 'ליה', 'שירה', 'הדר', 'רומי', 'עלמה', 'אביגיל', 'נגה', 'יעלי', 'אגם', 'אלה', 'שקד', 'טליה', 'ענבר', 'מעיין', 'ספיר', 'קורל', 'גפן', 'עדי', 'הילה', 'אור', 'לוטם', 'יובל'];
const BOYS = ['איתי', 'יונתן', 'עומר', 'דניאל', 'אדם', 'נדב', 'גיא', 'איתמר', 'יואב', 'אריאל', 'עידן', 'רועי', 'ניב', 'בן', 'עמית', 'נעם', 'הלל', 'אילאי', 'תומר', 'איתן', 'אלון', 'יהונתן', 'אסף', 'רז', 'שחר'];
const LAST = ['כהן', 'לוי', 'מזרחי', 'פרץ', 'ביטון', 'דהן', 'אברהם', 'פרידמן', 'אזולאי', 'מלכה', 'חדד', 'גבאי', 'שפירא', 'רוזן', 'קליין', 'אוחיון', 'נחום', 'שטרן', 'אלמוג', 'סעדה', 'וקנין', 'טל', 'חזן', 'אורן', 'ממן', 'סויסה', 'לנדאו', 'עמר', 'כהנא', 'ארביב', 'בר', 'גרינברג', 'מימון', 'אטיאס', 'קורן', 'אשר', 'ברגר', 'יוסף', 'שמש', 'דיין', 'צור', 'ששון'];
const CITIES = ['נס ציונה', 'נס ציונה', 'רחובות', 'רחובות', 'גדרה', 'מזכרת בתיה'];
const DIAGNOSES = ['דידקטי', 'פסיכו-דידקטי', 'פסיכולוגי', 'נוירולוגי (קשב)'];
export const DECISIONS = ['אין צורך בהמשך מעקב', 'המשך תמיכה ומעקב בתיכון', 'התאמות בדרכי היבחנות', 'הפניה לוועדת זכאות ואפיון'];
const NEXT = ['תיכון הדר', 'תיכון אלון', 'מקיף ב׳', 'תיכון מדעים ואמנויות', 'אולפנה', 'פנימייה'];
/** the counsellor and the learning-disabilities coordinator, by the year the cohort finished */
const COUNSELLOR = (g: number) => (g >= YEARS.indexOf('תשפ״ד') ? 'שרה מזרחי' : 'לאה ברגמן');
const MATAL = (g: number) => (g >= YEARS.indexOf('תשפ״ג') ? 'מיכל אברהם' : 'אסנת פז');

/** Cohorts in the archive: those who finished ט׳ in תשפ״א–תשפ״ו. */
export const COHORTS = YEARS.slice(YEARS.indexOf('תשפ״א'), YEARS.indexOf('תשפ״ו') + 1);

function build(): ArchivedFile[] {
  const R = rng(5786);
  const pick = <T,>(a: T[]) => a[Math.floor(R() * a.length)];
  const used = new Set<string>();
  const out: ArchivedFile[] = [];
  let seq = 0;
  COHORTS.forEach((grad) => {
    const g = YEARS.indexOf(grad);
    const n = 8 + Math.floor(R() * 5);
    for (let k = 0; k < n; k++) {
      const gender = R() < 0.5 ? 'בת' : 'בן';
      let first = '', last = '';
      do { first = pick(gender === 'בת' ? GIRLS : BOYS); last = pick(LAST); } while (used.has(first + last));
      used.add(first + last);
      // a class number in ז׳–ח׳; about one in five moves to another class in ט׳; a few came only in ח׳
      const c = 1 + Math.floor(R() * 4);
      const cT = R() < 0.2 ? 1 + ((c + Math.floor(R() * 3)) % 4) : c;
      const from = R() < 0.1 ? 1 : 0;
      const years = GRADES.slice(from).map((grade): ArchiveYear => {
        const i = GRADES.indexOf(grade);
        const num = grade === 'ט׳' ? cT : c;
        return { grade, year: YEARS[g - 2 + i], cls: `${grade}${num}`, homeroom: homeroomOf(grad, num, grade) };
      });
      const doms = [...DOMAIN_ORDER].sort(() => R() - 0.5);
      const weak = doms.slice(0, 1 + Math.floor(R() * 3));
      const strong = doms.slice(4, 5 + Math.floor(R() * 2));
      const gy = gregOf(grad);
      out.push({
        key: `a${seq++}`, first, last, gender,
        id: makeId('3' + String(2104410 + seq * 2671 + g * 131).padStart(7, '0')),
        birth: `${String(1 + Math.floor(R() * 28)).padStart(2, '0')}.${String(1 + Math.floor(R() * 12)).padStart(2, '0')}.${gy - 15}`,
        city: pick(CITIES), years, grad,
        counsellor: COUNSELLOR(g), matal: MATAL(g),
        weak: DOMAIN_ORDER.filter((d) => weak.includes(d)), strong: DOMAIN_ORDER.filter((d) => strong.includes(d)),
        ...(R() < 0.4 && { diagnosis: pick(DIAGNOSES) }),
        interventions: Math.floor(R() * 6),
        decision: pick(DECISIONS), next: pick(NEXT),
        files: 1 + Math.floor(R() * 7),
        closed: `${gy}-06-30`,
      });
    }
  });
  return out;
}

export const ARCHIVE: ArchivedFile[] = build();
