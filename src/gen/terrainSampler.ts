// Ground height shared by the main thread (camera, labels, picking fallbacks), the generation workers (building bases,
// roads) and, mirrored line for line, the terrain vertex shader (src/render/terrain.ts): Catmull-Rom bicubic on the
// 31.25 m detail heightmap, the 62.5 m ring heightmap outside it, cross-faded over the last 600 m inside the detail
// domain so there is no seam; then near the sea the coast model (coastHeight); then the ground laid flat under the
// roads (RoadBed: each road chunk's tile, at the terrain mesh's corners); then the grading (gradeAt), where roads were
// dug through higher ground. One function everywhere, so what is drawn is what everything else stands on.
// (The one place they differ: along the wall of a cutting the drawn mesh has its vertices moved onto the wall's line,
// so it is a vertical face there, where this is a step.)
import type { Bounds } from '../geo/frame';
import { SCULPT_N, SCULPT_P, SculptField, type SculptData } from './sculpt';

export interface HeightGrid {
  data: Uint16Array;      // north-first rows
  w: number;
  h: number;
  bounds: Bounds;
  res: number;
}

/**
 * The coast field (pipeline terrain.py coast_field), 15.625 m: per texel the signed distance to a smooth waterline
 * (dw, + on land), the signed distance to the bluff's mid-height line (s, + inland), the bluff's top and toe heights.
 * Values are the half floats the GPU texture holds. Only the texels where the model can act are kept here (per row a
 * column span, one texel of margin): anywhere else it leaves the ground as it is.
 */
export interface CoastGrid {
  bounds: Bounds;
  res: number;
  w: number;
  h: number;
  /**
   * per row: first stored column, end column, offset of the first stored texel in `data`, and sign bits for the GPU
   * texture's unstored texels (terrainMaps.ts coastTexels)
   */
  rows: Int32Array;
  /** dw, s, top, toe per stored texel */
  data: Float32Array;
}

/**
 * Grading (pipeline cuts.py -> public/data/v1/grade.bin): where a road was dug through higher ground (the N1 under the
 * Dimples roundabout, the N4 under the Legon roundabout, Ring Road under Ako Adjei) the 30 m heightmap has at best a
 * smeared dip. Each patch holds, per vertex of the finest terrain mesh (MESH_STEP, from the detail heightmap's
 * north-west corner), two surfaces as metres to add to the heightmap and the line between them: `hi`, the ground as it
 * was (level with the roundabout, the service roads beside the cutting), `lo`, the floor of the cutting, and `sd`, the
 * distance to the cutting's edge (negative inside). The ground is `lo` inside the edge and `hi` outside it: a vertical
 * step, as the retaining walls are. Between vertices each is linear on the mesh's own triangles (the diagonal runs
 * top-right to bottom-left), so the roads split on that mesh lie on it exactly. `hi` is zero along a patch's border.
 */
export interface GradePatch { i0: number; j0: number; w: number; h: number; hi: Float32Array; lo: Float32Array; sd: Float32Array }
export interface GradeField { x0: number; y1: number; res: number; patches: GradePatch[] }
/** patches the terrain shader takes (its rectangle uniforms; src/render/terrain.ts gradeIndex keeps a vertex from
 *  testing those not near it). 8 until 8 Nov 2026, when the Odaw's ten were past it and never drawn. */
export const GRADE_MAX = 32;
/** the grading's index (src/render/terrain.ts): mesh vertices a cell, each way (16: 125 m) */
export const GRADE_CELL = 16;

/** a patch field at the fraction (tx, ty) of the cell whose north-west vertex is `o`: linear on the mesh's triangles */
function gradeTri(d: Float32Array, o: number, w: number, tx: number, ty: number): number {
  const tr = d[o + 1], bl = d[o + w];
  if (tx + ty <= 1) return d[o] + (tr - d[o]) * tx + (bl - d[o]) * ty;
  const br = d[o + w + 1];
  return br + (bl - br) * (1 - tx) + (tr - br) * (1 - ty);
}

/**
 * metres the grading adds at (x, y): mirrored in the terrain vertex shader. `high` gives the ground as it was whatever
 * side of a cutting's edge the point is on (what a bridge over the cutting is level with).
 */
