// The ground laid flat under the roads, on the GPU (src/gen/terrainSampler.ts RoadBed, levelChunk; Kobina, 5 Nov
// 2026: "this flattening should be done under roads only"): one half-float texture holding a 64 x 64 tile per road
// chunk in the scene (metres added at the chunk's terrain mesh corners), and in its first rows the chunk table: texel
// (ci, cj) is the chunk's slot + 1, or 0 (the city's chunk grid, 116 x 68 since the east came in, takes two tile rows). The terrain's vertex shader reads it at its vertices (terrain.ts BED_GLSL): one
// fetch where a chunk has no tile, two where it has; the grass blades' field at three corners of a triangle. A tile
// comes with its road chunk (src/stream/layers.ts roadLayer) and goes with it, so what it holds is bounded by the
// preset's road radius, not the city: 16 tiles a row, the rows doubling as needed (a road radius of 2.4 km holds about
// 90 chunks: 6 rows, 0.8 MB).
import * as THREE from 'three';
import { BED_N } from '../gen/terrainSampler';
import { memory } from '../stream/memory';

/** tiles a row of the texture (the first is the chunk table) */
export const BED_PER_ROW = 16;
/** three.js counts a texture's update ranges in RGBA components whatever its format (WebGLTextures updateTexture,
 *  r186: "only RGBA supported"), so a range of this one-channel texture is given four to a texel */
const RANGE = 4;

export class BedAtlas {
  texture: THREE.DataTexture;
  /** the detail domain's west and north edges, chunks east and north (the shader's uBedQ) */
  readonly q: THREE.Vector4;
  /** tile rows the chunk table takes (the shader's uBedT) */
  readonly tableRows: number;
  private readonly slots = new Map<number, number>();
  private readonly free: number[] = [];
  private rows = 0;
  private bytes = 0;
  /** the texture has not been sent up yet: its first upload is the whole of it, so no ranges are given (three.js sends
   *  only the ranges when there are any, and the tiles copied into a texture made bigger would never reach the GPU) */
  private whole = true;

  constructor(detail: readonly [number, number, number, number], private readonly gx: number, private readonly gy: number) {
    if (gx > BED_PER_ROW * BED_N) throw new Error('bed atlas: the chunk grid does not fit its table');
    this.q = new THREE.Vector4(detail[0], detail[3], gx, gy);
    this.tableRows = Math.ceil(gy / BED_N);
    this.texture = this.make(this.tableRows + 2);
  }

  private make(rows: number): THREE.DataTexture {
    const w = BED_PER_ROW * BED_N, h = rows * BED_N;
    const data = new Uint16Array(w * h);
    const old = this.texture as THREE.DataTexture | undefined;
    const had = old ? BED_PER_ROW * (this.rows - this.tableRows) : 0;
    if (old) {
      const od = old.image.data as Uint16Array;
      data.set(od.subarray(0, Math.min(od.length, data.length)));
      old.dispose();
      memory.remove('terrain', this.bytes);
    }
    const tex = new THREE.DataTexture(data, w, h, THREE.RedFormat, THREE.HalfFloatType);
    tex.minFilter = tex.magFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    this.whole = true;
    tex.onUpdate = () => { if (tex === this.texture) this.whole = false; };
    this.rows = rows;
    this.bytes = data.byteLength;
    memory.add('terrain', this.bytes);
    for (let k = had; k < BED_PER_ROW * (rows - this.tableRows); k++) this.free.push(k);
    return tex;
  }

  /** chunk (ci east, cj north)'s tile as it now is (BED_N x BED_N metres, row 0 its north edge), or gone (null) */
  set(ci: number, cj: number, t: Float32Array | null): void {
    if (ci < 0 || cj < 0 || ci >= this.gx || cj >= this.gy) return;
    const key = ci * 4096 + cj;
    let slot = this.slots.get(key);
    let tex = this.texture, tw = tex.image.width, td = tex.image.data as Uint16Array;
    if (!t) {
      if (slot === undefined) return;
      this.slots.delete(key);
      this.free.push(slot);
      td[cj * tw + ci] = 0;
      this.range(tex, cj * tw + ci, 1);
      tex.needsUpdate = true;
      return;
    }
    if (slot === undefined) {
      if (!this.free.length) {
        this.texture = this.make(this.tableRows + (this.rows - this.tableRows) * 2);
        this.onGrow?.(this.texture);
        tex = this.texture; tw = tex.image.width; td = tex.image.data as Uint16Array;
      }
      slot = this.free.shift()!;
      this.slots.set(key, slot);
    }
    const ox = (slot % BED_PER_ROW) * BED_N, oy = (this.tableRows + Math.floor(slot / BED_PER_ROW)) * BED_N;
    for (let j = 0; j < BED_N; j++) {
      const at = (oy + j) * tw + ox;
      for (let i = 0; i < BED_N; i++) td[at + i] = THREE.DataUtils.toHalfFloat(t[j * BED_N + i]);
      this.range(tex, at, BED_N);
    }
    td[cj * tw + ci] = THREE.DataUtils.toHalfFloat(slot + 1);
    this.range(tex, cj * tw + ci, 1);
    tex.needsUpdate = true;
  }

  /** `n` texels from texel `at` changed (nothing to say while the texture is to go up whole) */
  private range(tex: THREE.DataTexture, at: number, n: number): void {
    if (!this.whole) tex.addUpdateRange(at * RANGE, n * RANGE);
  }

  /** told when the texture is replaced by a bigger one (the materials' uniform takes it) */
  onGrow: ((t: THREE.DataTexture) => void) | null = null;

  /** GPU bytes */
  get gpuBytes(): number { return this.bytes; }

  dispose(): void {
    this.texture.dispose();
    memory.remove('terrain', this.bytes);
  }
}
