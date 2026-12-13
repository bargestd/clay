// Bespoke's shell (ADR-0029, P4.1): a skin-tight garment as a region of the body's own surface. Its outline is curves
// between landmarks drawn on the skin in a map of it (the torso seen from its axis, each height's section a ray out
// from its middle per angle), and the garment is that region of the map: columns up the body at angles round it, each
// from its bottom curve to its top curve, every point where its ray leaves the skin. So its edges run along the curves
// through whatever triangles they cross (never a zigzag along the mesh's edges), and it is lifted off the skin as the
// base layer is: along the skin's smoothed normal by its clearance, then kept off by the sheet's push-out, which only
// ever moves a point outward. What the map can't see (under the crotch, over the shoulders) is laid on the skin along
// its own line: a gusset's rows across the midline's lower hull, a strap along the hull of the shoulder's profile.
//
// The bra (cups, band, centre gore and straps; a bikini's triangle cups on a string band) and the brief (its rise and
// its leg's height; a bikini's narrower back) are made here; both are adult-only shapes (registry adultOnly.shapes).

import { add, Body, cross, dot, len, mul, sub, unit, type V3 } from './body';
import { hull2, polyline, type V2 } from './tube';
import { Sheet } from './mesh';

const PI = Math.PI;
const UP: V3 = [0, 1, 0];
type Params = Record<string, string | number>;

/** a shell's clearance and thickness (m): the base layer's lift (contract.json baseLayer.offset 1.8 mm) and a knit's */
export const SHELL_CLEAR = 0.002, SHELL_THICK = 0.0015, SHELL_OUT = SHELL_CLEAR + SHELL_THICK;

/** a bra's straps: their feet in from the bust's apex in front and behind (m, an adult's), and how much further off
 *  the skin than the shell they stand between their feet (a strap in tension) */
export const STRAP_IN = { front: 0.015, back: 0.027 };
export const STRAP_LIFT = 0.003;

/** the cleft between the buttocks as a brief bridges it: the hollow's half width (m, an adult's), the angles each side
 *  of the back's middle it is looked for in, and how far at most the cloth is lifted over it (m). Followed into the
 *  cleft, the cloth crossed inside the cheeks beside it and they showed through; bridged whole, the cloth stood over the
 *  hollow on anchors 1–2 cm off the cage, and the thin woman's fit strained it past 0.5 over 0.7 % of a bikini's area
 *  (0.90 % in all, the gate 0.5 %); lifted at most 6 mm, the cloth lies in a shallow crease, no cheek shows through and
 *  the strain is 0.23 % */
export const BRIEF_BRIDGE = { half: 0.025, angles: 0.6, lift: 0.006 };
/** a brief's gusset at its narrowest where the thighs close in (m, an adult's, a side) */
export const GUSSET_LEAST = 0.006;

/** the map's angles a section (0.5°) */
const NA = 720;

/** the skin of `regions` between two heights seen from the torso's axis: each section's distance out along the ray at
 *  each angle (θ = atan2(z, x): 0 the body's left, π/2 its front), the first crossing out from the section's middle */
export class Radial {
  readonly y0: number;
  readonly dy: number;
  /** each section's middle (x, z) */
  private c: [number, number][] = [];
  /** each section's NA distances (NaN: no skin there) */
  private r: Float64Array[] = [];

