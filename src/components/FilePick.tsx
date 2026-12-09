import { useRef, useState } from 'react';
import { ACCEPT, DEMO_MAX_BYTES, MAX_BYTES, fmtSize, openFile, usePhone } from '../lib/files';
import { stem } from '../lib/util';
import { useStore } from '../store';
import { Scanner } from './Scanner';

/**
 * Adding a file to a student's folder. On a phone: scan with the camera (the main button),
 * or pick a file already on the phone. On a computer: choose a file, or drag it onto the box.
 */
export function AddFile({ onFiles, scanName, multiple, compact }: {
  onFiles: (fs: File[]) => void;
  /** the scanned PDF's name, without ".pdf" */
  scanName: string;
  multiple?: boolean;
  /** inside an entry: smaller buttons, no drop box */
  compact?: boolean;
}) {
  const s = useStore();
  const phone = usePhone();
  const pick = useRef<HTMLInputElement>(null);
  const [scan, setScan] = useState(false);
  const [over, setOver] = useState(false);
  const max = s.demoServer ? DEMO_MAX_BYTES : MAX_BYTES;

  const take = (list: FileList | File[] | null | undefined) => {
    const fs = Array.from(list ?? []);
    const big = fs.filter((f) => f.size > max);
    const ok = fs.filter((f) => f.size <= max).slice(0, multiple ? undefined : 1);
    if (big.length) s.toast(`${big.map((f) => `״${f.name}״`).join(', ')} ${big.length === 1 ? 'גדול' : 'גדולים'} מדי (עד ${fmtSize(max)}). אפשר לסרוק מחדש או לכווץ.`);
    if (ok.length) onFiles(ok);
  };

  const input = (
    <input ref={pick} type="file" accept={ACCEPT} multiple={multiple} className="sr-only" tabIndex={-1}
      onChange={(e) => { take(e.target.files); e.target.value = ''; }} />
  );
  const scanner = scan && <Scanner name={scanName} onClose={() => setScan(false)} onDone={(f) => onFiles([f])} />;

  if (phone) {
    return (
      <div className={`addfile phone${compact ? ' compact' : ''}`}>
        <button className={`btn primary${compact ? ' sm' : ''} scan-btn`} onClick={() => setScan(true)}>
          <CamIcon />סריקה במצלמה
        </button>
        <button className={`btn quiet${compact ? ' sm' : ''}`} onClick={() => pick.current?.click()}>קובץ מהטלפון</button>
        {input}
        {scanner}
      </div>
    );
  }

  if (compact) {
    return (
      <div className="addfile compact">
        <button className="btn quiet sm" onClick={() => pick.current?.click()}>בחירת קובץ מהמחשב</button>
        {input}
      </div>
    );
  }

  return (
    <div className={`dropzone${over ? ' over' : ''}`}
      onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setOver(true); } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false); }}
      onDrop={(e) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files); }}>
      <UpIcon />
      <div className="stack" style={{ gap: '.15rem' }}>
        <b>{over ? 'אפשר לשחרר כאן' : `גוררים ${multiple ? 'קבצים' : 'קובץ'} לכאן`}</b>
        <span className="small muted">PDF, תמונה או Word, עד <bdi>{fmtSize(max)}</bdi>{multiple ? '. אפשר כמה יחד' : ''}</span>
      </div>
      <button className="btn primary" onClick={() => pick.current?.click()}>העלאת {multiple ? 'קבצים' : 'קובץ'} מהמחשב</button>
      {input}
    </div>
  );
}

/** A file already in the folder: its name and size, open it, replace or remove it. */
export function FileChip({ name, id, size, onReplace, onRemove, scanName }: {
  name: string; id?: string; size?: string; scanName: string;
  onReplace: (f: File) => void; onRemove: () => void;
}) {
  const s = useStore();
  const [swap, setSwap] = useState(false);
  const isPdf = /\.pdf$/i.test(name);
  const isImg = /\.(jpe?g|png|heic|heif|webp|gif)$/i.test(name);
  return (
    <div className="stack" style={{ gap: '.5rem' }}>
      <div className="filechip">
        <span className="fileico" aria-hidden="true">{isPdf ? 'PDF' : isImg ? 'IMG' : 'DOC'}</span>
        <span className="stack" style={{ gap: 0, minWidth: 0, flex: 1 }}>
          <b className="filename" title={name}>{stem(name)}</b>
          <span className="small muted">{id ? (size ? <bdi>{fmtSize(+size)}</bdi> : 'שמור בתיק') : 'מנתוני ההדגמה: נשמר רק שם הקובץ'}</span>
        </span>
        {id && <button className="btn sm" onClick={async () => { if (!(await openFile(id, name))) s.toast('הקובץ לא נמצא בדפדפן הזה. אפשר להעלות אותו שוב.'); }}>פתיחה</button>}
      </div>
      <div className="row">
        <button className="btn link sm" aria-expanded={swap} onClick={() => setSwap(!swap)}>{swap ? 'ביטול ההחלפה' : 'החלפת הקובץ'}</button>
        <button className="btn link sm danger-link" onClick={onRemove}>הסרת הקובץ</button>
      </div>
      {swap && <AddFile compact scanName={scanName} onFiles={(fs) => { setSwap(false); onReplace(fs[0]); }} />}
    </div>
  );
}

const CamIcon = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
    <path d="M4 8h3l1.6-2.4h6.8L17 8h3v11H4z" /><circle cx="12" cy="13" r="3.6" />
  </svg>
);
const UpIcon = () => (
  <svg className="up-ico" viewBox="0 0 24 24" width="34" height="34" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 15V4M7.5 8.5 12 4l4.5 4.5" /><path d="M4 14v5h16v-5" />
  </svg>
);
