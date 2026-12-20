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
import { hash32, rand01 } from '../core/hash';
import type { ChunkSlice, DecodedPack, RoadData } from '../data/pack';
import type { BlockEdits, CityDrainLine, FurnEdit, KerbEdit, MarkingEdit, MarkingLine, MarkStyle, PaveLook, SurfArea, SurfEdit } from '../data/worldEdits';
import { cityFade, decalOf, fadeOfWear, gapUnits, markWidth, MDK, sizeByte, styleOfLine } from './markings';
import { clipLine, clipRings, runsOf, type LinePiece } from './clip';
import { BED_N, chunkGround, MESH_STEP, type MeshGround, type TerrainSampler } from './terrainSampler';
import { blockEditsOf, blocksAround } from './worldEdits';
import { DropField } from './drops';
import { buildBridges, bridgesNear, bridgesOn, type BridgeEnv, type ConcSink } from '../bridges/build';
import { LOOK_BYTES, packConcrete } from '../surface/look';
import { ConcKernel, on_forecourt, RoadLooks } from '../wasm/pkg/accra_gen.js';
import { ASK, looksNear, medianLayer, paveOf, type ChunkLooks } from './roadLooks';
import type { LiveLook, SideLook } from '../roads/cityLook';
import { dustEighths } from '../roads/cityLook';
import { MATERIAL_LAYER } from '../roads/look';
import type { CurbPaint, CurbStyle } from '../roads/sides';
import { drainLook } from './drainLook';
import { cityWiresAt } from '../data/powerLines';
import type { RoadZone } from '../roads/types';
import { buildDeck, deckJoints, makeDeck, resolveDecks, type Deck, type DeckEnv } from './deck';
import { DECAL_Y, DECK_DROP, DK, GRATE_L, GRATE_W, HUMP, L, ROAD_Y, SIDEWALK_UP, TABLE, type Rgb } from './roadKinds';
import { FIN, headWidth, RAIL_TOP, XING, type Crossings } from '../rail/crossings';
import { drainFloor, drainFloorBare, kernelMemory, LAY, overDrain, roadKernel, roadPockets, stage, stageAreas, stageRings } from './roadKernel';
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
/** a quantised point (the pack's 16-bit pair) as one number */
const qKey = (qx: number, qy: number) => (qx + 32768) * 65536 + (qy + 32768);
/** the roadside trade and advertising placed by rule (roads.py F: billboards 12 and 13, kiosks 14 and 15, umbrella
 *  stalls 16): they give way on a fuel station's forecourt, its totem and signs (src/fuel) */
const isTrade = (type: number): boolean => type >= 12 && type <= 16;

/** over the ground (m): a laterite shoulder (beside the carriageway, never under it: roads.py cuts it away), a kerb's
 *  top over the road, a raised sidewalk's top (the road as it was, 5 cm up, kept the same steps over it) */
const SHOULDER_Y = ROAD_Y, KERB_W = 0.18, SIDEWALK_Y = ROAD_Y + SIDEWALK_UP;
/** a median island's top: soil or paving a few centimetres under its kerbs' tops */
const MEDIAN_Y = ROAD_Y + 0.06;
/** a kerb inlet's width along the kerb (m; its section and the box under it: wasm/accra-gen/src/roads/detail.rs) */
const INLET_W = 0.75;
/** a kerb's inlets (KerbEdit, KerbLine `inlets`: its nodes) as metres along its line `pts` */
function inletsAlong(pts: Float64Array, nodes: readonly number[] | undefined): number[] | null {
  if (!nodes?.length) return null;
  const out: number[] = [];
  for (let i = 0, acc = 0; i < pts.length / 2; i++) {
    if (i > 0) acc += Math.hypot(pts[2 * i] - pts[2 * i - 2], pts[2 * i + 1] - pts[2 * i - 1]);
    if (nodes.includes(i)) out.push(acc);
  }
  return out;
}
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
/** Quality.railCrossings: the level crossings' tables across their roads (src/rail/crossings.ts), null when off */
let CROSSINGS: Crossings | null = null;
export function setRailCrossings(x: Crossings | null): void { CROSSINGS = x; }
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
  /** a batch the kernel made (wasm/accra-gen/src/roads/mod.rs decals), its indices from this mesh's next vertex. What lies
   *  over the road there lifts it as it does any vertex (`lift`), from the places as they were before they were floats */
  append(at: number): void {
    const M = kernelMemory(), s = new Uint32Array(M, at, 14), n = s[11];
    if (!n) return;
    const b = new Float64Array(M, s[10], 6), first = this.p.n;
    this.p.add(new Float32Array(M, s[0], s[1])); this.uv.add(new Float32Array(M, s[2], s[3])); this.prm.add(new Uint8Array(M, s[4], s[5]));
    this.i.add(new Uint32Array(M, s[6], s[7]));
    this.nv += n;
    if (this.lift && s[9] && CROSSINGS?.near(b[0], -b[5], b[3], -b[2])) {
      const q = new Float64Array(M, s[8], s[9]);
      for (let k = 0; k < n; k++) {
        const x = q[3 * k], y = q[3 * k + 1], h = this.lift(x, y, q[3 * k + 2]);
        this.p.a[first + 3 * k + 1] = h;
        this.b.add(x, h, -y);
      }
      return;
    }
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
  /** the surfaces drawn in the editor that cut the city's away under them, and the dropped kerbs (null: none near) */
  cut: boolean; drop: DropField | null;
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
    seed: hash32((Math.imul(s.ci, 4099) ^ Math.imul(s.cj, 131) ^ salt) >>> 0), high: false, cut: false, drop: null, useCut: false, useDrop: false, pits: null, looks: null, lookEnds: null };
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
    // (the corners of the terrain's cells they touch: wasm/accra-gen/src/roads/bed.rs)
    stageAreas(on.map((r) => [r]));
    const at = roadKernel().bed_mask(on.length, x0, y1), mask = new Uint8Array(kernelMemory(), at, (BED_N + 1) ** 2).slice();
    tile = c.t.levelChunk(Math.round((x0 - d[0]) / MESH_STEP), Math.round((d[3] - y1) / MESH_STEP), mask);
  }
  if (on.length && CROSSINGS) tile = levelCrossings(c, CROSSINGS, tile);
  byChunk.set(key, { e: edits, r: round, x: CROSSINGS, tile, fills });
  return tile;
}

/** each sunk crossing's plane (crossings.ts drop > 0): [height at its middle, rise a metre along the track], NaN until
 *  made; the same in every worker and chunk (from the bare ground and the grading, not any chunk's tile) */
const xPlanes = new WeakMap<Crossings, Float64Array>();
function crossingPlane(t: TerrainSampler, X: Crossings, i: number, hl: number, hw: number): Float64Array {
  let pl = xPlanes.get(X);
  if (!pl) xPlanes.set(X, (pl = new Float64Array(X.n * 2).fill(NaN)));
  if (pl[i * 2] === pl[i * 2]) return pl;
  // (a least-squares line along the track through the ground over the table's whole width, a sample every 0.5 m)
  const cx = X.cx[i], cy = X.cy[i], tx = X.tx[i], ty = X.ty[i], g = t.t.grade;
  let n = 0, ss = 0, sh = 0, sss = 0, ssh = 0;
  for (let s = -hl; s <= hl + 1e-9; s += 0.5) {
    for (let d = -hw; d <= hw + 1e-9; d += 0.5) {
      const x = cx + s * tx - d * ty, y = cy + s * ty + d * tx, h = t.bareAt(x, y) + (g ? t.gradeAt(x, y) : 0);
      n++; ss += s; sh += h; sss += s * s; ssh += s * h;
    }
  }
  const den = n * sss - ss * ss, b = den > 1e-9 ? (n * ssh - ss * sh) / den : 0;
  pl[i * 2] = (sh - b * ss) / n; pl[i * 2 + 1] = b;
  return pl;
}

/** The road regraded level with the rails at the sunk crossings, as it is on the ground (02-level-crossings.md): the
 *  mesh corners of every cell under a table and its ramps set onto one plane, level across the track and rising along
 *  it, so the road, the table, the track, the trains, the street's wheels and the terrain all lie on the same ground
 *  there. Before (11 Dec 2026) the track lay level across at its middle's ground while the table and the road followed
 *  the terrain's own fall across it: at Beach Road 16 per cent over a pit in the coastal terrain, the low rail 9 cm over
 *  the paving and the sleepers' ends through it; at five more 4 to 7 cm. A chunk's own edge corners stay as they are
 *  (each tile leaves its edges to the ground: levelChunk). A few dozen corners a crossing, once a chunk a worker. */
function levelCrossings(c: Ctx, X: Crossings, tile: Float32Array | null): Float32Array | null {
  const [x0, y0, x1, y1] = c.bounds, b = X.box, ST = MESH_STEP, h2 = ST / 2, t = c.t, g = t.t.grade, N = BED_N;
  let out = tile, cells: Uint8Array | null = null;
  for (let i = 0; i < X.n; i++) {
    if (!(X.drop[i] > 0)) continue;
    const bx0 = b[i * 4] - 2 * ST, by0 = b[i * 4 + 1] - 2 * ST, bx1 = b[i * 4 + 2] + 2 * ST, by1 = b[i * 4 + 3] + 2 * ST;
    if (bx0 > x1 || bx1 < x0 || by0 > y1 || by1 < y0) continue;
    // (the table's reach about its middle, straight along the track there: its length, the skewed ends, the ramps)
    const hl = (X.b[i] - X.a[i]) / 2 + Math.abs(X.k[i]) * X.D[i] + 0.3, hw = X.D[i] + 0.3;
    const pl = crossingPlane(t, X, i, hl, hw), h0 = pl[i * 2], rise = pl[i * 2 + 1];
    const cx = X.cx[i], cy = X.cy[i], tx = X.tx[i], ty = X.ty[i], ax = Math.abs(tx), ay = Math.abs(ty);
    // (the cells the table's rectangle overlaps, by separating axes: 1; the cells round them: 2)
    cells = cells ? (cells.fill(0), cells) : new Uint8Array(N * N);
    const u0 = Math.max(0, Math.floor((bx0 - x0) / ST)), u1 = Math.min(N - 1, Math.floor((bx1 - x0) / ST));
    const v0 = Math.max(0, Math.floor((y1 - by1) / ST)), v1 = Math.min(N - 1, Math.floor((y1 - by0) / ST));
    let any = false;
    for (let cv = v0; cv <= v1; cv++) {
      for (let cu = u0; cu <= u1; cu++) {
        const qx = x0 + (cu + 0.5) * ST - cx, qy = y1 - (cv + 0.5) * ST - cy;
        if (Math.abs(qx * tx + qy * ty) > hl + h2 * (ax + ay) || Math.abs(-qx * ty + qy * tx) > hw + h2 * (ax + ay)
          || Math.abs(qx) > h2 + hl * ax + hw * ay || Math.abs(qy) > h2 + hl * ay + hw * ax) continue;
        cells[cv * N + cu] = 1; any = true;
      }
    }
    if (!any) continue;
    for (let cv = v0; cv <= v1; cv++) for (let cu = u0; cu <= u1; cu++) {
      if (cells[cv * N + cu] !== 1) continue;
      for (let dv = -1; dv <= 1; dv++) for (let du = -1; du <= 1; du++) {
        const a = cu + du, e = cv + dv;
        if (a >= 0 && e >= 0 && a < N && e < N && !cells[e * N + a]) cells[e * N + a] = 2;
      }
    }
    // (a corner of a cell under the table onto the plane; one only of the cells round them halfway there, so the road
    // and the ground ease back to their own over two cells, not one)
    out ??= new Float32Array(N * N);
    for (let v = Math.max(1, v0 - 1); v <= Math.min(N - 1, v1 + 2); v++) {
      for (let u = Math.max(1, u0 - 1); u <= Math.min(N - 1, u1 + 2); u++) {
        let m = 0;
        for (let k = 0; k < 4; k++) {
          const a = u - (k & 1), e = v - (k >> 1);
          if (a >= 0 && e >= 0 && a < N && e < N) m = m === 1 ? 1 : cells[e * N + a] === 1 ? 1 : cells[e * N + a] || m;
        }
        if (!m) continue;
        const x = x0 + u * ST, y = y1 - v * ST, sx = (x - cx) * tx + (y - cy) * ty;
        const on = h0 + rise * sx - t.bareAt(x, y) - (g ? t.gradeAt(x, y) : 0), k = v * N + u;
        out[k] = m === 1 ? on : out[k] + (on - out[k]) * 0.5;
      }
    }
  }
  return out;
}

/** the ground laid flat under this chunk's roads, as the road base and the street detail lay their surfaces on it
 *  (null: none): for the collision's ground (src/gen/collide.ts) */
export function roadBed(p: DecodedPack, s: ChunkSlice, centre: [number, number], chunk: number, t: TerrainSampler,
  edits?: BlockEdits, round?: readonly (BlockEdits | undefined)[]): Float32Array | null {
  return p.roads ? makeCtx(p, s, centre, chunk, t, 0, edits, round).bed : null;
}

/** the editor's surfaces and dropped kerbs that reach this chunk, from its block and the eight about it (`round`) */
function editsNear(c: Ctx, round: readonly (BlockEdits | undefined)[] | undefined, extra: SurfArea[] = []): void {
  roadKernel().begin(c.bounds[0], c.bounds[1], c.bounds[2], c.bounds[3], c.fine);
  if (c.lookEnds?.length) roadKernel().ends(c.lookEnds);
  if (!round && !extra.length) return;
  const areas: SurfArea[] = [...extra], drops = [];
  for (const b of round ?? []) {
    for (const a of b?.surfaces?.added ?? []) if (!a.hidden && !a.keep && a.rings[0]?.length >= 3) areas.push(a);
    for (const d of b?.drops ?? []) if (!d.hidden) drops.push(d);
  }
  const [x0, y0, x1, y1] = c.bounds;
  // (the surfaces that cut the city's away: all but those kept over them, as convex parts for draped pieces to be cut by
  // and as areas for the edges of raised surfaces, which keep their faces only outside: surf.rs Cutter)
  if (areas.length) { stageAreas(areas.map((a) => ringsFrom(a.rings))); c.cut = roadKernel().cut(areas.length); }
  if (drops.length) { const d = new DropField(drops); if (d.near(x0 - 2, y0 - 2, x1 + 2, y1 + 2)) { c.drop = d; roadKernel().drops(d.rows()); } }
}

/** rings as an edit keeps them ([x, y][] each) */
const ringsFrom = (rings: [number, number][][]): Float64Array[] => rings.filter((r) => r.length >= 3).map((r) => Float64Array.from(r.flat()));
/** a line's part in a chunk: which of its ends are the line's own (1 the first, 2 the last), to be capped */
const capsOf = (p: LinePiece): number => (p.start ? 1 : 0) | (p.end ? 2 : 0);

/** a surface's rings and layer as the editor left them (null: taken out) */
function surfOf(c: Ctx, k: number, ed: SurfEdit | undefined): { rings: Float64Array[]; layer: number } | null {
  if (ed?.hidden) return null;
  const rings = ed?.rings && ed.rings.length ? ringsFrom(ed.rings) : ringsOf(c, k);
  return rings.length ? { rings, layer: ed?.mat ?? c.rd.rsMat[k] } : null;
}

function ringsBox(rings: Float64Array[]): [number, number, number, number] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const r of rings) for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); y0 = Math.min(y0, r[i + 1]); y1 = Math.max(y1, r[i + 1]); }
  return [x0, y0, x1, y1];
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

/**
 * What a reshaped kerb does to the ground beside it (Kobina, 3 Dec 2026: "places where I reshaped the curbs ... revealed
 * dirt below instead of the tarred road continuing"). A city kerb is the edge of its carriageway (the road on its left).
 * Kerbs are dragged, extended, reversed and redrawn in the editor, so old and new lines are not paired. Bare ground a
 * reshaped kerb left in the road (the strip between a kerb moved back and its carriageway, an island's tip pulled back)
 * is found on a fine grid (wasm/accra-gen/src/roads/pockets.rs) and laid as the carriageway beside it (its layer and wear). Where a kerb
 * now stands on the carriageway with a raised pavement behind it, that pavement is carried forward to the kerb's back
 * (rays from every half metre of the kerb, up to an edge an edited kerb used to stand on).
 */