  /** `bridge`: a hollow narrower than twice `half` across (m), within `angles` of θ `at`, is bridged, as the base
   *  layer's outward smoothing does (a closing of each section's distances round it), the cloth lifted over it at most
   *  `lift` (a brief over the cleft between the buttocks) */
  constructor(readonly B: Body, regions: Set<number>, y0: number, y1: number, dy = 0.004, bridge?: { half: number; at: number; angles: number; lift: number }) {
    this.y0 = y0; this.dy = dy;
    const n = Math.max(1, Math.ceil((y1 - y0) / dy));
    const P = B.pos, T = B.tri;
    // the region's triangles by their height span, so each section looks at those crossing it
    const tris: number[] = [];
    for (let t = 0; t < T.length; t += 3) if (regions.has(B.triRegion[t / 3])) tris.push(t);
    for (let k = 0; k <= n; k++) {
      const y = y0 + k * dy, segs: [number, number, number, number][] = [];
      for (const t of tris) {
        const vs = [T[t], T[t + 1], T[t + 2]], h = vs.map((v) => P[3 * v + 1] - y);
        if ((h[0] > 0 && h[1] > 0 && h[2] > 0) || (h[0] < 0 && h[1] < 0 && h[2] < 0)) continue;
        const pts: [number, number][] = [];
        for (let e = 0; e < 3; e++) {
          const a = vs[e], b = vs[(e + 1) % 3], ha = h[e], hb = h[(e + 1) % 3];
          if ((ha > 0) === (hb > 0) || ha === hb) continue;
          const s = ha / (ha - hb);
          pts.push([P[3 * a] + (P[3 * b] - P[3 * a]) * s, P[3 * a + 2] + (P[3 * b + 2] - P[3 * a + 2]) * s]);
        }
        if (pts.length === 2) segs.push([pts[0][0], pts[0][1], pts[1][0], pts[1][1]]);
      }
      // the middle: halfway between the front and the back on the midline (the mean of the section, where none crosses it)
      let zf = -Infinity, zb = Infinity, sx = 0, sz = 0;
      for (const [ax, az, bx, bz] of segs) {
        sx += ax + bx; sz += az + bz;
        if ((ax > 0) !== (bx > 0)) { const z = az + ((bz - az) * ax) / (ax - bx); zf = Math.max(zf, z); zb = Math.min(zb, z); }
      }
      const cz = Number.isFinite(zf) ? (zf + zb) / 2 : sz / Math.max(1, 2 * segs.length);
      const cx = 0;
      this.c.push([cx, cz]);
      const r = new Float64Array(NA).fill(NaN);
      for (const [ax0, az0, bx0, bz0] of segs) {
        const ax = ax0 - cx, az = az0 - cz, bx = bx0 - cx, bz = bz0 - cz;
        let ta = Math.atan2(az, ax), tb = Math.atan2(bz, bx);
        if (tb < ta) [ta, tb] = [tb, ta];
        // (the shorter way round between its ends)
        const wrap = tb - ta > PI;
        const lo = wrap ? tb : ta, span = wrap ? 2 * PI - (tb - ta) : tb - ta;
        const i0 = Math.ceil((lo * NA) / (2 * PI)), i1 = Math.floor(((lo + span) * NA) / (2 * PI));
        const ex = bx - ax, ez = bz - az;
        for (let i = i0; i <= i1; i++) {
          const th = (2 * PI * i) / NA, dx = Math.cos(th), dz = Math.sin(th);
          const den = dx * ez - dz * ex;
          if (Math.abs(den) < 1e-12) continue;
          const d = (ax * ez - az * ex) / den;
          if (d <= 0) continue;
          const j = ((i % NA) + NA) % NA;
          if (!(r[j] <= d)) r[j] = d;
        }
      }
      if (bridge) {
        let sum = 0, cnt = 0;
        for (const d of r) if (Number.isFinite(d)) { sum += d; cnt++; }
        const k = Math.max(1, Math.round(bridge.half / ((sum / Math.max(1, cnt)) * ((2 * PI) / NA))));
        const win = (src: Float64Array, f: (a: number, b: number) => number) => {
          const out = new Float64Array(NA).fill(NaN);
          for (let i = 0; i < NA; i++) {
            if (!Number.isFinite(src[i])) continue;
            let m = src[i];
            for (let j = -k; j <= k; j++) { const x = src[(i + j + NA) % NA]; if (Number.isFinite(x)) m = f(m, x); }
            out[i] = m;
          }
          return out;
        };
        const closed = win(win(r, Math.max), Math.min);
        for (let i = 0; i < NA; i++) {
          const off = Math.abs(((((2 * PI * i) / NA - bridge.at) % (2 * PI)) + 3 * PI) % (2 * PI) - PI);
          if (off <= bridge.angles && Number.isFinite(closed[i])) r[i] = Math.max(r[i], Math.min(closed[i], r[i] + bridge.lift));
        }
      }
      this.r.push(r);
    }
  }

  /** the map swollen round a point (θ, y) within `reach` (m, round it on the skin): each distance there the most
   *  within `win` of it, across the angles and the sections, so a cloth over it rides a small bump between its points
   *  (a bra's cup over the nipple, which stood 5 mm through it) */
  swell(th: number, y: number, reach: number, win: number): void {
    const k0 = Math.round((y - this.y0) / this.dy), ks = Math.ceil(reach / this.dy), kw = Math.max(1, Math.round(win / this.dy));
    const src = this.r.map((r) => Float64Array.from(r));
    const ia = Math.round((((th / (2 * PI)) * NA) % NA + NA) % NA);
    for (let k = Math.max(0, k0 - ks); k <= Math.min(this.r.length - 1, k0 + ks); k++) {
      const d0 = src[k][ia];
      if (!Number.isFinite(d0)) continue;
      const step = (2 * PI * d0) / NA, ns = Math.ceil(reach / step), nw = Math.max(1, Math.round(win / step));
      for (let i = ia - ns; i <= ia + ns; i++) {
        const j = ((i % NA) + NA) % NA;
        if (!Number.isFinite(src[k][j]) || Math.hypot((i - ia) * step, (k - k0) * this.dy) > reach) continue;
        let m = src[k][j];
        for (let kk = Math.max(0, k - kw); kk <= Math.min(this.r.length - 1, k + kw); kk++) for (let w = -nw; w <= nw; w++) {
          const x = src[kk][(((j + w) % NA) + NA) % NA];
          if (Number.isFinite(x) && Math.hypot(w * step, (kk - k) * this.dy) <= win) m = Math.max(m, x);
        }
        this.r[k][j] = m;
      }
    }
  }

