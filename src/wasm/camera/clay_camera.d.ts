/* tslint:disable */
/* eslint-disable */

export class Places {
    free(): void;
    [Symbol.dispose](): void;
    constructor();
    /**
     * all of them anew: the areas (accra-areas Areas::set), and VIEW numbers each
     */
    set(areas: Float64Array, views: Float64Array): void;
    shake(): number;
    /**
     * `dt` s later with the player there (three.js); false: nothing is set by any area
     */
    step(x: number, y: number, z: number, dt: number): boolean;
    wide(): number;
}

export class Shake {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * a blow on top of what shakes already (0 .. 1)
     */
    add(kind: number, s: number): void;
    /**
     * shaken all the while (0 .. 1), until it is told 0
     */
    hold(kind: number, s: number): void;
    /**
     * the kinds there are, `KIND` numbers each, from number 1 on (0 is the plain one). What shakes now goes on where its kind is still there
     */
    kinds(v: Float32Array): void;
    /**
     * a blow as hard as this, where it does not shake harder already: the same one told of again adds nothing
     */
    least(kind: number, s: number): void;
    level(): number;
    /**
     * a blow so far off (m): whole beside it, a quarter at `reach`, and nothing to speak of at three times that
     */
    near(kind: number, s: number, far: number, reach: number): void;
    constructor();
    /**
     * round, up and down, over (rad); then the pad's strong motor and its weak one (0 .. 1)
     */
    out(): number;
    /**
     * `dt` s later; false: nothing shakes, and there is nothing to read
     */
    step(dt: number): boolean;
    /**
     * still at once: the view was put somewhere else
     */
    still(): void;
}

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_places_free: (a: number, b: number) => void;
    readonly __wbg_shake_free: (a: number, b: number) => void;
    readonly places_new: () => number;
    readonly places_set: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly places_shake: (a: number) => number;
    readonly places_step: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly places_wide: (a: number) => number;
    readonly shake_add: (a: number, b: number, c: number) => void;
    readonly shake_hold: (a: number, b: number, c: number) => void;
    readonly shake_kinds: (a: number, b: number, c: number) => void;
    readonly shake_least: (a: number, b: number, c: number) => void;
    readonly shake_level: (a: number) => number;
    readonly shake_near: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly shake_new: () => number;
    readonly shake_out: (a: number) => number;
    readonly shake_step: (a: number, b: number) => number;
    readonly shake_still: (a: number) => void;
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
