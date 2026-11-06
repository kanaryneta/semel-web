import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { FormSectionKey, ListSectionKey, SectionKey, Status } from '../types';
import { DOT, SECTIONS, STATUS_LABEL, countsNow, isDomain } from '../config/tik';
import { STUDENTS } from '../config/demoSchool';
import { pctOf } from '../lib/util';
import { useStore } from '../store';
import { Avatar, Bar, Crumbs, SaveStatus, StatusChip } from './common';
import { FormSection } from './sections/FormSection';
import { HobbiesSection } from './sections/HobbiesSection';
import { ListSection } from './sections/ListSection';
import { OpeningSection } from './sections/OpeningSection';
import { RatingSection } from './sections/RatingSection';
import { StrengthsSection } from './sections/StrengthsSection';

/**
 * Parts of the page list. Each part folds into one line with its progress; the part with the current page opens.
 * Parts with one or two pages for this teacher stay flat.
 */
const PARTS: { key: string; title: string; has: (x: SectionKey) => boolean }[] = [
  { key: 'details', title: 'פרטים, רקע ומבדקים', has: (x) => ['personal', 'hobbies', 'development', 'diagnoses', 'tests', 'makav'].includes(x) },
  { key: 'domains', title: 'דירוג התחומים', has: isDomain },
  { key: 'summary', title: 'סיכום ותיעוד', has: (x) => ['strengths', 'interventions', 'files'].includes(x) },
];
const LATER = { key: 'later', title: 'בהמשך השנה ולא חובה' };

function SectionBody({ sid, sec }: { sid: number; sec: SectionKey }) {
  if (isDomain(sec)) return <RatingSection sid={sid} d={sec} />;
  switch (SECTIONS[sec].kind) {
    case 'form': return <FormSection sid={sid} sec={sec as FormSectionKey} />;
    case 'list': return <ListSection sid={sid} sec={sec as ListSectionKey} />;
    case 'hobbies': return <HobbiesSection sid={sid} />;
    case 'opening': return <OpeningSection sid={sid} />;
    default: return <StrengthsSection sid={sid} />;
  }
}