  /** the section's middle (x, z) at height y */
  middle(y: number): [number, number] {
    const fk = Math.min(this.r.length - 1 - 1e-9, Math.max(0, (y - this.y0) / this.dy)), k = Math.floor(fk), u = fk - k, k1 = Math.min(this.r.length - 1, k + 1);
    return [this.c[k][0] + (this.c[k1][0] - this.c[k][0]) * u, this.c[k][1] + (this.c[k1][1] - this.c[k][1]) * u];
  }

  /** where the ray at θ leaves the skin at height y (bilinear between the sections and the angles) */
  at(th: number, y: number): V3 {
    const fk = Math.min(this.r.length - 1 - 1e-9, Math.max(0, (y - this.y0) / this.dy)), k = Math.floor(fk), u = fk - k;
    const fa = ((((th / (2 * PI)) * NA) % NA) + NA) % NA, a = Math.floor(fa), v = fa - a;
    const k1 = Math.min(this.r.length - 1, k + 1), a1 = (a + 1) % NA;
    const rr = (kk: number, aa: number) => this.r[kk][aa];
    let d = (1 - u) * ((1 - v) * rr(k, a) + v * rr(k, a1)) + u * ((1 - v) * rr(k1, a) + v * rr(k1, a1));
    if (!Number.isFinite(d)) {
      // (a gap in the map: the nearest angle each way that has the skin)
      for (let w = 1; w < 12 && !Number.isFinite(d); w++) d = [rr(k, (a + w) % NA), rr(k, (a - w + NA) % NA), rr(k1, (a + w) % NA)].find(Number.isFinite) ?? NaN;
      if (!Number.isFinite(d)) throw new Error(`the shell's map has no skin at ${((th * 180) / PI).toFixed(1)}°, ${y.toFixed(3)} m`);
    }
    const c0 = this.c[k], c1 = this.c[k1], cx = c0[0] + (c1[0] - c0[0]) * u, cz = c0[1] + (c1[1] - c0[1]) * u;
    return [cx + d * Math.cos(th), y, cz + d * Math.sin(th)];
  }

  /** the angle in [lo, hi] at which the skin at height y is at x (bisection: x falls or rises through the span) */
  angleAt(x: number, y: number, lo: number, hi: number): number {
    const f = (t: number) => this.at(t, y)[0] - x;
    let a = lo, b = hi, fa = f(a);
    if ((fa > 0) === (f(b) > 0)) throw new Error(`the shell's map has no skin at x ${x.toFixed(3)} between ${lo.toFixed(2)} and ${hi.toFixed(2)} at ${y.toFixed(3)} m`);
    for (let i = 0; i < 40; i++) {
      const m = (a + b) / 2, fm = f(m);
      if ((fm > 0) === (fa > 0)) { a = m; fa = fm; } else b = m;
    }
    return (a + b) / 2;
  }
}

/** p moved along the skin's smoothed normal to `c` off it (the tangent plane of its nearest vertex, a few rounds) */
function lay(B: Body, p: V3, c: number, zone?: Set<number>): V3 {
  for (let i = 0; i < 4; i++) {
    const h = B.nearest(p, 0.2, zone);
    if (!h || Math.abs(h.d - c) < 2e-4) break;
    const n = B.smoothNormalAt(h.v);
    p = add(p, mul(n, (c - h.d) / Math.max(0.5, dot(n, h.n))));
  }
  return p;
}

const smooth01 = (t: number) => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };

/** the columns' angles round a ring from `knots` (each an angle the ring must have a column at, increasing, the last
 *  the first's turn on): each span between knots `counts[i]` columns when given, else by its length at height `y` */
function columns(R: Radial, knots: number[], y: (th: number) => number, h: number, counts: (number | undefined)[] = []): { th: number[]; at: number[] } {
  const th: number[] = [], at: number[] = [];
  for (let i = 0; i + 1 < knots.length; i++) {
    const a = knots[i], b = knots[i + 1];
    let n = counts[i];
    if (n === undefined) n = Math.max(1, Math.round(spanLength(R, a, b, y) / h));
    at.push(th.length);
    for (let s = 0; s < n; s++) th.push(a + ((b - a) * s) / n);
  }
  at.push(th.length);
  return { th, at };
}

/** a span's length round the map between two angles at the heights `y` gives */
function spanLength(R: Radial, a: number, b: number, y: (th: number) => number): number {
  let L = 0, prev = R.at(a, y(a));
  for (let s = 1; s <= 16; s++) { const t = a + ((b - a) * s) / 16, q = R.at(t, y(t)); L += len(sub(q, prev)); prev = q; }
  return L;
}

/** the ring's grid: K + 1 rows, each column from its bottom curve to its top on the map, lifted to `c` off the skin;
 *  a closed ring (its first id repeated at each row's end) */
function ringGrid(S: Sheet, R: Radial, th: number[], bot: (t: number) => number, top: (t: number) => number, K: number, c: number, zone: Set<number>, ids?: (k: number, j: number) => number | undefined): number[][] {
  const B = R.B, rows: number[][] = [];
  for (let k = 0; k <= K; k++) {
    const row = th.map((t, j) => {
      const own = ids?.(k, j);
      if (own !== undefined) return own;
      const y = bot(t) + ((top(t) - bot(t)) * k) / K;
      const p = R.at(t, y), nv = B.nearest(p, 0.05, zone);
      return S.add(nv ? add(p, mul(B.smoothNormalAt(nv.v), c)) : p, k > 0 && k < K, zone);
    });
    rows.push([...row, row[0]]);
  }
  return rows;
}