export function gradeAt(g: GradeField, x: number, y: number, high = false): number {
  const fu = (x - g.x0) / g.res, fv = (g.y1 - y) / g.res;
  for (const p of g.patches) {
    const qx = fu - p.i0, qy = fv - p.j0;
    if (!(qx >= 0 && qy >= 0 && qx <= p.w - 1 && qy <= p.h - 1)) continue;
    const i = Math.min(Math.floor(qx), p.w - 2), j = Math.min(Math.floor(qy), p.h - 2), tx = qx - i, ty = qy - j;
    const o = j * p.w + i;
    return gradeTri(high || gradeTri(p.sd, o, p.w, tx, ty) >= 0 ? p.hi : p.lo, o, p.w, tx, ty);
  }
  return 0;
}

export interface TerrainData {
  detail: HeightGrid;
  ring: HeightGrid;
  hOffset: number;
  hStep: number;
  coast?: CoastGrid;
  grade?: GradeField;
  /** the inland water bodies the pipeline flattened the ground under (terrain.bin meta.water) */
  water?: WaterBody[];
  /** the ground as sculpted in the editor (src/gen/sculpt.ts, world.json `sculpt`): added last, over everything */
  sculpt?: SculptData;
}

/** a water body as the pipeline lists them: its centre (local m), its size, and what OSM calls it */
/** an inland water body (terrain.bin's meta, pipeline terrain.py hydro): `level` its shore's (its surface is 0.3 m under
 *  it), (x, y) a point inside it */
export interface WaterBody { name?: string; kind: string; area_m2: number; x: number; y: number; level?: number; osm?: string }

/**
 * Coast model constants, mirrored in the terrain shader; the beach ones and the edge also in the pipeline (terrain.py
 * BEACH_*, COAST_EDGE). Beach: within `beachIn` m of the waterline the ground follows a 1:16 beach (1:29 under water),
 * blended back to the heightmap by `beachOut`. Bluff: a face `bluffK` x its height wide (8-30 m, ~35 degrees on
 * average) on the mid-height line, the plateau held at its top up to it and the beach cut to the toe in front of it,
 * blended back over 60-90 m.
 */
export const COAST = { up: 0.06, down: 0.035, beachIn: 20, beachOut: 45, edge: 300, bluffK: 1.4, fMin: 8, fMax: 30 } as const;
/** a texel takes part when |dw| or |s| is below these (anything further leaves the ground alone) */
export const COAST_ACTIVE = { dw: 60, s: 140 } as const;

function smoothstep(a: number, b: number, x: number): number {
  const t = x <= a ? 0 : x >= b ? 1 : (x - a) / (b - a);
  return t * t * (3 - 2 * t);
}

/** the coast model on one bilinear sample of the field; `fade` takes it out towards the field's edges */
export function coastModel(base: number, dw: number, s: number, top: number, toe: number, fade: number): number {
  const wb = (1 - smoothstep(COAST.beachIn, COAST.beachOut, Math.abs(dw))) * fade;
  let h = base + ((dw > 0 ? dw * COAST.up : dw * COAST.down) - base) * wb;
  const rise = top - toe;
  const f = Math.min(COAST.fMax, Math.max(COAST.fMin, COAST.bluffK * rise));
  const hb = toe + rise * smoothstep(-0.5, 0.5, s / f);
  const lo = Math.min(h, hb), hi = Math.max(h, hb);
  const hs = lo + (hi - lo) * smoothstep(-2, 2, s);
  const w = smoothstep(1, 3, rise) * (1 - smoothstep(f * 0.5 + 10, f * 0.5 + 70, s)) * smoothstep(-(f * 0.5 + 90), -(f * 0.5 + 40), s) * fade;
  h += (hs - h) * w;
  return h;
}

/** the ground near the sea (identity elsewhere), mirrored in the terrain vertex shader (coastH) */
export function coastHeight(c: CoastGrid, base: number, x: number, y: number): number {
  const fx = (x - c.bounds[0]) / c.res - 0.5, fy = (c.bounds[3] - y) / c.res - 0.5;
  if (!(fx >= 0 && fy >= 0 && fx < c.w - 1 && fy < c.h - 1)) return base;
  const i = Math.floor(fx), j = Math.floor(fy);
  const r0 = j * 4, r1 = r0 + 4;
  // both rows must hold columns i and i + 1; otherwise no texel of this sample is active
  if (i < c.rows[r0] || i + 1 >= c.rows[r0 + 1] || i < c.rows[r1] || i + 1 >= c.rows[r1 + 1]) return base;
  const tx = fx - i, ty = fy - j;
  const a = c.rows[r0 + 2] + (i - c.rows[r0]) * 4, b = c.rows[r1 + 2] + (i - c.rows[r1]) * 4, d = c.data;
  const ch = (k: number) => (d[a + k] * (1 - tx) + d[a + 4 + k] * tx) * (1 - ty) + (d[b + k] * (1 - tx) + d[b + 4 + k] * tx) * ty;
  const edge = Math.min(x - c.bounds[0], c.bounds[2] - x, y - c.bounds[1], c.bounds[3] - y);
  return coastModel(base, ch(0), ch(1), ch(2), ch(3), smoothstep(0, COAST.edge, edge));
}

