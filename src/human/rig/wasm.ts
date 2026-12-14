// Adam's rig step in wasm (wasm/accra-rig, Adam's own code ported bit for bit: Kobina, 13 Dec 2026, "rust/wasm from TS
// is very important to me. Migrate all we can"): HumanRig's API (controller.ts) over the batch kernel, so a caller that
// steps a HumanRig steps this the same way and gets the same numbers to the bit (the street matrices, the root, the
// face's weights, the pose). Thin glue: the kernel keeps every person's rig in its own memory; this sends what changed
// (a clip played, a goal set, the look's target), each frame's dt and what to make, and reads the answers through
// views on the kernel's memory.
//
// One RigBatch a page (or a worker): it holds the clips (each frame made a pure turn by Adam's own `clips.frame`, sent
// once), the controls (src/npc/pose.ts CONTROLS, sent once as a table) and the face's channels by name. Each person is a
// WasmHumanRig in a slot of it. Two ways to step:
// - `rig.update(dt, o)`: that one person now, as HumanRig.update (one call into wasm);
// - `rig.queue(dt, o)` for each person, then `batch.step()` once: every queued person in one call, the answers read
//   from `rig.result` after.
// The answers are views: `street` and `heeled` are the kernel's own buffers, good until the next step (HumanRig.street
// is the same: one array, overwritten a step); `pose` and `face` are made on asking (an object each, as HumanRig's).
// Set-up stays in TypeScript, once a person or a page: limitsAt (the limits are sent), the clips' frames, the controls'
// table, the face's channel names, the expressions' names made indices.
//
// The face a frame is the kernel's too (face.rs: spawn.ts Human.faceTick, expressions.ts's weights, bit for bit): the
// expressions sent once a batch as indices, a person's ask sent when it changes (`faceAsk`), then `faceStep` a frame
// makes the shader's weights in the kernel's memory (`faceWeights`, a view), the rig's face read there too: no object
// a frame (Kobina, 13 Dec 2026: "if anthing can be come rust/wasm it must become rust/wasm").
import init, { initSync, Rig as Kernel, type InitOutput, type SyncInitInput } from '../../wasm/rig/accra_rig.js';
import { B, BONES, CONTROLS, type Bone, type V3 } from '../../npc/pose';
import type { PoseData } from '../../editor/rig/skeleton';
import { LIMBS, type Limb } from './ik';
import type { ClipInfo, Clips } from './clips';
import type { Limits } from './limits';
import type { PlayOpts, VisemeKey } from './controller';
import type { ExprInfo, FaceAsk, Weights } from '../expressions';
import type { HeelStance } from '../wardrobe/runtime/heel';

let wasm: InitOutput | null = null;
/** the kernel loaded (once a page or worker); `module`: its bytes or compiled module, where fetching it will not do
 *  (Node, a worker handed the module) */
export async function loadRig(module?: SyncInitInput): Promise<void> {
  if (wasm) return;
  wasm = module ? initSync({ module }) : await init();
}
/** the kernel's module once loaded (gpuSkin.ts's palettes use it when it is), else null */
export function rigWasm(): InitOutput | null { return wasm; }

/** what a step makes: HumanRig's StepOpts, and `heeled` the street's own matrices in `setStreetHeel`'s stance (spawn.ts:
 *  streetMatrices(info.street, withHeel(out.pose, heel)), made in the same call) */
export interface WasmStepOpts { readonly street?: boolean; readonly rootOnly?: boolean; readonly heeled?: boolean }
const WHOLE: WasmStepOpts = {};
const F_STEP = 1, F_ROOT_ONLY = 2, F_STREET = 4, F_HEELED = 8;
export const flagsOf = (o: WasmStepOpts) => F_STEP | (o.rootOnly ? F_ROOT_ONLY : 0) | (o.street !== false ? F_STREET : 0) | (o.heeled ? F_HEELED : 0);

/** the face's channels the look writes, in the kernel's order (accra-rig look.rs) */
const LOOK = ['eyeLookInLeft', 'eyeLookOutLeft', 'eyeLookUpLeft', 'eyeLookDownLeft', 'eyeLookInRight', 'eyeLookOutRight', 'eyeLookUpRight', 'eyeLookDownRight',
  'eyeBlinkLeft', 'eyeBlinkRight'];
