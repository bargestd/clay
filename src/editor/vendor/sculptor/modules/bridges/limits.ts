/**
 * Hard ceilings on everything in this module that iterates on a *number*.
 *
 * The rule this file exists to enforce: **no loop in the bridges module may
 * iterate a data-dependent number of times without a cap.** A bridge's element
 * counts are all quotients — deck length over pier spacing, span over hanger
 * spacing, arc length over dash period — and every one of them runs away if the
 * numerator arrives large or the denominator arrives small. This project has
 * already shipped one solver that burned 100% CPU for 220 s because a bound was
 * quietly raised to `1e9`, and the roads module learned the same lesson (see
 * `roads/roadPath.ts`'s `MAX_DIVISIONS`).
 *
 * The values are not tuning knobs. Each is far above anything a plausible
 * authored bridge produces — a 1400 m suspension deck at the finest drape step
 * uses about 1400 stations and 78 hangers — and far below anything that hangs a
 * machine. If a real bridge ever hits one of these, the bridge is wrong, not the
 * limit.
 *
 * ## Clamp, don't throw
 *
 * These caps guard an interactive editor. A throw inside `buildBridgeMeshes`
 * unmounts the R3F canvas and takes the whole viewport with it, so a corrupt
 * `length` in a loaded project would cost the author their session rather than
 * one bad-looking bridge. {@link cappedCount} therefore clamps and warns: the
 * frame still draws, the console says exactly which quantity was unreasonable,
 * and the tests assert the clamp rather than a stack trace. "Loud" here means
 * *observable and asserted*, not *fatal*.
 */

/** Deck stations for one bridge. 4 km of deck at the 1 m drape floor. */
export const MAX_DECK_STATIONS = 4096;
/** Piers + towers + abutments on one deck. A 1400 m timber trestle wants ~130. */
export const MAX_SUPPORTS = 512;
/** Hangers or stays on one cable run. A 1400 m main span at 9 m wants 155. */
export const MAX_CABLE_RODS = 512;
/** Dash cycles along one painted line. */
export const MAX_DASHES = 4096;
/** Truss bays, arch voussoirs, or any other per-member subdivision. */
export const MAX_MEMBERS = 2048;

/**
 * Longest deck this module will build, in metres.
 *
 * The world the editor authors is 512 m by default and the largest terrain it
 * offers is a few kilometres, so a deck beyond this came from a corrupt payload
 * or a runaway derivation, not from an author.
 */
export const MAX_DECK_LENGTH = 8000;

const warned = new Set<string>();

/**
 * `Math.ceil(value)` clamped to `[1, max]`, warning once per `what` when the
 * clamp actually bites.
 *
 * Warning *once* matters: the thing being guarded rebuilds on every edit, so an
 * unconditional warn turns one bad entity into a console flood that hides
 * whatever the author was actually debugging.
 */
export const cappedCount = (value: number, max: number, what: string): number => {
  if (!Number.isFinite(value) || value <= 1) return 1;
  const wanted = Math.ceil(value);
  if (wanted <= max) return wanted;
  if (!warned.has(what)) {
    warned.add(what);
    console.warn(`[bridges] ${what}: ${wanted} exceeds the ${max} cap; clamping. Check the bridge's inputs.`);
  }
  return max;
};

/** Test seam: forget which caps have already warned. */
export const resetCapWarnings = (): void => {
  warned.clear();
};
