// The sides of the roads drawn in the editor whose sides are their own (src/roads/sides.ts), laid out in the worker that
// meshes the roads (src/workers/drawnRoads.ts), after Clay's road system has built them without kerbs, footways or
// planting. Edge by edge as Clay's furniture is (src/vendor/roads/three/furnitureMeshes.ts): the same trim at the
// junctions (planJunctions), the same stations, the same bus bays pushing everything on their side outward; and with
// Clay's own pieces: its kerb section (emitCurb), its footway's bedding and blocks (emitPavedBase, emitPavingBlocks), its
// bay hardstanding (emitBayFill). Into a builder of Clay's, merged into the roads' one surface mesh: no draw is added.
// Where two bands meet at different heights, or the last one stands above the ground, a face closes the step.
// The drains and trees come back as records: the editor writes them into the world edits (drains: src/gen/drains.ts;
// trees: placed plants, src/gen/worldEditsPlants.ts), so the game builds them as it builds the others.
// In the city's materials (Quality.drawnLook: src/roads/cityMesh.ts) the same stations take the city's pieces instead:
// kerbstones of the side's section and paint, its footway's paving, a grassed or bare verge, gully grates in front of
// the kerbs and dust where there is none; and every road's sides are laid here, its own or those Clay's furniture
// would have given it (Clay then plants its trees).
import type { EntityBase } from '@sculptor/core/types';
import type { DrainLine } from '../data/worldEdits';
import { flattenComposites } from '../vendor/sculptor/modules/roads/compositeGroup';
import type { GroundDrape } from '../vendor/roads/groundDrape';
import { ROAD_SURFACE_LIFT } from '../vendor/roads/groundDrape';
import { MeshBuilder, linearRgb } from '../vendor/roads/three/meshBuilder';
import type { RoadEdge, RoadNetwork } from '../vendor/roads/three/network';
import { planJunctions } from '../vendor/roads/three/junctions';
import { frameAt, pathLength, trimFrames, type PathFrame } from '../vendor/roads/three/roadPath';
import { DEFAULT_CURB, emitCurb, stationPoint, type BandStation, type CurbSpec } from '../vendor/roads/three/curbs';
import { emitPavedBase, emitPavingBlocks, pavingBlocks } from '../vendor/roads/three/paving';
import { emitBayFill, type PavedBandPlan } from '../vendor/roads/three/pavedAreas';
import { readRoadFurniture, type RoadFurnitureConfig } from '../vendor/roads/three/furnitureConfig';
import { bayBreakStations, bayDepthAt, busBaysOnRoad, clipBayToEdge, type BusBay } from '../vendor/roads/busStops';
import { FurnitureBudget, stepsAcross } from '../vendor/roads/furnitureLimits';
import { CURB_BACK, readSides, sideBands, sidesFromClay, type RoadSides, type SideBand, type SideSpec } from './sides';
import { DK } from '../gen/roadKinds';
import { CitySolid, CityDecals, WHITE, emitCurb as cityCurb, emitRiser, emitStrip, paintOf } from './cityMesh';
import { isSealed, type RoadLook } from './look';
import { L } from '../gen/roadKinds';
import type { DropField } from '../gen/drops';

/** the city's layout to lay the sides in (Quality.drawnLook): the flat surfaces (footways, verges, gutters, bays: the
 *  road material, with its polygon offset), the raised ones (kerbs, steps), the decals; road wear on or not; each road's
 *  look */
export interface CitySides { flat: CitySolid; raised: CitySolid; decals: CityDecals; wear: boolean; looks: (id: string) => RoadLook;
  /** the dropped kerbs placed in the editor (src/gen/drops.ts), or null with none */
  drops?: DropField | null;
  /** the road's surface over the ground (m; none: as Clay lays them) */
  lift?: number }

/** what of a road's piece its sides read: a network's edge, or a project's own (src/roads/own/lay.ts) */
export interface SideEdge { readonly id: string; readonly entityId: string; readonly profile: Pick<RoadEdge['profile'], 'surfaceHalfWidth' | 'surfaceColor'> }

/** a tree on a road's side, as a placed plant (local metres); `id` road:<road>:<edge>:<side>:<n> */
export interface SideTree { id: string; x: number; y: number; sp: number; k: number; tone: number }
export interface SidesResult {
  drains: DrainLine[];
  trees: SideTree[];
  /** the roads whose sides are their own (their drains and trees are these) */
  roads: string[];
}

const RISER_RGB = linearRgb('#8f8c86');

