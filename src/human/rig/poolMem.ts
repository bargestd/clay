// The rig workers' shared memory (Adam, 14 Dec 2026; Kobina: the page's main thread for WebGL only): what the page and a
// rig worker (src/human/rigWorker.ts) read and write in the SharedArrayBuffers between them, laid out once here for
// both sides (src/human/rigPool.ts is the page's). A frame's calls go one way as numbers (`ops`), a person's answers
// come back the other (`out64`, `out32`), each person's marked done by its step's number (`seqs`) once all of it is
// written, so the page never reads a half-written answer: it reads a person's answer only when its number is the one
// it asked for, and asks that person's next step only after reading it.

/** the people a rig worker holds */
export const RIG_CAP = 128;
/** the calls a frame can carry (f64s): a crowd's steps are 6 to 14 a person, a person made some 300 */
export const RIG_OPS = 1 << 15;

/** the control words (Int32): the frame posted by the page, the frame done by the worker, the posted frame's calls (f64s),
 *  and whether the worker's faces are the kernel's (1) or not (0; -1 not known yet) */
export const C_POSTED = 0, C_DONE = 1, C_COUNT = 2, C_FACE = 3, C_WORDS = 8;
/** the worker's own count (Float64): ms busy, frames done, steps made, the longest frame (ms) */
export const S_BUSY = 0, S_FRAMES = 1, S_STEPS = 2, S_LONGEST = 3, S_WORDS = 4;

/** a person's answer, f64s: the root's travel (3), the head's map from the rest (THREE.Matrix4's 16), layers 0 and 1's
 *  clip, time and weight (6: clip -1 none), whether the face's weights were made (1) */
export const A_ROOT = 0, A_HEAD = 3, A_STATE = 19, A_MADE = 25, A64 = 32;
/** and f32s: the street's own matrices in the shoes' stance (48 × 12, rig/wasm.ts `heeled`), the street palette's bone
 *  texture rows (18 × 16, gpuSkin.ts StreetPalette's layout), the face's shader weights (face.rs SMAX) */
export const A_HEELED = 0, A_LAID = 576, A_FW = 576 + 288, A32 = 576 + 288 + 128;

/** the calls, each [code, slot, ...]: a person's (the kernel's own methods, rig/wasm.ts RigKernelCalls, their numbers
 *  as given), its step and its answer (DONE) */
export const Op = {
  Add: 1, Remove: 2, SetBody: 3, Play: 4, Stop: 5, Seek: 6, SetSpeed: 7, SetBase: 8, SetIK: 9, SetHeel: 10, SetGrip: 11, LookAt: 12,
  SetExpression: 13, PlayVisemes: 14, SetStreetHeel: 15, FaceAsk: 16, Channel: 17, FromRest: 18, Step: 19, Done: 20,
} as const;

/** the buffers one rig worker shares with the page */
export interface RigShared {
  ctrl: SharedArrayBuffer; stats: SharedArrayBuffer; seqs: SharedArrayBuffer; ops: SharedArrayBuffer;
  out64: SharedArrayBuffer; out32: SharedArrayBuffer;
}
export function rigShared(): RigShared {
  return {
    ctrl: new SharedArrayBuffer(C_WORDS * 4), stats: new SharedArrayBuffer(S_WORDS * 8), seqs: new SharedArrayBuffer(RIG_CAP * 4),
    ops: new SharedArrayBuffer(RIG_OPS * 8), out64: new SharedArrayBuffer(RIG_CAP * A64 * 8), out32: new SharedArrayBuffer(RIG_CAP * A32 * 4),
  };
}

/** whether the page can share memory with its workers (cross-origin isolated: COOP/COEP, vite.config.ts and
 *  public/_headers), and wait on it without blocking (Atomics.waitAsync) */
export function canShareRigs(): boolean {
  return typeof SharedArrayBuffer !== 'undefined' && (globalThis as { crossOriginIsolated?: boolean }).crossOriginIsolated === true
    && typeof (Atomics as unknown as { waitAsync?: unknown }).waitAsync === 'function';
}
