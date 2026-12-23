import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ALL_CLASSES, CLASS_HATS, GRADE_ROLES, HATS, NEW_ROLES, PER_GRADE, ROLE_LABEL, ROLE_ORDER, SCHOOL_ROLES, STUDENTS, allGrades, gradeOf, gradesLabel, gradesOf, hasRole, idsOf,
  rolesOf, studentsIn, type HatKey,
} from '../config/demoSchool';
import { yearLabel } from '../config/archive';
import { SERVER } from '../lib/remote';
import { showPhone } from '../lib/phone';
import { fmtDate } from '../lib/util';
import { useStore } from '../store';
import type { RoleKey, User } from '../types';
import { ConfirmDialog, Drawer } from './common';
import { ExcelImport } from './ExcelImport';
import { PhoneDialog } from './PhoneDialog';
import { Slide } from './Slide';
import { TeacherPicker, type PickOpt } from './TeacherPicker';

const NONE = 'לא שובץ/ה';
type Slot = { cls: string; hat: HatKey };
/** The new-teacher form: from a place to fill (or not), with what was typed in the search. */
type Adding = { slot?: Slot; typed?: string };

const gapText = (n: number) => (n === 1 ? 'מקום אחד לא שובץ' : `${n} מקומות לא שובצו`);

/** Scrolls to an empty place inside `root` (the n-th, going round), and marks it for a moment. */
function toGap(root: HTMLElement | null, n: number) {
  const all = [...(root?.querySelectorAll<HTMLElement>('.input.gap, .slot .chip.bad') ?? [])];
  const el = all[n % all.length];
  if (!el) return;
  el.scrollIntoView({ block: 'center' });
  const box = el.closest<HTMLElement>('.picker') ?? el;
  root!.querySelectorAll('.flash').forEach((x) => x.classList.remove('flash'));
  void box.offsetWidth; // so that the mark runs again
  box.classList.add('flash');
  // with a mouse and keyboard the list opens, ready for typing; on a phone the keyboard would cover the place
  if (el.matches('input') && matchMedia('(pointer:fine)').matches) el.focus({ preventScroll: true });
}

/**
 * The inclusion coordinator (and the grade coordinator): who does what in each class.
 * One tab per grade; each class has its homeroom teacher, two maths groups, two English groups and the support staff.
 * Three tabs: the places, the staff pool (with new teachers and passwords), and taking in Excel files. A teacher who left is replaced from it, everywhere at once; a teacher not in the system yet is added.
 */
