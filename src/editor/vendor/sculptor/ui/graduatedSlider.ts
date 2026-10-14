/**
 * Pure logic for `GraduatedSlider.tsx` — snapping, label declutter, keyboard
 * stepping, and the gesture state machine itself. Engine-free and DOM-free for
 * the same reason `editBoundary.ts` and `sliderCurve.ts` are: the tests run in
 * Node (see `vitest.config.ts`), so everything a gesture *decides* has to be
 * computable without a pointer. The component owns events and rendering; every
 * number it emits, and every undo step it opens, is sequenced here.
 *
 * The sequencing moved down here after three defects that a markup test cannot
 * see: a preset applied with no undo entry, an interrupted drag left live, and
 * half the WAI-ARIA slider keyboard missing. All three are decisions, not
 * pixels — see `createGraduatedSliderGesture`.
 */
import { createEditBoundary, type EditBoundary } from './editBoundary';

export interface GraduatedSliderMark {
  /** Position in `[min, max]`. */
  value: number;
  /** e.g. 'Sunrise'. */
  label: string;
  /** Tooltip, carried as `title` on the tick and its label. */
  hint?: string;
  /**
   * Label contention rank for `declutterLabels`: when labels crowd, higher
   * priority claims a row first and so survives longest; ties resolve by
   * position order. Default 0, so an unranked mark set falls back to pure
   * left-to-right placement.
   */
  priority?: number;
}

/**
 * The keyboard/drag quantum, in value units. Sized for the 0..1 `timeOfDay`
 * span this slider was built for: 0.002 of a day is ~3 minutes of clock, about
 * the finest distinction a sky preview can show.
 */
export const DEFAULT_STEP = 0.002;

/**
 * Magnet reach as a fraction of the span. 1.8% of a ~200px dock-panel track is
 * ~4px — enough that a drag aimed at a tick lands on it, small enough that the
 * clustered evening stops (0.732 / 0.75 / 0.776) keep dead zones between them.
 */
export const DEFAULT_SNAP_RADIUS_FRACTION = 0.018;

/**
 * Minimum label spacing as a fraction of the span — the FLOOR under the
 * text-width requirement in `declutterLabels`, which is what actually governs
 * real labels. It only decides on its own for very short labels (two 1–2 char
 * labels whose text demands less than it).
 */
export const DEFAULT_LABEL_SPACING_FRACTION = 0.09;

/**
 * How much of the span one label character occupies, for `declutterLabels`'
 * text-width requirement. Measured, not guessed: in the Sky panel's dock the
 * 11-char 'Golden Hour' renders ~a third of a ~200px track wide, and
 * 11 × 0.03 = 0.33. A spacing rule that ignored text width kept four long
 * labels overprinted mid-track because their TICKS were far enough apart.
 */
export const DEFAULT_LABEL_CHAR_WIDTH_FRACTION = 0.03;

/**
 * Labels whose tick sits within this fraction of either end are edge-anchored
 * (text grows inward) instead of centered, so they cannot overflow the panel.
 */
export const EDGE_ANCHOR_FRACTION = 0.08;

export type LabelAnchor = 'start' | 'center' | 'end';

/**
 * How a label at `fraction` of the span hangs on its tick: centered in the
 * open field, anchored inward near an end. Boundaries are inclusive — a mark
 * exactly at 8% is already too close to center safely.
 */
export const labelAnchor = (
  fraction: number,
  edge: number = EDGE_ANCHOR_FRACTION,
): LabelAnchor => (fraction <= edge ? 'start' : fraction >= 1 - edge ? 'end' : 'center');

export const clamp = (v: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, v));

/**
 * Snap to the step grid anchored at `min`, then clamp — in that order, the same
 * order `RangeSlider`'s own snap uses: rounding after clamping could push the
 * value back outside the range when `step` does not divide `max - min` evenly.
 */
export const quantize = (v: number, min: number, max: number, step: number): number => {
  const c = clamp(v, min, max);
  if (!(step > 0)) return c;
  return clamp(min + Math.round((c - min) / step) * step, min, max);
};

export interface SnapResult {
  value: number;
  /** Which mark the value magnetized to, or null when it stayed free. */
  markIndex: number | null;
}

