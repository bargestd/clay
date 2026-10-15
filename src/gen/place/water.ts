// A water body's two layers (src/editor/modules/water.tsx), made in the place worker: its bed, a sculpt layer that lays
// the ground inside at the water's level, a 6 m shore just above it round the edge, then back to the ground as it was;
// and its water, the 10 m cells whose middles are inside (a river's out to 3 m past its edge, so a narrow one stays
// whole), at full strength in a paint layer of the water class.
import { SCULPT_N, SCULPT_P, latticeOwners } from '../sculpt';
import { CELL, cellsPerBlock } from '../groundPaint';
import type { TerrainSampler } from '../terrainSampler';
import type { FrameInfo } from '../../workers/place.worker';
import { bboxOf, inside, lengthOf, lineDist, ringDist, type Pt } from './geom';

export const SHORE = 6, BLEND = 10, SHORE_UP = 0.3;

export interface WaterJob {
  shape: 'lake' | 'river'; pts: Pt[]; level: number; level1?: number; width?: number;
  /** its bed's tiles as the ground has them now (left out of "the ground as it was") */
  mine?: Record<string, Float32Array>;
}

export function waterTiles(j: WaterJob, terrain: TerrainSampler, f: FrameInfo): { bed: Record<string, Float32Array>; wet: Record<string, Uint8Array> } {
  const q = j.pts, river = j.shape === 'river', W = j.width ?? 16, L0 = j.level, L1 = j.level1 ?? L0, len = river ? lengthOf(q) : 1;
  const at = (x: number, y: number): { dd: number; lev: number } => {
    if (!river) return { dd: ringDist(x, y, q), lev: L0 };
    const r = lineDist(x, y, q);
    return { dd: r.d - W / 2, lev: L0 + (L1 - L0) * Math.min(1, r.s / len) };
  };
  const box = bboxOf(q, (river ? W / 2 : 0) + SHORE + BLEND + 4);
  // the bed, on the sculpt lattice
  const bed: Record<string, Float32Array> = {}, c = f.chunk / SCULPT_N, own: [string, number][] = [['', 0], ['', 0], ['', 0], ['', 0]];
  const x0 = f.detail[0], y0 = f.detail[1];
  for (let jj = Math.floor((box[1] - y0) / c); jj <= Math.ceil((box[3] - y0) / c); jj++) {
    for (let ii = Math.floor((box[0] - x0) / c); ii <= Math.ceil((box[2] - x0) / c); ii++) {
      const n = latticeOwners(ii, jj, f.chunksX, f.chunksY, own);
      if (!n) continue;
      const px = x0 + ii * c, py = y0 + jj * c, [k0, o0] = own[0];
      const cur = terrain.unsculptedAt(px, py) + (terrain.sculpt?.at(px, py) ?? 0) - (j.mine?.[k0]?.[o0] ?? 0);
      const { dd, lev } = at(px, py);
      let t: number | null = null;
      if (dd <= 0) t = lev;
      else if (dd <= SHORE) t = lev + SHORE_UP;
      else if (dd <= SHORE + BLEND) { const g = (dd - SHORE) / BLEND, k = g * g * (3 - 2 * g); t = lev + SHORE_UP + (cur - lev - SHORE_UP) * k; }
      if (t === null || Math.abs(t - cur) < 0.005) continue;
      for (let k = 0; k < n; k++) {
        const [key, o] = own[k];
        (bed[key] ??= new Float32Array(SCULPT_P * SCULPT_P))[o] = t - cur;
      }
    }
  }
  // the water, on the 10 m ground cells
  const nCell = cellsPerBlock(f.chunk), wet: Record<string, Uint8Array> = {};
  for (let cj = Math.floor((box[1] - y0) / f.chunk); cj <= Math.floor((box[3] - y0) / f.chunk); cj++) {
    for (let ci = Math.floor((box[0] - x0) / f.chunk); ci <= Math.floor((box[2] - x0) / f.chunk); ci++) {
      if (ci < 0 || cj < 0 || ci >= f.chunksX || cj >= f.chunksY) continue;
      let t: Uint8Array | null = null;
      for (let r = 0; r < nCell; r++) for (let i = 0; i < nCell; i++) {
        const x = x0 + ci * f.chunk + (i + 0.5) * CELL, y = y0 + cj * f.chunk + (r + 0.5) * CELL;
        if (x < box[0] || x > box[2] || y < box[1] || y > box[3]) continue;
        if (river ? lineDist(x, y, q).d < W / 2 + 3 : inside(x, y, q)) (t ??= new Uint8Array(nCell * nCell))[r * nCell + i] = 255;
      }
      if (t) wet[`${ci},${cj}`] = t;
    }
  }
  return { bed, wet };
}
