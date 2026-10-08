// Chunk streaming (docs/ARCHITECTURE.md §7.2-7.3): distance-first like the reference viewer, plus frustum priority and
// a prefetch point along the velocity vector so streaming stays ahead of the camera. Generation runs in the worker
// pool; finished chunks are uploaded under a per-frame byte budget to keep frames under 33 ms.
// M4: the same 500 m cells carry several layers (buildings, road base, LOD0 street detail), each with its own radius;
// jobs of all layers share the pool and the upload budget.
import * as THREE from 'three';
import type { Manifest } from '../data/manifest';
import type { Frame } from '../geo/frame';
import type { GenPool, Job } from '../workers/pool';
import type { GenChunkResult, GenResponse, LayerKind } from '../workers/protocol';
import type { Quality } from '../core/quality';
import { memory } from './memory';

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
export interface Attached { objects: THREE.Object3D[]; bytes: number; tris: number; items: number }

export interface LayerSpec {
  kind: LayerKind;
  /** memory tracker category */
  memKind: string;
  /** wanted radius (m, horizontal) for the camera's height above ground; 0 turns the layer off */
  radius(agl: number): number;
  /** priority multiplier: lower comes sooner */
  bias: number;
  /** bytes the result will upload (per-frame budget) */
  bytes(r: GenChunkResult): number;
  /** generation time and item count of a result, for the stats */
  gen(r: GenChunkResult): { ms: number; items: number } | null;
  /** create scene objects; null = nothing to show */
  attach(cell: Cell, r: GenChunkResult): Attached | null;
  /** remove scene objects (the streamer disposes geometries of Mesh/LineSegments objects itself) */
  detach?(cell: Cell, a: Attached): void;
  /** called with every streaming update (~4 Hz), e.g. to show or hide parts by distance */
  update?(camera: THREE.PerspectiveCamera): void;
}

interface Slot { state: State; job: Job | null; att: Attached | null }

class Layer {
  readonly slots: Slot[];
  R = 0;
  nReady = 0; nQueued = 0; nItems = 0; nTris = 0; nBytes = 0;
  genMs = 0; genCount = 0; genItems = 0;
  constructor(readonly spec: LayerSpec, n: number) {
    this.slots = Array.from({ length: n }, () => ({ state: 'idle' as State, job: null, att: null }));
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

export class Streaming {
  private readonly cells: Cell[] = [];
  private readonly index = new Map<number, number>();
  private readonly layers: Layer[];
  private readonly byKind = new Map<LayerKind, Layer>();
  private uploads: { layer: Layer; cell: number; r: GenChunkResult; bytes: number }[] = [];
  private uploadedFrame = 0;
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
    this.layers = specs.map((s) => new Layer(s, this.cells.length));
    for (const l of this.layers) this.byKind.set(l.spec.kind, l);
    pool.onResult = (r, job) => this.onResult(r, job);
  }

  get loadRadius(): number { return this.byKind.get('buildings')?.R ?? 0; }

  /** Recompute the wanted sets (call at ~4 Hz). Camera position and velocity are in three.js axes. */
  update(camera: THREE.PerspectiveCamera, velocity: THREE.Vector3, agl: number): void {
    const cx = camera.position.x, cy = -camera.position.z;
    const speed = Math.hypot(velocity.x, velocity.z);
    const px = cx + velocity.x * PREFETCH_SECONDS, py = cy - velocity.z * PREFETCH_SECONDS;
    const prefetch = speed > 15;
    this.m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.m4);
    for (const l of this.layers) l.R = this.held.has(l.spec.kind) ? 0 : l.spec.radius(agl);
    for (let i = 0; i < this.cells.length; i++) {
      const c = this.cells[i];
      const d = rectDist(c, cx, cy);
      const dp = prefetch ? rectDist(c, px, py) : Infinity;
      c.dist = d;
      let visible: boolean | null = null;
      for (const l of this.layers) {
        const s = l.slots[i], R = l.R;
        if (R > 0 && (d < R || dp < R * 0.6)) {
          if (s.state === 'idle') {
            const file = l.spec.kind === 'buildings' || l.spec.kind === 'bdetail' ? c.file : l.spec.kind === 'walls' ? c.wallFile : c.roadFile;
            if (!file) { s.state = 'empty'; continue; }
            s.state = 'queued';
            l.nQueued++;
            s.job = this.pool.submit({ ci: c.ci, cj: c.cj, file, kind: l.spec.kind, affinity: c.affinity, priority: 0 });
          }
          if (s.state === 'queued' && s.job) {
            if (visible === null) {
              this.box.min.set(c.x0, -50, -c.y1); this.box.max.set(c.x1, 400, -c.y0);
              visible = this.frustum.intersectsBox(this.box);
            }
            s.job.priority = Math.min(d * (visible ? 0.6 : 1), dp * 0.9) * l.spec.bias;
          }
        } else if (R <= 0 || (d > R * 1.25 + 60 && dp > R * 0.8 + 60)) {
          this.evict(l, i);
        }
      }
    }
    this.pool.reprioritize();
    for (const l of this.layers) l.spec.update?.(camera);
  }