/** width of the detail-to-ring cross-fade inside the detail domain (m) */
export const EDGE_FADE = 600;
/**
 * Finest terrain mesh spacing (a quarter of the detail heightmap's): LOD0 of the GPU terrain (src/render/terrain.ts)
 * and the grid roads are split on (src/gen/roads.ts), so close up both are the same linear pieces of the bicubic.
 */
export const MESH_STEP = 7.8125;

/** a cutting's trench, as the terrain's nodes meet it: the tiles it is held in, and how far a vertex can move onto its
 *  edge (gradeSnap in src/render/terrain.ts: the two finest levels, morphing) */
export const CUT_TILE = 125, GRADE_REACH = 1.4143 * 2 * MESH_STEP * 2;
/** the side of the squares the terrain's level over sculpted ground is drawn in (src/render/terrain.ts FINE_SIZE) */
const FINE_SQUARE = MESH_STEP * 10;
/** how far a road stands over sculpted ground (m). The road is split until it lies within SURF_UNDER of that ground
 *  (src/gen/roads.ts, 2 mm), and the ground is drawn from half floats (up to 1 mm off, under 4 m of sculpting), so
 *  without this the ground came through the road in whole triangles. It goes in over the first 2.5 cm of sculpting:
 *  no step where the sculpting ends */
const ROAD_CLEAR = 0.004, ROAD_CLEAR_RATE = 0.16;

export class TerrainSampler {
  private readonly dz: Float32Array;
  private readonly rz: Float32Array;

  private field: SculptField | null = null;

  /** the editor's sculpting (null: none) */
  get sculpt(): SculptField | null { return this.field; }
  set sculpt(f: SculptField | null) {
    this.field = f;
    if (f) f.curveOf = (ci, cj, out) => this.curveOver(f, ci, cj, out);
  }

  constructor(readonly t: TerrainData) {
    this.dz = toMetres(t.detail.data, t.hOffset, t.hStep);
    this.rz = toMetres(t.ring.data, t.hOffset, t.hStep);
    this.sculpt = t.sculpt ? new SculptField(t.sculpt, t.sculpt.tiles) : null;
  }

  /** a sculpted block's chords (src/gen/sculpt.ts drawnSculpt): at each lattice point the heightmaps' curve over the mesh
   *  triangle's edge it halves (as the terrain's vertex shader halves them: a cell's middle, its tr-bl diagonal); 0 on
   *  the mesh's own corners. Once a block and worker, about 17,000 heights. */
  private curveOver(f: SculptField, ci: number, cj: number, out: Float32Array): void {
    const P = SCULPT_P, c = f.d.chunk / SCULPT_N, x0 = f.d.x0 + ci * f.d.chunk, y0 = f.d.y0 + cj * f.d.chunk;
    for (let j = 0, o = 0; j < P; j++) for (let i = 0; i < P; i++, o++) out[o] = this.bareAt(x0 + i * c, y0 + j * c);
    for (let j = 1, row = P; j < P; j += 2, row += 2 * P) {
      // (rows between the mesh's: the odd points first, they read the even rows either side, still bare heights)
      for (let i = 0; i < P; i++) {
        const o = row + i, k = i & 1;
        out[o] -= 0.5 * (out[o - P - k] + out[o + P + k]);
      }
    }
    for (let j = 0, row = 0; j < P; j += 2, row += 2 * P) {
      for (let i = 1; i < P; i += 2) out[row + i] -= 0.5 * (out[row + i - 1] + out[row + i + 1]);
    }
    for (let j = 0, row = 0; j < P; j += 2, row += 2 * P) for (let i = 0; i < P; i += 2) out[row + i] = 0;
  }

