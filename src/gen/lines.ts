// The drains and hedges drawn in the editor (world.json `drains`, `hedges`; Kobina, 16 Oct 2026), built by the
// generation workers chunk by chunk as the city's walls are: a 500 m chunk the camera comes near builds the pieces of the
// lines that cross it, each line cut at the chunk's edges, so the next chunk's piece starts on the same section and
// the two meet without a seam. The lines reach the workers whenever they change (protocol GenEdits `lines`), with an
// index of the chunks each one crosses, so a chunk's job looks up its own lines and touches no other.
// One job: at most a few hundred sections and a few thousand triangles a chunk, under a millisecond (measured in the
// editor's check, tools/editor/toolscheck.mjs).
import type { DrainLine, HedgeLine } from '../data/worldEdits';
import type { TerrainSampler } from './terrainSampler';
import type { Pt } from './place/geom';
import { runsOf } from './clip';
import { buildDrains, type DrainMesh } from './drains';
import { buildHedges, type HedgeMesh } from './hedges';
import type { ConcMesh, CoverMesh, MaskMesh } from './roads';
import type { DrainCutter } from './drainConc';

/** what a 'lines' job sends back: the chunk's drains (their surfaces and the opening that cuts the terrain) and hedges */
export interface LinesChunk { drains: DrainMesh | null; mask: MaskMesh | null; hedges: HedgeMesh | null; items: number; genMs: number;
  /** the drains' concrete in the library's look, and covered drains' tops for their traced shader (High and Ultra:
   *  src/gen/drainConc.ts) */
  conc?: ConcMesh | null; cover?: CoverMesh | null }

/** what cuts a chunk's drains into the concrete library's and the traced covers' meshes (the generation worker sets it
 *  where Quality.concrete is on: src/gen/drainConc.ts cutDrains); none: all in the drains' own */
let drainCut: ((list: readonly Indexed<DrainLine>[]) => DrainCutter) | null = null;
export function setDrainCut(f: typeof drainCut): void { drainCut = f; }

/** the lines as the editor sends them to the workers; `cards`: the hedges get leaf cards (Quality.hedgeCards) */
export interface LinesData { drains: DrainLine[]; hedges: HedgeLine[]; cards?: boolean }

/** a line ready to cut: its points, how far along it each one is (m), and its box with the reach of its section */
export interface Indexed<T> { line: T; pts: readonly Pt[]; at: Float64Array; seed: number }

let drains: Indexed<DrainLine>[] = [];
let cards = false;
let hedges: Indexed<HedgeLine>[] = [];
/** by chunk key (ci * 4096 + cj): the drains and hedges that cross it */
const byChunk = new Map<number, { d: number[]; h: number[] }>();

/** a line's own number for the look of its pieces (the same in every chunk) */
export function seedOf(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function indexed<T extends { id: string; pts: [number, number][] }>(l: T): Indexed<T> {
  const at = new Float64Array(l.pts.length);
  for (let i = 1; i < l.pts.length; i++) at[i] = at[i - 1] + Math.hypot(l.pts[i][0] - l.pts[i - 1][0], l.pts[i][1] - l.pts[i - 1][1]);
  return { line: l, pts: l.pts, at, seed: seedOf(l.id) };
}

/** every chunk a line's centre line passes over (exactly: each chunk of a segment's box is tested against it) */
function chunksOf(pts: readonly Pt[], x0: number, y0: number, chunk: number, out: (key: number) => void): void {
  const seen = new Set<number>();
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
    const i0 = Math.floor((Math.min(ax, bx) - x0) / chunk), i1 = Math.floor((Math.max(ax, bx) - x0) / chunk);
    const j0 = Math.floor((Math.min(ay, by) - y0) / chunk), j1 = Math.floor((Math.max(ay, by) - y0) / chunk);
    for (let ci = Math.max(0, i0); ci <= i1; ci++) for (let cj = Math.max(0, j0); cj <= j1; cj++) {
      const key = ci * 4096 + cj;
      if (seen.has(key)) continue;
      const r = [x0 + ci * chunk, y0 + cj * chunk, x0 + (ci + 1) * chunk, y0 + (cj + 1) * chunk];
      if (clip(ax, ay, bx, by, r)) { seen.add(key); out(key); }
    }
  }
}

