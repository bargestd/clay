// Adam's people skinned on the GPU at the street's skinning (13 Dec 2026; Kobina: "Remaining Ts then gpu skinning").
// At a level whose skin is the street's (ladder.ts: the far level, both its parts), the body's worker and the clothes'
// worker pose nothing: the body, its base layer and its clothes keep their street rest in their buffers, with the
// street skin's four bones and weights a vertex, and the vertex stage moves them by the person's 18 street matrices
// (the rig's, made on the page each step: three.js's own skinning chunks, read from a bone texture). The maths is the
// workers' at that skinning (pose.rs street_lbs, the clothes' street skin): each rest vertex moved by its bones'
// matrices and the moves weighed and summed, a finger's bone folded into its hand. Measured against the workers' answers
// (tools/human/scale/gpuskincheck.mjs): the positions the same to 0.3 µm (the float sums' order). The normals are the
// rest's turned by the same blend, as every GPU-skinned mesh's are, not made again from the posed triangles as the
// workers make them: 0.17° apart at the far level's median vertex, 9° at its 99th.
//
// What a pose sends then: 18 matrices into one 12 × 12 float texture (2.3 KB), shared by the body, the layer and every
// garment of the person; before, the body's 21,049 positions and normals (505 KB) and each garment's, after a round
// trip to two workers.
import * as THREE from 'three';
import { lookRs, lookSkin8 } from './wardrobe/look/lookWasm';
import { Palette } from '../wasm/rig/accra_rig.js';
import { rigWasm } from './rig/wasm';

/** the street skeleton's bones (Clay's 18; the fingers fold into the hands) */
export const STREET_BONES = 18;

/** three's skinning by a uniform array, for a material that has no texture unit left for the bone texture (the
 *  body's skin: sixteen samplers, the most a GPU binds; Kobina's look keeps every one of them). The pose's street
 *  matrices as they come (3 x 4 by rows, the first 18), three vec4 a bone; put in place of three's
 *  `skinning_pars_vertex`, under the same `USE_SKINNING`, so the rest of three's skinning reads it unchanged */
export const STREET_BONES_GLSL = `#ifdef USE_SKINNING
	uniform mat4 bindMatrix;
	uniform mat4 bindMatrixInverse;
	uniform vec4 uStreetBones[${STREET_BONES * 3}];
	mat4 getBoneMatrix( const in float i ) {
		int k = int( i ) * 3;
		vec4 a = uStreetBones[ k ], b = uStreetBones[ k + 1 ], c = uStreetBones[ k + 2 ];
		return mat4( a.x, b.x, c.x, 0.0, a.y, b.y, c.y, 0.0, a.z, b.z, c.z, 0.0, a.w, b.w, c.w, 1.0 );
	}
#endif`;

// ---- the palettes' layouts in Rust (wasm/accra-rig pal.rs; Kobina, 13 Dec 2026: "if anthing can be come rust/wasm it
// must become rust/wasm"): a pose's matrices copied into the rig kernel's memory, laid out there as the bone texture
// reads them (and the full palette's rows), copied out into three's arrays: the same floats as the loops below, which
// stay for a page without the rig's kernel (?rig=ts) and for the A/B (?palette=ts, palettesInTs)
let palTs = false;
/** the palettes laid out in TypeScript (the loops below), not in the rig's kernel: for the A/B */
export function palettesInTs(on: boolean): void { palTs = on; }
/** a layout kernel (one for the street's, one per full slots), its views on the kernel's memory; `need` the floats a
 *  pose must have (the last slot's bone's) */
