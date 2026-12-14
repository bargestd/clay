// Adam's rig worker (14 Dec 2026; Kobina wants the page's main thread for WebGL only, "a pretty fast crowd system"):
// the people's rigs stepped here, not on the page. One batch of Adam's rig kernel (wasm/accra-rig through rig/wasm.ts
// RigBatch, made here exactly as the page makes it: the same clips' frames, the same expressions' tables), each person
// a slot. The page (src/human/rigPool.ts) writes a frame's calls into shared memory as numbers, in the order it made
// them, and wakes this worker; each call is the kernel's own method with the very numbers the page's own batch would
// have been given (rig/wasm.ts RigCalls makes them for both), so every step answers the same to the bit. After a
// person's step (and its face's mix, rig/wasm.ts faceStep), its answer is written back: the root, the street's own
// matrices in the shoes' stance, the head's map from the rest (rig/posed.ts headMatrix, the kernel's `head`), the
// street palette's bone texture rows (gpuSkin.ts StreetPalette, pal.rs), the face's shader weights, the clips' state;
// then the person's step number, so the page never reads a half-written answer.
import { loadRig, RigBatch, clipsOfFrames, rigWasm, STREET } from './rig/wasm';
import { Palette } from '../wasm/rig/accra_rig.js';
import type { ExprInfo } from './expressions';
import type { ClipInfo } from './rig/clips';
import { A32, A64, A_FW, A_HEAD, A_HEELED, A_LAID, A_MADE, A_ROOT, A_STATE, C_COUNT, C_DONE, C_FACE, C_POSTED, Op, RIG_CAP, S_BUSY, S_FRAMES, S_LONGEST, S_STEPS, type RigShared } from './rig/poolMem';

interface Init {
  type: 'init'; module: WebAssembly.Module; shared: RigShared;
  clips: { clips: ClipInfo[]; rest: Float32Array; fps: number; frames: Float32Array }; info: ExprInfo;
}

let batch: RigBatch;
let pal: Palette;
let ctrl: Int32Array, stats: Float64Array, seqs: Int32Array, ops: Float64Array, out64: Float64Array, out32: Float32Array;
/** each page slot's kernel slot (-1: none) */
const kslot = new Int32Array(RIG_CAP).fill(-1);
/** each page slot's last step's flags (its answer carries the heeled matrices when they were made) */
const flags = new Uint8Array(RIG_CAP);
/** the face's shapes (the weights an answer carries) */
let shapes = 0;
/** the last frame done */
let seen = 0;

const F_HEELED = 8;

function init(m: Init): void {
  void loadRig(m.module);
  const s = m.shared;
  ctrl = new Int32Array(s.ctrl); stats = new Float64Array(s.stats); seqs = new Int32Array(s.seqs);
  ops = new Float64Array(s.ops); out64 = new Float64Array(s.out64); out32 = new Float32Array(s.out32);
  // (the page's own batch's making, from the same frames: rig/wasm.ts RigBatch)
  const c = m.clips;
  batch = new RigBatch(clipsOfFrames(c.clips, c.rest, c.fps, c.frames), m.info, RIG_CAP);
  shapes = batch.faceNames ? m.info.shapes.length : 0;
  // (the street palette's layout, as gpuSkin.ts StreetPalette lays it out on the page: its first 18 bones in order)
  pal = new Palette(Uint16Array.from({ length: 18 }, (_, i) => i), STREET);
  Atomics.store(ctrl, C_FACE, batch.faceNames ? 1 : 0);
  // (the page waits on this word (rigPool.ts make): woken, not left to its 60 s timeout; 14 Dec 2026, the queue's A/B
  // found every page with the workers ready 60 s later than without)
  Atomics.notify(ctrl, C_FACE);
  void loop();
}

/** the views on the kernel's memory and the layout's own (made again when the memory grew) */
let palBuf: ArrayBuffer | null = null, palIn = new Float32Array(0), palOut = new Float32Array(0);
function palViews(): void {
  const mem = rigWasm()!.memory.buffer;
  if (mem === palBuf) return;
  palBuf = mem;
  palIn = new Float32Array(mem, pal.inp_ptr(), pal.inp_len());
  palOut = new Float32Array(mem, pal.mats_ptr(), 16 * 18);
}
const arr = (i: number, n: number) => ops.slice(i, i + n);
/** the kernel's memory as f64s (made again when it grew) */
let m64 = new Float64Array(0);
function mem64(): Float64Array {
  const mem = rigWasm()!.memory.buffer;
  if (m64.buffer !== mem) m64 = new Float64Array(mem);
  return m64;
}

