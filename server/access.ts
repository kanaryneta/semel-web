/**
 * Who may see and change what, checked on the server for every request.
 *
 * The rules are the app's own (the Store class in src/store.ts): the server builds a Store with the school's data,
 * signed in as the person asking, and asks it the same questions the screens ask. So the server and the screens
 * can't disagree. On top of that:
 * - Reading: each person gets only the files of students she works with, and in them only the pages she may see.
 *   A file she may not see arrives empty.
 * - Changing: a change to a page she doesn't fill, a student who isn't hers, the staff or the school year is refused.
 */
import { Store, type Persisted, type StaffMsg } from '../src/store';
import { ALL_CLASSES, BASE_SCHOOL, ROLES, STUDENTS, applySchool, type Pupils, type School } from '../src/config/demoSchool';
import { DOMAIN_ORDER, SECTIONS } from '../src/config/tik';
import type { ArchivedFile } from '../src/config/archive';
import { emptyRec } from '../src/lib/logic';
import { staffNames } from '../src/lib/staff';
import type { Op } from '../src/lib/sync';
import type { DomainKey, RemovedEntry, SectionKey, SemelEntry, StudentRecord, User } from '../src/types';

/** A change this person may not make. */
export class Denied extends Error {}

type SchoolData = Record<string, unknown>;
type Alert = StudentRecord['alerts'][number];

const DOMAIN_PARTS = ['cur', 'prev', 'notes', 'by', 'force'] as const;
const isDomainKey = (x: unknown): x is DomainKey => typeof x === 'string' && (DOMAIN_ORDER as string[]).includes(x);
const isSection = (x: unknown): x is SectionKey => typeof x === 'string' && x in SECTIONS;
const ALL_SECTIONS = Object.keys(SECTIONS) as SectionKey[];
const J = (x: unknown) => JSON.stringify(x ?? null);

/** The page (section) a field of a student's file belongs to, or null for a field that spans pages. */
export function sectionOf(p: string[]): SectionKey | null {
  const [top, key] = p;
  if ((DOMAIN_PARTS as readonly string[]).includes(top)) return isDomainKey(key) ? key : null;
  if (top === 'opening') return 'opening';
  if (top === 'convos') return 'hobbies';
  if (top === 'strengths') return 'strengths';
  if (top === 'form' || top === 'lists' || top === 'none') return isSection(key) ? key : null;
  return null;
}

/** The rules for one person, with the school's data as it is now. */
export function accessFor(school: SchoolData, recs: StudentRecord[], tz: string): Access {
  // every student's class in the current school year, before any rule reads it
  applySchool((school.school as School | undefined) ?? BASE_SCHOOL, (school.pupils as Pupils | undefined) ?? {});
  const data = { ...school, recs, scale: 1, myTags: {} } as unknown as Persisted;
  const s = new Store(data);
  s.ui.user = tz;
  if (!s.userByTz(tz)) throw new Denied('not on the staff');
  return new Access(s);
}

export class Access {
  private seen: Set<number>;
  private mine: Set<number>;
  private editable = new Map<number, Set<SectionKey>>();

  constructor(readonly s: Store) {
    // the students she fills a file for
    this.mine = new Set(s.units().flatMap((u) => u.ids));
    // and the ones she follows: her classes (the class view) and, for the coordinators and the counsellor, the grade (the dashboard)
    const classes = new Set(s.viewClasses());
    if (ROLES[s.roleKey].dashboard) (s.is('hachala') ? ALL_CLASSES : s.myGradeClasses()).forEach((c) => classes.add(c));
    this.seen = new Set(
      STUDENTS.filter((st) => {
        const listed = s.inSemel(st.i) || !!s.removedOf(st.i);
        return listed && (this.mine.has(st.i) || (classes.has(st.cls) && s.seesInClassView(st.i)));
      }).map((st) => st.i),
    );
  }

  get me(): User { return this.s.me; }

  /** She may see this student's file. */
  sees(sid: number) { return this.seen.has(sid); }

