// What the placed assets are made of, worked out in the place worker (src/workers/place.worker.ts) and not on the page,
// whose thread is for WebGL: each model's parts as plain arrays (src/render/placedAssets.ts wraps them in buffers and
// uploads them), and the placements grouped into batches with their instances' matrices. A model is one of the props
// kit's (src/render/kit/models.ts), one of Clay's procedural props (its wood, metal, paint and canvas made over in the
// kit's textures, the rest folded into the look material's vertex colours), or a GLB (its plain materials folded the
// same way, its textured ones kept, their images as RGBA bytes so the page uploads bytes, not an ImageBitmap).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { fitScale, fitTargetFor } from '../editor/vendor/sculptor/modules/assets/assetFit';
import { protoTemplate } from '../editor/vendor/sculptor/modules/assets/proceduralAssets';
import type { AssetPlace } from '../data/worldEdits';
import type { TerrainSampler } from '../gen/terrainSampler';
import { anyDesign, craftTemplate, designOf, isAfloat, isCanoe, isCraft, lies, type CraftData } from './craft';
import { Kit, L, type Surf } from './kit/build';
import { catchTemplate, isCatch } from './catch';
import { isKit, kitModel } from './kit/models';

/** which of the page's materials a part is drawn with: the kit's (one-sided, two-sided), the look material's, the catch's (catch.ts), or its own */
export type Slot = 'kit' | 'kitD' | 'look' | 'lookD' | 'fish' | 'own';
type Arr = Float32Array | Uint8Array | Uint16Array | Uint32Array | Int8Array | Int16Array | Int32Array;
export interface AttrData { array: Arr; itemSize: number; normalized: boolean }
export interface TexData { data: Uint8Array; w: number; h: number; srgb: boolean; wrapS: number; wrapT: number }
export interface MatData {
  color: number; roughness: number; metalness: number; emissive: number; emissiveIntensity: number; side: number;
  transparent: boolean; opacity: number; alphaTest: number; vertexColors: boolean; maps: Record<string, TexData>;
}
export interface PartData { slot: Slot; attrs: Record<string, AttrData>; index: Uint16Array | Uint32Array | null; material?: MatData }
/** a model: its parts, its box (min x y z, max x y z, in its own frame), the scale that fits it to its category; `lods`: its leaner
 *  levels, each drawn from `far` (m) on; `hull`: a boat's inside as a volume (wasm/accra-sea craft.rs hull), `craft`: what else is known of
 *  her; `draft`: it floats, its origin that deep under the water's level (m) */
export interface TemplateData { parts: PartData[]; box: number[]; fit: number; bytes: number; lods?: { far: number[]; parts: PartData[][] }; hull?: Float32Array; craft?: CraftData; draft?: number }
/** what the page says a model is (its library entry) */
export interface ModelDef { kind: 'procedural' | 'gltf' | 'group'; proto?: string; url?: string; category: string }

/** a batch: one model's placements in one 500 m block, and how they are drawn */
export interface BatchData {
  asset: string; bx: number; by: number; float: boolean; ids: string[];
  /** the instances' matrices (16 each), their colours (3 each: the kit's paint; none otherwise), their bounding sphere */
  m: Float32Array; c: Float32Array | null; sphere: [number, number, number, number];
  /** the largest stretch among them (the batch's draw range grows with it) */
  scale: number;
  /** afloat: each instance's hull for its buoyancy (src/gen/place/buoy.ts FLOATER numbers each) */
  fl?: Float32Array;
  /** afloat: each instance's height at rest (m: where its model's origin floats, the water's level less its draft;
   *  its `dz` goes on top), for the editor's gizmo and box */
  rest?: Float32Array;
}

export const BLOCK = 500;

/** what floats: the whole craft (src/render/craft.ts; how deep each lies is its template's `draft`, worked out from what it weighs) and Clay's
 *  mooring buoy */
export const canFloat = (asset: string): boolean => asset === 'proc/buoy' || isAfloat(asset);
export const BUOY_DRAFT = 0.25;

