// Adam's rig workers (14 Dec 2026; Kobina wants the page's main thread for WebGL only and "a pretty fast crowd
// system"): the people's rigs stepped in a pool of workers (src/human/rigWorker.ts), not on the page. Before this, each
// person's rig was stepped on the main thread in Rust (wasm/accra-rig: the clips' blend, the feet's IK, the limits, the
// look, the face's mix, the head's map, the street palette's layout), its time growing with the people stepped (what
// it took and takes now: docs/worklog/adam-scale-session.md, "The rigs stepped in workers").
//
// How it runs. The page keeps deciding when a person steps and by how much (spawn.ts Human.update: its level's rate,
// out of view, a switch on its way), exactly as before. A person's calls (a clip played, a grip, the face asked, a
// step) are the kernel's own methods with the numbers rig/wasm.ts RigCalls makes for them, written as numbers into a
// buffer in the order they are made; once a frame (a microtask after the frame's code) the buffer goes to each worker
// through shared memory and the worker is woken (Atomics). The worker makes the same calls on its own batch of the same
// kernel, made from the same clips and expressions, so each step answers the same to the bit (rigPool's check,
// `check`, proves it on the page: a twin of every person stepped by the page's own batch beside it, every answer
// compared). After each step it writes the person's answer into shared memory, then the step's number. The page reads
// the answer the next frame (a frame later: spawn.ts carries the root on meanwhile at its rate, as it does between a
// level's poses), and does with it what it did with the step's answer before: the face's weights to the figure, the
// street matrices and the head to the GPU's palette or the workers' pose. Per person a frame the page writes 6 to 14
// numbers and reads 3; no message, no object, no wasm call.
//
// Needs the page cross-origin isolated (SharedArrayBuffer, Atomics.waitAsync); else (and with ?rigpool=0) the rigs are
// stepped on the page as before. Quality.humanRigPool is the workers' count.
import { RigCalls, RigNames, FaceNames, FACE_SHAPES_MAX, RigBatch, WasmHumanRig, clipTables, flagsOf, limitsTable, loadRig, rigWasm, STREET,
  type AnimState, type RigKernelCalls, type WasmStepOpts } from './rig/wasm';
import { Palette } from '../wasm/rig/accra_rig.js';
import type { Clips } from './rig/clips';
import type { Limits } from './rig/limits';
import type { ExprInfo } from './expressions';
import { B, type V3 } from '../npc/pose';
import { A32, A64, A_FW, A_HEAD, A_HEELED, A_LAID, A_MADE, A_ROOT, A_STATE, C_COUNT, C_DONE, C_FACE, C_POSTED, Op, RIG_CAP, RIG_OPS, S_BUSY, S_FRAMES,
  S_LONGEST, S_STEPS, canShareRigs, rigShared, type RigShared } from './rig/poolMem';

const RIG_WASM_URL = new URL('../wasm/rig/accra_rig_bg.wasm', import.meta.url).href;
/** B.head's matrix in a street pose (its 12 floats' start), as rig/wasm.ts StepResult.head sends it */
const HEAD12 = B.head * 12;
type WaitAsync = (a: Int32Array, i: number, v: number, t?: number) => { async: boolean; value: Promise<string> | string };
const waitAsync = (): WaitAsync => (Atomics as unknown as { waitAsync: WaitAsync }).waitAsync;

/** one rig worker: its shared memory, the calls made for it since it was last sent, its people */
class RigLink {
  readonly worker: Worker;
  readonly ctrl: Int32Array;
  readonly stats: Float64Array;
  readonly seqs: Int32Array;
  readonly ops: Float64Array;
  readonly out64: Float64Array;
  readonly out32: Float32Array;
  /** the calls made since the last send (grown when a frame makes more) */
  buf = new Float64Array(4096);
  n = 0;
  /** where the last call began, and the first one past what one send carries (-1: none) */
  private last = 0;
  private cut = -1;
  /** frames sent */
  posted = 0;
  private waiting = false;
  /** the people's page slots free */
  private readonly free: number[] = [];
  people = 0;
  /** each person's step numbers come from here (never the same twice in a worker, so a slot used again is never read
   *  as answered by its last person's number) */
  seq = 0;

