// How a blow cracks a face (a compound wall's render over sandcrete blocks, a precast panel, a jersey unit's side), and
// which pieces it frees. Kobina, 15 Nov 2026: "the crack lines look basic ... do research and use the best yet fastest
// algorithm", then "build our cracking method into [three-pinata] for the destruction". Offline prototypes of four
// methods (random walk as before, Voronoi crazing, a Schlangen-style lattice fracture, and this) are compared in
// docs/worklog/editing-fixes-session.md; this one read most like his photos and costs a few milliseconds.
//
// The method, in the face's own metres (u along it, v up from its foot):
//   1. The face's surface strain under the blow: the wall bulging away from a bumper-shaped contact (an elliptical
//      Gaussian, wider than tall) and, on a hard blow, a crushed core round the contact. Its largest principal strain
//      and that strain's direction at any point (strainAt).
//   2. Flaws scattered over the face, each with its own strength (Weibull, m = 6). Where the strain beats a flaw's
//      strength a crack starts, the most overstressed first, unless a crack already runs within the distance an
//      existing crack relieves (crack spacing: wider where the strain is lower).
//   3. Each crack grows both ways from its flaw at right angles to the largest strain (Iben & O'Brien's "cracks
//      follow the stress"), deflected by the material's heterogeneity (self-affine noise at block, aggregate and
//      grain scales) and drawn into the mortar joints for a block or a course (stair-step cracking), until the strain
//      at its tip, amplified by its length (a crack's tip stress grows as the root of its length), no longer breaks
//      the material, or it meets another crack (a T-junction), or it leaves the face. A crack driven hard enough now
//      and then branches. Its opening is elliptical: widest where it started, closing to a hair at its tips.
//   4. The crushed core is split into pieces one crack at a time, each across the piece's long axis and stopping at
//      the cracks already there (T-junctions, angular pieces, smaller towards the middle: how crushed render breaks).
//   5. The pieces: the face's regions between cracks (a raster flood fill: a crack that does not close a piece off
//      frees nothing). Which come away depends on the blow: crushed pieces near the contact now and then; on a
//      breach, everything between the breach's two edges (two more cracks, ground to top, stepping along the joints).
// Everything comes from the impact and its seed, so the same blow makes the same pattern in every worker.
import { dice } from '../gen/wallDamage';
import { fractureKernel } from './kernel';

/** a blow on a face (metres, the face's own frame) */
export interface Blow {
  /** the face: u from 0 to w along it, v from 0 to h up it */
  w: number; h: number;
  /** where it was struck */
  u: number; v: number;
  /** how far the bulge reaches along and up the face (m) */
  ru: number; rv: number;
  /** the bulge's peak surface strain over the material's strength (cracks start above 1) */
  peak: number;
  /** a crushed core round the contact: its strength (0 none) and radius (m) */
  core: number; rc: number;
  /** the face's mortar joints (stretcher bond: block length, course height), or none (a precast unit) */
  bond: [number, number] | null;
  /** a crack's opening at the strength (m, half the width); it grows with the root of the strain */
  open: number;
  /** a breach: its half width at the foot (m); 0 for none */
  breach: number;
  /** how many crushed pieces come away (0 none, 1 all), where nothing else does (no breach, hole or chip) */
  spall: number;
  /** a hole knocked through: its half width and half height about the blow (m) */
  hole?: [number, number];
  /** a piece of the top broken off (a jersey unit's struck side): from u0 to u1 along the face, down to v on it, the
   *  break's ends sloping over `e` (m) */
  chip?: [number, number, number, number];
  /** the cell of the pieces' raster (m; 5 mm by default) */
  px?: number;
  seed: number;
}

/** a crack: its points (u, v pairs) and its half width at each (m) */
export interface Crack { pts: Float32Array; half: Float32Array; }

/** a piece of the face that came away: its outline (u, v pairs, anticlockwise), its area (m²) and middle */
export interface Piece { outline: Float32Array; area: number; cu: number; cv: number; }

export interface CrackPattern {
  cracks: Crack[];
  pieces: Piece[];
  /** where the pieces were: a grid of `px` cells from (u0, v0) on the face, 1 where a piece came away */
  freed: { gw: number; gh: number; px: number; u0: number; v0: number; mask: Uint8Array } | null;
  /** the holes they left (the pieces and the cracks between them, one outline each, (u, v) pairs) */
  holes: Float32Array[];
  /** what comes away is inside this outline ((u, v) pairs; null: crushed pieces by the spall rule) */
  boundary: Float32Array | null;
  /** milliseconds it took (the cracks, the core, the pieces) */
  ms: [number, number, number];
}

