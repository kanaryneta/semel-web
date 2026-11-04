import { DOMAINS } from '../../config/tik';
import { analyze } from '../../lib/logic';
import { filled } from '../../lib/util';
import { useStore } from '../../store';
import { SecHead } from './SecHead';

/** Page 20: a draft built from every teacher's ratings, which the homeroom teacher edits and approves. */
export function StrengthsSection({ sid }: { sid: number }) {
  const s = useStore();
  const r = s.rec(sid);
  const a = analyze(r);
  const st = r.strengths;
  return (
    <>
      <SecHead sec="strengths"><div className="meta">חוזקות ותחומים לחיזוק העולים מהפרופיל, מהדיווחים ומהנתונים</div></SecHead>
      <div className="note info">
        <b>המערכת הכינה טיוטה מתוך הדירוגים של כל המורים.</b>
        <p>עוברים עליה, מתקנים מה שצריך ומאשרים. היגד שדורג 1 או 2 מופיע בתחומים לחיזוק.</p>
        <div className="row">
          {a.strong.map((x) => <span key={x.d} className="chip done">{DOMAINS[x.d].title}</span>)}
          {a.weak.map((x) => <span key={x.d} className="chip bad">{DOMAINS[x.d].title}</span>)}
        </div>
        <div><button className="btn sm" onClick={() => s.redraft(sid)}>{filled(st.s) || filled(st.w) ? 'הכנת טיוטה מחדש' : 'הכנת טיוטה אוטומטית'}</button></div>
      </div>
      <div className="two">
        <div className="field"><label htmlFor="st-s">חוזקות ותחומים שבהם לא נמצא קושי</label>
          <textarea className="input" id="st-s" rows={7} value={st.s} onChange={(e) => s.setStrength(sid, 's', e.target.value)} /></div>
        <div className="field"><label htmlFor="st-w">תחומים לחיזוק</label>
          <textarea className="input" id="st-w" rows={7} value={st.w} onChange={(e) => s.setStrength(sid, 'w', e.target.value)} /></div>
      </div>
      {st.ok
        ? <div className="note ok"><b>העמוד אושר.</b><p>אפשר עדיין לערוך. כל שינוי יישמר.</p></div>
        : <div><button className="btn primary" onClick={() => s.approveStrengths(sid)}>אישור העמוד</button></div>}
    </>
  );
}
