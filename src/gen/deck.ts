// Elevated roadway structures, shared by the road chunks (src/gen/roads.ts, from the pipeline's elevated parts, in the
// generation workers) and the placed interchanges (src/roads/interchange.ts, on the page).
import { DECAL_Y, DK, L, ROAD_Y, type Rgb } from './roadKinds';

/**
 * Elevated parts from the pipeline's elevation solve, built as real structures: a span is a concrete deck with
 * cantilevered edges on a box girder (depth with width), F-shape barriers, hammerhead piers (portal frames under wide
 * decks) placed clear of the roads below, and abutments where it ends; an approach is the same deck between precast
 * panel (MSE) walls down to the ground. Decks meeting other decks (ramps merging, roundabout arcs, side-by-side
 * carriageways) are resolved first: a surface lying on a wider deck is left out (or sunk 3 cm where it only overlaps),
 * and a barrier standing on another deck's surface is dropped, so merges read as one roadway without z-fighting.
 */
export interface Deck {
  k: number; W: number; hw: number; span: boolean; layer: number; lanes: number; oneway: boolean;
  /** resampled every <= 3 m: position, deck top, ground, unit left normal (mitred) */
  x: Float64Array; y: Float64Array; z: Float64Array; g: Float64Array; nx: Float64Array; ny: Float64Array;
  /** per vertex: the pipeline's parapet flags (bit 0 left, bit 1 right off); how far the surface is sunk */
  fl: Uint8Array; low: Float32Array;
  /** per segment: surface covered by another deck; barriers left / right */
  hide: Uint8Array; barL: Uint8Array; barR: Uint8Array;
  /** ends that butt into another deck (no abutment face there) */
  capStart: boolean; capEnd: boolean;
  bb: [number, number, number, number];
}

const DECK = { barH: 1.07, barW: 0.5, slab: 0.32, step: 3, pierEvery: 28 };
const CONCRETE: Rgb = [214, 212, 206], CONCRETE_DK: Rgb = [196, 194, 188], PANEL: Rgb = [206, 202, 194], STEEL: Rgb = [128, 132, 136];

/** what a deck is made from: a centreline with heights above the ground (`e`) or absolute (`z`) per vertex */
export interface DeckInput {
  k: number; W: number; span: boolean; layer: number; lanes: number; oneway: boolean;
  x: number[]; y: number[]; e?: number[]; z?: number[];
  /** per vertex: bit 0 / 1 = no barrier on the left / right */
  fl?: number[];
}

/** Resample a centreline every <= 3 m (heights interpolated, flags from the nearer end) into a deck. */
export function makeDeck(inp: DeckInput, env: DeckEnv): Deck | null {
  const ox: number[] = [], oy: number[] = [], oz: number[] = [], of: number[] = [];
  const abs = !inp.e;
  for (let i = 0; i < inp.x.length; i++) {
    const x = inp.x[i], y = inp.y[i];
    if (ox.length && Math.hypot(x - ox[ox.length - 1], y - oy[oy.length - 1]) < 0.05) continue;
    ox.push(x); oy.push(y); oz.push(abs ? inp.z![i] : inp.e![i]); of.push(inp.fl ? inp.fl[i] : 0);
  }
  if (ox.length < 2) return null;
  const X: number[] = [], Y: number[] = [], E: number[] = [], F: number[] = [];
  for (let i = 0; i + 1 < ox.length; i++) {
    const l = Math.hypot(ox[i + 1] - ox[i], oy[i + 1] - oy[i]);
    const m = Math.max(1, Math.ceil(l / DECK.step));
    for (let j = 0; j < m; j++) {
      const t = j / m;
      X.push(ox[i] + (ox[i + 1] - ox[i]) * t); Y.push(oy[i] + (oy[i + 1] - oy[i]) * t);
      E.push(oz[i] + (oz[i + 1] - oz[i]) * t); F.push(t < 0.5 ? of[i] : of[i + 1]);
    }
  }
  X.push(ox[ox.length - 1]); Y.push(oy[oy.length - 1]); E.push(oz[oz.length - 1]); F.push(of[of.length - 1]);
  const n = X.length;
  const d: Deck = {
    k: inp.k, W: inp.W, hw: inp.W / 2, span: inp.span, layer: inp.layer, lanes: inp.lanes, oneway: inp.oneway,
    x: Float64Array.from(X), y: Float64Array.from(Y), z: new Float64Array(n), g: new Float64Array(n),
    nx: new Float64Array(n), ny: new Float64Array(n), fl: Uint8Array.from(F), low: new Float32Array(n),
    hide: new Uint8Array(n - 1), barL: new Uint8Array(n - 1).fill(1), barR: new Uint8Array(n - 1).fill(1), bb: [Infinity, Infinity, -Infinity, -Infinity],
    capStart: true, capEnd: true,
  };
  for (let i = 0; i < n; i++) {
    d.g[i] = env.ground(X[i], Y[i]);
    d.z[i] = abs ? Math.max(E[i], d.g[i] + ROAD_Y + 0.02) : d.g[i] + E[i];
    const px = X[Math.max(0, i - 1)], py = Y[Math.max(0, i - 1)], qx = X[Math.min(n - 1, i + 1)], qy = Y[Math.min(n - 1, i + 1)];
    let tx = qx - px, ty = qy - py;
    const tl = Math.hypot(tx, ty) || 1;
    tx /= tl; ty /= tl;
    d.nx[i] = -ty; d.ny[i] = tx;
    const r = d.hw + 1;
    d.bb[0] = Math.min(d.bb[0], X[i] - r); d.bb[1] = Math.min(d.bb[1], Y[i] - r); d.bb[2] = Math.max(d.bb[2], X[i] + r); d.bb[3] = Math.max(d.bb[3], Y[i] + r);
  }
  for (let i = 0; i + 1 < n; i++) {
    const f = d.fl[i] | d.fl[i + 1];
    if (f & 1) d.barL[i] = 0;
    if (f & 2) d.barR[i] = 0;
  }
  relax(d);
  return d;
}

