/**
 * Invented school data for the demo: teachers, classes, groups and students.
 * In the real system this comes from Mashov and the school's admin screen.
 */
import type { Pupil, RemovedEntry, Role, RoleKey, SectionKey, SemelEntry, Student, Unit, User } from '../types';
import { PERIOD, SECTIONS } from './tik';
import { makeId, rng } from '../lib/util';

/** Every page of the file, for the inclusion coordinator. */
const ALL_PAGES = Object.keys(SECTIONS) as SectionKey[];

/** Each role, and the person the demo seeds in it. The titles of teachers come from their assignments (titleOf). */
export const ROLES: Record<RoleKey, Role> = {
  mechanech: {
    name: 'רונית לוי', first: 'רונית', title: 'מחנכת', short: 'מחנכת', id: makeId('31278454'), phone: '4521',
    sections: [
      'personal', 'hobbies', 'development', 'opening', 'listen', 'oral', 'attention', 'motivation', 'emotional', 'social', 'behavior', 'strengths',
      'interventions', 'discussions', 'files', 'teamEnd', 'midH',
    ],
  },
  english: {
    name: 'דוד כהן', first: 'דוד', title: 'מורה לאנגלית', short: 'מורה לאנגלית', id: makeId('02233445'), phone: '7730',
    sections: ['attention', 'motivation', 'english'],
  },
  // sees and fills only the מבדקי עמי״ת page, nothing else in the file
  shiluv: {
    name: 'ליאת פלג', first: 'ליאת', title: 'מורת שילוב', short: 'מורת שילוב', id: makeId('20918734'), phone: '2247',
    sections: ['tests'],
  },
  sal: {
    name: 'הדס נוי', first: 'הדס', title: 'מורת סל אישי', short: 'מורת סל אישי', id: makeId('31540927'), phone: '4093',
    sections: ['attention', 'motivation', 'emotional', 'social', 'behavior', 'interventions', 'files'],
  },
  psych: {
    name: 'ענת שגב', first: 'ענת', title: 'פסיכולוגית חינוכית', short: 'פסיכולוגית', id: makeId('03619258'), phone: '8835',
    sections: ['development', 'diagnoses', 'emotional', 'social', 'behavior', 'interventions', 'discussions'],
  },
  matal: {
    name: 'מיכל אברהם', first: 'מיכל', title: 'מת״לית חטיבת הביניים', short: 'מת״לית', id: makeId('20456781'), phone: '1189',
    sections: ['tests', 'makav', 'listen', 'oral', 'reading', 'writing', 'interventions', 'discussions', 'files', 'midH', 'tzabamT'],
  },
  yoetzet: {
    name: 'שרה מזרחי', first: 'שרה', title: 'יועצת', short: 'יועצת', id: makeId('05567812'), phone: '3302',
    sections: ['development', 'diagnoses', 'emotional', 'interventions', 'discussions'], dashboard: true,
  },
  // fills nothing and changes nothing: reads every file of her grade, follows its progress, prepares the pedagogical meetings
  rakezet: {
    name: 'אורנה גל', first: 'אורנה', title: 'רכזת שכבה', short: 'רכזת', id: makeId('03345672'), phone: '5604',
    sections: [], dashboard: true,
  },
  // can do everything: every page of every file (מבדקי עמי״ת too), the Semel list, assigning teachers, adding new ones
  hachala: {
    name: 'בשמת כנרי', first: 'בשמת', title: 'רכזת הכלה', short: 'רכזת הכלה', id: makeId('02871346'), phone: '6618',
    sections: ALL_PAGES, dashboard: true,
  },
  // a subject teacher: the subjects the file asks a subject teacher for are maths and English (English has its own role)
  morah: {
    name: 'אבי רז', first: 'אבי', title: 'מורה למתמטיקה', short: 'מורה למתמטיקה', id: makeId('04412783'), phone: '3371',
    sections: [],
  },
};
/** The role's short name for a man ("מחנך" for "מחנכת"). */
export const SHORT_M: Partial<Record<RoleKey, string>> = {
  mechanech: 'מחנך', shiluv: 'מורה שילוב', sal: 'מורה סל אישי', psych: 'פסיכולוג', matal: 'מת״ל', yoetzet: 'יועץ', rakezet: 'רכז', hachala: 'רכז הכלה',
};
/** The roles in the order they are listed (sign-in, the staff pool). */
export const ROLE_ORDER: RoleKey[] = ['hachala', 'rakezet', 'yoetzet', 'matal', 'psych', 'mechanech', 'english', 'morah', 'shiluv', 'sal'];
/** Roles that aren't assigned per class: handed over in "תפקידים", not in a class card. */
export const GRADE_ROLES: RoleKey[] = ['hachala', 'rakezet', 'yoetzet', 'matal'];
/** Of those, the ones each grade has its own of: a grade coordinator and a counsellor for ז׳, for ח׳, for ט׳. */
export const PER_GRADE: RoleKey[] = ['rakezet', 'yoetzet'];
/** The ones for the whole school: the inclusion coordinator, the learning-disabilities coordinator. */
export const SCHOOL_ROLES: RoleKey[] = GRADE_ROLES.filter((r) => !PER_GRADE.includes(r));
/** What a new teacher can be added as: every role (a second counsellor joins the first one). */
export const NEW_ROLES: RoleKey[] = ['mechanech', 'morah', 'english', 'shiluv', 'sal', 'psych', 'yoetzet', 'matal', 'rakezet', 'hachala'];
/** The role's name in the staff pool and the "new teacher" form. */
export const ROLE_LABEL: Record<RoleKey, string> = {
  hachala: 'רכזת הכלה', rakezet: 'רכזת שכבה', yoetzet: 'יועצת', matal: 'מת״לית', psych: 'פסיכולוגית',
  mechanech: 'מחנך/ת', english: 'מורה לאנגלית', morah: 'מורה למתמטיקה', shiluv: 'מורת שילוב', sal: 'מורת סל אישי',
};
/** All of a person's roles, the main one first. */
export const rolesOf = (u: User): RoleKey[] => [u.role, ...(u.also ?? []).filter((r) => r !== u.role)];
/** The person has one of these roles (as her main role or another one). */
export const hasRole = (u: User | undefined, ...rks: RoleKey[]) => !!u && rolesOf(u).some((r) => rks.includes(r));
/** Gives a person these roles: the first in ROLE_ORDER is the main one, the rest are kept in `also`. */
export function setRoles(u: User, rks: RoleKey[]) {
  const all = ROLE_ORDER.filter((r) => rks.includes(r));
  u.role = all[0] ?? 'morah';
  if (all.length > 1) u.also = all.slice(1);
  else delete u.also;
}
/** Who manages the staff: assigns teachers to classes and adds new people. */
export const STAFF_ADMINS: RoleKey[] = ['hachala'];
/** Who follows the staff's progress in the grade and prepares the pedagogical meetings (reading only, for the grade coordinator). */
export const STAFF_FOLLOWERS: RoleKey[] = ['hachala', 'rakezet'];
/**
 * Who sees and edits every page of every file in the school: the inclusion coordinator, and with the same access
 * to the files the psychologist and the learning-disabilities coordinator. (Managing the staff stays with the inclusion coordinator.)
 */
