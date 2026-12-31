/* tslint:disable */
/* eslint-disable */

export class Masts {
    free(): void;
    [Symbol.dispose](): void;
    count(k: number): number;
    /**
     * the red lamps as lights: a steady low-intensity obstruction light (32 cd), which only tints the steel round it
     */
    lights(): Float32Array;
    mats_ptr(k: number): number;
    constructor(arch: Float32Array);
    own_ptr(k: number): number;
    /**
     * the compounds' slabs as quads (four corners each, three's axes, `quads`' order) a little over the ground: what keeps
     * the grass out of them
     */
    pads(): Float32Array;
    /**
     * those of them the picture may show: they stand first, the others only cast
     */
    seen(k: number): number;
    /**
     * which are drawn at which level: `view` viewCull.pack's 33 floats; the camera in three's axes; the near, mid and
     * far reach (m, from the camera to the mast's axis). The mid list holds the near ones too: their shadow is the mid
     * mesh's
     */
    select(view: Float32Array, cx: number, cy: number, cz: number, near: number, mid: number, far: number): void;
    /**
     * every mast, all of them each time (a few score: the editor changed one)
     */
    set(recs: Float32Array): void;
    /**
     * what of them is solid: the mast's foot as a box, its shaft over it as a narrower one, and with its compound the
     * cabinets along the back (the fence round it is one of the game's own, solid as they are: src/gen/collide.ts)
     */
    solids(): Float32Array;
    /**
     * masts held
     */
    total(): number;
}

/**
 * the indices of `n` quads of four corners each in order round (the strips' ribbons)
 */
export function quads(n: number): Uint16Array;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_masts_free: (a: number, b: number) => void;
    readonly masts_count: (a: number, b: number) => number;
    readonly masts_lights: (a: number) => [number, number];
    readonly masts_mats_ptr: (a: number, b: number) => number;
    readonly masts_new: (a: number, b: number) => number;
    readonly masts_own_ptr: (a: number, b: number) => number;
    readonly masts_pads: (a: number) => [number, number];
    readonly masts_seen: (a: number, b: number) => number;
    readonly masts_select: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => void;
    readonly masts_set: (a: number, b: number, c: number) => void;
    readonly masts_solids: (a: number) => [number, number];
    readonly masts_total: (a: number) => number;
    readonly quads: (a: number) => [number, number];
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
