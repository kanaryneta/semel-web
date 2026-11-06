export type ScaleKey = 'extent' | 'freqRev' | 'freq';

export type DomainKey =
  | 'listen' | 'oral' | 'reading' | 'writing' | 'attention' | 'motivation'
  | 'emotional' | 'social' | 'behavior' | 'english' | 'math';

export type FormSectionKey = 'personal' | 'diagnoses' | 'tests';
export type SectionKey = DomainKey | FormSectionKey | 'hobbies' | 'opening' | 'strengths';
export type SectionKind = 'rating' | 'form' | 'hobbies' | 'opening' | 'strengths';

export type RoleKey = 'mechanech' | 'english' | 'matal' | 'yoetzet' | 'rakezet';
export type Status = 'done' | 'partial' | 'empty' | 'skipped';
export type View = 'home' | 'unit' | 'student' | 'bulk' | 'dashboard' | 'print' | 'staff' | 'meeting' | 'semel';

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
  page: string;
  kind: SectionKind;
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

export type FormValues = Record<string, string | undefined>;

export interface FieldDef {
  /** a group heading instead of a field */
  g?: string;
  k?: string;
  l?: string;
  type?: 'text' | 'choice' | 'textarea' | 'number' | 'date';
  opts?: string[];
  req?: boolean;
  wide?: boolean;
  /** read-only value that comes from Mashov */
  src?: (s: Student) => string;
  show?: (f: FormValues) => boolean;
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
  form: {
    personal: FormValues;
    hobbies: { text?: string; tags?: string[] };
    diagnoses: FormValues;
    tests: FormValues;
  };
  convos: { student: Convo[]; parents: Convo[] };
  opening: Partial<Record<DomainKey, boolean>>;
  force: Partial<Record<DomainKey, boolean>>;
  /** exclude: domains the teacher took out of the draft */
  strengths: { s: string; w: string; ok: boolean; exclude?: DomainKey[] };
  alerts: { d: DomainKey; date: string; by: RoleKey }[];
}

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
}

/** A student on the Semel list: only these students get a file. */
export interface SemelEntry {
  sid: number;
  /** who added the student (a person's name) */
  by: string;
  date: string;
  /** a homeroom teacher asked to take the student off; waits for the coordinator */
  drop?: { by: string; date: string };
}
