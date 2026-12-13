// The importer's readers (Phase H1; ADR-0017, ADR-0024): a garment's file read into one model, for the Node tool
// (tools/human/wardrobe/import.mjs) and the editor's importer (Phase I) alike.
//
//   - OBJ with its .mtl: our own parser. The vertices are the file's `v` records, so the topology is the file's;
//     polygons are fanned from their first corner; UVs are kept a corner, since a seam gives a vertex several.
//   - glTF 2.0 and GLB: our own reader. Accessors of any component type, normalised or not, with strides; the nodes'
//     transforms applied (a mirroring one turns the winding); KHR_texture_transform applied to the UVs; images kept as
//     bytes. Draco and meshopt compression and sparse accessors are refused with what to do. ADR-0017 named Clay's
//     readModel; it rounds UVs to 16 bits and normals to 8 and stops on what the game's landmarks stop on, so the
//     importer has its own (ADR-0024).
//   - zip: fflate's unzipSync, the copy three ships (three/examples/jsm/libs: three is Clay's, no new dependency). Every member is checked: no absolute path, no `..`, no backslash,
//     a size cap; AppleDouble files and __MACOSX are skipped. Nothing is written to disk.
//   - FBX is refused: convert it with Blender first (W13).
//
// A file is data, never code: it is parsed, nothing in it is run, and an index out of range is an error, not a guess.

import { unzipSync } from 'three/examples/jsm/libs/fflate.module.js';

export type RGB = [number, number, number];

export interface ModelMaterial {
  name: string;
  baseColor: RGB;
  /** texture files by name in the model's `textures` */
  map?: string;
  normalMap?: string;
  roughnessMap?: string;
  roughness?: number;
}

export interface Model {
  format: 'obj' | 'gltf' | 'glb';
  /** 3 a vertex: the file's own vertices (OBJ's `v` records; glTF's per primitive, welded later) */
  pos: Float32Array;
  /** 3 a vertex: glTF's NORMAL, through the nodes' transforms (unit length), where every primitive has one; else
   *  absent (the placed shoes keep a file's own normals: tools/human/wardrobe/shoes/read.mjs) */
  nrm?: Float32Array;
  /** 3 a triangle */
  tri: Uint32Array;
  /** 2 a corner (6 a triangle), or null when the file has none */
  uv: Float32Array | null;
  /** each triangle's material (an index into `materials`) */
  mat: Uint16Array;
  materials: ModelMaterial[];
  /** the file's named parts (OBJ's o and g, glTF's mesh nodes), over the triangles */
  parts: { name: string; first: number; count: number }[];
  /** texture bytes by file name */
  textures: Record<string, Uint8Array>;
  warnings: string[];
  /** the unit the format declares (glTF: metres), or undefined */
  declaredUnit?: number;
}

const decoder = new TextDecoder();
const DEFAULT_COLOUR: RGB = [0.8, 0.8, 0.8];

// ---------------------------------------------------------------- OBJ

/** the .mtl's materials by name */
export function readMtl(text: string): Map<string, ModelMaterial> {
  const out = new Map<string, ModelMaterial>();
  let cur: ModelMaterial | null = null;
  const file = (p: string[]) => p.filter((x) => !x.startsWith('-')).at(-1)?.replace(/\\/g, '/').split('/').at(-1);
  for (const raw of text.split('\n')) {
    const s = raw.trim();
    if (!s || s[0] === '#') continue;
    const p = s.split(/\s+/);
    const key = p[0].toLowerCase();
    if (key === 'newmtl') { cur = { name: p.slice(1).join(' ') || 'default', baseColor: [...DEFAULT_COLOUR] as RGB }; out.set(cur.name, cur); continue; }
    if (!cur) continue;
    if (key === 'kd') { const c = p.slice(1, 4).map(Number); if (c.every(Number.isFinite)) cur.baseColor = c as RGB; }
    else if (key === 'map_kd') cur.map = file(p.slice(1));
    else if (key === 'map_bump' || key === 'bump' || key === 'norm' || key === 'map_kn') cur.normalMap = file(p.slice(1));
    else if (key === 'map_pr' || key === 'map_ns') cur.roughnessMap = file(p.slice(1));
    else if (key === 'pr') cur.roughness = +p[1];
    else if (key === 'ns' && cur.roughness === undefined) { const ns = +p[1]; if (Number.isFinite(ns)) cur.roughness = Math.sqrt(2 / (ns + 2)); }
  }
  return out;
}

