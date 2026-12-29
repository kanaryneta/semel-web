import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Status, Student } from '../types';
import { PERIOD, SECTIONS, STATUS_LABEL } from '../config/tik';
import { daysLeft, fileTone, leftText } from '../lib/logic';
import { SERVER } from '../lib/remote';
import { fmtDate, pctOf } from '../lib/util';
import { ALL_CLASSES } from '../config/demoSchool';
import { sheetSwipe } from '../lib/sheetSwipe';
import { staffRows } from '../lib/staff';
import { useStore } from '../store';

export const Bar = ({ pct }: { pct: number }) => (
  <div className="bar" aria-hidden="true"><i style={{ width: `${pct}%` }} /></div>
);

/** A share filled, as a ring with the percentage in it, or a student's initials. */
export const Ring = ({ pct, tone, children }: { pct: number; tone?: 'ok' | 'warn' | 'bad'; children?: ReactNode }) => (
  <span className={`ring${children ? ' face' : ''}${tone ? ` ${tone}` : ''}`}>
    <svg viewBox="0 0 40 40" aria-hidden="true">
      <circle cx="20" cy="20" r="18" />
      {pct > 0 && <circle className="on" cx="20" cy="20" r="18" pathLength="100" strokeDasharray={`${pct} 100`} />}
    </svg>
    {children ? <b aria-hidden="true">{children}</b> : <b className="num">{pct}%</b>}
  </span>
);

/** The small copyright line at the bottom of every page, once signed in. */
export const Copyright = () => <p className="copy">© {new Date().getFullYear()} נטע כנרי</p>;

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

