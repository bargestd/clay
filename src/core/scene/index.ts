// The list of everything drawn, and who sees it (docs/core/README.md parts 1 and 2; Quality.seen). Whatever is put anywhere in the scene is in it, by itself: no name to join, no call to
// remember. Each thing has its boxes in Rust (wasm/accra-core), one for each square of the ground it has anything in; a frame, one call says which things have none of theirs in the picture,
// or only behind walls (the occlusion worker has the same boxes: src/render/occlusion.ts), and those are left out of the main view (src/render/mainCull.ts). They still cast, and the
// reflection picture and the picker still have them.
//
// What it goes by: a mesh's corners, a kind's copies by their matrices, both as they are now: what moves, is filled again or is given other geometry is boxed again before the next picture.
// Drawn as ever: what nobody can box (a plain mesh out of three's own test, copies placed by attributes of their own, skins), what is drawn over everything (no depth test), copies whose
// shader puts their corners somewhere else (read from the shader itself: ./corners.ts), and what says so. On the thing, or on its material for all that wear it:
//   core(mesh, { seen: 'always', why: '...' })     its shader puts it somewhere else than its corners say
//   core(mesh, { room: 3, why: '...' })            its shader moves it that far (m) from where its corners are; better said in the shader, on the line that does it: /* core: room 3 */
//   core(mesh, { bounds: box, why: '...' })        it knows where it is; told again when that changes
//
// Cost: a frame, a look at whether each thing changed (some µs), the call (some µs), a flag a thing out of sight. What arrives is boxed whole at once and cut into squares under a budget.
import * as THREE from 'three';
import init, { Core } from '../../wasm/core/accra_core.js';
import { corners, readShaders, shaders } from './corners';
import { onPlaced } from '../../render/stillMatrices';
import { castsAsIs, copiesOf, tellOf, tells, unwatch, watch } from './told';
export { castApart, castCopies } from './told';

export interface Opt {
  /** never left out of the main view */
  seen?: 'always';
  /** its shader moves it no farther than this from where its corners are (m) */
  room?: number;
  /** where it is, in the world: for what the core cannot read (copies placed by attributes of their own). null: nowhere now */
  bounds?: THREE.Box3 | null;
  why: string;
}
type Drawn = THREE.Mesh & { row_?: number; opt_?: Opt };
type Worn = THREE.Material & { opt_?: Opt };
type Inst = THREE.InstancedMesh & Drawn;

const ALWAYS = 0, MESH = 1, COPIES = 2, TOLD = 3, BALL = 4;
/** copies and corners boxed in one frame at most (some 0.2 ms); what is left over is drawn as ever, or by its whole box, until its turn */
const COPIES_A_FRAME = 12000, CORNERS_A_FRAME = 30000;
const KINDS = new Map<unknown, [kind: number, scale: number]>([[Float32Array, [0, 1]], [Int16Array, [1, 1 / 32767]], [Uint16Array, [2, 1 / 65535]], [Int8Array, [3, 1 / 127]], [Uint8Array, [4, 1 / 255]]]);

/** what a new thing says of itself: only where it is not what the core takes it for, with why */
export function core(o: THREE.Object3D | THREE.Material, opt: Opt): void {
  (o as Drawn).opt_ = opt; if ((o as THREE.Material).isMaterial) return; const r = (o as Drawn).row_; if (r !== undefined) drawn.again(r);
}

/** what the occlusion's answer is held to: see `eye` below */
export interface Asked { x: number; y: number; z: number; bx: number; by: number; bz: number; tx: number; ty: number; side: number; up: number; cos: number }

/** what its answer about the shadows is held to: the sun's way, and the view depths each cascade is read between (m) */
export interface Shades { eye: Asked; sx: number; sy: number; sz: number; ends: Float32Array }