/**
 * Magnetize a raw value to the nearest mark within `snapRadius`.
 *
 * *Nearest*, not first-in-radius: with the evening stops 0.018 apart a radius
 * can cover two marks at once, and first-found would send a drag aimed at
 * Sunset to whichever mark the author happened to list earlier. An exact tie
 * keeps the earlier index, which is the only deterministic answer left.
 */
export const snapToMark = (
  raw: number,
  marks: readonly GraduatedSliderMark[],
  snapRadius: number,
): SnapResult => {
  let best = -1;
  let bestDist = Infinity;
  for (let i = 0; i < marks.length; i += 1) {
    const dist = Math.abs(raw - marks[i].value);
    if (dist < bestDist) {
      bestDist = dist;
      best = i;
    }
  }
  if (best >= 0 && bestDist <= snapRadius) {
    return { value: marks[best].value, markIndex: best };
  }
  return { value: raw, markIndex: null };
};

export interface LabelPlacement {
  row: 0 | 1;
  /** The tick is still drawn and keeps its hint; only the text is suppressed. */
  hidden: boolean;
}

/**
 * Decide, deterministically, which labels fit where — by priority, honest
 * about TEXT width, without ever measuring a DOM node.
 *
 * Marks can sit arbitrarily close — the real time-of-day data has stops at
 * 0.732, 0.75 and 0.776 of a unit span — and a spacing rule that only looked
 * at tick distance kept 'Blue Hour', 'Morning', 'Midday' and 'Golden Hour'
 * overprinted mid-track, because a ~55px label is up to a third of a dock
 * panel's track. Two rules replace it:
 *
 * 1. **Placement order is priority, descending** (ties by position, then
 *    listing order — stable and fully deterministic). A high-priority label
 *    claims its row first, so when a cluster cannot all fit, the host decides
 *    who survives instead of leftmost-wins. All-default priorities degrade to
 *    the old left-to-right greedy.
 * 2. **Required spacing between two kept labels is what their text needs**:
 *    `max(minSpacingFraction, (lenA + lenB)/2 × charWidthFraction)` — the sum
 *    of the two centered labels' half-widths, in span fractions. Each label is
 *    checked against EVERY label already on a row, not just the previous one,
 *    because priority order can place a later label between two earlier ones.
 *
 * A label goes on row 0 if it fits there, else row 1, else it is hidden.
 * Greedy is enough because labels only ever move DOWN a row — there is no
 * arrangement a lookahead could rescue once two rows are exhausted.
 *
 * Results are indexed like `marks`, so the component can zip them.
 */
export const declutterLabels = (
  marks: readonly GraduatedSliderMark[],
  min: number,
  max: number,
  minSpacingFraction: number = DEFAULT_LABEL_SPACING_FRACTION,
  charWidthFraction: number = DEFAULT_LABEL_CHAR_WIDTH_FRACTION,
): LabelPlacement[] => {
  const span = max - min;
  // A degenerate span stacks every mark on one point; the fallback of 0 lets
  // the pass below place the first, demote the second and hide the rest
  // rather than divide by zero.
  const frac = (v: number): number => (span > 0 ? (v - min) / span : 0);

  const order = marks
    .map((_, i) => i)
    .sort(
      (a, b) =>
        (marks[b].priority ?? 0) - (marks[a].priority ?? 0) ||
        marks[a].value - marks[b].value ||
        a - b,
    );

  /** Center distance two kept labels need, in span fractions — inclusive. */
  const required = (a: number, b: number): number =>
    Math.max(
      minSpacingFraction,
      ((marks[a].label.length + marks[b].label.length) / 2) * charWidthFraction,
    );

  const out: LabelPlacement[] = marks.map(() => ({ row: 1, hidden: true }));
  const placed: readonly [number[], number[]] = [[], []];
  for (const i of order) {
    const f = frac(marks[i].value);
    const fits = (row: number[]): boolean =>
      row.every((j) => Math.abs(f - frac(marks[j].value)) >= required(i, j));
    const row = fits(placed[0]) ? 0 : fits(placed[1]) ? 1 : null;
    if (row !== null) {
      out[i] = { row, hidden: false };
      placed[row].push(i);
    }
  }
  return out;
};

