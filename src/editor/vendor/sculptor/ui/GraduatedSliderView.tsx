/**
 * A graduated range slider: a continuous track with labeled tick marks at
 * preset stops. Built for the Sky panel's 24-hour time-of-day control, where a
 * dropdown of named moments hid the whole space between them.
 *
 * A position THUMB rather than `RangeSlider`'s fill bar, on purpose: time of
 * day is a position on a cycle, not an amount, and a bar filling toward
 * midnight would read as "how much day". Everything else follows `RangeSlider`:
 * the pointer-capture drag math, the 4px press/drag threshold, and the
 * `onEditStart`/`onEditEnd` undo contract via `createEditBoundary` — one undo
 * step per gesture, opened lazily on the first change, never on the press.
 *
 * ## How snapping and `onMarkSelect` fit together
 *
 * While dragging, a value within `snapRadius` of a mark magnetizes to exactly
 * `mark.value` and goes out through the ordinary per-move `onChange`. When the
 * gesture ENDS on a mark — snapped there, or a tick/label clicked — the release
 * fires `onMarkSelect(mark, index)` *instead of* a final `onChange`, so a host
 * can apply the full preset behind the mark and not just its number. The moves
 * before the release still fired `onChange` (the host previewed the drag); the
 * release itself adds nothing when the last move already said it all.
 *
 * A selection is itself an edit — the host rebuilds an atmosphere from it — so
 * it opens the undo boundary even when the thumb was already on the mark and
 * no `onChange` fired. Still one `onEditStart` per gesture; see
 * `createGraduatedSliderGesture`.
 *
 * ## Keyboard
 *
 * Arrow Left/Down step down, Right/Up step up (the ARIA slider pattern wants
 * both axes); PageUp/PageDown are the coarse step, which for a graduated
 * control means the next MARK rather than an arbitrary multiple of `step`;
 * Home/End go to the ends. Plain arrows never apply a preset — the evening
 * stops sit ON the step grid and nudging through them must not fire three
 * presets in passing — while Shift+arrow, the Page keys and Home/End are
 * deliberate arrivals, so they do.
 *
 * No modal, no long-press, no vertical variant. The stops make coarse jumps a
 * click on a label, which is what the long-press magnifier existed to provide.
 *
 * This file is the event shell and the layout; every decision behind a handler
 * is `graduatedSlider.ts`, so it can be tested in Node without a DOM.
 */
import { useMemo, useRef } from 'react';
import {
  DEFAULT_SNAP_RADIUS_FRACTION,
  DEFAULT_STEP,
  clamp,
  createGestureState,
  createGraduatedSliderGesture,
  declutterLabels,
  labelAnchor,
  type GraduatedSliderGestureState,
  type GraduatedSliderMark,
  type GraduatedSliderTrack,
  type LabelAnchor,
} from './graduatedSlider';

export type { GraduatedSliderMark };

export interface GraduatedSliderProps {
  value: number;
  min: number;
  max: number;
  /** Keyboard/drag quantum between marks. Default {@link DEFAULT_STEP}. */
  step?: number;
  marks: readonly GraduatedSliderMark[];
  /** Continuous value changes (drag, keyboard). Never fired twice with one value. */
  onChange: (v: number) => void;
  /**
   * Fired INSTEAD of a final `onChange` when a gesture ends exactly on a mark
   * (snapped or tick/label-clicked), so the host can apply a full preset.
   */
  onMarkSelect?: (mark: GraduatedSliderMark, index: number) => void;
  /** Magnet reach in value units. Default `(max - min) * 0.018`. */
  snapRadius?: number;
  /**
   * Floor under the label declutter's spacing, as a fraction of the span —
   * see `declutterLabels`. Text width still rules for real labels; this lets
   * a host with a wide panel loosen, or a cramped one tighten, the floor.
   * Default {@link DEFAULT_LABEL_SPACING_FRACTION}.
   */
  labelSpacingFraction?: number;
  /** Readout + `aria-valuetext` — the host passes a clock formatter. */
  format?: (v: number) => string;
  /** Control caption. */
  label?: string;
  /** CSS background for the track — the host passes a day/night gradient. */
  trackBackground?: string;
  /** Edit boundary, same contract as `RangeSliderProps.onEditStart`. */
  onEditStart?: () => void;
  /** See `RangeSliderProps.onEditEnd`. */
  onEditEnd?: () => void;
  size?: 'sm' | 'md';
}

const defaultFormat = (step: number) => (v: number) =>
  step < 1 ? v.toFixed(3) : String(Math.round(v));

const LABEL_TRANSFORM: Record<LabelAnchor, string> = {
  start: 'translateX(0)',
  center: 'translateX(-50%)',
  end: 'translateX(-100%)',
};

