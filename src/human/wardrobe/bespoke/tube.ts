// Bespoke's tube (ADR-0029, P1.2): a ring is the body's section in a plane taken as its convex hull, grown by a
// clearance and by its width and depth ease, clipped where two tubes meet, and resampled to a count of points with its
// meridians (the seams) on fixed indices. A tube is a run of such rings. A hull bridges the hollows (the small of the
// back, under the bust, between the buttocks) the way cloth does.

import { add, dot, mul, sub, type V3 } from './body';

export type V2 = [number, number];

/** a plane at o with in-plane axes a and b (unit, orthogonal) */
export interface Frame { o: V3; a: V3; b: V3 }
export const to2 = (f: Frame, p: V3): V2 => { const d = sub(p, f.o); return [dot(d, f.a), dot(d, f.b)]; };
export const to3 = (f: Frame, q: V2): V3 => add(f.o, add(mul(f.a, q[0]), mul(f.b, q[1])));

/** the convex hull, counter-clockwise (Andrew's monotone chain) */
export function hull2(pts: V2[]): V2[] {
  const p = [...pts].sort((u, v) => u[0] - v[0] || u[1] - v[1]);
  if (p.length < 3) return p;
  const turn = (o: V2, a: V2, b: V2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo: V2[] = [], hi: V2[] = [];
  for (const q of p) { while (lo.length >= 2 && turn(lo[lo.length - 2], lo[lo.length - 1], q) <= 1e-12) lo.pop(); lo.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (hi.length >= 2 && turn(hi[hi.length - 2], hi[hi.length - 1], q) <= 1e-12) hi.pop(); hi.push(q); }
  lo.pop(); hi.pop();
  return lo.concat(hi);
}

/** a counter-clockwise convex polygon grown outward by d (each corner along its edges' bisector, its spike capped) */
export function offset2(poly: V2[], d: number): V2[] {
  const n = poly.length;
  if (n < 3 || d === 0) return poly.map((q) => [q[0], q[1]]);
  const nrm = (a: V2, b: V2): V2 => { const x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y) || 1; return [y / l, -x / l]; };
  return poly.map((q, i) => {
    const n1 = nrm(poly[(i - 1 + n) % n], q), n2 = nrm(q, poly[(i + 1) % n]);
    const c = 1 + n1[0] * n2[0] + n1[1] * n2[1];
    const m: V2 = [n1[0] + n2[0], n1[1] + n2[1]];
    const k = c > 0.6 ? d / c : d / Math.max(1e-9, Math.hypot(m[0], m[1]));
    return [q[0] + m[0] * k, q[1] + m[1] * k];
  });
}

/** a convex polygon's corners rounded to radius r, still holding it: shrunk by r (mitred), grown by r round each corner
 *  (an arc every 10° at most), then scaled about c until it holds every point of the polygon again (rounded in place,
 *  the corner came in inside the clearance, and the sheet's push-out stood it out again sharper) */
