/* tslint:disable */
/* eslint-disable */

export class LadderPick {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * the people it has room for (`io` holds as many blocks; `changes` twice as many numbers)
     */
    capacity(): number;
    changes_ptr(): number;
    clock(): number;
    counts_ptr(): number;
    io_ptr(): number;
    /**
     * the ladder's levels: each one's line (px), its lower part's line (0: none) and its body (-1: not drawn)
     */
    constructor(lines: Float64Array, lows: Float64Array, bodies: Int32Array);
    /**
     * the frame's pick over the first `n` people in `io`: `k` the screen's pixels a metre a metre off (its height over
     * twice the tangent of half the field of view), the camera at (cx, cy, cz), `dt` s on; `scale` LINES.scale,
     * `shadow_last` LADDER_RANK.shadowLast, `keep`, `take_s` and `below` CAP's (take_s 0: the pick before 14 Dec 2026),
     * `switches` the body's switches a frame, `c0` … `c4` the caps (Infinity: none). The number of changes
     */
    pick(n: number, k: number, cx: number, cy: number, cz: number, dt: number, scale: number, shadow_last: boolean, keep: number, take_s: number, below: number, switches: number, c0: number, c1: number, c2: number, c3: number, c4: number): number;
    press_ptr(): number;
    /**
     * room for `n` people (the state of those it had kept; a new one's zero), as ladder.ts grows its arrays: to twice
     * the people, at least 16, when it has fewer than `n`
     */
    reserve(n: number): void;
    seated_ptr(): number;
    /**
     * the ladder's clock, and a person's state, taken from the TypeScript's pick (the first frame this one picks)
     */
    set_clock(t: number): void;
    set_person(i: number, since: number, press: number, seated: number): void;
    /**
     * the state, for the proof against the TypeScript (ladderproof.mjs)
     */
    since_ptr(): number;
}

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_ladderpick_free: (a: number, b: number) => void;
    readonly ladderpick_capacity: (a: number) => number;
    readonly ladderpick_changes_ptr: (a: number) => number;
    readonly ladderpick_clock: (a: number) => number;
    readonly ladderpick_counts_ptr: (a: number) => number;
    readonly ladderpick_io_ptr: (a: number) => number;
    readonly ladderpick_new: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly ladderpick_pick: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number, p: number, q: number, r: number) => number;
    readonly ladderpick_press_ptr: (a: number) => number;
    readonly ladderpick_reserve: (a: number, b: number) => void;
    readonly ladderpick_seated_ptr: (a: number) => number;
    readonly ladderpick_set_clock: (a: number, b: number) => void;
    readonly ladderpick_set_person: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly ladderpick_since_ptr: (a: number) => number;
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