export const STREET = 48 * 12;
/** the head's matrix in a street pose (B.head's 12 floats) */
const HEAD12 = B.head * 12;
/** expressions.ts TALK_SOUNDS (face.rs reads them as visemes, in this order) */
const TALK_SOUNDS = ['PP', 'FF', 'TH', 'DD', 'kk', 'CH', 'SS', 'nn', 'RR', 'aa', 'E', 'ih', 'oh', 'ou', 'aa', 'E', 'oh'];
/** idle life's names (face.rs IDLE_N's order): the blinks, the breath, then the looks (In, Out, Up, Down) left and right */
const LOOKS8 = ['eyeLookInLeft', 'eyeLookOutLeft', 'eyeLookUpLeft', 'eyeLookDownLeft', 'eyeLookInRight', 'eyeLookOutRight', 'eyeLookUpRight', 'eyeLookDownRight'];
const IDLE = ['eyeBlinkLeft', 'eyeBlinkRight', 'breathe', 'nostrilFlare', ...LOOKS8];
/** the most shapes a face holds in the kernel (face.rs SMAX): a manifest with more keeps the TypeScript's face */
export const FACE_SHAPES_MAX = 128;
/** a face's names as indices for face.rs (once a batch): a name's shape is its last in the manifest (shapeWeights'
 *  lookup), none when that is a corrective's (an asked weight of a corrective is dropped) */
export class FaceNames {
  readonly at = new Map<string, number>();
  readonly preset = new Map<string, number>();
  readonly viseme = new Map<string, number>();
  constructor(readonly info: ExprInfo) {
    info.shapes.forEach((s, i) => this.at.set(s.name, i));
    Object.keys(info.presets).forEach((k, i) => this.preset.set(k, i));
    Object.keys(info.visemes).forEach((k, i) => this.viseme.set(k, i));
  }
  ask(name: string): number {
    const i = this.at.get(name);
    return i === undefined || this.info.shapes[i].kind === 'corrective' ? -1 : i;
  }
  /** FaceInfo::new's tables */
  tables(): [Float64Array, Float64Array, Float64Array, Float64Array, Float64Array] {
    const { info, at } = this, exempt = new Set(info.limits.exempt), first = new Map<string, number>();
    info.shapes.forEach((s, i) => { if (!first.has(s.name)) first.set(s.name, i); });
    const shapes = new Float64Array(info.shapes.length * 4);
    info.shapes.forEach((s, i) => {
      const of = s.kind === 'corrective' && s.of ? [at.get(s.of[0]) ?? -1, at.get(s.of[1]) ?? -1] : [-2, -2];
      shapes.set([of[0], of[1], s.always ? 1 : 0, exempt.has(s.name) ? 1 : 0], i * 4);
    });
    const sets: number[] = [];
    const put = (xs: Record<string, number>[]) => {
      sets.push(xs.length);
      for (const x of xs) {
        const e = Object.entries(x).map(([k, v]) => [this.ask(k), v] as const).filter(([k]) => k >= 0);
        sets.push(e.length);
        for (const [k, v] of e) sets.push(k, v);
      }
    };
    put(Object.values(info.presets).map((p) => p.arkit));
    put(Object.values(info.visemes));
    const names = [this.preset.get('neutral') ?? -1, this.viseme.get('sil') ?? -1, ...TALK_SOUNDS.map((v) => this.viseme.get(v) ?? -1),
      ...IDLE.map((n) => this.ask(n)), ...LOOKS8.map((n) => first.get(n) ?? -1)];
    const looks = info.looks.flatMap((l) => [first.get(info.shapes[l.shape].name) ?? -1, l.yawDeg, l.pitchDeg]);
    return [shapes, Float64Array.from(info.limits.byAge.flat()), Float64Array.from(sets), Float64Array.from(names), Float64Array.from(looks)];
  }
}

/** pose.ts's mirror: a left bone's right */
const mirror = (b: Bone): Bone => (b.endsWith('L') ? (`${b.slice(0, -1)}R` as Bone) : b);
const CONTROL_ID = new Map(CONTROLS.map((c, i) => [c.key, i]));

