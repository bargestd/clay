// The model editor's files (src/editor/model): a hand-built model as the game has it (a GLB written by
// blender/lib/accra.py write_glb, read by src/gen/landmark.ts buildLandmark) read into objects the editor can change,
// and the changed objects written as a small GLB of their own, the overlay, which tools/models/glbmerge.mjs lays over
// what the Blender script wrote (the dev server's /__model, and the script itself each time it runs).
//
// readModel takes what buildLandmark takes and stops on what it stops on: one binary buffer, float positions and
// normals, triangle lists, nodes with translation, rotation and scale, EXT_mesh_gpu_instancing. An object is a node
// that has a mesh, its triangles set in the model's frame by the same arithmetic (the node's world matrix as three.js
// composes it, each transformed value stored as a float32), in the layout the car editor's tools work on
// (src/editor/carMesh.ts MeshArrays), so they work here unchanged.
//
// Nothing here needs three.js or the page: tools/models/glbcheck.mjs runs both functions in Node over every model.
//
// What loops (the nodes' matrices, every vertex, triangle and byte) is Rust, wasm/accra-model (15 Dec 2026, bit for bit:
// tools/models/glbrs.mjs); the JSON stays the engine's (JSON.parse and JSON.stringify, whose numbers the file's bytes
// are), and so do the names and the materials made from them. readModelTs and writeOverlayTs are the TypeScript as it
// was, used until the module is loaded, if it fails to load, and with ?glb=ts for the A/B.
import type { MeshArrays } from '../carMesh';

/** an object of a model: a glTF node that has a mesh */
export interface ModelObject {
  /** the node's name as written in the file (if two mesh nodes share a name, later ones get ' #2', ' #3' appended here only) */
  name: string;
  /** the name of the node's glTF mesh (kept when written back) */
  meshName: string;
  /** its ancestors' names, nearest parent first (empty: a root node) */
  path: string[];
  /** its triangles: in the MODEL frame (the node's world matrix applied to positions, its normal matrix to normals), or,
   *  for an instanced object (`inst` not null), in the mesh's own axes untouched.
   *  pos metres; nrm = round(normal * 127); col = [r, g, b, 255] of its material's colour (the hex in the material's
   *  name; 255,255,255 for mu_ and names that do not parse); pm[2v] = the vertex's material slot (index into `mats`),
   *  pm[2v+1] = 0; uv = texture coordinates as Uint16 through `uvBox`, or null when no primitive of the object has
   *  TEXCOORD_0; idx: the primitives' triangles in file order (primitive 0's first), each primitive's vertices kept
   *  apart (offset indices; a primitive without indices gets 0,1,2,...) */
  mesh: MeshArrays;
  /** triangles (idx.length / 3) */
  nSrc: number;
  /** material names by slot, in order of first use by the primitives ('' for a primitive with no material) */
  mats: string[];
  /** u = uvBox[0] + (u16 / 65535) * (uvBox[2] - uvBox[0]), v likewise with [1] and [3] (the box of the object's texture
   *  coordinates, grown to at least 1e-6 wide); a vertex of a primitive without TEXCOORD_0 in an object that has some
   *  gets uv 0,0. null: none */
  uvBox: [number, number, number, number] | null;
  /** the node's own translation, rotation (xyzw), scale exactly as in the file (defaults filled in) */
  trs: { t: [number, number, number]; r: [number, number, number, number]; s: [number, number, number] };
  /** the node's world matrix, column-major 16 numbers (parents' TRS composed as three.js Matrix4.compose /
   *  multiplyMatrices, as src/gen/landmark.ts does) */
  world: number[];
  /** EXT_mesh_gpu_instancing: the per-instance arrays copied out (null where the attribute is absent), and the count */
  inst: { t: Float32Array | null; r: Float32Array | null; s: Float32Array | null; count: number } | null;
}

export interface ModelFile {
  objects: ModelObject[];
  /** nodes without a mesh (Blender Empties): name and parent's name (null: root) */
  empties: { name: string; parent: string | null }[];
  /** the file's size */
  bytes: number;
}

/** an object as the editor has it now, to be written */
export interface OverlayObject {
  /** the node name to write (as given: no ' #n' is taken off) */
  name: string;
  meshName: string;
  /** its parent node's name in the model (null: root), written as the node's `extras: { parent }` */
  parent: string | null;
  /** as ModelObject.mesh (the model's frame, or its own axes when `inst`) */
  mesh: MeshArrays;
  mats: readonly string[];
  uvBox: [number, number, number, number] | null;
  trs: ModelObject['trs'];
  world: readonly number[];
  inst: ModelObject['inst'];
}

interface GAccessor { bufferView?: number; byteOffset?: number; componentType: number; count: number; type: string; normalized?: boolean; sparse?: unknown; min?: number[]; max?: number[] }
interface GView { buffer?: number; byteOffset?: number; byteLength: number; byteStride?: number; target?: number }
interface GPrimitive { attributes: Record<string, number>; indices?: number; material?: number; mode?: number }
interface GNode { name?: string; mesh?: number; children?: number[]; translation?: number[]; rotation?: number[]; scale?: number[]; matrix?: number[];
  extras?: Record<string, unknown>; extensions?: Record<string, { attributes?: Record<string, number> } | undefined> }
interface GMaterial { name?: string; doubleSided?: boolean; pbrMetallicRoughness?: { baseColorFactor: number[]; metallicFactor: number; roughnessFactor: number } }
interface Gltf {
  asset?: unknown; scene?: number; scenes?: { name?: string; nodes?: number[] }[]; nodes?: GNode[]; meshes?: { name?: string; primitives: GPrimitive[] }[];
  materials?: GMaterial[]; accessors?: GAccessor[]; bufferViews?: GView[]; buffers?: { byteLength: number }[];
  extensionsUsed?: string[]; extensionsRequired?: string[];
}

const INSTANCING = 'EXT_mesh_gpu_instancing';
const f32 = Math.fround;

