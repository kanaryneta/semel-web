import { useRef, useState, type ReactNode } from 'react';
import { FIELDS, FIELD_LABEL, findHeader, guessField, rowsFrom, type FieldKey } from '../lib/mashov';
import { TFIELDS, TFIELD_LABEL, guessTeacherField, teacherRowsFrom, type TFieldKey } from '../lib/staffImport';
import { fmtDate } from '../lib/util';
import { useStore, type Store } from '../store';

/** A sheet of the uploaded file: its name and its cells. */
interface Sheet { name: string; grid: unknown[][] }
type Map = (string | null)[];
/** The file as read, and the columns as she set them. */
interface Read { file: string; sheets: Sheet[]; sheet: number; header: number; map: Map; familyFirst: boolean }

/** One person in the preview: who, and what (her class, her roles); for an update, what changes. */
interface Line { key: string | number; name: string; sub: string; fields?: string[] }
/** An assignment the file would change, asked about before taking it in: `ask` says what, `yes` what ticking it does, `no` what happens without. */
interface Choice { key: string; ask: string; yes: string; no: string }
interface Result { added: Line[]; updated: Line[]; same: number; problems: { line: number; name: string; why: string }[]; newClasses?: string[]; choices?: Choice[] }

/** What differs between taking in students and taking in teachers. */
interface Kind {
  id: string;
  title: string;
  intro: string;
  /** "תלמידים", "מורים" */
  many: string;
  newMany: string;
  fields: string[];
  label: Record<string, string>;
  guess: (h: unknown) => string | null;
  /** why the columns aren't enough yet, or null */
  missing: (has: (f: string) => boolean) => string | null;
  /** a note under the columns */
  hint: (has: (f: string) => boolean) => string | null;
  run: (s: Store, grid: unknown[][], header: number, map: Map, familyFirst: boolean, save: boolean, replace: Set<string>) => Promise<Result | string>;
  info: (s: Store) => string | null;
  after: (r: Result) => string[];
}