export class DrawnList {
  private c: Core | null = null;
  private memory: WebAssembly.Memory | null = null;
  private scene: THREE.Object3D | null = null;
  private readonly objs: (Drawn | null)[] = [];
  private readonly kind: number[] = [];
  private readonly geo: (THREE.BufferGeometry | null)[] = [];
  private readonly ver: number[] = [];
  private readonly count: number[] = [];
  /** whether it casts the sun's shadow, as last told */
  private readonly casts: boolean[] = [];
  /** 1: to be boxed; 2: boxed whole, still to be cut into squares */
  private readonly due: number[] = [];
  private world = new Float32Array(0);
  private readonly moved: number[] = [];
  /** rows something of which was written since the last frame (./told.ts), and each one's mark */
  private told: number[] = [];
  private toldNow: number[] = [];
  private readonly marked: boolean[] = [];
  /** things that are not three's own, looked at every frame; and those out of the scene's drawing (not `visible`), boxed when they come back */
  private readonly asks = new Set<number>();
  private readonly away = new Set<number>();
  /** what each row's corners or places are read from, to be let go of */
  private readonly from: (object | null)[][] = [];
  private readonly m = new Float32Array(16);
  private readonly vp = new THREE.Matrix4();
  /** why a thing is drawn as ever */
  private readonly why: string[] = [];
  /** how far its shader moves its corners (m), and the attributes that hold them where it is not `position` */
  private readonly room: number[] = [];
  private readonly of: (string[] | null)[] = [];
  /** things whose shader has not been made yet, and how many shaders there were when they were last asked about */
  private readonly unsure = new Set<number>();
  private asked = 0;
  private beat = 0;
  private pending = 0;
  private corners = 0;
  private copies = 0;
  /** where the eye was, which way it looked (the camera's own axis back) and its half angles as the answer in use was asked for, and how far it may go and turn before that no longer holds (m, m, cos): told with the answer */
  private readonly eye: Asked = { x: 0, y: 0, z: 0, bx: 0, by: 0, bz: 0, tx: 0, ty: 0, side: 0, up: 0, cos: 1 };
  /** what the shadows' answer in use was asked with, whether there is one, and whether the lists made of it are to be made again */
  private shades: Shades | null = null;
  private fresh = true;
  /** the casters left out of each cascade, by the answer in use */
  readonly unshaded: THREE.Object3D[][] = [];
  /** the last frame's: things out of sight, µs spent keeping the boxes and asking; casters left out of the first cascade, and of all */
  readonly last = { out: 0, keep: 0, look: 0, shade: 0, near: 0, none: 0 };
  /** a switch for measuring: off, everything is drawn as ever */
  enabled = true;
  get on(): boolean { return this.c !== null; }
  private readonly hearIn: ((o: THREE.Object3D) => void)[] = [];
  private readonly hearOut: ((o: THREE.Object3D) => void)[] = [];
  /** told of what comes into and goes out of something that is in the scene already, at any depth: the scene's own `childadded` tells of its direct children only, and what a system made
   *  later in its own group had no shadow and was drawn into the reflections (30 Dec 2026) */
  deep(comes: (o: THREE.Object3D) => void, goes: (o: THREE.Object3D) => void): void { this.hearIn.push(comes); this.hearOut.push(goes); }

  /** `side`: Quality.seen (m; 0: off, nothing is patched, nothing a frame) */
  async start(scene: THREE.Object3D, side: number, renderer: THREE.WebGLRenderer): Promise<void> {
    if (side <= 0 || this.scene) return;
    this.scene = scene; readShaders(renderer);
    this.memory = (await init()).memory; this.c = new Core(side);
    const P = THREE.Object3D.prototype, add = P.add, remove = P.remove, attach = P.attach, list = this;
    // (add and remove as they are, and what goes in or out noted: `clear` and `removeFromParent` go through them)
    P.add = function (this: THREE.Object3D, ...o: THREE.Object3D[]) { add.apply(this, o); if (list.within(this)) for (const x of o) if (x?.parent === this) { list.enter(x); if (this !== scene) for (const f of list.hearIn) f(x); } return this; };
    P.remove = function (this: THREE.Object3D, ...o: THREE.Object3D[]) { const mine = o.filter((x) => x?.parent === this); remove.apply(this, o); for (const x of mine) if (x.parent !== this) { list.leave(x); if (this !== scene) for (const f of list.hearOut) f(x); } return this; };
    P.attach = function (this: THREE.Object3D, o: THREE.Object3D) { attach.call(this, o); if (list.within(this)) { list.enter(o); if (this !== scene) for (const f of list.hearIn) f(o); } return this; };
    onPlaced((o) => { const r = (o as Drawn).row_; if (r !== undefined) this.moved.push(r); });
    // (of what is drawn as ever only whether it casts is of any use)
    tellOf((r, casts) => { if (casts) this.tell(r); else if (this.kind[r] !== ALWAYS || this.due[r]) this.again(r); });
    this.enter(scene); for (const f of this.hearIn) f(scene);
  }
  private within(o: THREE.Object3D | null): boolean { for (; o; o = o.parent) if (o === this.scene) return true; return false; }

