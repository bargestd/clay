// Chunk streaming (docs/ARCHITECTURE.md §7.2-7.3): distance-first like the reference viewer, plus frustum priority and
// a prefetch point along the velocity vector so streaming stays ahead of the camera. Generation runs in the worker
// pool; finished chunks are uploaded under a per-frame byte budget to keep frames under 33 ms.
// M4: the same 500 m cells carry several layers (buildings, road base, LOD0 street detail), each with its own radius;
// jobs of all layers share the pool and the upload budget.
// A layer may bring its own sites instead of the cell grid (the hand-built landmark models: a rectangle and a file
// each), and may have a result's vertex buffers put on the GPU over several frames before it is shown (`stage`).
// Every chunk layer with buffers does (src/stream/layers.ts): a frame sends at most `Quality.uploadMB`, or one buffer
// if that buffer alone is larger, so no single chunk can hold a frame up however much it carries.
import * as THREE from 'three';
import type { Manifest } from '../data/manifest';
import type { Frame } from '../geo/frame';
import type { GenPool, Job } from '../workers/pool';
import type { GenChunkResult, GenResponse, LayerKind } from '../workers/protocol';
import type { Quality } from '../core/quality';
import { memory } from './memory';
import { surfaceTops, type TopsEntry } from '../render/surfaceTops';

type State = 'idle' | 'queued' | 'ready' | 'empty';

export interface Cell {
  ci: number;
  cj: number;
  key: number;
  x0: number; y0: number; x1: number; y1: number;
  file: string;
  /** road pack (null: no roads in this pack) */
  roadFile: string | null;
  /** compound walls and gates (null: none in this pack) */
  wallFile: string | null;
  affinity: number;
  dist: number;
}

/** What a layer put into the scene for one cell. */
export interface Attached { objects: THREE.Object3D[]; bytes: number; tris: number; items: number;
  /** its flat surfaces' tops, for the near plane (src/render/surfaceTops.ts): set here from the result, never by a layer */
  tops?: TopsEntry }

export interface LayerSpec {
  kind: LayerKind;
  /** memory tracker category */
  memKind: string;
  /** wanted radius (m, horizontal) for the camera's height above ground; 0 turns the layer off */
  radius(agl: number): number;
  /** priority multiplier: lower comes sooner */
  bias: number;
  /** the layer's own sites, instead of the cell grid: `ci` is the site's index in this list (the job carries it back),
   *  `cj` is free for the layer, `file` is what the worker reads */
  sites?: Cell[];
  /** bytes the result will upload (per-frame budget) */
  bytes(r: GenChunkResult): number;
  /** generation time and item count of a result, for the stats */
  gen(r: GenChunkResult): { ms: number; items: number } | null;
  /** optional, for results too big to upload in the frame they appear in (a model of several MB): build what `attach`
   *  will show and name its vertex buffers. The streamer puts those on the GPU a few a frame within the upload
   *  budget, then calls `attach`, which by then uploads nothing */
  stage?(cell: Cell, r: GenChunkResult): THREE.BufferAttribute[];
  /** a staged result that will not be attached after all (the camera left meanwhile): forget it */
  unstage?(cell: Cell, r: GenChunkResult): void;
  /** create scene objects; null = nothing to show */
  attach(cell: Cell, r: GenChunkResult): Attached | null;
  /** remove scene objects (the streamer disposes geometries of Mesh/LineSegments objects itself) */
  detach?(cell: Cell, a: Attached): void;
  /** called with every streaming update (~4 Hz), e.g. to show or hide parts by distance */
  update?(camera: THREE.PerspectiveCamera): void;
  /** a layer with its own sites, asked before every pass: 'moved' when their rectangles were written over since (the same
   *  sites: what is loaded stays), 'new' when `sites` is another list (all that is loaded is let go), null as a rule */
  resited?(): 'moved' | 'new' | null;
}

interface Slot { state: State; job: Job | null; att: Attached | null;
  /** what stays drawn while the chunk is generated again (Streaming.refresh): taken away when the new one shows */
  old?: Attached | null }

