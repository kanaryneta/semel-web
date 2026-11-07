/**
 * Keeping the app's data in step with the server (only when NEXT_PUBLIC_SERVER=1; otherwise it stays in the browser).
 *
 * The app changes its data object as before. A moment after each change, Sync sends the fields that
 * changed since the last time the server saw them (see sync.ts), and takes in what others changed:
 * in the server's answer, every 20 seconds, and when the page comes back to the screen.
 * A file with changes still on their way is never overwritten by the server's copy.
 */
import { DISPLAY_KEYS, PREF_KEYS, SCHOOL_KEYS, diff, type Op, type Patch, type PrefKey, type Snapshot } from './sync';

export const SERVER = process.env.NEXT_PUBLIC_SERVER === '1';

export type ApiResult<T> = { ok: true; data: T } | { ok: false; status: number; error: string };

/** A call to the site's own API. Errors come back in Hebrew, ready to show. */
export async function api<T>(path: string, init: { method?: string; body?: unknown; keepalive?: boolean } = {}): Promise<ApiResult<T>> {
  try {
    const r = await fetch(path, {
      method: init.method ?? (init.body === undefined ? 'GET' : 'POST'),
      headers: init.body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      credentials: 'same-origin',
      cache: 'no-store',
      keepalive: init.keepalive,
    });
    const data = await r.json().catch(() => ({}));
    if (r.ok) return { ok: true, data: data as T };
    return { ok: false, status: r.status, error: (data as { error?: string }).error ?? 'משהו השתבש בשרת. נסו שוב בעוד רגע.' };
  } catch {
    return { ok: false, status: 0, error: 'אין חיבור לשרת. בדקו את החיבור לאינטרנט.' };
  }
}

/** The app's data object, as Sync sees it. */
export type SyncData = Record<string, unknown> & { recs: unknown[] };
type Data = SyncData;
const J = (x: unknown) => JSON.stringify(x ?? null);
const POLL_MS = 20_000;
const DELAY_MS = 600;

interface Base {
  school: Record<string, string>;
  recs: Record<string, string>;
  prefs: Record<string, string>;
}

export interface SyncHooks {
  /** a save ended: whether it reached the server */
  saved(ok: boolean, error?: string): void;
  /** the server no longer knows this browser (signed out, or taken off the staff) */
  signedOut(error: string): void;
  /** the data must be loaded again from the start (someone else moved the school up a year) */
  reload(error: string): void;
  /** changes from others came in; `school`: the school's data changed too */
  changed(school: boolean): void;
}

export class Sync {
  private base: Base = { school: {}, recs: {}, prefs: {} };
  private since: string | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private poller: ReturnType<typeof setInterval> | undefined;
  private inflight: Promise<void> | null = null;
  private failures = 0;

  /** whose settings these are (תעודת זהות), from the server */
  private who = '';

  constructor(private data: () => Data, private hooks: SyncHooks) {}

  /** The app's data object, from the server's full snapshot. */
  static toData(s: Snapshot, blank: () => Data, emptyRec: () => unknown): Data {
    const d = blank();
    // (a list the server doesn't have yet starts empty, not with the demo's)
    for (const k of SCHOOL_KEYS) d[k] = s.school && k in s.school ? s.school[k] : ['users', 'assign', 'semel'].includes(k) ? [] : undefined;
    const n = Math.max(d.recs.length, ...Object.keys(s.recs ?? {}).map((x) => +x + 1));
    d.recs = Array.from({ length: n }, (_, i) => s.recs?.[String(i)] ?? emptyRec());
    const p = s.prefs ?? {};
    for (const k of PREF_KEYS) d[k] = k in p ? { [s.me]: p[k] } : k === 'myTags' ? {} : undefined;
    for (const k of DISPLAY_KEYS) if (k in p) d[k] = p[k];
    return d;
  }

  /** What the server has now is what the app shows (after a full load). */
  adopt(s: Snapshot) {
    this.who = s.me;
    const d = this.data();
    this.base = { school: {}, recs: {}, prefs: {} };
    for (const k of SCHOOL_KEYS) this.base.school[k] = J(d[k]);
    d.recs.forEach((r, i) => { this.base.recs[String(i)] = J(r); });
    for (const [k, v] of this.prefsNow()) this.base.prefs[k] = J(v);
    this.since = s.now;
    this.start();
  }

  private prefsNow(): [string, unknown][] {
    const d = this.data();
    const me = this.who;
    return [
      ...PREF_KEYS.map((k): [string, unknown] => [k, (d[k] as Record<string, unknown> | undefined)?.[me]]),
      ...DISPLAY_KEYS.map((k): [string, unknown] => [k, d[k]]),
    ];
  }

