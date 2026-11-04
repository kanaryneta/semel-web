import type { ReactNode } from 'react';
import type { SectionKey } from '../../types';
import { SECTIONS } from '../../config/tik';

export function SecHead({ sec, children }: { sec: SectionKey; children?: ReactNode }) {
  const x = SECTIONS[sec];
  return (
    <div className="sec-head">
      <div className="spread"><h2>{x.title}</h2><span className="chip empty">עמ׳ {x.page} בתיק המקורי</span></div>
      {children}
    </div>
  );
}
