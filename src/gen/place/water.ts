// A water body's two layers (src/editor/modules/water.tsx), made in the place worker: its bed, a sculpt layer that lays
// the ground inside below the water's level, falling away from the shore to the depth of its kind as the city's own
// water's does (INLAND_DEPTH), a 6 m shore just above it round the edge, then back to the ground as it was; and its
// water, the 10 m cells whose middles are inside (a river's out to 3 m past its edge, so a narrow one stays whole), at
// full strength in a paint layer of the water class. A body of the city's own (`orig`: the outline the
// pipeline made it with) reshaped smaller also has its dry ground: the pipeline's water cells within REACH of that
// outline that the new one leaves out, painted the land class most found round it (a layer that may paint over water:
// DRY), the ground there raised to the shore's height.
import { SCULPT_N, SCULPT_P, latticeOwners } from '../sculpt';
import { CELL, WATER_CLASS, cellsPerBlock } from '../groundPaint';
import type { TerrainSampler } from '../terrainSampler';
import type { Classes, FrameInfo } from '../../workers/place.worker';
import { bboxOf, inside, lengthOf, lineDist, ringDist, type Pt } from './geom';
import { distanceTo } from '../distance';

export const SHORE = 6, BLEND = 10, SHORE_UP = 0.3;
/** a body's bed falls away from its shore at INLAND_SLOPE to the depth of its kind, as the city's own do (keep in step
 *  with pipeline terrain.py INLAND_DEPTH, INLAND_SLOPE) */
export const INLAND_DEPTH: Record<string, number> = { reservoir: 9, lake: 4, water: 2.5, basin: 2.5, river: 3, canal: 2, lagoon: 1.8, pond: 1.8, fishpond: 1.2, oxbow: 1.5, salt_pond: 0.4 };
export const INLAND_SLOPE = 0.15;
/** how far (m) past a city body's own outline its water cells may be (the ground classes' 10 m cells and OSM's outline
 *  do not agree to the metre) */
export const REACH = 25;

export interface WaterJob {
  shape: 'lake' | 'river'; pts: Pt[]; level: number; level1?: number; width?: number;
  /** its bed's tiles as the ground has them now (left out of "the ground as it was") */
  mine?: Record<string, Float32Array>;
  /** a body of the city's own: the outline the pipeline made it with */
  orig?: Pt[];
  /** its kind (INLAND_DEPTH): how deep its bed goes */
  kind?: string;
  /** its bed shaped in the editor (BodyBed); none: its kind's depth at INLAND_SLOPE from the shore */
  bed?: BodyBed;
  /** the ground inside is already its bed (the city's own water, from the pipeline): any of it above the level is an
   *  island. Else (drawn water, laid into the ground) an island is ground the brushes raised above it */
  natural?: boolean;
}

/** A body's bed as the editor shapes it (its Properties, Bed): `depth` m below its level away from every shore (its
 *  outline's and its islands'); within `edge` m of a shore the water stays shallow (ISLAND_SHALLOW); past it the bed
 *  falls to its depth over `falloff` m, `taper` shaping the fall (0 at once and levelling out, 0.5 an even slope, 1
 *  gently and then steeply). The kind's own bed is depth INLAND_DEPTH, edge 0, falloff depth / INLAND_SLOPE, taper 0.5. */
export interface BodyBed { depth: number; edge: number; falloff: number; taper: number }
/** inside a body, ground standing more than this (m) above its level is an island: left as it is, its shore a shore,
 *  no water on it (Kobina, 17 Oct 2026: "an area within the water area but above the water level is an island").
 *  Drawn water is dug into the ground, which stands above its level, so there it is ground the sculpting raised so */
export const ISLAND = 1;
/** how deep the water is at a shore (m) */
const ISLAND_SHALLOW = 0.3;

/** a body's kind's bed as a BodyBed (what the editor's Bed fields start from) */
export function kindBed(kind: string): BodyBed {
  const full = INLAND_DEPTH[kind] ?? 2;
  return { depth: full, edge: 0, falloff: Math.round(full / INLAND_SLOPE), taper: 0.5 };
}

