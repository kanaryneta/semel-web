import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ROLE_ORDER } from '../config/demoSchool';
import { SERVER } from '../lib/remote';
import { validId } from '../lib/util';
import { useStore } from '../store';
import { passwordOk } from '../lib/password';
import { NewPassword, PasswordInput } from './NewPassword';

/**
 * "Remember me": the ID number, kept on this device for the next sign-in (never the password),
 * and the name, saved only after a sign-in that worked, to greet her next time.
 */
const REMEMBER = 'semel-remember';
function remembered(): { name: string; tz: string } | null {
  try {
    const x = JSON.parse(localStorage.getItem(REMEMBER) ?? 'null') as { name?: unknown; tz?: unknown } | null;
    return x && typeof x.tz === 'string' ? { name: typeof x.name === 'string' ? x.name : '', tz: x.tz } : null;
  } catch { return null; }
}
function remember(x: { name: string; tz: string } | null) {
  try { if (x) localStorage.setItem(REMEMBER, JSON.stringify(x)); else localStorage.removeItem(REMEMBER); } catch { /* blocked */ }
}

export function Login() {
  return SERVER ? <ServerLogin /> : <DemoLogin />;
}

/**
 * The real sign-in: ID number and password.
 * With a temporary password from the inclusion coordinator (a new teacher, or after "איפוס סיסמה"),
 * the next step asks for a password only she knows, and only then she is in.
 */
