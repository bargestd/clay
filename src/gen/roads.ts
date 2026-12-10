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
import earcut from 'earcut';
import { hash32, rand01 } from '../core/hash';
import type { ChunkSlice, DecodedPack, RoadData } from '../data/pack';
import type { BlockEdits, CityDrainLine, FurnEdit, KerbEdit, MarkingEdit, MarkingLine, MarkStyle, PaveLook, SurfArea, SurfEdit } from '../data/worldEdits';
import { cityFade, decalOf, fadeOfWear, gapUnits, markWidth, MDK, sizeByte, styleOfLine } from './markings';
import { clipLine, clipRings, runsOf, type LinePiece } from './clip';
import { roadPockets } from './pockets';
import { BED_N, levelChunk, MESH_STEP, MeshGround, RoadBed, type TerrainSampler } from './terrainSampler';
import { DropField } from './drops';
import { drainFloorAt, overDrain } from './lines';
import { buildBridges, bridgesNear, bridgesOn, type BridgeEnv, type ConcSink } from '../bridges/build';
import { LOOK_BYTES, packConcrete } from '../surface/look';
import { drainLook } from './drainLook';
import { cityWiresAt } from '../data/powerLines';
import type { RoadZone } from '../roads/types';
import { buildDeck, deckJoints, makeDeck, resolveDecks, type Deck, type DeckEnv } from './deck';
import { DECAL_Y, DECK_DROP, DK, GRATE_L, GRATE_W, HUMP, L, ROAD_Y, SIDEWALK_UP, TABLE, type Rgb } from './roadKinds';

export { DK, L };

/** pack.py LINE_KIND */
const LK = { kerb: 0, kerbPainted: 1, drainOpen: 10, drainSlab: 11, ditch: 12, drainCrossing: 13, centreDash: 20, centreSolid: 21, laneDash: 22, edge: 23, stop: 24, zebra: 25, rut: 26, arrow: 27, rail: 30, guardrail: 31, barrier: 32, axis: 40 } as const;
/** furniture types (roads.py F): `speedBump` is a speed ramp as Ghana lays them (a paved table: speedTable), `speedHump`
 *  the asphalt hump the editor may choose instead (speedHump); `rampSign` the warning sign this makes for each (no pack
 *  holds one: roads.py F stops at 33) */
export const FT = { streetlightDouble: 1, streetlightSolar: 2, busStopPole: 10, speedBump: 17, rampSign: 32, speedHump: 33 } as const;
/** a speed ramp of either style: its variant byte is its road's width (dm), its height the road's */
const isRamp = (type: number): boolean => type === FT.speedBump || type === FT.speedHump;
/** the utility poles' types (roads.py F) */
const PROP_UTILITY = 3, PROP_UTILITY_LAMP = 4;
/** a quantised point (the pack's 16-bit pair) as one number */
const qKey = (qx: number, qy: number) => (qx + 32768) * 65536 + (qy + 32768);
/** the roadside trade and advertising placed by rule (roads.py F: billboards 12 and 13, kiosks 14 and 15, umbrella
 *  stalls 16): they give way where `clear` says (a fuel station's forecourt, its totem and signs: src/fuel) */
const isTrade = (type: number): boolean => type >= 12 && type <= 16;

/** over the ground (m): a laterite shoulder (beside the carriageway, never under it: roads.py cuts it away), a kerb's
 *  top over the road, a raised sidewalk's top (the road as it was, 5 cm up, kept the same steps over it) */
const SHOULDER_Y = ROAD_Y, KERB_H = 0.15, KERB_W = 0.18, SIDEWALK_Y = ROAD_Y + SIDEWALK_UP;
/** a dropped kerb's upstand over the road where it is flush (m) */
const FLUSH = 0.012;
/** a median island's top: soil or paving a few centimetres under its kerbs' tops */
const MEDIAN_Y = ROAD_Y + 0.06;
/** a half-battered kerbstone's section: metres back from the road face, metres above the road surface */
/** a kerb inlet's opening (m): its width along the kerb and its height over the road (the kerb's top 5 cm over it, a
 *  lintel) */
const INLET = { w: 0.75, h: 0.1 } as const;
/** how far back from the road the kerb's face is at height `z` over it (KERB_PROFILE's face) */
function kerbFaceAt(z: number): number {
  for (let j = 1; j < KERB_PROFILE.length; j++) {
    const [o0, z0] = KERB_PROFILE[j - 1], [o1, z1] = KERB_PROFILE[j];
    if (z <= z1) return z1 > z0 ? o0 + (o1 - o0) * Math.max(0, (z - z0) / (z1 - z0)) : o0;
  }
  return KERB_PROFILE[KERB_PROFILE.length - 2][0];
}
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
const KERB_PROFILE: [number, number][] = [[0, -0.02], [0.004, 0.072], [0.02, 0.122], [0.036, 0.143], [0.058, KERB_H], [KERB_W, KERB_H], [KERB_W, -0.1]];
/** draping tolerances (m) against the ground as drawn (MeshGround): how far a surface may dip under it (the road's
 *  depth offset hides that much from a metre or two away) and stand over it (at its edge, an edge a few millimetres
 *  high), and the same for the lines laid on the surfaces: markings (DECAL_Y over the road covers a line under and a
 *  surface over), kerbs (their foot 2 cm into the ground), drains, rails. Measured 5 Nov 2026 (tools/roads/flushprof.mjs,
 *  High, Tantra Hills): lines held to 1 mm under and 4 mm over drew 0.70 M marking triangles in range, at 6 and 12 mm
 *  0.48 M, beside 0.60 M in the surfaces (worklog flush-roads-session.md) */
const SURF_UNDER = 0.002, SURF_OVER = 0.005, LINE_UNDER = 0.006, LINE_OVER = 0.012;
/** grid levels: 7.8125 m (the terrain's finest LOD) times 2^k */
const LEVELS = 4;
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
 *  ends: east, north, height for each corner, absolute) */
export interface Pits { open: number[]; tris: number[] }
/** `up`: the decks over an open drain the editor drew (drawn before the drains' stencil mask, so it never cuts them) */
export interface RoadBase { surface: SolidMesh | null; up: SolidMesh | null; decals: DecalMesh | null; genMs: number;
  /** the bridges' concrete with their looks (Quality.concrete; absent: in `surface`) */
  conc?: ConcMesh | null;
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
  out(): Uint8Array { return this.a.slice(0, this.n); }
}
class U32 {
  a = new Uint32Array(8192); n = 0;
  push3(x: number, y: number, z: number): void {
    if (this.n + 3 > this.a.length) { const b = new Uint32Array(this.a.length * 2); b.set(this.a); this.a = b; }
    this.a[this.n++] = x; this.a[this.n++] = y; this.a[this.n++] = z;
  }
  out(): Uint32Array { return this.a.slice(0, this.n); }
}

