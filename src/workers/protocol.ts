// Messages between the main thread and the workers. Results carry transferable buffers.
import type { LiveLooks } from '../roads/cityLook';
import type { BridgeUpdate } from '../bridges/types';
import type { NightPixels } from '../gen/nightPainter';
import type { ChunkMesh } from '../gen/buildings';
import type { HeroMesh } from '../gen/hero/out';
import type { LandmarkMesh } from '../gen/landmark';
import type { NearKitMesh } from '../gen/nearKit';
import type { RoadBase, RoadDetail } from '../gen/roads';
import type { Grid8, SlopeLevel } from '../gen/terrainMaps';
import type { TerrainData } from '../gen/terrainSampler';
import type { VegChunk } from '../gen/vegetation';
import type { LinesChunk, LinesData } from '../gen/lines';
import type { Bounds } from '../geo/frame';
import type { RoadZone } from '../roads/types';
import type { BlockEdits } from '../data/worldEdits';
import type { FuelEdit } from '../fuel/types';
import type { EntityBase } from '@sculptor/core/types';
import type { DrawnRoadsResult } from './drawnRoads';
import type { SculptData } from '../gen/sculpt';
import type { CollideChunk } from '../game/shared';
import type { Tops } from '../gen/tops';
import type { BalconyEdit, BalconyParts } from '../gen/balconies';
import type { PorchEdit } from '../gen/porches';
import type { CarportEdit } from '../gen/carports';

/** what a chunk job builds: buildings, the road base (surfaces, decals, bridges), the LOD0 street detail or (M5) compound walls and gates;
 *  'hdetail': the small parts of the chunk's authored buildings (mullions, frames, sills, rails), asked for near the camera only;
 *  or, for 'landmark', a hand-built model: the job's `cj` is its index in the registry (src/hero/landmarks.gen.ts) and `file` its GLB */
/** 'veg': a chunk's trees and shrubs (src/gen/vegetation.ts); the layer brings its own sites, the job's `ci` is the site's index
 *  and `cj` the chunk's key (ci * 4096 + cj), `file` its placement pack */
/** 'lines': a chunk's drains and hedges drawn in the editor (src/gen/lines.ts); the layer brings its own sites, the job's
 *  `cj` is the chunk's key (ci * 4096 + cj) */
/** 'collide': the chunk as collision for the game (src/gen/collide.ts); its `file` is the buildings', roads' and walls'
 *  packs joined by '|' */
/** 'nearkit': a beach bar's fittings (src/render/nearKits.ts, Quality.barKit); the layer has its own sites, the job's `cj` is the
 *  model's index in the registry and `file` the bar's own file */
/** 'opens': a chunk's buildings open at the ground and its fuel stations as Low and Medium draw them near the camera
 *  (src/stream/openLayer.ts, Quality.openNear); the layer has its own sites, the job's `cj` is the chunk's key, `file` its pack */
export type LayerKind = 'buildings' | 'opens' | 'roads' | 'detail' | 'walls' | 'bdetail' | 'hdetail' | 'landmark' | 'veg' | 'lines' | 'collide' | 'bridges' | 'rparts' | 'nearkit';