// ---------- noise: hashed value noise, the same at any resolution ----------
function hash(ix: number, iy: number, seed: number): number {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) & 0xffff) / 32767.5 - 1;
}
export function noise(x: number, y: number, wl: number, seed: number): number {
  const X = x / wl, Y = y / wl, ix = Math.floor(X), iy = Math.floor(Y), fx = X - ix, fy = Y - iy;
  const sx = fx * fx * fx * (fx * (fx * 6 - 15) + 10), sy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const a = hash(ix, iy, seed), b = hash(ix + 1, iy, seed), c = hash(ix, iy + 1, seed), d = hash(ix + 1, iy + 1, seed);
  return ((a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy) * 1.7;
}

// ---------- 1. the strain ----------
const S1 = { e1: 0, a: 0 };
/** the largest principal surface strain at (u, v) over the strength, and its direction (radians) */
export function strainAt(b: Blow, u: number, v: number): { e1: number; a: number } {
  const du = u - b.u, dv = v - b.v;
  const S = b.peak * b.rv * b.rv / 2, A = 2 / (b.ru * b.ru), B = 2 / (b.rv * b.rv);
  const w = Math.exp(-du * du / (b.ru * b.ru) - dv * dv / (b.rv * b.rv));
  let exx = S * w * (A - A * A * du * du), eyy = S * w * (B - B * B * dv * dv), exy = -S * w * A * B * du * dv;
  if (b.core > 0) {
    const r2 = b.rc * b.rc, wc = Math.exp(-(du * du + dv * dv) / r2);
    exx += b.core * wc * (1 - 2 * du * du / r2); eyy += b.core * wc * (1 - 2 * dv * dv / r2); exy -= b.core * wc * 2 * du * dv / r2;
  }
  const tr = (exx + eyy) / 2, df = Math.hypot((exx - eyy) / 2, exy);
  S1.e1 = tr + df; S1.a = 0.5 * Math.atan2(2 * exy, exx - eyy);
  return S1;
}

// ---------- a grid of crack points: the nearest crack to a point ----------
class Near {
  private cell = 0.05; private nx: number; private ny: number;
  private heads: Int32Array; private next: number[] = []; us: number[] = []; vs: number[] = [];
  constructor(w: number, h: number) {
    this.nx = Math.ceil(w / this.cell) + 1; this.ny = Math.ceil(h / this.cell) + 1;
    this.heads = new Int32Array(this.nx * this.ny).fill(-1);
  }
  add(u: number, v: number): void {
    const i = Math.min(this.nx - 1, Math.max(0, Math.floor(u / this.cell))), j = Math.min(this.ny - 1, Math.max(0, Math.floor(v / this.cell)));
    const k = this.us.length; this.us.push(u); this.vs.push(v);
    this.next.push(this.heads[j * this.nx + i]); this.heads[j * this.nx + i] = k;
  }
  /** the nearest point within `r` (its index, or -1) and its distance in `d2` */
  d2 = 0;
  nearest(u: number, v: number, r: number): number {
    const c = this.cell, i0 = Math.max(0, Math.floor((u - r) / c)), i1 = Math.min(this.nx - 1, Math.floor((u + r) / c));
    const j0 = Math.max(0, Math.floor((v - r) / c)), j1 = Math.min(this.ny - 1, Math.floor((v + r) / c));
    let best = -1, bd = r * r;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      for (let k = this.heads[j * this.nx + i]; k >= 0; k = this.next[k]) {
        const du = this.us[k] - u, dv = this.vs[k] - v, d = du * du + dv * dv;
        if (d < bd) { bd = d; best = k; }
      }
    }
    this.d2 = bd;
    return best;
  }
}

// ---------- 2, 3. the cracks ----------
const STEP = 0.004;
const WEIBULL_M = 6, WEIBULL_NORM = 0.9277;   // Γ(1 + 1/6)

function traceCracks(b: Blow, near: Near, out: Crack[]): void {
  const r = dice(b.seed ^ 0x2c1b3c6d);
  // flaws, each with its strength; the overstressed ones in order, worst first
  const n = Math.round(500 * b.w * b.h);
  const fu = new Float32Array(n), fv = new Float32Array(n), ratio = new Float32Array(n), fe = new Float32Array(n);
  const order: number[] = [];
  for (let k = 0; k < n; k++) {
    fu[k] = r() * b.w; fv[k] = r() * b.h;
    const s = Math.pow(-Math.log(1 - r() * 0.999999), 1 / WEIBULL_M) / WEIBULL_NORM;
    fe[k] = strainAt(b, fu[k], fv[k]).e1; ratio[k] = fe[k] / s;
    if (ratio[k] >= 1) order.push(k);
  }
  order.sort((x, y) => ratio[y] - ratio[x]);
  const pending: [number, number, number, number, number][] = [];   // u, v, heading, depth, parent width

  const grow = (u: number, v: number, dirn: number, depth: number): number[] => {
    const line = [u, v];
    let length = 0, jrun = 0;
    for (let it = 0; it < 700; it++) {
      const st = strainAt(b, u, v), e1 = st.e1;
      let t = st.a + Math.PI / 2;
      if (Math.cos(t - dirn) < 0) t += Math.PI;
      t += 0.35 * noise(u, v, 0.18, b.seed + 4) + 0.4 * noise(u, v, 0.05, b.seed + 5) + 0.25 * noise(u, v, 0.012, b.seed + 6);
      if (b.bond) {
        // (into a mortar joint for a block's length or a course's height, then out of it)
        const [bl, bh] = b.bond, row = Math.floor(v / bh), dvj = v - Math.round(v / bh) * bh;
        const off = (row & 1) * bl / 2, duj = (u - off) - Math.round((u - off) / bl) * bl;
        if (jrun < bl * 0.7 && Math.abs(dvj) < 0.010 && Math.abs(Math.sin(t)) < 0.55) { t = Math.cos(t) > 0 ? 0 : Math.PI; v -= dvj * 0.5; jrun += STEP; }
        else if (jrun < bh * 1.2 && Math.abs(duj) < 0.010 && Math.abs(Math.cos(t)) < 0.55) { t = Math.sin(t) > 0 ? Math.PI / 2 : -Math.PI / 2; u -= duj * 0.5; jrun += STEP; }
        else jrun = Math.max(0, jrun - STEP * 0.3);
      }
      dirn = Math.atan2(0.65 * Math.sin(dirn) + 0.35 * Math.sin(t), 0.65 * Math.cos(dirn) + 0.35 * Math.cos(t));
      u += STEP * Math.cos(dirn); v += STEP * Math.sin(dirn); length += STEP;
      const drive = e1 * Math.sqrt(1 + Math.min(length, 0.25) / 0.04);
      if (drive < 1.9 * (1 + 0.15 * noise(u, v, 0.03, b.seed + 7))) break;
      if (u < 0.002 || u > b.w - 0.002 || v < 0.002 || v > b.h - 0.002) { line.push(Math.min(b.w, Math.max(0, u)), Math.min(b.h, Math.max(0, v))); break; }
      if (length > 0.012) {
        const k = near.nearest(u, v, STEP * 1.5);
        if (k >= 0) { line.push(near.us[k], near.vs[k]); break; }      // meets a crack: a T-junction
      }
      line.push(u, v);
      if (depth < 2 && drive > 3.2 && length > 0.04 && r() < 0.010) pending.push([u, v, dirn + (r() < 0.5 ? -1 : 1) * (0.35 + 0.35 * r()), depth + 1, 0]);
    }
    return line;
  };
  const keep = (line: number[], wmax: number): void => {
    const m = line.length / 2;
    if (m < 3) return;
    const s = new Float32Array(m);
    for (let k = 1; k < m; k++) s[k] = s[k - 1] + Math.hypot(line[2 * k] - line[2 * k - 2], line[2 * k + 1] - line[2 * k - 1]);
    if (s[m - 1] < 0.03) return;
    const half = new Float32Array(m);
    for (let k = 0; k < m; k++) { const x = s[k] / s[m - 1]; half[k] = wmax * Math.sqrt(Math.max(0, 1 - x * x)) + 0.00015; }
    out.push({ pts: Float32Array.from(line), half });
    for (let k = 0; k < m; k++) near.add(line[2 * k], line[2 * k + 1]);
  };

  for (const k of order) {
    if (out.length > 120) break;
    const e1 = fe[k], shield = 0.30 * Math.sqrt(1 / e1);
    if (near.nearest(fu[k], fv[k], shield) >= 0) continue;
    const a = strainAt(b, fu[k], fv[k]).a;
    const wmax = Math.min(0.0016, b.open * Math.sqrt(e1));
    const first = out.length;
    keep(grow(fu[k], fv[k], a + Math.PI / 2, 0), wmax);
    keep(grow(fu[k], fv[k], a - Math.PI / 2, 0), wmax);
    while (pending.length) {
      const [u, v, d, depth] = pending.pop()!;
      const pw = out.length > first ? out[out.length - 1].half[0] * 0.5 : wmax * 0.5;
      keep(grow(u, v, d, depth), pw);
    }
  }
}