/** the grid setLines indexed by: the detail domain's south-west and the chunk size */
let grid = { x0: 0, y0: 0, chunk: 1 };

/** whether a point is within `r` m of an open drain's opening (src/gen/roads.ts: a road deck over one is drawn before
 *  the drains' stencil mask, which then never cuts it). A few drains a chunk at most: their segments are walked */
export function overDrain(x: number, y: number, r: number): boolean {
  const { x0, y0, chunk } = grid;
  const reach = r + 20;
  for (let ci = Math.floor((x - reach - x0) / chunk); ci <= Math.floor((x + reach - x0) / chunk); ci++) {
    for (let cj = Math.floor((y - reach - y0) / chunk); cj <= Math.floor((y + reach - y0) / chunk); cj++) {
      const c = byChunk.get(ci * 4096 + cj);
      if (!c) continue;
      for (const i of c.d) {
        const l = drains[i].line, p = drains[i].pts;
        if (l.kind === 'closed') continue;
        const lim = r + l.w / 2 + 0.6;
        for (let k = 0; k + 1 < p.length; k++) {
          const ax = p[k][0], ay = p[k][1], bx = p[k + 1][0] - ax, by = p[k + 1][1] - ay;
          const t = Math.min(1, Math.max(0, ((x - ax) * bx + (y - ay) * by) / (bx * bx + by * by || 1)));
          if (Math.hypot(x - ax - t * bx, y - ay - t * by) < lim) return true;
        }
      }
    }
  }
  return false;
}

/**
 * The floor of an open drain under (x, y) (null: none there, within its walls and their thickness), worked out as its
 * section is where it is nearest (src/gen/drains.ts section): `d` under its lower bank, or a storm drain in the
 * terrain's hollow `d` under its higher bank along it. A bridge's pier standing in one goes down to it (Kobina, 12 Nov
 * 2026: "hanging bridge pile cap").
 */
export function drainFloorAt(x: number, y: number, ground: (x: number, y: number) => number): number | null {
  const { x0, y0, chunk } = grid;
  const ci0 = Math.floor((x - x0) / chunk), cj0 = Math.floor((y - y0) / chunk);
  let best: number | null = null;
  const seen = new Set<number>();
  for (let ci = ci0 - 1; ci <= ci0 + 1; ci++) for (let cj = cj0 - 1; cj <= cj0 + 1; cj++) {
    const c = byChunk.get(ci * 4096 + cj);
    if (!c) continue;
    for (const i of c.d) {
      if (seen.has(i)) continue;
      seen.add(i);
      const D = drains[i], l = D.line, p = D.pts;
      if (l.kind === 'closed') continue;
      const L = D.at[D.at.length - 1] || 1;
      for (let k = 0; k + 1 < p.length; k++) {
        const ax = p[k][0], ay = p[k][1], bx = p[k + 1][0] - ax, by = p[k + 1][1] - ay, l2 = bx * bx + by * by || 1;
        const u = Math.min(1, Math.max(0, ((x - ax) * bx + (y - ay) * by) / l2));
        const px = ax + u * bx, py = ay + u * by, dist = Math.hypot(x - px, y - py);
        const f = (D.at[k] + u * Math.sqrt(l2)) / L, w = l.w1 ? l.w + (l.w1 - l.w) * f : l.w, a = Math.max(0.15, w / 2);
        if (dist > a + 0.35) continue;
        const sl = Math.sqrt(l2), nx = -by / sl, ny = bx / sl;
        const gl = ground(px + nx * a, py + ny * a), gr = ground(px - nx * a, py - ny * a), lo = Math.min(gl, gr), d = Math.max(0.1, l.d);
        let floor = lo - d;
        if (l.kind === 'storm') {
          let hi = Math.max(gl, gr), hollow = false;
          for (const s of [-16, -8, 0, 8, 16]) {
            const qx = px + (bx / sl) * s, qy = py + (by / sl) * s;
            if (ground(qx, qy) < lo - 1.0) hollow = true;
            if (s !== 0) hi = Math.max(hi, ground(qx + nx * a, qy + ny * a), ground(qx - nx * a, qy - ny * a));
          }
          if (hollow) floor = Math.min(hi - d, lo - 0.3);
        }
        if (best === null || floor < best) best = floor;
      }
    }
  }
  return best;
}

