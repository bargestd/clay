// Remeshing in the model editor (Kobina, 19 Nov 2026: "I have built tools for re-meshing in
// /Users/kobina/WebstormProjects/remesh. bring it in as a tool"; then, of a first go that ran it blind: "the remesh is
// underwhelming. bring the tools from the origin into a tab of its own and the remesh preview into a modal that can be
// toggled from options bar when remeshing. its options at its top to the options bar too").
//
// His remesher as it is (src/vendor/remesh, copied with cp: its worker, its protocol, its built Rust core, its
// viewer and its exporters; the crate's source in wasm/remesh-core). What his page (main.ts, bound to its own HTML)
// does is done here for the editor: a model is loaded into the worker, run with his options, shown in his viewer
// beside the original across the divider, its textures baked, and saved as GLB, OBJ or PNGs. What is the editor's own:
//   - the "model" is what is selected: objects whole, the faces selected, or every object, as one surface;
//   - Apply puts the new mesh into the model: each new triangle goes to the object, and takes the material, of the old
//     triangle nearest it (a hand-built model's look is its materials' names; the baked textures are for the preview
//     and for saving).
import * as THREE from 'three';
import { create } from 'zustand';
import type { MeshArrays } from '../carMesh';
import { download, glbBlob, objBlob, saveTextures } from '../../vendor/remesh/exporters';
import type { Answer, MapsAnswer, MeshAnswer, Options, Request, SourceData, SourceStats } from '../../vendor/remesh/protocol';
import { Viewer, type Shading, type View } from '../../vendor/remesh/viewer';
import { allIds, bake, useModel, withObj, type Doc, type Obj } from './doc';

export interface RemeshState {
  /** what is loaded: its name, its counts once the core has read it */
  name: string;
  triangles: number;
  stats: SourceStats | null;
  options: Options;
  /** the options of the result on show (null: none yet) */
  shown: Options | null;
  mesh: MeshAnswer | null;
  maps: MapsAnswer | null;
  /** what is going on ('' nothing), how far (null: no telling), what went wrong */
  busy: string;
  share: number | null;
  error: string;
  ms: number;
  /** the preview: open, and what it shows (his page's toolbar) */
  preview: boolean;
  view: View; shading: Shading; wire: boolean; bakedNormals: boolean;
}
const OPTIONS0: Options = { mode: 'tris', target: 1000, smooth: 2, crease: 40, uvAngle: 50, size: 1024, samples: 1, seed: 1 };
export const useRemesh = create<RemeshState>(() => ({
  name: '', triangles: 0, stats: null, options: OPTIONS0, shown: null, mesh: null, maps: null, busy: '', share: null, error: '', ms: 0,
  preview: true, view: 'split', shading: 'textured', wire: true, bakedNormals: true,
}));
const put = (p: Partial<RemeshState>) => useRemesh.setState(p);

/** his page's default count: most of a model taken away and it still recognisable (it grows as the square root) */
export function defaultTarget(triangles: number): number {
  const n = Math.min(30000, Math.max(300, 10 * Math.sqrt(triangles)));
  const step = 10 ** Math.max(1, Math.floor(Math.log10(n)) - 1);
  return Math.round(n / step) * step;
}
export const TARGET_MIN = 100;
export const targetMax = (): number => Math.min(500000, Math.max(4000, useRemesh.getState().stats?.triangles ?? useRemesh.getState().triangles ?? 100000));

interface Job {
  key: string;
  doc: Doc;
  /** each target: its object's key, the ids of its triangles in hand (null: all of it) */
  list: [string, number[] | null][];
  /** the targets' triangles as one set of arrays, and the target each triangle is of */
  src: MeshArrays;
  owner: Uint32Array;
  object: THREE.Object3D;
}
let job: Job | null = null, worker: Worker | null = null, seq = 0, started = 0, viewer: Viewer | null = null, canvas: HTMLCanvasElement | null = null;
/** Remesh pressed while the selection was still being read: run as soon as it is */
let runWhenRead = false;

function startWorker(): Worker {
  const w = new Worker(new URL('../../vendor/remesh/worker.ts', import.meta.url), { type: 'module', name: 'remesh' });
  w.onmessage = (e: MessageEvent) => answer(e.data as Answer);
  w.onerror = (e) => stopped(e.message || 'the remesher stopped');
  return w;
}
function sourceOf(j: Job): SourceData {
  const s = j.src, nv = s.pos.length / 3, nt = s.idx.length / 3, normals = new Float32Array(nv * 3), triMaterial = new Uint32Array(nt);
  for (let i = 0; i < nv * 3; i++) normals[i] = s.nrm[i] / 127;
  // (a material number a triangle: its object's and its slot, so the core sees where materials change)
  const ids = new Map<number, number>();
  for (let k = 0; k < nt; k++) { const id = j.owner[k] * 256 + s.pm[s.idx[k * 3] * 2]; let m = ids.get(id); if (m === undefined) { m = ids.size; ids.set(id, m); } triMaterial[k] = m; }
  // (colours go as the vertices' own, so the preview and the bake show the model's colours)
  const colors = new Float32Array(nv * 4);
  for (let v = 0; v < nv; v++) { for (let q = 0; q < 3; q++) colors[v * 4 + q] = (s.col[v * 4 + q] / 255) ** 2.2; colors[v * 4 + 3] = 1; }
  return { positions: s.pos.slice(), normals, uvs: new Float32Array(0), colors, indices: s.idx.slice(), triMaterial,
    materials: Array.from({ length: Math.max(1, ids.size) }, () => new Float32Array([1, 1, 1, 1, 0, 0.8, 0, 0, 0, 1, -1, -1, -1, -1, -1, 0, 0.5, -1])), textures: [] };
}
/** the core stopped mid-call: a new worker is given the model again (his page's way) */
function stopped(why: string): void {
  worker?.terminate();
  worker = startWorker();
  if (job) worker.postMessage({ type: 'load', id: ++seq, source: sourceOf(job) } satisfies Request);
  put({ busy: '', share: null, error: `The remesher could not finish this (${why}). Try another face count, or the other kind of faces.` });
}

