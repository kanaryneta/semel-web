/** Builds the demo's starting data: previous-period ratings (not for ז׳, their first year here), and some current work. */
import type { DomainKey, Ratings, RoleKey, StudentRecord } from '../types';
import { BASE_TAGS, DOMAINS, DOMAIN_ORDER, isDomain } from '../config/tik';
import { HOMEROOM, LEVEL, ROLES, SEED_SEMEL, STUDENTS, gradeOf, inGrade } from '../config/demoSchool';
import { draftStrengths, emptyRec } from './logic';
import { clamp15, rng } from './util';

export function seed(): StudentRecord[] {
  const R = rng(20261104);
  const recs = STUDENTS.map(() => emptyRec());

  // each student's baseline per statement; it becomes last year's ratings, except in ז׳ (their first year here)
  const base: Ratings[] = recs.map((r, si) => {
    const b: Ratings = {};
    DOMAIN_ORDER.forEach((d) => {
      const prev: Record<number, number> = {};
      DOMAINS[d].items.forEach((it, ii) => { prev[ii] = it.alert ? 5 : clamp15(LEVEL[si] + (R() * 2 - 1) * 0.9); });
      b[d] = prev;
    });
    if (gradeOf(STUDENTS[si].cls) !== 'ז׳') r.prev = b;
    return b;
  });

  const fillDomain = (si: number, d: DomainKey, role: RoleKey, date: string, name?: string) => {
    const r = recs[si];
    const cur: Record<number, number> = {};
    DOMAINS[d].items.forEach((it, ii) => { cur[ii] = it.alert ? 5 : clamp15(base[si][d]![ii] + (R() * 2 - 1) * 0.7); });
    r.cur[d] = cur;
    r.by[d] = [name ? { role, date, name } : { role, date }];
  };
  const fillPersonal = (si: number) => {
    Object.assign(recs[si].form.personal, {
      languages: si === 4 ? 'עברית, צרפתית' : 'עברית', sector: 'יהודי',
      p1edu: 'תואר ראשון', p1work: 'עובד/ת', p2edu: 'תיכונית', p2work: 'עובד/ת',
      marital: si === 1 ? 'גרושים' : 'נשואים', livesWith: si === 1 ? 'משמורת משותפת, שבוע אצל כל הורה' : '',
    });
  };
  const fillOpening = (si: number) => {
    DOMAIN_ORDER.forEach((d) => {
      const vals = Object.values(base[si][d]!);
      recs[si].opening[d] = vals.reduce((a, b) => a + b, 0) / vals.length >= 4.2;
    });
  };

  // נועה: the homeroom teacher finished her file
  fillPersonal(0); fillOpening(0);
  recs[0].form.hobbies.tags = ['שירה', 'תנועת נוער', 'רובוטיקה'];
  recs[0].form.hobbies.text = 'מנגנת בפסנתר כבר חמש שנים ומופיעה בטקסים של בית הספר.';
  recs[0].convos.student.push({ date: '2026-10-14', text: 'שיחת היכרות לתחילת השנה. מרגישה טוב בכיתה, רוצה להצטרף למועצת התלמידים.' });
  recs[0].convos.parents.push({ date: '2026-10-21', text: 'שיחה טלפונית עם האם. אין דאגות מיוחדות, ביקשה עדכון על מגמות בכיתה ט׳.' });
  ROLES.mechanech.sections.forEach((d) => { if (isDomain(d) && !recs[0].opening[d]) fillDomain(0, d, 'mechanech', '2026-10-28'); });

  // איתי: in progress
  fillPersonal(1); fillOpening(1);
  recs[1].form.hobbies.tags = ['כדורגל'];
  recs[1].form.hobbies.text = 'משחק בקבוצת הנוער של העיר.';
  (['listen', 'oral', 'attention'] as DomainKey[]).forEach((d) => { if (!recs[1].opening[d]) fillDomain(1, d, 'mechanech', '2026-11-01'); });

  // מאיה, תמר: only the personal page
  fillPersonal(2); fillPersonal(4); fillOpening(4);

  // the English teacher has filled the first five
  [0, 1, 2, 3, 4].forEach((si) => { if (!recs[si].opening.english) fillDomain(si, 'english', 'english', '2026-10-30'); });

  // the learning-disabilities coordinator
  Object.assign(recs[3].form.tests, { a7r: '52', a7w: '48', a7rl: 'נמוכה מבסיסית', a7wl: 'נמוכה', mm: '61', mmn: 'קושי בשאלות מילוליות. שולט בארבע פעולות החשבון.' });
  Object.assign(recs[8].form.tests, { a7r: '55', a7w: '50', a7rl: 'בסיסית', a7wl: 'נמוכה' });
  fillDomain(3, 'reading', 'matal', '2026-11-02');
  recs[0].strengths = { ...draftStrengths(recs[0]), ok: true };

  // the two other classes, filled by their own homeroom teachers
  for (let si = 10; si < STUDENTS.length; si++) {
    const hr = HOMEROOM[STUDENTS[si].cls];
    const x = R();
    if (x < 0.75) {
      fillPersonal(si);
      recs[si].form.hobbies.tags = [0, 1].map(() => BASE_TAGS[Math.floor(R() * BASE_TAGS.length)]).filter((t, k, a) => a.indexOf(t) === k);
    }
    if (x < 0.55) {
      fillOpening(si);
      (['listen', 'oral', 'attention', 'motivation'] as DomainKey[]).forEach((d) => { if (!recs[si].opening[d]) fillDomain(si, d, 'mechanech', '2026-10-29', hr); });
    }
    if (x < 0.3) {
      (['emotional', 'social', 'behavior'] as DomainKey[]).forEach((d) => { if (!recs[si].opening[d]) fillDomain(si, d, 'mechanech', '2026-10-31', hr); });
      recs[si].convos.student.push({ date: '2026-10-12', text: 'שיחת היכרות לתחילת השנה.' });
      recs[si].convos.parents.push({ date: '2026-10-19', text: 'שיחה עם ההורים לקראת המחצית.' });
      recs[si].strengths = { ...draftStrengths(recs[si]), ok: true };
    }
    if (R() < 0.4 && inGrade(STUDENTS[si]) && !recs[si].opening.english) fillDomain(si, 'english', 'english', '2026-10-30');
  }
  // רונית teaches maths in ח׳1–ח׳3 (and ז׳3, ט׳1): started in her own class, ח׳1, ח׳2 and ז׳3
  [0, 2, 10, 11, 20, 21, 22, 30, 31].forEach((si) => {
    if (recs[si].opening.math) return;
    fillDomain(si, 'math', 'mechanech', '2026-11-03');
    // in her homeroom class she fills it as the homeroom teacher; elsewhere as the maths teacher
    if (STUDENTS[si].cls !== 'ח׳3') recs[si].by.math![0].as = 'מורה למתמטיקה';
  });
  // only students on the Semel list have a file: the others keep last year's ratings and nothing else
  const listed = new Set(SEED_SEMEL.map((e) => e.sid));
  return recs.map((r, si) => (listed.has(si) ? r : { ...emptyRec(), prev: r.prev }));
}
