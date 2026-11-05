import type { SectionKey } from '../types';
import { DOT, SECTIONS, STATUS_LABEL, isDomain } from '../config/tik';
import { STUDENTS } from '../config/demoSchool';
import { pctOf } from '../lib/util';
import { useStore } from '../store';
import { Avatar, Bar, Crumbs, SaveStatus, StatusChip } from './common';
import { FormSection } from './sections/FormSection';
import { HobbiesSection } from './sections/HobbiesSection';
import { OpeningSection } from './sections/OpeningSection';
import { RatingSection } from './sections/RatingSection';
import { StrengthsSection } from './sections/StrengthsSection';

function SectionBody({ sid, sec }: { sid: number; sec: SectionKey }) {
  if (isDomain(sec)) return <RatingSection sid={sid} d={sec} />;
  switch (sec) {
    case 'personal': case 'diagnoses': case 'tests': return <FormSection sid={sid} sec={sec} />;
    case 'hobbies': return <HobbiesSection sid={sid} />;
    case 'opening': return <OpeningSection sid={sid} />;
    case 'strengths': return <StrengthsSection sid={sid} />;
  }
}

export function StudentView() {
  const s = useStore();
  const sid = s.ui.sid;
  const st = STUDENTS[sid];
  const secs = s.secsFor(sid);
  const hat = s.hatFor(sid);
  // open on the first section that still needs work
  const sec = s.ui.sec && secs.includes(s.ui.sec)
    ? s.ui.sec
    : secs.find((x) => !['done', 'skipped'].includes(s.secState(sid, x))) ?? secs[0];
  const p = s.progress(sid);
  const next = secs[secs.indexOf(sec) + 1];
  const ids = s.curUnit().ids;
  const nextSid = ids[(ids.indexOf(sid) + 1) % ids.length];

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
          <div className="spread"><StatusChip status={p.status} /><span className="small muted num">{p.done} / {p.total} פרקים שלך</span></div>
          <Bar pct={pctOf(p.done, p.total)} />
          <button className="btn sm quiet" onClick={() => s.go('print')}>תצוגת התיק המלא</button>
        </div>
      </div>
      <div className="sgrid">
        <nav className="snav" aria-label="פרקי התיק">
          <div className="snav-title">הפרקים שלך</div>
          {secs.map((x) => {
            const ss = s.secState(sid, x);
            return (
              <button key={x} aria-current={sec === x ? 'true' : undefined} onClick={() => s.go('student', { sec: x })}>
                <span className={`dot ${ss}`} aria-label={STATUS_LABEL[ss]}>{DOT[ss]}</span>
                <span>{SECTIONS[x].title}</span><span className="pg">עמ׳ {SECTIONS[x].page}</span>
              </button>
            );
          })}
        </nav>
        <section className="card stack" style={{ gap: '1.25rem' }} aria-label={SECTIONS[sec].title}>
          <SectionBody key={`${sid}-${sec}`} sid={sid} sec={sec} />
          <div className="sec-foot">
            <SaveStatus />
            <div className="row">
              {next && <button className="btn primary" onClick={() => s.go('student', { sec: next })}>לפרק הבא: {SECTIONS[next].title} ←</button>}
              <button className={`btn ${next ? 'quiet' : 'primary'}`} onClick={() => s.openStudent(nextSid)}>לתלמיד/ה הבא/ה: {STUDENTS[nextSid].first} ←</button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