class Layer {
  slots: Slot[];
  R = 0;
  nReady = 0; nQueued = 0; nItems = 0; nTris = 0; nBytes = 0;
  genMs = 0; genCount = 0; genItems = 0;
  /** the cell grid, or the layer's own sites */
  constructor(readonly spec: LayerSpec, public cells: Cell[]) {
    this.slots = slotsFor(cells);
  }
}
const slotsFor = (cells: Cell[]): Slot[] => Array.from({ length: cells.length }, () => ({ state: 'idle' as State, job: null, att: null }));

/** a finished result waiting for its turn in the upload budget; `bufs` are its staged vertex buffers, `next` the first
 *  not yet sent, `rest` the bytes that go up when it is shown (what it did not stage: its index buffers) */
interface Upload { layer: Layer; cell: number; c: Cell; r: GenChunkResult; bytes: number; bufs: THREE.BufferAttribute[] | null; next: number; rest: number }

/**
 * One list of cells (the grid, or a layer's sites) by the chunks they touch, so the 4 Hz pass visits only the cells
 * within reach of the camera and those still holding something (`held`), never the whole city: its cost follows the
 * preset's radius, not how far the city goes (15 Oct 2026: the east tripled the grid).
 */
class CellIndex {
  private readonly start: Int32Array;
  private readonly items: Int32Array;
  /** cells outside the chunk grid (none so far): always visited */
  private readonly outside: number[] = [];
  private readonly seen: Uint32Array;
  private pass = 0;
  /** the cells that held something after the last pass (a slot of one of the list's layers not idle), and this
   *  pass's (two arrays kept and swapped: a pass allocates nothing) */
  held: number[] = [];
  next: number[] = [];

  constructor(readonly cells: Cell[], private readonly x0: number, private readonly y0: number, private readonly chunk: number,
    private readonly gx: number, private readonly gy: number) {
    const count = new Int32Array(gx * gy + 1);
    const span = (c: Cell, f: (k: number) => void): boolean => {
      const i0 = Math.max(0, Math.floor((c.x0 - x0) / chunk)), i1 = Math.min(gx - 1, Math.floor((c.x1 - x0 - 1e-6) / chunk));
      const j0 = Math.max(0, Math.floor((c.y0 - y0) / chunk)), j1 = Math.min(gy - 1, Math.floor((c.y1 - y0 - 1e-6) / chunk));
      if (i0 > i1 || j0 > j1) return false;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) f(i + j * gx);
      return true;
    };
    for (let n = 0; n < cells.length; n++) if (!span(cells[n], (k) => count[k + 1]++)) this.outside.push(n);
    for (let k = 0; k < gx * gy; k++) count[k + 1] += count[k];
    this.start = count;
    this.items = new Int32Array(count[gx * gy]);
    const fill = count.slice(0, gx * gy);
    for (let n = 0; n < cells.length; n++) span(cells[n], (k) => { this.items[fill[k]++] = n; });
    this.seen = new Uint32Array(cells.length);
  }

  /** Start a pass: `visit` then sees each cell at most once until the next `begin`. */
  begin(): void {
    if (++this.pass === 0xffffffff) { this.seen.fill(0); this.pass = 1; }
    this.next.length = 0;
  }

  /** End a pass: what it found held is what the next one visits. */
  end(): void {
    const h = this.held;
    this.held = this.next;
    this.next = h;
  }

  /** Call `f` for every cell not yet seen this pass that touches a chunk within `r` m of (x, y). */
  visit(x: number, y: number, r: number, f: (n: number) => void): void {
    if (!(r > 0)) return;
    const { x0, y0, chunk, gx, gy, start, items, seen, pass } = this;
    const i0 = Math.max(0, Math.floor((x - r - x0) / chunk)), i1 = Math.min(gx - 1, Math.floor((x + r - x0) / chunk));
    const j0 = Math.max(0, Math.floor((y - r - y0) / chunk)), j1 = Math.min(gy - 1, Math.floor((y + r - y0) / chunk));
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const k = i + j * gx;
        for (let m = start[k]; m < start[k + 1]; m++) {
          const n = items[m];
          if (seen[n] !== pass) { seen[n] = pass; f(n); }
        }
      }
    }
  }

  /** Call `f` for the cells in `list` not yet seen this pass (the held ones, the cells outside the grid). */
  visitList(list: readonly number[], f: (n: number) => void): void {
    const { seen, pass } = this;
    for (const n of list) if (seen[n] !== pass) { seen[n] = pass; f(n); }
  }

  get always(): readonly number[] { return this.outside; }
}

