import { useState } from 'react';
import type { FieldDef, FormValues, Student, StudentRecord } from '../../types';
import { parts } from '../../config/forms';
import { missing, visible } from '../../lib/logic';
import { filled, fmtDate, stem } from '../../lib/util';
import { delFile } from '../../lib/files';
import { useStore } from '../../store';
import { Saves } from '../common';
import { GrowText } from '../GrowText';
import { AddFile, FileChip } from '../FilePick';

export interface FieldsProps {
  defs: FieldDef[];
  vals: FormValues;
  set: (k: string, v: string) => void;
  setMany: (v: FormValues) => void;
  st: Student;
  r: StudentRecord;
  sid: number;
  /** prefix for element ids (so "jump to the next missing field" can find them) */
  idp: string;
}

const optsOf = (f: FieldDef, st: Student) => (typeof f.opts === 'function' ? f.opts(st) : f.opts ?? []);

/** The fields of a form page or a log entry, laid out for a phone first. */
export function Fields(p: FieldsProps) {
  const shown = visible(p.defs, p.vals, p.st);
  return (
    <div className="fgrid">
      {shown.map((f, i) => f.g
        ? <div className="fgroup" key={`g${i}`}>{f.g}{f.hint && <p className="small muted">{f.hint}</p>}</div>
        : <Field key={f.k ?? `x${i}`} f={f} {...p} />)}
    </div>
  );
}

