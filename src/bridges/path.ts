// A bridge's line: the deck's centre laid through its nodes, a station every 2 m at most, each with its height. The
// curve is a centripetal Catmull-Rom through the nodes (or straight between them), the heights a monotone cubic
// (Fritsch-Carlson) through the nodes' heights by the distance along: it passes through every node's height and never
// overshoots between two (no hump or dip a node did not ask for), and the climb runs smoothly through each node (no
// kink). Pure arithmetic: the road chunks' generation workers, the traffic's worker and the editor all work it out, the
// same numbers everywhere, so the parts of a bridge the chunks build meet exactly.
import { extentsOf, settingsOf, type BridgeDef, type BridgeSettings } from './types';

/** stations no further apart than this (m) */
export const STEP = 2;

export interface Stations {
  n: number;
  x: Float64Array; y: Float64Array; z: Float64Array; z0: Float64Array;
  /** unit left normal */
  nx: Float64Array; ny: Float64Array;
  /** distance along (m) */
  s: Float64Array;
  /** per station: the node run it is in (station j to j + 1 lies between nodes seg[j] and seg[j] + 1) */
  seg: Uint16Array;
  /** per node: its station */
  nodeSt: Int32Array;
}

/** monotone cubic slopes (Fritsch-Carlson) of heights z at distances s */
function slopes(s: ArrayLike<number>, z: ArrayLike<number>): Float64Array {
  const n = s.length, m = new Float64Array(n);
  if (n < 2) return m;
  const d = new Float64Array(n - 1);
  for (let k = 0; k < n - 1; k++) d[k] = (z[k + 1] - z[k]) / Math.max(1e-6, s[k + 1] - s[k]);
  if (n === 2) { m[0] = m[1] = d[0]; return m; }
  for (let k = 1; k < n - 1; k++) {
    if (d[k - 1] * d[k] <= 0) { m[k] = 0; continue; }
    const h0 = s[k] - s[k - 1], h1 = s[k + 1] - s[k], w1 = 2 * h1 + h0, w2 = h1 + 2 * h0;
    m[k] = (w1 + w2) / (w1 / d[k - 1] + w2 / d[k]);
  }
  // ends: three-point, kept to the run's sense and to three times its slope
  const end = (h0: number, h1: number, d0: number, d1: number) => {
    let e = ((2 * h0 + h1) * d0 - h0 * d1) / (h0 + h1);
    if (Math.sign(e) !== Math.sign(d0)) e = 0;
    else if (Math.sign(d0) !== Math.sign(d1) && Math.abs(e) > Math.abs(3 * d0)) e = 3 * d0;
    return e;
  };
  m[0] = end(s[1] - s[0], s[2] - s[1], d[0], d[1]);
  m[n - 1] = end(s[n - 1] - s[n - 2], s[n - 2] - s[n - 3], d[n - 2], d[n - 3]);
  return m;
}

/** the height at distance t along, between nodes k and k + 1 (Hermite) */
function hermite(s: ArrayLike<number>, z: ArrayLike<number>, m: ArrayLike<number>, k: number, t: number): number {
  const h = s[k + 1] - s[k];
  if (h <= 1e-9) return z[k];
  const u = (t - s[k]) / h, u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * z[k] + (u3 - 2 * u2 + u) * h * m[k] + (-2 * u3 + 3 * u2) * z[k + 1] + (u3 - u2) * h * m[k + 1];
}

