/* tslint:disable */
/* eslint-disable */

export class CrowdWalk {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * a walker on a circle of radius `r` at angle `a0`, going `dir` round, at most `v` m/s; its slot, or -1
     */
    add(r: number, a0: number, dir: number, v: number): number;
    cap(): number;
    /**
     * room for `cap` walkers (and `cap` rows a frame)
     */
    constructor(cap: number);
    out_ptr(): number;
    remove(i: number): void;
    rows_ptr(): number;
    /**
     * a walker's pace at its clip's full speed (m/s), as its travel showed it
     */
    set_v(i: number, v: number): void;
    /**
     * the frame's `n` rows stepped
     */
    step(n: number, dt: number, clear: number, steer: boolean): void;
}

export class FarCrowd {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * a person's slot (-1: full)
     */
    add_person(): number;
    /**
     * a draw of person `p` in batch `k`: `count` indices from `first`; its row (-1: none left)
     */
    add_row(k: number, p: number, first: number, count: number): number;
    counts_ptr(k: number): number;
    draws(k: number): number;
    drop_person(p: number): void;
    drop_row(k: number, r: number): void;
    /**
     * the frame: every batch's draws of the people seen, each row's matrix its person's; the draws in all
     */
    frame(): number;
    give_index(k: number, s: number, n: number): void;
    give_verts(k: number, s: number, n: number): void;
    /**
     * the lengths of the draws' rows and the matrices (three's textures' data)
     */
    ids_len(k: number): number;
    ids_ptr(k: number): number;
    /**
     * a batch's room: vertices, indices, draws
     */
    kind(k: number, verts: number, index: number, rows: number): void;
    levels_ptr(): number;
    mats_len(k: number): number;
    mats_ptr(k: number): number;
    /**
     * a map's levels for a layer `size` px square: its pixels (`w` x `h`, RGBA, rows from the top as decoded)
     * resampled to `size` (bilinear, as light for sRGB) unless already that, then halved to 1 px (each texel the mean
     * of the four under it, as light for sRGB); every level one after the other, read at `levels_ptr`. Its length
     * (`flip`: its rows from the bottom, as three sends a picture with flipY)
     */
    mips(src: Uint8Array, w: number, h: number, size: number, srgb: boolean, flip: boolean): number;
    /**
     * room for `people` people and `kinds` batches (each given its room by `kind`)
     */
    constructor(people: number, kinds: number);
    places_ptr(): number;
    rebase16(src: Uint16Array, base: number): number;
    /**
     * a geometry's indices moved by `base` (its vertices' first in the batch), read at `scratch_ptr`
     */
    rebase32(src: Uint32Array, base: number): number;
    rows_hi(k: number): number;
    scratch_ptr(): number;
    seen_ptr(): number;
    starts_ptr(k: number): number;
    take_index(k: number, n: number): number;
    /**
     * `n` vertices' room in batch `k`, its first (-1: none)
     */
    take_verts(k: number, n: number): number;
    used_index(k: number): number;
    used_rows(k: number): number;
    /**
     * what batch `k` has handed out: vertices, indices, rows
     */
    used_verts(k: number): number;
}

export class PathWalk {
    free(): void;
    [Symbol.dispose](): void;
    clear(): void;
    /**
     * the `most` nearest a place within `range` (m), walkers by their number and the standing after them; one that is drawn already keeps its place against
     * one a little nearer
     */
    nearest(x: number, y: number, most: number, range: number): Uint32Array;
    constructor();
    out_ptr(): number;
    /**
     * a path (x, y pairs), `people` on it, spread along it by `seed`; how many walkers there are now
     */
    path(pts: Float64Array, closed: boolean, width: number, people: number, seed: number): number;
    set_made(i: number, on: boolean): void;
    /**
     * a walker's own pace (m/s, its clip's on its body)
     */
    set_v(i: number, v: number): void;
    /**
     * those who stand (x, y pairs): gone round. Told after the paths
     */
    stand(at: Float64Array): void;
    step(dt: number): void;
    travel_ptr(): number;
}

