import { useState, type ReactNode } from 'react';
import { GRADE_ORDER, STUDENTS, gradeOf } from '../config/demoSchool';
import { byName } from '../lib/util';
import { useStore } from '../store';
import type { RoleKey, SectionKey, Student } from '../types';
import { Avatar, Drawer } from './common';

/** A shortcut on the home page: pick a student, land on the place in the file where this is added. */
interface Action {
  key: string;
  label: string;
  /** the picker's heading: what happens after the student is picked */
  pick: string;
  sec: SectionKey;
  /** a new log entry opens straight away */
  newEntry?: boolean;
  /** the element on the page to scroll to and focus */
  focus?: string;
}

const ACT: Record<string, Action> = {
  parents: { key: 'parents', label: 'תיעוד שיחת הורים', pick: 'לתיעוד שיחה עם ההורים של', sec: 'hobbies', focus: 'convo-parents' },
  student: { key: 'student', label: 'תיעוד שיחה עם תלמיד/ה', pick: 'לתיעוד שיחה אישית עם', sec: 'hobbies', focus: 'convo-student' },
  tests: { key: 'tests', label: 'מבדק עמי״ת', pick: 'למבדקי עמי״ת של', sec: 'tests' },
  interventions: { key: 'interventions', label: 'תיעוד התערבות', pick: 'להוספת התערבות בתיק של', sec: 'interventions', newEntry: true },
  files: { key: 'files', label: 'העלאת מסמכים', pick: 'להעלאת מסמכים לתיק של', sec: 'files', focus: 'add-files' },
};

const BY_ROLE: Partial<Record<RoleKey, Action[]>> = {
  mechanech: [ACT.parents, ACT.student],
  matal: [ACT.tests, ACT.interventions, ACT.files],
  shiluv: [ACT.interventions],
  sal: [ACT.interventions],
  hachala: [ACT.interventions, ACT.files],
};

/** "פעולות מהירות": the things a role adds most often, each one student away. */
export function QuickActions() {
  const s = useStore();
  const [open, setOpen] = useState<Action | null>(null);
  const [q, setQ] = useState('');
  const [grade, setGrade] = useState<string | null>(null);
  const [cls, setCls] = useState<string | null>(null);
  const acts = BY_ROLE[s.roleKey] ?? [];
  // only the students whose file has this page for this teacher (a homeroom teacher's conversations: her own class)
  const studentsFor = (a: Action) => [...new Set(s.units().flatMap((u) => u.ids))]
    .filter((i) => s.secsFor(i).includes(a.sec))
    .map((i) => STUDENTS[i]);
  const shown = acts.filter((a) => studentsFor(a).length);
  if (!shown.length) return null;

  const close = () => { setOpen(null); setQ(''); setGrade(null); setCls(null); };
  const go = (sid: number) => {
    const a = open!;
    close();
    s.openStudent(sid, a.sec, a.newEntry ? { id: 'new' } : null, a.focus ?? null);
  };

  // step by step: the grade, then the class, then the student; a step with one choice is skipped
  const all = open ? studentsFor(open) : [];
  const grades = [...new Set(all.map((st) => gradeOf(st.cls)))].sort((a, b) => GRADE_ORDER.indexOf(a) - GRADE_ORDER.indexOf(b));
  const g = grades.length === 1 ? grades[0] : grade;
  const classesIn = g ? [...new Set(all.filter((st) => gradeOf(st.cls) === g).map((st) => st.cls))].sort((a, b) => a.localeCompare(b, 'he', { numeric: true })) : [];
  const c = classesIn.length === 1 ? classesIn[0] : cls && classesIn.includes(cls) ? cls : null;
  const count = (n: number) => (n === 1 ? 'תלמיד/ה אחד/ת' : `${n} תלמידים`);
  const row = (key: string, label: string, n: number, onClick: () => void) => (
    <button key={key} className="pick-row" onClick={onClick}>
      <span className="pick-name">{label}</span>
      <span className="small muted num">{count(n)}</span>
      <span className="chev" aria-hidden="true">←</span>
    </button>
  );
  const studentRow = (st: Student) => (
    <button key={st.i} className="pick-row" onClick={() => go(st.i)} aria-label={`${open!.pick} ${st.first} ${st.last}, כיתה ${st.cls}`}>
      <Avatar st={st} />
      <span className="pick-name">{st.first} {st.last}</span>
      <span className="chev" aria-hidden="true">←</span>
    </button>
  );

  // a search looks in every grade and class at once
  const hits = q.trim() ? all.filter((st) => `${st.first} ${st.last}`.includes(q.trim())) : [];
  const hitClasses = [...new Set(hits.map((st) => st.cls))].sort((a, b) => a.localeCompare(b, 'he', { numeric: true }));

  let body: ReactNode;
  if (q.trim()) {
    body = !hits.length ? <p className="muted">לא נמצאו תלמידים בשם הזה.</p> : hitClasses.map((x) => (
      <div className="stack" style={{ gap: '.4rem' }} key={x}>
        {hitClasses.length > 1 && <h3 className="grade-head">כיתה {x}</h3>}
        <div className="pick-list">{hits.filter((st) => st.cls === x).sort(byName).map(studentRow)}</div>
      </div>
    ));
  } else if (!g) {
    body = <div className="pick-list" role="group" aria-label="בחירת שכבה">
      {grades.map((x) => row(x, `שכבת ${x}`, all.filter((st) => gradeOf(st.cls) === x).length, () => setGrade(x)))}
    </div>;
  } else if (!c) {
    body = <div className="pick-list" role="group" aria-label="בחירת כיתה">
      {classesIn.map((x) => row(x, `כיתה ${x}`, all.filter((st) => st.cls === x).length, () => setCls(x)))}
    </div>;
  } else {
    body = <div className="pick-list" role="group" aria-label={`תלמידי ${c}`}>{all.filter((st) => st.cls === c).sort(byName).map(studentRow)}</div>;
  }
  // the way back: only steps that had a real choice
  const crumbs = !q.trim() && g && (grades.length > 1 || (c && classesIn.length > 1)) && (
    <nav className="crumbs" aria-label="מיקום">
      {grades.length > 1 && <><button onClick={() => { setGrade(null); setCls(null); }}>כל השכבות</button><span aria-hidden="true">‹</span></>}
      {c && classesIn.length > 1 ? <><button onClick={() => setCls(null)}>שכבת {g}</button><span aria-hidden="true">‹</span><span>{c}</span></> : <span>שכבת {g}</span>}
    </nav>
  );
  const sub = q.trim() ? 'תוצאות החיפוש בכל הכיתות' : !g ? 'בוחרים שכבה' : !c ? 'בוחרים כיתה' : 'בוחרים תלמיד/ה, והתיק נפתח במקום הנכון';

  return (
    <section className="card quick" aria-labelledby="quick-h">
      <h2 id="quick-h" className="quick-h">פעולות מהירות</h2>
      <div className="quick-btns">
        {shown.map((a) => <button key={a.key} className="btn" onClick={() => setOpen(a)}>{a.label}</button>)}
      </div>
      {open && (
        <Drawer label={open.label} title={open.label} sub={sub} onClose={close}>
          <input className="input" placeholder="חיפוש לפי שם, בכל הכיתות" aria-label="חיפוש תלמיד/ה לפי שם, בכל הכיתות" value={q} onChange={(e) => setQ(e.target.value)} />
          {crumbs}
          {body}
        </Drawer>
      )}
    </section>
  );
}
