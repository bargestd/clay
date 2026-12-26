// Occlusion (Quality.occlusion): which of the city's drawn objects are wholly behind the buildings near the camera.
// The building chunks' occluders (src/gen/occluders.ts) and the objects' boxes go to a worker once, as they arrive;
// each frame with no request in flight the camera's matrix goes to it (src/workers/vis.worker.ts, wasm/accra-vis),
// and its answer, a byte a box, is applied to the main view only (src/render/mainCull.ts): shadows, the reflection
// probe and picking still see everything.
//
// The answer is a frame or two old when it is applied. Turning does not spoil it (what hides what depends on where the
// eye is, not where it looks; a box outside the view at the request is never called hidden), moving does: the boxes
// are judged grown by 1.5 m, and nothing is left out while the camera is more than 1.5 m from where the answer was
// asked. Above 100 m nothing is asked at all (measured 8 Nov 2026: 1% of draws hidden at 150 m, none at 600 m).
//
// Cost on the page: one small message a frame and a flag a hidden object (src/render/mainCull.ts); the boxes once an
// object arrives. In the worker: the walls in range and in view, drawn at 512 x 256.
import * as THREE from 'three';
import { mainCull } from './mainCull';
import { solidWalls } from './solidWalls';
import type { VisAnswer, VisRequest } from '../workers/vis.worker';

/** objects judged: the streamed city's meshes (the drains' stencil masks, cables and anything three cannot bound are not) */
const PREFIXES = ['chunk_', 'hero_', 'heroglass_', 'herodetail_', 'landmark_', 'landmarkglass_', 'struct_', 'structdecal_', 'walls_', 'roads_', 'decals_', 'detail_', 'drains_', 'hedges_'];
/** the buffer the occluders are drawn into */
const BUF_W = 512, BUF_H = 256;
/** boxes are judged this much bigger, and an answer is used only this near where it was asked (m) */
const SLACK = 1.5;
/** no occlusion above this height over the ground (m) */
const MAX_AGL = 100;

export class Occlusion {
  private worker: Worker | null = null;
  private range = 0;
  /** id by object, object by id; ids are reused */
  private readonly ids = new Map<THREE.Object3D, number>();
  private readonly objs: (THREE.Object3D | null)[] = [];
  private readonly free: number[] = [];
  /** ids dropped since the last answer: reused only after it, so an answer never lands on the wrong object */
  private readonly freeing: number[] = [];
  private readonly adds: THREE.Object3D[] = [];
  private readonly drops: number[] = [];
  private readonly box = new THREE.Box3();
  private inFlight = false;
  private seq = 0;
  /** where the camera was when the request in flight, and the answer applied, were asked */
  private readonly askAt = new THREE.Vector3();
  private readonly usedAt = new THREE.Vector3();
  private readonly vp = new THREE.Matrix4();
  private readonly msg = { type: 'cull' as const, seq: 0, vp: new Float32Array(16), x: 0, y: 0, z: 0, range: 0, focal: 0 };
  private last = { hidden: 0, walls: 0, buildings: 0, chunks: 0, ms: 0 };

  get on(): boolean { return this.worker !== null; }

  /** a switch for measuring (the same page with and without): off asks nothing and leaves nothing out */
  enabled = true;

  /** `range`: Quality.occlusion (m; 0 = off: no worker, nothing a frame) */
  start(scene: THREE.Scene, range: number): void {
    if (range <= 0 || this.worker) return;
    this.range = range;
    const w = this.worker = new Worker(new URL('../workers/vis.worker.ts', import.meta.url), { type: 'module', name: 'vis' });
    w.onmessage = (e: MessageEvent) => this.answer(e.data as VisAnswer);
    this.post({ type: 'init', w: BUF_W, h: BUF_H });
    const add = (ob: THREE.Object3D) => ob.traverse((o) => { if (this.judged(o)) this.adds.push(o); });
    scene.traverse((o) => { if (this.judged(o)) this.adds.push(o); });
    scene.addEventListener('childadded', (e) => add(e.child));
    scene.addEventListener('childremoved', (e) => e.child.traverse((o) => this.remove(o)));
  }

  /** a building chunk's occluders arrived (src/stream/layers.ts); `ox`, `oy` its centre (m; x east, y north) */
  addChunk(key: number, ox: number, oy: number, data: Int16Array | null | undefined): void {
    if (!data || !data.length) return;
    // (and for the vehicles behind them: a copy, this one goes to the worker)
    if (solidWalls.on) solidWalls.add(key, { ox, oy, rings: data.slice() });
    if (!this.worker) return;
    this.post({ type: 'chunk', key, ox, oy, data }, [data.buffer]);
  }

