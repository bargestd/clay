/* tslint:disable */
/* eslint-disable */

/**
 * Every light part of it: what the player is doing at a pump or in a bay, a step at a time (src/services/play.ts asks once a frame)
 */
export class Filling {
    free(): void;
    [Symbol.dispose](): void;
    constructor();
    start(): void;
    /**
     * one step: `tank` its size, `share` how full it is now, `seconds` a whole tank takes. Returns what goes in now
     */
    step(dt: number, held: boolean, tank: number, share: number, seconds: number): number;
    /**
     * how fast it runs (of full flow): it opens and shuts over a moment, as a nozzle does
     */
    flow: number;
    /**
     * what has gone in, in this go (litres or kWh), and the share of the tank there was
     */
    given: number;
    share: number;
}

/**
 * a model's buffers, taken once by the page
 */
export class Model {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    colours(): Uint8Array;
    indices(): Uint32Array;
    kit(): Uint8Array;
    normals(): Int8Array;
    positions(): Float32Array;
    uvs(): Float32Array;
}

/**
 * places over the city in cells of 64 m: `near` looks at the few cells a reach touches, `nearest` goes out ring by ring and stops
 */
export class Places {
    free(): void;
    [Symbol.dispose](): void;
    count(): number;
    /**
     * the nearest within `reach`, or -1; its distance goes to `out`
     */
    near(x: number, y: number, reach: number): number;
    /**
     * the nearest of all: coarse squares of a kilometre outwards, until none further can be nearer
     */
    nearest(x: number, y: number): number;
    /**
     * x, y of each (the city's metres)
     */
    constructor(xy: Float32Array);
    /**
     * where the answers are: index, distance, and the same of a second
     */
    out_ptr(): number;
    /**
     * every one within `reach`, nearest first, `cap` at most
     */
    within(x: number, y: number, reach: number, cap: number): Uint32Array;
}

/**
 * every station's parts, for what a click in the editor is on. Two steps, for the ground is another module's: which boxes the ray passes near, then, told the ground under each, the first it meets
 */
export class StationPick {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * the station whose ground a place is on, -1 none
     */
    ground(x: number, y: number): number;
    /**
     * of those (`of`, and the ground under each), the first the ray meets: station, part, which, how far; nothing: none
     */
    hit(ray: Float64Array, of: Uint32Array, ground: Float64Array): Float64Array;
    /**
     * the boxes the ray may meet: their number, x, y each
     */
    near(ox: number, oy: number, dx: number, dy: number): Float64Array;
    /**
     * `ends`: where each station's outline of its ground ends in `rings` (x, y one after another), in numbers
     */
    constructor(rows: Float64Array, rings: Float64Array, ends: Uint32Array);
}

export function charger_model(): Model;

export function charger_place(row: Float64Array): Float32Array;

/**
 * one of the things about a forecourt (accra-fuel station.rs `Thing`: 1 the fire point, 2 a bin, 3 the oil, 4 a cone, 5 air and water), and what is written on the last
 */
export function forecourt_model(kind: number, company: number, near: boolean): Model;

export function forecourt_signs(): Model;

/**
 * What stands on the forecourts of these stations (rows as src/fuel/row.ts writes them): which station, what (0 a pump), its company, x, y, the way it faces (degrees), how high
 * over the ground there, how worn
 */
export function forecourts(rows: Float64Array): Float32Array;

/**
 * how far a place is from a vehicle's own box (0 within it), and which side of it: the vehicle at x, y, its nose along `h` (rad, clockwise from north)
 */
export function from_box(px: number, py: number, x: number, y: number, h: number, long: number, wide: number): number;

/**
 * how a vehicle stands in a bay: 1 in it (its middle inside the lines, along them within 35 degrees, either way round), else 0. The yard at yx, yy, its
 * heading `yh` (rad)
 */
export function in_bay(x: number, y: number, h: number, yx: number, yy: number, yh: number): boolean;

/**
 * How a yard lies on its ground: the plane through the heights of a grid of points, lifted until nothing of the ground
 * shows through by more than `over`. `h`: heights, row by row, n across (x, along the road) and m back. Returns the height
 * at the middle, how it rises along x and along z, and the most the ground is below it.
 */
export function lie(h: Float32Array, n: number, m: number, w: number, d: number, over: number): Float32Array;

