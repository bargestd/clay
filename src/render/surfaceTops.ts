// The highest flat surface near a point (roofs, decks, landmarks' floors), from the grids the generation worker sends
// with each chunk's meshes (src/gen/tops.ts; Quality.nearTops). The streaming adds a result's grid when its meshes go
// into the scene and takes it out when they leave (src/stream/streaming.ts), so it holds what is drawn.
//
// Grids are listed under every TILE square they cover; a question reads the list of the point's square (a handful of
// grids) and at most 2 x 2 cells of each: O(1), no allocation. Adding and removing happen as chunks come and go.
import { TOPS_CELL, type Tops } from '../gen/tops';

/** the squares grids are listed under (m) */
const TILE = 500;
const OFF = 2048;
const key = (tx: number, ty: number) => (tx + OFF) * 4096 + ty + OFF;

export interface TopsEntry { t: Tops; keys: number[] }

class SurfaceTops {
  private readonly byTile = new Map<number, TopsEntry[]>();
  count = 0;
  bytes = 0;
  /** grids made since load and the worker time they took (ms; for measuring) */
  made = 0;
  madeMs = 0;
  madeMax = 0;

  add(t: Tops): TopsEntry {
    const keys: number[] = [];
    const tx0 = Math.floor(t.x0 / TILE), tx1 = Math.floor((t.x0 + t.nx * TOPS_CELL) / TILE);
    const ty0 = Math.floor(t.y0 / TILE), ty1 = Math.floor((t.y0 + t.ny * TOPS_CELL) / TILE);
    const e: TopsEntry = { t, keys };
    for (let tx = tx0; tx <= tx1; tx++) for (let ty = ty0; ty <= ty1; ty++) {
      const k = key(tx, ty);
      let l = this.byTile.get(k);
      if (!l) this.byTile.set(k, (l = []));
      l.push(e);
      keys.push(k);
    }
    this.count++;
    this.bytes += t.data.byteLength;
    this.made++;
    this.madeMs += t.ms;
    if (t.ms > this.madeMax) this.madeMax = t.ms;
    return e;
  }

  remove(e: TopsEntry): void {
    for (const k of e.keys) {
      const l = this.byTile.get(k);
      if (!l) continue;
      const i = l.indexOf(e);
      if (i >= 0) l.splice(i, 1);
      if (!l.length) this.byTile.delete(k);
    }
    this.count--;
    this.bytes -= e.t.data.byteLength;
  }

  /** the highest flat surface within `r` m (east and north, r <= TOPS_CELL / 2) of (x east, y north), -Infinity if
   *  none: a top read from a cell is that cell's highest, so up to a cell and a half off counts too */
  topNear(x: number, y: number, r: number): number {
    const l = this.byTile.get(key(Math.floor(x / TILE), Math.floor(y / TILE)));
    if (!l) return -Infinity;
    let best = -Infinity;
    for (let n = 0; n < l.length; n++) {
      const t = l[n].t;
      let i0 = Math.floor((x - r - t.x0) / TOPS_CELL), i1 = Math.floor((x + r - t.x0) / TOPS_CELL);
      let j0 = Math.floor((y - r - t.y0) / TOPS_CELL), j1 = Math.floor((y + r - t.y0) / TOPS_CELL);
      if (i1 < 0 || j1 < 0 || i0 >= t.nx || j0 >= t.ny) continue;
      if (i0 < 0) i0 = 0;
      if (j0 < 0) j0 = 0;
      if (i1 >= t.nx) i1 = t.nx - 1;
      if (j1 >= t.ny) j1 = t.ny - 1;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const v = t.data[j * t.nx + i];
        if (v === 0) continue;
        const h = v === 255 ? Infinity : t.base + v;
        if (h > best) best = h;
      }
    }
    return best;
  }
}

export const surfaceTops = new SurfaceTops();
