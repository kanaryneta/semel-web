import { useState, type Ref } from 'react';
import { passwordOk, passwordRules } from '../lib/password';
import { Icon } from './common';

const Check = ({ size }: { size: number }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" focusable="false">
    <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** A password field, with an eye inside it that shows what was typed, and a green check once `done`. */
export function PasswordInput({ id, value, onChange, done, big, inputRef, describedBy, autoFocus, name, current }: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  done?: boolean;
  big?: boolean;
  inputRef?: Ref<HTMLInputElement>;
  describedBy?: string;
  autoFocus?: boolean;
  name?: string;
  /** the password she has now, not a new one (for the browser's password manager) */
  current?: boolean;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className={`pw-wrap${done ? ' ok' : ''}`}>
      <input ref={inputRef} className={`input${big ? ' big' : ''}`} id={id} name={name} type={show ? 'text' : 'password'} autoComplete={current ? 'current-password' : 'new-password'}
        autoFocus={autoFocus} value={value} onChange={(e) => onChange(e.target.value)} aria-describedby={describedBy} />
      {done && <span className="pw-done" aria-hidden="true"><Check size={18} /></span>}
      {/* pressing the eye leaves the cursor (and the phone's keyboard) in the field */}
      <button className="pw-eye" type="button" aria-label="הצגת הסיסמה" aria-pressed={show} aria-controls={id} title={show ? 'הסתרת הסיסמה' : 'הצגת הסיסמה'}
        onMouseDown={(e) => e.preventDefault()} onClick={() => setShow(!show)}>
        <Icon name={show ? 'eyeOff' : 'eye'} />
      </button>
    </div>
  );
}

/**
 * Choosing a new password: the field, and under it the rules in small print.
 * Each rule gets a small check as soon as it is met, the length counts down ("נשארו לפחות עוד 6 תווים"),
 * and once all are met the field shows a green check at its side.
 */
export function NewPassword({ id, value, onChange, big, inputRef, autoFocus, name }: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  big?: boolean;
  inputRef?: Ref<HTMLInputElement>;
  autoFocus?: boolean;
  name?: string;
}) {
  const rules = passwordRules(value);
  return (
    <>
      <PasswordInput id={id} name={name} value={value} onChange={onChange} big={big} inputRef={inputRef} autoFocus={autoFocus}
        done={passwordOk(value)} describedBy={`${id}-rules`} />
      <ul className="pw-rules" id={`${id}-rules`}>
        {rules.map((r) => (
          <li key={r.key} className={r.ok ? 'ok' : undefined}>
            <span className="pw-mark" aria-hidden="true">{r.ok && <Check size={12} />}</span>
            {r.text}<span className="sr-only">{r.ok ? ' (יש)' : ' (עוד לא)'}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