/** OBJ text (and its .mtl's, when found) as a model */
export function readObj(text: string, mtl?: (name: string) => string | undefined): Model {
  const pos: number[] = [], vt: number[] = [], tri: number[] = [], cornerUv: number[] = [], mat: number[] = [];
  const parts: Model['parts'] = [];
  const warnings: string[] = [];
  const library = new Map<string, ModelMaterial>();
  const used: ModelMaterial[] = [], usedIndex = new Map<string, number>();
  let anyUv = false, current = -1;
  const useMaterial = (name: string) => {
    if (!usedIndex.has(name)) { usedIndex.set(name, used.length); used.push(library.get(name) ?? { name, baseColor: [...DEFAULT_COLOUR] as RGB }); }
    current = usedIndex.get(name)!;
  };
  const openPart = (name: string) => {
    const last = parts.at(-1);
    if (last) last.count = tri.length / 3 - last.first;
    if (last && last.count === 0) last.name = name;
    else parts.push({ name, first: tri.length / 3, count: 0 });
  };
  const index = (s: string, n: number, what: string, line: number) => {
    const i = parseInt(s, 10);
    if (!Number.isFinite(i) || i === 0) throw new Error(`obj line ${line}: a bad ${what} index ${JSON.stringify(s)}`);
    const k = i < 0 ? n + i : i - 1;
    if (k < 0 || k >= n) throw new Error(`obj line ${line}: ${what} ${i} of ${n}`);
    return k;
  };
  let line = 0;
  for (const raw of text.split('\n')) {
    line++;
    const s = raw.trim();
    if (s === '' || s[0] === '#') continue;
    const p = s.split(/\s+/);
    switch (p[0]) {
      case 'v': {
        const x = +p[1], y = +p[2], z = +p[3];
        if (![x, y, z].every(Number.isFinite)) throw new Error(`obj line ${line}: a vertex that isn't 3 numbers`);
        pos.push(x, y, z);
        break;
      }
      case 'vt': vt.push(+p[1] || 0, +p[2] || 0); break;
      case 'o': case 'g': openPart(p.slice(1).join(' ') || 'default'); break;
      case 'mtllib': {
        const name = p.slice(1).join(' ').replace(/\\/g, '/');
        const t = mtl?.(name);
        if (t === undefined) warnings.push(`the material library ${name} isn't with the model: its materials are plain`);
        else for (const [k, m] of readMtl(t)) library.set(k, m);
        break;
      }
      case 'usemtl': useMaterial(p.slice(1).join(' ') || 'default'); break;
      case 'f': {
        const nv = pos.length / 3, nt = vt.length / 2, c: { v: number; t: number }[] = [];
        for (const corner of p.slice(1)) {
          const [a, b] = corner.split('/');
          c.push({ v: index(a, nv, 'vertex', line), t: b ? index(b, nt, 'texture', line) : -1 });
        }
        if (c.length < 3) throw new Error(`obj line ${line}: a face of ${c.length} corners`);
        if (current < 0) useMaterial('default');
        for (let k = 1; k + 1 < c.length; k++) {
          for (const x of [c[0], c[k], c[k + 1]]) {
            tri.push(x.v);
            if (x.t >= 0) { anyUv = true; cornerUv.push(vt[2 * x.t], vt[2 * x.t + 1]); } else cornerUv.push(0, 0);
          }
          mat.push(current);
        }
        break;
      }
      default: break; // vn, s, l, p: normals are made again; lines and points aren't cloth
    }
  }
  const last = parts.at(-1);
  if (last) last.count = tri.length / 3 - last.first;
  if (!parts.length) parts.push({ name: 'default', first: 0, count: tri.length / 3 });
  return {
    format: 'obj', pos: Float32Array.from(pos), tri: Uint32Array.from(tri), uv: anyUv ? Float32Array.from(cornerUv) : null,
    mat: Uint16Array.from(mat), materials: used, parts: parts.filter((x) => x.count > 0), textures: {}, warnings,
  };
}

// ---------------------------------------------------------------- glTF and GLB

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type M4 = number[];

/** the most numbers an accessor gives (a garment of a million vertices has 3 M positions) */
const ACCESSOR_MAX = 1 << 24;
const COMPONENTS: Record<number, [number, (dv: DataView, o: number) => number, number]> = {
  5120: [1, (dv, o) => dv.getInt8(o), 127], 5121: [1, (dv, o) => dv.getUint8(o), 255],
  5122: [2, (dv, o) => dv.getInt16(o, true), 32767], 5123: [2, (dv, o) => dv.getUint16(o, true), 65535],
  5125: [4, (dv, o) => dv.getUint32(o, true), 4294967295], 5126: [4, (dv, o) => dv.getFloat32(o, true), 1],
};
const WIDTH: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

