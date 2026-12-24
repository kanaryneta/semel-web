/**
 * App state: the students' files and UI state.
 * With NEXT_PUBLIC_SERVER=1 the data is kept on the server (lib/remote.ts) and the staff sign in with
 * their ID number and a password; otherwise it is the demo, kept in this browser.
 */
// (the namespace, not the named hook: the server imports this module for its rules, and has no such hook)
import * as React from 'react';
import type { ByEntry, DomainKey, FormSectionKey, FormValues, ListSectionKey, RemovedEntry, ResetAsk, Role, RoleKey, SectionKey, SemelEntry, StudentRecord, Unit, User, View } from './types';
import { Trail, type Spot } from './lib/trail';
import { BASE_TAGS, DOMAINS, DOMAIN_ORDER, PERIOD, SECTIONS, appliesTo, countsNow, periodOf } from './config/tik';
import { LISTS } from './config/forms';
import {
  ALL_CLASSES, BASE_SCHOOL, GRADE_ORDER, GRADE_ROLES, PER_GRADE, gradesOf, gradesLabel, roleClasses, HATS, applySchool, classUp, gradeOf, type School, LIST_MANAGERS, ROLES, ROLE_LABEL, SEED_ASSIGN, SEED_MY_TAGS, SEED_REMOVED, SEED_SEMEL, SEED_USERS, type Pupils,
  SHORT_M, STAFF_ADMINS, STAFF_FOLLOWERS, FULL_ACCESS, ALL_PAGES_ROLES, STUDENTS, assignedIn, hasRole, rolesOf, setRoles, groupName, titleOf, unitsFor, type Assignment, type HatKey,
} from './config/demoSchool';
import { analyze, byPerson, draftLine, draftStrengths, emptyRec, inFileOrder, sectionState, studentProgress } from './lib/logic';
import { SERVER, Sync, api, type SyncData } from './lib/remote';
import { disablePush, enablePush, onNotifTap, pushOnHere, showBell, takeTappedNotif } from './lib/push';
import type { Snapshot } from './lib/sync';
import { cleanMail, planImport, summary, type PlanSummary, type PupilRow } from './lib/mashov';
import { planTeachers, type TeacherRow, type TeacherSummary } from './lib/staffImport';
import { seed } from './lib/seed';
import { byName, dayISO, fmtDate, stem, todayISO, validId, yearBefore } from './lib/util';
import { clearFiles, delFile, putFile, setFilePrefix } from './lib/files';
import { clearThumbs, keepThumb } from './lib/preview';
import { ARCHIVE, yearLabel, type ArchiveYear, type ArchivedFile, type Grade } from './config/archive';

// v8: every page of the תשפ"ו file (development, מעק"ב, interventions, meetings...); older saved data starts fresh
const LS = 'semel-web-v8';

/** One line in the bell. */
export interface Notif {
  id: string;
  kind: 'alert' | 'added' | 'removed' | 'deadline' | 'msg' | 'reset';
  /** ISO date */
  date: string;
  text: string;
  sub: string;
  /** a message: who sent it */
  from?: string;
  /** the student it is about, to open the file */
  sid?: number;
  /** a password-reset request: the teacher who asked (תעודת זהות) */
  tz?: string;
}

/** What a banner is about, by colour: done, something missing, removed or failed, news. */
export type Tone = 'ok' | 'warn' | 'bad' | 'info';
/** The banner that comes down from the top (components/Banner.tsx): feedback on an action, or something new in the bell. */
export interface Toast {
  id: number;
  tone: Tone;
  icon: 'check' | 'trash' | 'signOut' | 'pencil' | 'alert' | 'semel' | 'clock' | 'lock' | 'note' | 'bell';
  /** a message from a person: her initials instead of the icon */
  who?: string;
  title: string;
  sub?: string;
  /** puts things back; the button "ביטול" */
  undo?: () => void;
  /** what to say after that */
  back?: string;
  /** files of what was deleted: really deleted only once it can't be undone any more */
  files?: string[];
  /** stays until it is closed */
  stay?: boolean;
  /** "the change was not saved": leaves by itself when a save succeeds */
  unsaved?: boolean;
  /** the notification in the bell it announces */
  notif?: Notif;
  ms: number;
}
type ToastOpts = Partial<Omit<Toast, 'id' | 'title' | 'sub'>>;
const TONE_ICON: Record<Tone, Toast['icon']> = { ok: 'check', warn: 'pencil', bad: 'alert', info: 'note' };

/** A reminder sent to teachers from the dashboard, e.g. to finish filling the files. */
export interface StaffMsg {
  id: string;
  /** ISO date */
  date: string;
  /** who sent it, and as what */
  from: string;
  fromTitle: string;
  /** the teachers it went to, by name */
  to: string[];
  text: string;
}

export interface Persisted {
  recs: StudentRecord[];
  scale: number;
  /** light or dark display, chosen in the accessibility menu; unset follows the device */
  theme?: 'auto' | 'light' | 'dark';
  /** each teacher's own page-5 options, by תעודת זהות */
  myTags: Record<string, string[]>;
  /** the staff: everyone who can sign in */
  users: User[];
  /** who does what in each class and group, set by the inclusion coordinator */
  assign: Assignment[];
  /** the students who get a Semel file; the others have no file to fill */
  semel: SemelEntry[];
  /** students taken off the list in the last year: their files can be restored */
  removed?: RemovedEntry[];
  /** where each teacher last filled, for "continue where you left off" (by תעודת זהות) */
  last?: Record<string, Place>;
  /** the help boxes each teacher folded with "הבנתי" (by תעודת זהות) */
  seenHelp?: Record<string, string[]>;
  /** the notifications each teacher has already seen in the bell (by תעודת זהות) */
  notifSeen?: Record<string, string[]>;
  /** who turned on notifications to the phone (by תעודת זהות); in the browser-only demo, where nothing is sent */
  push?: Record<string, boolean>;
  /** the kinds of notification each person doesn't want on the phone (by תעודת זהות); they stay in the bell */
  pushOff?: Record<string, Notif['kind'][]>;
  /** the notifications each teacher cleared from the bell with "ניקוי הכל" (by תעודת זהות) */
  notifCleared?: Record<string, string[]>;
  /** the quick actions each teacher keeps on the home page, in order (by תעודת זהות); unset: their role's usual ones */
  quick?: Record<string, string[]>;
  /** the pages of the file each teacher pinned to the top of the page list, in the order she pinned them (by תעודת זהות) */
  pins?: Record<string, SectionKey[]>;
  /** reminders sent to teachers from the dashboard; each teacher sees the ones sent to her in the bell */
  msgs?: StaffMsg[];
  /** "שכחתי את הסיסמה" requests from the sign-in page (on the server; only the inclusion coordinators get them) */
  resetAsks?: ResetAsk[];
  /** each coordinator's own wording of the usual reminder to teachers (by תעודת זהות); unset: the built-in one */
  remindText?: Record<string, string>;
  /** the students each coordinator keeps in "תלמידים שדורשים תשומת לב", in order (by תעודת זהות) */
  attn?: Record<string, number[]>;
  /** the school year: classes, and how far the students moved up since the demo began */
  school?: School;
  /** each student's past years in the school (class and homeroom teacher), for the archive */
  past?: Record<number, ArchiveYear[]>;
  /** the files of students who finished ט׳ since the demo began (closed on 1.7, read only) */
  graduates?: ArchivedFile[];
  /** the last move up a year: when, and whether it ran by itself on 1.7 or from the demo button */
  rolled?: { on: string; year: string; auto: boolean };
  /** the students' details from Mashov, by student number (uploaded by the inclusion coordinator); they replace the demo's */
  pupils?: Pupils;
}

/** A place a teacher fills in: one student's section, or quick fill on one statement. */
export type Place =
  | { view: 'student'; unit: string; sid: number; sec: SectionKey | null }
  | { view: 'bulk'; unit: string; cls: string | null; dom: DomainKey | null; idx: number };

interface Ui {
  /** the signed-in teacher's תעודת זהות */
  user: string | null;
  auth: { step: 'id' | 'code'; id: string; err: string };
  view: View;
  unit: string | null;
  sid: number;
  sec: SectionKey | null;
  /** a log entry to open (and the field in it to jump to) when the section opens, e.g. from the class view */
  entry?: { id: string; field?: string } | null;
  /** an element on the student's page to scroll to and focus when it opens (e.g. the parents' conversations, from the home page's quick actions) */
  focus?: string | null;
  bulk: { dom: DomainKey | null; idx: number };
  filter: 'all' | 'todo' | 'done';
  /** the student list's order; it stays when moving between classes */
  sort: 'name' | 'least';
  /** the student list as cards instead of rows; it stays too */
  cards: boolean;
  /** inside a mixed ability group: show only this class */
  cls: string | null;
  /** the grade open on the home page (a teacher in more than one grade picks one first) */
  grade: string | null;
  q: string;
  editTags: boolean;
  resetArm: boolean;
  toast: Toast | null;
  /** a password-reset request opened from the bell (תעודת זהות) */
  resetFor?: string | null;
}

/** A conversation typed on page 5 and not added yet. */
interface ConvoDraft { date: string; text: string }
const DRAFTS = 'semel-drafts';

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
/** "3 תיקים" */
const tikim = (n: number) => (n === 1 ? 'תיק אחד' : `${n} תיקים`);

const freshData = (): Persisted => (applySchool(BASE_SCHOOL), {
  school: clone(BASE_SCHOOL),
  recs: seed(), scale: 1, myTags: clone(SEED_MY_TAGS), users: clone(SEED_USERS), assign: clone(SEED_ASSIGN), semel: clone(SEED_SEMEL), removed: clone(SEED_REMOVED),
});

/**
 * Assignments saved by earlier versions: maths and English were one teacher per class (now two ability groups in each class),
 * the groups were one per grade (now one per class), and there were לשון and היסטוריה places (no longer assigned).
 */
function migrateAssign(old: { cls: string; hat: string; who: string }[]): Assignment[] {
  const out: Assignment[] = [];
  const put = (cls: string, hat: HatKey, who: string) => { if (!out.some((a) => a.cls === cls && a.hat === hat)) out.push({ cls, hat, who }); };
  old.forEach((a) => {
    const split: Partial<Record<string, HatKey[]>> = { math: ['mathA', 'mathB'], english: ['engA', 'engB'] };
    if (split[a.hat]) split[a.hat]!.forEach((h) => put(a.cls, h, a.who));
    else if (a.hat in HATS && ALL_CLASSES.includes(a.cls)) put(a.cls, a.hat as HatKey, a.who);
  });
  // a group for the whole grade: its teacher, in each class of the grade that has nobody yet
  old.filter((a) => a.hat in HATS && !ALL_CLASSES.includes(a.cls))
    .forEach((a) => ALL_CLASSES.filter((c) => c.startsWith(a.cls)).forEach((c) => put(c, a.hat as HatKey, a.who)));
  return out;
}

/** Data saved before there were users kept per-teacher things by role: they belonged to the person the demo seeds in that role. */
function byPersonId<T>(m: Record<string, T> | undefined): Record<string, T> | undefined {
  if (!m) return m;
  return Object.fromEntries(Object.entries(m).map(([k, v]) => [k in ROLES ? ROLES[k as RoleKey].id : k, v]));
}

function load(): Persisted | null {
  try {
    const saved = JSON.parse(localStorage.getItem(LS) ?? 'null') as Persisted | null;
    if (saved?.recs?.length) {
      // the classes and the students' classes of the saved school year, before anything reads them
      const school = saved.school ?? clone(BASE_SCHOOL);
      applySchool(school, saved.pupils);
      // removal used to wait for the coordinator's approval: a request still waiting just goes away
      const semel = (saved.semel ?? clone(SEED_SEMEL)).map(({ sid, by, date }) => ({ sid, by, date }));
      const cutoff = yearBefore(todayISO());
      const removed = (saved.removed ?? []).filter((e) => e.removedOn > cutoff);
      // assignments saved before homeroom teachers, groups and the new roles were assignable: add the start-of-year ones that are missing
      const assign = migrateAssign(saved.assign ?? clone(SEED_ASSIGN));
      // data from before the yearly move up: fill the start-of-year places that are missing (after a move up, empty places are meant to be empty)
      if (!saved.school) SEED_ASSIGN.forEach((a) => { if (!assign.some((x) => x.cls === a.cls && x.hat === a.hat)) assign.push({ ...a }); });
      const users = saved.users ?? clone(SEED_USERS);
      return {
        ...saved, school, scale: saved.scale ?? 1, myTags: byPersonId(saved.myTags) ?? clone(SEED_MY_TAGS), users, assign, semel, removed,
        last: byPersonId(saved.last), seenHelp: byPersonId(saved.seenHelp),
      };
    }
  } catch { /* storage blocked or corrupt: start fresh */ }
  return null;
}

/** Text size and display, remembered in this browser for the sign-in page (on the server they are each person's own). */
const DISPLAY = 'semel-display';
function cachedDisplay(): Pick<Persisted, 'scale' | 'theme'> {
  try { const d = JSON.parse(localStorage.getItem(DISPLAY) ?? 'null'); if (d) return { scale: d.scale ?? 1, theme: d.theme }; } catch { /* blocked */ }
  return { scale: 1 };
}
/** On the server: until the data arrives, a stand-in with no one's data in it. */
const blankData = (): Persisted => ({ ...freshData(), ...cachedDisplay() });

