// A bridge's structure as triangles, a chunk's part of it at a time (src/gen/roads.ts buildRoadBase, and the bridges
// layer's jobs for the bridges the editor is changing: src/workers/gen.worker.ts), in the generation workers: the
// deck's road (its carriageway and markings, its shoulders, drains, kerbs and footways), its guard rails, the girder
// under it, retaining walls or slopes where it is on fill, the abutments, a pier at each node high enough for one, lamp
// posts. Every chunk works out the whole bridge's stations (src/bridges/path.ts, the same numbers everywhere) and builds
// the pieces whose middle is in it, so the parts meet with no step and no gap. Decks that meet (a slip road onto a main
// deck, two carriageways side by side) are resolved as the city's were (wasm/accra-gen/src/roads/decks.rs resolveDecks), without changing
// a height: a surface lying on a wider deck is left out or sunk 3 cm, a rail standing on another deck's surface goes.
//
// Cost (perf-gate): built once per chunk job, with the chunk; nothing per frame. A chunk's bridges are the ones whose
// box meets it (a grid of boxes: O(bridges near)), their stations made once per change of that bridge (setBridges: an
// edit sends the bridge changed, not the city's) and kept.
import { DECAL_Y, DK, L, ROAD_Y, type Rgb } from '../gen/roadKinds';
import { ROAD_CLASSES } from '../editor/vendor/roads/roadClasses';
import { CURB_W, readSide, sideBands, type SideBand, type SideSpec } from '../roads/sides';
import { curbSection, dustCode, paintOf, wearParams } from '../roads/cityMesh';
import { isAsphalt, type RoadLook, type RoadMaterial } from '../roads/look';
import { BridgeSet, boxOf, stationsOf, type Stations } from './path';
import { concreteOf, defaultConcrete, packConcrete } from '../surface/look';
import { roadOf, type BridgeRoad } from './road';
import {
  deckDepth, extentsOf, isSlope, pierOf, railOf, settingsOf, wallOf,
  type BridgeDef, type BridgeSettings, type BridgeUpdate, type BridgeWhich, type PierSpec, type RailKind, type RailSpec, type WallKind, type WallSpec,
} from './types';

/** geometry sinks: map axes (x east, y north, h up), the road material's layer and a colour multiplier; `vr` a vertex
 *  with road coordinates (the kerbstones' units and paint, drawn by the road shader) */
export interface Sink {
  v(x: number, y: number, h: number, layer: number, col?: Rgb): number;
  vr?(x: number, y: number, h: number, layer: number, col: Rgb, a: number, b: number, w: number, e?: number): number;
  quad(a: number, b: number, c: number, d: number): void;
  tri(a: number, b: number, c: number): void;
}
export interface DecalSink { v(x: number, y: number, h: number, u: number, w: number, kind: number, fade: number, seed: number, size: number): number; quadUp(a: number, b: number, c: number, d: number): void }
/** concrete with a look of its own (Quality.concrete: src/gen/roads.ts ConcSolid, drawn by src/surface/material.ts):
 *  `look` the bridge's (src/surface/look.ts packConcrete), set before each bridge is built */
export interface ConcSink {
  look: Uint8Array;
  v(x: number, y: number, h: number, col: Rgb): number;
  quad(a: number, b: number, c: number, d: number): void;
  tri(a: number, b: number, c: number): void;
}

/** the layers whose grey parts are concrete with a look (the precast retaining-wall panels keep the road shader's
 *  joints; steel, galvanised parts, paint and kerbs' paint stay in the road mesh) */
const CONC_LAYERS = new Set<number>([L.concreteClean, L.concrete, L.concreteOld]);
const isConc = (layer: number, c: Rgb) => CONC_LAYERS.has(layer) && c[0] >= 150 && Math.abs(c[0] - c[1]) < 12 && Math.abs(c[1] - c[2]) < 16
  && !(c[0] === 176 && c[1] === 180 && c[2] === 184);

/** A sink that sends a bridge's concrete to `conc` and the rest to `solid`: each vertex to one of them, a face to the one
 *  its corners are in (a face whose corners are in both, all of it to `solid`, its concrete corners made there too) */
class SplitSink implements Sink {
  /** per vertex given out: its index in solid (-1 none yet), in conc (-1 none), and what it is (for a face that
   *  straddles: x, y, h, layer, then the colour) */
  private s: number[] = []; private c: number[] = []; private d: number[] = []; private col: Rgb[] = [];
  readonly vr?: Sink['vr'];
  constructor(private readonly solid: Sink, private readonly conc: ConcSink) {
    if (solid.vr) {
      this.vr = (x, y, h, layer, col, a, b, w, e) => this.keep(solid.vr!(x, y, h, layer, col, a, b, w, e), -1, x, y, h, layer, col);
    }
  }
  private keep(si: number, ci: number, x: number, y: number, h: number, layer: number, col: Rgb): number {
    this.s.push(si); this.c.push(ci); this.d.push(x, y, h, layer); this.col.push(col);
    return this.s.length - 1;
  }
  v(x: number, y: number, h: number, layer: number, col: Rgb = WHITE): number {
    return isConc(layer, col) ? this.keep(-1, this.conc.v(x, y, h, col), x, y, h, layer, col) : this.keep(this.solid.v(x, y, h, layer, col), -1, x, y, h, layer, col);
  }
  /** vertex k in solid, made there if it was concrete */
  private inSolid(k: number): number {
    if (this.s[k] < 0) this.s[k] = this.solid.v(this.d[k * 4], this.d[k * 4 + 1], this.d[k * 4 + 2], this.d[k * 4 + 3], this.col[k]);
    return this.s[k];
  }
  quad(a: number, b: number, c: number, d: number): void {
    const C = this.c;
    if (C[a] >= 0 && C[b] >= 0 && C[c] >= 0 && C[d] >= 0) this.conc.quad(C[a], C[b], C[c], C[d]);
    else this.solid.quad(this.inSolid(a), this.inSolid(b), this.inSolid(c), this.inSolid(d));
  }
  tri(a: number, b: number, c: number): void {
    const C = this.c;
    if (C[a] >= 0 && C[b] >= 0 && C[c] >= 0) this.conc.tri(C[a], C[b], C[c]);
    else this.solid.tri(this.inSolid(a), this.inSolid(b), this.inSolid(c));
  }
}

/** where the bridges stand: the drawn ground, the ground to decide by (the same in every worker), the roads below, and
 *  an open drain's floor under a point (null: none there) */
export interface BridgeEnv {
  ground(x: number, y: number): number;
  decide(x: number, y: number): number;
  inRoad?(x: number, y: number): boolean;
  /** a run over an open drain goes in the chunk's `up` mesh (drawn before the drains' mask) */
  overDrain?(pts: ArrayLike<number>, hw: number): boolean;
  floor?(x: number, y: number): number | null;
  /** road wear is on (the kerbstones' units and paint, the asphalt's wear, drawn by the road shader in road coordinates) */
  wear?: boolean;
  /** the ground's detail is on (Quality.groundDetail): a pier's foot carries the ground's splash, two rings of vertices more */
  weathered?: boolean;
}

/** the ground thrown up a pier's foot by the rain: laterite's dust on the concrete (Quality.groundDetail) */
const SPLASH: Rgb = [128, 84, 58];
/** and the damp and grime at its head, under the cap or the deck, fading down it */
const UNDERCAP: Rgb = [172, 168, 156];
const CONCRETE: Rgb = [214, 212, 206], CONCRETE_DK: Rgb = [196, 194, 188], PANEL: Rgb = [206, 202, 194], STEEL: Rgb = [128, 132, 136];
const GALV: Rgb = [176, 180, 184], WHITE: Rgb = [255, 255, 255], STONE: Rgb = [236, 230, 222], SLABS: Rgb = [204, 202, 196];
/** a kerb's paint (src/roads/cityMesh.ts PAINT_RGB: black is bare concrete in the shader), and its colours with no road
 *  wear: plain, and a painted kerb's black stones */
const PAINT_RGB: Record<string, Rgb> = { none: [0, 0, 0], yellow: [236, 188, 36], white: [236, 236, 230] };
const KERB_RGB: Rgb = [196, 194, 188], KERB_BLACK: Rgb = [42, 42, 42];
/** a kerbstone's length (the shader's unit) and the height its nose and face are drawn to */
const KERB_UNIT = 0.915, SHADER_KERB_H = 0.15;
const SLAB = 0.32;
/** stations this far apart at most for building (m) */
const BUILD_STEP = 3;
/** a run's segments in a grid of this many metres, for the nearest-point look-ups resolving decks that meet */
const SEG_CELL = 12;
/** a fill stretch carries no rail where it is lower than this (the last metres of a ramp) */
const RAIL_FROM = 0.6;
/** a fill stretch lower than this over the ground under its middle keeps its surface on the ground at its edges */
const LOW = 1.5;
/** each rail kind's width and its top over the road edge it stands on */
const RAIL: Record<Exclude<RailKind, 'none'>, { w: number; h: number }> = { fshape: { w: 0.5, h: 1.07 }, parapet: { w: 0.35, h: 0.55 }, wbeam: { w: 0.45, h: 0.75 }, wall: { w: 0.3, h: 1.2 } };
/** a drain on a deck: how deep its channel goes into the slab at most (m), and its walls (src/roads/sides.ts DRAIN_WALL) */
const DRAIN_MAX_D = 0.45;
const DRAIN_WALL: Record<string, number> = { u: 0.12, v: 0.15, storm: 0.3, closed: 0.1 };
/** a bus shelter on a footway: along, deep, high (m) */
const SHELTER = { l: 4, d: 1.5, h: 2.5 };
/** a wall's concrete coping: its depth and how far it stands proud of the face (m) */
const COPING_H = 0.3, COPING_OUT = 0.05;

/** the end of another bridge an end meets: its run, its end station, and whether the two run the same way (the one's
 *  left goes on as the other's left) */
interface JointEnd { r: Run; i: number; same: boolean }

/** one bridge as the chunk sees it */
interface Run {
  def: BridgeDef; st: BridgeSettings; t: Stations; idx: number;
  /** its road: the drawn road's model, each side made whole and its bands out from the shoulder */
  rd: BridgeRoad; sideL: SideSpec; sideR: SideSpec; bandsL: SideBand[]; bandsR: SideBand[];
  /** the carriageway's half width (its lanes and median), the shoulder, how far the road reaches left and right, the
   *  larger of those */
  hw: number; sh: number; eL: number; eR: number; ew: number;
  D: number; bb: [number, number, number, number];
  /** per station: the ground to decide by; a bus bay's depth into each side */
  nat: Float64Array; bayL: Float32Array; bayR: Float32Array;
  /** per station segment: the wall holding it up (null: open), on fill, each side's guard rail, no rail there (another
   *  deck meets it), covered by another deck */
  wall: (WallSpec | null)[]; fill: Uint8Array; railL: RailSpec[]; railR: RailSpec[]; noL: Uint8Array; noR: Uint8Array; hide: Uint8Array;
  /** the bridges its ends meet end to end */
  join0: JointEnd | null; join1: JointEnd | null;
  /** per station: sunk under another deck; edge lines left / right (0 a line, 1 a lane line, 2 none) */
  low: Float32Array; edgeL: Uint8Array; edgeR: Uint8Array;
  capStart: boolean; capEnd: boolean;
  fills: { ring: number[]; z: number }[];
  /** its segments by grid cell (SEG_CELL), made the first time a point is looked up near it */
  segs: Map<number, number[]> | null;
}

// ------------------------------------------------------------------ the bridges given to this worker
interface Kept { def: BridgeDef; st: BridgeSettings; t: Stations; bb: [number, number, number, number]; cells: number[] }
let SET = new BridgeSet();
const KEPT = new Map<string, Kept>();
/** boxes in a coarse grid (256 m): the ids whose box meets each cell */
const G = 256;
const GRID = new Map<number, string[]>();
const gkey = (i: number, j: number) => (i + 32768) * 65536 + (j + 32768);
let ON = false;
let APART = new Set<string>();

