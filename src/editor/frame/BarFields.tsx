// The options bar's fields (docs/editor/08-visual-style.md): an axis of a place, a turn or a size, with its letter inside
// the field; the picked thing's first few settings, taken from its own Properties pane; and the row that holds what fits
// and puts the rest behind one button.
import { KindButton } from './KindPick';
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as RPointerEvent, type ReactNode } from 'react';
import { registry } from '@sculptor/core/moduleRegistry';
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { Icon } from '@sculptor/ui/icons';
import type { Item, Items, SelectItem, SliderItem } from '../ui/panel/items';
import type { PaneComponent } from '../ui/panel/props';

const plain = (v: number, d: number) => String(Number(v.toFixed(d)) || 0);

const shown = (v: number, d: number) => (Math.abs(v) >= 1000 ? v.toFixed(0) : Number(v.toFixed(d)) === 0 ? '0' : v.toFixed(d));

/** a number of the bar: a drag sideways changes it from where it is, a click types it; a drag or a typed number is one
 *  undo step. (Not the scrub field: it takes the value under the pointer, and these are too narrow for that.) */
export function Num({ name, letter, value, step, digits, per = step, min = -Infinity, max = Infinity, undo, title, onChange }: {
  name: string; letter?: string; value: number; step: number; digits: number; /** how much a pixel of a drag is */ per?: number; min?: number; max?: number;
  /** the undo step (none: the tool's own settings are not in the history) */ undo?: string; title?: string; onChange: (v: number) => void;
}) {
  const [text, setText] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null), opened = useRef(false), drop = useRef(false), typing = text !== null;
  useLayoutEffect(() => { if (typing) input.current?.select(); }, [typing]);
  const put = (v: number) => {
    if (!Number.isFinite(v)) return;
    v = Math.min(max, Math.max(min, v));
    if (v === value) return;
    if (!opened.current) { opened.current = true; if (undo) useEditor.getState().pushHistory(undo); }
    onChange(v);
  };
  const down = (e: RPointerEvent<HTMLLabelElement>) => {
    if (e.button !== 0 || typing) return;
    e.preventDefault();
    const el = e.currentTarget, x0 = e.clientX, v0 = value;
    let moved = false;
    el.setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - x0;
      if (!moved && Math.abs(dx) < 3) return;
      moved = true;
      const by = Math.round((dx * per * (ev.shiftKey ? 10 : ev.altKey ? 0.1 : 1)) / step) * step;
      put(Number((v0 + by).toFixed(4)));
    };
    const end = (ev: PointerEvent) => {
      el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', end); el.removeEventListener('pointercancel', end);
      opened.current = false;
      if (!moved && ev.type === 'pointerup') input.current?.focus();
    };
    el.addEventListener('pointermove', move); el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  };
  const commit = () => { if (!drop.current && text !== null && text.trim() !== '' && text !== plain(value, 3)) put(Number(text.replace(',', '.'))); opened.current = false; setText(null); };
  const part = Number.isFinite(max - min) && !typing ? Math.min(1, Math.max(0, (value - min) / (max - min || 1))) : 0;
  return (
    <label className={`to-num ${letter ? 'to-axis' : ''} ${typing ? 'typing' : ''}`} title={title ?? `${name}: drag, or click to type`} onPointerDown={down} onClick={(e) => { if (!typing) e.preventDefault(); }}>
      <i style={{ width: `${part * 100}%` }} />
      {letter && <span>{letter}</span>}
      <input ref={input} inputMode="decimal" aria-label={name} value={text ?? shown(value, digits)}
        onFocus={() => { drop.current = false; setText(plain(value, 3)); }}
        onChange={(e) => setText(e.target.value)} onBlur={commit}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Enter') e.currentTarget.blur();
          else if (e.key === 'Escape') { drop.current = true; e.currentTarget.blur(); }
          else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            const v = Math.min(max, Math.max(min, Number((value + (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1)).toFixed(4))));
            put(v); setText(plain(v, 3));
          }
        }} />
    </label>
  );
}
const decimals = (step: number) => Math.min(3, (String(step).split('.')[1] ?? '').length);
/** a number with an end at both sides: its whole range is 200 px of a drag */
export function Ranged({ label, value, min, max, step = 0.01, digits, undo, onChange }: { label: string; value: number; min: number; max: number; step?: number; digits?: number; undo?: string; onChange: (v: number) => void }) {
  return <Num name={label} value={value} min={min} max={max} step={step} per={(max - min) / 200} digits={digits ?? decimals(step)} undo={undo} onChange={onChange} />;
}

