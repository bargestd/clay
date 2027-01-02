// Generation worker: fetch + decompress + decode packs (LRU per worker), build chunk meshes for the three layers
// (buildings, road base, LOD0 street detail).
import { fetchContainer } from '../data/container';
import { decodePack, decodeWalls, decodeYards, type ChunkSlice, type DecodedPack, type WallData, type YardData } from '../data/pack';
import type { ChunkMesh } from '../gen/buildings';
import { buildPlainChunk } from '../gen/plainThatch';
import { buildChunkMeshM5, initBuildingKernel, setOpenings, setRoofKit, setSecretRoofs } from '../gen/buildingsM5';
import { yardGardens } from '../gen/yardPlants';
import { buildOccluders } from '../gen/occluders';
import { TopsGrid, initTops, uprights, uprightsOf, type Tops } from '../gen/tops';
import { setRoadLooks } from '../gen/roadLooks';
import { buildWallMesh, buildWallSolids, cityFence, hasFence, setBarrierDamage, setForecourts, setFractureLook, wallSolids, type WallCuts } from '../gen/walls';
import { initFractureKernel } from '../destruct/kernel';
import genWasmUrl from '../wasm/pkg/accra_gen_bg.wasm?url';
import * as genKernel from '../wasm/pkg/accra_gen.js';
import { initGround, useGround } from '../gen/groundKernel';
import { setShopRooms } from '../gen/hero/build';
import { buildBuildingDetail, setShopFronts, shopFrontsOn } from '../gen/buildingDetail';
import { buildBalconyChunk } from '../gen/balconyChunk';
import { porchesOn, setPorches } from '../gen/porches';
import { carportsOn, setCarports } from '../gen/carports';
import { aerialsLoading, setAerials } from '../gen/aerials';
import { binsBegin, binsOn, binsPlants, setWasteBins } from '../gen/wasteBins';
import { porchRoomChunk, roomBegin, roomTrees, yard } from '../gen/porchRoom';
import { setBalconyDoors, type BalconyParts } from '../gen/balconies';
import { initStructs } from '../gen/structs';
import { buildHeroChunk, heroIndices, heroTransfer } from '../gen/hero/chunk';
import { landmarkTransfer, type LandmarkMesh } from '../gen/landmark';
import { buildLandmark, setLandmarkTs } from '../gen/landmarkKernel';
import { lampList, lampRows } from '../gen/landmarkLamps';
import { nearKitTransfer, readNearKit } from '../gen/nearKit';
import { unzipped } from '../data/unzip';
import type { HeroFaces, HeroMesh, HeroMeshPart } from '../gen/hero/out';
import { heroSpecsIn, setHeroRoutes } from '../hero/index';
import { yardsNear } from '../services/clear';
import { dropsOf, groundOf } from '../fuel/ground';
import { fuelCutRows, fuelSkips, setFuel, setFuelEdits, stationsIn, stationsNow } from '../fuel/index';
import type { StationRow } from '../fuel/types';
import { LANDMARKS } from '../hero/landmarks.gen';
import type { HeroSpec } from '../hero/types';
import { setBridges } from '../bridges/build';
import { Crossings, withMade, type CrossingFile, type RailMade } from '../rail/crossings';
import { RAIL_LINE, RAIL_Q, buildBridgeChunk, buildRoadBase, buildRoadDetail, carriageways, roadBed, setRoadConcrete, setDrainCover, setRoadMedians, setRoadWear, setTrackModelled, setBallastShaped, setRailCrossings, setDrawnRails, setRoadWeathered, setRoadZones, setRampLooks, withoutZones, type ConcMesh, type Pits, type RoadBase, type RoadDetail } from '../gen/roads';
import { buildVegChunkRs, decodeVeg, vegTransfer, type VegChunk, type VegPack } from '../gen/vegetation';
import { plantsKit } from '../veg/dealTables';
import type { BlockEdits } from '../data/worldEdits';
import { blockEditsOf, blocksAround, buildingEditsFor, editedPack, setEditsFrame, setWorldEdits, type ChunkBuildingEdits } from '../gen/worldEdits';
import { mergeMeshes, placedPack } from '../gen/placedBuildings';
import { editPlants, roadSurfaces, type PlantClear, type RoadSurfaces } from '../gen/worldEditsPlants';
import { yardFlush, yardLevel, yardMerge, yardProps, yardTaken, type YardJob } from '../gen/yardPlants';
import { TerrainSampler, freeGrounds } from '../gen/terrainSampler';
import { buildLinesChunk, drainsChunk, linesTransfer, setDrainCut, setLines } from '../gen/lines';
import { cutDrains } from '../gen/drainConc';
import { DS } from '../gen/drains';
import { solidsFile } from '../gen/solids';
import { buildOpenMesh, openShells, opensPaint } from '../gen/opens';
import { opensNear } from '../gen/openSites';
import { collideBase, collideStands, collideRoads, drawnPits } from '../gen/collide';
import { collideTransfer } from '../game/shared';
import { SculptField } from '../gen/sculpt';
import type { Bounds } from '../geo/frame';
import type { GenChunk, GenDrawnRoadsResult, GenRequest, GenResponse, WorkerScope } from './protocol';

const scope = self as unknown as WorkerScope;
let terrain: TerrainSampler | null = null;
/** the editor's isolated blocks, while there are any: the only ones that get plants */
let plantsOnly: Set<string> | null = null;
let dataRoot = '';
/** the level crossings being read (Quality.railCrossings), until they are */
let xingReady: Promise<void> | null = null;
let xings: Crossings | null = null;
/** the city's own crossings, the editor's railway (src/rail/crossings.ts RailMade), and whether the kernel is in to take them */
let cityXings: CrossingFile | null = null, railMade: RailMade | null = null, kernelIn = false;
function layRail(): void {
  kernelIn = true;
  const f = withMade(cityXings, railMade), was = xings;
  xings = f && new Crossings(f); setRailCrossings(xings); was?.w.free();
  setDrawnRails(railMade?.runs ?? [], railMade?.cuts ?? []);
}
let detail: Bounds = [0, 0, 0, 0];
let chunkSize = 500;
let looksReady: Promise<void> | null = null;   // the looks set on the city's roads are in (src/gen/roadLooks.ts)
let m5: Promise<void> | null = null;       // M5 building kernel (wasm), when the page asked for it
/** the fracture's kernels (the same wasm module: src/destruct/kernel.ts), loaded at init: every walls job waits
 *  for them (the walls and fences themselves are made there too: src/gen/walls.ts) */
let fractureKernelReady: Promise<void> = Promise.resolve();
let hero = false;                          // M5 authored buildings (High and Ultra)
let heroPack = true;                       // ... as face records (Quality.heroPack)
const cancelled = new Set<number>();
const active = new Set<number>();
const packs = new Map<string, Promise<DecodedPack>>();
const wallPacks = new Map<string, Promise<WallData>>();
const MAX_PACKS = 12;          // building and road packs of the ~6 packs around the camera
const vegPacks = new Map<string, Promise<VegPack>>();
let vegDensity = 1, vegSlot = -1, vegCity = true, leafTrees = false;
let gateKit = false;                       // gates as records for the instanced models (Quality.gates)
let wallStyles = true;                     // the staggered and old walls as themselves (Quality.wallStyles)
let wallPiers = true;                      // the city's walls with piers (Quality.wallPiers)
let wallConc = false;                      // the jersey barriers' concrete with each one's look (Quality.concrete)
let plainWalls = false;                    // the walls jobs' plain form (Quality.plainWalls, where M5 is off)
let wireMesh = true;                       // the wire mesh panels (Quality.wireMesh)
let fencesOnly = false;                    // the walls jobs build the mesh fences alone (Quality.fences)
/** a wall pack of nothing, for a job of drawn fences alone */
const NO_WALLS: Promise<WallData> = Promise.resolve({ chunks: [], mat: new Uint8Array(0), h: new Uint8Array(0), typ: new Uint8Array(0), cs: new Uint8Array(0), pal: new Uint8Array(0), len: new Uint16Array(0), vert: new Uint32Array(0), verts: new Int32Array(0),
  gq: new Int16Array(0), gHead: new Uint8Array(0), gW: new Uint8Array(0), gTyp: new Uint8Array(0), gCs: new Uint8Array(0), gPal: new Uint8Array(0), quant: 0.1, bytes: 0 });
