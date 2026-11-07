/**
 * What a new password must have. The same rules for the screens (the checklist under the field)
 * and for the server (server/secrets.ts), so the two never disagree.
 */
export const MIN_LENGTH = 8;

export interface Rule {
  key: 'upper' | 'digit' | 'length';
  ok: boolean;
  /** what the line under the field says now */
  text: string;
}

/** The rules, each with whether this password meets it. The length line counts down: "נשארו לפחות עוד 5 תווים". */
export function passwordRules(pw: string): Rule[] {
  const left = MIN_LENGTH - [...pw].length;
  return [
    { key: 'upper', ok: /[A-Z]/.test(pw), text: 'לפחות אות גדולה אחת באנגלית (A–Z)' },
    { key: 'digit', ok: /\d/.test(pw), text: 'לפחות מספר אחד' },
    {
      key: 'length',
      ok: left <= 0,
      text: left <= 0 ? `לפחות ${MIN_LENGTH} תווים` : left === 1 ? 'נשאר לפחות עוד תו אחד' : `נשארו לפחות עוד ${left} תווים`,
    },
  ];
}

/** Every rule is met. */
export const passwordOk = (pw: string) => passwordRules(pw).every((r) => r.ok);
