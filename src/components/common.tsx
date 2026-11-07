import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Status, Student } from '../types';
import { PERIOD, STATUS_LABEL } from '../config/tik';
import { daysLeft } from '../lib/logic';
import { SERVER } from '../lib/remote';
import { fmtDate, pctOf } from '../lib/util';
import { ALL_CLASSES } from '../config/demoSchool';
import { staffRows } from '../lib/staff';
import { useStore } from '../store';

export const Bar = ({ pct }: { pct: number }) => (
  <div className="bar" aria-hidden="true"><i style={{ width: `${pct}%` }} /></div>
);

export const StatusChip = ({ status }: { status: Status }) => <span className={`chip ${status}`}>{STATUS_LABEL[status]}</span>;

export function DeadlineCard() {
  const s = useStore();
  const d = daysLeft();
  const [edit, setEdit] = useState(false);
  return (
    <div className="card deadline">
      <span className="muted small"><b>מועד המילוי הבא</b><span className="dl-date"> · {fmtDate(PERIOD.deadline).slice(0, 5)}</span></span>
      <div className="row">
        <span className="big num">{Math.max(d, 0)}</span>
        <span>{d > 0 ? <>ימים נשארו<br />עד {fmtDate(PERIOD.deadline)}</> : 'המועד עבר'}</span>
      </div>
      {s.setsDeadline && <div><button className="btn sm quiet" onClick={() => setEdit(true)}>שינוי המועד</button></div>}
      {edit && <DeadlineDialog onClose={() => setEdit(false)} />}
    </div>
  );
}

/** The inclusion coordinator sets the date every teacher hands in the files by. */
export function DeadlineDialog({ onClose }: { onClose: () => void }) {
  const s = useStore();
  const ref = useRef<HTMLDialogElement>(null);
  const { min, max } = s.deadlineRange();
  const [date, setDate] = useState(s.deadlineISO());
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); }, []);
  const close = () => ref.current?.close();
  const bad = !date ? 'בחרו תאריך.' : date < min ? 'התאריך כבר עבר. בחרו תאריך מהיום והלאה.' : date > max ? `אפשר לבחור עד סוף שנת הלימודים (${fmtDate(max)}).` : '';
  const usual = `${s.school.year}-12-31`;
  // the teachers who still have files to fill, across the school: they hear about the new date in their bell
  const [behind] = useState(() => staffRows(s, [...ALL_CLASSES]).behind.filter((n) => n !== s.me.name));
  const [notify, setNotify] = useState(true);
  const changed = date !== s.deadlineISO();
  return (
    <dialog ref={ref} className="confirm" aria-labelledby="deadline-title" onClose={onClose}
      onClick={(e) => { if (e.target === ref.current) close(); }}>
      <div>
        <h2 id="deadline-title">מועד המילוי</h2>
        <p className="small">עד התאריך הזה כל המורים צריכים להגיש את תיקי הסמ״ל. כולם יראו את המועד החדש, והתזכורות יספרו את הימים לפיו.</p>
        <div className="field">
          <label htmlFor="deadline-date">להגיש עד</label>
          <input className={`input${bad && date ? ' bad' : ''}`} type="date" id="deadline-date" min={min} max={max} value={date}
            onChange={(e) => setDate(e.target.value)} aria-invalid={!!bad || undefined} aria-describedby={bad ? 'deadline-err' : undefined} />
          {bad && <span className="err small" id="deadline-err" role="alert">{bad}</span>}
        </div>
        {s.deadlineCustom() && date !== usual && usual >= min && (
          <div><button className="btn link sm" onClick={() => setDate(usual)}>חזרה למועד הרגיל ({fmtDate(usual)})</button></div>
        )}
        {behind.length > 0 && (
          <label className="row small">
            <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} />
            {behind.length === 1 ? `לשלוח הודעה על המועד החדש ל${behind[0]}, שעוד לא סיים/ה למלא` : `לשלוח הודעה על המועד החדש ל-${behind.length} המורים שעוד לא סיימו למלא`}
          </label>
        )}
        <div className="row">
          <button className="btn primary" disabled={!!bad} onClick={() => { if (changed) s.setDeadline(date, notify ? behind : []); close(); }}>שמירת המועד</button>
          <button className="btn quiet" autoFocus onClick={close}>ביטול</button>
        </div>
      </div>
    </dialog>
  );
}