interface KerbFill { rings: Float64Array[]; out: boolean; layer: number; raised: boolean }
const FILL_REACH = 12, FILL_OLD = 0.8;
function kerbFills(c: Ctx, s: ChunkSlice, edits: BlockEdits | undefined): KerbFill[] {
  const kEd = edits?.kerbs?.edits;
  if (!kEd) return [];
  const rd = c.rd, sEd = edits?.surfaces?.edits;
  const isKerb = (k: number) => rd.lnKind[k] === LK.kerb || rd.lnKind[k] === LK.kerbPainted;
  // where edited kerbs stood (moved or taken out), and the boxes round them
  const olds: Float64Array[] = [], boxes: [number, number, number, number][] = [];
  for (const key in kEd) {
    const ed = kEd[key], j = Number(key), k = s.line.first + j;
    if (!ed || !(ed.pts || ed.hidden) || j < 0 || j >= s.line.count || !isKerb(k)) continue;
    const old = lineOf(c, k);
    olds.push(old);
    const b = ringsBox(ed.pts && ed.pts.length >= 2 ? [old, Float64Array.from(ed.pts.flat())] : [old]);
    boxes.push([b[0] - 8, b[1] - 8, b[2] + 8, b[3] + 8]);
  }
  if (!olds.length) return [];
  type Surf = { k: number; kind: number; rings: Float64Array[]; layer: number; bb: [number, number, number, number] };
  const surfs: Surf[] = [];
  for (let k = s.surf.first; k < s.surf.first + s.surf.count; k++) {
    const sf = surfOf(c, k, sEd?.[k - s.surf.first]);
    if (sf) surfs.push({ k, kind: rd.rsKind[k], rings: sf.rings, layer: sf.layer, bb: ringsBox(sf.rings) });
  }
  for (const a of edits?.surfaces?.added ?? []) {
    if (a.hidden || !a.rings.length) continue;
    const rings = ringsFrom(a.rings);
    if (rings.length) surfs.push({ k: -1, kind: a.raised ? 1 : a.mat <= L.concreteOld || a.mat === L.concreteClean ? 0 : 2, rings, layer: a.mat, bb: ringsBox(rings) });
  }
  const isRoad = (o: Surf) => o.kind === 0 || o.kind === 3;
  // every kerb as it stands
  const kerbs: Float64Array[] = [];
  for (let k = s.line.first; k < s.line.first + s.line.count; k++) {
    if (!isKerb(k)) continue;
    const pts = kerbLineOf(c, k, kEd[k - s.line.first]);
    if (pts) kerbs.push(pts);
  }
  for (const a of edits?.kerbs?.added ?? []) if (!a.hidden && a.pts.length >= 2) kerbs.push(Float64Array.from(a.pts.flat()));
  const fills: KerbFill[] = [];
  // ---- the bare ground left in the road: the boxes merged where they overlap, each looked at on its own
  const merged: [number, number, number, number][] = [];
  for (const b of boxes) {
    let cur = b;
    for (let again = true; again;) {
      again = false;
      for (let q = merged.length - 1; q >= 0; q--) {
        const m = merged[q];
        if (m[0] > cur[2] || m[2] < cur[0] || m[1] > cur[3] || m[3] < cur[1]) continue;
        cur = [Math.min(m[0], cur[0]), Math.min(m[1], cur[1]), Math.max(m[2], cur[2]), Math.max(m[3], cur[3])];
        merged.splice(q, 1);
        again = true;
      }
    }
    merged.push(cur);
  }
  const overlaps = (bb: [number, number, number, number], b: [number, number, number, number]) => bb[0] <= b[2] && bb[2] >= b[0] && bb[1] <= b[3] && bb[3] >= b[1];
  for (const b of merged) {
    const box: [number, number, number, number] = [Math.max(b[0], c.bounds[0]), Math.max(b[1], c.bounds[1]), Math.min(b[2], c.bounds[2]), Math.min(b[3], c.bounds[3])];
    const ps = surfs.filter((o) => overlaps(o.bb, box)).map((o) => ({ rings: o.rings, road: isRoad(o), layer: o.layer }));
    const ks = kerbs.filter((p) => overlaps(ringsBox([p]), box));
    for (const p of roadPockets(box, c.bounds, ps, ks, olds, KERB_W)) fills.push({ rings: p.rings, out: true, layer: p.layer, raised: false });
  }
  // ---- a kerb now standing on the carriageway with a pavement behind: the pavement carried forward to its back
  const roadAt = (x: number, y: number, list: Surf[]) => { for (const o of list) if (isRoad(o) && x >= o.bb[0] && x <= o.bb[2] && y >= o.bb[1] && y <= o.bb[3] && pointInRings(x, y, o.rings)) return o; return null; };
  const walkAt = (x: number, y: number, list: Surf[]) => { for (const o of list) if (o.kind === 1 && x >= o.bb[0] && x <= o.bb[2] && y >= o.bb[1] && y <= o.bb[3] && pointInRings(x, y, o.rings)) return o; return null; };
  const nearOld = (x: number, y: number) => {
    for (const o of olds) for (let i = 2; i < o.length; i += 2) {
      const ax = o[i - 2], ay = o[i - 1], dx = o[i] - ax, dy = o[i + 1] - ay, l2 = dx * dx + dy * dy;
      const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2)) : 0;
      if ((ax + dx * t - x) ** 2 + (ay + dy * t - y) ** 2 < FILL_OLD * FILL_OLD) return true;
    }
    return false;
  };
  const ts: number[] = [];
  for (const key in kEd) {
    const ed = kEd[key], j = Number(key), k = s.line.first + j;
    if (!ed?.pts || ed.pts.length < 2 || ed.hidden || j < 0 || j >= s.line.count || !isKerb(k)) continue;
    const now = Float64Array.from(ed.pts.flat()), ln = polyLength(now);
    if (ln < 0.1) continue;
    const nb = ringsBox([now]), list = surfs.filter((o) => overlaps(o.bb, [nb[0] - FILL_REACH, nb[1] - FILL_REACH, nb[2] + FILL_REACH, nb[3] + FILL_REACH]));
    const roads = list.filter(isRoad);
    if (!roads.length || !list.some((o) => o.kind === 1)) continue;
    const n = Math.max(2, Math.ceil(ln / 0.5) + 1);
    const P: number[] = [], D: number[] = [], Wk: (Surf | null)[] = [];
    for (let i = 0; i < n; i++) {
      const d = Math.min(ln - 1e-6, (i / (n - 1)) * ln);
      const p = at(now, d) ?? [now[now.length - 2], now[now.length - 1], 0, 0];
      const a = at(now, Math.max(0, d - 0.5)) ?? p, b = at(now, Math.min(ln - 1e-6, d + 0.5)) ?? p;
      let nx = a[2] + b[2], ny = a[3] + b[3];
      const nl = Math.hypot(nx, ny);
      if (nl < 1e-6) { nx = p[2]; ny = p[3]; } else { nx /= nl; ny /= nl; }
      P.push(p[0], p[1], nx, ny);
      let dd = 0, wk: Surf | null = null;
      const bx = p[0] - nx * (KERB_W + 0.06), by = p[1] - ny * (KERB_W + 0.06);
      if (roadAt(bx, by, roads)) {
        // where the carriageway ends behind the kerb (past each crossing of an edge, outside them all)
        rayCrossings(bx, by, -nx, -ny, roads, ts);
        for (const t of ts) {
          const ex = bx - nx * (t + 0.03), ey = by - ny * (t + 0.03);
          if (roadAt(ex, ey, roads)) continue;
          wk = walkAt(ex - nx * 0.3, ey - ny * 0.3, list);
          if (wk && nearOld(bx - nx * t, by - ny * t)) dd = t + KERB_W + 0.06;
          break;
        }
      }
      D.push(dd); Wk.push(wk);
    }
    let i = 0;
    while (i < n) {
      if (!D[i]) { i++; continue; }
      const start = i;
      while (i + 1 < n && D[i + 1] && Math.abs(D[i + 1] - D[i]) < 1.0) i++;
      const end = i;
      i++;
      if (end === start) continue;
      const front: number[] = [], back: number[] = [];
      for (let q = start; q <= end; q++) {
        const x = P[4 * q], y = P[4 * q + 1], nx = P[4 * q + 2], ny = P[4 * q + 3];
        back.push(x - nx * KERB_W, y - ny * KERB_W);
        front.push(x - nx * (D[q] + 0.05), y - ny * (D[q] + 0.05));
      }
      const ring: number[] = [...back];
      for (let q = front.length - 2; q >= 0; q -= 2) ring.push(front[q], front[q + 1]);
      const clipped = ringsFrom(clipRings([Array.from({ length: ring.length / 2 }, (_, q) => [ring[2 * q], ring[2 * q + 1]] as [number, number])], c.bounds));
      if (!clipped.length) continue;
      const wk = Wk[(start + end) >> 1] ?? Wk[start];
      fills.push({ rings: clipped, out: false, layer: wk && wk.k >= 0 ? (sEd?.[wk.k - s.surf.first]?.mat ?? L.pavers) : wk?.layer ?? L.pavers, raised: true });
    }
  }
  return fills;
}
/** where the ray (x, y) + t (nx, ny), t in (0, FILL_REACH], crosses the surfaces' edges: t, in order */
function rayCrossings(x: number, y: number, nx: number, ny: number, list: { rings: Float64Array[] }[], out: number[]): number[] {
  out.length = 0;
  for (const o of list) for (const r of o.rings) {
    const m = r.length / 2;
    for (let i = 0, j = m - 1; i < m; j = i++) {
      const ax = r[2 * j], ay = r[2 * j + 1], ex = r[2 * i] - ax, ey = r[2 * i + 1] - ay;
      const den = nx * ey - ny * ex;
      if (Math.abs(den) < 1e-12) continue;
      const t = ((ax - x) * ey - (ay - y) * ex) / den, u = ((ax - x) * ny - (ay - y) * nx) / den;
      if (t > 0 && t <= FILL_REACH && u >= 0 && u <= 1) out.push(t);
    }
  }
  return out.sort((a, b) => a - b);
}
/** the kerb fills as the cutter's areas: what they take out of the city's surfaces */
const fillAreas = (f: KerbFill[]): SurfArea[] => f.map((x, i) => ({ id: `kerbfill${i}`, mat: x.layer, rings: x.rings.map((r) => Array.from({ length: r.length / 2 }, (_, q) => [r[2 * q], r[2 * q + 1]] as [number, number])) }));

/** segment lies on the chunk border (an artificial cut, not a real edge) */
function onBorder(c: Ctx, x0: number, y0: number, x1: number, y1: number): boolean {
  const [bx0, by0, bx1, by1] = c.bounds, e = 0.08;
  return (Math.abs(x0 - bx0) < e && Math.abs(x1 - bx0) < e) || (Math.abs(x0 - bx1) < e && Math.abs(x1 - bx1) < e)
    || (Math.abs(y0 - by0) < e && Math.abs(y1 - by0) < e) || (Math.abs(y0 - by1) < e && Math.abs(y1 - by1) < e);
}

/** the ground as drawn (flat on the terrain mesh's 7.8 m triangles, or on its level's half-size ones over sculpted
 *  ground, a few mm clear of them), or as it was beside a cutting: what every surface, line and kerb here is laid on, so
 *  that each lies on the triangles drawn under it and on the game's heightfield */
const H = (c: Ctx, x: number, y: number) => (c.fine ? c.m.roadAt(x, y, c.high) : c.m.at(x, y, c.high));

/** where segment p0-p1 needs extra points to stay on the ground as drawn (sorted parameters, maybe none) */
const lineSteps = (c: Ctx, x0: number, y0: number, x1: number, y1: number, out: number[]): number[] => c.m.line(x0, y0, x1, y1, c.fine, c.high, out);

function pointInRings(x: number, y: number, rings: Float64Array[]): boolean {
  let inside = false;
  for (const r of rings) {
    const n = r.length / 2;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const yi = r[2 * i + 1], yj = r[2 * j + 1];
      if ((yi > y) !== (yj > y) && x < ((r[2 * j] - r[2 * i]) * (y - yi)) / (yj - yi) + r[2 * i]) inside = !inside;
    }
  }
  return inside;
}

const layFlags = (c: Ctx): number => (c.high ? LAY.high : 0) | (c.useCut ? LAY.cut : 0) | (c.useDrop ? LAY.drop : 0);

/**
 * A surface laid `lift` metres over the ground: triangulated, merged into convex pieces, cut where the editor drew over
 * it (`c.useCut`), split until each piece lies on the ground as drawn, broken at dropped kerbs (`c.useDrop`), and with
 * `worn` each piece given the road coordinates of the centre line it belongs to (wasm/accra-gen/src/roads/surf.rs).
 */
function drapePolygon(c: Ctx, rings: Float64Array[], s: Solid, layer: number, lift: number, col: Rgb = WHITE, worn = false): void {
  stageRings(rings);
  s.append(roadKernel().lay(c.m.k, layer, lift, col[0], col[1], col[2], layFlags(c) | (worn ? LAY.axes : 0), s.nv));
}

// ------------------------------------------------------------------------------------------------ wear axes
/**
 * A paved carriageway's centre line (pack line kind 40). The road shader draws wear in the road's own coordinates:
 * metres along the way (running on across chunk borders), offset from the centre line (left of travel positive) and
 * the half width, with the lanes, traffic level, wear and seed as the vertex colour (r, g, b = attr, wear, seed).
 */
interface Axis { x: Float64Array; y: Float64Array; cum: Float64Array; hw: number; col: Rgb; rank: number;
  /** the dust of a look set in the editor, as the fourth road coordinate carries it (src/roads/cityMesh.ts dustCode; 0:
   *  the city's), and the planes it is cut on where that look ends (x, y, the way along) */
  dust: number; cuts: number[] | null }

function axesOf(c: Ctx, s: ChunkSlice): Axis[] {
  const rd = c.rd, out: Axis[] = [];
  if (!rd.lnAx) return out;
  for (let k = s.line.first; k < s.line.first + s.line.count; k++) {
    const a = rd.lnAx[k];
    if (a < 0) continue;
    const pts = lineOf(c, k), n = pts.length / 2;
    if (n < 2) continue;
    const x = new Float64Array(n), y = new Float64Array(n), cum = new Float64Array(n);
    cum[0] = rd.axS[a];
    for (let i = 0; i < n; i++) {
      x[i] = pts[2 * i]; y[i] = pts[2 * i + 1];
      if (i) cum[i] = cum[i - 1] + Math.hypot(x[i] - x[i - 1], y[i] - y[i - 1]);
    }
    const hw = Math.max(1, rd.lnW[k] / 20);
    const whole: Axis = { x, y, cum, hw, col: [rd.axA[a], rd.axC[a], rd.axB[a]], rank: (rd.axA[a] >> 5) + Math.min(hw, 20) / 40, dust: 0, cuts: null };
    // (a look set on the road in the editor, or on a stretch of it: the line in parts, each in its look; the rank stays,
    // so the road still runs through its junctions as it did)
    const runs = c.looks?.runs(pts, ASK.axis);
    if (!runs) { out.push(whole); continue; }
    for (const r of runs) {
      const q = slice(pts, r.a, r.b), m = q.length / 2;
      if (m < 2) continue;
      const part: Axis = { ...whole, x: new Float64Array(m), y: new Float64Array(m), cum: new Float64Array(m), cuts: [] };
      part.cum[0] = cum[0] + r.a;
      for (let i = 0; i < m; i++) {
        part.x[i] = q[2 * i]; part.y[i] = q[2 * i + 1];
        if (i) part.cum[i] = part.cum[i - 1] + Math.hypot(part.x[i] - part.x[i - 1], part.y[i] - part.y[i - 1]);
      }
      const cut = (i: number, j: number, k: number) => {
        const l = Math.hypot(part.x[j] - part.x[i], part.y[j] - part.y[i]) || 1;
        part.cuts!.push(part.x[k], part.y[k], (part.x[j] - part.x[i]) / l, (part.y[j] - part.y[i]) / l);
      };
      if (r !== runs[0]) cut(0, 1, 0);
      if (r !== runs[runs.length - 1]) cut(m - 2, m - 1, m - 1);
      const o = r.look;
      if (o) {
        const tr = o.traffic === undefined ? whole.col[0] >> 5 : Math.round(o.traffic * 7);
        part.col = [(whole.col[0] & 31) | (tr << 5), o.wear === undefined ? whole.col[1] : Math.round(o.wear * 255), o.seed ?? whole.col[2]];
        if (o.dust !== undefined || o.dustAmount !== undefined) part.dust = dustEighths(o.dustAmount ?? 1, o.dust !== false);
      }
      out.push(part);
    }
  }
  return out;
}

/** the chunk's axes given to the kernel, which finds the road a piece belongs to (surf.rs Axes); whether there are any */
function axesSet(c: Ctx, s: ChunkSlice): boolean {
  const axes = axesOf(c, s);
  if (!axes.length) return false;
  const out: number[] = [];
  for (const a of axes) {
    out.push(a.x.length, a.hw, a.col[0], a.col[1], a.col[2], a.rank, a.dust, (a.cuts?.length ?? 0) / 4);
    for (let i = 0; i < a.x.length; i++) out.push(a.x[i], a.y[i], a.cum[i]);
    if (a.cuts) out.push(...a.cuts);
  }
  stage(out);
  roadKernel().axes(axes.length);
  return true;
}

/**
 * The chunk's carriageway centre lines for the game (wasm/accra-phys statics.rs ROAD_REC: a spawn goes on the nearest):
 * per segment east and north at each end (m from the chunk's centre), half the width (m), then lanes | one-way << 4
 * (the axis's low five bits; a one-way road's traffic goes along its line).
 */
export function carriageways(p: DecodedPack, s: ChunkSlice): Float32Array {
  const rd = p.roads;
  if (!rd?.lnAx) return new Float32Array(0);
  const q = p.quant, V = rd.lnVerts, out: number[] = [];
  for (let k = s.line.first; k < s.line.first + s.line.count; k++) {
    const a = rd.lnAx[k];
    if (a < 0) continue;
    const n = rd.lnLen[k], v0 = rd.lnVert[k], hw = Math.max(1, rd.lnW[k] / 20), f = rd.axA[a] & 31;
    for (let i = v0; i + 1 < v0 + n; i++) out.push(V[2 * i] * q, V[2 * i + 1] * q, V[2 * i + 2] * q, V[2 * i + 3] * q, hw, f);
  }
  return new Float32Array(out);
}

// ------------------------------------------------------------------------------------------------ street lights
/** The chunk's carriageway centre lines as segments (x0, y0, x1, y1, the way's seed), for its street lights. */
interface LampAxes { seg: Float64Array; n: number }
/** floats a segment in LampAxes: x0, y0, x1, y1, the way's seed, one-way (1) */
const AXS = 6;

function lampAxes(c: Ctx, s: ChunkSlice): LampAxes {
  const rd = c.rd, out: number[] = [];
  if (rd.lnAx) {
    for (let k = s.line.first; k < s.line.first + s.line.count; k++) {
      const a = rd.lnAx[k];
      if (a < 0) continue;
      const pts = lineOf(c, k);
      for (let i = 0; i + 3 < pts.length; i += 2) out.push(pts[i], pts[i + 1], pts[i + 2], pts[i + 3], rd.axB[a], (rd.axA[a] >> 4) & 1);
    }
  }
  return { seg: Float64Array.from(out), n: out.length / AXS };
}

/**
 * A street light's facing and look (Kobina, 21 Oct 2026: "most of the street lights I've checked are also facing the
 * wrong side (pointing in alignment to the road instead of across)"). The pipeline faces a lamp OSM maps (variant 1)
 * north whatever its road, and a double on a median along its road; here the first is turned to its road (its arm over
 * the nearest carriageway's centre line) and the second across it (an arm over each carriageway). A lamp of the stage's
 * own already faces its road. Its look follows its road's seed, so a road's lamps match: the bracket (curved, more
 * often on a double; angled, more often on a single) and the colour (LED white on an angled or solar one, else sodium
 * orange): src/render/streetLights.ts LAMP_ANGLED, LAMP_WHITE in the variant. `p`: the props array, `i` the lamp's.
 */
function lampLook(ax: LampAxes, p: Float32Array, i: number): void {
  const type = p[i], x = p[i + 1], y = p[i + 2], v = p[i + 5];
  let best = 625, qx = 0, qy = 0, tx = 0, ty = 0, seed = -1;
  for (let k = 0; k < ax.n; k++) {
    const o = k * AXS, x0 = ax.seg[o], y0 = ax.seg[o + 1], dx = ax.seg[o + 2] - x0, dy = ax.seg[o + 3] - y0;
    const l2 = dx * dx + dy * dy;
    if (l2 < 1e-6) continue;
    const u = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / l2));
    const px = x0 + dx * u, py = y0 + dy * u, d2 = (px - x) * (px - x) + (py - y) * (py - y);
    if (d2 < best) {
      const l = Math.sqrt(l2);
      best = d2; qx = px; qy = py; tx = dx / l; ty = dy / l; seed = ax.seg[o + 4];
    }
  }
  if (seed >= 0) {
    const h = p[i + 4], fx = Math.sin(h), fy = Math.cos(h);
    const d = Math.sqrt(best), toX = d > 0.3 ? (qx - x) / d : -ty, toY = d > 0.3 ? (qy - y) / d : tx;
    if (type === FT.streetlightDouble ? Math.abs(fx * tx + fy * ty) > 0.7 : (v & 1) === 1) p[i + 4] = Math.atan2(toX, toY);
  }
  const r = rand01(seed >= 0 ? seed : (Math.imul(Math.floor(x / 150), 73856093) ^ Math.imul(Math.floor(y / 150), 19349663)) >>> 0, 71);
  const angled = type === FT.streetlightDouble ? r < 0.35 : r < 0.6;
  p[i + 5] = (v & 1) | (angled ? 2 : 0) | (angled || type === FT.streetlightSolar ? 4 : 0);
}

/**
 * A bus stop pole's facing (Kobina, 22 Oct 2026: the signs "pointing in the wrong directions like the old street
 * lights"): the pipeline turns its sign to face the road, so drivers see it edge on; here it faces the traffic that comes
 * along its side of the nearest carriageway (on the right of it: vehicles keep right), or the one way a one-way road's
 * traffic comes. `p`: the props array, `i` the pole's.
 */
function busStopLook(ax: LampAxes, p: Float32Array, i: number): void {
  const x = p[i + 1], y = p[i + 2];
  let best = 625, qx = 0, qy = 0, tx = 0, ty = 0, one = 0;
  for (let k = 0; k < ax.n; k++) {
    const o = k * AXS, x0 = ax.seg[o], y0 = ax.seg[o + 1], dx = ax.seg[o + 2] - x0, dy = ax.seg[o + 3] - y0;
    const l2 = dx * dx + dy * dy;
    if (l2 < 1e-6) continue;
    const u = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / l2));
    const px = x0 + dx * u, py = y0 + dy * u, d2 = (px - x) * (px - x) + (py - y) * (py - y);
    if (d2 < best) { const l = Math.sqrt(l2); best = d2; qx = px; qy = py; tx = dx / l; ty = dy / l; one = ax.seg[o + 5]; }
  }
  if (best >= 625) return;
  // (the pole left of the way's line: the traffic on that side comes against it, from ahead, so it faces ahead)
  const left = tx * (y - qy) - ty * (x - qx) > 0, f = left && !one ? 1 : -1;
  p[i + 4] = Math.atan2(tx * f, ty * f);
}

/**
 * A piece of furniture as the editor changed it (src/data/worldEdits.ts FurnEdit): moved (on the ground there, as high
 * over it as it stood), turned, and a street light's bracket, arms, lamps and panel (as src/render/streetLights.ts reads
 * them: the type for one arm, two or the solar one, LAMP_ANGLED 2, LAMP_WHITE 4, LAMP_SOLAR 8 in the variant).
 */