function answer(a: Answer): void {
  if (a.type === 'ready') return;
  if (a.type === 'error') { runWhenRead = false; if (a.fatal) stopped(a.message); else if (a.id === seq) put({ busy: '', share: null, error: a.message }); return; }
  if (a.id !== seq) return;
  if (a.type === 'loaded') {
    // (his page: a model in many open pieces has no one surface for quads to follow, so triangles; else quads)
    const o = useRemesh.getState().options, pieces = a.stats.openEdges > 6 * Math.sqrt(a.stats.triangles), mode = pieces ? 'tris' : 'quads';
    put({ stats: a.stats, busy: '', share: null, options: { ...o, mode, crease: mode === 'tris' ? 40 : 180, target: defaultTarget(a.stats.triangles) * (mode === 'tris' ? 2 : 1) } });
    if (runWhenRead) { runWhenRead = false; runRemesh(); }
    return;
  }
  if (a.type === 'progress') { put(a.stage === 'bake' ? { busy: `Baking textures… ${Math.round(a.share * 100)}%`, share: a.share } : a.stage === 'unwrap' ? { busy: 'Laying out UVs…', share: null } : {}); return; }
  if (a.type === 'mesh') { put({ mesh: a, maps: null, busy: 'Baking textures…', share: 0 }); viewer?.setResult(a); return; }
  if (a.type === 'maps') { put({ maps: a, busy: '', share: null, ms: performance.now() - started }); viewer?.setMaps(a); }
}

/** what is to be remeshed, loaded into the core (nothing done where it is what is loaded already) */
export function loadTargets(doc: Doc, list: [Obj, number[] | null][], name: string): void {
  const key = list.map(([o, ids]) => `${o.key}:${ids ? `${ids.length}:${ids[0]}:${ids[ids.length - 1]}` : '*'}`).join('|');
  if (job && job.doc === doc && job.key === key) return;
  const parts = list.map(([o, ids]) => bake(o, ids ? new Set(ids) : undefined)).filter((p) => p.idx.length > 0);
  if (!parts.length) { job = null; put({ name, triangles: 0, stats: null, mesh: null, maps: null, shown: null, busy: '', error: '' }); viewer?.clearResult(); return; }
  let nv = 0, ni = 0;
  for (const p of parts) { nv += p.pos.length / 3; ni += p.idx.length; }
  const src: MeshArrays = { pos: new Float32Array(nv * 3), nrm: new Int8Array(nv * 3), col: new Uint8Array(nv * 4), pm: new Uint8Array(nv * 2), uv: null, idx: new Uint32Array(ni) }, owner = new Uint32Array(ni / 3);
  let v0 = 0, i0 = 0;
  parts.forEach((p, n) => {
    src.pos.set(p.pos, v0 * 3); src.nrm.set(p.nrm, v0 * 3); src.col.set(p.col, v0 * 4); src.pm.set(p.pm, v0 * 2);
    for (let i = 0; i < p.idx.length; i++) src.idx[i0 + i] = p.idx[i] + v0;
    owner.fill(n, i0 / 3, (i0 + p.idx.length) / 3);
    v0 += p.pos.length / 3; i0 += p.idx.length;
  });
  // (the original as the viewer draws it: one mesh in the model's colours)
  const g = new THREE.BufferGeometry(), nrm = new Float32Array(nv * 3), colour = new Float32Array(nv * 3);
  for (let i = 0; i < nv * 3; i++) nrm[i] = src.nrm[i] / 127;
  for (let v = 0; v < nv; v++) for (let q = 0; q < 3; q++) colour[v * 3 + q] = (src.col[v * 4 + q] / 255) ** 2.2;
  g.setAttribute('position', new THREE.BufferAttribute(src.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); g.setAttribute('color', new THREE.BufferAttribute(colour, 3));
  g.setIndex(new THREE.BufferAttribute(src.idx, 1));
  const object = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }));
  object.name = name;
  job = { key, doc, list: list.filter((_, i) => parts[i] !== undefined).map(([o, ids]) => [o.key, ids]), src, owner, object };
  worker ??= startWorker();
  put({ name, triangles: ni / 3, stats: null, mesh: null, maps: null, shown: null, busy: 'Reading…', share: null, error: '' });
  viewer?.setOriginal(object);
  worker.postMessage({ type: 'load', id: ++seq, source: sourceOf(job) } satisfies Request);
}