  constructor(readonly shared: RigShared, make: () => Worker) {
    this.worker = make();
    this.worker.onerror = (e) => console.error(`rig worker: ${e.message}`);
    this.ctrl = new Int32Array(shared.ctrl);
    this.stats = new Float64Array(shared.stats);
    this.seqs = new Int32Array(shared.seqs);
    this.ops = new Float64Array(shared.ops);
    this.out64 = new Float64Array(shared.out64);
    this.out32 = new Float32Array(shared.out32);
    for (let s = RIG_CAP - 1; s >= 0; s--) this.free.push(s);
    Atomics.store(this.ctrl, C_FACE, -1);
  }
  get room(): boolean { return this.free.length > 0; }
  seat(): number { this.people++; return this.free.pop()!; }
  leave(slot: number): void { this.people--; this.free.push(slot); }

  /** a call begun: its code and slot (the numbers follow by `num` and `arr`) */
  op(code: number, slot: number): void {
    if (this.n > RIG_OPS && this.cut < 0) this.cut = this.last;
    this.last = this.n;
    this.room2(2);
    this.buf[this.n++] = code;
    this.buf[this.n++] = slot;
  }
  num(x: number): void { this.room2(1); this.buf[this.n++] = x; }
  arr(a: ArrayLike<number>): void {
    this.room2(a.length + 1);
    this.buf[this.n++] = a.length;
    for (let i = 0; i < a.length; i++) this.buf[this.n++] = a[i];
  }
  private room2(k: number): void {
    if (this.n + k <= this.buf.length) return;
    const b = new Float64Array(Math.max(this.buf.length * 2, this.n + k));
    b.set(this.buf.subarray(0, this.n));
    this.buf = b;
  }

  /** the calls sent and the worker woken, if it is done with the last ones; else sent as soon as it is */
  post(): void {
    if (!this.n) return;
    if (Atomics.load(this.ctrl, C_DONE) !== this.posted) {
      if (this.waiting) return;
      this.waiting = true;
      const w = waitAsync()(this.ctrl, C_DONE, Atomics.load(this.ctrl, C_DONE));
      const again = () => { this.waiting = false; this.post(); };
      if (w.async) void (w.value as Promise<string>).then(again); else queueMicrotask(again);
      return;
    }
    if (this.n > RIG_OPS && this.cut < 0) this.cut = this.last;
    const m = this.cut >= 0 ? this.cut : this.n;
    if (m > RIG_OPS) throw new Error(`rig pool: a call of ${m} numbers is more than a frame carries`);
    this.ops.set(this.buf.subarray(0, m));
    if (m < this.n) this.buf.copyWithin(0, m, this.n);
    this.n -= m;
    this.last = Math.max(0, this.last - m);
    this.cut = -1;
    Atomics.store(this.ctrl, C_COUNT, m);
    this.posted++;
    Atomics.store(this.ctrl, C_POSTED, this.posted);
    Atomics.notify(this.ctrl, C_POSTED);
    // (what one send could not carry, the next)
    if (this.n) this.post();
  }
}

/** the page's twin of a pooled person (Pool `check`): the page's own batch stepped by the same calls, its answer kept to
 *  be compared with the worker's */
interface Twin {
  rig: WasmHumanRig;
  /** the answer the page's batch gave, for the step asked last */
  root: Float64Array; heeled: Float32Array; head: Float64Array; laid: Float32Array; fw: Float32Array; state: Float64Array;
  made: boolean; heeledMade: boolean;
}
/** the check's tally: steps compared, numbers compared, numbers that differ, the first difference */
export interface RigPoolCheck { steps: number; numbers: number; differ: number; first: string | null; broken: number }

/** Adam's rig workers: a page's (a kit's) people's rigs, each a slot in one of them */
export class RigPool {
  private readonly links: RigLink[] = [];
  readonly names: RigNames;
  private flushing = false;
  /** the page's twin batch (check on), and the layout kernel its palettes are laid out by */
  private twins: RigBatch | null = null;
  private twinPal: Palette | null = null;
  readonly check: RigPoolCheck | null;
  /** break the check on purpose (?rigpoolcheck=break): the twin's 50th step by a hair more time, to prove a difference
   *  shows */
  private breakAt = -1;

  private constructor(readonly clips: Clips, readonly info: ExprInfo, check: 'on' | 'break' | null) {
    this.names = new RigNames(clips, info);
    // (the same names in the same order as the workers' batches: the look's, the visemes', the face's)
    this.names.visemes(info);
    if (info.shapes.length <= FACE_SHAPES_MAX) this.names.setFace(new FaceNames(info));
    // (a channel named from now on is told to every worker, before the call that names it)
    this.names.onChannel = (id, shape) => {
      for (const l of this.links) { l.op(Op.Channel, id); l.num(shape); }
      this.twins?.kernel.face_channel(id, shape);
      this.soon();
    };
    this.check = check ? { steps: 0, numbers: 0, differ: 0, first: null, broken: 0 } : null;
    if (check === 'break') this.breakAt = 50;
  }