function furnEdited(c: Ctx, p: Float32Array, i: number, ed: FurnEdit, onSidewalk: boolean): void {
  const type = p[i];
  if (ed.x !== undefined && ed.y !== undefined) {
    p[i + 1] = ed.x; p[i + 2] = ed.y;
    p[i + 3] = H(c, ed.x, ed.y) + (onSidewalk ? SIDEWALK_Y : isRamp(type) ? ROAD_Y : 0);
  }
  if (ed.hd !== undefined) p[i + 4] = (ed.hd * Math.PI) / 180;
  if (type <= FT.streetlightSolar && (ed.style || ed.heads || ed.colour || ed.solar !== undefined)) {
    const v = p[i + 5], angled = ed.style ? ed.style === 'angled' : (v & 2) !== 0;
    const heads = ed.heads ?? (type === FT.streetlightDouble ? 2 : 1), solar = ed.solar ?? type === FT.streetlightSolar;
    const white = ed.colour ? ed.colour === 'white' : ed.style ? angled || solar : (v & 4) !== 0;
    p[i] = heads === 2 ? FT.streetlightDouble : solar ? FT.streetlightSolar : 0;
    p[i + 5] = (v & 1) | (angled ? 2 : 0) | (white ? 4 : 0) | (solar ? 8 : 0);
  }
}

// ------------------------------------------------------------------------------------------------ block paving
/**
 * Interlocking concrete pavers are drawn procedurally by the road shader (src/render/roadMaterial.ts PAVERS_GLSL); on the
 * pavers layer the vertex colour carries the pattern instead of a tint: r = laying direction (0..255 -> 0..pi, map
 * angle of the long axis), g = pattern * 64 + colour scheme * 4, b = tone. Accra sidewalks (reference pass): 200 x 100 mm
 * pavers in a 90-degree herringbone, faded terracotta or grey, interlocking zig-zag "uni" pavers, plain stretcher bond,
 * often in two colours.
 */
export const PAVE = { herringbone: 0, uni: 1, stretcher: 2, herringbone45: 3, basketweave: 4, slabs: 5, stack: 6 } as const;
/** (g: the pattern's low two bits * 64 + the scheme (0..15) * 4 + its high two bits: sixteen patterns, sixteen schemes) */
export function paverParams(angle: number, pattern: number, scheme: number, tone: number): Rgb {
  let a = angle % Math.PI;
  if (a < 0) a += Math.PI;
  return [Math.round((a / Math.PI) * 255) % 256, (pattern & 3) * 64 + (scheme & 15) * 4 + ((pattern >> 2) & 3), Math.max(0, Math.min(255, Math.round(tone * 255)))];
}

/** pattern, scheme and tone of a stretch of paving: chosen per polygon from its position, so a street keeps one look */
function paverStyle(x: number, y: number): [number, number, number] {
  const h = hash32((Math.imul(Math.floor(x / 380), 73856093) ^ Math.imul(Math.floor(y / 380), 19349663)) >>> 0);
  const r = rand01(h, 3);
  const pattern = r < 0.36 ? PAVE.herringbone : r < 0.6 ? PAVE.herringbone45 : r < 0.86 ? PAVE.uni : PAVE.stretcher;
  const s = rand01(h, 5);
  // 0 grey, 1 faded terracotta, 2 grey with red bands, 3 grey with charcoal, 4 red and grey squares, 5 grey with ochre
  const scheme = s < 0.3 ? 0 : s < 0.52 ? 1 : s < 0.66 ? 2 : s < 0.8 ? 3 : s < 0.9 ? 4 : 5;
  return [pattern, scheme, 0.4 + 0.35 * rand01(h, 7)];
}

/** main axis of a polygon (second moments of its outer ring's vertices), for squares and pedestrian areas */
function principalAngle(r: Float64Array): number {
  const n = r.length / 2;
  let mx = 0, my = 0;
  for (let i = 0; i < n; i++) { mx += r[2 * i]; my += r[2 * i + 1]; }
  mx /= n; my /= n;
  let sxx = 0, syy = 0, sxy = 0;
  for (let i = 0; i < n; i++) { const dx = r[2 * i] - mx, dy = r[2 * i + 1] - my; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; }
  return 0.5 * Math.atan2(2 * sxy, sxx - syy);
}

function ringCentre(r: Float64Array): [number, number] {
  let x = 0, y = 0;
  const n = r.length / 2;
  for (let i = 0; i < n; i++) { x += r[2 * i]; y += r[2 * i + 1]; }
  return [x / n, y / n];
}

/** drape a paved polygon with per-piece laying directions (sidewalks) or one direction (squares); `look`: the design
 *  the editor gave it (none: chosen from where it is) */
function drapePavers(c: Ctx, rings: Float64Array[], s: Solid, lift: number, alongEdges: boolean, look?: PaveLook, ask?: LookAsk): void {
  if (!look && ask && c.looks) { drapeLook(c, rings, s, L.pavers, lift, alongEdges, ask); return; }
  const [cx, cy] = ringCentre(rings[0]);
  const [pattern, scheme, tone] = look ? [look.pattern, look.scheme, look.tone] : paverStyle(cx, cy);
  if (look?.angle !== undefined || !alongEdges) {
    const a = look?.angle !== undefined ? (look.angle * Math.PI) / 180 : principalAngle(rings[0]);
    drapePolygon(c, rings, s, L.pavers, lift, paverParams(a, pattern, scheme, tone));
    return;
  }
  stageRings(rings);
  s.append(roadKernel().lay_paved(c.m.k, lift, pattern, scheme, tone, layFlags(c), s.nv));
}

/** what a look set in the editor makes of a surface at a point: its layer, its paving's design (none: the city's) */
interface LookAsk { mode: number; of: (look: LiveLook, side: SideLook | null) => { layer?: number | null; pave?: PaveLook } | null }
const ON_ROAD: LookAsk = { mode: ASK.on, of: (o) => (o.pavers ? { pave: paveOf(o.pavers) } : null) };
const ON_WALK: LookAsk = { mode: ASK.walk, of: (_, o) => o && { layer: o.pave && MATERIAL_LAYER[o.pave], pave: o.pavers && paveOf(o.pavers) } };
const ON_SHOULDER = (road: number): LookAsk => ({ mode: ASK.walk,
  of: (o) => (o.shoulder ? { layer: o.shoulder === 'same' ? road : MATERIAL_LAYER[o.shoulder], pave: o.pavers && paveOf(o.pavers) } : null) });
const ON_MEDIAN: LookAsk = { mode: ASK.median, of: (o) => (o.median ? { layer: medianLayer(o.median), pave: o.pavers && paveOf(o.pavers) } : null) };

/** a surface piece by piece in the looks of the roads it lies along (`ask`), the city's own where none is set */
function drapeLook(c: Ctx, rings: Float64Array[], s: Solid, layer: number, lift: number, alongEdges: boolean, ask: LookAsk): void {
  const [cx, cy] = ringCentre(rings[0]), [pattern, scheme, tone] = paverStyle(cx, cy), whole = alongEdges ? NaN : principalAngle(rings[0]);
  stageRings(rings);
  s.append(roadKernel().lay_looks(c.m.k, c.looks!.kernel, ask.mode, c.looks!.rows(ask.of), layer, lift, pattern, scheme, tone, whole, layFlags(c), s.nv));
}

/** a surface in its layer: block paving with its design, anything else plain */
function drapeSurface(c: Ctx, rings: Float64Array[], s: Solid, layer: number, lift: number, alongEdges: boolean, look?: PaveLook, ask?: LookAsk): void {
  if (!look && ask && c.looks) drapeLook(c, rings, s, layer, lift, alongEdges, ask);
  else if (layer === L.pavers) drapePavers(c, rings, s, lift, alongEdges, look);
  else drapePolygon(c, rings, s, layer, lift, WHITE);
}

/**
 * Walk a polyline, visiting its vertices and every point where it crosses a terrain triangle edge.
 * cb gets the point, the unit left normal (mitred at vertices), the distance along and the exact terrain height.
 */
function walk(c: Ctx, pts: Float64Array, cb: (x: number, y: number, nx: number, ny: number, along: number, h: number) => void, along0 = 0): void {
  const n = pts.length / 2;
  let along = along0;
  const ts: number[] = [];
  for (let k = 0; k < n; k++) {
    const x = pts[2 * k], y = pts[2 * k + 1];
    const px = k > 0 ? pts[2 * k - 2] : x, py = k > 0 ? pts[2 * k - 1] : y;
    const qx = k < n - 1 ? pts[2 * k + 2] : x, qy = k < n - 1 ? pts[2 * k + 3] : y;
    let tx1 = x - px, ty1 = y - py, tx2 = qx - x, ty2 = qy - y;
    const l1 = Math.hypot(tx1, ty1), l2 = Math.hypot(tx2, ty2);
    if (l1 > 0) { tx1 /= l1; ty1 /= l1; }
    if (l2 > 0) { tx2 /= l2; ty2 /= l2; }
    if (k > 0 && l1 === 0) continue;     // duplicate vertex
    if (k > 0) {
      for (const t of lineSteps(c, px, py, x, y, ts)) {
        const ix = px + (x - px) * t, iy = py + (y - py) * t;
        cb(ix, iy, -ty1, tx1, along + l1 * t, H(c, ix, iy));
      }
      along += l1;
    }
    let tx = k === 0 ? tx2 : k === n - 1 || l2 === 0 ? tx1 : tx1 + tx2;
    let ty = k === 0 ? ty2 : k === n - 1 || l2 === 0 ? ty1 : ty1 + ty2;
    const tl = Math.hypot(tx, ty);
    if (tl < 1e-9) { tx = tx1; ty = ty1; } else { tx /= tl; ty /= tl; }
    let nx = -ty, ny = tx;
    if (k > 0 && k < n - 1 && l2 > 0) {
      const cosHalf = Math.max(0.5, nx * -ty1 + ny * tx1);
      nx /= cosHalf; ny /= cosHalf;
    }
    cb(x, y, nx, ny, along, H(c, x, y));
  }
}

function polyLength(pts: Float64Array): number {
  let total = 0;
  for (let i = 1; i < pts.length / 2; i++) total += Math.hypot(pts[2 * i] - pts[2 * i - 2], pts[2 * i + 1] - pts[2 * i - 1]);
  return total;
}

/** point and unit left normal at distance `d` along a polyline */
function at(pts: Float64Array, d: number): [number, number, number, number] | null {
  let acc = 0;
  for (let i = 1; i < pts.length / 2; i++) {
    const x0 = pts[2 * i - 2], y0 = pts[2 * i - 1], x1 = pts[2 * i], y1 = pts[2 * i + 1];
    const l = Math.hypot(x1 - x0, y1 - y0);
    if (acc + l >= d && l > 0) {
      const f = (d - acc) / l;
      return [x0 + (x1 - x0) * f, y0 + (y1 - y0) * f, -(y1 - y0) / l, (x1 - x0) / l];
    }
    acc += l;
  }
  return null;
}

/** sub-polyline between distances a and b */
function slice(pts: Float64Array, a: number, b: number): Float64Array {
  const out: number[] = [];
  let acc = 0;
  for (let i = 1; i < pts.length / 2; i++) {
    const x0 = pts[2 * i - 2], y0 = pts[2 * i - 1], x1 = pts[2 * i], y1 = pts[2 * i + 1];
    const l = Math.hypot(x1 - x0, y1 - y0);
    const s0 = acc, s1 = acc + l;
    acc = s1;
    if (s1 < a || s0 > b || l === 0) continue;
    const fa = Math.max(0, (a - s0) / l), fb = Math.min(1, (b - s0) / l);
    if (!out.length) out.push(x0 + (x1 - x0) * fa, y0 + (y1 - y0) * fa);
    out.push(x0 + (x1 - x0) * fb, y0 + (y1 - y0) * fb);
  }
  return new Float64Array(out);
}

// ------------------------------------------------------------------------------------------------ structure zones
/** Placed structures (src/roads/structures.ts) replace the pipeline's bridge decks under them: a deck no wider than
 *  the zone's maxWidth whose middle lies inside the zone is left out. Set by the page (gen.worker.ts 'zones'). */
let ZONES: (RoadZone & { bb: [number, number, number, number] })[] = [];
export function setRoadZones(zones: RoadZone[]): void {
  ZONES = zones.map((z) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of z.ring) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    return { ...z, bb: [x0, y0, x1, y1] };
  });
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

/** a deck left out: under a placed structure (not for the collision), or one of the old decks the bridges (src/bridges)
 *  replace wherever they are on: every deck on piers or on fill that no structure stands on (a bridge deleted in the
 *  editor is gone, none of the old decks coming back in its place: Kobina, 12 Nov 2026, "deleting a path doesn't delete
 *  the bridge") */
function deckOut(c: Ctx, k: number): boolean {
  const zoned = zonedOut(c, k);
  if (bridgesOn() && c.rd.brKind[k] <= 1 && !zoned) return true;
  return zoned && !COLLIDE;
}

function zonedOut(c: Ctx, k: number): boolean {
  if (!ZONES.length) return false;
  const rd = c.rd, n = rd.brLen[k], v0 = rd.brVert[k];
  if (n < 2) return false;
  const w = rd.brW[k] / 10;
  // the deck's middle by length
  let total = 0;
  for (let i = 1; i < n; i++) total += Math.hypot(rd.brVerts[(v0 + i) * 2] - rd.brVerts[(v0 + i - 1) * 2], rd.brVerts[(v0 + i) * 2 + 1] - rd.brVerts[(v0 + i - 1) * 2 + 1]) * c.q;
  let acc = 0, mx = c.ox + rd.brVerts[v0 * 2] * c.q, my = c.oy + rd.brVerts[v0 * 2 + 1] * c.q;
  for (let i = 1; i < n; i++) {
    const ax = c.ox + rd.brVerts[(v0 + i - 1) * 2] * c.q, ay = c.oy + rd.brVerts[(v0 + i - 1) * 2 + 1] * c.q;
    const bx = c.ox + rd.brVerts[(v0 + i) * 2] * c.q, by = c.oy + rd.brVerts[(v0 + i) * 2 + 1] * c.q;
    const l = Math.hypot(bx - ax, by - ay);
    if (acc + l >= total / 2 && l > 0) { const f = (total / 2 - acc) / l; mx = ax + (bx - ax) * f; my = ay + (by - ay) * f; break; }
    acc += l;
  }
  const inZone = (z: (typeof ZONES)[number], x: number, y: number) => {
    if (x < z.bb[0] || x > z.bb[2] || y < z.bb[1] || y > z.bb[3]) return false;
    let inside = false;
    const r = z.ring;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [xi, yi] = r[i], [xj, yj] = r[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  };
  for (const z of ZONES) {
    if (w > z.maxWidth) continue;
    if (inZone(z, mx, my)) return true;
    if (z.touch) for (let i = 0; i < n; i++) if (inZone(z, c.ox + rd.brVerts[(v0 + i) * 2] * c.q, c.oy + rd.brVerts[(v0 + i) * 2 + 1] * c.q)) return true;
  }
  return false;
}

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
  editsNear(c, round, [...fillAreas(fills), ...crossingTables(c)]);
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
    if (kind === 4) {
      // a median island between two carriageways: paved where it is narrow, planted where it is wide. Flat, in this
      // layer, so it is there from the air as well; the kerbs either side stand a little over it (and come down with
      // them at a dropped kerb)
      c.useDrop = true;
      drapeSurface(c, rings, solid, layer === L.pavers || ed?.mat !== undefined ? layer : L.turf, MEDIAN_Y, true, ed?.pave, ed?.mat === undefined ? ON_MEDIAN : undefined);
      c.useDrop = false;
      continue;
    }
    const worn = WEAR && (kind === 0 || kind === 3) && layer <= L.asphaltLight;        // asphalt: the shader draws its wear
    c.high = kind === 3;                            // a ring's surface over the cutting it bridges: level with the ring
    if (kind === 2 && c.looks && ed?.mat === undefined) drapeSurface(c, rings, solid, layer, SHOULDER_Y, false, ed?.pave, ON_SHOULDER(L.asphaltWorn));
    else if (layer === L.pavers) drapePavers(c, rings, solid, kind === 2 ? SHOULDER_Y : ROAD_Y, false, ed?.pave, ON_ROAD);
    else drapePolygon(c, rings, solid, layer, kind === 2 ? SHOULDER_Y : ROAD_Y, WHITE, worn && wear);
    c.high = false;
    if (kind !== 0 || layer === L.concreteClean) continue;
    const loose = layer === L.laterite || layer === L.gravel || layer === L.lateriteRough;
    // (the wear shader lays its own dust along a worn road's edges. The size byte: the road's own earth, 1 laterite,
    // 2 gravel, 3 rough laterite; 0 a paved road's sand)
    if (!worn) edgeDust(c, dec, rings, k, !loose ? 0 : layer === L.laterite ? 1 : layer === L.gravel ? 2 : 3, loose);
    if (layer === L.laterite) scatterBlobs(c, rings, dec, 1 / 420, k, false, true);
    if (loose || worn) continue;
    // patches, potholes and oil stains, scattered by area: worn and dusty asphalt mostly
    if (layer === L.asphaltWorn || layer === L.asphaltLight || layer === L.asphalt) {
      const density = layer === L.asphaltWorn ? 1 / 240 : layer === L.asphaltLight ? 1 / 380 : 1 / 2000;
      scatterBlobs(c, rings, dec, density, k, layer === L.asphalt);
    }
  }
  c.useCut = false;
  // ---- the road laid out to the kerbs moved back from it, in the carriageway's own layer and wear
  for (const f of fills) {
    if (!f.out) continue;
    const worn = WEAR && f.layer <= L.asphaltLight;
    if (f.layer === L.pavers) drapePavers(c, f.rings, solid, ROAD_Y, false);
    else drapePolygon(c, f.rings, solid, f.layer, ROAD_Y, WHITE, worn && wear);
  }
  // ---- the flat surfaces drawn in the editor (kept in this block): at the roads' level where they cut the city's
  // away, a little over it where they are kept over it
  for (const a of added) {
    const rings = ringsFrom(clipRings(a.rings, c.bounds));
    if (!rings.length) continue;
    // (one merged from the city's medians or shoulders lies at their height, a median of turf unless made otherwise)
    if (a.sk === 4) { c.useDrop = true; drapeSurface(c, rings, solid, a.mat, MEDIAN_Y, true, a.pave); c.useDrop = false; }
    else drapeSurface(c, rings, solid, a.mat, a.sk === 2 ? SHOULDER_Y : a.keep ? ROAD_Y + 0.008 : ROAD_Y, false, a.pave);
  }

  // ---- markings and ruts (a marking as the editor left it: taken out, moved, reshaped or repainted: cityMarking)
  const mEd = edits?.markings?.edits;
  // (the lines along the road stop at a speed ramp: laid at the road's level, they showed through the table; a stop
  // line or a zebra on one is painted on it, as it is kept)
  const rampBoxes = s.line.count ? rampBoxesNear(p, s, centre, chunk, c.q, edits?.furniture, []) : [];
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
    // paint wear varies per line, from freshly repainted to almost gone
    const fade = Math.round(255 * (0.3 + 0.7 * rand01(hash32((k + c.seed) >>> 0), 7)));
    const across = dk === DK.stop || dk === DK.zebra;
    const parts = !across ? offRamps(pts, rampBoxes) : null;
    // (the paint as the look set on its road has it: how worn, a centre line white or yellow, the ruts or none)
    const inLook = (q: Float64Array, from: number, seed: number): void => {
      const runs = c.looks && !across ? c.looks.runs(q, ASK.along) : null;
      if (!runs) {
        const o = across ? c.looks?.at((q[0] + q[q.length - 2]) / 2, (q[1] + q[q.length - 1]) / 2, ASK.on) : null;
        ribbonDecal(c, dec, q, w / 2, dk, dk === DK.rut ? 255 : o?.paint !== undefined ? paintFade(o.paint) : fade, 0, seed, from);
        return;
      }
      for (const r of runs) {
        if (dk === DK.rut && r.look?.ruts === false) continue;
        const yellow = (dk === DK.dash || dk === DK.solid) && r.look?.lines === 'class';
        ribbonDecal(c, dec, slice(q, r.a, r.b), w / 2, dk, dk === DK.rut ? 255 : r.look?.paint !== undefined ? paintFade(r.look.paint) : fade, yellow ? 1 : 0, seed, from + r.a);
      }
    };
    if (!parts) { inLook(pts, 0, paintSeed(pts[0], pts[1])); continue; }
    const sd = paintSeed(pts[0], pts[1]);
    for (const q of parts) inLook(q.pts, q.along0, sd);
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
    // (a drawn kerb in parts: the grates along each part, none over its gaps)
    const runs = add?.gaps?.length ? runsOf(add.pts.length, add.gaps) : null;
    for (let r = 0; r < (runs?.length ?? 1); r++) {
      const pts = add ? Float64Array.from((runs ? add.pts.slice(runs[r][0], runs[r][1] + 1) : add.pts).flat()) : kerb ? kerbLineOf(c, k, kerbs?.edits?.[j]) : lineOf(c, k);
      if (!pts) continue;
      stage(pts);
      dec.append(roadKernel().grates(c.m.k, pts.length / 2, kerb, !!add, kerb ? GRATE_L / 2 : 0.36, kerb ? GRATE_W / 2 : 0.36,
        looksIn(c), c.looks?.row(kerb ? GRATED : COVERED) ?? NONE, dec.nv, !!dec.lift));
    }
  }

  // ---- bridge decks: resolved against each other, then built
  // (where the raised parts start in the surface's triangles: the near plane's tops read them alone, src/gen/tops.ts)
  const raisedFrom = solid.i.n;
  const decks: Deck[] = [];
  const railUp: number[] = [];
  for (let k = s.bridge.first; k < s.bridge.first + s.bridge.count; k++) {
    if (rd.brKind[k] >= 3) { railUp.push(k); continue; }
    if (deckOut(c, k)) continue;
    const d = deckOf(c, k);
    if (d) decks.push(d);
  }
  resolveDecks(decks);
  const env = deckEnv(c, (x, y) => otherRoadAt(x, y, -1));
  let up: Solid | null = null;
  for (const d of decks) {
    const pts = new Float64Array(2 * d.x.length);
    for (let i = 0; i < d.x.length; i++) { pts[2 * i] = d.x[i]; pts[2 * i + 1] = d.y[i]; }
    buildDeck(env, overDrain(pts, d.hw) ? (up ??= new Solid()) : solid, dec, d);
  }
  // (the expansion joints over every deck's paint: a ramp's lines running onto a wider deck stop at its joint)
  for (const d of decks) deckJoints(env, dec, d);
  // ---- the bridges (src/bridges): this chunk's part of each, in place of the decks they replace
  const benv = bridgeEnv(c, t, (x, y) => otherRoadAt(x, y, -1));
  const conc = CONCRETE ? new ConcSolid(benv.ground) : null;
  buildBridges(box, benv, solid, () => (up ??= new Solid()), dec, which, conc);
  // ---- a railway up on its bridge and banks (pipeline railbridges.py): the structure and its ballast
  for (const k of railUp) {
    if (rd.brKind[k] === 3) railSpan(c, env, solid, dec, k);
    else railBank(c, solid, k);
  }
  const raisedTo = solid.i.n;

  // ---- rail ballast: a trapezoid bank of crushed stone (carried on to the crossings' tables it stops short of)
  for (let k = s.line.first; k < s.line.first + s.line.count; k++) {
    if (rd.lnKind[k] === LK.rail) ballastOn(c, solid, toTables(c, lineOf(c, k)), null, rd.lnW[k] / 100 || 1.067);
  }

  return { surface: solid.out(), up: up?.out() ?? null, decals: dec.out(), bed: c.bed, genMs: performance.now() - t0, conc: conc?.out() ?? null,
    raised: [raisedFrom, raisedTo] };
}

