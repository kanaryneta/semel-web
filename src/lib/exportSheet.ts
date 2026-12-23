/**
 * Saving the official file (the `.sheet` on the full-file screen) as a real PDF or Word file.
 *
 * Both are made here in the browser, so nothing about the student is sent anywhere. The sheet is laid out off the
 * screen as an A4 page (styles.css, `.sheet.for-file`), and the file is made from that layout: it is the same on a
 * phone and on a computer. The libraries and the font load only on this screen.
 */
import type { PDFFont } from 'pdf-lib';
import type { Paragraph as DocxParagraph, Table as DocxTable } from 'docx';
import { isIOS } from './push';

export type FileKind = 'pdf' | 'word';

const TYPES = {
  pdf: 'application/pdf',
  word: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};
/** A4 in points, and the margin (1.5 cm) */
const A4 = { w: 595.28, h: 841.89, m: 42.5 };
/** the layout is in pixels, 96 to an inch; the files are in points, 72 to an inch */
const PT = 0.75;
const WIDTH = (A4.w - 2 * A4.m) / PT;
const HEIGHT = (A4.h - 2 * A4.m) / PT;

const pdfLibs = () => Promise.all([import('pdf-lib'), import('@pdf-lib/fontkit')]);
const wordLib = () => import('docx');

/** The font, in two parts (Latin and digits, Hebrew) and two weights: the same files draw the layout and go into the PDF. */
const FONTS = [
  { part: 'latin', weight: '400', url: () => new URL('@fontsource/heebo/files/heebo-latin-400-normal.woff', import.meta.url) },
  { part: 'latin', weight: '700', url: () => new URL('@fontsource/heebo/files/heebo-latin-700-normal.woff', import.meta.url) },
  { part: 'hebrew', weight: '400', url: () => new URL('@fontsource/heebo/files/heebo-hebrew-400-normal.woff', import.meta.url) },
  { part: 'hebrew', weight: '700', url: () => new URL('@fontsource/heebo/files/heebo-hebrew-700-normal.woff', import.meta.url) },
];
type FontFile = { part: string; weight: string; bytes: ArrayBuffer };
let fonts: Promise<FontFile[]> | null = null;
function loadFonts() {
  fonts ??= Promise.all(FONTS.map(async (f) => {
    const r = await fetch(f.url());
    if (!r.ok) throw new Error(`font ${r.status}`);
    const bytes = await r.arrayBuffer();
    document.fonts.add(await new FontFace(`semel-file-${f.part}`, bytes.slice(0), { weight: f.weight }).load());
    return { part: f.part, weight: f.weight, bytes };
  })).catch((e) => { fonts = null; throw e; });
  return fonts;
}

/** Loads what the files need ahead of the tap: an iPhone opens its share window only right after one. */
export function warmUp() {
  void Promise.all([pdfLibs(), wordLib(), loadFonts()]).catch(() => { /* tried again on the tap */ });
}

export async function makeFile(kind: FileKind, sheet: HTMLElement, name: string): Promise<File> {
  await loadFonts();
  const page = sheet.cloneNode(true) as HTMLElement;
  page.classList.add('for-file');
  page.setAttribute('aria-hidden', 'true');
  page.style.width = `${WIDTH}px`;
  page.style.fontFamily = 'semel-file-latin, semel-file-hebrew, Arial, sans-serif';
  document.body.appendChild(page);
  try {
    const data = kind === 'pdf' ? await makePdf(page, name) : await makeWord(page, name);
    // a slash or a quote can't be in a file's name
    return new File([data], `${name.replace(/[\\/:*?"<>|]/g, '-')}.${kind === 'pdf' ? 'pdf' : 'docx'}`, { type: TYPES[kind] });
  } finally {
    page.remove();
  }
}

/**
 * Hands the file over. On an iPhone or iPad: the share window ("Save to Files", mail, print), since a site opened from
 * the home screen can't download there. Everywhere else: an ordinary download.
 * 'tap': the phone wants a fresh tap first (making the file took too long).
 */
export async function deliver(file: File): Promise<'done' | 'tap'> {
  if (isIOS() && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); } catch (e) {
      const why = (e as DOMException).name;
      if (why === 'NotAllowedError') return 'tap';
      if (why !== 'AbortError') throw e; // AbortError: closed without choosing
    }
    return 'done';
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return 'done';
}

const bold = (el: Element) => Number(getComputedStyle(el).fontWeight) >= 600;
const rgbOf = (css: string) => (css.match(/[\d.]+/g) ?? ['0', '0', '0']).map(Number);

/* ---- PDF ---- */

interface Box { top: number; bottom: number }

