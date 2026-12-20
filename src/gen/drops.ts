// Dropped kerbs (Kobina, 25 Oct 2026: "there are areas where a curb and its pavement are lowered to the level of the
// road (for blind people) either at both sides of a pavement or one side (sloped up)"; his picture: a flush kerb, a
// 1:20 ramp across the footway, side tapers each end). Placed in the editor (src/editor/modules/drops.tsx), kept in the
// world edits (src/data/worldEdits.ts DropKerb), and laid by whatever kerb and pavement they stand on: the city's
// (src/gen/roads.ts: its kerb lines, raised sidewalks and medians, and the kerbs and pavements drawn in the editor)
// and the painted roads' (src/roads/sideMeshes.ts). This is the shape they agree on, as a field over the map: how far
// down (0 not at all .. 1 at the road's level) a kerb or a pavement is at a point, the lines the meshes must break on
// so the ramps are planar between them, and where the blister paving lies. Worker code; a few placed things a chunk,
// so a list is searched (each with its bounding box first).
import type { DropKerb } from '../data/worldEdits';
import type { Rgb } from './roadKinds';

/** the kerb's width: the pavement starts behind it (src/gen/roads.ts KERB_W) */
const BACK = 0.18;
/** a square end (ends 1 or 2): the step back up, short but not upright, so shared vertices weld */
const SQUARE = 0.05;
/** how far either side of a kerb's road face its kerb counts as this drop's (m) */
const KERB_REACH = 0.6;
const BUFF: Rgb = [206, 180, 128], RED: Rgb = [150, 58, 44];

interface D {
  ox: number; oy: number; tx: number; ty: number; nx: number; ny: number;
  half: number; behind: number; ahead: number; depth: number; level: boolean;
  tactile: Rgb | null; tw: number;
  bb: [number, number, number, number];
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

/** the part of a convex polygon (flat x, y) where nx * x + ny * y <= c */
function clip(p: number[], nx: number, ny: number, c: number): number[] {
  const out: number[] = [];
  const n = p.length / 2;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const fi = nx * p[2 * i] + ny * p[2 * i + 1] - c, fj = nx * p[2 * j] + ny * p[2 * j + 1] - c;
    if (fi <= 0) out.push(p[2 * i], p[2 * i + 1]);
    if ((fi < 0 && fj > 0) || (fi > 0 && fj < 0)) {
      const t = fi / (fi - fj);
      out.push(p[2 * i] + (p[2 * j] - p[2 * i]) * t, p[2 * i + 1] + (p[2 * j + 1] - p[2 * i + 1]) * t);
    }
  }
  return out;
}

/** the grid the drops are found by: a cell's side (m), at least; coarser where they spread over more than 512 cells a side */
const CELL = 8;

const NONE: readonly number[] = [];

export class DropField {
  private ds: D[] = [];
  /** (Kobina, 14 Nov 2026: a dropped kerb at every zebra's end put ~100 drops round a chunk in the busy blocks, each
   *  vertex of a raised surface or kerb asking every one of them: 0.34 -> 0.92 us a vertex) the drops whose footprint
   *  meets each cell of a grid over them, so a point asks those of its cell only, and a box those of its cells */
  private cell = CELL;
  private gx0 = 0;
  private gy0 = 0;
  private gw = 0;
  private cells = new Map<number, number[]>();
  private stamp: Uint32Array = new Uint32Array(0);
  private tick = 0;
  private readonly hit: number[] = [];