class Bounds3 {
  min = [Infinity, Infinity, Infinity]; max = [-Infinity, -Infinity, -Infinity];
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
const CONC_TURN = Math.cos(30 * Math.PI / 180);
const CONC_WRAP = 1024;
export class ConcSolid implements ConcSink {
  p = new F32(); c = new U8(); la = new U8(); lb = new U8(); lc = new U8(); hg = new F32(); b = new Bounds3();
  /** the faces as given: four corners each (the fourth -1: a triangle) */
  f: number[] = [];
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
  /** the face's top onto its corners (d < 0: a triangle) */
  private face(a: number, b: number, c: number, d: number): void {
    const p = this.p.a, t = this.hg.a;
    const m = Math.max(p[a * 3 + 1], p[b * 3 + 1], p[c * 3 + 1], d >= 0 ? p[d * 3 + 1] : -Infinity);
    if (m > t[a * 2 + 1]) t[a * 2 + 1] = m;
    if (m > t[b * 2 + 1]) t[b * 2 + 1] = m;
    if (m > t[c * 2 + 1]) t[c * 2 + 1] = m;
    if (d >= 0 && m > t[d * 2 + 1]) t[d * 2 + 1] = m;
    this.f.push(a, b, c, d);
  }
  tri(a: number, b: number, c: number): void { this.face(a, b, c, -1); }
  quad(a: number, b: number, c: number, d: number): void { this.face(a, b, c, d); }
  out(): ConcMesh | null {
    const F = this.f, nf = F.length / 4;
    if (!nf) return null;
    const p = this.p.a, t = this.hg.a, nv = this.nv;
    // ---- each face's direction (three.js axes): an upright face's along it, as the shader's ((n.z, -n.x) of its normal
    // level); a top's or soffit's along its longest edge (the deck's way on a deck, a cap's on a cap: the formwork's
    // grain follows it), one way round (x, then z, rising) so a face gets the same in every chunk; none for a sliver
    const dx = new Float32Array(nf), dz = new Float32Array(nf), kind = new Uint8Array(nf);
    for (let f = 0; f < nf; f++) {
      const a = F[f * 4], b = F[f * 4 + 1], c = F[f * 4 + 2], d = F[f * 4 + 3];
      // (the diagonals' cross for a quad, (b - a) x (c - a) for a triangle: the normal of a face a little out of plane too)
      const e0 = a, e1 = d >= 0 ? c : b, g0 = d >= 0 ? b : a, g1 = d >= 0 ? d : c;
      const ux = p[e1 * 3] - p[e0 * 3], uy = p[e1 * 3 + 1] - p[e0 * 3 + 1], uz = p[e1 * 3 + 2] - p[e0 * 3 + 2];
      const vx = p[g1 * 3] - p[g0 * 3], vy = p[g1 * 3 + 1] - p[g0 * 3 + 1], vz = p[g1 * 3 + 2] - p[g0 * 3 + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const hl = Math.sqrt(nx * nx + nz * nz), nl = Math.sqrt(nx * nx + ny * ny + nz * nz);
      if (nl < 1e-9) continue;
      if (Math.abs(ny) <= 0.7 * nl && hl > 1e-9) { kind[f] = 1; dx[f] = nz / hl; dz[f] = -nx / hl; continue; }
      if (Math.abs(ny) <= 0.7 * nl) continue;
      let bx = 0, bz = 0, bl = 0;
      for (let k = 0; k < 4; k++) {
        const i0 = F[f * 4 + k], i1 = F[f * 4 + (k + 1) % 4] >= 0 && k < 3 ? F[f * 4 + k + 1] : F[f * 4];
        if (i0 < 0) continue;
        const ex = p[i1 * 3] - p[i0 * 3], ez = p[i1 * 3 + 2] - p[i0 * 3 + 2], el = ex * ex + ez * ez;
        if (el > bl) { bl = el; bx = ex; bz = ez; }
      }
      if (bl < 1e-8) continue;
      const l = Math.sqrt(bl), sg = bx < -1e-6 * l || (Math.abs(bx) <= 1e-6 * l && bz < 0) ? -1 : 1;
      kind[f] = 2; dx[f] = sg * bx / l; dz[f] = sg * bz / l;
    }
    // ---- places: the vertices welded by place, to the centimetre (an open-addressed table of the first vertex at each:
    // integers all through, no map or key the size of a double, so it stays a millisecond or two a chunk)
    const x0 = this.b.min[0], y0 = this.b.min[1], z0 = this.b.min[2];
    const place = new Int32Array(nv), qx = new Int32Array(nv), qy = new Int32Array(nv), qz = new Int32Array(nv);
    let cap = 16;
    while (cap < nv * 2) cap <<= 1;
    const tab = new Int32Array(cap).fill(-1), cm = cap - 1;
    for (let v = 0; v < nv; v++) {
      const X = Math.round((p[v * 3] - x0) * 100), Y = Math.round((p[v * 3 + 1] - y0) * 100), Z = Math.round((p[v * 3 + 2] - z0) * 100);
      qx[v] = X; qy[v] = Y; qz[v] = Z;
      let h = (Math.imul(X, 73856093) ^ Math.imul(Y, 19349663) ^ Math.imul(Z, 83492791)) & cm;
      for (;;) {
        const w = tab[h];
        if (w < 0) { tab[h] = v; place[v] = v; break; }
        if (qx[w] === X && qy[w] === Y && qz[w] === Z) { place[v] = w; break; }
        h = (h + 1) & cm;
      }
    }
    // the faces at each place (only those with a direction), as one list in place order
    const at0 = new Int32Array(nv + 1);
    for (let f = 0; f < nf; f++) if (kind[f]) for (let k = 0; k < 4; k++) { const v = F[f * 4 + k]; if (v >= 0) at0[place[v] + 1]++; }
    for (let i = 0; i < nv; i++) at0[i + 1] += at0[i];
    const fill = at0.slice(0, nv), atF = new Int32Array(at0[nv]);
    for (let f = 0; f < nf; f++) if (kind[f]) for (let k = 0; k < 4; k++) { const v = F[f * 4 + k]; if (v >= 0) atF[fill[place[v]]++] = f; }
    // ---- the strips: faces of one kind sharing a corner's place and turned less than CONC_TURN (an upright face from its
    // neighbour, a top or soffit from the strip's first face); each corner's metres kept on its face (cu: a pair in UW)
    const strip = new Int32Array(nf).fill(-1), cu = new Int32Array(nf * 4).fill(-1);
    const seen = new Int32Array(nv).fill(-1), seenAt = new Int32Array(nv), queue = new Int32Array(nf);
    const UW = new F32();
    const wrap = (x: number) => x - Math.floor(x / CONC_WRAP) * CONC_WRAP;
    let ns = 0;
    for (let f0 = 0; f0 < nf; f0++) {
      if (!kind[f0] || strip[f0] >= 0) continue;
      const sid = ns++;
      strip[f0] = sid;
      const v0 = F[f0 * 4], X0 = p[v0 * 3], Z0 = p[v0 * 3 + 2], hz = kind[f0] === 2;
      // (a top's or soffit's strip: one direction, its first face's, and its places the world's turned to it. Carried
      // from face to face across a curved deck they came to a corner by paths of different lengths, and the faces
      // between sheared until the scan was streaks)
      const sx = dx[f0], sz = dz[f0], a0 = wrap(X0 * sx + Z0 * sz), b0 = hz ? wrap(-X0 * sz + Z0 * sx) : 0;
      seen[place[v0]] = sid; seenAt[place[v0]] = UW.n >> 1; UW.push2(a0, b0);
      let qn = 0;
      queue[qn++] = f0;
      for (let qi = 0; qi < qn; qi++) {
        const f = queue[qi];
        // (an upright face: a corner known, the face's others from it along the face's own direction)
        let kv = -1, ki = 0;
        if (!hz) for (let k = 0; k < 4 && kv < 0; k++) { const v = F[f * 4 + k]; if (v >= 0 && seen[place[v]] === sid) { kv = v; ki = seenAt[place[v]]; } }
        for (let k = 0; k < 4; k++) {
          const v = F[f * 4 + k];
          if (v < 0) continue;
          const P = place[v];
          if (seen[P] !== sid) {
            seen[P] = sid; seenAt[P] = UW.n >> 1;
            if (hz) {
              const ex = p[v * 3] - X0, ez = p[v * 3 + 2] - Z0;
              UW.push2(a0 + ex * sx + ez * sz, b0 - ex * sz + ez * sx);
            } else {
              const ex = p[v * 3] - p[kv * 3], ez = p[v * 3 + 2] - p[kv * 3 + 2];
              UW.push2(UW.a[ki * 2] + ex * dx[f] + ez * dz[f], 0);
            }
          }
          cu[f * 4 + k] = seenAt[P];
          for (let j = at0[P], je = at0[P + 1]; j < je; j++) {
            const g = atF[j];
            if (strip[g] >= 0 || kind[g] !== kind[f]) continue;
            // (an upright face joins its neighbour turned less than CONC_TURN; a top or soffit the strip's first face,
            // its longest edge either way round)
            if (hz) { if (Math.abs(dx[g] * sx + dz[g] * sz) < CONC_TURN) continue; }
            else if (dx[g] * dx[f] + dz[g] * dz[f] < CONC_TURN) continue;
            strip[g] = sid; queue[qn++] = g;
          }
        }
      }
    }
    // ---- the vertices again, one for each strip a vertex is in (a short list a vertex: the strips it was made for)
    const P = new F32(), C = new U8(), A = new U8(), B = new U8(), Cc = new U8(), U = new F32(), I = new U32();
    const head = new Int32Array(nv).fill(-1), nSid = new Int32Array(nf * 4), nOut = new Int32Array(nf * 4), nNext = new Int32Array(nf * 4);
    let n = 0;
    const L1 = this.la.a, L2 = this.lb.a, L3 = this.lc.a, col = this.c.a, uw = UW.a;
    let hs = new Uint16Array(nv * 4);
    const vert = (v: number, sid: number, ui: number): number => {
      for (let e = head[v]; e >= 0; e = nNext[e]) if (nSid[e] === sid) return nOut[e];
      const o = n++;
      nSid[o] = sid; nOut[o] = o; nNext[o] = head[v]; head[v] = o;
      P.push3(p[v * 3], p[v * 3 + 1], p[v * 3 + 2]); C.push3(col[v * 3], col[v * 3 + 1], col[v * 3 + 2]);
      A.push4(L1[v * 4], L1[v * 4 + 1], L1[v * 4 + 2], L1[v * 4 + 3]); B.push4(L2[v * 4], L2[v * 4 + 1], L2[v * 4 + 2], L2[v * 4 + 3]);
      Cc.push4(L3[v * 4], L3[v * 4 + 1], L3[v * 4 + 2], L3[v * 4 + 3]);
      if (o * 2 + 2 > hs.length) { const h2 = new Uint16Array(hs.length * 2); h2.set(hs); hs = h2; }
      hs[o * 2] = Math.min(65535, Math.max(0, Math.round(t[v * 2] * 100)));
      hs[o * 2 + 1] = Math.min(65535, Math.max(0, Math.round((t[v * 2 + 1] - p[v * 3 + 1]) * 100)));
      if (ui >= 0) U.push2(uw[ui * 2], uw[ui * 2 + 1]); else U.push2(0, 0);
      return o;
    };
    for (let f = 0; f < nf; f++) {
      const sid = strip[f], c4 = f * 4;
      const a = vert(F[c4], sid, cu[c4]), b = vert(F[c4 + 1], sid, cu[c4 + 1]), c = vert(F[c4 + 2], sid, cu[c4 + 2]);
      I.push3(a, b, c);
      if (F[c4 + 3] >= 0) { const d = vert(F[c4 + 3], sid, cu[c4 + 3]); I.push3(a, c, d); }
    }
    return { positions: P.out(), colors: C.out(), lookA: A.out(), lookB: B.out(), lookC: Cc.out(), heights: hs.slice(0, n * 2), along: U.out(), indices: I.out(), bounds: this.b.out() };
  }
}

class Decals {
  p = new F32(); uv = new F32(); prm = new U8(); i = new U32(); b = new Bounds3();
  nv = 0;
  /** u: metres along, w: across (-1..1, or 0..1 for blobs and dust), params: kind, fade, seed, size */
  v(x: number, y: number, h: number, u: number, w: number, kind: number, fade: number, seed: number, size: number): number {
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
  out(): DecalMesh | null {
    if (!this.i.n) return null;
    return { positions: this.p.out(), uvs: this.uv.out(), params: this.prm.out(), indices: this.i.out(), bounds: this.b.out() };
  }
}

// ------------------------------------------------------------------------------------------------ terrain grid
/**
 * A terrain LOD grid in grid units: u = (x - x0) / step, v = (y1 - y) / step. Its triangles are bounded by the lines
 * u = k, v = k and u + v = k (every patch cell is split along tr-bl); coarser levels' lines are a subset of finer ones'.
 */
class Grid {
  readonly x0: number; readonly y1: number; readonly inv: number; readonly step: number;
  constructor(t: TerrainSampler, level: number) {
    const g = t.t.detail;
    this.x0 = g.bounds[0]; this.y1 = g.bounds[3];
    this.step = MESH_STEP * 2 ** level;
    this.inv = 1 / this.step;
  }
  f(fam: number, x: number, y: number): number {
    const u = (x - this.x0) * this.inv, v = (this.y1 - y) * this.inv;
    return fam === 0 ? u : fam === 1 ? v : u + v;
  }
}

const EPS = 1e-7;

/** Split a convex polygon (flat x,y) on f(fam) = k; intersections are computed in a canonical edge order. */
function splitConvex(g: Grid, poly: number[], fam: number, k: number): [number[], number[]] {
  const a: number[] = [], b: number[] = [];
  const n = poly.length / 2;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const xi = poly[2 * i], yi = poly[2 * i + 1], xj = poly[2 * j], yj = poly[2 * j + 1];
    let fi = g.f(fam, xi, yi) - k, fj = g.f(fam, xj, yj) - k;
    if (Math.abs(fi) < EPS) fi = 0;
    if (Math.abs(fj) < EPS) fj = 0;
    if (fi <= 0) a.push(xi, yi);
    if (fi >= 0) b.push(xi, yi);
    if ((fi < 0 && fj > 0) || (fi > 0 && fj < 0)) {
      // the same numbers whichever neighbour computes this edge, so shared vertices weld
      const swap = xi > xj || (xi === xj && yi > yj);
      const x0 = swap ? xj : xi, y0 = swap ? yj : yi, f0 = swap ? fj : fi;
      const x1 = swap ? xi : xj, y1 = swap ? yi : yj, f1 = swap ? fi : fj;
      const t = f0 / (f0 - f1);
      const x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
      a.push(x, y); b.push(x, y);
    }
  }
  return [a, b];
}

/** Pieces of a convex polygon that each lie inside a single terrain triangle. */
function gridPieces(g: Grid, poly: number[]): number[][] {
  let cur = [poly];
  for (let fam = 0; fam < 3; fam++) {
    const next: number[][] = [];
    for (const p of cur) {
      let lo = Infinity, hi = -Infinity;
      for (let i = 0; i < p.length; i += 2) { const f = g.f(fam, p[i], p[i + 1]); if (f < lo) lo = f; if (f > hi) hi = f; }
      let rest = p;
      for (let k = Math.floor(lo + EPS) + 1; k <= Math.ceil(hi - EPS) - 1; k++) {
        const [a, b] = splitConvex(g, rest, fam, k);
        if (a.length >= 6) next.push(a);
        rest = b;
      }
      if (rest.length >= 6) next.push(rest);
    }
    cur = next;
  }
  return cur;
}

/** Parameters t in (0, 1) where segment p0-p1 crosses a terrain triangle edge, sorted. */
function crossings(g: Grid, x0: number, y0: number, x1: number, y1: number, out: number[]): number[] {
  out.length = 0;
  for (let fam = 0; fam < 3; fam++) {
    const f0 = g.f(fam, x0, y0), f1 = g.f(fam, x1, y1);
    if (Math.abs(f1 - f0) < 1e-9) continue;
    const lo = Math.min(f0, f1), hi = Math.max(f0, f1);
    for (let k = Math.floor(lo + EPS) + 1; k <= Math.ceil(hi - EPS) - 1; k++) {
      const t = (k - f0) / (f1 - f0);
      if (t > 1e-6 && t < 1 - 1e-6) out.push(t);
    }
  }
  return out.sort((a, b) => a - b);
}

// ------------------------------------------------------------------------------------------------ helpers
interface Ctx { rd: RoadData; ox: number; oy: number; q: number; t: TerrainSampler; g: Grid[]; bounds: [number, number, number, number]; seed: number;
  /** a chunk with sculpting: the grid of the terrain's level over sculpted ground (half the finest's spacing), level -1
   *  here; everywhere else null, and nothing is split finer than the finest level */
  fine: Grid | null;
  /** the ground as the terrain draws it, laid flat under this chunk's roads (`bed`), which everything here is laid on (H) */
  m: MeshGround;
  bed: Float32Array | null;
  /** what the chunk's reshaped kerbs lay beside them (kerbFills), made once with the bed and kept with it */
  fills: KerbFill[];
  /** drape on the ground as it was beside a cutting (a ring's surface over the cutting it bridges: pack kind 3) */
  high: boolean;
  /** the surfaces drawn in the editor that cut the city's away under them, and the dropped kerbs (null: none near) */
  cut: Cutter | null; drop: DropField | null;
  /** whether the polygon being draped is the city's (cut by the drawn surfaces) and raised (lowered by the drops) */
  useCut: boolean; useDrop: boolean;
  /** the open drains' openings and insides, when the chunk is made as collision (null: drawn) */
  pits: Pits | null;
  /** the road drains' concrete (Quality.concrete: their own mesh with their look, DrainConc; else the detail's solid) */
  dconc?: DrainConc | null;
  /** covered drains' tops for their own shader (Quality.drainCover; null: painted on the detail's solid) */
  cover?: CoverSolid | null }

function makeCtx(p: DecodedPack, s: ChunkSlice, centre: [number, number], chunk: number, t: TerrainSampler, salt: number,
  edits?: BlockEdits, round?: readonly (BlockEdits | undefined)[]): Ctx {
  const [ox, oy] = centre;
  const c: Ctx = { rd: p.roads!, ox, oy, q: p.quant, t, m: null as unknown as MeshGround, bed: null, fills: [], g: Array.from({ length: LEVELS }, (_, k) => new Grid(t, k)),
    fine: t.sculpt?.tile(s.ci, s.cj) ? new Grid(t, -1) : null,
    bounds: [ox - chunk / 2, oy - chunk / 2, ox + chunk / 2, oy + chunk / 2],
    seed: hash32((Math.imul(s.ci, 4099) ^ Math.imul(s.cj, 131) ^ salt) >>> 0), high: false, cut: null, drop: null, useCut: false, useDrop: false, pits: null };
  c.bed = bedOf(c, p, s, edits, round);
  let rb: RoadBed | null = null;
  if (c.bed) {
    rb = new RoadBed(t.t.detail.bounds);
    rb.set(s.ci, s.cj, c.bed);
  }
  c.m = new MeshGround(t, rb);
  return c;
}

// ------------------------------------------------------------------------------------------------ the ground under the roads
/** The ground laid flat under a chunk's roads (Kobina, 5 Nov 2026): the corners of the terrain mesh's cells that any
 *  surface the road generators lay on the ground touches (carriageways, shoulders, rings, medians, sidewalks, as the
 *  editor left them, and the surfaces drawn in the editor, flat or raised), each block of them flat within FLAT_TOL laid
 *  on its two triangles (terrainSampler.ts levelChunk). The same for the road base, the street detail and the
 *  collision of a chunk, made once a worker: kept by pack (weakly: a pack the workers' cache lets go takes its tiles with
 *  it) and chunk, for as long as the chunk's edits are the same objects. */
type BedEntry = { e: BlockEdits | undefined; r: readonly (BlockEdits | undefined)[] | undefined; tile: Float32Array | null; fills: KerbFill[] };
const beds = new WeakMap<DecodedPack, Map<number, BedEntry>>();
function bedOf(c: Ctx, p: DecodedPack, s: ChunkSlice, edits?: BlockEdits, round?: readonly (BlockEdits | undefined)[]): Float32Array | null {
  const same = (a?: readonly (BlockEdits | undefined)[], b?: readonly (BlockEdits | undefined)[]) =>
    a === b || (!!a && !!b && a.length === b.length && a.every((x, i) => x === b[i]));
  let byChunk = beds.get(p);
  if (!byChunk) beds.set(p, (byChunk = new Map()));
  const key = s.ci * 4096 + s.cj, hit = byChunk.get(key);
  if (hit && hit.e === edits && same(hit.r, round)) { c.fills = hit.fills; return hit.tile; }
  const W = BED_N + 1, mask = new Uint8Array(W * W);
  const [x0, , , y1] = c.bounds;
  let any = false;
  const mark = (rings: Float64Array[]) => { if (rings[0] && rings[0].length >= 6) { markRing(mask, rings[0], x0, y1); any = true; } };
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
  const tile = any ? levelChunk(c.t, Math.round((x0 - d[0]) / MESH_STEP), Math.round((d[3] - y1) / MESH_STEP), mask) : null;
  byChunk.set(key, { e: edits, r: round, tile, fills });
  return tile;
}

/** the ground laid flat under this chunk's roads, as the road base and the street detail lay their surfaces on it
 *  (null: none): for the collision's ground (src/gen/collide.ts) */
export function roadBed(p: DecodedPack, s: ChunkSlice, centre: [number, number], chunk: number, t: TerrainSampler,
  edits?: BlockEdits, round?: readonly (BlockEdits | undefined)[]): Float32Array | null {
  return p.roads ? makeCtx(p, s, centre, chunk, t, 0, edits, round).bed : null;
}

/** Mark the corners of the mesh cells a ring touches (the cells its edges pass through and those whose centre is inside
 *  it) in a chunk's mask: BED_N + 1 corners a side, row 0 the north edge, (x0, y1) the chunk's north-west corner. */
function markRing(mask: Uint8Array, r: Float64Array, x0: number, y1: number): void {
  const N = BED_N, W = N + 1, n = r.length / 2;
  const cell = (cu: number, cv: number) => {
    if (cu < 0 || cv < 0 || cu >= N || cv >= N) return;
    const k = cv * W + cu;
    mask[k] = mask[k + 1] = mask[k + W] = mask[k + W + 1] = 1;
  };
  const U = new Float64Array(n), V = new Float64Array(n);
  let vmin = Infinity, vmax = -Infinity, umin = Infinity, umax = -Infinity;
  for (let i = 0; i < n; i++) {
    U[i] = (r[2 * i] - x0) / MESH_STEP; V[i] = (y1 - r[2 * i + 1]) / MESH_STEP;
    vmin = Math.min(vmin, V[i]); vmax = Math.max(vmax, V[i]); umin = Math.min(umin, U[i]); umax = Math.max(umax, U[i]);
  }
  if (umax < 0 || vmax < 0 || umin > N || vmin > N) return;
  // the cells each edge passes through (a grid walk: the next line it crosses, east-west or north-south)
  for (let a = 0; a < n; a++) {
    const b = (a + 1) % n, au = U[a], av = V[a], bu = U[b], bv = V[b];
    if (Math.max(au, bu) < 0 || Math.max(av, bv) < 0 || Math.min(au, bu) > N || Math.min(av, bv) > N) continue;
    let cu = Math.floor(au), cv = Math.floor(av);
    const eu = Math.floor(bu), ev = Math.floor(bv), du = bu - au, dv = bv - av;
    const su = du > 0 ? 1 : du < 0 ? -1 : 0, sv = dv > 0 ? 1 : dv < 0 ? -1 : 0;
    const tdu = su ? Math.abs(1 / du) : Infinity, tdv = sv ? Math.abs(1 / dv) : Infinity;
    let tu = su > 0 ? (cu + 1 - au) * tdu : su < 0 ? (au - cu) * tdu : Infinity;
    let tv = sv > 0 ? (cv + 1 - av) * tdv : sv < 0 ? (av - cv) * tdv : Infinity;
    cell(cu, cv);
    for (let guard = Math.abs(eu - cu) + Math.abs(ev - cv) + 2; (cu !== eu || cv !== ev) && guard > 0; guard--) {
      if (tu < tv) { cu += su; tu += tdu; } else { cv += sv; tv += tdv; }
      cell(cu, cv);
    }
  }
  // the cells whose centre is inside (even-odd along the row of centres)
  const xs: number[] = [];
  for (let cv = Math.max(0, Math.floor(vmin)); cv <= Math.min(N - 1, Math.floor(vmax)); cv++) {
    const yc = cv + 0.5;
    xs.length = 0;
    for (let a = 0; a < n; a++) {
      const b = (a + 1) % n;
      if ((V[a] <= yc) !== (V[b] <= yc)) xs.push(U[a] + ((yc - V[a]) * (U[b] - U[a])) / (V[b] - V[a]));
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      for (let cu = Math.max(0, Math.ceil(xs[k] - 0.5)), c1 = Math.min(N - 1, Math.floor(xs[k + 1] - 0.5)); cu <= c1; cu++) cell(cu, cv);
    }
  }
}

/** the editor's surfaces and dropped kerbs that reach this chunk, from its block and the eight about it (`round`) */
function editsNear(c: Ctx, round: readonly (BlockEdits | undefined)[] | undefined, extra: SurfArea[] = []): void {
  if (!round && !extra.length) return;
  const areas: SurfArea[] = [...extra], drops = [];
  for (const b of round ?? []) {
    for (const a of b?.surfaces?.added ?? []) if (!a.hidden && !a.keep && a.rings[0]?.length >= 3) areas.push(a);
    for (const d of b?.drops ?? []) if (!d.hidden) drops.push(d);
  }
  const [x0, y0, x1, y1] = c.bounds;
  if (areas.length) { const cut = new Cutter(areas, x0 - 2, y0 - 2, x1 + 2, y1 + 2); if (!cut.empty) c.cut = cut; }
  if (drops.length) { const d = new DropField(drops); if (d.near(x0 - 2, y0 - 2, x1 + 2, y1 + 2)) c.drop = d; }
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

/** the height a draped vertex of a surface `lift` m over the ground takes: lowered at a dropped kerb when raised */
function liftAt(c: Ctx, x: number, y: number, lift: number): number {
  const h = H(c, x, y) + lift;
  if (!c.useDrop || !c.drop || lift <= ROAD_Y + 0.02) return h;
  return h - c.drop.pave(x, y) * (lift - ROAD_Y - 0.01);
}

/**
 * The surfaces drawn in the editor that cut the city's away (all but those kept over them): each as convex parts, for
 * draped pieces to be cut by (a convex piece less a convex part is at most as many convex pieces as the part has
 * edges), and its rings, for the edges of raised surfaces (which keep their faces only outside, and get faces where a
 * cut runs through them).
 */
class Cutter {
  readonly parts: { p: number[]; bb: [number, number, number, number] }[] = [];
  readonly areas: { rings: Float64Array[]; bb: [number, number, number, number] }[] = [];
  constructor(areas: readonly SurfArea[], x0: number, y0: number, x1: number, y1: number) {
    for (const a of areas) {
      const rings = ringsFrom(a.rings);
      if (!rings.length) continue;
      const bb = ringsBox(rings);
      if (bb[0] > x1 || bb[2] < x0 || bb[1] > y1 || bb[3] < y0) continue;
      this.areas.push({ rings, bb });
      const flat: number[] = [], holes: number[] = [];
      rings.forEach((r, i) => { if (i) holes.push(flat.length / 2); for (let k = 0; k < r.length; k++) flat.push(r[k]); });
      const raw = earcut(flat, holes.length ? holes : undefined), tris: number[] = [];
      for (let t = 0; t < raw.length; t += 3) {
        const a0 = raw[t], b = raw[t + 1], d = raw[t + 2];
        const ccw = (flat[2 * b] - flat[2 * a0]) * (flat[2 * d + 1] - flat[2 * a0 + 1]) - (flat[2 * b + 1] - flat[2 * a0 + 1]) * (flat[2 * d] - flat[2 * a0]) >= 0;
        if (ccw) tris.push(a0, b, d); else tris.push(a0, d, b);
      }
      for (const poly of convexMerge(flat, tris)) {
        const p: number[] = [];
        for (const i of poly) p.push(flat[2 * i], flat[2 * i + 1]);
        let px0 = Infinity, py0 = Infinity, px1 = -Infinity, py1 = -Infinity;
        for (let i = 0; i < p.length; i += 2) { px0 = Math.min(px0, p[i]); px1 = Math.max(px1, p[i]); py0 = Math.min(py0, p[i + 1]); py1 = Math.max(py1, p[i + 1]); }
        this.parts.push({ p, bb: [px0, py0, px1, py1] });
      }
    }
  }
  get empty(): boolean { return !this.parts.length; }

  /** a convex piece less every part it meets (the piece itself when none) */
  subtract(p: number[]): number[][] {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]); }
    let cur = [p];
    for (const q of this.parts) {
      if (q.bb[0] >= x1 || q.bb[2] <= x0 || q.bb[1] >= y1 || q.bb[3] <= y0) continue;
      const next: number[][] = [];
      for (const piece of cur) {
        // (Q counter-clockwise: inside each edge is its left; what is right of an edge is outside Q)
        let rest = piece;
        const Q = q.p, n = Q.length / 2;
        for (let e = 0; e < n && rest.length >= 6; e++) {
          const ax = Q[2 * e], ay = Q[2 * e + 1], bx = Q[2 * ((e + 1) % n)], by = Q[2 * ((e + 1) % n) + 1];
          const lx = -(by - ay), ly = bx - ax, c = lx * ax + ly * ay;
          if (lx * lx + ly * ly < 1e-12) continue;
          const out = clipConvex(rest, lx, ly, c);
          if (out.length >= 6 && Math.abs(polyArea(out)) > 1e-4) next.push(out);
          rest = clipConvex(rest, -lx, -ly, -c);
        }
      }
      cur = next;
      if (!cur.length) break;
    }
    return cur;
  }