/** how far down the bed is (0 at the shore .. 1 at its depth) at `d` m from a shore */
function fall(d: number, b: BodyBed): number {
  const u = Math.min(1, Math.max(0, (d - b.edge) / Math.max(b.falloff, 0.5))), p = 1 + 6 * Math.abs(b.taper - 0.5);
  return b.taper < 0.5 ? 1 - (1 - u) ** p : u ** p;
}

export interface WaterTiles { bed: Record<string, Float32Array>; wet: Record<string, Uint8Array>; dry: Record<string, Uint8Array>; dryCls: number }

export function waterTiles(j: WaterJob, terrain: TerrainSampler, f: FrameInfo, classes: Classes | null = null): WaterTiles {
  const q = j.pts, river = j.shape === 'river', W = j.width ?? 16, L0 = j.level, L1 = j.level1 ?? L0, len = river ? lengthOf(q) : 1;
  const at = (x: number, y: number): { dd: number; lev: number } => {
    if (!river) return { dd: ringDist(x, y, q), lev: L0 };
    const r = lineDist(x, y, q);
    return { dd: r.d - W / 2, lev: L0 + (L1 - L0) * Math.min(1, r.s / len) };
  };
  const o = j.orig && j.orig.length >= 3 ? j.orig : null, full = INLAND_DEPTH[j.kind ?? (river ? 'river' : 'lake')] ?? 2;
  const box = bboxOf(o ? [...q, ...o] : q, (river ? W / 2 : 0) + SHORE + BLEND + REACH + 4);
  const clsAt = (x: number, y: number): number => {
    if (!classes) return -1;
    const i = Math.floor((x - classes.x0) / CELL), jj = Math.floor((classes.y1 - y) / CELL);
    return i < 0 || jj < 0 || i >= classes.w || jj >= classes.h ? -1 : classes.data[jj * classes.w + i] & 15;
  };
  /** the city's water that the new outline leaves out (at lattice point g): there the ground goes up to the shore's
   *  height */
  const cleared = (g: number, dd: number): boolean => !!o && dd > 0 && outsideOrig(g) <= REACH;
  // the bed, on the sculpt lattice: first the ground as it is (without this body's own bed) and where the water is, so
  // that the islands are known; then how far each point is from a shore (its outline's, or an island's); then the bed
  const bed: Record<string, Float32Array> = {}, c = f.chunk / SCULPT_N, own: [string, number][] = [['', 0], ['', 0], ['', 0], ['', 0]];
  const x0 = f.detail[0], y0 = f.detail[1];
  const gi0 = Math.floor((box[0] - x0) / c), gi1 = Math.ceil((box[2] - x0) / c), gj0 = Math.floor((box[1] - y0) / c), gj1 = Math.ceil((box[3] - y0) / c);
  const GW = gi1 - gi0 + 1, GH = gj1 - gj0 + 1, N = GW * GH;
  const curG = new Float32Array(N), ddG = new Float32Array(N), levG = new Float32Array(N), isl = new Uint8Array(N);
  // A lake's outline is rasterised on the lattice and the distance to it taken from the distance transform, measured
  // exactly only near it (the reservoir's outline has a thousand points and its box millions of lattice points)
  /** a ring rasterised on the lattice (1 inside) */
  const raster = (r: readonly Pt[]): Uint8Array => {
    const m = new Uint8Array(N), xs: number[] = [];
    for (let jj = gj0; jj <= gj1; jj++) {
      const py = y0 + jj * c;
      xs.length = 0;
      for (let k = 0, l = r.length - 1; k < r.length; l = k++) if ((r[l][1] > py) !== (r[k][1] > py)) xs.push(r[l][0] + ((py - r[l][1]) / (r[k][1] - r[l][1])) * (r[k][0] - r[l][0]));
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        for (let ii = Math.max(gi0, Math.ceil((xs[k] - x0) / c)), iN = Math.min(gi1, Math.floor((xs[k + 1] - x0) / c)); ii <= iN; ii++) m[(jj - gj0) * GW + ii - gi0] = 1;
      }
    }
    return m;
  };
  const invert = (m: Uint8Array): Uint8Array => { const r = new Uint8Array(N); for (let g = 0; g < N; g++) r[g] = 1 - m[g]; return r; };
  let inG: Uint8Array | null = null, dIn: Float32Array | null = null, dOut: Float32Array | null = null;
  if (!river) {
    inG = raster(q);
    dIn = distanceTo(invert(inG), GW, GH);
    dOut = distanceTo(inG, GW, GH);
  }
  // (and the outline the pipeline made a city body with, when it was reshaped: how far each point is outside it)
  const inO = o ? raster(o) : null, dOutO = inO ? distanceTo(inO, GW, GH) : null;
  /** distance (m) outside the city body's old outline at lattice point g (0 inside it) */
  const outsideOrig = (g: number): number => (inO![g] ? 0 : Math.max(0, (dOutO![g] - 0.5) * c));
  const near = SHORE + BLEND + 2 * c;
  const ddAt = (g: number, px: number, py: number): { dd: number; lev: number } => {
    if (!inG) return at(px, py);
    const e = inG[g] ? -(dIn![g] - 0.5) * c : (dOut![g] - 0.5) * c;
    return { dd: Math.abs(e) < near ? ringDist(px, py, q) : e, lev: L0 };
  };
  let islands = 0;
  for (let jj = gj0; jj <= gj1; jj++) {
    for (let ii = gi0; ii <= gi1; ii++) {
      const g = (jj - gj0) * GW + (ii - gi0), px = x0 + ii * c, py = y0 + jj * c;
      const n = latticeOwners(ii, jj, f.chunksX, f.chunksY, own);
      const k0 = n ? own[0][0] : '', o0 = n ? own[0][1] : 0;
      const raised = (terrain.sculpt?.at(px, py) ?? 0) - (n ? j.mine?.[k0]?.[o0] ?? 0 : 0), cur = terrain.unsculptedAt(px, py) + raised;
      const { dd, lev } = ddAt(g, px, py);
      curG[g] = cur; ddG[g] = dd; levG[g] = lev;
      if (dd <= 0 && cur > lev + ISLAND && (j.natural || raised > ISLAND)) { isl[g] = 1; islands++; }
    }
  }
  // (distance to the islands' shores, in lattice steps; the outline's is exact)
  const toIsland = islands ? distanceTo(isl, GW, GH) : null;
  const shape = j.bed ?? { depth: full, edge: 0, falloff: full / INLAND_SLOPE, taper: 0.5 };
  for (let jj = gj0; jj <= gj1; jj++) {
    for (let ii = gi0; ii <= gi1; ii++) {
      const n = latticeOwners(ii, jj, f.chunksX, f.chunksY, own);
      if (!n) continue;
      const g = (jj - gj0) * GW + (ii - gi0), cur = curG[g], dd = ddG[g], lev = levG[g];
      let t: number | null = null;
      if (isl[g]) t = null;
      else if (dd <= 0) {
        const d = Math.min(-dd, toIsland ? (toIsland[g] - 0.5) * c : Infinity);
        t = lev - Math.max(ISLAND_SHALLOW * Math.min(1, d / 2), shape.depth * fall(d, shape));
      } else if (dd <= SHORE) t = lev + SHORE_UP;
      else if (dd <= SHORE + BLEND) { const q = (dd - SHORE) / BLEND, k = q * q * (3 - 2 * q); t = lev + SHORE_UP + (cur - lev - SHORE_UP) * k; }
      if (cleared(g, dd)) t = Math.max(t ?? cur, lev + SHORE_UP);
      if (t === null || Math.abs(t - cur) < 0.005) continue;
      for (let k = 0; k < n; k++) {
        const [key, o] = own[k];
        (bed[key] ??= new Float32Array(SCULPT_P * SCULPT_P))[o] = t - cur;
      }
    }
  }
  /** the lattice point nearest (x, y), or -1 */
  const nearest = (x: number, y: number): number => {
    const ii = Math.round((x - x0) / c) - gi0, jj = Math.round((y - y0) / c) - gj0;
    return ii >= 0 && jj >= 0 && ii < GW && jj < GH ? jj * GW + ii : -1;
  };
  /** whether (x, y) is in the water's outline: a lake's from its raster away from the outline */
  const inWater = (x: number, y: number): boolean => {
    if (river) return lineDist(x, y, q).d < W / 2 + 3;
    const g = nearest(x, y);
    return g < 0 || Math.abs(ddG[g]) < 2 * c ? inside(x, y, q) : inG![g] === 1;
  };
  const onIsland = (x: number, y: number): boolean => { const g = islands ? nearest(x, y) : -1; return g >= 0 && isl[g] === 1; };
  // the water, on the 10 m ground cells; and the dry ground (with the land classes round the old outline counted)
  const nCell = cellsPerBlock(f.chunk), wet: Record<string, Uint8Array> = {}, dry: Record<string, Uint8Array> = {};
  const landCount = new Array<number>(WATER_CLASS).fill(0);
  for (let cj = Math.floor((box[1] - y0) / f.chunk); cj <= Math.floor((box[3] - y0) / f.chunk); cj++) {
    for (let ci = Math.floor((box[0] - x0) / f.chunk); ci <= Math.floor((box[2] - x0) / f.chunk); ci++) {
      if (ci < 0 || cj < 0 || ci >= f.chunksX || cj >= f.chunksY) continue;
      let t: Uint8Array | null = null, td: Uint8Array | null = null;
      for (let r = 0; r < nCell; r++) for (let i = 0; i < nCell; i++) {
        const x = x0 + ci * f.chunk + (i + 0.5) * CELL, y = y0 + cj * f.chunk + (r + 0.5) * CELL;
        if (x < box[0] || x > box[2] || y < box[1] || y > box[3]) continue;
        if (inWater(x, y) && !onIsland(x, y)) { (t ??= new Uint8Array(nCell * nCell))[r * nCell + i] = 255; continue; }
        if (!o) continue;
        const g = nearest(x, y), c = clsAt(x, y), od = g < 0 ? ringDist(x, y, o) : outsideOrig(g);
        if (c === WATER_CLASS && od <= REACH) (td ??= new Uint8Array(nCell * nCell))[r * nCell + i] = 255;
        else if (c >= 0 && c < WATER_CLASS && od > 5 && od < REACH + 20) landCount[c]++;
      }
      if (t) wet[`${ci},${cj}`] = t;
      if (td) dry[`${ci},${cj}`] = td;
    }
  }
  let dryCls = 1, most = 0;
  landCount.forEach((n, c) => { if (n > most) { most = n; dryCls = c; } });
  return { bed, wet, dry, dryCls };
}

