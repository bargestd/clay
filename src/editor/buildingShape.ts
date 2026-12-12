// A building's outline as the editor reshapes it (Kobina, 12 Dec 2026: "I want to be able to edit the shape"): pure
// geometry, no store and no scene, for src/editor/modules/buildingShape.tsx. A shape is the building's rings (the
// outer first, counter-clockwise, then any courtyards, clockwise), each flat x, y pairs in metres about the building's
// area centroid as the data has it, in the frame it stood in (src/data/worldEdits.ts BuildingEdit.shape).
//   presets      rectangle, L, T, U and courtyard, laid in the outline's own box (along its main axis)
//   square       every corner made a right angle (or straight) along the outline's main axis
//   snap         a dragged corner onto a near corner of another building, or square to its neighbours
//   turn, mirror the shape about its box's middle
//   check        a ring that crosses itself or another, a courtyard outside the outer ring, refused
export type Ring = number[];
export type Shape = Ring[];
export type Preset = 'rect' | 'L' | 'T' | 'U' | 'court';

export const PRESETS: { id: Preset; label: string }[] = [
  { id: 'rect', label: 'Rectangle' }, { id: 'L', label: 'L' }, { id: 'T', label: 'T' }, { id: 'U', label: 'U' }, { id: 'court', label: 'Courtyard' },
];

/** a ring's signed area (counter-clockwise positive) */
export function area(r: Ring): number {
  let a = 0;
  for (let i = 0, n = r.length / 2; i < n; i++) {
    const j = (i + 1) % n;
    a += r[2 * i] * r[2 * j + 1] - r[2 * j] * r[2 * i + 1];
  }
  return a / 2;
}

/** the shape as kept: outer counter-clockwise, courtyards clockwise, to the centimetre, repeated and straight-through
 *  corners left in (a corner put on an edge is the author's) but corners on top of one another dropped */
export function tidy(s: Shape): Shape {
  return s.map((r, k) => {
    const out: number[] = [];
    for (let i = 0; i < r.length; i += 2) {
      const x = Math.round(r[i] * 100) / 100, y = Math.round(r[i + 1] * 100) / 100;
      const n = out.length;
      if (n && Math.abs(out[n - 2] - x) < 0.02 && Math.abs(out[n - 1] - y) < 0.02) continue;
      out.push(x, y);
    }
    if (out.length > 4 && Math.abs(out[0] - out[out.length - 2]) < 0.02 && Math.abs(out[1] - out[out.length - 1]) < 0.02) out.length -= 2;
    const a = area(out);
    return (k === 0 ? a < 0 : a > 0) ? reverse(out) : out;
  });
}

function reverse(r: Ring): Ring {
  const out: number[] = [];
  for (let i = r.length - 2; i >= 0; i -= 2) out.push(r[i], r[i + 1]);
  return out;
}

/** the outline's main axis: the edges' directions, folded to a quarter turn and weighted by their length (radians);
 *  `skip`: edges left out (the two of a corner being dragged) */
export function mainAxis(r: Ring, skip?: ReadonlySet<number>): number {
  let s = 0, c = 0;
  for (let i = 0, n = r.length / 2; i < n; i++) {
    if (skip?.has(i)) continue;
    const j = (i + 1) % n, dx = r[2 * j] - r[2 * i], dy = r[2 * j + 1] - r[2 * i + 1], L = Math.hypot(dx, dy);
    const t = Math.atan2(dy, dx) * 4;
    s += L * Math.sin(t); c += L * Math.cos(t);
  }
  return Math.atan2(s, c) / 4;
}

/** the outline's box along its main axis: its turn, middle, width along the axis and depth across it */
export interface Box { ang: number; cx: number; cy: number; w: number; d: number }
export function boxOf(r: Ring): Box {
  const ang = mainAxis(r), c = Math.cos(ang), s = Math.sin(ang);
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (let i = 0; i < r.length; i += 2) {
    const u = r[i] * c + r[i + 1] * s, v = -r[i] * s + r[i + 1] * c;
    u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
  }
  const um = (u0 + u1) / 2, vm = (v0 + v1) / 2;
  return { ang, cx: um * c - vm * s, cy: um * s + vm * c, w: u1 - u0, d: v1 - v0 };
}

/** points in a box's own axes (u along, v across, about its middle) as shape coordinates */
function fromBox(b: Box, uv: number[]): Ring {
  const c = Math.cos(b.ang), s = Math.sin(b.ang), out: number[] = [];
  for (let i = 0; i < uv.length; i += 2) out.push(b.cx + uv[i] * c - uv[i + 1] * s, b.cy + uv[i] * s + uv[i + 1] * c);
  return out;
}

/** the thinnest a wing of a preset may be (m), and a courtyard's least side */
const WING = 3, COURT = 2;

/** a preset laid in the box (null: the box is too small for it). Its opening (the L's cut corner, the U's notch, the
 *  T's arms) faces the box's far side across its axis; Turn and Mirror put it on another side */
