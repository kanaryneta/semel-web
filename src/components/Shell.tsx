import { useEffect, useRef, useState, type ReactNode } from 'react';
import { gradesLabel } from '../config/demoSchool';
import { pushHint, showBell } from '../lib/push';
import { SERVER } from '../lib/remote';
import { fmtDate, timeHM } from '../lib/util';
import { useStore, type Notif } from '../store';
import { ArchiveView } from './ArchiveView';
import { BulkView } from './BulkView';
import { ClassView } from './ClassView';
import { Copyright, Icon, initials } from './common';
import { Dashboard } from './Dashboard';
import { FindStudent } from './FindStudent';
import { HomeView, UnitView } from './Home';
import { MeetingView } from './MeetingView';
import { PasswordDialog } from './PasswordDialog';
import { ResetDialog, StaffView } from './StaffView';
import { PrintView } from './PrintView';
import { SemelView } from './SemelView';
import { Slide } from './Slide';
import { StudentView } from './StudentView';

const SCALE_OPTS: [number, string][] = [[1, 'א'], [1.12, 'א+'], [1.25, 'א++']];
const THEME_OPTS: ['auto' | 'light' | 'dark', string][] = [['auto', 'לפי המכשיר'], ['light', 'בהירה'], ['dark', 'כהה']];

/** The universal accessibility figure. */
function A11yIcon() {
  return (
    <svg className="nav-ico" viewBox="0 0 24 24" width="21" height="21" aria-hidden="true" fill="none" stroke="currentColor">
      <circle cx="12" cy="12" r="11" strokeWidth="1.5" />
      <circle cx="12" cy="7.3" r="1.6" fill="currentColor" stroke="none" />
      <path d="M7 10h10M12 10v4.2M12 14.2l-2.2 4.3M12 14.2l2.2 4.3" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Text size and light / dark display. */
function A11yControls() {
  const s = useStore();
  const theme = s.data.theme ?? 'auto';
  return (
    <>
      <div className="a11y-row">
        <span className="small muted">גודל הטקסט</span>
        <Slide as="span" className="seg" role="group" aria-label="גודל הטקסט">
          {SCALE_OPTS.map(([sc, l]) => (
            <button key={sc} aria-pressed={s.data.scale === sc} onClick={() => s.setScale(sc)}>{l}</button>
          ))}
        </Slide>
      </div>
      <div className="a11y-row">
        <span className="small muted">תצוגה</span>
        <Slide as="span" className="seg" role="group" aria-label="תצוגה">
          {THEME_OPTS.map(([t, l]) => (
            <button key={t} aria-pressed={theme === t} onClick={() => s.setTheme(t)}>{l}</button>
          ))}
        </Slide>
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
  /** the advanced settings, what is sent to the phone: open */
  const [kinds, setKinds] = useState(false);
  // the number on the app's icon, and the phone's notifications that were read already
  const unreadKey = unread.map((n) => n.id).join('|');
  useEffect(() => { if (SERVER) void showBell(unreadKey ? unreadKey.split('|') : []); }, [unreadKey]);
  /** a password-reset request opened from the bell or from its banner */
  const resetUser = s.ui.resetFor ? s.userByTz(s.ui.resetFor) : undefined;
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
                  <button className={`notif ${fresh.has(n.id) ? 'new' : ''}`} onClick={() => { close(); s.openNotif(n); }}>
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
          {SERVER && (
            <div className="push-kinds">
              <button className="pill-btn" aria-expanded={kinds} aria-controls="push-kinds" onClick={() => setKinds(!kinds)}>
                הגדרות מתקדמות <span aria-hidden="true">{kinds ? '▴' : '▾'}</span>
              </button>
              {kinds && (
                <fieldset id="push-kinds">
                  <legend><b className="small">על מה לשלוח התראה לטלפון?</b><span className="small muted">בפעמון שבאתר מופיע הכול.{!s.pushOn && ' הבחירה תפעל אחרי שמפעילים התראות לטלפון.'}</span></legend>
                  {s.pushKinds().map((k) => (
                    <label key={k.kind}>
                      <input type="checkbox" checked={!s.pushOff().includes(k.kind)} onChange={(e) => s.setPushKind(k.kind, e.target.checked)} />
                      <span>{k.label}{k.kind === 'deadline' && <span className="small muted">60, 30, 14, 7 ויומיים לפני, עם שמות התיקים שחסרים</span>}</span>
                    </label>
                  ))}
                </fieldset>
              )}
            </div>
          )}
        </>
      )}
    </Pop>
    {resetUser && <ResetDialog user={resetUser} onClose={() => s.setUi({ resetFor: null })}
      intro={`${resetUser.first} ביקש/ה בדף הכניסה סיסמה זמנית. כתבו סיסמה זמנית ואמרו אותה ל${resetUser.first} באופן אישי.`} />}
    </>
  );
}

