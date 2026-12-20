/* tslint:disable */
/* eslint-disable */

/**
 * the ground laid flat under the roads, as the road chunks made it (RoadBed)
 */
export class GroundBed {
    free(): void;
    [Symbol.dispose](): void;
    at(x: number, y: number): number;
    corner(i: number, j: number): number;
    count(): number;
    has(ci: number, cj: number): boolean;
    constructor(x0: number, y1: number, gx: number, gy: number);
    /**
     * a chunk's tile (empty: none)
     */
    set(ci: number, cj: number, z: Float32Array): void;
    /**
     * a chunk's tile, a copy (empty: none)
     */
    tile(ci: number, cj: number): Float32Array;
}

export class GroundKit {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * which of the decks given were long enough to make
     */
    built(): Uint8Array;
    colors(): Uint8Array;
    indices(): Uint32Array;
    layers(): Uint8Array;
    /**
     * `at`: where it stands (x, y, its heading's cosine and sine, its stretch along u and v), how its levels are scaled,
     * whether it stands where it was laid (its decks then take the pipeline's absolute heights, as the city's do: straight
     * between their points, where the cars on them are), whether its edges are railed, and the height, grade and least
     * length long spans hold (0: none).
     * `decks`: `n` of them, each: number, width, span, layer, lanes, one-way, raised by, points, whether it has absolute
     * heights, then u and v a point, the heights over the ground, the flags, and the absolute heights where it has them
     */
    constructor(ground: GroundTerrain, at: Float64Array, under: Float64Array, decks: Float64Array, n: number);
    paint_indices(): Uint32Array;
    paint_params(): Uint8Array;
    paint_positions(): Float32Array;
    paint_uvs(): Float32Array;
    positions(): Float32Array;
    /**
     * the deck each triangle of the solid is of
     */
    tri(): Uint16Array;
    z0(): number;
}

/**
 * the ground as the terrain draws it, on a bed (MeshGround)
 */
export class GroundMesh {
    free(): void;
    [Symbol.dispose](): void;
    at(x: number, y: number, high: boolean): number;
    bare(i: number, j: number): number;
    corner(i: number, j: number, sculpted: boolean): number;
    /**
     * Convex polygons (in the room: how many numbers each has, then its x, y pairs; `n` numbers in all) split until
     * each piece lies on the ground as drawn (drape.rs): the answer in the same form; returns its length
     */
    drape(n: number, level: number, force: number, fine: boolean, high: boolean): number;
    /**
     * n x n heights as drawn, `cell` apart from (x0, y1) eastward, its rows southward (the collision's heightfield)
     */
    field(x0: number, y1: number, cell: number, n: number): Float32Array;
    flat_at(x: number, y: number, sculpted: boolean): number;
    /**
     * `n` points' heights (x, y pairs in the room) into the answer, as drawn
     */
    heights(n: number, high: boolean): void;
    /**
     * where a line needs points to stay on the ground as drawn: how many parameters, in the answer
     */
    line(x0: number, y0: number, x1: number, y1: number, fine: boolean, high: boolean): number;
    /**
     * on no bed (`on_bed`: on one)
     */
    constructor(t: GroundTerrain);
    static on_bed(t: GroundTerrain, b: GroundBed): GroundMesh;
    road_at(x: number, y: number, high: boolean): number;
    /**
     * the market stands' solids (wasm/accra-trade city_solids: 14 numbers each, the twelfth whether it stands on the
     * ground, the last two its foot) stood on the ground as drawn, from a chunk's centre: src/gen/collide.ts collideStands
     */
    stand(recs: Float32Array, cx: number, cy: number): void;
}

/**
 * the ground (TerrainSampler)
 */