  /** the heightmaps' rows [j0, j1) changed in place (the editor's sea bed: src/render/water/seaBed.ts): read again */
  reread(detail: readonly [number, number], ring: readonly [number, number]): void {
    const { hOffset: off, hStep: step } = this.t;
    for (const [z, g, [j0, j1]] of [[this.dz, this.t.detail, detail], [this.rz, this.t.ring, ring]] as const) {
      for (let k = j0 * g.w, e = j1 * g.w; k < e; k++) z[k] = off + g.data[k] * step;
    }
    this.field?.forgetChords();
    this.mesh = null;
  }

  /** the ground laid flat under the roads (RoadBed: the road chunks' tiles as they come; null: none). Where the
   *  roads are made (the generation workers) each job lays its own MeshGround on its chunk's tile instead. */
  bed: RoadBed | null = null;
  private mesh: MeshGround | null = null;
  private noFine: Set<number> | null = null;

  /** the terrain's level over sculpted ground is not drawn at (x, y): its square reaches a cutting's trench, which keeps
   *  the mesh it has (src/render/terrain.ts fineQuarter, overCut). The squares are listed the first time; O(1) after. */
  fineOff(x: number, y: number): boolean {
    const s = this.noFine ??= noFineSquares(this.t.grade);
    return s.size > 0 && s.has(fineKey(Math.floor(x / FINE_SQUARE), Math.floor(y / FINE_SQUARE)));
  }

  /** Height of the rendered terrain (bicubic, detail and ring cross-faded, then the coast model, then the ground laid
   *  flat under the roads, then the grading, then the sculpting). Where exactly the drawn triangles matter: drawnAt. */
  heightAt(x: number, y: number): number {
    const h = this.unsculptedAt(x, y);
    return this.sculpt ? h + this.sculpt.at(x, y) : h;
  }

  /** the terrain without the editor's sculpting (what a sculpt brush works over) */
  unsculptedAt(x: number, y: number): number {
    const h = this.bareAt(x, y) + (this.bed ? this.bed.at(x, y) : 0);
    return this.t.grade ? h + gradeAt(this.t.grade, x, y) : h;
  }

  /** the ground as it was beside a cutting, also over the cutting itself: the level of a bridge across it */
  highAt(x: number, y: number): number {
    let h = this.bareAt(x, y) + (this.bed ? this.bed.at(x, y) : 0);
    if (this.sculpt) h += this.sculpt.at(x, y);
    return this.t.grade ? h + gradeAt(this.t.grade, x, y, true) : h;
  }

  /** the heightmap's own ground (with the ground laid flat under the roads), with no grading at all */
  naturalAt(x: number, y: number): number {
    const h = this.bareAt(x, y) + (this.bed ? this.bed.at(x, y) : 0);
    return this.sculpt ? h + this.sculpt.at(x, y) : h;
  }

  /** the heightmaps and the coast model: the ground before it is laid flat under the roads, graded or sculpted */
  bareAt(x: number, y: number): number {
    const b = this.baseAt(x, y);
    return this.t.coast ? coastHeight(this.t.coast, b, x, y) : b;
  }

  /** The ground exactly as the terrain draws it (MeshGround: flat on the finest mesh's triangles), for a few points at
   *  a time (one MeshGround kept, on `bed`; made again after `reread`). Many points in a job: a MeshGround. */
  drawnAt(x: number, y: number, high = false): number {
    return (this.mesh ??= new MeshGround(this, this.bed)).at(x, y, high);
  }

  /** the heightmaps alone (no coast model) */
  baseAt(x: number, y: number): number {
    const d = this.t.detail.bounds;
    const edge = Math.min(x - d[0], d[2] - x, y - d[1], d[3] - y);
    if (edge <= 0) return bicubic(this.rz, this.t.ring, x, y);
    const hd = bicubic(this.dz, this.t.detail, x, y);
    if (edge >= EDGE_FADE) return hd;
    const k = smooth(edge / EDGE_FADE);
    return bicubic(this.rz, this.t.ring, x, y) * (1 - k) + hd * k;
  }

