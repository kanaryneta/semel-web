/**
 * The fields of the file's form pages and log pages, as in the תשפ"ו edition.
 * Built for a phone: choices are buttons, "אחר" opens a text field, and
 * fields that don't apply stay hidden until an answer calls for them.
 */
import type { DomainKey, FieldDef, FormSectionKey, FormValues, ListDef, ListSectionKey, StudentRecord } from '../types';
import { DOMAINS, DOMAIN_ORDER, periodOf } from './tik';
import { filled, fmtDate, stem } from '../lib/util';

/** Values of a 'multi' field ("a|b" → ["a", "b"]). Works for a single choice too. */
export const parts = (v: string | undefined) => (v ? v.split('|').filter(Boolean) : []);
export const has = (v: string | undefined, o: string) => parts(v).includes(o);
const gradeOf = (cls: string) => periodOf(cls).grade;

/* ---------- shared option lists ---------- */

const LANGS = ['עברית', 'ערבית', 'רוסית', 'אמהרית', 'אנגלית', 'צרפתית', 'ספרדית', 'אחר'];
const EDU = ['יסודית', 'תיכונית', 'בגרות', 'על-תיכונית / מקצועית', 'תואר ראשון', 'תואר שני ומעלה', 'לא ידוע'];
export const PARTICIPANTS = ['מחנך/ת', 'יועץ/ת', 'פסיכולוג/ית', 'מת״לית', 'מורת שילוב', 'רכז/ת שכבה', 'מנהל/ת', 'מורה מקצועי/ת', 'הורים', 'התלמיד/ה', 'אחר'];
const MED = ['בדיקת ראייה', 'בדיקת שמיעה', 'נוירולוג/ית', 'קלינאית תקשורת', 'מרפא/ה בעיסוק', 'פסיכולוג/ית', 'אחר'];
const LV8 = ['בלתי תקין', 'נמוך מאוד', 'נמוך מהממוצע', 'תקין מתחת לממוצע', 'ממוצע', 'תקין מעל הממוצע', 'גבוה', 'גבוה מאוד'];
const RATE5: [string, string][] = [['5', 'מצוין'], ['4', 'טוב מאוד'], ['3', 'ממוצע'], ['2', 'מתחת לממוצע'], ['1', 'נמוך מאוד']];
export const MECHVAN: [string, string][] = [
  ['1', 'נמצאו פערים חריגים ומשמעותיים במידה רבה מאוד'],
  ['2', 'נמצאו פערים במידה בינונית'],
  ['3', 'נמצאו פערים קלים, במידה מועטה'],
  ['4', 'לא נמצאו פערים'],
];
const RESULTS = [
  'לא ניכרת התקדמות (התלמיד/ה זקוק/ה למענה נוסף או אחר)',
  'ניכרת התקדמות מועטה (חלק מועט מהיעדים הושגו)',
  'ניכרת התקדמות חלקית הדורשת המשך התערבות (חלק מהיעדים הושגו)',
  'ניכרת התקדמות טובה (יעדים בודדים דורשים המשך התערבות)',
  'ניכרת התקדמות משמעותית (כל היעדים שהוגדרו הושגו במלואם)',
  'ניכרת התקדמות ביחס לעצמו/ה אך לא ביחס לרמת הכיתה',
  'אחר',
];

/* ---------- suggestions from what the teachers already rated ---------- */

/**
 * A 1–5 achievement suggested from the file's statements (current period, or the previous one if nothing yet).
 * A domain marked "fine" on the opening page counts as טוב מאוד.
 */
function fromFile(label: string, src: [DomainKey, number[]?][]) {
  return (r: StudentRecord) => {
    const vals: number[] = [];
    let prev = false;
    let fine = false;
    src.forEach(([d, idx]) => {
      if (r.opening[d] === true) { fine = true; return; }
      const useCur = Object.keys(r.cur[d] ?? {}).length > 0;
      if (!useCur && Object.keys(r.prev[d] ?? {}).length) prev = true;
      Object.entries((useCur ? r.cur[d] : r.prev[d]) ?? {}).forEach(([i, v]) => { if (!idx || idx.includes(+i)) vals.push(v); });
    });
    if (!vals.length) return fine ? { v: '4', why: `${label} סומן/ה כתקין/ה בדף הפתיחה` } : undefined;
    const a = vals.reduce((x, y) => x + y, 0) / vals.length;
    return { v: String(Math.round(a)), why: `ממוצע ${a.toFixed(1)} ב-${vals.length} היגדים בתיק${prev ? ' (מהתקופה הקודמת)' : ''}` };
  };
}

const ACH: { k: string; l: string; src?: [DomainKey, number[]?][] }[] = [
  { k: 'read', l: 'קריאה', src: [['reading', [0, 1]]] },
  { k: 'comp', l: 'הבנת הנקרא', src: [['reading', [2, 3, 4, 5, 6, 7]]] },
  { k: 'write', l: 'כתיבה (איכות וניסוח)', src: [['writing']] },
  { k: 'math', l: 'מתמטיקה', src: [['math']] },
  { k: 'eng', l: 'אנגלית', src: [['english']] },
  { k: 'lang2', l: 'שפה זרה נוספת' },
  { k: 'attn', l: 'קשב', src: [['attention']] },
  { k: 'habits', l: 'הרגלי למידה', src: [['motivation', [0, 1, 2, 4, 5]]] },
  { k: 'motiv', l: 'מוטיבציה', src: [['motivation', [3]]] },
];