/** Inside the round user button: who is signed in, and what she can do; accessibility opens as a box of its own in the same place. */
function Account({ onPassword }: { onPassword: () => void }) {
  const s = useStore();
  const [a11y, setA11y] = useState(false);
  const row = useRef<HTMLButtonElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  // the keyboard's place follows: into the box, and back to the row that opened it
  const was = useRef(a11y);
  useEffect(() => {
    if (was.current !== a11y) (a11y ? back : row).current?.focus();
    was.current = a11y;
  }, [a11y]);
  if (a11y) return (
    <div className="acct-a11y" role="group" aria-label="נגישות">
      <button ref={back} className="acct-btn" aria-label="נגישות: חזרה לחשבון שלי" onClick={() => setA11y(false)}><span className="acct-back" aria-hidden="true" />נגישות</button>
      <A11yControls />
    </div>
  );
  const R = s.role;
  return (
    <>
      <div className="acct-who">
        <b>{R.name}</b>
        <span className="small muted">{R.title}</span>
        <span className="small muted">{s.myGrades().length > 0 ? gradesLabel(s.myGrades()) : 'חטיבת הביניים'} · {s.yearLabel}</span>
      </div>
      <button ref={row} className="acct-btn" onClick={() => setA11y(true)}><A11yIcon />נגישות</button>
      {SERVER && <button className="acct-btn" onClick={onPassword}><Icon name="lock" />שינוי סיסמה</button>}
      <button className="acct-btn out" onClick={() => void s.signOut()}><Icon name="signOut" />התנתקות</button>
    </>
  );
}