/**
 * The app's state and every rule of who sees and does what.
 * The server uses the same class (server/access.ts) to check each request against the same rules: `new Store(data)`.
 */
export class Store {
  data: Persisted;
  ui: Ui = {
    user: null, auth: { step: 'id', id: '', err: '' }, view: 'home', unit: null, sid: 0, sec: null,
    bulk: { dom: null, idx: 0 }, filter: 'all', sort: 'name', cards: false, cls: null, grade: null, q: '', editTags: false, resetArm: false, toast: null,
  };
  lastSave: Date | null = null;
  constructor(data?: Persisted) {
    this.data = data ?? (SERVER ? blankData() : load() ?? freshData());
    if (!SERVER && !data) this.catchUp();
    // leaving the page: what was deleted can't be put back any more
    if (typeof window !== 'undefined' && !data) window.addEventListener('pagehide', () => this.settle());
  }

  /* ---- the server (NEXT_PUBLIC_SERVER=1) ---- */
  /** checking whether this browser is already signed in */
  booting = SERVER;
  /** the server keeps demo data: the demo reset is allowed (for the inclusion coordinator) */
  demoServer = false;
  sync = new Sync(() => this.data as unknown as SyncData, {
    saved: (ok, err) => {
      if (ok) { this.lastSave = new Date(); if (this.ui.toast?.unsaved) this.closeToast(); }
      else if (this.saveOk !== false) this.fail(`השינוי לא נשמר. ${err} ננסה שוב בעוד רגע. אל תסגרו את הדף.`, { unsaved: true });
      this.saveOk = ok;
      this.emit();
    },
    signedOut: (err) => { this.endLocal(err); },
    reload: (err) => { this.fail(err); void this.enter(false); },
    changed: (school) => { if (school) this.applySchool(); this.emit(); this.watchBell(); },
  });
  /** On opening the site: already signed in (a session cookie) goes straight in; otherwise the sign-in page. */
  private booted = false;
  async boot() {
    if (!SERVER || this.booted) return;
    this.booted = true;
    this.tapped = takeTappedNotif();
    onNotifTap((id) => { this.tapped = id; this.openTapped(); });
    const err = await this.enter(true);
    if (err) this.fail(err);
    this.booting = false;
    this.emit();
  }
  /** Loads everything from the server; `start`: and opens the person's first page. Returns an error to show, or null. */
  private async enter(start: boolean): Promise<string | null> {
    const r = await api<Snapshot>('/api/data');
    if (!r.ok) {
      if (r.status === 401) this.forgetTab();
      return r.status === 401 ? null : r.error;
    }
    this.data = Sync.toData(r.data, () => freshData() as never, emptyRec) as unknown as Persisted;
    this.applySchool();
    this.demoServer = !!r.data.demo;
    setFilePrefix(r.data.files);
    this.sync.adopt(r.data);
    this.saveOk = null;
    if (start || !this.userByTz(this.ui.user ?? '')) this.login(r.data.me);
    this.catchUp();
    this.openTapped();
    this.emit();
    void pushOnHere().then((on) => { if (on !== this.pushHere) { this.pushHere = on; this.emit(); } });
    return null;
  }
  /**
   * Sign in with ID number and password. Returns an error to show, null when signed in,
   * or 'mustChange' when it was a temporary password: she chooses her own first (setPassword).
   */
  async signIn(tz: string, password: string): Promise<string | null | 'mustChange'> {
    const r = await api<{ ok?: true; mustChange?: true }>('/api/auth/login', { body: { tz, password } });
    if (!r.ok) return r.error;
    if (r.data.mustChange) return 'mustChange';
    return (await this.enter(true)) ?? (this.ui.user ? null : 'הכניסה נכשלה. נסו שוב.');
  }
  /** Quick sign-in on the demo server, as one of its made-up staff (no password). Returns an error to show, or null. */
  async demoSignIn(tz: string): Promise<string | null> {
    const r = await api('/api/demo/login', { body: { tz } });
    return r.ok ? (await this.enter(true)) ?? (this.ui.user ? null : 'הכניסה נכשלה. נסו שוב.') : r.error;
  }
  /** After a temporary password: the password she chose. Signs her in. Returns an error to show, or null. */
  async setPassword(tz: string, temp: string, password: string): Promise<string | null> {
    const r = await api('/api/auth/setup', { body: { tz, temp, password } });
    return r.ok ? (await this.enter(true)) ?? (this.ui.user ? null : 'הכניסה נכשלה. נסו שוב.') : r.error;
  }
  /** "שכחתי את הסיסמה" on the sign-in page: asks the inclusion coordinator for a temporary password. Returns an error to show, or null. */
  async askReset(tz: string): Promise<string | null> {
    const r = await api('/api/auth/forgot', { body: { tz } });
    return r.ok ? null : r.error;
  }
  /** The signed-in person changes her own password. Returns an error to show, or null. */
  async changePassword(current: string, next: string): Promise<string | null> {
    const r = await api('/api/auth/password', { body: { current, next } });
    return r.ok ? null : r.error;
  }
  /** Back to the sign-in page, forgetting the data in this browser. */
  private endLocal(msg?: string) {
    clearThumbs();
    this.closeToast();
    this.sync.clear();
    this.forgetTab();
    this.data = blankData();
    this.pushHere = false;
    this.ui = { ...this.ui, user: null, view: 'home', unit: null, editTags: false, resetArm: false };
    this.emit();
    window.scrollTo({ top: 0 });
    if (msg) this.toast(msg, { tone: 'info', icon: 'lock', ms: 9000 });
  }
  /**
   * The inclusion coordinator resets a teacher's password to a temporary one she made up and tells the teacher.
   * Returns when it expires, or an error to show.
   */
  async resetPassword(tz: string, temp: string): Promise<{ expires: string } | string> {
    await this.sync.flush(); // a teacher added a moment ago must reach the server first
    const r = await api<{ expires: string }>('/api/staff/password', { body: { tz, temp } });
    return r.ok ? r.data : r.error;
  }
  /** Who already chose a password ('password'), who has a temporary one waiting ('temp'). */
  async accountStates(): Promise<Record<string, 'password' | 'temp' | 'none'> | null> {
    const r = await api<Record<string, 'password' | 'temp' | 'none'>>('/api/staff/password');
    return r.ok ? r.data : null;
  }
  /** whether the last change really reached storage (null: nothing changed yet) */
  saveOk: boolean | null = null;
  lastActive = Date.now();

  /* ---- back and forward, and the same screen after a refresh ---- */
  /** (the server uses this class too, to check permissions: no history there) */
  private trail = typeof window === 'undefined' ? null : new Trail((spot, y) => {
    if (!this.ui.user) return;
    this.setUi({ ...(spot && this.canOpen(spot) ? spot : this.firstSpot()), entry: null, focus: null, q: '', editTags: false, resetArm: false });
    // once the screen is drawn: back to where the page was
    requestAnimationFrame(() => window.scrollTo({ top: y }));
  });
  private pushing = false;
  private spot(): Spot {
    const { view, unit, sid, sec, cls, grade, filter, sort, bulk } = this.ui;
    return { view, unit, sid, sec, cls, grade, filter, sort, bulk };
  }
  /** Each person's first page: the inclusion coordinator starts on all the files; the counsellor and the grade coordinator on their grade's snapshot. */
  private firstSpot(): Partial<Ui> {
    return { view: ROLES[this.me.role].dashboard && !hasRole(this.me, 'hachala') ? 'dashboard' : 'home', unit: null, grade: null, cls: null, filter: 'all' };
  }
  /** A place from the history may be gone since: a student taken off the list, a class handed to someone else, another person signed in. */
  private canOpen(p: Spot): boolean {
    const us = this.units();
    const mine = us.some((u) => u.ids.includes(p.sid));
    switch (p.view) {
      case 'home': return this.fills || !this.role.dashboard;
      case 'unit': return us.some((u) => u.key === p.unit);
      case 'bulk': return us.some((u) => u.key === p.unit && u.ids.length > 0);
      case 'student': return this.fills && mine;
      case 'print': return !!STUDENTS[p.sid] && this.inSemel(p.sid) && (mine || (this.viewClasses().includes(STUDENTS[p.sid].cls) && this.seesInClassView(p.sid)));
      case 'meeting': return this.followsStaff && us.some((u) => u.key === p.unit && !!u.cls);
      case 'dashboard': return !!this.role.dashboard;
      case 'staff': return this.managesStaff;
      case 'semel': return this.listClasses().length > 0;
      case 'archive': return this.seesArchive;
      case 'classview': return this.viewClasses().length > 0;
      default: return false;
    }
  }

  /* ---- the access log ---- */
  /** the student whose file is on the screen */
  private viewing: number | null = null;
  private logViewing() {
    const { user, view, sid } = this.ui;
    const now = user && (view === 'student' || view === 'print') ? sid : null;
    if (now === this.viewing) return;
    this.viewing = now;
    if (now !== null) this.logView(`student:${now}`);
  }
  /** Writes in the server's access log that a file was opened; without a connection, tries again for a few minutes. */
  logView(target: string, tries = 5) {
    if (!SERVER || typeof window === 'undefined') return;
    void api('/api/views', { body: { target }, keepalive: true }).then((r) => {
      if (!r.ok && (r.status === 0 || r.status >= 500) && tries > 1) setTimeout(() => { if (this.ui.user) this.logView(target, tries - 1); }, 30_000);
    });
  }

  /* ---- a conversation being written, not in the file yet ---- */
  /** kept in this tab until it is added, so another page or a refresh doesn't lose it; forgotten on signing out */
  private drafts: Record<string, ConvoDraft> | null = null;
  private allDrafts() {
    if (!this.drafts) {
      this.drafts = {};
      try { this.drafts = JSON.parse(sessionStorage.getItem(DRAFTS) ?? '{}') as Record<string, ConvoDraft>; } catch { /* blocked */ }
    }
    return this.drafts;
  }
  private draftKey(sid: number, kind: 'student' | 'parents') { return `${this.me.tz}-${sid}-${kind}`; }
  convoDraft(sid: number, kind: 'student' | 'parents'): ConvoDraft | undefined { return this.allDrafts()[this.draftKey(sid, kind)]; }
  hasConvoDraft(sid: number) { return (['student', 'parents'] as const).some((k) => this.convoDraft(sid, k)?.text.trim()); }
  setConvoDraft(sid: number, kind: 'student' | 'parents', draft: ConvoDraft | null) {
    const all = this.allDrafts();
    if (draft) all[this.draftKey(sid, kind)] = draft; else delete all[this.draftKey(sid, kind)];
    try { sessionStorage.setItem(DRAFTS, JSON.stringify(all)); } catch { /* blocked: kept until the page closes */ }
    this.emit();
  }
  /** Signed out: nothing of this person's stays in the tab. */
  private forgetTab() {
    this.trail?.end();
    this.viewing = null;
    this.bellKnown = null;
    this.incoming = [];
    this.drafts = {};
    try { sessionStorage.removeItem(DRAFTS); } catch { /* blocked */ }
  }
  private version = 0;
  private listeners = new Set<() => void>();
  private toastTimer: ReturnType<typeof setTimeout> | undefined;

  subscribe = (l: () => void) => { this.listeners.add(l); return () => { this.listeners.delete(l); }; };
  getVersion = () => this.version;
  private emit() { this.version++; this.listeners.forEach((l) => l()); }

  setUi(p: Partial<Ui>) {
    this.ui = { ...this.ui, ...p };
    if (this.ui.user) this.trail?.at(this.spot(), this.pushing);
    this.logViewing();
    this.remember();
    this.emit();
  }
  /** Keep the teacher's current place (saved with the data, so it survives closing the browser). */
  private remember() {
    const u = this.ui;
    if (!u.user || !this.fills || (u.view !== 'student' && u.view !== 'bulk')) return;
    const unit = this.curUnit().key;
    const place: Place = u.view === 'student'
      ? { view: 'student', unit, sid: u.sid, sec: u.sec }
      : { view: 'bulk', unit, cls: u.cls, dom: u.bulk.dom, idx: u.bulk.idx };
    const last = (this.data.last ??= {});
    if (JSON.stringify(last[u.user]) === JSON.stringify(place)) return;
    last[u.user] = place;
    this.save();
  }
  /** The teacher's last place, if it is still one of theirs. */
  lastPlace(): Place | null {
    const p = this.data.last?.[this.me.tz];
    const u = p && this.units().find((x) => x.key === p.unit);
    if (!p || !u) return null;
    if (p.view === 'student') return u.ids.includes(p.sid) ? { ...p, sec: p.sec && this.secsFor(p.sid).includes(p.sec) ? p.sec : null } : null;
    return u.ids.length ? p : null;
  }
  resume() {
    const p = this.lastPlace();
    if (!p) return;
    if (p.view === 'student') this.go('student', { unit: p.unit, sid: p.sid, sec: p.sec, q: '', editTags: false });
    else this.go('bulk', { unit: p.unit, cls: p.cls, bulk: { dom: p.dom, idx: p.idx }, q: '' });
  }
  /** Change the saved data, persist it, and re-render. */
  update(fn: (d: Persisted) => void) { fn(this.data); this.save(); this.emit(); }
  /** Write to storage and read it back, so "saved" is only ever shown for data that is really there. */
  private save() {
    if (SERVER) {
      try { localStorage.setItem(DISPLAY, JSON.stringify({ scale: this.data.scale, theme: this.data.theme })); } catch { /* blocked */ }
      if (this.ui.user) this.sync.schedule();
      return;
    }
    const json = JSON.stringify(this.data);
    let ok = false;
    try { localStorage.setItem(LS, json); ok = localStorage.getItem(LS) === json; } catch { /* blocked or full */ }
    if (ok) { this.lastSave = new Date(); if (this.ui.toast?.unsaved) this.closeToast(); }
    else if (this.saveOk !== false) this.fail('השינוי לא נשמר. הדפדפן חוסם שמירה (אולי גלישה פרטית, או שהאחסון מלא). אל תסגרו את הדף, ונסו בדפדפן אחר.', { unsaved: true });
    this.saveOk = ok;
  }

