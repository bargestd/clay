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
import { MESH_STEP, type TerrainSampler } from './terrainSampler';
import type { RoadZone } from '../roads/types';
import { buildDeck, makeDeck, resolveDecks, type Deck, type DeckEnv } from './deck';
import { DECAL_Y, DK, L, ROAD_Y, type Rgb } from './roadKinds';

export { DK, L };

/** pack.py LINE_KIND */
const LK = { kerb: 0, kerbPainted: 1, drainOpen: 10, drainSlab: 11, ditch: 12, drainCrossing: 13, centreDash: 20, centreSolid: 21, laneDash: 22, edge: 23, stop: 24, zebra: 25, rut: 26, arrow: 27, rail: 30, guardrail: 31, barrier: 32, axis: 40 } as const;
/** furniture types (roads.py F) */
export const FT = { streetlightDouble: 1, streetlightSolar: 2, busStopPole: 10, speedBump: 17 } as const;
/** the roadside trade and advertising placed by rule (roads.py F: billboards 12 and 13, kiosks 14 and 15, umbrella
 *  stalls 16): they give way where `clear` says (a fuel station's forecourt, its totem and signs: src/fuel) */
const isTrade = (type: number): boolean => type >= 12 && type <= 16;

const SHOULDER_Y = 0.035, KERB_H = 0.15, KERB_W = 0.18, SIDEWALK_Y = 0.18;
/** a median island's top: soil or paving a few centimetres under its kerbs' tops */
const MEDIAN_Y = 0.11;
/** a half-battered kerbstone's section: metres back from the road face, metres above the road surface */
const KERB_PROFILE: [number, number][] = [[0, -0.02], [0.004, 0.072], [0.02, 0.122], [0.036, 0.143], [0.058, KERB_H], [KERB_W, KERB_H], [KERB_W, -0.1]];
/** draping tolerances (m): surfaces, and lines lying on them (together under DECAL_Y) */
const TOL_SURF = 0.01, TOL_LINE = 0.006;
/** grid levels: 7.8125 m (the terrain's finest LOD) times 2^k */
const LEVELS = 4;
const WHITE: Rgb = [255, 255, 255];

/** Road wear (High and Ultra): carriageways carry road coordinates for the shader's wear, kerbs their profile, and the
 *  scattered patch / pothole decals give way to the shader's own. Set by the page (gen.worker.ts 'init'). */
let WEAR = false;
export function setRoadWear(on: boolean): void { WEAR = on; }
/** median islands between dual carriageways (Quality.medians): pack surfaces of kind 4 */
let MEDIANS = true;
export function setRoadMedians(on: boolean): void { MEDIANS = on; }

export interface SolidMesh { positions: Float32Array; layers: Uint8Array; colors: Uint8Array; indices: Uint32Array; bounds: Float32Array;
  /** road coordinates per vertex (the shader's aRd, four each), where the mesh has any: carriageways (metres along the
   *  road, offset from its centre line, half width, and how far the surface's real edge lies inside the nominal one)
   *  and kerbs (metres along, across and above the road, 0) */
  road?: Float32Array }
export interface DecalMesh { positions: Float32Array; uvs: Float32Array; params: Uint8Array; indices: Uint32Array; bounds: Float32Array }
export interface MaskMesh { positions: Float32Array; indices: Uint32Array; bounds: Float32Array }
export interface RoadBase { surface: SolidMesh | null; decals: DecalMesh | null; genMs: number }
/** props: per instance type, x, y, z (ground), heading (rad, clockwise from north), variant */
export interface RoadDetail { solid: SolidMesh | null; mask: MaskMesh | null; props: Float32Array; cables: Float32Array; genMs: number }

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

