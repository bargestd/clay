// paramField: a parameter's row in a pane (ui-spec.md §2, NEW at Clay's path so it moves over at integration): Clay's
// ScrubField (drag, type a sum, arrows step with Shift ×10 and Alt ×0.1), a reset to the default, and a pin.
// - A drag is live: every change goes to `onLive` and nothing is written; the release commits once (`onCommit`), so a
//   gesture is one undo step. A typed value, an arrow step and a reset commit straight away.
// - `onPrime` runs when the pointer comes over the row or it takes focus: the caller gets the live preview ready
//   before the drag starts (the accra-human worker's live set), so the first frame of the drag already moves.
// - The pin (🔒) keeps the parameter out of randomise and blends (HumanDNA `pins`); a measurement's pin is its lock.
// - `inset` puts the label inside the field, which then takes the row's width (Kobina, 20 Nov 2026, Age). Clay's
//   ScrubField keeps the inset label for its options bar's look, so an inset row draws Clay's ScrubbySlider itself, in
//   ScrubField's dock wrapper and colours.
// - `presets`: a chevron button the field's height after it, its list of named values; a pick commits (Age's presets).
// - `bare`: no label, the field the row's width (Kobina, 20 Nov 2026: Head › Transform's sliders under their features).
// Used as an items.ts `custom` builder: paramField(key, props).
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Lock, LockOpen } from 'lucide-react';
import { Icon } from '@sculptor/ui/icons';
import { useDismissOnOutside } from '@sculptor/ui/useDismissOnOutside';
import { ResetIcon } from '../ResetIcon';
import { ScrubField } from '../ScrubField';
import { ScrubbySlider } from '../../../vendor/scrubby-slider/scrubby-slider';
import { custom, type Item } from './items';
import './paramField.css';

/** a named value a field's chevron offers */
export interface ParamPreset { label: string; value: number; hint?: string }

export interface ParamFieldProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  /** the value reset goes back to */
  def: number;
  /** instead of committing `def` (a measurement's reset lets its pin go) */
  onReset?(): void;
  /** the reset's tooltip */
  resetTitle?: string;
  /** whether reset is offered (default: away from `def`) */
  canReset?: boolean;
  /** each change of a drag: show it, write nothing */
  onLive?(v: number): void;
  /** the value to keep: one undo step */
  onCommit(v: number): void;
  /** the pointer is over the row or it has focus: get the drag ready */
  onPrime?(): void;
  /** with a pin: whether it is pinned, and the toggle */
  pinned?: boolean;
  onPin?(on: boolean): void;
  hint?: string;
  suffix?: string;
  precision?: number;
  disabled?: boolean;
  /** shown after the field (a measured value, a warning) */
  after?: ReactNode;
  /** the label inside the field, the field the row's width */
  inset?: boolean;
  /** no label shown (a slider under its feature's name): the field the row's width, its value centred; `label` still
   *  names it for assistive tech */
  bare?: boolean;
  /** buttons either side of the field (an inset field): each steps toward its end, labelled (e.g. Sex's F and M) */
  stepper?: { labels: [ReactNode, ReactNode]; titles: [string, string] };
  /** named values, offered by a chevron after the field */
  presets?: ParamPreset[];
  /** the presets' list title (default: "<label> presets") */
  presetsTitle?: string;
}