  /** bilinear on one grid (cheap; for coarse queries) */
  sample(g: HeightGrid, x: number, y: number): number {
    let fx = (x - g.bounds[0]) / g.res - 0.5;
    let fy = (g.bounds[3] - y) / g.res - 0.5;
    fx = fx < 0 ? 0 : fx > g.w - 1.001 ? g.w - 1.001 : fx;
    fy = fy < 0 ? 0 : fy > g.h - 1.001 ? g.h - 1.001 : fy;
    const i = fx | 0, j = fy | 0, tx = fx - i, ty = fy - j;
    const z = g === this.t.detail ? this.dz : this.rz;
    const o = j * g.w + i;
    return (z[o] * (1 - tx) + z[o + 1] * tx) * (1 - ty) + (z[o + g.w] * (1 - tx) + z[o + g.w + 1] * tx) * ty;
  }
}

/**
 * The ground is laid flat under the roads (Kobina, 5 Nov 2026: "Road surfaces are supposed to be flat ... why did you
 * change the road to match the ground and not the other way round, which would mean flatter ground"; "this flattening
 * should be done under roads only"; "manual road edits should handle this"). Each road chunk (src/gen/roads.ts
 * roadBed, from the surfaces it draws, the editor's included) marks the corners of the terrain mesh's cells its
 * surfaces touch, and a block of the mesh 2^L cells across (L = 1..FLAT_TOP: 15.6, 31.25, 62.5 m, the road generator's
 * coarser grids, roads.ts LEVELS) whose marked corners all stand within FLAT_TOL of its two big triangles has those
 * corners moved onto them. A road laid on it is then one flat piece a block instead of a piece between every crease of
 * the 7.8 m mesh; the ground off the roads does not move at all. The heightmaps (the 31 m bicubic of a 30 m survey)
 * wander by centimetres to a decimetre over 15 to 60 m almost everywhere, so the tolerance is what buys the triangles
 * (measured: docs/worklog/flush-roads-session.md). A chunk's own edges are left as they are, so two chunks never
 * disagree about the corners they share.
 */
export const FLAT_TOL = 0.10;
/** the coarsest block laid flat: 2^FLAT_TOP mesh cells (62.5 m), the road generator's coarsest grid */
export const FLAT_TOP = 3;
/** a road chunk's mesh cells a side (500 m / MESH_STEP) */
export const BED_N = 64;

/**
 * The ground laid flat under the roads, as the road chunks made it: per 500 m chunk a tile of BED_N x BED_N metres
 * added at its mesh corners (row 0 its north edge, column 0 its west edge; its east and south edges are the next
 * tiles'; its own edges are 0). O(1) from a point. Read live (a tile set or taken out shows at once).
 */
export class RoadBed {
  private readonly tiles: (Float32Array | undefined)[];
  readonly gx: number;
  readonly gy: number;
  private readonly x0: number;
  private readonly y1: number;
  /** tiles held */
  count = 0;

  constructor(detail: Bounds) {
    this.x0 = detail[0]; this.y1 = detail[3];
    const span = BED_N * MESH_STEP;
    this.gx = Math.round((detail[2] - detail[0]) / span);
    this.gy = Math.round((detail[3] - detail[1]) / span);
    this.tiles = new Array(this.gx * this.gy);
  }

  /** chunk (ci east, cj north from the south-west corner): its tile, or none */
  set(ci: number, cj: number, t: Float32Array | null): void {
    if (ci < 0 || cj < 0 || ci >= this.gx || cj >= this.gy) return;
    const k = ci * this.gy + cj, had = this.tiles[k] !== undefined;
    this.tiles[k] = t ?? undefined;
    this.count += (t ? 1 : 0) - (had ? 1 : 0);
  }

  tile(ci: number, cj: number): Float32Array | undefined {
    return ci >= 0 && cj >= 0 && ci < this.gx && cj < this.gy ? this.tiles[ci * this.gy + cj] : undefined;
  }

  forEach(f: (ci: number, cj: number, t: Float32Array) => void): void {
    for (let k = 0; k < this.tiles.length; k++) { const t = this.tiles[k]; if (t) f(Math.floor(k / this.gy), k % this.gy, t); }
  }

  /** metres added at the mesh corner (i east, j south of the detail domain's north-west corner) */
  corner(i: number, j: number): number {
    const bi = i >> 6, bj = j >> 6;
    if (i < 0 || j < 0 || bi >= this.gx || bj >= this.gy) return 0;
    const t = this.tiles[bi * this.gy + (this.gy - 1 - bj)];
    return t ? t[(j & 63) * BED_N + (i & 63)] : 0;
  }

