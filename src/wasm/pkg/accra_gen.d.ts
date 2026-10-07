/* tslint:disable */
/* eslint-disable */

export class Extruder {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * Extrude every building of a chunk. Returns the vertex count; read buffers with positions()/uvs()/indices().
     */
    extrude(rings: Uint8Array, ring_len: Uint16Array, verts: Int32Array, heights_dm: Uint16Array, ox: number, oy: number, quant: number): number;
    index_count(): number;
    indices(): Uint32Array;
    constructor(detail: Uint16Array, dw: number, dh: number, dbounds: Float64Array, dres: number, ring: Uint16Array, rw: number, rh: number, rbounds: Float64Array, rres: number, h_offset: number, h_step: number);
    positions(): Float32Array;
    uvs(): Float32Array;
}

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_extruder_free: (a: number, b: number) => void;
    readonly extruder_extrude: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number) => number;
    readonly extruder_index_count: (a: number) => number;
    readonly extruder_indices: (a: number) => [number, number];
    readonly extruder_new: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number, p: number) => number;
    readonly extruder_positions: (a: number) => [number, number];
    readonly extruder_uvs: (a: number) => [number, number];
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
