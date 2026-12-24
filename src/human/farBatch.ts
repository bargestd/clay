// Adam's far crowd in a handful of draws (14 Dec 2026; the scale plan's item 3: "the far crowd in a constant handful
// of draws", everyone at the far level drawn in about four draws whatever their number, no three.js object of theirs
// left in the scene).
//
// A person at the far level (ladder.ts L4) who has settled there is drawn by its stand-in (farBody.ts): the shared far
// body with its paint and triangles, its base layer, its garments and its shoes, each skinned on the GPU by its street
// palette (gpuSkin.ts). That is six or seven draws a person: at 60 people on High three quarters of the page's main
// thread went in three.js's work a draw. Here those people are drawn by four batches, one draw each for everyone
// (WEBGL_multi_draw through three's BatchedMesh): the stand-ins' bodies, their base layers, the garments, the shoes.
//
// What is the same as the person's own draws: the geometry (its buffers copied in at its entry, the indices moved to
// where its vertices went), the skinning (three's own chunks, the bones read from one palette texture where each
// person has its rows, the bind its mesh's), the material's program (the same material, with Adam's patches as they
// are: the base layer's knit, cut and band; the garments' palette recolour, colour blocks and stand-off), and every
// value a material's program reads from its uniforms, read here from a table by the draw's row: a uniform of the
// program is made a global of it, set at the top of its main from the table (`perDraw`). The maps: each garment's and
// shoe's in a texture array of the batch, a layer each picture, its levels made from the picture (as light for sRGB,
// as the GPU makes them), the picture made square at 128 px where it was a little narrower (the 128 px copies of
// mapLevels.mjs are 122 to 128 px a side); a material without a map reads a white layer, which changes nothing.
//
// Who is batched: a person drawn by its stand-in (asleep), not wet or dirty (its stand-in is not), whose garments draw
// no print and no detail, and whose maps are each at most 128 px; anyone else is drawn as before. A person leaves the
// batch before anything of it changes (a level asked, woken, gone); its own objects are put back in its group then.
//
// Per frame: the people's places (their groups' world matrices, which Human.see makes) and whether each is seen, read
// into the crowd kernel (wasm/accra-crowd) in one loop; one call there makes every batch's draw list and the rows'
// matrices; those are copied into three's buffers. A pose copies the person's 18 street matrices (and its shoes' 4)
// into the palette's rows; the palette is sent once a frame, whole (ANGLE on Metal: a whole send costs less than a
// part of a buffer the GPU still reads). Nothing is allocated in a frame.
import * as THREE from 'three';
import initCrowd, { FarCrowd, layer_rest } from '../wasm/crowd/accra_crowd.js';
import { FAR_LOOK } from './figure';
import { baseLayerMaterial, patchBaseLayer } from './baseLayer';
import { colourUniforms, patchColours } from './wardrobe/look/recolour';
import { patchPush } from './wardrobe/look/view';
import { warmSrgbWrites } from '../render/warm';

// ---- the crowd kernel (wasm/accra-crowd)
let crowdMemory: WebAssembly.Memory | null = null;
let crowdReady: Promise<void> | null = null;
let crowdTs = false;
/** the kernel, compiled once a page */
export function loadCrowd(): Promise<void> {
  crowdReady ??= initCrowd().then((x) => { crowdMemory = x.memory; }).catch((e: unknown) => { console.warn(`accra-crowd: ${e instanceof Error ? e.message : String(e)}`); });
  return crowdReady;
}
/** the far stand-in's layer's rest in TypeScript, not in the kernel (?crowd=ts: the A/B) */
export function crowdInTs(on: boolean): void { crowdTs = on; }

/** the stand-in's base layer's rest (farBody.ts): the variant's rest and Adam's offset from the person's skin, which
 *  the scale leaves as it is; in the kernel (the same floats to the bit), or here before it is in or with ?crowd=ts */
export function layerRest(rest: Float32Array, offset: Float32Array, scale: number): Float32Array {
  if (crowdMemory && !crowdTs) return layer_rest(rest, offset, scale);
  const pos = new Float32Array(rest.length);
  for (let i = 0; i < rest.length; i++) pos[i] = rest[i] + offset[i] / scale;
  return pos;
}

// ---- a draw's values on its row of the batch's table
type FType = 'float' | 'vec2' | 'vec3' | 'mat3' | 'mat4';
/** a value a draw reads: a uniform of the program made a global of it (`own`: not a uniform, declared here, read in
 *  the vertex stage, the fragment stage or both) */
interface Field { name: string; type: FType; n?: number; own?: 'v' | 'f' | 'vf' }
/** where each field is on a row: its first texel, and a lone float's component */
interface Layout { texels: number; at: Map<string, { t: number; c: number }>; fields: Field[] }
function layoutOf(fields: Field[]): Layout {
  const at = new Map<string, { t: number; c: number }>();
  let t = 0, loose = -1, c = 4;
  for (const f of fields) {
    if (f.type === 'float' && !f.n) {
      if (c === 4) { loose = t++; c = 0; }
      at.set(f.name, { t: loose, c: c++ });
      continue;
    }
    at.set(f.name, { t, c: 0 });
    const n = f.n ?? 1;
    t += f.type === 'float' ? Math.ceil(n / 4) : f.type === 'mat3' ? 3 * n : f.type === 'mat4' ? 4 * n : n;
  }
  return { texels: t, at, fields };
}
const XYZW = 'xyzw';
/** the stage's lines that read its fields from the table at row `farRow` (only the texels they need) */
function readFields(L: Layout, fields: Field[]): string {
  const need = new Set<number>(), lines: string[] = [];
  const tex = (k: number) => { need.add(k); return `farT${k}`; };
  for (const f of fields) {
    const { t, c } = L.at.get(f.name)!;
    if (f.type === 'float' && !f.n) { lines.push(`${f.name} = ${tex(t)}.${XYZW[c]};`); continue; }
    const n = f.n ?? 0;
    for (let i = 0; i < Math.max(1, n); i++) {
      const lhs = n ? `${f.name}[${i}]` : f.name;
      if (f.type === 'float') lines.push(`${lhs} = ${tex(t + (i >> 2))}.${XYZW[i & 3]};`);
      else if (f.type === 'vec2') lines.push(`${lhs} = ${tex(t + i)}.xy;`);
      else if (f.type === 'vec3') lines.push(`${lhs} = ${tex(t + i)}.xyz;`);
      else if (f.type === 'mat3') { const k = t + 3 * i; lines.push(`${lhs} = mat3(${tex(k)}.xyz, ${tex(k + 1)}.xyz, ${tex(k + 2)}.xyz);`); }
      else { const k = t + 4 * i; lines.push(`${lhs} = mat4(${tex(k)}, ${tex(k + 1)}, ${tex(k + 2)}, ${tex(k + 3)});`); }
    }
  }
  const fetch = [...need].sort((a, b) => a - b).map((k) => `vec4 farT${k} = texelFetch(uFarTable, ivec2(${k}, farRow), 0);`);
  return [...fetch, ...lines].join('\n\t');
}
type Value = number | ArrayLike<number> | THREE.Color | THREE.Vector2 | THREE.Vector3 | THREE.Vector4 | THREE.Matrix3 | THREE.Matrix4 | readonly (THREE.Color | THREE.Vector3 | number)[];
/** a value's floats */
function floatsOf(v: Value, out: number[]): void {
  if (typeof v === 'number') { out.push(v); return; }
  if (v instanceof THREE.Color) { out.push(v.r, v.g, v.b); return; }
  if (v instanceof THREE.Vector2) { out.push(v.x, v.y); return; }
  if (v instanceof THREE.Vector3) { out.push(v.x, v.y, v.z); return; }
  if (v instanceof THREE.Vector4) { out.push(v.x, v.y, v.z, v.w); return; }
  if (v instanceof THREE.Matrix3 || v instanceof THREE.Matrix4) { out.push(...v.elements); return; }
  for (const x of Array.from(v as ArrayLike<number | THREE.Color | THREE.Vector3>)) floatsOf(x as Value, out);
}
const _f: number[] = [];
/** a field's value onto its row (`table` the batch's, `w` its texels a row) */
function packField(L: Layout, f: Field, v: Value, table: Float32Array, w: number, row: number): void {
  const { t, c } = L.at.get(f.name)!, base = 4 * (row * w + t);
  _f.length = 0;
  floatsOf(v, _f);
  if (f.type === 'float') { if (!f.n) table[base + c] = _f[0]; else for (let i = 0; i < f.n; i++) table[base + i] = _f[i] ?? 0; return; }
  const per = f.type === 'vec2' ? 2 : f.type === 'vec3' ? 3 : f.type === 'mat3' ? 9 : 16, n = f.n ?? 1;
  for (let i = 0; i < n; i++) {
    if (f.type === 'mat3') for (let k = 0; k < 3; k++) for (let j = 0; j < 3; j++) table[base + 4 * (3 * i + k) + j] = _f[per * i + 3 * k + j] ?? 0;
    else if (f.type === 'mat4') for (let k = 0; k < 16; k++) table[base + 16 * i + k] = _f[per * i + k] ?? 0;
    else for (let j = 0; j < per; j++) table[base + 4 * i + j] = _f[per * i + j] ?? 0;
  }
}

