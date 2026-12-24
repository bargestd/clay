// Ground height shared by the main thread (camera, labels, picking fallbacks), the generation workers (building bases,
// roads) and, mirrored line for line, the terrain vertex shader (src/render/terrain.ts): Catmull-Rom bicubic on the
// 31.25 m detail heightmap, the 62.5 m ring heightmap outside it, cross-faded over the last 600 m inside the detail
// domain so there is no seam; then near the sea the coast model (coastHeight); then the ground laid flat under the
// roads (RoadBed: each road chunk's tile, at the terrain mesh's corners); then the grading (gradeAt), where roads were
// dug through higher ground. One function everywhere, so what is drawn is what everything else stands on.
// All of it is Rust since 19 Dec 2026 (wasm/accra-ground, through src/gen/groundKernel.ts: CLAUDE.md "everything that can
// be Rust/wasm is"), held once a page or worker, bit for bit what the TypeScript here gave (tools/terrain/lookups.mjs):
// a height is one call, about half what it took here; many at once go in a batch, and the kernels in wasm/accra-gen read
// it with no call at all. What is left here is the data's shape, the constants the shader mirrors, and the hand-over.
// (The one place they differ: along the wall of a cutting the drawn mesh has its vertices moved onto the wall's line,
// so it is a vertical face there, where this is a step.)
import type { Bounds } from '../geo/frame';
import { groundApi, groundF64, groundMemory, type GroundBed, type GroundMesh, type GroundTerrain } from './groundKernel';
import { SculptField, type SculptData } from './sculpt';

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
  /** the beaches' beds under the surf (src/render/water/beach.ts beachRow; Quality.surf). None: the shallows as they were */
  beach?: Float64Array;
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

export class TerrainSampler {
  /** the ground in the kernel's memory (wasm/accra-ground GroundTerrain): what the Rust of wasm/accra-gen reads */
  readonly k: GroundTerrain;
  private field: SculptField | null = null;
  private laid: RoadBed | null = null;

  /** the editor's sculpting (null: none) */
  get sculpt(): SculptField | null { return this.field; }
  set sculpt(f: SculptField | null) {
    this.field = f;
    if (f) f.attach(this.k); else this.k.sculpt(0, 0, 1, 0, 0);
  }

  /** the ground laid flat under the roads (RoadBed: the road chunks' tiles as they come; null: none). Where the
   *  roads are made (the generation workers) each job lays its own MeshGround on its chunk's tile instead. */
  get bed(): RoadBed | null { return this.laid; }
  set bed(b: RoadBed | null) {
    this.laid = b;
    if (b) this.k.bed(b.k); else this.k.no_bed();
  }

  /** `own`: the heightmaps and the coast came to a worker for this sampler alone: the kernel's copy is then the only
   *  one, `t`'s arrays read (and written) where it keeps them, 10 MB a worker less */
  constructor(readonly t: TerrainData, own = false) {
    const { detail: d, ring: r, coast: c, grade: g } = t;
    const k = this.k = new (groundApi().GroundTerrain)(d.data, d.w, d.h, Float64Array.from(d.bounds), d.res,
      r.data, r.w, r.h, Float64Array.from(r.bounds), r.res, t.hOffset, t.hStep);
    if (c) k.coast(Float64Array.from(c.bounds), c.res, c.w, c.h, c.rows, c.data);
    if (t.beach) k.beach(t.beach);
    if (g) {
      const z = new Float32Array(g.patches.reduce((n, p) => n + 3 * p.hi.length, 0));
      let o = 0;
      for (const p of g.patches) for (const a of [p.hi, p.lo, p.sd]) { z.set(a, o); o += a.length; }
      k.grade(g.x0, g.y1, g.res, Int32Array.from(g.patches.flatMap((p) => [p.i0, p.j0, p.w, p.h])), z);
    }
    if (own) {
      inKernel(d, Uint16Array, k.map_ptr(0));
      inKernel(r, Uint16Array, k.map_ptr(1));
      if (c) inKernel(c, Float32Array, k.coast_ptr());
    }
    this.sculpt = t.sculpt ? new SculptField(t.sculpt, t.sculpt.tiles) : null;
  }

