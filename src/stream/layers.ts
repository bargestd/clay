// The streamed chunk layers: buildings (M0), road base and LOD0 street detail (M4), and with M5 the compound walls, the
// building detail and the authored buildings' small parts. Each turns a worker result into scene objects; the
// streamer handles radii, priorities, the upload budget and eviction.
// Every layer with buffers stages them: its objects are made when the result arrives, the streamer puts their vertex
// buffers on the GPU a few a frame within the upload budget, and the objects are shown when all of it is there
// (src/stream/streaming.ts). So a chunk never costs a frame more than the budget, whatever its size.
import { ORDER } from './order';
import * as THREE from 'three';
import type { Quality } from '../core/quality';
import type { ChunkMesh, FracturePieces, StrawMesh } from '../gen/buildings';
import type { HeroFaces, HeroMesh, HeroMeshPart } from '../gen/hero/out';
import type { ConcMesh, CoverMesh, DecalMesh, MaskMesh, SolidMesh } from '../gen/roads';
import type { Forecourts } from '../fuel/forecourt';
import type { Props } from '../render/props';
import { heroBytes, heroFaceBytes, heroFaceGeometry, heroGeometry, type HeroMaterials } from '../render/heroMaterial';
import { geometry as landmarkGeometry } from '../render/landmarks';
import { warmPrograms, type Warm } from '../render/warm';
import { openBase } from './openLayer';
import { wireGeometry } from '../render/wireMesh';
import type { GenChunkResult } from '../workers/protocol';
import type { BalconyParts } from '../gen/balconies';
import type { Attached, Cell, LayerSpec } from './streaming';
import { occlusion } from '../render/occlusion';
import { solidWalls } from '../render/solidWalls';
import type { OpeningsStore } from '../render/openings';
import { yardPropsSink } from '../render/yardPlants';

function box(b: Float32Array): THREE.Box3 {
  return new THREE.Box3(new THREE.Vector3(b[0], b[1], b[2]), new THREE.Vector3(b[3], b[4], b[5]));
}

/** A geometry under construction: its vertex buffers are also listed in `bufs`, for the streamer to upload. */
class Geo {
  readonly g = new THREE.BufferGeometry();
  constructor(private readonly bufs: THREE.BufferAttribute[]) {}
  set(name: string, array: THREE.TypedArray, size: number, normalized = false): this {
    const a = new THREE.BufferAttribute(array, size, normalized);
    this.g.setAttribute(name, a);
    this.bufs.push(a);
    return this;
  }
  /** (the index goes to the GPU when the mesh is first drawn: the streamer counts it in that frame's budget) */
  finish(indices: Uint32Array | Uint16Array, bounds: Float32Array): THREE.BufferGeometry {
    this.g.setIndex(new THREE.BufferAttribute(indices, 1));
    this.g.boundingBox = box(bounds);
    this.g.boundingSphere = this.g.boundingBox.getBoundingSphere(new THREE.Sphere());
    return this.g;
  }
}

export function solidGeometry(m: SolidMesh, bufs: THREE.BufferAttribute[]): THREE.BufferGeometry {
  const g = new Geo(bufs).set('position', m.positions, 3).set('color', m.colors, 3, true).set('aLayer', m.layers, 1);
  if (m.road) g.set('aRd', m.road, 4);
  return g.finish(m.indices, m.bounds);
}

/** concrete with a look of its own (src/surface/material.ts): the part's tint, the look's twelve bytes, centimetres over
 *  the ground and under the face's top, metres along the face (and across a top or soffit) */
export function concGeometry(m: ConcMesh, bufs: THREE.BufferAttribute[]): THREE.BufferGeometry {
  return new Geo(bufs).set('position', m.positions, 3).set('color', m.colors, 3, true)
    .set('aSurfA', m.lookA, 4).set('aSurfB', m.lookB, 4).set('aSurfC', m.lookC, 4).set('aSurfH', m.heights, 2).set('aSurfU', m.along, 2).finish(m.indices, m.bounds);
}

/** a covered drain's top (src/render/drainCover.ts): where on it, and its params */
export function coverGeometry(m: CoverMesh, bufs: THREE.BufferAttribute[]): THREE.BufferGeometry {
  return new Geo(bufs).set('position', m.positions, 3).set('aCv', m.uvs, 2).set('aCp', m.params, 4).finish(m.indices, m.bounds);
}
export const coverBytes = (m: CoverMesh | null | undefined) => (m ? m.positions.byteLength + m.uvs.byteLength + m.params.byteLength + m.indices.byteLength : 0);

export function decalGeometry(m: DecalMesh, bufs: THREE.BufferAttribute[]): THREE.BufferGeometry {
  return new Geo(bufs).set('position', m.positions, 3).set('aUv', m.uvs, 2).set('aPrm', m.params, 4).finish(m.indices, m.bounds);
}

function maskGeometry(m: MaskMesh, bufs: THREE.BufferAttribute[]): THREE.BufferGeometry {
  return new Geo(bufs).set('position', m.positions, 3).finish(m.indices, m.bounds);
}

/** Procedural buildings and compound walls: the same attributes and material. */
export function chunkGeometry(m: ChunkMesh, bufs: THREE.BufferAttribute[]): THREE.BufferGeometry {
  const g = new Geo(bufs).set('position', m.positions, 3).set('uv', m.uvs, 2).set('color', m.colors, m.around ? 4 : 3, true);
  // (a near mesh of the buildings open at the ground: src/stream/openLayer.ts)
  if (m.around) g.set('aAround', m.around, 4);
  if (m.styles) g.set('aStyle', m.styles, 4);
  if (m.walls) g.set('aWall', m.walls, 4);
  // (the openings' tags, Quality.openings: src/gen/openings.ts)
  if (m.opens) g.set('aOpen', m.opens, 4);
  return g.finish(m.indices, m.bounds);
}

