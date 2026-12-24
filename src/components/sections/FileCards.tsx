import { useEffect, useRef, useState } from 'react';
import { STUDENTS } from '../../config/demoSchool';
import { deliver } from '../../lib/exportSheet';
import { delFile, fmtSize, getFile, openFile } from '../../lib/files';
import { canPreview, hasFile, kindOf, pagesOf, thumbOf, type Pages } from '../../lib/preview';
import { fmtDate, stem } from '../../lib/util';
import { useStore } from '../../store';
import type { Entry } from '../../types';
import { Icon } from '../common';
import { AddFile } from '../FilePick';
import { GrowText } from '../GrowText';

/** With more files than this, a gallery instead of a card for each. */
const CARDS_MAX = 4;

/** The file's own name; a scan's name ends with its date, which is written beside it anyway. */
const nameOf = (e: Entry) => stem(e.v.file || 'קובץ').replace(/^(סריקה .+) \d{1,2}\.\d{1,2}\.\d{4}$/, '$1');
const titleOf = (e: Entry) => e.v.note?.trim() || nameOf(e);

/** A drawn sheet with the kind of file on it, and over it the first page, once it is near the screen and loaded. */
function FirstPage({ id, name }: { id?: string; name: string }) {
  const box = useRef<HTMLSpanElement>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    setUrl(null); setOn(false);
    if (!hasFile(id) || !canPreview(name) || !box.current) return;
    let live = true;
    const io = new IntersectionObserver((xs) => {
      if (!xs.some((x) => x.isIntersecting)) return;
      io.disconnect();
      void thumbOf(id, name).then((u) => { if (live) setUrl(u); });
    }, { rootMargin: '200px' });
    io.observe(box.current);
    return () => { live = false; io.disconnect(); };
  }, [id, name]);
  return (
    <span className="page-pic" ref={box} aria-hidden="true">
      <span className="page-lines">{Array.from({ length: 7 }, (_, i) => <i key={i} />)}</span>
      <span className="page-kind">{kindOf(name)}</span>
      {url && <img src={url} alt="" className={on ? 'on' : undefined} onLoad={() => setOn(true)} onError={() => setUrl(null)} />}
    </span>
  );
}

/** The files page: each file by its first page. Up to four are cards with everything at hand; more are a gallery. */
export function FileCards({ sid, es, onDelete }: { sid: number; es: Entry[]; onDelete: (id: string) => void }) {
  const s = useStore();
  const st = STUDENTS[sid];
  const [view, setView] = useState<string | null>(null);
  const [swap, setSwap] = useState<string | null>(null);
  const set = (e: Entry, k: string, v: string) => s.setEntry(sid, 'files', e.id, k, v);
  const put = async (e: Entry, f: File) => {
    const old = e.v.file_id;
    const nv = await s.saveFile('file', f, sid);
    if (!nv) return;
    s.setEntryFields(sid, 'files', e.id, nv);
    if (old) void delFile(old);
    setSwap(null);
    if (!s.memOnly) s.toast(`״${stem(f.name)}״ נשמר בתיק של ${st.first}.`);
  };
  const adder = (e: Entry) => <AddFile compact scanName={`סריקה ${st.first} ${st.last} ${fmtDate(new Date())}`} onFiles={(fs) => void put(e, fs[0])} />;
  const shown = es.find((e) => e.id === view);
  const when = (e: Entry) => (e.v.date ? <span className="num">{fmtDate(e.v.date)}</span> : <b className="tone warn">חסר תאריך</b>);

  return (
    <>
      {es.length > CARDS_MAX ? (
        <div className="file-grid">
          {es.map((e) => (
            <button className="file-tile" type="button" id={`e-${e.id}`} key={e.id} onClick={() => setView(e.id)}>
              <FirstPage id={e.v.file_id} name={e.v.file ?? ''} />
              <b>{titleOf(e)}</b>
              <span className="small muted">{e.v.file ? when(e) : <b className="tone warn">חסר קובץ</b>}</span>
            </button>
          ))}
        </div>
      ) : (
        <div className="file-cards">
          {es.map((e) => (
            <article className="file-card" id={`e-${e.id}`} key={e.id} aria-label={titleOf(e)}>
              <button className="file-page" type="button" aria-label={`צפייה: ${titleOf(e)}`} onClick={() => setView(e.id)}>
                <FirstPage id={e.v.file_id} name={e.v.file ?? ''} />
              </button>
              <div className="file-info">
                <div>
                  <b className="file-name">{nameOf(e)}</b>
                  <span className="small muted">{when(e)} · {e.by}</span>
                </div>
                <GrowText single id={`e-${e.id}-note`} aria-label="תיאור קצר" placeholder="תיאור קצר" value={e.v.note ?? ''} onText={(t) => set(e, 'note', t)} />
                <div className="file-acts">
                  <button className="ico-btn" type="button" aria-label="צפייה" title="צפייה" onClick={() => setView(e.id)}><Icon name="eye" size={20} /></button>
                  <button className="ico-btn" type="button" aria-label="החלפת הקובץ" title="החלפת הקובץ" aria-expanded={swap === e.id} onClick={() => setSwap(swap === e.id ? null : e.id)}><Icon name="swap" size={20} /></button>
                  <button className="ico-btn bad" type="button" aria-label="מחיקה" title="מחיקה" onClick={() => onDelete(e.id)}><Icon name="trash" size={20} /></button>
                </div>
              </div>
              {(swap === e.id || !e.v.file) && <div className="file-swap"><span className="small muted">{e.v.file ? 'במקום הקובץ הזה:' : 'חסר קובץ:'}</span>{adder(e)}</div>}
            </article>
          ))}
        </div>
      )}
      {shown && (
        <FileView key={shown.id} e={shown} set={(k, v) => set(shown, k, v)} adder={adder(shown)}
          onDelete={() => { setView(null); onDelete(shown.id); }} onClose={() => setView(null)} />
      )}
    </>
  );
}