  /** the heightmaps' rows [j0, j1) changed in place (the editor's sea bed: src/render/water/seaBed.ts): read again */
  reread(detail: readonly [number, number], ring: readonly [number, number]): void {
    for (const [n, g, [j0, j1]] of [[0, this.t.detail, detail], [1, this.t.ring, ring]] as const) {
      // (a worker's own are the kernel's already)
      if (j1 > j0 && g.data.buffer !== groundMemory()) this.k.rows(n, j0, g.data.subarray(j0 * g.w, j1 * g.w));
    }
    this.k.forget();
  }

  /** the terrain's level over sculpted ground is not drawn at (x, y): its square reaches a cutting's trench, which keeps
   *  the mesh it has (src/render/terrain.ts fineQuarter, overCut) */
  fineOff(x: number, y: number): boolean { return this.k.fine_off(x, y); }

  /** Height of the rendered terrain (bicubic, detail and ring cross-faded, then the coast model, then the ground laid
   *  flat under the roads, then the grading, then the sculpting). Where exactly the drawn triangles matter: drawnAt. */
  heightAt(x: number, y: number): number { return this.k.height_at(x, y); }

  /** many at once: `xy` x, y pairs, as heightAt (`unsculpted`: as unsculptedAt). What comes back lies in the kernel's
   *  memory: read before the next call of anything */
  heights(xy: ArrayLike<number>, n = xy.length / 2, unsculpted = false): Float64Array {
    stage(this.k, xy, 2 * n);
    this.k.heights(n, unsculpted);
    const o = this.k.out_ptr() >> 3;
    return groundF64().subarray(o, o + n);
  }

  /** the terrain without the editor's sculpting (what a sculpt brush works over) */
  unsculptedAt(x: number, y: number): number { return this.k.unsculpted_at(x, y); }

  /** the ground as it was beside a cutting, also over the cutting itself: the level of a bridge across it */
  highAt(x: number, y: number): number { return this.k.high_at(x, y); }

  /** the heightmap's own ground (with the ground laid flat under the roads), with no grading at all */
  naturalAt(x: number, y: number): number { return this.k.natural_at(x, y); }

  /** the heightmaps and the coast model: the ground before it is laid flat under the roads, graded or sculpted */
  bareAt(x: number, y: number): number { return this.k.bare_at(x, y); }

  /** metres the grading adds at (x, y): mirrored in the terrain vertex shader. `high` gives the ground as it was whatever
   *  side of a cutting's edge the point is on (what a bridge over the cutting is level with) */
  gradeAt(x: number, y: number, high = false): number { return this.k.grade_at(x, y, high); }

  /** The ground exactly as the terrain draws it (MeshGround: flat on the finest mesh's triangles), on `bed` */
  drawnAt(x: number, y: number, high = false): number { return this.k.drawn_at(x, y, high); }

  /** the heightmaps alone (no coast model) */
  baseAt(x: number, y: number): number { return this.k.base_at(x, y); }

  /** bilinear on one grid (for coarse queries) */
  sample(g: HeightGrid, x: number, y: number): number { return this.k.sample(g === this.t.detail ? 0 : 1, x, y); }

  /**
   * Lay the ground flat under a chunk's roads. `i0`, `j0`: the chunk's north-west mesh corner; `mask`: (BED_N + 1)^2
   * corners, row 0 the north edge, 1 where a road surface touches a cell the corner is a corner of. A marked corner goes
   * onto the coarsest flat block it lies in (its edges included): onto that block's triangles through the block's own
   * corners as they are laid (a block's corner is moved only by a coarser block it lies in, and only if marked; in none,
   * as it was). So under a road a flat block is drawn as its two triangles exactly, and blocks of two sizes meet without
   * a crease. Returns the tile (metres added) or null when nothing moves (wasm/accra-ground drape.rs level_chunk).
   */
  levelChunk(i0: number, j0: number, mask: Uint8Array): Float32Array | null {
    const t = this.k.level_chunk(i0, j0, mask);
    return t.length ? t : null;
  }
}

/** an array of a worker's own data read and written where the kernel keeps it (the module's memory may move as it grows:
 *  the view is made again then) */