/** a drain in parts (DrainLine.gaps: Kobina, 6 Nov 2026), each part a drain of its own: walled where a gap begins and
 *  ends, a drain that narrows (w to w1) narrowing along the whole line as it would without the gaps */
export function partsOf(l: DrainLine): DrainLine[] {
  if (!l.gaps?.length) return [l];
  const runs = runsOf(l.pts.length, l.gaps).filter(([a, b]) => b > a), at = indexed(l).at, L = at[at.length - 1] || 1;
  const lerp = (a: number | undefined, b: number | undefined, t: number) => (a === undefined || b === undefined ? b : +(a + (b - a) * t).toFixed(3));
  return runs.map(([a, b], i) => {
    const part: DrainLine = { ...l, pts: l.pts.slice(a, b + 1) };
    delete part.gaps;
    if (l.w1 !== undefined) { part.w = lerp(l.w, l.w1, at[a] / L)!; part.w1 = lerp(l.w, l.w1, at[b] / L); }
    if (l.base1 !== undefined && l.base !== undefined) { part.base = lerp(l.base, l.base1, at[a] / L); part.base1 = lerp(l.base, l.base1, at[b] / L); }
    if (l.ends) part.ends = [i === 0 ? l.ends[0] : 'wall', i === runs.length - 1 ? l.ends[1] : 'wall'];
    return part;
  });
}

/** a hedge in parts (HedgeLine.gaps), each part a hedge of its own, its ends rounded off as a hedge's ends are */
function hedgeParts(l: HedgeLine): HedgeLine[] {
  if (!l.gaps?.length) return [l];
  return runsOf(l.pts.length, l.gaps).filter(([a, b]) => b > a).map(([a, b]) => { const part: HedgeLine = { ...l, pts: l.pts.slice(a, b + 1) }; delete part.gaps; return part; });
}

/** the lines as they now are (the drains and hedges of the world edits); `x0`, `y0`: the detail domain's south-west */
export function setLines(d: LinesData, x0: number, y0: number, chunk: number): void {
  grid = { x0, y0, chunk };
  drains = d.drains.filter((l) => !l.hidden && l.pts.length >= 2).flatMap(partsOf).map(indexed);
  cards = !!d.cards;
  hedges = d.hedges.filter((l) => !l.hidden && l.pts.length >= 2).flatMap(hedgeParts).map(indexed);
  byChunk.clear();
  const at = (key: number) => { let c = byChunk.get(key); if (!c) byChunk.set(key, (c = { d: [], h: [] })); return c; };
  // (a line is built by the chunks its centre line crosses, each the piece inside it)
  drains.forEach((l, i) => chunksOf(l.pts, x0, y0, chunk, (k) => at(k).d.push(i)));
  hedges.forEach((l, i) => chunksOf(l.pts, x0, y0, chunk, (k) => at(k).h.push(i)));
}

/** the drains and hedges of chunk (ci, cj), whose rectangle is `rect` (x0, y0, x1, y1, local m); null: none there */
export function buildLinesChunk(ci: number, cj: number, rect: readonly [number, number, number, number], terrain: TerrainSampler): LinesChunk | null {
  const c = byChunk.get(ci * 4096 + cj);
  if (!c) return null;
  const t0 = performance.now();
  // (the page sends only what its quality draws: Quality.drains, Quality.hedges)
  const list = c.d.map((i) => drains[i]), cutter = list.length && drainCut ? drainCut(list) : null;
  const d = list.length ? buildDrains(list, rect, terrain, cutter ? (b) => cutter.cut(b) : null) : null;
  const h = c.h.length ? buildHedges(c.h.map((i) => hedges[i]), rect, terrain, cards) : null;
  const conc = cutter?.conc() ?? null, cover = cutter?.cover() ?? null;
  if (!d?.mesh && !h && !conc && !cover) return null;
  return { drains: d?.mesh ?? null, mask: d?.mask ?? null, hedges: h, conc, cover, items: (d?.lines ?? 0) + (h ? c.h.length : 0) + (h?.cards?.count ?? 0), genMs: performance.now() - t0 };
}

