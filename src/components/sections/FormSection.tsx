import type { FormSectionKey } from '../../types';
import { FORM } from '../../config/forms';
import { STUDENTS } from '../../config/demoSchool';
import { useStore } from '../../store';
import { HelpNote } from '../common';
import { SecHead } from './SecHead';
import { Fields, MissingBar } from './Fields';

const INTRO: Record<FormSectionKey, { title: string; text: string; report?: boolean }> = {
  personal: { title: 'רוב הפרטים כבר כאן.', text: 'השדות הצהובים הגיעו ממשוב ואי אפשר לערוך אותם כאן. נשאר להשלים רק את השדות הלבנים, ורובם בלחיצה אחת.', report: true },
  development: { title: 'להשלמה ע״י המחנך/ת בסיוע היועץ/ת או הפסיכולוג/ית.', text: 'מה שההורים מסרו. בכל שאלה אפשר לסמן ״לא ידוע״. העמוד גלוי רק למחנך/ת וליועץ/ת.' },
  tests: { title: 'להשלמה ע״י מת״לית, מורת שילוב או מורה אל״ה, עד סוף נובמבר.', text: 'מבדקי המיפוי אינם חובה: ממלאים רק את מה שנערך. בגרסה המלאה אפשר לייבא את ציוני עמי״ת לכל השכבה מקובץ אקסל אחד.' },
  makav: { title: 'להשלמה ע״י מת״לית או מורת שילוב.', text: 'אם התלמיד/ה לא נבדק/ה בערכה, מסמנים זאת והעמוד נסגר.' },
  teamEnd: { title: 'ממלאים בישיבת הצוות הבין-מקצועי בסוף כיתה ז׳ ובסוף כיתה ח׳.', text: 'ליד כל תחום מופיעה הצעה מתוך הדירוגים שהמורים כבר מילאו, וכפתור אחד מקבל את כולן. אפשר להתחיל כבר עכשיו.' },
  midH: { title: 'ישיבת הצוות באמצע כיתה ח׳, אחרי תעודות המחצית.', text: 'אם התפקוד דורג 1 או 2 במחוון, נפתח בסוף העמוד חלק ״החלטות צב״מ״ לתלמידים עם חשד ללקות למידה.' },
  tzabamT: { title: 'למילוי ע״י המת״לית ברבעון הראשון של כיתה ט׳.', text: 'סיכום התהליך התלת-שנתי: מצב התלמיד/ה, ההחלטה על הפניה לאבחון וההתאמות המומלצות.' },
};

export function FormSection({ sid, sec }: { sid: number; sec: FormSectionKey }) {
  const s = useStore();
  const st = STUDENTS[sid];
  const r = s.rec(sid);
  const vals = r.form[sec];
  const intro = INTRO[sec];
  const idp = `f-${sec}`;
  return (
    <>
      <SecHead sec={sec} />
      <HelpNote id={`form:${sec}`} title={intro.title}
        actions={intro.report && <button className="btn sm quiet" onClick={() => s.toast('בגרסה האמיתית נפתח טופס קצר, והמזכירות מתקנת את הפרט במשוב.')}>פרט ממשוב לא נכון? דיווח למזכירות</button>}>
        <p>{intro.text}</p>
      </HelpNote>
      <Fields defs={FORM[sec]} vals={vals} st={st} r={r} sid={sid} idp={idp}
        set={(k, v) => s.setField(sid, sec, k, v)} setMany={(v) => s.setFields(sid, sec, v)} />
      <MissingBar defs={FORM[sec]} vals={vals} st={st} idp={idp} done="כל שדות החובה בעמוד מולאו." />
    </>
  );
}
