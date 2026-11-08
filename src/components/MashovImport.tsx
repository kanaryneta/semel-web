import { useRef, useState } from 'react';
import { FIELDS, FIELD_LABEL, findHeader, rowsFrom, type ColumnMap, type FieldKey, type PlanSummary } from '../lib/mashov';
import { SERVER } from '../lib/remote';
import { fmtDate } from '../lib/util';
import { useStore } from '../store';

/** A sheet of the uploaded file: its name and its cells. */
interface Sheet { name: string; grid: unknown[][] }
/** The file as read, and the columns as she set them. */
interface Read { file: string; sheets: Sheet[]; sheet: number; header: number; map: ColumnMap; familyFirst: boolean }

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
function firstWithHeader(sheets: Sheet[]): Pick<Read, 'sheet' | 'header' | 'map'> {
  for (let k = 0; k < sheets.length; k++) {
    const h = findHeader(sheets[k].grid);
    if (h) return { sheet: k, header: h.row, map: h.map };
  }
  return { sheet: 0, header: 0, map: (sheets[0]?.grid[0] ?? []).map(() => null) };
}

/**
 * The inclusion coordinator uploads the Excel files exported from Mashov: the students' list, the parents' details, attendance.
 * Choose the file → check which column is which → see what would change → take it in.
 */
export function MashovImport({ onClose }: { onClose: () => void }) {
  const s = useStore();
  const pick = useRef<HTMLInputElement>(null);
  const [read, setRead] = useState<Read | null>(null);
  const [plan, setPlan] = useState<PlanSummary | null>(null);
  const [done, setDone] = useState<PlanSummary | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const info = s.pupilsInfo;

  const open = async (f: File | undefined) => {
    if (!f) return;
    setErr(''); setPlan(null); setDone(null);
    if (f.size > 15 * 1024 * 1024) { setErr('הקובץ גדול מדי (עד 15 MB).'); return; }
    if (!/\.(xlsx|xls|csv)$/i.test(f.name)) { setErr('צריך קובץ אקסל (xlsx או xls) או CSV, כמו שמשוב מייצא.'); return; }
    setBusy(true);
    try {
      const sheets = (await readFile(f)).filter((sh) => sh.grid.length);
      if (!sheets.length) { setErr('הקובץ ריק.'); return; }
      setRead({ file: f.name, sheets, familyFirst: true, ...firstWithHeader(sheets) });
    } catch {
      setErr('לא הצלחנו לקרוא את הקובץ. שמרו אותו מחדש באקסל כ-xlsx ונסו שוב.');
    } finally { setBusy(false); }
  };

  const rows = () => (read ? rowsFrom(read.sheets[read.sheet].grid, read.header, read.map, read.familyFirst) : []);
  const check = async (save: boolean) => {
    const rs = rows();
    if (!rs.length) { setErr('לא נמצאו שורות של תלמידים מתחת לשורת הכותרות.'); return; }
    setBusy(true); setErr('');
    const r = await s.importPupils(rs, save);
    setBusy(false);
    if (typeof r === 'string') { setErr(r); return; }
    if (save) { setDone(r); setPlan(null); setRead(null); } else setPlan(r);
  };

  const demo = !SERVER || s.demoServer;
  return (
    <section className="card stack" id="mashov-import" aria-label="קליטת תלמידים ממשוב">
      <div className="stack" style={{ gap: '.1rem' }}>
        <div className="spread"><h2>קליטת תלמידים ממשוב</h2><button className="btn sm quiet" onClick={onClose}>סגירה</button></div>
        <p className="small muted">
          מייצאים ממשוב לאקסל דוח של תלמידים (רשימת תלמידים, פרטי הורים או נוכחות) ומעלים אותו כאן. התלמידים מזוהים לפי תעודת הזהות:
          מי שכבר במערכת מתעדכן/ת, ומי שעוד לא נוסף/ה לכיתה שלו/ה. נקלטים רק הפרטים שיש בקובץ, ותלמיד/ה שלא מופיע/ה בקובץ נשאר/ת כמו שהיה/תה.
          לפני הקליטה רואים בדיוק מה ישתנה.
        </p>
        {info.n > 0 && <p className="small">פרטים ממשוב יש כבר ל-<b className="num">{info.n}</b> תלמידים. הקליטה האחרונה: {fmtDate(info.last)}.</p>}
      </div>
      {demo && (
        <div className="note alert" role="note">
          <b>זו עדיין מערכת הדגמה.</b>
          <span>
            לא מעלים כאן נתונים אמיתיים של תלמידים עד שהרשות מאשרת. לניסיון: קובץ עם שמות ומספרים מומצאים,
            כמו <a href="/mashov-sample.xlsx" download>הקובץ לדוגמה</a> (8 תלמידי ז׳ מומצאים, במבנה של ייצוא ממשוב).
          </span>
        </div>
      )}

      {done && <Done r={done} />}

      {!read && (
        <div className={`dropzone${over ? ' over' : ''}`}
          onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setOver(true); } }}
          onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false); }}
          onDrop={(e) => { e.preventDefault(); setOver(false); void open(e.dataTransfer.files[0]); }}>
          <div className="stack" style={{ gap: '.15rem' }}>
            <b>{over ? 'אפשר לשחרר כאן' : busy ? 'קוראים את הקובץ…' : 'גוררים לכאן את הקובץ ממשוב'}</b>
            <span className="small muted">אקסל (xlsx, xls) או CSV</span>
          </div>
          <button className="btn primary" disabled={busy} onClick={() => pick.current?.click()}>{done ? 'העלאת קובץ נוסף' : 'בחירת קובץ מהמחשב'}</button>
          <input ref={pick} type="file" accept={ACCEPT} className="sr-only" tabIndex={-1}
            onChange={(e) => { void open(e.target.files?.[0]); e.target.value = ''; }} />
        </div>
      )}

      {read && !plan && <Columns read={read} setRead={setRead} busy={busy} onCheck={() => void check(false)} onOther={() => setRead(null)} />}
      {read && plan && (
        <Preview plan={plan} busy={busy} onSave={() => void check(true)} onBack={() => setPlan(null)} onOther={() => { setPlan(null); setRead(null); }} />
      )}
      {err && <p className="err" role="alert">{err}</p>}
    </section>
  );
}

