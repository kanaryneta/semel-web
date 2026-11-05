import type { DomainKey } from '../types';
import { DOMAINS, SCALES, isDomain, periodOf, word } from '../config/tik';
import { STUDENTS } from '../config/demoSchool';
import { isSkipped } from '../lib/logic';
import { useStore } from '../store';
import { Crumbs, MashovHint } from './common';

/** One statement at a time, the whole class or group in one list. */
export function BulkView() {
  const s = useStore();
  const u = s.curUnit();
  // a class picked inside a mixed group carries over: fill only that class's students
  const cls = u.group && s.ui.cls && u.ids.some((i) => STUDENTS[i].cls === s.ui.cls) ? s.ui.cls : null;
  const US = u.ids.map((i) => STUDENTS[i]).filter((x) => !cls || x.cls === cls).sort((a, b) => a.cls.localeCompare(b.cls));
  const doms = s.unitSecs(u).filter(isDomain) as DomainKey[];
  const d = s.ui.bulk.dom && doms.includes(s.ui.bulk.dom) ? s.ui.bulk.dom : doms[0];
  const D = DOMAINS[d];
  const idx = Math.min(s.ui.bulk.idx, D.items.length - 1);
  const it = D.items[idx];
  const sc = SCALES[D.scale];
  const ratedHere = US.filter((x) => isSkipped(s.rec(x.i), d) || s.rec(x.i).cur[d]?.[idx] !== undefined).length;
  const step = (n: number) => { s.setUi({ bulk: { dom: d, idx: Math.max(0, idx + n) } }); window.scrollTo({ top: 0 }); };

  return (
    <div className="stack" style={{ gap: '1.25rem' }}>
      <Crumbs last="מילוי מהיר" />
      <div className="stack" style={{ gap: '.4rem' }}>
        <h1>מילוי מהיר · {u.label}{cls && ` · ${cls}`}</h1>
        <p className="muted">בוחרים פרק ועוברים היגד אחרי היגד. כל התלמידים מופיעים ברשימה אחת, כך שלא צריך לפתוח כל תיק בנפרד.</p>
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
      </div>
      <div>
        {US.map((st) => {
          const r = s.rec(st.i);
          const name = <div className="nm">{st.first} {st.last}{u.group && !cls && <span className="small muted"> {st.cls}</span>}</div>;
          if (isSkipped(r, d)) {
            return <div className="brow skipped" key={st.i}>{name}<span className="chip skipped">סומן כתקין בדף הפתיחה · אין צורך</span></div>;
          }
          const v = r.cur[d]?.[idx];
          const pv = periodOf(st.cls).prev ? r.prev[d]?.[idx] : undefined;
          return (
            <div className="brow" key={st.i}>
              <div>
                {name}
                {pv !== undefined && <div className="small muted">קודם: {word(D.scale, pv)}</div>}
                {it.m && <div className="small"><MashovHint st={st} m={it.m} /></div>}
              </div>
              <div className="opts" role="group" aria-label={`${st.first} ${st.last}`}>
                {sc.opts.map(([val, lab]) => (
                  <button key={val} className="opt" aria-pressed={v === val} onClick={() => s.rate(st.i, d, idx, val)}>{lab}</button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      <div className="sec-foot">
        <button className="btn quiet" disabled={idx === 0} onClick={() => step(-1)}>→ ההיגד הקודם</button>
        <span className="saved">✓ נשמר אוטומטית</span>
        {idx < D.items.length - 1
          ? <button className="btn primary" onClick={() => step(1)}>ההיגד הבא ←</button>
          : <button className="btn primary" onClick={() => s.openUnit(u.key)}>סיום הפרק, חזרה לרשימה</button>}
      </div>
    </div>
  );
}