  /** What changed since the server last saw it, and the files as they were sent. */
  private changes(): { patch: Patch; sent: Base } | null {
    const d = this.data();
    const patch: Patch = {};
    const sent: Base = { school: {}, recs: {}, prefs: {} };
    for (const k of SCHOOL_KEYS) {
      const now = J(d[k]);
      if (now !== (this.base.school[k] ?? J(undefined))) { (patch.school ??= {})[k] = d[k]; sent.school[k] = now; }
    }
    d.recs.forEach((r, i) => {
      const sid = String(i);
      const now = J(r);
      const was = this.base.recs[sid];
      if (now === was) return;
      const ops: Op[] = diff(was ? JSON.parse(was) : {}, r);
      if (ops.length) (patch.recs ??= {})[sid] = ops;
      sent.recs[sid] = now;
    });
    for (const [k, v] of this.prefsNow()) {
      const now = J(v);
      if (now !== (this.base.prefs[k] ?? J(undefined))) { (patch.prefs ??= {} as Record<string, unknown>)[k as PrefKey] = v; sent.prefs[k] = now; }
    }
    return patch.school || patch.recs || patch.prefs ? { patch, sent } : null;
  }

  get pending() { return !!this.inflight || this.timer !== undefined || !!this.changes(); }

  /** Save a moment after the last change (typing a word is one save, not one per letter). */
  schedule() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => { this.timer = undefined; void this.flush(); }, DELAY_MS);
  }

  /** Sends what changed now; waits for a save already on its way first. */
  async flush(keepalive = false): Promise<void> {
    clearTimeout(this.timer);
    this.timer = undefined;
    while (this.inflight) await this.inflight;
    const c = this.changes();
    if (!c) return;
    this.inflight = this.send(c, keepalive).finally(() => { this.inflight = null; });
    await this.inflight;
  }

  private async send({ patch, sent }: { patch: Patch; sent: Base }, keepalive: boolean) {
    const r = await api<Pick<Snapshot, 'now' | 'school' | 'recs'>>('/api/data', { body: patch, keepalive });
    if (!r.ok) {
      if (r.status === 401) { this.stop(); this.hooks.signedOut(r.error); return; }
      // 409: someone else moved the school up a year; 403: a change she may not make. Either way: start again from the server's copy
      if (r.status === 409 || r.status === 403) { this.stop(); this.hooks.reload(r.error); return; }
      this.failures++;
      this.hooks.saved(false, r.error);
      // try again, a little later each time
      if (r.status === 0 || r.status >= 500) setTimeout(() => this.schedule(), Math.min(30_000, 2000 * 2 ** this.failures));
      return;
    }
    this.failures = 0;
    const d = this.data();
    // take in the server's copy (with others' changes) where nothing changed here since sending; otherwise keep ours
    let school = false;
    for (const [k, v] of Object.entries(r.data.school ?? {})) {
      if (!(k in sent.school)) continue;
      if (J(d[k]) === sent.school[k]) { d[k] = v; this.base.school[k] = J(v); school ||= J(v) !== sent.school[k]; }
      else this.base.school[k] = sent.school[k];
    }
    let others = school;
    for (const [sid, v] of Object.entries(r.data.recs ?? {})) {
      if (J(d.recs[+sid]) === sent.recs[sid]) { others ||= J(v) !== sent.recs[sid]; d.recs[+sid] = v; this.base.recs[sid] = J(v); }
      else this.base.recs[sid] = sent.recs[sid];
    }
    // files whose changes added nothing to send (the same value set again)
    for (const sid of Object.keys(sent.recs)) if (!(sid in (r.data.recs ?? {}))) this.base.recs[sid] = sent.recs[sid];
    Object.assign(this.base.prefs, sent.prefs);
    this.hooks.saved(true);
    if (others) this.hooks.changed(school);
  }

  /** Takes in what others changed, where nothing here is waiting to be saved. */
  async pull() {
    if (!this.since || this.pending) return;
    const r = await api<Snapshot>(`/api/data?since=${encodeURIComponent(this.since)}`);
    if (!r.ok) { if (r.status === 401) { this.stop(); this.hooks.signedOut(r.error); } return; }
    if (this.pending) return; // a change was made meanwhile: next time
    const d = this.data();
    let school = false, any = false;
    for (const [k, v] of Object.entries(r.data.school ?? {})) {
      if (J(d[k]) !== this.base.school[k] || J(v) === this.base.school[k]) continue;
      d[k] = v; this.base.school[k] = J(v); school = any = true;
    }
    for (const [sid, v] of Object.entries(r.data.recs ?? {})) {
      if ((this.base.recs[sid] !== undefined && J(d.recs[+sid]) !== this.base.recs[sid]) || J(v) === this.base.recs[sid]) continue;
      d.recs[+sid] = v; this.base.recs[sid] = J(v); any = true;
    }
    this.since = r.data.now;
    if (any) this.hooks.changed(school);
  }

  private onVisible = () => {
    if (document.visibilityState === 'visible') void this.pull();
    // the page is going away or to the background: send what's left now
    else void this.flush(true);
  };

  private start() {
    this.stop();
    this.poller = setInterval(() => { if (document.visibilityState === 'visible') void this.pull(); }, POLL_MS);
    document.addEventListener('visibilitychange', this.onVisible);
    window.addEventListener('pagehide', this.onVisible);
  }

  stop() {
    clearInterval(this.poller);
    this.poller = undefined;
    document.removeEventListener('visibilitychange', this.onVisible);
    window.removeEventListener('pagehide', this.onVisible);
  }

  /** Forget everything (signing out). */
  clear() {
    this.stop();
    clearTimeout(this.timer);
    this.timer = undefined;
    this.base = { school: {}, recs: {}, prefs: {} };
    this.since = null;
    this.who = '';
  }
}
