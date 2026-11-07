import { DOMAINS, DOMAIN_ORDER, PERIOD, SECTIONS } from '../config/tik';
import { CLASSES, CLASS_HATS, GRADE_STUDENTS, HATS, ROLES, STUDENTS, hatAs, idsOf, studentsIn } from '../config/demoSchool';
import { byPerson, isSkipped, lowCount, studentProgress } from '../lib/logic';
import { fmtDate, pctOf } from '../lib/util';
import { useStore } from '../store';
import type { DomainKey, RoleKey, SectionKey } from '../types';
import { Bar } from './common';

/** The pages the file asks two teachers to fill. */
const NEED_TWO = DOMAIN_ORDER.filter((d) => DOMAINS[d].who.startsWith('שני')) as DomainKey[];

/** Grade overview. The counsellor sees students who need attention; the coordinators see staff and gaps. */
export function Dashboard() {
  const s = useStore();
  // the grade coordinator only follows; the inclusion coordinator and the counsellor also open files
  const coord = !s.fills;

  // only students on the Semel list have a file; every teacher with pages in it counts
  const classes = CLASSES.map((c) => {
    const ids = s.listed(idsOf((x) => x.cls === c));
    let d = 0, t = 0;
    ids.forEach((i) => s.fillersOf(i).forEach((f) => {
      const p = studentProgress(s.rec(i), STUDENTS[i], f.rk, { secs: f.secs, person: f.name });
      d += p.done; t += p.total;
    }));
    return { c, pct: pctOf(d, t), n: ids.length, all: idsOf((x) => x.cls === c).length };
  });

  return (
    <div className="stack" style={{ gap: '1.5rem' }}>
      <div className="stack" style={{ gap: '.4rem' }}>
        <h1>תמונת מצב: שכבת ח׳</h1>
        <p className="muted">
          <span className="num">{s.listed(GRADE_STUDENTS.map((x) => x.i)).length}</span> תיקי סמ״ל מתוך {GRADE_STUDENTS.length} תלמידים {CLASSES.length === 1 ? 'בכיתה אחת' : `ב-${CLASSES.length} כיתות`}.{' '}
          {coord
            ? 'כאן רואים מי ממלא את התיקים ומה עוד חסר. את תוכן התיקים אפשר לקרוא, אבל לא לשנות. כל צפייה נרשמת ביומן הגישה.'
            : 'המסך הזה גלוי רק לרכזת ההכלה, ליועצת ולרכזת השכבה, וכל צפייה נרשמת ביומן הגישה.'}
        </p>
      </div>
      <div className="kpis">
        {classes.map((x) => (
          <div className="card kpi" key={x.c}>
            <span className="muted small"><b>כיתה {x.c}</b> · <span className="num">{x.n}</span> תיקי סמ״ל מתוך {x.all} תלמידים · מחנך/ת: {s.homeroomOf(x.c) || 'לא שובץ/ה'}</span>
            <span className="v num">{x.n ? `${x.pct}%` : '—'}</span>
            <Bar pct={x.pct} />
            <span className="small muted">{x.n ? `מהפרקים מולאו לקראת ${fmtDate(PERIOD.deadline)}` : 'אין עדיין תלמידים ברשימה'}</span>
            <div className="row">
              {!x.n
                ? s.listClasses().includes(x.c) && <button className="btn sm quiet" onClick={() => s.go('semel', { cls: x.c, q: '' })}>הוספת תלמידים לרשימה</button>
                : <>
                  {!coord && <button className="btn sm quiet" onClick={() => s.openUnit('c' + x.c)}>לרשימת הכיתה</button>}
                  {s.followsStaff && <button className="btn sm quiet" onClick={() => s.go('meeting', { unit: 'c' + x.c })}>הכנה לישיבה פדגוגית</button>}
                </>}
            </div>
          </div>
        ))}
      </div>
      {!coord && <AttentionList />}
      {s.followsStaff && <><StaffProgress /><SecondFiller /></>}
    </div>
  );
}

/** Counsellor: students with many low ratings or an alert from a sensitive statement. */
function AttentionList() {
  const s = useStore();
  const attnAll = GRADE_STUDENTS
    .filter((st) => s.inSemel(st.i))
    .map((st) => ({ st, r: s.rec(st.i), l: lowCount(s.rec(st.i)) }))
    .filter((x) => x.l.n >= 3 || x.r.alerts.length)
    .sort((a, b) => b.r.alerts.length - a.r.alerts.length || b.l.n - a.l.n);
  const attn = attnAll.slice(0, 8);
  return (
    <div className="card stack">
      <div className="spread"><h2>תלמידים שדורשים תשומת לב</h2><span className="small muted">מבין התלמידים עם תיק סמ״ל: 3 היגדים ומעלה בדירוג 1–2, או התראה מהיגד רגיש</span></div>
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
  );
}

type Person = { key: string; name: string; title: string; rk: RoleKey; ids: number[]; secs: SectionKey[] };

