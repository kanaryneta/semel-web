import { useState } from 'react';
import { STUDENTS } from '../config/demoSchool';
import { byName, fmtDate, yearAfter } from '../lib/util';
import { useStore } from '../store';
import { Slide } from './Slide';
import { ConfirmDialog, SearchBox } from './common';


/**
 * The Semel list: which students get a file. The whole class in name order. Each student has a circle:
 * tapping an empty one adds the student, and a ✓ has a red ✕ beside it to take the student off.
 * A homeroom teacher adds and removes students of her own class; the coordinator, the learning-disabilities
 * coordinator and the counsellor in every class. No one else approves: a removed file goes to "recently deleted",
 * and can be restored with everything filled for a year. Adding and removing both ask first.
 */
export function SemelView() {
  const s = useStore();
  const classes = s.listClasses();
  const cls = s.ui.cls && classes.includes(s.ui.cls) ? s.ui.cls : classes[0];
  const all = STUDENTS.filter((x) => x.cls === cls).sort(byName);
  const shown = s.ui.q ? all.filter((x) => `${x.first} ${x.last}`.includes(s.ui.q)) : all;
  const nOn = all.filter((x) => s.inSemel(x.i)).length;
  const openFile = (sid: number) => (s.fills ? s.openStudent(sid) : s.go('print', { sid }));
  const [ask, setAsk] = useState<{ sid: number; add: boolean } | null>(null);
  const removed = s.recentlyRemoved();
  /** "recently deleted" stays folded until asked for */
  const [history, setHistory] = useState(false);

  return (
    <div className="stack" style={{ gap: '1.5rem' }}>
      <div className="stack" style={{ gap: '.4rem' }}>
        <h1>רשימת תיקי סמ״ל · {s.editsAll ? 'כל הכיתות' : s.managesList ? s.myGradesLabel() : `כיתה ${cls}`}</h1>
        <p className="muted">
          תיק סמ״ל נפתח רק לתלמידים שברשימה. כל מורה רואה וממלא/ת רק את התלמידים שברשימה מהכיתות וההקבצות שלו/ה.{' '}
          {s.managesList ? 'לוחצים על העיגול כדי להוסיף תלמיד/ה, ' : 'לוחצים על העיגול ליד השם כדי להוסיף תלמיד/ה מכיתת החינוך שלך, '}
          ועל ✕ האדום כדי להוציא. תיק שהוצא עובר ל״נמחקו לאחרונה״ בתחתית הדף, ואפשר לשחזר אותו במשך שנה.
        </p>
      </div>
      <div className="spread">
        {classes.length > 1 ? (
          <Slide className="tabs" role="group" aria-label="בחירת כיתה">
            {classes.map((c) => {
              const ids = STUDENTS.filter((x) => x.cls === c).map((x) => x.i);
              return (
                <button key={c} aria-pressed={c === cls} onClick={() => s.setUi({ cls: c })}>
                  {c} <span className="num">({s.listed(ids).length}/{ids.length})</span>
                </button>
              );
            })}
          </Slide>
        ) : <span />}
        <SearchBox placeholder="חיפוש לפי שם" />
      </div>

      <section className="stack" aria-label={`תלמידי ${cls}`}>
        <h2>תלמידי {cls} <span className="small muted num">· {nOn} מתוך {all.length} ברשימה</span></h2>
        {shown.length ? (
          <div className="students">
            {shown.map((st) => {
              const e = s.semelOf(st.i);
              const gone = !e && s.removedOf(st.i);
              const name = `${st.first} ${st.last}`;
              return (
                <div className={`lrow${e ? ' on' : gone ? ' gone' : ''}`} key={st.i}>
                  {e
                    ? <span className="mark" role="img" aria-label="ברשימה">✓</span>
                    : <button className="mark" aria-label={`הוספת ${name} לרשימה`} title="הוספה לרשימה" onClick={() => setAsk({ sid: st.i, add: true })} />}
                  {e
                    ? <button className="xmark" aria-label={`הוצאת ${name} מהרשימה`} title="הוצאה מהרשימה" onClick={() => setAsk({ sid: st.i, add: false })}>✕</button>
                    : <span className="xmark-gap" aria-hidden="true" />}
                  <div className="nm">
                    <div className="name">{name}</div>
                    <div className="small muted num">ת״ז {st.id}</div>
                  </div>
                  {e ? (
                    <span className="small"><b className="ok-ink">ברשימה</b> <span className="muted">· נוסף/ה על ידי {e.by} · <span className="num">{fmtDate(e.date)}</span></span></span>
                  ) : gone ? (
                    <span className="small muted">הוצא/ה מהרשימה ב-<span className="num">{fmtDate(gone.removedOn)}</span> · אפשר לשחזר</span>
                  ) : <span className="small muted">אין תיק סמ״ל</span>}
                  {e ? (
                    <div className="end"><button className="btn sm quiet" onClick={() => openFile(st.i)}>לתיק</button></div>
                  ) : gone && (
                    <div className="end"><button className="btn sm" onClick={() => s.restore(st.i)}>שחזור התיק</button></div>
                  )}
                </div>
              );
            })}
          </div>
        ) : <p className="muted">לא נמצאו תלמידים בשם הזה.</p>}
      </section>

      <div>
        <button className="btn quiet" aria-expanded={history} aria-controls="removed-list" onClick={() => setHistory(!history)}>
          {history ? 'הסתרת היסטוריית נמחקו לאחרונה' : 'הצגת היסטוריית נמחקו לאחרונה'} <span className="num">({removed.length})</span>
        </button>
      </div>
      {history && <section className="stack" id="removed-list" aria-labelledby="removed-h">
        <div className="stack" style={{ gap: '.3rem' }}>
          <h2 id="removed-h">היסטוריה · נמחקו לאחרונה <span className="small muted num">· {removed.length}</span></h2>
          <p className="small muted">תיקים שהוצאו מהרשימה בשנה האחרונה{s.editsAll ? ' בכל הכיתות' : s.managesList ? ` ב${s.myGradesLabel()}` : ` בכיתה ${cls}`}. מה שמולא בהם נשמר, ושחזור מחזיר את התלמיד/ה לרשימה עם כל התיק.</p>
        </div>
        {removed.length ? (
          <div className="students">
            {removed.map((r) => {
              const st = STUDENTS[r.sid];
              return (
                <div className="lrow gone" key={r.sid}>
                  <div className="nm">
                    <div className="name">{st.first} {st.last}</div>
                    <div className="small muted num">{st.cls} · ת״ז {st.id}</div>
                  </div>
                  <span className="small muted">
                    הוצא/ה על ידי {r.removedBy} · <span className="num">{fmtDate(r.removedOn)}</span>
                    {' '}· אפשר לשחזר עד <span className="num">{fmtDate(yearAfter(r.removedOn))}</span>
                  </span>
                  <div className="end"><button className="btn sm" onClick={() => s.restore(r.sid)}>שחזור התיק</button></div>
                </div>
              );
            })}
          </div>
        ) : <p className="muted">לא נמחקו תיקים בשנה האחרונה.</p>}
      </section>}
      {ask && <Ask sid={ask.sid} add={ask.add} onClose={() => setAsk(null)} />}
    </div>
  );
}

