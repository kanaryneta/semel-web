/**
 * The files attached to a student's folder: scans and uploads.
 * The entry itself keeps only the file's id, name and size.
 * - On the server (NEXT_PUBLIC_SERVER=1): the file goes straight from the browser to private storage (Vercel Blob),
 *   with a permission from the server for that student's page; it is opened and deleted through /api/files,
 *   which checks who asks (server/files.ts).
 * - In the demo: kept in this browser (IndexedDB, which holds far more than localStorage).
 */
// (the namespace, not the named hook: the server imports this module for its rules, and has no such hook)
import * as React from 'react';
import { SERVER } from './remote';

const DB = 'semel-web-files';
const OS = 'files';
/** a bigger file is refused (scans are usually 0.3–1 MB a page) */
export const MAX_BYTES = 20 * 1024 * 1024;
/** on the demo server, smaller (as the server checks: server/demo.ts) */
export const DEMO_MAX_BYTES = 5 * 1024 * 1024;
/** what the upload button offers: photos, PDF, Word */
export const ACCEPT = 'image/*,application/pdf,.pdf,.doc,.docx';

let dbp: Promise<IDBDatabase> | null = null;
function db(): Promise<IDBDatabase> {
  return (dbp ??= new Promise((ok, fail) => {
    const rq = indexedDB.open(DB, 1);
    rq.onupgradeneeded = () => rq.result.createObjectStore(OS);
    rq.onsuccess = () => ok(rq.result);
    rq.onerror = () => { dbp = null; fail(rq.error); };
  }));
}
async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db();
  return new Promise((ok, fail) => {
    const t = d.transaction(OS, mode);
    const rq = fn(t.objectStore(OS));
    t.oncomplete = () => ok(rq.result);
    t.onerror = t.onabort = () => fail(t.error ?? rq.error);
  });
}

