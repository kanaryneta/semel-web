import type { DomainKey, FieldDef, FormSectionKey, FormValues, ListSectionKey, SectionKey, Student } from '../types';
import { DOMAINS, DOMAIN_ORDER, LATER, PARTS, PERIOD, SECTIONS, appliesTo, countsNow, isDomain, periodOf } from '../config/tik';
import { FORM, LISTS, parts } from '../config/forms';
import { STUDENTS } from '../config/demoSchool';
import { inFileOrder, isSkipped, visible } from '../lib/logic';
import { filled, fmtDate } from '../lib/util';
import { useStore } from '../store';
import { ConfirmDialog, Crumbs, Icon } from './common';
import { ByLine } from './sections/RatingSection';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { deliver, makeFile, warmUp, type FileKind } from '../lib/exportSheet';

/** A field's value as text for the printed file. */
function shown(f: FieldDef, v: FormValues, st: Student): string {
  if (f.src) return f.src(st);
  const x = v[f.k!];
  if (!filled(x)) return '';
  switch (f.type) {
    case 'date': return fmtDate(x!);
    case 'check': return 'כן';
    case 'rate': { const l = f.rate!.find((o) => o[0] === x)?.[1]; return l ? `${x} · ${l}` : x!; }
    case 'yn': return [x, v[`${f.k}_d`]].filter(filled).join('. ');
    default: return parts(x).map((o) => (o === 'אחר' && filled(v[`${f.k}_o`]) ? `אחר: ${v[`${f.k}_o`]}` : o)).join(' · ');
  }
}

/** A form page or a log entry as a two-column table. Empty optional fields are left out. */
function FormTable({ defs, v, st }: { defs: FieldDef[]; v: FormValues; st: Student }) {
  const rows = visible(defs, v, st).filter((f) => f.g || (f.k && f.type !== 'preset' && (f.req || f.src || filled(v[f.k]))));
  return (
    <div className="tbl-wrap">
      <table><tbody>
        {rows.map((f, i) => f.g
          ? <tr key={i}><th colSpan={2}>{f.g}</th></tr>
          : <tr key={i}><td style={{ width: '40%' }}>{f.l}</td><td style={{ whiteSpace: 'pre-line' }}>{shown(f, v, st) || '—'}</td></tr>)}
      </tbody></table>
    </div>
  );
}

/** A page with a coloured label on it: which kind of file it is. */
const FileIcon = ({ kind }: { kind: FileKind }) => (
  <svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true" focusable="false">
    <path d="M8 3h11l6 6v18a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" className="fi-page" />
    <path d="M19 3v6h6" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
    <rect x="3" y="15" width="25" height="10.5" rx="3" fill="currentColor" />
    <text x="15.5" y="23.2" textAnchor="middle" direction="ltr" fontFamily="Arial,sans-serif" fontWeight="700" fontSize="8.5" className="fi-text">{kind === 'pdf' ? 'PDF' : 'W'}</text>
  </svg>
);

/** Exporting the file: as Word or as PDF, and which chapters go into it. */
function SaveFile({ sheet, name, none, count, children }: { sheet: { current: HTMLElement | null }; name: string; none: boolean; count: string; children: ReactNode }) {
  const s = useStore();
  /** the chapter list, folded until asked for */
  const [pick, setPick] = useState(false);
  const [busy, setBusy] = useState<FileKind | null>(null);
  /** made, but the phone wants another tap before it opens its share window */
  const [ready, setReady] = useState<File | null>(null);
  useEffect(() => { warmUp(); }, []);
  const save = async (kind: FileKind) => {
    if (busy || !sheet.current) return;
    setBusy(kind);
    try {
      const file = await makeFile(kind, sheet.current, name);
      if ((await deliver(file)) === 'tap') setReady(file);
    } catch (e) {
      console.error('export', e);
      s.fail('לא הצלחנו להכין את הקובץ. בדקו את החיבור לאינטרנט ונסו שוב.');
    }
    setBusy(null);
  };
  const button = (kind: FileKind, label: string) => (
    <button className={`exp-btn ${kind}`} type="button" aria-label={`ייצוא לקובץ ${label}`} aria-busy={busy === kind} disabled={!!busy || none} onClick={() => void save(kind)}>
      <FileIcon kind={kind} /><span>{busy === kind ? 'רגע…' : label}</span><Icon name="download" size={20} />
    </button>
  );
  return (
    <section className="card export" aria-labelledby="export-title">
      <div className="spread">
        <h2 id="export-title">ייצוא לקובץ</h2>
        <button className="exp-pick num" type="button" aria-expanded={pick} aria-label={`בחירת פרקים לקובץ: ${count}`} onClick={() => setPick(!pick)}>{count} <span aria-hidden="true">{pick ? '▴' : '▾'}</span></button>
      </div>
      <div className="exp-btns">{button('word', 'Word')}{button('pdf', 'PDF')}</div>
      {none && <p className="small tone warn" role="status"><b>צריך לבחור לפחות פרק אחד.</b></p>}
      {pick && children}
      {ready && (
        <ConfirmDialog title="הקובץ מוכן" yes="שמירה או שיתוף" onYes={() => void deliver(ready)} onClose={() => setReady(null)}>
          <p>{ready.name}</p>
        </ConfirmDialog>
      )}
    </section>
  );
}

