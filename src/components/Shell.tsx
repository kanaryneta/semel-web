import { useEffect, useRef, useState, type ReactNode } from 'react';
import { gradesLabel } from '../config/demoSchool';
import { pushHint, showBell } from '../lib/push';
import { SERVER } from '../lib/remote';
import { fmtDate, timeHM } from '../lib/util';
import { useStore, type Notif } from '../store';
import { ArchiveView } from './ArchiveView';
import { BulkView } from './BulkView';
import { ClassView } from './ClassView';
import { Burger, Drawer } from './common';
import { Dashboard } from './Dashboard';
import { HomeView, UnitView } from './Home';
import { MeetingView } from './MeetingView';
import { PasswordDialog } from './PasswordDialog';
import { ResetDialog, StaffView } from './StaffView';
import { PrintView } from './PrintView';
import { SemelView } from './SemelView';
import { StudentView } from './StudentView';

const SCALE_OPTS: [number, string][] = [[1, 'א'], [1.12, 'א+'], [1.25, 'א++']];
const THEME_OPTS: ['light' | 'dark', string][] = [['light', 'בהירה'], ['dark', 'כהה']];

/** The universal accessibility figure. */
function A11yIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor">
      <circle cx="12" cy="12" r="11" strokeWidth="1.5" />
      <circle cx="12" cy="12" r="8.6" strokeWidth="1.5" />
      <circle cx="12" cy="7.3" r="1.6" fill="currentColor" stroke="none" />
      <path d="M7 10h10M12 10v4.2M12 14.2l-2.2 4.3M12 14.2l2.2 4.3" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Text size and light / dark display. */
function A11yControls() {
  const s = useStore();
  // with no choice made the display follows the device, so show what is on screen now
  const theme = s.data.theme ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  return (
    <>
      <div className="a11y-row">
        <span className="small muted">גודל הטקסט</span>
        <span className="seg" role="group" aria-label="גודל הטקסט">
          {SCALE_OPTS.map(([sc, l]) => (
            <button key={sc} aria-pressed={s.data.scale === sc} onClick={() => s.setScale(sc)}>{l}</button>
          ))}
        </span>
      </div>
      <div className="a11y-row">
        <span className="small muted">תצוגה</span>
        <span className="seg" role="group" aria-label="תצוגה">
          {THEME_OPTS.map(([t, l]) => (
            <button key={t} aria-pressed={theme === t} onClick={() => s.setTheme(t)}>{l}</button>
          ))}
        </span>
      </div>
    </>
  );
}

/** A round button in the top bar opening a small panel below it; closes on a click outside or Esc. */
function Pop({ id, label, face, badge, className = '', onOpen, children }: {
  id: string; label: string; face: ReactNode; badge?: number; className?: string; onOpen?: () => void; children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); btn.current?.focus(); } };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); };
  }, [open]);
  return (
    <div className="pop" ref={box}>
      <button ref={btn} className={`tool-btn ${className}`} aria-expanded={open} aria-controls={id} aria-label={label} title={label}
        onClick={() => { if (!open) onOpen?.(); setOpen(!open); }}>
        {face}
        {!!badge && <span className="tool-badge" aria-hidden="true">{badge > 9 ? '9+' : badge}</span>}
      </button>
      {open && <div id={id} className="pop-panel" role="group" aria-label={label}>{children(() => setOpen(false))}</div>}
    </div>
  );
}

function BellIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z" />
      <path d="M10 20.5a2.2 2.2 0 0 0 4 0" />
    </svg>
  );
}

const KIND_MARK: Record<Notif['kind'], string> = { alert: 'bad', added: 'ok', removed: 'skip', deadline: 'warn', msg: 'warn', reset: 'warn' };

