/**
 * Geometry primitives for a structure that stands *off* the ground.
 *
 * These are the elevated counterparts of `roads/meshBuilder.ts`. The accumulator
 * itself, the colour cache and the polygon helpers are **reused** from there —
 * bridges append into the same kind of `MeshBuilder`, so a whole set of bridges
 * is two draw calls exactly as a whole road network is. What cannot be reused is
 * the height source: every road emitter takes a `(x, z) => y` ground sampler,
 * because a road's height is a property of the place it sits. A deck's height is
 * a property of the *station along it* — the same `(x, z)` under a bridge has
 * both a ground height and a deck height — so these take `(s) => y` instead.
 *
 * That single difference is the whole reason this file exists rather than
 * calling `emitBandStrip`; it is not a fork of the drape rule, it is the case
 * the drape rule explicitly excludes.
 *
 * The one other primitive here is {@link emitBeam}: a rectangular-section
 * member between two arbitrary 3D points. Piers, girders, truss chords and
 * diagonals, tower legs, hangers, stays, arch voussoirs and railings are all
 * beams, so there is exactly one box-emitter in the module instead of six.
 */
import type { MeshBuilder } from '../../../roads/three/meshBuilder';
import { linearRgb } from '../../../roads/three/meshBuilder';
import type { RoadMarking, SurfaceBand } from '../../../roads/roadClasses';
import type { PathFrame } from '../../../roads/three/roadPath';
import { frameAt, pathLength } from '../../../roads/three/roadPath';
import { MAX_DASHES, MAX_MEMBERS, cappedCount } from './limits';

export interface Vec3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** Height of the deck at an arc-length station along it. */
export type DeckHeight = (s: number) => number;

const cross = (a: Vec3, b: Vec3): Vec3 => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});

const normalize = (v: Vec3): Vec3 => {
  const length = Math.hypot(v.x, v.y, v.z);
  return length < 1e-9 ? { x: 0, y: 1, z: 0 } : { x: v.x / length, y: v.y / length, z: v.z / length };
};

const WORLD_UP: Vec3 = { x: 0, y: 1, z: 0 };
const WORLD_X: Vec3 = { x: 1, y: 0, z: 0 };

/**
 * A rectangular prism from `a` to `b` with half-section `(halfU, halfV)`.
 *
 * `u` is horizontal-ish (perpendicular to the member and to `up`) and `v`
 * completes the right-handed frame, so a pier drawn from its footing to the
 * deck soffit gets `halfU` across the road and `halfV` along it, in that order,
 * regardless of which way the bridge points.
 */
export const emitBeam = (
  builder: MeshBuilder,
  a: Vec3,
  b: Vec3,
  halfU: number,
  halfV: number,
  color: string,
  upHint: Vec3 = WORLD_UP,
): void => {
  const direction = normalize({ x: b.x - a.x, y: b.y - a.y, z: b.z - a.z });
  const reference = Math.abs(direction.x * upHint.x + direction.y * upHint.y + direction.z * upHint.z) > 0.99
    ? WORLD_X
    : upHint;
  const u = normalize(cross(reference, direction));
  const v = cross(direction, u);
  const rgb = linearRgb(color);

  // Corner order is CCW in the (u, v) plane, so `u × v = direction` and the far
  // cap's outward normal comes out along the member.
  const offsets: readonly (readonly [number, number])[] = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  const push = (origin: Vec3) =>
    offsets.map(([su, sv]) =>
      builder.pushVertex(
        origin.x + u.x * su * halfU + v.x * sv * halfV,
        origin.y + u.y * su * halfU + v.y * sv * halfV,
        origin.z + u.z * su * halfU + v.z * sv * halfV,
        rgb,
      ),
    );
  const near = push(a);
  const far = push(b);
  for (let index = 0; index < 4; index += 1) {
    const next = (index + 1) % 4;
    builder.pushQuad(near[index], near[next], far[next], far[index]);
  }
  builder.pushQuad(far[0], far[1], far[2], far[3]);
  builder.pushQuad(near[3], near[2], near[1], near[0]);
};

/**
 * One lateral band of the running surface, at deck height.
 *
 * The mirror of roads' `emitBandStrip`, which is what lets the deck of a
 * road-carrying bridge be built from that road's own {@link SurfaceBand} list —
 * same carriageway colour, same shoulders, same median, same widths.
 */
export const emitDeckBand = (
  builder: MeshBuilder,
  frames: readonly PathFrame[],
  band: SurfaceBand,
  heightAt: DeckHeight,
  lift = 0,
): void => {
  if (frames.length < 2) return;
  const rgb = linearRgb(band.color);
  let prevLow = -1;
  let prevHigh = -1;
  for (const frame of frames) {
    const y = heightAt(frame.s) + lift;
    const low = builder.pushVertex(frame.x + frame.nx * band.from, y, frame.z + frame.nz * band.from, rgb);
    const high = builder.pushVertex(frame.x + frame.nx * band.to, y, frame.z + frame.nz * band.to, rgb);
    if (prevLow >= 0) builder.pushQuad(prevLow, prevHigh, high, low);
    prevLow = low;
    prevHigh = high;
  }
};