/** Which column is which: the guess from the headers, and a menu on each column to correct it. */
function Columns({ read, setRead, busy, onCheck, onOther }: {
  read: Read; setRead: (r: Read) => void; busy: boolean; onCheck: () => void; onOther: () => void;
}) {
  const sheet = read.sheets[read.sheet];
  const headers = sheet.grid[read.header] ?? [];
  const sample = sheet.grid.slice(read.header + 1).find((r) => r?.some((c) => cellText(c))) ?? [];
  const has = (f: FieldKey) => read.map.includes(f);
  const named = has('first') || has('last') || has('full');
  const set = (k: number, f: FieldKey | null) => setRead({ ...read, map: read.map.map((x, j) => (j === k ? f : x === f && f ? null : x)) });
  const width = Math.max(read.map.length, headers.length);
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
            const h = findHeader(read.sheets[k].grid);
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
                    <select className="input" aria-label={`מה יש בעמודה ${h || k + 1}`} value={read.map[k] ?? ''} onChange={(e) => set(k, (e.target.value || null) as FieldKey | null)}>
                      <option value="">לא לקלוט</option>
                      {FIELDS.map((f) => <option key={f} value={f}>{FIELD_LABEL[f]}</option>)}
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
      {!has('id') && (
        <p className="small note info">
          אין עמודה של תעודת זהות. אפשר לעדכן תלמידים שכבר במערכת לפי השם {has('cls') || has('grade') ? 'והכיתה' : ''}, אבל תלמידים חדשים נקלטים רק עם תעודת זהות.
        </p>
      )}
      <div className="row">
        <button className="btn primary" disabled={busy || (!has('id') && !named)} onClick={onCheck}>{busy ? 'בודקים…' : 'בדיקה: מה ישתנה?'}</button>
        {!has('id') && !named && <span className="small muted">צריך לפחות עמודה של תעודת זהות או של שם.</span>}
      </div>
    </div>
  );
}

const many = (n: number, one: string, more: string) => (n === 1 ? one : `${n} ${more}`);

/** What would change, before taking it in. */
function Preview({ plan, busy, onSave, onBack, onOther }: { plan: PlanSummary; busy: boolean; onSave: () => void; onBack: () => void; onOther: () => void }) {
  const any = plan.added.length + plan.updated.length;
  return (
    <div className="stack" role="status">
      <h3>מה ישתנה</h3>
      <ul className="stack" style={{ gap: '.25rem' }}>
        <li><b className="num">{plan.added.length}</b> תלמידים חדשים יתווספו לכיתות שלהם</li>
        <li><b className="num">{plan.updated.length}</b> תלמידים שכבר במערכת יתעדכנו</li>
        <li><b className="num">{plan.same}</b> תלמידים כבר מעודכנים, ולא ישתנו</li>
        {plan.newClasses.length > 0 && <li>כיתות חדשות: <b>{plan.newClasses.join(', ')}</b> (צריך לשבץ בהן מורים)</li>}
        {plan.problems.length > 0 && <li style={{ color: 'var(--bad)' }}><b className="num">{plan.problems.length}</b> שורות לא ייקלטו (הסבר למטה)</li>}
      </ul>
      {plan.added.length > 0 && (
        <details>
          <summary>{many(plan.added.length, 'התלמיד/ה החדש/ה', 'התלמידים החדשים')}</summary>
          <ul className="small">{plan.added.map((p) => <li key={p.sid}>{p.name} · {p.cls}</li>)}</ul>
        </details>
      )}
      {plan.updated.length > 0 && (
        <details>
          <summary>{many(plan.updated.length, 'מי שמתעדכן/ת', 'התלמידים שמתעדכנים')}</summary>
          <ul className="small">{plan.updated.map((p) => <li key={p.sid}>{p.name} · {p.cls}: {p.fields.join(', ')}</li>)}</ul>
        </details>
      )}
      {plan.problems.length > 0 && (
        <details open={!any}>
          <summary>שורות שלא ייקלטו</summary>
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
function Done({ r }: { r: PlanSummary }) {
  return (
    <div className="note ok" role="status">
      <b>הקובץ נקלט.</b>
      <span>
        {r.added.length > 0 && <>נוספו <b className="num">{r.added.length}</b> תלמידים חדשים. </>}
        {r.updated.length > 0 && <>עודכנו <b className="num">{r.updated.length}</b> תלמידים. </>}
        {r.problems.length > 0 && <><span className="num">{r.problems.length}</span> שורות לא נקלטו. </>}
      </span>
      {r.added.length > 0 && <span className="small">תלמידים חדשים מופיעים ברשימות הכיתה. כדי שיהיה להם תיק סמ״ל, מוסיפים אותם ב״רשימת תיקי סמ״ל״.</span>}
      {r.newClasses.length > 0 && <span className="small">נוספו כיתות: {r.newClasses.join(', ')}. משבצים בהן מורים כאן למטה.</span>}
    </div>
  );
}