/** the bust's apex each side (the torso's most forward point below the armpit on that side) and the fold under it */
export function bust(B: Body): { apex: Record<'L' | 'R', V3>; under: number } {
  const s = B.scale, torso = B.regionId('torso');
  const apex = {} as Record<'L' | 'R', V3>;
  for (const sd of ['L', 'R'] as const) {
    const sg = sd === 'L' ? 1 : -1, ap = B.lm(`armpit.${sd}`);
    let best: V3 | null = null;
    for (let v = 0; v < B.pos.length / 3; v++) {
      if (B.region[v] !== torso) continue;
      const q = B.at(v);
      if (sg * q[0] < 0.03 * s || q[1] > ap[1] - 0.03 * s || q[1] < ap[1] - 0.25 * s) continue;
      if (!best || q[2] > best[2]) best = q;
    }
    if (!best) throw new Error('no bust found on the reference');
    apex[sd] = best;
  }
  // the fold: on the plane through each apex, the height below it where the front stands furthest back (the chest
  // under the bust), searched from 3 to 12 cm under the apex
  const folds = (['L', 'R'] as const).map((sd) => {
    const a = apex[sd], sec = B.section([a[0], 0, 0], [1, 0, 0], B.regionsOf(['torso']), (q) => q[2] > 0 && q[1] < a[1] - 0.025 * s && q[1] > a[1] - 0.12 * s);
    let y = a[1] - 0.07 * s, zMin = Infinity;
    for (let yy = a[1] - 0.03 * s; yy > a[1] - 0.12 * s; yy -= 0.003) {
      let zf = -Infinity;
      for (const q of sec) if (Math.abs(q[1] - yy) < 0.003) zf = Math.max(zf, q[2]);
      if (Number.isFinite(zf) && zf < zMin) { zMin = zf; y = yy; }
    }
    return y;
  });
  return { apex, under: (folds[0] + folds[1]) / 2 };
}

/** a strap from its front feet to its back feet over the shoulder: in the plane through both feet's middles and up, the
 *  upper hull of the body's profile there (it bridges the hollow over the collarbone, as a strap in tension does) */
function strap(S: Sheet, B: Body, front: [number, number], back: [number, number], w: number, h: number, c: number, zone: Set<number>): number[][] {
  const Pf = mul(add(S.P[front[0]], S.P[front[1]]), 0.5), Pb = mul(add(S.P[back[0]], S.P[back[1]]), 0.5);
  const along = sub(Pb, Pf), a = unit([along[0], 0, along[2]]);
  const n = unit(cross(a, UP));
  const yMin = Math.min(Pf[1], Pb[1]) - 0.01;
  const prof = B.section(Pf, n, B.regionsOf(['torso', 'neck']), (q) => q[1] > yMin && len(sub(q, Pf)) < 0.45);
  const to = (q: V3): V2 => [dot(sub(q, Pf), a), q[1] - Pf[1]];
  const fb = to(Pb);
  const hull = hull2([[0, 0], fb, ...prof.map(to).filter((q) => q[0] > -0.02 && q[0] < fb[0] + 0.02)]);
  // the chain from the front foot to the back's over the top
  const i0 = hull.findIndex((q) => q[0] === 0 && q[1] === 0), i1 = hull.findIndex((q) => q[0] === fb[0] && q[1] === fb[1]);
  const walk = (dir: 1 | -1) => { const out: V2[] = []; for (let i = i0; ; i = (i + dir + hull.length) % hull.length) { out.push(hull[i]); if (i === i1) break; } return out; };
  const c1 = walk(1), c2 = walk(-1);
  const chain = Math.max(...c1.map((q) => q[1])) >= Math.max(...c2.map((q) => q[1])) ? c1 : c2;
  const pts3 = chain.map((q) => add(add(Pf, mul(a, q[0])), [0, q[1], 0] as V3));
  const inside = mul(hull.reduce((m, q) => add(m, add(add(Pf, mul(a, q[0])), [0, q[1], 0] as V3)), [0, 0, 0] as V3), 1 / hull.length);
  const L = pts3.reduce((s, q, i) => (i ? s + len(sub(q, pts3[i - 1])) : 0), 0);
  const m = Math.max(3, Math.round(L / h));
  const mid = polyline(pts3, m);
  // which side of the strap is inner (toward the neck): the front feet's order says
  const side = dot(sub(S.P[front[0]], S.P[front[1]]), n) > 0 ? 1 : -1;
  const rows: number[][] = [[front[0], front[1]]];
  for (let i = 1; i < m; i++) {
    const q = mid[i], t = unit(sub(mid[i + 1], mid[i - 1])), out = unit(cross(n, t));
    // (outward: away from the hull's inside)
    const o = dot(out, sub(q, inside)) >= 0 ? out : mul(out, -1);
    const p = lay(B, add(q, mul(o, c)), c, zone);
    rows.push([S.add(add(p, mul(n, (side * w) / 2)), false, zone), S.add(add(p, mul(n, (-side * w) / 2)), false, zone)]);
  }
  rows.push([back[0], back[1]]);
  return rows;
}