  private enter(top: THREE.Object3D): void {
    top.traverse((x) => {
      const o = x as Drawn; if (!(o.isMesh || (o as unknown as THREE.Line).isLine || (o as unknown as THREE.Points).isPoints) || o.row_ !== undefined || !o.geometry) return;
      const r = o.row_ = this.c!.add(); this.objs[r] = o; this.kind[r] = ALWAYS; this.geo[r] = null; this.ver[r] = -1; this.count[r] = -1; this.due[r] = 1; this.casts[r] = false; this.from[r] = []; this.marked[r] = true; this.told.push(r);
      if (!tells(o)) this.asks.add(r);
      if (r * 16 + 16 > this.world.length) { const w = new Float32Array(Math.max(1024, r * 2) * 16); w.set(this.world); this.world = w; }
    });
  }
  private leave(top: THREE.Object3D): void {
    top.traverse((x) => { const o = x as Drawn, r = o.row_; if (r === undefined) return; o.row_ = undefined; this.objs[r] = null; this.geo[r] = null; this.unsure.delete(r); this.asks.delete(r); this.away.delete(r); unwatch(r, ...this.from[r]); this.from[r] = []; this.marked[r] = false; this.c!.drop_row(r); });
  }
  /** it says something else of itself, or its material draws it another way now */
  again(r: number): void { this.due[r] = 1; this.tell(r); }
  private tell(r: number): void { if (!this.marked[r]) { this.marked[r] = true; this.told.push(r); } }

  /** what it says of itself, or its material of all that wear it */
  private said(o: Drawn): Opt | undefined { return o.opt_ ?? ((Array.isArray(o.material) ? o.material[0] : o.material) as Worn | undefined)?.opt_; }
  /** what a thing is boxed by */
  private sort(o: Drawn, r: number): number {
    const opt = this.said(o); this.why[r] = ''; this.room[r] = opt?.room ?? 0; this.of[r] = null;
    const no = (why: string): number => { this.why[r] = why; return ALWAYS; };
    if (opt?.seen === 'always') return no(opt.why);
    if (opt && 'bounds' in opt) return TOLD;
    const l = o.material, inst = (o as Inst).isInstancedMesh;
    if ((o as unknown as THREE.SkinnedMesh).isSkinnedMesh || (o as unknown as THREE.BatchedMesh).isBatchedMesh || o.morphTargetInfluences?.length) return no('a skin, a batch or morphs');
    // (out of three's own test and with something waiting on its draw: put there to be drawn wherever the camera looks, as what is warmed at load is. Left out it would wait for ever)
    if (!o.frustumCulled && o.onAfterRender !== THREE.Object3D.prototype.onAfterRender) return no('something waits for its draw');
    if (!o.frustumCulled && !inst) return no('out of the shared tests, no place told');
    let sure = true;
    for (const m of Array.isArray(l) ? l : [l]) {
      if (!m) continue;
      if (!m.depthTest || (m.depthFunc !== THREE.LessEqualDepth && m.depthFunc !== THREE.LessDepth && m.depthFunc !== THREE.EqualDepth)) return no('drawn over what is nearer');
      if (opt?.room === undefined && (inst ? !o.frustumCulled : true)) { const k = corners(m); if (k) { this.room[r] = Math.max(this.room[r], k.room); if (k.of) this.of[r] = k.of; } else if (k === null) { if (inst) return no('its shader puts its copies elsewhere'); this.why[r] = 'its shader moves its corners'; sure = false; } else { this.unsure.add(r); if (inst) return no('its shader is not made yet'); this.why[r] = 'its shader is not made yet'; sure = false; } }
    }
    // (a plain thing whose shader moves its corners, or may: the sphere it was given, as three has it)
    return inst ? COPIES : sure ? MESH : BALL;
  }