export function rounded2(poly: V2[], r: number, c: V2): V2[] {
  const nrm = (a: V2, b: V2): V2 => { const x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y) || 1; return [y / l, -x / l]; };
  // (shrunk as its edges' half-planes moved in by r meet, not each corner along its bisector: mitred, a hull's short
  // edges by a sharp turn crossed over each other, the rounded loop turned back on itself there and the ring scaled up
  // to hold the polygon from it came out 3 cm wide of the leg all round: a knee-length pair's hem on a sex 0.5 adult,
  // whose knee turned 41°, Kobina's beach shorts, 27 Nov)
  const P = hull2(poly);
  let inner = P;
  for (let i = 0; i < P.length && inner.length >= 3; i++) {
    const a = P[i], m = nrm(a, P[(i + 1) % P.length]);
    const side = (q: V2) => (q[0] - a[0]) * m[0] + (q[1] - a[1]) * m[1] + r;
    const kept: V2[] = [];
    for (let j = 0; j < inner.length; j++) {
      const p = inner[j], q = inner[(j + 1) % inner.length], sp = side(p), sq = side(q);
      if (sp <= 0) kept.push(p);
      if ((sp <= 0) !== (sq <= 0)) { const t = sp / (sp - sq); kept.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
    }
    // (the points the cut put on top of each other dropped: an edge of no length has no normal)
    inner = kept.filter((q, j) => { const p = kept[(j - 1 + kept.length) % kept.length]; return kept.length < 2 || Math.hypot(q[0] - p[0], q[1] - p[1]) > 1e-7; });
  }
  // (thinner than 2r somewhere: left as it was)
  if (inner.length < 3) return poly.map((q) => [q[0], q[1]]);
  const n = inner.length, out: V2[] = [];
  for (let i = 0; i < n; i++) {
    const q = inner[i], n1 = nrm(inner[(i - 1 + n) % n], q), n2 = nrm(q, inner[(i + 1) % n]);
    const a1 = Math.atan2(n1[1], n1[0]);
    let da = Math.atan2(n2[1], n2[0]) - a1;
    while (da > Math.PI) da -= 2 * Math.PI;
    while (da < -Math.PI) da += 2 * Math.PI;
    const k = Math.max(1, Math.ceil(Math.abs(da) / (Math.PI / 18)));
    for (let j = 0; j <= k; j++) { const a = a1 + (da * j) / k; out.push([q[0] + r * Math.cos(a), q[1] + r * Math.sin(a)]); }
  }
  // the scale: each point of the polygon against where the ray to it from c leaves the rounded one
  let grow = 1;
  for (const p of poly) {
    const d: V2 = [p[0] - c[0], p[1] - c[1]], dl = Math.hypot(d[0], d[1]);
    if (dl < 1e-9) continue;
    let best = Infinity;
    for (let i = 0; i < out.length; i++) {
      const a = out[i], b = out[(i + 1) % out.length], e: V2 = [b[0] - a[0], b[1] - a[1]];
      const den = d[0] * e[1] - d[1] * e[0];
      if (Math.abs(den) < 1e-12) continue;
      const w: V2 = [a[0] - c[0], a[1] - c[1]];
      const t = (w[0] * e[1] - w[1] * e[0]) / den, u = (w[0] * d[1] - w[1] * d[0]) / den;
      if (t > 0 && u >= -1e-9 && u <= 1 + 1e-9) best = Math.min(best, t);
    }
    if (Number.isFinite(best)) grow = Math.max(grow, 1 / best);
  }
  return out.map((q) => [c[0] + (q[0] - c[0]) * grow, c[1] + (q[1] - c[1]) * grow]);
}

/** the sharpest turn of a closed loop, in degrees */
export function sharpest(pts: V3[]): number {
  let worst = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[(i - 1 + pts.length) % pts.length], q = pts[i], r = pts[(i + 1) % pts.length];
    const a = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], b = [r[0] - q[0], r[1] - q[1], r[2] - q[2]];
    const c = (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / Math.max(1e-12, Math.hypot(...a) * Math.hypot(...b));
    worst = Math.max(worst, (Math.acos(Math.max(-1, Math.min(1, c))) * 180) / Math.PI);
  }
  return worst;
}

export function extents(poly: V2[]): { lo: V2; hi: V2 } {
  const lo: V2 = [Infinity, Infinity], hi: V2 = [-Infinity, -Infinity];
  for (const q of poly) { lo[0] = Math.min(lo[0], q[0]); lo[1] = Math.min(lo[1], q[1]); hi[0] = Math.max(hi[0], q[0]); hi[1] = Math.max(hi[1], q[1]); }
  return { lo, hi };
}

/** grown by `ea` on each side along a and `eb` along b, about c: the ring's width and depth ease */
export function ease2(poly: V2[], c: V2, ea: number, eb: number): V2[] {
  const { lo, hi } = extents(poly);
  const ha = Math.max(1e-4, Math.max(hi[0] - c[0], c[0] - lo[0])), hb = Math.max(1e-4, Math.max(hi[1] - c[1], c[1] - lo[1]));
  const sa = 1 + ea / ha, sb = 1 + eb / hb;
  return poly.map((q) => [c[0] + (q[0] - c[0]) * sa, c[1] + (q[1] - c[1]) * sb]);
}

/** scaled about c to at least the half-extents `ha` (along a) and `hb` (along b) */
export function atLeast2(poly: V2[], c: V2, ha: number, hb: number): V2[] {
  const { lo, hi } = extents(poly);
  const a = Math.max(1e-4, (hi[0] - lo[0]) / 2), b = Math.max(1e-4, (hi[1] - lo[1]) / 2);
  const sa = Math.max(1, ha / a), sb = Math.max(1, hb / b);
  return poly.map((q) => [c[0] + (q[0] - c[0]) * sa, c[1] + (q[1] - c[1]) * sb]);
}