export class GroundTerrain {
    free(): void;
    [Symbol.dispose](): void;
    bare_at(x: number, y: number): number;
    base_at(x: number, y: number): number;
    /**
     * the ground laid flat under the roads, for every height here (none: undefined)
     */
    bed(b: GroundBed): void;
    /**
     * a block's chords (sculpt.ts SculptField.chords)
     */
    chords(ci: number, cj: number): Float32Array;
    coast(b: Float64Array, res: number, w: number, h: number, rows: Int32Array, data: Float32Array): void;
    coast_ptr(): number;
    drawn_at(x: number, y: number, high: boolean): number;
    fine_off(x: number, y: number): boolean;
    /**
     * the heightmaps changed: what was made from them is made again
     */
    forget(): void;
    /**
     * metres the grading adds (`high`: the ground as it was beside a cutting)
     */
    grade_at(x: number, y: number, high: boolean): number;
    /**
     * the gradings: four numbers a patch (its corner, its size, in mesh steps), and their three surfaces one after another
     */
    grade(x0: number, y1: number, res: number, at: Int32Array, z: Float32Array): void;
    height_at(x: number, y: number): number;
    /**
     * `n` points' heights (x, y pairs in the room) into the answer: heightAt, or with `unsculpted` the ground without the
     * editor's sculpting
     */
    heights(n: number, unsculpted: boolean): void;
    high_at(x: number, y: number): number;
    /**
     * the ground laid flat under a chunk's roads (drape.rs level_chunk; empty: nothing moves)
     */
    level_chunk(i0: number, j0: number, mask: Uint8Array): Float32Array;
    /**
     * where a heightmap lies (0 the detail one, 1 the ring), so a worker keeps no other copy of it
     */
    map_ptr(which: number): number;
    natural_at(x: number, y: number): number;
    /**
     * the heightmaps (north-first rows of 16-bit numbers: metres are `off` + n x `step`), each with its bounds (west,
     * south, east, north) and spacing
     */
    constructor(detail: Uint16Array, dw: number, dh: number, db: Float64Array, dres: number, ring: Uint16Array, rw: number, rh: number, rb: Float64Array, rres: number, off: number, step: number);
    no_bed(): void;
    /**
     * where the last batch's answer lies
     */
    out_ptr(): number;
    /**
     * room for a batch of `n` numbers: where to write them
     */
    room(n: number): number;
    /**
     * rows of a heightmap from `j0` changed
     */
    rows(which: number, j0: number, z: Uint16Array): void;
    sample(which: number, x: number, y: number): number;
    /**
     * metres sculpted at (x, y); the highest raise and the deepest cut of any tile so far
     */
    sculpt_at(x: number, y: number): number;
    sculpt_down(): number;
    /**
     * the editor's sculpting: its grid of blocks, no block sculpted yet (`gx` 0: no sculpting)
     */
    sculpt(x0: number, y0: number, chunk: number, gx: number, gy: number): void;
    /**
     * a block's tile (empty: not sculpted)
     */
    sculpt_tile(ci: number, cj: number, z: Float32Array): void;
    sculpt_up(): number;
    unsculpted_at(x: number, y: number): number;
}

/**
 * the crossings for the page's side (src/rail/crossings.ts Crossings)
 */
export class RailCrossings {
    free(): void;
    [Symbol.dispose](): void;
    boxes(): Float64Array;
    dir(i: number, s: number): Float64Array;
    drop_at(x: number, y: number): number;
    lift_at(x: number, y: number): number;
    constructor(f: Float64Array, n: number);
    on_track(x: number, y: number, pad: number): boolean;
    point(i: number, s: number, d: number): Float64Array;
    /**
     * eight numbers a crossing: the road's extent (a, b), the skew, how far the table reaches, its middle, half the road's
     * extent along the track, how long before a train it is shut
     */
    rows(): Float64Array;
    strip(i: number): Float64Array;
    /**
     * the crossings whose middle is in the box
     */
    within(x0: number, y0: number, x1: number, y1: number): Uint32Array;
}

/**
 * How sharp each node's edge is after a reshape (0 natural .. 1 sharp). A node kept keeps its own: by its index when as
 * many nodes are left (a drag, a move, a turn), else by its place. A new one (put on the line, a corner rounded, rings
 * merged) takes that of the old outline where it lies, which passes from each node's to the next's; off the old outline,
 * the nearer node's.
 */
export function carry_edges(old: Float64Array, levels: Float64Array, _new: Float64Array): Float64Array;

/**
 * The cells (by their middles) inside each ring, in order: three numbers a run (cell of its west end, cells in it, the
 * ring). Rings one after another (local m), each from `start[k]` to `start[k + 1]`; the grid `w` x `h` of `cell` m from
 * its west and north edges. `inset`: per ring, how far inside its outline a cell's middle must lie (0: anywhere in it).
 */
export function ring_cells(pts: Float64Array, start: Uint32Array, inset: Float64Array, w: number, h: number, x0: number, y1: number, cell: number): Uint32Array;

/**
 * Outlines as triangles (ear clipping): x, y and the ring's own value, nine numbers a triangle. Rings as in `ring_cells`.
 */