/** three's chunks put in place (as WebGLProgram does after onBeforeCompile), so the uniforms they declare can be found */
const INCLUDE = /^[ \t]*#include +<([\w\d./]+)>/gm;
function expand(src: string): string {
  return src.replace(INCLUDE, (_: string, name: string) => {
    const c = (THREE.ShaderChunk as unknown as Record<string, string>)[name];
    if (c === undefined) throw new Error(`farBatch: no chunk ${name}`);
    return expand(c);
  });
}
/** a text that must be there once, replaced */
function swap(src: string, from: string | RegExp, to: string, what: string): string {
  const n = typeof from === 'string' ? src.split(from).length - 1 : (src.match(new RegExp(from.source, 'g')) ?? []).length;
  if (n !== 1) throw new Error(`farBatch: ${what} is in the program ${n} times, not once as expected`);
  return src.replace(from, to);
}

/** the street matrices' rows a person has in the palette: its 18, its shoes' 4 (at 18), room to 24 */
const BONES_A_PERSON = 24, SHOE_BONES_AT = 18, BONES_A_ROW = 256;
/** three's skinning chunks reading the batch's palette at the draw's bones (`farBones`) and its bind */
const SKIN_PARS = `#define USE_SKINNING
attribute vec4 skinIndex;
attribute vec4 skinWeight;
uniform highp sampler2D uFarBones;
mat4 bindMatrix;
mat4 bindMatrixInverse;
float farBones;
mat4 getBoneMatrix( const in float i ) {
	int g = int( farBones ) + int( i );
	int x = ( g & ${BONES_A_ROW - 1} ) * 4;
	int y = g >> ${Math.log2(BONES_A_ROW)};
	vec4 v1 = texelFetch( uFarBones, ivec2( x, y ), 0 );
	vec4 v2 = texelFetch( uFarBones, ivec2( x + 1, y ), 0 );
	vec4 v3 = texelFetch( uFarBones, ivec2( x + 2, y ), 0 );
	vec4 v4 = texelFetch( uFarBones, ivec2( x + 3, y ), 0 );
	return mat4( v1, v2, v3, v4 );
}`;
/** what every batch's draws read: its bones and its bind (its mesh's; the bind's inverse is the identity for all,
 *  gpuSkin.ts skinMesh, the shoes' mesh.bind) */
const SKIN_FIELDS: Field[] = [{ name: 'farBones', type: 'float', own: 'v' }, { name: 'bindMatrix', type: 'mat4', own: 'v' }];

/** a material's program drawn by a batch: its uniforms in `fields` read from the table by the draw's row, its skin the
 *  palette's, then `more` (the maps' samplers) */
function farProgram(sh: THREE.WebGLProgramParametersWithUniforms, L: Layout, u: Record<string, THREE.IUniform>, more?: (v: string, f: string) => [string, string]): void {
  Object.assign(sh.uniforms, u);
  let v = expand(sh.vertexShader), f = expand(sh.fragmentShader);
  const inV: Field[] = [], inF: Field[] = [];
  for (const fd of L.fields) {
    if (fd.own) { if (fd.own.includes('v')) inV.push(fd); if (fd.own.includes('f')) inF.push(fd); continue; }
    const re = new RegExp(`uniform\\s+(?:(?:highp|mediump|lowp)\\s+)?${fd.type}\\s+${fd.name}\\s*(\\[[^\\]]+\\])?\\s*;`);
    const mv = v.match(re), mf = f.match(re);
    if (mv) { v = v.replace(re, `${fd.type} ${fd.name}${mv[1] ?? ''};`); inV.push(fd); }
    if (mf) { f = f.replace(re, `${fd.type} ${fd.name}${mf[1] ?? ''};`); inF.push(fd); }
    if (!mv && !mf) throw new Error(`farBatch: the program has no uniform ${fd.name}`);
  }
  // (the skin: three's own chunks, on the palette's rows; the bind's inverse the identity)
  v = swap(v, THREE.ShaderChunk.skinning_pars_vertex, SKIN_PARS, 'three\'s skinning');
  const ownV = inV.filter((x) => x.own && x.name !== 'farBones' && x.name !== 'bindMatrix').map((x) => `${x.type} ${x.name}${x.n ? `[${x.n}]` : ''};`).join('\n');
  const ownF = inF.filter((x) => x.own).map((x) => `${x.type} ${x.name}${x.n ? `[${x.n}]` : ''};`).join('\n');
  v = `flat varying int vFarRow;\nuniform highp sampler2D uFarTable;\n${ownV}\n` + swap(v, 'void main() {', `void main() {
	int farRow = int( getIndirectIndex( gl_DrawID ) );
	vFarRow = farRow;
	bindMatrixInverse = mat4( 1.0 );
	${readFields(L, inV)}`, 'main');
  f = `flat varying int vFarRow;\nuniform highp sampler2D uFarTable;\n${ownF}\n` + swap(f, 'void main() {', `void main() {
	int farRow = vFarRow;
	${readFields(L, inF)}`, 'main');
  if (more) [v, f] = more(v, f);
  sh.vertexShader = v;
  sh.fragmentShader = f;
}

/** a map's texture array: a layer a picture, 128 px square, its levels made by the kernel; layer 0 white (a material
 *  without the map reads it and is the same) */
