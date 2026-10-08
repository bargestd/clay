// Outline operations for authored buildings: clean, offset and round a footprint ring, split it into facade runs
// (stretches between sharp corners) and resample a run by arc length so a curved facade is faceted at the real panel
// size. Rings are local metres (x east, y north), outer rings counter-clockwise.

export type V2 = [number, number];

export function signedArea(r: V2[]): number {
  let a = 0;
  for (let i = 0, n = r.length; i < n; i++) {
    const p = r[i], q = r[(i + 1) % n];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
}

/** Drops repeated points and points on a straight line (turn under ~0.6°), keeps the ring counter-clockwise. */
export function cleanRing(r: V2[]): V2[] {
  let out: V2[] = [];
  for (const p of r) {
    const q = out[out.length - 1];
    if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.02) out.push([p[0], p[1]]);
  }
  if (out.length > 1 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) <= 0.02) out.pop();
  let changed = true;
  while (changed && out.length > 3) {
    changed = false;
    for (let i = 0; i < out.length && out.length > 3; i++) {
      const a = out[(i + out.length - 1) % out.length], b = out[i], c = out[(i + 1) % out.length];
      if (Math.abs(turn(a, b, c)) < 0.01) { out.splice(i, 1); changed = true; i--; }
    }
  }
  if (signedArea(out) < 0) out = out.reverse();
  return out;
}

/** Signed turn angle at b (radians, positive = left = convex on a counter-clockwise ring). */
export function turn(a: V2, b: V2, c: V2): number {
  const ux = b[0] - a[0], uy = b[1] - a[1], vx = c[0] - b[0], vy = c[1] - b[1];
  return Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
}

/** Miter offset; d > 0 grows the ring outwards. Miters are clamped at 3 d. */
export function offsetRing(r: V2[], d: number): V2[] {
  if (Math.abs(d) < 1e-6) return r.map((p) => [p[0], p[1]] as V2);
  const n = r.length, out: V2[] = [];
  for (let i = 0; i < n; i++) {
    const a = r[(i + n - 1) % n], b = r[i], c = r[(i + 1) % n];
    const n1 = outward(a, b), n2 = outward(b, c);
    let mx = n1[0] + n2[0], my = n1[1] + n2[1];
    const ml = Math.hypot(mx, my);
    if (ml < 1e-6) { mx = n1[0]; my = n1[1]; } else { mx /= ml; my /= ml; }
    const cosh = Math.max(mx * n1[0] + my * n1[1], 1 / 3);
    out.push([b[0] + mx * d / cosh, b[1] + my * d / cosh]);
  }
  return out;
}

/** Outward unit normal of edge a->b on a counter-clockwise ring (to the right of travel). */
export function outward(a: V2, b: V2): V2 {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
  return [dy / l, -dx / l];
}

/** Rounds every corner turning more than `minTurn` with an arc of `radius` (shrunk to fit short edges). */
export function roundRing(r: V2[], radius: number, minTurn = 0.5): V2[] {
  if (radius <= 0) return r;
  const n = r.length, out: V2[] = [];
  for (let i = 0; i < n; i++) {
    const a = r[(i + n - 1) % n], b = r[i], c = r[(i + 1) % n];
    const t = turn(a, b, c);
    if (Math.abs(t) < minTurn) { out.push([b[0], b[1]]); continue; }
    const la = Math.hypot(b[0] - a[0], b[1] - a[1]), lc = Math.hypot(c[0] - b[0], c[1] - b[1]);
    let tl = radius * Math.tan(Math.abs(t) / 2);
    tl = Math.min(tl, 0.45 * la, 0.45 * lc);
    const rr = tl / Math.tan(Math.abs(t) / 2);
    const ua: V2 = [(a[0] - b[0]) / la, (a[1] - b[1]) / la], uc: V2 = [(c[0] - b[0]) / lc, (c[1] - b[1]) / lc];
    const p0: V2 = [b[0] + ua[0] * tl, b[1] + ua[1] * tl];
    // arc centre: from p0 perpendicular to the incoming edge, towards the inside of the turn
    const din: V2 = [-ua[0], -ua[1]];
    const side = Math.sign(t);
    const nrm: V2 = [-din[1] * side, din[0] * side];
    const cx = p0[0] + nrm[0] * rr, cy = p0[1] + nrm[1] * rr;
    const a0 = Math.atan2(p0[1] - cy, p0[0] - cx);
    const steps = Math.max(2, Math.ceil(Math.abs(t) / (Math.PI / 16)));
    for (let k = 0; k <= steps; k++) {
      const ang = a0 + (t * k) / steps;
      out.push([cx + Math.cos(ang) * rr, cy + Math.sin(ang) * rr]);
    }
    void uc;
  }
  return out;
}

