/** Builds the demo's starting data: previous-period ratings (not for ז׳, their first year here), and some current work. */
import type { DomainKey, Ratings, RoleKey, StudentRecord } from '../types';
import { BASE_TAGS, DOMAINS, DOMAIN_ORDER, isDomain } from '../config/tik';
import { HOMEROOM, LEVEL, ROLES, SEED_REMOVED, SEED_SEMEL, STUDENTS, gradeOf, inGrade } from '../config/demoSchool';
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
      languages: si === 4 ? 'עברית|צרפתית' : 'עברית', sector: 'יהודי',
      p1edu: 'תואר ראשון', p1work: 'עובד/ת', p2edu: 'בגרות', p2work: 'עובד/ת',
      marital: si === 1 ? 'גרושים' : 'נשואים', livesWith: si === 1 ? 'משמורת משותפת' : '',
      ...(si === 1 && { p2away: '1', p2city: 'רחובות', p2street: 'הרצל 80' }),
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
  Object.assign(recs[3].form.tests, { a7r: '52', a7w: '48', a7rl: 'נמוכה מבסיסית', a7wl: 'נמוכה', mmd: '2026-09-20', mm: '61', mmh: 'קושי בשאלות מילוליות.', mms: 'שולט בארבע פעולות החשבון.' });
  Object.assign(recs[3].form.makav, { date: '2026-10-08', t1r: 'נמוך מהממוצע', t1a: 'נמוך מאוד', t2r: 'נמוך מהממוצע', t2a: 'נמוך מהממוצע' });
  Object.assign(recs[8].form.tests, { a7r: '55', a7w: '50', a7rl: 'בסיסית', a7wl: 'נמוכה' });
  fillDomain(3, 'reading', 'matal', '2026-11-02');
  recs[0].strengths = { ...draftStrengths(recs[0]), ok: true };

  // יונתן: the team is working with him. Background, a diagnosis, two interventions, a discussion and evidence.
  Object.assign(recs[3].form.development, { preg: 'תקין', birth: 'תקין', motor: 'תקין', lang: 'לא תקין', langn: 'דיבור מאוחר, טיפול קלינאית תקשורת בגן', med: 'נעשו בדיקות', medT: 'בדיקת ראייה|קלינאית תקשורת', m0d: '2025-06-10', m0f: 'תקין', m3d: '2018-03-01', m3f: 'עיכוב שפתי קל', m3r: 'המשך טיפול שנה', ill: 'אין', meds: 'אין' });
  recs[3].lists.diagnoses.push({ id: 'seed-d3', by: ROLES.yoetzet.name, date: '2026-09-28', v: { date: '2024-05-12', by: 'ד״ר אלה שמיר', type: 'דידקטי', init: 'ההורים', reason: 'קושי בקריאה ובהבנת הנקרא', summary: 'קצב קריאה איטי, הבנה טובה בהקראה. כוחות בחשיבה מתמטית.', recs: 'הארכת זמן, הקראת שאלון' } });
  recs[3].lists.interventions.push(
    { id: 'seed-i1', by: 'רונית לוי', date: '2026-10-05', v: { itype: 'הכלה לימודית', kind: 'בכיתה', giverC: 'מחנך/ת', start: '2026-10-05', area: 'קריאה והבנת הנקרא', reason: 'קצב קריאה איטי, מתקשה בהוראות כתובות', goals: 'הבנת הוראות כתובות בלי תיווך', desc: 'הוראות מודגשות ומחולקות לשלבים, בדיקה שקרא לפני שמתחיל', measure: 'מתחיל לעבוד לבד ב-3 מתוך 4 מטלות' } },
    { id: 'seed-i2', by: ROLES.matal.name, date: '2026-10-12', v: { itype: 'הכלה לימודית', kind: 'בשיעור, פרטני או קבוצתי', giver: 'מת״לית', start: '2026-10-12', freq: 'שעתיים', area: 'קריאה והבנת הנקרא|כתיבה והבעה בכתב', reason: 'פער בעמי״ת ז׳', goals: 'שיפור דיוק הקריאה והבנת טקסט עיוני', desc: 'קבוצה של 4 תלמידים, טקסטים מדורגים', measure: 'עלייה ברמת הביצוע במבדק חוזר' } },
  );
  recs[3].lists.discussions.push({ id: 'seed-c1', by: 'רונית לוי', date: '2026-10-27', v: { date: '2026-10-27', type: 'ישיבה פדגוגית', who: 'מחנך/ת|מת״לית|יועץ/ת', text: 'הוחלט על קבוצת קריאה אצל המת״לית ומעקב עד המחצית.' } });
  recs[3].lists.files.push({ id: 'seed-f1', by: ROLES.matal.name, date: '2026-10-08', v: { note: 'גיליון ציונים, סוף כיתה ו׳', file: 'תעודה-ו.pdf', date: '2026-10-08' } });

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
  // only students on the Semel list (or recently taken off it) have a file: the others keep last year's ratings and nothing else
  const listed = new Set([...SEED_SEMEL, ...SEED_REMOVED].map((e) => e.sid));

  // the class view: עמי״ת scores and an intervention or two for most of the listed students
  const score = (si: number) => String(Math.round(Math.max(30, Math.min(98, 40 + LEVEL[si] * 9 + (R() * 2 - 1) * 12))));
  const rLevel = (n: number) => (n >= 80 ? 'מתקדמת' : n >= 65 ? 'תקינה' : n >= 50 ? 'בסיסית' : 'נמוכה מבסיסית');
  const wLevel = (n: number) => (n >= 85 ? 'טובה מאוד' : n >= 70 ? 'טובה' : n >= 55 ? 'בסיסית' : n >= 45 ? 'נמוכה' : 'נמוכה מאוד');
  const ITYPES = ['סל אישי', 'הכלה לימודית', 'הכלה רגשית-חברתית', 'שילוב', 'אל״ה'];
  const GIVER: Record<string, string> = { 'סל אישי': 'מורה פרטנית', 'הכלה לימודית': 'מת״לית', 'הכלה רגשית-חברתית': 'יועץ/ת', 'שילוב': 'מורת שילוב', 'אל״ה': 'מורה אל״ה' };
  [...listed].sort((a, b) => a - b).forEach((si) => {
    const t = recs[si].form.tests;
    const ps = gradeOf(STUDENTS[si].cls) === 'ט׳' ? ['a7', 'a9'] : ['a7'];
    ps.forEach((p) => {
      if (t[`${p}r`]) return;
      if (R() < 0.12) { t[`${p}na`] = '1'; return; }
      const r = score(si);
      const w = score(si);
      Object.assign(t, { [`${p}r`]: r, [`${p}w`]: w, [`${p}rl`]: rLevel(+r), [`${p}wl`]: wLevel(+w) });
    });
    if (recs[si].lists.interventions.length || R() < 0.3) return;
    // one intervention type per student
    const itype = ITYPES[Math.floor(R() * ITYPES.length)];
    recs[si].lists.interventions.push({
      id: `seed-ci${si}`, by: ROLES.matal.name, date: '2026-10-15',
      v: { itype, kind: 'בשיעור, פרטני או קבוצתי', giver: GIVER[itype], start: '2026-10-15', freq: 'שעה' },
    });
  });
  return recs.map((r, si) => (listed.has(si) ? r : { ...emptyRec(), prev: r.prev }));
}
