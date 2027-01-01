// Roads drawn in the editor (src/editor: Clay's road tools, with flight-sim's road system in src/vendor/roads),
// shown in the game. However many there are, they are one surface mesh, one markings mesh and one instanced mesh per
// street-furniture archetype (flight-sim's own split), meshed in a generation worker (src/workers/drawnRoads.ts) and
// drawn with flight-sim's road materials. They are saved in public/edits/world.json `roads`; with none, nothing here is
// loaded, built or drawn. A change while a build is out waits for it and goes next (the latest wins), and the new
// meshes are compiled before they replace the old, so an edit never shows a hole or stalls a frame on a shader.
// In the city's materials (Quality.drawnLook: src/roads/cityMesh.ts) the surfaces, kerbs and paint are three meshes in
// the city's road layout, drawn with the city's own road, street-detail and decal materials: no program of their own.
import * as THREE from 'three';
import type { EntityBase } from '@sculptor/core/types';
import type { DrawnRoadsResult, GeomData } from '../workers/drawnRoads';
import type { DecalMesh, SolidMesh } from '../gen/roads';
import { memory } from '../stream/memory';
import { ORDER } from '../stream/order';

/** the city's road materials the roads are drawn with in its look (src/main.ts: the road chunks' own), and road wear */
export interface CityMats { flat: THREE.Material; raised: THREE.Material; decal: THREE.Material; wear: boolean }

/** a drawn road as world.json keeps it: a Clay road entity (or the group of a composite such as an interchange) */
export type DrawnRoad = EntityBase;

type Mats = { surface: THREE.Material; marking: THREE.Material; body: THREE.Material; lens: THREE.Material; prop: (kind: string) => THREE.BufferGeometry;
  bridge: THREE.Material; bridgeMarking: THREE.Material };

/** who meshes them: the generation workers (src/workers/pool.ts), or a project's own worker (src/roads/own) */
export interface RoadMaker<R> { drawnRoads(roads: R[], look?: { city: boolean; wear: boolean }): Promise<{ result: DrawnRoadsResult | null; ms: number; message?: string }> }

export class DrawnRoads<R extends { kind: string } = EntityBase> {
  readonly group = new THREE.Group();
  /** the surface mesh (for picking a road by its triangles), and whose each triangle is */
  surfaces: THREE.Mesh | null = null;
  owners: { tri: Uint32Array; ids: string[] } | null = null;
  /** the bridges' structure mesh, and whose each triangle is */
  bridges: THREE.Mesh | null = null;
  bridgeOwners: { tri: Uint32Array; ids: string[] } | null = null;
  /** told of each finished build (the editor's Roads panel shows its counts) */
  onBuilt: ((r: DrawnRoadsResult, ms: number) => void) | null = null;
  /** told where the speed ramps' warning signs stand after each build (x, y, ground, head each; empty: none) */
  onRampSigns: ((signs: Float32Array) => void) | null = null;
  private mats: Promise<Mats> | null = null;
  private pending: R[] | null = null;
  private busy = false;
  private bytes = 0;

  /** `city`: in the city's materials (null: Clay's) */
  constructor(private readonly scene: THREE.Scene, private readonly renderer: THREE.WebGLRenderer, private readonly camera: THREE.Camera,
    private readonly pool: RoadMaker<R>, private readonly level: number, private readonly city: CityMats | null = null) {
    this.group.name = 'drawn_roads';
  }

  private last: R[] = [];

  /** the same roads again (the ground under them changed: the editor's sculpting) */
  rebuild(): void {
    if (this.last.length) this.set(this.last);
  }

  /** the roads as they now are (entities of kind `road`, and the composites they hang in) */
  set(roads: R[]): void {
    this.last = roads;
    // (Quality.drawnRoads 0: none drawn)
    this.pending = this.level > 0 ? roads : [];
    void this.kick();
  }

  /** what was last set is drawn */
  get idle(): boolean { return !this.busy && !this.pending; }

  private async kick(): Promise<void> {
    if (this.busy || !this.pending) return;
    this.busy = true;
    const roads = this.pending;
    this.pending = null;
    try {
      if (!roads.some((e) => e.kind === 'road' || e.kind === 'bridge')) { this.clear(); this.onRampSigns?.(new Float32Array(0)); }
      else {
        const r = await this.pool.drawnRoads(roads, this.city ? { city: true, wear: this.city.wear } : undefined);
        if (r.result) await this.show(r.result, r.ms);
        else console.error('drawn roads:', r.message);
      }
    } catch (e) {
      console.error('drawn roads', e);
    } finally {
      this.busy = false;
    }
    void this.kick();
  }