function unkeep(id: string): void {
  const k = KEPT.get(id);
  if (!k) return;
  for (const c of k.cells) {
    const a = GRID.get(c);
    if (!a) continue;
    const i = a.indexOf(id);
    if (i >= 0) a.splice(i, 1);
    if (!a.length) GRID.delete(c);
  }
  KEPT.delete(id);
}

function keep(def: BridgeDef): void {
  if (def.hidden) return;
  // (built from a station every 3 m, as the city's decks were: the heights are the same curve, 2 m apart or 3)
  const st = settingsOf(def), t = stationsOf(def, st, BUILD_STEP);
  if (!t) return;
  const { eL, eR } = extentsOf(def), bb = boxOf(t, Math.max(eL, eR) + 12), cells: number[] = [];
  for (let i = Math.floor(bb[0] / G); i <= Math.floor(bb[2] / G); i++) {
    for (let j = Math.floor(bb[1] / G); j <= Math.floor(bb[3] / G); j++) {
      const gk = gkey(i, j);
      let a = GRID.get(gk);
      if (!a) GRID.set(gk, (a = []));
      a.push(def.id);
      cells.push(gk);
    }
  }
  KEPT.set(def.id, { def, st, t, bb, cells });
}

/** the bridges as they now are: all of them (the page sends them before any road chunk), or those an edit changed */
export function setBridges(u: BridgeUpdate): void {
  let changed: string[];
  if (u.bridges) {
    SET = new BridgeSet();
    for (const id of [...KEPT.keys()]) unkeep(id);
    changed = SET.update(u.bridges);
    if (u.on === undefined) ON = u.bridges.length > 0;
  } else {
    changed = SET.update(u.put ?? [], u.drop ?? []);
  }
  for (const id of changed) {
    unkeep(id);
    const d = SET.get(id);
    if (d) keep(d);
  }
  if (u.on !== undefined) ON = u.on;
  if (u.apart) APART = new Set(u.apart);
}

/** whether the bridges replace the city's old decks (none of those is drawn: a bridge deleted is gone) */
export const bridgesOn = (): boolean => ON;

const wanted = (id: string, which: BridgeWhich) => which === 'all' || (which === 'apart') === APART.has(id);

/** the bridges near the box (in the order of their ids: the same in every chunk) */
function near(b: readonly number[], pad: number, which: BridgeWhich = 'all'): Kept[] {
  const out = new Set<string>();
  for (let i = Math.floor((b[0] - pad) / G); i <= Math.floor((b[2] + pad) / G); i++) {
    for (let j = Math.floor((b[1] - pad) / G); j <= Math.floor((b[3] + pad) / G); j++) {
      for (const id of GRID.get(gkey(i, j)) ?? []) {
        if (out.has(id) || !wanted(id, which)) continue;
        const bb = KEPT.get(id)!.bb;
        if (bb[0] <= b[2] + pad && bb[2] >= b[0] - pad && bb[1] <= b[3] + pad && bb[3] >= b[1] - pad) out.add(id);
      }
    }
  }
  return [...out].sort().map((id) => KEPT.get(id)!);
}
/** whether a bridge the job builds is near the box */
export const bridgesNear = (b: readonly number[], which: BridgeWhich = 'roads'): boolean => KEPT.size > 0 && near(b, 0, which).length > 0;

// ------------------------------------------------------------------ a chunk's part
/**
 * Build the parts of the bridges (`which` of them) whose middle lies in the box (x0, y0, x1, y1) into `solid` (or
 * `up`, for a bridge over an open drain) and `dec`. Returns how many bridges it built parts of.
 */
export function buildBridges(box: readonly [number, number, number, number], env: BridgeEnv, solid: Sink, up: () => Sink, dec: DecalSink,
  which: BridgeWhich = 'roads', conc: ConcSink | null = null): number {
  if (!KEPT.size) return 0;
  const mine = near(box, 0, which);
  if (!mine.length) return 0;
  // (the bridges near enough to meet one of those: resolved together, the same set wherever the meeting is)
  const runs = near(box, 60).map((k) => runOf(k, env));
  runs.forEach((r, i) => { r.idx = i; });
  resolve(runs);
  const inBox = (x: number, y: number) => x >= box[0] && x < box[2] && y >= box[1] && y < box[3];
  const ids = new Set(mine.map((k) => k.def.id));
  let built = 0;
  for (const r of runs) {
    if (!ids.has(r.def.id)) continue;
    const along: number[] = [];
    for (let i = 0; i < r.t.n; i += 4) along.push(r.t.x[i], r.t.y[i]);
    const over = !!env.overDrain?.(along, r.ew);
    const into = over ? up() : solid;
    if (conc) packConcrete(concreteOf(r.st.surfaceLook, defaultConcrete(r.def.id)), conc.look);
    buildRun(r, runs, env, conc ? new SplitSink(into, conc) : into, dec, inBox);
    built++;
  }
  return built;
}

function runOf(k: Kept, env: BridgeEnv): Run {
  const { def, st, t, bb } = k;
  const n = t.n, nat = new Float64Array(n);
  for (let i = 0; i < n; i++) nat[i] = env.decide(t.x[i], t.y[i]);
  const wall: (WallSpec | null)[] = new Array(n - 1), fill = new Uint8Array(n - 1);
  const railL: RailSpec[] = new Array(n - 1), railR: RailSpec[] = new Array(n - 1);
  for (let j = 0; j < n - 1; j++) {
    const nd = def.nodes[t.seg[j]];
    wall[j] = wallOf(def, st, nd);
    fill[j] = wall[j] ? 1 : 0;
    railL[j] = railOf(def, st, nd, 1);
    railR[j] = railOf(def, st, nd, -1);
  }
  const rd = roadOf(def), sideL = readSide(rd.sides.l), sideR = readSide(rd.sides.r);
  const { hw, eL, eR } = extentsOf(def), W = eL + eR;
  // the bus stops' bays: into the footway behind the kerb (as deep as the footway leaves 0.6 m of it)
  const bayL = new Float32Array(n), bayR = new Float32Array(n);
  for (const stop of rd.stops) {
    if (stop.node < 0 || stop.node >= def.nodes.length) continue;
    const side = stop.side === 1 ? -1 : 1, sd = side === 1 ? sideL : sideR, bay = side === 1 ? bayL : bayR;
    const depth = sd.on.footway ? Math.min(rd.stop.bayDepth, sd.footway.w - 0.6) : 0;
    if (depth < 0.3) continue;
    const s0 = t.s[t.nodeSt[stop.node]], half = rd.stop.bayLength / 2, taper = rd.stop.taper;
    for (let i = 0; i < n; i++) {
      const d = Math.abs(t.s[i] - s0), f = d <= half ? 1 : d >= half + taper ? 0 : 1 - (d - half) / taper;
      bay[i] = Math.max(bay[i], depth * f * f * (3 - 2 * f));
    }
  }
  return { def, st, t, idx: 0, rd, sideL, sideR, bandsL: sideBands(sideL), bandsR: sideBands(sideR), hw, sh: rd.shoulder, eL, eR, ew: Math.max(eL, eR),
    D: deckDepth(st, W), bb, nat, bayL, bayR, wall, fill, railL, railR, noL: new Uint8Array(n - 1), noR: new Uint8Array(n - 1), hide: new Uint8Array(n - 1),
    join0: null, join1: null,
    low: new Float32Array(n), edgeL: new Uint8Array(n), edgeR: new Uint8Array(n), capStart: true, capEnd: true, fills: [], segs: null };
}

/** nearest point of a run's centreline: distance and deck height (Infinity past its square-cut ends) */
function segsOf(r: Run): Map<number, number[]> {
  if (r.segs) return r.segs;
  const t = r.t, m = new Map<number, number[]>();
  for (let i = 0; i + 1 < t.n; i++) {
    const x0 = Math.min(t.x[i], t.x[i + 1]), x1 = Math.max(t.x[i], t.x[i + 1]), y0 = Math.min(t.y[i], t.y[i + 1]), y1 = Math.max(t.y[i], t.y[i + 1]);
    for (let a = Math.floor(x0 / SEG_CELL); a <= Math.floor(x1 / SEG_CELL); a++) {
      for (let b = Math.floor(y0 / SEG_CELL); b <= Math.floor(y1 / SEG_CELL); b++) {
        const k = gkey(a, b);
        let l = m.get(k);
        if (!l) m.set(k, (l = []));
        l.push(i);
      }
    }
  }
  return (r.segs = m);
}

/** the nearest point of a run's centreline within `reach` (m) of (px, py): its distance and height (Infinity: none
 *  within reach, or past the run's square-cut ends). Only the segments in the grid cells within reach are looked at */
function nearestOn(r: Run, px: number, py: number, reach = r.ew + 3): [number, number] {
  const t = r.t;
  let best = Infinity, bz = 0, past = false;
  const last = t.n - 2;
  if (px < r.bb[0] || px > r.bb[2] || py < r.bb[1] || py > r.bb[3]) return [Infinity, 0];
  const segs = segsOf(r), seen = SEEN;
  seen.clear();
  for (let a = Math.floor((px - reach) / SEG_CELL); a <= Math.floor((px + reach) / SEG_CELL); a++) {
    for (let b = Math.floor((py - reach) / SEG_CELL); b <= Math.floor((py + reach) / SEG_CELL); b++) {
      const l = segs.get(gkey(a, b));
      if (!l) continue;
      for (const i of l) {
        if (seen.has(i)) continue;
        seen.add(i);
        const ax = t.x[i], ay = t.y[i], dx = t.x[i + 1] - ax, dy = t.y[i + 1] - ay;
        const l2 = dx * dx + dy * dy || 1e-9;
        const t0 = ((px - ax) * dx + (py - ay) * dy) / l2;
        const u = Math.max(0, Math.min(1, t0));
        const dist = Math.hypot(ax + dx * u - px, ay + dy * u - py);
        if (dist < best) { best = dist; bz = t.z[i] + (t.z[i + 1] - t.z[i]) * u; past = (i === 0 && t0 < -0.02) || (i === last && t0 > 1.02); }
      }
    }
  }
  return [past || best > reach ? Infinity : best, bz];
}
const SEEN = new Set<number>();

/** decks that meet: ends that butt into another deck need no face, wedges filled; surfaces on a wider deck left out
 *  or sunk, rails on another deck's surface dropped, edge lines on it gone or dashed (wasm/accra-gen/src/roads/decks.rs resolveDecks,
 *  with no height changed) */