/** The bell: what changed for this teacher, and notifications to the phone. */
function Bell() {
  const s = useStore();
  const unread = s.unread();
  // what was new when the panel opened stays marked while it is open
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const list = s.notifications();
  /** the kinds of notification sent to the phone: open for choosing */
  const [kinds, setKinds] = useState(false);
  // the number on the app's icon, and the phone's notifications that were read already
  const unreadKey = unread.map((n) => n.id).join('|');
  useEffect(() => { if (SERVER) void showBell(unreadKey ? unreadKey.split('|') : []); }, [unreadKey]);
  /** a password-reset request opened from the bell */
  const [resetTz, setResetTz] = useState<string | null>(null);
  const resetUser = resetTz ? s.userByTz(resetTz) : undefined;
  return (
    <>
    <Pop id="bell-panel" label={unread.length ? `התראות, ${unread.length} חדשות` : 'התראות'} face={<BellIcon />} badge={unread.length}
      onOpen={() => { setFresh(new Set(unread.map((n) => n.id))); s.markAllSeen(); }}>
      {(close) => (
        <>
          <div className="notif-head">
            <b>התראות</b>
            {list.length > 0 && <button className="pill-btn" onClick={() => s.clearNotifs()}>ניקוי הכל</button>}
          </div>
          {list.length ? (
            <ul className="notif-list">
              {list.map((n) => (
                <li key={n.id}>
                  <button className={`notif ${fresh.has(n.id) ? 'new' : ''}`} onClick={() => { close(); if (n.kind === 'reset' && n.tz) setResetTz(n.tz); else s.openNotif(n); }}>
                    <i className={`notif-dot ${KIND_MARK[n.kind]}`} aria-hidden="true" />
                    <span className="notif-txt">
                      <b>{n.text}</b>
                      <span className="small muted">{n.sub} · {fmtDate(n.date)}</span>
                    </span>
                    {fresh.has(n.id) && <span className="sr-only">חדש</span>}
                  </button>
                </li>
              ))}
            </ul>
          ) : <p className="muted small notif-empty">אין התראות כרגע.</p>}
          <div className="push-row">
            <span className="stack" style={{ gap: '.1rem' }}>
              <b className="small">התראות לטלפון</b>
              <span className="small muted">{s.pushBusy ? 'רגע...' : SERVER ? pushHint() : 'בגרסה שבדפדפן לא נשלחות התראות'}</span>
            </span>
            <button className="switch" role="switch" aria-checked={s.pushOn} aria-busy={s.pushBusy} disabled={s.pushBusy} aria-label="התראות לטלפון" onClick={() => void s.setPush(!s.pushOn)}><i /></button>
          </div>
          {SERVER && s.pushOn && (
            <div className="push-kinds">
              <button className="pill-btn" aria-expanded={kinds} aria-controls="push-kinds" onClick={() => setKinds(!kinds)}>
                {kinds ? 'סגירת ההגדרות' : 'בחירת סוגי ההתראות לטלפון'}
              </button>
              {kinds && (
                <fieldset id="push-kinds">
                  <legend className="small muted">מה יישלח לטלפון (בפעמון מופיע הכול)</legend>
                  {s.pushKinds().map((k) => (
                    <label key={k.kind} className="row small">
                      <input type="checkbox" checked={!s.pushOff().includes(k.kind)} onChange={(e) => s.setPushKind(k.kind, e.target.checked)} />
                      {k.label}
                    </label>
                  ))}
                </fieldset>
              )}
            </div>
          )}
        </>
      )}
    </Pop>
    {resetUser && <ResetDialog user={resetUser} onClose={() => setResetTz(null)}
      intro={`${resetUser.first} ביקש/ה בדף הכניסה סיסמה זמנית. כתבו סיסמה זמנית ואמרו אותה ל${resetUser.first} באופן אישי.`} />}
    </>
  );
}

/** Two letters for the round user button: first name and last name. */
function initials(name: string) {
  const w = name.trim().split(/\s+/);
  return (w[0]?.[0] ?? '') + (w.length > 1 ? w[w.length - 1][0] : '');
}

/** The round button with the teacher's initials: name, role, and signing out. */
function UserMenu() {
  const s = useStore();
  const R = s.role;
  const [pw, setPw] = useState(false);
  return (
    <>
      <Pop id="user-panel" label={`${R.name} · ${R.title}`} className="avatar" face={<span aria-hidden="true">{initials(R.name)}</span>}>
        {() => (
          <>
            <span className="stack" style={{ gap: '.1rem' }}><b>{R.name}</b><span className="small muted">{R.title}</span></span>
            {SERVER && <button className="btn sm quiet" onClick={() => setPw(true)}>שינוי סיסמה</button>}
            <button className="btn sm quiet" onClick={() => void s.signOut()}>התנתקות</button>
          </>
        )}
      </Pop>
      {pw && <PasswordDialog onClose={() => setPw(false)} />}
    </>
  );
}