/** a texture's picture, as three keys it */
type Src = THREE.Texture['source'];
const LAYER_PX = 128, LAYER_LEVELS = Math.log2(LAYER_PX) + 1;
/** a layer's bytes, every level */
const LAYER_BYTES = Array.from({ length: LAYER_LEVELS }, (_, l) => (LAYER_PX >> l) ** 2 * 4).reduce((a, b) => a + b, 0);
class MapArray {
  readonly texture: THREE.DataArrayTexture;
  private readonly layers = new Map<Src, { layer: number; users: number }>();
  private readonly free: number[] = [];
  private gl: WebGL2RenderingContext;
  private tex: WebGLTexture | null = null;
  constructor(private readonly renderer: THREE.WebGLRenderer, readonly cap: number, readonly srgb: boolean, aniso: number) {
    const t = new THREE.DataArrayTexture(null, LAYER_PX, LAYER_PX, cap);
    t.format = THREE.RGBAFormat;
    t.type = THREE.UnsignedByteType;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.anisotropy = aniso;
    t.flipY = false;
    // (its storage, every level, made by three and empty; the layers' levels sent by hand, each whole: vegetation.ts's
    // way, three's own would make the whole array's levels again after every layer)
    t.generateMipmaps = false;
    t.mipmaps = Array.from({ length: LAYER_LEVELS }, (_, l) => ({ data: null, width: LAYER_PX >> l, height: LAYER_PX >> l })) as unknown as THREE.Texture['mipmaps'];
    t.source.dataReady = false;
    t.needsUpdate = true;
    this.texture = t;
    this.gl = renderer.getContext() as WebGL2RenderingContext;
    for (let i = cap - 1; i >= 1; i--) this.free.push(i);
  }
  /** the storage made and the white layer sent (once, at the batch's making) */
  init(white: Uint8Array): void {
    this.renderer.initTexture(this.texture);
    this.tex = (this.renderer.properties.get(this.texture) as { __webglTexture?: WebGLTexture }).__webglTexture ?? null;
    this.send(0, white);
  }
  private send(layer: number, levels: Uint8Array): void {
    const gl = this.gl, st = this.renderer.state as unknown as { bindTexture(t: number, x: WebGLTexture | null): void; pixelStorei(k: number, v: number | boolean): void };
    if (!this.tex) return;
    st.bindTexture(gl.TEXTURE_2D_ARRAY, this.tex);
    st.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    st.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    st.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    let at = 0;
    for (let l = 0; l < LAYER_LEVELS; l++) {
      const s = LAYER_PX >> l, n = s * s * 4;
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, l, 0, 0, layer, s, s, 1, gl.RGBA, gl.UNSIGNED_BYTE, levels, at);
      at += n;
    }
  }
  /** whether `t`'s picture has its layer */
  has(t: THREE.Texture): boolean { return this.layers.has(t.source); }
  /** the layer `t`'s picture is in (read, its levels made and sent now if it is new); null: not now (not loaded, no
   *  room); -1: never (larger than a layer, or not a picture) */
  take(t: THREE.Texture, crowd: FarCrowd): number | null {
    const had = this.layers.get(t.source);
    if (had) { had.users++; return had.layer; }
    const img = t.image as (HTMLImageElement | ImageBitmap | HTMLCanvasElement) & { width: number; height: number } | null;
    if (!img || !img.width) return null;
    if (img.width > LAYER_PX || img.height > LAYER_PX || !(img instanceof HTMLImageElement || img instanceof ImageBitmap || img instanceof HTMLCanvasElement)) return -1;
    if (!this.free.length) return null;
    const c = new OffscreenCanvas(img.width, img.height), x = c.getContext('2d', { willReadFrequently: true });
    if (!x) return -1;
    x.drawImage(img as CanvasImageSource, 0, 0);
    const px = x.getImageData(0, 0, img.width, img.height).data;
    // (the picture as three sends it: flipped when the texture says, and an ImageBitmap as it is)
    const len = crowd.mips(new Uint8Array(px.buffer, px.byteOffset, px.byteLength), img.width, img.height, LAYER_PX, this.srgb, t.flipY && !(img instanceof ImageBitmap));
    const layer = this.free.pop()!;
    this.send(layer, new Uint8Array(crowdMemory!.buffer, crowd.levels_ptr(), len));
    this.layers.set(t.source, { layer, users: 1 });
    return layer;
  }
  give(t: Src): void {
    const e = this.layers.get(t);
    if (!e || --e.users > 0) return;
    this.layers.delete(t);
    this.free.push(e.layer);
  }
  get used(): number { return this.layers.size; }
  get bytes(): number { return LAYER_BYTES * this.cap; }
  dispose(): void { this.texture.dispose(); }
}

// ---- the batches
type Attr = { name: string; size: number; array: Float32ArrayConstructor | Uint8ArrayConstructor | Uint16ArrayConstructor };
const F32 = Float32Array, U8 = Uint8Array, U16 = Uint16Array;
const POS: Attr = { name: 'position', size: 3, array: F32 }, NRM: Attr = { name: 'normal', size: 3, array: F32 }, UV: Attr = { name: 'uv', size: 2, array: F32 };
const SKW: Attr = { name: 'skinWeight', size: 4, array: F32 };
const BODY = 0, LAYER = 1, GARMENT = 2, SHOES = 3;
const KIND_NAMES = ['body', 'layer', 'garment', 'shoes'];

/** three's BatchedMesh's own buffers, which the renderer reads at its draw (WebGLRenderer renderBufferDirect) */
interface BatchInner { _multiDrawStarts: Int32Array; _multiDrawCounts: Int32Array; _multiDrawCount: number; _matricesTexture: THREE.DataTexture; _indirectTexture: THREE.DataTexture; _geometryInitialized: boolean }

