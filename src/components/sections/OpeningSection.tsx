import { DOMAINS, DOMAIN_ORDER } from '../../config/tik';
import { useStore } from '../../store';
import { HelpNote } from '../common';
import { SecHead } from './SecHead';

/** Page 9: "yes" closes a domain for every teacher and records it as a strength. */
export function OpeningSection({ sid }: { sid: number }) {
  const s = useStore();
  const r = s.rec(sid);
  const allYes = DOMAIN_ORDER.every((d) => r.opening[d] === true);
  return (
    <>
      <SecHead sec="opening"><div className="meta">מילוי באחריות המחנך/ת</div></SecHead>
      <HelpNote id="opening" title="הדף הזה חוסך הכי הרבה עבודה">
        <p>על כל תחום עונים כן או לא. ״כן״ פירושו שהתחום תקין: הפרק שלו לא יידרש מאף מורה, והוא יירשם אוטומטית כחוזק בעמוד 20. ״לא״ פותח את הפרק למילוי.</p>
      </HelpNote>
      <label className="checkall" htmlFor="open-all">
        <input type="checkbox" id="open-all" checked={allYes} onChange={(e) => s.setAllOpening(sid, e.target.checked)} />
        <span><b>סמן הכל ״כן״</b><span className="small muted">כל התחומים יסומנו כתקינים. אחר כך אפשר לשנות כל סעיף בנפרד ל״לא״.</span></span>
      </label>
      <div>
        {DOMAIN_ORDER.map((d) => {
          const v = r.opening[d];
          return (
            <div className="yn" key={d}>
              <div>
                <div className="stmt">{DOMAINS[d].screen}</div>
                <div className="small muted">
                  {v === true ? 'הפרק לא יידרש · יירשם כחוזק' : v === false ? `הפרק ״${DOMAINS[d].title}״ פתוח למילוי (עמ׳ ${DOMAINS[d].page})` : 'טרם נענה'}
                </div>
              </div>
              <div className="opts" role="group" aria-label={DOMAINS[d].screen}>
                <button className="opt" aria-pressed={v === true} onClick={() => s.setOpening(sid, d, true)}>כן</button>
                <button className="opt" aria-pressed={v === false} onClick={() => s.setOpening(sid, d, false)}>לא</button>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