/** Matrix4.compose (as src/gen/landmark.ts) */
function compose(te: Float64Array, t: readonly number[] | undefined, r: readonly number[] | undefined, s: readonly number[] | undefined): void {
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

/** Matrix4.multiplyMatrices: te = a x b */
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

/** Matrix3.getNormalMatrix: the inverse transpose of a Matrix4's upper 3 x 3 (as src/gen/landmark.ts) */
function normalMatrix(n: Float64Array, me: Float64Array): void {
  const n11 = me[0], n21 = me[1], n31 = me[2], n12 = me[4], n22 = me[5], n32 = me[6], n13 = me[8], n23 = me[9], n33 = me[10];
  const t11 = n33 * n22 - n32 * n23, t12 = n32 * n13 - n33 * n12, t13 = n23 * n12 - n22 * n13;
  const det = n11 * t11 + n21 * t12 + n31 * t13;
  if (det === 0) { n.fill(0); return; }
  const detInv = 1 / det;
  n[0] = t11 * detInv; n[3] = (n31 * n23 - n33 * n21) * detInv; n[6] = (n32 * n21 - n31 * n22) * detInv;
  n[1] = t12 * detInv; n[4] = (n33 * n11 - n31 * n13) * detInv; n[7] = (n31 * n12 - n32 * n11) * detInv;
  n[2] = t13 * detInv; n[5] = (n21 * n13 - n23 * n11) * detInv; n[8] = (n22 * n11 - n21 * n12) * detInv;
}

/** Matrix4.invert; false when it has none */
function invert(te: Float64Array, me: ArrayLike<number>): boolean {
  const n11 = me[0], n21 = me[1], n31 = me[2], n41 = me[3], n12 = me[4], n22 = me[5], n32 = me[6], n42 = me[7];
  const n13 = me[8], n23 = me[9], n33 = me[10], n43 = me[11], n14 = me[12], n24 = me[13], n34 = me[14], n44 = me[15];
  const t11 = n23 * n34 * n42 - n24 * n33 * n42 + n24 * n32 * n43 - n22 * n34 * n43 - n23 * n32 * n44 + n22 * n33 * n44;
  const t12 = n14 * n33 * n42 - n13 * n34 * n42 - n14 * n32 * n43 + n12 * n34 * n43 + n13 * n32 * n44 - n12 * n33 * n44;
  const t13 = n13 * n24 * n42 - n14 * n23 * n42 + n14 * n22 * n43 - n12 * n24 * n43 - n13 * n22 * n44 + n12 * n23 * n44;
  const t14 = n14 * n23 * n32 - n13 * n24 * n32 - n14 * n22 * n33 + n12 * n24 * n33 + n13 * n22 * n34 - n12 * n23 * n34;
  const det = n11 * t11 + n21 * t12 + n31 * t13 + n41 * t14;
  if (det === 0 || !Number.isFinite(det)) return false;
  const d = 1 / det;
  te[0] = t11 * d;
  te[1] = (n24 * n33 * n41 - n23 * n34 * n41 - n24 * n31 * n43 + n21 * n34 * n43 + n23 * n31 * n44 - n21 * n33 * n44) * d;
  te[2] = (n22 * n34 * n41 - n24 * n32 * n41 + n24 * n31 * n42 - n21 * n34 * n42 - n22 * n31 * n44 + n21 * n32 * n44) * d;
  te[3] = (n23 * n32 * n41 - n22 * n33 * n41 - n23 * n31 * n42 + n21 * n33 * n42 + n22 * n31 * n43 - n21 * n32 * n43) * d;
  te[4] = t12 * d;
  te[5] = (n13 * n34 * n41 - n14 * n33 * n41 + n14 * n31 * n43 - n11 * n34 * n43 - n13 * n31 * n44 + n11 * n33 * n44) * d;
  te[6] = (n14 * n32 * n41 - n12 * n34 * n41 - n14 * n31 * n42 + n11 * n34 * n42 + n12 * n31 * n44 - n11 * n32 * n44) * d;
  te[7] = (n12 * n33 * n41 - n13 * n32 * n41 + n13 * n31 * n42 - n11 * n33 * n42 - n12 * n31 * n43 + n11 * n32 * n43) * d;
  te[8] = t13 * d;
  te[9] = (n14 * n23 * n41 - n13 * n24 * n41 - n14 * n21 * n43 + n11 * n24 * n43 + n13 * n21 * n44 - n11 * n23 * n44) * d;
  te[10] = (n12 * n24 * n41 - n14 * n22 * n41 + n14 * n21 * n42 - n11 * n24 * n42 - n12 * n21 * n44 + n11 * n22 * n44) * d;
  te[11] = (n13 * n22 * n41 - n12 * n23 * n41 - n13 * n21 * n42 + n11 * n23 * n42 + n12 * n21 * n43 - n11 * n22 * n43) * d;
  te[12] = t14 * d;
  te[13] = (n13 * n24 * n31 - n14 * n23 * n31 + n14 * n21 * n33 - n11 * n24 * n33 - n13 * n21 * n34 + n11 * n23 * n34) * d;
  te[14] = (n14 * n22 * n31 - n12 * n24 * n31 - n14 * n21 * n32 + n11 * n24 * n32 + n12 * n21 * n34 - n11 * n22 * n34) * d;
  te[15] = (n12 * n23 * n31 - n13 * n22 * n31 + n13 * n21 * n32 - n11 * n23 * n32 - n12 * n21 * n33 + n11 * n22 * n33) * d;
  return true;
}

const isIdentity = (m: ArrayLike<number>): boolean => {
  for (let k = 0; k < 16; k++) if (m[k] !== (k % 5 === 0 ? 1 : 0)) return false;
  return true;
};

/** the colour a material's name carries: op_<finish>_<rrggbb>..., gl_<rrggbb>..., cg_<rrggbb>... (the hex read as
 *  src/gen/landmark.ts parseLook reads it). null: it has none (mu_<tile>, or a name not in one of those forms) */
function nameColour(name: string): [number, number, number] | null {
  const p = name.split('_');
  const h = p[0] === 'op' ? p[2] : p[0] === 'gl' || p[0] === 'cg' ? p[1] : undefined;
  const v = h ? parseInt(h, 16) : NaN;
  return Number.isNaN(v) ? null : [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

const q127 = (v: number): number => { const r = Math.round(v * 127); return r > 127 ? 127 : r < -127 ? -127 : r || 0; };

/** read a landmark-form GLB. Throws (with a clear message) on what src/gen/landmark.ts throws on. Primitives that are
 *  points or lines are left out. */
export function readModel(glb: ArrayBuffer): ModelFile {
  return glbRs ? readModelRs(glb, glbRs) : readModelTs(glb);
}

/** readModel in TypeScript */
export function readModelTs(glb: ArrayBuffer): ModelFile {
  const head = new DataView(glb);
  if (glb.byteLength < 20 || head.getUint32(0, true) !== 0x46546c67 || head.getUint32(4, true) !== 2) throw new Error('not a glTF 2 binary');
  const jsonLen = head.getUint32(12, true);
  if (head.getUint32(16, true) !== 0x4e4f534a) throw new Error('glTF: the first chunk is not JSON');
  if (20 + jsonLen > glb.byteLength) throw new Error('glTF: the file is cut short');
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, jsonLen))) as Gltf;
  const binAt = 20 + jsonLen + 8;
  if (binAt > glb.byteLength || head.getUint32(20 + jsonLen + 4, true) !== 0x004e4942) throw new Error('glTF: no binary chunk');
  for (const e of json.extensionsRequired ?? []) if (e !== INSTANCING) throw new Error(`glTF: extension ${e} is not read here`);
  if ((json.buffers?.length ?? 0) > 1) throw new Error('glTF: more than one buffer');
  const nodes = json.nodes ?? [], meshes = json.meshes ?? [], accessors = json.accessors ?? [], views = json.bufferViews ?? [];

  /** an accessor's values as a typed array over the file (no copy) */
  const read = (i: number, type: string, float: boolean): Float32Array | Uint8Array | Uint16Array | Uint32Array => {
    const a = accessors[i];
    if (!a || a.sparse || a.bufferView === undefined || a.type !== type) throw new Error(`glTF: accessor ${i} is not a plain ${type}`);
    const v = views[a.bufferView], size = type === 'SCALAR' ? 1 : type === 'VEC2' ? 2 : type === 'VEC3' ? 3 : 4;
    if (!v) throw new Error(`glTF: accessor ${i} has no buffer view`);
    const bytes = a.componentType === 5126 || a.componentType === 5125 ? 4 : a.componentType === 5123 ? 2 : 1;
    if (float !== (a.componentType === 5126) || (!float && ![5121, 5123, 5125].includes(a.componentType))) throw new Error(`glTF: accessor ${i} has component type ${a.componentType}`);
    if (v.byteStride && v.byteStride !== size * bytes) throw new Error(`glTF: accessor ${i} is interleaved`);
    const at = binAt + (v.byteOffset ?? 0) + (a.byteOffset ?? 0), n = a.count * size;
    if (at % bytes) throw new Error(`glTF: accessor ${i} is not aligned`);
    if (at + n * bytes > glb.byteLength) throw new Error(`glTF: accessor ${i} runs past the end of the file`);
    return a.componentType === 5126 ? new Float32Array(glb, at, n) : a.componentType === 5125 ? new Uint32Array(glb, at, n)
      : a.componentType === 5123 ? new Uint16Array(glb, at, n) : new Uint8Array(glb, at, n);
  };

  const objects: ModelObject[] = [], empties: ModelFile['empties'] = [];
  const named = new Map<string, number>();
  const local = new Float64Array(16), nm = new Float64Array(9);

  const object = (ni: number, nd: GNode, md: { name?: string; primitives: GPrimitive[] }, world: Float64Array, path: string[]): ModelObject => {
    for (const p of md.primitives) if (p.mode === 5 || p.mode === 6) throw new Error(`glTF: mesh ${nd.mesh} has a triangle strip or fan`);
    const drawn = md.primitives.filter((p) => p.mode === undefined || p.mode === 4);          // points and lines are not meshes
    const attrs = nd.extensions?.[INSTANCING]?.attributes;
    const instanced = !!attrs && Object.keys(attrs).length > 0 && drawn.length === md.primitives.length;
    // sizes, and the box of the texture coordinates
    let nv = 0, ni3 = 0;
    const box: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
    let textured = false;
    for (const p of drawn) {
      if (p.attributes.NORMAL === undefined) throw new Error('glTF: a primitive has no normals');
      const n = accessors[p.attributes.POSITION]?.count ?? 0;
      nv += n;
      ni3 += Math.floor((p.indices !== undefined ? accessors[p.indices]?.count ?? 0 : n) / 3) * 3;
      if (p.attributes.TEXCOORD_0 === undefined) continue;
      const t = read(p.attributes.TEXCOORD_0, 'VEC2', true);
      if (t.length !== n * 2) throw new Error('glTF: positions and texture coordinates differ in count');
      textured = textured || n > 0;
      for (let i = 0; i < t.length; i += 2) {
        if (t[i] < box[0]) box[0] = t[i]; if (t[i] > box[2]) box[2] = t[i];
        if (t[i + 1] < box[1]) box[1] = t[i + 1]; if (t[i + 1] > box[3]) box[3] = t[i + 1];
      }
    }
    const uvBox = textured && box[0] <= box[2] && box[1] <= box[3] ? box : null;
    if (uvBox) { if (uvBox[2] - uvBox[0] < 1e-6) uvBox[2] = uvBox[0] + 1e-6; if (uvBox[3] - uvBox[1] < 1e-6) uvBox[3] = uvBox[1] + 1e-6; }
    const pos = new Float32Array(nv * 3), nrm = new Int8Array(nv * 3), col = new Uint8Array(nv * 4), pm = new Uint8Array(nv * 2);
    const uv = uvBox ? new Uint16Array(nv * 2) : null, idx = new Uint32Array(ni3);
    const mats: string[] = [];
    const e = instanced ? null : world;
    if (e) normalMatrix(nm, e);
    let v0 = 0, i0 = 0;
    for (const p of drawn) {
      const P = read(p.attributes.POSITION, 'VEC3', true), N = read(p.attributes.NORMAL, 'VEC3', true), n = P.length / 3;
      if (N.length !== P.length) throw new Error('glTF: positions and normals differ in count');
      const mat = (p.material !== undefined ? json.materials?.[p.material]?.name : undefined) ?? '';
      let slot = mats.indexOf(mat);
      if (slot < 0) { slot = mats.length; mats.push(mat); }
      if (slot > 255) throw new Error(`glTF: node ${ni} (${nd.name ?? ''}) has more than 256 materials`);
      const rgb = nameColour(mat) ?? [255, 255, 255];
      for (let i = 0; i < n; i++) {
        let px = P[i * 3], py = P[i * 3 + 1], pz = P[i * 3 + 2];
        let nx = N[i * 3], ny = N[i * 3 + 1], nz = N[i * 3 + 2];
        if (e) {
          // (step for step what buildLandmark does to a part's vertices)
          const w = 1 / (e[3] * px + e[7] * py + e[11] * pz + e[15]);
          const tx = f32((e[0] * px + e[4] * py + e[8] * pz + e[12]) * w), ty = f32((e[1] * px + e[5] * py + e[9] * pz + e[13]) * w);
          pz = f32((e[2] * px + e[6] * py + e[10] * pz + e[14]) * w); px = tx; py = ty;
          const mx = nm[0] * nx + nm[3] * ny + nm[6] * nz, my = nm[1] * nx + nm[4] * ny + nm[7] * nz, mz = nm[2] * nx + nm[5] * ny + nm[8] * nz;
          const inv = 1 / (Math.sqrt(mx * mx + my * my + mz * mz) || 1);
          nx = f32(mx * inv); ny = f32(my * inv); nz = f32(mz * inv);
        }
        const o = v0 + i;
        pos[o * 3] = px; pos[o * 3 + 1] = py; pos[o * 3 + 2] = pz;
        nrm[o * 3] = q127(nx); nrm[o * 3 + 1] = q127(ny); nrm[o * 3 + 2] = q127(nz);
        col[o * 4] = rgb[0]; col[o * 4 + 1] = rgb[1]; col[o * 4 + 2] = rgb[2]; col[o * 4 + 3] = 255;
        pm[o * 2] = slot;
      }
      if (uv && uvBox && p.attributes.TEXCOORD_0 !== undefined) {
        const T = read(p.attributes.TEXCOORD_0, 'VEC2', true);
        const ku = 65535 / (uvBox[2] - uvBox[0]), kv = 65535 / (uvBox[3] - uvBox[1]);
        for (let i = 0; i < n; i++) {
          uv[(v0 + i) * 2] = Math.min(65535, Math.max(0, Math.round((T[i * 2] - uvBox[0]) * ku))) || 0;
          uv[(v0 + i) * 2 + 1] = Math.min(65535, Math.max(0, Math.round((T[i * 2 + 1] - uvBox[1]) * kv))) || 0;
        }
      }
      const I = p.indices !== undefined ? read(p.indices, 'SCALAR', false) : null;
      const corners = Math.floor((I ? I.length : n) / 3) * 3;
      for (let k = 0; k < corners; k++) {
        const s = I ? I[k] : k;
        if (s >= n) throw new Error(`glTF: mesh ${nd.mesh} has an index past its vertices`);
        idx[i0 + k] = v0 + s;
      }
      v0 += n; i0 += corners;
    }
    let inst: ModelObject['inst'] = null;
    if (instanced && attrs) {
      const copy = (key: string, type: string) => (attrs[key] !== undefined ? new Float32Array(read(attrs[key], type, true)) : null);
      inst = { t: copy('TRANSLATION', 'VEC3'), r: copy('ROTATION', 'VEC4'), s: copy('SCALE', 'VEC3'), count: accessors[attrs[Object.keys(attrs)[0]]]?.count ?? 0 };
    }
    const raw = nd.name ?? '', seen = (named.get(raw) ?? 0) + 1;
    named.set(raw, seen);
    const t = nd.translation, r = nd.rotation, s = nd.scale;
    return {
      name: seen > 1 ? `${raw} #${seen}` : raw, meshName: md.name ?? '', path, mesh: { pos, nrm, col, pm, uv, idx }, nSrc: ni3 / 3, mats, uvBox,
      trs: { t: t ? [t[0], t[1], t[2]] : [0, 0, 0], r: r ? [r[0], r[1], r[2], r[3]] : [0, 0, 0, 1], s: s ? [s[0], s[1], s[2]] : [1, 1, 1] },
      world: Array.from(world), inst,
    };
  };

  const walk = (ni: number, parent: Float64Array, path: string[]): void => {
    const nd = nodes[ni];
    if (!nd) throw new Error(`glTF: no node ${ni}`);
    if (nd.matrix) throw new Error(`glTF: node ${ni} has a matrix (translation, rotation and scale are read)`);
    compose(local, nd.translation, nd.rotation, nd.scale);
    const world = new Float64Array(16);
    multiply(world, parent, local);
    const md = nd.mesh !== undefined ? meshes[nd.mesh] : undefined;
    if (md) objects.push(object(ni, nd, md, world, path));
    else empties.push({ name: nd.name ?? '', parent: path.length ? path[0] : null });
    if (nd.children?.length) {
      const below = [nd.name ?? '', ...path];
      for (const c of nd.children) walk(c, world, below);
    }
  };
  const root = new Float64Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  for (const ni of json.scenes?.[json.scene ?? 0]?.nodes ?? []) walk(ni, root, []);
  return { objects, empties, bytes: glb.byteLength };
}

