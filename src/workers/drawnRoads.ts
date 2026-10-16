// The roads drawn in the editor, meshed in a generation worker: flight-sim's own road system (src/editor/vendor/roads,
// copied unchanged) builds their network, junctions, markings, kerbs, footways and street furniture
// (buildRoadMeshesFromEntities), standing on the game's ground. The worker imports this only when there are such roads,
// so the generators carry none of it otherwise. The result goes back as plain arrays (transferred, not copied).
import type * as THREE from 'three';
import type { EntityBase } from '@sculptor/core/types';
import type { GroundDrape } from '../editor/vendor/roads/groundDrape';
import { buildRoadMeshesFromEntities } from '../editor/vendor/sculptor/modules/roads/roadMeshesFromEntities';
import { buildBridgeMeshes } from '../editor/vendor/sculptor/modules/bridges/bridgeMeshes';
import type { RoadNetworkReport } from '../editor/vendor/sculptor/modules/roads/roadStats';
import type { TerrainSampler } from '../gen/terrainSampler';
import { BufferAttribute } from 'three';
import { MeshBuilder } from '../editor/vendor/roads/three/meshBuilder';
import { clayWithoutSides } from '../roads/sides';
import { buildRoadSides, type SidesResult } from '../roads/sideMeshes';

/** a geometry's attributes and index, as arrays */
export interface GeomData {
  attrs: { name: string; array: Float32Array | Uint8Array | Uint16Array | Uint32Array | Int8Array | Int16Array; itemSize: number; normalized: boolean }[];
  index: Uint32Array | Uint16Array | null;
  /** bounds, made here so the main thread never walks the vertices: sphere x, y, z, r; box min x, y, z, max x, y, z */
  sphere: [number, number, number, number];
  box: [number, number, number, number, number, number];
}

export interface DrawnRoadsResult {
  surfaces: GeomData | null;
  markings: GeomData | null;
  /** which road each surface triangle belongs to: an index into `ownerIds` */
  owners: Uint32Array;
  ownerIds: string[];
  props: { kind: string; matrices: Float32Array; colors: Float32Array | null; count: number }[];
  report: RoadNetworkReport;
  tris: number;
  /** the drains and trees of the roads whose sides are their own (src/roads/sideMeshes.ts): the editor writes them into
   *  the world edits */
  sides: SidesResult;
  /** the bridges (Clay's bridges module, with the roads they carry): their structure and their deck markings */
  bridges: { surfaces: GeomData | null; markings: GeomData | null; owners: Uint32Array; ownerIds: string[]; count: number; tris: number } | null;
}

/** each triangle's owner as an index into a list of ids */
function ownerList(list: readonly string[], transfer: Transferable[]): { owners: Uint32Array; ownerIds: string[] } {
  const ids = new Map<string, number>(), ownerIds: string[] = [], owners = new Uint32Array(list.length);
  list.forEach((id, i) => {
    let k = ids.get(id);
    if (k === undefined) { k = ownerIds.length; ids.set(id, k); ownerIds.push(id); }
    owners[i] = k;
  });
  transfer.push(owners.buffer);
  return { owners, ownerIds };
}

/** the game's ground under three.js (x, z): the height every road vertex stands at (as the city's roads do) */
function drapeOf(t: TerrainSampler): GroundDrape {
  return { sample: (x: number, z: number) => t.heightAt(x, -z), spacing: 2, step: 2 };
}

function pack(g: THREE.BufferGeometry, transfer: Transferable[]): GeomData | null {
  const pos = g.getAttribute('position');
  if (!pos || pos.count === 0) return null;
  const attrs: GeomData['attrs'] = [];
  for (const [name, a] of Object.entries(g.attributes)) {
    const at = a as THREE.BufferAttribute;
    const array = at.array as GeomData['attrs'][number]['array'];
    attrs.push({ name, array, itemSize: at.itemSize, normalized: at.normalized });
    transfer.push(array.buffer);
  }
  const index = g.index ? (g.index.array as Uint32Array | Uint16Array) : null;
  if (index) transfer.push(index.buffer);
  g.computeBoundingSphere();
  g.computeBoundingBox();
  const sp = g.boundingSphere!, bb = g.boundingBox!;
  return { attrs, index, sphere: [sp.center.x, sp.center.y, sp.center.z, sp.radius], box: [bb.min.x, bb.min.y, bb.min.z, bb.max.x, bb.max.y, bb.max.z] };
}