/** The achievements table of the team meetings, with one tap to take every suggestion. */
function achievements(): FieldDef[] {
  return [
    { g: 'דירוג ההישגים, לפי הצלבת המידע מהתיק', hint: 'ליד כל תחום מופיעה הצעה מתוך הדירוגים שהמורים כבר מילאו. אפשר לקבל אותה או לבחור אחרת.' },
    {
      type: 'preset', l: 'קבלת כל ההצעות מהתיק',
      apply: (r) => Object.fromEntries(ACH.flatMap((a) => {
        const sg = a.src && fromFile(a.l, a.src)(r);
        return sg ? [[a.k, sg.v]] : [];
      })),
    },
    ...ACH.flatMap((a): FieldDef[] => a.src
      ? [{ k: a.k, l: a.l, type: 'rate', rate: RATE5, req: true, wide: true, suggest: fromFile(a.l, a.src) }]
      : [
        { k: 'lang2n', l: 'שפה זרה נוספת: איזו?', ph: 'למשל: ערבית', hint: 'אם אין, משאירים ריק' },
        { k: a.k, l: a.l, type: 'rate', rate: RATE5, req: true, wide: true, show: (f) => filled(f.lang2n) },
      ]),
  ];
}

const Q_GAPS = 'האם קיימים פערים בהישגים בין המקצועות השונים ובתוכם?';
const questions = (first: string, extra: string[] = []): FieldDef[] => [
  { g: 'שאלות לדיון', hint: 'בכל שאלה חובה לפרט.' },
  ...[
    first,
    'האם לתלמיד/ה ידע שאינו מתבטא בהישגיו/ה?',
    Q_GAPS,
    'האם קיימים קשיים מהותיים בהבנת הנלמד?',
    'האם קיימת פניות רגשית ללמידה?',
    'האם התלמיד/ה רכש/ה אסטרטגיות המאפשרות לו/ה להתקדם?',
    ...extra,
  ].map((l, i): FieldDef => ({
    k: `q${i + 1}`, l, type: 'yn', req: true, wide: true,
    hint: l === Q_GAPS ? 'התייחסו לפערים בין מקצועות רבי מלל לדלי מלל ולמקצועות השפה (עברית, ערבית, שפה זרה נוספת)'
      : l.startsWith('האם קיימים קשיים') ? 'כגון הבנת הוראות, הבנת הנשמע, גם במצבים של תיווך' : undefined,
  })),
];

const meetingHead = (): FieldDef[] => [
  { g: 'פרטי הישיבה' },
  { k: 'date', l: 'תאריך הישיבה', type: 'date', req: true, half: true },
  { k: 'who', l: 'המשתתפים ותפקידם', type: 'multi', opts: PARTICIPANTS, other: true, req: true, wide: true },
  { k: 'names', l: 'שמות המשתתפים', ph: 'למשל: רונית לוי, שרה מזרחי', wide: true },
];

const mechvan = (k = 'mechvan'): FieldDef =>
  ({ k, l: 'דירוג תפקוד התלמיד/ה במחוון (1–4)', type: 'rate', rate: MECHVAN, list: true, req: true, wide: true });

const suspected = (f: FormValues) => f.mechvan === '1' || f.mechvan === '2';

/* ---------- the student's intervention log, used to prefill the meeting pages ---------- */
const interventionsText = (r: StudentRecord) => r.lists.interventions
  .map((e) => `• ${[e.v.kind, parts(e.v.area).join(', ')].filter(Boolean).join(', ')}${e.v.goals ? `: ${e.v.goals}` : ''}`)
  .join('\n');

/* ---------- form pages ---------- */

const parent = (n: 1 | 2): FieldDef[] => {
  const p = `p${n}` as const;
  const away = (f: FormValues) => f[`${p}away`] === '1';
  const sick = (f: FormValues) => f[`${p}sick`] === '1';
  return [
    { g: `הורה / אפוטרופוס ${n}` },
    { k: `${p}n`, l: 'שם', src: (s) => s[p].name },
    { k: `${p}i`, l: 'תעודת זהות', src: (s) => s[p].id },
    { k: `${p}p`, l: 'טלפון נייד', src: (s) => s[p].phone },
    { k: `${p}m`, l: 'דוא״ל', src: (s) => s[p].mail },
    { k: `${p}edu`, l: 'השכלה', type: 'choice', opts: EDU, req: true, wide: true },
    { k: `${p}work`, l: 'תעסוקה', type: 'choice', opts: ['עובד/ת', 'לא עובד/ת', 'לא ידוע'], req: true, wide: true },
    { k: `${p}away`, l: 'גר/ה בכתובת אחרת מהתלמיד/ה', type: 'check', wide: true },
    { k: `${p}city`, l: 'יישוב', req: true, half: true, show: away },
    { k: `${p}street`, l: 'רחוב ומספר בית', req: true, half: true, show: away },
    { k: `${p}sick`, l: 'יש מצב בריאותי שחשוב לציין (מחלה, נכות)', type: 'check', wide: true },
    { k: `${p}health`, l: 'מצב בריאותי', type: 'textarea', req: true, show: sick },
  ];
};