const emitDeckStripe = (
  builder: MeshBuilder,
  frames: readonly PathFrame[],
  marking: RoadMarking,
  heightAt: DeckHeight,
  lift: number,
): void => {
  if (frames.length < 2) return;
  const rgb = linearRgb(marking.color);
  const half = marking.width / 2;
  let prevLow = -1;
  let prevHigh = -1;
  for (const frame of frames) {
    const y = heightAt(frame.s) + lift;
    const low = builder.pushVertex(
      frame.x + frame.nx * (marking.offset - half),
      y,
      frame.z + frame.nz * (marking.offset - half),
      rgb,
    );
    const high = builder.pushVertex(
      frame.x + frame.nx * (marking.offset + half),
      y,
      frame.z + frame.nz * (marking.offset + half),
      rgb,
    );
    if (prevLow >= 0) builder.pushQuad(prevLow, prevHigh, high, low);
    prevLow = low;
    prevHigh = high;
  }
};

/** Stations across `[fromS, toS]`, both ends included. */
const window = (frames: readonly PathFrame[], fromS: number, toS: number, step: number): PathFrame[] => {
  const span = toS - fromS;
  const count = cappedCount(span / Math.max(0.1, step), MAX_MEMBERS, 'marking window');
  const out: PathFrame[] = [];
  for (let index = 0; index <= count; index += 1) out.push(frameAt(frames, fromS + (span * index) / count));
  return out;
};

/**
 * A painted line along the deck. Dashes are generated over arc length exactly as
 * roads does, so a bridge's centre line keeps the same 3 m / 6 m rhythm as the
 * road either side of it and the joint at the abutment is invisible.
 */
export const emitDeckMarking = (
  builder: MeshBuilder,
  frames: readonly PathFrame[],
  marking: RoadMarking,
  heightAt: DeckHeight,
  lift: number,
  step: number,
): void => {
  if (frames.length < 2) return;
  if (marking.dash === null) {
    emitDeckStripe(builder, frames, marking, heightAt, lift);
    return;
  }
  const total = pathLength(frames);
  const period = marking.dash.on + marking.dash.off;
  if (!(period > 0)) return;
  // `total / period` — bounded so a hairline dash pattern on a long deck cannot
  // emit millions of stripes.
  const cycles = cappedCount(total / period, MAX_DASHES, 'deck dashes');
  for (let index = 0; index < cycles; index += 1) {
    const start = index * period;
    if (start >= total - 1e-6) break;
    const end = Math.min(total, start + marking.dash.on);
    if (end - start < 0.05) continue;
    emitDeckStripe(builder, window(frames, start, end, step), marking, heightAt, lift);
  }
};

/**
 * The slab itself: soffit and the two fascia faces.
 *
 * The running surface is drawn separately as bands (so it carries the road's
 * colours); this closes the box underneath it. Without it a bridge seen from
 * below or from the side is a floating sheet of paper.
 */
export const emitDeckSlab = (
  builder: MeshBuilder,
  frames: readonly PathFrame[],
  halfWidth: number,
  depth: number,
  heightAt: DeckHeight,
  color: string,
): void => {
  if (frames.length < 2 || depth <= 0) return;
  const rgb = linearRgb(color);
  let previous: [number, number, number, number] | null = null;
  for (const frame of frames) {
    const top = heightAt(frame.s);
    const bottom = top - depth;
    const lx = frame.x - frame.nx * halfWidth;
    const lz = frame.z - frame.nz * halfWidth;
    const hx = frame.x + frame.nx * halfWidth;
    const hz = frame.z + frame.nz * halfWidth;
    const current: [number, number, number, number] = [
      builder.pushVertex(lx, top, lz, rgb),
      builder.pushVertex(hx, top, hz, rgb),
      builder.pushVertex(hx, bottom, hz, rgb),
      builder.pushVertex(lx, bottom, lz, rgb),
    ];
    if (previous) {
      // soffit (looking up), then the two fascias.
      builder.pushQuad(previous[3], previous[2], current[2], current[3]);
      builder.pushQuad(previous[0], previous[3], current[3], current[0]);
      builder.pushQuad(previous[2], previous[1], current[1], current[2]);
    }
    previous = current;
  }
};

/** World point at a lateral offset and height above the deck at a station. */
export const deckPoint = (
  frames: readonly PathFrame[],
  s: number,
  lateral: number,
  y: number,
): Vec3 => {
  const frame = frameAt(frames, s);
  return { x: frame.x + frame.nx * lateral, y, z: frame.z + frame.nz * lateral };
};

/**
 * A run of beam segments following the deck — a railing, a girder, a truss
 * chord. Emitted as one prism per station pair so it follows the deck's curve
 * and its grade instead of chording across them.
 */
export const emitDeckMember = (
  builder: MeshBuilder,
  frames: readonly PathFrame[],
  lateral: number,
  heightAt: DeckHeight,
  rise: number,
  halfU: number,
  halfV: number,
  color: string,
  stride = 1,
): void => {
  if (frames.length < 2) return;
  const step = Math.max(1, Math.round(stride));
  let previous: Vec3 | null = null;
  for (let index = 0; index < frames.length; index += step) {
    const frame = frames[index];
    const point: Vec3 = {
      x: frame.x + frame.nx * lateral,
      y: heightAt(frame.s) + rise,
      z: frame.z + frame.nz * lateral,
    };
    if (previous) emitBeam(builder, previous, point, halfU, halfV, color);
    previous = point;
  }
  const last = frames[frames.length - 1];
  const end: Vec3 = {
    x: last.x + last.nx * lateral,
    y: heightAt(last.s) + rise,
    z: last.z + last.nz * lateral,
  };
  if (previous && Math.hypot(end.x - previous.x, end.y - previous.y, end.z - previous.z) > 1e-3) {
    emitBeam(builder, previous, end, halfU, halfV, color);
  }
};
