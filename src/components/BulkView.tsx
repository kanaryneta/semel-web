import { useEffect, useRef, useState } from 'react';
import type { DomainKey } from '../types';
import { DOMAINS, SCALES, isDomain, periodOf, word } from '../config/tik';
import { STUDENTS } from '../config/demoSchool';
import { isSkipped } from '../lib/logic';
import { byName } from '../lib/util';
import { useStore } from '../store';
import { Avatar, Crumbs, MashovHint, SaveStatus } from './common';

/** One statement at a time, the whole class or group in one list. */
export function BulkView() {
  const s = useStore();
  const u = s.curUnit();
  // a class picked inside a mixed group carries over: fill only that class's students
  const cls = u.group && s.ui.cls && u.ids.some((i) => STUDENTS[i].cls === s.ui.cls) ? s.ui.cls : null;
  const US = u.ids.map((i) => STUDENTS[i]).filter((x) => !cls || x.cls === cls).sort((a, b) => a.cls.localeCompare(b.cls) || byName(a, b));
  const doms = s.unitSecs(u).filter(isDomain) as DomainKey[];
  const d = s.ui.bulk.dom && doms.includes(s.ui.bulk.dom) ? s.ui.bulk.dom : doms[0];
  const D = DOMAINS[d];
  const idx = Math.min(s.ui.bulk.idx, D.items.length - 1);
  const it = D.items[idx];
  const sc = SCALES[D.scale];
  const ratedHere = US.filter((x) => isSkipped(s.rec(x.i), d) || s.rec(x.i).cur[d]?.[idx] !== undefined).length;
  /** every statement of a chapter is rated for every student in the list (or the chapter isn't needed for them) */
  const full = (x: DomainKey) => US.every((st) => isSkipped(s.rec(st.i), x) || DOMAINS[x].items.every((_, k) => s.rec(st.i).cur[x]?.[k] !== undefined));
  /** the next chapter with something left to fill, going round to the first ones */
  const at = doms.indexOf(d);
  const nextDom = [...doms.slice(at + 1), ...doms.slice(0, at)].find((x) => !full(x));
  const toDom = (x: DomainKey) => { s.setUi({ bulk: { dom: x, idx: 0 } }); window.scrollTo({ top: 0 }); };
  const step = (n: number) => { s.setUi({ bulk: { dom: d, idx: Math.max(0, idx + n) } }); window.scrollTo({ top: 0 }); };

  /* keyboard: 1–5 rates the highlighted student and moves to the next one; ↑↓ move; Enter goes to the next statement */
  const open = US.filter((x) => !isSkipped(s.rec(x.i), d)).map((x) => x.i);
  const firstUnrated = () => open.find((i) => s.rec(i).cur[d]?.[idx] === undefined) ?? open[0];
  const [active, setActive] = useState<number | undefined>(firstUnrated);
  // a new statement or chapter starts at the first student still to rate
  useEffect(() => { setActive(firstUnrated()); }, [d, idx, cls]);

  /** the chapter was just completed: in a moment the next one opens by itself */
  const [leaving, setLeaving] = useState<DomainKey | null>(null);
  useEffect(() => {
    if (!leaving) return;
    const t = setTimeout(() => { setLeaving(null); toDom(leaving); s.toast(`״${D.title}״ הושלם. עברנו לפרק ״${DOMAINS[leaving].title}״.`); }, 900);
    return () => clearTimeout(t);
  }, [leaving]);
  // choosing another statement or chapter cancels it
  useEffect(() => { setLeaving(null); }, [d, idx, cls]);

  /** Every rating here goes through this: one that completes the chapter leads to the next. */
  const rate = (sid: number, val: number) => {
    const was = full(d);
    s.rate(sid, d, idx, val);
    if (was || !full(d)) { setLeaving(null); return; }
    if (nextDom) setLeaving(nextDom);
    else s.toast('כל הפרקים מולאו לכל התלמידים ברשימה.');
  };
  const after = (i: number) => open[open.indexOf(i) + 1];
  const pick = (i: number, val: number) => {
    if (s.rec(i).cur[d]?.[idx] !== val) rate(i, val);
    setActive(after(i));
  };
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest('input, textarea, select')) return;
    const at = active !== undefined ? open.indexOf(active) : -1;
    const n = Number(e.key);
    if (n >= 1 && n <= sc.opts.length && active !== undefined) pick(active, sc.opts[n - 1][0]);
    else if (e.key === 'ArrowDown') setActive(open[Math.min(at + 1, open.length - 1)]);
    else if (e.key === 'ArrowUp') setActive(open[Math.max(at - 1, 0)]);
    else if (e.key === 'Enter' && active === undefined && (e.target as HTMLElement).tagName !== 'BUTTON') {
      if (idx < D.items.length - 1) step(1);
      else if (nextDom) toDom(nextDom);
    } else return;
    e.preventDefault();
  };
  useEffect(() => {
    const h = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);
  const activeRow = useRef<HTMLDivElement>(null);
  useEffect(() => { activeRow.current?.scrollIntoView({ block: 'nearest' }); }, [active]);

  return (
    <div className="stack" style={{ gap: '1.25rem' }}>
      <Crumbs last="מילוי מהיר" />
      <div className="stack" style={{ gap: '.4rem' }}>
        <h1>מילוי מהיר · {u.label}{cls && ` · ${cls}`}</h1>
        <p className="muted">בוחרים פרק ועוברים היגד אחרי היגד. כל התלמידים מופיעים ברשימה אחת, כך שלא צריך לפתוח כל תיק בנפרד. כשפרק מתמלא, הפרק הבא נפתח מעצמו.</p>
      </div>
      <div className="domchips" role="group" aria-label="בחירת פרק">
        {doms.map((x) => {
          const c = US.filter((st) => ['done', 'skipped'].includes(s.secState(st.i, x))).length;
          return (
            <button key={x} aria-pressed={x === d} onClick={() => s.setUi({ bulk: { dom: x, idx: 0 } })}>
              {DOMAINS[x].title} <span className="num muted small">{c}/{US.length}</span>
            </button>
          );
        })}
      </div>
      <div className="bulk-stmt">
        <div className="spread">
          <span className="small"><b>היגד {idx + 1} מתוך {D.items.length}</b> · {D.title} · {periodOf(u.grade).cur}</span>
          <span className="small num">דורגו {ratedHere} מתוך {US.length} תלמידים</span>
        </div>
        <div className="stmt">{it.t}</div>
        {it.h && <p className="small">{it.h}</p>}
        <p className="small muted">{sc.note}</p>
        <p className="small kbd-hint">
          {active !== undefined
            ? <>במקלדת: מקישים <kbd>1</kbd>–<kbd>{sc.opts.length}</kbd> לדירוג התלמיד/ה המסומן/ת, וממשיכים אוטומטית לבא/ה. <kbd>↑</kbd> <kbd>↓</kbd> למעבר בין תלמידים.</>
            : <>{idx < D.items.length - 1 ? <>עברת על כל התלמידים. <kbd>Enter</kbd> להיגד הבא.</> : nextDom ? <>עברת על כל התלמידים בהיגד האחרון בפרק. <kbd>Enter</kbd> לפרק הבא.</> : 'עברת על כל התלמידים בהיגד האחרון בפרק.'}</>}
        </p>
      </div>
      <div>
        {US.map((st) => {
          const r = s.rec(st.i);
          const name = <div className="nm"><Avatar st={st} /><span>{st.first} {st.last}{u.group && !cls && <span className="small muted"> {st.cls}</span>}</span></div>;
          if (isSkipped(r, d)) {
            return <div className="brow skipped" key={st.i}>{name}<span className="chip skipped">סומן כתקין בדף הפתיחה · אין צורך</span></div>;
          }
          const v = r.cur[d]?.[idx];
          const pv = periodOf(st.cls).prev ? r.prev[d]?.[idx] : undefined;
          return (
            <div className={`brow${active === st.i ? ' active' : ''}`} key={st.i} ref={active === st.i ? activeRow : undefined}
              aria-current={active === st.i ? 'true' : undefined}>
              <div>
                {name}
                {pv !== undefined && <div className="small muted">קודם: {word(D.scale, pv)}</div>}
                {it.m && <div className="small"><MashovHint st={st} m={it.m} /></div>}
              </div>
              <div className="opts" role="group" aria-label={`${st.first} ${st.last}`}>
                {sc.opts.map(([val, lab], k) => (
                  <button key={val} className="opt" aria-pressed={v === val}
                    onClick={() => { rate(st.i, val); setActive(v === val ? st.i : after(st.i)); }}>
                    {active === st.i && <kbd className="opt-key" aria-hidden="true">{k + 1}</kbd>}{lab}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      <div className="sec-foot">
        <button className="btn quiet" disabled={idx === 0} onClick={() => step(-1)}>→ ההיגד הקודם</button>
        <SaveStatus />
        {idx < D.items.length - 1
          ? <button className="btn primary" onClick={() => step(1)}>ההיגד הבא ←</button>
          : nextDom
            ? <button className="btn primary" onClick={() => toDom(nextDom)}>לפרק הבא: {DOMAINS[nextDom].title} ←</button>
            : <button className="btn primary" onClick={() => s.openUnit(u.key)}>סיום, חזרה לרשימה</button>}
      </div>
    </div>
  );
}
