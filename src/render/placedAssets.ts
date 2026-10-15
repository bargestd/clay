// Assets placed in the editor (Clay's asset library: its procedural props, models dropped into its folder, models
// imported in the editor), drawn in the game. One of each: every model is made or loaded once, and each of its parts is
// one InstancedMesh per 500 m block holding every placement of it there, so the draws follow the number of different
// models in view, not the number placed, and a block's batch is culled by the frustum and by the draw range
// (Quality.placedAssets) like any chunk. Saved in world.json `assets`; with none nothing is loaded, built or drawn.
// Rebuilt when the placements change (the editor) or the ground under them does, never per frame; compiled before it
// is shown.
import * as THREE from 'three';
import { assetStore, type AssetDef } from '../editor/vendor/sculptor/modules/assets/assetRegistry';
import { fitScale, fitTargetFor } from '../editor/vendor/sculptor/modules/assets/assetFit';
import { protoTemplate } from '../editor/vendor/sculptor/modules/assets/proceduralAssets';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { AssetFile, AssetPlace } from '../data/worldEdits';
import type { TerrainSampler } from '../gen/terrainSampler';
import { memory } from '../stream/memory';
import { STREETLIGHT_GLSL, streetLightUniforms, type SharedUniforms } from './materials';
import { Kit, L, type Surf } from './kit/build';
import { kitMaterial, kitTextures } from './kit/material';
import { isKit, kitModel } from './kit/models';

interface Template { parts: { geometry: THREE.BufferGeometry; material: THREE.Material | THREE.Material[]; local: THREE.Matrix4 }[]; box: THREE.Box3; fit: number; bytes: number }
interface Batch { mesh: THREE.InstancedMesh; x: number; z: number; r: number; reach: number }

/** how far a model is drawn by its size (m): a chair stops at a few hundred metres, a mast is seen as far as the draw
 *  range goes (a thing a few pixels high is not worth its draw) */
const reachOf = (box: THREE.Box3) => (box.isEmpty() ? Infinity : 150 + 70 * box.max.distanceTo(box.min));

const BLOCK = 500;
const UP = new THREE.Vector3(0, 1, 0);
let gltf: Promise<{ parseAsync(data: ArrayBuffer, path: string): Promise<{ scene: THREE.Group }> }> | null = null;

export class PlacedAssets {
  readonly group = new THREE.Group();
  /** what each instance of each batch is (for picking: the placement it belongs to) */
  private owners = new Map<THREE.InstancedMesh, string[]>();
  private batches: Batch[] = [];
  /** where each placement's instances are (for moving it while the gizmo drags) */
  private where = new Map<string, { mesh: THREE.InstancedMesh; k: number; local: THREE.Matrix4; t: Template }[]>();
  private templates = new Map<string, Promise<Template | null>>();
  private pending: AssetPlace[] | null = null;
  private last: AssetPlace[] = [];
  private busy = false;
  private bytes = 0;
  /** the placements drawn, and the batches in range (for the readout) */
  count = 0;
  drawn = 0;