  /** metres added at (x, y), flat on the mesh's triangles */
  at(x: number, y: number): number {
    if (!this.count) return 0;
    const fx = (x - this.x0) / MESH_STEP, fy = (this.y1 - y) / MESH_STEP;
    const i = Math.floor(fx), j = Math.floor(fy), tx = fx - i, ty = fy - j;
    if (tx + ty <= 1) {
      const tl = this.corner(i, j);
      return tl + (this.corner(i + 1, j) - tl) * tx + (this.corner(i, j + 1) - tl) * ty;
    }
    const br = this.corner(i + 1, j + 1);
    return br + (this.corner(i, j + 1) - br) * (1 - tx) + (this.corner(i + 1, j) - br) * (1 - ty);
  }
}

/**
 * Lay the ground flat under a chunk's roads. `i0`, `j0`: the chunk's north-west mesh corner; `mask`: (BED_N + 1)^2
 * corners, row 0 the north edge, 1 where a road surface touches a cell the corner is a corner of. A marked corner goes
 * onto the coarsest flat block it lies in (its edges included): onto that block's triangles through the block's own
 * corners as they are laid (a block's corner is moved only by a coarser block it lies in, and only if marked; in none,
 * as it was). So under a road a flat block is drawn as its two triangles exactly, and blocks of two sizes meet without
 * a crease. Returns the tile (metres added) or null when nothing moves. About 0.2 us a corner.
 */
export function levelChunk(t: TerrainSampler, i0: number, j0: number, mask: Uint8Array): Float32Array | null {
  const W = BED_N + 1, x0 = t.t.detail.bounds[0], y1 = t.t.detail.bounds[3];
  const bare = new Float64Array(W * W).fill(NaN), lv = new Float64Array(W * W).fill(NaN);
  const B = (u: number, v: number): number => {
    const k = v * W + u;
    let h = bare[k];
    if (h !== h) h = bare[k] = t.bareAt(x0 + (i0 + u) * MESH_STEP, y1 - (j0 + v) * MESH_STEP);
    return h;
  };
  const flags: Int8Array[] = [];
  for (let L = 0; L <= FLAT_TOP; L++) flags.push(new Int8Array((BED_N >> L) ** 2).fill(-1));
  const flat = (L: number, a: number, b: number): boolean => {
    const side = BED_N >> L;
    if (a < 0 || b < 0 || a >= side || b >= side) return false;
    const f = flags[L][b * side + a];
    if (f >= 0) return f === 1;
    const n = 1 << L, u0 = a * n, v0 = b * n;
    const tl = B(u0, v0), tr = B(u0 + n, v0), bl = B(u0, v0 + n), br = B(u0 + n, v0 + n);
    let any = false, ok = true;
    for (let v = 0; v <= n && ok; v++) {
      for (let u = 0; u <= n; u++) {
        if (!mask[(v0 + v) * W + u0 + u]) continue;
        any = true;
        const tx = u / n, ty = v / n;
        const lin = tx + ty <= 1 ? tl + (tr - tl) * tx + (bl - tl) * ty : br + (bl - br) * (1 - tx) + (tr - br) * (1 - ty);
        if (Math.abs(B(u0 + u, v0 + v) - lin) > FLAT_TOL) { ok = false; break; }
      }
    }
    flags[L][b * side + a] = any && ok ? 1 : 0;
    return any && ok;
  };
  const onBlock = (L: number, a: number, b: number, tx: number, ty: number): number => {
    const n = 1 << L, u0 = a * n, v0 = b * n;
    if (tx + ty <= 1) {
      const tl = level(u0, v0);
      return tl + (level(u0 + n, v0) - tl) * tx + (level(u0, v0 + n) - tl) * ty;
    }
    const br = level(u0 + n, v0 + n);
    return br + (level(u0, v0 + n) - br) * (1 - tx) + (level(u0 + n, v0) - br) * (1 - ty);
  };
  function level(u: number, v: number): number {
    const k = v * W + u;
    let h = lv[k];
    if (h === h) return h;
    h = NaN;
    if (mask[k] && u > 0 && v > 0 && u < BED_N && v < BED_N) {
      for (let L = FLAT_TOP; L >= 1; L--) {
        const n = 1 << L, ru = u & (n - 1), rv = v & (n - 1);
        if (ru === 0 && rv === 0) break;                // a corner of this level's blocks, and of every finer one's
        const a = (u - ru) / n, b = (v - rv) / n;
        if (flat(L, a, b)) h = onBlock(L, a, b, ru / n, rv / n);
        else if (ru === 0 && flat(L, a - 1, b)) h = onBlock(L, a - 1, b, 1, rv / n);
        else if (rv === 0 && flat(L, a, b - 1)) h = onBlock(L, a, b - 1, ru / n, 1);
        if (h === h) break;
      }
    }
    if (h !== h) h = B(u, v);
    lv[k] = h;
    return h;
  }
  const out = new Float32Array(BED_N * BED_N);
  let moved = false;
  for (let v = 1; v < BED_N; v++) {
    for (let u = 1; u < BED_N; u++) {
      if (!mask[v * W + u]) continue;
      const d = level(u, v) - B(u, v);
      out[v * BED_N + u] = d;
      if (d !== 0) moved = true;
    }
  }
  return moved ? out : null;
}

