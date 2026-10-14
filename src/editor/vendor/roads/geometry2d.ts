/**
 * Pure 2D geometry on the XZ plane — the half of the old `meshBuilder.ts` that
 * has nothing to do with Three.js.
 *
 * It was split out because it is what the *solving* half of the road module
 * needs: junction pads are the convex hull of their arms' end corners, a car
 * park's slab joints are clipped against its outline, and a polygon has to be
 * wound consistently before either can be trusted. None of that touches a
 * `BufferGeometry`, and leaving it beside the builder made every module that
 * only wanted `convexHull` pull `three` in behind it.
 *
 * That mattered once the road module became something the game also loads: a
 * shared package's entry point has to stay engine-free (see CLAUDE.md), and
 * this file is most of what makes that possible.
 */

export interface Vec2 {
  readonly x: number;
  readonly z: number;
}

/** Signed area × 2; positive for counter-clockwise in a right-handed XZ plane. */
export const polygonArea2 = (polygon: readonly Vec2[]): number => {
  let sum = 0;
  for (let index = 0; index < polygon.length; index += 1) {
    const a = polygon[index];
    const b = polygon[(index + 1) % polygon.length];
    sum += a.x * b.z - b.x * a.z;
  }
  return sum;
};

/** Ensure counter-clockwise winding so clipping's inside test has one sign. */
export const toCounterClockwise = (polygon: readonly Vec2[]): Vec2[] =>
  polygonArea2(polygon) < 0 ? [...polygon].reverse() : [...polygon];

/**
 * Sutherland–Hodgman clip of `subject` against convex `clip`. Both are treated
 * as counter-clockwise; the result is the (possibly empty) convex intersection.
 */
export const clipConvex = (subject: readonly Vec2[], clip: readonly Vec2[]): Vec2[] => {
  const window = toCounterClockwise(clip);
  let output: Vec2[] = toCounterClockwise(subject);
  for (let edge = 0; edge < window.length && output.length > 0; edge += 1) {
    const a = window[edge];
    const b = window[(edge + 1) % window.length];
    const ex = b.x - a.x;
    const ez = b.z - a.z;
    // Counter-clockwise winding puts the interior on the positive-cross side.
    const inside = (p: Vec2) => ex * (p.z - a.z) - ez * (p.x - a.x) >= -1e-9;
    const input = output;
    output = [];
    for (let index = 0; index < input.length; index += 1) {
      const current = input[index];
      const previous = input[(index + input.length - 1) % input.length];
      const currentIn = inside(current);
      const previousIn = inside(previous);
      if (currentIn) {
        if (!previousIn) output.push(intersect(previous, current, a, ex, ez));
        output.push(current);
      } else if (previousIn) {
        output.push(intersect(previous, current, a, ex, ez));
      }
    }
  }
  return output;
};

const intersect = (p: Vec2, q: Vec2, a: Vec2, ex: number, ez: number): Vec2 => {
  const dx = q.x - p.x;
  const dz = q.z - p.z;
  const denominator = ex * dz - ez * dx;
  if (Math.abs(denominator) < 1e-12) return { x: q.x, z: q.z };
  const t = (ex * (p.z - a.z) - ez * (p.x - a.x)) / -denominator;
  return { x: p.x + dx * t, z: p.z + dz * t };
};

/**
 * Convex hull (monotone chain) of an XZ point set, counter-clockwise.
 * Junction pads are the hull of their arms' end corners.
 */
export const convexHull = (points: readonly Vec2[]): Vec2[] => {
  if (points.length < 3) return [...points];
  const sorted = [...points].sort((a, b) => (a.x === b.x ? a.z - b.z : a.x - b.x));
  const cross = (o: Vec2, a: Vec2, b: Vec2) => (a.x - o.x) * (b.z - o.z) - (a.z - o.z) * (b.x - o.x);
  const build = (input: readonly Vec2[]): Vec2[] => {
    const chain: Vec2[] = [];
    for (const point of input) {
      while (chain.length >= 2 && cross(chain[chain.length - 2], chain[chain.length - 1], point) <= 1e-9) {
        chain.pop();
      }
      chain.push(point);
    }
    chain.pop();
    return chain;
  };
  return [...build(sorted), ...build([...sorted].reverse())];
};