/**
 * One arrow-key press: move by `step`, re-anchored to the grid.
 *
 * Quantizing the *result* rather than adding raw keeps the grid canonical — a
 * value that started off-grid (a mark rarely divides by the step) is folded
 * onto it by the first press instead of dragging its offset along forever, and
 * float dust from repeated addition cannot accumulate. The rounded result is
 * always at least half a step away in the pressed direction, so a press never
 * silently stands still except against an end stop.
 */
export const stepValue = (
  value: number,
  dir: -1 | 1,
  step: number,
  min: number,
  max: number,
): number => quantize(value + dir * step, min, max, step);

export interface JumpResult {
  value: number;
  /** The mark landed on, or null when the jump saturated at a bare end. */
  index: number | null;
}

/**
 * One Shift+arrow press: the adjacent mark in that direction.
 *
 * Strictly adjacent — from a value *between* marks this reaches the nearest one
 * in `dir`, and from exactly a mark it reaches the next, which is what makes
 * repeated presses walk the graduations. Past the last mark the jump saturates
 * at the range end with no mark index, so the host applies no preset for it.
 * Marks outside `[min, max]` are ignored rather than clamped: a clamped mark
 * would report an index whose value the slider cannot actually hold.
 */
export const jumpToMark = (
  value: number,
  dir: -1 | 1,
  marks: readonly GraduatedSliderMark[],
  min: number,
  max: number,
): JumpResult => {
  let best = -1;
  let bestVal = dir > 0 ? Infinity : -Infinity;
  for (let i = 0; i < marks.length; i += 1) {
    const v = marks[i].value;
    if (v < min || v > max) continue;
    const beyond = dir > 0 ? v > value : v < value;
    const closer = dir > 0 ? v < bestVal : v > bestVal;
    if (beyond && closer) {
      best = i;
      bestVal = v;
    }
  }
  if (best >= 0) return { value: marks[best].value, index: best };
  return { value: dir > 0 ? max : min, index: null };
};

/* ------------------------------------------------- the gesture machine ---- */

/**
 * Pointer travel, in pixels, that turns a press into a drag. Same threshold
 * `RangeSlider` uses: below it the gesture is a click, which lands exactly on
 * what was pressed rather than wherever the finger drifted.
 */
export const DRAG_THRESHOLD_PX = 4;

/** The slice of a pointer event a gesture actually reads. */
export interface GraduatedSliderPointerEvent {
  readonly clientX: number;
  readonly clientY: number;
  readonly pointerId: number;
  preventDefault(): void;
}

/** The slice of a keyboard event a gesture actually reads. */
export interface GraduatedSliderKeyEvent {
  readonly key: string;
  readonly shiftKey: boolean;
  preventDefault(): void;
}

/**
 * The DOM the gesture cannot do without, reduced to four calls. Keeping the
 * element itself out is what lets the whole machine run in Node: a test hands
 * it a fixed rect and records the focus/capture calls.
 *
 * Reached through a getter (`GraduatedSliderGestureConfig.track`) rather than
 * handed over as a value, for the same reason the state is: a React host holds
 * its element in a ref, and a ref may only be read from inside a handler.
 */
export interface GraduatedSliderTrack {
  /** Track geometry in client pixels, or null when the element is gone. */
  rect(): { readonly left: number; readonly width: number } | null;
  focus?(): void;
  capture?(pointerId: number): void;
  release?(pointerId: number): void;
}

/** Everything a gesture reads from the host, live for the current render. */
export interface GraduatedSliderGestureConfig {
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly marks: readonly GraduatedSliderMark[];
  readonly snapRadius: number;
  /** The live track seam. Called per event, never during a host's render. */
  readonly track: () => GraduatedSliderTrack;
  readonly onChange: (v: number) => void;
  readonly onMarkSelect?: (mark: GraduatedSliderMark, index: number) => void;
  readonly onEditStart?: () => void;
  readonly onEditEnd?: () => void;
}

/**
 * What one gesture remembers between events — held by the component in a ref,
 * so it survives the re-render each `onChange` provokes.
 */