function resolve(runs: Run[]): void {
  const DZ = 0.9;
  const joints: { x: number; y: number; ends: [Run, number][] }[] = [];
  for (const a of runs) {
    for (const b of runs) {
      if (a === b) continue;
      for (const ia of [0, a.t.n - 1]) {
        for (const ib of [0, b.t.n - 1]) {
          if (Math.hypot(a.t.x[ia] - b.t.x[ib], a.t.y[ia] - b.t.y[ib]) > 0.8 || Math.abs(a.t.z[ia] - b.t.z[ib]) > 1) continue;
          if (ia === 0) a.capStart = false; else a.capEnd = false;
          let j = joints.find((q) => Math.hypot(q.x - a.t.x[ia], q.y - a.t.y[ia]) < 1);
          if (!j) { j = { x: a.t.x[ia], y: a.t.y[ia], ends: [] }; joints.push(j); }
          for (const e of [[a, ia], [b, ib]] as [Run, number][]) if (!j.ends.some((q) => q[0] === e[0] && q[1] === e[1])) j.ends.push(e);
        }
      }
    }
  }
  for (const j of joints) {
    const pts: number[] = [];
    let z = -Infinity;
    for (const [r, i] of j.ends) {
      pts.push(r.t.x[i] + r.t.nx[i] * r.eL, r.t.y[i] + r.t.ny[i] * r.eL, r.t.x[i] - r.t.nx[i] * r.eR, r.t.y[i] - r.t.ny[i] * r.eR);
      z = Math.max(z, r.t.z[i]);
    }
    const ring = convexHull(pts);
    // (the first bridge at the joint, by id, fills it, so one chunk does)
    j.ends.sort((p, q) => p[0].idx - q[0].idx);
    if (ring.length >= 6) j.ends[0][0].fills.push({ ring, z });
    // two bridges meeting end to end: each knows the other's end (their walls and rails are joined across)
    if (j.ends.length === 2) {
      const [[ra, ia], [rb, ib]] = j.ends, same = (ia === 0) !== (ib === 0);
      if (ia === 0) ra.join0 = { r: rb, i: ib, same }; else ra.join1 = { r: rb, i: ib, same };
      if (ib === 0) rb.join0 = { r: ra, i: ia, same }; else rb.join1 = { r: ra, i: ia, same };
    }
  }
  for (const a of runs) {
    for (const b of runs) {
      if (a === b || a.bb[0] > b.bb[2] || b.bb[0] > a.bb[2] || a.bb[1] > b.bb[3] || b.bb[1] > a.bb[3]) continue;
      // (a deck whose end lies on the other's side, a slip road or a stub meeting it at a T, gives way to it whatever
      // their widths: its end over the other deck is left out, not laid on it as a slab; Kobina, 13 Nov 2026, "the
      // bridge ends end poorly in a broken mess")
      const endsOn = (x: Run, y: Run) => [0, x.t.n - 1].some((k) => { const [d, z] = nearestOn(y, x.t.x[k], x.t.y[k]); return d < y.ew + 0.5 && Math.abs(z - x.t.z[k]) < 1.2; });
      const bOnA = endsOn(b, a), aOnB = endsOn(a, b), tee = bOnA && !aOnB;
      if (tee) trimAt(b, a);
      const aWins = tee || (!(aOnB && !bOnA) && (a.ew > b.ew + 0.125 || (Math.abs(a.ew - b.ew) <= 0.125 && a.idx < b.idx)));
      const t = b.t, n = t.n, inside = new Uint8Array(n);
      for (let j = 0; j < n; j++) {
        const [dist, za] = nearestOn(a, t.x[j], t.y[j]);
        if (Math.abs(za - t.z[j]) > DZ) continue;
        if (aWins) {
          if (dist + b.ew < a.ew + 0.3 || (tee && dist < a.ew - 0.1)) inside[j] = 1;
          if (dist - b.ew < a.ew + 0.3) b.low[j] = Math.max(b.low[j], 0.03);
        }
      }
      if (aWins) for (let j = 0; j + 1 < n; j++) if (inside[j] && inside[j + 1]) b.hide[j] = 1;
      for (const [j, start] of [[0, true], [n - 1, false]] as const) {
        const [dist, za] = nearestOn(a, t.x[j], t.y[j]);
        if (dist < a.ew + 0.5 && Math.abs(za - t.z[j]) < 2.5) { if (start) b.capStart = false; else b.capEnd = false; }
      }
      for (let j = 0; j + 1 < n; j++) {
        const mx = (t.x[j] + t.x[j + 1]) / 2, my = (t.y[j] + t.y[j + 1]) / 2, mz = (t.z[j] + t.z[j + 1]) / 2;
        const nx = (t.nx[j] + t.nx[j + 1]) / 2, ny = (t.ny[j] + t.ny[j + 1]) / 2;
        for (const side of [1, -1]) {
          const o = (side === 1 ? b.eL : b.eR) + 0.25;
          const [dist, za] = nearestOn(a, mx + nx * o * side, my + ny * o * side);
          // (on the other deck, or touching it: the two are one road there, no rail between them; Kobina, 13 Nov 2026,
          // "the top of a bridge joining another should remove the rails where they intersect")
          if (dist < a.ew + 0.3 && Math.abs(za - mz) < DZ) { if (side === 1) b.noL[j] = 1; else b.noR[j] = 1; }
        }
      }
      const la = a.t.n - 1;
      for (let j = 0; j < n; j++) {
        if (Math.min(Math.hypot(t.x[j] - a.t.x[0], t.y[j] - a.t.y[0]), Math.hypot(t.x[j] - a.t.x[la], t.y[j] - a.t.y[la])) < a.ew + 1) continue;
        const [dc, zc] = nearestOn(a, t.x[j], t.y[j]);
        if (Math.abs(zc - t.z[j]) > DZ) continue;
        for (const side of [1, -1]) {
          const o = (b.hw - 0.35) * side;
          const [da] = nearestOn(a, t.x[j] + t.nx[j] * o, t.y[j] + t.ny[j] * o);
          const f = side === 1 ? b.edgeL : b.edgeR;
          if (aWins) { if (da < a.ew - 0.6 || (da < dc && da < a.ew + 0.5)) f[j] = 2; }
          else if (da < a.ew + 0.5) f[j] = Math.max(f[j], 1);
        }
      }
    }
  }
}

/**
 * A deck whose end lies on another's side (a T): cut at the other's edge, its stations past the cut left out and the
 * last one kept moved to where its line crosses that edge (on a copy of its stations: the worker's own are shared), so
 * its end meets the other deck's edge and does not lie on it as a slab; no end face there.
 */
function trimAt(b: Run, a: Run): void {
  const n = b.t.n;
  for (const end of [0, n - 1]) {
    const [d0, z0] = nearestOn(a, b.t.x[end], b.t.y[end]);
    if (!(d0 < a.ew + 0.5 && Math.abs(z0 - b.t.z[end]) < 1.2)) continue;
    const step = end === 0 ? 1 : -1, isIn = (k: number) => nearestOn(a, b.t.x[k], b.t.y[k])[0] < a.ew;
    let k = end;
    if (!isIn(k)) continue;
    while (k + step >= 0 && k + step < n && isIn(k + step)) k += step;
    const o = k + step;
    if (o < 0 || o >= n) continue;
    const t = b.t;
    // (the crossing, between the first station outside and the last inside: halved eight times)
    let lo = 0, hi = 1;
    const at = (f: number) => [t.x[o] + (t.x[k] - t.x[o]) * f, t.y[o] + (t.y[k] - t.y[o]) * f] as const;
    for (let it = 0; it < 8; it++) { const m = (lo + hi) / 2, [px, py] = at(m); if (nearestOn(a, px, py)[0] < a.ew) hi = m; else lo = m; }
    const f = hi;
    if (b.t === KEPT.get(b.def.id)?.t) {
      b.t = { ...t, x: t.x.slice(), y: t.y.slice(), z: t.z.slice(), z0: t.z0.slice(), s: t.s.slice(), nx: t.nx.slice(), ny: t.ny.slice(), seg: t.seg, nodeSt: t.nodeSt };
      b.segs = null;
    }
    const T = b.t, lerp = (A: Float64Array) => { A[k] = A[o] + (A[k] - A[o]) * f; };
    lerp(T.x); lerp(T.y); lerp(T.z); lerp(T.z0); lerp(T.s);
    // (its end at the other deck's height there: the two meet with no step)
    const [, za] = nearestOn(a, T.x[k], T.y[k]);
    if (Math.abs(za - T.z[k]) < 0.6) T.z[k] = za;
    for (let j = Math.min(k, end); j < Math.max(k, end); j++) b.hide[j] = 1;
    if (end === 0) b.capStart = false; else b.capEnd = false;
  }
}

function convexHull(p: number[]): number[] {
  const n = p.length / 2, idx = Array.from({ length: n }, (_, k) => k).sort((a, b) => p[2 * a] - p[2 * b] || p[2 * a + 1] - p[2 * b + 1]);
  const cross = (o: number, a: number, b: number) => (p[2 * a] - p[2 * o]) * (p[2 * b + 1] - p[2 * o + 1]) - (p[2 * a + 1] - p[2 * o + 1]) * (p[2 * b] - p[2 * o]);
  const lower: number[] = [], upper: number[] = [];
  for (const k of idx) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], k) <= 1e-9) lower.pop(); lower.push(k); }
  for (let q = n - 1; q >= 0; q--) { const k = idx[q]; while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], k) <= 1e-9) upper.pop(); upper.push(k); }
  const out: number[] = [];
  for (const k of [...lower.slice(0, -1), ...upper.slice(0, -1)]) out.push(p[2 * k], p[2 * k + 1]);
  return out;
}

// ------------------------------------------------------------------ one bridge
type Pt3 = [number, number, number];
type At = (i: number, off: number, dz: number) => Pt3;

/** grouted riprap's colour code for the road shader: how far its stones stand out (0.25 m at 255), how big they are
 *  (1 m at 255), and a tone */
const riprapCol = (w: WallSpec, seed: number): Rgb => [Math.round(Math.min(1, w.depth / 0.25) * 255), Math.round(Math.min(1, Math.max(0.15, w.stone)) * 255), 90 + (seed % 120)];

