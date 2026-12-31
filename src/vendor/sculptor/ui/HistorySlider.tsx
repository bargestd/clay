/**
 * A slider whose drag costs exactly ONE undo step.
 *
 * `Slider` already carries the mechanism — `onEditStart` fires once per gesture,
 * off the boundary in `editBoundary.ts` — and this is nothing more than that
 * prop wired to `pushHistory`. It exists because the wiring was the part that
 * kept being got wrong: thirty sliders across the Roads and Bridges panels
 * pushed from `onChange` instead, which fires on every pointer move. A snapshot
 * in this editor copies the whole heightfield against a thirty-entry limit
 * (`HISTORY_LIMIT`), so half a second of dragging evicted the author's entire
 * undo stack and replaced it with thirty frames of one gesture — thirty array
 * copies to do it, and an undo that then walked back one frame at a time.
 *
 * Thirty call sites repeating the same two-prop pairing is how that drifts
 * back. One component, and a slider is undoable by construction.
 *
 * ## When NOT to use this
 *
 * When the gesture has to pay for something on release as well as open a step —
 * the landmass sliders re-run the landmask over the whole terrain grid, so they
 * want `onEditEnd` too and drive `Slider` directly (see `TerrainPanel.tsx` and
 * `landmassGesture.ts`). This is for the ordinary case: a slider that writes
 * entity data and nothing more.
 *
 * ## The write must not push
 *
 * `onChange` runs per pointer move and must leave history alone, or the entry
 * this opens is joined by one per frame anyway. For roads that means passing
 * `null` as the label to `patchRoadFurniture` / `patchSignalScheme`; for a panel
 * that calls `updateEntity` itself it means simply not calling `pushHistory`.
 * `panelSliderHistory.test.tsx` drives every slider these panels render and
 * fails on any that pushes more than once.
 */
import { useEditor } from '@sculptor/state/store';
import { Slider } from './controls';

export interface HistorySliderProps {
  readonly label: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly step?: number;
  /**
   * Runs on every pointer move of the drag.
   *
   * Must not touch history itself — see this file's header.
   */
  readonly onChange: (value: number) => void;
  /**
   * The undo label, when it should differ from the visible one.
   *
   * Defaults to `label`, which is right for almost every control. The exception
   * is two sliders that edit one thing between them — a car park's Width and
   * Depth are both "Car park size" — where the shared name says what an undo
   * would actually put back.
   */
  readonly history?: string | false;
}

export function HistorySlider({
  label,
  value,
  min,
  max,
  step,
  onChange,
  history,
}: HistorySliderProps) {
  const pushHistory = useEditor((state) => state.pushHistory);
  return (
    <Slider
      label={label}
      value={value}
      min={min}
      max={max}
      step={step}
      onChange={onChange}
      onEditStart={() => { if (history !== false) pushHistory(history ?? label); }}
    />
  );
}
