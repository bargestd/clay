// A choice with a search: a WAI-ARIA combobox (an editable box over a listbox) for a list too long for a select
// (Kobina, 25 Nov 2026: "the outfit dropdown ... should now be changed to a combobox with search"; "use the combobox
// for the make recipe dropdown as well"; "put the combobox in clay"). The box shows the choice; focused, its text is
// selected and typing filters the list (every word, without accents or case, against an option's label, its group and
// its detail; the matches marked), the arrows move through what can be picked, Enter picks, Escape puts the choice
// back and closes, and leaving the box closes it unchanged. Options may come under group headings, carry a muted
// detail, and be shown but not pickable (disabled, the reason as their tooltip). The list is put in the body (a dock's
// scroll box would clip it), under the box or above it where there is more room, and follows the box while anything
// scrolls.
//
// Options may carry a picture (a garment's thumbnail), drawn beside the label. With `views` the list is offered two
// ways, switched by a toggle at its top and kept per viewer under that key (Kobina, 27 Nov: "list view as exists but
// now with thumbnails and grid view like the fabric drop down but with max 3 items per row"): a list, a row an
// option, and a grid, three tiles a row under each group's heading, each a larger picture over its name. In the grid
// the up and down arrows go a row (to the tile nearest the active's column), the left and right arrows a tile, and Page
// Up and Down three rows; the filter, Enter, Escape and the pointer are the list's.
//
// It is Clay's field (the label over the control, `.field`) with a `label`, or the bare control without one. Its
// pointer and focus events bubble as the box's own through the portal, so a row it sits in sees a pick as a click.
//
// (Written for Clay's src/editor/ui, beside SearchBox.tsx: it imports nothing but React. Kept here until Clay can be
// written to: this repo's .claude/settings.json denies every write under Clay. Moved, its users import it from
// './Combobox'.)
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import './combobox.css';

export interface ComboOption {
  value: string;
  label: string;
  /** the heading it is listed under: options of a group are kept together, the groups in the order first met */
  group?: string;
  /** muted text at the row's right: a tag, a count, a warning */
  detail?: string;
  /** shown but not pickable */
  disabled?: boolean;
  /** its tooltip (a disabled one's reason) */
  hint?: string;
  /** its picture (a thumbnail): beside its label in the list, over it in the grid. It fills a square box */
  picture?: ReactNode;
}

export type ComboView = 'list' | 'grid';

export interface ComboboxProps {
  value: string;
  options: ComboOption[];
  onChange(value: string): void;
  /** the field's label over it (Clay's `.field`); without one it is the bare control */
  label?: string;
  /** the box's name to a screen reader when it has no label */
  ariaLabel?: string;
  /** the field's tooltip */
  hint?: string;
  /** shown in the box when the value is no option's (nothing chosen) */
  placeholder?: string;
  /** what the list says when nothing matches */
  empty?: string;
  disabled?: boolean;
  className?: string;
  /** the list offered as a list or a grid of the options' pictures, switched at its top; the choice kept per viewer
   *  under this key (comboboxes sharing a key share it) */
  views?: string;
}

/** a character without its accents, in lower case (one character: a place in a folded label is the same place in it) */
const foldChar = (c: string): string => c.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().charAt(0) || ' ';

/** lower case without accents, runs of anything but letters and digits one space */
export const foldText = (s: string): string => Array.from(s, foldChar).join('').replace(/[^a-z0-9]+/g, ' ').trim();

/** the options every word of `q` starts a word of (their label, group or detail: "men" finds the men's and not the
 *  women's), in their order; where none does, those every word is found in anywhere; all of them for no words */
export function filterOptions(options: ComboOption[], q: string): ComboOption[] {
  const words = foldText(q).split(' ').filter(Boolean);
  if (!words.length) return options;
  const hays = options.map((o) => ` ${foldText(`${o.label} ${o.group ?? ''} ${o.detail ?? ''}`)}`);
  const starts = options.filter((_, i) => words.every((w) => hays[i].includes(` ${w}`)));
  return starts.length ? starts : options.filter((_, i) => words.every((w) => hays[i].includes(w)));
}