/** a frame's calls, in the order the page made them */
function run(n: number): void {
  const o = ops, k = batch.kernel;
  let i = 0;
  while (i < n) {
    const code = o[i], s = o[i + 1];
    i += 2;
    const q = kslot[s];
    switch (code) {
      case Op.Add: {
        const info = o[i] !== 0, rl = o[i + 1];
        const rest = arr(i + 2, rl), ll = o[i + 2 + rl], lim = arr(i + 3 + rl, ll);
        i += 3 + rl + ll;
        kslot[s] = k.add(rest, lim, info);
        batch.views(true);
        break;
      }
      case Op.Remove: if (q >= 0) k.remove(q); kslot[s] = -1; break;
      case Op.SetBody: {
        const rl = o[i], rest = arr(i + 1, rl), ll = o[i + 1 + rl], lim = arr(i + 2 + rl, ll);
        i += 2 + rl + ll;
        k.set_body(q, rest, lim);
        break;
      }
      case Op.Play: k.play(q, o[i], o[i + 1], o[i + 2], o[i + 3], o[i + 4] !== 0); i += 5; break;
      case Op.Stop: k.stop(q, o[i], o[i + 1]); i += 2; break;
      case Op.Seek: k.seek(q, o[i], o[i + 1]); i += 2; break;
      case Op.SetSpeed: k.set_speed(q, o[i], o[i + 1]); i += 2; break;
      case Op.SetBase: { const l = o[i]; k.set_base(q, arr(i + 1, l)); i += 1 + l; break; }
      case Op.SetIK: k.set_ik(q, o[i], o[i + 1] !== 0, o[i + 2], o[i + 3], o[i + 4], o[i + 5] !== 0, o[i + 6], o[i + 7], o[i + 8], o[i + 9]); i += 10; break;
      case Op.SetHeel: k.set_heel(q, o[i] !== 0, o[i + 1], o[i + 2], o[i + 3]); i += 4; break;
      case Op.SetGrip: k.set_grip(q, o[i], o[i + 1] !== 0, o[i + 2], o[i + 3]); i += 4; break;
      case Op.LookAt: k.look_at(q, o[i] !== 0, o[i + 1], o[i + 2], o[i + 3], o[i + 4] !== 0); i += 5; break;
      case Op.SetExpression: { const l = o[i]; k.set_expression(q, arr(i + 1, l)); i += 1 + l; break; }
      case Op.PlayVisemes: { const l = o[i]; k.play_visemes(q, arr(i + 1, l)); i += 1 + l; break; }
      case Op.SetStreetHeel: k.set_street_heel(q, o[i] !== 0, o[i + 1], o[i + 2], o[i + 3]); i += 4; break;
      case Op.FaceAsk: {
        const l = o[i + 8];
        k.face_ask(q, o[i], o[i + 1], o[i + 2], o[i + 3], o[i + 4], o[i + 5] !== 0, o[i + 6], o[i + 7], arr(i + 9, l));
        i += 9 + l;
        break;
      }
      // (a face channel named on the page: its id in the slot's place)
      case Op.Channel: k.face_channel(s, o[i]); i += 1; break;
      case Op.FromRest: k.set_from_rest(q, Float32Array.from(o.subarray(i, i + 12))); i += 12; break;
      case Op.Step: {
        batch.views();
        batch.ins[q * 2] = o[i];
        batch.ins[q * 2 + 1] = o[i + 1];
        flags[s] = o[i + 1];
        k.step_one(q);
        stats[S_STEPS]++;
        i += 2;
        break;
      }
      case Op.Done: answer(s, q, o[i], o[i + 1] !== 0, o[i + 2], o[i + 3]); i += 4; break;
      default: throw new Error(`rig worker: no call ${code} at ${i - 2} of ${n}`);
    }
  }
}

/** a person's answer after its step: written whole, then its step's number */
function answer(s: number, q: number, seq: number, face: boolean, t: number, age: number): void {
  const k = batch.kernel, a = s * A64, b = s * A32;
  const made = face && k.face_step(q, t, age) === 1;
  batch.views();
  out64.set(batch.root.subarray(q * 3, q * 3 + 3), a + A_ROOT);
  out64[a + A_MADE] = made ? 1 : 0;
  if (made) out32.set(batch.fw.subarray(q * batch.fwStride, q * batch.fwStride + shapes), b + A_FW);
  if (flags[s] & F_HEELED) {
    const heeled = batch.heeled.subarray(q * STREET, (q + 1) * STREET);
    out32.set(heeled, b + A_HEELED);
    // (the head's map from the rest: rig/posed.ts headMatrix of these matrices, as StepResult.head makes it)
    out64.set(batch.head(q), a + A_HEAD);
    // (the street palette's rows: gpuSkin.ts StreetPalette.set's layout, pal.rs)
    palViews();
    palIn.set(heeled);
    pal.street();
    palViews();
    out32.set(palOut, b + A_LAID);
  }
  for (let l = 0; l < 2; l++) {
    const p = k.state(q, l) >> 3, m = mem64();
    out64[a + A_STATE + l * 3] = m[p]; out64[a + A_STATE + l * 3 + 1] = m[p + 1]; out64[a + A_STATE + l * 3 + 2] = m[p + 2];
  }
  Atomics.store(seqs, s, seq);
}

async function loop(): Promise<void> {
  const wa = (Atomics as unknown as { waitAsync(a: Int32Array, i: number, v: number): { async: boolean; value: Promise<string> | string } }).waitAsync;
  for (;;) {
    const w = wa(ctrl, C_POSTED, seen);
    if (w.async) await w.value;
    const posted = Atomics.load(ctrl, C_POSTED);
    if (posted === seen) continue;
    const t0 = performance.now();
    try { run(Atomics.load(ctrl, C_COUNT)); } catch (e) { console.error(e); }
    const ms = performance.now() - t0;
    stats[S_BUSY] += ms;
    stats[S_FRAMES]++;
    if (ms > stats[S_LONGEST]) stats[S_LONGEST] = ms;
    seen = posted;
    Atomics.store(ctrl, C_DONE, posted);
    Atomics.notify(ctrl, C_DONE);
  }
}

self.onmessage = (e: MessageEvent<Init>) => { if (e.data.type === 'init') init(e.data); };