const KINDS: Record<'students' | 'teachers', Kind> = {
  students: {
    id: 'mashov-import',
    title: 'קליטת תלמידים ממשוב',
    intro: 'מייצאים ממשוב לאקסל דוח של תלמידים (רשימת תלמידים, פרטי הורים או נוכחות) ומעלים אותו כאן. התלמידים מזוהים לפי תעודת הזהות: '
      + 'מי שכבר במערכת מתעדכן/ת, ומי שעוד לא נוסף/ה לכיתה שלו/ה. נקלטים רק הפרטים שיש בקובץ, ותלמיד/ה שלא מופיע/ה בקובץ נשאר/ת כמו שהיה/תה. '
      + 'לפני הקליטה רואים בדיוק מה ישתנה.',
    many: 'תלמידים',
    newMany: 'תלמידים חדשים יתווספו לכיתות שלהם',
    fields: FIELDS,
    label: FIELD_LABEL,
    guess: guessField,
    missing: (has) => (has('id') || has('first') || has('last') || has('full') ? null : 'צריך לפחות עמודה של תעודת זהות או של שם.'),
    hint: (has) => (has('id') ? null
      : `אין עמודה של תעודת זהות. אפשר לעדכן תלמידים שכבר במערכת לפי השם${has('cls') || has('grade') ? ' והכיתה' : ''}, אבל תלמידים חדשים נקלטים רק עם תעודת זהות.`),
    run: async (s, grid, header, map, familyFirst, save) => {
      const rows = rowsFrom(grid, header, map as (FieldKey | null)[], familyFirst);
      if (!rows.length) return 'לא נמצאו שורות של תלמידים מתחת לשורת הכותרות.';
      const r = await s.importPupils(rows, save);
      if (typeof r === 'string') return r;
      return {
        ...r,
        added: r.added.map((p) => ({ key: p.sid, name: p.name, sub: p.cls })),
        updated: r.updated.map((p) => ({ key: p.sid, name: p.name, sub: p.cls, fields: p.fields })),
      };
    },
    info: (s) => { const i = s.pupilsInfo; return i.n ? `פרטים ממשוב יש כבר ל-${i.n} תלמידים. הקליטה האחרונה: ${fmtDate(i.last)}.` : null; },
    after: (r) => [
      ...(r.added.length ? ['תלמידים חדשים מופיעים ברשימות הכיתה. כדי שיהיה להם תיק סמ״ל, מוסיפים אותם ב״רשימת תיקי סמ״ל״.'] : []),
      ...(r.newClasses?.length ? [`נוספו כיתות: ${r.newClasses.join(', ')}. משבצים בהן מורים כאן למטה.`] : []),
    ],
  },
  teachers: {
    id: 'staff-import',
    title: 'קליטת מורים מאקסל',
    intro: 'מעלים קובץ אקסל של צוות בית הספר (מייצוא ממשוב או רשימה של בית הספר): תעודת זהות, שם, תפקיד, טלפון, דוא״ל, ואם יש, הכיתה שהמורה מחנך/ת. '
      + 'המורים מזוהים לפי תעודת הזהות: מורה חדש/ה נוסף/ה למאגר המורים, ומי שכבר במערכת שומר/ת על השם ועל השיבוצים שלו/ה. '
      + 'הקובץ רק מוסיף תפקידים ומעדכן טלפון ודוא״ל, ואף אחד לא נמחק. לפני הקליטה רואים בדיוק מה ישתנה.',
    many: 'מורים',
    newMany: 'מורים חדשים יתווספו למאגר המורים',
    fields: TFIELDS,
    label: TFIELD_LABEL,
    guess: guessTeacherField,
    missing: (has) => (has('tz') ? null : 'צריך עמודה של תעודת זהות: איתה המורים נכנסים למערכת.'),
    hint: (has) => (has('roles') ? null : 'אין עמודה של תפקיד. מורים חדשים ייקלטו כ״מורה״ (ומי שיש לו/ה כיתת חינוך בקובץ, כמחנך/ת), ואפשר לשנות אחר כך.'),
    run: async (s, grid, header, map, familyFirst, save, replace) => {
      const rows = teacherRowsFrom(grid, header, map as (TFieldKey | null)[], familyFirst);
      if (!rows.length) return 'לא נמצאו שורות של מורים מתחת לשורת הכותרות.';
      const r = s.importTeachers(rows, save, replace);
      if (typeof r === 'string') return r;
      return {
        ...r,
        choices: r.conflicts.map((c) => (c.kind === 'taken'
          ? { key: c.key, ask: `שורה ${c.line}, ${c.name}: בכיתה ${c.cls} כבר משובץ/ת ${c.other} כמחנך/ת.`, yes: `להחליף את ${c.other} ב${c.name}`, no: `${c.name} ייקלט/תיקלט בלי השיבוץ ל${c.cls}, ו${c.other} נשאר/ת.` }
          : { key: c.key, ask: `שורה ${c.line}, ${c.name}: כבר מחנך/ת של ${c.other}, ובקובץ ${c.cls}.`, yes: `להעביר ל${c.cls} (${c.other} תישאר בלי מחנך/ת)`, no: `${c.name} נשאר/ת מחנך/ת של ${c.other}, בלי ${c.cls}.` })),
        added: r.added.map((p) => ({ key: p.tz, name: p.name, sub: p.sub })),
        updated: r.updated.map((p) => ({ key: p.tz, name: p.name, sub: p.sub, fields: p.fields })),
      };
    },
    info: (s) => `במאגר המורים יש עכשיו ${s.data.users.length} אנשי צוות.`,
    after: (r) => (r.added.length
      ? ['המורים החדשים במאגר המורים, ואפשר לשבץ אותם בכיתות. כדי להיכנס, כל אחד/ת צריך/ה סיסמה זמנית ממך (״איפוס סיסמה״).']
      : []),
  },
};

const ACCEPT = '.xlsx,.xls,.csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv';
const cellText = (c: unknown) => (c instanceof Date ? fmtDate(c) : String(c ?? '').trim());

/** Reads every sheet of an Excel or CSV file into cells. A CSV saved by a Hebrew Excel (not UTF-8) is read as Hebrew too. */
async function readFile(f: File): Promise<Sheet[]> {
  const XLSX = await import('xlsx');
  const buf = await f.arrayBuffer();
  let wb;
  if (/\.csv$/i.test(f.name)) {
    let txt: string;
    try { txt = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { txt = new TextDecoder('windows-1255').decode(buf); }
    wb = XLSX.read(txt.replace(/^﻿/, ''), { type: 'string', cellDates: true, raw: false });
  } else {
    wb = XLSX.read(buf, { type: 'array', cellDates: true });
  }
  return wb.SheetNames.map((name) => ({
    name,
    grid: XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name], { header: 1, raw: true, defval: '', blankrows: true }),
  }));
}