  rec(sid: number) { return this.data.recs[sid] ?? emptyRec(); }
  /* ---- the staff ---- */
  userByTz(tz: string) { return this.data.users.find((u) => u.tz === tz); }
  userByName(name: string) { return this.data.users.find((u) => u.name === name); }
  /** The signed-in teacher. */
  get me(): User { return this.userByTz(this.ui.user!)!; }
  /** The signed-in teacher's main role. */
  get roleKey(): RoleKey { return this.me.role; }
  /** The signed-in teacher has one of these roles (her main role or another one). */
  is(...rks: RoleKey[]) { return hasRole(this.me, ...rks); }
  /** The role, with the signed-in person's name, title and short name. */
  get role(): Role {
    const u = this.me;
    const R = ROLES[u.role];
    return { ...R, name: u.name, first: u.first, id: u.tz, phone: u.phone, title: this.titleOf(u), short: (u.male && SHORT_M[u.role]) || R.short };
  }
  titleOf(u: User) { return titleOf(u, this.data.assign); }
  /** Whoever holds a grade-wide role now (the counsellor, for alerts). */
  holder(rk: RoleKey) { return this.data.users.find((u) => hasRole(u, rk)); }
  /** Everyone in a role (a school can have two counsellors). */
  holders(rk: RoleKey) { return this.data.users.filter((u) => hasRole(u, rk)); }
  /** Who covers this grade in a per-grade role (the counsellors of ח׳). */
  gradeHolders(rk: RoleKey, grade: string) { return this.data.users.filter((u) => gradesOf(u, rk).includes(grade)); }
  /** The counsellor(s) of a student's grade, by name: "שרה מזרחי" (empty when the grade has none). */
  counsellorOf(sid: number) { return this.gradeHolders('yoetzet', gradeOf(STUDENTS[sid].cls)).map((u) => u.name).join(', '); }
  /** The grades she covers as grade coordinator or counsellor, in order. */
  coveredGrades(): string[] { return GRADE_ORDER.filter((g) => PER_GRADE.some((rk) => gradesOf(this.me, rk).includes(g))); }
  /** Their classes: what the grade coordinator and the counsellor follow on the dashboard. */
  myGradeClasses(): string[] { return ALL_CLASSES.filter((c) => PER_GRADE.some((rk) => roleClasses(this.me, rk).includes(c))); }
  /** "שכבת ח׳", "שכבות ז׳ וח׳" */
  myGradesLabel() { return gradesLabel(this.coveredGrades()); }
  units(): Unit[] { return this.unitsOf(this.me); }
  /**
   * A teacher's classes and groups, with only the students on the Semel list: nobody fills a file for the others.
   * In alphabetical order, so "next student" follows the list on screen.
   */
  unitsOf(u: User): Unit[] {
    return unitsFor(u, this.data.assign).map((x) => ({
      ...x,
      ids: this.listed(x.ids).filter((i) => !x.only || this.hasIntervention(i, x.only)).sort((a, b) => byName(STUDENTS[a], STUDENTS[b])),
    }));
  }
  /** The student's intervention log has this type (e.g. "סל אישי"). */
  hasIntervention(sid: number, itype: string) { return this.rec(sid).lists.interventions.some((e) => e.v.itype === itype); }
  /** The grades this teacher works in, in order (ז׳, ח׳, ט׳). */
  myGrades(): string[] { return [...new Set(this.units().map((u) => u.grade))].sort((a, b) => GRADE_ORDER.indexOf(a) - GRADE_ORDER.indexOf(b)); }
  /** The grade coordinator follows the grade, and a teacher not yet assigned anywhere has nothing to fill. */
  get fills() { return this.units().some((u) => this.unitSecs(u).length > 0); }
  /** Assigns teachers to classes: the inclusion coordinator. */
  get managesStaff() { return this.is(...STAFF_ADMINS); }
  /** Follows the staff's progress and prepares the pedagogical meetings: the inclusion coordinator and the grade coordinator. */
  get followsStaff() { return this.is(...STAFF_FOLLOWERS); }
  /** Adds new teachers to the system, and hands over the grade-wide roles: the inclusion coordinator. */
  get addsStaff() { return this.is('hachala'); }
  /** Sees and edits every page of every file in the school: the inclusion coordinator, the psychologist, the learning-disabilities coordinator. */
  get editsAll() { return this.is(...FULL_ACCESS); }
  /** Edits every page of the files she sees (the counsellor too, in her grade): a page counts as done when anyone completed it. */
  get editsAllPages() { return this.is(...ALL_PAGES_ROLES); }
  curUnit(): Unit { const us = this.units(); return us.find((u) => u.key === this.ui.unit) ?? us[0]; }
  homeLabel() { const us = this.units(); return this.editsAll ? 'כל התיקים' : us.length === 1 ? 'הכיתה שלי' : us[0]?.group ? 'הקבוצות שלי' : 'הכיתות שלי'; }

  /* ---- the bell ---- */
  /**
   * What the signed-in teacher should hear about, newest first: alerts from a sensitive statement (to whoever sees the
   * student's private pages), students added to or taken off the list by someone else, and the filling deadline.
   */
  notifications(): Notif[] {
    const out: Notif[] = [];
    const today = todayISO();
    const daysAgo = (iso: string) => Math.round((new Date(today).getTime() - new Date(iso).getTime()) / 86400000);
    const name = (sid: number) => `${STUDENTS[sid].first} ${STUDENTS[sid].last} (${STUDENTS[sid].cls})`;
    const mineCls = new Set(this.viewClasses());
    const mineIds = new Set(this.units().flatMap((u) => u.ids));
    // an alert from a sensitive statement: the counsellor, the inclusion coordinator, the psychologist and the homeroom teacher
    this.data.recs.forEach((r, sid) => {
      if (!this.inSemel(sid) || !mineCls.has(STUDENTS[sid].cls) || !this.seesPrivate(sid)) return;
      r.alerts.forEach((a) => {
        if (a.by === this.roleKey && !this.is('yoetzet', 'hachala')) return;
        out.push({ id: `alert-${sid}-${a.d}-${a.date}`, kind: 'alert', date: a.date, text: `התראה מהיגד רגיש: ${name(sid)}`, sub: `${DOMAINS[a.d].title} · סומן ע״י ${ROLE_LABEL[a.by] ?? ROLES[a.by].short}`, sid });
      });
    });
    // students added to the list by someone else, in the last 60 days, whose file this teacher fills
    // (not the inclusion coordinator: she can open every file, and follows the list on its own screen)
    if (!this.editsAll) this.data.semel.forEach((e) => {
      if (e.by === this.me.name || daysAgo(e.date) > 60 || !mineIds.has(e.sid)) return;
      out.push({ id: `added-${e.sid}-${e.date}`, kind: 'added', date: e.date, text: `תיק חדש למילוי: ${name(e.sid)}`, sub: `צורף לרשימת תיקי סמ״ל ע״י ${e.by}`, sid: e.sid });
    });
    // students taken off the list, in the last 30 days
    this.recentlyRemoved().forEach((e) => {
      if (e.removedBy === this.me.name || daysAgo(e.removedOn) > 30 || !mineCls.has(STUDENTS[e.sid].cls)) return;
      out.push({ id: `removed-${e.sid}-${e.removedOn}`, kind: 'removed', date: e.removedOn, text: `יציאה מרשימת תיקי סמ״ל: ${name(e.sid)}`, sub: `ע״י ${e.removedBy} · התיק נשמר ואפשר להחזיר אותו` });
    });
    // the filling deadline: once at 60, 30, 14, 7 and 2 days before, while files are still open
    const left = Math.ceil((PERIOD.deadline.getTime() - new Date(today).getTime()) / 86400000);
    const open = [...mineIds].map((sid) => ({ sid, p: this.progress(sid) })).filter((x) => x.p.status !== 'done')
      .map((x) => ({ sid: x.sid, miss: x.p.total - x.p.done })).sort((a, b) => b.miss - a.miss);
    if (this.fills && open.length && left >= 0 && left <= 60) {
      const stage = [2, 7, 14, 30, 60].find((x) => left <= x)!;
      out.push({ id: `deadline-${this.deadlineISO()}-${stage}`, kind: 'deadline', date: today, 
        text: left ? `${left === 1 ? 'נשאר יום אחד' : left === 2 ? 'נשארו יומיים' : `נשארו ${left} ימים`} למילוי התיקים (עד ${fmtDate(PERIOD.deadline)})` : `היום היום האחרון למילוי התיקים`,
        // which files, the emptiest first
        sub: `${open.length === 1 ? 'תיק אחד עוד לא הושלם' : `${open.length} תיקים עוד לא הושלמו`}: ${open.slice(0, 3).map((x) => `${STUDENTS[x.sid].first} ${STUDENTS[x.sid].last} (${x.miss === 1 ? 'פרק אחד' : `${x.miss} פרקים`})`).join(', ')}${open.length > 3 ? ` ועוד ${open.length - 3}` : ''}` });
    }
    // reminders the coordinators sent to this teacher
    (this.data.msgs ?? []).forEach((m) => {
      if (m.to.includes(this.me.name)) out.push({ id: m.id, kind: 'msg', date: m.date, text: m.text, sub: `הודעה מ${m.from}, ${m.fromTitle}`, from: m.from });
    });
    // "שכחתי את הסיסמה" from the sign-in page: the inclusion coordinators give the temporary password
    if (this.addsStaff) (this.data.resetAsks ?? []).forEach((a) => {
      const u = this.userByTz(a.tz);
      const day = dayISO(new Date(a.at));
      if (!u || u.tz === this.me.tz || daysAgo(day) > 7) return;
      out.push({ id: `reset-${a.tz}-${a.at}`, kind: 'reset', date: day, text: `${u.name} ביקש/ה איפוס סיסמה`, sub: `${this.titleOf(u)} · לחיצה לאיפוס`, tz: a.tz });
    });
    const cleared = new Set(this.data.notifCleared?.[this.me.tz] ?? []);
    return out.filter((n) => !cleared.has(n.id)).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  }
  notifSeen(): string[] { return this.data.notifSeen?.[this.me.tz] ?? []; }
  unread(): Notif[] { const seen = new Set(this.notifSeen()); return this.notifications().filter((n) => !seen.has(n.id)); }
  /** Empties the bell; only something new shows up there again. */
  clearNotifs() {
    const ids = this.notifications().map((n) => n.id);
    if (!ids.length) return;
    this.update((d) => {
      const tz = this.me.tz;
      (d.notifCleared ??= {})[tz] = [...new Set([...(d.notifCleared[tz] ?? []), ...ids])];
      (d.notifSeen ??= {})[tz] = [...new Set([...(d.notifSeen[tz] ?? []), ...ids])];
    });
  }
  markAllSeen() {
    const ids = this.notifications().map((n) => n.id);
    if (ids.every((id) => this.notifSeen().includes(id))) return;
    this.update((d) => { (d.notifSeen ??= {})[this.me.tz] = ids; });
  }
  private see(id: string) {
    if (!this.notifSeen().includes(id)) this.update((d) => { (d.notifSeen ??= {})[this.me.tz] = [...this.notifSeen(), id]; });
  }
  openNotif(n: Notif) {
    if (n.kind === 'reset') this.setUi({ resetFor: n.tz });
    else if (n.sid !== undefined) this.openStudent(n.sid);
    else if (n.kind === 'removed') this.go('semel', { q: '', grade: null });
    else this.go('home', { q: '', grade: null });
  }
  /** Sends a message to the bell of each teacher named (in the real system also an SMS, if they turned it on). */
  sendMsg(to: string[], text: string) {
    const t = text.trim();
    if (!to.length || !t) return;
    const m: StaffMsg = { id: `msg-${Date.now()}`, date: todayISO(), from: this.me.name, fromTitle: this.titleOf(this.me), to: [...new Set(to)], text: t };
    this.update((d) => { (d.msgs ??= []).push(m); });
    this.toast(m.to.length === 1 ? `ההודעה נשלחה ל${m.to[0]} ותופיע בפעמון.` : `ההודעה נשלחה ל-${m.to.length} מורים ותופיע אצל כל אחד מהם בפעמון.`);
  }