export function SearchBox({ placeholder }: { placeholder: string }) {
  const s = useStore();
  return (
    <div className="field" style={{ flex: '0 1 20rem' }}>
      <input className="input" id="q" placeholder={placeholder} aria-label={placeholder} value={s.ui.q}
        onChange={(e) => s.setUi({ q: e.target.value.trim() })} />
    </div>
  );
}

/** "My classes ‹ class ‹ ... ‹ current" */
export function Crumbs({ last, mid }: { last: ReactNode; mid?: ReactNode }) {
  const s = useStore();
  const u = s.curUnit();
  const sep = <span aria-hidden="true">‹</span>;
  return (
    <nav className="crumbs" aria-label="מיקום">
      {!s.fills ? (
        <>
          <button onClick={() => s.go('dashboard')}>תמונת מצב שכבתית</button>{sep}
          {s.ui.view !== 'meeting' && <><button onClick={() => s.go('meeting')}>ישיבה פדגוגית · {u.label}</button>{sep}</>}
        </>
      ) : (
        <>
          {s.units().length > 1 && <><button onClick={() => s.go('home', { q: '', grade: null })}>{s.homeLabel()}</button>{sep}</>}
          {s.myGrades().length > 1 && <><button onClick={() => s.go('home', { q: '', grade: u.grade })}>שכבת {u.grade}</button>{sep}</>}
          <button onClick={() => s.openUnit(u.key)}>{u.label}</button>{sep}
        </>
      )}
      {mid && <>{mid}{sep}</>}
      <span>{last}</span>
    </nav>
  );
}

/**
 * The student's photo, so a teacher with many classes can tell who is who.
 * In the real system it comes from Mashov; the demo has no photos and shows initials.
 */
export function Avatar({ st, big }: { st: Student; big?: boolean }) {
  return <span className={`avatar${big ? ' big' : ''}`} aria-hidden="true">{st.first[0]}{st.last[0]}</span>;
}

export function StudentRow({ st, showCls }: { st: Student; showCls: boolean }) {
  const s = useStore();
  const p = s.progress(st.i);
  return (
    <div className={`srow${p.status === 'done' ? ' done' : ''}`}>
      <div className="who">
        <Avatar st={st} />
        <div>
          <div className="name">{st.first} {st.last}</div>
          <div className="small muted num">{showCls && `כיתה ${st.cls} · `}ת״ז {st.id}</div>
        </div>
      </div>
      <div className="prog">
        <div className="spread"><StatusChip status={p.status} /><span className="small muted num">{p.done} / {p.total} פרקים</span></div>
        <Bar pct={pctOf(p.done, p.total)} />
      </div>
      <button className={`btn ${p.status === 'done' ? 'quiet' : 'primary'}`} onClick={() => s.openStudent(st.i)}>
        {p.status === 'done' ? 'צפייה בתיק' : p.status === 'empty' ? 'התחלת מילוי' : 'המשך מילוי'}
      </button>
    </div>
  );
}

/** Mashov figures shown next to some statements. */
export function MashovHint({ st, m }: { st: Student; m: 'attendance' | 'lessons' | 'homework' }) {
  const text = {
    attendance: `ממשוב: נוכחות ${st.att.pct}% · ${st.att.days} ימי חיסור`,
    lessons: `ממשוב: ${st.att.lates} איחורים לשיעורים מתחילת השנה`,
    homework: `ממשוב: ${st.att.hw} פעמים ״לא הכין שיעורי בית״`,
  }[m];
  return <span className="mashov-hint">{text}</span>;
}

/**
 * Wraps a text field and shows "✓ נשמר" in its corner once it has been changed.
 * Typing saves on every keystroke, which otherwise gives no sign that anything was kept.
 * The sign stays while the field has focus and fades a moment after leaving it.
 */