// ---------------------------------------------------------------------------------------------------- the overlay

const srgbToLinear = (c: number): number => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };

/** a material for a look's name: its colour (linear) and, where an op_ name says them, its roughness and metalness */
function materialOf(name: string): GMaterial {
  const rgb = nameColour(name) ?? [255, 255, 255];
  let rough = 0.8, metal = 0;
  const p = name.split('_');
  if (p[0] === 'op') for (const t of p.slice(3)) {
    const v = Number(t.slice(1)) / 100;
    if (!Number.isFinite(v) || t.length < 2) continue;
    if (t[0] === 'r') rough = Math.min(1, Math.max(0, v)); else if (t[0] === 'm') metal = Math.min(1, Math.max(0, v));
  }
  return { doubleSided: true, name, pbrMetallicRoughness: { baseColorFactor: [srgbToLinear(rgb[0]), srgbToLinear(rgb[1]), srgbToLinear(rgb[2]), 1], metallicFactor: metal, roughnessFactor: rough } };
}

/**
 * A GLB in landmark form that holds only `objects`, each a ROOT node with its own `trs` and `extras.parent`, its mesh
 * written in the node's LOCAL axes: positions = inverse(world) x the model-frame positions (for an instanced object,
 * the mesh as it is), normals through the inverse's normal matrix, normalised float32. One primitive per material
 * slot in use, indexed (Uint32, or Uint16 when the primitive has fewer than 65536 vertices), vertices welded when
 * position bits, normal, uv and slot are all equal, unreferenced vertices dropped; TEXCOORD_0 (float32, through uvBox)
 * for every primitive of an object that has texture coordinates; EXT_mesh_gpu_instancing from `inst`, listed in
 * extensionsUsed when some object has it (as Blender's exporter lists it: not in extensionsRequired). One material per
 * distinct name. An object with no triangles is written as a node with no mesh.
 */
