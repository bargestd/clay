// Hand-built landmark models made ready to draw, in a generation worker (src/render/landmarks.ts wraps the result).
// A model is a GLB written by blender/lib/accra.py: each glTF material's name carries its look, which becomes the
// per-vertex attributes of src/render/heroMaterial.ts. Everything that used to happen on the main thread when a model
// arrived happens here: reading the file, setting each part at the anchor on its ground, the facade uv, the merge
// into one opaque and one glass mesh, the instance matrices and the bounds.
//
// The reader takes what Blender's exporter writes for these models and stops with an error on anything else, so a
// file it cannot read is noticed when the model is made: one binary buffer, float positions and normals, triangle
// lists, nodes with translation, rotation and scale, EXT_mesh_gpu_instancing. No textures, skins, morph targets,
// node matrices, sparse or interleaved accessors, compression.
//
// The arithmetic follows three.js step for step (GLTFLoader's scene graph, Matrix4.compose and multiplyMatrices,
// BufferGeometry.applyMatrix4, the bounding spheres), with a float32 store wherever three kept a value in a vertex
// buffer: the output is the same, value for value, as the loader this replaced (tools/hero/landmark_parity.mjs
// checks every model against it).
//
// What draws the models is the same in Rust (src/gen/landmarkKernel.ts, wasm/accra-gen/src/landmark.rs, 22 Dec 2026).
// Here stay what both need, the looks and the scene (`landmarkScene`: the file's JSON, its nodes and their names), and
// the TypeScript builder: for ?landmark=ts, a page or a tool without the kernel, and the proof that the two agree.
import type { TerrainSampler } from './terrainSampler';
import { BAR0, BAR_LAYERS, BAR_MIRROR, BAR_PAVER, isBar, LEDGE } from '../surface/bar';
import { POOL } from '../surface/pool';
import { TH_COURSE } from '../surface/thatchSize';

export const FIN: Record<string, number> = { render: 0, concrete: 1, acp: 2, stone: 3, tile: 4, brick: 5, metal: 6, precast: 7, louvre: 8, glassy: 9, ribbed: 10, panel: 11, pitch: 12, turf: 13, lawn: 14, wood: 15,
  // (16..47 are the fuel stations' logos: src/render/heroMaterial.ts hLogo; 49..64 the murals' atlas tiles, mu_<tile>)
  lamp: 48,
  // (65: bronze or stone lit by floodlights at night, a monument: src/render/heroMaterial.ts hLit)
  lit: 65,
  // (66: crushed rock on a bank, loose stones with no mortar, on the model's own texture coordinates)
  gravel: 66,
  // (67: bare earth where a site's grass was deleted in the editor, in the colour of the ground beside it:
  // blender/lib/accra.py bare_grass)
  soil: 67,
  // (68 to 70: the beach bars' corrugated zinc, bamboo and thatch, src/surface/beach.ts)
  zinc: 68, bamboo: 69, thatch: 70,
  // (71 on: the beach bars' scans and painted pictures, a layer each, on the model's own texture coordinates:
  // src/surface/bar.ts)
  ...Object.fromEntries(BAR_LAYERS.map((n, i) => [n, BAR0 + i])), mirror: BAR_MIRROR,
  // (a swimming pool's water, its face's texture coordinates 0 to 1 along and across, its wear its depth in 2.5 m:
  // src/surface/pool.ts)
  pool: POOL,
  // (a terrace's paving slabs, src/surface/bar.ts BAR_PAVE: their wear is their width in 2 m)
  paver: BAR_PAVER,
  // (stacked ledgestone, thin stones laid dry; its colour is a tint, 808080 as they are: src/surface/ledge.ts)
  ledge: LEDGE };
/** a painted mural's finish: 49 + its tile in the murals' atlas (src/render/heroMaterial.ts hMural) */
const MURAL0 = 49, MURALS = 16;
export const ROUGH: Record<string, [number, number]> = {
  render: [0.88, 0], concrete: [0.92, 0], acp: [0.32, 0.55], stone: [0.55, 0], tile: [0.45, 0], brick: [0.85, 0], metal: [0.38, 0.85],
  precast: [0.8, 0], louvre: [0.5, 0.6], ribbed: [0.45, 0.7], panel: [0.88, 0], pitch: [0.95, 0], turf: [0.97, 0], lawn: [0.95, 0],
  wood: [0.7, 0], lamp: [0.4, 0], lit: [0.45, 0.8], gravel: [0.97, 0], soil: [0.97, 0], zinc: [0.46, 0.6], bamboo: [0.62, 0], thatch: [0.95, 0], mirror: [0.05, 1], pool: [0.05, 0], paver: [0.8, 0], ledge: [0.88, 0],
  glassy: [0.1, 0.2],                 // glazing drawn opaque (curtains behind it, frosted glass), as the authored streets' glassy
};

export interface Look { glass: boolean; clear: boolean; rgb: [number, number, number]; a: number; e: [number, number, number, number] }