  constructor(drops: readonly DropKerb[]) {
    for (const r of drops) {
      if (r.hidden) continue;
      const a = (r.hd * Math.PI) / 180, tx = Math.sin(a), ty = Math.cos(a);
      const half = Math.max(0.2, r.len / 2), sl = Math.max(SQUARE, r.slope);
      const behind = r.ends === 1 ? sl : r.ends === 2 ? SQUARE : sl, ahead = r.ends === 2 ? sl : r.ends === 1 ? SQUARE : sl;
      const depth = Math.max(0.3, r.depth), reach = Math.max(half + behind, half + ahead) + 0.5, far = depth + BACK + 0.8;
      // (the bounding box of its footprint: along the kerb, from the road side to the far end of the ramp)
      const xs: number[] = [], ys: number[] = [];
      for (const u of [-reach, reach]) for (const v of [-1, far]) { xs.push(r.x + tx * u + ty * v); ys.push(r.y + ty * u - tx * v); }
      this.ds.push({ ox: r.x, oy: r.y, tx, ty, nx: ty, ny: -tx, half, behind, ahead, depth, level: !!r.level,
        tactile: r.tactile === 2 ? RED : r.tactile === 0 ? null : BUFF, tw: Math.max(0.3, r.tw ?? 0.8),
        bb: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] });
    }
    if (!this.ds.length) return;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const d of this.ds) { x0 = Math.min(x0, d.bb[0]); y0 = Math.min(y0, d.bb[1]); x1 = Math.max(x1, d.bb[2]); y1 = Math.max(y1, d.bb[3]); }
    this.cell = Math.max(CELL, (x1 - x0) / 512, (y1 - y0) / 512);
    this.gx0 = x0; this.gy0 = y0; this.gw = Math.floor((x1 - x0) / this.cell) + 1;
    this.ds.forEach((d, i) => {
      for (let gx = this.cx(d.bb[0]); gx <= this.cx(d.bb[2]); gx++) for (let gy = this.cy(d.bb[1]); gy <= this.cy(d.bb[3]); gy++) {
        const k = gy * this.gw + gx, l = this.cells.get(k);
        if (l) l.push(i); else this.cells.set(k, [i]);
      }
    });
    this.stamp = new Uint32Array(this.ds.length);
  }

  private cx(x: number): number { return Math.floor((x - this.gx0) / this.cell); }
  private cy(y: number): number { return Math.floor((y - this.gy0) / this.cell); }
  /** the drops whose footprint may hold (x, y) (shared, empty when none) */
  private at(x: number, y: number): readonly number[] {
    const gx = this.cx(x), gy = this.cy(y);
    if (gx < 0 || gy < 0 || gx >= this.gw) return NONE;
    return this.cells.get(gy * this.gw + gx) ?? NONE;
  }
  /** the drops whose footprint may meet the box, each once (into a list reused by the caller before the next ask) */
  private within(x0: number, y0: number, x1: number, y1: number): readonly number[] {
    const out = this.hit;
    out.length = 0;
    if (!this.ds.length) return out;
    if (++this.tick >= 0xffffffff) { this.stamp.fill(0); this.tick = 1; }
    const a = Math.max(0, this.cx(x0)), b = Math.min(this.gw - 1, this.cx(x1)), c = Math.max(0, this.cy(y0)), e = this.cy(y1);
    for (let gy = c; gy <= e; gy++) for (let gx = a; gx <= b; gx++) {
      const l = this.cells.get(gy * this.gw + gx);
      if (l) for (const i of l) if (this.stamp[i] !== this.tick) { this.stamp[i] = this.tick; out.push(i); }
    }
    return out;
  }

  get empty(): boolean { return !this.ds.length; }
  /** the drops as the road kernel takes them (wasm/accra-gen/src/roads/drops.rs, the same field in Rust) */
  rows(): Float64Array {
    const out: number[] = [];
    for (const d of this.ds) out.push(d.ox, d.oy, d.tx, d.ty, d.half, d.behind, d.ahead, d.depth, d.level ? 1 : 0, d.tactile ? 1 : 0, ...(d.tactile ?? [0, 0, 0]), d.tw, ...d.bb);
    return Float64Array.from(out);
  }

  /** whether any drop's footprint meets the box */
  near(x0: number, y0: number, x1: number, y1: number): boolean {
    for (const d of this.ds) if (d.bb[0] <= x1 && d.bb[2] >= x0 && d.bb[1] <= y1 && d.bb[3] >= y0) return true;
    return false;
  }

  /** along the kerb: 1 on the flush part, down to 0 at the ends of its tapers */
  private w(d: D, u: number): number {
    if (u >= -d.half && u <= d.half) return 1;
    return u > 0 ? clamp01(1 - (u - d.half) / d.ahead) : clamp01(1 - (-d.half - u) / d.behind);
  }

  /** how far down a pavement is here: 0 as laid .. 1 at the road's level */
  pave(x: number, y: number): number {
    let f = 0;
    for (const i of this.at(x, y)) {
      const d = this.ds[i];
      if (x < d.bb[0] || x > d.bb[2] || y < d.bb[1] || y > d.bb[3]) continue;
      const px = x - d.ox, py = y - d.oy, u = px * d.tx + py * d.ty, v = px * d.nx + py * d.ny;
      if (v < -KERB_REACH) continue;
      const r = d.level ? (v <= d.depth ? 1 : clamp01(1 - (v - d.depth) / SQUARE)) : v <= BACK ? 1 : clamp01(1 - (v - BACK) / d.depth);
      if (r > 0) f = Math.max(f, r * this.w(d, u));
    }
    return f;
  }

  /** how far down a kerb is at a point on its road face: 0 as laid .. 1 flush */
  kerb(x: number, y: number): number {
    let f = 0;
    for (const i of this.at(x, y)) {
      const d = this.ds[i];
      if (x < d.bb[0] || x > d.bb[2] || y < d.bb[1] || y > d.bb[3]) continue;
      const px = x - d.ox, py = y - d.oy, u = px * d.tx + py * d.ty, v = px * d.nx + py * d.ny;
      // (its own kerb; and with the whole pavement level, the kerb on its far side)
      if (Math.abs(v) <= KERB_REACH || (d.level && Math.abs(v - d.depth) <= KERB_REACH)) f = Math.max(f, this.w(d, u));
    }
    return f;
  }

  /** the blister paving's colour here, or null */
  tactile(x: number, y: number): Rgb | null {
    for (const i of this.at(x, y)) {
      const d = this.ds[i];
      if (!d.tactile || x < d.bb[0] || x > d.bb[2] || y < d.bb[1] || y > d.bb[3]) continue;
      const px = x - d.ox, py = y - d.oy, u = px * d.tx + py * d.ty, v = px * d.nx + py * d.ny;
      if (u < -d.half || u > d.half) continue;
      if (v >= BACK - 0.02 && v <= BACK + d.tw) return d.tactile;
      if (d.level && d.depth >= 2 * (BACK + d.tw) && v >= d.depth - BACK - d.tw && v <= d.depth - BACK + 0.02) return d.tactile;
    }
    return null;
  }

  /** the lines a drop's surfaces break on, in its frame: u (along) and v (across) values */
  private lines(d: D): { u: number[]; v: number[] } {
    const u = [-d.half - d.behind, -d.half, d.half, d.half + d.ahead];
    const v = d.level ? [d.depth, d.depth + SQUARE] : [BACK, BACK + d.depth];
    if (d.tactile) { v.push(BACK + d.tw); if (d.level && d.depth >= 2 * (BACK + d.tw)) v.push(d.depth - BACK - d.tw, d.depth - BACK); }
    return { u, v };
  }

  /** a convex piece (flat x, y pairs) cut on every break line of the drops it meets, into `out` (itself when none) */
  split(p: number[], out: number[][]): void {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]); }
    let cur = [p];
    // (in the drops' own order, as before the grid: the same pieces)
    const near = [...this.within(x0, y0, x1, y1)].sort((a, b) => a - b);
    for (const i of near) {
      const d = this.ds[i];
      if (d.bb[0] > x1 || d.bb[2] < x0 || d.bb[1] > y1 || d.bb[3] < y0) continue;
      const { u, v } = this.lines(d);
      // u = c: the line t . (p - o) = c; v = c: n . (p - o) = c
      const cuts: [number, number, number][] = [
        ...u.map((c): [number, number, number] => [d.tx, d.ty, c + d.tx * d.ox + d.ty * d.oy]),
        ...v.map((c): [number, number, number] => [d.nx, d.ny, c + d.nx * d.ox + d.ny * d.oy]),
      ];
      for (const [nx, ny, c] of cuts) {
        const next: number[][] = [];
        for (const q of cur) {
          let lo = Infinity, hi = -Infinity;
          for (let i = 0; i < q.length; i += 2) { const f = nx * q[i] + ny * q[i + 1] - c; lo = Math.min(lo, f); hi = Math.max(hi, f); }
          if (lo >= -1e-6 || hi <= 1e-6) { next.push(q); continue; }
          const a = clip(q, nx, ny, c), b = clip(q, -nx, -ny, -c);
          if (a.length >= 6) next.push(a);
          if (b.length >= 6) next.push(b);
        }
        cur = next;
      }
    }
    for (const q of cur) out.push(q);
  }

  /** parameters in (0, 1) where the segment p0-p1 crosses a break line, added to `out` (unsorted) */
  breaks(x0: number, y0: number, x1: number, y1: number, out: number[]): void {
    const bx0 = Math.min(x0, x1), bx1 = Math.max(x0, x1), by0 = Math.min(y0, y1), by1 = Math.max(y0, y1);
    for (const i of this.within(bx0, by0, bx1, by1)) {
      const d = this.ds[i];
      if (d.bb[0] > bx1 || d.bb[2] < bx0 || d.bb[1] > by1 || d.bb[3] < by0) continue;
      const { u, v } = this.lines(d);
      const ua = (x0 - d.ox) * d.tx + (y0 - d.oy) * d.ty, ub = (x1 - d.ox) * d.tx + (y1 - d.oy) * d.ty;
      const va = (x0 - d.ox) * d.nx + (y0 - d.oy) * d.ny, vb = (x1 - d.ox) * d.nx + (y1 - d.oy) * d.ny;
      for (const c of u) if ((ua - c) * (ub - c) < 0) out.push((c - ua) / (ub - ua));
      for (const c of v) if ((va - c) * (vb - c) < 0) out.push((c - va) / (vb - va));
    }
  }

  /** a line (x, y pairs) with a point added wherever it crosses a break line (the line itself when none) */
  densify(pts: Float64Array): Float64Array {
    const n = pts.length / 2, out: number[] = [], ts: number[] = [];
    let added = false;
    for (let i = 0; i < n; i++) {
      out.push(pts[2 * i], pts[2 * i + 1]);
      if (i + 1 >= n) break;
      const x0 = pts[2 * i], y0 = pts[2 * i + 1], x1 = pts[2 * i + 2], y1 = pts[2 * i + 3];
      ts.length = 0;
      this.breaks(x0, y0, x1, y1, ts);
      if (!ts.length) continue;
      ts.sort((a, b) => a - b);
      for (const t of ts) if (t > 1e-4 && t < 1 - 1e-4) { out.push(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t); added = true; }
    }
    return added ? Float64Array.from(out) : pts;
  }

  /** distances along a path (`at(s)` its point at s, `len` its length) where it passes a drop's break lines across the
   *  kerb: the painted roads' stations (sampled every `step` m, then refined) */
  stations(at: (s: number) => [number, number], len: number, step: number): number[] {
    const out: number[] = [];
    if (!this.ds.length) return out;
    let [px, py] = at(0), ps = 0;
    const ts: number[] = [];
    while (ps < len - 1e-6) {
      const s1 = Math.min(len, ps + step), [x, y] = at(s1);
      if (this.near(Math.min(px, x) - 1, Math.min(py, y) - 1, Math.max(px, x) + 1, Math.max(py, y) + 1)) {
        ts.length = 0;
        this.breaks(px, py, x, y, ts);
        for (const t of ts) out.push(ps + t * (s1 - ps));
      }
      px = x; py = y; ps = s1;
    }
    return out;
  }
}
