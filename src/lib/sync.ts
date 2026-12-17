/**
 * What the browser and the server send each other. Shared by both sides (src/store.ts and server/).
 *
 * The app keeps one object of data (Persisted in store.ts). On the server it is kept in three parts:
 * - the school: the keys in SCHOOL_KEYS, one row for the whole school;
 * - the students' files: one row per student;
 * - each person's own settings: the keys in PREF_KEYS (in the app they are kept by תעודת זהות).
 *
 * A change to a student's file is sent as the fields that changed (Op), not the whole file,
 * so two teachers filling different pages of the same student at the same time don't undo each other.
 */

/** The school's shared data. */
export const SCHOOL_KEYS = ['users', 'assign', 'semel', 'removed', 'msgs', 'resetAsks', 'school', 'past', 'graduates', 'rolled', 'pupils'] as const;
/** One person's own settings: kept in the app as { [tz]: value }. */
export const PREF_KEYS = ['myTags', 'last', 'seenHelp', 'notifSeen', 'push', 'pushOff', 'notifCleared', 'quick', 'pins', 'remindText', 'attn'] as const;
/** One person's own display settings: kept in the app as a single value. */
export const DISPLAY_KEYS = ['scale', 'theme'] as const;

export type SchoolKey = (typeof SCHOOL_KEYS)[number];
export type PrefKey = (typeof PREF_KEYS)[number] | (typeof DISPLAY_KEYS)[number];

type Json = unknown;

/** One changed field: its path in the file, and the new value (none: the field was removed). */
export interface Op {
  p: string[];
  v?: Json;
  /** removed */
  d?: 1;
}

/** What the browser sends to save. */
export interface Patch {
  /** changed keys of the school's data, with their whole new value */
  school?: Partial<Record<SchoolKey, Json>>;
  /** changed fields of students' files, by student number */
  recs?: Record<string, Op[]>;
  /** changed keys of the signed-in person's own settings */
  prefs?: Partial<Record<PrefKey, Json>>;
}

/** What the server sends: everything, or what changed since the last time. */
export interface Snapshot {
  /** the server's clock: ask for changes "since" this next time */
  now: string;
  /** the signed-in person (תעודת זהות) */
  me: string;
  school?: Partial<Record<SchoolKey, Json>>;
  recs?: Record<string, Json>;
  prefs?: Partial<Record<PrefKey, Json>>;
  /** the server is in demo mode: the demo reset is allowed */
  demo?: boolean;
  /** where this environment keeps the students' files ("semel/preview/") */
  files?: string;
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * The fields that differ from `before` to `after`. Objects are compared field by field;
 * anything else (a list, a value) is sent whole when it changed.
 */
export function diff(before: unknown, after: unknown, path: string[] = [], out: Op[] = []): Op[] {
  if (isObj(before) && isObj(after)) {
    for (const k of new Set([...Object.keys(before), ...Object.keys(after)])) {
      if (!(k in after) || after[k] === undefined) { if (k in before && before[k] !== undefined) out.push({ p: [...path, k], d: 1 }); }
      else diff(before[k], after[k], [...path, k], out);
    }
  } else if (!same(before, after)) {
    out.push(after === undefined ? { p: path, d: 1 } : { p: path, v: after });
  }
  return out;
}

/** Applies changed fields to a file (in place), making the objects on the way where they are missing. */
export function apply(target: Record<string, unknown>, ops: Op[]): Record<string, unknown> {
  for (const op of ops) {
    if (!op.p.length) continue;
    let o: Record<string, unknown> = target;
    for (const k of op.p.slice(0, -1)) {
      if (!isObj(o[k])) o[k] = {};
      o = o[k] as Record<string, unknown>;
    }
    const last = op.p[op.p.length - 1];
    if (op.d) delete o[last];
    else o[last] = op.v;
  }
  return target;
}

/** A path can't reach outside the file's own data. */
export const safePath = (p: unknown): p is string[] =>
  Array.isArray(p) && p.length > 0 && p.length <= 8 && p.every((k) => typeof k === 'string' && k.length <= 64 && k !== '__proto__' && k !== 'constructor' && k !== 'prototype');