/** the water at a point: its level (m), sea (0) or inland (1), and how deep it is there (m), or null on land */
export type WaterAt = (x: number, y: number) => { level: number; kind: 0 | 1; depth: number } | null;

/** numbers a floater carries (buoy.ts): x, z (three.js), its length's direction (cos, sin of its turn), its length and
 *  beam (m), sea or inland, the water's depth */
export const FLOATER = 8;

/** what a placement draws: its own model, the custom model it stands in for, or nothing (it stands in for a hand-built
 *  model, which the landmark layer draws where the placement is) */
export function drawnAsset(p: AssetPlace): string | null {
  if (!p.model) return p.asset;
  return p.model.startsWith('landmark:') ? null : p.model;
}

/** Clay's prop materials (proceduralAssets.ts M) as the kit's surfaces; those not here keep their plain look */
const CLAY_SURF: Record<string, Surf> = {
  wood: { layer: L.timber }, woodDark: { layer: L.timber }, woodPale: { layer: L.plywood }, driftwood: { layer: L.timber },
  paint: { layer: L.steelPaint, paint: 1, tint: 0xc9d3d8, metal: 0.2 }, metal: { layer: L.steel, metal: 0.85 },
  metalDark: { layer: L.steelRusty, paint: 1, tint: 0x33383e, metal: 0.5 }, rust: { layer: L.rust, metal: 0.3 },
  canvasRed: { layer: L.fabric, paint: 1, tint: 0xc4483c, double: true }, canvasCream: { layer: L.fabric, paint: 1, tint: 0xefe3cc, double: true },
  canvasBlue: { layer: L.fabric, paint: 1, tint: 0x3f6d93, double: true }, rope: { layer: L.fabric, paint: 1, tint: 0xb09a70 },
  hazard: { layer: L.steelPaint, paint: 1, tint: 0xe4952b, metal: 0.2 },
};

/** a material that folds into the look material: a plain standard one (no texture, opaque, its colours its own) */
export function plainLook(m: THREE.Material): THREE.MeshStandardMaterial | null {
  const s = m as THREE.MeshStandardMaterial;
  if (!s.isMeshStandardMaterial || s.map || s.normalMap || s.roughnessMap || s.metalnessMap || s.emissiveMap || s.alphaMap || s.aoMap
    || s.bumpMap || s.transparent || s.opacity < 1 || s.vertexColors || s.alphaTest > 0) return null;
  return s;
}

/** a part's geometry in the model's frame with its material's look on its vertices: position, normal (flat ones made
 *  flat), colour and (roughness, metalness, glow) in bytes, and an index */
export function folded(src: THREE.BufferGeometry, local: THREE.Matrix4, m: THREE.MeshStandardMaterial): THREE.BufferGeometry {
  let g = src.clone().applyMatrix4(local);
  if (m.flatShading) { g = g.toNonIndexed(); g.computeVertexNormals(); }
  if (!g.attributes.normal) g.computeVertexNormals();
  const n = g.attributes.position.count, out = new THREE.BufferGeometry();
  out.setAttribute('position', g.attributes.position);
  out.setAttribute('normal', g.attributes.normal);
  const col = new Uint8Array(n * 4), look = new Uint8Array(n * 4);
  const glow = Math.min(1, (Math.max(m.emissive.r, m.emissive.g, m.emissive.b) * m.emissiveIntensity) / 2);
  const c = [m.color.r, m.color.g, m.color.b].map((v) => Math.round(Math.min(1, v) * 255));
  for (let k = 0; k < n; k++) {
    col.set([c[0], c[1], c[2], 255], k * 4);
    look.set([Math.round(m.roughness * 255), Math.round(m.metalness * 255), Math.round(glow * 255), 0], k * 4);
  }
  out.setAttribute('color', new THREE.BufferAttribute(col, 4, true));
  out.setAttribute('aLook', new THREE.BufferAttribute(look, 4, true));
  if (g.index) out.setIndex(g.index);
  else { const idx = n < 65536 ? new Uint16Array(n) : new Uint32Array(n); for (let k = 0; k < n; k++) idx[k] = k; out.setIndex(new THREE.BufferAttribute(idx, 1)); }
  return out;
}