// ------------------------------------------------------------------ a body's cells, for hiding it
/** cells along a tile's edge, of the tiles a body's cells are grouped by (src/render/gpuocean/hidden.ts) */
export const MASK_TILE = 64;
/** a body's water cells on the ground classes' grid (index j * w + i), grouped by tile: `keys` the tiles (tj * tiles
 *  across + ti, sorted), each one's cells (sorted) `cells[starts[k] .. starts[k + 1])` */
export interface WaterMask { keys: Uint32Array; starts: Uint32Array; cells: Uint32Array }
/** a body as pieces: outlines, and lines with a width (a river; the city's streams, several to a row). `painted`: its
 *  water is the editor's paint (drawn, or the city's reshaped), which these classes (the pipeline's) do not have */
export interface MaskBody { rings: Pt[][]; lines: { pts: Pt[]; width: number }[]; painted?: boolean }

/**
 * The water cells of a body: those whose middles are inside its outlines or within half its width of its lines (a
 * painted river's out to 3 m past its edge, as waterTiles paints it), and those one cell further out (the pipeline's
 * cells along its edge, which the outline need not hold), where the ground classes (the pipeline's) say water; inside
 * a painted body every cell. What the editor hides when a body's eye is shut (no water is laid on those cells).
 */
export function waterMask(b: MaskBody, c: Classes): WaterMask {
  const found: number[] = [];
  /** marks a piece's cells in its box (cells i0.., j0.., w across) */
  const piece = (box: readonly number[], fill: (m: Uint8Array, i0: number, j0: number, w: number, h: number) => void) => {
    const i0 = Math.max(0, Math.floor((box[0] - c.x0) / CELL)), i1 = Math.min(c.w - 1, Math.floor((box[2] - c.x0) / CELL));
    const j0 = Math.max(0, Math.floor((c.y1 - box[3]) / CELL)), j1 = Math.min(c.h - 1, Math.floor((c.y1 - box[1]) / CELL));
    if (i1 < i0 || j1 < j0) return;
    const w = i1 - i0 + 1, h = j1 - j0 + 1, m = new Uint8Array(w * h);
    fill(m, i0, j0, w, h);
    // (2 inside, 1 round it)
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const v = m[j * w + i], o = (j0 + j) * c.w + i0 + i;
      if (v && ((v === 2 && b.painted) || (c.data[o] & 15) === WATER_CLASS)) found.push(o);
    }
  };
  /** marks `v` on cells whose middles are within r of the polyline q (closed: back to its first point too) */
  const along = (q: Pt[], closed: boolean, r: number, v: number, m: Uint8Array, i0: number, j0: number, w: number, h: number) => {
    const n = Math.ceil(r / CELL);
    for (let k = 0; k + (closed ? 0 : 1) < q.length; k++) {
      const a = q[k], e = q[(k + 1) % q.length], steps = Math.max(1, Math.ceil(Math.hypot(e[0] - a[0], e[1] - a[1]) / (CELL / 2)));
      for (let t = 0; t <= steps; t++) {
        const x = a[0] + ((e[0] - a[0]) * t) / steps, y = a[1] + ((e[1] - a[1]) * t) / steps;
        const ci = Math.floor((x - c.x0) / CELL) - i0, cj = Math.floor((c.y1 - y) / CELL) - j0;
        for (let dj = -n; dj <= n; dj++) for (let di = -n; di <= n; di++) {
          const i = ci + di, j = cj + dj;
          if (i < 0 || j < 0 || i >= w || j >= h) continue;
          if (m[j * w + i] < v && Math.hypot(c.x0 + (i0 + i + 0.5) * CELL - x, c.y1 - (j0 + j + 0.5) * CELL - y) <= r) m[j * w + i] = v;
        }
      }
    }
  };
  for (const q of b.rings) {
    if (q.length < 3) continue;
    piece(bboxOf(q, CELL * 2), (m, i0, j0, w, h) => {
      // inside, by rows of cell middles
      const xs: number[] = [];
      for (let j = 0; j < h; j++) {
        const y = c.y1 - (j0 + j + 0.5) * CELL;
        xs.length = 0;
        for (let k = 0, l = q.length - 1; k < q.length; l = k++) if ((q[l][1] > y) !== (q[k][1] > y)) xs.push(q[l][0] + ((y - q[l][1]) / (q[k][1] - q[l][1])) * (q[k][0] - q[l][0]));
        xs.sort((u, v) => u - v);
        for (let k = 0; k + 1 < xs.length; k += 2) {
          for (let i = Math.max(0, Math.ceil((xs[k] - c.x0) / CELL - 0.5) - i0), iN = Math.min(w - 1, Math.floor((xs[k + 1] - c.x0) / CELL - 0.5) - i0); i <= iN; i++) m[j * w + i] = 2;
        }
      }
      along(q, true, CELL, 1, m, i0, j0, w, h);
    });
  }
  for (const l of b.lines) {
    if (l.pts.length < 2) continue;
    const r = l.width / 2 + CELL;
    piece(bboxOf(l.pts, r + CELL), (m, i0, j0, w, h) => {
      along(l.pts, false, l.width / 2 + 3, 2, m, i0, j0, w, h);
      along(l.pts, false, r, 1, m, i0, j0, w, h);
    });
  }
  // grouped by tile, each tile's cells in order, each cell once
  const across = Math.ceil(c.w / MASK_TILE), sorted = new Float64Array(found.length);
  for (let n = 0; n < found.length; n++) {
    const o = found[n], k = Math.floor(Math.floor(o / c.w) / MASK_TILE) * across + Math.floor((o % c.w) / MASK_TILE);
    sorted[n] = k * 2 ** 26 + o;
  }
  sorted.sort();
  const keys: number[] = [], starts: number[] = [], cells: number[] = [];
  for (let n = 0; n < sorted.length; n++) {
    if (n && sorted[n] === sorted[n - 1]) continue;
    const k = Math.floor(sorted[n] / 2 ** 26), o = sorted[n] - k * 2 ** 26;
    if (keys[keys.length - 1] !== k) { keys.push(k); starts.push(cells.length); }
    cells.push(o);
  }
  starts.push(cells.length);
  return { keys: Uint32Array.from(keys), starts: Uint32Array.from(starts), cells: Uint32Array.from(cells) };
}
