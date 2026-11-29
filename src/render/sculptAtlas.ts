// The editor's sculpting on the GPU (src/gen/sculpt.ts): one RGBA half-float texture holding a 129 x 129 tile per
// sculpted block (metres added, and their slope east and north, so the terrain's normals bend with it without a
// sampler in the fragment shader, which has none to spare), and in its first slot the block table: texel (ci, cj) is
// the block's slot, or 0. The terrain's vertex shader reads it (terrain.ts SCULPT_GLSL): one fetch for a block that is
// not sculpted, two for one that is. It is built when the game starts with sculpting in world.json, or the first
// time the editor sculpts; a stroke rewrites only the rows it changed. With no sculpting there is no texture at all.
import * as THREE from 'three';
import { SCULPT_N, SCULPT_P, type SculptData } from '../gen/sculpt';
import { packSculptRect, SCULPT_PAGES, type SculptRect } from '../gen/sculptPack';
import { memory } from '../stream/memory';

/** tiles a row of the texture (the first is the block table) */
const PER_ROW = 16;

export class SculptAtlas {
  texture: THREE.DataTexture;
  /** west and south edges of the block grid, block size, tiles a row (the shader's uScQ) */
  readonly q: THREE.Vector4;
  /** blocks east and north (uScG) */
  readonly g: THREE.Vector2;
  private readonly slots = new Map<string, number>();
  private readonly free: number[] = [];
  private rows = 0;
  private bytes = 0;
  private readonly cellM: number;
  /** which pages of 62.5 m are sculpted: SCULPT_PAGES bytes a block (sculptPack.ts sculptPages), dense by block */
  private readonly pages: Uint8Array;
  /** a block's chords (SculptField.chords): set before the first tile */
  chords: ((ci: number, cj: number) => Float32Array | null) | null = null;

  constructor(readonly grid: Omit<SculptData, 'tiles'>) {
    if (grid.gx > SCULPT_P || grid.gy > SCULPT_P) throw new Error('sculpt atlas: the block grid does not fit its table');
    this.q = new THREE.Vector4(grid.x0, grid.y0, grid.chunk, PER_ROW);
    this.g = new THREE.Vector2(grid.gx, grid.gy);
    this.cellM = grid.chunk / SCULPT_N;
    this.pages = new Uint8Array(grid.gx * grid.gy * SCULPT_PAGES);
    this.texture = this.make(2);
  }

  /** whether any of the map's rectangle [x0, x1] x [y0, y1] is on sculpted ground, to the nearest page. A few byte reads
   *  (the terrain asks per node it draws near the camera): no search, nothing allocated */
  live(x0: number, y0: number, x1: number, y1: number): boolean {
    const g = this.grid, s = g.chunk / SCULPT_PAGES, P = this.pages;
    const a = Math.max(0, Math.floor((x0 - g.x0) / s)), c = Math.min(g.gx * SCULPT_PAGES - 1, Math.floor((x1 - g.x0) / s));
    const b = Math.max(0, Math.floor((y0 - g.y0) / s)), d = Math.min(g.gy * SCULPT_PAGES - 1, Math.floor((y1 - g.y0) / s));
    for (let j = b; j <= d; j++) {
      for (let i = a; i <= c; i++) {
        if (P[((j >> 3) * g.gx + (i >> 3)) * SCULPT_PAGES + (j & 7)] & (1 << (i & 7))) return true;
      }
    }
    return false;
  }

  private make(rows: number): THREE.DataTexture {
    const w = PER_ROW * SCULPT_P, h = rows * SCULPT_P;
    const data = new Uint16Array(w * h * 4);
    const old = this.texture as THREE.DataTexture | undefined;
    const had = old ? PER_ROW * this.rows : 1;
    if (old) {
      // what was there, row by row (the width does not change)
      const od = old.image.data as Uint16Array;
      data.set(od.subarray(0, Math.min(od.length, data.length)));
      old.dispose();
      memory.remove('sculpt', this.bytes);
    }
    const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
    tex.minFilter = tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    this.rows = rows;
    this.bytes = data.byteLength;
    memory.add('sculpt', this.bytes);
    for (let k = had; k < PER_ROW * rows; k++) this.free.push(k);
    return tex;
  }

  /** a block's tile as it now is, or gone (null); `rect`: only these points changed (i0, j0, i1, j1, inclusive) */
  set(key: string, t: Float32Array | null, rect?: [number, number, number, number]): void {
    const [ci, cj] = key.split(',').map(Number);
    let slot = this.slots.get(key);
    const data = this.texture.image.data as Uint16Array, w = this.texture.image.width;
    if (!t) {
      if (slot === undefined) return;
      this.slots.delete(key);
      this.free.push(slot);
      this.pages.fill(0, (cj * this.grid.gx + ci) * SCULPT_PAGES, (cj * this.grid.gx + ci + 1) * SCULPT_PAGES);
      data[(cj * w + ci) * 4] = 0;
      this.texture.addUpdateRange((cj * w + ci) * 4, 4);
      this.texture.needsUpdate = true;
      return;
    }
    if (slot === undefined) {
      if (!this.free.length) {
        // (the texture grows: a new one, copied; the first stroke of a block past its size pays for that once)
        this.texture = this.make(this.rows * 2);
        this.onGrow?.(this.texture);
      }
      slot = this.free.shift()!;
      this.slots.set(key, slot);
      rect = undefined;
    }
    this.write(ci, cj, slot, packSculptRect(t, this.cellM, rect, this.chords?.(ci, cj)));
  }

  /**
   * A tile's changed points already packed (src/gen/sculptPack.ts: the place worker packs a brush's stamp), copied in
   * row by row. False when the block has no slot yet: the caller then sets the whole tile.
   */
  setPacked(key: string, p: SculptRect): boolean {
    const slot = this.slots.get(key);
    if (slot === undefined) return false;
    const [ci, cj] = key.split(',').map(Number);
    this.write(ci, cj, slot, p);
    return true;
  }

  private write(ci: number, cj: number, slot: number, p: SculptRect): void {
    const tex = this.texture, tw = tex.image.width, td = tex.image.data as Uint16Array;
    this.pages.set(p.pages, (cj * this.grid.gx + ci) * SCULPT_PAGES);
    td[(cj * tw + ci) * 4] = THREE.DataUtils.toHalfFloat(slot);
    const ox = (slot % PER_ROW) * SCULPT_P, oy = Math.floor(slot / PER_ROW) * SCULPT_P;
    const [a0, b0, a1, b1] = p.rect, w = (a1 - a0 + 1) * 4;
    for (let j = b0; j <= b1; j++) {
      const at = ((oy + j) * tw + ox + a0) * 4;
      td.set(p.data.subarray((j - b0) * w, (j - b0 + 1) * w), at);
      tex.addUpdateRange(at, w);
    }
    tex.addUpdateRange((cj * tw + ci) * 4, 4);
    tex.needsUpdate = true;
  }

  /** told when the texture is replaced by a bigger one (the materials' uniform takes it) */
  onGrow: ((t: THREE.DataTexture) => void) | null = null;

  dispose(): void {
    this.texture.dispose();
    memory.remove('sculpt', this.bytes);
  }
}
