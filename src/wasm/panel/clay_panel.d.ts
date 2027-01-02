/* tslint:disable */
/* eslint-disable */

export class Rows {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * the rows, by number, in `found`; how many. Equal ones stay as they came
     */
    arrange(down: boolean): number;
    /**
     * what is wanted (the first `only` of `program`) and what they are in order of (the rest). False: it is not a program for these columns
     */
    ask(program: Float64Array, only: number): boolean;
    found(): number;
    constructor();
    /**
     * room for so many columns of so many rows; where it is (f64s in the memory)
     */
    room(rows: number, columns: number): number;
}

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_rows_free: (a: number, b: number) => void;
    readonly rows_arrange: (a: number, b: number) => number;
    readonly rows_ask: (a: number, b: number, c: number, d: number) => number;
    readonly rows_found: (a: number) => number;
    readonly rows_new: () => number;
    readonly rows_room: (a: number, b: number, c: number) => number;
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