export interface Run {
  /** points from one corner to the next (inclusive); a closed run repeats its first point at the end */
  pts: V2[];
  /** cumulative arc length at each point */
  cum: number[];
  len: number;
  closed: boolean;
  /** length-weighted mean outward normal (short when the run wraps around) */
  normal: V2;
  /** index of the footprint vertex the run starts at */
  start: number;
  /** turn (radians, + convex) at the corner where the run starts and where it ends; 0 for closed runs */
  turnIn: number;
  turnOut: number;
}

/** Splits a counter-clockwise ring into runs at corners turning more than `cornerDeg` either way. */
export function splitRuns(r: V2[], cornerDeg = 25): Run[] {
  const n = r.length;
  const lim = (cornerDeg * Math.PI) / 180;
  const corners: number[] = [];
  for (let i = 0; i < n; i++) {
    if (Math.abs(turn(r[(i + n - 1) % n], r[i], r[(i + 1) % n])) > lim) corners.push(i);
  }
  const runs: Run[] = [];
  if (corners.length === 0) {
    runs.push(makeRun([...r, r[0]], true, 0, 0, 0));
    return runs;
  }
  for (let k = 0; k < corners.length; k++) {
    const i0 = corners[k], i1 = corners[(k + 1) % corners.length];
    const pts: V2[] = [];
    let i = i0;
    for (;;) {
      pts.push(r[i]);
      if (i === i1 && pts.length > 1) break;
      i = (i + 1) % n;
      if (pts.length > n + 1) break;
    }
    const tIn = turn(r[(i0 + n - 1) % n], r[i0], r[(i0 + 1) % n]), tOut = turn(r[(i1 + n - 1) % n], r[i1], r[(i1 + 1) % n]);
    runs.push(makeRun(pts, false, i0, tIn, tOut));
  }
  return runs;
}

function makeRun(pts: V2[], closed: boolean, start: number, turnIn: number, turnOut: number): Run {
  const cum = [0];
  let nx = 0, ny = 0;
  for (let i = 1; i < pts.length; i++) {
    const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    cum.push(cum[i - 1] + l);
    const o = outward(pts[i - 1], pts[i]);
    nx += o[0] * l; ny += o[1] * l;
  }
  const len = cum[cum.length - 1];
  return { pts, cum, len, closed, normal: [nx / (len || 1), ny / (len || 1)], start, turnIn, turnOut };
}

/** Point at arc length s along a run. */
export function at(run: Run, s: number): V2 {
  const { pts, cum } = run;
  if (s <= 0) return pts[0];
  if (s >= run.len) return pts[pts.length - 1];
  let lo = 0, hi = cum.length - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (cum[m] <= s) lo = m; else hi = m;
  }
  const t = (s - cum[lo]) / (cum[hi] - cum[lo] || 1);
  return [pts[lo][0] + (pts[hi][0] - pts[lo][0]) * t, pts[lo][1] + (pts[hi][1] - pts[lo][1]) * t];
}

/** `n` equal bays along a run: n + 1 points (chords between them are the facade panels). */
export function resample(run: Run, n: number): V2[] {
  const out: V2[] = [];
  for (let k = 0; k <= n; k++) out.push(at(run, (run.len * k) / n));
  return out;
}

/** Bearing of an outward normal in degrees clockwise from north. */
export function bearing(n: V2): number {
  return ((Math.atan2(n[0], n[1]) * 180) / Math.PI + 360) % 360;
}

/** Direction of the longest straight stretch (radians from east), for plant rooms and other axis-aligned parts. */
export function mainAxis(r: V2[]): number {
  let best = 0, ang = 0;
  for (let i = 0, n = r.length; i < n; i++) {
    const a = r[i], b = r[(i + 1) % n];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l > best) { best = l; ang = Math.atan2(b[1] - a[1], b[0] - a[0]); }
  }
  return ang;
}

export function centroid(r: V2[]): V2 {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0, n = r.length; i < n; i++) {
    const p = r[i], q = r[(i + 1) % n];
    const c = p[0] * q[1] - q[0] * p[1];
    a += c; cx += (p[0] + q[0]) * c; cy += (p[1] + q[1]) * c;
  }
  if (Math.abs(a) < 1e-9) return r[0];
  return [cx / (3 * a), cy / (3 * a)];
}