function partOf(g: THREE.BufferGeometry, slot: Slot, material?: MatData): PartData {
  const attrs: Record<string, AttrData> = {};
  for (const [k, a] of Object.entries(g.attributes)) {
    const b = a as THREE.BufferAttribute;
    attrs[k] = { array: b.array as Arr, itemSize: b.itemSize, normalized: b.normalized };
  }
  return { slot, attrs, index: (g.index?.array as Uint16Array | Uint32Array | undefined) ?? null, material };
}

/** a texture's image as RGBA bytes (OffscreenCanvas: a worker has no document) */
function texBytes(t: THREE.Texture, srgb: boolean): TexData | null {
  const img = t.image as ImageBitmap | { data: Uint8Array; width: number; height: number } | undefined;
  if (!img) return null;
  const w = img.width, h = img.height;
  let data: Uint8Array;
  if ('data' in img && img.data) data = new Uint8Array(img.data.buffer.slice(0));
  else {
    const c = new OffscreenCanvas(w, h).getContext('2d');
    if (!c) return null;
    c.drawImage(img as ImageBitmap, 0, 0);
    data = new Uint8Array(c.getImageData(0, 0, w, h).data.buffer);
  }
  return { data, w, h, srgb, wrapS: t.wrapS, wrapT: t.wrapT };
}

function matOf(m: THREE.MeshStandardMaterial): MatData {
  const maps: Record<string, TexData> = {};
  for (const [k, srgb] of [['map', true], ['emissiveMap', true], ['normalMap', false], ['roughnessMap', false], ['metalnessMap', false], ['aoMap', false], ['alphaMap', false]] as const) {
    const t = (m as unknown as Record<string, THREE.Texture | null>)[k];
    const d = t ? texBytes(t, srgb) : null;
    if (d) maps[k] = d;
  }
  return {
    color: m.color?.getHex() ?? 0xffffff, roughness: m.roughness ?? 1, metalness: m.metalness ?? 0, emissive: m.emissive?.getHex() ?? 0,
    emissiveIntensity: m.emissiveIntensity ?? 1, side: m.side, transparent: m.transparent, opacity: m.opacity, alphaTest: m.alphaTest,
    vertexColors: m.vertexColors, maps,
  };
}

let gltf: { parseAsync(data: ArrayBuffer, path: string): Promise<{ scene: THREE.Group }> } | null = null;