/** On a phone: the names under the icons of the floating bar. */
const SHORT = { dashboard: 'תמונת מצב', classview: 'מבט כיתתי', staff: 'שיבוץ', semel: 'תיקי סמ״ל', archive: 'ארכיון' };
/** The floating bar has room for five; with more pages the fifth place is "עוד", which opens a small bar above it. */
const DOCK = 5;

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
  if (s.listClasses().length) nav.push(['semel', 'תיקי סמ״ל']);
  // closed files of students who finished ט׳: the whole archive for the list managers, a homeroom teacher's own former students
  if (s.seesArchive) nav.push(['archive', 'ארכיון']);
  const cur: Tab = s.ui.view === 'staff' || s.ui.view === 'semel' || s.ui.view === 'archive' || s.ui.view === 'classview' ? s.ui.view : s.ui.view === 'dashboard' || (!s.fills && R.dashboard) ? 'dashboard' : 'home';
  const View = {
    home: HomeView, unit: UnitView, student: StudentView, bulk: BulkView, dashboard: Dashboard, print: PrintView, staff: StaffView, meeting: MeetingView, semel: SemelView, archive: ArchiveView, classview: ClassView,
  }[s.ui.view];
  // on a phone: the small bar with the pages that have no room in the floating bar
  const [more, setMore] = useState(false);
  const moreBtn = useRef<HTMLButtonElement>(null);
  const moreBar = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!more) return;
    const away = (e: PointerEvent) => {
      const at = e.target as Node;
      if (!moreBar.current?.contains(at) && !moreBtn.current?.contains(at)) setMore(false);
    };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setMore(false); moreBtn.current?.focus(); } };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); };
  }, [more]);
  const [pw, setPw] = useState(false);
  const docked = nav.length > DOCK ? nav.slice(0, DOCK - 1) : nav;
  const rest = nav.slice(docked.length);
  const open = (v: Tab) => { setMore(false); s.go(v, { q: '', grade: null }); };
  const dockBtn = ([v, l]: [Tab, string]) => (
    <button key={v} aria-current={cur === v ? 'page' : undefined} aria-label={l} onClick={() => open(v)}>
      <Icon name={v} size={24} /><span>{v === 'home' ? l.replace(' שלי', '') : SHORT[v]}</span>
    </button>
  );
  // the demo ribbon: in the browser-only demo, or on a server that keeps demo data (none with real data)
  const demo = !SERVER || s.demoServer;
  const DEMO = `גרסת הדגמה · כל התלמידים, המורים והנתונים מומצאים · ${SERVER ? 'הנתונים נשמרים בשרת ומשותפים לכל הצוות' : 'הנתונים נשמרים רק בדפדפן הזה'}`;

  return (
    <>
      <header className="topbar">
        <div className="wrap">
          {/* the name leads home: the first tab, each role's main page (all the files, the grade's snapshot, my class) */}
          <button className="brand" aria-label="מערכת סמ״ל: למסך הבית" onClick={() => open(nav[0]?.[0] ?? 'home')}><img src="/logo.svg" alt="" />מערכת סמ״ל</button>
          <Slide as="nav" className={`mainnav ${nav.length > 4 ? 'many' : ''}`} aria-label="ניווט ראשי">
            {nav.map(([v, l]) => (
              <button key={v} aria-current={cur === v ? 'page' : undefined} onClick={() => open(v)}>{l}</button>
            ))}
          </Slide>
          <div className="tools">
            <FindStudent />
            <Bell />
            <Pop id="acct-panel" className="avatar" label={`${R.name} · ${R.title}: החשבון שלי ונגישות`} face={<span aria-hidden="true">{initials(R.name)}</span>}>
              {(close) => <Account onPassword={() => { close(); setPw(true); }} />}
            </Pop>
          </div>
        </div>
      </header>
      {pw && <PasswordDialog onClose={() => setPw(false)} />}
      <main className={`page wrap v-${s.ui.view}`}>
        {demo && <p className="ribbon"><span className="ribbon-long">{DEMO}</span><span className="ribbon-short">גרסת הדגמה · הנתונים מומצאים</span></p>}
        <View />
      </main>
      {more && <nav id="dock-more" ref={moreBar} className="dock dock-more" aria-label="עמודים נוספים">{rest.map(dockBtn)}</nav>}
      <Slide as="nav" className="dock" aria-label="ניווט ראשי">
        {docked.map(dockBtn)}
        {rest.length > 0 && (
          <button ref={moreBtn} aria-current={rest.some(([v]) => v === cur) ? 'page' : undefined} aria-expanded={more} aria-controls="dock-more" onClick={() => setMore(!more)}>
            <Icon name="more" size={24} /><span>עוד</span>
          </button>
        )}
      </Slide>
      <footer className="foot">
        <div className="wrap">
          {s.saveOk === false
            ? <span className="err">⚠ השינויים האחרונים לא נשמרו: {SERVER ? 'אין חיבור לשרת. ננסה שוב בעוד רגע' : 'הדפדפן חוסם שמירה'}</span>
            : <span>{s.lastSave ? `נשמר אוטומטית ✓ ${timeHM(s.lastSave)}` : 'כל שינוי נשמר אוטומטית'}</span>}
          <span>ניתוק אוטומטי אחרי 15 דקות בלי פעילות{SERVER && ' · כל פתיחה של תיק נרשמת ביומן הגישה'}</span>
          {s.canReset && (
            <button className={`btn link ${s.ui.resetArm ? 'danger' : ''}`} onClick={() => s.reset()}>
              {s.ui.resetArm ? (SERVER ? 'לחצו שוב כדי לאפס את נתוני ההדגמה אצל כולם' : 'לחצו שוב כדי לאפס את נתוני ההדגמה') : 'איפוס נתוני ההדגמה'}
            </button>
          )}
          <Copyright />
        </div>
      </footer>
    </>
  );
}