  /** She may see this page in this student's file (e.g. to open a file attached to it). */
  seesPage(sid: number, sec: SectionKey) { return this.sees(sid) && this.s.seesPage(sid, sec); }

  /**
   * The file is still in this page of the student's file. A file is opened only while it is listed:
   * a deleted entry's file can't be opened even for the moment storage still has a copy.
   */
  lists(sid: number, sec: SectionKey, id: string) {
    const entries = (this.s.data.recs[sid]?.lists as Record<string, { v: Record<string, unknown> }[]> | undefined)?.[sec] ?? [];
    return entries.some((e) => Object.values(e.v ?? {}).includes(id));
  }

  /** She fills this page in this student's file. */
  edits(sid: number, sec: SectionKey) {
    if (!this.mine.has(sid)) return false;
    let secs = this.editable.get(sid);
    if (!secs) { secs = new Set(this.s.secsFor(sid)); this.editable.set(sid, secs); }
    return secs.has(sec);
  }

  /** The file as she may see it: the pages she may not see (or the whole file) are empty. */
  recFor(sid: number, rec: StudentRecord | undefined): StudentRecord {
    const out = emptyRec();
    if (!rec || !this.sees(sid)) return out;
    const page = (sec: SectionKey) => this.s.seesPage(sid, sec);
    for (const d of DOMAIN_ORDER) {
      if (!page(d)) continue;
      for (const part of DOMAIN_PARTS) {
        const v = (rec[part] as Record<string, unknown> | undefined)?.[d];
        if (v !== undefined) (out[part] as Record<string, unknown>)[d] = v;
      }
    }
    if (page('opening')) out.opening = rec.opening ?? {};
    for (const k of Object.keys(rec.form ?? {})) if (isSection(k) && page(k)) (out.form as Record<string, unknown>)[k] = rec.form[k as keyof StudentRecord['form']];
    if (page('hobbies')) out.convos = rec.convos ?? out.convos;
    for (const k of Object.keys(rec.lists ?? {})) {
      if (!isSection(k) || !page(k)) continue;
      (out.lists as Record<string, unknown>)[k] = rec.lists[k as keyof StudentRecord['lists']];
      if (rec.none?.[k as keyof StudentRecord['none']]) (out.none as Record<string, unknown>)[k] = true;
    }
    if (page('strengths')) out.strengths = rec.strengths ?? out.strengths;
    // alerts from sensitive statements: whoever sees the private pages, and each teacher those of her own pages
    out.alerts = (rec.alerts ?? []).filter((a) => this.s.seesPrivate(sid) || this.edits(sid, a.d));
    return out;
  }

  /**
   * Applies her changes to a student's file, or refuses them.
   * The alerts are kept per page: she changes only those of the pages she fills.
   */
  applyRec(sid: number, rec: Record<string, unknown>, ops: Op[], apply: (t: Record<string, unknown>, ops: Op[]) => Record<string, unknown>) {
    if (!this.sees(sid)) throw new Denied(`student ${sid}`);
    const all = ALL_SECTIONS.every((sec) => this.edits(sid, sec));
    const plain: Op[] = [];
    let alerts: Alert[] | null = null;
    for (const op of ops) {
      if (op.p[0] === 'alerts') {
        if (op.p.length !== 1 || (!op.d && !Array.isArray(op.v))) throw new Denied('alerts');
        alerts = ((op.v as Alert[] | undefined) ?? []).filter((a) => a && isDomainKey(a.d) && typeof a.date === 'string');
        continue;
      }
      const sec = sectionOf(op.p);
      if (sec ? !this.edits(sid, sec) : !all) throw new Denied(`student ${sid}: ${op.p.join('.')}`);
      plain.push(op);
    }
    const out = apply(rec, plain);
    if (alerts) {
      const had = (out.alerts as Alert[] | undefined) ?? [];
      out.alerts = [...had.filter((a) => !this.edits(sid, a.d)), ...alerts.filter((a) => this.edits(sid, a.d))];
    }
    return out;
  }

