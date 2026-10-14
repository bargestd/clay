/**
 * Editing an authored XZ node list — insert on a segment, delete, move.
 *
 * The roads module has had this maths since the anchor-handle editor landed
 * (`roadEditing.ts`), privately. Water outlines need exactly the same three
 * operations, so the maths moved here rather than being written a second time:
 * a second copy of "which segment did the author click?" is a second set of
 * off-by-one bugs, and the two would drift the moment either gained a closing
 * segment or a minimum node count.
 *
 * Two rules the callers depend on:
 *
 * - **A node is `[x, 0, z]`.** The middle slot is always zero. Elevation is not
 *   authored data anywhere in this editor — a road's Y comes from the ground
 *   drape and a water node's from its body's waterline — so a Y written into a
 *   node list is a second surface waiting to drift from the drawn one. Every
 *   function here writes the literal `0`, never a value it was handed.
 * - **Nothing mutates its input.** Entity data is shared with the undo stack;
 *   an in-place splice would rewrite history.
 */

/** One authored control point, `[x, 0, z]`. */
export type PathNode = number[];

/** An open path needs a start and an end. */
export const MIN_PATH_NODES = 2;

/** A ring needs three corners; two would be a line with no interior. */
export const MIN_RING_NODES = 3;

export interface ClosestOnSegment {
  /** Closest point on the segment to the query, XZ. */
  readonly x: number;
  readonly z: number;
  readonly distanceSq: number;
}

/**
 * Closest point on segment `a`–`b` to `(px, pz)`, and its squared distance.
 *
 * Squared throughout: every caller only ever compares distances, and the
 * `Math.hypot` a "tidier" version would use is measurably slower in the one
 * place this runs in a loop.
 */
export const closestPointOnSegment = (
  px: number,
  pz: number,
  a: readonly number[],
  b: readonly number[],
): ClosestOnSegment => {
  let x = a[0];
  let z = a[2];
  let dx = b[0] - x;
  let dz = b[2] - z;
  if (dx || dz) {
    const t = ((px - x) * dx + (pz - z) * dz) / (dx * dx + dz * dz);
    if (t > 1) {
      x = b[0];
      z = b[2];
    } else if (t > 0) {
      x += dx * t;
      z += dz * t;
    }
  }
  dx = px - x;
  dz = pz - z;
  return { x, z, distanceSq: dx * dx + dz * dz };
};

/** Squared distance from `p` to segment a–b on XZ. */
export const segmentDistanceSq = (
  p: readonly number[],
  a: readonly number[],
  b: readonly number[],
): number => closestPointOnSegment(p[0], p[2], a, b).distanceSq;

export interface SegmentHit extends ClosestOnSegment {
  /**
   * The index the new node would take once spliced in — i.e. the index *after*
   * the segment's first endpoint. For the closing segment of a ring that is
   * `points.length`, which appends, and is why a ring's wrap is not a special
   * case for the caller.
   */
  readonly index: number;
}

/**
 * Which segment of `points` a click at `(x, z)` belongs on.
 *
 * `null` for a list too short to have a segment. Ties go to the earlier
 * segment, and a ring's closing segment only wins on a strictly smaller
 * distance — both are the roads editor's long-standing behaviour, preserved
 * here so that delegating to this function changed nothing about it.
 */
export const closestInsertion = (
  points: readonly (readonly number[])[],
  x: number,
  z: number,
  closed: boolean,
): SegmentHit | null => {
  if (points.length < 2) return null;
  let best: SegmentHit | null = null;
  for (let index = 0; index < points.length - 1; index += 1) {
    const hit = closestPointOnSegment(x, z, points[index], points[index + 1]);
    if (best === null || hit.distanceSq < best.distanceSq) {
      best = { index: index + 1, x: hit.x, z: hit.z, distanceSq: hit.distanceSq };
    }
  }
  if (closed && points.length > 2) {
    const hit = closestPointOnSegment(x, z, points[points.length - 1], points[0]);
    if (best === null || hit.distanceSq < best.distanceSq) {
      best = { index: points.length, x: hit.x, z: hit.z, distanceSq: hit.distanceSq };
    }
  }
  return best;
};

/** A copy of `points` with `[x, 0, z]` spliced in at `index`. */
export const insertNodeAt = (
  points: readonly (readonly number[])[],
  index: number,
  x: number,
  z: number,
): PathNode[] => {
  const next = points.map((point) => [...point]);
  next.splice(Math.min(Math.max(index, 0), next.length), 0, [x, 0, z]);
  return next;
};

/**
 * A copy of `points` without node `index`, or `null` when the removal is
 * refused — an out-of-range index, or a list already at `minCount`.
 *
 * Refusing is the point: a ring deleted down to two nodes is a line with no
 * interior, and the surface built from it vanishes with no way back short of
 * undo.
 */
export const deleteNode = (
  points: readonly (readonly number[])[],
  index: number,
  minCount: number,
): PathNode[] | null => {
  if (index < 0 || index >= points.length) return null;
  if (points.length <= minCount) return null;
  const next: PathNode[] = [];
  for (let at = 0; at < points.length; at += 1) {
    if (at !== index) next.push([...points[at]]);
  }
  return next;
};

/**
 * A copy of `points` with node `index` moved to `(x, z)`. Y is written as the
 * literal `0` — never carried over, and there is no parameter to pass one in.
 * This is the single chokepoint every drag goes through, so it is the one place
 * that has to be right for "a node cannot move vertically" to hold.
 *
 * `null` for an out-of-range index, matching {@link deleteNode}: a stale handle
 * from a list that shrank under it must not append a phantom node.
 */
export const moveNode = (
  points: readonly (readonly number[])[],
  index: number,
  x: number,
  z: number,
): PathNode[] | null => {
  if (index < 0 || index >= points.length) return null;
  const next = points.map((point) => [...point]);
  next[index] = [x, 0, z];
  return next;
};