/** corners a MeshGround keeps (a power of two): 128 x 128, a 500 m chunk's and a ring round it */
const CORNERS = 1 << 14, EMPTY = 0xffffffff;

/**
 * The ground as the terrain draws it (Kobina, 5 Nov 2026: roads "slightly above ground ... wheels and peoples foots
 * sinking below the road onto the ground"): flat on the finest mesh's triangles, MESH_STEP from the detail heightmap's
 * north-west corner, the diagonal top-right to bottom-left (src/render/terrain.ts), with the corners' heights from the
 * sampler as the vertex shader takes them (the heightmaps and the coast model, laid flat under the roads by `bed`, the
 * road chunks' tiles, which the vertex shader adds from its atlas, src/render/bedAtlas.ts; then the sculpting) and the
 * grading added at the point (already flat on those triangles, with its step at a cutting's edge:
 * TerrainSampler.gradeAt). heightAt, the bicubic between the corners, stands up to 7 cm off these triangles in the
 * hills; a road laid on this lies on the triangles drawn under it and on the game's heightfield (src/gen/collide.ts),
 * made of the same corners. The bare corners are kept in a direct-mapped table (O(1), bounded); the road bed and the
 * sculpting are read live. After the heightmaps change, make a new one.
 */
export class MeshGround {
  private readonly x0: number;
  private readonly y1: number;
  private readonly nk = new Uint32Array(CORNERS).fill(EMPTY);
  private readonly nv = new Float64Array(CORNERS);

  constructor(readonly t: TerrainSampler, readonly bed: RoadBed | null = t.bed) {
    const d = t.t.detail.bounds;
    this.x0 = d[0]; this.y1 = d[3];
  }

  /** the heightmaps and the coast at the mesh's corner (i east, j south of the grid's north-west corner) */
  bare(i: number, j: number): number {
    const k = (((i + 32768) << 16) | (j + 32768)) >>> 0, s = (i & 127) | ((j & 127) << 7);
    if (this.nk[s] === k) return this.nv[s];
    const v = this.t.bareAt(this.x0 + i * MESH_STEP, this.y1 - j * MESH_STEP);
    this.nk[s] = k; this.nv[s] = v;
    return v;
  }

  /** the mesh's corner as drawn, without its grading: laid flat under the roads, and sculpted if `sculpted` */
  corner(i: number, j: number, sculpted = true): number {
    let v = this.bare(i, j);
    if (this.bed) v += this.bed.corner(i, j);
    const sc = sculpted ? this.t.sculpt : null;
    return sc ? v + sc.at(this.x0 + i * MESH_STEP, this.y1 - j * MESH_STEP) : v;
  }

  /** the ground drawn at (x, y); `high`: as it was beside a cutting, also over it (TerrainSampler.highAt) */
  at(x: number, y: number, high = false): number {
    const h = this.flatAt(x, y, true), g = this.t.t.grade;
    return g ? h + gradeAt(g, x, y, high) : h;
  }

  /** the ground drawn at (x, y) before its grading, sculpted or not: flat between the corners, the sculpting flat on
   *  its own lattice's triangles (half the size: the terrain's level over sculpted ground, whatever the preset draws
   *  from here, so play does not depend on it). Beside a cutting, where that level is not drawn: the mesh, sculpted. */
  flatAt(x: number, y: number, sculpted: boolean): number {
    const sc = sculpted ? this.t.sculpt : null;
    if (!sc) return this.meshAt(x, y, false);
    return this.t.fineOff(x, y) ? this.meshAt(x, y, true) : this.meshAt(x, y, false) + sc.drawnAt(x, y);
  }