/** steepest a deck may climb: steps in the data (a roundabout flattened after the height solve) become ramps */
const MAX_GRADE = 0.08;

/** raise low points next to high ones so the deck never climbs faster than MAX_GRADE (forward and backward passes) */
function relax(d: Deck): void {
  const n = d.x.length;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 1; i < n; i++) {
      const ds = Math.hypot(d.x[i] - d.x[i - 1], d.y[i] - d.y[i - 1]);
      d.z[i] = Math.max(d.z[i], d.z[i - 1] - MAX_GRADE * ds);
    }
    for (let i = n - 2; i >= 0; i--) {
      const ds = Math.hypot(d.x[i + 1] - d.x[i], d.y[i + 1] - d.y[i]);
      d.z[i] = Math.max(d.z[i], d.z[i + 1] - MAX_GRADE * ds);
    }
  }
}

/** nearest point of a deck's centreline: distance and deck height there (Infinity past the deck's square-cut ends) */
function nearestOn(d: Deck, px: number, py: number): [number, number] {
  let best = Infinity, bz = 0;
  const last = d.x.length - 2;
  for (let i = 0; i <= last; i++) {
    const ax = d.x[i], ay = d.y[i], dx = d.x[i + 1] - ax, dy = d.y[i + 1] - ay;
    const l2 = dx * dx + dy * dy || 1e-9;
    const t0 = ((px - ax) * dx + (py - ay) * dy) / l2;
    if ((i === 0 && t0 < -0.02) || (i === last && t0 > 1.02)) continue;
    const t = Math.max(0, Math.min(1, t0));
    const dist = Math.hypot(ax + dx * t - px, ay + dy * t - py);
    if (dist < best) { best = dist; bz = d.z[i] + (d.z[i + 1] - d.z[i]) * t; }
  }
  return [best, bz];
}

