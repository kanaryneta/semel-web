import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store';
import { Icon } from './common';

/** Signed out after 15 minutes without activity; two minutes before that, a window asks whether to stay. */
const IDLE_MS = 15 * 60_000;
const ASK_MS = 2 * 60_000;
/** Reading counts too: scrolling and moving the mouse, not only clicks and typing. */
const SIGNS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchmove'] as const;

export function IdleGuard() {
  const s = useStore();
  /** seconds left to answer, while the window is open */
  const [left, setLeft] = useState<number | null>(null);
  const asking = useRef(false);

  useEffect(() => {
    /** Checks the clock, not a count of ticks: a sleeping phone or a hidden tab stops the timers. */
    const check = () => {
      const quiet = Date.now() - s.lastActive;
      if (quiet >= IDLE_MS) { s.logout('נותקת אוטומטית אחרי 15 דקות בלי פעילות. היכנסו שוב כדי להמשיך.'); return false; }
      asking.current = quiet >= IDLE_MS - ASK_MS;
      setLeft(asking.current ? Math.ceil((IDLE_MS - quiet) / 1000) : null);
      return true;
    };
    // coming back after the time is up doesn't revive the session, and an open question waits for an answer
    const touch = () => { if (check() && !asking.current) s.lastActive = Date.now(); };
    const back = () => { if (document.visibilityState === 'visible') check(); };
    s.lastActive = Date.now();
    const tick = setInterval(check, 1000);
    SIGNS.forEach((x) => window.addEventListener(x, touch, { passive: true, capture: true }));
    document.addEventListener('visibilitychange', back);
    return () => {
      clearInterval(tick);
      SIGNS.forEach((x) => window.removeEventListener(x, touch, { capture: true }));
      document.removeEventListener('visibilitychange', back);
    };
  }, [s]);

  if (left === null) return null;
  return <StayDialog left={left} onStay={() => { asking.current = false; s.lastActive = Date.now(); setLeft(null); }} onLeave={() => void s.signOut()} />;
}

/** Closing it any way (Esc, "back") means staying. */
function StayDialog({ left, onStay, onLeave }: { left: number; onStay: () => void; onLeave: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); }, []);
  return (
    <dialog ref={ref} className="confirm stay" aria-labelledby="stay-title" aria-describedby="stay-text" onClose={onStay}>
      <div>
        <span className="stay-ico"><Icon name="clock" size={28} /></span>
        <h2 id="stay-title">עדיין כאן?</h2>
        <p id="stay-text">לא הייתה פעילות זמן מה. כדי לשמור על פרטי התלמידים, המערכת תתנתק בעוד:</p>
        <p className="stay-left num" role="timer">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</p>
        <button className="btn primary" autoFocus onClick={() => ref.current?.close()}>להישאר במערכת</button>
        <button className="btn quiet" onClick={onLeave}>התנתקות</button>
      </div>
    </dialog>
  );
}
