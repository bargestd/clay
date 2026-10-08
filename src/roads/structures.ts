// Placed road structures in the scene: the procedural footbridges at their OSM sites (and, next, the interchanges),
// with the toolbox's edits applied. Each structure is a root object at its walking-surface height and heading, with
// up to three meshes: concrete and asphalt (the road material, so textures and lighting match the streets), painted
// steel, and see-through mesh panels. Built near the camera, one per frame; geometry depends on the terrain (piers and
// stairs reach the ground), so a moved structure is rebuilt where it now stands.
import * as THREE from 'three';
import { buildFootbridge, footbridgeParams, type StructureMeshes } from './footbridge';
import { FOOTBRIDGE_SITES } from './footbridges.gen';
import type { EditStore } from './edits';
import type { FootbridgeSite, RoadZone, StructureEdit } from './types';
import type { TerrainSampler } from '../gen/terrainSampler';

export interface Placed {
  id: string;
  name: string;
  kind: 'footbridge';
  site: FootbridgeSite;
  /** current placement (site merged with the edit) */
  x: number; y: number; heading: number;
  root: THREE.Group | null;
  meshes: StructureMeshes | null;
  hidden: boolean;
}

const BUILD_R = 2600;                // build within this distance of the camera (m), drop beyond 1.3x

export class Structures {
  readonly placed = new Map<string, Placed>();
  readonly group = new THREE.Group();
  private paintMat: THREE.MeshStandardMaterial;
  private fenceMat: THREE.MeshStandardMaterial;
  /** called when zones change (structures moved, added, hidden): the road chunks under them regenerate */
  onZones: (zones: RoadZone[], dirty: [number, number, number, number][]) => void = () => {};
  /** called after a structure's meshes are (re)built */
  onBuilt: (p: Placed) => void = () => {};