  /** The usual reminder to teachers: the built-in wording, or the one this coordinator saved. */
  defaultReminder() { return `תזכורת: נא להשלים את מילוי תיקי הסמ״ל של התלמידים שלך עד ${fmtDate(PERIOD.deadline)}. תודה!`; }
  reminderText() { return this.data.remindText?.[this.me.tz] || this.defaultReminder(); }
  reminderEdited() { return !!this.data.remindText?.[this.me.tz]; }
  setReminderText(text: string) {
    const t = text.trim();
    this.update((d) => {
      d.remindText ??= {};
      if (!t || t === this.defaultReminder()) delete d.remindText[this.me.tz];
      else d.remindText[this.me.tz] = t;
    });
    this.toast('הנוסח נשמר. מעכשיו זו ההודעה שתופיע בכל תזכורת.');
  }

  /* ---- the students a coordinator chose to keep an eye on ---- */
  attnIds(): number[] { return (this.data.attn?.[this.me.tz] ?? []).filter((i) => this.inSemel(i)); }
  setAttn(sid: number, on: boolean) {
    const st = STUDENTS[sid];
    const put = (yes: boolean) => this.update((d) => {
      const cur = (d.attn ??= {})[this.me.tz] ?? [];
      d.attn[this.me.tz] = yes ? [...cur.filter((i) => i !== sid), sid] : cur.filter((i) => i !== sid);
    });
    put(on);
    if (on) this.toast(`${st.first} ${st.last} נוסף/ה לתלמידים שדורשים תשומת לב.`);
    else this.gone(`${st.first} ${st.last} הוסר/ה מהרשימה.`, () => put(true), `${st.first} ${st.last} חזר/ה לרשימה.`);
  }

  /** On the server: whether this device gets her notifications (each device is turned on by itself). */
  pushHere = false;
  get pushOn() { return SERVER ? this.pushHere : !!this.data.push?.[this.me.tz]; }
  /** while the browser asks for permission and the server registers the device */
  pushBusy = false;
  /** Notifications to the phone (lib/push.ts, server/push.ts) on this device; in the browser-only demo, only the switch. */
  async setPush(on: boolean) {
    if (this.pushBusy) return;
    if (SERVER) {
      this.pushBusy = true;
      this.emit();
      const err = await (on ? enablePush() : disablePush());
      this.pushBusy = false;
      if (!err) this.pushHere = on;
      this.emit();
      if (err) { this.fail(err); return; }
    } else this.update((d) => { (d.push ??= {})[this.me.tz] = on; });
    this.toast(!on ? 'ההתראות לטלפון כבויות. הן ימשיכו להופיע בפעמון.'
      : SERVER ? 'התראות לטלפון פועלות: כל התראה חדשה בפעמון תגיע גם למכשיר הזה. נשלחה עכשיו התראת ניסיון.'
      : 'בגרסה שבדפדפן לא נשלחות התראות. באתר עם השרת הן מגיעות גם לטלפון.', { icon: 'bell', tone: on ? 'ok' : 'info' });
  }
  /** The kinds of notification this person may get, with their names, for choosing which go to the phone. */
  pushKinds(): { kind: Notif['kind']; label: string }[] {
    const all: { kind: Notif['kind']; label: string; mine: boolean }[] = [
      { kind: 'msg', label: 'הודעות ותזכורות שנשלחו אליך', mine: true },
      { kind: 'alert', label: 'התראות מהיגד רגיש', mine: this.is('yoetzet', 'psych', 'hachala', 'matal', 'rakezet') || this.homeClasses().length > 0 },
      { kind: 'added', label: 'תיק חדש למילוי', mine: !this.editsAll },
      { kind: 'removed', label: 'תלמיד/ה יצא/ה מרשימת תיקי סמ״ל', mine: true },
      { kind: 'deadline', label: 'תזכורות לפני מועד המילוי', mine: this.fills },
      { kind: 'reset', label: 'בקשות איפוס סיסמה', mine: this.addsStaff },
    ];
    return all.filter((k) => k.mine).map(({ kind, label }) => ({ kind, label }));
  }
  pushOff(): Notif['kind'][] { return this.data.pushOff?.[this.me.tz] ?? []; }
  setPushKind(kind: Notif['kind'], on: boolean) {
    const tz = this.me.tz;
    this.update((d) => {
      const cur = (d.pushOff ??= {})[tz] ?? [];
      d.pushOff[tz] = on ? cur.filter((k) => k !== kind) : [...new Set([...cur, kind])];
    });
  }
  /** Signing out on purpose (the button): this device also stops getting her notifications. */
  async signOut() {
    if (SERVER && this.pushHere) {
      await disablePush();
      this.pushHere = false;
      void showBell([]);
    }
    this.logout();
  }
  /** a notification tapped on the phone, to open once she is in */
  private tapped: string | null = null;
  /** Opens the notification tapped on the phone (the student's file, when it is about one), and marks it read. */
  private openTapped() {
    const id = this.tapped;
    if (!id || !this.ui.user) return;
    this.tapped = null;
    const n = this.notifications().find((x) => x.id === id);
    if (!n) return;
    this.see(id);
    this.openNotif(n);
  }

  /* ---- the Semel list: who gets a file ---- */
  semelOf(sid: number) { return this.data.semel.find((e) => e.sid === sid); }
  inSemel(sid: number) { return this.data.semel.some((e) => e.sid === sid); }
  listed(ids: number[]) { return ids.filter((i) => this.inSemel(i)); }
  /** The counsellor manages the list for her grade; the inclusion coordinator, the psychologist and the learning-disabilities coordinator for every class. */
  get managesList() { return this.is(...LIST_MANAGERS); }
  /** The classes this user can add students in: every class, the whole grade, or a homeroom teacher's own class. */
  listClasses(): string[] {
    if (this.editsAll) return ALL_CLASSES;
    if (this.managesList) return roleClasses(this.me, 'yoetzet');
    return this.homeClasses();
  }
  /** The classes this user works in, for the class view: every class for the inclusion coordinator, otherwise the grade-wide ones and the assigned ones. */
  viewClasses(): string[] {
    if (this.editsAll) return [...ALL_CLASSES];
    const mine = new Set([
      ...this.listClasses(),
      ...unitsFor(this.me, this.data.assign).flatMap((u) => (u.cls ? [u.cls] : [])),
      ...this.data.assign.filter((a) => a.who === this.me.name).map((a) => a.cls),
    ]);
    return ALL_CLASSES.filter((c) => mine.has(c));
  }
  /** The classes this teacher is homeroom teacher of. */
  homeClasses() { return ALL_CLASSES.filter((c) => this.homeroomOf(c) === this.me.name); }
  canAddToList(sid: number) { return this.listClasses().includes(STUDENTS[sid].cls); }
  /** Whoever can add a student can take one off, with no one's approval: the file can be restored for a year. */
  canRemoveFromList(sid: number) { return this.canAddToList(sid); }
  /** Takes back an addition to the list just made: as if it never happened (no entry in "recently deleted"). */
  private unlist(sids: number[], removed: RemovedEntry[]) {
    this.update((d) => {
      d.semel = d.semel.filter((e) => !sids.includes(e.sid));
      d.removed = [...removed, ...(d.removed ?? []).filter((e) => !sids.includes(e.sid))];
    });
  }
  addToList(sid: number) {
    if (!this.canAddToList(sid) || this.inSemel(sid)) return;
    const st = STUDENTS[sid];
    const was = (this.data.removed ?? []).filter((e) => e.sid === sid);
    this.update((d) => {
      d.semel.push({ sid, by: this.role.name, date: todayISO() });
      d.removed = (d.removed ?? []).filter((e) => e.sid !== sid);
    });
    this.toast(`${st.first} ${st.last} נוסף/ה לרשימת תיקי הסמ״ל. כל המורים של ${st.first} יראו עכשיו את התיק ויוכלו למלא אותו.`,
      { tone: 'info', icon: 'semel', undo: () => this.unlist([sid], was), back: `ההוספה של ${st.first} ${st.last} בוטלה.` });
  }
  /** Several students at once, in one change. */
  addManyToList(sids: number[]) {
    const add = sids.filter((sid) => this.canAddToList(sid) && !this.inSemel(sid));
    if (add.length < 2) { add.forEach((sid) => this.addToList(sid)); return; }
    const was = (this.data.removed ?? []).filter((e) => add.includes(e.sid));
    this.update((d) => {
      d.semel.push(...add.map((sid) => ({ sid, by: this.role.name, date: todayISO() })));
      d.removed = (d.removed ?? []).filter((e) => !add.includes(e.sid));
    });
    this.toast(`${add.length} תלמידים נוספו לרשימת תיקי הסמ״ל. כל המורים שלהם יראו עכשיו את התיקים ויוכלו למלא אותם.`,
      { tone: 'info', icon: 'semel', undo: () => this.unlist(add, was), back: 'ההוספה בוטלה.' });
  }
  /** Takes the student off the list, into "recently deleted". What was filled stays saved. */
  removeFromList(sid: number) {
    const e = this.semelOf(sid);
    if (!e || !this.canRemoveFromList(sid)) return;
    const st = STUDENTS[sid];
    this.update((d) => {
      d.semel = d.semel.filter((x) => x.sid !== sid);
      d.removed = [{ ...e, removedBy: this.role.name, removedOn: todayISO() }, ...(d.removed ?? []).filter((x) => x.sid !== sid)];
    });
    this.gone(`${st.first} ${st.last} הוצא/ה מרשימת תיקי הסמ״ל. מה שכבר מולא נשמר.`,
      () => this.putBack(sid), `${st.first} ${st.last} חזר/ה לרשימה.`);
  }
  /** Files taken off the list in the last year, in the classes this user manages: newest first. */
  recentlyRemoved(): RemovedEntry[] {
    const cutoff = yearBefore(todayISO());
    return (this.data.removed ?? [])
      .filter((e) => e.removedOn > cutoff && !this.inSemel(e.sid) && this.canAddToList(e.sid))
      .sort((a, b) => b.removedOn.localeCompare(a.removedOn));
  }
  removedOf(sid: number) { return this.recentlyRemoved().find((e) => e.sid === sid); }
  /** Puts the student back on the list as before (who added and when), with everything that was filled. */
  restore(sid: number) {
    const st = STUDENTS[sid];
    if (!this.putBack(sid)) return;
    this.toast(`התיק של ${st.first} ${st.last} שוחזר, עם כל מה שכבר מולא. ${st.first} חזר/ה לרשימת תיקי הסמ״ל.`);
  }

  private putBack(sid: number): boolean {
    const e = this.removedOf(sid);
    if (!e) return false;
    this.update((d) => {
      d.semel.push({ sid, by: e.by, date: e.date });
      d.removed = (d.removed ?? []).filter((x) => x.sid !== sid);
    });
    return true;
  }

  /* ---- the archive: files of students who finished ט׳ ---- */
  /**
   * The coordinator, the counsellor and the learning-disabilities coordinator search every closed file.
   * A homeroom teacher sees only the files of students she was homeroom teacher of. Subject teachers don't see the archive.
   */
  get seesWholeArchive() { return this.is(...LIST_MANAGERS, 'rakezet'); }
  /** Whether to show the archive at all: the list managers, and homeroom teachers (now, or of a past class). */
  get seesArchive() { return this.seesWholeArchive || this.is('mechanech') || this.homeClasses().length > 0 || this.archiveFiles().length > 0; }
  archiveFiles(): ArchivedFile[] {
    const all = [...(this.data.graduates ?? []), ...ARCHIVE];
    if (this.seesWholeArchive) return all;
    return all.filter((f) => f.years.some((y) => y.homeroom === this.role.name));
  }

  /* ---- what this teacher fills, per class and per student ---- */
  unitSecs(u: Unit): SectionKey[] { return u.sections ?? this.role.sections; }
  /**
   * A teacher can meet a student in more than one class (homeroom and a subject): they fill the sections of all of them.
   * Only the pages that exist in the student's grade (the mid-ח meeting only in ח׳, and so on).
   */
  secsFor(sid: number): SectionKey[] {
    const us = this.units().filter((u) => u.ids.includes(sid));
    return inFileOrder((us.length ? us : [this.curUnit()]).flatMap((u) => this.unitSecs(u))).filter((x) => appliesTo(x, STUDENTS[sid].cls));
  }
  /** "מורה למתמטיקה" when the teacher meets this student only as a subject teacher; empty in their own role. */
  hatFor(sid: number): string | undefined {
    const us = this.units().filter((u) => u.ids.includes(sid));
    return us.some((u) => !u.as) || !us.length ? undefined : us.map((u) => u.as).join(' ו');
  }
  /** Homeroom teacher of this student (sees parents' details and the other private parts). */
  isHomeroomOf(sid: number) { return this.homeroomOf(STUDENTS[sid].cls) === this.me.name; }
  /** Sees the private pages (family, development, diagnoses, discussions): the homeroom teacher, the counsellor, the coordinators, the psychologist. */
  seesPrivate(sid: number) { return this.is('yoetzet', 'psych', 'hachala', 'matal', 'rakezet') || this.isHomeroomOf(sid); }
  /** The integration teacher sees only her own pages (מבדקי עמי״ת): in the full file and in the class view. */
  get ownPagesOnly() { const rks = rolesOf(this.me); return rks.includes('shiluv') && rks.every((r) => r === 'shiluv' || r === 'morah'); }
  /** The page shows in the full file (and its data in the class view). */
  seesPage(sid: number, sec: SectionKey) {
    if (this.ownPagesOnly) return this.secsFor(sid).includes(sec);
    return !SECTIONS[sec].private || this.seesPrivate(sid);
  }
  /** In the class view: a teacher there only for some students (סל אישי) sees only them. */
  seesInClassView(sid: number) {
    const u = this.units().find((x) => !x.group && x.cls === STUDENTS[sid].cls);
    return !u?.only || u.ids.includes(sid);
  }
  isMine(b: ByEntry) { return byPerson(b) === this.me.name; }
  /** The inclusion coordinator follows the whole file: a page counts as done when anyone completed it. */
  private get person() { return this.editsAllPages ? '*' : this.me.name; }
  progress(sid: number) { return studentProgress(this.rec(sid), STUDENTS[sid], this.roleKey, { secs: this.secsFor(sid), person: this.person }); }
  /** The first page due now that still needs work, where the file opens; undefined when all are done. */
  nextSec(sid: number) { return this.secsFor(sid).find((x) => countsNow(x) && !['done', 'skipped'].includes(this.secState(sid, x))); }
  secState(sid: number, sec: SectionKey) { return sectionState(this.rec(sid), STUDENTS[sid], sec, this.roleKey, this.person); }