function Field({ f, vals, set, setMany, st, r, sid, idp }: FieldsProps & { f: FieldDef }) {
  const s = useStore();
  const id = `${idp}-${f.k ?? 'preset'}`;
  const v = f.k ? vals[f.k] ?? '' : '';
  const wide = f.wide || f.type === 'textarea' || f.type === 'yn';
  const cls = `field${wide ? ' wide' : ''}${f.half ? ' half' : ''}`;
  const optional = f.k && !f.req && !f.src && f.type !== 'check' && <span className="muted small"> (לא חובה)</span>;
  const hint = f.hint && <p className="small muted">{f.hint}</p>;
  const reqNote = f.reqNote && <span className="req-note"> - שדה חובה</span>;
  const other = f.other && parts(v).includes('אחר') && (
    <Saves value={vals[`${f.k}_o`]}>
      <input className="input" aria-label={`${f.l}: אחר, פירוט`} placeholder="מה? (חובה)" value={vals[`${f.k}_o`] ?? ''}
        onChange={(e) => set(`${f.k}_o`, e.target.value)} />
    </Saves>
  );

  if (f.src) {
    return (
      <div className={`${cls} src`} id={id}>
        <span className="lbl">{f.l}</span>
        <div className="ro"><span className="num">{f.src(st)}</span><small>ממשוב</small></div>
      </div>
    );
  }

  const picks = f.type === 'textarea' ? f.picks?.(vals) : undefined;

  switch (f.type) {
    case 'preset': {
      const press = () => {
        const add = typeof f.apply === 'function' ? f.apply(r) : f.apply ?? {};
        if (!Object.keys(add).length) { s.warn('עדיין אין בתיק דירוגים שאפשר להציע מהם. אפשר לבחור ידנית.'); return; }
        setMany(add);
      };
      return <div className="field wide preset" id={id}><button className="btn sm" onClick={press}>✓ {f.l}</button></div>;
    }

    case 'check':
      return (
        <div className={`${cls} wide`} id={id}>
          <label className="checkall">
            <input type="checkbox" checked={v === '1'} onChange={(e) => set(f.k!, e.target.checked ? '1' : '')} />
            <span><b>{f.l}</b>{hint}</span>
          </label>
        </div>
      );

    case 'choice':
    case 'multi': {
      const multi = f.type === 'multi';
      const on = parts(v);
      const toggle = (o: string) => {
        if (!multi) { set(f.k!, v === o ? '' : o); return; }
        set(f.k!, (on.includes(o) ? on.filter((x) => x !== o) : [...on, o]).join('|'));
      };
      return (
        <div className={cls} id={id}>
          <span className="lbl" id={`${id}-l`}>{f.l}{reqNote}{optional}</span>
          {hint}
          <div className={f.list ? 'checklist' : 'choices'} role="group" aria-labelledby={`${id}-l`}>
            {optsOf(f, st).map((o) => (
              <button key={o} className="opt" aria-pressed={on.includes(o)} onClick={() => toggle(o)}>
                {f.list && <span className={`box${multi ? '' : ' round'}`} aria-hidden="true">{on.includes(o) ? '✓' : ''}</span>}{o}
              </button>
            ))}
          </div>
          {other}
        </div>
      );
    }

    case 'rate': {
      const sg = f.suggest?.(r);
      const label = (x: string) => f.rate!.find((o) => o[0] === x)?.[1] ?? x;
      return (
        <div className={cls} id={id}>
          <span className="lbl" id={`${id}-l`}>{f.l}{reqNote}{optional}</span>
          {hint}
          {sg && (
            <div className="suggest small">
              <span>הצעה מהתיק: <b>{label(sg.v)}</b> · {sg.why}</span>
              {v !== sg.v && <button className="btn link sm" onClick={() => set(f.k!, sg.v)}>לקבל את ההצעה</button>}
            </div>
          )}
          <div className={f.list ? 'checklist' : 'choices rate'} role="group" aria-labelledby={`${id}-l`}>
            {f.rate!.map(([val, lab]) => (
              <button key={val} className={`opt${!v && sg?.v === val ? ' was' : ''}`} aria-pressed={v === val} onClick={() => set(f.k!, v === val ? '' : val)}>
                {f.list && <span className="box round" aria-hidden="true">{v === val ? '✓' : ''}</span>}
                {f.list ? <><b className="num">{val}</b>&nbsp;·&nbsp;{lab}</> : lab}
              </button>
            ))}
          </div>
        </div>
      );
    }

    case 'yn': {
      const needDetail = filled(v) && (!f.detailWhen || v === f.detailWhen);
      const d = vals[`${f.k}_d`] ?? '';
      return (
        <div className={`${cls} yn-field`} id={id}>
          <span className="lbl" id={`${id}-l`}>{f.l}</span>
          {hint}
          <div className="choices yn2" role="group" aria-labelledby={`${id}-l`}>
            {['כן', 'לא'].map((o) => <button key={o} className="opt" aria-pressed={v === o} onClick={() => set(f.k!, v === o ? '' : o)}>{o}</button>)}
          </div>
          {needDetail && (
            <Saves value={d}>
              <GrowText aria-label={`${f.l}: פירוט`} placeholder="פירוט (חובה)" value={d} onText={(t) => set(`${f.k}_d`, t)} />
            </Saves>
          )}
        </div>
      );
    }

    case 'sign':
      return (
        <div className={`${cls} wide`} id={id}>
          <span className="lbl">{f.l}</span>
          {v ? (
            <div className="signed">
              <span>✓ נחתם: <b>{v}</b></span>
              <button className="btn link sm" onClick={() => set(f.k!, '')}>ביטול החתימה</button>
            </div>
          ) : (
            <>
              <p className="small muted">החתימה רושמת את שמך, התפקיד והתאריך.</p>
              <div><button className="btn primary" onClick={() => set(f.k!, s.signature(sid))}>חתימה ואישור: {s.role.name}</button></div>
            </>
          )}
        </div>
      );

    case 'file': {
      const old = vals[`${f.k}_id`];
      const put = async (fl: File) => {
        const nv = await s.saveFile(f.k!, fl, sid);
        if (!nv) return;
        if (old) delFile(old);
        setMany(nv);
        if (!s.memOnly) s.toast(`״${stem(fl.name)}״ נשמר בתיק של ${st.first}.`);
      };
      const remove = () => {
        const was = { [f.k!]: v, [`${f.k}_id`]: old ?? '', [`${f.k}_sz`]: vals[`${f.k}_sz`] ?? '' };
        setMany({ [f.k!]: '', [`${f.k}_id`]: '', [`${f.k}_sz`]: '' });
        s.fileRemoved(v, old, () => setMany(was));
      };
      const scanName = `סריקה ${st.first} ${st.last} ${fmtDate(new Date())}`;
      return (
        <div className={cls} id={id}>
          <span className="lbl">{f.l}</span>
          {!v && hint}
          {v
            ? <FileChip name={v} id={old} size={vals[`${f.k}_sz`]} scanName={scanName} onReplace={put} onRemove={remove} />
            : <AddFile compact scanName={scanName} onFiles={(fs) => put(fs[0])} />}
        </div>
      );
    }

    case 'textarea':
      return (
        <div className={cls} id={id}>
          <label htmlFor={`${id}-i`}>{f.l}{optional}</label>
          {hint}
          {f.prefill && !filled(v) && (
            <div>
              <button className="btn sm quiet" onClick={() => {
                const t = f.prefill!.from(r);
                if (filled(t)) set(f.k!, t); else s.warn('עדיין אין בתיק מה להעתיק לכאן.');
              }}>{f.prefill.label}</button>
            </div>
          )}
          {picks && <Picks id={id} opts={picks} v={v} set={(t) => set(f.k!, t)} />}
          <Saves value={v}><GrowText id={`${id}-i`} placeholder={f.ph} value={v} onText={(t) => set(f.k!, t)} /></Saves>
        </div>
      );

    default:
      return (
        <div className={cls} id={id}>
          <label htmlFor={`${id}-i`}>{f.l}{optional}</label>
          {hint}
          <Saves value={v}>
            {f.type === 'date' || f.type === 'number'
              ? <input className="input" id={`${id}-i`} type={f.type === 'date' ? 'date' : 'text'} placeholder={f.ph}
                  inputMode={f.type === 'number' ? 'numeric' : undefined} value={v} onChange={(e) => set(f.k!, e.target.value)} />
              : <GrowText single id={`${id}-i`} placeholder={f.ph} value={v} onText={(t) => set(f.k!, t)} />}
          </Saves>
        </div>
      );
  }
}

