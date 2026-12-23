import { DOMAINS, SECTIONS, isDomain } from '../config/tik';
import { HOME_SUB, STUDENTS } from '../config/demoSchool';
import { byName, nameHas, pctOf } from '../lib/util';
import { store, useStore } from '../store';
import type { SectionKey, Student, Unit } from '../types';
import { Bar, DeadlineCard, SearchBox, StudentRow } from './common';
import { QuickActions } from './QuickActions';
import { Slide } from './Slide';

/** The teacher's pages in words; a long list (a homeroom teacher has most of the file) becomes a count. */
const secList = (secs: SectionKey[]) => (secs.length > 7 ? `${secs.length} פרקים` : secs.map((x) => SECTIONS[x].title).join(' · '));
const byClass = (a: Student, b: Student) => a.cls.localeCompare(b.cls) || byName(a, b);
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

/** First screen: the teacher's grades (only those she works in), then a grade's classes and groups, then a class. One class: straight to it. */
export function HomeView() {
  const s = useStore();
  const mine = s.units();
  // a teacher just added, not yet assigned to a class
  if (!mine.length) return (
    <div className="stack" style={{ gap: '1.5rem' }}>
      <h1>שלום, {s.role.first}</h1>
      <div className="card stack">
        <b>עוד לא שובצת לאף כיתה</b>
        <p className="muted">
          כשרכזת ההכלה תשבץ אותך לכיתה או להקבצה, התלמידים שלך עם תיק סמ״ל יופיעו כאן, ובכל תיק רק הפרקים שבאחריותך.
        </p>
      </div>
    </div>
  );
  if (mine.length === 1) return <UnitView />;
  const grades = s.myGrades();
  // with one grade there is nothing to choose: its classes come straight away
  const grade = grades.length === 1 ? grades[0] : grades.find((g) => g === s.ui.grade);
  if (!grade) return <GradesView grades={grades} />;
  const multi = grades.length > 1;

  const units = mine.filter((u) => u.grade === grade);
  const grp = units.every((u) => u.group);
  const plural = grp ? 'קבוצות' : 'כיתות';
  const myIds = [...new Set(units.flatMap((u) => u.ids))];
  const all = unitStats(myIds);
  // a homeroom teacher who also teaches a subject fills different sections in each class
  const sameSecs = units.every((u) => secList(s.unitSecs(u)) === secList(s.unitSecs(units[0])));
  // a homeroom teacher who also teaches a subject elsewhere: the homeroom class gets its own place at the top
  const home = units.some((u) => u.as) || units.some((u) => u.sub === HOME_SUB) ? units.find((u) => !u.group && !u.as && u.sub === HOME_SUB) : undefined;
  const rest = units.filter((u) => u !== home);
  // the other classes usually share one role and one set of sections: say it once above them, not on every card
  const restSame = rest.length > 0 && rest.every((u) => u.as === rest[0].as && secList(s.unitSecs(u)) === secList(s.unitSecs(rest[0])));
  const hits = s.ui.q ? myIds.map((i) => STUDENTS[i]).filter((st) => nameHas(st, s.ui.q)).sort(byClass) : [];

  return (
    <div className="stack" style={{ gap: '1.5rem' }}>
      {multi && (
        <nav className="crumbs" aria-label="מיקום">
          <button onClick={() => s.go('home', { q: '', grade: null })}>{s.homeLabel()}</button><span aria-hidden="true">‹</span><span>שכבת {grade}</span>
        </nav>
      )}
      <div className="stack" style={{ gap: '.4rem' }}>
        <h1>{multi ? `שכבת ${grade}` : `שלום, ${s.role.first}`}</h1>
        <p className="muted">
          {multi ? 'כאן' : 'יש לך'} <b className="num">{myIds.length}</b> תלמידים עם תיק סמ״ל ב-{units.length} {plural}.
          {sameSecs && <> הפרקים שלך בכל תיק: <b>{secList(s.unitSecs(units[0]))}</b>.</>}
        </p>
      </div>
      {!multi && <><ResumeCard /><QuickActions /></>}
      <div className="hero-row duo">
        <div className="card stack prog">
          <div className="spread"><b>ההתקדמות שלך {multi ? `בשכבת ${grade}` : `בכל ה${plural}`}</b><span className="num muted">{all.done} מתוך {all.total} פרקים</span></div>
          <span className="big num prog-pct">{pctOf(all.done, all.total)}%</span>
          <Bar pct={pctOf(all.done, all.total)} />
          <p className="small muted"><span className="num">{all.complete}</span> מתוך {all.n} תיקים הושלמו<span className="prog-note"> · מופיעים רק תלמידים שברשימת תיקי הסמ״ל</span></p>
        </div>
        <DeadlineCard />
      </div>
      <div className="spread"><h2>{grp ? 'הקבוצות' : 'הכיתות'} {multi ? `בשכבת ${grade}` : 'שלי'}</h2><SearchBox placeholder={`חיפוש תלמיד ב${multi ? `שכבת ${grade}` : `כל ה${plural}`}`} /></div>
      {s.ui.q ? (
        <div className="students">
          {hits.length ? hits.map((st) => <StudentRow key={st.i} st={st} showCls />) : <p className="muted">לא נמצאו תלמידים בשם הזה.</p>}
        </div>
      ) : (
        <>
          {home && (
            <section className="stack" aria-label="כיתת החינוך שלי">
              <UnitCard u={home} showSecs={!sameSecs} home />
            </section>
          )}
          {rest.length > 0 && (
            <section className="stack" aria-label={home ? 'כיתות שבהן את/ה מלמד/ת' : plural}>
              {home && (
                <div className="stack" style={{ gap: '.15rem' }}>
                  <h3 className="part-head">{restSame && rest[0].as ? `כיתות שבהן את/ה ${rest[0].as}` : 'כיתות שבהן את/ה מלמד/ת'}</h3>
                  {restSame && <p className="small muted">הפרקים שלך בכיתות האלה: {secList(s.unitSecs(rest[0]))}</p>}
                </div>
              )}
              <div className="units">
                {rest.map((u) => <UnitCard key={u.key} u={u} showSecs={!sameSecs && !restSame} />)}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}

/** The first step for a teacher in more than one grade: one card per grade she works in. */
function GradesView({ grades }: { grades: string[] }) {
  const s = useStore();
  const units = s.units();
  const home = units.find((u) => u.sub === HOME_SUB);
  const myIds = [...new Set(units.flatMap((u) => u.ids))];
  const all = unitStats(myIds);
  const hits = s.ui.q ? myIds.map((i) => STUDENTS[i]).filter((st) => nameHas(st, s.ui.q)).sort(byClass) : [];
  return (
    <div className="stack" style={{ gap: '1.5rem' }}>
      <div className="stack" style={{ gap: '.4rem' }}>
        <h1>שלום, {s.role.first}</h1>
        <p className="muted">יש לך <b className="num">{myIds.length}</b> תלמידים עם תיק סמ״ל ב-{grades.length} שכבות. בוחרים שכבה, ואז כיתה.</p>
      </div>
      <ResumeCard />
      <QuickActions />
      <div className="hero-row duo">
        <div className="card stack prog">
          <div className="spread"><b>ההתקדמות שלך בכל השכבות</b><span className="num muted">{all.done} מתוך {all.total} פרקים</span></div>
          <span className="big num prog-pct">{pctOf(all.done, all.total)}%</span>
          <Bar pct={pctOf(all.done, all.total)} />
          <p className="small muted"><span className="num">{all.complete}</span> מתוך {all.n} תיקים הושלמו<span className="prog-note"> · מופיעים רק תלמידים שברשימת תיקי הסמ״ל</span></p>
        </div>
        <DeadlineCard />
      </div>
      {/* a homeroom teacher's own class, above the grades */}
      {!s.ui.q && home && <UnitCard u={home} showSecs={false} home />}
      <div className="spread"><h2>השכבות שלי</h2><SearchBox placeholder="חיפוש תלמיד בכל השכבות" /></div>
      {s.ui.q ? (
        <div className="students">
          {hits.length ? hits.map((st) => <StudentRow key={st.i} st={st} showCls />) : <p className="muted">לא נמצאו תלמידים בשם הזה.</p>}
        </div>
      ) : (
        <div className="units">
          {grades.map((g) => {
            const us = units.filter((u) => u.grade === g);
            const st = unitStats([...new Set(us.flatMap((u) => u.ids))]);
            const left = st.n - st.complete;
            const names = us.map((u) => (u.group ? u.label : u.cls ?? u.label));
            const isHome = us.some((u) => u.sub === HOME_SUB);
            return (
              <div className="card unit go" key={g}>
                <div className="spread">
                  <h3 className="unit-name"><button className="stretch" onClick={() => (us.length === 1 ? s.openUnit(us[0].key) : s.go('home', { q: '', grade: g }))}>שכבת {g}</button></h3>
                  {!st.n ? <span className="chip empty">אין תיקים</span> : left ? <span className="chip partial">{left} טרם הושלמו</span> : <span className="chip done">הכול הושלם</span>}
                </div>
                <p className="small muted">{names.join(' · ')} · <span className="num">{st.n}</span> תיקי סמ״ל{isHome && ' · כאן כיתת החינוך שלך'}</p>
                <div className="unit-foot">
                  <Bar pct={pctOf(st.done, st.total)} />
                  <div className="spread small"><span className="muted num">{st.done} מתוך {st.total} פרקים מולאו</span><span className="go-cta" aria-hidden="true">{us.length === 1 ? (us[0].group ? 'לקבוצה' : 'לכיתה') : `ל-${us.length} ה${us.every((u) => u.group) ? 'קבוצות' : 'כיתות'}`} ←</span></div>
                </div>
              </div>
            );
          })}
        </div>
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
  const title = home ? `כיתת החינוך שלי · ${u.cls}` : u.label;
  return (
    <div className={`card unit${home ? ' home' : ''}${st.n ? ' go' : ''}`}>
      <div className="spread">
        {/* the class name is the card's one button, stretched over the whole card */}
        <h3 className="unit-name">{st.n ? <button className="stretch" onClick={() => s.openUnit(u.key)}>{title}</button> : title}</h3>
        {!st.n ? <span className="chip empty">אין תיקים</span> : left ? <span className="chip partial">{left} טרם הושלמו</span> : <span className="chip done">הכול הושלם</span>}
      </div>
      <p className="small muted">
        {u.group ? <>תלמידים מ{per.map(([c, n], k) => <span key={c}>{k ? ', ' : ''}{c} (<span className="num">{n}</span>)</span>)}</> : !home && u.sub}{!home && ' · '}<span className="num">{st.n}</span> תיקי סמ״ל
        {home && showSecs && <> · כל פרקי המחנך/ת{u.also && <> ו{u.also}</>} (<span className="num">{s.unitSecs(u).length}</span>)</>}
      </p>
      {!home && showSecs && <p className="small"><span className="chip mashov">{u.as ?? 'מחנך/ת'}</span> {u.as ? <>הפרקים שלך כאן: {secList(s.unitSecs(u))}</> : <>כל פרקי המחנך/ת{u.also && <> ו{u.also}</>} (<span className="num">{s.unitSecs(u).length}</span>)</>}</p>}
      {st.n ? (
        <div className="unit-foot">
          <Bar pct={pctOf(st.done, st.total)} />
          <div className="spread small"><span className="muted num">{st.done} מתוך {st.total} פרקים מולאו</span><span className="go-cta" aria-hidden="true">לרשימת התלמידים ←</span></div>
        </div>
      ) : (
        <>
          <p className="small muted">עוד אין תלמידים מהכיתה הזו ברשימת תיקי הסמ״ל, אז אין כאן מה למלא.</p>
          {u.cls && s.listClasses().includes(u.cls) && <button className="btn" onClick={() => s.go('semel', { cls: u.cls, q: '' })}>הוספת תלמידים לרשימה</button>}
        </>
      )}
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
  if (s.ui.q) list = list.filter((x) => nameHas(x, s.ui.q));
  // the least filled first; equal ones stay in the usual order
  if (s.ui.sort === 'least') {
    const part = new Map(list.map((x) => { const p = s.progress(x.i); return [x.i, pctOf(p.done, p.total)]; }));
    list.sort((a, b) => part.get(a.i)! - part.get(b.i)!);
  }

  const tabs: [typeof s.ui.filter, string][] = [['all', 'כל התלמידים'], ['todo', 'טרם הושלמו'], ['done', 'הושלמו']];
  // a homeroom teacher adds students of her class; the coordinators add in every class
  const canAdd = !!u.cls && s.listClasses().includes(u.cls);
  const addBtn = canAdd && <button className="btn" onClick={() => s.go('semel', { cls: u.cls, q: '' })}>הוספת תלמידים לרשימה</button>;

  return (
    <div className="stack" style={{ gap: '1.5rem' }}>
      {multi && (
        <nav className="crumbs" aria-label="מיקום">
          <button onClick={() => s.go('home', { q: '', grade: null })}>{s.homeLabel()}</button><span aria-hidden="true">‹</span>
          {s.myGrades().length > 1 && <><button onClick={() => s.go('home', { q: '', grade: u.grade })}>שכבת {u.grade}</button><span aria-hidden="true">‹</span></>}
          <span>{u.label}</span>
        </nav>
      )}
      <div className="stack" style={{ gap: '.4rem' }}>
        <h1>{multi ? u.label : `שלום, ${s.role.first}`}</h1>
        <p className="muted">
          {multi
            ? <>{u.sub} · <span className="num">{st.n}</span> תיקי סמ״ל{u.as && <> · כאן את/ה {u.as}, ובכל תיק מופיעים רק: <b>{secList(s.unitSecs(u))}</b></>}{u.also && <> · כאן את/ה גם המורה ל{u.also}</>}</>
            : `אלה התלמידים מכיתת החינוך שלך, ${u.label}, שנפתח להם תיק סמ״ל. בכל תיק מופיעים רק הפרקים שבאחריותך.`}
        </p>
      </div>
      {!multi && <><ResumeCard /><QuickActions /></>}
      {!u.ids.length ? (
        <div className="card stack">
          <b>עוד אין תלמידים מ{u.label} ברשימת תיקי הסמ״ל</b>
          <p className="muted">
            תיק סמ״ל נפתח רק לתלמידים שברשימה.{' '}
            {canAdd
              ? 'מסמנים את התלמידים שצריכים תיק, והם יופיעו כאן ואצל כל המורים שלהם.'
              : 'כשהמחנך/ת, רכזת ההכלה, רכזת השכבה, היועצת או המת״לית יוסיפו תלמידים לרשימה, הם יופיעו כאן.'}
          </p>
          {addBtn && <div>{addBtn}</div>}
        </div>
      ) : <>
      <div className="hero-row">
        <div className="card stack">
          <div className="spread"><b>{multi ? `ההתקדמות ב${u.label}` : 'ההתקדמות שלך'}</b><span className="num muted">{st.done} מתוך {st.total} פרקים</span></div>
          <Bar pct={pctOf(st.done, st.total)} />
          <p className="small muted"><span className="num">{st.complete}</span> מתוך {st.n} תיקים הושלמו · מופיעים רק תלמידים שברשימת תיקי הסמ״ל</p>
          <div className="row">
            <button className="btn primary" onClick={() => s.go('bulk')}>מילוי מהיר ל{cls ? `תלמידי ${cls} בקבוצה` : u.group ? 'כל הקבוצה' : 'כל הכיתה'}</button>
            <span className="small muted">היגד אחד, כל התלמידים בבת אחת</span>
          </div>
          {addBtn && <div className="row">{addBtn}<span className="small muted">סימון תלמידים נוספים מהכיתה שצריכים תיק</span></div>}
        </div>
        <DeadlineCard />
      </div>
      {u.group && (
        <div className="row">
          <span className="small muted"><b>כיתה:</b></span>
          <Slide className="tabs" role="group" aria-label="סינון לפי כיתה">
            <button aria-pressed={!cls} onClick={() => s.setUi({ cls: null })}>כל הכיתות <span className="num">({u.ids.length})</span></button>
            {groupClasses.map((c) => (
              <button key={c} aria-pressed={cls === c} onClick={() => s.setUi({ cls: c })}>{c} <span className="num">({u.ids.filter((i) => STUDENTS[i].cls === c).length})</span></button>
            ))}
          </Slide>
        </div>
      )}
      <div className="spread">
        <Slide className="tabs" role="group" aria-label="סינון">
          {tabs.map(([k, l]) => <button key={k} aria-pressed={s.ui.filter === k} onClick={() => s.setUi({ filter: k })}>{l}</button>)}
        </Slide>
        <div className="row list-tools">
          <label className="row small sort-by">מיון:
            <select className="input" value={s.ui.sort} onChange={(e) => s.setUi({ sort: e.target.value as typeof s.ui.sort })}>
              <option value="name">לפי שם</option>
              <option value="least">הכי פחות מולא</option>
            </select>
          </label>
          <SearchBox placeholder="חיפוש לפי שם" />
        </div>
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
      </>}
    </div>
  );
}