  /** parts (t0, t1) of the segment p0-p1 outside every area, into `out` (flat pairs) */
  outside(x0: number, y0: number, x1: number, y1: number, out: number[]): number[] {
    out.length = 0;
    const ts = [0, 1], bx0 = Math.min(x0, x1), bx1 = Math.max(x0, x1), by0 = Math.min(y0, y1), by1 = Math.max(y0, y1);
    const near = this.areas.filter((a) => !(a.bb[0] > bx1 || a.bb[2] < bx0 || a.bb[1] > by1 || a.bb[3] < by0));
    if (!near.length) { out.push(0, 1); return out; }
    for (const a of near) crossT(x0, y0, x1, y1, a.rings, ts);
    ts.sort((a, b) => a - b);
    for (let i = 0; i + 1 < ts.length; i++) {
      const ta = ts[i], tb = ts[i + 1];
      if (tb - ta < 1e-6) continue;
      const tm = (ta + tb) / 2, mx = x0 + (x1 - x0) * tm, my = y0 + (y1 - y0) * tm;
      if (near.some((a) => pointInRings(mx, my, a.rings))) continue;
      if (out.length && out[out.length - 1] === ta) out[out.length - 1] = tb; else out.push(ta, tb);
    }
    return out;
  }
}

function ringsBox(rings: Float64Array[]): [number, number, number, number] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const r of rings) for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); y0 = Math.min(y0, r[i + 1]); y1 = Math.max(y1, r[i + 1]); }
  return [x0, y0, x1, y1];
}

function polyArea(p: number[]): number {
  let a = 0;
  const n = p.length / 2;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; a += p[2 * i] * p[2 * j + 1] - p[2 * j] * p[2 * i + 1]; }
  return a / 2;
}

/** parameters in (0, 1) where the segment p0-p1 crosses the rings' edges, added to `out` */
function crossT(x0: number, y0: number, x1: number, y1: number, rings: Float64Array[], out: number[]): void {
  const dx = x1 - x0, dy = y1 - y0;
  for (const r of rings) {
    const n = r.length / 2;
    for (let e = 0; e < n; e++) {
      const ax = r[2 * e], ay = r[2 * e + 1], ex = r[2 * ((e + 1) % n)] - ax, ey = r[2 * ((e + 1) % n) + 1] - ay;
      const den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-12) continue;
      const t = ((ax - x0) * ey - (ay - y0) * ex) / den, u = ((ax - x0) * dy - (ay - y0) * dx) / den;
      if (t > 1e-6 && t < 1 - 1e-6 && u >= 0 && u <= 1) out.push(t);
    }
  }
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
 * is found on a fine grid (src/gen/pockets.ts) and laid as the carriageway beside it (its layer and wear). Where a kerb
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

function signedArea(r: Float64Array): number {
  const n = r.length / 2;
  let a = 0;
  for (let k = 0; k < n; k++) { const k2 = (k + 1) % n; a += r[2 * k] * r[2 * k2 + 1] - r[2 * k2] * r[2 * k + 1]; }
  return a / 2;
}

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

/** the straight run from (ax, ay) at za to (bx, by) at zb stays within `under` below and `over` above the ground as
 *  drawn: that ground is flat between the mesh's lines (the finest grid's, in its three families), so the run's
 *  farthest from it is where it crosses one */
function chordFits(c: Ctx, ax: number, ay: number, za: number, bx: number, by: number, zb: number, under: number, over: number): boolean {
  const g = c.fine ?? c.g[0];
  for (let fam = 0; fam < 3; fam++) {
    const fa = g.f(fam, ax, ay), fb = g.f(fam, bx, by);
    if (Math.abs(fb - fa) < 1e-9) continue;
    const lo = Math.min(fa, fb), hi = Math.max(fa, fb);
    for (let k = Math.floor(lo) + 1; k < hi; k++) {
      const t = (k - fa) / (fb - fa);
      const d = za + (zb - za) * t - H(c, ax + (bx - ax) * t, ay + (by - ay) * t);
      if (d < -under || d > over) return false;
    }
  }
  return true;
}

/** A convex piece, fan-triangulated from its first corner as it is drawn, lies within `under` below and `over` above the
 *  ground as drawn. Both are flat on triangles, so the difference is too, and its extremes are where the piece's edges
 *  and diagonals cross the mesh's lines and at the mesh's corners inside the piece: exact, not sampled. */
function flatPiece(c: Ctx, p: number[], under: number, over: number): boolean {
  const n = p.length / 2;
  const hz = new Float64Array(n);
  for (let i = 0; i < n; i++) hz[i] = H(c, p[2 * i], p[2 * i + 1]);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    if (!chordFits(c, p[2 * i], p[2 * i + 1], hz[i], p[2 * j], p[2 * j + 1], hz[j], under, over)) return false;
  }
  for (let b = 2; b + 1 < n; b++) if (!chordFits(c, p[0], p[1], hz[0], p[2 * b], p[2 * b + 1], hz[b], under, over)) return false;
  // the mesh's corners inside
  const g = c.fine ?? c.g[0];
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (let i = 0; i < n; i++) {
    const u = g.f(0, p[2 * i], p[2 * i + 1]), v = g.f(1, p[2 * i], p[2 * i + 1]);
    if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v;
  }
  const ax = p[0], ay = p[1];
  for (let i = Math.ceil(u0); i <= u1; i++) {
    for (let j = Math.ceil(v0); j <= v1; j++) {
      const x = g.x0 + i * g.step, y = g.y1 - j * g.step;
      for (let b = 1; b + 1 < n; b++) {
        const bx = p[2 * b], by = p[2 * b + 1], dx = p[2 * b + 2], dy = p[2 * b + 3];
        const det = (bx - ax) * (dy - ay) - (dx - ax) * (by - ay);
        if (Math.abs(det) < 1e-12) continue;
        const wb = ((x - ax) * (dy - ay) - (dx - ax) * (y - ay)) / det, wd = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / det;
        if (wb < -1e-9 || wd < -1e-9 || wb + wd > 1 + 1e-9) continue;
        const d = hz[0] * (1 - wb - wd) + hz[b] * wb + hz[b + 1] * wd - H(c, x, y);
        if (d < -under || d > over) return false;
        break;
      }
    }
  }
  return true;
}

/** pieces of a convex polygon, split level by level (coarsest first) until each lies on the ground as drawn (within
 *  SURF_UNDER under it and SURF_OVER over it); levels from `force` up are split whatever the ground does (pieces no
 *  larger than the level below) */
function drapePieces(c: Ctx, poly: number[], level: number, out: number[][], force = LEVELS): void {
  const g = level >= 0 ? c.g[level] : level === -1 ? c.fine : null;
  if (!g || (level < force && flatPiece(c, poly, SURF_UNDER, SURF_OVER))) { out.push(poly); return; }
  for (const p of gridPieces(g, poly)) drapePieces(c, p, level - 1, out, force);
}

/** the chord of p0-p1 between parameters f0 and f1 lies on the ground as drawn (within LINE_UNDER and LINE_OVER) */
function flatChord(c: Ctx, x0: number, y0: number, x1: number, y1: number, f0: number, f1: number): boolean {
  const ax = x0 + (x1 - x0) * f0, ay = y0 + (y1 - y0) * f0, bx = x0 + (x1 - x0) * f1, by = y0 + (y1 - y0) * f1;
  return chordFits(c, ax, ay, H(c, ax, ay), bx, by, H(c, bx, by), LINE_UNDER, LINE_OVER);
}

/** extra points (parameters in (f0, f1), in order) so the line stays on the terrain: grid crossings, coarsest first */
function splitLine(c: Ctx, x0: number, y0: number, x1: number, y1: number, f0: number, f1: number, level: number, out: number[]): void {
  const g = level >= 0 ? c.g[level] : level === -1 ? c.fine : null;
  if (!g || flatChord(c, x0, y0, x1, y1, f0, f1)) return;
  const ax = x0 + (x1 - x0) * f0, ay = y0 + (y1 - y0) * f0, bx = x0 + (x1 - x0) * f1, by = y0 + (y1 - y0) * f1;
  const ts = crossings(g, ax, ay, bx, by, []).map((t) => f0 + (f1 - f0) * t);
  let fa = f0;
  for (const fb of [...ts, f1]) {
    splitLine(c, x0, y0, x1, y1, fa, fb, level - 1, out);
    if (fb < f1) out.push(fb);
    fa = fb;
  }
}

/** where segment p0-p1 needs extra points to stay on the ground as drawn (sorted parameters, maybe none) */
function lineSteps(c: Ctx, x0: number, y0: number, x1: number, y1: number, out: number[]): number[] {
  out.length = 0;
  splitLine(c, x0, y0, x1, y1, 0, 1, LEVELS - 1, out);
  return out;
}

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

/**
 * Hertel-Mehlhorn: merge a triangulation (counter-clockwise triangles) into convex polygons by dropping diagonals whose
 * removal keeps both end corners convex, longest first. Earcut cuts a curving road into long slivers across its width;
 * split on the 7.8 m grid each sliver became many tiny pieces, so merging first cuts the triangle count several-fold.
 */
function convexMerge(flat: number[], tris: number[]): number[][] {
  const polys: (number[] | null)[] = [];
  const owner = new Map<number, number>();                  // directed edge a -> b (key a * 2^20 + b) -> polygon
  const key = (a: number, b: number) => a * 1048576 + b;
  for (let t = 0; t < tris.length; t += 3) {
    const id = polys.length;
    const p = [tris[t], tris[t + 1], tris[t + 2]];
    polys.push(p);
    for (let i = 0; i < 3; i++) owner.set(key(p[i], p[(i + 1) % 3]), id);
  }
  const edges: [number, number, number][] = [];
  for (const k of owner.keys()) {
    const a = Math.floor(k / 1048576), b = k % 1048576;
    if (a < b && owner.has(key(b, a))) edges.push([a, b, (flat[2 * a] - flat[2 * b]) ** 2 + (flat[2 * a + 1] - flat[2 * b + 1]) ** 2]);
  }
  edges.sort((x, y) => y[2] - x[2]);
  const turn = (o: number, a: number, b: number) =>
    (flat[2 * a] - flat[2 * o]) * (flat[2 * b + 1] - flat[2 * a + 1]) - (flat[2 * a + 1] - flat[2 * o + 1]) * (flat[2 * b] - flat[2 * a]);
  for (const [a, b] of edges) {
    const pi = owner.get(key(a, b)), qi = owner.get(key(b, a));
    if (pi === undefined || qi === undefined || pi === qi) continue;
    const P = polys[pi]!, Q = polys[qi]!;
    // P runs ... a, b ...; Q runs ... b, a ...: the union is P from b round to a, then Q from a round to b
    const ia = P.indexOf(a), jb = Q.indexOf(b);
    const Pr = [...P.slice((ia + 1) % P.length), ...P.slice(0, (ia + 1) % P.length)];           // b ... a
    const Qr = [...Q.slice((jb + 1) % Q.length), ...Q.slice(0, (jb + 1) % Q.length)];           // a ... b
    if (Pr[0] !== b || Pr[Pr.length - 1] !== a || Qr[0] !== a || Qr[Qr.length - 1] !== b) continue;
    const atA = turn(Pr[Pr.length - 2], a, Qr[1]), atB = turn(Qr[Qr.length - 2], b, Pr[1]);
    if (atA < -1e-9 || atB < -1e-9) continue;
    const merged = Pr.concat(Qr.slice(1, -1));
    polys[pi] = merged;
    polys[qi] = null;
    owner.delete(key(a, b)); owner.delete(key(b, a));
    for (let i = 0; i < merged.length; i++) owner.set(key(merged[i], merged[(i + 1) % merged.length]), pi);
  }
  return polys.filter((p): p is number[] => p !== null);
}

/**
 * Triangulate a polygon, split it on the terrain grid and drape it `lift` metres above the ground. With `perPiece`, every
 * draped piece gets its own vertices and the colour the callback returns for its centroid (paver pattern parameters).
 */
function drapePolygon(c: Ctx, rings: Float64Array[], s: Solid, layer: number, lift: number, col: Rgb = WHITE,
  perPiece?: (cx: number, cy: number) => Rgb, axes?: AxisIndex, edges?: EdgeIndex): void {
  const flat: number[] = [], holes: number[] = [];
  rings.forEach((r, i) => {
    if (i) holes.push(flat.length / 2);
    for (let k = 0; k < r.length; k++) flat.push(r[k]);
  });
  const raw = earcut(flat, holes.length ? holes : undefined);
  const tris: number[] = [];
  for (let t = 0; t < raw.length; t += 3) {
    const a = raw[t], b = raw[t + 1], d = raw[t + 2];
    // counter-clockwise in map view = facing up
    const ccw = (flat[2 * b] - flat[2 * a]) * (flat[2 * d + 1] - flat[2 * a + 1]) - (flat[2 * b + 1] - flat[2 * a + 1]) * (flat[2 * d] - flat[2 * a]) >= 0;
    if (ccw) tris.push(a, b, d); else tris.push(a, d, b);
  }
  const cache = new Map<number, number>();
  const vid = (x: number, y: number): number => {
    const key = (Math.round(x * 100) + 4194304) * 8388608 + (Math.round(y * 100) + 4194304);
    let v = cache.get(key);
    if (v === undefined) { v = s.v(x, y, liftAt(c, x, y, lift), layer, col); cache.set(key, v); }
    return v;
  };
  let pieces: number[][] = [];
  const cutting = c.useCut && c.cut;
  for (const poly of convexMerge(flat, tris)) {
    const pts: number[] = [];
    for (const i of poly) pts.push(flat[2 * i], flat[2 * i + 1]);
    // with road coordinates a piece is at most 15.6 m: they are linear across it, and a road curves
    // (the city's surfaces give way to the surfaces drawn over them in the editor)
    for (const q of cutting ? cutting.subtract(pts) : [pts]) drapePieces(c, q, LEVELS - 1, pieces, axes ? 2 : LEVELS);
  }
  // a raised surface at a dropped kerb: broken on its ramps' lines, so each piece is planar where it slopes
  const dropping = c.useDrop && c.drop && lift > ROAD_Y + 0.02 ? c.drop : null;
  if (dropping) {
    const split: number[][] = [];
    for (const p of pieces) dropping.split(p, split);
    pieces = split;
  }
  const st: number[] = [0, 0, 0, 0];
  // a piece of carriageway takes the road coordinates of the centre line it belongs to (and that road's wear
  // parameters as its colour), cut where it runs on to another road; a piece with no centre line near stays welded
  // and plain
  let parts: { p: number[]; ax: Axis | null }[] = [];
  if (axes) for (const p of pieces) axes.split(p, parts);
  else parts = pieces.map((p) => ({ p, ax: null }));
  for (const { p, ax } of parts) {
    const ids: number[] = [];
    let cx = 0, cy = 0;
    if (perPiece || dropping) {
      for (let i = 0; i < p.length; i += 2) { cx += p[i]; cy += p[i + 1]; }
      cx /= p.length / 2; cy /= p.length / 2;
    }
    // (blister paving on a dropped kerb's lowered part: its own vertices, in its layer and colour)
    const tac = dropping ? dropping.tactile(cx, cy) : null;
    if (tac) {
      for (let i = 0; i < p.length; i += 2) ids.push(s.v(p[i], p[i + 1], liftAt(c, p[i], p[i + 1], lift), L.tactile, tac));
    } else if (perPiece || ax) {
      const pc = ax ? ax.col : perPiece!(cx, cy);
      let lx = NaN, ly = NaN;
      for (let i = 0; i < p.length; i += 2) {
        const x = p[i], y = p[i + 1];
        const dupLast = Math.abs(x - lx) < 0.005 && Math.abs(y - ly) < 0.005;
        const dupFirst = i > 0 && Math.abs(x - p[0]) < 0.005 && Math.abs(y - p[1]) < 0.005;
        if (dupLast || dupFirst) continue;
        if (ax) {
          // the fourth coordinate: how far the surface's real edge lies inside the road's nominal one here (negative:
          // beyond it). The shader works the nominal distance out per pixel and takes this off: a distance stored at the
          // vertices alone would be zero right across a narrow road, whose pieces have no vertex off its edges
          axisAt(ax, x, y, true, st);
          ids.push(s.vr(x, y, H(c, x, y) + lift, layer, pc, st[0], st[1], ax.hw, ax.hw - Math.abs(st[1]) - (edges ? edges.dist(x, y) : EDGE_CAP)));
        }
        else ids.push(s.v(x, y, liftAt(c, x, y, lift), layer, pc));
        lx = x; ly = y;
      }
    } else {
      for (let i = 0; i < p.length; i += 2) {
        const id = vid(p[i], p[i + 1]);
        if (ids[ids.length - 1] !== id && ids[0] !== id) ids.push(id);
      }
    }
    for (let i = 1; i + 1 < ids.length; i++) s.tri(ids[0], ids[i], ids[i + 1]);
  }
}

