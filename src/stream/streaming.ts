// Chunk streaming (docs/ARCHITECTURE.md §7.2-7.3): distance-first like the reference viewer, plus frustum priority and
// a prefetch point along the velocity vector so streaming stays ahead of the camera. Generation runs in the worker
// pool; finished chunks are uploaded under a per-frame byte budget to keep frames under 33 ms.
import * as THREE from 'three';
import type { Manifest } from '../data/manifest';
import type { Frame } from '../geo/frame';
import type { ChunkMesh } from '../gen/buildings';
import type { GenPool, Job } from '../workers/pool';
import type { GenResponse } from '../workers/protocol';
import type { Quality } from '../core/quality';
import { memory } from './memory';

type State = 'idle' | 'queued' | 'ready' | 'empty';

interface Chunk {
  ci: number;
  cj: number;
  x0: number; y0: number; x1: number; y1: number;
  file: string;
  affinity: number;
  state: State;
  job: Job | null;
  mesh: THREE.Mesh | null;
  bytes: number;
  buildings: number;
  tris: number;
  dist: number;
}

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
}

const PREFETCH_SECONDS = 6;

export class Streaming {
  private chunks: Chunk[] = [];
  private byKey = new Map<number, Chunk>();
  private uploads: { chunk: Chunk; mesh: ChunkMesh }[] = [];
  private loadR: number;
  private uploadedFrame = 0;
  attachedFrame = 0;
  packBytes = 0;
  // running totals so stats() is O(1) and allocation-free per frame
  private nReady = 0;
  private nQueued = 0;
  private nBuildings = 0;
  private nTris = 0;
  private nBytes = 0;
  private genMs = 0;
  private genBuildings = 0;
  private genCount = 0;
  private fetchMs = 0;
  private fetchCount = 0;
  private readonly frustum = new THREE.Frustum();
  private readonly box = new THREE.Box3();
  private readonly m4 = new THREE.Matrix4();
  readonly totalBuildings: number;
  onChunkReady: (ci: number, cj: number) => void = () => {};

  constructor(private readonly frame: Frame, manifest: Manifest, private readonly pool: GenPool, private readonly scene: THREE.Scene,
    private readonly material: THREE.Material, private readonly q: Quality) {
    this.loadR = q.minLoadRadius;
    let total = 0;
    const per = frame.chunksPerPack;
    for (const p of manifest.packs) {
      total += p.buildings;
      for (let a = 0; a < per; a++) {
        for (let b = 0; b < per; b++) {
          const ci = p.i * per + a, cj = p.j * per + b;
          const [x0, y0, x1, y1] = frame.chunkBounds(ci, cj);
          const c: Chunk = { ci, cj, x0, y0, x1, y1, file: p.file, affinity: p.j * 64 + p.i, state: 'idle', job: null, mesh: null,
            bytes: 0, buildings: 0, tris: 0, dist: Infinity };
          this.chunks.push(c);
          this.byKey.set(ci * 4096 + cj, c);
        }
      }
    }
    this.totalBuildings = total;
    pool.onResult = (r, job) => this.onResult(r, job);
  }

  get loadRadius(): number { return this.loadR; }