class PalKernel {
  readonly k: Palette;
  private buf: ArrayBuffer | null = null;
  inp = new Float32Array(0);
  rows = new Float32Array(0);
  mats = new Float32Array(0);
  constructor(bone: ArrayLike<number>, readonly inputs: number, readonly need: number) { this.k = new Palette(Uint16Array.from(bone), inputs); }
  /** the views, made again when the kernel's memory grew */
  views(mem: ArrayBuffer): this {
    if (mem !== this.buf) {
      const k = this.k, n = k.slots();
      this.buf = mem;
      this.inp = new Float32Array(mem, k.inp_ptr(), k.inp_len());
      this.rows = new Float32Array(mem, k.rows_ptr(), 12 * n);
      this.mats = new Float32Array(mem, k.mats_ptr(), 16 * n);
    }
    return this;
  }
}
let streetK: PalKernel | null = null;
/** the street's kernel for a pose of `len` floats (null: the TypeScript's loop) */
function streetKernel(len: number): PalKernel | null {
  const w = palTs || len < 12 * STREET_BONES ? null : rigWasm();
  if (!w) return null;
  if (!streetK || streetK.inputs < len) {
    streetK?.k.free();
    streetK = new PalKernel(Array.from({ length: STREET_BONES }, (_, i) => i), Math.max(len, 48 * 12), 12 * STREET_BONES);
  }
  return streetK.views(w.memory.buffer);
}
const fullK = new WeakMap<FullSlots, PalKernel>();
/** a full palette's kernel for bones of `len` floats (null: the TypeScript's loop) */
function fullKernel(slots: FullSlots, len: number): PalKernel | null {
  const w = palTs ? null : rigWasm();
  if (!w) return null;
  let k = fullK.get(slots);
  if (!k || k.inputs < len) {
    k?.k.free();
    fullK.set(slots, (k = new PalKernel(slots.bone, len, 12 * (Math.max(0, ...slots.bone) + 1))));
  }
  return len < k.need ? null : k.views(w.memory.buffer);
}

/** A person's street matrices as a three.js skeleton: its bone texture written from the rig's matrices (3 × 4 by
 *  rows, street rest to pose) when they change, never from bones of its own (update does nothing) */
export class StreetPalette extends THREE.Skeleton {
  /** the matrices last written (0: none yet) */
  version = 0;
  constructor() {
    super(Array.from({ length: STREET_BONES }, () => new THREE.Bone()));
    this.computeBoneTexture();
  }
  override update(): void {}
  /** a pose's texture rows as a rig worker laid them out (rigPool.ts: pal.rs `street` there, the same floats as `set`
   *  makes here of `m`, its street matrices), copied in as they are; with ?palette=ts laid out here from `m` */
  setLaid(rows: Float32Array, m: Float32Array): void {
    if (palTs) { this.set(m); return; }
    this.boneMatrices!.set(rows);
    this.boneTexture!.needsUpdate = true;
    this.version++;
  }
  /** the street matrices of a pose (12 a bone, the first 18 read) into the texture */
  set(m: Float32Array): void {
    const b = this.boneMatrices!, k = streetKernel(m.length);
    if (k) {
      k.inp.set(m);
      k.k.street();
      b.set(k.mats);
      this.boneTexture!.needsUpdate = true;
      this.version++;
      return;
    }
    for (let i = 0; i < STREET_BONES; i++) {
      const o = 12 * i, t = 16 * i;
      b[t] = m[o]; b[t + 1] = m[o + 4]; b[t + 2] = m[o + 8]; b[t + 3] = 0;
      b[t + 4] = m[o + 1]; b[t + 5] = m[o + 5]; b[t + 6] = m[o + 9]; b[t + 7] = 0;
      b[t + 8] = m[o + 2]; b[t + 9] = m[o + 6]; b[t + 10] = m[o + 10]; b[t + 11] = 0;
      b[t + 12] = m[o + 3]; b[t + 13] = m[o + 7]; b[t + 14] = m[o + 11]; b[t + 15] = 1;
    }
    this.boneTexture!.needsUpdate = true;
    this.version++;
  }
}

// ---- the full rig on the GPU (13 Dec 2026; Kobina, "fix the warm-up next and work on the rest of the plan": the plan's
// next item, GPU skinning at the near level and the middle level's upper part). There a pose is the full rig's: its
// 163 bones, each vertex moved by its heaviest 8 (pose.rs Influences::cut, Human.full_skin_*). The body's worker makes
// the bones' matrices alone (Human.pose_bones: no skinning, no normals), the clothes' worker nothing; the body, its
// layer and its clothes keep their street rest in their buffers and the vertex stage moves them by the person's
// matrices: three's skinning chunks with four more bones and weights a vertex (`skinIndex1`, `skinWeight1`, under
// ADAM_SKIN8), the bones read from the palette's bone texture, or for the skin's material, whose sixteen samplers are
// all a GPU binds, from a uniform array. Only the bones that carry weight (124 of the 163 for the pack of 13 Dec, its
// face's parts' with them) have a place in the palette (its slots), so the array is 3 vec4 a slot. Checked against the
// workers (tools/human/scale/gpuskincheck.mjs --skin=full): positions the same to 0.4 µm; the normals the rest's
// turned by the blend, not made again from the posed triangles: body p99 3.9°, clothes p99 19° (at the folds).
//
// A pose then sends 12 floats a slot to the GPU (6 KB) for the body, its layer and every garment of the person, where
// the workers' poses sent the body's positions and normals (505 KB) and each garment's.