/** the Remesh button (Kobina, 30 Nov 2026: "i selected an object to remesh, the remesh button was disabled"): what is
 *  selected read in (`load`) where it is not already, then run, at once or as soon as the remesher has read it */
export function remeshNow(load: () => void): void {
  load();
  const s = useRemesh.getState();
  if (!job) { put({ error: 'Nothing to remesh: the objects selected are hidden, or have no faces' }); return; }
  if (s.stats) { runRemesh(); return; }
  runWhenRead = true;
}

/** Remesh: the options as they are, run (a newer run ends an older one's bake) */
export function runRemesh(): void {
  const s = useRemesh.getState();
  if (!job || !worker || !s.stats) return;
  started = performance.now();
  put({ shown: s.options, busy: s.options.mode === 'quads' ? 'Working out the quads…' : 'Collapsing edges…', share: null, error: '' });
  worker.postMessage({ type: 'run', id: ++seq, options: s.options } satisfies Request);
}

/** the old triangles' middles in a grid, for the nearest one to a point */
class Nearest {
  private readonly cell: number;
  private readonly lo: [number, number, number];
  private readonly at = new Map<number, number[]>();
  private readonly mid: Float32Array;
  constructor(src: MeshArrays) {
    const nt = src.idx.length / 3, mid = this.mid = new Float32Array(nt * 3), lo: [number, number, number] = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let k = 0; k < nt; k++) for (let q = 0; q < 3; q++) {
      const v = (src.pos[src.idx[k * 3] * 3 + q] + src.pos[src.idx[k * 3 + 1] * 3 + q] + src.pos[src.idx[k * 3 + 2] * 3 + q]) / 3;
      mid[k * 3 + q] = v;
      if (v < lo[q]) lo[q] = v; if (v > hi[q]) hi[q] = v;
    }
    this.lo = lo;
    // (about two triangles a cell)
    this.cell = Math.max(1e-4, Math.cbrt(Math.max(1e-12, (hi[0] - lo[0] + 1e-3) * (hi[1] - lo[1] + 1e-3) * (hi[2] - lo[2] + 1e-3)) / Math.max(1, nt / 2)));
    for (let k = 0; k < nt; k++) { const key = this.key(this.c(mid[k * 3], 0), this.c(mid[k * 3 + 1], 1), this.c(mid[k * 3 + 2], 2)); const l = this.at.get(key); if (l) l.push(k); else this.at.set(key, [k]); }
  }
  private c(v: number, q: number): number { return Math.floor((v - this.lo[q]) / this.cell); }
  private key(x: number, y: number, z: number): number { return (x + 512) + (y + 512) * 2048 + (z + 512) * 4194304; }
  find(x: number, y: number, z: number): number {
    const cx = this.c(x, 0), cy = this.c(y, 1), cz = this.c(z, 2), m = this.mid;
    let best = -1, bd = Infinity;
    // (rings of cells outwards, until one past the ring the nearest was found in)
    for (let r = 0; r < 64; r++) {
      for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k++) {
        if (Math.max(Math.abs(i), Math.abs(j), Math.abs(k)) !== r) continue;
        const l = this.at.get(this.key(cx + i, cy + j, cz + k));
        if (!l) continue;
        for (const t of l) { const d = (m[t * 3] - x) ** 2 + (m[t * 3 + 1] - y) ** 2 + (m[t * 3 + 2] - z) ** 2; if (d < bd) { bd = d; best = t; } }
      }
      if (best >= 0 && Math.sqrt(bd) <= r * this.cell) break;
    }
    return best < 0 ? 0 : best;
  }
}

function concat(a: MeshArrays, b: MeshArrays): MeshArrays {
  const na = a.pos.length / 3, nb = b.pos.length / 3, cat = <T extends Float32Array | Int8Array | Uint8Array>(x: T, y: T): T => { const o = new (x.constructor as new (n: number) => T)(x.length + y.length); o.set(x); o.set(y, x.length); return o; };
  const idx = new Uint32Array(a.idx.length + b.idx.length);
  idx.set(a.idx);
  for (let i = 0; i < b.idx.length; i++) idx[a.idx.length + i] = b.idx[i] + na;
  let uv: Uint16Array | null = null;
  if (a.uv || b.uv) { uv = new Uint16Array((na + nb) * 2); if (a.uv) uv.set(a.uv); if (b.uv) uv.set(b.uv, na * 2); }
  return { pos: cat(a.pos, b.pos), nrm: cat(a.nrm, b.nrm), col: cat(a.col, b.col), pm: cat(a.pm, b.pm), uv, idx };
}

// ---- a patch sewn back (Kobina, 30 Nov 2026, of a cloth's patch remeshed in the part editor: the new faces lay in
// the hole they were cut from without touching it, a slit all round that the cloth tore along)

