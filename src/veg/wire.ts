// What crosses between the page and the vegetation's worker (src/workers/veg.worker.ts). Kept apart from the worker's
// own file so the page can read it without running the worker's code.

/** records at the start of the two travelling buffers that are not instance records: the first floats of the first
 *  are the camera on the way in (wasm/accra-veg select) and the pass's numbers on the way back (VEG_H); after them the
 *  runs of impostors in view */
export const VEG_HEAD = 512;
/** the selector's lists: a tree model's four (model * 4 + rung: VEG_MODEL_MAX models), then a shrub kind's two (near,
 *  far: thirty-two kinds, then the eight other shapes some of them have) */
export const VEG_MODEL_MAX = 120, VEG_TREE_LISTS = VEG_MODEL_MAX * 4, VEG_LISTS = VEG_TREE_LISTS + 80;
/** floats of the head on the way back: the lists' counts from 0 (wasm/accra-veg HEAD), then these right after them
 *  (moved on 11 Dec 2026, when 120 tree models made the counts 544), the runs after the head. Its first `VEG_HEAD_IN`
 *  floats carry the camera on the way in */
export const VEG_H = { thr: VEG_LISTS, shrubThr: VEG_LISTS + 3, visited: VEG_LISTS + 5, ms: VEG_LISTS + 6, bench: VEG_LISTS + 7, runs: VEG_LISTS + 11, plants: VEG_LISTS + 12, blocks: VEG_LISTS + 13, shadowR: VEG_LISTS + 14,
  /** the hiding (Quality.vegHide): its view's columns, rows and join, the plants it hid */
  hide: VEG_LISTS + 15, run0: 608 } as const;
/** the hiding's view at most (wasm/accra-veg HIDE_W, HIDE_H): its depths travel after the records, rows this long */
export const VEG_HIDE_W = 192, VEG_HIDE_H = 112;
export const VEG_HEAD_IN = 64, VEG_HEAD_OUT = 608;
/** runs an answer can carry (three floats each: block, first index byte, indices) */
export const VEG_RUNS = Math.floor((VEG_HEAD * 4 - VEG_H.run0) / 3);

/** the textures to load: `leaf`, `leafN` the hedges' old leaf atlas; `twig`, `twigN` the trees' twig atlas (the playground's
 *  photo leaves; `twigDiv`: its sides halved that many times, where no tree is seen close enough to want it whole);
 *  `bark`, `barkN` their scanned barks; the shrubs' atlas; the far trees' impostors (Quality.vegImpostor) */
export interface VegTexWant { base: string; leaf: boolean; leafN: boolean; bark: boolean; barkN: boolean; twig?: boolean; twigN?: boolean; twigDiv?: number; shrub?: boolean; shrubPx?: number; /** the shrubs' far pictures */ shrubFar?: boolean }

export type VegRequest =
  /** `caps`: records the trees of each rung may take in all (cards, mid, far, shadow), then a shrub kind's (near, far);
   *  `heights`: each tree model's height at scale 1; `shrubH`: a shrub kind's; `farVerts`, `farPlants`: vertices an
   *  impostor, impostors a block */
  | { type: 'init'; caps: Uint32Array; heights: Float32Array; shrubH: Float32Array; farVerts: number; farPlants: number;
      /** send the canopy tile ('canopy': src/render/canopyAtlas.ts) of each chunk whose centre is within this many metres
       *  of the camera (each way), and take it back past it; 0: none */
      canopy?: number }
  /** a chunk's plants as the generator's worker made them (src/gen/vegetation.ts), handed on untouched */
  | { type: 'add'; key: number; ox: number; oz: number; inst: Float32Array; prm: Uint8Array; cells: Uint16Array }
  | { type: 'remove'; key: number }
  /** the tree models' heights are others (a project's own trees: src/veg/own.ts), for the chunks added from now on */
  | { type: 'heights'; heights: Float32Array }
  /** `f` and `b`: the travelling buffers (the camera in f's head; with the hiding on, its view's depths go back at the
   *  place f[60] names); `runs`: time that many passes instead of one */
  | { type: 'select'; id: number; f: Float32Array; b: Uint8Array; runs: number }
  | ({ type: 'textures' } & VegTexWant);

export type VegAnswer =
  /** the selector is up; `index`: the impostors' index buffer (two triangles to four vertices, a block long) */
  | { type: 'ready'; index: Uint16Array }
  | { type: 'lists'; id: number; f: Float32Array; b: Uint8Array }
  /** a chunk's impostors: `n` plants from plant `start` of block `block` (whose origin is ox, oz), a record each
   *  (`vf` four floats, `vb` four bytes: what the lists' records are);
   *  `emptied`: a block that now holds nothing (-1: none) */
  | { type: 'far'; key: number; block: number; start: number; n: number; ox: number; oz: number; vf: Float32Array; vb: Uint8Array; emptied: number }
  | { type: 'freed'; block: number }
  /** the canopy tile of the chunk centred on (ox, oz) (wasm/accra-veg `canopy`, CAN_N x CAN_N bytes), or null: gone */
  | { type: 'canopy'; ox: number; oz: number; tile: Uint8Array | null }
  /** a texture's pixels (RGBA bytes, bottom row first, alpha not multiplied in): `layers` square layers of an array
   *  texture, top to bottom of the file, or 0 for a flat square texture */
  | { type: 'layers'; name: string; data: Uint8Array; size: number; layers: number; /** a flat one's height, where it is not square */ h?: number;
      /** its mip levels after the first, each with all its layers (a cut-out's keep its cover: coverMips; the others
       *  the mean of four, the colour averaged as light: TexKit.mips), and the ms a cut-out's took */ mips?: Uint8Array[]; ms?: number }
  /** a flat texture as a decoded bitmap (flipped), where the worker's browser cannot hand over pixels */
  | { type: 'bitmap'; name: string; bitmap: ImageBitmap }
  | { type: 'failed'; what: string };
