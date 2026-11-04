import type { ByEntry, DomainKey, RoleKey, SectionKey, Status, StudentRecord } from '../types';
import { DOMAINS, DOMAIN_ORDER, FORM, PERIOD, SECTIONS, isDomain } from '../config/tik';
import { ROLES } from '../config/demoSchool';
import { filled } from './util';

export function emptyRec(): StudentRecord {
  return {
    cur: {}, prev: {}, notes: {}, by: {},
    form: { personal: {}, hobbies: {}, diagnoses: {}, tests: {} },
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
  [...new Set(secs)].sort((a, b) => parseInt(SECTIONS[a].page) - parseInt(SECTIONS[b].page));

/**
 * person: count a rating section as done only once this person signed it.
 * Without it, anyone in the role counts (the grade overview works that way).
 */
export function sectionState(r: StudentRecord, sec: SectionKey, roleKey: RoleKey, person?: string): Status {
  if (isDomain(sec)) {
    if (isSkipped(r, sec)) return 'skipped';
    const n = DOMAINS[sec].items.length;
    const got = Object.keys(r.cur[sec] ?? {}).length;
    const mine = (r.by[sec] ?? []).some((b) => b.role === roleKey && (!person || byPerson(b) === person));
    if (got === n && mine) return 'done';
    return got > 0 ? 'partial' : 'empty';
  }
  switch (SECTIONS[sec].kind) {
    case 'form': {
      const key = sec as 'personal' | 'diagnoses' | 'tests';
      const f = r.form[key];
      const req = FORM[key].filter((x) => x.req && (!x.show || x.show(f)));
      const got = req.filter((x) => filled(f[x.k!])).length;
      return got === req.length ? 'done' : got > 0 ? 'partial' : 'empty';
    }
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

export function studentProgress(r: StudentRecord, roleKey: RoleKey, opts: { secs?: SectionKey[]; person?: string } = {}) {
  const secs = opts.secs ?? ROLES[roleKey].sections;
  const states = secs.map((s) => sectionState(r, s, roleKey, opts.person));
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