const placeOf = (P: ArrayLike<number>, v: number) => `${Math.round(P[v * 3] * 1e5)},${Math.round(P[v * 3 + 1] * 1e5)},${Math.round(P[v * 3 + 2] * 1e5)}`;
/** each drawn point's place (drawn points at one place are one): the first drawn point there, for points from..to */
function placesOf(P: ArrayLike<number>, from: number, to: number): Int32Array {
  const at = new Map<string, number>(), out = new Int32Array(P.length / 3).fill(-1);
  for (let v = from; v < to; v++) { const k = placeOf(P, v), w = at.get(k); if (w === undefined) { at.set(k, v); out[v] = v; } else out[v] = w; }
  return out;
}
/** the edges used by one triangle only, between places, each the way its triangle runs */
function openEdges(idx: ArrayLike<number>, w: Int32Array, from = 0, to = idx.length / 3, off = 0): [number, number][] {
  const n = new Map<string, number>(), out: [number, number][] = [];
  const k = (a: number, b: number) => (a < b ? `${a},${b}` : `${b},${a}`);
  for (let t = from; t < to; t++) for (let c = 0; c < 3; c++) { const key = k(w[idx[t * 3 + c] + off], w[idx[t * 3 + (c + 1) % 3] + off]); n.set(key, (n.get(key) ?? 0) + 1); }
  for (let t = from; t < to; t++) for (let c = 0; c < 3; c++) { const a = w[idx[t * 3 + c] + off], b = w[idx[t * 3 + (c + 1) % 3] + off]; if (a !== b && n.get(k(a, b)) === 1) out.push([a, b]); }
  return out;
}
/** edges walked into runs (from an end where a run has ends, else round), each the way most of its edges go */
function runsOf(edges: [number, number][]): { pts: number[]; closed: boolean }[] {
  const adj = new Map<number, number[]>(), fwd = new Set(edges.map(([a, b]) => `${a},${b}`));
  for (const [a, b] of edges) { (adj.get(a) ?? adj.set(a, []).get(a)!).push(b); (adj.get(b) ?? adj.set(b, []).get(b)!).push(a); }
  const seen = new Set<number>(), out: { pts: number[]; closed: boolean }[] = [];
  const walk = (v0: number) => {
    let pts = [v0], v = v0;
    seen.add(v0);
    for (;;) { const w = adj.get(v)!.find((u) => !seen.has(u)); if (w === undefined) break; seen.add(w); pts.push(w); v = w; }
    const closed = pts.length > 2 && adj.get(v)!.includes(v0);
    let f = 0;
    for (let i = 0; i + 1 < pts.length; i++) if (fwd.has(`${pts[i]},${pts[i + 1]}`)) f++;
    if (f * 2 < pts.length - 1) pts = pts.reverse();
    out.push({ pts, closed });
  };
  for (const [v, l] of adj) if (l.length === 1 && !seen.has(v)) walk(v);
  for (const v of adj.keys()) if (!seen.has(v)) walk(v);
  return out;
}
const dist = (P: ArrayLike<number>, a: number, b: number) => Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]);
/** a point's distance to a run (to its nearest segment) */
function toRun(P: ArrayLike<number>, p: number, r: { pts: number[]; closed: boolean }): number {
  let best = Infinity;
  const n = r.pts.length, segs = r.closed ? n : n - 1;
  for (let i = 0; i < Math.max(1, segs); i++) {
    const a = r.pts[i], b = r.pts[(i + 1) % n];
    const ab = [P[b * 3] - P[a * 3], P[b * 3 + 1] - P[a * 3 + 1], P[b * 3 + 2] - P[a * 3 + 2]], ap = [P[p * 3] - P[a * 3], P[p * 3 + 1] - P[a * 3 + 1], P[p * 3 + 2] - P[a * 3 + 2]];
    const L = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2, t = L > 0 ? Math.max(0, Math.min(1, (ab[0] * ap[0] + ab[1] * ap[1] + ab[2] * ap[2]) / L)) : 0;
    best = Math.min(best, Math.hypot(ap[0] - t * ab[0], ap[1] - t * ab[1], ap[2] - t * ab[2]));
  }
  return best;
}
const meanEdge = (P: ArrayLike<number>, r: { pts: number[]; closed: boolean }) => { let s = 0, n = 0; for (let i = 0; i + 1 < r.pts.length; i++) { s += dist(P, r.pts[i], r.pts[i + 1]); n++; } return n ? s / n : 0; };

/** the rest of an object (`rest`) and a patch remeshed in its place (`patch`, made from `cutOut`, the faces as they
 *  were) as one surface. The remesher rounds the cut's corners and runs the patch's edge straight across the cut's
 *  stair-steps, over the rest in places; so the patch is first trimmed back (its triangles over the rest, or within a
 *  little of the cut, taken out: what is left lies inside the hole with room all round), then each run of edges the cut
 *  opened (open in the rest, not in the object as it was: `whole`) is joined to the patch's edge inside it by a strip of
 *  triangles, each turned as the faces it joins run. The patch's edges along the object's own edges stay open. */