/** a crack from (u0, v0) to (u1, v1) that wanders as mortar and block break: off the straight line by self-affine
 *  noise (a few millimetres at a block's scale and less at the grain's), back on it at its ends so joints meet */
function wander(b: Blow, u0: number, v0: number, u1: number, v1: number, amp: number, salt: number, out: number[]): void {
  const L = Math.hypot(u1 - u0, v1 - v0), n = Math.max(2, Math.ceil(L / 0.006)), nu = -(v1 - v0) / (L || 1), nv = (u1 - u0) / (L || 1);
  for (let k = out.length ? 1 : 0; k <= n; k++) {
    const t = k / n, u = u0 + (u1 - u0) * t, v = v0 + (v1 - v0) * t;
    const o = amp * Math.min(1, 6 * t, 6 * (1 - t)) * (0.7 * noise(u, v, 0.07, b.seed + salt) + 0.45 * noise(u, v, 0.02, b.seed + salt + 1) + 0.2 * noise(u, v, 0.007, b.seed + salt + 2));
    out.push(u + nu * o, v + nv * o);
  }
}

/** a breach's two edges: from the foot to the top, stepping along the joints, `half` either side of the blow; the
 *  outline between them (closed below the foot and over the top) */
function breachEdges(b: Blow, near: Near, out: Crack[]): number[] {
  const r = dice(b.seed ^ 0x51ed270b);
  const [bl, bh] = b.bond ?? [0.45, 0.225];
  for (const side of [-1, 1]) {
    const line: number[] = [];
    let u = b.u + side * b.breach * (0.85 + 0.3 * r()), v = -0.02;
    if (!b.bond) {
      // (precast concrete: no courses to step along; the edge runs up in two or three ragged stretches, leaning out)
      const n = 2 + Math.floor(r() * 2);
      for (let k = 1; k <= n; k++) {
        const v1 = k === n ? b.h + 0.02 : (b.h * k) / n + (r() - 0.5) * 0.2, u1 = Math.min(b.w - 0.01, Math.max(0.01, u + side * (r() - 0.25) * 0.35));
        wander(b, u, v, u1, v1, 0.04, 15 + k, line);
        u = u1; v = v1;
      }
    }
    while (b.bond && v < b.h + 0.015) {
      // up a course (a head joint, or through a block now and then, aslant), then along the bed joint outwards or in
      const up = Math.min(b.h + 0.02, (Math.floor(Math.max(0, v) / bh + 1e-6) + 1) * bh);
      const slant = r() < 0.45 ? (r() - 0.5) * bl * 0.7 : 0;
      wander(b, u, v, u + slant, up, 0.03, 11, line);
      u += slant; v = up;
      if (v >= b.h + 0.015) break;
      const q = r(), step = q < 0.2 ? -bl / 2 : q < 0.4 ? 0 : q < 0.85 ? bl / 2 : bl;   // the gap widens upwards
      const nu = Math.min(b.w - 0.01, Math.max(0.01, u + side * step * (0.8 + 0.4 * r())));
      if (Math.abs(nu - u) > 1e-3) wander(b, u, v, nu, v, 0.025, 13, line);
      u = nu;
    }
    const m = line.length / 2, half = new Float32Array(m).fill(0.0025);
    out.push({ pts: Float32Array.from(line), half });
    for (let k = 0; k < m; k++) near.add(line[2 * k], line[2 * k + 1]);
  }
  // (up the left edge, back down the right)
  const L = out[out.length - 2].pts, R = out[out.length - 1].pts, poly = Array.from(L);
  for (let k = R.length - 2; k >= 0; k -= 2) poly.push(R[k], R[k + 1]);
  return poly;
}

/** a closed crack round `poly` ((u, v) pairs, closed back to its start), `w` its half width, into `near` too */
function ringCrack(poly: number[], w: number, near: Near, out: Crack[]): void {
  const pts = [...poly, poly[0], poly[1]], m = pts.length / 2;
  out.push({ pts: Float32Array.from(pts), half: new Float32Array(m).fill(w) });
  for (let k = 0; k < m; k++) near.add(pts[2 * k], pts[2 * k + 1]);
}

/** A hole knocked through a wall about the blow: an uneven oval, `rx` by `ry`, along the joints where the wall has them
 *  (each course's ends at its own head joints: stepped, as blocks come out) and wandering where it has none. */