class Decals {
  p = new F32(); uv = new F32(); prm = new U8(); i = new U32(); b = new Bounds3();
  nv = 0;
  /** u: metres along, w: across (-1..1, or 0..1 for blobs and dust), params: kind, fade, seed, size */
  v(x: number, y: number, h: number, u: number, w: number, kind: number, fade: number, seed: number, size: number): number {
    this.p.push3(x, h, -y); this.uv.push2(u, w); this.prm.push4(kind, fade, seed, size);
    this.b.add(x, h, -y);
    return this.nv++;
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
  readonly x0: number; readonly y1: number; readonly inv: number;
  constructor(t: TerrainSampler, level: number) {
    const g = t.t.detail;
    this.x0 = g.bounds[0]; this.y1 = g.bounds[3];
    this.inv = 1 / (MESH_STEP * 2 ** level);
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
  /** drape on the ground as it was beside a cutting (a ring's surface over the cutting it bridges: pack kind 3) */
  high: boolean }

function makeCtx(p: DecodedPack, s: ChunkSlice, centre: [number, number], chunk: number, t: TerrainSampler, salt: number): Ctx {
  const [ox, oy] = centre;
  return { rd: p.roads!, ox, oy, q: p.quant, t, g: Array.from({ length: LEVELS }, (_, k) => new Grid(t, k)),
    bounds: [ox - chunk / 2, oy - chunk / 2, ox + chunk / 2, oy + chunk / 2],
    seed: hash32((Math.imul(s.ci, 4099) ^ Math.imul(s.cj, 131) ^ salt) >>> 0), high: false };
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

const H = (c: Ctx, x: number, y: number) => (c.high ? c.t.highAt(x, y) : c.t.heightAt(x, y));

/** a convex piece lies within `tol` of the terrain when fan-triangulated (checked along the edges and inside) */
function flatPiece(c: Ctx, p: number[], tol: number): boolean {
  const n = p.length / 2;
  const hz = new Float64Array(n);
  for (let i = 0; i < n; i++) hz[i] = H(c, p[2 * i], p[2 * i + 1]);
  const ax = p[0], ay = p[1];
  for (let b = 1; b + 1 < n; b++) {
    const d = b + 1, bx = p[2 * b], by = p[2 * b + 1], dx = p[2 * d], dy = p[2 * d + 1];
    const longest = Math.max(Math.hypot(bx - ax, by - ay), Math.hypot(dx - bx, dy - by), Math.hypot(ax - dx, ay - dy));
    const m = Math.max(2, Math.ceil(longest / 6));          // barycentric sample grid, about every 6 m
    for (let u = 0; u <= m; u++) {
      for (let v = 0; u + v <= m; v++) {
        if ((u === 0 && v === 0) || u === m || v === m) continue;     // the corners are exact
        const wb = u / m, wd = v / m, wa = 1 - wb - wd;
        const x = ax * wa + bx * wb + dx * wd, y = ay * wa + by * wb + dy * wd;
        if (Math.abs(H(c, x, y) - (hz[0] * wa + hz[b] * wb + hz[d] * wd)) > tol) return false;
      }
    }
  }
  return true;
}

/** pieces of a convex polygon, split level by level (coarsest first) until each lies within TOL_SURF of the terrain;
 *  levels from `force` up are split whatever the ground does (pieces no larger than the level below) */
function drapePieces(c: Ctx, poly: number[], level: number, out: number[][], force = LEVELS): void {
  if (level < 0 || (level < force && flatPiece(c, poly, TOL_SURF))) { out.push(poly); return; }
  for (const p of gridPieces(c.g[level], poly)) drapePieces(c, p, level - 1, out, force);
}

/** the chord of p0-p1 between parameters f0 and f1 stays within TOL_LINE of the terrain (sampled about every 3 m) */
function flatChord(c: Ctx, x0: number, y0: number, x1: number, y1: number, f0: number, f1: number): boolean {
  const ax = x0 + (x1 - x0) * f0, ay = y0 + (y1 - y0) * f0, bx = x0 + (x1 - x0) * f1, by = y0 + (y1 - y0) * f1;
  const m = Math.max(2, Math.ceil(Math.hypot(bx - ax, by - ay) / 3));
  const ha = H(c, ax, ay), hb = H(c, bx, by);
  for (let k = 1; k < m; k++) {
    const f = k / m;
    if (Math.abs(H(c, ax + (bx - ax) * f, ay + (by - ay) * f) - (ha + (hb - ha) * f)) > TOL_LINE) return false;
  }
  return true;
}

/** extra points (parameters in (f0, f1), in order) so the line stays on the terrain: grid crossings, coarsest first */
function splitLine(c: Ctx, x0: number, y0: number, x1: number, y1: number, f0: number, f1: number, level: number, out: number[]): void {
  if (level < 0 || flatChord(c, x0, y0, x1, y1, f0, f1)) return;
  const ax = x0 + (x1 - x0) * f0, ay = y0 + (y1 - y0) * f0, bx = x0 + (x1 - x0) * f1, by = y0 + (y1 - y0) * f1;
  const ts = crossings(c.g[level], ax, ay, bx, by, []).map((t) => f0 + (f1 - f0) * t);
  let fa = f0;
  for (const fb of [...ts, f1]) {
    splitLine(c, x0, y0, x1, y1, fa, fb, level - 1, out);
    if (fb < f1) out.push(fb);
    fa = fb;
  }
}

/** where segment p0-p1 needs extra points to stay within TOL_LINE of the terrain (sorted parameters, maybe none) */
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
    if (v === undefined) { v = s.v(x, y, H(c, x, y) + lift, layer, col); cache.set(key, v); }
    return v;
  };
  const pieces: number[][] = [];
  for (const poly of convexMerge(flat, tris)) {
    const pts: number[] = [];
    for (const i of poly) pts.push(flat[2 * i], flat[2 * i + 1]);
    // with road coordinates a piece is at most 15.6 m: they are linear across it, and a road curves
    drapePieces(c, pts, LEVELS - 1, pieces, axes ? 2 : LEVELS);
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
    if (perPiece) {
      for (let i = 0; i < p.length; i += 2) { cx += p[i]; cy += p[i + 1]; }
      cx /= p.length / 2; cy /= p.length / 2;
    }
    if (perPiece || ax) {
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
        else ids.push(s.v(x, y, H(c, x, y) + lift, layer, pc));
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
    const ax = this.pick(cx, cy, skip);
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
export const PAVE = { herringbone: 0, uni: 1, stretcher: 2, herringbone45: 3 } as const;
export function paverParams(angle: number, pattern: number, scheme: number, tone: number): Rgb {
  let a = angle % Math.PI;
  if (a < 0) a += Math.PI;
  return [Math.round((a / Math.PI) * 255) % 256, pattern * 64 + scheme * 4, Math.max(0, Math.min(255, Math.round(tone * 255)))];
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

/** drape a paved polygon with per-piece laying directions (sidewalks) or one direction (squares) */
function drapePavers(c: Ctx, rings: Float64Array[], s: Solid, lift: number, alongEdges: boolean): void {
  const [cx, cy] = ringCentre(rings[0]);
  const [pattern, scheme, tone] = paverStyle(cx, cy);
  if (!alongEdges) {
    drapePolygon(c, rings, s, L.pavers, lift, paverParams(principalAngle(rings[0]), pattern, scheme, tone));
    return;
  }
  drapePolygon(c, rings, s, L.pavers, lift, WHITE, (x, y) => paverParams(boundaryAngle(rings, x, y), pattern, scheme, tone));
}

/**
 * Walk a polyline, visiting its vertices and every point where it crosses a terrain triangle edge.
 * cb gets the point, the unit left normal (mitred at vertices), the distance along and the exact terrain height.
 */
function walk(c: Ctx, pts: Float64Array, cb: (x: number, y: number, nx: number, ny: number, along: number, h: number) => void): void {
  const n = pts.length / 2;
  let along = 0;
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

// ------------------------------------------------------------------------------------------------ base
export function buildRoadBase(p: DecodedPack, s: ChunkSlice, centre: [number, number], chunk: number, t: TerrainSampler): RoadBase | null {
  const t0 = performance.now();
  const rd = p.roads;
  if (!rd || (!s.surf.count && !s.line.count && !s.bridge.count)) return null;
  const c = makeCtx(p, s, centre, chunk, t, 0);
  const solid = new Solid();
  const dec = new Decals();

  // carriageway polygons of this chunk, for "is the other side of this edge more road?"
  const carriage: { k: number; rings: Float64Array[]; bb: [number, number, number, number] }[] = [];
  for (let k = s.surf.first; k < s.surf.first + s.surf.count; k++) {
    if (rd.rsKind[k] !== 0 && rd.rsKind[k] !== 3) continue;
    const rings = ringsOf(c, k);
    const r0 = rings[0];
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < r0.length; i += 2) { x0 = Math.min(x0, r0[i]); x1 = Math.max(x1, r0[i]); y0 = Math.min(y0, r0[i + 1]); y1 = Math.max(y1, r0[i + 1]); }
    carriage.push({ k, rings, bb: [x0, y0, x1, y1] });
  }
  const otherRoadAt = (x: number, y: number, self: number): boolean => {
    for (const o of carriage) {
      if (o.k === self || x < o.bb[0] || x > o.bb[2] || y < o.bb[1] || y > o.bb[3]) continue;
      if (pointInRings(x, y, o.rings)) return true;
    }
    return false;
  };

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
          edgeIndex.add(x0, y0, x1, y1);
        }
      });
    }
  }
  for (let k = s.surf.first; k < s.surf.first + s.surf.count; k++) {
    const kind = rd.rsKind[k];
    if (kind === 1) continue;                       // raised sidewalks are LOD0 detail
    if (kind === 4 && !MEDIANS) continue;
    const rings = ringsOf(c, k);
    const layer = rd.rsMat[k];
    if (kind === 4) {
      // a median island between two carriageways: paved where it is narrow, planted where it is wide. Flat, in this
      // layer, so it is there from the air as well; the kerbs either side stand a little over it
      if (layer === L.pavers) drapePavers(c, rings, solid, MEDIAN_Y, true);
      else drapePolygon(c, rings, solid, L.turf, MEDIAN_Y, WHITE);
      continue;
    }
    const worn = WEAR && (kind === 0 || kind === 3) && layer <= L.asphaltLight;        // asphalt: the shader draws its wear
    c.high = kind === 3;                            // a ring's surface over the cutting it bridges: level with the ring
    if (layer === L.pavers) drapePavers(c, rings, solid, kind === 2 ? SHOULDER_Y : ROAD_Y, false);
    else drapePolygon(c, rings, solid, layer, kind === 2 ? SHOULDER_Y : ROAD_Y, WHITE, undefined, worn ? axisIndex : undefined, edgeIndex);
    c.high = false;
    if (kind !== 0 || layer === L.concreteClean) continue;
    const loose = layer === L.laterite || layer === L.gravel;
    if (!worn) edgeDust(c, dec, rings, k, otherRoadAt, loose);      // the wear shader lays its own dust along the edges
    if (layer === L.laterite) scatterBlobs(c, rings, dec, 1 / 420, k, false, true);
    if (loose || worn) continue;
    // patches, potholes and oil stains, scattered by area: worn and dusty asphalt mostly
    if (layer === L.asphaltWorn || layer === L.asphaltLight || layer === L.asphalt) {
      const density = layer === L.asphaltWorn ? 1 / 240 : layer === L.asphaltLight ? 1 / 380 : 1 / 2000;
      scatterBlobs(c, rings, dec, density, k, layer === L.asphalt);
    }
  }