function sewn(rest: MeshArrays, patch: MeshArrays, whole: MeshArrays, cutOut: MeshArrays): { arrays: MeshArrays; strips: number } {
  const out = concat(rest, patch), P = out.pos, na = rest.pos.length / 3, nv = P.length / 3;
  const ownOpen = new Set<string>(), ww = placesOf(whole.pos, 0, whole.pos.length / 3);
  for (const [a, b] of openEdges(whole.idx, ww)) { const x = placeOf(whole.pos, a), y = placeOf(whole.pos, b); ownOpen.add(x < y ? `${x}|${y}` : `${y}|${x}`); }
  const wr = placesOf(P, 0, na), wp = placesOf(P, na, nv);
  const cut = openEdges(rest.idx, wr).filter(([a, b]) => { const x = placeOf(P, a), y = placeOf(P, b); return !ownOpen.has(x < y ? `${x}|${y}` : `${y}|${x}`); });
  if (!cut.length || !cutOut.idx.length) return { arrays: out, strips: 0 };
  const cuts = runsOf(cut);
  // (the trim: a patch point is out where the rest is nearer it than the faces cut out were, or it is this near the cut)
  let le = 0, ln = 0;
  for (const C of cuts) for (let i = 0; i + 1 < C.pts.length; i++) { le += dist(P, C.pts[i], C.pts[i + 1]); ln++; }
  const near = 0.4 * (ln ? le / ln : 0), nr = new Nearest(rest), nc = new Nearest(cutOut), T = new THREE.Triangle(), cp = new THREE.Vector3(), p = new THREE.Vector3();
  const off = (M: MeshArrays, t: number) => {
    const at = (c: number, v: THREE.Vector3) => v.set(M.pos[M.idx[t * 3 + c] * 3], M.pos[M.idx[t * 3 + c] * 3 + 1], M.pos[M.idx[t * 3 + c] * 3 + 2]);
    at(0, T.a); at(1, T.b); at(2, T.c);
    return T.closestPointToPoint(p, cp).distanceTo(p);
  };
  const gone = new Uint8Array(nv);
  for (let v = na; v < nv; v++) {
    p.set(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]);
    if (off(rest, nr.find(p.x, p.y, p.z)) < off(cutOut, nc.find(p.x, p.y, p.z)) - 1e-5 || cuts.some((C) => toRun(P, v, C) < near)) gone[v] = 1;
  }
  const kept: number[] = [];
  for (let t = 0; t < patch.idx.length / 3; t++) {
    const a = patch.idx[t * 3] + na, b = patch.idx[t * 3 + 1] + na, c = patch.idx[t * 3 + 2] + na;
    if (!gone[a] && !gone[b] && !gone[c]) kept.push(a, b, c);
  }
  if (!kept.length) return { arrays: out, strips: 0 };
  const edge = openEdges(kept, wp);
  const dirs = new Set([...cut, ...edge].map(([a, b]) => `${a},${b}`));
  // (the face beside each edge of the cut and of the patch's edge, its corners as it runs: a strip's step is checked
  // against it)
  const beside = new Map<string, number[]>();
  const faces = (idx: ArrayLike<number>, w: Int32Array, off: number) => { for (let t = 0; t < idx.length / 3; t++) for (let c = 0; c < 3; c++) { const a = w[idx[t * 3 + c] + off], b = w[idx[t * 3 + (c + 1) % 3] + off]; if (dirs.has(`${a},${b}`)) beside.set(`${a},${b}`, [a, b, w[idx[t * 3 + (c + 2) % 3] + off]]); } };
  faces(rest.idx, wr, 0); faces(kept, wp, 0);
  const edges = runsOf(edge), tri: number[] = [];
  let strips = 0;
  for (const C of cuts) {
    // (the patch's run inside it: the points of a patch edge near the cut, the longest row of them)
    const tau = near + 1.5 * Math.max(meanEdge(P, C), ...edges.map((E) => meanEdge(P, E)));
    let B: number[] = [], closedB = false;
    for (const E of edges) {
      const by = E.pts.map((q) => toRun(P, q, C) <= tau), n = E.pts.length;
      if (by.every(Boolean)) { if (n > B.length) { B = E.pts.slice(); closedB = E.closed; } continue; }
      // (the longest row of near points, round the run where it is closed)
      const start = E.closed ? by.indexOf(false) : 0;
      let row: number[] = [];
      for (let i = 0; i <= n; i++) {
        const j = (start + i) % n, ok = i < n && by[j] && (E.closed || i + start < n);
        if (ok) row.push(E.pts[j]);
        else { if (row.length > B.length) { B = row; closedB = false; } row = []; }
      }
    }
    if (B.length < 2) continue;
    let A = C.pts.slice();
    if (C.closed && closedB) {
      // (both round: B started at the point nearest A's first, run the way that keeps it beside A)
      let s = 0, bd = Infinity;
      B.forEach((p, i) => { const d = dist(P, A[0], p); if (d < bd) { bd = d; s = i; } });
      const fw = [...B.slice(s), ...B.slice(0, s)], bw = [fw[0], ...fw.slice(1).reverse()];
      const apart = (L: number[]) => { let d = 0; for (let i = 0; i < A.length; i++) d += dist(P, A[i], L[Math.floor((i * L.length) / A.length)]); return d; };
      B = apart(fw) <= apart(bw) ? fw : bw;
      A = [...A, A[0]]; B = [...B, B[0]];
    } else {
      if (C.closed) A = [...A, A[0]];
      if (dist(P, A[0], B[0]) + dist(P, A[A.length - 1], B[B.length - 1]) > dist(P, A[0], B[B.length - 1]) + dist(P, A[A.length - 1], B[0])) B = B.reverse();
    }
    // (the strip: along both rows by how far along each is, the one behind stepping on; a step whose triangle would
    // fold back over the face beside its edge (the cut runs in stair-steps) taken on the other row where that does not)
    const along = (L: number[]) => { const f = [0]; for (let k = 1; k < L.length; k++) f.push(f[k - 1] + dist(P, L[k - 1], L[k])); const all = f[f.length - 1] || 1; return f.map((x) => x / all); };
    const fa = along(A), fb = along(B);
    const turned = (u: number, v: number, x: number): number[] => (dirs.has(`${u},${v}`) ? [v, u, x] : [u, v, x]);
    const normal = (t: number[], out: THREE.Vector3) => out.set(P[t[1] * 3] - P[t[0] * 3], P[t[1] * 3 + 1] - P[t[0] * 3 + 1], P[t[1] * 3 + 2] - P[t[0] * 3 + 2]).cross(cp.set(P[t[2] * 3] - P[t[0] * 3], P[t[2] * 3 + 1] - P[t[0] * 3 + 1], P[t[2] * 3 + 2] - P[t[0] * 3 + 2]));
    const n1 = new THREE.Vector3(), n2 = new THREE.Vector3();
    /** a step's triangle lies as the face beside its edge does (not folded back over it) */
    const lies = (u: number, v: number, x: number) => { const f = beside.get(`${u},${v}`) ?? beside.get(`${v},${u}`); if (!f) return true; normal(turned(u, v, x), n1); normal(f, n2); return n1.dot(n2) > 0; };
    const put = (u: number, v: number, x: number, asIs = false) => {
      const t = asIs ? [u, v, x] : turned(u, v, x);
      if (normal(t, n1).lengthSq() < 1e-24) return;
      tri.push(...t);
    };
    /** the faces beside the two rows, their way out (the plane the gap is laid flat on) */
    const up = new THREE.Vector3(), ax = new THREE.Vector3(), ay = new THREE.Vector3();
    for (const L of [A, B]) for (let k = 0; k + 1 < L.length; k++) { const f = beside.get(`${L[k]},${L[k + 1]}`) ?? beside.get(`${L[k + 1]},${L[k]}`); if (f) up.add(normal(f, n2)); }
    up.normalize();
    ax.set(1, 0, 0); if (Math.abs(up.x) > 0.9) ax.set(0, 1, 0);
    ax.sub(n1.copy(up).multiplyScalar(ax.dot(up))).normalize(); ay.crossVectors(up, ax);
    const flat2 = (v: number) => new THREE.Vector2(P[v * 3] * ax.x + P[v * 3 + 1] * ax.y + P[v * 3 + 2] * ax.z, P[v * 3] * ay.x + P[v * 3 + 1] * ay.y + P[v * 3 + 2] * ay.z);
    /** a triangle turned to face out (by the plane), and lying as the faces beside any edge of the rows it has */
    const ok3 = (a: number, b: number, c: number) => {
      normal([a, b, c], n1);
      if (n1.dot(up) <= 0) return false;
      for (const [u, v] of [[a, b], [b, c], [c, a]]) { const f = beside.get(`${v},${u}`); if (f && normal(f, n2).dot(n1) <= 0) return false; }
      return true;
    };
    /** the gap between the rows as a flat shape cut into triangles, each turned to face out; null where it is not one
     *  shape on the plane (it folds there, or earcut left some of it) */
    const filled = (a: number[], b: number[], round: boolean): number[] | null => {
      if (up.lengthSq() < 0.5) return null;
      const pts = round ? [...a, ...b] : [...a, ...b.slice().reverse()];
      const faces = round ? THREE.ShapeUtils.triangulateShape(a.map(flat2), [b.map(flat2)]) : THREE.ShapeUtils.triangulateShape(pts.map(flat2), []);
      if (faces.length !== (round ? pts.length : pts.length - 2)) return null;
      // (earcut's long slivers evened out: an edge inside the shape flipped where the two angles across it come to more
      // than a half turn (Delaunay's), until none does)
      const q2 = (round ? [...a.map(flat2), ...b.map(flat2)] : pts.map(flat2));
      const ccw = (i: number, j: number, k: number) => (q2[j].x - q2[i].x) * (q2[k].y - q2[i].y) - (q2[j].y - q2[i].y) * (q2[k].x - q2[i].x);
      for (const f of faces) if (ccw(f[0], f[1], f[2]) < 0) f.reverse();
      const angle = (o: number, i: number, j: number) => { const ux = q2[i].x - q2[o].x, uy = q2[i].y - q2[o].y, vx = q2[j].x - q2[o].x, vy = q2[j].y - q2[o].y; return Math.atan2(Math.abs(ux * vy - uy * vx), ux * vx + uy * vy); };
      for (let pass = 0; pass < 200; pass++) {
        const at = new Map<string, [number, number]>(), moved = new Set<number>();
        faces.forEach((f, t) => { for (let c = 0; c < 3; c++) at.set(`${f[c]},${f[(c + 1) % 3]}`, [t, c]); });
        let flips = 0;
        for (const [key, [t, c]] of at) {
          const [i, j] = key.split(',').map(Number), other = at.get(`${j},${i}`);
          if (!other || i > j || moved.has(t) || moved.has(other[0])) continue;
          const [u, d] = other, f = faces[t], g = faces[u];
          if (f[c] !== i || g[d] !== j) continue;
          const k = f[(c + 2) % 3], l = g[(d + 2) % 3];
          if (angle(k, i, j) + angle(l, j, i) <= Math.PI + 1e-9) continue;
          // (the two triangles a convex four-sided shape: the other diagonal lies inside it)
          if (ccw(k, l, j) <= 0 || ccw(l, k, i) <= 0) continue;
          faces[t] = [k, i, l]; faces[u] = [l, j, k];
          moved.add(t); moved.add(u);
          flips++;
        }
        if (!flips) break;
      }
      const out: number[] = [];
      for (const [x, y, z] of faces) {
        const t = [pts[x], pts[y], pts[z]];
        normal(t, n1);
        if (n1.dot(up) < 0) t.reverse();
        out.push(...t);
      }
      return out;
    };
    // (first the gap filled as a flat shape (earcut, three's), on the plane the faces beside it lie in: the cut's
    // stair-steps can be teeth a hand deep beside the patch's smooth edge, which no strip stepped along both rows fills
    // without folding; where the shape is not flat enough to lie on one plane, the strip)
    const ring = C.closed && closedB, a0 = ring ? A.slice(0, -1) : A, b0 = ring ? B.slice(0, -1) : B;
    const flat = filled(a0, b0, ring);
    if (flat && flat.every((t, k) => k % 3 || ok3(t, flat[k + 1], flat[k + 2]))) { for (let k = 0; k < flat.length; k += 3) put(flat[k], flat[k + 1], flat[k + 2], true); strips++; continue; }
    let i = 0, j = 0;
    while (i < A.length - 1 || j < B.length - 1) {
      let onA = j >= B.length - 1 || (i < A.length - 1 && fa[i + 1] <= fb[j + 1]);
      if (i < A.length - 1 && j < B.length - 1) {
        const a = lies(A[i], A[i + 1], B[j]), b = lies(B[j], B[j + 1], A[i]);
        if (onA && !a && b) onA = false; else if (!onA && !b && a) onA = true;
      }
      if (onA) { put(A[i], A[i + 1], B[j]); i++; } else { put(B[j], B[j + 1], A[i]); j++; }
    }
    strips++;
  }
  if (!tri.length) return { arrays: out, strips: 0 };
  // (the rest, the patch as trimmed and the strips; the points no triangle uses now left out)
  const all = [...Array.from(rest.idx), ...kept, ...tri], map = new Int32Array(nv).fill(-1);
  let n = 0;
  for (const v of all) if (map[v] < 0) map[v] = n++;
  const pos = new Float32Array(n * 3), nrm = new Int8Array(n * 3), col = new Uint8Array(n * 4), pm = new Uint8Array(n * 2), uv = out.uv ? new Uint16Array(n * 2) : null;
  for (let v = 0; v < nv; v++) {
    const d = map[v];
    if (d < 0) continue;
    for (let q = 0; q < 3; q++) { pos[d * 3 + q] = P[v * 3 + q]; nrm[d * 3 + q] = out.nrm[v * 3 + q]; }
    for (let q = 0; q < 4; q++) col[d * 4 + q] = out.col[v * 4 + q];
    pm[d * 2] = out.pm[v * 2]; pm[d * 2 + 1] = out.pm[v * 2 + 1];
    if (uv) { uv[d * 2] = out.uv![v * 2]; uv[d * 2 + 1] = out.uv![v * 2 + 1]; }
  }
  return { arrays: { pos, nrm, col, pm, uv, idx: Uint32Array.from(all, (v) => map[v]) }, strips };
}