/**
 * a company's pump (src/fuel/atlas.ts COMPANIES, in order): 0 all of it, 1 from across the forecourt, 2 its boxes
 */
export function pump_model(company: number, level: number): Model;

/**
 * its pictures, in the sheet of signs (public/textures/fuel-signs.ktx2): the computer's face and the company's mark
 */
export function pump_signs(company: number): Model;

/**
 * The solid things of the yards within a square (the city's metres), in the stands' records: the worker adds the ground's
 * height at the yard's middle. `yards`: x, y, heading (rad, clockwise from north, towards the road), trade, and how high its slab lies over the ground there
 */
export function solid(yards: Float32Array, x0: number, y0: number, x1: number, y1: number): Float32Array;

/**
 * Where a vehicle stands at each side of each dispenser: x, y and the way it may face (rad), two a dispenser. `d`: x, y, the way
 * one face looks (rad); `out`: from the dispenser's middle to the vehicle's
 */
export function stands(d: Float32Array, out: number): Float32Array;

/**
 * a station's parts as boxes, for the editor's outline
 */
export function station_boxes(row: Float64Array): Float64Array;

/**
 * the bay: the middle of where a vehicle stands (x, z), its clear width, its depth
 */
export function yard_bay(): Float32Array;

/**
 * the shed's tubes: x, up, z of each
 */
export function yard_lamps(): Float32Array;

/**
 * a yard of a trade (yard.rs: 0 vulcanizer, 1 spraying, 2 car wash, 3 engine works), near or from afar
 */
export function yard_model(kind: number, near: boolean): Model;

/**
 * where the shop of a trade stands: x, z, half its width and depth, its height
 */
export function yard_shop(kind: number): Float32Array;

/**
 * its painted signs, one geometry for all four trades
 */
export function yard_signs(): Model;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_filling_free: (a: number, b: number) => void;
    readonly __wbg_get_filling_flow: (a: number) => number;
    readonly __wbg_get_filling_given: (a: number) => number;
    readonly __wbg_get_filling_share: (a: number) => number;
    readonly __wbg_model_free: (a: number, b: number) => void;
    readonly __wbg_places_free: (a: number, b: number) => void;
    readonly __wbg_set_filling_flow: (a: number, b: number) => void;
    readonly __wbg_set_filling_given: (a: number, b: number) => void;
    readonly __wbg_set_filling_share: (a: number, b: number) => void;
    readonly __wbg_stationpick_free: (a: number, b: number) => void;
    readonly charger_model: () => number;
    readonly charger_place: (a: number, b: number) => [number, number];
    readonly filling_new: () => number;
    readonly filling_start: (a: number) => void;
    readonly filling_step: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly forecourt_model: (a: number, b: number, c: number) => number;
    readonly forecourt_signs: () => number;
    readonly forecourts: (a: number, b: number) => [number, number];
    readonly from_box: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => number;
    readonly in_bay: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly lie: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number];
    readonly model_colours: (a: number) => [number, number];
    readonly model_indices: (a: number) => [number, number];
    readonly model_kit: (a: number) => [number, number];
    readonly model_normals: (a: number) => [number, number];
    readonly model_positions: (a: number) => [number, number];
    readonly model_uvs: (a: number) => [number, number];
    readonly places_count: (a: number) => number;
    readonly places_near: (a: number, b: number, c: number, d: number) => number;
    readonly places_nearest: (a: number, b: number, c: number) => number;
    readonly places_new: (a: number, b: number) => number;
    readonly places_out_ptr: (a: number) => number;
    readonly places_within: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly pump_model: (a: number, b: number) => number;
    readonly pump_signs: (a: number) => number;
    readonly solid: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number];
    readonly stands: (a: number, b: number, c: number) => [number, number];
    readonly station_boxes: (a: number, b: number) => [number, number];
    readonly stationpick_ground: (a: number, b: number, c: number) => number;
    readonly stationpick_hit: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number];
    readonly stationpick_near: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly stationpick_new: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly yard_bay: () => [number, number];
    readonly yard_lamps: () => [number, number];
    readonly yard_model: (a: number, b: number) => number;
    readonly yard_shop: (a: number) => [number, number];
    readonly yard_signs: () => number;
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