/** resolve decks that meet: ends joined at one height, then hidden and sunk surfaces, dropped barriers */
export function resolveDecks(decks: Deck[]): void {
  const DZ = 0.9;
  // ends that meet (pieces of one way, a ramp running onto a roundabout) take the higher height, then re-relax
  const touched = new Set<Deck>();
  for (const a of decks) {
    for (const b of decks) {
      if (a === b) continue;
      for (const ia of [0, a.x.length - 1]) {
        for (const ib of [0, b.x.length - 1]) {
          if (Math.hypot(a.x[ia] - b.x[ib], a.y[ia] - b.y[ib]) > 0.6 || Math.abs(a.z[ia] - b.z[ib]) > 4) continue;
          const m = Math.max(a.z[ia], b.z[ib]);
          if (a.z[ia] < m) { a.z[ia] = m; touched.add(a); }
          if (b.z[ib] < m) { b.z[ib] = m; touched.add(b); }
        }
      }
    }
  }
  for (const d of touched) relax(d);
  for (const a of decks) {
    for (const b of decks) {
      if (a === b || a.bb[0] > b.bb[2] || b.bb[0] > a.bb[2] || a.bb[1] > b.bb[3] || b.bb[1] > a.bb[3]) continue;
      const aWins = a.W > b.W + 0.25 || (Math.abs(a.W - b.W) <= 0.25 && a.k < b.k);
      const n = b.x.length;
      const inside = new Uint8Array(n);
      for (let j = 0; j < n; j++) {
        const [dist, za] = nearestOn(a, b.x[j], b.y[j]);
        if (Math.abs(za - b.z[j]) > DZ) continue;
        if (aWins) {
          if (dist < a.hw - 0.25) inside[j] = 1;
          if (dist - b.hw < a.hw + 0.3) b.low[j] = Math.max(b.low[j], 0.03);
        }
      }
      if (aWins) for (let j = 0; j + 1 < n; j++) if (inside[j] && inside[j + 1]) b.hide[j] = 1;
      // an end that runs into another deck at about its height needs no abutment face
      for (const [j, start] of [[0, true], [n - 1, false]] as const) {
        const [dist, za] = nearestOn(a, b.x[j], b.y[j]);
        if (dist < a.hw + 0.5 && Math.abs(za - b.z[j]) < 2.5) { if (start) b.capStart = false; else b.capEnd = false; }
      }
      // b's barriers standing on a's surface go (whichever deck wins)
      for (let j = 0; j + 1 < n; j++) {
        const mx = (b.x[j] + b.x[j + 1]) / 2, my = (b.y[j] + b.y[j + 1]) / 2, mz = (b.z[j] + b.z[j + 1]) / 2;
        const nx = (b.nx[j] + b.nx[j + 1]) / 2, ny = (b.ny[j] + b.ny[j + 1]) / 2, o = b.hw + 0.25;
        for (const side of [1, -1]) {
          if (side === 1 ? !b.barL[j] : !b.barR[j]) continue;
          const [dist, za] = nearestOn(a, mx + nx * o * side, my + ny * o * side);
          if (dist < a.hw - 0.05 && Math.abs(za - mz) < DZ) { if (side === 1) b.barL[j] = 0; else b.barR[j] = 0; }
        }
      }
    }
  }
}

/** where a deck stands: the ground, the roads below (piers keep clear of them), and cut lines (no abutment there) */
export interface DeckEnv { ground(x: number, y: number): number; inRoad(x: number, y: number): boolean; cut(x: number, y: number): boolean }
/** geometry sinks: map axes (x east, y north, h up), the road material's texture layer and a colour multiplier */
export interface DeckSink { v(x: number, y: number, h: number, layer: number, col?: Rgb): number; quad(a: number, b: number, c: number, d: number): void; tri(a: number, b: number, c: number): void }
export interface DecalSink { v(x: number, y: number, h: number, u: number, w: number, kind: number, fade: number, seed: number, size: number): number; quadUp(a: number, b: number, c: number, d: number): void }