  /** Drop the given layers' chunks that touch a rectangle (local metres) so they generate again (structure edits). */
  invalidate(kinds: LayerKind[], x0: number, y0: number, x1: number, y1: number): void {
    for (const l of this.layers) {
      if (!kinds.includes(l.spec.kind)) continue;
      for (let i = 0; i < this.cells.length; i++) {
        const c = this.cells[i];
        if (c.x1 < x0 || c.x0 > x1 || c.y1 < y0 || c.y0 > y1) continue;
        this.evict(l, i);
      }
    }
  }

  /** Upload finished chunks within the frame budget (call every frame). */
  pump(): void {
    this.uploadedFrame = 0;
    this.attachedFrame = 0;
    if (!this.uploads.length) return;
    this.uploads.sort((a, b) => this.cells[a.cell].dist * a.layer.spec.bias - this.cells[b.cell].dist * b.layer.spec.bias);
    const budget = this.q.uploadMB * 1048576;
    let made = 0;
    while (this.uploads.length && made < this.q.maxNewMeshesPerFrame) {
      const u = this.uploads[0];
      if (made > 0 && this.uploadedFrame + u.bytes > budget) break;
      this.uploads.shift();
      const s = u.layer.slots[u.cell];
      if (s.state !== 'queued') continue;     // evicted meanwhile
      this.attach(u.layer, u.cell, u.r);
      this.uploadedFrame += u.bytes;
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
    const i = this.index.get(job.ci * 4096 + job.cj);
    const l = this.byKind.get(job.kind);
    if (i === undefined || !l) return;
    const s = l.slots[i];
    if (s.job !== job) return;                  // stale
    if (r.type === 'cancelled') return;
    if (r.type === 'error') {
      console.error(`${job.kind} chunk ${job.ci},${job.cj}: ${r.message}`);
      s.state = 'idle'; s.job = null; l.nQueued--;
      return;
    }
    if (r.fetchMs > 0) { this.fetchMs += r.fetchMs; this.fetchCount++; this.packBytes += r.fetchBytes; }
    const g = l.spec.gen(r);
    if (!g) { s.state = 'empty'; s.job = null; l.nQueued--; return; }
    l.genMs += g.ms; l.genItems += g.items; l.genCount++;
    this.uploads.push({ layer: l, cell: i, r, bytes: l.spec.bytes(r) });
  }

  private attach(l: Layer, i: number, r: GenChunkResult): void {
    const s = l.slots[i], c = this.cells[i];
    const a = l.spec.attach(c, r);
    s.job = null;
    l.nQueued--;
    if (!a) { s.state = 'empty'; return; }
    for (const o of a.objects) {
      o.matrixAutoUpdate = false;
      o.updateMatrix();
      this.scene.add(o);
    }
    s.att = a; s.state = 'ready';
    l.nReady++; l.nItems += a.items; l.nTris += a.tris; l.nBytes += a.bytes;
    memory.add(l.spec.memKind, a.bytes);
  }

  private evict(l: Layer, i: number): void {
    const s = l.slots[i];
    if (s.state === 'idle') return;
    if (s.state === 'queued') {
      if (s.job) this.pool.cancel(s.job);
      l.nQueued--;
    } else if (s.state === 'ready' && s.att) {
      const a = s.att;
      l.nReady--; l.nItems -= a.items; l.nTris -= a.tris; l.nBytes -= a.bytes;
      for (const o of a.objects) {
        this.scene.remove(o);
        if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments) o.geometry.dispose();
      }
      l.spec.detach?.(this.cells[i], a);
      memory.remove(l.spec.memKind, a.bytes);
    }
    s.state = 'idle'; s.job = null; s.att = null;
  }
}

function rectDist(c: { x0: number; y0: number; x1: number; y1: number }, x: number, y: number): number {
  const dx = Math.max(c.x0 - x, 0, x - c.x1), dy = Math.max(c.y0 - y, 0, y - c.y1);
  return Math.hypot(dx, dy);
}