/** a point of the centripetal Catmull-Rom from p1 to p2 (p0, p3 its neighbours) at u in [0, 1] */
function catmull(p0: number[], p1: number[], p2: number[], p3: number[], u: number, out: number[]): void {
  const d = (a: number[], b: number[]) => Math.max(1e-4, Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1])));
  const t0 = 0, t1 = t0 + d(p0, p1), t2 = t1 + d(p1, p2), t3 = t2 + d(p2, p3);
  const t = t1 + (t2 - t1) * u;
  for (let c = 0; c < 2; c++) {
    const a1 = ((t1 - t) * p0[c] + (t - t0) * p1[c]) / (t1 - t0);
    const a2 = ((t2 - t) * p1[c] + (t - t1) * p2[c]) / (t2 - t1);
    const a3 = ((t3 - t) * p2[c] + (t - t2) * p3[c]) / (t3 - t2);
    const b1 = ((t2 - t) * a1 + (t - t0) * a2) / (t2 - t0);
    const b2 = ((t3 - t) * a2 + (t - t1) * a3) / (t3 - t1);
    out[c] = ((t2 - t) * b1 + (t - t1) * b2) / (t2 - t1);
  }
}

/** a bridge's stations (null: fewer than two nodes) */
export function stationsOf(def: BridgeDef, st: BridgeSettings = settingsOf(def), step = STEP): Stations | null {
  const N = def.nodes;
  if (N.length < 2) return null;
  const P = N.map((p) => [p.x, p.y]);
  const xs: number[] = [], ys: number[] = [], seg: number[] = [], nodeSt = new Int32Array(N.length);
  const pt = [0, 0];
  for (let k = 0; k < N.length - 1; k++) {
    nodeSt[k] = xs.length;
    const a = P[k], b = P[k + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const m = Math.max(1, Math.ceil(len / step));
    const p0 = k > 0 ? P[k - 1] : [2 * a[0] - b[0], 2 * a[1] - b[1]];
    const p3 = k + 2 < N.length ? P[k + 2] : [2 * b[0] - a[0], 2 * b[1] - a[1]];
    for (let j = 0; j < m; j++) {
      if (st.smooth && N.length > 2) catmull(p0, a, b, p3, j / m, pt);
      else { pt[0] = a[0] + (b[0] - a[0]) * (j / m); pt[1] = a[1] + (b[1] - a[1]) * (j / m); }
      xs.push(pt[0]); ys.push(pt[1]); seg.push(k);
    }
  }
  nodeSt[N.length - 1] = xs.length;
  xs.push(P[N.length - 1][0]); ys.push(P[N.length - 1][1]); seg.push(N.length - 2);
  const n = xs.length;
  const x = Float64Array.from(xs), y = Float64Array.from(ys), s = new Float64Array(n);
  for (let i = 1; i < n; i++) s[i] = s[i - 1] + Math.hypot(x[i] - x[i - 1], y[i] - y[i - 1]);
  // heights through the nodes by the distance along
  const sn = Array.from(nodeSt, (i) => s[i]), zn = N.map((p) => p.z), z0n = N.map((p) => p.z0 ?? p.z);
  const mz = slopes(sn, zn), mz0 = slopes(sn, z0n);
  const z = new Float64Array(n), z0 = new Float64Array(n), nx = new Float64Array(n), ny = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const k = Math.min(seg[i], N.length - 2);
    z[i] = hermite(sn, zn, mz, k, s[i]);
    z0[i] = hermite(sn, z0n, mz0, k, s[i]);
    const p = Math.max(0, i - 1), q = Math.min(n - 1, i + 1);
    let tx = x[q] - x[p], ty = y[q] - y[p];
    const tl = Math.hypot(tx, ty) || 1;
    tx /= tl; ty /= tl;
    nx[i] = -ty; ny[i] = tx;
  }
  return { n, x, y, z, z0, nx, ny, s, seg: Uint16Array.from(seg), nodeSt };
}

/** the steepest climb along the stations over 10 m pieces (a fraction: 0.06 is 6 %) */
export function steepest(t: Stations): number {
  let worst = 0;
  for (let i = 0, j = 0; i < t.n; i++) {
    while (j < t.n - 1 && t.s[j] - t.s[i] < 10) j++;
    if (j > i && t.s[j] - t.s[i] > 1) worst = Math.max(worst, Math.abs(t.z[j] - t.z[i]) / (t.s[j] - t.s[i]));
  }
  return worst;
}

