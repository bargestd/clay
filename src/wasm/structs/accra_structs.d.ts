/* tslint:disable */
/* eslint-disable */

/**
 * A concrete mesh on its way out: each array is taken once (moved, not cloned).
 */
export class ConcOut {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    along(): Float32Array;
    bounds(): Float32Array;
    colors(): Uint8Array;
    heights(): Uint16Array;
    indices(): Uint32Array;
    look_a(): Uint8Array;
    look_b(): Uint8Array;
    look_c(): Uint8Array;
    positions(): Float32Array;
}

/**
 * a footbridge's meshes on their way out
 */
export class FootbridgeOut {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    /**
     * the concrete in the concrete program's vertices, with the bridge's look (High, Ultra)
     */
    conc(look: Uint8Array): ConcOut;
    /**
     * the concrete in the road material's vertices (Low, Medium): laid once, then each array taken
     */
    lay_plain(layer: number): void;
    plain_colors(): Uint8Array;
    plain_indices(): Uint32Array;
    plain_layers(): Uint8Array;
    plain_positions(): Float32Array;
    rail_colors(): Uint8Array;
    rail_indices(): Uint32Array;
    rail_normals(): Int8Array;
    rail_places(): Float32Array;
    rail_positions(): Float32Array;
    steel_colors(): Uint8Array;
    steel_indices(): Uint32Array;
    steel_normals(): Int8Array;
    steel_positions(): Float32Array;
    tris(): number;
    z0: number;
}

/**
 * `opt`: style, deck height, rail, pier, slope, legs, stairs at each end, ramp at each end, widths of the deck, the stairs
 * and the ramps, the paint's r, g, b (src/gen/structs.ts footbridge); `path`, `roads`: pairs; `ways`: for each way up on
 * the map its end, 1 for a ramp, its number of points and then those; `heights`: the terrain on a lattice of `nu`
 * across, `cell` apart from (gu, gv), over the sea
 */
export function footbridge(opt: Float32Array, path: Float32Array, main0: number, main1: number, roads: Float32Array, ways: Float32Array, heights: Float32Array, gu: number, gv: number, nu: number, cell: number): FootbridgeOut;

export function wall_faces(a: Float32Array, b: Float32Array, c: Float32Array, d: Float32Array, flags: Uint8Array, who: Uint16Array, site: Float32Array, looks: Uint8Array, ox: number, oz: number): ConcOut;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_concout_free: (a: number, b: number) => void;
    readonly __wbg_footbridgeout_free: (a: number, b: number) => void;
    readonly __wbg_get_footbridgeout_z0: (a: number) => number;
    readonly __wbg_set_footbridgeout_z0: (a: number, b: number) => void;
    readonly concout_along: (a: number) => [number, number];
    readonly concout_bounds: (a: number) => [number, number];
    readonly concout_colors: (a: number) => [number, number];
    readonly concout_heights: (a: number) => [number, number];
    readonly concout_indices: (a: number) => [number, number];
    readonly concout_look_a: (a: number) => [number, number];
    readonly concout_look_b: (a: number) => [number, number];
    readonly concout_look_c: (a: number) => [number, number];
    readonly concout_positions: (a: number) => [number, number];
    readonly footbridge: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number, p: number) => number;
    readonly footbridgeout_conc: (a: number, b: number, c: number) => number;
    readonly footbridgeout_lay_plain: (a: number, b: number) => void;
    readonly footbridgeout_plain_colors: (a: number) => [number, number];
    readonly footbridgeout_plain_indices: (a: number) => [number, number];
    readonly footbridgeout_plain_layers: (a: number) => [number, number];
    readonly footbridgeout_plain_positions: (a: number) => [number, number];
    readonly footbridgeout_rail_colors: (a: number) => [number, number];
    readonly footbridgeout_rail_indices: (a: number) => [number, number];
    readonly footbridgeout_rail_normals: (a: number) => [number, number];
    readonly footbridgeout_rail_places: (a: number) => [number, number];
    readonly footbridgeout_rail_positions: (a: number) => [number, number];
    readonly footbridgeout_steel_colors: (a: number) => [number, number];
    readonly footbridgeout_steel_indices: (a: number) => [number, number];
    readonly footbridgeout_steel_normals: (a: number) => [number, number];
    readonly footbridgeout_steel_positions: (a: number) => [number, number];
    readonly footbridgeout_tris: (a: number) => number;
    readonly wall_faces: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number, p: number, q: number, r: number) => number;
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
