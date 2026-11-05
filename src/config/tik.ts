/**
 * The structure of תיק סמ"ל (תשפ"ו edition): sections, statements, scales and pages.
 * When the Ministry updates the file, this is the file to change.
 */
import type { Domain, DomainKey, FieldDef, FormSectionKey, Scale, ScaleKey, Section, SectionKey, Status } from '../types';
import { filled } from '../lib/util';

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

export const SECTIONS: Record<SectionKey, Section> = {
  personal: { title: 'פרטים אישיים ומשפחה', page: '3–4', kind: 'form' },
  hobbies: { title: 'כישורים, תחביבים ושיחות', page: '5', kind: 'hobbies' },
  diagnoses: { title: 'אבחונים קודמים', page: '6', kind: 'form' },
  tests: { title: 'מבדקים ומיפויים', page: '7', kind: 'form' },
  opening: { title: 'דף פתיחה: פרופיל תלמיד', page: '9', kind: 'opening' },
  strengths: { title: 'חוזקות ותחומים לחיזוק', page: '20', kind: 'strengths' },
  ...(Object.fromEntries(
    DOMAIN_ORDER.map((d) => [d, { title: DOMAINS[d].title, page: DOMAINS[d].page, kind: 'rating' }]),
  ) as Record<DomainKey, Section>),
};

const hasDiag = (f: Record<string, string | undefined>) => f.has === 'יש אבחון קודם';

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
    { k: 'languages', l: 'השפות המדוברות בבית (עם הילד/ה)', req: true },
    { k: 'sector', l: 'מגזר', type: 'choice', opts: ['יהודי', 'ערבי', 'דרוזי', 'אחר'], req: true },
    { g: 'הורה / אפוטרופוס 1' },
    { k: 'p1n', l: 'שם', src: (s) => s.p1.name },
    { k: 'p1i', l: 'תעודת זהות', src: (s) => s.p1.id },
    { k: 'p1p', l: 'טלפון נייד', src: (s) => s.p1.phone },
    { k: 'p1m', l: 'דוא״ל', src: (s) => s.p1.mail },
    { k: 'p1edu', l: 'השכלה', req: true },
    { k: 'p1work', l: 'תעסוקה', type: 'choice', opts: ['עובד/ת', 'לא עובד/ת'], req: true },
    { g: 'הורה / אפוטרופוס 2' },
    { k: 'p2n', l: 'שם', src: (s) => s.p2.name },
    { k: 'p2i', l: 'תעודת זהות', src: (s) => s.p2.id },
    { k: 'p2p', l: 'טלפון נייד', src: (s) => s.p2.phone },
    { k: 'p2m', l: 'דוא״ל', src: (s) => s.p2.mail },
    { k: 'p2edu', l: 'השכלה', req: true },
    { k: 'p2work', l: 'תעסוקה', type: 'choice', opts: ['עובד/ת', 'לא עובד/ת'], req: true },
    { g: 'מצב משפחתי' },
    { k: 'marital', l: 'מצב משפחתי של ההורים', type: 'choice', opts: ['נשואים', 'גרושים', 'פרודים', 'אחר'], req: true, wide: true },
    {
      k: 'livesWith', l: 'ההורים לא גרים יחד: אצל מי מתגורר/ת התלמיד/ה?', req: true, wide: true,
      show: (f) => filled(f.marital) && f.marital !== 'נשואים',
    },
    { k: 'health', l: 'מצב בריאותי של ההורים (מחלה, נכות). לא חובה.', type: 'textarea', wide: true },
  ],
  diagnoses: [
    { k: 'has', l: 'האם ידוע על אבחון קודם?', type: 'choice', opts: ['לא ידוע על אבחון', 'יש אבחון קודם'], req: true, wide: true },
    { k: 'date', l: 'תאריך האבחון', type: 'date', req: true, show: hasDiag },
    { k: 'by', l: 'שם המאבחן/ת', req: true, show: hasDiag },
    { k: 'type', l: 'סוג האבחון', type: 'choice', opts: ['דידקטי', 'פסיכולוגי', 'פסיכודידקטי', 'קשב', 'אחר'], req: true, wide: true, show: hasDiag },
    { k: 'init', l: 'יוזמי האבחון', type: 'choice', opts: ['ההורים', 'הצוות החינוכי'], req: true, wide: true, show: hasDiag },
    { k: 'reason', l: 'הסיבה להפניה לאבחון', type: 'textarea', req: true, wide: true, show: hasDiag },
    { k: 'summary', l: 'סיכום תחומי חוזק וקושי', type: 'textarea', req: true, wide: true, show: hasDiag },
    { k: 'recs', l: 'המלצות', type: 'textarea', req: true, wide: true, show: hasDiag },
  ],
  tests: [
    { g: 'מבדק עמי״ת, כיתה ז׳' },
    { k: 'a7r', l: 'הבנת הנקרא: ציון מספרי', type: 'number', req: true },
    { k: 'a7w', l: 'הבעה בכתב: ציון מספרי', type: 'number', req: true },
    { k: 'a7rl', l: 'הבנת הנקרא: רמת ביצוע', type: 'choice', opts: ['מתקדמת', 'תקינה', 'בסיסית', 'נמוכה מבסיסית'], req: true, wide: true },
    { k: 'a7wl', l: 'הבעה בכתב: רמת ביצוע', type: 'choice', opts: ['טובה מאוד', 'טובה', 'בסיסית', 'נמוכה', 'נמוכה מאוד'], req: true, wide: true },
    { g: 'מבדקי מיפוי בתחומי הדעת' },
    { k: 'mm', l: 'מיפוי במתמטיקה: ציון', type: 'number' },
    { k: 'me', l: 'מיפוי באנגלית: ציון', type: 'number' },
    { k: 'mmn', l: 'מתמטיקה: קשיים וכוחות', type: 'textarea' },
    { k: 'men', l: 'אנגלית: קשיים וכוחות', type: 'textarea' },
  ],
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
export const DOT: Record<Status, string> = { done: '✓', partial: '…', empty: '', skipped: '—' };
