// The messages between the balconies' renderer (src/render/balconies.ts) and its worker (src/workers/balcony.worker.ts).

/** the request's numbers (wasm/accra-gen balcony_select.rs P_LEN): camera x, y (north), h; far, fine; the view */
export const BAL_P = 14 + 24;

export type BalconyRequest =
  | { type: 'init' }
  /** a chunk's parts: the building detail job's seven lists and index, passed on untouched */
  | { type: 'add'; key: number; lists: Float32Array[]; index: Float32Array }
  | { type: 'remove'; key: number }
  /** choose: `caps` records each mesh's region holds in `f` (regions one after another), `p` the camera and view */
  | { type: 'select'; id: number; p: Float32Array; caps: Uint32Array; f: Float32Array }
  /** the balconies held within `r` of (x, y) (the look tool) */
  | { type: 'near'; id: number; x: number; y: number; r: number };

export type BalconyAnswer =
  /** `ok` false: a count is over its cap and nothing was copied (the page grows and asks again) */
  | { type: 'lists'; id: number; ok: boolean; counts: Uint32Array; balconies: number; ms: number; f: Float32Array }
  | { type: 'near'; id: number; list: Float32Array }
  | { type: 'failed'; what: string };
