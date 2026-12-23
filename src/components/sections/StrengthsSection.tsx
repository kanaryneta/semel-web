import { useState } from 'react';
import type { DomainKey } from '../../types';
import { DOMAINS } from '../../config/tik';
import { analyze } from '../../lib/logic';
import { filled } from '../../lib/util';
import { useStore } from '../../store';
import { SecHead } from './SecHead';
import { ConfirmDialog, Saves } from '../common';

/** Page 20: a draft built from every teacher's ratings, which the homeroom teacher edits and approves. */
export function StrengthsSection({ sid }: { sid: number }) {
  const s = useStore();
  const r = s.rec(sid);
  const a = analyze(r);
  const st = r.strengths;
  const ex = st.exclude ?? [];
  const [ask, setAsk] = useState(false);

  const chip = (d: DomainKey, kind: 's' | 'w') => {
    const on = !ex.includes(d);
    return (
      <button key={d} className={`tag ${kind === 's' ? 'strong' : 'weak'}`} aria-pressed={on}
        title={on ? 'לחיצה מוציאה מהטיוטה' : 'לחיצה מחזירה לטיוטה'} onClick={() => s.toggleStrengthDomain(sid, d, kind)}>
        <span aria-hidden="true">{on ? '✓' : '✕'}</span>{DOMAINS[d].title}
      </button>
    );
  };

  return (
    <>
      <SecHead sec="strengths"><div className="meta">חוזקות ותחומים לחיזוק העולים מהפרופיל, מהדיווחים ומהנתונים</div></SecHead>
      <div className="note info">
        <b>המערכת הכינה טיוטה מתוך הדירוגים של כל המורים.</b>
        <p>עוברים עליה, מתקנים מה שצריך ומאשרים. היגד שדורג 1 או 2 מופיע בתחומים לחיזוק.</p>
        <div><button className="btn sm" onClick={() => (s.redraftReplaces(sid) ? setAsk(true) : s.redraft(sid))}>{filled(st.s) || filled(st.w) ? 'הכנת טיוטה מחדש' : 'הכנת טיוטה אוטומטית'}</button></div>
      </div>

      {(a.strong.length > 0 || a.weak.length > 0) && (
        <div className="stack" style={{ gap: '.75rem' }}>
          <p className="small muted">תחום שלא מתאים לכתוב בטיוטה? לוחצים עליו והוא יוצא ממנה. לחיצה נוספת מחזירה אותו.</p>
          {a.strong.length > 0 && (
            <div className="stack" style={{ gap: '.4rem' }}>
              <span className="tag-group">חוזקות שהמערכת מצאה</span>
              <div className="tags" role="group" aria-label="חוזקות שהמערכת מצאה">{a.strong.map((x) => chip(x.d, 's'))}</div>
            </div>
          )}
          {a.weak.length > 0 && (
            <div className="stack" style={{ gap: '.4rem' }}>
              <span className="tag-group">תחומים לחיזוק שהמערכת מצאה</span>
              <div className="tags" role="group" aria-label="תחומים לחיזוק שהמערכת מצאה">{a.weak.map((x) => chip(x.d, 'w'))}</div>
            </div>
          )}
        </div>
      )}

      <div className="two">
        <div className="field"><label htmlFor="st-s">חוזקות ותחומים שבהם לא נמצא קושי</label>
          <Saves value={st.s}><textarea className="input" id="st-s" rows={7} value={st.s} onChange={(e) => s.setStrength(sid, 's', e.target.value)} /></Saves></div>
        <div className="field"><label htmlFor="st-w">תחומים לחיזוק</label>
          <Saves value={st.w}><textarea className="input" id="st-w" rows={7} value={st.w} onChange={(e) => s.setStrength(sid, 'w', e.target.value)} /></Saves></div>
      </div>
      {st.ok
        ? <div className="note ok"><b>העמוד אושר.</b><p>אפשר עדיין לערוך. כל שינוי יישמר.</p></div>
        : <div><button className="btn primary" onClick={() => s.approveStrengths(sid)}>אישור העמוד</button></div>}
      {ask && (
        <ConfirmDialog title="להכין טיוטה מחדש?" yes="כן, להחליף את הטקסט" danger onYes={() => s.redraft(sid)} onClose={() => setAsk(false)}>
          <p>הטקסט שכתוב עכשיו בחוזקות ובתחומים לחיזוק יוחלף בטיוטה חדשה מהדירוגים. מה שנכתב או תוקן ידנית יימחק{st.ok ? ', והעמוד יצטרך אישור מחדש' : ''}.</p>
        </ConfirmDialog>
      )}
    </>
  );
}
