// Placed road structures in the scene, with the toolbox's edits applied: the procedural footbridges at their OSM sites
// and the interchange kits. Each structure is a root object at its reference height and heading. Footbridges have up
// to three meshes (concrete in the concrete program or, below High, the road material; painted steel; the rails' bars or
// mesh, see-through); interchanges a deck mesh in
// the road material and their markings. Built near the camera (the road layer's radius), one per frame; geometry
// depends on the terrain (piers and stairs reach the ground), so a moved structure is rebuilt where it now stands.
// The geometry is generated in a worker (src/workers/structures.worker.ts); a rebuilt structure swaps in when ready.
import * as THREE from 'three';
import { footbridgeReach, type StructureMeshes } from './footbridge';
import type { ConcMesh } from '../gen/roads';
import { concGeometry } from '../stream/layers';
import { FOOTBRIDGE_SITES } from './footbridges.gen';
import { kitZone, type KitMeshes } from './interchange';
import { INTERCHANGE_SITES } from './interchanges.gen';
import type { EditStore } from './edits';
import type { FootbridgeSite, InterchangeSite, RoadZone, StructureEdit } from './types';
import type { TerrainData } from '../gen/terrainSampler';
import { warmPrograms, type Warm } from '../render/warm';
import type { StructBuild, StructResult } from '../workers/structures.worker';
import { surfaceTops, type TopsEntry } from '../render/surfaceTops';

interface Common {
  id: string;
  name: string;
  /** current placement (site merged with the edit) */
  x: number; y: number; heading: number;
  root: THREE.Group | null;
  /** its flat surfaces' tops while it is in the scene, for the near plane (src/render/surfaceTops.ts) */
  tops?: TopsEntry;
  hidden: boolean;
  tris: number;
}
export type Placed = Common & ({ kind: 'footbridge'; site: FootbridgeSite; meshes: StructureMeshes | null }
  | { kind: 'interchange'; site: InterchangeSite; meshes: KitMeshes | null });

export interface StructureOptions {
  /** build within this distance of the camera (m; the road layer's radius), drop beyond 1.25x */
  radius: number;
  /** above this height the roads are not drawn: neither are the structures */
  maxAgl: number;
  /** each structure's flat surfaces' tops for the near plane (Quality.nearTops) */
  nearTops?: boolean;
  /** the concrete program (Quality.concrete: src/surface/material.ts), or null: the road material's concrete */
  concMat?: THREE.Material | null;
}

export class Structures {
  readonly placed = new Map<string, Placed>();
  readonly group = new THREE.Group();
  private paintMat: THREE.MeshStandardMaterial;
  private fenceMat: THREE.MeshStandardMaterial;
  /** called when zones change (structures moved, added, hidden): the road chunks under them regenerate */
  onZones: (zones: RoadZone[], dirty: [number, number, number, number][]) => void = () => {};
  /** called after a structure's meshes are (re)built */
  onBuilt: (p: Placed) => void = () => {};
  /** the interchange kits are not built (the bridges stand in their place: src/bridges); set before sync() */
  kitsOff = false;
  /** last build time in the worker (ms), for the perf panel */
  lastBuildMs = 0;
  private readonly worker: Worker;
  private req = 0;
  /** structures with a build in flight: the request number that counts */
  private readonly pending = new Map<string, number>();
  /** takes the warm-up triangles away once their programs have been drawn (null from then on) */
  private warmed: (() => boolean) | null;