  /** `n` workers, each given the kernel, the clips' frames and the expressions; null where the page cannot share memory
   *  with them or the faces are not the kernel's. `check`: each person stepped by the page's batch too and compared */
  static async make(n: number, clips: Clips, info: ExprInfo, check: 'on' | 'break' | null = null): Promise<RigPool | null> {
    if (n <= 0 || !canShareRigs()) return null;
    const pool = new RigPool(clips, info, check);
    if (!pool.names.faceNames) return null;
    const module = await WebAssembly.compileStreaming(fetch(RIG_WASM_URL));
    const t = clipTables(clips);
    for (let i = 0; i < n; i++) {
      const link = new RigLink(rigShared(), () => new Worker(new URL('./rigWorker.ts', import.meta.url), { type: 'module' }));
      link.worker.postMessage({ type: 'init', module, shared: link.shared, clips: { clips: clips.clips, rest: clips.rest, fps: clips.fps, frames: t.frames }, info });
      pool.links.push(link);
    }
    // (each worker's batch made, its faces the kernel's as the page's names say; one not made in 60 s, or whose faces
    // are not the kernel's: the rigs on the page)
    for (const l of pool.links) {
      const w = waitAsync()(l.ctrl, C_FACE, -1, 60000);
      if (w.async) await w.value;
      if (Atomics.load(l.ctrl, C_FACE) !== 1) { pool.dispose(); return null; }
    }
    if (check) {
      await loadRig();
      pool.twins = new RigBatch(clips, info, RIG_CAP * n);
      pool.twinPal = new Palette(Uint16Array.from({ length: 18 }, (_, i) => i), STREET);
    }
    return pool;
  }

  /** a person's rig (HumanRig's constructor's arguments, as RigBatch.add takes them); null when every worker is full */
  add(rest: ArrayLike<number>, limits: Limits | null, info: ExprInfo | null = this.info): PooledHumanRig | null {
    let link: RigLink | null = null;
    for (const l of this.links) if (l.room && (!link || l.people < link.people)) link = l;
    if (!link) return null;
    const slot = link.seat();
    const r = Float64Array.from(rest), lim = limitsTable(limits);
    link.op(Op.Add, slot);
    link.num(info ? 1 : 0);
    link.arr(r);
    link.arr(lim);
    this.soon();
    const rig = new PooledHumanRig(this, link, slot);
    if (this.twins) rig.twin = this.twinOf(this.twins.add(r, limits, info));
    return rig;
  }

  private twinOf(rig: WasmHumanRig): Twin {
    return { rig, root: new Float64Array(3), heeled: new Float32Array(STREET), head: new Float64Array(16), laid: new Float32Array(288),
      fw: new Float32Array(this.info.shapes.length), state: new Float64Array(6), made: false, heeledMade: false };
  }

  /** the frame's calls sent once its code is done (a microtask: after the frame's updates and its render) */
  soon(): void {
    if (this.flushing) return;
    this.flushing = true;
    queueMicrotask(this.flush);
  }
  private readonly flush = (): void => {
    this.flushing = false;
    for (const l of this.links) l.post();
  };

  /** the workers' own count since the pool was made: ms busy, frames, steps, the longest frame (ms) */
  stats(): { busyMs: number; frames: number; steps: number; longestMs: number; workers: number; people: number[] } {
    let busyMs = 0, frames = 0, steps = 0, longestMs = 0;
    for (const l of this.links) {
      busyMs += l.stats[S_BUSY]; frames += l.stats[S_FRAMES]; steps += l.stats[S_STEPS];
      longestMs = Math.max(longestMs, l.stats[S_LONGEST]);
    }
    return { busyMs, frames, steps, longestMs, workers: this.links.length, people: this.links.map((l) => l.people) };
  }

