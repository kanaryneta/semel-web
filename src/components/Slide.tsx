import { useCallback, useEffect, useLayoutEffect, useRef, type HTMLAttributes } from 'react';

/** The chosen button of a row: pressed, or the current page. */
const CHOSEN = ':scope > [aria-pressed="true"], :scope > [aria-current="page"]';

/**
 * A row of buttons, one of them chosen: its background is one shape that slides to the next chosen button
 * (the bottom bar, the pages at the top, the class tabs, text size). The buttons are its direct children.
 */
export function Slide({ as: Tag = 'div', className = '', children, ...rest }: { as?: 'div' | 'nav' | 'span' } & HTMLAttributes<HTMLElement>) {
  const row = useRef<HTMLElement | null>(null);
  const pill = useRef<HTMLElement>(null);
  /** the button the shape is on now */
  const on = useRef<Element | null>(null);

  const place = useCallback(() => {
    const p = pill.current;
    const b = row.current?.querySelector<HTMLElement>(CHOSEN) ?? null;
    if (!p) return;
    // nothing chosen, or the row is hidden at this screen width
    if (!b || !b.offsetWidth) { p.style.opacity = '0'; on.current = null; return; }
    const moved = !!on.current && on.current !== b;
    // only a move from button to button slides; the first place, and a change of size, are immediate
    p.style.transition = moved ? '' : 'none';
    p.style.opacity = '1';
    p.style.translate = `${b.offsetLeft}px ${b.offsetTop}px`;
    p.style.width = `${b.offsetWidth}px`;
    p.style.height = `${b.offsetHeight}px`;
    on.current = b;
    // it swells a little on the way, and settles
    if (moved && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      p.animate({ scale: ['1', '1.05 1.12', '1'] }, { duration: 380, easing: 'ease-in-out' });
    }
  }, []);

  useLayoutEffect(place);
  useEffect(() => {
    const el = row.current;
    if (!el) return;
    // a size change while it slides must not cut the slide short: only when the row itself changed
    let w = el.offsetWidth, h = el.offsetHeight;
    const ro = new ResizeObserver(() => {
      if (el.offsetWidth === w && el.offsetHeight === h) return;
      w = el.offsetWidth; h = el.offsetHeight;
      place();
    });
    ro.observe(el);
    // the font arrives after the first drawing, and changes the buttons' widths
    void document.fonts?.ready.then(place);
    return () => ro.disconnect();
  }, [place]);

  return (
    <Tag ref={(el: HTMLElement | null) => { row.current = el; }} className={`${className} slide`} {...rest}>
      <i ref={pill} className="slide-pill" aria-hidden="true" />
      {children}
    </Tag>
  );
}
