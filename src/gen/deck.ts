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
  /** the road surface and its markings only: what carries it is a model (pack bridge kind 2, pipeline drawn.py) */
  bare: boolean;
  /** a railway's span (pack bridge kind 3, pipeline railbridges.py): no lamps or markings, a two-column pier, its ends
   *  closed by the abutments of the banks (src/gen/roads.ts railBank) */
  track: boolean;
  /** resampled every <= 3 m: position, deck top, ground, unit left normal (mitred) */
  x: Float64Array; y: Float64Array; z: Float64Array; g: Float64Array; nx: Float64Array; ny: Float64Array;
  /** per vertex: the pipeline's parapet flags (bit 0 left, bit 1 right off); how far the surface is sunk */
  fl: Uint8Array; low: Float32Array;
  /** per segment: surface covered by another deck; barriers left / right */
  hide: Uint8Array; barL: Uint8Array; barR: Uint8Array;
  /** per vertex, the edge line left / right where it lies on another deck's surface: 0 an edge line, 1 a lane line
   *  (this deck the wider: a ramp's lane runs beside it), 2 none (this the narrower: a ramp over the deck's lanes) */
  edgeL: Uint8Array; edgeR: Uint8Array;
  /** ends that butt into another deck (no abutment face there) */
  capStart: boolean; capEnd: boolean;
  /** road surface filling the wedges where this deck's end meets other decks' ends at an angle (resolveDecks):
   *  a convex outline, counter-clockwise, and its height */
  fills: { ring: number[]; z: number }[];
  /** the vertices an expansion joint crosses the deck at (the pipeline's flag bit 7: roads.py deck_joints) */
  joints: number[];
  bb: [number, number, number, number];
}

const DECK = { barH: 1.07, barW: 0.5, slab: 0.32, step: 3, pierEvery: 28,
  /** an approach lower than this above the ground under its middle takes the ground's height where the ground is
   *  higher (its edges, on a cross slope): a ramp's last metres were sinking into sloping ground */
  low: 1.5,
  /** an approach carries no barrier where it is lower than this (the last metres of a ramp, the run-out beyond it) */
  barFrom: 0.6 };
/** the parapet-and-railing edge (DeckEnv.edge 'rail'): parapet height and width, post height above it, rail heights */
const RAIL = { h: 0.55, w: 0.35, post: 0.65, rails: [0.18, 0.38, 0.58] };
const CONCRETE: Rgb = [214, 212, 206], CONCRETE_DK: Rgb = [196, 194, 188], PANEL: Rgb = [206, 202, 194], STEEL: Rgb = [128, 132, 136];

