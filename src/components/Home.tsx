import { DOMAINS, SECTIONS, isDomain } from '../config/tik';
import { STUDENTS } from '../config/demoSchool';
import { byName, pctOf } from '../lib/util';
import { store, useStore } from '../store';
import type { SectionKey, Student, Unit } from '../types';
import { Bar, DeadlineCard, SearchBox, StudentRow } from './common';

/** The teacher's pages in words; a long list (a homeroom teacher has most of the file) becomes a count. */
const secList = (secs: SectionKey[]) => (secs.length > 7 ? `${secs.length} פרקים` : secs.map((x) => SECTIONS[x].title).join(' · '));
const byClass = (a: Student, b: Student) => a.cls.localeCompare(b.cls) || byName(a, b);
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
  // a teacher just added, not yet assigned to a class
  if (!units.length) return (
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
  // the other classes usually share one role and one set of sections: say it once above them, not on every card
  const restSame = rest.every((u) => u.as === rest[0].as && secList(s.unitSecs(u)) === secList(s.unitSecs(rest[0])));
  const restSorted = byGrade(rest).flatMap(([, us]) => us);
  const hits = s.ui.q ? myIds.map((i) => STUDENTS[i]).filter((st) => `${st.first} ${st.last}`.includes(s.ui.q)).sort(byClass) : [];

  return (
    <div className="stack" style={{ gap: '1.5rem' }}>
      <div className="stack" style={{ gap: '.4rem' }}>
        <h1>שלום, {s.role.first}</h1>
        <p className="muted">
          יש לך <b className="num">{myIds.length}</b> תלמידים עם תיק סמ״ל ב-{units.length} {plural}.
          {sameSecs && <> הפרקים שלך בכל תיק: <b>{secList(s.unitSecs(units[0]))}</b>.</>}
        </p>
      </div>
      <ResumeCard />
      <div className="hero-row">
        <div className="card stack">
          <div className="spread"><b>ההתקדמות שלך בכל ה{plural}</b><span className="num muted">{all.done} מתוך {all.total} פרקים</span></div>
          <Bar pct={pctOf(all.done, all.total)} />
          <p className="small muted"><span className="num">{all.complete}</span> מתוך {all.n} תיקים הושלמו · מופיעים רק תלמידים שברשימת תיקי הסמ״ל</p>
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
          <section className="stack" aria-label={home ? 'כיתות שבהן את/ה מלמד/ת' : plural}>
            {home && (
              <div className="stack" style={{ gap: '.15rem' }}>
                <h3 className="part-head">{restSame && rest[0].as ? `כיתות שבהן את/ה ${rest[0].as}` : 'כיתות שבהן את/ה מלמד/ת'}</h3>
                {restSame && <p className="small muted">הפרקים שלך בכיתות האלה: {secList(s.unitSecs(rest[0]))}</p>}
              </div>
            )}
            <div className="units">
              {restSorted.map((u) => <UnitCard key={u.key} u={u} showSecs={!sameSecs && !restSame} />)}
            </div>
          </section>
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
    <div className={`card unit${home ? ' home' : ''}${st.n ? ' go' : ''}`}>
      <div className="spread">
        {/* the class name is the card's one button, stretched over the whole card */}
        <h3 className="unit-name">{st.n ? <button className="stretch" onClick={() => s.openUnit(u.key)}>{u.label}</button> : u.label}</h3>
        {!st.n ? <span className="chip empty">אין תיקים</span> : left ? <span className="chip partial">{left} טרם הושלמו</span> : <span className="chip done">הכול הושלם</span>}
      </div>
      <p className="small muted">
        {u.group ? <>תלמידים מ{per.map(([c, n], k) => <span key={c}>{k ? ', ' : ''}{c} (<span className="num">{n}</span>)</span>)}</> : u.sub} · <span className="num">{st.n}</span> תיקי סמ״ל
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
  if (s.ui.q) list = list.filter((x) => `${x.first} ${x.last}`.includes(s.ui.q));

  const tabs: [typeof s.ui.filter, string][] = [['all', 'כל התלמידים'], ['todo', 'טרם הושלמו'], ['done', 'הושלמו']];
  // a homeroom teacher adds students of her class; the coordinators add in every class
  const canAdd = !!u.cls && s.listClasses().includes(u.cls);
  const addBtn = canAdd && <button className="btn" onClick={() => s.go('semel', { cls: u.cls, q: '' })}>הוספת תלמידים לרשימה</button>;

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
            ? <>{u.sub} · <span className="num">{st.n}</span> תיקי סמ״ל{u.as && <> · כאן את/ה {u.as}, ובכל תיק מופיעים רק: <b>{secList(s.unitSecs(u))}</b></>}{u.also && <> · כאן את/ה גם המורה ל{u.also}</>}</>
            : `אלה התלמידים מכיתת החינוך שלך, ${u.label}, שנפתח להם תיק סמ״ל. בכל תיק מופיעים רק הפרקים שבאחריותך.`}
        </p>
      </div>
      {!multi && <ResumeCard />}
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
      </>}
    </div>
  );
}