/** a geometry's place in a batch: its vertices and indices, and how many draws use it */
interface Placed { v: number; nv: number; i: number; ni: number; users: number }
class Batch {
  readonly mesh: THREE.BatchedMesh;
  readonly table: THREE.DataTexture;
  readonly w: number;
  readonly placed = new Map<THREE.BufferGeometry, Placed>();
  private dirtyGeo = false;
  tableDirty = false;
  /** the kernel's memory three's buffers are views of (made again if it grew) */
  private mem: ArrayBuffer | null = null;
  constructor(readonly k: number, readonly attrs: Attr[], readonly L: Layout, material: THREE.Material, readonly verts: number, readonly index: number, readonly rows: number, crowd: FarCrowd) {
    crowd.kind(k, verts, index, rows);
    this.mesh = new THREE.BatchedMesh(rows, 1, 1, material);
    this.mesh.name = `far batch ${KIND_NAMES[k]}`;
    const g = this.mesh.geometry;
    for (const a of attrs) g.setAttribute(a.name, new THREE.BufferAttribute(new a.array(verts * a.size), a.size));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(index), 1));
    (this.mesh as unknown as BatchInner)._geometryInitialized = true;
    // (its draws listed by the kernel each frame, not by three's loop over its instances; culled with each person)
    this.mesh.perObjectFrustumCulled = false;
    this.mesh.sortObjects = false;
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = true;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.visible = false;
    this.w = Math.max(1, L.texels);
    this.table = new THREE.DataTexture(new Float32Array(4 * this.w * rows), this.w, rows, THREE.RGBAFormat, THREE.FloatType);
    this.table.needsUpdate = true;
  }
  /** a geometry put in (its buffers copied, its indices moved) or taken again; null: no room */
  put(geo: THREE.BufferGeometry, crowd: FarCrowd): Placed | null {
    const had = this.placed.get(geo);
    if (had) { had.users++; return had; }
    const idx = geo.index, nv = geo.attributes.position.count;
    if (!idx) return null;
    const ni = idx.count;
    for (const a of this.attrs) {
      const s = geo.getAttribute(a.name) as THREE.BufferAttribute | THREE.InterleavedBufferAttribute | undefined;
      if (s && ((s as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute || s.itemSize !== a.size || s.normalized || s.count !== nv)) return null;
      if (!s && a.name !== 'color') return null;
    }
    const v = crowd.take_verts(this.k, nv);
    if (v < 0) return null;
    const i = crowd.take_index(this.k, ni);
    if (i < 0) { crowd.give_verts(this.k, v, nv); return null; }
    const g = this.mesh.geometry;
    for (const a of this.attrs) {
      const d = g.getAttribute(a.name) as THREE.BufferAttribute, s = geo.getAttribute(a.name) as THREE.BufferAttribute | undefined;
      if (s) (d.array as Float32Array).set(s.array as Float32Array, v * a.size);
      else (d.array as Float32Array).fill(1, v * a.size, (v + nv) * a.size);
    }
    const src = idx.array, n = src instanceof Uint16Array ? crowd.rebase16(src, v) : src instanceof Uint32Array ? crowd.rebase32(src, v) : -1;
    if (n !== ni) { this.drop(v, nv, i, ni, crowd); return null; }
    (g.index!.array as Uint32Array).set(new Uint32Array(crowdMemory!.buffer, crowd.scratch_ptr(), n), i);
    this.dirtyGeo = true;
    const p: Placed = { v, nv, i, ni, users: 1 };
    this.placed.set(geo, p);
    return p;
  }
  private drop(v: number, nv: number, i: number, ni: number, crowd: FarCrowd): void {
    crowd.give_verts(this.k, v, nv);
    crowd.give_index(this.k, i, ni);
  }
  give(geo: THREE.BufferGeometry, crowd: FarCrowd): void {
    const p = this.placed.get(geo);
    if (!p || --p.users > 0) return;
    this.placed.delete(geo);
    this.drop(p.v, p.nv, p.i, p.ni, crowd);
  }
  /** the frame's draws: three's buffers are views of the kernel's lists (made again only when its memory grew), so
   *  nothing is copied; the geometry's buffers sent whole if a geometry came in */
  frame(crowd: FarCrowd, mem: ArrayBuffer): void {
    const m = this.mesh as unknown as BatchInner, k = this.k;
    if (mem !== this.mem) {
      this.mem = mem;
      const ids = m._indirectTexture.image.data as Uint32Array, mats = m._matricesTexture.image.data as Float32Array;
      if (ids.length !== crowd.ids_len(k) || mats.length !== crowd.mats_len(k)) throw new Error('farBatch: three\'s batch textures are not the kernel\'s sizes');
      m._multiDrawStarts = new Int32Array(mem, crowd.starts_ptr(k), this.rows);
      m._multiDrawCounts = new Int32Array(mem, crowd.counts_ptr(k), this.rows);
      m._indirectTexture.image.data = new Uint32Array(mem, crowd.ids_ptr(k), ids.length);
      m._matricesTexture.image.data = new Float32Array(mem, crowd.mats_ptr(k), mats.length);
    }
    m._multiDrawCount = crowd.draws(k);
    m._indirectTexture.needsUpdate = true;
    m._matricesTexture.needsUpdate = true;
    if (this.dirtyGeo) {
      const g = this.mesh.geometry;
      for (const a of this.attrs) g.getAttribute(a.name).needsUpdate = true;
      g.index!.needsUpdate = true;
      this.dirtyGeo = false;
    }
    if (this.tableDirty) { this.table.needsUpdate = true; this.tableDirty = false; }
  }
  get bytes(): number {
    let s = 4 * this.index + 4 * 4 * this.w * this.rows + 16 * 4 * this.rows + 4 * this.rows;
    for (const a of this.attrs) s += this.verts * a.size * a.array.BYTES_PER_ELEMENT;
    return s;
  }
}

/** the draws' values (Field) each batch's program reads by row */
const GARMENT_FIELDS: Field[] = [
  ...SKIN_FIELDS,
  { name: 'diffuse', type: 'vec3' }, { name: 'roughness', type: 'float' }, { name: 'metalness', type: 'float' },
  { name: 'uLevelPush', type: 'float' }, { name: 'blkCount', type: 'float' }, { name: 'palCount', type: 'float' }, { name: 'palSigma', type: 'float' },
  { name: 'farMap', type: 'float', own: 'f' }, { name: 'farRough', type: 'float', own: 'f' }, { name: 'farVc', type: 'float', own: 'f' },
  { name: 'mapTransform', type: 'mat3' }, { name: 'roughnessMapTransform', type: 'mat3' },
  { name: 'blkRegion', type: 'float', n: 4 }, { name: 'blkAt', type: 'float', n: 4 }, { name: 'blkTilt', type: 'float', n: 4 }, { name: 'blkWidth', type: 'float', n: 4 },
  { name: 'blkFrom', type: 'float', n: 4 }, { name: 'blkTo', type: 'float', n: 4 }, { name: 'blkOn', type: 'float', n: 4 },
  { name: 'blkColour', type: 'vec3', n: 4 }, { name: 'palFrom', type: 'vec3', n: 4 }, { name: 'palTo', type: 'vec3', n: 4 },
];
const SHOE_FIELDS: Field[] = [
  ...SKIN_FIELDS,
  { name: 'diffuse', type: 'vec3' }, { name: 'roughness', type: 'float' }, { name: 'metalness', type: 'float' },
  { name: 'farMap', type: 'float', own: 'f' }, { name: 'farNormal', type: 'float', own: 'f' }, { name: 'farRough', type: 'float', own: 'f' }, { name: 'farMetal', type: 'float', own: 'f' },
  { name: 'normalScale', type: 'vec2' },
  { name: 'mapTransform', type: 'mat3' }, { name: 'normalMapTransform', type: 'mat3' }, { name: 'roughnessMapTransform', type: 'mat3' }, { name: 'metalnessMapTransform', type: 'mat3' },
];
const LAYER_FIELDS: Field[] = [...SKIN_FIELDS, { name: 'uLayerIso', type: 'float' }, { name: 'uLayerBand', type: 'vec3' }];

/** a 1 x 1 texture that is never read: a material given it has three's defines and varyings for that map */
function placeholder(): THREE.Texture { const t = new THREE.DataTexture(new Uint8Array(4), 1, 1); t.needsUpdate = true; return t; }

/** a far person as the batch takes it: its group, its stand-in's body and layer, the group its garments are in (their
 *  meshes its children: wardrobe/look/view.ts), its shoes (one mesh, wardrobe/shoes/placed.ts) */
export interface FarPerson {
  root: THREE.Object3D;
  body: THREE.Mesh;
  layer: THREE.Mesh | null;
  garments: THREE.Object3D;
  shoes: THREE.Mesh | null;
}
/** a person in the batch: its slot, what it took */
export interface FarEntry {
  slot: number;
  root: THREE.Object3D;
  rows: { k: number; row: number }[];
  geos: { k: number; geo: THREE.BufferGeometry }[];
  maps: { a: MapArray; s: Src }[];
  /** what it was taken with (farSig): another sends it out and in again */
  sig: number;
}