/** what a deck is made from: a centreline with heights above the ground (`e`) or absolute (`z`) per vertex */
export interface DeckInput {
  k: number; W: number; span: boolean; layer: number; lanes: number; oneway: boolean; bare?: boolean; track?: boolean;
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
  const X: number[] = [], Y: number[] = [], E: number[] = [], F: number[] = [], J: number[] = [];
  for (let i = 0; i + 1 < ox.length; i++) {
    const l = Math.hypot(ox[i + 1] - ox[i], oy[i + 1] - oy[i]);
    const m = Math.max(1, Math.ceil(l / DECK.step));
    // (an expansion joint at a given vertex only: bit 7 is not spread to the vertices put in between)
    if (of[i] & 128) J.push(X.length);
    for (let j = 0; j < m; j++) {
      const t = j / m;
      X.push(ox[i] + (ox[i + 1] - ox[i]) * t); Y.push(oy[i] + (oy[i + 1] - oy[i]) * t);
      E.push(oz[i] + (oz[i + 1] - oz[i]) * t); F.push((t < 0.5 ? of[i] : of[i + 1]) & 127);
    }
  }
  if (of[of.length - 1] & 128) J.push(X.length);
  X.push(ox[ox.length - 1]); Y.push(oy[oy.length - 1]); E.push(oz[oz.length - 1]); F.push(of[of.length - 1] & 127);
  const n = X.length;
  const d: Deck = {
    k: inp.k, W: inp.W, hw: inp.W / 2, span: inp.span, layer: inp.layer, lanes: inp.lanes, oneway: inp.oneway, bare: !!inp.bare, track: !!inp.track,
    x: Float64Array.from(X), y: Float64Array.from(Y), z: new Float64Array(n), g: new Float64Array(n),
    nx: new Float64Array(n), ny: new Float64Array(n), fl: Uint8Array.from(F), low: new Float32Array(n),
    hide: new Uint8Array(n - 1), barL: new Uint8Array(n - 1).fill(1), barR: new Uint8Array(n - 1).fill(1),
    edgeL: new Uint8Array(n), edgeR: new Uint8Array(n), bb: [Infinity, Infinity, -Infinity, -Infinity],
    capStart: !inp.track, capEnd: !inp.track, fills: [], joints: inp.track ? [] : J,
  };
  for (let i = 0; i < n; i++) {
    d.g[i] = env.ground(X[i], Y[i]);
    d.z[i] = abs ? Math.max(E[i], d.g[i] + ROAD_Y + 0.02) : env.natural ? Math.max(env.natural(X[i], Y[i]) + E[i], d.g[i] + ROAD_Y + 0.02) : d.g[i] + E[i];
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
  // where it overlaps another deck at about its height, as the pipeline found it over the whole city (decks in other
  // chunks: resolveDecks sees only this chunk's): the surface sunk under the wider deck's, the edge lines on the other's
  // surface left out (the narrower) or painted as lane lines (the wider). Not on a railway's bank or span (its bits
  // mean other things)
  if (!d.track) {
    for (let i = 0; i < n; i++) {
      const f = d.fl[i];
      if (f & 64) d.low[i] = Math.max(d.low[i], 0.03);
      d.edgeL[i] = f & 4 ? 2 : f & 8 ? 1 : 0;
      d.edgeR[i] = f & 16 ? 2 : f & 32 ? 1 : 0;
    }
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
  let best = Infinity, bz = 0, past = false;
  const last = d.x.length - 2;
  for (let i = 0; i <= last; i++) {
    const ax = d.x[i], ay = d.y[i], dx = d.x[i + 1] - ax, dy = d.y[i + 1] - ay;
    const l2 = dx * dx + dy * dy || 1e-9;
    const t0 = ((px - ax) * dx + (py - ay) * dy) / l2;
    const t = Math.max(0, Math.min(1, t0));
    const dist = Math.hypot(ax + dx * t - px, ay + dy * t - py);
    // past an end when the nearest point of the whole line is that end (skipping the end segment alone let the
    // segment before it answer from 3 m back: a ramp's first metres beyond a wider span were "on" the span and left out)
    if (dist < best) { best = dist; bz = d.z[i] + (d.z[i + 1] - d.z[i]) * t; past = (i === 0 && t0 < -0.02) || (i === last && t0 > 1.02); }
  }
  return [past ? Infinity : best, bz];
}

/** resolve decks that meet: ends joined at one height, then hidden and sunk surfaces, dropped barriers */
export function resolveDecks(decks: Deck[]): void {
  const DZ = 0.9;
  // ends that meet (pieces of one way, a ramp running onto a roundabout, a road forking at the foot of a ramp) take
  // the higher height, then re-relax; they need no abutment face, and the wedges their square-cut ends leave where
  // they meet at an angle are filled with road surface
  const touched = new Set<Deck>();
  const joints: { x: number; y: number; ends: [Deck, number][] }[] = [];
  for (const a of decks) {
    for (const b of decks) {
      if (a === b) continue;
      for (const ia of [0, a.x.length - 1]) {
        for (const ib of [0, b.x.length - 1]) {
          if (Math.hypot(a.x[ia] - b.x[ib], a.y[ia] - b.y[ib]) > 0.6 || Math.abs(a.z[ia] - b.z[ib]) > 4) continue;
          const m = Math.max(a.z[ia], b.z[ib]);
          if (a.z[ia] < m) { a.z[ia] = m; touched.add(a); }
          if (b.z[ib] < m) { b.z[ib] = m; touched.add(b); }
          if (ia === 0) a.capStart = false; else a.capEnd = false;
          let j = joints.find((q) => Math.hypot(q.x - a.x[ia], q.y - a.y[ia]) < 0.9);
          if (!j) { j = { x: a.x[ia], y: a.y[ia], ends: [] }; joints.push(j); }
          for (const e of [[a, ia], [b, ib]] as [Deck, number][]) if (!j.ends.some((q) => q[0] === e[0] && q[1] === e[1])) j.ends.push(e);
        }
      }
    }
  }
  for (const d of touched) relax(d);
  for (const j of joints) {
    const pts: number[] = [];
    let z = -Infinity;
    for (const [d, i] of j.ends) {
      pts.push(d.x[i] + d.nx[i] * d.hw, d.y[i] + d.ny[i] * d.hw, d.x[i] - d.nx[i] * d.hw, d.y[i] - d.ny[i] * d.hw);
      z = Math.max(z, d.z[i]);
    }
    const ring = convexHull(pts);
    if (ring.length >= 6) j.ends[0][0].fills.push({ ring, z });
  }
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
          // (hidden only where all of it lies on a: where its centre was in a but its outer half beyond a's edge, a
          // hole showed what was under it, a ramp merging at the Kwame Nkrumah Interchange, 10 Nov 2026; it is sunk
          // there instead, below)
          if (dist + b.hw < a.hw + 0.3) inside[j] = 1;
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
      // b's edge lines lying on a's surface: a ramp's where it tapers out of a deck or runs beside it go (they were
      // painted across the deck's lanes); the deck's own edge line where the ramp's lane runs beside it becomes a lane
      // line, dashed (Kobina, 10 Nov 2026, at the Flowerpot: "the over-extended lane demarcation")
      const la = a.x.length - 1;
      for (let j = 0; j < n; j++) {
        // (not where the two meet end to end: pieces of one road, a ramp running on from a deck's end)
        if (Math.min(Math.hypot(b.x[j] - a.x[0], b.y[j] - a.y[0]), Math.hypot(b.x[j] - a.x[la], b.y[j] - a.y[la])) < a.hw + 1) continue;
        const [dc, zc] = nearestOn(a, b.x[j], b.y[j]);
        if (Math.abs(zc - b.z[j]) > DZ) continue;
        for (const side of [1, -1]) {
          const o = (b.hw - 0.35) * side;
          const [da] = nearestOn(a, b.x[j] + b.nx[j] * o, b.y[j] + b.ny[j] * o);
          const f = side === 1 ? b.edgeL : b.edgeR;
          // (as the pipeline's parapet_flags: the narrower's edge line goes in the wider's lanes and on the side facing
          // it within half a metre of its edge, its outer one stays; the wider's on or beside the narrower is dashed)
          if (aWins) { if (da < a.hw - 0.6 || (da < dc && da < a.hw + 0.5)) f[j] = 2; }
          else if (da < a.hw + 0.5) f[j] = Math.max(f[j], 1);
        }
      }
    }
  }
}