export const FULL_ACCESS: RoleKey[] = ['hachala', 'psych', 'matal'];
/** Who opens and edits every page of the files they see: the above, and the counsellor in her own grade. */
export const ALL_PAGES_ROLES: RoleKey[] = [...FULL_ACCESS, 'yoetzet'];

/**
 * The grade this demo follows (the counsellor, the grade coordinator): its classes this school year.
 * The class lists and the students' classes change every 1.7, when everyone moves up a grade (applySchool):
 * these arrays are updated in place, so whatever reads them sees the current year.
 */
export const CLASSES = ['ח׳1', 'ח׳2', 'ח׳3', 'ח׳4'];
export const FOLLOWED_GRADE = 'ח׳';
/** "ח׳2" → "ח׳" */
export const gradeOf = (cls: string) => cls.replace(/\d+$/, '');
/** Every class in the demo: the grade, and one class each from ז׳ and ט׳ (the middle school's coordinators work with them too). */
export const ALL_CLASSES = ['ז׳3', ...CLASSES, 'ט׳1'];
/** The classes in the demo's first year (תשפ״ז). */
export const BASE_CLASSES = [...ALL_CLASSES];
export const GRADE_ORDER = ['ז׳', 'ח׳', 'ט׳'];
/** The same class a grade up: ז׳3 → ח׳3 (ט׳ has none: they finish). */
export const classUp = (cls: string) => {
  const k = GRADE_ORDER.indexOf(gradeOf(cls));
  return k < 0 || k >= GRADE_ORDER.length - 1 ? '' : GRADE_ORDER[k + 1] + cls.slice(gradeOf(cls).length);
};
const byGradeThenName = (a: string, b: string) => GRADE_ORDER.indexOf(gradeOf(a)) - GRADE_ORDER.indexOf(gradeOf(b)) || a.localeCompare(b);
/** The homeroom teachers at the start of the year. Who it is now is in the assignments (hat "homeroom"). */
export const HOMEROOM: Record<string, string> = {
  'ח׳1': 'יעל שושן', 'ח׳2': 'אורי בן דוד', 'ח׳3': 'רונית לוי', 'ח׳4': 'מורן אלקיים', 'ז׳3': 'גלית אשכנזי', 'ט׳1': 'שי נחמיאס',
};

