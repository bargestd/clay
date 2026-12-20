// The ground classes with the editor's painting in them (src/gen/groundPaint.ts), as the terrain reads them: the
// pipeline's 10 m class grid (R: class in the low nibble, building coverage in the high one) with a second byte (G: the
// painted class in the high nibble, how strongly its colour replaces the photograph in the low one), in the same texel
// the terrain's fragment shader fetches already, so painting costs it no fetch. Made only when there is paint (a world
// with none keeps the one-byte texture): one more byte a cell, on the GPU and here. A block repainted updates its rows
// of the texture, not the texture. Over the paint, the grass patches edited (src/grass/settings.ts patchCells: Kobina,
// 9 Nov 2026, "when I edit the shape path, the grass there doesn't change"): their cells' classes, so the ground's grass
// colour, its texture and the blades go where a patch's outline is, and not where it was.
import * as THREE from 'three';
import { CLASS_FROM, CELL, DRY, LOOK_KEY, WATER_CLASS, cellsPerBlock } from '../gen/groundPaint';
import { memory } from '../stream/memory';
import { GroundLook } from './groundLook';

export class GroundPaint {
  readonly texture: THREE.DataTexture;
  private readonly rg: Uint8Array;
  private readonly n: number;
  /** the class grid's north-west corner (local m), and the block grid's origin */
  constructor(private readonly base: Uint8Array, readonly w: number, readonly h: number, readonly x0: number, readonly y1: number,
    private readonly bx0: number, private readonly by0: number, chunk: number, readonly turfRows = 0) {
    this.n = cellsPerBlock(chunk);
    // (under the grid's rows, the turf map's: src/render/turfMap.ts; no cell of the grid, and never read as one)
    this.rg = new Uint8Array(w * (h + turfRows) * 2);
    for (let i = 0; i < w * h; i++) this.rg[i * 2] = base[i];
    const t = new THREE.DataTexture(this.rg, w, h + turfRows, THREE.RGIntegerFormat, THREE.UnsignedByteType);
    t.internalFormat = 'RG8UI';
    t.minFilter = t.magFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    t.unpackAlignment = 1;
    t.needsUpdate = true;
    // (until its first upload, which is whole, a change needs no range: three would upload the ranges alone)
    t.onUpdate = () => { this.fresh = false; };
    this.texture = t;
    memory.add('ground', w * (h + 2 * turfRows));
  }
  private fresh = true;
  /** each block's composed paint as last set (a cell the patches leave is made again from it), and the patches' cells
   *  over it (cell index -> class) */
  private readonly tiles = new Map<string, Uint8Array | null>();
  private over = new Map<number, number>();

  /** a cell as the paint and the patches make it (its two bytes) */
  private compose(o: number, b: number, tile: Uint8Array | null, c: number): [number, number] {
    const own = this.over.get(o);
    if (own !== undefined) return [(b & 0xf0) | own, 0];
    const raw = tile ? tile[c] : 0, s = tile ? tile[c + 1] : 0, cls = raw & 15;
    // (the pipeline's water takes no paint but a water body's dry layer: DRY)
    if (s > 0 && ((b & 15) !== WATER_CLASS || (raw & DRY && raw !== 255))) return [s >= CLASS_FROM ? (b & 0xf0) | cls : b, (cls << 4) | Math.max(1, Math.round(s / 17))];
    return [b, 0];
  }

  /** the grass patches' cells (cell index -> class) over the paint: the cells they leave made again from the paint */
  overlay(next: Map<number, number>): void {
    const was = this.over;
    this.over = next;
    const n = this.n, rows = new Map<number, [number, number]>();
    // (the block last looked up: a patch's cells lie side by side)
    let bi = NaN, bj = NaN, tile: Uint8Array | null = null;
    // (only a cell whose class changes: a patch moved a little is most of its cells as they were)
    const cell = (o: number) => {
      const i = o % this.w, j = Math.floor(o / this.w);
      // (its block's paint: the block over the cell's middle)
      const ci = Math.floor((this.x0 + (i + 0.5) * CELL - this.bx0) / (n * CELL)), cj = Math.floor((this.y1 - (j + 0.5) * CELL - this.by0) / (n * CELL));
      const i0 = Math.round((this.bx0 + ci * n * CELL - this.x0) / CELL), jN = Math.round((this.y1 - (this.by0 + (cj + 1) * n * CELL)) / CELL);
      if (ci !== bi || cj !== bj) { bi = ci; bj = cj; tile = this.tiles.get(`${ci},${cj}`) ?? null; }
      const [r, g] = this.compose(o, this.base[o], tile, ((n - 1 - (j - jN)) * n + (i - i0)) * 2);
      if (this.rg[o * 2] === r && this.rg[o * 2 + 1] === g) return;
      this.rg[o * 2] = r;
      this.rg[o * 2 + 1] = g;
      const l = rows.get(j);
      if (l) { if (i < l[0]) l[0] = i; else if (i > l[1]) l[1] = i; } else rows.set(j, [i, i]);
    };
    for (const [o, c] of next) if (was.get(o) !== c) cell(o);
    for (const o of was.keys()) if (!next.has(o)) cell(o);
    for (const [j, [lo, hi]] of rows) if (!this.fresh) this.texture.addUpdateRange((j * this.w + lo) * 4, (hi - lo + 1) * 4);
    if (rows.size) this.texture.needsUpdate = true;
  }

