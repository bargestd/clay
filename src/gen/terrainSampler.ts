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
}

export class TerrainSampler {
  constructor(readonly t: TerrainData) {}

  heightAt(x: number, y: number): number {
    const d = this.t.detail.bounds;
    const g = x >= d[0] && x <= d[2] && y >= d[1] && y <= d[3] ? this.t.detail : this.t.ring;
    return this.sample(g, x, y);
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
