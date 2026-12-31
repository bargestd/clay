/* tslint:disable */
/* eslint-disable */

export class Aerials {
    free(): void;
    [Symbol.dispose](): void;
    count(k: number): number;
    mats_ptr(k: number): number;
    constructor();
    own_ptr(k: number): number;
    /**
     * those of them the picture may show: they stand first, the others only cast
     */
    seen(k: number): number;
    /**
     * which are drawn at which level: `view` viewCull.pack's 33 floats; the camera in three's axes; the levels' reach
     * (m): near, middle, far (the mesh dish's at twice: it is four times the small ones' size). Each list
     * `level * MODELS + model`
     */
    select(view: Float32Array, cx: number, cy: number, cz: number, near: number, mid: number, far: number): void;
    /**
     * a chunk's building detail (Props.set's array: type, x, y, z, heading, variant), its aerials kept; an empty one
     * takes the chunk out. True when it had or has any (a refresh is due)
     */
    set(key: number, props: Float32Array): boolean;
    /**
     * records held
     */
    total(): number;
}

/**
 * A level of one of Kobina's dish models (dishbin.rs), for the page to make its geometry once
 */
export class DishMesh {
    free(): void;
    [Symbol.dispose](): void;
    indices(): Uint32Array;
    /**
     * layer, flags a vertex
     */
    lf(): Uint8Array;
    /**
     * `bin` dishes.bin, `mid` dishmid.bin; `model` in dishes.bin's order (0 white, 1 blue, 2 mesh); `level` 0 near,
     * 1 middle, 2 far
     */
    constructor(bin: Uint8Array, mid: Uint8Array, model: number, level: number);
    normals(): Float32Array;
    pivots(): Float32Array;
    positions(): Float32Array;
    uvs(): Float32Array;
}

/**
 * A model's arrays (models.rs Mesh), for the page to make its geometry once
 */
export class ModelMesh {
    free(): void;
    [Symbol.dispose](): void;
    aer(): Uint8Array;
    colors(): Uint8Array;
    indices(): Uint32Array;
    kit(): Uint8Array;
    kuv(): Float32Array;
    /**
     * `kind`: 2 the Yagi (the only coded one); `level`: 0 near, 1 middle, 2 far
     */
    constructor(kind: number, level: number);
    normals(): Float32Array;
    positions(): Float32Array;
    rod(): Float32Array;
}

/**
 * a chunk's aerials (place.rs)
 */
export function place(rings: Float32Array, ring_len: Uint16Array, params: Float32Array, seeds: Uint32Array, party: Uint32Array, obst: Float32Array, obst_len: Uint16Array, share: number): Float32Array;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_aerials_free: (a: number, b: number) => void;
    readonly __wbg_dishmesh_free: (a: number, b: number) => void;
    readonly __wbg_modelmesh_free: (a: number, b: number) => void;
    readonly aerials_count: (a: number, b: number) => number;
    readonly aerials_mats_ptr: (a: number, b: number) => number;
    readonly aerials_new: () => number;
    readonly aerials_own_ptr: (a: number, b: number) => number;
    readonly aerials_seen: (a: number, b: number) => number;
    readonly aerials_select: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => void;
    readonly aerials_set: (a: number, b: number, c: number, d: number) => number;
    readonly aerials_total: (a: number) => number;
    readonly dishmesh_indices: (a: number) => [number, number];
    readonly dishmesh_lf: (a: number) => [number, number];
    readonly dishmesh_new: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly dishmesh_normals: (a: number) => [number, number];
    readonly dishmesh_pivots: (a: number) => [number, number];
    readonly dishmesh_positions: (a: number) => [number, number];
    readonly dishmesh_uvs: (a: number) => [number, number];
    readonly modelmesh_aer: (a: number) => [number, number];
    readonly modelmesh_colors: (a: number) => [number, number];
    readonly modelmesh_indices: (a: number) => [number, number];
    readonly modelmesh_kit: (a: number) => [number, number];
    readonly modelmesh_kuv: (a: number) => [number, number];
    readonly modelmesh_new: (a: number, b: number) => number;
    readonly modelmesh_normals: (a: number) => [number, number];
    readonly modelmesh_positions: (a: number) => [number, number];
    readonly modelmesh_rod: (a: number) => [number, number];
    readonly place: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number) => [number, number];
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
