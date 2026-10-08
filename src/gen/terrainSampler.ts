// Ground height shared by the main thread (camera, labels, picking fallbacks), the generation workers (building bases,
// roads) and, mirrored line for line, the terrain vertex shader (src/render/terrain.ts): Catmull-Rom bicubic on the
// 31.25 m detail heightmap, the 62.5 m ring heightmap outside it, cross-faded over the last 600 m inside the detail
// domain so there is no seam. One function everywhere, so what is drawn is what everything else stands on.
import type { Bounds } from '../geo/frame';

export interface HeightGrid {
  data: Uint16Array;      // north-first rows
  w: number;
  h: number;
  bounds: Bounds;
  res: number;
}

export interface TerrainData {
  detail: HeightGrid;
  ring: HeightGrid;
  hOffset: number;
  hStep: number;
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

  constructor(readonly t: TerrainData) {
    this.dz = toMetres(t.detail.data, t.hOffset, t.hStep);
    this.rz = toMetres(t.ring.data, t.hOffset, t.hStep);
  }

  /** Height of the rendered terrain (bicubic, detail and ring cross-faded). */
  heightAt(x: number, y: number): number {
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