/** The same date as a cube on the home page. */
export function DeadlineCube() {
  const s = useStore();
  const d = daysLeft();
  const [edit, setEdit] = useState(false);
  return (
    <div className="card cube due">
      <span className="cube-lbl">מועד המילוי</span>
      <b className="cube-big num">{fmtDate(PERIOD.deadline).slice(0, 5)}</b>
      <span className="small">{leftText(d)}</span>
      {s.setsDeadline && <button className="btn link" onClick={() => setEdit(true)}>שינוי המועד</button>}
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
    <div className="field search" style={{ flex: '0 1 20rem' }}>
      <Icon name="search" />
      <input className="input" id="q" placeholder={placeholder} aria-label={placeholder} value={s.ui.q}
        onChange={(e) => s.setUi({ q: e.target.value.trimStart() })} />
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

/**
 * A student in a list: the ring shows how much is filled, and its colour whether something has to be done.
 * The name is the row's one button, stretched over the whole row; it opens on the page named as next.
 */
export function StudentRow({ st, showCls }: { st: Student; showCls: boolean }) {
  const s = useStore();
  const p = s.progress(st.i);
  const next = s.nextSec(st.i);
  const done = p.status === 'done';
  const pct = pctOf(p.done, p.total);
  const left = daysLeft();
  const tone = fileTone(pct, done, left);
  const act = done ? 'צפייה בתיק' : p.status === 'empty' ? 'התחלת מילוי' : 'המשך מילוי';
  return (
    <div className="srow">
      <Ring pct={pct} tone={tone}>{st.first[0]}{st.last[0]}</Ring>
      <div className="srow-txt">
        <div>
          <div className="name"><button className="stretch" onClick={() => s.openStudent(st.i)}>{st.first} {st.last}<span className="sr-only">, {act}</span></button></div>
          <div className="small muted">
            {showCls && `כיתה ${st.cls} · `}
            {done ? <b className="tone ok">✓ הושלם</b> : <><span className="num">{p.done}</span> מתוך <span className="num">{p.total}</span> פרקים</>}
            {(tone === 'warn' || tone === 'bad') && <> · <b className={`tone ${tone}`}>{leftText(left)}</b></>}
          </div>
        </div>
        {next && <div className="small muted srow-next">הפרק הבא: <b>{SECTIONS[next].title}</b></div>}
      </div>
      <span className="chev" aria-hidden="true" />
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

/** The outline icons of the navigation and the buttons. */
const ICONS = {
  home: 'M3 11.5 12 4l9 7.5M5.5 10v9.5h13V10M10 19.5v-5h4v5',
  classview: 'M4 5.5A1.5 1.5 0 0 1 5.500 4h3.500a1.500 1.500 0 0 1 1.500 1.500V9A1.500 1.500 0 0 1 9 10.500H5.500A1.500 1.500 0 0 1 4 9zM13.500 5.500A1.500 1.500 0 0 1 15 4h3.500A1.500 1.500 0 0 1 20 5.500V9a1.500 1.500 0 0 1-1.500 1.500H15A1.500 1.500 0 0 1 13.500 9zM4 15a1.500 1.500 0 0 1 1.500-1.500H9a1.500 1.500 0 0 1 1.500 1.500v3.500A1.500 1.500 0 0 1 9 20H5.500A1.500 1.500 0 0 1 4 18.500zM13.500 15a1.500 1.500 0 0 1 1.500-1.500h3.500A1.500 1.500 0 0 1 20 15v3.500a1.500 1.500 0 0 1-1.500 1.500H15a1.500 1.500 0 0 1-1.500-1.500z',
  semel: 'M3.500 18V6.500A1.500 1.500 0 0 1 5 5h4.500l2 2.500H19A1.500 1.500 0 0 1 20.500 9v9a1.500 1.500 0 0 1-1.500 1.500H5A1.500 1.500 0 0 1 3.500 18zM9 13.500l2.200 2.200 4-4.200',
  archive: 'M5 4.500h14A1.500 1.500 0 0 1 20.500 6v1.500A1.500 1.500 0 0 1 19 9H5a1.500 1.500 0 0 1-1.500-1.500V6A1.500 1.500 0 0 1 5 4.500zM5 9v9a1.500 1.500 0 0 0 1.500 1.500h11A1.500 1.500 0 0 0 19 18V9M10 13h4',
  dashboard: 'M5 20v-7M12 20V5M19 20V10',
  staff: 'M9 11.500a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM2.500 19.500c0-3 2.900-5 6.500-5s6.500 2 6.500 5M16 5a3.300 3.300 0 0 1 0 6.200M18 14.800c2.100.700 3.500 2.300 3.500 4.700',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  search: 'M11 17.500a6.500 6.500 0 1 0 0-13 6.500 6.500 0 0 0 0 13zM16 16l4 4',
  talk: 'M4 5.500h16v11H11L7 20v-3.500H4z',
  note: 'M6.5 4h11A1.5 1.5 0 0 1 19 5.5v13a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 18.5v-13A1.5 1.5 0 0 1 6.500 4zM9 8.5h6M9 12h6M9 15.5h3.5',
  upload: 'M12 15.500V4.500M7.500 9 12 4.500 16.500 9M4.500 15.500v2.500a1.500 1.500 0 0 0 1.500 1.500h12a1.500 1.500 0 0 0 1.500-1.500v-2.500',
  test: 'M4.500 6.500 6 8l2.500-3M4.500 13.500 6 15l2.500-3M12 6.500h8M12 13.500h8M5 19.500h15',
  right: 'M5 12h14M13 6l6 6-6 6',
  left: 'M19 12H5M11 6l-6 6 6 6',
  person: 'M12 11.5a3.8 3.8 0 1 0 0-7.6 3.8 3.8 0 0 0 0 7.6zM4.8 20c0-3.3 3.200-5.400 7.200-5.400s7.200 2.100 7.200 5.400',
  sort: 'M8 5v14M4.500 15.500 8 19l3.500-3.500M16 19V5M12.500 8.500 16 5l3.500 3.500',
  rows: 'M9 6.500h11M9 12h11M9 17.500h11M4.500 6.500h.01M4.500 12h.01M4.500 17.500h.01',
  swap: 'M19.500 11A7.600 7.600 0 0 0 6 7.200L4 9.200M4 4.700v4.500h4.500M4.500 13A7.600 7.600 0 0 0 18 16.800l2-2M20 19.300v-4.500h-4.500',
  share: 'M12 14.500V3.800M8.300 7.300 12 3.700l3.700 3.600M8 10.500H6.200A1.200 1.200 0 0 0 5 11.700v7.100A1.200 1.200 0 0 0 6.200 20h11.600a1.200 1.200 0 0 0 1.200-1.200v-7.100a1.200 1.200 0 0 0-1.200-1.200H16',
  plus: 'M12 5v14M5 12h14',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  trash: 'M5 7h14M10 7V4.500h4V7M7 7l.8 12.500h8.400L17 7M10.500 10.500v5.500M13.500 10.500v5.500',
  alert: 'M12 6v7.500M12 17.500h.01',
  download: 'M12 4v11M7.5 11l4.5 4.5L16.500 11M5 19.500h14',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7.500V12l3 2',
  bell: 'M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 2h-15zM10 20.500a2.200 2.200 0 0 0 4 0',
  close: 'M7 7l10 10M17 7L7 17',
  pencil: 'M4.500 19.500l1-4L16 5a1.800 1.800 0 0 1 2.600 0l.4.4a1.800 1.800 0 0 1 0 2.600L8.500 18.500zM14 7l3 3',
  eye: 'M2.5 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  eyeOff: 'M4 4l16 16M10 5.700a8.800 8.800 0 0 1 2-.2c6 0 9.500 6.500 9.500 6.500a16 16 0 0 1-3 3.700M6.300 7.200A15.500 15.500 0 0 0 2.500 12S6 18.500 12 18.500a9 9 0 0 0 4-1M10 9.800a3 3 0 0 0 4.200 4.200',
  lock: 'M7.5 10.5V8a4.5 4.5 0 0 1 9 0v2.5M5.5 10.5h13V20h-13zM12 14v2.5',
  signOut: 'M14 4H6a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h8M10 12h11M17.5 8.5 21 12l-3.5 3.5',
} as const;
export type IconName = keyof typeof ICONS;
export const Icon = ({ name, size = 21 }: { name: IconName; size?: number }) => (
  <svg className="nav-ico" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={name === 'more' ? 3.5 : 1.9} strokeLinecap="round" strokeLinejoin="round">
    <path d={ICONS[name]} />
  </svg>
);

/** Two letters for a round picture: first name and last name. */
export function initials(name: string) {
  const w = name.trim().split(/\s+/);
  return (w[0]?.[0] ?? '') + (w.length > 1 ? w[w.length - 1][0] : '');
}

/** Three lines: the menu icon. */
export const Burger = () => (
  <svg className="burger" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
    <path d="M4 6h16M4 12h16M4 18h16" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
  </svg>
);

/** A panel that slides in from the side, or with `up` from the bottom on a phone (a modal: Esc or a tap outside closes it, and there a swipe down too). */
export function Drawer({ label, title, sub, up, onClose, children }: { label: string; title: string; sub: string; up?: boolean; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    d?.querySelector<HTMLElement>('[aria-current="true"]')?.scrollIntoView({ block: 'center' });
    return d && up ? sheetSwipe(d, () => d.close()) : undefined;
  }, [up]);
  return (
    <dialog ref={ref} className={`drawer${up ? ' up' : ''}`} aria-label={label} onClose={onClose}
      onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}>
      <div className="drawer-in">
        {up && <span className="grabber" aria-hidden="true" />}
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
