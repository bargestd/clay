// Occluders for the occlusion worker (src/workers/vis.worker.ts, wasm/accra-vis; Quality.occlusion), made by the
// generation worker with each building chunk: every building's outer ring as walls standing from the ground at its
// centre (or its lowest storey where it stands on columns) to a height under its eaves whatever its roof, so they are
// inside the drawn building and never claim to hide what it does not. Buildings drawn by someone else (authored,
// moved or overridden by the editor), roofs on posts, and the small ones are left out: fewer occluders only hide less.
// Made in Rust (wasm/accra-gen/src/occluders.rs).
//
// Layout, Int16Array, decimetres: per building n, y0, y1 (absolute heights), then n vertices (x east, y north, from the
// chunk centre), counter-clockwise. About 15 numbers a building; a busy chunk is some tens of kB.
import type { ChunkSlice, DecodedPack } from '../data/pack';
import { occluders } from '../wasm/pkg/accra_gen.js';
import type { TerrainSampler } from './terrainSampler';
import { TYP } from './typology';

/** M0 type code of a roof on posts (pipeline common.py BTYPE) */
const LEGACY_CARPORT = 13;

export function buildOccluders(p: DecodedPack, s: ChunkSlice, centre: [number, number], terrain: TerrainSampler, skip?: Set<number>,
  others?: { has(b: number): boolean }, moved?: { has(b: number): boolean }): Int16Array | null {
  if (s.count === 0) return null;
  const a = s.first, b = a + s.count, r0 = p.ringFirst[a], r1 = b < p.rings.length ? p.ringFirst[b] : p.ringLen.length, v0 = p.ringVert[r0], v1 = r1 < p.ringLen.length ? p.ringVert[r1] : p.verts.length / 2;
  const kind = p.typ ?? p.type, posts = p.typ ? TYP.carport : LEGACY_CARPORT, out = new Uint8Array(s.count);
  for (let k = a; k < b; k++) if (kind[k] === posts || skip?.has(k) || others?.has(k) || moved?.has(k)) out[k - a] = 1;
  const o = occluders(terrain.k, centre[0], centre[1], p.quant, p.h.subarray(a, b), p.minh.subarray(a, b), p.rings.subarray(a, b), p.ringLen.subarray(r0, r1), p.verts.subarray(v0 * 2, v1 * 2), out);
  return o.length ? o : null;
}
