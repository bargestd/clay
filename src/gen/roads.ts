// Road chunk geometry (generation workers), from the pipeline's road layers (pipeline/accra_pipeline/roads.py).
//   base   (chunks within the road radius): carriageways, aprons, laterite shoulders, decals (markings, ruts, edge dust,
//          patches, potholes, oil stains), bridge decks with parapets and piers, rail ballast.
//   detail (chunks within the LOD0 radius): raised sidewalks, kerbs, drains (open U-channels with a terrain stencil
//          mask, slab-covered with grate slots and broken slabs, earth ditches), sleepers and rails, props, cables.
// Everything is draped on the terrain. Polygons are split along the grid lines and diagonals the terrain LODs use
// (src/render/terrain.ts), coarsest first, and only as far as needed: a piece stops splitting once it lies within a
// centimetre of the terrain surface, down to the 7.8 m cells of the finest LOD. Lines (markings, kerbs, dust) get extra
// points only where their chord leaves the surface. Farther out, where the terrain mesh is coarser than the roads, the
// road shaders lift the surface a little with distance.
import { hash32 } from '../core/hash';
import type { ChunkSlice, DecodedPack, RoadData } from '../data/pack';
import type { BlockEdits, CityDrainLine, KerbEdit, MarkingEdit, MarkingLine, MarkStyle, PaveLook, SurfEdit } from '../data/worldEdits';
import { cityArrowFade, cityFade, decalOf, fadeOfWear, gapUnits, markWidth, sizeByte, styleOfLine } from './markings';
import { BED_N, chunkGround, MESH_STEP, type MeshGround, type TerrainSampler } from './terrainSampler';
import { blockEditsOf, blocksAround } from './worldEdits';
import { DropField } from './drops';
import { buildBridges, bridgesNear, bridgesOn, type BridgeEnv, type ConcSink } from '../bridges/build';
import { LOOK_BYTES, packConcrete } from '../surface/look';
import { carriageways as segmentsOf, ConcKernel, on_forecourt, type GroundMesh, type GroundTerrain, type RailCrossings, RoadLooks } from '../wasm/pkg/accra_gen.js';
import { ASK, looksNear, medianLayer, paveOf, type ChunkLooks } from './roadLooks';
import type { LiveLook, SideLook } from '../roads/cityLook';
import { dustEighths } from '../roads/cityLook';
import { LAMPS_WORKING, MATERIAL_LAYER } from '../roads/look';
import type { CurbPaint, CurbStyle } from '../roads/sides';
import { drainLook } from './drainLook';
import { cityWiresOf } from '../data/powerLines';
import type { RoadZone } from '../roads/types';
import { stationsIn } from '../fuel';
import { GROUND } from '../fuel/ground';
import { stationRows } from '../fuel/row';
import { DK, GRATE_L, GRATE_W, L, ROAD_Y, SIDEWALK_UP, type Rgb } from './roadKinds';
import type { Crossings } from '../rail/crossings';
import { drainFloor, drainFloorBare, kernelMemory, LAY, overDrain, putLine, putRings, roadKernel, stage, stageAreas, stageRings, withDrains } from './roadKernel';
import { adLayer } from '../render/ads/catalogue';

export { DK, L };

/** pack.py LINE_KIND */
const LK = { kerb: 0, kerbPainted: 1, drainOpen: 10, drainSlab: 11, ditch: 12, drainCrossing: 13, centreDash: 20, centreSolid: 21, laneDash: 22, edge: 23, stop: 24, zebra: 25, rut: 26, arrow: 27, rail: 30, guardrail: 31, barrier: 32, axis: 40 } as const;
/** furniture types (roads.py F): `speedBump` is a speed ramp as Ghana lays them (a paved table: speedTable), `speedHump`
 *  the asphalt hump the editor may choose instead (speedHump); `rampSign` the warning sign this makes for each (no pack
 *  holds one: roads.py F stops at 33) */
export const FT = { streetlightDouble: 1, streetlightSolar: 2, busStopPole: 10, speedBump: 17, rampSign: 32, speedHump: 33, lampSign: 44 } as const;
/** a speed ramp of either style: its variant byte is its road's width (dm), its height the road's */
const isRamp = (type: number): boolean => type === FT.speedBump || type === FT.speedHump;
/** the utility poles' types (roads.py F) */
const PROP_UTILITY = 3, PROP_UTILITY_LAMP = 4;
/** the roadside trade and advertising placed by rule (roads.py F: billboards 12 and 13, kiosks 14 and 15, umbrella
 *  stalls 16): they give way on a fuel station's forecourt, its totem and signs (src/fuel) */
const isTrade = (type: number): boolean => type >= 12 && type <= 16;

/** over the ground (m): a laterite shoulder (beside the carriageway, never under it: roads.py cuts it away), a kerb's
 *  top over the road, a raised sidewalk's top (the road as it was, 5 cm up, kept the same steps over it) */
const SHOULDER_Y = ROAD_Y, SIDEWALK_Y = ROAD_Y + SIDEWALK_UP;
/** a median island's top: soil or paving a few centimetres under its kerbs' tops */
const MEDIAN_Y = ROAD_Y + 0.06;
/** the sections a road's kerbs can be set to (src/roads/sides.ts CURB_STYLES), by number as the kernel has them */
const KERB_STYLE: Record<CurbStyle, number> = { battered: 0, bullnose: 1, square: 2, splayed: 3 };
const WHITE: Rgb = [255, 255, 255];

/** Road wear (High and Ultra): carriageways carry road coordinates for the shader's wear, kerbs their profile, and the
 *  scattered patch / pothole decals give way to the shader's own. Set by the page (gen.worker.ts 'init'). */
let WEAR = false;
export function setRoadWear(on: boolean): void { WEAR = on; }
/** Quality.groundDetail: concrete that stands in the weather (decks, piers, walls) weathers (BridgeEnv.weathered) */
let WEATHERED = false;
export function setRoadWeathered(on: boolean): void { WEATHERED = on; }
/** Quality.concrete: the bridges' concrete in a mesh of its own with each bridge's look in its vertices (ConcSolid,
 *  drawn by src/surface/material.ts); the shader lays the ground's splash, so no splash rings are built */
let CONCRETE = false;
export function setRoadConcrete(on: boolean): void { CONCRETE = on; }
/** Quality.drainCover with the concrete library: covered drains' tops in a mesh of their own, their joints, slots and
 *  brushing traced by their shader (CoverMesh); else painted on the road shader's concrete */
let COVER_TRACED = false;
export function setDrainCover(on: boolean): void { COVER_TRACED = on; }
/** whether this worker lays concrete with the library's look, and covered drains' tops for their traced shader (the
 *  editor's drains too: src/gen/drainConc.ts) */
export const roadConcreteOn = (): boolean => CONCRETE, coverTracedOn = (): boolean => CONCRETE && COVER_TRACED;
/** Quality.track: the railway's sleepers and rails are modelled and drawn round the camera by src/rail/track.ts, so
 *  the detail's merged ones (sleepersAndRails) are left out; the ballast stays here */
let TRACK_MODELLED = false;
export function setTrackModelled(on: boolean): void { TRACK_MODELLED = on; }
/** the railways' ballast on its own slope down to the ground, its foot ragged and dusty (Quality.ballast) */
export function setBallastShaped(on: boolean): void { roadKernel().shape_ballast(on); }
/** Quality.railCrossings: the level crossings' tables across their roads (src/rail/crossings.ts), null when off */
let CROSSINGS: Crossings | null = null;
export function setRailCrossings(x: Crossings | null): void { CROSSINGS = x; if (x) roadKernel().crossings(x.w as RailCrossings); else roadKernel().no_crossings(); }
/** the railways drawn in the editor, by chunk (gauge in cm, points from its middle), and whether it put crossings on the city's own (src/rail/laid.ts) */
const RAIL_RUNS = new Map<string, [number, number[]][]>(); /** their points' unit (m), and the kind of line a railway is in the road packs */ export const RAIL_Q = 0.05, RAIL_LINE = LK.rail; let RAIL_CUTS = false;
export function setDrawnRails(runs: readonly [number, number, number, number[]][], cuts: readonly number[]): void {
  RAIL_RUNS.clear();
  for (const [ci, cj, g, v] of runs) { const k = `${ci}_${cj}`, l = RAIL_RUNS.get(k); if (l) l.push([g, v]); else RAIL_RUNS.set(k, [[g, v]]); }
  RAIL_CUTS = cuts.length > 0; roadKernel().rail_cuts(Float64Array.from(cuts));
}
/** median islands between dual carriageways (Quality.medians): pack surfaces of kind 4 */
let MEDIANS = true;
export function setRoadMedians(on: boolean): void { MEDIANS = on; }

export interface SolidMesh { positions: Float32Array; layers: Uint8Array; colors: Uint8Array; indices: Uint32Array; bounds: Float32Array;
  /** road coordinates per vertex (the shader's aRd, four each), where the mesh has any: carriageways (metres along the
   *  road, offset from its centre line, half width, and how far the surface's real edge lies inside the nominal one)
   *  and kerbs (metres along, across and above the road, 0) */
  road?: Float32Array }
export interface DecalMesh { positions: Float32Array; uvs: Float32Array; params: Uint8Array; indices: Uint32Array; bounds: Float32Array }
/** concrete with a look of its own (Quality.concrete; src/surface): positions, the part's tint, the look (twelve bytes a
 *  vertex: src/surface/look.ts packConcrete), centimetres over the ground under it and under its face's top (two u16) */
export interface ConcMesh { positions: Float32Array; colors: Uint8Array; lookA: Uint8Array; lookB: Uint8Array; lookC: Uint8Array; heights: Uint16Array;
  /** metres on a face, two a vertex (ConcSolid: an upright face's along it, and 0; a top's or soffit's the world's
   *  turned to its strip's direction) */ along: Float32Array; indices: Uint32Array; bounds: Float32Array }
export interface MaskMesh { positions: Float32Array; indices: Uint32Array; bounds: Float32Array }
/** a covered drain's top (Quality.drainCover; src/render/drainCover.ts): positions, where on it (slabs along the drain from
 *  its start, metres across from its centre line, its left +) and its params (u8 x 4: its section, COVER; its slabs'
 *  length, cm; the drain's number; the channel's half-width, cm) */
export interface CoverMesh { positions: Float32Array; uvs: Float32Array; params: Uint8Array; indices: Uint32Array; bounds: Float32Array }
/** the open drains as collision (src/gen/collide.ts cuts the ground over them): `open` their openings as convex
 *  polygons (a corner count, then that many east, north pairs, absolute), `tris` what is inside them (walls, floor,
 *  ends: east, north, height for each corner, absolute), a run of numbers each time some were made */
export interface Pits { open: Float64Array[]; tris: Float64Array[] }
/** `up`: the decks over an open drain the editor drew (drawn before the drains' stencil mask, so it never cuts them) */
export interface RoadBase { surface: SolidMesh | null; up: SolidMesh | null; decals: DecalMesh | null; genMs: number;
  /** the bridges' concrete with their looks (Quality.concrete; absent: in `surface`) */
  conc?: ConcMesh | null;
  /** where in `surface`'s index the raised parts lie (decks, bridges, rail spans and banks: start, end); absent: anywhere */
  raised?: [number, number];
  /** the ground laid flat under this chunk's roads (src/gen/terrainSampler.ts levelChunk: metres added at its mesh
   *  corners, BED_N x BED_N), for the terrain's vertex shader and everything that stands on the ground; null: none */
  bed: Float32Array | null }
/** props: per instance type, x, y, z (ground), heading (rad, clockwise from north), variant */
export interface RoadDetail { solid: SolidMesh | null; mask: MaskMesh | null; props: Float32Array; cables: Float32Array; genMs: number;
  /** the cables by CABLE_CELL m square of the chunk (in that order in `cables`, a wire's eight segments together), for
   *  their ribbons close up (src/render/powerLines.ts cityCables): per cell holding any, its first segment, how many,
   *  and its box (min x y z, max x y z, three.js axes); null: none */
  cableCells?: Float32Array | null;
  /** the paint on the speed humps (the detail's only decals) */ decals?: DecalMesh | null;
  /** the road drains' concrete with its look (Quality.concrete; absent: in `solid`) */ conc?: ConcMesh | null;
  /** covered drains' tops for their own shader (Quality.drainCover; absent: in `solid`, painted) */ cover?: CoverMesh | null }

