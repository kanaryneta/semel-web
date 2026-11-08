/**
 * Makes public/mashov-sample.xlsx: a file shaped like a Mashov export, with invented students, to try the upload with.
 *   npx tsx scripts/mashov-sample.ts
 */
import { writeFileSync } from 'node:fs';
import * as XLSX from 'xlsx';
import { makeId } from '../src/lib/util';

const H = ['ת.ז.', 'שם משפחה', 'שם פרטי', 'כיתה', 'תאריך לידה', 'ארץ לידה', 'יישוב', 'כתובת', 'שם הורה 1', 'נייד הורה 1', 'דוא"ל הורה 1', 'שם הורה 2', 'נייד הורה 2', 'דוא"ל הורה 2'];
const KIDS: [string, string, string, string, string][] = [
  ['ז\' 1', 'אלון', 'יעלה', 'רחובות', 'הנשיא 5'], ['ז\' 1', 'ברקוביץ', 'עידו', 'רחובות', 'הרצל 80'], ['ז\' 1', 'גדסי', 'תהל', 'נס ציונה', 'ויצמן 2'],
  ['ז\' 1', 'דורון', 'אליאב', 'רחובות', 'בילו 14'], ['ז\' 2', 'הורוביץ', 'נויה', 'רחובות', 'יעקב 3'], ['ז\' 2', 'זכאי', 'אור', 'נס ציונה', 'הבנים 9'],
  ['ז\' 2', 'חביב', 'מאיה', 'רחובות', 'הדקל 21'], ['ז\' 2', 'טייב', 'רון', 'רחובות', 'סירני 7'],
];
const P1 = ['אורנה', 'גלעד', 'שני', 'אייל', 'מיכל', 'יניב', 'לימור', 'עמרי'];
const P2 = ['דודי', 'הילה', 'אסף', 'נועה', 'רז', 'סיון', 'תומר', 'ליאת'];
const rows = KIDS.map(([cls, last, first, city, street], i) => [
  +makeId(String(32741000 + i * 1789)), last, first, cls, new Date(2013, (i * 5) % 12, 1 + ((i * 7) % 27)), 'ישראל', city, street,
  `${P1[i]} ${last}`, `05${i % 3}-55500${i}${i}`, `p1.${i + 1}@example.com`, `${P2[i]} ${last}`, `054-66600${i}${i}`, `p2.${i + 1}@example.com`,
]);
const ws = XLSX.utils.aoa_to_sheet([['רשימת תלמידים - שכבה ז׳ (נתונים מומצאים לניסיון)'], [], H, ...rows], { cellDates: true, dateNF: 'dd/mm/yyyy' });
ws['!cols'] = H.map(() => ({ wch: 14 }));
const wb = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(wb, ws, 'תלמידים');
writeFileSync('public/mashov-sample.xlsx', XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
console.log('public/mashov-sample.xlsx');