// ------------------------------------------------------------------------------------------------ wear axes
/**
 * A paved carriageway's centre line (pack line kind 40). The road shader draws wear in the road's own coordinates:
 * metres along the way (running on across chunk borders), offset from the centre line (left of travel positive) and
 * the half width, with the lanes, traffic level, wear and seed as the vertex colour (r, g, b = attr, wear, seed).
 */
interface Axis { x: Float64Array; y: Float64Array; cum: Float64Array; hw: number; col: Rgb; rank: number }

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
    out.push({ x, y, cum, hw, col: [rd.axA[a], rd.axC[a], rd.axB[a]], rank: (rd.axA[a] >> 5) + Math.min(hw, 20) / 40 });
  }
  return out;
}

/**
 * The nearest point of an axis to (px, py): out = metres along the way, signed offset, distance, segment. With `open`
 * the end segments run on up to 30 m past the line's ends, so a vertex beyond a way's end keeps a square offset from it.
 */
function axisAt(a: Axis, px: number, py: number, open: boolean, out: number[]): void {
  let best = Infinity, bs = 0, bt = 0, bi = 0;
  const n = a.x.length;
  for (let i = 0; i + 1 < n; i++) {
    const ax = a.x[i], ay = a.y[i], dx = a.x[i + 1] - ax, dy = a.y[i + 1] - ay, l2 = dx * dx + dy * dy;
    if (l2 < 1e-9) continue;
    const l = Math.sqrt(l2);
    let u = ((px - ax) * dx + (py - ay) * dy) / l2;
    u = Math.max(open && i === 0 ? -30 / l : 0, Math.min(open && i === n - 2 ? 1 + 30 / l : 1, u));
    const qx = ax + dx * u, qy = ay + dy * u, d2 = (px - qx) * (px - qx) + (py - qy) * (py - qy);
    if (d2 < best) {
      best = d2;
      bi = i;
      bs = a.cum[i] + u * l;
      bt = Math.sqrt(d2) * (dx * (py - ay) - dy * (px - ax) >= 0 ? 1 : -1);
    }
  }
  out[0] = bs; out[1] = bt; out[2] = Math.sqrt(best); out[3] = bi;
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

/** the part of a convex polygon (flat x, y) where nx * x + ny * y <= c */
function clipConvex(p: number[], nx: number, ny: number, c: number): number[] {
  const out: number[] = [];
  const n = p.length / 2;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const fi = nx * p[2 * i] + ny * p[2 * i + 1] - c, fj = nx * p[2 * j] + ny * p[2 * j + 1] - c;
    if (fi <= 0) out.push(p[2 * i], p[2 * i + 1]);
    if ((fi < 0 && fj > 0) || (fi > 0 && fj < 0)) {
      const t = fi / (fi - fj);
      out.push(p[2 * i] + (p[2 * j] - p[2 * i]) * t, p[2 * i + 1] + (p[2 * j + 1] - p[2 * i + 1]) * t);
    }
  }
  return out;
}

/** The chunk's axes on a coarse grid, to find the road a piece of carriageway belongs to. */
class AxisIndex {
  private static readonly CELL = 24;
  /** a piece up to this far outside a road's nominal width still takes its coordinates (junction fillets, bell mouths) */
  private static readonly OVER = 4;
  private cells = new Map<number, number[]>();
  private tmp: number[] = [0, 0, 0, 0];
  constructor(private axes: Axis[], private x0: number, private y0: number) {
    const C = AxisIndex.CELL;
    axes.forEach((a, ai) => {
      const pad = a.hw + AxisIndex.OVER + 1;
      for (let i = 0; i + 1 < a.x.length; i++) {
        const i0 = Math.floor((Math.min(a.x[i], a.x[i + 1]) - pad - x0) / C), i1 = Math.floor((Math.max(a.x[i], a.x[i + 1]) + pad - x0) / C);
        const j0 = Math.floor((Math.min(a.y[i], a.y[i + 1]) - pad - y0) / C), j1 = Math.floor((Math.max(a.y[i], a.y[i + 1]) + pad - y0) / C);
        for (let ci = i0; ci <= i1; ci++) for (let cj = j0; cj <= j1; cj++) {
          const key = (ci + 64) * 4096 + cj + 64;
          let list = this.cells.get(key);
          if (!list) this.cells.set(key, list = []);
          if (list[list.length - 1] !== ai) list.push(ai);
        }
      }
    });
  }
  /** the axis of a piece with this centroid: inside a road's width the busier (then wider) road wins, so its wear runs
   *  through junctions; outside every road's width, the nearest within reach */
  pick(cx: number, cy: number, skip?: Axis): Axis | null {
    const C = AxisIndex.CELL;
    const list = this.cells.get((Math.floor((cx - this.x0) / C) + 64) * 4096 + Math.floor((cy - this.y0) / C) + 64);
    if (!list) return null;
    let best: Axis | null = null, bestKey = -Infinity;
    for (const ai of list) {
      const a = this.axes[ai];
      if (a === skip) continue;
      axisAt(a, cx, cy, false, this.tmp);
      const over = this.tmp[2] - a.hw;
      if (over > AxisIndex.OVER) continue;
      const key = over <= 0.3 ? 1000 + a.rank * 10 - this.tmp[2] / a.hw : -over;
      if (key > bestKey) { bestKey = key; best = a; }
    }
    return best;
  }

  /**
   * A draped piece of carriageway as pieces that each belong to one road: where a piece reaches more than a hand's
   * width past the edge of the road its middle lies on (a junction, a neighbouring carriageway), it is cut along that
   * edge and the far part finds its own road. So the seams between roads' wear follow the roads' edges, not whatever
   * diagonals the triangulation left.
   */
  split(p: number[], out: { p: number[]; ax: Axis | null }[], depth = 0, skip?: Axis): void {
    let cx = 0, cy = 0;
    const n = p.length / 2;
    for (let i = 0; i < p.length; i += 2) { cx += p[i]; cy += p[i + 1]; }
    cx /= n; cy /= n;
    // (a part cut off past a road's edge that no other road claims is still that road's asphalt, its shoulder up to the
    // kerb: left plain, it was a strip with none of its road's wear, dust or leaves between two that had them, every
    // heap of leaves against the kerb cut along it in a straight line, 5 Dec 2026)
    let ax = this.pick(cx, cy, skip);
    if (!ax && skip) { axisAt(skip, cx, cy, false, this.tmp); if (this.tmp[2] - skip.hw <= AxisIndex.OVER) ax = skip; }
    if (!ax || depth >= 4) { out.push({ p, ax }); return; }
    const tmp = this.tmp;
    axisAt(ax, cx, cy, false, tmp);
    const i = tmp[3], dx = ax.x[i + 1] - ax.x[i], dy = ax.y[i + 1] - ax.y[i], l = Math.hypot(dx, dy) || 1;
    const nx = -dy / l, ny = dx / l, c0 = nx * ax.x[i] + ny * ax.y[i];        // offset = nx * x + ny * y - c0, left positive
    let lo = Infinity, hi = -Infinity;
    for (let k = 0; k < p.length; k += 2) { const t = nx * p[k] + ny * p[k + 1] - c0; if (t < lo) lo = t; if (t > hi) hi = t; }
    const EDGE = 0.4;
    // wholly within the road's width, or wholly outside it (a median, a verge of asphalt): one piece
    if ((lo >= -ax.hw - EDGE && hi <= ax.hw + EDGE) || lo >= ax.hw - EDGE || hi <= -ax.hw + EDGE) { out.push({ p, ax }); return; }
    let inside = p;
    for (const sgn of [1, -1]) {
      if ((sgn > 0 ? hi : -lo) <= ax.hw + EDGE) continue;
      const far = clipConvex(inside, -nx * sgn, -ny * sgn, -(c0 * sgn + ax.hw));     // offset * sgn >= hw
      inside = clipConvex(inside, nx * sgn, ny * sgn, c0 * sgn + ax.hw);            // offset * sgn <= hw
      if (far.length >= 6) this.split(far, out, depth + 1, ax);
    }
    if (inside.length >= 6) out.push({ p: inside, ax });
  }
}

/** how far (m) the shader looks for a surface's edge: beyond it a vertex is "in the open" */
const EDGE_CAP = 6;

/**
 * The real edges of a carriageway polygon (kerb lines and verges: not chunk borders, not seams with another road's
 * surface) on a grid, for the distance from a vertex to the nearest. Dust gathers against these, wherever the road's
 * nominal width happens to end.
 */
class EdgeIndex {
  private static readonly CELL = 8;
  private cells = new Map<number, number[]>();
  private seg: number[] = [];
  add(x0: number, y0: number, x1: number, y1: number): void {
    const C = EdgeIndex.CELL, id = this.seg.length;
    this.seg.push(x0, y0, x1, y1);
    const i0 = Math.floor((Math.min(x0, x1) - EDGE_CAP) / C), i1 = Math.floor((Math.max(x0, x1) + EDGE_CAP) / C);
    const j0 = Math.floor((Math.min(y0, y1) - EDGE_CAP) / C), j1 = Math.floor((Math.max(y0, y1) + EDGE_CAP) / C);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const key = (i + 8192) * 16384 + j + 8192;
      let list = this.cells.get(key);
      if (!list) this.cells.set(key, list = []);
      list.push(id);
    }
  }
  dist(x: number, y: number): number {
    const C = EdgeIndex.CELL;
    const list = this.cells.get((Math.floor(x / C) + 8192) * 16384 + Math.floor(y / C) + 8192);
    if (!list) return EDGE_CAP;
    let best = EDGE_CAP * EDGE_CAP;
    const g = this.seg;
    for (const id of list) {
      const ax = g[id], ay = g[id + 1], dx = g[id + 2] - ax, dy = g[id + 3] - ay, l2 = dx * dx + dy * dy || 1e-9;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2));
      const qx = ax + dx * t - x, qy = ay + dy * t - y, d2 = qx * qx + qy * qy;
      if (d2 < best) best = d2;
    }
    return Math.sqrt(best);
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

/** laying direction at a point: the direction of the nearest long boundary edge (sidewalks run along their kerb) */
function boundaryAngle(rings: Float64Array[], x: number, y: number): number {
  let best = Infinity, ang = 0, bestAny = Infinity, angAny = 0;
  for (const r of rings) {
    const n = r.length / 2;
    for (let e = 0; e < n; e++) {
      const x0 = r[2 * e], y0 = r[2 * e + 1], x1 = r[2 * ((e + 1) % n)], y1 = r[2 * ((e + 1) % n) + 1];
      const dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy;
      if (l2 < 1e-6) continue;
      const t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / l2));
      const d = Math.hypot(x0 + dx * t - x, y0 + dy * t - y);
      if (d < bestAny) { bestAny = d; angAny = Math.atan2(dy, dx); }
      if (l2 >= 2.25 && d < best) { best = d; ang = Math.atan2(dy, dx); }
    }
  }
  return best < Infinity ? ang : angAny;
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
function drapePavers(c: Ctx, rings: Float64Array[], s: Solid, lift: number, alongEdges: boolean, look?: PaveLook): void {
  const [cx, cy] = ringCentre(rings[0]);
  const [pattern, scheme, tone] = look ? [look.pattern, look.scheme, look.tone] : paverStyle(cx, cy);
  if (look?.angle !== undefined || !alongEdges) {
    const a = look?.angle !== undefined ? (look.angle * Math.PI) / 180 : principalAngle(rings[0]);
    drapePolygon(c, rings, s, L.pavers, lift, paverParams(a, pattern, scheme, tone));
    return;
  }
  drapePolygon(c, rings, s, L.pavers, lift, WHITE, (x, y) => paverParams(boundaryAngle(rings, x, y), pattern, scheme, tone));
}

/** a surface in its layer: block paving with its design, anything else plain */
function drapeSurface(c: Ctx, rings: Float64Array[], s: Solid, layer: number, lift: number, alongEdges: boolean, look?: PaveLook): void {
  if (layer === L.pavers) drapePavers(c, rings, s, lift, alongEdges, look);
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
/** the chunk's carriageway polygons (kinds 0 and 3, as the editor left them): whether a point is on one, other than
 *  polygon `self` (-1: any) */
function carriagewaysOf(c: Ctx, s: ChunkSlice, sEd?: Record<string, SurfEdit>, sides = false):
  { at: (x: number, y: number, self: number) => boolean; list: { k: number; rings: Float64Array[]; bb: [number, number, number, number] }[] } {
  const rd = c.rd, carriage: { k: number; rings: Float64Array[]; bb: [number, number, number, number] }[] = [];
  for (let k = s.surf.first; k < s.surf.first + s.surf.count; k++) {
    // (sides: what stands beside a carriageway in place of open ground, the sidewalks, shoulders and medians)
    if (sides ? rd.rsKind[k] !== 1 && rd.rsKind[k] !== 2 && rd.rsKind[k] !== 4 : rd.rsKind[k] !== 0 && rd.rsKind[k] !== 3) continue;
    const sf = surfOf(c, k, sEd?.[k - s.surf.first]);
    if (!sf) continue;
    const rings = sf.rings;
    const r0 = rings[0];
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < r0.length; i += 2) { x0 = Math.min(x0, r0[i]); x1 = Math.max(x1, r0[i]); y0 = Math.min(y0, r0[i + 1]); y1 = Math.max(y1, r0[i + 1]); }
    carriage.push({ k, rings, bb: [x0, y0, x1, y1] });
  }
  const at = (x: number, y: number, self: number): boolean => {
    for (const o of carriage) {
      if (o.k === self || x < o.bb[0] || x > o.bb[2] || y < o.bb[1] || y > o.bb[3]) continue;
      if (pointInRings(x, y, o.rings)) return true;
    }
    return false;
  };
  return { at, list: carriage };
}

/** where a bridge stands in a chunk: the ground as drawn, the ground to decide by, the roads under it, the open drains,
 *  and whether road wear is on (the kerbstones and the asphalt's wear in road coordinates) */
