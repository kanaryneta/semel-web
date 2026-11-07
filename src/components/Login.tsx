import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ROLE_ORDER } from '../config/demoSchool';
import { SERVER } from '../lib/remote';
import { validId } from '../lib/util';
import { useStore } from '../store';

export function Login() {
  return SERVER ? <ServerLogin /> : <DemoLogin />;
}

/**
 * The real sign-in: ID number and a password the teacher chose.
 * The first time (or after a forgotten password) she types the one-time code from the inclusion coordinator, and chooses a password.
 */
function ServerLogin() {
  const s = useStore();
  const [mode, setMode] = useState<'password' | 'code'>('password');
  const [tz, setTz] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [code, setCode] = useState('');
  const [show, setShow] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const clean = tz.replace(/\D/g, '');
    if (!validId(clean)) { setErr('מספר תעודת הזהות לא תקין. בדקו שהקלדתם את כל 9 הספרות, כולל ספרת הביקורת.'); return; }
    if (!pw) { setErr(mode === 'code' ? 'בחרו סיסמה.' : 'הקלידו את הסיסמה.'); return; }
    if (mode === 'code') {
      // 8 digits from the coordinator (the setup code of a new server is longer)
      if (code.replace(/\D/g, '').length < 8) { setErr('הקוד מרכזת ההכלה הוא 8 ספרות.'); return; }
      if (pw.length < 8) { setErr('הסיסמה צריכה להיות באורך 8 תווים לפחות.'); return; }
      if (pw !== pw2) { setErr('שתי הסיסמאות שהקלדתם לא זהות.'); return; }
    }
    setBusy(true);
    setErr('');
    const tz9 = clean.padStart(9, '0');
    const bad = mode === 'code' ? await s.firstSignIn(tz9, code, pw) : await s.signIn(tz9, pw);
    setBusy(false);
    if (bad) { setErr(bad); setPw(''); setPw2(''); }
  };
  const switchTo = (m: typeof mode) => { setMode(m); setErr(''); setPw(''); setPw2(''); setCode(''); };

  return (
    <main className="login wrap">
      <div className="login-card">
        <div><div className="brand">מערכת סמ״ל</div><p className="muted">סיכום · מעקב · למידה</p></div>
        <form className="card stack" onSubmit={submit} aria-describedby={err ? 'login-err' : undefined}>
          {mode === 'code' && (
            <div className="stack" style={{ gap: '.25rem' }}>
              <b>כניסה ראשונה, או סיסמה חדשה</b>
              <p className="small muted">את הקוד מקבלים מרכזת ההכלה. הוא בתוקף 7 ימים, ואפשר להשתמש בו פעם אחת.</p>
            </div>
          )}
          <div className="field">
            <label htmlFor="login-id">מספר תעודת זהות</label>
            <input className="input big" id="login-id" name="username" inputMode="numeric" autoComplete="username" maxLength={9} placeholder="9 ספרות"
              value={tz} onChange={(e) => { setTz(e.target.value); setErr(''); }} />
          </div>
          {mode === 'code' && (
            <div className="field">
              <label htmlFor="login-code">הקוד מרכזת ההכלה</label>
              <input className="input big" id="login-code" inputMode="numeric" autoComplete="one-time-code" maxLength={24} placeholder="8 ספרות"
                value={code} onChange={(e) => { setCode(e.target.value); setErr(''); }} />
            </div>
          )}
          <div className="field">
            <label htmlFor="login-pw">{mode === 'code' ? 'סיסמה חדשה' : 'סיסמה'}</label>
            <input className="input big" id="login-pw" name="password" type={show ? 'text' : 'password'} autoComplete={mode === 'code' ? 'new-password' : 'current-password'}
              value={pw} onChange={(e) => { setPw(e.target.value); setErr(''); }} aria-describedby={mode === 'code' ? 'pw-rule' : undefined} />
            {mode === 'code' && <span className="small muted" id="pw-rule">8 תווים לפחות. לא מספר תעודת הזהות.</span>}
          </div>
          {mode === 'code' && (
            <div className="field">
              <label htmlFor="login-pw2">שוב את הסיסמה החדשה</label>
              <input className="input big" id="login-pw2" type={show ? 'text' : 'password'} autoComplete="new-password"
                value={pw2} onChange={(e) => { setPw2(e.target.value); setErr(''); }} />
            </div>
          )}
          <label className="row small"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> הצגת הסיסמה</label>
          {err && <p className="err" id="login-err" role="alert">{err}</p>}
          <button className="btn primary" type="submit" disabled={busy}>
            {busy ? 'רגע…' : mode === 'code' ? 'שמירת הסיסמה וכניסה' : 'כניסה למערכת'}
          </button>
          {mode === 'password'
            ? <button className="btn link" type="button" onClick={() => switchTo('code')}>כניסה ראשונה, או ששכחתי את הסיסמה</button>
            : <button className="btn link" type="button" onClick={() => switchTo('password')}>חזרה לכניסה עם סיסמה</button>}
        </form>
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
        <div><div className="brand">מערכת סמ״ל</div><p className="muted">סיכום · מעקב · למידה</p></div>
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
