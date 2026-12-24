import { useMemo, useState } from 'react';
import { DECISIONS, GRADES, YEARS, type ArchivedFile, type Grade } from '../config/archive';
import { DOMAINS, DOMAIN_ORDER } from '../config/tik';
import { SERVER } from '../lib/remote';
import { fmtDate } from '../lib/util';
import { useStore } from '../store';
import { Slide } from './Slide';
import type { DomainKey } from '../types';

/** Every filter on the page; an empty string is "all". */
interface Filters {
  q: string;
  grad: string;
  year: string;
  cls: string;
  teacher: string;
  weak: string;
  diagnosis: string;
  decision: string;
  city: string;
  birth: string;
  gender: string;
}
const NONE: Filters = { q: '', grad: '', year: '', cls: '', teacher: '', weak: '', diagnosis: '', decision: '', city: '', birth: '', gender: '' };
const LABEL: Record<Exclude<keyof Filters, 'q'>, string> = {
  grad: 'מחזור', year: 'שנת לימודים', cls: 'כיתה', teacher: 'מחנך/ת', weak: 'תחום לחיזוק', diagnosis: 'אבחון',
  decision: 'החלטה בסוף ט׳', city: 'יישוב', birth: 'שנת לידה', gender: 'מין',
};
const ANY_DIAGNOSIS = 'יש אבחון (כל סוג)';
const NO_DIAGNOSIS = 'אין אבחון';
const PAGE = 20;

const fullName = (f: ArchivedFile) => `${f.first} ${f.last}`;
const uniq = (xs: string[]) => [...new Set(xs)];
const byHe = (a: string, b: string) => a.localeCompare(b, 'he');
/** ז׳1 … ט׳4, by grade and then number */
const byCls = (a: string, b: string) => GRADES.indexOf(a.slice(0, 2) as Grade) - GRADES.indexOf(b.slice(0, 2) as Grade) || a.localeCompare(b);

/** Does the file match? Year, class and homeroom teacher must hold in the same year (e.g. "ח׳2 in תשפ״ד"). */
function matches(f: ArchivedFile, x: Filters): boolean {
  const q = x.q.trim();
  if (q) {
    if (/^\d+$/.test(q)) { if (!f.id.includes(q)) return false; }
    else if (!q.split(/\s+/).every((w) => fullName(f).includes(w))) return false;
  }
  if (x.grad && f.grad !== x.grad) return false;
  if ((x.year || x.cls || x.teacher) && !f.years.some((y) => (!x.year || y.year === x.year) && (!x.cls || y.cls === x.cls) && (!x.teacher || y.homeroom === x.teacher))) return false;
  if (x.weak && !f.weak.includes(x.weak as DomainKey)) return false;
  if (x.diagnosis === ANY_DIAGNOSIS ? !f.diagnosis : x.diagnosis === NO_DIAGNOSIS ? !!f.diagnosis : x.diagnosis && f.diagnosis !== x.diagnosis) return false;
  if (x.decision && f.decision !== x.decision) return false;
  if (x.city && f.city !== x.city) return false;
  if (x.birth && !f.birth.endsWith(x.birth)) return false;
  if (x.gender && f.gender !== x.gender) return false;
  return true;
}

/**
 * The archive: the Semel files of students who finished ט׳. Read only.
 * Search by name or ID, and filter by cohort, school year, class, homeroom teacher and what is in the file.
 */
