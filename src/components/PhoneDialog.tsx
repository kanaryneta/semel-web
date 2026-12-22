import { useEffect, useRef, useState, type FormEvent } from 'react';
import { showPhone } from '../lib/phone';
import { useStore } from '../store';

/** A teacher's mobile number: changing it, or adding one that is missing or was kept only as its last 4 digits. */
export function PhoneDialog({ tz, onClose }: { tz: string; onClose: () => void }) {
  const s = useStore();
  const ref = useRef<HTMLDialogElement>(null);
  const u = s.userByTz(tz);
  const full = showPhone(u?.phone);
  const [phone, setPhone] = useState(full ?? '');
  const [err, setErr] = useState('');
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); }, []);
  const close = () => ref.current?.close();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const bad = s.setPhone(tz, phone);
    if (bad) setErr(bad); else close();
  };
  return (
    <dialog ref={ref} className="confirm" aria-labelledby="phone-title" onClose={onClose} onClick={(e) => { if (e.target === ref.current) close(); }}>
      <div><form className="stack" onSubmit={submit}>
        <h2 id="phone-title">הטלפון של {u?.name}</h2>
        <div className="field">
          <label htmlFor="ph-num">טלפון נייד</label>
          <input className="input" id="ph-num" type="tel" dir="ltr" autoComplete="off" autoFocus placeholder="05X-XXXXXXX" value={phone}
            aria-describedby={err ? 'ph-err' : undefined} onChange={(e) => { setPhone(e.target.value); setErr(''); }} />
          {!full && u?.phone && <span className="small muted">במערכת שמורות רק הספרות האחרונות: <bdi className="num">{u.phone}</bdi></span>}
          <span className="small muted">לשיחה ולוואטסאפ. רואות אותו רק רכזת ההכלה ורכזת השכבה שלו/ה</span>
        </div>
        {err && <p className="err" id="ph-err" role="alert">{err}</p>}
        <div className="row">
          <button className="btn primary" type="submit">שמירה</button>
          <button className="btn quiet" type="button" onClick={close}>ביטול</button>
        </div>
      </form></div>
    </dialog>
  );
}