// ------------------------------------------------------------------------------------------------ growable buffers
class F32 {
  a = new Float32Array(4096); n = 0;
  push3(x: number, y: number, z: number): void {
    if (this.n + 3 > this.a.length) this.grow();
    this.a[this.n++] = x; this.a[this.n++] = y; this.a[this.n++] = z;
  }
  push2(x: number, y: number): void {
    if (this.n + 2 > this.a.length) this.grow();
    this.a[this.n++] = x; this.a[this.n++] = y;
  }
  private grow(): void { const b = new Float32Array(this.a.length * 2); b.set(this.a); this.a = b; }
  private fit(n: number): void { if (this.n + n > this.a.length) { const b = new Float32Array(Math.max(this.a.length * 2, this.n + n)); b.set(this.a.subarray(0, this.n)); this.a = b; } }
  add(v: Float32Array): void { this.fit(v.length); this.a.set(v, this.n); this.n += v.length; }
  zeros(n: number): void { this.fit(n); this.n += n; }                // (nothing past `n` is ever written)
  used(): Float32Array { return this.a.subarray(0, this.n); }
  out(): Float32Array { return this.a.slice(0, this.n); }
}
class U8 {
  a = new Uint8Array(4096); n = 0;
  push1(x: number): void { if (this.n + 1 > this.a.length) this.grow(); this.a[this.n++] = x; }
  push3(x: number, y: number, z: number): void {
    if (this.n + 3 > this.a.length) this.grow();
    this.a[this.n++] = x; this.a[this.n++] = y; this.a[this.n++] = z;
  }
  push4(x: number, y: number, z: number, w: number): void {
    if (this.n + 4 > this.a.length) this.grow();
    this.a[this.n++] = x; this.a[this.n++] = y; this.a[this.n++] = z; this.a[this.n++] = w;
  }
  private grow(): void { const b = new Uint8Array(this.a.length * 2); b.set(this.a); this.a = b; }
  add(v: Uint8Array): void {
    if (this.n + v.length > this.a.length) { const b = new Uint8Array(Math.max(this.a.length * 2, this.n + v.length)); b.set(this.a.subarray(0, this.n)); this.a = b; }
    this.a.set(v, this.n); this.n += v.length;
  }
  used(): Uint8Array { return this.a.subarray(0, this.n); }
  out(): Uint8Array { return this.a.slice(0, this.n); }
}
class U32 {
  a = new Uint32Array(8192); n = 0;
  push3(x: number, y: number, z: number): void {
    if (this.n + 3 > this.a.length) { const b = new Uint32Array(this.a.length * 2); b.set(this.a); this.a = b; }
    this.a[this.n++] = x; this.a[this.n++] = y; this.a[this.n++] = z;
  }
  push4(x: number, y: number, z: number, w: number): void {
    if (this.n + 4 > this.a.length) { const b = new Uint32Array(this.a.length * 2); b.set(this.a); this.a = b; }
    this.a[this.n++] = x; this.a[this.n++] = y; this.a[this.n++] = z; this.a[this.n++] = w;
  }
  add(v: Uint32Array): void {
    if (this.n + v.length > this.a.length) { const b = new Uint32Array(Math.max(this.a.length * 2, this.n + v.length)); b.set(this.a.subarray(0, this.n)); this.a = b; }
    this.a.set(v, this.n); this.n += v.length;
  }
  used(): Uint32Array { return this.a.subarray(0, this.n); }
  out(): Uint32Array { return this.a.slice(0, this.n); }
}

class Bounds3 {
  min = [Infinity, Infinity, Infinity]; max = [-Infinity, -Infinity, -Infinity];
  box(b: ArrayLike<number>): void { this.add(b[0], b[1], b[2]); this.add(b[3], b[4], b[5]); }
  add(x: number, y: number, z: number): void {
    if (x < this.min[0]) this.min[0] = x; if (x > this.max[0]) this.max[0] = x;
    if (y < this.min[1]) this.min[1] = y; if (y > this.max[1]) this.max[1] = y;
    if (z < this.min[2]) this.min[2] = z; if (z > this.max[2]) this.max[2] = z;
  }
  out(): Float32Array { return new Float32Array([...this.min, ...this.max]); }
}

/** Opaque geometry with a texture layer and a colour multiplier per vertex (three.js axes: X = x, Y = up, Z = -y). */
class Solid {
  p = new F32(); l = new U8(); c = new U8(); i = new U32(); b = new Bounds3();
  /** road coordinates (four per vertex), made when the first vertex that has them arrives */
  rd: F32 | null = null;
  nv = 0;
  v(x: number, y: number, h: number, layer: number, col: Rgb = WHITE): number {
    this.p.push3(x, h, -y); this.l.push1(layer); this.c.push3(col[0], col[1], col[2]);
    this.b.add(x, h, -y);
    if (this.rd) { this.rd.push2(0, 0); this.rd.push2(0, 0); }
    return this.nv++;
  }
  /** a vertex with road coordinates */
  vr(x: number, y: number, h: number, layer: number, col: Rgb, a: number, b: number, w: number, e = 0): number {
    if (!this.rd) { this.rd = new F32(); for (let k = 0; k < this.nv; k++) { this.rd.push2(0, 0); this.rd.push2(0, 0); } }
    this.p.push3(x, h, -y); this.l.push1(layer); this.c.push3(col[0], col[1], col[2]);
    this.b.add(x, h, -y);
    this.rd.push2(a, b); this.rd.push2(w, e);
    return this.nv++;
  }
  tri(a: number, b: number, c: number): void { this.i.push3(a, b, c); }
  /** quad a-b-c-d, counter-clockwise seen from its front */
  quad(a: number, b: number, c: number, d: number): void { this.i.push3(a, b, c); this.i.push3(a, c, d); }
  /** what a call of the kernel made, from vertex `nv` on (mesh.rs Batch; `at`: where its spans lie) */
  append(at: number): void {
    const M = kernelMemory(), s = new Uint32Array(M, at, 14), n = s[11];
    if (!n && !s[9]) return;
    this.p.add(new Float32Array(M, s[0], s[1])); this.l.add(new Uint8Array(M, s[2], s[3])); this.c.add(new Uint8Array(M, s[4], s[5]));
    if (s[7] && !this.rd) { this.rd = new F32(); this.rd.zeros(4 * this.nv); }
    if (s[7]) this.rd!.add(new Float32Array(M, s[6], s[7])); else if (this.rd) this.rd.zeros(4 * n);
    this.i.add(new Uint32Array(M, s[8], s[9]));
    const b = new Float64Array(M, s[10], 6);
    this.b.add(b[0], b[1], b[2]); this.b.add(b[3], b[4], b[5]);
    this.nv += n;
  }
  out(): SolidMesh | null {
    if (!this.i.n) return null;
    return { positions: this.p.out(), layers: this.l.out(), colors: this.c.out(), indices: this.i.out(), bounds: this.b.out(),
      ...(this.rd ? { road: this.rd.out() } : {}) };
  }
}

/** Concrete with a look of its own (ConcMesh): the bridge builder sets `look` before each bridge (src/bridges/build.ts
 *  ConcSink). A vertex's face top is the highest corner of the faces it is in (a pier's shaft: its top under the cap), so
 *  the runs start at the top edge of each face; its height over the ground is the drawn ground's under it.
 *
 *  A face's place on itself (`along`, metres) is laid here, not found in the shader: the shader's flat normal comes from
 *  screen derivatives and wavers by a ten-thousandth or so, and an upright face's direction from it times the city's
 *  coordinates (kilometres) scattered the scan across the face as vertical streaks. Upright faces: metres along them (up
 *  is the world's). Faces in a row along a wall (upright, sharing corners, turned less than CONC_TURN from each other)
 *  are one strip, its metres carried on from face to face, so a curved wall's scan runs on without a seam at each joint;
 *  a corner sharper than that starts a strip of its own (its vertices made twice). Tops and soffits: the world's metres
 *  turned to their strip's direction, its first face's longest edge, so the formwork's grain follows the deck or the
 *  cap and not the world's east; a strip holds the faces sharing corners within CONC_TURN of that direction, and a deck
 *  curving further starts another (a seam each 60 degrees or so of its curve). A strip starts at its first corner's
 *  metres along its directions, wrapped to CONC_WRAP (the values small enough to stay exact as floats). */
// (CONC_TURN and CONC_WRAP: wasm/accra-gen/src/roads/conc.rs TURN, WRAP)
let concKernel: ConcKernel | null = null;
const NO_CORNER = 0xffffffff;
export class ConcSolid implements ConcSink {
  p = new F32(); c = new U8(); la = new U8(); lb = new U8(); lc = new U8(); hg = new F32(); b = new Bounds3();
  /** the faces as given: four corners each (the fourth NO: a triangle) */
  f = new U32();
  look = new Uint8Array(LOOK_BYTES);
  nv = 0;
  constructor(private readonly ground: (x: number, y: number) => number) {}
  v(x: number, y: number, h: number, col: Rgb): number {
    this.p.push3(x, h, -y); this.c.push3(col[0], col[1], col[2]);
    const L = this.look;
    this.la.push4(L[0], L[1], L[2], L[3]); this.lb.push4(L[4], L[5], L[6], L[7]); this.lc.push4(L[8], L[9], L[10], L[11]);
    this.hg.push2(h - this.ground(x, y), h);
    this.b.add(x, h, -y);
    return this.nv++;
  }
  tri(a: number, b: number, c: number): void { this.f.push4(a, b, c, NO_CORNER); }
  quad(a: number, b: number, c: number, d: number): void { this.f.push4(a, b, c, d); }
  /** what calls of the kernel made, from vertex `nv` on (roads/mod.rs `made`: its part of the spans) */
  append(M: ArrayBuffer, s: Uint32Array): void {
    const n = s[9];
    if (!n) return;
    this.p.add(new Float32Array(M, s[0], 3 * n)); this.c.add(new Uint8Array(M, s[1], 3 * n));
    this.la.add(new Uint8Array(M, s[2], 4 * n)); this.lb.add(new Uint8Array(M, s[3], 4 * n)); this.lc.add(new Uint8Array(M, s[4], 4 * n));
    this.hg.add(new Float32Array(M, s[5], 2 * n)); this.f.add(new Uint32Array(M, s[6], s[7]));
    this.b.box(new Float64Array(M, s[8], 6));
    this.nv += n;
  }
  /** the mesh (wasm/accra-gen/src/roads/conc.rs) */
  out(): ConcMesh | null {
    if (!this.f.n) return null;
    const K = (concKernel ??= new ConcKernel()), nv = this.nv, to = K.room(nv, this.f.n / 4);
    // (the memory is asked for after the call, always: one that makes it grow leaves every earlier view dead)
    const m = kernelMemory(), a = new Uint32Array(m, to, 7);
    new Float32Array(m, a[0], 3 * nv).set(this.p.used()); new Uint8Array(m, a[1], 3 * nv).set(this.c.used());
    new Uint8Array(m, a[2], 4 * nv).set(this.la.used()); new Uint8Array(m, a[3], 4 * nv).set(this.lb.used()); new Uint8Array(m, a[4], 4 * nv).set(this.lc.used());
    new Float32Array(m, a[5], 2 * nv).set(this.hg.used()); new Uint32Array(m, a[6], this.f.n).set(this.f.used());
    const at = K.finish(this.b.min[0], this.b.min[1], this.b.min[2]), M = kernelMemory(), s = new Uint32Array(M, at, 16);
    const u8 = (k: number) => new Uint8Array(M, s[k], s[k + 1]).slice(), f32 = (k: number) => new Float32Array(M, s[k], s[k + 1]).slice();
    return { positions: f32(0), colors: u8(2), lookA: u8(4), lookB: u8(6), lookC: u8(8), heights: new Uint16Array(M, s[10], s[11]).slice(), along: f32(12), indices: new Uint32Array(M, s[14], s[15]).slice(), bounds: this.b.out() };
  }
}