const NAMES: [string, string][] = [
  ['נועה', 'ברק'], ['איתי', 'גולן'], ['מאיה', 'שפירא'], ['יונתן', 'אזולאי'], ['תמר', 'רוזן'], ['עומר', 'חדד'], ['ליה', 'פרץ'], ['דניאל', 'קליין'], ['שירה', 'אוחיון'], ['אדם', 'נחום'],
  ['אורי', 'מלכה'], ['הדר', 'ביטון'], ['נדב', 'שטרן'], ['רומי', 'אלמוג'], ['גיא', 'סעדה'], ['עלמה', 'דהן'], ['איתמר', 'וקנין'], ['אביגיל', 'פרידמן'], ['יואב', 'טל'], ['נגה', 'חזן'],
  ['אריאל', 'בן חיים'], ['מיכאלה', 'אורן'], ['עידן', 'ממן'], ['יעלי', 'גבאי'], ['רועי', 'זילברמן'], ['אגם', 'סויסה'], ['ניב', 'לנדאו'], ['אלה', 'עמר'], ['בן', 'כהנא'], ['שקד', 'ארביב'],
  // ז׳3
  ['ליאור', 'אדרי'], ['טליה', 'בר'], ['עמית', 'שרעבי'], ['יהלי', 'גרינברג'], ['אופיר', 'מימון'], ['ענבר', 'חסון'], ['נעם', 'רבינוביץ'], ['לביא', 'אטיאס'],
  // ט׳1
  ['אלמה', 'קורן'], ['יובל', 'סלים'], ['רוני', 'אשר'], ['הלל', 'ברגר'], ['זוהר', 'יוסף'], ['מעיין', 'גל-און'], ['אילאי', 'שמש'], ['ספיר', 'דיין'],
  // ח׳4
  ['שחר', 'לוינסון'], ['אביב', 'מרקוביץ'], ['קורל', 'בוזגלו'], ['תומר', 'הרשקוביץ'], ['נטע', 'עזרא'], ['איתן', 'פולק'], ['גפן', 'שלום'], ['אורין', 'דרעי'], ['ירדן', 'צור'], ['אליה', 'ששון'],
];
const P1 = ['מירב', 'רועי', 'ענבל', 'אבי', 'הילה', 'משה', 'קרן', 'יוסי', 'אורית', 'גיל'];
const P2 = ['אלון', 'סיגל', 'עידו', 'רינה', 'ניר', 'אסתר', 'שגיא', 'דנה', 'מאיר', 'טל'];
const STREETS = ['הרצל 12', 'ויצמן 4', 'הנביאים 27', 'רוטשילד 9', 'הגפן 3', 'בן גוריון 41', 'הדקל 15', 'סוקולוב 8', 'האלה 22', 'ז׳בוטינסקי 60'];

// the first ten (ח׳3) were tuned by hand so the demo shows a range of students
const LEVEL0 = [4.4, 3.3, 4.6, 2.3, 3.9, 2.9, 4.1, 3.5, 2.2, 4.0];
const ATT0: [number, number, number, number][] = [[97, 2, 1, 0], [92, 6, 3, 2], [98, 1, 0, 0], [85, 12, 7, 6], [95, 3, 2, 1], [88, 9, 5, 4], [96, 2, 1, 1], [91, 6, 4, 2], [79, 17, 9, 8], [94, 4, 2, 1]];
export const LEVEL: number[] = [];
const ATT: [number, number, number, number][] = [];
{
  const RG = rng(77);
  NAMES.forEach((_, i) => {
    if (i < 10) { LEVEL.push(LEVEL0[i]); ATT.push(ATT0[i]); return; }
    const L = +(2.2 + RG() * 2.5).toFixed(1);
    LEVEL.push(L);
    const pct = Math.min(99, Math.round(76 + (L - 2) * 8 + RG() * 3));
    ATT.push([pct, Math.round((100 - pct) / 1.4), Math.round(RG() * 6), Math.max(0, Math.round((5 - L) * 2.5))]);
  });
}
const classOf = (i: number) => (i < 10 ? 'ח׳3' : i < 20 ? 'ח׳1' : i < 30 ? 'ח׳2' : i < 38 ? 'ז׳3' : i < 46 ? 'ט׳1' : 'ח׳4');
const BIRTH_YEAR: Record<string, number> = { 'ז׳': 2013, 'ח׳': 2012, 'ט׳': 2011 };

