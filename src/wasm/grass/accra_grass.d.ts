/* tslint:disable */
/* eslint-disable */

export class Grass {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * a mesh that brings grass: its positions (xyz), its triangles (none: in order), what tells its grass a vertex (a
     * road's layer, a byte each: 11 is grass; or a landmark's colours, four bytes each, the finish in the last, plus 128
     * on a flat polygon: 13 and 14 are grass), its world matrix (column-major). Each grass triangle's box marks the 2 m
     * cells under it
     */
    add_mesh(id: number, pos: Float32Array, index: Uint32Array, layer: Uint8Array, col: Uint8Array, m: Float32Array): void;
    /**
     * The tiles each ring should draw this frame, in three parts by their nearest distance (each part is drawn thinned
     * for its own nearest distance: a ring's square reaches well past its own distance at its corners), each part's
     * tiles in the open and under trees only apart (those under trees are drawn with fewer blades, and only within
     * their own reach).
     *   cam: camera x, y, z (world), the ground's height under it, the reach (m); [7] the reach under trees (m)
     *   vp: the view-projection to cull with (padded by the caller), column-major
     *   rings: per ring tile (m), half its square (m), the index of the ring within it (-1: none), and the distances
     *   (m) its second and third parts begin at, and 1 for a ring of mown blades (its tiles over mown patches only)
     *   info: per ring its six lists' tile counts (full and thin ground, a part after another), then its square's
     *   corner (x0, z0)
     * The tiles themselves (i, j a pair, from the square's west and north corner), a list after another: tiles_ptr,
     * tiles_len.
     *
     * What it costs is the tiles in view: a row's stretch in view is worked out, not looked for tile by tile, and the
     * ground under a tile is asked once, when the ring first comes over it.
     */
    cull(cam: Float32Array, vp: Float32Array, rings: Float32Array, info: Float32Array): void;
    constructor();
    /**
     * The plants that stand round the camera, each kind's near ones and far ones.
     *   cam: camera x, y, z (world), the ground's height under it, the blades' reach, the near models' reach (m), the
     *   plants' reach (m)
     *   vp: the view-projection to cull with (padded), column-major
     *   kinds: per kind its plants a m² on average, its patches' size (m; 0 or under: placed evenly, out to minus it if
     *   under), its tallest (m), a share of the cell it fills
     *   cap: the most plants a kind and model; counts: per kind and model how many
     * The plants themselves (x, z from the camera's 4 m cell corner, two seeds), a kind's near ones, its far ones, the
     * next kind's: plants_ptr, plants_len.
     *
     * Where a plant stands is the world's, not the view's: each kind's are placed once, a little past the reach, and
     * again when the camera has gone that far; a frame asks them only their distance and the view.
     */
    plants(cam: Float32Array, vp: Float32Array, kinds: Float32Array, cap: number, counts: Uint32Array): void;
    plants_len(): number;
    plants_ptr(): number;
    /**
     * a mesh left: its grass out of the cells it marked
     */
    remove_mesh(id: number): void;
    /**
     * the ground classes (a byte a 10 m cell, the class in its low nibble; rows north to south from y1), as the terrain
     * has them, which of them grow grass (a bit a class: the Grass settings' "grows on"; grass 2 and the sparse class 4
     * by default, the forest floor 3 too) and which in the open (all but the forest floor: its tiles are listed apart),
     * each widened by a cell
     */
    set_classes(classes: Uint8Array, w: number, h: number, x0: number, y1: number, grows: number, full: number): void;
    /**
     * the fields that are not mown (as set_mown), and each one's grass: 2 all of it, 1 thin, 0 none
     */
    set_fields(pts: Float32Array, start: Uint32Array, grass: Uint8Array): void;
    /**
     * the mown patches' outlines (world x, z; `start`: where each begins, and the end)
     */
    set_mown(pts: Float32Array, start: Uint32Array): void;
    tiles_len(): number;
    tiles_ptr(): number;
}

/**
 * One kind's model (PLANT_KINDS' order), near (lod 0) or far (lod 1), a plant of height h (m). Each array is taken once.
 */
export class Plant {
    free(): void;
    [Symbol.dispose](): void;
    col(): Uint8Array;
    index(): Uint16Array;
    constructor(kind: number, lod: number, h: number, seed: number);
    nrm(): Int8Array;
    pos(): Float32Array;
    sway(): Uint8Array;
}

/**
 * A tile: `n` x `n` blades (tufts) jittered over a `size` m square, the triangles by the blades' shares, lowest first.
 * shape: 0 fine, 1 a triangle, 2 a tuft, 3 a mown blade, 4 a mown blade near. Each array is taken once.
 */
export class Tile {
    free(): void;
    [Symbol.dispose](): void;
    blade(): Float32Array;
    index(): Uint16Array;
    constructor(n: number, size: number, shape: number, seed: number);
    pos(): Float32Array;
    per: number;
}

export class TurfMap {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * A window of `n` x `n` texels of `s` m from its west and north corner (x0, z0), `band` m either side of an outline.
     * A row is `n` texels of two bytes, then `n` more: the distance (128 at the outline, more inside; `band` m at 1 and
     * 255) and the sharpness; then the patch whose outline it is (0: none near and no patch here) and the patch on its
     * other side (0: the ground's own). Two blocks side by side in a two-byte texture.
     */
    draw(x0: number, z0: number, s: number, n: number, band: number): Uint8Array;
    constructor();
    /**
     * the patches: their outlines one after another (x, z: world m), where each begins (and the end), each node's
     * sharpness (0 natural .. 1 sharp), each patch's slot (1 ..)
     */
    set(pts: Float32Array, start: Uint32Array, sharp: Float32Array, slots: Uint8Array): void;
}

/**
 * the blades' noise (256 x 256 RGBA, repeating every 64 m: what each channel is, src/grass/noise.ts)
 */
export function noise_texture(): Uint8Array;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_get_tile_per: (a: number) => number;
    readonly __wbg_grass_free: (a: number, b: number) => void;
    readonly __wbg_plant_free: (a: number, b: number) => void;
    readonly __wbg_set_tile_per: (a: number, b: number) => void;
    readonly __wbg_tile_free: (a: number, b: number) => void;
    readonly __wbg_turfmap_free: (a: number, b: number) => void;
    readonly grass_add_mesh: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number) => void;
    readonly grass_cull: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: any) => void;
    readonly grass_new: () => number;
    readonly grass_plants: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: any) => void;
    readonly grass_plants_len: (a: number) => number;
    readonly grass_plants_ptr: (a: number) => number;
    readonly grass_remove_mesh: (a: number, b: number) => void;
    readonly grass_set_classes: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => void;
    readonly grass_set_fields: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
    readonly grass_set_mown: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly grass_tiles_len: (a: number) => number;
    readonly grass_tiles_ptr: (a: number) => number;
    readonly noise_texture: () => [number, number];
    readonly plant_col: (a: number) => [number, number];
    readonly plant_index: (a: number) => [number, number];
    readonly plant_new: (a: number, b: number, c: number, d: number) => number;
    readonly plant_nrm: (a: number) => [number, number];
    readonly plant_pos: (a: number) => [number, number];
    readonly plant_sway: (a: number) => [number, number];
    readonly tile_blade: (a: number) => [number, number];
    readonly tile_index: (a: number) => [number, number];
    readonly tile_new: (a: number, b: number, c: number, d: number) => number;
    readonly tile_pos: (a: number) => [number, number];
    readonly turfmap_draw: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number];
    readonly turfmap_new: () => number;
    readonly turfmap_set: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => void;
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