  /* ---- the banner from the top ---- */
  private toastId = 0;
  /**
   * Says what happened. The first sentence is the title and the rest goes under it.
   * With `undo` there is a button that puts it back.
   */
  toast(msg: string, o: ToastOpts = {}) {
    const cut = /^(.+?)\.\s+(.+)$/s.exec(msg);
    const sub = cut?.[2];
    // one sentence is a line, without a full stop at its end
    this.showToast({ title: (cut?.[1] ?? msg).replace(/\.$/, ''), sub: sub && !/\.\s/.test(sub) ? sub.replace(/\.$/, '') : sub, ...o });
  }
  private undoneAt = 0;
  /** A page was completed: said only when it doesn't take the place of "ביטול", or of what "ביטול" just did. */
  cheer(msg: string) { if (!this.ui.toast?.undo && Date.now() - this.undoneAt > 1000) this.toast(msg); }
  /** Something the person has to complete or change first. */
  warn(msg: string) { this.toast(msg, { tone: 'warn' }); }
  /** Something went wrong: stays until it is closed. */
  fail(msg: string, o: ToastOpts = {}) { this.toast(msg, { tone: 'bad', stay: true, ...o }); }
  /** Something was removed: in red, with "ביטול" when it can be put back. */
  private gone(msg: string, undo?: () => void, back?: string, o: ToastOpts = {}) { this.toast(msg, { tone: 'bad', icon: 'signOut', undo, back, ...o }); }
  private showToast({ tone = 'ok', ...o }: ToastOpts & { title: string; sub?: string }) {
    this.settle();
    // long enough to read; longer when there is something to press, or when it came by itself
    const read = Math.min(9000, (o.title.length + (o.sub?.length ?? 0)) * 60);
    const toast: Toast = { id: ++this.toastId, tone, icon: TONE_ICON[tone], ms: Math.max(o.undo || o.notif ? 6000 : 3000, read), ...o };
    this.setUi({ toast });
    this.runToast(toast.ms);
  }
  private runToast(ms: number) {
    clearTimeout(this.toastTimer);
    if (!this.ui.toast?.stay) this.toastTimer = setTimeout(() => this.closeToast(), ms);
  }
  /** While the mouse or the keyboard is on the banner it waits. */
  holdToast(on: boolean) {
    if (!this.ui.toast) return;
    if (on) clearTimeout(this.toastTimer); else this.runToast(2500);
  }
  /** What the banner offered to put back can't be put back any more: its files are really deleted. */
  private settle() {
    const t = this.ui.toast;
    t?.files?.forEach((f) => void delFile(f));
    if (t) t.files = undefined;
  }
  closeToast() {
    clearTimeout(this.toastTimer);
    this.settle();
    if (this.ui.toast) this.setUi({ toast: null });
    if (this.incoming.length) this.toastTimer = setTimeout(() => this.nextIncoming(), 450);
  }
  undoToast() {
    const t = this.ui.toast;
    if (!t?.undo) return;
    t.files = undefined;
    this.undoneAt = Date.now();
    t.undo();
    this.toast(t.back ?? 'הפעולה בוטלה.');
  }
  /** Deletes a file taken out of a form, once the banner that can put it back is gone. */
  fileRemoved(name: string, id: string | undefined, undo: () => void) {
    this.gone(`הקובץ ״${stem(name)}״ הוסר.`, undo, 'הקובץ הוחזר.', { icon: 'trash', files: id ? [id] : [] });
  }

  /* ---- something new in the bell while the site is open ---- */
  /** what was in the bell already; null: just signed in, nothing is news yet */
  private bellKnown: Set<string> | null = null;
  private incoming: Notif[] = [];
  watchBell() {
    if (!this.ui.user) return;
    const all = this.notifications();
    const known = this.bellKnown;
    this.bellKnown = new Set([...(known ?? []), ...all.map((n) => n.id)]);
    if (!known) return;
    const seen = new Set(this.notifSeen());
    const news = all.filter((n) => !known.has(n.id) && !seen.has(n.id));
    if (!news.length) return;
    this.incoming.push(...news);
    // what is on the screen now stays its time
    if (!this.ui.toast) this.nextIncoming();
  }
  /** What this person did herself is not news to her. */
  private knowBell() { this.notifications().forEach((n) => this.bellKnown?.add(n.id)); }
  private nextIncoming() {
    if (this.ui.toast || !this.ui.user) return;
    if (this.incoming.length > 2) {
      const n = this.incoming.length;
      this.incoming = [];
      this.showToast({ title: `${n} התראות חדשות`, sub: 'כולן מחכות לך בפעמון', tone: 'info', icon: 'bell', ms: 6000 });
      return;
    }
    const n = this.incoming.shift();
    if (!n) return;
    const look: Record<Notif['kind'], ToastOpts> = {
      alert: { tone: 'bad' }, added: { tone: 'info', icon: 'semel' }, removed: { tone: 'info', icon: 'signOut' },
      deadline: { tone: 'warn', icon: 'clock' }, msg: { tone: 'info', who: n.from }, reset: { tone: 'info', icon: 'lock' },
    };
    this.showToast({ ...(n.from ? { title: n.from, sub: n.text } : { title: n.text, sub: n.sub }), notif: n, ...look[n.kind] });
  }
  /** A press on the banner: opens what it is about (a message is already there in full), or just closes it. */
  pressToast() {
    const n = this.ui.toast?.notif;
    this.closeToast();
    if (!n) return;
    this.see(n.id);
    if (n.kind !== 'msg') this.openNotif(n);
  }
  go(view: View, extra: Partial<Ui> = {}) {
    this.pushing = true;
    this.setUi({ view, resetArm: false, ...extra });
    this.pushing = false;
    window.scrollTo({ top: 0 });
  }

  /* ---- session ---- */
  login(tz: string) {
    const u = this.userByTz(tz);
    if (!u) return;
    this.ui = { ...this.ui, user: tz, auth: { step: 'id', id: '', err: '' }, unit: null, q: '', filter: 'all', sort: 'name', cards: false, cls: null, grade: null };
    this.ui = { ...this.ui, ...this.firstSpot(), resetArm: false };
    // the page was refreshed: back to the screen it was on
    const was = this.trail?.start(this.spot(), SERVER && this.booting);
    this.setUi(was && this.canOpen(was) ? was : {});
    // what is in the bell now is not news; what comes after this is
    this.watchBell();
    window.scrollTo({ top: 0 });
  }
  logout(msg?: string) {
    if (SERVER && !this.ui.user) return;
    // while still signed in: files waiting to be deleted are deleted now
    this.closeToast();
    if (SERVER) {
      // what is still on its way is sent first; only then the session ends and the data is forgotten here
      this.ui.user = null;
      this.emit();
      void this.sync.flush(true).then(() => api('/api/auth/logout', { body: {}, keepalive: true })).finally(() => this.endLocal(msg));
      return;
    }
    this.forgetTab();
    this.setUi({ user: null, view: 'home', unit: null, editTags: false });
    window.scrollTo({ top: 0 });
    if (msg) this.toast(msg, { tone: 'info', icon: 'lock', ms: 9000 });
  }
  setScale(s: number) { this.update((d) => { d.scale = s; }); }
  setTheme(t: 'auto' | 'light' | 'dark') { this.update((d) => { d.theme = t; }); }
  /** The teacher's quick actions on the home page, or undefined when she never changed them (her role's usual ones). */
  myQuick(): string[] | undefined { return this.data.quick?.[this.me.tz]; }
  /** Adds a quick action (at the end) or takes it off; `cur` is what the teacher sees now. */
  toggleQuick(key: string, label: string, cur: string[]) {
    const me = this.me.tz;
    const on = cur.includes(key);
    this.update((d) => { d.quick = { ...d.quick, [me]: on ? cur.filter((x) => x !== key) : [...cur, key] }; });
    this.toast(on ? `״${label}״ הוסר מהפעולות המהירות.` : `״${label}״ נוסף לפעולות המהירות.`, on ? { tone: 'bad', icon: 'signOut' } : {});
  }
  /** The pages the teacher pinned to the top of the student's page list. */
  myPins(): SectionKey[] { return this.data.pins?.[this.me.tz] ?? []; }
  /** Pins a page (at the end of the pinned ones) or unpins it. */
  togglePin(sec: SectionKey) {
    const me = this.me.tz;
    const cur = this.myPins();
    const on = cur.includes(sec);
    const put = (l: SectionKey[]) => this.update((d) => { d.pins = { ...d.pins, [me]: l }; });
    put(on ? cur.filter((x) => x !== sec) : [...cur, sec]);
    const title = `״${SECTIONS[sec].title}״`;
    if (on) this.gone(`${title} הוסר מהנעוצים.`, () => put(cur), `${title} חזר לנעוצים.`);
    else this.toast(`${title} ננעץ למעלה.`);
  }
  helpSeen(id: string) { return (this.data.seenHelp?.[this.me.tz] ?? []).includes(id); }
  setHelpSeen(id: string, seen: boolean) {
    const me = this.me.tz;
    this.update((d) => {
      const l = (d.seenHelp?.[me] ?? []).filter((x) => x !== id);
      d.seenHelp = { ...d.seenHelp, [me]: seen ? [...l, id] : l };
    });
  }

  /* ---- navigation ---- */
  /** Opens a student's file: at the start, or at a section (and a log entry in it, or a place on the page). */
  openStudent(sid: number, sec: SectionKey | null = null, entry: Ui['entry'] = null, focus: string | null = null) {
    const us = this.units();
    if (!this.curUnit().ids.includes(sid)) this.ui.unit = (us.find((u) => u.ids.includes(sid)) ?? us[0]).key;
    // the page is named, not left to "the next one": otherwise filling it would move on in the middle of the work
    this.go('student', { sid, sec: sec ?? this.nextSec(sid) ?? null, entry, focus, q: '', editTags: false });
  }
  /** Any file this person may see: to fill it when it is one of hers, otherwise the full file to read. */
  openFile(sid: number) {
    if (this.fills && this.units().some((u) => u.ids.includes(sid))) this.openStudent(sid);
    else this.go('print', { sid });
  }
  /** The students the search in the top bar looks in: her own, and the classes she sees in the class view. */
  findable(): number[] {
    const mine = new Set(this.units().flatMap((u) => u.ids));
    const cls = new Set(this.viewClasses());
    return STUDENTS.filter((st) => st && (mine.has(st.i) || (cls.has(st.cls) && this.seesInClassView(st.i)))).map((st) => st.i);
  }
  openUnit(key: string) { this.go('unit', { unit: key, q: '', filter: 'all', cls: null }); }