  constructor(scene: THREE.Scene, terrain: TerrainData, private readonly solidMat: THREE.Material,
    private readonly decalMat: THREE.Material, readonly edits: EditStore, private readonly opt: StructureOptions) {
    this.group.name = 'structures';
    scene.add(this.group);
    this.paintMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.1 });
    this.fenceMat = createFenceMaterial();
    this.worker = new Worker(new URL('../workers/structures.worker.ts', import.meta.url), { type: 'module', name: 'structures' });
    this.worker.postMessage({ type: 'init', terrain, nearTops: opt.nearTops === true, concrete: !!opt.concMat });
    this.worker.onmessage = (e: MessageEvent) => this.arrived(e.data as StructResult);
    this.worker.onerror = (e) => console.error('structures worker', e.message);
    // The programs are used before the first structure needs them (src/render/warm.ts): a triangle of no area of each
    // kind of mesh a structure is made of, from the functions that make the real ones, drawn while the city loads. On
    // Low the nearest footbridge comes into range 0.6 s into the bench flight, and the first use of the steel and
    // mesh-panel programs there was a frame of 0.38 to 0.47 s (uncapped)
    const tri = { positions: new Float32Array(9), colors: new Uint8Array(9), indices: new Uint32Array([0, 1, 2]) };
    const nrm = new Int8Array(9);
    const warm: Warm[] = [this.mesh({ ...tri, layers: new Uint8Array(3) }, this.solidMat, 'struct_warm'),
      this.mesh({ ...tri, normals: nrm }, this.paintMat, 'struct_warm_steel'),
      this.mesh({ ...tri, normals: nrm, places: new Float32Array(9) }, this.fenceMat, 'structfence_warm'),
      this.decals({ positions: tri.positions, uvs: new Float32Array(6), params: new Uint8Array(12), indices: tri.indices }, 'warm')];
    if (opt.concMat) {
      warm.push(this.conc({ positions: tri.positions, colors: tri.colors, lookA: new Uint8Array(12), lookB: new Uint8Array(12), lookC: new Uint8Array(12),
        heights: new Uint16Array(6), along: new Float32Array(6), indices: tri.indices, bounds: new Float32Array(6) }, opt.concMat, 'struct_warm_conc'));
    }
    this.warmed = warmPrograms(this.group, warm);
    this.sync();
  }

  /** (re)read sites and edits into placements */
  sync(): void {
    const seen = new Set<string>();
    const fsites = new Map(FOOTBRIDGE_SITES.map((s) => [s.id, s]));
    const isites = new Map(INTERCHANGE_SITES.map((s) => [s.id, s]));
    const add = (kind: 'footbridge' | 'interchange', site: FootbridgeSite | InterchangeSite, e: StructureEdit | undefined, id = site.id) => {
      seen.add(id);
      const x = e?.x ?? site.x, y = e?.y ?? site.y, heading = e?.heading ?? ('heading' in site ? site.heading : 0);
      // (the interchange kits give way to the bridges made from the same decks: src/bridges, Quality.bridgePaths)
      const hidden = !!e?.hidden || (kind === 'interchange' && this.kitsOff);
      let p = this.placed.get(id);
      if (!p) {
        p = (kind === 'footbridge'
          ? { id, name: site.name, kind, site: site as FootbridgeSite, x, y, heading, root: null, meshes: null, hidden, tris: 0 }
          : { id, name: site.name, kind, site: site as InterchangeSite, x, y, heading, root: null, meshes: null, hidden, tris: 0 }) as Placed;
        this.placed.set(id, p);
      } else {
        p.x = x; p.y = y; p.heading = heading; p.hidden = hidden;
      }
      p.name = e?.name ?? site.name;
    };
    for (const s of FOOTBRIDGE_SITES) add('footbridge', s, this.edits.structure(s.id));
    for (const s of INTERCHANGE_SITES) add('interchange', s, this.edits.structure(s.id));
    for (const e of this.edits.data.structures) {
      if (!e.base || fsites.has(e.id) || isites.has(e.id)) continue;
      const fb = fsites.get(e.base), ic = isites.get(e.base);
      if (fb) add('footbridge', fb, e, e.id); else if (ic) add('interchange', ic, e, e.id);
    }
    for (const id of [...this.placed.keys()]) if (!seen.has(id)) this.drop(id, true);
  }

  /** build what is near, drop what is far; at most one build per call (every frame) */
  update(camera: THREE.Camera, agl: number): void {
    const cx = camera.position.x, cy = -camera.position.z, R = this.opt.radius;
    const off = agl > this.opt.maxAgl;
    this.group.visible = !off;
    if (this.warmed?.()) this.warmed = null;
    let best: Placed | null = null, bd = Infinity;
    for (const p of this.placed.values()) {
      const d = Math.max(0, Math.hypot(p.x - cx, p.y - cy) - this.extent(p));
      if ((p.root || this.pending.has(p.id)) && (d > R * 1.25 || p.hidden)) { this.drop(p.id, false); continue; }
      if (!off && !p.root && !this.pending.has(p.id) && !p.hidden && d < R && d < bd) { bd = d; best = p; }
    }
    if (best && this.pending.size < 3) this.request(best);
  }

  /** a structure's reach from its placement point (m) */
  private extent(p: Placed): number {
    if (p.kind === 'footbridge') return footbridgeReach(p.site, p.id, this.edits.structure(p.id));
    let r = 0;
    for (const [u, v] of p.site.zone) r = Math.max(r, Math.hypot(u, v));
    return r;
  }

  /** rebuild a structure (after an edit): the new one swaps in when the worker is done */
  rebuild(id: string): void {
    const p = this.placed.get(id);
    if (!p) return;
    if (p.hidden) { this.drop(id, false); return; }
    this.request(p);
  }

  private request(p: Placed): void {
    const req = ++this.req;
    this.pending.set(p.id, req);
    const msg: StructBuild = { type: 'build', req, id: p.id, site: p.site.id, kind: p.kind, x: p.x, y: p.y, heading: p.heading, edit: this.edits.structure(p.id) };
    this.worker.postMessage(msg);
  }

  private arrived(r: StructResult): void {
    const p = this.placed.get(r.id);
    if (!p || this.pending.get(r.id) !== r.req) return;          // dropped, or a newer request is on its way
    this.pending.delete(r.id);
    this.lastBuildMs = r.ms;
    if (!r.meshes || p.hidden) return;
    const old = p.root;
    if (old) { this.group.remove(old); old.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); p.root = null; }
    if (p.tops) { surfaceTops.remove(p.tops); p.tops = undefined; }
    if (r.tops) p.tops = surfaceTops.add(r.tops);
    const root = new THREE.Group();
    root.name = `structroot_${p.id}`;
    root.rotation.y = p.heading;
    root.userData.structure = p.id;
    if (p.kind === 'footbridge') {
      const m = r.meshes as StructureMeshes;
      p.meshes = m;
      p.tris = m.tris;
      root.position.set(p.x, m.z0, -p.y);
      if (m.solid) root.add(this.mesh(m.solid, this.solidMat, `struct_${p.id}`));
      if (m.conc && this.opt.concMat) root.add(this.conc(m.conc, this.opt.concMat, `struct_${p.id}`));
      if (m.paint) root.add(this.mesh(m.paint, this.paintMat, `struct_${p.id}_steel`));
      if (m.fence) root.add(this.mesh(m.fence, this.fenceMat, `structfence_${p.id}`));
    } else {
      const m = r.meshes as KitMeshes;
      p.meshes = m;
      p.tris = m.tris;
      root.position.set(p.x, m.z0, -p.y);
      if (m.solid) root.add(this.mesh(m.solid, this.solidMat, `struct_${p.id}`));
      if (m.decals) root.add(this.decals(m.decals, p.id));
    }
    root.updateMatrixWorld(true);
    this.group.add(root);
    p.root = root;
    this.onBuilt(p);
  }

  private mesh(d: { positions: Float32Array; colors: Uint8Array; indices: Uint32Array; layers?: Uint8Array; normals?: Int8Array; places?: Float32Array },
    mat: THREE.Material, name: string): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(d.positions, 3));
    g.setAttribute('color', new THREE.BufferAttribute(d.colors, 3, true));
    if (d.layers) g.setAttribute('aLayer', new THREE.BufferAttribute(d.layers, 1));
    if (d.normals) g.setAttribute('normal', new THREE.BufferAttribute(d.normals, 3, true));
    if (d.places) g.setAttribute('aRail', new THREE.BufferAttribute(d.places, 3));
    g.setIndex(new THREE.BufferAttribute(d.indices, 1));
    g.computeBoundingSphere();
    return this.named(new THREE.Mesh(g, mat), name);
  }

  private conc(d: ConcMesh, mat: THREE.Material, name: string): THREE.Mesh {
    return this.named(new THREE.Mesh(concGeometry(d, []), mat), name);
  }

  private named(m: THREE.Mesh, name: string): THREE.Mesh {
    m.name = name;
    m.userData.structure = name.replace(/^struct(fence)?_/, '').replace(/_steel$/, '');
    return m;
  }

  /** an interchange's markings, in the road decals' layout */
  private decals(d: NonNullable<KitMeshes['decals']>, id: string): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(d.positions, 3));
    g.setAttribute('aUv', new THREE.BufferAttribute(d.uvs, 2));
    g.setAttribute('aPrm', new THREE.BufferAttribute(d.params, 4));
    g.setIndex(new THREE.BufferAttribute(d.indices, 1));
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, this.decalMat);
    mesh.name = `structdecal_${id}`;
    mesh.renderOrder = 10;
    mesh.userData.structure = id;
    return mesh;
  }

  private drop(id: string, forget: boolean): void {
    this.pending.delete(id);
    const p = this.placed.get(id);
    if (p?.tops) { surfaceTops.remove(p.tops); p.tops = undefined; }
    if (p?.root) {
      this.group.remove(p.root);
      p.root.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
      p.root = null;
    }
    if (forget) this.placed.delete(id);
  }

  /**
   * Apply a toolbox change to a structure (an edit, a reset to its site, or removing one added in the toolbox): store
   * it, rebuild it where it now stands, and let the road chunks under its old and new footprints regenerate.
   */
  change(id: string, how: { edit?: StructureEdit; reset?: boolean; remove?: boolean }): void {
    const dirty: [number, number, number, number][] = [];
    const before = this.placed.get(id);
    if (before) dirty.push(rect(this.footprint(before)));
    const site = this.siteOf(id);
    if (site) dirty.push(rect(this.siteFootprint(site)));
    if (how.remove) this.edits.removeStructure(id);
    else if (how.reset) this.edits.resetStructure(id);
    else if (how.edit) this.edits.setStructure(how.edit);
    this.sync();
    const p = this.placed.get(id);
    if (p) { this.rebuild(id); dirty.push(rect(this.footprint(p))); }
    this.onZones(this.zones(), dirty);
  }

  private siteOf(id: string): FootbridgeSite | InterchangeSite | undefined {
    return FOOTBRIDGE_SITES.find((s) => s.id === id) ?? INTERCHANGE_SITES.find((s) => s.id === id);
  }

  /**
   * Zones where the pipeline's decks give way: a footbridge's footprint (padded 30 m: its old ramps too; decks up to
   * 6.5 m wide, any vertex inside), an interchange's zone (any deck with its middle inside). The OSM site of a moved
   * structure keeps its zone, so the original never comes back beside the moved one.
   */
  zones(): RoadZone[] {
    const out: RoadZone[] = [];
    for (const p of this.placed.values()) {
      if (p.hidden) continue;
      if (p.kind === 'footbridge') out.push({ id: p.id, ring: this.footprint(p), maxWidth: 6.5, touch: true });
      else out.push({ id: p.id, ring: this.footprint(p), maxWidth: 99 });
    }
    for (const s of FOOTBRIDGE_SITES) {
      const p = this.placed.get(s.id);
      if (p && (p.x !== s.x || p.y !== s.y || p.heading !== s.heading)) out.push({ id: s.id + '@osm', ring: this.siteFootprint(s), maxWidth: 6.5, touch: true });
    }
    for (const s of INTERCHANGE_SITES) {
      const p = this.placed.get(s.id);
      if (p && (p.x !== s.x || p.y !== s.y || p.heading !== 0)) out.push({ id: s.id + '@osm', ring: this.siteFootprint(s), maxWidth: 99 });
    }
    return out;
  }

  footprint(p: Placed): [number, number][] {
    const e = this.edits.structure(p.id);
    if (p.kind === 'interchange') return kitZone(p.site, p.x, p.y, p.heading, e);
    return fbFootprint(p.site, p.x, p.y, p.heading, 30, e?.scale?.[0] ?? 1);
  }

  private siteFootprint(s: FootbridgeSite | InterchangeSite): [number, number][] {
    if ('decks' in s) return kitZone(s, s.x, s.y, 0);
    return fbFootprint(s, s.x, s.y, s.heading, 30);
  }

  /** a structure's id from an object hit by a raycast */
  idOf(o: THREE.Object3D | null): string | null {
    while (o) { if (o.userData.structure) return o.userData.structure as string; o = o.parent; }
    return null;
  }

  get tris(): number { let n = 0; for (const p of this.placed.values()) if (p.root) n += p.tris; return n; }
  get built(): number { let n = 0; for (const p of this.placed.values()) if (p.root) n++; return n; }
}