  /** the boxes as things are now: after the scene's matrices are worked out, before `look` */
  keep(): void {
    const c = this.c; if (!c) return;
    const t = performance.now(); this.corners = CORNERS_A_FRAME; this.copies = COPIES_A_FRAME; this.pending = 0;
    // (told by the matrices' own round which were placed; many of those did not move)
    for (const r of this.moved) {
      const o = this.objs[r]; if (!o || this.kind[r] === ALWAYS || this.due[r] === 1) continue;
      const e = o.matrixWorld.elements, w = this.world, k = r * 16; for (let i = 0; i < 16; i++) if (Math.abs(e[i] - w[k + i]) > 1e-4) { this.again(r); break; }
    }
    this.moved.length = 0;
    const { objs, due, casts } = this;
    // (asked again as shaders are made, and now and then: one that wears another's makes none)
    if (this.unsure.size && (this.asked !== shaders || ++this.beat % 20 === 0)) { this.asked = shaders; for (const r of this.unsure) this.again(r); this.unsure.clear(); }
    if (this.asks.size) for (const r of this.asks) if (this.other(r)) this.again(r);
    if (this.away.size) for (const r of this.away) if (objs[r]!.visible) { this.away.delete(r); this.again(r); }
    const now = this.told; this.told = this.toldNow; this.toldNow = now;
    for (const r of now) {
      this.marked[r] = false; const o = objs[r]; if (o === null) continue;
      if (o.castShadow !== casts[r]) { casts[r] = o.castShadow; c.casts(r, o.castShadow && castsAsIs(o)); this.fresh = true; }
      // (not drawn at all: nothing is known of it until it is again)
      if (!o.visible) { if (due[r] === 0) continue; c.always(r); due[r] = 1; this.away.add(r); this.fresh = true; continue; }
      if (due[r] === 0) continue;
      this.box(o, r); this.fresh = true;
      if (due[r]) { this.pending++; this.marked[r] = true; this.told.push(r); }
    }
    now.length = 0;
    this.last.keep = (performance.now() - t) * 1000;
  }

  /** of a thing that does not tell: whether it is another than when it was boxed */
  private other(r: number): boolean {
    const o = this.objs[r]!, k = this.kind[r]; if (this.due[r] || o.castShadow !== this.casts[r]) return true;
    if (k === MESH || k === BALL) return o.geometry !== this.geo[r] || version(o.geometry, this.of[r]) !== this.ver[r];
    return k === COPIES && ((o as Inst).instanceMatrix.version !== this.ver[r] || copiesOf(o as Inst) !== this.count[r] || o.geometry !== this.geo[r]);
  }
  /** what is read of it from now on */
  private reads(o: Drawn, r: number, k: number): void {
    const g = o.geometry, l = k === ALWAYS || k === TOLD ? [] : k === COPIES ? [(o as Inst).instanceMatrix] : [g, g.attributes[this.of[r] ? this.of[r]![0] : 'position'] ?? null], f = this.from[r];
    if (f.length === l.length && f.every((x, i) => x === l[i])) return; unwatch(r, ...f); this.from[r] = l; watch(r, ...l);
  }

