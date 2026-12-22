import { useState } from 'react';
import { STUDENTS } from '../config/demoSchool';
import { periodOf } from '../config/tik';
import { byName } from '../lib/util';
import { useStore } from '../store';
import { Slide } from './Slide';
import type { FormValues, Student } from '../types';
import { SearchBox } from './common';

/** The intervention types of the log (the "סוג התערבות" field), in the form's order. */
const ITYPES = ['סל אישי', 'הכלה לימודית', 'הכלה רגשית-חברתית', 'שילוב', 'אל״ה'];

/** A low level in עמי״ת is red, a basic one amber, the rest green. */
const tone = (level?: string) =>
  !level ? 'empty' : level.startsWith('נמוכה') ? 'bad' : level === 'בסיסית' ? 'partial' : 'done';

/** The latest עמי״ת the student took: ט׳ when there is one, otherwise ז׳. */
function amitOf(t: FormValues, st: Student) {
  const tries: ['a9' | 'a7', string][] = periodOf(st.cls).grade === 'ט׳' ? [['a9', 'ט׳'], ['a7', 'ז׳']] : [['a7', 'ז׳']];
  for (const [p, y] of tries) {
    if (t[`${p}r`] || t[`${p}w`]) return { y, r: t[`${p}r`], w: t[`${p}w`], rl: t[`${p}rl`], wl: t[`${p}wl`] };
  }
  return tries.some(([p]) => t[`${p}na`] === '1') ? 'na' : undefined;
}

/** One עמי״ת score: the number, and the skill under it, colored by the level entered in the file. */
function Score({ v, level, l, short }: { v?: string; level?: string; l: string; short: string }) {
  return (
    <span className={`cv-score ${v ? tone(level) : 'empty'}`} title={level ? `רמת ביצוע: ${level}` : undefined}>
      <b className="num">{v || '—'}</b>
      <small><span className="cv-long">{l}</span><span className="cv-short">{short}</span></small>
      {level && <span className="sr-only">, רמת ביצוע {level}</span>}
    </span>
  );
}

/**
 * מבט כיתתי: every student of a class on one screen. Students with a Semel file are yellow, with their latest
 * עמי״ת scores and the kinds of intervention logged in their file (סל אישי, אל״ה...). The others show the name only.
 */