/** "Are you sure?" before adding a student or taking one off. */
function Ask({ sid, add, onClose }: { sid: number; add: boolean; onClose: () => void }) {
  const s = useStore();
  const st = STUDENTS[sid];
  const name = `${st.first} ${st.last}`;
  if (add) {
    return (
      <ConfirmDialog title={`להוסיף את ${name} לרשימת תיקי הסמ״ל?`} yes={`כן, להוסיף את ${st.first}`} onYes={() => s.addToList(sid)} onClose={onClose}>
        <p>ייפתח תיק סמ״ל ל{name} מכיתה {st.cls}. כל המורים של {st.first} יראו את התיק ויתבקשו למלא אותו.</p>
      </ConfirmDialog>
    );
  }
  return (
    <ConfirmDialog title={`להוציא את ${name} מרשימת תיקי הסמ״ל?`} yes="כן, להוציא מהרשימה" danger onYes={() => s.removeFromList(sid)} onClose={onClose}>
      <p>התיק של {st.first} ייסגר, ואף מורה לא יראה אותו או ימלא אותו.</p>
      <p className="muted">מה שכבר מולא נשמר: התיק עובר ל״נמחקו לאחרונה״, ואפשר לשחזר אותו משם במשך שנה.</p>
    </ConfirmDialog>
  );
}