  // ---- the check (on the page: the twin stepped beside the worker, every answer compared)
  /** the twin's step, as the page's own rig would have been stepped (rig/wasm.ts WasmHumanRig.update) */
  twinStep(t: Twin, dt: number, o: WasmStepOpts): void {
    if (this.check && this.breakAt >= 0 && ++this.check.broken === this.breakAt) dt *= 1 + 2 ** -30;
    t.rig.update(dt, o);
    t.heeledMade = !!o.heeled;
  }
  /** the twin's answer, as spawn.ts takes it from the page's own rig: the face's weights (faceStep), the root, the
   *  heeled matrices, the head (StepResult.head), the palette's layout (gpuSkin.ts StreetPalette by pal.rs) */
  twinDone(t: Twin, face: boolean, time: number, age: number, fromRest: Float32Array | null): void {
    const r = t.rig;
    t.made = face && r.faceStep(time, age);
    if (t.made) t.fw.set(r.faceWeights);
    t.root.set(r.result.root);
    if (t.heeledMade) {
      t.heeled.set(r.result.heeled);
      if (fromRest) t.head.set(r.result.head(fromRest));
      const w = rigWasm()!, p = this.twinPal!;
      new Float32Array(w.memory.buffer, p.inp_ptr(), p.inp_len()).set(t.heeled);
      p.street();
      t.laid.set(new Float32Array(w.memory.buffer, p.mats_ptr(), 288));
    }
    for (let l = 0; l < 2; l++) {
      const s = r.anim.state(l);
      t.state.set(s ? [this.names.clipIndex(s.clip), s.t, s.w] : [-1, 0, 0], l * 3);
    }
  }
  /** a worker's answer against its twin's, every number to the bit */
  compare(t: Twin, rig: PooledHumanRig): void {
    const c = this.check!;
    c.steps++;
    const a = rig.link.out64, b = rig.link.out32, o = rig.slot * A64, p = rig.slot * A32;
    const cmp = (what: string, x: Float64Array | Float32Array, y: Float64Array | Float32Array) => {
      c.numbers += x.length;
      for (let i = 0; i < x.length; i++) if (!Object.is(x[i], y[i])) { c.differ++; c.first ??= `${what}[${i}] page ${x[i]} worker ${y[i]} (step ${c.steps})`; }
    };
    cmp('root', t.root, a.subarray(o + A_ROOT, o + A_ROOT + 3));
    cmp('state', t.state, a.subarray(o + A_STATE, o + A_STATE + 6));
    c.numbers++;
    if (t.made !== (a[o + A_MADE] === 1)) { c.differ++; c.first ??= `face made: page ${t.made} worker ${a[o + A_MADE]}`; }
    if (t.made) cmp('face', t.fw, b.subarray(p + A_FW, p + A_FW + t.fw.length));
    if (t.heeledMade) {
      cmp('heeled', t.heeled, b.subarray(p + A_HEELED, p + A_HEELED + STREET));
      cmp('head', t.head, a.subarray(o + A_HEAD, o + A_HEAD + 16));
      cmp('palette', t.laid, b.subarray(p + A_LAID, p + A_LAID + 288));
    }
  }

  dispose(): void {
    for (const l of this.links) l.worker.terminate();
    this.links.length = 0;
  }
}

/** a pooled person's step's answer, read the frame after it was asked (StepResult's shape, spawn.ts reads it as it reads
 *  the page rig's) */
class PooledResult {
  private readonly heeledView: Float32Array;
  private readonly headView: Float64Array;
  readonly laid: Float32Array;
  readonly fw: Float32Array;
  constructor(private readonly rig: PooledHumanRig) {
    const l = rig.link, o = rig.slot * A64, p = rig.slot * A32;
    this.heeledView = l.out32.subarray(p + A_HEELED, p + A_HEELED + STREET);
    this.headView = l.out64.subarray(o + A_HEAD, o + A_HEAD + 16);
    this.laid = l.out32.subarray(p + A_LAID, p + A_LAID + 288);
    this.fw = l.out32.subarray(p + A_FW, p + A_FW + rig.pool.info.shapes.length);
  }
  /** the street's own matrices in the shoes' stance (a view on the shared memory: good until the person's next step is
   *  asked) */
  get heeled(): Float32Array { return this.heeledView; }
  /** where the root has travelled (the same array each time) */
  get root(): V3 { return this.rig.rootNow; }
  /** the posed head's map from the rest, made in the worker with the `fromRest` its step was asked with (a view) */
  head(fromRest: Float32Array): Float64Array {
    if (fromRest !== this.rig.fromRestSent) throw new Error('rig pool: the head asked from another rest than its step was');
    return this.headView;
  }
}

/** a person's rig in a rig worker: HumanRig's API (the same calls as WasmHumanRig, recorded for the worker), its steps
 *  asked one frame and answered the next */