function bridgeEnv(c: Ctx, t: TerrainSampler, inRoad: (x: number, y: number) => boolean): BridgeEnv {
  const ground = (x: number, y: number) => H(c, x, y);
  return { ground, decide: (x, y) => t.bareAt(x, y), inRoad, overDrain, floor: (x, y) => drainFloorAt(x, y, ground), wear: WEAR, weathered: WEATHERED && !CONCRETE };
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
  const roadAt = c && s ? carriagewaysOf(c, s, edits?.surfaces?.edits).at : null;
  const env: BridgeEnv = c ? bridgeEnv(c, t, (x, y) => roadAt!(x, y, -1))
    : { ground: H0, decide: (x, y) => t.bareAt(x, y), overDrain, floor: (x, y) => drainFloorAt(x, y, H0), wear: WEAR, weathered: WEATHERED && !CONCRETE };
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
  editsNear(c, round, fillAreas(fills));
  const solid = new Solid();
  const dec = new Decals();
  const kerbs = edits?.kerbs, sEd = edits?.surfaces?.edits;

  // carriageway polygons of this chunk, for "is the other side of this edge more road?"
  const { at: otherRoadAt, list: carriage } = carriagewaysOf(c, s, sEd);
  // (an earth road's spill lies out over open ground only: not over a sidewalk, a shoulder or a median beside the road)
  const sideAt = carriagewaysOf(c, s, sEd, true).at;

  // ---- surfaces (carriageways, aprons, squares) and laterite shoulders
  const axes = WEAR ? axesOf(c, s) : [];
  const axisIndex = axes.length ? new AxisIndex(axes, c.bounds[0], c.bounds[1]) : undefined;
  // the real edges of the chunk's carriageways, for the dust that gathers against them
  const edgeIndex = axisIndex ? new EdgeIndex() : undefined;
  if (edgeIndex) {
    for (const o of carriage) {
      o.rings.forEach((r, ri) => {
        const leftIsInside = (ri === 0) === (signedArea(r) > 0);
        const n = r.length / 2;
        for (let e = 0; e < n; e++) {
          const x0 = r[2 * e], y0 = r[2 * e + 1], x1 = r[2 * ((e + 1) % n)], y1 = r[2 * ((e + 1) % n) + 1];
          const len = Math.hypot(x1 - x0, y1 - y0);
          if (len < 0.05 || onBorder(c, x0, y0, x1, y1)) continue;
          let nx = -(y1 - y0) / len, ny = (x1 - x0) / len;
          if (!leftIsInside) { nx = -nx; ny = -ny; }
          if (otherRoadAt((x0 + x1) / 2 - nx * 0.4, (y0 + y1) / 2 - ny * 0.4, o.k)) continue;       // a seam between two road surfaces
          // (an edge a reshaped kerb has left: the road now runs on past it, or was cut back from it)
          const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
          if (fills.some((f) => pointInRings(mx - nx * 0.1, my - ny * 0.1, f.rings) || pointInRings(mx + nx * 0.1, my + ny * 0.1, f.rings))) continue;
          edgeIndex.add(x0, y0, x1, y1);
        }
      });
    }
    // (and the reshaped kerbs' new lines are the road's edge)
    if (fills.length) for (const key in kerbs?.edits ?? {}) {
      const q = kerbs!.edits![key]?.pts;
      if (!q || kerbs!.edits![key].hidden) continue;
      for (let i = 1; i < q.length; i++) edgeIndex.add(q[i - 1][0], q[i - 1][1], q[i][0], q[i][1]);
    }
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
      if (layer === L.pavers) drapePavers(c, rings, solid, MEDIAN_Y, true, ed?.pave);
      else drapePolygon(c, rings, solid, ed?.mat !== undefined ? layer : L.turf, MEDIAN_Y, WHITE);
      c.useDrop = false;
      continue;
    }
    const worn = WEAR && (kind === 0 || kind === 3) && layer <= L.asphaltLight;        // asphalt: the shader draws its wear
    c.high = kind === 3;                            // a ring's surface over the cutting it bridges: level with the ring
    if (layer === L.pavers) drapePavers(c, rings, solid, kind === 2 ? SHOULDER_Y : ROAD_Y, false, ed?.pave);
    else drapePolygon(c, rings, solid, layer, kind === 2 ? SHOULDER_Y : ROAD_Y, WHITE, undefined, worn ? axisIndex : undefined, edgeIndex);
    c.high = false;
    if (kind !== 0 || layer === L.concreteClean) continue;
    const loose = layer === L.laterite || layer === L.gravel || layer === L.lateriteRough;
    // (the wear shader lays its own dust along a worn road's edges. The size byte: the road's own earth, 1 laterite,
    // 2 gravel, 3 rough laterite; 0 a paved road's sand)
    if (!worn) edgeDust(c, dec, rings, k, otherRoadAt, !loose ? 0 : layer === L.laterite ? 1 : layer === L.gravel ? 2 : 3, loose ? sideAt : null);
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
    else drapePolygon(c, f.rings, solid, f.layer, ROAD_Y, WHITE, undefined, worn ? axisIndex : undefined, edgeIndex);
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
    if (kind === LK.arrow) { arrowDecal(c, dec, lineOf(c, k), rd.lnW[k] / 10, k); continue; }
    if (kind < LK.centreDash || kind > LK.rut) continue;
    const pts = lineOf(c, k);
    const w = rd.lnW[k] / 10;
    const dk = kind === LK.centreDash ? DK.dash : kind === LK.centreSolid ? DK.solid : kind === LK.laneDash ? DK.laneDash
      : kind === LK.edge ? DK.edge : kind === LK.stop ? DK.stop : kind === LK.zebra ? DK.zebra : DK.rut;
    // paint wear varies per line, from freshly repainted to almost gone
    const fade = Math.round(255 * (0.3 + 0.7 * rand01(hash32((k + c.seed) >>> 0), 7)));
    const parts = dk !== DK.stop && dk !== DK.zebra ? offRamps(pts, rampBoxes) : null;
    if (!parts) { ribbonDecal(c, dec, pts, w / 2, dk, dk === DK.rut ? 255 : fade); continue; }
    const sd = paintSeed(pts[0], pts[1]);
    for (const q of parts) ribbonDecal(c, dec, q.pts, w / 2, dk, dk === DK.rut ? 255 : fade, 0, sd, q.along0);
  }
  for (const a of marks) drawnMarking(c, dec, a);

  // ---- gully grates along kerbs (as the editor left them, and along the kerbs drawn there), manhole covers on centre lines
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
      // (a drawn kerb crosses blocks: each lays the grates along it that fall in it)
      const [bx0, by0, bx1, by1] = c.bounds;
      const total = polyLength(pts);
      const step = kerb ? 26 : 70;
      const h0 = hash32((Math.imul(Math.round(pts[0] * 4), 73856093) ^ Math.imul(Math.round(pts[1] * 4), 19349663)) >>> 0);
      for (let d = 6 + rand01(h0, 9) * step; d < total - 2; d += step * (0.8 + 0.4 * rand01(h0 + Math.round(d), 11))) {
        if (!kerb && rand01(h0 + Math.round(d), 13) > 0.55) continue;
        const p = at(pts, d);
        if (!p) break;
        const [x, y, nx, ny] = p;
        if (add && (x < bx0 || x >= bx1 || y < by0 || y >= by1)) continue;
        const tx = ny, ty = -nx;                            // along the line
        const off = kerb ? 0.32 : 0, cx = x + nx * off, cy = y + ny * off;
        const [hl, hw] = kerb ? [GRATE_L / 2, GRATE_W / 2] : [0.36, 0.36];
        const ids = [[-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, 1, 0, 1]].map(([a, b, u, v]) => {
          const X = cx + tx * a * hl + nx * b * hw, Y = cy + ty * a * hl + ny * b * hw;
          return dec.v(X, Y, H(c, X, Y) + ROAD_Y + DECAL_Y * 0.9, u, v, kerb ? DK.grate : DK.manhole, 230, h0 & 255, 0);
        });
        dec.quadUp(ids[0], ids[1], ids[2], ids[3]);
      }
    }
  }

  // ---- bridge decks: resolved against each other, then built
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
    let over = false;
    for (let i = 0; i < d.x.length && !over; i++) over = overDrain(d.x[i], d.y[i], d.hw);
    buildDeck(env, over ? (up ??= new Solid()) : solid, dec, d);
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

  // ---- rail ballast: a trapezoid bank of crushed stone
  for (let k = s.line.first; k < s.line.first + s.line.count; k++) {
    if (rd.lnKind[k] === LK.rail) ballastOn(c, solid, lineOf(c, k), null);
  }

  return { surface: solid.out(), up: up?.out() ?? null, decals: dec.out(), bed: c.bed, genMs: performance.now() - t0, conc: conc?.out() ?? null };
}

/** laterite dust blown onto the edges of paved roads (dusty edges everywhere in the reference pass), and an earth
 *  road's loose earth spilt out over the ground beside it, starting inside the road.
 *  (3 to 5 Dec 2026, with Quality.groundDetail, a paved road's free edges also carried a verge of the ground's earth over
 *  them, both ways. Kobina, 5 Dec: "the new dirt in road corners is crap. pls take me back to what was there before
 *  because it no longer looks like sand and the dirt there can't be customised by hand": taken out, the paved roads'
 *  sand as it was) */
function edgeDust(c: Ctx, dec: Decals, rings: Float64Array[], k: number, otherRoadAt: (x: number, y: number, self: number) => boolean, earth: number,
  sideAt: ((x: number, y: number, self: number) => boolean) | null = null): void {
  const outward = earth > 0;
  const ts: number[] = [];
  rings.forEach((r, ri) => {
    const leftIsInside = (ri === 0) === (signedArea(r) > 0);
    const n = r.length / 2;
    for (let e = 0; e < n; e++) {
      const x0 = r[2 * e], y0 = r[2 * e + 1], x1 = r[2 * ((e + 1) % n)], y1 = r[2 * ((e + 1) % n) + 1];
      const len = Math.hypot(x1 - x0, y1 - y0);
      if (len < 0.3 || onBorder(c, x0, y0, x1, y1)) continue;
      let nx = -(y1 - y0) / len, ny = (x1 - x0) / len;     // left normal
      if (!leftIsInside) { nx = -nx; ny = -ny; }
      const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
      if (otherRoadAt(mx - nx * 0.4, my - ny * 0.4, k)) continue;    // a seam between two road surfaces
      // paved roads: dust blown onto the edge (inwards); laterite and gravel: loose material spilling outwards
      if (outward) { nx = -nx; ny = -ny; }
      const h0 = hash32((Math.imul(Math.round(mx * 4), 73856093) ^ Math.imul(Math.round(my * 4), 19349663)) >>> 0);
      const w = outward ? 0.9 + 1.2 * rand01(h0, 3) : 0.7 + 0.9 * rand01(h0, 3);
      const fade = 120 + Math.round(135 * rand01(h0, 5));
      let pa = -1, pb = -1, pc = -1;
      // (a spill starts half a metre inside the road (v -0.4 there) and runs out over the ground, so the road's straight
      // edge is under it: Kobina, 3 Dec 2026, "how the dirt grounds blend. it's sharp and not how real world dirt blends")
      const IN = 0.45;
      // (a spill lies out over open ground only: what is beside the road 0.4 m off its edge)
      if (outward && sideAt && sideAt(mx + nx * 0.4, my + ny * 0.4, -1)) continue;
      const step = (f: number) => {
        const x = x0 + (x1 - x0) * f, y = y0 + (y1 - y0) * f;
        const a = dec.v(x, y, H(c, x, y) + ROAD_Y + DECAL_Y * 0.5, len * f, 0, DK.dust, fade, h0 & 255, earth);
        const xi = x + nx * w, yi = y + ny * w;
        const b = dec.v(xi, yi, H(c, xi, yi) + (outward ? DECAL_Y : ROAD_Y + DECAL_Y * 0.5), len * f, 1, DK.dust, fade, h0 & 255, earth);
        if (pa >= 0) dec.quadUp(pa, a, b, pb);
        pb = b;
        if (outward) {
          const xo = x - nx * IN, yo = y - ny * IN;
          const ci = dec.v(xo, yo, H(c, xo, yo) + ROAD_Y + DECAL_Y * 0.5, len * f, -0.4, DK.dust, fade, h0 & 255, earth);
          if (pc >= 0) dec.quadUp(pc, ci, a, pa);
          pc = ci;
        }
        pa = a;
      };
      step(0);
      for (const f of lineSteps(c, x0, y0, x1, y1, ts)) step(f);
      step(1);
    }
  });
}

/** lane arrow, tail to tip along the line: type 1 straight, 2 left, 3 right, 4 straight and left, 5 straight and right,
 *  6 left and right (drawn by the decal shader, src/render/roadMaterial.ts); v = +1 is the left of travel */
function arrowDecal(c: Ctx, dec: Decals, pts: Float64Array, type: number, k: number): void {
  // (the shader draws in metres on this quad: roadMaterial.ts)
  arrowQuad(c, dec, pts, type, type === 1 ? 0.45 : 1.1, Math.round(255 * (0.4 + 0.6 * rand01(hash32((k + c.seed) >>> 0), 5))));
}
/** an arrow's quad from the line's first point to its last, `hw` m either side */
function arrowQuad(c: Ctx, dec: Decals, pts: Float64Array, type: number, hw: number, fade: number): void {
  const x0 = pts[0], y0 = pts[1], x1 = pts[pts.length - 2], y1 = pts[pts.length - 1];
  const len = Math.hypot(x1 - x0, y1 - y0);
  if (len < 1) return;
  const tx = (x1 - x0) / len, ty = (y1 - y0) / len, nx = -ty, ny = tx;
  const ids = [[0, -1], [1, -1], [1, 1], [0, 1]].map(([u, v]) => {
    const X = x0 + tx * len * u + nx * hw * v, Y = y0 + ty * len * u + ny * hw * v;
    return dec.v(X, Y, H(c, X, Y) + ROAD_Y + DECAL_Y, u, v, DK.arrow, fade, 0, Math.round(type));
  });
  dec.quadUp(ids[0], ids[1], ids[2], ids[3]);
}

/** the paint's seed byte at a line's first point (the shader's dash phase and wear pattern) */
const paintSeed = (x: number, y: number): number => hash32((Math.imul(Math.round(x * 7), 73856093) ^ Math.imul(Math.round(y * 7), 19349663)) >>> 0) & 255;

/** a ribbon of paint along `pts`, `hw` m either side (w -1 on its left, +1 on its right), u metres along from `along0`
 *  (a line built in parts, one a chunk, keeps its dashes' rhythm); `size` and `seed` the decal's bytes (seed -1: from
 *  its first point) */
function ribbonDecal(c: Ctx, dec: Decals, pts: Float64Array, hw: number, kind: number, fade: number, size = 0, seed = -1, along0 = 0): void {
  let pl = -1, pr = -1;
  const sd = seed >= 0 ? seed : paintSeed(pts[0], pts[1]);
  walk(c, pts, (x, y, nx, ny, along, h) => {
    const z = h + ROAD_Y + DECAL_Y;
    const l = dec.v(x + nx * hw, y + ny * hw, z, along, -1, kind, fade, sd, size);
    const r = dec.v(x - nx * hw, y - ny * hw, z, along, 1, kind, fade, sd, size);
    if (pl >= 0) dec.quadUp(pl, pr, r, l);
    pl = l; pr = r;
  }, along0);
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
    const flat: number[] = [], holes: number[] = [];
    rings.forEach((r, i) => { if (i) holes.push(flat.length / 2); for (let k = 0; k < r.length; k++) flat.push(r[k]); });
    const raw = earcut(flat, holes.length ? holes : undefined), tris: number[] = [];
    for (let t = 0; t < raw.length; t += 3) {
      const a = raw[t], b = raw[t + 1], d = raw[t + 2];
      const ccw = (flat[2 * b] - flat[2 * a]) * (flat[2 * d + 1] - flat[2 * a + 1]) - (flat[2 * b + 1] - flat[2 * a + 1]) * (flat[2 * d] - flat[2 * a]) >= 0;
      if (ccw) tris.push(a, b, d); else tris.push(a, d, b);
    }
    // (in pieces small enough to lie on the ground as drawn, as a surface is)
    const pieces: number[][] = [];
    for (const poly of convexMerge(flat, tris)) {
      const p: number[] = [];
      for (const i of poly) p.push(flat[2 * i], flat[2 * i + 1]);
      drapePieces(c, p, LEVELS - 1, pieces);
    }
    for (const p of pieces) {
      const ids: number[] = [];
      for (let i = 0; i < p.length; i += 2) {
        const x = p[i], y = p[i + 1], dx = x - mx, dy = y - my;
        ids.push(dec.v(x, y, H(c, x, y) + ROAD_Y + DECAL_Y, dx * ux + dy * uy, -dx * uy + dy * ux, MDK.hatch, m.fade, m.seed, size));
      }
      for (let i = 1; i + 1 < ids.length; i++) dec.triUp(ids[0], ids[i], ids[i + 1]);
    }
  }
  for (const p of clipLine([...ring, ring[0]], c.bounds)) ribbonDecal(c, dec, Float64Array.from(p.pts.flat()), 0.075, MDK.edge, m.fade, m.colour & 3, m.seed, p.along0);
}

/** how far a repair patch's quad reaches past its outline (m): room for its ragged edge (to 0.1 m), its seam and its
 *  band of tar (the decal shader's kind 9 takes the outline as the uv's 0..1, so this lives here alone) */
const PATCH_M = 0.18;

/** where a repair patch may lie round (x, y), from nearestEdge: [the direction (radians) of the rings' nearest edge (on
 *  a carriageway the road's own direction there: its sides run along it), the metres to that edge, the metres to the
 *  rings' edge along that direction ahead, and behind]. Once a patch as the chunk is built, no allocation */
const EDGE = new Float64Array(4);

/** fills EDGE for (x, y) inside these rings: the rings' points twice each, a few dozen patches a chunk */
function nearestEdge(rings: Float64Array[], x: number, y: number): void {
  let best = Infinity, ang = 0;
  for (const r of rings) {
    const n = r.length >> 1;
    for (let i = 0; i < n; i++) {
      const j = i + 1 < n ? i + 1 : 0;
      const ax = r[2 * i], ay = r[2 * i + 1], ex = r[2 * j] - ax, ey = r[2 * j + 1] - ay;
      const l2 = ex * ex + ey * ey;
      if (l2 < 1e-6) continue;
      const t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / l2));
      const dx = ax + ex * t - x, dy = ay + ey * t - y, d = dx * dx + dy * dy;
      if (d < best) { best = d; ang = Math.atan2(ey, ex); }
    }
  }
  // then how far the rings reach along that direction, both ways (the first edge each way a ray from (x, y) crosses)
  const cs = Math.cos(ang), sn = Math.sin(ang);
  let fwd = Infinity, back = Infinity;
  for (const r of rings) {
    const n = r.length >> 1;
    for (let i = 0; i < n; i++) {
      const j = i + 1 < n ? i + 1 : 0;
      const ax = r[2 * i] - x, ay = r[2 * i + 1] - y, ex = r[2 * j] - r[2 * i], ey = r[2 * j + 1] - r[2 * i + 1];
      const den = ex * sn - ey * cs;                     // the ray (cs, sn) against the edge a + e s
      if (Math.abs(den) < 1e-9) continue;
      const s = (ax * sn - ay * cs) / -den;
      if (s < 0 || s > 1) continue;
      const tr = (ax + ex * s) * cs + (ay + ey * s) * sn;
      if (tr >= 0) fwd = Math.min(fwd, tr); else back = Math.min(back, -tr);
    }
  }
  EDGE[0] = ang; EDGE[1] = Math.sqrt(best); EDGE[2] = fwd; EDGE[3] = back;
}

