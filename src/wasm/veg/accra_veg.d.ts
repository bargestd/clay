/* tslint:disable */
/* eslint-disable */

export class Selector {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * A chunk's plants: `inst` is x, y, z, scale a plant (x and z from the chunk origin, y the ground height), `prm`
     * its four parameter bytes, `cells` the 16 cell counts in order.
     */
    add_chunk(key: number, ox: number, oz: number, inst: Float32Array, prm: Uint8Array, cells: Uint16Array): void;
    /**
     * How much tree stands over each part of the square of side `2 half` centred on (`ox`, `oz`) (a chunk's), as
     * CAN_N x CAN_N bytes (row j at z = oz - half + (j + 0.5) cell, x the same way): 255 under a crown, falling off
     * to 0 a little past its edge, where its leaves still fall. From the trees of every loaded chunk that reach the
     * square, so a crown over a chunk's edge is in both chunks' tiles; shrubs and plants under 3 m left out. The
     * roads' fallen leaves lie only where this is (src/render/canopyAtlas.ts, roadMaterial.ts ROAD_LEAVES). Returns
     * the trees laid; the tile is at `canopy_ptr` until the next call.
     */
    canopy(ox: number, oz: number, half: number): number;
    canopy_ptr(): number;
    chunk_count(): number;
    far_b_ptr(): number;
    /**
     * The chunk last added: its block (u32::MAX: it has no impostors), the first plant of its run, its plants, its
     * block's origin, and its vertices (`far_n() * verts` records in `far_f` and `far_b`).
     */
    far_block(): number;
    /**
     * the block the last add or remove left without a chunk (u32::MAX: none): the page may free it
     */
    far_emptied(): number;
    far_f_ptr(): number;
    far_n(): number;
    far_ox(): number;
    far_oz(): number;
    far_start(): number;
    /**
     * the last pass in numbers (HEAD floats): the lists' counts, the thresholds at 24, plants looked at at 27, runs
     * at 33, plants held at 34, blocks in use at 35
     */
    head_ptr(): number;
    /**
     * where list `l` (model * 4 + rung) is in the output, and how many records the last pass put there
     */
    list_at(l: number): number;
    list_count(l: number): number;
    loaded(): number;
    /**
     * `caps`: the records each model's list may hold on each rung (cards, mid crown, far crown, shadow), then each
     * shrub kind's on its near and far rungs, fade bands included
     */
    constructor(caps: Uint32Array);
    out_b_ptr(): number;
    out_f_ptr(): number;
    /**
     * records `out_f` and `out_b` hold (every list's place, used or not)
     */
    out_len(): number;
    ranges_len(): number;
    /**
     * the runs of impostors in view: block, first index byte, indices, three floats a run
     */
    ranges_ptr(): number;
    remove_chunk(key: number): void;
    /**
     * The instance lists for a camera. `p`:
     *   0..3  camera position (world, three.js axes)
     *   3     pixels a metre of plant covers at a metre's distance (viewport height / (2 tan(fov / 2)))
     *   4..7  pixel heights where cards, the mid crown and the far crown end (0 for cards: none on this preset)
     *   7     fade band (share of a threshold on each side of it)
     *   8     extra share kept on each side for the camera's travel until the next call
     *   9..12 caps: plants as cards, as mid crowns, as far crowns
     *   12    shadow range (m, horizontal; 0 = none)   13 its cap
     *   14,15 the origin the records are written from (x, z)
     *   16..40 six planes of the (widened) view frustum, normals inward: nx, ny, nz, d
     *   40    the radius impostors are drawn within (m, horizontal)   41 the height on screen under which they are not (px)
     * The records are in `out_f` and `out_b` at each list's place; the counts and the rest are in `head`. Returns the
     * number of records written.
     */
    select(p: Float32Array): number;
    /**
     * Keep the impostors: `verts` vertices a plant (4, or 8 with a trunk strip), `plants` to a block, a chunk within
     * `span` metres of its block's origin.
     */
    set_far(verts: number, plants: number, span: number): void;
    /**
     * per shrub kind: its height at scale 1 (m)
     */
    set_shrubs(height: Float32Array): void;
    /**
     * per species: plant height at scale 1 (m) and the model it is drawn with
     */
    set_species(height: Float32Array, arch: Uint8Array): void;
    /**
     * the pixel thresholds of the last pass (0 cards, 1 mid crown, 2 far crown); f32::MAX = that rung is off
     */
    shrub_threshold(k: number): number;
    threshold(k: number): number;
    /**
     * plants the last pass looked at one by one, and plants held
     */
    visited(): number;
}

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_selector_free: (a: number, b: number) => void;
    readonly selector_add_chunk: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number) => void;
    readonly selector_canopy: (a: number, b: number, c: number, d: number) => number;
    readonly selector_canopy_ptr: (a: number) => number;
    readonly selector_chunk_count: (a: number) => number;
    readonly selector_far_b_ptr: (a: number) => number;
    readonly selector_far_block: (a: number) => number;
    readonly selector_far_emptied: (a: number) => number;
    readonly selector_far_f_ptr: (a: number) => number;
    readonly selector_far_n: (a: number) => number;
    readonly selector_far_ox: (a: number) => number;
    readonly selector_far_oz: (a: number) => number;
    readonly selector_far_start: (a: number) => number;
    readonly selector_head_ptr: (a: number) => number;
    readonly selector_list_at: (a: number, b: number) => number;
    readonly selector_list_count: (a: number, b: number) => number;
    readonly selector_loaded: (a: number) => number;
    readonly selector_new: (a: number, b: number) => number;
    readonly selector_out_b_ptr: (a: number) => number;
    readonly selector_out_f_ptr: (a: number) => number;
    readonly selector_out_len: (a: number) => number;
    readonly selector_ranges_len: (a: number) => number;
    readonly selector_ranges_ptr: (a: number) => number;
    readonly selector_remove_chunk: (a: number, b: number) => void;
    readonly selector_select: (a: number, b: number, c: number) => number;
    readonly selector_set_far: (a: number, b: number, c: number, d: number) => void;
    readonly selector_set_shrubs: (a: number, b: number, c: number) => void;
    readonly selector_set_species: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly selector_shrub_threshold: (a: number, b: number) => number;
    readonly selector_threshold: (a: number, b: number) => number;
    readonly selector_visited: (a: number) => number;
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