/** Apply: the result on show put into the model, one undo step. What it says of it (an error starts with "Not") */
export function applyRemesh(): string {
  const s = useRemesh.getState(), a = s.mesh, M = useModel.getState(), j = job;
  if (!a || !j) return 'Not applied: remesh first';
  if (M.doc !== j.doc) return 'Not applied: the model changed since it was remeshed. Remesh again';
  const src = j.src, near = new Nearest(src), P = a.positions, N = a.normals, I = a.indices, mt = I.length / 3;
  const parts = j.list.map(() => ({ pos: [] as number[], nrm: [] as number[], col: [] as number[], pm: [] as number[], idx: [] as number[], made: new Map<number, number>() }));
  for (let k = 0; k < mt; k++) {
    const i0 = I[k * 3], i1 = I[k * 3 + 1], i2 = I[k * 3 + 2];
    const old = near.find((P[i0 * 3] + P[i1 * 3] + P[i2 * 3]) / 3, (P[i0 * 3 + 1] + P[i1 * 3 + 1] + P[i2 * 3 + 1]) / 3, (P[i0 * 3 + 2] + P[i1 * 3 + 2] + P[i2 * 3 + 2]) / 3);
    // (what the old triangle's first corner carries: its material, its part, its colour; and its object)
    const ov = src.idx[old * 3], slot = src.pm[ov * 2], part = parts[j.owner[old]];
    for (let c = 0; c < 3; c++) {
      const v = I[k * 3 + c], key = v * 256 + slot;
      let nv = part.made.get(key);
      if (nv === undefined) {
        nv = part.pos.length / 3;
        part.made.set(key, nv);
        part.pos.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]);
        part.nrm.push(Math.round(N[v * 3] * 127), Math.round(N[v * 3 + 1] * 127), Math.round(N[v * 3 + 2] * 127));
        part.col.push(src.col[ov * 4], src.col[ov * 4 + 1], src.col[ov * 4 + 2], src.col[ov * 4 + 3]);
        part.pm.push(slot, src.pm[ov * 2 + 1]);
      }
      part.idx.push(nv);
    }
  }
  let doc = j.doc, done = 0, kept = 0, sewnTo = 0;
  j.list.forEach(([key, ids], n) => {
    const o = doc.objs[key], p = parts[n];
    if (!o) return;
    // (an object none of the new mesh fell to is left as it is, rather than emptied)
    if (!p.idx.length) { kept++; return; }
    let base: MeshArrays = { pos: Float32Array.from(p.pos), nrm: Int8Array.from(p.nrm), col: Uint8Array.from(p.col), pm: Uint8Array.from(p.pm), uv: null, idx: Uint32Array.from(p.idx) };
    // (faces remeshed: put back in the rest, sewn to the hole they were cut from)
    if (ids) { const gone = new Set(ids), s = sewn(bake(o, new Set(allIds(o).filter((t) => !gone.has(t)))), base, bake(o), bake(o, gone)); base = s.arrays; sewnTo += s.strips; }
    // (texture coordinates are not carried through a remesh: a part keeps the rest's, the new faces have none)
    doc = withObj(doc, key, (x) => ({ ...x, base, nSrc: base.idx.length / 3, ops: [], uvBox: ids ? x.uvBox : null, touched: true }));
    done++;
  });
  if (!done) return 'Not applied: none of the new mesh fell to an object';
  const st = a.stats, faces = st.quads >= st.tris ? `${st.quads.toLocaleString()} quads` : `${st.tris.toLocaleString()} triangles`;
  M.commit(`${s.name} remeshed: ${src.idx.length / 3 > 0 ? (src.idx.length / 3).toLocaleString() : '?'} → ${mt.toLocaleString()} triangles (${faces})${sewnTo ? `, sewn to the rest` : ''}${kept ? `; ${kept} object${kept === 1 ? '' : 's'} left as they were` : ''}`, doc, { sel: [], vsel: [], esel: [] });
  job = null;
  return '';
}