/** Top bar, demo ribbon, the current screen, and the footer. */
export function Shell() {
  const s = useStore();
  const R = s.role;
  type Tab = 'home' | 'dashboard' | 'classview' | 'staff' | 'semel' | 'archive';
  // the grade coordinator fills nothing: her screens are the overview, the class view and the archive
  const nav: [Tab, string][] = [];
  // the inclusion coordinator's main page is all the files; the snapshot comes second
  if (s.is('hachala')) nav.push(['home', s.homeLabel()], ['dashboard', 'תמונת מצב']);
  else {
    if (R.dashboard) nav.push(['dashboard', 'תמונת מצב שכבתית']);
    if (s.fills || !R.dashboard) nav.push(['home', s.homeLabel()]);
  }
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
  // on a phone (or whenever the tabs don't fit) the navigation, accessibility and the user live in a side menu, opened from ☰
  const [menu, setMenu] = useState(false);
  const [pw, setPw] = useState(false);
  // the tabs stay in the bar while they fit beside the name and the buttons; otherwise they move behind ☰
  const bar = useRef<HTMLDivElement>(null);
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const el = bar.current;
    if (!el) return;
    const fit = () => {
      const [brand, navEl, tools] = ['.brand', '.mainnav', '.tools'].map((q) => el.querySelector<HTMLElement>(q)!);
      const room = el.clientWidth - parseFloat(getComputedStyle(el).paddingLeft) - parseFloat(getComputedStyle(el).paddingRight);
      const gap = parseFloat(getComputedStyle(el).columnGap) || 0;
      // the buttons without ☰, which only shows once the tabs are gone
      const btns = [...tools.children].filter((c) => !c.classList.contains('menu-btn')).reduce((w, c) => w + (c as HTMLElement).offsetWidth, 0) + (parseFloat(getComputedStyle(tools).columnGap) || 0) * (tools.children.length - 1);
      setNarrow(brand.offsetWidth + navEl.scrollWidth + btns + gap * 3 > room);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [nav.map((x) => x[1]).join('|'), s.data.scale]);
  // the demo ribbon: in the browser-only demo, or on a server that keeps demo data (none with real data)
  const demo = !SERVER || s.demoServer;
  const DEMO = `גרסת הדגמה · כל התלמידים, המורים והנתונים מומצאים · ${SERVER ? 'הנתונים נשמרים בשרת ומשותפים לכל הצוות' : 'הנתונים נשמרים רק בדפדפן הזה'}`;

  return (
    <>
      <header className={`topbar ${narrow ? 'narrow' : ''}`}>
        <div className="wrap" ref={bar}>
          {/* the name leads home: the first tab, each role's main page (all the files, the grade's snapshot, my class) */}
          <button className="brand" aria-label="מערכת סמ״ל: למסך הבית" onClick={() => s.go(nav[0]?.[0] ?? 'home', { q: '', grade: null })}>מערכת סמ״ל</button>
          <nav className="mainnav" aria-label="ניווט ראשי">
            {nav.map(([v, l]) => (
              <button key={v} aria-current={cur === v ? 'page' : undefined} onClick={() => s.go(v, { q: '', grade: null })}>{l}</button>
            ))}
          </nav>
          <div className="tools">
            <Bell />
            <Pop id="a11y-panel" label="נגישות" face={<A11yIcon />}>{() => <><b>נגישות</b><A11yControls /></>}</Pop>
            <UserMenu />
            <button className="menu-btn" onClick={() => setMenu(true)} aria-haspopup="dialog" aria-label="תפריט"><Burger /></button>
          </div>
        </div>
      </header>
      {demo && <div className="ribbon"><div className="wrap"><span className="ribbon-long">{DEMO}</span><span className="ribbon-short">גרסת הדגמה · הנתונים מומצאים</span></div></div>}
      {menu && (
        <Drawer label="תפריט" title={R.name} sub={R.title} onClose={() => setMenu(false)}>
          <nav className="menu-nav" aria-label="ניווט ראשי">
            {nav.map(([v, l]) => (
              <button key={v} aria-current={cur === v ? 'page' : undefined} onClick={() => { setMenu(false); s.go(v, { q: '', grade: null }); }}>{l}</button>
            ))}
          </nav>
          <div className="menu-sec"><b>נגישות</b><A11yControls /></div>
          <div className="menu-sec"><span className="small muted">חטיבת הביניים{s.myGrades().length > 0 && ` · ${gradesLabel(s.myGrades())}`} · {s.yearLabel}</span>{demo && <span className="small muted">{DEMO}</span>}</div>
          {SERVER && <button className="btn quiet" onClick={() => { setMenu(false); setPw(true); }}>שינוי סיסמה</button>}
          <button className="btn quiet menu-out" onClick={() => void s.signOut()}>יציאה</button>
        </Drawer>
      )}
      {pw && <PasswordDialog onClose={() => setPw(false)} />}
      <main className={`page wrap v-${s.ui.view}`}><View /></main>
      <footer className="foot">
        <div className="wrap">
          {s.saveOk === false
            ? <span className="err">⚠ השינויים האחרונים לא נשמרו: {SERVER ? 'אין חיבור לשרת. ננסה שוב בעוד רגע' : 'הדפדפן חוסם שמירה'}</span>
            : <span>{s.lastSave ? `נשמר אוטומטית ✓ ${timeHM(s.lastSave)}` : 'כל שינוי נשמר אוטומטית'}</span>}
          <span>ניתוק אוטומטי אחרי 15 דקות בלי פעילות · כל צפייה בתיק נרשמת ביומן הגישה</span>
          {s.canReset && (
            <button className={`btn link ${s.ui.resetArm ? 'danger' : ''}`} onClick={() => s.reset()}>
              {s.ui.resetArm ? (SERVER ? 'לחצו שוב כדי לאפס את נתוני ההדגמה אצל כולם' : 'לחצו שוב כדי לאפס את נתוני ההדגמה') : 'איפוס נתוני ההדגמה'}
            </button>
          )}
        </div>
      </footer>
    </>
  );
}
