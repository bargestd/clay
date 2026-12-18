// The city's grass as patches, for the editor's picking (Kobina, 9 Nov 2026: "making grass patches (areas) selectable and
// customisable individually / independently"; "a lot of these disjoint patches should be merged, cos there's no space
// between them"): the pipeline's grasspatches stage (public/data/v1/ground/grass_patches.bin, gzipped), each patch a
// stretch of one kind of ground that touches itself, cut only by roads, as runs of 10 m cells. Read the first time the
// editor asks (a click on grass, or the Grass rows), never by the game. A coarse grid of the patches' boxes finds the
// patch under a cell in a few lookups.
import * as THREE from 'three';
import { host } from './host';
import { LANDMARKS } from '../hero/landmarks.gen';
import { flat, f32, freeing, idx32, turfReady, turfRs, u8 } from './turfWasm';

void turfReady();

export interface PatchIndex {
  /** the class grid: cells east and south, its west and north edges (local m), the cell (m) */
  w: number; h: number; x0: number; y1: number; cell: number;
  /** patches and their runs; `tag` tells this file's numbering from another's (a picked patch's row id: its counts and
   *  the file's checksum) */
  n: number; tag: string;
  kind: Uint8Array; box: Uint16Array; area: Uint32Array; start: Uint32Array; runs: Uint16Array;
  /** the patches whose box is over each bucket of BUCKET x BUCKET cells (CSR: where each bucket's begin, the list),
   *  made the first time the TypeScript asks (`?turf=ts`) */
  bw: number; bStart?: Uint32Array; bList?: Uint32Array;
  /** the same in wasm (wasm/accra-turf Patches), made the first time asked */
  rs?: import('../wasm/turf/accra_turf.js').Patches;
}

const BUCKET = 64;
let index: PatchIndex | null = null;
let loading: Promise<PatchIndex | null> | null = null;