/** where `w` is in `plain`: at the start of a word if it is anywhere so, else its first place */
function placeOf(plain: string, w: string): number {
  for (let i = plain.indexOf(w); i >= 0; i = plain.indexOf(w, i + 1)) if (i === 0 || !/[a-z0-9]/.test(plain[i - 1])) return i;
  return plain.indexOf(w);
}

/** the label with the typed words marked where each is found (a word's start first) */
function marked(label: string, q: string): ReactNode {
  const words = foldText(q).split(' ').filter(Boolean);
  if (!words.length) return label;
  const chars = Array.from(label);
  const plain = chars.map(foldChar).join('');
  const spans: [number, number][] = [];
  for (const w of words) {
    const at = placeOf(plain, w);
    if (at >= 0) spans.push([at, at + w.length]);
  }
  if (!spans.length) return label;
  spans.sort((a, b) => a[0] - b[0]);
  const out: ReactNode[] = [];
  let k = 0;
  spans.forEach(([a, b], i) => {
    if (a < k) return;
    if (a > k) out.push(chars.slice(k, a).join(''));
    out.push(<mark key={i}>{chars.slice(a, b).join('')}</mark>);
    k = b;
  });
  out.push(chars.slice(k).join(''));
  return out;
}

/** the list's rows: group headings and options, each option's place among the options as drawn */
type Row = { head: string } | { option: ComboOption; at: number };
function rowsOf(options: ComboOption[]): Row[] {
  const order: string[] = [], by = new Map<string, ComboOption[]>();
  for (const o of options) {
    const g = o.group ?? '';
    if (!by.has(g)) { by.set(g, []); order.push(g); }
    by.get(g)!.push(o);
  }
  const rows: Row[] = [];
  let at = 0;
  for (const g of order) {
    if (g) rows.push({ head: g });
    for (const o of by.get(g)!) rows.push({ option: o, at: at++ });
  }
  return rows;
}

/** the list's least distance from the window's edges, its tallest, and its least width with pictures and the grid's
 *  (px) */
const MARGIN = 6, TALLEST = 360, GRID_TALLEST = 440, PICTURES_WIDTH = 300, GRID_WIDTH = 300;

/** the view kept under `key` (the list when none is, or the storage can't be read) */
function viewOf(key: string | undefined): ComboView {
  if (!key) return 'list';
  try { return localStorage.getItem(`cbx-view:${key}`) === 'grid' ? 'grid' : 'list'; } catch { return 'list'; }
}

const LIST_ICON = <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M1.5 2.5h1M4.5 2.5h6M1.5 6h1M4.5 6h6M1.5 9.5h1M4.5 9.5h6" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" /></svg>;
const GRID_ICON = <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M1.5 1.5h3.5v3.5h-3.5zM7 1.5h3.5v3.5h-3.5zM1.5 7h3.5v3.5h-3.5zM7 7h3.5v3.5h-3.5z" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" /></svg>;

