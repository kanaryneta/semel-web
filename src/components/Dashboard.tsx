import { useEffect, useRef, useState, type ReactNode } from 'react';
import { PERIOD, SECTIONS } from '../config/tik';
import { ALL_CLASSES, STUDENTS, idsOf } from '../config/demoSchool';
import { lowCount, studentProgress } from '../lib/logic';
import { byName, fmtDate, pctOf } from '../lib/util';
import { SERVER } from '../lib/remote';
import { useStore } from '../store';
import { Bar, DeadlineDialog } from './common';
import { PhoneDialog } from './PhoneDialog';
import { TeacherPicker } from './TeacherPicker';
import { staffRows } from '../lib/staff';
import { showPhone, telLink, whatsappLink } from '../lib/phone';
import { usePhone } from '../lib/files';


/** Grade overview. The counsellor sees students who need attention; the coordinators see staff and gaps. */
export function Dashboard() {
  const s = useStore();
  // the grade coordinator only follows; the inclusion coordinator and the counsellor also open files
  const coord = !s.fills;
  // the inclusion coordinator works with every grade in the school; the counsellor and the grade coordinator with theirs
  const wide = s.is('hachala');
  const scope = wide ? [...ALL_CLASSES] : s.myGradeClasses();
  const pupils = STUDENTS.filter((st) => scope.includes(st.cls));
  // only students on the Semel list have a file; every teacher with pages in it counts
  const classes = scope.map((c) => {
    const ids = s.listed(idsOf((x) => x.cls === c));
    let d = 0, t = 0, complete = 0;
    ids.forEach((i) => {
      let all = true;
      s.fillersOf(i).forEach((f) => {
        const p = studentProgress(s.rec(i), STUDENTS[i], f.rk, { secs: f.secs, person: f.name });
        d += p.done; t += p.total;
        if (p.status === 'empty' || p.status === 'partial') all = false;
      });
      if (all) complete++;
    });
    return { c, d, t, complete, pct: pctOf(d, t), n: ids.length, all: idsOf((x) => x.cls === c).length };
  });

  return (
    <div className="stack" style={{ gap: '1.5rem' }}>
      <div className="stack" style={{ gap: '.4rem' }}>
        <h1>{wide ? 'תמונת מצב: כל בית הספר' : `תמונת מצב: ${s.myGradesLabel()}`}</h1>
        <p className="muted">
          <span className="num">{s.listed(pupils.map((x) => x.i)).length}</span> תיקי סמ״ל מתוך {pupils.length} תלמידים {scope.length === 1 ? 'בכיתה אחת' : `ב-${scope.length} כיתות`}.{' '}
          {coord
            ? 'כאן רואים מי ממלא את התיקים ומה עוד חסר. את תוכן התיקים אפשר לקרוא, אבל לא לשנות.'
            : 'המסך הזה גלוי רק לרכזת ההכלה, ליועצת ולרכזת השכבה.'}{SERVER && ' כל פתיחה של תיק נרשמת ביומן הגישה.'}
        </p>
      </div>
      {wide ? <AdminPanel classes={classes} pupils={pupils.length} scope={scope} /> : (
      <div className="kpis">
        {classes.map((x) => (
          <div className="card kpi" key={x.c}>
            <span className="muted small"><b>כיתה {x.c}</b> · <span className="num">{x.n}</span> תיקי סמ״ל מתוך {x.all} תלמידים · מחנך/ת: {s.homeroomOf(x.c) || 'לא שובץ/ה'}</span>
            <span className="v num">{x.n ? `${x.pct}%` : '—'}</span>
            <Bar pct={x.pct} />
            <span className="small muted">{x.n ? `מהפרקים מולאו לקראת ${fmtDate(PERIOD.deadline)}` : 'אין עדיין תלמידים ברשימה'}</span>
            <div className="row">
              {!x.n
                ? s.listClasses().includes(x.c) && <button className="btn sm quiet" onClick={() => s.go('semel', { cls: x.c, q: '' })}>הוספת תלמידים לרשימה</button>
                : <>
                  {!coord && <button className="btn sm quiet" onClick={() => s.openUnit('c' + x.c)}>לרשימת הכיתה</button>}
                  {s.followsStaff && <button className="btn sm quiet" onClick={() => s.go('meeting', { unit: 'c' + x.c })}>הכנה לישיבה פדגוגית</button>}
                </>}
            </div>
          </div>
        ))}
      </div>
      )}
      {!coord && (wide ? <MyAttentionList scope={scope} /> : <AttentionList scope={scope} />)}
      {s.followsStaff && <StaffProgress scope={scope} />}
    </div>
  );
}

