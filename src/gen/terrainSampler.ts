// Ground height shared by the main thread (camera, labels, picking fallbacks), the generation workers (building bases,
// roads) and, mirrored line for line, the terrain vertex shader (src/render/terrain.ts): Catmull-Rom bicubic on the
// 31.25 m detail heightmap, the 62.5 m ring heightmap outside it, cross-faded over the last 600 m inside the detail
// domain so there is no seam; then near the sea the coast model (coastHeight); then the grading (gradeAt), where roads
// were dug through higher ground. One function everywhere, so what is drawn is what everything else stands on.
// (The one place they differ: along the wall of a cutting the drawn mesh has its vertices moved onto the wall's line,
// so it is a vertical face there, where this is a step.)
import type { Bounds } from '../geo/frame';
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
/** patches the terrain shader takes (its rectangle uniforms) */
export const GRADE_MAX = 8;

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

export class TerrainSampler {
  private readonly dz: Float32Array;
  private readonly rz: Float32Array;

  /** the editor's sculpting (null: none) */
  sculpt: SculptField | null;

  constructor(readonly t: TerrainData) {
    this.dz = toMetres(t.detail.data, t.hOffset, t.hStep);
    this.rz = toMetres(t.ring.data, t.hOffset, t.hStep);
    this.sculpt = t.sculpt ? new SculptField(t.sculpt, t.sculpt.tiles) : null;
  }

  /** the heightmaps' rows [j0, j1) changed in place (the editor's sea bed: src/render/water/seaBed.ts): read again */
  reread(detail: readonly [number, number], ring: readonly [number, number]): void {
    const { hOffset: off, hStep: step } = this.t;
    for (const [z, g, [j0, j1]] of [[this.dz, this.t.detail, detail], [this.rz, this.t.ring, ring]] as const) {
      for (let k = j0 * g.w, e = j1 * g.w; k < e; k++) z[k] = off + g.data[k] * step;
    }
  }

  /** Height of the rendered terrain (bicubic, detail and ring cross-faded, then the coast model, then the grading,
   *  then the sculpting). */
  heightAt(x: number, y: number): number {
    const h = this.unsculptedAt(x, y);
    return this.sculpt ? h + this.sculpt.at(x, y) : h;
  }

  /** the terrain without the editor's sculpting (what a sculpt brush works over) */
  unsculptedAt(x: number, y: number): number {
    let h = this.baseAt(x, y);
    if (this.t.coast) h = coastHeight(this.t.coast, h, x, y);
    return this.t.grade ? h + gradeAt(this.t.grade, x, y) : h;
  }

  /** the ground as it was beside a cutting, also over the cutting itself: the level of a bridge across it */
  highAt(x: number, y: number): number {
    let h = this.baseAt(x, y);
    if (this.t.coast) h = coastHeight(this.t.coast, h, x, y);
    if (this.sculpt) h += this.sculpt.at(x, y);
    return this.t.grade ? h + gradeAt(this.t.grade, x, y, true) : h;
  }

  /** the heightmap's own ground, with no grading at all */
  naturalAt(x: number, y: number): number {
    const b = this.baseAt(x, y), h = this.t.coast ? coastHeight(this.t.coast, b, x, y) : b;
    return this.sculpt ? h + this.sculpt.at(x, y) : h;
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
