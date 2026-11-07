import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useStore } from '../store';

/** Changing one's own password (on the server): the current one, and the new one twice. */
export function PasswordDialog({ onClose }: { onClose: () => void }) {
  const s = useStore();
  const ref = useRef<HTMLDialogElement>(null);
  const [cur, setCur] = useState('');
  const [next, setNext] = useState('');
  const [next2, setNext2] = useState('');
  const [show, setShow] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); }, []);
  const close = () => ref.current?.close();
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!cur) { setErr('הקלידו את הסיסמה הנוכחית.'); return; }
    if (next.length < 8) { setErr('הסיסמה החדשה צריכה להיות באורך 8 תווים לפחות.'); return; }
    if (next !== next2) { setErr('שתי הסיסמאות החדשות לא זהות.'); return; }
    setBusy(true); setErr('');
    const bad = await s.changePassword(cur, next);
    setBusy(false);
    if (bad) { setErr(bad); return; }
    close();
    s.toast('הסיסמה הוחלפה. מעכשיו נכנסים עם הסיסמה החדשה.');
  };
  const type = show ? 'text' : 'password';
  return (
    <dialog ref={ref} className="confirm" aria-labelledby="pw-title" onClose={onClose} onClick={(e) => { if (e.target === ref.current) close(); }}>
      <div><form className="stack" onSubmit={submit}>
        <h2 id="pw-title">שינוי סיסמה</h2>
        <div className="field">
          <label htmlFor="pw-cur">הסיסמה הנוכחית</label>
          <input className="input" id="pw-cur" type={type} autoComplete="current-password" autoFocus value={cur} onChange={(e) => { setCur(e.target.value); setErr(''); }} />
        </div>
        <div className="field">
          <label htmlFor="pw-new">סיסמה חדשה</label>
          <input className="input" id="pw-new" type={type} autoComplete="new-password" value={next} onChange={(e) => { setNext(e.target.value); setErr(''); }} aria-describedby="pw-new-rule" />
          <span className="small muted" id="pw-new-rule">8 תווים לפחות. לא מספר תעודת הזהות.</span>
        </div>
        <div className="field">
          <label htmlFor="pw-new2">שוב את הסיסמה החדשה</label>
          <input className="input" id="pw-new2" type={type} autoComplete="new-password" value={next2} onChange={(e) => { setNext2(e.target.value); setErr(''); }} />
        </div>
        <label className="row small"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> הצגת הסיסמאות</label>
        {err && <p className="err" role="alert">{err}</p>}
        <div className="row">
          <button className="btn primary" type="submit" disabled={busy}>{busy ? 'רגע…' : 'שמירת הסיסמה החדשה'}</button>
          <button className="btn quiet" type="button" onClick={close}>ביטול</button>
        </div>
      </form></div>
    </dialog>
  );
}