/** laterite dust blown onto the edges of paved roads (dusty edges everywhere in the reference pass), and an earth
 *  road's loose earth spilt out over the ground beside it, starting inside the road.
 *  (3 to 5 Dec 2026, with Quality.groundDetail, a paved road's free edges also carried a verge of the ground's earth over
 *  them, both ways. Kobina, 5 Dec: "the new dirt in road corners is crap. pls take me back to what was there before
 *  because it no longer looks like sand and the dirt there can't be customised by hand": taken out, the paved roads'
 *  sand as it was) */
function edgeDust(c: Ctx, dec: Decals, rings: Float64Array[], k: number, earth: number, spill: boolean): void {
  stageRings(rings);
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

/** lane arrow, tail to tip along the line: type 1 straight, 2 left, 3 right, 4 straight and left, 5 straight and right,
 *  6 left and right (drawn by the decal shader, src/render/roadMaterial.ts); v = +1 is the left of travel */
function arrowDecal(c: Ctx, dec: Decals, pts: Float64Array, type: number, k: number, fade?: number): void {
  // (the shader draws in metres on this quad: roadMaterial.ts)
  arrowQuad(c, dec, pts, type, type === 1 ? 0.45 : 1.1, fade ?? Math.round(255 * (0.4 + 0.6 * rand01(hash32((k + c.seed) >>> 0), 5))));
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

/** a ribbon of paint along `pts`, `hw` m either side (w -1 on its left, +1 on its right), u metres along from `along0`
 *  (a line built in parts, one a chunk, keeps its dashes' rhythm); `size` and `seed` the decal's bytes (seed -1: from
 *  its first point) */
function ribbonDecal(c: Ctx, dec: Decals, pts: Float64Array, hw: number, kind: number, fade: number, size = 0, seed = -1, along0 = 0): void {
  stage(pts);
  dec.append(roadKernel().ribbon(c.m.k, pts.length / 2, hw, kind, fade, size, seed >= 0 ? seed : paintSeed(pts[0], pts[1]), along0, dec.nv, !!dec.lift));
}

// ---- road markings as the editor left them (src/gen/markings.ts; Kobina, 3 Dec 2026: "I also can't quite edit road
// markings"): a city line taken out, moved, reshaped or repainted (world.json blocks[k].markings.edits, by its index
// among the block's road lines), and the markings drawn in the editor (`added`), each chunk laying its part of them
/** a marking's paint: its style, colour, width (m), fade byte, custom dashes' lengths, an arrow's type, its seed byte */
interface MarkLook { style: MarkStyle; colour: number; width: number; fade: number; dash?: number; gap?: number; arrow: number; seed: number }
const lookOf = (style: MarkStyle, m: { colour?: number; width?: number; dash?: number; gap?: number }, own: MarkStyle | null, cityW: number, arrow: number,
  fade: number, seed: number): MarkLook => ({ style, colour: m.colour ?? 0, width: markWidth(style, m.width, own, cityW, arrow), fade, dash: m.dash, gap: m.gap, arrow, seed });

/** a line of paint along `pts` in its look (an arrow from its first point to its last) */
function markingDecal(c: Ctx, dec: Decals, pts: Float64Array, m: MarkLook, along0: number): void {
  if (m.style === 'arrow') { arrowQuad(c, dec, pts, sizeByte('arrow', 0, 0, undefined, m.arrow), m.width / 2, m.fade); return; }
  // (custom dashes: the gap in the seed byte, the shader then takes the paint's wear pattern from where it is)
  ribbonDecal(c, dec, pts, m.width / 2, decalOf(m.style), m.fade, sizeByte(m.style, m.colour, m.width, m.dash, m.arrow),
    m.style === 'customDash' ? gapUnits(m.gap) : m.seed, along0);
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
    const ring: [number, number][] = [];
    for (let i = 0; i < pts.length; i += 2) ring.push([pts[i], pts[i + 1]]);
    if (ring.length >= 3) hatchArea(c, dec, ring, look);
    return;
  }
  markingDecal(c, dec, pts, look, 0);
}

/** a marking drawn in the editor: its part in this chunk (an arrow whole, in the chunk of its middle) */
function drawnMarking(c: Ctx, dec: Decals, a: MarkingLine): void {
  const look = lookOf(a.style, a, null, 0, a.arrow ?? 1, fadeOfWear(a.wear ?? 0), paintSeed(a.pts[0][0], a.pts[0][1]));
  if (a.style === 'hatch') { if (a.pts.length >= 3) hatchArea(c, dec, a.pts, look); return; }
  if (a.style === 'arrow') {
    const p0 = a.pts[0], p1 = a.pts[a.pts.length - 1], mx = (p0[0] + p1[0]) / 2, my = (p0[1] + p1[1]) / 2, [x0, y0, x1, y1] = c.bounds;
    if (mx >= x0 && mx < x1 && my >= y0 && my < y1) markingDecal(c, dec, Float64Array.of(p0[0], p0[1], p1[0], p1[1]), look, 0);
    return;
  }
  const closed = a.closed === true && a.pts.length >= 3;
  for (const p of clipLine(closed ? [...a.pts, a.pts[0]] : a.pts, c.bounds, closed ? null : a.gaps)) markingDecal(c, dec, Float64Array.from(p.pts.flat()), look, p.along0);
}

/** a hatched area (decal kind 20): its part in this chunk draped on the ground, u along the whole area's main axis and w
 *  across it, metres about its middle (so each chunk's part carries on the stripes of the next), and an edge line round
 *  it (kind 4, 0.15 m) */
function hatchArea(c: Ctx, dec: Decals, ring: readonly [number, number][], m: MarkLook): void {
  const whole = Float64Array.from(ring.flat());
  const ang = principalAngle(whole), ux = Math.cos(ang), uy = Math.sin(ang), [mx, my] = ringCentre(whole);
  const size = sizeByte('hatch', m.colour, m.width, undefined, 1);
  const rings = ringsFrom(clipRings([ring], c.bounds));
  if (rings.length) {
    // (in pieces small enough to lie on the ground as drawn, as a surface is)
    stageRings(rings);
    dec.append(roadKernel().hatch(c.m.k, mx, my, ux, uy, MDK.hatch, m.fade, m.seed, size, dec.nv, !!dec.lift));
  }
  for (const p of clipLine([...ring, ring[0]], c.bounds)) ribbonDecal(c, dec, Float64Array.from(p.pts.flat()), 0.075, MDK.edge, m.fade, m.colour & 3, m.seed, p.along0);
}

/** patches, potholes, oil stains or puddles scattered over a surface by area (wasm/accra-gen/src/roads/deco.rs scatter) */
function scatterBlobs(c: Ctx, rings: Float64Array[], dec: Decals, density: number, polyIndex: number, fresh: boolean, puddles = false): void {
  stageRings(rings);
  dec.append(roadKernel().scatter(c.m.k, density, (c.seed ^ Math.imul(polyIndex, 0x9e3779b1)) >>> 0, fresh, puddles, looksIn(c), c.looks?.row(WEAROF) ?? NONE, dec.nv, !!dec.lift));
}

// ------------------------------------------------------------------------------------------------ decks
/** a bridge record from the pack as a deck (src/gen/deck.ts builds it) */
function deckOf(c: Ctx, k: number): Deck | null {
  const rd = c.rd;
  const n0 = rd.brLen[k], v0 = rd.brVert[k];
  if (n0 < 2) return null;
  const x: number[] = [], y: number[] = [], z: number[] = [], fl: number[] = [];
  for (let i = 0; i < n0; i++) {
    const px = c.ox + rd.brVerts[(v0 + i) * 2] * c.q, py = c.oy + rd.brVerts[(v0 + i) * 2 + 1] * c.q;
    // the pipeline sets decks on this same ground (pipeline drape.py): its heights are used as they are, absolute, so
    // between two points the deck runs straight, as the lanes on it do (traffic.bin), instead of following every dip
    // of the ground under it (a stream's carved bed, a cutting); it meets the ground roads (lifted ROAD_Y) a couple of
    // centimetres above them where it comes down (makeDeck keeps it there)
    x.push(px); y.push(py); z.push(rd.brZ[v0 + i] - DECK_DROP); fl.push(rd.brF[v0 + i]);
  }
  return makeDeck({ k, W: rd.brW[k] / 10, span: rd.brKind[k] === 0, bare: rd.brKind[k] === 2, layer: rd.brMat[k], lanes: rd.brLanes[k] & 127,
    oneway: (rd.brLanes[k] & 128) !== 0, x, y, z, fl }, deckEnv(c, () => false));
}

function deckEnv(c: Ctx, inRoad: (x: number, y: number) => boolean): DeckEnv {
  return { ground: (x, y) => H(c, x, y), inRoad, cut: (x, y) => onBorder(c, x, y, x, y) };
}

// ------------------------------------------------------------------------------------------------ railway bridges
// A railway up on a bridge laid by hand (pipeline railbridges.py, from Street View): the span is a single-track deck
// (src/gen/deck.ts, `track`), each bank a formation on earth slopes, stone-pitched by the abutment, which closes the
// bank's end under the span with a concrete face. The ballast is laid on both here, the sleepers and rails in the detail.
const BANK = { slope: 1.5, toeMax: 30, bury: 0.3, pitch: 14, wallW: 0.9, wallUp: 0.15, wallD: 0.45, flat: 0.06 };
const BANK_TOP: Rgb = [196, 170, 150], PITCH_COL: Rgb = [255, 255, 255], WALL: Rgb = [178, 174, 166];
/** the paint at an abutment's foot, bottom up: green to 1.2 m, gold to 2 m, red to 2.8 m (metres over the ground) */
const FLAG_BANDS: [number, Rgb][] = [[1.2, [70, 140, 92]], [2.0, [236, 196, 70]], [2.8, [196, 70, 58]]];

/** a railway record's line and its formation over the rendered terrain at each vertex (the pipeline's heights are
 *  over its bilinear DTM), absolute; and its vertex flags */
function railOf(c: Ctx, k: number): { pts: Float64Array; z: Float64Array; e: Float64Array; fl: Uint8Array } | null {
  const rd = c.rd, n = rd.brLen[k], v0 = rd.brVert[k];
  if (n < 2) return null;
  const pts = new Float64Array(n * 2), z = new Float64Array(n), e = new Float64Array(n), fl = new Uint8Array(n);
  const span = rd.brKind[k] === 3;
  for (let i = 0; i < n; i++) {
    const x = c.ox + rd.brVerts[(v0 + i) * 2] * c.q, y = c.oy + rd.brVerts[(v0 + i) * 2 + 1] * c.q;
    pts[2 * i] = x; pts[2 * i + 1] = y;
    // (a span as makeDeck lays it; a bank meets the ground where it comes down, a road's height over it before that)
    e[i] = Math.max(0, rd.brZ[v0 + i] - c.t.heightAt(x, y));
    z[i] = H(c, x, y) + (span ? Math.max(ROAD_Y + 0.02, e[i]) : e[i] < BANK.flat ? e[i] : Math.max(ROAD_Y, e[i]));
    fl[i] = rd.brF[v0 + i];
  }
  return { pts, z, e, fl };
}

/** height at distance d along a polyline, from heights at its vertices */
function heightsAlong(pts: Float64Array, zs: Float64Array): (d: number) => number {
  const n = pts.length / 2, cum = new Float64Array(n);
  for (let i = 1; i < n; i++) cum[i] = cum[i - 1] + Math.hypot(pts[2 * i] - pts[2 * i - 2], pts[2 * i + 1] - pts[2 * i - 1]);
  return (d: number) => {
    if (d <= 0) return zs[0];
    if (d >= cum[n - 1]) return zs[n - 1];
    let i = 1;
    while (cum[i] < d) i++;
    const f = (d - cum[i - 1]) / Math.max(1e-9, cum[i] - cum[i - 1]);
    return zs[i - 1] + (zs[i] - zs[i - 1]) * f;
  };
}

/** a quad of map points, wound to face (fx, fy, fz) (the solid material draws front faces only) */
function quadFacing(s: Solid, P: number[][], layer: number, col: Rgb, fx: number, fy: number, fz: number): void {
  const [a, b, d] = [P[0], P[1], P[3]];
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
  const front = (uy * vz - uz * vy) * fx + (uz * vx - ux * vz) * fy + (ux * vy - uy * vx) * fz >= 0;
  const id = P.map((p) => s.v(p[0], p[1], p[2], layer, col));
  if (front) s.quad(id[0], id[1], id[2], id[3]); else s.quad(id[0], id[3], id[2], id[1]);
}

/** the ballast: crushed stone (Kobina, 30 Oct 2026: "brown sand ballast instead of gravel"), the cribs between the
 *  sleepers filled to 3 cm under their tops, a shoulder 0.35 m past their ends, then 1:1.5 down to a foot 4.2 m wide;
 *  on the formation `zAt(along)`, or on the ground (null: the crest level with the ground at the line, each foot on the
 *  ground where it stands, a few centimetres into it) */
// (top since 10 Dec 2026 by the gauge, was 0.33 for both: the new line's concrete sleepers stand 1.6 to 2.8 cm proud
// of it, n08; the old line's steel and hardwood ones, straight under the rail's foot, 3 cm, c03; src/rail/track.ts)
const BALLAST = { top: 0.30, topCape: 0.345, crest: 1.6, foot: 2.1 };
function ballastOn(c: Ctx, solid: Solid, pts: Float64Array, zAt: ((d: number) => number) | null, gauge: number): void {
  const { crest, foot } = BALLAST, top = gauge < 1.3 ? BALLAST.topCape : BALLAST.top;
  if (!zAt) pts = nearDrops(pts);
  let prev: number[] | null = null;
  walk(c, pts, (x, y, nx, ny, a, g) => {
    // (on the ground, the track comes down to the road at a sunk level crossing: src/rail/crossings.ts dropAt. The bank
    // goes into the ground with it, but its top is held at the ground, a strip of stones the rails' heads stand out of
    // (by 1.2 cm by the road, 2 cm or more beyond), until the bank comes up out of the ground again: not a wedge of it,
    // nor rails on bare earth. Not under the crossing's own panel, 6 mm over it)
    const dr = !zAt && CROSSINGS ? CROSSINGS.dropAt(x, y) : 0, h = zAt ? zAt(a) : g - dr;
    let zt = h + top;
    if (dr > 0 && CROSSINGS!.liftAt(x, y) === 0) {
      const hold = Math.min(g + 0.02, h + RAIL_TOP - 0.012);
      if (hold >= g) zt = Math.max(zt, hold);
    }
    const fl = zAt ? h + 0.01 : Math.min(H(c, x + nx * foot, y + ny * foot) - 0.03, zt - 0.05);
    const fr = zAt ? h + 0.01 : Math.min(H(c, x - nx * foot, y - ny * foot) - 0.03, zt - 0.05);
    const cur = [solid.v(x + nx * foot, y + ny * foot, fl, L.ballast), solid.v(x + nx * crest, y + ny * crest, zt, L.ballast),
      solid.v(x - nx * crest, y - ny * crest, zt, L.ballast), solid.v(x - nx * foot, y - ny * foot, fr, L.ballast)];
    if (prev) { solid.quad(prev[0], prev[1], cur[1], cur[0]); solid.quad(prev[1], prev[2], cur[2], cur[1]); solid.quad(prev[2], prev[3], cur[3], cur[2]); }
    prev = cur;
  });
}

/** a rail line's points with more of them where the track comes down to a sunk level crossing (every 2 m there), so the
 *  ballast and Low's rails follow its descent (src/rail/crossings.ts dropAt) as the modelled track does, not a line
 *  between points metres apart; the line as it is elsewhere */
function nearDrops(pts: Float64Array): Float64Array {
  const X = CROSSINGS;
  if (!X) return pts;
  const n = pts.length / 2;
  let out: number[] | null = null;
  for (let k = 0; k < n - 1; k++) {
    const ax = pts[2 * k], ay = pts[2 * k + 1], bx = pts[2 * k + 2], by = pts[2 * k + 3], len = Math.hypot(bx - ax, by - ay);
    // (does the segment come near one: its points every 8 m looked at; the descent is 20 m long each side)
    let near = false;
    const m8 = Math.max(1, Math.ceil(len / 8));
    for (let q = 0; q <= m8 && !near; q++) near = X.dropAt(ax + ((bx - ax) * q) / m8, ay + ((by - ay) * q) / m8) > 0;
    if (near && len > 2.5) {
      out ??= Array.from(pts.subarray(0, 2 * k + 2));
      const m = Math.ceil(len / 2);
      for (let q = 1; q < m; q++) out.push(ax + ((bx - ax) * q) / m, ay + ((by - ay) * q) / m);
    }
    if (out) out.push(bx, by);
  }
  return out ? new Float64Array(out) : pts;
}

/** a railway's span: the deck builder's single-track deck (parapet railings, a pier clear of the roads under it), its
 *  ballast on top */
function railSpan(c: Ctx, env: DeckEnv, solid: Solid, dec: Decals, k: number): void {
  const r = railOf(c, k);
  if (!r) return;
  const x: number[] = [], y: number[] = [], e: number[] = [];
  for (let i = 0; i < r.e.length; i++) { x.push(r.pts[2 * i]); y.push(r.pts[2 * i + 1]); e.push(r.z[i] - H(c, r.pts[2 * i], r.pts[2 * i + 1])); }
  const d = makeDeck({ k, W: c.rd.brW[k] / 10, span: true, track: true, layer: L.ballast, lanes: 0, oneway: false, x, y, e }, env);
  if (!d) return;
  buildDeck({ ...env, edge: 'rail' }, solid, dec, d);
  ballastOn(c, solid, r.pts, heightsAlong(r.pts, r.z), c.rd.brLanes[k] / 100 || 1.067);
}

/** a railway's bank: the formation (laterite, the ballast on it), the slopes down to the ground either side at 1:1.5
 *  (stone-pitched near the abutment, grass beyond) and, at the abutment, a concrete face over the bank's whole end */
function railBank(c: Ctx, solid: Solid, k: number): void {
  const r = railOf(c, k);
  if (!r) return;
  const n = r.e.length, hb = c.rd.brW[k] / 20;
  const cum = new Float64Array(n);
  for (let i = 1; i < n; i++) cum[i] = cum[i - 1] + Math.hypot(r.pts[2 * i] - r.pts[2 * i - 2], r.pts[2 * i + 1] - r.pts[2 * i - 1]);
  const total = cum[n - 1];
  const abut0 = (r.fl[0] & 4) !== 0, abut1 = (r.fl[n - 1] & 4) !== 0;
  // per vertex: centre, unit left normal (mitred), the toes either side
  const sec: { x: number; y: number; z: number; nx: number; ny: number; up: boolean; o: [number, number]; g: [number, number] }[] = [];
  for (let i = 0; i < n; i++) {
    const x = r.pts[2 * i], y = r.pts[2 * i + 1];
    const p = Math.max(0, i - 1), q = Math.min(n - 1, i + 1);
    let tx = r.pts[2 * q] - r.pts[2 * p], ty = r.pts[2 * q + 1] - r.pts[2 * p + 1];
    const tl = Math.hypot(tx, ty) || 1;
    tx /= tl; ty /= tl;
    const nx = -ty, ny = tx, z = r.z[i];
    const o: [number, number] = [hb, hb], g: [number, number] = [0, 0];
    for (const [j, sd] of [[0, 1], [1, -1]] as const) {
      // out to where the slope meets the ground (twice: the ground at the first guess's toe)
      let off = hb + BANK.slope * Math.max(0, z - H(c, x + nx * sd * hb, y + ny * sd * hb));
      for (let it = 0; it < 2; it++) off = Math.min(hb + BANK.toeMax, hb + BANK.slope * Math.max(0, z - H(c, x + nx * sd * off, y + ny * sd * off)));
      o[j] = off; g[j] = H(c, x + nx * sd * off, y + ny * sd * off);
    }
    sec.push({ x, y, z, nx, ny, up: r.e[i] >= BANK.flat, o, g });
  }
  const pitched = (i: number) => (abut0 && cum[i] < BANK.pitch) || (abut1 && total - cum[i] < BANK.pitch);
  const P = (i: number, off: number, h: number) => [sec[i].x + sec[i].nx * off, sec[i].y + sec[i].ny * off, h];
  for (let i = 1; i < n; i++) {
    const a = sec[i - 1], b = sec[i];
    if (!a.up && !b.up) continue;                   // (where it has come down, the ballast alone, on the ground)
    // the formation's top, facing up
    quadFacing(solid, [P(i - 1, hb, a.z), P(i - 1, -hb, a.z), P(i, -hb, b.z), P(i, hb, b.z)], L.laterite, BANK_TOP, 0, 0, 1);
    // the slopes, facing out and up
    const layer = pitched(i - 1) || pitched(i) ? L.pitch : L.turf;
    for (const [j, sd] of [[0, 1], [1, -1]] as const) {
      const fx = (a.nx + b.nx) * sd, fy = (a.ny + b.ny) * sd;
      quadFacing(solid, [P(i - 1, sd * hb, a.z), P(i, sd * hb, b.z), P(i, sd * b.o[j], b.g[j] - BANK.bury), P(i - 1, sd * a.o[j], a.g[j] - BANK.bury)],
        layer, PITCH_COL, fx, fy, 1);
    }
  }
  // the abutments: a concrete wall across the bank's end, its foot painted in the flag's bands (Street View, Liberation
  // Road), and beyond its sides the slopes turning to spill towards the road as stone-pitched cones, as far as the
  // room in front of it allows (pipeline railbridges.py, flag bits 4-7), a concrete wing closing each cone's inner side
  for (const [i, nb, on] of [[0, 1, abut0], [n - 1, n - 2, abut1]] as const) {
    if (!on) continue;
    const a = sec[i];
    // out of the bank, towards the span
    let ux = a.x - sec[nb].x, uy = a.y - sec[nb].y;
    const ul = Math.hypot(ux, uy) || 1;
    ux /= ul; uy /= ul;
    const room = ((r.fl[i] >> 4) & 15) * 0.5, ww = hb + BANK.wallW, top = a.z + BANK.wallUp;
    const at = (off: number, du: number, h: number) => [a.x + a.nx * off + ux * du, a.y + a.ny * off + uy * du, h];
    const g = (p: number[]) => H(c, p[0], p[1]) - BANK.bury;
    // the wall's face, in bands up from the ground at its two ends
    const gl = H(c, a.x + a.nx * ww, a.y + a.ny * ww), gr = H(c, a.x - a.nx * ww, a.y - a.ny * ww);
    let h0l = gl - BANK.bury, h0r = gr - BANK.bury;
    for (const [up, col] of FLAG_BANDS) {
      const h1l = Math.min(top, gl + up), h1r = Math.min(top, gr + up);
      if (h1l > h0l && h1r > h0r) quadFacing(solid, [at(ww, 0, h0l), at(ww, 0, h1l), at(-ww, 0, h1r), at(-ww, 0, h0r)], L.concreteOld, col, ux, uy, 0);
      h0l = Math.max(h0l, h1l); h0r = Math.max(h0r, h1r);
    }
    if (top > h0l || top > h0r) quadFacing(solid, [at(ww, 0, h0l), at(ww, 0, top), at(-ww, 0, top), at(-ww, 0, h0r)], L.concreteOld, WALL, ux, uy, 0);
    quadFacing(solid, [at(ww, 0, top), at(-ww, 0, top), at(-ww, -BANK.wallD, top), at(ww, -BANK.wallD, top)], L.concreteOld, WALL, 0, 0, 1);
    for (const [j, sd] of [[0, 1], [1, -1]] as const) {
      const O = a.o[j], gt = a.g[j] - BANK.bury;
      // the slope's end at the bank's last section: from its edge (hb, z) to its toe (O, gt)
      const zs = (off: number) => (O - hb < 1e-3 ? a.z : a.z + ((off - hb) / (O - hb)) * (gt - a.z));
      // the wall's side above that slope
      const zw = Math.max(zs(ww), gt);
      quadFacing(solid, [at(sd * ww, 0, top), at(sd * ww, 0, zw), at(sd * ww, -BANK.wallD, zw), at(sd * ww, -BANK.wallD, top)], L.concreteOld, WALL, a.nx * sd, a.ny * sd, 0);
      if (O <= ww + 0.05) continue;
      // the cone: strips from the wall out to the toe, each spilling forward by its height over the ground at 1:1.5
      const K = 4;
      let prevT: number[] | null = null, prevF: number[] | null = null;
      for (let q = 0; q <= K; q++) {
        const off = ww + ((O - ww) * q) / K;
        const T = at(sd * off, 0, Math.max(zs(off), gt));
        const f = Math.min(room, BANK.slope * Math.max(0, T[2] - H(c, T[0], T[1])));
        const F = at(sd * off, f, 0);
        F[2] = g(F);
        if (q === 0 && f > 0.05) {
          // the wing: the cone's inner side, from the wall's corner to the cone's foot
          const C = at(sd * ww, 0, gl * (sd > 0 ? 1 : 0) + gr * (sd > 0 ? 0 : 1) - BANK.bury);
          quadFacing(solid, [T, F, C, C], L.concreteOld, WALL, -a.nx * sd, -a.ny * sd, 0);
        }
        if (prevT && prevF) quadFacing(solid, [prevT, T, F, prevF], L.pitch, PITCH_COL, ux, uy, 0.8);
        prevT = T; prevF = F;
      }
    }
  }
  ballastOn(c, solid, r.pts, heightsAlong(r.pts, r.z), c.rd.brLanes[k] / 100 || 1.067);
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
  editsNear(c, round, [...fillAreas(fills), ...crossingAreas(c)]);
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
  /** the side faces of a raised surface's rings (the kernel's `faces`) */
  const faces = (rings: Float64Array[], lift: number, cut: boolean) => {
    begin();
    stageRings(rings);
    roadKernel().faces(c.m.k, lift, cut);
    take();
  };
  for (let k = s.surf.first; k < s.surf.first + s.surf.count; k++) {
    if (rd.rsKind[k] !== 1) continue;
    const ed = sEd?.[k - s.surf.first], sf = surfOf(c, k, ed);
    if (!sf) continue;
    // every raised sidewalk is block paving (the pipeline's concrete ones read as plain slabs; Kobina, 8 Oct), unless
    // the editor made it of something else
    c.useCut = c.useDrop = true;
    drapeSurface(c, sf.rings, solid, ed?.mat ?? L.pavers, SIDEWALK_Y, true, ed?.pave, ed?.mat === undefined ? ON_WALK : undefined);
    c.useCut = c.useDrop = false;
    faces(sf.rings, SIDEWALK_Y, true);
  }
  // ---- a raised pavement carried forward to a kerb moved into the road (kerbFills)
  for (const f of fills) {
    if (f.out || !f.raised) continue;
    c.useDrop = true;
    drapeSurface(c, f.rings, solid, f.layer, SIDEWALK_Y, true);
    c.useDrop = false;
    faces(f.rings, SIDEWALK_Y, false);
  }
  // ---- the raised surfaces drawn in the editor (kept in this block): pavements a kerb's height up, faced all round
  for (const a of edits?.surfaces?.added ?? []) {
    if (a.hidden || !a.raised) continue;
    // (its part in this chunk: the edges cut at the chunk's own are left unfaced, as the city's are)
    const rings = ringsFrom(clipRings(a.rings, c.bounds));
    if (!rings.length) continue;
    c.useDrop = true;
    drapeSurface(c, rings, solid, a.mat, SIDEWALK_Y, true, a.pave);
    c.useDrop = false;
    faces(rings, SIDEWALK_Y, false);
  }

  // ---- kerbs (carriageway on the left of the line): road face, top, back. About one kerb line in five is painted in
  // 1 m blocks, black-and-yellow or black-and-white (roundabouts, medians and junctions in the reference pass).
  // With road wear: precast half-battered kerbstones; `inlets`, Kobina's drain holes in them (10 Dec 2026), metres along.
  // (`along0`, `caps`: where on its whole line a part starts, and which of its ends are the kerb's own; detail.rs `kerb`)
  let style = KERB_STYLE.battered;
  begin();
  const YELLOW: Rgb = [236, 188, 36], PAINT_WHITE: Rgb = [236, 236, 230];
  const kerbAlong = (pts0: Float64Array, paint: Rgb | null, along0 = 0, caps = 3, inlets?: readonly number[] | null) => {
    // (broken either side of a railway crossing's track, its ends capped: the crossing's panel runs through, and the
    // train; until 10 Dec the kerb ran on over the rails, 15 cm proud of them)
    const clear = clearOfRails(pts0, KERB_W);
    if (clear) {
      const total = polyLength(pts0);
      for (let i = 0; i < clear.length; i += 2) {
        const f = clear[i], t = clear[i + 1];
        kerbAlong(slice(pts0, f, t), paint, along0 + f, (f > 1e-6 ? 1 : caps & 1) | (t < total - 1e-6 ? 2 : caps & 2),
          inlets?.map((d) => d - f).filter((d) => d > -INLET_W && d < t - f + INLET_W));
      }
      return;
    }
    stage(pts0);
    roadKernel().kerb(c.m.k, pts0.length / 2, paint ? 0x1000000 | paint[0] << 16 | paint[1] << 8 | paint[2] : 0, along0, caps, style, inlets?.length ? Float64Array.from(inlets) : NONE);
  };
  // (the editor's paint: 0 bare, 1 black and yellow, 2 black and white)
  const LOOK_PAINT: Record<CurbPaint, Rgb | null> = { none: null, yellow: YELLOW, white: PAINT_WHITE };
  const paintOf = (k: number) => (k === 1 ? YELLOW : k === 2 ? PAINT_WHITE : null);
  for (let k = s.line.first; k < s.line.first + s.line.count; k++) {
    const kind = rd.lnKind[k];
    if (kind !== LK.kerb && kind !== LK.kerbPainted) continue;
    // (as the editor left it: taken out, moved, reshaped or painted)
    const ed = edits?.kerbs?.edits?.[k - s.line.first];
    const pts = kerbLineOf(c, k, ed);
    if (!pts) continue;
    const orig = ed?.pts ? lineOf(c, k) : pts;
    const hk = hash32((Math.imul(Math.round(orig[0]), 73856093) ^ Math.imul(Math.round(orig[1]), 19349663)) >>> 0);
    const painted = (kind === LK.kerbPainted || rand01(hk, 17) < 0.2) && polyLength(orig) >= 12;
    const paint = ed?.paint !== undefined ? paintOf(ed.paint) : painted ? (rand01(hk, 19) < 0.55 ? YELLOW : PAINT_WHITE) : null, inlets = inletsAlong(pts, ed?.inlets);
    const runs = c.looks?.runs(pts, ASK.kerb);
    if (!runs) { kerbAlong(pts, paint, 0, 3, inlets); continue; }
    // (a kerb along a road whose look was set, or a stretch of it: in parts, each in its side's paint and section, capped
    // where the section changes)
    const sec = (i: number) => KERB_STYLE[runs[i]?.side?.style ?? 'battered'];
    runs.forEach((r, i) => {
      style = sec(i);
      const caps = (i === 0 || sec(i - 1) !== style ? 1 : 0) | (i === runs.length - 1 || sec(i + 1) !== style ? 2 : 0);
      const p = ed?.paint === undefined && r.side?.paint ? LOOK_PAINT[r.side.paint] : paint;
      kerbAlong(slice(pts, r.a, r.b), p, r.a, caps, inlets?.map((d) => d - r.a).filter((d) => d > -INLET_W && d < r.b - r.a + INLET_W));
    });
    style = KERB_STYLE.battered;
  }
  // (the kerbs drawn or made in the editor that cross this chunk, wherever they are kept: their part here)
  for (const a of edits?.kerbs?.added ?? []) {
    if (a.hidden || a.pts.length < 2) continue;
    const whole = a.inlets?.length ? inletsAlong(Float64Array.from(a.pts.flat()), a.inlets) : null;
    for (const p of clipLine(a.pts, c.bounds, a.gaps)) {
      const part = Float64Array.from(p.pts.flat()), len = polyLength(part);
      kerbAlong(part, paintOf(a.paint ?? 0), p.along0, capsOf(p), whole?.map((d) => d - p.along0).filter((d) => d > -INLET_W && d < len + INLET_W));
    }
  }

  // ---- drains
  for (let k = s.line.first; k < s.line.first + s.line.count; k++) {
    const kind = rd.lnKind[k];
    if (kind !== LK.drainOpen && kind !== LK.drainSlab && kind !== LK.ditch) continue;
    // (as the editor left it: taken out, moved, reshaped, made another kind or width: CityDrainEdit)
    const ed = edits?.drains?.edits?.[k - s.line.first];
    if (ed?.hidden) continue;
    const pts = ed?.pts && ed.pts.length >= 2 ? Float64Array.from(ed.pts.flat()) : lineOf(c, k);
    const hw = Math.max(0.4, ed?.w ?? rd.lnW[k] / 10) / 2;
    const as = ed?.kind ?? (kind === LK.drainSlab ? 1 : kind === LK.ditch ? 2 : 0);
    drainLookOn(c, k);
    // (stopped either side of a railway crossing: a culvert carries it under the track)
    const clear = clearOfRails(pts, hw);
    if (!clear) {
      if (as === 1) coveredDrain(c, pts, hw, k, 0, Infinity, true, ed?.cover);
      else channel(c, pts, hw, as === 2);
      continue;
    }
    const total = polyLength(pts);
    for (let i = 0; i < clear.length; i += 2) {
      const f = clear[i], t = clear[i + 1], last = t >= total - 1e-6;
      if (as === 1) coveredDrain(c, pts, hw, k, f, t, last, ed?.cover, (f > 1e-6 ? 1 : 0) | (last ? 0 : 2));
      else channel(c, slice(pts, f, t), hw, as === 2);
    }
  }
  // (the road drains made in the editor of the city's, merged or broken apart, that cross this chunk: their part here,
  // built as the city's are, capped only at their own ends; slabs each by the chunk its start is in)
  for (const a of edits?.drains?.added ?? []) drawnDrain(c, a);

  // ---- roadside guardrails (steel W-beam on posts) and median barriers (concrete, New Jersey profile)
  // (broken either side of a railway crossing's track, as the drains are: the train runs through)
  for (let k = s.line.first; k < s.line.first + s.line.count; k++) {
    const kind = rd.lnKind[k];
    if (kind !== LK.guardrail && kind !== LK.barrier) continue;
    const pts = lineOf(c, k), clear = clearOfRails(pts, 0.4);
    const parts = clear ? Array.from({ length: clear.length / 2 }, (_, i) => slice(pts, clear[2 * i], clear[2 * i + 1])) : [pts];
    for (const q of parts) { stage(q); roadKernel().along(c.m.k, q.length / 2, kind === LK.guardrail ? 0 : 1, 0); }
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
  for (let k = s.line.first; k < s.line.first + s.line.count; k++) {
    if (TRACK_MODELLED || rd.lnKind[k] !== LK.rail) continue;
    sleepersAndRails(c, solid, lineOf(c, k), rd.lnW[k] / 100 || 1.067);
  }
  for (let k = s.bridge.first; k < s.bridge.first + s.bridge.count; k++) {
    if (TRACK_MODELLED || rd.brKind[k] < 3) continue;
    const r = railOf(c, k);
    if (r) sleepersAndRails(c, solid, r.pts, rd.brLanes[k] / 100 || 1.067, r.z);
  }

  // ---- props
  /** the carriageway under a point: its layer (a speed hump is made of its road's stuff) */
  let ways: { rings: Float64Array[]; layer: number }[] | null = null;
  const layerAt = (x: number, y: number): number => {
    if (!ways) {
      ways = [];
      for (let k = s.surf.first; k < s.surf.first + s.surf.count; k++) {
        if (rd.rsKind[k] !== 0 && rd.rsKind[k] !== 3) continue;
        const sf = surfOf(c, k, edits?.surfaces?.edits?.[k - s.surf.first]);
        if (sf) ways.push(sf);
      }
    }
    for (const w of ways) if (pointInRings(x, y, w.rings)) return w.layer;
    return L.asphalt;
  };
  // (room for each speed ramp's two warning signs, after the furniture)
  let ramps = 0;
  for (let j = 0; j < s.furn.count; j++) if (isRamp(rd.fxType[s.furn.first + j])) ramps++;
  // (and for each street light given a sign in the editor, its sign: src/render/ads/stands.ts)
  const fe = edits?.furniture;
  let lampSigns = 0;
  if (fe) for (const k in fe) if (fe[k].sign) lampSigns++;
  let props = new Float32Array((s.furn.count + ramps * 2 + lampSigns) * 6);
  let n = 0;
  const rampAt: number[] = [];
  const signAt: number[] = [];
  let lamps: LampAxes | null = null;
  /** the utility poles by their place, quantised as the cables' ends are: their record in props (its foot, its heading) */
  const poleAt = new Map<number, number>();
  // (the rule-placed kinds on a fuel station's forecourt, when one is near: left out; src/fuel/index.ts fuelCutRows)
  const trade: number[] = [], tradeAt: number[] = [];
  if (stations) for (let j = 0; j < s.furn.count; j++) {
    const k = s.furn.first + j;
    if (isTrade(rd.fxType[k])) { trade.push(j); tradeAt.push(c.ox + rd.fxQ[2 * k] * c.q, c.oy + rd.fxQ[2 * k + 1] * c.q); }
  }
  const off = trade.length ? on_forecourt(stations!, Float64Array.from(tradeAt)) : null, cleared = new Set(trade.filter((_, i) => off![i]));
  for (let j = 0; j < s.furn.count; j++) {
    const k = s.furn.first + j;
    const x = c.ox + rd.fxQ[2 * k] * c.q, y = c.oy + rd.fxQ[2 * k + 1] * c.q;
    const type = rd.fxType[k], v = rd.fxVar[k];
    const ed = fe?.[j];
    // (the stalls the roads stage strewed along every street, kiosks 14 and 15 and umbrella stalls 16: the selling points
    // stand where they belong in their place, src/render/trade.ts; the places in the pack are kept, so no index moves)
    if (type >= 14 && type <= 16) continue;
    if (ed?.hidden || cleared.has(j)) continue;
    const i = n++;
    // speed ramps keep their road width (dm) in the whole variant byte; for the rest bit 7 = on a raised sidewalk
    const onSidewalk = !isRamp(type) && (v & 128) !== 0;
    props[i * 6] = type;
    props[i * 6 + 1] = x; props[i * 6 + 2] = y;
    props[i * 6 + 3] = H(c, x, y) + (onSidewalk ? SIDEWALK_Y - (c.drop ? c.drop.pave(x, y) * (SIDEWALK_Y - ROAD_Y - 0.01) : 0) : isRamp(type) ? ROAD_Y : 0.0);
    props[i * 6 + 4] = (rd.fxHead[k] / 256) * Math.PI * 2;
    props[i * 6 + 5] = isRamp(type) ? v : v & 127;
    if (type === PROP_UTILITY || type === PROP_UTILITY_LAMP) poleAt.set(qKey(rd.fxQ[2 * k], rd.fxQ[2 * k + 1]), i * 6);
    if (type <= FT.streetlightSolar) lampLook(lamps ??= lampAxes(c, s), props, i * 6);
    else if (type === FT.busStopPole) busStopLook(lamps ??= lampAxes(c, s), props, i * 6);
    if (ed) furnEdited(c, props, i * 6, ed, onSidewalk);
    if (ed?.sign && props[i * 6] <= FT.streetlightSolar) signAt.push(i * 6, j);
    if (type === FT.speedBump) speedTable(c, solid, props[i * 6 + 1], props[i * 6 + 2], props[i * 6 + 4], Math.max(3, v / 10), k);
    else if (type === FT.speedHump) speedHump(c, solid, humps, props[i * 6 + 1], props[i * 6 + 2], props[i * 6 + 4], Math.max(3, v / 10), k, layerAt(props[i * 6 + 1], props[i * 6 + 2]));
    if (isRamp(type)) rampAt.push(i * 6);
  }
  // every speed ramp comes with its signs (Kobina, 5 Dec 2026): one on each approach
  // (where the ramps round this chunk's are, in its pack: the neighbouring chunks' too, so a row of them across a chunk's
  // edge is signed once; one pass over the furniture of the chunk and its neighbours in the pack, for a chunk with a ramp)
  const rampXY: number[] = [];
  if (rampAt.length) for (const o of p.chunks) {
    // (each chunk's furniture is kept about its own centre)
    if (Math.abs(o.ci - s.ci) > 1 || Math.abs(o.cj - s.cj) > 1) continue;
    const ox = centre[0] + (o.ci - s.ci) * chunk, oy = centre[1] + (o.cj - s.cj) * chunk;
    for (let k = o.furn.first; k < o.furn.first + o.furn.count; k++) {
      if (!isRamp(rd.fxType[k])) continue;
      const x = ox + rd.fxQ[2 * k] * c.q, y = oy + rd.fxQ[2 * k + 1] * c.q;
      for (const at of rampAt) if (Math.abs(props[at + 1] - x) < 60 && Math.abs(props[at + 2] - y) < 60) { rampXY.push(x, y); break; }
    }
  }
  for (const at of rampAt) n = rampSigns(c, props, at, n, rampXY);
  // a street light's sign (Kobina, 16 Dec 2026): at its pole, the way its arm reaches; picture | width dm << 8 | height dm << 16
  for (let k = 0; k < signAt.length; k += 2) {
    const at = signAt[k], sg = fe![signAt[k + 1]].sign!, o = n++ * 6;
    const pic = Math.max(0, adLayer(sg.ad));
    props[o] = FT.lampSign; props[o + 1] = props[at + 1]; props[o + 2] = props[at + 2]; props[o + 3] = props[at + 3];
    props[o + 4] = props[at + 4];
    props[o + 5] = pic | (Math.round((sg.w ?? 0.75) * 10) & 255) << 8 | (Math.round((sg.h ?? 1.33) * 10) & 255) << 16;
  }
  if (n * 6 < props.length) props = props.slice(0, n * 6);

  // ---- level crossings (src/rail/crossings.ts): the table across each road over a railway whose middle is in this
  // chunk, laid whole here (it may reach a few metres into the next)
  if (CROSSINGS) {
    CROSSINGS.within(centre[0] - chunk / 2, centre[1] - chunk / 2, centre[0] + chunk / 2, centre[1] + chunk / 2, XS);
    if (XS.length) bedsAround(c, p, s, centre, chunk, t, XS);
    for (const i of XS) layCrossing(c, solid, CROSSINGS, i);
  }

  // ---- overhead cables between utility poles, with catenary sag, as line segments: since 7 Nov 2026 from each pole's
  // insulators as the city's pole there has them (src/data/powerLines.ts cityWiresAt: the mains one above another down
  // a timber pole, or three on an arm; src/render/powerLines.ts draws the poles), across the pole's arm as it stands
  // (its heading, as the pole is turned), each wire to the one in the same place on the next pole (highest first, then
  // from the span's left); a pole out of this chunk's furniture, across the span. Before, three wires at fixed places
  // (a run of the city's poles taken out or redrawn in the editor, src/editor/modules/powerLines.tsx, has its poles
  // hidden: a span with a hidden pole at either end here goes with them; the span and the pole are quantised alike, so
  // they meet exactly)
  let poleOff: Set<number> | null = null;
  if (fe) for (const j in fe) {
    const jj = Number(j), k = s.furn.first + jj;
    if (!fe[jj]?.hidden || jj >= s.furn.count || (rd.fxType[k] !== PROP_UTILITY && rd.fxType[k] !== PROP_UTILITY_LAMP)) continue;
    (poleOff ??= new Set()).add(qKey(rd.fxQ[2 * k], rd.fxQ[2 * k + 1]));
  }
  // (by CABLE_CELL m cell of the chunk, from the span's middle: the ribbons close up are drawn by the cell)
  const cells: (F32 | undefined)[] = [], half = CABLE_CELLS / 2;
  let cab: F32;
  for (let i = 0; i < s.cable.count; i++) {
    const k = s.cable.first + i;
    if (poleOff && (poleOff.has(qKey(rd.cbQ[4 * k], rd.cbQ[4 * k + 1])) || poleOff.has(qKey(rd.cbQ[4 * k + 2], rd.cbQ[4 * k + 3])))) continue;
    const x0 = c.ox + rd.cbQ[4 * k] * c.q, y0 = c.oy + rd.cbQ[4 * k + 1] * c.q, x1 = c.ox + rd.cbQ[4 * k + 2] * c.q, y1 = c.oy + rd.cbQ[4 * k + 3] * c.q;
    const len = Math.hypot(x1 - x0, y1 - y0);
    if (len < 2 || len > 80) continue;
    const nx = -(y1 - y0) / len, ny = (x1 - x0) / len;
    const ci = Math.min(CABLE_CELLS - 1, Math.max(0, Math.floor(((x0 + x1) / 2 - c.ox) / CABLE_CELL + half)));
    const cj = Math.min(CABLE_CELLS - 1, Math.max(0, Math.floor(((y0 + y1) / 2 - c.oy) / CABLE_CELL + half)));
    cab = cells[cj * CABLE_CELLS + ci] ??= new F32();
    const a = cableEnd(poleAt, props, qKey(rd.cbQ[4 * k], rd.cbQ[4 * k + 1]), x0, y0, nx, ny, H(c, x0, y0), END_A);
    const b = cableEnd(poleAt, props, qKey(rd.cbQ[4 * k + 2], rd.cbQ[4 * k + 3]), x1, y1, nx, ny, H(c, x1, y1), END_B);
    for (let w = 0; w < Math.min(a, b); w++) {
      const ax = END_A[w * 5], ay = END_A[w * 5 + 1], az = END_A[w * 5 + 2], bx = END_B[w * 5], by = END_B[w * 5 + 1], bz = END_B[w * 5 + 2];
      const sag = ((END_A[w * 5 + 3] + END_B[w * 5 + 3]) / 2) * len;
      let px = 0, py = 0, pz = 0;
      for (let sg = 0; sg <= 8; sg++) {
        const f = sg / 8;
        const x = ax + (bx - ax) * f, y = ay + (by - ay) * f, z = az + (bz - az) * f - sag * 4 * f * (1 - f);
        if (sg) { cab.push3(px, pz, -py); cab.push3(x, z, -y); }
        px = x; py = y; pz = z;
      }
    }
  }

  const { cables, cableCells } = cableCellsOut(cells);
  const m = mask.out();
  return { solid: solid.out(), mask: m && { positions: m.positions, indices: m.indices, bounds: m.bounds }, props, cables, cableCells,
    decals: humps.out(), conc: c.dconc?.out() ?? null, cover: c.cover?.out() ?? null, genMs: performance.now() - t0 };
}


/** a speed ramp's own look, set in the editor (Kobina, 5 Dec 2026: "I should be able to set ramp height and width and
 *  slop steepness"), each 0 where it is the style's: its height (m), its top's width along the road (m; a hump's
 *  length), its slopes' steepness (rise over run: a paved ramp's), its width across the road (m; 0: kerb to kerb) */
export interface RampLook { high: number; top: number; slope: number; across: number }
/** the looks of the ramps the editor set (setRampLooks), by 16 m cell: x, y and the look's four, each */
const rampLooks = new Map<number, number[]>();
const RAMP_CELL = 16, RAMP_NEAR = 4;
const rampCell = (i: number, j: number): number => (i + 32768) * 65536 + (j + 32768);
const ZERO_LOOK: RampLook = { high: 0, top: 0, slope: 0, across: 0 };

/** the ramps' looks (src/workers/protocol.ts GenRamps: x, y, high, top, slope, across each), for the chunks made from
 *  now on (a ramp's chunk is made again when its look changes: src/main.ts) */
export function setRampLooks(f: Float32Array): void {
  rampLooks.clear();
  for (let k = 0; k + 5 < f.length; k += 6) {
    const key = rampCell(Math.floor(f[k] / RAMP_CELL), Math.floor(f[k + 1] / RAMP_CELL));
    let l = rampLooks.get(key);
    if (!l) rampLooks.set(key, (l = []));
    for (let i = 0; i < 6; i++) l.push(f[k + i]);
  }
}

/** the look of the ramp placed at (x, y): the editor's, within RAMP_NEAR m (the stage snaps a ramp onto its road), else
 *  ZERO_LOOK (its style's own) */
function rampLookAt(x: number, y: number): RampLook {
  if (!rampLooks.size) return ZERO_LOOK;
  let best: number[] | null = null, at = 0, bd = RAMP_NEAR * RAMP_NEAR;
  const i0 = Math.floor((x - RAMP_NEAR) / RAMP_CELL), i1 = Math.floor((x + RAMP_NEAR) / RAMP_CELL);
  const j0 = Math.floor((y - RAMP_NEAR) / RAMP_CELL), j1 = Math.floor((y + RAMP_NEAR) / RAMP_CELL);
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
    const l = rampLooks.get(rampCell(i, j));
    if (l) for (let k = 0; k < l.length; k += 6) { const d = (l[k] - x) ** 2 + (l[k + 1] - y) ** 2; if (d < bd) { bd = d; best = l; at = k; } }
  }
  return best ? { high: best[at + 2], top: best[at + 3], slope: best[at + 4], across: best[at + 5] } : ZERO_LOOK;
}

/** a paved ramp's measures from its look (its style's where 0, held to what a road can carry): its height, its top's
 *  half width, each ramp's length along the road (its height over its steepness), half its width across */
export function tableShape(look: RampLook, roadHalf: number): { high: number; half: number; ramp: number; across: number } {
  const high = look.high > 0 ? Math.min(0.3, Math.max(0.02, look.high)) : TABLE.high;
  const top = look.top > 0 ? Math.min(20, Math.max(0.5, look.top)) : TABLE.top;
  const slope = look.slope > 0 ? Math.min(0.5, Math.max(0.02, look.slope)) : TABLE.high / TABLE.ramp;
  const across = look.across > 0 ? Math.min(roadHalf, Math.max(1, look.across / 2)) : roadHalf;
  return { high, half: top / 2, ramp: high / slope, across };
}
/** a speed ramp's warning signs: how far before it (m, along its road), past its road's edge, and how near the ramp
 *  before it may be for its own to be left out (rampSignSpots) */
const RAMP_SIGN = { before: 15, out: 0.7, series: 45 } as const;

/**
 * A speed ramp as Ghana lays them (Kobina, 5 Dec 2026, from Street View on Nii Asere Ayite Road by Cocoa Clinic: "the
 * speed ramp looks different from Ghana speed ramps"): a table across the road from kerb to kerb, its top grey concrete
 * pavers in a herringbone (the road shader's block paving, src/render/roadMaterial.ts), a weathered concrete ramp up to
 * it from each side, 9 cm high, its ends closed at the kerbs. In the street detail's mesh with the road's own materials:
 * no draw, material or texture of its own. `head` as the props turn by it: the table lies along the model's x, across
 * the road, `width` m of it.
 */
function speedTable(c: Ctx, solid: Solid, x: number, y: number, head: number, width: number, seed: number): void {
  const t = tableShape(rampLookAt(x, y), Math.max(1, width / 2 - 0.05));
  layTable({
    v: (px, py, h, layer, col) => solid.v(px, py, h, layer, col),
    up: (a, b, cc, d) => solid.quad(a, b, cc, d),
    end: (a, b, cc, d, side) => { if (side > 0) solid.quad(a, b, cc, d); else solid.quad(a, d, cc, b); },
  }, (px, py) => H(c, px, py) + ROAD_Y, x, y, -Math.sin(head), -Math.cos(head), -t.across, t.across, t, (seed + c.seed) >>> 0);
}

/** where a speed table's vertices go: a road chunk's street detail (Solid) or the drawn roads' (src/roads/cityMesh.ts
 *  CitySolid), as map metres (x east, y north) and a height */
export interface TableSink {
  v(x: number, y: number, h: number, layer: number, col: Rgb): number;
  /** a quad given along first then across (prev[k], prev[k + 1], row[k + 1], row[k]): it looks up */
  up(a: number, b: number, c: number, d: number): void;
  /** an end's quad (bottom, top, next top, next bottom along), its face out across the road to `side` */
  end(a: number, b: number, c: number, d: number, side: number): void;
}

/**
 * The speed table's surfaces (speedTable; the drawn roads' too, src/workers/drawnRoads.ts): across its road from `u0`
 * to `u1` (m, to its right as it runs along (tx, ty)) at (x, y), standing on `ground` (the road's top under it).
 */
export function layTable(sink: TableSink, ground: (x: number, y: number) => number, x: number, y: number, tx: number, ty: number,
  u0: number, u1: number, shape: { high: number; half: number; ramp: number }, seed: number): void {
  const ax = -ty, ay = tx;                                   // across the road, as east and north
  const T = shape.half, R = shape.ramp, HIGH = shape.high, SINK = 0.012;
  const us: number[] = [];
  const nU = Math.max(2, Math.ceil((u1 - u0) / 2));
  for (let k = 0; k <= nU; k++) us.push(u0 + ((u1 - u0) * k) / nU);
  /** its height over the road z along it: the top flat, each ramp straight down to a little under the road */
  const high = (z: number) => { const a = Math.abs(z); return a <= T ? HIGH : HIGH - ((HIGH + SINK) * (a - T)) / R; };
  const h = hash32(seed >>> 0);
  // (the pavers laid along the road, grey, a tone of their own, about as light as the concrete beside them; the ramps
  // the kerbs' clean concrete, grey, a little warm with laterite dust: the old concrete's scan read brown as earth
  // beside the reference, and the road's concrete lays patches of that old pour into itself, so half the ramps came
  // out tan: the Street View pictures, laid beside the look check's shots, 5 Dec 2026)
  const pave = paverParams(Math.atan2(ty, tx), PAVE.herringbone, 0, 0.85 + 0.15 * rand01(h, 3));
  const dust = 0.82 + 0.18 * rand01(h, 5);
  const conc: Rgb = [Math.round(156 * dust), Math.round(148 * dust), Math.round(135 * dust)];
  /** a stretch of it along z (zs, from its start), across the road */
  const strip = (zs: readonly number[], layer: number, col: Rgb) => {
    let prev: number[] | null = null;
    for (const u of us) {
      const row: number[] = [];
      for (const z of zs) { const px = x + ax * u + tx * z, py = y + ay * u + ty * z; row.push(sink.v(px, py, ground(px, py) + high(z), layer, col)); }
      if (prev) for (let k = 0; k + 1 < zs.length; k++) sink.up(prev[k], prev[k + 1], row[k + 1], row[k]);
      prev = row;
    }
  };
  const top = [-T, -T / 3, T / 3, T];
  strip([-T - R, -T], L.concreteClean, conc);
  strip(top, L.pavers, pave);
  strip([T, T + R], L.concreteClean, conc);
  // its two ends, at the kerbs: concrete faces down to the road, looking out across it
  const zs = [-T - R, ...top, T + R];
  for (const [u, side] of [[u0, -1], [u1, 1]] as const) {
    let pb = -1, pt = -1;
    for (const z of zs) {
      const px = x + ax * u + tx * z, py = y + ay * u + ty * z, g = ground(px, py);
      const b = sink.v(px, py, g - SINK, L.concreteClean, conc), t = sink.v(px, py, g + high(z), L.concreteClean, conc);
      if (pb >= 0) sink.end(pb, pt, t, b, side);
      pb = b; pt = t;
    }
  }
}

/** the crossings whose tables a chunk lays (buildRoadDetail), and two points' worth of scratch */
const XS: number[] = [];
const XP = new Float64Array(2), XD = new Float64Array(2);

/**
 * A level crossing's table (src/rail/crossings.ts; docs/research/railways README D5, 02-level-crossings.md 2.2): across
 * its road from one edge to the other (its sidewalks too), the panel at the rails' heads, a ramp up to it from each side
 * square to the track (Kobina's "concrete ramp for cars"), the rails' heads drawn in it (under the modelled rails on
 * High and Ultra: src/rail/track.ts lays the rails through it; on Low and Medium they are these), and between, by the
 * site's finish:
 *   - paving blocks (the Accra to Tema line, Ayawaso West, 2023; the new line): grey interlocking blocks along the track,
 *     a flangeway inside each rail and a check rail beyond it, concrete ramps;
 *   - timber boards (the old line by Circle, 2020): boards along the track (the road shader's timber layer), a flangeway
 *     inside each rail, concrete ramps;
 *   - tar to the rails, broken (Circle, 2026): the road's tar up to them, broken into a trough of mud and stones along
 *     each, the ramps tar too;
 *   - earth (an unpaved road): laterite all through, a rut along each rail.
 * In the street detail's mesh with the road's materials (no draw of its own), and so in the game's collision; the
 * street's wheels and feet stand on the same shape (Crossings.liftAt). Faces turned by their own corners, so a skew
 * either way comes out right.
 */
/** the ground laid flat under the neighbouring chunks' roads (and regraded at their crossings), where a crossing's
 *  table laid here (whole, in the chunk of its middle) reaches into them: without it the table's far part lay on the
 *  bare terrain there while the road and the track lay on that chunk's ground. Each tile made once a worker (bedOf
 *  keeps it); a neighbour outside the pack is left bare */
function bedsAround(c: Ctx, p: DecodedPack, s: ChunkSlice, centre: [number, number], chunk: number, t: TerrainSampler, xs: readonly number[]): void {
  const X = CROSSINGS!, bed = c.m.bed, [x0, y0] = c.bounds, b = X.box;
  if (!bed) return;
  for (const i of xs) {
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      const nx0 = x0 + di * chunk, ny0 = y0 + dj * chunk, ci = s.ci + di, cj = s.cj + dj;
      if ((!di && !dj) || b[i * 4 + 2] < nx0 || b[i * 4] > nx0 + chunk || b[i * 4 + 3] < ny0 || b[i * 4 + 1] > ny0 + chunk || bed.has(ci, cj)) continue;
      const sn = p.chunks.find((o) => o.ci === ci && o.cj === cj);
      if (!sn) continue;
      const cn = makeCtx(p, sn, [centre[0] + di * chunk, centre[1] + dj * chunk], chunk, t, 0, blockEditsOf(ci, cj), blocksAround(ci, cj));
      if (cn.bed) bed.set(ci, cj, cn.bed);
    }
  }
}