  /** the painted look (src/render/groundLook.ts), made at its first block; `onLook` hands its texture to the shaders */
  look: GroundLook | null = null;
  onLook: ((tex: THREE.DataTexture | null, rect: THREE.Vector4) => void) | null = null;

  /** a block's composed paint (src/gen/groundPaint.ts composePaint), or none: its cells as the pipeline made them; a
   *  block's look (composeLook) under LOOK_KEY and its key */
  set(key: string, tile: Uint8Array | null): void {
    if (key.startsWith(LOOK_KEY)) {
      if (!tile && !this.look) return;
      this.look ??= new GroundLook(this.bx0, this.by0, this.n * CELL, (t, r) => this.onLook?.(t, r));
      this.look.set(key.slice(LOOK_KEY.length), tile);
      return;
    }
    this.tiles.set(key, tile);
    const [ci, cj] = key.split(',').map(Number), n = this.n;
    // the block's cells in the grid (rows run south from the grid's north edge)
    const i0 = Math.round((this.bx0 + ci * n * CELL - this.x0) / CELL), jN = Math.round((this.y1 - (this.by0 + (cj + 1) * n * CELL)) / CELL);
    let any = false;
    for (let jj = 0; jj < n; jj++) {
      const j = jN + jj;                      // texture row (jj from the block's north edge)
      if (j < 0 || j >= this.h) continue;
      let lo = Infinity, hi = -1;
      for (let ii = 0; ii < n; ii++) {
        const i = i0 + ii;
        if (i < 0 || i >= this.w) continue;
        const o = j * this.w + i;
        // (the tile's cells run north from the block's south edge)
        const [r, g] = this.compose(o, this.base[o], tile, ((n - 1 - jj) * n + ii) * 2);
        if (this.rg[o * 2] === r && this.rg[o * 2 + 1] === g) continue;
        this.rg[o * 2] = r;
        this.rg[o * 2 + 1] = g;
        lo = Math.min(lo, i);
        hi = Math.max(hi, i);
      }
      // (the cells it changed in this row: three uploads a range as part of one row, and counts four components a
      // texel whatever the format)
      if (hi >= 0) { if (!this.fresh) this.texture.addUpdateRange((j * this.w + lo) * 4, (hi - lo + 1) * 4); any = true; }
    }
    if (any) this.texture.needsUpdate = true;
  }

  /** the classes as painted (the low nibble of each cell's first byte is its class, as the pipeline's are): what
   *  gpuocean's inland water is made again from after a water body changes (src/editor/modules/water.tsx) */
  classesNow(): Uint8Array {
    const out = new Uint8Array(this.w * this.h);
    for (let o = 0; o < out.length; o++) out[o] = this.rg[o * 2];
    return out;
  }

  /** the class byte of the cell at local (x, y) as painted (0 outside): the game's tyres ask it (src/main.ts soilAt) */
  classAt(x: number, y: number): number {
    const i = Math.floor((x - this.x0) / CELL), j = Math.floor((this.y1 - y) / CELL);
    return i < 0 || j < 0 || i >= this.w || j >= this.h ? 0 : this.rg[(j * this.w + i) * 2];
  }

  /** the cell at local (x, y): its two bytes (scripted checks) */
  at(x: number, y: number): [number, number] {
    const i = Math.floor((x - this.x0) / CELL), j = Math.floor((this.y1 - y) / CELL), o = j * this.w + i;
    return [this.rg[o * 2], this.rg[o * 2 + 1]];
  }

  dispose(): void {
    this.look?.dispose();
    this.texture.dispose();
    memory.remove('ground', this.w * (this.h + 2 * this.turfRows));
  }
}