  // ---- markings and ruts
  for (let k = s.line.first; k < s.line.first + s.line.count; k++) {
    const kind = rd.lnKind[k];
    if (kind === LK.arrow) { arrowDecal(c, dec, lineOf(c, k), rd.lnW[k] / 10, k); continue; }
    if (kind < LK.centreDash || kind > LK.rut) continue;
    const pts = lineOf(c, k);
    const w = rd.lnW[k] / 10;
    const dk = kind === LK.centreDash ? DK.dash : kind === LK.centreSolid ? DK.solid : kind === LK.laneDash ? DK.laneDash
      : kind === LK.edge ? DK.edge : kind === LK.stop ? DK.stop : kind === LK.zebra ? DK.zebra : DK.rut;
    // paint wear varies per line, from freshly repainted to almost gone
    const fade = Math.round(255 * (0.3 + 0.7 * rand01(hash32((k + c.seed) >>> 0), 7)));
    ribbonDecal(c, dec, pts, w / 2, dk, dk === DK.rut ? 255 : fade);
  }

  // ---- gully grates along kerbs, manhole covers on centre lines
  for (let k = s.line.first; k < s.line.first + s.line.count; k++) {
    const kind = rd.lnKind[k];
    if (kind !== LK.kerb && kind !== LK.kerbPainted && kind !== LK.centreDash && kind !== LK.centreSolid) continue;
    const pts = lineOf(c, k);
    const total = polyLength(pts), kerb = kind === LK.kerb || kind === LK.kerbPainted;
    const step = kerb ? 26 : 70;
    const h0 = hash32((Math.imul(Math.round(pts[0] * 4), 73856093) ^ Math.imul(Math.round(pts[1] * 4), 19349663)) >>> 0);
    for (let d = 6 + rand01(h0, 9) * step; d < total - 2; d += step * (0.8 + 0.4 * rand01(h0 + Math.round(d), 11))) {
      if (!kerb && rand01(h0 + Math.round(d), 13) > 0.55) continue;
      const p = at(pts, d);
      if (!p) break;
      const [x, y, nx, ny] = p;
      const tx = ny, ty = -nx;                            // along the line
      const off = kerb ? 0.32 : 0, cx = x + nx * off, cy = y + ny * off;
      const [hl, hw] = kerb ? [0.48, 0.24] : [0.36, 0.36];
      const ids = [[-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, 1, 0, 1]].map(([a, b, u, v]) => {
        const X = cx + tx * a * hl + nx * b * hw, Y = cy + ty * a * hl + ny * b * hw;
        return dec.v(X, Y, H(c, X, Y) + ROAD_Y + DECAL_Y * 0.9, u, v, kerb ? DK.grate : DK.manhole, 230, h0 & 255, 0);
      });
      dec.quadUp(ids[0], ids[1], ids[2], ids[3]);
    }
  }