  /* ---- ratings ---- */
  private addBy(r: StudentRecord, d: DomainKey) {
    const by = (r.by[d] ??= []);
    if (!by.some((b) => this.isMine(b))) {
      by.push({ role: this.roleKey, date: todayISO(), name: this.me.name, as: this.hatFor(this.data.recs.indexOf(r)) ?? this.role.short });
    }
  }
  rate(sid: number, d: DomainKey, i: number, v: number) {
    let alerted = false;
    this.update(() => {
      const r = this.rec(sid);
      const cur = (r.cur[d] ??= {});
      if (cur[i] === v) delete cur[i]; else cur[i] = v;
      this.addBy(r, d);
      if (DOMAINS[d].items[i].alert) {
        const val = cur[i];
        if (val !== undefined && val <= 4 && !r.alerts.some((x) => x.d === d)) {
          r.alerts.push({ d, date: todayISO(), by: this.roleKey });
          alerted = true;
        }
        if (val === undefined || val === 5) r.alerts = r.alerts.filter((x) => x.d !== d);
      }
    });
    if (alerted) {
      this.knowBell();
      this.toast(`בגרסה האמיתית נשלחה עכשיו התראה ליועצת השכבה${this.counsellorOf(sid) ? ` (${this.counsellorOf(sid)})` : ''}.`, { tone: 'info', icon: 'bell' });
    }
  }
  copyPrev(sid: number, d: DomainKey) {
    const prev = periodOf(STUDENTS[sid].cls).prev;
    if (!prev) return;
    const added: [number, number][] = [];
    let signed = false;
    this.update(() => {
      const r = this.rec(sid);
      const cur = (r.cur[d] ??= {});
      Object.entries(r.prev[d] ?? {}).forEach(([i, v]) => { if (cur[+i] === undefined) { cur[+i] = v; added.push([+i, v]); } });
      signed = !(r.by[d] ?? []).some((b) => this.isMine(b));
      this.addBy(r, d);
    });
    const undo = () => this.update(() => {
      const r = this.rec(sid);
      // only what was copied, and not what was rated differently since
      added.forEach(([i, v]) => { if (r.cur[d]?.[i] === v) delete r.cur[d]![i]; });
      if (signed) r.by[d] = (r.by[d] ?? []).filter((b) => !this.isMine(b));
    });
    this.toast(`${added.length === 1 ? 'הועתק דירוג אחד' : `הועתקו ${added.length} דירוגים`} מ-${prev}. עברו עליהם ושנו מה שהשתנה.`,
      { tone: 'info', ...(added.length ? { undo, back: 'הדירוגים שהועתקו הוסרו.' } : {}) });
  }
  confirmRatings(sid: number, d: DomainKey) {
    this.update(() => this.addBy(this.rec(sid), d));
    this.toast('אושר. שמך נוסף לרשימת הממלאים.');
  }
  forceFill(sid: number, d: DomainKey) { this.update(() => { this.rec(sid).force[d] = true; }); }
  setNote(sid: number, d: DomainKey, i: number, text: string) {
    this.update(() => { const r = this.rec(sid); (r.notes[d] ??= {})[i] = text; });
  }

  /* ---- form pages ---- */
  setField(sid: number, sec: FormSectionKey, k: string, v: string) { this.update(() => { this.rec(sid).form[sec][k] = v; }); }
  /** A preset button: several fields at once. */
  setFields(sid: number, sec: FormSectionKey, vals: FormValues) { this.update(() => { Object.assign(this.rec(sid).form[sec], vals); }); }
  /** What a signature field keeps: who, in which role, and when. */
  signature(sid: number) { return `${this.role.name} · ${this.hatFor(sid) ?? this.role.short} · ${fmtDate(new Date())}`; }

  /* ---- log pages: diagnoses, interventions, discussions, files ---- */
  private entry(sid: number, sec: ListSectionKey, id: string) { return this.rec(sid).lists[sec].find((e) => e.id === id); }
  /** Adds an empty entry (dated today where the page has a date) and returns its id. */
  addEntry(sid: number, sec: ListSectionKey, v: FormValues = {}): string {
    const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    const dk = LISTS[sec].dateKey;
    this.update(() => {
      const r = this.rec(sid);
      r.lists[sec].push({ id, by: this.role.name, date: todayISO(), v: { ...(dk && { [dk]: todayISO() }), ...v } });
      delete r.none[sec];
    });
    return id;
  }
  setEntry(sid: number, sec: ListSectionKey, id: string, k: string, v: string) {
    this.update(() => { const e = this.entry(sid, sec, id); if (e) e.v[k] = v; });
  }
  setEntryFields(sid: number, sec: ListSectionKey, id: string, vals: FormValues) {
    this.update(() => { const e = this.entry(sid, sec, id); if (e) Object.assign(e.v, vals); });
  }
  delEntry(sid: number, sec: ListSectionKey, id: string) {
    const e = this.entry(sid, sec, id);
    if (!e) return;
    const at = this.rec(sid).lists[sec].indexOf(e);
    this.update(() => { const r = this.rec(sid); r.lists[sec] = r.lists[sec].filter((x) => x.id !== id); });
    const what = sec === 'files' ? 'הקובץ' : 'הרישום';
    this.gone(`${what} נמחק.`, () => this.update(() => { const l = this.rec(sid).lists[sec]; if (!l.some((x) => x.id === id)) l.splice(at, 0, e); }), `${what} הוחזר.`,
      { icon: 'trash', files: fileKeys(sec).map((k) => e.v[`${k}_id`]).filter((f): f is string => !!f) });
  }

  /* ---- files in the student's folder (scans and uploads) ---- */
  /** the last saved file is only in memory (the browser won't store files) */
  memOnly = false;
  /** Saves the file and returns the fields that point at it (name, id, size), to set on the entry. `memOnly`: it couldn't be stored, so a warning was shown. */
  async saveFile(k: string, f: File, sid: number, sec: ListSectionKey = 'files'): Promise<FormValues | null> {
    try {
      const { id, kept } = await putFile(f, { sid, sec });
      this.memOnly = !kept;
      keepThumb(id, f.name, f);
      if (!kept) this.warn(`״${stem(f.name)}״ צורף, אבל לא נשמר. הדפדפן הזה לא שומר קבצים (אולי גלישה פרטית). הקובץ יישאר רק עד סגירת הדף.`);
      return { [k]: f.name, [`${k}_id`]: id, [`${k}_sz`]: String(f.size) };
    } catch {
      this.fail(SERVER ? `לא הצלחנו להעלות את ״${stem(f.name)}״ לשרת. בדקו את החיבור לאינטרנט ונסו שוב.` : `לא הצלחנו לקרוא את ״${stem(f.name)}״. נסו שוב.`);
      return null;
    }
  }
  /** New entries, one per file; returns the id of the last one (to open it). */
  async addFiles(sid: number, sec: ListSectionKey, k: string, fs: File[]): Promise<string | null> {
    let last: string | null = null;
    for (const f of fs) {
      const v = await this.saveFile(k, f, sid, sec);
      if (v) last = this.addEntry(sid, sec, v);
    }
    const n = fs.length;
    if (last && !this.memOnly) this.toast(n === 1 ? `הקובץ נשמר בתיק של ${STUDENTS[sid].first}.` : `${n} קבצים נשמרו בתיק של ${STUDENTS[sid].first}.`);
    return last;
  }
  setNone(sid: number, sec: ListSectionKey, on: boolean) { this.update(() => { const r = this.rec(sid); if (on) r.none[sec] = true; else delete r.none[sec]; }); }

  /* ---- page 5: hobbies and conversations ---- */
  setHobbyText(sid: number, v: string) { this.update(() => { this.rec(sid).form.hobbies.text = v; }); }
  toggleTag(sid: number, t: string) {
    this.update(() => {
      const h = this.rec(sid).form.hobbies;
      const tags = h.tags ?? [];
      h.tags = tags.includes(t) ? tags.filter((x) => x !== t) : [...tags, t];
    });
  }
  myTags(): string[] { return this.data.myTags[this.me.tz] ?? []; }
  addCustomTag(sid: number, raw: string): boolean {
    const t = raw.trim();
    if (!t) { this.warn('כתבו את התחביב או הכישור.'); return false; }
    this.update((d) => {
      const mine = (d.myTags[this.me.tz] ??= []);
      if (!BASE_TAGS.includes(t) && !mine.includes(t)) mine.push(t);
      const h = this.rec(sid).form.hobbies;
      h.tags = h.tags ?? [];
      if (!h.tags.includes(t)) h.tags.push(t);
    });
    this.toast(`״${t}״ סומן ונוסף לרשימה שלך. הוא יופיע רק לך, בכל התלמידים שלך.`);
    return true;
  }
  removeMyTag(t: string) {
    const me = this.me.tz;
    const at = this.myTags().indexOf(t);
    this.update((d) => { d.myTags[me] = (d.myTags[me] ?? []).filter((x) => x !== t); });
    if (!this.myTags().length) this.setUi({ editTags: false });
    this.gone(`״${t}״ הוסר מהרשימה שלך. תלמידים שכבר סומן אצלם לא השתנו.`,
      () => this.update((d) => { const l = (d.myTags[me] ??= []); if (!l.includes(t)) l.splice(Math.max(at, 0), 0, t); }), `״${t}״ חזר לרשימה שלך.`);
  }
  addConvo(sid: number, kind: 'student' | 'parents', date: string, text: string): boolean {
    if (!text.trim()) { this.warn('כתבו מה סוכם בשיחה. ואז לחצו על ה-+.'); return false; }
    // a conversation is recorded after it happened: no date later than today
    if (date > todayISO()) { this.warn('תאריך השיחה לא יכול להיות אחרי היום. בחרו את היום שבו השיחה התקיימה.'); return false; }
    this.update(() => {
      const list = this.rec(sid).convos[kind];
      list.push({ date: date || todayISO(), text: text.trim() });
      list.sort((x, y) => x.date.localeCompare(y.date));
    });
    return true;
  }
  /** Found again by its text: the list may have changed (someone else's update) while the question was open. */
  delConvo(sid: number, kind: 'student' | 'parents', c: ConvoDraft) {
    const at = this.rec(sid).convos[kind].findIndex((x) => x.date === c.date && x.text === c.text);
    if (at < 0) return;
    this.update(() => { this.rec(sid).convos[kind].splice(at, 1); });
    this.gone('השיחה נמחקה.', () => this.update(() => {
      const list = this.rec(sid).convos[kind];
      list.splice(at, 0, { date: c.date, text: c.text });
      list.sort((x, y) => x.date.localeCompare(y.date));
    }), 'השיחה הוחזרה.', { icon: 'trash' });
  }

  /* ---- page 9: opening page ---- */
  setOpening(sid: number, d: DomainKey, v: boolean) {
    this.update(() => { const o = this.rec(sid).opening; if (o[d] === v) delete o[d]; else o[d] = v; });
  }
  setAllOpening(sid: number, yes: boolean) {
    const was = { ...this.rec(sid).opening };
    this.update(() => { const o = this.rec(sid).opening; DOMAIN_ORDER.forEach((d) => { if (yes) o[d] = true; else delete o[d]; }); });
    const undo = () => this.update(() => { this.rec(sid).opening = was; });
    if (yes) this.toast('כל התחומים סומנו ״כן״. אפשר לשנות כל סעיף בנפרד.', { tone: 'info', undo, back: 'הסימון הקודם חזר.' });
    else if (Object.keys(was).length) this.gone('כל הסימונים נוקו.', undo, 'הסימון הקודם חזר.');
  }

  /* ---- page 20: strengths ---- */
  setStrength(sid: number, k: 's' | 'w', v: string) { this.update(() => { this.rec(sid).strengths[k] = v; }); }
  /** A new draft would replace text that is there now and is different from it. */
  redraftReplaces(sid: number) {
    const now = this.rec(sid).strengths, next = draftStrengths(this.rec(sid));
    return !!(now.s.trim() || now.w.trim()) && (next.s !== now.s || next.w !== now.w);
  }
  redraft(sid: number) {
    const r = this.rec(sid);
    const next = draftStrengths(r);
    const was = r.strengths;
    const same = next.s === r.strengths.s && next.w === r.strengths.w;
    // nothing to replace: an approved page stays approved
    if (!same) this.update(() => { r.strengths = next; });
    if (same) this.toast('הטיוטה כבר מעודכנת. היא תואמת לדירוגים הנוכחיים של כל המורים.');
    else this.toast('הטיוטה הוכנה מחדש מהדירוגים הנוכחיים.', { tone: 'info', undo: () => this.update(() => { this.rec(sid).strengths = was; }), back: 'הטיוטה הקודמת חזרה.' });
  }
  /** Take a domain out of the draft, or put it back, without touching the teacher's other edits. */
  toggleStrengthDomain(sid: number, d: DomainKey, kind: 's' | 'w') {
    const r = this.rec(sid);
    const was = clone(r.strengths);
    const ex = r.strengths.exclude ?? [];
    const removing = !ex.includes(d);
    const title = DOMAINS[d].title;
    this.update(() => {
      r.strengths.exclude = removing ? [...ex, d] : ex.filter((x) => x !== d);
      const lines = r.strengths[kind].split('\n').filter((l) => l.trim() !== '');
      const isLine = (l: string) => l === `• ${title}` || l.startsWith(`• ${title}:`);
      if (removing) {
        r.strengths[kind] = lines.filter((l) => !isLine(l)).join('\n');
      } else if (!lines.some(isLine)) {
        // put it back in its usual place: before the first line of a domain that comes after it
        const a = analyze(r);
        const order = (kind === 's' ? a.strong : a.weak).map((x) => x.d);
        const later = order.slice(order.indexOf(d) + 1).map((x) => DOMAINS[x].title);
        const at = lines.findIndex((l) => later.some((t) => l === `• ${t}` || l.startsWith(`• ${t}:`)));
        lines.splice(at === -1 ? lines.length : at, 0, draftLine(r, d, kind));
        r.strengths[kind] = lines.join('\n');
      }
      r.strengths.ok = false;
    });
    if (removing) this.gone(`״${title}״ הוצא מהטיוטה.`, () => this.update(() => { this.rec(sid).strengths = was; }), `״${title}״ הוחזר לטיוטה.`);
    else this.toast(`״${title}״ הוחזר לטיוטה.`);
  }
  approveStrengths(sid: number) { this.update(() => { this.rec(sid).strengths.ok = true; }); this.toast('העמוד אושר ונשמר.'); }