/**
 * the far stand-in's base layer's rest (farBody.ts FarStandIn): the variant's rest and Adam's offset from the
 * person's skin, which the scale leaves as it is: `rest[i] + offset[i] / scale`, in doubles and rounded once as
 * JavaScript's numbers are, so the same floats as the TypeScript's to the bit
 */
export function layer_rest(rest: Float32Array, offset: Float32Array, scale: number): Float32Array;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_crowdwalk_free: (a: number, b: number) => void;
    readonly __wbg_farcrowd_free: (a: number, b: number) => void;
    readonly __wbg_pathwalk_free: (a: number, b: number) => void;
    readonly crowdwalk_add: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly crowdwalk_cap: (a: number) => number;
    readonly crowdwalk_new: (a: number) => number;
    readonly crowdwalk_out_ptr: (a: number) => number;
    readonly crowdwalk_remove: (a: number, b: number) => void;
    readonly crowdwalk_rows_ptr: (a: number) => number;
    readonly crowdwalk_set_v: (a: number, b: number, c: number) => void;
    readonly crowdwalk_step: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly farcrowd_add_person: (a: number) => number;
    readonly farcrowd_add_row: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly farcrowd_counts_ptr: (a: number, b: number) => number;
    readonly farcrowd_draws: (a: number, b: number) => number;
    readonly farcrowd_drop_person: (a: number, b: number) => void;
    readonly farcrowd_drop_row: (a: number, b: number, c: number) => void;
    readonly farcrowd_frame: (a: number) => number;
    readonly farcrowd_give_index: (a: number, b: number, c: number, d: number) => void;
    readonly farcrowd_give_verts: (a: number, b: number, c: number, d: number) => void;
    readonly farcrowd_ids_len: (a: number, b: number) => number;
    readonly farcrowd_ids_ptr: (a: number, b: number) => number;
    readonly farcrowd_kind: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly farcrowd_levels_ptr: (a: number) => number;
    readonly farcrowd_mats_len: (a: number, b: number) => number;
    readonly farcrowd_mats_ptr: (a: number, b: number) => number;
    readonly farcrowd_mips: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => number;
    readonly farcrowd_new: (a: number, b: number) => number;
    readonly farcrowd_places_ptr: (a: number) => number;
    readonly farcrowd_rebase16: (a: number, b: number, c: number, d: number) => number;
    readonly farcrowd_rebase32: (a: number, b: number, c: number, d: number) => number;
    readonly farcrowd_rows_hi: (a: number, b: number) => number;
    readonly farcrowd_scratch_ptr: (a: number) => number;
    readonly farcrowd_seen_ptr: (a: number) => number;
    readonly farcrowd_starts_ptr: (a: number, b: number) => number;
    readonly farcrowd_take_index: (a: number, b: number, c: number) => number;
    readonly farcrowd_take_verts: (a: number, b: number, c: number) => number;
    readonly farcrowd_used_index: (a: number, b: number) => number;
    readonly farcrowd_used_rows: (a: number, b: number) => number;
    readonly farcrowd_used_verts: (a: number, b: number) => number;
    readonly layer_rest: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly pathwalk_clear: (a: number) => void;
    readonly pathwalk_nearest: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly pathwalk_new: () => number;
    readonly pathwalk_out_ptr: (a: number) => number;
    readonly pathwalk_path: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => number;
    readonly pathwalk_set_made: (a: number, b: number, c: number) => void;
    readonly pathwalk_set_v: (a: number, b: number, c: number) => void;
    readonly pathwalk_stand: (a: number, b: number, c: number) => void;
    readonly pathwalk_step: (a: number, b: number) => void;
    readonly pathwalk_travel_ptr: (a: number) => number;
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