let shopKit = false;                       // the shops' gates as records for the models (Quality.shopGates)
let balcOn = false;                         // the balconies (Quality.balconies > 0): laid out with the building detail
let yardShare = 0;                         // the share of pitched-roof houses with tanks in the yard (Quality.yardTanks)
/** the yard spots of the pack tiles near (pipeline yards.py; null where a tile has none) */
const yardPacks = new Map<string, Promise<YardData | null>>();
/** the yards' plants (Quality.yardPlants, yardShrubs, yardPots: src/gen/yardPlants.ts): the share, and what is drawn */
let yardPlantsShare = 0, yardPlantsLevel = 0;
/** the preset's, kept while a live A/B has the yards' plants off (GenYardShare) */
let yardPreset: [number, number] = [0, 0];
let occluders = false;                     // each building chunk's occluders (Quality.occlusion; src/gen/occluders.ts)
let openNear = false;                      // the buildings open at the ground drawn open near the camera (Quality.openNear, without M5)
let solidWalls = false;                    // each hand-built model's solid walls (Quality.lifeCull 2; src/render/solidWalls.ts)
let nearTops = false;                      // each result's flat surfaces' tops for the near plane (Quality.nearTops; src/gen/tops.ts)
/** how many times the editor reloaded the data (GenFlush): fetched with it in the query after the first, past the
 *  browser's cache */
let reloads = 0;
const url = (file: string) => dataRoot + file + (reloads ? `?reload=${reloads}` : '');
/** the editor's live road preview (src/editor/roadLive.ts): chunks (ci * 4096 + cj) whose road data a preview's road
 *  pack holds, by its URL on the dev server; every other chunk reads the live road pack */
const liveRoads = new Map<number, string>();
const roadPack = (file: string, ci: number, cj: number): string =>
  (liveRoads.size && file.startsWith('packs/r_') && liveRoads.get(ci * 4096 + cj)) || file;

function getPack(file: string): { pack: Promise<DecodedPack>; cached: boolean } {
  const hit = packs.get(file);
  if (hit) {
    packs.delete(file);
    packs.set(file, hit);                      // LRU touch
    return { pack: hit, cached: true };
  }
  const p = fetchContainer(file.startsWith('/') ? file : url(file)).then(({ container, bytes }) => decodePack(container, bytes));
  p.catch(() => packs.delete(file));
  packs.set(file, p);
  while (packs.size > MAX_PACKS) packs.delete(packs.keys().next().value as string);
  return { pack: p, cached: false };
}

function getWalls(file: string): { pack: Promise<WallData>; cached: boolean } {
  const hit = wallPacks.get(file);
  if (hit) {
    wallPacks.delete(file);
    wallPacks.set(file, hit);
    return { pack: hit, cached: true };
  }
  const p = fetchContainer(url(file)).then(({ container, bytes }) => decodeWalls(container, bytes));
  p.catch(() => wallPacks.delete(file));
  wallPacks.set(file, p);
  while (wallPacks.size > MAX_PACKS) wallPacks.delete(wallPacks.keys().next().value as string);
  return { pack: p, cached: false };
}

/** a pack tile's yard spots (y_i_j.bin), or null where it has none (no houses there: the file is not written) */
function getYards(file: string): Promise<YardData | null> {
  const hit = yardPacks.get(file);
  if (hit) { yardPacks.delete(file); yardPacks.set(file, hit); return hit; }
  const p = fetchContainer(url(file)).then(({ container }) => decodeYards(container), () => null);
  yardPacks.set(file, p);
  while (yardPacks.size > MAX_PACKS) yardPacks.delete(yardPacks.keys().next().value as string);
  return p;
}

/** a chunk's yard job (src/gen/yardPlants.ts): its pack tile's g_ file, its slice of the building pack, its edits */
function yardJob(slice: ChunkSlice, key: number, centre: [number, number], ed: ChunkBuildingEdits | null): YardJob {
  return { url: url(`packs/g_${slice.ci >> 2}_${slice.cj >> 2}.bin`), slice, key, centre, size: chunkSize, share: yardPlantsShare,
    level: yardPlantsLevel, ed, ready: fractureKernelReady };
}
/** a chunk's plants with its yards' (the vegetation's job and the collision's: the same plants) */
/** a chunk's road surfaces (src/gen/worldEditsPlants.ts roadSurfaces), null where it has none */
async function roadsOf(ci: number, cj: number): Promise<DecodedPack | null> { return getPack(roadPack(`packs/r_${ci >> 2}_${cj >> 2}.bin`, ci, cj)).pack.catch(() => null); }
function surfacesOf(pk: DecodedPack | null, ci: number, cj: number): RoadSurfaces | null {
  const sl = pk?.roads ? pk.chunks.find((c) => c.ci === ci && c.cj === cj) : null;
  return pk?.roads && sl ? roadSurfaces(pk.roads, sl.surf.first, sl.surf.count, pk.quant) : null;
}

async function withYards(v: VegChunk | null, ci: number, cj: number, key: number, centre: [number, number]): Promise<VegChunk | null> {
  const pk = await getPack(`packs/p_${ci >> 2}_${cj >> 2}.bin`).pack.catch(() => null);
  const sl = pk?.chunks.find((c) => c.ci === ci && c.cj === cj);
  if (!pk || !sl || !terrain) return v;
  return yardMerge(v, yardJob(sl, key, centre, buildingEditsFor(pk, sl, centre)), terrain);
}

function getVeg(file: string): { pack: Promise<VegPack>; cached: boolean } {
  const hit = vegPacks.get(file);
  if (hit) {
    vegPacks.delete(file);
    vegPacks.set(file, hit);
    return { pack: hit, cached: true };
  }
  const p = fetchContainer(url(file)).then(({ container, bytes }) => decodeVeg(container, bytes));
  p.catch(() => vegPacks.delete(file));
  vegPacks.set(file, p);
  while (vegPacks.size > MAX_PACKS) vegPacks.delete(vegPacks.keys().next().value as string);
  return { pack: p, cached: false };
}

/** concrete with a look's buffers (src/gen/roads.ts ConcMesh), to hand over */
const concBuffers = (m: ConcMesh | null | undefined): ArrayBufferLike[] =>
  (m ? [m.positions.buffer, m.colors.buffer, m.lookA.buffer, m.lookB.buffer, m.lookC.buffer, m.heights.buffer, m.along.buffer, m.indices.buffer, m.bounds.buffer] : []);

function roadTransfer(r: RoadBase | null, d: RoadDetail | null): ArrayBufferLike[] {
  const out: ArrayBufferLike[] = [];
  for (const m of [r?.surface, r?.up]) if (m) out.push(m.positions.buffer, m.layers.buffer, m.colors.buffer, m.indices.buffer, m.bounds.buffer);
  // (the ground laid flat under the roads goes as a copy: the worker keeps its own for the chunk's other jobs)
  if (r?.bed) r.bed = r.bed.slice();
  if (r?.bed) out.push(r.bed.buffer);
  if (r?.surface?.road) out.push(r.surface.road.buffer);
  out.push(...concBuffers(r?.conc));
  if (d?.solid?.road) out.push(d.solid.road.buffer);
  if (r?.decals) out.push(r.decals.positions.buffer, r.decals.uvs.buffer, r.decals.params.buffer, r.decals.indices.buffer, r.decals.bounds.buffer);
  if (d?.solid) out.push(d.solid.positions.buffer, d.solid.layers.buffer, d.solid.colors.buffer, d.solid.indices.buffer, d.solid.bounds.buffer);
  if (d?.mask) out.push(d.mask.positions.buffer, d.mask.indices.buffer, d.mask.bounds.buffer);
  if (d) out.push(d.props.buffer, d.cables.buffer);
  if (d?.cableCells) out.push(d.cableCells.buffer);
  if (d?.decals) out.push(d.decals.positions.buffer, d.decals.uvs.buffer, d.decals.params.buffer, d.decals.indices.buffer, d.decals.bounds.buffer);
  out.push(...concBuffers(d?.conc));
  if (d?.cover) out.push(d.cover.positions.buffer, d.cover.uvs.buffer, d.cover.params.buffer, d.cover.indices.buffer, d.cover.bounds.buffer);
  return out;
}

/** the fuel stations' forecourts (with the railway's platforms and the workshops' yards) round a chunk, which its walls and rule-placed kiosks keep off (null: none near). On every
 *  preset: the stations are solid on all of them (src/gen/solids.ts), and drawn (from near on Low and Medium: Quality.openNear) */
