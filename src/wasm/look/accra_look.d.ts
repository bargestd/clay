/* tslint:disable */
/* eslint-disable */

/**
 * A drawn garment's own numbers (view.ts Drawn's, kept here): its folds' rings and its rest's bends, its rest's
 * sphere and lowest point, its wrinkles' rest once wanted
 */
export class LookGarment {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * the regions its blends are given for (DETAIL_REGIONS at most)
     */
    blends(): number;
    /**
     * its wrinkles' rest let go (a refit)
     */
    clear_wrinkle_rest(): void;
    /**
     * detail.ts foldRings on its UVs (`layout`, `boxes`: folds.rs Folds::rings), and the bends on `rest`; the regions
     */
    fold_rings(uv: Float32Array, rest: Float32Array, layout: Uint32Array, boxes: Float64Array): number;
    has_wrinkle_rest(): boolean;
    /**
     * the rest's lowest y (view.ts lowest's, a garment's part)
     */
    lowest(): number;
    constructor();
    /**
     * no folds (a detail gone)
     */
    no_folds(): void;
    /**
     * a pose placed (`n` floats of the scratch's positions; PLACE_REST: the rest itself, nothing read): what `ask`s,
     * into the numbers (the sphere, the blends, the largest squeeze) and the squeeze's place
     */
    place(n: number, ask: number): void;
    /**
     * its fitted rest (a fit, a refit): its lowest point, its sphere, its folds' bends there
     */
    set_rest(rest: Float32Array): void;
    /**
     * wrinkleField.ts wrinkleRest of its fitted rest, kept with its triangles; the UVs' metres a unit
     */
    wrinkle_rest(rest: Float32Array, uv: Float32Array, index: Uint32Array): number;
}

/**
 * the last block_places' round-the-body numbers (2 a vertex: Math.atan2's y and x)
 */
export function block_args_ptr(): number;

/**
 * recolour.ts blockPlaces (its bodice test the caller's): 4 a render vertex, empty for none (its null); the third of
 * each is the caller's to finish, Math.atan2 of the two numbers a vertex at `block_args_ptr` over Math.PI
 */
export function block_places(pos: Float32Array, uv: Float32Array, sleeves: Float64Array): Float32Array;

/**
 * view.ts indexOf's `inside`
 */
export function inside(distance: Float32Array): Uint32Array;

/**
 * the numbers' place (NUM doubles)
 */
export function num_ptr(): number;

/**
 * the squeeze's place (3 a render vertex, the last place's)
 */
export function out_ptr(): number;

/**
 * the scratch for a pose's positions, `n` floats (grown when a garment needs more: the page makes its view again
 * when the memory or the place moved)
 */
export function pos_ptr(n: number): number;

/**
 * gpuSkin.ts skin8Of of a garment's skin (u16 bones) into the skin's scratch (`skin_ix_ptr`, `skin_w_ptr`: 8 a vertex,
 * the first half's 4 for every vertex, then the second's); false: its null
 */
export function skin8_u16(k: number, index: Uint16Array, weight: Float32Array, slot: Uint8Array): boolean;

/**
 * the same of the body's (u8 bones)
 */
export function skin8_u8(k: number, index: Uint8Array, weight: Float32Array, slot: Uint8Array): boolean;

export function skin_ix_ptr(): number;

export function skin_w_ptr(): number;

/**
 * view.ts indexOf's fold of a tucked top's triangles into the u32 scratch (`u32_ptr`), `index.length` long
 */
export function tuck(index: Uint32Array, mask: Uint32Array): number;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_lookgarment_free: (a: number, b: number) => void;
    readonly block_args_ptr: () => number;
    readonly block_places: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number];
    readonly inside: (a: number, b: number) => [number, number];
    readonly lookgarment_blends: (a: number) => number;
    readonly lookgarment_clear_wrinkle_rest: (a: number) => void;
    readonly lookgarment_fold_rings: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => number;
    readonly lookgarment_has_wrinkle_rest: (a: number) => number;
    readonly lookgarment_lowest: (a: number) => number;
    readonly lookgarment_new: () => number;
    readonly lookgarment_no_folds: (a: number) => void;
    readonly lookgarment_place: (a: number, b: number, c: number) => void;
    readonly lookgarment_set_rest: (a: number, b: number, c: number) => void;
    readonly lookgarment_wrinkle_rest: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => number;
    readonly num_ptr: () => number;
    readonly out_ptr: () => number;
    readonly pos_ptr: (a: number) => number;
    readonly skin8_u16: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => number;
    readonly skin8_u8: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => number;
    readonly skin_ix_ptr: () => number;
    readonly skin_w_ptr: () => number;
    readonly tuck: (a: number, b: number, c: number, d: number) => number;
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