// ------------------------------------------------------------------ where the bridges are
/** what a point on a bridge's deck has: the bridge, its distance along, how far left of the centre, the deck's height
 *  there now and when it was made from the city's decks, the carriageway's half width */
export interface DeckHit { b: number; s: number; off: number; z: number; z0: number; hw: number }

/** a bridge in the index: its stations, the carriageway's half width and how far its road reaches left and right */
export type IndexLine = Stations & { hw: number; eL: number; eR: number; id: string };

/**
 * The bridges' stations in a grid of CELL metres: which bridge deck lies over a point, in a few look-ups. A bridge is
 * put in, replaced or taken out on its own (the editor's edits: one bridge at a time, not the city's every time).
 */
export class BridgeIndex {
  static readonly CELL = 32;
  /** by slot; null: a slot whose bridge was taken out */
  readonly lines: (IndexLine | null)[] = [];
  private cells = new Map<number, number[]>();
  /** each slot's cells, to take it out again */
  private keys: number[][] = [];
  private slot = new Map<string, number>();
  private free: number[] = [];
  private key = (i: number, j: number) => (i + 32768) * 65536 + (j + 32768);

  constructor(defs: readonly BridgeDef[] = []) {
    for (const d of defs) this.put(d);
  }

  /** how many bridges are in it */
  get size(): number { return this.slot.size; }
  /** a bridge's slot (-1: not in it) */
  slotOf(id: string): number { return this.slot.get(id) ?? -1; }
  line(id: string): IndexLine | null { const b = this.slot.get(id); return b === undefined ? null : this.lines[b]; }

  /** a bridge put in, or put in again as it now is (a hidden one, or one of fewer than two nodes, taken out) */
  put(d: BridgeDef, t0?: Stations | null): void {
    this.drop(d.id);
    if (d.hidden) return;
    const st = settingsOf(d), t = t0 ?? stationsOf(d, st);
    if (!t) return;
    const b = this.free.pop() ?? this.lines.length, { hw, eL, eR } = extentsOf(d);
    this.lines[b] = { ...t, hw, eL, eR, id: d.id };
    this.slot.set(d.id, b);
    const C = BridgeIndex.CELL, r = Math.max(eL, eR) + 1.5, mine: number[] = [];
    for (let j = 0; j + 1 < t.n; j++) {
      const x0 = Math.min(t.x[j], t.x[j + 1]) - r, x1 = Math.max(t.x[j], t.x[j + 1]) + r;
      const y0 = Math.min(t.y[j], t.y[j + 1]) - r, y1 = Math.max(t.y[j], t.y[j + 1]) + r;
      for (let ci = Math.floor(x0 / C); ci <= Math.floor(x1 / C); ci++) {
        for (let cj = Math.floor(y0 / C); cj <= Math.floor(y1 / C); cj++) {
          const k = this.key(ci, cj);
          let a = this.cells.get(k);
          if (!a) this.cells.set(k, (a = []));
          if (a.length < 2 || a[a.length - 2] !== b) mine.push(k);
          a.push(b, j);
        }
      }
    }
    this.keys[b] = mine;
  }

  /** a bridge taken out */
  drop(id: string): void {
    const b = this.slot.get(id);
    if (b === undefined) return;
    for (const k of this.keys[b] ?? []) {
      const a = this.cells.get(k);
      if (!a) continue;
      const kept: number[] = [];
      for (let q = 0; q < a.length; q += 2) if (a[q] !== b) kept.push(a[q], a[q + 1]);
      if (kept.length) this.cells.set(k, kept); else this.cells.delete(k);
    }
    this.keys[b] = [];
    this.lines[b] = null;
    this.slot.delete(id);
    this.free.push(b);
  }

