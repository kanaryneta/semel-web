import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as Press, type RefObject } from 'react';
import { canListen, joinText, listen, type Listening } from '../lib/speech';
import { useStore } from '../store';
import { Icon } from './common';

/** hold: a finger on the microphone; locked: hands free; busy: the last words are arriving; bin: thrown away */
type Mode = 'idle' | 'hold' | 'locked' | 'busy' | 'bin';
/** a press shorter than this is a tap */
const HOLD = 220;
/** how far the finger goes to throw away (sideways, over the text) or to lock (up), in pixels */
const AWAY = 95, UP = 70;
/** the lines on the screen, one for each TICK */
const LINES = 60, TICK = 90;

const Mic = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
    <rect x="9" y="3" width="6" height="11.500" rx="3" fill="currentColor" stroke="none" />
    <path d="M6 11.500a6 6 0 0 0 12 0M12 17.500V21" />
  </svg>
);
const Bin = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path className="v-lid" d="M5 7h14M10 7V4.800h4V7" />
    <path d="M6.500 9.500l.8 10.700h9.400l.8-10.700M10.300 12v5.500M13.700 12v5.500" />
  </svg>
);

/** a phone, held either way: at a computer the keyboard is quicker */
const PHONE = '(pointer:coarse) and (max-width:760px), (pointer:coarse) and (max-height:500px)';

/** only one field listens at a time: starting another one ends this one */
let active: (() => void) | null = null;

/**
 * A text field that can also be spoken into, with a round microphone beside it and the gestures of WhatsApp's voice
 * message: hold to record, slide sideways to throw away, slide up to lock and speak hands free; a tap starts hands free.
 * What was said becomes text in the field, to correct before saving.
 * The browser hands the voice to Google or Apple, so the microphone is only in the demo, where everyone is made up.
 */