function mmul(a: M4, b: M4): M4 {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[4 * c + r] += a[4 * k + r] * b[4 * c + k];
  return o;
}
function trs(n: Json): M4 {
  if (Array.isArray(n.matrix) && n.matrix.length === 16) return n.matrix.map(Number);
  const [x, y, z, w] = n.rotation ?? [0, 0, 0, 1], [sx, sy, sz] = n.scale ?? [1, 1, 1], [tx, ty, tz] = n.translation ?? [0, 0, 0];
  return [
    (1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
    2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0,
    tx, ty, tz, 1,
  ];
}
const det3 = (m: M4) => m[0] * (m[5] * m[10] - m[9] * m[6]) - m[4] * (m[1] * m[10] - m[9] * m[2]) + m[8] * (m[1] * m[6] - m[5] * m[2]);

function base64(s: string): Uint8Array {
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}

/** a glTF's JSON with its buffers: `bin` the GLB's binary chunk, `resolve` a URI's bytes (a zip's member) */
export function readGltf(gltf: Json, bin: Uint8Array | null, resolve: (uri: string) => Uint8Array | undefined, format: 'gltf' | 'glb' = 'gltf'): Model {
  const warnings: string[] = [];
  const version = String(gltf.asset?.version ?? '');
  if (!version.startsWith('2')) throw new Error(`glTF ${version || '(no version)'}: only 2.0 is read`);
  for (const ext of gltf.extensionsRequired ?? []) {
    if (ext === 'KHR_texture_transform' || ext === 'KHR_materials_unlit' || ext === 'KHR_mesh_quantization') continue;
    // (an older material model: the shape reads as any, its maps are the caller's to take from the extension's own
    // fields, as the placed shoes' reader does; tools/human/wardrobe/shoes/read.mjs)
    if (ext === 'KHR_materials_pbrSpecularGlossiness') { warnings.push(`${ext}: its diffuse map isn't the material's map here`); continue; }
    if (ext === 'KHR_draco_mesh_compression' || ext === 'EXT_meshopt_compression') throw new Error(`glTF: ${ext} isn't read; decompress the file first (gltf-transform's \`copy\`, or Blender's export without compression)`);
    throw new Error(`glTF: the required extension ${ext} isn't read`);
  }
  const buffers: Uint8Array[] = (gltf.buffers ?? []).map((b: Json, i: number) => {
    if (b.uri === undefined) { if (!bin) throw new Error(`glTF: buffer ${i} has no uri and there is no binary chunk`); return bin; }
    const uri = String(b.uri);
    if (uri.startsWith('data:')) return base64(uri.slice(uri.indexOf(',') + 1));
    const got = resolve(decodeURIComponent(uri));
    if (!got) throw new Error(`glTF: buffer ${uri} isn't with the model`);
    return got;
  });
  const view = (i: number) => {
    const v = gltf.bufferViews?.[i];
    if (!v) throw new Error(`glTF: no buffer view ${i}`);
    const buf = buffers[v.buffer];
    if (!buf) throw new Error(`glTF: no buffer ${v.buffer}`);
    const off = v.byteOffset ?? 0;
    if (off + v.byteLength > buf.byteLength) throw new Error(`glTF: buffer view ${i} runs past its buffer`);
    return { bytes: buf.subarray(off, off + v.byteLength), stride: v.byteStride ?? 0 };
  };
  const accessor = (i: number): { data: Float64Array; width: number; count: number } => {
    const a = gltf.accessors?.[i];
    if (!a) throw new Error(`glTF: no accessor ${i}`);
    if (a.sparse) throw new Error(`glTF: accessor ${i} is sparse, which isn't read`);
    const comp = COMPONENTS[a.componentType], width = WIDTH[a.type];
    if (!comp || !width) throw new Error(`glTF: accessor ${i}'s type ${a.componentType}/${a.type} isn't read`);
    const [size, get, max] = comp;
    // (the count checked before anything is made of it: a file's count is untrusted, and one past its view, or past
    // ACCESSOR_MAX with no view, would allocate without bound; the K4 review)
    const count = a.count;
    if (!Number.isInteger(count) || count < 0 || count * width > ACCESSOR_MAX) throw new Error(`glTF: accessor ${i}'s count ${count} isn't read (at most ${ACCESSOR_MAX / width})`);
    if (a.bufferView === undefined) return { data: new Float64Array(count * width), width, count };
    const { bytes, stride } = view(a.bufferView);
    const step = stride || size * width, off = a.byteOffset ?? 0;
    if (count > 0 && off + (count - 1) * step + size * width > bytes.byteLength) throw new Error(`glTF: accessor ${i} runs past its view`);
    const out = new Float64Array(count * width);
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const norm = a.normalized && a.componentType !== 5126;
    for (let e = 0; e < count; e++) for (let k = 0; k < width; k++) {
      const x = get(dv, off + e * step + k * size);
      out[e * width + k] = norm ? Math.max(x / max, -1) : x;
    }
    return { data: out, width, count };
  };
  // the images, as files
  const textures: Record<string, Uint8Array> = {};
  const imageName: string[] = (gltf.images ?? []).map((im: Json, i: number) => {
    const ext = im.mimeType === 'image/jpeg' ? 'jpg' : im.mimeType === 'image/png' ? 'png' : im.mimeType === 'image/webp' ? 'webp' : '';
    let bytes: Uint8Array | undefined, name = '';
    if (im.bufferView !== undefined) { bytes = view(im.bufferView).bytes.slice(); name = `${(im.name || `image${i}`).replace(/[^\w.-]+/g, '_')}${ext ? `.${ext}` : ''}`; }
    else if (typeof im.uri === 'string' && im.uri.startsWith('data:')) { bytes = base64(im.uri.slice(im.uri.indexOf(',') + 1)); name = `image${i}.${im.uri.includes('jpeg') ? 'jpg' : 'png'}`; }
    else if (typeof im.uri === 'string') { const u = decodeURIComponent(im.uri); bytes = resolve(u); name = u.split('/').at(-1)!; }
    if (!bytes) { warnings.push(`image ${i} isn't with the model`); return ''; }
    if (name in textures && textures[name] !== bytes) name = `${i}_${name}`;
    textures[name] = bytes;
    return name;
  });
  const texFile = (info: Json | undefined) => {
    if (!info) return undefined;
    const src = gltf.textures?.[info.index]?.source;
    return src === undefined ? undefined : imageName[src] || undefined;
  };
  const materials: ModelMaterial[] = (gltf.materials ?? []).map((m: Json, i: number) => {
    const pbr = m.pbrMetallicRoughness ?? {};
    const f = pbr.baseColorFactor ?? [1, 1, 1, 1];
    return {
      name: String(m.name ?? `material${i}`), baseColor: [f[0], f[1], f[2]] as RGB,
      map: texFile(pbr.baseColorTexture), normalMap: texFile(m.normalTexture), roughnessMap: texFile(pbr.metallicRoughnessTexture),
      roughness: pbr.roughnessFactor ?? 1,
    };
  });
  const uvTransform = (m: Json | undefined) => m?.pbrMetallicRoughness?.baseColorTexture?.extensions?.KHR_texture_transform as Json | undefined;
  let noMaterial = -1;
  const pos: number[] = [], tri: number[] = [], uv: number[] = [], mat: number[] = [], parts: Model['parts'] = [], nrm: number[] = [];
  let anyUv = false, allNormals = true;
  const meshNode = (mi: number, M: M4, name: string) => {
    const mesh = gltf.meshes?.[mi];
    if (!mesh) throw new Error(`glTF: no mesh ${mi}`);
    const first = tri.length / 3;
    const flip = det3(M) < 0;
    for (const prim of mesh.primitives ?? []) {
      const mode = prim.mode ?? 4;
      if (mode !== 4 && mode !== 5 && mode !== 6) { warnings.push(`mesh ${name}: a primitive of mode ${mode} (points or lines) left out`); continue; }
      if (prim.attributes?.POSITION === undefined) continue;
      const P = accessor(prim.attributes.POSITION);
      const T = prim.attributes.TEXCOORD_0 !== undefined ? accessor(prim.attributes.TEXCOORD_0) : null;
      if (T && T.count !== P.count) throw new Error(`mesh ${name}: ${T.count} UVs for ${P.count} positions`);
      const base = pos.length / 3;
      for (let v = 0; v < P.count; v++) {
        const x = P.data[3 * v], y = P.data[3 * v + 1], z = P.data[3 * v + 2];
        pos.push(M[0] * x + M[4] * y + M[8] * z + M[12], M[1] * x + M[5] * y + M[9] * z + M[13], M[2] * x + M[6] * y + M[10] * z + M[14]);
      }
      // (the normals by the transform's inverse transpose: its cofactors, as its determinant's sign is the winding's)
      const Nm = prim.attributes.NORMAL !== undefined ? accessor(prim.attributes.NORMAL) : null;
      if (!Nm || Nm.count !== P.count) allNormals = false;
      else {
        const c = [M[5] * M[10] - M[6] * M[9], M[6] * M[8] - M[4] * M[10], M[4] * M[9] - M[5] * M[8], M[2] * M[9] - M[1] * M[10], M[0] * M[10] - M[2] * M[8], M[1] * M[8] - M[0] * M[9], M[1] * M[6] - M[2] * M[5], M[2] * M[4] - M[0] * M[6], M[0] * M[5] - M[1] * M[4]];
        const s = Math.sign(det3(M)) || 1;
        for (let v = 0; v < Nm.count; v++) {
          const x = Nm.data[3 * v], y = Nm.data[3 * v + 1], z = Nm.data[3 * v + 2];
          const n = [s * (c[0] * x + c[3] * y + c[6] * z), s * (c[1] * x + c[4] * y + c[7] * z), s * (c[2] * x + c[5] * y + c[8] * z)], l = Math.hypot(n[0], n[1], n[2]) || 1;
          nrm.push(n[0] / l, n[1] / l, n[2] / l);
        }
      }
      let idx: number[];
      if (prim.indices !== undefined) idx = Array.from(accessor(prim.indices).data);
      else idx = Array.from({ length: P.count }, (_, i) => i);
      if (idx.some((i) => i < 0 || i >= P.count || !Number.isInteger(i))) throw new Error(`mesh ${name}: an index past its positions`);
      const list: number[] = [];
      // (pushed one by one: a spread of a large mesh's indices overflows the call stack)
      if (mode === 4) for (let i = 0; i < idx.length - (idx.length % 3); i++) list.push(idx[i]);
      else if (mode === 5) for (let i = 0; i + 2 < idx.length; i++) list.push(...(i % 2 ? [idx[i + 1], idx[i], idx[i + 2]] : [idx[i], idx[i + 1], idx[i + 2]]));
      else for (let i = 1; i + 1 < idx.length; i++) list.push(idx[0], idx[i], idx[i + 1]);
      let mIndex = prim.material;
      if (mIndex === undefined) { if (noMaterial < 0) { noMaterial = materials.length; materials.push({ name: 'default', baseColor: [...DEFAULT_COLOUR] as RGB }); } mIndex = noMaterial; }
      const tf = uvTransform(gltf.materials?.[prim.material]);
      const [ox, oy] = tf?.offset ?? [0, 0], rot = tf?.rotation ?? 0, [sx, sy] = tf?.scale ?? [1, 1];
      const cr = Math.cos(rot), sr = Math.sin(rot);
      for (let i = 0; i < list.length; i += 3) {
        const c = flip ? [list[i], list[i + 2], list[i + 1]] : [list[i], list[i + 1], list[i + 2]];
        for (const v of c) {
          tri.push(base + v);
          if (T) {
            anyUv = true;
            const u0 = T.data[2 * v] * sx, v0 = T.data[2 * v + 1] * sy;
            // glTF's UVs run down from the top; the importer's run up (OBJ's and the game's)
            uv.push(cr * u0 + sr * v0 + ox, 1 - (-sr * u0 + cr * v0 + oy));
          } else uv.push(0, 0);
        }
        mat.push(mIndex);
      }
    }
    if (tri.length / 3 > first) parts.push({ name, first, count: tri.length / 3 - first });
  };
  // (glTF's nodes are trees: a node reached twice, its own ancestor or another's child too, is refused; walked as a
  // graph, nodes shared down a chain were visited exponentially often, the K4 review)
  const seen = new Set<number>();
  const walk = (ni: number, parent: M4) => {
    if (seen.has(ni)) throw new Error(`glTF: node ${ni} has more than one parent, or is its own ancestor`);
    seen.add(ni);
    const n = gltf.nodes?.[ni];
    if (!n) throw new Error(`glTF: no node ${ni}`);
    const M = mmul(parent, trs(n));
    if (n.mesh !== undefined) meshNode(n.mesh, M, String(n.name ?? gltf.meshes?.[n.mesh]?.name ?? `mesh${n.mesh}`));
    for (const c of n.children ?? []) walk(c, M);
  };
  const I: M4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const scene = gltf.scenes?.[gltf.scene ?? 0];
  if (scene) for (const ni of scene.nodes ?? []) walk(ni, I);
  else (gltf.meshes ?? []).forEach((_: Json, mi: number) => meshNode(mi, I, `mesh${mi}`));
  if (!tri.length) throw new Error('glTF: no triangles');
  if ((gltf.skins ?? []).length) warnings.push('the file is skinned: its weights are not used, they are transferred from the body (W4)');
  return { format, pos: Float32Array.from(pos), ...(allNormals && nrm.length === pos.length ? { nrm: Float32Array.from(nrm) } : {}), tri: Uint32Array.from(tri), uv: anyUv ? Float32Array.from(uv) : null, mat: Uint16Array.from(mat), materials, parts, textures, warnings, declaredUnit: 1 };
}

/** GLB bytes as a model */
export function readGlb(bytes: Uint8Array, resolve: (uri: string) => Uint8Array | undefined = () => undefined): Model {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.byteLength < 20 || dv.getUint32(0, true) !== 0x46546c67) throw new Error('glb: not a GLB file');
  if (dv.getUint32(4, true) !== 2) throw new Error(`glb: version ${dv.getUint32(4, true)}, only 2 is read`);
  const total = Math.min(dv.getUint32(8, true), bytes.byteLength);
  let at = 12, json: Json | null = null, bin: Uint8Array | null = null;
  while (at + 8 <= total) {
    const len = dv.getUint32(at, true), type = dv.getUint32(at + 4, true);
    if (at + 8 + len > total) throw new Error('glb: a chunk runs past the file');
    const chunk = bytes.subarray(at + 8, at + 8 + len);
    if (type === 0x4e4f534a) json = JSON.parse(decoder.decode(chunk));
    else if (type === 0x004e4942 && !bin) bin = chunk;
    at += 8 + len;
  }
  if (!json) throw new Error('glb: no JSON chunk');
  return readGltf(json, bin, resolve, 'glb');
}