/** op_<finish>_<rrggbb>[_r..][_m..][_w..], gl_<rrggbb>_<refl>[_rooms] or cg_<rrggbb>_<opacity>[_<mirror>] (blender/lib/accra.py). */
export function parseLook(name: string): Look {
  const p = name.split('_');
  const hex = (h: string): [number, number, number] => { const v = parseInt(h, 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; };
  if (p[0] === 'gl') {
    const rooms = p.includes('rooms');
    return { glass: true, clear: false, rgb: hex(p[1] ?? '445566'), a: Math.round((Number(p[2] ?? 45) / 100) * 255),
      e: [30, 70, 0, (rooms ? 1 : 0) | (2 << 1)] };
  }
  // a mural (blender/lib/murals.py): a tile of the murals' atlas at the face's own texture coordinates, painted on
  // concrete (its colour the painting's; a little wear)
  if (p[0] === 'mu') {
    const tile = Math.min(MURALS - 1, Math.max(0, Number(p[1]) | 0));
    return { glass: false, clear: false, rgb: [255, 255, 255], a: MURAL0 + tile, e: [Math.round(0.82 * 255), 0, 255, Math.round(0.15 * 255)] };
  }
  // clear glass, drawn see-through (heroMaterial.ts landmarkClear): its tint and face-on opacity in aCol; in aPbr's last how
  // much of the open sky's reflection a roof over it keeps out of it (0: none does)
  if (p[0] === 'cg') return { glass: false, clear: true, rgb: hex(p[1] ?? 'd3e8dc'), a: Math.round((Number(p[2] ?? 14) / 100) * 255), e: [10, 0, 255, Math.round((1 - Number(p[3] ?? 100) / 100) * 255)] };
  const finish = p[1] in FIN ? p[1] : 'render';
  // (the beach bars' scans: their wear is the light they give off, none unless the model says so)
  const scan = isBar(FIN[finish]);
  let [r, m] = ROUGH[finish] ?? [0.72, 0];
  let w = scan ? 0 : 0.3;
  for (const t of p.slice(3)) {
    const v = Number(t.slice(1)) / 100;
    if (t[0] === 'r') r = v; else if (t[0] === 'm') m = v; else if (t[0] === 'w') w = v;
  }
  return { glass: false, clear: false, rgb: hex(p[2] ?? 'cccccc'), a: FIN[finish], e: [Math.round(r * 255), Math.round(m * 255), 255, Math.round(w * 255)] };
}

/** stacked stone: its scan is in the thatch's arrays */
export const isLedge = (l: Look): boolean => l.a === FIN.ledge && !l.glass && !l.clear;

/** how a look's texture coordinates are had, as bits: 1, the model's own where it has them (a mural's, its tile's: glTF's
 *  v runs down the image, the shader's up; stone pitching's, metres along and up its bank, so the rubble runs on across
 *  the faces; thatch's, metres along a course and courses up the slope: src/surface/thatch.ts; the beach bars' scans, a
 *  place in their layer); 2, else worked out level and up the slope it lies on, whatever way it faces, not the map's x
 *  and y (zinc, bamboo, thatch); 4, in courses of thatch up it. (A glass keeps its reflection where the finish is) */
export function uvRule(look: Look | undefined): number {
  const fin = look && !look.glass && !look.clear ? look.a : -1;
  return ((fin >= MURAL0 && fin < MURAL0 + MURALS) || fin === FIN.pitch || fin === FIN.gravel || (fin >= FIN.thatch && fin !== FIN.ledge) ? 1 : 0)
    | (fin >= FIN.zinc && fin <= FIN.thatch ? 2 : 0) | (fin === FIN.thatch ? 4 : 0);
}

/** One drawn mesh: every triangle with its own three vertices, in the authored-building attributes. */
export interface LandmarkPart {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  /** aCol */
  colors: Uint8Array;
  /** aPbr (opaque) or aRoom (glass) */
  extra: Uint8Array;
  /** glass only: aFrame, all zero (these models draw their own mullions) */
  frame?: Uint8Array;
  /** bounding sphere: centre and radius */
  sphere: [number, number, number, number];
}

/** A part repeated many times (EXT_mesh_gpu_instancing): its shape once, in its own axes, and a matrix per instance
 *  in the model's frame (the mesh stands at the anchor, at the anchor's ground level `g0`). `near`: under an Empty
 *  named near_* (a stadium's seats), drawn only within the detail range, dithered out towards its end. */
export interface LandmarkInstances { glass: boolean; near: boolean; shape: LandmarkPart; matrices: Float32Array; count: number; sphere: [number, number, number, number] }

export interface LandmarkMesh {
  opaque: LandmarkPart | null;
  glass: LandmarkPart | null;
  /** clear glass, seen through (in the opaque part's layout) */
  clear: LandmarkPart | null;
  instanced: LandmarkInstances[];
  g0: number;
  tris: number;
  genMs: number;
  /** it has thatch on it: its scans are wanted (Quality.thatch) */
  thatch?: boolean;
  /** it has the beach bars' materials on it: their scans are wanted (Quality.barTex) */
  bar?: boolean;
}

interface GAccessor { bufferView?: number; byteOffset?: number; componentType: number; count: number; type: string; normalized?: boolean; sparse?: unknown }
interface GView { buffer?: number; byteOffset?: number; byteLength: number; byteStride?: number }
interface GPrimitive { attributes: Record<string, number>; indices?: number; material?: number; mode?: number }
interface GNode { name?: string; mesh?: number; children?: number[]; translation?: number[]; rotation?: number[]; scale?: number[]; matrix?: number[];
  camera?: number; extensions?: Record<string, { attributes?: Record<string, number> } | undefined> }
interface Gltf {
  scene?: number; scenes?: { name?: string; nodes?: number[] }[]; nodes?: GNode[]; meshes?: { name?: string; primitives: GPrimitive[] }[];
  materials?: { name?: string }[]; accessors?: GAccessor[]; bufferViews?: GView[]; buffers?: unknown[]; extensionsRequired?: string[];
}

/** an object of the scene graph three's loader would build: its name, its parent (none: the scene itself), its place,
 *  quaternion and scale (absent: none), and its world matrix once it was asked for (`worldOf`) */
export interface Obj { name: string; parent: Obj | null; t?: number[]; r?: number[]; s?: number[]; world?: Float64Array }
export interface Prim { obj: Obj; def: GPrimitive; look: Look }
interface Part extends Prim { drape: boolean; group: string | null }
interface Inst extends Prim { trs: Record<string, number>; of: GNode }
/** an accessor's place in the file, how many it has, the bytes of one of its numbers */
export interface Span { at: number; count: number; bytes: number }
/** a file's scene: what is drawn where it stands, in order; and what is repeated, or drawn near only, a list a shape (a
 *  shape of several materials is one part: they are its vertices', so it is one draw) */
export interface LandmarkScene {
  parts: Part[]; shapes: Inst[][];
  /** where the file's binary part begins */ binAt: number;
  /** an accessor of this type (`float`: 32-bit floats; else whole numbers), or an error */ at(i: number, type: string, float: boolean): Span;
  /** how many vertices a primitive is drawn with */ corners(def: GPrimitive): number;
  /** how many copies a shape has */ copies(s: Inst): number;
}
interface Box { x0: number; x1: number; z0: number; z1: number }

const INSTANCING = 'EXT_mesh_gpu_instancing';
const IDENTITY = new Float64Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
const f32 = Math.fround;

/** three's PropertyBinding.sanitizeNodeName, which every node and mesh name goes through in its loader */
export const sanitize = (name: string): string => name.replace(/\s/g, '_').replace(/[\[\]\.:\/]/g, '');

/** Matrix4.compose */
function compose(te: Float64Array, t: number[] | undefined, r: number[] | undefined, s: number[] | undefined): void {
  const x = r ? r[0] : 0, y = r ? r[1] : 0, z = r ? r[2] : 0, w = r ? r[3] : 1;
  const x2 = x + x, y2 = y + y, z2 = z + z;
  const xx = x * x2, xy = x * y2, xz = x * z2;
  const yy = y * y2, yz = y * z2, zz = z * z2;
  const wx = w * x2, wy = w * y2, wz = w * z2;
  const sx = s ? s[0] : 1, sy = s ? s[1] : 1, sz = s ? s[2] : 1;
  te[0] = (1 - (yy + zz)) * sx; te[1] = (xy + wz) * sx; te[2] = (xz - wy) * sx; te[3] = 0;
  te[4] = (xy - wz) * sy; te[5] = (1 - (xx + zz)) * sy; te[6] = (yz + wx) * sy; te[7] = 0;
  te[8] = (xz + wy) * sz; te[9] = (yz - wx) * sz; te[10] = (1 - (xx + yy)) * sz; te[11] = 0;
  te[12] = t ? t[0] : 0; te[13] = t ? t[1] : 0; te[14] = t ? t[2] : 0; te[15] = 1;
}

/** Matrix4.multiplyMatrices: te = a x b (te may be b) */
function multiply(te: Float64Array, ae: Float64Array, be: Float64Array): void {
  const a11 = ae[0], a12 = ae[4], a13 = ae[8], a14 = ae[12];
  const a21 = ae[1], a22 = ae[5], a23 = ae[9], a24 = ae[13];
  const a31 = ae[2], a32 = ae[6], a33 = ae[10], a34 = ae[14];
  const a41 = ae[3], a42 = ae[7], a43 = ae[11], a44 = ae[15];
  const b11 = be[0], b12 = be[4], b13 = be[8], b14 = be[12];
  const b21 = be[1], b22 = be[5], b23 = be[9], b24 = be[13];
  const b31 = be[2], b32 = be[6], b33 = be[10], b34 = be[14];
  const b41 = be[3], b42 = be[7], b43 = be[11], b44 = be[15];
  te[0] = a11 * b11 + a12 * b21 + a13 * b31 + a14 * b41;
  te[4] = a11 * b12 + a12 * b22 + a13 * b32 + a14 * b42;
  te[8] = a11 * b13 + a12 * b23 + a13 * b33 + a14 * b43;
  te[12] = a11 * b14 + a12 * b24 + a13 * b34 + a14 * b44;
  te[1] = a21 * b11 + a22 * b21 + a23 * b31 + a24 * b41;
  te[5] = a21 * b12 + a22 * b22 + a23 * b32 + a24 * b42;
  te[9] = a21 * b13 + a22 * b23 + a23 * b33 + a24 * b43;
  te[13] = a21 * b14 + a22 * b24 + a23 * b34 + a24 * b44;
  te[2] = a31 * b11 + a32 * b21 + a33 * b31 + a34 * b41;
  te[6] = a31 * b12 + a32 * b22 + a33 * b32 + a34 * b42;
  te[10] = a31 * b13 + a32 * b23 + a33 * b33 + a34 * b43;
  te[14] = a31 * b14 + a32 * b24 + a33 * b34 + a34 * b44;
  te[3] = a41 * b11 + a42 * b21 + a43 * b31 + a44 * b41;
  te[7] = a41 * b12 + a42 * b22 + a43 * b32 + a44 * b42;
  te[11] = a41 * b13 + a42 * b23 + a43 * b33 + a44 * b43;
  te[15] = a41 * b14 + a42 * b24 + a43 * b34 + a44 * b44;
}

/** the object's world matrix, made once */
function worldOf(o: Obj): Float64Array {
  if (o.world) return o.world;
  if (!o.parent) return IDENTITY;
  const local = new Float64Array(16), world = new Float64Array(16);
  compose(local, o.t, o.r, o.s);
  multiply(world, worldOf(o.parent), local);
  return (o.world = world);
}

/** how the copies of a shape stand, by the names it is under: on the base of the ground group under each, or the terrain
 *  (`perch`); on the terrain whatever is there (`onTerrain`); drawn near only (`near`) */
export function standing(o: Obj): { perch: boolean; onTerrain: boolean; near: boolean } {
  let perch = false, onTerrain = false, near = false;
  for (let q: Obj | null = o; q; q = q.parent) {
    if (q.name.startsWith('perch')) perch = true;
    if (q.name.startsWith('perchT')) onTerrain = true;
    if (q.name.startsWith('near')) near = true;
  }
  return { perch, onTerrain, near };
}

/** Matrix3.getNormalMatrix: the inverse transpose of a Matrix4's upper 3 x 3 */
function normalMatrix(n: Float64Array, me: Float64Array): void {
  const n11 = me[0], n21 = me[1], n31 = me[2], n12 = me[4], n22 = me[5], n32 = me[6], n13 = me[8], n23 = me[9], n33 = me[10];
  const t11 = n33 * n22 - n32 * n23, t12 = n32 * n13 - n33 * n12, t13 = n23 * n12 - n22 * n13;
  const det = n11 * t11 + n21 * t12 + n31 * t13;
  if (det === 0) { n.fill(0); return; }
  const detInv = 1 / det;
  // the inverse, written transposed
  n[0] = t11 * detInv; n[3] = (n31 * n23 - n33 * n21) * detInv; n[6] = (n32 * n21 - n31 * n22) * detInv;
  n[1] = t12 * detInv; n[4] = (n33 * n11 - n31 * n13) * detInv; n[7] = (n31 * n12 - n32 * n11) * detInv;
  n[2] = t13 * detInv; n[5] = (n21 * n13 - n23 * n11) * detInv; n[8] = (n22 * n11 - n21 * n12) * detInv;
}

/** Sphere.expandByPoint on s = [cx, cy, cz, r] */
function expand(s: Float64Array, px: number, py: number, pz: number): void {
  if (s[3] < 0) { s[0] = px; s[1] = py; s[2] = pz; s[3] = 0; return; }
  const dx = px - s[0], dy = py - s[1], dz = pz - s[2];
  const lengthSq = dx * dx + dy * dy + dz * dz;
  if (lengthSq > s[3] * s[3]) {
    const length = Math.sqrt(lengthSq), delta = (length - s[3]) * 0.5, k = delta / length;
    s[0] += dx * k; s[1] += dy * k; s[2] += dz * k;
    s[3] += delta;
  }
}

/** Sphere.union with the sphere (cx, cy, cz, r) */
function union(s: Float64Array, cx: number, cy: number, cz: number, r: number): void {
  if (r < 0) return;
  if (s[3] < 0) { s[0] = cx; s[1] = cy; s[2] = cz; s[3] = r; return; }
  if (s[0] === cx && s[1] === cy && s[2] === cz) { s[3] = Math.max(s[3], r); return; }
  let vx = cx - s[0], vy = cy - s[1], vz = cz - s[2];
  const inv = 1 / (Math.sqrt(vx * vx + vy * vy + vz * vz) || 1);
  vx = vx * inv * r; vy = vy * inv * r; vz = vz * inv * r;
  expand(s, cx + vx, cy + vy, cz + vz);
  expand(s, cx - vx, cy - vy, cz - vz);
}

/** BufferGeometry.computeBoundingSphere: the centre of the box, then the farthest vertex */
function boundingSphere(p: Float32Array): [number, number, number, number] {
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < p.length; i += 3) {
    const x = p[i], y = p[i + 1], z = p[i + 2];
    if (x < x0) x0 = x; if (x > x1) x1 = x;
    if (y < y0) y0 = y; if (y > y1) y1 = y;
    if (z < z0) z0 = z; if (z > z1) z1 = z;
  }
  const cx = (x0 + x1) * 0.5, cy = (y0 + y1) * 0.5, cz = (z0 + z1) * 0.5;
  let r2 = 0;
  for (let i = 0; i < p.length; i += 3) {
    const dx = cx - p[i], dy = cy - p[i + 1], dz = cz - p[i + 2];
    const d = dx * dx + dy * dy + dz * dz;
    if (d > r2) r2 = d;
  }
  return [cx, cy, cz, Math.sqrt(r2)];
}

