/**
 * The structure of תיק סמ"ל (תשפ"ו edition): sections, statements, scales and pages.
 * When the Ministry updates the file, this is the file to change.
 */
import type { Domain, DomainKey, Scale, ScaleKey, Section, SectionKey, Status } from '../types';

export const SCALES: Record<ScaleKey, Scale> = {
  extent: {
    note: 'באיזו מידה ההיגד מאפיין את התלמיד/ה',
    opts: [[1, 'כלל לא'], [2, 'במידה מועטה'], [3, 'במידה מסוימת'], [4, 'במידה רבה'], [5, 'במידה רבה מאוד']],
  },
  freqRev: {
    note: 'באיזו תדירות. בתיק המקורי הסולם כאן הפוך (1 = תמיד). פשוט בוחרים במילה, והמערכת שומרת את המספר הנכון',
    opts: [[1, 'תמיד'], [2, 'לעיתים קרובות'], [3, 'מידי פעם'], [4, 'לעיתים רחוקות'], [5, 'אף פעם']],
  },
  freq: {
    note: 'באיזו תדירות',
    opts: [[1, 'אף פעם'], [2, 'לעיתים רחוקות'], [3, 'מידי פעם'], [4, 'לעיתים קרובות'], [5, 'תמיד']],
  },
};

export const word = (scale: ScaleKey, v: number | undefined) =>
  SCALES[scale].opts.find((o) => o[0] === v)?.[1] ?? '';

