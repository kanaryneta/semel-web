import { SECTIONS } from '../config/tik';
import { STUDENTS } from '../config/demoSchool';
import { pctOf } from '../lib/util';
import { store, useStore } from '../store';
import type { SectionKey } from '../types';
import { Bar, DeadlineCard, SearchBox, StudentRow } from './common';

const secList = (secs: SectionKey[]) => secs.map((x) => SECTIONS[x].title).join(' · ');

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
  const hits = s.ui.q ? myIds.map((i) => STUDENTS[i]).filter((st) => `${st.first} ${st.last}`.includes(s.ui.q)) : [];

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
        <div className="units">
          {units.map((u) => {
            const st = unitStats(u.ids);
            const left = st.n - st.complete;
            return (
              <div className="card unit" key={u.key}>
                <div className="spread">
                  <h3 className="unit-name">{u.label}</h3>
                  {left ? <span className="chip partial">{left} טרם הושלמו</span> : <span className="chip done">הכול הושלם</span>}
                </div>
                <p className="small muted">{u.sub} · <span className="num">{st.n}</span> תלמידים</p>
                {!sameSecs && <p className="small"><span className="chip mashov">{u.as ?? 'מחנך/ת'}</span> {u.as ? <>הפרקים שלך כאן: {secList(s.unitSecs(u))}</> : <>כל פרקי המחנך/ת (<span className="num">{s.unitSecs(u).length}</span>)</>}</p>}
                <Bar pct={pctOf(st.done, st.total)} />
                <p className="small muted num">{st.done} מתוך {st.total} פרקים מולאו</p>
                <button className="btn primary" onClick={() => s.openUnit(u.key)}>לרשימת התלמידים ←</button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** One class or group: the student list. */
export function UnitView() {
  const s = useStore();
  const u = s.curUnit();
  const multi = s.units().length > 1;
  const st = unitStats(u.ids);

  let list = u.ids.map((i) => STUDENTS[i]);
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
            ? <>{u.sub} · <span className="num">{st.n}</span> תלמידים{u.as && <> · כאן את/ה {u.as}, ובכל תיק מופיעים רק: <b>{secList(s.unitSecs(u))}</b></>}</>
            : `אלה התלמידים בכיתת החינוך שלך, ${u.label}. בכל תיק מופיעים רק הפרקים שבאחריותך.`}
        </p>
      </div>
      <div className="hero-row">
        <div className="card stack">
          <div className="spread"><b>{multi ? `ההתקדמות ב${u.label}` : 'ההתקדמות שלך'}</b><span className="num muted">{st.done} מתוך {st.total} פרקים</span></div>
          <Bar pct={pctOf(st.done, st.total)} />
          <p className="small muted"><span className="num">{st.complete}</span> מתוך {st.n} תיקים הושלמו · רשימת התלמידים עודכנה ממשוב ב-02.11.2026</p>
          <div className="row">
            <button className="btn primary" onClick={() => s.go('bulk')}>מילוי מהיר ל{u.group ? 'כל הקבוצה' : 'כל הכיתה'}</button>
            <span className="small muted">היגד אחד, כל התלמידים בבת אחת</span>
          </div>
        </div>
        <DeadlineCard />
      </div>
      <div className="spread">
        <div className="tabs" role="group" aria-label="סינון">
          {tabs.map(([k, l]) => <button key={k} aria-pressed={s.ui.filter === k} onClick={() => s.setUi({ filter: k })}>{l}</button>)}
        </div>
        <SearchBox placeholder="חיפוש לפי שם" />
      </div>
      <div className="students">
        {list.length ? list.map((x) => <StudentRow key={x.i} st={x} showCls={u.group} />) : <p className="muted">לא נמצאו תלמידים.</p>}
      </div>
    </div>
  );
}
