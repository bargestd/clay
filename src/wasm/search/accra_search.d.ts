/* tslint:disable */
/* eslint-disable */

export class Names {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * places, each numbered on from the last: their names a line each, a place's forms a tab apart, its own name first;
     * its kind, where it is (local m), how long its name is as written, and whether it stands whoever else has its name
     * (1: a fuel station; else a name and kind are there once, and the later ones never match)
     */
    add(text: string, group: Uint8Array, x: Float64Array, y: Float64Array, len: Uint8Array, own: Uint8Array): void;
    constructor();
    /**
     * the best `limit` for `q`, best first: each place's number, the tier it matched in and which of its forms did. `x`, `y`: the
     * camera (local m). Nothing typed: the bookmarks, then the landmarks nearest the camera
     */
    search(q: string, x: number, y: number, limit: number): Uint32Array;
    /**
     * without the places of a kind: the old numbers of those that stay, which are numbered again in that order
     */
    without(group: number): Uint32Array;
    readonly size: number;
}

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_names_free: (a: number, b: number) => void;
    readonly names_add: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number) => void;
    readonly names_new: () => number;
    readonly names_search: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number];
    readonly names_size: (a: number) => number;
    readonly names_without: (a: number, b: number) => [number, number];
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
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
