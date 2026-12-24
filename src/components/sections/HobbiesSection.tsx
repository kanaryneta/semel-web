import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BASE_TAGS } from '../../config/tik';
import { fmtDate, todayISO } from '../../lib/util';
import { useStore } from '../../store';
import { ConfirmDialog, Icon, Saves } from '../common';
import { SecHead } from './SecHead';

function Conversations({ sid, kind, title }: { sid: number; kind: 'student' | 'parents'; title: string }) {
  const s = useStore();
  const list = s.rec(sid).convos[kind];
  // what is typed is kept as a draft (another page, a refresh) until "הוספת שיחה" puts it in the file
  const draft = s.convoDraft(sid, kind);
  const date = draft?.date ?? todayISO();
  const text = draft?.text ?? '';
  const setDraft = (d: string, t: string) => s.setConvoDraft(sid, kind, t || d !== todayISO() ? { date: d, text: t } : null);
  const [del, setDel] = useState<{ date: string; text: string } | null>(null);
  // a conversation is recorded after it happened: a later date is marked at once, before "הוספת שיחה"
  const future = date > todayISO();
  // the fields open on a press; a draft, or a quick action that leads here, finds them open
  const [asked, setAsked] = useState(() => s.ui.focus === `convo-${kind}`);
  const open = asked || !!draft;
  const press = useRef(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (press.current) (open ? field : opener).current?.focus(); press.current = false; }, [open]);
  // one line that grows with the text, as in WhatsApp; also when the width changes (a phone turned, larger text)
  useLayoutEffect(() => {
    const el = field.current;
    if (!el) return;
    const fit = () => { el.style.height = 'auto'; el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`; };
    fit();
    let w = el.offsetWidth;
    const ro = new ResizeObserver(() => { if (el.offsetWidth !== w) { w = el.offsetWidth; fit(); } });
    ro.observe(el);
    return () => ro.disconnect();
  }, [open, text]);
  const show = (on: boolean) => { press.current = true; setAsked(on); if (!on) s.setConvoDraft(sid, kind, null); };
  const add = () => { if (s.addConvo(sid, kind, date, text)) show(false); };
  return (
    <div className="stack" style={{ gap: '.6rem' }} id={`convo-${kind}`}>
      <div className="spread">
        <h3>{title}</h3>
        {!open && <button ref={opener} className="tag add" aria-label={`הוספת שיחה: ${title}`} onClick={() => show(true)}><Icon name="plus" />שיחה</button>}
      </div>
      {list.length > 0 && <div className="convo">
        {list.map((c, ci) => (
          <div className="convo-entry" key={ci}>
            <b className="num">{fmtDate(c.date)}</b><span>{c.text}</span>
            <button className="btn link sm" aria-label={`מחיקת השיחה מ-${fmtDate(c.date)}`} onClick={() => setDel({ date: c.date, text: c.text })}>מחיקה</button>
          </div>
        ))}
      </div>}
      {open && <><div className="two when-what">
        <div className="field"><label htmlFor={`cd-${kind}`}>תאריך השיחה</label>
          <input className={`input${future ? ' bad' : ''}`} type="date" id={`cd-${kind}`} max={todayISO()} value={date} onChange={(e) => setDraft(e.target.value, text)}
            aria-invalid={future || undefined} aria-describedby={future ? `cd-${kind}-err` : undefined} />
          {future && <span className="err small" id={`cd-${kind}-err`} role="alert">התאריך עוד לא הגיע. בחרו את היום שבו השיחה התקיימה.</span>}</div>
        <div className="field"><label htmlFor={`ct-${kind}`}>תמצית השיחה</label>
          <textarea className="input grow" rows={1} enterKeyHint="done" ref={field} id={`ct-${kind}`} data-autofocus placeholder="משפט או שניים" value={text} onChange={(e) => setDraft(date, e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); add(); } }} /></div>
      </div>
      <div className="row">
        <button className={`btn sm${text.trim() ? ' primary' : ''}`} onClick={add}>הוספת שיחה</button>
        {!text.trim() && <button className="btn sm quiet" onClick={() => show(false)}>ביטול</button>}
        {text.trim() && <span className="small muted">טיוטה: השיחה תיכנס לתיק רק אחרי ״הוספת שיחה״.</span>}
      </div></>}
      {del && (
        <ConfirmDialog title="למחוק את השיחה?" yes="מחיקה" danger onYes={() => s.delConvo(sid, kind, del)} onClose={() => setDel(null)}>
          <p>השיחה מ-<span className="num">{fmtDate(del.date)}</span> תימחק מהתיק. להחזיר אותה אפשר רק מיד אחרי המחיקה, ב״ביטול״:</p>
          <p className="muted">״{del.text}״</p>
        </ConfirmDialog>
      )}
    </div>
  );
}

/** The last chip in the row: "+", which becomes a field in its place. What is typed joins the person's own list. */
function AddTag({ sid }: { sid: number }) {
  const s = useStore();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const field = useRef<HTMLInputElement>(null);
  const plus = useRef<HTMLButtonElement>(null);
  const was = useRef(open);
  useEffect(() => { if (was.current !== open) (open ? field : plus).current?.focus(); was.current = open; }, [open]);
  const close = () => { setText(''); setOpen(false); };
  const add = () => { if (!text.trim() || s.addCustomTag(sid, text)) close(); };
  if (!open) return <button ref={plus} className="tag add" aria-label="הוספת אפשרות משלך" title="הוספת אפשרות משלך" onClick={() => setOpen(true)}><Icon name="plus" /></button>;
  return (
    <span className="tag typing">
      <input ref={field} id="hob-custom" placeholder="למשל: טיפוס קירות" aria-label="תחביב או כישור להוספה לרשימה שלך" enterKeyHint="done"
        value={text} onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } else if (e.key === 'Escape') close(); }} />
      <button className="go" aria-label={text.trim() ? 'הוספה' : 'סגירה'} onClick={add}><Icon name={text.trim() ? 'check' : 'close'} /></button>
    </span>
  );
}

export function HobbiesSection({ sid }: { sid: number }) {
  const s = useStore();
  const h = s.rec(sid).form.hobbies;
  const tags = h.tags ?? [];
  const mine = s.myTags();
  const others = tags.filter((t) => !BASE_TAGS.includes(t) && !mine.includes(t));
  const [more, setMore] = useState(false);

  const chip = (t: string) => (
    <button key={t} className="tag" aria-pressed={tags.includes(t)} onClick={() => s.toggleTag(sid, t)}>
      {tags.includes(t) && <span aria-hidden="true">✓</span>}{t}
    </button>
  );

  return (
    <>
      <SecHead sec="hobbies"><div className="meta">ימולא ע״י המחנך/ת</div></SecHead>
      <div className="stack" style={{ gap: '1rem' }}>
        <div className="stack" style={{ gap: '.3rem' }}>
          <h3>כישורים ייחודיים, תחביבים ותכונות</h3>
          <p className="small muted">מסמנים מה מתאים, או מוסיפים אפשרות משלך.</p>
        </div>
        {/* the general options, then her own list, then what others marked for this student */}
        <div className="tags" role="group" aria-label="כישורים, תחביבים ותכונות">
          {BASE_TAGS.map(chip)}
          {mine.map((t) => s.ui.editTags ? (
            <span className="tag editing" key={t}>{t}
              <button className="x" aria-label={`הסרת ${t} מהרשימה שלי`} onClick={() => s.removeMyTag(t)}>✕</button>
            </span>
          ) : chip(t))}
          {others.map(chip)}
          <AddTag sid={sid} />
          {mine.length > 0 && (
            <button className="btn link sm" onClick={() => s.setUi({ editTags: !s.ui.editTags })}>{s.ui.editTags ? 'סיום עריכה' : 'עריכת הרשימה שלי'}</button>
          )}
        </div>

        {!h.text && !more ? <div><button className="tag add" onClick={() => setMore(true)}><Icon name="plus" />פירוט נוסף</button></div> :         <div className="field">
          <label htmlFor="hob">כישור ייחודי או פירוט נוסף <span className="muted small">(לא חובה)</span></label>
          <p className="small muted">למשהו שמתאים רק לתלמיד/ה הזה/ו, למשל הישג מיוחד או פרט שחשוב לצוות לדעת.</p>
          <Saves value={h.text}><textarea className="input" id="hob" rows={3} value={h.text ?? ''} autoFocus={more} onChange={(e) => { setMore(true); s.setHobbyText(sid, e.target.value); }} /></Saves>
        </div>}
      </div>
      <Conversations sid={sid} kind="student" title="שיחות אישיות עם התלמיד/ה" />
      <Conversations sid={sid} kind="parents" title="שיחות עם ההורים" />
    </>
  );
}