export function StaffView() {
  const s = useStore();
  // the inclusion coordinator works with the whole middle school; the grade coordinator with her grade
  const classes = s.addsStaff ? ALL_CLASSES : s.myGradeClasses();
  const grades = [...new Set(classes.map(gradeOf))].sort((x, y) => x.localeCompare(y, 'he'));
  const [grade, setGrade] = useState<string | null>(grades.length === 1 ? grades[0] : null);
  const [tab, setTab] = useState<'places' | 'pool' | 'import'>('places');
  /** the password reset section (the inclusion coordinator, on the server) */
  const [reset, setReset] = useState(false);
  /** what is taken in from an Excel file: students from Mashov, or teachers */
  const [file, setFile] = useState<'students' | 'teachers'>(s.importsPupils ? 'students' : 'teachers');
  const [adding, setAdding] = useState<Adding | null>(null);
  const [swap, setSwap] = useState<string | null>(null);
  /** the teacher being taken off the staff */
  const [removing, setRemoving] = useState<string | null>(null);
  /** the teacher whose password is being reset (to a temporary one) */
  const [resetFor, setResetFor] = useState<User | null>(null);
  const gapsIn = (c: string) => CLASS_HATS.filter((h) => !s.assigned(c, h)).length;
  // the grade's own coordinator and counsellor count as places too
  const teamGaps = (g: string) => PER_GRADE.filter((rk) => !s.gradeHolders(rk, g).length).length;
  const onNew = (slot: Slot, typed: string) => setAdding({ slot, typed });

  const section = useRef<HTMLElement>(null);
  /** which empty place to go to: each click on the same grade goes on to the next one */
  const [jump, setJump] = useState<{ grade: string; n: number } | null>(null);
  useEffect(() => { if (jump) toGap(section.current, jump.n); }, [jump]);

  return (
    <div className="stack" style={{ gap: '1.5rem' }}>
      <div className="stack" style={{ gap: '.75rem' }}>
        <h1>שיבוץ מורים</h1>
        <Slide className="tabs" role="group" aria-label="שיבוץ, מאגר וייבוא" style={{ alignSelf: 'flex-start' }}>
          <button aria-pressed={tab === 'places'} onClick={() => setTab('places')}>שיבוץ</button>
          <button aria-pressed={tab === 'pool'} onClick={() => setTab('pool')}>מאגר <span className="num">({s.data.users.length})</span></button>
          {(s.addsStaff || s.importsPupils) && <button aria-pressed={tab === 'import'} onClick={() => setTab('import')}>ייבוא</button>}
        </Slide>
      </div>

      {tab === 'pool' && (
        <>
          {s.addsStaff && (
            <div className="row">
              <button className="btn primary" onClick={() => setAdding({})}>+ הוספת מורה חדש/ה</button>
              {SERVER && (
                <button className="btn" aria-expanded={reset} aria-controls="staff-reset" onClick={() => setReset(!reset)}>
                  {reset ? 'הסתרת איפוס סיסמה' : 'איפוס סיסמה'}
                </button>
              )}
            </div>
          )}
          {reset && <ResetCard onClose={() => setReset(false)} />}
          <Pool onSwap={setSwap} onRemove={setRemoving} />
        </>
      )}

      {tab === 'import' && (
        <>
          {s.addsStaff && s.importsPupils && (
            <div className="domchips" role="group" aria-label="מה מייבאים">
              <button aria-pressed={file === 'students'} onClick={() => setFile('students')}>תלמידים ממשוב</button>
              <button aria-pressed={file === 'teachers'} onClick={() => setFile('teachers')}>מורים מאקסל</button>
            </div>
          )}
          <ExcelImport key={file} kind={file} />
        </>
      )}

      {tab === 'places' && (
        <>
          <details className="more">
            <summary>איך משבצים</summary>
            <p className="muted">
              בוחרים שכבה, ובכל כיתה משבצים מחנך/ת, מורים למתמטיקה ולאנגלית בכל הקבצה, ואת צוות השילוב והליווי.
              כל מורה רואה במערכת רק את התלמידים שלו/ה. מורה שהתחלף/ה: מקלידים את שם המחליף/ה במקומו/ה. מה שכבר מולא נשאר בתיק, בשם מי שמילא/ה.
            </p>
          </details>
          <div className="grade-tabs" role="group" aria-label="בחירת שכבה">
            {grades.map((g) => {
              const cs = classes.filter((c) => gradeOf(c) === g);
              const gaps = cs.reduce((n, c) => n + gapsIn(c), teamGaps(g));
              return (
                <div key={g} className={`card grade-tab${grade === g ? ' on' : ''}`}>
                  <button className="stretch" aria-pressed={grade === g} onClick={() => setGrade(grade === g ? null : g)}>שיבוץ שכבת {g}</button>
                  <span className="small muted">{cs.length === 1 ? `כיתה ${cs[0]}` : `${cs.length} כיתות: ${cs.join(', ')}`}</span>
                  {gaps ? (
                    <button className="chip bad gap-go" aria-label={`שכבת ${g}: ${gapText(gaps)}, מעבר למקום החסר`}
                      onClick={() => { setGrade(g); setJump((j) => ({ grade: g, n: j?.grade === g ? j.n + 1 : 0 })); }}>{gapText(gaps)} ←</button>
                  ) : <span className="chip done">הכול משובץ</span>}
                </div>
              );
            })}
          </div>

          {grade ? (
            <section className="stack" aria-label={`שיבוץ שכבת ${grade}`} ref={section}>
              <GradeTeam grade={grade} />
              <div className="units">
                {classes.filter((c) => gradeOf(c) === grade).map((c) => <ClassCard key={c} cls={c} onNew={onNew} />)}
              </div>
            </section>
          ) : <p className="muted">בחרו שכבה כדי לראות את הכיתות שלה ולשבץ בהן מורים.</p>}

          <SchoolRoles />

          {s.addsStaff && <YearEnd />}
        </>
      )}

      {adding && <NewTeacher slot={adding.slot} typed={adding.typed} onClose={() => setAdding(null)} onAdded={(u) => { if (SERVER) setResetFor(u); }} />}
      {resetFor && <ResetDialog user={resetFor} onClose={() => setResetFor(null)} />}
      {swap && <SwapDialog from={swap} onClose={() => setSwap(null)} />}
      {removing && <RemoveDialog name={removing} onClose={() => setRemoving(null)} />}
    </div>
  );
}

/**
 * What happens on 1.7, by itself. The demo can't wait for July: the button runs it now.
 */
