/**
 * How big a downloaded model should be when it lands in the world.
 *
 * Models come from a dozen sources and agree on nothing: one palm is 0.4 units
 * tall, the Roman boat is 340. Dropped at scale 1 they are either invisible or
 * they swallow the terrain, and the author's first job becomes guessing a scale
 * — for every asset, every time.
 *
 * So placement measures the model's bounding box and scales it to a plausible
 * size for its shelf. The result is written onto the entity as a concrete
 * `scale`, not applied invisibly at draw time: the author sees a real number in
 * the Inspector and can drag it wherever they like. Auto-fit is a starting
 * guess, not a constraint.
 */

/**
 * Target size, in metres, for the model's **largest** horizontal-or-vertical
 * dimension, per category.
 *
 * Unlisted categories fall back to `DEFAULT_FIT_METRES`, so a new folder is
 * usable immediately and merely less well-judged.
 */
const FIT_METRES: Readonly<Record<string, number>> = {
  Beach: 4,
  Nature: 3,
  Props: 1.6,
  Pickups: 1.6,
  Vehicles: 4.6,
  Aircraft: 14,
  Airport: 4,
  Buildings: 18,
  Models: 4,
  Misc: 4,
};

export const DEFAULT_FIT_METRES = 4;

/** Below this a bounding box is degenerate (an empty or unit-less model). */
const MIN_EXTENT = 1e-4;
/** Clamp: an auto-fit should never be so extreme it looks like a bug. */
const MIN_SCALE = 1e-3;
const MAX_SCALE = 1e4;

export const fitTargetFor = (category: string): number => FIT_METRES[category] ?? DEFAULT_FIT_METRES;

/**
 * The uniform scale that brings a model of `size` to `targetMetres`.
 *
 * Returns 1 — "leave it alone" — for a degenerate box, so a model that fails to
 * load or has no geometry is placed untouched rather than at scale 1e6.
 */
export function fitScale(size: readonly [number, number, number], targetMetres: number): number {
  const largest = Math.max(size[0], size[1], size[2]);
  if (!Number.isFinite(largest) || largest < MIN_EXTENT) return 1;
  if (!Number.isFinite(targetMetres) || targetMetres <= 0) return 1;
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, targetMetres / largest));
}

/**
 * How far to lift a model so it stands *on* the ground rather than through it.
 *
 * Exporters disagree about the origin: some centre the model, some put it at the
 * feet. Given the scaled box's minimum Y, the lift is whatever puts that minimum
 * at zero — which is a no-op for a model already authored feet-at-origin.
 */
export function groundOffset(minY: number, scale: number): number {
  if (!Number.isFinite(minY) || !Number.isFinite(scale)) return 0;
  const lift = -minY * scale;
  // Normalise -0: it is written straight onto an entity's position, and a
  // transform carrying -0 reads as a bug in every inspector that shows it.
  return lift === 0 ? 0 : lift;
}
