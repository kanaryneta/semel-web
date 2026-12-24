import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { FormSectionKey, ListSectionKey, SectionKey, Status } from '../types';
import { DOT, SECTIONS, STATUS_LABEL, countsNow, isDomain } from '../config/tik';
import { STUDENTS } from '../config/demoSchool';
import { pctOf } from '../lib/util';
import { useStore } from '../store';
import { Avatar, Bar, Burger, Crumbs, Drawer, Icon, SaveStatus, StatusChip } from './common';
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

/** A pushpin: outlined, or filled when the page is pinned. */
const PinIcon = ({ on }: { on: boolean }) => (
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill={on ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9 4h6l-1 6 3 3v2H7v-2l3-3z" />
    <path d="M12 15v6" />
  </svg>
);

function SectionBody({ sid, sec }: { sid: number; sec: SectionKey }) {
  if (isDomain(sec)) return <RatingSection sid={sid} d={sec} />;
  switch (SECTIONS[sec].kind) {
    case 'form': return <FormSection sid={sid} sec={sec as FormSectionKey} />;
    case 'list': return <ListSection sid={sid} sec={sec as ListSectionKey} />;
    case 'hobbies': return <HobbiesSection key={sid} sid={sid} />;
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
    : s.nextSec(sid) ?? ordered[0];
  const p = s.progress(sid);
  // pages the opening page marked "fine": nobody fills them, so they fold into one line and "next" skips them
  const skipped = ordered.filter((x) => isDomain(x) && s.secState(sid, x) === 'skipped');
  const flow = ordered.filter((x) => x === sec || !skipped.includes(x));
  const prev = flow[flow.indexOf(sec) - 1];
  const next = flow[flow.indexOf(sec) + 1];
  const [showSkipped, setShowSkipped] = useState(false);
  const skippedOpen = showSkipped || skipped.includes(sec);
  // a part the teacher opened or closed by hand; otherwise only the part with the current page is open
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  useEffect(() => { setToggled({}); setShowSkipped(false); }, [sid, sec]);
  // opened at a place on the page (from the home page's quick actions): scroll to it, mark it for a moment and focus it
  useEffect(() => {
    const id = s.ui.focus;
    if (!id) return;
    s.ui.focus = null;
    const el = document.getElementById(id);
    if (!el) return;
    el.scrollIntoView({ block: 'center' });
    el.classList.add('flash');
    (el.querySelector<HTMLElement>('[data-autofocus]') ?? el.querySelector<HTMLElement>('button, input, textarea'))?.focus({ preventScroll: true });
    const t = setTimeout(() => el.classList.remove('flash'), 2400);
    return () => clearTimeout(t);
  }, [sid, sec]); // eslint-disable-line react-hooks/exhaustive-deps
  const ids = s.curUnit().ids;
  const nextSid = ids[(ids.indexOf(sid) + 1) % ids.length];
  const go = (x: SectionKey) => s.go('student', { sec: x });

  // the moment a page (or the whole file) becomes done while the teacher is on it: a short ✓ and a word of it
  const curState = s.secState(sid, sec);
  const was = useRef({ sid, sec, page: curState, file: p.status });
  const [just, setJust] = useState<SectionKey | null>(null);
  useEffect(() => {
    const w = was.current;
    if (w.sid === sid && w.file !== 'done' && p.status === 'done') {
      setJust(sec);
      s.cheer(`סיימת את כל הפרקים שלך בתיק של ${st.first}`);
    } else if (w.sid === sid && w.sec === sec && w.page !== 'done' && curState === 'done') {
      setJust(sec);
      s.cheer(`הפרק ״${SECTIONS[sec].title}״ הושלם`);
    }
    was.current = { sid, sec, page: curState, file: p.status };
  });
  useEffect(() => {
    if (!just) return;
    const t = setTimeout(() => setJust(null), 1200);
    return () => clearTimeout(t);
  }, [just]);

  // on a phone the page list lives in a side drawer, opened from the ☰ buttons
  const [menu, setMenu] = useState(false);
  const pick = (x: SectionKey) => { setMenu(false); go(x); };

  // pages the teacher pinned: copied to the top of the list, for every student (only the ones this student's file has)
  const pins = s.myPins().filter((x) => secs.includes(x));

  const navBtn = (x: SectionKey, where = '') => {
    const ss = s.secState(sid, x);
    const pinned = pins.includes(x);
    return (
      <div key={where + x} className={`snav-row${pinned ? ' pinned' : ''}`}>
        <button aria-current={sec === x ? 'true' : undefined} onClick={() => pick(x)}>
          <span className={`dot ${ss}${just === x ? ' pop' : ''}`} aria-label={STATUS_LABEL[ss]}>{DOT[ss]}</span>
          <span>{SECTIONS[x].title}</span>{SECTIONS[x].page && <span className="pg">עמ׳ {SECTIONS[x].page}</span>}
        </button>
        <button className="pin" aria-pressed={pinned} onClick={() => s.togglePin(x)}
          aria-label={pinned ? `ביטול נעיצה: ${SECTIONS[x].title}` : `נעיצה למעלה: ${SECTIONS[x].title}`}
          title={pinned ? 'ביטול נעיצה' : 'נעיצה למעלה, תחת ״נעוצים״'}>
          <PinIcon on={pinned} />
        </button>
      </div>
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
          <span className={`dot ${st}`} style={{ '--p': `${pctOf(done, items.length)}%` } as CSSProperties} aria-hidden="true">{DOT[st]}</span>
          <span className="snav-gtitle">{title}<span className={`gstate ${st}`}>{STATUS_LABEL[st]} · <span className="num">{done} מתוך {items.length}</span></span></span>
          <span className="chev" aria-hidden="true">{open ? '▴' : '▾'}</span>
        </button>
        {open && (
          <div className="snav-items">
            {shown.map((x) => navBtn(x))}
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
      out.push(items.length > 2 ? part(pt.key, pt.title, items) : items.map((x) => navBtn(x)));
    }
    return out;
  };

  const list = (
    <>
      {pins.length > 0 && (
        <>
          <div className="snav-title">נעוצים</div>
          <div className="snav-pins">{pins.map((x) => navBtn(x, 'pin-'))}</div>
        </>
      )}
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
            {sec === 'hobbies' && s.hasConvoDraft(sid) ? <span className="saved fail">יש שיחה שעוד לא נוספה לתיק</span> : <SaveStatus />}
            <nav className="pager" aria-label="מעבר בין פרקים">
              {prev && <button className="pager-prev" aria-label={`לפרק הקודם: ${SECTIONS[prev].title}`} onClick={() => go(prev)}><Icon name="right" />הקודם</button>}
              {next && <button className="pager-next" onClick={() => go(next)}><span><small>הפרק הבא</small>{SECTIONS[next].title}</span><Icon name="left" /></button>}
            </nav>
            <button className="pager-student" onClick={() => s.openStudent(nextSid)}><Icon name="person" /><span><small>התלמיד/ה הבא/ה</small>{STUDENTS[nextSid].first} {STUDENTS[nextSid].last}</span></button>
          </div>
        </section>
      </div>
      {menu && (
        <Drawer up label="פרקי התיק" onClose={() => setMenu(false)} title={`${st.first} ${st.last}`} sub={`${p.done} / ${p.total} פרקים למילוי עכשיו`}>
          <nav className="snav" aria-label="פרקי התיק">{list}</nav>
        </Drawer>
      )}
    </div>
  );
}