export function buildDeck(env: DeckEnv, s: DeckSink, dec: DecalSink, d: Deck): void {
  const n = d.x.length, hw = d.hw, W = d.W, span = d.span;
  const D = Math.min(2.2, Math.max(1.3, 1.15 + 0.035 * W));         // girder depth
  const webTop = Math.min(hw - 0.6, 0.34 * W), webBot = Math.max(0.9, 0.24 * W);
  const CB = L.concreteClean, PNL = L.msePanel;
  const P = (i: number, off: number, dz: number, low = 0): [number, number, number] =>
    [d.x[i] + d.nx[i] * off, d.y[i] + d.ny[i] * off, d.z[i] + dz - low];
  /** the left half's outline (n, dz, layer, colour) from the road edge outwards and down; `ground` = embankment wall */
  const profile = (bar: boolean): [number, number, number, Rgb][] => {
    const o = bar ? hw + DECK.barW : hw;
    const pts: [number, number, number, Rgb][] = [];
    if (bar) pts.push([hw, 0, CB, CONCRETE], [hw + 0.06, 0.07, CB, CONCRETE], [hw + 0.24, 0.3, CB, CONCRETE],
      [hw + 0.32, DECK.barH, CB, CONCRETE], [o, DECK.barH, CB, CONCRETE]);
    else pts.push([hw, 0, CB, CONCRETE]);
    pts.push([o, -DECK.slab, CB, CONCRETE_DK]);
    if (span) pts.push([webTop, -0.5, CB, CONCRETE_DK], [webBot, -D, CB, CONCRETE_DK], [0, -D, CB, CONCRETE_DK]);
    return pts;
  };
  for (let i = 1; i < n; i++) {
    const a = i - 1;
    if (d.hide[a]) continue;                       // covered by another deck: nothing of this one shows here
    // the road surface
    {
      const al = P(a, hw, 0, d.low[a]), ar = P(a, -hw, 0, d.low[a]), bl = P(i, hw, 0, d.low[i]), br = P(i, -hw, 0, d.low[i]);
      s.quad(s.v(al[0], al[1], al[2], d.layer), s.v(ar[0], ar[1], ar[2], d.layer), s.v(br[0], br[1], br[2], d.layer), s.v(bl[0], bl[1], bl[2], d.layer));
    }
    // both halves: barrier, slab edge, girder (spans) or panel wall down to the ground (approaches)
    for (const side of [1, -1]) {
      const bar = side === 1 ? !!d.barL[a] : !!d.barR[a];
      const prof = profile(bar);
      const ring = (k: number) => prof.map(([o, dz, layer, col]) => {
        const p = P(k, o * side, dz, dz >= 0 && o <= hw + 0.01 ? d.low[k] : 0);
        return s.v(p[0], p[1], p[2], layer, col);
      });
      const ra = ring(a), rb = ring(i);
      for (let j = 0; j + 1 < prof.length; j++) {
        if (side === 1) s.quad(ra[j], rb[j], rb[j + 1], ra[j + 1]);
        else s.quad(ra[j], ra[j + 1], rb[j + 1], rb[j]);
      }
      if (!span) {
        // precast panel wall from the slab edge down to the ground on its own side
        const o = (bar ? hw + DECK.barW : hw) * side;
        const pa = P(a, o, -DECK.slab), pb = P(i, o, -DECK.slab);
        const ga = env.ground(pa[0], pa[1]) - 0.35, gb = env.ground(pb[0], pb[1]) - 0.35;
        if (pa[2] - ga > 0.05 || pb[2] - gb > 0.05) {
          const q = [s.v(pa[0], pa[1], pa[2], PNL, PANEL), s.v(pb[0], pb[1], pb[2], PNL, PANEL), s.v(pb[0], pb[1], Math.min(gb, pb[2]), PNL, PANEL),
            s.v(pa[0], pa[1], Math.min(ga, pa[2]), PNL, PANEL)];
          if (side === 1) s.quad(q[0], q[1], q[2], q[3]); else s.quad(q[0], q[3], q[2], q[1]);
        }
      }
    }
  }
  // ends: girder sections closed (spans) or an abutment face down to the ground, unless the end is a chunk cut
  for (const [i, dir] of [[0, -1], [n - 1, 1]] as const) {
    if (dir < 0 ? !d.capStart || d.hide[0] : !d.capEnd || d.hide[n - 2]) continue;
    if (env.cut(d.x[i], d.y[i])) continue;
    const e = d.z[i] - d.g[i];
    if (e < 0.4) continue;
    const ob = hw + DECK.barW, bot = span ? -D : d.g[i] - d.z[i] - 0.35;
    const cnr = [P(i, ob, 0), P(i, -ob, 0), P(i, -ob, bot), P(i, ob, bot)].map((p) => s.v(p[0], p[1], p[2], span ? CB : PNL, span ? CONCRETE_DK : PANEL));
    // faces outward along the deck: +t at the end, -t at the start
    if (dir > 0) s.quad(cnr[0], cnr[1], cnr[2], cnr[3]); else s.quad(cnr[0], cnr[3], cnr[2], cnr[1]);
  }
  if (span) deckPiers(env, s, d, D);
  deckLights(s, d);
  deckMarkings(dec, d);
}