export const DOMAINS: Record<DomainKey, Domain> = {
  listen: {
    title: 'הבנת הנשמע', page: '10', scale: 'extent', screen: 'התלמיד/ה מבין/ה את הנשמע', multi: true,
    who: 'שני מורים: מחנך/ת, מורה ללשון או מורה למקצוע רב מלל',
    items: [
      { t: 'משתתף מיוזמתו בדיונים כיתתיים ומשיב לשאלות המורה' },
      { t: 'מבין הוראות הניתנות בעל פה בכיתה', h: 'הוראות לביצוע מטלה לימודית, להתארגנות יום-יומית וכו׳' },
    ],
  },
  oral: {
    title: 'הבעה בעל פה', page: '10', scale: 'extent', screen: 'התלמיד/ה שולט/ת בהבעה בעל פה', multi: true,
    who: 'שני מורים: מחנך/ת, מורה ללשון או מורה למקצוע רב מלל',
    items: [{ t: 'מנסח את רעיונותיו בעל פה בצורה בהירה ותקינה' }],
  },
  reading: {
    title: 'קריאה והבנת הנקרא', page: '11', scale: 'extent', screen: 'התלמיד/ה שולט/ת במיומנות קריאה והבנת הנקרא', multi: true,
    who: 'שני מורים: מת״לית, מורת שילוב, מורה ללשון או מורה למקצוע רב מלל',
    items: [
      { t: 'קורא קריאה קולית מדויקת תוך שימת לב גם לסימני הפיסוק' },
      { t: 'קורא בקצב המתאים לגילו' },
      { t: 'מבין הוראות כתובות' },
      { t: 'כאשר קורא בעצמו, מבין טקסטים מתחומי תוכן שונים', h: 'ספרות, מדעים, היסטוריה וכו׳' },
      { t: 'כאשר מקריאים לו, מבין טקסטים מתחומי תוכן שונים', h: 'ספרות, מדעים, היסטוריה וכו׳' },
      { t: 'משיב על שאלות הדורשות איתור מידע בטקסט' },
      { t: 'משיב על שאלות הדורשות פרשנות והיסק של הטקסט' },
      { t: 'מבין משמעות מילים וביטויים לא מוכרים בטקסט', h: 'לפי ההקשר או לפי מבנה המילה' },
    ],
  },
  writing: {
    title: 'כתיבה והבעה בכתב', page: '12', scale: 'extent', screen: 'התלמיד/ה שולט/ת במיומנות כתיבה והבעה בכתב', multi: true,
    who: 'שני מורים: מת״לית, מורת שילוב, מורה ללשון או מורה למקצוע רב מלל',
    help: 'במטלות הבעה בכתב התייחסו גם לארגון וקישור, עושר לשוני, פיתוח רעיונות, משלב ופיסוק.',
    items: [
      { t: 'מספיק להעתיק מהלוח את הנדרש בשיעור' },
      { t: 'כותב בכתב יד קריא', h: 'ארגון הדף, גודל ועיצוב אותיות, רווחים' },
      { t: 'כותב בכתיב נכון (ללא שגיאות כתיב)' },
      { t: 'משיב על שאלות בכתב בצורה מובנת, מנומקת ורהוטה' },
      { t: 'מביע נכונות להתמודד עם מטלות כתיבה', h: 'מטלת כתיבה: כתיבה בהיקף של כ-50 מילים ומעלה' },
      { t: 'במטלות כתיבה מנסח רעיונות בבהירות ובאופן תקין', h: 'מטלת כתיבה: כתיבה בהיקף של כ-50 מילים ומעלה' },
    ],
  },
  attention: {
    title: 'תפקודי קשב', page: '13', scale: 'freqRev', screen: 'התלמיד/ה קשוב/ה ומרוכז/ת', multi: true,
    who: 'מחנך/ת, מת״לית, מורת שילוב או מורה מקצועי. רצוי כמה בעלי תפקיד.',
    items: [
      { t: 'דעתו מוסחת בידי גורמים חיצוניים', h: 'רעשים, חפצים, תנועה בכיתה וכו׳' },
      { t: 'מתקשה ללמוד ולבצע משימות ברציפות והתמדה' },
      { t: 'חולמני ומתקשה לשמור על קשב מתמשך' },
      { t: 'מחמיץ פרטים מהותיים הנאמרים במהלך שיעור' },
      { t: 'אינו מבקר את תוצריו הלימודיים' },
      { t: 'מתפרץ לדברי אחרים ואינו יודע לחכות לתורו' },
      { t: 'מאופיין בתנועתיות יתר' },
      { t: 'אינו מתכנן מראש סדר פעולות במטלות לימוד שונות' },
    ],
  },
  motivation: {
    title: 'מוטיבציה והרגלי למידה', page: '14', scale: 'extent', screen: 'התלמיד/ה מאופיין/ת במוטיבציה והרגלי למידה', multi: true,
    who: 'מחנך/ת, מת״לית, מורת שילוב או מורה מקצועי. רצוי כמה בעלי תפקיד.',
    items: [
      { t: 'ביקורו בבית הספר סדיר ועקבי', m: 'attendance' },
      { t: 'נוכחותו בשיעורים רציפה', m: 'lessons' },
      { t: 'מגיע מאורגן ומסודר עם הציוד הנדרש' },
      { t: 'מגלה מוטיבציה ללמידה' },
      { t: 'מבצע ומגיש מטלות לימודיות בזמן', m: 'homework' },
      { t: 'מבצע משימות של למידה באופן עצמאי בכיתה' },
    ],
  },
  emotional: {
    title: 'היבטים רגשיים', page: '15', scale: 'freqRev', screen: 'מצבו הרגשי של התלמיד/ה טוב', multi: true,
    who: 'מחנך/ת בשיתוף יועץ/ת או פסיכולוג/ית',
    items: [
      { t: 'מראה שינויים פתאומיים וקיצוניים במצב הרוח', h: 'שמחה-עצב, רוגע-עצבנות, אדישות-כעס' },
      { t: 'מתקשה להסתגל לשינויים ומעברים בשגרה הבית ספרית', h: 'בין מטלות, בין פעילויות' },
      { t: 'מגיב יתר על המידה לגירויים שונים', h: 'רעש, מגע, תאורה, אמירות, מבטים, הערות וכו׳' },
      { t: 'מתקשה לחזור לתפקוד לאחר שנתקל בקושי' },
      { t: 'מגיב בכעס קיצוני ופתאומי במצבים יום-יומיים', h: 'עוצמת התגובה אינה תואמת לאירוע' },
      { t: 'מסתגר בתוך עצמו' },
      { t: 'מביע פחדים וחרדות המשפיעים על תפקודו' },
      { t: 'מתבטא באמירות המבטאות ערך עצמי נמוך' },
      { t: 'מביע מחשבות או אמירות אובדניות', alert: true },
      { t: 'נראה בודד ומסוגר' },
      { t: 'נראה עייף, מדווח על עייפות או מתעייף בקלות' },
    ],
  },
  social: {
    title: 'היבטים חברתיים', page: '16', scale: 'freq', screen: 'כישוריו החברתיים של התלמיד/ה טובים', multi: true,
    who: 'מחנך/ת בשיתוף יועץ/ת או פסיכולוג/ית',
    items: [
      { t: 'מקיים קשרים חברתיים קבועים עם חבר אחד או יותר' },
      { t: 'פועל בדרכים מקובלות כדי להשתלב במצבים חברתיים' },
      { t: 'משתתף באופן פעיל בפעילויות חברתיות בבית הספר' },
      { t: 'משתף פעולה עם תלמידים שונים בעבודות קבוצתיות' },
      { t: 'מבין מצבים חברתיים' },
    ],
  },
  behavior: {
    title: 'היבטים התנהגותיים', page: '17', scale: 'freq', screen: 'התנהגותו של התלמיד/ה טובה', multi: true,
    who: 'מחנך/ת בשיתוף יועץ/ת או פסיכולוג/ית ומורה מקצועי',
    items: [
      { t: 'שומר על כללי ההתנהגות המקובלים' },
      { t: 'נשמע להוראות המורה והצוות החינוכי' },
      { t: 'הופעתו הולמת את כללי בית הספר' },
    ],
  },
  english: {
    title: 'אנגלית', page: '18', scale: 'extent', screen: 'התלמיד/ה שולט/ת באנגלית בהתאם למצופה בגילו', multi: false,
    who: 'המורה לאנגלית',
    items: [
      { t: 'מבין אוצר מילים בסיסי' },
      { t: 'משתמש באוצר מילים בסיסי' },
      { t: 'קורא באופן עצמאי ומבין את הטקסט' },
      { t: 'הקריאה באנגלית שוטפת' },
      { t: 'הקריאה באנגלית מדויקת' },
      { t: 'מבין הוראות כתובות באנגלית' },
      { t: 'משיב בעל פה לשאלה באנגלית בהתאם לתוכן הנשאל' },
      { t: 'משיב בכתב לשאלה באנגלית בהתאם לתוכן הנשאל' },
      { t: 'שיבושי האיות מתאימים ללומד שפה זרה', h: 'לדוגמה: realy במקום really, dres במקום dress' },
      { t: 'כותב משפטים באנגלית בתחביר ודקדוק בסיסיים' },
      { t: 'מתפקד בצורה משביעת רצון בשיעורי אנגלית' },
    ],
  },
  math: {
    title: 'מתמטיקה', page: '19', scale: 'extent', screen: 'התלמיד/ה שולט/ת במתמטיקה בהתאם לגילו', multi: false,
    who: 'המורה למתמטיקה',
    items: [
      { t: 'מגלה עניין ומשתף פעולה בשיעורי המתמטיקה' },
      { t: 'שולט בארבע הפעולות במספרים שלמים' },
      { t: 'מראה ידע במושגים הקשורים לצורות וגופים גאומטריים' },
      { t: 'אומד בצורה נכונה את התשובה שאמורה להתקבל', h: 'למשל: לא יקבל תשובה של שבר כשמדובר במספר אנשים' },
      { t: 'פותר שאלות מילוליות מתמטיות בהתאם לרמת הכיתה' },
      { t: 'פותר תרגילים שבהם נדרש שימוש בסדר פעולות החשבון' },
      { t: 'מתרגם בין ייצוג מילולי, מספרי, אלגברי וגרפי', h: 'למשל: כותב תרגיל או משוואה מתאימים לפתרון שאלה' },
      { t: 'מיישם ללא קושי נוסחאות מתמטיות פשוטות', h: 'למשל: נוסחה לחישוב שטח והיקף של מלבן' },
      { t: 'מצליח לפתור משוואות פשוטות', h: 'למילוי מאמצע כיתה ז׳' },
    ],
  },
};

