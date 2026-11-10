// Occluders for the occlusion worker (src/workers/vis.worker.ts, wasm/accra-vis; Quality.occlusion), made by the
// generation worker with each building chunk: every building's outer ring as walls standing from the ground at its
// centre (or its lowest storey where it stands on columns) to a height under its eaves whatever its roof, so they are
// inside the drawn building and never claim to hide what it does not. Buildings drawn by someone else (authored,
// moved or overridden by the editor), roofs on posts, and the small ones are left out: fewer occluders only hide less.
//
// Layout, Int16Array, decimetres: per building n, y0, y1 (absolute heights), then n vertices (x east, y north, from the
// chunk centre), counter-clockwise. About 15 numbers a building; a busy chunk is some tens of kB.
import type { ChunkSlice, DecodedPack } from '../data/pack';
import type { TerrainSampler } from './terrainSampler';
import { TYP } from './typology';

/** footprints smaller than this hide little (m²) */
const MIN_AREA = 20;
/** walls lower than this hide little (m) */
const MIN_H = 2.5;
/** a ring with more vertices is left out (rare: the occluder is a few lines of a big building's outline) */
const MAX_N = 255;
/** M0 type code of a roof on posts (pipeline common.py BTYPE) */
const LEGACY_CARPORT = 13;

export function buildOccluders(p: DecodedPack, s: ChunkSlice, centre: [number, number], terrain: TerrainSampler, skip?: Set<number>,
  others?: { has(b: number): boolean }, moved?: { has(b: number): boolean }): Int16Array | null {
  if (s.count === 0) return null;
  const q = p.quant, [ox, oy] = centre;
  // an upper bound for the buffer: every building's outer ring
  let cap = 0;
  for (let b = s.first; b < s.first + s.count; b++) cap += 3 + 2 * Math.min(p.ringLen[p.ringFirst[b]], MAX_N);
  const out = new Int16Array(cap);
  let o = 0;
  for (let b = s.first; b < s.first + s.count; b++) {
    if (skip?.has(b) || others?.has(b) || moved?.has(b)) continue;
    if (p.typ ? p.typ[b] === TYP.carport : p.type[b] === LEGACY_CARPORT) continue;
    const r0 = p.ringFirst[b], v0 = p.ringVert[r0], n = p.ringLen[r0];
    if (n < 3 || n > MAX_N) continue;
    const hgt = Math.max(p.h[b] / 10, 2.5), minh = p.minh[b] / 10;
    // area, orientation and centroid of the outer ring (m from the chunk centre)
    let a2 = 0, sx = 0, sy = 0;
    for (let k = 0; k < n; k++) {
      const k2 = k + 1 === n ? 0 : k + 1;
      const x = p.verts[(v0 + k) * 2] * q, y = p.verts[(v0 + k) * 2 + 1] * q;
      a2 += x * p.verts[(v0 + k2) * 2 + 1] * q - p.verts[(v0 + k2) * 2] * q * y;
      sx += x; sy += y;
    }
    if (Math.abs(a2) / 2 < MIN_AREA) continue;
    const g = terrain.heightAt(ox + sx / n, oy + sy / n);
    // (the lowest the eaves of any roof style stand: M5's pitched yEave, src/gen/buildingsM5.ts planBuilding)
    const y0 = minh > 0 ? g + minh : g, y1 = g + Math.max(hgt - 0.8, 2.4);
    if (y1 - y0 < MIN_H) continue;
    out[o++] = n; out[o++] = Math.round(y0 * 10); out[o++] = Math.round(y1 * 10);
    const ccw = a2 > 0;
    for (let j = 0; j < n; j++) {
      const k = ccw ? j : n - 1 - j;
      out[o++] = Math.round(p.verts[(v0 + k) * 2] * q * 10);
      out[o++] = Math.round(p.verts[(v0 + k) * 2 + 1] * q * 10);
    }
  }
  return o ? out.slice(0, o) : null;
}