// ---------------------------------------------------------------- zip and files

/** a zip's members, checked (no absolute paths, no `..`, no backslashes; AppleDouble and __MACOSX skipped), by path */
export function readZip(bytes: Uint8Array, { maxBytes = 1 << 30 } = {}): Record<string, Uint8Array> {
  let total = 0;
  const files = unzipSync(bytes, {
    filter: (f) => {
      const name = f.name;
      if (name.endsWith('/')) return false;
      const parts = name.split('/');
      if (parts.includes('__MACOSX') || parts.at(-1)!.startsWith('._') || parts.at(-1) === '.DS_Store') return false;
      if (name.startsWith('/') || /^[a-zA-Z]:/.test(name) || name.includes('\\') || parts.includes('..')) throw new Error(`zip: the member ${JSON.stringify(name)} points outside the archive`);
      total += f.originalSize;
      if (total > maxBytes) throw new Error(`zip: more than ${maxBytes >> 20} MB unpacked`);
      return true;
    },
  });
  return files;
}

const MODEL_EXT = ['.glb', '.gltf', '.obj'];
const extOf = (name: string) => name.slice(name.lastIndexOf('.')).toLowerCase();

/** the model files among a set of members: GLB first, then glTF, then OBJ, the largest first */
export function modelMembers(files: Record<string, Uint8Array>): string[] {
  return Object.keys(files)
    .filter((n) => MODEL_EXT.includes(extOf(n)))
    .sort((a, b) => MODEL_EXT.indexOf(extOf(a)) - MODEL_EXT.indexOf(extOf(b)) || files[b].byteLength - files[a].byteLength || a.localeCompare(b));
}