/** hammerhead piers (portal frames under decks over 11 m) every ~28 m where the deck is high enough, clear of the roads below */
function deckPiers(env: DeckEnv, s: DeckSink, d: Deck, D: number): void {
  const n = d.x.length;
  const cum = new Float64Array(n);
  for (let i = 1; i < n; i++) cum[i] = cum[i - 1] + Math.hypot(d.x[i] - d.x[i - 1], d.y[i] - d.y[i - 1]);
  const total = cum[n - 1];
  if (total < 8) return;
  const at = (sAlong: number) => {
    let i = 1;
    while (i < n - 1 && cum[i] < sAlong) i++;
    const f = Math.max(0, Math.min(1, (sAlong - cum[i - 1]) / Math.max(1e-6, cum[i] - cum[i - 1])));
    const lerp = (A: Float64Array) => A[i - 1] + (A[i] - A[i - 1]) * f;
    const nx = lerp(d.nx), ny = lerp(d.ny), nl = Math.hypot(nx, ny) || 1;
    return { x: lerp(d.x), y: lerp(d.y), z: lerp(d.z), nx: nx / nl, ny: ny / nl };
  };
  const portal = d.W > 11;
  const legs = (p: ReturnType<typeof at>) => (portal ? [-0.3 * d.W, 0.3 * d.W] : [0]).map((o) => [p.x + p.nx * o, p.y + p.ny * o]);
  const clearOf = (p: ReturnType<typeof at>) => legs(p).every(([x, y]) => {
    const tx = p.ny, ty = -p.nx;                       // along the deck
    return [[0, 0], [0.9, 0.9], [-0.9, 0.9], [0.9, -0.9], [-0.9, -0.9]].every(([u, v]) => !env.inRoad(x + tx * u * 0.7 + p.nx * v, y + ty * u * 0.7 + p.ny * v));
  });
  let last = -1e9;
  const n0 = Math.max(1, Math.round(total / DECK.pierEvery));
  for (let k = 1; k < n0 + (total > 40 ? 0 : 1); k++) {
    const s0 = total > 40 ? (total * k) / n0 : total / 2;
    let chosen: ReturnType<typeof at> | null = null;
    for (const off of [0, 1.5, -1.5, 3, -3, 4.5, -4.5, 6, -6, 8, -8, 10, -10]) {
      const sa = s0 + off;
      if (sa < 4 || sa > total - 4) continue;
      const p = at(sa);
      if (p.z - env.ground(p.x, p.y) < D + 2.2) continue;
      if (clearOf(p)) { chosen = p; break; }
    }
    if (!chosen) {
      if (s0 - last < 45) continue;
      const p = at(s0);
      if (p.z - env.ground(p.x, p.y) < D + 2.2) continue;
      chosen = p;
    }
    last = s0;
    pierAt(env, s, chosen, d.W, D, portal);
  }
}

function pierAt(env: DeckEnv, s: DeckSink, p: { x: number; y: number; z: number; nx: number; ny: number }, W: number, D: number, portal: boolean): void {
  const tx = p.ny, ty = -p.nx;                        // along the deck
  const zb = p.z - D;                                 // girder soffit
  const CB = L.concreteClean;
  /** an octagonal prism round (cx, cy), half-sizes a (along) and b (across), between two heights */
  const prism = (cx: number, cy: number, a0: number, b0: number, a1: number, b1: number, h0: number, h1: number, top = false) => {
    const ring = (a: number, b: number, h: number) => {
      const ch = Math.min(a, b) * 0.35;
      const pts = [[a, b - ch], [a - ch, b], [-a + ch, b], [-a, b - ch], [-a, -b + ch], [-a + ch, -b], [a - ch, -b], [a, -b + ch]];
      return pts.map(([u, v]) => s.v(cx + tx * u + p.nx * v, cy + ty * u + p.ny * v, h, CB, CONCRETE));
    };
    const r0 = ring(a0, b0, h0), r1 = ring(a1, b1, h1);
    // the outline runs counter-clockwise seen from above ((t, n, up) is right-handed like the map axes)
    for (let k = 0; k < 8; k++) { const k2 = (k + 1) % 8; s.quad(r0[k], r0[k2], r1[k2], r1[k]); }
    if (top) for (let k = 1; k < 7; k++) s.tri(r1[0], r1[k], r1[k + 1]);
  };
  if (!portal) {
    const capH = 1.5, colTop = zb - capH, g = env.ground(p.x, p.y);
    prism(p.x, p.y, 0.6, 0.85, 0.6, 0.85, g - 0.6, colTop);
    const reach = Math.max(1.2, Math.min(W / 2 - 0.4, 0.36 * W));
    prism(p.x, p.y, 0.6, 0.85, 0.75, reach, colTop, zb, true);            // the hammerhead
    prism(p.x, p.y, 1.4, 1.6, 1.4, 1.6, g - 0.5, g + 0.08, true);       // footing pad
  } else {
    const beamH = 1.6, ob = 0.3 * W;
    for (const o of [-ob, ob]) {
      const cx = p.x + p.nx * o, cy = p.y + p.ny * o, g = env.ground(cx, cy);
      prism(cx, cy, 0.65, 0.65, 0.65, 0.65, g - 0.6, zb - beamH);
      prism(cx, cy, 1.4, 1.4, 1.4, 1.4, g - 0.5, g + 0.08, true);
    }
    prism(p.x, p.y, 0.8, ob + 0.9, 0.8, ob + 0.9, zb - beamH, zb, true);  // cross beam
  }
}

