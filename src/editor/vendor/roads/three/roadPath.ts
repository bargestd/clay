/**
 * Centrelines: control points → an arc-length-parameterised frame list.
 *
 * Every downstream consumer (the ribbon, the markings, the junction trims, the
 * network export) reads the *same* frame list, so a dashed line cannot drift off
 * the surface it is painted on and a junction cannot trim to a different curve
 * than the one it merges.
 *
 * Frames carry **no Y**. The route is authored data; the height it stands at is
 * resolved at build time from the ground sampler, which is the same
 * placement-versus-grounding split the game enforces in
 * `engine/worlds/shared/renderedGround.ts`. Baking Y into a frame would make the
 * road a second surface that drifts from the drawn one.
 */
import * as THREE from 'three';

export interface PlanarPoint {
  readonly x: number;
  readonly z: number;
}

/**
 * One cross-section station. `(tx, tz)` is the unit tangent, `(nx, nz)` the unit
 * lateral direction a **positive** offset moves toward, and `s` the distance
 * along the centreline from its start.
 */
export interface PathFrame {
  x: number;
  z: number;
  tx: number;
  tz: number;
  nx: number;
  nz: number;
  s: number;
}

/** Control points closer than this collapse — Catmull-Rom overshoots on them. */
export const MIN_CONTROL_SPACING = 0.5;

/** Drop control points closer than `minDist` so the spline stays well-behaved. */
export const dedupeControlPoints = <T extends PlanarPoint>(points: readonly T[], minDist: number): T[] => {
  if (points.length < 2) return [...points];
  const out: T[] = [points[0]];
  for (let index = 1; index < points.length; index += 1) {
    const last = out[out.length - 1];
    if (Math.hypot(points[index].x - last.x, points[index].z - last.z) >= minDist) out.push(points[index]);
  }
  const final = points[points.length - 1];
  if (out[out.length - 1] !== final) out.push(final);
  return out.length >= 2 ? out : [...points];
};

/** Upper bound on samples per road — a pathological stroke must not blow up. */
const MAX_DIVISIONS = 6000;
const MIN_DIVISIONS = 8;

/**
 * Sample a Catmull-Rom through `points` at (approximately) uniform arc length.
 *
 * Uniform spacing is not cosmetic: dash phase, junction trim distances and the
 * frontage sampling a settlements generator will do are all arc-length
 * quantities, and a naive uniform-`t` sample bunches them up in tight corners.
 * `getSpacedPoints` walks Three's arc-length LUT, which is exactly that.
 */
export const resampleCenterline = (
  points: readonly PlanarPoint[],
  closed: boolean,
  step: number,
): PathFrame[] => {
  const control = dedupeControlPoints(points, MIN_CONTROL_SPACING);
  if (control.length < 2) return [];
  const curve = new THREE.CatmullRomCurve3(
    control.map((p) => new THREE.Vector3(p.x, 0, p.z)),
    closed && control.length > 2,
    'centripetal',
  );
  const length = curve.getLength();
  if (!(length > 0)) return [];
  const divisions = Math.min(MAX_DIVISIONS, Math.max(MIN_DIVISIONS, Math.ceil(length / Math.max(0.05, step))));
  const sampled = curve.getSpacedPoints(divisions);
  return framesFromPolyline(sampled.map((p) => ({ x: p.x, z: p.z })));
};

/**
 * Turn an ordered XZ polyline into frames.
 *
 * Tangents come from a central difference on the polyline rather than the
 * curve's analytic derivative so the frames agree with the geometry that is
 * actually drawn between the samples — the same reason the game samples the
 * drawn triangulation instead of the analytic field.
 */
export const framesFromPolyline = (points: readonly PlanarPoint[]): PathFrame[] => {
  const count = points.length;
  if (count < 2) return [];
  const frames: PathFrame[] = new Array(count);
  let s = 0;
  let prevTx = 1;
  let prevTz = 0;
  for (let index = 0; index < count; index += 1) {
    const here = points[index];
    if (index > 0) {
      const prev = points[index - 1];
      s += Math.hypot(here.x - prev.x, here.z - prev.z);
    }
    const before = points[Math.max(0, index - 1)];
    const after = points[Math.min(count - 1, index + 1)];
    let tx = after.x - before.x;
    let tz = after.z - before.z;
    const len = Math.hypot(tx, tz);
    if (len < 1e-9) {
      tx = prevTx;
      tz = prevTz;
    } else {
      tx /= len;
      tz /= len;
    }
    prevTx = tx;
    prevTz = tz;
    frames[index] = { x: here.x, z: here.z, tx, tz, nx: -tz, nz: tx, s };
  }
  return frames;
};

export const pathLength = (frames: readonly PathFrame[]): number =>
  frames.length === 0 ? 0 : frames[frames.length - 1].s;

/** Linear blend of two frames; the tangent is renormalised, not just lerped. */
const lerpFrame = (a: PathFrame, b: PathFrame, t: number): PathFrame => {
  const x = a.x + (b.x - a.x) * t;
  const z = a.z + (b.z - a.z) * t;
  let tx = a.tx + (b.tx - a.tx) * t;
  let tz = a.tz + (b.tz - a.tz) * t;
  const len = Math.hypot(tx, tz);
  if (len < 1e-9) {
    tx = a.tx;
    tz = a.tz;
  } else {
    tx /= len;
    tz /= len;
  }
  return { x, z, tx, tz, nx: -tz, nz: tx, s: a.s + (b.s - a.s) * t };
};

