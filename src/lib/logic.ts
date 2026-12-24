import type { ByEntry, DomainKey, FieldDef, FormSectionKey, FormValues, ListSectionKey, RoleKey, SectionKey, Status, Student, StudentRecord } from '../types';
import { DOMAINS, DOMAIN_ORDER, PERIOD, SECTIONS, appliesTo, countsNow, isDomain } from '../config/tik';
import { FORM, LISTS, parts } from '../config/forms';
import { ROLES } from '../config/demoSchool';
import { filled } from './util';

export function emptyRec(): StudentRecord {
  return {
    cur: {}, prev: {}, notes: {}, by: {},
    form: { personal: {}, hobbies: {}, development: {}, tests: {}, makav: {}, teamEnd: {}, midH: {}, tzabamT: {} },
    lists: { diagnoses: [], interventions: [], discussions: [], files: [] },
    none: {},
    convos: { student: [], parents: [] },
    opening: {}, force: {},
    strengths: { s: '', w: '', ok: false },
    alerts: [],
  };
}

/** The opening page said "yes" for this domain, so nobody needs to fill it. */
export const isSkipped = (r: StudentRecord, d: DomainKey) => r.opening[d] === true && !r.force[d];

/** Who filled it: other homeroom teachers carry their name; an entry without one is the demo user of that role. */
export const byPerson = (b: ByEntry) => b.name ?? ROLES[b.role].name;

/** Sections in the order of the paper file (by page). */
export const inFileOrder = (secs: SectionKey[]) =>
  [...new Set(secs)].sort((a, b) => SECTIONS[a].order - SECTIONS[b].order);

/** The fields on screen right now (an answer can open or hide others). */
export const visible = (defs: FieldDef[], v: FormValues, st: Student) => defs.filter((f) => !f.show || f.show(v, st));

/** A required field is answered, including the "אחר" text and the detail a yes/no asks for. */
export function answered(f: FieldDef, v: FormValues) {
  const x = v[f.k!];
  if (!filled(x)) return false;
  if (f.other && parts(x).includes('אחר') && !filled(v[`${f.k}_o`])) return false;
  if (f.type === 'yn' && (!f.detailWhen || x === f.detailWhen) && !filled(v[`${f.k}_d`])) return false;
  return true;
}

/** Required fields still missing, in screen order. */
export const missing = (defs: FieldDef[], v: FormValues, st: Student) =>
  visible(defs, v, st).filter((f) => f.k && f.req && !f.src && !answered(f, v));

/** A log page: done when every entry is complete (or nothing to log was ticked). */
export function listState(r: StudentRecord, sec: ListSectionKey, st: Student): Status {
  const es = r.lists[sec];
  if (!es.length) return r.none[sec] ? 'done' : 'empty';
  return es.every((e) => !missing(LISTS[sec].fields, e.v, st).length) ? 'done' : 'partial';
}

/**
 * person: count a rating section as done only once this person signed it ('*': once anyone did).
 * Without it, anyone in the role counts (the class percentages work that way).
 */
export function sectionState(r: StudentRecord, st: Student, sec: SectionKey, roleKey: RoleKey, person?: string): Status {
  if (isDomain(sec)) {
    if (isSkipped(r, sec)) return 'skipped';
    const n = DOMAINS[sec].items.length;
    const got = Object.keys(r.cur[sec] ?? {}).length;
    const mine = (r.by[sec] ?? []).some((b) => (person === '*' ? true : person ? byPerson(b) === person : b.role === roleKey));
    if (got === n && mine) return 'done';
    return got > 0 ? 'partial' : 'empty';
  }
  switch (SECTIONS[sec].kind) {
    case 'form': {
      const v = r.form[sec as FormSectionKey];
      if (!missing(FORM[sec as FormSectionKey], v, st).length) return 'done';
      return Object.values(v).some(filled) ? 'partial' : 'empty';
    }
    case 'list':
      return listState(r, sec as ListSectionKey, st);
    case 'hobbies': {
      const a = filled(r.form.hobbies.text) || (r.form.hobbies.tags ?? []).length > 0;
      const b = r.convos.student.length + r.convos.parents.length > 0;
      return a && b ? 'done' : a || b ? 'partial' : 'empty';
    }
    case 'opening': {
      const got = DOMAIN_ORDER.filter((d) => r.opening[d] !== undefined).length;
      return got === DOMAIN_ORDER.length ? 'done' : got ? 'partial' : 'empty';
    }
    case 'strengths':
      return r.strengths.ok ? 'done' : filled(r.strengths.s) || filled(r.strengths.w) ? 'partial' : 'empty';
    default:
      return 'empty';
  }
}