  /** The school's data as she may see it. */
  schoolFor(school: SchoolData): SchoolData {
    const s = this.s;
    const me = this.me;
    const out: SchoolData = { ...school };
    // only the inclusion coordinator, who gives the sign-in codes, sees the others' ID numbers
    // (and their emails)
    if (!s.addsStaff) {
      // phone numbers: a grade coordinator gets those of the teachers she follows, to call or write to them; no one else does
      const calls = s.followsStaff ? staffNames(s, s.myGradeClasses()) : new Set<string>();
      out.users = ((school.users as User[] | undefined) ?? []).map((u, i) => {
        if (u.tz === me.tz) return u;
        const { mail: _m, ...rest } = u;
        return { ...rest, tz: `hidden-${i}`, phone: calls.has(u.name) ? u.phone : '' };
      });
    }
    out.msgs = ((school.msgs as StaffMsg[] | undefined) ?? []).filter((m) => m.to.includes(me.name) || m.from === me.name);
    if (!s.seesWholeArchive) out.graduates = ((school.graduates as ArchivedFile[] | undefined) ?? []).filter((f) => f.years.some((y) => y.homeroom === me.name));
    // the students' past classes are kept for the move up a year, which only the inclusion coordinator runs
    if (!s.is('hachala')) delete out.past;
    // the password-reset requests: only the inclusion coordinators, who give the temporary passwords
    if (!s.addsStaff) delete out.resetAsks;
    // the details from Mashov: the name and class of everyone (the class lists), the rest only in the files she sees
    if (!s.is('hachala') && school.pupils) {
      out.pupils = Object.fromEntries(Object.entries(school.pupils as Pupils).map(([sid, p]) =>
        [sid, this.sees(+sid) ? p : { id: '', first: p.first, last: p.last, cls: p.cls, year: p.year, at: p.at }]));
    }
    return out;
  }

  /**
   * Her changes to the school's data, checked: returns what to save.
   * - the staff, the assignments, the school year and the archive: only the inclusion coordinator;
   * - the Semel list: only students in the classes she manages;
   * - messages to teachers: the coordinators add their own (the others' stay as they are).
   */
  checkSchool(cur: SchoolData, patch: SchoolData): SchoolData {
    const s = this.s;
    const out: SchoolData = {};
    for (const [k, v] of Object.entries(patch)) {
      if (k === 'msgs') {
        if (!s.followsStaff) throw new Denied('msgs');
        const had = (cur.msgs as StaffMsg[] | undefined) ?? [];
        const ids = new Set(had.map((m) => m.id));
        const added = ((v as StaffMsg[] | undefined) ?? []).filter((m) => m && !ids.has(m.id) && m.from === this.me.name);
        out.msgs = [...had, ...added];
      } else if (k === 'semel' || k === 'removed') {
        const bySid = (list: unknown) => new Map(((list as (SemelEntry | RemovedEntry)[] | undefined) ?? []).map((e) => [e.sid, J(e)]));
        const was = bySid(cur[k]);
        const now = bySid(v);
        for (const sid of new Set([...was.keys(), ...now.keys()])) {
          if (was.get(sid) === now.get(sid)) continue;
          if (!Number.isInteger(sid) || !STUDENTS[sid] || !s.canAddToList(sid)) throw new Denied(`${k}: student ${sid}`);
        }
        out[k] = v;
      } else if (k === 'users') {
        if (!s.is('hachala')) throw new Denied(k);
        // she can't take herself off the staff, and the school always keeps an inclusion coordinator
        const next = (v as User[] | undefined) ?? [];
        if (!next.some((u) => u.tz === this.me.tz) || !next.some((u) => (u.role === 'hachala' || u.also?.includes('hachala')))) throw new Denied('users: coordinator');
        out[k] = v;
      } else if (k === 'pupils') {
        // only an upload from Mashov changes them (app/api/students/import), never a patch
        if (J(v) !== J(cur.pupils)) throw new Denied('pupils');
      } else {
        // users, assign, school, past, graduates, rolled, resetAsks
        if (!s.is('hachala')) throw new Denied(k);
        out[k] = v;
      }
    }
    return out;
  }
}