export const STUDENTS: Student[] = NAMES.map(([first, last], i) => {
  const pad = String(100 + i * 7).padStart(4, '0');
  const cls = classOf(i);
  return {
    i, first, last, cls, level: LEVEL[i], eng: LEVEL[i] >= 3.4 ? 'a' : 'b',
    id: makeId('3' + String(4410210 + i * 1371).padStart(7, '0')),
    birth: `${String(3 + ((i * 3) % 25)).padStart(2, '0')}.${String(1 + ((i * 5) % 12)).padStart(2, '0')}.${BIRTH_YEAR[gradeOf(cls)]}`,
    country: i === 4 ? 'צרפת' : 'ישראל', aliya: i === 4 ? '08.2019' : '',
    city: i % 3 === 0 ? 'נס ציונה' : 'רחובות', street: STREETS[i % 10],
    p1: { name: `${P1[i % 10]} ${last}`, id: makeId('2' + String(5520110 + i * 913).padStart(7, '0')), phone: `050-000${pad}`, mail: `parent${i + 1}a@example.com` },
    p2: { name: `${P2[i % 10]} ${last}`, id: makeId('0' + String(6630220 + i * 577).padStart(7, '0')), phone: `052-000${pad}`, mail: `parent${i + 1}b@example.com` },
    att: { pct: ATT[i][0], days: ATT[i][1], lates: ATT[i][2], hw: ATT[i][3] },
  };
});

/* what each teacher works with: a homeroom class, ability groups, or the whole grade */
export const idsOf = (f: (s: Student) => boolean) => STUDENTS.filter(f).map((s) => s.i);
export const inGrade = (s: Student) => CLASSES.includes(s.cls);
export const GRADE_STUDENTS = STUDENTS.filter(inGrade);
/** Each student's class in the first year. */
const BASE_CLS = STUDENTS.map((s) => s.cls);
/** The demo's students as invented, before any details from Mashov replace theirs. */
const BASE_STUDENTS: Student[] = JSON.parse(JSON.stringify(STUDENTS));
/** The students' details from Mashov, by student number (the school's "pupils"). */
export type Pupils = Record<string, Pupil>;
/** A student who came only from Mashov, before the details are put in. */
const blankStudent = (i: number): Student => ({
  i, first: '', last: '', cls: '', level: 3, eng: 'a', id: '', birth: '', country: '', aliya: '', city: '', street: '',
  p1: { name: '', id: '', phone: '', mail: '' }, p2: { name: '', id: '', phone: '', mail: '' }, att: { pct: 0, days: 0, lates: 0, hw: 0 },
});
/** The same class `n` grades up ('' once past ט׳). */
const classesUp = (cls: string, n: number) => { let c = cls; for (let k = 0; k < n && c; k++) c = classUp(c); return c; };

/** The school as it is this year: which year, how many years since the demo began, and the classes. */
export interface School {
  /** the Gregorian year the school year starts in (2026 for תשפ״ז) */
  year: number;
  /** years moved up since the first year */
  shift: number;
  classes: string[];
  /** the date every file is due by (yyyy-mm-dd), set by the inclusion coordinator; unset: 31.12 of the school year */
  deadline?: string;
}
export const BASE_SCHOOL: School = { year: 2026, shift: 0, classes: BASE_CLASSES };
/**
 * Puts a school year in place: every student's class (a grade up for each year; '' once they finished ט׳),
 * the details that came from Mashov (`pupils`, which also adds the students who came only from there),
 * the class lists, and the filling deadline (the one the inclusion coordinator set, or 31.12 of the school year).
 */