/** the bra (P4.2): a closed band round the torso, its hooks at the back's middle; the cups and the centre gore over the
 *  bust up to the straps' feet (a bikini's triangle cups on a string band); the straps over the shoulders down to the
 *  band at the back. Openings: the hem (the band's bottom), the neck (inside the straps), the armholes (outside them) */
export function bra(S: Sheet, B: Body, p: Params, h: number): void {
  const s = B.scale, bikini = p.style === 'bikini', w = Number(p.strap);
  const zone = B.regionsOf(['torso', 'neck']);
  const { apex, under } = bust(B);
  const arm = Math.min(B.lm('armpit.L')[1], B.lm('armpit.R')[1]);
  const xs = (Math.abs(apex.L[0]) + Math.abs(apex.R[0])) / 2, ay = (apex.L[1] + apex.R[1]) / 2;
  // the heights: the band's bottom under the fold, its top behind; the wing's at the side; the straps' feet; the gore
  const yBot = under - (bikini ? 0.012 : 0.022) * s;
  const band = (bikini ? 0.012 : 0.04) * s;
  const ySide = bikini ? yBot + band : Math.min(arm - 0.035 * s, yBot + 0.085 * s);
  const yStrap = Math.min(ay + (bikini ? 0.07 : 0.075) * s, arm - 0.015 * s);
  const yGore = bikini ? yBot + band : Math.min(ay - 0.01 * s, yBot + 0.055 * s);
  const R = new Radial(B, B.regionsOf(['torso']), yBot - 0.01, yStrap + 0.01);
  for (const a of [apex.L, apex.R]) R.swell(Math.atan2(a[2] - R.middle(a[1])[1], a[0] - R.middle(a[1])[0]), a[1], 0.03 * s, 0.01 * s);
  // the knots each side (L the +x side): the straps' feet, front and back; a bikini's cup corners; the gore's flat
  const fx = (sg: number, x: number, y: number) => (sg > 0 ? R.angleAt(x, y, 0.05, PI / 2) : R.angleAt(-x, y, PI / 2, PI - 0.05));
  // (the straps' feet in from the apex, and their backs in from their fronts: STRAP_IN)
  const xt = xs - STRAP_IN.front * s, bxs = xs - STRAP_IN.back * s;
  const bk = (sg: number, x: number) => (sg > 0 ? R.angleAt(x, yBot + band, -PI / 2, -0.05) : R.angleAt(-x, yBot + band, PI + 0.05, 1.5 * PI));
  const K: Record<'L' | 'R', { so: number; si: number; bo: number; bi: number; out?: number; inn?: number; g: number }> = {} as never;
  for (const sd of ['L', 'R'] as const) {
    const sg = sd === 'L' ? 1 : -1;
    K[sd] = {
      so: fx(sg, xt + w / 2, yStrap), si: fx(sg, xt - w / 2, yStrap),
      bo: bk(sg, bxs + w / 2), bi: bk(sg, bxs - w / 2),
      // (a bikini's cup out past the bust's side, within the torso's width there)
      ...(bikini ? { out: fx(sg, Math.min(xs + 0.06 * s, sg * R.at(sg > 0 ? 0 : PI, yBot + band)[0] - 0.02 * s), yBot + band), inn: fx(sg, 0.012 * s, yBot + band) } : {}),
      g: fx(sg, 0.008 * s, yGore),
    };
  }
  // the top curve by angle round from the back's middle (−π/2) to its turn on (3π/2)
  const top = (t: number): number => {
    const u = ((t + PI / 2) % (2 * PI) + 2 * PI) % (2 * PI) - PI / 2;
    // the back (−π/2..0 the left, π..3π/2 the right): the band's top between the straps, the wing rising to the side
    if (u < 0 || u > PI) {
      const sd = u < 0 ? 'L' : 'R', k = K[sd];
      const d = sd === 'L' ? u - k.bo : k.bo - u; // >0 from the strap's outer foot toward the side
      if (d <= 0) return yBot + band;
      const span = sd === 'L' ? -k.bo : k.bo - PI;
      return yBot + band + (ySide - yBot - band) * smooth01(d / span);
    }
    const sd = u < PI / 2 ? 'L' : 'R', k = K[sd], sg = sd === 'L' ? 1 : -1;
    // the front by the angle from the side: v 0 at the side, π/2 at the middle
    const v = sd === 'L' ? u : PI - u, so = sd === 'L' ? k.so : PI - k.so, si = sd === 'L' ? k.si : PI - k.si, g = sd === 'L' ? k.g : PI - k.g;
    void sg;
    if (bikini) {
      const out = sd === 'L' ? k.out! : PI - k.out!, inn = sd === 'L' ? k.inn! : PI - k.inn!;
      if (v <= out || v >= inn) return yBot + band;
      if (v < so) return yBot + band + (yStrap - yBot - band) * ((v - out) / (so - out));
      if (v <= si) return yStrap;
      return yStrap + (yBot + band - yStrap) * ((v - si) / (inn - si));
    }
    if (v < so) return ySide + (yStrap - ySide) * (v / so) ** 2;
    if (v <= si) return yStrap;
    if (v >= g) return yGore;
    return yStrap + (yGore - yStrap) * smooth01((v - si) / (g - si));
  };
  const bot = () => yBot;
  // the columns: knots at the back's middle, the straps' feet, the side seams, a bikini's corners, the gore, the front's middle
  const L = K.L, Rr = K.R;
  const knots = [-PI / 2, L.bi, L.bo, 0, L.so, L.si, ...(bikini ? [L.inn!] : [L.g]), PI / 2, ...(bikini ? [Rr.inn!] : [Rr.g]), Rr.si, Rr.so, PI, Rr.bo, Rr.bi, 1.5 * PI];
  if (bikini) knots.splice(4, 0, L.out!), knots.splice(knots.indexOf(PI), 0, Rr.out!);
  for (let i = 1; i < knots.length; i++) if (!(knots[i] > knots[i - 1])) throw new Error(`the bra's knots are out of order at ${i} (${knots.map((k) => k.toFixed(3)).join(' ')})`);
  // (each strap's foot one span: no column inside it)
  const feet = new Set([L.bi, L.so, Rr.si, Rr.bo]);
  const col = columns(R, knots, top, h, knots.slice(0, -1).map((k) => (feet.has(k) ? 1 : undefined)));
  const maxH = Math.max(...col.th.map((t) => top(t) - yBot));
  const nK = Math.max(2, Math.ceil(maxH / h));
  const rows = ringGrid(S, R, col.th, bot, top, nK, SHELL_OUT, zone);
  const idx = (t: number) => col.at[knots.indexOf(t)];
  const topRow = rows[nK], M = col.th.length;
  // the front's middle is the UV's reference; the hooks' seam at the back's middle
  S.panel('band', rows, idx(PI / 2), 0);
  // the straps
  const stL = strap(S, B, [topRow[idx(L.si)], topRow[idx(L.so)]], [topRow[idx(L.bi)], topRow[idx(L.bo)]], w, h, SHELL_OUT + STRAP_LIFT, zone);
  const stR = strap(S, B, [topRow[idx(Rr.si)], topRow[idx(Rr.so)]], [topRow[idx(Rr.bi)], topRow[idx(Rr.bo)]], w, h, SHELL_OUT + STRAP_LIFT, zone);
  S.panel('strap.L', stL, 0, 1);
  S.panel('strap.R', stR, 0, 2);
  const span = (a: number, b: number) => { const out: number[] = []; for (let j = a; ; j = (j + 1) % M) { out.push(topRow[j]); if (j === b) break; } return out; };
  S.opening('hem', rows[0].slice(0, M));
  // neck: the front from the left strap's inner foot to the right's, up the right strap's inner side, the back between
  // the straps' inner feet round the back's middle, down the left strap's inner side
  S.opening('neck', [...span(idx(L.si), idx(Rr.si)), ...stR.slice(1, -1).map((r) => r[0]), ...span(idx(Rr.bi), idx(L.bi)), ...stL.slice(1, -1).map((r) => r[0]).reverse()]);
  S.opening('armhole.L', [...span(idx(L.bo), idx(L.so)), ...stL.slice(1, -1).map((r) => r[1])]);
  S.opening('armhole.R', [...span(idx(Rr.so), idx(Rr.bo)), ...stR.slice(1, -1).map((r) => r[1]).reverse()]);
}