/** the part where k[0]·a + k[1]·b + k[2] ≥ 0 (Sutherland–Hodgman; convex in, convex out) */
export function clip2(poly: V2[], k: [number, number, number]): V2[] {
  const f = (q: V2) => k[0] * q[0] + k[1] * q[1] + k[2];
  const out: V2[] = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length], fp = f(p), fq = f(q);
    if (fp >= 0) out.push(p);
    if ((fp >= 0) !== (fq >= 0)) { const s = fp / (fp - fq); out.push([p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s]); }
  }
  return out;
}

/** the arc length round the polygon (counter-clockwise from its first corner) where the ray from c at angle φ leaves it */
function rayArc(poly: V2[], cum: number[], c: V2, phi: number): number {
  const dx = Math.cos(phi), dy = Math.sin(phi);
  let best = -1, bt = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length];
    const ex = q[0] - p[0], ey = q[1] - p[1];
    const den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-14) continue;
    const t = ((p[0] - c[0]) * ey - (p[1] - c[1]) * ex) / den, s = ((p[0] - c[0]) * dy - (p[1] - c[1]) * dx) / den;
    if (t > 0 && s >= -1e-9 && s <= 1 + 1e-9 && t < bt) { bt = t; best = cum[i] + Math.max(0, Math.min(1, s)) * (cum[i + 1] - cum[i]); }
  }
  if (best < 0) throw new Error('a ring missed its meridian (its centre is outside it)');
  return best;
}

/**
 * The polygon (counter-clockwise) resampled: the meridians' rays from c, in the order the ring runs (`dir` +1
 * counter-clockwise, −1 clockwise), each on its own index, and counts[m] points from meridian m to the next, spaced
 * evenly by arc length.
 */
export function resample(poly: V2[], c: V2, meridians: number[], counts: number[], dir: 1 | -1): V2[] {
  const cum = [0];
  for (let i = 0; i < poly.length; i++) cum.push(cum[i] + Math.hypot(poly[(i + 1) % poly.length][0] - poly[i][0], poly[(i + 1) % poly.length][1] - poly[i][1]));
  const L = cum[poly.length];
  const at = (s: number): V2 => {
    s = ((s % L) + L) % L;
    let lo = 0, hi = poly.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (cum[m] <= s) lo = m; else hi = m - 1; }
    const p = poly[lo], q = poly[(lo + 1) % poly.length], f = (s - cum[lo]) / Math.max(1e-12, cum[lo + 1] - cum[lo]);
    return [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f];
  };
  const m = meridians.map((phi) => rayArc(poly, cum, c, phi));
  const out: V2[] = [];
  for (let i = 0; i < m.length; i++) {
    const s0 = m[i], s1 = m[(i + 1) % m.length];
    let span = dir > 0 ? s1 - s0 : s0 - s1;
    span = ((span % L) + L) % L;
    if (m.length === 1) span = L;
    for (let k = 0; k < counts[i]; k++) out.push(at(s0 + dir * span * (k / counts[i])));
  }
  return out;
}

/** a ring made from a section: hull, clearance, ease, an optional clip, resampled; in the frame's plane */
export interface RingSpec {
  /** the clearance off the skin, m */
  clear: number;
  /** the ease added on each side along a and along b, m */
  ea: number;
  eb: number;
  /** the centre the ease, the meridians and the clip are measured from; the hull's box centre when missing */
  centre?: V2;
  /** the centre's a fixed (0 for a ring round the body's middle: its meridians on the midline), its b the box's */
  centreA?: number;
  /** the width's ease grown from the hull's low side along a ('lo': all of it on the high side, a sleeve's underside
   *  kept by the arm; a number 0–1, that share of it) instead of from the centre */
  easeFrom?: 'lo' | number;
  /** how much of the ring's low side along b is held back where its hull's was (0–1: the half below the centre scaled
   *  back towards it, the high side left where the ease put it): a trouser leg's back kept by the calf, which a squat
   *  folds against the thigh */
  holdB?: number;
  /** the same on the high side along b (a bodice's front held nearer the chest, its depth's ease kept behind) */
  holdHiB?: number;
  /** the ring's corners rounded to this radius after its ease and holds (rounded2): a hem's that turned too sharply */
  round?: number;
  /** half-extents the ring is grown to at least (a straight cut, a straight or wide leg) */
  atLeast?: [number, number];
  clip?: [number, number, number];
  /** grown about its centre by 1/cos(π/n) before it is resampled to n points: their polygon round its outline, not
   *  inside it (a coarse level's square, whose sides' middles stood inside the arm) */
  around?: number;
  meridians: number[];
  counts: number[];
  dir: 1 | -1;
}