function YearEnd() {
  const s = useStore();
  const [ask, setAsk] = useState(false);
  const next = s.nextRollover;
  const t = STUDENTS.filter((st) => gradeOf(st.cls) === 'ט׳');
  const tFiles = t.filter((st) => s.inSemel(st.i)).length;
  const rolled = s.data.rolled;
  const z = ALL_CLASSES.filter((c) => gradeOf(c) === 'ז׳');
  return (
    <section className="card stack" aria-label="סוף שנה">
      <div className="stack" style={{ gap: '.1rem' }}>
        <h2>סוף שנה: עולים שכבה</h2>
        <p className="small muted">קורה מעצמו בכל שנה ב-1.7. הפעם הבאה: <b>{fmtDate(next)}</b>, בסוף שנת {s.yearLabel}.</p>
      </div>
      <ul className="year-end">
        <li><b>תלמידי ט׳</b> מסיימים: התיקים שלהם נסגרים ועוברים לארכיון, לקריאה בלבד.</li>
        <li><b>כל שאר התלמידים</b> עולים שכבה באותו מספר כיתה (ז׳3 ← ח׳3, ח׳1 ← ט׳1), עם התיק שלהם. הדירוגים של השנה נשמרים כ״השנה הקודמת״, ומתחילים שנה חדשה.</li>
        <li><b>המורים עולים עם הכיתות:</b> מי שמשובץ/ת בשכבת ז׳ עובר/ת לח׳, ומי שבח׳ עובר/ת לט׳. השיבוצים של ט׳ מתפנים.</li>
        <li><b>רכזות השכבה והיועצות עולות עם השכבה שלהן.</b> מי שליוותה את ט׳ מקבלת את שכבת ז׳ החדשה.</li>
        <li><b>כיתות ז׳ מתרוקנות</b> ומחכות לשיבוץ מחדש של כל המורים.</li>
      </ul>
      {rolled && <p className="small">מעבר השנה האחרון: {fmtDate(rolled.on)}, לשנת {rolled.year}{rolled.auto ? ' (אוטומטית)' : ' (מכפתור ההדגמה)'}.</p>}
      <div className="row">
        <button className="btn" onClick={() => setAsk(true)}>הדגמה: מעבר שנה עכשיו</button>
        <span className="small muted">כדי לראות מה יקרה ב-{fmtDate(next)}, בלי לחכות. ״איפוס נתוני ההדגמה״ למטה מחזיר הכול.</span>
      </div>
      {ask && (
        <ConfirmDialog title={`לעבור לשנת ${yearLabel(s.school.year + 1)}?`} yes="מעבר שנה" onYes={() => s.rollover(false)} onClose={() => setAsk(false)}>
          <ul className="year-end">
            <li>{t.length} תלמידי ט׳ מסיימים{tFiles ? `, ו-${tFiles} תיקי סמ״ל עוברים לארכיון` : ''}.</li>
            <li>כל שאר התלמידים עולים שכבה, והמורים עולים איתם.</li>
            <li>כיתות ז׳ ({z.join(', ') || 'אין'}) נשארות בלי מורים, לשיבוץ מחדש.</li>
          </ul>
          <p className="small muted">בגרסה האמיתית זה קורה רק ב-1.7, ואין כפתור כזה.</p>
        </ConfirmDialog>
      )}
    </section>
  );
}

/** Who to hand a role to: anyone who doesn't have it yet (a teacher keeps her classes, with the role on top). */
function roleCandidates(s: ReturnType<typeof useStore>, has: (u: User) => boolean): PickOpt[] {
  return s.data.users.filter((u) => !hasRole(u, 'hachala') && !has(u)).sort(byRole)
    .map((u) => ({ name: u.name, sub: s.titleOf(u), group: 'להעביר את התפקיד ל:' }));
}

/** One role's row(s): who has it (there can be more than one, e.g. two counsellors), and for the inclusion coordinator a picker to hand it over. */
function RoleRows({ rk, holders, label, opts, onPick }: { rk: RoleKey; holders: User[]; label: string; opts: PickOpt[]; onPick: (from: string | null, to: string) => void }) {
  const s = useStore();
  return <>{(holders.length ? holders : [null]).map((h, k) => {
    const self = h?.tz === s.me.tz;
    return (
      <div className="slot" key={`${rk}-${h?.tz ?? 'none'}`}>
        <span className="slot-l">{k === 0 && <b>{ROLE_LABEL[rk]}</b>}</span>
        {s.addsStaff && !self ? (
          <TeacherPicker label={`${label}${h ? `: ${h.name}` : ''}`} value={h?.name ?? ''} empty={h ? undefined : NONE} gap={!h}
            opts={opts} onPick={(name) => name && onPick(h?.name ?? null, name)} />
        ) : <span>{h?.name ?? <span className="chip bad">{NONE}</span>}{self && <span className="small muted"> (את/ה)</span>}</span>}
      </div>
    );
  })}</>;
}

/** The grade's own coordinator and counsellor, at the top of the grade. Only the inclusion coordinator hands these over. */
function GradeTeam({ grade }: { grade: string }) {
  const s = useStore();
  return (
    <div className="card stack" style={{ gap: '.75rem' }}>
      <div className="stack" style={{ gap: '.1rem' }}>
        <h3>צוות שכבת {grade}</h3>
        <p className="small muted">
          לכל שכבה רכזת ויועצת משלה. הן רואות את כל הכיתות של שכבת {grade}, ועולות איתה כל שנה.{' '}
          {s.addsStaff ? 'כשמחליפים, מי שהיה/הייתה בתפקיד נשאר/ת בצוות כמורה (ובשכבות האחרות שלו/ה, אם יש).' : 'רק רכזת ההכלה מחליפה אותן.'}
        </p>
      </div>
      <div className="slots">
        {PER_GRADE.map((rk) => {
          const hs = s.gradeHolders(rk, grade);
          return (
            <RoleRows key={rk} rk={rk} holders={hs} label={`${ROLE_LABEL[rk]} שכבת ${grade}`}
              opts={roleCandidates(s, (u) => gradesOf(u, rk).includes(grade))} onPick={(from, to) => s.setGradeRole(rk, from, to, grade)} />
          );
        })}
        {s.addsStaff && s.gradeHolders('yoetzet', grade).length > 0 && (
          <div className="slot">
            <span className="slot-l" />
            <TeacherPicker label={`יועצת נוספת לשכבת ${grade}`} value="" empty="+ יועצת נוספת" opts={roleCandidates(s, (u) => gradesOf(u, 'yoetzet').includes(grade))}
              onPick={(name) => name && s.setGradeRole('yoetzet', null, name, grade)} />
          </div>
        )}
      </div>
    </div>
  );
}

