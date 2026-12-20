// Level crossings (docs/research/railways README D5, 02-level-crossings.md). Kobina, 10 Dec 2026: "where it meet's
// roads or other things, the infrastructure there (concrete ramp for cars, traffic signals etc) isn't built".
//
// Where a road on the ground crosses a railway, the road rises to the rails' heads on a table across it: a panel
// between and beside the rails at the heads' height, a groove inside each rail for the wheels' flanges (a check rail
// beyond it where the panel is paving), and a ramp up to it from each side, square to the track (a skewed road meets
// one wheel at a time, as a real skewed crossing does). The track lies on its ballast, its heads RAIL_TOP over the
// ground (src/rail/track.ts), and the road on the ground (src/gen/roadKinds.ts ROAD_Y): the table makes up the
// difference. (In town the photos show the road flat over track buried in the ground; the buried look, when the track
// is lowered there, takes the table down with it.)
//
// This file holds the crossings (pipeline/accra_pipeline/rail_track.py CROSS_OUT: the track's line across each, the
// road's extent along it and its direction, the finish, the kind), the table's shape across the track, and the table's
// height over the road at a point (liftAt: the street simulation's wheels and feet, src/workers/sim.worker.ts). The
// table drawn (src/gen/roads.ts layCrossing, in the street detail's mesh, which is the game's collision too) and the
// ground the street stands on are the one shape. No three.js here: the road and the simulation workers import it.
//
// Cost: the file is read once by each of those two workers (34 kB, 90 crossings); a table is a few hundred triangles in
// its chunk's street detail (no draw of its own); liftAt is a cell lookup, then a few multiplications for a point near a
// crossing and nothing elsewhere.

/** the rails' top over the ground or the formation the track lies on (src/rail/track.ts, src/rail/trains.ts) */
export const RAIL_TOP = 0.51;

/** the table's measures (m): the panel's top over the road where the road rises to the rails (the rails' heads are
 *  `headUp` over it: under the modelled rail's head on High and Ultra, the head itself on Low and Medium) and where the
 *  track comes down to the road instead (`flush`), the ramps' slope (rise over run), the panel past each rail's head,
 *  the flangeway inside each rail (wide, deep), a check rail's head, the trough a broken finish has along each rail
 *  (wide, deep), and how far the ramps' feet and the ends go under the road. The track's descent to a sunk crossing:
 *  over `ease` m along it past the table, across `dropW` m each side of its middle (the ballast's foot and more) */
export const XING = {
  top: RAIL_TOP - 0.006, headUp: 0.003, flush: 0.012, slope: 0.1, out: 0.6, fw: 0.065, fd: 0.045, check: 0.05,
  trough: 0.22, troughDepth: 0.04, sink: 0.012, ease: 20, dropW: 3,
  /** a road crossing at a sharper angle than this sine (17.5 degrees) is laid as at this one */ sinMin: 0.3,
} as const;

/** a crossing's finish between and beside the rails (rail_track.py finish_and_kind) */
export const FIN = { blocks: 0, timber: 1, tar: 2, earth: 3 } as const;
/** a crossing's kind: who stops the road for a train */
export const XKIND = { flagman: 0, barrier: 1, informal: 2 } as const;

export interface CrossingFile {
  version: number;
  crossings: { g: number; x0: number; y0: number; dx: number[]; dy: number[]; a: number; b: number; s: number; line: number;
    r: [number, number]; fin: number; kind: number; sink?: number; route?: [number, number] | null; cls: string; surf: string | null; node: number; way: number; name: string; step: number }[];
}

/** a rail head's width (m): 60E1 on the standard-gauge line, 80 lb (BS 80A) on the Cape gauge */
export const headWidth = (gauge: number): number => (gauge >= 1400 ? 0.072 : 0.0635);

const CELL = 32;
const cellKey = (i: number, j: number) => (i + 32768) * 65536 + (j + 32768);

