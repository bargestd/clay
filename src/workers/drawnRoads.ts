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
import { CURB_W, clayWithoutSides, readSides, sidesFromClay } from '../roads/sides';
import { buildRoadSides, type SidesResult } from '../roads/sideMeshes';
import type { DecalMesh, SolidMesh } from '../gen/roads';
import { layTable, onRamp, rampBox, rampSignSpots, tableShape, type TableSink } from '../gen/roads';
import { DK, L } from '../gen/roadKinds';
import { flattenComposites } from '../editor/vendor/sculptor/modules/roads/compositeGroup';
import { ROAD_SURFACE_LIFT } from '../editor/vendor/roads/groundDrape';
import { surfaceBands } from '../editor/vendor/roads/roadClasses';
import { planJunctions } from '../editor/vendor/roads/three/junctions';
import { frameAt, pathLength, trimFrames, type PathFrame } from '../editor/vendor/roads/three/roadPath';
import type { RoadEdge, RoadNetwork } from '../editor/vendor/roads/three/network';
import { MIN_MEDIAN_WIDTH } from '../editor/vendor/roads/three/pavedAreas';
import type { BandStation } from '../editor/vendor/roads/three/curbs';
import { readRoadFurniture } from '../editor/vendor/roads/three/furnitureConfig';
import { CityDecals, CitySolid, NearestRoad, WHITE, convertClaySurfaces, emitCurb, emitStrip, markingDecals, paintOf, type CarriagewayVertex } from '../roads/cityMesh';
import { isSealed, lookOf, type RoadLook } from '../roads/look';
import { allBlockEdits } from '../gen/worldEdits';
import { DropField } from '../gen/drops';

/** a geometry's attributes and index, as arrays */
export interface GeomData {
  attrs: { name: string; array: Float32Array | Uint8Array | Uint16Array | Uint32Array | Int8Array | Int16Array; itemSize: number; normalized: boolean }[];
  index: Uint32Array | Uint16Array | null;
  /** bounds, made here so the main thread never walks the vertices: sphere x, y, z, r; box min x, y, z, max x, y, z */
  sphere: [number, number, number, number];
  box: [number, number, number, number, number, number];
}

/** the roads in the city's materials (Quality.drawnLook): src/roads/cityMesh.ts */
export interface CityRoads {
  /** carriageways, junctions, car parks, footways, verges: the road material, with its polygon offset */
  flat: SolidMesh | null;
  /** kerbs and the steps between bands: the street-detail road material */
  raised: SolidMesh | null;
  /** worn paint, gully grates, manholes, dust, ruts, patches */
  decals: DecalMesh | null;
}