type Skinned = THREE.Mesh & { isSkinnedMesh?: boolean; bindMatrix?: THREE.Matrix4; bindMatrixInverse?: THREE.Matrix4 };
const _eye = new THREE.Matrix4();
const isEye = (m: THREE.Matrix4 | undefined) => !!m && m.equals(_eye);

// ---- what a person was taken with, as one number (no allocation: read at each of its poses)
function mixSig(h: number, x: number): number { return (Math.imul(h ^ (x | 0), 0x01000193) + 0x9e3779b9) | 0; }
const q6 = (x: number) => Math.round(x * 1e6);
function texSig(h: number, t: THREE.Texture | null | undefined): number {
  if (!t) return mixSig(h, -1);
  return mixSig(mixSig(mixSig(mixSig(h, t.id), t.source.version), q6(t.repeat.x)), q6(t.repeat.y));
}
function matSig(h: number, m: THREE.Material): number {
  const s = m as THREE.MeshStandardMaterial;
  h = mixSig(mixSig(mixSig(h, (m as unknown as { id: number }).id), m.version), m.visible ? 1 : 0);
  h = texSig(texSig(texSig(texSig(h, s.map), s.roughnessMap), s.normalMap), s.metalnessMap);
  if (s.color) h = mixSig(mixSig(mixSig(h, q6(s.color.r)), q6(s.color.g)), q6(s.color.b));
  return mixSig(mixSig(mixSig(h, q6(s.roughness ?? 0)), q6(s.metalness ?? 0)), s.vertexColors ? 1 : 0);
}
function meshSig(h: number, o: THREE.Mesh): number {
  h = mixSig(mixSig(mixSig(h, o.id), o.geometry.id), o.visible ? 1 : 0);
  const m = o.material;
  if (Array.isArray(m)) { for (let i = 0; i < m.length; i++) h = matSig(h, m[i]); } else h = matSig(h, m);
  return h;
}
/** a number that changes when anything the batch took of `p` does: its meshes, their geometries, their materials and
 *  maps (a map loaded since), their colours */
export function farSig(p: FarPerson): number {
  let h = meshSig(0x2545f491, p.body);
  if (p.layer) h = meshSig(h, p.layer);
  const c = p.garments.children;
  for (let i = 0; i < c.length; i++) if ((c[i] as THREE.Mesh).isMesh) h = meshSig(h, c[i] as THREE.Mesh);
  return p.shoes ? meshSig(h, p.shoes) : h;
}
/** whether anything is drawn of `o` (in its subtree, visible all the way) besides `took` */
function drawsBesides(o: THREE.Object3D, took: Set<THREE.Object3D>): boolean {
  if (!o.visible) return false;
  const x = o as THREE.Mesh & { isPoints?: boolean; isLine?: boolean; isSprite?: boolean };
  if ((x.isMesh || x.isPoints || x.isLine || x.isSprite) && !took.has(o) && x.geometry?.attributes.position?.count) return true;
  for (const c of o.children) if (drawsBesides(c, took)) return true;
  return false;
}
/** whether `o` sits on `root` as drawn (every group between them unmoved) */
function onRoot(o: THREE.Object3D, root: THREE.Object3D): boolean {
  for (let x: THREE.Object3D | null = o; x && x !== root; x = x.parent) {
    if (x.matrixAutoUpdate) x.updateMatrix();
    if (!x.matrix.equals(_eye)) return false;
    if (x.parent === null) return false;
  }
  return true;
}

export class FarBatch {
  readonly group = new THREE.Group();
  private readonly batches: Batch[];
  private readonly crowd: FarCrowd;
  private readonly bones: THREE.DataTexture;
  private readonly colours: MapArray;
  private readonly data: MapArray;
  private readonly shoeColours: MapArray;
  private readonly shoeData: MapArray;
  private readonly entries: FarEntry[] = [];
  private bonesDirty = false;
  private frameNo = -1;
  /** the programs made (no draw before them) */
  ready = false;
  /** why the last person was refused (the read-out's and the proof's), and how many were each way */
  refused = '';
  readonly refusals = new Map<string, number>();
  /** people with pictures new to the batch taken a frame (each picture read and its levels made: see the worklog) */
  private newMaps = 0;
  private mapsFrame = -1;
  /** the kernel's memory the people's places are written into, and the views of it */
  private mem: ArrayBuffer | null = null;
  private places = new Float32Array(0);
  private seen = new Uint8Array(0);

