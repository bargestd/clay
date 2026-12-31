// Occlusion (Quality.occlusion): which of the city's drawn objects are wholly behind the buildings near the camera.
// The building chunks' occluders (src/gen/occluders.ts) and the objects' boxes go to a worker once, as they arrive;
// each frame with no request in flight the camera's matrix goes to it (src/workers/vis.worker.ts, wasm/accra-vis),
// and its answer, a byte a box, is applied to the main view only (src/render/mainCull.ts): shadows, the reflection
// probe and picking still see everything.
//
// The answer is a frame or two old when it is applied. With the core's list (Quality.seen) it is still right then: the walls' edges are
// pulled in by as far as the eye may have gone meanwhile, and the walls drawn over a wider view than the camera's, by as far as it may
// have turned (its own pace of late says how far); beyond that the answer is not used (src/core/scene `holds`). Without the list, as
// before it: the boxes are judged grown by 1.5 m, and nothing is left out while the camera is more than 1.5 m from where it was asked.
// Above 100 m nothing is asked at all (measured 8 Nov 2026: 1% of draws hidden at 150 m, none at 600 m).
//
// Cost on the page: one small message a frame and a flag a hidden object (src/render/mainCull.ts); the boxes once an
// object arrives. In the worker: the walls in range and in view, drawn at 512 x 256.
import * as THREE from 'three';
import { drawn, type Asked, type Shades } from '../core/scene';
import { mainCull } from './mainCull';
import { solidWalls } from './solidWalls';
import type { VisAnswer, VisRequest } from '../workers/vis.worker';

