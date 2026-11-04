import { SECTIONS } from '../config/tik';
import { CLASSES, HATS, HAT_ORDER, HOMEROOM, ROLES, STAFF } from '../config/demoSchool';
import { useStore } from '../store';

/** Grade coordinator: who teaches what in each class, and so who fills which pages. */
export function StaffView() {
  const s = useStore();
  return (
    <div className="stack" style={{ gap: '1.5rem' }}>
      <div className="stack" style={{ gap: '.4rem' }}>
        <h1>שיבוץ צוות · שכבת ח׳</h1>
        <p className="muted">
          מי ממלא את התיק בכל כיתה. המחנכים והמורים לאנגלית מגיעים ממשוב. את המורים המקצועיים משבצים כאן,
          וכל מורה רואה במערכת רק את הכיתות והפרקים שלו/ה.
        </p>
      </div>
      <div className="card stack">
        <div className="tbl-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>כיתה</th>
                <th>מחנך/ת</th>
                {HAT_ORDER.map((h) => (
                  <th key={h}>{HATS[h].as}<div className="small muted" style={{ fontWeight: 400 }}>{HATS[h].sections.map((x) => SECTIONS[x].title).join(' · ')}</div></th>
                ))}
                <th>אנגלית</th>
                <th>מת״לית</th>
              </tr>
            </thead>
            <tbody>
              {CLASSES.map((c) => (
                <tr key={c}>
                  <td><b>{c}</b></td>
                  <td>{HOMEROOM[c]} <span className="chip mashov">ממשוב</span></td>
                  {HAT_ORDER.map((h) => {
                    const who = s.assigned(c, h);
                    return (
                      <td key={h}>
                        <select className="input" style={{ minHeight: '2.6rem', minWidth: '10rem' }} aria-label={`${HATS[h].as} ב${c}`}
                          value={who} onChange={(e) => s.setAssign(c, h, e.target.value)}>
                          <option value="">לא שובץ/ה</option>
                          {STAFF.map((n) => <option key={n} value={n}>{n}{n === HOMEROOM[c] ? ' (המחנך/ת)' : ''}</option>)}
                        </select>
                      </td>
                    );
                  })}
                  <td className="small">{ROLES.english.name} · לפי הקבצות</td>
                  <td className="small">{ROLES.matal.name}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="note info">
        <b>מי ממלא/ת שני/ה?</b>
        <p>
          את הבנת הנשמע, הבעה בעל פה, קריאה וכתיבה התיק מבקש ממלאים שני מורים. המורה ללשון הוא/היא בדרך כלל הממלא/ת השני/ה,
          לצד המחנך/ת (בהבנת הנשמע ובהבעה בעל פה) או המת״לית (בקריאה ובכתיבה).
        </p>
        <p>מחנך/ת יכול/ה להיות משובץ/ת גם כמורה מקצועי/ת בכיתות אחרות. בכל כיתה יופיעו אצלו/ה רק הפרקים של התפקיד שלו/ה שם.</p>
      </div>
    </div>
  );
}