/** CONTROLS as the kernel reads them (accra-rig pose.rs Controls::read) */
export function controlsTable(): Float64Array {
  const d: number[] = [CONTROLS.length];
  for (const c of CONTROLS) {
    const joints = c.joints ?? [], fingers = c.fingers ?? [], per = c.per ?? [1, 1, 1];
    d.push(c.kind === 'turn' ? 0 : c.kind === 'curl' ? 1 : c.kind === 'spread' ? 2 : 3, c.def, c.both ? 1 : 0, c.key.endsWith('R') ? 1 : 0,
      c.side === 'L' ? 1 : c.side === 'R' ? 2 : 0, joints.length);
    for (const [b, axis, sign] of joints) d.push(B[b], B[mirror(b)], b.endsWith('L') ? 1 : 0, axis, sign);
    d.push(fingers.length, ...fingers, per[0] ?? 1, per[1] ?? 1, per[2] ?? 1);
  }
  return new Float64Array(d);
}
/** a body's limits, 7 numbers a bone (has, x, y, z ranges); none: empty */
export function limitsTable(l: Limits | null): Float64Array {
  if (!l) return new Float64Array(0);
  const d = new Float64Array(BONES.length * 7);
  BONES.forEach((n, b) => {
    const x = l[n];
    if (x) d.set([1, x.x[0], x.x[1], x.y[0], x.y[1], x.z[0], x.z[1]], b * 7);
  });
  return d;
}

/** the names a batch's people are asked by, made indices as the kernel knows them: the face's channels (the look's
 *  first, then the visemes' weights, then any an expression names), the clips, the visemes and the face's names. A
 *  RigBatch's; and the rig workers' pool's (rigPool.ts), which makes the same ones in the same order on the page so a
 *  call there sends the same numbers its worker's batch would have been given */
export class RigNames {
  private channelId = new Map<string, number>();
  readonly channels: string[] = [];
  private clipId = new Map<string, number>();
  private visemeId = new Map<string, number>();
  /** the expressions' names as indices (null: the faces are the TypeScript's, Human.faceTick's) */
  faceNames: FaceNames | null = null;
  /** told of each channel the face's names give a shape (the kernel's face_channel) */
  onChannel: ((id: number, shape: number) => void) | null = null;
  constructor(readonly clips: Clips | null, readonly info: ExprInfo | null) {
    for (const n of LOOK) this.channel(n);
    if (clips) clips.clips.forEach((c, i) => { if (!this.clipId.has(c.name)) this.clipId.set(c.name, i); });
  }
  /** the visemes' table for the kernel (set_visemes), their weights' channels named in order */
  visemes(info: ExprInfo): Float64Array {
    const d: number[] = [0];
    for (const [name, w] of Object.entries(info.visemes)) {
      this.visemeId.set(name, d[0]++);
      const e = Object.entries(w);
      d.push(e.length);
      for (const [k, v] of e) d.push(this.channel(k), v);
    }
    return new Float64Array(d);
  }
  /** the face's names taken (the kernel took their tables): every channel named so far given its shape */
  setFace(names: FaceNames): void {
    this.faceNames = names;
    this.channels.forEach((n, i) => this.onChannel?.(i, names.ask(n)));
  }
  /** a face channel's id (a new name, a new id) */
  channel(name: string): number {
    let i = this.channelId.get(name);
    if (i === undefined) {
      i = this.channels.length; this.channelId.set(name, i); this.channels.push(name);
      if (this.faceNames) this.onChannel?.(i, this.faceNames.ask(name));
    }
    return i;
  }
  clipIndex(clip: string | ClipInfo): number {
    const i = typeof clip === 'string' ? this.clipId.get(clip) : this.clips ? (this.clips.clips.indexOf(clip) >= 0 ? this.clips.clips.indexOf(clip) : this.clipId.get(clip.name)) : undefined;
    if (i === undefined) throw new Error(`anim: no clip ${String(typeof clip === 'string' ? clip : clip.name)}`);
    return i;
  }
  visemeIndex(name: string): number { return this.visemeId.get(name) ?? -1; }
}

/** the clips' frames as the kernel takes them (set_clips): each clip's row, length, stride and loop, every row's 18
 *  matrices made by Adam's own `clips.frame` (a pure turn), the rig's rest */