/** lamp posts on the barriers every ~36 m, alternating sides on wide decks */
function deckLights(s: DeckSink, d: Deck): void {
  const n = d.x.length;
  let acc = 0, next = 14, side = 1;
  for (let i = 1; i < n; i++) {
    acc += Math.hypot(d.x[i] - d.x[i - 1], d.y[i] - d.y[i - 1]);
    if (acc < next) continue;
    next += 36;
    const sd = d.W > 9 ? (side = -side) : 1;
    if (d.hide[i - 1] || (sd === 1 ? !d.barL[i - 1] : !d.barR[i - 1])) continue;
    if (d.z[i] - d.g[i] < 1.5) continue;
    const o = (d.hw + DECK.barW * 0.6) * sd;
    const x = d.x[i] + d.nx[i] * o, y = d.y[i] + d.ny[i] * o, z0 = d.z[i] + DECK.barH, z1 = d.z[i] + 10.5;
    const r = 0.09, tx = d.ny[i], ty = -d.nx[i];
    const box = (cx: number, cy: number, ax: number, ay: number, bx: number, by: number, h0: number, h1: number) => {
      const c4 = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([u, v]) => [cx + ax * u + bx * v, cy + ay * u + by * v]);
      const b = c4.map(([X, Y]) => s.v(X, Y, h0, L.concreteClean, STEEL)), t = c4.map(([X, Y]) => s.v(X, Y, h1, L.concreteClean, STEEL));
      for (let k = 0; k < 4; k++) { const k2 = (k + 1) % 4; s.quad(b[k], b[k2], t[k2], t[k]); }
      s.quad(t[0], t[1], t[2], t[3]);
    };
    box(x, y, tx * r, ty * r, d.nx[i] * r, d.ny[i] * r, z0, z1);
    // arm over the carriageway and the lamp head
    const ax = x - d.nx[i] * sd * 1.0, ay = y - d.ny[i] * sd * 1.0;
    box(ax, ay, tx * 0.05, ty * 0.05, d.nx[i] * 1.0, d.ny[i] * 1.0, z1 - 0.1, z1);
    const hx = x - d.nx[i] * sd * 1.9, hy = y - d.ny[i] * sd * 1.9;
    box(hx, hy, tx * 0.18, ty * 0.18, d.nx[i] * 0.32, d.ny[i] * 0.32, z1 - 0.22, z1 - 0.02);
  }
}

/** markings on the deck: centre line (two-way), lane lines, edge lines; none where the surface is covered */
function deckMarkings(dec: DecalSink, d: Deck): void {
  const n = d.x.length, W = d.W, hw = d.hw;
  const offs: [number, number, number][] = [];
  if (W >= 5.5) {
    if (!d.oneway) offs.push([0, 0.06, W >= 12 ? DK.solid : DK.dash]);
    const per = d.oneway ? Math.max(1, d.lanes) : Math.max(1, Math.floor(d.lanes / 2));
    const lw = (d.oneway ? W : hw) / per;
    for (let li = 1; li < per; li++) {
      if (d.oneway) offs.push([-hw + li * lw, 0.06, DK.laneDash]);
      else { offs.push([li * lw, 0.06, DK.laneDash]); offs.push([-li * lw, 0.06, DK.laneDash]); }
    }
    if (W >= 6) { offs.push([hw - 0.35, 0.075, DK.edge]); offs.push([-(hw - 0.35), 0.075, DK.edge]); }
  }
  for (const [o, mw, kind] of offs) {
    let pl = -1, pr = -1, al = 0;
    for (let i = 0; i < n; i++) {
      if (i) al += Math.hypot(d.x[i] - d.x[i - 1], d.y[i] - d.y[i - 1]);
      if (i && d.hide[i - 1]) { pl = pr = -1; continue; }
      const cx = d.x[i] + d.nx[i] * o, cy = d.y[i] + d.ny[i] * o, z = d.z[i] - d.low[i] + DECAL_Y;
      const l = dec.v(cx + d.nx[i] * mw, cy + d.ny[i] * mw, z, al, -1, kind, 220, 7, 0);
      const r = dec.v(cx - d.nx[i] * mw, cy - d.ny[i] * mw, z, al, 1, kind, 220, 7, 0);
      if (pl >= 0) dec.quadUp(pl, pr, r, l);
      pl = l; pr = r;
    }
  }
}