/** the drains of chunk (ci, cj) alone (its collision: src/gen/collide.ts drawnPits); null: none there */
export function drainsChunk(ci: number, cj: number, rect: readonly [number, number, number, number], terrain: TerrainSampler): ReturnType<typeof buildDrains> | null {
  const c = byChunk.get(ci * 4096 + cj);
  return c?.d.length ? buildDrains(c.d.map((i) => drains[i]), rect, terrain) : null;
}

export function linesTransfer(l: LinesChunk | null | undefined): ArrayBufferLike[] {
  if (!l) return [];
  const out: ArrayBufferLike[] = [];
  if (l.drains) out.push(l.drains.positions.buffer, l.drains.uvs.buffer, l.drains.surf.buffer, l.drains.indices.buffer, l.drains.bounds.buffer);
  if (l.mask) out.push(l.mask.positions.buffer, l.mask.indices.buffer, l.mask.bounds.buffer);
  const k = l.conc, v = l.cover;
  if (k) out.push(k.positions.buffer, k.colors.buffer, k.lookA.buffer, k.lookB.buffer, k.lookC.buffer, k.heights.buffer, k.along.buffer, k.indices.buffer, k.bounds.buffer);
  if (v) out.push(v.positions.buffer, v.uvs.buffer, v.params.buffer, v.indices.buffer, v.bounds.buffer);
  if (l.hedges) out.push(l.hedges.positions.buffer, l.hedges.normals.buffer, l.hedges.uvs.buffer, l.hedges.attrs.buffer, l.hedges.indices.buffer, l.hedges.bounds.buffer);
  const c = l.hedges?.cards;
  if (c) out.push(c.centre.buffer, c.facing.buffer, c.prm.buffer, c.vary.buffer, c.bounds.buffer);
  return out;
}

// ------------------------------------------------------------------ cutting a line at a chunk's edges

/** a section of a line: where (local m), the way to its left (unit), how much wider a corner's section is than the
 *  line's (the mitre), and how far along the line (m); `end`: -1 the line's first point, 1 its last */
export interface Station { x: number; y: number; nx: number; ny: number; m: number; u: number; end: -1 | 0 | 1 }

/** the part t0..t1 of the segment p -> q inside the rectangle (Liang-Barsky); null: none */
function clip(px: number, py: number, qx: number, qy: number, r: readonly number[]): [number, number] | null {
  let t0 = 0, t1 = 1;
  const dx = qx - px, dy = qy - py;
  const edge = (p: number, q: number): boolean => {
    if (p === 0) return q >= 0;
    const t = q / p;
    if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; }
    return true;
  };
  if (!edge(-dx, px - r[0]) || !edge(dx, r[2] - px) || !edge(-dy, py - r[1]) || !edge(dy, r[3] - py)) return null;
  return t1 > t0 ? [t0, t1] : null;
}

/** the left of segment i, unit */
function leftOf(pts: readonly Pt[], i: number): [number, number] {
  const dx = pts[i + 1][0] - pts[i][0], dy = pts[i + 1][1] - pts[i][1], l = Math.hypot(dx, dy) || 1;
  return [-dy / l, dx / l];
}

/**
 * The runs of sections of a line inside `rect`: each run is a stretch of the line with no break, its sections at the
 * line's corners (mitred), where the rectangle cuts it, and between them where `split` asks (the distances along a
 * piece, in (0, len), at which it wants one: by spacing, or where the ground bends).
 */