export function clipTables(clips: Clips): { info: Float64Array; frames: Float32Array } {
  const info = new Float64Array(clips.clips.length * 4);
  let rows = 0;
  clips.clips.forEach((c, i) => {
    info.set([c.row, c.len, c.stride, c.kind === 'loop' ? 1 : 0], i * 4);
    rows = Math.max(rows, c.row + c.len);
  });
  // (each frame as clips.ts makes it: Adam's own frame(), read from the pack and made a pure turn)
  const frames = new Float32Array(rows * 216);
  for (const c of clips.clips) for (let f = 0; f < c.len; f++) clips.frame(c, f, frames.subarray((c.row + f) * 216, (c.row + f + 1) * 216));
  return { info, frames };
}
/** clips made from their frames (clipTables'), for a worker that has no pack: `frame` reads them back as they were
 *  made (the same floats), `poseAt` is not there */
export function clipsOfFrames(clips: ClipInfo[], rest: Float32Array, fps: number, frames: Float32Array): Clips {
  return {
    clips, rest, fps,
    frame: (c, f, out = new Float32Array(216)) => { const r = c.row + Math.max(0, Math.min(c.len - 1, f)); out.set(frames.subarray(r * 216, (r + 1) * 216)); return out; },
    poseAt: () => { throw new Error('clips: poseAt is not kept in a rig worker'); },
  };
}

export class RigBatch {
  readonly kernel: Kernel;
  /** the names the people are asked by (the face's channels, the clips, the visemes, the face's names) */
  readonly names: RigNames;
  get channels(): string[] { return this.names.channels; }
  /** the slots in use, and one past the highest */
  readonly rigs: (WasmHumanRig | null)[] = [];
  private top = 0;
  private buf: ArrayBuffer | null = null;
  ins = new Float64Array(0);
  root = new Float64Array(0);
  street = new Float32Array(0);
  heeled = new Float32Array(0);
  face = new Float64Array(0);
  private faceStride = 0;
  /** the faces' shader weights (face.rs), `fwStride` a slot; the expressions' names as indices (null: the faces are
   *  the TypeScript's, Human.faceTick's) */
  fw = new Float32Array(0);
  fwStride = 0;
  get faceNames(): FaceNames | null { return this.names.faceNames; }
  /** the views' version: a person's own views made again when it changes */
  viewsMade = 0;
  /** the last head matrix made (StepResult.head: THREE.Matrix4's 16 elements) */
  headOut = new Float64Array(0);
  private headPtr = 0;

