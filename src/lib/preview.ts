import { SERVER } from './remote';
import { getFile } from './files';

/*
 * What a file in the folder looks like, without opening it elsewhere.
 * A photo is shown as it is. A scan is a PDF this site made (files.ts, pagesToPdf): its pages are JPEGs inside it, so they
 * are read back out, in every browser. Another PDF shows its first page in Safari (and on every iPhone), which draws a PDF
 * in an <img>; elsewhere, and for Word, there is only a drawn sheet.
 */
const isImage = (name: string) => /\.(jpe?g|png|webp|gif|heic|heif)$/i.test(name);
const isPdf = (name: string) => /\.pdf$/i.test(name);
const isScan = (name: string) => /^סריקה .*\.pdf$/i.test(name);
const showsPdf = () => navigator.vendor.startsWith('Apple');

/** The kind of file, as two or three letters. */
export const kindOf = (name: string) => (isPdf(name) ? 'PDF' : isImage(name) ? 'IMG' : /\.docx?$/i.test(name) ? 'W' : 'DOC');
/** Really saved, and not only a name from the demo's data. */
export const hasFile = (id: string | undefined): id is string => !!id && (!SERVER || id.startsWith('semel/'));
/** Worth fetching for a small picture: a file that can't be shown isn't downloaded for nothing. */
export const canPreview = (name: string) => isImage(name) || isScan(name) || (isPdf(name) && showsPdf());

const SCAN_START = '%PDF-1.4\n%âãÏÓ\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>';

/** The pages of a PDF made by pagesToPdf; null for any other PDF. */
export function scanPages(buf: ArrayBuffer): Blob[] | null {
  // one character per byte, so a place in the text is a place in the file
  const text = new TextDecoder('latin1').decode(buf);
  if (!text.startsWith(SCAN_START)) return null;
  const pages: Blob[] = [];
  const image = /\/Subtype \/Image [^>]*\/Filter \/DCTDecode \/Length (\d+) >>\nstream\n/g;
  for (let m = image.exec(text); m; m = image.exec(text)) {
    const from = m.index + m[0].length;
    const to = from + Number(m[1]);
    if (to > buf.byteLength) return null;
    pages.push(new Blob([buf.slice(from, to)], { type: 'image/jpeg' }));
    image.lastIndex = to;
  }
  return pages.length ? pages : null;
}

export interface Pages {
  urls: string[];
  /** only the first page can be shown here; the rest needs the browser's own viewer */
  partial: boolean;
}

/** The file's pages as pictures; none when this browser can't show it. The caller frees the addresses. */
export async function pagesOf(b: Blob, name: string): Promise<Pages> {
  if (isImage(name)) return { urls: [URL.createObjectURL(b)], partial: false };
  if (!isPdf(name)) return { urls: [], partial: false };
  const scan = scanPages(await b.arrayBuffer());
  if (scan) return { urls: scan.map((p) => URL.createObjectURL(p)), partial: false };
  return { urls: showsPdf() ? [URL.createObjectURL(new Blob([b], { type: 'application/pdf' }))] : [], partial: true };
}

/** Small pictures already fetched, in this page's memory only (nothing of a student's file stays on a shared computer). */
const thumbs = new Map<string, Promise<string | null>>();
const firstOf = async (b: Blob, name: string) => {
  const { urls } = await pagesOf(b, name);
  urls.slice(1).forEach((u) => URL.revokeObjectURL(u));
  return urls[0] ?? null;
};
export function thumbOf(id: string, name: string): Promise<string | null> {
  let t = thumbs.get(id);
  if (!t) {
    t = getFile(id, true).then((b) => {
      if (!b) { thumbs.delete(id); return null; }
      return firstOf(b, name).then((u) => { if (!u) thumbs.delete(id); return u; });
    }).catch(() => { thumbs.delete(id); return null; });
    thumbs.set(id, t);
  }
  return t;
}
/** A file just added is still here: its picture is made from it, without asking the server (which hears of it a moment later). */
export function keepThumb(id: string, name: string, f: Blob) {
  if (canPreview(name)) thumbs.set(id, firstOf(f, name).catch(() => null));
}
/** On signing out. */
export function clearThumbs() {
  for (const t of thumbs.values()) void t.then((u) => { if (u) URL.revokeObjectURL(u); });
  thumbs.clear();
}