  /**
   * Everyone with pages to fill in this student's file: the teachers assigned to the class and to the student's groups,
   * the learning-disabilities coordinator and the counsellor. (The inclusion coordinator can edit everything, but isn't asked to.)
   */
  fillersOf(sid: number): { name: string; rk: RoleKey; secs: SectionKey[]; hat?: HatKey }[] {
    const st = STUDENTS[sid];
    const out: { name: string; rk: RoleKey; secs: SectionKey[]; hat?: HatKey }[] = [];
    this.data.assign.forEach((a) => {
      const h = HATS[a.hat];
      if (a.cls !== st.cls || (h.group && !h.group.of(st))) return;
      out.push({ name: a.who, rk: this.userByName(a.who)?.role ?? 'morah', secs: h.sections, hat: a.hat });
    });
    this.data.users
      .forEach((u) => (['matal', 'yoetzet'] as RoleKey[]).forEach((rk) => {
        if (roleClasses(u, rk).includes(st.cls)) out.push({ name: u.name, rk, secs: ROLES[rk].sections });
      }));
    return out;
  }

  /* ---- assigning teachers (the inclusion coordinator and the grade coordinator) ---- */
  assigned(cls: string, hat: HatKey) { return assignedIn(this.data.assign, cls, hat); }
  homeroomOf(cls: string) { return this.assigned(cls, 'homeroom'); }
  /** "מתמטיקה · הקבצה א׳ ב-ח׳2", "מחנך/ת ח׳4", "מורת שילוב ב-ח׳1" */
  slotName(cls: string, hat: HatKey) {
    if (HATS[hat].group) return `${groupName(hat)} ב-${cls}`;
    if (hat === 'homeroom') return `מחנך/ת ${cls}`;
    return `${HATS[hat].as} ב-${cls}`;
  }
  /** The assignments of one person. */
  assignsOf(name: string) { return this.data.assign.filter((a) => a.who === name); }
  /** A homeroom teacher's role follows her homeroom class: a teacher given one becomes מחנך/ת, one left with none becomes a subject teacher. */
  private fixRoles(d: Persisted) {
    d.users.forEach((u) => {
      const home = d.assign.some((a) => a.who === u.name && a.hat === 'homeroom');
      const rks = rolesOf(u);
      if (home && rks.includes('morah') && !rks.includes('mechanech')) setRoles(u, [...rks.filter((r) => r !== 'morah'), 'mechanech']);
      if (!home && rks.includes('mechanech')) setRoles(u, rks.length > 1 ? rks.filter((r) => r !== 'mechanech') : ['morah']);
    });
  }
  setAssign(cls: string, hat: HatKey, who: string) {
    const was = this.assigned(cls, hat);
    if (was === who || !this.managesStaff) return;
    this.update((d) => {
      d.assign = d.assign.filter((a) => !(a.cls === cls && a.hat === hat));
      if (who) d.assign.push({ cls, hat, who });
      this.fixRoles(d);
    });
    const what = this.slotName(cls, hat);
    this.toast(who
      ? `${who} שובץ/ה: ${what}${was ? `, במקום ${was}` : ''}. בגרסה האמיתית ${who} מקבל/ת הודעה, והתיקים מופיעים אצלו/ה מיד.${was ? ` ${was} כבר לא רואה אותם, ומה שמילא/ה נשאר בתיק.` : ''}`
      : `השיבוץ בוטל: ${what}. אף אחד/ת לא ממלא/ת עכשיו את הפרקים האלה.`);
  }
  /**
   * A teacher who left or was replaced: everything she was assigned (and her grade-wide role, if she had one) passes to another teacher.
   * What she filled stays in the files, under her name.
   */
  replacePerson(from: string, to: string) {
    const old = this.userByName(from);
    const next = this.userByName(to);
    if (!old || !next || from === to || !this.managesStaff) return;
    const n = this.assignsOf(from).length;
    const gradeRole = rolesOf(old).find((r) => GRADE_ROLES.includes(r)) ?? null;
    if (gradeRole === 'hachala' || (gradeRole && !this.addsStaff)) return;
    this.update((d) => { this.handOver(d, from, to, gradeRole); this.fixRoles(d); });
    this.toast(`${to} מחליף/ה את ${from}${gradeRole ? ` כ${ROLE_LABEL[gradeRole]}` : ''}${n === 1 ? ' בשיבוץ אחד' : n ? ` ב-${n} שיבוצים` : ''}. מה ש${from} כבר מילא/ה נשאר בתיקים בשמו/ה.`);
  }
  /** Everything `from` is assigned (and her grade-wide role, if any) passes to `to`, in the data being changed. */
  private handOver(d: Persisted, from: string, to: string, gradeRole: RoleKey | null) {
    d.assign = d.assign.filter((a) => !(a.who === from && d.assign.some((x) => x.who === to && x.cls === a.cls && x.hat === a.hat)))
      .map((a) => (a.who === from ? { ...a, who: to } : a));
    const u = d.users.find((x) => x.name === to)!;
    const o = d.users.find((x) => x.name === from)!;
    if (gradeRole) {
      // a per-grade role: the grades she covered go with it
      if (PER_GRADE.includes(gradeRole)) u.grades = { ...u.grades, [gradeRole]: [...new Set([...gradesOf(u, gradeRole), ...gradesOf(o, gradeRole)])] };
      setRoles(u, [...rolesOf(u), gradeRole]);
      const left = rolesOf(o).filter((r) => r !== gradeRole);
      setRoles(o, left.length ? left : ['morah']);
      if (o.grades) { delete o.grades[gradeRole]; if (!Object.keys(o.grades).length) delete o.grades; }
    }
    // the new teacher does the old one's job: a shiluv teacher's classes go to someone who is now the shiluv teacher
    else if (u.role === 'morah' && !u.also?.length && !hasRole(o, 'mechanech')) setRoles(u, rolesOf(o));
  }
  /** Changes a teacher's mobile number. Returns an error to show, or null. */
  setPhone(tz: string, value: string): string | null {
    if (!this.addsStaff) return 'רק רכזת ההכלה משנה מספרי טלפון.';
    const u = this.userByTz(tz);
    if (!u) return 'המורה כבר לא במאגר.';
    const phone = value.replace(/\D/g, '');
    if (!/^05\d{8}$/.test(phone)) return 'מספר הטלפון הנייד לא תקין: 10 ספרות שמתחילות ב-05.';
    if (phone !== u.phone) this.update((d) => { d.users.find((x) => x.tz === tz)!.phone = phone; });
    this.toast(`מספר הטלפון של ${u.name} נשמר.`);
    return null;
  }
  /** Why this person can't be taken off the staff, or null. */
  cantRemove(name: string): string | null {
    const u = this.userByName(name);
    if (!this.addsStaff) return 'רק רכזת ההכלה מסירה מורים מהמאגר.';
    if (!u) return 'המורה כבר לא במאגר.';
    if (u.tz === this.me.tz) return 'אי אפשר להסיר את עצמך מהמאגר.';
    if (hasRole(u, 'hachala') && this.holders('hachala').length < 2) return 'זו רכזת ההכלה היחידה. קודם מוסיפים רכזת הכלה נוספת.';
    return null;
  }
  /**
   * Takes a teacher off the staff: she can no longer sign in (on the server her password goes too).
   * Her places pass to `to`, with her grade-wide role (the counsellor, the grade coordinator); without `to` they are left empty.
   * What she filled stays in the files, under her name. Returns an error to show, or null.
   */
  removeUser(name: string, to: string | null): string | null {
    const bad = this.cantRemove(name);
    if (bad) return bad;
    const o = this.userByName(name)!;
    const next = to ? this.userByName(to) : undefined;
    if (to && (!next || to === name)) return 'בחרו מהמאגר את מי שמקבל/ת את השיבוצים.';
    const n = this.assignsOf(name).length;
    // the inclusion coordinator's role isn't handed over here: the others still have it
    const gradeRole = rolesOf(o).find((r) => GRADE_ROLES.includes(r) && r !== 'hachala') ?? null;
    this.update((d) => {
      if (next) this.handOver(d, name, next.name, gradeRole);
      d.assign = d.assign.filter((a) => a.who !== name);
      d.users = d.users.filter((u) => u.name !== name);
      this.fixRoles(d);
    });
    const m = !!o.male;
    const his = m ? 'שלו' : 'שלה';
    const places = n === 1 ? `השיבוץ ${his}` : n ? `${n} השיבוצים ${his}` : '';
    const moved = n === 1 ? (next ? `עבר ל${next.name}` : 'נשאר ריק') : (next ? `עברו ל${next.name}` : 'נשארו ריקים');
    this.toast(`${name} ${m ? 'הוסר' : 'הוסרה'} מהמאגר ולא ${m ? 'יכול' : 'יכולה'} להיכנס יותר.${places ? ` ${places} ${moved}.` : ''}${gradeRole && !next ? ` ${gradesOf(o, gradeRole).length ? gradesLabel(gradesOf(o, gradeRole)) : 'השכבה'} בלי ${ROLE_LABEL[gradeRole]} עד שמשבצים מישהי.` : ''} מה ש${o.first} ${m ? 'מילא' : 'מילאה'} נשאר בתיקים.`, { tone: 'bad', icon: 'signOut' });
    return null;
  }
  /**
   * Hands a grade-wide role to another person, in place of `from` (or as one more, without `from`).
   * A per-grade role (the grade coordinator, the counsellor) is handed over in one grade: `from` keeps her other grades.
   * The one who had it stays on the staff, as a teacher.
   */
  setGradeRole(rk: RoleKey, from: string | null, to: string, grade?: string) {
    if (!this.addsStaff || !GRADE_ROLES.includes(rk) || from === to || from === this.me.name) return;
    const per = PER_GRADE.includes(rk);
    if (per && !grade) return;
    const u = this.userByName(to);
    if (!u || hasRole(u, 'hachala') || (per ? gradesOf(u, rk).includes(grade!) : hasRole(u, rk))) return;
    this.update((d) => {
      const o = from ? d.users.find((x) => x.name === from) : undefined;
      const t = d.users.find((x) => x.name === to)!;
      if (per) {
        if (o && hasRole(o, rk)) {
          const left = gradesOf(o, rk).filter((g) => g !== grade);
          if (left.length) o.grades = { ...o.grades, [rk]: left };
          else { const rest = rolesOf(o).filter((r) => r !== rk); setRoles(o, rest.length ? rest : ['morah']); if (o.grades) { delete o.grades[rk]; if (!Object.keys(o.grades).length) delete o.grades; } }
        }
        t.grades = { ...t.grades, [rk]: GRADE_ORDER.filter((g) => g === grade || gradesOf(t, rk).includes(g)) };
      } else if (o && hasRole(o, rk)) { const left = rolesOf(o).filter((r) => r !== rk); setRoles(o, left.length ? left : ['morah']); }
      // she keeps what she did until now (her classes stay hers), with the grade-wide role on top
      setRoles(t, [...rolesOf(t), rk]);
      this.fixRoles(d);
    });
    const what = per ? `${ROLE_LABEL[rk]} של שכבת ${grade}` : ROLE_LABEL[rk];
    this.toast(`${to} עכשיו ${what}${from ? ` במקום ${from}` : ''}. בגרסה האמיתית ${u.first} מקבל/ת הודעה עם קישור למערכת.`);
  }
  /**
   * Adds a teacher who isn't in the system yet, and assigns her where she was needed (if added from a class).
   * Returns an error to show, or null.
   */
  addUser(f: { first: string; last: string; tz: string; phone: string; mail?: string; roles: RoleKey[]; male: boolean; grades?: string[] }, slot?: { cls: string; hat: HatKey }): string | null {
    if (!this.addsStaff) return 'רק רכזת ההכלה יכולה להוסיף מורים למערכת.';
    const first = f.first.trim(), last = f.last.trim();
    const name = `${first} ${last}`;
    const tz = f.tz.replace(/\D/g, '');
    const phone = f.phone.replace(/\D/g, '');
    if (!first || !last) return 'כתבו שם פרטי ושם משפחה.';
    if (this.userByName(name)) return `כבר יש במערכת מורה בשם ${name}. אם זו אותה מורה, בחרו אותה מהרשימה. אם לא, הוסיפו משהו שיבדיל (למשל אות של שם אמצעי).`;
    if (!validId(tz)) return 'מספר תעודת הזהות לא תקין. בדקו שהקלדתם את כל 9 הספרות, כולל ספרת הביקורת.';
    const tz9 = tz.padStart(9, '0');
    if (this.userByTz(tz9)) return `תעודת הזהות הזו כבר רשומה במערכת, על שם ${this.userByTz(tz9)!.name}.`;
    if (!/^05\d{8}$/.test(phone)) return `מספר הטלפון הנייד לא תקין: 10 ספרות שמתחילות ב-05.${SERVER ? '' : ' אליו נשלח קוד הכניסה.'}`;
    const mail = (f.mail ?? '').trim().toLowerCase();
    if (mail && !cleanMail(mail)) return 'כתובת הדוא״ל לא תקינה. למשל: dana@school.org.il';
    if (!f.roles.length) return 'בחרו לפחות תפקיד אחד.';
    const per = f.roles.filter((r) => PER_GRADE.includes(r));
    const gs = GRADE_ORDER.filter((g) => f.grades?.includes(g));
    if (per.length && !gs.length) return `בחרו את השכבה של ${per.map((r) => ROLE_LABEL[r]).join(' ושל ')}.`;
    // added to a class's place: she also has the role of that place (a homeroom teacher, an integration teacher)
    const slotRole = slot && HATS[slot.hat].role;
    const roles = slotRole && !f.roles.includes(slotRole) ? [...f.roles.filter((r) => r !== 'morah'), slotRole] : f.roles;
    this.update((d) => {
      const u: User = { tz: tz9, name, first, role: 'morah', phone, ...(mail && { mail }), ...(f.male && { male: true }), addedBy: this.me.name, addedOn: todayISO() };
      setRoles(u, roles);
      if (per.length) u.grades = Object.fromEntries(per.map((r) => [r, gs]));
      d.users.push(u);
      if (slot) {
        d.assign = d.assign.filter((a) => !(a.cls === slot.cls && a.hat === slot.hat));
        d.assign.push({ ...slot, who: name });
      }
      this.fixRoles(d);
    });
    this.toast(`${name} נוסף/ה למערכת${slot ? ` ושובץ/ה: ${this.slotName(slot.cls, slot.hat)}` : ''}. ${SERVER
      ? `כדי להיכנס, ${first} צריך/ה סיסמה זמנית ממך.`
      : `בגרסה האמיתית ${first} מקבל/ת SMS עם קישור, ונכנס/ת עם תעודת הזהות וקוד חד-פעמי.`}`);
    return null;
  }

