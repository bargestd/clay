/* tslint:disable */
/* eslint-disable */

/**
 * a shape's arrays, asked for once at load
 */
export class LampShape {
    free(): void;
    [Symbol.dispose](): void;
    col(): Uint8Array;
    ext(): Int16Array;
    idx(): Uint16Array;
    constructor(shape_no: number, level: number);
    nrm(): Int8Array;
    pos(): Float32Array;
}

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
     * candela straight ahead of a light of this type (placed.rs DEF) with so many lumens
     */
    candela(kind: number, lumens: number, full: number, gone: number): number;
    clock(time: number, hour: number): void;
    /**
     * static lights known
     */
    count(): number;
    /**
     * This frame's block from the camera (`cam_ptr`) and `n_dyn` moving lights (lamps.rs `light`); returns the lights kept.
     */
    frame(n_dyn: number): number;
    jobs(): number;
    /**
     * the views to draw into the atlas before this frame's scene: shadows::JOB floats each
     */
    jobs_ptr(): number;
    lamp_count(): number;
    lamp_glow(): number;
    lamp_list(): number;
    lamp_origin(): number;
    lamp_rows(): number;
    lamp_runs(): number;
    /**
     * after the camera and the clock: this frame's lamps (fittings.rs `Fittings::frame`)
     */
    lamps(cap: number, reach: number): number;
    lamps_known(): number;
    lamps_torch(): boolean;
    /**
     * The light at a place on a surface facing n, nothing in the way: the total (lux), then the eight lights that give the
     * most, key and lux each. For the editor and the agents, on a click, never a frame
     */
    lux_at(x: number, y: number, z: number, nx: number, ny: number, nz: number, night: boolean): Float32Array;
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
     * the lamps are drawn (before any light is set)
     */
    set_lamps(on: boolean): void;
    /**
     * the lights of one owner (a chunk, a junction, the editor's set), replacing what it had; empty: none
     */
    set_owner(owner: number, recs: Float32Array): void;
    /**
     * an owner's lights from what the editor set (placed.rs DEF floats a light), replacing what it had
     */
    set_placed(owner: number, defs: Float32Array): void;
    /**
     * the shapes, stop planes, behaviours and shadows on: `tiles` in the shadow atlas (0: no shadows), `lights` with a
     * shadow at most, `redraws` of them drawn again a frame at most
     */
    set_shapes(on: boolean, tiles: number, lights: number, redraws: number): void;
    /**
     * something that throws a shadow moved within r of here
     */
    shadow_touch(x: number, y: number, z: number, r: number): void;
    words(): number;
    words_all(): number;
    kept: number;
    /**
     * last frame: candidates looked at, lights kept, static lights known
     */
    looked: number;
}

/**
 * A hand-built model's lamps (src/gen/landmarkLamps.ts LampRow, ten floats each; a heading that is no number: a bulb, all round)
 * where the model stands: `at` its anchor (east, north), how far the editor moved it (east, north, up), its turn, its scale (east, up, north)
 */
export function bar_lamps(rows: Float64Array, at: Float64Array): Float32Array;

/**
 * The fuel stations' canopies: one flood for the lamps of some nine metres of ceiling (wasm/accra-gen fuelfaces.rs station_things, twelve floats a record: x, up, -y, its reach,
 * its candela, how large it is, its kelvin)
 */
export function canopy_lamps(recs: Float32Array): Float32Array;

/**
 * The face of a mesh nearest a place, within so far of it: its nearest point and its normal turned to the place's side (six
 * numbers; none: nothing that near). What a lamp of a model is fixed to, in the model editor (src/editor/model/lights.tsx)
 */
export function nearest_face(pos: Float32Array, idx: Uint32Array, x: number, y: number, z: number, within: number): Float64Array;

/**
 * Every signal head's three lenses as lights, each lit while its head shows it (the signals' clock, lib.rs `frame`)
 */
export function signal_lenses(heads: Float32Array): Float32Array;