export const DOMAIN_ORDER: DomainKey[] = [
  'listen', 'oral', 'reading', 'writing', 'attention', 'motivation', 'emotional', 'social', 'behavior', 'english', 'math',
];

export const isDomain = (s: SectionKey): s is DomainKey => s in DOMAINS;

/**
 * Every page of the file, in its order. Pages after page 20 have no fixed page number in the Ministry's file.
 * grades: the page exists only in these grades. later: filled later in the year, not counted now.
 */
export const SECTIONS: Record<SectionKey, Section> = {
  personal: { title: 'פרטים אישיים ומשפחה', page: '3–4', order: 3, kind: 'form', private: true },
  hobbies: { title: 'כישורים, תחביבים ושיחות', page: '5', order: 5, kind: 'hobbies', private: true },
  development: { title: 'רקע התפתחותי ורפואי', page: '5–6', order: 5.5, kind: 'form', private: true },
  diagnoses: { title: 'אבחונים קודמים', page: '6', order: 6, kind: 'list', private: true },
  tests: { title: 'מבדקי עמי״ת ומיפויים', page: '7', order: 7, kind: 'form' },
  makav: { title: 'מבדקי מעק״ב', page: '8', order: 8, kind: 'form' },
  opening: { title: 'דף פתיחה: פרופיל תלמיד', page: '9', order: 9, kind: 'opening' },
  ...(Object.fromEntries(
    DOMAIN_ORDER.map((d, i) => [d, { title: DOMAINS[d].title, page: DOMAINS[d].page, order: parseInt(DOMAINS[d].page) + i / 100, kind: 'rating' }]),
  ) as Record<DomainKey, Section>),
  strengths: { title: 'חוזקות ותחומים לחיזוק', page: '20', order: 20, kind: 'strengths' },
  interventions: { title: 'תיעוד התערבויות', page: '', order: 21, kind: 'list' },
  discussions: { title: 'דיונים נוספים', page: '', order: 22, kind: 'list', optional: true, private: true },
  files: { title: 'קבצים ועדויות', page: '', order: 23, kind: 'list' },
  teamEnd: { title: 'ישיבת צוות: סיכום השנה', page: '', order: 24, kind: 'form', grades: ['ז׳', 'ח׳'], later: 'בסוף השנה (31.5)' },
  midH: { title: 'ישיבת אמצע ח׳ וצב״מ', page: '', order: 25, kind: 'form', grades: ['ח׳'], later: 'אחרי תעודות המחצית' },
  tzabamT: { title: 'החלטות צב״מ, רבעון א׳ בט׳', page: '', order: 26, kind: 'form', grades: ['ט׳'] },
};

