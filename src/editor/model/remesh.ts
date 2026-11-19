// Remeshing in the model editor (Kobina, 19 Nov 2026: "I have built tools for re-meshing in
// /Users/kobina/WebstormProjects/remesh. bring it in as a tool"; then, of a first go that ran it blind: "the remesh is
// underwhelming. bring the tools from the origin into a tab of its own and the remesh preview into a modal that can be
// toggled from options bar when remeshing. its options at its top to the options bar too").
//
// His remesher as it is (src/editor/vendor/remesh, copied with cp: its worker, its protocol, its built Rust core, its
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
import { download, glbBlob, objBlob, saveTextures } from '../vendor/remesh/exporters';
import type { Answer, MapsAnswer, MeshAnswer, Options, Request, SourceData, SourceStats } from '../vendor/remesh/protocol';
import { Viewer, type Shading, type View } from '../vendor/remesh/viewer';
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

function startWorker(): Worker {
  const w = new Worker(new URL('../vendor/remesh/worker.ts', import.meta.url), { type: 'module', name: 'remesh' });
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
  if (a.type === 'error') { if (a.fatal) stopped(a.message); else if (a.id === seq) put({ busy: '', share: null, error: a.message }); return; }
  if (a.id !== seq) return;
  if (a.type === 'loaded') {
    // (his page: a model in many open pieces has no one surface for quads to follow, so triangles; else quads)
    const o = useRemesh.getState().options, pieces = a.stats.openEdges > 6 * Math.sqrt(a.stats.triangles), mode = pieces ? 'tris' : 'quads';
    put({ stats: a.stats, busy: '', share: null, options: { ...o, mode, crease: mode === 'tris' ? 40 : 180, target: defaultTarget(a.stats.triangles) * (mode === 'tris' ? 2 : 1) } });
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
  let doc = j.doc, done = 0, kept = 0;
  j.list.forEach(([key, ids], n) => {
    const o = doc.objs[key], p = parts[n];
    if (!o) return;
    // (an object none of the new mesh fell to is left as it is, rather than emptied)
    if (!p.idx.length) { kept++; return; }
    let base: MeshArrays = { pos: Float32Array.from(p.pos), nrm: Int8Array.from(p.nrm), col: Uint8Array.from(p.col), pm: Uint8Array.from(p.pm), uv: null, idx: Uint32Array.from(p.idx) };
    if (ids) { const gone = new Set(ids); base = concat(bake(o, new Set(allIds(o).filter((t) => !gone.has(t)))), base); }
    // (texture coordinates are not carried through a remesh: a part keeps the rest's, the new faces have none)
    doc = withObj(doc, key, (x) => ({ ...x, base, nSrc: base.idx.length / 3, ops: [], uvBox: ids ? x.uvBox : null, touched: true }));
    done++;
  });
  if (!done) return 'Not applied: none of the new mesh fell to an object';
  const st = a.stats, faces = st.quads >= st.tris ? `${st.quads.toLocaleString()} quads` : `${st.tris.toLocaleString()} triangles`;
  M.commit(`${s.name} remeshed: ${src.idx.length / 3 > 0 ? (src.idx.length / 3).toLocaleString() : '?'} → ${mt.toLocaleString()} triangles (${faces})${kept ? `; ${kept} object${kept === 1 ? '' : 's'} left as they were` : ''}`, doc, { sel: [], vsel: [], esel: [] });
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
