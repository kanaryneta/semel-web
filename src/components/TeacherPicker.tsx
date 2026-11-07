import { useId, useRef, useState, type KeyboardEvent } from 'react';

export interface PickOpt {
  name: string;
  /** a second line: what the teacher does now */
  sub?: string;
  /** the heading the option is listed under */
  group: string;
}

type Item = { kind: 'opt'; o: PickOpt } | { kind: 'none' } | { kind: 'new' };
const norm = (x: string) => x.replace(/["״׳']/g, '').trim();

/**
 * Choosing a teacher from a long staff list: type part of a name (or a role, "שילוב") and the list narrows.
 * Arrows and Enter work too. `onNew` adds "a teacher who isn't in the system yet", with what was typed.
 */
export function TeacherPicker({ label, value, opts, empty, placeholder, gap, inline, autoFocus, id: inputId, onPick, onNew }: {
  label: string;
  value: string;
  opts: PickOpt[];
  /** shown when nobody is chosen; with it, the list also offers to clear the choice */
  empty?: string;
  /** shown in the empty box instead of "בחירה" (when `empty` isn't given) */
  placeholder?: string;
  /** nobody is here and somebody should be: shown in red */
  gap?: boolean;
  /** the list opens inside the page (in a dialog), not over it */
  inline?: boolean;
  autoFocus?: boolean;
  /** the input's id, for a <label htmlFor> outside */
  id?: string;
  onPick: (name: string) => void;
  onNew?: (typed: string) => void;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);

  const hits = opts.filter((o) => norm(`${o.name} ${o.sub ?? ''}`).includes(norm(q)));
  const items: Item[] = [
    ...(empty !== undefined && value && !q ? [{ kind: 'none' } as Item] : []),
    ...hits.map((o): Item => ({ kind: 'opt', o })),
    ...(onNew ? [{ kind: 'new' } as Item] : []),
  ];
  const close = () => { setOpen(false); setQ(''); };
  const choose = (it: Item | undefined) => {
    if (!it) return;
    close();
    input.current?.blur();
    if (it.kind === 'new') onNew?.(q.trim());
    else onPick(it.kind === 'none' ? '' : it.o.name);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) { setOpen(true); return; }
      setActive((a) => (a + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (open) choose(items[active]);
      else setOpen(true);
    } else if (e.key === 'Escape' && open) {
      e.preventDefault();
      close();
    }
  };

  let lastGroup = '';
  const optId = (k: number) => `${id}-o${k}`;
  return (
    <div className={`picker${inline ? ' inline' : ''}`}>
      <input ref={input} id={inputId} className={`input${gap ? ' gap' : ''}`} role="combobox" aria-label={label} aria-expanded={open}
        aria-controls={`${id}-list`} aria-autocomplete="list" aria-activedescendant={open && items[active] ? optId(active) : undefined}
        autoComplete="off" autoFocus={autoFocus}
        value={open ? q : value} placeholder={open ? (value || 'הקלידו שם…') : (empty ?? placeholder ?? 'בחירה')}
        onFocus={() => { setOpen(true); setActive(0); }}
        onBlur={close}
        onChange={(e) => { setQ(e.target.value); setOpen(true); setActive(0); }}
        onKeyDown={onKey} />
      <span className="picker-caret" aria-hidden="true">⌄</span>
      {open && (
        // mousedown would blur the input before the click lands
        <div className="picker-list" id={`${id}-list`} role="listbox" aria-label={label} onMouseDown={(e) => e.preventDefault()}>
          {items.map((it, k) => {
            const head = it.kind === 'opt' && it.o.group !== lastGroup ? (lastGroup = it.o.group) : null;
            return (
              <div key={it.kind === 'opt' ? it.o.name : it.kind}>
                {head && <div className="picker-h" role="presentation">{head}</div>}
                {it.kind === 'new' && !hits.length && <div className="picker-h" role="presentation">אין במאגר מורה כזה/כזו</div>}
                <div id={optId(k)} role="option" aria-selected={k === active}
                  className={`picker-o${it.kind === 'new' ? ' new' : ''}${it.kind === 'opt' && it.o.name === value ? ' cur' : ''}`}
                  onMouseEnter={() => setActive(k)} onClick={() => choose(it)}>
                  {it.kind === 'opt' && <><span>{it.o.name}</span>{it.o.sub && <span className="sub">{it.o.sub}</span>}</>}
                  {it.kind === 'none' && <span className="muted">{empty} (ביטול השיבוץ)</span>}
                  {it.kind === 'new' && <span>{q.trim() ? `+ הוספת ״${q.trim()}״: מורה שעוד לא במערכת` : '+ מורה חדש/ה שעוד לא במערכת…'}</span>}
                </div>
              </div>
            );
          })}
          {!hits.length && !onNew && <div className="picker-h" role="presentation">אין במאגר מורה כזה/כזו</div>}
        </div>
      )}
    </div>
  );
}