function forecourtsAt(centre: [number, number]): Float64Array | null {
  const r = chunkSize / 2;
  const fuel = fuelCutRows(centre[0] - r, centre[1] - r, centre[0] + r, centre[1] + r, true), rail = clearPlots(centre);
  return !rail ? fuel : !fuel ? rail : Float64Array.from([...fuel, ...rail]);
}
/** the blocks' edits with the roads laid with the railway's new crossings in them, each kept in the block of its first point as those drawn by hand are */
function withRailRoads(b: Record<string, BlockEdits>): Record<string, BlockEdits> {
  const r = railMade?.roads; if (!r || (!r.surfaces.length && !r.markings.length)) return b; const out = { ...b };
  const of = (p: readonly [number, number]): string => { const k = `${Math.floor((p[0] - detail[0]) / chunkSize)},${Math.floor((p[1] - detail[1]) / chunkSize)}`; out[k] = { ...out[k] }; return k; };
  for (const s of r.surfaces) { const o = out[of(s.rings[0][0])]; o.surfaces = { ...o.surfaces, added: [...(o.surfaces?.added ?? []), s] }; }
  for (const s of r.markings) { const o = out[of(s.pts[0])]; o.markings = { ...o.markings, added: [...(o.markings?.added ?? []), s] }; }
  return out;
}
/** the blocks' edits with the fuel stations' grounds and lowered kerbs in them (src/fuel/ground.ts), each in the block of its first point, as those drawn by hand are: under what was
 *  drawn by hand, which goes over it */
function withStations(b: Record<string, BlockEdits>): Record<string, BlockEdits> {
  const out = { ...b }, own = new Set<string>();
  const of = (x: number, y: number): BlockEdits => { const k = `${Math.floor((x - detail[0]) / chunkSize)},${Math.floor((y - detail[1]) / chunkSize)}`; if (!own.has(k)) { own.add(k); out[k] = { ...out[k] }; } return out[k]; };
  for (const s of stationsNow()) {
    const g = groundOf(s); if (g) { const o = of(g.rings[0][0][0], g.rings[0][0][1]); o.surfaces = { ...o.surfaces, added: [g, ...(o.surfaces?.added ?? [])] }; }
    for (const d of dropsOf(s)) { const o = of(d.x, d.y); o.drops = [...(o.drops ?? []), d]; }
  }
  return out;
}
/** the railway's stations and platforms round a chunk (src/rail/laid.ts `clear`) and the workshops' yards (src/services/clear.ts), told as the fuel stations' forecourts
 *  are; null: none near */
function clearPlots(centre: [number, number]): Float64Array | null {
  const all = railMade?.clear, r = chunkSize / 2 + 90, out = yardsNear(centre[0], centre[1], chunkSize / 2, []);
  for (let i = 0; i < (all?.length ?? 0); i += 9) if (Math.abs(all![i] - centre[0]) < r && Math.abs(all![i + 1] - centre[1]) < r) out.push(...all!.slice(i, i + 9));
  return out.length ? Float64Array.from(out) : null;
}
/** what is kept clear of the city's plants in a chunk: those, and the tracks of its road pack (whose lines were laid through the trees: a train ran through
 *  their trunks, 30 Dec 2026) with the editor's own. Null: nothing there */
function railClear(p: DecodedPack | null | undefined, ci: number, cj: number, centre: [number, number]): PlantClear | null {
  const plots = clearPlots(centre), s = p?.chunks.find((c) => c.ci === ci && c.cj === cj), rd = p?.roads, out: number[] = [];
  const line = (V: ArrayLike<number>, at: number, n: number, q: number): void => { for (let i = at; i < at + n - 1; i++) out.push(centre[0] + V[2 * i] * q, centre[1] + V[2 * i + 1] * q, centre[0] + V[2 * i + 2] * q, centre[1] + V[2 * i + 3] * q); };
  if (s && rd && p) for (let k = s.line.first; k < s.line.first + s.line.count; k++) if (rd.lnKind[k] === RAIL_LINE) line(rd.lnVerts, rd.lnVert[k], rd.lnLen[k], p.quant);
  for (const [i, j, , v] of railMade?.runs ?? []) if (i === ci && j === cj) line(v, 0, v.length / 2, RAIL_Q);
  return plots || out.length ? { plots: plots ?? new Float64Array(0), tracks: Float64Array.from(out) } : null;
}

/** the walls' cuts in a chunk: the forecourts (the hand-built landmarks', those setForecourts was given, and
 *  the fuel stations': src/fuel), tested in the walls' own Rust, and the railway
 *  crossings' track, which every wall stops either side of (a median's guard rail across the track between Aflao Road's
 *  two tables, 10 Dec), drawn and in the collision alike, on every preset */
function wallCutsAt(centre: [number, number]): WallCuts {
  const stations = forecourtsAt(centre), X = xings, h = chunkSize / 2 + 64, near = X?.w.within(centre[0] - h, centre[1] - h, centre[0] + h, centre[1] + h).length;
  return { forecourts: true, stations, ...(X && near ? { rail: (x: number, y: number) => X.onTrack(x, y, 0.4) } : {}) };
}

/** hand-built models' collision (`<id>-col.glb`, blender/lib/accra.py col_*), placed as the models are, a few kept: the
 *  chunks round a model ask for it one after the other */
const landmarkCols = new Map<string, Promise<LandmarkMesh | null>>();
const MAX_COLS = 4;
function landmarkColsIn(x0: number, y0: number, x1: number, y1: number): Promise<(LandmarkMesh | null)[]> {
  const out: Promise<LandmarkMesh | null>[] = [];
  for (const l of LANDMARKS) {
    if (!l.col || l.bounds[0] > x1 || l.bounds[2] < x0 || l.bounds[1] > y1 || l.bounds[3] < y0) continue;
    let p = landmarkCols.get(l.id);
    if (p) landmarkCols.delete(l.id);
    else p = fetch(url(l.col)).then((r) => (r.ok ? r.arrayBuffer().then(unzipped) : null))
      .then((glb) => (glb && terrain ? buildLandmark(glb, l.anchor, l.ground ?? [0, 0], terrain) : null)).catch(() => null);
    landmarkCols.set(l.id, p);
    while (landmarkCols.size > MAX_COLS) landmarkCols.delete(landmarkCols.keys().next().value as string);
    out.push(p);
  }
  return Promise.all(out);
}