/** a small deterministic random stream (mulberry32) */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const hashOf = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

/** a line with the points that lie on a straight run (within `tol` m) taken out */
function thin(q: [number, number][], tol: number): [number, number][] {
  if (q.length < 3) return q;
  const out: [number, number][] = [q[0]];
  let a = 0;
  const off = (k: number, i: number) => {
    const [ax, ay] = q[a], ex = q[i][0] - ax, ey = q[i][1] - ay, l2 = ex * ex + ey * ey || 1e-9;
    const t = Math.max(0, Math.min(1, ((q[k][0] - ax) * ex + (q[k][1] - ay) * ey) / l2));
    return Math.hypot(ax + ex * t - q[k][0], ay + ey * t - q[k][1]);
  };
  for (let i = 2; i < q.length; i++) {
    let ok = true;
    for (let k = a + 1; k < i && ok; k++) ok = off(k, i) <= tol;
    if (!ok) { out.push(q[i - 1]); a = i - 1; }
  }
  out.push(q[q.length - 1]);
  return out;
}

/** a road's sides as Clay's furniture would give them, its planting left to Clay (the city's look lays every road's) */
function clayLaid(data: Readonly<Record<string, unknown>>): RoadSides {
  const s = sidesFromClay(data);
  return { l: { ...s.l, on: { ...s.l.on, plants: false } }, r: { ...s.r, on: { ...s.r.on, plants: false } } };
}

/** the sides of every road that has its own (in the city's layout, `city`: every road's), built into `surfaces` (or the
 *  city's meshes: owned by their roads); their drains and trees */
export function buildRoadSides(entities: readonly EntityBase[], network: RoadNetwork, drape: GroundDrape, surfaces: MeshBuilder, city: CitySides | null = null): SidesResult {
  const out: SidesResult = { drains: [], trees: [], roads: [] };
  const own = new Map<string, { s: RoadSides; f: RoadFurnitureConfig }>();
  for (const e of flattenComposites(entities)) {
    if (e.kind !== 'road' || !e.visible) continue;
    const s = readSides(e.data) ?? (city && (e.data.primitive ?? 'road') === 'road' ? clayLaid(e.data) : null);
    if (s) own.set(e.id, { s, f: readRoadFurniture(e.data) });
  }
  if (!own.size) return out;
  out.roads = [...own.keys()];
  const { trims } = planJunctions(network);
  const budget = new FurnitureBudget();
  for (const edge of network.edges) {
    const r = own.get(edge.entityId);
    if (!r) continue;
    // the edge as the carriageway drew it (Clay's trim at the junctions)
    const trim = trims.get(edge.id) ?? { start: 0, end: 0 };
    const frames = edge.loop ? edge.frames : trimFrames(edge.frames, trim.start, edge.length - trim.end);
    if (frames.length < 2) continue;
    const baseS = (edge.sourceStartS ?? 0) + (edge.loop ? 0 : trim.start);
    const length = pathLength(frames);
    const source = network.sourceById?.get(edge.entityId);
    const bays = source
      ? busBaysOnRoad(r.f.busStops, source.controlStations, r.f.busStop, budget, `bus stops on ${edge.entityId}`)
        .map((b) => clipBayToEdge(b, baseS, length)).filter((b): b is BusBay => b !== null)
      : [];
    surfaces.setOwner(edge.entityId);
    surfaces.setRoughness(1);
    if (city) city.flat.owner = city.raised.owner = edge.entityId;
    for (const [key, side] of [['l', -1], ['r', 1]] as const) {
      const spec = r.s[key], bands = sideBands(spec);
      if (city) sideDecals(edge, frames, length, bays, side, spec, bands, r.f, drape, city, baseS);
      if (!bands.length) continue;
      side1(edge, frames, length, bays, side, key, spec, bands, r.f, drape, surfaces, budget, out, city, baseS);
    }
  }
  return out;
}

/** a small deterministic random stream for an edge's side */
const sideRng = (edge: SideEdge, side: number, seed: number) => rng(hashOf(`${edge.id}:${side}:${seed}`));

/**
 * The city's decals along one side of an edge: gully grates in front of a kerb that meets the road (every 26 m or
 * so, none in a bus bay), and where no kerb does, dust swept to the edge of a sealed road or spilling off an unsealed
 * one (src/gen/roads.ts: the city's grates and edge dust).
 */