function holeEdge(b: Blow, near: Near, out: Crack[]): number[] {
  const r = dice(b.seed ^ 0x7f4a7c15), [rx, ry] = b.hole!, poly: number[] = [];
  if (b.bond) {
    const [bl, bh] = b.bond;
    // each course the hole crosses: its span, to whole blocks of that course (stretcher bond)
    const rows: [number, number, number, number][] = [];
    for (let row = Math.max(0, Math.floor((b.v - ry) / bh)); row * bh < Math.min(b.h, b.v + ry); row++) {
      const v0 = row * bh, v1 = Math.min(b.h, v0 + bh), dv = ((v0 + v1) / 2 - b.v) / ry;
      if (Math.abs(dv) >= 1) continue;
      const w = rx * Math.sqrt(1 - dv * dv), off = (row & 1) * bl / 2;
      const a = Math.floor((b.u - w * (0.75 + 0.5 * r()) - off) / bl + 0.5) * bl + off, c = Math.ceil((b.u + w * (0.75 + 0.5 * r()) - off) / bl - 0.5) * bl + off;
      if (c - a < bl * 0.9) continue;
      rows.push([Math.max(0.02, a), Math.min(b.w - 0.02, c), v0, v1]);
    }
    if (!rows.length) return [];
    // up the left ends (along each bed joint to the next course's end, then up its head joint), over the top course,
    // down the right ends, back under the bottom course
    const n = rows.length;
    wander(b, rows[0][1], rows[0][2], rows[0][0], rows[0][2], 0.025, 61, poly);
    for (let k = 0; k < n; k++) {
      const [a, , v0, v1] = rows[k];
      if (k > 0 && Math.abs(a - rows[k - 1][0]) > 1e-3) wander(b, rows[k - 1][0], v0, a, v0, 0.025, 62 + k, poly);
      wander(b, a, v0, a, v1, 0.022, 70 + k, poly);
    }
    wander(b, rows[n - 1][0], rows[n - 1][3], rows[n - 1][1], rows[n - 1][3], 0.025, 63, poly);
    for (let k = n - 1; k >= 0; k--) {
      const [, c, v0, v1] = rows[k];
      if (k < n - 1 && Math.abs(c - rows[k + 1][1]) > 1e-3) wander(b, rows[k + 1][1], v1, c, v1, 0.025, 64 + k, poly);
      wander(b, c, v1, c, v0, 0.022, 80 + k, poly);
    }
    poly.length -= 2;
  } else {
    // (no joints: a ragged oval)
    const n = 48;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2, f = 1 + 0.18 * noise(Math.cos(a), Math.sin(a), 0.7, b.seed + 65) + 0.08 * noise(Math.cos(a) * 3, Math.sin(a) * 3, 0.7, b.seed + 66);
      poly.push(Math.min(b.w - 0.02, Math.max(0.02, b.u + rx * f * Math.cos(a))), Math.min(b.h - 0.02, Math.max(0.02, b.v + ry * f * Math.sin(a))));
    }
  }
  ringCrack(poly, 0.002, near, out);
  return poly;
}

/** A piece of the top broken off (a jersey unit's struck side): from over the top at its first end, down its sloping
 *  break to `v` on the face, along it (wandering, a little up and down), up its other end and over the top. */
function chipEdge(b: Blow, near: Near, out: Crack[]): number[] {
  const [u0, u1, v, e] = b.chip!, top = b.h + 0.03, line: number[] = [];
  wander(b, u0 - e, top, u0 + e * 0.35, v + 0.02, 0.012, 91, line);
  const n = Math.max(2, Math.ceil((u1 - u0 - e * 0.7) / 0.12));
  let pu = u0 + e * 0.35, pv = v + 0.02;
  for (let k = 1; k <= n; k++) {
    const qu = u0 + e * 0.35 + (u1 - u0 - e * 0.7) * (k / n), qv = k === n ? v + 0.02 : v + 0.02 + 0.03 * noise(qu, v, 0.2, b.seed + 92);
    wander(b, pu, pv, qu, qv, 0.012, 93 + k, line);
    pu = qu; pv = qv;
  }
  wander(b, pu, pv, u1 + e, top, 0.012, 99, line);
  const m = line.length / 2, half = new Float32Array(m).fill(0.002);
  out.push({ pts: Float32Array.from(line), half });
  for (let k = 0; k < m; k++) near.add(line[2 * k], line[2 * k + 1]);
  return line;
}

/** (u, v) inside the closed outline `poly` (even-odd) */
function inside(poly: Float32Array, u: number, v: number): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 2; i < poly.length; j = i, i += 2) {
    const ui = poly[i], vi = poly[i + 1], uj = poly[j], vj = poly[j + 1];
    if ((vi > v) !== (vj > v) && u < ((uj - ui) * (v - vi)) / (vj - vi) + ui) c = !c;
  }
  return c;
}

/** the outline's span across the face at height v (its leftmost and rightmost crossings), or null */
function spanAt(poly: Float32Array, v: number): [number, number] | null {
  let a = Infinity, c = -Infinity;
  for (let i = 0, j = poly.length - 2; i < poly.length; j = i, i += 2) {
    const vi = poly[i + 1], vj = poly[j + 1];
    if ((vi > v) === (vj > v)) continue;
    const u = poly[i] + ((poly[j] - poly[i]) * (v - vi)) / (vj - vi);
    if (u < a) a = u; if (u > c) c = u;
  }
  return c > a ? [a, c] : null;
}

/** What comes away coming apart (inside `poly`): along its bed joints (most courses), its head joints (most blocks,
 *  and never more than two blocks without one: no long bars) and now and then through a block, aslant; more of each
 *  nearer the blow. Pieces of one to a few blocks far off, broken blocks near. Without joints (precast concrete): breaks
 *  across it every 0.2 to 0.6 m, closer near the blow, and one along it now and then. */