const amit = (y: 'ז׳' | 'ט׳', p: string): FieldDef[] => {
  const inGrade = y === 'ט׳' ? (_: FormValues, st: { cls: string }) => gradeOf(st.cls) === 'ט׳' : () => true;
  const on = (f: FormValues, st: { cls: string }) => inGrade(f, st) && f[`${p}na`] !== '1';
  return [
    { g: `מבדק עמי״ת, כיתה ${y}`, show: inGrade },
    { k: `${p}na`, l: 'המבדק עוד לא נערך, או שהתלמיד/ה לא נבחן/ה', type: 'check', wide: true, show: inGrade },
    { k: `${p}r`, l: 'הבנת הנקרא: ציון במבדק השלם', type: 'number', req: true, half: true, show: on },
    { k: `${p}w`, l: 'הבעה בכתב: ציון במבדק השלם', type: 'number', req: true, half: true, show: on },
    { k: `${p}rl`, l: 'הבנת הנקרא: רמת ביצוע', type: 'choice', opts: ['מתקדמת', 'תקינה', 'בסיסית', 'נמוכה מבסיסית'], req: true, wide: true, show: on },
    { k: `${p}wl`, l: 'הבעה בכתב: רמת ביצוע', type: 'choice', opts: ['טובה מאוד', 'טובה', 'בסיסית', 'נמוכה', 'נמוכה מאוד'], req: true, wide: true, show: on },
  ];
};

const mapping = (p: string, name: string, other = false): FieldDef[] => {
  const started = (f: FormValues) => filled(f[p]) || filled(f[`${p}d`]);
  return [
    { g: `מבדק מיפוי ${name}`, hint: other ? 'אם נערך מבדק מיפוי במקצוע נוסף' : undefined },
    ...(other ? [{ k: `${p}sub`, l: 'באיזה מקצוע?', half: true } as FieldDef] : []),
    { k: `${p}d`, l: 'תאריך', type: 'date', half: true },
    { k: p, l: 'ציון', type: 'number', half: true },
    { k: `${p}h`, l: 'קשיים', type: 'textarea', show: started },
    { k: `${p}s`, l: 'כוחות', type: 'textarea', show: started },
    { k: `${p}n`, l: 'הערות', show: started },
  ];
};

const DEV: [string, string][] = [['preg', 'הריון'], ['birth', 'לידה'], ['motor', 'התפתחות מוטורית'], ['lang', 'התפתחות שפתית']];
const yesOnly = (k: string) => (f: FormValues) => f[k] === 'יש';

const PROCS = [
  'נדרשת העמקה ומיקוד בהתערבות נוספת או שונה, ומעקב אחר תוצאות ההתערבות של מחצית ב׳',
  'נדרש איסוף מידע מעמיק יותר על תפקוד התלמיד/ה בשיעורים ועל הפגנת ידיעותיו/ה',
  'נדרש מידע השוואתי מעמיק יותר על התקדמות או אי-התקדמות (השוואת תעודות לאורך השנים, תוצרים כתובים)',
  'חסר מידע נוסף על ההיסטוריה והרקע של התלמיד/ה',
  'חסר מידע נוסף על יכולת הקריאה (איסוף מידע מכמה מורים, נספח ב׳ בחוזר)',
  'נדרשת הסכמה בין המורים על הפערים בתפקוד ועל מקורם, או היוועצות עם מורים נוספים',
  'נדרש מעקב נוסף אחר הרגלי הלמידה והמחברות',
  'בדיקה נוספת: האם המקור לפערים הוא חסך לימודי (ביקור סדיר, התקדמות בלמידה פרטנית, ידע בחומר חדש)',
  'בדיקת נחיצות ההתאמות באמצעות מבחן משווה',
  'מבחן חוזר: עבודה עם התלמיד/ה על תשובה אחת, ואז בחינה חוזרת זהה ללא התאמות',
  'אחר',
];
const COMPARE = PROCS[8];

const STATUS_T = [
  'התלמיד/ה מגלה קשיים בכל התחומים',
  'ניכר חסך לימודי',
  'התלמיד/ה טרם רכש/ה את הרמה הנדרשת',
  'ניכרת התקדמות ביחס לעצמו/ה אך לא ביחס לרמת הכיתה',
  'למרות ההתערבות ורכישת הידע, התלמיד/ה אינו/ה מצליח/ה להביע את ידיעותיו/ה',
  'ניכרת יכולת למידה עצמאית',
  'התלמיד/ה מצליח/ה ללמוד, להבין ולהתקדם',
  'ניכרת התקדמות טובה (יעדים בודדים דורשים המשך התערבות)',
  'ניכרת התקדמות משמעותית (מרבית היעדים הושגו במלואם)',
  'אחר',
];
const RECS: [string, string, string[]][] = [
  ['noDiag', 'דיון בהתאמות שאינן מחייבות אבחון', ['הארכת זמן הבחינה ב-25%', 'הגדלת שאלון הבחינה', 'שעתוק הבחינה']],
  ['did', 'אבחון דידקטי', ['התעלמות משגיאות כתיב', 'דף נוסחאות מורחב במתמטיקה', 'הקראת שאלון הבחינה', 'הכתבת המבחן לבוחן נייטרלי', 'באנגלית: השמעת שאלון', 'באנגלית: הקלדת תשובות']],
  ['psy', 'אבחון פסיכודידקטי', [
    'היבחנות בעל פה', 'מבחן מתוקשב באנגלית', 'שאלון מותאם במקצועות רבי המלל', 'שאלון מותאם במקצועות המדעים',
    'שאלון מותאם בעברית: הבנה, הבעה ולשון (מגזר יהודי)', 'שאלון מותאם בערבית: הבנה, הבעה ולשון (מגזר לא יהודי)',
    'שאלון מותאם בעברית (מגזר לא יהודי)', 'הקראה בנוסף למבחן מותאם בעברית: הבנה, הבעה ולשון (מגזר יהודי)',
    'הקראה בנוסף למבחן מותאם בערבית: הבנה, הבעה ולשון (מגזר לא יהודי)', 'הקראה בנוסף למבחן מותאם בעברית (מגזר לא יהודי)',
    'המרת בחינה במתמטיקה למקצוע מדעי אחר',
  ]],
];