/** "הצעת המערכת": a small button that opens ready-made lines; ticking one adds it to the text, unticking takes it out. */
function Picks({ id, opts, v, set }: { id: string; opts: string[]; v: string; set: (t: string) => void }) {
  const [open, setOpen] = useState(false);
  const lines = v.split('\n');
  const has = (o: string) => lines.some((l) => l.trim() === o);
  const toggle = (o: string) => {
    if (has(o)) set(lines.filter((l) => l.trim() !== o).join('\n'));
    else set(filled(v) ? `${v.replace(/\s+$/, '')}\n${o}` : o);
  };
  return (
    <div className="picks">
      <button className="btn sm quiet" aria-expanded={open} aria-controls={`${id}-p`} onClick={() => setOpen(!open)}>
        {open ? '▴' : '▾'} הצעת המערכת
      </button>
      {open && (
        <div className="checklist" id={`${id}-p`} role="group" aria-label="הצעת המערכת: מה שמסמנים נוסף לטקסט">
          {opts.map((o) => (
            <button key={o} className="opt" aria-pressed={has(o)} onClick={() => toggle(o)}>
              <span className="box" aria-hidden="true">{has(o) ? '✓' : ''}</span>{o}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** "3 required fields left", with a button that scrolls to the next one. Long forms on a phone need it. */
export function MissingBar({ defs, vals, st, idp, done }: { defs: FieldDef[]; vals: FormValues; st: Student; idp: string; done?: string }) {
  const m = missing(defs, vals, st);
  if (!m.length) return done ? <div className="note ok"><b>{done}</b></div> : null;
  const jump = () => {
    const el = document.getElementById(`${idp}-${m[0].k}`);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.querySelector<HTMLElement>('input, textarea, button')?.focus({ preventScroll: true });
  };
  return (
    <div className="missing">
      <span>נשארו <b className="num">{m.length}</b> {m.length === 1 ? 'שדה חובה' : 'שדות חובה'}</span>
      <button className="btn sm" onClick={jump}><span className="ellipsis">לשדה הבא: {m[0].l}</span></button>
    </div>
  );
}