/** the chevron and its list: arrows move the mark, Enter or a click takes it, Esc or a click outside closes */
function PresetMenu({ p }: { p: ParamFieldProps }) {
  const [open, setOpen] = useState(false);
  const [mark, setMark] = useState(-1);
  const ref = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const items = p.presets ?? [];
  const tol = (p.step ?? 0.01) * 0.5;
  const current = items.findIndex((x) => Math.abs(x.value - p.value) < tol);
  useDismissOnOutside(open, ref, () => setOpen(false));
  useEffect(() => { if (open) { setMark(current); list.current?.focus({ preventScroll: true }); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const take = (i: number) => { setOpen(false); if (Math.abs(items[i].value - p.value) >= tol) p.onCommit(items[i].value); };
  const key = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown') setMark((m) => Math.min(items.length - 1, m + 1));
    else if (e.key === 'ArrowUp') setMark((m) => Math.max(0, m - 1));
    else if (e.key === 'Home') setMark(0);
    else if (e.key === 'End') setMark(items.length - 1);
    else if (e.key === 'Enter' && mark >= 0) take(mark);
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  const title = p.presetsTitle ?? `${p.label} presets`;
  return (
    <div ref={ref} className="chm-drop-wrap">
      <button type="button" className={`chm-drop${open ? ' on' : ''}`} title={title} aria-label={title} aria-haspopup="menu" aria-expanded={open}
        disabled={p.disabled} onClick={() => setOpen((o) => !o)}>
        <Icon name="chevronDown" size={13} />
      </button>
      {open && (
        <div ref={list} className="chm-menu" role="menu" aria-label={title} tabIndex={-1} onKeyDown={key}>
          <div className="chm-menu-title">{title}</div>
          <div className="chm-menu-list">
            {items.map((x, i) => (
              <button key={x.label} type="button" role="menuitemradio" aria-checked={i === current} title={x.hint}
                className={`chm-menu-row${i === mark ? ' mark' : ''}${i === current ? ' on' : ''}`}
                onMouseEnter={() => setMark(i)} onClick={() => take(i)}>
                <span className="chm-menu-label">{x.label}</span>
                <span className="chm-menu-value">{(+x.value.toFixed(p.precision ?? 2)).toString()}{p.suffix ?? ''}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function ParamField(p: ParamFieldProps) {
  const last = useRef<number | null>(null);
  const atDefault = p.canReset !== undefined ? !p.canReset : Math.abs(p.value - p.def) < (p.step ?? 0.01) * 0.5;
  return (
    <div className={`chm-param${p.pinned ? ' chm-pinned' : ''}`} onPointerEnter={p.onPrime} onFocusCapture={p.onPrime}>
      {p.inset || p.stepper || p.bare ? (
        <div className={`acc-scrub acc-scrub--dock chm-scrub-inset${p.bare ? ' chm-scrub-bare' : ''}`} title={p.hint}>
          <ScrubbySlider
            label={p.label}
            labelPosition={p.bare ? 'tooltip' : 'inset'}
            stepper={!!p.stepper}
            stepperPosition="sides"
            stepperLabels={p.stepper?.labels}
            stepperTitles={p.stepper?.titles}
            value={p.value}
            min={p.min}
            max={p.max}
            step={p.step ?? 0.01}
            suffix={p.suffix}
            precision={p.precision}
            disabled={p.disabled}
            onChange={(v) => { last.current = v; p.onLive?.(v); }}
            onCommit={() => { if (last.current !== null) p.onCommit(last.current); last.current = null; }}
          />
        </div>
      ) : <ScrubField
        label={p.label}
        value={p.value}
        min={p.min}
        max={p.max}
        step={p.step}
        history={false}
        hint={p.hint}
        suffix={p.suffix}
        precision={p.precision}
        disabled={p.disabled}
        onStart={() => { last.current = null; }}
        onChange={(v) => { last.current = v; p.onLive?.(v); }}
        onEnd={() => { if (last.current !== null) p.onCommit(last.current); last.current = null; }}
      />}
      {p.presets && p.presets.length > 0 && <PresetMenu p={p} />}
      <button type="button" className="chm-icon" title={p.resetTitle ?? `Reset to ${p.def}`} disabled={p.disabled || atDefault} onClick={() => (p.onReset ? p.onReset() : p.onCommit(p.def))}>
        <ResetIcon size={13} />
      </button>
      {p.onPin && (
        <button type="button" className={`chm-icon${p.pinned ? ' on' : ''}`} aria-pressed={!!p.pinned} title={p.pinned ? 'Pinned: kept by randomise and blends (click to unpin)' : 'Pin: keep it through randomise and blends'} onClick={() => p.onPin!(!p.pinned)}>
          {p.pinned ? <Lock size={13} /> : <LockOpen size={13} />}
        </button>
      )}
      {p.after}
    </div>
  );
}

/** a pane item (items.ts `custom`) */
export const paramField = (key: string, props: ParamFieldProps): Item => custom(key, () => <ParamField {...props} />);
