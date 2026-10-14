/**
 * Non-linear slider mapping, for ranges whose useful values crowd the low end.
 *
 * The sculpt brush runs from 2 to 1000 so a whole hillside can go down in a
 * couple of strokes. Linearly, that puts the default radius of 24 at **2.2% of
 * the track** — every detail radius squeezed into the first two millimetres,
 * and a one-pixel thumb movement worth ~10 units. Raising the ceiling would have
 * bought coarse reach by making fine work impossible.
 *
 * So the track carries `t ∈ [0,1]` and the value is `min + (max−min)·t^curve`.
 * At `curve = 3` that same radius 24 sits at 28% of the track, and the low end
 * gets the resolution it needs while 1000 stays one throw away.
 *
 * `curve = 1` is the identity, which is why every other slider can keep passing
 * nothing and behave exactly as before.
 */

/** Track resolution. The thumb is integer-stepped over this many positions. */
export const CURVE_TRACK_STEPS = 1000;

const clamp01 = (t: number): number => (t < 0 ? 0 : t > 1 ? 1 : t);

/**
 * Track position (0..1) → value.
 *
 * Guards the degenerate range rather than returning NaN: a zero-width range is
 * a caller bug, but a NaN reaching `value.toFixed()` blanks the whole options
 * bar during render — the failure mode MiniSlider was already hardened against.
 */
export const curvedToValue = (t: number, min: number, max: number, curve: number): number => {
  if (!Number.isFinite(t) || !Number.isFinite(min) || !Number.isFinite(max)) return min;
  if (max <= min) return min;
  return min + (max - min) * Math.pow(clamp01(t), curve);
};

/** Value → track position (0..1). The exact inverse of {@link curvedToValue}. */
export const valueToCurve = (value: number, min: number, max: number, curve: number): number => {
  if (!Number.isFinite(value) || !Number.isFinite(min) || !Number.isFinite(max)) return 0;
  if (max <= min || curve <= 0) return 0;
  return clamp01(Math.pow(clamp01((value - min) / (max - min)), 1 / curve));
};

/**
 * Snap to the caller's step, then clamp — in that order.
 *
 * Rounding after clamping could push the value back outside the range when
 * `step` does not divide `max - min` evenly.
 */
export const snapToStep = (value: number, min: number, max: number, step: number): number => {
  if (!Number.isFinite(value)) return min;
  const snapped = step > 0 ? min + Math.round((value - min) / step) * step : value;
  return snapped < min ? min : snapped > max ? max : snapped;
};