/** Page 5: a short shared list. Each teacher adds their own options on top. */
export const BASE_TAGS = ['כדורסל', 'כדורגל', 'כדורעף', 'ריקוד', 'שירה', 'תנועת נוער'];

export const PERIOD = { date: '31.12', deadline: new Date(2026, 11, 31) };

const GRADES = ['ז׳', 'ח׳', 'ט׳'];
/**
 * The rating periods for a class or grade ("ח׳2" or "ח׳"): this one, and last year's end-of-year one.
 * ז׳ is the first year in the school, so it has no previous period.
 */
export function periodOf(cls: string) {
  const grade = cls.replace(/\d+$/, '');
  const k = GRADES.indexOf(grade);
  return { grade, cur: `${grade} · ${PERIOD.date}`, prev: k > 0 ? `${GRADES[k - 1]} · 31.5` : null };
}

export const STATUS_LABEL: Record<Status, string> = { done: 'הושלם', partial: 'בתהליך', empty: 'טרם התחיל', skipped: 'לא נדרש' };
export const DOT: Record<Status, string> = { done: '✓', partial: '', empty: '', skipped: '—' };

/** The page exists for this class's grade (e.g. the mid-ח meeting only in ח׳). */
export const appliesTo = (sec: SectionKey, cls: string) => {
  const g = SECTIONS[sec].grades;
  return !g || g.includes(periodOf(cls).grade);
};
/** Counted in this period's progress: required, and due now. */
export const countsNow = (sec: SectionKey) => !SECTIONS[sec].later && !SECTIONS[sec].optional;

/**
 * Parts of the page list, in the student's page and in the full file's export. Each part folds into one line;
 * parts with one or two pages for this teacher stay flat.
 */
export const PARTS: { key: string; title: string; has: (x: SectionKey) => boolean }[] = [
  { key: 'details', title: 'פרטים, רקע ומבדקים', has: (x) => ['personal', 'hobbies', 'development', 'diagnoses', 'tests', 'makav'].includes(x) },
  { key: 'domains', title: 'דירוג התחומים', has: isDomain },
  { key: 'summary', title: 'סיכום ותיעוד', has: (x) => ['strengths', 'interventions', 'files'].includes(x) },
];
export const LATER = { key: 'later', title: 'בהמשך השנה ולא חובה' };
