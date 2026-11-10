/* tslint:disable */
/* eslint-disable */

export class Vis {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * A building chunk's occluders (src/gen/occluders.ts): per building n, y0, y1 (dm), then n vertices (dm from the
     * chunk centre, x east, y north), counter-clockwise. `ox`, `oy`: the chunk centre (m; x east, y north).
     */
    add_chunk(key: number, ox: number, oy: number, data: Int16Array): void;
    /**
     * buildings drawn at the last request
     */
    buildings(): number;
    chunk_count(): number;
    /**
     * One request: `vp` the camera's projection times view (16 numbers, column-major), the camera in three's axes,
     * the occluders' range (m) and the view's focal length in buffer pixels (half the height over tan of half the
     * vertical angle). Returns how many boxes are hidden; `out()` holds 1 for each.
     */
    cull(vp: Float32Array, cx: number, cy: number, cz: number, range: number, focal: number): number;
    /**
     * Ids no longer judged.
     */
    free_boxes(ids: Uint32Array): void;
    constructor(w: number, h: number);
    out_len(): number;
    out_ptr(): number;
    remove_chunk(key: number): void;
    /**
     * Boxes to judge: `ids[k]` takes `boxes[6k .. 6k + 6]` (min x, y, z, max x, y, z in three's axes).
     */
    set_boxes(ids: Uint32Array, boxes: Float32Array): void;
    /**
     * walls drawn at the last request
     */
    walls(): number;
}

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_vis_free: (a: number, b: number) => void;
    readonly vis_add_chunk: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly vis_buildings: (a: number) => number;
    readonly vis_chunk_count: (a: number) => number;
    readonly vis_cull: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => number;
    readonly vis_free_boxes: (a: number, b: number, c: number) => void;
    readonly vis_new: (a: number, b: number) => number;
    readonly vis_out_len: (a: number) => number;
    readonly vis_out_ptr: (a: number) => number;
    readonly vis_remove_chunk: (a: number, b: number) => void;
    readonly vis_set_boxes: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly vis_walls: (a: number) => number;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
