export type ScaleKey = 'extent' | 'freqRev' | 'freq';

export type DomainKey =
  | 'listen' | 'oral' | 'reading' | 'writing' | 'attention' | 'motivation'
  | 'emotional' | 'social' | 'behavior' | 'english' | 'math';

/** Pages that are one form per student. */
export type FormSectionKey = 'personal' | 'development' | 'tests' | 'makav' | 'teamEnd' | 'midH' | 'tzabamT';
/** Pages that are a log: as many entries as needed (diagnoses, interventions, discussions, files). */
export type ListSectionKey = 'diagnoses' | 'interventions' | 'discussions' | 'files';
export type SectionKey = DomainKey | FormSectionKey | ListSectionKey | 'hobbies' | 'opening' | 'strengths';
export type SectionKind = 'rating' | 'form' | 'list' | 'hobbies' | 'opening' | 'strengths';

/**
 * A staff member's role. The grade-wide roles (רכזת הכלה, רכזת שכבה, יועצת, מת״לית) cover every class;
 * the others get their classes and groups from the assignments (שיבוץ מורים).
 */
export type RoleKey =
  | 'mechanech' | 'english' | 'matal' | 'yoetzet' | 'rakezet'
  /** רכזת הכלה: sees and edits every file, manages the list, assigns teachers and adds new ones */
  | 'hachala'
  /** מורת שילוב */
  | 'shiluv'
  /** פסיכולוגית */
  | 'psych'
  /** מורת סל אישי */
  | 'sal'
  /** a subject teacher with no other role (מורה מקצועי/ת) */
  | 'morah';
export type Status = 'done' | 'partial' | 'empty' | 'skipped';
export type View = 'home' | 'unit' | 'student' | 'bulk' | 'dashboard' | 'print' | 'staff' | 'meeting' | 'semel' | 'archive' | 'classview';

export interface Scale {
  note: string;
  opts: [number, string][];
}

export interface Item {
  t: string;
  /** short explanation shown under the statement */
  h?: string;
  /** a Mashov figure to show next to the statement */
  m?: 'attendance' | 'lessons' | 'homework';
  /** a rating here notifies the counsellor */
  alert?: boolean;
}

export interface Domain {
  title: string;
  page: string;
  scale: ScaleKey;
  /** the yes/no question on the opening page (page 9) */
  screen: string;
  /** the file asks for more than one staff member here */
  multi: boolean;
  who: string;
  help?: string;
  items: Item[];
}

export interface Section {
  title: string;
  /** the page in the Ministry's file; empty where the page number isn't fixed */
  page: string;
  /** place in the file, for sorting */
  order: number;
  kind: SectionKind;
  /** the grades the page exists for (default: every grade) */
  grades?: string[];
  /** filled later in the year (e.g. "בסוף השנה"): listed apart, not counted in this period's progress */
  later?: string;
  /** not required: not counted in progress */
  optional?: boolean;
  /** in the full file, only the homeroom teacher and the counsellor see it */
  private?: boolean;
}

export interface Parent {
  name: string;
  id: string;
  phone: string;
  mail: string;
}

export interface Student {
  i: number;
  first: string;
  last: string;
  cls: string;
  level: number;
  eng: 'a' | 'b';
  id: string;
  birth: string;
  country: string;
  aliya: string;
  city: string;
  street: string;
  p1: Parent;
  p2: Parent;
  att: { pct: number; days: number; lates: number; hw: number };
}

/**
 * A student's details as they came from Mashov (the Excel files the inclusion coordinator uploads),
 * kept in the school's data under "pupils", by student number. They replace the demo's invented details;
 * a student number past the demo's list is a student who came only from Mashov.
 * Only what the files gave is kept: a detail that was never uploaded stays as it was.
 */
export interface Pupil {
  id: string;
  first: string;
  last: string;
  /** the class in the school year `year` (each 1.7 moves it up a grade, like everyone's) */
  cls?: string;
  year?: number;
  birth?: string;
  country?: string;
  aliya?: string;
  city?: string;
  street?: string;
  p1?: Partial<Parent>;
  p2?: Partial<Parent>;
  att?: Partial<Student['att']>;
  /** the last upload that changed it (ISO date) */
  at: string;
}

export type FormValues = Record<string, string | undefined>;

export type FieldType =
  | 'text' | 'textarea' | 'number' | 'date'
  /** one of opts (tap again to clear) */
  | 'choice'
  /** any of opts, stored as "a|b" */
  | 'multi'
  /** a single tick, stored as "1" */
  | 'check'
  /** כן / לא, with a detail text (key + "_d") */
  | 'yn'
  /** a 1–5 scale given in `rate`, with a suggestion from the file */
  | 'rate'
  /** "signed by <name>, <role>, <date>" */
  | 'sign'
  /** a document or photo: the name in key, the saved file's id in key + "_id", its size in key + "_sz" */
  | 'file'
  /** a button that fills several fields at once (`apply`) */
  | 'preset';

export interface FieldDef {
  /** a group heading instead of a field */
  g?: string;
  k?: string;
  l?: string;
  type?: FieldType;
  opts?: string[] | ((s: Student) => string[]);
  /** for 'rate': [stored value, label] */
  rate?: [string, string][];
  /** choosing "אחר" opens a text field (key + "_o") */
  other?: boolean;
  /** for 'yn': the detail is needed only after this answer (default: after either) */
  detailWhen?: string;
  /** long options: a vertical checklist instead of buttons */
  list?: boolean;
  req?: boolean;
  wide?: boolean;
  /** stays half width on a phone too (dates, scores) */
  half?: boolean;
  /** a short help line under the label */
  hint?: string;
  /** a red "- שדה חובה" next to the label */
  reqNote?: boolean;
  ph?: string;
  /** read-only value that comes from Mashov */
  src?: (s: Student) => string;
  show?: (f: FormValues, s: Student) => boolean;
  /** 'rate': a value worked out from what the teachers already rated in the file */
  suggest?: (r: StudentRecord) => { v: string; why: string } | undefined;
  /** 'textarea': fill it from another part of the file */
  prefill?: { label: string; from: (r: StudentRecord) => string };
  /** 'textarea': a "הצעת המערכת" list; each line ticked is added to the text (none when it returns undefined) */
  picks?: (f: FormValues) => string[] | undefined;
  /** 'preset': the values it sets */
  apply?: FormValues | ((r: StudentRecord) => FormValues);
}

