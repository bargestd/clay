/* tslint:disable */
/* eslint-disable */

export class Grid {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * each span's lowest clearance (m)
     */
    clearances(): Float32Array;
    cut_index(k: number): Uint16Array;
    /**
     * the near mesh in its lighter cut
     */
    cut_verts(k: number): Int16Array;
    /**
     * where each yard's gravel lies, the same way
     */
    floors(): Float32Array;
    /**
     * the gantries lines are pulled to: x, y, turn (from east), kind of node (line.rs PORTAL), yard, column (6 floats each)
     */
    gates(): Float32Array;
    kind_q(k: number): number;
    kinds(): number;
    /**
     * the red lamps' places (three's axes)
     */
    lamps(): Float32Array;
    /**
     * what of it lights, as src/render/lights/records.ts writes a light (20 floats): the yards' floodlights, the tops' red lamps
     */
    lights(): Float32Array;
    mid_index(k: number): Uint16Array;
    mid_verts(k: number): Int16Array;
    near_index(k: number): Uint16Array;
    /**
     * a kind's near mesh, made when it is first near: its vertices (12 bytes each), then `near_index`
     */
    near_verts(k: number): Int16Array;
    /**
     * how near the nearest of a kind that is seen stands (m)
     */
    nearest(k: number): number;
    constructor();
    /**
     * what a ray meets first, a click's: how far along, 1 right on it (0 a few pixels off), its line, its node (-1 a wire). Nothing met: empty
     */
    pick(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number): Float32Array;
    /**
     * what in a yard a ray meets first, a click's: how far along, its yard, its part. Nothing met: empty
     */
    pick_yard(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number): Float32Array;
    /**
     * how far each yard reaches in its own frame: least u and v, most u and v
     */
    rects(): Float32Array;
    /**
     * what is drawn at which level: `view` viewCull.pack's 33 floats; the camera (three's axes); the near reach, the
     * middle one, the towers' far one, the wires' (m)
     */
    select(view: Float32Array, cx: number, cy: number, cz: number, near: number, mid: number, far: number, wires: number, casts: boolean): void;
    /**
     * the big transformers' bodies (public/grid/gear.bin), before a yard that has one
     */
    set_bodies(b: Uint8Array): void;
    /**
     * every line, all of them each time: line.rs HEAD and NODE floats, and each span's ground (SAMPLES)
     */
    set_lines(recs: Float32Array, ground: Float32Array): void;
    /**
     * every yard, all of them each time: yard.rs HEAD floats and its EDITs
     */
    set_yards(recs: Float32Array): void;
    /**
     * what stands in the yards on the ground under each, not at its yard's one height: the ground there, in the order of
     * `things` (none: all at their yard's). What hangs between two goes from the one's height to the other's
     */
    settle(ground: Float32Array): void;
    solid_count(l: number): number;
    solid_ptr(l: number): number;
    /**
     * what of it stops a car or a person (PRIM_REC, as wasm/accra-masts solids)
     */
    solids(): Float32Array;
    /**
     * strips in the table
     */
    table_len(): number;
    table_ptr(): number;
    thin_count(l: number): number;
    thin_ptr(l: number): number;
    /**
     * what stands in the yards: x, y, turn, gear, part, yard (6 floats each)
     */
    things(): Float32Array;
    /**
     * the towers as laid: x, y, foot, turn, shape (-1 a gantry), stout, steps, line, node, its height, reach, 0 (12 floats each)
     */
    towers(): Float32Array;
    version(): number;
    wire_count(l: number): number;
    wire_ptr(l: number): number;
    /**
     * the box round a part of a yard on the map (three's axes: least, most), or round all of it (`part` below 0)
     */
    yard_box(yard: number, part: number): Float32Array;
}

/**
 * `n` quads' indices, four corners each (the thin lists' geometry)
 */
export function quads(n: number): Uint16Array;

/**
 * how far one yard (its record: yard.rs HEAD and EDITs) will reach, before it stands: its rectangle, then its floor's
 */
export function yard_rect(rec: Float32Array): Float32Array;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_grid_free: (a: number, b: number) => void;
    readonly grid_clearances: (a: number) => [number, number];
    readonly grid_cut_index: (a: number, b: number) => [number, number];
    readonly grid_cut_verts: (a: number, b: number) => [number, number];
    readonly grid_floors: (a: number) => [number, number];
    readonly grid_gates: (a: number) => [number, number];
    readonly grid_kind_q: (a: number, b: number) => number;
    readonly grid_kinds: (a: number) => number;
    readonly grid_lamps: (a: number) => [number, number];
    readonly grid_lights: (a: number) => [number, number];
    readonly grid_mid_index: (a: number, b: number) => [number, number];
    readonly grid_mid_verts: (a: number, b: number) => [number, number];
    readonly grid_near_index: (a: number, b: number) => [number, number];
    readonly grid_near_verts: (a: number, b: number) => [number, number];
    readonly grid_nearest: (a: number, b: number) => number;
    readonly grid_new: () => number;
    readonly grid_pick: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number];
    readonly grid_pick_yard: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number];
    readonly grid_rects: (a: number) => [number, number];
    readonly grid_select: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number) => void;
    readonly grid_set_bodies: (a: number, b: number, c: number) => void;
    readonly grid_set_lines: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly grid_set_yards: (a: number, b: number, c: number) => void;
    readonly grid_settle: (a: number, b: number, c: number) => void;
    readonly grid_solid_count: (a: number, b: number) => number;
    readonly grid_solid_ptr: (a: number, b: number) => number;
    readonly grid_solids: (a: number) => [number, number];
    readonly grid_table_len: (a: number) => number;
    readonly grid_table_ptr: (a: number) => number;
    readonly grid_thin_count: (a: number, b: number) => number;
    readonly grid_thin_ptr: (a: number, b: number) => number;
    readonly grid_things: (a: number) => [number, number];
    readonly grid_towers: (a: number) => [number, number];
    readonly grid_version: (a: number) => number;
    readonly grid_wire_count: (a: number, b: number) => number;
    readonly grid_wire_ptr: (a: number, b: number) => number;
    readonly grid_yard_box: (a: number, b: number, c: number) => [number, number];
    readonly quads: (a: number) => [number, number];
    readonly yard_rect: (a: number, b: number) => [number, number];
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
