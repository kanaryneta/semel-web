import { useEffect, useRef, useState } from 'react';
import { enhanceDoc, loadImage, pageCanvas, pagesToPdf, toJpeg } from '../lib/files';

interface Page {
  /** the photo as taken, cropped to the frame; kept so "צבע / מסמך" can be switched after taking it */
  raw: HTMLCanvasElement;
  jpeg: Blob;
  url: string;
}
type Look = 'doc' | 'color';

async function render(raw: HTMLCanvasElement, look: Look): Promise<Omit<Page, 'raw'>> {
  const cv = document.createElement('canvas');
  cv.width = raw.width;
  cv.height = raw.height;
  cv.getContext('2d')!.drawImage(raw, 0, 0);
  if (look === 'doc') enhanceDoc(cv);
  const jpeg = await toJpeg(cv, look === 'doc' ? 0.78 : 0.85);
  return { jpeg, url: URL.createObjectURL(jpeg) };
}

/**
 * A full-screen scanner for a phone: the back camera, a page-shaped frame, as many pages as needed,
 * then one PDF. Where the browser can't open the camera inside the page (no permission, or the site
 * isn't on https), each page is taken with the phone's own camera screen instead.
 */
export function Scanner({ name, onDone, onClose }: { name: string; onDone: (f: File) => void; onClose: () => void }) {
  const dlg = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const guide = useRef<HTMLDivElement>(null);
  const shot = useRef<HTMLInputElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const [cam, setCam] = useState<'starting' | 'live' | 'none'>('starting');
  const [why, setWhy] = useState('');
  const [pages, setPages] = useState<Page[]>([]);
  const [look, setLook] = useState<Look>('doc');
  const [view, setView] = useState<number | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [flash, setFlash] = useState(false);
  const pagesRef = useRef(pages);
  pagesRef.current = pages;

  useEffect(() => {
    const d = dlg.current;
    if (d && !d.open) d.showModal();
    let stop = false;
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setWhy(window.isSecureContext ? 'הדפדפן הזה לא פותח מצלמה בתוך האתר.' : 'האתר לא פתוח בחיבור מאובטח (https), ולכן הדפדפן לא פותח את המצלמה בתוך האתר.');
        setCam('none');
        return;
      }
      try {
        const s = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 2560 }, height: { ideal: 1920 } },
        });
        if (stop) { s.getTracks().forEach((t) => t.stop()); return; }
        stream.current = s;
        const v = video.current!;
        v.srcObject = s;
        await v.play().catch(() => undefined);
        setCam('live');
      } catch (e) {
        const denied = e instanceof DOMException && (e.name === 'NotAllowedError' || e.name === 'SecurityError');
        setWhy(denied ? 'לא ניתנה הרשאה למצלמה. אפשר לאשר אותה בהגדרות הדפדפן, או לצלם כאן במצלמה של הטלפון.' : 'לא הצלחנו לפתוח את המצלמה.');
        setCam('none');
      }
    })();
    return () => {
      stop = true;
      stream.current?.getTracks().forEach((t) => t.stop());
      pagesRef.current.forEach((p) => URL.revokeObjectURL(p.url));
    };
  }, []);

  const addRaw = async (raw: HTMLCanvasElement) => {
    const p = { raw, ...(await render(raw, look)) };
    setPages((ps) => [...ps, p]);
  };

  /** Takes the part of the picture inside the frame. */
  const capture = async () => {
    const v = video.current, g = guide.current;
    if (!v || !g || !v.videoWidth) return;
    const vr = v.getBoundingClientRect(), gr = g.getBoundingClientRect();
    const sc = Math.max(vr.width / v.videoWidth, vr.height / v.videoHeight); // the video is shown with object-fit: cover
    const ox = (vr.width - v.videoWidth * sc) / 2, oy = (vr.height - v.videoHeight * sc) / 2;
    const x = Math.max(0, (gr.left - vr.left - ox) / sc), y = Math.max(0, (gr.top - vr.top - oy) / sc);
    const w = Math.min(v.videoWidth - x, gr.width / sc), h = Math.min(v.videoHeight - y, gr.height / sc);
    setFlash(true);
    setTimeout(() => setFlash(false), 180);
    navigator.vibrate?.(30);
    await addRaw(pageCanvas(v, v.videoWidth, v.videoHeight, { x, y, w, h }));
  };

  const fromPhoto = async (f?: File) => {
    if (!f) return;
    setBusy('מכינים את העמוד…');
    try {
      const im = await loadImage(f);
      await addRaw(pageCanvas(im, im.naturalWidth, im.naturalHeight));
    } catch { /* not an image: ignore */ } finally { setBusy(null); }
  };

  const switchLook = async (l: Look) => {
    if (l === look) return;
    setLook(l);
    if (!pages.length) return;
    setBusy('מעדכנים את העמודים…');
    const next = await Promise.all(pages.map(async (p) => ({ raw: p.raw, ...(await render(p.raw, l)) })));
    pages.forEach((p) => URL.revokeObjectURL(p.url));
    setPages(next);
    setBusy(null);
  };

  const drop = (i: number) => {
    URL.revokeObjectURL(pages[i].url);
    setPages(pages.filter((_, j) => j !== i));
    setView(null);
  };

  const finish = async () => {
    if (!pages.length) return;
    setBusy('שומרים את הסריקה…');
    try {
      const pdf = await pagesToPdf(pages.map((p) => ({ jpeg: p.jpeg, w: p.raw.width, h: p.raw.height })));
      onDone(new File([pdf], `${name}.pdf`, { type: 'application/pdf' }));
      dlg.current?.close();
    } finally { setBusy(null); }
  };

  const n = pages.length;
  const close = () => dlg.current?.close();

  return (
    <dialog ref={dlg} className="scanner" aria-label="סריקת מסמך" onClose={onClose} onCancel={(e) => { if (view !== null) { e.preventDefault(); setView(null); } }}>
      <div className="scan-top">
        <button className="scan-x" onClick={close} aria-label="ביטול הסריקה">✕</button>
        <div className="scan-look" role="group" aria-label="איך הסריקה תיראה">
          <button aria-pressed={look === 'doc'} onClick={() => switchLook('doc')}>מסמך</button>
          <button aria-pressed={look === 'color'} onClick={() => switchLook('color')}>צבע</button>
        </div>
      </div>

      <div className="scan-stage">
        <video ref={video} playsInline muted autoPlay hidden={cam !== 'live'} />
        {cam === 'live' && (
          <>
            <div className="scan-guide" ref={guide} aria-hidden="true"><i /><i /><i /><i /></div>
            <p className="scan-tip">{n ? `עמוד ${n + 1}: ` : ''}מניחים את הדף על משטח, ומכניסים אותו כולו למסגרת</p>
          </>
        )}
        {cam === 'starting' && <p className="scan-msg">פותחים את המצלמה…</p>}
        {cam === 'none' && (
          <div className="scan-msg stack">
            <b>מצלמים כל עמוד במצלמה של הטלפון</b>
            <span>{why}</span>
            <button className="btn primary" onClick={() => shot.current?.click()}>📷 {n ? `צילום עמוד ${n + 1}` : 'צילום העמוד'}</button>
          </div>
        )}
        {flash && <div className="scan-flash" aria-hidden="true" />}
        {busy && <div className="scan-busy" role="status">{busy}</div>}
        <input ref={shot} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1}
          onChange={(e) => { fromPhoto(e.target.files?.[0]); e.target.value = ''; }} />
      </div>

      <div className="scan-bar">
        <div className="scan-thumbs" aria-label={`${n} עמודים נסרקו`}>
          {pages.map((p, i) => (
            <button key={p.url} onClick={() => setView(i)} aria-label={`עמוד ${i + 1}: הצגה או מחיקה`}>
              <img src={p.url} alt="" /><span className="num">{i + 1}</span>
            </button>
          ))}
        </div>
        {cam === 'live'
          ? <button className="scan-shutter" onClick={capture} disabled={!!busy} aria-label={`צילום עמוד ${n + 1}`}><span /></button>
          : <span />}
        <button className="btn primary scan-done" onClick={finish} disabled={!n || !!busy}>
          שמירה בתיק
          {n > 0 && <small>{n === 1 ? 'עמוד אחד' : `${n} עמודים`}</small>}
        </button>
      </div>

      {view !== null && pages[view] && (
        <div className="scan-view">
          <img src={pages[view].url} alt={`עמוד ${view + 1}`} />
          <div className="row">
            <button className="btn primary" onClick={() => setView(null)}>חזרה לסריקה</button>
            <button className="btn danger solid" onClick={() => drop(view)}>מחיקת עמוד {view + 1}</button>
          </div>
        </div>
      )}
    </dialog>
  );
}
