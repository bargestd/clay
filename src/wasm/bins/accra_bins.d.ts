/* tslint:disable */
/* eslint-disable */

export class Bins {
    free(): void;
    [Symbol.dispose](): void;
    count(k: number): number;
    heights_ptr(): number;
    /**
     * skips and home bins to lay after a `select`: four points each at `points_ptr` (x, y), their heights wanted at `heights_ptr`
     */
    laid(): number;
    /**
     * the litter and the roaches on the drawn ground: each skip's own matrix, its up-and-down sheared to the ground's
     * slope (a plane through the four heights round the skip), turned half round when they lie behind it
     */
    lay(): void;
    mats_ptr(k: number): number;
    near_ptr(): number;
    /**
     * once a frame: the nearest of each list that is drawn only close by, from (x, y, z) in three's axes, at `near_ptr`:
     * the distances to a skip's flies, a heap's, a home bin's, the skips' litter, the home bins' and the roaches
     * (infinite: none), then where the nearest of the three swarms are (x, y, z each)
     */
    nearest(x: number, y: number, z: number): void;
    constructor();
    own_ptr(k: number): number;
    /**
     * the city's own a ray meets first (three's axes, `d` of length 1) and within `far` m (`far_big` the skips and heaps:
     * as far as they are drawn): how far along, its type, x, y, foot, heading and variant as the city has it, and which
     * edit is its (-1 none). Empty: none
     */
    pick(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, far: number, far_big: number): Float32Array;
    points_ptr(): number;
    /**
     * those of them the picture may show: they stand first, the others only cast
     */
    seen(k: number): number;
    /**
     * which are drawn at which level: `view` viewCull.pack's 33 floats; the camera in three's axes; the levels' reach
     * (m): near and middle (the skip and its heaps `big` times that), far for the bins and for the skips and heaps.
     * Each list `level * MODELS + model`
     */
    select(view: Float32Array, cx: number, cy: number, cz: number, near: number, mid: number, big: number, far: number, far_big: number): void;
    /**
     * a chunk's building detail (Props.set's array: type, x, y, z, heading, variant), its bins kept; an empty one takes
     * the chunk out. True when it had or has any (a refresh is due)
     */
    set(key: number, props: Float32Array): boolean;
    /**
     * the editor's changes to the city's own (EDIT floats each), all of them each time: every chunk's made again from what
     * came. (As the world loads, and on a step in the editor: never in flight)
     */
    set_edits(edits: Float32Array): void;
    /**
     * the ones placed from the editor's asset library, under their own key: PLACED floats each (type, x, y, z, heading,
     * variant, colour, size)
     */
    set_placed(key: number, recs: Float32Array): boolean;
    /**
     * records held
     */
    total(): number;
    /**
     * the city's own that stand in a box of the ground (x0, y0 to x1, y1), as the city has them: for each what `pick`
     * gives but the distance (the editor's list of a block's)
     */
    within(x0: number, y0: number, x1: number, y1: number): Float32Array;
}

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_bins_free: (a: number, b: number) => void;
    readonly bins_count: (a: number, b: number) => number;
    readonly bins_heights_ptr: (a: number) => number;
    readonly bins_laid: (a: number) => number;
    readonly bins_lay: (a: number) => void;
    readonly bins_mats_ptr: (a: number, b: number) => number;
    readonly bins_near_ptr: (a: number) => number;
    readonly bins_nearest: (a: number, b: number, c: number, d: number) => void;
    readonly bins_new: () => number;
    readonly bins_own_ptr: (a: number, b: number) => number;
    readonly bins_pick: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => [number, number];
    readonly bins_points_ptr: (a: number) => number;
    readonly bins_seen: (a: number, b: number) => number;
    readonly bins_select: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number) => void;
    readonly bins_set: (a: number, b: number, c: number, d: number) => number;
    readonly bins_set_edits: (a: number, b: number, c: number) => void;
    readonly bins_set_placed: (a: number, b: number, c: number, d: number) => number;
    readonly bins_total: (a: number) => number;
    readonly bins_within: (a: number, b: number, c: number, d: number, e: number) => [number, number];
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