  constructor(scene: THREE.Scene, private readonly terrain: TerrainSampler, private readonly solidMat: THREE.Material,
    readonly edits: EditStore) {
    this.group.name = 'structures';
    scene.add(this.group);
    this.paintMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.1 });
    this.fenceMat = createFenceMaterial();
    this.sync();
  }

  /** (re)read sites and edits into placements */
  sync(): void {
    const seen = new Set<string>();
    const sites = new Map(FOOTBRIDGE_SITES.map((s) => [s.id, s]));
    const add = (site: FootbridgeSite, e: StructureEdit | undefined, id = site.id) => {
      seen.add(id);
      const x = e?.x ?? site.x, y = e?.y ?? site.y, heading = e?.heading ?? site.heading;
      const hidden = !!e?.hidden;
      let p = this.placed.get(id);
      if (!p) {
        p = { id, name: e?.name ?? site.name, kind: 'footbridge', site, x, y, heading, root: null, meshes: null, hidden };
        this.placed.set(id, p);
      } else if (p.x !== x || p.y !== y || p.heading !== heading || p.hidden !== hidden) {
        p.x = x; p.y = y; p.heading = heading; p.hidden = hidden;
      }
      p.name = e?.name ?? site.name;
    };
    for (const s of FOOTBRIDGE_SITES) add(s, this.edits.structure(s.id));
    for (const e of this.edits.data.structures) {
      if (!e.base || sites.has(e.id)) continue;
      const base = sites.get(e.base);
      if (base) add(base, e, e.id);
    }
    for (const id of [...this.placed.keys()]) if (!seen.has(id)) this.drop(id, true);
  }

  /** build what is near, drop what is far; at most one build per call (every frame) */
  update(camera: THREE.Camera): void {
    const cx = camera.position.x, cy = -camera.position.z;
    let best: Placed | null = null, bd = Infinity;
    for (const p of this.placed.values()) {
      const d = Math.hypot(p.x - cx, p.y - cy);
      if (p.root && (d > BUILD_R * 1.3 || p.hidden)) { this.drop(p.id, false); continue; }
      if (!p.root && !p.hidden && d < BUILD_R && d < bd) { bd = d; best = p; }
    }
    if (best) this.build(best);
  }

  /** rebuild a structure now (after an edit) */
  rebuild(id: string): void {
    const p = this.placed.get(id);
    if (!p) return;
    this.drop(id, false);
    if (!p.hidden) this.build(p);
  }

  private build(p: Placed): void {
    const e = this.edits.structure(p.id);
    const prm = footbridgeParams(p.site, e);
    const ch = Math.cos(p.heading), sh = Math.sin(p.heading);
    const ground = (u: number, v: number) => this.terrain.heightAt(p.x + u * ch - v * sh, p.y + u * sh + v * ch);
    const m = buildFootbridge(p.site, prm, ground);
    p.meshes = m;
    const root = new THREE.Group();
    root.name = `structroot_${p.id}`;
    root.position.set(p.x, m.z0, -p.y);
    root.rotation.y = p.heading;
    root.userData.structure = p.id;
    if (m.solid) root.add(this.mesh(m.solid, this.solidMat, `struct_${p.id}`, true));
    if (m.paint) root.add(this.mesh(m.paint, this.paintMat, `struct_${p.id}_steel`, false));
    if (m.fence) root.add(this.mesh(m.fence, this.fenceMat, `structfence_${p.id}`, false));
    root.updateMatrixWorld(true);
    this.group.add(root);
    p.root = root;
    this.onBuilt(p);
  }

  private mesh(d: NonNullable<StructureMeshes['solid']>, mat: THREE.Material, name: string, layered: boolean): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(d.positions, 3));
    g.setAttribute('color', new THREE.BufferAttribute(d.colors, 3, true));
    if (layered && d.layers) g.setAttribute('aLayer', new THREE.BufferAttribute(d.layers, 1));
    if (d.uvs) g.setAttribute('uv', new THREE.BufferAttribute(d.uvs, 2));
    g.setIndex(new THREE.BufferAttribute(d.indices, 1));
    if (!layered) g.computeVertexNormals();
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat);
    m.name = name;
    m.userData.structure = name.replace(/^struct(fence)?_/, '').replace(/_steel$/, '');
    return m;
  }

  private drop(id: string, forget: boolean): void {
    const p = this.placed.get(id);
    if (p?.root) {
      this.group.remove(p.root);
      p.root.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
      p.root = null;
    }
    if (forget) this.placed.delete(id);
  }

  /**
   * Apply a toolbox change to a structure (an edit, a reset to its OSM site, or removing one added in the toolbox):
   * store it, rebuild it where it now stands, and let the road chunks under its old and new footprints regenerate.
   */
  change(id: string, how: { edit?: StructureEdit; reset?: boolean; remove?: boolean }): void {
    const rect = (r: [number, number][]): [number, number, number, number] => {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const [x, y] of r) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      return [x0, y0, x1, y1];
    };
    const dirty: [number, number, number, number][] = [];
    const before = this.placed.get(id);
    if (before) dirty.push(rect(this.footprint(before, 30)));
    const site = FOOTBRIDGE_SITES.find((s) => s.id === id);
    if (site) dirty.push(rect(this.siteFootprint(site, site.x, site.y, site.heading, 30)));
    if (how.remove) this.edits.removeStructure(id);
    else if (how.reset) this.edits.resetStructure(id);
    else if (how.edit) this.edits.setStructure(how.edit);
    this.sync();
    const p = this.placed.get(id);
    if (p) { this.rebuild(id); dirty.push(rect(this.footprint(p, 30))); }
    this.onZones(this.zones(), dirty);
  }

  /** zones where the pipeline's footbridge decks give way: the structure's footprint, padded */
  zones(): RoadZone[] {
    const out: RoadZone[] = [];
    for (const p of this.placed.values()) {
      if (p.hidden) continue;
      out.push({ id: p.id, ring: this.footprint(p, 30), maxWidth: 6.5, touch: true });      // the old ramps too
    }
    // the OSM sites whose structure was moved away still own their old deck: keep those decks out too
    for (const s of FOOTBRIDGE_SITES) {
      const p = this.placed.get(s.id);
      if (p && (p.x !== s.x || p.y !== s.y || p.heading !== s.heading)) out.push({ id: s.id + '@osm', ring: this.siteFootprint(s, s.x, s.y, s.heading, 30), maxWidth: 6.5, touch: true });
    }
    return out;
  }

  footprint(p: Placed, pad: number): [number, number][] {
    const e = this.edits.structure(p.id);
    const su = e?.scale?.[0] ?? 1;
    return this.siteFootprint(p.site, p.x, p.y, p.heading, pad, su);
  }

  private siteFootprint(s: FootbridgeSite, x: number, y: number, heading: number, pad: number, su = 1): [number, number][] {
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const [u, v] of s.path) { u0 = Math.min(u0, u * su); u1 = Math.max(u1, u * su); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    u0 = Math.min(u0, s.main[0] * su); u1 = Math.max(u1, s.main[1] * su);
    const ch = Math.cos(heading), sh = Math.sin(heading);
    return [[u0 - pad, v0 - pad], [u1 + pad, v0 - pad], [u1 + pad, v1 + pad], [u0 - pad, v1 + pad]]
      .map(([u, v]) => [x + u * ch - v * sh, y + u * sh + v * ch] as [number, number]);
  }

  /** a structure's id from an object hit by a raycast */
  idOf(o: THREE.Object3D | null): string | null {
    while (o) { if (o.userData.structure) return o.userData.structure as string; o = o.parent; }
    return null;
  }

  get tris(): number { let n = 0; for (const p of this.placed.values()) if (p.root && p.meshes) n += p.meshes.tris; return n; }
  get built(): number { let n = 0; for (const p of this.placed.values()) if (p.root) n++; return n; }
}

/** welded steel mesh: thin wires 60 x 120 mm, see-through; averaged to a faint grey once the cells are under ~2 px */
function createFenceMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: 0x5a5e62, roughness: 0.55, metalness: 0.4, transparent: true, depthWrite: false,
    side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vFenceUv;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFenceUv = uv;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vFenceUv;')
      .replace('#include <alphamap_fragment>', /* glsl */ `#include <alphamap_fragment>
        {
          vec2 cell = vFenceUv / vec2(0.06, 0.12);
          vec2 fw = fwidth(cell);
          vec2 f = abs(fract(cell) - 0.5) * 2.0;                       // 1 at a wire
          float wu = smoothstep(1.0 - 0.07 - fw.x * 2.0, 1.0 - 0.07 + fw.x * 2.0, f.x);
          float wv = smoothstep(1.0 - 0.035 - fw.y * 2.0, 1.0 - 0.035 + fw.y * 2.0, f.y);
          float wire = 1.0 - (1.0 - wu) * (1.0 - wv);
          float far = smoothstep(0.25, 0.6, max(fw.x, fw.y));
          diffuseColor.a *= mix(wire, 0.16, far);
          if (diffuseColor.a < 0.02) discard;
        }`);
  };
  m.customProgramCacheKey = () => 'struct-fence';
  return m;
}