  constructor(private readonly scene: THREE.Scene, private readonly renderer: THREE.WebGLRenderer, private readonly camera: THREE.Camera,
    private readonly terrain: TerrainSampler, shared: SharedUniforms,
    /** the draw range (m): batches whose block is farther are not drawn; 0 draws none */
    public range: number, private readonly shadows: boolean,
    /** the props kit's textures (Quality.kitTex: 2 all, 1 the colours, 0 its layers' mean colours) */
    private readonly kitTex = 2) {
    this.group.name = 'placed_assets';
    this.group.matrixAutoUpdate = false;
    this.look = [lookMaterial(shared, THREE.FrontSide), lookMaterial(shared, THREE.DoubleSide)];
    this.kit = [kitMaterial(shared, THREE.FrontSide), kitMaterial(shared, THREE.DoubleSide)];
    // the look and kit materials' programs (each side, instanced, in every pass that draws street furniture) are used
    // now, by a triangle of no size each with the real vertex layout, not on the frame the first asset appears
    const tri = folded(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)), new THREE.Matrix4(), this.look[0]);
    const ktri = new Kit().add(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)), new THREE.Matrix4(), { layer: L.steel }).done().single!;
    this.warming = warm(scene, [
      ...this.look.map((m) => { const w = new THREE.InstancedMesh(tri, m, 1); w.name = 'props'; return w; }),
      ...this.kit.map((m) => { const w = new THREE.InstancedMesh(ktri, m, 1); w.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array([1, 1, 1]), 3); w.name = 'props'; return w; }),
    ]);
  }
  /** the props kit's material, one-sided and two-sided (src/render/kit/material.ts) */
  private readonly kit: [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial];
  private warming: () => boolean;
  /** the one material of every untextured model, one-sided and two-sided: its colour, roughness, metalness and glow
   *  are the vertices' (so a model of many plain materials is one draw) */
  private readonly look: [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial];

  /** the placements to draw (built off the frame, shown when ready; a newer list replaces one still building) */
  set(list: readonly AssetPlace[]): Promise<void> {
    this.pending = [...list];
    return this.kick();
  }

  /** the same placements again (the ground under them changed) */
  rebuild(): void { if (this.last.length) void this.set(this.last); }

  private done: Promise<void> = Promise.resolve();
  private kick(): Promise<void> {
    if (this.busy) return this.done.then(() => this.kick());
    if (!this.pending) return Promise.resolve();
    this.busy = true;
    const list = this.pending;
    this.pending = null;
    this.last = list;
    this.done = this.build(list).catch((e: unknown) => console.error('placed assets', e)).finally(() => { this.busy = false; });
    return this.done.then(() => this.kick());
  }

  /** the model of a library asset, made or loaded once: its parts merged by material (one draw a material, however many
   *  parts it is made of), and the scale that brings it to its category's size (Clay's fit: models from anywhere agree on
   *  no unit; the procedural ones are made in metres). A piece the library does not have is Clay's placeholder box */
  template(id: string): Promise<Template | null> {
    let t = this.templates.get(id);
    if (t) return t;
    const def = assetStore.get(id);
    t = (async (): Promise<Template | null> => {
      // (one model made a frame: a new arrangement's dozen never land in the same one)
      await frameSlot();
      let root: THREE.Object3D | null = null, own = false;
      // a model of the props kit: made in its surfaces, one geometry a side
      if (isKit(id) && id !== 'accra/placeholder') {
        await kitTextures(this.renderer, this.kitTex);
        const k = kitModel(id);
        if (k) return this.kitTemplate(id, k);
      }
      if (!def || (def.kind === 'procedural' && def.proto)) root = protoTemplate(def?.proto ?? 'placeholder');
      else if (def.kind === 'gltf' && def.url) {
        gltf ??= import('three/examples/jsm/loaders/GLTFLoader.js').then((m) => new m.GLTFLoader() as never);
        const data = await fetch(def.url).then((r) => { if (!r.ok) throw new Error(`${def.url}: ${r.status}`); return r.arrayBuffer(); });
        root = (await (await gltf).parseAsync(data, '')).scene;
        own = true;
      }
      if (!root) return null;
      root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(root);
      const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
      // Clay's procedural props made over in the kit's textures (their wood, metal, paint and canvas; their rocks,
      // leaves and lamps as they were)
      let over: Kit | null = null;
      if (def?.kind === 'procedural' && def.proto && def.proto !== 'placeholder') {
        await kitTextures(this.renderer, this.kitTex);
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
        if (gone.length) over = k;
      }
      // the plain materials fold into the look material (their colour, roughness, metalness and glow onto the vertices);
      // textured ones keep theirs. Either way, what shares a material and a vertex layout merges into one geometry,
      // in the model's own frame
      const groups = new Map<string, { material: THREE.Material; list: THREE.BufferGeometry[] }>();
      const parts: Template['parts'] = [];
      root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        const local = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld);
        if (Array.isArray(m.material) || (m as THREE.SkinnedMesh).isSkinnedMesh || Object.keys(m.geometry.morphAttributes).length) {
          parts.push({ geometry: m.geometry, material: m.material, local });
          return;
        }
        const mat = m.material, plain = plainLook(mat);
        const g = plain ? folded(m.geometry, local, plain) : m.geometry.clone().applyMatrix4(local);
        const material = plain ? this.look[plain.side === THREE.DoubleSide ? 1 : 0] : mat;
        // (what merges must agree on every attribute's layout, not only its name)
        const layout = Object.entries(g.attributes).sort(([a], [b]) => a.localeCompare(b))
          .map(([k, v]) => `${k}:${v.itemSize}:${(v as THREE.BufferAttribute).array.constructor.name}:${v.normalized ? 1 : 0}`).join(',');
        const key = `${material.uuid}|${layout}|${g.index ? 'i' : 'n'}`;
        let e = groups.get(key);
        if (!e) groups.set(key, (e = { material, list: [] }));
        e.list.push(g);
      });
      let bytes = 0;
      if (over) {
        const { single, double } = over.done();
        for (const [geometry, material] of [[single, this.kit[0]], [double, this.kit[1]]] as const) {
          if (!geometry) continue;
          for (const a of Object.values(geometry.attributes)) bytes += (a as THREE.BufferAttribute).array.byteLength;
          parts.push({ geometry, material, local: new THREE.Matrix4() });
        }
      }
      for (const { material, list } of groups.values()) {
        const geometry = list.length === 1 ? list[0] : mergeGeometries(list, false);
        if (list.length > 1) for (const g of list) g.dispose();
        if (!geometry) continue;
        geometry.computeBoundingSphere();
        for (const a of Object.values(geometry.attributes)) bytes += (a as THREE.BufferAttribute).array.byteLength;
        bytes += geometry.index?.array.byteLength ?? 0;
        parts.push({ geometry, material, local: new THREE.Matrix4() });
      }
      // (a loaded model's own buffers are not drawn: its merged copies are)
      if (own) root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && !parts.some((p) => p.geometry === m.geometry)) m.geometry.dispose(); });
      memory.add('assets', bytes);
      let fit = 1;
      if (def?.kind === 'gltf' && !box.isEmpty()) {
        const sz = box.getSize(new THREE.Vector3());
        fit = fitScale([sz.x, sz.y, sz.z], fitTargetFor(def.category));
      }
      const made: Template = { parts, box, fit, bytes };
      this.made.set(id, made);
      return made;
    })().catch((e: unknown) => { console.error('asset', id, e); return null; });
    this.templates.set(id, t);
    return t;
  }

  /** a placement's matrix: on the ground (its model's lowest point at its foot), turned, stretched, fitted */
  private matrixOf(p: AssetPlace, t: Template, out: THREE.Matrix4): THREE.Matrix4 {
    const f = p.fit === false ? 1 : t.fit;
    // (a model that keeps its own origin: at that height, not lifted onto the ground)
    if (p.abs !== undefined) return out.compose(V.set(p.x, p.abs + p.dz, -p.y), Q.setFromAxisAngle(UP, p.turn), S.set(p.scale[0] * f, p.scale[1] * f, p.scale[2] * f));
    const g = this.terrain.heightAt(p.x, p.y);
    out.compose(V.set(p.x, g + p.dz, -p.y), Q.setFromAxisAngle(UP, p.turn), S.set(p.scale[0] * f, p.scale[1] * f, p.scale[2] * f));
    return out.multiply(M.makeTranslation(0, t.box.isEmpty() ? 0 : -t.box.min.y, 0));
  }

  private async build(list: AssetPlace[]): Promise<void> {
    // by model, then by block
    const byKey = new Map<string, { asset: string; bx: number; by: number; its: AssetPlace[] }>();
    for (const p of list) {
      const asset = drawnAsset(p);
      if (p.hidden || !asset) continue;
      const bx = Math.floor(p.x / BLOCK), by = Math.floor(p.y / BLOCK), key = `${asset}|${bx},${by}`;
      let b = byKey.get(key);
      if (!b) byKey.set(key, (b = { asset, bx, by, its: [] }));
      b.its.push(p);
    }
    const next = new THREE.Group(), owners = new Map<THREE.InstancedMesh, string[]>(), batches: Batch[] = [];
    const where = new Map<string, { mesh: THREE.InstancedMesh; k: number; local: THREE.Matrix4; t: Template }[]>();
    let bytes = 0, count = 0;
    const base = new THREE.Matrix4(), m = new THREE.Matrix4();
    for (const { asset, bx, by, its } of byKey.values()) {
      const t = await this.template(asset);
      if (!t || !t.parts.length) continue;
      count += its.length;
      for (const part of t.parts) {
        const mesh = new THREE.InstancedMesh(part.geometry, part.material, its.length);
        // (a kit material's batch always has its placements' colours, white for their own paint: one program)
        if (part.material === this.kit[0] || part.material === this.kit[1]) {
          const ic = new Float32Array(its.length * 3).fill(1);
          its.forEach((p, k) => { if (p.colour) { C.set(p.colour); ic.set([C.r, C.g, C.b], k * 3); } });
          mesh.instanceColor = new THREE.InstancedBufferAttribute(ic, 3);
        }
        its.forEach((p, k) => {
          mesh.setMatrixAt(k, m.multiplyMatrices(this.matrixOf(p, t, base), part.local));
          let w = where.get(p.id);
          if (!w) where.set(p.id, (w = []));
          w.push({ mesh, k, local: part.local, t });
        });
        mesh.computeBoundingSphere();
        mesh.castShadow = this.shadows;
        mesh.receiveShadow = true;
        mesh.matrixAutoUpdate = false;
        // (named as street furniture: the lighting gives it the props' shadows, nearest cascades only, and the
        // reflection probes skip it)
        mesh.name = 'props';
        mesh.userData.asset = asset;
        owners.set(mesh, its.map((p) => p.id));
        const s = mesh.boundingSphere!;
        batches.push({ mesh, x: (bx + 0.5) * BLOCK, z: -(by + 0.5) * BLOCK, r: Math.max(BLOCK * 0.71, s.radius), reach: reachOf(t.box) * Math.max(...its.map((p) => Math.max(...p.scale))) });
        bytes += its.length * 64;
        next.add(mesh);
      }
    }
    // the programs are made before the batches are shown (a new model's material compiles nothing in the frame)
    if (next.children.length) await this.renderer.compileAsync(next, this.camera, this.scene);
    // out of the scene with the old batches and back with the new: the lighting forgets the one and flags the other
    this.group.removeFromParent();
    for (const c of [...this.group.children]) { this.group.remove(c); (c as THREE.InstancedMesh).dispose(); }
    for (const c of [...next.children]) this.group.add(c);
    if (this.group.children.length) this.scene.add(this.group);
    this.owners = owners;
    this.batches = batches;
    this.where = where;
    this.count = count;
    memory.remove('assets', this.bytes);
    memory.add('assets', (this.bytes = bytes));
    this.lastX = NaN;
  }

  private lastX = NaN;
  private lastZ = NaN;
  /** the batches in range of the camera (called a few times a second: one distance per batch, and only when the
   *  camera has moved 25 m) */
  update(cam: THREE.Vector3): void {
    this.warming();
    if (!this.batches.length || (Math.abs(cam.x - this.lastX) < 25 && Math.abs(cam.z - this.lastZ) < 25)) return;
    this.lastX = cam.x;
    this.lastZ = cam.z;
    let n = 0;
    for (const b of this.batches) {
      const d = Math.hypot(b.x - cam.x, b.z - cam.z) - b.r;
      b.mesh.visible = d < Math.min(this.range, b.reach);
      if (b.mesh.visible) n++;
    }
    this.drawn = n;
  }

  /** a placement moved on screen without building anything (the gizmo's drag): its instances' matrices */
  moveLive(p: AssetPlace): void {
    const base = new THREE.Matrix4(), m = new THREE.Matrix4();
    for (const { mesh, k, local, t } of this.where.get(p.id) ?? []) {
      mesh.setMatrixAt(k, m.multiplyMatrices(this.matrixOf(p, t, base), local));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      mesh.visible = true;
    }
  }

  /** the placement whose model a ray meets first (on every layer: the lighting files street furniture on one the
   *  reflection probes do not draw) */
  private rc = (() => { const r = new THREE.Raycaster(); r.layers.enableAll(); return r; })();
  placementAt(ray: THREE.Ray): { id: string; distance: number; point: THREE.Vector3 } | null {
    if (!this.group.parent) return null;
    this.rc.ray.copy(ray);
    const hit = this.rc.intersectObjects(this.group.children.filter((c) => c.visible), false)[0];
    if (!hit || hit.instanceId == null) return null;
    const id = this.owners.get(hit.object as THREE.InstancedMesh)?.[hit.instanceId];
    return id ? { id, distance: hit.distance, point: hit.point } : null;
  }

  /** a placement's box (three.js coordinates) as it is drawn, if its model is made already (the selection box asks) */
  boxNow(p: AssetPlace, out: THREE.Box3): boolean {
    const t = this.made.get(drawnAsset(p) ?? p.asset);
    if (!t || t.box.isEmpty()) return false;
    out.copy(t.box).applyMatrix4(this.matrixOf(p, t, new THREE.Matrix4()));
    return true;
  }
  /** the models made so far */
  private made = new Map<string, Template>();

  /** a kit model's template: its geometries in the kit's materials, in metres */
  private kitTemplate(id: string, k: Kit): Template {
    const { single, double } = k.done(), parts: Template['parts'] = [], box = new THREE.Box3();
    let bytes = 0;
    for (const [geometry, material] of [[single, this.kit[0]], [double, this.kit[1]]] as const) {
      if (!geometry) continue;
      box.union(geometry.boundingBox!);
      for (const a of Object.values(geometry.attributes)) bytes += (a as THREE.BufferAttribute).array.byteLength;
      parts.push({ geometry, material, local: new THREE.Matrix4() });
    }
    memory.add('assets', bytes);
    const t: Template = { parts, box, fit: 1, bytes };
    this.made.set(id, t);
    return t;
  }
}