export function Combobox({ value, options, onChange, label, ariaLabel, hint, placeholder = '', empty = 'Nothing matches', disabled, className, views }: ComboboxProps) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  /** what is typed; null while nothing is (the box shows the choice, the list every option) */
  const [q, setQ] = useState<string | null>(null);
  /** the active row, by its option's value: an options list made anew (its owner drawn again, the same options) keeps
   *  it where it is. By its place, every redraw of the owner while the list was open put it back on the choice, and the
   *  list scrolled there under the pointer, between a press on a row and its release (Kobina, 25 Nov: "the list moves
   *  somehow and it barely works") */
  const [activeValue, setActiveValue] = useState<string | null>(null);
  /** the active row last set by the pointer: kept where it is, not scrolled into view (a row half in view at an edge
   *  would scroll the list under the pointer, onto the next row) */
  const byPointer = useRef(false);
  const [place, setPlace] = useState<{ left: number; top: number; width: number; maxHeight: number; up: boolean } | null>(null);
  /** the list or the grid (with `views`; read when the list opens: another of the same key may have changed it) */
  const [view, setViewState] = useState<ComboView>(() => viewOf(views));
  const grid = !!views && view === 'grid';
  const setView = (v: ComboView) => {
    setViewState(v);
    if (views) try { localStorage.setItem(`cbx-view:${views}`, v); } catch { /* kept for this list alone */ }
  };

  const chosen = options.find((o) => o.value === value);
  const shown = useMemo(() => filterOptions(options, q ?? ''), [options, q]);
  // (grouped, the options in the order the rows draw them: the arrows go down the list as it is seen)
  const rows = useMemo(() => rowsOf(shown), [shown]);
  const order = useMemo(() => rows.flatMap((r) => ('option' in r ? [r.option] : [])), [rows]);
  const pictures = options.some((o) => o.picture !== undefined);
  const active = activeValue === null ? -1 : order.findIndex((o) => o.value === activeValue);
  const setActive = (at: number, pointer = false) => { byPointer.current = pointer; setActiveValue(at >= 0 ? order[at]?.value ?? null : null); };

  // the active row: the choice when the list opens or nothing is typed, else the first that can be picked. Only then:
  // not when the options are made anew (see activeValue)
  useEffect(() => {
    if (!open) return;
    const at = q === null ? order.findIndex((o) => o.value === value && !o.disabled) : -1;
    setActive(at >= 0 ? at : order.findIndex((o) => !o.disabled));
  }, [open, q]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (open) setViewState(viewOf(views)); }, [open, views]);

  // placed under the box, or above it where there is more room; never past the window. Worked out in the window's
  // pixels and set in the list's own (they differ under a CSS zoom on the page); again while anything scrolls. The
  // grid's width is set before its height is measured (its rows depend on it)
  const placeList = () => {
    const p = pop.current, el = list.current, b = box.current;
    if (!p || !el || !b) return;
    const z = (p as HTMLElement & { currentCSSZoom?: number }).currentCSSZoom || 1;
    const a = b.getBoundingClientRect();
    const width = Math.min(innerWidth - 2 * MARGIN, Math.max(a.width, grid ? GRID_WIDTH : pictures ? PICTURES_WIDTH : 200));
    p.style.width = `${width / z}px`;
    const bar = p.querySelector<HTMLElement>('.cbx-bar');
    const natural = ((bar?.offsetHeight ?? 0) + el.scrollHeight) * z + 2;
    const below = innerHeight - a.bottom - MARGIN, above = a.top - MARGIN;
    const up = natural > below && above > below;
    const room = Math.max(60, Math.min(up ? above : below, grid ? GRID_TALLEST : TALLEST));
    const height = Math.min(natural, room);
    const left = Math.max(MARGIN, Math.min(a.left, innerWidth - MARGIN - width));
    setPlace({ left: left / z, top: (up ? a.top - 2 - height : a.bottom + 2) / z, width: width / z, maxHeight: room / z, up });
  };
  useLayoutEffect(() => { if (open) placeList(); else setPlace(null); }, [open, rows.length, grid]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!open) return;
    let raf = 0;
    const follow = (e: Event) => {
      if (e.target instanceof Node && pop.current?.contains(e.target)) return;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(placeList);
    };
    addEventListener('scroll', follow, true);
    addEventListener('resize', follow);
    return () => { cancelAnimationFrame(raf); removeEventListener('scroll', follow, true); removeEventListener('resize', follow); };
  }, [open, grid]); // eslint-disable-line react-hooks/exhaustive-deps

  // the active row kept in view, inside the list alone (scrollIntoView would scroll the dock too): the keys' and the
  // opening's, not the pointer's
  useEffect(() => {
    const el = list.current;
    const row = open && active >= 0 && !byPointer.current ? el?.querySelector<HTMLElement>(`[data-at="${active}"]`) : null;
    if (!el || !row) return;
    // (a tile's first row in the grid: its group's heading kept in view over it)
    const head = grid && row.previousElementSibling?.classList.contains('cbx-head') && row.offsetTop - (row.previousElementSibling as HTMLElement).offsetTop < row.offsetHeight
      ? (row.previousElementSibling as HTMLElement).offsetHeight : 0;
    if (row.offsetTop - head < el.scrollTop) el.scrollTop = row.offsetTop - head - 4;
    else if (row.offsetTop + row.offsetHeight > el.scrollTop + el.clientHeight) el.scrollTop = row.offsetTop + row.offsetHeight - el.clientHeight + 4;
  }, [open, active, place, grid]);

  const close = () => { setOpen(false); setQ(null); };
  const pick = (o: ComboOption | undefined) => {
    if (!o || o.disabled) return;
    close();
    if (o.value !== value) onChange(o.value);
  };
  /** the next pickable option `dir` of the active (round from the end without `by`; by `by` pickable ones, held at the
   *  ends, with it) */
  const step = (dir: 1 | -1, by?: number) => {
    let i = active, last = active;
    for (let n = 0, moved = 0; n < order.length && moved < (by ?? 1); n++) {
      i = by ? i + dir : (i + dir + order.length) % order.length;
      if (i < 0 || i >= order.length) break;
      if (!order[i].disabled) { last = i; moved++; }
    }
    if (last >= 0) setActive(last);
  };
  /** the grid's: `rows` rows `dir` of the active, to the pickable tile nearest its column (held at the ends) */
  const stepRows = (dir: 1 | -1, rows = 1) => {
    const el = list.current;
    if (!el || active < 0) { step(dir); return; }
    const tiles = order.map((o, i) => (o.disabled ? null : el.querySelector<HTMLElement>(`[data-at="${i}"]`)));
    let at = active;
    for (let r = 0; r < rows; r++) {
      const cur = tiles[at] ?? el.querySelector<HTMLElement>(`[data-at="${at}"]`);
      if (!cur) break;
      const y = cur.offsetTop, x = cur.offsetLeft + cur.offsetWidth / 2;
      let rowY: number | null = null;
      for (const t of tiles) {
        if (!t) continue;
        const ty = t.offsetTop;
        if ((dir > 0 ? ty > y + 1 : ty < y - 1) && (rowY === null || (dir > 0 ? ty < rowY : ty > rowY))) rowY = ty;
      }
      if (rowY === null) break;
      let best = -1, near = Infinity;
      tiles.forEach((t, i) => {
        if (!t || Math.abs(t.offsetTop - rowY!) > 1) return;
        const d = Math.abs(t.offsetLeft + t.offsetWidth / 2 - x);
        if (d < near) { near = d; best = i; }
      });
      if (best < 0) break;
      at = best;
    }
    if (at !== active) setActive(at);
  };

  const picture = (o: ComboOption) => <span className="cbx-pic" aria-hidden="true">{o.picture}</span>;
  const listbox = open && createPortal(
    // (`ctx-root` carries the editor's colour tokens to what is put in the body: sculptor/styles.css)
    <div className="ctx-root">
      <div
        ref={pop}
        className={`cbx-pop${place ? '' : ' cbx-pop-unplaced'}${place?.up ? ' cbx-pop-up' : ''}`}
        style={place ? ({ left: place.left, top: place.top, width: place.width, maxHeight: place.maxHeight } as CSSProperties) : undefined}
        // (a press in the list keeps the focus in the box)
        onPointerDown={(e) => e.preventDefault()}
        onMouseDown={(e) => e.preventDefault()}
      >
        {views && (
          <div className="cbx-bar">
            <span className="cbx-count">{order.length === options.length ? `${order.length}` : `${order.length} of ${options.length}`}</span>
            <span className="cbx-views" role="group" aria-label="Show as">
              <button type="button" tabIndex={-1} className={view === 'list' ? 'on' : ''} aria-pressed={view === 'list'} title="A list, a row each" onClick={() => setView('list')}>{LIST_ICON}</button>
              <button type="button" tabIndex={-1} className={view === 'grid' ? 'on' : ''} aria-pressed={view === 'grid'} title="A grid of pictures, three a row" onClick={() => setView('grid')}>{GRID_ICON}</button>
            </span>
          </div>
        )}
        <ul
          ref={list}
          id={`${id}-list`}
          role="listbox"
          aria-label={label ?? ariaLabel}
          className={`cbx-list su-thin${grid ? ' cbx-grid' : ''}${pictures && !grid ? ' cbx-pictures' : ''}`}
        >
          {rows.map((r) => ('head' in r
            ? <li key={`h:${r.head}`} role="presentation" className="cbx-head">{r.head}</li>
            : (
              <li
                key={`o:${r.option.value}`}
                id={`${id}-${r.at}`}
                data-at={r.at}
                role="option"
                aria-selected={r.option.value === value}
                aria-disabled={r.option.disabled || undefined}
                title={grid ? [r.option.label, r.option.detail, r.option.hint].filter(Boolean).join(' · ') : r.option.hint}
                className={`${grid ? 'cbx-tile' : 'cbx-option'}${r.at === active ? ' cbx-active' : ''}${r.option.value === value ? ' cbx-chosen' : ''}`}
                onPointerMove={() => { if (!r.option.disabled && active !== r.at) setActive(r.at, true); }}
                onClick={() => pick(r.option)}
              >
                {grid ? (<>
                  {picture(r.option)}
                  <span className="cbx-label">{marked(r.option.label, q ?? '')}</span>
                  {r.option.detail && <span className="cbx-detail">{marked(r.option.detail, q ?? '')}</span>}
                </>) : (<>
                  <span className="cbx-mark" aria-hidden="true">{r.option.value === value ? '✓' : ''}</span>
                  {pictures && picture(r.option)}
                  <span className="cbx-label">{marked(r.option.label, q ?? '')}</span>
                  {r.option.detail && <span className="cbx-detail">{marked(r.option.detail, q ?? '')}</span>}
                </>)}
              </li>
            )))}
          {!order.length && <li role="presentation" className="cbx-empty">{empty}</li>}
        </ul>
      </div>
    </div>,
    document.body,
  );

  const control = (
    <div ref={box} className={`cbx${open ? ' cbx-open' : ''}${disabled ? ' cbx-disabled' : ''}${!label && className ? ` ${className}` : ''}`}>
      <input
        ref={input}
        id={`${id}-box`}
        type="text"
        role="combobox"
        aria-label={label ? undefined : ariaLabel}
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-activedescendant={open && active >= 0 ? `${id}-${active}` : undefined}
        autoComplete="off"
        spellCheck={false}
        disabled={disabled}
        placeholder={chosen ? undefined : placeholder}
        title={!open && chosen ? `${chosen.label}${chosen.detail ? ` · ${chosen.detail}` : ''}` : undefined}
        value={q ?? chosen?.label ?? ''}
        onFocus={(e) => e.currentTarget.select()}
        onClick={() => { if (!open) setOpen(true); }}
        onBlur={close}
        onChange={(e) => { setQ(e.target.value); setOpen(true); }}
        onKeyDown={(e) => {
          const k = e.key;
          if (k === 'ArrowDown' || k === 'ArrowUp') {
            e.preventDefault();
            if (!open) setOpen(true);
            else if (e.altKey && k === 'ArrowUp') pick(order[active]);
            else if (grid) stepRows(k === 'ArrowDown' ? 1 : -1);
            else step(k === 'ArrowDown' ? 1 : -1);
          } else if (k === 'ArrowLeft' || k === 'ArrowRight') {
            // (the grid's tiles; in the list they move the caret)
            if (open && grid) { e.preventDefault(); step(k === 'ArrowRight' ? 1 : -1); }
          } else if (k === 'PageDown' || k === 'PageUp') {
            if (open) { e.preventDefault(); if (grid) stepRows(k === 'PageDown' ? 1 : -1, 3); else step(k === 'PageDown' ? 1 : -1, 8); }
          } else if (k === 'Enter') {
            if (open) { e.preventDefault(); pick(order[active]); }
          } else if (k === 'Escape') {
            if (open || q !== null) { e.preventDefault(); close(); requestAnimationFrame(() => input.current?.select()); }
          } else if (k === 'Tab') {
            close();
          }
          // (typing never reaches the editor's own keys)
          e.stopPropagation();
        }}
      />
      <button
        type="button"
        className="cbx-toggle"
        tabIndex={-1}
        aria-label={open ? 'Close the list' : 'Open the list'}
        disabled={disabled}
        // (the press would take the focus from the box, and the box's blur close the list: kept off it)
        onMouseDown={(e) => e.preventDefault()}
        onPointerDown={(e) => {
          e.preventDefault();
          if (open) close();
          else { input.current?.focus(); setOpen(true); }
        }}
      >
        <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 3.5 5 6.5 8 3.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      {listbox}
    </div>
  );

  if (!label) return control;
  return (
    <div className={`field cbx-field${className ? ` ${className}` : ''}`} title={hint}>
      <label className="field-label" htmlFor={`${id}-box`}>{label}</label>
      {control}
    </div>
  );
}

export default Combobox;
