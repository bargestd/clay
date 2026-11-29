import type { Random } from '../math/random';
import type { Vec3 } from './style';

export interface RootSample {
  p: Vec3;
  /** Coarsest LOD this root belongs to: LOD k draws every root with lod >= k. */
  lod: number;
}

/** Radius multipliers of the progressive passes, coarsest (LOD3) first. */
const LOD_RADIUS = [2.6, 1.75, 1.3, 1];

/**
 * Nested blue-noise sampling of roots. Each pass accepts candidates that keep a
 * minimum distance from everything accepted so far, with the radius shrinking
 * pass by pass, so every LOD's root set is a well-spaced subset of the next finer
 * one. Cards then stay in place as LODs switch, instead of popping around.
 *
 * candidates: xyz triples on the scalp; weight(i): local hair density 0..1.
 */
export function sampleRoots(
  candidates: Float32Array,
  weight: (i: number) => number,
  densityPerCm2: number,
  rng: Random,
): RootSample[] {
  const count = candidates.length / 3;
  const r0 = Math.sqrt(0.72 / (densityPerCm2 * 1e4));
  const key = (x: number, y: number, z: number) => ((x + 512) * 1024 + (y + 512)) * 1024 + (z + 512);
  const out: RootSample[] = [];
  const weights = new Float32Array(count);
  for (let i = 0; i < count; i++) weights[i] = weight(i);

  const order = new Uint32Array(count);
  for (let i = 0; i < count; i++) order[i] = i;
  for (let i = count - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    const t = order[i];
    order[i] = order[j];
    order[j] = t;
  }
  // Per-candidate acceptance draw, fixed across passes so thinning is consistent.
  const draw = new Float32Array(count);
  for (let i = 0; i < count; i++) draw[i] = rng.next();
  const taken = new Uint8Array(count);

  for (let pass = 0; pass < LOD_RADIUS.length; pass++) {
    const r = r0 * LOD_RADIUS[pass];
    const r2 = r * r;
    // Grid with cells of the current radius: only the 27 neighbouring cells can conflict.
    const cell = r;
    const grid = new Map<number, number[]>();
    for (let s = 0; s < out.length; s++) {
      const q = out[s].p;
      const k = key(Math.floor(q[0] / cell), Math.floor(q[1] / cell), Math.floor(q[2] / cell));
      const bucket = grid.get(k);
      if (bucket) bucket.push(s);
      else grid.set(k, [s]);
    }
    for (let oi = 0; oi < count; oi++) {
      const i = order[oi];
      if (taken[i]) continue;
      const w = weights[i];
      if (w <= 0 || draw[i] > Math.pow(w, 0.7)) continue;
      const x = candidates[i * 3], y = candidates[i * 3 + 1], z = candidates[i * 3 + 2];
      const gx = Math.floor(x / cell), gy = Math.floor(y / cell), gz = Math.floor(z / cell);
      let ok = true;
      search: for (let dz = -1; dz <= 1; dz++) {
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const bucket = grid.get(key(gx + dx, gy + dy, gz + dz));
            if (!bucket) continue;
            for (const s of bucket) {
              const q = out[s].p;
              const ex = q[0] - x, ey = q[1] - y, ez = q[2] - z;
              if (ex * ex + ey * ey + ez * ez < r2) {
                ok = false;
                break search;
              }
            }
          }
        }
      }
      if (!ok) continue;
      taken[i] = 1;
      const k = key(gx, gy, gz);
      let bucket = grid.get(k);
      if (!bucket) grid.set(k, (bucket = []));
      bucket.push(out.length);
      out.push({ p: [x, y, z], lod: LOD_RADIUS.length - 1 - pass });
    }
  }
  return out;
}
