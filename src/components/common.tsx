import type { ReactNode } from 'react';
import type { Status, Student } from '../types';
import { PERIOD, STATUS_LABEL } from '../config/tik';
import { daysLeft } from '../lib/logic';
import { fmtDate, pctOf } from '../lib/util';
import { useStore } from '../store';

export const Bar = ({ pct }: { pct: number }) => (
  <div className="bar" aria-hidden="true"><i style={{ width: `${pct}%` }} /></div>
);

export const StatusChip = ({ status }: { status: Status }) => <span className={`chip ${status}`}>{STATUS_LABEL[status]}</span>;

export function DeadlineCard() {
  const d = daysLeft();
  return (
    <div className="card deadline">
      <span className="muted small"><b>מועד המילוי הבא</b> · {PERIOD.cur}</span>
      <div className="row">
        <span className="big num">{Math.max(d, 0)}</span>
        <span>{d > 0 ? <>ימים נשארו<br />עד {fmtDate(PERIOD.deadline)}</> : 'המועד עבר'}</span>
      </div>
    </div>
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
          {s.units().length > 1 && <><button onClick={() => s.go('home', { q: '' })}>{s.homeLabel()}</button>{sep}</>}
          <button onClick={() => s.openUnit(u.key)}>{u.label}</button>{sep}
        </>
      )}
      {mid && <>{mid}{sep}</>}
      <span>{last}</span>
    </nav>
  );
}

export function StudentRow({ st, showCls }: { st: Student; showCls: boolean }) {
  const s = useStore();
  const p = s.progress(st.i);
  return (
    <div className="srow">
      <div>
        <div className="name">{st.first} {st.last}</div>
        <div className="small muted num">{showCls && `כיתה ${st.cls} · `}ת״ז {st.id}</div>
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