/** thatch roofs' straw (wasm/accra-gen thatch.rs): a hand-built model's part with an index, drawn with their material
 *  (src/render/heroMaterial.ts landmark), its plan from its own origin */
export function strawMesh(s: StrawMesh, mat: THREE.Material, bufs: THREE.BufferAttribute[]): THREE.Mesh {
  const b = box(s.bounds).getBoundingSphere(new THREE.Sphere());
  const g = landmarkGeometry({ positions: s.positions, normals: s.normals, uvs: s.uvs, colors: s.colors, extra: s.pbr, sphere: [b.center.x, b.center.y, b.center.z, b.radius] }, false, bufs);
  g.setIndex(new THREE.BufferAttribute(s.indices, 1));
  const m = new THREE.Mesh(g, mat);
  m.position.set(s.origin[0], 0, -s.origin[1]);
  return m;
}
const strawBytes = (s: StrawMesh | undefined) => (s ? s.positions.byteLength + s.normals.byteLength + s.uvs.byteLength + s.colors.byteLength + s.pbr.byteLength + s.indices.byteLength : 0);

/** The game's say over the detail chunks' overhead cables (src/game/cables.ts): each chunk's as it comes, so the wires
 *  of a pole the game knocked down come down, and null when it goes. None while the game is off. */
let cableWatch: ((key: number, cables: THREE.BufferAttribute | null) => void) | null = null;
export function watchCables(f: typeof cableWatch): void { cableWatch = f; }
/** The power lines' say over the same cables (src/render/powerLines.ts cityCables: their ribbons close up, on High and
 *  Ultra): each attached chunk's cables and their cells (src/gen/roads.ts RoadDetail.cableCells) as it is shown, null
 *  as it goes; those held now handed over when it starts watching */
type RibbonWatch = (key: number, cables: THREE.BufferAttribute | null, cells: Float32Array | null) => void;
let ribbonWatch: RibbonWatch | null = null;
const cablesHeld = new Map<number, [THREE.BufferAttribute, Float32Array | null]>();
export function watchCableRibbons(f: RibbonWatch | null): void {
  ribbonWatch = f;
  if (f) for (const [k, [a, cells]] of cablesHeld) f(k, a, cells);
}