export function preset(kind: Preset, b: Box): Shape | null {
  const W = b.w / 2, D = b.d / 2;
  if (b.w < 2 || b.d < 2) return null;
  let outer: number[], holes: number[][] = [];
  switch (kind) {
    case 'rect': outer = [-W, -D, W, -D, W, D, -W, D]; break;
    case 'L': {
      const cw = Math.min(b.w * 0.5, b.w - WING), cd = Math.min(b.d * 0.5, b.d - WING);
      if (cw < 1 || cd < 1) return null;
      outer = [-W, -D, W, -D, W, D - cd, W - cw, D - cd, W - cw, D, -W, D];
      break;
    }
    case 'T': {
      const t = Math.max(WING, b.d * 0.45), st = Math.max(WING, b.w * 0.4);
      if (t > b.d - 1 || st > b.w - 2) return null;
      outer = [-st / 2, -D, st / 2, -D, st / 2, D - t, W, D - t, W, D, -W, D, -W, D - t, -st / 2, D - t];
      break;
    }
    case 'U': {
      const n = Math.min(b.w * 0.4, b.w - 2 * WING), m = Math.min(b.d * 0.55, b.d - WING);
      if (n < 1 || m < 1) return null;
      outer = [-W, -D, W, -D, W, D, n / 2, D, n / 2, D - m, -n / 2, D - m, -n / 2, D, -W, D];
      break;
    }
    case 'court': {
      const t = Math.max(WING, Math.min(b.w, b.d) * 0.3);
      if (b.w - 2 * t < COURT || b.d - 2 * t < COURT) return null;
      outer = [-W, -D, W, -D, W, D, -W, D];
      const iw = W - t, id = D - t;
      holes = [[-iw, -id, -iw, id, iw, id, iw, -id]];
      break;
    }
  }
  return tidy([fromBox(b, outer), ...holes.map((h) => fromBox(b, h))]);
}

/** the shape turned by a quarter (`q` = 1) or a half (2) about the middle of its outer ring's box */
export function turned(s: Shape, q: 1 | 2): Shape {
  const b = boxOf(s[0]), t = (q * Math.PI) / 2, c = Math.cos(t), sn = Math.sin(t);
  return tidy(s.map((r) => {
    const out: number[] = [];
    for (let i = 0; i < r.length; i += 2) {
      const x = r[i] - b.cx, y = r[i + 1] - b.cy;
      out.push(b.cx + x * c - y * sn, b.cy + x * sn + y * c);
    }
    return out;
  }));
}

/** the shape mirrored across its outer ring's box's axis line (its far side becomes its near side) */
export function mirrored(s: Shape): Shape {
  const b = boxOf(s[0]), c = Math.cos(b.ang), sn = Math.sin(b.ang);
  return tidy(s.map((r) => {
    const out: number[] = [];
    for (let i = 0; i < r.length; i += 2) {
      const x = r[i] - b.cx, y = r[i + 1] - b.cy, u = x * c + y * sn, v = -(-x * sn + y * c);
      out.push(b.cx + u * c - v * sn, b.cy + u * sn + v * c);
    }
    return out;
  }));
}

/**
 * Every corner of a ring made square along `ang` (the outline's main axis, by default its own): each edge is taken as
 * along or across the axis by its larger part, a run of edges the same way made one straight line at their mean, and
 * a corner then where an along line meets an across one (the corners within a straight run go). Null when the ring has
 * no corner to square (all its edges one way).
 */
export function squared(r: Ring, ang = mainAxis(r)): Ring | null {
  const n = r.length / 2, c = Math.cos(ang), s = Math.sin(ang);
  if (n < 4) return null;
  const u: number[] = [], v: number[] = [];
  for (let i = 0; i < n; i++) { u.push(r[2 * i] * c + r[2 * i + 1] * s); v.push(-r[2 * i] * s + r[2 * i + 1] * c); }
  // each edge along (0) or across (1)
  const way = Array.from({ length: n }, (_, i) => {
    const j = (i + 1) % n;
    return Math.abs(u[j] - u[i]) >= Math.abs(v[j] - v[i]) ? 0 : 1;
  });
  if (way.every((w) => w === way[0])) return null;
  // runs of edges one way: start at an edge whose way differs from the one before
  const start = way.findIndex((w, i) => w !== way[(i + n - 1) % n]);
  const runs: { w: number; at: number }[] = [];
  for (let k = 0; k < n;) {
    const i0 = (start + k) % n, w = way[i0];
    let sum = 0, cnt = 0, m = 0;
    while (m < n && way[(i0 + m) % n] === w) {
      const i = (i0 + m) % n, j = (i + 1) % n;
      sum += w === 0 ? v[i] + v[j] : u[i] + u[j]; cnt += 2; m++;
    }
    runs.push({ w, at: sum / cnt });
    k += m;
  }
  // a corner where each run meets the next (an along run's v with an across run's u)
  const out: number[] = [];
  for (let k = 0; k < runs.length; k++) {
    const a = runs[k], b = runs[(k + 1) % runs.length];
    const uu = a.w === 1 ? a.at : b.at, vv = a.w === 0 ? a.at : b.at;
    out.push(uu * c - vv * s, uu * s + vv * c);
  }
  const t = tidy([out])[0];
  return t.length >= 6 ? t : null;
}

