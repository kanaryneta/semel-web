import type { DomainKey } from '../types';
import { DOMAINS, DOMAIN_ORDER, PERIOD, periodOf } from '../config/tik';
import { HOMEROOM, STUDENTS } from '../config/demoSchool';
import { isSkipped } from '../lib/logic';
import { useStore } from '../store';
import { Crumbs } from './common';
import { ByLine } from './sections/RatingSection';

/** The whole file in the Ministry's layout. Sections the teacher may not see stay hidden here too. */
export function PrintView() {
  const s = useStore();
  const sid = s.ui.sid;
  const st = STUDENTS[sid];
  const r = s.rec(sid);
  const seesPrivate = s.roleKey === 'yoetzet' || s.isHomeroomOf(sid);
  // the file's table covers two school years; ז׳ fills the first year's columns, later grades the second's
  const per = periodOf(st.cls);
  const [y1, y2] = per.prev ? [per.prev.split(' ')[0], per.grade] : [per.grade, 'ח׳'];
  const onFirstYear = !per.prev;

  const domainTable = (d: DomainKey) => {
    const D = DOMAINS[d];
    // notes on the emotional page stay with the homeroom teacher and the counsellor
    const hideNotes = !seesPrivate && d === 'emotional';
    if (isSkipped(r, d)) return <p className="small">סומן בדף הפתיחה: ״{D.screen}״: כן. התחום נרשם כחוזק.</p>;
    return (
      <>
        <div className="tbl-wrap">
          <table>
            <thead><tr><th>ההיגד</th><th>{y1} · {PERIOD.date}</th><th>{y1} · 31.5</th><th>{y2} · {PERIOD.date}</th><th>{y2} · 31.5</th><th>הערות</th></tr></thead>
            <tbody>
              {D.items.map((it, ii) => (
                <tr key={ii}>
                  <td>{it.t}</td>{onFirstYear
                    ? <><td className="c"><b>{r.cur[d]?.[ii] ?? ''}</b></td><td className="c" /><td className="c" /><td className="c" /></>
                    : <><td className="c">—</td><td className="c">{r.prev[d]?.[ii] ?? ''}</td><td className="c"><b>{r.cur[d]?.[ii] ?? ''}</b></td><td className="c" /></>}<td className="small">{hideNotes ? '' : r.notes[d]?.[ii] ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="small muted"><ByLine r={r} d={d} />{hideNotes && ' · ההערות בפרק הזה גלויות רק למחנך/ת וליועצת.'}</p>
      </>
    );
  };

  const hobbies = [(r.form.hobbies.tags ?? []).join(' · '), r.form.hobbies.text].filter(Boolean).join('. ');

  return (
    <div className="stack" style={{ gap: '1.25rem' }}>
      {s.fills
        ? <Crumbs last="התיק המלא" mid={<button onClick={() => s.openStudent(sid)}>{st.first} {st.last}</button>} />
        : <Crumbs last={`${st.first} ${st.last} · התיק המלא`} />}
      <div className="note info">
        <b>כך ייראה התיק בפורמט של משרד החינוך.</b>
        <p>בגרסה האמיתית יש כאן כפתור להורדת קובץ Word או PDF. חלקים שאין לך הרשאה לראות מוסתרים גם כאן.</p>
      </div>
      <article className="sheet">
        <h2>תיק סמ״ל: סיכום, מעקב, למידה</h2>
        <div className="tbl-wrap">
          <table><tbody>
            <tr><th>שם התלמיד/ה</th><td>{st.first} {st.last}</td><th>ת״ז</th><td className="num">{st.id}</td></tr>
            <tr><th>כיתה</th><td>{st.cls}</td><th>מחנך/ת</th><td>{HOMEROOM[st.cls]}</td></tr>
            <tr><th>תאריך לידה</th><td className="num">{st.birth}</td><th>ארץ לידה</th><td>{st.country}</td></tr>
          </tbody></table>
        </div>
        {seesPrivate ? (
          <>
            <h3>הורים / אפוטרופוסים</h3>
            <div className="tbl-wrap">
              <table><tbody>
                <tr><th>שם</th><th>טלפון</th><th>השכלה</th><th>תעסוקה</th></tr>
                <tr><td>{st.p1.name}</td><td className="num">{st.p1.phone}</td><td>{r.form.personal.p1edu ?? ''}</td><td>{r.form.personal.p1work ?? ''}</td></tr>
                <tr><td>{st.p2.name}</td><td className="num">{st.p2.phone}</td><td>{r.form.personal.p2edu ?? ''}</td><td>{r.form.personal.p2work ?? ''}</td></tr>
              </tbody></table>
            </div>
            <h3>כישורים ייחודיים, תחביבים ותכונות</h3>
            <p>{hobbies || '—'}</p>
          </>
        ) : <div className="locked">פרטי המשפחה, השיחות והאבחונים מוסתרים. אין לך הרשאה לצפות בהם.</div>}
        <h3>דף פתיחה: פרופיל תלמיד</h3>
        <div className="tbl-wrap">
          <table><tbody>
            {DOMAIN_ORDER.map((d) => (
              <tr key={d}><td>{DOMAINS[d].screen}</td><td className="c">{r.opening[d] === true ? 'כן' : r.opening[d] === false ? 'לא' : ''}</td><td className="small muted">עמ׳ {DOMAINS[d].page}</td></tr>
            ))}
          </tbody></table>
        </div>
        {DOMAIN_ORDER.map((d) => (
          <div key={d} className="stack" style={{ gap: '.5rem' }}>
            <h3>{DOMAINS[d].title} <span className="small muted">· עמ׳ {DOMAINS[d].page}</span></h3>
            {domainTable(d)}
          </div>
        ))}
        <h3>חוזקות ותחומים לחיזוק</h3>
        <div className="tbl-wrap">
          <table>
            <thead><tr><th>חוזקות</th><th>תחומים לחיזוק</th></tr></thead>
            <tbody><tr>
              <td style={{ whiteSpace: 'pre-line' }}>{r.strengths.s || '—'}</td>
              <td style={{ whiteSpace: 'pre-line' }}>{r.strengths.w || '—'}</td>
            </tr></tbody>
          </table>
        </div>
      </article>
    </div>
  );
}