type ClassStat = { c: string; d: number; t: number; complete: number; n: number };

/** The school at a glance, for the inclusion coordinator and the management: files, filling, teachers, alerts, gaps. */
function AdminPanel({ classes, pupils, scope }: { classes: ClassStat[]; pupils: number; scope: string[] }) {
  const s = useStore();
  const st = staffRows(s, scope);
  const files = classes.reduce((a, x) => a + x.n, 0);
  const done = classes.reduce((a, x) => a + x.complete, 0);
  const d = classes.reduce((a, x) => a + x.d, 0), t = classes.reduce((a, x) => a + x.t, 0);
  const ids = s.listed(idsOf((x) => scope.includes(x.cls)));
  const alerts = ids.filter((i) => s.rec(i).alerts.length).length;
  const low = ids.filter((i) => lowCount(s.rec(i)).n >= 3).length;
  const left = Math.max(0, Math.ceil((PERIOD.deadline.getTime() - Date.now()) / 86400000));
  const now = new Date();
  const p2 = (n: number) => String(n).padStart(2, '0');
  const stamp = `${p2(now.getDate())}/${p2(now.getMonth() + 1)}/${now.getFullYear()} ${p2(now.getHours())}:${p2(now.getMinutes())}`;
  const [editDeadline, setEditDeadline] = useState(false);
  const tiles: { v: string; label: string; sub: ReactNode; tone?: 'bad' | 'warn' | 'ok'; act?: ReactNode }[] = [
    { v: `${files}`, label: 'תיקי סמ״ל', sub: `מתוך ${pupils} תלמידים (${pctOf(files, pupils)}%)` },
    { v: `${pctOf(d, t)}%`, label: 'מילוי הפרקים', sub: `${d} מתוך ${t} פרקים`, tone: pctOf(d, t) >= 100 ? 'ok' : undefined },
    { v: `${done}`, label: 'תיקים שהושלמו', sub: `מתוך ${files} תיקים`, tone: files && done === files ? 'ok' : undefined },
    { v: `${st.people - st.behind.length}`, label: 'מורים שסיימו למלא', sub: `מתוך ${st.people} בעלי תפקידים`, tone: st.behind.length ? undefined : 'ok' },
    { v: `${alerts}`, label: 'התראות מהיגד רגיש', sub: alerts === 1 ? 'תלמיד/ה אחד/ת' : `תלמידים עם התראה`, tone: alerts ? 'bad' : 'ok' },
    { v: `${low}`, label: 'תלמידים בדירוג נמוך', sub: <>3 היגדים ומעלה בדירוג <span className="nowrap">1–2</span></>, tone: low ? 'warn' : undefined },
    { v: `${st.missing.length}`, label: 'פרקים בלי מורה משובץ/ת', sub: st.missing.length ? st.missing.slice(0, 2).join(' · ') + (st.missing.length > 2 ? ' ועוד' : '') : 'כל הפרקים משובצים', tone: st.missing.length ? 'bad' : 'ok' },
    { v: `${left}`, label: 'ימים למועד המילוי', sub: `עד ${fmtDate(PERIOD.deadline)}`, tone: left <= 14 ? 'warn' : undefined,
      act: s.setsDeadline && <button className="btn link sm" onClick={() => setEditDeadline(true)}>שינוי המועד</button> },
  ];
  return (
    <section className="card admin" aria-labelledby="admin-title">
      <div className="admin-head">
        <h2 id="admin-title">פנל מנהל: תמונת מצב בית ספרית</h2>
        <span className="small muted">עודכן {stamp} · <span className="num">{scope.length}</span> כיתות</span>
      </div>
      <div className="admin-tiles">
        {tiles.map((x) => (
          <div className={`admin-tile${x.tone ? ` ${x.tone}` : ''}`} key={x.label}>
            <span className="v num">{x.v}</span>
            <b>{x.label}</b>
            <span className="small muted">{x.sub}</span>
            {x.act}
          </div>
        ))}
      </div>
      {editDeadline && <DeadlineDialog onClose={() => setEditDeadline(false)} />}
    </section>
  );
}

