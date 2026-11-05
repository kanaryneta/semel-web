import type { FieldDef, FormSectionKey, FormValues, Student } from '../../types';
import { FORM } from '../../config/tik';
import { STUDENTS } from '../../config/demoSchool';
import { useStore } from '../../store';
import { SecHead } from './SecHead';
import { Saves } from '../common';

const INTRO: Partial<Record<FormSectionKey, { title: string; text: string; report?: boolean }>> = {
  personal: { title: 'רוב הפרטים כבר כאן.', text: 'השדות הצהובים הגיעו ממשוב ואי אפשר לערוך אותם כאן. נשאר להשלים רק את השדות הלבנים.', report: true },
  diagnoses: { title: 'להשלמה ע״י יועצת או פסיכולוג/ית.', text: 'הפרק הזה גלוי רק ליועצת, לפסיכולוג/ית ולמחנכת. מורים מקצועיים לא רואים אותו.' },
  tests: { title: 'להשלמה ע״י מת״לית, מורת שילוב או מורה אל״ה.', text: 'בגרסה המלאה אפשר לייבא את ציוני עמי״ת לכל השכבה מקובץ אקסל אחד.' },
};

function Field({ sid, sec, f, vals, st }: { sid: number; sec: FormSectionKey; f: FieldDef; vals: FormValues; st: Student }) {
  const s = useStore();
  const id = `f-${sec}-${f.k}`;
  const cls = f.wide || f.type === 'textarea' ? 'field wide' : 'field';
  if (f.src) {
    return (
      <div className={cls}>
        <span className="lbl">{f.l}</span>
        <div className="ro"><span className="num">{f.src(st)}</span><small>ממשוב</small></div>
      </div>
    );
  }
  const v = vals[f.k!] ?? '';
  const opt = !f.req && <span className="muted small"> (לא חובה)</span>;
  if (f.type === 'choice') {
    return (
      <div className={cls}>
        <span className="lbl" id={`${id}-l`}>{f.l}{opt}</span>
        <div className="choices" role="group" aria-labelledby={`${id}-l`}>
          {f.opts!.map((o) => (
            <button key={o} className="opt" aria-pressed={v === o} onClick={() => s.toggleChoice(sid, sec, f.k!, o)}>{o}</button>
          ))}
        </div>
      </div>
    );
  }
  if (f.type === 'textarea') {
    return (
      <div className={cls}>
        <label htmlFor={id}>{f.l}</label>
        <Saves value={v}><textarea className="input" id={id} value={v} onChange={(e) => s.setField(sid, sec, f.k!, e.target.value)} /></Saves>
      </div>
    );
  }
  return (
    <div className={cls}>
      <label htmlFor={id}>{f.l}{opt}</label>
      <Saves value={v}>
        <input className="input" id={id} type={f.type === 'date' ? 'date' : 'text'} inputMode={f.type === 'number' ? 'numeric' : undefined}
          value={v} onChange={(e) => s.setField(sid, sec, f.k!, e.target.value)} />
      </Saves>
    </div>
  );
}

export function FormSection({ sid, sec }: { sid: number; sec: FormSectionKey }) {
  const s = useStore();
  const st = STUDENTS[sid];
  const vals = s.rec(sid).form[sec];
  const fields = FORM[sec].filter((f) => !f.show || f.show(vals));
  const intro = INTRO[sec];
  return (
    <>
      <SecHead sec={sec} />
      {intro && (
        <div className="note info">
          <b>{intro.title}</b><p>{intro.text}</p>
          {intro.report && <div><button className="btn sm quiet" onClick={() => s.toast('בגרסה האמיתית נפתח טופס קצר, והמזכירות מתקנת את הפרט במשוב.')}>פרט ממשוב לא נכון? דיווח למזכירות</button></div>}
        </div>
      )}
      <div className="fgrid">
        {fields.map((f, k) => f.g
          ? <div className="fgroup" key={k}>{f.g}</div>
          : <Field key={f.k} sid={sid} sec={sec} f={f} vals={vals} st={st} />)}
      </div>
    </>
  );
}