/**
 * Puts vertex buffers on the GPU ahead of the mesh that will use them. three keeps one GPU buffer per attribute
 * object and uploads a geometry's attributes when it meets a mesh of it, before it looks at the material. So a mesh
 * that is never drawn (its material is not visible: no program, no draw call) holds this frame's share of buffers,
 * and the real geometry, made of the same attribute objects, later finds them uploaded.
 */
export class Stager {
  private readonly geo = new THREE.BufferGeometry();
  readonly mesh: THREE.Mesh;
  private n = 0;

  constructor() {
    const mat = new THREE.MeshBasicMaterial();
    mat.visible = false;
    this.geo.boundingSphere = new THREE.Sphere();
    this.mesh = new THREE.Mesh(this.geo, mat);
    this.mesh.name = 'stager';
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.visible = false;
  }

  /** last frame's buffers are on the GPU: let go of them */
  clear(): void {
    if (!this.n) return;
    for (let k = 0; k < this.n; k++) this.geo.deleteAttribute(`s${k}`);
    this.n = 0;
    this.mesh.visible = false;
  }

  /** upload with the next frame */
  add(a: THREE.BufferAttribute): void {
    this.geo.setAttribute(`s${this.n++}`, a);
    this.mesh.visible = true;
  }

  /** Delete the GPU buffers of staged attributes whose mesh will never be shown (three deletes a buffer when a
   *  geometry it has drawn is disposed with the attribute on it; ours is the only one that has met these). */
  free(list: THREE.BufferAttribute[], count: number): void {
    const held: THREE.BufferAttribute[] = [];
    for (let k = 0; k < this.n; k++) {
      const a = this.geo.getAttribute(`s${k}`) as THREE.BufferAttribute;
      this.geo.deleteAttribute(`s${k}`);
      if (!list.includes(a)) held.push(a);
    }
    for (let k = 0; k < count; k++) this.geo.setAttribute(`f${k}`, list[k]);
    this.geo.dispose();
    for (let k = 0; k < count; k++) this.geo.deleteAttribute(`f${k}`);
    this.n = 0;
    for (const a of held) this.add(a);            // still on their way (staged since the last frame)
    if (!this.n) this.mesh.visible = false;
  }
}

export interface LayerStats { ready: number; queued: number; items: number; tris: number; geometryMB: number; radius: number; genMsAvg: number }

export interface StreamStats {
  ready: number;
  queued: number;
  inFlight: number;
  uploadsPending: number;
  buildings: number;
  tris: number;
  geometryMB: number;
  uploadedMBFrame: number;
  loadRadius: number;
  genMsAvg: number;
  usPerBuilding: number;
  fetchMsAvg: number;
  layers: Record<string, LayerStats>;
}

const PREFETCH_SECONDS = 6;
/** staged uploads that may go at once before the rate applies (bytes): half of Chromium's 16 MB transfer buffer */
const STAGE_BURST = 8 * 1048576;
/** the camera moved this far (m) between two updates: a jump (a fly-to, a bookmark), not flight */
const JUMP_M = 600;
/** how long the rate stays off after a jump, and from the start, at most (ms) */
const BULK_MS = 8000, BULK_START_MS = 20000;