export function sideDecals(edge: SideEdge, frames: readonly PathFrame[], length: number, bays: readonly BusBay[], side: -1 | 1, spec: SideSpec, bands: readonly SideBand[],
  f: RoadFurnitureConfig, drape: GroundDrape, city: CitySides, baseS: number): void {
  const gutter = spec.curb.gutter;
  const look = city.looks(edge.entityId), ground = drape.sample, half = edge.profile.surfaceHalfWidth;
  const LIFT = city.lift ?? ROAD_SURFACE_LIFT;
  const sealed = isSealed(look.material), curbFirst = bands[0]?.item === 'curb', rand = sideRng(edge, side, look.seed);
  if (curbFirst && sealed && look.grates) {
    for (let s = 6 + rand() * 20; s < length - 3; s += 26 * (0.8 + 0.4 * rand())) {
      if (bayDepthAt(s, bays, side, f.busStop.bayDepth) > 0.01) continue;
      const fr = frameAt(frames, s), L0 = half - (gutter ? 0.15 : 0.32);
      const x = fr.x + fr.nx * side * L0, z = fr.z + fr.nz * side * L0;
      city.decals.blob(x, ground(x, z) + LIFT + (gutter ? 0.03 : 0.02), z, fr.tx, fr.tz, 0.48, 0.24, DK.grate, 230, look.seed);
    }
  }
  if (!curbFirst && look.dust) {
    // (per station: from the edge (across 0) to 1.2 m in from it (across 1), or out onto the ground off an unsealed road)
    const fade = Math.round(255 * (0.45 + 0.5 * look.wear));
    let prev: [number, number] | null = null;
    for (let i = 0; i < frames.length; i++) {
      const fr = frames[i];
      if (bayDepthAt(fr.s, bays, side, f.busStop.bayDepth) > 0.01) { prev = null; continue; }
      const ex = fr.x + fr.nx * side * half, ez = fr.z + fr.nz * side * half;
      const iL = sealed ? half - 1.2 : half + 1.2, ix = fr.x + fr.nx * side * iL, iz = fr.z + fr.nz * side * iL;
      const ey = ground(ex, ez) + (sealed ? LIFT + 0.02 : 0.03), iy = ground(ix, iz) + (sealed ? LIFT + 0.02 : 0.03);
      const a = city.decals.v(ex, ey, ez, baseS + fr.s, 0, DK.dust, fade, look.seed, sealed ? 0 : 1);
      const b = city.decals.v(ix, iy, iz, baseS + fr.s, 1, DK.dust, fade, look.seed, sealed ? 0 : 1);
      if (prev) city.decals.quadUp(prev[0], prev[1], b, a);
      prev = [a, b];
    }
  }
}

/** a mesh of Clay's in the city's layout, in one layer and colour (a bus bay's hardstanding) */
function claySurface(mb: MeshBuilder, m: CitySolid, layer: number, col: [number, number, number], flagged: boolean, flag = 1): void {
  const base = m.nv, P = mb.positions;
  for (let k = 0; k < P.length; k += 3) {
    if (flagged) m.v(P[k], P[k + 1], P[k + 2], layer, col, 0, 0, 0, flag); else m.v(P[k], P[k + 1], P[k + 2], layer, col);
  }
  for (let t = 0; t < mb.indices.length; t += 3) m.tri(base + mb.indices[t], base + mb.indices[t + 1], base + mb.indices[t + 2]);
}

