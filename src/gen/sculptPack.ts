// A sculpted tile's changed points as the sculpt atlas holds them (src/render/sculptAtlas.ts): half floats, RGBA a
// point (metres added, the slope east, the slope north, nothing), rows of the rectangle that changed and the points
// next to it (their slopes move too). Made where the tile is made (the place worker, for a brush's stamp), so the page
// only copies rows into the texture.
import { DataUtils } from 'three';
import { SCULPT_N, SCULPT_P } from './sculpt';

export interface SculptRect { rect: [number, number, number, number]; data: Uint16Array }

/** the rectangle (i0, j0, i1, j1, inclusive; the whole tile without one) of tile `t`, packed; `cellM` the lattice's
 *  spacing (m) */
export function packSculptRect(t: Float32Array, cellM: number, rect?: [number, number, number, number]): SculptRect {
  const H = DataUtils.toHalfFloat;
  const [i0, j0, i1, j1] = rect ?? [0, 0, SCULPT_N, SCULPT_N];
  const a0 = rect ? Math.max(0, i0 - 1) : 0, b0 = rect ? Math.max(0, j0 - 1) : 0;
  const a1 = rect ? Math.min(SCULPT_N, i1 + 1) : SCULPT_N, b1 = rect ? Math.min(SCULPT_N, j1 + 1) : SCULPT_N;
  const w = a1 - a0 + 1, data = new Uint16Array(w * (b1 - b0 + 1) * 4), c2 = 2 * cellM;
  for (let j = b0; j <= b1; j++) {
    const row = j * SCULPT_P;
    for (let i = a0; i <= a1; i++) {
      const v = t[row + i];
      const e = i < SCULPT_N ? t[row + i + 1] : v, wv = i > 0 ? t[row + i - 1] : v;
      const n = j < SCULPT_N ? t[row + SCULPT_P + i] : v, s = j > 0 ? t[row - SCULPT_P + i] : v;
      const o = ((j - b0) * w + (i - a0)) * 4;
      data[o] = H(v);
      data[o + 1] = H((e - wv) / (i > 0 && i < SCULPT_N ? c2 : c2 / 2));
      data[o + 2] = H((n - s) / (j > 0 && j < SCULPT_N ? c2 : c2 / 2));
    }
  }
  return { rect: [a0, b0, a1, b1], data };
}