/** One file over the whole screen: its pages, and under them its description, its date and what can be done with it. */
function FileView({ e, set, adder, onDelete, onClose }: { e: Entry; set: (k: string, v: string) => void; adder: React.ReactNode; onDelete: () => void; onClose: () => void }) {
  const s = useStore();
  const dlg = useRef<HTMLDialogElement>(null);
  const { file: name = '', file_id: id, file_sz: size } = e.v;
  const [pages, setPages] = useState<Pages | null>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [lost, setLost] = useState(false);
  const [bad, setBad] = useState(false);
  const [swap, setSwap] = useState(false);
  useEffect(() => { const d = dlg.current; if (d && !d.open) d.showModal(); }, []);
  useEffect(() => {
    setPages(null); setBlob(null); setLost(false); setBad(false); setSwap(false);
    if (!hasFile(id)) return;
    let live = true;
    let mine: Pages | null = null;
    // fetched as an opening of the file, which the server writes in its log
    // (a file added a moment ago may not be listed there yet, so it is asked for again)
    const ask = async () => {
      for (let i = 0; i < 4 && live; i++) {
        const b = await getFile(id);
        if (b) return b;
        await new Promise((ok) => setTimeout(ok, 1200));
      }
    };
    void ask().then(async (b) => {
      if (!b) { if (live) setLost(true); return; }
      const p = await pagesOf(b, name);
      if (!live) { p.urls.forEach((u) => URL.revokeObjectURL(u)); return; }
      mine = p; setBlob(b); setPages(p);
    }).catch(() => { if (live) setLost(true); });
    return () => { live = false; mine?.urls.forEach((u) => URL.revokeObjectURL(u)); };
  }, [id, name]);
  const share = async () => {
    if (!blob) return;
    try { await deliver(new File([blob], name, { type: blob.type })); } catch { s.fail('לא הצלחנו לשתף את הקובץ. נסו שוב.'); }
  };
  const full = async () => { if (id && !(await openFile(id, name))) s.fail('הקובץ לא נמצא. אפשר להעלות אותו שוב.'); };
  const close = () => dlg.current?.close();
  const n = pages?.urls.length ?? 0;
  const shows = n > 0 && !bad;
  return (
    <dialog ref={dlg} className="fileview" aria-label={titleOf(e)} onClose={(x) => { if (x.target === dlg.current) onClose(); }} onClick={(x) => { if (x.target === dlg.current) close(); }}>
      <div className="fv">
        <div className="fv-top">
          <button className="ico-btn" type="button" aria-label="סגירה" onClick={close}><Icon name="close" size={20} /></button>
          <b>{titleOf(e)}</b>
          {blob ? <button className="ico-btn" type="button" aria-label="שיתוף או הורדה" title="שיתוף או הורדה" onClick={() => void share()}><Icon name="share" size={20} /></button> : <span className="ico-gap" />}
        </div>
        <div className="fv-pages" tabIndex={0} role="group" aria-label="הקובץ">
          {shows && pages!.urls.map((u, i) => (
            <figure key={u}>
              <img src={u} alt={`עמוד ${i + 1}`} onError={() => setBad(true)} />
              {n > 1 && <figcaption className="small muted num">עמוד {i + 1} מתוך {n}</figcaption>}
            </figure>
          ))}
          {!shows && (
            <div className="fv-none">
              <span className="fv-sheet"><FirstPage name={name} /></span>
              <p className="muted" role="status">
                {!name ? 'עוד לא צורף קובץ.' : !hasFile(id) ? 'מנתוני ההדגמה: נשמר רק שם הקובץ.' : lost ? 'הקובץ לא נמצא. אפשר להעלות אותו שוב.' : !pages ? 'טוענים את הקובץ…' : 'אי אפשר להציג כאן קובץ כזה, אבל אפשר לפתוח אותו.'}
              </p>
            </div>
          )}
          {blob && pages && (pages.partial || !shows) && <button className="btn quiet" type="button" onClick={() => void full()}>פתיחת הקובץ המלא</button>}
        </div>
        <div className="fv-foot">
          <div className="fv-fields">
            <label className="field"><span className="small muted">תיאור קצר</span><GrowText single placeholder="למשל: מבחן בהיסטוריה" value={e.v.note ?? ''} onText={(t) => set('note', t)} /></label>
            <label className="field"><span className="small muted">תאריך</span><input className="input" type="date" value={e.v.date ?? ''} onChange={(x) => set('date', x.target.value)} /></label>
          </div>
          {(swap || !name) && adder}
          <div className="spread">
            <span className="small muted">{e.by}{size && <> · <bdi>{fmtSize(+size)}</bdi></>}</span>
            <span className="file-acts">
              {name && <button className="ico-btn" type="button" aria-label="החלפת הקובץ" title="החלפת הקובץ" aria-expanded={swap} onClick={() => setSwap(!swap)}><Icon name="swap" size={20} /></button>}
              <button className="ico-btn bad" type="button" aria-label="מחיקה" title="מחיקה" onClick={onDelete}><Icon name="trash" size={20} /></button>
            </span>
          </div>
        </div>
      </div>
    </dialog>
  );
}
