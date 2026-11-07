/**
 * App state: the students' files (saved in this browser for the demo) and UI state.
 * In the real system the files live on a server; only this module would change.
 */
import { useSyncExternalStore } from 'react';
import type { ByEntry, DomainKey, FormSectionKey, FormValues, ListSectionKey, RemovedEntry, RoleKey, SectionKey, SemelEntry, StudentRecord, Unit, View } from './types';
import { BASE_TAGS, DOMAINS, DOMAIN_ORDER, appliesTo, periodOf } from './config/tik';
import { LISTS } from './config/forms';
import { CLASSES, HATS, HOME_CLASS, LIST_MANAGERS, ROLES, SEED_ASSIGN, SEED_REMOVED, SEED_SEMEL, STUDENTS, SEED_MY_TAGS, unitsFor, type Assignment, type HatKey } from './config/demoSchool';
import { analyze, byPerson, draftLine, draftStrengths, inFileOrder, sectionState, studentProgress } from './lib/logic';
import { seed } from './lib/seed';
import { byName, fmtDate, stem, todayISO, yearAfter, yearBefore } from './lib/util';
import { clearFiles, delFile, putFile } from './lib/files';
import { ARCHIVE, type ArchivedFile } from './config/archive';

// v8: every page of the תשפ"ו file (development, מעק"ב, interventions, meetings...); older saved data starts fresh
const LS = 'semel-web-v8';

interface Persisted {
  recs: StudentRecord[];
  scale: number;
  myTags: Partial<Record<RoleKey, string[]>>;
  /** subject teachers per class, set by the grade coordinator */
  assign: Assignment[];
  /** the students who get a Semel file; the others have no file to fill */
  semel: SemelEntry[];
  /** students taken off the list in the last year: their files can be restored */
  removed?: RemovedEntry[];
  /** where each teacher last filled, for "continue where you left off" */
  last?: Partial<Record<RoleKey, Place>>;
  /** the help boxes each teacher folded with "הבנתי" */
  seenHelp?: Partial<Record<RoleKey, string[]>>;
}

/** A place a teacher fills in: one student's section, or quick fill on one statement. */
export type Place =
  | { view: 'student'; unit: string; sid: number; sec: SectionKey | null }
  | { view: 'bulk'; unit: string; cls: string | null; dom: DomainKey | null; idx: number };

interface Ui {
  user: RoleKey | null;
  auth: { step: 'id' | 'code'; id: string; err: string };
  view: View;
  unit: string | null;
  sid: number;
  sec: SectionKey | null;
  bulk: { dom: DomainKey | null; idx: number };
  filter: 'all' | 'todo' | 'done';
  /** inside a mixed ability group: show only this class */
  cls: string | null;
  q: string;
  editTags: boolean;
  resetArm: boolean;
  toast: string | null;
}

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const freshData = (): Persisted => ({ recs: seed(), scale: 1, myTags: clone(SEED_MY_TAGS), assign: clone(SEED_ASSIGN), semel: clone(SEED_SEMEL), removed: clone(SEED_REMOVED) });

function load(): Persisted | null {
  try {
    const saved = JSON.parse(localStorage.getItem(LS) ?? 'null') as Persisted | null;
    if (saved?.recs?.length) {
      // removal used to wait for the coordinator's approval: a request still waiting just goes away
      const semel = (saved.semel ?? clone(SEED_SEMEL)).map(({ sid, by, date }) => ({ sid, by, date }));
      const cutoff = yearBefore(todayISO());
      const removed = (saved.removed ?? []).filter((e) => e.removedOn > cutoff);
      return { ...saved, scale: saved.scale ?? 1, myTags: saved.myTags ?? clone(SEED_MY_TAGS), assign: saved.assign ?? clone(SEED_ASSIGN), semel, removed };
    }
  } catch { /* storage blocked or corrupt: start fresh */ }
  return null;
}

class Store {
  data: Persisted = load() ?? freshData();
  ui: Ui = {
    user: null, auth: { step: 'id', id: '', err: '' }, view: 'home', unit: null, sid: 0, sec: null,
    bulk: { dom: null, idx: 0 }, filter: 'all', cls: null, q: '', editTags: false, resetArm: false, toast: null,
  };
  lastSave: Date | null = null;
  /** whether the last change really reached storage (null: nothing changed yet) */
  saveOk: boolean | null = null;
  lastActive = Date.now();
  private version = 0;
  private listeners = new Set<() => void>();
  private toastTimer: ReturnType<typeof setTimeout> | undefined;

  subscribe = (l: () => void) => { this.listeners.add(l); return () => { this.listeners.delete(l); }; };
  getVersion = () => this.version;
  private emit() { this.version++; this.listeners.forEach((l) => l()); }