  constructor(readonly clips: Clips | null, readonly info: ExprInfo | null, capacity = 64) {
    if (!wasm) throw new Error('rig: loadRig() first');
    this.kernel = new Kernel(controlsTable(), new Uint32Array(['headNod', 'headTurn', 'fingersCurlL', 'thumbCurlL', 'fingersCurlR', 'thumbCurlR'].map((k) => CONTROL_ID.get(k)!)), capacity);
    const names = (this.names = new RigNames(clips, info));
    names.onChannel = (i, shape) => this.kernel.face_channel(i, shape);
    if (clips) {
      const t = clipTables(clips);
      this.kernel.set_clips(t.info, t.frames, Float64Array.from(clips.rest));
    }
    if (info) {
      this.kernel.set_visemes(names.visemes(info));
      const face = new FaceNames(info);
      if (this.kernel.face_info(...face.tables())) names.setFace(face);
    }
    this.faceStride = this.kernel.face_stride();
    this.fwStride = this.kernel.fw_stride();
    this.views(true);
  }
  /** a face channel's id (a new name, a new id) */
  channel(name: string): number { return this.names.channel(name); }
  clipIndex(clip: string | ClipInfo): number { return this.names.clipIndex(clip); }
  visemeIndex(name: string): number { return this.names.visemeIndex(name); }
  /** the views on the kernel's buffers, made again when its memory grew or its buffers moved */
  views(force = false): void {
    const mem = wasm!.memory.buffer;
    if (!force && mem === this.buf) return;
    this.buf = mem;
    const k = this.kernel, n = k.capacity();
    this.ins = new Float64Array(mem, k.ins_ptr(), n * 2);
    this.root = new Float64Array(mem, k.root_ptr(), n * 3);
    this.street = new Float32Array(mem, k.street_ptr(), n * STREET);
    this.heeled = new Float32Array(mem, k.heeled_ptr(), n * STREET);
    this.face = new Float64Array(mem, k.face_ptr(), n * this.faceStride);
    this.fw = new Float32Array(mem, k.fw_ptr(), n * this.fwStride);
    if (this.headPtr) this.headOut = new Float64Array(mem, this.headPtr, 16);
    this.viewsMade++;
  }
  /** a person (HumanRig's constructor) */
  add(rest: ArrayLike<number>, limits: Limits | null = null, info: ExprInfo | null = this.info): WasmHumanRig {
    const slot = this.kernel.add(Float64Array.from(rest), limitsTable(limits), !!info);
    // (a slot past the buffers' end grows them: they move)
    this.views(true);
    const rig = new WasmHumanRig(this, slot);
    this.rigs[slot] = rig;
    this.top = Math.max(this.top, slot + 1);
    return rig;
  }
  remove(rig: WasmHumanRig): void {
    this.kernel.remove(rig.slot);
    this.rigs[rig.slot] = null;
    while (this.top > 0 && !this.rigs[this.top - 1]) this.top--;
  }
  /** rig/posed.ts headMatrix(heeled, fromRest) for a slot's last heeled matrices, made in the kernel (the same
   *  numbers to the bit), read from `headOut` */
  head(slot: number): Float64Array {
    const p = this.kernel.head(slot);
    if (p !== this.headPtr) { this.headPtr = p; this.views(true); }
    this.views();
    return this.headOut;
  }
  /** every person queued since the last step, stepped in one call */
  step(): void {
    this.views();
    this.kernel.step(this.top);
  }
  /** the face in a slot's buffer as weights */
  faceOf(slot: number): Weights {
    this.views();
    const f = this.face, o = slot * this.faceStride, n = f[o], out: Weights = {};
    for (let i = 0; i < n; i++) out[this.channels[f[o + 1 + i * 2]]] = f[o + 2 + i * 2];
    return out;
  }
  /** the last whole step's pose of a slot */
  poseOf(slot: number): PoseData {
    const ptr = this.kernel.pose_out(slot);
    const v = new Float64Array(wasm!.memory.buffer, ptr, 1 + BONES.length * 4 + 1 + 64 * 2 + 3);
    const p: PoseData = { v: {}, t: {}, at: [0, 0, 0] };
    let i = 0;
    const nt = v[i++];
    for (let k = 0; k < nt; k++, i += 4) p.t[BONES[v[i]]] = [v[i + 1], v[i + 2], v[i + 3]];
    const nv = v[i++];
    for (let k = 0; k < nv; k++, i += 2) p.v[CONTROLS[v[i]].key] = v[i + 1];
    p.at = [v[i], v[i + 1], v[i + 2]];
    return p;
  }
}

/** a step's answers (HumanRig.update's): one object a person, read after its step */
export class StepResult {
  private r: V3 = [0, 0, 0];
  constructor(private readonly rig: WasmHumanRig) {}
  /** the rig's street matrices (48 × 12; made when the step's `street` was not false) */
  get street(): Float32Array { return this.rig.street; }
  /** the street's own matrices in the street heel (made when the step's `heeled` was true) */
  get heeled(): Float32Array { const b = this.rig.batch; b.views(); return b.heeled.subarray(this.rig.slot * STREET, (this.rig.slot + 1) * STREET); }
  /** where the root has travelled (the same array each time) */
  get root(): V3 {
    const b = this.rig.batch, s = this.rig.slot * 3;
    b.views();
    this.r[0] = b.root[s]; this.r[1] = b.root[s + 1]; this.r[2] = b.root[s + 2];
    return this.r;
  }
  /** the last whole step's pose (a new object) */
  get pose(): PoseData { return this.rig.batch.poseOf(this.rig.slot); }
  /** the last whole step's face (a new object) */
  get face(): Weights { return this.rig.batch.faceOf(this.rig.slot); }
  private fromRest: Float32Array | null = null;
  /** the posed head's map from the rest, rig/posed.ts headMatrix(heeled, fromRest) of this step's `heeled` (RigInfo's
   *  `fromRest`, sent when it is another), as THREE.Matrix4's elements (Matrix4.fromArray): a view, good until the next
   *  call */
  head(fromRest: Float32Array): Float64Array {
    if (fromRest !== this.fromRest) {
      this.fromRest = fromRest;
      this.rig.batch.kernel.set_from_rest(this.rig.slot, fromRest.subarray(HEAD12, HEAD12 + 12));
    }
    return this.rig.batch.head(this.rig.slot);
  }
}

