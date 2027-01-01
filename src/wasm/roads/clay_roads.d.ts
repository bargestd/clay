/* tslint:disable */
/* eslint-disable */

/**
 * one road's points (x, y each) as it runs, rounded: what the editor draws, picks and frames
 */
export function line(pts: Float64Array): Float64Array;

/**
 * The roads `d` (HEAD numbers each, then its points: m east and north) laid out, as one list: how many pieces, corners, surfaces and
 * stop lines, then each in turn.
 * A piece: road, where it starts along it, what its two ends lose of their surface, of their lines, whether each is a dead end, its line.
 * A corner: road and side it comes from, road and side it goes to, its line. (A line: how many places, then each: x, y, its way, how far.)
 * A surface: road, how many points, how many numbers in its triangles, the points, the triangles.
 * A stop line: road, x, y, the way out of the junction, from and to (m right of it).
 */
export function plan(d: Float64Array): Float64Array;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly line: (a: number, b: number) => [number, number];
    readonly plan: (a: number, b: number) => [number, number];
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
