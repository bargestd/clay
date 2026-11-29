// A sculpted tile's changed points as the sculpt atlas holds them (src/render/sculptAtlas.ts): half floats, RGBA a
// point (metres added, the slope east, the slope north, nothing), rows of the rectangle that changed and the points
// next to it (their slopes move too). Made where the tile is made (the place worker, for a brush's stamp), so the page
// only copies rows into the texture. With them, which of the tile's pages hold any sculpting: the terrain draws its
// finer level over those only (src/render/terrain.ts fineNode).
import { DataUtils } from 'three';
import { drawnSculpt, SCULPT_N, SCULPT_P } from './sculpt';

export interface SculptRect {
  rect: [number, number, number, number]; data: Uint16Array;
  /** the whole tile's sculpted pages (sculptPages) */
  pages: Uint8Array;
}

/** a tile's side in pages (62.5 m each, 16 lattice cells) */
export const SCULPT_PAGES = 8;
/** less than this (m) is not sculpting */
const LIVE = 1e-3;

/** which of a tile's pages hold sculpting: a byte per row of pages (south to north), a bit per page (west to east) */
export function sculptPages(t: Float32Array): Uint8Array {
  const out = new Uint8Array(SCULPT_PAGES);
  for (let j = 0; j <= SCULPT_N; j++) {
    const row = j * SCULPT_P, pj = Math.min(SCULPT_PAGES - 1, j >> 4);
    for (let i = 0; i <= SCULPT_N; i++) {
      const v = t[row + i];
      if (v >= LIVE || v <= -LIVE) out[pj] |= 1 << Math.min(SCULPT_PAGES - 1, i >> 4);
    }
  }
  return out;
}

/** the rectangle (i0, j0, i1, j1, inclusive; the whole tile without one) of tile `t`, packed; `cellM` the lattice's
 *  spacing (m); `chords`: the tile's SculptField.chords, so the metres are the ones the terrain draws (the slopes stay
 *  the sculpting's own: with the ground's own normal they give the surface the sculptor set) */
export function packSculptRect(t: Float32Array, cellM: number, rect?: [number, number, number, number], chords?: Float32Array | null): SculptRect {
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
      data[o] = H(chords ? drawnSculpt(v, chords[row + i]) : v);
      data[o + 1] = H((e - wv) / (i > 0 && i < SCULPT_N ? c2 : c2 / 2));
      data[o + 2] = H((n - s) / (j > 0 && j < SCULPT_N ? c2 : c2 / 2));
    }
  }
  return { rect: [a0, b0, a1, b1], data, pages: sculptPages(t) };
}
