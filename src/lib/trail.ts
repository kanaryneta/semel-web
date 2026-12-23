/**
 * The browser's back and forward buttons, and staying in place after a refresh.
 *
 * Each screen the teacher opens is an entry in the browser's history. The place is kept in the entry's state and
 * not in the address, so that nothing about a student reaches the address bar, bookmarks or server logs.
 * Next.js rewrites the entry's state when the page loads, so the current place is also kept in sessionStorage
 * (this tab only); it is forgotten on signing out.
 */
import type { DomainKey, SectionKey, View } from '../types';

/** A screen, as much as is needed to open it again. */
export interface Spot {
  view: View;
  unit: string | null;
  sid: number;
  sec: SectionKey | null;
  cls: string | null;
  grade: string | null;
  filter: 'all' | 'todo' | 'done';
  sort: 'name' | 'least';
  bulk: { dom: DomainKey | null; idx: number };
}

/** `run`: which sign-in it belongs to; `n`: its number in the row; `y`: how far down the page was. */
interface Entry { run: string; n: number; y: number; spot: Spot }

const KEY = 'semel-place';
const same = (a: Spot, b: Spot) => JSON.stringify(a) === JSON.stringify(b);

export class Trail {
  private cur: Entry | null = null;
  /** the next popstate is our own way back to where we were */
  private returning = false;

  /** `open` shows a place from the history (null: one from an earlier sign-in, so the first page instead). */
  constructor(private open: (spot: Spot | null, y: number) => void) {
    window.addEventListener('popstate', (e) => this.moved((e.state as { semel?: Entry } | null)?.semel));
  }

  /** Signed in, on this screen. `resume`: the page was refreshed; returns the place it was on, if there is one. */
  start(spot: Spot, resume: boolean): Spot | null {
    let was: Entry | null = null;
    if (resume) try { was = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Entry | null; } catch { /* blocked */ }
    if (!was?.run || !was.spot) was = null;
    history.scrollRestoration = 'manual';
    this.write({ run: was?.run ?? Math.random().toString(36).slice(2), n: was?.n ?? 0, y: 0, spot }, false);
    return was?.spot ?? null;
  }

  /** The screen now. `push`: a new one, that "back" returns from; otherwise a change on the same screen (a tab, a filter). */
  at(spot: Spot, push: boolean) {
    if (!this.cur || same(spot, this.cur.spot)) return;
    if (push) {
      this.write({ ...this.cur, y: window.scrollY }, false);
      this.write({ ...this.cur, n: this.cur.n + 1, y: 0, spot }, true);
    } else this.write({ ...this.cur, spot }, false);
  }

  /** Signed out: the places in the history no longer open. */
  end() {
    this.cur = null;
    try { sessionStorage.removeItem(KEY); } catch { /* blocked */ }
  }

  private write(e: Entry, push: boolean) {
    this.cur = e;
    if (push) history.pushState({ semel: e }, '');
    else history.replaceState({ ...(history.state as object | null), semel: e }, '');
    try { sessionStorage.setItem(KEY, JSON.stringify(e)); } catch { /* blocked: a refresh opens the first page */ }
  }

  private moved(to: Entry | undefined) {
    if (this.returning) { this.returning = false; return; }
    const cur = this.cur;
    if (!cur) return;
    const known = to?.run === cur.run ? to : undefined;
    // "back" with a window open closes the window and stays on the screen (a scan in progress stays: it has its own ✕)
    const dlg = document.querySelector<HTMLDialogElement>('dialog[open]');
    if (dlg && known && known.n !== cur.n) {
      if (!dlg.classList.contains('scanner')) dlg.close();
      this.returning = true;
      history.go(cur.n - known.n);
      return;
    }
    if (known) this.write(known, false);
    this.open(known?.spot ?? null, known?.y ?? 0);
  }
}