async function handleChunk(m: GenChunk): Promise<void> {
  const t0 = performance.now();
  active.add(m.id);
  if (xingReady) await xingReady;
  if (m.kind === 'landmark') {
    // a hand-built model: its file read and made ready to draw here (nothing is kept: the browser's cache holds the file)
    const entry = LANDMARKS[m.cj];
    const [res, lamps] = await Promise.all([fetch(url(m.file)), lampList(dataRoot, entry.id)]);
    if (!res.ok) throw new Error(`${m.file}: ${res.status}`);
    const glb = await unzipped(await res.arrayBuffer());
    if (cancelled.delete(m.id)) {
      active.delete(m.id);
      scope.postMessage({ type: 'cancelled', id: m.id } satisfies GenResponse);
      return;
    }
    const fetchMsL = performance.now() - t0;
    const model = terrain ? buildLandmark(glb, entry.anchor, entry.ground ?? [0, 0], terrain, lamps.length ? lampRows(lamps) : null,
      // (High and Ultra have real lamps for 140 and 200 m: what is worked in shows only past them)
      /-low\.glb/.test(m.file) ? 0.07 : 0.25) : null;
    const lmsg: GenResponse = { type: 'chunk', id: m.id, ci: m.ci, cj: m.cj, kind: m.kind, mesh: null, road: null, detail: null, landmark: model,
      tops: model && nearTops && terrain && await initTops() ? landmarkTops(model, entry.anchor) : null,
      walls: model?.opaque && solidWalls && await initTops() ? uprights(model.opaque.positions, model.opaque.colors) : null,
      fetchMs: fetchMsL, fetchBytes: Number(res.headers.get('content-length')) || glb.byteLength };
    active.delete(m.id);
    scope.postMessage(lmsg, [...landmarkTransfer(model), ...(lmsg.walls ? [lmsg.walls.buffer] : [])] as Transferable[]);
    return;
  }
  if (m.kind === 'opens') return handleOpens(m, t0);
  if (m.kind === 'nearkit') {
    // a beach bar's fittings: its own small file, read and set out by the kernel in one call
    const entry = LANDMARKS[m.cj], [gx, gy] = entry.ground ?? [0, 0], res = await fetch(url(m.file));
    if (!res.ok) throw new Error(`${m.file}: ${res.status}`);
    const raw = await res.arrayBuffer(), file = await unzipped(raw);
    await fractureKernelReady;
    const kfetchMs = performance.now() - t0, gone = cancelled.delete(m.id);
    const kit = !gone && terrain ? readNearKit(file, terrain.heightAt(entry.anchor[0] + gx, entry.anchor[1] + gy)) : null;
    active.delete(m.id);
    if (gone) scope.postMessage({ type: 'cancelled', id: m.id } satisfies GenResponse);
    else scope.postMessage({ type: 'chunk', id: m.id, ci: m.ci, cj: m.cj, kind: m.kind, mesh: null, road: null, detail: null, kit, fetchMs: kfetchMs, fetchBytes: raw.byteLength } satisfies GenResponse,
      nearKitTransfer(kit) as Transferable[]);
    return;
  }
  if (m.kind === 'lines') {
    // the editor's drains and hedges in the chunk: `cj` is its key (the layer has its own sites); nothing to fetch
    const lci = m.cj >> 12, lcj = m.cj & 4095, x0 = detail[0] + lci * chunkSize, y0 = detail[1] + lcj * chunkSize;
    const lines = terrain ? buildLinesChunk(lci, lcj, [x0, y0, x0 + chunkSize, y0 + chunkSize], terrain) : null;
    active.delete(m.id);
    scope.postMessage({ type: 'chunk', id: m.id, ci: m.ci, cj: m.cj, kind: m.kind, mesh: null, road: null, detail: null, lines, fetchMs: 0, fetchBytes: 0 } satisfies GenResponse,
      linesTransfer(lines) as Transferable[]);
    return;
  }
  if (m.kind === 'veg') {
    // a chunk's plants: `cj` is the chunk's key (the layer has its own sites)
    const { pack: vp, cached: vc } = getVeg(m.file);
    const vd = await vp;
    // (the plants are dealt and packed in Rust: wasm/accra-veg plants.rs, loaded once a worker)
    const kitV = await plantsKit();
    kitV.p.set_city_on(vegCity);
    const fetchMsV = vc ? 0 : performance.now() - t0;
    if (cancelled.delete(m.id)) {
      active.delete(m.id);
      scope.postMessage({ type: 'cancelled', id: m.id } satisfies GenResponse);
      return;
    }
    const vci = m.cj >> 12, vcj = m.cj & 4095;
    const centreV: [number, number] = [detail[0] + (vci + 0.5) * chunkSize, detail[1] + (vcj + 0.5) * chunkSize];
    // (with the editor's plant edits: src/gen/worldEdits.ts)
    // (outside the blocks isolated in the editor there are no plants while they are)
    // (the yards' plants put in first, src/gen/yardPlants.ts, so the editor takes out, moves and changes them as any)
    const vegOn = !!terrain && (!plantsOnly || plantsOnly.has(`${vci},${vcj}`));
    let veg = vegOn ? buildVegChunkRs(kitV, vd, m.cj, centreV, chunkSize, terrain!, vegDensity, vegSlot) : null;
    if (vegOn && yardPlantsLevel) veg = await withYards(veg, vci, vcj, m.cj, centreV);
    // (with the trees' default leaves, the road-side ones: the chunk's road surfaces, from its road pack)
    // (and off the railway: its tracks, its stations)
    if (vegOn) { const rp = await roadsOf(vci, vcj); veg = editPlants(kitV, veg, m.cj, centreV, chunkSize, terrain!, vegDensity, leafTrees ? surfacesOf(rp, vci, vcj) : undefined, railClear(rp, vci, vcj, centreV)); }
    const vmsg: GenResponse = { type: 'chunk', id: m.id, ci: m.ci, cj: m.cj, kind: m.kind, mesh: null, road: null, detail: null, veg, fetchMs: fetchMsV, fetchBytes: vc ? 0 : vd.bytes };
    active.delete(m.id);
    scope.postMessage(vmsg, vegTransfer(veg) as Transferable[]);
    return;
  }
  if (m.kind === 'collide') {
    // the chunk as collision for the game (src/gen/collide.ts), in three parts: 'b|<buildings>|<walls>|<plants>' the
    // ground, buildings, walls and trees, 'r|<roads>' what the road base generator makes, 'd|<roads>' what the street detail one makes
    // (and 's|<roads>', the city's market stands alone, what is solid of them come with the job);
    // with the editor's edits as the drawn chunk has them, and the gates kept in the walls' mesh (no gate kit) so they
    // collide too
    // (and the ground's part its roads' pack, '|<roads>' last: the ground laid flat under them, src/gen/roads.ts roadBed)
    const [part, f1, f2, f3, f4] = m.file.split('|');
    const roads = part !== 'b';
    const g1 = f1 ? getPack(roadPack(f1, m.ci, m.cj)) : null, g2 = !roads && f2 ? getWalls(f2) : null, g3 = !roads && f3 ? getVeg(f3) : null;
    const g4 = !roads && f4 ? getPack(roadPack(f4, m.ci, m.cj)) : null;
    // (a region with no plants has no plants' file)
    // (and its buildings open at the ground, as solids: src/gen/solids.ts)
    const opens = roads ? null : solidsFile(m.ci, m.cj, url);
    const [p1, wd, vd, p4, open] = await Promise.all([g1?.pack ?? null, g2?.pack ?? null, g3?.pack.catch(() => null) ?? null, g4?.pack.catch(() => null) ?? null, opens]);
    const kitC = vd ? await plantsKit() : null;
    kitC?.p.set_city_on(vegCity);
    // (the walls are made in the Rust kernel: src/gen/walls.ts)
    if (wd) await fractureKernelReady;
    const fetchMsC = !open && (!g1 || g1.cached) && (!g2 || g2.cached) && (!g3 || g3.cached) && (!g4 || g4.cached) ? 0 : performance.now() - t0;
    if (cancelled.delete(m.id)) {
      active.delete(m.id);
      scope.postMessage({ type: 'cancelled', id: m.id } satisfies GenResponse);
      return;
    }
    const centreC: [number, number] = [detail[0] + (m.ci + 0.5) * chunkSize, detail[1] + (m.cj + 0.5) * chunkSize];
    const sl = p1?.chunks.find((c) => c.ci === m.ci && c.cj === m.cj) ?? null;
    const block = blockEditsOf(m.ci, m.cj);
    const key = m.ci * 4096 + m.cj + (part === 'r' ? 1 : part === 'd' ? 2 : part === 's' ? 4 : 0) * (1 << 24);
    let collide = null;
    if (terrain && part === 's') {
      collide = collideStands(key, centreC, chunkSize, terrain, p1 && sl ? roadBed(p1, sl, centreC, chunkSize, terrain, block, blocksAround(m.ci, m.cj)) : null, m.stands ?? new Float32Array(0));
    } else if (terrain && roads) {
      // (the street detail part cuts the ground over the open drains: the city's, laid as the detail is, and the editor's)
      const pits: Pits | null = part === 'd' ? { open: [], tris: [] } : null;
      if (pits) {
        const x0 = centreC[0] - chunkSize / 2, y0 = centreC[1] - chunkSize / 2, dr = drainsChunk(m.ci, m.cj, [x0, y0, x0 + chunkSize, y0 + chunkSize], terrain);
        if (dr) drawnPits(dr.mesh, dr.mask, DS.water, pits);
        // (and under a model whose floors lie lower than the ground: its own collision is what one walks on there)
        for (const l of LANDMARKS) {
          if (!l.pit || l.bounds[0] > x0 + chunkSize || l.bounds[2] < x0 || l.bounds[1] > y0 + chunkSize || l.bounds[3] < y0) continue;
          const o: number[] = [];
          for (let k = 0; k < l.pit.length; k += 6) o.push(3, ...l.pit.slice(k, k + 6));
          pits.open.push(Float64Array.from(o));
        }
      }
      // (the pipeline's decks under a placed structure kept: src/gen/roads.ts withoutZones)
      const rb = p1 && sl && part === 'r' ? withoutZones(() => buildRoadBase(p1, sl, centreC, chunkSize, terrain!, block, blocksAround(m.ci, m.cj))) : null;
      const x0 = centreC[0] - chunkSize / 2, y0 = centreC[1] - chunkSize / 2;
      const lms = part === 'r' ? (await landmarkColsIn(x0, y0, x0 + chunkSize, y0 + chunkSize)).filter((l): l is LandmarkMesh => !!l) : [];
      collide = collideRoads(key, centreC, terrain, rb,
        p1 && sl && part === 'd' ? buildRoadDetail(p1, sl, centreC, chunkSize, terrain,
          forecourtsAt(centreC), block,
          blocksAround(m.ci, m.cj), pits ?? undefined) : null,
        p1 && sl && part === 'r' ? carriageways(p1, sl) : null, pits,
        rb ? rb.bed : p1 && sl ? roadBed(p1, sl, centreC, chunkSize, terrain, block, blocksAround(m.ci, m.cj)) : null, lms);
    } else if (terrain) {
      const ed = p1 && sl ? buildingEditsFor(p1, sl, centreC) : null;
      const round = [-1, 0, 1].flatMap((di) => [-1, 0, 1].map((dj) => (di || dj ? blockEditsOf(m.ci + di, m.cj + dj) : undefined)));
      // (the plants as the view has them: the preset's density, the editor's edits: src/gen/vegetation.ts)
      const vk = m.ci * 4096 + m.cj;
      // (the yards' first, as the vegetation's job has them)
      const plantsOn = !plantsOnly || plantsOnly.has(`${m.ci},${m.cj}`);
      let plants = vd && plantsOn ? buildVegChunkRs(kitC!, vd, vk, centreC, chunkSize, terrain, vegDensity, vegSlot) : null;
      if (yardPlantsLevel && plantsOn) plants = await withYards(plants, m.ci, m.cj, vk, centreC);
      if (vd && plantsOn) plants = editPlants(kitC!, plants, vk, centreC, chunkSize, terrain, vegDensity, undefined, railClear(p4, m.ci, m.cj, centreC));
      const s4 = p4?.chunks.find((c) => c.ci === m.ci && c.cj === m.cj) ?? null, gone = p1 && sl ? notSolid(p1, sl, centreC) : undefined, r = chunkSize / 2;
      collide = collideBase(key, centreC, chunkSize, terrain,
        { pack: p1 && ed && sl ? editedPack(p1, sl, centreC, ed) : p1, slice: sl, skip: gone && ed ? new Set([...gone, ...ed.skip]) : gone ?? ed?.skip, edits: ed, open,
          stations: stationsIn(centreC[0] - r, centreC[1] - r, centreC[0] + r, centreC[1] + r, true) },
        wd ? buildWallSolids(wd, m.ci, m.cj, centreC, terrain, wallCutsAt(centreC), block, round, false, chunkSize, true, true, false, false) : null, plants,
        p4 && s4 ? roadBed(p4, s4, centreC, chunkSize, terrain, block, blocksAround(m.ci, m.cj)) : null);
    }
    if (collide) collide.ms = performance.now() - t0 - fetchMsC;
    active.delete(m.id);
    scope.postMessage({ type: 'chunk', id: m.id, ci: m.ci, cj: m.cj, kind: m.kind, mesh: null, road: null, detail: null, collide, fetchMs: fetchMsC, fetchBytes: 0 } satisfies GenResponse,
      collideTransfer(collide) as Transferable[]);
    return;
  }
  if (m.kind === 'walls') {
    const own = blockEditsOf(m.ci, m.cj);
    // (the mesh fences alone: the wall pack only where one of them is a wall of the city's)
    const { pack: wp, cached: wc } = fencesOnly && !cityFence(own) ? { pack: NO_WALLS, cached: true } : getWalls(m.file);
    const wd = await wp;
    await fractureKernelReady;
    const fetchMsW = wc ? 0 : performance.now() - t0;
    if (cancelled.delete(m.id)) {
      active.delete(m.id);
      scope.postMessage({ type: 'cancelled', id: m.id } satisfies GenResponse);
      return;
    }
    const centreW: [number, number] = [detail[0] + (m.ci + 0.5) * chunkSize, detail[1] + (m.cj + 0.5) * chunkSize];
    // (with the editor's walls and gates, changed, drawn and placed, and the gates placed in the blocks round it, which
    // may cut its walls: src/data/worldEdits.ts)
    const round = [-1, 0, 1].flatMap((di) => [-1, 0, 1].map((dj) => (di || dj ? blockEditsOf(m.ci + di, m.cj + dj) : undefined)));
    const wm = terrain ? buildWallMesh(wd, m.ci, m.cj, centreW, terrain, wallCutsAt(centreW), own, round, gateKit, chunkSize, wallStyles, wallPiers, plainWalls, wireMesh, wallConc, fencesOnly) : null;
    // (a crash's pieces made here: the chunk's walls collision as they are now goes with them, src/destruct/pieces.ts)
    if (wm?.fracture?.length) wm.fractureWalls = { key: m.ci * 4096 + m.cj, meshes: wallSolids().meshes };
    // (its solid upright faces, for what stands behind them)
    if (wm && solidWalls && wm.indices.length && await initTops()) wm.uprights = uprightsOf(wm.positions, wm.indices, centreW[0], centreW[1]) ?? undefined;
    const wmsg: GenResponse = { type: 'chunk', id: m.id, ci: m.ci, cj: m.cj, kind: m.kind, mesh: wm, road: null, detail: null, fetchMs: fetchMsW, fetchBytes: wc ? 0 : wd.bytes };
    active.delete(m.id);
    scope.postMessage(wmsg, (wm ? [...concBuffers(wm.conc), wm.positions.buffer, wm.uvs.buffer, wm.colors.buffer, wm.indices.buffer, wm.bounds.buffer, ...(wm.styles ? [wm.styles.buffer] : []), ...(wm.walls ? [wm.walls.buffer] : []), ...(wm.uprights ? [wm.uprights.buffer] : []), ...(wm.gates ? [wm.gates.buffer] : []), ...(wm.spikes ? [wm.spikes.buffer] : []), ...(wm.wire ? [wm.wire.buffer, wm.wireIdx!.buffer] : []),
      ...(wm.fracture ?? []).flatMap((f) => [f.bodies.buffer, f.pos.buffer, f.nrm.buffer, f.col.buffer, f.idx.buffer, f.at.buffer, f.rubble.buffer]),
      ...(wm.fractureWalls?.meshes ?? []).flatMap((q) => [q.v.buffer, q.i.buffer, ...(q.m ? [q.m.buffer] : [])])] : []) as Transferable[]);
    return;
  }
  const { pack: pp, cached } = getPack(roadPack(m.file, m.ci, m.cj));
  const pack = await pp;
  const fetchMs = cached ? 0 : performance.now() - t0;
  if (cancelled.delete(m.id)) {
    active.delete(m.id);
    scope.postMessage({ type: 'cancelled', id: m.id } satisfies GenResponse);
    return;
  }
  const slice = pack.chunks.find((c) => c.ci === m.ci && c.cj === m.cj);
  const centre: [number, number] = [detail[0] + (m.ci + 0.5) * chunkSize, detail[1] + (m.cj + 0.5) * chunkSize];
  let mesh = null, road = null, det = null;
  let balc: BalconyParts | null = null;
  let yardRecs: Float32Array | null = null;
  let heroMesh: HeroMesh | null = null;
  if (looksReady && (m.kind === 'roads' || m.kind === 'detail')) await looksReady;
  if (slice && terrain) {
    if (m.kind === 'bdetail') {
      if (m5) await m5;
      const bare = new Set<number>();
      let skip = hero ? await heroSkip(pack, slice, centre, bare) : replacedBy(pack, slice, centre);
      // the editor's edited buildings: planned as their shells are (their settings, their outline as it now stands,
      // src/gen/buildingsM5.ts planEdited), their parts on that; hidden ones none, and the ones the roof kernel draws
      // from an authored spec (`bare`) none when edited (a change of its shops' gates alone leaves it as it is)
      const ed = buildingEditsFor(pack, slice, centre);
      const shopOnly = (b: number) => Object.keys(ed!.raw.get(b) ?? {}).every((k) => k === 'shopGate' || k === 'shopOpen' || k === 'shopSells' || k === 'shopStock');
      if (ed) skip = new Set([...(skip ?? []), ...ed.skip, ...[...ed.edited].filter((b) => bare.has(b) && !shopOnly(b))]);
      const yards = yardShare > 0 ? await getYards(m.file.replace('packs/p_', 'packs/y_')) : null;
      // (the waste bins, Quality.wasteBins: by the gates and in the yards, clear of the walls: src/gen/wasteBins.ts)
      const bins = binsOn();
      // ---- everything the job waits for, first. The worker has several jobs under way, and the Yard, the bins' sites and
      // their batch are one each a worker: from roomBegin to the balconies nothing may wait, or another chunk's job comes in
      // between and the two mix (17 Dec 2026, near Makola: one chunk's gate bins and skips in its neighbour's records, so
      // drawn twice once its own came right, or missing from the city when they did not)
      const pw = (balcOn && porchesOn) || carportsOn || bins || shopFrontsOn() ? await getWalls(m.file.replace('packs/p_', 'packs/w_')).pack.catch(() => null) : null;
      const room = carportsOn || bins || shopFrontsOn(), yj = yardJob(slice, m.ci * 4096 + m.cj, centre, ed);
      const rpk = !room ? null : await getPack(roadPack(m.file.replace('packs/p_', 'packs/r_'), m.ci, m.cj)).pack.catch(() => null);
      const plants = bins && yardPlantsShare > 0, taken = plants ? await yardTaken(yj) : null, gardens = plants ? await yardGardens(yj) : null;
      const trees = carportsOn ? await getVeg(`veg/v_${slice.ci >> 2}_${slice.cj >> 2}.bin`).pack.catch(() => null) : null;
      // (the TV aerials' module, Quality.aerials: loaded at init, waited for once)
      const aeL = aerialsLoading();
      if (aeL) await aeL;
      // ---- and from here to the balconies, no await
      // (the compound walls, their gates and the buildings' outlines, once for the job: the carports inside their gates,
      // then the porches clear of them and of the walls: src/gen/porchRoom.ts)
      roomBegin();
      if (room) {
        porchRoomChunk(pw, slice, centre, chunkSize, ed?.geo ?? pack, rpk);
        if (m.stands?.length) yard().stands(m.stands);
        if (bins) binsBegin(pw, slice, centre, chunkSize, rpk);
        // (no bin on the yard plants, their pots or gardens, as the vegetation's job deals them: src/gen/yardPlants.ts)
        if (plants) binsPlants(taken, gardens, centre);
        // (and the plants over 2 m: none under a carport's roof)
        if (carportsOn) roomTrees(trees, slice.ci, slice.cj, centre, chunkSize);
      }
      const bd = buildBuildingDetail(ed ? editedPack(pack, slice, centre, ed, false) : pack, slice, centre, terrain, skip, shopKit, ed?.raw, bare, yards, yardShare, ed);
      det = bd ? { solid: null, mask: null, props: bd.props, cables: new Float32Array(0), genMs: bd.genMs } : null;
      // (the balconies, Quality.balconies: the same buildings, src/gen/balconyChunk.ts)
      if (balcOn) balc = buildBalconyChunk(pack, slice, centre, terrain, skip, ed, pw, chunkSize);
      // (the yards' pots and the gardens' ridges: src/gen/yardPlants.ts, drawn by src/render/yardPlants.ts)
      if (yardPlantsLevel >= 3) yardRecs = await yardProps(yj, terrain);
    } else if (m.kind === 'buildings' || (m.kind === 'rparts' && m5)) {
      if (m5) await m5;
      // (the roofs' parts, Quality.roofParts: the same shells planned again, their parts built in place of them)
      const parts = m.kind === 'rparts';
      let skip: Set<number> | undefined;
      let overrides: Map<number, HeroSpec> | undefined;
      // the editor's edits (src/gen/worldEdits.ts): hidden, changed (over any authored settings) and moved buildings,
      // the authored ones too; on Low and Medium the plain shells take them from an edited copy of the pack
      const ed = buildingEditsFor(pack, slice, centre);
      if (m5 && hero) {
        const { specs, stations, zones } = await chunkSpecs(centre);
        if (specs) {
          // (an edited building with concrete walls: the module that makes their mesh, loaded the first time)
          const kw = wallConc && !parts && !!ed && [...ed.raw.values()].some((e) => e.wallMat === 'concrete') && await initStructs();
          const hc = buildHeroChunk(pack, slice, centre, terrain, specs, parts ? 'plan' : 'shell', heroPack, ed, stations, zones, shopKit, kw);
          heroMesh = hc.mesh;
          skip = hc.skip;
          overrides = hc.overrides;
        }
      }
      if (!hero) skip = replacedBy(pack, slice, centre);
      if (ed) {
        skip = new Set([...(skip ?? []), ...ed.skip]);
        if (ed.overrides.size) {
          overrides = new Map(overrides ?? []);
          for (const [b, o] of ed.overrides) {
            const h = overrides.get(b);
            overrides.set(b, h ? { ...h, floors: o.floors || h.floors, floorH: o.floorH ?? h.floorH, procedural: { ...h.procedural, ...o.procedural } } : o);
          }
        }
      }
      // (Quality.openNear: the ones drawn open near the camera, their blocks first in the mesh)
      const openHere = openNear && !m5 && opensNear(m.ci, m.cj) ? openShells(m.ci, m.cj, underStations(pack, slice, centre), ed) : null;
      mesh = m5 ? buildChunkMeshM5(ed ? editedPack(pack, slice, centre, ed, false) : pack, slice, centre, terrain, skip, overrides, ed, parts)
        : await buildPlainChunk(pack, slice, centre, terrain, skip, ed?.overrides, ed, fractureKernelReady, openHere);
      // the buildings placed in the editor (src/gen/placedBuildings.ts): their own small pack, merged into this mesh
      const placed = blockEditsOf(m.ci, m.cj)?.placed;
      if (placed?.length) {
        const pp = placedPack(placed, m.ci, m.cj, centre, pack.quant);
        if (pp.slice.count && parts) {
          // (the parts of the buildings placed in the editor: their tiles beside the chunk's)
          const pm = buildChunkMeshM5(pp.pack, pp.slice, centre, terrain, undefined, pp.overrides, undefined, true);
          if (pm?.tiles) mesh = mesh?.tiles ? { ...mesh, buildings: mesh.buildings + pm.buildings, tiles: [...mesh.tiles, ...pm.tiles] } : pm;
        } else if (pp.slice.count) mesh = mergeMeshes(mesh, m5 ? buildChunkMeshM5(pp.pack, pp.slice, centre, terrain, undefined, pp.overrides, undefined, parts, slice.count) : await buildPlainChunk(pp.pack, pp.slice, centre, terrain, undefined, pp.overrides, null, fractureKernelReady));
      }
      // the occluders: the pack's buildings this mesh draws, less the ones the editor changed (src/gen/occluders.ts) and the
      // ones drawn open near the camera, which hide nothing
      const seen = openHere?.heads;
      if (mesh && occluders && !parts) mesh.occ = buildOccluders(pack, slice, centre, terrain, skip, seen ? { has: (b: number) => seen.has(b) || !!overrides?.has(b) } : overrides, ed ? { has: (b: number) => ed.moved.has(b) || ed.shaped.has(b) } : undefined) ?? undefined;
    }
    else if (m.kind === 'hdetail') {
      // the same buildings again, for their small parts only (the camera has come near enough to see them)
      const { specs, stations, zones } = m5 && hero ? await chunkSpecs(centre) : { specs: null, stations: [], zones: [] };
      if (specs) heroMesh = buildHeroChunk(pack, slice, centre, terrain, specs, 'detail', heroPack, buildingEditsFor(pack, slice, centre), stations, zones, shopKit).mesh;
    }
    // (with the editor's kerbs and furniture: src/data/worldEdits.ts)
    else if (m.kind === 'roads') road = buildRoadBase(pack, slice, centre, chunkSize, terrain, blockEditsOf(m.ci, m.cj), blocksAround(m.ci, m.cj));
    // the bridges the editor is changing, on their own (src/bridges/build.ts: the road chunks leave them out)
    else if (m.kind === 'bridges') road = buildBridgeChunk(pack, slice, centre, chunkSize, terrain, blockEditsOf(m.ci, m.cj), blocksAround(m.ci, m.cj));
    // (the rule-placed kiosks, stalls and billboards keep off the fuel stations' forecourts: null without stations near)
    else if (m.kind === 'detail') det = buildRoadDetail(pack, slice, centre, chunkSize, terrain,
      forecourtsAt(centre),
      blockEditsOf(m.ci, m.cj), blocksAround(m.ci, m.cj));
  }
  // a block the packs have no buildings in, with buildings placed in the editor: theirs alone
  if (!slice && terrain && (m.kind === 'buildings' || (m.kind === 'rparts' && m5))) {
    const placed = blockEditsOf(m.ci, m.cj)?.placed;
    if (placed?.length) {
      if (m5) await m5;
      const pp = placedPack(placed, m.ci, m.cj, centre, pack.quant);
      if (pp.slice.count) mesh = m5 ? buildChunkMeshM5(pp.pack, pp.slice, centre, terrain, undefined, pp.overrides, undefined, m.kind === 'rparts') : await buildPlainChunk(pp.pack, pp.slice, centre, terrain, undefined, pp.overrides, null, fractureKernelReady);
    }
  }
  const tops = nearTops && terrain && (mesh || heroMesh || road) && await initTops() ? chunkTops(centre, mesh, heroMesh, road) : null;
  const msg: GenResponse = { type: 'chunk', id: m.id, ci: m.ci, cj: m.cj, kind: m.kind, mesh, hero: heroMesh, road, detail: det, tops, balc, yardPots: yardRecs, fetchMs, fetchBytes: cached ? 0 : pack.bytes };
  const meshBufs = (m: ChunkMesh): ArrayBufferLike[] => [m.positions.buffer, m.uvs.buffer, m.colors.buffer, m.indices.buffer, m.bounds.buffer, ...(m.styles ? [m.styles.buffer] : []), ...(m.walls ? [m.walls.buffer] : []), ...(m.opens ? [m.opens.buffer] : []), ...(m.openRec ? [m.openRec.buffer] : []), ...(m.occ ? [m.occ.buffer] : []),
    ...(m.straw ? [m.straw.positions.buffer, m.straw.normals.buffer, m.straw.uvs.buffer, m.straw.colors.buffer, m.straw.pbr.buffer, m.straw.indices.buffer, m.straw.bounds.buffer] : [])];
  // (a parts record's own arrays are shared empties: only its tiles' go across)
  const transfer: ArrayBufferLike[] = mesh ? (mesh.tiles ? [mesh.bounds.buffer, ...mesh.tiles.flatMap(meshBufs)] : meshBufs(mesh)) : roadTransfer(road, det);
  transfer.push(...heroTransfer(heroMesh));
  if (tops) transfer.push(tops.data.buffer);
  if (balc) transfer.push(balc.index.buffer, ...balc.lists.map((l) => l.buffer));
  if (yardRecs) transfer.push(yardRecs.buffer);
  active.delete(m.id);
  scope.postMessage(msg, transfer as Transferable[]);
}