function ServerLogin() {
  const s = useStore();
  /** 'choose': signed in with a temporary password, choosing her own */
  const [step, setStep] = useState<'login' | 'choose'>('login');
  /** the name remembered on this device, for "שלום, …" */
  const [hello, setHello] = useState('');
  const [tz, setTz] = useState('');
  const [pw, setPw] = useState('');
  /** the temporary password, kept for the second step */
  const [temp, setTemp] = useState('');
  const [pw2, setPw2] = useState('');
  const [show, setShow] = useState(false);
  /** keep the ID number (and, once signed in, the name) on this device for next time */
  const [keep, setKeep] = useState(false);
  const [forgot, setForgot] = useState(false);
  /** "שכחתי את הסיסמה": the request to the inclusion coordinator was sent */
  const [asked, setAsked] = useState(false);
  const [askErr, setAskErr] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const newRef = useRef<HTMLInputElement>(null);
  useEffect(() => { if (step === 'choose') newRef.current?.focus(); }, [step]);
  // signed in here before with "remember": the ID number is filled in, only the password is left
  useEffect(() => {
    const r = remembered();
    if (!r) return;
    setHello(r.name); setTz(r.tz); setKeep(true);
    document.getElementById('login-pw')?.focus();
  }, []);
  /** "not me": forget this device's details */
  const notMe = () => { remember(null); setHello(''); setTz(''); setPw(''); setKeep(false); setErr(''); document.getElementById('login-id')?.focus(); };
  /** in now: remember her on this device, or forget, as chosen (the name comes from the server, after signing in) */
  const signedIn = () => remember(keep && s.ui.user ? { name: s.me.name, tz: tz9 } : null);

  const tz9 = tz.replace(/\D/g, '').padStart(9, '0');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (step === 'login') {
      if (!validId(tz.replace(/\D/g, ''))) { setErr('מספר תעודת הזהות לא תקין. בדקו שהקלדתם את כל 9 הספרות, כולל ספרת הביקורת.'); return; }
      if (!pw) { setErr('הקלידו את הסיסמה.'); return; }
      setBusy(true); setErr('');
      const r = await s.signIn(tz9, pw);
      setBusy(false);
      if (r === null) signedIn();
      if (r === 'mustChange') { setTemp(pw); setPw(''); setPw2(''); setShow(false); setStep('choose'); return; }
      if (r) { setErr(r); setPw(''); }
      return;
    }
    if (!passwordOk(pw)) { setErr('הסיסמה עוד לא עונה על כל הדרישות שמתחת לשדה.'); return; }
    if (pw !== pw2) { setErr('שתי הסיסמאות שהקלדתם לא זהות.'); return; }
    setBusy(true); setErr('');
    const bad = await s.setPassword(tz9, temp, pw);
    setBusy(false);
    if (bad) { setErr(bad); setPw(''); setPw2(''); }
    else signedIn();
  };
  const ask = async () => {
    if (busy) return;
    if (!validId(tz.replace(/\D/g, ''))) { setAskErr('הקלידו קודם את מספר תעודת הזהות שלך (9 ספרות) בשדה למעלה.'); document.getElementById('login-id')?.focus(); return; }
    setBusy(true); setAskErr('');
    const bad = await s.askReset(tz9);
    setBusy(false);
    if (bad) setAskErr(bad); else setAsked(true);
  };
  const back = () => { setStep('login'); setTemp(''); setPw(''); setPw2(''); setErr(''); };

  return (
    <main className="login wrap">
      <div className="login-card">
        <div className="login-head"><img className="login-logo" src="/logo.svg" alt="" width={90} height={90} /><div className="brand">מערכת סמ״ל</div><p className="muted">סיכום · מעקב · למידה</p></div>
        <form className="card stack" onSubmit={submit} aria-describedby={err ? 'login-err' : undefined}>
          {step === 'login' ? (
            <>
              {hello && (
                <p className="login-hello">שלום, <b>{hello}</b> <button className="btn link" type="button" onClick={notMe}>לא אני</button></p>
              )}
              <div className="field">
                <label htmlFor="login-id">מספר תעודת זהות</label>
                <input className="input big" id="login-id" name="username" inputMode="numeric" autoComplete="username" maxLength={9} placeholder="9 ספרות"
                  value={tz} onChange={(e) => { setTz(e.target.value); setHello(''); setErr(''); }} />
              </div>
              <div className="field">
                <label htmlFor="login-pw">סיסמה</label>
                <input className="input big" id="login-pw" name="password" type={show ? 'text' : 'password'} autoComplete="current-password"
                  value={pw} onChange={(e) => { setPw(e.target.value); setErr(''); }} />
              </div>
            </>
          ) : (
            <>
              <div className="stack" style={{ gap: '.25rem' }}>
                <b>בחירת סיסמה אישית</b>
                <p className="small muted">נכנסת עם סיסמה זמנית. לפני שממשיכים, בחרו סיסמה שרק את/ה יודע/ת. מעכשיו נכנסים איתה.</p>
              </div>
              <div className="field">
                <label htmlFor="login-new">סיסמה חדשה</label>
                <NewPassword id="login-new" name="new-password" big inputRef={newRef} show={show} value={pw} onChange={(v) => { setPw(v); setErr(''); }} />
              </div>
              <div className="field">
                <label htmlFor="login-new2">שוב את הסיסמה החדשה</label>
                <PasswordInput id="login-new2" big show={show} value={pw2} onChange={(v) => { setPw2(v); setErr(''); }} done={!!pw2 && pw2 === pw && passwordOk(pw)} />
              </div>
            </>
          )}
          <label className="row small"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> הצגת הסיסמה</label>
          {step === 'login' && (
            <label className="row small"><input type="checkbox" checked={keep} onChange={(e) => { setKeep(e.target.checked); if (!e.target.checked) remember(null); }} /> לזכור את תעודת הזהות במכשיר הזה</label>
          )}
          {err && <p className="err" id="login-err" role="alert">{err}</p>}
          <button className="btn primary" type="submit" disabled={busy}>
            {busy ? 'רגע…' : step === 'choose' ? 'שמירת הסיסמה וכניסה' : 'כניסה למערכת'}
          </button>
          {step === 'login'
            ? <button className="btn link" type="button" aria-expanded={forgot} onClick={() => setForgot(!forgot)}>כניסה ראשונה, או ששכחתי את הסיסמה</button>
            : <button className="btn link" type="button" onClick={back}>חזרה</button>}
          {step === 'login' && forgot && (
            <div className="stack forgot" style={{ gap: '.5rem' }}>
              <p className="small muted">
                רכזת ההכלה נותנת סיסמה זמנית. נכנסים איתה כאן, כרגיל, ואז בוחרים סיסמה אישית.
              </p>
              {asked ? (
                <p className="small ok-note" role="status">
                  הבקשה נשלחה. אם תעודת הזהות רשומה במערכת, רכזת ההכלה תקבל אותה ותיתן לך סיסמה זמנית.
                </p>
              ) : (
                <>
                  <div><button className="btn sm" type="button" onClick={ask} disabled={busy}>שליחת בקשה לרכזת ההכלה</button></div>
                  {askErr && <p className="err small" role="alert">{askErr}</p>}
                </>
              )}
            </div>
          )}
        </form>
        {step === 'login' && <DemoUsers onPick={(u) => { setHello(''); setTz(u.tz); setErr(''); document.getElementById('login-pw')?.focus(); }} />}
        <ul className="checks">
          <li>כניסה עם תעודת זהות וסיסמה אישית</li>
          <li>רק מי שברשימת הצוות של בית הספר יכול/ה להיכנס</li>
          <li>אחרי 5 ניסיונות שגויים הכניסה נחסמת לרבע שעה</li>
          <li>ניתוק אוטומטי אחרי 15 דקות בלי פעילות</li>
        </ul>
      </div>
    </main>
  );
}