/** models joined into one: their vertices, triangles, corner UVs, materials (by name: one material once) and parts */
export function mergeModels(models: { name: string; model: Model }[]): Model {
  const pos: number[] = [], tri: number[] = [], uv: number[] = [], mat: number[] = [], parts: Model['parts'] = [];
  const materials: ModelMaterial[] = [], byName = new Map<string, number>(), textures: Record<string, Uint8Array> = {}, warnings: string[] = [];
  const anyUv = models.some((m) => m.model.uv);
  for (const { name, model } of models) {
    const base = pos.length / 3, first = tri.length / 3;
    for (const x of model.pos) pos.push(x);
    for (const v of model.tri) tri.push(base + v);
    const nt = model.tri.length / 3;
    if (anyUv) for (let i = 0; i < 6 * nt; i++) uv.push(model.uv ? model.uv[i] : 0);
    const remap = model.materials.map((m) => {
      const key = `${m.name}|${m.map ?? ''}`;
      if (!byName.has(key)) { byName.set(key, materials.length); materials.push(m); }
      return byName.get(key)!;
    });
    for (const m of model.mat) mat.push(remap[m] ?? 0);
    for (const p of model.parts) parts.push({ name: `${name}/${p.name}`, first: first + p.first, count: p.count });
    Object.assign(textures, model.textures);
    warnings.push(...model.warnings.map((w) => `${name}: ${w}`));
  }
  return { format: models[0].model.format, pos: Float32Array.from(pos), tri: Uint32Array.from(tri), uv: anyUv ? Float32Array.from(uv) : null, mat: Uint16Array.from(mat), materials, parts, textures, warnings, declaredUnit: models[0].model.declaredUnit };
}

