// What passes between the page (src/animals/animals.ts) and the animals' worker (src/workers/animals.worker.ts).

/** floats an animal drawn (wasm/accra-animals lib.rs INST); levels a model */
export const INST = 12, LEVELS = 4;
/** the riders and handlers (riders.rs): outfits, levels each, floats a person and a rope; the most ever drawn */
export const OUTFITS = 4, PEOPLE_LEVELS = 3, PEOPLE_WORDS = 24, ROPE = 12, PEOPLE_COUNTS = OUTFITS * PEOPLE_LEVELS + 2;
/** bones a row of the pose texture, texels a row */
export const BONES = 30, ROW = BONES * 3;
/** in, as f64: the eye (x, y, z), dt, pixels a metre at a metre, the origin (x, z), the view-projection about the eye (16) */
export const IN = 23;
/** out: the origin (f64 x, z), then lib.rs reply's words, from this float on */
export const OUT_AT = 6, HEAD = 7;
export const wordsFor = (cap: number, models: number): number => OUT_AT + HEAD + models * 2 * LEVELS + cap * (INST * 2 + ROW * 4) + PEOPLE_COUNTS + 48 * (PEOPLE_WORDS + 2 * ROPE) + 8192;

import type { TouchAsk } from '../shore/touch';

export type AnimalRequest =
  | { type: 'start'; cap: number; reach: number; bias: number; x0: number; z0: number; models: { kind: number; nb: number; f: Float32Array; ride?: Float32Array }[] }
  | { type: 'people'; v: Float32Array } | { type: 'hold'; level: number }
  | { type: 'add'; recs: Float64Array[] }
  | { type: 'remove'; ids: number[] }
  | { type: 'corners'; v: Float32Array }
  | { type: 'ground' }
  | TouchAsk
  | { type: 'areas'; data: Float64Array }
  | { type: 'freeze'; on: boolean }
  | { type: 'frame'; buf: ArrayBuffer };
export type AnimalReply = { type: 'frame'; buf: ArrayBuffer; ms: number } | { type: 'came'; v: Float32Array } | { type: 'error'; message: string };