class Decals {
  p = new F32(); uv = new F32(); prm = new U8(); i = new U32(); b = new Bounds3();
  nv = 0;
  /** a point's height on what lies over the road there (a railway crossing's table: onTables), else as given */
  lift: ((x: number, y: number, h: number) => number) | null = null;
  /** u: metres along, w: across (-1..1, or 0..1 for blobs and dust), params: kind, fade, seed, size */
  v(x: number, y: number, h: number, u: number, w: number, kind: number, fade: number, seed: number, size: number): number {
    if (this.lift) h = this.lift(x, y, h);
    this.p.push3(x, h, -y); this.uv.push2(u, w); this.prm.push4(kind, fade, seed, size);
    this.b.add(x, h, -y);
    return this.nv++;
  }
  /** triangle wound to face up whatever order its corners came in */
  triUp(a: number, b: number, c: number): void {
    const pa = this.p.a, ax = pa[a * 3], az = pa[a * 3 + 2];
    const cross = (pa[b * 3 + 2] - az) * (pa[c * 3] - ax) - (pa[b * 3] - ax) * (pa[c * 3 + 2] - az);
    if (cross >= 0) this.i.push3(a, b, c); else this.i.push3(a, c, b);
  }
  /** quad wound to face up whatever order its corners came in */
  quadUp(a: number, b: number, c: number, d: number): void {
    const pa = this.p.a, ax = pa[a * 3], az = pa[a * 3 + 2];
    const cross = (pa[b * 3 + 2] - az) * (pa[c * 3] - ax) - (pa[b * 3] - ax) * (pa[c * 3 + 2] - az);
    if (cross >= 0) { this.i.push3(a, b, c); this.i.push3(a, c, d); } else { this.i.push3(a, c, b); this.i.push3(a, d, c); }
  }
  /** a batch the kernel made (wasm/accra-gen/src/roads/mod.rs decals), its indices from this mesh's next vertex; what lies
   *  over the road there has raised it (`keep`: mesh.rs on_tables) */
  append(at: number): void {
    const M = kernelMemory(), s = new Uint32Array(M, at, 14), n = s[11];
    if (!n) return;
    const b = new Float64Array(M, s[10], 6);
    this.p.add(new Float32Array(M, s[0], s[1])); this.uv.add(new Float32Array(M, s[2], s[3])); this.prm.add(new Uint8Array(M, s[4], s[5]));
    this.i.add(new Uint32Array(M, s[6], s[7]));
    this.nv += n;
    this.b.add(b[0], b[1], b[2]); this.b.add(b[3], b[4], b[5]);
  }
  out(): DecalMesh | null {
    if (!this.i.n) return null;
    return { positions: this.p.out(), uvs: this.uv.out(), params: this.prm.out(), indices: this.i.out(), bounds: this.b.out() };
  }
}

// ------------------------------------------------------------------------------------------------ helpers
interface Ctx { rd: RoadData; ox: number; oy: number; q: number; t: TerrainSampler; bounds: [number, number, number, number]; seed: number;
  /** a chunk with sculpting: what is laid on the ground may be split once finer than the terrain's finest level, on its
   *  level over sculpted ground (half the spacing); everywhere else false */
  fine: boolean;
  /** the ground as the terrain draws it, laid flat under this chunk's roads (`bed`), which everything here is laid on (H) */
  m: MeshGround;
  bed: Float32Array | null;
  /** what the chunk's reshaped kerbs lay beside them (kerbFills), made once with the bed and kept with it */
  fills: KerbFill[];
  /** drape on the ground as it was beside a cutting (a ring's surface over the cutting it bridges: pack kind 3) */
  high: boolean;
  /** whether the polygon being draped is the city's (cut by the drawn surfaces) and raised (lowered by the drops) */
  useCut: boolean; useDrop: boolean;
  /** the open drains' openings and insides, when the chunk is made as collision (null: drawn) */
  pits: Pits | null;
  /** the road drains' concrete (Quality.concrete: their own mesh with their look; else the detail's solid) */
  dconc?: ConcSolid | null;
  /** covered drains' tops for their own shader (Quality.drainCover; null: painted on the detail's solid) */
  cover?: CoverSolid | null;
  /** the looks set on the city's roads near the chunk (null: none; src/gen/roadLooks.ts), and where they end */
  looks: ChunkLooks | null; lookEnds: Float64Array | null }

function makeCtx(p: DecodedPack, s: ChunkSlice, centre: [number, number], chunk: number, t: TerrainSampler, salt: number,
  edits?: BlockEdits, round?: readonly (BlockEdits | undefined)[]): Ctx {
  const [ox, oy] = centre;
  const c: Ctx = { rd: p.roads!, ox, oy, q: p.quant, t, m: null as unknown as MeshGround, bed: null, fills: [],
    fine: !!t.sculpt?.tile(s.ci, s.cj),
    bounds: [ox - chunk / 2, oy - chunk / 2, ox + chunk / 2, oy + chunk / 2],
    seed: hash32((Math.imul(s.ci, 4099) ^ Math.imul(s.cj, 131) ^ salt) >>> 0), high: false, useCut: false, useDrop: false, pits: null, looks: null, lookEnds: null };
  c.looks = looksNear(c.bounds);
  c.lookEnds = c.looks?.ends(c.bounds) ?? null;
  c.bed = bedOf(c, p, s, edits, round);
  c.m = chunkGround(t, s.ci, s.cj, c.bed);
  return c;
}

// ------------------------------------------------------------------------------------------------ the ground under the roads
/** The ground laid flat under a chunk's roads (Kobina, 5 Nov 2026): the corners of the terrain mesh's cells that any
 *  surface the road generators lay on the ground touches (carriageways, shoulders, rings, medians, sidewalks, as the
 *  editor left them, and the surfaces drawn in the editor, flat or raised), each block of them flat within FLAT_TOL laid
 *  on its two triangles (terrainSampler.ts levelChunk). The same for the road base, the street detail and the
 *  collision of a chunk, made once a worker: kept by pack (weakly: a pack the workers' cache lets go takes its tiles with
 *  it) and chunk, for as long as the chunk's edits are the same objects. */
type BedEntry = { e: BlockEdits | undefined; r: readonly (BlockEdits | undefined)[] | undefined; x: Crossings | null; tile: Float32Array | null; fills: KerbFill[] };
const beds = new WeakMap<DecodedPack, Map<number, BedEntry>>();
function bedOf(c: Ctx, p: DecodedPack, s: ChunkSlice, edits?: BlockEdits, round?: readonly (BlockEdits | undefined)[]): Float32Array | null {
  const same = (a?: readonly (BlockEdits | undefined)[], b?: readonly (BlockEdits | undefined)[]) =>
    a === b || (!!a && !!b && a.length === b.length && a.every((x, i) => x === b[i]));
  let byChunk = beds.get(p);
  if (!byChunk) beds.set(p, (byChunk = new Map()));
  const key = s.ci * 4096 + s.cj, hit = byChunk.get(key);
  if (hit && hit.e === edits && same(hit.r, round) && hit.x === CROSSINGS) { c.fills = hit.fills; return hit.tile; }
  const on: Float64Array[] = [];
  const [x0, , , y1] = c.bounds;
  const mark = (rings: Float64Array[]) => { if (rings[0] && rings[0].length >= 6) on.push(rings[0]); };
  const sEd = edits?.surfaces?.edits;
  for (let k = s.surf.first; k < s.surf.first + s.surf.count; k++) {
    const sf = surfOf(c, k, sEd?.[k - s.surf.first]);
    if (sf) mark(sf.rings);
  }
  for (const b of [edits, ...(round ?? [])]) for (const a of b?.surfaces?.added ?? []) if (!a.hidden && a.rings[0]?.length >= 3) mark(ringsFrom(a.rings));
  // (the road laid out to a kerb moved back, and a pavement carried forward to one moved in: their ground flat as well,
  // or near the camera the terrain's finer levels stood through the new asphalt as bare earth: Kobina, 3 Dec 2026,
  // "places where I reshaped the curbs and they revealed dirt below instead of the tarred road continuing")
  const fills = c.fills = kerbFills(c, s, edits);
  for (const f of fills) mark(f.rings);
  const d = c.t.t.detail.bounds;
  let tile: Float32Array | null = null;
  if (on.length) {
    // (the corners of the terrain's cells they touch, laid flat; at the sunk level crossings the road level with the rails:
    // wasm/accra-gen/src/roads/bed.rs, accra-ground's drape.rs, xing.rs `level`)
    stageAreas(on.map((r) => [r]));
    const at = roadKernel().bed(c.t.k as GroundTerrain, on.length, Math.round((x0 - d[0]) / MESH_STEP), Math.round((d[3] - y1) / MESH_STEP), x0, c.bounds[1], c.bounds[2], y1);
    if (at) tile = new Float32Array(kernelMemory(), at, BED_N * BED_N).slice();
  }
  byChunk.set(key, { e: edits, r: round, x: CROSSINGS, tile, fills });
  return tile;
}

/** the ground laid flat under this chunk's roads, as the road base and the street detail lay their surfaces on it
 *  (null: none): for the collision's ground (src/gen/collide.ts) */
export function roadBed(p: DecodedPack, s: ChunkSlice, centre: [number, number], chunk: number, t: TerrainSampler,
  edits?: BlockEdits, round?: readonly (BlockEdits | undefined)[]): Float32Array | null {
  return p.roads ? makeCtx(p, s, centre, chunk, t, 0, edits, round).bed : null;
}

/** what reaches a chunk and changes how its surfaces are laid: what its reshaped kerbs lay beside them, the level crossings
 *  (`rails`: 1 the sunk ones' tables, cut out of the road; 2 the strips of track the raised sidewalks stop at: xing.rs),
 *  the surfaces drawn in the editor and the dropped kerbs, from its block and the eight about it (`round`) */
function editsNear(c: Ctx, round: readonly (BlockEdits | undefined)[] | undefined, rails: 1 | 2): void {
  const K = roadKernel(), [x0, y0, x1, y1] = c.bounds;
  K.begin(x0, y0, x1, y1, c.fine);
  if (c.lookEnds?.length) K.ends(c.lookEnds);
  // (the surfaces that cut the city's away: all but those kept over them, as convex parts for draped pieces to be cut by
  // and as areas for the edges of raised surfaces, which keep their faces only outside: surf.rs Cutter)
  const areas = c.fills.map((f) => f.rings), before = areas.length, drops = [];
  for (const b of round ?? []) {
    for (const a of b?.surfaces?.added ?? []) if (!a.hidden && !a.keep && a.rings[0]?.length >= 3) areas.push(ringsFrom(a.rings));
    for (const d of b?.drops ?? []) if (!d.hidden) drops.push(d);
  }
  if (areas.length || CROSSINGS) { stageAreas(areas); K.cut(areas.length, before, rails); }
  if (drops.length) { const d = new DropField(drops); if (d.near(x0 - 2, y0 - 2, x1 + 2, y1 + 2)) K.drops(d.rows()); }
}

/** rings as an edit keeps them ([x, y][] each) */
const ringsFrom = (rings: [number, number][][]): Float64Array[] => rings.filter((r) => r.length >= 3).map((r) => Float64Array.from(r.flat()));
/** a surface's rings and layer as the editor left them (null: taken out) */
function surfOf(c: Ctx, k: number, ed: SurfEdit | undefined): { rings: Float64Array[]; layer: number } | null {
  if (ed?.hidden) return null;
  const rings = ed?.rings && ed.rings.length ? ringsFrom(ed.rings) : ringsOf(c, k);
  return rings.length ? { rings, layer: ed?.mat ?? c.rd.rsMat[k] } : null;
}

function ringOf(c: Ctx, ringIndex: number): Float64Array {
  const n = c.rd.rsRingLen[ringIndex], v0 = c.rd.rsRingVert[ringIndex];
  const out = new Float64Array(n * 2);
  for (let k = 0; k < n; k++) {
    out[2 * k] = c.ox + c.rd.rsVerts[(v0 + k) * 2] * c.q;
    out[2 * k + 1] = c.oy + c.rd.rsVerts[(v0 + k) * 2 + 1] * c.q;
  }
  return out;
}

function ringsOf(c: Ctx, k: number): Float64Array[] {
  const rings: Float64Array[] = [];
  for (let r = 0; r < c.rd.rsRings[k]; r++) rings.push(ringOf(c, c.rd.rsRingFirst[k] + r));
  return rings;
}

function lineOf(c: Ctx, k: number): Float64Array {
  const n = c.rd.lnLen[k], v0 = c.rd.lnVert[k];
  const out = new Float64Array(n * 2);
  for (let s = 0; s < n; s++) {
    out[2 * s] = c.ox + c.rd.lnVerts[(v0 + s) * 2] * c.q;
    out[2 * s + 1] = c.oy + c.rd.lnVerts[(v0 + s) * 2 + 1] * c.q;
  }
  return out;
}

