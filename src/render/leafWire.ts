// What passes between the page (src/render/leaves.ts) and the leaves' worker (src/workers/leaves.worker.ts): one buffer
// that goes to and fro, laid out here, and the messages round it. In 32-bit words.

/** floats a bed (wasm/accra-veg edits.rs, wasm/accra-leaves game.rs BED) */
export const BEDF = 16;
/** words a leaf drawn, floats a sheet tile drawn, heights a side of a sheet tile (game.rs put, pack_sheet, MAT) */
export const LEAF_U = 8, SHEET_F = 8, MAT = 17;
/** sheet tiles' heights sent at most a frame */
export const HEIGHTS_MAX = 48;
/** in: 0..5 the eye (f64 x, y, z), 6..7 the page's clock (f64 ms); 8 dt, 9 pixels a metre at a metre, 10 street vehicles, 11 game vehicles, 12 how far
 *  between the two snapshots, 13 the seconds between them, 14, 15 their origin; 16..37 the view-projection about the
 *  eye, where it looks, the wind (x, z, gust); CARS_AT: 16 game vehicles of 8, then the street's of 12 */
export const CARS_AT = 64;
export const STREET_MAX = 512;
/** out: 0..3 the origin (f64 x, z); then these words; F_HEAD the lists one after another: lying leaves by level (only
 *  when they changed), those in the air, the sheets' three lists, the terrain's corners asked for, then each slot of
 *  heights as its number and its 17 x 17 x 4 floats */
export const OUT = { info: 8, rest: 20, air: 23, sheet: 26, ask: 29, heights: 30, ms: 31 } as const;
export const F_HEAD = 32;
export const wordsFor = (cap: number, air: number, slots: number): number =>
  Math.max(CARS_AT + 16 * 8 + STREET_MAX * 12, F_HEAD + (cap + air) * LEAF_U + slots * SHEET_F + 8192 + HEIGHTS_MAX * (1 + MAT * MAT * 4));

export type LeafRequest =
  | { type: 'start'; cap: number; reach: number; air: number; far: number; slots: number; x0: number; z0: number; loose: boolean; tex: number }
  | { type: 'halves'; half: Float32Array; halfW: Float32Array }
  | { type: 'beds'; key: number; beds: Float32Array | null; cx: number; cz: number }
  | { type: 'mesh'; id: number; pos: Float32Array; index: Uint32Array | Uint16Array | null; m: Float32Array }
  | { type: 'unmesh'; id: number }
  | { type: 'corners'; v: Float32Array }
  | { type: 'ground'; x0: number; z0: number; x1: number; z1: number }
  | { type: 'wet'; wet: number }
  | { type: 'paint'; k: number; gen: number; last: boolean }
  | { type: 'frame'; buf: ArrayBuffer };
export type LeafReply =
  | { type: 'frame'; buf: ArrayBuffer }
  /** where a chunk's leaves lie: west, north, east, south (three x, z) */
  | { type: 'bounds'; key: number; box: Float64Array }
  /** a leaf's colour, relief and litter, each with its smaller levels one after another */
  | { type: 'paint'; k: number; gen: number; pics: Uint8Array[]; mips: Uint8Array[]; ms: number }
  | { type: 'error'; message: string };