export class PooledHumanRig extends RigCalls {
  readonly result: PooledResult;
  /** the page's twin (the pool's check) */
  twin: Twin | null = null;
  /** the step asked last, and the last answered and taken */
  private asked = 0;
  private taken = 0;
  /** the answer taken: the root, the layers' state, whether the face's weights were made */
  readonly rootNow: V3 = [0, 0, 0];
  private readonly stateNow = new Float64Array([-1, 0, 0, -1, 0, 0]);
  /** a layer's state as the calls made since the answer taken leave it (play, seek), until an answer after them */
  private readonly ahead: ({ s: AnimState; seq: number } | null)[] = [null, null];
  /** the rest the head's map was last asked from (its 12 sent) */
  fromRestSent: Float32Array | null = null;
  private freed = false;

  constructor(readonly pool: RigPool, readonly link: RigLink, slot: number) {
    super(slot);
    this.result = new PooledResult(this);
  }
  protected get names(): RigNames { return this.pool.names; }
  protected get k(): RigKernelCalls { return this.rec; }
  protected stateOf(layer: number): AnimState | null {
    const a = this.ahead[layer];
    if (a) return { ...a.s };
    if (layer > 1) return null;
    const c = this.stateNow[layer * 3];
    return c < 0 ? null : { clip: this.pool.clips.clips[c].name, t: this.stateNow[layer * 3 + 1], w: this.stateNow[layer * 3 + 2] };
  }

  /** the kernel's calls, recorded for the worker (and made on the twin, the check's) */
  private readonly rec: RigKernelCalls = {
    set_body: (s, rest, limits) => { this.put(Op.SetBody, s); this.link.arr(rest); this.link.arr(limits); this.twin?.rig.batch.kernel.set_body(this.twin.rig.slot, rest, limits); },
    play: (s, clip, layer, speed, blendIn, footLock) => {
      this.put(Op.Play, s); this.n5(clip, layer, speed, blendIn, footLock ? 1 : 0);
      if (layer <= 1) {
        const was = this.stateOf(layer);
        this.ahead[layer] = { s: { clip: this.pool.clips.clips[clip].name, t: 0, w: was || blendIn > 0 ? 0 : 1 }, seq: this.link.seq + 1 };
      }
      this.twin?.rig.batch.kernel.play(this.twin.rig.slot, clip, layer, speed, blendIn, footLock);
    },
    stop: (s, layer, blendOut) => { this.put(Op.Stop, s); this.link.num(layer); this.link.num(blendOut); this.twin?.rig.batch.kernel.stop(this.twin.rig.slot, layer, blendOut); },
    seek: (s, t, layer) => {
      this.put(Op.Seek, s); this.link.num(t); this.link.num(layer);
      const was = layer <= 1 ? this.stateOf(layer) : null;
      if (was) this.ahead[layer] = { s: { ...was, t }, seq: this.link.seq + 1 };
      this.twin?.rig.batch.kernel.seek(this.twin.rig.slot, t, layer);
    },
    set_speed: (s, v, layer) => { this.put(Op.SetSpeed, s); this.link.num(v); this.link.num(layer); this.twin?.rig.batch.kernel.set_speed(this.twin.rig.slot, v, layer); },
    set_base: (s, d) => { this.put(Op.SetBase, s); this.link.arr(d); this.twin?.rig.batch.kernel.set_base(this.twin.rig.slot, d); },
    set_ik: (s, limb, on, x, y, z, hasPole, px, py, pz, weight) => {
      this.put(Op.SetIK, s); this.n5(limb, on ? 1 : 0, x, y, z); this.n5(hasPole ? 1 : 0, px, py, pz, weight);
      this.twin?.rig.batch.kernel.set_ik(this.twin.rig.slot, limb, on, x, y, z, hasPole, px, py, pz, weight);
    },
    set_heel: (s, on, p0, p1, lift) => { this.put(Op.SetHeel, s); this.n4(on ? 1 : 0, p0, p1, lift); this.twin?.rig.batch.kernel.set_heel(this.twin.rig.slot, on, p0, p1, lift); },
    set_grip: (s, side, on, fingers, thumb) => { this.put(Op.SetGrip, s); this.n4(side, on ? 1 : 0, fingers, thumb); this.twin?.rig.batch.kernel.set_grip(this.twin.rig.slot, side, on, fingers, thumb); },
    look_at: (s, on, x, y, z, eyesOnly) => { this.put(Op.LookAt, s); this.n5(on ? 1 : 0, x, y, z, eyesOnly ? 1 : 0); this.twin?.rig.batch.kernel.look_at(this.twin.rig.slot, on, x, y, z, eyesOnly); },
    set_expression: (s, d) => { this.put(Op.SetExpression, s); this.link.arr(d); this.twin?.rig.batch.kernel.set_expression(this.twin.rig.slot, d); },
    play_visemes: (s, d) => { this.put(Op.PlayVisemes, s); this.link.arr(d); this.twin?.rig.batch.kernel.play_visemes(this.twin.rig.slot, d); },
    set_street_heel: (s, on, p0, p1, lift) => { this.put(Op.SetStreetHeel, s); this.n4(on ? 1 : 0, p0, p1, lift); this.twin?.rig.batch.kernel.set_street_heel(this.twin.rig.slot, on, p0, p1, lift); },
    face_ask: (s, preset, intensity, viseme, strength, clip, idle, seed, t0, arkit) => {
      this.put(Op.FaceAsk, s); this.n4(preset, intensity, viseme, strength); this.n4(clip, idle ? 1 : 0, seed, t0); this.link.arr(arkit);
      this.twin?.rig.batch.kernel.face_ask(this.twin.rig.slot, preset, intensity, viseme, strength, clip, idle, seed, t0, arkit);
    },
  };
  private put(code: number, slot: number): void {
    if (this.freed) throw new Error('rig pool: a call on a rig let go');
    this.link.op(code, slot);
    this.pool.soon();
  }
  private n4(a: number, b: number, c: number, d: number): void { const l = this.link; l.num(a); l.num(b); l.num(c); l.num(d); }
  private n5(a: number, b: number, c: number, d: number, e: number): void { this.n4(a, b, c, d); this.link.num(e); }