/** a kerb's line as the editor left it (src/data/worldEdits.ts KerbEdit: null, taken out), else the pack's */
function kerbLineOf(c: Ctx, k: number, ed: KerbEdit | undefined): Float64Array | null {
  if (ed?.hidden) return null;
  return ed?.pts && ed.pts.length >= 2 ? Float64Array.from(ed.pts.flat()) : lineOf(c, k);
}

/** what a reshaped kerb does to the ground beside it (wasm/accra-gen/src/roads/fills.rs): the road laid out to a kerb moved
 *  back (`out`), or the raised pavement carried forward to one moved in, with its layer */
interface KerbFill { rings: Float64Array[]; out: boolean; layer: number }
function kerbFills(c: Ctx, s: ChunkSlice, edits: BlockEdits | undefined): KerbFill[] {
  const kEd = edits?.kerbs?.edits;
  if (!kEd) return [];
  const rd = c.rd, sEd = edits?.surfaces?.edits, v: number[] = [0];
  const isKerb = (k: number) => rd.lnKind[k] === LK.kerb || rd.lnKind[k] === LK.kerbPainted;
  // the kerbs moved or taken out: where each stood, where it stands, whether it does
  for (const key in kEd) {
    const ed = kEd[key], j = Number(key), k = s.line.first + j;
    if (!ed || !(ed.pts || ed.hidden) || j < 0 || j >= s.line.count || !isKerb(k)) continue;
    v[0]++;
    putLine(v, lineOf(c, k));
    putLine(v, ed.pts && ed.pts.length >= 2 ? ed.pts.flat() : []);
    v.push(ed.hidden ? 0 : 1);
  }
  if (!v[0]) return [];
  // the chunk's surfaces as the editor left them, and those drawn there: kind, layer, layer carried forward, rings
  const at = v.push(0) - 1;
  const surf = (kind: number, layer: number, walk: number, rings: Float64Array[]) => { v[at]++; v.push(kind, layer, walk); putRings(v, rings); };
  for (let k = s.surf.first; k < s.surf.first + s.surf.count; k++) {
    const ed = sEd?.[k - s.surf.first], sf = surfOf(c, k, ed);
    if (sf) surf(rd.rsKind[k], sf.layer, ed?.mat ?? L.pavers, sf.rings);
  }
  for (const a of edits?.surfaces?.added ?? []) {
    const rings = a.hidden ? [] : ringsFrom(a.rings);
    if (rings.length) surf(a.raised ? 1 : a.mat <= L.concreteOld || a.mat === L.concreteClean ? 0 : 2, a.mat, a.mat, rings);
  }
  // every kerb as it stands
  const kerbs: Float64Array[] = [];
  for (let k = s.line.first; k < s.line.first + s.line.count; k++) {
    const pts = isKerb(k) ? kerbLineOf(c, k, kEd[k - s.line.first]) : null;
    if (pts) kerbs.push(pts);
  }
  for (const a of edits?.kerbs?.added ?? []) if (!a.hidden && a.pts.length >= 2) kerbs.push(Float64Array.from(a.pts.flat()));
  putRings(v, kerbs);
  stage(v);
  const K = roadKernel(), m = K.fills(...c.bounds), o = new Float64Array(kernelMemory(), K.out_ptr(), m), out: KerbFill[] = [];
  for (let i = 0, k = 1; i < o[0]; i++) {
    const road = o[k] === 1, layer = o[k + 1], lens = Array.from(o.subarray(k + 3, k + 3 + o[k + 2]));
    k += 3 + lens.length;
    out.push({ out: road, layer, rings: lens.map((l) => o.slice(k, (k += l))) });
  }
  return out;
}

/** the ground as drawn (flat on the terrain mesh's 7.8 m triangles, or on its level's half-size ones over sculpted
 *  ground, a few mm clear of them), or as it was beside a cutting: what every surface, line and kerb here is laid on, so
 *  that each lies on the triangles drawn under it and on the game's heightfield */
const H = (c: Ctx, x: number, y: number) => (c.fine ? c.m.roadAt(x, y, c.high) : c.m.at(x, y, c.high));

const layFlags = (c: Ctx): number => (c.high ? LAY.high : 0) | (c.useCut ? LAY.cut : 0) | (c.useDrop ? LAY.drop : 0);

/** the pack's centre line k as the kernel reads it (a paved carriageway's: pack line kind 40), or null: another line */
const axisOf = (c: Ctx, k: number): number => (c.rd.lnAx ? c.rd.lnAx[k] : -1);

/** The chunk's carriageways' centre lines given to the kernel, which lays a worn road's coordinates from the one a piece
 *  belongs to, in the looks set on them (street.rs `axes`); whether there are any */
function axesSet(c: Ctx, s: ChunkSlice): boolean {
  const rd = c.rd, v: number[] = [];
  let n = 0;
  for (let k = s.line.first; k < s.line.first + s.line.count; k++) {
    const a = axisOf(c, k);
    if (a < 0 || rd.lnLen[k] < 2) continue;
    const pts = lineOf(c, k);
    v.push(pts.length / 2, Math.max(1, rd.lnW[k] / 20), rd.axA[a], rd.axC[a], rd.axB[a], rd.axS[a]);
    for (let i = 0; i < pts.length; i++) v.push(pts[i]);
    n++;
  }
  if (!n) return false;
  stage(v);
  roadKernel().axes(n, looksIn(c), c.looks?.table(AXIS) ?? NONE);
  return true;
}

/**
 * The chunk's carriageway centre lines for the game (street.rs `carriageways`: a spawn goes on the nearest): per segment
 * east and north at each end (m from the chunk's centre), half the width (m), then lanes | one-way << 4.
 */
export function carriageways(p: DecodedPack, s: ChunkSlice): Float32Array {
  const rd = p.roads, i = s.line.first, j = i + s.line.count;
  if (!rd?.lnAx || i === j) return new Float32Array(0);
  return segmentsOf(rd.lnAx.subarray(i, j), rd.lnLen.subarray(i, j), rd.lnW.subarray(i, j),
    rd.lnVerts.subarray(2 * rd.lnVert[i], 2 * (rd.lnVert[j - 1] + rd.lnLen[j - 1])), rd.axA, p.quant);
}

// ------------------------------------------------------------------------------------------------ surfaces
/** what a look set in the editor makes of a surface at a point: its layer, its paving's design (none: the city's) */
interface LookAsk { mode: number; of: (look: LiveLook, side: SideLook | null) => { layer?: number | null; pave?: PaveLook } | null }
const ON_ROAD: LookAsk = { mode: ASK.on, of: (o) => (o.pavers ? { pave: paveOf(o.pavers) } : null) };
const ON_WALK: LookAsk = { mode: ASK.walk, of: (_, o) => o && { layer: o.pave && MATERIAL_LAYER[o.pave], pave: o.pavers && paveOf(o.pavers) } };
const ON_SHOULDER = (road: number): LookAsk => ({ mode: ASK.walk,
  of: (o) => (o.shoulder ? { layer: o.shoulder === 'same' ? road : MATERIAL_LAYER[o.shoulder], pave: o.pavers && paveOf(o.pavers) } : null) });
const ON_SHOULDER_WORN = ON_SHOULDER(L.asphaltWorn);
const ON_MEDIAN: LookAsk = { mode: ASK.median, of: (o) => (o.median ? { layer: medianLayer(o.median), pave: o.pavers && paveOf(o.pavers) } : null) };

/**
 * The staged rings as a surface laid `lift` metres over the ground (wasm/accra-gen/src/roads/surf.rs): triangulated, merged
 * into convex pieces, cut where the editor drew over it (`c.useCut`), split until each piece lies on the ground as drawn,
 * broken at dropped kerbs (`c.useDrop`). Block paving with its design (`look`: the one the editor gave it; none: the one
 * its place has), laid along the edges or along its main axis; in the looks of the roads it lies along, piece by piece,
 * where any is set near (`ask`); anything else plain, and a `worn` carriageway with the road coordinates of the centre line
 * each piece belongs to.
 */
function drapeSurface(c: Ctx, s: Solid, layer: number, lift: number, alongEdges: boolean, look?: PaveLook, ask?: LookAsk, worn = false): void {
  const K = roadKernel(), g = c.m.k as GroundMesh, f = layFlags(c);
  if (!look && ask && c.looks) s.append(K.lay_looks(g, c.looks.kernel, ask.mode, c.looks.rows(ask.of), layer, lift, !alongEdges, f, s.nv));
  else if (layer === L.pavers) {
    s.append(K.lay_paved(g, lift, look?.pattern ?? NaN, look?.scheme ?? NaN, look?.tone ?? NaN,
      look?.angle !== undefined ? (look.angle * Math.PI) / 180 : alongEdges ? NaN : Infinity, f, s.nv));
  } else s.append(K.lay(g, layer, lift, 255, 255, 255, f | (worn ? LAY.axes : 0), s.nv));
}
/** rings as an edit keeps them, staged cut to the chunk; whether any of them is in it */
const stageClipped = (rings: [number, number][][]): boolean => { stageRings(rings.map((r) => r.flat())); return roadKernel().clip(); };

// ------------------------------------------------------------------------------------------------ structure zones
/** Placed structures (src/roads/structures.ts) replace the pipeline's bridge decks under them: a deck no wider than
 *  the zone's maxWidth whose middle lies inside the zone is left out. Set by the page (gen.worker.ts 'zones'). */
export function setRoadZones(zones: RoadZone[]): void {
  roadKernel().zones(Float64Array.from(zones.flatMap((z) => [z.maxWidth, z.touch ? 1 : 0, z.ring.length, ...z.ring.flat()])));
}

/** `f` run with no zones: the game's collision keeps the pipeline's decks under a placed structure (its own meshes are
 *  made in the structures worker, which the collision never sees; laid in place, a kit's decks are built from the same
 *  heights: src/roads/interchange.ts). Kobina, 8 Nov 2026, at the Kwame Nkrumah Interchange: "you fall through while
 *  driving". */
export function withoutZones<T>(f: () => T): T {
  const was = COLLIDE;
  COLLIDE = true;
  try { return f(); } finally { COLLIDE = was; }
}
/** inside withoutZones: the collision's chunk (the zones kept; every bridge, the ones the editor is changing too) */
let COLLIDE = false;

// ------------------------------------------------------------------------------------------------ bridges
/** the chunk's carriageway polygons (kinds 0 and 3, as the editor left them; or those of other `kinds`: 1 sidewalks,
 *  2 shoulders, 4 medians): whether a point is on one, other than polygon `self` (-1: any) */
function carriagewaysOf(c: Ctx, s: ChunkSlice, sEd?: Record<string, SurfEdit>, kinds: readonly number[] = [0, 3], slot = 0): (x: number, y: number, self: number) => boolean {
  const rd = c.rd, ids: number[] = [], list: Float64Array[][] = [];
  for (let k = s.surf.first; k < s.surf.first + s.surf.count; k++) {
    if (!kinds.includes(rd.rsKind[k])) continue;
    const sf = surfOf(c, k, sEd?.[k - s.surf.first]);
    if (sf) { ids.push(k); list.push(sf.rings); }
  }
  const K = roadKernel();
  stageAreas(list, ids);
  K.areas(slot, list.length);
  return (x, y, self) => K.on_area(slot, x, y, self);
}

/** where a bridge stands in a chunk: the ground as drawn, the ground to decide by, the roads under it, the open drains,
 *  and whether road wear is on (the kerbstones and the asphalt's wear in road coordinates) */
function bridgeEnv(c: Ctx, t: TerrainSampler, inRoad: (x: number, y: number) => boolean): BridgeEnv {
  const ground = (x: number, y: number) => H(c, x, y);
  return { ground, decide: (x, y) => t.bareAt(x, y), inRoad, overDrain, floor: (x, y) => drainFloor(c.m.k, x, y, c.fine, c.high), wear: WEAR, weathered: WEATHERED && !CONCRETE };
}

/** the bridges the editor is changing (src/bridges: built apart from the road chunks, so an edit rebuilds them alone, a
 *  few milliseconds, and not the chunk's roads): their parts in this chunk, as a chunk's roads would hold them */