/** The tops of a chunk result's flat surfaces (src/gen/tops.ts): the buildings' shells or their roofs' parts, the
 *  authored buildings' opaque faces (their small parts and glass are left out), the road decks and their concrete. */
function chunkTops(centre: [number, number], mesh: ChunkMesh | null, h: HeroMesh | null, road: RoadBase | null): Tops | null {
  const t0 = performance.now(), half = chunkSize / 2;
  const g = new TopsGrid(centre[0] - half, centre[1] - half, centre[0] + half, centre[1] + half);
  if (mesh) for (const m of mesh.tiles ?? [mesh]) g.mesh(m.positions, m.indices);
  const o = h?.opaque;
  if (h && o) {
    if (h.packed) { const f = o as HeroFaces; g.faces(f.a, f.b, f.c, f.d, f.count, h.origin[0], h.origin[1]); }
    else { const p = o as HeroMeshPart; g.mesh(p.positions, p.indices); }
  }
  // (of the road surface only its raised parts: the carriageways lie on the ground, which answers there)
  if (road?.surface) g.mesh(road.surface.positions, road.raised ? road.surface.indices.subarray(road.raised[0], road.raised[1]) : road.surface.indices);
  if (road) for (const s of [road.up, road.conc]) if (s) g.mesh(s.positions, s.indices);
  return g.finish(terrain!, t0);
}