function fbFootprint(s: FootbridgeSite, x: number, y: number, heading: number, pad: number, su = 1): [number, number][] {
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const [u, v] of s.path) { u0 = Math.min(u0, u * su); u1 = Math.max(u1, u * su); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
  u0 = Math.min(u0, s.main[0] * su); u1 = Math.max(u1, s.main[1] * su);
  const ch = Math.cos(heading), sh = Math.sin(heading);
  return [[u0 - pad, v0 - pad], [u1 + pad, v0 - pad], [u1 + pad, v1 + pad], [u0 - pad, v1 + pad]]
    .map(([u, v]) => [x + u * ch - v * sh, y + u * sh + v * ch] as [number, number]);
}

function rect(r: [number, number][]): [number, number, number, number] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of r) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return [x0, y0, x1, y1];
}

/** The rails' panels (wasm/accra-structs parts.rs Panels): upright bars 22 mm across every 115 mm, lit as round, or a
 *  welded mesh of thin wires 60 x 120 mm; averaged to a faint tone once they are under about two pixels */
function createFenceMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.15, transparent: true, depthWrite: false,
    side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aRail;\nvarying vec3 vRail;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRail = aRail;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRail;')
      .replace('#include <alphamap_fragment>', /* glsl */ `#include <alphamap_fragment>
        float railX = 0.0;
        if (vRail.z < 0.5) {
          float u = vRail.x / 0.115, fw = max(fwidth(u), 1e-5);
          float d = (fract(u) - 0.5) / 0.0957;                         // -1 .. 1 over a bar
          float bar = clamp((1.0 - abs(d)) * 0.0957 / fw + 0.5, 0.0, 1.0);
          float far = smoothstep(0.3, 0.7, fw);
          railX = clamp(d, -1.0, 1.0) * (1.0 - far);
          diffuseColor.a *= mix(bar, 0.21, far);
        } else {
          vec2 cell = vRail.xy / vec2(0.06, 0.12);
          vec2 fw = fwidth(cell);
          vec2 f = abs(fract(cell) - 0.5) * 2.0;                       // 1 at a wire
          float wu = smoothstep(1.0 - 0.07 - fw.x * 2.0, 1.0 - 0.07 + fw.x * 2.0, f.x);
          float wv = smoothstep(1.0 - 0.035 - fw.y * 2.0, 1.0 - 0.035 + fw.y * 2.0, f.y);
          float wire = 1.0 - (1.0 - wu) * (1.0 - wv);
          float far = smoothstep(0.25, 0.6, max(fw.x, fw.y));
          diffuseColor.a *= mix(wire, 0.16, far);
        }
        if (diffuseColor.a < 0.02) discard;`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
        { vec3 side = cross((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, normal);
          normal = normalize(normal * sqrt(max(0.05, 1.0 - railX * railX)) + side * railX); }`);
  };
  m.customProgramCacheKey = () => 'struct-rail';
  return m;
}