/** The roles for the whole school: the inclusion coordinator and the learning-disabilities coordinator. */
function SchoolRoles() {
  const s = useStore();
  return (
    <div className="card stack" style={{ gap: '.75rem' }}>
      <div className="stack" style={{ gap: '.1rem' }}>
        <h2>תפקידים בכל בית הספר</h2>
        <p className="small muted">רואים את כל הכיתות בכל השכבות. רכזת השכבה והיועצת של כל שכבה נמצאות בשיבוץ של השכבה, למעלה. {s.addsStaff ? 'כשמחליפים, מי שהיה/הייתה בתפקיד נשאר/ת בצוות כמורה. מת״לית נוספת: ״הוספת מורה חדש/ה״ בלשונית ״מאגר״.' : 'רק רכזת ההכלה מחליפה אותם.'}</p>
      </div>
      <div className="slots">
        {SCHOOL_ROLES.map((rk) => (
          <RoleRows key={rk} rk={rk} holders={s.holders(rk)} label={ROLE_LABEL[rk]} opts={roleCandidates(s, (u) => hasRole(u, rk))}
            onPick={(from, to) => s.setGradeRole(rk, from, to)} />
        ))}
      </div>
    </div>
  );
}

/** The places in a class card, under their headings. */
const PARTS: { title?: string; hats: HatKey[] }[] = [
  { hats: ['homeroom'] },
  { title: 'מתמטיקה', hats: ['mathA', 'mathB'] },
  { title: 'אנגלית', hats: ['engA', 'engB'] },
  { title: 'שילוב וליווי', hats: ['shiluv', 'sal', 'psych'] },
];
const SLOT_LABEL: Record<HatKey, string> = {
  homeroom: 'מחנך/ת', mathA: 'הקבצה א׳', mathB: 'הקבצה ב׳', engA: 'הקבצה א׳', engB: 'הקבצה ב׳', shiluv: 'מורת שילוב', sal: 'מורת סל אישי', psych: 'פסיכולוגית',
};

function ClassCard({ cls, onNew }: { cls: string; onNew: (slot: Slot, typed: string) => void }) {
  const s = useStore();
  const n = s.listed(idsOf((x) => x.cls === cls)).length;
  const gaps = CLASS_HATS.filter((h) => !s.assigned(cls, h)).length;
  const card = useRef<HTMLDivElement>(null);
  const turn = useRef(0);
  return (
    <div ref={card} className="card stack" style={{ gap: '.75rem' }}>
      <div className="spread">
        <h3>כיתה {cls}</h3>
        <span className="small muted"><span className="num">{n}</span> תיקי סמ״ל{gaps > 0 && <> · <button className="chip bad gap-go" aria-label={`כיתה ${cls}: ${gapText(gaps)}, מעבר למקום החסר`} onClick={() => toGap(card.current, turn.current++)}>{gapText(gaps)} ←</button></>}</span>
      </div>
      <div className="slots">
        {PARTS.map((p) => [
          p.title && <div className="slot-h" key={p.title}>{p.title}</div>,
          ...p.hats.map((h) => (
            <SlotRow key={h} slot={{ cls, hat: h }} label={SLOT_LABEL[h]}
              sub={HATS[h].group ? `${s.listed(studentsIn(cls, h)).length} תיקי סמ״ל` : undefined} onNew={onNew} />
          )),
        ])}
      </div>
    </div>
  );
}

const byRole = (a: User, b: User) => ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role) || a.name.localeCompare(b.name, 'he');

/** One place to fill: a label, and the teacher there. Type to search the staff; a teacher not in the system yet can be added from here. */
function SlotRow({ slot, label, sub, onNew }: { slot: Slot; label: string; sub?: string; onNew: (slot: Slot, typed: string) => void }) {
  const s = useStore();
  const H = HATS[slot.hat];
  const who = s.assigned(slot.cls, slot.hat);
  // the people whose job this is come first (the homeroom teachers for "מחנך/ת", the integration teachers for "מורת שילוב")
  const fits = (u: User) => (H.role ? hasRole(u, H.role) : hasRole(u, 'morah', 'mechanech'));
  const users = s.data.users.filter((u) => !hasRole(u, 'hachala')).sort(byRole);
  const opts: PickOpt[] = [
    ...users.filter(fits).map((u) => ({ name: u.name, sub: s.titleOf(u), group: 'מתאימים לתפקיד' })),
    ...users.filter((u) => !fits(u)).map((u) => ({ name: u.name, sub: s.titleOf(u), group: 'שאר הצוות' })),
  ];
  return (
    <div className="slot">
      <span className="slot-l">
        <b>{label}</b>
        {sub && <span className="small muted">{sub}</span>}
      </span>
      <TeacherPicker label={s.slotName(slot.cls, slot.hat)} value={who} empty={NONE} gap={!who} opts={opts}
        onPick={(name) => s.setAssign(slot.cls, slot.hat, name)} onNew={s.addsStaff ? (typed) => onNew(slot, typed) : undefined} />
    </div>
  );
}