/**
 * The lights of a chunk's street furniture (type, x, y, z, heading, variant a prop): each lamp head a spot at its lens, down and a
 * little out over the road. None from one that does not work, nor one knocked down (`knocked`: src/game/broken.ts, six floats each,
 * east, north, .., 1 for one down)
 */
export function street_lamps(props: Float32Array, kit: boolean, knocked: Float32Array): Float32Array;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_get_lamps_beams: (a: number) => number;
    readonly __wbg_get_lamps_passed: (a: number) => number;
    readonly __wbg_get_lights_kept: (a: number) => number;
    readonly __wbg_get_lights_looked: (a: number) => number;
    readonly __wbg_lamps_free: (a: number, b: number) => void;
    readonly __wbg_lampshape_free: (a: number, b: number) => void;
    readonly __wbg_lights_free: (a: number, b: number) => void;
    readonly __wbg_set_lamps_beams: (a: number, b: number) => void;
    readonly __wbg_set_lamps_passed: (a: number, b: number) => void;
    readonly __wbg_set_lights_kept: (a: number, b: number) => void;
    readonly __wbg_set_lights_looked: (a: number, b: number) => void;
    readonly bar_lamps: (a: number, b: number, c: number, d: number) => [number, number];
    readonly canopy_lamps: (a: number, b: number) => [number, number];
    readonly lamps_block_ptr: (a: number) => number;
    readonly lamps_chosen: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly lamps_light: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly lamps_look: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => void;
    readonly lamps_new: (a: number, b: number) => number;
    readonly lamps_pass_only: (a: number, b: number, c: number) => void;
    readonly lamps_placed: (a: number, b: number) => [number, number];
    readonly lamps_places: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
    readonly lamps_sel_ptr: (a: number) => number;
    readonly lampshape_col: (a: number) => [number, number];
    readonly lampshape_ext: (a: number) => [number, number];
    readonly lampshape_idx: (a: number) => [number, number];
    readonly lampshape_new: (a: number, b: number) => number;
    readonly lampshape_nrm: (a: number) => [number, number];
    readonly lampshape_pos: (a: number) => [number, number];
    readonly lights_cam_ptr: (a: number) => number;
    readonly lights_candela: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly lights_clock: (a: number, b: number, c: number) => void;
    readonly lights_count: (a: number) => number;
    readonly lights_frame: (a: number, b: number) => number;
    readonly lights_jobs: (a: number) => number;
    readonly lights_jobs_ptr: (a: number) => number;
    readonly lights_lamp_count: (a: number) => number;
    readonly lights_lamp_glow: (a: number) => number;
    readonly lights_lamp_list: (a: number) => number;
    readonly lights_lamp_origin: (a: number) => number;
    readonly lights_lamp_rows: (a: number) => number;
    readonly lights_lamp_runs: (a: number) => number;
    readonly lights_lamps: (a: number, b: number, c: number) => number;
    readonly lights_lamps_known: (a: number) => number;
    readonly lights_lamps_torch: (a: number) => number;
    readonly lights_lux_at: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => [number, number];
    readonly lights_new: () => number;
    readonly lights_out_ptr: (a: number) => number;
    readonly lights_owner_recs: (a: number, b: number) => [number, number];
    readonly lights_put_dyn: (a: number, b: number, c: number, d: number) => number;
    readonly lights_remove_owner: (a: number, b: number) => void;
    readonly lights_set_lamps: (a: number, b: number) => void;
    readonly lights_set_owner: (a: number, b: number, c: number, d: number) => void;
    readonly lights_set_placed: (a: number, b: number, c: number, d: number) => void;
    readonly lights_set_shapes: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly lights_shadow_touch: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly lights_words: (a: number) => number;
    readonly lights_words_all: (a: number) => number;
    readonly nearest_face: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => [number, number];
    readonly signal_lenses: (a: number, b: number) => [number, number];
    readonly street_lamps: (a: number, b: number, c: number, d: number, e: number) => [number, number];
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