export function buildBridgeChunk(p: DecodedPack | null, s: ChunkSlice | null, centre: [number, number], chunk: number, t: TerrainSampler,
  edits?: BlockEdits, round?: readonly (BlockEdits | undefined)[]): RoadBase | null {
  const t0 = performance.now();
  const box: [number, number, number, number] = [centre[0] - chunk / 2, centre[1] - chunk / 2, centre[0] + chunk / 2, centre[1] + chunk / 2];
  if (!bridgesNear(box, 'apart')) return null;
  // (the ground as the chunk's roads lay it: the same bed under the bridge's piers and walls)
  const c = p && s && p.roads ? makeCtx(p, s, centre, chunk, t, 0, edits, round) : null;
  const solid = new Solid(), dec = new Decals();
  let up: Solid | null = null;
  const H0 = (x: number, y: number) => t.heightAt(x, y);
  const roadAt = c && s ? carriagewaysOf(c, s, edits?.surfaces?.edits) : null;
  const env: BridgeEnv = c ? bridgeEnv(c, t, (x, y) => roadAt!(x, y, -1))
    : { ground: H0, decide: (x, y) => t.bareAt(x, y), overDrain, floor: (x, y) => drainFloorBare(t.k, x, y), wear: WEAR, weathered: WEATHERED && !CONCRETE };
  const conc = CONCRETE ? new ConcSolid(env.ground) : null;
  buildBridges(box, env, solid, () => (up ??= new Solid()), dec, 'apart', conc);
  const surface = solid.out(), decals = dec.out(), cm = conc?.out() ?? null;
  if (!surface && !decals && !cm) return null;
  return { surface, up: (up as Solid | null)?.out() ?? null, decals, bed: null, genMs: performance.now() - t0, conc: cm };
}

// ------------------------------------------------------------------------------------------------ base
/** `kerbs`: the block's kerbs as the editor changed them (their gully grates go with them) */
export function buildRoadBase(p: DecodedPack, s: ChunkSlice, centre: [number, number], chunk: number, t: TerrainSampler,
  edits?: BlockEdits, round?: readonly (BlockEdits | undefined)[]): RoadBase | null {
  const t0 = performance.now();
  const rd = p.roads;
  // (the flat surfaces drawn or merged in the editor that cross this chunk, wherever they are kept: their part here)
  const added = edits?.surfaces?.added?.filter((a) => !a.hidden && !a.raised && a.rings[0]?.length >= 3) ?? [];
  // (a bridge drawn in the editor may cross a chunk the pipeline left empty of roads)
  const box: [number, number, number, number] = [centre[0] - chunk / 2, centre[1] - chunk / 2, centre[0] + chunk / 2, centre[1] + chunk / 2];
  const which = COLLIDE ? 'all' : 'roads';
  // (the markings drawn in the editor that cross this chunk, wherever they are kept: their part here, laid with the
  // city's below; one may cross a chunk with no roads)
  const marks = edits?.markings?.added?.filter((a) => !a.hidden && a.pts.length >= 2) ?? [];
  if (!rd || (!s.surf.count && !s.line.count && !s.bridge.count && !added.length && !marks.length && !bridgesNear(box, which))) return null;
  const c = makeCtx(p, s, centre, chunk, t, 0, edits, round);
  // (the ground beside the kerbs the editor reshaped: road out to a kerb moved back, cut where one was moved forward)
  const fills = c.fills;
  editsNear(c, round, 1);
  const solid = new Solid();
  const dec = new Decals();
  dec.lift = onTables(c);
  const kerbs = edits?.kerbs, sEd = edits?.surfaces?.edits;

  // carriageway polygons of this chunk, for "is the other side of this edge more road?"
  const otherRoadAt = carriagewaysOf(c, s, sEd);
  // (an earth road's spill lies out over open ground only: not over a sidewalk, a shoulder or a median beside the road)
  // (the kernel's list 1, which edgeDust's spill asks)
  carriagewaysOf(c, s, sEd, [1, 2, 4], 1);

  // ---- surfaces (carriageways, aprons, squares) and laterite shoulders
  const wear = WEAR && axesSet(c, s);
  // the real edges of the chunk's carriageways, for the dust that gathers against them (and the reshaped kerbs' new
  // lines, which are the road's edge): the kernel's `edges`
  if (wear) {
    const more: number[] = [];
    if (fills.length) for (const key in kerbs?.edits ?? {}) {
      const q = kerbs!.edits![key]?.pts;
      if (!q || kerbs!.edits![key].hidden) continue;
      for (let i = 1; i < q.length; i++) more.push(q[i - 1][0], q[i - 1][1], q[i][0], q[i][1]);
    }
    stageAreas(fills.map((f) => f.rings));
    roadKernel().edges(fills.length, Float64Array.from(more));
  }
  // (the city's surfaces give way to the surfaces drawn over them in the editor, and take the editor's changes)
  c.useCut = true;
  for (let k = s.surf.first; k < s.surf.first + s.surf.count; k++) {
    const kind = rd.rsKind[k];
    if (kind === 1) continue;                       // raised sidewalks are LOD0 detail
    if (kind === 4 && !MEDIANS) continue;
    const ed = sEd?.[k - s.surf.first], sf = surfOf(c, k, ed);
    if (!sf) continue;
    const { rings, layer } = sf;
    stageRings(rings);
    if (kind === 4) {
      // a median island between two carriageways: paved where it is narrow, planted where it is wide. Flat, in this
      // layer, so it is there from the air as well; the kerbs either side stand a little over it (and come down with
      // them at a dropped kerb)
      c.useDrop = true;
      drapeSurface(c, solid, layer === L.pavers || ed?.mat !== undefined ? layer : L.turf, MEDIAN_Y, true, ed?.pave, ed?.mat === undefined ? ON_MEDIAN : undefined);
      c.useDrop = false;
      continue;
    }
    const worn = WEAR && (kind === 0 || kind === 3) && layer <= L.asphaltLight;        // asphalt: the shader draws its wear
    c.high = kind === 3;                            // a ring's surface over the cutting it bridges: level with the ring
    if (kind === 2 && c.looks && ed?.mat === undefined) drapeSurface(c, solid, layer, SHOULDER_Y, false, ed?.pave, ON_SHOULDER_WORN);
    else drapeSurface(c, solid, layer, kind === 2 ? SHOULDER_Y : ROAD_Y, false, ed?.pave, layer === L.pavers ? ON_ROAD : undefined, worn && wear);
    c.high = false;
    if (kind !== 0 || layer === L.concreteClean) continue;
    const loose = layer === L.laterite || layer === L.gravel || layer === L.lateriteRough;
    // (the wear shader lays its own dust along a worn road's edges. The size byte: the road's own earth, 1 laterite,
    // 2 gravel, 3 rough laterite; 0 a paved road's sand)
    if (!worn) edgeDust(c, dec, k, !loose ? 0 : layer === L.laterite ? 1 : layer === L.gravel ? 2 : 3, loose);
    if (layer === L.laterite) scatterBlobs(c, dec, 1 / 420, k, false, true);
    if (loose || worn) continue;
    // patches, potholes and oil stains, scattered by area: worn and dusty asphalt mostly
    if (layer === L.asphaltWorn || layer === L.asphaltLight || layer === L.asphalt) {
      const density = layer === L.asphaltWorn ? 1 / 240 : layer === L.asphaltLight ? 1 / 380 : 1 / 2000;
      scatterBlobs(c, dec, density, k, layer === L.asphalt);
    }
  }
  c.useCut = false;
  // ---- the road laid out to the kerbs moved back from it, in the carriageway's own layer and wear
  for (const f of fills) {
    if (!f.out) continue;
    stageRings(f.rings);
    drapeSurface(c, solid, f.layer, ROAD_Y, false, undefined, undefined, wear && f.layer <= L.asphaltLight);
  }
  // ---- the flat surfaces drawn in the editor (kept in this block): at the roads' level where they cut the city's
  // away, a little over it where they are kept over it
  for (const a of added) {
    if (!stageClipped(a.rings)) continue;
    // (one merged from the city's medians or shoulders lies at their height, a median of turf unless made otherwise)
    if (a.sk === 4) { c.useDrop = true; drapeSurface(c, solid, a.mat, MEDIAN_Y, true, a.pave); c.useDrop = false; }
    else drapeSurface(c, solid, a.mat, a.sk === 2 ? SHOULDER_Y : a.keep ? ROAD_Y + 0.008 : ROAD_Y, false, a.pave);
  }

  // (and on the fuel stations' forecourts the oil of the cars at their pumps: wasm/accra-gen/src/roads/deco.rs stains)
  if (!COLLIDE && added.some((a) => a.id.startsWith(GROUND))) {
    const at = stationsIn(box[0] - 60, box[1] - 60, box[2] + 60, box[3] + 60, true).filter((q) => q.g);
    if (at.length) dec.append(roadKernel().stains(c.m.k, stationRows(at), dec.nv, !!dec.lift));
  }

  // ---- markings and ruts (a marking as the editor left it: taken out, moved, reshaped or repainted: cityMarking)
  const mEd = edits?.markings?.edits;
  // (the lines along the road stop at a speed ramp: laid at the road's level, they showed through the table; a stop
  // line or a zebra on one is painted on it, as it is kept)
  if (s.line.count) rampsNear(c, p, s, centre, chunk, edits?.furniture);
  for (let k = s.line.first; k < s.line.first + s.line.count; k++) {
    const kind = rd.lnKind[k];
    const ed = mEd?.[k - s.line.first];
    if (ed && kind !== LK.rut && (kind === LK.arrow || (kind >= LK.centreDash && kind <= LK.zebra))) { cityMarking(c, dec, s, k, ed); continue; }
    if (kind === LK.arrow) {
      const q = lineOf(c, k), n = q.length - 2, o = c.looks?.at((q[0] + q[n]) / 2, (q[1] + q[n + 1]) / 2, ASK.on);
      arrowDecal(c, dec, q, rd.lnW[k] / 10, k, o?.paint === undefined ? undefined : paintFade(o.paint));
      continue;
    }
    if (kind < LK.centreDash || kind > LK.rut) continue;
    const pts = lineOf(c, k);
    const w = rd.lnW[k] / 10;
    const dk = kind === LK.centreDash ? DK.dash : kind === LK.centreSolid ? DK.solid : kind === LK.laneDash ? DK.laneDash
      : kind === LK.edge ? DK.edge : kind === LK.stop ? DK.stop : kind === LK.zebra ? DK.zebra : DK.rut;
    // (how worn it is varies per line; its parts off the speed ramps, in the look set on its road: street.rs `paint`)
    stage(pts);
    dec.append(roadKernel().paint(c.m.k as GroundMesh, pts.length / 2, w / 2, dk, (k + c.seed) >>> 0, dk === DK.stop || dk === DK.zebra, dk === DK.dash || dk === DK.solid,
      looksIn(c), c.looks?.table(PAINTED) ?? NONE, dec.nv, !!dec.lift));
  }
  for (const a of marks) drawnMarking(c, dec, a);

  // ---- gully grates along kerbs (as the editor left them, and along the kerbs drawn there), manhole covers on centre lines
  // (which places take one: wasm/accra-gen/src/roads/deco.rs grates; the medians are the kernel's list 2)
  carriagewaysOf(c, s, sEd, [4], 2);
  const kerbCount = s.line.count + (kerbs?.added?.length ?? 0);
  for (let j = 0; j < kerbCount; j++) {
    const k = s.line.first + j, add = j >= s.line.count ? kerbs!.added![j - s.line.count] : null;
    if (add?.hidden || (add && add.pts.length < 2)) continue;
    const kind = add ? LK.kerb : rd.lnKind[k];
    if (kind !== LK.kerb && kind !== LK.kerbPainted && kind !== LK.centreDash && kind !== LK.centreSolid) continue;
    const kerb = kind === LK.kerb || kind === LK.kerbPainted;
    const pts = add ? add.pts.flat() : kerb ? kerbLineOf(c, k, kerbs?.edits?.[j]) : lineOf(c, k);
    if (!pts) continue;
    // (a drawn kerb in parts: the grates along each part, none over its gaps)
    stage(pts);
    dec.append(roadKernel().grates(c.m.k as GroundMesh, pts.length / 2, gapsOf(add), kerb, !!add, kerb ? GRATE_L / 2 : 0.36, kerb ? GRATE_W / 2 : 0.36,
      looksIn(c), c.looks?.row(kerb ? GRATED : COVERED) ?? NONE, dec.nv, !!dec.lift));
  }

  // ---- bridge decks: resolved against each other, then built
  // (where the raised parts start in the surface's triangles: the near plane's tops read them alone, src/gen/tops.ts)
  const raisedFrom = solid.i.n;
  // (a deck is left out where it lies under a placed structure, not for the collision; or is one of the old decks the
  // bridges (src/bridges) replace wherever they are on: every deck on piers or on fill that no structure stands on. A
  // bridge deleted in the editor is gone, none of the old decks coming back in its place: Kobina, 12 Nov 2026, "deleting a
  // path doesn't delete the bridge": wasm/accra-gen/src/roads/decks.rs)
  let up: Solid | null = null;
  const nDecks = stageDecks(c, s);
  if (nDecks) {
    const at = withDrains().decks(c.m.k, nDecks, c.ox, c.oy, c.q, bridgesOn(), COLLIDE, solid.nv, 0, dec.nv, !!dec.lift);
    solid.append(at);
    if (new Uint32Array(kernelMemory(), at + 56, 14)[11]) (up = new Solid()).append(at + 56);
    dec.append(at + 112);
  }
  // ---- the bridges (src/bridges): this chunk's part of each, in place of the decks they replace
  const benv = bridgeEnv(c, t, (x, y) => otherRoadAt(x, y, -1));
  const conc = CONCRETE ? new ConcSolid(benv.ground) : null;
  buildBridges(box, benv, solid, () => (up ??= new Solid()), dec, which, conc);
  // ---- a railway up on its bridge and banks (pipeline railbridges.py): the structure and its ballast
  const beds = (n: number) => { if (n) solid.append(roadKernel().beds(c.m.k, n, solid.nv)); };
  beds(stageRails(c, s, true));
  const raisedTo = solid.i.n;

  // ---- rail ballast: a trapezoid bank of crushed stone (carried on to the crossings' tables it stops short of)
  beds(stageRails(c, s, false));

  return { surface: solid.out(), up: (up as Solid | null)?.out() ?? null, decals: dec.out(), bed: c.bed, genMs: performance.now() - t0, conc: conc?.out() ?? null,
    raised: [raisedFrom, raisedTo] };
}

