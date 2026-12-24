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
    if (big.length) s.warn(`${big.map((f) => `״${f.name}״`).join(', ')} ${big.length === 1 ? 'גדול' : 'גדולים'} מדי (עד ${fmtSize(max)}). אפשר לסרוק מחדש או לכווץ.`);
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
        <button className="save-as scan" type="button" aria-label="סריקה במצלמה" onClick={() => setScan(true)}>
          <span className="save-ico"><CamIcon /></span><span aria-hidden="true">סריקה</span>
        </button>
        <button className="save-as pick" type="button" aria-label="קובץ מהטלפון" onClick={() => pick.current?.click()}>
          <span className="save-ico"><FolderIcon /></span><span aria-hidden="true">קובץ</span>
        </button>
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
        {id && <button className="btn sm" onClick={async () => { if (!(await openFile(id, name))) s.fail('הקובץ לא נמצא בדפדפן הזה. אפשר להעלות אותו שוב.'); }}>פתיחה</button>}
      </div>
      <div className="row">
        <button className="btn link sm" aria-expanded={swap} onClick={() => setSwap(!swap)}>{swap ? 'ביטול ההחלפה' : 'החלפת הקובץ'}</button>
        <button className="btn link sm danger-link" onClick={onRemove}>הסרת הקובץ</button>
      </div>
      {swap && <AddFile compact scanName={scanName} onFiles={(fs) => { setSwap(false); onReplace(fs[0]); }} />}
    </div>
  );
}

/* in colour, beside the Word and PDF buttons of the full file */
const CamIcon = () => (
  <svg viewBox="0 0 32 32" width="36" height="36" aria-hidden="true" focusable="false">
    <path d="M11 9l2-3.500h6L21 9z" fill="#125F6C" />
    <rect x="3" y="9" width="26" height="18" rx="3.500" fill="#1F8A9B" />
    <path d="M3 14h26v4H3z" fill="#125F6C" />
    <circle cx="16" cy="18" r="6.500" fill="#fff" /><circle cx="16" cy="18" r="4.500" fill="#F0B441" /><circle cx="14.500" cy="16.500" r="1.200" fill="#fff" />
  </svg>
);
const FolderIcon = () => (
  <svg viewBox="0 0 32 32" width="36" height="36" aria-hidden="true" focusable="false">
    <path d="M4 26V8a2 2 0 0 1 2-2h6l3 3.500h11a2 2 0 0 1 2 2V26z" fill="#C98516" />
    <rect x="8" y="4" width="15" height="17" rx="1.500" fill="#fff" stroke="#1F8A9B" strokeWidth="1.300" />
    <path d="M11 8h9M11 11h6" stroke="#1F8A9B" strokeWidth="1.400" strokeLinecap="round" />
    <path d="M3 15h26v10.500a2.500 2.500 0 0 1-2.500 2.500h-21A2.500 2.500 0 0 1 3 25.500z" fill="#F0B441" />
  </svg>
);
const UpIcon = () => (
  <svg className="up-ico" viewBox="0 0 24 24" width="34" height="34" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 15V4M7.5 8.5 12 4l4.5 4.5" /><path d="M4 14v5h16v-5" />
  </svg>
);
