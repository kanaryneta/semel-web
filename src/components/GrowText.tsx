import { useLayoutEffect, useRef, type RefObject, type TextareaHTMLAttributes } from 'react';

/** Keeps a text box as tall as its text: one line when empty, and another line whenever the text needs it. */
export function useGrow(field: RefObject<HTMLTextAreaElement | null>, ...when: unknown[]) {
  useLayoutEffect(() => {
    const el = field.current;
    if (!el) return;
    const fit = () => {
      // measuring makes the box short for a moment, which at the end of a page could move the page
      const y = window.scrollY;
      el.style.height = 'auto';
      el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`;
      if (window.scrollY !== y) window.scrollTo({ top: y, behavior: 'instant' });
    };
    fit();
    // also when the width or the text size changes: a phone turned, a closed part opened, larger text
    const size = () => `${el.offsetWidth} ${getComputedStyle(el).fontSize}`;
    let last = size();
    const ro = new ResizeObserver(() => { const now = size(); if (now !== last) { last = now; fit(); } });
    ro.observe(el);
    ro.observe(document.body);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [field, ...when]);
}

/** A text box of one line that grows while writing. `single`: a short answer, where Enter doesn't start a new line. */
export function GrowText({ value, onText, single, onEnter, ...rest }: Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'onChange' | 'rows'> & {
  value: string; onText: (t: string) => void; single?: boolean;
  /** Enter ends the writing (and Shift+Enter is a new line) */
  onEnter?: () => void;
}) {
  const field = useRef<HTMLTextAreaElement>(null);
  useGrow(field, value);
  return (
    <textarea {...rest} className="input" ref={field} rows={1} value={value} enterKeyHint={single || onEnter ? 'done' : undefined}
      onChange={(e) => onText(single ? e.target.value.replace(/\s*\n\s*/g, ' ') : e.target.value)}
      onKeyDown={single || onEnter ? (e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing && !(onEnter && e.shiftKey)) { e.preventDefault(); onEnter?.(); } } : undefined} />
  );
}