export const FORM: Record<FormSectionKey, FieldDef[]> = {
  personal: [
    { g: 'פרטי התלמיד/ה' },
    { k: 'first', l: 'שם פרטי', src: (s) => s.first },
    { k: 'last', l: 'שם משפחה', src: (s) => s.last },
    { k: 'id', l: 'תעודת זהות', src: (s) => s.id },
    { k: 'birth', l: 'תאריך לידה', src: (s) => s.birth },
    { k: 'country', l: 'ארץ לידה', src: (s) => s.country },
    { k: 'aliya', l: 'תאריך עלייה', src: (s) => s.aliya || '—' },
    { k: 'addr', l: 'כתובת מגורים', src: (s) => `${s.street}, ${s.city}`, wide: true },
    { k: 'languages', l: 'השפות המדוברות בבית (עם הילד/ה)', type: 'multi', opts: LANGS, other: true, req: true, wide: true, hint: 'אפשר לסמן כמה' },
    { k: 'sector', l: 'מגזר', type: 'choice', opts: ['יהודי', 'ערבי', 'דרוזי', 'בדואי', 'אחר'], other: true, req: true, wide: true },
    { g: 'מצב משפחתי' },
    { k: 'marital', l: 'מצב משפחתי של ההורים', type: 'choice', opts: ['נשואים', 'גרושים', 'פרודים', 'הורה יחידני', 'אחר'], other: true, req: true, wide: true },
    {
      k: 'livesWith', l: 'ההורים לא גרים יחד: אצל מי גר/ה התלמיד/ה?', type: 'choice', other: true, req: true, wide: true,
      opts: (s) => [`אצל ${s.p1.name}`, `אצל ${s.p2.name}`, 'משמורת משותפת', 'אחר'],
      show: (f) => filled(f.marital) && f.marital !== 'נשואים' && f.marital !== 'הורה יחידני',
    },
    ...parent(1),
    ...parent(2),
  ],

  development: [
    { g: 'רקע התפתחותי שנמסר על ידי ההורים', hint: 'בדרך כלל אפשר להשלים את כל העמוד בשיחה אחת עם ההורים, בסיוע היועץ/ת או הפסיכולוג/ית.' },
    { type: 'preset', l: 'לפי ההורים, ההתפתחות תקינה בכל התחומים', apply: Object.fromEntries(DEV.map(([k]) => [k, 'תקין'])) },
    ...DEV.flatMap(([k, l]): FieldDef[] => [
      { k, l, type: 'choice', opts: ['תקין', 'לא תקין', 'לא ידוע'], req: true, wide: true },
      { k: `${k}n`, l: `${l}: מה לא היה תקין?`, req: true, wide: true, show: (f) => f[k] === 'לא תקין' },
    ]),
    { k: 'devOther', l: 'אחר', type: 'textarea', hint: 'פרט התפתחותי נוסף שההורים מסרו' },
    { g: 'בדיקות של רופאים ואנשי מקצוע' },
    { k: 'med', l: 'האם נעשו בדיקות?', type: 'choice', opts: ['לא ידוע על בדיקות', 'נעשו בדיקות'], req: true, wide: true },
    { k: 'medT', l: 'אילו בדיקות?', type: 'multi', opts: MED, req: true, wide: true, hint: 'אפשר לסמן כמה. לכל בדיקה ייפתחו השדות שלה.', show: (f) => f.med === 'נעשו בדיקות' },
    ...MED.flatMap((t, i): FieldDef[] => {
      const on = (f: FormValues) => f.med === 'נעשו בדיקות' && has(f.medT, t);
      return [
        { g: t === 'אחר' ? 'בדיקה אחרת' : t, show: on },
        ...(t === 'אחר' ? [{ k: `m${i}name`, l: 'איזו בדיקה?', req: true, wide: true, show: on } as FieldDef] : []),
        { k: `m${i}d`, l: 'תאריך', type: 'date', req: true, half: true, show: on },
        { k: `m${i}s`, l: 'שם החתום על המסמך', half: true, show: on },
        { k: `m${i}f`, l: 'ממצא', type: 'textarea', req: true, show: on },
        { k: `m${i}r`, l: 'המלצות', type: 'textarea', show: on },
      ];
    }),
    { g: 'מחלות, אשפוזים וטיפול תרופתי' },
    { k: 'ill', l: 'מחלה או אשפוז', type: 'choice', opts: ['אין', 'יש', 'לא ידוע'], req: true, wide: true },
    { k: 'illD', l: 'תאריך', type: 'date', half: true, show: yesOnly('ill') },
    { k: 'illT', l: 'תיאור', type: 'textarea', req: true, show: yesOnly('ill') },
    { k: 'illN', l: 'הערות', show: yesOnly('ill') },
    { k: 'meds', l: 'טיפול תרופתי קבוע', type: 'choice', opts: ['אין', 'יש', 'לא ידוע'], req: true, wide: true },
    { k: 'medsD', l: 'מתאריך', type: 'date', half: true, show: yesOnly('meds') },
    { k: 'medsT', l: 'תיאור', type: 'textarea', req: true, show: yesOnly('meds') },
    { k: 'medsN', l: 'הערות', show: yesOnly('meds') },
  ],

  tests: [
    ...amit('ז׳', 'a7'),
    ...amit('ט׳', 'a9'),
    ...mapping('mm', 'במתמטיקה'),
    ...mapping('me', 'באנגלית'),
    ...mapping('mo', 'במקצוע אחר', true),
  ],

  makav: [
    { g: 'ערכת מעק״ב', hint: 'משבצים את רמת הביצוע לפי הנורמות לכיתה ו׳.' },
    { k: 'na', l: 'התלמיד/ה לא נבדק/ה בערכת מעק״ב', type: 'check', wide: true },
    { k: 'date', l: 'תאריך הבדיקה', type: 'date', req: true, half: true, show: (f) => f.na !== '1' },
    ...([['t1', 'קריאת טקסט מנוקד ״עשרים תלמידים״'], ['t2', 'קריאת טקסט ״מעטפת האוויר״'], ['t3', 'הכתבה']] as const).flatMap(([k, l]): FieldDef[] => {
      const on = (f: FormValues) => f.na !== '1';
      return [
        { g: l, show: on },
        { k: `${k}r`, l: 'קצב', type: 'choice', opts: LV8, req: true, wide: true, show: on },
        { k: `${k}a`, l: 'דיוק', type: 'choice', opts: LV8, req: true, wide: true, show: on },
        { k: `${k}n`, l: 'הערות', wide: true, show: on },
      ];
    }),
  ],

  teamEnd: [
    ...meetingHead(),
    ...achievements(),
    ...questions('האם יש שיפור בתפקודו/ה של התלמיד/ה בתום שנת ההתערבות?'),
    { g: 'המשך' },
    { k: 'next', l: 'האם מומלצת התערבות נוספת בשנה הבאה?', type: 'yn', detailWhen: 'כן', req: true, wide: true, hint: 'אם כן, פרטו מהי' },
    { k: 'factors', l: 'גורמים נוספים שיכולים להסביר את הקושי', type: 'textarea' },
    mechvan(),
    { g: 'סיכום המידע ועיקרי הדיון' },
    { k: 'summary', l: 'סיכום המידע ועיקרי הדיון', type: 'textarea', req: true, prefill: { label: 'התחלה מעמוד 20', from: (r) => [r.strengths.s && `חוזקות:\n${r.strengths.s}`, r.strengths.w && `תחומים לחיזוק:\n${r.strengths.w}`].filter(Boolean).join('\n\n') } },
    { k: 'decisions', l: 'החלטות, המלצות ויעדים להתערבות בהמשך', type: 'textarea', req: true },
    { k: 'sign', l: 'חתימה', type: 'sign', req: true, wide: true },
  ],

  midH: [
    ...meetingHead(),
    ...achievements(),
    ...questions('האם יש שיפור בתפקודו/ה של התלמיד/ה בתום 3 מחציות התערבות?', ['האם נמצאו פערים חריגים ומשמעותיים מאוד בין התפקודים השונים של התלמיד/ה?']),
    { k: 'factors', l: 'גורמים נוספים שיכולים להסביר את הקושי', type: 'textarea' },
    { g: 'מיקוד בהתערבות המומלצת למחצית ב׳' },
    { k: 'strong', l: 'לפי חוות הדעת של מרבית המורים, החוזקות של התלמיד/ה', type: 'textarea', req: true, prefill: { label: 'העתקה מעמוד 20', from: (r) => r.strengths.s } },
    { k: 'weak', l: 'לפי חוות הדעת של מרבית המורים, הקשיים של התלמיד/ה', type: 'textarea', req: true, prefill: { label: 'העתקה מעמוד 20', from: (r) => r.strengths.w } },
    { k: 'soFar', l: 'המטרות שהוגדרו וסוגי ההתערבויות שיושמו עד כה', type: 'textarea', req: true, prefill: { label: 'העתקה מתיעוד ההתערבויות', from: interventionsText } },
    { k: 'goalsB', l: 'מטרות והתערבויות לתלמיד/ה במחצית ב׳', type: 'textarea', req: true },
    mechvan(),
    { g: 'החלטות צב״מ: חשד ללקות למידה', hint: 'התפקוד דורג 1 או 2 במחוון. ציינו אילו תהליכים יסייעו לבסס את ההחלטה על מקור הפערים.', show: suspected },
    { k: 'procs', l: 'התהליכים הנדרשים', type: 'multi', opts: PROCS, list: true, other: true, req: true, wide: true, show: suspected },
    { k: 'compare', l: 'מבחן משווה: איזו התאמה נבדקת, ובאילו מקצועות?', req: true, wide: true, show: (f) => suspected(f) && has(f.procs, COMPARE) },
    { k: 'procsWhy', l: 'תהליכי ההתערבות שיסייעו בביסוס ההחלטה, והנימוק לבחירתם', type: 'textarea', req: true, hint: 'חשוב להתייחס לתחומים שבהם יש יכולת פיצוי, ולצרף את החומרים המעידים על הבחירה (בעמוד ״קבצים ועדויות״).', show: suspected },
    { k: 'sign', l: 'חתימה', type: 'sign', req: true, wide: true },
  ],

  tzabamT: [
    { g: 'מצבו/ה הנוכחי של התלמיד/ה', hint: 'בהסתמך על ממצאי התהליך התלת-שנתי (מבדק עמי״ת בכיתה ט׳, עדויות תומכות, מבחנים ופערים).' },
    { k: 'status', l: 'מה מתאר את התלמיד/ה עכשיו?', type: 'multi', opts: STATUS_T, list: true, other: true, req: true, wide: true, hint: 'אפשר לסמן כמה' },
    mechvan(),
    { k: 'applied', l: 'תהליכי ההתערבות שיושמו בשנתיים האחרונות, והנימוק לבחירתם', type: 'textarea', req: true, hint: 'התקדמות, תהליכים מעכבים, שילוב כל הממצאים ותחומים שבהם יש יכולת פיצוי.', prefill: { label: 'העתקה מתיעוד ההתערבויות', from: interventionsText } },
    { g: 'הפניה לאבחון והתאמות' },
    { k: 'refer', l: 'האם הוחלט להפנות את התלמיד/ה לאבחון במל״ל?', type: 'yn', detailWhen: 'כן', req: true, wide: true, hint: 'אם כן, פרטו את סוג האבחון וההתאמות המומלצות' },
    { k: 'recs', l: 'ההמלצה', type: 'multi', opts: RECS.map((x) => x[1]), list: true, wide: true, hint: 'אפשר לסמן כמה. לכל המלצה נפתחות ההתאמות שלה.' },
    ...RECS.map(([k, l, opts]): FieldDef => ({ k: `acc_${k}`, l: `${l}: אילו התאמות?`, type: 'multi', opts, list: true, req: true, wide: true, show: (f) => has(f.recs, l) })),
    { g: 'סיכום' },
    { k: 'summary', l: 'סיכום עיקרי הדיון וההחלטות', type: 'textarea', req: true },
    { k: 'principal', l: 'שם המנהל/ת', req: true, half: true },
    { k: 'sign', l: 'חתימה', type: 'sign', req: true, wide: true },
  ],
};

