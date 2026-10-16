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
  /** the city's water that the new outline leaves out: there the ground goes up to the shore's height */
  const cleared = (x: number, y: number, dd: number): boolean => !!o && dd > 0 && ringDist(x, y, o) <= REACH;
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
      if (dd <= 0) t = lev - Math.min(full, INLAND_SLOPE * -dd);
      else if (dd <= SHORE) t = lev + SHORE_UP;
      else if (dd <= SHORE + BLEND) { const g = (dd - SHORE) / BLEND, k = g * g * (3 - 2 * g); t = lev + SHORE_UP + (cur - lev - SHORE_UP) * k; }
      if (cleared(px, py, dd)) t = Math.max(t ?? cur, lev + SHORE_UP);
      if (t === null || Math.abs(t - cur) < 0.005) continue;
      for (let k = 0; k < n; k++) {
        const [key, o] = own[k];
        (bed[key] ??= new Float32Array(SCULPT_P * SCULPT_P))[o] = t - cur;
      }
    }
  }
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
        if (river ? lineDist(x, y, q).d < W / 2 + 3 : inside(x, y, q)) { (t ??= new Uint8Array(nCell * nCell))[r * nCell + i] = 255; continue; }
        if (!o) continue;
        const c = clsAt(x, y), od = ringDist(x, y, o);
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
