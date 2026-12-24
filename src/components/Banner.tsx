import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { useStore, type Toast } from '../store';
import { Icon, initials } from './common';

/**
 * The banner that comes down from the top, as a notification on a phone: what an action did, or something new in the bell.
 * A press opens what it is about, a swipe up sends it away, "ביטול" puts back what was done.
 * It is a popover, so it also shows over an open dialog.
 */
export function Banner() {
  const s = useStore();
  const now = s.ui.toast;
  // the last one stays drawn while it leaves
  const [t, setT] = useState<Toast | null>(now);
  const box = useRef<HTMLDivElement>(null);
  const from = useRef<number | null>(null);
  const swiped = useRef(false);
  useEffect(() => {
    if (now) { setT(now); return; }
    const out = setTimeout(() => setT(null), 260);
    return () => clearTimeout(out);
  }, [now]);
  const id = t?.id;
  useEffect(() => {
    const el = box.current;
    if (!el?.showPopover) return;
    // closed and opened again: above a dialog that opened since the last one
    if (el.matches(':popover-open')) el.hidePopover();
    if (id) el.showPopover();
  }, [id]);

  const move = (e: PointerEvent) => {
    if (from.current === null || !box.current) return;
    const dy = Math.min(0, e.clientY - from.current);
    if (dy < -6) swiped.current = true;
    box.current.style.transform = dy ? `translateY(${dy}px)` : '';
  };
  const end = (e: PointerEvent) => {
    if (from.current === null) return;
    const far = e.clientY - from.current < -24;
    from.current = null;
    if (box.current) box.current.style.transform = '';
    if (far) s.closeToast();
  };

  return (
    <>
      <div className="sr-only" role="status" aria-live="polite">{now && `${now.title}. ${now.sub ?? ''}`}</div>
      <div ref={box} className="banner" popover="manual"
        onPointerEnter={(e) => { if (e.pointerType === 'mouse') s.holdToast(true); }}
        onPointerLeave={(e) => { end(e); if (e.pointerType === 'mouse') s.holdToast(false); }}
        onFocus={() => s.holdToast(true)} onBlur={() => s.holdToast(false)}
        onPointerDown={(e) => { from.current = e.clientY; swiped.current = false; }} onPointerMove={move} onPointerUp={end} onPointerCancel={end}
        onClickCapture={(e) => { if (swiped.current) { swiped.current = false; e.stopPropagation(); } }}>
        {t && (
          <div key={t.id} className={`banner-in ${t.tone}${now ? '' : ' out'}`}>
            <button className="banner-main" onClick={() => s.pressToast()}>
              <span className="banner-ico" aria-hidden="true">{t.who ? initials(t.who) : <Icon name={t.icon} size={20} />}</span>
              <span className="banner-txt"><b>{t.title}</b>{t.sub && <span>{t.sub}</span>}</span>
            </button>
            {t.undo && <button className="banner-undo" onClick={() => s.undoToast()}>ביטול</button>}
            {t.stay && <button className="banner-x" aria-label="סגירת ההודעה" onClick={() => s.closeToast()}><Icon name="close" size={18} /></button>}
          </div>
        )}
      </div>
    </>
  );
}
