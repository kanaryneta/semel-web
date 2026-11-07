/** Saving the official file (the `.sheet` on the full-file screen) as Word or PDF. */

const WORD_CSS = `
  body{font-family:Arial,'Arial Hebrew',sans-serif;font-size:11pt;color:#000;direction:rtl}
  h2{font-size:16pt;text-align:center;margin:0 0 12pt}
  h3{font-size:13pt;margin:14pt 0 6pt}
  p{margin:4pt 0}
  table{width:100%;border-collapse:collapse;margin:4pt 0 8pt}
  th,td{border:1px solid #888;padding:4pt 5pt;text-align:right;vertical-align:top;font-size:10pt}
  th{background:#EEF2F3}
  td.c{text-align:center;width:50pt}
  .small{font-size:9pt}
  .muted{color:#555}
  .locked{border:1px dashed #888;padding:6pt;color:#555}
`;

/**
 * A Word file built from the sheet's HTML. Word opens HTML saved as .doc and keeps
 * the tables, the right-to-left direction and the headings, so no library is needed.
 */
export function downloadWord(sheet: HTMLElement, fileName: string) {
  const copy = sheet.cloneNode(true) as HTMLElement;
  // Word reads the direction from each block, not from the page
  copy.querySelectorAll('table,p,h2,h3,div,th,td').forEach((el) => el.setAttribute('dir', 'rtl'));
  const html =
    '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">' +
    `<head><meta charset="utf-8"><title>${fileName}</title>` +
    '<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom></w:WordDocument></xml><![endif]-->' +
    `<style>@page{size:A4;margin:2cm}${WORD_CSS}</style></head>` +
    `<body dir="rtl" lang="he">${copy.innerHTML}</body></html>`;
  const blob = new Blob(['﻿', html], { type: 'application/msword' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${fileName}.doc`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * The print dialog with only the sheet on the page (styles.css, `html.print-sheet`).
 * Choosing "Save as PDF" there gives a PDF named after the student, with Hebrew
 * text rendered by the browser itself.
 */
export function printSheet(fileName: string) {
  const root = document.documentElement;
  const title = document.title;
  const done = () => {
    root.classList.remove('print-sheet');
    document.title = title;
    window.removeEventListener('afterprint', done);
  };
  root.classList.add('print-sheet');
  document.title = fileName; // the browser suggests the title as the PDF's name
  window.addEventListener('afterprint', done);
  window.print();
  // some browsers (iOS) return from print() before the dialog closes and never fire afterprint
  setTimeout(() => { if (root.classList.contains('print-sheet') && !matchMedia('print').matches) done(); }, 60_000);
}