  private materials(): Promise<Mats> {
    this.mats ??= Promise.all([import('../vendor/roads/three/roadMaterials'), import('../vendor/roads/three/propGeometry')])
      .then(([m, p]) => ({
        surface: m.createRoadSurfaceMaterial(),
        marking: m.createRoadMarkingMaterial(),
        // as flight-sim's RoadsScene: one vertex-coloured body material for every prop, and unlit lenses
        body: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.05 }),
        lens: new THREE.MeshBasicMaterial({ toneMapped: false, side: THREE.DoubleSide }),
        prop: (kind: string) => p.propGeometry(kind as Parameters<typeof p.propGeometry>[0]),
        // as flight-sim's BridgesScene: the structure and the deck paint, vertex-coloured
        bridge: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.05, side: THREE.DoubleSide }),
        bridgeMarking: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
      }));
    return this.mats;
  }

  private async show(r: DrawnRoadsResult, ms: number): Promise<void> {
    // (Clay's own materials and furniture, where there is anything to draw with them)
    const m = (r.surfaces || r.markings || r.bridges || (this.level >= 2 && r.props.length) ? await this.materials() : null)!;
    const next = new THREE.Group();
    let bytes = 0, surfaces: THREE.Mesh | null = null;
    if (r.city && this.city) {
      const c = this.city;
      if (r.city.flat) {
        bytes += solidBytes(r.city.flat);
        surfaces = new THREE.Mesh(solidGeometry(r.city.flat), c.flat);
        surfaces.receiveShadow = true;
        surfaces.renderOrder = ORDER.cut;
        surfaces.name = 'drawn_flat';
        next.add(surfaces);
      }
      if (r.city.raised) {
        bytes += solidBytes(r.city.raised);
        const k = new THREE.Mesh(solidGeometry(r.city.raised), c.raised);
        k.castShadow = k.receiveShadow = true;
        k.renderOrder = ORDER.detail;
        k.name = 'drawn_kerbs';
        next.add(k);
      }
      if (r.city.decals) {
        const d = r.city.decals;
        bytes += d.positions.byteLength + d.uvs.byteLength + d.params.byteLength + d.indices.byteLength;
        const k = new THREE.Mesh(decalGeometry(d), c.decal);
        k.renderOrder = ORDER.cut;
        k.name = 'drawn_paint';
        next.add(k);
      }
    }
    if (r.surfaces) {
      const g = geometry(r.surfaces);
      bytes += geomBytes(r.surfaces);
      surfaces = new THREE.Mesh(g, m.surface);
      surfaces.receiveShadow = true;
      next.add(surfaces);
    }
    if (r.markings) {
      bytes += geomBytes(r.markings);
      next.add(new THREE.Mesh(geometry(r.markings), m.marking));
    }
    // (Quality.drawnRoads 1: no street furniture)
    for (const b of this.level >= 2 ? r.props : []) {
      const mesh = new THREE.InstancedMesh(m.prop(b.kind), b.kind === 'lens' ? m.lens : m.body, b.count);
      mesh.instanceMatrix = new THREE.InstancedBufferAttribute(b.matrices, 16);
      if (b.colors) mesh.instanceColor = new THREE.InstancedBufferAttribute(b.colors, 3);
      mesh.computeBoundingSphere();
      mesh.castShadow = b.kind !== 'lens';
      bytes += b.matrices.byteLength + (b.colors?.byteLength ?? 0);
      next.add(mesh);
    }
    let bridges: THREE.Mesh | null = null;
    if (r.bridges?.surfaces) {
      bytes += geomBytes(r.bridges.surfaces);
      bridges = new THREE.Mesh(geometry(r.bridges.surfaces), m.bridge);
      bridges.castShadow = bridges.receiveShadow = true;
      bridges.name = 'bridges';
      next.add(bridges);
    }
    if (r.bridges?.markings) {
      bytes += geomBytes(r.bridges.markings);
      const mk = new THREE.Mesh(geometry(r.bridges.markings), m.bridgeMarking);
      mk.name = 'bridge_markings';
      next.add(mk);
    }
    // compiled before it is shown: a material's first draw must not be a frame's
    await this.renderer.compileAsync(next, this.camera, this.scene);
    this.clear();
    for (const c of [...next.children]) this.group.add(c);
    // (added to the scene again with its new meshes: what watches the scene's children sees them, as the grass blades'
    // field does, src/render/grass.ts)
    this.scene.add(this.group);
    this.onRampSigns?.(r.rampSigns);
    this.surfaces = surfaces;
    this.owners = { tri: r.owners, ids: r.ownerIds };
    this.bridges = bridges;
    this.bridgeOwners = r.bridges ? { tri: r.bridges.owners, ids: r.bridges.ownerIds } : null;
    this.bytes = bytes;
    memory.add('drawnRoads', bytes);
    this.onBuilt?.(r, ms);
  }

  /** take the meshes away (the prop archetypes and the materials stay: they are shared and small) */
  private clear(): void {
    // (out of the scene before its meshes go: what stands in for them elsewhere goes with them)
    this.scene.remove(this.group);
    for (const c of [...this.group.children]) {
      this.group.remove(c);
      if (c instanceof THREE.InstancedMesh) c.dispose();
      else if (c instanceof THREE.Mesh) c.geometry.dispose();
    }
    memory.remove('drawnRoads', this.bytes);
    this.bytes = 0;
    this.surfaces = null;
    this.owners = null;
    this.bridges = null;
    this.bridgeOwners = null;
  }

  /** the bridge whose structure a ray meets first */
  bridgeAt(ray: THREE.Raycaster): { id: string; distance: number } | null {
    if (!this.bridges || !this.bridgeOwners) return null;
    const hit = ray.intersectObject(this.bridges, false)[0];
    if (!hit || hit.faceIndex == null) return null;
    const k = this.bridgeOwners.tri[hit.faceIndex];
    return k === undefined ? null : { id: this.bridgeOwners.ids[k], distance: hit.distance };
  }

  /** the road whose surface a ray meets first, and where (three.js coordinates) */
  roadAt(ray: THREE.Raycaster): { id: string; point: THREE.Vector3; distance: number } | null {
    if (!this.surfaces || !this.owners) return null;
    const hit = ray.intersectObject(this.surfaces, false)[0];
    if (!hit || hit.faceIndex == null) return null;
    const k = this.owners.tri[hit.faceIndex];
    return k === undefined ? null : { id: this.owners.ids[k], point: hit.point, distance: hit.distance };
  }
}