/** laterite dust blown onto the edges of paved roads (dusty edges everywhere in the reference pass), and an earth
 *  road's loose earth spilt out over the ground beside it, starting inside the road.
 *  (3 to 5 Dec 2026, with Quality.groundDetail, a paved road's free edges also carried a verge of the ground's earth over
 *  them, both ways. Kobina, 5 Dec: "the new dirt in road corners is crap. pls take me back to what was there before
 *  because it no longer looks like sand and the dirt there can't be customised by hand": taken out, the paved roads'
 *  sand as it was) */
function edgeDust(c: Ctx, dec: Decals, k: number, earth: number, spill: boolean): void {
  dec.append(roadKernel().dust(c.m.k, k, earth, spill, looksIn(c), c.looks?.row(DUSTY) ?? NONE, dec.nv, !!dec.lift));
}
/** the looks near the chunk as the kernel asks them (none near: none), and what each says of one thing */
const NONE = new Float64Array(0);
let noLooks: RoadLooks | null = null;
const looksIn = (c: Ctx): RoadLooks => c.looks?.kernel ?? (noLooks ??= new RoadLooks(NONE, new Uint32Array(1), NONE));
const DUSTY = (k: LiveLook): number => (k.dust === false ? 0 : k.dustAmount ?? 1);
const WEAROF = (k: LiveLook): number => k.wear ?? NaN;
const GRATED = (k: LiveLook): number => (k.grates === false ? 0 : 1);
const COVERED = (k: LiveLook): number => (k.manholes === false ? 0 : 1);
/** a carriageway's traffic level, wear and seed (NaN: the road's own) and its dust as the fourth road coordinate carries it */
const AXIS = (o: LiveLook): number[] => [o.traffic === undefined ? NaN : Math.round(o.traffic * 7), o.wear === undefined ? NaN : Math.round(o.wear * 255), o.seed ?? NaN,
  o.dust !== undefined || o.dustAmount !== undefined ? dustEighths(o.dustAmount ?? 1, o.dust !== false) : 0];
/** its paint's fade (NaN: the line's own), whether it has ruts, whether its centre lines are its class's (yellow) */
const PAINTED = (o: LiveLook): number[] => [o.paint === undefined ? NaN : paintFade(o.paint), o.ruts === false ? 0 : 1, o.lines === 'class' ? 1 : 0];
/** a side's kerb: its section and its paint (NaN: the kerb's own) */
const KERBED = (o: SideLook | null): number[] => [KERB_STYLE[o?.style ?? 'battered'], o?.paint ? KERB_PAINT[o.paint] : NaN];
const KERB_PAINT: Record<CurbPaint, number> = { none: 0, yellow: 1, white: 2 };
/** where a line drawn in the editor is broken (src/gen/clip.ts Gaps), and a line's nodes, as the kernel takes them */
const NONE32 = new Uint32Array(0);
const gapsOf = (a: { gaps?: readonly number[] | null } | null): Uint32Array => (a?.gaps?.length ? Uint32Array.from(a.gaps) : NONE32);
const nodesOf = (n: readonly number[] | undefined): Uint32Array => (n?.length ? Uint32Array.from(n) : NONE32);

/** lane arrow, tail to tip along the line: type 1 straight, 2 left, 3 right, 4 straight and left, 5 straight and right,
 *  6 left and right (drawn by the decal shader, src/render/roadMaterial.ts); v = +1 is the left of travel */
function arrowDecal(c: Ctx, dec: Decals, pts: Float64Array, type: number, k: number, fade?: number): void {
  // (the shader draws in metres on this quad: roadMaterial.ts)
  arrowQuad(c, dec, pts, type, type === 1 ? 0.45 : 1.1, fade ?? cityArrowFade(k, c.seed));
}
/** an arrow's quad from the line's first point to its last, `hw` m either side */
function arrowQuad(c: Ctx, dec: Decals, pts: Float64Array, type: number, hw: number, fade: number): void {
  stage(pts);
  dec.append(roadKernel().arrow(c.m.k, pts.length / 2, hw, DK.arrow, fade, Math.round(type), dec.nv, !!dec.lift));
}

/** a road's paint condition (RoadLook.paint: 0 nearly gone .. 1 fresh) as the paint's fade byte, as a bridge's deck has it
 *  (src/bridges/build.ts deckMarks) */
const paintFade = (paint: number): number => Math.round(60 + 195 * paint);

/** the paint's seed byte at a line's first point (the shader's dash phase and wear pattern) */
const paintSeed = (x: number, y: number): number => hash32((Math.imul(Math.round(x * 7), 73856093) ^ Math.imul(Math.round(y * 7), 19349663)) >>> 0) & 255;

// ---- road markings as the editor left them (src/gen/markings.ts; Kobina, 3 Dec 2026: "I also can't quite edit road
// markings"): a city line taken out, moved, reshaped or repainted (world.json blocks[k].markings.edits, by its index
// among the block's road lines), and the markings drawn in the editor (`added`), each chunk laying its part of them
/** a marking's paint: its style, colour, width (m), fade byte, custom dashes' lengths, an arrow's type, its seed byte */
interface MarkLook { style: MarkStyle; colour: number; width: number; fade: number; dash?: number; gap?: number; arrow: number; seed: number }
const lookOf = (style: MarkStyle, m: { colour?: number; width?: number; dash?: number; gap?: number }, own: MarkStyle | null, cityW: number, arrow: number,
  fade: number, seed: number): MarkLook => ({ style, colour: m.colour ?? 0, width: markWidth(style, m.width, own, cityW, arrow), fade, dash: m.dash, gap: m.gap, arrow, seed });

/** its decal's bytes: kind, fade, size, seed (custom dashes: the gap in the seed byte, the shader then takes the paint's wear
 *  pattern from where it is) */
const paintBytes = (m: MarkLook): [number, number, number, number] => [decalOf(m.style), m.fade, sizeByte(m.style, m.colour, m.width, m.dash, m.arrow),
  m.style === 'customDash' ? gapUnits(m.gap) : m.seed];
/** a line of paint along `pts` in its look (an arrow from its first point to its last) */
function markingDecal(c: Ctx, dec: Decals, pts: Float64Array, m: MarkLook): void {
  if (m.style === 'arrow') { arrowQuad(c, dec, pts, sizeByte('arrow', 0, 0, undefined, m.arrow), m.width / 2, m.fade); return; }
  const [kind, fade, size, seed] = paintBytes(m);
  stage(pts);
  dec.append(roadKernel().ribbon(c.m.k as GroundMesh, pts.length / 2, m.width / 2, kind, fade, size, seed >= 0 ? seed : paintSeed(pts[0], pts[1]), 0, dec.nv, !!dec.lift));
}

/** a city marking line `k` as the editor left it */
function cityMarking(c: Ctx, dec: Decals, s: ChunkSlice, k: number, ed: MarkingEdit): void {
  if (ed.hidden) return;
  const kind = c.rd.lnKind[k], isArrow = kind === LK.arrow, own = styleOfLine(kind);
  const pts = ed.pts && ed.pts.length >= 2 ? Float64Array.from(ed.pts.flat()) : lineOf(c, k);
  const style = ed.style ?? own ?? 'solid';
  const fade = ed.wear !== undefined ? fadeOfWear(ed.wear) : cityFade(k, s.ci, s.cj, isArrow);
  const look = lookOf(style, ed, own, isArrow ? 0 : c.rd.lnW[k] / 10, ed.arrow ?? (isArrow ? c.rd.lnW[k] / 10 : 1), fade, -1);
  if (style === 'hatch') {
    if (pts.length >= 6) hatchArea(c, dec, pts, look);
    return;
  }
  markingDecal(c, dec, pts, look);
}

/** a marking drawn in the editor: its part in this chunk (an arrow whole, in the chunk of its middle) */
function drawnMarking(c: Ctx, dec: Decals, a: MarkingLine): void {
  const look = lookOf(a.style, a, null, 0, a.arrow ?? 1, fadeOfWear(a.wear ?? 0), paintSeed(a.pts[0][0], a.pts[0][1]));
  if (a.style === 'hatch') { if (a.pts.length >= 3) hatchArea(c, dec, a.pts.flat(), look); return; }
  if (a.style === 'arrow') {
    const p0 = a.pts[0], p1 = a.pts[a.pts.length - 1], mx = (p0[0] + p1[0]) / 2, my = (p0[1] + p1[1]) / 2, [x0, y0, x1, y1] = c.bounds;
    if (mx >= x0 && mx < x1 && my >= y0 && my < y1) markingDecal(c, dec, Float64Array.of(p0[0], p0[1], p1[0], p1[1]), look);
    return;
  }
  const closed = a.closed === true && a.pts.length >= 3;
  stage((closed ? [...a.pts, a.pts[0]] : a.pts).flat());
  dec.append(roadKernel().drawn_paint(c.m.k as GroundMesh, a.pts.length + (closed ? 1 : 0), closed ? NONE32 : gapsOf(a), look.width / 2, ...paintBytes(look), dec.nv, !!dec.lift));
}

/** a hatched area (decal kind 20) and the edge line round it: street.rs `hatch` */
function hatchArea(c: Ctx, dec: Decals, ring: ArrayLike<number>, m: MarkLook): void {
  stage(ring);
  dec.append(roadKernel().hatch(c.m.k as GroundMesh, ring.length / 2, m.fade, m.seed, sizeByte('hatch', m.colour, m.width, undefined, 1), m.colour & 3, dec.nv, !!dec.lift));
}

/** patches, potholes, oil stains or puddles scattered over a surface by area (wasm/accra-gen/src/roads/deco.rs scatter) */
function scatterBlobs(c: Ctx, dec: Decals, density: number, polyIndex: number, fresh: boolean, puddles = false): void {
  dec.append(roadKernel().scatter(c.m.k, density, (c.seed ^ Math.imul(polyIndex, 0x9e3779b1)) >>> 0, fresh, puddles, looksIn(c), c.looks?.row(WEAROF) ?? NONE, dec.nv, !!dec.lift));
}