function layCrossing(c: Ctx, solid: Solid, X: Crossings, i: number): void {
  const G = X.G[i], T = X.T[i], D = X.D[i], a = X.a[i], b = X.b[i], k = X.k[i], fin = X.fin[i], hw = headWidth(X.gauge[i]);
  const top = X.top[i], head = top + XING.headUp, sink = XING.sink;
  const seed = hash32((Math.imul(Math.round(X.cx[i] * 10), 73856093) ^ Math.imul(Math.round(X.cy[i] * 10), 19349663)) >>> 0);
  const ground = (x: number, y: number) => H(c, x, y) + ROAD_Y;
  /** how far the bank at an end runs out along the track from a height `h` over the road (1 in 1.5), to its foot under the ground */
  const bankW = (h: number) => 1.5 * Math.max(0, h) + 0.08;
  // the looks: the panel's and the ramps' stuff by the finish; steel heads, a rusty check rail, a dark groove, mud
  const ang = Math.atan2(X.ty[i], X.tx[i]);
  const dust = 0.82 + 0.18 * rand01(seed, 5);
  const conc: Rgb = [Math.round(128 * dust), Math.round(122 * dust), Math.round(112 * dust)];
  let panelL: number, panelC: Rgb, rampL: number, rampC: Rgb;
  if (fin === FIN.blocks) {
    panelL = L.pavers; panelC = paverParams(ang, PAVE.uni, 0, 0.4 + 0.3 * rand01(seed, 3)); rampL = L.concreteClean; rampC = conc;
  } else if (fin === FIN.timber) {
    // (the timber layer's vertex colour: the boards' direction (0..pi), their tone, their wear)
    const at = ((ang % Math.PI) + Math.PI) % Math.PI;
    panelL = L.timber; panelC = [Math.round((at / Math.PI) * 255) % 256, Math.round(255 * (0.7 + 0.3 * rand01(seed, 7))), Math.round(255 * rand01(seed, 9))];
    rampL = L.concreteClean; rampC = conc;
  } else if (fin === FIN.tar) {
    panelL = L.asphaltWorn; panelC = WHITE; rampL = L.asphaltWorn; rampC = WHITE;
  } else {
    panelL = L.lateriteRough; panelC = WHITE; rampL = L.lateriteRough; rampC = WHITE;
  }
  const steel: Rgb = [96, 90, 84], rust: Rgb = [88, 60, 44], dark: Rgb = [30, 26, 22], mud: Rgb = [128, 98, 76];
  // the bands across one side, from the middle out: from, to (m from the track's middle), the heights there, layer, colour
  const bands: [number, number, number, number, number, Rgb][] = [];
  if (fin === FIN.tar || fin === FIN.earth) {
    // (a floor under the road's own surface would be hidden by it: at a sunk crossing it lies just over it)
    const tr = XING.trough, td = Math.max(top - XING.troughDepth, 0.004);
    bands.push([0, G - tr, top, top, panelL, panelC], [G - tr, G, td, td, L.lateriteRough, mud], [G, G + hw, head, head, L.concreteClean, steel],
      [G + hw, G + hw + tr, td, td, L.lateriteRough, mud], [G + hw + tr, T, top, top, panelL, panelC]);
  } else {
    const fw = XING.fw, gd = Math.max(top - XING.fd, 0.004);
    if (fin === FIN.blocks) bands.push([0, G - fw - XING.check, top, top, panelL, panelC], [G - fw - XING.check, G - fw, head, head, L.concreteClean, rust]);
    else bands.push([0, G - fw, top, top, panelL, panelC]);
    bands.push([G - fw, G, gd, gd, L.concreteClean, dark], [G, G + hw, head, head, L.concreteClean, steel], [G + hw, T, top, top, panelL, panelC]);
  }
  // (the ramp in two strips: its slope, then its last third bent down to its foot a little under the road. Once three
  // strips of a third each, the first two in one plane: the thin strips are what the table costs from a grazing view,
  // Beach Road 11 Dec 2026)
  const em = T + ((D - T) * 2) / 3;
  bands.push([T, em, X.liftAcross(i, T), X.liftAcross(i, em), rampL, rampC]);
  bands.push([em, D, X.liftAcross(i, em), -sink, rampL, rampC]);
  // the rows along the track, from the road's one edge to the other (each strip's rows shifted along by the skew)
  const nU = Math.max(2, Math.ceil((b - a) / 0.75));
  // (the vertices made here, by their index, as east, north, height: each face is turned by its corners)
  const pos = new Map<number, [number, number, number]>();
  const vert = (s: number, d: number, dh: number, layer: number, col: Rgb, under = false): number => {
    X.point(i, s, d, XP);
    const z = ground(XP[0], XP[1]) + (under ? -sink : dh);
    const id = solid.v(XP[0], XP[1], z, layer, col);
    pos.set(id, [XP[0], XP[1], z]);
    return id;
  };
  /** a quad a-b-c-d (around its edge) facing (nx, ny, nz) */
  const face = (va: number, vb: number, vc: number, vd: number, nx: number, ny: number, nz: number): void => {
    const pa = pos.get(va)!, pb = pos.get(vb)!, pc = pos.get(vc)!;
    const ux = pb[0] - pa[0], uy = pb[1] - pa[1], uz = pb[2] - pa[2], wx = pc[0] - pa[0], wy = pc[1] - pa[1], wz = pc[2] - pa[2];
    const cx = uy * wz - uz * wy, cy = uz * wx - ux * wz, cz = ux * wy - uy * wx;
    if (cx * nx + cy * ny + cz * nz >= 0) solid.quad(va, vb, vc, vd); else solid.quad(va, vd, vc, vb);
  };
  X.dir(i, (a + b) / 2, XD);
  const tx = XD[0], ty = XD[1];
  for (const side of [1, -1]) {
    // the band before: its outer edge's height, its stuff, to stand a step between the two where their heights differ
    let prevH = NaN, prevL = 0, prevC: Rgb = WHITE;
    for (const [e0, e1, h0, h1, layer, col] of bands) {
      const d0 = side * e0, d1 = side * e1;
      const inner: number[] = [], outer: number[] = [];
      for (let j = 0; j <= nU; j++) {
        const u = j / nU;
        inner.push(vert(a + u * (b - a) + k * d0, d0, h0, layer, col));
        outer.push(vert(a + u * (b - a) + k * d1, d1, h1, layer, col));
      }
      for (let j = 0; j < nU; j++) face(inner[j], inner[j + 1], outer[j + 1], outer[j], 0, 0, 1);
      // a step up or down from the band before: an upright strip facing the lower side, of the higher band's stuff (a
      // groove's sides are the panel's and the rail's; its corners its own, since a layer is the same over a face)
      if (prevH === prevH && Math.abs(prevH - h0) > 0.006) {
        const out = h0 < prevH ? side : -side;            // (towards the lower band: out from the middle, or in)
        const nx = -ty * out, ny = tx * out;              // (left of the track, times out)
        const sl = h0 < prevH ? prevL : layer, sc = h0 < prevH ? prevC : col;
        const hi: number[] = [], lo: number[] = [];
        for (let j = 0; j <= nU; j++) {
          const sj = a + (j / nU) * (b - a) + k * d0;
          hi.push(vert(sj, d0, prevH, sl, sc)); lo.push(vert(sj, d0, h0, sl, sc));
        }
        for (let j = 0; j < nU; j++) face(hi[j], hi[j + 1], lo[j + 1], lo[j], nx, ny, 0);
        // (and beside it the gap between the two bands' banks, which fall from different heights)
        for (const [j, sgn] of [[0, -1], [nU, 1]] as const) {
          const sj = a + (j / nU) * (b - a) + k * d0, wa = bankW(prevH), wb = bankW(h0);
          face(vert(sj, d0, prevH, L.ballast, WHITE), vert(sj + sgn * wa, d0, 0, L.ballast, WHITE, true),
            vert(sj + sgn * wb, d0, 0, L.ballast, WHITE, true), vert(sj, d0, h0, L.ballast, WHITE), nx, ny, 0);
        }
      }
      // its two ends, at the road's edges: a bank from the band's edge down to the ground beyond, along the track (as
      // steep as the ballast's shoulders), so the table does not stand on the ground as a slab: the track's own ballast,
      // which the sleepers run into (it was earth until the look of 10 Dec: an orange patch on the new line's sand)
      for (const [j, sgn] of [[0, -1], [nU, 1]] as const) {
        const u = j / nU, sa0 = a + u * (b - a) + k * d0, sa1 = a + u * (b - a) + k * d1;
        face(vert(sa0, d0, h0, L.ballast, WHITE), vert(sa1, d1, h1, L.ballast, WHITE),
          vert(sa1 + sgn * bankW(h1), d1, 0, L.ballast, WHITE, true), vert(sa0 + sgn * bankW(h0), d0, 0, L.ballast, WHITE, true),
          tx * sgn, ty * sgn, 1);
      }
      prevH = h1; prevL = layer; prevC = col;
    }
  }
}