function chunksIn(b: Blow, poly: Float32Array, out: Crack[]): void {
  const r = dice(b.seed ^ 0x1f83d9ab);
  const add = (pts: number[], w: number) => { if (pts.length >= 4) out.push({ pts: Float32Array.from(pts), half: new Float32Array(pts.length / 2).fill(w) }); };
  const near = (u: number, v: number) => Math.exp(-((u - b.u) ** 2) / (b.ru * b.ru * 1.5) - ((v - b.v) ** 2) / (b.rv * b.rv * 3));
  let v0 = Infinity, v1 = -Infinity;
  for (let k = 1; k < poly.length; k += 2) { v0 = Math.min(v0, poly[k]); v1 = Math.max(v1, poly[k]); }
  v0 = Math.max(0, v0); v1 = Math.min(b.h, v1);
  if (!b.bond) {
    // across it, every so often
    let u0 = Infinity, u1 = -Infinity;
    for (let k = 0; k < poly.length; k += 2) { u0 = Math.min(u0, poly[k]); u1 = Math.max(u1, poly[k]); }
    for (let u = u0 + 0.15 + 0.2 * r(); u < u1 - 0.12; u += 0.2 + 0.4 * (1 - near(u, b.v)) * (0.6 + 0.8 * r())) {
      const pts: number[] = [], lean = (r() - 0.5) * 0.25;
      wander(b, u - lean, v0 - 0.03, u + lean, v1 + 0.03, 0.012, 101, pts); add(pts, 0.0012);
    }
    if (v1 - v0 > 0.25 && r() < 0.7) { const pts: number[] = [], vm = v0 + (v1 - v0) * (0.35 + 0.3 * r()); wander(b, u0 - 0.03, vm, u1 + 0.03, vm + (r() - 0.5) * 0.1, 0.012, 103, pts); add(pts, 0.0012); }
    return;
  }
  const [bl, bh] = b.bond;
  const r0 = Math.floor(v0 / bh), r1 = Math.ceil(v1 / bh);
  // the bed joints first (each course's under it, not the foot), half a block at a time: nearly all of each (a wall
  // bent out of its plane fails along its bed joints first), never two halves running left whole: the offset courses
  // either side lock together where one is, and with many such bridges the pieces join up across the whole gap
  const beds: Float32Array[][] = [];
  for (let row = r0; row <= r1; row++) {
    const c0 = row * bh, runs: Float32Array[] = [];
    beds[row - r0] = runs;
    if (row === 0 || c0 >= b.h - 1e-3) continue;
    const sp = spanAt(poly, c0 + 1e-3) ?? spanAt(poly, c0 - bh / 2) ?? spanAt(poly, c0 + bh / 2);
    if (!sp) continue;
    const uL = sp[0] - 0.03, uR = sp[1] + 0.03;
    let run0 = -1, miss = 0;
    for (let u = uL; u < uR; u += bl / 2) {
      const on = r() < 0.9 + 0.08 * near(u, c0) || miss >= 1;
      miss = on ? 0 : miss + 1;
      if (on && run0 < 0) run0 = u;
      if ((!on || u + bl / 2 >= uR) && run0 >= 0) {
        const end = on ? uR : u;
        if (end - run0 > 0.02) { const pts: number[] = []; wander(b, run0 - 0.012, c0, end + 0.012, c0, 0.010, 21 + row, pts); add(pts, 0.0018); runs.push(Float32Array.from(pts)); }
        run0 = -1;
      }
    }
  }
  /** the bed joint's line under course `row` at u (where it was drawn), else its straight height */
  const bedAt = (row: number, u: number, out: number): number => {
    for (const p of beds[row - r0] ?? []) {
      if (u < p[0] || u > p[p.length - 2]) continue;
      for (let k = 2; k < p.length; k += 2) if (p[k] >= u) { const f = (u - p[k - 2]) / Math.max(1e-6, p[k] - p[k - 2]); return p[k - 1] + (p[k + 1] - p[k - 1]) * f + out; }
    }
    return row * bh + out * 1.5;
  };
  for (let row = r0; row < r1; row++) {
    const c0 = row * bh, c1 = Math.min(b.h, c0 + bh), vm = (c0 + c1) / 2;
    const sp = spanAt(poly, vm);
    if (!sp) continue;
    const uL = sp[0] - 0.03, uR = sp[1] + 0.03;
    // the head joints of this course (never more than two blocks without one), and blocks broken through: each from
    // the bed joint under it to the one over it, a cell past each so they meet
    const off = (row & 1) * bl / 2;
    let last = uL;
    for (let u = Math.floor((uL - off) / bl) * bl + off; u < uR; u += bl) {
      const nh = near(u, vm);
      if (u > uL && (r() < 0.85 + 0.13 * nh || u - last > 1.9 * bl)) { const pts: number[] = []; wander(b, u, bedAt(row, u, -0.009), u, bedAt(row + 1, u, 0.009), 0.008, 31, pts); add(pts, 0.0016); last = u; }
      if (r() < 0.3 + 0.5 * nh) {
        // through the block, aslant (its two ends on its bed joints), sometimes twice
        const a = u + bl * (0.15 + 0.7 * r()), c = Math.min(uR, Math.max(uL, a + (r() - 0.5) * bl * 0.8));
        const pts: number[] = []; wander(b, a, bedAt(row, a, -0.009), c, bedAt(row + 1, c, 0.009), 0.007, 41, pts); add(pts, 0.0014);
        last = Math.max(last, Math.min(a, c));
        if (r() < 0.4 * nh) { const q: number[] = []; const e = u + bl * r(); wander(b, u - 0.01, c0 + bh * (0.2 + 0.6 * r()), e + bl * 0.6, c0 + bh * r(), 0.006, 51, q); add(q, 0.0012); }
      }
    }
  }
}