/**
 * Corner k of ring r moved to (x, y), snapped: onto any of `others` (corners of other buildings, shape coordinates)
 * within `reach` m; else each of its x and y along the outline's axis onto its neighbours' where within `reach`, so
 * its edges come square to the axis. Returns the snapped point.
 */
export function snapCorner(r: Ring, k: number, x: number, y: number, others: readonly number[], reach: number, ang: number): [number, number] {
  let best: [number, number] | null = null, bd = reach;
  for (let i = 0; i < others.length; i += 2) {
    const d = Math.hypot(others[i] - x, others[i + 1] - y);
    if (d < bd) { bd = d; best = [others[i], others[i + 1]]; }
  }
  if (best) return best;
  const n = r.length / 2, c = Math.cos(ang), s = Math.sin(ang);
  let u = x * c + y * s, v = -x * s + y * c;
  let du = reach, dv = reach, su = u, sv = v;
  for (const j of [(k + n - 1) % n, (k + 1) % n]) {
    const pu = r[2 * j] * c + r[2 * j + 1] * s, pv = -r[2 * j] * s + r[2 * j + 1] * c;
    if (Math.abs(pu - u) < du) { du = Math.abs(pu - u); su = pu; }
    if (Math.abs(pv - v) < dv) { dv = Math.abs(pv - v); sv = pv; }
  }
  // (both: the corner would sit on a neighbour; keep the nearer only)
  if (du < reach && dv < reach) { if (du < dv) sv = v; else su = u; }
  u = su; v = sv;
  return [u * c - v * s, u * s + v * c];
}

function cross(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, dx: number, dy: number): boolean {
  const d1 = (dx - cx) * (ay - cy) - (dy - cy) * (ax - cx), d2 = (dx - cx) * (by - cy) - (dy - cy) * (bx - cx);
  const d3 = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax), d4 = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

function inside(r: Ring, x: number, y: number): boolean {
  let o = false;
  for (let i = 0, n = r.length / 2, j = n - 1; i < n; j = i++) {
    const xi = r[2 * i], yi = r[2 * i + 1], xj = r[2 * j], yj = r[2 * j + 1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) o = !o;
  }
  return o;
}

/** what is wrong with a shape the kernels could not build (null: nothing): too few corners, too small, a ring that
 *  crosses itself or another, a courtyard outside the outer ring */
export function fault(s: Shape): string | null {
  if (!s.length || s[0].length < 6) return 'An outline needs 3 corners at least';
  if (s[0].length / 2 > 200) return 'An outline of more than 200 corners';
  if (area(s[0]) < 4) return area(s[0]) < 0 ? 'The outline would turn inside out' : 'The outline would be under 4 m²';
  for (const r of s) for (let i = 0, n = r.length / 2; i < n; i++) {
    const j = (i + 1) % n;
    if (Math.hypot(r[2 * j] - r[2 * i], r[2 * j + 1] - r[2 * i + 1]) < 0.05) return 'Two corners would be on one spot (delete one instead)';
  }
  const all = s.flatMap((r, k) => {
    const n = r.length / 2, e: [number, number, number, number, number, number][] = [];
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; e.push([r[2 * i], r[2 * i + 1], r[2 * j], r[2 * j + 1], k, i]); }
    return e;
  });
  for (let a = 0; a < all.length; a++) for (let b = a + 1; b < all.length; b++) {
    const A = all[a], B = all[b];
    if (cross(A[0], A[1], A[2], A[3], B[0], B[1], B[2], B[3])) return A[4] === B[4] ? 'The outline would cross itself' : 'A courtyard would cross the walls';
  }
  for (let k = 1; k < s.length; k++) {
    if (s[k].length < 6) return 'A courtyard needs 3 corners at least';
    if (!inside(s[0], s[k][0], s[k][1])) return 'A courtyard would be outside the building';
    if (-area(s[k]) < 2) return area(s[k]) > 0 ? 'A courtyard would turn inside out' : 'A courtyard would be under 2 m²';
  }
  return null;
}

/** a courtyard put in the middle of the outer ring's box, a third of it each way (null: no room for one) */
export function withCourtyard(s: Shape): Shape | null {
  const b = boxOf(s[0]), t = Math.max(WING, Math.min(b.w, b.d) / 3);
  if (b.w - 2 * t < COURT || b.d - 2 * t < COURT) return null;
  const iw = b.w / 2 - t, id = b.d / 2 - t;
  const next = tidy([...s, fromBox(b, [-iw, -id, -iw, id, iw, id, iw, -id])]);
  return fault(next) ? null : next;
}