/** A tick for several chapters: half-ticked when only some of them are in. */
function PartTick({ on, some, label, onChange }: { on: boolean; some: boolean; label: string; onChange: () => void }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { if (ref.current) ref.current.indeterminate = some && !on; });
  return <input ref={ref} type="checkbox" checked={on} aria-label={label} onChange={onChange} />;
}

/** Which chapters are in the file. By parts, as in the student's page: a few lines, and the chapters of a part when it is opened. */
function Chapters({ secs, out, setOut }: { secs: SectionKey[]; out: Set<SectionKey>; setOut: (o: Set<SectionKey>) => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const n = secs.filter((x) => !out.has(x)).length;
  const put = (xs: SectionKey[], on: boolean) => { const o = new Set(out); xs.forEach((x) => (on ? o.delete(x) : o.add(x))); setOut(o); };
  const go = (x: SectionKey) => {
    const h = document.getElementById(`chapter-${x}`);
    h?.scrollIntoView({ block: 'start' });
    h?.focus({ preventScroll: true });
  };
  const row = (x: SectionKey) => {
    const on = !out.has(x);
    const { title, page } = SECTIONS[x];
    return (
      <li className="ch-row" key={x}>
        <label><input type="checkbox" checked={on} onChange={() => put([x], !on)} /><span>{title}</span>{page && <span className="small muted ch-page">עמ׳ {page}</span>}</label>
        <button className="ch-go" type="button" disabled={!on} aria-label={`מעבר לפרק: ${title}`} title="מעבר לפרק" onClick={() => go(x)}><Icon name="left" size={18} /></button>
      </li>
    );
  };
  // in the file's order; a part stands where its first chapter does
  const parts: { key: string; title: string; items: SectionKey[] }[] = [];
  for (const x of secs) {
    const p = PARTS.find((q) => q.has(x)) ?? (countsNow(x) ? { key: x, title: '' } : LATER);
    const was = parts.find((q) => q.key === p.key);
    if (was) was.items.push(x); else parts.push({ key: p.key, title: p.title, items: [x] });
  }
  parts.sort((a, b) => Number(a.key === LATER.key) - Number(b.key === LATER.key));
  const flat = secs.length <= 6;
  return (
    <ul className="ch-list">
      <li className="ch-row all">
        <label><PartTick on={n === secs.length} some={n > 0} label="כל הפרקים" onChange={() => put(secs, n !== secs.length)} /><b aria-hidden="true">כל הפרקים</b></label>
      </li>
      {flat ? secs.map(row) : parts.map(({ key, title, items }) => {
        if (items.length < 3) return items.map(row);
        const k = items.filter((x) => !out.has(x)).length;
        const is = open === key;
        return (
          <li className={`ch-part${is ? ' open' : ''}`} key={key}>
            <div className="ch-row">
              <label className="ch-tick"><PartTick on={k === items.length} some={k > 0} label={`${title}: כל הפרקים`} onChange={() => put(items, k !== items.length)} /></label>
              <button className="ch-open" type="button" aria-expanded={is} onClick={() => setOpen(is ? null : key)}>
                <b>{title}</b><span className="small muted num">{k === items.length ? `${k} פרקים` : `${k} מתוך ${items.length}`}</span><span className="chev" aria-hidden="true">{is ? '▴' : '▾'}</span>
              </button>
            </div>
            {is && <ul>{items.map(row)}</ul>}
          </li>
        );
      })}
    </ul>
  );
}

/** The whole file in the Ministry's order. Sections the teacher may not see stay hidden here too. */
export function PrintView() {
  const s = useStore();
  const sid = s.ui.sid;
  const st = STUDENTS[sid];
  const r = s.rec(sid);
  const seesPrivate = s.seesPrivate(sid);
  // the file's table covers two school years; ז׳ fills the first year's columns, later grades the second's
  const per = periodOf(st.cls);
  const [y1, y2] = per.prev ? [per.prev.split(' ')[0], per.grade] : [per.grade, 'ח׳'];
  const onFirstYear = !per.prev;
  const all = inFileOrder(Object.keys(SECTIONS) as SectionKey[]).filter((x) => appliesTo(x, st.cls));
  const hidden = all.filter((x) => !s.seesPage(sid, x));
  const mine = all.filter((x) => !hidden.includes(x));
  /** chapters left out of the page and of the file */
  const [out, setOut] = useState<Set<SectionKey>>(new Set());
  const chosen = mine.filter((x) => !out.has(x));
  const part = chosen.length < mine.length;
  const sheet = useRef<HTMLElement>(null);
  const fileName = `תיק סמל - ${st.first} ${st.last} - ${st.cls}${part ? ' - חלק מהפרקים' : ''}`;

  const domainTable = (d: DomainKey) => {
    const D = DOMAINS[d];
    // notes on the emotional page stay with the homeroom teacher and the counsellor
    const hideNotes = !seesPrivate && d === 'emotional';
    if (isSkipped(r, d)) return <p className="small">סומן בדף הפתיחה: ״{D.screen}״: כן. התחום נרשם כחוזק.</p>;
    return (
      <>
        <div className="tbl-wrap">
          <table className="t-rate">
            <thead><tr><th>ההיגד</th>{[y1, y2].flatMap((y) => [PERIOD.date, '31.5'].map((d2) => <th key={y + d2}>{y}<span className="sep"> · </span><span className="when">{d2}</span></th>))}<th>הערות</th></tr></thead>
            <tbody>
              {D.items.map((it, ii) => (
                <tr key={ii}>
                  <td>{it.t}</td>{onFirstYear
                    ? <><td className="c"><b>{r.cur[d]?.[ii] ?? ''}</b></td><td className="c" /><td className="c" /><td className="c" /></>
                    : <><td className="c">—</td><td className="c">{r.prev[d]?.[ii] ?? ''}</td><td className="c"><b>{r.cur[d]?.[ii] ?? ''}</b></td><td className="c" /></>}<td className="small">{hideNotes ? '' : r.notes[d]?.[ii] ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="small muted"><ByLine r={r} d={d} />{hideNotes && ' · ההערות בפרק הזה גלויות רק למחנך/ת וליועצת.'}</p>
      </>
    );
  };

  const body = (x: SectionKey) => {
    if (isDomain(x)) return domainTable(x);
    switch (SECTIONS[x].kind) {
      case 'form':
        return <FormTable defs={FORM[x as FormSectionKey]} v={r.form[x as FormSectionKey]} st={st} />;
      case 'list': {
        const L = LISTS[x as ListSectionKey];
        const es = r.lists[x as ListSectionKey];
        if (!es.length) return <p className="small">{r.none[x as ListSectionKey] ? L.none : '—'}</p>;
        return es.map((e) => (
          <div key={e.id} className="stack" style={{ gap: '.35rem' }}>
            <b>{L.title(e.v)}</b>
            <FormTable defs={L.fields} v={e.v} st={st} />
          </div>
        ));
      }
      case 'hobbies': {
        const hob = [(r.form.hobbies.tags ?? []).join(' · '), r.form.hobbies.text].filter(Boolean).join('. ');
        const convos = (title: string, list: { date: string; text: string }[]) => (
          <div className="tbl-wrap">
            <table className="t-talk">
              <thead><tr><th style={{ width: '8rem' }}>תאריך</th><th>{title}</th></tr></thead>
              <tbody>{list.length ? list.map((c, i) => <tr key={i}><td className="num">{fmtDate(c.date)}</td><td>{c.text}</td></tr>) : <tr><td>—</td><td /></tr>}</tbody>
            </table>
          </div>
        );
        return (
          <>
            <p>{hob || '—'}</p>
            {convos('תמצית שיחות אישיות עם התלמיד/ה', r.convos.student)}
            {convos('תמצית שיחות עם ההורים', r.convos.parents)}
          </>
        );
      }
      case 'opening':
        return (
          <div className="tbl-wrap">
            <table><tbody>
              {DOMAIN_ORDER.map((d) => (
                <tr key={d}><td>{DOMAINS[d].screen}</td><td className="c">{r.opening[d] === true ? 'כן' : r.opening[d] === false ? 'לא' : ''}</td><td className="small muted">עמ׳ {DOMAINS[d].page}</td></tr>
              ))}
            </tbody></table>
          </div>
        );
      default:
        return (
          <div className="tbl-wrap">
            <table>
              <thead><tr><th /><th>חוזקות ותחומים שבהם לא נמצא קושי</th><th>תחומים לחיזוק</th></tr></thead>
              <tbody>
                <tr><th>מחצית א׳</th><td style={{ whiteSpace: 'pre-line' }}>{r.strengths.s || '—'}</td><td style={{ whiteSpace: 'pre-line' }}>{r.strengths.w || '—'}</td></tr>
                <tr><th>מחצית ב׳</th><td /><td /></tr>
              </tbody>
            </table>
          </div>
        );
    }
  };

  return (
    <div className="stack" style={{ gap: '1.25rem' }}>
      {s.fills
        ? <Crumbs last="התיק המלא" mid={<button onClick={() => s.openStudent(sid)}>{st.first} {st.last}</button>} />
        : <Crumbs last={`${st.first} ${st.last} · התיק המלא`} />}
      <h1>התיק המלא</h1>
      <SaveFile sheet={sheet} name={fileName} none={!chosen.length}
        count={part ? `${chosen.length} מתוך ${mine.length} פרקים` : `${mine.length} פרקים`}>
        <Chapters secs={mine} out={out} setOut={setOut} />
      </SaveFile>
      <article className="sheet" ref={sheet}>
        <h2>תיק סמ״ל: סיכום, מעקב, למידה</h2>
        <div className="tbl-wrap">
          <table className="t-head"><tbody>
            <tr><th>שם התלמיד/ה</th><td>{st.first} {st.last}</td><th>ת״ז</th><td className="num">{st.id}</td></tr>
            <tr><th>כיתה</th><td>{st.cls}</td><th>מחנך/ת</th><td>{s.homeroomOf(st.cls)}</td></tr>
            <tr><th>תאריך לידה</th><td className="num">{st.birth}</td><th>ארץ לידה</th><td>{st.country}</td></tr>
          </tbody></table>
        </div>
        {hidden.length > 0 && (s.ownPagesOnly
          ? <div className="locked">מוצגים רק הפרקים שבאחריותך. שאר התיק מוסתר, כי אין לך הרשאה לצפות בו.</div>
          : <div className="locked">מוסתרים, כי אין לך הרשאה לצפות בהם: {hidden.map((x) => SECTIONS[x].title).join(' · ')}.</div>
        )}
        {part && <p className="small muted">חלק מהתיק: {chosen.length} מתוך {mine.length} פרקים.</p>}
        {chosen.map((x) => (
          <section key={x} className="stack" style={{ gap: '.5rem' }}>
            <h3 id={`chapter-${x}`} tabIndex={-1}>{SECTIONS[x].title}{SECTIONS[x].page && <span className="small muted"> · עמ׳ {SECTIONS[x].page}</span>}</h3>
            {body(x)}
          </section>
        ))}
      </article>
    </div>
  );
}