const C = new THREE.Color();

/** Clay's prop materials (proceduralAssets.ts M) as the kit's surfaces; those not here keep their plain look */
const CLAY_SURF: Record<string, Surf> = {
  wood: { layer: L.timber }, woodDark: { layer: L.timber }, woodPale: { layer: L.plywood }, driftwood: { layer: L.timber },
  paint: { layer: L.steelPaint, paint: 1, tint: 0xc9d3d8, metal: 0.2 }, metal: { layer: L.steel, metal: 0.85 },
  metalDark: { layer: L.steelRusty, paint: 1, tint: 0x33383e, metal: 0.5 }, rust: { layer: L.rust, metal: 0.3 },
  canvasRed: { layer: L.fabric, paint: 1, tint: 0xc4483c, double: true }, canvasCream: { layer: L.fabric, paint: 1, tint: 0xefe3cc, double: true },
  canvasBlue: { layer: L.fabric, paint: 1, tint: 0x3f6d93, double: true }, rope: { layer: L.fabric, paint: 1, tint: 0xb09a70 },
  hazard: { layer: L.steelPaint, paint: 1, tint: 0xe4952b, metal: 0.2 },
};

/** what a placement draws: its own model, the custom model it stands in for, or nothing (it stands in for a hand-built
 *  model, which the landmark layer draws where the placement is) */
