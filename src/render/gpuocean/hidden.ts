// Inland water bodies hidden in the editor (its Layers eye on a lake, a river, City water). Hiding one used to make the
// whole inland water again without it (the water worker, about 4 s on this machine, then a new renderer), so a click
// took seconds to show. Now a hidden body's cells (the ground classes' 10 m grid, as the place worker finds them: its
// water cells inside its outline and one round it, src/gen/place/water.ts waterMask) are written into the inland
// water's shore field as land, a tile at a time, and written back from the scene's own copy when it is shown again:
// a few kilobytes to the GPU, nothing per frame. The scene's levels stay as they were; `at` tells the camera's floor
// that there is no water over a hidden cell.
import { toHalf } from '../../gen/terrainMaps';
import { MASK_TILE, type WaterMask } from '../../gen/place/water';
import type { Grid16 } from './host';

export type { WaterMask } from '../../gen/place/water';

/** the shore field's value for land with no water near (host.ts WaterScene.shore: + on land, 4096 not known); the
 *  field is written a tile of the masks (MASK_TILE cells along an edge, 8 KB of half floats) at a time */
const LAND = toHalf(4096);

export class InlandHidden {
  private readonly masks = new Map<string, WaterMask>();
  /** per tile, the hidden masks with cells in it */
  private readonly tiles = new Map<number, Set<WaterMask>>();

  /** the grid's size in cells (the inland water's shore field's: set when it is made) */
  w = 0;
  h = 0;

  get size(): number { return this.masks.size; }

  /** a body hidden (its mask) or shown again (null): the tiles to write */
  set(id: string, m: WaterMask | null): number[] {
    const old = this.masks.get(id), out = new Set<number>();
    if (old) {
      this.masks.delete(id);
      for (const k of old.keys) { out.add(k); const t = this.tiles.get(k); t?.delete(old); if (t && !t.size) this.tiles.delete(k); }
    }
    if (m) {
      this.masks.set(id, m);
      for (const k of m.keys) { out.add(k); let t = this.tiles.get(k); if (!t) this.tiles.set(k, (t = new Set())); t.add(m); }
    }
    return [...out];
  }

  has(id: string): boolean { return this.masks.has(id); }

  /** every tile some hidden body is in (written again into a new inland water) */
  all(): number[] { return [...this.tiles.keys()]; }

  /** whether the cell (i, j) is a hidden body's */
  at(i: number, j: number): boolean {
    if (!this.masks.size || i < 0 || j < 0 || i >= this.w || j >= this.h) return false;
    const k = Math.floor(j / MASK_TILE) * Math.ceil(this.w / MASK_TILE) + Math.floor(i / MASK_TILE), ts = this.tiles.get(k);
    if (!ts) return false;
    const c = j * this.w + i;
    for (const m of ts) if (find(m, keyIndex(m, k), c)) return true;
    return false;
  }

  /** these tiles of `shore` (the scene's own field) as they are now, hidden cells as land, handed to `put` */
  write(keys: readonly number[], shore: Grid16, put: (i0: number, j0: number, w: number, h: number, data: Uint16Array) => void): void {
    const across = Math.ceil(this.w / MASK_TILE);
    for (const k of keys) {
      const i0 = (k % across) * MASK_TILE, j0 = Math.floor(k / across) * MASK_TILE;
      const w = Math.min(MASK_TILE, this.w - i0), h = Math.min(MASK_TILE, this.h - j0);
      if (w <= 0 || h <= 0) continue;
      const data = new Uint16Array(w * h);
      for (let j = 0; j < h; j++) data.set(shore.data.subarray((j0 + j) * shore.w + i0, (j0 + j) * shore.w + i0 + w), j * w);
      const ts = this.tiles.get(k);
      if (ts) {
        for (const m of ts) {
          const a = keyIndex(m, k);
          for (let n = m.starts[a], e = m.starts[a + 1]; n < e; n++) {
            const c = m.cells[n], i = (c % this.w) - i0, j = Math.floor(c / this.w) - j0;
            data[j * w + i] = LAND;
          }
        }
      }
      put(i0, j0, w, h, data);
    }
  }
}

/** where tile `k` is in a mask's keys (they are sorted) */
function keyIndex(m: WaterMask, k: number): number {
  let lo = 0, hi = m.keys.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1, v = m.keys[mid];
    if (v === k) return mid;
    if (v < k) lo = mid + 1; else hi = mid - 1;
  }
  return -1;
}

/** whether cell `c` is in tile `a` of the mask (its cells are sorted within a tile) */
function find(m: WaterMask, a: number, c: number): boolean {
  if (a < 0) return false;
  let lo = m.starts[a], hi = m.starts[a + 1] - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1, v = m.cells[mid];
    if (v === c) return true;
    if (v < c) lo = mid + 1; else hi = mid - 1;
  }
  return false;
}
