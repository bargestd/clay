// Generation worker: fetch + decompress + decode packs (LRU per worker), build chunk meshes for the three layers
// (buildings, road base, LOD0 street detail).
import { fetchContainer } from '../data/container';
import { decodePack, decodeWalls, type ChunkSlice, type DecodedPack, type WallData } from '../data/pack';
import { buildChunkMesh } from '../gen/buildings';
import { buildChunkMeshM5, initBuildingKernel } from '../gen/buildingsM5';
import { buildOccluders } from '../gen/occluders';
import { buildWallMesh, damaged, setBarrierDamage, setFractureLook } from '../gen/walls';
import { initFractureKernel } from '../destruct/kernel';
import genWasmUrl from '../wasm/pkg/accra_gen_bg.wasm?url';
import { buildBuildingDetail } from '../gen/buildingDetail';
import { buildHeroChunk, heroIndices, heroTransfer } from '../gen/hero/chunk';
import { buildLandmark, landmarkTransfer } from '../gen/landmark';
import type { HeroMesh } from '../gen/hero/out';
import { heroSpecsIn, setHeroRoutes } from '../hero/index';
import { fuelSkips, fuelWallCutIn, setFuel, setFuelEdits, stationsIn } from '../fuel/index';
import type { StationRow } from '../fuel/types';
import { LANDMARKS } from '../hero/landmarks.gen';
import type { HeroSpec } from '../hero/types';
import { buildRoadBase, buildRoadDetail, carriageways, roadBed, setRoadMedians, setRoadWear, setRoadZones, type RoadBase, type RoadDetail } from '../gen/roads';
import { buildVegChunk, decodeVeg, vegTransfer, type VegPack } from '../gen/vegetation';
import { blockEditsOf, blocksAround, buildingEditsFor, editedPack, setWorldEdits } from '../gen/worldEdits';
import { mergeMeshes, placedPack } from '../gen/placedBuildings';
import { editPlants } from '../gen/worldEditsPlants';
import { TerrainSampler } from '../gen/terrainSampler';
import { buildLinesChunk, linesTransfer, setLines } from '../gen/lines';
import { collideBase, collideRoads, collideWalls } from '../gen/collide';
import { collideTransfer } from '../game/shared';
import { SculptField } from '../gen/sculpt';
import type { Bounds } from '../geo/frame';
import type { GenChunk, GenDrawnRoadsResult, GenRequest, GenResponse, WorkerScope } from './protocol';

const scope = self as unknown as WorkerScope;
let terrain: TerrainSampler | null = null;
/** the editor's isolated blocks, while there are any: the only ones that get plants */
let plantsOnly: Set<string> | null = null;
let dataRoot = '';
let detail: Bounds = [0, 0, 0, 0];
let chunkSize = 500;
let m5: Promise<void> | null = null;       // M5 building kernel (wasm), when the page asked for it
/** the fracture's kernels (the same wasm module: src/destruct/kernel.ts), loaded at init: a walls job with a crash's
 *  damage in it waits for them */
let fractureKernelReady: Promise<void> = Promise.resolve();
let hero = false;                          // M5 authored buildings (High and Ultra)
let heroPack = true;                       // ... as face records (Quality.heroPack)
const cancelled = new Set<number>();
const active = new Set<number>();
const packs = new Map<string, Promise<DecodedPack>>();
const wallPacks = new Map<string, Promise<WallData>>();
const MAX_PACKS = 12;          // building and road packs of the ~6 packs around the camera
const vegPacks = new Map<string, Promise<VegPack>>();
let vegDensity = 1;
let gateKit = false;                       // gates as records for the instanced models (Quality.gates)
let wallStyles = true;                     // the staggered and old walls as themselves (Quality.wallStyles)
let wallPiers = true;                      // the city's walls with piers (Quality.wallPiers)
let shopKit = false;                       // the shops' gates as records for the models (Quality.shopGates)
let occluders = false;                     // each building chunk's occluders (Quality.occlusion; src/gen/occluders.ts)
/** how many times the editor reloaded the data (GenFlush): fetched with it in the query after the first, past the
 *  browser's cache */