  setUi(p: Partial<Ui>) { this.ui = { ...this.ui, ...p }; this.remember(); this.emit(); }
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
    const p = this.data.last?.[this.roleKey];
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
    const json = JSON.stringify(this.data);
    let ok = false;
    try { localStorage.setItem(LS, json); ok = localStorage.getItem(LS) === json; } catch { /* blocked or full */ }
    if (ok) this.lastSave = new Date();
    else if (this.saveOk !== false) this.toast('השינוי לא נשמר: הדפדפן חוסם שמירה (אולי גלישה פרטית, או שהאחסון מלא). אל תסגרו את הדף, ונסו בדפדפן אחר.');
    this.saveOk = ok;
  }

  rec(sid: number) { return this.data.recs[sid]; }
  get roleKey(): RoleKey { return this.ui.user!; }
  get role() { return ROLES[this.roleKey]; }
  units(): Unit[] { return this.unitsOf(this.roleKey); }
  /**
   * A teacher's classes and groups, with only the students on the Semel list: nobody fills a file for the others.
   * In alphabetical order, so "next student" follows the list on screen.
   */
  unitsOf(rk: RoleKey): Unit[] {
    return unitsFor(rk, this.data.assign).map((u) => ({ ...u, ids: this.listed(u.ids).sort((a, b) => byName(STUDENTS[a], STUDENTS[b])) }));
  }
  /** The grade coordinator follows the grade; she doesn't fill files. */
  get fills() { return this.role.sections.length > 0; }
  curUnit(): Unit { const us = this.units(); return us.find((u) => u.key === this.ui.unit) ?? us[0]; }
  homeLabel() { const us = this.units(); return us.length === 1 ? 'הכיתה שלי' : us[0].group ? 'הקבוצות שלי' : 'הכיתות שלי'; }

  /* ---- the Semel list: who gets a file ---- */
  semelOf(sid: number) { return this.data.semel.find((e) => e.sid === sid); }
  inSemel(sid: number) { return this.data.semel.some((e) => e.sid === sid); }
  listed(ids: number[]) { return ids.filter((i) => this.inSemel(i)); }
  /** The coordinator, the learning-disabilities coordinator and the counsellor manage the list for the whole grade. */
  get managesList() { return LIST_MANAGERS.includes(this.roleKey); }
  /** The classes this user can add students in: the whole grade, or a homeroom teacher's own class. */
  listClasses(): string[] {
    if (this.managesList) return CLASSES;
    return this.roleKey === 'mechanech' ? [HOME_CLASS] : [];
  }
  canAddToList(sid: number) { return this.listClasses().includes(STUDENTS[sid].cls); }
  /** Whoever can add a student can take one off, with no one's approval: the file can be restored for a year. */
  canRemoveFromList(sid: number) { return this.canAddToList(sid); }
  addToList(sid: number) {
    if (!this.canAddToList(sid) || this.inSemel(sid)) return;
    const st = STUDENTS[sid];
    this.update((d) => {
      d.semel.push({ sid, by: this.role.name, date: todayISO() });
      d.removed = (d.removed ?? []).filter((e) => e.sid !== sid);
    });
    this.toast(`${st.first} ${st.last} נוסף/ה לרשימת תיקי הסמ״ל. כל המורים של ${st.first} יראו עכשיו את התיק ויוכלו למלא אותו.`);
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
    this.toast(`${st.first} ${st.last} הוצא/ה מרשימת תיקי הסמ״ל. מה שכבר מולא נשמר, ואפשר לשחזר את התיק מ״נמחקו לאחרונה״ עד ${fmtDate(yearAfter(todayISO()))}.`);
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
    const e = this.removedOf(sid);
    if (!e) return;
    const st = STUDENTS[sid];
    this.update((d) => {
      d.semel.push({ sid, by: e.by, date: e.date });
      d.removed = (d.removed ?? []).filter((x) => x.sid !== sid);
    });
    this.toast(`התיק של ${st.first} ${st.last} שוחזר, עם כל מה שכבר מולא. ${st.first} חזר/ה לרשימת תיקי הסמ״ל.`);
  }

  /* ---- the archive: files of students who finished ט׳ ---- */
  /**
   * The coordinator, the counsellor and the learning-disabilities coordinator search every closed file.
   * A homeroom teacher sees only the files of students she was homeroom teacher of. Subject teachers don't see the archive.
   */
  get seesWholeArchive() { return LIST_MANAGERS.includes(this.roleKey); }
  archiveFiles(): ArchivedFile[] {
    if (this.seesWholeArchive) return ARCHIVE;
    if (this.roleKey !== 'mechanech') return [];
    return ARCHIVE.filter((f) => f.years.some((y) => y.homeroom === this.role.name));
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
  isHomeroomOf(sid: number) { return this.roleKey === 'mechanech' && this.hatFor(sid) === undefined && this.units().some((u) => u.ids.includes(sid)); }
  isMine(b: ByEntry) { return b.role === this.roleKey && byPerson(b) === this.role.name; }
  progress(sid: number) { return studentProgress(this.rec(sid), STUDENTS[sid], this.roleKey, { secs: this.secsFor(sid), person: this.role.name }); }
  secState(sid: number, sec: SectionKey) { return sectionState(this.rec(sid), STUDENTS[sid], sec, this.roleKey, this.role.name); }

  toast(msg: string) {
    this.setUi({ toast: msg });
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.setUi({ toast: null }), 4200);
  }
  go(view: View, extra: Partial<Ui> = {}) {
    this.setUi({ view, resetArm: false, ...extra });
    window.scrollTo({ top: 0 });
  }

  /* ---- session ---- */
  login(user: RoleKey) {
    this.ui = { ...this.ui, user, auth: { step: 'id', id: '', err: '' }, unit: null, q: '', filter: 'all', cls: null };
    this.go(ROLES[user].dashboard ? 'dashboard' : 'home');
  }
  logout(msg?: string) {
    this.setUi({ user: null, view: 'home', unit: null, editTags: false });
    window.scrollTo({ top: 0 });
    if (msg) this.toast(msg);
  }
  setScale(s: number) { this.update((d) => { d.scale = s; }); }
  helpSeen(id: string) { return (this.data.seenHelp?.[this.roleKey] ?? []).includes(id); }
  setHelpSeen(id: string, seen: boolean) {
    this.update((d) => {
      const l = (d.seenHelp?.[this.roleKey] ?? []).filter((x) => x !== id);
      d.seenHelp = { ...d.seenHelp, [this.roleKey]: seen ? [...l, id] : l };
    });
  }

  /* ---- navigation ---- */
  openStudent(sid: number) {
    const us = this.units();
    if (!this.curUnit().ids.includes(sid)) this.ui.unit = (us.find((u) => u.ids.includes(sid)) ?? us[0]).key;
    this.go('student', { sid, sec: null, q: '', editTags: false });
  }
  openUnit(key: string) { this.go('unit', { unit: key, q: '', filter: 'all', cls: null }); }

  /* ---- ratings ---- */
  private addBy(r: StudentRecord, d: DomainKey) {
    const by = (r.by[d] ??= []);
    if (!by.some((b) => this.isMine(b))) {
      const as = this.hatFor(this.data.recs.indexOf(r));
      by.push(as ? { role: this.roleKey, date: todayISO(), as } : { role: this.roleKey, date: todayISO() });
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
    if (alerted) this.toast('בגרסה האמיתית נשלחה עכשיו התראה ליועצת השכבה.');
  }
  copyPrev(sid: number, d: DomainKey) {
    const prev = periodOf(STUDENTS[sid].cls).prev;
    if (!prev) return;
    let n = 0;
    this.update(() => {
      const r = this.rec(sid);
      const cur = (r.cur[d] ??= {});
      Object.entries(r.prev[d] ?? {}).forEach(([i, v]) => { if (cur[+i] === undefined) { cur[+i] = v; n++; } });
      this.addBy(r, d);
    });
    this.toast(`הועתקו ${n} דירוגים מ-${prev}. עברו עליהם ושנו מה שהשתנה.`);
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
    if (e) fileKeys(sec).forEach((k) => { const f = e.v[`${k}_id`]; if (f) delFile(f); });
    this.update(() => { const r = this.rec(sid); r.lists[sec] = r.lists[sec].filter((x) => x.id !== id); });
    this.toast('נמחק.');
  }

  /* ---- files in the student's folder (scans and uploads) ---- */
  /** the last saved file is only in memory (the browser won't store files) */
  memOnly = false;
  /** Saves the file and returns the fields that point at it (name, id, size), to set on the entry. `memOnly`: it couldn't be stored, so a warning was shown. */
  async saveFile(k: string, f: File): Promise<FormValues | null> {
    try {
      const { id, kept } = await putFile(f);
      this.memOnly = !kept;
      if (!kept) this.toast(`״${stem(f.name)}״ צורף, אבל הדפדפן הזה לא שומר קבצים (אולי גלישה פרטית). הקובץ יישאר רק עד סגירת הדף.`);
      return { [k]: f.name, [`${k}_id`]: id, [`${k}_sz`]: String(f.size) };
    } catch {
      this.toast(`לא הצלחנו לקרוא את ״${stem(f.name)}״. נסו שוב.`);
      return null;
    }
  }
  /** New entries, one per file; returns the id of the last one (to open it). */
  async addFiles(sid: number, sec: ListSectionKey, k: string, fs: File[]): Promise<string | null> {
    let last: string | null = null;
    for (const f of fs) {
      const v = await this.saveFile(k, f);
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
  myTags(): string[] { return this.data.myTags[this.roleKey] ?? []; }
  addCustomTag(sid: number, raw: string): boolean {
    const t = raw.trim();
    if (!t) { this.toast('כתבו את התחביב או הכישור, ואז לחצו ״הוספה לרשימה שלי״.'); return false; }
    this.update((d) => {
      const mine = (d.myTags[this.roleKey] ??= []);
      if (!BASE_TAGS.includes(t) && !mine.includes(t)) mine.push(t);
      const h = this.rec(sid).form.hobbies;
      h.tags = h.tags ?? [];
      if (!h.tags.includes(t)) h.tags.push(t);
    });
    this.toast(`״${t}״ סומן ונוסף לרשימה שלך. מעכשיו הוא יופיע לך בכל התלמידים.`);
    return true;
  }
  removeMyTag(t: string) {
    this.update((d) => { d.myTags[this.roleKey] = (d.myTags[this.roleKey] ?? []).filter((x) => x !== t); });
    if (!this.myTags().length) this.setUi({ editTags: false });
    this.toast(`״${t}״ הוסר מהרשימה שלך. תלמידים שכבר סומן אצלם לא השתנו.`);
  }
  addConvo(sid: number, kind: 'student' | 'parents', date: string, text: string): boolean {
    if (!text.trim()) { this.toast('כתבו תמצית קצרה של השיחה ואז לחצו ״הוספת שיחה״.'); return false; }
    this.update(() => {
      const list = this.rec(sid).convos[kind];
      list.push({ date: date || todayISO(), text: text.trim() });
      list.sort((x, y) => x.date.localeCompare(y.date));
    });
    return true;
  }
  delConvo(sid: number, kind: 'student' | 'parents', ci: number) { this.update(() => { this.rec(sid).convos[kind].splice(ci, 1); }); }

  /* ---- page 9: opening page ---- */
  setOpening(sid: number, d: DomainKey, v: boolean) {
    this.update(() => { const o = this.rec(sid).opening; if (o[d] === v) delete o[d]; else o[d] = v; });
  }
  setAllOpening(sid: number, yes: boolean) {
    this.update(() => { const o = this.rec(sid).opening; DOMAIN_ORDER.forEach((d) => { if (yes) o[d] = true; else delete o[d]; }); });
    if (yes) this.toast('כל התחומים סומנו ״כן״. אפשר לשנות כל סעיף בנפרד.');
  }

  /* ---- page 20: strengths ---- */
  setStrength(sid: number, k: 's' | 'w', v: string) { this.update(() => { this.rec(sid).strengths[k] = v; }); }
  redraft(sid: number) {
    const r = this.rec(sid);
    const next = draftStrengths(r);
    const same = next.s === r.strengths.s && next.w === r.strengths.w;
    this.update(() => { r.strengths = next; });
    this.toast(same ? 'הטיוטה כבר מעודכנת: היא תואמת לדירוגים הנוכחיים של כל המורים.' : 'הטיוטה הוכנה מחדש מהדירוגים הנוכחיים.');
  }
  /** Take a domain out of the draft, or put it back, without touching the teacher's other edits. */
  toggleStrengthDomain(sid: number, d: DomainKey, kind: 's' | 'w') {
    const r = this.rec(sid);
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
    this.toast(removing ? `״${title}״ הוצא מהטיוטה.` : `״${title}״ הוחזר לטיוטה.`);
  }
  approveStrengths(sid: number) { this.update(() => { this.rec(sid).strengths.ok = true; }); this.toast('העמוד אושר ונשמר.'); }

  /* ---- grade coordinator: staff assignments ---- */
  assigned(cls: string, hat: HatKey) { return this.data.assign.find((a) => a.cls === cls && a.hat === hat)?.who ?? ''; }
  setAssign(cls: string, hat: HatKey, who: string) {
    const was = this.assigned(cls, hat);
    if (was === who) return;
    this.update((d) => {
      d.assign = d.assign.filter((a) => !(a.cls === cls && a.hat === hat));
      if (who) d.assign.push({ cls, hat, who });
    });
    const what = `${HATS[hat].subject} ב${cls}`;
    this.toast(who
      ? `${who} שובץ/ה ל${what}. בגרסה האמיתית ${who} מקבל/ת הודעה, והפרקים מופיעים אצלו/ה מיד.${was ? ` ${was} כבר לא ממלא/ת אותם.` : ''}`
      : `השיבוץ ל${what} בוטל. אף מורה לא ממלא/ת עכשיו את הפרקים האלה בכיתה.`);
  }

  /* ---- demo ---- */
  reset() {
    if (!this.ui.resetArm) { this.setUi({ resetArm: true }); return; }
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
  useSyncExternalStore(store.subscribe, store.getVersion);
  return store;
}
