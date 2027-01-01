/* tslint:disable */
/* eslint-disable */

export class MapData {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * a set of the overview's polylines (pipeline pack.py encode_lines: a start in `unit` m, then int16 deltas split
     * into byte planes): `kind` 0 roads, 1 waterways, 2 railways, 3 aeroways, with their classes and widths (dm) where
     * the set has them
     */
    add_lines(kind: number, unit: number, len: Uint32Array, start: Int32Array, lo: Uint8Array, hi: Uint8Array, cls: Uint8Array, width: Uint16Array): void;
    /**
     * the grid over the lines, once they are all in: each line listed once in every cell its segments cross
     */
    build_index(): void;
    /**
     * the band copied in made kept row `r`: each cell the class most of the cells under it have, their cover averaged
     */
    ground_band(r: number): void;
    /**
     * the ground grid to come (`w` x `h` cells of `res` m over the map's bounds, rows north-first), kept at `keep` m (a
     * whole multiple): the rows each kept row is made of, a band. Kept as it comes, the worker copies the whole grid
     * to `ground_ptr` at once; kept coarser, a band at a time (`ground_band`), so the whole grid is never in wasm's
     * memory
     */
    ground_begin(w: number, h: number, res: number, keep: number): number;
    /**
     * the ground is all in: the band goes
     */
    ground_end(): void;
    /**
     * where the worker copies the grid (kept as it comes) or the next band
     */
    ground_ptr(): number;
    /**
     * the ground cells' size kept (m)
     */
    ground_res(): number;
    /**
     * the runs before each group's end, NG of them
     */
    group_end_ptr(): number;
    /**
     * what is held, in bytes (the ground, the lines, the grid)
     */
    held_bytes(): number;
    lines(): number;
    /**
     * a map over the bounds (local m: x east, y north)
     */
    constructor(x0: number, y0: number, x1: number, y1: number);
    /**
     * the ground's colours over `w` x `h` pixels of `px` m, the top-left corner at (x, y): each pixel the mean of up to
     * 4 x 4 samples of the cells under it (RGBA, opaque). Read through `rgba` until the next call
     */
    paint_ground(x: number, y: number, px: number, w: number, h: number): number;
    pts_len(): number;
    pts_ptr(): number;
    rgba_len(): number;
    /**
     * a run's line's width (m)
     */
    run_w_ptr(): number;
    /**
     * a run is (its first point, its points)
     */
    runs_ptr(): number;
    /**
     * the lines of the groups in `mask` over a tile (`size` px of `mpp` m, its top-left corner at x, y) as runs of
     * points in the tile's pixels: cut to the tile grown by `pad` px, a point dropped while it is within `tol` px of
     * the last one kept; in group order (`group_end`). The number of runs
     */
    select(x: number, y: number, mpp: number, size: number, mask: number, pad: number, tol: number): number;
    /**
     * the ground's colours: the ten classes (r, g, b each), the colour built-over ground goes to, the colour off the
     * map, and the cover over which a cell goes from its class's colour to the built one (smoothly: 0.15 to 0.6 keeps
     * the scattered cover of the outskirts from speckling); water is never built
     */
    set_palette(land: Uint8Array, built: Uint8Array, _void: Uint8Array, lo: number, hi: number): void;
}

export class Roads {
    free(): void;
    [Symbol.dispose](): void;
    edges(): number;
    /**
     * the next piece of traffic.bin, unpacked: 0 while more is wanted, 1 once the roads are whole (the rest of the
     * file is not needed), -1 if it is not a lane graph this reads
     */
    feed(b: Uint8Array): number;
    /**
     * what it holds (bytes)
     */
    held_bytes(): number;
    /**
     * the last route's length (m), and the nodes it settled
     */
    length(): number;
    constructor();
    nodes(): number;
    pts_ptr(): number;
    /**
     * whether the roads are whole
     */
    ready(): boolean;
    /**
     * a route from (fx, fy) to (tx, ty) (local m): on foot (mode 0), in a vehicle (1: from the road it is on, its way
     * along a one-way road kept) or for a camera (2: as a vehicle, but from whichever road near it serves best), its
     * estimate weighted by `weight` (1: the shortest; more: fewer junctions searched, a little longer). Each end may be
     * on any road within SIDE m of the nearest (the far side of a dual carriageway), the walk to it counted. The number
     * of points (pts_ptr), 0 when either place has no road within `reach` m or no road joins them
     */
    route(fx: number, fy: number, tx: number, ty: number, mode: number, reach: number, weight: number): number;
    visited(): number;
}

export class Signs {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * x, y (local m) and kind (0 to 7), three a sign, in the order they are drawn
     */
    constructor(at: Float32Array);
    ptr(): number;
    /**
     * the signs from west `w` to east `e` and south `s` to north `n`, in their order; after them the nearest of each kind to (x, y), in that
     * view or not, its kind with NEAREST added. How many; they are at `ptr`, three numbers each
     */
    view(w: number, s: number, e: number, n: number, x: number, y: number): number;
}

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_mapdata_free: (a: number, b: number) => void;
    readonly __wbg_roads_free: (a: number, b: number) => void;
    readonly __wbg_signs_free: (a: number, b: number) => void;
    readonly mapdata_add_lines: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number) => void;
    readonly mapdata_build_index: (a: number) => void;
    readonly mapdata_ground_band: (a: number, b: number) => void;
    readonly mapdata_ground_begin: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly mapdata_ground_end: (a: number) => void;
    readonly mapdata_ground_ptr: (a: number) => number;
    readonly mapdata_ground_res: (a: number) => number;
    readonly mapdata_group_end_ptr: (a: number) => number;
    readonly mapdata_held_bytes: (a: number) => number;
    readonly mapdata_lines: (a: number) => number;
    readonly mapdata_new: (a: number, b: number, c: number, d: number) => number;
    readonly mapdata_paint_ground: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly mapdata_pts_len: (a: number) => number;
    readonly mapdata_pts_ptr: (a: number) => number;
    readonly mapdata_rgba_len: (a: number) => number;
    readonly mapdata_run_w_ptr: (a: number) => number;
    readonly mapdata_runs_ptr: (a: number) => number;
    readonly mapdata_select: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => number;
    readonly mapdata_set_palette: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => void;
    readonly roads_edges: (a: number) => number;
    readonly roads_feed: (a: number, b: number, c: number) => number;
    readonly roads_held_bytes: (a: number) => number;
    readonly roads_length: (a: number) => number;
    readonly roads_new: () => number;
    readonly roads_nodes: (a: number) => number;
    readonly roads_pts_ptr: (a: number) => number;
    readonly roads_ready: (a: number) => number;
    readonly roads_route: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => number;
    readonly roads_visited: (a: number) => number;
    readonly signs_new: (a: number, b: number) => number;
    readonly signs_ptr: (a: number) => number;
    readonly signs_view: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => number;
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