export function ArchiveView() {
  const s = useStore();
  const all = s.archiveFiles();
  const whole = s.seesWholeArchive;
  const [f, setF] = useState<Filters>(NONE);
  const [sort, setSort] = useState<'grad' | 'name'>('grad');
  const [n, setN] = useState(PAGE);
  const [open, setOpen] = useState<string | null>(null);
  const set = (p: Partial<Filters>) => { setF((x) => ({ ...x, ...p })); setN(PAGE); };

  // the options come from the files this user may see
  const opts = useMemo(() => {
    const rows = all.flatMap((a) => a.years);
    return {
      grad: YEARS.filter((c) => all.some((a) => a.grad === c)).reverse(),
      year: YEARS.filter((y) => rows.some((r) => r.year === y)).reverse(),
      cls: uniq(rows.map((r) => r.cls)).sort(byCls),
      teacher: uniq(rows.map((r) => r.homeroom)).sort(byHe),
      weak: DOMAIN_ORDER.filter((d) => all.some((a) => a.weak.includes(d))).map((d) => [d, DOMAINS[d].title] as [string, string]),
      diagnosis: [ANY_DIAGNOSIS, ...uniq(all.flatMap((a) => (a.diagnosis ? [a.diagnosis] : []))).sort(byHe), NO_DIAGNOSIS],
      decision: [...DECISIONS.filter((d) => all.some((a) => a.decision === d)), ...uniq(all.map((a) => a.decision)).filter((d) => !DECISIONS.includes(d))],
      city: uniq(all.map((a) => a.city)).sort(byHe),
      birth: uniq(all.map((a) => a.birth.slice(-4))).sort().reverse(),
      gender: ['בת', 'בן'],
    };
  }, [all]);

  const found = all.filter((a) => matches(a, f)).sort((a, b) =>
    sort === 'name'
      ? byHe(fullName(a), fullName(b))
      : YEARS.indexOf(b.grad) - YEARS.indexOf(a.grad) || byHe(fullName(a), fullName(b)));
  const active = (Object.keys(LABEL) as (keyof typeof LABEL)[]).filter((k) => f[k]);
  const shownValue = (k: keyof typeof LABEL) => (k === 'weak' ? DOMAINS[f.weak as DomainKey].title : f[k]);
  const moreOpen = (['weak', 'diagnosis', 'decision', 'city', 'birth', 'gender'] as const).some((k) => f[k]);

  if (!all.length) {
    return (
      <div className="stack" style={{ gap: '1.5rem' }}>
        <h1>ארכיון תיקי סמ״ל</h1>
        <p className="muted">עדיין אין בארכיון תיקים של תלמידים שהיית המחנך/ת שלהם. בסוף כיתה ט׳ התיקים של הכיתה שלך יעברו לכאן.</p>
      </div>
    );
  }

  const sel = (k: keyof typeof LABEL, options: (string | [string, string])[], allLabel: string) => (
    <div className="field">
      <label htmlFor={`af-${k}`}>{LABEL[k]}</label>
      <select id={`af-${k}`} className="input" value={f[k]} onChange={(e) => set({ [k]: e.target.value })}>
        <option value="">{allLabel}</option>
        {options.map((o) => { const [v, l] = typeof o === 'string' ? [o, o] : o; return <option key={v} value={v}>{l}</option>; })}
      </select>
    </div>
  );

  return (
    <div className="stack" style={{ gap: '1.5rem' }}>
      <div className="stack" style={{ gap: '.4rem' }}>
        <h1>ארכיון תיקי סמ״ל</h1>
        <p className="muted">
          תיק סמ״ל מלווה את התלמיד/ה שלוש שנים, בכיתות ז׳, ח׳ ו-ט׳. בסוף כיתה ט׳ (30.6) התיק נסגר ועובר לכאן, לקריאה בלבד.{' '}
          {whole
            ? <>בארכיון <span className="num">{all.length}</span> תיקים של {opts.grad.length} מחזורים.</>
            : <>כאן מופיעים <span className="num">{all.length}</span> התיקים של תלמידים שהיית המחנך/ת שלהם.</>}
          {SERVER && ' כל פתיחה של תיק נרשמת ביומן הגישה.'}
        </p>
      </div>

      <div className="card stack afilters" role="search" aria-label="חיפוש בארכיון">
        <div className="field">
          <label htmlFor="af-q">שם התלמיד/ה או ת״ז</label>
          <input id="af-q" className="input" type="search" placeholder="למשל: נועה כהן, או 3210" value={f.q} onChange={(e) => set({ q: e.target.value })} />
        </div>
        <div className="field">
          <span className="lbl" id="af-grad-l">מחזור <span className="small muted">(השנה שבה סיימו את ט׳)</span></span>
          <Slide className="tabs" role="group" aria-labelledby="af-grad-l">
            <button aria-pressed={!f.grad} onClick={() => set({ grad: '' })}>כל המחזורים</button>
            {opts.grad.map((c) => <button key={c} aria-pressed={f.grad === c} onClick={() => set({ grad: f.grad === c ? '' : c })}>{c}</button>)}
          </Slide>
        </div>
        <div className="agrid">
          {sel('year', opts.year, 'כל השנים')}
          {sel('cls', opts.cls, 'כל הכיתות')}
          {whole && sel('teacher', opts.teacher, 'כל המחנכים')}
        </div>
        {(f.year || f.cls || f.teacher) && (
          <p className="small muted">שנת הלימודים, הכיתה והמחנך/ת נבדקים יחד: למשל ״ח׳2״ ו״תשפ״ד״ מוצאים את מי שלמד/ה בח׳2 בשנת תשפ״ד.</p>
        )}
        <details className="more" open={moreOpen || undefined}>
          <summary>סינון לפי מה שבתיק ופרטים נוספים</summary>
          <div className="agrid">
            {sel('weak', opts.weak, 'כל התחומים')}
            {sel('diagnosis', opts.diagnosis, 'הכול')}
            {sel('decision', opts.decision, 'כל ההחלטות')}
            {sel('city', opts.city, 'כל היישובים')}
            {sel('birth', opts.birth, 'כל השנים')}
            {sel('gender', opts.gender, 'בנים ובנות')}
          </div>
        </details>
        {(active.length > 0 || f.q) && (
          <div className="row afchips">
            {f.q && <button className="fchip" onClick={() => set({ q: '' })} aria-label={`הסרת החיפוש ${f.q}`}>חיפוש: {f.q} <span aria-hidden="true">✕</span></button>}
            {active.map((k) => (
              <button key={k} className="fchip" onClick={() => set({ [k]: '' })} aria-label={`הסרת הסינון ${LABEL[k]}`}>
                {LABEL[k]}: {shownValue(k)} <span aria-hidden="true">✕</span>
              </button>
            ))}
            <button className="btn sm link" onClick={() => set(NONE)}>ניקוי הכול</button>
          </div>
        )}
      </div>

      <section className="stack" aria-label="תוצאות">
        <div className="spread">
          <h2 aria-live="polite">{found.length === 1 ? 'נמצא תיק אחד' : found.length ? <>נמצאו <span className="num">{found.length}</span> תיקים</> : 'לא נמצאו תיקים'}</h2>
          {found.length > 1 && (
            <div className="row small">
              <label htmlFor="af-sort" className="muted">סידור:</label>
              <select id="af-sort" className="input sm" value={sort} onChange={(e) => setSort(e.target.value as 'grad' | 'name')}>
                <option value="grad">לפי מחזור, מהחדש לישן</option>
                <option value="name">לפי שם</option>
              </select>
            </div>
          )}
        </div>
        {!found.length ? (
          <p className="muted">נסו לחפש רק לפי חלק מהשם, או להסיר חלק מהסינונים.</p>
        ) : (
          <div className="entries">
            {found.slice(0, n).map((a) => <ArchiveEntry key={a.key} a={a} open={open === a.key} onToggle={() => { if (open !== a.key) s.logView(`archive:${a.key}`); setOpen(open === a.key ? null : a.key); }} />)}
          </div>
        )}
        {found.length > n && (
          <button className="btn quiet" style={{ alignSelf: 'center' }} onClick={() => setN(n + PAGE)}>
            הצגת עוד <span className="num">{Math.min(PAGE, found.length - n)}</span> (מוצגים <span className="num">{n}</span> מתוך <span className="num">{found.length}</span>)
          </button>
        )}
      </section>
    </div>
  );
}