// one finished vertex per source vertex of the part in hand (x y z, normal, uv), expanded by its indices; kept between jobs
let V = new Float32Array(8 * 65536);

class Out {
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  readonly uvs: Float32Array;
  readonly colors: Uint8Array;
  readonly extra: Uint8Array;
  private readonly c32: Uint32Array;
  private readonly e32: Uint32Array;
  private readonly one = new Uint8Array(4);
  private readonly one32 = new Uint32Array(this.one.buffer);
  n = 0;
  constructor(readonly count: number) {
    this.positions = new Float32Array(count * 3);
    this.normals = new Float32Array(count * 3);
    this.uvs = new Float32Array(count * 2);
    this.colors = new Uint8Array(count * 4);
    this.extra = new Uint8Array(count * 4);
    this.c32 = new Uint32Array(this.colors.buffer);
    this.e32 = new Uint32Array(this.extra.buffer);
  }

  /** the vertices of V named by `idx` (or the first `n` in order), all with one look */
  add(idx: ArrayLike<number> | null, n: number, look: Look): void {
    const P = this.positions, N = this.normals, U = this.uvs, o = this.n;
    for (let k = 0; k < n; k++) {
      const s = (idx ? idx[k] : k) * 8, d3 = (o + k) * 3, d2 = (o + k) * 2;
      P[d3] = V[s]; P[d3 + 1] = V[s + 1]; P[d3 + 2] = V[s + 2];
      N[d3] = V[s + 3]; N[d3 + 1] = V[s + 4]; N[d3 + 2] = V[s + 5];
      U[d2] = V[s + 6]; U[d2 + 1] = V[s + 7];
    }
    // the four bytes go through a Uint8Array as they always did, then fill the run as one word
    const b = this.one;
    b[0] = look.rgb[0]; b[1] = look.rgb[1]; b[2] = look.rgb[2]; b[3] = look.a;
    this.c32.fill(this.one32[0], o, o + n);
    b[0] = look.e[0]; b[1] = look.e[1]; b[2] = look.e[2]; b[3] = look.e[3];
    this.e32.fill(this.one32[0], o, o + n);
    this.n = o + n;
  }