/** Everyone on the staff, what they do, and "replace": hands all of a teacher's places to another. */
function Pool({ onSwap, onRemove }: { onSwap: (from: string) => void; onRemove: (name: string) => void }) {
  const s = useStore();
  const users = [...s.data.users].sort(byRole);
  // whose phone number is being changed (by תעודת זהות)
  const [phoneOf, setPhoneOf] = useState<string | null>(null);
  return (
    <section className="card stack" id="staff-pool" aria-label="מאגר המורים">
      <div className="stack" style={{ gap: '.1rem' }}>
        <h2>מאגר המורים</h2>
        <p className="small muted">
          כל מי שיכול/ה להיכנס למערכת. מורה שעזב/ה או התחלף/ה: ״החלפה״ מעבירה את כל השיבוצים שלו/ה למורה אחר/ת בבת אחת.
          {s.addsStaff && ' מורה שעוד לא במערכת: ״הוספת מורה חדש/ה״ למעלה. מורה שעזב/ה את בית הספר: ״הסרה מהמאגר״.'}
        </p>
      </div>
      <div className="tbl-wrap">
        <table className="tbl cards">
          <thead><tr><th>שם</th><th>תפקיד</th><th>שיבוצים</th>{s.addsStaff && <th>טלפון</th>}<th /></tr></thead>
          <tbody>
            {users.map((u) => {
              const n = s.assignsOf(u.name).length;
              const grade = hasRole(u, ...GRADE_ROLES);
              const perGrades = allGrades().filter((g) => PER_GRADE.some((rk) => gradesOf(u, rk).includes(g)));
              const where = hasRole(u, ...SCHOOL_ROLES) ? 'כל בית הספר' : perGrades.length ? `כל ${gradesLabel(perGrades)}` : null;
              const canSwap = !hasRole(u, 'hachala') && (n > 0 || (grade && s.addsStaff)) && (!grade || s.addsStaff);
              return (
                <tr key={u.tz}>
                  <td className="c-name"><b>{u.name}</b>{s.addsStaff && u.mail && <div className="small muted"><bdi>{u.mail}</bdi></div>}{u.addedBy && <div className="small muted">נוסף/ה ע״י {u.addedBy}</div>}</td>
                  <td className="small">{s.titleOf(u)}</td>
                  <td className="num" data-label="שיבוצים">{where ?? (n || <span className="muted">אין עדיין</span>)}</td>
                  {s.addsStaff && (
                    <td className="c-full small nowrap" data-label="טלפון">
                      {showPhone(u.phone) && <><bdi className="num">{showPhone(u.phone)}</bdi> </>}
                      <button className="btn link sm phone-edit" aria-label={`${showPhone(u.phone) ? 'עריכת' : 'הוספת'} הטלפון של ${u.name}`} onClick={() => setPhoneOf(u.tz)}>{showPhone(u.phone) ? 'עריכה' : 'הוספה'}</button>
                    </td>
                  )}
                  <td className="c-act">
                    <div className="row" style={{ gap: '.4rem', flexWrap: 'nowrap' }}>
                      {canSwap && <button className="btn sm quiet" onClick={() => onSwap(u.name)}>החלפה במורה אחר/ת</button>}
                      {s.addsStaff && !s.cantRemove(u.name) && <button className="btn sm danger" onClick={() => onRemove(u.name)}>הסרה מהמאגר</button>}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {phoneOf && <PhoneDialog key={phoneOf} tz={phoneOf} onClose={() => setPhoneOf(null)} />}
    </section>
  );
}

/** Pick who takes over, then confirm: the list of places moving is shown before anything changes. */
function SwapDialog({ from, onClose }: { from: string; onClose: () => void }) {
  const s = useStore();
  const old = s.userByName(from)!;
  const [to, setTo] = useState('');
  const places = s.assignsOf(from).sort((a, b) => a.cls.localeCompare(b.cls)).map((a) => s.slotName(a.cls, a.hat));
  const gradeRole = rolesOf(old).find((r) => GRADE_ROLES.includes(r));
  const grade = !!gradeRole;
  const others = s.data.users.filter((u) => u.name !== from && !hasRole(u, 'hachala') && !(gradeRole && hasRole(u, gradeRole))).sort(byRole);
  return (
    <ConfirmDialog title={`החלפה של ${from}`} yes={to ? `להעביר ל${to}` : 'בחרו מורה'} onYes={() => to && s.replacePerson(from, to)} onClose={onClose}>
      <div className="stack">
        <p>
          {grade ? <>התפקיד <b>{ROLE_LABEL[gradeRole!]}</b>{places.length > 0 && ' וכל השיבוצים'}</> : 'כל השיבוצים'} של {from} יעברו למורה שתבחרו
          {places.length > 0 && <>: {places.join(' · ')}</>}. מה ש{from} כבר מילא/ה נשאר בתיקים.
        </p>
        <div className="field">
          <span className="lbl">מי מחליף/ה? {to && <span className="chip done">{to}</span>}</span>
          <TeacherPicker label="מי מחליף/ה" value={to} inline empty="הקלידו שם או בחרו מהמאגר"
            opts={others.map((u) => ({ name: u.name, sub: s.titleOf(u), group: 'מאגר המורים' }))} onPick={setTo} />
        </div>
        {s.addsStaff && <p className="small muted">המורה החדש/ה עוד לא במערכת? הוסיפו אותו/ה קודם ב״הוספת מורה חדש/ה״ בלשונית ״מאגר״, ואז חזרו לכאן.</p>}
      </div>
    </ConfirmDialog>
  );
}

/**
 * Taking a teacher off the staff (one who left the school): her places pass to another teacher, or are left empty.
 * Shown before anything changes: her places, her grade-wide role, and that what she filled stays in the files.
 */
function RemoveDialog({ name, onClose }: { name: string; onClose: () => void }) {
  const s = useStore();
  // (she is gone from the staff the moment it is confirmed, while the dialog is still closing)
  const [u] = useState(() => s.userByName(name)!);
  const [places] = useState(() => s.assignsOf(name).sort((a, b) => a.cls.localeCompare(b.cls)).map((a) => s.slotName(a.cls, a.hat)));
  const gradeRole = rolesOf(u).find((r) => GRADE_ROLES.includes(r) && r !== 'hachala');
  const gs = gradeRole && PER_GRADE.includes(gradeRole) ? gradesOf(u, gradeRole) : [];
  const hasPlaces = places.length > 0 || !!gradeRole;
  const [move, setMove] = useState(hasPlaces);
  const [to, setTo] = useState('');
  const m = !!u.male;
  const others = s.data.users.filter((x) => x.name !== name && !hasRole(x, 'hachala')).sort(byRole);
  const ready = !move || !!to;
  return (
    <ConfirmDialog title={`הסרה של ${name} מהמאגר`} danger yes={ready ? (move ? `להסיר ולהעביר ל${to}` : 'להסיר מהמאגר') : 'בחרו מי מקבל/ת את השיבוצים'}
      onYes={() => { if (!ready) return; const bad = s.removeUser(name, move ? to : null); if (bad) s.toast(bad); }} onClose={onClose}>
      <div className="stack">
        <p>
          {name} לא {m ? 'יוכל' : 'תוכל'} להיכנס יותר למערכת{SERVER ? `, והסיסמה ${m ? 'שלו' : 'שלה'} תימחק` : ''}. מה ש{u.first} כבר {m ? 'מילא' : 'מילאה'} נשאר בתיקים, {m ? 'בשמו' : 'בשמה'}.
        </p>
        {hasPlaces ? (
          <>
            <p>
              {gradeRole && <><b>{ROLE_LABEL[gradeRole]}</b>{gs.length > 0 && ` של ${gradesLabel(gs)}`}{places.length > 0 && ', '}</>}
              {places.length > 0 && <>שיבוצים: {places.join(' · ')}</>}
            </p>
            <fieldset className="field">
              <legend className="lbl">מה לעשות עם {gradeRole && !places.length ? 'התפקיד' : 'השיבוצים'}?</legend>
              <label><input type="radio" checked={move} onChange={() => setMove(true)} /> להעביר למורה אחר/ת מהמאגר</label>
              <label><input type="radio" checked={!move} onChange={() => setMove(false)} /> להשאיר ריקים, ולשבץ אחר כך</label>
            </fieldset>
            {move && (
              <div className="field">
                <span className="lbl">מי מקבל/ת? {to && <span className="chip done">{to}</span>}</span>
                <TeacherPicker label="מי מקבל/ת את השיבוצים" value={to} inline empty="הקלידו שם או בחרו מהמאגר"
                  opts={others.map((x) => ({ name: x.name, sub: s.titleOf(x), group: 'מאגר המורים' }))} onPick={setTo} />
              </div>
            )}
            {!move && <p className="small muted">המקומות יופיעו בכרטיסי הכיתות כ״לא שובץ/ה״{gradeRole ? `, ו${gs.length ? gradesLabel(gs) : 'בית הספר'} יישאר/ו בלי ${ROLE_LABEL[gradeRole]}` : ''}.</p>}
          </>
        ) : <p className="small muted">אין ל{u.first} שיבוצים, אז שום כיתה לא מושפעת.</p>}
        <p className="small muted">{m ? 'הוסר' : 'הוסרה'} בטעות? מוסיפים מחדש ב״הוספת מורה חדש/ה״ או בקובץ אקסל{SERVER ? ', ונותנים סיסמה זמנית חדשה' : ''}.</p>
      </div>
    </ConfirmDialog>
  );
}

/** A teacher who isn't in the system yet. Added from a class's place, she is assigned there at once. */
function NewTeacher({ slot, typed, onClose, onAdded }: { slot?: Slot; typed?: string; onClose: () => void; onAdded: (u: User) => void }) {
  const s = useStore();
  const H = slot && HATS[slot.hat];
  // "דנה לוי" typed in the search: first name and the rest
  const [first, ...last] = (typed ?? '').split(/\s+/);
  const [f, setF] = useState({ first: first ?? '', last: last.join(' '), tz: '', phone: '', mail: '', roles: [H?.role ?? 'morah'] as RoleKey[], male: false, grades: [] as string[] });
  const toggle = (rk: RoleKey) => set({ roles: f.roles.includes(rk) ? f.roles.filter((r) => r !== rk) : [...f.roles, rk] });
  const [err, setErr] = useState('');
  const was = slot && s.assigned(slot.cls, slot.hat);
  const set = (p: Partial<typeof f>) => { setF({ ...f, ...p }); setErr(''); };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const bad = s.addUser(f, slot);
    if (bad) { setErr(bad); return; }
    onClose();
    const u = s.userByTz(f.tz.replace(/\D/g, '').padStart(9, '0'));
    if (u) onAdded(u);
  };
  return (
    <Drawer label="הוספת מורה חדש/ה" title="הוספת מורה חדש/ה"
      sub={slot ? `ישובץ/תשובץ: ${s.slotName(slot.cls, slot.hat)}${was ? `, במקום ${was}` : ''}` : 'יופיע/תופיע במאגר המורים, ואפשר יהיה לשבץ אותו/ה'} onClose={onClose}>
      <form className="stack" noValidate onSubmit={submit}>
        <div className="field"><label htmlFor="nt-first">שם פרטי</label><input className="input" id="nt-first" value={f.first} onChange={(e) => set({ first: e.target.value })} autoFocus /></div>
        <div className="field"><label htmlFor="nt-last">שם משפחה</label><input className="input" id="nt-last" value={f.last} onChange={(e) => set({ last: e.target.value })} /></div>
        <div className="field">
          <label htmlFor="nt-tz">מספר תעודת זהות</label>
          <input className="input" id="nt-tz" inputMode="numeric" maxLength={9} placeholder="9 ספרות" value={f.tz} onChange={(e) => set({ tz: e.target.value })} />
          <span className="small muted">איתו/ה המורה נכנס/ת למערכת</span>
        </div>
        <div className="field">
          <label htmlFor="nt-phone">טלפון נייד</label>
          <input className="input" id="nt-phone" inputMode="tel" placeholder="05X-XXXXXXX" value={f.phone} onChange={(e) => set({ phone: e.target.value })} />
          <span className="small muted">{SERVER ? 'לשיחה ולוואטסאפ. רואות אותו רק רכזת ההכלה ורכזת השכבה שלו/ה' : 'לשם נשלח קוד הכניסה ב-SMS'}</span>
        </div>
        <div className="field">
          <label htmlFor="nt-mail">דוא״ל <span className="muted">(לא חובה)</span></label>
          <input className="input" id="nt-mail" type="email" inputMode="email" autoComplete="off" dir="ltr" placeholder="name@school.org.il" value={f.mail} onChange={(e) => set({ mail: e.target.value })} />
          <span className="small muted">רק רכזת ההכלה רואה אותו</span>
        </div>
        <fieldset className="field role-picks">
          <legend className="lbl">תפקידים</legend>
          <span className="small muted">אפשר לסמן כמה, למשל מחנך/ת וגם מורה למתמטיקה</span>
          <div className="role-grid">
            {NEW_ROLES.map((rk) => (
              <label key={rk} className={`role-pick${f.roles.includes(rk) ? ' on' : ''}`}>
                <input type="checkbox" checked={f.roles.includes(rk)} onChange={() => toggle(rk)} />
                {ROLE_LABEL[rk]}
              </label>
            ))}
          </div>
          {slot?.hat === 'homeroom' && <span className="small muted">מי שמשובץ/ת כמחנך/ת מקבל/ת את תפקיד המחנך/ת</span>}
        </fieldset>
        {f.roles.some((r) => PER_GRADE.includes(r)) && (
          <fieldset className="field role-picks">
            <legend className="lbl">באיזו שכבה? ({f.roles.filter((r) => PER_GRADE.includes(r)).map((r) => ROLE_LABEL[r]).join(', ')})</legend>
            <span className="small muted">אפשר לסמן יותר משכבה אחת</span>
            <div className="role-grid">
              {allGrades().map((g) => (
                <label key={g} className={`role-pick${f.grades.includes(g) ? ' on' : ''}`}>
                  <input type="checkbox" checked={f.grades.includes(g)} onChange={() => set({ grades: f.grades.includes(g) ? f.grades.filter((x) => x !== g) : [...f.grades, g] })} />
                  שכבת {g}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <div className="field">
          <span className="lbl" id="nt-g">לשון פנייה</span>
          <Slide className="tabs" role="group" aria-labelledby="nt-g">
            <button type="button" aria-pressed={!f.male} onClick={() => set({ male: false })}>נקבה</button>
            <button type="button" aria-pressed={f.male} onClick={() => set({ male: true })}>זכר</button>
          </Slide>
        </div>
        {err && <p className="err" role="alert">{err}</p>}
        <button className="btn primary" type="submit">{slot ? 'הוספה ושיבוץ' : 'הוספה למערכת'}</button>
        <p className="small muted">{SERVER
          ? 'אחרי ההוספה כותבים למורה סיסמה זמנית. בכניסה הראשונה המורה בוחר/ת איתה סיסמה משלו/ה.'
          : 'בגרסה האמיתית המורה מקבל/ת SMS עם קישור, ונכנס/ת עם תעודת הזהות וקוד חד-פעמי. בהדגמה אפשר להיכנס בשמו/ה מ״כניסה מהירה להדגמה״.'}</p>
      </form>
    </Drawer>
  );
}

/** Whether she already chose a password, as a second line in the list. */
const SIGN_IN: Record<'password' | 'temp' | 'none', string> = { password: 'בחר/ה סיסמה', temp: 'קיבל/ה סיסמה זמנית, עוד לא נכנס/ה', none: 'עוד אין סיסמה' };

/**
 * Resetting a password: type part of a teacher's name, choose her from the list, write a temporary password.
 * She signs in with it once and must then choose her own. Only the inclusion coordinator, on the server.
 */
function ResetCard({ onClose }: { onClose: () => void }) {
  const s = useStore();
  const [who, setWho] = useState('');
  const [states, setStates] = useState<Record<string, 'password' | 'temp' | 'none'> | null>(null);
  const [n, setN] = useState(0);
  useEffect(() => { void s.accountStates().then(setStates); }, [s, n]);
  const user = s.userByName(who);
  const opts: PickOpt[] = [...s.data.users].filter((u) => u.tz !== s.me.tz).sort(byRole).map((u) => ({
    name: u.name, sub: `${s.titleOf(u)}${states ? ` · ${SIGN_IN[states[u.tz] ?? 'none']}` : ''}`, group: 'מאגר המורים',
  }));
  return (
    <section className="card stack" id="staff-reset" aria-label="איפוס סיסמה">
      <div className="stack" style={{ gap: '.1rem' }}>
        <div className="spread"><h2>איפוס סיסמה</h2><button className="btn sm quiet" onClick={onClose}>סגירה</button></div>
        <p className="small muted">
          למורה חדש/ה, או למי ששכח/ה את הסיסמה: בוחרים את המורה, כותבים סיסמה זמנית ואומרים אותה למורה.
          בכניסה הבאה המורה בוחר/ת סיסמה שרק הוא/היא יודע/ת. את הסיסמה שלך משנים ב״שינוי סיסמה״ בתפריט האישי.
        </p>
      </div>
      <div className="field">
        <span className="lbl" id="reset-who">המורה</span>
        <TeacherPicker label="המורה שהסיסמה שלו/ה מתאפסת" value={who} empty="הקלידו שם או חלק ממנו" opts={opts} onPick={setWho} />
      </div>
      {user && <ResetForm key={user.tz} user={user} onDone={() => setN(n + 1)} onAnother={() => setWho('')} />}
    </section>
  );
}

/** The temporary password for one teacher, and then what to tell her. */
function ResetForm({ user, onDone, onAnother, onCancel }: { user: User; onDone?: () => void; onAnother?: () => void; onCancel?: () => void }) {
  const s = useStore();
  const [temp, setTemp] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ temp: string; expires: string } | null>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const t = temp.trim();
    if (t.length < 6) { setErr('הסיסמה הזמנית צריכה להיות באורך 6 תווים לפחות.'); return; }
    setBusy(true); setErr('');
    const r = await s.resetPassword(user.tz, t);
    setBusy(false);
    if (typeof r === 'string') setErr(r);
    else { setDone({ temp: t, expires: r.expires }); onDone?.(); }
  };
  if (done) {
    return (
      <div className="stack" role="status">
        <p>הסיסמה הזמנית של <b>{user.name}</b>:</p>
        <p className="num" style={{ fontSize: '1.6rem', fontWeight: 800, letterSpacing: '.08em', direction: 'ltr', textAlign: 'center' }}>{done.temp}</p>
        <p>
          אמרו אותה ל{user.first} באופן אישי (פנים אל פנים, בטלפון או בהודעה פרטית). {user.first} נכנס/ת איתה
          בדף הכניסה הרגיל, עם תעודת הזהות, ומיד בוחר/ת סיסמה שרק הוא/היא יודע/ת.
        </p>
        <p className="small muted">הסיסמה הזמנית עובדת פעם אחת, עד {fmtDate(new Date(done.expires))}. הסיסמה הקודמת של {user.first} כבר לא עובדת.</p>
        {onAnother && <div className="row"><button className="btn" onClick={onAnother}>איפוס למורה נוסף/ת</button></div>}
      </div>
    );
  }
  return (
    <form className="stack" onSubmit={submit}>
      <div className="field">
        <label htmlFor={`reset-temp-${user.tz}`}>סיסמה זמנית ל{user.name}</label>
        <input className="input big" id={`reset-temp-${user.tz}`} autoComplete="off" autoFocus value={temp} dir="ltr"
          onChange={(e) => { setTemp(e.target.value); setErr(''); }} aria-describedby={`reset-rule-${user.tz}`} />
        <span className="small muted" id={`reset-rule-${user.tz}`}>6 תווים לפחות. לא 123456 ולא תעודת הזהות: עד שהיא תוחלף, היא המפתח לתיקים. הסיסמה הקודמת של {user.first} תפסיק לעבוד.</span>
      </div>
      {err && <p className="err" role="alert">{err}</p>}
      <div className="row">
        <button className="btn primary" type="submit" disabled={busy}>{busy ? 'רגע…' : 'איפוס הסיסמה'}</button>
        {onCancel && <button className="btn quiet" type="button" onClick={onCancel}>ביטול</button>}
      </div>
    </form>
  );
}

/** A temporary password in a dialog: right after adding a teacher, or from her request in the bell. */
export function ResetDialog({ user, onClose, intro }: { user: User; onClose: () => void; intro?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [done, setDone] = useState(false);
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); }, []);
  const close = () => ref.current?.close();
  return (
    <dialog ref={ref} className="confirm" aria-labelledby="reset-title" onClose={onClose} onClick={(e) => { if (e.target === ref.current) close(); }}>
      <div className="stack">
        <h2 id="reset-title">סיסמה זמנית ל{user.name}</h2>
        {!done && <p>{intro ?? `כדי להיכנס בפעם הראשונה, ${user.first} צריך/ה סיסמה זמנית ממך.`}</p>}
        <ResetForm user={user} onDone={() => setDone(true)} onCancel={done ? undefined : close} />
        {done && <div className="row"><button className="btn primary" autoFocus onClick={close}>סיום</button></div>}
      </div>
    </dialog>
  );
}
