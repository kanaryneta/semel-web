import { DOMAINS, SECTIONS, isDomain } from '../config/tik';
import { STUDENTS } from '../config/demoSchool';
import { pctOf } from '../lib/util';
import { store, useStore } from '../store';
import type { SectionKey, Student, Unit } from '../types';
import { Bar, DeadlineCard, SearchBox, StudentRow } from './common';

const secList = (secs: SectionKey[]) => secs.map((x) => SECTIONS[x].title).join(' · ');
const byClass = (a: Student, b: Student) => a.cls.localeCompare(b.cls) || a.last.localeCompare(b.last) || a.first.localeCompare(b.first);
/** Units by grade, grades in order (ז׳, ח׳, ט׳). */
function byGrade(units: Unit[]) {
  const m = new Map<string, Unit[]>();
  units.forEach((u) => m.set(u.grade, [...(m.get(u.grade) ?? []), u]));
  return [...m].sort(([a], [b]) => a.localeCompare(b, 'he'));
}

/** "Continue where you left off": back to the last student and section, or the last quick-fill statement. */
function ResumeCard() {
  const s = useStore();
  const p = s.lastPlace();
  if (!p) return null;
  const u = s.units().find((x) => x.key === p.unit)!;
  let what: string;
  if (p.view === 'student') {
    const st = STUDENTS[p.sid];
    what = `${st.first} ${st.last} · ${p.sec ? SECTIONS[p.sec].title : 'הפרק הבא שלך בתיק'} · ${st.cls}`;
  } else {
    const d = p.dom ?? (s.unitSecs(u).filter(isDomain)[0] as keyof typeof DOMAINS);
    what = `מילוי מהיר · ${u.label}${p.cls ? ` · ${p.cls}` : ''} · ${DOMAINS[d].title} · היגד ${p.idx + 1}`;
  }
  return (
    <div className="card resume">
      <div className="stack" style={{ gap: '.15rem' }}>
        <b>להמשיך מאיפה שעצרת</b>
        <span className="muted">{what}</span>
      </div>
      <button className="btn primary" onClick={() => s.resume()}>להמשיך ←</button>
    </div>
  );
}

function unitStats(ids: number[]) {
  const ps = ids.map((i) => store.progress(i));
  return {
    done: ps.reduce((a, p) => a + p.done, 0),
    total: ps.reduce((a, p) => a + p.total, 0),
    complete: ps.filter((p) => p.status === 'done').length,
    n: ids.length,
  };
}

