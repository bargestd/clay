// The ground's look as painted in the editor (src/gen/groundPaint.ts LOOK_CLASSES: wet, leaves, dust, bumps; Kobina,
// 3 Dec 2026: "make it possible to edit dirt places ... the tooling should now allow doing all of these manually"): one
// RGBA texel a 10 m cell, over the blocks that have some look painted and a margin of blocks round them, filtered, so
// the terrain and the road shaders read it smoothed across the cells with one fetch and draw the detail themselves
// (puddles in the hollows, the leaves, the dust). Nothing exists until a look is painted: no texture, no memory, and
// the shaders' reads are skipped (uLookOn). A stroke rewrites the texture (a few hundred cells a side: tens of KB);
// painting beyond it makes a larger one.
import * as THREE from 'three';
import { CELL, cellsPerBlock } from '../gen/groundPaint';
import { memory } from '../stream/memory';

/** blocks of margin round the painted ones, so a stroke near the edge rarely makes a new texture */
const MARGIN = 2;

export class GroundLook {
  texture: THREE.DataTexture | null = null;
  /** what the shaders take: the texture's south-west corner (local m) and one over its width and height (m) */
  readonly rect = new THREE.Vector4(0, 0, 1, 1);
  private readonly n: number;
  private readonly tiles = new Map<string, Uint8Array>();
  private box: [number, number, number, number] | null = null;
  private data: Uint8Array | null = null;
  private bytes = 0;

  /** (bx0, by0: the block grid's origin, local m) `changed`: a new texture, or none, for the shaders */
  constructor(private readonly bx0: number, private readonly by0: number, chunk: number,
    private readonly changed: (tex: THREE.DataTexture | null, rect: THREE.Vector4) => void) {
    this.n = cellsPerBlock(chunk);
  }

  /** a block's composed look (src/gen/groundPaint.ts composeLook: four bytes a cell, rows north from its south edge) */
  set(key: string, tile: Uint8Array | null): void {
    if (tile) this.tiles.set(key, tile);
    else if (!this.tiles.delete(key)) return;
    const [ci, cj] = key.split(',').map(Number), b = this.box;
    if (tile && b && this.data && ci >= b[0] && ci <= b[2] && cj >= b[1] && cj <= b[3]) {
      this.write(ci, cj, tile);
      this.texture!.needsUpdate = true;
      return;
    }
    if (!tile && b && this.data && this.tiles.size) {
      this.write(ci, cj, null);
      this.texture!.needsUpdate = true;
      return;
    }
    this.rebuild();
  }

  /** a block's cells into the texture's data (none: cleared) */
  private write(ci: number, cj: number, tile: Uint8Array | null): void {
    const n = this.n, b = this.box!, W = (b[2] - b[0] + 1) * n, d = this.data!;
    const i0 = (ci - b[0]) * n, j0 = (cj - b[1]) * n;
    for (let jj = 0; jj < n; jj++) {
      const o = ((j0 + jj) * W + i0) * 4;
      if (tile) d.set(tile.subarray(jj * n * 4, (jj + 1) * n * 4), o);
      else d.fill(0, o, o + n * 4);
    }
  }

  /** a texture over every block with a look, and the margin */
  private rebuild(): void {
    this.drop();
    if (!this.tiles.size) { this.changed(null, this.rect); return; }
    let i0 = Infinity, j0 = Infinity, i1 = -Infinity, j1 = -Infinity;
    for (const k of this.tiles.keys()) {
      const [ci, cj] = k.split(',').map(Number);
      i0 = Math.min(i0, ci); j0 = Math.min(j0, cj); i1 = Math.max(i1, ci); j1 = Math.max(j1, cj);
    }
    this.box = [i0 - MARGIN, j0 - MARGIN, i1 + MARGIN, j1 + MARGIN];
    const n = this.n, W = (i1 - i0 + 1 + 2 * MARGIN) * n, H = (j1 - j0 + 1 + 2 * MARGIN) * n;
    this.data = new Uint8Array(W * H * 4);
    for (const [k, t] of this.tiles) { const [ci, cj] = k.split(',').map(Number); this.write(ci, cj, t); }
    const t = new THREE.DataTexture(this.data, W, H, THREE.RGBAFormat, THREE.UnsignedByteType);
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.generateMipmaps = false;
    t.unpackAlignment = 1;
    t.needsUpdate = true;
    this.texture = t;
    this.bytes = W * H * 4;
    memory.add('groundLook', this.bytes);
    const side = n * CELL;
    this.rect.set(this.bx0 + this.box[0] * side, this.by0 + this.box[1] * side, 1 / (W * CELL), 1 / (H * CELL));
    this.changed(t, this.rect);
  }

  private drop(): void {
    if (!this.texture) return;
    this.texture.dispose();
    this.texture = null;
    this.data = null;
    this.box = null;
    memory.remove('groundLook', this.bytes);
    this.bytes = 0;
  }

  /** the look at local (x, y) into `out` (wet, leaves, dust, bumps: each 0..1): whether any is painted there. The
   *  game's tyres ask it (src/main.ts soilAt), and scripted checks */
  at(x: number, y: number, out: number[]): boolean {
    const b = this.box, d = this.data;
    out[0] = out[1] = out[2] = out[3] = 0;
    if (!b || !d) return false;
    const n = this.n, W = (b[2] - b[0] + 1) * n, H = (b[3] - b[1] + 1) * n;
    const i = Math.floor((x - this.rect.x) / CELL), j = Math.floor((y - this.rect.y) / CELL);
    if (i < 0 || j < 0 || i >= W || j >= H) return false;
    const o = (j * W + i) * 4;
    out[0] = d[o] / 255; out[1] = d[o + 1] / 255; out[2] = d[o + 2] / 255; out[3] = d[o + 3] / 255;
    return d[o] + d[o + 1] + d[o + 2] + d[o + 3] > 0;
  }

  dispose(): void { this.drop(); }
}