/**
 * While the site is being built: the demo's made-up staff, to sign in as any of them.
 * Shown only on a demo server (the server says so); a row fills in the ID number.
 */
function DemoUsers({ onPick }: { onPick: (u: { name: string; tz: string }) => void }) {
  const [list, setList] = useState<{ name: string; title: string; tz: string }[] | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let live = true;
    void fetch('/api/demo/users', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((x) => { if (live) setList(x); }).catch(() => {});
    return () => { live = false; };
  }, []);
  if (!list?.length) return null;
  return (
    <div className="demo stack">
      <div><button className="btn" type="button" aria-expanded={open} aria-controls="demo-users" onClick={() => setOpen(!open)}>
        {open ? 'הסתרת המשתמשים לדוגמה' : 'הצג משתמשים לדוגמה'}
      </button></div>
      {open && (
        <div className="stack" id="demo-users">
          <p className="small muted">
            גרסת הדגמה: כל השמות והמספרים מומצאים. לחיצה על שם ממלאת את תעודת הזהות. הסיסמה היא זו שנבחרה למורה,
            או סיסמה זמנית מרכזת ההכלה (״שיבוץ מורים״ ← ״איפוס סיסמה״).
          </p>
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>שם</th><th>תפקיד</th><th>תעודת זהות</th></tr></thead>
              <tbody>
                {list.map((u) => (
                  <tr key={u.tz}>
                    <td><button className="btn link" type="button" onClick={() => onPick(u)}>{u.name}</button></td>
                    <td className="small">{u.title}</td>
                    <td className="num">{u.tz}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

/** The demo's sign-in, in this browser only: ID number, then a one-time SMS code. The demo code is 123456. */
function DemoLogin() {
  const s = useStore();
  const a = s.ui.auth;
  const [id, setId] = useState('');
  const [code, setCode] = useState('');
  const codeRef = useRef<HTMLInputElement>(null);

  useEffect(() => { if (a.step === 'code') codeRef.current?.focus(); }, [a.step]);

  const submitId = (e: FormEvent) => {
    e.preventDefault();
    const clean = id.replace(/\D/g, '');
    if (!validId(clean)) s.setUi({ auth: { ...a, err: 'מספר תעודת הזהות לא תקין. בדקו שהקלדתם את כל 9 הספרות, כולל ספרת הביקורת.' } });
    else if (!s.userByTz(clean.padStart(9, '0'))) s.setUi({ auth: { ...a, err: 'תעודת הזהות הזו לא רשומה במערכת. פנו למזכירות בית הספר.' } });
    else { setCode(''); s.setUi({ auth: { step: 'code', id: clean.padStart(9, '0'), err: '' } }); }
  };
  const submitCode = (e: FormEvent) => {
    e.preventDefault();
    const user = s.userByTz(a.id);
    if (code.trim() !== '123456' || !user) {
      s.setUi({ auth: { ...a, err: 'הקוד לא נכון. בדקו את ההודעה האחרונה שקיבלתם, או בקשו קוד חדש.' } });
      return;
    }
    setId(''); setCode('');
    s.login(user.tz);
  };
  const phone = s.userByTz(a.id)?.phone ?? '';
  // one person per role, and anyone the inclusion coordinator added (the rest sign in with their ID)
  const demo = s.data.users.filter((u) => u.demo || u.addedBy)
    .sort((x, y) => ROLE_ORDER.indexOf(x.role) - ROLE_ORDER.indexOf(y.role) || (x.addedOn ?? '').localeCompare(y.addedOn ?? ''));

  return (
    <main className="login wrap">
      <div className="login-card">
        <div className="login-head"><img className="login-logo" src="/logo.svg" alt="" width={90} height={90} /><div className="brand">מערכת סמ״ל</div><p className="muted">סיכום · מעקב · למידה</p></div>
        <div className="card stack">
          {a.step === 'id' ? (
            <form className="stack" onSubmit={submitId}>
              <div className="field">
                <label htmlFor="login-id">מספר תעודת זהות</label>
                <input className="input big" id="login-id" inputMode="numeric" autoComplete="off" maxLength={9} placeholder="9 ספרות"
                  value={id} onChange={(e) => setId(e.target.value)} aria-describedby={a.err ? 'login-err' : undefined} />
              </div>
              {a.err && <p className="err" id="login-err">{a.err}</p>}
              <button className="btn primary" type="submit">שלחו לי קוד ב-SMS</button>
            </form>
          ) : (
            <form className="stack" onSubmit={submitCode}>
              <p>שלחנו קוד בן 6 ספרות בהודעת SMS לטלפון שמסתיים ב-<b className="num">{phone}</b>.</p>
              <div className="field">
                <label htmlFor="login-code">הקוד שקיבלת</label>
                <input ref={codeRef} className="input big" id="login-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6}
                  placeholder="– – – – – –" value={code} onChange={(e) => setCode(e.target.value)} />
              </div>
              <p className="small mashov-hint">בגרסת ההדגמה הקוד הוא 123456</p>
              {a.err && <p className="err">{a.err}</p>}
              <button className="btn primary" type="submit">כניסה למערכת</button>
              <div className="row">
                <button className="btn link" type="button" onClick={() => s.toast('בגרסה האמיתית נשלח עכשיו קוד חדש ב-SMS. בגרסת ההדגמה הקוד הוא 123456.')}>לא קיבלתי קוד, שלחו שוב</button>
                <button className="btn link" type="button" onClick={() => s.setUi({ auth: { step: 'id', id: '', err: '' } })}>חזרה</button>
              </div>
            </form>
          )}
        </div>
        {a.step === 'id' && (
          <div className="demo">
            <div><b>כניסה מהירה להדגמה</b><p className="small muted">בוחרים מורה מומצא/ת. מספר הת״ז ימולא, ואז מקלידים את הקוד.</p></div>
            <div className="demo-roles">
              {demo.map((u) => (
                <button key={u.tz} className="btn quiet" id={`demo-${u.tz}`} onClick={() => { setCode(''); s.setUi({ auth: { step: 'code', id: u.tz, err: '' } }); }}>
                  {u.name}<small>{s.titleOf(u)}{u.addedBy && ' · נוסף/ה עכשיו'}</small>
                </button>
              ))}
            </div>
          </div>
        )}
        <ul className="checks">
          <li>כניסה בשני שלבים: תעודת זהות וקוד חד-פעמי לטלפון</li>
          <li>רק מורים שהמזכירות רשמה יכולים להיכנס</li>
          <li>ניתוק אוטומטי אחרי 15 דקות בלי פעילות</li>
          <li>גרסת הדגמה: כל השמות, המספרים והנתונים מומצאים</li>
        </ul>
      </div>
    </main>
  );
}