// ---------- raster helpers ----------
/** an 8-connected line of cells from (x0, y0) to (x1, y1) (cell units) set to `val` */
function lineCells(g: Int32Array, gw: number, gh: number, x0: number, y0: number, x1: number, y1: number, val: number): void {
  let x = Math.floor(x0), y = Math.floor(y0);
  const X = Math.floor(x1), Y = Math.floor(y1), dx = Math.abs(X - x), dy = -Math.abs(Y - y), sx = x < X ? 1 : -1, sy = y < Y ? 1 : -1;
  let err = dx + dy;
  for (let guard = 0; guard < 100000; guard++) {
    if (x >= 0 && x < gw && y >= 0 && y < gh) g[y * gw + x] = val;
    if (x === X && y === Y) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
  }
}

/** flood-fill (4-connected) the cells equal to `from` reachable from `seed` with `to`; their count, and the cells
 *  themselves in `cells` when given */
function fill(g: Int32Array, gw: number, gh: number, seed: number, from: number, to: number, stack: Int32Array, cells?: Int32Array): number {
  let sp = 0, n = 0;
  stack[sp++] = seed; g[seed] = to;
  while (sp) {
    const c = stack[--sp];
    if (cells) cells[n] = c;
    n++;
    const x = c % gw, y = (c - x) / gw;
    if (x > 0 && g[c - 1] === from) { g[c - 1] = to; stack[sp++] = c - 1; }
    if (x < gw - 1 && g[c + 1] === from) { g[c + 1] = to; stack[sp++] = c + 1; }
    if (y > 0 && g[c - gw] === from) { g[c - gw] = to; stack[sp++] = c - gw; }
    if (y < gh - 1 && g[c + gw] === from) { g[c + gw] = to; stack[sp++] = c + gw; }
  }
  return n;
}

// ---------- 4. the crushed core ----------
function crushCore(b: Blow, out: Crack[]): void {
  // (cells of 2.5 mm, or of a fifth of the pieces' raster: crushed pieces finer than that are dust)
  const r = dice(b.seed ^ 0x6a09e667), px = Math.max(0.0025, (b.px ?? PX) * 0.45);
  const Ru = b.rc * 1.7, Rv = b.rc * 1.15;
  const u0 = Math.max(0, b.u - 2 * Ru), v0 = Math.max(0, b.v - 2 * Rv);
  const gw = Math.ceil((Math.min(b.w, b.u + 2 * Ru) - u0) / px), gh = Math.ceil((Math.min(b.h, b.v + 2 * Rv) - v0) / px);
  if (gw < 4 || gh < 4) return;
  // the core (an uneven ellipse), less the cracks already through it
  const g = new Int32Array(gw * gh);
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
    const u = u0 + (i + 0.5) * px, v = v0 + (j + 0.5) * px, du = (u - b.u) / Ru, dv = (v - b.v) / Rv;
    if (Math.sqrt(du * du + dv * dv) < 1 + 0.3 * noise(u, v, 0.15, b.seed + 31)) g[j * gw + i] = 1;
  }
  for (const c of out) for (let k = 2; k < c.pts.length; k += 2)
    lineCells(g, gw, gh, (c.pts[k - 2] - u0) / px, (c.pts[k - 1] - v0) / px, (c.pts[k] - u0) / px, (c.pts[k + 1] - v0) / px, -1);
  const stack = new Int32Array(gw * gh), buf = new Int32Array(gw * gh);
  let next = 2;
  const queue: [number, number, Int32Array][] = [], marked: number[] = [];
  const take = (c: number, from: number, lvl: number) => { const n = fill(g, gw, gh, c, from, next, stack, buf); queue.push([next++, lvl, buf.slice(0, n)]); };
  for (let c = 0; c < g.length; c++) if (g[c] === 1) take(c, 1, 0);
  for (let q = 0; q < queue.length && q < 600; q++) {
    const [lab, lvl, cells] = queue[q];
    let su = 0, sv = 0;
    for (const c of cells) { su += c % gw; sv += Math.floor(c / gw); }
    if (cells.length < 6) continue;
    const cu = su / cells.length, cv = sv / cells.length;
    const ru = (u0 + (cu + 0.5) * px - b.u) / Ru, rv = (v0 + (cv + 0.5) * px - b.v) / Rv, rr = Math.sqrt(ru * ru + rv * rv);
    const size = 0.022 + 0.06 * Math.min(1, Math.pow(rr, 1.5));
    if (cells.length * px * px < size * size * 1.2) continue;
    // its long axis (second moments), and a cut across it near the middle
    let cuu = 0, cvv = 0, cuv = 0;
    for (const c of cells) { const x = c % gw - cu, y = Math.floor(c / gw) - cv; cuu += x * x; cvv += y * y; cuv += x * y; }
    const ang = 0.5 * Math.atan2(2 * cuv, cuu - cvv), ext = Math.sqrt(Math.max(cuu, cvv) / cells.length) * 2;
    let sx = cu + Math.cos(ang) * (r() - 0.5) * 0.36 * ext, sy = cv + Math.sin(ang) * (r() - 0.5) * 0.36 * ext;
    let s0 = Math.floor(sy) * gw + Math.floor(sx);
    if (sx < 0 || sy < 0 || sx >= gw || sy >= gh || g[s0] !== lab) { s0 = cells[Math.floor(r() * cells.length)]; sx = s0 % gw + 0.5; sy = Math.floor(s0 / gw) + 0.5; }
    const w = Math.max(0.00025, 0.0009 - 0.00012 * lvl) * (rr < 0.5 ? 1.2 : 1);
    const mark = -2 - lab;
    g[s0] = mark;
    marked.length = 0; marked.push(s0);
    const base = ang + Math.PI / 2;
    for (const sgn of [1, -1]) {
      let x = sx, y = sy, walk = 0;
      const pts = [u0 + x * px, v0 + y * px];
      for (let it = 0; it < 600; it++) {
        walk += (r() - 0.5) * 0.06;
        const u = u0 + x * px, v = v0 + y * px;
        const d = base + (sgn < 0 ? Math.PI : 0) + walk + 0.4 * noise(u, v, 0.02, b.seed + 40 + lvl) + 0.2 * noise(u, v, 0.006, b.seed + 50 + lvl);
        x += 0.6 * Math.cos(d); y += 0.6 * Math.sin(d);
        const i = Math.floor(x), j = Math.floor(y);
        if (i < 0 || j < 0 || i >= gw || j >= gh) break;
        pts.push(u0 + x * px, v0 + y * px);
        const c = j * gw + i;
        if (g[c] !== lab && g[c] !== mark) break;
        if (g[c] !== mark) { g[c] = mark; marked.push(c); }
      }
      if (pts.length >= 4) out.push({ pts: Float32Array.from(pts), half: new Float32Array(pts.length / 2).fill(w) });
    }
    for (const c of marked) g[c] = -1;
    // what the cut left: its pieces, each split again in turn
    for (const c of cells) if (g[c] === lab) take(c, lab, lvl + 1);
  }
}