/** objects judged where the core's list is off (Quality.seen 0; with it on, everything drawn is: src/core/scene): the streamed city's meshes (the drains' stencil masks, cables and anything three cannot bound are not) */
const PREFIXES = ['chunk_', 'hero_', 'heroglass_', 'herodetail_', 'landmark_', 'landmarkglass_', 'struct_', 'structdecal_', 'walls_', 'roads_', 'decals_', 'detail_', 'drains_', 'hedges_', 'hedgecards_'];
/** the buffer the occluders are drawn into */
const BUF_W = 512, BUF_H = 256;
/** boxes are judged this much bigger, and an answer is used only this near where it was asked (m) */
const SLACK = 1.5;
/** with the core's list the boxes are true and the walls' edges are drawn in instead, by as far as the eye may have gone: at least this along the ground, and up or down (m) */
const LEAST = 0.06, LEAST_UP = 0.02;
/** and the walls are drawn over a wider view than the camera's, by as far as it may have turned: at least and at most this (radians). Past it only what goes on over the side of that view is drawn again (src/core/scene holds) */
const LEAST_TURN = 0.03, MOST_TURN = 0.25;
/** no occlusion above this height over the ground (m) */
const MAX_AGL = 100;
const NO_ENDS = new Float32Array(0);
/** the keys of what stands (`standing`) go down from here: under the landmarks' and the compound walls' */
const SOLID_KEYS = -1_900_000_000;
/** the ground's heights that go to the worker for the shadows' feet: this far apart (m), so many each way round the camera, again after it has gone this far (m) */
const GROUND_STEP = 128, GROUND_N = 96, GROUND_AGAIN = 1800;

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
  private readonly msg = { type: 'cull' as const, seq: 0, vp: new Float32Array(16), x: 0, y: 0, z: 0, range: 0, side: 0, up: 0, turn: 0, sun: new Float32Array(3), ends: NO_ENDS };
  /** the eye's own pace along the ground, up or down (m a frame), and round (radians) */
  pace = 0;
  private rise = 0;
  spin = 0;
  private readonly lastBack = new THREE.Vector3();
  private readonly back = new THREE.Vector3();
  private asked: Asked | null = null;
  /** the sun and its cascades, where it casts (src/render/lighting): what stands where no shadow of it is seen is asked for with the rest, from any height */
  sun: { dir: THREE.Vector3; ends: Float32Array; steps: number } | null = null;
  /** the ground's heights, many at once (x east, y north), and a number that goes up as it is changed */
  ground: { heights: (xy: Float64Array) => ArrayLike<number>; version: () => number } | null = null;
  private groundAt: { x: number; z: number; v: number } | null = null;
  private shades: Shades | null = null;
  private readonly lastAt = new THREE.Vector3();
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
    if (drawn.on) return;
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

  /** a hand-built model's solid upright walls (wasm/accra-tops uprights.rs), by a key below 0, as it is drawn (src/render/landmarks.ts): what stands behind them is left out too
   *  (30 Dec 2026: before the mall's front 277 of High's 405 draws had no pixel in the picture, the mall itself hiding nothing) */
  addWalls(key: number, walls: Float32Array): void { if (this.worker) this.post({ type: 'walls', key, data: walls }); }
  /** Something solid that stands still (its own mesh, corners where the geometry has them, no hole cut in it by its shader): its upright walls hide what is behind them, from outside and, by those that face in, from within, so a room
   *  with a window shows the city by the window alone. Not asked of everything drawn by itself: whether a shader leaves holes cannot be told from it. False takes it out again; moved, it is told again */
  standing(o: THREE.Mesh, on = true): void {
    if (!this.worker) return; let key = this.solids.get(o); if (key !== undefined) this.post({ type: 'drop', key }); if (!on) { this.solids.delete(o); return; }
    const a = o.geometry.attributes.position as THREE.BufferAttribute | THREE.InterleavedBufferAttribute, ix = o.geometry.index; if (!ix) return;
    const whole = (a as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute ? (a as THREE.InterleavedBufferAttribute).data : a as THREE.BufferAttribute, size = 'stride' in whole ? whole.stride : whole.itemSize;
    if (a.normalized || ('offset' in a && a.offset !== 0) || !(whole.array instanceof Int16Array || whole.array instanceof Float32Array)) return;
    if (key === undefined) this.solids.set(o, (key = SOLID_KEYS - ++this.solidN)); o.updateWorldMatrix(true, false);
    const pos = whole.array.slice(), idx = (ix.array as Uint16Array | Uint32Array).slice(), m = new Float32Array(o.matrixWorld.elements); this.post({ type: 'solid', key, pos, size, idx, m }, [pos.buffer, idx.buffer, m.buffer]);
  }
  private readonly solids = new Map<THREE.Mesh, number>(); private solidN = 0;
  dropWalls(key: number): void { if (this.worker) this.post({ type: 'drop', key }); }

  removeChunk(key: number): void {
    solidWalls.remove(key);
    if (this.worker) this.post({ type: 'drop', key });
  }

  /** once a frame, before the render: boxes that arrived, then a request if none is in flight */
  update(camera: THREE.PerspectiveCamera, agl: number): void {
    if (!this.worker) return;
    if (!drawn.on) this.flush();
    // an answer asked too far from here is not used
    if (mainCull.hidden.size && camera.position.distanceToSquared(this.usedAt) > SLACK * SLACK) mainCull.hidden.clear();
    // (how far it goes in the frames an answer takes, and the frame it is used in: the walls' edges are drawn in by that much. A jump is no pace)
    const p = camera.position, step = Math.hypot(p.x - this.lastAt.x, p.z - this.lastAt.z), rise = Math.abs(p.y - this.lastAt.y); this.lastAt.copy(p);
    if (step < SLACK && rise < SLACK) { this.pace = Math.max(step, this.pace * 0.9); this.rise = Math.max(rise, this.rise * 0.9); }
    camera.updateMatrixWorld(); this.back.setFromMatrixColumn(camera.matrixWorld, 2); this.spin = Math.max(this.back.angleTo(this.lastBack), this.spin * 0.9); this.lastBack.copy(this.back);
    if (this.inFlight) return;
    const sun = drawn.on && this.ground ? this.sun : null;
    if ((agl > MAX_AGL && !sun) || !this.enabled) { this.forget(); return; }
    if (sun) this.lay(p);
    this.vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const m = this.msg;
    m.seq = ++this.seq;
    m.vp.set(this.vp.elements);
    m.x = camera.position.x; m.y = camera.position.y; m.z = camera.position.z;
    m.range = this.range;
    // (the frames an answer takes and is used in; and those a cascade drawn by it stands)
    const k = sun ? 3 + sun.steps : 4;
    m.side = drawn.on ? Math.min(SLACK, Math.max(LEAST, this.pace * k)) : 0; m.up = drawn.on ? Math.min(SLACK, Math.max(LEAST_UP, this.rise * k)) : 0;
    m.turn = drawn.on ? Math.min(MOST_TURN, Math.max(LEAST_TURN, this.spin * k)) : 0;
    if (sun) { m.sun[0] = sun.dir.x; m.sun[1] = sun.dir.y; m.sun[2] = sun.dir.z; m.ends = new Float32Array(sun.ends); } else m.ends = NO_ENDS;
    this.asked = drawn.asking(camera, m.side, m.up, m.turn);
    this.shades = sun ? { eye: this.asked, sx: m.sun[0], sy: m.sun[1], sz: m.sun[2], ends: m.ends } : null;
    this.askAt.copy(camera.position);
    const c = drawn.on ? drawn.changes(m.seq) : null;
    if (c) { if (c.gone.length) this.post({ type: 'free', ids: c.gone }, [c.gone.buffer]); if (c.ids.length) this.post({ type: 'boxes', ids: c.ids, boxes: c.boxes, casts: c.casts }, [c.ids.buffer, c.boxes.buffer, c.casts.buffer]); }
    this.inFlight = true;
    this.worker.postMessage(m);
  }

  /** the ground round here to the worker, where it has none of it, or it was changed */
  private lay(p: THREE.Vector3): void {
    const g = this.ground!, at = this.groundAt, v = g.version(); if (at && at.v === v && Math.abs(p.x - at.x) < GROUND_AGAIN && Math.abs(p.z - at.z) < GROUND_AGAIN) return;
    const x0 = Math.round(p.x / GROUND_STEP - GROUND_N / 2) * GROUND_STEP, z0 = Math.round(p.z / GROUND_STEP - GROUND_N / 2) * GROUND_STEP, xy = new Float64Array(GROUND_N * GROUND_N * 2);
    for (let j = 0, k = 0; j < GROUND_N; j++) for (let i = 0; i < GROUND_N; i++) { xy[k++] = x0 + i * GROUND_STEP; xy[k++] = -(z0 + j * GROUND_STEP); }
    const heights = Float32Array.from(g.heights(xy)); this.groundAt = { x: p.x, z: p.z, v }; this.post({ type: 'ground', x0, z0, step: GROUND_STEP, nx: GROUND_N, heights }, [heights.buffer]);
  }

  stats(): { judged: number; hidden: number; walls: number; buildings: number; chunks: number; ms: number } {
    return { judged: drawn.on ? drawn.stats()!.judged : this.ids.size, ...this.last };
  }

  private answer(a: VisAnswer): void {
    if (a.seq !== this.seq) return;
    this.inFlight = false;
    if (!this.enabled) return;
    while (this.freeing.length) this.free.push(this.freeing.pop()!);
    this.last = { hidden: a.hidden, walls: a.walls, buildings: a.buildings, chunks: a.chunks, ms: +a.ms.toFixed(3) };
    this.usedAt.copy(this.askAt); 
    if (drawn.on) { drawn.answer(a.seq, a.out, this.asked!); if (a.shades && this.shades) drawn.answerShades(a.seq, a.shades, this.shades); this.used = true; return; }
    const h = mainCull.hidden;
    h.clear();
    const out = a.out;
    for (let i = 0; i < out.length; i++) {
      if (out[i] !== 1) continue;
      const o = this.objs[i];
      if (o) h.add(o);
    }
  }

  private used = false;
  private forget(): void { mainCull.hidden.clear(); if (this.used) { drawn.forget(); this.used = false; } }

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
