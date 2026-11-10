/* tslint:disable */
/* eslint-disable */

export class Grass {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * a mesh that brings grass: its positions (xyz), its triangles (none: in order), a byte a vertex (1: on grass), its
     * world matrix (column-major). Each grass triangle's box marks the 2 m cells under it
     */
    add_mesh(id: number, pos: Float32Array, index: Uint32Array, mark: Uint8Array, m: Float32Array): void;
    /**
     * The tiles each ring should draw this frame, in three parts by their nearest distance (each part is drawn thinned
     * for its own nearest distance: a ring's square reaches well past its own distance at its corners), each part's
     * tiles in the open and under trees only apart (those under trees are drawn with fewer blades, and only within
     * their own reach).
     *   cam: camera x, y, z (world), the ground's height under it, the reach (m); [7] the reach under trees (m)
     *   vp: the view-projection to cull with (padded by the caller), column-major
     *   rings: per ring tile (m), half its square (m), the index of the ring within it (-1: none), and the distances
     *   (m) its second and third parts begin at
     *   out: per ring, part and ground (full, thin) its tiles (i, j a pair, from its square's west and north corner),
     *   at offsets of `cap` pairs a list
     *   info: per ring its six lists' tile counts, then its square's corner (x0, z0)
     */
    cull(cam: Float32Array, vp: Float32Array, rings: Float32Array, cap: number, out: Uint16Array, info: Float32Array): void;
    constructor();
    /**
     * The plants that stand round the camera, each kind's near ones and far ones.
     *   cam: camera x, y, z (world), the ground's height under it, the blades' reach, the near models' reach (m), the
     *   plants' reach (m)
     *   vp: the view-projection to cull with (padded), column-major
     *   kinds: per kind its plants a m² on average, its patches' size (m), its tallest (m), a share of the cell it fills
     *   out: per kind and model (near, far) its plants as (x, z from the camera's 4 m cell corner, seed, -), at offsets
     *   of `cap` plants each; counts: per kind and model how many
     */
    plants(cam: Float32Array, vp: Float32Array, kinds: Float32Array, cap: number, out: Float32Array, counts: Uint32Array): void;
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
}

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_grass_free: (a: number, b: number) => void;
    readonly grass_add_mesh: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number) => void;
    readonly grass_cull: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: any, l: number, m: number, n: any) => void;
    readonly grass_new: () => number;
    readonly grass_plants: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: any, l: number, m: number, n: any) => void;
    readonly grass_remove_mesh: (a: number, b: number) => void;
    readonly grass_set_classes: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => void;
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
