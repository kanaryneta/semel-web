import type { ReactNode } from 'react';
import type { SectionKey } from '../../types';
import { SECTIONS } from '../../config/tik';

export function SecHead({ sec, children }: { sec: SectionKey; children?: ReactNode }) {
  const x = SECTIONS[sec];
  return (
    <div className="sec-head">
      <div className="spread">
        <h2>{x.title}</h2>
        <span className="row" style={{ gap: '.4rem' }}>
          {x.later && <span className="chip partial">למילוי {x.later}</span>}
          {x.optional && <span className="chip empty">לא חובה</span>}
          {x.page && <span className="chip empty">עמ׳ {x.page} בתיק המקורי</span>}
        </span>
      </div>
      {x.later && <p className="small muted">אפשר להתחיל כבר עכשיו. העמוד לא נספר בהתקדמות של התקופה הנוכחית.</p>}
      {children}
    </div>
  );
}