/** convex hull of points (x, y, x, y, ...), counter-clockwise (Andrew's monotone chain) */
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

/** where a deck stands: the ground, the roads below (piers keep clear of them), and cut lines (no abutment there) */
export interface DeckEnv { ground(x: number, y: number): number; inRoad(x: number, y: number): boolean; cut(x: number, y: number): boolean;
  /** the deck's edge: an F-shape concrete barrier (default), or a low concrete parapet carrying a steel railing of posts
   *  and three rails (Kwame Nkrumah Interchange and others, from Street View) */
  edge?: 'f' | 'rail';
  /** whether another deck passes over (x, y) between heights z0 and z1 (lamp posts are left out under it) */
  overhead?(x: number, y: number, z0: number, z1: number): boolean;
  /** the ground before any grading (TerrainSampler.naturalAt): heights given above the ground (`e`) are above this, so
   *  a deck over a cutting stays at the level of the land it was built on. Defaults to `ground` */
  natural?(x: number, y: number): number }
/** geometry sinks: map axes (x east, y north, h up), the road material's texture layer and a colour multiplier */
export interface DeckSink { v(x: number, y: number, h: number, layer: number, col?: Rgb): number; quad(a: number, b: number, c: number, d: number): void; tri(a: number, b: number, c: number): void }
export interface DecalSink { v(x: number, y: number, h: number, u: number, w: number, kind: number, fade: number, seed: number, size: number): number; quadUp(a: number, b: number, c: number, d: number): void }