  /** Recompute the wanted set (call at ~4 Hz). Camera position and velocity are in three.js axes. */
  update(camera: THREE.PerspectiveCamera, velocity: THREE.Vector3, agl: number): void {
    const cx = camera.position.x, cy = -camera.position.z;
    this.loadR = Math.min(Math.max(this.q.minLoadRadius + agl * 2.2, this.q.minLoadRadius), this.q.maxLoadRadius);
    const speed = Math.hypot(velocity.x, velocity.z);
    const px = cx + velocity.x * PREFETCH_SECONDS, py = cy - velocity.z * PREFETCH_SECONDS;
    const prefetch = speed > 15;
    this.m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.m4);
    const R = this.loadR;
    for (const c of this.chunks) {
      const d = rectDist(c, cx, cy);
      const dp = prefetch ? rectDist(c, px, py) : Infinity;
      c.dist = d;
      const want = d < R || dp < R * 0.6;
      if (want) {
        if (c.state === 'idle') {
          c.state = 'queued';
          this.nQueued++;
          c.job = this.pool.submit({ ci: c.ci, cj: c.cj, file: c.file, affinity: c.affinity, priority: 0 });
        }
        if (c.state === 'queued' && c.job) {
          this.box.min.set(c.x0, -50, -c.y1); this.box.max.set(c.x1, 400, -c.y0);
          const visible = this.frustum.intersectsBox(this.box);
          c.job.priority = Math.min(d * (visible ? 0.6 : 1), dp * 0.9);
        }
      } else if (d > R * 1.25 && dp > R * 0.8) {
        this.evict(c);
      }
    }
    this.pool.reprioritize();
  }

  /** Upload finished chunks within the frame budget (call every frame). */
  pump(): void {
    this.uploadedFrame = 0;
    this.attachedFrame = 0;
    if (!this.uploads.length) return;
    this.uploads.sort((a, b) => a.chunk.dist - b.chunk.dist);
    const budget = this.q.uploadMB * 1048576;
    let made = 0;
    while (this.uploads.length && made < this.q.maxNewMeshesPerFrame) {
      const { chunk, mesh } = this.uploads[0];
      const bytes = mesh.positions.byteLength + mesh.uvs.byteLength + mesh.colors.byteLength + mesh.indices.byteLength;
      if (made > 0 && this.uploadedFrame + bytes > budget) break;
      this.uploads.shift();
      if (chunk.state !== 'queued') continue;     // evicted meanwhile
      this.attach(chunk, mesh, bytes);
      this.uploadedFrame += bytes;
      this.attachedFrame++;
      made++;
    }
  }

  idle(): boolean {
    return this.uploads.length === 0 && this.pool.queued === 0 && this.pool.inFlight === 0 && this.nQueued === 0;
  }

  stats(): StreamStats {
    return {
      ready: this.nReady, queued: this.nQueued, inFlight: this.pool.inFlight, uploadsPending: this.uploads.length,
      buildings: this.nBuildings, tris: this.nTris,
      geometryMB: this.nBytes / 1048576, uploadedMBFrame: this.uploadedFrame / 1048576, loadRadius: this.loadR,
      genMsAvg: this.genCount ? this.genMs / this.genCount : 0,
      usPerBuilding: this.genBuildings ? (this.genMs * 1000) / this.genBuildings : 0,
      fetchMsAvg: this.fetchCount ? this.fetchMs / this.fetchCount : 0,
    };
  }

  private onResult(r: GenResponse, job: Job): void {
    const c = this.byKey.get(job.ci * 4096 + job.cj);
    if (!c || c.job !== job) return;          // stale
    if (r.type === 'cancelled') return;
    if (r.type === 'error') {
      console.error(`chunk ${job.ci},${job.cj}: ${r.message}`);
      c.state = 'idle'; c.job = null; this.nQueued--;
      return;
    }
    if (r.fetchMs > 0) { this.fetchMs += r.fetchMs; this.fetchCount++; this.packBytes += r.fetchBytes; }
    if (!r.mesh) { c.state = 'empty'; c.job = null; this.nQueued--; return; }
    this.genMs += r.mesh.genMs; this.genBuildings += r.mesh.buildings; this.genCount++;
    this.uploads.push({ chunk: c, mesh: r.mesh });
  }

  private attach(c: Chunk, m: ChunkMesh, bytes: number): void {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(m.positions, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(m.uvs, 2));
    g.setAttribute('color', new THREE.BufferAttribute(m.colors, 3, true));
    g.setIndex(new THREE.BufferAttribute(m.indices, 1));
    const b = m.bounds;
    g.boundingBox = new THREE.Box3(new THREE.Vector3(b[0], b[1], b[2]), new THREE.Vector3(b[3], b[4], b[5]));
    g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
    const mesh = new THREE.Mesh(g, this.material);
    mesh.matrixAutoUpdate = false;
    mesh.name = `chunk_${c.ci}_${c.cj}`;
    this.scene.add(mesh);
    c.mesh = mesh; c.state = 'ready'; c.job = null;
    c.bytes = bytes; c.buildings = m.buildings; c.tris = m.indices.length / 3;
    this.nQueued--; this.nReady++; this.nBuildings += c.buildings; this.nTris += c.tris; this.nBytes += bytes;
    memory.add('buildings', bytes);
    this.onChunkReady(c.ci, c.cj);
  }

  private evict(c: Chunk): void {
    if (c.state === 'empty' || c.state === 'idle') return;
    if (c.state === 'queued') {
      if (c.job) this.pool.cancel(c.job);
      this.nQueued--;
    } else if (c.state === 'ready') {
      this.nReady--; this.nBuildings -= c.buildings; this.nTris -= c.tris; this.nBytes -= c.bytes;
    }
    if (c.mesh) {
      this.scene.remove(c.mesh);
      c.mesh.geometry.dispose();
      memory.remove('buildings', c.bytes);
      c.mesh = null;
    }
    c.state = 'idle'; c.job = null; c.bytes = 0; c.buildings = 0; c.tris = 0;
  }
}

function rectDist(c: { x0: number; y0: number; x1: number; y1: number }, x: number, y: number): number {
  const dx = Math.max(c.x0 - x, 0, x - c.x1), dy = Math.max(c.y0 - y, 0, y - c.y1);
  return Math.hypot(dx, dy);
}