/** what a person's calls ask of the kernel (accra_rig Rig's own methods, by slot): a RigBatch's kernel on the page, or
 *  the rig workers' pool's record of them (rigPool.ts), replayed on its worker's kernel with the same numbers */
export type RigKernelCalls = Pick<Kernel, 'set_body' | 'play' | 'stop' | 'seek' | 'set_speed' | 'set_base' | 'set_ik' | 'set_heel' | 'set_grip' | 'look_at'
  | 'set_expression' | 'play_visemes' | 'set_street_heel' | 'face_ask'>;
/** a layer's clip as anim.state answers it */
export interface AnimState { clip: string; t: number; w: number }

/** HumanRig's API as calls on a kernel (the numbers each call sends, made here once for both ways a rig runs: in a
 *  page's batch, WasmHumanRig; in a rig worker, rigPool.ts PooledHumanRig) */
export abstract class RigCalls {
  constructor(readonly slot: number) {}
  /** the kernel the calls go to */
  protected abstract get k(): RigKernelCalls;
  /** the names they are made indices by */
  protected abstract get names(): RigNames;
  /** a layer's clip, its time and weight now (null: none) */
  protected abstract stateOf(layer: number): AnimState | null;

  /** a new body (its street joints) or age (its limits) */
  setBody(rest: ArrayLike<number>, limits: Limits | null): void { this.k.set_body(this.slot, Float64Array.from(rest), limitsTable(limits)); }

  readonly pose = {
    /** a held pose under the clips (copied: a later change to `p` is not seen; HumanRig keeps the object) */
    set: (p: PoseData) => {
      const t = Object.entries(p.t).filter(([k]) => k in B), v = Object.entries(p.v).filter(([k, x]) => CONTROL_ID.has(k) && typeof x === 'number');
      const d: number[] = [t.length];
      for (const [k, x] of t) d.push(B[k as Bone], x[0], x[1], x[2]);
      d.push(v.length);
      for (const [k, x] of v) d.push(CONTROL_ID.get(k)!, x);
      d.push(p.at[0], p.at[1], p.at[2]);
      this.k.set_base(this.slot, new Float64Array(d));
    },
    setIK: (limb: Limb, target: V3 | null, o: { weight?: number; pole?: V3 } = {}) => {
      const p = o.pole;
      this.k.set_ik(this.slot, LIMBS.indexOf(limb), !!target, target?.[0] ?? 0, target?.[1] ?? 0, target?.[2] ?? 0, !!p, p?.[0] ?? 0, p?.[1] ?? 0, p?.[2] ?? 0, o.weight ?? 1);
    },
    setHeel: (s: HeelStance | null) => { this.k.set_heel(this.slot, !!s, s?.pitch[0] ?? 0, s?.pitch[1] ?? 0, s?.lift ?? 0); },
    setGrip: (side: 'L' | 'R', g: { fingers: number; thumb: number } | null) => { this.k.set_grip(this.slot, side === 'L' ? 0 : 1, !!g, g?.fingers ?? 0, g?.thumb ?? 0); },
    lookAt: (worldPos: V3 | null, o: { eyesOnly?: boolean } = {}) => {
      this.k.look_at(this.slot, !!worldPos, worldPos?.[0] ?? 0, worldPos?.[1] ?? 0, worldPos?.[2] ?? 0, !!o.eyesOnly);
    },
  };

  readonly anim = {
    play: (clip: string | ClipInfo, o: PlayOpts = {}) => {
      if (!this.names.clips) throw new Error(`anim: no clip ${String(typeof clip === 'string' ? clip : clip.name)}`);
      this.k.play(this.slot, this.names.clipIndex(clip), o.layer ?? 0, o.speed ?? 1, o.blendIn ?? 0.2, o.footLock ?? true);
    },
    stop: (layer = 0, blendOut = 0.2) => { this.k.stop(this.slot, layer, blendOut); },
    state: (layer = 0): AnimState | null => this.stateOf(layer),
    seek: (t: number, layer = 0) => { this.k.seek(this.slot, t, layer); },
    setSpeed: (s: number, layer = 0) => { this.k.set_speed(this.slot, s, layer); },
  };

