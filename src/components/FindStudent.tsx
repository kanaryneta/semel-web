import { useEffect, useRef, useState } from 'react';
import { STUDENTS } from '../config/demoSchool';
import { byName, nameHas } from '../lib/util';
import { useStore } from '../store';
import { Avatar, Icon } from './common';

/** at most this many rows: a longer list means typing one more letter */
const MAX = 12;

/** The magnifier in the top bar: a student by name or ID number from any screen, and straight to the file. */
export function FindStudent() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="tool-btn" aria-label="חיפוש תלמיד/ה" title="חיפוש תלמיד/ה" aria-haspopup="dialog" onClick={() => setOpen(true)}><Icon name="search" size={22} /></button>
      {open && <Finder onClose={() => setOpen(false)} />}
    </>
  );
}

function Finder({ onClose }: { onClose: () => void }) {
  const s = useStore();
  const ref = useRef<HTMLDialogElement>(null);
  const [q, setQ] = useState('');
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); }, []);
  const close = () => ref.current?.close();
  const t = q.trim();
  const digits = /^\d+$/.test(t);
  // only the students this person sees anyway; those without a file are shown, so it is clear they were found
  const hits = t ? s.findable().map((i) => STUDENTS[i])
    .filter((st) => (digits ? st.id.startsWith(t) : nameHas(st, t)))
    .sort((a, b) => Number(s.inSemel(b.i)) - Number(s.inSemel(a.i)) || byName(a, b)) : [];
  return (
    <dialog ref={ref} className="finder" aria-label="חיפוש תלמיד/ה" onClose={onClose} onClick={(e) => { if (e.target === ref.current) close(); }}>
      <div>
        <div className="finder-top">
          <div className="field search"><Icon name="search" />
            <input className="input" type="text" autoFocus autoComplete="off" enterKeyHint="search" placeholder="שם או תעודת זהות" aria-label="שם או תעודת זהות" value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && hits[0] && s.inSemel(hits[0].i)) { close(); s.openFile(hits[0].i); } }} /></div>
          <button className="btn quiet" onClick={close}>סגירה</button>
        </div>
        <div className="pick-list" aria-live="polite">
          {hits.slice(0, MAX).map((st) => {
            const has = s.inSemel(st.i);
            const who = <><Avatar st={st} /><span className="pick-name">{st.first} {st.last}<span className="small muted finder-sub">{st.cls} · ת״ז <span className="num">{st.id}</span></span></span></>;
            return has
              ? <button key={st.i} className="pick-row" onClick={() => { close(); s.openFile(st.i); }}>{who}<span className="chev" aria-hidden="true">←</span></button>
              : <div key={st.i} className="pick-row none">{who}<span className="small muted">אין תיק סמ״ל</span></div>;
          })}
          {hits.length > MAX && <p className="small muted">יש עוד {hits.length - MAX} תוצאות. כתבו עוד אות או שם משפחה.</p>}
          {t && !hits.length && <p className="muted">לא נמצאו תלמידים {digits ? 'במספר הזה' : 'בשם הזה'}.</p>}
          {!t && <p className="small muted">מחפשים בכל הכיתות שלך, מכל עמוד.</p>}
        </div>
      </div>
    </dialog>
  );
}
