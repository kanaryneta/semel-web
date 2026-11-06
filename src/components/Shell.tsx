import { timeHM } from '../lib/util';
import { useStore } from '../store';
import { BulkView } from './BulkView';
import { Dashboard } from './Dashboard';
import { HomeView, UnitView } from './Home';
import { MeetingView } from './MeetingView';
import { StaffView } from './StaffView';
import { PrintView } from './PrintView';
import { SemelView } from './SemelView';
import { StudentView } from './StudentView';

const SCALE_OPTS: [number, string][] = [[1, 'א'], [1.12, 'א+'], [1.25, 'א++']];

/** Top bar, demo ribbon, the current screen, and the footer. */
export function Shell() {
  const s = useStore();
  const R = s.role;
  type Tab = 'home' | 'dashboard' | 'staff' | 'semel';
  // the grade coordinator fills nothing: her screens are the overview and the staff assignments
  const nav: [Tab, string][] = s.fills ? [['home', s.homeLabel()]] : [['staff', 'שיבוץ צוות']];
  if (R.dashboard) nav.unshift(['dashboard', 'תמונת מצב שכבתית']);
  // whoever can add students to the Semel list (an English teacher only fills)
  if (s.listClasses().length) nav.push(['semel', 'רשימת תיקי סמ״ל']);
  const cur: Tab = s.ui.view === 'staff' || s.ui.view === 'semel' ? s.ui.view : s.ui.view === 'dashboard' || !s.fills ? 'dashboard' : 'home';
  const View = {
    home: HomeView, unit: UnitView, student: StudentView, bulk: BulkView, dashboard: Dashboard, print: PrintView, staff: StaffView, meeting: MeetingView, semel: SemelView,
  }[s.ui.view];

  return (
    <>
      <header className="topbar">
        <div className="wrap">
          <div className="brand">מערכת סמ״ל<small>חטיבת הביניים · שכבת ח׳ · תשפ״ז</small></div>
          <nav className="mainnav" aria-label="ניווט ראשי">
            {nav.map(([v, l]) => (
              <button key={v} aria-current={cur === v ? 'page' : undefined} onClick={() => s.go(v, { q: '' })}>{l}</button>
            ))}
          </nav>
          <div className="userbox">
            <span className="fontctl" role="group" aria-label="גודל הטקסט">
              {SCALE_OPTS.map(([sc, l]) => (
                <button key={sc} aria-pressed={s.data.scale === sc} title="גודל טקסט" onClick={() => s.setScale(sc)}>{l}</button>
              ))}
            </span>
            <span><b>{R.name}</b> <span className="muted small">{R.title}</span></span>
            <button className="btn sm quiet" onClick={() => s.logout()}>יציאה</button>
          </div>
        </div>
      </header>
      <div className="ribbon"><div className="wrap">גרסת הדגמה · כל התלמידים, המורים והנתונים מומצאים · הנתונים נשמרים רק בדפדפן הזה</div></div>
      <main className="page wrap"><View /></main>
      <footer className="foot">
        <div className="wrap">
          {s.saveOk === false
            ? <span className="err">⚠ השינויים האחרונים לא נשמרו: הדפדפן חוסם שמירה</span>
            : <span>{s.lastSave ? `נשמר אוטומטית ✓ ${timeHM(s.lastSave)}` : 'כל שינוי נשמר אוטומטית'}</span>}
          <span>ניתוק אוטומטי אחרי 15 דקות בלי פעילות · כל צפייה בתיק נרשמת ביומן הגישה</span>
          <button className={`btn link ${s.ui.resetArm ? 'danger' : ''}`} onClick={() => s.reset()}>
            {s.ui.resetArm ? 'לחצו שוב כדי לאפס את נתוני ההדגמה' : 'איפוס נתוני ההדגמה'}
          </button>
        </div>
      </footer>
    </>
  );
}