/** a speed ramp's two warning signs (rampSigns: Ghana drives on the right), into `out` as x, y, head each: at (x, y) on
 *  a road running along (tx, ty), `hw` m from its middle to its edge. A sign is left out where another of `ramps` (x, y
 *  each) is within RAMP_SIGN.series m before it on the same road: a row of ramps is signed once, before the first */
export function rampSignSpots(x: number, y: number, tx: number, ty: number, hw: number, out: number[], ramps?: ArrayLike<number>): void {
  for (const d of [-1, 1]) {
    let covered = false;
    if (ramps) for (let k = 0; k + 1 < ramps.length && !covered; k += 2) {
      const ex = ramps[k] - x, ey = ramps[k + 1] - y, ahead = (ex * tx + ey * ty) * d, off = Math.abs(ex * ty - ey * tx);
      covered = ahead > 1 && ahead <= RAMP_SIGN.series && off < hw + 2;
    }
    if (covered) continue;
    // (the traffic comes from d along, going the other way; its right is the way turned clockwise)
    const ux = -d * tx, uy = -d * ty, rx = uy, ry = -ux;
    out.push(x + d * tx * RAMP_SIGN.before + rx * (hw + RAMP_SIGN.out), y + d * ty * RAMP_SIGN.before + ry * (hw + RAMP_SIGN.out),
      // (its face looks at the traffic: back the way it comes from)
      Math.atan2(d * tx, d * ty));
  }
}