function geometry(d: GeomData): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  for (const a of d.attrs) g.setAttribute(a.name, new THREE.BufferAttribute(a.array, a.itemSize, a.normalized));
  if (d.index) g.setIndex(new THREE.BufferAttribute(d.index, 1));
  // (the worker's bounds: the main thread never walks the vertices)
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(d.sphere[0], d.sphere[1], d.sphere[2]), d.sphere[3]);
  g.boundingBox = new THREE.Box3(new THREE.Vector3(d.box[0], d.box[1], d.box[2]), new THREE.Vector3(d.box[3], d.box[4], d.box[5]));
  return g;
}

/** the city's layouts (src/stream/layers.ts solidGeometry, decalGeometry), with the worker's bounds */
function bounded(g: THREE.BufferGeometry, b: Float32Array, index: Uint32Array): THREE.BufferGeometry {
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.boundingBox = new THREE.Box3(new THREE.Vector3(b[0], b[1], b[2]), new THREE.Vector3(b[3], b[4], b[5]));
  g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
  return g;
}
function solidGeometry(m: SolidMesh): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(m.positions, 3));
  g.setAttribute('color', new THREE.BufferAttribute(m.colors, 3, true));
  g.setAttribute('aLayer', new THREE.BufferAttribute(m.layers, 1));
  if (m.road) g.setAttribute('aRd', new THREE.BufferAttribute(m.road, 4));
  return bounded(g, m.bounds, m.indices);
}
function decalGeometry(m: DecalMesh): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(m.positions, 3));
  g.setAttribute('aUv', new THREE.BufferAttribute(m.uvs, 2));
  g.setAttribute('aPrm', new THREE.BufferAttribute(m.params, 4));
  return bounded(g, m.bounds, m.indices);
}
const solidBytes = (m: SolidMesh) => m.positions.byteLength + m.layers.byteLength + m.colors.byteLength + m.indices.byteLength + (m.road?.byteLength ?? 0);

function geomBytes(d: GeomData): number {
  return d.attrs.reduce((n, a) => n + a.array.byteLength, 0) + (d.index?.byteLength ?? 0);
}

/** the drawn roads of world.json as entities */
export function roadEntities(saved: DrawnRoad[] | undefined): EntityBase[] {
  return (saved ?? []).map((r) => ({ ...r, locked: r.locked ?? false, visible: r.visible ?? true }));
}
