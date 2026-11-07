import { useState } from 'react';
import { timeHM } from '../lib/util';
import { useStore } from '../store';
import { ArchiveView } from './ArchiveView';
import { BulkView } from './BulkView';
import { ClassView } from './ClassView';
import { Burger, Drawer } from './common';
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
  type Tab = 'home' | 'dashboard' | 'classview' | 'staff' | 'semel' | 'archive';
  // the grade coordinator fills nothing: her screens are the overview and the staff assignments
  const nav: [Tab, string][] = [];
  if (R.dashboard) nav.push(['dashboard', 'תמונת מצב שכבתית']);
  if (s.fills || !s.managesStaff) nav.push(['home', s.homeLabel()]);
  // everyone: their classes, a card per student
  if (s.viewClasses().length) nav.push(['classview', 'מבט כיתתי']);
  if (s.managesStaff) nav.push(['staff', 'שיבוץ מורים']);
  // whoever can add students to the Semel list (an English teacher only fills)
  if (s.listClasses().length) nav.push(['semel', 'רשימת תיקי סמ״ל']);
  // closed files of students who finished ט׳: the whole archive for the list managers, a homeroom teacher's own former students
  if (s.seesArchive) nav.push(['archive', 'ארכיון']);
  const cur: Tab = s.ui.view === 'staff' || s.ui.view === 'semel' || s.ui.view === 'archive' || s.ui.view === 'classview' ? s.ui.view : s.ui.view === 'dashboard' || (!s.fills && R.dashboard) ? 'dashboard' : 'home';
  const View = {
    home: HomeView, unit: UnitView, student: StudentView, bulk: BulkView, dashboard: Dashboard, print: PrintView, staff: StaffView, meeting: MeetingView, semel: SemelView, archive: ArchiveView, classview: ClassView,
  }[s.ui.view];
  // on a phone the navigation, text size and the user live in a side menu, opened from ☰
  const [menu, setMenu] = useState(false);
  const fontCtl = (
    <span className="fontctl" role="group" aria-label="גודל הטקסט">
      {SCALE_OPTS.map(([sc, l]) => (
        <button key={sc} aria-pressed={s.data.scale === sc} title="גודל טקסט" onClick={() => s.setScale(sc)}>{l}</button>
      ))}
    </span>
  );
  const DEMO = 'גרסת הדגמה · כל התלמידים, המורים והנתונים מומצאים · הנתונים נשמרים רק בדפדפן הזה';

  return (
    <>
      <header className="topbar">
        <div className="wrap">
          <div className="brand">מערכת סמ״ל<small>חטיבת הביניים · שכבת ח׳ · {s.yearLabel}</small></div>
          <nav className="mainnav" aria-label="ניווט ראשי">
            {nav.map(([v, l]) => (
              <button key={v} aria-current={cur === v ? 'page' : undefined} onClick={() => s.go(v, { q: '', grade: null })}>{l}</button>
            ))}
          </nav>
          <div className="userbox">
            {fontCtl}
            <span><b>{R.name}</b> <span className="muted small">{R.title}</span></span>
            <button className="btn sm quiet" onClick={() => s.logout()}>יציאה</button>
          </div>
          <button className="menu-btn" onClick={() => setMenu(true)} aria-haspopup="dialog" aria-label="תפריט"><Burger /></button>
        </div>
      </header>
      <div className="ribbon"><div className="wrap"><span className="ribbon-long">{DEMO}</span><span className="ribbon-short">גרסת הדגמה · הנתונים מומצאים</span></div></div>
      {menu && (
        <Drawer label="תפריט" title={R.name} sub={R.title} onClose={() => setMenu(false)}>
          <nav className="menu-nav" aria-label="ניווט ראשי">
            {nav.map(([v, l]) => (
              <button key={v} aria-current={cur === v ? 'page' : undefined} onClick={() => { setMenu(false); s.go(v, { q: '', grade: null }); }}>{l}</button>
            ))}
          </nav>
          <div className="menu-sec"><span className="small muted">גודל הטקסט</span>{fontCtl}</div>
          <div className="menu-sec"><span className="small muted">חטיבת הביניים · שכבת ח׳ · {s.yearLabel}</span><span className="small muted">{DEMO}</span></div>
          <button className="btn quiet menu-out" onClick={() => s.logout()}>יציאה</button>
        </Drawer>
      )}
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
