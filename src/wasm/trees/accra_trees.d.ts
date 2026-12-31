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
    /**
     * per leaf vertex, its twig (ez::SkLeaf twig)
     */
    leaf_twig(): Uint32Array;
    leaf_uv(): Float32Array;
}

/**
 * the outline of a 256 px picture of the twig atlas (its rows from the bottom, 4 bytes a pixel), as the bake cuts a card
 * to it (bin/treebake.rs `hull`): eight corners, x and y each
 */
export function cell_outline(px: Uint8Array): Float32Array;

/**
 * One tree of somebody's own, from Eden Tree's options (ez.rs OPT_*), as the bake makes the game's (eden.rs `bake`), `height`
 * *  metres tall, with a ready kind's leaves: its block of the twig atlas, its stem's share of a twig's picture and its
 * *  pictures' outlines (`hulls`: the two twigs' and the clump's, eight corners each; empty: whole squares), its donor
 * *  species (its fruit). Out as the game's model container, each part's indices moved up by `at` (the vertices already in
 * *  that part's buffer: canopy, crownMid, crownFar, trunkMid, trunkFar), so it goes in after what is there as it is.
 */
export function grow_eden(opts: Float32Array, height: number, share: number, donor: number, block: number, hulls: Float32Array, at: Uint32Array): Uint8Array;

/**
 * the tree at a level of detail (-1: the options as given; 0 near, 1 mid, 2 far: ez::LODS)
 */
export function grow_ez(opts: Float32Array, lod: number): Grown;

/**
 * A palm grown in the page (the plant playground's palms, tools/veg/palms.ts; palms session, 12 Dec 2026): its options
 * *  (palm.rs `O_*`), its kit (tools/veg/kits/<name>/kit.txt) and the twig atlas block it is in (the game's atlas, so its
 * *  uv are the game's and the game's materials draw it), out as the game's model container (pack.rs, the parts
 * *  vegetation.ts reads: canopy, crownMid, crownFar, trunkNear, trunkMid, trunkFar), exactly as the bake makes it
 */
export function grow_palm(opts: Float32Array, kit: string, block: number): Uint8Array;

/**
 * ez::LODS, a row of six a level
 */
export function lod_table(): Float32Array;

/**
 * a palm's options as it was grown before it had options (palm.rs `PalmOpts::of`): royal 0 (the coconut) or 1
 */
export function palm_defaults(royal: number): Float32Array;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_grown_free: (a: number, b: number) => void;
    readonly cell_outline: (a: number, b: number) => [number, number];
    readonly grow_eden: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number) => [number, number];
    readonly grow_ez: (a: number, b: number, c: number) => number;
    readonly grow_palm: (a: number, b: number, c: number, d: number, e: number) => [number, number];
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
    readonly grown_leaf_twig: (a: number) => [number, number];
    readonly grown_leaf_uv: (a: number) => [number, number];
    readonly lod_table: () => [number, number];
    readonly palm_defaults: (a: number) => [number, number];
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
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