let reloads = 0;
const url = (file: string) => dataRoot + file + (reloads ? `?reload=${reloads}` : '');

function getPack(file: string): { pack: Promise<DecodedPack>; cached: boolean } {
  const hit = packs.get(file);
  if (hit) {
    packs.delete(file);
    packs.set(file, hit);                      // LRU touch
    return { pack: hit, cached: true };
  }
  const p = fetchContainer(url(file)).then(({ container, bytes }) => decodePack(container, bytes));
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

function roadTransfer(r: RoadBase | null, d: RoadDetail | null): ArrayBufferLike[] {
  const out: ArrayBufferLike[] = [];
  for (const m of [r?.surface, r?.up]) if (m) out.push(m.positions.buffer, m.layers.buffer, m.colors.buffer, m.indices.buffer, m.bounds.buffer);
  // (the ground laid flat under the roads goes as a copy: the worker keeps its own for the chunk's other jobs)
  if (r?.bed) r.bed = r.bed.slice();
  if (r?.bed) out.push(r.bed.buffer);
  if (r?.surface?.road) out.push(r.surface.road.buffer);
  if (d?.solid?.road) out.push(d.solid.road.buffer);
  if (r?.decals) out.push(r.decals.positions.buffer, r.decals.uvs.buffer, r.decals.params.buffer, r.decals.indices.buffer, r.decals.bounds.buffer);
  if (d?.solid) out.push(d.solid.positions.buffer, d.solid.layers.buffer, d.solid.colors.buffer, d.solid.indices.buffer, d.solid.bounds.buffer);
  if (d?.mask) out.push(d.mask.positions.buffer, d.mask.indices.buffer, d.mask.bounds.buffer);
  if (d) out.push(d.props.buffer, d.cables.buffer);
  return out;
}

/** generated compound walls left out round the hand-built landmarks (their open forecourts), with the authored buildings */
const WALL_CUTS = LANDMARKS.flatMap((l) => l.noWalls ?? []);
const wallCut = (x: number, y: number): boolean => WALL_CUTS.some(([x0, y0, x1, y1]) => x >= x0 && x <= x1 && y >= y0 && y <= y1);
/** the landmarks' forecourts and the fuel stations' (src/fuel: off with Quality.fuel) have no compound walls */
function wallCutsIn(centre: [number, number]): ((x: number, y: number) => boolean) | undefined {
  const fc = fuelWallCutIn(centre[0] - chunkSize / 2, centre[1] - chunkSize / 2, centre[0] + chunkSize / 2, centre[1] + chunkSize / 2);
  if (fc) return WALL_CUTS.length ? (x, y) => wallCut(x, y) || fc(x, y) : fc;
  return WALL_CUTS.length ? wallCut : undefined;
}

async function handleChunk(m: GenChunk): Promise<void> {
  const t0 = performance.now();
  active.add(m.id);
  if (m.kind === 'landmark') {
    // a hand-built model: its file read and made ready to draw here (nothing is kept: the browser's cache holds the file)
    const entry = LANDMARKS[m.cj];
    const res = await fetch(url(m.file));
    if (!res.ok) throw new Error(`${m.file}: ${res.status}`);
    const glb = await res.arrayBuffer();
    if (cancelled.delete(m.id)) {
      active.delete(m.id);
      scope.postMessage({ type: 'cancelled', id: m.id } satisfies GenResponse);
      return;
    }
    const fetchMsL = performance.now() - t0;
    const model = terrain ? buildLandmark(glb, entry.anchor, entry.ground ?? [0, 0], terrain) : null;
    const lmsg: GenResponse = { type: 'chunk', id: m.id, ci: m.ci, cj: m.cj, kind: m.kind, mesh: null, road: null, detail: null, landmark: model,
      fetchMs: fetchMsL, fetchBytes: Number(res.headers.get('content-length')) || glb.byteLength };
    active.delete(m.id);
    scope.postMessage(lmsg, landmarkTransfer(model) as Transferable[]);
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
    const veg = terrain && (!plantsOnly || plantsOnly.has(`${vci},${vcj}`))
      ? editPlants(buildVegChunk(vd, m.cj, centreV, chunkSize, terrain, vegDensity), m.cj, centreV, chunkSize, terrain, vegDensity) : null;
    const vmsg: GenResponse = { type: 'chunk', id: m.id, ci: m.ci, cj: m.cj, kind: m.kind, mesh: null, road: null, detail: null, veg, fetchMs: fetchMsV, fetchBytes: vc ? 0 : vd.bytes };
    active.delete(m.id);
    scope.postMessage(vmsg, vegTransfer(veg) as Transferable[]);
    return;
  }
  if (m.kind === 'collide') {
    // the chunk as collision for the game (src/gen/collide.ts), in three parts: 'b|<buildings>|<walls>|<plants>' the
    // ground, buildings, walls and trees, 'r|<roads>' what the road base generator makes, 'd|<roads>' what the street detail one makes;
    // with the editor's edits as the drawn chunk has them, and the gates kept in the walls' mesh (no gate kit) so they
    // collide too
    // (and the ground's part its roads' pack, '|<roads>' last: the ground laid flat under them, src/gen/roads.ts roadBed)
    const [part, f1, f2, f3, f4] = m.file.split('|');
    const roads = part !== 'b';
    const g1 = f1 ? getPack(f1) : null, g2 = !roads && f2 ? getWalls(f2) : null, g3 = !roads && f3 ? getVeg(f3) : null;
    const g4 = !roads && f4 ? getPack(f4) : null;
    // (a region with no plants has no plants' file)
    const [p1, wd, vd, p4] = await Promise.all([g1?.pack ?? null, g2?.pack ?? null, g3?.pack.catch(() => null) ?? null, g4?.pack.catch(() => null) ?? null]);
    // (a crash's fracture breaks a wall by the Rust kernel only: the same blow the same way in every job)
    if (wd && damaged()) await fractureKernelReady;
    const fetchMsC = (!g1 || g1.cached) && (!g2 || g2.cached) && (!g3 || g3.cached) && (!g4 || g4.cached) ? 0 : performance.now() - t0;
    if (cancelled.delete(m.id)) {
      active.delete(m.id);
      scope.postMessage({ type: 'cancelled', id: m.id } satisfies GenResponse);
      return;
    }
    const centreC: [number, number] = [detail[0] + (m.ci + 0.5) * chunkSize, detail[1] + (m.cj + 0.5) * chunkSize];
    const sl = p1?.chunks.find((c) => c.ci === m.ci && c.cj === m.cj) ?? null;
    const block = blockEditsOf(m.ci, m.cj);
    const key = m.ci * 4096 + m.cj + (part === 'r' ? 1 : part === 'd' ? 2 : 0) * (1 << 24);
    let collide = null;
    if (terrain && roads) {
      const rb = p1 && sl && part === 'r' ? buildRoadBase(p1, sl, centreC, chunkSize, terrain, block, blocksAround(m.ci, m.cj)) : null;
      collide = collideRoads(key, centreC, terrain, rb,
        p1 && sl && part === 'd' ? buildRoadDetail(p1, sl, centreC, chunkSize, terrain,
          m5 && hero ? fuelWallCutIn(centreC[0] - chunkSize / 2, centreC[1] - chunkSize / 2, centreC[0] + chunkSize / 2, centreC[1] + chunkSize / 2) : null, block,
          blocksAround(m.ci, m.cj)) : null,
        p1 && sl && part === 'r' ? carriageways(p1, sl) : null,
        rb ? rb.bed : p1 && sl ? roadBed(p1, sl, centreC, chunkSize, terrain, block, blocksAround(m.ci, m.cj)) : null);
    } else if (terrain) {
      const ed = p1 && sl ? buildingEditsFor(p1, sl, centreC) : null;
      const round = [-1, 0, 1].flatMap((di) => [-1, 0, 1].map((dj) => (di || dj ? blockEditsOf(m.ci + di, m.cj + dj) : undefined)));
      // (the plants as the view has them: the preset's density, the editor's edits: src/gen/vegetation.ts)
      const vk = m.ci * 4096 + m.cj;
      const plants = vd && (!plantsOnly || plantsOnly.has(`${m.ci},${m.cj}`))
        ? editPlants(buildVegChunk(vd, vk, centreC, chunkSize, terrain, vegDensity), vk, centreC, chunkSize, terrain, vegDensity) : null;
      const s4 = p4?.chunks.find((c) => c.ci === m.ci && c.cj === m.cj) ?? null;
      collide = collideBase(key, centreC, chunkSize, terrain,
        p1 && sl ? { pack: ed ? editedPack(p1, sl, centreC, ed) : p1, slice: sl, skip: ed?.skip } : null,
        wd ? buildWallMesh(wd, m.ci, m.cj, centreC, terrain, m5 && hero ? wallCutsIn(centreC) : undefined, block, round, false, chunkSize) : null, plants,
        p4 && s4 ? roadBed(p4, s4, centreC, chunkSize, terrain, block, blocksAround(m.ci, m.cj)) : null);
    }
    if (collide) collide.ms = performance.now() - t0 - fetchMsC;
    active.delete(m.id);
    scope.postMessage({ type: 'chunk', id: m.id, ci: m.ci, cj: m.cj, kind: m.kind, mesh: null, road: null, detail: null, collide, fetchMs: fetchMsC, fetchBytes: 0 } satisfies GenResponse,
      collideTransfer(collide) as Transferable[]);
    return;
  }
  if (m.kind === 'walls') {
    const { pack: wp, cached: wc } = getWalls(m.file);
    const wd = await wp;
    if (damaged()) await fractureKernelReady;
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
    const wm = terrain ? buildWallMesh(wd, m.ci, m.cj, centreW, terrain, m5 && hero ? wallCutsIn(centreW) : undefined, blockEditsOf(m.ci, m.cj), round, gateKit, chunkSize, wallStyles, wallPiers) : null;
    // (a crash's pieces made here: the chunk's walls collision as they are now goes with them, src/destruct/pieces.ts)
    if (wm?.fracture?.length) wm.fractureWalls = { key: m.ci * 4096 + m.cj, meshes: collideWalls(wm, centreW, chunkSize) };
    // (the barriers' collision records are the collision's alone: src/gen/collide.ts)
    if (wm) { delete wm.barriers; delete wm.barrierTris; }
    const wmsg: GenResponse = { type: 'chunk', id: m.id, ci: m.ci, cj: m.cj, kind: m.kind, mesh: wm, road: null, detail: null, fetchMs: fetchMsW, fetchBytes: wc ? 0 : wd.bytes };
    active.delete(m.id);
    scope.postMessage(wmsg, (wm ? [wm.positions.buffer, wm.uvs.buffer, wm.colors.buffer, wm.indices.buffer, wm.bounds.buffer, wm.styles!.buffer, wm.walls!.buffer, ...(wm.gates ? [wm.gates.buffer] : []), ...(wm.spikes ? [wm.spikes.buffer] : []),
      ...(wm.fracture ?? []).flatMap((f) => [f.bodies.buffer, f.pos.buffer, f.nrm.buffer, f.col.buffer, f.idx.buffer, f.at.buffer, f.rubble.buffer]),
      ...(wm.fractureWalls?.meshes ?? []).flatMap((q) => [q.v.buffer, q.i.buffer, ...(q.m ? [q.m.buffer] : [])])] : []) as Transferable[]);
    return;
  }
  const { pack: pp, cached } = getPack(m.file);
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
  let heroMesh: HeroMesh | null = null;
  if (slice && terrain) {
    if (m.kind === 'bdetail') {
      if (m5) await m5;
      let skip = hero ? await heroSkip(pack, slice, centre) : undefined;
      // the editor's edited buildings stay bare: their parts would sit on the shell as it was (a change of its shops'
      // gates alone leaves it as it is, with its gates as the edit says)
      const ed = buildingEditsFor(pack, slice, centre);
      const shopOnly = (b: number) => Object.keys(ed!.raw.get(b) ?? {}).every((k) => k === 'shopGate' || k === 'shopOpen');
      if (ed) skip = new Set([...(skip ?? []), ...[...ed.edited].filter((b) => !shopOnly(b))]);
      const bd = buildBuildingDetail(pack, slice, centre, terrain, skip, shopKit, ed?.raw);
      det = bd ? { solid: null, mask: null, props: bd.props, cables: new Float32Array(0), genMs: bd.genMs } : null;
    } else if (m.kind === 'buildings') {
      if (m5) await m5;
      let skip: Set<number> | undefined;
      let overrides: Map<number, HeroSpec> | undefined;
      // the editor's edits (src/gen/worldEdits.ts): hidden, changed (over any authored settings) and moved buildings,
      // the authored ones too; on Low and Medium the plain shells take them from an edited copy of the pack
      const ed = buildingEditsFor(pack, slice, centre);
      if (m5 && hero) {
        const { specs, stations, zones } = await chunkSpecs(centre);
        if (specs) {
          const hc = buildHeroChunk(pack, slice, centre, terrain, specs, 'shell', heroPack, ed, stations, zones, shopKit);
          heroMesh = hc.mesh;
          skip = hc.skip;
          overrides = hc.overrides;
        }
      }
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
      mesh = m5 ? buildChunkMeshM5(ed ? editedPack(pack, slice, centre, ed, false) : pack, slice, centre, terrain, skip, overrides, ed?.moved)
        : buildChunkMesh(ed ? editedPack(pack, slice, centre, ed) : pack, slice, centre, terrain, ed?.skip);
      // the buildings placed in the editor (src/gen/placedBuildings.ts): their own small pack, merged into this mesh
      const placed = blockEditsOf(m.ci, m.cj)?.placed;
      if (placed?.length) {
        const pp = placedPack(placed, m.ci, m.cj, centre, pack.quant);
        if (pp.slice.count) mesh = mergeMeshes(mesh, m5 ? buildChunkMeshM5(pp.pack, pp.slice, centre, terrain, undefined, pp.overrides) : buildChunkMesh(pp.pack, pp.slice, centre, terrain));
      }
      // the occluders: the pack's buildings this mesh draws, less the ones the editor changed (src/gen/occluders.ts)
      if (mesh && occluders) mesh.occ = buildOccluders(pack, slice, centre, terrain, skip, overrides, ed?.moved) ?? undefined;
    }
    else if (m.kind === 'hdetail') {
      // the same buildings again, for their small parts only (the camera has come near enough to see them)
      const { specs, stations, zones } = m5 && hero ? await chunkSpecs(centre) : { specs: null, stations: [], zones: [] };
      if (specs) heroMesh = buildHeroChunk(pack, slice, centre, terrain, specs, 'detail', heroPack, buildingEditsFor(pack, slice, centre), stations, zones, shopKit).mesh;
    }
    // (with the editor's kerbs and furniture: src/data/worldEdits.ts)
    else if (m.kind === 'roads') road = buildRoadBase(pack, slice, centre, chunkSize, terrain, blockEditsOf(m.ci, m.cj), blocksAround(m.ci, m.cj));
    // (the rule-placed kiosks, stalls and billboards keep off the fuel stations' forecourts: null without stations near)
    else if (m.kind === 'detail') det = buildRoadDetail(pack, slice, centre, chunkSize, terrain,
      m5 && hero ? fuelWallCutIn(centre[0] - chunkSize / 2, centre[1] - chunkSize / 2, centre[0] + chunkSize / 2, centre[1] + chunkSize / 2) : null,
      blockEditsOf(m.ci, m.cj), blocksAround(m.ci, m.cj));
  }
  // a block the packs have no buildings in, with buildings placed in the editor: theirs alone
  if (!slice && terrain && m.kind === 'buildings') {
    const placed = blockEditsOf(m.ci, m.cj)?.placed;
    if (placed?.length) {
      if (m5) await m5;
      const pp = placedPack(placed, m.ci, m.cj, centre, pack.quant);
      if (pp.slice.count) mesh = m5 ? buildChunkMeshM5(pp.pack, pp.slice, centre, terrain, undefined, pp.overrides) : buildChunkMesh(pp.pack, pp.slice, centre, terrain);
    }
  }
  const msg: GenResponse = { type: 'chunk', id: m.id, ci: m.ci, cj: m.cj, kind: m.kind, mesh, hero: heroMesh, road, detail: det, fetchMs, fetchBytes: cached ? 0 : pack.bytes };
  const transfer: ArrayBufferLike[] = mesh ? [mesh.positions.buffer, mesh.uvs.buffer, mesh.colors.buffer, mesh.indices.buffer, mesh.bounds.buffer, ...(mesh.styles ? [mesh.styles.buffer] : []), ...(mesh.walls ? [mesh.walls.buffer] : []), ...(mesh.occ ? [mesh.occ.buffer] : [])] : roadTransfer(road, det);
  transfer.push(...heroTransfer(heroMesh));
  active.delete(m.id);
  scope.postMessage(msg, transfer as Transferable[]);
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

/** Pack indices of the chunk's authored buildings (the building detail layer leaves their roofs alone). */
async function heroSkip(pack: DecodedPack, slice: ChunkSlice, centre: [number, number]): Promise<Set<number> | undefined> {
  const { specs, zones } = await chunkSpecs(centre);
  return specs ? heroIndices(pack, slice, centre, specs, zones) : undefined;
}

scope.onmessage = (e: MessageEvent) => {
  const m = e.data as GenRequest;
  if (m.type === 'init') {
    terrain = new TerrainSampler(m.terrain);
    dataRoot = m.dataRoot;
    detail = m.detail;
    chunkSize = m.chunk;
    hero = !!m.hero;
    heroPack = m.heroPack !== false;
    setHeroRoutes(m.heroRoutes !== false);
    setFuel(m.fuel === true);
    setRoadWear(!!m.wear);
    setRoadMedians(m.medians !== false);
    vegDensity = m.vegDensity ?? 1;
    gateKit = m.gates === true;
    wallStyles = m.wallStyles !== false;
    wallPiers = m.wallPiers !== false;
    if (m.fracture) setFractureLook({ cap: m.fracture[0], rubbleCap: m.fracture[1], rough: m.fracture[2], minCrack: m.fracture[3] });
    shopKit = m.shops === true;
    occluders = m.occluders === true;
    if (m.m5) m5 = initBuildingKernel().catch((e: unknown) => { console.error('M5 building kernel', e); m5 = null; });
    // (the same wasm module as the M5 kernel: loaded once, after it when it loads, or a second instance would replace
    // the first under the buildings' mesher: "memory access out of bounds")
    fractureKernelReady = (m5 ?? Promise.resolve()).then(() => initFractureKernel(genWasmUrl)).catch((e: unknown) => { console.error("fracture kernel", e); });
  } else if (m.type === 'flush') {
    packs.clear(); wallPacks.clear(); vegPacks.clear();
    reloads++;
  } else if (m.type === 'zones') {
    setRoadZones(m.zones);
  } else if (m.type === 'sculpt') {
    // the editor's sculpting: every height from here on has it (the chunks it touches are made again next)
    if (terrain) {
      terrain.sculpt ??= new SculptField(m.grid);
      for (const k in m.tiles) terrain.sculpt.set(k, m.tiles[k]);
    }
  } else if (m.type === 'barriers') {
    // the barriers the game's crashes bent or knocked out (src/game/barriers.ts): every wall chunk made from now on has them
    setBarrierDamage(m.bends, m.damage, m.want);
  } else if (m.type === 'edits') {
    setWorldEdits(m.blocks);
    plantsOnly = m.only ? new Set(m.only) : null;
    if (m.fuel) setFuelEdits(m.fuel);
    if (m.lines) setLines(m.lines, detail[0], detail[1], chunkSize);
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
};