export function writeOverlay(objects: readonly OverlayObject[]): ArrayBuffer {
  return glbRs ? writeOverlayRs(objects, glbRs) : writeOverlayTs(objects);
}

/** writeOverlay in TypeScript */
export function writeOverlayTs(objects: readonly OverlayObject[]): ArrayBuffer {
  const gNodes: GNode[] = [], gMeshes: { name?: string; primitives: GPrimitive[] }[] = [], gMats: GMaterial[] = [], gAcc: GAccessor[] = [], gViews: GView[] = [];
  const chunks: Uint8Array[] = [];
  let size = 0;
  /** an accessor over `data` (kept: not copied until the file is put together), each on a 4-byte boundary */
  const accessor = (data: Float32Array | Uint16Array | Uint32Array, type: 'SCALAR' | 'VEC2' | 'VEC3' | 'VEC4', target?: number, box?: { min: number[]; max: number[] }): number => {
    const bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    const per = type === 'SCALAR' ? 1 : type === 'VEC2' ? 2 : type === 'VEC3' ? 3 : 4;
    gViews.push({ buffer: 0, byteLength: bytes.length, byteOffset: size, ...(target ? { target } : {}) });
    chunks.push(bytes);
    size += bytes.length;
    if (size % 4) { const pad = 4 - (size % 4); chunks.push(new Uint8Array(pad)); size += pad; }
    gAcc.push({ bufferView: gViews.length - 1, componentType: data instanceof Float32Array ? 5126 : data instanceof Uint16Array ? 5123 : 5125, count: data.length / per,
      ...(box ? { max: box.max, min: box.min } : {}), type });
    return gAcc.length - 1;
  };
  /** an accessor over an index list or instances' values: one written before with the same values is used again (as
   *  Blender's exporter does: the models are full of quads and boxes whose lists are alike, and the parts of one
   *  instanced object share their places) */
  const lists = new Map<number, { bits: Uint16Array | Uint32Array; type: string; at: number }[]>();
  const shared = (data: Float32Array | Uint16Array | Uint32Array, type: 'SCALAR' | 'VEC3' | 'VEC4', target?: number): number => {
    const bits = data instanceof Float32Array ? new Uint32Array(data.buffer, data.byteOffset, data.length) : data;
    let h = bits.length * (bits.BYTES_PER_ELEMENT + (data instanceof Float32Array ? 8 : 0));
    for (let i = 0; i < bits.length; i++) h = (Math.imul(h, 31) + bits[i]) | 0;
    const alike = lists.get(h) ?? [];
    for (const l of alike) {
      if (l.bits.length !== bits.length || l.bits.BYTES_PER_ELEMENT !== bits.BYTES_PER_ELEMENT || l.type !== type) continue;
      let i = 0;
      while (i < bits.length && l.bits[i] === bits[i]) i++;
      if (i === bits.length) return l.at;
    }
    const at = accessor(data, type, target);
    alike.push({ bits, type, at });
    lists.set(h, alike);
    return at;
  };
  const matIndex = new Map<string, number>();
  const material = (name: string): number => {
    let i = matIndex.get(name);
    if (i === undefined) { i = gMats.length; gMats.push(materialOf(name)); matIndex.set(name, i); }
    return i;
  };
  let anyInst = false;
  const inv = new Float64Array(16);

  for (const o of objects) {
    const m = o.mesh, nv = m.pos.length / 3, nt = Math.floor(m.idx.length / 3);
    const own = !!o.inst || isIdentity(o.world);                     // nothing to undo: the mesh is in the node's axes already
    if (!own && !invert(inv, o.world)) throw new Error(`model: ${o.name} cannot be written: its place (world matrix) has no inverse`);
    const uvBox = m.uv ? o.uvBox : null, uv = m.uv;
    const bits = new Uint32Array(m.pos.buffer, m.pos.byteOffset, m.pos.length);
    // the triangles of each slot (a triangle's: its first corner's), in the order they come
    const first = new Int32Array(257);
    for (let t = 0; t < nt; t++) {
      const v = m.idx[t * 3];
      if (v >= nv || m.idx[t * 3 + 1] >= nv || m.idx[t * 3 + 2] >= nv) throw new Error(`model: ${o.name} has a triangle past its vertices`);
      first[m.pm[v * 2] + 1]++;
    }
    for (let s = 0; s < 256; s++) first[s + 1] += first[s];
    const bySlot = new Int32Array(nt), fill = first.slice(0, 256);
    for (let t = 0; t < nt; t++) bySlot[fill[m.pm[m.idx[t * 3] * 2]]++] = t;
    const primitives: GPrimitive[] = [];
    // (a vertex seen in the slot in hand: where it went)
    const seenIn = new Int32Array(nv).fill(-1), wentTo = new Int32Array(nv);
    for (let slot = 0; slot < 256; slot++) {
      const tris = first[slot + 1] - first[slot];
      if (!tris) continue;
      const corners = tris * 3;
      let cap = 16;
      while (cap < corners * 2) cap *= 2;
      const table = new Int32Array(cap), mask = cap - 1;             // an output vertex + 1 by the hash of what it carries
      const src = new Int32Array(corners);                           // each output vertex's source vertex
      const P = new Float32Array(corners * 3), N = new Float32Array(corners * 3), T = uvBox ? new Float32Array(corners * 2) : null;
      const I = new Uint32Array(corners);
      let n = 0, k = 0;
      for (let q = first[slot]; q < first[slot + 1]; q++) {
        const t = bySlot[q];
        for (let c = 0; c < 3; c++) {
          const v = m.idx[t * 3 + c];
          if (seenIn[v] === slot) { I[k++] = wentTo[v]; continue; }
          const b0 = bits[v * 3], b1 = bits[v * 3 + 1], b2 = bits[v * 3 + 2];
          const nq = (m.nrm[v * 3] & 255) | ((m.nrm[v * 3 + 1] & 255) << 8) | ((m.nrm[v * 3 + 2] & 255) << 16);
          const uq = uv ? uv[v * 2] | (uv[v * 2 + 1] << 16) : 0;
          let h = Math.imul(b0, 0x9e3779b1) ^ Math.imul(b1, 0x85ebca6b) ^ Math.imul(b2, 0xc2b2ae35) ^ Math.imul(nq, 0x27d4eb2f) ^ Math.imul(uq, 0x165667b1);
          h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12;
          let at = h & mask, found = -1;
          for (;;) {
            const e = table[at];
            if (!e) break;
            const w = src[e - 1];
            if (bits[w * 3] === b0 && bits[w * 3 + 1] === b1 && bits[w * 3 + 2] === b2
              && m.nrm[w * 3] === m.nrm[v * 3] && m.nrm[w * 3 + 1] === m.nrm[v * 3 + 1] && m.nrm[w * 3 + 2] === m.nrm[v * 3 + 2]
              && (!uv || (uv[w * 2] === uv[v * 2] && uv[w * 2 + 1] === uv[v * 2 + 1]))) { found = e - 1; break; }
            at = (at + 1) & mask;
          }
          if (found < 0) {
            found = n++;
            table[at] = found + 1;
            src[found] = v;
            // its place and normal in the node's own axes
            const px = m.pos[v * 3], py = m.pos[v * 3 + 1], pz = m.pos[v * 3 + 2];
            let nx = m.nrm[v * 3], ny = m.nrm[v * 3 + 1], nz = m.nrm[v * 3 + 2];
            if (own) { P[found * 3] = px; P[found * 3 + 1] = py; P[found * 3 + 2] = pz; }
            else {
              P[found * 3] = inv[0] * px + inv[4] * py + inv[8] * pz + inv[12];
              P[found * 3 + 1] = inv[1] * px + inv[5] * py + inv[9] * pz + inv[13];
              P[found * 3 + 2] = inv[2] * px + inv[6] * py + inv[10] * pz + inv[14];
              // (the normal matrix of the inverse is the world's upper 3 x 3, transposed)
              const w = o.world, mx = w[0] * nx + w[1] * ny + w[2] * nz, my = w[4] * nx + w[5] * ny + w[6] * nz, mz = w[8] * nx + w[9] * ny + w[10] * nz;
              nx = mx; ny = my; nz = mz;
            }
            const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
            if (len > 0) { N[found * 3] = nx / len; N[found * 3 + 1] = ny / len; N[found * 3 + 2] = nz / len; }
            else N[found * 3 + 1] = 1;                               // (no direction given: up, so the file stays valid)
            if (T && uv && uvBox) {
              T[found * 2] = uvBox[0] + (uv[v * 2] / 65535) * (uvBox[2] - uvBox[0]);
              T[found * 2 + 1] = uvBox[1] + (uv[v * 2 + 1] / 65535) * (uvBox[3] - uvBox[1]);
            }
          }
          seenIn[v] = slot; wentTo[v] = found;
          I[k++] = found;
        }
      }
      const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < n * 3; i++) { const q = i % 3, x = P[i]; if (x < min[q]) min[q] = x; if (x > max[q]) max[q] = x; }
      const attributes: Record<string, number> = { POSITION: accessor(P.subarray(0, n * 3), 'VEC3', 34962, { min, max }), NORMAL: accessor(N.subarray(0, n * 3), 'VEC3', 34962) };
      if (T) attributes.TEXCOORD_0 = accessor(T.subarray(0, n * 2), 'VEC2', 34962);
      const name = o.mats[slot] ?? '';
      primitives.push({ attributes, indices: shared(n < 65536 ? new Uint16Array(I) : I, 'SCALAR', 34963), ...(name ? { material: material(name) } : {}) });
    }
    const node: GNode = { name: o.name };
    if (primitives.length) {
      gMeshes.push({ ...(o.meshName ? { name: o.meshName } : {}), primitives });
      node.mesh = gMeshes.length - 1;
      if (o.inst) {
        const attributes: Record<string, number> = {};
        const add = (key: string, a: Float32Array | null, per: number, type: 'VEC3' | 'VEC4') => {
          if (!a) return;
          if (a.length !== o.inst!.count * per) throw new Error(`model: ${o.name}: its instances' ${key.toLowerCase()} is not ${o.inst!.count} long`);
          attributes[key] = shared(a, type);
        };
        add('TRANSLATION', o.inst.t, 3, 'VEC3'); add('ROTATION', o.inst.r, 4, 'VEC4'); add('SCALE', o.inst.s, 3, 'VEC3');
        if (Object.keys(attributes).length) { node.extensions = { [INSTANCING]: { attributes } }; anyInst = true; }
      }
    }
    const { t, r, s } = o.trs;
    if (t[0] !== 0 || t[1] !== 0 || t[2] !== 0) node.translation = [t[0], t[1], t[2]];
    if (r[0] !== 0 || r[1] !== 0 || r[2] !== 0 || r[3] !== 1) node.rotation = [r[0], r[1], r[2], r[3]];
    if (s[0] !== 1 || s[1] !== 1 || s[2] !== 1) node.scale = [s[0], s[1], s[2]];
    node.extras = { parent: o.parent };
    gNodes.push(node);
  }

  // (a file with nothing in it, deletions alone, still has its binary chunk, which the readers ask for)
  if (!size) { chunks.push(new Uint8Array(4)); size = 4; }
  const json: Gltf = { asset: { generator: 'Accra Flight model editor (src/editor/model/glb.ts)', version: '2.0' } };
  if (anyInst) json.extensionsUsed = [INSTANCING];
  json.scene = 0;
  json.scenes = [gNodes.length ? { name: 'Scene', nodes: gNodes.map((_, i) => i) } : { name: 'Scene' }];
  if (gNodes.length) json.nodes = gNodes;
  if (gMats.length) json.materials = gMats;
  if (gMeshes.length) json.meshes = gMeshes;
  if (gAcc.length) { json.accessors = gAcc; json.bufferViews = gViews; }
  json.buffers = [{ byteLength: size }];
  // the file: its head, the JSON (padded with spaces) and the binary chunk (each accessor on a 4-byte boundary)
  const text = new TextEncoder().encode(JSON.stringify(json)), jsonLen = Math.ceil(text.length / 4) * 4;
  const out = new Uint8Array(12 + 8 + jsonLen + 8 + size), dv = new DataView(out.buffer);
  dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, out.length, true);
  dv.setUint32(12, jsonLen, true); dv.setUint32(16, 0x4e4f534a, true);
  out.set(text, 20);
  out.fill(0x20, 20 + text.length, 20 + jsonLen);
  dv.setUint32(20 + jsonLen, size, true); dv.setUint32(24 + jsonLen, 0x004e4942, true);
  let at = 28 + jsonLen;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out.buffer;
}