export interface GraduatedSliderGestureState {
  dragging: boolean;
  moved: boolean;
  startX: number;
  startY: number;
  /**
   * The last value this gesture emitted — the dedupe `RangeSlider` does against
   * its `value` prop, held here instead so it also works when the host batches
   * the write-back: a drag lingering on a magnetized mark produces the same
   * number every move, and none of them may reach `onChange` twice. Re-seeded
   * from the prop at the start of each gesture.
   */
  lastSent: number;
  /** Which mark the latest move landed on, read back by the release. */
  lastMark: number | null;
  readonly boundary: EditBoundary;
}

export const createGestureState = (value: number): GraduatedSliderGestureState => ({
  dragging: false,
  moved: false,
  startX: 0,
  startY: 0,
  lastSent: value,
  lastMark: null,
  boundary: createEditBoundary(),
});

/** The handlers the track binds. Spread the object; never pick from it. */
export interface GraduatedSliderTrackHandlers {
  onPointerDown: (e: GraduatedSliderPointerEvent) => void;
  onPointerMove: (e: GraduatedSliderPointerEvent) => void;
  onPointerUp: (e: GraduatedSliderPointerEvent) => void;
  /** Touch/pen interrupted — end the gesture, select nothing. */
  onPointerCancel: () => void;
  /** Capture yanked away (or handed back after a normal release). */
  onLostPointerCapture: () => void;
  onKeyDown: (e: GraduatedSliderKeyEvent) => void;
}

export interface GraduatedSliderGesture {
  readonly trackHandlers: GraduatedSliderTrackHandlers;
  /** A tick or its label was clicked: that mark, exactly. */
  readonly selectMark: (index: number) => void;
}

/**
 * The whole gesture machine: pointer, keyboard, and the undo boundary.
 *
 * ## One undo step per gesture — including a selection that changes nothing
 *
 * `onMarkSelect` is not a value change, it is "apply the preset behind this
 * stop", and in the sculptor that runs a destructive atmosphere rebuild. It
 * fires even when the thumb already sits on the mark, because clicking a named
 * stop is an explicit request and not merely a move. So the boundary opens for
 * the SELECTION itself and not only for a change: otherwise a click on the
 * current mark stomped the author's hand-tuned sky with no `onEditStart`, no
 * history entry, and nothing for Ctrl-Z to go back to.
 *
 * The boundary dedupes, so a drag that changed the value on the way and then
 * released on a mark still opens exactly one step. A selection with no
 * `onMarkSelect` host opens none — nothing destructive can happen.
 *
 * ## Every ending ends the gesture
 *
 * `pointerup` is not the only way a drag stops. A `pointercancel` (touch
 * interrupted, capture lost to a system gesture) never sends one, and when only
 * the release reset the flag the drag stayed live: `pointermove` fires on
 * buttonless hover, so afterwards merely sweeping the mouse across the track
 * scrubbed the value — all of it folded into the interrupted gesture's undo
 * step. Cancel and lost-capture end it too. `lostpointercapture` also arrives
 * after an ordinary release, which is why ending is idempotent: a closed
 * boundary emits no second `onEditEnd`.
 */