export interface DrawnRoadsResult {
  surfaces: GeomData | null;
  markings: GeomData | null;
  /** (in the city's materials: these, and `surfaces` and `markings` are null; the owners are the flat mesh's) */
  city: CityRoads | null;
  /** which road each surface triangle belongs to: an index into `ownerIds` */
  owners: Uint32Array;
  ownerIds: string[];
  props: { kind: string; matrices: Float32Array; colors: Float32Array | null; count: number }[];
  report: RoadNetworkReport;
  tris: number;
  /** the drains and trees of the roads whose sides are their own (src/roads/sideMeshes.ts): the editor writes them into
   *  the world edits */
  sides: SidesResult;
  /** the speed ramps' warning signs (speedRamps): x, y (map metres, north), the ground's height, head (as the props'), each */
  rampSigns: Float32Array;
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

/** how the roads are drawn: in the city's materials (Quality.drawnLook), with road wear (Quality.roadWear on) */
export interface DrawnLook { city: boolean; wear: boolean }

export function buildDrawnRoads(entities: EntityBase[], terrain: TerrainSampler, transfer: Transferable[], look: DrawnLook = { city: false, wear: false }): DrawnRoadsResult {
  const drape = drapeOf(terrain);
  if (look.city) return buildCityRoads(entities, drape, transfer, look.wear);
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
  const props = propsOf(built, transfer);
  const surfaces = pack(built.surfaces, transfer), markings = pack(built.markings, transfer);
  const tris = ((built.surfaces.index?.count ?? 0) + (built.markings.index?.count ?? 0)) / 3;
  built.surfaces.dispose();
  built.markings.dispose();
  const bridges = bridgesOf(entities, drape, transfer);
  return {
    surfaces, markings, city: null, owners, ownerIds, props, tris, bridges, sides, rampSigns: new Float32Array(0),
    report: { stats: built.stats, graph: built.graph, skipped: built.network.skipped, notes: built.notes },
  };
}

/** an edge as its carriageway was drawn: its frames trimmed at the junctions, and where they start along its road */
interface Drawn { edge: RoadEdge; frames: readonly PathFrame[]; baseS: number }

/** the props' batches (the batch's arrays may be views of a shared buffer: copy what is ours) */
function propsOf(built: ReturnType<typeof buildRoadMeshesFromEntities>, transfer: Transferable[]): DrawnRoadsResult['props'] {
  return built.props.map((b) => {
    const matrices = b.matrices.slice(), colors = b.colors ? b.colors.slice() : null;
    transfer.push(matrices.buffer);
    if (colors) transfer.push(colors.buffer);
    return { kind: b.kind, matrices, colors, count: b.count };
  });
}

/** the bridges, over the same ground (and the roads they carry): Clay's look */
function bridgesOf(entities: EntityBase[], drape: GroundDrape, transfer: Transferable[]): DrawnRoadsResult['bridges'] {
  if (!entities.some((e) => e.kind === 'bridge')) return null;
  const b = buildBridgeMeshes(entities, drape);
  const bo = ownerList(b.surfaceOwners, transfer);
  const out = { surfaces: pack(b.surfaces, transfer), markings: pack(b.markings, transfer), ...bo, count: b.stats.bridges, tris: b.stats.surfaceTriangles + b.stats.markingTriangles };
  b.surfaces.dispose();
  b.markings.dispose();
  return out;
}

/**
 * What Clay is to build of a road in the city's look: everything but its kerbs, footways and raised median, which are
 * laid in the city's layout here (src/roads/sideMeshes.ts, raisedMedians); its trees stay Clay's where its sides are
 * not its own, set out as far from the road as its footway would have put them.
 */
function cityClayData(data: Readonly<Record<string, unknown>>): Record<string, unknown> {
  // (a road with sides of its own, or the drains given before sides could be set, has its trees laid with its sides)
  if (readSides(data)) { const d = clayWithoutSides(data); return { ...d, furniture: { ...(d.furniture as object), median: false } }; }
  const f = (data.furniture && typeof data.furniture === 'object' ? data.furniture : {}) as Record<string, unknown>;
  const cfg = readRoadFurniture(data), walked = cfg.sidewalks !== 'none' && cfg.sidewalkWidth > 0;
  const planting = { ...((f.planting as object) ?? {}), offset: cfg.planting.offset + (walked ? CURB_W + cfg.sidewalkWidth : 0) };
  return { ...data, furniture: { ...f, curbs: 'none', sidewalks: 'none', median: false, planting } };
}

/**
 * Clay's carriageway vertices, one each in the order its build emitted them (src/editor/vendor/roads/three/roadMeshes.ts:
 * every edge's bands, trimmed at the junctions, two vertices a frame), with the road coordinates the wear shader takes.
 * Checked against the mesh at every strip's ends: if Clay ever lays them out otherwise, none (every vertex is then laid
 * as a junction pad is: textured and worn, without lanes).
 */
function carriageway(network: RoadNetwork, P: ArrayLike<number>): { cw: CarriagewayVertex[]; edges: Drawn[] } {
  const { trims } = planJunctions(network);
  const cw: CarriagewayVertex[] = [], edges: Drawn[] = [];
  const near = (k: number, x: number, z: number) => k * 3 + 2 < P.length && Math.abs(P[k * 3] - x) < 1e-3 && Math.abs(P[k * 3 + 2] - z) < 1e-3;
  let ok = true;
  for (const edge of network.edges) {
    const trim = trims.get(edge.id) ?? { start: 0, end: 0 };
    const frames = edge.loop ? edge.frames : trimFrames(edge.frames, trim.start, edge.length - trim.end);
    if (frames.length < 2) continue;
    const baseS = (edge.sourceStartS ?? 0) + (edge.loop ? 0 : trim.start), p = edge.profile;
    edges.push({ edge, frames, baseS });
    const hw = p.carriagewayHalfWidth, inset = p.carriagewayHalfWidth - p.surfaceHalfWidth;
    for (const band of surfaceBands(p)) {
      const k0 = cw.length, f0 = frames[0], f1 = frames[frames.length - 1];
      for (const fr of frames) {
        const angle = Math.atan2(-fr.tz, fr.tx);
        for (const t of [band.from, band.to]) cw.push({ owner: edge.entityId, s: baseS + fr.s, t, hw, inset, band: band.kind, lanes: p.lanes, oneWay: p.oneWay, angle });
      }
      ok &&= near(k0, f0.x + f0.nx * band.from, f0.z + f0.nz * band.from) && near(cw.length - 1, f1.x + f1.nx * band.to, f1.z + f1.nz * band.to);
    }
  }
  return { cw: ok ? cw : [], edges };
}

/** a raised median's island where the road asks for one (Clay's furniture `median`, on a class with a median): kerbs
 *  facing each carriageway and the island between them, its ends closed */
function raisedMedians(edges: readonly Drawn[], raw: ReadonlyMap<string, EntityBase>, drape: GroundDrape,
  looks: (id: string) => RoadLook, raised: CitySolid, flat: CitySolid, wear: boolean, dropMedian: Set<string>): void {
  const ground = drape.sample;
  for (const { edge, frames, baseS } of edges) {
    const e = raw.get(edge.entityId), p = edge.profile;
    if (!e || !readRoadFurniture(e.data).median || p.medianWidth < MIN_MEDIAN_WIDTH) continue;
    dropMedian.add(edge.entityId);
    raised.owner = flat.owner = edge.entityId;
    const m = p.medianWidth / 2, look = looks(edge.entityId);
    const sides = readSides(e.data) ?? sidesFromClay(e.data), kerb = { ...sides.r.curb, h: Math.max(0.12, sides.r.curb.h) };
    const top = look.median === 'grass' ? kerb.h - 0.04 : kerb.h - 0.02;
    const at = (fr: PathFrame, lat: number): BandStation => {
      const x = fr.x + fr.nx * lat, z = fr.z + fr.nz * lat, y = ground(x, z) + ROAD_SURFACE_LIFT;
      return { s: fr.s, x: fr.x, z: fr.z, nx: fr.nx, nz: fr.nz, kerbLateral: lat, datumY: y, innerY: y, outerY: y, pavedWidth: 0 };
    };
    for (const side of [-1, 1] as const) emitCurb(raised, frames.map((fr) => at(fr, side * m)), side > 0 ? -1 : 1, kerb, wear, baseS);
    const inner = m - CURB_W;
    if (inner <= 0.05) continue;
    const paint = look.median === 'grass' ? { layer: L.turf, col: () => WHITE, flagged: false }
      : paintOf(look.median === 'pavers' ? 'pavers' : 'concrete', look, wear);
    const yAt = (q: BandStation, o: number) => { const x = q.x + q.nx * o, z = q.z + q.nz * o; return ground(x, z) + ROAD_SURFACE_LIFT + top; };
    const centre = frames.map((fr) => at(fr, 0));
    emitStrip(flat, centre, 1, -inner, inner, Math.max(1, Math.ceil((2 * inner) / 1.5)), yAt, paint);
    // the island's two ends: from the road up to its top, across it
    for (const [q, dir] of [[centre[0], -1], [centre[centre.length - 1], 1]] as const) {
      const fr = frameAt(frames, q.s), a = q.x - q.nx * inner, b = q.z - q.nz * inner, c = q.x + q.nx * inner, d = q.z + q.nz * inner;
      const ya = ground(a, b) + ROAD_SURFACE_LIFT, yc = ground(c, d) + ROAD_SURFACE_LIFT;
      const v = [raised.v(a, ya, b, L.concreteOld, WHITE), raised.v(c, yc, d, L.concreteOld, WHITE), raised.v(c, yc + top, d, L.concreteOld, WHITE), raised.v(a, ya + top, b, L.concreteOld, WHITE)];
      raised.quadFacing(v[0], v[1], v[2], v[3], fr.tx * dir, fr.tz * dir);
    }
  }
}

/**
 * The speed ramps put on the roads' points (Clay's furniture `speedRamps`: Kobina, 5 Dec 2026): Ghana's paved table
 * across the road at the point's station (src/gen/roads.ts layTable, as the city's ramps), kerb to kerb, in two where a
 * raised median parts it; and its two warning signs (x, y, ground, head each into `signs`), 15 m before it on the
 * traffic's right, past the kerb. A ramp in a junction's trimmed end is in no edge's frames: none is laid.
 */
function speedRamps(edges: readonly Drawn[], raw: ReadonlyMap<string, EntityBase>, network: RoadNetwork, drape: GroundDrape,
  solid: CitySolid, signs: number[], boxes: number[]): void {
  // (in the raised mesh: the street detail's material, as the city's ramps; in the flat mesh, the road chunks' own
  // material, the same concrete came out brown as earth: the look check, 5 Dec 2026)
  const sink: TableSink = {
    v: (x, y, h, layer, col) => solid.v(x, h, -y, layer, col),
    up: (a, b, c, d) => solid.quadUp(a, b, c, d),
    // (an end looks out across the road: its facing is set for each ramp, below)
    end: () => undefined,
  };
  /** the road's top under map (x, y): the ground the drawn roads stand on, and their lift */
  const top = (x: number, y: number) => drape.sample(x, -y) + ROAD_SURFACE_LIFT;
  for (const { edge, frames, baseS } of edges) {
    const e = raw.get(edge.entityId);
    if (!e) continue;
    const furniture = readRoadFurniture(e.data);
    const stations = furniture.speedRamps.length ? network.sourceById?.get(edge.entityId)?.controlStations : undefined;
    if (!stations) continue;
    const len = pathLength(frames), p = edge.profile;
    const half = Math.max(1, p.surfaceHalfWidth - 0.05), m = furniture.median && p.medianWidth >= MIN_MEDIAN_WIDTH ? p.medianWidth / 2 : 0;
    solid.owner = edge.entityId;
    // (where the road's ramps are on this edge: a row of them is signed once)
    const rampXY: number[] = [];
    for (const r of furniture.speedRamps) {
      const s = (stations[r.node] ?? NaN) - baseS;
      if (s >= 0 && s <= len) { const fr = frameAt(frames, s); rampXY.push(fr.x, -fr.z); }
    }
    for (const r of furniture.speedRamps) {
      const s = (stations[r.node] ?? NaN) - baseS;
      if (!(s >= 0 && s <= len)) continue;
      // (map metres: x east, y north; three.js z is south)
      const fr = frameAt(frames, s), x = fr.x, y = -fr.z, tx = fr.tx, ty = -fr.tz;
      const ax = -ty, ay = tx;
      sink.end = (a, b, c, d, side) => solid.quadFacing(a, b, c, d, side * ax, -side * ay);
      let seed = 2166136261;
      for (let i = 0; i < e.id.length; i++) seed = Math.imul(seed ^ e.id.charCodeAt(i), 16777619);
      seed = (seed + r.node * 7919) >>> 0;
      // (its look as set in the editor: Ghana's usual where unset)
      const t = tableShape({ high: r.high ?? 0, top: r.top ?? 0, slope: r.slope ?? 0, across: r.across ?? 0 }, half), hw = t.across;
      if (m > 0 && hw > m + 0.5) { layTable(sink, top, x, y, tx, ty, -hw, -m, t, seed); layTable(sink, top, x, y, tx, ty, m, hw, t, seed + 1); }
      else layTable(sink, top, x, y, tx, ty, -hw, hw, t, seed);
      // (the road's painted lines stop at it: markingDecals)
      rampBox(boxes, x, y, tx, ty, t.half + t.ramp, hw);
      const k0 = signs.length;
      rampSignSpots(x, y, tx, ty, p.surfaceHalfWidth, signs, rampXY);
      // (each spot x, y, head: the ground's height put in after its y)
      const spots = signs.splice(k0);
      for (let k = 0; k < spots.length; k += 3) signs.push(spots[k], spots[k + 1], drape.sample(spots[k], -spots[k + 1]), spots[k + 2]);
    }
  }
}

/** a small deterministic random stream (mulberry32) */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** the carriageways' own decals: manhole covers down the lanes, wheel ruts on laterite and gravel, and without road wear
 *  (Low, Medium) the patches and potholes the wear shader would draw (src/gen/roads.ts: the city's) */
function carriagewayDecals(edges: readonly Drawn[], drape: GroundDrape, looks: (id: string) => RoadLook,
  d: CityDecals, wear: boolean): void {
  const ground = drape.sample, y = (x: number, z: number) => ground(x, z) + ROAD_SURFACE_LIFT + 0.02;
  for (const { edge, frames, baseS } of edges) {
    const look = looks(edge.entityId), p = edge.profile, len = pathLength(frames), sealed = isSealed(look.material);
    let h = 2166136261;
    for (let i = 0; i < edge.id.length; i++) h = Math.imul(h ^ edge.id.charCodeAt(i), 16777619);
    const rand = rng((h ^ (look.seed * 7919)) >>> 0), lw = p.laneWidth, half = p.carriagewayHalfWidth;
    const laneAt = (k: number) => -half + (k + 0.5) * (2 * half / Math.max(1, p.lanes));
    if (sealed && look.manholes) {
      for (let s = 8 + rand() * 40; s < len - 4; s += 70 * (0.8 + 0.4 * rand())) {
        if (rand() > 0.55) continue;
        const fr = frameAt(frames, s), t = laneAt(Math.floor(rand() * p.lanes)) + (rand() - 0.5) * 0.4 * lw;
        const x = fr.x + fr.nx * t, z = fr.z + fr.nz * t;
        d.blob(x, y(x, z), z, fr.tx, fr.tz, 0.36, 0.36, DK.manhole, 230, look.seed);
      }
    }
    if (!sealed && look.ruts) {
      // two wheel paths a lane, compacted and darker (DK.rut: across -1..1)
      for (let k = 0; k < p.lanes; k++) for (const o of [-0.8, 0.8]) {
        const t = laneAt(k) + o;
        let prev: [number, number] | null = null;
        for (const fr of frames) {
          const ax = fr.x + fr.nx * (t - 0.28), az = fr.z + fr.nz * (t - 0.28), bx = fr.x + fr.nx * (t + 0.28), bz = fr.z + fr.nz * (t + 0.28);
          const a = d.v(ax, y(ax, az), az, baseS + fr.s, -1, DK.rut, 255, look.seed, 0), b = d.v(bx, y(bx, bz), bz, baseS + fr.s, 1, DK.rut, 255, look.seed, 0);
          if (prev) d.quadUp(prev[0], prev[1], b, a);
          prev = [a, b];
        }
      }
    }
    if (!wear && sealed && look.wear > 0.05) {
      for (let n = Math.round((len / 28) * look.wear * (0.6 + 0.8 * rand())); n > 0; n--) {
        const s = 2 + rand() * Math.max(0, len - 4), fr = frameAt(frames, s), t = (rand() * 2 - 1) * Math.max(0, half - 0.8);
        const x = fr.x + fr.nx * t, z = fr.z + fr.nz * t, hole = look.wear > 0.45 && rand() < 0.35;
        if (hole) { const r = 0.25 + 0.35 * rand(); d.blob(x, y(x, z), z, fr.tx, fr.tz, r, r * (0.7 + 0.3 * rand()), DK.pothole, 230, look.seed); }
        else d.blob(x, y(x, z) - 0.004, z, fr.tx, fr.tz, 0.6 + 1.0 * rand(), 0.4 + 0.6 * rand(), DK.patch, 200, Math.floor(rand() * 256));
      }
    }
  }
}

/**
 * The roads in the city's materials (src/roads/cityMesh.ts): Clay lays the network out without kerbs, footways or
 * raised medians; its carriageways, junction pads and car parks become the flat mesh, every road's sides and raised
 * medians are laid in the city's layout, its painted lines become worn paint, and the carriageways get their manholes,
 * ruts and patches. Its street furniture (lamps, signals, shelters, Clay's trees) and the bridges are as before.
 */
function buildCityRoads(entities: EntityBase[], drape: GroundDrape, transfer: Transferable[], wear: boolean): DrawnRoadsResult {
  const clay = entities.map((e) => (e.kind === 'road' && (e.data.primitive ?? 'road') === 'road' ? { ...e, data: cityClayData(e.data) } : e));
  const built = buildRoadMeshesFromEntities(clay, drape);
  const raw = new Map(flattenComposites(entities).map((e) => [e.id, e] as const));
  const lookCache = new Map<string, RoadLook>();
  const looks = (id: string): RoadLook => {
    let l = lookCache.get(id);
    if (!l) lookCache.set(id, (l = lookOf(id, raw.get(id)?.data ?? {})));
    return l;
  };
  const flat = new CitySolid(wear), raised = new CitySolid(wear), decals = new CityDecals();
  const P = built.surfaces.getAttribute('position')?.array ?? new Float32Array(0);
  const { cw, edges } = carriageway(built.network, P);
  const dropMedian = new Set<string>();
  raisedMedians(edges, raw, drape, looks, raised, flat, wear, dropMedian);
  const signs: number[] = [], rampBoxes: number[] = [];
  speedRamps(edges, raw, built.network, drape, raised, signs, rampBoxes);
  convertClaySurfaces(flat, built.surfaces, built.surfaceOwners, cw, looks, wear, dropMedian);
  // (the dropped kerbs placed in the editor, from the world edits the page last sent this worker)
  const placed = Object.values(allBlockEdits()).flatMap((b) => b.drops ?? []);
  const drops = placed.length ? new DropField(placed) : null;
  const sides = buildRoadSides(entities, built.network, drape, new MeshBuilder(), { flat, raised, decals, wear, looks, drops });
  // the painted lines: each to the road whose centre line is nearest
  const nearest = new NearestRoad();
  for (const e of built.network.edges) for (const fr of e.frames) nearest.add(fr.x, fr.z, e.entityId);
  markingDecals(decals, built.markings, nearest, looks, rampBoxes.length ? (x, z) => onRamp(x, -z, rampBoxes) : undefined);
  carriagewayDecals(edges, drape, looks, decals, wear);
  const tris = flat.triangles + raised.triangles + decals.count;
  const { owners, ownerIds } = ownerList(flat.owners, transfer);
  const city: CityRoads = { flat: flat.out(transfer), raised: raised.out(transfer), decals: decals.out(transfer) };
  const props = propsOf(built, transfer);
  const rampSigns = Float32Array.from(signs);
  transfer.push(rampSigns.buffer);
  built.surfaces.dispose();
  built.markings.dispose();
  return {
    surfaces: null, markings: null, city, owners, ownerIds, props, tris, bridges: bridgesOf(entities, drape, transfer), sides, rampSigns,
    report: { stats: built.stats, graph: built.graph, skipped: built.network.skipped, notes: built.notes },
  };
}
