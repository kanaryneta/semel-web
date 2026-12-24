import { useState } from 'react';
import { BASE_TAGS } from '../../config/tik';
import { fmtDate, todayISO } from '../../lib/util';
import { useStore } from '../../store';
import { ConfirmDialog, Saves } from '../common';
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
  const add = () => { if (s.addConvo(sid, kind, date, text)) s.setConvoDraft(sid, kind, null); };
  return (
    <div className="stack" style={{ gap: '.6rem' }} id={`convo-${kind}`}>
      <h3>{title}</h3>
      <div className="convo">
        {list.length ? list.map((c, ci) => (
          <div className="convo-entry" key={ci}>
            <b className="num">{fmtDate(c.date)}</b><span>{c.text}</span>
            <button className="btn link sm" aria-label={`מחיקת השיחה מ-${fmtDate(c.date)}`} onClick={() => setDel({ date: c.date, text: c.text })}>מחיקה</button>
          </div>
        )) : <p className="muted small">עדיין לא נרשמו שיחות.</p>}
      </div>
      <div className="two">
        <div className="field"><label htmlFor={`cd-${kind}`}>תאריך השיחה</label>
          <input className={`input${future ? ' bad' : ''}`} type="date" id={`cd-${kind}`} max={todayISO()} value={date} onChange={(e) => setDraft(e.target.value, text)}
            aria-invalid={future || undefined} aria-describedby={future ? `cd-${kind}-err` : undefined} />
          {future && <span className="err small" id={`cd-${kind}-err`} role="alert">התאריך עוד לא הגיע. בחרו את היום שבו השיחה התקיימה.</span>}</div>
        <div className="field"><label htmlFor={`ct-${kind}`}>תמצית השיחה</label>
          <input className="input" id={`ct-${kind}`} data-autofocus placeholder="משפט או שניים" value={text} onChange={(e) => setDraft(date, e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} /></div>
      </div>
      <div className="row">
        <button className={`btn sm${text.trim() ? ' primary' : ''}`} onClick={add}>הוספת שיחה</button>
        {text.trim() && <span className="small muted">טיוטה: השיחה תיכנס לתיק רק אחרי ״הוספת שיחה״.</span>}
      </div>
      {del && (
        <ConfirmDialog title="למחוק את השיחה?" yes="מחיקה" danger onYes={() => s.delConvo(sid, kind, del)} onClose={() => setDel(null)}>
          <p>השיחה מ-<span className="num">{fmtDate(del.date)}</span> תימחק מהתיק. להחזיר אותה אפשר רק מיד אחרי המחיקה, ב״ביטול״:</p>
          <p className="muted">״{del.text}״</p>
        </ConfirmDialog>
      )}
    </div>
  );
}

export function HobbiesSection({ sid }: { sid: number }) {
  const s = useStore();
  const h = s.rec(sid).form.hobbies;
  const tags = h.tags ?? [];
  const mine = s.myTags();
  const others = tags.filter((t) => !BASE_TAGS.includes(t) && !mine.includes(t));
  const [custom, setCustom] = useState('');
  const add = () => { if (s.addCustomTag(sid, custom)) setCustom(''); };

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
          <p className="small muted">מסמנים את מה שמתאים לתלמיד/ה. מה שלא מופיע, מוסיפים לרשימה שלך.</p>
        </div>
        <div className="tags" role="group" aria-label="אפשרויות כלליות">{BASE_TAGS.map(chip)}</div>

        <div className="stack" style={{ gap: '.5rem' }}>
          <div className="spread">
            <span className="tag-group">הרשימה שלך · רק את/ה רואה אותה, בכל התלמידים שלך</span>
            {mine.length > 0 && (
              <button className="btn link sm" onClick={() => s.setUi({ editTags: !s.ui.editTags })}>{s.ui.editTags ? 'סיום עריכה' : 'עריכת הרשימה שלי'}</button>
            )}
          </div>
          {mine.length ? (
            <div className="tags" role="group" aria-label="הרשימה שלך">
              {mine.map((t) => s.ui.editTags ? (
                <span className="tag editing" key={t}>{t}
                  <button className="x" aria-label={`הסרת ${t} מהרשימה שלי`} onClick={() => s.removeMyTag(t)}>✕</button>
                </span>
              ) : chip(t))}
            </div>
          ) : <p className="small muted">עדיין לא הוספת אפשרויות משלך.</p>}
          <div className="row hob-add">
            <input className="input" id="hob-custom" placeholder="למשל: טיפוס קירות" style={{ flex: '1 1 14rem', width: 'auto' }}
              aria-label="תחביב או כישור להוספה לרשימה שלך" value={custom} onChange={(e) => setCustom(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
            <button className="btn sm" onClick={add}>הוספה לרשימה שלי</button>
          </div>
        </div>

        {others.length > 0 && (
          <div className="stack" style={{ gap: '.5rem' }}>
            <span className="tag-group">סומנו קודם עבור התלמיד/ה</span>
            <div className="tags">{others.map(chip)}</div>
          </div>
        )}

        <div className="field">
          <label htmlFor="hob">כישור ייחודי או פירוט נוסף <span className="muted small">(לא חובה)</span></label>
          <p className="small muted">למשהו שמתאים רק לתלמיד/ה הזה/ו, למשל הישג מיוחד או פרט שחשוב לצוות לדעת.</p>
          <Saves value={h.text}><textarea className="input" id="hob" rows={3} value={h.text ?? ''} onChange={(e) => s.setHobbyText(sid, e.target.value)} /></Saves>
        </div>
      </div>
      <Conversations sid={sid} kind="student" title="תמצית שיחות אישיות עם התלמיד/ה" />
      <Conversations sid={sid} kind="parents" title="תמצית שיחות עם ההורים" />
    </>
  );
}