/** a full rig's bones that carry weight, in order, each a place in the palette (its slot); a bone's slot (255: none).
 *  Made once from the body's skin (the face's parts' included), with the root and the head: a garment's weights come
 *  from the same rig, a skirt's partly from its root (the body's from none of it: 13 Dec 2026, every skirt of the
 *  library's), placed glasses from its head */
export interface FullSlots { bone: Uint8Array; slot: Uint8Array; n: number }
const slotsMade = new WeakMap<Uint8Array, FullSlots>();
export function fullSlots(full: { index: Uint8Array; weight: Float32Array; bones: number; head?: number }): FullSlots {
  let s = slotsMade.get(full.index);
  if (!s) {
    const used = new Uint8Array(full.bones);
    for (let i = 0; i < full.index.length; i++) if (full.weight[i] > 0) used[full.index[i]] = 1;
    used[0] = 1;
    if (full.head !== undefined && full.head >= 0) used[full.head] = 1;
    const bone: number[] = [], slot = new Uint8Array(full.bones).fill(255);
    for (let b = 0; b < full.bones; b++) if (used[b]) { slot[b] = bone.length; bone.push(b); }
    s = { bone: Uint8Array.from(bone), slot, n: bone.length };
    slotsMade.set(full.index, s);
  }
  return s;
}

/** A person's full rig's matrices as a three.js skeleton (a bone a slot): its bone texture, and the same as rows for the
 *  skin's material (`rows`: 3 × 4 by rows a slot, FULL_BONES_GLSL), written from the body worker's bones when a pose
 *  comes; never from bones of its own (update does nothing) */
export class FullPalette extends THREE.Skeleton {
  version = 0;
  readonly rows: Float32Array;
  constructor(readonly slots: FullSlots) {
    super(Array.from({ length: slots.n }, () => new THREE.Bone()));
    this.computeBoneTexture();
    this.rows = new Float32Array(12 * slots.n);
  }
  override update(): void {}
  /** the full rig's matrices of a pose (12 a bone, 3 × 4 by rows, rig.json's order) into the slots */
  set(bones: Float32Array): void {
    const b = this.boneMatrices!, r = this.rows, of = this.slots.bone, k = fullKernel(this.slots, bones.length);
    if (k) {
      k.inp.set(bones);
      k.k.full();
      r.set(k.rows);
      b.set(k.mats);
      this.boneTexture!.needsUpdate = true;
      this.version++;
      return;
    }
    for (let s = 0; s < of.length; s++) {
      const o = 12 * of[s], t = 16 * s;
      r.set(bones.subarray(o, o + 12), 12 * s);
      b[t] = bones[o]; b[t + 1] = bones[o + 4]; b[t + 2] = bones[o + 8]; b[t + 3] = 0;
      b[t + 4] = bones[o + 1]; b[t + 5] = bones[o + 5]; b[t + 6] = bones[o + 9]; b[t + 7] = 0;
      b[t + 8] = bones[o + 2]; b[t + 9] = bones[o + 6]; b[t + 10] = bones[o + 10]; b[t + 11] = 0;
      b[t + 12] = bones[o + 3]; b[t + 13] = bones[o + 7]; b[t + 14] = bones[o + 11]; b[t + 15] = 1;
    }
    this.boneTexture!.needsUpdate = true;
    this.version++;
  }
}
/** what skins a person on the GPU: the street's 18 bones, or the full rig's slots */
export type GpuPalette = StreetPalette | FullPalette;

/** the skin's material's bones as a uniform array (its samplers all taken): the street's 18, or under ADAM_SKIN8 the
 *  full palette's slots (ADAM_SKIN8's value), three vec4 a bone by rows; in place of three's skinning_pars_vertex */