export function ring(f: Frame, pts: V3[], s: RingSpec): { pts: V3[]; half: [number, number]; centre: V2 } {
  if (pts.length < 3) throw new Error('a ring with no section (the plane missed the body)');
  let h = hull2(pts.map((p) => to2(f, p)));
  h = offset2(h, s.clear);
  const box = extents(h);
  const c: V2 = s.centre ?? [s.centreA ?? (box.lo[0] + box.hi[0]) / 2, (box.lo[1] + box.hi[1]) / 2];
  // (a number: that share of the width's ease grown from the low side, the rest about the centre)
  const lo = s.easeFrom === 'lo' ? 1 : (s.easeFrom ?? 0);
  h = lo > 0 ? ease2(h, [c[0] + lo * (box.lo[0] - c[0]), c[1]], (1 + lo) * s.ea, s.eb) : ease2(h, c, s.ea, s.eb);
  if (s.atLeast) h = atLeast2(h, c, s.atLeast[0], s.atLeast[1]);
  if (s.holdB) {
    const lo = extents(h).lo[1], to = lo + s.holdB * Math.max(0, box.lo[1] - lo);
    const k = (c[1] - to) / Math.max(1e-6, c[1] - lo);
    h = h.map((q) => (q[1] < c[1] ? [q[0], c[1] + (q[1] - c[1]) * k] : q) as V2);
  }
  if (s.holdHiB) {
    const hi = extents(h).hi[1], to = hi - s.holdHiB * Math.max(0, hi - box.hi[1]);
    const k = (to - c[1]) / Math.max(1e-6, hi - c[1]);
    h = h.map((q) => (q[1] > c[1] ? [q[0], c[1] + (q[1] - c[1]) * k] : q) as V2);
  }
  // (rounded last: before the back was held in, the corner its hold made at each side stayed)
  if (s.round) h = rounded2(h, s.round, c);
  const e = extents(h);
  const half: [number, number] = [(e.hi[0] - e.lo[0]) / 2, (e.hi[1] - e.lo[1]) / 2];
  if (s.clip) h = clip2(h, s.clip);
  if (s.around) { const k = 1 / Math.cos(Math.PI / s.around); h = h.map((q) => [c[0] + (q[0] - c[0]) * k, c[1] + (q[1] - c[1]) * k] as V2); }
  const r = resample(h, c, s.meridians, s.counts, s.dir);
  return { pts: r.map((q) => to3(f, q)), half, centre: c };
}

/** a Coons patch over four boundary curves: bottom B and top T (P points each, left to right), left L and right R (K+1
 *  points each, bottom to top); the grid's rows bottom to top. The ruled surface from B to T, and each side's departure
 *  from it carried in by (1 − s)^fall from the left and s^fall from the right (fall 1: Coons' own, the sides' bow carried
 *  to the middle at half its size each; more, the bow kept near its side) */
export function coons(B: V3[], T: V3[], L: V3[], R: V3[], fall = 1): V3[][] {
  const P = B.length, K = L.length - 1;
  const g: V3[][] = [];
  for (let k = 0; k <= K; k++) {
    const t = k / K, row: V3[] = [];
    for (let j = 0; j < P; j++) {
      const s = j / (P - 1), f0 = (1 - s) ** fall, f1 = s ** fall;
      const p: V3 = [0, 0, 0];
      for (let c = 0; c < 3; c++) {
        const ruled = (1 - t) * B[j][c] + t * T[j][c];
        const l = L[k][c] - ((1 - t) * B[0][c] + t * T[0][c]), r = R[k][c] - ((1 - t) * B[P - 1][c] + t * T[P - 1][c]);
        p[c] = ruled + f0 * l + f1 * r;
      }
      row.push(p);
    }
    g.push(row);
  }
  return g;
}

/** a polyline resampled to n segments (n + 1 points) evenly by arc length */
export function polyline(pts: V3[], n: number): V3[] {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]));
  const L = cum[cum.length - 1], out: V3[] = [];
  let i = 0;
  for (let k = 0; k <= n; k++) {
    const s = (L * k) / n;
    while (i < pts.length - 2 && cum[i + 1] < s) i++;
    const f = (s - cum[i]) / Math.max(1e-12, cum[i + 1] - cum[i]);
    out.push([pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f, pts[i][2] + (pts[i + 1][2] - pts[i][2]) * f]);
  }
  return out;
}

export const arcLength = (pts: V3[]) => { let s = 0; for (let i = 1; i < pts.length; i++) s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]); return s; };