export function runsIn(l: Indexed<{ pts: [number, number][] }>, rect: readonly number[], split: (x0: number, y0: number, x1: number, y1: number, len: number) => number[]): Station[][] {
  const { pts, at } = l, n = pts.length, runs: Station[][] = [];
  let run: Station[] | null = null;
  const corner = (i: number): [number, number, number] => {
    if (i === 0) { const [a, b] = leftOf(pts, 0); return [a, b, 1]; }
    if (i === n - 1) { const [a, b] = leftOf(pts, n - 2); return [a, b, 1]; }
    const [ax, ay] = leftOf(pts, i - 1), [bx, by] = leftOf(pts, i);
    let mx = ax + bx, my = ay + by;
    const ml = Math.hypot(mx, my);
    if (ml < 1e-6) return [ax, ay, 1];                     // (it doubles back: no mitre to speak of)
    mx /= ml; my /= ml;
    return [mx, my, 1 / Math.max(0.35, mx * ax + my * ay)];
  };
  for (let i = 0; i + 1 < n; i++) {
    const [px, py] = pts[i], [qx, qy] = pts[i + 1], len = at[i + 1] - at[i];
    if (len < 1e-6) continue;
    const c = clip(px, py, qx, qy, rect);
    if (!c) { run = null; continue; }
    const [t0, t1] = c, [lx, ly] = leftOf(pts, i);
    const st = (t: number): Station => {
      const x = px + (qx - px) * t, y = py + (qy - py) * t;
      if (t === 0) { const [a, b, m] = corner(i); return { x, y, nx: a, ny: b, m, u: at[i], end: i === 0 ? -1 : 0 }; }
      if (t === 1) { const [a, b, m] = corner(i + 1); return { x, y, nx: a, ny: b, m, u: at[i + 1], end: i + 1 === n - 1 ? 1 : 0 }; }
      return { x, y, nx: lx, ny: ly, m: 1, u: at[i] + len * t, end: 0 };
    };
    // a run goes on through a corner; it breaks where the rectangle cut the line
    if (!run || t0 > 0) { run = []; runs.push(run); run.push(st(t0)); }
    const ax = px + (qx - px) * t0, ay = py + (qy - py) * t0, bx = px + (qx - px) * t1, by = py + (qy - py) * t1;
    const pl = len * (t1 - t0);
    for (const s of split(ax, ay, bx, by, pl)) if (s > 1e-3 && s < pl - 1e-3) run.push(st(t0 + (s / pl) * (t1 - t0)));
    run.push(st(t1));
    if (t1 < 1) run = null;
  }
  return runs.filter((r) => r.length >= 2);
}

/** distances along a piece to put sections at: every `every` m, and where the ground under it bends by more than
 *  `tol` m from a straight line, every `fine` m (a piece of ground that is straight, as most of Accra is, gets the few) */
export function groundSplit(terrain: TerrainSampler, every: number, fine: number, tol: number) {
  return (x0: number, y0: number, x1: number, y1: number, len: number): number[] => {
    const out: number[] = [], pieces = Math.max(1, Math.ceil(len / every));
    for (let p = 0; p < pieces; p++) {
      const s0 = (len * p) / pieces, s1 = (len * (p + 1)) / pieces, at = (s: number) => [x0 + ((x1 - x0) * s) / len, y0 + ((y1 - y0) * s) / len];
      if (p > 0) out.push(s0);
      const [ax, ay] = at(s0), [bx, by] = at(s1), ga = terrain.heightAt(ax, ay), gb = terrain.heightAt(bx, by);
      let straight = true;
      for (const f of [0.25, 0.5, 0.75]) {
        const [x, y] = at(s0 + (s1 - s0) * f);
        if (Math.abs(terrain.heightAt(x, y) - (ga + (gb - ga) * f)) > tol) { straight = false; break; }
      }
      if (!straight) { const k = Math.max(1, Math.ceil((s1 - s0) / fine)); for (let j = 1; j < k; j++) out.push(s0 + ((s1 - s0) * j) / k); }
    }
    return out;
  };
}

// ------------------------------------------------------------------ growable buffers
export class Grow<T extends Float32Array | Uint8Array | Int8Array> {
  n = 0;
  constructor(public a: T, private readonly make: (n: number) => T) {}
  push(...v: number[]): void {
    if (this.n + v.length > this.a.length) { const b = this.make(this.a.length * 2); b.set(this.a); this.a = b; }
    for (const x of v) this.a[this.n++] = x;
  }
  out(): T { return this.a.slice(0, this.n) as T; }
}
export const f32 = (): Grow<Float32Array> => new Grow(new Float32Array(4096), (n) => new Float32Array(n));
export const u8 = (): Grow<Uint8Array> => new Grow(new Uint8Array(4096), (n) => new Uint8Array(n));
export const i8 = (): Grow<Int8Array> => new Grow(new Int8Array(4096), (n) => new Int8Array(n));

/** the bounds of positions (x, y, z), as the streamer takes them */
export function boundsOf(p: Float32Array): Float32Array {
  const b = new Float32Array([Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]);
  for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) { if (p[i + k] < b[k]) b[k] = p[i + k]; if (p[i + k] > b[k + 3]) b[k + 3] = p[i + k]; }
  return b;
}
