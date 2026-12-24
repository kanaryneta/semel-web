import { useEffect, useRef, useState } from 'react';
import type { ListSectionKey } from '../../types';
import { LISTS, NEW_ENTRY } from '../../config/forms';
import { STUDENTS } from '../../config/demoSchool';
import { missing } from '../../lib/logic';
import { fmtDate } from '../../lib/util';
import { useStore } from '../../store';
import { ConfirmDialog, HelpNote } from '../common';
import { SecHead } from './SecHead';
import { Fields, MissingBar } from './Fields';
import { AddFile } from '../FilePick';
import { FileCards } from './FileCards';

const INTRO: Record<ListSectionKey, { title: string; text: string }> = {
  diagnoses: { title: 'להשלמה ע״י יועצ/ת או פסיכולוג/ית.', text: 'הפרק גלוי רק ליועצת, לפסיכולוג/ית ולמחנך/ת. כל אבחון נרשם בנפרד. אם לא ידוע על אבחון, מסמנים זאת והעמוד נסגר.' },
  interventions: { title: 'כל התערבות נרשמת פעם אחת, ובסוף התקופה מוסיפים לה את התוצאות.', text: 'התערבות בכיתה (מחנך/ת, מורה מקצועי) או בשיעור, פרטנית או קבוצתית (מת״לית, יועצת, מורה פרטנית ועוד).' },
  discussions: { title: 'לא חובה.', text: 'ישיבות פדגוגיות, ימי הורים ושיחות עם התלמיד/ה, ההורים והצוות, מעבר לשיחות שבעמוד 5.' },
  files: { title: 'עדויות שמחזקות את המידע בתיק.', text: 'בטלפון: ״סריקה״ פותחת את המצלמה, מצלמים עמוד אחרי עמוד, והכול נשמר כקובץ PDF אחד. במחשב: מעלים קובץ או גוררים אותו לכאן. לחיצה על הדף פותחת אותו על כל המסך.' },
};

/** A log page: a list of entries, one open at a time, each with its own fields. */
export function ListSection({ sid, sec }: { sid: number; sec: ListSectionKey }) {
  const s = useStore();
  const st = STUDENTS[sid];
  const r = s.rec(sid);
  const L = LISTS[sec];
  const es = r.lists[sec];
  // the entry asked for (e.g. from the class view): an existing one, or 'new' to add one
  const [jump, setJump] = useState(() => {
    const w = s.ui.entry;
    return w && (w.id === 'new' || es.some((e) => e.id === w.id)) ? w : null;
  });
  // open it, otherwise the first entry that still has something missing
  const [open, setOpen] = useState<string | null>(() => (jump && jump.id !== 'new' ? jump.id : es.find((e) => missing(L.fields, e.v, st).length)?.id ?? null));
  // added once, even when React runs the effect twice
  const added = useRef(false);
  useEffect(() => {
    s.ui.entry = null;
    if (jump?.id !== 'new' || added.current) return;
    added.current = true;
    const id = s.addEntry(sid, sec, NEW_ENTRY[sec]);
    setOpen(id);
    setJump({ ...jump, id });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // jump to the field asked for, and mark it for a moment
  useEffect(() => {
    if (!jump || jump.id === 'new') return;
    const el = document.getElementById(`e-${jump.id}-${jump.field ?? ''}`) ?? document.getElementById(`e-${jump.id}`);
    setJump(null);
    if (!el) return;
    el.scrollIntoView({ block: 'center' });
    el.classList.add('flash');
    el.querySelector<HTMLElement>('button, input, textarea')?.focus({ preventScroll: true });
    setTimeout(() => el.classList.remove('flash'), 2400);
  }, [jump]); // eslint-disable-line react-hooks/exhaustive-deps
  const [del, setDel] = useState<string | null>(null);
  const intro = INTRO[sec];
  // a page of files: adding starts from the file itself (a scan or an upload)
  const fileKey = L.fields.find((f) => f.type === 'file')?.k;

  return (
    <>
      <SecHead sec={sec} />
      <HelpNote id={`list:${sec}`} title={intro.title}><p>{intro.text}</p></HelpNote>

      {L.need && (
        <div className="stack" style={{ gap: '.4rem' }}>
          <span className="tag-group">מה התיק מבקש לצרף</span>
          <ul className="needs">
            {L.need.map((n) => {
              if (!n.ok) return <li key={n.l}><span aria-hidden="true">•</span>{n.l}</li>;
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

      {es.length > 0 && (fileKey ? <FileCards sid={sid} es={es} onDelete={setDel} /> : (
        <div className="entries">
          {es.map((e) => {
            const m = missing(L.fields, e.v, st);
            const isOpen = open === e.id;
            const idp = `e-${e.id}`;
            return (
              <div className={`entry${isOpen ? ' open' : ''}`} key={e.id} id={idp}>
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
      ))}

      {fileKey
        ? (
          <div className="stack" style={{ gap: '.5rem' }} id="add-files">
            <span className="tag-group">{L.add}</span>
            <AddFile multiple scanName={`סריקה ${st.first} ${st.last} ${fmtDate(new Date())}`}
              onFiles={(fs) => { s.addFiles(sid, sec, fileKey, fs); }} />
          </div>
        )
        : <div><button className="btn primary add" onClick={() => setOpen(s.addEntry(sid, sec, NEW_ENTRY[sec]))}>+ {L.add}</button></div>}

      {del && (
        <ConfirmDialog title="למחוק?" yes="מחיקה" danger onYes={() => s.delEntry(sid, sec, del)} onClose={() => setDel(null)}>
          <p>״{L.title(es.find((e) => e.id === del)?.v ?? {})}״ יימחק מהתיק של {st.first}.</p>
        </ConfirmDialog>
      )}
    </>
  );
}