// ------------------------------------------------------------------------------------------------ decks
/** the chunk's elevated roads staged as the pack has them (decks.rs `decks`); how many */
function stageDecks(c: Ctx, s: ChunkSlice): number {
  const rd = c.rd, out: number[] = [];
  let n = 0;
  for (let k = s.bridge.first; k < s.bridge.first + s.bridge.count; k++) {
    if (rd.brKind[k] >= 3) continue;
    const m = rd.brLen[k], v0 = rd.brVert[k];
    out.push(k, rd.brW[k], rd.brKind[k], rd.brMat[k], rd.brLanes[k], m);
    for (let i = v0; i < v0 + m; i++) out.push(rd.brVerts[2 * i], rd.brVerts[2 * i + 1], rd.brZ[i], rd.brF[i]);
    n++;
  }
  if (n) stage(out);
  return n;
}
/** the chunk's railways staged (rail.rs): those up on a bridge or a bank, or the lines on the ground; how many */
function stageRails(c: Ctx, s: ChunkSlice, raised: boolean): number {
  const rd = c.rd, out: number[] = [], part = raised ? s.bridge : s.line;
  let n = 0;
  for (let k = part.first; k < part.first + part.count; k++) {
    const kind = raised ? rd.brKind[k] : rd.lnKind[k];
    if (raised ? kind < 3 : kind !== LK.rail) continue;
    const m = raised ? rd.brLen[k] : rd.lnLen[k], v0 = raised ? rd.brVert[k] : rd.lnVert[k], V = raised ? rd.brVerts : rd.lnVerts;
    out.push(kind, raised ? rd.brW[k] / 10 : 0, (raised ? rd.brLanes[k] : rd.lnW[k]) / 100 || 1.067, m);
    for (let i = v0; i < v0 + m; i++) out.push(c.ox + V[2 * i] * c.q, c.oy + V[2 * i + 1] * c.q, raised ? rd.brZ[i] : 0, raised ? rd.brF[i] : 0);
    n++;
  }
  const own = raised ? null : RAIL_RUNS.get(`${s.ci}_${s.cj}`);
  // (the lines the editor drew: src/rail/laid.ts runs, points from the chunk's middle in the pack's quantum)
  if (!own) { if (n) stage(out); return n && !raised && RAIL_CUTS ? roadKernel().open_rails(n) : n; }
  const m = n;
  for (const [g, v] of own) { out.push(LK.rail, 0, g / 100, v.length / 2); for (let i = 0; i < v.length; i += 2) out.push(c.ox + v[i] * RAIL_Q, c.oy + v[i + 1] * RAIL_Q, 0, 0); n++; }
  stage(out);
  return RAIL_CUTS && m ? roadKernel().open_rails(n) : n;
}

// ------------------------------------------------------------------------------------------------ detail (LOD0)
/** `edits`: the block's edits (src/data/worldEdits.ts): its kerbs changed, taken out or drawn, its furniture moved,
 *  turned, changed or taken out */
export function buildRoadDetail(p: DecodedPack, s: ChunkSlice, centre: [number, number], chunk: number, t: TerrainSampler,
  stations?: Float64Array | null, edits?: BlockEdits, round?: readonly (BlockEdits | undefined)[], pits?: Pits): RoadDetail | null {
  const t0 = performance.now();
  const rd = p.roads;
  if (!rd) return null;
  const c = makeCtx(p, s, centre, chunk, t, 0x5bd1, edits, round);
  c.pits = pits ?? null;
  c.dconc = CONCRETE ? new ConcSolid(() => 0) : null;
  c.cover = CONCRETE && COVER_TRACED ? new CoverSolid() : null;
  const fills = c.fills;
  // (and the railway crossings' strips of track, which the sidewalks stop at)
  editsNear(c, round, 2);
  const solid = new Solid();
  const mask = new Solid();
  const humps = new Decals();
  humps.lift = onTables(c);
  const sEd = edits?.surfaces?.edits;

  // ---- raised sidewalks: top surface + side faces on real edges
  // (the drains' own concrete, in the concrete library's mesh where it is on: the road shader's old concrete under the
  // weather's grime went black in the shade, seen wherever a footway ends in the open, 18 Dec 2026)
  // ---- the kernel's meshes of what stands along the streets (wasm/accra-gen/src/roads/detail.rs), taken in order
  const begin = () => roadKernel().detail((c.dconc ? 1 : 0) | (c.cover ? 2 : 0) | (WEAR ? 4 : 0) | (c.pits ? 8 : 0), solid.nv, mask.nv, c.dconc?.nv ?? 0, c.cover?.nv ?? 0);
  const take = () => {
    const at = roadKernel().made(), M = kernelMemory(), a = new Uint32Array(M, at, 45);
    solid.append(at); mask.append(at + 48);
    c.dconc?.append(M, a.subarray(24, 34)); c.cover?.append(M, a.subarray(34, 41));
    if (c.pits && a[42]) c.pits.open.push(new Float64Array(M, a[41], a[42]).slice());
    if (c.pits && a[44]) c.pits.tris.push(new Float64Array(M, a[43], a[44]).slice());
  };
  drainLookOn(c, 0);      // (one look for all of them: a footway runs on over the blocks' borders)
  /** the side faces of the raised surface just laid, its rings still staged (the kernel's `faces`) */
  const faces = (lift: number, cut: boolean) => {
    begin();
    roadKernel().faces(c.m.k, lift, cut);
    take();
  };
  for (let k = s.surf.first; k < s.surf.first + s.surf.count; k++) {
    if (rd.rsKind[k] !== 1) continue;
    const ed = sEd?.[k - s.surf.first], sf = surfOf(c, k, ed);
    if (!sf) continue;
    // every raised sidewalk is block paving (the pipeline's concrete ones read as plain slabs; Kobina, 8 Oct), unless
    // the editor made it of something else
    stageRings(sf.rings);
    c.useCut = c.useDrop = true;
    drapeSurface(c, solid, ed?.mat ?? L.pavers, SIDEWALK_Y, true, ed?.pave, ed?.mat === undefined ? ON_WALK : undefined);
    c.useCut = c.useDrop = false;
    faces(SIDEWALK_Y, true);
  }
  // ---- a raised pavement carried forward to a kerb moved into the road (kerbFills)
  for (const f of fills) {
    if (f.out) continue;
    stageRings(f.rings);
    c.useDrop = true;
    drapeSurface(c, solid, f.layer, SIDEWALK_Y, true);
    c.useDrop = false;
    faces(SIDEWALK_Y, false);
  }
  // ---- the raised surfaces drawn in the editor (kept in this block): pavements a kerb's height up, faced all round
  for (const a of edits?.surfaces?.added ?? []) {
    if (a.hidden || !a.raised) continue;
    // (its part in this chunk: the edges cut at the chunk's own are left unfaced, as the city's are)
    if (!stageClipped(a.rings)) continue;
    c.useDrop = true;
    drapeSurface(c, solid, a.mat, SIDEWALK_Y, true, a.pave);
    c.useDrop = false;
    faces(SIDEWALK_Y, false);
  }

  // ---- kerbs (carriageway on the left of the line): road face, top, back. About one kerb line in five is painted in
  // 1 m blocks, black-and-yellow or black-and-white (roundabouts, medians and junctions in the reference pass).
  // With road wear: precast half-battered kerbstones; `inlets`, Kobina's drain holes in them (10 Dec 2026), metres along.
  // (broken at the railway crossings' tracks, in parts along a road whose look was set: street.rs `kerb`, `drawn_kerb`)
  begin();
  const K = roadKernel(), g = c.m.k as GroundMesh;
  for (let k = s.line.first; k < s.line.first + s.line.count; k++) {
    const kind = rd.lnKind[k];
    if (kind !== LK.kerb && kind !== LK.kerbPainted) continue;
    // (as the editor left it: taken out, moved, reshaped or painted: 0 bare, 1 black and yellow, 2 black and white)
    const ed = edits?.kerbs?.edits?.[k - s.line.first];
    const pts = kerbLineOf(c, k, ed);
    if (!pts) continue;
    const orig = ed?.pts ? lineOf(c, k) : pts;
    stage(orig);
    const paint = ed?.paint ?? K.kerb_paint(orig.length / 2, kind === LK.kerbPainted);
    if (orig !== pts) stage(pts);
    K.kerb(g, pts.length / 2, paint, ed?.paint !== undefined, nodesOf(ed?.inlets), looksIn(c), c.looks?.sides(KERBED) ?? NONE);
  }
  // (the kerbs drawn or made in the editor that cross this chunk, wherever they are kept: their part here)
  for (const a of edits?.kerbs?.added ?? []) {
    if (a.hidden || a.pts.length < 2) continue;
    stage(a.pts.flat());
    K.drawn_kerb(g, a.pts.length, gapsOf(a), a.paint ?? 0, nodesOf(a.inlets));
  }

  // ---- drains (stopped either side of a railway crossing: street.rs `drain`, `drawn_drain`)
  for (let k = s.line.first; k < s.line.first + s.line.count; k++) {
    const kind = rd.lnKind[k];
    if (kind !== LK.drainOpen && kind !== LK.drainSlab && kind !== LK.ditch) continue;
    // (as the editor left it: taken out, moved, reshaped, made another kind or width: CityDrainEdit)
    const ed = edits?.drains?.edits?.[k - s.line.first];
    if (ed?.hidden) continue;
    const pts = ed?.pts && ed.pts.length >= 2 ? ed.pts.flat() : lineOf(c, k);
    drainLookOn(c, k);
    stage(pts);
    K.drain(g, pts.length / 2, Math.max(0.4, ed?.w ?? rd.lnW[k] / 10) / 2, k, ed?.kind ?? (kind === LK.drainSlab ? 1 : kind === LK.ditch ? 2 : 0), coverOf(ed?.cover));
  }
  // (the road drains made in the editor of the city's, merged or broken apart, that cross this chunk)
  for (const a of edits?.drains?.added ?? []) drawnDrain(c, a);

  // ---- roadside guardrails (steel W-beam on posts) and median barriers (concrete, New Jersey profile)
  for (let k = s.line.first; k < s.line.first + s.line.count; k++) {
    const kind = rd.lnKind[k];
    if (kind !== LK.guardrail && kind !== LK.barrier) continue;
    const pts = lineOf(c, k);
    stage(pts);
    K.along(g, pts.length / 2, kind === LK.guardrail ? 0 : 1, 0);
  }

  // ---- slab crossings over open drains at compound gates
  for (let k = s.line.first; k < s.line.first + s.line.count; k++) {
    if (rd.lnKind[k] !== LK.drainCrossing) continue;
    const pts = lineOf(c, k);
    stage(pts);
    roadKernel().along(c.m.k, pts.length / 2, 2, Math.max(0.4, rd.lnW[k] / 10) / 2 + 0.22);
  }
  take();

  // ---- railway sleepers and rails (ballast is in the base mesh); up on a bridge or a bank, at its formation (none
  // where src/rail/track.ts models them: Quality.track)
  if (!TRACK_MODELLED) for (const raised of [false, true]) {
    const n = stageRails(c, s, raised);
    if (n) solid.append(roadKernel().sleepers(c.m.k, n, solid.nv));
  }

  // ---- the street furniture, its speed ramps and the overhead cables (furn.rs), and the level crossings (src/rail/
  // crossings.ts): the table across each road over a railway whose middle is in this chunk, laid whole here (it may reach
  // a few metres into the next: that one's ground first, which a cable's far pole stands on too)
  const reach = CROSSINGS ? K.crossings_here() : 0;
  if (reach) bedsAround(c, p, s, centre, chunk, t, reach);
  const { props, cables, cableCells } = furnished(c, p, s, centre, chunk, stations, edits, solid, humps);
  if (reach) solid.append(K.lay_crossings(g, solid.nv));

  const m = mask.out();
  return { solid: solid.out(), mask: m && { positions: m.positions, indices: m.indices, bounds: m.bounds }, props, cables, cableCells,
    decals: humps.out(), conc: c.dconc?.out() ?? null, cover: c.cover?.out() ?? null, genMs: performance.now() - t0 };
}