export function StudentView() {
  const s = useStore();
  const sid = s.ui.sid;
  const st = STUDENTS[sid];
  const secs = s.secsFor(sid);
  // what is due now comes first; pages for later in the year (and optional ones) follow
  const now = secs.filter(countsNow);
  const rest = secs.filter((x) => !countsNow(x));
  const ordered = [...now, ...rest];
  const hat = s.hatFor(sid);
  // open on the first page due now that still needs work
  const sec = s.ui.sec && secs.includes(s.ui.sec)
    ? s.ui.sec
    : now.find((x) => !['done', 'skipped'].includes(s.secState(sid, x))) ?? ordered[0];
  const p = s.progress(sid);
  // pages the opening page marked "fine": nobody fills them, so they fold into one line and "next" skips them
  const skipped = ordered.filter((x) => isDomain(x) && s.secState(sid, x) === 'skipped');
  const flow = ordered.filter((x) => x === sec || !skipped.includes(x));
  const next = flow[flow.indexOf(sec) + 1];
  const [showSkipped, setShowSkipped] = useState(false);
  const skippedOpen = showSkipped || skipped.includes(sec);
  // a part the teacher opened or closed by hand; otherwise only the part with the current page is open
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  useEffect(() => { setToggled({}); setShowSkipped(false); }, [sid, sec]);
  const ids = s.curUnit().ids;
  const nextSid = ids[(ids.indexOf(sid) + 1) % ids.length];
  const go = (x: SectionKey) => s.go('student', { sec: x });

  // on a phone the page list lives in a side drawer, opened from the ☰ buttons
  const [menu, setMenu] = useState(false);
  const pick = (x: SectionKey) => { setMenu(false); go(x); };

  const navBtn = (x: SectionKey) => {
    const ss = s.secState(sid, x);
    return (
      <button key={x} aria-current={sec === x ? 'true' : undefined} onClick={() => pick(x)}>
        <span className={`dot ${ss}`} aria-label={STATUS_LABEL[ss]}>{DOT[ss]}</span>
        <span>{SECTIONS[x].title}</span>{SECTIONS[x].page && <span className="pg">עמ׳ {SECTIONS[x].page}</span>}
      </button>
    );
  };

  /** A part of the list: one line with its progress, and its pages when open. */
  const part = (key: string, title: string, items: SectionKey[]) => {
    const states = items.map((x) => s.secState(sid, x));
    const done = states.filter((x) => x === 'done' || x === 'skipped').length;
    const st: Status = done === items.length ? 'done' : states.some((x) => x !== 'empty') ? 'partial' : 'empty';
    const open = toggled[key] ?? items.includes(sec);
    const fold = key === 'domains' ? skipped.filter((x) => items.includes(x)) : [];
    const shown = items.filter((x) => !fold.includes(x) || skippedOpen);
    return (
      <div key={key} className={`snav-part${open ? ' open' : ''}`}>
        <button className="snav-group" aria-expanded={open} onClick={() => setToggled({ ...toggled, [key]: !open })}>
          <span className={`dot ${st}`} aria-label={STATUS_LABEL[st]}>{DOT[st]}</span>
          <span>{title}</span>
          <span className="pg num">{done}/{items.length}</span>
          <span className="chev" aria-hidden="true">{open ? '▴' : '▾'}</span>
        </button>
        {open && (
          <div className="snav-items">
            {shown.map(navBtn)}
            {fold.length > 0 && (
              <button className="snav-fold" aria-expanded={skippedOpen} onClick={() => setShowSkipped(!skippedOpen)}>
                <span className="dot skipped" aria-hidden="true">✓</span>
                <span>{skippedOpen ? 'הסתרת הפרקים שסומנו תקינים' : <><b className="num">{fold.length}</b> סומנו תקינים · לא נדרש למלא</>}</span>
              </button>
            )}
          </div>
        )}
      </div>
    );
  };
  /** The pages due now, in file order, with each part of three pages or more folded into one line. */
  const nowNav = () => {
    const out: ReactNode[] = [];
    let i = 0;
    while (i < now.length) {
      const pt = PARTS.find((x) => x.has(now[i]));
      if (!pt) { out.push(navBtn(now[i])); i++; continue; }
      const items: SectionKey[] = [];
      while (i < now.length && pt.has(now[i])) items.push(now[i++]);
      out.push(items.length > 2 ? part(pt.key, pt.title, items) : items.map(navBtn));
    }
    return out;
  };

  const list = (
    <>
      <div className="snav-title">למילוי עכשיו</div>
      {nowNav()}
      {rest.length > 0 && part(LATER.key, LATER.title, rest)}
    </>
  );

  return (
    <div className="stack" style={{ gap: '1.25rem' }}>
      <Crumbs last={`${st.first} ${st.last}`} />
      <div className="card sheader">
        <div className="who">
          <Avatar st={st} big />
          <div className="stack" style={{ gap: '.35rem' }}>
            <h1>{st.first} {st.last}</h1>
            <div className="facts small">
              <span>כיתה <b>{st.cls}</b></span><span>ת״ז <b className="num">{st.id}</b></span>
              <span>תאריך לידה <b className="num">{st.birth}</b></span><span className="chip mashov">פרטים ממשוב</span>
              {hat && <span className="chip empty">את/ה {hat} של {st.first}</span>}
            </div>
          </div>
        </div>
        <div className="stack" style={{ gap: '.5rem', minWidth: '14rem' }}>
          <div className="spread"><StatusChip status={p.status} /><span className="small muted num">{p.done} / {p.total} פרקים למילוי עכשיו</span></div>
          <Bar pct={pctOf(p.done, p.total)} />
          <button className="btn sm quiet" onClick={() => s.go('print')}>תצוגת התיק המלא</button>
        </div>
      </div>
      <div className="sgrid">
        <nav className="snav side" aria-label="פרקי התיק">{list}</nav>
        {/* phone: the current page, and the button that opens the list */}
        <button className="pagebar" onClick={() => setMenu(true)} aria-haspopup="dialog">
          <Burger />
          <span className="pagebar-text">
            <span className="small muted">פרקי התיק · <span className="num">{p.done}/{p.total}</span> למילוי עכשיו</span>
            <b>{SECTIONS[sec].title}</b>
          </span>
          <span className="chev" aria-hidden="true">▾</span>
        </button>
        <section className="card stack sec-card" style={{ gap: '1.25rem' }} aria-label={SECTIONS[sec].title}>
          <SectionBody key={`${sid}-${sec}`} sid={sid} sec={sec} />
          <div className="sec-foot">
            <SaveStatus />
            <div className="row">
              {next && <button className="btn primary" onClick={() => go(next)}>לפרק הבא: {SECTIONS[next].title} ←</button>}
              <button className={`btn ${next ? 'quiet' : 'primary'}`} onClick={() => s.openStudent(nextSid)}>לתלמיד/ה הבא/ה: {STUDENTS[nextSid].first} ←</button>
            </div>
          </div>
        </section>
      </div>
      {/* phone: the next page is always one tap away, wherever the teacher scrolled to */}
      <div className="mobile-next">
        <button className="burger-btn" onClick={() => setMenu(true)} aria-label="פרקי התיק" aria-haspopup="dialog"><Burger /></button>
        <span className="small"><b>{SECTIONS[sec].title}</b><span className="muted num"> · {flow.indexOf(sec) + 1}/{flow.length}</span></span>
        {next
          ? <button className="btn primary sm" onClick={() => go(next)}>לפרק הבא ←</button>
          : <button className="btn primary sm" onClick={() => s.openStudent(nextSid)}>ל{STUDENTS[nextSid].first} ←</button>}
      </div>
      {menu && (
        <Drawer onClose={() => setMenu(false)} title={`${st.first} ${st.last}`} sub={`${p.done} / ${p.total} פרקים למילוי עכשיו`}>
          <nav className="snav" aria-label="פרקי התיק">{list}</nav>
        </Drawer>
      )}
    </div>
  );
}

/** Three lines: the menu icon. */
const Burger = () => (
  <svg className="burger" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
    <path d="M4 6h16M4 12h16M4 18h16" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
  </svg>
);

/** A panel that slides in from the side (a modal: Esc or a tap outside closes it). */
function Drawer({ title, sub, onClose, children }: { title: string; sub: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    d?.querySelector<HTMLElement>('[aria-current="true"]')?.scrollIntoView({ block: 'center' });
  }, []);
  return (
    <dialog ref={ref} className="drawer" aria-label="פרקי התיק" onClose={onClose}
      onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}>
      <div className="drawer-in">
        <div className="drawer-head">
          <div className="stack" style={{ gap: '.1rem' }}><b>{title}</b><span className="small muted">{sub}</span></div>
          <button className="btn sm quiet" onClick={() => ref.current?.close()} aria-label="סגירה">✕</button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
