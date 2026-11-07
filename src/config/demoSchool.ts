/**
 * Invented school data for the demo: teachers, classes, groups and students.
 * In the real system this comes from Mashov and the school's admin screen.
 */
import type { RemovedEntry, Role, RoleKey, SectionKey, SemelEntry, Student, Unit } from '../types';
import { makeId, rng } from '../lib/util';

export const ROLES: Record<RoleKey, Role> = {
  mechanech: {
    name: 'רונית לוי', first: 'רונית', title: 'מחנכת ח׳3 ומורה למתמטיקה', short: 'מחנכת', id: makeId('31278454'), phone: '4521',
    sections: [
      'personal', 'hobbies', 'development', 'opening', 'listen', 'oral', 'attention', 'motivation', 'emotional', 'social', 'behavior', 'strengths',
      'interventions', 'discussions', 'files', 'teamEnd', 'midH',
    ],
  },
  english: {
    name: 'דוד כהן', first: 'דוד', title: 'מורה לאנגלית', short: 'מורה לאנגלית', id: makeId('02233445'), phone: '7730',
    sections: ['attention', 'motivation', 'english'],
  },
  matal: {
    name: 'מיכל אברהם', first: 'מיכל', title: 'מת״לית חטיבת הביניים', short: 'מת״לית', id: makeId('20456781'), phone: '1189',
    sections: ['tests', 'makav', 'listen', 'oral', 'reading', 'writing', 'interventions', 'discussions', 'files', 'midH', 'tzabamT'],
  },
  yoetzet: {
    name: 'שרה מזרחי', first: 'שרה', title: 'יועצת שכבת ח׳', short: 'יועצת', id: makeId('05567812'), phone: '3302',
    sections: ['development', 'diagnoses', 'emotional', 'interventions', 'discussions'], dashboard: true,
  },
  // fills nothing herself: follows the grade's progress, assigns teachers, prepares the pedagogical meetings
  rakezet: {
    name: 'אורנה גל', first: 'אורנה', title: 'רכזת שכבת ח׳', short: 'רכזת', id: makeId('03345672'), phone: '5604',
    sections: [], dashboard: true,
  },
};
export const ROLE_ORDER: RoleKey[] = ['mechanech', 'english', 'matal', 'yoetzet', 'rakezet'];
export const roleById = (id: string) => ROLE_ORDER.find((k) => ROLES[k].id === id);

/** The grade this demo follows (the counsellor, the coordinator, the English groups). */
export const CLASSES = ['ח׳1', 'ח׳2', 'ח׳3', 'ח׳4'];
/** "ח׳2" → "ח׳" */
export const gradeOf = (cls: string) => cls.replace(/\d+$/, '');
/** The demo homeroom teacher's own class. */
export const HOME_CLASS = 'ח׳3';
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
const classUnit = (c: string): Unit => ({ key: 'c' + c, label: `כיתה ${c}`, sub: `מחנך/ת: ${HOMEROOM[c]}`, ids: idsOf((s) => s.cls === c), cls: c, grade: gradeOf(c), group: false });
const MIXED = `תלמידים מכיתות ${CLASSES.join(', ')}`;

