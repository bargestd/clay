// What crosses between the page and the vegetation's worker (src/workers/veg.worker.ts). Kept apart from the worker's
// own file so the page can read it without running the worker's code.

/** records at the start of the two travelling buffers that are not instance records: floats 0 to 63 of the first are
 *  the camera on the way in (wasm/accra-veg select) and the pass's numbers on the way back (VEG_H); from float 64, the
 *  runs of impostors in view */
export const VEG_HEAD = 256;
/** floats of the head on the way back: the lists' counts from 0 (model * 4 + rung, then a shrub kind's near and far:
 *  wasm/accra-veg HEAD; 88 of them with thirty kinds), then these from 96. Its first `VEG_HEAD_IN` floats carry the camera on the way in */
export const VEG_H = { thr: 96, shrubThr: 99, visited: 101, ms: 102, bench: 103, runs: 107, plants: 108, blocks: 109, run0: 128 } as const;
export const VEG_HEAD_IN = 64, VEG_HEAD_OUT = 128;
/** runs an answer can carry (three floats each: block, first index byte, indices) */
export const VEG_RUNS = Math.floor((VEG_HEAD * 4 - VEG_H.run0) / 3);

/** `palm`: the palms' textures (public/veg/palm_bark_*.webp, royal_*.png: the coconut palm's bark, the royal palm's
 *  trunk and crownshaft), where palms have near crowns */
export interface VegTexWant { base: string; leaf: boolean; leafN: boolean; bark: boolean; barkN: boolean; palm?: boolean; shrub?: boolean; shrubPx?: number }

export type VegRequest =
  /** `caps`: records a model's list may hold on each rung (cards, mid, far, shadow), then a shrub kind's (near, far);
   *  `shrubH`: a shrub kind's height at scale 1; `farVerts`, `farPlants`: vertices an impostor, impostors a block */
  | { type: 'init'; caps: Uint32Array; heights: Float32Array; arch: Uint8Array; shrubH: Float32Array; farVerts: number; farPlants: number;
      /** send the canopy tile ('canopy': src/render/canopyAtlas.ts) of each chunk whose centre is within this many metres
       *  of the camera (each way), and take it back past it; 0: none */
      canopy?: number }
  /** a chunk's plants as the generator's worker made them (src/gen/vegetation.ts), handed on untouched */
  | { type: 'add'; key: number; ox: number; oz: number; inst: Float32Array; prm: Uint8Array; cells: Uint16Array }
  | { type: 'remove'; key: number }
  /** `f` and `b`: the travelling buffers (the camera in f's head); `runs`: time that many passes instead of one */
  | { type: 'select'; id: number; f: Float32Array; b: Uint8Array; runs: number }
  | ({ type: 'textures' } & VegTexWant);

export type VegAnswer =
  /** the selector is up; `index`: the impostors' index buffer (two triangles to four vertices, a block long) */
  | { type: 'ready'; index: Uint16Array }
  | { type: 'lists'; id: number; f: Float32Array; b: Uint8Array }
  /** a chunk's impostors: `n` plants from plant `start` of block `block` (whose origin is ox, oz), as vertices;
   *  `emptied`: a block that now holds nothing (-1: none) */
  | { type: 'far'; key: number; block: number; start: number; n: number; ox: number; oz: number; vf: Float32Array; vb: Uint8Array; emptied: number }
  | { type: 'freed'; block: number }
  /** the canopy tile of the chunk centred on (ox, oz) (wasm/accra-veg `canopy`, CAN_N x CAN_N bytes), or null: gone */
  | { type: 'canopy'; ox: number; oz: number; tile: Uint8Array | null }
  /** a texture's pixels (RGBA bytes, bottom row first, alpha not multiplied in): `layers` square layers of an array
   *  texture, top to bottom of the file, or 0 for a flat square texture */
  | { type: 'layers'; name: string; data: Uint8Array; size: number; layers: number; /** a flat one's height, where it is not square */ h?: number }
  /** a flat texture as a decoded bitmap (flipped), where the worker's browser cannot hand over pixels */
  | { type: 'bitmap'; name: string; bitmap: ImageBitmap }
  | { type: 'failed'; what: string };
