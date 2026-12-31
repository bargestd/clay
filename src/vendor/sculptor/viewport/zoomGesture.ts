/**
 * The arithmetic behind the zoom tool — Photoshop's scrubby zoom, in 3D.
 *
 * Kept free of three and React so it can be tested as maths rather than as a
 * viewport, and so the two places that dolly the camera (a drag and a click)
 * cannot drift apart.
 *
 * ## Why everything here is multiplicative
 *
 * Zoom has no natural zero. "Move 40 units closer" means *arrived* when the
 * camera is 50 units out and *imperceptible* when it is 40 km out, so the only
 * unit that behaves the same everywhere is a ratio. Every function below
 * therefore returns a **factor to divide the orbit radius by**: >1 moves in,
 * <1 moves out, 1 is a no-op, and composing two drags is multiplying their
 * factors. That also makes a drag reversible — dragging back the way you came
 * lands on exactly the radius you started from, because `e^x · e^-x = 1`.
 *
 * The corollary is that a multiplicative dolly can never *reach* zero and can
 * never *leave* it, which is why `clampOrbitDistance` (in `cameraDepth.ts`) is
 * not optional here: see the note on `MIN_ORBIT_DISTANCE`.
 */

/**
 * Screen pixels per e-fold of zoom, at speed 1.
 *
 * 1/200: a 200 px drag is 2.72× and a drag across a 1400 px viewport is ~1000×,
 * which covers this editor's whole usable range (1 unit to 12 world spans) in
 * roughly one and a half swipes without making a twitch land somewhere useless.
 */
export const PIXELS_PER_EFOLD = 200;

/** Zoom per click of the tool, at speed 1. Photoshop's step, near enough. */
export const CLICK_ZOOM_FACTOR = 1.5;

/** Bounds offered by the tool's sensitivity control. */
export const MIN_ZOOM_SPEED = 0.25;
export const MAX_ZOOM_SPEED = 4;
export const DEFAULT_ZOOM_SPEED = 1;

/**
 * Furthest a pointer may travel, and longest it may linger, and still count as
 * a click rather than a scrub. 4 px absorbs the wobble of a physical click;
 * beyond that the author meant to drag.
 */
export const CLICK_SLOP_PX = 4;

/** A drag, as the gesture handler accumulates it. */
export interface ScrubDrag {
  /** Total pointer travel since pointerdown, in CSS pixels, rightwards positive. */
  readonly dx: number;
  /** …and downwards positive, the way the DOM reports it. */
  readonly dy: number;
}

const finite = (n: number, fallback: number): number => (Number.isFinite(n) ? n : fallback);

/**
 * Sensitivity clamped into the range the UI offers, so a corrupt persisted
 * value or a NaN out of an input box cannot make the camera jump to infinity.
 */
export const clampZoomSpeed = (speed: number): number => (
  Number.isFinite(speed) ? Math.min(MAX_ZOOM_SPEED, Math.max(MIN_ZOOM_SPEED, speed)) : DEFAULT_ZOOM_SPEED
);

/**
 * Signed pixels of "zoom in" in a drag: **right and up are in**, left and down
 * are out.
 *
 * Both axes, not just the horizontal one, because a scrubby zoom bound to a
 * single axis feels broken the moment a wrist drifts off it — and because up
 * meaning *in* is the same convention as the wheel.
 */
export const scrubPixels = (drag: ScrubDrag): number => (
  finite(drag.dx, 0) - finite(drag.dy, 0)
);

/**
 * The factor to divide the orbit radius by for a scrub of this size.
 *
 * Absolute, not incremental: it is computed from the *total* travel since
 * pointerdown against the radius captured at pointerdown, so accumulated
 * rounding cannot make a drag drift, and dragging back to the start restores
 * the start radius exactly.
 */
export const scrubZoomFactor = (drag: ScrubDrag, speed: number): number => (
  Math.exp((scrubPixels(drag) * clampZoomSpeed(speed)) / PIXELS_PER_EFOLD)
);

/** The factor for one click of the tool. `out` is alt/option-click. */
export const clickZoomFactor = (out: boolean, speed: number): number => {
  const step = Math.pow(CLICK_ZOOM_FACTOR, clampZoomSpeed(speed));
  return out ? 1 / step : step;
};

/** True when a completed gesture was a click, not a scrub. */
export const isClickGesture = (drag: ScrubDrag): boolean => (
  Math.abs(finite(drag.dx, 0)) <= CLICK_SLOP_PX && Math.abs(finite(drag.dy, 0)) <= CLICK_SLOP_PX
);

/**
 * How far back a perspective camera must stand for a sphere of `radius` to fit
 * on screen.
 *
 * Fitted against whichever half-angle is *narrower* — the vertical fov, or the
 * horizontal one it implies at this aspect — so a tall thin viewport frames the
 * selection instead of cropping it. `margin` is breathing room, not scale: 1.15
 * leaves the subject filling most of the frame.
 */
export const fitDistance = (
  radius: number,
  fovDegrees: number,
  aspect: number,
  margin = 1.15,
): number => {
  const r = Math.max(0, finite(radius, 0));
  const fov = Math.min(179, Math.max(1, finite(fovDegrees, 50)));
  const a = Math.max(1e-3, finite(aspect, 1));
  const halfVertical = (fov * Math.PI) / 360;
  // tan, then atan, rather than scaling the angle: the relationship between the
  // two half-angles is through their tangents, and at 55° fov the difference
  // between the two is several per cent of the framing distance.
  const halfHorizontal = Math.atan(Math.tan(halfVertical) * a);
  return (r / Math.sin(Math.min(halfVertical, halfHorizontal))) * Math.max(1, finite(margin, 1));
};