  part(glass: boolean): LandmarkPart {
    const p: LandmarkPart = { positions: this.positions, normals: this.normals, uvs: this.uvs, colors: this.colors, extra: this.extra, sphere: boundingSphere(this.positions) };
    if (glass) p.frame = new Uint8Array(this.count * 4);
    return p;
  }
}

/** The scene in `glb`: its JSON read, its nodes walked as three's GLTFLoader builds them, or an error where the file is
 *  not what this reads. No vertex is looked at. */
export function landmarkScene(glb: ArrayBuffer): LandmarkScene {
  const head = new DataView(glb);
  if (glb.byteLength < 20 || head.getUint32(0, true) !== 0x46546c67 || head.getUint32(4, true) !== 2) throw new Error('not a glTF 2 binary');
  const jsonLen = head.getUint32(12, true);
  if (head.getUint32(16, true) !== 0x4e4f534a) throw new Error('glTF: the first chunk is not JSON');
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, jsonLen))) as Gltf;
  const binAt = 20 + jsonLen + 8;
  if (binAt > glb.byteLength || head.getUint32(20 + jsonLen + 4, true) !== 0x004e4942) throw new Error('glTF: no binary chunk');
  for (const e of json.extensionsRequired ?? []) if (e !== INSTANCING) throw new Error(`glTF: extension ${e} is not read here`);
  if ((json.buffers?.length ?? 0) > 1) throw new Error('glTF: more than one buffer');
  const nodes = json.nodes ?? [], meshes = json.meshes ?? [], accessors = json.accessors ?? [], views = json.bufferViews ?? [];

  const at = (i: number, type: string, float: boolean): Span => {
    const a = accessors[i];
    if (!a || a.sparse || a.bufferView === undefined || a.type !== type) throw new Error(`glTF: accessor ${i} is not a plain ${type}`);
    const v = views[a.bufferView], size = type === 'SCALAR' ? 1 : type === 'VEC2' ? 2 : type === 'VEC3' ? 3 : 4;
    const bytes = a.componentType === 5126 || a.componentType === 5125 ? 4 : a.componentType === 5123 ? 2 : 1;
    if (float !== (a.componentType === 5126) || (!float && ![5121, 5123, 5125].includes(a.componentType))) throw new Error(`glTF: accessor ${i} has component type ${a.componentType}`);
    if (v.byteStride && v.byteStride !== size * bytes) throw new Error(`glTF: accessor ${i} is interleaved`);
    const from = binAt + (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    if (from % bytes) throw new Error(`glTF: accessor ${i} is not aligned`);
    return { at: from, count: a.count, bytes };
  };

  // ------------------------------------------------------------------ the scene graph, as three's GLTFLoader builds it
  const parts: Part[] = [], instanced: Inst[] = [];
  const walk = (ni: number, parent: Obj): void => {
    const nd = nodes[ni];
    if (!nd) throw new Error(`glTF: no node ${ni}`);
    if (nd.matrix) throw new Error(`glTF: node ${ni} has a matrix (translation, rotation and scale are read)`);
    const node: Obj = { name: nd.name ? sanitize(nd.name) : '', parent, t: nd.translation, r: nd.rotation, s: nd.scale };
    const md = nd.mesh !== undefined ? meshes[nd.mesh] : undefined;
    if (md) {
      for (const p of md.primitives) if (p.mode === 5 || p.mode === 6) throw new Error(`glTF: mesh ${nd.mesh} has a triangle strip or fan`);
      const drawn = (p: GPrimitive) => p.mode === undefined || p.mode === 4;
      const trs = nd.extensions?.[INSTANCING]?.attributes;
      const inst = trs && Object.keys(trs).length > 0 && md.primitives.every(drawn) ? trs : null;
      // a mesh with one primitive is the node's own object. With more, each is a child of the node named after the
      // mesh (three numbers them _1, _2); and where the node also holds a camera or a light, the mesh hangs under it
      const single = md.primitives.length === 1;
      const shared = nd.camera !== undefined || !!nd.extensions?.KHR_lights_punctual;
      const meshName = sanitize(md.name || `mesh_${nd.mesh}`);
      if (single && !shared && !nd.name) node.name = meshName;
      const holder: Obj = shared && !single ? { name: '', parent: node } : node;
      for (const def of md.primitives) {
        if (!drawn(def)) continue;                       // points and lines are not meshes
        const obj: Obj = single && !shared ? node : { name: meshName, parent: holder };
        const look = parseLook((def.material !== undefined ? json.materials?.[def.material]?.name : undefined) ?? '');
        // (clear glass is not drawn instanced: an instanced part of it is drawn as opaque glossy glass)
        // (and a near part there is one of, a beach bar's fittings, is an instance of itself: drawn near only, as they are)
        let near = false;
        for (let q: Obj | null = node; q; q = q.parent) if (q.name.startsWith('near')) near = true;
        if (inst || near) { instanced.push({ obj, def, look: look.clear ? { ...look, clear: false, a: FIN.glassy, e: [26, 51, 255, 0] } : look, trs: inst ?? {}, of: nd }); continue; }
        let drape = false, group: string | null = null;
        for (let q: Obj | null = obj; q; q = q.parent) {
          if (q.name.startsWith('drape')) drape = true;
          const m = /^ground-([A-Za-z0-9]+)/.exec(q.name);
          if (m && !group) group = m[1];
        }
        parts.push({ obj, def, look, drape, group });
      }
    }
    for (const c of nd.children ?? []) walk(c, node);
  };
  const scene = json.scenes?.[json.scene ?? 0];
  const root: Obj = { name: scene?.name ? sanitize(scene.name) : '', parent: null };
  for (const ni of scene?.nodes ?? []) walk(ni, root);

  const shapes: Inst[][] = [];
  for (const s of instanced) {
    const same = shapes[shapes.length - 1];
    if (same && same[0].of === s.of && same[0].look.glass === s.look.glass) same.push(s); else shapes.push([s]);
  }
  return { parts, shapes, binAt, at, corners: (def) => accessors[def.indices ?? def.attributes.POSITION]?.count ?? 0,
    copies: (s) => { const by = Object.keys(s.trs)[0]; return by ? accessors[s.trs[by]].count : 1; } };
}

