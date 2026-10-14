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

export function buildDrawnRoads(entities: EntityBase[], terrain: TerrainSampler, transfer: Transferable[]): DrawnRoadsResult {
  const drape = drapeOf(terrain);
  const built = buildRoadMeshesFromEntities(entities, drape);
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
    surfaces, markings, owners, ownerIds, props, tris, bridges,
    report: { stats: built.stats, graph: built.graph, skipped: built.network.skipped, notes: built.notes },
  };
}