  /** the decks over (x, y) within their road's reach plus `margin` (one hit a bridge: its nearest piece) */
  at(x: number, y: number, margin = 0, out: DeckHit[] = []): DeckHit[] {
    out.length = 0;
    const C = BridgeIndex.CELL, a = this.cells.get(this.key(Math.floor(x / C), Math.floor(y / C)));
    if (!a) return out;
    for (let k = 0; k < a.length; k += 2) {
      const b = a[k], j = a[k + 1], t = this.lines[b];
      if (!t) continue;
      const ax = t.x[j], ay = t.y[j], dx = t.x[j + 1] - ax, dy = t.y[j + 1] - ay, l2 = dx * dx + dy * dy || 1e-9;
      const u0 = ((x - ax) * dx + (y - ay) * dy) / l2;
      // (past the bridge's own ends: not on it)
      if ((j === 0 && u0 < -0.01) || (j === t.n - 2 && u0 > 1.01)) continue;
      const u = Math.max(0, Math.min(1, u0));
      const px = ax + dx * u, py = ay + dy * u;
      const nx = t.nx[j] + (t.nx[j + 1] - t.nx[j]) * u, ny = t.ny[j] + (t.ny[j + 1] - t.ny[j]) * u;
      const off = (x - px) * nx + (y - py) * ny, along = Math.abs((x - px) * ny - (y - py) * nx);
      if (off > t.eL + margin || -off > t.eR + margin || along > 0.5) continue;
      let w = -1;
      for (let q = 0; q < out.length; q++) if (out[q].b === b) { w = q; break; }
      if (w >= 0 && Math.abs(off) >= Math.abs(out[w].off)) continue;
      const hit: DeckHit = { b, s: t.s[j] + (t.s[j + 1] - t.s[j]) * u, off, z: t.z[j] + (t.z[j + 1] - t.z[j]) * u,
        z0: t.z0[j] + (t.z0[j + 1] - t.z0[j]) * u, hw: t.hw };
      if (w >= 0) out[w] = hit; else out.push(hit);
    }
    return out;
  }

  /**
   * The height a road point should have where a bridge carries it (NaN: no bridge does). `known`: the height the
   * point had (the old deck's, as the traffic data gives it), or NaN for a point on the ground, with `ground` its
   * ground. A point belongs to a bridge whose height, as it was made, is the point's own within `tol`: the lanes of
   * the road it carries, not those of a road crossing under or over it.
   */
  roadZ(x: number, y: number, known: number, ground: number, tol = 1.2): number {
    const hits = this.at(x, y, 0.6, SCRATCH);
    let best = NaN, bd = Infinity;
    const ref = known === known ? known : ground;
    for (const h of hits) {
      const d = Math.abs(h.z0 - ref);
      if (d < (known === known ? tol : 0.5) && d < bd) { bd = d; best = h.z; }
    }
    return best;
  }
}
const SCRATCH: DeckHit[] = [];
const ENDS: DeckHit[] = [];

/** a bridge with its ends joined to the decks in `idx` it meets (itself as it is when nothing changes) */
function joinOne(d: BridgeDef, idx: BridgeIndex): BridgeDef {
  if (d.hidden || d.nodes.length < 2 || idx.slotOf(d.id) < 0) return d;
  let nodes: BridgeDef['nodes'] | null = null;
  for (const k of [0, d.nodes.length - 1]) {
    const n = d.nodes[k];
    let best: DeckHit | null = null, bd = Infinity;
    for (const h of idx.at(n.x, n.y, 0.3, ENDS)) {
      if (idx.lines[h.b]!.id === d.id) continue;
      const dz = Math.min(Math.abs(n.z - h.z), Math.abs((n.z0 ?? n.z) - h.z0));
      if (dz < 1.2 && dz < bd) { bd = dz; best = { ...h }; }
    }
    if (!best) continue;
    const o = idx.lines[best.b]!, atEnd = best.s < 0.75 || best.s > o.s[o.n - 1] - 0.75;
    const z = atEnd ? (n.z + best.z) / 2 : best.z;
    if (Math.abs(z - n.z) < 0.002) continue;
    nodes ??= d.nodes.map((p) => ({ ...p }));
    nodes[k].z = z;
  }
  return nodes ? { ...d, nodes } : d;
}