/* ---------- log pages ---------- */

const GIVERS_CLASS = ['מחנך/ת', 'מורה מקצועי/ת', 'אחר'];
const GIVERS = ['מת״לית', 'מורת שילוב', 'מחנך/ת', 'יועץ/ת', 'מורה פרטנית', 'מורה אל״ה', 'פסיכולוג/ית', 'מטפל/ת רגשי/ת', 'קלינאית תקשורת', 'מרפא/ה בעיסוק', 'נציג/ת שח״ר', 'קב״ס', 'גורם חוץ בית ספרי', 'אחר'];
const IN_CLASS = 'בכיתה';
const AREAS = [...DOMAIN_ORDER.map((d) => DOMAINS[d].title), 'אחר'];
/** in class, listening comprehension and attention are not intervention areas */
const AREAS_CLASS = AREAS.filter((a) => a !== DOMAINS.listen.title && a !== DOMAINS.attention.title);
/** shown only once "איפה ההתערבות?" is answered (and its own condition holds) */
const afterKind = (d: FieldDef): FieldDef => ({ ...d, show: (f, st) => filled(f.kind) && (!d.show || d.show(f, st)) });
const inClass = (opts: string[]) => (f: FormValues) => (f.kind === IN_CLASS ? opts : undefined);

/** "הצעת המערכת" for an intervention in class: ticking a line adds it to the text */
const PICKS = {
  reason: [
    'קיימים פערים לימודיים בתחום ______.',
    'טרם ביסס מיומנויות ואסטרטגיות למידה בסיסיות.',
    'מתקשה בהבנת הוראות, מושגים ויישום הידע הנלמד.',
    'מתקשה בהבעה בכתב ובהצגת ידע באופן ברור ומאורגן.',
    'זקוק לתיווך ולהכוונה במהלך ביצוע משימות.',
    'מתקשה בהתארגנות לקראת הלמידה ובניהול הציוד.',
    'מתקשה להתחיל משימות, להתמיד בהן ולהשלימן.',
    'מתקשה לנצל ביעילות את זמן השיעור.',
    'מתקשה לשמור על קשב וריכוז ודעתו מוסחת בקלות.',
    'מתקשה לעקוב אחר רצף השיעור.',
    'אינו מבצע או מגיש משימות באופן עקבי.',
    'מגלה מוטיבציה נמוכה ללמידה ונמנע ממשימות מאתגרות.',
    'מתקשה לעבוד באופן עצמאי ולבקש עזרה בעת הצורך.',
  ],
  goals: [
    'לצמצם פערים ולבסס ידע ומיומנויות נדרשות בתחום.',
    'להקנות ולבסס אסטרטגיות למידה שיאפשרו עבודה עצמאית יותר.',
    'לשפר הבנת הוראות ומושגים ולפתח יכולת ליישם ידע.',
    'לשפר את יכולת ההבעה בכתב וארגון התשובה.',
    'להגביר עצמאות בביצוע משימות ולהפחית תלות בתיווך.',
    'לפתח הרגלי התארגנות שיאפשרו הגעה מוכנה ללמידה.',
    'לשפר התחלת משימה, התמדה והשלמה.',
    'להגביר את זמן העיסוק הפעיל בלמידה.',
    'לשפר את היכולת לשמור על קשב ולחזור למשימה לאחר הסחה.',
    'לשפר מעקב אחר מהלך השיעור וההנחיות המרכזיות.',
    'להגביר עקביות בביצוע ובהגשת משימות.',
    'להגביר מעורבות, מוטיבציה ונכונות להתמודד עם משימות.',
    'לפתח עצמאות ויכולת לזהות קושי ולפנות לעזרה.',
  ],
  desc: [
    'הוראה ממוקדת, חזרה על תכנים מרכזיים ותרגול מותאם של ידע ומיומנויות חסרות.',
    'הקניה ותרגול של אסטרטגיות למידה, פירוק משימות לשלבים ושימוש בכלים מארגנים.',
    'תיווך הוראות ומושגים, בדיקת הבנה ותרגול יישום הידע במשימות שונות.',
    'תרגול בניית תשובה, ארגון מידע ושימוש בתבניות כתיבה.',
    'מתן תיווך מובנה בתחילת המשימה והפחתה הדרגתית של הסיוע.',
    'בניית שגרת התארגנות קבועה הכוללת ציוד, פתיחת חומרי למידה והיערכות לשיעור.',
    'חלוקת משימות לשלבים, קביעת יעדי ביניים ומעקב אחר התקדמות.',
    'הגדרת משימות ברורות ותחומות בזמן, תזכורות ממוקדות ומעקב אחר זמן העבודה.',
    'צמצום גורמי הסחה, חלוקת העבודה לפרקי זמן קצרים ומתן תזכורות לחזרה למשימה.',
    'הצגת שלבי השיעור, הדגשת הנקודות המרכזיות ובדיקת הבנה לאורך השיעור.',
    'קביעת שגרת מעקב, מועדי הגשה ברורים ותזכורות קבועות.',
    'הצבת מטרות קצרות טווח, התאמת רמת האתגר וחיזוק על מאמץ והתקדמות.',
    'תרגול עבודה עצמאית בשלבים והקניית דרכים מתאימות לבקשת עזרה.',
  ],
  measure: [
    'משפר/ת ביצועים במשימות ובמבדקים ומפגין/ה שליטה טובה יותר בתכנים שנלמדו.',
    'משתמש/ת באסטרטגיות שנלמדו ומבצע/ת משימות עם פחות תיווך.',
    'מבין/ה הוראות, מסביר/ה מושגים ומיישם/ת ידע באופן מדויק יותר.',
    'כותב/ת תשובות ברורות, מאורגנות ומלאות יותר.',
    'מבצע/ת חלק גדול יותר מהמשימה באופן עצמאי.',
    'מגיע/ה מוכן/ה לשיעור ברוב המקרים ומתחיל/ה עבודה ללא עיכוב משמעותי.',
    'מתחיל/ה משימות בזמן ומשלים/ה חלק גדול יותר מהן.',
    'עוסק/ת בלמידה בחלק גדול יותר מהשיעור ומצמצם/ת עיסוקים שאינם קשורים.',
    'שומר/ת על רצף עבודה לאורך זמן רב יותר וחוזר/ת למשימה לאחר תזכורת.',
    'יודע/ת להסביר מה נלמד ומה נדרש ממנו/ה בכל שלב.',
    'מבצע/ת ומגיש/ה אחוז גבוה יותר מהמשימות במועד.',
    'משתתף/ת יותר, מתחיל/ה משימות ונמנע/ת פחות ממשימות מאתגרות.',
    'מנסה להתמודד באופן עצמאי ופונה לעזרה באופן מותאם כאשר נדרש.',
  ],
};