  /**
   * What taking in these teachers from an Excel file changes (the preview); `save`: and takes them in.
   * Saved as a change to the staff list and the assignments, which the server lets only the inclusion coordinator make.
   * `replace`: the homeroom conflicts she chose to go ahead with (the others leave the assignment as it is).
   */
  importTeachers(rows: TeacherRow[], save: boolean, replace?: Set<string>): TeacherSummary | string {
    if (!this.addsStaff) return 'רק רכזת ההכלה מוסיפה מורים למערכת.';
    const plan = planTeachers(rows, { users: this.data.users, assign: this.data.assign, classes: ALL_CLASSES, me: this.me.name, today: todayISO(), replace });
    if (save && (plan.added.length || plan.updated.length)) {
      this.update((d) => { d.users = plan.users; d.assign = plan.assign; this.fixRoles(d); });
    }
    const { users: _u, assign: _a, ...rest } = plan;
    return rest;
  }

  /* ---- the school year: everyone moves up a grade on 1.7 ---- */
  get school(): School { return this.data.school ?? BASE_SCHOOL; }
  /** Puts the school year and the details from Mashov in place (every student's class and details). */
  private applySchool() { applySchool(this.school, this.data.pupils); }

  /* ---- students from Mashov ---- */
  /** Only the inclusion coordinator uploads the files from Mashov. */
  get importsPupils() { return this.is('hachala'); }
  /** How many students' details came from Mashov, and the last upload. */
  get pupilsInfo() {
    const all = Object.values(this.data.pupils ?? {});
    return { n: all.length, last: all.reduce((m, p) => (p.at > m ? p.at : m), '') };
  }
  /**
   * What taking in these rows from Mashov changes (the preview); `save`: and takes them in.
   * Returns what changed, or an error to show. On the server, the server works it out again on its own data and saves it.
   */
  async importPupils(rows: PupilRow[], save: boolean): Promise<PlanSummary | string> {
    if (!this.importsPupils) return 'רק רכזת ההכלה קולטת תלמידים ממשוב.';
    if (SERVER) {
      await this.sync.flush();
      const r = await api<PlanSummary>('/api/students/import', { body: { rows, save } });
      if (!r.ok) return r.error;
      if (save) await this.enter(false);
      return r.data;
    }
    const plan = planImport(rows, { students: STUDENTS, pupils: this.data.pupils ?? {}, school: this.school, today: todayISO() });
    if (save && (plan.added.length || plan.updated.length)) {
      this.update((d) => {
        d.pupils = plan.pupils;
        d.school = { ...this.school, classes: plan.classes };
        applySchool(d.school, d.pupils);
        // an empty file for each new student
        while (d.recs.length < STUDENTS.length) d.recs.push(emptyRec());
      });
    }
    return summary(plan);
  }
  /* ---- the filling deadline: the date every teacher hands in the files by ---- */
  /** Only the inclusion coordinator sets it (the server refuses anyone else's change to the school). */
  get setsDeadline() { return this.is('hachala'); }
  /** "2026-12-31" */
  deadlineISO() { const d = PERIOD.deadline; return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
  /** She set a date of her own (not the usual 31.12). */
  deadlineCustom() { return !!this.school.deadline; }
  /** The dates she may choose: from today to the end of the school year (31.8). */
  deadlineRange() { return { min: todayISO(), max: `${this.school.year + 1}-08-31` }; }
  /** The message to teachers about a new date. */
  deadlineMsg(iso: string) { return `מועד המילוי של תיקי הסמ״ל השתנה: יש להשלים את מילוי התיקים עד ${fmtDate(iso)}. תודה!`; }
  /** A new date for everyone (null: back to the usual 31.12 of the school year); `notify`: the teachers to tell about it, in their bell. */
  setDeadline(iso: string | null, notify: string[] = []) {
    if (!this.setsDeadline) return;
    const { min, max } = this.deadlineRange();
    if (iso && (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || iso < min || iso > max)) { this.warn(`בחרו תאריך בין ${fmtDate(min)} ל-${fmtDate(max)}.`); return; }
    const to = [...new Set(notify)];
    this.update((d) => {
      const sc: School = { ...this.school };
      if (iso && iso !== `${sc.year}-12-31`) sc.deadline = iso; else delete sc.deadline;
      d.school = sc;
      applySchool(sc, d.pupils);
      if (to.length) (d.msgs ??= []).push({ id: `msg-${Date.now()}`, date: todayISO(), from: this.me.name, fromTitle: this.titleOf(this.me), to, text: this.deadlineMsg(this.deadlineISO()) });
    });
    this.knowBell();
    const sent = !to.length ? '' : to.length === 1 ? ` ההודעה נשלחה ל${to[0]}.` : ` ההודעה נשלחה ל-${to.length} מורים.`;
    this.toast(`מועד המילוי עודכן: כל המורים צריכים להגיש את התיקים עד ${fmtDate(PERIOD.deadline)}.${sent}`);
  }
  /** "תשפ״ז" */
  get yearLabel() { return yearLabel(this.school.year); }
  /** The date of the next move up (ISO): 1.7 at the end of this school year. */
  get nextRollover() { return `${this.school.year + 1}-07-01`; }
  /** Runs the move up for every 1.7 that has passed (the app may not have been opened on the day). */
  catchUp() {
    // on the server the move up changes every file, so only the inclusion coordinator's browser runs it (the server checks)
    if (SERVER && (!this.ui.user || !this.is('hachala'))) return;
    let n = 0;
    while (todayISO() >= this.nextRollover && n++ < 10) this.rollover(true);
  }
  /**
   * The end of the school year:
   * - students finishing ט׳: their files close and go to the archive, and they leave the Semel list;
   * - everyone else moves up a grade, in the same class number (ז׳3 → ח׳3), with a new year of ratings in the file;
   * - teachers move up with their classes: ז׳ teachers to ח׳, ח׳ teachers to ט׳; ט׳ teachers are free;
   * - the ז׳ classes stay, empty, for the new ז׳ students: they need new teachers.
   */
  rollover(auto: boolean) {
    const sc = this.school;
    const year = yearLabel(sc.year);
    const closed = `${sc.year + 1}-06-30`;
    const gone = STUDENTS.filter((st) => gradeOf(st.cls) === 'ט׳');
    const moving = STUDENTS.filter((st) => st.cls && gradeOf(st.cls) !== 'ט׳');
    const zClasses = sc.classes.filter((c) => gradeOf(c) === 'ז׳');
    const holderName = (rk: RoleKey) => this.holder(rk)?.name ?? '';
    const gradeHolder = (rk: RoleKey, g: string) => this.gradeHolders(rk, g).map((u) => u.name).join(', ');
    let archived = 0;
    this.update((d) => {
      // this year, in everyone's history
      const past = (d.past ??= {});
      STUDENTS.filter((st) => st.cls).forEach((st) => {
        (past[st.i] ??= []).push({ grade: gradeOf(st.cls) as Grade, year, cls: st.cls, homeroom: assignedIn(d.assign, st.cls, 'homeroom') });
      });
      // finished ט׳: the file closes (only students who had a Semel file)
      const files = gone.filter((st) => d.semel.some((e) => e.sid === st.i)).map((st): ArchivedFile => {
        const r = d.recs[st.i];
        const a = analyze(r);
        const diag = r.lists.diagnoses[r.lists.diagnoses.length - 1]?.v.type;
        const recs = (r.form.tzabamT.recs ?? '').split('|').filter(Boolean);
        return {
          key: `g${st.i}-${sc.year}`, first: st.first, last: st.last, id: st.id, birth: st.birth, city: st.city,
          years: past[st.i] ?? [], grad: year, counsellor: gradeHolder('yoetzet', 'ט׳'), matal: holderName('matal'),
          weak: a.weak.map((x) => x.d), strong: a.strong.map((x) => x.d), ...(diag && { diagnosis: diag }),
          interventions: r.lists.interventions.length, decision: recs[0] ?? 'לא נרשמה החלטה', next: 'לא נרשם',
          files: r.lists.files.length, closed,
        };
      });
      archived = files.length;
      d.graduates = [...files, ...(d.graduates ?? [])];
      const out = new Set(gone.map((st) => st.i));
      d.semel = d.semel.filter((e) => !out.has(e.sid));
      d.removed = (d.removed ?? []).filter((e) => !out.has(e.sid));
      // a new year in the file of everyone moving up: this year's ratings become "last year"
      moving.forEach((st) => {
        const r = d.recs[st.i];
        if (Object.keys(r.cur).length) r.prev = r.cur;
        Object.assign(r, { cur: {}, notes: {}, by: {}, opening: {}, force: {}, alerts: [], strengths: { s: '', w: '', ok: false } });
      });
      // teachers go up with their classes; the ז׳ classes start the year with nobody
      d.assign = d.assign.filter((a) => gradeOf(a.cls) !== 'ט׳').map((a) => ({ ...a, cls: classUp(a.cls) }));
      // the grade coordinators and the counsellors go up with their grade; whoever had ט׳ starts again with the new ז׳
      const up = (g: string) => GRADE_ORDER[(GRADE_ORDER.indexOf(g) + 1) % GRADE_ORDER.length];
      d.users.forEach((u) => PER_GRADE.forEach((rk) => {
        if (hasRole(u, rk)) u.grades = { ...u.grades, [rk]: GRADE_ORDER.filter((g) => gradesOf(u, rk).map(up).includes(g)) };
      }));
      d.school = { year: sc.year + 1, shift: sc.shift + 1, classes: [...zClasses, ...sc.classes.map(classUp).filter(Boolean)] };
      applySchool(d.school, d.pupils);
      this.fixRoles(d);
      d.rolled = { on: auto ? `${sc.year + 1}-07-01` : todayISO(), year: yearLabel(sc.year + 1), auto };
    });
    if (this.ui.user && !auto) this.go(this.ui.view === 'staff' ? 'staff' : 'home', { unit: null, cls: null, q: '' });
    this.toast(`שנת ${yearLabel(this.school.year)} התחילה: ${archived ? `${tikim(archived)} של תלמידי ט׳ נסגרו ועברו לארכיון, ` : ''}כל השאר עלו שכבה, והמורים עלו עם הכיתות שלהם (רכזות השכבה והיועצות עם השכבה שלהן). כיתות ז׳ מחכות לשיבוץ מורים.`);
  }

  /* ---- demo ---- */
  /** On the server the demo reset is for everyone, so only the inclusion coordinator has it. */
  get canReset() { return !SERVER || (this.demoServer && this.is('hachala')); }
  reset() {
    if (!this.ui.resetArm) { this.setUi({ resetArm: true }); return; }
    if (SERVER) {
      this.ui.resetArm = false;
      void (async () => {
        await this.sync.flush();
        const r = await api('/api/demo/reset', { body: {} });
        if (!r.ok) { this.fail(r.error); return; }
        clearFiles();
        await this.enter(false);
        this.toast('נתוני ההדגמה אופסו, אצל כולם.');
      })();
      return;
    }
    this.data = freshData();
    clearFiles();
    this.ui.resetArm = false;
    this.update(() => {});
    this.toast('נתוני ההדגמה אופסו.');
  }
}

/** The keys of a log page's file fields ('file' in the files page). */
const fileKeys = (sec: ListSectionKey) => LISTS[sec].fields.filter((f) => f.type === 'file' && f.k).map((f) => f.k!);

export const store = new Store();

/** Subscribe a component to the store; returns the store itself. */
export function useStore() {
  React.useSyncExternalStore(store.subscribe, store.getVersion);
  return store;
}