export class Streaming {
  private readonly cells: Cell[] = [];
  private readonly index = new Map<number, number>();
  private readonly layers: Layer[];
  private readonly byKind = new Map<LayerKind, Layer>();
  private uploads: Upload[] = [];
  private readonly stager = new Stager();
  /** the layers on the cell grid, and those with their own sites */
  private readonly grid: Layer[];
  private readonly sited: Layer[];
  private readonly cellIndex: (cells: Cell[]) => CellIndex;
  /** each cell list (the grid, a sited layer's sites) by chunk, with the layers drawn from it */
  private readonly lists: { ix: CellIndex; layers: Layer[] }[] = [];
  // the pass under way (fields, so its visitor is one function made once)
  private pCx = 0; private pCy = 0; private pPx = 0; private pPy = 0; private pPrefetch = false;
  private pList!: { ix: CellIndex; layers: Layer[] };
  private visible: boolean | null = null;
  private uploadedFrame = 0;
  /** staged bytes that may still go (Quality.stageRateMB): refilled with time up to STAGE_BURST */
  private stageRoom = STAGE_BURST;
  private stageT = 0;
  /** Until when (ms; 0 = not) the allowance per second is left off: while the city first loads and for the seconds
   *  after the camera jumps, when a whole radius of chunks (85 to 130 MB on High) is wanted at once and what is on the
   *  screen is a city filling in. At 12 MB/s that took 7 to 10 s; the budget per frame still holds. It ends sooner, the
   *  first time everything asked for is in (`bulkBusy`: something of it has arrived) */
  private bulkUntil = performance.now() + BULK_START_MS;
  private bulkBusy = false;
  private lastX = NaN;
  private lastY = NaN;
  attachedFrame = 0;
  packBytes = 0;
  private fetchMs = 0;
  private fetchCount = 0;
  private readonly frustum = new THREE.Frustum();
  private readonly box = new THREE.Box3();
  private readonly m4 = new THREE.Matrix4();
  readonly totalBuildings: number;
  /** layers kept off for now (roads and street detail wait until the city is flyable) */
  readonly held = new Set<LayerKind>();
  /** the outlines of the selling points in a chunk, for its building-detail job (src/render/trade.ts) */
  standsOf: ((ci: number, cj: number) => Float32Array | undefined) | null = null;
  /** the parts of the city taken out of the view (`setShown`): a layer's objects whose names start with a prefix,
   *  each part held in a group outside the scene */
  private readonly away = new Map<string, { kind: LayerKind; prefix: string; hold: THREE.Group }>();

  constructor(frame: Frame, manifest: Manifest, private readonly pool: GenPool, private readonly scene: THREE.Scene,
    specs: LayerSpec[], private readonly q: Quality) {
    let total = 0;
    const per = frame.chunksPerPack;
    for (const p of manifest.packs) {
      total += p.buildings;
      for (let a = 0; a < per; a++) {
        for (let b = 0; b < per; b++) {
          const ci = p.i * per + a, cj = p.j * per + b;
          const [x0, y0, x1, y1] = frame.chunkBounds(ci, cj);
          this.index.set(ci * 4096 + cj, this.cells.length);
          this.cells.push({ ci, cj, key: ci * 4096 + cj, x0, y0, x1, y1, file: p.file, roadFile: p.roads ?? null, wallFile: p.walls ?? null, affinity: p.j * 64 + p.i, dist: Infinity });
        }
      }
    }
    this.totalBuildings = total;
    this.layers = specs.map((s) => new Layer(s, s.sites ?? this.cells));
    this.grid = this.layers.filter((l) => !l.spec.sites);
    this.sited = this.layers.filter((l) => l.spec.sites);
    const cellIndex = this.cellIndex = (cells: Cell[]) => new CellIndex(cells, frame.detail[0], frame.detail[1], frame.chunk, frame.chunksX, frame.chunksY);
    this.lists.push({ ix: cellIndex(this.cells), layers: this.grid });
    for (const l of this.sited) this.lists.push({ ix: cellIndex(l.cells), layers: [l] });
    for (const l of this.layers) this.byKind.set(l.spec.kind, l);
    scene.add(this.stager.mesh);
    pool.onResult = (r, job) => this.onResult(r, job);
  }

  get loadRadius(): number { return this.byKind.get('buildings')?.R ?? 0; }