export const BONES_GLSL = `#ifdef ADAM_SKIN8
#ifdef USE_SKINNING
	uniform mat4 bindMatrix;
	uniform mat4 bindMatrixInverse;
	uniform vec4 uFullBones[ADAM_SKIN8 * 3];
	mat4 getBoneMatrix( const in float i ) {
		int k = int( i ) * 3;
		vec4 a = uFullBones[ k ], b = uFullBones[ k + 1 ], c = uFullBones[ k + 2 ];
		return mat4( a.x, b.x, c.x, 0.0, a.y, b.y, c.y, 0.0, a.z, b.z, c.z, 0.0, a.w, b.w, c.w, 1.0 );
	}
#endif
#else
${STREET_BONES_GLSL}
#endif`;

/** three's skinning with four more bones and weights a vertex (`skinIndex1`, `skinWeight1`) under ADAM_SKIN8 (its
 *  value the palette's slots), into a material's vertex stage; without it, three's own. Every material a person's
 *  full-skinned meshes draw with is patched so (figure.ts withLive, the view's garments, their depth materials) */
export function patchSkin8(sh: { vertexShader: string }): void {
  const on = '#if defined( USE_SKINNING ) && defined( ADAM_SKIN8 )';
  sh.vertexShader = `${on}\nattribute vec4 skinIndex1;\nattribute vec4 skinWeight1;\n#endif\n` + sh.vertexShader
    .replace('#include <skinbase_vertex>', `#include <skinbase_vertex>
${on}
	mat4 boneMat4 = getBoneMatrix( skinIndex1.x );
	mat4 boneMat5 = getBoneMatrix( skinIndex1.y );
	mat4 boneMat6 = getBoneMatrix( skinIndex1.z );
	mat4 boneMat7 = getBoneMatrix( skinIndex1.w );
#endif`)
    .replace('#include <skinnormal_vertex>', `${on}
	mat4 skinMatrix = mat4( 0.0 );
	skinMatrix += skinWeight.x * boneMatX;
	skinMatrix += skinWeight.y * boneMatY;
	skinMatrix += skinWeight.z * boneMatZ;
	skinMatrix += skinWeight.w * boneMatW;
	skinMatrix += skinWeight1.x * boneMat4;
	skinMatrix += skinWeight1.y * boneMat5;
	skinMatrix += skinWeight1.z * boneMat6;
	skinMatrix += skinWeight1.w * boneMat7;
	skinMatrix = bindMatrixInverse * skinMatrix * bindMatrix;
	objectNormal = vec4( skinMatrix * vec4( objectNormal, 0.0 ) ).xyz;
	#ifdef USE_TANGENT
		objectTangent = vec4( skinMatrix * vec4( objectTangent, 0.0 ) ).xyz;
	#endif
#else
#include <skinnormal_vertex>
#endif`)
    .replace('#include <skinning_vertex>', `${on}
	vec4 skinVertex = bindMatrix * vec4( transformed, 1.0 );
	vec4 skinned = vec4( 0.0 );
	skinned += boneMatX * skinVertex * skinWeight.x;
	skinned += boneMatY * skinVertex * skinWeight.y;
	skinned += boneMatZ * skinVertex * skinWeight.z;
	skinned += boneMatW * skinVertex * skinWeight.w;
	skinned += boneMat4 * skinVertex * skinWeight1.x;
	skinned += boneMat5 * skinVertex * skinWeight1.y;
	skinned += boneMat6 * skinVertex * skinWeight1.z;
	skinned += boneMat7 * skinVertex * skinWeight1.w;
	transformed = ( bindMatrixInverse * skinned ).xyz;
#else
#include <skinning_vertex>
#endif`);
}
/** a material drawn on the full skin (`slots` the palette's; 0: not): its ADAM_SKIN8, a program of its own. No change,
 *  nothing done; a change asks three for the material's program again (each made once a session, the warm-up's) */
export function setSkin8(m: THREE.Material, slots: number): void {
  const d = ((m as THREE.Material & { defines?: Record<string, unknown> }).defines ??= {});
  if (slots ? d.ADAM_SKIN8 === String(slots) : d.ADAM_SKIN8 === undefined) return;
  if (slots) d.ADAM_SKIN8 = String(slots); else delete d.ADAM_SKIN8;
  m.needsUpdate = true;
}
/** a full-skinned garment's shadow (three's own depth material skins four bones: at eight it would pull the shadow in),
 *  one a palette size, shared by every garment; set as the shadow pass sets its own (WebGLShadowMap getDepthMaterial) */
