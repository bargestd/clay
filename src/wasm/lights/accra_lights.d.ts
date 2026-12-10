/* tslint:disable */
/* eslint-disable */

export class Lights {
    free(): void;
    [Symbol.dispose](): void;
    cam_ptr(): number;
    /**
     * static lights known
     */
    count(): number;
    dyn_ptr(): number;
    /**
     * This frame's block from the camera (`cam_ptr`) and `n_dyn` moving lights (`dyn_ptr`); returns the lights kept.
     */
    frame(n_dyn: number): number;
    constructor();
    out_ptr(): number;
    /**
     * an owner's records as they were sent (measuring only: the page leaves a kind of light out and gives it back)
     */
    owner_recs(owner: number): Float32Array;
    remove_owner(owner: number): void;
    /**
     * the lights of one owner (a chunk, a junction, the editor's set), replacing what it had; empty: none
     */
    set_owner(owner: number, recs: Float32Array): void;
    words(): number;
    kept: number;
    /**
     * last frame: candidates looked at, lights kept, static lights known
     */
    looked: number;
}

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_get_lights_kept: (a: number) => number;
    readonly __wbg_get_lights_looked: (a: number) => number;
    readonly __wbg_lights_free: (a: number, b: number) => void;
    readonly __wbg_set_lights_kept: (a: number, b: number) => void;
    readonly __wbg_set_lights_looked: (a: number, b: number) => void;
    readonly lights_cam_ptr: (a: number) => number;
    readonly lights_count: (a: number) => number;
    readonly lights_dyn_ptr: (a: number) => number;
    readonly lights_frame: (a: number, b: number) => number;
    readonly lights_new: () => number;
    readonly lights_out_ptr: (a: number) => number;
    readonly lights_owner_recs: (a: number, b: number) => [number, number];
    readonly lights_remove_owner: (a: number, b: number) => void;
    readonly lights_set_owner: (a: number, b: number, c: number, d: number) => void;
    readonly lights_words: (a: number) => number;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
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