// ---------------------------------------------------------------------------------------------------- in Rust

/** what this reads of accra-model (src/wasm/model/accra_model.js) */
interface ReadObjectRs {
  err(): number; take_pos(): Float32Array; take_nrm(): Int8Array; take_col(): Uint8Array; take_pm(): Uint8Array;
  take_uv(): Uint16Array | undefined; take_idx(): Uint32Array; take_uv_box(): Float64Array | undefined; free(): void;
}
interface OverlayRs {
  add(pos: Float32Array, nrm: Int8Array, uv: Uint16Array | null, pm: Uint8Array, idx: Uint32Array, world: Float64Array, inst: boolean, uvBox: Float64Array | null): Int32Array;
  instances(t: Float32Array | null, r: Float32Array | null, s: Float32Array | null): Int32Array;
  bin_size(): number; accessors(): Float64Array; file(json: Uint8Array): Uint8Array; free(): void;
}
interface GlbRs {
  GlbFile: new (bytes: Uint8Array) => { object(world: Float64Array, instanced: boolean, prims: Int32Array): ReadObjectRs; free(): void };
  Overlay: new () => OverlayRs;
  trs_of(m: Float64Array): Float64Array;
  worlds(trs: Float64Array, parent: Int32Array): Float64Array;
  /** the model in hand set where the game sets it (place.rs; src/editor/model/placing.ts) */
  place(pos: Float32Array, nrm: Int8Array, pm: Uint8Array, idx: Uint32Array, uv: Uint16Array | null, uvBox: Float64Array | null, kinds: Uint8Array,
    ax: number, az: number, oy: number, lift: Float64Array | null): { take_pos(): Float32Array; take_uv(): Float32Array; free(): void };
  thatch_uv(pos: Float32Array, nrm: Int8Array, pm: Uint8Array, idx: Uint32Array, uv: Uint16Array, uvBox: Float64Array, kinds: Uint8Array):
    { take_uv(): Uint16Array; take_box(): Float64Array; free(): void } | undefined;
}
/** accra-model once loaded (glbRsReady), whichever of the two reads and writes the files */
let model: GlbRs | null = null;
export function modelRs(): GlbRs {
  if (!model) throw new Error('the model editor\'s wasm (accra-model) is not loaded');
  return model;
}
let glbRs: GlbRs | null = null;
let glbLoading: Promise<void> | null = null;
/** ?glb=ts: the TypeScript reads and writes (the A/B) */
const GLB_TS = typeof location !== 'undefined' && new URLSearchParams(location.search).get('glb') === 'ts';

