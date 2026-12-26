/* tslint:disable */
/* eslint-disable */

export class Level {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * The bytes are in: the part added after those before it, its vertices of model `slot`
     */
    add(slot: number): void;
    col_ptr(): number;
    /**
     * how many corners list `k` has: 0 the body's, 1 the windows' (none: they are in the body), 2 those without the cabin
     */
    corners(k: number): number;
    corners_ptr(k: number): number;
    /**
     * All its parts are in: its corners as `how` says (SPLIT, PANE, OKADA, PLAIN, WIDE), and its lamps
     */
    done(how: number): void;
    /**
     * A geometry the page holds already (the car editor's, edited): its vertices' part bytes and slots, its corners
     */
    given(pm: Uint8Array, corners: Uint32Array): void;
    /**
     * eleven numbers: which lamps it has (1 head lamps, 2 tail lamps), then five of each: the place of a pair's middle ahead
     * of the model's (behind: under nought), its height and side, half the lamps' separation (0: one lamp), the lens's radius
     */
    lamps_ptr(): number;
    constructor();
    nrm_ptr(): number;
    pm_ptr(): number;
    pos_ptr(): number;
    /**
     * Room for a packed part's bytes: `nv` vertices of `size` bytes, then `ni` corners of four bytes (`wide`) or two
     */
    room(nv: number, size: number, ni: number, wide: boolean): number;
    /**
     * a new geometry: nothing in it yet
     */
    start(): void;
    uv_ptr(): number;
    vertices(): number;
    /**
     * its corners are of four bytes (else two)
     */
    wide(): boolean;
}

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_level_free: (a: number, b: number) => void;
    readonly level_add: (a: number, b: number) => void;
    readonly level_col_ptr: (a: number) => number;
    readonly level_corners: (a: number, b: number) => number;
    readonly level_corners_ptr: (a: number, b: number) => number;
    readonly level_done: (a: number, b: number) => void;
    readonly level_given: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly level_lamps_ptr: (a: number) => number;
    readonly level_new: () => number;
    readonly level_nrm_ptr: (a: number) => number;
    readonly level_pm_ptr: (a: number) => number;
    readonly level_pos_ptr: (a: number) => number;
    readonly level_room: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly level_start: (a: number) => void;
    readonly level_uv_ptr: (a: number) => number;
    readonly level_vertices: (a: number) => number;
    readonly level_wide: (a: number) => number;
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