/**
 * The model in `glb`, set at `anchor` (local metres, x east and y north) on the terrain. `ground` is where the model's
 * own ground level is sampled, in metres from the anchor.
 *
 * Objects named drape_* in Blender hug the terrain, vertex by vertex. Objects named ground-<group>-* stay rigid but
 * stand on the lowest ground under their group (a landmark spread over a sloping site: the stands round a square)
 * instead of the anchor's ground level; a group named mid* (a building on a steep slope, its walls run deep) stands on
 * the mean ground under it, so its uphill side is not buried. Instanced parts are placed through the model's frame at
 * the anchor's ground level; under an Empty named perch_* (a campus spread over sloping ground) each instance stands
 * on the base of the ground group whose box holds it (a building's windows), or else on the terrain under it (its
 * trees); under perchT_* always on the terrain (tiles on a draped wall beside a building).
 */
export function buildLandmark(glb: ArrayBuffer, anchor: [number, number], ground: [number, number], terrain: TerrainSampler): LandmarkMesh {
  const t0 = performance.now();
  const scene = landmarkScene(glb), { parts, corners } = scene;
  /** an accessor's values as a typed array over the file (no copy) */
  const read = (i: number, type: string, float: boolean): Float32Array | Uint8Array | Uint16Array | Uint32Array => {
    const a = scene.at(i, type, float), n = a.count * (type === 'SCALAR' ? 1 : type === 'VEC2' ? 2 : type === 'VEC3' ? 3 : 4);
    return float ? new Float32Array(glb, a.at, n) : a.bytes === 4 ? new Uint32Array(glb, a.at, n) : a.bytes === 2 ? new Uint16Array(glb, a.at, n) : new Uint8Array(glb, a.at, n);
  };

  const [ax, ay] = anchor;
  const g0 = terrain.heightAt(ax + ground[0], ay + ground[1]);

  // ------------------------------------------------------------------ ground groups: their boxes, then their bases
  const boxes = new Map<string, Box>();
  for (const p of parts) {
    if (!p.group) continue;
    let b = boxes.get(p.group);
    if (!b) boxes.set(p.group, b = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity });
    const pos = read(p.def.attributes.POSITION, 'VEC3', true), e = worldOf(p.obj);
    for (let i = 0; i < pos.length; i += 3) {
      const x = pos[i], y = pos[i + 1], z = pos[i + 2];
      const w = 1 / (e[3] * x + e[7] * y + e[11] * z + e[15]);
      const tx = f32((e[0] * x + e[4] * y + e[8] * z + e[12]) * w), tz = f32((e[2] * x + e[6] * y + e[10] * z + e[14]) * w);
      if (tx < b.x0) b.x0 = tx; if (tx > b.x1) b.x1 = tx;
      if (tz < b.z0) b.z0 = tz; if (tz > b.z1) b.z1 = tz;
    }
  }
  const bases = new Map<string, number>();
  for (const [k, b] of boxes) {
    // three.js x east, z = -north, relative to the anchor
    let lo = Infinity, sum = 0;
    for (const [fx, fz] of [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0.5]]) {
      const x = ax + b.x0 + (b.x1 - b.x0) * fx, z = b.z0 + (b.z1 - b.z0) * fz;
      const h = terrain.heightAt(x, ay - z);
      lo = Math.min(lo, h);
      sum += h;
    }
    bases.set(k, k.startsWith('mid') ? sum / 5 : lo);
  }

  // ------------------------------------------------------------------ the merged meshes
  let nOpaque = 0, nGlass = 0, nClear = 0;
  for (const p of parts) if (p.look.glass) nGlass += corners(p.def); else if (p.look.clear) nClear += corners(p.def); else nOpaque += corners(p.def);
  const opaque = nOpaque ? new Out(nOpaque) : null, glass = nGlass ? new Out(nGlass) : null, clear = nClear ? new Out(nClear) : null;
  const nm = new Float64Array(9);
  let thatch = false, bar = false;
  /** the part's vertices into V: moved by `e` (null: left in the part's own axes), then set at (ox, oy, oz) */
  const finish = (def: GPrimitive, e: Float64Array | null, ox: number, oy: number, oz: number, drape: boolean, look?: Look): number => {
    if (def.attributes.NORMAL === undefined) throw new Error('glTF: a primitive has no normals');
    const pos = read(def.attributes.POSITION, 'VEC3', true), nrm = read(def.attributes.NORMAL, 'VEC3', true);
    const how = uvRule(look), tex = how & 1 && def.attributes.TEXCOORD_0 !== undefined ? read(def.attributes.TEXCOORD_0, 'VEC2', true) : null;
    const slope = (how & 2) !== 0, up = how & 4 ? 1 / TH_COURSE : 1;
    if (how & 4 || (look && isLedge(look))) thatch = true;
    if (look && !look.glass && !look.clear && isBar(look.a)) bar = true;
    const n = pos.length / 3;
    if (nrm.length !== pos.length) throw new Error('glTF: positions and normals differ in count');
    if (V.length < n * 8) V = new Float32Array(n * 8);
    if (e) normalMatrix(nm, e);
    for (let i = 0; i < n; i++) {
      let px = pos[i * 3], py = pos[i * 3 + 1], pz = pos[i * 3 + 2];
      let nx = nrm[i * 3], ny = nrm[i * 3 + 1], nz = nrm[i * 3 + 2];
      if (e) {
        const w = 1 / (e[3] * px + e[7] * py + e[11] * pz + e[15]);
        const tx = f32((e[0] * px + e[4] * py + e[8] * pz + e[12]) * w), ty = f32((e[1] * px + e[5] * py + e[9] * pz + e[13]) * w);
        pz = f32((e[2] * px + e[6] * py + e[10] * pz + e[14]) * w); px = tx; py = ty;
        const mx = nm[0] * nx + nm[3] * ny + nm[6] * nz, my = nm[1] * nx + nm[4] * ny + nm[7] * nz, mz = nm[2] * nx + nm[5] * ny + nm[8] * nz;
        const inv = 1 / (Math.sqrt(mx * mx + my * my + mz * mz) || 1);
        nx = f32(mx * inv); ny = f32(my * inv); nz = f32(mz * inv);
      }
      const x = px + ox, z = pz + oz;
      // draped parts (pools, paving, kerbs) follow the terrain instead of the part's ground level
      const y = py + (drape ? terrain.heightAt(x, -z) : oy);
      const o = i * 8;
      V[o] = x; V[o + 1] = y; V[o + 2] = z;
      V[o + 3] = nx; V[o + 4] = ny; V[o + 5] = nz;
      // facade uv: metres along the wall and above the part's ground; horizontals use world metres in the shader
      const hl = Math.hypot(nx, nz) || 1, wall = Math.abs(ny) < 0.7 || (slope && hl > 0.03);
      V[o + 6] = tex ? tex[i * 2] : wall ? x * (-nz / hl) + z * (nx / hl) : x;
      V[o + 7] = tex ? 1 - tex[i * 2 + 1] : wall ? (slope ? (y - oy) / hl * up : y - oy) : -z;
    }
    return n;
  };
  const index = (def: GPrimitive) => (def.indices !== undefined ? read(def.indices, 'SCALAR', false) : null);
  for (const p of parts) {
    const n = finish(p.def, worldOf(p.obj), ax, p.group ? bases.get(p.group)! : g0, -ay, p.drape, p.look);
    const idx = index(p.def);
    (p.look.glass ? glass! : p.look.clear ? clear! : opaque!).add(idx, idx ? idx.length : n, p.look);
  }
  let tris = (nOpaque + nGlass + nClear) / 3;

  // ------------------------------------------------------------------ instanced parts
  const groupAt = (x: number, z: number): number | null => {
    let best: string | null = null, bd = Infinity;
    for (const [k, b] of boxes) {
      if (x < b.x0 - 0.5 || x > b.x1 + 0.5 || z < b.z0 - 0.5 || z > b.z1 + 0.5) continue;
      const d = Math.hypot(x - (b.x0 + b.x1) / 2, z - (b.z0 + b.z1) / 2);
      if (d < bd) { bd = d; best = k; }
    }
    return best === null ? null : bases.get(best)!;
  };
  const made: LandmarkInstances[] = [];
  const im = new Float64Array(16), lift = new Float64Array(IDENTITY), sph = new Float64Array(4);
  for (const prims of scene.shapes) {
    const s = prims[0];
    const shapeOut = new Out(prims.reduce((c, p) => c + corners(p.def), 0));
    for (const p of prims) {
      // (a repeated part keeps the beach bars' texture coordinates its shape has; any other's are worked out where it
      // stands, in the vertex shader: src/render/heroMaterial.ts INSTANCED_WORLD)
      const n = finish(p.def, null, 0, 0, 0, false, isBar(p.look.a) && !p.look.glass ? p.look : undefined), idx = index(p.def);
      shapeOut.add(idx, idx ? idx.length : n, p.look);
    }
    const shape = shapeOut.part(s.look.glass);
    const { perch, onTerrain, near } = standing(s.obj), world = worldOf(s.obj);
    const T = s.trs.TRANSLATION !== undefined ? read(s.trs.TRANSLATION, 'VEC3', true) : null;
    const R = s.trs.ROTATION !== undefined ? read(s.trs.ROTATION, 'VEC4', true) : null;
    const S = s.trs.SCALE !== undefined ? read(s.trs.SCALE, 'VEC3', true) : null;
    const count = scene.copies(s);
    const matrices = new Float32Array(count * 16);
    const t = [0, 0, 0], r = [0, 0, 0, 1], sc = [1, 1, 1];
    sph[0] = sph[1] = sph[2] = 0; sph[3] = -1;
    for (let i = 0; i < count; i++) {
      if (T) { t[0] = T[i * 3]; t[1] = T[i * 3 + 1]; t[2] = T[i * 3 + 2]; }
      if (R) { r[0] = R[i * 4]; r[1] = R[i * 4 + 1]; r[2] = R[i * 4 + 2]; r[3] = R[i * 4 + 3]; }
      if (S) { sc[0] = S[i * 3]; sc[1] = S[i * 3 + 1]; sc[2] = S[i * 3 + 2]; }
      // the loader kept each instance's own matrix in a float32 buffer before the node's was applied
      compose(im, t, r, sc);
      for (let k = 0; k < 16; k++) im[k] = f32(im[k]);
      multiply(im, world, im);
      if (perch) {
        const base = (onTerrain ? null : groupAt(im[12], im[14])) ?? terrain.heightAt(ax + im[12], ay - im[14]);
        lift[13] = base - g0;
        multiply(im, lift, im);
      }
      matrices.set(im, i * 16);
      // InstancedMesh.computeBoundingSphere: the shape's sphere moved by each instance, united
      const m = i * 16, cx = shape.sphere[0], cy = shape.sphere[1], cz = shape.sphere[2];
      const m0 = matrices[m], m1 = matrices[m + 1], m2 = matrices[m + 2], m4 = matrices[m + 4], m5 = matrices[m + 5], m6 = matrices[m + 6];
      const m8 = matrices[m + 8], m9 = matrices[m + 9], m10 = matrices[m + 10];
      const w = 1 / (matrices[m + 3] * cx + matrices[m + 7] * cy + matrices[m + 11] * cz + matrices[m + 15]);
      const scale = Math.sqrt(Math.max(m0 * m0 + m1 * m1 + m2 * m2, m4 * m4 + m5 * m5 + m6 * m6, m8 * m8 + m9 * m9 + m10 * m10));
      union(sph, (m0 * cx + m4 * cy + m8 * cz + matrices[m + 12]) * w, (m1 * cx + m5 * cy + m9 * cz + matrices[m + 13]) * w,
        (m2 * cx + m6 * cy + m10 * cz + matrices[m + 14]) * w, shape.sphere[3] * scale);
    }
    made.push({ glass: s.look.glass, near: near && !s.look.glass, shape, matrices, count, sphere: [sph[0], sph[1], sph[2], sph[3]] });
    tris += (shapeOut.count / 3) * count;
  }
  return { opaque: opaque ? opaque.part(false) : null, glass: glass ? glass.part(true) : null, clear: clear ? clear.part(false) : null, instanced: made, g0, tris,
    genMs: performance.now() - t0, thatch, bar };
}

/** the result's buffers, to hand over to the main thread */
export function landmarkTransfer(m: LandmarkMesh | null): ArrayBufferLike[] {
  if (!m) return [];
  const out: ArrayBufferLike[] = [];
  const part = (p: LandmarkPart | null) => {
    if (p) out.push(p.positions.buffer, p.normals.buffer, p.uvs.buffer, p.colors.buffer, p.extra.buffer, ...(p.frame ? [p.frame.buffer] : []));
  };
  part(m.opaque);
  part(m.glass);
  part(m.clear);
  for (const i of m.instanced) { part(i.shape); out.push(i.matrices.buffer); }
  return out;
}