/** The sheet's header row and columns: the first sheet that has one. */
function firstWithHeader(sheets: Sheet[], guess: Kind['guess']): Pick<Read, 'sheet' | 'header' | 'map'> {
  for (let k = 0; k < sheets.length; k++) {
    const h = findHeader(sheets[k].grid, guess);
    if (h) return { sheet: k, header: h.row, map: h.map };
  }
  return { sheet: 0, header: 0, map: (sheets[0]?.grid[0] ?? []).map(() => null) };
}

/**
 * The inclusion coordinator uploads an Excel file: students exported from Mashov, or the school's staff.
 * Choose the file → check which column is which → see what would change → take it in.
 */
export function ExcelImport({ kind: which, onClose }: { kind: 'students' | 'teachers'; onClose: () => void }) {
  const kind = KINDS[which];
  const s = useStore();
  const pick = useRef<HTMLInputElement>(null);
  const [read, setRead] = useState<Read | null>(null);
  const [plan, setPlan] = useState<Result | null>(null);
  const [done, setDone] = useState<Result | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  /** the assignments she chose to change (replace a homeroom teacher, move a teacher) */
  const [replace, setReplace] = useState<Set<string>>(new Set());
  const info = kind.info(s);

  const open = async (f: File | undefined) => {
    if (!f) return;
    setErr(''); setPlan(null); setDone(null); setReplace(new Set());
    if (f.size > 15 * 1024 * 1024) { setErr('הקובץ גדול מדי (עד 15 MB).'); return; }
    if (!/\.(xlsx|xls|csv)$/i.test(f.name)) { setErr('צריך קובץ אקסל (xlsx או xls) או CSV.'); return; }
    setBusy(true);
    try {
      const sheets = (await readFile(f)).filter((sh) => sh.grid.length);
      if (!sheets.length) { setErr('הקובץ ריק.'); return; }
      setRead({ file: f.name, sheets, familyFirst: true, ...firstWithHeader(sheets, kind.guess) });
    } catch {
      setErr('לא הצלחנו לקרוא את הקובץ. שמרו אותו מחדש באקסל כ-xlsx ונסו שוב.');
    } finally { setBusy(false); }
  };

  const check = async (save: boolean, chosen = replace) => {
    if (!read) return;
    setBusy(true); setErr('');
    const r = await kind.run(s, read.sheets[read.sheet].grid, read.header, read.map, read.familyFirst, save, chosen);
    setBusy(false);
    if (typeof r === 'string') { setErr(r); return; }
    if (save) { setDone(r); setPlan(null); setRead(null); } else setPlan(r);
  };

  return (
    <section className="card stack" id={kind.id} aria-label={kind.title}>
      <div className="stack" style={{ gap: '.1rem' }}>
        <div className="spread"><h2>{kind.title}</h2><button className="btn sm quiet" onClick={onClose}>סגירה</button></div>
        <p className="small muted">{kind.intro}</p>
        {info && <p className="small">{info}</p>}
      </div>

      {done && <Done kind={kind} r={done} />}

      {!read && (
        <div className={`dropzone${over ? ' over' : ''}`}
          onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setOver(true); } }}
          onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false); }}
          onDrop={(e) => { e.preventDefault(); setOver(false); void open(e.dataTransfer.files[0]); }}>
          <div className="stack" style={{ gap: '.15rem' }}>
            <b>{over ? 'אפשר לשחרר כאן' : busy ? 'קוראים את הקובץ…' : 'גוררים לכאן את קובץ האקסל'}</b>
            <span className="small muted">אקסל (xlsx, xls) או CSV</span>
          </div>
          <button className="btn primary" disabled={busy} onClick={() => pick.current?.click()}>{done ? 'העלאת קובץ נוסף' : 'בחירת קובץ מהמחשב'}</button>
          <input ref={pick} type="file" accept={ACCEPT} className="sr-only" tabIndex={-1}
            onChange={(e) => { void open(e.target.files?.[0]); e.target.value = ''; }} />
        </div>
      )}

      {read && !plan && <Columns kind={kind} read={read} setRead={setRead} busy={busy} onCheck={() => void check(false)} onOther={() => setRead(null)} />}
      {read && plan && (
        <Preview kind={kind} plan={plan} busy={busy} replace={replace}
          onReplace={(next) => { setReplace(next); void check(false, next); }}
          onSave={() => void check(true)} onBack={() => setPlan(null)} onOther={() => { setPlan(null); setRead(null); }} />
      )}
      {err && <p className="err" role="alert">{err}</p>}
    </section>
  );
}