  readonly face = {
    setExpression: (w: Weights) => {
      const d: number[] = [];
      for (const [k, v] of Object.entries(w)) d.push(this.names.channel(k), v);
      this.k.set_expression(this.slot, new Float64Array(d));
    },
    playViseme: (sequence: VisemeKey[] | string[]) => {
      const keys = typeof sequence[0] === 'string' ? (sequence as string[]).map((v, i) => ({ viseme: v, at: i * 0.11 } as VisemeKey)) : (sequence as VisemeKey[]);
      const d = new Float64Array(keys.length * 4);
      keys.forEach((k, i) => d.set([this.names.visemeIndex(k.viseme), k.at, k.dur ?? 0.12, k.strength ?? 1], i * 4));
      this.k.play_visemes(this.slot, d);
    },
  };

  /** the stance the street's own matrices (a step's `heeled`) are made in: spawn.ts's heel; null barefoot */
  setStreetHeel(s: HeelStance | null): void { this.k.set_street_heel(this.slot, !!s, s?.pitch[0] ?? 0, s?.pitch[1] ?? 0, s?.lift ?? 0); }

  /** the face asked of it (spawn.ts Human.setFace's), its idle life's seed and its clip's start (s): the asked weights
   *  made in the kernel now. False when the faces are not the kernel's (the batch has no expressions, or too many) */
  faceAsk(f: FaceAsk & { idle: boolean }, seed: number, clipT0: number): boolean {
    const names = this.names.faceNames;
    if (!names) return false;
    const d: number[] = [];
    for (const [k, v] of Object.entries(f.arkit)) { const s = names.ask(k); if (s >= 0) d.push(s, v); }
    const preset = f.preset == null ? -1 : names.preset.get(f.preset) ?? -2;
    const viseme = !f.viseme ? -1 : names.viseme.get(f.viseme) ?? -2;
    this.k.face_ask(this.slot, preset, f.intensity, viseme, f.strength, f.clip === 'none' ? 0 : f.clip === 'cycle' ? 1 : f.clip === 'talk' ? 2 : 3, !!f.idle, seed >>> 0, clipT0, new Float64Array(d));
    return true;
  }
}

/** one person's rig in a batch: HumanRig's API */
export class WasmHumanRig extends RigCalls {
  readonly result: StepResult;
  constructor(readonly batch: RigBatch, slot: number) { super(slot); this.result = new StepResult(this); }
  protected get k(): Kernel { return this.batch.kernel; }
  protected get names(): RigNames { return this.batch.names; }
  protected stateOf(layer: number): AnimState | null {
    const v = new Float64Array(wasm!.memory.buffer, this.k.state(this.slot, layer), 3);
    return v[0] < 0 ? null : { clip: this.batch.clips!.clips[v[0]].name, t: v[1], w: v[2] };
  }
  /** its street matrices (HumanRig.street) */
  get street(): Float32Array { this.batch.views(); return this.batch.street.subarray(this.slot * STREET, (this.slot + 1) * STREET); }

  /** the face a frame (Human.faceTick) at the person's time `t` (s) and age (years), the rig's face from its last whole
   *  step over it: true when its weights were made (faceWeights), false when nothing moves and nothing was asked since */
  faceStep(t: number, age: number): boolean { return this.k.face_step(this.slot, t, age) === 1; }
  private fwView: Float32Array | null = null;
  private fwMade = -1;
  /** the shader's weights the last faceStep made, one a shape (a view on the kernel's memory: read it now) */
  get faceWeights(): Float32Array {
    const b = this.batch;
    b.views();
    if (this.fwMade !== b.viewsMade) {
      const o = this.slot * b.fwStride;
      this.fwView = b.fw.subarray(o, o + b.faceNames!.info.shapes.length);
      this.fwMade = b.viewsMade;
    }
    return this.fwView!;
  }

  /** this person's step in the batch's next `step()` */
  queue(dt: number, o: WasmStepOpts = WHOLE): void {
    const b = this.batch;
    b.views();
    b.ins[this.slot * 2] = dt;
    b.ins[this.slot * 2 + 1] = flagsOf(o);
  }
  /** a step of `dt` s now (HumanRig.update) */
  update(dt: number, o: WasmStepOpts = WHOLE): StepResult {
    this.queue(dt, o);
    this.k.step_one(this.slot);
    return this.result;
  }
  /** the person's time (s) */
  get now(): number { return this.k.now(this.slot); }
  free(): void { this.batch.remove(this); }
}
