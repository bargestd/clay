/* tslint:disable */
/* eslint-disable */

/**
 * an outfit's live cloth (live.ts LiveOutfit), made garment by garment: `new` with the body, `add_garment` or
 * `add_none` for each spec in order, then `layers`
 */
export class LiveOutfit {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * a garment simulated (LiveSpec). `carry`: 1 its opening, 2 its rest, 4 the shoes not carrying it (each
     * `carry.x === false`); `weight` none when not a number; `uvs` its render UVs (2 a vertex) for its wrinkle field
     */
    add_garment(positions: Float32Array, index: Uint32Array, rigid: Uint8Array, support: Uint32Array, stiffness: number, weight: number | null | undefined, carry: number, shod?: Uint32Array | null, taped?: Uint32Array | null, worn?: Uint32Array | null, pins?: Uint32Array | null, unpins?: Uint32Array | null, uvs?: Float32Array | null): void;
    /**
     * a garment left as fitted (a null spec)
     */
    add_none(): void;
    /**
     * nothing has moved for a while (LiveOutfit.asleepOf): all garments, or those set by `set_only`
     */
    asleep(): boolean;
    asleep_only(): boolean;
    /**
     * a buffer of `n` floats for the page's array in (`a`, `b`): its place in this memory (good until the next call)
     */
    buf_a(n: number): number;
    buf_b(n: number): number;
    calm(i: number): number;
    carried(i: number): Uint32Array;
    carried_share(i: number): number;
    /**
     * the `i`th garment's points simulated, its carried points as render vertices and their share
     */
    free_count(i: number): number;
    /**
     * the garments (specs), and whether the `i`th is simulated
     */
    garments(): number;
    has(i: number): boolean;
    /**
     * the garments made: their layers (the rest of LiveOutfit's constructor)
     */
    layers(): void;
    moved(i: number): number;
    /**
     * the body (LiveBodyMesh): its vertices, normals, skin triangles and each vertex's region (none: unknown)
     */
    constructor(pos: Float32Array, nrm: Float32Array, tri: Uint32Array, part?: Uint8Array | null);
    out_nrm_ptr(): number;
    out_pos_ptr(): number;
    /**
     * its frames still, last move (m), seconds calm
     */
    quiet(i: number): number;
    /**
     * the `i`th garment's cloth now as render positions and normals (LiveGarment.render), `n` floats each (zeros
     * past its render vertices, as a new Float32Array): read at `out_pos_ptr` and `out_nrm_ptr`
     */
    render(i: number, n: number): void;
    reset(): void;
    /**
     * the body posed: its positions in `a`, its normals in `b` (LiveOutfit.setBody)
     */
    set_body(): void;
    /**
     * the `i`th garment's skinned place now: its render positions in `a` (LiveGarment.setGuide)
     */
    set_guide(i: number): void;
    /**
     * the garments a step steps from now (a worker's `own`), for `step_only` and `asleep_only`
     */
    set_only(only: Uint32Array): void;
    /**
     * a frame (LiveOutfit.step): the air's wind, gust, clock and its acceleration (`accel` false: none); all garments
     */
    step(dt: number, wx: number, wy: number, wz: number, gust: number, time: number, accel: boolean, ax: number, ay: number, az: number, t0: number, t1: number): void;
    /**
     * a frame of the garments set by `set_only`
     */
    step_only(dt: number, wx: number, wy: number, wz: number, gust: number, time: number, accel: boolean, ax: number, ay: number, az: number, t0: number, t1: number): void;
    /**
     * the `i`th garment's cloth tuned (LiveGarment.tune)
     */
    tune(i: number, stiffness: number, weight?: number | null): void;
    /**
     * the `i`th garment's wrinkle field on its last render (wrinkleField.ts wrinkleField on the rendered positions
     * against wrinkleRest of its fitted positions, UVs and triangles): 3 a render vertex at `wrinkle_ptr`; its UVs'
     * metres a unit back (the rest's uvScale), NaN when it was given no UVs
     */
    wrinkle(i: number): number;
    /**
     * the floats at `wrinkle_ptr` (3 a render vertex of the last render)
     */
    wrinkle_len(): number;
    /**
     * the last `wrinkle`'s largest squeeze (wrinkleField's answer; NaN: none), for a check
     */
    wrinkle_most(): number;
    wrinkle_ptr(): number;
}

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_liveoutfit_free: (a: number, b: number) => void;
    readonly liveoutfit_add_garment: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number, p: number, q: number, r: number, s: number, t: number, u: number, v: number, w: number, x: number, y: number) => void;
    readonly liveoutfit_add_none: (a: number) => void;
    readonly liveoutfit_asleep: (a: number) => number;
    readonly liveoutfit_asleep_only: (a: number) => number;
    readonly liveoutfit_buf_a: (a: number, b: number) => number;
    readonly liveoutfit_buf_b: (a: number, b: number) => number;
    readonly liveoutfit_calm: (a: number, b: number) => number;
    readonly liveoutfit_carried: (a: number, b: number) => [number, number];
    readonly liveoutfit_carried_share: (a: number, b: number) => number;
    readonly liveoutfit_free_count: (a: number, b: number) => number;
    readonly liveoutfit_garments: (a: number) => number;
    readonly liveoutfit_has: (a: number, b: number) => number;
    readonly liveoutfit_layers: (a: number) => void;
    readonly liveoutfit_moved: (a: number, b: number) => number;
    readonly liveoutfit_new: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => number;
    readonly liveoutfit_out_nrm_ptr: (a: number) => number;
    readonly liveoutfit_out_pos_ptr: (a: number) => number;
    readonly liveoutfit_quiet: (a: number, b: number) => number;
    readonly liveoutfit_render: (a: number, b: number, c: number) => void;
    readonly liveoutfit_reset: (a: number) => void;
    readonly liveoutfit_set_body: (a: number) => void;
    readonly liveoutfit_set_guide: (a: number, b: number) => void;
    readonly liveoutfit_set_only: (a: number, b: number, c: number) => void;
    readonly liveoutfit_step: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number) => void;
    readonly liveoutfit_step_only: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number) => void;
    readonly liveoutfit_tune: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly liveoutfit_wrinkle: (a: number, b: number) => number;
    readonly liveoutfit_wrinkle_len: (a: number) => number;
    readonly liveoutfit_wrinkle_most: (a: number) => number;
    readonly liveoutfit_wrinkle_ptr: (a: number) => number;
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