export function buildDeck(env: DeckEnv, s: DeckSink, dec: DecalSink, d: Deck): void {
  const n = d.x.length, hw = d.hw, W = d.W, span = d.span;
  const D = Math.min(2.2, Math.max(1.3, 1.15 + 0.035 * W));         // girder depth
  const webTop = Math.min(hw - 0.6, 0.34 * W), webBot = Math.max(0.9, 0.24 * W);
  const CB = L.concreteClean, PNL = L.msePanel;
  const railed = env.edge === 'rail';
  const bw = railed ? RAIL.w : DECK.barW;
  const P = (i: number, off: number, dz: number, low = 0): [number, number, number] =>
    [d.x[i] + d.nx[i] * off, d.y[i] + d.ny[i] * off, d.z[i] + dz - low];
  /** the left half's outline (n, dz, layer, colour) from the road edge outwards and down; `ground` = embankment wall */
  const profile = (bar: boolean): [number, number, number, Rgb][] => {
    const o = bar ? hw + bw : hw;
    const pts: [number, number, number, Rgb][] = [];
    if (bar && railed) pts.push([hw, 0, CB, CONCRETE], [hw + 0.03, RAIL.h, CB, CONCRETE], [o, RAIL.h, CB, CONCRETE]);
    else if (bar) pts.push([hw, 0, CB, CONCRETE], [hw + 0.06, 0.07, CB, CONCRETE], [hw + 0.24, 0.3, CB, CONCRETE],
      [hw + 0.32, DECK.barH, CB, CONCRETE], [o, DECK.barH, CB, CONCRETE]);
    else pts.push([hw, 0, CB, CONCRETE]);
    pts.push([o, -DECK.slab, CB, CONCRETE_DK]);
    if (span) pts.push([webTop, -0.5, CB, CONCRETE_DK], [webBot, -D, CB, CONCRETE_DK], [0, -D, CB, CONCRETE_DK]);
    return pts;
  };
  /** a point of the road surface: on a low approach never under the ground there */
  const top = (i: number, off: number): [number, number, number] => {
    const p = P(i, off, 0, d.low[i]);
    if (lowDeck(d, i)) p[2] = Math.max(p[2], env.ground(p[0], p[1]) + ROAD_Y + 0.02);
    return p;
  };
  for (let i = 1; i < n; i++) {
    const a = i - 1;
    if (d.hide[a]) continue;                       // covered by another deck: nothing of this one shows here
    // the road surface (a low approach in two halves, each edge and the middle on or above the ground)
    {
      const al = top(a, hw), ar = top(a, -hw), bl = top(i, hw), br = top(i, -hw);
      if (lowDeck(d, a) || lowDeck(d, i)) {
        const am = top(a, 0), bm = top(i, 0);
        const va = s.v(am[0], am[1], am[2], d.layer), vb = s.v(bm[0], bm[1], bm[2], d.layer);
        s.quad(s.v(al[0], al[1], al[2], d.layer), va, vb, s.v(bl[0], bl[1], bl[2], d.layer));
        s.quad(va, s.v(ar[0], ar[1], ar[2], d.layer), s.v(br[0], br[1], br[2], d.layer), vb);
      } else {
        s.quad(s.v(al[0], al[1], al[2], d.layer), s.v(ar[0], ar[1], ar[2], d.layer), s.v(br[0], br[1], br[2], d.layer), s.v(bl[0], bl[1], bl[2], d.layer));
      }
    }
    // both halves: barrier, slab edge, girder (spans) or panel wall down to the ground (approaches)
    if (d.bare) continue;
    const tall = span || Math.min(d.z[a] - d.g[a], d.z[i] - d.g[i]) >= DECK.barFrom;
    for (const side of [1, -1]) {
      const bar = tall && (side === 1 ? !!d.barL[a] : !!d.barR[a]);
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
      if (bar && railed) railing(s, P, a, i, side, hw + bw / 2);
      if (!span) {
        // precast panel wall from the slab edge down to the ground on its own side
        const o = (bar ? hw + bw : hw) * side;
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
    if (d.bare || (dir < 0 ? !d.capStart || d.hide[0] : !d.capEnd || d.hide[n - 2])) continue;
    if (env.cut(d.x[i], d.y[i])) continue;
    const e = d.z[i] - d.g[i];
    if (e < 0.4) continue;
    const ob = hw + bw, bot = span ? -D : d.g[i] - d.z[i] - 0.35;
    const cnr = [P(i, ob, 0), P(i, -ob, 0), P(i, -ob, bot), P(i, ob, bot)].map((p) => s.v(p[0], p[1], p[2], span ? CB : PNL, span ? CONCRETE_DK : PANEL));
    // faces outward along the deck: +t at the end, -t at the start
    if (dir > 0) s.quad(cnr[0], cnr[1], cnr[2], cnr[3]); else s.quad(cnr[0], cnr[3], cnr[2], cnr[1]);
  }
  // the wedges at its joints with other decks, a centimetre under the surfaces that overlap them
  for (const f of d.fills) {
    const ids: number[] = [];
    for (let k = 0; k < f.ring.length; k += 2) {
      ids.push(s.v(f.ring[k], f.ring[k + 1], Math.max(f.z - 0.012, env.ground(f.ring[k], f.ring[k + 1]) + ROAD_Y + 0.008), d.layer));
    }
    for (let k = 1; k + 1 < ids.length; k++) s.tri(ids[0], ids[k], ids[k + 1]);
  }
  if (span && !d.bare) deckPiers(env, s, d, D);
  if (d.track) return;
  if (!d.bare) deckLights(env, s, d, bw, railed ? RAIL.h : DECK.barH);
  deckMarkings(env, dec, d);
}

/** a finger joint's steel across the deck: this far along it each side of the joint's line (m) */
export const JOINT_HALF = 0.34;

/**
 * The expansion joints across a deck (Kobina, 15 Nov 2026: "the circle interchange has expansion gaps you left as
 * holes. fill them to match the design", with a picture of a steel finger joint): at each vertex the pipeline flagged,
 * a decal from one edge of the road to the other, JOINT_HALF along each side, on the deck's grade there. Called once
 * every deck of the chunk is built (src/gen/roads.ts), so all their paint stops at it, a ramp's lines running onto a
 * wider deck's joint too. The decal shader draws the plates, their fingers and bolts (DK.joint).
 */
export function deckJoints(env: DeckEnv, dec: DecalSink, d: Deck): void {
  const n = d.x.length;
  for (const i of d.joints) {
    if ((i > 0 && d.hide[i - 1]) || (i < n - 1 && d.hide[i])) continue;
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
    const run = Math.hypot(d.x[b] - d.x[a], d.y[b] - d.y[a]) || 1;
    const tx = (d.x[b] - d.x[a]) / run, ty = (d.y[b] - d.y[a]) / run, grade = (d.z[b] - d.z[a]) / run;
    let z = d.z[i] - d.low[i];
    if (lowDeck(d, i)) z = Math.max(z, env.ground(d.x[i], d.y[i]) + ROAD_Y + 0.02);
    z += DECAL_Y;
    const ids: number[] = [];
    for (const [u, w] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const al = u * JOINT_HALF, ac = w * d.hw;
      ids.push(dec.v(d.x[i] + tx * al + d.nx[i] * ac, d.y[i] + ty * al + d.ny[i] * ac, z + grade * al, al, ac, DK.joint, 255, 0, 0));
    }
    dec.quadUp(ids[0], ids[1], ids[2], ids[3]);
  }
}

/** the low parapet's steel railing on one side between vertices a and b (<= 3 m apart): a post at a, and three rails;
 *  `o` the parapet's middle from the centreline */
function railing(s: DeckSink, P: (i: number, off: number, dz: number) => [number, number, number], a: number, b: number, side: number, o: number): void {
  const L0 = L.concreteClean;
  const bar = (i0: number, i1: number, off: number, h0: number, h1: number, t: number) => {
    // a thin member from vertex i0 to i1 at offset off, between heights h0 and h1, t thick across the deck
    const p = [P(i0, (off - t / 2) * side, h0), P(i1, (off - t / 2) * side, h0), P(i1, (off + t / 2) * side, h0), P(i0, (off + t / 2) * side, h0)];
    const q = [P(i0, (off - t / 2) * side, h1), P(i1, (off - t / 2) * side, h1), P(i1, (off + t / 2) * side, h1), P(i0, (off + t / 2) * side, h1)];
    const vp = p.map((c) => s.v(c[0], c[1], c[2], L0, STEEL)), vq = q.map((c) => s.v(c[0], c[1], c[2], L0, STEEL));
    // inner and outer faces and the top, wound outwards whichever side the railing is on
    const quads: [number, number, number, number][] = [[vp[0], vp[1], vq[1], vq[0]], [vp[2], vp[3], vq[3], vq[2]], [vq[0], vq[1], vq[2], vq[3]]];
    for (const [w, x, y, z] of quads) { if (side === 1) s.quad(w, x, y, z); else s.quad(w, z, y, x); }
  };
  // the post: a short member across vertex a only (from a to a, widened along by the next vertex's direction)
  const pa = P(a, o * side, RAIL.h), pb = P(b, o * side, RAIL.h);
  const dl = Math.hypot(pb[0] - pa[0], pb[1] - pa[1]) || 1, ux = (pb[0] - pa[0]) / dl * 0.05, uy = (pb[1] - pa[1]) / dl * 0.05;
  const nx = (pb[1] - pa[1]) / dl * 0.05 * side, ny = -(pb[0] - pa[0]) / dl * 0.05 * side;
  const c4 = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([u, v]) => [pa[0] + ux * u + nx * v, pa[1] + uy * u + ny * v]);
  const lo = c4.map(([x, y]) => s.v(x, y, pa[2], L0, STEEL)), hi = c4.map(([x, y]) => s.v(x, y, pa[2] + RAIL.post, L0, STEEL));
  // (u, n) with n the right normal times `side` runs clockwise seen from above when side is 1: wound to face out
  for (let k = 0; k < 4; k++) { const k2 = (k + 1) % 4; if (side === 1) s.quad(lo[k], hi[k], hi[k2], lo[k2]); else s.quad(lo[k], lo[k2], hi[k2], hi[k]); }
  for (const h of RAIL.rails) bar(a, b, o, RAIL.h + h, RAIL.h + h + 0.06, 0.06);
}

/** an approach within DECK.low of the ground under its middle at vertex i (see DECK.low) */
function lowDeck(d: Deck, i: number): boolean {
  return !d.span && !d.bare && d.z[i] - d.g[i] < DECK.low;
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
  const portal = d.W > 11 || d.track;              // (a railway's: two round columns on a cap, Liberation Road)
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
    pierAt(env, s, chosen, d.W, D, portal, d.track);
  }
}