const IMAGE_EXT = ['.png', '.jpg', '.jpeg', '.webp'];
const NOT_COLOUR = /normal|nrm|rough|metal|spec|gloss|bump|ao\b|occlusion|height|disp|opacity|alpha|emiss/i;

/** an OBJ with no textures its .mtl names: MakeHuman's .mhmat beside it (diffuseTexture, normalmapTexture,
 *  diffuseColor), or the images beside it by their names (a base colour, a normal map, a roughness map), said so */
function looseTextures(model: Model, files: Record<string, Uint8Array>, dir: string) {
  if (model.format !== 'obj' || model.materials.some((m) => m.map) || model.materials.length > 1) return;
  if (!model.materials.length) model.materials.push({ name: 'default', baseColor: [...DEFAULT_COLOUR] as RGB });
  const m = model.materials[0];
  const here = Object.keys(files).filter((n) => (n.includes('/') ? n.slice(0, n.lastIndexOf('/') + 1) : '') === dir);
  const mh = here.find((n) => extOf(n) === '.mhmat');
  const set = (k: 'map' | 'normalMap' | 'roughnessMap', name: string | undefined) => {
    if (!name) return;
    const full = here.find((n) => n.split('/').at(-1)!.toLowerCase() === name.split(/[\\/]/).at(-1)!.toLowerCase());
    if (full) { m[k] = full.split('/').at(-1)!; model.textures[m[k]!] = files[full]; }
  };
  if (mh) {
    for (const line of decoder.decode(files[mh]).split(/\r?\n/)) {
      const [k, ...rest] = line.trim().split(/\s+/);
      if (k === 'diffuseTexture') set('map', rest.join(' '));
      else if (k === 'normalmapTexture') set('normalMap', rest.join(' '));
      else if (k === 'diffuseColor' && rest.length >= 3) m.baseColor = rest.slice(0, 3).map(Number) as RGB;
    }
    if (m.map) model.warnings.push(`the textures from ${mh.split('/').at(-1)} (MakeHuman's material)`);
    return;
  }
  const images = here.filter((n) => IMAGE_EXT.includes(extOf(n)));
  const colour = images.filter((n) => !NOT_COLOUR.test(n.split('/').at(-1)!));
  const pick = colour.find((n) => /base.?colou?r|albedo|diffuse|_col\b|_d\b/i.test(n)) ?? (colour.length === 1 ? colour[0] : undefined);
  if (!pick) return;
  set('map', pick);
  set('normalMap', images.find((n) => /normal|nrm/i.test(n.split('/').at(-1)!)));
  set('roughnessMap', images.find((n) => /rough/i.test(n.split('/').at(-1)!)));
  model.warnings.push(`no material names its textures: ${[m.map, m.normalMap, m.roughnessMap].filter(Boolean).join(', ')} taken by their names`);
}