/** The tops of a landmark's opaque surfaces (src/gen/tops.ts): its model in world axes, listed triangles */
function landmarkTops(model: LandmarkMesh, anchor: readonly number[]): Tops | null {
  const t0 = performance.now(), half = chunkSize / 2;
  const g = new TopsGrid(anchor[0] - half, anchor[1] - half, anchor[0] + half, anchor[1] + half);
  for (const p of [model.opaque, model.clear]) if (p) g.mesh(p.positions);
  return g.finish(terrain!, t0);
}

/** The authored specs of a chunk with the fuel stations' canopy footprints added as skips, and its stations (the
 *  kit builds them with the authored buildings; a chunk with stations and no authored building still gets its specs). */
async function chunkSpecs(centre: [number, number]): Promise<{ specs: Map<string, HeroSpec> | null; stations: StationRow[]; zones: StationRow[] }> {
  const x0 = centre[0] - chunkSize / 2, y0 = centre[1] - chunkSize / 2, x1 = centre[0] + chunkSize / 2, y1 = centre[1] + chunkSize / 2;
  let specs = await heroSpecsIn(x0, y0, x1, y1);
  const stations = stationsIn(x0, y0, x1, y1);
  // stations whose canopy could cover a footprint of this chunk (the footprints under it are left to the kit)
  const zones = stationsIn(x0 - 30, y0 - 30, x1 + 30, y1 + 30);
  const skips = fuelSkips(x0, y0, x1, y1);
  if (skips.length || zones.length) {
    specs = new Map(specs ?? []);
    for (const k of skips) specs.set(k.id, k);
  }
  return { specs, stations, zones };
}