// ---------- 5. the pieces ----------
const PX = 0.005;

/** the outline of the cells labelled `lab` (their outer edge, walked along cell sides, anticlockwise), in metres */
function outline(g: Int32Array, gw: number, gh: number, lab: number, start: number): number[] {
  // Walk the boundary with the region kept on the left: directions 0 +x, 1 +y, 2 -x, 3 -y on cell corners.
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < gw && y < gh && g[y * gw + x] === lab;
  const sx = start % gw, sy = (start - sx) / gw;          // the lowest, leftmost cell: its bottom edge is outside
  let x = sx, y = sy, d = 0;
  const pts: number[] = [];
  for (let guard = 0; guard < 4 * g.length; guard++) {
    pts.push(x, y);
    // at corner (x, y) heading d: look at the two cells ahead (left and right of the heading)
    const L = [[0, 0], [-1, 0], [-1, -1], [0, -1]][d], R = [[0, -1], [0, 0], [-1, 0], [-1, -1]][d];
    const left = inside(x + L[0], y + L[1]), right = inside(x + R[0], y + R[1]);
    if (left && right) d = (d + 3) % 4;          // turn right
    else if (!left && !right) d = (d + 1) % 4;   // turn left
    else if (!left && right) d = (d + 3) % 4;    // (a pinch: keep the region on the left)
    x += [1, 0, -1, 0][d]; y += [0, 1, 0, -1][d];
    if (x === sx && y === sy) break;
  }
  return pts;
}

/** Douglas-Peucker on a closed ring of (x, y) pairs */
function simplify(ring: number[], tol: number): number[] {
  const n = ring.length / 2;
  if (n < 4) return ring;
  const keep = new Uint8Array(n); keep[0] = 1;
  // split at the farthest point from the first so the ring is two open chains
  let far = 0, fd = -1;
  for (let k = 1; k < n; k++) { const d = Math.hypot(ring[2 * k] - ring[0], ring[2 * k + 1] - ring[1]); if (d > fd) { fd = d; far = k; } }
  keep[far] = 1;
  const rec = (a: number, b: number) => {
    const ax = ring[2 * a], ay = ring[2 * a + 1], bx = ring[2 * (b % n)], by = ring[2 * (b % n) + 1];
    const L = Math.hypot(bx - ax, by - ay) || 1e-9;
    let best = -1, bd = tol;
    for (let k = a + 1; k < b; k++) {
      const px = ring[2 * (k % n)], py = ring[2 * (k % n) + 1];
      const d = Math.abs((bx - ax) * (ay - py) - (ax - px) * (by - ay)) / L;
      if (d > bd) { bd = d; best = k; }
    }
    if (best >= 0) { keep[best % n] = 1; rec(a, best); rec(best, b); }
  };
  rec(0, far); rec(far, n);
  const out: number[] = [];
  for (let k = 0; k < n; k++) if (keep[k]) out.push(ring[2 * k], ring[2 * k + 1]);
  return out;
}

