/* tslint:disable */
/* eslint-disable */

export class Face {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * The layer with all its mips, the finest first, RGBA8
     */
    bake(): Uint8Array;
    /**
     * ink `k`'s drawing (0 red, 1 white, 2 yellow, 3 black): a canvas's pixels, its alpha what the ink covers
     */
    ink(k: number, rgba: Uint8Array): void;
    constructor(w: number, h: number);
}

export class Signs {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * what to draw: (kind, layer, text) each
     */
    asked(): Uint32Array;
    /**
     * instances of shape `s` at level `l` (0 near, 1 far)
     */
    count(l: number, s: number): number;
    /**
     * a layer's picture is in: shown from the next `select` on (false: the layer shows another text by now)
     */
    drawn(kind: number, layer: number, text: number): boolean;
    list_len(id: number): number;
    list_ptr(id: number): number;
    /**
     * `sphere`: three floats a shape; `boards`, `names`: layers of each kind
     */
    constructor(sphere: Float32Array, boards: number, names: number);
    out_ptr(l: number, s: number): number;
    /**
     * The signs drawn from (x, y) (local metres): `near` m of full detail, faces with lettering to `lettered` m, the
     * ranged lists to `range` m. Whether a face is still wanted is told by `asked_len`.
     */
    select(view: Float32Array, x: number, y: number, near: number, lettered: number, range: number): void;
    /**
     * a list's records, replacing what it had (empty: none); `ranged`: only within the range
     */
    set(id: number, recs: Float32Array, ranged: boolean): void;
}

/**
 * shape `shape` at the near level or the far one: STRIDE floats a vertex, three a triangle
 */
export function shape(shape: number, near: boolean): Float32Array;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_face_free: (a: number, b: number) => void;
    readonly __wbg_signs_free: (a: number, b: number) => void;
    readonly face_bake: (a: number) => [number, number];
    readonly face_ink: (a: number, b: number, c: number, d: number) => void;
    readonly face_new: (a: number, b: number) => number;
    readonly shape: (a: number, b: number) => [number, number];
    readonly signs_asked: (a: number) => [number, number];
    readonly signs_count: (a: number, b: number, c: number) => number;
    readonly signs_drawn: (a: number, b: number, c: number, d: number) => number;
    readonly signs_list_len: (a: number, b: number) => number;
    readonly signs_list_ptr: (a: number, b: number) => number;
    readonly signs_new: (a: number, b: number, c: number, d: number) => number;
    readonly signs_out_ptr: (a: number, b: number, c: number) => number;
    readonly signs_select: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => void;
    readonly signs_set: (a: number, b: number, c: number, d: number, e: number) => void;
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