export function drawnAsset(p: AssetPlace): string | null {
  if (!p.model) return p.asset;
  return p.model.startsWith('landmark:') ? null : p.model;
}

const V = new THREE.Vector3(), S = new THREE.Vector3(), Q = new THREE.Quaternion(), M = new THREE.Matrix4();

/** waits its turn: one caller a frame */
let slots = Promise.resolve();
function frameSlot(): Promise<void> {
  const mine = slots.then(() => new Promise<void>((r) => requestAnimationFrame(() => r())));
  slots = mine;
  return mine;
}

/** the library the placements name (Clay's: its procedural props and arrangements, the models of its folder), with the
 *  game's placeholder box and the models imported in the editor (public/edits/assets) */
export function registerAssetFiles(files: readonly AssetFile[]): void {
  assetStore.addMany([
    // (a proto no builder makes is Clay's 1 m placeholder box)
    { id: 'accra/placeholder', name: 'Placeholder box', category: 'Placeholders', icon: '⬜', kind: 'procedural', proto: 'placeholder', tags: ['placeholder', 'box', 'stand-in'] },
    ...files.map(importedDef),
  ]);
}

/** a model imported in the editor, as a library entry */
export function importedDef(f: AssetFile): AssetDef {
  return { id: f.id, name: f.name, category: 'Imported', icon: '📥', kind: 'gltf', url: `${import.meta.env.BASE_URL}edits/assets/${f.file}`, sizeBytes: f.bytes,
    tags: [...f.name.toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length > 1), 'imported'] };
}