export default function GraduatedSlider({
  value,
  min,
  max,
  step = DEFAULT_STEP,
  marks,
  onChange,
  onMarkSelect,
  snapRadius,
  labelSpacingFraction,
  format,
  label,
  trackBackground,
  onEditStart,
  onEditEnd,
  size = 'md',
}: Readonly<GraduatedSliderProps>) {
  const fmt = format ?? defaultFormat(step);
  const radius = snapRadius ?? (max - min) * DEFAULT_SNAP_RADIUS_FRACTION;

  const trackRef = useRef<HTMLDivElement>(null);

  // Lazily, and read only from inside a handler: reading `.current` during
  // render trips the hooks lint, and `useRef(createGestureState(value))` would
  // build a throwaway state object (and a throwaway boundary) every render.
  const stateRef = useRef<GraduatedSliderGestureState | null>(null);
  const getState = () => (stateRef.current ??= createGestureState(value));

  /**
   * The DOM half of the machine, reduced to four calls — and reached the same
   * lazy way the state is, so the element ref is only ever touched from inside
   * a handler. `setPointerCapture` is guarded because a synthetic event carries
   * a pointer id no element owns.
   */
  const seamRef = useRef<GraduatedSliderTrack | null>(null);
  const getTrack = () =>
    (seamRef.current ??= {
      rect: () => {
        const el = trackRef.current;
        if (!el) return null;
        const { left, width } = el.getBoundingClientRect();
        return { left, width };
      },
      focus: () => trackRef.current?.focus(),
      capture: (id) => {
        try { trackRef.current?.setPointerCapture(id); } catch { /* synthetic / unsupported */ }
      },
      release: (id) => {
        try { trackRef.current?.releasePointerCapture?.(id); } catch { /* ignore */ }
      },
    });

  // Rebuilt each render so every handler closes over the CURRENT props; the
  // only thing that has to survive a render is the gesture state, which is the
  // ref above. What each handler decides lives in `graduatedSlider.ts`, where
  // Node can test it — see `createGraduatedSliderGesture`.
  const { trackHandlers, selectMark } = createGraduatedSliderGesture(
    {
      value,
      min,
      max,
      step,
      marks,
      snapRadius: radius,
      track: getTrack,
      onChange,
      onMarkSelect,
      onEditStart,
      onEditEnd,
    },
    getState,
  );

  const pct = (v: number) => clamp(((v - min) / (max - min || 1)) * 100, 0, 100);
  const thumbPct = pct(value);
  const placements = useMemo(
    () => declutterLabels(marks, min, max, labelSpacingFraction),
    [marks, min, max, labelSpacingFraction],
  );
  // Two stacked rows, from the declutter verdict. Hidden labels vanish here;
  // their ticks — and their hints — stay on the track.
  const rows = useMemo(() => {
    const out: Array<Array<{ mark: GraduatedSliderMark; index: number }>> = [[], []];
    placements.forEach((p, index) => {
      if (!p.hidden) out[p.row].push({ mark: marks[index], index });
    });
    return out;
  }, [placements, marks]);

  // `left: p%` + `translateX(-p%)` (of the element's own width) keeps the end
  // ticks and the thumb flush INSIDE the edges instead of straddling them —
  // the same trick the game's GraphicsQualitySlider uses for its stop dots.
  const at = (p: number) => ({ left: `${p}%`, transform: `translateX(-${p}%)` });
  // Labels hang differently: CENTERED under their tick (a label is a caption
  // for a point, and off-center text disowns its tick), except near the ends,
  // where a centered label would overflow the panel — there it anchors inward.
  const labelAt = (p: number) => ({
    left: `${p}%`,
    transform: LABEL_TRANSFORM[labelAnchor(p / 100)],
  });

  return (
    <div className={`gs gs-${size}`}>
      <span className="gs-caption">
        <span>{label}</span>
        <b>{fmt(value)}</b>
      </span>
      <div
        ref={trackRef}
        className="gs-track"
        style={trackBackground ? { background: trackBackground } : undefined}
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={fmt(value)}
        // Spread, never picked one by one: a handler the machine defines and
        // the element forgets to bind is exactly how `pointercancel` came to
        // leave a drag live. Adding one to `GraduatedSliderTrackHandlers` binds
        // it here by construction.
        {...trackHandlers}
      >
        {marks.map((mark, index) => (
          <span
            key={`${mark.value}:${mark.label}`}
            className={`gs-tick${mark.value === value ? ' gs-tick-active' : ''}`}
            style={at(pct(mark.value))}
            title={mark.hint}
            onPointerDown={(e) => {
              // The track handler would only NEAR-snap this press; a tick is a
              // promise of exactness.
              e.stopPropagation();
              e.preventDefault();
              selectMark(index);
            }}
          />
        ))}
        <span className="gs-thumb" style={at(thumbPct)} aria-hidden />
      </div>
      {(rows[0].length > 0 || rows[1].length > 0) && (
        <div className="gs-labels">
          {rows.map(
            (row, rowIndex) =>
              row.length > 0 && (
                <div key={rowIndex} className="gs-label-row">
                  {row.map(({ mark, index }) => (
                    <button
                      key={`${mark.value}:${mark.label}`}
                      type="button"
                      className={`gs-mark-label${mark.value === value ? ' gs-mark-label-active' : ''}`}
                      style={labelAt(pct(mark.value))}
                      title={mark.hint}
                      onClick={() => selectMark(index)}
                    >
                      {mark.label}
                    </button>
                  ))}
                </div>
              ),
          )}
        </div>
      )}
    </div>
  );
}