export class Crossings {
  readonly n: number;
  /** per crossing: its line's points (x, y pairs) from `first` (a point's index), `count` of them, `step` m apart */
  readonly pts: Float64Array; readonly first: Int32Array; readonly count: Int32Array; readonly step: Float64Array;
  /** the road's extent along the line at the track's middle (m from the line's first point) */
  readonly a: Float64Array; readonly b: Float64Array;
  /** the skew: the road's edge moves `k` m along the track for each metre across it, to the left */
  readonly k: Float64Array;
  /** across the track (m from its middle): the rail's inner face (half the gauge), the panel's edge, the ramps' feet */
  readonly G: Float64Array; readonly T: Float64Array; readonly D: Float64Array;
  /** the panel's top over the road, and how far the track comes down to it (0: the road rises to the track instead).
   *  In town (`sink`, the old lines) the track is nearly level with the ground and the road runs flat over the rails
   *  (02-level-crossings.md 2.1: Dzorwulu, Circle); the new line stands on its full ballast bank and the road rises */
  readonly top: Float64Array; readonly drop: Float64Array;
  /** the track's direction at the crossing's middle (east, north), and the middle */
  readonly tx: Float64Array; readonly ty: Float64Array; readonly cx: Float64Array; readonly cy: Float64Array;
  readonly gauge: Int32Array; readonly fin: Uint8Array; readonly kind: Uint8Array;
  /** each crossing's box (x0 y0 x1 y1), its table's reach included */
  readonly box: Float64Array;
  /** the trains' route over it (routes.json's index, -1 where no train runs: rail_track.py route_at) and where on it
   *  (m, as src/rail/timetable.ts counts), and how long before a train the road is shut there (s: 45 to 60, its own) */
  readonly route: Int16Array; readonly rs: Float64Array; readonly warn: Float32Array;
  /** half the road's extent along the track (m, its sidewalks included), `rs` its middle: the train is on the road
   *  until its tail is this far past `rs` */
  readonly half: Float32Array;
  private readonly cells = new Map<number, number[]>();
  private readonly f2 = new Float64Array(2);

