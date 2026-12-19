/* tslint:disable */
/* eslint-disable */

/**
 * the patch file's patches for the patch under a cell: their boxes in buckets of 64 x 64 cells (built once a load),
 * their runs
 */
export class Patches {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * the patch over cell (i, j) of the class grid (-1: none)
     */
    at(i: number, j: number): number;
    /**
     * `boxes`: each patch's cells' box (i0, j0, i1, j1); `start`: where each patch's runs begin, and the end
     */
    constructor(w: number, h: number, boxes: Uint16Array, start: Uint32Array, runs: Uint16Array);
}

/**
 * the height of grass's own surface under a point, from its triangles (a bridge's slope, a cutting's bank stand
 * above the ground): the triangles in a 2 m grid, the one under the point found, its height by its corners'; off them
 * all, the one it is least outside of, carried on up to about a third of its size
 */
export class Surface {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * the height under (x, y: map metres, y north); NaN: off it
     */
    height_at(x: number, y: number): number;
    /**
     * `p`: each triangle's corners' x and z; `y`: their heights
     */
    constructor(p: Float64Array, y: Float64Array);
}

export class Turf {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * a mesh's marked triangles, where they stand (`m`: its world matrix, column-major), and the first that holds the
     * point (`wx`, `wz`: world x and z) the seed if none is yet
     */
    add(pos: Float32Array, idx: Uint32Array, mark: Uint8Array, stride: number, offset: number, want: number, strip: boolean, m: Float64Array, src: number, wx: number, wz: number): void;
    /**
     * the joined triangles' corners (x, z each) and heights, in the order they were reached
     */
    comp_xz(): Float64Array;
    comp_y(): Float64Array;
    /**
     * the grid `runs` laid: its west edge (world x), its north edge (world z) and its cell (m)
     */
    grid(): Float64Array;
    constructor();
    /**
     * the triangles joined to the seed by a corner (2 cm), at most about `cap`; then laid on a grid (a quarter of a
     * metre, coarser for a large one) as runs (row, first, past the last), north to south; empty: no seed
     */
    runs(cap: number): Uint16Array;
    /**
     * the seed's mesh (-1: no grass under the point)
     */
    seed_src(): number;
    /**
     * the joined triangles' own surface, for the height under a point (`Surface`)
     */
    surface(): Surface;
}

/**
 * whether any of the points (x, y pairs) is inside an area: `rings` its outline then its holes, each starting at the
 * pair `starts` gives (the points first kept to the outline's box)
 */
export function any_in_area(pts: Float64Array, rings: Float64Array, starts: Uint32Array): boolean;

/**
 * whether any of the points (x, y pairs) is inside `ring`
 */
export function any_inside(pts: Float64Array, ring: Float64Array): boolean;

/**
 * how far (m) a point is from each of some lines (infinity: a line of no length): `pts` their points, x and y in turn,
 * `at` where each begins in them (and where the last ends), `broken` the points whose stretch on is a gap
 */
export function line_dists(x: number, y: number, pts: Float64Array, at: Uint32Array, broken: Uint32Array): Float64Array;

/**
 * where a ray (its start and direction: east, north, up) crosses the same lines over the ground, nearest first: four
 * numbers each, how far along it (m), which line, and where (x, y)
 */
export function line_rays(o: Float64Array, d: Float64Array, pts: Float64Array, at: Uint32Array, broken: Uint32Array, far: number): Float64Array;

/**
 * the corners (in its own frame: about x, y, turned by `turn`) of a fence that stands as it was put round a compound
 * reaching `h0`, put round one reaching `h1`; empty where it does not stand so any more
 */
export function mast_refit(own: Float64Array, x: number, y: number, turn: number, h0: number, h1: number): Float64Array;

/**
 * a fence's corners round a compound reaching `h` m from its mast, the mast not turned: clockwise, so a line's left is the
 * outside; the last side is the mast's front
 */
export function mast_ring(h: number): Float64Array;