/** First screen: the teacher's classes or ability groups. A homeroom teacher goes straight to the class. */
export function HomeView() {
  const s = useStore();
  const units = s.units();
  if (units.length === 1) return <UnitView />;

  const grp = units[0].group;
  const plural = grp ? 'קבוצות' : 'כיתות';
  const myIds = [...new Set(units.flatMap((u) => u.ids))];
  const all = unitStats(myIds);
  // a homeroom teacher who also teaches a subject fills different sections in each class
  const sameSecs = units.every((u) => secList(s.unitSecs(u)) === secList(s.unitSecs(units[0])));
  // a homeroom teacher who also teaches a subject elsewhere: the homeroom class gets its own place at the top
  const home = units.some((u) => u.as) ? units.find((u) => !u.group && !u.as) : undefined;
  const rest = units.filter((u) => u !== home);
  const hits = s.ui.q ? myIds.map((i) => STUDENTS[i]).filter((st) => `${st.first} ${st.last}`.includes(s.ui.q)).sort(byClass) : [];

  return (
    <div className="stack" style={{ gap: '1.5rem' }}>
      <div className="stack" style={{ gap: '.4rem' }}>
        <h1>שלום, {s.role.first}</h1>
        <p className="muted">
          יש לך <b className="num">{myIds.length}</b> תלמידים ב-{units.length} {plural}. בוחרים {grp ? 'קבוצה' : 'כיתה'} ומתחילים למלא.
          {sameSecs
            ? <>בכל תיק מופיעים רק הפרקים שלך: <b>{secList(s.unitSecs(units[0]))}</b>.</>
            : <>בכל תיק מופיעים רק הפרקים שבאחריותך, והם תלויים בתפקיד שלך בכיתה: בכיתת החינוך כל פרקי המחנך/ת, ובכיתות שבהן את/ה מלמד/ת רק פרקי המורה המקצועי.</>}
        </p>
      </div>
      <ResumeCard />
      <div className="hero-row">
        <div className="card stack">
          <div className="spread"><b>ההתקדמות שלך בכל ה{plural}</b><span className="num muted">{all.done} מתוך {all.total} פרקים</span></div>
          <Bar pct={pctOf(all.done, all.total)} />
          <p className="small muted"><span className="num">{all.complete}</span> מתוך {all.n} תיקים הושלמו · רשימות התלמידים עודכנו ממשוב ב-02.11.2026</p>
        </div>
        <DeadlineCard />
      </div>
      <div className="spread"><h2>{grp ? 'הקבוצות שלי' : 'הכיתות שלי'}</h2><SearchBox placeholder={`חיפוש תלמיד בכל ה${plural}`} /></div>
      {s.ui.q ? (
        <div className="students">
          {hits.length ? hits.map((st) => <StudentRow key={st.i} st={st} showCls />) : <p className="muted">לא נמצאו תלמידים בשם הזה.</p>}
        </div>
      ) : (
        <>
          {home && (
            <section className="stack" aria-label="כיתת החינוך שלי">
              <h3 className="part-head">כיתת החינוך שלי</h3>
              <UnitCard u={home} showSecs={!sameSecs} home />
            </section>
          )}
          {home && <h3 className="part-head">כיתות שבהן את/ה מלמד/ת</h3>}
          {byGrade(rest).map(([g, us]) => (
            <section className="stack" key={g} aria-label={`שכבת ${g}`}>
              <h4 className="grade-head">שכבת {g}</h4>
              <div className="units">
                {us.map((u) => <UnitCard key={u.key} u={u} showSecs={!sameSecs} />)}
              </div>
            </section>
          ))}
        </>
      )}
    </div>
  );
}

function UnitCard({ u, showSecs, home }: { u: Unit; showSecs: boolean; home?: boolean }) {
  const s = useStore();
  const st = unitStats(u.ids);
  const left = st.n - st.complete;
  // a mixed group: how many of its students come from each class
  const per = u.group ? [...new Set(u.ids.map((i) => STUDENTS[i].cls))].sort().map((c) => [c, u.ids.filter((i) => STUDENTS[i].cls === c).length] as const) : [];
  return (
    <div className={`card unit${home ? ' home' : ''}`}>
      <div className="spread">
        <h3 className="unit-name">{u.label}</h3>
        {left ? <span className="chip partial">{left} טרם הושלמו</span> : <span className="chip done">הכול הושלם</span>}
      </div>
      <p className="small muted">{u.group ? <>תלמידים מ{per.map(([c, n], k) => <span key={c}>{k ? ', ' : ''}{c} (<span className="num">{n}</span>)</span>)}</> : u.sub} · <span className="num">{st.n}</span> תלמידים</p>
      {showSecs && <p className="small"><span className="chip mashov">{u.as ?? 'מחנך/ת'}</span> {u.as ? <>הפרקים שלך כאן: {secList(s.unitSecs(u))}</> : <>כל פרקי המחנך/ת{u.also && <> ו{u.also}</>} (<span className="num">{s.unitSecs(u).length}</span>)</>}</p>}
      <Bar pct={pctOf(st.done, st.total)} />
      <p className="small muted num">{st.done} מתוך {st.total} פרקים מולאו</p>
      <button className="btn primary" onClick={() => s.openUnit(u.key)}>לרשימת התלמידים ←</button>
    </div>
  );
}