/** overhead cables: line segments */
function cableGeometry(cables: Float32Array, bufs: THREE.BufferAttribute[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const a = new THREE.BufferAttribute(cables, 3);
  g.setAttribute('position', a);
  bufs.push(a);
  g.computeBoundingSphere();
  return g;
}

// One triangle of no area in each vertex layout the road and street-detail chunks come in, for src/render/warm.ts: the
// records the workers send, with nothing in them. Built by the functions above, so a layout that changes there
// changes here (a stand-in triangle with normals, which no chunk has, once compiled programs no chunk used: the real
// decal program was then made 3.3 s into the Medium bench flight, in a frame of 0.37 to 0.45 s, uncapped)
const WARM_BOUNDS = new Float32Array(6), WARM_INDEX = new Uint32Array([0, 1, 2]);
/** `road`: with road coordinates (the wear shader's aRd), which only some of a preset's chunks carry */
function warmSolid(mat: THREE.Material, name: string, order: number, road: boolean): Warm {
  const m: SolidMesh = { positions: new Float32Array(9), layers: new Uint8Array(3), colors: new Uint8Array(9), indices: WARM_INDEX, bounds: WARM_BOUNDS };
  if (road) m.road = new Float32Array(12);
  return named(new THREE.Mesh(solidGeometry(m, []), mat), name, order);
}

/** concrete with a look: one triangle of no area in its layout */
function warmConc(mat: THREE.Material): Warm {
  const m: ConcMesh = { positions: new Float32Array(9), colors: new Uint8Array(9), lookA: new Uint8Array(12), lookB: new Uint8Array(12), lookC: new Uint8Array(12),
    heights: new Uint16Array(6), along: new Float32Array(6), indices: WARM_INDEX, bounds: WARM_BOUNDS };
  return named(new THREE.Mesh(concGeometry(m, []), mat), 'roads_warm', ORDER.detail);
}

const solidBytes = (m: SolidMesh | null) => (m ? m.positions.byteLength + m.layers.byteLength + m.colors.byteLength + (m.road?.byteLength ?? 0) + m.indices.byteLength : 0);
export const concBytes = (m: ConcMesh | null | undefined) => (m ? m.positions.byteLength + m.colors.byteLength + m.lookA.byteLength * 3 + m.heights.byteLength + m.along.byteLength + m.indices.byteLength : 0);
const decalBytes = (m: DecalMesh | null) => (m ? m.positions.byteLength + m.uvs.byteLength + m.params.byteLength + m.indices.byteLength : 0);
const maskBytes = (m: MaskMesh | null) => (m ? m.positions.byteLength + m.indices.byteLength : 0);
export const meshBytes = (m: ChunkMesh | null) => (m ? m.positions.byteLength + m.uvs.byteLength + m.colors.byteLength + (m.styles?.byteLength ?? 0) + (m.walls?.byteLength ?? 0) + (m.opens?.byteLength ?? 0) + (m.around?.byteLength ?? 0) + m.indices.byteLength : 0);
/** the authored buildings of a result: whichever streams it holds, in whichever format */
function heroMeshBytes(h: HeroMesh | null | undefined): number {
  if (!h) return 0;
  let n = 0;
  n += concBytes(h.conc);
  for (const p of [h.opaque, h.detail, h.glass]) n += h.packed ? heroFaceBytes(p as HeroFaces | null) : heroBytes(p as HeroMeshPart | null);
  return n;
}

export function named<T extends THREE.Object3D>(o: T, name: string, renderOrder = 0): T {
  o.name = name;
  o.renderOrder = renderOrder;
  return o;
}

export { ORDER };

/** What a layer makes of a result: its scene objects, and the vertex buffers under them. */
interface Built { objects: THREE.Object3D[]; bufs: THREE.BufferAttribute[]; bytes: number; tris: number; items: number }

/**
 * The `stage` and `attach` of a layer, from one function that builds a result's objects. They are built once, when
 * the result arrives; the streamer uploads `bufs`, then `attach` hands the same objects over (`shown`: what else
 * the layer does when they appear).
 */
export function staged(build: (c: Cell, r: GenChunkResult) => Built | null, shown?: (c: Cell, r: GenChunkResult, b: Built) => void): Pick<LayerSpec, 'stage' | 'unstage' | 'attach'> {
  const made = new WeakMap<GenChunkResult, Built | null>();
  return {
    stage(c, r) {
      const b = build(c, r);
      made.set(r, b);
      return b ? b.bufs : [];
    },
    unstage(_c, r) { made.delete(r); },
    attach(c, r): Attached | null {
      const b = made.has(r) ? made.get(r)! : build(c, r);
      made.delete(r);
      if (!b) return null;
      shown?.(c, r, b);
      return { objects: b.objects, bytes: b.bytes, tris: b.tris, items: b.items };
    },
  };
}

/** The meshes of a result's authored buildings (the streams it holds), added to `objects`. Packed faces stand at the
 *  chunk's centre and bring their own depth material for the shadow passes and the picker (`pick`: the picker's list). */
function heroMeshes(h: HeroMesh, mats: HeroMaterials, c: Cell, objects: THREE.Object3D[], bufs: THREE.BufferAttribute[]): void {
  const add = (part: HeroFaces | HeroMeshPart | null, mat: THREE.Material, name: string, glass: boolean) => {
    if (!part) return;
    let mesh: THREE.Mesh;
    if (h.packed) {
      const g = heroFaceGeometry(part as HeroFaces, glass, bufs);
      // (the night lighting takes the lobby lights from here: src/render/lighting/nightLights.ts)
      if (glass && h.lobby) g.userData.lobby = h.lobby;
      mesh = new THREE.Mesh(g, mat);
      mesh.position.set(h.origin[0], 0, h.origin[1]);
      if (mats.depth) mesh.customDepthMaterial = mats.depth;
      mesh.userData.heroFaces = true;
    } else {
      mesh = new THREE.Mesh(heroGeometry(part as HeroMeshPart, glass, h.bounds, bufs), mat);
    }
    objects.push(named(mesh, `${name}_${c.ci}_${c.cj}`));
  };
  add(h.opaque, mats.opaque, 'hero', false);
  add(h.detail, mats.detail, 'herodetail', false);
  add(h.glass, mats.glass, 'heroglass', true);
}

/** The picker draws packed faces with their own depth material (src/render/picker.ts): keep its list of them. */
function track(pick: Set<THREE.Mesh> | undefined, objects: THREE.Object3D[], on: boolean): void {
  if (!pick) return;
  for (const o of objects) {
    if (!o.userData.heroFaces) continue;
    if (on) pick.add(o as THREE.Mesh); else pick.delete(o as THREE.Mesh);
  }
}

/**
 * The packed-face programs are used before any chunk needs them: one face of no area with each material, in the
 * scene while the city loads, drawn in every pass that draws the buildings (the names make them shadow casters, so the
 * depth program too), then taken away. Asking three to compile ahead is not enough on Metal, where the costly step
 * comes with a program's first draw (src/render/landmarks.ts found a second of it). They stay until the materials
 * have stopped changing: the lighting gives the glass its reflection probe a few frames after the first capture.
 * Returns what to call now and then (the streamer's 4 Hz) to take them away.
 */
function warmFaces(scene: THREE.Scene, mats: HeroMaterials): () => void {
  const face = (glass: boolean): HeroFaces => ({ a: new Float32Array(3), b: new Float32Array(3), c: new Float32Array(3), d: new Float32Array(3),
    uvs: new Float32Array(4), colors: new Uint8Array(4), extra: new Uint8Array(4), frame: glass ? new Uint8Array(4) : undefined, count: 1, tris: 2, bounds: new Float32Array(6) });
  const warm: THREE.Mesh[] = [];
  let draws = 0, since = performance.now(), version = -1;
  for (const [mat, name, glass] of [[mats.opaque, 'hero_warm', false], [mats.detail, 'herodetail_warm', false], [mats.glass, 'heroglass_warm', true]] as const) {
    const m = named(new THREE.Mesh(heroFaceGeometry(face(glass), glass, []), mat), name);
    if (mats.depth) m.customDepthMaterial = mats.depth;
    m.frustumCulled = false;
    m.matrixAutoUpdate = false;
    m.onAfterRender = () => { draws++; };
    scene.add(m);
    warm.push(m);
  }
  return () => {
    if (!warm.length) return;
    const v = mats.opaque.version + mats.detail.version + mats.glass.version, now = performance.now();
    if (v !== version) { version = v; since = now; draws = 0; }
    if (draws < 192 || now - since < 5000) return;
    for (const m of warm) { scene.remove(m); m.geometry.dispose(); }
    warm.length = 0;
  };
}

/** Buildings: the procedural chunk mesh, plus (M5, High and Ultra) the chunk's authored buildings in two draws, their
 *  opaque surfaces and their glass. Their small parts are a layer of their own (heroDetailLayer). `scene`: where the
 *  packed-face programs are warmed while the city loads. */
export function buildingLayer(material: THREE.Material, q: Quality, hero?: HeroMaterials, pick?: Set<THREE.Mesh>, scene?: THREE.Scene, openings?: OpeningsStore | null, concMat: THREE.Material | null = null): LayerSpec {
  const warmed = hero?.faces && scene ? warmFaces(scene, hero) : undefined;
  return {
    update: warmed,
    kind: 'buildings', memKind: 'buildings', bias: 1,
    radius: (agl) => Math.min(Math.max(q.minLoadRadius + agl * 2.2, q.minLoadRadius), q.maxLoadRadius),
    bytes: (r) => meshBytes(r.mesh) + heroMeshBytes(r.hero),
    gen: (r) => (r.mesh || r.hero ? { ms: (r.mesh?.genMs ?? 0) + (r.hero?.genMs ?? 0), items: (r.mesh?.buildings ?? 0) + (r.hero?.buildings ?? 0) } : null),
    ...staged((c, r) => {
      const objects: THREE.Object3D[] = [], bufs: THREE.BufferAttribute[] = [];
      let tris = 0, items = 0;
      const m = r.mesh;
      if (m) {
        const mesh = named(new THREE.Mesh(chunkGeometry(m, bufs), material), `chunk_${c.ci}_${c.cj}`);
        // (its buildings' openings records go to the texture when it is shown: Quality.openings)
        if (m.openRec) mesh.userData.openRec = m.openRec;
        if (m.openDoors) mesh.userData.openDoors = m.openDoors;
        // (its buildings open at the ground, drawn by another mesh near the camera: Quality.openNear)
        if (m.head) mesh.userData.head = m.head;
        objects.push(mesh);
        tris += m.indices.length / 3; items += m.buildings;
      }
      const h = r.hero;
      if (h && hero) {
        heroMeshes(h, hero, c, objects, bufs);
        // (the walls the editor made concrete, with their looks: src/gen/hero/walls.ts)
        if (h.conc && concMat) objects.push(named(new THREE.Mesh(concGeometry(h.conc, bufs), concMat), `chunk_conc_${c.ci}_${c.cj}`));
        tris += h.tris; items += h.buildings;
      }
      if (!objects.length) return null;
      return { objects, bufs, bytes: meshBytes(m) + heroMeshBytes(h), tris, items };
    }, (c, r, b) => {
      track(pick, b.objects, true);
      openBase(c.key, b.objects, true);
      // the buildings' openings records into their rows (src/render/openings.ts), the slot kept on the mesh
      if (openings) for (const o of b.objects) if (o.userData.openRec) { o.userData.openSlot = openings.attach(c.ci, c.cj, o.userData.openRec); delete o.userData.openRec; }
      // the buildings' walls for the occlusion worker (Quality.occlusion; src/render/occlusion.ts)
      occlusion.addChunk(c.key, (c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2, r.mesh?.occ);
    }),
    detach(c, a) {
      track(pick, a.objects, false); occlusion.removeChunk(c.key);
      openBase(c.key, a.objects, false);
      if (openings) for (const o of a.objects) if (o.userData.openSlot) { openings.detach(o.userData.openSlot); o.userData.openSlot = null; }
    },
  };
}

/** how far an authored building may reach beyond its chunk's square (the longest is 190 m), and stand above the ground (m) */
const HERO_REACH = 200, HERO_TOP = 200;

/**
 * M5: the small parts of the authored buildings (mullions, frames, sills, rails), a mesh a chunk. They are drawn only
 * within `heroDetailR` of the camera and dither out towards it (beyond, the glass shader draws the mullion lines), so
 * they are built and held only for the chunks about that near: a tenth or less of what the buildings layer holds.
 * The radius leaves room for a building's reach beyond its chunk and for the job to finish before the parts could show.
 */
/** the authored buildings' shop gates' chunk keys in the street furniture (Props), offset from the others' */
const HERO_SHOPS_KEY = 60_000_000;
/** `props`: where the shops' gates go (with the shop gate models, src/render/shopGates.ts, through Props); `forecourts`: the fuel stations' pumps and what stands by them */
export function heroDetailLayer(q: Quality, hero: HeroMaterials, pick?: Set<THREE.Mesh>, props?: Props, forecourts?: Forecourts | null): LayerSpec {
  // each mesh with its bounding sphere in world axes
  const details = new Map<THREE.Mesh, THREE.Sphere>();
  return {
    kind: 'hdetail', memKind: 'hdetail', bias: 0.5,
    radius: (agl) => (agl < q.heroDetailR + HERO_TOP ? q.heroDetailR * 1.15 + HERO_REACH : 0),
    bytes: (r) => heroMeshBytes(r.hero),
    gen: (r) => (r.hero?.detail ? { ms: r.hero.genMs, items: r.hero.buildings } : null),
    update(camera) {
      const R = q.heroDetailR;
      for (const [m, s] of details) m.visible = camera.position.distanceTo(s.center) - s.radius < R;
    },
    ...staged((c, r) => {
      const h = r.hero!;
      const objects: THREE.Object3D[] = [], bufs: THREE.BufferAttribute[] = [];
      heroMeshes({ ...h, opaque: null, glass: null }, hero, c, objects, bufs);
      return { objects, bufs, bytes: heroMeshBytes(h), tris: h.tris, items: h.buildings };
    }, (c, r, b) => {
      track(pick, b.objects, true);
      for (const o of b.objects) {
        const m = o as THREE.Mesh;
        const s = m.geometry.boundingSphere!.clone();
        s.center.add(m.position);
        details.set(m, s);
      }
      if (r.hero?.shopGates) props?.set(HERO_SHOPS_KEY + c.key, r.hero.shopGates);
      if (r.hero?.things) forecourts?.set(c.key, r.hero.things);
    }),
    detach(c, a) {
      track(pick, a.objects, false);
      for (const o of a.objects) details.delete(o as THREE.Mesh);
      props?.set(HERO_SHOPS_KEY + c.key, null);
      forecourts?.set(c.key, null);
    },
  };
}

/** `scene`: where the layer's programs are used while the city loads (src/render/warm.ts); `bed`: told of each chunk's
 *  ground laid flat under its roads as it is shown, and when it goes (null) */
export function roadLayer(roadMat: THREE.Material, decalMat: THREE.Material, q: Quality, scene: THREE.Scene,
  bed?: (ci: number, cj: number, tile: Float32Array | null) => void, concMat: THREE.Material | null = null): LayerSpec {
  const warm = [warmSolid(roadMat, 'roads_warm', ORDER.cut, false),
    named(new THREE.Mesh(decalGeometry({ positions: new Float32Array(9), uvs: new Float32Array(6), params: new Uint8Array(12), indices: WARM_INDEX, bounds: WARM_BOUNDS }, []), decalMat), 'decals_warm', ORDER.cut)];
  if (q.roadWear > 0) warm.push(warmSolid(roadMat, 'roads_warm', ORDER.cut, true));
  if (concMat) warm.push(warmConc(concMat));
  const warmed = warmPrograms(scene, warm);
  return {
    update: warmed,
    kind: 'roads', memKind: 'roads', bias: 0.9,
    // from high up the painted ground carries the roads (and the draw calls go to buildings)
    radius: (agl) => (agl < q.roadMaxAgl ? q.roadRadius : 0),
    bytes: (r) => solidBytes(r.road?.surface ?? null) + solidBytes(r.road?.up ?? null) + decalBytes(r.road?.decals ?? null) + concBytes(r.road?.conc),
    gen: (r) => (r.road && (r.road.surface || r.road.decals || r.road.conc) ? { ms: r.road.genMs, items: 1 } : null),
    ...staged((c, r) => {
      const rb = r.road!;
      const objects: THREE.Object3D[] = [], bufs: THREE.BufferAttribute[] = [];
      let tris = 0;
      if (rb.surface) {
        objects.push(named(new THREE.Mesh(solidGeometry(rb.surface, bufs), roadMat), `roads_${c.ci}_${c.cj}`, ORDER.cut));
        tris += rb.surface.indices.length / 3;
      }
      // (decks over an open drain: drawn with the opaque detail, before the drains' stencil mask, so it cannot cut them)
      if (rb.up) {
        objects.push(named(new THREE.Mesh(solidGeometry(rb.up, bufs), roadMat), `roads_up_${c.ci}_${c.cj}`, ORDER.detail));
        tris += rb.up.indices.length / 3;
      }
      if (rb.decals) {
        objects.push(named(new THREE.Mesh(decalGeometry(rb.decals, bufs), decalMat), `decals_${c.ci}_${c.cj}`, ORDER.cut));
        tris += rb.decals.indices.length / 3;
      }
      // (the bridges' concrete with their looks: named as the roads, so picking, the grass and the occlusion take it so)
      if (rb.conc && concMat) {
        objects.push(named(new THREE.Mesh(concGeometry(rb.conc, bufs), concMat), `roads_conc_${c.ci}_${c.cj}`, ORDER.detail));
        tris += rb.conc.indices.length / 3;
      }
      return { objects, bufs, bytes: solidBytes(rb.surface) + solidBytes(rb.up) + decalBytes(rb.decals) + concBytes(rb.conc), tris, items: 1 };
    }, (c, r) => bed?.(c.ci, c.cj, r.road?.bed ?? null)),
    detach(c) { bed?.(c.ci, c.cj, null); },
  };
}

/**
 * The bridges the editor is changing (src/bridges/build.ts `apart`), built on their own a chunk at a time, so an edit
 * rebuilds them alone (a few milliseconds a chunk) and not the chunk's roads (90 ms or so each, and they were rebuilt
 * at every step of a drag: Kobina, 12 Nov 2026, "it looks like it's caused perf problems. the machine gets hot when
 * editing it"). Off (radius 0: no job, no draw) until the editor changes a bridge; then a chunk with no such bridge
 * makes nothing. Its meshes are named as the roads' (roads_br_, decals_br_), so the editor's picking, the grass and the
 * occlusion take them as roads. The road material's programs are the roads layer's.
 */
export function bridgeLayer(roadMat: THREE.Material, decalMat: THREE.Material, q: Quality, active: () => boolean, concMat: THREE.Material | null = null): LayerSpec {
  return {
    kind: 'bridges', memKind: 'roads', bias: 0.85,
    radius: (agl) => (active() && agl < q.roadMaxAgl ? q.roadRadius : 0),
    bytes: (r) => solidBytes(r.road?.surface ?? null) + solidBytes(r.road?.up ?? null) + decalBytes(r.road?.decals ?? null) + concBytes(r.road?.conc),
    gen: (r) => (r.road && (r.road.surface || r.road.decals || r.road.conc) ? { ms: r.road.genMs, items: 1 } : null),
    ...staged((c, r) => {
      const rb = r.road;
      if (!rb) return null;
      const objects: THREE.Object3D[] = [], bufs: THREE.BufferAttribute[] = [];
      let tris = 0;
      if (rb.surface) {
        objects.push(named(new THREE.Mesh(solidGeometry(rb.surface, bufs), roadMat), `roads_br_${c.ci}_${c.cj}`, ORDER.cut));
        tris += rb.surface.indices.length / 3;
      }
      if (rb.up) {
        objects.push(named(new THREE.Mesh(solidGeometry(rb.up, bufs), roadMat), `roads_brup_${c.ci}_${c.cj}`, ORDER.detail));
        tris += rb.up.indices.length / 3;
      }
      if (rb.decals) {
        objects.push(named(new THREE.Mesh(decalGeometry(rb.decals, bufs), decalMat), `decals_br_${c.ci}_${c.cj}`, ORDER.cut));
        tris += rb.decals.indices.length / 3;
      }
      if (rb.conc && concMat) {
        objects.push(named(new THREE.Mesh(concGeometry(rb.conc, bufs), concMat), `roads_brconc_${c.ci}_${c.cj}`, ORDER.detail));
        tris += rb.conc.indices.length / 3;
      }
      return { objects, bufs, bytes: solidBytes(rb.surface) + solidBytes(rb.up) + decalBytes(rb.decals) + concBytes(rb.conc), tris, items: 1 };
    }),
  };
}

/** `scene`: where the layer's programs are used while the city loads (src/render/warm.ts) */
/** `decalMat`: the roads' decal material, for the paint on the speed humps (its program is the roads layer's) */
export function detailLayer(solidMat: THREE.Material, maskMat: THREE.Material, cableMat: THREE.LineBasicMaterial, props: Props, q: Quality, scene: THREE.Scene,
  decalMat: THREE.Material | null = null,
  /** the road drains' concrete with its look (Quality.concrete), covered drains' tops (Quality.drainCover) */
  concMat: THREE.Material | null = null, coverMat: THREE.Material | null = null): LayerSpec {
  const warm = [warmSolid(solidMat, 'detail_warm', ORDER.detail, false),
    named(new THREE.Mesh(maskGeometry({ positions: new Float32Array(9), indices: WARM_INDEX, bounds: WARM_BOUNDS }, []), maskMat), 'drainmask_warm', ORDER.mask),
    named(new THREE.LineSegments(cableGeometry(new Float32Array(6), []), cableMat), 'cables_warm', ORDER.detail)];
  if (q.roadWear > 0) warm.push(warmSolid(solidMat, 'detail_warm', ORDER.detail, true));
  if (concMat) warm.push(warmConc(concMat));
  if (coverMat) {
    const cm: CoverMesh = { positions: new Float32Array(9), uvs: new Float32Array(6), params: new Uint8Array(12), indices: WARM_INDEX, bounds: WARM_BOUNDS };
    warm.push(named(new THREE.Mesh(coverGeometry(cm, []), coverMat), 'detail_warm', ORDER.detail));
  }
  const warmed = warmPrograms(scene, warm);
  return {
    update: warmed,
    kind: 'detail', memKind: 'detail', bias: 0.5,
    // kerbs and drains vanish from a couple of hundred metres up; props stay legible a little higher
    radius: (agl) => Math.max(0, q.lod0Radius - agl * 2),
    bytes: (r) => {
      const d = r.detail;
      return d ? solidBytes(d.solid) + maskBytes(d.mask) + d.cables.byteLength + decalBytes(d.decals ?? null) + concBytes(d.conc) + coverBytes(d.cover) : 0;
    },
    gen: (r) => (r.detail ? { ms: r.detail.genMs, items: r.detail.props.length / 6 } : null),
    ...staged((c, r) => {
      const d = r.detail!;
      const objects: THREE.Object3D[] = [], bufs: THREE.BufferAttribute[] = [];
      let tris = 0;
      if (d.solid) {
        objects.push(named(new THREE.Mesh(solidGeometry(d.solid, bufs), solidMat), `detail_${c.ci}_${c.cj}`, ORDER.detail));
        tris += d.solid.indices.length / 3;
      }
      if (d.mask) objects.push(named(new THREE.Mesh(maskGeometry(d.mask, bufs), maskMat), `drainmask_${c.ci}_${c.cj}`, ORDER.mask));
      if (d.conc && concMat) {
        objects.push(named(new THREE.Mesh(concGeometry(d.conc, bufs), concMat), `detail_conc_${c.ci}_${c.cj}`, ORDER.detail));
        tris += d.conc.indices.length / 3;
      }
      if (d.cover && coverMat) {
        objects.push(named(new THREE.Mesh(coverGeometry(d.cover, bufs), coverMat), `detail_cover_${c.ci}_${c.cj}`, ORDER.detail));
        tris += d.cover.indices.length / 3;
      }
      if (d.decals && decalMat) {
        objects.push(named(new THREE.Mesh(decalGeometry(d.decals, bufs), decalMat), `decals_dt_${c.ci}_${c.cj}`, ORDER.detail));
        tris += d.decals.indices.length / 3;
      }
      if (d.cables.length) {
        const g = cableGeometry(d.cables, bufs);
        cableWatch?.(c.key, g.getAttribute('position') as THREE.BufferAttribute);
        objects.push(named(new THREE.LineSegments(g, cableMat), `cables_${c.ci}_${c.cj}`, ORDER.detail));
      }
      if (!objects.length && !d.props.length) return null;
      return { objects, bufs, bytes: solidBytes(d.solid) + maskBytes(d.mask) + d.cables.byteLength + decalBytes(d.decals ?? null) + concBytes(d.conc) + coverBytes(d.cover), tris, items: d.props.length / 6 };
    }, (c, r, b) => {
      props.set(c.key, r.detail!.props);
      const lines = b.objects.find((o): o is THREE.LineSegments => (o as THREE.LineSegments).isLineSegments);
      if (lines) {
        const a = lines.geometry.getAttribute('position') as THREE.BufferAttribute, cells = r.detail!.cableCells ?? null;
        cablesHeld.set(c.key, [a, cells]);
        ribbonWatch?.(c.key, a, cells);
      }
    }),
    detach(c: { key: number }, _a: Attached) {
      props.set(c.key, null); cableWatch?.(c.key, null);
      if (cablesHeld.delete(c.key)) ribbonWatch?.(c.key, null, null);
    },
  };
}

/** where the compound walls' keys start among what hides things (src/render/occlusion.ts, solidWalls.ts): past the building chunks' own */
const WALL_KEYS = 1 << 28;
/** M5: compound walls and gates around the camera (the same material and attributes as the buildings); the gates as
 *  records for the kit's models when `gates` draws them (src/render/gates.ts, Quality.gates), the old walls' spike runs
 *  to `spikes` (src/render/wallSpikes.ts, Quality.wallSpikes). */
export function wallLayer(material: THREE.Material, q: Quality, gates: { set(key: number, recs: Float32Array | null): void } | null = null,
  spikes: { set(key: number, recs: Float32Array | null): void } | null = null,
  fracture: { take(list: FracturePieces[] | undefined, walls?: ChunkMesh['fractureWalls']): void } | null = null,
  /** how far (m) they are drawn: the M5 walls the near buildings' radius, the plain ones Quality.plainWalls */
  range = q.lod0Radius,
  /** the wire mesh panels' materials (src/render/wireMesh.ts, Quality.wireMesh), and where their program is used while
   *  the city loads */
  wire: { mat: THREE.Material; depth: THREE.Material; before: THREE.Object3D['onBeforeRender']; scene: THREE.Scene } | null = null,
  /** the jersey barriers' concrete, each with its look (Quality.concrete; warmed with the roads') */
  concMat: THREE.Material | null = null): LayerSpec {
  const wireMesh = (verts: Float32Array, idx: Uint16Array | Uint32Array, sphere: THREE.Sphere | null, bufs: THREE.BufferAttribute[] | null, name: string) => {
    const o = named(new THREE.Mesh(wireGeometry(verts, idx, sphere, bufs), wire!.mat), name);
    o.customDepthMaterial = wire!.depth;
    o.onBeforeRender = wire!.before;
    return o;
  };
  const warmed = wire ? warmPrograms(wire.scene, [wireMesh(new Float32Array(21), new Uint16Array([0, 1, 2]), null, null, 'wire_warm')]) : undefined;
  return {
    update: warmed,
    kind: 'walls', memKind: 'walls', bias: 0.6,
    radius: (agl) => Math.max(0, range - agl * 2),
    bytes: (r) => meshBytes(r.mesh) + concBytes(r.mesh?.conc) + (r.mesh?.wire ? r.mesh.wire.byteLength + r.mesh.wireIdx!.byteLength : 0),
    gen: (r) => (r.mesh ? { ms: r.mesh.genMs, items: r.mesh.buildings } : null),
    ...staged((c, r) => {
      const m = r.mesh!;
      const bufs: THREE.BufferAttribute[] = [];
      // (a chunk of gates and no wall: nothing of its own to draw)
      const objects: THREE.Object3D[] = m.indices.length ? [named(new THREE.Mesh(chunkGeometry(m, bufs), material), `walls_${c.ci}_${c.cj}`)] : [];
      if (m.conc && concMat) objects.push(named(new THREE.Mesh(concGeometry(m.conc, bufs), concMat), `walls_conc_${c.ci}_${c.cj}`));
      // (its wire panels, blended, within the walls' bounds)
      if (wire && m.wire && m.wireIdx) objects.push(wireMesh(m.wire, m.wireIdx, box(m.bounds).getBoundingSphere(new THREE.Sphere()), bufs, `wire_${c.ci}_${c.cj}`));
      return { objects, bufs, bytes: meshBytes(m) + concBytes(m.conc) + (m.wire ? m.wire.byteLength + m.wireIdx!.byteLength : 0), tris: (m.indices.length + (m.conc?.indices.length ?? 0) + (m.wireIdx?.length ?? 0)) / 3, items: m.buildings };
    }, (c, r) => { gates?.set(c.key, r.mesh?.gates ?? null); spikes?.set(c.key, r.mesh?.spikes ?? null); fracture?.take(r.mesh?.fracture, r.mesh?.fractureWalls); const u = r.mesh?.uprights; if (u) { occlusion.addWalls(WALL_KEYS + c.key, u.slice()); solidWalls.add(WALL_KEYS + c.key, { uprights: u }); } }),
    detach(c: { key: number }, _a: Attached) { occlusion.dropWalls(WALL_KEYS + c.key); solidWalls.remove(WALL_KEYS + c.key); gates?.set(c.key, null); spikes?.set(c.key, null); },
  };
}

/** M5: the pitched roofs' parts near the camera (Quality.roofParts; wasm/accra-gen roofparts.rs): ridge and hip caps,
 *  valley flashing, fascia and barge boards, gutters and downpipes, in the buildings' own material (surface class trim,
 *  materials.ts TRIM_BODY), one draw a tile. The same shells planned again by the generation worker with their parts
 *  built in place of them, each chunk's in 125 m tiles, a tile drawn within Quality.roofParts metres of the camera.
 *  A tile with thatch roofs has their straw beside them (wasm thatch.rs), a mesh of the hand-built models' material: the
 *  first asks for its scans (`mats.thatch.want`), and with none nothing of it is made. */
export function roofPartsLayer(material: THREE.Material, q: Quality, mats: HeroMaterials): LayerSpec {
  // the chunks stream in whole (500 m), the tiles in them (125 m, src/gen/buildingsM5.ts PART_TILES) are shown by their
  // distance: what is drawn follows Quality.roofParts, not how many houses a chunk holds
  const shown = new Set<THREE.Mesh>();
  const tileBytes = (m: ChunkMesh | null) => (m?.tiles ? m.tiles.reduce((a, t) => a + meshBytes(t) + strawBytes(t.straw), 0) : meshBytes(m));
  const c3 = new THREE.Vector3();
  return {
    kind: 'rparts', memKind: 'rparts', bias: 0.55,
    // (the chunk is wanted a tile's reach further out: its near tiles then come in before they are needed)
    radius: (agl) => Math.max(0, q.roofParts + 180 - agl * 2),
    bytes: (r) => tileBytes(r.mesh),
    gen: (r) => (r.mesh ? { ms: r.mesh.genMs, items: r.mesh.buildings } : null),
    ...staged((c, r) => {
      const m = r.mesh!;
      const list = m.tiles ?? (m.indices.length ? [m] : []);
      if (!list.length) return null;
      const bufs: THREE.BufferAttribute[] = [];
      let tris = 0;
      const objects: THREE.Mesh[] = [];
      list.forEach((t, k) => {
        if (t.indices.length) objects.push(named(new THREE.Mesh(chunkGeometry(t, bufs), material), `rparts_${c.ci}_${c.cj}_${k}`));
        if (t.straw) { mats.thatch.want(); objects.push(named(strawMesh(t.straw, mats.landmark, bufs), `rparts_straw_${c.ci}_${c.cj}_${k}`)); }
        tris += (t.indices.length + (t.straw?.indices.length ?? 0)) / 3;
      });
      for (const o of objects) o.visible = false;               // (update shows one when the camera is near)
      return { objects, bufs, bytes: tileBytes(m), tris, items: m.buildings };
    }, (_c, _r, b) => { for (const o of b.objects) shown.add(o as THREE.Mesh); }),
    detach(_c, a) { for (const o of a.objects) shown.delete(o as THREE.Mesh); },
    // ~4 Hz: a tile drawn within Quality.roofParts of the camera (3D, so height counts), hidden 10% beyond it
    update(camera) {
      const R = q.roofParts, p = camera.position;
      for (const m of shown) {
        const s = m.geometry.boundingSphere;
        if (!s) continue;
        const d = c3.copy(s.center).applyMatrix4(m.matrixWorld).distanceTo(p) - s.radius;
        m.visible = m.visible ? d < R * 1.1 : d < R;
      }
    },
  };
}

/** M5: LOD0 building detail (rooftop clutter and facade add-ons) as instanced props; keys are offset from the road detail's. */
const BUILDING_PROPS_KEY = 50_000_000;
export function buildingDetailLayer(props: Props, q: Quality, balc?: { set(key: number, parts: BalconyParts | null): void } | null): LayerSpec {
  // (the balconies, Quality.balconies: laid out in the same job, src/gen/balconyChunk.ts, drawn by src/render/balconies.ts)
  const balcBytes = (r: GenChunkResult) => (r.balc ? r.balc.index.byteLength + r.balc.lists.reduce((a, l) => a + l.byteLength, 0) : 0);
  return {
    kind: 'bdetail', memKind: 'bdetail', bias: 0.55,
    radius: (agl) => Math.max(0, q.lod0Radius * 0.8 - agl * 2),
    bytes: (r) => (r.detail?.props.byteLength ?? 0) + balcBytes(r),
    gen: (r) => (r.detail || r.balc ? { ms: (r.detail?.genMs ?? 0) + (r.balc?.genMs ?? 0), items: (r.detail?.props.length ?? 0) / 6 + (r.balc?.count ?? 0) } : null),
    attach(c, r) {
      const d = r.detail;
      if (d) props.set(BUILDING_PROPS_KEY + c.key, d.props);
      // (counted before the balconies' parts are handed on: they travel to their worker, src/workers/balcony.worker.ts)
      const bytes = (d?.props.byteLength ?? 0) + balcBytes(r);
      balc?.set(c.key, r.balc ?? null);
      // (the yards' pots and ridges, Quality.yardPots: src/render/yardPlants.ts)
      yardPropsSink.set(c.key, r.yardPots);
      return { objects: [], bytes: bytes + (r.yardPots?.byteLength ?? 0), tris: 0, items: (d?.props.length ?? 0) / 6 };
    },
    detach(c: { key: number }, _a: Attached) { props.set(BUILDING_PROPS_KEY + c.key, null); balc?.set(c.key, null); yardPropsSink.set(c.key, null); },
  };
}