export function ring_tris(pts: Float64Array, start: Uint32Array, val: Float32Array): Float32Array;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_groundbed_free: (a: number, b: number) => void;
    readonly __wbg_groundkit_free: (a: number, b: number) => void;
    readonly __wbg_groundmesh_free: (a: number, b: number) => void;
    readonly __wbg_groundterrain_free: (a: number, b: number) => void;
    readonly __wbg_railcrossings_free: (a: number, b: number) => void;
    readonly carry_edges: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number];
    readonly groundbed_at: (a: number, b: number, c: number) => number;
    readonly groundbed_corner: (a: number, b: number, c: number) => number;
    readonly groundbed_count: (a: number) => number;
    readonly groundbed_has: (a: number, b: number, c: number) => number;
    readonly groundbed_new: (a: number, b: number, c: number, d: number) => number;
    readonly groundbed_set: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly groundbed_tile: (a: number, b: number, c: number) => [number, number];
    readonly groundkit_built: (a: number) => [number, number];
    readonly groundkit_colors: (a: number) => [number, number];
    readonly groundkit_indices: (a: number) => [number, number];
    readonly groundkit_layers: (a: number) => [number, number];
    readonly groundkit_new: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => number;
    readonly groundkit_paint_indices: (a: number) => [number, number];
    readonly groundkit_paint_params: (a: number) => [number, number];
    readonly groundkit_paint_positions: (a: number) => [number, number];
    readonly groundkit_paint_uvs: (a: number) => [number, number];
    readonly groundkit_positions: (a: number) => [number, number];
    readonly groundkit_tri: (a: number) => [number, number];
    readonly groundkit_z0: (a: number) => number;
    readonly groundmesh_at: (a: number, b: number, c: number, d: number) => number;
    readonly groundmesh_bare: (a: number, b: number, c: number) => number;
    readonly groundmesh_corner: (a: number, b: number, c: number, d: number) => number;
    readonly groundmesh_drape: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly groundmesh_field: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly groundmesh_flat_at: (a: number, b: number, c: number, d: number) => number;
    readonly groundmesh_heights: (a: number, b: number, c: number) => void;
    readonly groundmesh_line: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => number;
    readonly groundmesh_new: (a: number) => number;
    readonly groundmesh_on_bed: (a: number, b: number) => number;
    readonly groundmesh_road_at: (a: number, b: number, c: number, d: number) => number;
    readonly groundmesh_stand: (a: number, b: number, c: number, d: any, e: number, f: number) => void;
    readonly groundterrain_bare_at: (a: number, b: number, c: number) => number;
    readonly groundterrain_base_at: (a: number, b: number, c: number) => number;
    readonly groundterrain_bed: (a: number, b: number) => void;
    readonly groundterrain_chords: (a: number, b: number, c: number) => [number, number];
    readonly groundterrain_coast: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number) => void;
    readonly groundterrain_coast_ptr: (a: number) => number;
    readonly groundterrain_drawn_at: (a: number, b: number, c: number, d: number) => number;
    readonly groundterrain_fine_off: (a: number, b: number, c: number) => number;
    readonly groundterrain_forget: (a: number) => void;
    readonly groundterrain_grade: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => void;
    readonly groundterrain_grade_at: (a: number, b: number, c: number, d: number) => number;
    readonly groundterrain_height_at: (a: number, b: number, c: number) => number;
    readonly groundterrain_heights: (a: number, b: number, c: number) => void;
    readonly groundterrain_high_at: (a: number, b: number, c: number) => number;
    readonly groundterrain_level_chunk: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly groundterrain_map_ptr: (a: number, b: number) => number;
    readonly groundterrain_natural_at: (a: number, b: number, c: number) => number;
    readonly groundterrain_new: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number, p: number) => number;
    readonly groundterrain_no_bed: (a: number) => void;
    readonly groundterrain_out_ptr: (a: number) => number;
    readonly groundterrain_room: (a: number, b: number) => number;
    readonly groundterrain_rows: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly groundterrain_sample: (a: number, b: number, c: number, d: number) => number;
    readonly groundterrain_sculpt: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly groundterrain_sculpt_at: (a: number, b: number, c: number) => number;
    readonly groundterrain_sculpt_down: (a: number) => number;
    readonly groundterrain_sculpt_tile: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly groundterrain_sculpt_up: (a: number) => number;
    readonly groundterrain_unsculpted_at: (a: number, b: number, c: number) => number;
    readonly railcrossings_boxes: (a: number) => [number, number];
    readonly railcrossings_dir: (a: number, b: number, c: number) => [number, number];
    readonly railcrossings_drop_at: (a: number, b: number, c: number) => number;
    readonly railcrossings_lift_at: (a: number, b: number, c: number) => number;
    readonly railcrossings_new: (a: number, b: number, c: number) => number;
    readonly railcrossings_on_track: (a: number, b: number, c: number, d: number) => number;
    readonly railcrossings_point: (a: number, b: number, c: number, d: number) => [number, number];
    readonly railcrossings_rows: (a: number) => [number, number];
    readonly railcrossings_strip: (a: number, b: number) => [number, number];
    readonly railcrossings_within: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly ring_cells: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number) => [number, number];
    readonly ring_tris: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number];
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