export function applySchool(sc: School, pupils: Pupils = {}) {
  const n = Math.max(BASE_STUDENTS.length, ...Object.keys(pupils).map((k) => +k + 1).filter(Number.isInteger));
  STUDENTS.length = Math.min(STUDENTS.length, n);
  for (let i = 0; i < n; i++) {
    const base = BASE_STUDENTS[i] ? JSON.parse(JSON.stringify(BASE_STUDENTS[i])) as Student : blankStudent(i);
    if (BASE_STUDENTS[i]) base.cls = classesUp(BASE_CLS[i], sc.shift);
    const p = pupils[String(i)];
    if (p) {
      const { cls, year, p1, p2, att, at: _at, ...rest } = p;
      Object.assign(base, rest);
      if (cls) base.cls = classesUp(cls, Math.max(0, sc.year - (year ?? sc.year)));
      Object.assign(base.p1, p1);
      Object.assign(base.p2, p2);
      Object.assign(base.att, att);
    }
    if (STUDENTS[i]) Object.assign(STUDENTS[i], base); else STUDENTS[i] = base;
  }
  const all = [...sc.classes].sort(byGradeThenName);
  ALL_CLASSES.splice(0, ALL_CLASSES.length, ...all);
  CLASSES.splice(0, CLASSES.length, ...all.filter((c) => gradeOf(c) === FOLLOWED_GRADE));
  GRADE_STUDENTS.splice(0, GRADE_STUDENTS.length, ...STUDENTS.filter(inGrade));
  const set = sc.deadline && /^\d{4}-\d{2}-\d{2}$/.test(sc.deadline) ? sc.deadline.split('-').map(Number) : null;
  PERIOD.deadline = set ? new Date(set[0], set[1] - 1, set[2]) : new Date(sc.year, 11, 31);
}

/* ---- assignments: who does what in each class and group. The inclusion coordinator (and the grade coordinator) edit this. ---- */
export type HatKey =
  | 'homeroom' | 'mathA' | 'mathB' | 'engA' | 'engB' | 'shiluv' | 'sal' | 'psych';
export interface Hat {
  /** the subject or job, e.g. "מתמטיקה", "שילוב" */
  subject: string;
  /** what the teacher is there, e.g. "מורה למתמטיקה" (asM: for a man, where it differs) */
  as: string;
  asM?: string;
  sections: SectionKey[];
  /** the role whose own job this is (no "as" on the class card, e.g. the homeroom teacher in her class) */
  role?: RoleKey;
  /** an ability group (הקבצה) in the class: its name, and which of the class's students are in it */
  group?: { label: string; of: (s: Student) => boolean };
  /** only the students whose intervention log has this type (the personal-basket teacher: "סל אישי") */
  only?: string;
}
const MATH_PAGES: SectionKey[] = ['attention', 'motivation', 'math'];
/** Maths and English are taught in two ability groups in each class: the students split by level (invented for the demo). */
const mathA = (s: Student) => s.level >= 3.2;
export const HATS: Record<HatKey, Hat> = {
  homeroom: { subject: 'חינוך', as: 'מחנכת', asM: 'מחנך', sections: ROLES.mechanech.sections, role: 'mechanech' },
  shiluv: { subject: 'שילוב', as: 'מורת שילוב', asM: 'מורה שילוב', sections: ROLES.shiluv.sections, role: 'shiluv' },
  sal: { subject: 'סל אישי', as: 'מורת סל אישי', asM: 'מורה סל אישי', sections: ROLES.sal.sections, role: 'sal', only: 'סל אישי' },
  psych: { subject: 'פסיכולוגיה', as: 'פסיכולוגית', asM: 'פסיכולוג', sections: ROLES.psych.sections, role: 'psych' },
  mathA: { subject: 'מתמטיקה', as: 'מורה למתמטיקה', sections: MATH_PAGES, group: { label: 'הקבצה א׳', of: mathA } },
  mathB: { subject: 'מתמטיקה', as: 'מורה למתמטיקה', sections: MATH_PAGES, group: { label: 'הקבצה ב׳', of: (s) => !mathA(s) } },
  engA: { subject: 'אנגלית', as: 'מורה לאנגלית', sections: ROLES.english.sections, role: 'english', group: { label: 'הקבצה א׳', of: (s) => s.eng === 'a' } },
  engB: { subject: 'אנגלית', as: 'מורה לאנגלית', sections: ROLES.english.sections, role: 'english', group: { label: 'הקבצה ב׳', of: (s) => s.eng === 'b' } },
};
/** One per class, in the order of the staff page. */
export const CLASS_HATS: HatKey[] = ['homeroom', 'mathA', 'mathB', 'engA', 'engB', 'shiluv', 'sal', 'psych'];
export const byHat = (a: HatKey, b: HatKey) => CLASS_HATS.indexOf(a) - CLASS_HATS.indexOf(b);
/** The students of a class in one of its places: the whole class, or one ability group. */
export const studentsIn = (cls: string, h: HatKey) => idsOf((s) => s.cls === cls && (!HATS[h].group || HATS[h].group.of(s)));
/** "מתמטיקה · הקבצה א׳" */
export const groupName = (h: HatKey) => `${HATS[h].subject} · ${HATS[h].group!.label}`;
export const hatAs = (h: HatKey, male?: boolean) => (male && HATS[h].asM) || HATS[h].as;

