/**
 * The neck: where the head turns on the shoulders.
 *
 * The head looks left and right by turning about an upright axis through the top of the
 * neck. The shoulders stay where they are, so between the two the skin of the neck twists:
 * all the way with the head at the jaw and the nape, not at all at the shoulders. Hair that
 * rests on the shoulders stays on them the same way (render/swing.ts).
 *
 * Everything is drawn in the head's own space, where it is the shoulders that turn (the
 * other way). The neck lies between two planes that slope down to the front: the jaw is
 * lower than the nape, and the collar is lower than the top of the back. At the back the
 * upper plane is level, below the lowest hair of the nape: every root of the head's hair
 * goes with the head.
 */

type Point = [number, number, number];

export const NECK = {
  /** The upright axis the head turns about: its x and z (m). */
  axis: [0, -0.015] as const,
  /** Where the head ends and the neck begins: the plane's height at z = 0 (m), how it changes with z, and the height it is never above. */
  top: { y: -0.104, slope: -0.43, cap: -0.092 },
  /** Where the neck ends and the shoulders begin. */
  low: { y: -0.146, slope: -0.05 },
  /** The planes are level beyond this range of z (behind the back of the neck, in front of the chin). */
  span: [-0.1, 0.08] as const,
};

/** Nothing above this height (m) is on the neck or the shoulders. */
export const NECK_ABOVE = NECK.top.cap;

/** How far a point belongs to the shoulders, not the head: 0 on the head, 1 on the shoulders, in between on the neck. */
export function neckShare(p: ArrayLike<number>): number {
  const z = Math.min(NECK.span[1], Math.max(NECK.span[0], p[2]));
  const top = Math.min(NECK.top.cap, NECK.top.y + NECK.top.slope * z), low = NECK.low.y + NECK.low.slope * z;
  const t = Math.min(1, Math.max(0, (p[1] - low) / (top - low)));
  return 1 - t * t * (3 - 2 * t);
}

/** A point turned about the neck's axis by `angle` (radians, anticlockwise seen from above: the face goes to the head's left). */
export function turnAboutNeck(p: ArrayLike<number>, angle: number): Point {
  const c = Math.cos(angle), s = Math.sin(angle);
  const dx = p[0] - NECK.axis[0], dz = p[2] - NECK.axis[1];
  return [NECK.axis[0] + dx * c + dz * s, p[1], NECK.axis[1] - dx * s + dz * c];
}

/** Where a point of the skin is, in the head's own space, once the head has turned on the shoulders by `turn` (radians). */
export function skinAfterTurn(p: ArrayLike<number>, turn: number): Point {
  const share = neckShare(p);
  return share === 0 || turn === 0 ? [p[0], p[1], p[2]] : turnAboutNeck(p, -turn * share);
}