  /** Recompute the wanted sets (call at ~4 Hz). Camera position and velocity are in three.js axes. */
  update(camera: THREE.PerspectiveCamera, velocity: THREE.Vector3, agl: number): void {
    const cx = camera.position.x, cy = -camera.position.z;
    if (Math.hypot(cx - this.lastX, cy - this.lastY) > JUMP_M) { this.bulkUntil = performance.now() + BULK_MS; this.bulkBusy = false; }
    this.lastX = cx; this.lastY = cy;
    const speed = Math.hypot(velocity.x, velocity.z);
    const px = cx + velocity.x * PREFETCH_SECONDS, py = cy - velocity.z * PREFETCH_SECONDS;
    const prefetch = speed > 15;
    this.m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.m4);
    for (const l of this.layers) l.R = this.held.has(l.spec.kind) ? 0 : l.spec.radius(agl);
    // only the cells a layer could want or let go of: those within its keep distance of the camera (R * 1.25 + 60) or
    // of the prefetch point (R * 0.8 + 60), and those holding something (which may be farther and must go)
    this.pCx = cx; this.pCy = cy; this.pPx = px; this.pPy = py; this.pPrefetch = prefetch;
    for (const list of this.lists) {
      const how = list.layers[0]?.spec.resited?.();
      if (how) this.resite(list, how === 'new');
      this.pass(list);
    }
    this.pool.reprioritize();
    for (const l of this.layers) l.spec.update?.(camera);
  }

  /** a sited layer's sites looked up again by where they now are; `all` of them others: what it had goes first */
  private resite(list: { ix: CellIndex; layers: Layer[] }, all: boolean): void {
    const l = list.layers[0], held = list.ix.held;
    if (all) {
      for (let i = 0; i < l.slots.length; i++) this.evict(l, i);
      l.cells = l.spec.sites!;
      l.slots = slotsFor(l.cells);
    }
    list.ix = this.cellIndex(l.cells);
    if (!all) list.ix.held = held;
  }

  /** One 4 Hz pass over one cell list for the layers drawn from it (see `update`). */
  private pass(list: { ix: CellIndex; layers: Layer[] }): void {
    let keep = 0, pre = 0;
    for (const l of list.layers) {
      if (l.R > 0) { keep = Math.max(keep, l.R * 1.25 + 60); pre = Math.max(pre, l.R * 0.8 + 60); }
    }
    const ix = list.ix;
    this.pList = list;
    ix.begin();
    ix.visit(this.pCx, this.pCy, keep, this.visitCell);
    if (this.pPrefetch) ix.visit(this.pPx, this.pPy, pre, this.visitCell);
    ix.visitList(ix.held, this.visitCell);
    ix.visitList(ix.always, this.visitCell);
    ix.end();
  }

  private readonly visitCell = (i: number): void => {
    const { ix, layers } = this.pList;
    const c = ix.cells[i];
    const d = rectDist(c, this.pCx, this.pCy);
    c.dist = d;
    this.visible = null;
    const dp = this.pPrefetch ? rectDist(c, this.pPx, this.pPy) : Infinity;
    let any = false;
    for (const l of layers) {
      this.want(l, c, i, d, dp);
      if (l.slots[i].state !== 'idle') any = true;
    }
    if (any) ix.next.push(i);
  };

  /** One layer's slot for one cell or site, `d` from the camera and `dp` from the prefetch point: ask for it, keep its job's priority fresh, or let it go. */
  private want(l: Layer, c: Cell, i: number, d: number, dp: number): void {
    const s = l.slots[i], R = l.R;
    if (R > 0 && (d < R || dp < R * 0.6)) {
      if (s.state === 'idle') {
        const file = fileOf(l, c);
        if (!file) { s.state = 'empty'; return; }
        s.state = 'queued';
        l.nQueued++;
        s.job = this.pool.submit({ ci: c.ci, cj: c.cj, file, kind: l.spec.kind, affinity: c.affinity, priority: 0, stands: l.spec.kind === 'bdetail' ? this.standsOf?.(c.ci, c.cj) : undefined });
      }
      if (s.state === 'queued' && s.job) {
        if (this.visible === null) {
          this.box.min.set(c.x0, -50, -c.y1); this.box.max.set(c.x1, 400, -c.y0);
          this.visible = this.frustum.intersectsBox(this.box);
        }
        s.job.priority = Math.min(d * (this.visible ? 0.6 : 1), dp * 0.9) * l.spec.bias;
      }
    } else if (R <= 0 || (d > R * 1.25 + 60 && dp > R * 0.8 + 60)) {
      this.evict(l, i);
    }
  }

  /** Drop the given layers' chunks that touch a rectangle (local metres) so they generate again (structure edits). */
  invalidate(kinds: LayerKind[], x0: number, y0: number, x1: number, y1: number): void {
    for (const l of this.layers) {
      if (!kinds.includes(l.spec.kind)) continue;
      for (let i = 0; i < l.cells.length; i++) {
        const c = l.cells[i];
        if (c.x1 < x0 || c.x0 > x1 || c.y1 < y0 || c.y0 > y1) continue;
        this.evict(l, i);
      }
    }
  }

  /**
   * Generate the given layers' chunks that touch a rectangle again (local metres), showing what they show now until
   * the new one is ready (the editor's block edits, src/editor/regen.ts: no hole while a block rebuilds). A chunk that
   * is not loaded is left to the next update; one that was empty is looked at again.
   */
  refresh(kinds: LayerKind[], x0: number, y0: number, x1: number, y1: number): void {
    for (const l of this.layers) {
      if (!kinds.includes(l.spec.kind)) continue;
      for (let i = 0; i < l.cells.length; i++) {
        const c = l.cells[i];
        if (c.x1 <= x0 || c.x0 >= x1 || c.y1 <= y0 || c.y0 >= y1) continue;
        const s = l.slots[i];
        if (s.state === 'empty') { s.state = 'idle'; continue; }
        if (s.state === 'idle') continue;
        if (s.state === 'queued') {
          // a result already made from the old edits does not show: the new job's does
          if (s.job) this.pool.cancel(s.job);
          this.uploads = this.uploads.filter((u) => {
            if (u.layer !== l || u.cell !== i) return true;
            if (u.bufs) { this.stager.free(u.bufs, u.next); l.spec.unstage?.(u.c, u.r); }
            return false;
          });
        } else if (s.state === 'ready') {
          s.old = s.att; s.att = null;
          l.nReady--;
          s.state = 'queued';
          l.nQueued++;
        }
        const file = fileOf(l, c);
        if (!file) continue;
        s.job = this.pool.submit({ ci: c.ci, cj: c.cj, file, kind: l.spec.kind, affinity: c.affinity, priority: c.dist * l.spec.bias, stands: l.spec.kind === 'bdetail' ? this.standsOf?.(c.ci, c.cj) : undefined });
      }
    }
  }

  /** every layer's chunks generated again (the editor's Reload, with the workers' packs forgotten first): what shows
   *  stays until the new is in */
  refreshAll(): void {
    this.refresh(this.layers.map((l) => l.spec.kind), -Infinity, -Infinity, Infinity, Infinity);
  }

  /**
   * Take a layer's objects whose names start with `prefix` ('' for all of them; detail_ or cables_ of the street
   * detail) out of the scene, those loaded now and those that stream in later, or put them back (the editor's Layers
   * eye on a part of the city: src/stream/cityLayers.ts). Out of the scene they wait in a group of their own, so no
   * pass draws, shadows, reflects or picks them, and what else shows or hides them by `visible` (an isolated block, a
   * layer's own distance test) keeps its say. Nothing is done a frame either way: a change walks the layer's slots once.
   */
  setShown(kind: LayerKind, prefix: string, on: boolean): void {
    const key = `${kind}:${prefix}`, a = this.away.get(key);
    if (on) {
      if (!a) return;
      this.away.delete(key);
      for (const o of a.hold.children.slice()) this.scene.add(o);
      return;
    }
    const l = this.byKind.get(kind);
    if (a || !l) return;
    const hold = new THREE.Group();
    hold.name = `away_${key}`;
    this.away.set(key, { kind, prefix, hold });
    const take = (at: Attached | null | undefined) => {
      if (at) for (const o of at.objects) if (o.parent === this.scene && o.name.startsWith(prefix)) hold.add(o);
    };
    for (const s of l.slots) { take(s.att); take(s.old); }
  }

  /** where an object streamed in goes: the scene, or the group holding its part while that is out of the view */
  private home(l: Layer, o: THREE.Object3D): THREE.Object3D {
    if (this.away.size) for (const a of this.away.values()) if (a.kind === l.spec.kind && o.name.startsWith(a.prefix)) return a.hold;
    return this.scene;
  }

  /** a refreshed chunk's old objects go (its new ones are in, it turned out empty, or it was let go) */
  private dropOld(l: Layer, i: number): void {
    const s = l.slots[i], a = s.old;
    if (!a) return;
    s.old = null;
    l.nItems -= a.items; l.nTris -= a.tris; l.nBytes -= a.bytes;
    for (const o of a.objects) {
      o.removeFromParent();                     // (the scene, or the group of a part out of the view)
      if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments) o.geometry.dispose();
    }
    l.spec.detach?.(l.cells[i], a);
    if (a.tops) { surfaceTops.remove(a.tops); a.tops = undefined; }
    memory.remove(l.spec.memKind, a.bytes);
  }

  /** Upload finished chunks within the frame budget (call every frame). */
  pump(): void {
    this.uploadedFrame = 0;
    this.attachedFrame = 0;
    this.stager.clear();
    if (!this.uploads.length) {
      // the first load or the jump is in (the layers held back until the city is flyable are part of the first load)
      if (this.bulkUntil > 0 && this.bulkBusy && this.held.size === 0 && this.idle()) this.bulkUntil = 0;
      return;
    }
    this.uploads.sort((a, b) => a.c.dist * a.layer.spec.bias - b.c.dist * b.layer.spec.bias);
    const budget = this.q.uploadMB * 1048576;
    const now = performance.now();
    if (this.bulkUntil > 0) { if (now > this.bulkUntil) this.bulkUntil = 0; else this.bulkBusy = true; }
    this.stageRoom = this.q.stageRateMB > 0 && this.bulkUntil === 0 ? Math.min(STAGE_BURST, this.stageRoom + (now - this.stageT) * this.q.stageRateMB * 1048.576) : Infinity;
    this.stageT = now;
    let made = 0, k = 0, spent = false;         // spent: the staged allowance has run out for now
    while (k < this.uploads.length && made < this.q.maxNewMeshesPerFrame) {
      const u = this.uploads[k];
      const s = u.layer.slots[u.cell];
      if (s.state !== 'queued') {               // evicted meanwhile
        this.uploads.splice(k, 1);
        if (u.bufs) { this.stager.free(u.bufs, u.next); u.layer.spec.unstage?.(u.c, u.r); }
        continue;
      }
      if (u.bufs) {
        // a staged result: its buffers go up a few a frame (at least one, whatever its size) and so many MB a second
        // (a buffer bigger than the whole allowance goes when the allowance is whole), and it is shown with the last
        let full = false;
        while (u.next < u.bufs.length) {
          const b = u.bufs[u.next].array.byteLength;
          if (this.uploadedFrame > 0 && this.uploadedFrame + b > budget) { full = true; break; }
          // (once one result waits on the allowance no later one may take what trickles in: nearest first)
          if (spent || (b > this.stageRoom && this.stageRoom < STAGE_BURST)) { spent = true; break; }
          this.stager.add(u.bufs[u.next++]);
          this.uploadedFrame += b;
          this.stageRoom -= b;
        }
        if (full) break;                        // the frame is full
        if (u.next < u.bufs.length) { k++; continue; }      // the second is full: the chunks behind it still go
        // three sends a mesh's index buffer when it first draws it, which is the frame it is shown in
        if (this.uploadedFrame > 0 && this.uploadedFrame + u.rest > budget) break;
        this.uploadedFrame += u.rest;
        this.stageRoom -= u.rest;
      } else {
        if ((made > 0 || this.uploadedFrame > 0) && this.uploadedFrame + u.bytes > budget) break;
        this.uploadedFrame += u.bytes;
      }
      this.uploads.splice(k, 1);
      this.attach(u.layer, u.cell, u.r);
      this.attachedFrame++;
      made++;
    }
  }

  /** Nothing left to generate or upload (for the given layers, default all). */
  idle(kinds?: LayerKind[]): boolean {
    const ls = kinds ? this.layers.filter((l) => kinds.includes(l.spec.kind)) : this.layers;
    if (ls.some((l) => l.nQueued > 0)) return false;
    if (this.uploads.some((u) => ls.includes(u.layer))) return false;
    return kinds ? true : this.pool.queued === 0 && this.pool.inFlight === 0;
  }

  stats(): StreamStats {
    const b = this.byKind.get('buildings')!;
    const layers: Record<string, LayerStats> = {};
    let geo = 0;
    for (const l of this.layers) {
      layers[l.spec.kind] = { ready: l.nReady, queued: l.nQueued, items: l.nItems, tris: l.nTris, geometryMB: l.nBytes / 1048576,
        radius: l.R, genMsAvg: l.genCount ? l.genMs / l.genCount : 0 };
      geo += l.nBytes;
    }
    return {
      ready: b.nReady, queued: b.nQueued, inFlight: this.pool.inFlight, uploadsPending: this.uploads.length,
      buildings: b.nItems, tris: b.nTris, geometryMB: geo / 1048576, uploadedMBFrame: this.uploadedFrame / 1048576,
      loadRadius: b.R, genMsAvg: b.genCount ? b.genMs / b.genCount : 0,
      usPerBuilding: b.genItems ? (b.genMs * 1000) / b.genItems : 0,
      fetchMsAvg: this.fetchCount ? this.fetchMs / this.fetchCount : 0,
      layers,
    };
  }

  private onResult(r: GenResponse, job: Job): void {
    const l = this.byKind.get(job.kind);
    const i = l?.spec.sites ? job.ci : this.index.get(job.ci * 4096 + job.cj);
    if (i === undefined || !l) return;
    const s = l.slots[i];
    if (s.job !== job) return;                  // stale
    if (r.type === 'cancelled') return;
    if (r.type === 'error') {
      console.error(`${job.kind} chunk ${job.ci},${job.cj}: ${r.message}`);
      s.state = 'idle'; s.job = null; l.nQueued--;
      this.dropOld(l, i);
      return;
    }
    if (r.fetchMs > 0) { this.fetchMs += r.fetchMs; this.fetchCount++; this.packBytes += r.fetchBytes; }
    const g = l.spec.gen(r);
    if (!g) { s.state = 'empty'; s.job = null; l.nQueued--; this.dropOld(l, i); return; }
    l.genMs += g.ms; l.genItems += g.items; l.genCount++;
    const c = l.cells[i];
    const bytes = l.spec.bytes(r), bufs = l.spec.stage?.(c, r) ?? null;
    let rest = bytes;
    if (bufs) for (const b of bufs) rest -= b.array.byteLength;
    this.uploads.push({ layer: l, cell: i, c, r, bytes, bufs, next: 0, rest: Math.max(0, rest) });
  }

  private attach(l: Layer, i: number, r: GenChunkResult): void {
    const s = l.slots[i], c = l.cells[i];
    // a refreshed chunk's old objects go first, in the same frame (no hole): a layer that keys its chunks (the
    // vegetation's worker) would otherwise be told to drop the new one after taking it
    this.dropOld(l, i);
    const a = l.spec.attach(c, r);
    s.job = null;
    l.nQueued--;
    if (!a) { s.state = 'empty'; return; }
    if (r.tops) a.tops = surfaceTops.add(r.tops);
    for (const o of a.objects) {
      o.matrixAutoUpdate = false;
      o.updateMatrix();
      this.home(l, o).add(o);
    }
    s.att = a; s.state = 'ready';
    l.nReady++; l.nItems += a.items; l.nTris += a.tris; l.nBytes += a.bytes;
    memory.add(l.spec.memKind, a.bytes);
  }

  private evict(l: Layer, i: number): void {
    const s = l.slots[i];
    this.dropOld(l, i);
    if (s.state === 'idle') return;
    if (s.state === 'queued') {
      if (s.job) this.pool.cancel(s.job);
      l.nQueued--;
    } else if (s.state === 'ready' && s.att) {
      const a = s.att;
      l.nReady--; l.nItems -= a.items; l.nTris -= a.tris; l.nBytes -= a.bytes;
      for (const o of a.objects) {
        o.removeFromParent();
        if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments) o.geometry.dispose();
      }
      l.spec.detach?.(l.cells[i], a);
      if (a.tops) { surfaceTops.remove(a.tops); a.tops = undefined; }
      memory.remove(l.spec.memKind, a.bytes);
    }
    s.state = 'idle'; s.job = null; s.att = null;
  }
}

/** what a layer's job for a cell reads: the layer's own site file, the building pack, the wall pack or the road pack */
function fileOf(l: Layer, c: Cell): string | null {
  const kind = l.spec.kind;
  return l.spec.sites || kind === 'buildings' || kind === 'bdetail' || kind === 'hdetail' || kind === 'rparts' ? c.file : kind === 'walls' ? c.wallFile : c.roadFile;
}

function rectDist(c: { x0: number; y0: number; x1: number; y1: number }, x: number, y: number): number {
  const dx = Math.max(c.x0 - x, 0, x - c.x1), dy = Math.max(c.y0 - y, 0, y - c.y1);
  return Math.hypot(dx, dy);
}