/** Where each page starts: between rows and paragraphs, and never right after a title. */
function pageStarts(page: HTMLElement, top0: number, lines: Box[]): number[] {
  const units = [...page.querySelectorAll<HTMLElement>('tr,h2,h3,p,b,.locked')]
    .filter((el) => el.tagName === 'TR' || !el.parentElement!.closest('tr,p,h2,h3,.locked'))
    .map((el) => {
      const r = el.getBoundingClientRect();
      return { top: r.top - top0, bottom: r.bottom - top0, title: /^(H2|H3|B)$/.test(el.tagName) || !!el.closest('thead') || (el.tagName === 'TR' && !el.querySelector('td')) };
    })
    // a row longer than a page (a long text) breaks between its lines
    .flatMap((u) => (u.bottom - u.top <= HEIGHT ? [u] : [
      ...lines.filter((l) => l.top >= u.top - 1 && l.bottom <= u.bottom + 1).sort((a, b) => a.top - b.top).map((l) => ({ ...l, title: false })),
    ]));
  const starts = [0];
  units.forEach((u, i) => {
    const start = starts[starts.length - 1];
    if (u.bottom - start <= HEIGHT) return;
    let k = i;
    while (k > 0 && units[k - 1].title && units[k - 1].top > start) k--;
    if (units[k].top > start) starts.push(units[k].top);
  });
  return starts;
}

const MIRROR: Record<string, string> = { '(': ')', ')': '(', '[': ']', ']': '[', '{': '}', '}': '{', '<': '>', '>': '<', '«': '»', '»': '«' };

async function makePdf(page: HTMLElement, name: string): Promise<ArrayBuffer> {
  const [{ PDFDocument, rgb }, { default: fontkit }] = await pdfLibs();
  const files = await loadFonts();
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  doc.setTitle(name, { showInWindowTitleBar: true });
  doc.setLanguage('he');
  const font: Record<string, PDFFont> = {};
  const has: Record<string, Set<number>> = {};
  for (const f of files) {
    font[f.part + f.weight] = await doc.embedFont(f.bytes, { subset: true });
    has[f.part] ??= new Set(font[f.part + f.weight].getCharacterSet());
  }

  const at = page.getBoundingClientRect();
  // the browser has already ordered and wrapped the text: each piece is drawn where the browser put it
  const pieces: { text: string; part: string; heavy: boolean; size: number; color: string; x: number; top: number; bottom: number }[] = [];
  const range = document.createRange();
  const walk = document.createTreeWalker(page, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const el = n.parentElement!;
    const css = getComputedStyle(el);
    const heavy = bold(el), size = parseFloat(css.fontSize), color = css.color;
    const text = n.nodeValue ?? '';
    const box = (i: number, len: number) => { range.setStart(n, i); range.setEnd(n, i + len); return [...range.getClientRects()].filter((r) => r.width > 0); };
    const add = (t: string, r: DOMRect) => {
      const part = [...t].every((c) => has.latin.has(c.codePointAt(0)!)) ? 'latin' : 'hebrew';
      if (![...t].every((c) => has[part].has(c.codePointAt(0)!))) return; // a sign the font doesn't have
      pieces.push({ text: t, part, heavy, size, color, x: r.left - at.left, top: r.top - at.top, bottom: r.bottom - at.top });
    };
    for (const m of text.matchAll(/[\u0590-\u05FF]+|[A-Za-z0-9]+|[^\s\u0590-\u05FFA-Za-z0-9]/gu)) {
      const t = m[0], i = m.index;
      const rs = box(i, t.length);
      if (!rs.length) continue;
      if (t.length > 1 && rs.length > 1) { // a long word broken between lines
        [...t].forEach((c, k) => { const r = box(i + k, 1)[0]; if (r) add(c, r); });
      } else if (MIRROR[t]) {
        // a bracket inside right-to-left text is drawn the other way round
        const next = text[i + 1]?.trim() ? box(i + 1, 1)[0] : undefined;
        const prev = text[i - 1]?.trim() ? box(i - 1, 1)[0] : undefined;
        const rtl = next && next.top < rs[0].bottom ? next.left < rs[0].left : prev && prev.top < rs[0].bottom ? prev.left > rs[0].left : true;
        add(rtl ? MIRROR[t] : t, rs[0]);
      } else add(t, rs[0]);
    }
  }

  const starts = pageStarts(page, at.top, pieces);
  const cells = [...page.querySelectorAll<HTMLElement>('th,td,.locked')].map((el) => {
    const r = el.getBoundingClientRect();
    return { x: r.left - at.left, w: r.width, top: r.top - at.top, bottom: r.bottom - at.top, fill: el.tagName === 'TH' };
  });
  starts.forEach((start, i) => {
    const end = starts[i + 1] ?? Infinity;
    const p = doc.addPage([A4.w, A4.h]);
    const X = (x: number) => A4.m + x * PT;
    const Y = (y: number) => A4.h - A4.m - (y - start) * PT;
    for (const c of cells) {
      const top = Math.max(c.top, start), bottom = Math.min(c.bottom, end);
      if (bottom - top < 1) continue;
      p.drawRectangle({ x: X(c.x), y: Y(bottom), width: c.w * PT, height: (bottom - top) * PT, borderWidth: 0.5, borderColor: rgb(0.6, 0.6, 0.6), ...(c.fill && { color: rgb(0.933, 0.949, 0.953) }) });
    }
    for (const t of pieces) {
      const mid = (t.top + t.bottom) / 2;
      if (mid < start || mid >= end) continue;
      const [r, g, b] = rgbOf(t.color);
      // Heebo's letters stand about a third of their size under the middle of the line
      p.drawText(t.text, { x: X(t.x), y: Y(mid + t.size * 0.354), size: t.size * PT, font: font[t.part + (t.heavy ? '700' : '400')], color: rgb(r / 255, g / 255, b / 255) });
    }
    const num = `${i + 1} / ${starts.length}`;
    p.drawText(num, { x: (A4.w - font.latin400.widthOfTextAtSize(num, 8)) / 2, y: 20, size: 8, font: font.latin400, color: rgb(0.35, 0.35, 0.35) });
  });
  return (await doc.save()).slice().buffer as ArrayBuffer;
}

