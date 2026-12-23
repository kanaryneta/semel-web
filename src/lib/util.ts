import type { Student } from '../types';

export const filled = (v: unknown): boolean => v !== undefined && v !== null && String(v).trim() !== '';

/** A file's name without its extension, for showing next to Hebrew text (the badge says PDF / IMG / DOC). */
export const stem = (name: string) => name.replace(/\.[a-z0-9]{2,5}$/i, '');

const pad2 = (n: number) => String(n).padStart(2, '0');

/** dd.mm.yyyy. Accepts a Date or an ISO date string (yyyy-mm-dd). */
export function fmtDate(d: Date | string): string {
  const x = d instanceof Date
    ? d
    : /^\d{4}-\d{2}-\d{2}$/.test(d)
      ? new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10))
      : new Date(d);
  return `${pad2(x.getDate())}.${pad2(x.getMonth() + 1)}.${x.getFullYear()}`;
}

/** The day (ISO) of a moment, in this device's time zone: "2026-11-08", also for a time saved in UTC. */
export function dayISO(t: Date): string {
  return `${t.getFullYear()}-${pad2(t.getMonth() + 1)}-${pad2(t.getDate())}`;
}

export function todayISO(): string {
  return dayISO(new Date());
}

/** The same day a year before (ISO), e.g. 2026-11-07 → 2025-11-07. */
export const yearBefore = (iso: string) => `${+iso.slice(0, 4) - 1}${iso.slice(4)}`;
/** The same day a year after (ISO): how long a removed file can be restored. */
export const yearAfter = (iso: string) => `${+iso.slice(0, 4) + 1}${iso.slice(4)}`;

export const timeHM = (d: Date) => `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;

/** Israeli ID: append the check digit to 8 digits. */
export function makeId(b8: string): string {
  let s = 0;
  for (let i = 0; i < 8; i++) {
    let d = +b8[i] * ((i % 2) + 1);
    if (d > 9) d -= 9;
    s += d;
  }
  return b8 + ((10 - (s % 10)) % 10);
}

/** Israeli ID check-digit validation (5–9 digits, left-padded). */
export function validId(raw: string): boolean {
  if (!/^\d{5,9}$/.test(raw)) return false;
  const id = raw.padStart(9, '0');
  let s = 0;
  for (let i = 0; i < 9; i++) {
    let d = +id[i] * ((i % 2) + 1);
    if (d > 9) d -= 9;
    s += d;
  }
  return s % 10 === 0;
}

/** Small deterministic PRNG (mulberry32) for repeatable demo data. */
export function rng(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp15 = (v: number) => Math.max(1, Math.min(5, Math.round(v)));
export const pctOf = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

/** Alphabetical, the way the name is shown: first name, then last name. */
export const byName = (a: Student, b: Student) =>
  `${a.first} ${a.last}`.localeCompare(`${b.first} ${b.last}`, 'he');

/** The search box: every word typed is somewhere in the name, in any order ("כהן נועה" finds נועה כהן). */
export const nameHas = (st: { first: string; last: string }, q: string) =>
  q.trim().split(/\s+/).every((w) => `${st.first} ${st.last}`.includes(w));