/** Coordinators: every teacher who fills files in the grade, and how far they got. */
function StaffProgress() {
  const s = useStore();
  const assign = s.data.assign.filter((a) => CLASSES.includes(a.cls));
  const male = (name: string) => s.userByName(name)?.male;
  const rk = (name: string): RoleKey => s.userByName(name)?.role ?? 'morah';
  const people: Person[] = [];
  // homeroom teachers, one row per class
  CLASSES.forEach((c) => {
    const who = s.homeroomOf(c);
    if (who) people.push({ key: `hr-${c}`, name: who, title: `${hatAs('homeroom', male(who))} ${c}`, rk: rk(who), ids: s.listed(idsOf((x) => x.cls === c)), secs: HATS.homeroom.sections });
  });
  // one row per teacher and job, e.g. "רונית לוי · מורה למתמטיקה · הקבצה א׳ ח׳1, ח׳2"
  CLASS_HATS.filter((h) => h !== 'homeroom').forEach((hat) => {
    [...new Set(assign.filter((a) => a.hat === hat).map((a) => a.who))].forEach((w) => {
      const cls = assign.filter((a) => a.hat === hat && a.who === w).map((a) => a.cls).sort();
      const group = HATS[hat].group ? ` · ${HATS[hat].group!.label}` : '';
      people.push({ key: `${hat}-${w}`, name: w, title: `${hatAs(hat, male(w))}${group} ${cls.join(', ')}`, rk: rk(w), ids: s.listed(cls.flatMap((c) => studentsIn(c, hat))), secs: HATS[hat].sections });
    });
  });
  s.data.users.filter((u) => u.role === 'matal' || u.role === 'yoetzet').forEach((u) => {
    people.push({ key: u.tz, name: u.name, title: s.titleOf(u), rk: u.role, ids: s.listed(GRADE_STUDENTS.map((x) => x.i)), secs: ROLES[u.role].sections });
  });
  const missing: string[] = [
    ...CLASSES.flatMap((cls) => CLASS_HATS.filter((hat) => !s.assigned(cls, hat)).map((hat) => s.slotName(cls, hat))),
  ];

  return (
    <div className="card stack">
      <div className="spread"><h2>מי עוד צריך למלא</h2>{s.managesStaff && <button className="btn sm quiet" onClick={() => s.go('staff')}>לשיבוץ המורים</button>}</div>
      {missing.length > 0 && (
        <div className="note alert">
          <b>יש פרקים שאף מורה לא משובץ/ת למלא:</b>
          <p>{missing.join(' · ')}</p>
          {s.managesStaff && <div><button className="btn sm" onClick={() => s.go('staff')}>לשיבוץ מורה</button></div>}
        </div>
      )}
      <div className="tbl-wrap">
        <table className="tbl">
          <thead><tr><th>בעל/ת תפקיד</th><th>הפרקים</th><th>תיקים שהושלמו</th><th>התקדמות</th><th /></tr></thead>
          <tbody>
            {people.map((pp) => {
              const secs = pp.secs;
              const c = pp.ids.filter((i) => studentProgress(s.rec(i), STUDENTS[i], pp.rk, { secs, person: pp.name }).status === 'done').length;
              return (
                <tr key={pp.key}>
                  <td><b>{pp.name}</b><div className="small muted">{pp.title}</div></td>
                  <td className="small muted">{secs.length > 4 ? `${secs.length} פרקים` : secs.map((x) => SECTIONS[x].title).join(' · ')}</td>
                  <td className="num">{c} / {pp.ids.length}</td>
                  <td style={{ minWidth: '8rem' }}><Bar pct={pctOf(c, pp.ids.length)} /></td>
                  <td>{!pp.ids.length ? <span className="small muted">אין תיקים</span> : c < pp.ids.length
                    ? <button className="btn sm" onClick={() => s.toast(`בגרסה האמיתית נשלחת ל${pp.name} תזכורת ב-SMS עם קישור למערכת.`)}>שליחת תזכורת</button>
                    : <span className="chip done">הושלם</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Coordinator: the pages the file wants two teachers on, and where only one (or none) has filled them. */
function SecondFiller() {
  const s = useStore();
  const rows = CLASSES.map((c) => {
    const ids = s.listed(idsOf((x) => x.cls === c));
    const cells = NEED_TWO.map((d) => {
      let one = 0, none = 0;
      ids.forEach((i) => {
        const r = s.rec(i);
        if (isSkipped(r, d)) return;
        const n = new Set((r.by[d] ?? []).map(byPerson)).size;
        if (n === 0) none++; else if (n === 1) one++;
      });
      return { d, one, none };
    });
    return { c, cells, n: ids.length };
  });
  return (
    <div className="card stack">
      <div className="stack" style={{ gap: '.3rem' }}>
        <h2>פרקים שצריכים שני ממלאים</h2>
        <p className="small muted">לפי התיק, את הפרקים האלה ממלאים שני מורים. סופרים רק תלמידים שבדף הפתיחה שלהם התחום לא סומן כתקין.</p>
      </div>
      <div className="tbl-wrap">
        <table className="tbl">
          <thead><tr><th>כיתה</th>{NEED_TWO.map((d) => <th key={d}>{DOMAINS[d].title}</th>)}</tr></thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.c}>
                <td><b>{row.c}</b></td>
                {row.cells.map((x) => (
                  <td key={x.d} className="small">
                    {!row.n ? <span className="muted">אין תיקים</span> : x.one + x.none === 0
                      ? <span className="chip done">שני ממלאים</span>
                      : <>{x.one > 0 && <div><span className="num">{x.one}</span> עם ממלא/ת אחד/ת</div>}{x.none > 0 && <div className="muted"><span className="num">{x.none}</span> עוד לא מולאו</div>}</>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
