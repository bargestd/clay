// A number field for the editor's panes and options bars: Kobina's ScrubbySlider (src/editor/vendor/scrubby-slider,
// copied as it is; Kobina, 9 Nov 2026: "customise it for our use in the dock tabs and options bars"). Drag the field to
// set it, drag its label to nudge it (Shift ten times, Alt a tenth), click it to type (a sum works: 12*2), arrows step.
// What it is customised with here: the editor's colours (scrub.css), a look for a pane's rows and one for the options
// bar, the field's description as its tooltip, and one undo step a gesture (as HistorySlider's: the first change of a
// gesture opens the step, the write itself pushes nothing; the slider's commit ends the gesture).
//
// Which sliders are drawn with it (Kobina, 9 Nov 2026: "Not all about 40% of them when the range not large"): those
// whose range holds at most SCRUB_MAX_STEPS steps (`fitsScrub`), so a drag across a pane's field moves at least about
// 2.4 px a step and lands where it is aimed. Of the editor's sliders that was 73 of 186 with a fixed range (39%).
// The rule is applied where a pane draws a slider item (ui/panel/Panel.tsx, with the item's unit) and where Clay draws
// a slider (vendor/sculptor/ui/controls.tsx `Slider`, which the rest go through, and ToolOptions.tsx `MiniSlider`, the
// options bars'), with no exceptions (Kobina, 9 Nov 2026: the grass pane's large ranges too).
import { createContext, useRef } from 'react';
import { useEditor } from '@sculptor/state/store';
import { ScrubbySlider } from '../vendor/scrubby-slider/scrubby-slider';
import './scrub.css';

/** the most steps a range may hold to be drawn as a scrub field */
export const SCRUB_MAX_STEPS = 60;
/** a range small enough for a scrub field */
export const fitsScrub = (min: number, max: number, step: number): boolean =>
  Number.isFinite(min) && Number.isFinite(max) && step > 0 && (max - min) / step <= SCRUB_MAX_STEPS + 1e-6;

/** where every number is a scrub field, however large its range: the new frame's Properties (Kobina, 26 Dec 2026: one line
 *  a row, the number inside its field, no slider under it) */
export const AllFields = createContext(false);

export interface ScrubFieldProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  /** each change of a gesture (it must not push history itself) */
  onChange(v: number): void;
  /** the undo step a gesture opens (default: the label); false: none (the caller's `onStart` or `onChange` keeps undo) */
  history?: string | false;
  /** a gesture's first change is about to be made, and it has ended (Clay's Slider's onEditStart / onEditEnd) */
  onStart?(): void;
  onEnd?(): void;
  /** what it does: the field's tooltip */
  hint?: string;
  /** a unit after the number (" m", "%") */
  suffix?: string;
  /** decimals shown (default: the step's) */
  precision?: number;
  /** 'dock' (default): a row of a Properties pane or dock tab; 'bar': in a tool's options bar; 'node': on a graph's
   *  node, its label the node's own beside it (the field's tooltip here) */
  variant?: 'dock' | 'bar' | 'node';
  disabled?: boolean;
}

export function ScrubField({ label, value, min, max, step = 0.01, onChange, history, onStart, onEnd, hint, suffix, precision, variant = 'dock', disabled }: ScrubFieldProps) {
  const pushHistory = useEditor((s) => s.pushHistory);
  const open = useRef(false);
  return (
    <div className={`acc-scrub acc-scrub--${variant}`} title={hint}>
      <ScrubbySlider
        label={label}
        labelPosition={variant === 'bar' ? 'inset' : variant === 'node' ? 'tooltip' : 'inline'}
        value={value}
        min={min}
        max={max}
        step={step}
        suffix={suffix}
        precision={precision}
        disabled={disabled}
        onChange={(v) => {
          if (!open.current) {
            open.current = true;
            onStart?.();
            if (history !== false) pushHistory(history ?? label);
          }
          onChange(v);
        }}
        onCommit={() => {
          if (open.current) onEnd?.();
          open.current = false;
        }}
      />
    </div>
  );
}