export function VoiceText({ id, value, onChange, onEnter, placeholder, rows = 3, grow, autoFocus, box }: {
  id: string; value: string; onChange: (t: string) => void; placeholder?: string; rows?: number; autoFocus?: boolean;
  /** Enter ends the writing (and Shift+Enter is a new line) */
  onEnter?: () => void;
  /** one line that grows with the text */
  grow?: boolean;
  box?: RefObject<HTMLTextAreaElement | null>;
}) {
  const s = useStore();
  const [mode, setModeState] = useState<Mode>('idle');
  const at = useRef<Mode>('idle');
  const setMode = (m: Mode) => { at.current = m; setModeState(m); };
  const [live, setLive] = useState('');
  const [secs, setSecs] = useState(0);
  const [lines, setLines] = useState<number[]>([]);
  const [move, setMove] = useState({ x: 0, y: 0 });
  // the browser's ability is known only on the screen, not while the server draws the page
  const [able, setAble] = useState(false);
  useEffect(() => setAble(canListen() && matchMedia(PHONE).matches), []);
  const mic = able && s.demoData;

  const ear = useRef<Listening | null>(null);
  const press = useRef<{ x: number; y: number } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // what the field holds now, for a recording that ends later (or when the page is left)
  const now = useRef({ value, onChange, live });
  now.current = { value, onChange, live };

  const stopRef = useRef(() => { press.current = null; if (ear.current) { setMode('busy'); ear.current.stop(); } });
  const stop = stopRef.current;
  const start = (m: 'hold' | 'locked') => {
    if (at.current !== 'idle') return;
    active?.();
    setLive(''); setSecs(0); setLines([]); setMove({ x: 0, y: 0 });
    ear.current = listen({
      text: setLive,
      end: (t, err) => {
        ear.current = null;
        press.current = null;
        if (active === stop) active = null;
        if (t) now.current.onChange(joinText(now.current.value, t));
        setLive('');
        setMode('idle');
        if (err) s.warn(err);
        else if (!t) s.warn('לא נשמע דיבור. נסו שוב, קרוב יותר למיקרופון.');
      },
    });
    if (!ear.current) return;
    active = stop;
    navigator.vibrate?.(15);
    setMode(m);
  };

  const lock = () => { press.current = null; setMove({ x: 0, y: 0 }); navigator.vibrate?.(15); setMode('locked'); };
  const toss = () => {
    press.current = null;
    if (active === stop) active = null;
    ear.current?.cancel();
    ear.current = null;
    setLive('');
    setMove({ x: 0, y: 0 });
    navigator.vibrate?.(25);
    setMode('bin');
    timer.current = setTimeout(() => setMode('idle'), 1500);
  };

  const recording = mode === 'hold' || mode === 'locked';
  useEffect(() => {
    if (!recording) return;
    const t0 = Date.now() - secs * 1000;
    const t = setInterval(() => {
      setSecs(Math.floor((Date.now() - t0) / 1000));
      setLines((l) => [...l.slice(1 - LINES), ear.current?.level() ?? 0]);
    }, TICK);
    // another app, or the phone's screen went off: what was said so far is kept
    const hidden = () => { if (document.hidden) stop(); };
    document.addEventListener('visibilitychange', hidden);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', hidden); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recording]);
  // leaving the page in the middle: the words heard so far stay in the draft
  useEffect(() => () => {
    clearTimeout(timer.current);
    if (!ear.current) return;
    ear.current.cancel();
    ear.current = null;
    if (active === stop) active = null;
    const n = now.current;
    if (n.live) n.onChange(joinText(n.value, n.live));
  }, [stop]);

  const down = (e: Press<HTMLButtonElement>) => {
    if (at.current !== 'idle' || e.button !== 0) return;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* the finger is already up */ }
    press.current = { x: e.clientX, y: e.clientY };
    clearTimeout(timer.current);
    timer.current = setTimeout(() => start('hold'), HOLD);
  };
  const drag = (e: Press) => {
    if (!press.current || at.current !== 'hold') return;
    const x = Math.max(0, e.clientX - press.current.x), y = Math.max(0, press.current.y - e.clientY);
    if (x >= AWAY) toss();
    else if (y >= UP) lock();
    else setMove(x > y ? { x, y: 0 } : { x: 0, y });
  };
  const up = () => {
    if (!press.current) return;
    press.current = null;
    if (at.current === 'hold') { stop(); return; }
    clearTimeout(timer.current);
    start('locked');
  };
  /** the system took the finger (the question about the microphone, a call): go on hands free */
  const lost = () => {
    if (!press.current) return;
    press.current = null;
    clearTimeout(timer.current);
    if (at.current === 'hold') lock();
  };

  const clock = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
  const wave = <span className="v-wave" aria-hidden="true">{lines.map((n, i) => <i key={i} style={{ height: `${Math.round(12 + n * 88)}%` }} />)}</span>;
  const on = mode !== 'idle';
  // the height follows the text; also when the width changes (a phone turned, larger text)
  const own = useRef<HTMLTextAreaElement>(null);
  const field = box ?? own;
  const text = live ? joinText(value, live) : value;
  useLayoutEffect(() => {
    const el = field.current;
    if (!grow || !el) return;
    const fit = () => { el.style.height = 'auto'; el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`; el.style.overflowY = el.scrollHeight > el.clientHeight + 2 ? 'auto' : 'hidden'; };
    fit();
    let w = el.offsetWidth;
    const ro = new ResizeObserver(() => { if (el.offsetWidth !== w) { w = el.offsetWidth; fit(); } });
    ro.observe(el);
    return () => ro.disconnect();
  }, [grow, text, on, mic, field]);

  return (
    <div className={`voice${mic ? ' can' : ''}${on ? ' on' : ''}`}>
      <div className="v-box">
      <textarea className={`input${grow ? ' grow' : ''}`} id={id} ref={field} data-autofocus={onEnter ? true : undefined} rows={grow ? 1 : rows} autoFocus={autoFocus}
        enterKeyHint={onEnter ? 'done' : undefined} placeholder={placeholder} readOnly={on && mode !== 'bin'} value={text} onChange={(e) => onChange(e.target.value)}
        onKeyDown={onEnter && ((e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (mode === 'idle') onEnter(); } })} />
      {mic && (
        <div className={`v-bar v-is-${mode}`}>
          {mode === 'hold' && <><span className="v-red" aria-hidden="true"><Mic /></span><span className="v-time num">{clock}</span>{wave}
            <span className="v-slide small muted" style={{ opacity: 1 - move.x / AWAY, translate: `${move.x / 4}px 0` }}>החליקו לביטול ›</span></>}
          {mode === 'locked' && <><button type="button" className="v-toss" aria-label="מחיקת ההקלטה" onClick={toss}><Bin /></button><span className="v-time num">{clock}</span>{wave}</>}
          {mode === 'busy' && <span className="v-say small muted">רגע, כותבים את המילים האחרונות...</span>}
          {mode === 'bin' && <span className="v-bin" aria-hidden="true"><span className="v-fall"><Mic /></span><Bin /></span>}
          {mode === 'locked' || mode === 'busy' ? (
            <button type="button" key="done" className="v-mic" disabled={mode === 'busy'} aria-label="סיום ההקלטה והפיכה לטקסט" onClick={stop}><Icon name="check" size={20} /></button>
          ) : (
            <span className="v-hold" key="hold">
              {mode === 'hold' && (
                <span className="v-lock" aria-hidden="true" style={{ height: `${6.4 - (move.y / UP) * 2.4}rem` }}><Icon name="lock" size={20} /><b>⌃</b></span>
              )}
              <button type="button" className="v-mic" aria-label="הקלטה לטקסט" title="לחיצה להקלטה. הדיבור הופך לטקסט דרך גוגל או אפל, וההקלטה לא נשמרת." style={mode === 'hold' ? { translate: `${move.x}px ${-move.y}px` } : undefined}
                onPointerDown={down} onPointerMove={drag} onPointerUp={up} onPointerCancel={lost} onContextMenu={(e) => e.preventDefault()}
                // a keyboard or a screen reader: no holding
                onClick={(e) => { if (e.detail === 0 && mode === 'idle') start('locked'); }}><Mic /></button>
            </span>
          )}
          <span className="sr-only" role="status">{recording ? 'מקליטים' : mode === 'bin' ? 'ההקלטה נמחקה' : ''}</span>
        </div>
      )}
      </div>
      {recording && <span className="v-note small muted">הדיבור הופך לטקסט דרך גוגל או אפל. ההקלטה לא נשמרת.</span>}
    </div>
  );
}
