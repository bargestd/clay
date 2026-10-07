// Ground height lookup shared by the main thread (camera, labels) and the generation workers (building bases).
// Bilinear on the 31.25 m detail heightmap, falling back to the 125 m ring heightmap outside the detail domain.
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
  /** terrain mesh density: one vertex every `meshStride` heightmap samples (quality.terrainStride) */
  meshStride?: number;
}

export class TerrainSampler {
  constructor(readonly t: TerrainData) {}

  heightAt(x: number, y: number): number {
    const d = this.t.detail.bounds;
    const g = x >= d[0] && x <= d[2] && y >= d[1] && y <= d[3] ? this.t.detail : this.t.ring;
    return this.sample(g, x, y);
  }

  /**
   * Height of the rendered terrain mesh (same grid, same diagonal split as buildDetailMesh / buildRingMesh), so roads
   * and decals sit exactly on the triangles instead of the bilinear heightmap (up to ~1 m apart on a 62.5 m mesh).
   */
  meshHeightAt(x: number, y: number): number {
    const d = this.t.detail.bounds;
    const inDetail = x >= d[0] && x <= d[2] && y >= d[1] && y <= d[3];
    const g = inDetail ? this.t.detail : this.t.ring;
    const step = g.res * (this.t.meshStride ?? 1);
    const [x0, y0, x1, y1] = g.bounds;
    const nx = Math.round((x1 - x0) / step), ny = Math.round((y1 - y0) / step);
    let u = (x - x0) / step, v = (y1 - y) / step;
    let i = Math.floor(u), j = Math.floor(v);
    i = i < 0 ? 0 : i > nx - 1 ? nx - 1 : i;
    j = j < 0 ? 0 : j > ny - 1 ? ny - 1 : j;
    u -= i; v -= j;
    u = u < 0 ? 0 : u > 1 ? 1 : u;
    v = v < 0 ? 0 : v > 1 ? 1 : v;
    const xa = Math.min(x1, x0 + i * step), xb = Math.min(x1, x0 + (i + 1) * step);
    const ya = Math.max(y0, y1 - j * step), yb = Math.max(y0, y1 - (j + 1) * step);
    const h = inDetail ? (px: number, py: number) => this.sample(g, px, py) : (px: number, py: number) => this.heightAt(px, py);
    const tl = h(xa, ya), tr = h(xb, ya), bl = h(xa, yb), br = h(xb, yb);
    return u + v <= 1 ? tl + u * (tr - tl) + v * (bl - tl) : br + (1 - u) * (bl - br) + (1 - v) * (tr - br);
  }

  sample(g: HeightGrid, x: number, y: number): number {
    let fx = (x - g.bounds[0]) / g.res - 0.5;
    let fy = (g.bounds[3] - y) / g.res - 0.5;
    fx = fx < 0 ? 0 : fx > g.w - 1.001 ? g.w - 1.001 : fx;
    fy = fy < 0 ? 0 : fy > g.h - 1.001 ? g.h - 1.001 : fy;
    const i = fx | 0, j = fy | 0, tx = fx - i, ty = fy - j;
    const o = j * g.w + i, a = g.data;
    const v = (a[o] * (1 - tx) + a[o + 1] * tx) * (1 - ty) + (a[o + g.w] * (1 - tx) + a[o + g.w + 1] * tx) * ty;
    return this.t.hOffset + v * this.t.hStep;
  }
}