export interface Assignment { cls: string; hat: HatKey; who: string }

/** The staff at the start of the year: the people the demo seeds in each role, and the other teachers. */
/** The demo's made-up numbers: 050-000XXXX, like the parents' */
const demoPhone = (last4: string) => `050000${last4}`;
const person = (name: string, role: RoleKey, id8: string, phone: string, more: Partial<User> = {}): User =>
  ({ tz: makeId(id8), name, first: name.split(' ')[0], role, phone: demoPhone(phone), ...more });
export const SEED_USERS: User[] = [
  ...ROLE_ORDER.filter((rk) => rk !== 'morah').map((rk): User => ({ tz: ROLES[rk].id, name: ROLES[rk].name, first: ROLES[rk].first, role: rk, phone: demoPhone(ROLES[rk].phone), demo: true, ...(PER_GRADE.includes(rk) && { grades: { [rk]: [FOLLOWED_GRADE] } }) })),
  // homeroom teacher of ח׳1 (she also teaches history; history isn't assigned in the system)
  person('יעל שושן', 'mechanech', '30125847', '5512', { demo: true }),
  person('אורי בן דוד', 'mechanech', '03984512', '6120', { male: true }),
  person('מורן אלקיים', 'mechanech', '20763495', '7084'),
  person('גלית אשכנזי', 'mechanech', '31029476', '2391'),
  person('שי נחמיאס', 'mechanech', '04275193', '9015', { male: true }),
  { tz: ROLES.morah.id, name: ROLES.morah.name, first: ROLES.morah.first, role: 'morah', phone: demoPhone(ROLES.morah.phone), male: true },
  person('נעמה פרידמן', 'morah', '20591834', '3368'),
  person('עדי מור', 'morah', '30847215', '1876'),
  person('שני קדוש', 'morah', '05138264', '4427'),
  person('טלי ורד', 'english', '20384617', '5093'),
];

export const SEED_ASSIGN: Assignment[] = [
  ...ALL_CLASSES.map((cls): Assignment => ({ cls, hat: 'homeroom', who: HOMEROOM[cls] })),
  // maths: רונית teaches group א׳ in ח׳1–ח׳3 (her own homeroom class included) and in two classes outside the grade
  ...ALL_CLASSES.map((cls): Assignment => ({ cls, hat: 'mathA', who: cls === 'ח׳4' ? 'אבי רז' : 'רונית לוי' })),
  ...ALL_CLASSES.map((cls): Assignment => ({ cls, hat: 'mathB', who: ['ח׳1', 'ח׳2'].includes(cls) ? 'אבי רז' : 'שני קדוש' })),
  // English: דוד teaches both groups in the grade, טלי in ז׳ and ט׳
  ...ALL_CLASSES.flatMap((cls): Assignment[] => (['engA', 'engB'] as HatKey[]).map((hat) => ({ cls, hat, who: CLASSES.includes(cls) ? ROLES.english.name : 'טלי ורד' }))),
  ...ALL_CLASSES.map((cls): Assignment => ({ cls, hat: 'shiluv', who: ROLES.shiluv.name })),
  ...ALL_CLASSES.map((cls): Assignment => ({ cls, hat: 'sal', who: ROLES.sal.name })),
  // ח׳4 has no psychologist yet, so the coordinator sees the gap
  ...ALL_CLASSES.filter((cls) => cls !== 'ח׳4').map((cls): Assignment => ({ cls, hat: 'psych', who: ROLES.psych.name })),
];

/** Who is assigned there now ('' when nobody). */
export const assignedIn = (assign: Assignment[], cls: string, hat: HatKey) => assign.find((a) => a.cls === cls && a.hat === hat)?.who ?? '';