/** a set of files (a zip's members, or a folder's) read as one model: `member` the model file (default: every model
 *  file in the first one's folder, joined, as a model exported in parts is; or '*' every model file). Textures the
 *  materials name are gathered from the files by their names */
export function readFiles(files: Record<string, Uint8Array>, member?: string): { model: Model; member: string } {
  const names = modelMembers(files);
  if (!names.length) {
    const fbx = Object.keys(files).find((n) => extOf(n) === '.fbx');
    if (fbx) throw new Error(`${fbx} is FBX: convert it to GLB with Blender first (W13; ADR-0017)`);
    throw new Error('no GLB, glTF or OBJ among the files');
  }
  const dirOf = (n: string) => (n.includes('/') ? n.slice(0, n.lastIndexOf('/') + 1) : '');
  const one = (m: string): Model => {
    if (!(m in files)) throw new Error(`no member ${m}`);
    const dir = dirOf(m);
    // a name the model gives, looked for beside it, then anywhere by its file name (case-insensitively)
    const byBase = new Map<string, string>();
    for (const n of Object.keys(files)) byBase.set(n.split('/').at(-1)!.toLowerCase(), n);
    const find = (name: string) => {
      const clean = name.replace(/\\/g, '/');
      return files[dir + clean] ?? files[clean] ?? (byBase.has(clean.split('/').at(-1)!.toLowerCase()) ? files[byBase.get(clean.split('/').at(-1)!.toLowerCase())!] : undefined);
    };
    let model: Model;
    const ext = extOf(m);
    if (ext === '.glb') model = readGlb(files[m], find);
    else if (ext === '.gltf') model = readGltf(JSON.parse(decoder.decode(files[m])), null, find, 'gltf');
    else model = readObj(decoder.decode(files[m]), (n) => { const b = find(n); return b ? decoder.decode(b) : undefined; });
    if (model.format === 'obj') {
      for (const mt of model.materials) for (const t of [mt.map, mt.normalMap, mt.roughnessMap]) {
        if (!t) continue;
        const b = find(t);
        if (b) model.textures[t] = b;
        else model.warnings.push(`the texture ${t} isn't with the model`);
      }
      looseTextures(model, files, dir);
    }
    return model;
  };
  if (member && member !== '*') return { model: one(member), member };
  const parts = member === '*' ? names : names.filter((n) => dirOf(n) === dirOf(names[0]) && extOf(n) === extOf(names[0]));
  if (parts.length === 1) return { model: one(parts[0]), member: parts[0] };
  // a model exported in parts (model_0.obj, model_1.obj, ...): joined, in their names' order
  parts.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const model = mergeModels(parts.map((n) => ({ name: n.split('/').at(-1)!, model: one(n) })));
  model.warnings.push(`${parts.length} model files joined as one garment (${parts.map((n) => n.split('/').at(-1)).join(', ')}); --member names one`);
  return { model, member: parts.join(', ') };
}

/** one file's bytes as a model: a zip, a GLB, a glTF (its buffers and images from `beside`), or an OBJ */
export function readModel(name: string, bytes: Uint8Array, beside: Record<string, Uint8Array> = {}, member?: string): { model: Model; member: string; files: string[] } {
  const ext = extOf(name);
  if (name.split('/').at(-1)!.startsWith('._')) throw new Error(`${name}: a macOS sidecar (AppleDouble: the file's resource fork), not the model: give the file without "._"`);
  if (ext === '.zip') {
    const files = readZip(bytes);
    return { ...readFiles(files, member), files: Object.keys(files) };
  }
  if (ext === '.fbx') throw new Error(`${name} is FBX: convert it to GLB with Blender first (W13; ADR-0017)`);
  if (!MODEL_EXT.includes(ext)) throw new Error(`${name}: not a GLB, glTF, OBJ or zip`);
  const base = name.split('/').at(-1)!;
  return { ...readFiles({ ...beside, [base]: bytes }, base), files: [base, ...Object.keys(beside)] };
}

/** the pieces of a model that lie apart (a pack of several garments laid side by side): the triangles' connected
 *  pieces grouped where their boxes come within `gap` of the whole's size of each other; the groups left to right */
