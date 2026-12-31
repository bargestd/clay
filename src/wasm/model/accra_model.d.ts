/* tslint:disable */
/* eslint-disable */

/**
 * a model's file, held for its objects' reading (one copy of the file into this module's memory)
 */
export class GlbFile {
    free(): void;
    [Symbol.dispose](): void;
    constructor(bytes: Uint8Array);
    /**
     * an object's arrays. `world`: its node's world matrix; `instanced`: its mesh kept in its own axes; `prims`, PRIM a
     * drawn primitive, each checked by the page: POSITION's byte offset in the file and its vertex count, NORMAL's
     * offset, TEXCOORD_0's (-1: none), the indices' (-1: none), their count and bytes each (1, 2 or 4), the material
     * slot, the colour as 0xrrggbb
     */
    object(world: Float64Array, instanced: boolean, prims: Int32Array): ReadObject;
}

/**
 * the overlay being written
 */
export class Overlay {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * the accessors' numbers, ACC each
     */
    accessors(): Float64Array;
    /**
     * an object's primitives (glb.ts writeOverlay, an object): [error (0; 1: its world matrix has no inverse; 2: a
     * triangle past its vertices), then five a primitive: its material slot and its POSITION, NORMAL, TEXCOORD_0 (-1:
     * none) and indices accessors]. `own`: its mesh is in its node's axes already (instanced, or an identity world);
     * `uv_box` only with `uv`
     */
    add(pos: Float32Array, nrm: Int8Array, uv: Uint16Array | null | undefined, pm: Uint8Array, idx: Uint32Array, world: Float64Array, inst: boolean, uv_box?: Float64Array | null): Int32Array;
    /**
     * the binary chunk's length, all written (a file with nothing in it, deletions alone, still has its binary chunk,
     * which the readers ask for)
     */
    bin_size(): number;
    /**
     * the file: its head, the JSON (padded with spaces) and the binary chunk (after `bin_size`)
     */
    file(json: Uint8Array): Uint8Array;
    /**
     * an instanced object's EXT_mesh_gpu_instancing attributes, after its `add` (the page has checked their lengths):
     * the TRANSLATION, ROTATION and SCALE accessors (-1: none)
     */
    instances(t?: Float32Array | null, r?: Float32Array | null, s?: Float32Array | null): Int32Array;
    constructor();
}

export class Placed {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    take_pos(): Float32Array;
    take_uv(): Float32Array;
}

/**
 * an object as read: its arrays (glb.ts ModelObject.mesh, uvBox), each taken once by the page
 */
export class ReadObject {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    err(): number;
    take_col(): Uint8Array;
    take_idx(): Uint32Array;
    take_nrm(): Int8Array;
    take_pm(): Uint8Array;
    take_pos(): Float32Array;
    take_uv_box(): Float64Array | undefined;
    take_uv(): Uint16Array | undefined;
}

export class ThatchUv {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    take_box(): Float64Array;
    take_uv(): Uint16Array;
}

/**
 * an object placed: moved by (ax, oy, az), or by `lift` a vertex in oy's stead (one laid over the terrain). `kinds`: a
 * slot's kind each
 */
export function place(pos: Float32Array, nrm: Int8Array, pm: Uint8Array, idx: Uint32Array, uv: Uint16Array | null | undefined, uv_box: Float64Array | null | undefined, kinds: Uint8Array, ax: number, az: number, oy: number, lift?: Float64Array | null): Placed;

/**
 * an object's coordinates with its thatched faces that have none given theirs (glTF's v runs down: 1 less the
 * shader's); undefined where there are none to give
 */
export function thatch_uv(pos: Float32Array, nrm: Int8Array, pm: Uint8Array, idx: Uint32Array, uv: Uint16Array, uv_box: Float64Array, kinds: Uint8Array): ThatchUv | undefined;

/**
 * a node's matrix (column-major 16) as `worlds` takes a node: translation, rotation xyzw, scale. Empty where it cannot
 * be said that way (a skew, a flat axis, a last row that is not 0 0 0 1). Sketchfab's files place their parts so
 */
export function trs_of(m: Float64Array): Float64Array;

/**
 * the nodes' world matrices, in the page's walk order: `trs` ten a node (translation, rotation xyzw, scale, the
 * defaults filled in), `parent` each one's index in that order (-1: a root). 16 a node, column-major
 */
export function worlds(trs: Float64Array, parent: Int32Array): Float64Array;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_glbfile_free: (a: number, b: number) => void;
    readonly __wbg_overlay_free: (a: number, b: number) => void;
    readonly __wbg_placed_free: (a: number, b: number) => void;
    readonly __wbg_readobject_free: (a: number, b: number) => void;
    readonly __wbg_thatchuv_free: (a: number, b: number) => void;
    readonly glbfile_new: (a: number, b: number) => number;
    readonly glbfile_object: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly overlay_accessors: (a: number) => [number, number];
    readonly overlay_add: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number, p: number) => [number, number];
    readonly overlay_bin_size: (a: number) => number;
    readonly overlay_file: (a: number, b: number, c: number) => [number, number];
    readonly overlay_instances: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number];
    readonly overlay_new: () => number;
    readonly place: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number, p: number, q: number, r: number, s: number) => number;
    readonly placed_take_pos: (a: number) => [number, number];
    readonly placed_take_uv: (a: number) => [number, number];
    readonly readobject_err: (a: number) => number;
    readonly readobject_take_col: (a: number) => [number, number];
    readonly readobject_take_idx: (a: number) => [number, number];
    readonly readobject_take_nrm: (a: number) => [number, number];
    readonly readobject_take_pm: (a: number) => [number, number];
    readonly readobject_take_pos: (a: number) => [number, number];
    readonly readobject_take_uv: (a: number) => [number, number];
    readonly readobject_take_uv_box: (a: number) => [number, number];
    readonly thatch_uv: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number) => number;
    readonly thatchuv_take_box: (a: number) => [number, number];
    readonly thatchuv_take_uv: (a: number) => [number, number];
    readonly trs_of: (a: number, b: number) => [number, number];
    readonly worlds: (a: number, b: number, c: number, d: number) => [number, number];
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