/** The classes a grade-wide role works in (the others get their classes from the assignments). */
const ROLE_CLASSES: Partial<Record<RoleKey, string[]>> = { hachala: ALL_CLASSES, psych: ALL_CLASSES, matal: ALL_CLASSES };
/** The grades there are this year, in order (ז׳, ח׳, ט׳). */
export const allGrades = () => GRADE_ORDER.filter((g) => ALL_CLASSES.some((c) => gradeOf(c) === g));
/**
 * The grades she covers in a per-grade role (none if she doesn't have it).
 * People saved before each grade had its own kept the grade the demo follows.
 */
export const gradesOf = (u: User | undefined, rk: RoleKey): string[] =>
  !u || !hasRole(u, rk) ? [] : !PER_GRADE.includes(rk) ? allGrades() : (u.grades?.[rk] ?? [FOLLOWED_GRADE]);
/** The classes she works in through a role that covers whole classes (a per-grade one: the classes of her grades). */
export const roleClasses = (u: User, rk: RoleKey): string[] =>
  PER_GRADE.includes(rk) ? ALL_CLASSES.filter((c) => gradesOf(u, rk).includes(gradeOf(c))) : (hasRole(u, rk) && ROLE_CLASSES[rk]) || [];
/** "שכבת ח׳", "שכבות ז׳ וח׳" */
export const gradesLabel = (gs: string[]) => (!gs.length ? 'עוד בלי שכבה' : gs.length === 1 ? `שכבת ${gs[0]}` : `שכבות ${gs.slice(0, -1).join(', ')} ו${gs[gs.length - 1]}`);
export const HOME_SUB = 'כיתת החינוך שלך';

/**
 * What each teacher works with, given the current assignments: one card per class,
 * and one per ability group she teaches (across the classes of a grade, e.g. "אנגלית · הקבצה א׳" in ח׳1–ח׳4).
 */
export function unitsFor(u: User, assign: Assignment[]): Unit[] {
  const rks = rolesOf(u);
  const mine = assign.filter((a) => a.who === u.name);
  const own = (h: HatKey) => !!HATS[h].role && rks.includes(HATS[h].role!);
  const home: Unit[] = [];
  const rest: Unit[] = [];
  ALL_CLASSES.forEach((c) => {
    // the roles that cover this class whole (a grade-wide role), and the pages they fill in it
    const wideRoles = rks.filter((r) => roleClasses(u, r).includes(c));
    const wide = wideRoles.length > 0;
    const hats = mine.filter((a) => a.cls === c && !HATS[a.hat].group).map((a) => a.hat).sort(byHat);
    if (!wide && !hats.length) return;
    const isHome = hats.includes('homeroom');
    // a subject she teaches in a class that is hers anyway (her homeroom class) joins that class's card instead of a second one
    const foreign = hats.filter((h) => !own(h));
    const secs = [...new Set([...wideRoles.flatMap((r) => (ALL_PAGES_ROLES.includes(r) ? ALL_PAGES : ROLES[r].sections)), ...hats.flatMap((h) => HATS[h].sections)])];
    // there only for some of the students (סל אישי): the store keeps just them
    const only = !wide && hats.every((h) => HATS[h].only) ? HATS[hats[0]].only : undefined;
    const base: Unit = {
      key: 'c' + c, label: `כיתה ${c}`, sub: isHome ? HOME_SUB : `מחנך/ת: ${assignedIn(assign, c, 'homeroom') || 'לא שובץ/ה'}`,
      ids: idsOf((s) => s.cls === c), cls: c, grade: gradeOf(c), group: false, sections: secs, ...(only && { only }),
    };
    if (wide || hats.some(own)) (isHome ? home : rest).push(foreign.length ? { ...base, also: foreign.map((h) => HATS[h].subject).join(' ו') } : base);
    // in the other classes she is only a subject teacher
    else rest.push({ ...base, key: 't' + c, label: `${foreign.map((h) => HATS[h].subject).join(' ו')} · ${c}`, as: foreign.map((h) => hatAs(h, u.male)).join(' ו') });
  });
  const groups = mine.filter((a) => HATS[a.hat].group);
  const keys = [...new Set(groups.map((a) => `${a.hat}|${gradeOf(a.cls)}`))];
  keys.sort((x, y) => byHat(x.split('|')[0] as HatKey, y.split('|')[0] as HatKey) || x.localeCompare(y)).forEach((k) => {
    const [hat, grade] = k.split('|') as [HatKey, string];
    const cls = groups.filter((a) => a.hat === hat && gradeOf(a.cls) === grade).map((a) => a.cls).sort();
    rest.push({
      key: `g${hat}-${grade}`, label: groupName(hat),
      sub: `תלמידים ${cls.length > 1 ? 'מכיתות' : 'מכיתה'} ${cls.join(', ')}`, ids: cls.flatMap((c) => studentsIn(c, hat)), grade, group: true,
      sections: HATS[hat].sections, ...(!own(hat) && { as: hatAs(hat, u.male) }),
    });
  });
  return [...home, ...rest];
}