/** one side of one edge (stations as far apart as the ground asks, `drape.step`; on ground with none to follow, Infinity, the line's own) */
export function side1(edge: SideEdge, frames: readonly PathFrame[], length: number, bays: readonly BusBay[], side: -1 | 1, key: 'l' | 'r', spec: SideSpec,
  bands: readonly SideBand[], f: RoadFurnitureConfig, drape: GroundDrape, surfaces: MeshBuilder, budget: FurnitureBudget, out: SidesResult,
  city: CitySides | null, baseS: number): void {
  const ground = drape.sample, half = edge.profile.surfaceHalfWidth, what = `sides of ${edge.id} (${key})`, LIFT = city?.lift ?? ROAD_SURFACE_LIFT;
  // stations: the drape's step, and every bay's four corners on this side (so a taper's corner is not rounded off)
  const ss: number[] = [];
  if (Number.isFinite(drape.step)) {
    const count = stepsAcross(length, Math.max(1, drape.step), 'stations', what, budget);
    for (let i = 0; i <= count; i++) ss.push((length * i) / Math.max(1, count));
  } else for (const fr of frames) ss.push(fr.s);
  for (const s of bayBreakStations(bays, side)) if (s > 1e-6 && s < length - 1e-6) ss.push(s);
  // and where the kerb passes a dropped kerb's breaks (its flush part, its tapers, its ramp's ends)
  const drops = city?.drops && !city.drops.empty ? city.drops : null;
  if (drops) {
    const face = (s: number): [number, number] => { const fr = frameAt(frames, s), p = { x: fr.x + fr.nx * side * (half + 0.05), z: fr.z + fr.nz * side * (half + 0.05) }; return [p.x, -p.z]; };
    for (const s of drops.stations(face, length, 1)) if (s > 1e-6 && s < length - 1e-6) ss.push(s);
  }
  ss.sort((a, b) => a - b);
  const sList = ss.filter((s, i) => i === 0 || s - ss[i - 1] > 1e-4);

  const first = bands[0], curbFirst = first.item === 'curb';
  /** per band, its stations; per boundary between bands (and the outer edge), the heights either side of it */
  const st: BandStation[][] = bands.map(() => []);
  const edgeSt: BandStation[] = [];
  const steps: { L: number; a: number; b: number; x: number; z: number; nx: number; nz: number }[][] = bands.map(() => []);
  const roadStep: typeof steps[number] = [];
  const drainPts: [number, number][] = [];
  const at = (fr: PathFrame, L: number) => ({ x: fr.x + fr.nx * L, z: fr.z + fr.nz * L });

  for (const s of sList) {
    const fr = frameAt(frames, s), disp = bayDepthAt(s, bays, side, f.busStop.bayDepth), edgeL = half + disp;
    const e = at(fr, side * edgeL), roadY = ground(e.x, e.z) + LIFT;
    edgeSt.push({ s, x: fr.x, z: fr.z, nx: fr.nx, nz: fr.nz, kerbLateral: side * edgeL, datumY: roadY, innerY: roadY, outerY: roadY, pavedWidth: 0 });
    let prevTop = roadY;
    bands.forEach((b, i) => {
      const iL = edgeL + b.from, oL = edgeL + b.to, ip = at(fr, side * iL), op = at(fr, side * oL);
      const gI = ground(ip.x, ip.z), gO = ground(op.x, op.z);
      let innerY = roadY + b.rise, outerY = innerY;
      if (b.item === 'footway') outerY = Math.max(innerY, gO + LIFT + b.rise);
      if (b.item === 'plants') { innerY = gI; outerY = gO; }
      st[i].push({ s, x: fr.x, z: fr.z, nx: fr.nx, nz: fr.nz, kerbLateral: side * iL, datumY: roadY, innerY, outerY, pavedWidth: oL - iL });
      // the step into this band: from what is before it (the road, or the band before) to its inner edge; a drain's top
      // is its rim, and where a drain is the higher side its own wall closes the step
      const rim = roadY + b.rise;
      const inTop = b.item === 'curb' ? roadY : b.item === 'drain' ? rim : innerY;
      const prev = i > 0 ? bands[i - 1].item : null;
      const drainHigher = (b.item === 'drain' && inTop > prevTop) || (prev === 'drain' && prevTop > inTop);
      if (!drainHigher && !(prev === 'curb' && b.item === 'footway')) {
        (i === 0 ? roadStep : steps[i - 1]).push({ L: iL, a: prevTop, b: inTop, ...ip, nx: fr.nx, nz: fr.nz });
      }
      prevTop = b.item === 'curb' ? roadY + b.rise - CURB_BACK : b.item === 'drain' ? rim : outerY;
      // the outer edge of the last band: down to the ground
      if (i === bands.length - 1 && b.item !== 'drain' && b.item !== 'plants') steps[i].push({ L: oL, a: prevTop, b: gO - 0.1, ...op, nx: fr.nx, nz: fr.nz });
      if (b.item === 'drain') {
        const c = at(fr, side * (iL + (oL - iL) / 2));
        drainPts.push([+c.x.toFixed(2), +(-c.z).toFixed(2)]);
      }
    });
  }

  // ---- the bands
  const curbSpec = (b: SideBand): CurbSpec => ({ ...DEFAULT_CURB, reveal: b.rise, gutterWidth: curbFirst && b === first ? DEFAULT_CURB.gutterWidth : 0, gutterDrop: curbFirst && b === first ? DEFAULT_CURB.gutterDrop : 0 });
  bands.forEach((b, i) => {
    const s = st[i];
    if (s.length < 2) return;
    if (city) {
      const look = city.looks(edge.entityId);
      if (b.item === 'curb') {
        cityCurb(city.raised, s, side, spec.curb, city.wear, baseS, drops ? (q) => { const p = stationPoint(q, side, 0); return drops.kerb(p.x, -p.z); } : undefined);
        // a concrete gutter in front of a kerb that meets the road
        if (b === first && spec.curb.gutter) emitStrip(city.flat, s, side, -0.3, 0, 1, (q) => q.datumY + 0.012, { layer: L.concreteClean, col: () => WHITE, flagged: false });
      } else if (b.item === 'footway') {
        const w = b.to - b.from, lay = (q: BandStation, o: number) => q.innerY + (q.outerY - q.innerY) * Math.min(1, o / Math.max(1e-6, q.pavedWidth));
        // (down to the road's level at a dropped kerb, split across so its ramp runs between the breaks)
        const near = drops && s.some((q) => { const p = stationPoint(q, side, w / 2); return drops.near(p.x - w, -p.z - w, p.x + w, -p.z + w); }) ? drops : null;
        const y = near ? (q: BandStation, o: number) => { const h = lay(q, o), p = stationPoint(q, side, o); return h - near.pave(p.x, -p.z) * Math.max(0, h - q.datumY - 0.01); } : lay;
        emitStrip(city.flat, s, side, 0, w, near ? Math.max(1, Math.ceil(w / 0.4)) : 1, y, paintOf(spec.footway.pave, look, city.wear, spec.footway.pavers));
        if (near) tactileStrips(city, s, side, w, y, near);
      } else if (b.item === 'plants' && spec.plants.ground !== 'terrain') {
        const w = b.to - b.from;
        emitStrip(city.flat, s, side, 0, w, Math.max(1, Math.ceil(w / 1.5)), (q, o) => { const p = stationPoint(q, side, o); return drape.sample(p.x, p.z) + 0.03; },
          { layer: spec.plants.ground === 'grass' ? L.turf : L.laterite, col: () => WHITE, flagged: false });
      }
      return;
    }
    if (b.item === 'curb') emitCurb(surfaces, s, side, curbSpec(b));
    else if (b.item === 'footway') {
      emitPavedBase(surfaces, s, side, 0, f.paving.baseColor);
      emitPavingBlocks(surfaces, s, pavingBlocks(length, b.to - b.from, f.paving, budget, what), side, 0, f.paving);
    }
  });
  // ---- the bus bays' hardstanding, between the running lane and the displaced first band
  if (bays.some((b) => b.side === side) && edgeSt.length >= 2) {
    const plan: PavedBandPlan = { kind: 'sidewalk', side, kerbLateral: side * half, outward: side, width: 0, curb: curbFirst };
    const spec = curbFirst ? curbSpec(first) : { ...DEFAULT_CURB, gutterWidth: 0 };
    const into = city ? new MeshBuilder() : surfaces;
    for (const bay of bays) if (bay.side === side) emitBayFill(into, edgeSt, plan, bay, half, spec, edge.profile.surfaceColor);
    if (city) {
      const look = city.looks(edge.entityId), p = paintOf(look.material, look, city.wear);
      claySurface(into, city.flat, p.layer, p.col(Math.atan2(frames[0].nx, frames[0].nz)), p.flagged, p.flag);
    }
  }
  // ---- the steps between bands, the road's edge and the last band's outer edge: upright faces towards the lower side
  // (a raised side's top lowered where a dropped kerb lowers its footway)
  const walkRise = spec.on.curb ? spec.curb.h - CURB_BACK : 0;
  for (const run of [roadStep, ...steps]) {
    if (drops && walkRise > 0.02) for (const p of run) {
      const f = drops.pave(p.x, -p.z);
      if (f > 0) { const d = f * (walkRise - 0.01); if (p.a > p.b) p.a = Math.max(p.b, p.a - d); else p.b = Math.max(p.a, p.b - d); }
    }
    if (city) emitRiser(city.raised, run, side); else riser(surfaces, run, side);
  }

  // ---- the drain: along the middle of its band, at the road's height or the footway's (src/gen/drains.ts builds it)
  const db = bands.find((b) => b.item === 'drain');
  if (db && drainPts.length >= 2) {
    out.drains.push({ id: `${edge.entityId}:${edge.id}:${key}`, road: `${edge.entityId}:${key}`, pts: thin(drainPts, 0.03), ...spec.drain, h: +(LIFT + db.rise).toFixed(3) });
  }
  // ---- the trees: along the middle of their verge, kept off the bays and the junctions' ends
  const pb = bands.find((b) => b.item === 'plants');
  if (pb) {
    const p = spec.plants, rand = rng(hashOf(`${edge.id}:${key}`));
    let n = 0;
    for (let s = p.every / 2; s < length - 2; s += p.every) {
      const sj = Math.min(length - 2, Math.max(2, s + (rand() - 0.5) * p.every * 0.4 * p.jitter));
      if (bays.some((b) => b.side === side && sj > b.startS - 2 && sj < b.endS + 2)) { rand(); rand(); continue; }
      const fr = frameAt(frames, sj), disp = bayDepthAt(sj, bays, side, f.busStop.bayDepth);
      const L = half + disp + pb.from + (pb.to - pb.from) * (0.5 + (rand() - 0.5) * 0.5 * p.jitter);
      const q = at(fr, side * L);
      out.trees.push({ id: `road:${edge.entityId}:${edge.id}:${key}:${n++}`, x: +q.x.toFixed(2), y: +(-q.z).toFixed(2), sp: p.sp,
        k: Math.max(0, Math.min(31, Math.round(p.k + (rand() - 0.5) * 4 * p.jitter))), tone: rand() < 0.5 ? 0 : 1 });
    }
  }
}