  private constructor(readonly renderer: THREE.WebGLRenderer, readonly people: number, layers: number) {
    this.crowd = new FarCrowd(people, 4);
    const rowsBones = Math.ceil((people * BONES_A_PERSON) / BONES_A_ROW);
    this.bones = new THREE.DataTexture(new Float32Array(4 * 4 * BONES_A_ROW * rowsBones), 4 * BONES_A_ROW, rowsBones, THREE.RGBAFormat, THREE.FloatType);
    this.bones.needsUpdate = true;
    const aniso = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    // (the fabrics' copies are drawn with an anisotropy of 4, view.ts fabricMap; the shoes' with three's 1)
    this.colours = new MapArray(renderer, layers, true, aniso);
    this.data = new MapArray(renderer, layers, false, aniso);
    this.shoeColours = new MapArray(renderer, Math.max(8, layers >> 1), true, 1);
    this.shoeData = new MapArray(renderer, layers, false, 1);
    const u = (extra: Record<string, THREE.IUniform> = {}) => ({ uFarTable: { value: null as THREE.Texture | null }, uFarBones: { value: this.bones }, ...extra });
    const mk = (k: number, fields: Field[], mat: THREE.Material, extra: Record<string, THREE.IUniform>, more?: (v: string, f: string) => [string, string], key = KIND_NAMES[k]) => {
      const L = layoutOf(fields), uni = u(extra), before = mat.onBeforeCompile;
      mat.onBeforeCompile = (sh, r) => { before.call(mat, sh, r); farProgram(sh, L, uni, more); };
      mat.customProgramCacheKey = () => `Adam-far-batch-${key}`;
      return { L, mat, uni };
    };
    // the stand-ins' bodies: the far material (figure.ts FAR_LOOK), colour a vertex
    const body = mk(BODY, SKIN_FIELDS, new THREE.MeshStandardMaterial({ ...FAR_LOOK }), {});
    // their base layers: the knit, the cut and band a draw's (farBody.ts layerMaterial)
    const layerU = { uLayerIso: { value: 0.5 }, uLayerBand: { value: new THREE.Vector3() } };
    const lm = baseLayerMaterial();
    lm.onBeforeCompile = (sh) => patchBaseLayer(sh, layerU, false);
    const layer = mk(LAYER, LAYER_FIELDS, lm, {});
    // the garments: view.ts's material at the far level, with Adam's colour patch and stand-off as they are
    const gm = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.85, metalness: 0, vertexColors: true });
    gm.map = placeholder();
    gm.roughnessMap = placeholder();
    patchColours(gm, colourUniforms());
    patchPush(gm, { value: 0 });
    const garment = mk(GARMENT, GARMENT_FIELDS, gm, { uFarColour: { value: this.colours.texture }, uFarData: { value: this.data.texture } }, (v, f) => [v, this.garmentMaps(f)]);
    // the shoes: placed.ts's materials, every map a draw may have
    const sm = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.7, metalness: 0 });
    sm.map = placeholder(); sm.normalMap = placeholder(); sm.roughnessMap = placeholder(); sm.metalnessMap = placeholder();
    const shoes = mk(SHOES, SHOE_FIELDS, sm, { uFarColour: { value: this.shoeColours.texture }, uFarData: { value: this.shoeData.texture } }, (v, f) => [v, this.shoeMaps(f)]);
    const n = people;
    this.batches = [
      new Batch(BODY, [POS, NRM, { name: 'skinIndex', size: 4, array: U8 }, SKW, { name: 'color', size: 3, array: F32 }], body.L, body.mat, 224 * n, 1200 * n, n, this.crowd),
      new Batch(LAYER, [POS, NRM, { name: 'aBase', size: 1, array: F32 }, { name: 'skinIndex', size: 4, array: U8 }, SKW], layer.L, layer.mat, 224 * n, 600 * n, n, this.crowd),
      new Batch(GARMENT, [POS, NRM, UV, { name: 'color', size: 3, array: F32 }, { name: 'blk', size: 4, array: F32 }, { name: 'skinIndex', size: 4, array: U16 }, SKW], garment.L, garment.mat, 192 * n, 900 * n, 6 * n, this.crowd),
      // (a shoe's geometry is one for all who wear it at a level, placed.ts sharedGeo: a few dozen models, and a boot's
      // own weights a wearer)
      new Batch(SHOES, [POS, NRM, UV, { name: 'skinIndex', size: 4, array: U16 }, SKW], shoes.L, shoes.mat, 64 * 4096 + 256 * n, 64 * 12288 + 512 * n, 4 * n, this.crowd),
    ];
    for (const [b, x] of this.batches.map((b, i) => [b, [body, layer, garment, shoes][i]] as const)) {
      x.uni.uFarTable.value = b.table;
      b.mesh.renderOrder = b.k === GARMENT ? 2 : 0;
      // (the frame's lists made at the first of the batches' draws: the people are placed and seen by then)
      b.mesh.onBeforeRender = () => this.frame();
      this.group.add(b.mesh);
    }
    this.group.name = 'far crowd';
  }

  /** made on `drawer`'s renderer, its programs made there before any draw (in parallel where the GPU can) */
  static async make(drawer: { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.Camera }, people: number, layers: number): Promise<FarBatch> {
    await loadCrowd();
    if (!crowdMemory) throw new Error('farBatch: the crowd kernel did not load');
    const b = new FarBatch(drawer.renderer, people, layers);
    const white = new Uint8Array(LAYER_BYTES).fill(255);
    b.colours.init(white); b.data.init(white); b.shoeColours.init(white); b.shoeData.init(white);
    warmSrgbWrites(drawer.renderer);
    drawer.scene.add(b.group);
    for (const x of b.batches) x.mesh.visible = true;
    await drawer.renderer.compileAsync(b.group, drawer.camera, drawer.scene);
    for (const x of b.batches) x.mesh.visible = false;
    b.ready = true;
    return b;
  }

  /** the garments' maps read from the arrays, the colour a vertex by the draw's (a material without it reads white) */
  private garmentMaps(f: string): string {
    f = swap(f, /texture2D\(\s*map\s*,\s*vMapUv\s*\)/, 'texture( uFarColour, vec3( vMapUv, farMap ) )', 'the garment\'s map');
    f = swap(f, /texture2D\(\s*roughnessMap\s*,\s*vRoughnessMapUv\s*\)/, 'texture( uFarData, vec3( vRoughnessMapUv, farRough ) )', 'the garment\'s roughness map');
    f = swap(f, /diffuseColor \*= vColor;/, 'diffuseColor *= mix( vec4( 1.0 ), vColor, farVc );', 'the colour a vertex');
    return 'uniform highp sampler2DArray uFarColour;\nuniform highp sampler2DArray uFarData;\n' + f;
  }
  /** the shoes' maps read from the arrays; the normal map's only where the draw has one */
  private shoeMaps(f: string): string {
    f = swap(f, /texture2D\(\s*map\s*,\s*vMapUv\s*\)/, 'texture( uFarColour, vec3( vMapUv, farMap ) )', 'the shoe\'s map');
    f = swap(f, /texture2D\(\s*roughnessMap\s*,\s*vRoughnessMapUv\s*\)/, 'texture( uFarData, vec3( vRoughnessMapUv, farRough ) )', 'the shoe\'s roughness map');
    f = swap(f, /texture2D\(\s*metalnessMap\s*,\s*vMetalnessMapUv\s*\)/, 'texture( uFarData, vec3( vMetalnessMapUv, farMetal ) )', 'the shoe\'s metalness map');
    f = swap(f, /vec3 mapN = texture2D\(\s*normalMap\s*,\s*vNormalMapUv\s*\)\.xyz \* 2\.0 - 1\.0;([\s\S]*?)normal = normalize\( tbn \* mapN \);/,
      'if ( farNormal >= 0.0 ) {\n\tvec3 mapN = texture( uFarData, vec3( vNormalMapUv, farNormal ) ).xyz * 2.0 - 1.0;$1normal = normalize( tbn * mapN );\n\t}', 'the shoe\'s normal map');
    return 'uniform highp sampler2DArray uFarColour;\nuniform highp sampler2DArray uFarData;\n' + f;
  }

  /** how many people are in it */
  get count(): number { return this.entries.length; }
  /** the GPU's bytes it holds: the batches' buffers and tables, the palette, the maps' arrays */
  get bytes(): number {
    return this.batches.reduce((s, b) => s + b.bytes, 0) + this.bones.image.data!.byteLength
      + this.colours.bytes + this.data.bytes + this.shoeColours.bytes + this.shoeData.bytes;
  }
  /** what it holds now: people, each batch's vertices, indices and draws used of its room, the maps' layers */
  stats(): Record<string, unknown> {
    const c = this.crowd;
    return {
      people: this.entries.length, of: this.people,
      batches: this.batches.map((b) => ({ kind: KIND_NAMES[b.k], verts: `${c.used_verts(b.k)}/${b.verts}`, index: `${c.used_index(b.k)}/${b.index}`, rows: `${c.used_rows(b.k)}/${b.rows}`, draws: c.draws(b.k) })),
      layers: { colours: this.colours.used, data: this.data.used, shoeColours: this.shoeColours.used, shoeData: this.shoeData.used, cap: this.colours.cap },
      mb: +(this.bytes / 1048576).toFixed(1),
    };
  }

  /** whether a picture `p` draws with is not in the batch yet */
  private newPictures(p: FarPerson): boolean {
    const g = p.garments.children;
    for (let i = 0; i < g.length; i++) {
      const m = g[i] as THREE.Mesh;
      if (!m.isMesh || !m.visible) continue;
      for (const x of [m.material].flat() as THREE.MeshStandardMaterial[]) {
        if ((x.map && !this.colours.has(x.map)) || (x.roughnessMap && !this.data.has(x.roughnessMap))) return true;
      }
    }
    if (p.shoes?.visible) for (const x of [p.shoes.material].flat() as THREE.MeshStandardMaterial[]) {
      if ((x.map && !this.shoeColours.has(x.map)) || (x.normalMap && !this.shoeData.has(x.normalMap))
        || (x.roughnessMap && !this.shoeData.has(x.roughnessMap)) || (x.metalnessMap && !this.shoeData.has(x.metalnessMap))) return true;
    }
    return false;
  }

  /** `p` into the batch, its palette's matrices (`bones`; its shoes' with them) put in; null: not (why: `refused`) */
  take(p: FarPerson, bones: Float32Array, shoeBones: Float32Array | null): FarEntry | null {
    if (!this.ready) return this.no('the batch is not ready');
    // (a person a frame or two with pictures new to the batch: the rest wait for the next frames)
    const f = this.renderer.info.render.frame;
    if (f !== this.mapsFrame) { this.mapsFrame = f; this.newMaps = 0; }
    if (this.newPictures(p)) { if (this.newMaps >= 2) return this.no('pictures new to the batch: next frame'); this.newMaps++; }
    const took = new Set<THREE.Object3D>([p.body]);
    if (p.layer) took.add(p.layer);
    if (p.shoes) took.add(p.shoes);
    for (const c of p.garments.children) if ((c as THREE.Mesh).isMesh) took.add(c);
    if (drawsBesides(p.root, took)) return this.no('something else of it is drawn');
    for (const o of took) if (o.visible && !onRoot(o, p.root)) return this.no('a part moved off its person');
    const c = this.crowd, slot = c.add_person();
    if (slot < 0) return this.no('the batch is full');
    const e: FarEntry = { slot, root: p.root, rows: [], geos: [], maps: [], sig: farSig(p) };
    const why = this.fill(e, p);
    if (why) { this.drop(e); return this.no(why); }
    this.entries.push(e);
    this.pose(e, bones, shoeBones);
    for (const b of this.batches) b.mesh.visible = true;
    this.refused = '';
    return e;
  }
  private no(why: string): null {
    this.refused = why;
    this.refusals.set(why, (this.refusals.get(why) ?? 0) + 1);
    return null;
  }

  /** a person's draws: each mesh's geometry put in, a row a material group with its values; the reason when it cannot */
  private fill(e: FarEntry, p: FarPerson): string {
    const bonesAt = e.slot * BONES_A_PERSON;
    const mesh = (k: number, m: THREE.Mesh, rowOf: (mat: THREE.Material, row: number, b: Batch) => string, bones = bonesAt): string => {
      const s = m as Skinned, b = this.batches[k];
      if (!s.isSkinnedMesh || !s.bindMatrix || !isEye(s.bindMatrixInverse)) return `${KIND_NAMES[k]}: not skinned as the batch skins`;
      const pl = b.put(m.geometry, this.crowd);
      if (!pl) return `${KIND_NAMES[k]}: no room or not its buffers`;
      e.geos.push({ k, geo: m.geometry });
      const mats = [m.material].flat(), groups = m.geometry.groups.length ? m.geometry.groups : [{ start: 0, count: pl.ni, materialIndex: 0 }];
      for (const gr of groups) {
        const mat = mats[gr.materialIndex ?? 0];
        if (!mat || !mat.visible) continue;
        const count = Math.min(gr.count, pl.ni - gr.start);
        if (count <= 0) continue;
        const row = this.crowd.add_row(k, e.slot, pl.i + gr.start, count);
        if (row < 0) return `${KIND_NAMES[k]}: no rows`;
        e.rows.push({ k, row });
        const L = b.L, t = b.table.image.data as Float32Array;
        packField(L, SKIN_FIELDS[0], bones, t, b.w, row);
        packField(L, SKIN_FIELDS[1], s.bindMatrix, t, b.w, row);
        const why = rowOf(mat, row, b);
        if (why) return why;
        b.tableDirty = true;
      }
      return '';
    };
    const plain = (mat: THREE.Material): string => {
      const m = mat as THREE.MeshStandardMaterial;
      if (m.transparent || m.opacity !== 1 || m.alphaTest > 0 || (m.emissive && m.emissive.getHex() !== 0) || (m.envMapIntensity ?? 1) !== 1 || m.envMap) return 'a material the batch does not draw';
      return '';
    };
    let why = mesh(BODY, p.body, (mat) => (mat as THREE.MeshStandardMaterial).vertexColors ? plain(mat) : 'the body without its paint');
    if (why) return why;
    if (p.layer) {
      why = mesh(LAYER, p.layer, (mat, row, b) => {
        const u = this.uniformsOf(mat);
        if (!u?.uLayerIso || !u.uLayerBand) return 'the layer not drawn yet';
        const t = b.table.image.data as Float32Array;
        packField(b.L, LAYER_FIELDS[2], u.uLayerIso.value as number, t, b.w, row);
        packField(b.L, LAYER_FIELDS[3], u.uLayerBand.value as THREE.Vector3, t, b.w, row);
        return '';
      });
      if (why) return why;
    }
    for (const c of p.garments.children) {
      const g = c as THREE.Mesh;
      if (!g.isMesh || !g.visible) continue;
      why = mesh(GARMENT, g, (mat, row, b) => this.garmentRow(e, mat as THREE.MeshStandardMaterial, row, b));
      if (why) return why;
    }
    if (p.shoes && p.shoes.visible) {
      why = mesh(SHOES, p.shoes, (mat, row, b) => this.shoeRow(e, mat as THREE.MeshStandardMaterial, row, b), bonesAt + SHOE_BONES_AT);
      if (why) return why;
    }
    return '';
  }
  /** a program's uniforms as three keeps them (the patches' own: the layer's cut, the garments' colours) */
  private uniformsOf(mat: THREE.Material): Record<string, THREE.IUniform> | null {
    return (this.renderer.properties.get(mat) as { uniforms?: Record<string, THREE.IUniform> }).uniforms ?? null;
  }
  /** a texture's map transform as three sends it (WebGLMaterials refreshTransformUniform) */
  private static transform(t: THREE.Texture | null): THREE.Matrix3 {
    if (!t) return _id3;
    if (t.matrixAutoUpdate) t.updateMatrix();
    return t.matrix;
  }
  /** a map's layer in `a` (0: none, white), noted on the entry; null: it cannot be */
  private layerOf(e: FarEntry, a: MapArray, t: THREE.Texture | null): number | null {
    if (!t) return 0;
    // (the arrays' sampling: repeated, filtered as three's own maps are)
    if (t.wrapS !== THREE.RepeatWrapping || t.wrapT !== THREE.RepeatWrapping || t.minFilter !== THREE.LinearMipmapLinearFilter
      || t.magFilter !== THREE.LinearFilter || t.anisotropy !== a.texture.anisotropy || t.premultiplyAlpha
      || t.colorSpace !== a.texture.colorSpace) return null;
    const l = a.take(t, this.crowd);
    if (l !== null && l >= 0) e.maps.push({ a, s: t.source });
    return l === -1 ? null : l;
  }
  private garmentRow(e: FarEntry, m: THREE.MeshStandardMaterial, row: number, b: Batch): string {
    const why = this.plainOf(m);
    if (why) return why;
    const d = m.defines ?? {};
    if ('DETAIL' in d || 'WRINKLES' in d || 'ADAM_SKIN8' in d || m.normalMap || m.side !== THREE.DoubleSide) return 'a garment drawn with more than the far level draws';
    const u = this.uniformsOf(m);
    if (!u?.blkCount || !u.palCount || !u.uLevelPush) return 'a garment not drawn yet';
    // (a print on it: its own maps, not in the batch)
    const on = u.artOn?.value as ArrayLike<number> | undefined;
    if (on && Array.from(on).some((x) => x > 0)) return 'a garment with a print';
    const map = this.layerOf(e, this.colours, m.map), rough = this.layerOf(e, this.data, m.roughnessMap);
    if (map === null || rough === null) return 'a map the batch cannot take (yet)';
    const L = b.L, t = b.table.image.data as Float32Array, at = (name: string) => L.fields.find((f) => f.name === name)!;
    packField(L, at('diffuse'), m.color, t, b.w, row);
    packField(L, at('roughness'), m.roughness, t, b.w, row);
    packField(L, at('metalness'), m.metalness, t, b.w, row);
    packField(L, at('farMap'), map, t, b.w, row);
    packField(L, at('farRough'), rough, t, b.w, row);
    packField(L, at('farVc'), m.vertexColors ? 1 : 0, t, b.w, row);
    packField(L, at('mapTransform'), FarBatch.transform(m.map), t, b.w, row);
    packField(L, at('roughnessMapTransform'), FarBatch.transform(m.roughnessMap), t, b.w, row);
    for (const name of ['uLevelPush', 'blkCount', 'palCount', 'palSigma', 'blkRegion', 'blkAt', 'blkTilt', 'blkWidth', 'blkFrom', 'blkTo', 'blkOn', 'blkColour', 'palFrom', 'palTo']) {
      const x = u[name];
      if (!x) return `a garment without ${name}`;
      packField(L, at(name), x.value as Value, t, b.w, row);
    }
    // (its palette is read off its map, which its own program has only with a map: none, none read)
    if (!m.map) packField(L, at('palCount'), 0, t, b.w, row);
    return '';
  }
  private shoeRow(e: FarEntry, m: THREE.MeshStandardMaterial, row: number, b: Batch): string {
    const why = this.plainOf(m);
    if (why) return why;
    if (m.side !== THREE.DoubleSide || m.vertexColors || m.normalMapType !== THREE.TangentSpaceNormalMap) return 'a shoe drawn as the batch does not';
    const map = this.layerOf(e, this.shoeColours, m.map), nrm = m.normalMap ? this.layerOf(e, this.shoeData, m.normalMap) : -1;
    const rough = this.layerOf(e, this.shoeData, m.roughnessMap), metal = this.layerOf(e, this.shoeData, m.metalnessMap);
    if (map === null || nrm === null || rough === null || metal === null) return 'a shoe map the batch cannot take (yet)';
    const L = b.L, t = b.table.image.data as Float32Array, at = (name: string) => L.fields.find((f) => f.name === name)!;
    packField(L, at('diffuse'), m.color, t, b.w, row);
    packField(L, at('roughness'), m.roughness, t, b.w, row);
    packField(L, at('metalness'), m.metalness, t, b.w, row);
    packField(L, at('normalScale'), m.normalScale, t, b.w, row);
    packField(L, at('farMap'), map, t, b.w, row);
    packField(L, at('farNormal'), nrm, t, b.w, row);
    packField(L, at('farRough'), rough, t, b.w, row);
    packField(L, at('farMetal'), metal, t, b.w, row);
    packField(L, at('mapTransform'), FarBatch.transform(m.map), t, b.w, row);
    packField(L, at('normalMapTransform'), FarBatch.transform(m.normalMap), t, b.w, row);
    packField(L, at('roughnessMapTransform'), FarBatch.transform(m.roughnessMap), t, b.w, row);
    packField(L, at('metalnessMapTransform'), FarBatch.transform(m.metalnessMap), t, b.w, row);
    return '';
  }
  /** a material whose program differs from the batch's only by what the batch reads a draw (else why not) */
  private plainOf(m: THREE.MeshStandardMaterial): string {
    if (!(m instanceof THREE.MeshStandardMaterial) || m instanceof THREE.MeshPhysicalMaterial) return 'not a standard material';
    if (m.transparent || m.opacity !== 1 || m.alphaTest > 0 || m.alphaToCoverage || m.emissive.getHex() !== 0 || m.emissiveMap || m.envMapIntensity !== 1 || m.envMap
      || m.aoMap || m.lightMap || m.bumpMap || m.displacementMap || m.alphaMap || m.flatShading || m.wireframe || m.dithering || !m.toneMapped || !m.fog
      || !m.depthTest || !m.depthWrite || !m.colorWrite || m.polygonOffset || m.stencilWrite || m.clippingPlanes || m.depthFunc !== THREE.LessEqualDepth) return 'a material the batch does not draw';
    return '';
  }

  /** a pose's matrices into the person's rows of the palette (sent with the frame) */
  pose(e: FarEntry, bones: Float32Array, shoeBones: Float32Array | null): void {
    const d = this.bones.image.data as Float32Array, at = 16 * e.slot * BONES_A_PERSON;
    d.set(bones.subarray(0, 16 * SHOE_BONES_AT), at);
    if (shoeBones) d.set(shoeBones.subarray(0, 64), at + 16 * SHOE_BONES_AT);
    this.bonesDirty = true;
  }

  /** `e` out of the batch: its rows, geometries and maps given back */
  drop(e: FarEntry): void {
    const c = this.crowd;
    for (const r of e.rows) c.drop_row(r.k, r.row);
    for (const g of e.geos) this.batches[g.k].give(g.geo, c);
    for (const m of e.maps) m.a.give(m.s);
    e.rows.length = e.geos.length = e.maps.length = 0;
    c.drop_person(e.slot);
    const i = this.entries.indexOf(e);
    if (i >= 0) { this.entries[i] = this.entries[this.entries.length - 1]; this.entries.pop(); }
    if (!this.entries.length) for (const b of this.batches) b.mesh.visible = false;
  }

  /** the frame's lists (once a frame, at the first batch drawn): the people's places and whether each is seen read in,
   *  the kernel's lists and matrices copied into three's buffers, the palette sent if a pose came */
  private frame(): void {
    const f = this.renderer.info.render.frame;
    if (f === this.frameNo) return;
    this.frameNo = f;
    const c = this.crowd, mem = crowdMemory!.buffer;
    if (mem !== this.mem) {
      this.mem = mem;
      this.places = new Float32Array(mem, c.places_ptr(), 16 * this.people);
      this.seen = new Uint8Array(mem, c.seen_ptr(), this.people);
    }
    const places = this.places, seen = this.seen, list = this.entries;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      places.set(e.root.matrixWorld.elements, 16 * e.slot);
      seen[e.slot] = e.root.visible ? 1 : 0;
    }
    c.frame();
    for (const b of this.batches) b.frame(c, mem);
    if (this.bonesDirty) { this.bones.needsUpdate = true; this.bonesDirty = false; }
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const b of this.batches) { b.mesh.geometry.dispose(); (b.mesh.material as THREE.Material).dispose(); b.table.dispose(); }
    this.bones.dispose();
    this.colours.dispose(); this.data.dispose(); this.shoeColours.dispose(); this.shoeData.dispose();
    this.crowd.free();
  }
}
const _id3 = new THREE.Matrix3();