/** Pack indices of the chunk's authored buildings (the building detail layer leaves their roofs alone); those the roof
 *  kernel draws from a spec go into `bare` (they keep their shop gates only). */
async function heroSkip(pack: DecodedPack, slice: ChunkSlice, centre: [number, number], bare: Set<number>): Promise<Set<number> | undefined> {
  const { specs, zones } = await chunkSpecs(centre);
  return specs ? heroIndices(pack, slice, centre, specs, zones, bare) : undefined;
}

/** Pack indices of the shipped footprints that a hand-built model with a low version stands in for (the two beaches):
 *  that model is drawn and walked through on every preset, so they go on Low and Medium too, and from the collision */
function replacedBy(pack: DecodedPack, slice: ChunkSlice, centre: [number, number]): Set<number> | undefined {
  const r = chunkSize / 2;
  let specs: Map<string, HeroSpec> | null = null;
  for (const l of LANDMARKS) {
    if (!l.low || !l.replace.length || l.bounds[0] > centre[0] + r || l.bounds[2] < centre[0] - r || l.bounds[1] > centre[1] + r || l.bounds[3] < centre[1] - r) continue;
    specs ??= new Map();
    for (const id of l.replace) specs.set(id, { id, name: l.id, skip: true, floors: 1, skin: [] });
  }
  return specs ? heroIndices(pack, slice, centre, specs) : undefined;
}

/** the footprints that are not in the collision: a hand-built model with a low version stands in for them (replacedBy), or a
 *  fuel station's canopy, whose columns and islands are solid as its kit draws them (src/gen/solids.ts), on every preset */
function notSolid(pack: DecodedPack, slice: ChunkSlice, centre: [number, number]): Set<number> | undefined {
  const models = replacedBy(pack, slice, centre), under = underStations(pack, slice, centre);
  return models && under ? new Set([...models, ...under]) : models ?? under;
}
/** the footprints under the fuel stations' canopies, whatever the preset draws there */
function underStations(pack: DecodedPack, slice: ChunkSlice, centre: [number, number]): Set<number> | undefined {
  const r = chunkSize / 2, box = [centre[0] - r, centre[1] - r, centre[0] + r, centre[1] + r] as const, skips = fuelSkips(...box, true);
  const zones = stationsIn(box[0] - 30, box[1] - 30, box[2] + 30, box[3] + 30, true);
  return skips.length || zones.length ? heroIndices(pack, slice, centre, new Map(skips.map((k) => [k.id, k])), zones) : undefined;
}

/** A chunk's near mesh of its open buildings and fuel stations (src/gen/opens.ts), the same buildings left out and changed as
 *  in its own mesh: `cj` is the chunk's key (the layer has its own sites) */
async function handleOpens(m: GenChunk, t0: number): Promise<void> {
  const ci = m.cj >> 12, cj = m.cj & 4095, { pack: pp, cached } = getPack(m.file);
  const [pack, file, paint] = await Promise.all([pp, solidsFile(ci, cj, url), opensPaint(ci, cj, url)]);
  await fractureKernelReady;
  const fetchMs = cached && !file ? 0 : performance.now() - t0, gone = cancelled.delete(m.id);
  let mesh: ChunkMesh | null = null;
  if (!gone && terrain) {
    const centre: [number, number] = [detail[0] + (ci + 0.5) * chunkSize, detail[1] + (cj + 0.5) * chunkSize], r = chunkSize / 2;
    const slice = pack.chunks.find((c) => c.ci === ci && c.cj === cj) ?? null, ed = slice && buildingEditsFor(pack, slice, centre);
    const models = slice ? replacedBy(pack, slice, centre) : undefined, skip = ed ? new Set([...(models ?? []), ...ed.skip]) : models;
    const opens = openShells(ci, cj, slice ? underStations(pack, slice, centre) : undefined, ed);
    if (opens) mesh = buildOpenMesh(ed ? editedPack(pack, slice!, centre, ed) : pack, slice ?? { ci, cj, first: 0, count: 0 }, centre, terrain, skip, opens, file, paint,
      stationsIn(centre[0] - r, centre[1] - r, centre[0] + r, centre[1] + r, true));
  }
  active.delete(m.id);
  if (gone) scope.postMessage({ type: 'cancelled', id: m.id } satisfies GenResponse);
  else scope.postMessage({ type: 'chunk', id: m.id, ci: m.ci, cj: m.cj, kind: m.kind, mesh, road: null, detail: null, fetchMs, fetchBytes: cached ? 0 : pack.bytes } satisfies GenResponse,
    mesh ? [mesh.positions.buffer, mesh.uvs.buffer, mesh.colors.buffer, mesh.indices.buffer, mesh.bounds.buffer, mesh.around!.buffer, ...(mesh.things ? [mesh.things.buffer] : [])] as Transferable[] : []);
}