/** blister paving on a footway where a dropped kerb lowers it: a strip a few millimetres over the paving for each run of
 *  stations it covers, as deep as the drop's paving reaches across */
function tactileStrips(city: CitySides, s: readonly BandStation[], side: -1 | 1, w: number, y: (q: BandStation, o: number) => number, drops: DropField): void {
  let run: BandStation[] = [], col: [number, number, number] | null = null, depth = 0;
  const flush = () => {
    if (run.length >= 2 && col) { const c = col; emitStrip(city.flat, run, side, 0, depth, Math.max(1, Math.ceil(depth / 0.4)), (q, o) => y(q, o) + 0.006, { layer: L.tactile, col: () => c, flagged: false }); }
    run = []; col = null; depth = 0;
  };
  for (let i = 0; i < s.length; i++) {
    const q = s[i], next = s[i + 1];
    // (a station's run takes it when the stretch to the next lies on the paving: its middle, 10 cm in)
    const mid = next ? { ...q, x: (q.x + next.x) / 2, z: (q.z + next.z) / 2 } : q;
    const p = stationPoint(mid, side, 0.1), c = drops.tactile(p.x, -p.z);
    if (c) {
      if (!run.length) col = c;
      run.push(q);
      let d = 0.1;
      while (d + 0.1 <= w) { const r = stationPoint(mid, side, d + 0.1); if (!drops.tactile(r.x, -r.z)) break; d += 0.1; }
      depth = Math.max(depth, Math.min(w, d + 0.05));
    } else if (run.length) { run.push(q); flush(); }
  }
  flush();
}

