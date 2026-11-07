import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ROLE_ORDER } from '../config/demoSchool';
import { validId } from '../lib/util';
import { useStore } from '../store';

/** Two-step sign-in: ID number, then a one-time SMS code. The demo code is 123456. */
export function Login() {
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
        <div><div className="brand">מערכת סמ״ל</div><p className="muted">תיק סמ״ל: סיכום, מעקב, למידה · חטיבת הביניים</p></div>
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