/** the messages that came while the kernel was loading (null: it is in): the ground is in its memory (src/gen/
 *  groundKernel.ts), so nothing is answered before it, and then all in the order they came */
let held: GenRequest[] | null = null;
scope.onmessage = (e: MessageEvent) => { if (held) held.push(e.data as GenRequest); else handle(e.data as GenRequest); };

function handle(m: GenRequest): void {
  // (no builder is running between two messages: the last jobs' grounds go)
  freeGrounds();
  if (m.type === 'init') {
    dataRoot = m.dataRoot;
    detail = m.detail;
    chunkSize = m.chunk;
    // (what the editor draws is built by every block it crosses: src/gen/worldEdits.ts blockEditsOf)
    setEditsFrame(detail[0], detail[1], chunkSize);
    hero = !!m.hero;
    heroPack = m.heroPack !== false;
    setHeroRoutes(m.heroRoutes !== false);
    setFuel(m.fuel === true);
    setRoadWear(!!m.wear);
    setRoadWeathered(!!m.weathered);
    setRoadConcrete(!!m.concrete);
    setDrainCover(m.drainCover === true);
    // (the editor's drains in the concrete library's look too, a covered one's top traced)
    setDrainCut(m.concrete ? cutDrains : null);
    setRoadMedians(m.medians !== false);
    setTrackModelled(m.track === true);
    // (the level crossings: read before the first chunk is made, so every road detail has its tables)
    xings = null; cityXings = null; kernelIn = false;
    // (fetched now, made in the kernel's memory once it is in)
    const railFile = m.crossings ? Crossings.file(`${dataRoot}rail/crossings.json`) : null;
    xingReady = null;
    vegDensity = m.vegDensity ?? 1;
    leafTrees = m.leafTrees === true;
    vegSlot = m.vegSlot ?? -1;
    vegCity = m.vegCity !== false;
    gateKit = m.gates === true;
    wallStyles = m.wallStyles !== false;
    wallPiers = m.wallPiers !== false;
    plainWalls = m.plainWalls === true;
    wireMesh = m.wireMesh !== false;
    fencesOnly = m.fencesOnly === true;
    wallConc = m.concrete === true;
    if (m.fracture) setFractureLook({ cap: m.fracture[0], rubbleCap: m.fracture[1], rough: m.fracture[2], minCrack: m.fracture[3] });
    shopKit = m.shops === true;
    setShopFronts(m.shopFronts === true);
    setShopRooms(m.shopRooms === true);
    occluders = m.occluders === true;
    nearTops = m.nearTops === true;
    solidWalls = m.solidWalls === true;
    openNear = m.openNear === true;
    setLandmarkTs(m.landmarkTs === true);
    if (nearTops) void initTops(); // (the Rust raster, wasm/accra-tops: fetched and compiled only when the tops are on)
    setRoofKit((m.roofKit ?? 0) > 0);
    setSecretRoofs(m.secretRoofs ?? 0);
    setOpenings(m.openings === true, m.openDebug === true);
    setPorches(m.porches === true && m.balconies === true, m.porchForce);
    setCarports(m.carports === true, m.carportForce);
    setAerials(m.aerials === true);
    setWasteBins(m.wasteBins === true);
    balcOn = m.balconies === true; setBalconyDoors(balcOn, m.balconyForce, m.openings === true);
    yardShare = m.yardTanks ?? 0;
    yardPlantsShare = m.yardPlants ?? 0; yardPlantsLevel = yardLevel(yardPlantsShare, m.yardShrubs === true, m.yardPots ?? 0);
    yardPreset = [yardPlantsShare, yardPlantsLevel];
    if (m.m5) m5 = initBuildingKernel().catch((e: unknown) => { console.error('M5 building kernel', e); m5 = null; });
    // (the same wasm module as the M5 kernel: loaded once, after it when it loads, or a second instance would replace
    // the first under the buildings' mesher: "memory access out of bounds")
    fractureKernelReady = (m5 ?? Promise.resolve()).then(() => initFractureKernel(genWasmUrl)).then(() => {
      useGround(genKernel, genKernel.wasm_memory() as WebAssembly.Memory);
      setBallastShaped(m.ballast === true);
      // (forecourts with no compound walls: the hand-built landmarks', on every preset, whatever it draws there: a wall is
      // solid on all of them, and Low and Medium draw none, so one across a forecourt stopped you with nothing to see)
      setForecourts(Float64Array.from(LANDMARKS.flatMap((l) => l.noWalls ?? []).flat()));
    }).catch((e: unknown) => { console.error("fracture kernel", e); });
    if (railFile) xingReady = fractureKernelReady.then(() => initGround()).then(() => railFile).then((f) => { cityXings = f; layRail(); })
      .catch((e: unknown) => { console.error('level crossings', e); });
    // the ground in that module's memory, its only copy in this worker (the roads and the fallbacks still work on the
    // small module if that one would not load)
    const wait: GenRequest[] = held = [], data = m.terrain;
    void fractureKernelReady.then(() => initGround()).then(() => { terrain = new TerrainSampler(data, true); })
      .catch((e: unknown) => { console.error('the ground kernel', e); })
      .then(() => { held = null; wait.forEach(handle); });
  } else if (m.type === 'flush') {
    packs.clear(); wallPacks.clear(); vegPacks.clear(); yardPacks.clear(); yardFlush();
    reloads++;
  } else if (m.type === 'roadLive') {
    liveRoads.clear();
    for (const k in m.chunks) {
      const [ci, cj] = k.split(',').map(Number);
      liveRoads.set(ci * 4096 + cj, m.chunks[k]);
    }
  } else if (m.type === 'zones') {
    setRoadZones(m.zones);
  } else if (m.type === 'ramps') {
    setRampLooks(m.ramps);
  } else if (m.type === 'roadLooks') {
    // (in the Rust of the buildings' module: the road chunks asked for from now on wait for it)
    if (m.looks.looks.length || looksReady) looksReady = fractureKernelReady.then(() => setRoadLooks(m.looks)).catch((e: unknown) => { console.error('road looks', e); });
  } else if (m.type === 'bridges') {
    setBridges(m);
  } else if (m.type === 'sculpt') {
    // the editor's sculpting: every height from here on has it (the chunks it touches are made again next)
    if (terrain) {
      terrain.sculpt ??= new SculptField(m.grid);
      for (const k in m.tiles) terrain.sculpt.set(k, m.tiles[k]);
    }
  } else if (m.type === 'yardShare') {
    [yardPlantsShare, yardPlantsLevel] = m.on ? yardPreset : [0, 0];
  } else if (m.type === 'barriers') {
    // the barriers the game's crashes bent or knocked out (src/game/barriers.ts): every wall chunk made from now on has them
    setBarrierDamage(m.bends, m.damage, m.want);
  } else if (m.type === 'edits') {
    if (m.rail !== undefined) railMade = m.rail; if (m.fuel) setFuelEdits(m.fuel);
    setWorldEdits(withStations(withRailRoads(m.blocks)));
    plantsOnly = m.only ? new Set(m.only) : null;
    if (m.lines) setLines(m.lines, detail[0], detail[1], chunkSize);
    // (the railway drawn in the editor: at the start with the city's crossings, after that at once)
    if (m.rail !== undefined && kernelIn) layRail();
  } else if (m.type === 'drawnRoads') {
    // the roads drawn in the editor: the road system comes in with the first of them
    const t0 = performance.now(), id = m.id;
    import('./drawnRoads').then((d) => {
      const transfer: Transferable[] = [];
      const result = d.buildDrawnRoads(m.entities, terrain!, transfer, m.look);
      scope.postMessage({ type: 'drawnRoads', id, result, ms: performance.now() - t0 } satisfies GenDrawnRoadsResult, [...new Set(transfer)]);
    }).catch((err: unknown) => {
      scope.postMessage({ type: 'drawnRoads', id, result: null, ms: performance.now() - t0, message: err instanceof Error ? err.message : String(err) } satisfies GenDrawnRoadsResult);
    });
  } else if (m.type === 'cancel') {
    if (active.has(m.id)) cancelled.add(m.id);
  } else if (m.type === 'chunk') {
    handleChunk(m).catch((err: unknown) => {
      cancelled.delete(m.id);
      active.delete(m.id);
      const msg: GenResponse = { type: 'error', id: m.id, message: err instanceof Error ? err.message : String(err) };
      scope.postMessage(msg);
    });
  }
}