export function Saves({ value, children }: { value: string | undefined; children: ReactNode }) {
  const s = useStore();
  const [on, setOn] = useState(false);
  const [focus, setFocus] = useState(false);
  const last = useRef(value);
  useEffect(() => {
    if (last.current === value) return;
    last.current = value;
    setOn(true);
  }, [value]);
  useEffect(() => {
    if (!on || focus || s.saveOk === false) return;
    const t = setTimeout(() => setOn(false), 2500);
    return () => clearTimeout(t);
  }, [on, focus, value, s.saveOk]);
  // a failed save stays on screen until a later one works; an emptied field that saved gets no sign
  const failed = on && s.saveOk === false;
  const show = failed || (on && s.saveOk === true && !!value?.trim());
  return (
    <div className="saves" onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}>
      {children}
      <span className={`save-hint${show ? ' on' : ''}${failed ? ' fail' : ''}`} role="status">{failed ? '⚠ לא נשמר' : show ? '✓ נשמר' : ''}</span>
    </div>
  );
}

/** The "saved automatically" line under a section, or a warning when the browser refuses to save. */
export function SaveStatus() {
  const s = useStore();
  if (s.saveOk === false) return <span className="saved fail">⚠ השינויים האחרונים לא נשמרו{SERVER ? ': אין חיבור לשרת' : ' בדפדפן'}</span>;
  return <span className="saved">✓ נשמר אוטומטית</span>;
}

/**
 * Asks before a change. Opens as a modal (Esc or a click outside closes it); the focus starts on "ביטול",
 * so pressing Enter by habit doesn't confirm.
 */
export function ConfirmDialog({ title, children, yes, danger, onYes, onClose }: {
  title: string; children: ReactNode; yes: string; danger?: boolean; onYes: () => void; onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); }, []);
  const close = () => ref.current?.close();
  return (
    <dialog ref={ref} className="confirm" aria-labelledby="confirm-title" onClose={onClose}
      onClick={(e) => { if (e.target === ref.current) close(); }}>
      <div>
        <h2 id="confirm-title">{title}</h2>
        {children}
        <div className="row">
          <button className={`btn ${danger ? 'danger solid' : 'primary'}`} onClick={() => { onYes(); close(); }}>{yes}</button>
          <button className="btn quiet" autoFocus onClick={close}>ביטול</button>
        </div>
      </div>
    </dialog>
  );
}

/** Three lines: the menu icon. */
export const Burger = () => (
  <svg className="burger" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
    <path d="M4 6h16M4 12h16M4 18h16" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
  </svg>
);

/** A panel that slides in from the side (a modal: Esc or a tap outside closes it). */
export function Drawer({ label, title, sub, onClose, children }: { label: string; title: string; sub: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    d?.querySelector<HTMLElement>('[aria-current="true"]')?.scrollIntoView({ block: 'center' });
  }, []);
  return (
    <dialog ref={ref} className="drawer" aria-label={label} onClose={onClose}
      onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}>
      <div className="drawer-in">
        <div className="drawer-head">
          <div className="stack" style={{ gap: '.1rem' }}><b>{title}</b><span className="small muted">{sub}</span></div>
          <button className="btn sm quiet" onClick={() => ref.current?.close()} aria-label="סגירה">✕</button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

/**
 * An explanation box. "הבנתי" folds it to one line for this teacher, on every file;
 * the line opens it again. Buttons that do something (actions) stay in view either way.
 */
export function HelpNote({ id, title, children, actions }: { id: string; title: ReactNode; children: ReactNode; actions?: ReactNode }) {
  const s = useStore();
  if (s.helpSeen(id)) {
    return (
      <div className="help-folded">
        <button className="help-line" aria-expanded={false} onClick={() => s.setHelpSeen(id, false)}>
          <span className="help-i" aria-hidden="true">i</span>{title}
        </button>
        {actions}
      </div>
    );
  }
  return (
    <div className="note info">
      <b>{title}</b>
      {children}
      <div className="row">
        {actions}
        <button className="btn sm link help-ok" aria-expanded={true} onClick={() => s.setHelpSeen(id, true)}>הבנתי, אפשר להסתיר</button>
      </div>
    </div>
  );
}