/** Inclusion coordinator: the students she chose to keep an eye on (the system doesn't pick them for her). */
function MyAttentionList({ scope }: { scope: string[] }) {
  const s = useStore();
  const mine = s.attnIds().filter((i) => scope.includes(STUDENTS[i].cls));
  // whom she can add: students with a Semel file, not already on her list, by class
  const free = STUDENTS.filter((st) => scope.includes(st.cls) && s.inSemel(st.i) && !mine.includes(st.i));
  const opts = scope.flatMap((c) => free.filter((st) => st.cls === c).sort(byName).map((st) => ({ name: `${st.first} ${st.last}`, sub: c, group: `כיתה ${c}`, i: st.i })));
  return (
    <div className="card stack">
      <div className="stack" style={{ gap: '.3rem' }}>
        <h2>תלמידים שדורשים תשומת לב</h2>
        <p className="small muted">הרשימה שלך: את בוחרת מי נמצא בה. אפשר להוסיף כל תלמיד/ה עם תיק סמ״ל, מכל כיתה.</p>
      </div>
      <div className="attn-add">
        <TeacherPicker label="הוספת תלמיד/ה לרשימה: הקלידו שם" value="" opts={opts}
          empty={free.length ? 'הוספת תלמיד/ה: הקלידו שם…' : 'כל התלמידים עם תיק סמ״ל כבר ברשימה'}
          onPick={(name) => { const o = opts.find((x) => x.name === name); if (o) s.setAttn(o.i, true); }} />
      </div>
      {mine.length ? (
        <div className="tbl-wrap">
          <table className="tbl attn-tbl">
            <thead><tr><th>תלמיד/ה</th><th>כיתה</th><th>היגדים בדירוג נמוך</th><th>תחומים</th><th /></tr></thead>
            <tbody>
              {mine.map((i) => {
                const st = STUDENTS[i], r = s.rec(i), l = lowCount(r);
                return (
                  <tr key={i}>
                    <td className="c-name"><b>{st.first} {st.last}</b>{r.alerts.length > 0 && <> <span className="chip bad">התראה מהיגד רגיש</span></>}</td>
                    <td className="c-cls" data-label="כיתה">{st.cls}</td>
                    <td className="c-num num" data-label="היגדים בדירוג נמוך:">{l.n}</td>
                    <td className="c-doms small">{l.doms.join(' · ') || <span className="muted">—</span>}</td>
                    <td className="c-act">
                      <div className="row" style={{ flexWrap: 'nowrap' }}>
                        <button className="btn sm quiet" onClick={() => s.openStudent(i)}>פתיחת התיק</button>
                        <button className="btn sm quiet" aria-label={`הסרת ${st.first} ${st.last} מהרשימה`} onClick={() => s.setAttn(i, false)}>הסרה</button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : <p className="muted">עוד לא הוספת תלמידים. הקלידי שם של תלמיד/ה ובחרי מהרשימה.</p>}
    </div>
  );
}

/** Counsellor: students with many low ratings or an alert from a sensitive statement. */
function AttentionList({ scope }: { scope: string[] }) {
  const s = useStore();
  const attnAll = STUDENTS.filter((st) => scope.includes(st.cls))
    .filter((st) => s.inSemel(st.i))
    .map((st) => ({ st, r: s.rec(st.i), l: lowCount(s.rec(st.i)) }))
    .filter((x) => x.l.n >= 3 || x.r.alerts.length)
    .sort((a, b) => b.r.alerts.length - a.r.alerts.length || b.l.n - a.l.n);
  const attn = attnAll.slice(0, 8);
  return (
    <div className="card stack">
      <div className="spread"><h2>תלמידים שדורשים תשומת לב</h2><span className="small muted">מבין התלמידים עם תיק סמ״ל: 3 היגדים ומעלה בדירוג 1–2, או התראה מהיגד רגיש</span></div>
      <div className="tbl-wrap">
        <table className="tbl attn-tbl">
          <thead><tr><th>תלמיד/ה</th><th>כיתה</th><th>היגדים בדירוג נמוך</th><th>תחומים</th><th /></tr></thead>
          <tbody>
            {attn.length ? attn.map((x) => (
              <tr key={x.st.i}>
                <td className="c-name"><b>{x.st.first} {x.st.last}</b>{x.r.alerts.length > 0 && <> <span className="chip bad">התראה מהיגד רגיש</span></>}</td>
                <td className="c-cls" data-label="כיתה">{x.st.cls}</td>
                <td className="c-num num" data-label="היגדים בדירוג נמוך:">{x.l.n}</td>
                <td className="c-doms small">{x.l.doms.join(' · ')}</td>
                <td className="c-act"><button className="btn sm quiet" onClick={() => s.openStudent(x.st.i)}>פתיחת התיק</button></td>
              </tr>
            )) : <tr><td colSpan={5} className="muted">אין כרגע תלמידים ברשימה.</td></tr>}
          </tbody>
        </table>
      </div>
      {attnAll.length > attn.length && <p className="small muted">ועוד {attnAll.length - attn.length} תלמידים. בגרסה המלאה אפשר לסנן לפי כיתה ולפי תחום.</p>}
    </div>
  );
}

/** Coordinators: every teacher who fills files in the grade, and how far they got. Opens on "תמונת מצב מורים". */
function StaffProgress({ scope }: { scope: string[] }) {
  const s = useStore();
  const [open, setOpen] = useState(false);
  // the teachers ticked for a reminder (by name), and who the reminder window is open for
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [send, setSend] = useState<{ only?: string } | null>(null);
  const { rows, missing, behind } = staffRows(s, scope);
  const ticked = behind.filter((n) => sel.has(n));
  const tick = (name: string, on: boolean) => setSel((cur) => { const x = new Set(cur); if (on) x.add(name); else x.delete(name); return x; });

  return (
    <div className="card stack">
      <div className="spread">
        <div className="stack" style={{ gap: '.2rem' }}>
          <h2>מי עוד צריך למלא</h2>
          <span className="small muted">
            {behind.length ? <><span className="num">{behind.length}</span> מתוך {new Set(rows.map((r) => r.name)).size} בעלי תפקידים עוד לא סיימו</> : 'כל בעלי התפקידים סיימו למלא'}
            {missing.length > 0 && ' · יש פרקים שאף מורה לא משובץ/ת למלא'}
          </span>
        </div>
        <div className="row">
          <button className={`btn sm ${open ? 'quiet' : 'primary'}`} aria-expanded={open} aria-controls="staff-progress" onClick={() => setOpen(!open)}>
            {open ? 'הסתרת תמונת המצב' : 'תמונת מצב מורים'}
          </button>
          {s.managesStaff && <button className="btn sm quiet" onClick={() => s.go('staff')}>לשיבוץ המורים</button>}
        </div>
      </div>
      {open && <div id="staff-progress" className="stack">
      {missing.length > 0 && (
        <div className="note alert">
          <b>יש פרקים שאף מורה לא משובץ/ת למלא:</b>
          <p>{missing.join(' · ')}</p>
          {s.managesStaff && <div><button className="btn sm" onClick={() => s.go('staff')}>לשיבוץ מורה</button></div>}
        </div>
      )}
      <div className="remind-bar">
        <button className="btn primary" disabled={!behind.length} onClick={() => setSend({})}>
          <BellMark /> {ticked.length ? `תזכורת למסומנים (${ticked.length})` : `תזכורת לכל מי שלא סיים (${behind.length})`}
        </button>
        <span className="small muted">{ticked.length ? 'ההודעה תישלח רק למי שסימנת בטבלה.' : 'אפשר לסמן בטבלה מורים מסוימים, או לשלוח לכל מי שעוד לא סיים.'}</span>
      </div>
      <div className="tbl-wrap">
        <table className="tbl staff-tbl">
          <thead><tr>
            <th className="tick-col">
              <input type="checkbox" aria-label="סימון כל מי שלא סיים" disabled={!behind.length}
                checked={behind.length > 0 && ticked.length === behind.length} onChange={(e) => setSel(new Set(e.target.checked ? behind : []))} />
            </th>
            <th className="c-name">בעל/ת תפקיד<span className="c-all"> · סימון כל מי שלא סיים</span></th><th>הפרקים</th><th>תיקים שהושלמו</th><th>התקדמות</th><th />
          </tr></thead>
          <tbody>
            {rows.map((pp) => {
              // by row, not by teacher: one who finished this job but not another is ticked in the other row
              const late = pp.c < pp.ids.length;
              return (
                <tr key={pp.key}>
                  <td className="tick-col">{late && <input type="checkbox" aria-label={`סימון ${pp.name}`} checked={sel.has(pp.name)} onChange={(e) => tick(pp.name, e.target.checked)} />}</td>
                  <td className="c-name"><b>{pp.name}</b><div className="small muted">{pp.title}</div></td>
                  <td className="c-secs small muted">{pp.secs.length > 4 ? `${pp.secs.length} פרקים` : pp.secs.map((x) => SECTIONS[x].title).join(' · ')}</td>
                  <td className="c-num num" data-label="תיקים שהושלמו:">{pp.c} / {pp.ids.length}</td>
                  <td className="c-bar"><Bar pct={pctOf(pp.c, pp.ids.length)} /></td>
                  <td className="c-act">{!pp.ids.length ? <span className="small muted">אין תיקים</span> : pp.c < pp.ids.length
                    ? <Contact name={pp.name} onRemind={() => setSend({ only: pp.name })} />
                    : <span className="chip done">הושלם</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      </div>}
      {send && <RemindDialog to={send.only ? [send.only] : ticked.length ? ticked : behind} all={!send.only && !ticked.length}
        onSend={(to, text) => { s.sendMsg(to, text); if (!send.only) setSel(new Set()); }} onClose={() => setSend(null)} />}
    </div>
  );
}

/**
 * Reaching a teacher who hasn't finished. On a computer: the reminder button. On a phone: a capsule with the reminder's
 * bell (it goes to the app, no number needed), and when her full number is known also WhatsApp (the usual reminder
 * ready to send) and a call. Without a number, the inclusion coordinator can add it right there.
 */
function Contact({ name, onRemind }: { name: string; onRemind: () => void }) {
  const s = useStore();
  const touch = usePhone();
  const [adding, setAdding] = useState(false);
  const u = s.userByName(name);
  const phone = u?.phone;
  const shown = showPhone(phone);
  // (stays while the dialog closes, after the number is saved)
  const dialog = adding && u && <PhoneDialog key="phone" tz={u.tz} onClose={() => setAdding(false)} />;
  if (!touch) return <button className="btn sm" onClick={onRemind}>שליחת תזכורת</button>;
  return <>
    <div className="reach">
      {!shown && s.addsStaff && u && <button className="btn link sm phone-edit" aria-label={`הוספת טלפון ל${name}`} onClick={() => setAdding(true)}>הוספת טלפון</button>}
      <div className="contact" role="group" aria-label={`יצירת קשר עם ${name}`}>
        {shown && <>
          <a className="wa" href={whatsappLink(phone, s.reminderText())!} target="_blank" rel="noopener noreferrer" aria-label={`וואטסאפ אל ${name}`}>
            <svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true" fill="currentColor">
              <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
            </svg>
          </a>
          <a className="call" href={telLink(phone)!} aria-label={`שיחה אל ${name}, ${shown}`}>
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="currentColor">
              <path d="M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z" />
            </svg>
          </a>
        </>}
        <button className="bell" onClick={onRemind} aria-label={`שליחת תזכורת אל ${name}`}><BellMark /></button>
      </div>
    </div>
    {dialog}
  </>;
}

function BellMark() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z" /><path d="M10 20.5a2.2 2.2 0 0 0 4 0" />
    </svg>
  );
}

/** The reminder: the usual text or her own, to the teachers named. Goes to each one's bell. */
function RemindDialog({ to, all, onSend, onClose }: { to: string[]; all: boolean; onSend: (to: string[], text: string) => void; onClose: () => void }) {
  const s = useStore();
  const ref = useRef<HTMLDialogElement>(null);
  // editing her usual reminder: what she saves goes out now and is the usual one from now on
  const [draft, setDraft] = useState<string | null>(null);
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); }, []);
  const close = () => ref.current?.close();
  const body = s.reminderText();
  const save = () => { s.setReminderText(draft ?? ''); setDraft(null); };
  return (
    <dialog ref={ref} className="confirm" aria-labelledby="remind-title" onClose={onClose}
      onClick={(e) => { if (e.target === ref.current) close(); }}>
      <div>
        <h2 id="remind-title">שליחת תזכורת</h2>
        <p className="small">
          <b>{to.length === 1 ? `אל: ${to[0]}` : all ? `אל כל ${to.length} מי שעוד לא סיימו:` : `אל ${to.length} המורים שסימנת:`}</b>
          {to.length > 1 && <span className="muted"> {to.join(' · ')}</span>}
        </p>
        <div className="remind-msg">
          <div className="spread">
            <b className="small">ההודעה</b>
            {draft === null
              ? <button className="pill-btn" onClick={() => setDraft(body)}>עריכה</button>
              : s.reminderEdited() && <button className="pill-btn" onClick={() => setDraft(s.defaultReminder())}>חזרה לנוסח המקורי</button>}
          </div>
          {draft === null
            ? <p className="note info">{body}</p>
            : <>
              <textarea className="input" aria-label="נוסח ההודעה" autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} />
              <div className="row">
                <button className="pill-btn" disabled={!draft.trim()} onClick={save}>שמירה כהודעה הקבועה</button>
                <button className="pill-btn" onClick={() => setDraft(null)}>ביטול העריכה</button>
              </div>
            </>}
        </div>
        <p className="small muted">ההודעה תופיע בפעמון של כל מי שקיבל/ה אותה. בגרסה האמיתית היא נשלחת גם ב-SMS.</p>
        <div className="row">
          <button className="btn primary" disabled={draft !== null} onClick={() => { onSend(to, body); close(); }}>שליחה</button>
          <button className="btn quiet" onClick={close}>ביטול</button>
        </div>
        {draft !== null && <p className="small muted" style={{ marginTop: '-.4rem' }}>שמרי את העריכה או בטלי אותה, ואז אפשר לשלוח.</p>}
      </div>
    </dialog>
  );
}
