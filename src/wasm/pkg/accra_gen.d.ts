/* tslint:disable */
/* eslint-disable */

/**
 * Walls and roofs of a chunk's buildings (straight-skeleton roofs, parapets, eaves). The caller decides what to build
 * (style, pitch, colours, heights) per building; this builds the geometry. See `roof.rs` for the output layout.
 */
export class BuildingMesher {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * `rings`: rings per building; `ring_len`: vertices per ring; `verts`: x, y pairs in `quant` units relative to
     * (ox, oy). `params` (f32 x 12 per building): style, pitch, overhang, maxRise, yBase, yEave, yGround, parapet,
     * uOff, front edge, party-wall mask, 0 (style < 0 skips the building). `bytes` (u8 x 12): wall rgb, roof rgb, wall class, roof class, type, floors, seed, 0.
     */
    add(rings: Uint8Array, ring_len: Uint16Array, verts: Int32Array, params: Float32Array, bytes: Uint8Array, ox: number, oy: number, quant: number): void;
    clear(): void;
    colors(): Uint8Array;
    /**
     * Outcome counts: skeleton, without eaves, hip instead of gable, flat fallback, skillion, skipped.
     */
    counts(): Uint32Array;
    index_count(): number;
    indices(): Uint32Array;
    constructor();
    positions(): Float32Array;
    styles(): Uint8Array;
    uvs(): Float32Array;
    vertex_count(): number;
    /**
     * Per vertex [wall segment length (0.25 m), edge class, segment hash, 0].
     */
    walls(): Uint8Array;
}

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
    readonly __wbg_buildingmesher_free: (a: number, b: number) => void;
    readonly __wbg_extruder_free: (a: number, b: number) => void;
    readonly buildingmesher_add: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number) => void;
    readonly buildingmesher_clear: (a: number) => void;
    readonly buildingmesher_colors: (a: number) => [number, number];
    readonly buildingmesher_counts: (a: number) => [number, number];
    readonly buildingmesher_index_count: (a: number) => number;
    readonly buildingmesher_indices: (a: number) => [number, number];
    readonly buildingmesher_new: () => number;
    readonly buildingmesher_positions: (a: number) => [number, number];
    readonly buildingmesher_styles: (a: number) => [number, number];
    readonly buildingmesher_uvs: (a: number) => [number, number];
    readonly buildingmesher_vertex_count: (a: number) => number;
    readonly buildingmesher_walls: (a: number) => [number, number];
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