export const createGraduatedSliderGesture = (
  config: GraduatedSliderGestureConfig,
  getState: () => GraduatedSliderGestureState,
): GraduatedSliderGesture => {
  const { min, max, step, marks, snapRadius } = config;

  /** One edit, however many `onChange`s it takes. */
  const change = (v: number): void => {
    const state = getState();
    // Dropped BEFORE the boundary opens, so a still pointer or a drag pinned
    // against an end stop costs no undo step.
    if (v === state.lastSent) return;
    state.lastSent = v;
    state.boundary.begin(config.onEditStart);
    config.onChange(v);
  };

  /**
   * Apply a preset. Opens the boundary FIRST — this is the defect above: the
   * host's write is destructive whether or not the number moved.
   */
  const emitMarkSelect = (index: number): void => {
    if (!config.onMarkSelect) return;
    getState().boundary.begin(config.onEditStart);
    config.onMarkSelect(marks[index], index);
  };

  /** Close the gesture, so the next change opens a new step. Idempotent. */
  const endEdit = (): void => {
    const { boundary } = getState();
    const wasOpen = boundary.isOpen;
    boundary.end();
    if (wasOpen) config.onEditEnd?.();
  };

  /** Drop the drag and close the step, selecting nothing. */
  const abandon = (): void => {
    const state = getState();
    state.dragging = false;
    state.moved = false;
    state.lastMark = null;
    endEdit();
  };

  /** Pointer position → quantized, magnetized value. Emits and records. */
  const applyPointer = (clientX: number): void => {
    const rect = config.track().rect();
    if (!rect) return;
    const t = clamp((clientX - rect.left) / (rect.width || 1), 0, 1);
    const raw = quantize(min + t * (max - min), min, max, step);
    // The magnet runs after the grid so a mark off the step grid still wins.
    const snapped = snapToMark(raw, marks, snapRadius);
    getState().lastMark = snapped.markIndex;
    change(snapped.value);
  };

  const trackHandlers: GraduatedSliderTrackHandlers = {
    onPointerDown: (e) => {
      e.preventDefault();
      // preventDefault suppresses the browser's own click-to-focus, and the
      // keyboard contract needs the track focused after a click.
      config.track().focus?.();
      config.track().capture?.(e.pointerId);
      const state = getState();
      state.dragging = true;
      state.moved = false;
      state.lastSent = config.value;
      state.lastMark = null;
      state.startX = e.clientX;
      state.startY = e.clientY;
    },

    onPointerMove: (e) => {
      const state = getState();
      if (!state.dragging) return;
      if (
        !state.moved &&
        Math.hypot(e.clientX - state.startX, e.clientY - state.startY) < DRAG_THRESHOLD_PX
      ) {
        return;
      }
      state.moved = true;
      applyPointer(e.clientX);
    },

    onPointerUp: (e) => {
      const state = getState();
      if (state.dragging) {
        // A click with no drag is a one-move drag to that point: same snap, and
        // the same mark-select on release.
        if (!state.moved) applyPointer(e.clientX);
        const index = state.lastMark;
        if (index !== null) emitMarkSelect(index);
      }
      abandon();
      config.track().release?.(e.pointerId);
    },

    onPointerCancel: abandon,
    onLostPointerCapture: abandon,

    onKeyDown: (e) => {
      const state = getState();
      state.lastSent = config.value;
      let handled = true;
      /** Shift+arrow, PageUp/PageDown: a deliberate arrival on a stop. */
      const jump = (dir: -1 | 1): void => {
        const to = jumpToMark(config.value, dir, marks, min, max);
        change(to.value);
        if (to.index !== null) emitMarkSelect(to.index);
      };
      switch (e.key) {
        // Up/Right and Down/Left are one axis: the ARIA slider pattern requires
        // both pairs, and a control that answered only one was half-operable
        // from the keyboard.
        case 'ArrowRight':
        case 'ArrowUp':
          if (e.shiftKey) jump(1);
          else change(stepValue(config.value, 1, step, min, max));
          break;
        case 'ArrowLeft':
        case 'ArrowDown':
          if (e.shiftKey) jump(-1);
          else change(stepValue(config.value, -1, step, min, max));
          break;
        // The coarse step, in this control's own units. A page of `step` would
        // be arbitrary; a page of *marks* is the thing the graduations are for
        // — and with a 0.002 step, plain arrows need 500 presses to cross a day.
        case 'PageUp':
          jump(1);
          break;
        case 'PageDown':
          jump(-1);
          break;
        case 'Home':
        case 'End': {
          const v = e.key === 'Home' ? min : max;
          change(v);
          const at = marks.findIndex((m) => m.value === v);
          if (at >= 0) emitMarkSelect(at);
          break;
        }
        default:
          handled = false;
      }
      if (handled) {
        e.preventDefault();
        // Each press is a complete gesture, like `RangeSlider`'s modal +/-
        // buttons: an author tapping an arrow eight times did eight things.
        endEdit();
      }
    },
  };

  return {
    trackHandlers,
    /**
     * Fires `onMarkSelect` even when the value is already there — clicking a
     * named stop is an explicit "give me this preset", not merely "move here" —
     * while the deduped `change` keeps the no-op from costing a second step.
     */
    selectMark: (index) => {
      getState().lastSent = config.value;
      change(marks[index].value);
      emitMarkSelect(index);
      endEdit();
    },
  };
};
