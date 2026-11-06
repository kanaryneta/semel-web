import { useState } from 'react';
import { STUDENTS } from '../config/demoSchool';
import { byName, fmtDate } from '../lib/util';
import { useStore } from '../store';
import { ConfirmDialog, SearchBox } from './common';


/**
 * The Semel list: which students get a file. The whole class in name order. Each student has a circle:
 * tapping an empty one adds the student, and a ✓ has a red ✕ beside it to take the student off.
 * A homeroom teacher adds students of her own class, and her ✕ only asks: the coordinator approves.
 * The coordinator, the learning-disabilities coordinator and the counsellor add and remove in every class.
 * Adding and removing both ask first.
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
  const pending = s.pendingRemovals().map((e) => ({ e, st: STUDENTS[e.sid] })).sort((a, b) => a.st.cls.localeCompare(b.st.cls) || byName(a.st, b.st));

  return (
    <div className="stack" style={{ gap: '1.5rem' }}>
      <div className="stack" style={{ gap: '.4rem' }}>
        <h1>רשימת תיקי סמ״ל · {s.managesList ? 'שכבת ח׳' : `כיתה ${cls}`}</h1>
        <p className="muted">
          תיק סמ״ל נפתח רק לתלמידים שברשימה. כל מורה רואה וממלא/ת רק את התלמידים שברשימה מהכיתות וההקבצות שלו/ה.{' '}
          {s.managesList
            ? 'לוחצים על העיגול כדי להוסיף תלמיד/ה, ועל ✕ האדום כדי להוציא.'
            : 'לוחצים על העיגול ליד השם כדי להוסיף תלמיד/ה מכיתת החינוך שלך. לחיצה על ✕ האדום שולחת לרכזת השכבה בקשה להוציא, וההוצאה ממתינה לאישורה.'}
        </p>
      </div>
      {pending.length > 0 && (
        <div className="note alert">
          <b>בקשות להוצאה מהרשימה שממתינות לאישור · <span className="num">{pending.length}</span></b>
          <div className="students">
            {pending.map(({ e, st }) => (
              <div className="row" key={st.i}>
                <span><b>{st.first} {st.last}</b> · {st.cls} <span className="small muted">· ביקש/ה {e.drop!.by} · <span className="num">{fmtDate(e.drop!.date)}</span></span></span>
                <button className="btn sm danger" onClick={() => s.removeFromList(st.i)}>אישור ההוצאה</button>
                <button className="btn sm quiet" onClick={() => s.keepOnList(st.i)}>השארה ברשימה</button>
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="spread">
        {classes.length > 1 ? (
          <div className="tabs" role="group" aria-label="בחירת כיתה">
            {classes.map((c) => {
              const ids = STUDENTS.filter((x) => x.cls === c).map((x) => x.i);
              return (
                <button key={c} aria-pressed={c === cls} onClick={() => s.setUi({ cls: c })}>
                  {c} <span className="num">({s.listed(ids).length}/{ids.length})</span>
                </button>
              );
            })}
          </div>
        ) : <span />}
        <SearchBox placeholder="חיפוש לפי שם" />
      </div>

      <section className="stack" aria-label={`תלמידי ${cls}`}>
        <h2>תלמידי {cls} <span className="small muted num">· {nOn} מתוך {all.length} ברשימה</span></h2>
        {shown.length ? (
          <div className="students">
            {shown.map((st) => {
              const e = s.semelOf(st.i);
              const name = `${st.first} ${st.last}`;
              return (
                <div className={`lrow${e ? ' on' : ''}${e?.drop ? ' drop' : ''}`} key={st.i}>
                  {e
                    ? <span className="mark" role="img" aria-label="ברשימה">✓</span>
                    : <button className="mark" aria-label={`הוספת ${name} לרשימה`} title="הוספה לרשימה" onClick={() => setAsk({ sid: st.i, add: true })} />}
                  {e ? (
                    e.drop
                      ? <button className="xmark wait" aria-label={`ביטול הבקשה להוציא את ${name}`} title="ביטול הבקשה" onClick={() => s.keepOnList(st.i)}>✕</button>
                      : <button className="xmark" aria-label={`הוצאת ${name} מהרשימה`} title={s.managesList ? 'הוצאה מהרשימה' : 'בקשה להוצאה מהרשימה'}
                          onClick={() => setAsk({ sid: st.i, add: false })}>✕</button>
                  ) : <span className="xmark-gap" aria-hidden="true" />}
                  <div className="nm">
                    <div className="name">{name}</div>
                    <div className="small muted num">ת״ז {st.id}</div>
                  </div>
                  {e?.drop ? (
                    <span className="small"><span className="chip partial" style={{ whiteSpace: 'normal' }}>ממתין/ה לאישור הרכזת להוצאה</span> <span className="muted">· ביקש/ה {e.drop.by} · <span className="num">{fmtDate(e.drop.date)}</span></span></span>
                  ) : e ? (
                    <span className="small"><b className="ok-ink">ברשימה</b> <span className="muted">· נוסף/ה על ידי {e.by} · <span className="num">{fmtDate(e.date)}</span></span></span>
                  ) : <span className="small muted">אין תיק סמ״ל</span>}
                  {e && (
                    <div className="end">
                      {e.drop && s.managesList && <>
                        <button className="btn sm danger" onClick={() => s.removeFromList(st.i)}>אישור ההוצאה</button>
                        <button className="btn sm quiet" onClick={() => s.keepOnList(st.i)}>השארה ברשימה</button>
                      </>}
                      <button className="btn sm quiet" onClick={() => openFile(st.i)}>לתיק</button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : <p className="muted">לא נמצאו תלמידים בשם הזה.</p>}
      </section>
      {ask && <Ask sid={ask.sid} add={ask.add} onClose={() => setAsk(null)} />}
    </div>
  );
}

/** "Are you sure?" before adding a student or taking one off. A homeroom teacher's removal only asks the coordinator. */
function Ask({ sid, add, onClose }: { sid: number; add: boolean; onClose: () => void }) {
  const s = useStore();
  const st = STUDENTS[sid];
  const name = `${st.first} ${st.last}`;
  if (add) {
    return (
      <ConfirmDialog title={`להוסיף את ${name} לרשימת תיקי הסמ״ל?`} yes={`כן, להוסיף את ${st.first}`} onYes={() => s.addToList(sid)} onClose={onClose}>
        <p>ייפתח תיק סמ״ל ל{name} מכיתה {st.cls}. כל המורים של {st.first} יראו את התיק ויתבקשו למלא אותו.</p>
        {!s.managesList && <p className="muted">כדי להוציא את {st.first} מהרשימה אחר כך, צריך אישור של רכזת השכבה.</p>}
      </ConfirmDialog>
    );
  }
  return s.managesList ? (
    <ConfirmDialog title={`להוציא את ${name} מרשימת תיקי הסמ״ל?`} yes="כן, להוציא מהרשימה" danger onYes={() => s.removeFromList(sid)} onClose={onClose}>
      <p>התיק של {st.first} ייסגר, ואף מורה לא יראה אותו או ימלא אותו.</p>
      <p className="muted">מה שכבר מולא נשמר, ויחזור אם {st.first} יתווסף/תתווסף לרשימה שוב.</p>
    </ConfirmDialog>
  ) : (
    <ConfirmDialog title={`להוציא את ${name} מרשימת תיקי הסמ״ל?`} yes="כן, לשלוח בקשה לרכזת" danger onYes={() => s.requestRemoval(sid)} onClose={onClose}>
      <p>ההוצאה לא תתבצע מיד: נשלחת בקשה לרכזת השכבה, וההוצאה ממתינה לאישורה.</p>
      <p className="muted">עד שהרכזת תאשר, התיק של {st.first} נשאר פתוח והמורים ממשיכים למלא אותו. אפשר לבטל את הבקשה בלחיצה נוספת על ✕.</p>
    </ConfirmDialog>
  );
}