/** a material that folds into the look material: a plain standard one (no texture, opaque, its colours its own) */
function plainLook(m: THREE.Material): THREE.MeshStandardMaterial | null {
  const s = m as THREE.MeshStandardMaterial;
  if (!s.isMeshStandardMaterial || s.map || s.normalMap || s.roughnessMap || s.metalnessMap || s.emissiveMap || s.alphaMap || s.aoMap
    || s.bumpMap || s.transparent || s.opacity < 1 || s.vertexColors || s.alphaTest > 0) return null;
  return s;
}

/** a part's geometry in the model's frame with its material's look on its vertices: position, normal (flat ones made
 *  flat), colour and (roughness, metalness, glow) in bytes, and an index */
function folded(src: THREE.BufferGeometry, local: THREE.Matrix4, m: THREE.MeshStandardMaterial): THREE.BufferGeometry {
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

/** the look material: three's standard lighting with the vertices' roughness, metalness and glow; lit at night by the
 *  street lights' pools as the street furniture is */
function lookMaterial(shared: SharedUniforms, side: THREE.Side): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uNight: shared.uNight }, streetLightUniforms(shared));
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aLook;\nvarying vec4 vLook;\nvarying vec3 vPW;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vLook = aLook;
        #ifdef USE_INSTANCING
          vPW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
        #else
          vPW = (modelMatrix * vec4(transformed, 1.0)).xyz;
        #endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uNight;\nvarying vec4 vLook;\nvarying vec3 vPW;\n${STREETLIGHT_GLSL}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vLook.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vLook.y;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * vLook.z * 2.0;
        if (uNight > 0.0) totalEmissiveRadiance += uNight * streetLit(diffuseColor.rgb, streetLight(vPW)) * 0.5;`);
  };
  m.customProgramCacheKey = () => 'placedassets';
  return m;
}

/** objects drawn with the scene (every pass that draws it) until each has been drawn 32 times over a second and a half,
 *  then taken away: a program is paid for on its first use, and that is now. (The hitch session's src/render/warm.ts
 *  `warmPrograms` does this for every system, and is not committed yet: this is to become a call of it.) Returns what
 *  to call now and then; true once done */
function warm(parent: THREE.Object3D, objects: THREE.InstancedMesh[]): () => boolean {
  const draws = new Uint32Array(objects.length), t0 = performance.now();
  objects.forEach((o, i) => {
    o.frustumCulled = false;
    o.matrixAutoUpdate = false;
    o.raycast = () => {};
    o.onAfterRender = () => { draws[i]++; };
    parent.add(o);
  });
  let done = false;
  return () => {
    if (done) return true;
    if (performance.now() - t0 < 1500 || draws.some((d) => d < 32)) return false;
    for (const o of objects) { parent.remove(o); o.dispose(); }
    objects[0]?.geometry.dispose();
    return (done = true);
  };
}