/** the brief (P4.2): round the pelvis from its waist (by the rise) to the leg lines, which run from the hip's side (by
 *  the leg's height) round to the gusset's corners; the gusset under the crotch on the midline's lower hull. A bikini's
 *  back is narrower. Openings: the waist and each leg */
export function brief(S: Sheet, B: Body, p: Params, h: number, atDrop: (d: number) => number, crotch: V3): void {
  const s = B.scale, bikini = p.style === 'bikini';
  const zone = B.regionsOf(['torso', 'thigh.L', 'thigh.R']);
  // (the rise as a share of the waist's height over the crotch: a low rise some 10 cm under an adult woman's waist, on
  // the hip bones; at 15 cm a bikini's strings sat over the hip's joint, all of them its waistband (hips and spine
  // alone, the category's rule), and a squat folded the skin out through 2.6 % of them)
  const yW = atDrop(({ high: 0.1, mid: 0.25, low: 0.4 } as Record<string, number>)[p.rise as string]);
  // (the gusset's back edge: a brief's down by the buttocks' fold, the back covering them; at 6 cm over the crotch the
  // gusset's last span climbed them, cut through their underside and they showed through it. A bikini's is higher)
  const yGf = crotch[1] + 0.045 * s, yGb = crotch[1] + (bikini ? 0.06 : 0.02) * s;
  // the leg's top at the side: a full cut's over the hip's crease, a high cut's near the waist, a bikini's strings
  const ySide = bikini ? yW - 0.025 * s : Math.min(yW - 0.025 * s, crotch[1] + (p.leg === 'high' ? 0.16 : 0.11) * s);
  // the gusset's half-widths: at its front corners, at its narrowest, at its back corners (1.6 cm a side at its
  // narrowest: at 2.2 its sides reached the thighs' junction, whose cage on the thin woman stands 1.1 cm further out a
  // side, and her fit carried them out with it, the gusset 4.2 cm across made 6.6, strained 2.1)
  const gf = 0.05 * s, gb = (bikini ? 0.035 : 0.06) * s, gMin = 0.016 * s;
  const R = new Radial(B, zone, Math.min(yGf, yGb) - 0.01, yW + 0.01, 0.004, { half: BRIEF_BRIDGE.half * s, at: -PI / 2, angles: BRIEF_BRIDGE.angles, lift: BRIEF_BRIDGE.lift * s });
  const f = (sg: number, x: number, y: number) => (sg > 0 ? R.angleAt(x, y, 0.05, PI / 2) : R.angleAt(-x, y, PI / 2, PI - 0.05));
  const b = (sg: number, x: number, y: number) => (sg > 0 ? R.angleAt(x, y, -PI / 2, -0.05) : R.angleAt(-x, y, PI + 0.05, 1.5 * PI));
  const fL = f(1, gf, yGf), fR = f(-1, gf, yGf), bL = b(1, gb, yGb), bR = b(-1, gb, yGb);
  // the leg line from the side (t 0, level there, so the front's and the back's meet smoothly) to a gusset's corner
  // (t 1, falling steeply into the gusset's side as it turns in under the crotch)
  const leg = (yc: number, t: number) => yc + (ySide - yc) * (1 - Math.min(1, Math.max(0, t)) ** 3);
  const bot = (t: number): number => {
    const u = ((t + PI / 2) % (2 * PI) + 2 * PI) % (2 * PI) - PI / 2;
    if (u <= bL || u >= bR) return yGb;
    if (u >= fL && u <= fR) return yGf;
    if (u < 0) return leg(yGb, -u / -bL);
    if (u < fL) return leg(yGf, u / fL);
    if (u <= PI) return leg(yGf, (PI - u) / (PI - fR));
    return leg(yGb, (u - PI) / (bR - PI));
  };
  const topY = () => yW;
  const knots = [-PI / 2, bL, 0, fL, PI / 2, fR, PI, bR, 1.5 * PI];
  for (let i = 1; i < knots.length; i++) if (!(knots[i] > knots[i - 1])) throw new Error(`the brief's knots are out of order at ${i}`);
  // (the gusset's front and back edges the same number of spans, each half of each: its rows run across from one to
  // the other)
  const gh = Math.max(2, Math.round(spanLength(R, fL, PI / 2, bot) / h));
  const col = columns(R, knots, bot, h, [gh, undefined, undefined, gh, gh, undefined, undefined, gh]);
  const maxH = Math.max(...col.th.map((t) => yW - bot(t)));
  const nK = Math.max(2, Math.ceil(maxH / h));
  const rows = ringGrid(S, R, col.th, bot, topY, nK, SHELL_OUT, zone);
  const M = col.th.length, row0 = rows[0];
  S.panel('body', rows, col.at[4], 0);
  S.opening('waist', rows[nK].slice(0, M));
  // the gusset: rows from its front edge (x from +gf to −gf) to its back edge, along the midline's lower hull
  const front = Array.from({ length: col.at[5] - col.at[3] + 1 }, (_, i) => row0[col.at[3] + i]);
  const backIds: number[] = [];
  for (let j = col.at[1]; ; j = (j - 1 + M) % M) { backIds.push(row0[j]); if (j === col.at[7]) break; }
  if (front.length !== backIds.length) throw new Error(`the gusset's edges differ: ${front.length} and ${backIds.length}`);
  const F = S.P[front[Math.floor(front.length / 2)]], Bk = S.P[backIds[Math.floor(backIds.length / 2)]];
  const mid = B.section([0, 0, 0], [1, 0, 0], B.regionsOf(['torso']), (q) => q[1] < Math.max(yGf, yGb) + 0.01 && q[2] < F[2] + 0.01 && q[2] > Bk[2] - 0.01);
  const to = (q: V3): V2 => [q[2], q[1]];
  const hl = hull2([to(F), to(Bk), ...mid.map(to)]);
  const iF = hl.findIndex((q) => q[0] === F[2] && q[1] === F[1]), iB = hl.findIndex((q) => q[0] === Bk[2] && q[1] === Bk[1]);
  const walk = (dir: 1 | -1) => { const out: V2[] = []; for (let i = iF; ; i = (i + dir + hl.length) % hl.length) { out.push(hl[i]); if (i === iB) break; } return out; };
  const w1 = walk(1), w2 = walk(-1);
  const chain = Math.min(...w1.map((q) => q[1])) <= Math.min(...w2.map((q) => q[1])) ? w1 : w2;
  const c3 = chain.map((q) => [0, q[1], q[0]] as V3);
  const Lc = c3.reduce((a, q, i) => (i ? a + len(sub(q, c3[i - 1])) : 0), 0);
  const nR = Math.max(3, Math.round(Lc / h));
  const line = polyline(c3, nR);
  const n = front.length - 1;
  // the thighs' inner skin by each row (their vertices within a centimetre of its height and depth): the gusset no
  // wider than the gap they leave there less its clearance (under the reference woman's crotch they come within 9 mm of
  // the midline, and a gusset 2.2 cm a side sat in them, its sides pushed out in teeth)
  const thighs = new Set([B.regionId('thigh.L'), B.regionId('thigh.R')]), inner: V3[] = [];
  for (let v = 0; v < B.pos.length / 3; v++) {
    const q = B.at(v);
    if (thighs.has(B.region[v]) && Math.abs(q[0]) < 0.08 && q[1] < Math.max(yGf, yGb) + 0.03 && q[1] > crotch[1] - 0.1) inner.push(q);
  }
  const gapAt = (q: V3) => { let g = Infinity; for (const t of inner) if (Math.abs(t[1] - q[1]) < 0.012 && Math.abs(t[2] - q[2]) < 0.015) g = Math.min(g, Math.abs(t[0])); return g; };
  // (narrowing at once from each corner, so the leg's line runs on round the corner into the gusset's side)
  let halves = Array.from({ length: nR + 1 }, (_, i) => {
    const t = i / nR, want = t < 0.3 ? gMin + (gf - gMin) * (1 - t / 0.3) ** 2 : t > 0.6 ? gMin + (gb - gMin) * ((t - 0.6) / 0.4) ** 2 : gMin;
    return i === 0 ? gf : i === nR ? gb : Math.min(want, Math.max(GUSSET_LEAST * s, gapAt(line[i]) - SHELL_OUT - 0.002));
  });
  const cap = [...halves];
  for (let pass = 0; pass < 3; pass++) halves = halves.map((x, i) => (i === 0 || i === nR ? x : Math.min(cap[i], (halves[i - 1] + 2 * x + halves[i + 1]) / 4)));
  // the crotch's underside: the torso's skin straight above a point (the lowest of its triangles over it)
  const tor = B.regionId('torso'), under: number[] = [];
  for (let t = 0; t < B.tri.length; t += 3) {
    if (B.triRegion[t / 3] !== tor) continue;
    const ys = [0, 1, 2].map((k) => B.pos[3 * B.tri[t + k] + 1]);
    if (Math.max(...ys) < crotch[1] - 0.06 || Math.min(...ys) > Math.max(yGf, yGb) + 0.02) continue;
    under.push(t);
  }
  const above = (x: number, z: number): number => {
    let lo = Infinity;
    for (const t of under) {
      const a = B.at(B.tri[t]), b2 = B.at(B.tri[t + 1]), c = B.at(B.tri[t + 2]);
      const d = (b2[2] - c[2]) * (a[0] - c[0]) + (c[0] - b2[0]) * (a[2] - c[2]);
      if (Math.abs(d) < 1e-12) continue;
      const u = ((b2[2] - c[2]) * (x - c[0]) + (c[0] - b2[0]) * (z - c[2])) / d, v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d;
      if (u < 0 || v < 0 || u + v > 1) continue;
      lo = Math.min(lo, u * a[1] + v * b2[1] + (1 - u - v) * c[1]);
    }
    return lo;
  };
  const grid: number[][] = [front];
  for (let i = 1; i < nR; i++) {
    const q = line[i], half = halves[i];
    // (each point hung under the crotch's own skin at the clearance: laid on whatever skin was nearest, the sides stayed
    // by the inner thighs 1.3 cm under the crotch, and the gusset hung between the thighs in two teeth; flattened under
    // its lowest, the reference's vulva, the thin woman's fit strained its front past 2.9)
    let ys = Array.from({ length: n + 1 }, (_, j) => { const y = above(half - (2 * half * j) / n, q[2]); return Number.isFinite(y) ? y - SHELL_OUT : q[1] - SHELL_OUT; });
    for (let pass = 0; pass < 2; pass++) ys = ys.map((y, j) => (j === 0 || j === n ? y : Math.min(y, (ys[j - 1] + 2 * y + ys[j + 1]) / 4)));
    grid.push(ys.map((y, j) => S.add([half - (2 * half * j) / n, y, q[2]], j > 0 && j < n, zone)));
  }
  grid.push(backIds);
  S.panel('gusset', grid, Math.floor(n / 2), 1);
  // the legs: round each from the side seam's foot forward to the gusset's front corner, back along its side, and
  // from its back corner round to the side
  const ringSpan = (a: number, z: number) => { const out: number[] = []; for (let j = a; ; j = (j + 1) % M) { out.push(row0[j]); if (j === z) break; } return out; };
  S.opening('leg.L', [...ringSpan(col.at[1], col.at[3]), ...grid.slice(1, -1).map((r) => r[0])]);
  S.opening('leg.R', [...ringSpan(col.at[5], col.at[7]), ...grid.slice(1, -1).map((r) => r[n]).reverse()]);
}