export function ClassView() {
  const s = useStore();
  // only the yellow cards: the students with a Semel file
  const [onlyFile, setOnlyFile] = useState(false);
  const classes = s.viewClasses();
  if (!classes.length) return (
    <div className="stack" style={{ gap: '1.5rem' }}>
      <h1>מבט כיתתי</h1>
      <div className="card"><p className="muted">עוד לא שובצת לאף כיתה. אחרי השיבוץ יופיעו כאן הכיתות שלך.</p></div>
    </div>
  );
  // a homeroom teacher starts on her own class
  const cls = s.ui.cls && classes.includes(s.ui.cls) ? s.ui.cls : s.homeClasses().find((c) => classes.includes(c)) ?? classes[0];
  // the personal-basket teacher sees only her students
  const all = STUDENTS.filter((x) => x.cls === cls && s.seesInClassView(x.i)).sort(byName);
  const limited = STUDENTS.some((x) => x.cls === cls && !s.seesInClassView(x.i));
  const shown = all.filter((x) => (!s.ui.q || `${x.first} ${x.last}`.includes(s.ui.q)) && (!onlyFile || s.inSemel(x.i)));
  const withFile = all.filter((x) => s.inSemel(x.i));
  const mine = new Set(s.units().flatMap((u) => u.ids));
  const openFile = (sid: number) => (s.fills ? s.openStudent(sid) : s.go('print', { sid }));
  const types = (sid: number) => {
    const ts = new Set(s.rec(sid).lists.interventions.map((e) => e.v.itype).filter(Boolean) as string[]);
    return ITYPES.filter((t) => ts.has(t));
  };
  // how many students in the class get each kind of intervention
  // the integration teacher sees only מבדקי עמי״ת: no interventions
  const counts = !s.ownPagesOnly ? ITYPES.map((t) => [t, withFile.filter((x) => types(x.i).includes(t)).length] as const).filter(([, n]) => n) : [];

  return (
    <div className="stack" style={{ gap: '1.5rem' }}>
      <div className="stack" style={{ gap: '.4rem' }}>
        <h1>מבט כיתתי · כיתה {cls}</h1>
        <p className="muted">
          {limited ? 'רק התלמידים שלך בכיתה: מי שבתיעוד מקבל/ת התערבות מסוג סל אישי.' : 'כל תלמידי הכיתה במבט אחד.'} <span className="cv-key" aria-hidden="true" /> בצהוב: תלמידים עם תיק סמ״ל, עם הציון האחרון שלהם
          במבדק עמי״ת{!s.ownPagesOnly && ' וסוגי ההתערבות שתועדו בתיק'}.
        </p>
      </div>
      <div className="spread">
        {classes.length > 1 ? (
          <Slide className="tabs" role="group" aria-label="בחירת כיתה">
            {classes.map((c) => (
              <button key={c} aria-pressed={c === cls} onClick={() => s.setUi({ cls: c })}>{c}</button>
            ))}
          </Slide>
        ) : <span />}
        <SearchBox placeholder="חיפוש לפי שם" />
      </div>

      <div className="spread cv-sum">
        <span className="row" style={{ gap: '1.25rem', flexWrap: 'wrap' }}>
          <span className="cv-count">עם תיק סמ״ל: <b className="num">{withFile.length}/{all.length}</b></span>
          <button className="btn sm quiet cv-only" aria-pressed={onlyFile} onClick={() => setOnlyFile(!onlyFile)}>רק עם תיק סמ״ל</button>
        </span>
        {counts.length > 0 && (
          <span className="cv-legend small">
            {counts.map(([t, n]) => <span key={t} className="chip itype">{t} · <span className="num">{n}</span></span>)}
          </span>
        )}
      </div>

      {shown.length ? (
        <div className="cv-grid">
          {shown.map((st) => {
            const name = `${st.first} ${st.last}`;
            if (!s.inSemel(st.i)) return (
              <div className="cv-card" key={st.i}>
                <div className="cv-name">{name}</div>
                <span className="small muted">אין תיק סמ״ל</span>
              </div>
            );
            const a = amitOf(s.rec(st.i).form.tests, st);
            const ts = types(st.i);
            const opens = mine.has(st.i);
            const logged = s.rec(st.i).lists.interventions.length;
            // a student has one intervention type: once any intervention has it, nothing is missing
            const untyped = ts.length ? undefined : s.rec(st.i).lists.interventions.find((e) => !e.v.itype);
            const fixes = opens && s.fills && s.secsFor(st.i).includes('interventions');
            return (
              <div className={`cv-card on${opens ? ' go' : ''}`} key={st.i}>
                <div className="cv-name">
                  {opens ? <button className="stretch" onClick={() => openFile(st.i)} aria-label={`${name}: לתיק`}>{name}</button> : name}
                </div>
                <div className="cv-part">
                  <span className="cv-lbl"><span className="cv-long">מבדק </span>עמי״ת{a && a !== 'na' ? ` ${a.y}` : ''}</span>
                  {a === 'na' ? <span className="chip empty">לא נבחן/ה</span>
                    : !a ? <span className="chip empty">לא הוזן</span>
                    : (
                      <div className="cv-scores">
                        <Score v={a.r} level={a.rl} l="הבנת הנקרא" short="הבנה" />
                        <Score v={a.w} level={a.wl} l="הבעה בכתב" short="הבעה" />
                      </div>
                    )}
                </div>
                {s.seesPage(st.i, 'interventions') && <div className="cv-part">
                  <span className="cv-lbl">התערבות</span>
                  <div className="cv-chips">
                    {ts.map((t) => <span key={t} className="chip itype">{t}</span>)}
                    {untyped && (fixes
                      ? <button className="chip empty cv-fix" onClick={() => s.openStudent(st.i, 'interventions', { id: untyped.id, field: 'itype' })}
                        aria-label={`${name}: סוג ההתערבות לא סומן, לסימון`}>סוג לא סומן ←</button>
                      : <span className="chip empty">סוג לא סומן</span>)}
                    {!logged && (fixes
                      ? <button className="chip empty cv-fix" onClick={() => s.openStudent(st.i, 'interventions', { id: 'new', field: 'itype' })}
                        aria-label={`${name}: לא תועדה התערבות, להוספה`}>לא תועדה<span className="cv-long"> · להוספה</span> ←</button>
                      : <span className="chip empty">לא תועדה</span>)}
                  </div>
                </div>}
              </div>
            );
          })}
        </div>
      ) : <p className="muted">{s.ui.q ? `לא נמצאו תלמידים בשם הזה${onlyFile ? ' עם תיק סמ״ל' : ''}.` : onlyFile ? 'אין בכיתה תלמידים עם תיק סמ״ל.' : 'אין תלמידים בכיתה.'}</p>}
    </div>
  );
}