async function gunzip(buf: ArrayBuffer): Promise<ArrayBuffer> {
  const b = new Uint8Array(buf);
  if (b[0] !== 0x1f || b[1] !== 0x8b) return buf;
  return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

/** the gzip trailer's checksum of the contents (0 for a file not gzipped): the patches' numbering changes whenever the
 *  file does (a delete cleared, one undone put back), and the counts alone can come back the same */
function sumOf(buf: ArrayBuffer): number {
  const b = new Uint8Array(buf);
  return b.length > 18 && b[0] === 0x1f && b[1] === 0x8b ? new DataView(buf).getUint32(b.length - 8, true) : 0;
}

function parse(buf: ArrayBuffer, sum = 0): PatchIndex {
  const head = new Uint32Array(buf, 0, 8);
  if (head[0] !== 0x31505247) throw new Error('grass patches: not a patch file');
  const [, w, h, n, nr] = head;
  const x0 = new Int32Array(buf, 20, 1)[0], y1 = new Int32Array(buf, 24, 1)[0], cell = head[7];
  let o = 32;
  const kind = new Uint8Array(buf, o, n); o += Math.ceil(n / 4) * 4;
  const box = new Uint16Array(buf, o, n * 4); o += n * 8;
  const area = new Uint32Array(buf, o, n); o += n * 4;
  const start = new Uint32Array(buf, o, n + 1); o += (n + 1) * 4;
  const runs = new Uint16Array(buf, o, nr * 3);
  return { w, h, x0, y1, cell, n, tag: `${n.toString(36)}${nr.toString(36)}.${sum.toString(36)}`, kind, box, area, start, runs, bw: Math.ceil(w / BUCKET) };
}

/** (the TypeScript, `?turf=ts`) the buckets each patch's box is over, counted, then listed */
export function bucketsTs(ix: PatchIndex): { bStart: Uint32Array; bList: Uint32Array } {
  const { w, h, n, box } = ix;
  const bw = Math.ceil(w / BUCKET), bh = Math.ceil(h / BUCKET);
  const count = new Uint32Array(bw * bh + 1);
  const each = (k: number, f: (b: number) => void) => {
    for (let by = box[k * 4 + 1] >> 6; by <= box[k * 4 + 3] >> 6; by++) for (let bx = box[k * 4] >> 6; bx <= box[k * 4 + 2] >> 6; bx++) f(by * bw + bx);
  };
  for (let k = 0; k < n; k++) each(k, (b) => { count[b + 1]++; });
  for (let b = 0; b < bw * bh; b++) count[b + 1] += count[b];
  const bList = new Uint32Array(count[bw * bh]), fill = count.slice(0, bw * bh);
  for (let k = 0; k < n; k++) each(k, (b) => { bList[fill[b]++] = k; });
  return { bStart: count, bList };
}

/** the patches, once loaded (null until then: the first call starts loading them) */
export function patchIndex(): PatchIndex | null {
  if (!index && !loading) {
    loading = fetch(`${host().dataRoot}/ground/grass_patches.bin`, { cache: 'no-cache' })
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${r.status}`))))
      .then(async (buf) => parse(await gunzip(buf), sumOf(buf)))
      .then((ix) => (index = ix))
      .catch((e: unknown) => { console.warn('grass patches', e); return null; });
  }
  return index;
}
export const patchesLoaded = (): Promise<PatchIndex | null> => { patchIndex(); return loading ?? Promise.resolve(index); };
/** the patches read again at the next ask (the file was written again: grass areas deleted and cleared from it) */
export function forgetPatches(): void { index = null; loading = null; }

/** the cells of the class grid whose middles are inside `ring` (local m), as runs (row, first, past the last) */
export function ringRuns(ring: readonly (readonly [number, number])[], w: number, h: number, x0: number, y1: number, cell: number): Uint16Array {
  const T = turfRs();
  return T ? T.ring_runs(flat(ring), w, h, x0, y1, cell) : ringRunsTs(ring, w, h, x0, y1, cell);
}
/** (the TypeScript, `?turf=ts`) */
export function ringRunsTs(ring: readonly (readonly [number, number])[], w: number, h: number, x0: number, y1: number, cell: number): Uint16Array {
  const out: number[] = [];
  if (ring.length < 3) return new Uint16Array(0);
  let ya = Infinity, yb = -Infinity;
  for (const [, y] of ring) { ya = Math.min(ya, y); yb = Math.max(yb, y); }
  const j0 = Math.max(0, Math.floor((y1 - yb) / cell)), j1 = Math.min(h - 1, Math.ceil((y1 - ya) / cell));
  const xs: number[] = [];
  for (let j = j0; j <= j1; j++) {
    const y = y1 - (j + 0.5) * cell;
    xs.length = 0;
    for (let a = 0, b = ring.length - 1; a < ring.length; b = a++) {
      const [ax, ay] = ring[a], [bx, by] = ring[b];
      if ((ay > y) !== (by > y)) xs.push(ax + ((y - ay) / (by - ay)) * (bx - ax));
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const i0 = Math.max(0, Math.ceil((xs[k] - x0) / cell - 0.5)), i1 = Math.min(w - 1, Math.floor((xs[k + 1] - x0) / cell - 0.5));
      if (i1 >= i0) out.push(j, i0, i1 + 1);
    }
  }
  return new Uint16Array(out);
}

/** a patch's runs (row, first, past the last), in row order */
export function patchRuns(ix: PatchIndex, k: number): Uint16Array {
  return ix.runs.subarray(ix.start[k] * 3, ix.start[k + 1] * 3);
}

/** the patch over cell (i, j) of the class grid (-1: none) */
export function patchAt(ix: PatchIndex, i: number, j: number): number {
  const T = turfRs();
  if (!T) return patchAtTs(ix, i, j);
  ix.rs ??= new T.Patches(ix.w, ix.h, ix.box, ix.start, ix.runs);
  return ix.rs.at(i, j);
}
/** (the TypeScript, `?turf=ts`) */
export function patchAtTs(ix: PatchIndex, i: number, j: number): number {
  if (i < 0 || j < 0 || i >= ix.w || j >= ix.h) return -1;
  if (!ix.bStart) Object.assign(ix, bucketsTs(ix));
  const bStart = ix.bStart!, bList = ix.bList!;
  const b = (j >> 6) * ix.bw + (i >> 6);
  for (let q = bStart[b]; q < bStart[b + 1]; q++) {
    const k = bList[q], o = k * 4;
    if (i < ix.box[o] || i > ix.box[o + 2] || j < ix.box[o + 1] || j > ix.box[o + 3]) continue;
    const r = ix.runs, e = ix.start[k + 1];
    let lo = ix.start[k], hi = e;
    while (lo < hi) { const m = (lo + hi) >> 1; if (r[m * 3] < j) lo = m + 1; else hi = m; }
    for (let s = lo; s < e && r[s * 3] === j; s++) if (i >= r[s * 3 + 1] && i < r[s * 3 + 2]) return k;
  }
  return -1;
}

/** the nearest point of each line to (cx, cy): for each its distance, its side (1: left of the line's way, -1: right)
 *  and the segment, three numbers a line. (TypeScript: in Rust it lost, 0.093 against 0.082 ms, the lines handed over
 *  again after each edit costing more than the loop, and a delete is an edit; 17 Dec, turfcheck) */
export function nearestOnLines(lines: readonly (readonly (readonly [number, number])[])[], cx: number, cy: number): Float64Array {
  const out = new Float64Array(lines.length * 3);
  lines.forEach((line, q) => {
    let best = Infinity, side = 1, seg = 0;
    for (let i = 0; i + 1 < line.length; i++) {
      const [ax, ay] = line[i], [bx, by] = line[i + 1], dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((cx - ax) * dx + (cy - ay) * dy) / L2)), d = Math.hypot(ax + t * dx - cx, ay + t * dy - cy);
      if (d < best) { best = d; seg = i; side = dx * (cy - ay) - dy * (cx - ax) >= 0 ? 1 : -1; }
    }
    out[q * 3] = best; out[q * 3 + 1] = side; out[q * 3 + 2] = seg;
  });
  return out;
}

/** Most nodes a patch's outline is given (a larger patch is simplified harder), and the least it is simplified by (m) */
const MAX_NODES = 300;
const MIN_TOL = 3;

/** A patch's outline from its cells: the edges between its cells and others traced into loops (rows north to south,
 *  the class grid's corners), the loop round its largest stretch kept (its holes and the scraps it took in are not
 *  outlined: inside the outline its ground decides where grass grows), simplified (Douglas-Peucker, by its size: a
 *  hectare to about 4 m, a forest to some tens of metres) to at most MAX_NODES nodes. Local m, east and north,
 *  anticlockwise. */
export function patchRing(runs: Uint16Array, x0: number, y1: number, cell: number, o: { minTol?: number; at?: [number, number] } = {}): [number, number][] {
  const T = turfRs();
  if (!T) return patchRingTs(runs, x0, y1, cell, o);
  const f = T.patch_ring(runs, x0, y1, cell, o.minTol ?? NaN, o.at ? new Float64Array(o.at) : new Float64Array(0)), out: [number, number][] = [];
  for (let i = 0; i + 1 < f.length; i += 2) out.push([f[i], f[i + 1]]);
  return out;
}
/** (the TypeScript, `?turf=ts`) */
export function patchRingTs(runs: Uint16Array, x0: number, y1: number, cell: number, o: { minTol?: number; at?: [number, number] } = {}): [number, number][] {
  const n = runs.length / 3;
  const rows = new Map<number, [number, number][]>();
  for (let s = 0; s < n; s++) {
    const j = runs[s * 3];
    let l = rows.get(j);
    if (!l) rows.set(j, (l = []));
    l.push([runs[s * 3 + 1], runs[s * 3 + 2]]);
  }
  // the boundary's edges between corners (i, j), anticlockwise round the cells (east, north): a run's west side going
  // south, its east side going north, its north side going west and its south side going east where the row beyond has
  // none of it
  const W = 65536, key = (i: number, j: number) => j * W + i;
  const from = new Map<number, number[]>();
  const ends: number[] = [];
  const edge = (i0: number, j0: number, i1: number, j1: number) => {
    const k = key(i0, j0);
    let l = from.get(k);
    if (!l) from.set(k, (l = []));
    l.push(ends.length);
    ends.push(key(i1, j1));
  };
  const minus = (a: number, b: number, other: [number, number][] | undefined, f: (a: number, b: number) => void) => {
    let x = a;
    for (const [c, d] of other ?? []) {
      if (d <= x || c >= b) continue;
      if (c > x) f(x, c);
      x = Math.max(x, d);
    }
    if (x < b) f(x, b);
  };
  for (const [j, l] of rows) for (const [a, b] of l) {
    edge(a, j, a, j + 1);
    edge(b, j + 1, b, j);
    minus(a, b, rows.get(j - 1), (c, d) => edge(d, j, c, j));
    minus(a, b, rows.get(j + 1), (c, d) => edge(c, j + 1, d, j + 1));
  }
  // the loops (at a corner two cells share diagonally either way on is taken: a loop may touch itself there); the
  // largest, or the largest round `at`
  const used = new Uint8Array(ends.length);
  let best: [number, number][] = [], bestA = 0, round: [number, number][] | null = null, roundA = 0;
  for (const [k0, l0] of from) for (const e0 of l0) {
    if (used[e0]) continue;
    const loop: [number, number][] = [];
    let e = e0, k = k0;
    for (let guard = 0; guard <= ends.length; guard++) {
      used[e] = 1;
      loop.push([x0 + (k % W) * cell, y1 - Math.floor(k / W) * cell]);
      k = ends[e];
      const next = from.get(k)?.find((x) => !used[x]);
      if (next === undefined) break;
      e = next;
    }
    let a = 0;
    for (let i = 0, p = loop.length - 1; i < loop.length; p = i++) a += (loop[p][0] - loop[i][0]) * (loop[p][1] + loop[i][1]);
    a /= 2;
    if (a > bestA) { bestA = a; best = loop; }
    if (o.at && a > roundA && holds(loop, o.at[0], o.at[1])) { roundA = a; round = loop; }
  }
  if (round) { best = round; bestA = roundA; }
  if (best.length < 3) return best;
  // the cells' steps cut off (the midpoints of its edges, twice: a step of 10 m becomes a slope), then simplified,
  // harder for a larger patch, until it has few enough nodes
  const smooth = cutCorners(cutCorners(best));
  let tol = Math.max(o.minTol ?? MIN_TOL, Math.sqrt(bestA) / 100), out = simplify(smooth, tol);
  while (out.length > MAX_NODES) { tol *= 1.5; out = simplify(smooth, tol); }
  return out.map(([x, y]) => [+x.toFixed(2), +y.toFixed(2)] as [number, number]);
}

/** whether a ring holds (x, y) */
function holds(q: readonly [number, number][], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = q.length - 1; i < q.length; j = i++) {
    const [xi, yi] = q[i], [xj, yj] = q[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** a closed ring with its corners cut: the midpoints of its edges (a staircase becomes a slope) */
function cutCorners(q: [number, number][]): [number, number][] {
  return q.map(([x, y], i) => { const [nx, ny] = q[(i + 1) % q.length]; return [(x + nx) / 2, (y + ny) / 2] as [number, number]; });
}

/** a closed ring simplified (Douglas-Peucker from its two points furthest apart) */
function simplify(q: [number, number][], tol: number): [number, number][] {
  if (q.length <= 4) return q;
  let a = 0, b = 0, far = -1;
  for (let i = 0; i < q.length; i++) { const d = (q[i][0] - q[0][0]) ** 2 + (q[i][1] - q[0][1]) ** 2; if (d > far) { far = d; b = i; } }
  const keep = new Uint8Array(q.length);
  keep[a] = keep[b] = 1;
  const dp = (i: number, j: number) => {
    // (the points from i to j round the ring, j after i)
    const n = (j - i + q.length) % q.length;
    if (n < 2) return;
    const [ax, ay] = q[i], [bx, by] = q[j], ex = bx - ax, ey = by - ay, l = Math.hypot(ex, ey) || 1e-9;
    let worst = -1, w = -1;
    for (let s = 1; s < n; s++) {
      const k = (i + s) % q.length, d = Math.abs((q[k][0] - ax) * ey - (q[k][1] - ay) * ex) / l;
      if (d > worst) { worst = d; w = k; }
    }
    if (worst > tol) { keep[w] = 1; dp(i, w); dp(w, j); }
  };
  dp(a, b);
  dp(b, a);
  return q.filter((_p, i) => keep[i]);
}

/** The grass of the roads or a hand-built site under (x, y) (local m) as a patch's outline (Kobina, 9 Nov 2026: "for
 *  median grass the shape no longer shows"): the triangles marked as grass (a road's grass layer, 11: a median, an island,
 *  a verge; a site's made ground's grass finish, 13: a cutting's bank) in the road and site meshes round it, the one
 *  under the point and every one joined to it by a corner (across the meshes' seams), their outer edges traced into a
 *  loop and simplified (to 0.2 m, at most MAX_NODES nodes). Null: no such grass there. A click's work, never a frame's. */
export function turfRingAt(x: number, y: number): TurfPick | null {
  const T = turfRs();
  if (!T) return turfRingAtTs(x, y);
  const wx = x, wz = -y, REACH = 1500, t = new T.Turf(), road: boolean[] = [];
  const sph = new THREE.Sphere();
  try {
    host().scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || !m.geometry) return;
      const isRoad = m.name.startsWith('roads_') || m.parent?.name === 'drawn_roads', site = m.name.startsWith('landmark_');
      if (!isRoad && !site) return;
      const g = m.geometry, mark = g.getAttribute(isRoad ? 'aLayer' : 'aCol') as THREE.BufferAttribute | undefined, pos = g.getAttribute('position');
      if (!mark || !pos || !mark.array.length) return;
      if (!g.boundingSphere) g.computeBoundingSphere();
      sph.copy(g.boundingSphere!).applyMatrix4(m.matrixWorld);
      if (Math.hypot(sph.center.x - wx, sph.center.z - wz) > sph.radius + REACH) return;
      t.add(f32(pos.array), idx32(g.index?.array), u8(mark.array), isRoad ? 1 : 4, isRoad ? 0 : 3, isRoad ? 11 : 13, !isRoad,
        new Float64Array(m.matrixWorld.elements), road.length, wx, wz);
      road.push(isRoad);
    });
    const s = t.seed_src();
    if (s < 0) return null;
    const runs = t.runs(60000);
    if (!runs.length) return null;
    const [gx0, gz0, cell] = t.grid();
    const ring = patchRing(runs, gx0, -gz0, cell, { minTol: 0.3, at: [x, y] });
    if (ring.length < 3) return null;
    const surf = t.surface();
    const heightAt = (px: number, py: number) => { const h = surf.height_at(px, py); return Number.isNaN(h) ? null : h; };
    freeing?.register(heightAt, surf);
    return { ring, kind: road[s] ? 4 : 5, heightAt };
  } finally {
    t.free();
  }
}
type TurfPick = { ring: [number, number][]; kind: number; heightAt: (x: number, y: number) => number | null };
/** (the TypeScript, `?turf=ts`) */
export function turfRingAtTs(x: number, y: number): TurfPick | null {
  const wx = x, wz = -y, REACH = 1500;
  const tri: number[] = [];   // a triangle's three corners' world x and z
  const triY: number[] = [];  // and their heights
  let seed = -1, kind = 4;
  const sph = new THREE.Sphere();
  const inTri = (px: number, pz: number, t: number) => {
    const [ax, az, bx, bz, cx, cz] = tri.slice(t * 6, t * 6 + 6);
    const d1 = (px - bx) * (az - bz) - (ax - bx) * (pz - bz), d2 = (px - cx) * (bz - cz) - (bx - cx) * (pz - cz), d3 = (px - ax) * (cz - az) - (cx - ax) * (pz - az);
    return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
  };
  host().scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.geometry) return;
    const road = m.name.startsWith('roads_') || m.parent?.name === 'drawn_roads', site = m.name.startsWith('landmark_');
    if (!road && !site) return;
    const g = m.geometry, mark = g.getAttribute(road ? 'aLayer' : 'aCol') as THREE.BufferAttribute | undefined, pos = g.getAttribute('position');
    if (!mark || !pos || !mark.array.length) return;
    if (!g.boundingSphere) g.computeBoundingSphere();
    sph.copy(g.boundingSphere!).applyMatrix4(m.matrixWorld);
    if (Math.hypot(sph.center.x - wx, sph.center.z - wz) > sph.radius + REACH) return;
    const a = mark.array, e = m.matrixWorld.elements, p = pos.array, idx = g.index?.array, n = idx ? idx.length : pos.count;
    const grass = road ? (v: number) => a[v] === 11 : (v: number) => { let f = a[v * 4 + 3]; if (f >= 128) f -= 128; return f === 13; };
    for (let t = 0; t + 2 < n; t += 3) {
      const v0 = idx ? idx[t] : t, v1 = idx ? idx[t + 1] : t + 1, v2 = idx ? idx[t + 2] : t + 2;
      if (!grass(v0) || !grass(v1) || !grass(v2)) continue;
      for (const v of [v0, v1, v2]) {
        const lx = p[v * 3], ly = p[v * 3 + 1], lz = p[v * 3 + 2];
        tri.push(e[0] * lx + e[4] * ly + e[8] * lz + e[12], e[2] * lx + e[6] * ly + e[10] * lz + e[14]);
        triY.push(e[1] * lx + e[5] * ly + e[9] * lz + e[13]);
      }
      if (seed < 0 && inTri(wx, wz, tri.length / 6 - 1)) { seed = tri.length / 6 - 1; kind = road ? 4 : 5; }
    }
  });
  if (seed < 0) return null;
  // the triangles joined to it by a corner (2 cm)
  const key = (t: number, k: number) => `${Math.round(tri[t * 6 + k * 2] * 50)},${Math.round(tri[t * 6 + k * 2 + 1] * 50)}`;
  const at = new Map<string, number[]>();
  for (let t = 0; t < tri.length / 6; t++) for (let k = 0; k < 3; k++) { const kk = key(t, k); let l = at.get(kk); if (!l) at.set(kk, (l = [])); l.push(t); }
  const inIt = new Set<number>([seed]), todo = [seed];
  while (todo.length && inIt.size < 60000) {
    const t = todo.pop()!;
    for (let k = 0; k < 3; k++) for (const o of at.get(key(t, k)) ?? []) if (!inIt.has(o)) { inIt.add(o); todo.push(o); }
  }
  // its triangles laid on a grid (a quarter of a metre, coarser for a large one) and the grid's edge traced, as the
  // ground's patches are: the road meshes' edges meet in T-junctions, and their triangles' outer edges are not a loop
  let xa = Infinity, za = Infinity, xb = -Infinity, zb = -Infinity;
  for (const t of inIt) for (let k = 0; k < 3; k++) { const px = tri[t * 6 + k * 2], pz = tri[t * 6 + k * 2 + 1]; xa = Math.min(xa, px); xb = Math.max(xb, px); za = Math.min(za, pz); zb = Math.max(zb, pz); }
  const cell = Math.max(0.25, Math.max(xb - xa, zb - za) / 4000), gx0 = xa - cell, gz0 = za - cell;
  const W = Math.ceil((xb - xa) / cell) + 3, H = Math.ceil((zb - za) / cell) + 3, grid = new Uint8Array(W * H);
  for (const t of inIt) {
    const q = [0, 1, 2].map((k) => [(tri[t * 6 + k * 2] - gx0) / cell, (tri[t * 6 + k * 2 + 1] - gz0) / cell]);
    const r0 = Math.max(0, Math.floor(Math.min(q[0][1], q[1][1], q[2][1]))), r1 = Math.min(H - 1, Math.ceil(Math.max(q[0][1], q[1][1], q[2][1])));
    for (let r = r0; r <= r1; r++) {
      const cz = r + 0.5;
      let lo = Infinity, hi = -Infinity;
      for (let k = 0; k < 3; k++) {
        const [ax, az] = q[k], [bx, bz] = q[(k + 1) % 3];
        if ((az > cz) !== (bz > cz)) { const ix = ax + ((cz - az) / (bz - az)) * (bx - ax); lo = Math.min(lo, ix); hi = Math.max(hi, ix); }
      }
      if (hi < lo) continue;
      for (let c = Math.max(0, Math.ceil(lo - 0.5)); c <= Math.min(W - 1, Math.floor(hi - 0.5)); c++) grid[r * W + c] = 1;
    }
  }
  // (the grid's rows as runs, north to south: grid row r is world z gz0 + r cell, north is smaller z)
  const runs: number[] = [];
  for (let r = 0; r < H; r++) {
    let c = 0;
    while (c < W) {
      if (!grid[r * W + c]) { c++; continue; }
      const c0 = c;
      while (c < W && grid[r * W + c]) c++;
      runs.push(r, c0, c);
    }
  }
  if (!runs.length) return null;
  const ring = patchRing(Uint16Array.from(runs), gx0, -gz0, cell, { minTol: 0.3, at: [x, y] });
  return ring.length >= 3 ? { ring, kind, heightAt: surfaceOf(tri, triY, inIt) } : null;
}

/** the height of the grass's own surface under a point (null: off it), from its triangles (a bridge's slope, a cutting's
 *  bank stand above the ground: its outline is drawn on them, not on the ground; Kobina, 12 Nov 2026, "the shape gizmo
 *  doesn't sit along the edge of the grass but rather on the ground"): the triangles in a 2 m grid, the one under the
 *  point found, its height by its corners' (off them all, the nearest corner's within a metre) */
function surfaceOf(tri: readonly number[], triY: readonly number[], set: ReadonlySet<number>): (x: number, y: number) => number | null {
  const C = 2, cells = new Map<number, number[]>();
  const key = (i: number, j: number) => (i + 32768) * 65536 + (j + 32768);
  const P = new Float64Array(set.size * 6), Y = new Float64Array(set.size * 3);
  let n = 0;
  for (const t of set) {
    for (let k = 0; k < 6; k++) P[n * 6 + k] = tri[t * 6 + k];
    for (let k = 0; k < 3; k++) Y[n * 3 + k] = triY[t * 3 + k];
    const xs = [P[n * 6], P[n * 6 + 2], P[n * 6 + 4]], zs = [P[n * 6 + 1], P[n * 6 + 3], P[n * 6 + 5]];
    for (let i = Math.floor(Math.min(...xs) / C); i <= Math.floor(Math.max(...xs) / C); i++) {
      for (let j = Math.floor(Math.min(...zs) / C); j <= Math.floor(Math.max(...zs) / C); j++) {
        const kk = key(i, j);
        let l = cells.get(kk);
        if (!l) cells.set(kk, (l = []));
        l.push(n);
      }
    }
    n++;
  }
  // (a point of the outline traced round the triangles may lie a little outside them: the triangle it is least outside
  // of, its plane carried on that far)
  return (x: number, y: number) => {
    const px = x, pz = -y;
    let best = -Infinity, bestY: number | null = null;
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      for (const t of cells.get(key(Math.floor(px / C) + di, Math.floor(pz / C) + dj)) ?? []) {
        const ax = P[t * 6], az = P[t * 6 + 1], bx = P[t * 6 + 2], bz = P[t * 6 + 3], cx = P[t * 6 + 4], cz = P[t * 6 + 5];
        const det = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
        if (Math.abs(det) <= 1e-12) continue;
        const u = ((bz - cz) * (px - cx) + (cx - bx) * (pz - cz)) / det, v = ((cz - az) * (px - cx) + (ax - cx) * (pz - cz)) / det, w = 1 - u - v;
        const m = Math.min(u, v, w);
        if (m >= -1e-4) return u * Y[t * 3] + v * Y[t * 3 + 1] + w * Y[t * 3 + 2];
        if (m > best) { best = m; bestY = u * Y[t * 3] + v * Y[t * 3 + 1] + w * Y[t * 3 + 2]; }
      }
    }
    return best > -0.35 ? bestY : null;
  };
}

/** how full of grass the ground of a patch's cells is, as All grass grows it (0..1: the classes' "grows on" weights over
 *  its cells, a few thousand of them at most) */
export function patchFill(runs: Uint16Array, x0: number, y1: number, cell: number, weights: readonly number[]): number {
  const T = turfRs(), G = T ? host().groundClassGrid() : null;
  if (!T || !G) return patchFillTs(runs, x0, y1, cell, weights);
  // (the class grid's cells under the patch's box, a cell spare each side, copied a row at a time; a patch of fewer
  //  than 500 cells in TypeScript, which is faster there: 0.13 against 0.93 us at 10 cells, 3.7 against 3.0 at 1000)
  let ra = Infinity, rb = -Infinity, ca = Infinity, cb = -Infinity, cells = 0;
  for (let s = 0; s < runs.length; s += 3) { ra = Math.min(ra, runs[s]); rb = Math.max(rb, runs[s]); ca = Math.min(ca, runs[s + 1]); cb = Math.max(cb, runs[s + 2]); cells += runs[s + 2] - runs[s + 1]; }
  if (cells < 500) return patchFillTs(runs, x0, y1, cell, weights);
  const ja = Math.max(0, Math.floor((G.y1 - (y1 - (ra + 0.5) * cell)) / 10) - 1), jb = Math.min(G.h - 1, Math.floor((G.y1 - (y1 - (rb + 0.5) * cell)) / 10) + 1);
  const ia = Math.max(0, Math.floor((x0 + (ca + 0.5) * cell - G.x0) / 10) - 1), ib = Math.min(G.w - 1, Math.floor((x0 + (cb - 0.5) * cell - G.x0) / 10) + 1);
  const rw = Math.max(0, ib - ia + 1), rect = new Uint8Array(rw * Math.max(0, jb - ja + 1));
  if (rw) for (let j = ja; j <= jb; j++) rect.set(G.classes.subarray(j * G.w + ia, j * G.w + ib + 1), (j - ja) * rw);
  return T.patch_fill(runs, x0, y1, cell, new Float64Array(16).map((_v, i) => weights[i] ?? 0), rect, ia, ja, rw, G.w, G.h, G.x0, G.y1);
}
/** (the TypeScript, `?turf=ts`) */
export function patchFillTs(runs: Uint16Array, x0: number, y1: number, cell: number, weights: readonly number[]): number {
  const n = runs.length / 3;
  let cells = 0;
  for (let s = 0; s < n; s++) cells += runs[s * 3 + 2] - runs[s * 3 + 1];
  const step = Math.max(1, Math.floor(cells / 3000));
  let sum = 0, k = 0, c = 0;
  for (let s = 0; s < n; s++) for (let i = runs[s * 3 + 1]; i < runs[s * 3 + 2]; i++, c++) {
    if (c % step) continue;
    const cls = host().groundClassAt(x0 + (i + 0.5) * cell, y1 - (runs[s * 3] + 0.5) * cell);
    sum += cls === null ? 0 : weights[cls & 15] ?? 0;
    k++;
  }
  return k ? +(sum / k).toFixed(3) : 0;
}

/** A hand-built site's grass under an area deleted in the editor (Kobina, 17 Dec 2026: bare earth, "apply on site
 *  rebuild"): a point on each stretch of it (the turf finish, 13, in the site's model; stretches joined by a corner)
 *  whose middle is inside `ring` (local m), by site, in the site's own coordinates as its Blender script has them (east
 *  and north of its anchor, up from its ground level), then where it is in the city (x, y): what blender/lib/accra.py
 *  bare_grass lays in bare earth of the ground beside it when the site is built again. A click's work, never a frame's. */
export function siteTurfSeeds(ring: readonly (readonly [number, number])[]): Map<string, number[][]> {
  const T = turfRs();
  if (!T) return siteTurfSeedsTs(ring);
  const out = new Map<string, number[][]>();
  if (ring.length < 3) return out;
  const fr = flat(ring);
  host().scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.name.startsWith('landmark_') || m.name.endsWith('_inst') || (m as THREE.InstancedMesh).isInstancedMesh) return;
    const lid = m.name.slice('landmark_'.length), entry = LANDMARKS.find((l) => l.id === lid);
    const g = m.geometry, col = g.getAttribute('aCol') as THREE.BufferAttribute | undefined, pos = g.getAttribute('position');
    if (!entry || !col || !pos) return;
    const c = T.site_seeds(f32(pos.array), idx32(g.index?.array), u8(col.array), new Float64Array(m.matrixWorld.elements), fr);
    if (!c.length) return;
    const [ax, ay] = entry.anchor, g0 = host().terrain.heightAt(ax + (entry.ground?.[0] ?? 0), ay + (entry.ground?.[1] ?? 0));
    const pts = out.get(lid) ?? [];
    for (let k = 0; k < c.length; k += 3) {
      const gx = c[k], gy = c[k + 1], gz = c[k + 2];
      pts.push([+(gx - ax).toFixed(2), +(-gz - ay).toFixed(2), +(gy - g0).toFixed(2), +gx.toFixed(1), +(-gz).toFixed(1)]);
    }
    out.set(lid, pts);
  });
  return out;
}
/** (the TypeScript, `?turf=ts`) */
export function siteTurfSeedsTs(ring: readonly (readonly [number, number])[]): Map<string, number[][]> {
  const out = new Map<string, number[][]>();
  if (ring.length < 3) return out;
  let xa = Infinity, ya = Infinity, xb = -Infinity, yb = -Infinity;
  for (const [x, y] of ring) { xa = Math.min(xa, x); xb = Math.max(xb, x); ya = Math.min(ya, y); yb = Math.max(yb, y); }
  const inRing = (x: number, y: number) => {
    let ins = false;
    for (let a = 0, b = ring.length - 1; a < ring.length; b = a++) {
      const [ax, ay] = ring[a], [bx, by] = ring[b];
      if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) ins = !ins;
    }
    return ins;
  };
  const v = new THREE.Vector3();
  host().scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.name.startsWith('landmark_') || m.name.endsWith('_inst') || (m as THREE.InstancedMesh).isInstancedMesh) return;
    const lid = m.name.slice('landmark_'.length), entry = LANDMARKS.find((l) => l.id === lid);
    const g = m.geometry, col = g.getAttribute('aCol') as THREE.BufferAttribute | undefined, pos = g.getAttribute('position');
    if (!entry || !col || !pos) return;
    const a = col.array, p = pos.array, idx = g.index?.array, n = idx ? idx.length : pos.count;
    const turf = (vi: number) => { let f = a[vi * 4 + 3]; if (f >= 128) f -= 128; return f === 13; };
    // its turf triangles whose middles are inside, and their corners (2 cm, where they stand) to join them
    const tris: number[] = [], at = new Map<string, number[]>();
    for (let t = 0; t + 2 < n; t += 3) {
      const vs = [idx ? idx[t] : t, idx ? idx[t + 1] : t + 1, idx ? idx[t + 2] : t + 2];
      if (!vs.every(turf)) continue;
      let cx = 0, cy = 0;
      const keys: string[] = [];
      for (const vi of vs) {
        v.set(p[vi * 3], p[vi * 3 + 1], p[vi * 3 + 2]).applyMatrix4(m.matrixWorld);
        cx += v.x / 3; cy -= v.z / 3;
        keys.push(`${Math.round(v.x * 50)},${Math.round(v.y * 50)},${Math.round(v.z * 50)}`);
      }
      if (cx < xa || cx > xb || cy < ya || cy > yb || !inRing(cx, cy)) continue;
      const k = tris.length / 3;
      tris.push(...vs);
      for (const kk of keys) { let l = at.get(kk); if (!l) at.set(kk, (l = [])); l.push(k); }
    }
    if (!tris.length) return;
    // a point a stretch: the middle of its first triangle, in the site's frame (the geometry is the model set at its
    // anchor on its ground level, before any move in the editor)
    const [ax, ay] = entry.anchor, g0 = host().terrain.heightAt(ax + (entry.ground?.[0] ?? 0), ay + (entry.ground?.[1] ?? 0));
    const seen = new Uint8Array(tris.length / 3), pts = out.get(lid) ?? [];
    const keyOf = (vi: number) => { v.set(p[vi * 3], p[vi * 3 + 1], p[vi * 3 + 2]).applyMatrix4(m.matrixWorld); return `${Math.round(v.x * 50)},${Math.round(v.y * 50)},${Math.round(v.z * 50)}`; };
    for (let s = 0; s < seen.length; s++) {
      if (seen[s]) continue;
      let gx = 0, gy = 0, gz = 0;
      for (let c = 0; c < 3; c++) { const vi = tris[s * 3 + c]; gx += p[vi * 3] / 3; gy += p[vi * 3 + 1] / 3; gz += p[vi * 3 + 2] / 3; }
      pts.push([+(gx - ax).toFixed(2), +(-gz - ay).toFixed(2), +(gy - g0).toFixed(2), +gx.toFixed(1), +(-gz).toFixed(1)]);
      const todo = [s];
      seen[s] = 1;
      while (todo.length) {
        const t = todo.pop()!;
        for (let c = 0; c < 3; c++) for (const o2 of at.get(keyOf(tris[t * 3 + c])) ?? []) if (!seen[o2]) { seen[o2] = 1; todo.push(o2); }
      }
    }
    out.set(lid, pts);
  });
  return out;
}