export interface GenInit { type: 'init'; dataRoot: string; terrain: TerrainData; detail: Bounds; chunk: number; workerIndex: number; m5?: boolean; hero?: boolean;
  /** authored buildings as face records (Quality.heroPack) */ heroPack?: boolean;
  /** each building chunk's occluders for the occlusion worker (Quality.occlusion > 0; src/gen/occluders.ts) */ occluders?: boolean;
  /** each result's flat surfaces' tops for the near plane (Quality.nearTops; src/gen/tops.ts) */ nearTops?: boolean;
  /** each hand-built model's solid walls, for the vehicles behind them (Quality.lifeCull 2; src/render/solidWalls.ts) */ solidWalls?: boolean;
  /** the hand-built models by the TypeScript, not the Rust (?landmark=ts: src/gen/landmarkKernel.ts) */ landmarkTs?: boolean;
  /** the buildings open at the ground drawn open near the camera (Quality.openNear, without M5) */ openNear?: boolean;
  /** the route streets' authored buildings (Quality.heroRoutes; default on) */ heroRoutes?: boolean;
  /** the fuel stations' kit (Quality.fuel; default off) */ fuel?: boolean;
  /** road wear (Quality.roadWear): carriageways and kerbs carry road coordinates for the shader */ wear?: boolean;
  /** the ground's detail (Quality.groundDetail): standing concrete weathers (BridgeEnv.weathered) */ weathered?: boolean;
  /** Quality.concrete: the bridges' concrete in a mesh of its own with each bridge's look (src/surface) */ concrete?: boolean;
  /** Quality.drainCover (with the concrete): covered drains' tops in a mesh of their own for their shader */ drainCover?: boolean;
  /** median islands (Quality.medians): off leaves them out of the road meshes */ medians?: boolean;
  /** the railway's sleepers and rails modelled round the camera (Quality.track, src/rail/track.ts): left out of the road detail */ track?: boolean;
  /** the level crossings' tables (Quality.railCrossings, src/rail/crossings.ts): read from rail/crossings.json and laid in the road detail */ crossings?: boolean;
  /** share of the plants kept (Quality.vegDensity) */ vegDensity?: number;
  /** every tree sheds the default leaves (Quality.leaves and leafTrees) */ leafTrees?: boolean;
  /** for the look checks: every tree drawn as this model (src/veg/eden.gen.ts VEG_TREE_MODELS; ?vegmodel=N), -1 as dealt; plus (tone + 1) * 128 with ?vegtone=T */ vegSlot?: number;
  /** for the look checks: false deals every tree as its pipeline tone says, as before the city's colours (?vegcity=0) */ vegCity?: boolean;
  /** the gates as records for the instanced models (Quality.gates > 0), not in the walls' mesh */ gates?: boolean;
  /** the staggered and old compound walls as themselves (Quality.wallStyles; src/gen/wallStyles.ts) */ wallStyles?: boolean;
  /** most of the city's render and block walls with piers (Quality.wallPiers) */ wallPiers?: boolean;
  /** the walls jobs' plain form, for the buildings' M0 program (Quality.plainWalls where M5 is off) */ plainWalls?: boolean;
  /** the walls' wire mesh panels (Quality.wireMesh > 0) */ wireMesh?: boolean;
  /** the walls jobs build the mesh fences alone (Quality.fences, where M5 is off) */ fencesOnly?: boolean;
  /** the roofs' kinds (Quality.roofKit; M5 only) */ roofKit?: number;
  /** the share of secret roofs built (Quality.secretRoofs; M5 with roofKit only) */ secretRoofs?: number;
  /** the share of pitched-roof houses with tanks on a stand in the yard (Quality.yardTanks; M5 only) */ yardTanks?: number;
  /** the yards' plants (Quality.yardPlants, yardShrubs, yardPots: src/gen/yardPlants.ts): the share of Accra's rates, the
   *  shrubs and crops, the pots' range (m; 0 none) */ yardPlants?: number; yardShrubs?: boolean; yardPots?: number;
  /** the balconies (Quality.balconies > 0; M5 only: src/gen/balconies.ts), and their doors in the openings' records */ balconies?: boolean;
  /** (?balc=key:value,...: every building's balconies so, for the look checks) */ balconyForce?: BalconyEdit | null;
  /** the buildings' openings records for the facade shader (Quality.openings > 0; M5 only: src/gen/openings.ts) */ openings?: boolean; /** (?opendbg=1) */ openDebug?: boolean;
  /** porches at the doors, laid out with the balconies (Quality.porches > 0: src/gen/porches.ts) */ porches?: boolean;
  /** (?porch=key:value,...: every house's porch so, for the look checks) */ porchForce?: PorchEdit | null;
  /** carports inside the gates (Quality.carports > 0: src/gen/carports.ts) */ carports?: boolean;
  /** (?carport=key:value,...: every house's carport so) */ carportForce?: CarportEdit | null;
  /** TV dishes and Yagis on the buildings (Quality.aerials > 0: src/gen/aerials.ts) */ aerials?: boolean;
  /** the waste bins by the gates, in the yards, at shops, markets and junctions (Quality.wasteBins > 0: src/gen/wasteBins.ts) */ wasteBins?: boolean;
  /** how much of a crash's fracture is made (src/destruct/blows.ts FractureLook: Quality.fractureBodies, fractureRubble,
   *  fractureRough, crackMin) */ fracture?: [number, number, number, number];
  /** the shops' gates as records for the models (Quality.shopGates > 0) */ shops?: boolean;
  /** the shops' insides are stocked rooms (Quality.shopRoom > 0) */ shopRooms?: boolean;
  /** open shops put goods out in front of them (Quality.shopRoom and trade on) */ shopFronts?: boolean }