/** "מחנכת ח׳1 ומורה להיסטוריה": the grade-wide roles by name, the others from what they are assigned. */
export function titleOf(u: User, assign: Assignment[]): string {
  const rks = rolesOf(u);
  const roleTitle = (r: RoleKey) => (u.male && SHORT_M[r]) || ROLES[r].title;
  // the grade-wide roles by name, first; the others from what she is assigned
  const named = rks.filter((r) => GRADE_ROLES.includes(r)).map((r) => {
    if (!PER_GRADE.includes(r)) return ROLES[r].title;
    const gs = gradesOf(u, r);
    return `${(u.male && SHORT_M[r]) || ROLES[r].short} ${gs.length ? gradesLabel(gs) : '· עוד בלי שכבה'}`;
  });
  const mine = assign.filter((a) => a.who === u.name).sort((x, y) => byHat(x.hat, y.hat) || x.cls.localeCompare(y.cls));
  const homes = mine.filter((a) => a.hat === 'homeroom').map((a) => a.cls);
  const parts = [...new Set(mine.filter((a) => a.hat !== 'homeroom').map((a) => hatAs(a.hat, u.male)))];
  if (homes.length) parts.unshift(`${hatAs('homeroom', u.male)} ${homes.join(', ')}`);
  // a role she has but isn't assigned in yet ("מורה לאנגלית" before she gets an English group)
  const teaching = rks.filter((r) => !GRADE_ROLES.includes(r) && r !== 'morah' && r !== 'mechanech');
  teaching.forEach((r) => { const t = roleTitle(r); if (!parts.some((p) => p.startsWith(t) || p === ROLES[r].short)) parts.push(t); });
  const all = [...named, ...parts.filter((p) => !named.includes(p))];
  if (!all.length) return rks.includes('mechanech') ? roleTitle('mechanech') : 'מורה · עוד לא שובץ/ה';
  return all.length === 1 ? all[0] : `${all.slice(0, -1).join(', ')} ו${all[all.length - 1]}`;
}

/** Each teacher's own page-5 options, seen only by that teacher (by תעודת זהות). */
export const SEED_MY_TAGS: Record<string, string[]> = { [ROLES.mechanech.id]: ['רובוטיקה', 'שחייה'] };

/**
 * Who can put students on the Semel list. A homeroom teacher adds students of her own class; the counsellor in every class
 * of her grade; the inclusion coordinator, the psychologist and the learning-disabilities coordinator in every class of the school.
 * (The grade coordinator only reads.)
 */
export const LIST_MANAGERS: RoleKey[] = ['hachala', 'psych', 'matal', 'yoetzet'];

/** The students who start on the list in the demo: a few per class, among them everyone the demo already has work on. */
export const SEED_SEMEL: SemelEntry[] = [
  ...[0, 1, 3, 8].map((sid) => ({ sid, by: 'רונית לוי', date: '2026-09-15' })),
  ...[10, 11, 15].map((sid) => ({ sid, by: HOMEROOM['ח׳1'], date: '2026-09-16' })),
  ...[20, 22, 26].map((sid) => ({ sid, by: HOMEROOM['ח׳2'], date: '2026-09-16' })),
  ...[47, 50, 53].map((sid) => ({ sid, by: ROLES.rakezet.name, date: '2026-09-20' })),
  ...[30, 31, 34].map((sid) => ({ sid, by: HOMEROOM['ז׳3'], date: '2026-09-17' })),
  ...[39, 42].map((sid) => ({ sid, by: HOMEROOM['ט׳1'], date: '2026-09-17' })),
];
/** רונית took תמר off the list; her file is kept and can be restored for a year */
export const SEED_REMOVED: RemovedEntry[] = [
  { sid: 4, by: 'רונית לוי', date: '2026-09-15', removedBy: 'רונית לוי', removedOn: '2026-11-04' },
];