export function Axes({ value, step, digits, undo, onChange }: { value: [number, number, number]; step: number; digits: number; undo: string; onChange: (v: [number, number, number]) => void }) {
  return <div className="to-axes">{(['X', 'Y', 'Z'] as const).map((n, i) => <Num key={n} name={`${undo} ${n}`} letter={n} value={value[i]} step={step} digits={digits} undo={undo} onChange={(v) => { const p = [...value] as [number, number, number]; p[i] = v; onChange(p); }} />)}</div>;
}

const FEW = 4;
/** the first choices and numbers of a pane, in its own order (its first tab's; not what it says of the row itself) */
function firsts(items: Items, out: (SelectItem | SliderItem)[] = []): (SelectItem | SliderItem)[] {
  for (const it of items as (Item | false | null | undefined | 0 | '')[]) {
    if (out.length >= FEW) break;
    if (!it) continue;
    if (it.type === 'select' || it.type === 'slider') out.push(it);
    else if (it.type === 'tabs') { const t = it.tabs.find((x) => x && x.items.some(Boolean)); if (t) firsts(t.items, out); }
    else if ((it.type === 'group' && it.key !== 'object') || it.type === 'section' || it.type === 'sub') firsts(it.items, out);
  }
  return out;
}
const Main = ({ e, build }: { e: EntityBase; build: (e: EntityBase) => Items }) => <ItemFields items={build(e)} />;
/** the first few choices and numbers among `items`, as fields of the bar */
export function ItemFields({ items }: { items: Items }) {
  return <>{firsts(items).map((it, k) => (it.type === 'select' && it.kinds ? <KindButton key={it.kinds} tool={it.kinds} value={it.value} onChange={it.onChange} /> :
    <label key={it.key ?? `${it.label}${k}`} className="to-field" title={it.hint}>
      <span>{it.label}{it.type === 'slider' && it.suffix?.trim() ? ` (${it.suffix.trim()})` : ''}</span>
      {it.type === 'select' ? <select value={it.value} onChange={(ev) => it.onChange(ev.target.value)}>{it.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
        : <Ranged label={it.label} undo={it.history === false ? undefined : it.history ?? it.label} value={it.value} min={it.min} max={it.max} step={it.step} digits={it.precision} onChange={it.onChange} />}
    </label>
  ))}</>;
}
/** the picked thing's main settings */
export function MainFields({ e }: { e: EntityBase }) {
  const build = (registry.propertiesFor(e.kind, e.id)?.PropertiesComponent as PaneComponent | undefined)?.build;
  return build ? <Main key={e.id} e={e} build={build} /> : null;
}

/** a row of options: what does not fit wraps out of sight, and the button opens all of it over the view */
export function BarRow({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null), box = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false), [open, setOpen] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const look = () => { if (!el.classList.contains('open')) { setMore(el.scrollHeight > el.clientHeight + 6); el.scrollTop = 0; } };
    const ro = new ResizeObserver(look), mo = new MutationObserver(look);
    ro.observe(el); mo.observe(el, { childList: true, subtree: true, characterData: true });
    look();
    return () => { ro.disconnect(); mo.disconnect(); };
  }, []);
  useEffect(() => {
    if (!open) return;
    const out = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); } };
    addEventListener('pointerdown', out, true); addEventListener('keydown', key, true);
    return () => { removeEventListener('pointerdown', out, true); removeEventListener('keydown', key, true); };
  }, [open]);
  return (
    <div className="fr-osb" ref={box}>
      <div className={`fr-os ${open ? 'open' : ''}`} ref={ref} onFocus={(e) => { const el = ref.current; if (el && !open && e.target.getBoundingClientRect().top > el.getBoundingClientRect().bottom - 4) setOpen(true); }}>{children}</div>
      {(more || open) && <button type="button" className={`fr-ib fr-om ${open ? 'on' : ''}`} aria-expanded={open} title="The rest of the options" aria-label="The rest of the options" onClick={() => setOpen((o) => !o)}><Icon name="fr.dots" size={16} /></button>}
    </div>
  );
}