function inKernel<T extends Uint16Array | Float32Array>(g: { data: T }, A: new (b: ArrayBuffer, at: number, n: number) => T, at: number): void {
  const n = g.data.length;
  let v: T | null = null;
  Object.defineProperty(g, 'data', { get: () => (v && v.buffer === groundMemory() ? v : (v = new A(groundMemory(), at, n))) });
}

/** a batch's numbers into the kernel's room for them */
function stage(k: GroundTerrain, a: ArrayLike<number>, n: number): void {
  const at = k.room(n) >> 3, m = groundF64();
  for (let i = 0; i < n; i++) m[at + i] = a[i];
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
  readonly gx: number;
  readonly gy: number;
  private made: GroundBed | null = null;

  constructor(private readonly detail: Bounds) {
    const span = BED_N * MESH_STEP;
    this.gx = Math.round((detail[2] - detail[0]) / span);
    this.gy = Math.round((detail[3] - detail[1]) / span);
  }

  /** the tiles in the kernel's memory, their only copy (made when first wanted: the page makes its bed before the kernel
   *  is in) */
  get k(): GroundBed { return (this.made ??= new (groundApi().GroundBed)(this.detail[0], this.detail[3], this.gx, this.gy)); }

  /** tiles held */
  get count(): number { return this.made?.count() ?? 0; }

  /** chunk (ci east, cj north from the south-west corner): its tile, or none */
  set(ci: number, cj: number, t: Float32Array | null): void { this.k.set(ci, cj, t ?? NO_TILE); }

  has(ci: number, cj: number): boolean { return this.k.has(ci, cj); }

  /** every tile held, a copy each */
  forEach(f: (ci: number, cj: number, t: Float32Array) => void): void {
    for (let ci = 0; ci < this.gx; ci++) for (let cj = 0; cj < this.gy; cj++) if (this.k.has(ci, cj)) f(ci, cj, this.k.tile(ci, cj));
  }

  /** metres added at the mesh corner (i east, j south of the detail domain's north-west corner) */
  corner(i: number, j: number): number { return this.k.corner(i, j); }

  /** metres added at (x, y), flat on the mesh's triangles */
  at(x: number, y: number): number { return this.k.at(x, y); }

  /** a job's bed done with (one let go is freed with the garbage, later) */
  free(): void { this.made?.free(); this.made = null; }
}
const NO_TILE = new Float32Array(0);

/** the grounds made for a worker's jobs (chunkGround), let go by freeGrounds */
const grounds: { free(): void }[] = [];

/** a chunk's ground as drawn, laid flat under its roads (`tile`: levelChunk's; null: as it is), for one job: it lives in
 *  the kernel's memory, which the garbage collector does not see, so the worker lets go of it between jobs */
export function chunkGround(t: TerrainSampler, ci: number, cj: number, tile: Float32Array | null | undefined): MeshGround {
  let bed: RoadBed | null = null;
  if (tile) {
    bed = new RoadBed(t.t.detail.bounds);
    bed.set(ci, cj, tile);
    grounds.push(bed);
  }
  const m = new MeshGround(t, bed);
  grounds.push(m);
  return m;
}

/** the grounds of the jobs done let go (src/workers/gen.worker.ts: between two messages, when no builder is running) */
export function freeGrounds(): void {
  for (const g of grounds) g.free();
  grounds.length = 0;
}

/**
 * The ground as the terrain draws it (Kobina, 5 Nov 2026: roads "slightly above ground ... wheels and peoples foots
 * sinking below the road onto the ground"): flat on the finest mesh's triangles, MESH_STEP from the detail heightmap's
 * north-west corner, the diagonal top-right to bottom-left (src/render/terrain.ts), with the corners' heights from the
 * sampler as the vertex shader takes them (the heightmaps and the coast model, laid flat under the roads by `bed`, the
 * road chunks' tiles, which the vertex shader adds from its atlas, src/render/bedAtlas.ts; then the sculpting) and the
 * grading added at the point (already flat on those triangles, with its step at a cutting's edge:
 * TerrainSampler.gradeAt). heightAt, the bicubic between the corners, stands up to 7 cm off these triangles in the
 * hills; a road laid on this lies on the triangles drawn under it and on the game's heightfield (src/gen/collide.ts),
 * made of the same corners. The bare corners are kept in the kernel in a direct-mapped table (O(1), bounded), one for
 * every MeshGround of a sampler; the road bed and the sculpting are read live.
 */