/** accra-model loaded (made once; until then, or if it fails, the TypeScript reads and writes, to the same bits).
 *  `wasm`: the module's bytes, where it cannot be fetched (Node) */
export function glbRsReady(wasm?: BufferSource): Promise<void> {
  return (glbLoading ??= (async () => {
    try {
      const C = await import('../../wasm/model/accra_model.js');
      await C.default(wasm ? { module_or_path: wasm } : undefined);
      model = C as unknown as GlbRs;
      if (!GLB_TS) glbRs = model;
    } catch (e) {
      console.warn(`accra-model: the model's files read and written by the TypeScript (${e instanceof Error ? e.message : String(e)})`);
    }
  })());
}
/** which reads and writes now: 'rs' or 'ts' */
export const glbBy = (): 'rs' | 'ts' => (glbRs ? 'rs' : 'ts');
// (the editor's pages start it as this is imported; Node's tools call it with the bytes)
if (typeof window !== 'undefined') void glbRsReady();

const PRIM = 9;
const ACC = 13;
const TYPES = ['', 'SCALAR', 'VEC2', 'VEC3', 'VEC4'] as const;

/** readModel with the loops in accra-model: the same checks, in the same words, then the numbers */
function readModelRs(glb: ArrayBuffer, R: GlbRs): ModelFile {
  const head = new DataView(glb);
  if (glb.byteLength < 20 || head.getUint32(0, true) !== 0x46546c67 || head.getUint32(4, true) !== 2) throw new Error('not a glTF 2 binary');
  const jsonLen = head.getUint32(12, true);
  if (head.getUint32(16, true) !== 0x4e4f534a) throw new Error('glTF: the first chunk is not JSON');
  if (20 + jsonLen > glb.byteLength) throw new Error('glTF: the file is cut short');
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, jsonLen))) as Gltf;
  const binAt = 20 + jsonLen + 8;
  if (binAt > glb.byteLength || head.getUint32(20 + jsonLen + 4, true) !== 0x004e4942) throw new Error('glTF: no binary chunk');
  for (const e of json.extensionsRequired ?? []) if (e !== INSTANCING) throw new Error(`glTF: extension ${e} is not read here`);
  if ((json.buffers?.length ?? 0) > 1) throw new Error('glTF: more than one buffer');
  const nodes = json.nodes ?? [], meshes = json.meshes ?? [], accessors = json.accessors ?? [], views = json.bufferViews ?? [];

  /** an accessor checked as readModelTs's `read` checks it: its byte offset in the file and its element count */
  const where = (i: number, type: string, float: boolean): { at: number; n: number; bytes: number } => {
    const a = accessors[i];
    if (!a || a.sparse || a.bufferView === undefined || a.type !== type) throw new Error(`glTF: accessor ${i} is not a plain ${type}`);
    const v = views[a.bufferView], size = type === 'SCALAR' ? 1 : type === 'VEC2' ? 2 : type === 'VEC3' ? 3 : 4;
    if (!v) throw new Error(`glTF: accessor ${i} has no buffer view`);
    const bytes = a.componentType === 5126 || a.componentType === 5125 ? 4 : a.componentType === 5123 ? 2 : 1;
    if (float !== (a.componentType === 5126) || (!float && ![5121, 5123, 5125].includes(a.componentType))) throw new Error(`glTF: accessor ${i} has component type ${a.componentType}`);
    if (v.byteStride && v.byteStride !== size * bytes) throw new Error(`glTF: accessor ${i} is interleaved`);
    const at = binAt + (v.byteOffset ?? 0) + (a.byteOffset ?? 0), n = a.count * size;
    if (at % bytes) throw new Error(`glTF: accessor ${i} is not aligned`);
    if (at + n * bytes > glb.byteLength) throw new Error(`glTF: accessor ${i} runs past the end of the file`);
    return { at, n, bytes };
  };

  // the walk (depth first, as readModelTs's), then every node's world matrix in one call
  const order: { ni: number; nd: GNode; parent: number; path: string[] }[] = [];
  const walk = (ni: number, parent: number, path: string[]): void => {
    const nd = nodes[ni];
    if (!nd) throw new Error(`glTF: no node ${ni}`);
    // (placed by a matrix, as Sketchfab's files are: read as the translation, rotation and scale it is)
    if (nd.matrix) {
      const p = [...R.trs_of(new Float64Array(nd.matrix))];
      if (!p.length) throw new Error(`glTF: node ${ni} is skewed by its matrix (translation, rotation and scale are read)`);
      nd.translation = p.slice(0, 3); nd.rotation = p.slice(3, 7); nd.scale = p.slice(7);
      delete nd.matrix;
    }
    const k = order.length;
    order.push({ ni, nd, parent, path });
    if (nd.children?.length) {
      const below = [nd.name ?? '', ...path];
      for (const c of nd.children) walk(c, k, below);
    }
  };
  for (const ni of json.scenes?.[json.scene ?? 0]?.nodes ?? []) walk(ni, -1, []);
  const trs = new Float64Array(order.length * 10), parents = new Int32Array(order.length);
  order.forEach(({ nd, parent }, k) => {
    const t = nd.translation, r = nd.rotation, s = nd.scale, o = k * 10;
    trs[o] = t ? t[0] : 0; trs[o + 1] = t ? t[1] : 0; trs[o + 2] = t ? t[2] : 0;
    trs[o + 3] = r ? r[0] : 0; trs[o + 4] = r ? r[1] : 0; trs[o + 5] = r ? r[2] : 0; trs[o + 6] = r ? r[3] : 1;
    trs[o + 7] = s ? s[0] : 1; trs[o + 8] = s ? s[1] : 1; trs[o + 9] = s ? s[2] : 1;
    parents[k] = parent;
  });
  const worlds = R.worlds(trs, parents);

  const objects: ModelObject[] = [], empties: ModelFile['empties'] = [];
  const named = new Map<string, number>();
  const file = new R.GlbFile(new Uint8Array(glb));
  try {
    order.forEach(({ ni, nd, path }, k) => {
      const world = worlds.subarray(k * 16, k * 16 + 16);
      const md = nd.mesh !== undefined ? meshes[nd.mesh] : undefined;
      if (!md) { empties.push({ name: nd.name ?? '', parent: path.length ? path[0] : null }); return; }
      for (const p of md.primitives) if (p.mode === 5 || p.mode === 6) throw new Error(`glTF: mesh ${nd.mesh} has a triangle strip or fan`);
      const drawn = md.primitives.filter((p) => p.mode === undefined || p.mode === 4);
      const attrs = nd.extensions?.[INSTANCING]?.attributes;
      const instanced = !!attrs && Object.keys(attrs).length > 0 && drawn.length === md.primitives.length;
      const prims = new Int32Array(drawn.length * PRIM), mats: string[] = [];
      drawn.forEach((p, j) => {
        if (p.attributes.NORMAL === undefined) throw new Error('glTF: a primitive has no normals');
        const P = where(p.attributes.POSITION, 'VEC3', true), N = where(p.attributes.NORMAL, 'VEC3', true);
        if (N.n !== P.n) throw new Error('glTF: positions and normals differ in count');
        const T = p.attributes.TEXCOORD_0 !== undefined ? where(p.attributes.TEXCOORD_0, 'VEC2', true) : null;
        if (T && T.n !== (P.n / 3) * 2) throw new Error('glTF: positions and texture coordinates differ in count');
        const I = p.indices !== undefined ? where(p.indices, 'SCALAR', false) : null;
        const mat = (p.material !== undefined ? json.materials?.[p.material]?.name : undefined) ?? '';
        let slot = mats.indexOf(mat);
        if (slot < 0) { slot = mats.length; mats.push(mat); }
        if (slot > 255) throw new Error(`glTF: node ${ni} (${nd.name ?? ''}) has more than 256 materials`);
        const rgb = nameColour(mat) ?? [255, 255, 255];
        prims.set([P.at, P.n / 3, N.at, T ? T.at : -1, I ? I.at : -1, I ? I.n : 0, I ? I.bytes : 0, slot, (rgb[0] << 16) | (rgb[1] << 8) | rgb[2]], j * PRIM);
      });
      const out = file.object(world, instanced, prims);
      try {
        if (out.err()) throw new Error(`glTF: mesh ${nd.mesh} has an index past its vertices`);
        const pos = out.take_pos(), nrm = out.take_nrm(), col = out.take_col(), pm = out.take_pm(), uv = out.take_uv() ?? null, idx = out.take_idx();
        const box = out.take_uv_box();
        let inst: ModelObject['inst'] = null;
        if (instanced && attrs) {
          const copy = (key: string, type: string) => {
            if (attrs[key] === undefined) return null;
            const w = where(attrs[key], type, true);
            return new Float32Array(glb.slice(w.at, w.at + w.n * 4));
          };
          inst = { t: copy('TRANSLATION', 'VEC3'), r: copy('ROTATION', 'VEC4'), s: copy('SCALE', 'VEC3'), count: accessors[attrs[Object.keys(attrs)[0]]]?.count ?? 0 };
        }
        const raw = nd.name ?? '', seen = (named.get(raw) ?? 0) + 1;
        named.set(raw, seen);
        const t = nd.translation, r = nd.rotation, s = nd.scale;
        objects.push({
          name: seen > 1 ? `${raw} #${seen}` : raw, meshName: md.name ?? '', path, mesh: { pos, nrm, col, pm, uv, idx }, nSrc: idx.length / 3, mats,
          uvBox: box ? [box[0], box[1], box[2], box[3]] : null,
          trs: { t: t ? [t[0], t[1], t[2]] : [0, 0, 0], r: r ? [r[0], r[1], r[2], r[3]] : [0, 0, 0, 1], s: s ? [s[0], s[1], s[2]] : [1, 1, 1] },
          world: Array.from(world), inst,
        });
      } finally { out.free(); }
    });
  } finally { file.free(); }
  return { objects, empties, bytes: glb.byteLength };
}