/** a railway pier's columns, painted at the foot in the flag's bands (Liberation Road): green, gold, red up to (m) */
const PIER_BANDS: [number, Rgb][] = [[1.2, [70, 140, 92]], [2.0, [236, 196, 70]], [2.8, [196, 70, 58]]];

function pierAt(env: DeckEnv, s: DeckSink, p: { x: number; y: number; z: number; nx: number; ny: number }, W: number, D: number, portal: boolean, track = false): void {
  const tx = p.ny, ty = -p.nx;                        // along the deck
  const zb = p.z - D;                                 // girder soffit
  const CB = L.concreteClean;
  /** an octagonal prism round (cx, cy), half-sizes a (along) and b (across), between two heights */
  const prism = (cx: number, cy: number, a0: number, b0: number, a1: number, b1: number, h0: number, h1: number, top = false, col = CONCRETE) => {
    const ring = (a: number, b: number, h: number) => {
      const ch = Math.min(a, b) * 0.35;
      const pts = [[a, b - ch], [a - ch, b], [-a + ch, b], [-a, b - ch], [-a, -b + ch], [-a + ch, -b], [a - ch, -b], [a, -b + ch]];
      return pts.map(([u, v]) => s.v(cx + tx * u + p.nx * v, cy + ty * u + p.ny * v, h, CB, col));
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
    // (a railway's: slimmer columns, nearly round, on a shallower cap)
    const beamH = track ? 1.0 : 1.6, ob = 0.3 * W, r = track ? 0.55 : 0.65;
    for (const o of [-ob, ob]) {
      const cx = p.x + p.nx * o, cy = p.y + p.ny * o, g = env.ground(cx, cy);
      let h0 = g - 0.6;
      if (track) for (const [up, col] of PIER_BANDS) { prism(cx, cy, r, r, r, r, h0, g + up, false, col); h0 = g + up; }
      prism(cx, cy, r, r, r, r, h0, zb - beamH);
      prism(cx, cy, 1.4, 1.4, 1.4, 1.4, g - 0.5, g + 0.08, true);
    }
    prism(p.x, p.y, track ? 0.7 : 0.8, ob + (track ? 0.8 : 0.9), track ? 0.7 : 0.8, ob + (track ? 0.8 : 0.9), zb - beamH, zb, true);  // cross beam
  }
}

/** lamp posts on the barriers every ~36 m, alternating sides on wide decks */
function deckLights(env: DeckEnv, s: DeckSink, d: Deck, bw: number, barH: number): void {
  const n = d.x.length;
  let acc = 0, next = 14, side = 1;
  for (let i = 1; i < n; i++) {
    acc += Math.hypot(d.x[i] - d.x[i - 1], d.y[i] - d.y[i - 1]);
    if (acc < next) continue;
    next += 36;
    const sd = d.W > 9 ? (side = -side) : 1;
    if (d.hide[i - 1] || (sd === 1 ? !d.barL[i - 1] : !d.barR[i - 1])) continue;
    if (d.z[i] - d.g[i] < 1.5) continue;
    const o = (d.hw + bw * 0.6) * sd;
    const x = d.x[i] + d.nx[i] * o, y = d.y[i] + d.ny[i] * o, z0 = d.z[i] + barH, z1 = d.z[i] + 10.5;
    if (env.overhead?.(x, y, d.z[i] + 1.5, z1 + 0.5) || env.overhead?.(x - d.nx[i] * sd * 1.9, y - d.ny[i] * sd * 1.9, d.z[i] + 1.5, z1 + 0.5)) continue;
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
function deckMarkings(env: DeckEnv, dec: DecalSink, d: Deck): void {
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
    // (an edge line where it lies on another deck: a lane line, or none: resolveDecks)
    const fl = kind === DK.edge ? (o > 0 ? d.edgeL : d.edgeR) : null;
    let pl = -1, pr = -1, pk = -1, al = 0;
    for (let i = 0; i < n; i++) {
      if (i) al += Math.hypot(d.x[i] - d.x[i - 1], d.y[i] - d.y[i - 1]);
      if (i && d.hide[i - 1]) { pl = pr = -1; continue; }
      const kv = !fl || fl[i] === 0 ? kind : fl[i] === 1 ? DK.laneDash : -1;
      if (kv < 0) { pl = pr = -1; continue; }
      const cx = d.x[i] + d.nx[i] * o, cy = d.y[i] + d.ny[i] * o;
      let z = d.z[i] - d.low[i];
      if (lowDeck(d, i)) z = Math.max(z, env.ground(cx, cy) + ROAD_Y + 0.02);
      z += DECAL_Y;
      const l = dec.v(cx + d.nx[i] * mw, cy + d.ny[i] * mw, z, al, -1, kv, 220, 7, 0);
      const r = dec.v(cx - d.nx[i] * mw, cy - d.ny[i] * mw, z, al, 1, kv, 220, 7, 0);
      if (pl >= 0) {
        if (pk === kv) dec.quadUp(pl, pr, r, l);
        else {
          // (the kind changes here: the segment arriving in the one it had, the line going on in this one)
          const l0 = dec.v(cx + d.nx[i] * mw, cy + d.ny[i] * mw, z, al, -1, pk, 220, 7, 0);
          const r0 = dec.v(cx - d.nx[i] * mw, cy - d.ny[i] * mw, z, al, 1, pk, 220, 7, 0);
          dec.quadUp(pl, pr, r0, l0);
        }
      }
      pl = l; pr = r; pk = kv;
    }
  }
}