  private box(o: Drawn, r: number): void {
    const c = this.c!, g = o.geometry, first = this.due[r] === 1, k = first ? this.sort(o, r) : this.kind[r], m = this.m;
    this.kind[r] = k; this.reads(o, r, k); m.set(o.matrixWorld.elements); this.world.set(m, r * 16);
    const said = this.said(o), room = this.room[r], of = this.of[r]; c.pad(room);
    if (k === ALWAYS) { c.always(r); this.due[r] = 0; return; }
    if (k === TOLD) {
      const b = said!.bounds; this.due[r] = 0;
      if (!b) c.copies(r, 0, 0, 0, 0, 0, 0, 0, m); else c.whole(r, b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z, ONE); return;
    }
    if (k === COPIES) {
      const im = o as Inst, n = copiesOf(im);
      if (n > this.copies && this.copies < COPIES_A_FRAME) { c.always(r); return; }
      this.copies -= n; this.geo[r] = g; this.ver[r] = im.instanceMatrix.version; this.count[r] = n; this.due[r] = 0;
      if (!g.boundingBox) g.computeBoundingBox();
      const b = g.boundingBox!; if (n && b.isEmpty()) { c.always(r); return; }
      if (n) { const at = c.room(n * 64); new Float32Array(this.memory!.buffer, at, n * 16).set((im.instanceMatrix.array as Float32Array).subarray(0, n * 16)); }
      c.copies(r, n, b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z, m); return;
    }
    const v = version(g, of), fresh = this.geo[r] !== g && v === 0, s = g.boundingSphere, b = g.boundingBox;
    this.geo[r] = g; this.ver[r] = v;
    const ball = s && s.radius >= 0 && Number.isFinite(s.radius) ? s : null, p = g.attributes.position as THREE.BufferAttribute | THREE.InterleavedBufferAttribute | undefined;
    if (k === BALL) { this.due[r] = 0; if (ball && ball.radius > 0) this.sphere(r, ball, m); else { this.why[r] = 'its shader moves it, no sphere given'; c.always(r); } return; }
    // a face an instance, its four corners in attributes: cut into squares by its faces
    if (of) {
      const a = of.map((k) => g.attributes[k] as THREE.BufferAttribute), n = Math.min((g as THREE.InstancedBufferGeometry).instanceCount ?? 0, a[0]?.count ?? 0), kn = a[0] && KINDS.get(a[0].array?.constructor);
      if (!kn || !n || a.some((x) => !x?.array?.length)) { this.due[r] = 0; if (ball) this.sphere(r, ball, m); else c.always(r); return; }
      if (first && b) { c.whole(r, b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z, m); this.due[r] = 2; }
      if (n * 4 > this.corners && this.corners < CORNERS_A_FRAME) return;
      this.corners -= n * 4; const size = a[0].array.BYTES_PER_ELEMENT, stride = a[0].itemSize * size, len = n * stride, at = c.room(len * 4), into = new Uint8Array(this.memory!.buffer, at, len * 4);
      a.forEach((x, i) => into.set(new Uint8Array(x.array.buffer, x.array.byteOffset, len), i * len)); c.faces(r, n, kn[0], stride, a[0].normalized ? kn[1] : 1, m); this.due[r] = 0; return;
    }
    // copies placed by attributes of their own, or corners that are gone: the sphere it was given is all there is
    if ((g as THREE.InstancedBufferGeometry).isInstancedBufferGeometry || !p || !p.array?.length || !(o as THREE.Mesh).isMesh || (p as THREE.BufferAttribute).isBufferAttribute === undefined && !(p as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute) {
      this.due[r] = 0; if (ball && ball.radius > 0) this.sphere(r, ball, m); else c.always(r); return;
    }
    const mid = (p as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute === true, kn = KINDS.get(p.array.constructor), n = p.count;
    if (!kn) { this.due[r] = 0; if (ball) this.sphere(r, ball, m); else c.always(r); return; }
    // at once, by the box it came with; a big one is cut into squares when there is room in a frame for it
    if (first && fresh && b && !b.isEmpty()) {
      const half = Math.hypot(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z) / 2;
      if (ball && ball.radius > half * 1.2 + 0.01) { this.due[r] = 0; this.sphere(r, ball, m); return; }
      c.whole(r, b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z, m);
      this.due[r] = half * o.matrixWorld.getMaxScaleOnAxis() > BIG ? 2 : 0; if (!this.due[r]) return;
    }
    if (n > this.corners && this.corners < CORNERS_A_FRAME) { if (this.due[r] === 1) { if (ball) this.sphere(r, ball, m); else c.always(r); this.due[r] = 2; } return; }
    this.corners -= n;
    const a = p.array as Float32Array, size = a.BYTES_PER_ELEMENT, stride = (mid ? (p as THREE.InterleavedBufferAttribute).data.stride : p.itemSize) * size, off = mid ? (p as THREE.InterleavedBufferAttribute).offset * size : 0;
    const len = Math.min(a.byteLength - off, stride * n), ix = g.index, at = (len + 3) & ~3, ni = ix ? ix.count : 0, wide = ix?.array instanceof Uint32Array;
    const ptr = c.room(at + (ix ? ni * ix.array.BYTES_PER_ELEMENT : 0)), into = new Uint8Array(this.memory!.buffer, ptr);
    into.set(new Uint8Array(a.buffer, a.byteOffset + off, len)); if (ix) into.set(new Uint8Array(ix.array.buffer, ix.array.byteOffset, ni * ix.array.BYTES_PER_ELEMENT), at);
    const got = c.mesh(r, n, kn[0], stride, p.normalized ? kn[1] : 1, at, ni, wide, m); this.due[r] = 0;
    // (given a sphere much bigger than its corners need: its shader takes it there)
    if (ball && got >= 0 && ball.radius > got * 1.2 + 0.01 && ball.radius > got + room + 0.5) this.sphere(r, ball, m);
  }
  private sphere(r: number, s: THREE.Sphere, m: Float32Array): void {
    const q = s.radius, p = s.center; this.c!.whole(r, p.x - q, p.y - q, p.z - q, p.x + q, p.y + q, p.z + q, m);
  }

  /** which are out of sight of this camera: each is handed to `hide`. Things with children are left: three leaves out what is under them too */
  look(camera: THREE.Camera, hide: (o: THREE.Object3D) => void): void {
    const c = this.c; if (!c || !this.enabled) { this.last.out = 0; return; }
    const t = performance.now(); this.m.set(this.vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).elements);
    const n = c.look(this.m, this.holds(camera)), out = new Uint32Array(this.memory!.buffer, c.out_ptr(), n); let k = 0;
    for (let i = 0; i < n; i++) { const o = this.objs[out[i]]; if (o !== null && o.visible && o.children.length === 0) { hide(o); k++; } }
    this.last.out = k; this.last.look = (performance.now() - t) * 1000;
  }

  /** for the occlusion: what changed since it was last told, before its `seq`th asking; null when nothing did */
  changes(seq: number): { ids: Uint32Array; boxes: Float32Array; casts: Uint8Array; gone: Uint32Array } | null {
    const c = this.c!; return c.changes(seq) ? { ids: c.changed_ids(), boxes: c.changed_boxes(), casts: c.changed_casts(), gone: c.changed_gone() } : null;
  }
  /** which of the answers in use still hold for this camera (wasm look): 2 all, 1 those of what was wholly within the wider view drawn then, 0 none */
  private holds(camera: THREE.Camera, a: Asked = this.eye): number {
    const m = camera.matrixWorld.elements, p = camera.projectionMatrix.elements;
    if ((m[12] - a.x) ** 2 + (m[14] - a.z) ** 2 > a.side * a.side || Math.abs(m[13] - a.y) > a.up) return 0;
    return m[8] * a.bx + m[9] * a.by + m[10] * a.bz >= a.cos && 1 / p[0] <= a.tx * 1.001 && 1 / p[5] <= a.ty * 1.001 ? 2 : 1;
  }
  /** as the occlusion is asked: from where, and how far from there its answer is to hold (`side` along the ground, `up` up or down, m; `turn` radians): what `answer` is given back */
  asking(camera: THREE.Camera, side: number, up: number, turn: number): Asked {
    const m = camera.matrixWorld.elements, p = camera.projectionMatrix.elements;
    return { x: m[12], y: m[13], z: m[14], bx: m[8], by: m[9], bz: m[10], tx: 1 / p[0], ty: 1 / p[5], side, up, cos: Math.cos(turn) };
  }
  /** and its answer to it: a byte a box */
  answer(seq: number, out: Uint8Array, asked: Asked): void { Object.assign(this.eye, asked); const c = this.c!, at = c.room(out.length); new Uint8Array(this.memory!.buffer, at, out.length).set(out); c.answer(seq, out.length); }
  /** its answer about the shadows: a bit a cascade for each box */
  answerShades(seq: number, out: Uint8Array, shades: Shades): void { const c = this.c!, at = c.room(out.length); new Uint8Array(this.memory!.buffer, at, out.length).set(out); c.answer_shades(seq, out.length); this.shades = shades; this.fresh = true; }
  forget(): void { this.c?.forget(); this.shades = null; this.fresh = true; }

  /** whether what was said about the shadows then holds for this camera, this sun and these cascades (`ends`: two depths each, and how far off a shadow's edge is read), and will after it has gone `go` m more and turned `round` more */
  still(s: Shades, camera: THREE.Camera, sun: THREE.Vector3, ends: Float32Array, go = 0, round = 0): boolean {
    if (s.ends.length !== ends.length || Math.abs(s.sx - sun.x) + Math.abs(s.sy - sun.y) + Math.abs(s.sz - sun.z) > 1e-4) return false;
    // (the test reads each of them a fiftieth longer at both ends: wasm/accra-vis falls)
    for (let i = 0; i < ends.length; i += 3) if (ends[i] < s.ends[i] * 0.981 || ends[i + 1] > s.ends[i + 1] * 1.019 || ends[i + 2] > s.ends[i + 2] * 1.05) return false;
    if (this.holds(camera, s.eye) !== 2) return false; if (go <= 0 && round <= 0) return true;
    const a = s.eye, m = camera.matrixWorld.elements, on = Math.acos(Math.min(1, m[8] * a.bx + m[9] * a.by + m[10] * a.bz));
    return Math.hypot(m[12] - a.x, m[14] - a.z) + go <= a.side && on + round <= Math.acos(a.cos);
  }
  /** The casters to leave out of each of the sun's cascades for this frame (`unshaded`), after `keep`: what the answer was asked with, or null where none holds and all are drawn */
  shade(camera: THREE.Camera, sun: THREE.Vector3, ends: Float32Array, go = 0, round = 0): Shades | null {
    const s = this.shades, c = this.c; if (!c || !s || !this.enabled || !this.still(s, camera, sun, ends, go, round)) return null;
    if (!this.fresh) return s;
    const t = performance.now(), cascades = ends.length / 3, l = this.unshaded; this.fresh = false; while (l.length < cascades) l.push([]);
    const n = c.unshaded(cascades), out = new Uint32Array(this.memory!.buffer, c.out_ptr(), n * 2); for (const a of l) a.length = 0; let none = 0;
    for (let i = 0; i < n; i++) {
      const o = this.objs[out[i * 2]], b = out[i * 2 + 1]; if (o === null || o.children.length) continue;
      if (b === (1 << cascades) - 1) none++; for (let k = 0; k < cascades; k++) if (b & (1 << k)) l[k].push(o);
    }
    this.last.near = l[0]?.length ?? 0; this.last.none = none; this.last.shade = (performance.now() - t) * 1000; return s;
  }

  /** each thing it holds, and how it is boxed: for the tools and the playground */
  each(f: (o: THREE.Object3D, how: 'always' | 'mesh' | 'copies' | 'told' | 'sphere', why: string, row: number) => void): void { this.objs.forEach((o, r) => { if (o) f(o, (['always', 'mesh', 'copies', 'told', 'sphere'] as const)[this.kind[r]], this.why[r], r); }); }
  boxesOf(o: THREE.Object3D): Float32Array | null { const r = (o as Drawn).row_; return r === undefined || !this.c ? null : this.c.boxes_of(r); }
  stats(): { rows: number; judged: number; boxes: number; inView: number; hidden: number; pending: number; out: number; keepUs: number; lookUs: number } | null {
    const c = this.c; return c && { rows: c.rows(), judged: c.judged(), boxes: c.boxes(), inView: c.boxes_in_view(), hidden: c.boxes_hidden(), pending: this.pending, out: this.last.out, keepUs: Math.round(this.last.keep), lookUs: Math.round(this.last.look) };
  }
}
const ONE = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
/** half a thing's size from which it is worth cutting into squares (m) */
const BIG = 30;
function version(g: THREE.BufferGeometry, of: string[] | null = null): number { const p = g.attributes[of ? of[0] : 'position'] as (THREE.BufferAttribute & { data?: { version: number } }) | undefined; return p === undefined ? 0 : p.data === undefined ? p.version : p.data.version; }

/** the game's (main.ts starts it) */
export const drawn = new DrawnList();