  constructor(f: CrossingFile) {
    const xs = f.crossings, n = xs.length;
    this.n = n;
    let total = 0;
    for (const x of xs) total += x.dx.length + 1;
    this.pts = new Float64Array(total * 2);
    this.first = new Int32Array(n); this.count = new Int32Array(n); this.step = new Float64Array(n);
    this.a = new Float64Array(n); this.b = new Float64Array(n); this.k = new Float64Array(n);
    this.G = new Float64Array(n); this.T = new Float64Array(n); this.D = new Float64Array(n);
    this.top = new Float64Array(n); this.drop = new Float64Array(n);
    this.tx = new Float64Array(n); this.ty = new Float64Array(n); this.cx = new Float64Array(n); this.cy = new Float64Array(n);
    this.gauge = new Int32Array(n); this.fin = new Uint8Array(n); this.kind = new Uint8Array(n);
    this.box = new Float64Array(n * 4);
    this.route = new Int16Array(n).fill(-1); this.rs = new Float64Array(n); this.warn = new Float32Array(n); this.half = new Float32Array(n);
    let o = 0;
    for (let i = 0; i < n; i++) {
      const x = xs[i], m = x.dx.length + 1;
      this.first[i] = o; this.count[i] = m; this.step[i] = x.step;
      // (centimetres from the point before)
      let xd = Math.round(x.x0 * 100), yd = Math.round(x.y0 * 100);
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let j = 0; j < m; j++) {
        if (j > 0) { xd += x.dx[j - 1]; yd += x.dy[j - 1]; }
        const px = xd / 100, py = yd / 100;
        this.pts[(o + j) * 2] = px; this.pts[(o + j) * 2 + 1] = py;
        if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py;
      }
      o += m;
      this.a[i] = x.a; this.b[i] = x.b; this.gauge[i] = x.g; this.fin[i] = x.fin; this.kind[i] = x.kind;
      if (x.route) { this.route[i] = x.route[0]; this.rs[i] = x.route[1]; }
      this.half[i] = Math.abs(x.b - x.a) / 2;
      // (the flagman stops the road 45 to 60 s before a train: 02-level-crossings.md 3, the one report with a time)
      this.warn[i] = 45 + 15 * (((Math.imul(i + 1, 0x9E3779B1) >>> 8) & 0xffff) / 0xffff);
      const G = x.g / 2000, sunk = x.sink === 1;
      this.top[i] = sunk ? XING.flush : XING.top;
      this.drop[i] = sunk ? XING.top - XING.flush : 0;
      this.G[i] = G; this.T[i] = G + headWidth(x.g) + XING.out; this.D[i] = this.T[i] + this.top[i] / XING.slope;
      // the track's direction at the middle, and the skew from the road's direction
      const p = this.f2;
      this.point(i, (x.a + x.b) / 2, 0, p);
      this.cx[i] = p[0]; this.cy[i] = p[1];
      this.dir(i, (x.a + x.b) / 2, p);
      const tx = p[0], ty = p[1];
      this.tx[i] = tx; this.ty[i] = ty;
      const [rx, ry] = x.r;
      // (along the road's edge: rt m along the track for each rn m across it, to the left of the track)
      const rt = rx * tx + ry * ty;
      let rn = -rx * ty + ry * tx;
      if (Math.abs(rn) < XING.sinMin) rn = rn < 0 ? -XING.sinMin : XING.sinMin;
      this.k[i] = rt / rn;
      const D = Math.max(this.D[i], this.drop[i] > 0 ? XING.dropW : 0) + 0.5;
      this.box.set([x0 - D, y0 - D, x1 + D, y1 + D], i * 4);
      for (let ci = Math.floor((x0 - D) / CELL); ci <= Math.floor((x1 + D) / CELL); ci++) {
        for (let cj = Math.floor((y0 - D) / CELL); cj <= Math.floor((y1 + D) / CELL); cj++) {
          const key = cellKey(ci, cj);
          let l = this.cells.get(key);
          if (!l) this.cells.set(key, (l = []));
          l.push(i);
        }
      }
    }
  }

  /** the crossings in `url`, or null (none, or no file: a city built before them) */
  static async load(url: string): Promise<Crossings | null> {
    try {
      const r = await fetch(url);
      if (!r.ok) return null;
      const f = (await r.json()) as CrossingFile;
      return f.crossings?.length ? new Crossings(f) : null;
    } catch {
      return null;
    }
  }

  /** the line's direction (a unit vector, east and north) at `s` m along crossing i's line, into `out` */
  dir(i: number, s: number, out: Float64Array | number[]): void {
    const m = this.count[i], o = this.first[i] * 2, st = this.step[i];
    const j = Math.max(0, Math.min(m - 2, Math.floor(s / st)));
    const dx = this.pts[o + (j + 1) * 2] - this.pts[o + j * 2], dy = this.pts[o + (j + 1) * 2 + 1] - this.pts[o + j * 2 + 1];
    const l = Math.hypot(dx, dy) || 1;
    out[0] = dx / l; out[1] = dy / l;
  }

  /** the point `s` m along crossing i's line and `d` m to the left of it (east, north), into `out`. Across: square to
   *  the line where it is, the normals blended between the points so that the strips beside a curving line stay whole */
  point(i: number, s: number, d: number, out: Float64Array | number[]): void {
    const m = this.count[i], o = this.first[i] * 2, st = this.step[i];
    const f = Math.max(0, Math.min(m - 1.000001, s / st)), j = Math.min(m - 2, Math.floor(f)), t = f - j;
    const ax = this.pts[o + j * 2], ay = this.pts[o + j * 2 + 1], bx = this.pts[o + (j + 1) * 2], by = this.pts[o + (j + 1) * 2 + 1];
    // (the line's direction at each of the two points: the mean of the segments either side)
    const ja = Math.max(0, j - 1), jb = Math.min(m - 1, j + 2);
    let ux = bx - this.pts[o + ja * 2], uy = by - this.pts[o + ja * 2 + 1];
    let vx = this.pts[o + jb * 2] - ax, vy = this.pts[o + jb * 2 + 1] - ay;
    const ul = Math.hypot(ux, uy) || 1, vl = Math.hypot(vx, vy) || 1;
    ux /= ul; uy /= ul; vx /= vl; vy /= vl;
    let nx = -(uy + (vy - uy) * t), ny = ux + (vx - ux) * t;
    const nl = Math.hypot(nx, ny) || 1;
    nx /= nl; ny /= nl;
    out[0] = ax + (bx - ax) * t + nx * d; out[1] = ay + (by - ay) * t + ny * d;
  }

  /** a map point's place by crossing i: `s` m along its line (by the nearest segment) and `d` m to the left of it, into
   *  `out` */
  frame(i: number, x: number, y: number, out: Float64Array | number[]): void {
    const m = this.count[i], o = this.first[i] * 2, st = this.step[i];
    // (from the middle's direction a first guess, then the nearest of the segments round it)
    const sm = (this.a[i] + this.b[i]) / 2, g = sm + (x - this.cx[i]) * this.tx[i] + (y - this.cy[i]) * this.ty[i];
    const j0 = Math.max(0, Math.min(m - 2, Math.floor(g / st)));
    let best = Infinity, bs = 0, bd = 0;
    for (let j = Math.max(0, j0 - 2); j <= Math.min(m - 2, j0 + 2); j++) {
      const ax = this.pts[o + j * 2], ay = this.pts[o + j * 2 + 1];
      const ex = this.pts[o + (j + 1) * 2] - ax, ey = this.pts[o + (j + 1) * 2 + 1] - ay;
      const l2 = ex * ex + ey * ey || 1, l = Math.sqrt(l2);
      const tt = ((x - ax) * ex + (y - ay) * ey) / l2, tc = Math.max(0, Math.min(1, tt));
      const px = ax + ex * tc - x, py = ay + ey * tc - y, d2 = px * px + py * py;
      if (d2 < best) { best = d2; bs = (j + tt) * st; bd = (ex * (y - ay) - ey * (x - ax)) / l; }
    }
    out[0] = bs; out[1] = bd;
  }

  /** the table's height over the road `e` m from the track's middle (crossing i): the panel's top, then the ramp down */
  liftAcross(i: number, e: number): number {
    const T = this.T[i], D = this.D[i], top = this.top[i];
    return e <= T ? top : e < D ? top * (D - e) / (D - T) : 0;
  }

  /** how far the track comes down at (x, y) to the sunk crossings near it (0 elsewhere): the whole drop under the table
   *  (its skewed corners too), easing back up over XING.ease m along the track. The modelled track's samples, the
   *  ballast, Low's merged sleepers and rails and the trains all take it off the ground they lie on */
  dropAt(x: number, y: number): number {
    const l = this.cells.get(cellKey(Math.floor(x / CELL), Math.floor(y / CELL)));
    if (!l) return 0;
    let h = 0;
    const f = this.f2;
    for (const i of l) {
      const dr = this.drop[i];
      if (dr <= h) continue;
      const b = this.box;
      if (x < b[i * 4] || y < b[i * 4 + 1] || x > b[i * 4 + 2] || y > b[i * 4 + 3]) continue;
      this.frame(i, x, y, f);
      if (Math.abs(f[1]) > XING.dropW) continue;
      const sk = Math.abs(this.k[i]) * this.T[i];
      const out = Math.max(0, this.a[i] - sk - f[0], f[0] - this.b[i] - sk);
      if (out >= XING.ease) continue;
      const t = out / XING.ease;
      h = Math.max(h, dr * (1 - t * t * (3 - 2 * t)));
    }
    return h;
  }

  /** whether any table's box meets this one */
  near(x0: number, y0: number, x1: number, y1: number): boolean {
    const b = this.box;
    for (let i = 0; i < this.n; i++) if (b[i * 4] <= x1 && b[i * 4 + 2] >= x0 && b[i * 4 + 1] <= y1 && b[i * 4 + 3] >= y0) return true;
    return false;
  }
  /** the table's height over the road at (x, y): the highest of the tables there (0 off every table). The street's
   *  wheels and feet stand on it; the grooves are left out (a wheel spans them) */
  liftAt(x: number, y: number): number {
    const l = this.cells.get(cellKey(Math.floor(x / CELL), Math.floor(y / CELL)));
    if (!l) return 0;
    let h = 0;
    const f = this.f2;
    for (const i of l) {
      const b = this.box;
      if (x < b[i * 4] || y < b[i * 4 + 1] || x > b[i * 4 + 2] || y > b[i * 4 + 3]) continue;
      this.frame(i, x, y, f);
      const d = f[1], e = Math.abs(d);
      if (e >= this.D[i]) continue;
      const s = f[0], sh = this.k[i] * d;
      if (s < this.a[i] + sh || s > this.b[i] + sh) continue;
      h = Math.max(h, this.liftAcross(i, e));
    }
    return h;
  }

  /** a ballast line's end at (x, y), heading (ux, uy) out of it, at or short of a crossing's table on the same track
   *  (the roads stage ends the railway's lines at the tables' ends, the sidewalks no longer over them since 10 Dec; a
   *  bank's last section exactly at the table's end lies within it, where a sunk crossing's ballast is under the
   *  ground, so the bank only came up out of it 2 m on: rails over bare earth at L3): the crossing, and from and to
   *  along its line into `out`, `to` just clear of the table's end at the middle (half its skew over `w` m to either
   *  side, and 3 cm), and 1 when that is ahead of the end, -1 when behind it (the end to be drawn back). -1 when no
   *  table's end is within 3 m behind or 15 m ahead */
  reachTable(x: number, y: number, ux: number, uy: number, w: number, out: number[] | Float64Array): number {
    const l = this.cells.get(cellKey(Math.floor(x / CELL), Math.floor(y / CELL)));
    if (!l) return -1;
    const f = this.f2, b = this.box, d = [0, 0];
    for (const i of l) {
      if (x < b[i * 4] || y < b[i * 4 + 1] || x > b[i * 4 + 2] || y > b[i * 4 + 3]) continue;
      this.frame(i, x, y, f);
      if (Math.abs(f[1]) > this.G[i] + 0.5) continue;
      const s = f[0], sk = 0.5 * Math.abs(this.k[i]) * w + 0.03;
      this.dir(i, s, d);
      const toward = ux * d[0] + uy * d[1] > 0;
      const to = toward ? this.a[i] - sk : this.b[i] + sk, gap = toward ? to - s : s - to;
      if (gap < -3 || gap > 15 || Math.abs(gap) < 0.01) continue;
      out[0] = s; out[1] = to; out[2] = gap > 0 ? 1 : -1;
      return i;
    }
    return -1;
  }

  /** whether (x, y) is on a crossing's track: within its reach (D) and `pad` m more of the track's middle, anywhere
   *  along its line (60 m or so, past the table: a median between two roads' tables is on it). The walls stop there (a
   *  median's guard rail: gen.worker.ts wallCutsAt), as the roads' guardrails and kerbs do (`across`) */
  onTrack(x: number, y: number, pad: number): boolean {
    const l = this.cells.get(cellKey(Math.floor(x / CELL), Math.floor(y / CELL)));
    if (!l) return false;
    const f = this.f2, b = this.box;
    for (const i of l) {
      if (x < b[i * 4] || y < b[i * 4 + 1] || x > b[i * 4 + 2] || y > b[i * 4 + 3]) continue;
      this.frame(i, x, y, f);
      if (Math.abs(f[1]) < this.D[i] + pad && f[0] >= 0 && f[0] <= (this.count[i] - 1) * this.step[i]) return true;
    }
    return false;
  }

  /** where a line (x, y pairs) crosses a crossing's track: the stretches along it (m from its first point) within the
   *  table's reach (D) and `pad` m more of the track's middle, measured square to the track, merged and in order, into
   *  `out` as from, to pairs (empty: it crosses none). A roadside drain stops either side of them: a culvert carries it
   *  under the track (roads.ts) */
  across(pts: Float64Array, pad: number, out: number[]): void {
    out.length = 0;
    const n = pts.length / 2;
    if (n < 2) return;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let j = 0; j < n; j++) {
      x0 = Math.min(x0, pts[2 * j]); x1 = Math.max(x1, pts[2 * j]); y0 = Math.min(y0, pts[2 * j + 1]); y1 = Math.max(y1, pts[2 * j + 1]);
    }
    const b = this.box, P = this.pts;
    for (let i = 0; i < this.n; i++) {
      if (b[i * 4] > x1 || b[i * 4 + 2] < x0 || b[i * 4 + 1] > y1 || b[i * 4 + 3] < y0) continue;
      const m = this.count[i], o = this.first[i] * 2;
      for (let q = 0, acc = 0; q < n - 1; q++) {
        const px = pts[2 * q], py = pts[2 * q + 1], ex = pts[2 * q + 2] - px, ey = pts[2 * q + 3] - py, l = Math.hypot(ex, ey);
        for (let j = 0; l > 0 && j < m - 1; j++) {
          const ax = P[o + 2 * j], ay = P[o + 2 * j + 1], fx = P[o + 2 * j + 2] - ax, fy = P[o + 2 * j + 3] - ay;
          const den = ex * fy - ey * fx;
          if (Math.abs(den) < 1e-9) continue;
          const t = ((ax - px) * fy - (ay - py) * fx) / den, u = ((ax - px) * ey - (ay - py) * ex) / den;
          if (t < 0 || t > 1 || u < 0 || u > 1) continue;
          // (along the line, the reach square to the track over the sine of the angle between them, at most 12 m)
          const sin = Math.abs(den) / (l * (Math.hypot(fx, fy) || 1)), h = Math.min(12, (this.D[i] + pad) / Math.max(0.25, sin));
          out.push(acc + t * l - h, acc + t * l + h);
        }
        acc += l;
      }
    }
    if (out.length <= 2) return;
    // (in order of their starts, the overlapping ones merged)
    const pairs: [number, number][] = [];
    for (let k = 0; k < out.length; k += 2) pairs.push([out[k], out[k + 1]]);
    pairs.sort((p, q) => p[0] - q[0]);
    out.length = 0;
    for (const [f, t] of pairs) {
      if (out.length && f <= out[out.length - 1]) out[out.length - 1] = Math.max(out[out.length - 1], t);
      else out.push(f, t);
    }
  }

  /** crossing i's strip of track, where the raised sidewalks stop (roads.ts crossingAreas) and a walker stands on the
   *  panel (the street sim's Graph::kerb_keep): from and to along its line (m, the road's extent and 3 m more past its
   *  skewed edges) and its half width across, into `out`: the ramps' feet and as far again as the kerbs are cut back
   *  from them (roads.ts kerbAlong: their width and 0.3 m), so a sidewalk ends where its kerb does (L4, 10 Dec: it ran
   *  on 1 to 2 m past the kerb's end, its dark side face to the road) */
  strip(i: number, out: number[] | Float64Array): void {
    const w = this.D[i] + 0.48, sk = Math.abs(this.k[i]) * w + 3;
    out[0] = Math.max(0, this.a[i] - sk); out[1] = Math.min((this.count[i] - 1) * this.step[i], this.b[i] + sk); out[2] = w;
  }

  /** the crossings whose middle is in the box (x0 y0 x1 y1, x1 and y1 left out), into `out` */
  within(x0: number, y0: number, x1: number, y1: number, out: number[]): void {
    out.length = 0;
    for (let i = 0; i < this.n; i++) if (this.cx[i] >= x0 && this.cx[i] < x1 && this.cy[i] >= y0 && this.cy[i] < y1) out.push(i);
  }
}