const skin8Depths = new Map<number, THREE.MeshDepthMaterial>();
export function skin8Depth(slots: number): THREE.MeshDepthMaterial {
  let m = skin8Depths.get(slots);
  if (!m) {
    m = new THREE.MeshDepthMaterial();
    m.onBeforeCompile = (sh) => patchSkin8(sh);
    m.customProgramCacheKey = () => 'Adam-skin8-depth';
    setSkin8(m, slots);
    skin8Depths.set(slots, m);
  }
  return m;
}

/** four of three's skin attributes and four more, for a mesh skinned on the full rig */
export interface Skin8 { index: THREE.BufferAttribute; weight: THREE.BufferAttribute; index1: THREE.BufferAttribute; weight1: THREE.BufferAttribute }
/** `k` (≤ 8) bones a vertex by the rig's order and their weights as the palette's slots in two halves of four (the
 *  missing at no weight); null when a bone has no slot. In accra-look (src/human/wardrobe/look/lookWasm.ts, skin.rs:
 *  the same to the bit), or by skin8OfTs below with ?look=ts */
function skin8Of(k: number, index: ArrayLike<number>, weight: ArrayLike<number>, slots: FullSlots): Skin8 | null {
  return lookRs() ? lookSkin8(k, index, weight, slots.slot) : skin8OfTs(k, index, weight, slots);
}
/** skin8Of in TypeScript (?look=ts, the A/B and tools/human/scale/lookcheck.mjs's proof) */
export function skin8OfTs(k: number, index: ArrayLike<number>, weight: ArrayLike<number>, slots: FullSlots): Skin8 | null {
  if (k > 8) return null;
  const n = index.length / k, ix = [new Uint8Array(4 * n), new Uint8Array(4 * n)], w = [new Float32Array(4 * n), new Float32Array(4 * n)];
  for (let v = 0; v < n; v++) {
    for (let j = 0; j < k; j++) {
      const wt = weight[k * v + j];
      if (!wt) continue;
      const s = slots.slot[index[k * v + j]];
      if (s === 255 || s === undefined) return null;
      const h = j >> 2, c = 4 * v + (j & 3);
      ix[h][c] = s; w[h][c] = wt;
    }
  }
  const a = (x: Uint8Array | Float32Array) => new THREE.BufferAttribute(x, 4);
  return { index: a(ix[0]), weight: a(w[0]), index1: a(ix[1]), weight1: a(w[1]) };
}
/** the body's full skin as attributes, made once a topology and shared by everyone drawn on it */
const bodySkins8 = new WeakMap<Uint8Array, Skin8 | null>();
export function bodySkin8(full: { index: Uint8Array; weight: Float32Array; bones: number }): Skin8 | null {
  let s = bodySkins8.get(full.index);
  if (s === undefined) { s = skin8Of(8, full.index, full.weight, fullSlots(full)); bodySkins8.set(full.index, s); }
  return s;
}
/** a garment's full skin (Fitter.skinned(0): `k` bones a vertex by the rig's order) as the palette's slots; null when
 *  a bone of it has no slot (drawn as posed by the workers then) */
export function garmentSkin8(k: number, index: Uint16Array, weight: Float32Array, slots: FullSlots): Skin8 | null {
  return skin8Of(k, index, weight, slots);
}
/** a placed thing's full skin: every vertex on one slot, whole. (Kept in TypeScript: a fill of the fresh arrays the
 *  attributes need, which through accra-look was 0.53 to 0.82x as fast, its answer then copied out into them; 13 Dec
 *  2026) */
export function rigidSkin8(n: number, slot: number): Skin8 {
  const ix = new Uint8Array(4 * n), w = new Float32Array(4 * n);
  for (let v = 0; v < n; v++) { ix[4 * v] = slot; w[4 * v] = 1; }
  const a = (x: Uint8Array | Float32Array) => new THREE.BufferAttribute(x, 4);
  return { index: a(ix), weight: a(w), index1: a(new Uint8Array(4 * n)), weight1: a(new Float32Array(4 * n)) };
}
/** a geometry's skin attributes set (`s.index1` and `s.weight1` too when it has them; taken off when not) */
export function putSkin(geo: THREE.BufferGeometry, s: { index: THREE.BufferAttribute; weight: THREE.BufferAttribute; index1?: THREE.BufferAttribute; weight1?: THREE.BufferAttribute }): void {
  if (geo.getAttribute('skinIndex') !== s.index) geo.setAttribute('skinIndex', s.index);
  if (geo.getAttribute('skinWeight') !== s.weight) geo.setAttribute('skinWeight', s.weight);
  if (s.index1 && s.weight1) {
    if (geo.getAttribute('skinIndex1') !== s.index1) geo.setAttribute('skinIndex1', s.index1);
    if (geo.getAttribute('skinWeight1') !== s.weight1) geo.setAttribute('skinWeight1', s.weight1);
  } else if (geo.getAttribute('skinIndex1')) { geo.deleteAttribute('skinIndex1'); geo.deleteAttribute('skinWeight1'); }
}