  // ---- bridge decks: resolved against each other, then built
  const decks: Deck[] = [];
  for (let k = s.bridge.first; k < s.bridge.first + s.bridge.count; k++) {
    if (zonedOut(c, k)) continue;
    const d = deckOf(c, k);
    if (d) decks.push(d);
  }
  resolveDecks(decks);
  const env = deckEnv(c, (x, y) => otherRoadAt(x, y, -1));
  for (const d of decks) buildDeck(env, solid, dec, d);

  // ---- rail ballast: a trapezoid bank of gravel
  for (let k = s.line.first; k < s.line.first + s.line.count; k++) {
    if (rd.lnKind[k] !== LK.rail) continue;
    let prev: number[] | null = null;
    walk(c, lineOf(c, k), (x, y, nx, ny, _a, h) => {
      const cur = [solid.v(x + nx * 1.6, y + ny * 1.6, h + 0.01, L.gravel), solid.v(x + nx * 1.1, y + ny * 1.1, h + 0.24, L.gravel),
        solid.v(x - nx * 1.1, y - ny * 1.1, h + 0.24, L.gravel), solid.v(x - nx * 1.6, y - ny * 1.6, h + 0.01, L.gravel)];
      if (prev) { solid.quad(prev[0], prev[1], cur[1], cur[0]); solid.quad(prev[1], prev[2], cur[2], cur[1]); solid.quad(prev[2], prev[3], cur[3], cur[2]); }
      prev = cur;
    });
  }

  return { surface: solid.out(), decals: dec.out(), genMs: performance.now() - t0 };
}

/** laterite dust blown onto the edges of paved roads (dusty edges everywhere in the reference pass) */
function edgeDust(c: Ctx, dec: Decals, rings: Float64Array[], k: number, otherRoadAt: (x: number, y: number, self: number) => boolean, outward: boolean): void {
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
      let pa = -1, pb = -1;
      const step = (f: number) => {
        const x = x0 + (x1 - x0) * f, y = y0 + (y1 - y0) * f, xi = x + nx * w, yi = y + ny * w;
        const a = dec.v(x, y, H(c, x, y) + ROAD_Y + DECAL_Y * 0.5, len * f, 0, DK.dust, fade, h0 & 255, outward ? 1 : 0);
        const b = dec.v(xi, yi, H(c, xi, yi) + (outward ? DECAL_Y : ROAD_Y + DECAL_Y * 0.5), len * f, 1, DK.dust, fade, h0 & 255, outward ? 1 : 0);
        if (pa >= 0) dec.quadUp(pa, a, b, pb);
        pa = a; pb = b;
      };
      step(0);
      for (const f of lineSteps(c, x0, y0, x1, y1, ts)) step(f);
      step(1);
    }
  });
}