function scatterBlobs(c: Ctx, rings: Float64Array[], dec: Decals, density: number, polyIndex: number, fresh: boolean, puddles = false): void {
  const flat: number[] = [], holes: number[] = [];
  rings.forEach((r, i) => { if (i) holes.push(flat.length / 2); for (let k = 0; k < r.length; k++) flat.push(r[k]); });
  const tris = earcut(flat, holes.length ? holes : undefined);
  let seed = hash32((c.seed ^ Math.imul(polyIndex, 0x9e3779b1)) >>> 0);
  const rnd = () => (seed = hash32((seed + 0x9e3779b9) >>> 0)) / 4294967296;
  for (let t = 0; t < tris.length; t += 3) {
    const a = tris[t], b = tris[t + 1], d = tris[t + 2];
    const ax = flat[2 * a], ay = flat[2 * a + 1], bx = flat[2 * b], by = flat[2 * b + 1], dx = flat[2 * d], dy = flat[2 * d + 1];
    let n = (Math.abs((bx - ax) * (dy - ay) - (by - ay) * (dx - ax)) / 2) * density;
    while (n > 0) {
      if (n < 1 && rnd() > n) break;
      n -= 1;
      let u = rnd(), v = rnd();
      if (u + v > 1) { u = 1 - u; v = 1 - v; }
      const x = ax + (bx - ax) * u + (dx - ax) * v, y = ay + (by - ay) * u + (dy - ay) * v;
      const r = rnd();
      // fresh highway asphalt only gets the odd patch and stain (runways are fresh asphalt too)
      const kind = puddles ? DK.puddle : fresh ? (r < 0.7 ? DK.patch : DK.oil) : r < 0.45 ? DK.patch : r < 0.8 ? DK.pothole : DK.oil;
      const size = kind === DK.puddle ? 0.5 + 1.4 * rnd() : kind === DK.patch ? 0.6 + 1.3 * rnd() : kind === DK.pothole ? 0.25 + 0.45 * rnd() : 0.4 + 0.8 * rnd();
      const turn = rnd() * Math.PI;
      const sx = kind === DK.patch ? 0.6 + 0.8 * rnd() : 1;
      const s8 = Math.floor(rnd() * 255), fade = 160 + Math.floor(rnd() * 95);
      // A repair patch is cut square to the road and sized as the road wear's patches are on High and Ultra
      // (roadMaterial.ts patchAt: 0.45 to 3.5 m half along it, most of them short, 0.35 m half across to about a lane).
      // Turned at random and up to 7 m long it was a dark diamond across the lanes (Ring Road, Medium, 10 Dec 2026).
      // Its quad reaches PATCH_M past its outline (the uv's 0..1) for the shader's ragged edge, seam and tar, and the
      // whole of it stays on the road: cut narrower or shorter where the road's edge is nearer than that, and left out
      // where that leaves less than a hand's width (it reached over the edge line to the kerb: Low, 10 Dec 2026).
      // Stains and holes are round: their turn and size as they were
      const patch = kind === DK.patch;
      if (patch) nearestEdge(rings, x, y);
      const ang = patch ? EDGE[0] : turn, cs = Math.cos(ang), sn = Math.sin(ang);
      const hu = patch ? Math.min(0.45 + 3.05 * ((sx - 0.6) / 0.8) ** 2, Math.min(EDGE[2], EDGE[3]) - PATCH_M) : size;
      const hv = patch ? Math.min(0.35 + 1.25 * (size - 0.6) / 1.3, EDGE[1] - PATCH_M) : size;
      if (patch && (hu < 0.3 || hv < 0.2)) continue;
      const mu = patch ? PATCH_M / (2 * hu) : 0, mv = patch ? PATCH_M / (2 * hv) : 0;
      const eu = hu + (patch ? PATCH_M : 0), ev = hv + (patch ? PATCH_M : 0);
      const ids = [[-1, -1, -mu, -mv], [1, -1, 1 + mu, -mv], [1, 1, 1 + mu, 1 + mv], [-1, 1, -mu, 1 + mv]].map(([px, py, u0, v0]) => {
        const X = x + px * cs * eu - py * sn * ev, Y = y + px * sn * eu + py * cs * ev;
        return dec.v(X, Y, H(c, X, Y) + ROAD_Y + DECAL_Y * 0.8, u0, v0, kind, fade, s8, Math.min(255, Math.round(size * 40)));
      });
      dec.quadUp(ids[0], ids[1], ids[2], ids[3]);
    }
  }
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
const BALLAST = { top: 0.33, crest: 1.6, foot: 2.1 };
function ballastOn(c: Ctx, solid: Solid, pts: Float64Array, zAt: ((d: number) => number) | null): void {
  const { top, crest, foot } = BALLAST;
  let prev: number[] | null = null;
  walk(c, pts, (x, y, nx, ny, a, g) => {
    const h = zAt ? zAt(a) : g, zt = h + top;
    const fl = zAt ? h + 0.01 : Math.min(H(c, x + nx * foot, y + ny * foot) - 0.03, zt - 0.05);
    const fr = zAt ? h + 0.01 : Math.min(H(c, x - nx * foot, y - ny * foot) - 0.03, zt - 0.05);
    const cur = [solid.v(x + nx * foot, y + ny * foot, fl, L.ballast), solid.v(x + nx * crest, y + ny * crest, zt, L.ballast),
      solid.v(x - nx * crest, y - ny * crest, zt, L.ballast), solid.v(x - nx * foot, y - ny * foot, fr, L.ballast)];
    if (prev) { solid.quad(prev[0], prev[1], cur[1], cur[0]); solid.quad(prev[1], prev[2], cur[2], cur[1]); solid.quad(prev[2], prev[3], cur[3], cur[2]); }
    prev = cur;
  });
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
  ballastOn(c, solid, r.pts, heightsAlong(r.pts, r.z));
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
  ballastOn(c, solid, r.pts, heightsAlong(r.pts, r.z));
}

// ------------------------------------------------------------------------------------------------ detail (LOD0)
/** `edits`: the block's edits (src/data/worldEdits.ts): its kerbs changed, taken out or drawn, its furniture moved,
 *  turned, changed or taken out */
export function buildRoadDetail(p: DecodedPack, s: ChunkSlice, centre: [number, number], chunk: number, t: TerrainSampler,
  clear?: ((x: number, y: number) => boolean) | null, edits?: BlockEdits, round?: readonly (BlockEdits | undefined)[], pits?: Pits): RoadDetail | null {
  const t0 = performance.now();
  const rd = p.roads;
  if (!rd) return null;
  const c = makeCtx(p, s, centre, chunk, t, 0x5bd1, edits, round);
  c.pits = pits ?? null;
  c.dconc = CONCRETE ? drainConc() : null;
  c.cover = CONCRETE && COVER_TRACED ? new CoverSolid() : null;
  const fills = c.fills;
  editsNear(c, round, fillAreas(fills));
  const solid = new Solid();
  const mask = new Solid();
  const humps = new Decals();
  const ts: number[] = [], keep: number[] = [];
  const sEd = edits?.surfaces?.edits;

  // ---- raised sidewalks: top surface + side faces on real edges
  const side: Rgb = [200, 196, 190];
  /** a raised surface's side face along x0,y0-x1,y1 (the surface on its left when `leftIsInside`), from under the
   *  ground to its top, the top lowered where a dropped kerb lowers the surface */
  const face = (x0: number, y0: number, x1: number, y1: number, leftIsInside: boolean, lift: number) => {
    let pb = -1, pt = -1;
    const step = (f: number) => {
      const x = x0 + (x1 - x0) * f, y = y0 + (y1 - y0) * f, h = H(c, x, y);
      const b = solid.v(x, y, h - 0.05, L.concreteOld, side), tp = solid.v(x, y, liftAt(c, x, y, lift), L.concreteOld, side);
      // outward = to the right of the edge when the surface is on its left
      if (pb >= 0) { if (leftIsInside) solid.quad(pb, b, tp, pt); else solid.quad(b, pb, pt, tp); }
      pb = b; pt = tp;
    };
    lineSteps(c, x0, y0, x1, y1, ts);
    if (c.drop) { c.drop.breaks(x0, y0, x1, y1, ts); ts.sort((a, b) => a - b); }
    step(0);
    for (const f of ts) step(f);
    step(1);
  };
  /** the side faces of a raised surface's rings: where it is the city's, only outside the surfaces drawn over it, and
   *  along the edges of those that cut through it */
  const faces = (rings: Float64Array[], lift: number, cut: boolean) => {
    c.useDrop = true;
    rings.forEach((r, ri) => {
      const leftIsInside = (ri === 0) === (signedArea(r) > 0);
      const n = r.length / 2;
      for (let e = 0; e < n; e++) {
        const x0 = r[2 * e], y0 = r[2 * e + 1], x1 = r[2 * ((e + 1) % n)], y1 = r[2 * ((e + 1) % n) + 1];
        if (Math.hypot(x1 - x0, y1 - y0) < 0.05 || onBorder(c, x0, y0, x1, y1)) continue;
        if (!cut || !c.cut) { face(x0, y0, x1, y1, leftIsInside, lift); continue; }
        c.cut.outside(x0, y0, x1, y1, keep);
        for (let i = 0; i < keep.length; i += 2) {
          const ta = keep[i], tb = keep[i + 1];
          face(x0 + (x1 - x0) * ta, y0 + (y1 - y0) * ta, x0 + (x1 - x0) * tb, y0 + (y1 - y0) * tb, leftIsInside, lift);
        }
      }
    });
    // (a drawn surface cutting through it: its edges inside the surface, faced away from it)
    if (cut && c.cut) {
      const bb = ringsBox(rings), ins: number[] = [];
      for (const a of c.cut.areas) {
        if (a.bb[0] > bb[2] || a.bb[2] < bb[0] || a.bb[1] > bb[3] || a.bb[3] < bb[1]) continue;
        a.rings.forEach((r, ri) => {
          // the cut's inside is on its edge's left for its outer ring (counter-clockwise), right for its holes: the
          // raised surface is on the other side
          const cutLeft = (ri === 0) === (signedArea(r) > 0);
          const n = r.length / 2;
          for (let e = 0; e < n; e++) {
            const x0 = r[2 * e], y0 = r[2 * e + 1], x1 = r[2 * ((e + 1) % n)], y1 = r[2 * ((e + 1) % n) + 1];
            ins.length = 0; ins.push(0, 1);
            crossT(x0, y0, x1, y1, rings, ins);
            ins.sort((a2, b2) => a2 - b2);
            for (let i = 0; i + 1 < ins.length; i++) {
              const ta = ins[i], tb = ins[i + 1], tm = (ta + tb) / 2;
              if (tb - ta < 1e-4 || !pointInRings(x0 + (x1 - x0) * tm, y0 + (y1 - y0) * tm, rings)) continue;
              face(x0 + (x1 - x0) * ta, y0 + (y1 - y0) * ta, x0 + (x1 - x0) * tb, y0 + (y1 - y0) * tb, !cutLeft, lift);
            }
          }
        });
      }
    }
    c.useDrop = false;
  };
  for (let k = s.surf.first; k < s.surf.first + s.surf.count; k++) {
    if (rd.rsKind[k] !== 1) continue;
    const ed = sEd?.[k - s.surf.first], sf = surfOf(c, k, ed);
    if (!sf) continue;
    // every raised sidewalk is block paving (the pipeline's concrete ones read as plain slabs; Kobina, 8 Oct), unless
    // the editor made it of something else
    c.useCut = c.useDrop = true;
    drapeSurface(c, sf.rings, solid, ed?.mat ?? L.pavers, SIDEWALK_Y, true, ed?.pave);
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
  const kerbCol: Rgb = [196, 194, 188];
  /** how far down the kerb is here (0 as laid .. 1 flush at a dropped kerb) */
  const kerbDrop = (x: number, y: number) => (c.drop ? c.drop.kerb(x, y) : 0);
  const kerbRun = (pts: Float64Array, col: Rgb) => {
    let prev: number[] | null = null;
    walk(c, pts, (x, y, nx, ny, _along, h) => {
      const rx = x - nx * KERB_W, ry = y - ny * KERB_W, hr = H(c, rx, ry), f = kerbDrop(x, y), top = KERB_H * (1 - f) + FLUSH * f;
      const cur = [solid.v(x, y, h + ROAD_Y - 0.02, L.concreteClean, col), solid.v(x, y, h + ROAD_Y + top, L.concreteClean, col),
        solid.v(rx, ry, hr + ROAD_Y + top, L.concreteClean, col), solid.v(rx, ry, hr - 0.05, L.concreteClean, col)];
      if (prev) {
        solid.quad(prev[0], prev[1], cur[1], cur[0]);     // road-facing side
        solid.quad(prev[1], prev[2], cur[2], cur[1]);     // top
        solid.quad(prev[2], prev[3], cur[3], cur[2]);     // back
      }
      prev = cur;
    });
  };
  // With road wear: precast half-battered kerbstones (a battered face, a rounded nose) in one run, with their
  // coordinates (metres along, across from the road face, above the road) for the shader, which draws the 915 mm units,
  // their joints, chips and grime, and the paint block by block. The colour is the paint (black = bare concrete).
  // (`along0`: where on its whole line the run starts, so a kerb built in parts, one a block, keeps its stones' and its
  // paint's rhythm; `caps`: its ends that are the kerb's own, 1 the first and 2 the last, not a cut at the block's edge)
  const kerbStones = (pts: Float64Array, paint: Rgb, along0 = 0, caps = 3) => {
    let prev: number[] | null = null, first: number[] | null = null;
    const cap = (r: number[]) => { for (let j = 1; j + 1 < r.length; j++) { solid.tri(r[0], r[j], r[j + 1]); solid.tri(r[0], r[j + 1], r[j]); } };
    walk(c, pts, (x, y, nx, ny, along, h) => {
      const hr = H(c, x - nx * KERB_W, y - ny * KERB_W), f = kerbDrop(x, y);
      // (at a dropped kerb its section comes down to a flush upstand: its shader coordinates stay the stone's)
      const cur = KERB_PROFILE.map(([o, z]) =>
        solid.vr(x - nx * o, y - ny * o, h + (hr - h) * (o / KERB_W) + ROAD_Y + (z > 0 ? z * (1 - f) + Math.min(z, FLUSH) * f : z), L.kerb, paint, along, o, z));
      if (prev) for (let j = 0; j + 1 < cur.length; j++) solid.quad(prev[j], prev[j + 1], cur[j + 1], cur[j]);
      else first = cur;
      prev = cur;
    }, along0);
    if (first && prev && first !== prev) { if (caps & 1) cap(first); if (caps & 2) cap(prev); }
  };
  const YELLOW: Rgb = [236, 188, 36], PAINT_WHITE: Rgb = [236, 236, 230];
  /** a kerb laid along `pts`, bare or painted in 1 m blocks of `paint` and black */
  /** a kerb inlet (Kobina, 10 Dec 2026: "some have drain holes for water to flow down into away from the roads at
   *  selected points"): the kerb cut for INLET.w along `pts` from `d0`, a lintel over the gap (the kerb's own section
   *  above the opening, its back carried down into the ground so the kerb reads whole from behind), and a box through
   *  the kerb under it: a floor from the road's level sloping down to the back, its sides (the kerb's section where it
   *  was cut), and a dark back as the pit beyond. Real faces, so it has depth from every side */
  const inlet = (pts: Float64Array, d0: number, d1: number, paint: Rgb | null, along0: number) => {
    const run = slice(pts, d0, d1);
    if (run.length < 4) return;
    let prev: number[] | null = null;
    const zo = INLET.h, fo = kerbFaceAt(zo);
    // (the lintel: the kerb's section above the opening, its face met at the opening's top, closed under by its soffit;
    // its back down to the kerb's foot, then back up to the soffit along itself, an edge of no width)
    const prof: [number, number][] = WEAR
      ? [[fo, zo], ...KERB_PROFILE.filter(([, z]) => z > zo).slice(0, -1), [KERB_W, KERB_H], [KERB_W, -0.1], [KERB_W, zo]]
      : [[0, zo], [0, KERB_H], [KERB_W, KERB_H], [KERB_W, -0.1], [KERB_W, zo]];
    walk(c, run, (x, y, nx, ny, along, h) => {
      const hr = H(c, x - nx * KERB_W, y - ny * KERB_W);
      const cur = prof.map(([o, z]) => {
        const X = x - nx * o, Y = y - ny * o, Z = h + (hr - h) * (o / KERB_W) + ROAD_Y + z;
        return WEAR ? solid.vr(X, Y, Z, L.kerb, paint ?? [0, 0, 0], along, o, z) : solid.v(X, Y, Z, L.concreteClean, paint ?? kerbCol);
      });
      if (prev) {
        for (let j = 0; j + 1 < cur.length; j++) solid.quad(prev[j], prev[j + 1], cur[j + 1], cur[j]);
        const e = cur.length - 1;
        solid.quad(prev[e], prev[0], cur[0], cur[e]);
      }
      prev = cur;
    }, along0 + d0);
    // (the box under it: corners at the gap's two ends, from the kerb's face to just inside its back)
    const pa = at(pts, Math.max(1e-6, d0)), pb = at(pts, Math.min(polyLength(pts) - 1e-6, d1));
    if (!pa || !pb) return;
    const P = (p: [number, number, number, number], o: number, z: number): number[] => {
      const X = p[0] - p[2] * o, Y = p[1] - p[3] * o;
      return [X, Y, H(c, X, Y) + ROAD_Y + z];
    };
    // (a convex outline in the plane at one end, as a fan facing (fx, fy))
    const side = (p: [number, number, number, number], oz: [number, number][], col: Rgb, fx: number, fy: number) => {
      const id = oz.map(([o, z]) => { const q = P(p, o, z); return solid.v(q[0], q[1], q[2], L.concreteOld, col); });
      const n = oz.length, q0 = P(p, oz[0][0], oz[0][1]), q1 = P(p, oz[n - 2][0], oz[n - 2][1]), q2 = P(p, oz[n - 1][0], oz[n - 1][1]);
      const ax = q1[0] - q0[0], ay = q1[1] - q0[1], az = q1[2] - q0[2], bx = q2[0] - q0[0], by = q2[1] - q0[1], bz = q2[2] - q0[2];
      const front = (ay * bz - az * by) * fx + (az * bx - ax * bz) * fy >= 0;
      for (let j = 1; j + 1 < id.length; j++) if (front) solid.tri(id[0], id[j], id[j + 1]); else solid.tri(id[0], id[j + 1], id[j]);
    };
    // (its floor's front a few millimetres over the road, so no edge of the ground shows between them)
    const ux = pb[0] - pa[0], uy = pb[1] - pa[1], bk = KERB_W - 0.005, fl = 0.003, fb = -0.07, f0 = kerbFaceAt(fl);
    const floor: Rgb = [70, 66, 60], wall: Rgb = [52, 49, 45], back: Rgb = [16, 15, 14];
    quadFacing(solid, [P(pa, f0, fl), P(pb, f0, fl), P(pb, bk, fb), P(pa, bk, fb)], L.concreteOld, floor, 0, 0, 1);
    quadFacing(solid, [P(pa, bk, fb - 0.02), P(pb, bk, fb - 0.02), P(pb, bk, zo), P(pa, bk, zo)], L.concreteOld, back, (pa[2] + pb[2]) / 2, (pa[3] + pb[3]) / 2, 0);
    const end: [number, number][] = [[f0, fl], ...KERB_PROFILE.filter(([, z]) => z > fl && z < zo), [fo, zo], [bk, zo], [bk, fb]];
    side(pa, end, wall, ux, uy);
    side(pb, end, wall, -ux, -uy);
    // (the opening's mask, in the kerb's face, both ways: the ground under the kerb stands higher than the box's floor
    // and is cut where it is seen through the opening, as over the open drains; under the lintel nothing else sees it)
    const m = [P(pa, f0, fl - 0.01), P(pb, f0, fl - 0.01), P(pb, fo, zo), P(pa, fo, zo)].map((q) => mask.v(q[0], q[1], q[2], 0));
    mask.quad(m[0], m[1], m[2], m[3]); mask.quad(m[0], m[3], m[2], m[1]);
  };
  /** a kerb along `pts0` with inlets at `inlets` (metres along it): laid in pieces between them, each inlet's gap its own */
  const kerbInlets = (pts0: Float64Array, paint: Rgb | null, along0: number, caps: number, inlets: readonly number[]) => {
    const total = polyLength(pts0), hw = INLET.w / 2;
    const at0 = [...inlets].filter((d) => d >= hw && d <= total - hw).sort((p, q) => p - q);
    let from = 0, cap = caps & 1;
    for (const d of at0) {
      if (d - hw < from) continue;
      if (d - hw - from > 0.05) kerbAlong(slice(pts0, from, d - hw), paint, along0 + from, cap);
      inlet(pts0, d - hw, d + hw, paint, along0);
      from = d + hw; cap = 0;
    }
    if (total - from > 0.05) kerbAlong(slice(pts0, from, total), paint, along0 + from, cap | (caps & 2));
  };
  const kerbAlong = (pts0: Float64Array, paint: Rgb | null, along0 = 0, caps = 3, inlets?: readonly number[] | null) => {
    if (inlets?.length) { kerbInlets(pts0, paint, along0, caps, inlets); return; }
    // (a point wherever it passes a dropped kerb's breaks, so its tapers run between them)
    const pts = c.drop ? c.drop.densify(pts0) : pts0;
    if (WEAR) kerbStones(pts, paint ?? [0, 0, 0], along0, caps);
    else if (paint) {
      const total = polyLength(pts);
      for (let d = 0, i = Math.floor(along0); d < total; i++) {
        const e = Math.min(total, i + 1 - along0);
        kerbRun(slice(pts, d, e), i % 2 ? [42, 42, 42] : paint);
        d = e;
      }
    } else kerbRun(pts, kerbCol);
  };
  // (the editor's paint: 0 bare, 1 black and yellow, 2 black and white)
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
    kerbAlong(pts, ed?.paint !== undefined ? paintOf(ed.paint) : painted ? (rand01(hk, 19) < 0.55 ? YELLOW : PAINT_WHITE) : null, 0, 3, inletsAlong(pts, ed?.inlets));
  }
  // (the kerbs drawn or made in the editor that cross this chunk, wherever they are kept: their part here)
  for (const a of edits?.kerbs?.added ?? []) {
    if (a.hidden || a.pts.length < 2) continue;
    const whole = a.inlets?.length ? inletsAlong(Float64Array.from(a.pts.flat()), a.inlets) : null;
    for (const p of clipLine(a.pts, c.bounds, a.gaps)) {
      const part = Float64Array.from(p.pts.flat()), len = polyLength(part);
      kerbAlong(part, paintOf(a.paint ?? 0), p.along0, capsOf(p), whole?.map((d) => d - p.along0).filter((d) => d > -INLET.w && d < len + INLET.w));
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
    drainLookOn(c.dconc, k);
    if (as === 1) coveredDrain(c, solid, mask, pts, hw, k, 0, Infinity, true, ed?.cover);
    else channel(c, solid, mask, pts, hw, as === 2);
  }
  // (the road drains made in the editor of the city's, merged or broken apart, that cross this chunk: their part here,
  // built as the city's are, capped only at their own ends; slabs each by the chunk its start is in)
  for (const a of edits?.drains?.added ?? []) drawnDrain(c, solid, mask, a);

  // ---- roadside guardrails (steel W-beam on posts) and median barriers (concrete, New Jersey profile)
  for (let k = s.line.first; k < s.line.first + s.line.count; k++) {
    const kind = rd.lnKind[k];
    if (kind === LK.guardrail) guardrail(c, solid, lineOf(c, k));
    else if (kind === LK.barrier) jerseyBarrier(c, solid, lineOf(c, k));
  }

  // ---- slab crossings over open drains at compound gates
  for (let k = s.line.first; k < s.line.first + s.line.count; k++) {
    if (rd.lnKind[k] !== LK.drainCrossing) continue;
    const pts = lineOf(c, k);
    const hw = Math.max(0.4, rd.lnW[k] / 10) / 2 + 0.22, slabCol: Rgb = [178, 174, 166];
    let prev: number[] | null = null;
    walk(c, pts, (x, y, nx, ny, _a, h) => {
      const t = h + 0.1;
      const cur = [solid.v(x + nx * hw, y + ny * hw, t, L.concreteOld, slabCol), solid.v(x - nx * hw, y - ny * hw, t, L.concreteOld, slabCol)];
      if (prev) { solid.quad(prev[0], prev[1], cur[1], cur[0]); }
      prev = cur;
    });
  }

  // ---- railway sleepers and rails (ballast is in the base mesh); up on a bridge or a bank, at its formation
  for (let k = s.line.first; k < s.line.first + s.line.count; k++) {
    if (rd.lnKind[k] !== LK.rail) continue;
    sleepersAndRails(c, solid, lineOf(c, k), rd.lnW[k] / 100 || 1.067);
  }
  for (let k = s.bridge.first; k < s.bridge.first + s.bridge.count; k++) {
    if (rd.brKind[k] < 3) continue;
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
  let props = new Float32Array((s.furn.count + ramps * 2) * 6);
  let n = 0;
  const rampAt: number[] = [];
  let lamps: LampAxes | null = null;
  /** the utility poles by their place, quantised as the cables' ends are: their record in props (its foot, its heading) */
  const poleAt = new Map<number, number>();
  const fe = edits?.furniture;
  for (let j = 0; j < s.furn.count; j++) {
    const k = s.furn.first + j;
    const x = c.ox + rd.fxQ[2 * k] * c.q, y = c.oy + rd.fxQ[2 * k + 1] * c.q;
    const type = rd.fxType[k], v = rd.fxVar[k];
    const ed = fe?.[j];
    if (ed?.hidden || (clear && isTrade(type) && clear(x, y))) continue;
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
  if (n * 6 < props.length) props = props.slice(0, n * 6);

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
    decals: humps.out(), conc: c.dconc?.s.out() ?? null, cover: c.cover?.out() ?? null, genMs: performance.now() - t0 };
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
function drawnDrain(c: Ctx, s: Solid, mask: Solid, a: CityDrainLine): void {
  if (a.hidden || a.pts.length < 2) return;
  const hw = Math.max(0.4, a.w) / 2;
  let k = 0;
  for (let i = 0; i < a.id.length; i++) k = (Math.imul(k, 31) + a.id.charCodeAt(i)) >>> 0;
  drainLookOn(c.dconc, k);
  if (a.kind === 1) {
    // (slabs laid along each part of it on its own, from its start: a part's last slab ends where the part does)
    for (const [r0, r1] of runsOf(a.pts.length, a.gaps)) {
      const run = r0 === 0 && r1 === a.pts.length - 1 ? a.pts : a.pts.slice(r0, r1 + 1), whole = Float64Array.from(run.flat());
      const cover = a.cover ? a.cover.slice(r0, r1) : null;
      for (const p of clipLine(run, c.bounds)) coveredDrain(c, s, mask, whole, hw, k + r0, p.along0, p.along0 + polyLength(Float64Array.from(p.pts.flat())), p.end, cover);
    }
    return;
  }
  for (const p of clipLine(a.pts, c.bounds, a.gaps)) channel(c, s, mask, Float64Array.from(p.pts.flat()), hw, a.kind === 2, capsOf(p));
}

/** where a road drain's concrete goes with the concrete library on (Quality.concrete): a ConcSolid of its own with the
 *  drain's look, its heights over the channel's floor (`floor.z`, set before each section) so its growth keeps to the
 *  foot of the walls. Without it: the detail's solid, the road shader's plain concrete */
interface DrainConc { s: ConcSolid; floor: { z: number } }
function drainConc(): DrainConc {
  const floor = { z: 0 };
  return { s: new ConcSolid(() => floor.z), floor };
}
/** the drain's look into its sink's vertices from here on */
function drainLookOn(dc: DrainConc | null | undefined, k: number): void { if (dc) packConcrete(drainLook(k), dc.s.look); }

/** open U-channel (or a V-shaped earth ditch): inner walls, floor, lips, end caps, and the opening for the stencil mask.
 *  `caps`: which ends are capped, 1 the first and 2 the last (both: a whole drain; a drain built in parts, one a chunk,
 *  is capped at its own ends only). `bare`: the channel under a covered drain's slabs, walls and floor only (no lips,
 *  opening or collision: the slabs are over it).
 *
 *  Nothing may show the ground through it from any side (Kobina, 10 Dec 2026, shots of the ground seen through a
 *  drain's top at a grazing look): the opening's mask lies between the ground and the walls' tops (3 cm over the ground,
 *  3 cm under the tops) and reaches the walls. The terrain is cut wherever the mask is seen, and a mask above the
 *  ground was seen shifted from it at a slant: the ground left hanging over the near side of the channel, cut away past
 *  the far wall. Below the tops, the far wall hides whatever its mask cuts behind it, and the near wall's lip hides the
 *  ground it leaves; a lip's outer edge has a face down into the ground (a look under it went through the drain), and
 *  a capped end has a lip and a face of its own. A ditch has no walls above the ground: its mask lies at its edges. */
function channel(c: Ctx, s: Solid, mask: Solid, pts: Float64Array, hw: number, ditch: boolean, caps = 3, bare = false): void {
  const depth = ditch ? 0.35 : 0.6;
  const dc = ditch ? null : c.dconc ?? null;
  const wall: Rgb = ditch ? [175, 128, 98] : dc ? [214, 212, 206] : [190, 186, 178];
  const floor: Rgb = ditch ? [128, 86, 60] : dc ? [150, 145, 136] : [100, 95, 86];
  const layer = ditch ? L.laterite : L.concrete;
  // (the concrete into its own mesh with the library, else the road shader's)
  const V = (x: number, y: number, h: number, col: Rgb) => (dc ? dc.s.v(x, y, h, col) : s.v(x, y, h, layer, col));
  const Q = (a: number, b: number, d: number, e: number) => (dc ? dc.s.quad(a, b, d, e) : s.quad(a, b, d, e));
  const FASCIA = 0.08, LIP = 0.12;
  let prev: number[] | null = null, prevM: number[] | null = null;
  // as collision (c.pits): each step's opening, wall to wall, and its walls and floor (a ditch's two slopes), and the
  // ends; a section is its left top, right top, middle and floor
  const P = bare ? null : c.pits;
  let prevP: number[] | null = null;
  const quad = (a: readonly number[], b: readonly number[], d: readonly number[], e: readonly number[]) => P!.tris.push(...a, ...b, ...d, ...a, ...d, ...e);
  /** an end's lip, out `dir` (-1 back from the first section, 1 on from the last) along the drain, its top and the
   *  faces down into the ground under its three outer edges */
  const endLip = (x: number, y: number, nx: number, ny: number, cur: number[], dir: number) => {
    const dx = ny * dir, dy = -nx * dir;
    const lx = x + nx * (hw + LIP), ly = y + ny * (hw + LIP), rx = x - nx * (hw + LIP), ry = y - ny * (hw + LIP);
    const ex = lx + dx * LIP, ey = ly + dy * LIP, fx = rx + dx * LIP, fy = ry + dy * LIP;
    const hE = H(c, ex, ey), hF = H(c, fx, fy);
    const e6 = V(ex, ey, hE + 0.06, wall), e7 = V(fx, fy, hF + 0.06, wall);
    const e6b = V(ex, ey, hE - FASCIA, wall), e7b = V(fx, fy, hF - FASCIA, wall), c6b = cur[8], c7b = cur[9];
    if (dir < 0) {
      Q(e7, cur[7], cur[6], e6);          // top
      Q(e6b, e7b, e7, e6);                // its end
      Q(e6, cur[6], c6b, e6b);            // its left side, on from the left lip's
      Q(e7b, c7b, cur[7], e7);            // its right side
    } else {
      Q(cur[7], e7, e6, cur[6]);
      Q(e7b, e6b, e6, e7);
      Q(cur[6], e6, e6b, c6b);
      Q(c7b, e7b, e7, cur[7]);
    }
  };
  let last: [number, number, number, number] = [0, 0, 0, 0];
  walk(c, pts, (x, y, nx, ny, _along, h) => {
    const lx = x + nx * hw, ly = y + ny * hw, rx = x - nx * hw, ry = y - ny * hw;
    // each lip sits on its own ground (drains cross slopes); the floor follows the centreline
    // ditches have no lip: their edges sit a centimetre under the ground, which closes over them at the cut line
    const lift = ditch ? -0.01 : 0.03;
    const gl = H(c, lx, ly), gr = H(c, rx, ry), hl = gl + lift, hr = gr + lift, bot = Math.min(hl, hr, h + 0.03) - depth;
    if (dc) dc.floor.z = bot;
    const olx = lx + nx * LIP, oly = ly + ny * LIP, orx = rx - nx * LIP, ory = ry - ny * LIP;
    const gol = H(c, olx, oly), gor = H(c, orx, ory);
    const cur = ditch
      ? [s.v(lx, ly, hl, layer, wall), s.v(x, y, bot, layer, floor), s.v(rx, ry, hr, layer, wall)]
      : [V(lx, ly, hl + 0.03, wall), V(lx, ly, bot, wall), V(lx, ly, bot, floor),
        V(rx, ry, bot, floor), V(rx, ry, bot, wall), V(rx, ry, hr + 0.03, wall),
        ...(bare ? [] : [V(olx, oly, gol + 0.06, wall), V(orx, ory, gor + 0.06, wall),
          V(olx, oly, gol - FASCIA, wall), V(orx, ory, gor - FASCIA, wall)])];
    // the opening's mask: wall to wall, 3 cm over the ground (a ditch's at its edges)
    const m = bare ? null : [mask.v(lx, ly, ditch ? hl : gl + 0.03, 0), mask.v(rx, ry, ditch ? hr : gr + 0.03, 0)];
    if (prev) {
      if (ditch) {
        s.quad(prev[0], prev[1], cur[1], cur[0]); s.quad(prev[1], prev[2], cur[2], cur[1]);
      } else {
        Q(prev[0], prev[1], cur[1], cur[0]);       // left inner wall, faces the channel
        Q(prev[2], prev[3], cur[3], cur[2]);       // floor
        Q(prev[4], prev[5], cur[5], cur[4]);       // right inner wall
        if (!bare) {
          Q(prev[6], prev[0], cur[0], cur[6]);     // left lip
          Q(prev[5], prev[7], cur[7], cur[5]);     // right lip
          Q(prev[6], cur[6], cur[8], prev[8]);     // the left lip's outer face, down into the ground
          Q(prev[9], cur[9], cur[7], prev[7]);     // the right lip's
        }
      }
      if (m && prevM) { mask.quad(prevM[0], prevM[1], m[1], m[0]); mask.quad(prevM[0], m[0], m[1], prevM[1]); }
    } else if (caps & 1) {
      if (ditch) s.tri(cur[2], cur[1], cur[0]);          // start cap, faces along the ditch
      else {
        Q(cur[1], cur[0], cur[5], cur[4]);                 // start cap, faces along the channel
        if (!bare) endLip(x, y, nx, ny, cur, -1);
      }
    }
    last = [x, y, nx, ny];
    prev = cur; prevM = m;
    if (P) {
      // (the walls' tops at the ground: the lip drawn on them is left out, a rim a walker would stub a toe on)
      const top = ditch ? 0 : -0.03;
      const lt = [lx, ly, hl + top], rt = [rx, ry, hr + top], lb = ditch ? [x, y, bot] : [lx, ly, bot], rb = ditch ? lb : [rx, ry, bot];
      const sec = (q: number[], k: number) => q.slice(3 * k, 3 * k + 3);
      if (prevP) {
        P.open.push(4, prevP[0], prevP[1], lx, ly, rx, ry, prevP[3], prevP[4]);
        quad(sec(prevP, 0), sec(prevP, 2), lb, lt);
        if (!ditch) quad(sec(prevP, 2), sec(prevP, 3), rb, lb);
        quad(sec(prevP, 3), sec(prevP, 1), rt, rb);
      } else if (!ditch && caps & 1) quad(lt, lb, rb, rt);
      prevP = [...lt, ...rt, ...lb, ...rb];
    }
  });
  const e = prev as number[] | null;
  if (e && caps & 2) {
    if (ditch) s.tri(e[0], e[1], e[2]);                    // end cap
    else {
      Q(e[4], e[5], e[0], e[1]);
      if (!bare) endLip(last[0], last[1], last[2], last[3], e, 1);
    }
  }
  const lp = prevP as number[] | null;
  if (P && lp && !ditch && caps & 2) quad(lp.slice(0, 3), lp.slice(6, 9), lp.slice(9, 12), lp.slice(3, 6));
}

/** a covered drain's sections: precast slabs over its walls' tops, a cover cast over it and brushed (Kobina, 10 Dec 2026:
 *  "some parts are fully covered and some with slabs"), or precast slabs laid between its walls, their tops showing either
 *  side, with a slot at each joint half in each slab (his picture, the same day: "make another variation that matched the
 *  reference image and make it the default"); `cover` of a drain line (src/data/worldEdits.ts) a stretch at a time: 0 as
 *  the drain's own mix, COVER.slabs + 1, COVER.cast + 1, COVER.inset + 1 */
export const COVER = { slabs: 0, cast: 1, inset: 2 } as const;
/** how far a covered drain's top stands over the ground at its edges (m: a centimetre under a raised sidewalk's top, so
 *  one beside a sidewalk reads level with it and no step of the sidewalk's side shows over it), how thick its slabs are,
 *  how far past the channel's walls it reaches each side (the open channel's lips reach as far, so the two meet edge to
 *  edge) */
const COVER_UP = SIDEWALK_UP - 0.01, COVER_THICK = 0.12, COVER_OVER = 0.12;

/** a covered drain's top, drawn by its own shader (CoverMesh, src/render/drainCover.ts) */
export class CoverSolid {
  p = new F32(); uv = new F32(); par = new U8(); i = new U32(); b = new Bounds3(); nv = 0;
  v(x: number, y: number, h: number, u: number, o: number, par: readonly number[]): number {
    this.p.push3(x, h, -y); this.uv.push2(u, o); this.par.push4(par[0], par[1], par[2], par[3]); this.b.add(x, h, -y);
    return this.nv++;
  }
  quad(a: number, b: number, c: number, d: number): void { this.i.push3(a, b, c); this.i.push3(a, c, d); }
  out(): CoverMesh | null {
    return this.i.n ? { positions: this.p.out(), uvs: this.uv.out(), params: this.par.out(), indices: this.i.out(), bounds: this.b.out() } : null;
  }
}

/** a covered drain: its top one sheet over the channel a run at a time, its edges down into the ground, its slabs' ends
 *  where one is missing (about one in twenty-five of the slab sections': the open channel under it, as an open drain).
 *  Its slabs are whole, each `ls` long (0.5 to 0.75 m, the drain's own), counted from its start; sections and missing
 *  slabs are whole slabs, so a drain built in parts lays them alike in every chunk. The slabs' joints, their slots, the
 *  cast cover's brushing and saw cuts are the shader's (High and Ultra, src/render/drainCover.ts: traced into, so they
 *  have depth at any angle), or painted (Low and Medium: the joints and slots dark on the road shader's concrete).
 *  `from`, `to`: the slabs whose start is that far along (m) are this chunk's, of a drain built in parts (`last`: its
 *  part is the drain's last); `cover`: the editor's per stretch of `pts` (COVER + 1; 0 or none: the drain's mix) */
function coveredDrain(c: Ctx, s: Solid, mask: Solid, pts: Float64Array, hw: number, k: number, from = 0, to = Infinity, last = true,
  cover?: readonly number[] | null): void {
  const total = polyLength(pts);
  if (total < 0.3) return;
  const h = hash32((Math.imul(k, 7919) + 17) >>> 0);
  const ns = Math.max(1, Math.round(total / (0.5 + rand01(h, 7) * 0.25))), ls = total / ns;
  const W = hw + COVER_OVER;
  // the stretches' ends along the drain (the editor's kinds are per stretch of its line)
  let segEnd: number[] | null = null;
  if (cover?.some((v) => v > 0)) {
    segEnd = [];
    for (let i = 1, acc = 0; i < pts.length / 2; i++) { acc += Math.hypot(pts[2 * i] - pts[2 * i - 2], pts[2 * i + 1] - pts[2 * i - 1]); segEnd.push(acc); }
  }
  // the drain's own mix: runs of 6 to 36 slabs (laid between its walls) and casts of 5 to 22, about a third of it cast,
  // which first by its number
  const mix: number[] = [];
  for (let i = 0, run = 0, kind = rand01(h, 9) < 0.35 ? COVER.cast : COVER.inset; i < ns; run++) {
    const n = kind === COVER.cast ? 5 + Math.floor(rand01(h, 40 + run) * 18) : 6 + Math.floor(rand01(h, 40 + run) * 31);
    for (let j = 0; j < n && i < ns; j++, i++) mix.push(kind);
    kind = kind === COVER.cast ? COVER.inset : COVER.cast;
  }
  const kindOf = (i: number): number => {
    if (segEnd && cover) {
      const m = (i + 0.5) * ls;
      let g = 0;
      while (g < segEnd.length - 1 && segEnd[g] < m) g++;
      if ((cover[g] ?? 0) > 0) return cover[g] - 1;
    }
    return mix[i];
  };
  const missing = (i: number) => kindOf(i) !== COVER.cast && rand01(hash32((Math.imul(k, 7919) + i) >>> 0), 1) < 0.04;
  const dc = c.dconc ?? null, cs = c.cover ?? null;
  const edge: Rgb = dc ? [214, 212, 206] : [196, 192, 184];
  const V = (x: number, y: number, z: number) => (dc ? dc.s.v(x, y, z, edge) : s.v(x, y, z, L.concrete, edge));
  const Q = (a: number, b: number, d: number, e: number) => (dc ? dc.s.quad(a, b, d, e) : s.quad(a, b, d, e));
  const i0 = Math.max(0, Math.ceil(from / ls - 1e-6)), i1 = last ? ns : Math.min(ns, Math.ceil(to / ls - 1e-6));
  if (i1 <= i0) return;
  /** a slab run's end across the drain at slab `i` (its start, `dir` -1, or end, 1), down to the channel under it
   *  (`deep`: a missing slab beside it) or into the ground (the drain's own end) */
  const endFace = (i: number, dir: number, deep: boolean) => {
    const p = at(pts, Math.min(total - 1e-6, Math.max(1e-6, i * ls)));
    if (!p) return;
    const [x, y, nx, ny] = p;
    const lx = x + nx * W, ly = y + ny * W, rx = x - nx * W, ry = y - ny * W;
    const hl = H(c, lx, ly), hr = H(c, rx, ry);
    if (dc) dc.floor.z = Math.min(hl, hr) - 0.6;
    const a = V(lx, ly, hl + COVER_UP), b = V(rx, ry, hr + COVER_UP);
    const a2 = V(lx, ly, deep ? hl + COVER_UP - COVER_THICK : hl - 0.08), b2 = V(rx, ry, deep ? hr + COVER_UP - COVER_THICK : hr - 0.08);
    // (faces back along the drain at a run's start, on along it at its end)
    if (dir < 0) Q(a2, b2, b, a); else Q(b2, a2, a, b);
  };
  /** the sheet over slabs ia .. ib (one kind), its edges into the ground */
  const sheet = (ia: number, ib: number, kind: number) => {
    const run = slice(pts, ia * ls, ib * ls);
    if (run.length < 4) return;
    const par = [kind, Math.round(ls * 100), k & 255, Math.min(255, Math.round(hw * 100))];
    let prev: number[] | null = null;
    walk(c, run, (x, y, nx, ny, along) => {
      const lx = x + nx * W, ly = y + ny * W, rx = x - nx * W, ry = y - ny * W;
      const hl = H(c, lx, ly), hr = H(c, rx, ry), u = ia + along / ls;
      if (dc) dc.floor.z = Math.min(hl, hr) - 0.6;
      let tl: number, tr: number;
      if (cs) { tl = cs.v(lx, ly, hl + COVER_UP, u, W, par); tr = cs.v(rx, ry, hr + COVER_UP, u, -W, par); }
      else { tl = s.v(lx, ly, hl + COVER_UP, L.concrete, edge); tr = s.v(rx, ry, hr + COVER_UP, L.concrete, edge); }
      const cur = [tl, tr, V(lx, ly, hl + COVER_UP), V(rx, ry, hr + COVER_UP), V(lx, ly, hl - 0.08), V(rx, ry, hr - 0.08)];
      if (prev) {
        if (cs) cs.quad(prev[1], cur[1], cur[0], prev[0]); else s.quad(prev[1], cur[1], cur[0], prev[0]);   // the top
        Q(prev[2], cur[2], cur[4], prev[4]);           // its left edge, down into the ground
        Q(prev[5], cur[5], cur[3], prev[3]);           // its right edge
      }
      prev = cur;
    });
    if (!cs) paint(ia, ib, kind);
  };
  /** Low and Medium: the joints and slots, and the cast cover's saw cuts, painted dark on the sheet a few millimetres
   *  over it */
  const dark: Rgb = [40, 38, 35];
  const mark = (d: number, o0: number, o1: number, a0: number, a1: number) => {
    const p = at(pts, Math.min(total - 1e-6, Math.max(1e-6, d)));
    if (!p) return;
    const [x, y, nx, ny] = p, tx = ny, ty = -nx;
    const hl = H(c, x + nx * W, y + ny * W), hr = H(c, x - nx * W, y - ny * W);
    const z = (o: number) => hr + (hl - hr) * (o + W) / (2 * W) + COVER_UP + 0.006;
    const q = [[o1, a0], [o1, a1], [o0, a1], [o0, a0]].map(([o, a]) => s.v(x + nx * o + tx * a, y + ny * o + ty * a, z(o), L.concrete, dark));
    // (counter-clockwise from over it, as the sheet's top: along, then to its left)
    s.quad(q[3], q[2], q[1], q[0]);
  };
  const paint = (ia: number, ib: number, kind: number) => {
    if (kind === COVER.cast) {
      const every = Math.max(3, Math.round(3 / ls));
      for (let i = ia + 1; i < ib; i++) if (i % every === 0) mark(i * ls, -W, W, -0.004, 0.004);
      return;
    }
    if (kind === COVER.inset) {
      // (between the walls: the gap to each wall's top along each slab, the joints across it, a slot over each joint)
      const E = hw + 0.03, sv = (hw + 0.02) * 0.58;
      for (let i = ia; i < ib; i++) {
        mark((i + 0.5) * ls, E, E + 0.01, -ls / 2, ls / 2); mark((i + 0.5) * ls, -E - 0.01, -E, -ls / 2, ls / 2);
        if (i > ia) { mark(i * ls, -E, E, -0.004, 0.004); mark(i * ls, -sv, sv, -0.02, 0.02); }
      }
      return;
    }
    for (let i = ia; i < ib; i++) {
      if (i > ia) mark(i * ls, -W, W, -0.009, 0.009);
      const m = (i + 0.5) * ls;
      mark(m, hw * 0.4, hw * 0.4 + 0.12, -0.02, 0.02); mark(m, -hw * 0.4 - 0.12, -hw * 0.4, -0.02, 0.02);
    }
  };
  // the runs of this chunk's slabs: a sheet over each run of one kind, the open channel where slabs are missing
  let a = i0;
  while (a < i1) {
    const gone = missing(a), kind = kindOf(a);
    let b = a + 1;
    while (b < i1 && missing(b) === gone && (gone || kindOf(b) === kind)) b++;
    if (gone) {
      // the channel under the missing slabs open, and on under the slabs either side a little, closed there
      const d0 = a * ls, d1 = b * ls, under = 0.35;
      channel(c, s, mask, slice(pts, d0, d1), hw, false, (a === 0 ? 1 : 0) | (b === ns ? 2 : 0));
      if (a > 0) channel(c, s, mask, slice(pts, Math.max(0, d0 - under), d0), hw, false, 1, true);
      if (b < ns) channel(c, s, mask, slice(pts, d1, Math.min(total, d1 + under)), hw, false, 2, true);
    } else {
      sheet(a, b, kind);
      if (a === 0 || missing(a - 1)) endFace(a, -1, a > 0);
      if (b === ns || missing(b)) endFace(b, 1, b < ns);
    }
    a = b;
  }
}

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
    const h = (zAt ? zAt(d) : H(c, x, y)) + 0.24;
    const hl = 1.25, ht = 0.11;
    const corners = [[-hl, -ht], [hl, -ht], [hl, ht], [-hl, ht]].map(([a, b]) => [x + nx * a + tx * b, y + ny * a + ty * b]);
    const top = corners.map(([X, Y]) => s.v(X, Y, h + 0.12, L.concreteOld, sl));
    const bot = corners.map(([X, Y]) => s.v(X, Y, h + 0.06, L.concreteOld, sl));      // (the rest is in the ballast)
    s.quad(top[0], top[3], top[2], top[1]);           // corners run clockwise in map view
    for (let k = 0; k < 4; k++) { const k2 = (k + 1) % 4; s.quad(bot[k2], bot[k], top[k], top[k2]); }
  }
  for (const sgn of [-1, 1]) {
    let prev: number[] | null = null;
    walk(c, pts, (x, y, nx, ny, a, h) => {
      const X = x + nx * sgn * gauge / 2, Y = y + ny * sgn * gauge / 2, z = (zAt ? zAt(a) : h) + 0.51;
      const cur = [s.v(X + nx * 0.035, Y + ny * 0.035, z - 0.15, L.concreteOld, steel), s.v(X + nx * 0.035, Y + ny * 0.035, z, L.concreteOld, steel),
        s.v(X - nx * 0.035, Y - ny * 0.035, z, L.concreteOld, steel), s.v(X - nx * 0.035, Y - ny * 0.035, z - 0.15, L.concreteOld, steel)];
      if (prev) for (const [a, b] of [[0, 1], [1, 2], [2, 3]] as const) { s.quad(prev[a], cur[a], cur[b], prev[b]); s.quad(prev[a], prev[b], cur[b], cur[a]); }
      prev = cur;
    });
  }
}

/** steel W-beam guardrail: posts every 2 m and a two-sided rail band 0.5-0.8 m up */
function guardrail(c: Ctx, s: Solid, pts: Float64Array): void {
  const steel: Rgb = [170, 176, 182], post: Rgb = [120, 124, 128];
  const total = polyLength(pts);
  for (let d = 0.5; d < total; d += 2) {
    const p = at(pts, d);
    if (!p) break;
    const [x, y, nx, ny] = p;
    const tx = ny, ty = -nx, h = H(c, x, y), r = 0.06;
    const corners = [[-r, -r], [r, -r], [r, r], [-r, r]].map(([a, b]) => [x + nx * a + tx * b, y + ny * a + ty * b]);
    const bot = corners.map(([X, Y]) => s.v(X, Y, h - 0.1, L.concreteClean, post));
    const top = corners.map(([X, Y]) => s.v(X, Y, h + 0.78, L.concreteClean, post));
    for (let k = 0; k < 4; k++) { const k2 = (k + 1) % 4; s.quad(bot[k2], bot[k], top[k], top[k2]); }
  }
  let prev: number[] | null = null;
  walk(c, pts, (x, y, nx, ny, _a, h) => {
    const X = x + nx * 0.1, Y = y + ny * 0.1;          // the beam sits on the road side of the posts
    const cur = [s.v(X, Y, h + 0.5, L.concreteClean, steel), s.v(X, Y, h + 0.62, L.concreteClean, steel), s.v(X + nx * 0.06, Y + ny * 0.06, h + 0.66, L.concreteClean, steel),
      s.v(X, Y, h + 0.7, L.concreteClean, steel), s.v(X, Y, h + 0.82, L.concreteClean, steel)];
    if (prev) for (let k = 0; k < 4; k++) { s.quad(prev[k], cur[k], cur[k + 1], prev[k + 1]); s.quad(prev[k], prev[k + 1], cur[k + 1], cur[k]); }
    prev = cur;
  });
}

/** concrete median barrier: 0.6 m base, 0.2 m top, 0.8 m tall */
function jerseyBarrier(c: Ctx, s: Solid, pts: Float64Array): void {
  const col: Rgb = [214, 212, 206];
  const prof = [[-0.3, -0.05], [-0.28, 0.08], [-0.13, 0.28], [-0.1, 0.8], [0.1, 0.8], [0.13, 0.28], [0.28, 0.08], [0.3, -0.05]];
  let prev: number[] | null = null;
  walk(c, pts, (x, y, nx, ny, _a, h) => {
    const cur = prof.map(([o, z]) => s.v(x + nx * o, y + ny * o, h + z, L.concreteClean, col));
    if (prev) for (let k = 0; k + 1 < prof.length; k++) s.quad(prev[k], prev[k + 1], cur[k + 1], cur[k]);
    prev = cur;
  });
}
