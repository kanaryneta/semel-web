/**
 * A bottom sheet closes with a swipe down, as on an iPhone: the sheet follows the finger,
 * and on letting go it either leaves (far enough, or a quick flick) or springs back.
 * When the sheet's content is scrolled, the swipe scrolls it as usual; from its top, it moves the sheet.
 */
export function sheetSwipe(sheet: HTMLDialogElement, close: () => void): () => void {
  let y0 = 0, x0 = 0, dy = 0, drag = false, watching = false;
  let last = { y: 0, t: 0 }, speed = 0;

  /** Is it a sheet now? On a wide screen the same panel stands at the side. */
  const isSheet = () => matchMedia('(max-width:760px)').matches;
  /** Something between the finger and the sheet is scrolled down (or the sheet itself): let it scroll back first. */
  const scrolled = (from: EventTarget | null) => {
    for (let el = from as HTMLElement | null; el; el = el.parentElement) {
      if (el.scrollTop > 0) return true;
      if (el === sheet) return false;
    }
    return false;
  };
  const move = (px: number) => {
    sheet.style.transform = px ? `translateY(${px}px)` : '';
    sheet.style.setProperty('--away', String(Math.min(1, px / sheet.offsetHeight)));
  };

  const start = (e: TouchEvent) => {
    const t = e.touches[0];
    // on the grey area around the sheet, a tap closes it (the dialog's own click)
    const inside = t.clientY >= sheet.getBoundingClientRect().top;
    watching = e.touches.length === 1 && inside && isSheet() && !scrolled(e.target);
    drag = false; dy = 0; speed = 0;
    y0 = t.clientY; x0 = t.clientX;
    last = { y: t.clientY, t: e.timeStamp };
  };
  const moving = (e: TouchEvent) => {
    if (!watching) return;
    const t = e.touches[0];
    dy = t.clientY - y0;
    if (!drag) {
      // decided on the first movement: down moves the sheet, anything else is a scroll or a tap
      if (!dy && t.clientX === x0) return;
      if (dy <= Math.abs(t.clientX - x0) || !e.cancelable) { watching = false; return; }
      drag = true;
      sheet.style.transition = 'none';
    }
    e.preventDefault();
    const dt = e.timeStamp - last.t;
    if (dt > 0) speed = (t.clientY - last.y) / dt;
    last = { y: t.clientY, t: e.timeStamp };
    move(Math.max(0, dy));
  };
  const end = (e: TouchEvent) => {
    if (!drag) { watching = false; return; }
    drag = watching = false;
    // held still before letting go: not a flick
    if (e.timeStamp - last.t > 80) speed = 0;
    const leaves = e.type === 'touchend' && (dy > sheet.offsetHeight * 0.3 || (speed > 0.5 && dy > 24));
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    sheet.style.transition = calm ? 'none' : 'transform .24s cubic-bezier(.2,.8,.2,1)';
    if (!leaves) { move(0); return; }
    move(sheet.offsetHeight);
    setTimeout(close, calm ? 0 : 200);
  };

  sheet.addEventListener('touchstart', start, { passive: true });
  sheet.addEventListener('touchmove', moving, { passive: false });
  sheet.addEventListener('touchend', end);
  sheet.addEventListener('touchcancel', end);
  return () => {
    sheet.removeEventListener('touchstart', start);
    sheet.removeEventListener('touchmove', moving);
    sheet.removeEventListener('touchend', end);
    sheet.removeEventListener('touchcancel', end);
  };
}
