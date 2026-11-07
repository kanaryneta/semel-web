import type { DomainKey, StudentRecord } from '../../types';
import { DOMAINS, SCALES, periodOf, word } from '../../config/tik';
import { ROLES, STUDENTS } from '../../config/demoSchool';
import { isSkipped } from '../../lib/logic';
import { fmtDate } from '../../lib/util';
import { useStore } from '../../store';
import { HelpNote, MashovHint, Saves } from '../common';
import { SecHead } from './SecHead';

export function ByLine({ r, d }: { r: StudentRecord; d: DomainKey }) {
  const by = r.by[d] ?? [];
  if (!by.length) return <span>עדיין לא מולא</span>;
  return (
    <span>מילאו: {by.map((b, k) => (
      <span key={k}>{k > 0 && ' · '}<b>{b.name ?? ROLES[b.role].name}</b> ({b.as ?? (b.name ? 'מחנך/ת' : ROLES[b.role].short)}, {fmtDate(b.date)})</span>
    ))}</span>
  );
}

export function RatingSection({ sid, d }: { sid: number; d: DomainKey }) {
  const s = useStore();
  const D = DOMAINS[d];
  const r = s.rec(sid);
  const st = STUDENTS[sid];
  const sc = SCALES[D.scale];
  const cur = r.cur[d] ?? {};
  const n = D.items.length;
  const got = Object.keys(cur).length;
  const mine = (r.by[d] ?? []).some((b) => s.isMine(b));
  const per = periodOf(st.cls);

  const meta = (
    <>
      <div className="meta"><span>תקופת מילוי: <b>{per.cur}</b></span><span>·</span><span>ממלאים: {D.who}</span></div>
      <div className="meta"><ByLine r={r} d={d} />{D.multi && <span className="chip empty">רצוי כמה בעלי תפקיד</span>}</div>
    </>
  );

  if (isSkipped(r, d)) {
    return (
      <>
        <SecHead sec={d}>{meta}</SecHead>
        <div className="note skip">
          <b>אין צורך למלא את הפרק הזה.</b>
          <p>בדף הפתיחה סומן: ״{D.screen}״: <b>כן</b>. לפי הנחיות התיק, התחום נרשם כחוזק בעמוד 20 ואין צורך בשאלות ההרחבה.</p>
          <div><button className="btn sm quiet" onClick={() => s.forceFill(sid, d)}>בכל זאת למלא את הפרק</button></div>
        </div>
      </>
    );
  }

  const alertOn = D.items.some((it, ii) => it.alert && cur[ii] !== undefined && cur[ii] <= 4);
  const hasPrev = per.prev !== null && Object.keys(r.prev[d] ?? {}).length > 0;

  return (
    <>
      <SecHead sec={d}>{meta}</SecHead>
      <HelpNote id="rating" title="איך ממלאים"
        actions={hasPrev && got < n && <button className="btn sm" onClick={() => s.copyPrev(sid, d)}>העתקת הדירוגים מהתקופה הקודמת ({per.prev}) כנקודת התחלה</button>}>
        <p>{sc.note}. לוחצים על המילה המתאימה. אפשר לשנות בכל רגע.{D.help && ` ${D.help}`}</p>
      </HelpNote>
      {alertOn && (
        <div className="note alert" role="alert">
          <b>סימנת דירוג בהיגד רגיש.</b>
          <p>בגרסה האמיתית נשלחת מיד התראה ליועצת השכבה{s.counsellorOf(sid) && ` (${s.counsellorOf(sid)})`}, לפי נוהל בית הספר. ההתראה לא מחליפה פנייה ישירה אליה.</p>
        </div>
      )}
      <div className="items">
        {D.items.map((it, ii) => {
          const v = cur[ii];
          const pv = per.prev ? r.prev[d]?.[ii] : undefined;
          const note = r.notes[d]?.[ii] ?? '';
          return (
            <div className="item" key={ii}>
              <div className="stmt">{it.t}</div>
              <div className="sub">
                {it.h && <span>{it.h}</span>}
                {it.m && <MashovHint st={st} m={it.m} />}
                {pv !== undefined && <span>בתקופה הקודמת ({per.prev}): <b>{word(D.scale, pv)}</b></span>}
              </div>
              <div className="opts" role="group" aria-label={it.t}>
                {sc.opts.map(([val, lab]) => (
                  <button key={val} className={`opt ${pv === val && v === undefined ? 'was' : ''}`} aria-pressed={v === val}
                    onClick={() => s.rate(sid, d, ii, val)}>{lab}</button>
                ))}
              </div>
              <details className="more" open={!!note}>
                <summary>{note ? 'הערה' : 'הוספת הערה'}</summary>
                <Saves value={note}>
                  <textarea className="input" rows={2} placeholder="הערה קצרה (לא חובה)" value={note}
                    aria-label={`הערה: ${it.t}`} onChange={(e) => s.setNote(sid, d, ii, e.target.value)} />
                </Saves>
              </details>
            </div>
          );
        })}
      </div>
      {got === n && !mine && (
        <div className="note info">
          <b>כל ההיגדים כבר דורגו.</b>
          <p>אפשר לשנות דירוג, או לאשר שהדירוגים מתאימים גם לפי ההיכרות שלך עם התלמיד/ה.</p>
          <div><button className="btn primary" onClick={() => s.confirmRatings(sid, d)}>הדירוגים מתאימים, אני מאשר/ת</button></div>
        </div>
      )}
      <p className="small muted num">דורגו {got} מתוך {n} היגדים</p>
    </>
  );
}
