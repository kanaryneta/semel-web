import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useStore } from '../store';
import { passwordOk } from '../lib/password';
import { NewPassword, PasswordInput } from './NewPassword';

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
    if (!passwordOk(next)) { setErr('הסיסמה החדשה עוד לא עונה על כל הדרישות שמתחת לשדה.'); return; }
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
          <NewPassword id="pw-new" show={show} value={next} onChange={(v) => { setNext(v); setErr(''); }} />
        </div>
        <div className="field">
          <label htmlFor="pw-new2">שוב את הסיסמה החדשה</label>
          <PasswordInput id="pw-new2" show={show} value={next2} onChange={(v) => { setNext2(v); setErr(''); }} done={!!next2 && next2 === next && passwordOk(next)} />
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