/** One closed file: a line in the list, and its summary when opened. */
function ArchiveEntry({ a, open, onToggle }: { a: ArchivedFile; open: boolean; onToggle: () => void }) {
  const s = useStore();
  const path = a.years.map((y) => y.cls).join(' ‹ ');
  const id = `ae-${a.key}`;
  return (
    <div className={`entry${open ? ' open' : ''}`}>
      <button className="entry-head" aria-expanded={open} aria-controls={id} onClick={onToggle}>
        <span className="avatar" aria-hidden="true">{a.first[0]}{a.last[0]}</span>
        <span className="entry-title">
          <b>{a.first} {a.last}</b>
          <span className="small muted num">ת״ז {a.id} · מחזור {a.grad} · {path}</span>
        </span>
        <span className="aweak">
          {a.weak.slice(0, 2).map((d) => <span key={d} className="chip bad">{DOMAINS[d].title}</span>)}
          {a.weak.length > 2 && <span className="chip empty num">+{a.weak.length - 2}</span>}
        </span>
        <span className="chev" aria-hidden="true">{open ? '▴' : '▾'}</span>
      </button>
      {open && (
        <div className="entry-body stack" id={id}>
          <div className="facts">
            <span>תאריך לידה <b className="num">{a.birth}</b></span>
            <span>{a.gender === 'בת' ? 'תלמידה' : a.gender === 'בן' ? 'תלמיד' : 'תלמיד/ה'}</span>
            <span>יישוב <b>{a.city}</b></span>
            <span>המשך לימודים <b>{a.next}</b></span>
          </div>
          <div className="tbl-wrap">
            <table className="tbl fit">
              <thead><tr><th>שנת לימודים</th><th>שכבה</th><th>כיתה</th><th>מחנך/ת</th></tr></thead>
              <tbody>
                {a.years.map((y) => <tr key={y.year}><td>{y.year}</td><td>{y.grade}</td><td>{y.cls}</td><td>{y.homeroom}</td></tr>)}
              </tbody>
            </table>
          </div>
          {a.years.length < 3 && <p className="small muted">הצטרף/ה לחטיבה בכיתה {a.years[0].grade}, והתיק נפתח אז.</p>}
          <div className="two">
            <div className="stack" style={{ gap: '.4rem' }}>
              <b>חוזקות</b>
              <div className="tags">{a.strong.map((d) => <span key={d} className="chip done">{DOMAINS[d].title}</span>)}</div>
            </div>
            <div className="stack" style={{ gap: '.4rem' }}>
              <b>תחומים לחיזוק</b>
              <div className="tags">{a.weak.map((d) => <span key={d} className="chip bad">{DOMAINS[d].title}</span>)}</div>
            </div>
          </div>
          <div className="facts">
            <span>אבחון <b>{a.diagnosis ?? 'אין'}</b></span>
            <span>התערבויות מתועדות <b className="num">{a.interventions}</b></span>
            <span>קבצים ועדויות <b className="num">{a.files}</b></span>
            <span>יועץ/ת <b>{a.counsellor}</b></span>
            <span>מת״לית <b>{a.matal}</b></span>
          </div>
          <div className="note info">
            <span><b>ההחלטה בסוף ט׳:</b> {a.decision}</span>
          </div>
          <div className="spread">
            <span className="small muted">התיק נסגר והועבר לארכיון ב-<span className="num">{fmtDate(a.closed)}</span> · לקריאה בלבד</span>
            <button className="btn sm" onClick={() => s.toast('בגרסה האמיתית נפתח כאן התיק המלא כפי שנסגר בסוף ט׳ (PDF).', { tone: 'info' })}>פתיחת התיק המלא</button>
          </div>
        </div>
      )}
    </div>
  );
}