/** writeOverlay with the loops in accra-model: the JSON as writeOverlayTs writes it, around its numbers */
function writeOverlayRs(objects: readonly OverlayObject[], R: GlbRs): ArrayBuffer {
  const gNodes: GNode[] = [], gMeshes: { name?: string; primitives: GPrimitive[] }[] = [], gMats: GMaterial[] = [];
  const matIndex = new Map<string, number>();
  const material = (name: string): number => {
    let i = matIndex.get(name);
    if (i === undefined) { i = gMats.length; gMats.push(materialOf(name)); matIndex.set(name, i); }
    return i;
  };
  let anyInst = false;
  const ov = new R.Overlay();
  try {
    for (const o of objects) {
      const m = o.mesh;
      const got = ov.add(m.pos, m.nrm, m.uv, m.pm, m.idx, new Float64Array(o.world), !!o.inst, m.uv && o.uvBox ? new Float64Array(o.uvBox) : null);
      if (got[0] === 1) throw new Error(`model: ${o.name} cannot be written: its place (world matrix) has no inverse`);
      if (got[0] === 2) throw new Error(`model: ${o.name} has a triangle past its vertices`);
      const primitives: GPrimitive[] = [];
      for (let k = 1; k < got.length; k += 5) {
        const attributes: Record<string, number> = { POSITION: got[k + 1], NORMAL: got[k + 2] };
        if (got[k + 3] >= 0) attributes.TEXCOORD_0 = got[k + 3];
        const name = o.mats[got[k]] ?? '';
        primitives.push({ attributes, indices: got[k + 4], ...(name ? { material: material(name) } : {}) });
      }
      const node: GNode = { name: o.name };
      if (primitives.length) {
        gMeshes.push({ ...(o.meshName ? { name: o.meshName } : {}), primitives });
        node.mesh = gMeshes.length - 1;
        if (o.inst) {
          const inst = o.inst;
          const check = (key: string, a: Float32Array | null, per: number) => {
            if (a && a.length !== inst.count * per) throw new Error(`model: ${o.name}: its instances' ${key.toLowerCase()} is not ${inst.count} long`);
          };
          check('TRANSLATION', inst.t, 3); check('ROTATION', inst.r, 4); check('SCALE', inst.s, 3);
          const at = ov.instances(inst.t, inst.r, inst.s), attributes: Record<string, number> = {};
          if (at[0] >= 0) attributes.TRANSLATION = at[0];
          if (at[1] >= 0) attributes.ROTATION = at[1];
          if (at[2] >= 0) attributes.SCALE = at[2];
          if (Object.keys(attributes).length) { node.extensions = { [INSTANCING]: { attributes } }; anyInst = true; }
        }
      }
      const { t, r, s } = o.trs;
      if (t[0] !== 0 || t[1] !== 0 || t[2] !== 0) node.translation = [t[0], t[1], t[2]];
      if (r[0] !== 0 || r[1] !== 0 || r[2] !== 0 || r[3] !== 1) node.rotation = [r[0], r[1], r[2], r[3]];
      if (s[0] !== 1 || s[1] !== 1 || s[2] !== 1) node.scale = [s[0], s[1], s[2]];
      node.extras = { parent: o.parent };
      gNodes.push(node);
    }
    const size = ov.bin_size(), a = ov.accessors(), gAcc: GAccessor[] = [], gViews: GView[] = [];
    for (let k = 0; k < a.length; k += ACC) {
      const target = a[k + 2], box = a[k + 6] ? { max: [a[k + 10], a[k + 11], a[k + 12]], min: [a[k + 7], a[k + 8], a[k + 9]] } : null;
      gViews.push({ buffer: 0, byteLength: a[k + 1], byteOffset: a[k], ...(target ? { target } : {}) });
      gAcc.push({ bufferView: gViews.length - 1, componentType: a[k + 3], count: a[k + 4], ...(box ?? {}), type: TYPES[a[k + 5]] });
    }
    const json: Gltf = { asset: { generator: 'Accra Flight model editor (src/editor/model/glb.ts)', version: '2.0' } };
    if (anyInst) json.extensionsUsed = [INSTANCING];
    json.scene = 0;
    json.scenes = [gNodes.length ? { name: 'Scene', nodes: gNodes.map((_, i) => i) } : { name: 'Scene' }];
    if (gNodes.length) json.nodes = gNodes;
    if (gMats.length) json.materials = gMats;
    if (gMeshes.length) json.meshes = gMeshes;
    if (gAcc.length) { json.accessors = gAcc; json.bufferViews = gViews; }
    json.buffers = [{ byteLength: size }];
    return ov.file(new TextEncoder().encode(JSON.stringify(json))).buffer as ArrayBuffer;
  } finally { ov.free(); }
}