/** an upright face along a run of steps: from height a to b at each, facing the lower side (out of the road, `side`,
 *  when the inner side is higher) */
function riser(m: MeshBuilder, run: readonly { L: number; a: number; b: number; x: number; z: number; nx: number; nz: number }[], side: -1 | 1): void {
  let prev: [number, number] | null = null, prevFace = 0;
  for (const p of run) {
    if (!Number.isFinite(p.a) || !Number.isFinite(p.b) || Math.abs(p.a - p.b) < 0.01) { prev = null; continue; }
    // which way it faces: outward (with `side`) when the inner side (a) is the higher
    const face = p.a > p.b ? side : -side;
    const top = m.pushVertex(p.x, Math.max(p.a, p.b), p.z, RISER_RGB), bot = m.pushVertex(p.x, Math.min(p.a, p.b), p.z, RISER_RGB);
    if (prev && face === prevFace) {
      const [pt, pb] = prev, P = m.positions;
      // wind so the face's normal points `face` across the road (its direction there: nx, nz)
      const ex = P[top * 3] - P[pt * 3], ez = P[top * 3 + 2] - P[pt * 3 + 2];
      const ux = 0, uy = P[pt * 3 + 1] - P[pb * 3 + 1], uz = 0;
      // normal of (pb -> pt) x (pt -> top) on the xz plane: (uy * ez, -, -uy * ex)
      const nx = uy * ez - uz * 0, nz = ux * 0 - uy * ex;
      if ((nx * p.nx + nz * p.nz) * face >= 0) m.pushQuad(pb, pt, top, bot); else m.pushQuad(pb, bot, top, pt);
    }
    prev = [top, bot]; prevFace = face;
  }
}