/** Which column is which: the guess from the headers, and a menu on each column to correct it. */
function Columns({ kind, read, setRead, busy, onCheck, onOther }: {
  kind: Kind; read: Read; setRead: (r: Read) => void; busy: boolean; onCheck: () => void; onOther: () => void;
}) {
  const sheet = read.sheets[read.sheet];
  const headers = sheet.grid[read.header] ?? [];
  const sample = sheet.grid.slice(read.header + 1).find((r) => r?.some((c) => cellText(c))) ?? [];
  const has = (f: string) => read.map.includes(f);
  const set = (k: number, f: string | null) => setRead({ ...read, map: read.map.map((x, j) => (j === k ? f : x === f && f ? null : x)) });
  const width = Math.max(read.map.length, headers.length);
  const missing = kind.missing(has);
  const hint = kind.hint(has);
  return (
    <div className="stack">
      <div className="spread">
        <p><b>{read.file}</b>{read.sheets.length > 1 && ':'}</p>
        <button className="btn sm quiet" onClick={onOther}>קובץ אחר</button>
      </div>
      {read.sheets.length > 1 && (
        <label className="field">
          <span className="lbl">הגיליון</span>
          <select className="input" value={read.sheet} onChange={(e) => {
            const k = +e.target.value;
            const h = findHeader(read.sheets[k].grid, kind.guess);
            setRead({ ...read, sheet: k, header: h?.row ?? 0, map: h?.map ?? [] });
          }}>
            {read.sheets.map((sh, k) => <option key={k} value={k}>{sh.name}</option>)}
          </select>
        </label>
      )}
      <p className="small muted">
        זיהינו את העמודות לפי הכותרות שלהן (שורה <span className="num">{read.header + 1}</span> בגיליון). בדקו שכל עמודה מסומנת נכון, ותקנו בתפריט אם לא.
        עמודה שלא צריך: ״לא לקלוט״.
      </p>
      <div className="tbl-wrap">
        <table className="tbl fit">
          <thead><tr><th>העמודה בקובץ</th><th>דוגמה מהשורה הראשונה</th><th>מה יש בה</th></tr></thead>
          <tbody>
            {Array.from({ length: width }, (_, k) => {
              const h = cellText(headers[k]);
              const ex = cellText(sample[k]);
              if (!h && !ex) return null;
              return (
                <tr key={k}>
                  <td><b>{h || `עמודה ${k + 1}`}</b></td>
                  <td className="small"><bdi>{ex || '—'}</bdi></td>
                  <td>
                    <select className="input" aria-label={`מה יש בעמודה ${h || k + 1}`} value={read.map[k] ?? ''} onChange={(e) => set(k, e.target.value || null)}>
                      <option value="">לא לקלוט</option>
                      {kind.fields.map((f) => <option key={f} value={f}>{kind.label[f]}</option>)}
                    </select>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {has('full') && !has('first') && (
        <fieldset className="field">
          <legend className="lbl">בעמודת השם המלא, מה בא קודם?</legend>
          <div className="row">
            <label><input type="radio" checked={read.familyFirst} onChange={() => setRead({ ...read, familyFirst: true })} /> שם המשפחה (כהן דנה)</label>
            <label><input type="radio" checked={!read.familyFirst} onChange={() => setRead({ ...read, familyFirst: false })} /> השם הפרטי (דנה כהן)</label>
          </div>
        </fieldset>
      )}
      {hint && <p className="small note info">{hint}</p>}
      <div className="row">
        <button className="btn primary" disabled={busy || !!missing} onClick={onCheck}>{busy ? 'בודקים…' : 'בדיקה: מה ישתנה?'}</button>
        {missing && <span className="small muted">{missing}</span>}
      </div>
    </div>
  );
}

/** What would change, before taking it in. */
function Preview({ kind, plan, busy, replace, onReplace, onSave, onBack, onOther }: {
  kind: Kind; plan: Result; busy: boolean; replace: Set<string>; onReplace: (next: Set<string>) => void; onSave: () => void; onBack: () => void; onOther: () => void;
}) {
  const choices = plan.choices ?? [];
  const tick = (key: string, on: boolean) => { const next = new Set(replace); if (on) next.add(key); else next.delete(key); onReplace(next); };
  const any = plan.added.length + plan.updated.length;
  const list = (title: string, lines: Line[]): ReactNode => lines.length > 0 && (
    <details>
      <summary>{title} ({lines.length})</summary>
      <ul className="small">{lines.map((p) => <li key={p.key}>{p.name} · {p.sub}{p.fields ? `: ${p.fields.join(', ')}` : ''}</li>)}</ul>
    </details>
  );
  return (
    <div className="stack" role="status">
      {choices.length > 0 && (
        <div className="note alert stack" style={{ gap: '.6rem' }}>
          <b>{choices.length === 1 ? 'שיבוץ אחד צריך החלטה' : `${choices.length} שיבוצים צריכים החלטה`}</b>
          <span className="small">בקובץ יש מחנכים לכיתות שכבר יש בהן מחנך/ת, או מורים שכבר מחנכים כיתה אחרת. בלי סימון, השיבוץ הקיים נשאר.</span>
          {choices.length > 1 && (
            <div className="row">
              <button type="button" className="btn sm" disabled={busy} onClick={() => onReplace(new Set(choices.map((c) => c.key)))}>לסמן הכול</button>
              <button type="button" className="btn sm quiet" disabled={busy} onClick={() => onReplace(new Set())}>לבטל הכול</button>
            </div>
          )}
          <ul className="stack" style={{ gap: '.5rem', listStyle: 'none', padding: 0 }}>
            {choices.map((c) => (
              <li key={c.key} className="stack" style={{ gap: '.15rem' }}>
                <span>{c.ask}</span>
                <label><input type="checkbox" checked={replace.has(c.key)} disabled={busy} onChange={(e) => tick(c.key, e.target.checked)} /> {c.yes}</label>
                {!replace.has(c.key) && <span className="small muted">{c.no}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
      <h3>מה ישתנה</h3>
      <ul className="stack" style={{ gap: '.25rem' }}>
        <li><b className="num">{plan.added.length}</b> {kind.newMany}</li>
        <li><b className="num">{plan.updated.length}</b> {kind.many} שכבר במערכת יתעדכנו</li>
        <li><b className="num">{plan.same}</b> {kind.many} כבר מעודכנים, ולא ישתנו</li>
        {!!plan.newClasses?.length && <li>כיתות חדשות: <b>{plan.newClasses.join(', ')}</b> (צריך לשבץ בהן מורים)</li>}
        {plan.problems.length > 0 && <li style={{ color: 'var(--bad)' }}><b className="num">{plan.problems.length}</b> שורות לא ייקלטו (הסבר למטה)</li>}
      </ul>
      {list('החדשים', plan.added)}
      {list('מי שמתעדכן/ת', plan.updated)}
      {plan.problems.length > 0 && (
        <details open={!any}>
          <summary>שורות שלא ייקלטו ({plan.problems.length})</summary>
          <ul className="small">{plan.problems.map((p, k) => <li key={k}>שורה <span className="num">{p.line}</span>, {p.name}: {p.why}</li>)}</ul>
          <p className="small muted">אפשר לתקן אותן בקובץ ולהעלות אותו שוב. השורות התקינות נקלטות גם בלעדיהן.</p>
        </details>
      )}
      <div className="row">
        <button className="btn primary" disabled={busy || !any} onClick={onSave}>
          {busy ? 'קולטים…' : any ? `קליטה: ${[plan.added.length && `${plan.added.length} חדשים`, plan.updated.length && `${plan.updated.length} עדכונים`].filter(Boolean).join(' ו-')}` : 'אין מה לקלוט'}
        </button>
        <button className="btn" disabled={busy} onClick={onBack}>חזרה לעמודות</button>
        <button className="btn quiet" disabled={busy} onClick={onOther}>קובץ אחר</button>
      </div>
    </div>
  );
}

/** After taking it in: what happened, and what is left to do. */
function Done({ kind, r }: { kind: Kind; r: Result }) {
  return (
    <div className="note ok" role="status">
      <b>הקובץ נקלט.</b>
      <span>
        {r.added.length > 0 && <>נוספו <b className="num">{r.added.length}</b> {kind.many} חדשים. </>}
        {r.updated.length > 0 && <>עודכנו <b className="num">{r.updated.length}</b> {kind.many}. </>}
        {r.problems.length > 0 && <><span className="num">{r.problems.length}</span> שורות לא נקלטו. </>}
      </span>
      {kind.after(r).map((t) => <span key={t} className="small">{t}</span>)}
    </div>
  );
}