export class MeshGround {
  readonly k: GroundMesh;

  constructor(readonly t: TerrainSampler, readonly bed: RoadBed | null = t.bed) {
    const M = groundApi().GroundMesh;
    this.k = bed ? M.on_bed(t.k, bed.k) : new M(t.k);
  }

  /** the mesh's corner (i east, j south of the grid's north-west corner) as drawn, without its grading: laid flat under
   *  the roads, and sculpted if `sculpted` */
  corner(i: number, j: number, sculpted = true): number { return this.k.corner(i, j, sculpted); }

  /** the ground drawn at (x, y); `high`: as it was beside a cutting, also over it (TerrainSampler.highAt) */
  at(x: number, y: number, high = false): number { return this.k.at(x, y, high); }

  /** many at once: `xy` x, y pairs, as `at`. What comes back lies in the kernel's memory: read before the next call */
  heights(xy: ArrayLike<number>, n = xy.length / 2, high = false): Float64Array {
    stage(this.t.k, xy, 2 * n);
    this.k.heights(n, high);
    const o = this.t.k.out_ptr() >> 3;
    return groundF64().subarray(o, o + n);
  }

  /** n x n heights, `cell` apart eastward from (x0, y1), its rows southward: a heightfield of the ground as drawn */
  field(x0: number, y1: number, cell: number, n: number): Float32Array { return this.k.field(x0, y1, cell, n); }

  /** the ground drawn at (x, y) before its grading, sculpted or not: flat between the corners, the sculpting flat on
   *  its own lattice's triangles (half the size: the terrain's level over sculpted ground, whatever the preset draws
   *  from here, so play does not depend on it). Beside a cutting, where that level is not drawn: the mesh, sculpted. */
  flatAt(x: number, y: number, sculpted: boolean): number { return this.k.flat_at(x, y, sculpted); }

  /** what a road lies on where the ground is sculpted: that ground, and 4 mm over it (wasm/accra-ground ROAD_CLEAR) */
  roadAt(x: number, y: number, high = false): number { return this.k.road_at(x, y, high); }

  /**
   * Convex polygons (flat x, y) split on the terrain's triangles, coarsest level first, until each piece lies on the
   * ground as drawn (2 mm under it to 5 mm over it), the pieces into `out`. Levels from `force` up are split whatever the
   * ground does (pieces no larger than the level below); `fine`: over sculpted ground, the half-size level too, and the
   * road's clearance over it (roadAt). wasm/accra-ground drape.rs.
   */
  drape(polys: readonly (readonly number[])[], level: number, force: number, fine: boolean, high: boolean, out: number[][]): void {
    let n = 0;
    for (const p of polys) n += 1 + p.length;
    if (!n) return;
    let i = this.t.k.room(n) >> 3;
    const m = groundF64();
    for (const p of polys) { m[i++] = p.length; for (let k = 0; k < p.length; k++) m[i++] = p[k]; }
    const len = this.k.drape(n, level, force, fine, high), o = groundF64();
    for (let k = this.t.k.out_ptr() >> 3, e = k + len; k < e;) {
      const c = o[k++], p = new Array<number>(c);
      for (let q = 0; q < c; q++) p[q] = o[k++];
      out.push(p);
    }
  }

  /** where segment p0-p1 needs extra points to stay on the ground as drawn: sorted parameters into `out`, maybe none */
  line(x0: number, y0: number, x1: number, y1: number, fine: boolean, high: boolean, out: number[]): number[] {
    const n = this.k.line(x0, y0, x1, y1, fine, high);
    out.length = 0;
    if (n) { const m = groundF64(), o = this.t.k.out_ptr() >> 3; for (let i = 0; i < n; i++) out.push(m[o + i]); }
    return out;
  }

  /** a job's ground done with (one let go is freed with the garbage, later) */
  free(): void { this.k.free(); }
}