const IDENTITY = new THREE.Matrix4();
type Skinnable = THREE.Mesh & { isSkinnedMesh?: boolean; skeleton?: THREE.Skeleton | null; bindMatrix?: THREE.Matrix4; bindMatrixInverse?: THREE.Matrix4; bindMode?: string };

/** a mesh drawn skinned by `palette` (three's skinning programs: the renderer reads isSkinnedMesh at each draw and
 *  takes the program made for it), or not (null: its buffers are drawn as they are). Its bind is the identity (or
 *  `bind`), its bind's inverse the identity: the matrices take its own space's rest to its own space's pose. It is culled with its person (Human.see), not by a
 *  sphere round its rest */
export function skinMesh(mesh: THREE.Mesh, palette: THREE.Skeleton | null, bind: THREE.Matrix4 = IDENTITY): void {
  const m = mesh as Skinnable;
  if (palette) {
    m.skeleton = palette;
    // (`bind` a mesh's own space's rest into the palette's: the far stand-in's scale, farBody.ts; else the identity)
    m.bindMatrix = bind;
    m.bindMatrixInverse = IDENTITY;
    m.bindMode = THREE.DetachedBindMode;
    m.isSkinnedMesh = true;
  } else if (m.isSkinnedMesh) {
    m.isSkinnedMesh = false;
    m.skeleton = null;
  }
}
export const isSkinned = (mesh: THREE.Mesh): boolean => !!(mesh as Skinnable).isSkinnedMesh;

/** the street skin as three's attributes (4 bones and weights a vertex, a finger's bone folded into its hand), made
 *  once a topology and shared by everyone drawn on it: one buffer on the GPU for all */
const bodySkins = new WeakMap<Uint8Array, { index: THREE.BufferAttribute; weight: THREE.BufferAttribute }>();
export function bodySkin(skin: { parent: number[]; index: Uint8Array; weight: Float32Array }): { index: THREE.BufferAttribute; weight: THREE.BufferAttribute } {
  let s = bodySkins.get(skin.index);
  if (!s) {
    const fold = (b: number) => { while (b >= STREET_BONES) b = skin.parent[b]; return b; };
    s = { index: new THREE.BufferAttribute(Uint8Array.from(skin.index, fold), 4), weight: new THREE.BufferAttribute(skin.weight, 4) };
    bodySkins.set(skin.index, s);
  }
  return s;
}

/** a garment's skin (Fitter.skinned at the street's: `k` bones a vertex, at most 4) as three's 4: the missing weigh 0 */
export function garmentSkin(k: number, index: Uint16Array, weight: Float32Array): { index: THREE.BufferAttribute; weight: THREE.BufferAttribute } {
  if (k > 4) throw new Error(`a garment skinned on the GPU takes 4 bones a vertex at most, not ${k}`);
  if (k === 4) return { index: new THREE.BufferAttribute(index, 4), weight: new THREE.BufferAttribute(weight, 4) };
  const n = index.length / k, ix = new Uint16Array(4 * n), w = new Float32Array(4 * n);
  for (let v = 0; v < n; v++) for (let j = 0; j < Math.min(k, 4); j++) { ix[4 * v + j] = index[k * v + j]; w[4 * v + j] = weight[k * v + j]; }
  return { index: new THREE.BufferAttribute(ix, 4), weight: new THREE.BufferAttribute(w, 4) };
}

/** placed glasses' skin: every vertex on one bone (the street head's), whole */
export function rigidSkin(n: number, bone: number): { index: THREE.BufferAttribute; weight: THREE.BufferAttribute } {
  const ix = new Uint16Array(4 * n), w = new Float32Array(4 * n);
  for (let v = 0; v < n; v++) { ix[4 * v] = bone; w[4 * v] = 1; }
  return { index: new THREE.BufferAttribute(ix, 4), weight: new THREE.BufferAttribute(w, 4) };
}
