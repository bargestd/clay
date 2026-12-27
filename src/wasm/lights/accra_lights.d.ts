/* tslint:disable */
/* eslint-disable */

export class Lamps {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * the pass's block (ENTRY floats an entry, `passed` of them)
     */
    block_ptr(): number;
    /**
     * They are in: `n` of them, the snapshot's origin (east, north); `beams` false: none shows its beam
     */
    chosen(n: number, ox: number, oy: number, beams: boolean): void;
    /**
     * Once a frame at night: every chosen vehicle's lamps where they are now (`alpha`: how far between its two places),
     * among `lights`' moving lights from the `at`th on, two head lamps (one on a motorbike, one for both far off) and the
     * tail lamps as one; and into the pass's block the ones whose beam shows. How many lights were written.
     * `reach`: the head lamps' reach as a share of their look's length (Quality.lightsBeamReach)
     */
    light(lights: Lights, at: number, alpha: number, haze: number, reach: number): number;
    /**
     * How model `m`'s head lamps light (src/npc/headlights.ts HeadlightLook: the same names and units)
     */
    look(m: number, length: number, spread: number, spread_v: number, aim: number, intensity: number, warmth: number, haze: number): void;
    /**
     * `room`: entries of the night light pass's block (0: no pass)
     */
    constructor(room: number, merge_at: number);
    /**
     * The same with no local lights: every chosen vehicle in the pass's block, which lights the surfaces too
     */
    pass_only(alpha: number, haze: number): void;
    /**
     * checking: model `m`'s head lamps and tail lamps, five numbers each
     */
    placed(m: number): Float32Array;
    /**
     * Where every model's lamps are: `found`, FOUND numbers a model, as its geometry has them (wasm/accra-cars `lamps`), and a
     * guess from its size (`sizes`, `heights`) for one with none
     */
    places(found: Float32Array, sizes: Float32Array, heights: Float32Array): void;
    /**
     * where a new snapshot's chosen vehicles go (SEL floats each)
     */
    sel_ptr(): number;
    beams: number;
    /**
     * the pass's entries written by the last frame's call, and how many of the chosen have a beam
     */
    passed: number;
}

export class Lights {
    free(): void;
    [Symbol.dispose](): void;
    cam_ptr(): number;
    /**
     * static lights known
     */
    count(): number;
    /**
     * This frame's block from the camera (`cam_ptr`) and `n_dyn` moving lights (lamps.rs `light`); returns the lights kept.
     */
    frame(n_dyn: number): number;
    constructor();
    out_ptr(): number;
    /**
     * an owner's records as they were sent (measuring only: the page leaves a kind of light out and gives it back)
     */
    owner_recs(owner: number): Float32Array;
    /**
     * (look-dev: lamps held where they were put, tools/signs/signshots.mjs) records among this frame's moving lights, from
     * place `at` on; how many went in
     */
    put_dyn(at: number, recs: Float32Array): number;
    remove_owner(owner: number): void;
    /**
     * the lights of one owner (a chunk, a junction, the editor's set), replacing what it had; empty: none
     */
    set_owner(owner: number, recs: Float32Array): void;
    words(): number;
    kept: number;
    /**
     * last frame: candidates looked at, lights kept, static lights known
     */
    looked: number;
}

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_get_lamps_beams: (a: number) => number;
    readonly __wbg_get_lamps_passed: (a: number) => number;
    readonly __wbg_get_lights_kept: (a: number) => number;
    readonly __wbg_get_lights_looked: (a: number) => number;
    readonly __wbg_lamps_free: (a: number, b: number) => void;
    readonly __wbg_lights_free: (a: number, b: number) => void;
    readonly __wbg_set_lamps_beams: (a: number, b: number) => void;
    readonly __wbg_set_lamps_passed: (a: number, b: number) => void;
    readonly __wbg_set_lights_kept: (a: number, b: number) => void;
    readonly __wbg_set_lights_looked: (a: number, b: number) => void;
    readonly lamps_block_ptr: (a: number) => number;
    readonly lamps_chosen: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly lamps_light: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly lamps_look: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => void;
    readonly lamps_new: (a: number, b: number) => number;
    readonly lamps_pass_only: (a: number, b: number, c: number) => void;
    readonly lamps_placed: (a: number, b: number) => [number, number];
    readonly lamps_places: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
    readonly lamps_sel_ptr: (a: number) => number;
    readonly lights_cam_ptr: (a: number) => number;
    readonly lights_count: (a: number) => number;
    readonly lights_frame: (a: number, b: number) => number;
    readonly lights_new: () => number;
    readonly lights_out_ptr: (a: number) => number;
    readonly lights_owner_recs: (a: number, b: number) => [number, number];
    readonly lights_put_dyn: (a: number, b: number, c: number, d: number) => number;
    readonly lights_remove_owner: (a: number, b: number) => void;
    readonly lights_set_owner: (a: number, b: number, c: number, d: number) => void;
    readonly lights_words: (a: number) => number;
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