/** the street furniture as the editor left it and the cables, with the speed ramps in `solid` and their paint in `humps` */
function furnished(c: Ctx, p: DecodedPack, s: ChunkSlice, centre: [number, number], chunk: number, stations: Float64Array | null | undefined,
  edits: BlockEdits | undefined, solid: Solid, humps: Decals): Pick<RoadDetail, 'props' | 'cables' | 'cableCells'> {
  const rd = c.rd, fe = edits?.furniture, K = roadKernel(), first = s.furn.first, end = first + s.furn.count;
  if (!wired) {
    wired = true;
    K.wires(Float64Array.from([0, 1, 2].flatMap((i) => { const w = cityWiresOf(i as 0 | 1 | 2); return [w.length, ...w.flatMap((o) => [o.off, o.z, o.sag])]; })));
  }
  // (the rule-placed kinds on a fuel station's forecourt, when one is near: left out; src/fuel/index.ts fuelCutRows)
  const trade: number[] = [], tradeAt: number[] = [];
  if (stations) for (let k = first; k < end; k++) {
    if (isTrade(rd.fxType[k])) { trade.push(k); tradeAt.push(c.ox + rd.fxQ[2 * k] * c.q, c.oy + rd.fxQ[2 * k + 1] * c.q); }
  }
  const off = trade.length ? on_forecourt(stations!, Float64Array.from(tradeAt)) : null, cleared = new Set(trade.filter((_, i) => off![i]));
  const furn: number[] = [0], gone: number[] = [0];
  let turned = false, ramps = false, humped = false;
  for (let k = first; k < end; k++) {
    const type = rd.fxType[k], ed = fe?.[k - first];
    // (a run of the city's poles taken out or redrawn in the editor, src/editor/modules/powerLines.tsx, has its poles
    // hidden: the cables at them go with them)
    if (ed?.hidden && (type === PROP_UTILITY || type === PROP_UTILITY_LAMP)) { gone[0]++; gone.push(rd.fxQ[2 * k], rd.fxQ[2 * k + 1]); }
    // (the stalls the roads stage strewed along every street, kiosks 14 and 15 and umbrella stalls 16: the selling points
    // stand where they belong in their place, src/render/trade.ts; the places in the pack are kept, so no index moves)
    if ((type >= 14 && type <= 16) || ed?.hidden || cleared.has(k)) continue;
    turned ||= type <= FT.streetlightSolar || type === FT.busStopPole;
    ramps ||= isRamp(type);
    humped ||= type === FT.speedHump;
    furn[0]++;
    furn.push(k, type, rd.fxQ[2 * k], rd.fxQ[2 * k + 1], rd.fxHead[k], rd.fxVar[k], ed ? 1 : 0);
    if (!ed) continue;
    const moved = ed.x !== undefined && ed.y !== undefined, sg = ed.sign;
    furn.push(moved ? ed.x! : NaN, moved ? ed.y! : NaN, ed.hd === undefined ? NaN : (ed.hd * Math.PI) / 180,
      ed.style ? (ed.style === 'angled' ? 1 : 0) : NaN, ed.heads ?? NaN, ed.colour ? (ed.colour === 'white' ? 1 : 0) : NaN, ed.solar === undefined ? NaN : ed.solar ? 1 : 0,
      // (a street light's sign: picture | width dm << 8 | height dm << 16)
      sg ? Math.max(0, adLayer(sg.ad)) | (Math.round((sg.w ?? 0.75) * 10) & 255) << 8 | (Math.round((sg.h ?? 1.33) * 10) & 255) << 16 : NaN, ed.works === undefined ? NaN : ed.works ? 1 : 0);
  }
  if (!furn[0] && !s.cable.count) return { props: new Float32Array(0), cables: new Float32Array(0), cableCells: null };
  // (the carriageways by their layer: a speed hump is made of its road's stuff)
  if (humped) {
    const ids: number[] = [], list: Float64Array[][] = [];
    for (let k = s.surf.first; k < s.surf.first + s.surf.count; k++) {
      const sf = rd.rsKind[k] === 0 || rd.rsKind[k] === 3 ? surfOf(c, k, edits?.surfaces?.edits?.[k - s.surf.first]) : null;
      if (sf) { ids.push(sf.layer); list.push(sf.rings); }
    }
    stageAreas(list, ids);
    K.areas(3, list.length);
  }
  // the centre lines its street lights and bus stops are turned to
  const v: number[] = [0];
  if (turned) for (let k = s.line.first; k < s.line.first + s.line.count; k++) {
    const a = axisOf(c, k);
    if (a < 0) continue;
    const pts = lineOf(c, k);
    v[0]++;
    const h = (pts.length >> 2) << 1;
    // (the share of its street lights that work, as the road's look has it: src/roads/look.ts LAMPS_WORKING)
    v.push(pts.length, rd.axB[a], (rd.axA[a] >> 4) & 1, c.looks?.at(pts[h], pts[h + 1], ASK.on)?.lamps ?? LAMPS_WORKING);
    for (let i = 0; i < pts.length; i++) v.push(pts[i]);
  }
  for (const x of furn) v.push(x);
  // (where the ramps round this chunk's are, in its pack: the neighbouring chunks' too, so a row of them across a chunk's
  // edge is signed once)
  const at = v.push(0) - 1;
  if (ramps) eachRamp(p, s, centre, chunk, (_, x, y) => { v[at]++; v.push(x, y); });
  for (const x of gone) v.push(x);
  v.push(s.cable.count);
  for (let i = 4 * s.cable.first; i < 4 * (s.cable.first + s.cable.count); i++) v.push(rd.cbQ[i]);
  stage(v);
  const to = K.furnish(c.m.k as GroundMesh, c.ox, c.oy, c.q, c.seed, solid.nv, humps.nv, !!humps.lift);
  solid.append(to);
  humps.append(to + 56);
  const M = kernelMemory(), a = new Uint32Array(M, to + 112, 6), f32 = (i: number) => new Float32Array(M, a[i], a[i + 1]).slice();
  return { props: f32(0), cables: f32(2), cableCells: a[5] ? f32(4) : null };
}
/** whether the kernel has the city's poles' wires */
let wired = false;

/** the speed ramps of the chunk and its neighbours in the pack (each chunk's furniture kept about its own centre): each
 *  one's number in the pack, where it is, and in the chunk itself its number there (-1: a neighbour's) */
function eachRamp(p: DecodedPack, s: ChunkSlice, centre: [number, number], chunk: number, f: (k: number, x: number, y: number, own: number) => void): void {
  const rd = p.roads!, q = p.quant;
  for (const o of p.chunks) {
    if (Math.abs(o.ci - s.ci) > 1 || Math.abs(o.cj - s.cj) > 1) continue;
    const ox = centre[0] + (o.ci - s.ci) * chunk, oy = centre[1] + (o.cj - s.cj) * chunk, own = o.ci === s.ci && o.cj === s.cj;
    for (let k = o.furn.first; k < o.furn.first + o.furn.count; k++) if (isRamp(rd.fxType[k])) f(k, ox + rd.fxQ[2 * k] * q, oy + rd.fxQ[2 * k + 1] * q, own ? k - o.furn.first : -1);
  }
}
/** the speed ramps near the chunk given to the kernel, whose paint stops at them (street.rs `ramps_near`): the chunk's own as
 *  the editor left them (`fe`: hidden, moved, turned), its neighbours' as laid */
function rampsNear(c: Ctx, p: DecodedPack, s: ChunkSlice, centre: [number, number], chunk: number, fe: BlockEdits['furniture'] | undefined): void {
  const rd = c.rd, v: number[] = [];
  eachRamp(p, s, centre, chunk, (k, x, y, own) => {
    const ed = own < 0 ? undefined : fe?.[own];
    if (ed?.hidden) return;
    const moved = ed?.x !== undefined && ed?.y !== undefined;
    v.push(rd.fxType[k], moved ? ed!.x! : x, moved ? ed!.y! : y, ed?.hd !== undefined ? (ed.hd * Math.PI) / 180 : (rd.fxHead[k] / 256) * Math.PI * 2, Math.max(3, rd.fxVar[k] / 10));
  });
  stage(v);
  roadKernel().ramps_near(v.length / 5);
}

/** the ramps' looks set in the editor (src/workers/protocol.ts GenRamps: x, y, high, top, slope, across each), for the chunks
 *  made from now on (a ramp's chunk is made again when its look changes: src/main.ts) */
export function setRampLooks(f: Float32Array): void { roadKernel().ramp_looks(f); }

/** the ground laid flat under the neighbouring chunks' roads (and regraded at their crossings), where a crossing's
 *  table laid here (whole, in the chunk of its middle) reaches into them (`reach`: xing.rs, a bit each): without it the
 *  table's far part lay on the bare terrain there while the road and the track lay on that chunk's ground. Each tile made
 *  once a worker (bedOf keeps it); a neighbour outside the pack is left bare */
function bedsAround(c: Ctx, p: DecodedPack, s: ChunkSlice, centre: [number, number], chunk: number, t: TerrainSampler, reach: number): void {
  const bed = c.m.bed;
  if (!bed) return;
  for (let k = 0; k < 9; k++) {
    const di = Math.floor(k / 3) - 1, dj = (k % 3) - 1, ci = s.ci + di, cj = s.cj + dj;
    if (k === 4 || !(reach & (1 << k)) || bed.has(ci, cj)) continue;
    const sn = p.chunks.find((o) => o.ci === ci && o.cj === cj);
    if (!sn) continue;
    const cn = makeCtx(p, sn, [centre[0] + di * chunk, centre[1] + dj * chunk], chunk, t, 0, blockEditsOf(ci, cj), blocksAround(ci, cj));
    if (cn.bed) bed.set(ci, cj, cn.bed);
  }
}

/** a road drain made in the editor (CityDrainLine), its part in the chunk */
function drawnDrain(c: Ctx, a: CityDrainLine): void {
  if (a.hidden || a.pts.length < 2) return;
  let k = 0;
  for (let i = 0; i < a.id.length; i++) k = (Math.imul(k, 31) + a.id.charCodeAt(i)) >>> 0;
  drainLookOn(c, k);
  stage(a.pts.flat());
  roadKernel().drawn_drain(c.m.k as GroundMesh, a.pts.length, gapsOf(a), Math.max(0.4, a.w) / 2, k, a.kind, coverOf(a.cover));
}
const NO_COVER = new Uint8Array(0);
const coverOf = (v: readonly number[] | null | undefined): Uint8Array => (v ? Uint8Array.from(v) : NO_COVER);

/** the road's marks laid over a railway crossing's table (src/rail/crossings.ts liftAt): a point within 0.3 m of the
 *  ground there goes up by the table's height, so the marks follow its panel and ramps instead of showing through
 *  them (a patch of earth over the new line's table on Aflao Road, 10 Dec) or hiding under them; null with none */
function onTables(c: Ctx): ((x: number, y: number, h: number) => number) | null {
  const X = CROSSINGS;
  if (!X) return null;
  return (x, y, h) => {
    const l = X.liftAt(x, y);
    return l > 0 && h - H(c, x, y) < 0.3 ? h + l : h;
  };
}

/** the drain's look into its concrete from here on */
function drainLookOn(c: Ctx, k: number): void { if (c.dconc) roadKernel().look(packConcrete(drainLook(k))); }
/** a covered drain's sections: precast slabs over its walls' tops, a cover cast over it and brushed (Kobina, 10 Dec 2026:
 *  "some parts are fully covered and some with slabs"), or precast slabs laid between its walls, their tops showing either
 *  side, with a slot at each joint half in each slab (his picture, the same day: "make another variation that matched the
 *  reference image and make it the default"); `cover` of a drain line (src/data/worldEdits.ts) a stretch at a time: 0 as
 *  the drain's own mix, COVER.slabs + 1, COVER.cast + 1, COVER.inset + 1 */
export const COVER = { slabs: 0, cast: 1, inset: 2 } as const;
/** a covered drain's top, drawn by its own shader (CoverMesh, src/render/drainCover.ts) */
export class CoverSolid {
  p = new F32(); uv = new F32(); par = new U8(); i = new U32(); b = new Bounds3(); nv = 0;
  v(x: number, y: number, h: number, u: number, o: number, par: readonly number[]): number {
    this.p.push3(x, h, -y); this.uv.push2(u, o); this.par.push4(par[0], par[1], par[2], par[3]); this.b.add(x, h, -y);
    return this.nv++;
  }
  /** what calls of the kernel made (roads/mod.rs `made`: its part of the spans) */
  append(M: ArrayBuffer, s: Uint32Array): void {
    const n = s[6];
    if (!n) return;
    this.p.add(new Float32Array(M, s[0], 3 * n)); this.uv.add(new Float32Array(M, s[1], 2 * n)); this.par.add(new Uint8Array(M, s[2], 4 * n));
    this.i.add(new Uint32Array(M, s[3], s[4])); this.b.box(new Float64Array(M, s[5], 6));
    this.nv += n;
  }
  out(): CoverMesh | null {
    return this.i.n ? { positions: this.p.out(), uvs: this.uv.out(), params: this.par.out(), indices: this.i.out(), bounds: this.b.out() } : null;
  }
}