/** a speed ramp's box for the paint that stops at it (offRamps), into `out`: its middle, the road's way (tx, ty), how far
 *  it reaches along the road either side and across it, a hand's width more each way */
export function rampBox(out: number[], x: number, y: number, tx: number, ty: number, along: number, across: number): void {
  out.push(x, y, tx, ty, along + 0.1, across + 0.3);
}

/** the ramp (pack furniture `type`, `width` m of road, turned by `head`) at (x, y) as a box (rampBox): a paved table's
 *  or a hump's reach, with the look the editor gave it */
function rampBoxOf(out: number[], type: number, x: number, y: number, head: number, width: number): void {
  const look = rampLookAt(x, y), roadHalf = Math.max(1, width / 2 - 0.05);
  if (type === FT.speedBump) { const t = tableShape(look, roadHalf); rampBox(out, x, y, -Math.sin(head), -Math.cos(head), t.half + t.ramp, t.across); return; }
  const len = look.top > 0 ? Math.min(6, Math.max(0.6, look.top)) : HUMP.len;
  rampBox(out, x, y, -Math.sin(head), -Math.cos(head), len / 2, look.across > 0 ? Math.min(roadHalf, look.across / 2) : roadHalf);
}

/** the speed ramps of the chunk and its neighbours in the pack (each chunk's furniture kept about its own centre), as
 *  boxes (rampBox); the chunk's own as the editor left them (`fe`: hidden, moved, turned), its neighbours' as laid */
function rampBoxesNear(p: DecodedPack, s: ChunkSlice, centre: [number, number], chunk: number, q: number, fe: BlockEdits['furniture'] | undefined, out: number[]): number[] {
  const rd = p.roads!;
  for (const o of p.chunks) {
    if (Math.abs(o.ci - s.ci) > 1 || Math.abs(o.cj - s.cj) > 1) continue;
    const ox = centre[0] + (o.ci - s.ci) * chunk, oy = centre[1] + (o.cj - s.cj) * chunk, own = o.ci === s.ci && o.cj === s.cj;
    for (let k = o.furn.first; k < o.furn.first + o.furn.count; k++) {
      const type = rd.fxType[k];
      if (!isRamp(type)) continue;
      const ed = own ? fe?.[k - o.furn.first] : undefined;
      if (ed?.hidden) continue;
      const moved = ed?.x !== undefined && ed?.y !== undefined;
      rampBoxOf(out, type, moved ? ed!.x! : ox + rd.fxQ[2 * k] * q, moved ? ed!.y! : oy + rd.fxQ[2 * k + 1] * q,
        ed?.hd !== undefined ? (ed.hd * Math.PI) / 180 : (rd.fxHead[k] / 256) * Math.PI * 2, Math.max(3, rd.fxVar[k] / 10));
    }
  }
  return out;
}

/** is (x, y) on one of the ramps' boxes (rampBox)? */
export function onRamp(x: number, y: number, boxes: ArrayLike<number>): boolean {
  for (let k = 0; k + 5 < boxes.length; k += 6) {
    const dx = x - boxes[k], dy = y - boxes[k + 1];
    if (Math.abs(dx * boxes[k + 2] + dy * boxes[k + 3]) <= boxes[k + 4] && Math.abs(dy * boxes[k + 2] - dx * boxes[k + 3]) <= boxes[k + 5]) return true;
  }
  return false;
}

/**
 * The parts of a painted line (x, y pairs) that are off the speed ramps (boxes: rampBox), each with how far along the
 * line it starts, so its dashes keep their rhythm; null where no ramp comes near it (the whole line). The paint stops
 * at a ramp (the look check, 5 Dec 2026: the road's lines, laid at the road's level, showed through the table's 9 cm).
 */
export function offRamps(pts: ArrayLike<number>, boxes: ArrayLike<number>): { pts: Float64Array; along0: number }[] | null {
  if (boxes.length < 6 || pts.length < 4) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i + 1 < pts.length; i += 2) { x0 = Math.min(x0, pts[i]); x1 = Math.max(x1, pts[i]); y0 = Math.min(y0, pts[i + 1]); y1 = Math.max(y1, pts[i + 1]); }
  let near = false;
  for (let k = 0; k + 5 < boxes.length && !near; k += 6) {
    const r = boxes[k + 4] + boxes[k + 5];
    near = boxes[k] + r >= x0 && boxes[k] - r <= x1 && boxes[k + 1] + r >= y0 && boxes[k + 1] - r <= y1;
  }
  if (!near) return null;
  const out: { pts: Float64Array; along0: number }[] = [], cuts: number[] = [];
  let cur: number[] = [], start = 0, along = 0;
  const end = () => { if (cur.length >= 4) out.push({ pts: Float64Array.from(cur), along0: start }); cur = []; };
  for (let i = 0; i + 3 < pts.length; i += 2) {
    const ax = pts[i], ay = pts[i + 1], bx = pts[i + 2], by = pts[i + 3], len = Math.hypot(bx - ax, by - ay);
    // (each box's stretch of the segment, as t from a to b: the segment clipped to the box's four sides)
    cuts.length = 0;
    for (let k = 0; k + 5 < boxes.length; k += 6) {
      const X = boxes[k], Y = boxes[k + 1], tx = boxes[k + 2], ty = boxes[k + 3];
      const u0 = (ax - X) * tx + (ay - Y) * ty, w0 = (ay - Y) * tx - (ax - X) * ty;
      const du = (bx - ax) * tx + (by - ay) * ty, dw = (by - ay) * tx - (bx - ax) * ty;
      let t0 = 0, t1 = 1;
      for (let side = 0; side < 2; side++) {
        const v = side ? w0 : u0, d = side ? dw : du, h = boxes[k + 4 + side];
        if (Math.abs(d) < 1e-12) { if (Math.abs(v) > h) t1 = -1; continue; }
        const a = (-h - v) / d, b = (h - v) / d;
        t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b));
      }
      if (t0 < t1) cuts.push(t0, t1);
    }
    if (cuts.length > 2) {
      // (two ramps on one segment, in order)
      const iv: [number, number][] = [];
      for (let m = 0; m < cuts.length; m += 2) iv.push([cuts[m], cuts[m + 1]]);
      iv.sort((p, q) => p[0] - q[0]);
      cuts.length = 0;
      for (const [a, b] of iv) cuts.push(a, b);
    }
    let t = 0;
    for (let m = 0; m < cuts.length; m += 2) {
      const s0 = cuts[m], s1 = cuts[m + 1];
      if (s0 > t) {
        if (!cur.length) { cur.push(ax + (bx - ax) * t, ay + (by - ay) * t); start = along + len * t; }
        cur.push(ax + (bx - ax) * s0, ay + (by - ay) * s0);
      }
      end();
      t = Math.max(t, s1);
    }
    if (t < 1) {
      if (!cur.length) { cur.push(ax + (bx - ax) * t, ay + (by - ay) * t); start = along + len * t; }
      cur.push(bx, by);
    }
    along += len;
  }
  end();
  return out;
}

/**
 * A speed ramp's warning signs (Kobina, 5 Dec 2026: "all speed ramps should come with signage"): a red-bordered
 * triangle with the ramp drawn in it over a SPEED RAMP plate (src/render/signs/faces.ts 'ramp'), one for each way the
 * traffic comes, RAMP_SIGN.before m before the ramp on the traffic's right (Ghana drives on the right), just past its
 * road's edge, its face to the traffic. Appended to the props after the furniture at `n`; what `n` is then.
 */