function idSeed(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** how a surface of a material is drawn on a deck: its layer and colour (block paving: its pattern laid along the
 *  bridge; asphalt with road wear: the wear's parameters), and whether its vertices carry the carriageway's road
 *  coordinates (its lanes' wheel paths) or the flag of asphalt off the axis (a shoulder, a bay) */
interface SurfPaint { layer: number; col: Rgb; axis: boolean; flagged: boolean }
function surfPaint(m: RoadMaterial, look: RoadLook, wear: boolean, axis: boolean, angle: number, lanes: number, oneWay: boolean, pavers = look.pavers): SurfPaint {
  if (wear && isAsphalt(m)) return { layer: paintOf(m, look, false).layer, col: wearParams(look, lanes, oneWay), axis, flagged: !axis };
  const p = paintOf(m, look, false, pavers);
  return { layer: p.layer, col: p.col(angle), axis: false, flagged: false };
}

/** a side's bands at station i (src/roads/sides.ts sideBands: out from the shoulder, each its top's height over the
 *  road), as offsets from the line: a bus bay there pushes the bands before the footway out, the footway giving way */
interface BandAt { item: SideBand['item']; a: number; b: number; rise: number }
function bandsAt(r: Run, side: number, i: number): BandAt[] {
  const bands = side === 1 ? r.bandsL : r.bandsR, bay = (side === 1 ? r.bayL : r.bayR)[i], c0 = r.hw + r.sh;
  const fw = bands.findIndex((b) => b.item === 'footway');
  return bands.map((b, k) => {
    const shift = fw >= 0 && k <= fw ? bay : 0;
    return { item: b.item, a: c0 + b.from + shift, b: c0 + b.to + (k < fw ? shift : 0), rise: b.rise };
  });
}
/** where the carriageway (and a bay) ends on a side at station i */
const kerbLine = (r: Run, side: number, i: number): number => r.hw + r.sh + ((side === 1 ? r.bandsL : r.bandsR).some((b) => b.item === 'footway') ? (side === 1 ? r.bayL : r.bayR)[i] : 0);
/** the top of a side's outer edge over the road (its last band's), at station i */
function sideTop(r: Run, side: number): number {
  const bands = side === 1 ? r.bandsL : r.bandsR, sd = side === 1 ? r.sideL : r.sideR;
  if (!bands.length) return 0;
  const last = bands[bands.length - 1];
  return last.item === 'plants' ? vergeRise(bands, bands.length - 1) : last.item === 'curb' ? sd.curb.h : last.rise;
}
/** a verge's top: the level of what is before it, a little up */
const vergeRise = (bands: readonly { rise: number }[], k: number): number => (k > 0 ? bands[k - 1].rise : 0) + 0.06;

/** whether a stretch carries its rail (j, side): a rail of a kind, not taken off where another deck meets, and the deck
 *  high enough over the ground for one */
function barOf(r: Run, j: number, side: number): RailSpec | null {
  const rail = side === 1 ? r.railL[j] : r.railR[j], t = r.t;
  if (rail.kind === 'none' || (side === 1 ? r.noL[j] : r.noR[j])) return null;
  if (Math.min(t.z[j] - r.nat[j], t.z[j + 1] - r.nat[j + 1]) < RAIL_FROM) return null;
  return rail;
}
/** the deck's outer edge on a side (its road's reach and its rail's width) for stretch j */
const outerOf = (r: Run, j: number, side: number): number => { const b = barOf(r, j, side); return (side === 1 ? r.eL : r.eR) + (b ? RAIL[b.kind as Exclude<RailKind, 'none'>].w : 0); };

function buildRun(r: Run, runs: Run[], env: BridgeEnv, s: Sink, dec: DecalSink, inBox: (x: number, y: number) => boolean): void {
  const { t, st, hw, D, rd } = r, n = t.n, look = rd.look, wear = !!env.wear && !!s.vr;
  const CB = L.concreteClean;
  const P = (i: number, off: number, dz: number, low = 0): Pt3 => [t.x[i] + t.nx[i] * off, t.y[i] + t.ny[i] * off, t.z[i] + dz - low];
  const lowAt = (i: number, j: number) => !!r.fill[j] && t.z[i] - r.nat[i] < LOW;
  /** a point of the road (`dz` over its surface): on a low fill stretch never under the ground there */
  const top = (i: number, j: number, off: number, dz = 0): Pt3 => {
    const p = P(i, off, dz, r.low[i]);
    if (lowAt(i, j)) p[2] = Math.max(p[2], env.ground(p[0], p[1]) + ROAD_Y + 0.02 + dz);
    return p;
  };
  const seed = idSeed(r.def.id), W = r.eL + r.eR;
  const ang = Math.atan2(t.y[n - 1] - t.y[0], t.x[n - 1] - t.x[0]);
  const lanes = rd.profile.lanes, oneWay = rd.profile.oneWay;
  const carriage = surfPaint(look.material, look, wear, true, ang, lanes, oneWay);
  const offAxis = surfPaint(look.material, look, wear, false, ang, lanes, oneWay);
  const shoulder = look.shoulder === 'same' ? offAxis : surfPaint(look.shoulder, look, wear, false, ang, lanes, oneWay);
  /** a vertex of a surface at station k, `off` across: on the carriageway its road coordinates (along, across, half
   *  width, and how far in the real edge is from the lanes' (its shoulder), with the look's dust: cityMesh.ts dustCode),
   *  off it the flag and the dust */
  const dust = dustCode(look);
  const sv = (p: Pt3, sp: SurfPaint, k: number, off: number) => (sp.axis && s.vr ? s.vr(p[0], p[1], p[2], sp.layer, sp.col, t.s[k], off, hw, -r.sh + dust)
    : sp.flagged && s.vr ? s.vr(p[0], p[1], p[2], sp.layer, sp.col, 0, 0, 0, 1 + dust) : s.v(p[0], p[1], p[2], sp.layer, sp.col));
  for (let j = 0; j + 1 < n; j++) {
    const a = j, i = j + 1;
    if (!inBox((t.x[a] + t.x[i]) / 2, (t.y[a] + t.y[i]) / 2)) continue;
    if (r.hide[j]) continue;
    const fill = !!r.fill[j];
    // (a stretch at the ground where a road of the city's lies: that road is the surface, not the deck laid on it; an
    // end coming down to a road joins it with no step and no patch)
    const graded = !!env.inRoad && Math.max(t.z[a] - env.ground(t.x[a], t.y[a]), t.z[i] - env.ground(t.x[i], t.y[i])) < 0.15
      && env.inRoad((t.x[a] + t.x[i]) / 2, (t.y[a] + t.y[i]) / 2);
    /** a strip of the road from offset `L` (its left edge) to `R` at each end, `dz` over the surface */
    const strip = (la: number, ra: number, li: number, ri: number, dz: number, sp: SurfPaint) => {
      const al = top(a, j, la, dz), ar = top(a, j, ra, dz), bl = top(i, j, li, dz), br = top(i, j, ri, dz);
      s.quad(sv(al, sp, a, la), sv(ar, sp, a, ra), sv(br, sp, i, ri), sv(bl, sp, i, li));
    };
    /** an upright face along the road at offsets `oa`, `oi` from `z0` to `z1` over the surface, facing `face` (+1 left) */
    const upright = (oa: number, oi: number, z0: number, z1: number, face: number, layer: number, col: Rgb) => {
      const a0 = top(a, j, oa, z0), a1 = top(a, j, oa, z1), b0 = top(i, j, oi, z0), b1 = top(i, j, oi, z1);
      const q = [s.v(a0[0], a0[1], a0[2], layer, col), s.v(b0[0], b0[1], b0[2], layer, col), s.v(b1[0], b1[1], b1[2], layer, col), s.v(a1[0], a1[1], a1[2], layer, col)];
      if (face === 1) s.quad(q[0], q[3], q[2], q[1]); else s.quad(q[0], q[1], q[2], q[3]);
    };
    if (!graded) {
      // the carriageway (its lanes and median) in two halves, the shoulders and a bus bay's hardstanding beside it
      strip(hw, 0, hw, 0, 0, carriage);
      strip(0, -hw, 0, -hw, 0, carriage);
      for (const side of [1, -1]) {
        const ka = kerbLine(r, side, a), ki = kerbLine(r, side, i), c0 = hw + r.sh;
        if (r.sh > 0.01) { if (side === 1) strip(c0, hw, c0, hw, 0, shoulder); else strip(-hw, -c0, -hw, -c0, 0, shoulder); }
        if (ka > c0 + 0.01 || ki > c0 + 0.01) { if (side === 1) strip(ka, c0, ki, c0, 0, offAxis); else strip(-c0, -ka, -c0, -ki, 0, offAxis); }
      }
      if (rd.median) median(r, s, a, i, j, top, look, ang);
      // the sides, out from the carriageway: kerb, footway, drain, verge in their order, a face at every step between
      for (const side of [1, -1]) sideRun(r, s, a, i, j, side, top, strip, upright, look, wear, ang);
    }
    const tall = Math.min(t.z[a] - r.nat[a], t.z[i] - r.nat[i]) >= RAIL_FROM;
    for (const side of [1, -1]) {
      const e = side === 1 ? r.eL : r.eR, lift = sideTop(r, side);
      const rail = tall ? barOf(r, j, side) : null, kind: RailKind = rail?.kind ?? 'none', rs = rail?.height ?? 1;
      const bw = rail ? RAIL[kind as Exclude<RailKind, 'none'>].w : 0;
      // the outline from the road's outer edge outwards and down to the middle: rail (concrete kinds), slab edge, girder
      const prof: [number, number, number, Rgb][] = [[e, lift, CB, CONCRETE]];
      if (kind === 'fshape') prof.push([e + 0.06, lift + 0.07, CB, CONCRETE], [e + 0.24, lift + 0.3, CB, CONCRETE], [e + 0.32, lift + 1.07 * rs, CB, CONCRETE], [e + bw, lift + 1.07 * rs, CB, CONCRETE]);
      else if (kind === 'parapet') prof.push([e + 0.03, lift + 0.55 * rs, CB, CONCRETE], [e + bw, lift + 0.55 * rs, CB, CONCRETE]);
      else if (kind === 'wall') prof.push([e, lift + 1.2 * rs, CB, CONCRETE], [e + bw, lift + 1.2 * rs, CB, CONCRETE]);
      else if (kind === 'wbeam') prof.push([e + bw, lift, CB, CONCRETE]);
      const o = e + bw;
      if (fill) prof.push([o, -SLAB, CB, CONCRETE_DK]);
      else if (st.deck.kind === 'slab') prof.push([o, -D, CB, CONCRETE_DK], [0, -D, CB, CONCRETE_DK]);
      else if (st.deck.kind === 'girders') prof.push([o, -SLAB, CB, CONCRETE_DK], [0, -SLAB, CB, CONCRETE_DK]);
      else {
        const webTop = Math.min(e - 0.6, 0.34 * W), webBot = Math.max(0.9, 0.24 * W);
        prof.push([o, -SLAB, CB, CONCRETE_DK], [webTop, -0.5, CB, CONCRETE_DK], [webBot, -D, CB, CONCRETE_DK], [0, -D, CB, CONCRETE_DK]);
      }
      // (at the ground where a road lies, the edge goes down into it, not up out of it)
      const ring = (k: number) => prof.map(([oo, dz, layer, col]) => {
        const p = dz >= 0 ? top(k, j, oo * side, dz) : P(k, oo * side, dz);
        return s.v(p[0], p[1], p[2], layer, col);
      });
      if (!graded || fill) {
        const ra = ring(a), rb = ring(i);
        for (let q = 0; q + 1 < prof.length; q++) {
          if (side === 1) s.quad(ra[q], rb[q], rb[q + 1], ra[q + 1]);
          else s.quad(ra[q], ra[q + 1], rb[q + 1], rb[q]);
        }
      }
      if (kind === 'parapet') railing(s, (k, off, dz) => top(k, j, off, dz), a, i, side, e + bw / 2, lift + 0.55 * rs, rail!.posts, t.s[a], t.s[i]);
      if (kind === 'wbeam') wbeam(s, (k, off, dz) => top(k, j, off, dz + lift), a, i, side, e + 0.2, rs, rail!.posts, t.s[a], t.s[i]);
      if (!fill && st.deck.kind === 'girders') girders(s, P, a, i, (r.eL - r.eR) / 2, W / 2, D);
      const w = r.wall[j];
      if (fill && w) fillSide(s, env, side === 1 ? w.left : w.right, w, P, a, i, side, o, seed, t.s[a], t.s[i]);
    }
    if (!graded) deckMarks(r, dec, a, i, j, top);
  }
  // ends: an abutment where the deck ends up in the air; fill to open span and back: a face across, closing the fill
  for (const [i, dir] of [[0, -1], [n - 1, 1]] as const) {
    if (!inBox(t.x[i], t.y[i])) continue;
    if (dir < 0 ? !r.capStart || r.hide[0] : !r.capEnd || r.hide[n - 2]) continue;
    if (t.z[i] - env.ground(t.x[i], t.y[i]) < 0.4 || !st.abutments) continue;
    abutment(s, env, r, i, dir, P, false, dir < 0 ? r.wall[0] : r.wall[n - 2]);
  }
  for (let j = 1; j + 1 < n; j++) {
    if (r.fill[j - 1] === r.fill[j] || !inBox(t.x[j], t.y[j]) || r.hide[j] || r.hide[j - 1]) continue;
    // (the face looks out of the fill, along the open span)
    abutment(s, env, r, j, r.fill[j] ? -1 : 1, P, true, r.wall[j] ?? r.wall[j - 1]);
  }
  // two walls meeting under the deck, a slope on one and not the other (or less steep): the slope's end closed
  for (let j = 1; j + 1 < n; j++) {
    const wa = r.wall[j - 1], wb = r.wall[j];
    if (!wa || !wb || wa === wb || !inBox(t.x[j], t.y[j]) || r.hide[j] || r.hide[j - 1]) continue;
    for (const side of [1, -1]) {
      const ka = side === 1 ? wa.left : wa.right, kb = side === 1 ? wb.left : wb.right;
      const ra = isSlope(ka) ? wa.slope : 0, rb = isSlope(kb) ? wb.slope : 0;
      if (Math.abs(ra - rb) < 1e-3) continue;
      slopeEnd(s, env, P, j, side, outerOf(r, j, side), Math.max(ra, rb));
    }
  }
  // its expansion joints across the carriageway (after the markings: the paint stops at them)
  expansionJoints(r, env, dec, inBox, top);
  // where it meets another bridge end to end: their walls and rails joined across, a fill meeting an open deck closed
  joints(r, s, env, P, inBox);
  for (const f of r.fills) {
    if (!inBox(f.ring[0], f.ring[1])) continue;
    const ids: number[] = [];
    for (let k = 0; k < f.ring.length; k += 2) ids.push(sv([f.ring[k], f.ring[k + 1], Math.max(f.z - 0.012, env.ground(f.ring[k], f.ring[k + 1]) + ROAD_Y + 0.008)], offAxis, 0, 0));
    for (let k = 1; k + 1 < ids.length; k++) s.tri(ids[0], ids[k], ids[k + 1]);
  }
  // a pier at each node high enough for one, under an open span on both sides (not the ends, nor where a fill meets
  // an open span: the abutments carry those)
  for (let k = 1; k + 1 < r.def.nodes.length; k++) {
    const i = t.nodeSt[k];
    if (!inBox(t.x[i], t.y[i])) continue;
    const jb = Math.max(0, i - 1), ja = Math.min(n - 2, i);
    if (r.fill[jb] || r.fill[ja] || (r.hide[jb] && r.hide[ja])) continue;
    const spec = pierOf(st, r.def.nodes[k]);
    if (!spec) continue;
    if (t.z[i] - D - r.nat[i] < st.pierMin) continue;
    pier(s, env, r, i, spec);
  }
  shelters(r, s, inBox);
  lights(r, runs, s, inBox);
}

/** a raised median's island down the middle of the carriageway: kerbs each side, its top grassed, paved or concrete */
function median(r: Run, s: Sink, a: number, i: number, j: number, top: (i: number, j: number, off: number, dz?: number) => Pt3, look: RoadLook, ang: number): void {
  const m = r.rd.profile.medianWidth / 2, h = 0.15;
  if (m < 0.2) return;
  const [layer, col] = look.median === 'grass' ? [L.turf, WHITE] : look.median === 'earth' ? [L.laterite, WHITE] : look.median === 'pavers' ? [L.pavers, surfPaint('pavers', look, false, false, ang, 2, false).col] : [L.concreteClean, CONCRETE];
  const q = [top(a, j, m - CURB_W, h), top(a, j, -(m - CURB_W), h), top(i, j, -(m - CURB_W), h), top(i, j, m - CURB_W, h)];
  s.quad(...(q.map((p) => s.v(p[0], p[1], p[2], layer, col)) as [number, number, number, number]));
  for (const side of [1, -1]) {
    // its kerb: a square concrete edge facing the carriageway
    const ring = (k: number) => [[m, -0.02], [m, h], [m - CURB_W, h]].map(([o, z]) => { const p = top(k, j, o * side, z); return s.v(p[0], p[1], p[2], L.concreteClean, KERB_RGB); });
    const ra = ring(a), rb = ring(i);
    for (let k = 0; k + 1 < ra.length; k++) { if (side === 1) s.quad(ra[k], ra[k + 1], rb[k + 1], rb[k]); else s.quad(ra[k], rb[k], rb[k + 1], ra[k + 1]); }
  }
}

/**
 * One side of the road on the deck between stations a and i, out from its shoulder (and bay), as the drawn roads lay
 * it (src/roads/sides.ts, src/roads/sideMeshes.ts): its kerb in its section, height and paint (and the gutter in front
 * of it), its footway in its paving, its drain (a U or V channel let into the deck, a storm channel, or slabs), its
 * verge; and an upright face wherever one band's top steps from the next's.
 */
function sideRun(r: Run, s: Sink, a: number, i: number, j: number, side: number, top: (i: number, j: number, off: number, dz?: number) => Pt3,
  strip: (la: number, ra: number, li: number, ri: number, dz: number, sp: SurfPaint) => void,
  upright: (oa: number, oi: number, z0: number, z1: number, face: number, layer: number, col: Rgb) => void, look: RoadLook, wear: boolean, ang: number): void {
  const sd = side === 1 ? r.sideL : r.sideR, BA = bandsAt(r, side, a), BI = bandsAt(r, side, i), t = r.t, CB = L.concreteClean;
  if (!BA.length) return;
  const lanes = r.rd.profile.lanes, oneWay = r.rd.profile.oneWay;
  /** a band from `oa..`, `oi..` out to `ob`, `pb`, at `dz` (offsets are distances out from the line on this side) */
  const band = (oa: number, ob: number, oi: number, pb: number, dz: number, sp: SurfPaint) =>
    (side === 1 ? strip(ob, oa, pb, oi, dz, sp) : strip(-oa, -ob, -oi, -pb, dz, sp));
  const plain = (layer: number, col: Rgb): SurfPaint => ({ layer, col, axis: false, flagged: false });
  let prev = 0;
  for (let k = 0; k < BA.length; k++) {
    const A = BA[k], B = BI[k];
    if (A.item === 'curb') {
      const c = sd.curb, sec = curbSection(c.style, c.h), zk = SHADER_KERB_H / c.h;
      // (a gutter: a band of concrete in the road in front of it)
      if (c.gutter) band(A.a - 0.3, A.a, B.a - 0.3, B.a, 0.006, plain(CB, KERB_RGB));
      const stone = Math.floor((t.s[a] + t.s[i]) / 2 / KERB_UNIT) % 2;
      const col = wear ? PAINT_RGB[c.paint] : c.paint !== 'none' && stone ? KERB_BLACK : c.paint !== 'none' ? PAINT_RGB[c.paint] : KERB_RGB;
      const ring = (q: number, face: number) => sec.map(([o, z]) => {
        const p = top(q, j, (face + o) * side, z);
        return wear && s.vr ? s.vr(p[0], p[1], p[2], L.kerb, col, t.s[q], o, Math.max(-0.02, z * zk)) : s.v(p[0], p[1], p[2], CB, col);
      });
      const ra = ring(a, A.a), rb = ring(i, B.a);
      for (let q = 0; q + 1 < ra.length; q++) {
        if (side === -1) s.quad(ra[q], ra[q + 1], rb[q + 1], rb[q]);
        else s.quad(ra[q], rb[q], rb[q + 1], ra[q + 1]);
      }
      prev = c.h - 0.02;
      continue;
    }
    const rise = A.item === 'plants' ? vergeRise(BA, k) : A.rise;
    // (a step up or down from what is before it: a face, looking to the lower side)
    if (Math.abs(rise - prev) > 0.005) upright(A.a * side, B.a * side, Math.min(rise, prev), Math.max(rise, prev), rise > prev ? -side : side, CB, CONCRETE);
    if (A.item === 'footway') {
      band(A.a, A.b, B.a, B.b, rise, surfPaint(sd.footway.pave, look, wear, false, ang, lanes, oneWay, sd.footway.pavers));
    } else if (A.item === 'plants') {
      const g = sd.plants.ground;
      band(A.a, A.b, B.a, B.b, rise, plain(g === 'grass' ? L.turf : L.laterite, WHITE));
    } else if (A.item === 'drain') {
      const dk = sd.drain.kind, wt = DRAIN_WALL[dk] ?? 0.12, dd = Math.min(DRAIN_MAX_D, Math.max(0.1, sd.drain.d ?? 0.4));
      if (dk === 'closed') {
        band(A.a, A.b, B.a, B.b, rise + 0.02, plain(CB, SLABS));
        upright(A.b * side, B.b * side, rise, rise + 0.02, side, CB, SLABS);
      } else {
        // its walls' tops at the band's level, the channel between let into the deck
        band(A.a, A.a + wt, B.a, B.a + wt, rise, plain(CB, CONCRETE_DK));
        band(A.b - wt, A.b, B.b - wt, B.b, rise, plain(CB, CONCRETE_DK));
        const ia = A.a + wt, ib = A.b - wt, ja = B.a + wt, jb = B.b - wt;
        if (ib > ia + 0.05) {
          if (dk === 'v') {
            const ma = (ia + ib) / 2, mb = (ja + jb) / 2;
            band(ia, ma, ja, mb, rise - dd / 2, plain(CB, [150, 148, 142]));
            band(ma, ib, mb, jb, rise - dd / 2, plain(CB, [150, 148, 142]));
          } else {
            band(ia, ib, ja, jb, rise - dd, plain(CB, [150, 148, 142]));
            upright(ia * side, ja * side, rise - dd, rise, side, CB, CONCRETE_DK);
            upright(ib * side, jb * side, rise - dd, rise, -side, CB, CONCRETE_DK);
          }
        }
      }
    }
    prev = rise;
  }
}

/** the bus stops' shelters: on the footway behind each bay, facing the road (posts, a roof, a back screen) */
function shelters(r: Run, s: Sink, inBox: (x: number, y: number) => boolean): void {
  const { t, rd } = r;
  if (!rd.stop.shelter) return;
  for (const stop of rd.stops) {
    if (stop.node < 0 || stop.node >= r.def.nodes.length) continue;
    const i = t.nodeSt[stop.node], side = stop.side === 1 ? -1 : 1;
    if (!inBox(t.x[i], t.y[i])) continue;
    const fw = bandsAt(r, side, i).find((b) => b.item === 'footway');
    if (!fw || fw.b - fw.a < SHELTER.d + 0.4) continue;
    const back = fw.b - 0.15, front = back - SHELTER.d, z = t.z[i] + fw.rise;
    const tx = t.ny[i], ty = -t.nx[i], nx = t.nx[i] * side, ny = t.ny[i] * side, L2 = SHELTER.l / 2;
    const at = (u: number, o: number): [number, number] => [t.x[i] + tx * u + nx * o, t.y[i] + ty * u + ny * o];
    const box = (u0: number, u1: number, o0: number, o1: number, h0: number, h1: number, col: Rgb) => {
      const c = [at(u0, o0), at(u1, o0), at(u1, o1), at(u0, o1)];
      const lo = c.map(([x, y]) => s.v(x, y, z + h0, L.concreteClean, col)), hi = c.map(([x, y]) => s.v(x, y, z + h1, L.concreteClean, col));
      for (let k = 0; k < 4; k++) { const k2 = (k + 1) % 4; s.quad(lo[k], lo[k2], hi[k2], hi[k]); s.quad(lo[k], hi[k], hi[k2], lo[k2]); }
      s.quad(hi[0], hi[1], hi[2], hi[3]); s.quad(hi[0], hi[3], hi[2], hi[1]);
    };
    for (const u of [-L2 + 0.1, L2 - 0.1]) for (const o of [front + 0.1, back - 0.05]) box(u - 0.04, u + 0.04, o - 0.04, o + 0.04, 0, SHELTER.h, STEEL);
    box(-L2 - 0.1, L2 + 0.1, front - 0.15, back + 0.05, SHELTER.h, SHELTER.h + 0.08, GALV);
    box(-L2 + 0.1, L2 - 0.1, back - 0.06, back - 0.03, 0.4, SHELTER.h - 0.1, [96, 104, 110]);
    box(-L2 + 0.3, L2 - 0.3, back - 0.5, back - 0.1, 0.45, 0.5, STEEL);
  }
}

/**
 * Where a bridge meets another end to end (src/bridges/build.ts resolve: `join0`, `join1`): a stretch on fill meeting
 * an open deck has its fill closed by a face; and, drawn by the first of the two, their walls joined across where the
 * two are of different widths (a wall from the one's end to the other's) or one side is a slope (its end closed), and
 * their rails joined (a piece of the first's rail from its end to the other's). Kobina, 13 Nov 2026: "the bridge ends
 * end poorly in a broken mess".
 */
function joints(r: Run, s: Sink, env: BridgeEnv, P: At, inBox: (x: number, y: number) => boolean): void {
  const t = r.t, n = t.n;
  for (const [end, J] of [[0, r.join0], [n - 1, r.join1]] as const) {
    if (!J || !inBox(t.x[end], t.y[end])) continue;
    const mj = end === 0 ? 0 : n - 2, o = J.r, oj = J.i === 0 ? 0 : o.t.n - 2;
    if (r.hide[mj] || o.hide[oj]) continue;
    const mine = r.wall[mj], theirs = o.wall[oj];
    if (mine && !theirs && t.z[end] - env.ground(t.x[end], t.y[end]) > 0.4) abutment(s, env, r, end, end === 0 ? -1 : 1, P, true, mine);
    if (r.idx > o.idx) continue;
    const Po = (k: number, off: number, dz: number): Pt3 => [o.t.x[k] + o.t.nx[k] * off, o.t.y[k] + o.t.ny[k] * off, o.t.z[k] + dz];
    for (const side of [1, -1]) {
      const os = J.same ? side : -side;
      const om = outerOf(r, mj, side), oo = outerOf(o, oj, os);
      const pm = P(end, om * side, -SLAB), po = Po(J.i, oo * os, -SLAB);
      if (Math.hypot(pm[0] - po[0], pm[1] - po[1]) < 0.05) continue;
      if (mine && theirs) {
        const km = side === 1 ? mine.left : mine.right, ko = os === 1 ? theirs.left : theirs.right;
        if (!isSlope(km) && !isSlope(ko)) {
          // a wall from the one's end to the other's, down to the ground
          const gm = env.ground(pm[0], pm[1]) - 0.5, go = env.ground(po[0], po[1]) - 0.5;
          const q = [s.v(pm[0], pm[1], pm[2], L.msePanel, PANEL), s.v(po[0], po[1], po[2], L.msePanel, PANEL), s.v(po[0], po[1], Math.min(go, po[2]), L.msePanel, PANEL),
            s.v(pm[0], pm[1], Math.min(gm, pm[2]), L.msePanel, PANEL)];
          s.quad(q[0], q[1], q[2], q[3]); s.quad(q[0], q[3], q[2], q[1]);
        } else if (isSlope(km) && !isSlope(ko)) slopeEnd(s, env, P, end, side, om, mine.slope);
        else if (isSlope(ko) && !isSlope(km)) slopeEnd(s, env, Po, J.i, os, oo, theirs.slope);
      }
      // the rails: the first's from its end across to where the other's starts
      const bm = barOf(r, mj, side), bo = barOf(o, oj, os);
      if (bm && bo && bm.kind !== 'wbeam') {
        const em = side === 1 ? r.eL : r.eR, eo = os === 1 ? o.eL : o.eR, lm = sideTop(r, side), lo = sideTop(o, os), rs = bm.height;
        const prof = bm.kind === 'fshape' ? [[0, 0], [0.06, 0.07], [0.24, 0.3], [0.32, 1.07 * rs], [RAIL.fshape.w, 1.07 * rs], [RAIL.fshape.w, -0.05]]
          : bm.kind === 'wall' ? [[0, 1.2 * rs], [RAIL.wall.w, 1.2 * rs], [RAIL.wall.w, -0.05]] : [[0.03, 0.55 * rs], [RAIL.parapet.w, 0.55 * rs], [RAIL.parapet.w, -0.05]];
        const ra = prof.map(([u, h]) => { const p = P(end, (em + u) * side, lm + h); return s.v(p[0], p[1], p[2], L.concreteClean, CONCRETE); });
        const rb = prof.map(([u, h]) => { const p = Po(J.i, (eo + u) * os, lo + h); return s.v(p[0], p[1], p[2], L.concreteClean, CONCRETE); });
        for (let q = 0; q + 1 < prof.length; q++) { s.quad(ra[q], rb[q], rb[q + 1], ra[q + 1]); s.quad(ra[q], ra[q + 1], rb[q + 1], rb[q]); }
      }
    }
  }
}

/** a finger joint's steel each side of its line (m: wasm/accra-gen/src/roads/decks.rs JOINT_HALF); joints between the abutments about
 *  this far apart, and never nearer than this (m, as the pipeline's roads.py JOINT_EVERY, JOINT_ROOM) */
const JOINT = { half: 0.34, every: 100, room: 40 };

/**
 * A flyover's expansion joints (Kobina, 15 Nov 2026, with a picture of a steel finger joint: "add this expansion gaps
 * to the other inter changes"; the interchanges' decks have theirs from the pipeline, wasm/accra-gen/src/roads/decks.rs deckJoints): a
 * finger joint across the carriageway at each end of an open (not filled) stretch where it stands up (its abutments),
 * and over a pier about every JOINT.every metres between. Only on a marked road's bridge whose open stretch is 30 m
 * or longer and stands 4 m or more over the ground somewhere: not on a deck over a drain or a footbridge.
 */
function expansionJoints(r: Run, env: BridgeEnv, dec: DecalSink, inBox: (x: number, y: number) => boolean,
  top: (i: number, j: number, off: number, dz?: number) => Pt3): void {
  const { t } = r, n = t.n;
  if (n < 2 || !ROAD_CLASSES[r.rd.profile.classId]?.marked || 2 * r.hw < 5) return;
  // the open stretches: stations [i0, i1]
  for (let j0 = 0; j0 + 1 < n; ) {
    if (r.fill[j0]) { j0++; continue; }
    let j1 = j0;
    while (j1 + 1 < n - 1 && !r.fill[j1 + 1]) j1++;
    const i0 = j0, i1 = j1 + 1;
    j0 = j1 + 1;
    let up = 0;
    for (let i = i0; i <= i1; i++) up = Math.max(up, t.z[i] - r.nat[i]);
    if (t.s[i1] - t.s[i0] < 30 || up < 4) continue;
    const at: number[] = [];
    for (const i of [i0, i1]) {
      // (an end meeting another bridge's end: one joint there, the first bridge's)
      const J = i === 0 ? r.join0 : i === n - 1 ? r.join1 : null;
      if (J && r.idx > J.r.idx) continue;
      if (t.z[i] - env.ground(t.x[i], t.y[i]) > 0.4) at.push(i);
    }
    // (between: the piers' nodes nearest each JOINT.every metres on)
    const piers: number[] = [];
    for (let k = 1; k + 1 < r.def.nodes.length; k++) {
      const i = t.nodeSt[k];
      if (i > i0 && i < i1 && pierOf(r.st, r.def.nodes[k])) piers.push(i);
    }
    const m = Math.round((t.s[i1] - t.s[i0]) / JOINT.every);
    for (let q = 1; q < m && piers.length; q++) {
      const want = t.s[i0] + ((t.s[i1] - t.s[i0]) * q) / m;
      const i = piers.reduce((b, p) => (Math.abs(t.s[p] - want) < Math.abs(t.s[b] - want) ? p : b), piers[0]);
      if (at.every((o) => Math.abs(t.s[o] - t.s[i]) >= JOINT.room)) at.push(i);
    }
    for (const i of at) {
      if (!inBox(t.x[i], t.y[i])) continue;
      const jl = Math.max(0, i - 1), jr = Math.min(n - 2, i);
      if (r.hide[jl] || r.hide[jr]) continue;
      const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), run = t.s[b] - t.s[a] || 1;
      const tx = (t.x[b] - t.x[a]) / run, ty = (t.y[b] - t.y[a]) / run, grade = (t.z[b] - t.z[a]) / run;
      const ids: number[] = [];
      for (const [u, w] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const al = u * JOINT.half, ac = w * r.hw, p = top(i, i < n - 1 ? i : n - 2, ac);
        ids.push(dec.v(p[0] + tx * al, p[1] + ty * al, p[2] + grade * al + DECAL_Y, al, ac, DK.joint, 255, 0, 0));
      }
      dec.quadUp(ids[0], ids[1], ids[2], ids[3]);
    }
  }
}

/** where a slope from (x, y) at height `h` going out along (dx, dy) meets the ground, `run` metres out per metre down:
 *  its distance out (two looks at the ground there: it may rise to meet it) */
function toeOut(env: BridgeEnv, x: number, y: number, h: number, dx: number, dy: number, run: number): number {
  let w = Math.max(0.3, (h - env.ground(x, y)) * run);
  for (let k = 0; k < 2; k++) w = Math.max(0.3, (h - env.ground(x + dx * w, y + dy * w)) * run);
  return w;
}

/** a fill stretch's side from the slab edge down (stations a to b, `sa` and `sb` along): a retaining wall to the ground
 *  (its kind's look), or a slope as steep as the wall says. Stones laid in it (riprap, pitching) get the face's own
 *  coordinates, metres along and down it, where the sink takes them */
function fillSide(s: Sink, env: BridgeEnv, kind: WallKind, w: WallSpec, P: At, a: number, b: number, side: number, o: number, seed: number,
  sa: number, sb: number): void {
  const fv = (p: Pt3, layer: number, col: Rgb, along: number, down: number) =>
    (s.vr && (layer === L.riprap || layer === L.pitch) ? s.vr(p[0], p[1], p[2], layer, col, along, down, -1, 0) : s.v(p[0], p[1], p[2], layer, col));
  if (isSlope(kind)) {
    const [layer, col] = kind === 'grass' ? [L.turf, WHITE] : kind === 'earth' ? [L.laterite, WHITE] : [L.pitch, STONE];
    const toe = (i: number): Pt3 => {
      const e = P(i, o * side, 0), q = P(i, (o + 1) * side, 0), dx = q[0] - e[0], dy = q[1] - e[1];
      const out = toeOut(env, e[0], e[1], e[2], dx, dy, w.slope);
      const p = P(i, (o + out) * side, 0);
      return [p[0], p[1], env.ground(p[0], p[1]) - 0.15];
    };
    const ea = P(a, o * side, -0.05), eb = P(b, o * side, -0.05), ta = toe(a), tb = toe(b);
    const slant = (e: Pt3, f: Pt3) => Math.hypot(f[0] - e[0], f[1] - e[1], f[2] - e[2]);
    const q = [fv(ea, layer, col, sa, 0), fv(eb, layer, col, sb, 0), fv(tb, layer, col, sb, slant(eb, tb)), fv(ta, layer, col, sa, slant(ea, ta))];
    if (side === 1) s.quad(q[0], q[1], q[2], q[3]); else s.quad(q[0], q[3], q[2], q[1]);
    return;
  }
  const [layer, col] = kind === 'riprap' ? [L.riprap, riprapCol(w, seed)] : kind === 'concrete' ? [L.concreteClean, CONCRETE_DK] : [L.msePanel, PANEL];
  const lean = Math.tan((Math.max(0, Math.min(30, w.batter)) * Math.PI) / 180);
  const pa = P(a, o * side, -SLAB), pb = P(b, o * side, -SLAB);
  // (its foot well into the ground at each station and half way between: the ground's bumps between stations never
  // show under it)
  const pm: Pt3 = [(pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2, (pa[2] + pb[2]) / 2];
  const gm = env.ground(pm[0], pm[1]) - 0.5;
  const ga = Math.min(env.ground(pa[0], pa[1]) - 0.5, gm + 0.15), gb = Math.min(env.ground(pb[0], pb[1]) - 0.5, gm + 0.15);
  if (pa[2] - ga <= 0.05 && pb[2] - gb <= 0.05) return;
  // (battered: its foot out from under its top by the lean, its top where the slab's edge is)
  const foot = (i: number, p: Pt3, g: number): Pt3 => { const q = P(i, (o + Math.max(0, p[2] - g) * lean) * side, 0); return [q[0], q[1], Math.min(g, p[2])]; };
  const fa = foot(a, pa, ga), fb = foot(b, pb, gb);
  const cop = w.coping && kind !== 'concrete' && pa[2] - ga > COPING_H + 0.3;
  const ta = cop ? P(a, (o + COPING_H * lean) * side, -SLAB - COPING_H) : pa, tb = cop ? P(b, (o + COPING_H * lean) * side, -SLAB - COPING_H) : pb;
  const d0 = cop ? COPING_H : 0, dn = (p: Pt3, f: Pt3) => d0 + Math.hypot(f[0] - p[0], f[1] - p[1], f[2] - p[2]);
  const q = [fv(ta, layer, col, sa, d0), fv(tb, layer, col, sb, d0), fv(fb, layer, col, sb, dn(tb, fb)), fv(fa, layer, col, sa, dn(ta, fa))];
  if (side === 1) s.quad(q[0], q[1], q[2], q[3]); else s.quad(q[0], q[3], q[2], q[1]);
  if (cop) {
    // the coping: a band of concrete along the top, standing a little proud of the face, its underside closed
    const ca = P(a, (o + COPING_OUT) * side, -SLAB), cb = P(b, (o + COPING_OUT) * side, -SLAB);
    const da = P(a, (o + COPING_OUT) * side, -SLAB - COPING_H), db = P(b, (o + COPING_OUT) * side, -SLAB - COPING_H);
    const c = [s.v(ca[0], ca[1], ca[2], L.concreteClean, CONCRETE), s.v(cb[0], cb[1], cb[2], L.concreteClean, CONCRETE), s.v(db[0], db[1], db[2], L.concreteClean, CONCRETE), s.v(da[0], da[1], da[2], L.concreteClean, CONCRETE)];
    const u = [s.v(ta[0], ta[1], ta[2], L.concreteClean, CONCRETE_DK), s.v(tb[0], tb[1], tb[2], L.concreteClean, CONCRETE_DK)];
    if (side === 1) { s.quad(c[0], c[1], c[2], c[3]); s.quad(c[3], c[2], u[1], u[0]); } else { s.quad(c[0], c[3], c[2], c[1]); s.quad(c[3], u[0], u[1], c[2]); }
  }
}

/**
 * An abutment: a face across the deck at station i, `dir` the way it looks (along the deck: +1 forwards). Where the
 * stretch beside it is on fill (`w`), the face closes the fill: out to the foot of a slope, down to the ground (Kobina,
 * 12 Nov 2026: "space between the edge of the slope grass and the inner wall"). At an end in the air (not `inner`) a
 * wall's side has a wing wall back along it.
 */
function abutment(s: Sink, env: BridgeEnv, r: Run, i: number, dir: number, P: At, inner: boolean, w: WallSpec | null): void {
  const { st, t } = r;
  const CB = L.concreteClean;
  const tx = t.ny[i] * dir, ty = -t.nx[i] * dir;
  const oL = r.eL + 0.5, oR = r.eR + 0.5;
  const top = (off: number) => P(i, off, -SLAB);
  const L0 = top(oL), R0 = top(-oR);
  /** a side's foot on the ground: out at a slope's toe, else under the deck's edge */
  const footOf = (side: number, edge: Pt3, o: number): Pt3 => {
    const kind = w ? (side === 1 ? w.left : w.right) : null;
    if (kind && isSlope(kind)) {
      const q = P(i, (o + 1) * side, 0);
      const out = toeOut(env, edge[0], edge[1], edge[2] + SLAB, q[0] - edge[0], q[1] - edge[1], w!.slope);
      const p = P(i, (o + out) * side, 0);
      return [p[0], p[1], env.ground(p[0], p[1]) - 0.4];
    }
    return [edge[0], edge[1], Math.min(edge[2], env.ground(edge[0], edge[1]) - 0.4)];
  };
  const FL = footOf(1, L0, oL), FR = footOf(-1, R0, oR);
  const mx = t.x[i] + t.nx[i] * (r.eL - r.eR) / 2, my = t.y[i] + t.ny[i] * (r.eL - r.eR) / 2;
  const M: Pt3 = [mx, my, Math.min(t.z[i] - SLAB, env.ground(mx, my) - 0.4)];
  const v = (p: Pt3) => s.v(p[0], p[1], p[2], CB, CONCRETE_DK);
  const vL = v(L0), vR = v(R0), vFL = v(FL), vFR = v(FR), vM = v(M);
  // (wound to face along `dir`: from the middle of its foot, round its top from right to left, as seen facing it)
  const tri = (a: number, b: number, c: number) => (dir > 0 ? s.tri(a, c, b) : s.tri(a, b, c));
  tri(vM, vR, vL); tri(vM, vL, vFL); tri(vM, vFR, vR);
  if (inner) return;
  // wing walls: 3 m back from the face, under a wall side's edge, down to the ground
  for (const side of [1, -1]) {
    const kind = w ? (side === 1 ? w.left : w.right) : st.wall.left;
    if (isSlope(kind)) continue;
    const c = side === 1 ? L0 : R0, bx = c[0] - tx * 3, by = c[1] - ty * 3, gz = env.ground(bx, by) - 0.4, gc = env.ground(c[0], c[1]) - 0.4;
    const q = [s.v(c[0], c[1], c[2], CB, CONCRETE_DK), s.v(bx, by, c[2], CB, CONCRETE_DK), s.v(bx, by, Math.min(gz, c[2]), CB, CONCRETE_DK), s.v(c[0], c[1], Math.min(gc, c[2]), CB, CONCRETE_DK)];
    // (both ways round: seen from the road beside it and from under the deck)
    s.quad(q[0], q[1], q[2], q[3]); s.quad(q[0], q[3], q[2], q[1]);
  }
}

/** a slope's end at station i, where the wall beside it has none (or a steeper one): the triangle from the slab's edge
 *  out to its toe and down under the edge, faced both ways */
function slopeEnd(s: Sink, env: BridgeEnv, P: At, i: number, side: number, o: number, run: number): void {
  const e = P(i, o * side, -0.05), q = P(i, (o + 1) * side, 0);
  const out = toeOut(env, e[0], e[1], e[2] + 0.05, q[0] - e[0], q[1] - e[1], run);
  const tp = P(i, (o + out) * side, 0), toe: Pt3 = [tp[0], tp[1], env.ground(tp[0], tp[1]) - 0.15];
  const foot: Pt3 = [e[0], e[1], Math.min(e[2], env.ground(e[0], e[1]) - 0.35)];
  const v = (p: Pt3) => s.v(p[0], p[1], p[2], L.concreteClean, CONCRETE_DK);
  const a = v(e), b = v(toe), c = v(foot);
  s.tri(a, b, c); s.tri(a, c, b);
}

/** the low parapet's steel railing between stations a and b (`sa`, `sb` along): three rails, a post wherever a
 *  multiple of `every` metres falls in the stretch */
function railing(s: Sink, P: At, a: number, b: number, side: number, o: number, h: number, every: number, sa: number, sb: number): void {
  const L0 = L.concreteClean;
  const bar = (off: number, h0: number, h1: number, tk: number) => {
    const p = [P(a, (off - tk / 2) * side, h0), P(b, (off - tk / 2) * side, h0), P(b, (off + tk / 2) * side, h0), P(a, (off + tk / 2) * side, h0)];
    const q = [P(a, (off - tk / 2) * side, h1), P(b, (off - tk / 2) * side, h1), P(b, (off + tk / 2) * side, h1), P(a, (off + tk / 2) * side, h1)];
    const vp = p.map((c) => s.v(c[0], c[1], c[2], L0, STEEL)), vq = q.map((c) => s.v(c[0], c[1], c[2], L0, STEEL));
    const quads: [number, number, number, number][] = [[vp[0], vp[1], vq[1], vq[0]], [vp[2], vp[3], vq[3], vq[2]], [vq[0], vq[1], vq[2], vq[3]]];
    for (const [w, x, y, z] of quads) { if (side === 1) s.quad(w, x, y, z); else s.quad(w, z, y, x); }
  };
  const step = Math.max(1, every);
  if (Math.floor(sb / step) !== Math.floor(sa / step)) post(s, P, a, b, side, o, h, h + 0.65, 0.05, STEEL);
  for (const dh of [0.18, 0.38, 0.58]) bar(o, h + dh, h + dh + 0.06, 0.06);
}

/** a square post at station a, `half` across, from h0 to h1 over the deck */
function post(s: Sink, P: At, a: number, b: number, side: number, o: number, h0: number, h1: number, half: number, col: Rgb): void {
  const pa = P(a, o * side, h0), pb = P(b, o * side, h0);
  const dl = Math.hypot(pb[0] - pa[0], pb[1] - pa[1]) || 1, ux = (pb[0] - pa[0]) / dl * half, uy = (pb[1] - pa[1]) / dl * half;
  const nx = (pb[1] - pa[1]) / dl * half * side, ny = -(pb[0] - pa[0]) / dl * half * side;
  const c4 = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([u, v]) => [pa[0] + ux * u + nx * v, pa[1] + uy * u + ny * v]);
  const lo = c4.map(([x, y]) => s.v(x, y, pa[2], L.concreteClean, col)), hi = c4.map(([x, y]) => s.v(x, y, pa[2] + (h1 - h0), L.concreteClean, col));
  for (let k = 0; k < 4; k++) { const k2 = (k + 1) % 4; if (side === 1) s.quad(lo[k], hi[k], hi[k2], lo[k2]); else s.quad(lo[k], lo[k2], hi[k2], hi[k]); }
  s.quad(hi[0], hi[1], hi[2], hi[3]);
}

/** a steel W-beam guard rail: a post wherever a multiple of `every` metres falls in the stretch (`sa`, `sb` along),
 *  the beam between */
function wbeam(s: Sink, P: At, a: number, b: number, side: number, o: number, rs: number, every: number, sa: number, sb: number): void {
  const step = Math.max(1, every);
  if (Math.floor(sb / step) !== Math.floor(sa / step)) post(s, P, a, b, side, o + 0.1, -0.05, 0.75 * rs, 0.06, GALV);
  const h0 = 0.45 * rs, h1 = 0.75 * rs, f = o - 0.05;
  const p = [P(a, f * side, h0), P(b, f * side, h0), P(b, f * side, h1), P(a, f * side, h1)];
  const q = p.map((c) => s.v(c[0], c[1], c[2], L.concreteClean, GALV));
  // (faces the road and away from it)
  s.quad(q[0], q[1], q[2], q[3]);
  s.quad(q[0], q[3], q[2], q[1]);
}

/** I-girders under a slab between stations a and b: one every 2.5 m or so across the deck (`mid` its middle off the
 *  line, `half` its half width) */
function girders(s: Sink, P: At, a: number, b: number, mid: number, half: number, D: number): void {
  const count = Math.max(3, Math.round((2 * half) / 2.5)), CB = L.concreteClean;
  for (let g = 0; g < count; g++) {
    const c = mid - half + 0.8 + ((2 * half - 1.6) * g) / (count - 1), w = 0.25;
    const pts = [[c - w, -SLAB], [c - w, -D], [c + w, -D], [c + w, -SLAB]];
    const ra = pts.map(([o, dz]) => { const p = P(a, o, dz); return s.v(p[0], p[1], p[2], CB, CONCRETE_DK); });
    const rb = pts.map(([o, dz]) => { const p = P(b, o, dz); return s.v(p[0], p[1], p[2], CB, CONCRETE_DK); });
    // (both ways round: seen from either side)
    for (let q = 0; q < 3; q++) { s.quad(ra[q], ra[q + 1], rb[q + 1], rb[q]); s.quad(ra[q], rb[q], rb[q + 1], ra[q + 1]); }
  }
}

/** bearing plinths on a cap: their height (m) */
const BEARING_H = 0.15;

/**
 * A pier under station i: its shape and size, turned and moved as the node says, its cap as its style, height and
 * size say. It stands on the lowest ground under it (an open drain's floor where it is in one: Kobina, 12 Nov 2026,
 * "hanging bridge pile cap"), its footing pad there, so no part of it hangs over a slope or a drain's side.
 */
function pier(s: Sink, env: BridgeEnv, r: Run, i: number, p: PierSpec): void {
  const { t, D, st } = r, W = r.eL + r.eR + 1;
  const th = (p.turn * Math.PI) / 180, c = Math.cos(th), sn = Math.sin(th);
  // along (t) and across (n), turned
  const ax = t.ny[i], ay = -t.nx[i];
  const tx = ax * c - t.nx[i] * sn, ty = ay * c - t.ny[i] * sn, nx = ax * sn + t.nx[i] * c, ny = ay * sn + t.ny[i] * c;
  // (under the middle of the road, whose sides may reach further one way than the other)
  const off = p.offset + (r.eL - r.eR) / 2;
  const cx = t.x[i] + t.nx[i] * off, cy = t.y[i] + t.ny[i] * off;
  const zb = t.z[i] - D, CB = L.concreteClean;
  const low = (x: number, y: number) => { const g = env.ground(x, y), f = env.floor?.(x, y); return f !== null && f !== undefined ? Math.min(g, f) : g; };
  /** the lowest ground under a footprint (half sizes A along, B across, about x, y) */
  const lowest = (x: number, y: number, A: number, B: number) => {
    let m = low(x, y);
    for (const [u, v] of [[1, 1], [-1, 1], [-1, -1], [1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]]) m = Math.min(m, low(x + tx * A * u + nx * B * v, y + ty * A * u + ny * B * v));
    return m;
  };
  /** an octagonal prism from (x0, y0) at h0 to (x1, y1) at h1, half sizes a (along) b (across) at each end; its top
   *  and its underside closed when asked */
  const prism = (x0: number, y0: number, a0: number, b0: number, h0: number, x1: number, y1: number, a1: number, b1: number, h1: number, top = false, under = false,
    c0: Rgb = CONCRETE, c1: Rgb = CONCRETE) => {
    const ringAt = (X: number, Y: number, A: number, B: number, h: number, col: Rgb) => {
      const ch = Math.min(A, B) * 0.35;
      const pts = [[A, B - ch], [A - ch, B], [-A + ch, B], [-A, B - ch], [-A, -B + ch], [-A + ch, -B], [A - ch, -B], [A, -B + ch]];
      return pts.map(([u, v]) => s.v(X + tx * u + nx * v, Y + ty * u + ny * v, h, CB, col));
    };
    const r0 = ringAt(x0, y0, a0, b0, h0, c0), r1 = ringAt(x1, y1, a1, b1, h1, c1);
    for (let k = 0; k < 8; k++) { const k2 = (k + 1) % 8; s.quad(r0[k], r0[k2], r1[k2], r1[k]); }
    if (top) for (let k = 1; k < 7; k++) s.tri(r1[0], r1[k], r1[k + 1]);
    if (under) for (let k = 1; k < 7; k++) s.tri(r0[0], r0[k + 1], r0[k]);
  };
  const hw = p.width / 2, ht = p.thick / 2, reach = Math.max(ht, (p.reach * W) / 2);
  const pad = Math.max(hw, ht) + 0.8;
  const foot = (x: number, y: number, A: number, B: number, g: number) => { if (p.footing) prism(x, y, A, B, g - 0.5, x, y, A, B, g + 0.08, true); };
  /** a column at `o` across from the pier's middle, up to h1, on its footing at the lowest ground under them */
  /** a shaft from under the ground at g up to h1; with the ground's detail on, the ground's splash on its foot: the
   *  ground's colour to a hand above the ground at its own middle (g is the lowest ground under its footing, which on a
   *  slope is under the ground at the shaft), fading out a metre above that (two rings of vertices more) */
  const shaft = (x: number, y: number, A: number, B: number, g: number, h1: number, top = false) => {
    const gc = Math.max(g, env.ground(x, y));
    if (env.weathered && h1 - gc > 2) {
      prism(x, y, A, B, g - 0.6, x, y, A, B, gc + 0.3, false, false, SPLASH, SPLASH);
      prism(x, y, A, B, gc + 0.3, x, y, A, B, gc + 1.4, false, false, SPLASH);
      prism(x, y, A, B, gc + 1.4, x, y, A, B, h1, top, false, CONCRETE, UNDERCAP);
    } else prism(x, y, A, B, g - 0.6, x, y, A, B, h1, top);
  };
  const col = (o: number, h1: number) => {
    const x = cx + nx * o, y = cy + ny * o, g = lowest(x, y, p.footing ? pad : hw, p.footing ? pad : ht);
    shaft(x, y, hw, ht, g, h1);
    foot(x, y, pad, pad, g);
  };
  // the cap: its style, its depth (height) and its size along; bearing plinths on it under the girder
  const style = p.shape === 'vee' ? 'none' : p.capStyle;
  const brg = p.bearings && style !== 'none' ? BEARING_H : 0;
  const capTop = zb - brg, capBot = capTop - Math.max(0.3, p.cap);
  const ca = (p.capW > 0 ? p.capW : p.width + 0.3) / 2;
  const cap = (cb: number) => {
    if (style === 'flared') {
      const lip = Math.min(Math.max(0.1, p.capLip), capTop - capBot - 0.1);
      prism(cx, cy, hw, ht, capBot, cx, cy, ca, cb, capTop - lip);
      prism(cx, cy, ca, cb, capTop - lip, cx, cy, ca, cb, capTop, true);
    } else if (style === 'box') {
      prism(cx, cy, ca, cb, capBot, cx, cy, ca, cb, capTop, true, true);
    }
    if (brg > 0) {
      const xs = st.deck.kind === 'girders' ? Math.max(3, Math.round(W / 2.5)) : st.deck.kind === 'slab' ? 3 : 2;
      for (let k = 0; k < xs; k++) {
        const o = xs === 1 ? 0 : -cb + 0.45 + ((2 * cb - 0.9) * k) / (xs - 1);
        const bx = cx + nx * o, by = cy + ny * o;
        prism(bx, by, Math.min(0.3, ca - 0.05), 0.3, capTop, bx, by, Math.min(0.3, ca - 0.05), 0.3, zb, true);
      }
    }
  };
  const colTop = style === 'none' ? zb : capBot;
  const across = (k: number, m: number) => (m <= 1 ? 0 : -reach + ht + ((2 * (reach - ht)) * k) / (m - 1));
  switch (p.shape) {
    case 'column':
      col(0, colTop);
      cap(style === 'box' ? Math.max(ht + 0.15, reach) : Math.max(ht, reach));
      break;
    case 'twin':
    case 'portal': {
      const m = Math.max(2, Math.min(4, Math.round(p.columns)));
      for (let k = 0; k < m; k++) col(across(k, m), colTop);
      if (style !== 'none') {
        // a beam across the columns' tops (a flared one is a beam all the same: haunches would hang off its ends)
        const cb = reach + 0.3;
        prism(cx, cy, ca, cb, capBot, cx, cy, ca, cb, capTop, true, true);
      }
      if (brg > 0 && style !== 'none') {
        const xs = st.deck.kind === 'girders' ? Math.max(3, Math.round(W / 2.5)) : 2;
        for (let k = 0; k < xs; k++) {
          const o = -reach + 0.45 + ((2 * reach - 0.9) * k) / Math.max(1, xs - 1);
          const bx = cx + nx * o, by = cy + ny * o;
          prism(bx, by, Math.min(0.3, ca - 0.05), 0.3, capTop, bx, by, Math.min(0.3, ca - 0.05), 0.3, zb, true);
        }
      }
      break;
    }
    case 'wall': {
      const g = lowest(cx, cy, p.footing ? hw + 0.8 : hw, p.footing ? reach + 0.8 : reach);
      shaft(cx, cy, hw, reach, g, colTop, style === 'none');
      if (style !== 'none') cap(reach + 0.15);
      foot(cx, cy, hw + 0.8, reach + 0.8, g);
      break;
    }
    case 'vee': {
      // two legs from one footing out to under the deck's sides
      const o1 = reach - ht, g = lowest(cx, cy, hw + 1, ht * 2 + 1);
      for (const sd of [1, -1]) prism(cx, cy, hw, ht, g - 0.6, cx + nx * o1 * sd, cy + ny * o1 * sd, hw, ht, zb, true);
      foot(cx, cy, hw + 1, ht * 2 + 1, g);
      break;
    }
    default: {
      // hammerhead: a column, its cap reaching across under the deck
      col(0, colTop);
      cap(reach);
    }
  }
}

/** lamp posts on the rails every `lights` metres (at whole multiples along, so the chunks agree), alternating sides */
function lights(r: Run, runs: Run[], s: Sink, inBox: (x: number, y: number) => boolean): void {
  const { t, st } = r;
  if (st.lights <= 0) return;
  const every = Math.max(12, st.lights);
  for (let i = 1; i < t.n; i++) {
    const k = Math.floor(t.s[i] / every);
    if (k === Math.floor(t.s[i - 1] / every) || k === 0) continue;
    const j = i - 1;
    const sd = st.lightSide === 'left' ? 1 : st.lightSide === 'right' ? -1 : k % 2 ? 1 : -1;
    const rail = barOf(r, j, sd);
    if (r.hide[j] || !rail || t.z[i] - r.nat[i] < 1.5) continue;
    const bw = RAIL[rail.kind as Exclude<RailKind, 'none'>].w, barH = RAIL[rail.kind as Exclude<RailKind, 'none'>].h * rail.height;
    const lift = sideTop(r, sd);
    const o = ((sd === 1 ? r.eL : r.eR) + bw * 0.6) * sd;
    const x = t.x[i] + t.nx[i] * o, y = t.y[i] + t.ny[i] * o, z0 = t.z[i] + lift + (rail.kind === 'wbeam' ? 0 : barH), z1 = t.z[i] + 10.5;
    if (!inBox(x, y)) continue;
    // (none under another deck)
    if (runs.some((q) => q !== r && overhead(q, x - t.nx[i] * sd * 1.9, y - t.ny[i] * sd * 1.9, t.z[i] + 1.5, z1 + 0.5))) continue;
    const rr = 0.09, tx = t.ny[i], ty = -t.nx[i];
    const box = (cx: number, cy: number, ax: number, ay: number, bx: number, by: number, h0: number, h1: number) => {
      const c4 = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([u, v]) => [cx + ax * u + bx * v, cy + ay * u + by * v]);
      const b = c4.map(([X, Y]) => s.v(X, Y, h0, L.concreteClean, STEEL)), tt = c4.map(([X, Y]) => s.v(X, Y, h1, L.concreteClean, STEEL));
      for (let q = 0; q < 4; q++) { const q2 = (q + 1) % 4; s.quad(b[q], b[q2], tt[q2], tt[q]); }
      s.quad(tt[0], tt[1], tt[2], tt[3]);
    };
    box(x, y, tx * rr, ty * rr, t.nx[i] * rr, t.ny[i] * rr, z0, z1);
    const ax = x - t.nx[i] * sd * 1.0, ay = y - t.ny[i] * sd * 1.0;
    box(ax, ay, tx * 0.05, ty * 0.05, t.nx[i] * 1.0, t.ny[i] * 1.0, z1 - 0.1, z1);
    const hx = x - t.nx[i] * sd * 1.9, hy = y - t.ny[i] * sd * 1.9;
    box(hx, hy, tx * 0.18, ty * 0.18, t.nx[i] * 0.32, t.ny[i] * 0.32, z1 - 0.22, z1 - 0.02);
  }
}

function overhead(q: Run, x: number, y: number, z0: number, z1: number): boolean {
  if (x < q.bb[0] || x > q.bb[2] || y < q.bb[1] || y > q.bb[3]) return false;
  const [d, z] = nearestOn(q, x, y);
  return d < q.ew + 0.6 && z > z0 && z < z1;
}

/** the markings of station segment j (a to i), as the road's class paints them unless the bridge says otherwise: the
 *  centre line (a pair of solid lines on an arterial), lane lines, edge lines; the paint as worn as the road's look */
function deckMarks(r: Run, dec: DecalSink, a: number, i: number, j: number, top: (i: number, j: number, off: number) => Pt3): void {
  const { st, t, hw, rd } = r, m = st.marks, p = rd.profile, spec = ROAD_CLASSES[p.classId];
  if (!spec.marked || 2 * hw < 3.5) return;
  const fade = Math.round(60 + 195 * rd.look.paint);
  const offs: [number, number, number][] = [];
  const centre = m.centre === 'auto' ? (spec.centre === 'dashed' ? DK.dash : spec.centre === 'solid' || spec.centre === 'double-solid' ? DK.solid : 0)
    : m.centre === 'solid' ? DK.solid : m.centre === 'dash' ? DK.dash : 0;
  const mw = p.medianWidth / 2;
  if (!p.oneWay && centre && mw < 0.05) {
    if (m.centre === 'auto' && spec.centre === 'double-solid') offs.push([0.12, 0.06, DK.solid], [-0.12, 0.06, DK.solid]);
    else offs.push([0, 0.06, centre]);
  }
  if (m.lanes && spec.laneDivider === 'dashed') {
    const lw = p.laneWidth;
    if (p.oneWay) for (let li = 1; li < p.lanes; li++) offs.push([-hw + li * lw, 0.06, DK.laneDash]);
    else {
      const per = Math.max(1, Math.floor(p.lanes / 2));
      for (let li = 1; li < per; li++) { offs.push([mw + li * lw, 0.06, DK.laneDash]); offs.push([-(mw + li * lw), 0.06, DK.laneDash]); }
    }
  }
  if (m.edges && (spec.edgeLine || r.sh >= 0.3)) {
    // (on a shoulder's inner edge where there is one, else in from the kerb)
    const e = r.sh >= 0.3 ? hw - 0.1 : hw - 0.35;
    offs.push([e, 0.075, DK.edge], [-e, 0.075, DK.edge]);
  }
  for (const [o, w2, kind] of offs) {
    const fl = kind === DK.edge ? (o > 0 ? r.edgeL : r.edgeR) : null;
    const kv = (k: number) => (!fl || fl[k] === 0 ? kind : fl[k] === 1 ? DK.laneDash : -1);
    const ka = kv(a), ki = kv(i);
    if (ka < 0 || ki < 0) continue;
    const pt = (k: number, side: number) => {
      const c = top(k, j, o + side * w2);
      return dec.v(c[0], c[1], c[2] + DECAL_Y, t.s[k], -side, ka, fade, 7, 0);
    };
    dec.quadUp(pt(a, 1), pt(a, -1), pt(i, -1), pt(i, 1));
  }
}