  removeChunk(key: number): void {
    solidWalls.remove(key);
    if (this.worker) this.post({ type: 'drop', key });
  }

  /** once a frame, before the render: boxes that arrived, then a request if none is in flight */
  update(camera: THREE.PerspectiveCamera, agl: number): void {
    if (!this.worker) return;
    this.flush();
    // an answer asked too far from here is not used
    if (mainCull.hidden.size && camera.position.distanceToSquared(this.usedAt) > SLACK * SLACK) mainCull.hidden.clear();
    if (this.inFlight) return;
    if (agl > MAX_AGL || !this.enabled) { mainCull.hidden.clear(); return; }
    camera.updateMatrixWorld();
    this.vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const m = this.msg;
    m.seq = ++this.seq;
    m.vp.set(this.vp.elements);
    m.x = camera.position.x; m.y = camera.position.y; m.z = camera.position.z;
    m.range = this.range;
    m.focal = (BUF_H / 2) * camera.projectionMatrix.elements[5];
    this.askAt.copy(camera.position);
    this.inFlight = true;
    this.worker.postMessage(m);
  }

  stats(): { judged: number; hidden: number; walls: number; buildings: number; chunks: number; ms: number } {
    return { judged: this.ids.size, ...this.last };
  }

  private answer(a: VisAnswer): void {
    if (a.seq !== this.seq) return;
    this.inFlight = false;
    if (!this.enabled) return;
    while (this.freeing.length) this.free.push(this.freeing.pop()!);
    this.last = { hidden: a.hidden, walls: a.walls, buildings: a.buildings, chunks: a.chunks, ms: +a.ms.toFixed(3) };
    const h = mainCull.hidden;
    h.clear();
    this.usedAt.copy(this.askAt);
    const out = a.out;
    for (let i = 0; i < out.length; i++) {
      if (out[i] !== 1) continue;
      const o = this.objs[i];
      if (o) h.add(o);
    }
  }

  private judged(o: THREE.Object3D): boolean {
    const m = o as THREE.Mesh;
    if (!m.isMesh || o.frustumCulled === false || (o as THREE.SkinnedMesh).isSkinnedMesh) return false;
    if ((m.geometry as THREE.InstancedBufferGeometry).isInstancedBufferGeometry && !(o as THREE.InstancedMesh).isInstancedMesh) return false;
    for (const p of PREFIXES) if (o.name.startsWith(p)) return true;
    return false;
  }

  /** boxes of the objects that arrived since the last frame (their matrices are set by now), in one message */
  private flush(): void {
    if (this.drops.length) {
      this.post({ type: 'free', ids: new Uint32Array(this.drops) });
      this.drops.length = 0;
    }
    if (!this.adds.length) return;
    const ids: number[] = [], boxes: number[] = [];
    for (const o of this.adds) {
      if (!o.parent || this.ids.has(o)) continue;
      o.updateWorldMatrix(true, false);
      const im = o as THREE.InstancedMesh;
      if (im.isInstancedMesh) {
        if (!im.boundingBox) im.computeBoundingBox();
        this.box.copy(im.boundingBox!);
      } else {
        const g = (o as THREE.Mesh).geometry;
        if (!g.boundingBox) g.computeBoundingBox();
        this.box.copy(g.boundingBox!);
      }
      if (this.box.isEmpty()) continue;
      this.box.applyMatrix4(o.matrixWorld).expandByScalar(SLACK);
      const id = this.free.pop() ?? this.objs.length;
      this.objs[id] = o;
      this.ids.set(o, id);
      ids.push(id);
      boxes.push(this.box.min.x, this.box.min.y, this.box.min.z, this.box.max.x, this.box.max.y, this.box.max.z);
    }
    this.adds.length = 0;
    if (ids.length) this.post({ type: 'boxes', ids: new Uint32Array(ids), boxes: new Float32Array(boxes) });
  }

  private remove(o: THREE.Object3D): void {
    const id = this.ids.get(o);
    if (id === undefined) return;
    this.ids.delete(o);
    this.objs[id] = null;
    this.freeing.push(id);
    this.drops.push(id);
    mainCull.hidden.delete(o);
  }

  private post(m: VisRequest, transfer?: Transferable[]): void {
    this.worker!.postMessage(m, transfer ?? []);
  }
}

/** the one the game uses: main.ts starts it, the building layer hands it the occluders */
export const occlusion = new Occlusion();