/**
 * The bridges with their ends joined to what they meet, as roads join at a junction: an end lying on another bridge's
 * deck (a slip road leaving or joining it) takes that deck's height there, and two ends that meet take the height
 * between them, so no joint is a step and a deck raised in the editor takes its ramps' ends with it. An end belongs to
 * a deck it lies on at about its height (now, or as both were made from the city's decks). The same in every worker.
 */
export function joined(defs: readonly BridgeDef[]): BridgeDef[] {
  const idx = new BridgeIndex(defs);
  if (!idx.size) return defs.slice();
  return defs.map((d) => joinOne(d, idx));
}

/**
 * The bridges kept as they change, one at a time (the editor's index and the generation workers' set): each bridge as
 * given, the index of them all, and each joined to what it meets. A change re-joins the bridge and those whose ends lie
 * where it was or is now, nothing else.
 */
export class BridgeSet {
  readonly index = new BridgeIndex();
  private raw = new Map<string, BridgeDef>();
  private out = new Map<string, BridgeDef>();
  private boxes = new Map<string, [number, number, number, number]>();

  get size(): number { return this.raw.size; }
  /** every bridge, joined, in the order given */
  all(): BridgeDef[] { return [...this.out.values()]; }
  get(id: string): BridgeDef | undefined { return this.out.get(id); }
  /** the box of a bridge's line (m, with its road's reach) */
  box(id: string): [number, number, number, number] | undefined { return this.boxes.get(id); }

  /** bridges put in or changed, and bridges taken out (by id): the ids whose joined bridge is new or gone */
  update(put: readonly BridgeDef[], drop: readonly string[] = []): string[] {
    const areas: [number, number, number, number][] = [], touched = new Set<string>();
    const grow = (b: [number, number, number, number] | undefined) => { if (b) areas.push(b); };
    for (const id of drop) {
      if (!this.raw.has(id)) continue;
      grow(this.boxes.get(id));
      this.raw.delete(id); this.out.delete(id); this.boxes.delete(id);
      this.index.drop(id);
      touched.add(id);
    }
    for (const d of put) {
      grow(this.boxes.get(d.id));
      this.raw.set(d.id, d);
      const t = d.hidden ? null : stationsOf(d);
      this.index.put(d, t);
      const { eL, eR } = extentsOf(d);
      if (t) { const b = boxOf(t, Math.max(eL, eR) + 1); this.boxes.set(d.id, b); areas.push(b); } else this.boxes.delete(d.id);
      touched.add(d.id);
    }
    // (an end of another bridge where one was or now is: joined again)
    if (areas.length) {
      for (const [id, d] of this.raw) {
        if (touched.has(id) || d.nodes.length < 2) continue;
        for (const n of [d.nodes[0], d.nodes[d.nodes.length - 1]]) {
          if (areas.some((a) => n.x >= a[0] - 1 && n.x <= a[2] + 1 && n.y >= a[1] - 1 && n.y <= a[3] + 1)) { touched.add(id); break; }
        }
      }
    }
    const changed: string[] = [], given = new Set(put.map((d) => d.id));
    const ends = (d: BridgeDef | undefined) => (d ? `${d.nodes[0]?.z}|${d.nodes[d.nodes.length - 1]?.z}` : '');
    for (const id of touched) {
      const d = this.raw.get(id);
      if (!d) { changed.push(id); continue; }
      const j = joinOne(d, this.index), was = this.out.get(id);
      this.out.set(id, j);
      if (given.has(id) || ends(j) !== ends(was)) changed.push(id);
    }
    return changed;
  }
}

/** a bridge's plan box with a margin (m): x0, y0, x1, y1 */
export function boxOf(t: Stations, r: number): [number, number, number, number] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < t.n; i++) { x0 = Math.min(x0, t.x[i]); x1 = Math.max(x1, t.x[i]); y0 = Math.min(y0, t.y[i]); y1 = Math.max(y1, t.y[i]); }
  return [x0 - r, y0 - r, x1 + r, y1 + r];
}
