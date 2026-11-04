import { PERIOD } from '../config/tik';
import { CLASSES, HOMEROOM, ROLES, ROLE_ORDER, STUDENTS, UNITS, idsOf } from '../config/demoSchool';
import { lowCount, studentProgress } from '../lib/logic';
import { fmtDate, pctOf } from '../lib/util';
import { useStore } from '../store';
import type { RoleKey, SectionKey } from '../types';
import { Bar } from './common';

/** Grade overview for the counsellor / coordinator. */
export function Dashboard() {
  const s = useStore();
  const classes = CLASSES.map((c) => {
    const ids = idsOf((x) => x.cls === c);
    let d = 0, t = 0;
    ROLE_ORDER.forEach((rk) => ids.forEach((i) => { const p = studentProgress(s.rec(i), rk); d += p.done; t += p.total; }));
    return { c, pct: pctOf(d, t), n: ids.length };
  });
  const attnAll = STUDENTS
    .map((st) => ({ st, r: s.rec(st.i), l: lowCount(s.rec(st.i)) }))
    .filter((x) => x.l.n >= 3 || x.r.alerts.length)
    .sort((a, b) => b.r.alerts.length - a.r.alerts.length || b.l.n - a.l.n);
  const attn = attnAll.slice(0, 8);
  type Person = { key: string; name: string; title: string; rk: RoleKey; ids: number[]; secs?: SectionKey[] };
  // a homeroom teacher who also teaches a subject gets a second row for those classes
  const teaching: Person[] = ROLE_ORDER.flatMap((rk) => {
    const us = UNITS[rk].filter((u) => u.as);
    return us.length ? [{
      key: `${rk}-as`, name: ROLES[rk].name, title: `${us[0].as} ${us.map((u) => u.label.split(' · ').pop()).join(', ')}`,
      rk, ids: [...new Set(us.flatMap((u) => u.ids))], secs: us[0].sections,
    }] : [];
  });
  const people: Person[] = [
    ...CLASSES.map((c) => ({ key: c, name: HOMEROOM[c], title: `מחנך/ת ${c}`, rk: 'mechanech' as RoleKey, ids: idsOf((x) => x.cls === c) })),
    ...teaching,
    ...(['english', 'matal'] as RoleKey[]).map((rk) => ({ key: rk, name: ROLES[rk].name, title: ROLES[rk].title, rk, ids: [...new Set(UNITS[rk].flatMap((u) => u.ids))] })),
  ];

  return (
    <div className="stack" style={{ gap: '1.5rem' }}>
      <div className="stack" style={{ gap: '.4rem' }}>
        <h1>תמונת מצב: שכבת ח׳</h1>
        <p className="muted">{STUDENTS.length} תלמידים ב-{CLASSES.length} כיתות. המסך הזה גלוי רק ליועצת ולרכזת השכבה, וכל צפייה נרשמת ביומן הגישה.</p>
      </div>
      <div className="kpis">
        {classes.map((x) => (
          <div className="card kpi" key={x.c}>
            <span className="muted small"><b>כיתה {x.c}</b> · {x.n} תלמידים · מחנך/ת: {HOMEROOM[x.c]}</span>
            <span className="v num">{x.pct}%</span>
            <Bar pct={x.pct} />
            <span className="small muted">מהפרקים מולאו לקראת {fmtDate(PERIOD.deadline)}</span>
            <div><button className="btn sm quiet" onClick={() => s.openUnit('c' + x.c)}>לרשימת הכיתה</button></div>
          </div>
        ))}
      </div>
      <div className="card stack">
        <div className="spread"><h2>תלמידים שדורשים תשומת לב</h2><span className="small muted">3 היגדים ומעלה בדירוג 1–2, או התראה מהיגד רגיש</span></div>
        <div className="tbl-wrap">
          <table className="tbl">
            <thead><tr><th>תלמיד/ה</th><th>כיתה</th><th>היגדים בדירוג נמוך</th><th>תחומים</th><th /></tr></thead>
            <tbody>
              {attn.length ? attn.map((x) => (
                <tr key={x.st.i}>
                  <td><b>{x.st.first} {x.st.last}</b>{x.r.alerts.length > 0 && <> <span className="chip bad">התראה מהיגד רגיש</span></>}</td>
                  <td>{x.st.cls}</td>
                  <td className="num">{x.l.n}</td>
                  <td className="small">{x.l.doms.join(' · ')}</td>
                  <td><button className="btn sm quiet" onClick={() => s.openStudent(x.st.i)}>פתיחת התיק</button></td>
                </tr>
              )) : <tr><td colSpan={5} className="muted">אין כרגע תלמידים ברשימה.</td></tr>}
            </tbody>
          </table>
        </div>
        {attnAll.length > attn.length && <p className="small muted">ועוד {attnAll.length - attn.length} תלמידים. בגרסה המלאה אפשר לסנן לפי כיתה ולפי תחום.</p>}
      </div>
      <div className="card stack">
        <h2>מי עוד צריך למלא</h2>
        <div className="tbl-wrap">
          <table className="tbl">
            <thead><tr><th>בעל/ת תפקיד</th><th>תיקים שהושלמו</th><th>התקדמות</th><th /></tr></thead>
            <tbody>
              {people.map((pp) => {
                const c = pp.ids.filter((i) => studentProgress(s.rec(i), pp.rk, { secs: pp.secs, person: pp.name }).status === 'done').length;
                return (
                  <tr key={pp.key}>
                    <td><b>{pp.name}</b><div className="small muted">{pp.title}</div></td>
                    <td className="num">{c} / {pp.ids.length}</td>
                    <td style={{ minWidth: '8rem' }}><Bar pct={pctOf(c, pp.ids.length)} /></td>
                    <td>{c < pp.ids.length
                      ? <button className="btn sm" onClick={() => s.toast(`בגרסה האמיתית נשלחת ל${pp.name} תזכורת ב-SMS עם קישור למערכת.`)}>שליחת תזכורת</button>
                      : <span className="chip done">הושלם</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
