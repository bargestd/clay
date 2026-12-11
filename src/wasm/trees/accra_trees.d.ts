/* tslint:disable */
/* eslint-disable */

export class Grown {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    bark_across(): Float32Array;
    bark_axis(): Float32Array;
    bark_base(): Float32Array;
    bark_dir(): Float32Array;
    bark_foot(): Float32Array;
    bark_idx(): Uint32Array;
    bark_nrm(): Float32Array;
    bark_pos(): Float32Array;
    bark_uv(): Float32Array;
    /**
     * height, reach, branches, leaves
     */
    bounds(): Float32Array;
    leaf_base(): Float32Array;
    leaf_idx(): Uint32Array;
    leaf_nrm(): Float32Array;
    leaf_pos(): Float32Array;
    leaf_uv(): Float32Array;
}

/**
 * the tree at a level of detail (-1: the options as given; 0 near, 1 mid, 2 far: ez::LODS)
 */
export function grow_ez(opts: Float32Array, lod: number): Grown;

/**
 * ez::LODS, a row of six a level
 */
export function lod_table(): Float32Array;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_grown_free: (a: number, b: number) => void;
    readonly grow_ez: (a: number, b: number, c: number) => number;
    readonly grown_bark_across: (a: number) => [number, number];
    readonly grown_bark_axis: (a: number) => [number, number];
    readonly grown_bark_base: (a: number) => [number, number];
    readonly grown_bark_dir: (a: number) => [number, number];
    readonly grown_bark_foot: (a: number) => [number, number];
    readonly grown_bark_idx: (a: number) => [number, number];
    readonly grown_bark_nrm: (a: number) => [number, number];
    readonly grown_bark_pos: (a: number) => [number, number];
    readonly grown_bark_uv: (a: number) => [number, number];
    readonly grown_bounds: (a: number) => [number, number];
    readonly grown_leaf_base: (a: number) => [number, number];
    readonly grown_leaf_idx: (a: number) => [number, number];
    readonly grown_leaf_nrm: (a: number) => [number, number];
    readonly grown_leaf_pos: (a: number) => [number, number];
    readonly grown_leaf_uv: (a: number) => [number, number];
    readonly lod_table: () => [number, number];
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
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