/**
 * How far a teacher got in one student's file. Counts only the pages due now that exist in the student's grade:
 * pages for later in the year, and optional ones, are left out.
 */
export function studentProgress(r: StudentRecord, st: Student, roleKey: RoleKey, opts: { secs?: SectionKey[]; person?: string } = {}) {
  const secs = (opts.secs ?? ROLES[roleKey].sections).filter((x) => appliesTo(x, st.cls) && countsNow(x));
  const states = secs.map((s) => sectionState(r, st, s, roleKey, opts.person));
  const done = states.filter((s) => s === 'done' || s === 'skipped').length;
  const status: Status = done === secs.length ? 'done' : states.some((s) => s !== 'empty') ? 'partial' : 'empty';
  return { done, total: secs.length, status };
}

export function analyze(r: StudentRecord) {
  const strong: { d: DomainKey; why: string }[] = [];
  const weak: { d: DomainKey; low: { t: string; v: number }[] }[] = [];
  DOMAIN_ORDER.forEach((d) => {
    if (r.opening[d] === true) { strong.push({ d, why: 'סומן בדף הפתיחה' }); return; }
    const cur = r.cur[d] ?? {};
    const vals = Object.values(cur);
    if (!vals.length) return;
    const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
    const low = DOMAINS[d].items
      .map((it, ii) => ({ t: it.t, v: cur[ii] }))
      .filter((x): x is { t: string; v: number } => x.v !== undefined && x.v <= 2);
    if (low.length) weak.push({ d, low });
    else if (vals.length === DOMAINS[d].items.length && avg >= 4) strong.push({ d, why: 'דירוגים גבוהים' });
  });
  return { strong, weak };
}

/** One line of the page-20 draft for a domain. */
export function draftLine(r: StudentRecord, d: DomainKey, kind: 's' | 'w') {
  if (kind === 's') return `• ${DOMAINS[d].title}`;
  const w = analyze(r).weak.find((x) => x.d === d);
  return `• ${DOMAINS[d].title}: ${(w?.low ?? []).map((l) => l.t).join('; ')}`;
}

/** The draft, without the domains the teacher took out. */
export function draftStrengths(r: StudentRecord) {
  const a = analyze(r);
  const ex = r.strengths?.exclude ?? [];
  return {
    s: a.strong.filter((x) => !ex.includes(x.d)).map((x) => draftLine(r, x.d, 's')).join('\n'),
    w: a.weak.filter((x) => !ex.includes(x.d)).map((x) => draftLine(r, x.d, 'w')).join('\n'),
    ok: false,
    exclude: ex,
  };
}

/** Statements rated 1–2 (current period, or the previous one if nothing yet). */
export function lowCount(r: StudentRecord) {
  let n = 0;
  const doms = new Set<string>();
  DOMAIN_ORDER.forEach((d) => {
    const src = Object.keys(r.cur[d] ?? {}).length ? r.cur[d] : r.prev[d];
    Object.values(src ?? {}).forEach((v) => { if (v <= 2) { n++; doms.add(DOMAINS[d].title); } });
  });
  return { n, doms: [...doms] };
}

export const daysLeft = () => Math.ceil((PERIOD.deadline.getTime() - new Date(new Date().toDateString()).getTime()) / 86400000);

/** The time left to the filling deadline, in words. */
export const leftText = (d: number) => (d < 0 ? 'המועד עבר' : d === 0 ? 'היום היום האחרון' : d === 1 ? 'נשאר יום אחד' : d === 2 ? 'נשארו יומיים' : `נשארו ${d} ימים`);

/**
 * What a student's file asks for, as a colour: green when complete, orange in the last week while under 80%,
 * red once the deadline has passed. A file on its way with time left has no tone.
 */
export const fileTone = (pct: number, done: boolean, left: number): 'ok' | 'warn' | 'bad' | undefined =>
  done ? 'ok' : left < 0 ? 'bad' : left <= 7 && pct < 80 ? 'warn' : undefined;