/** The frame at arc length `s`, interpolated between stations. Clamps at both ends. */
export const frameAt = (frames: readonly PathFrame[], s: number): PathFrame => {
  const count = frames.length;
  if (count === 0) throw new Error('frameAt: empty path');
  if (count === 1 || s <= frames[0].s) return { ...frames[0] };
  const last = frames[count - 1];
  if (s >= last.s) return { ...last };
  // Frames are arc-length ordered, so a binary search is exact and allocation-free.
  let lo = 0;
  let hi = count - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (frames[mid].s <= s) lo = mid;
    else hi = mid;
  }
  const span = frames[hi].s - frames[lo].s;
  return lerpFrame(frames[lo], frames[hi], span > 1e-9 ? (s - frames[lo].s) / span : 0);
};

/**
 * The sub-path between two arc lengths, with exact interpolated end stations.
 *
 * The result is **re-based to start at `s = 0`**: a sub-path is a path in its
 * own right, and every consumer treats `s` as a distance from the start of the
 * thing it is holding — an edge's own length, a junction trim measured from its
 * end, a dash phase. Leaving the parent's arc lengths in place made a road split
 * at a T report its parent's full length and put a phantom dash at its head.
 *
 * Returns `[]` when the window is empty — which is what a junction trim that ate
 * a whole short road should produce, rather than a degenerate one-vertex strip.
 */
export const trimFrames = (frames: readonly PathFrame[], fromS: number, toS: number): PathFrame[] => {
  if (frames.length < 2) return [];
  const total = pathLength(frames);
  const start = Math.max(0, fromS);
  const end = Math.min(total, toS);
  if (end - start < 1e-3) return [];
  const out: PathFrame[] = [frameAt(frames, start)];
  for (const frame of frames) {
    if (frame.s > start + 1e-6 && frame.s < end - 1e-6) out.push({ ...frame });
  }
  out.push(frameAt(frames, end));
  const offset = out[0].s;
  for (const frame of out) frame.s -= offset;
  return out;
};

/**
 * Arc length of every authored control point along the sampled centreline.
 *
 * The bridge between the two coordinate systems this module keeps apart: the
 * author edits *nodes* (control-point indices), while every geometry consumer
 * works in arc length. Per-section marking styles are authored as node ranges
 * and rendered as arc-length windows, so exactly one function is allowed to
 * convert between them.
 *
 * Stations are found by projecting each control point onto the frames rather
 * than by re-deriving the curve's parameterisation. A centripetal Catmull-Rom
 * passes through its control points, so the projection is exact to the sampling
 * step — and, unlike a parametric guess, it stays correct when
 * {@link dedupeControlPoints} has dropped a coincident point, which would
 * otherwise shift every later node by one.
 *
 * The result is **monotone non-decreasing** and has one extra entry for a closed
 * road: index `n` repeats node 0 at the far end of the wrap segment, so a caller
 * can always treat `stations.length - 1` as the segment count.
 */
export const controlPointStations = (
  frames: readonly PathFrame[],
  points: readonly PlanarPoint[],
  closed: boolean,
): number[] => {
  if (frames.length < 2 || points.length === 0) return [];
  const total = pathLength(frames);
  const stations: number[] = [0];
  let previous = 0;
  for (let index = 1; index < points.length; index += 1) {
    const isLast = index === points.length - 1;
    if (isLast && !closed) {
      stations.push(total);
      break;
    }
    const hit = closestPointOnPath(frames, points[index].x, points[index].z);
    // Clamping to `previous` keeps the list monotone even when a self-crossing
    // road projects a later node back onto an earlier part of its own path.
    const s = hit === null ? previous : Math.min(total, Math.max(previous, hit.s));
    stations.push(s);
    previous = s;
  }
  if (closed) stations.push(total);
  return stations;
};

/** World position of a lateral offset at a station. */
export const offsetPoint = (frame: PathFrame, offset: number): PlanarPoint => ({
  x: frame.x + frame.nx * offset,
  z: frame.z + frame.nz * offset,
});

export interface ClosestPathHit {
  /** Arc length of the closest point on the path. */
  readonly s: number;
  readonly distance: number;
  readonly x: number;
  readonly z: number;
}

/**
 * Closest point on a frame polyline to `(x, z)`.
 *
 * Used for T-junction detection (does this road's end land on that road's side?)
 * and for snapping a car park to the road it fronts. Linear scan: the caller
 * buckets candidates spatially first, so this only ever runs on a short list.
 */
export const closestPointOnPath = (frames: readonly PathFrame[], x: number, z: number): ClosestPathHit | null => {
  if (frames.length === 0) return null;
  let best: ClosestPathHit | null = null;
  for (let index = 0; index < frames.length - 1; index += 1) {
    const a = frames[index];
    const b = frames[index + 1];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const lenSq = dx * dx + dz * dz;
    let t = 0;
    if (lenSq > 1e-12) t = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / lenSq));
    const px = a.x + dx * t;
    const pz = a.z + dz * t;
    const distance = Math.hypot(x - px, z - pz);
    if (best === null || distance < best.distance) {
      best = { s: a.s + (b.s - a.s) * t, distance, x: px, z: pz };
    }
  }
  return best;
};