export const newFileId = () => `f${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/**
 * What is stored: the bytes and the type, not the File itself.
 * iPhone Safari refuses to put a File/Blob into IndexedDB ("Error preparing Blob/File data"), but takes an ArrayBuffer.
 */
interface Stored { buf: ArrayBuffer; type: string }

/**
 * Where the browser won't store files at all, they are kept in memory: the file is attached and can be opened,
 * but only until the page is closed. `putFile` says which it was.
 */
const mem = new Map<string, Blob>();

/** The file's type from its name, where the browser gave none (some phones, for Word files). */
function typeOf(f: Blob): string {
  if (f.type) return f.type;
  const ext = (f as File).name?.split('.').pop()?.toLowerCase();
  return ext === 'pdf' ? 'application/pdf' : ext === 'doc' ? 'application/msword'
    : ext === 'docx' ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : 'application/octet-stream';
}

/** This environment's folder on the server (from the server, with the data). */
let prefix = 'semel/development/';
export const setFilePrefix = (p: string | undefined) => { if (p) prefix = p; };

/** Where a file is kept on the server: the student's page, under a random name (with the file's extension). */
const serverPath = (f: Blob, at: { sid: number; sec: string }) => {
  const ext = ((f as File).name?.match(/\.([A-Za-z0-9]{1,5})$/)?.[1] ?? (typeOf(f).includes('pdf') ? 'pdf' : 'jpg')).toLowerCase();
  return `${prefix}${at.sid}/${at.sec}/f.${ext}`;
};

/**
 * Saves the file and returns its id, and whether it really reached storage (false: only in memory).
 * `at`: the student and page it belongs to (needed on the server, which checks it).
 */
export async function putFile(f: Blob, at?: { sid: number; sec: string }): Promise<{ id: string; kept: boolean }> {
  if (SERVER) {
    if (!at) throw new Error('a file on the server needs its student and page');
    const { upload } = await import('@vercel/blob/client');
    const b = await upload(serverPath(f, at), f, {
      access: 'private', handleUploadUrl: '/api/files/upload', contentType: typeOf(f), multipart: f.size > 5 * 1024 * 1024,
    });
    return { id: b.pathname, kept: true };
  }
  const id = newFileId();
  const v: Stored = { buf: await f.arrayBuffer(), type: f.type };
  try {
    await tx('readwrite', (s) => s.put(v, id));
    return { id, kept: true };
  } catch (e) {
    console.warn('IndexedDB put failed', e);
    mem.set(id, f);
    return { id, kept: false };
  }
}
const fileUrl = (id: string, name = '') => `/api/files?id=${encodeURIComponent(id)}${name ? `&name=${encodeURIComponent(name)}` : ''}`;


/** `preview`: only for the small picture in the list, which the server's log tells apart from opening the file. */
export async function getFile(id: string, preview = false): Promise<Blob | undefined> {
  if (SERVER) {
    const r = await fetch(fileUrl(id) + (preview ? '&preview=1' : ''), { credentials: 'same-origin', cache: 'no-store' }).catch(() => null);
    return r?.ok ? r.blob() : undefined;
  }
  const m = mem.get(id);
  if (m) return m;
  const v = await tx<Stored | Blob | undefined>('readonly', (s) => s.get(id));
  if (!v || v instanceof Blob) return v;
  return new Blob([v.buf], { type: v.type });
}
export const delFile = (id: string) => {
  if (SERVER) return fetch(fileUrl(id), { method: 'DELETE', credentials: 'same-origin', keepalive: true }).then(() => undefined, () => undefined);
  mem.delete(id);
  return tx('readwrite', (s) => s.delete(id)).catch(() => undefined);
};
/** The demo reset (on the server, the reset itself deletes the files). */
export const clearFiles = () => {
  if (SERVER) return Promise.resolve(undefined);
  mem.clear();
  return tx('readwrite', (s) => s.clear()).catch(() => undefined);
};

/** Opens a saved file in a new tab (a PDF or photo opens in the browser's own viewer). */
export async function openFile(id: string, name: string): Promise<boolean> {
  if (SERVER) {
    // the server sends the file itself (after checking who asks): the browser's viewer opens it
    if (!id.startsWith('semel/')) return false; // a file kept in a browser during the demo
    const w = window.open(fileUrl(id, name), '_blank');
    if (!w) { const a = document.createElement('a'); a.href = fileUrl(id, name); a.download = name; a.click(); }
    return true;
  }
  // open the tab now, while the tap still counts as the user's: after the await, phones block pop-ups
  const w = window.open('', '_blank');
  const b = await getFile(id).catch(() => undefined);
  if (!b) { w?.close(); return false; }
  const url = URL.createObjectURL(b);
  if (w) w.location.href = url;
  else { const a = document.createElement('a'); a.href = url; a.download = name; a.click(); }
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return true;
}

export function fmtSize(n: number): string {
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  return `${+(n / 1024 / 1024).toFixed(1)} MB`;
}

/* ---- phone or computer ---- */

const PHONE = '(hover:none) and (pointer:coarse)';
const mq = () => (typeof matchMedia === 'function' ? matchMedia(PHONE) : null);
/** A touch device (phone or tablet): it gets "scan with the camera"; a computer gets "upload a file". */
export function usePhone(): boolean {
  return React.useSyncExternalStore(
    (cb) => { const m = mq(); m?.addEventListener('change', cb); return () => m?.removeEventListener('change', cb); },
    () => !!mq()?.matches,
  );
}

/* ---- the scanner's image work ---- */

/** the long side of a scanned page, in pixels (about 200 dpi on A4: sharp to read, small to keep) */
const PAGE_PX = 2000;

/** A page photo, cropped to `crop` (in the source's pixels) and scaled down to PAGE_PX. */
export function pageCanvas(src: CanvasImageSource, sw: number, sh: number, crop?: { x: number; y: number; w: number; h: number }): HTMLCanvasElement {
  const c = crop ?? { x: 0, y: 0, w: sw, h: sh };
  const k = Math.min(1, PAGE_PX / Math.max(c.w, c.h));
  const cv = document.createElement('canvas');
  cv.width = Math.round(c.w * k);
  cv.height = Math.round(c.h * k);
  cv.getContext('2d')!.drawImage(src, c.x, c.y, c.w, c.h, 0, 0, cv.width, cv.height);
  return cv;
}

/**
 * "Document" look: grey, with the paper pushed to white and the writing to dark,
 * so a photo taken in a classroom reads like a scan. Works on the canvas in place.
 */
export function enhanceDoc(cv: HTMLCanvasElement) {
  const ctx = cv.getContext('2d')!;
  const img = ctx.getImageData(0, 0, cv.width, cv.height);
  const d = img.data;
  const hist = new Uint32Array(256);
  for (let i = 0; i < d.length; i += 4) {
    const y = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
    d[i] = y;
    hist[y]++;
  }
  // black point: the darkest 1%; white point: the paper, around the 60th percentile and up
  const n = d.length / 4;
  const at = (p: number) => { let acc = 0; for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= n * p) return v; } return 255; };
  const lo = at(0.01);
  const hi = Math.max(lo + 40, at(0.6) - 8);
  const lut = new Uint8ClampedArray(256);
  for (let v = 0; v < 256; v++) {
    const t = Math.min(1, Math.max(0, (v - lo) / (hi - lo)));
    lut[v] = Math.round(255 * Math.pow(t, 1.6));
  }
  for (let i = 0; i < d.length; i += 4) { const y = lut[d[i]]; d[i] = d[i + 1] = d[i + 2] = y; }
  ctx.putImageData(img, 0, 0);
}

export const toJpeg = (cv: HTMLCanvasElement, q = 0.82) =>
  new Promise<Blob>((ok, fail) => cv.toBlob((b) => (b ? ok(b) : fail(new Error('toBlob'))), 'image/jpeg', q));

/** Reads a photo file (from the phone's own camera screen) into an image. */
export function loadImage(f: Blob): Promise<HTMLImageElement> {
  return new Promise((ok, fail) => {
    const url = URL.createObjectURL(f);
    const im = new Image();
    im.onload = () => { ok(im); URL.revokeObjectURL(url); };
    im.onerror = () => { fail(new Error('image')); URL.revokeObjectURL(url); };
    im.src = url;
  });
}

/* ---- a PDF out of the scanned pages ---- */

/**
 * One PDF, one JPEG per page, each page sized to its photo (A4 width).
 * Small and dependency-free: a JPEG goes into a PDF as it is (DCTDecode).
 */
export async function pagesToPdf(pages: { jpeg: Blob; w: number; h: number }[]): Promise<Blob> {
  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offs: number[] = [];
  let len = 0;
  const add = (x: string | Uint8Array) => { const b = typeof x === 'string' ? enc.encode(x) : x; chunks.push(b); len += b.length; };
  const obj = (n: number, body: string) => { offs[n] = len; add(`${n} 0 obj\n${body}\nendobj\n`); };

  add('%PDF-1.4\n');
  add(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a])); // marks the file as binary
  const pageIds = pages.map((_, i) => 3 + i * 3);
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, `<< /Type /Pages /Kids [${pageIds.map((p) => `${p} 0 R`).join(' ')}] /Count ${pages.length} >>`);
  for (let i = 0; i < pages.length; i++) {
    const p = pages[i];
    const [pg, im, ct] = [pageIds[i], pageIds[i] + 1, pageIds[i] + 2];
    const W = 595.28;
    const H = +(W * p.h / p.w).toFixed(2);
    obj(pg, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /Im0 ${im} 0 R >> >> /Contents ${ct} 0 R >>`);
    const bytes = new Uint8Array(await p.jpeg.arrayBuffer());
    offs[im] = len;
    add(`${im} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bytes.length} >>\nstream\n`);
    add(bytes);
    add('\nendstream\nendobj\n');
    const draw = `q ${W} 0 0 ${H} 0 0 cm /Im0 Do Q`;
    obj(ct, `<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`);
  }
  const count = 3 + pages.length * 3;
  const xref = len;
  let x = `xref\n0 ${count}\n0000000000 65535 f \n`;
  for (let n = 1; n < count; n++) x += `${String(offs[n]).padStart(10, '0')} 00000 n \n`;
  add(`${x}trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(chunks as BlobPart[], { type: 'application/pdf' });
}