export function clusters(model: Model, gap = 0.02): number[][] {
  const P = model.pos, T = model.tri, nv = P.length / 3, nt = T.length / 3;
  const up = new Int32Array(nv).map((_, i) => i);
  const find = (x: number) => { while (up[x] !== x) { up[x] = up[up[x]]; x = up[x]; } return x; };
  // (a zero-area triangle joins nothing: a sliver from one copy's point to another's would make a pack one)
  const flat = (t: number) => {
    const a = T[3 * t], b = T[3 * t + 1], c = T[3 * t + 2];
    const e = [P[3 * b] - P[3 * a], P[3 * b + 1] - P[3 * a + 1], P[3 * b + 2] - P[3 * a + 2]], f = [P[3 * c] - P[3 * a], P[3 * c + 1] - P[3 * a + 1], P[3 * c + 2] - P[3 * a + 2]];
    return Math.hypot(e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]) <= 1e-12 * (Math.hypot(...e) * Math.hypot(...f) + 1e-30);
  };
  for (let t = 0; t < nt; t++) if (!flat(t)) for (let k = 0; k < 2; k++) { const a = find(T[3 * t + k]), b = find(T[3 * t + k + 1]); if (a !== b) up[Math.max(a, b)] = Math.min(a, b); }
  // the pieces' boxes (positions welded by value, so pieces split at UV seams are one)
  const key = (v: number) => `${P[3 * v]},${P[3 * v + 1]},${P[3 * v + 2]}`;
  const same = new Map<string, number>();
  for (let v = 0; v < nv; v++) { const k = key(v), w = same.get(k); if (w === undefined) same.set(k, v); else { const a = find(v), b = find(w); if (a !== b) up[Math.max(a, b)] = Math.min(a, b); } }
  const box = new Map<number, number[]>();
  let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let v = 0; v < nv; v++) {
    const r = find(v);
    let b = box.get(r);
    if (!b) box.set(r, (b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]));
    for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], P[3 * v + k]); b[k + 3] = Math.max(b[k + 3], P[3 * v + k]); lo[k] = Math.min(lo[k], P[3 * v + k]); hi[k] = Math.max(hi[k], P[3 * v + k]); }
  }
  const g = gap * Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
  const roots = [...box.keys()], gid = new Map(roots.map((r, i) => [r, i]));
  const gu = roots.map((_, i) => i);
  const gf = (x: number) => { while (gu[x] !== x) { gu[x] = gu[gu[x]]; x = gu[x]; } return x; };
  for (let i = 0; i < roots.length; i++) for (let j = i + 1; j < roots.length; j++) {
    const a = box.get(roots[i])!, b = box.get(roots[j])!;
    if ([0, 1, 2].every((k) => a[k] - g <= b[k + 3] && b[k] - g <= a[k + 3])) { const x = gf(i), y = gf(j); if (x !== y) gu[Math.max(x, y)] = Math.min(x, y); }
  }
  const groups = new Map<number, number[]>();
  for (let t = 0; t < nt; t++) { if (flat(t)) continue; const c = gf(gid.get(find(T[3 * t]))!); let l = groups.get(c); if (!l) groups.set(c, (l = [])); l.push(t); }
  const cx = (ts: number[]) => { let s = 0; for (const t of ts) s += P[3 * T[3 * t]]; return s / ts.length; };
  return [...groups.values()].sort((a, b) => cx(a) - cx(b));
}

/** the model cut to some of its triangles (its parts by name, or one of its clusters), the rest dropped */
export function pickTriangles(model: Model, keep: number[]): Model {
  const ids = new Map<number, number>(), pos: number[] = [], tri: number[] = [], uv: number[] = [], mat: number[] = [];
  for (const t of keep) {
    for (let k = 0; k < 3; k++) {
      const v = model.tri[3 * t + k];
      if (!ids.has(v)) { ids.set(v, pos.length / 3); pos.push(model.pos[3 * v], model.pos[3 * v + 1], model.pos[3 * v + 2]); }
      tri.push(ids.get(v)!);
    }
    if (model.uv) for (let i = 0; i < 6; i++) uv.push(model.uv[6 * t + i]);
    mat.push(model.mat[t]);
  }
  const used = [...new Set(mat)].sort((a, b) => a - b), remap = new Map(used.map((m, i) => [m, i]));
  return { ...model, pos: Float32Array.from(pos), tri: Uint32Array.from(tri), uv: model.uv ? Float32Array.from(uv) : null, mat: Uint16Array.from(mat, (m) => remap.get(m)!), materials: used.map((m) => model.materials[m]), parts: [{ name: 'picked', first: 0, count: keep.length }] };
}

/** `part`: the parts whose names hold it (case-insensitive); `pick`: the pick-th cluster from the left (clusters(),
 *  `gap` its share of the whole's size: a pack whose pieces lie closer than 2 % takes less) */
export function pick(model: Model, { part, pick: n, gap }: { part?: string; pick?: number; gap?: number }): Model {
  let keep: number[] | null = null;
  if (part) {
    const want = part.toLowerCase();
    keep = model.parts.filter((p) => p.name.toLowerCase().includes(want)).flatMap((p) => Array.from({ length: p.count }, (_, i) => p.first + i));
    if (!keep.length) throw new Error(`no part named like ${JSON.stringify(part)} (${model.parts.map((p) => p.name).join(', ')})`);
  }
  let m = keep ? pickTriangles(model, keep) : model;
  if (n !== undefined) {
    const cs = clusters(m, gap);
    if (n < 0 || n >= cs.length) throw new Error(`no cluster ${n}: the model has ${cs.length} lying apart`);
    m = pickTriangles(m, cs[n]);
    m.warnings = [...m.warnings, `cluster ${n} of ${cs.length} lying apart taken`];
  }
  return m;
}