/* ---- Word ---- */

async function makeWord(page: HTMLElement, name: string): Promise<ArrayBuffer> {
  const D = await wordLib();
  const twips = (px: number) => Math.round(px * PT * 20);
  const edge = { style: D.BorderStyle.SINGLE, size: 4, color: '999999' };

  /** The text of an element, in runs: bold or not, Hebrew or Latin; a line break in it stays one. */
  const runs = (el: Element) => {
    const out: InstanceType<typeof D.TextRun>[] = [];
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const css = getComputedStyle(n.parentElement!);
      const size = Math.round(parseFloat(css.fontSize) * PT * 2);
      const [r, g, b] = rgbOf(css.color);
      const color = [r, g, b].map((x) => Math.round(x).toString(16).padStart(2, '0')).join('');
      (n.nodeValue ?? '').split('\n').forEach((line, i) => {
        if (i && css.whiteSpaceCollapse !== 'collapse') out.push(new D.TextRun({ break: 1 }));
        for (const [t] of line.matchAll(/[A-Za-z][A-Za-z0-9@._+-]*(?: [A-Za-z][A-Za-z0-9@._+-]*)*|(?:(?![A-Za-z]).)+/g))
          out.push(new D.TextRun({ text: t, bold: bold(n!.parentElement!), size, color, font: 'Arial', rightToLeft: !/[A-Za-z]/.test(t) }));
      });
    }
    return out;
  };
  const para = (el: Element, o: { heading?: 1 | 2; center?: boolean; tight?: boolean; keepNext?: boolean } = {}) => new D.Paragraph({
    children: runs(el),
    bidirectional: true,
    alignment: o.center ? D.AlignmentType.CENTER : D.AlignmentType.START,
    heading: o.heading === 1 ? D.HeadingLevel.HEADING_1 : o.heading === 2 ? D.HeadingLevel.HEADING_2 : undefined,
    keepNext: !!o.heading || o.keepNext,
    spacing: o.tight ? { before: 0, after: 0 } : { before: o.heading === 2 ? 240 : 60, after: o.heading === 1 ? 200 : 80 },
  });
  const table = (el: HTMLTableElement) => {
    const rows = [...el.rows];
    const widest = rows.reduce((a, r) => (r.cells.length > a.cells.length ? r : a), rows[0]);
    return new D.Table({
      visuallyRightToLeft: true,
      layout: D.TableLayoutType.FIXED,
      width: { size: twips(WIDTH), type: D.WidthType.DXA },
      columnWidths: [...widest.cells].map((c) => twips(c.getBoundingClientRect().width)),
      rows: rows.map((r) => new D.TableRow({
        cantSplit: r.getBoundingClientRect().height < HEIGHT / 2,
        tableHeader: r.parentElement!.tagName === 'THEAD',
        children: [...r.cells].map((c) => new D.TableCell({
          columnSpan: c.colSpan,
          width: { size: twips(c.getBoundingClientRect().width), type: D.WidthType.DXA },
          borders: { top: edge, bottom: edge, left: edge, right: edge },
          margins: { top: 50, bottom: 50, left: 90, right: 90 },
          shading: c.tagName === 'TH' ? { type: D.ShadingType.CLEAR, fill: 'EEF2F3', color: 'auto' } : undefined,
          children: [para(c, { tight: true, center: c.classList.contains('c') })],
        })),
      })),
    });
  };
  const blocks: (DocxParagraph | DocxTable)[] = [];
  const read = (el: Element) => {
    for (const c of el.children) {
      if (c.tagName === 'H2') blocks.push(para(c, { heading: 1, center: true }));
      else if (c.tagName === 'H3') blocks.push(para(c, { heading: 2 }));
      else if (c.tagName === 'P' || c.classList.contains('locked')) blocks.push(para(c));
      else if (c.tagName === 'B') blocks.push(para(c, { keepNext: true }));
      else if (c instanceof HTMLTableElement) {
        // Word joins two tables that touch
        if (blocks[blocks.length - 1] instanceof D.Table) blocks.push(new D.Paragraph({ spacing: { before: 0, after: 80 } }));
        blocks.push(table(c));
      } else read(c);
    }
  };
  read(page);
  const doc = new D.Document({
    title: name,
    creator: 'מערכת סמ״ל',
    sections: [{ properties: { page: { size: { width: twips(A4.w / PT), height: twips(A4.h / PT) }, margin: { top: 850, bottom: 850, left: 850, right: 850 } } }, children: blocks }],
  });
  return (await D.Packer.toBlob(doc)).arrayBuffer();
}
