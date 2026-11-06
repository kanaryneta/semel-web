import { useState } from 'react';
import type { ListSectionKey } from '../../types';
import { LISTS } from '../../config/forms';
import { STUDENTS } from '../../config/demoSchool';
import { missing } from '../../lib/logic';
import { fmtDate } from '../../lib/util';
import { useStore } from '../../store';
import { ConfirmDialog } from '../common';
import { SecHead } from './SecHead';
import { Fields, MissingBar } from './Fields';

const INTRO: Record<ListSectionKey, { title: string; text: string }> = {
  diagnoses: { title: 'להשלמה ע״י יועצ/ת או פסיכולוג/ית.', text: 'הפרק גלוי רק ליועצת, לפסיכולוג/ית ולמחנך/ת. כל אבחון נרשם בנפרד. אם לא ידוע על אבחון, מסמנים זאת והעמוד נסגר.' },
  interventions: { title: 'כל התערבות נרשמת פעם אחת, ובסוף התקופה מוסיפים לה את התוצאות.', text: 'התערבות בכיתה (מחנך/ת, מורה מקצועי) או בשיעור, פרטנית או קבוצתית (מת״לית, יועצת, מורה פרטנית ועוד). התערבות קבוצתית? אחרי שממלאים אותה כאן, מוסיפים אותה לשאר התלמידים בקבוצה בלחיצה אחת.' },
  discussions: { title: 'לא חובה.', text: 'ישיבות פדגוגיות, ימי הורים ושיחות עם התלמיד/ה, ההורים והצוות, מעבר לשיחות שבעמוד 5.' },
  files: { title: 'עדויות שמחזקות את המידע בתיק.', text: 'בטלפון אפשר לצלם מבחן או דף עבודה ישירות מכאן.' },
};

/** A log page: a list of entries, one open at a time, each with its own fields. */
export function ListSection({ sid, sec }: { sid: number; sec: ListSectionKey }) {
  const s = useStore();
  const st = STUDENTS[sid];
  const r = s.rec(sid);
  const L = LISTS[sec];
  const es = r.lists[sec];
  // open the first entry that still has something missing
  const [open, setOpen] = useState<string | null>(() => es.find((e) => missing(L.fields, e.v, st).length)?.id ?? null);
  const [del, setDel] = useState<string | null>(null);
  const intro = INTRO[sec];

  return (
    <>
      <SecHead sec={sec} />
      <div className="note info"><b>{intro.title}</b><p>{intro.text}</p></div>

      {L.need && (
        <div className="stack" style={{ gap: '.4rem' }}>
          <span className="tag-group">מה התיק מבקש לצרף</span>
          <ul className="needs">
            {L.need.map((n) => {
              const ok = n.ok(es.map((e) => e.v));
              return <li key={n.l} className={ok ? 'ok' : ''}><span aria-hidden="true">{ok ? '✓' : '○'}</span>{n.l}<span className="sr-only">{ok ? ' (צורף)' : ' (חסר)'}</span></li>;
            })}
          </ul>
        </div>
      )}

      {L.none && !es.length && (
        <label className="checkall">
          <input type="checkbox" checked={!!r.none[sec]} onChange={(e) => s.setNone(sid, sec, e.target.checked)} />
          <span><b>{L.none}</b><span className="small muted">אם יתברר אחרת, מוסיפים כאן בכל זמן.</span></span>
        </label>
      )}

      {es.length > 0 && (
        <div className="entries">
          {es.map((e) => {
            const m = missing(L.fields, e.v, st);
            const isOpen = open === e.id;
            const idp = `e-${e.id}`;
            return (
              <div className={`entry${isOpen ? ' open' : ''}`} key={e.id}>
                <button className="entry-head" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : e.id)}>
                  <span className={`dot ${m.length ? 'partial' : 'done'}`} aria-hidden="true">{m.length ? '…' : '✓'}</span>
                  <span className="entry-title">
                    <b>{L.title(e.v)}</b>
                    <span className="small muted">{e.by} · {fmtDate(e.date)}{m.length > 0 && ` · חסרים ${m.length} שדות`}</span>
                  </span>
                  <span className="chev" aria-hidden="true">{isOpen ? '▴' : '▾'}</span>
                </button>
                {isOpen && (
                  <div className="entry-body stack">
                    <Fields defs={L.fields} vals={e.v} st={st} r={r} sid={sid} idp={idp}
                      set={(k, v) => s.setEntry(sid, sec, e.id, k, v)} setMany={(v) => s.setEntryFields(sid, sec, e.id, v)} />
                    <MissingBar defs={L.fields} vals={e.v} st={st} idp={idp} />
                    {L.copy && <CopyTo sid={sid} sec={sec} id={e.id} />}
                    <div className="spread">
                      <button className="btn primary" onClick={() => setOpen(null)}>סגירה</button>
                      <button className="btn sm danger" onClick={() => setDel(e.id)}>מחיקה</button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <div><button className="btn primary add" onClick={() => setOpen(s.addEntry(sid, sec))}>+ {L.add}</button></div>

      {del && (
        <ConfirmDialog title="למחוק?" yes="מחיקה" danger onYes={() => s.delEntry(sid, sec, del)} onClose={() => setDel(null)}>
          <p>״{L.title(es.find((e) => e.id === del)?.v ?? {})}״ יימחק מהתיק של {st.first}.</p>
        </ConfirmDialog>
      )}
    </>
  );
}

/** A group intervention: add the same entry to other students in the class or group. */
function CopyTo({ sid, sec, id }: { sid: number; sec: ListSectionKey; id: string }) {
  const s = useStore();
  const [pick, setPick] = useState<number[]>([]);
  const others = s.curUnit().ids.filter((i) => i !== sid);
  if (!others.length) return null;
  const toggle = (i: number) => setPick((p) => (p.includes(i) ? p.filter((x) => x !== i) : [...p, i]));
  return (
    <details className="copyto">
      <summary>התערבות קבוצתית? הוספה גם לתלמידים נוספים</summary>
      <div className="stack" style={{ gap: '.6rem', paddingTop: '.6rem' }}>
        <p className="small muted">הפרטים יועתקו לתיק של כל תלמיד/ה שסימנת. את התוצאות ממלאים לכל אחד/ת בנפרד.</p>
        <div className="tags" role="group" aria-label="תלמידים להוספה">
          {others.map((i) => (
            <button key={i} className="tag" aria-pressed={pick.includes(i)} onClick={() => toggle(i)}>
              {pick.includes(i) && <span aria-hidden="true">✓</span>}{STUDENTS[i].first} {STUDENTS[i].last}
            </button>
          ))}
        </div>
        <div><button className="btn sm" disabled={!pick.length} onClick={() => { s.copyEntry(sid, sec, id, pick); setPick([]); }}>
          {!pick.length ? 'מסמנים תלמידים' : pick.length === 1 ? `הוספה ל${STUDENTS[pick[0]].first}` : `הוספה ל-${pick.length} תלמידים`}
        </button></div>
      </div>
    </details>
  );
}