export interface GenChunk { type: 'chunk'; id: number; ci: number; cj: number; file: string; kind: LayerKind;
  /** (a 'collide' job of the market stands alone, file 's|<roads>': what is solid of them, src/gen/collide.ts collideStands; of a 'bdetail'
   *  job: their outlines, eight floats each, kept clear of in the yards) */ stands?: Float32Array }
export interface GenCancel { type: 'cancel'; id: number }
/** placed structures' zones: the road base leaves the pipeline's decks under them out (src/gen/roads.ts setRoadZones) */
export interface GenZones { type: 'zones'; zones: RoadZone[] }
/** the speed ramps' looks set in the editor (src/roads/types.ts RoadEdit bumps: x, y, high, top, slope, across each, 0
 *  where unset): the street detail reads them (src/gen/roads.ts setRampLooks); sent before the chunks they are in are
 *  made again */
export interface GenRamps { type: 'ramps'; ramps: Float32Array }
/** the looks set on the city's roads in the editor (src/roads/cityLook.ts): read by the road chunks (src/gen/roadLooks.ts),
 *  sent before the chunks they are in are made again */
export interface GenRoadLooks { type: 'roadLooks'; looks: LiveLooks }
/** the editor's block edits (src/data/worldEdits.ts): hidden, changed and moved buildings, plants taken out and added
 *  (src/gen/worldEdits.ts); sent whenever they change, before the chunks they touch are generated again */
export interface GenEdits { type: 'edits'; blocks: Record<string, BlockEdits>;
  /** the fuel stations changed in the editor, by id (src/fuel/types.ts FuelEdit); absent: as they were */
  fuel?: Record<string, FuelEdit>;
  /** while blocks are isolated in the editor: the only blocks whose plants are made (the rest come back empty) */
  only?: string[] | null;
  /** the drains and hedges drawn in the editor, when they changed (absent: as they were) */
  lines?: LinesData }
/** the roads drawn in the editor (Clay road entities), to mesh with flight-sim's road system (src/workers/drawnRoads.ts) */
export interface GenDrawnRoads { type: 'drawnRoads'; id: number; entities: EntityBase[];
  /** in the city's materials (Quality.drawnLook), with road wear (absent: Clay's look) */
  look?: { city: boolean; wear: boolean } }
/** the editor's sculpting changed (src/gen/sculpt.ts): these blocks' tiles as they now are (null: no longer sculpted) */
export interface GenSculpt { type: 'sculpt'; grid: Omit<SculptData, 'tiles'>; tiles: Record<string, Float32Array | null> }
/** the editor's Reload (src/editor/reloadCanvas.ts): the packs held are forgotten and fetched again, past the browser's
 *  cache, so chunks made after it read the data files as they are now (after a bake) */
export interface GenFlush { type: 'flush' }
/** what the game's crashes did to the rails, barriers and walls this session (src/game/barriers.ts; src/gen/walls.ts
 *  setBarrierDamage): sent whole whenever it changes, before the wall chunks it touches are made again */
export interface GenBarriers { type: 'barriers'; bends: Float32Array; damage: Float32Array;
  /** the damage records (by serial) whose pieces the walls job is to make, once (src/destruct/pieces.ts) */ want?: Float32Array }
/** the editor's live road preview (src/editor/roadLive.ts): the chunks whose road data comes from a preview's road pack
 *  ("ci,cj" -> its URL on the dev server, /__roadlive/pack/...), sent whole whenever it changes, before those chunks are
 *  made again; every other chunk reads the live packs */
export interface GenRoadLive { type: 'roadLive'; chunks: Record<string, string> }
/** the yards' plants off, or back as the preset has them, in the chunks made from now on (the cost driver's live A/B,
 *  tools/looks/yardplantsprof.mjs, through AccraApi.yardShare; src/gen/yardPlants.ts) */
export interface GenYardShare { type: 'yardShare'; on: boolean }
export type GenRequest = GenInit | GenChunk | GenCancel | GenZones | GenRamps | GenRoadLooks | GenEdits | GenDrawnRoads | GenSculpt | GenFlush | GenModel | GenBridges | GenBarriers | GenRoadLive | GenYardShare;
/** the bridges (src/bridges, world.json `bridges`): the road chunks build them in place of the old decks; all of them at
 *  load, then the ones the editor changes (src/bridges/types.ts BridgeUpdate) */