function rampSigns(c: Ctx, p: Float32Array, at: number, n: number, ramps: readonly number[]): number {
  const head = p[at + 4], spots: number[] = [];
  rampSignSpots(p[at + 1], p[at + 2], -Math.sin(head), -Math.cos(head), Math.max(1.5, p[at + 5] / 20), spots, ramps);
  for (let k = 0; k < spots.length; k += 3) {
    const o = n++ * 6;
    p[o] = FT.rampSign; p[o + 1] = spots[k]; p[o + 2] = spots[k + 1]; p[o + 3] = H(c, spots[k], spots[k + 1]);
    p[o + 4] = spots[k + 2]; p[o + 5] = p[at] === FT.speedHump ? 1 : 0;
  }
  return n;
}

/**
 * A speed hump across a road (Kobina, 3 Dec 2026, of the flat beige prop: "Is this a speed ramp?"): asphalt laid over
 * the road in a round-backed hump 1.7 m long and 9.5 cm high, in the road's own material (the asphalt scan and its
 * wear), stopping short of the gutters with its ends run down to the road; on each of its slopes a row of painted
 * triangles pointing up it, worn as the road's paint is. `head` as the props turn by it: the hump lies along the
 * model's x, across the road, `width` m of it.
 */
function speedHump(c: Ctx, solid: Solid, dec: Decals, x: number, y: number, head: number, width: number, seed: number, layer: number): void {
  const ax = Math.cos(head), ay = -Math.sin(head);          // across the road, as east and north
  const tx = -Math.sin(head), ty = -Math.cos(head);         // along it
  // (its look set in the editor, where it was: its height, its length as its top's width, its width across)
  const look = rampLookAt(x, y);
  const LEN = look.top > 0 ? Math.min(6, Math.max(0.6, look.top)) : HUMP.len, HIGH = look.high > 0 ? Math.min(0.2, Math.max(0.02, look.high)) : HUMP.high;
  const SINK = 0.012, NZ = 10, TAPER = 0.4;
  const hw = Math.max(1, look.across > 0 ? Math.min(width / 2 - 0.25, look.across / 2) : width / 2 - 0.25);
  const us: number[] = [-hw, -hw + TAPER];
  const inner = 2 * (hw - TAPER), nIn = Math.max(1, Math.ceil(inner / 2));
  for (let k = 1; k <= nIn; k++) us.push(-hw + TAPER + (inner * k) / nIn);
  us.push(hw);
  /** its height over the road at z along it (its ends and its feet a little under the road, so they meet it in a line) */
  const high = (z: number) => { const cz = Math.cos((Math.PI * z) / LEN); return HIGH * cz * cz - SINK; };
  let prev: number[] | null = null;
  for (let iu = 0; iu < us.length; iu++) {
    const u = us[iu], end = iu === 0 || iu === us.length - 1, row: number[] = [];
    for (let k = 0; k <= NZ; k++) {
      const z = (k / NZ - 0.5) * LEN, px = x + ax * u + tx * z, py = y + ay * u + ty * z;
      row.push(solid.v(px, py, H(c, px, py) + ROAD_Y + (end ? -SINK : high(z)), layer));
    }
    // (across then along turns clockwise on the map: along first for a face that looks up)
    if (prev) for (let k = 0; k < NZ; k++) solid.quad(prev[k], prev[k + 1], row[k + 1], row[k]);
    prev = row;
  }
  // the paint: give-way triangles (the markings' kind 21: metres along the ribbon, their bases at across +1, their
  // tips at -1), a row up each slope from near its foot to near the crest, yellow
  // (a whole number of them across the hump, about 0.8 m apart: along the ribbon one unit a triangle, each centred on
  // a whole number)
  const fade = 150 + Math.round(105 * rand01(hash32((seed + c.seed) >>> 0), 7));
  const NP = 3, z0 = LEN / 2 - 0.16, z1 = 0.14;
  const span = 2 * (hw - TAPER), nTri = Math.max(2, Math.round(span / 0.8));
  for (const sgn of [-1, 1]) {
    let pr: number[] | null = null;
    for (let iu = 1; iu < us.length - 1; iu++) {
      const u = us[iu], row: number[] = [];
      for (let k = 0; k <= NP; k++) {
        const f = k / NP, z = sgn * (z0 + (z1 - z0) * f), px = x + ax * u + tx * z, py = y + ay * u + ty * z;
        row.push(dec.v(px, py, H(c, px, py) + ROAD_Y + high(z) + DECAL_Y, 0.5 + ((u + hw - TAPER) / span) * nTri, 1 - 2 * f, MDK.giveWay, fade, seed & 255, 1));
      }
      if (pr) for (let k = 0; k < NP; k++) dec.quadUp(pr[k], pr[k + 1], row[k + 1], row[k]);
      pr = row;
    }
  }
}

/** the cells the cables are sorted by for their ribbons (RoadDetail.cableCells): CABLE_CELLS a side of the chunk */
const CABLE_CELL = 125, CABLE_CELLS = 4;
/** the cells' cables one after another, and the cells' table (first segment, count, box) */
function cableCellsOut(cells: (F32 | undefined)[]): { cables: Float32Array; cableCells: Float32Array | null } {
  let n = 0, used = 0;
  for (const b of cells) if (b?.n) { n += b.n; used++; }
  const cables = new Float32Array(n);
  if (!used) return { cables, cableCells: null };
  const table = new Float32Array(used * 8);
  let at = 0, t = 0;
  for (const b of cells) {
    if (!b?.n) continue;
    cables.set(b.a.subarray(0, b.n), at);
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i < b.n; i += 3) {
      const x = b.a[i], y = b.a[i + 1], z = b.a[i + 2];
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z;
    }
    table.set([at / 6, b.n / 6, x0, y0, z0, x1, y1, z1], t * 8);
    at += b.n; t++;
  }
  return { cables, cableCells: table };
}

/** a cable span's end's wires (five floats each: east, north, height where it rests, sag a metre, its place across the
 *  span), from its pole's insulators (src/data/powerLines.ts cityWiresAt) across the pole's arm as it stands (its
 *  heading: the arm along the model's x, turned by -heading as src/render/powerLines.ts turns it), its foot the pole's;
 *  a pole not among this chunk's furniture, across the span from the ground there. In order: highest first, then from
 *  the span's left (`n`), so a pole turned round still meets each wire on its own insulator. How many */
const END_A = new Float32Array(8 * 5), END_B = new Float32Array(8 * 5);
function cableEnd(poleAt: Map<number, number>, props: Float32Array, key: number, x: number, y: number, nx: number, ny: number, ground: number, out: Float32Array): number {
  const at = poleAt.get(key), wires = cityWiresAt(x, y);
  // (the arm's +x: three's x turned by -heading about up, as east and north)
  const hd = at === undefined ? NaN : props[at + 4], ex = Number.isNaN(hd) ? nx : Math.cos(hd), ey = Number.isNaN(hd) ? ny : -Math.sin(hd);
  const foot = at === undefined ? ground : props[at + 3], side = ex * nx + ey * ny, n = Math.min(8, wires.length);
  for (let i = 0; i < n; i++) {
    const w = wires[i];
    out[i * 5] = x + ex * w.off; out[i * 5 + 1] = y + ey * w.off; out[i * 5 + 2] = foot + w.z; out[i * 5 + 3] = w.sag; out[i * 5 + 4] = w.off * side;
  }
  // (highest first, then from the span's left: a few, by insertion)
  for (let i = 1; i < n; i++) for (let j = i; j > 0; j--) {
    const p = (j - 1) * 5, q = j * 5;
    if (out[p + 2] - out[q + 2] > 0.05 || (Math.abs(out[p + 2] - out[q + 2]) <= 0.05 && out[p + 4] >= out[q + 4])) break;
    for (let t = 0; t < 5; t++) { const v = out[p + t]; out[p + t] = out[q + t]; out[q + t] = v; }
  }
  return n;
}

/** a road drain made in the editor (CityDrainLine), its part in the chunk */
function drawnDrain(c: Ctx, a: CityDrainLine): void {
  if (a.hidden || a.pts.length < 2) return;
  const hw = Math.max(0.4, a.w) / 2;
  let k = 0;
  for (let i = 0; i < a.id.length; i++) k = (Math.imul(k, 31) + a.id.charCodeAt(i)) >>> 0;
  drainLookOn(c, k);
  if (a.kind === 1) {
    // (slabs laid along each part of it on its own, from its start: a part's last slab ends where the part does)
    for (const [r0, r1] of runsOf(a.pts.length, a.gaps)) {
      const run = r0 === 0 && r1 === a.pts.length - 1 ? a.pts : a.pts.slice(r0, r1 + 1), whole = Float64Array.from(run.flat());
      const cover = a.cover ? a.cover.slice(r0, r1) : null;
      // (stopped either side of a railway crossing, as the city's are)
      const clear = clearOfRails(whole, hw);
      for (const p of clipLine(run, c.bounds)) {
        const from = p.along0, to = p.along0 + polyLength(Float64Array.from(p.pts.flat()));
        if (!clear) { coveredDrain(c, whole, hw, k + r0, from, to, p.end, cover); continue; }
        for (let i = 0; i < clear.length; i += 2) {
          const f = Math.max(from, clear[i]), t = Math.min(to, clear[i + 1]);
          if (t - f < 0.3) continue;
          coveredDrain(c, whole, hw, k + r0, f, t, p.end && t >= to - 1e-6, cover, (f > from + 1e-6 ? 1 : 0) | (t < to - 1e-6 ? 2 : 0));
        }
      }
    }
    return;
  }
  for (const p of clipLine(a.pts, c.bounds, a.gaps)) {
    const part = Float64Array.from(p.pts.flat()), clear = clearOfRails(part, hw), cp = capsOf(p);
    if (!clear) { channel(c, part, hw, a.kind === 2, cp); continue; }
    const len = polyLength(part);
    for (let i = 0; i < clear.length; i += 2) {
      const f = clear[i], t = clear[i + 1];
      channel(c, slice(part, f, t), hw, a.kind === 2, (f > 1e-6 ? 1 : cp & 1) | (t < len - 1e-6 ? 2 : cp & 2));
    }
  }
}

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

/** the sunk level crossings' tables near a chunk (src/rail/crossings.ts: the old lines in town), as areas cut out of the
 *  road's own surface under them. Such a table lies 12 mm over the road, and the road is drawn a little towards the eye
 *  to stay over the terrain (src/main.ts roadMat's depth offset): from a few metres off it won, in jagged patches through
 *  the paving (Beach Road, 11 Dec 2026). Cut along the table's rows to the ramps' middle, 6 mm over the road, so no
 *  ground shows at its edge and the road still covers the ramps' feet; from one road edge to the other, as the table */
function crossingTables(c: Ctx): SurfArea[] {
  const X = CROSSINGS;
  if (!X) return [];
  const [x0, y0, x1, y1] = c.bounds, b = X.box, out: SurfArea[] = [], p = [0, 0];
  for (let i = 0; i < X.n; i++) {
    if (!(X.drop[i] > 0) || b[i * 4] > x1 + 2 || b[i * 4 + 2] < x0 - 2 || b[i * 4 + 1] > y1 + 2 || b[i * 4 + 3] < y0 - 2) continue;
    const w = (X.T[i] + X.D[i]) / 2, a = X.a[i], e = X.b[i], k = X.k[i], n = Math.max(2, Math.ceil((e - a) / 0.75));
    const left: [number, number][] = [], right: [number, number][] = [];
    for (let j = 0; j <= n; j++) {
      const sj = a + (j / n) * (e - a);
      X.point(i, sj + k * w, w, p); left.push([p[0], p[1]]);
      X.point(i, sj - k * w, -w, p); right.push([p[0], p[1]]);
    }
    out.push({ id: `xtable${i}`, mat: 0, rings: [[...left, ...right.reverse()]] });
  }
  return out;
}

/** the strips of track through the railway crossings near a chunk (src/rail/crossings.ts strip), as surfaces cutting
 *  the city's raised sidewalks: a sidewalk stops at the track, faced there, instead of running on over the rails 13 cm
 *  up (L4, 10 Dec: its face showed black once the kerb was broken there) */
function crossingAreas(c: Ctx): SurfArea[] {
  const X = CROSSINGS;
  if (!X) return [];
  const [x0, y0, x1, y1] = c.bounds, b = X.box, out: SurfArea[] = [], st = [0, 0, 0], p = [0, 0];
  for (let i = 0; i < X.n; i++) {
    if (b[i * 4] > x1 + 2 || b[i * 4 + 2] < x0 - 2 || b[i * 4 + 1] > y1 + 2 || b[i * 4 + 3] < y0 - 2) continue;
    X.strip(i, st);
    const left: [number, number][] = [], right: [number, number][] = [];
    for (let d = st[0]; ; d = Math.min(st[1], d + 2)) {
      X.point(i, d, st[2], p); left.push([p[0], p[1]]);
      X.point(i, d, -st[2], p); right.push([p[0], p[1]]);
      if (d >= st[1]) break;
    }
    out.push({ id: `xing${i}`, mat: 0, rings: [[...left, ...right.reverse()]] });
  }
  return out;
}

/** a drain line's stretches clear of the railway crossings it passes (src/rail/crossings.ts across: a culvert carries it
 *  under the track, its ends either side capped), as from, to pairs along it; null where it crosses none */
/** a railway line's ballast carried on from its ends to just clear of the table of a crossing it stops at or short of
 *  (Crossings.reachTable), along the crossing's line, or its end drawn back there when it lies within the table; its
 *  ends on the chunk's border left as they are */
function toTables(c: Ctx, pts: Float64Array): Float64Array {
  const X = CROSSINGS, n = pts.length / 2;
  if (!X || n < 2) return pts;
  const [x0, y0, x1, y1] = c.bounds, r = [0, 0, 0], p = [0, 0];
  const on = (x: number, y: number) => Math.abs(x - x0) < 0.05 || Math.abs(x - x1) < 0.05 || Math.abs(y - y0) < 0.05 || Math.abs(y - y1) < 0.05;
  /** the points to put past end `e` (its neighbour `q`), and whether `e` itself goes (drawn back: the one point instead) */
  const at = (e: number, q: number): { add: number[]; drop: boolean } => {
    const x = pts[2 * e], y = pts[2 * e + 1], none = { add: [], drop: false };
    if (on(x, y)) return none;
    let ux = x - pts[2 * q], uy = y - pts[2 * q + 1];
    const l = Math.hypot(ux, uy) || 1; ux /= l; uy /= l;
    const i = X.reachTable(x, y, ux, uy, BALLAST.crest, r);
    if (i < 0) return none;
    if (r[2] < 0) {
      // (drawn back no further than the point before it)
      if (Math.abs(r[1] - r[0]) >= l - 0.05) return none;
      X.point(i, r[1], 0, p);
      return { add: [p[0], p[1]], drop: true };
    }
    const add: number[] = [], m = Math.max(1, Math.ceil(Math.abs(r[1] - r[0]) / 2));
    for (let j = 1; j <= m; j++) { X.point(i, r[0] + (r[1] - r[0]) * (j / m), 0, p); add.push(p[0], p[1]); }
    return { add, drop: false };
  };
  const h = at(0, 1), t = at(n - 1, n - 2);
  if (!h.add.length && !t.add.length) return pts;
  const body = pts.subarray(h.drop ? 2 : 0, t.drop ? pts.length - 2 : pts.length);
  const out = new Float64Array(h.add.length + body.length + t.add.length);
  // (the head's points in reverse: from the table back to the line's first point)
  for (let j = h.add.length / 2 - 1, o = 0; j >= 0; j--, o += 2) { out[o] = h.add[2 * j]; out[o + 1] = h.add[2 * j + 1]; }
  out.set(body, h.add.length); out.set(t.add, h.add.length + body.length);
  return out;
}

const XCUT: number[] = [];
function clearOfRails(pts: Float64Array, hw: number): number[] | null {
  if (!CROSSINGS) return null;
  CROSSINGS.across(pts, hw + 0.3, XCUT);
  if (!XCUT.length) return null;
  const total = polyLength(pts), out: number[] = [];
  let s = 0;
  for (let i = 0; i < XCUT.length; i += 2) {
    if (XCUT[i] - s >= 0.5) out.push(s, XCUT[i]);
    s = Math.max(s, XCUT[i + 1]);
  }
  if (total - s >= 0.5) out.push(s, total);
  return out;
}

/** the drain's look into its concrete from here on */
function drainLookOn(c: Ctx, k: number): void { if (c.dconc) roadKernel().look(packConcrete(drainLook(k))); }
/** an open U-channel (or a V-shaped earth ditch), `caps` its ends that are the drain's own: wasm/accra-gen/src/roads/
 *  detail.rs `channel` */
function channel(c: Ctx, pts: Float64Array, hw: number, ditch: boolean, caps = 3): void {
  stage(pts);
  roadKernel().channel(c.m.k, pts.length / 2, hw, ditch, caps);
}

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

/** a covered drain, or the part of it whose slabs start `from` .. `to` m along (`last`: its part is the drain's last),
 *  `cover` the editor's kind per stretch, `ends` where it stops for a railway's culvert: detail.rs `covered` */
function coveredDrain(c: Ctx, pts: Float64Array, hw: number, k: number, from = 0, to = Infinity, last = true, cover?: readonly number[] | null, ends = 0): void {
  stage(pts);
  roadKernel().covered(c.m.k, pts.length / 2, hw, k, from, to, last, cover ? Uint8Array.from(cover) : NO_COVER, ends);
}
const NO_COVER = new Uint8Array(0);

/** sleepers every 0.62 m, 0.24 to 0.36 m up and bedded in the ballast to 3 cm under their tops (BALLAST), and the two
 *  rails on them: over the ground, or over the formation's heights `zs` at the vertices (a railway up on a bridge or a
 *  bank) */
function sleepersAndRails(c: Ctx, s: Solid, pts: Float64Array, gauge: number, zs?: Float64Array): void {
  const total = polyLength(pts);
  const sl: Rgb = [150, 146, 138], steel: Rgb = [96, 88, 80];
  const zAt = zs ? heightsAlong(pts, zs) : null;
  for (let d = 0.3; d < total; d += 0.62) {
    const p = at(pts, d);
    if (!p) break;
    const [x, y, nx, ny] = p;
    const tx = ny, ty = -nx;                          // along the track
    const h = (zAt ? zAt(d) : H(c, x, y) - (CROSSINGS ? CROSSINGS.dropAt(x, y) : 0)) + 0.24;
    const hl = 1.25, ht = 0.11;
    const corners = [[-hl, -ht], [hl, -ht], [hl, ht], [-hl, ht]].map(([a, b]) => [x + nx * a + tx * b, y + ny * a + ty * b]);
    const top = corners.map(([X, Y]) => s.v(X, Y, h + 0.12, L.concreteOld, sl));
    const bot = corners.map(([X, Y]) => s.v(X, Y, h + 0.06, L.concreteOld, sl));      // (the rest is in the ballast)
    s.quad(top[0], top[3], top[2], top[1]);           // corners run clockwise in map view
    for (let k = 0; k < 4; k++) { const k2 = (k + 1) % 4; s.quad(bot[k2], bot[k], top[k], top[k2]); }
  }
  const rp = zAt ? pts : nearDrops(pts);
  for (const sgn of [-1, 1]) {
    let prev: number[] | null = null;
    walk(c, rp, (x, y, nx, ny, a, h) => {
      const X = x + nx * sgn * gauge / 2, Y = y + ny * sgn * gauge / 2, z = (zAt ? zAt(a) : h - (CROSSINGS ? CROSSINGS.dropAt(x, y) : 0)) + 0.51;
      const cur = [s.v(X + nx * 0.035, Y + ny * 0.035, z - 0.15, L.concreteOld, steel), s.v(X + nx * 0.035, Y + ny * 0.035, z, L.concreteOld, steel),
        s.v(X - nx * 0.035, Y - ny * 0.035, z, L.concreteOld, steel), s.v(X - nx * 0.035, Y - ny * 0.035, z - 0.15, L.concreteOld, steel)];
      if (prev) for (const [a, b] of [[0, 1], [1, 2], [2, 3]] as const) { s.quad(prev[a], cur[a], cur[b], prev[b]); s.quad(prev[a], prev[b], cur[b], cur[a]); }
      prev = cur;
    });
  }
}