/** two of Clay's surface geometries as one (the same attributes), and their triangles' owners */
function merged(a: THREE.BufferGeometry, b: THREE.BufferGeometry): THREE.BufferGeometry {
  const n = a.getAttribute('position').count;
  for (const name of Object.keys(a.attributes)) {
    const x = a.getAttribute(name) as THREE.BufferAttribute, y = b.getAttribute(name) as THREE.BufferAttribute | undefined;
    if (!y) continue;
    const out = new Float32Array(x.array.length + y.array.length);
    out.set(x.array as Float32Array, 0); out.set(y.array as Float32Array, x.array.length);
    a.setAttribute(name, new (x.constructor as typeof THREE.BufferAttribute)(out, x.itemSize, x.normalized));
  }
  const ia = a.index!.array, ib = b.index!.array, idx = new Uint32Array(ia.length + ib.length);
  idx.set(ia, 0);
  for (let i = 0; i < ib.length; i++) idx[ia.length + i] = ib[i] + n;
  // (32-bit: the two together may pass 65,536 vertices, which a 16-bit index of Clay's would wrap)
  a.setIndex(new BufferAttribute(idx, 1));
  return a;
}

export function buildDrawnRoads(entities: EntityBase[], terrain: TerrainSampler, transfer: Transferable[]): DrawnRoadsResult {
  const drape = drapeOf(terrain);
  // (a road whose sides are its own is built by Clay without its kerbs, footways and planting: they are laid here, in
  // the order and at the heights its sides say: src/roads/sideMeshes.ts)
  const clay = entities.map((e) => (e.kind === 'road' && e.data.sides ? { ...e, data: clayWithoutSides(e.data) } : e));
  const clayBuilt = buildRoadMeshesFromEntities(clay, drape);
  const sideMesh = new MeshBuilder();
  const sides = buildRoadSides(entities, clayBuilt.network, drape, sideMesh);
  let built = clayBuilt;
  if (sideMesh.triangleCount > 0) {
    const g = sideMesh.toGeometry();
    built = { ...clayBuilt, surfaces: merged(clayBuilt.surfaces, g), surfaceOwners: [...clayBuilt.surfaceOwners, ...sideMesh.triangleOwners] };
    g.dispose();
  }
  const { owners, ownerIds } = ownerList(built.surfaceOwners, transfer);
  const props = built.props.map((b) => {
    // (the batch's arrays may be views of a shared buffer: copy what is ours)
    const matrices = b.matrices.slice(), colors = b.colors ? b.colors.slice() : null;
    transfer.push(matrices.buffer);
    if (colors) transfer.push(colors.buffer);
    return { kind: b.kind, matrices, colors, count: b.count };
  });
  const surfaces = pack(built.surfaces, transfer), markings = pack(built.markings, transfer);
  const tris = ((built.surfaces.index?.count ?? 0) + (built.markings.index?.count ?? 0)) / 3;
  built.surfaces.dispose();
  built.markings.dispose();
  // the bridges, over the same ground (and the roads they carry)
  let bridges: DrawnRoadsResult['bridges'] = null;
  if (entities.some((e) => e.kind === 'bridge')) {
    const b = buildBridgeMeshes(entities, drape);
    const bo = ownerList(b.surfaceOwners, transfer);
    bridges = { surfaces: pack(b.surfaces, transfer), markings: pack(b.markings, transfer), ...bo, count: b.stats.bridges, tris: b.stats.surfaceTriangles + b.stats.markingTriangles };
    b.surfaces.dispose();
    b.markings.dispose();
  }
  return {
    surfaces, markings, owners, ownerIds, props, tris, bridges, sides,
    report: { stats: built.stats, graph: built.graph, skipped: built.network.skipped, notes: built.notes },
  };
}