/**
 * How full of grass a patch's ground is: its cells (runs) sampled, at most about 3000, each class's weight (`weights`
 * by the class, the low four bits), averaged, to three decimals. `rect`: the class grid's cells under the runs, `rw`
 * wide from column `i0` and row `j0` (the grid `gw` x `gh` cells of 10 m, its west and north edges `gx0`, `gy1`)
 */
export function patch_fill(runs: Uint16Array, x0: number, y1: number, cell: number, weights: Float64Array, rect: Uint8Array, i0: number, j0: number, rw: number, gw: number, gh: number, gx0: number, gy1: number): number;

/**
 * A patch's outline from its cells (runs: row, first, past the last): the edges between its cells and others traced
 * into loops, the loop round its largest stretch kept (or the largest round `at`, x then y, if given), its steps cut
 * twice, simplified by its size to at most 300 nodes, each to two decimals; x, y pairs
 */
export function patch_ring(runs: Uint16Array, x0: number, y1: number, cell: number, min_tol: number, at: Float64Array): Float64Array;

/**
 * points (x, y pairs) on a grid of `step` inside `ring`, rows from its south edge, the first at half a step in; `cap`
 * (0: none) stops before a row once that many are found
 */
export function ring_grid(ring: Float64Array, step: number, cap: number): Float64Array;

/**
 * the cells of a grid (`w` by `h`, west edge `x0`, north edge `y1`, `cell` m) whose middles are inside `ring`, as runs
 * (row, first, past the last)
 */
export function ring_runs(ring: Float64Array, w: number, h: number, x0: number, y1: number, cell: number): Uint16Array;

/**
 * A site's grass under an outline: of a mesh's grass triangles (aCol's alpha, the finish, 13, its flag taken off)
 * those whose middles (where they stand, `m`) are inside `ring` (map x, y pairs: y = -z), joined by a corner where they
 * stand (2 cm, in three dimensions), and for each stretch the middle of its first triangle in the mesh's own frame
 * (x, y, z each)
 */
export function site_seeds(pos: Float32Array, idx: Uint32Array, col: Uint8Array, m: Float64Array, ring: Float64Array): Float64Array;

/**
 * whether one of `pts` (map x, y pairs) lies in a grass triangle of a mesh (`mark` one byte a vertex, `want` its value)
 * where it stands (`m`)
 */
export function turf_hit(pos: Float32Array, idx: Uint32Array, mark: Uint8Array, want: number, m: Float64Array, pts: Float64Array): boolean;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_patches_free: (a: number, b: number) => void;
    readonly __wbg_surface_free: (a: number, b: number) => void;
    readonly __wbg_turf_free: (a: number, b: number) => void;
    readonly any_in_area: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly any_inside: (a: number, b: number, c: number, d: number) => number;
    readonly line_dists: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => [number, number];
    readonly line_rays: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number) => [number, number];
    readonly mast_refit: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number];
    readonly mast_ring: (a: number) => [number, number];
    readonly patch_fill: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number, p: number) => number;
    readonly patch_ring: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => [number, number];
    readonly patches_at: (a: number, b: number, c: number) => number;
    readonly patches_new: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => number;
    readonly ring_grid: (a: number, b: number, c: number, d: number) => [number, number];
    readonly ring_runs: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number];
    readonly site_seeds: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number) => [number, number];
    readonly surface_height_at: (a: number, b: number, c: number) => number;
    readonly surface_new: (a: number, b: number, c: number, d: number) => number;
    readonly turf_add: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number, p: number) => void;
    readonly turf_comp_xz: (a: number) => [number, number];
    readonly turf_comp_y: (a: number) => [number, number];
    readonly turf_grid: (a: number) => [number, number];
    readonly turf_hit: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number) => number;
    readonly turf_new: () => number;
    readonly turf_runs: (a: number, b: number) => [number, number];
    readonly turf_seed_src: (a: number) => number;
    readonly turf_surface: (a: number) => number;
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