/** lane arrow, tail to tip along the line: type 1 straight, 2 left, 3 right (drawn by the decal shader) */
function arrowDecal(c: Ctx, dec: Decals, pts: Float64Array, type: number, k: number): void {
  const x0 = pts[0], y0 = pts[1], x1 = pts[pts.length - 2], y1 = pts[pts.length - 1];
  const len = Math.hypot(x1 - x0, y1 - y0);
  if (len < 1) return;
  const tx = (x1 - x0) / len, ty = (y1 - y0) / len, nx = -ty, ny = tx;
  const hw = type === 1 ? 0.45 : 0.8;
  const fade = Math.round(255 * (0.4 + 0.6 * rand01(hash32((k + c.seed) >>> 0), 5)));
  const ids = [[0, -1], [1, -1], [1, 1], [0, 1]].map(([u, v]) => {
    const X = x0 + tx * len * u + nx * hw * v, Y = y0 + ty * len * u + ny * hw * v;
    return dec.v(X, Y, H(c, X, Y) + ROAD_Y + DECAL_Y, u, v, DK.arrow, fade, 0, Math.round(type));
  });
  dec.quadUp(ids[0], ids[1], ids[2], ids[3]);
}

function ribbonDecal(c: Ctx, dec: Decals, pts: Float64Array, hw: number, kind: number, fade: number): void {
  let pl = -1, pr = -1;
  const seed = hash32((Math.imul(Math.round(pts[0] * 7), 73856093) ^ Math.imul(Math.round(pts[1] * 7), 19349663)) >>> 0) & 255;
  walk(c, pts, (x, y, nx, ny, along, h) => {
    const z = h + ROAD_Y + DECAL_Y;
    const l = dec.v(x + nx * hw, y + ny * hw, z, along, -1, kind, fade, seed, 0);
    const r = dec.v(x - nx * hw, y - ny * hw, z, along, 1, kind, fade, seed, 0);
    if (pl >= 0) dec.quadUp(pl, pr, r, l);
    pl = l; pr = r;
  });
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
      const ang = rnd() * Math.PI, ca = Math.cos(ang) * size, sa = Math.sin(ang) * size;
      const sx = kind === DK.patch ? 0.6 + 0.8 * rnd() : 1;
      const s8 = Math.floor(rnd() * 255), fade = 160 + Math.floor(rnd() * 95);
      const ids = [[-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, 1, 0, 1]].map(([px, py, u0, v0]) => {
        const X = x + px * ca * sx - py * sa, Y = y + px * sa * sx + py * ca;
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
  const x: number[] = [], y: number[] = [], e: number[] = [], fl: number[] = [];
  for (let i = 0; i < n0; i++) {
    const px = c.ox + rd.brVerts[(v0 + i) * 2] * c.q, py = c.oy + rd.brVerts[(v0 + i) * 2 + 1] * c.q;
    // the pipeline's deck height is above its bilinear DTM; re-base it on the rendered mesh, and meet the ground roads
    // (lifted ROAD_Y) a couple of centimetres above them where the deck comes down
    const clear = rd.brZ[v0 + i] - c.t.heightAt(px, py);
    x.push(px); y.push(py); e.push(Math.max(ROAD_Y + 0.02, clear - 0.1)); fl.push(rd.brF[v0 + i]);
  }
  return makeDeck({ k, W: rd.brW[k] / 10, span: rd.brKind[k] === 0, bare: rd.brKind[k] === 2, layer: rd.brMat[k], lanes: rd.brLanes[k] & 127,
    oneway: (rd.brLanes[k] & 128) !== 0, x, y, e, fl }, deckEnv(c, () => false));
}

function deckEnv(c: Ctx, inRoad: (x: number, y: number) => boolean): DeckEnv {
  return { ground: (x, y) => H(c, x, y), inRoad, cut: (x, y) => onBorder(c, x, y, x, y) };
}

// ------------------------------------------------------------------------------------------------ detail (LOD0)
export function buildRoadDetail(p: DecodedPack, s: ChunkSlice, centre: [number, number], chunk: number, t: TerrainSampler,
  clear?: ((x: number, y: number) => boolean) | null): RoadDetail | null {
  const t0 = performance.now();
  const rd = p.roads;
  if (!rd) return null;
  const c = makeCtx(p, s, centre, chunk, t, 0x5bd1);
  const solid = new Solid();
  const mask = new Solid();
  const ts: number[] = [];

  // ---- raised sidewalks: top surface + side faces on real edges
  const side: Rgb = [200, 196, 190];
  for (let k = s.surf.first; k < s.surf.first + s.surf.count; k++) {
    if (rd.rsKind[k] !== 1) continue;
    const rings = ringsOf(c, k);
    // every raised sidewalk is block paving (the pipeline's concrete ones read as plain slabs; Kobina, 8 Oct)
    drapePavers(c, rings, solid, SIDEWALK_Y, true);
    rings.forEach((r, ri) => {
      const leftIsInside = (ri === 0) === (signedArea(r) > 0);
      const n = r.length / 2;
      for (let e = 0; e < n; e++) {
        const x0 = r[2 * e], y0 = r[2 * e + 1], x1 = r[2 * ((e + 1) % n)], y1 = r[2 * ((e + 1) % n) + 1];
        if (Math.hypot(x1 - x0, y1 - y0) < 0.05 || onBorder(c, x0, y0, x1, y1)) continue;
        let pb = -1, pt = -1;
        const step = (f: number) => {
          const x = x0 + (x1 - x0) * f, y = y0 + (y1 - y0) * f, h = H(c, x, y);
          const b = solid.v(x, y, h - 0.05, L.concreteOld, side), tp = solid.v(x, y, h + SIDEWALK_Y, L.concreteOld, side);
          // outward = to the right of the edge when the sidewalk is on its left
          if (pb >= 0) { if (leftIsInside) solid.quad(pb, b, tp, pt); else solid.quad(b, pb, pt, tp); }
          pb = b; pt = tp;
        };
        step(0);
        for (const f of lineSteps(c, x0, y0, x1, y1, ts)) step(f);
        step(1);
      }
    });
  }

  // ---- kerbs (carriageway on the left of the line): road face, top, back. About one kerb line in five is painted in
  // 1 m blocks, black-and-yellow or black-and-white (roundabouts, medians and junctions in the reference pass).
  const kerbCol: Rgb = [196, 194, 188];
  const kerbRun = (pts: Float64Array, col: Rgb) => {
    let prev: number[] | null = null;
    walk(c, pts, (x, y, nx, ny, _along, h) => {
      const rx = x - nx * KERB_W, ry = y - ny * KERB_W, hr = H(c, rx, ry);
      const cur = [solid.v(x, y, h + ROAD_Y - 0.02, L.concreteClean, col), solid.v(x, y, h + ROAD_Y + KERB_H, L.concreteClean, col),
        solid.v(rx, ry, hr + ROAD_Y + KERB_H, L.concreteClean, col), solid.v(rx, ry, hr - 0.05, L.concreteClean, col)];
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
  const kerbStones = (pts: Float64Array, paint: Rgb) => {
    let prev: number[] | null = null, first: number[] | null = null;
    const cap = (r: number[]) => { for (let j = 1; j + 1 < r.length; j++) { solid.tri(r[0], r[j], r[j + 1]); solid.tri(r[0], r[j + 1], r[j]); } };
    walk(c, pts, (x, y, nx, ny, along, h) => {
      const hr = H(c, x - nx * KERB_W, y - ny * KERB_W);
      const cur = KERB_PROFILE.map(([o, z]) =>
        solid.vr(x - nx * o, y - ny * o, h + (hr - h) * (o / KERB_W) + ROAD_Y + z, L.kerb, paint, along, o, z));
      if (prev) for (let j = 0; j + 1 < cur.length; j++) solid.quad(prev[j], prev[j + 1], cur[j + 1], cur[j]);
      else first = cur;
      prev = cur;
    });
    if (first && prev && first !== prev) { cap(first); cap(prev); }
  };
  for (let k = s.line.first; k < s.line.first + s.line.count; k++) {
    const kind = rd.lnKind[k];
    if (kind !== LK.kerb && kind !== LK.kerbPainted) continue;
    const pts = lineOf(c, k);
    const total = polyLength(pts);
    const hk = hash32((Math.imul(Math.round(pts[0]), 73856093) ^ Math.imul(Math.round(pts[1]), 19349663)) >>> 0);
    const painted = (kind === LK.kerbPainted || rand01(hk, 17) < 0.2) && total >= 12;
    const paint: Rgb = rand01(hk, 19) < 0.55 ? [236, 188, 36] : [236, 236, 230];
    if (WEAR) kerbStones(pts, painted ? paint : [0, 0, 0]);
    else if (painted) {
      for (let d = 0, i = 0; d < total; d += 1, i++) kerbRun(slice(pts, d, Math.min(total, d + 1)), i % 2 ? [42, 42, 42] : paint);
    } else {
      kerbRun(pts, kerbCol);
    }
  }

  // ---- drains
  for (let k = s.line.first; k < s.line.first + s.line.count; k++) {
    const kind = rd.lnKind[k];
    if (kind !== LK.drainOpen && kind !== LK.drainSlab && kind !== LK.ditch) continue;
    const pts = lineOf(c, k);
    const hw = Math.max(0.4, rd.lnW[k] / 10) / 2;
    if (kind === LK.drainSlab) slabDrain(c, solid, mask, pts, hw, k);
    else channel(c, solid, mask, pts, hw, kind === LK.ditch);
  }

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

  // ---- railway sleepers and rails (ballast is in the base mesh)
  for (let k = s.line.first; k < s.line.first + s.line.count; k++) {
    if (rd.lnKind[k] !== LK.rail) continue;
    sleepersAndRails(c, solid, lineOf(c, k), rd.lnW[k] / 100 || 1.067);
  }

  // ---- props
  let props = new Float32Array(s.furn.count * 6);
  let n = 0;
  let lamps: LampAxes | null = null;
  for (let j = 0; j < s.furn.count; j++) {
    const k = s.furn.first + j;
    const x = c.ox + rd.fxQ[2 * k] * c.q, y = c.oy + rd.fxQ[2 * k + 1] * c.q;
    const type = rd.fxType[k], v = rd.fxVar[k];
    if (clear && isTrade(type) && clear(x, y)) continue;
    const i = n++;
    // speed bumps keep their road width (dm) in the whole variant byte; for the rest bit 7 = on a raised sidewalk
    const onSidewalk = type !== FT.speedBump && (v & 128) !== 0;
    props[i * 6] = type;
    props[i * 6 + 1] = x; props[i * 6 + 2] = y;
    props[i * 6 + 3] = H(c, x, y) + (onSidewalk ? SIDEWALK_Y : type === FT.speedBump ? ROAD_Y : 0.0);
    props[i * 6 + 4] = (rd.fxHead[k] / 256) * Math.PI * 2;
    props[i * 6 + 5] = type === FT.speedBump ? v : v & 127;
    if (type <= FT.streetlightSolar) lampLook(lamps ??= lampAxes(c, s), props, i * 6);
    else if (type === FT.busStopPole) busStopLook(lamps ??= lampAxes(c, s), props, i * 6);
  }
  if (n < s.furn.count) props = props.slice(0, n * 6);

  // ---- overhead cables between utility poles: three wires with catenary sag, as line segments
  const cab = new F32();
  for (let i = 0; i < s.cable.count; i++) {
    const k = s.cable.first + i;
    const x0 = c.ox + rd.cbQ[4 * k] * c.q, y0 = c.oy + rd.cbQ[4 * k + 1] * c.q, x1 = c.ox + rd.cbQ[4 * k + 2] * c.q, y1 = c.oy + rd.cbQ[4 * k + 3] * c.q;
    const len = Math.hypot(x1 - x0, y1 - y0);
    if (len < 2 || len > 80) continue;
    const nx = -(y1 - y0) / len, ny = (x1 - x0) / len;
    const h0 = H(c, x0, y0), h1 = H(c, x1, y1);
    for (const [off, top, sagF] of [[0.62, 8.62, 0.022], [-0.62, 8.62, 0.025], [0.0, 7.4, 0.032]] as const) {
      const sag = sagF * len;
      let px = 0, py = 0, pz = 0;
      for (let sg = 0; sg <= 8; sg++) {
        const f = sg / 8;
        const x = x0 + (x1 - x0) * f + nx * off, y = y0 + (y1 - y0) * f + ny * off;
        const z = h0 + (h1 - h0) * f + top - sag * 4 * f * (1 - f);
        if (sg) { cab.push3(px, pz, -py); cab.push3(x, z, -y); }
        px = x; py = y; pz = z;
      }
    }
  }

  const m = mask.out();
  return { solid: solid.out(), mask: m && { positions: m.positions, indices: m.indices, bounds: m.bounds }, props, cables: cab.out(),
    genMs: performance.now() - t0 };
}

/** open U-channel (or a V-shaped earth ditch): inner walls, floor, lips, end caps, and the opening for the stencil mask */
function channel(c: Ctx, s: Solid, mask: Solid, pts: Float64Array, hw: number, ditch: boolean): void {
  const depth = ditch ? 0.35 : 0.6;
  const wall: Rgb = ditch ? [175, 128, 98] : [182, 178, 170];
  const floor: Rgb = ditch ? [128, 86, 60] : [86, 82, 74];
  const layer = ditch ? L.laterite : L.concreteOld;
  let prev: number[] | null = null, prevM: number[] | null = null;
  walk(c, pts, (x, y, nx, ny, _along, h) => {
    const lx = x + nx * hw, ly = y + ny * hw, rx = x - nx * hw, ry = y - ny * hw;
    // each lip sits on its own ground (drains cross slopes); the floor follows the centreline
    // ditches have no lip: their edges sit a centimetre under the ground, which closes over them at the cut line
    const lift = ditch ? -0.01 : 0.03;
    const hl = H(c, lx, ly) + lift, hr = H(c, rx, ry) + lift, bot = Math.min(hl, hr, h + 0.03) - depth;
    const ol = H(c, lx + nx * 0.12, ly + ny * 0.12) + 0.06, or = H(c, rx - nx * 0.12, ry - ny * 0.12) + 0.06;
    const cur = ditch
      ? [s.v(lx, ly, hl, layer, wall), s.v(x, y, bot, layer, floor), s.v(rx, ry, hr, layer, wall)]
      : [s.v(lx, ly, hl + 0.03, layer, wall), s.v(lx, ly, bot, layer, wall), s.v(lx, ly, bot, layer, floor),
        s.v(rx, ry, bot, layer, floor), s.v(rx, ry, bot, layer, wall), s.v(rx, ry, hr + 0.03, layer, wall),
        s.v(lx + nx * 0.12, ly + ny * 0.12, ol, layer, wall), s.v(rx - nx * 0.12, ry - ny * 0.12, or, layer, wall)];
    // the stencil cut stops 4 cm short of the walls so the terrain edge overlaps them (no slivers at grazing angles)
    const mw = hw - 0.04;
    const m = [mask.v(x + nx * mw, y + ny * mw, hl + 0.07, 0), mask.v(x - nx * mw, y - ny * mw, hr + 0.07, 0)];
    if (prev && prevM) {
      if (ditch) {
        s.quad(prev[0], prev[1], cur[1], cur[0]); s.quad(prev[1], prev[2], cur[2], cur[1]);
      } else {
        s.quad(prev[0], prev[1], cur[1], cur[0]);       // left inner wall, faces the channel
        s.quad(prev[2], prev[3], cur[3], cur[2]);       // floor
        s.quad(prev[4], prev[5], cur[5], cur[4]);       // right inner wall
        s.quad(prev[6], prev[0], cur[0], cur[6]);       // left lip
        s.quad(prev[5], prev[7], cur[7], cur[5]);       // right lip
      }
      mask.quad(prevM[0], prevM[1], m[1], m[0]); mask.quad(prevM[0], m[0], m[1], prevM[1]);
    } else if (!ditch) {
      s.quad(cur[1], cur[0], cur[5], cur[4]);           // start cap, faces along the channel
    }
    prev = cur; prevM = m;
  });
  const e = prev as number[] | null;
  if (!ditch && e) s.quad(e[4], e[5], e[0], e[1]);    // end cap
}

/** precast slabs over a channel: 1 m slabs with a grate slot every third, about one in ten broken or missing */
function slabDrain(c: Ctx, s: Solid, mask: Solid, pts: Float64Array, hw: number, k: number): void {
  const total = polyLength(pts);
  const slab: Rgb = [196, 192, 184], slot: Rgb = [58, 55, 50];
  const ns = Math.floor(total);
  let openFrom = -1;
  for (let i = 0; i <= ns; i++) {
    const r = i < ns ? rand01(hash32((Math.imul(k, 7919) + i) >>> 0), 1) : 0;
    const broken = i < ns && r < 0.09;
    if (broken && openFrom < 0) openFrom = i;
    if (!broken && openFrom >= 0) {        // a run of missing slabs: show the channel underneath
      channel(c, s, mask, slice(pts, openFrom + 0.02, i - 0.02), hw, false);
      openFrom = -1;
    }
    if (broken || i === ns) continue;
    const p0 = at(pts, i + 0.01), p1 = at(pts, i + 0.99);
    if (!p0 || !p1) continue;
    const [x0, y0, nx, ny] = p0, [x1, y1] = p1;
    const w = hw + 0.08;
    const h0 = H(c, x0, y0) + 0.06, h1 = H(c, x1, y1) + 0.06;
    const tilt = r < 0.16 ? 0.035 : 0;      // a few rocking slabs
    const q = [s.v(x0 + nx * w, y0 + ny * w, h0 + tilt, L.concreteOld, slab), s.v(x1 + nx * w, y1 + ny * w, h1, L.concreteOld, slab),
      s.v(x1 - nx * w, y1 - ny * w, h1, L.concreteOld, slab), s.v(x0 - nx * w, y0 - ny * w, h0 - tilt, L.concreteOld, slab)];
    s.quad(q[0], q[3], q[2], q[1]);
    if (i % 3 === 1) {
      const sw = w * 0.32, hz = (h0 + h1) / 2 + 0.004;
      const ax = x0 + (x1 - x0) * 0.38, ay = y0 + (y1 - y0) * 0.38, bx = x0 + (x1 - x0) * 0.62, by = y0 + (y1 - y0) * 0.62;
      const g = [s.v(ax + nx * sw, ay + ny * sw, hz, L.concreteOld, slot), s.v(bx + nx * sw, by + ny * sw, hz, L.concreteOld, slot),
        s.v(bx - nx * sw, by - ny * sw, hz, L.concreteOld, slot), s.v(ax - nx * sw, ay - ny * sw, hz, L.concreteOld, slot)];
      s.quad(g[0], g[3], g[2], g[1]);
    }
  }
}

function sleepersAndRails(c: Ctx, s: Solid, pts: Float64Array, gauge: number): void {
  const total = polyLength(pts);
  const sl: Rgb = [150, 146, 138], steel: Rgb = [96, 88, 80];
  for (let d = 0.3; d < total; d += 0.62) {
    const p = at(pts, d);
    if (!p) break;
    const [x, y, nx, ny] = p;
    const tx = ny, ty = -nx;                          // along the track
    const h = H(c, x, y) + 0.24;
    const hl = 1.25, ht = 0.11;
    const corners = [[-hl, -ht], [hl, -ht], [hl, ht], [-hl, ht]].map(([a, b]) => [x + nx * a + tx * b, y + ny * a + ty * b]);
    const top = corners.map(([X, Y]) => s.v(X, Y, h + 0.12, L.concreteOld, sl));
    const bot = corners.map(([X, Y]) => s.v(X, Y, h - 0.02, L.concreteOld, sl));
    s.quad(top[0], top[3], top[2], top[1]);           // corners run clockwise in map view
    for (let k = 0; k < 4; k++) { const k2 = (k + 1) % 4; s.quad(bot[k2], bot[k], top[k], top[k2]); }
  }
  for (const sgn of [-1, 1]) {
    let prev: number[] | null = null;
    walk(c, pts, (x, y, nx, ny, _a, h) => {
      const X = x + nx * sgn * gauge / 2, Y = y + ny * sgn * gauge / 2, z = h + 0.51;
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