// ---- the preview: his viewer, on a canvas of its own kept between openings

/** the viewer's canvas put in `host` (the preview's box); the viewer made the first time */
export function mountPreview(host: HTMLElement): Viewer {
  if (!canvas) { canvas = document.createElement('canvas'); canvas.className = 'mdl-rm-canvas'; canvas.tabIndex = 0; }
  host.prepend(canvas);
  if (!viewer) {
    viewer = new Viewer(canvas);
    if (job) viewer.setOriginal(job.object);
    const s = useRemesh.getState();
    if (s.mesh) viewer.setResult(s.mesh);
    if (s.maps) viewer.setMaps(s.maps);
  }
  syncPreview();
  return viewer;
}
/** the viewer brought up to what the bar chose (his page's toolbar) */
export function syncPreview(): void {
  const s = useRemesh.getState();
  if (!viewer) return;
  viewer.view = s.view; viewer.shading = s.shading; viewer.wire = s.wire; viewer.bakedNormals = s.bakedNormals;
  viewer.applyShading();
  viewer.invalidate();
}
export const previewViewer = (): Viewer | null => viewer;

// ---- saving, as his page saves
const saveName = (): string => `${useRemesh.getState().name.replace(/[^\w-]+/g, '_') || 'model'}_remeshed`;
export async function saveGlb(): Promise<void> { const m = (viewer ?? mountPreview(document.createElement('div'))).exportMesh(saveName()); if (m) download(await glbBlob(m), `${saveName()}.glb`); }
export function saveObj(): void { const m = useRemesh.getState().mesh; if (m) download(objBlob(m, saveName()), `${saveName()}.obj`); }
export function saveMaps(): void { const m = useRemesh.getState().maps; if (m) void saveTextures(m, saveName()); }

/** the model editor closed: the worker, the viewer and what they hold let go */
export function disposeRemesh(): void {
  worker?.terminate(); worker = null; job = null;
  if (viewer) { viewer.clearResult(); viewer.renderer.dispose(); viewer.renderer.forceContextLoss(); viewer = null; }
  canvas?.remove(); canvas = null;
  put({ name: '', triangles: 0, stats: null, shown: null, mesh: null, maps: null, busy: '', share: null, error: '', preview: true });
}
