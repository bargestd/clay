// Where the game's trees stand over the ground, on the GPU, for what lies under them: the roads' fallen leaves
// (src/render/roadMaterial.ts ROAD_LEAVES; Kobina, 5 Dec 2026, on the leaves at the road corners: "they appear even
// in places with not trees"). One byte texture holding a 128 x 128 tile per vegetation chunk loaded (500 m: a texel
// about 3.9 m; 255 under a crown, falling to 0 a little past it), made by the vegetation's worker from the plants it
// holds (wasm/accra-veg `canopy`: the trees of every loaded chunk that reach the tile, so a crown over a chunk's edge
// is in both), and in its first rows the chunk table: texel (ci, cj) is the chunk's slot + 1, or 0 (ci east from the
// detail domain's west edge, cj south from its north edge). What it holds is bounded by the leaves' far fade, not the
// city: the worker sends the tiles of the chunks whose middle is within fade.ts's `leaves` far distance and 300 m of
// the camera (700 m on High), and lets one go 150 m further out, so 9 to 16 tiles: 16 a row, one row and the table,
// 0.5 MB (the rows double if ever needed). Made only where something reads it (Quality.groundDetail 2 with the trees).
import * as THREE from 'three';
import { memory } from '../stream/memory';

/** texels a side of a tile (wasm/accra-veg CAN_N) */
export const CAN_N = 128;
/** tiles a row of the texture (the first tile row, or rows, are the chunk table) */
export const CAN_PER_ROW = 16;
/** three.js counts a texture's update ranges in RGBA components whatever its format (as bedAtlas.ts) */
const RANGE = 4;

export class CanopyAtlas {
  texture: THREE.DataTexture;
  /** the detail domain's west and north edges, the chunk's size (m), the table's tile rows: the shader's uCanQ */
  readonly q: THREE.Vector4;
  private readonly tableRows: number;
  private readonly slots = new Map<number, number>();
  private readonly free: number[] = [];
  private rows = 0;
  private bytes = 0;
  private whole = true;

  constructor(detail: readonly [number, number, number, number], private readonly chunk: number) {
    this.gx = Math.round((detail[2] - detail[0]) / chunk);
    this.gy = Math.round((detail[3] - detail[1]) / chunk);
    if (this.gx > CAN_PER_ROW * CAN_N) throw new Error('canopy atlas: the chunk grid does not fit its table');
    this.tableRows = Math.ceil(this.gy / CAN_N);
    this.q = new THREE.Vector4(detail[0], detail[3], chunk, this.tableRows);
    this.texture = this.make(this.tableRows + 1);
  }
  private readonly gx: number;
  private readonly gy: number;

  private make(rows: number): THREE.DataTexture {
    const w = CAN_PER_ROW * CAN_N, h = rows * CAN_N;
    const data = new Uint8Array(w * h);
    const old = this.texture as THREE.DataTexture | undefined;
    const had = old ? CAN_PER_ROW * (this.rows - this.tableRows) : 0;
    if (old) {
      const od = old.image.data as Uint8Array;
      data.set(od.subarray(0, Math.min(od.length, data.length)));
      old.dispose();
      memory.remove('veg', this.bytes);
    }
    const tex = new THREE.DataTexture(data, w, h, THREE.RedFormat, THREE.UnsignedByteType);
    tex.minFilter = tex.magFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.unpackAlignment = 1;
    tex.needsUpdate = true;
    this.whole = true;
    tex.onUpdate = () => { if (tex === this.texture) this.whole = false; };
    this.rows = rows;
    this.bytes = data.byteLength;
    memory.add('veg', this.bytes);
    for (let k = had; k < CAN_PER_ROW * (rows - this.tableRows); k++) this.free.push(k);
    return tex;
  }

  /** the chunk centred on (ox, oz) (world x and z)'s tile as it now is (row j at z = oz - chunk / 2 + (j + 0.5)
   *  texel), or gone (null) */
  set(ox: number, oz: number, t: Uint8Array | null): void {
    const ci = Math.floor((ox - this.q.x) / this.chunk), cj = Math.floor((oz + this.q.y) / this.chunk);
    if (ci < 0 || cj < 0 || ci >= this.gx || cj >= this.gy) return;
    const key = ci * 4096 + cj;
    let slot = this.slots.get(key);
    let tex = this.texture, tw = tex.image.width, td = tex.image.data as Uint8Array;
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
        tex = this.texture; tw = tex.image.width; td = tex.image.data as Uint8Array;
      }
      slot = this.free.shift()!;
      this.slots.set(key, slot);
    }
    if (slot + 1 > 255) return;                                   // (the table's byte: 254 tiles, far past any preset)
    const x0 = (slot % CAN_PER_ROW) * CAN_N, y0 = (this.tableRows + Math.floor(slot / CAN_PER_ROW)) * CAN_N;
    for (let j = 0; j < CAN_N; j++) {
      const at = (y0 + j) * tw + x0;
      td.set(t.subarray(j * CAN_N, (j + 1) * CAN_N), at);
      this.range(tex, at, CAN_N);
    }
    td[cj * tw + ci] = slot + 1;
    this.range(tex, cj * tw + ci, 1);
    tex.needsUpdate = true;
  }

  private range(tex: THREE.DataTexture, at: number, n: number): void {
    if (!this.whole) tex.addUpdateRange(at * RANGE, n * RANGE);
  }

  /** GPU bytes */
  get gpuBytes(): number { return this.bytes; }
}

/** GLSL: canopyAt(w), how much tree stands over a point (w: world x, z), 0..1: the chunk's tile read bilinearly, 0
 *  where no tile is. Five fetches */
export const CANOPY_GLSL = /* glsl */ `
  uniform sampler2D uCan;
  uniform vec4 uCanQ;
  float canopyAt(vec2 w){
    vec2 mp = vec2(w.x - uCanQ.x, uCanQ.y + w.y);
    ivec2 c = ivec2(floor(mp / uCanQ.z));
    ivec2 ts = textureSize(uCan, 0);
    if (c.x < 0 || c.y < 0 || c.x >= ts.x || c.y >= int(uCanQ.w) * ${CAN_N}) return 0.0;
    int slot = int(texelFetch(uCan, c, 0).r * 255.0 + 0.5) - 1;
    if (slot < 0) return 0.0;
    ivec2 o = ivec2((slot % ${CAN_PER_ROW}) * ${CAN_N}, (int(uCanQ.w) + slot / ${CAN_PER_ROW}) * ${CAN_N});
    if (o.y + ${CAN_N} > ts.y) return 0.0;
    vec2 f = (mp / uCanQ.z - vec2(c)) * ${CAN_N}.0 - 0.5;
    ivec2 i0 = ivec2(floor(f));
    vec2 t = f - floor(f);
    ivec2 a = o + clamp(i0, ivec2(0), ivec2(${CAN_N - 1})), b = o + clamp(i0 + 1, ivec2(0), ivec2(${CAN_N - 1}));
    return mix(mix(texelFetch(uCan, a, 0).r, texelFetch(uCan, ivec2(b.x, a.y), 0).r, t.x),
      mix(texelFetch(uCan, ivec2(a.x, b.y), 0).r, texelFetch(uCan, b, 0).r, t.x), t.y);
  }`;