export interface GenBridges extends BridgeUpdate { type: 'bridges' }
/** a model (a GLB in the landmarks' form) read into a landmark's parts on flat ground, in its own axes, for the main
 *  thread to place where it likes (the trains: src/rail/trains.ts) */
export interface GenModel { type: 'model'; id: number; file: string }

export interface GenChunkResult {
  type: 'chunk';
  id: number;
  ci: number;
  cj: number;
  kind: LayerKind;
  mesh: ChunkMesh | null;
  /** M5 authored buildings of a buildings job (src/gen/hero): the opaque surfaces and the glass; of an 'hdetail' job: the small parts */
  hero?: HeroMesh | null;
  /** the model of a landmark job (src/gen/landmark.ts) */
  landmark?: LandmarkMesh | null;
  /** the fittings of a 'nearkit' job (src/gen/nearKit.ts) */
  kit?: NearKitMesh | null;
  /** the tops of its flat surfaces (roofs, decks) for the near plane (Quality.nearTops; src/gen/tops.ts) */
  tops?: Tops | null;
  /** the solid walls of a landmark job's model (Quality.lifeCull 2; src/gen/tops.ts uprights) */
  walls?: Float32Array | null;
  /** the plants of a 'veg' job */
  veg?: VegChunk | null;
  /** the drains and hedges of a 'lines' job */
  lines?: LinesChunk | null;
  /** the collision of a 'collide' job */
  collide?: CollideChunk | null;
  /** the balconies of a 'bdetail' job (Quality.balconies; src/gen/balconyChunk.ts) */
  balc?: BalconyParts | null;
  /** the yards' pots and ridges of a 'bdetail' job (Quality.yardPots; src/gen/yardPlants.ts YARD_PACKED floats a record) */
  yardPots?: Float32Array | null;
  road: RoadBase | null;
  detail: RoadDetail | null;
  fetchMs: number;      // pack fetch + decompress + decode (0 when cached)
  fetchBytes: number;   // compressed pack bytes downloaded for this job (0 when cached)
}
export interface GenError { type: 'error'; id: number; message: string }
export interface GenCancelled { type: 'cancelled'; id: number }
export interface GenDrawnRoadsResult { type: 'drawnRoads'; id: number; result: DrawnRoadsResult | null; ms: number; message?: string }
export interface GenModelResult { type: 'model'; id: number; model: LandmarkMesh | null; message?: string }
export type GenResponse = GenChunkResult | GenError | GenCancelled;

export interface WorldInit {
  type: 'init';
  dataRoot: string;
  files: { overview: string; terrain: string; ground: string };
  /** the night light's coarse layer: the whole detail domain on a square this many pixels across (the size of the window
   *  around the camera: they are the two layers of one texture) */
  nightFar: number;
  /** take the grading (Quality.grade): grade.bin, fetched beside terrain.bin */
  grade?: boolean;
}
/** after the city is flyable: paint the night light's coarse layer, fetch the ground classes */
export interface WorldLater { type: 'night' | 'ground' }
/** paint one rectangle of the night light around the camera: `w` x `h` pixels of `px` metres from its north-west corner */
export interface NightRect { type: 'nightRect'; id: number; x0: number; y1: number; w: number; h: number; px: number }
export type WorldRequest = WorldInit | WorldLater | NightRect;

/**
 * GPU terrain inputs (src/gen/terrainMaps.ts): RG half-float slope maps with mips, the node height bounds pyramid, and
 * built-up coverage (0..255) on the ring grid for the far-field carpet
 */
export interface TerrainMaps { slopeDetail: SlopeLevel[]; slopeRing: SlopeLevel[]; nodeBounds: Float32Array; coverRing: Grid8 }

export type WorldResponse =
  | { type: 'terrain'; data: TerrainData; ms: number; bytes: number }
  | { type: 'terrainMaps'; maps: TerrainMaps; ms: number }
  | { type: 'night'; night: NightPixels; ms: number; bytes: number }
  | { type: 'nightRect'; id: number; img: NightPixels; ms: number }
  | { type: 'ground'; classes: Uint8Array; w: number; h: number; ms: number; bytes: number }
  | { type: 'error'; message: string };

/** Minimal typing for a dedicated worker scope (avoids pulling the WebWorker lib into the DOM build). */
export interface WorkerScope {
  postMessage(message: unknown, transfer?: Transferable[]): void;
  onmessage: ((e: MessageEvent) => void) | null;
}