export const LISTS: Record<ListSectionKey, ListDef> = {
  diagnoses: {
    add: 'הוספת אבחון', none: 'לא ידוע על אבחון קודם',
    title: (v) => [v.type && v.type !== 'אחר' ? `אבחון ${v.type}` : v.type_o || 'אבחון', v.date && fmtDate(v.date), v.by].filter(Boolean).join(' · '),
    fields: [
      { k: 'date', l: 'תאריך האבחון', type: 'date', req: true, half: true },
      { k: 'by', l: 'שם המאבחן/ת', req: true, half: true },
      { k: 'type', l: 'סוג האבחון', type: 'choice', opts: ['דידקטי', 'פסיכולוגי', 'פסיכודידקטי', 'קשב', 'אחר'], other: true, req: true, wide: true },
      { k: 'init', l: 'מי יזם את האבחון?', type: 'choice', opts: ['ההורים', 'הצוות החינוכי'], req: true, wide: true },
      { k: 'reason', l: 'הסיבה להפניה לאבחון', type: 'textarea', req: true },
      { k: 'summary', l: 'סיכום תחומי החוזק והקושי', type: 'textarea', req: true },
      { k: 'recs', l: 'המלצות', type: 'textarea', req: true },
    ],
  },

  interventions: {
    add: 'הוספת התערבות', dateKey: 'start',
    title: (v) => [v.kind === IN_CLASS ? 'התערבות בכיתה' : v.kind ? 'התערבות פרטנית / קבוצתית' : 'התערבות',
      parts(v.area).map((a) => (a === 'אחר' ? v.area_o : a)).filter(Boolean).join(', '),
      v.start && `מ-${fmtDate(v.start)}`].filter(Boolean).join(' · '),
    fields: [
      { k: 'itype', l: 'סוג התערבות', type: 'choice', opts: ['סל אישי', 'הכלה לימודית', 'הכלה רגשית-חברתית', 'שילוב', 'אל״ה'], req: true, wide: true },
      { k: 'kind', l: 'איפה ההתערבות?', type: 'choice', opts: [IN_CLASS, 'בשיעור, פרטני או קבוצתי'], req: true, wide: true },
      { k: 'giverC', l: 'מי נותן/ת את ההתערבות?', type: 'choice', opts: GIVERS_CLASS, other: true, req: true, wide: true, show: (f) => f.kind === IN_CLASS },
      { k: 'giver', l: 'מי נותן/ת את ההתערבות?', type: 'choice', opts: GIVERS, other: true, req: true, wide: true, show: (f) => filled(f.kind) && f.kind !== IN_CLASS },
      { g: 'התערבות מחוץ לבית הספר', hint: 'המידע מועבר על ידי ההורים או באישורם.', show: (f) => f.giver === 'גורם חוץ בית ספרי' },
      { k: 'start', l: 'תאריך התחלה', type: 'date', req: true, half: true },
      { k: 'freq', l: 'תדירות שבועית', type: 'choice', opts: ['שעה', 'שעתיים', '3 שעות', '4 שעות ומעלה'], req: true, wide: true, show: (f) => filled(f.kind) && f.kind !== IN_CLASS },
      // the area and everything under it wait for "איפה ההתערבות?", since both depend on it
      ...([
        { k: 'area', l: 'תחום ההתערבות', type: 'multi', opts: AREAS_CLASS, other: true, req: true, wide: true, hint: 'אפשר לסמן כמה', show: (f) => f.kind === IN_CLASS },
        { k: 'area', l: 'תחום ההתערבות', type: 'multi', opts: AREAS, other: true, req: true, wide: true, hint: 'אפשר לסמן כמה', show: (f) => f.kind !== IN_CLASS },
        { k: 'reason', l: 'סיבת ההתערבות', type: 'textarea', req: true, picks: inClass(PICKS.reason) },
        { k: 'goals', l: 'מטרות', type: 'textarea', req: true, picks: inClass(PICKS.goals) },
        { k: 'desc', l: 'תיאור ההתערבות עם התלמיד/ה', type: 'textarea', req: true, hint: 'מה עושים, באיזו מסגרת, עם אילו חומרים', picks: inClass(PICKS.desc) },
        { k: 'measure', l: 'מדדים להצלחה', type: 'textarea', req: true, hint: 'איך יודעים שההתערבות עובדת', picks: inClass(PICKS.measure) },
        { g: 'תוצאות ההתערבות והשפעתה · 31.12' },
        { k: 'r1', l: 'תוצאות ו/או השפעת ההתערבות', type: 'multi', opts: RESULTS, list: true, other: true, req: true, wide: true, hint: 'אפשר לסמן כמה' },
        { k: 'r1rec', l: 'המלצות', type: 'textarea' },
        // the end-of-year results open once the 31.12 ones are in, so the form stays short until then
        { g: 'תוצאות ההתערבות והשפעתה · 31.5', hint: 'למילוי בסוף השנה', show: (f) => filled(f.r1) },
        { k: 'r2', l: 'תוצאות ו/או השפעת ההתערבות', type: 'multi', opts: RESULTS, list: true, other: true, wide: true, hint: 'אפשר לסמן כמה', show: (f) => filled(f.r1) },
        { k: 'r2rec', l: 'המלצות', type: 'textarea', show: (f) => filled(f.r2) },
      ] as FieldDef[]).map(afterKind),
    ],
  },

  discussions: {
    add: 'הוספת דיון', dateKey: 'date',
    title: (v) => [v.date && fmtDate(v.date), v.type === 'אחר' ? v.type_o : v.type].filter(Boolean).join(' · ') || 'דיון',
    fields: [
      { k: 'date', l: 'תאריך', type: 'date', req: true, half: true },
      { k: 'type', l: 'סוג הדיון', type: 'choice', opts: ['ישיבה פדגוגית', 'יום הורים', 'שיחה עם התלמיד/ה', 'שיחה עם ההורים', 'שיחת צוות', 'אחר'], other: true, wide: true },
      { k: 'who', l: 'משתתפים', type: 'multi', opts: PARTICIPANTS, other: true, req: true, wide: true },
      { k: 'text', l: 'עיקרי הדיון, החלטות והמלצות', type: 'textarea', req: true },
    ],
  },

  files: {
    add: 'הוספת קובץ או עדות', dateKey: 'date',
    title: (v) => v.note || (v.file && stem(v.file)) || 'קובץ',
    need: [
      { l: 'גיליונות ציונים, כולל סוף כיתה ו׳' },
      { l: 'שני מבחנים עם הערות המורה' },
      { l: 'תצפית או פרוטוקול' },
      { l: 'סיכום שיחה עם התלמיד/ה או ההורים' },
    ],
    fields: [
      { k: 'file', l: 'הקובץ', type: 'file', req: true, wide: true, hint: 'בטלפון אפשר לסרוק את המבחן או הדף במצלמה' },
      { k: 'date', l: 'תאריך', type: 'date', req: true, half: true },
      { k: 'note', l: 'תיאור קצר', half: true, ph: 'למשל: מבחן בהיסטוריה' },
    ],
  },
};
