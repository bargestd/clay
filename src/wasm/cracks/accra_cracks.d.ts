/* tslint:disable */
/* eslint-disable */

/**
 * The texture the tiles go into: RGBA8, `w` x `h`, each tile with a border a texel wide that holds what lies beyond its
 * edge (the other side of the tile where it wraps, its own edge where it does not), so that the shader's one bilinear
 * fetch is seamless. Texels no tile covers hold no crack.
 */
export class Atlas {
    free(): void;
    [Symbol.dispose](): void;
    constructor(w: number, h: number);
    /**
     * bake the job's network into the atlas with its inside at (x0 + 1, y0 + 1)
     */
    put(job: CrackJob, x0: number, y0: number): void;
    /**
     * the pixels, once: the atlas is empty after
     */
    take(): Uint8Array;
}

/**
 * One tile's network, grown a slice at a time (`step`), so the worker answers between slices. `p`: w, h (rounded up to
 * fours), wrap across (0 or 1), seed, smallest piece (texels²), wander (radians a step), aniso, first cracks, their
 * wander (texels), crumbling and widening at junctions (texels), attraction, most cracks, start spread.
 */
export class CrackJob {
    free(): void;
    [Symbol.dispose](): void;
    cracks(): number;
    constructor(p: Float64Array);
    /**
     * more cracks, until about `budget` cells have been looked at (a million is some 20 ms in wasm); true once it
     * is whole
     */
    step(budget: number): boolean;
}

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_atlas_free: (a: number, b: number) => void;
    readonly __wbg_crackjob_free: (a: number, b: number) => void;
    readonly atlas_new: (a: number, b: number) => number;
    readonly atlas_put: (a: number, b: number, c: number, d: number) => void;
    readonly atlas_take: (a: number) => [number, number];
    readonly crackjob_cracks: (a: number) => number;
    readonly crackjob_new: (a: number, b: number) => number;
    readonly crackjob_step: (a: number, b: number) => number;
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
