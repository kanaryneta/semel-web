import { DOMAINS } from '../config/tik';
import { STUDENTS } from '../config/demoSchool';
import { analyze, lowCount, studentProgress } from '../lib/logic';
import { useStore } from '../store';
import { Crumbs, StatusChip } from './common';

/** Students rated 1–2 on this many statements come up for discussion. */
const DISCUSS = 3;

/** Grade coordinator: one class, ready for the pedagogical meeting. Students to discuss come first. */
export function MeetingView() {
  const s = useStore();
  const u = s.curUnit();
  const cls = u.cls!;
  const hr = s.homeroomOf(cls);
  const rows = u.ids
    .map((i) => {
      const r = s.rec(i);
      const a = analyze(r);
      return {
        st: STUDENTS[i], r, low: lowCount(r),
        strong: a.strong.map((x) => DOMAINS[x.d].title),
        weak: a.weak.map((x) => DOMAINS[x.d].title),
        // the homeroom teacher's part of the file
        hr: studentProgress(r, STUDENTS[i], 'mechanech', { secs: s.fillersOf(i).find((f) => f.hat === 'homeroom')?.secs, person: hr || '—' }),
      };
    })
    .sort((a, b) => b.low.n - a.low.n);
  const toDiscuss = rows.filter((x) => x.low.n >= DISCUSS).length;

  return (
    <div className="stack" style={{ gap: '1.25rem' }}>
      <Crumbs last="הכנה לישיבה פדגוגית" />
      <div className="spread">
        <div className="stack" style={{ gap: '.4rem' }}>
          <h1>ישיבה פדגוגית · {u.label}</h1>
          <p className="muted">
            מחנך/ת: {hr || 'לא שובץ/ה'} · <span className="num">{u.ids.length}</span> תלמידים עם תיק סמ״ל ·{' '}
            <b className="num">{toDiscuss}</b> לדיון ({DISCUSS} היגדים ומעלה בדירוג 1–2). הם מופיעים ראשונים.
          </p>
        </div>
        <button className="btn quiet" onClick={() => window.print()}>הדפסה</button>
      </div>
      <p className="small muted">
        החוזקות והתחומים לחיזוק נגזרים מהדירוגים של כל המורים. כשאין עדיין דירוגים מהתקופה הנוכחית, נספרים הדירוגים מהתקופה הקודמת.
        אבחונים, פרטי משפחה ושיחות לא מוצגים כאן.
      </p>
      <div className="card">
        <div className="tbl-wrap">
          <table className="tbl cards">
            <thead><tr><th>תלמיד/ה</th><th>היגדים נמוכים</th><th>תחומים לחיזוק</th><th>חוזקות</th><th>חלק המחנך/ת</th><th /></tr></thead>
            <tbody>
              {rows.map((x) => (
                <tr key={x.st.i}>
                  <td className="c-name"><b>{x.st.first} {x.st.last}</b>{x.low.n >= DISCUSS && <> <span className="chip bad">לדיון</span></>}</td>
                  <td className="num" data-label="היגדים נמוכים">{x.low.n}</td>
                  <td className="small c-full" data-label="תחומים לחיזוק">{(x.weak.length ? x.weak : x.low.doms).join(' · ') || '—'}</td>
                  <td className="small c-full" data-label="חוזקות">{x.strong.join(' · ') || '—'}</td>
                  <td data-label="חלק המחנך/ת"><StatusChip status={x.hr.status} /></td>
                  <td className="c-act"><button className="btn sm quiet" onClick={() => s.go('print', { sid: x.st.i })}>התיק המלא</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