  /** what a road lies on where the ground is sculpted: that ground, and ROAD_CLEAR over it */
  roadAt(x: number, y: number, high = false): number {
    const s = this.t.sculpt?.drawnAt(x, y) ?? 0;
    return this.at(x, y, high) + Math.min(ROAD_CLEAR, Math.abs(s) * ROAD_CLEAR_RATE);
  }

  /** flat between the mesh's corners, sculpted there or not */
  private meshAt(x: number, y: number, sculpted: boolean): number {
    const fx = (x - this.x0) / MESH_STEP, fy = (this.y1 - y) / MESH_STEP;
    const i = Math.floor(fx), j = Math.floor(fy), tx = fx - i, ty = fy - j;
    if (tx + ty <= 1) {
      const tl = this.corner(i, j, sculpted);
      return tl + (this.corner(i + 1, j, sculpted) - tl) * tx + (this.corner(i, j + 1, sculpted) - tl) * ty;
    }
    const br = this.corner(i + 1, j + 1, sculpted);
    return br + (this.corner(i, j + 1, sculpted) - br) * (1 - tx) + (this.corner(i + 1, j, sculpted) - br) * (1 - ty);
  }
}

const fineKey = (i: number, j: number) => (i + 65536) * 131072 + j + 65536;

/** the squares of FINE_SQUARE that touch a cutting's tiles, grown by GRADE_REACH (as src/render/terrain.ts cutRects) */
function noFineSquares(g: GradeField | undefined): Set<number> {
  const out = new Set<number>();
  if (!g) return out;
  const seen = new Set<number>(), s = FINE_SQUARE;
  for (const p of g.patches.slice(0, GRADE_MAX)) {
    const x0 = g.x0 + p.i0 * g.res, y1 = g.y1 - p.j0 * g.res;
    for (let jj = 0; jj < p.h; jj++) {
      for (let ii = 0; ii < p.w; ii++) {
        if (p.sd[jj * p.w + ii] >= 0) continue;
        const tx = Math.floor((x0 + ii * g.res) / CUT_TILE), ty = Math.floor((y1 - jj * g.res) / CUT_TILE), k = fineKey(tx, ty);
        if (seen.has(k)) continue;
        seen.add(k);
        const a = tx * CUT_TILE - GRADE_REACH, b = ty * CUT_TILE - GRADE_REACH, c = (tx + 1) * CUT_TILE + GRADE_REACH, d = (ty + 1) * CUT_TILE + GRADE_REACH;
        for (let j = Math.ceil(b / s) - 1; j <= Math.floor(d / s); j++) for (let i = Math.ceil(a / s) - 1; i <= Math.floor(c / s); i++) out.add(fineKey(i, j));
      }
    }
  }
  return out;
}

function toMetres(u: Uint16Array, off: number, step: number): Float32Array {
  const out = new Float32Array(u.length);
  for (let k = 0; k < u.length; k++) out[k] = off + u[k] * step;
  return out;
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

/** Catmull-Rom weights for the four taps around a fraction t */
function cr(t: number, out: number[]): void {
  const t2 = t * t, t3 = t2 * t;
  out[0] = 0.5 * (-t3 + 2 * t2 - t);
  out[1] = 0.5 * (3 * t3 - 5 * t2 + 2);
  out[2] = 0.5 * (-3 * t3 + 4 * t2 + t);
  out[3] = 0.5 * (t3 - t2);
}

const WX = [0, 0, 0, 0], WY = [0, 0, 0, 0];

/** texel centres sit at (i + 0.5) * res from the west / north edges; indices clamp at the borders */
function bicubic(z: Float32Array, g: HeightGrid, x: number, y: number): number {
  const fx = (x - g.bounds[0]) / g.res - 0.5, fy = (g.bounds[3] - y) / g.res - 0.5;
  const ix = Math.floor(fx), iy = Math.floor(fy);
  cr(fx - ix, WX);
  cr(fy - iy, WY);
  let acc = 0;
  for (let b = 0; b < 4; b++) {
    const r = Math.min(g.h - 1, Math.max(0, iy - 1 + b)) * g.w;
    let row = 0;
    for (let a = 0; a < 4; a++) row += z[r + Math.min(g.w - 1, Math.max(0, ix - 1 + a))] * WX[a];
    acc += row * WY[b];
  }
  return acc;
}