function piecesOf(b: Blow, cracks: Crack[], boundary: Float32Array | null): { pieces: Piece[]; freed: CrackPattern['freed']; holes: Float32Array[] } {
  const px = b.px ?? PX;
  // the raster: over what may come away (the outline, or the crushed core), a few cells round it, on the face
  let a0 = Infinity, a1 = -Infinity, c0 = Infinity, c1 = -Infinity;
  if (boundary) for (let k = 0; k < boundary.length; k += 2) { a0 = Math.min(a0, boundary[k]); a1 = Math.max(a1, boundary[k]); c0 = Math.min(c0, boundary[k + 1]); c1 = Math.max(c1, boundary[k + 1]); }
  else { const R = b.rc * 2.8; a0 = b.u - R; a1 = b.u + R; c0 = b.v - R; c1 = b.v + R; }
  const u0 = Math.max(0, a0 - 6 * px), v0 = Math.max(0, c0 - 6 * px), U1 = Math.min(b.w, a1 + 6 * px), V1 = Math.min(b.h, c1 + 6 * px);
  const gw = Math.max(1, Math.ceil((U1 - u0) / px)), gh = Math.max(1, Math.ceil((V1 - v0) / px));
  const g = new Int32Array(gw * gh).fill(1);
  for (const c of cracks) for (let k = 2; k < c.pts.length; k += 2)
    lineCells(g, gw, gh, (c.pts[k - 2] - u0) / px, (c.pts[k - 1] - v0) / px, (c.pts[k] - u0) / px, (c.pts[k + 1] - v0) / px, 0);
  const stack = new Int32Array(gw * gh), buf = new Int32Array(gw * gh), r = dice(b.seed ^ 0x3c6ef372);
  const pieces: Piece[] = [], mask = new Uint8Array(gw * gh);
  // (a region reaching the raster's side, or its top or foot where that is not the face's, goes on beyond it: held)
  const openFoot = v0 > 1e-6, openTop = V1 < b.h - 1e-6;
  let lab = 2;
  for (let c = 0; c < g.length; c++) {
    if (g[c] !== 1) continue;
    const n = fill(g, gw, gh, c, 1, lab, stack, buf);
    let su = 0, sv = 0, held = false;
    for (let q = 0; q < n; q++) {
      const k = buf[q], x = k % gw, y = (k - x) / gw; su += x; sv += y;
      if (x === 0 || x === gw - 1 || (y === 0 && openFoot) || (y === gh - 1 && openTop)) held = true;
    }
    const area = n * px * px, cu = u0 + (su / n + 0.5) * px, cv = v0 + (sv / n + 0.5) * px;
    let free = false;
    if (!held && boundary) {
      // (one of its own cells inside the outline: a region is wholly inside it or wholly out, the outline being a crack)
      const x = c % gw, y = (c - x) / gw;
      free = inside(boundary, u0 + (x + 0.5) * px, v0 + (y + 0.5) * px);
    } else if (!held && b.spall > 0) {
      const dc = Math.hypot(cu - b.u, cv - b.v);
      free = area < 0.006 && dc < b.rc * 1.6 && r() < b.spall * (1 - dc / (b.rc * 1.6));
    }
    if (free && n >= 4) {
      const ring = simplify(outline(g, gw, gh, lab, c), 2.2 * Math.min(1, 0.005 / px));
      const out = new Float32Array(ring.length);
      for (let k = 0; k < ring.length; k += 2) { out[k] = u0 + ring[k] * px; out[k + 1] = v0 + ring[k + 1] * px; }
      if (out.length >= 6) { pieces.push({ outline: out, area, cu, cv }); for (let q = 0; q < n; q++) mask[buf[q]] = 1; }
    }
    lab++;
  }
  // the holes: the freed cells grown by two (over the cracks between pieces), each run of them outlined
  const hole = new Int32Array(gw * gh);
  for (let c = 0; c < g.length; c++) if (mask[c]) {
    const x = c % gw, y = (c - x) / gw;
    for (let j = Math.max(0, y - 2); j <= Math.min(gh - 1, y + 2); j++) for (let i = Math.max(0, x - 2); i <= Math.min(gw - 1, x + 2); i++) hole[j * gw + i] = 1;
  }
  const holes: Float32Array[] = [];
  let hl = 2;
  for (let c = 0; c < hole.length; c++) {
    if (hole[c] !== 1) continue;
    fill(hole, gw, gh, c, 1, hl, stack);
    const ring = simplify(outline(hole, gw, gh, hl, c), 1.6 * Math.min(1, 0.005 / px));
    if (ring.length >= 6) { const h = new Float32Array(ring.length); for (let k = 0; k < ring.length; k += 2) { h[k] = u0 + ring[k] * px; h[k + 1] = v0 + ring[k + 1] * px; } holes.push(h); }
    hl++;
  }
  return { pieces, freed: { gw, gh, px, u0, v0, mask }, holes };
}

/** the cracks and the freed pieces a blow makes: the Rust kernel's (wasm/accra-gen fracture.rs) once it is loaded,
 *  this file's TypeScript before (the same method, line for line; the kernel is about five times faster) */
export function crackPattern(b: Blow): CrackPattern {
  const k = fractureKernel();
  return k ? crackPatternWasm(b, k.crack_pattern) : crackPatternTs(b);
}

function crackPatternWasm(b: Blow, run: NonNullable<ReturnType<typeof fractureKernel>>['crack_pattern']): CrackPattern {
  const t0 = performance.now();
  const p = Float64Array.from([b.w, b.h, b.u, b.v, b.ru, b.rv, b.peak, b.core, b.rc, b.bond?.[0] ?? 0, b.bond?.[1] ?? 0, b.open, b.breach, b.spall,
    b.hole?.[0] ?? 0, b.hole?.[1] ?? 0, b.chip?.[0] ?? 0, b.chip?.[1] ?? 0, b.chip?.[2] ?? 0, b.chip ? b.chip[3] : -1, b.px ?? PX, b.seed]);
  const o = run(p);
  try {
    const cp = o.crack_pts(), ch = o.crack_half(), ca = o.crack_at();
    const cracks: Crack[] = [];
    for (let i = 0; i + 1 < ca.length; i++) cracks.push({ pts: cp.slice(ca[i], ca[i + 1]), half: ch.slice(ca[i] / 2, ca[i + 1] / 2) });
    const pp = o.piece_pts(), pa = o.piece_at(), pi = o.piece_info(), pieces: Piece[] = [];
    for (let i = 0; i + 1 < pa.length; i++) pieces.push({ outline: pp.slice(pa[i], pa[i + 1]), area: pi[3 * i], cu: pi[3 * i + 1], cv: pi[3 * i + 2] });
    const hp = o.hole_pts(), ha = o.hole_at(), holes: Float32Array[] = [];
    for (let i = 0; i + 1 < ha.length; i++) holes.push(hp.slice(ha[i], ha[i + 1]));
    const fd = o.freed_dims(), bd = o.boundary();
    const freed = fd[0] > 0 ? { gw: fd[0], gh: fd[1], px: fd[2], u0: fd[3], v0: fd[4], mask: o.freed_mask() } : null;
    return { cracks, pieces, freed, holes, boundary: bd.length >= 6 ? bd : null, ms: [performance.now() - t0, 0, 0] };
  } finally { o.free(); }
}

function crackPatternTs(b: Blow): CrackPattern {
  const t0 = performance.now();
  const near = new Near(b.w, b.h), cracks: Crack[] = [];
  const poly = b.breach > 0 ? breachEdges(b, near, cracks) : b.hole ? holeEdge(b, near, cracks) : b.chip ? chipEdge(b, near, cracks) : null;
  const boundary = poly && poly.length >= 6 ? Float32Array.from(poly) : null;
  traceCracks(b, near, cracks);
  if (boundary) chunksIn(b, boundary, cracks);
  const t1 = performance.now();
  if (b.core > 0) crushCore(b, cracks);
  const t2 = performance.now();
  const got = boundary || b.spall > 0 ? piecesOf(b, cracks, boundary) : { pieces: [], freed: null, holes: [] };
  const t3 = performance.now();
  return { cracks, pieces: got.pieces, freed: got.freed, holes: got.holes, boundary, ms: [t1 - t0, t2 - t1, t3 - t2] };
}
