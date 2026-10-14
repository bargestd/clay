// The editor's sculpting on the GPU (src/gen/sculpt.ts): one RGBA half-float texture holding a 129 x 129 tile per
// sculpted block (metres added, and their slope east and north, so the terrain's normals bend with it without a
// sampler in the fragment shader, which has none to spare), and in its first slot the block table: texel (ci, cj) is
// the block's slot, or 0. The terrain's vertex shader reads it (terrain.ts SCULPT_GLSL): one fetch for a block that is
// not sculpted, two for one that is. It is built when the game starts with sculpting in world.json, or the first
// time the editor sculpts; a stroke rewrites only the rows it changed. With no sculpting there is no texture at all.
import * as THREE from 'three';
import { SCULPT_N, SCULPT_P, type SculptData } from '../gen/sculpt';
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

  constructor(readonly grid: Omit<SculptData, 'tiles'>) {
    if (grid.gx > SCULPT_P || grid.gy > SCULPT_P) throw new Error('sculpt atlas: the block grid does not fit its table');
    this.q = new THREE.Vector4(grid.x0, grid.y0, grid.chunk, PER_ROW);
    this.g = new THREE.Vector2(grid.gx, grid.gy);
    this.cellM = grid.chunk / SCULPT_N;
    this.texture = this.make(2);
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
    const H = THREE.DataUtils.toHalfFloat;
    if (!t) {
      if (slot === undefined) return;
      this.slots.delete(key);
      this.free.push(slot);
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
    const tex = this.texture, tw = tex.image.width, td = tex.image.data as Uint16Array;
    td[(cj * tw + ci) * 4] = H(slot);
    const ox = (slot % PER_ROW) * SCULPT_P, oy = Math.floor(slot / PER_ROW) * SCULPT_P;
    const [i0, j0, i1, j1] = rect ?? [0, 0, SCULPT_N, SCULPT_N];
    // (slopes of the points next to the change move too)
    const a0 = Math.max(0, i0 - 1), b0 = Math.max(0, j0 - 1), a1 = Math.min(SCULPT_N, i1 + 1), b1 = Math.min(SCULPT_N, j1 + 1);
    const c2 = 2 * this.cellM;
    for (let j = b0; j <= b1; j++) {
      const row = j * SCULPT_P;
      for (let i = a0; i <= a1; i++) {
        const v = t[row + i];
        const e = i < SCULPT_N ? t[row + i + 1] : v, wv = i > 0 ? t[row + i - 1] : v;
        const n = j < SCULPT_N ? t[row + SCULPT_P + i] : v, s = j > 0 ? t[row - SCULPT_P + i] : v;
        const o = ((oy + j) * tw + ox + i) * 4;
        td[o] = H(v);
        td[o + 1] = H((e - wv) / (i > 0 && i < SCULPT_N ? c2 : c2 / 2));
        td[o + 2] = H((n - s) / (j > 0 && j < SCULPT_N ? c2 : c2 / 2));
      }
      tex.addUpdateRange(((oy + j) * tw + ox + a0) * 4, (a1 - a0 + 1) * 4);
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