/** One class or group: the student list. A mixed group is split by class, with a class filter. */
export function UnitView() {
  const s = useStore();
  const u = s.curUnit();
  const multi = s.units().length > 1;
  const st = unitStats(u.ids);

  const groupClasses = u.group ? [...new Set(u.ids.map((i) => STUDENTS[i].cls))].sort() : [];
  const cls = s.ui.cls && groupClasses.includes(s.ui.cls) ? s.ui.cls : null;
  let list = u.ids.map((i) => STUDENTS[i]).sort(byClass);
  if (cls) list = list.filter((x) => x.cls === cls);
  if (s.ui.filter === 'todo') list = list.filter((x) => s.progress(x.i).status !== 'done');
  if (s.ui.filter === 'done') list = list.filter((x) => s.progress(x.i).status === 'done');
  if (s.ui.q) list = list.filter((x) => `${x.first} ${x.last}`.includes(s.ui.q));

  const tabs: [typeof s.ui.filter, string][] = [['all', 'כל התלמידים'], ['todo', 'טרם הושלמו'], ['done', 'הושלמו']];

  return (
    <div className="stack" style={{ gap: '1.5rem' }}>
      {multi && (
        <nav className="crumbs" aria-label="מיקום">
          <button onClick={() => s.go('home', { q: '' })}>{s.homeLabel()}</button><span aria-hidden="true">‹</span><span>{u.label}</span>
        </nav>
      )}
      <div className="stack" style={{ gap: '.4rem' }}>
        <h1>{multi ? u.label : `שלום, ${s.role.first}`}</h1>
        <p className="muted">
          {multi
            ? <>{u.sub} · <span className="num">{st.n}</span> תלמידים{u.as && <> · כאן את/ה {u.as}, ובכל תיק מופיעים רק: <b>{secList(s.unitSecs(u))}</b></>}{u.also && <> · כאן את/ה גם המורה ל{u.also}</>}</>
            : `אלה התלמידים בכיתת החינוך שלך, ${u.label}. בכל תיק מופיעים רק הפרקים שבאחריותך.`}
        </p>
      </div>
      {!multi && <ResumeCard />}
      <div className="hero-row">
        <div className="card stack">
          <div className="spread"><b>{multi ? `ההתקדמות ב${u.label}` : 'ההתקדמות שלך'}</b><span className="num muted">{st.done} מתוך {st.total} פרקים</span></div>
          <Bar pct={pctOf(st.done, st.total)} />
          <p className="small muted"><span className="num">{st.complete}</span> מתוך {st.n} תיקים הושלמו · רשימת התלמידים עודכנה ממשוב ב-02.11.2026</p>
          <div className="row">
            <button className="btn primary" onClick={() => s.go('bulk')}>מילוי מהיר ל{cls ? `תלמידי ${cls} בקבוצה` : u.group ? 'כל הקבוצה' : 'כל הכיתה'}</button>
            <span className="small muted">היגד אחד, כל התלמידים בבת אחת</span>
          </div>
        </div>
        <DeadlineCard />
      </div>
      {u.group && (
        <div className="row">
          <span className="small muted"><b>כיתה:</b></span>
          <div className="tabs" role="group" aria-label="סינון לפי כיתה">
            <button aria-pressed={!cls} onClick={() => s.setUi({ cls: null })}>כל הכיתות <span className="num">({u.ids.length})</span></button>
            {groupClasses.map((c) => (
              <button key={c} aria-pressed={cls === c} onClick={() => s.setUi({ cls: c })}>{c} <span className="num">({u.ids.filter((i) => STUDENTS[i].cls === c).length})</span></button>
            ))}
          </div>
        </div>
      )}
      <div className="spread">
        <div className="tabs" role="group" aria-label="סינון">
          {tabs.map(([k, l]) => <button key={k} aria-pressed={s.ui.filter === k} onClick={() => s.setUi({ filter: k })}>{l}</button>)}
        </div>
        <SearchBox placeholder="חיפוש לפי שם" />
      </div>
      {!list.length ? <p className="muted">לא נמצאו תלמידים.</p> : u.group && !cls ? (
        // the whole group: one block per class
        groupClasses.filter((c) => list.some((x) => x.cls === c)).map((c) => (
          <section className="stack" key={c} aria-label={`כיתה ${c}`}>
            <h3 className="grade-head">כיתה {c} <span className="small muted num">· {list.filter((x) => x.cls === c).length} תלמידים</span></h3>
            <div className="students">{list.filter((x) => x.cls === c).map((x) => <StudentRow key={x.i} st={x} showCls={false} />)}</div>
          </section>
        ))
      ) : (
        <div className="students">{list.map((x) => <StudentRow key={x.i} st={x} showCls={false} />)}</div>
      )}
    </div>
  );
}