/* ---- subject teachers: who teaches what in which class. The grade coordinator edits this. ---- */
export type HatKey = 'math' | 'lashon' | 'ravmelel';
/** Pages 10–14: the language teacher and the teacher of a text-heavy subject (תשפ"ו table, page 1). */
const LANGUAGE_PAGES: SectionKey[] = ['listen', 'oral', 'reading', 'writing', 'attention', 'motivation'];
export const HATS: Record<HatKey, { subject: string; as: string; sections: SectionKey[] }> = {
  math: { subject: 'מתמטיקה', as: 'מורה למתמטיקה', sections: ['attention', 'motivation', 'math'] },
  // the file asks for a second teacher on the language pages: these are usually the ones
  lashon: { subject: 'לשון', as: 'מורה ללשון', sections: LANGUAGE_PAGES },
  ravmelel: { subject: 'מקצוע רב מלל', as: 'מורה למקצוע רב מלל', sections: LANGUAGE_PAGES },
};
export const HAT_ORDER: HatKey[] = ['math', 'lashon', 'ravmelel'];
export interface Assignment { cls: string; hat: HatKey; who: string }
/** Teachers who don't log in to the demo, but can be assigned. */
export const STAFF = ['רונית לוי', 'יעל שושן', 'אורי בן דוד', 'מורן אלקיים', 'אבי רז', 'נעמה פרידמן', 'עדי מור'];
export const SEED_ASSIGN: Assignment[] = [
  // רונית teaches maths in ח׳1–ח׳3, her own homeroom class included, and in two classes outside the grade
  ...CLASSES.map((cls): Assignment => ({ cls, hat: 'math', who: cls === 'ח׳4' ? 'אבי רז' : 'רונית לוי' })),
  { cls: 'ז׳3', hat: 'math', who: 'רונית לוי' }, { cls: 'ט׳1', hat: 'math', who: 'רונית לוי' },
  ...CLASSES.map((cls): Assignment => ({ cls, hat: 'lashon', who: 'נעמה פרידמן' })),
  // היסטוריה: a text-heavy subject; ח׳4 has nobody yet, so the coordinator sees the gap
  ...CLASSES.filter((cls) => cls !== 'ח׳4').map((cls): Assignment => ({ cls, hat: 'ravmelel', who: 'עדי מור' })),
];

/** A class the teacher teaches a subject in, without being its homeroom teacher. */
const teachUnit = (a: Assignment): Unit => {
  const h = HATS[a.hat];
  return { ...classUnit(a.cls), key: `t${a.cls}-${a.hat}`, label: `${h.subject} · ${a.cls}`, sections: h.sections, as: h.as };
};

/** What each teacher works with, given the current subject assignments. */
export function unitsFor(rk: RoleKey, assign: Assignment[]): Unit[] {
  switch (rk) {
    case 'mechanech': {
      // the homeroom class comes first; in the other classes she is only a subject teacher
      const HOME = HOME_CLASS;
      const mine = assign.filter((a) => a.who === ROLES.mechanech.name)
        .sort((x, y) => x.cls.localeCompare(y.cls) || HAT_ORDER.indexOf(x.hat) - HAT_ORDER.indexOf(y.hat));
      // a subject she teaches in her own homeroom class joins that class's card instead of a second one
      const atHome = mine.filter((a) => a.cls === HOME).map((a) => HATS[a.hat]);
      const home: Unit = {
        ...classUnit(HOME), sub: 'כיתת החינוך שלך',
        ...(atHome.length && {
          sections: [...new Set([...ROLES.mechanech.sections, ...atHome.flatMap((h) => h.sections)])],
          also: atHome.map((h) => h.subject).join(' ו'),
        }),
      };
      return [home, ...mine.filter((a) => a.cls !== HOME).map(teachUnit)];
    }
    case 'english':
      return [
        { key: 'ga', label: 'אנגלית · הקבצה א׳', sub: MIXED, ids: idsOf((s) => inGrade(s) && s.eng === 'a'), grade: 'ח׳', group: true },
        { key: 'gb', label: 'אנגלית · הקבצה ב׳', sub: MIXED, ids: idsOf((s) => inGrade(s) && s.eng === 'b'), grade: 'ח׳', group: true },
      ];
    // the learning-disabilities coordinator works with the whole middle school, so she also has ז׳ and ט׳
    case 'matal':
      return ['ז׳3', ...CLASSES, 'ט׳1'].map(classUnit);
    default:
      return CLASSES.map(classUnit);
  }
}

/** Each teacher's own page-5 options, seen only by that teacher. */
export const SEED_MY_TAGS: Partial<Record<RoleKey, string[]>> = { mechanech: ['רובוטיקה', 'שחייה'] };

/**
 * Who can put students on the Semel list. A homeroom teacher adds students of her own class;
 * the coordinator, the learning-disabilities coordinator and the counsellor add in every class of the grade,
 * and only they can take a student off the list.
 */
export const LIST_MANAGERS: RoleKey[] = ['rakezet', 'matal', 'yoetzet'];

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