/** One entry in a log page (an intervention, a discussion, a file). */
export interface Entry {
  id: string;
  /** who added it */
  by: string;
  date: string;
  v: FormValues;
}

export interface ListDef {
  fields: FieldDef[];
  /** the add button, e.g. "הוספת התערבות" */
  add: string;
  /** the entry's one-line title in the list */
  title: (v: FormValues) => string;
  /** a tick that says there is nothing to log (e.g. no known diagnosis) */
  none?: string;
  /** a new entry starts with today's date in this key */
  dateKey?: string;
  /** what the file asks to have among the entries (e.g. two tests with the teacher's comments) */
  /** without `ok` it is only a reminder, with no tick */
  need?: { l: string; ok?: (vs: FormValues[]) => boolean }[];
}

export interface ByEntry {
  role: RoleKey;
  date: string;
  /** set when the filler is a homeroom teacher other than the demo one */
  name?: string;
  /** the hat the filler wore, when not their role's usual one (e.g. "מורה למתמטיקה") */
  as?: string;
}

export interface Convo {
  date: string;
  text: string;
}

export type Ratings = Partial<Record<DomainKey, Record<number, number>>>;

export interface StudentRecord {
  cur: Ratings;
  prev: Ratings;
  notes: Partial<Record<DomainKey, Record<number, string>>>;
  by: Partial<Record<DomainKey, ByEntry[]>>;
  form: Record<FormSectionKey, FormValues> & { hobbies: { text?: string; tags?: string[] } };
  lists: Record<ListSectionKey, Entry[]>;
  /** log pages marked "nothing to log" */
  none: Partial<Record<ListSectionKey, boolean>>;
  convos: { student: Convo[]; parents: Convo[] };
  opening: Partial<Record<DomainKey, boolean>>;
  force: Partial<Record<DomainKey, boolean>>;
  /** exclude: domains the teacher took out of the draft */
  strengths: { s: string; w: string; ok: boolean; exclude?: DomainKey[] };
  alerts: { d: DomainKey; date: string; by: RoleKey }[];
}

/** A person on the staff, who can sign in. The role says what they do; the assignments say where. */
export interface User {
  /** תעודת זהות, 9 digits: also the sign-in */
  tz: string;
  name: string;
  first: string;
  /** the main role (the first in ROLE_ORDER among hers): what she sees first, how her entries are signed */
  role: RoleKey;
  /** her other roles, when she has more than one (e.g. a grade coordinator who also teaches English); use rolesOf / hasRole */
  also?: RoleKey[];
  /** mobile number, digits only (only the last 4 for people added before full numbers were kept); the server sends it only to the coordinators who follow her */
  phone: string;
  /** email; only the inclusion coordinator (and she herself) gets it from the server */
  mail?: string;
  /** addressed as a man (the titles use "מחנך", "מורה שילוב") */
  male?: boolean;
  /** shown in the demo's quick sign-in */
  demo?: boolean;
  /** who added this person to the system, and when (people added by the inclusion coordinator) */
  addedBy?: string;
  addedOn?: string;
  /** the grades she covers in a per-grade role (the grade coordinator, the counsellor), e.g. { yoetzet: ['ח׳'] } */
  grades?: Partial<Record<RoleKey, string[]>>;
}

/**
 * "שכחתי את הסיסמה" on the sign-in page: a teacher asks the inclusion coordinator for a temporary password.
 * Shown in the coordinators' bell until one of them resets that teacher's password (or 7 days pass).
 */
export interface ResetAsk {
  tz: string;
  /** when (ISO date and time) */
  at: string;
}

/** A role, and the person the demo seeds in it. */
export interface Role {
  name: string;
  first: string;
  title: string;
  short: string;
  id: string;
  phone: string;
  sections: SectionKey[];
  dashboard?: boolean;
}

export interface Unit {
  key: string;
  label: string;
  sub: string;
  ids: number[];
  /** the class, for a class (not a mixed group) */
  cls?: string;
  /** the grade (שכבה) the class or group belongs to, e.g. "ח׳" */
  grade: string;
  /** an ability group that mixes classes */
  group: boolean;
  /** the teacher's sections for this class, when they differ from the role's (e.g. a homeroom teacher who also teaches a subject here) */
  sections?: SectionKey[];
  /** a subject the homeroom teacher also teaches in their own class (e.g. "מתמטיקה") */
  also?: string;
  /** what the teacher is in this class, when it isn't their role (e.g. "מורה למתמטיקה") */
  as?: string;
  /** only the students whose intervention log has this type (the personal-basket teacher: "סל אישי") */
  only?: string;
}

/** A student on the Semel list: only these students get a file. */
export interface SemelEntry {
  sid: number;
  /** who added the student (a person's name) */
  by: string;
  date: string;
}

/** A student taken off the list. The file is kept, and can be restored for a year. */
export interface RemovedEntry extends SemelEntry {
  /** who took the student off (a person's name) */
  removedBy: string;
  /** ISO date */
  removedOn: string;
}