/** a model made: the kit's own, Clay's procedural made over, or a GLB loaded (null: nothing makes it) */
export async function makeTemplate(id: string, def: ModelDef | null, o: { flags?: boolean; craft?: string } = {}): Promise<TemplateData | null> {
  if (isCraft(id)) return craftTemplate(id, o.craft ?? '', o.flags !== false);
  if (isCatch(id)) return catchTemplate(id);
  const parts: PartData[] = [], box = new THREE.Box3();
  let bytes = 0;
  const add = (g: THREE.BufferGeometry | null, slot: Slot, material?: MatData) => {
    if (!g) return;
    g.computeBoundingBox();
    box.union(g.boundingBox!);
    for (const a of Object.values(g.attributes)) bytes += (a as THREE.BufferAttribute).array.byteLength;
    bytes += g.index?.array.byteLength ?? 0;
    parts.push(partOf(g, slot, material));
  };
  if (isKit(id) && id !== 'accra/placeholder') {
    const k = kitModel(id);
    if (k) {
      const { single, double } = k.done();
      add(single, 'kit'); add(double, 'kitD');
      return { parts, box: [...box.min.toArray(), ...box.max.toArray()], fit: 1, bytes };
    }
  }
  let root: THREE.Object3D | null = null;
  if (!def || (def.kind === 'procedural' && def.proto)) root = protoTemplate(def?.proto ?? 'placeholder');
  else if (def.kind === 'gltf' && def.url) {
    if (!gltf) { const m = await import('three/examples/jsm/loaders/GLTFLoader.js'); gltf = new m.GLTFLoader() as never; }
    const data = await fetch(def.url).then((r) => { if (!r.ok) throw new Error(`${def.url}: ${r.status}`); return r.arrayBuffer(); });
    root = (await gltf!.parseAsync(data, '')).scene;
  }
  if (!root) return null;
  root.updateMatrixWorld(true);
  const rootBox = new THREE.Box3().setFromObject(root);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  // Clay's procedural props: their wood, metal, paint and canvas in the kit's textures
  if (def?.kind === 'procedural' && def.proto && def.proto !== 'placeholder') {
    const k = new Kit(), gone: THREE.Mesh[] = [];
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || Array.isArray(m.material)) return;
      const s = CLAY_SURF[(m.material as THREE.Material).name?.replace(/^asset:/, '')];
      if (!s) return;
      k.add(m.geometry.clone(), new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld), s);
      gone.push(m);
    });
    for (const m of gone) m.removeFromParent();
    if (gone.length) { const { single, double } = k.done(); add(single, 'kit'); add(double, 'kitD'); }
  }
  // the plain materials fold into the look material; textured ones keep theirs. What shares a material and a vertex
  // layout merges into one geometry, in the model's own frame
  const groups = new Map<string, { slot: Slot; material?: MatData; list: THREE.BufferGeometry[] }>();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const local = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld);
    // (a part of many materials, skinned or morphed is drawn as it rests, in its first material)
    const mat = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.Material, plain = plainLook(mat);
    const g = plain ? folded(m.geometry, local, plain) : m.geometry.clone().applyMatrix4(local);
    g.morphAttributes = {};
    g.deleteAttribute('skinIndex'); g.deleteAttribute('skinWeight');
    const slot: Slot = plain ? (plain.side === THREE.DoubleSide ? 'lookD' : 'look') : 'own';
    const layout = Object.entries(g.attributes).sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${k}:${v.itemSize}:${(v as THREE.BufferAttribute).array.constructor.name}:${v.normalized ? 1 : 0}`).join(',');
    const key = `${slot === 'own' ? mat.uuid : slot}|${layout}|${g.index ? 'i' : 'n'}`;
    let e = groups.get(key);
    if (!e) groups.set(key, (e = { slot, material: slot === 'own' ? matOf(mat as THREE.MeshStandardMaterial) : undefined, list: [] }));
    e.list.push(g);
  });
  for (const { slot, material, list } of groups.values()) {
    const g = list.length === 1 ? list[0] : mergeGeometries(list, false);
    add(g, slot, material);
  }
  let fit = 1;
  if (def?.kind === 'gltf' && !rootBox.isEmpty()) {
    const sz = rootBox.getSize(new THREE.Vector3());
    fit = fitScale([sz.x, sz.y, sz.z], fitTargetFor(def.category));
  }
  return { parts, box: rootBox.isEmpty() ? [0, 0, 0, 0, 0, 0] : [...rootBox.min.toArray(), ...rootBox.max.toArray()], fit, bytes, ...(canFloat(id) ? { draft: BUOY_DRAFT } : {}) };
}

/** every typed array of a template (to transfer it) */
export function transferOf(t: TemplateData): ArrayBuffer[] {
  const out = new Set<ArrayBuffer>();
  for (const p of [...t.parts, ...(t.lods?.parts.flat() ?? [])]) {
    for (const a of Object.values(p.attrs)) out.add(a.array.buffer as ArrayBuffer);
    if (p.index) out.add(p.index.buffer as ArrayBuffer);
    for (const m of Object.values(p.material?.maps ?? {})) out.add(m.data.buffer as ArrayBuffer);
  }
  return [...out];
}

const UP = new THREE.Vector3(0, 1, 0), V = new THREE.Vector3(), S = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), M = new THREE.Matrix4();

/** the model a placement is drawn with: a canoe's of any design (null: a landmark's) */
export const modelOf = (p: AssetPlace): string | null => { const a = drawnAsset(p); return a && anyDesign(a); };

/** the catch still in a canoe (wasm/accra-sea catch.rs, in the 14 m one's own axes) stands where she does and lies on the sand as she does: her box
 *  (craft_table.rs MIDDLE) in place of its own */
const HOLD = 'accra/catch#4', HOLD_IN = [-7, 0.05, -1.05, 7, 1.5, 1.05];
/** a placement's matrix: on the ground (its model's lowest point at its foot), turned, stretched, fitted; or, keeping its
 *  model's own origin, at its height (`abs`). A craft on the ground lies along it (craft.ts lies) */
export function placementMatrix(p: AssetPlace, box: number[], fit: number, terrain: TerrainSampler, out: THREE.Matrix4): THREE.Matrix4 {
  const f = p.fit === false ? 1 : fit;
  if (p.abs !== undefined) return out.compose(V.set(p.x, p.abs + p.dz, -p.y), Q.setFromAxisAngle(UP, p.turn), S.set(p.scale[0] * f, p.scale[1] * f, p.scale[2] * f));
  const hold = p.asset === HOLD, b = hold ? HOLD_IN : box;
  const on = hold || isCraft(p.asset) ? lies(hold ? 'accra/canoe' : p.asset, p.x, p.y, p.turn, (b[3] - b[0]) * p.scale[0] * f, (b[5] - b[2]) * p.scale[2] * f, b[1] * p.scale[1] * f, (x, y) => terrain.heightAt(x, y)) : null;
  if (on) return out.compose(V.set(p.x, on[2] + p.dz, -p.y), Q.setFromEuler(E.set(-on[1], p.turn, on[0], 'YZX')), S.set(p.scale[0] * f, p.scale[1] * f, p.scale[2] * f));
  const g = terrain.heightAt(p.x, p.y);
  if (isCatch(p.asset)) {
    // (a pan, a heap or a sheet of fish lies along the sand it is put down on: level, a sheet had its upper edge under the beach)
    const c = Math.cos(p.turn), s = Math.sin(p.turn), a = Math.max(0.1, ((b[3] - b[0]) / 2) * p.scale[0] * f), w = Math.max(0.1, ((b[5] - b[2]) / 2) * p.scale[2] * f);
    const fore = terrain.heightAt(p.x + c * a, p.y + s * a), aft = terrain.heightAt(p.x - c * a, p.y - s * a), left = terrain.heightAt(p.x - s * w, p.y + c * w), right = terrain.heightAt(p.x + s * w, p.y - c * w);
    Q.setFromEuler(E.set(-Math.atan((right - left) / (2 * w)), p.turn, Math.atan((fore - aft) / (2 * a)), 'YZX'));
    return out.compose(V.set(p.x, Math.max(g, (fore + aft + left + right) / 4) + p.dz, -p.y), Q, S.set(p.scale[0] * f, p.scale[1] * f, p.scale[2] * f)).multiply(M.makeTranslation(0, -b[1], 0));
  }
  out.compose(V.set(p.x, g + p.dz, -p.y), Q.setFromAxisAngle(UP, p.turn), S.set(p.scale[0] * f, p.scale[1] * f, p.scale[2] * f));
  return out.multiply(M.makeTranslation(0, box[1] === box[4] ? 0 : -box[1], 0));
}

/** the placements as batches (by model, block and whether afloat), their matrices and colours, from the models' boxes */
export function batchesOf(list: readonly AssetPlace[], models: Map<string, { box: number[]; fit: number; kit: boolean; draft?: number }>, terrain: TerrainSampler,
  waterAt?: WaterAt, holed?: ReadonlySet<string>): BatchData[] {
  const by = new Map<string, { asset: string; bx: number; by: number; float: boolean; its: AssetPlace[] }>();
  /** where a placement afloat is: on the water at its level, sunk by its draft */
  const water = new Map<AssetPlace, { level: number; kind: 0 | 1; depth: number }>();
  for (let p of list) {
    const asset = modelOf(p);
    if (p.hidden || !asset || !models.has(asset)) continue;
    // (a thing that floats, placed over the water, floats: at the water's level, riding its waves, its lift on top; one
    // made not to float lies on the ground under the water)
    const draft = p.buoyant === false ? null : models.get(asset)!.draft ?? null, on = draft !== null && waterAt ? waterAt(p.x, p.y) : null;
    // (a craft only where the ground is under it: the classes are 10 m cells, and where a lagoon's mouth has moved, or on a bank, they say
    // water over dry sand; she hung in the air there, riding waves)
    const w = on && isCraft(asset) && on.level < terrain.heightAt(p.x, p.y) + 0.05 ? null : on;
    if (w && draft !== null) { p = { ...p, float: true, abs: w.level - draft }; water.set(p, w); }
    // (a boat with a hole in her is drawn by the program of those afloat, wherever she lies: it is the one that cuts it)
    const bx = Math.floor(p.x / BLOCK), byy = Math.floor(p.y / BLOCK), fl = (!!p.float && (isKit(asset) || draft !== null)) || !!holed?.has(p.id), key = `${asset}|${bx},${byy}|${fl ? 'f' : ''}`;
    let b = by.get(key);
    if (!b) by.set(key, (b = { asset, bx, by: byy, float: fl, its: [] }));
    b.its.push(p);
  }
  const out: BatchData[] = [], m = new THREE.Matrix4(), c = new THREE.Color(), sph = new THREE.Sphere(), tmp = new THREE.Box3();
  for (const { asset, bx, by: byy, float, its } of by.values()) {
    const t = models.get(asset)!, mats = new Float32Array(its.length * 16), cols = t.kit ? new Float32Array(its.length * 3).fill(1) : null;
    const fl = float ? new Float32Array(its.length * FLOATER) : undefined, rest = float ? new Float32Array(its.length) : undefined;
    tmp.makeEmpty();
    let big = 1;
    const r = Math.hypot(t.box[3] - t.box[0], t.box[4] - t.box[1], t.box[5] - t.box[2]) / 2;
    its.forEach((p, k) => {
      placementMatrix(p, t.box, t.fit, terrain, m);
      m.toArray(mats, k * 16);
      if (cols && p.colour) { c.set(p.colour); cols.set([c.r, c.g, c.b], k * 3); }
      // (a canoe's design with it: kit/material.ts KIT_CRAFT)
      if (cols && isCanoe(asset)) cols[k * 3] += 2 * designOf(drawnAsset(p)!);
      const s = Math.max(...p.scale) * (p.fit === false ? 1 : t.fit);
      big = Math.max(big, ...p.scale);
      tmp.expandByPoint(V.setFromMatrixPosition(m).addScalar(r * s));
      tmp.expandByPoint(V.setFromMatrixPosition(m).addScalar(-r * s));
      if (rest) rest[k] = p.float ? p.abs ?? NaN : NaN;
      if (fl) {
        // its hull: the model's length (x) and beam (z) as placed, and the water under it (the aquatic zones' canoes
        // afloat are on the sea)
        const f = p.fit === false ? 1 : t.fit, w = water.get(p) ?? { kind: 0, depth: Math.max(0.5, -terrain.heightAt(p.x, p.y)) };
        fl.set([p.x, -p.y, Math.cos(p.turn), Math.sin(p.turn), Math.max(0.5, (t.box[3] - t.box[0]) * p.scale[0] * f),
          Math.max(0.3, (t.box[5] - t.box[2]) * p.scale[2] * f), w.kind, w.depth], k * FLOATER);
      }
    });
    tmp.getBoundingSphere(sph);
    out.push({ asset, bx, by: byy, float, ids: its.map((p) => p.id), m: mats, c: cols, sphere: [sph.center.x, sph.center.y, sph.center.z, sph.radius], scale: big, ...(fl ? { fl } : {}), ...(rest ? { rest } : {}) });
  }
  return out;
}