  /** a step asked (spawn.ts Human.update, where the page's rig is stepped at once): `dt` s by `o`; `fromRest` the rest
   *  the head's map is asked from (RigInfo.fromRest; null: no head). Its answer is asked with `done` once the face's
   *  call (faceAsk) is made, as the page's rig takes them in that order */
  step(dt: number, o: WasmStepOpts, fromRest: Float32Array | null): void {
    if (fromRest && fromRest !== this.fromRestSent) {
      this.fromRestSent = fromRest;
      this.put(Op.FromRest, this.slot);
      // (B.head's 12: the head's map from the rest, as StepResult.head sends it)
      for (let i = 0; i < 12; i++) this.link.num(fromRest[HEAD12 + i]);
    }
    this.put(Op.Step, this.slot);
    this.link.num(dt);
    this.link.num(flagsOf(o));
    if (this.twin) this.pool.twinStep(this.twin, dt, o);
  }
  /** the step's answer asked: the face's weights made at the person's time `t` and `age` when `face` (Human.faceTick) */
  done(face: boolean, t: number, age: number): void {
    const seq = ++this.link.seq;
    this.asked = seq;
    this.put(Op.Done, this.slot);
    this.n4(seq, face ? 1 : 0, t, age);
    if (this.twin) this.pool.twinDone(this.twin, face, t, age, this.fromRestSent);
  }
  /** a step asked and not yet taken */
  get pending(): boolean { return this.asked !== this.taken; }
  /** its answer is in */
  get answered(): boolean { return Atomics.load(this.link.seqs, this.slot) === this.asked; }
  /** the answer taken (call once `answered`): the root and the layers' state kept, the twin compared; true when the
   *  face's weights were made (`faceWeights`) */
  take(): boolean {
    const a = this.link.out64, o = this.slot * A64;
    this.taken = this.asked;
    this.rootNow[0] = a[o + A_ROOT]; this.rootNow[1] = a[o + A_ROOT + 1]; this.rootNow[2] = a[o + A_ROOT + 2];
    for (let i = 0; i < 6; i++) this.stateNow[i] = a[o + A_STATE + i];
    for (let l = 0; l < 2; l++) { const x = this.ahead[l]; if (x && x.seq <= this.taken) this.ahead[l] = null; }
    if (this.twin) this.pool.compare(this.twin, this);
    return a[o + A_MADE] === 1;
  }
  /** the face's shader weights the step's answer carries (a view: read it now) */
  get faceWeights(): Float32Array { return this.result.fw; }
  /** the street palette's bone texture rows the answer carries (gpuSkin.ts StreetPalette.setLaid) */
  get laid(): Float32Array { return this.result.laid; }

  free(): void {
    if (this.freed) return;
    this.put(Op.Remove, this.slot);
    this.freed = true;
    this.link.leave(this.slot);
    this.twin?.rig.free();
    this.twin = null;
  }
}
