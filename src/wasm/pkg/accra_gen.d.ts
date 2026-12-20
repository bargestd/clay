/* tslint:disable */
/* eslint-disable */

/**
 * Walls and roofs of a chunk's buildings (straight-skeleton roofs, parapets, eaves). The caller decides what to build
 * (style, pitch, colours, heights) per building; this builds the geometry. See `roof.rs` for the output layout.
 */
export class BuildingMesher {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * `rings`: rings per building; `ring_len`: vertices per ring; `verts`: x, y pairs in `quant` units relative to
     * (ox, oy). `params` (f32 x 12 per building): style, pitch, overhang, maxRise, yBase, yEave, yGround, parapet,
     * uOff, front edge, party-wall mask, parts bits (style < 0 skips the building; a secret roof's maxRise is its open
     * deck for the water tanks, roof.rs Bld::tank_deck). `bytes` (u8 x 12): wall rgb, roof rgb, wall class, roof class, type, floors, seed, roof kind and age.
     */
    add(rings: Uint8Array, ring_len: Uint16Array, verts: Int32Array, params: Float32Array, bytes: Uint8Array, ox: number, oy: number, quant: number): void;
    clear(): void;
    colors(): Uint8Array;
    /**
     * Outcome counts: skeleton, without eaves, hip instead of gable, flat fallback, skillion, skipped.
     */
    counts(): Uint32Array;
    index_count(): number;
    indices(): Uint32Array;
    constructor();
    positions(): Float32Array;
    /**
     * The parts pass (Quality.roofParts, roof.rs roofparts): with `on`, `add` emits each pitched roof's parts (caps,
     * flashing, fascia, gutters, downpipes) in place of its shell. Then `params[11]` holds the parts' bits, the wall
     * colour the fascia's and `params[6]` the lowest ground under the house (the downpipes' feet).
     */
    set_parts_mode(on: boolean): void;
    styles(): Uint8Array;
    /**
     * Where each secret roof leaves its slab open for the water tanks (roof.rs Roofer::tank_deck_of), for the same
     * input as `add` (builds nothing): 7 floats a building, the deck's corner x, y, the unit way back along the edge
     * into it, the unit way along the edge out of it (the square is corner + s * back + t * along, s and t in 0 to
     * side), and the side; side 0 where there is none.
     */
    tank_decks(rings: Uint8Array, ring_len: Uint16Array, verts: Int32Array, params: Float32Array, bytes: Uint8Array, ox: number, oy: number, quant: number): Float32Array;
    uvs(): Float32Array;
    vertex_count(): number;
    /**
     * Per vertex [wall segment length (0.25 m), edge class, segment hash, 0].
     */
    walls(): Uint8Array;
}

/**
 * A blow's crack pattern (src/destruct/crackPattern.ts reads it): its cracks, the pieces it frees, where they were,
 * the holes they left and the outline of what comes away. Flat arrays, each list with its starts (in floats).
 */
export class CrackPatternOut {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    boundary(): Float32Array;
    crack_at(): Uint32Array;
    crack_half(): Float32Array;
    crack_pts(): Float32Array;
    freed_dims(): Float64Array;
    freed_mask(): Uint8Array;
    hole_at(): Uint32Array;
    hole_pts(): Float32Array;
    piece_at(): Uint32Array;
    piece_info(): Float32Array;
    piece_pts(): Float32Array;
}

export class Extruder {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * Extrude every building of a chunk. Returns the vertex count; read buffers with positions()/uvs()/indices().
     */
    extrude(rings: Uint8Array, ring_len: Uint16Array, verts: Int32Array, heights_dm: Uint16Array, ox: number, oy: number, quant: number): number;
    index_count(): number;
    indices(): Uint32Array;
    constructor(detail: Uint16Array, dw: number, dh: number, dbounds: Float64Array, dres: number, ring: Uint16Array, rw: number, rh: number, rbounds: Float64Array, rres: number, h_offset: number, h_step: number);
    positions(): Float32Array;
    uvs(): Float32Array;
}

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
 * A broken mesh with its broken faces split to `len` and moved by one 3D self-affine noise field (so pieces that met
 * still fit), the solid's own faces flat and still (src/destruct/crackFracture.ts roughen reads it).
 */
export class RoughOut {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    indices(): Uint32Array;
    normals(): Float32Array;
    outer(): number;
    positions(): Float32Array;
    uvs(): Float32Array;
}

export class Walls {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * the median barriers and guard rails as pieces of their own, each its own collider a crash can move (wasm/accra-phys
     * lib.rs jersey_hit, rail_hit), PRIM_REC numbers each: a jersey unit as its section swept along it (its foot on the
     * ground, its top, its mesh in the variant), a rail's span post to post as a capsule lying along it at its beams (as
     * deep as the rail, both faces or the one, its top at the beams' top)
     */
    barrier_prims(): Float64Array;
    /**
     * a chunk begun: its middle and size (m); for the M0 program (`plain`), the wire panels made, a fresh break's look
     */
    begin(ox: number, oy: number, size: number, plain: boolean, wires: boolean, fresh: Uint8Array): void;
    /**
     * every wall built, without the stretches its gates stand in (`cuts`: each gate's middle, its direction along the
     * wall, half its opening) and, but for his own, where a footbridge's way comes down (`ways`: a line and half its
     * width); `bends`, `damage`: the session's crashes (walls.ts BEND_REC, wallDamage.ts DMG_REC)
     */
    build(site: any, cut: boolean, cuts: Float64Array, ways: Float64Array, bends: Float32Array, damage: Float32Array): void;
    /**
     * how many walls and gates were built
     */
    count(): number;
    /**
     * a gap walled up, in the look of the wall last found near
     */
    fill(ax: number, ay: number, bx: number, by: number): void;
    forecourt_at(x: number, y: number): boolean;
    /**
     * the landmarks' forecourts through the city (west, south, east, north each), once
     */
    forecourts(r: Float64Array): void;
    /**
     * the gates' piers and, without the models (`kit`: Quality.gates), their leaves, eighteen numbers a gate: x, y, its
     * direction along the wall (x, y), the way across its opening (x, y), width, height, its paint and its piers'
     * colour, whether it has piers, lamps, its seed, the side of a door beside it, then its piers' places in `piers`
     * (first, count), and for the door's leaf its width and place; answers the ground at each
     */
    gates(recs: Float64Array, piers: Float64Array, kit: boolean): Float64Array;
    /**
     * whether this chunk's walls leave them open, and the fuel stations near it
     */
    leave_open(on: boolean, stations: Float64Array): void;
    /**
     * the walls to build, in order (ROW numbers each): `pts` x, y in turn; `verts` the pack's corners, `quant` m a step
     * from the chunk's middle; `zs` a height for each point of the lines that have their own; `looks` 12 bytes each
     */
    load(rows: Float64Array, pts: Float64Array, verts: Int32Array, quant: number, zs: Float64Array, gaps: Float64Array, looks: Uint8Array): void;
    /**
     * the wall segment nearest (x, y) within `r` m: its row, or -1 (its direction and the point on it: near_*)
     */
    near(x: number, y: number, r: number): number;
    /**
     * ... and its colour (0xrrggbb)
     */
    near_colour(): number;
    near_dir(): number;
    near_x(): number;
    near_y(): number;
    constructor();
    /**
     * the pieces a crash's fracture threw, once (FracturePieces): how many; each one's serial, what it is, and its arrays
     */
    pieces(): number;
    pieces_col(n: number): Uint8Array;
    /**
     * 0 the bodies, 1 positions, 2 normals, 3 the rubble
     */
    pieces_f(n: number, k: number): Float32Array;
    pieces_serial(n: number): number;
    /**
     * 0 the triangles, 1 where each body's begin
     */
    pieces_u(n: number, k: number): Uint32Array;
    pieces_what(n: number): number;
    solid_i(n: number): Uint32Array;
    solid_m(n: number): Uint8Array;
    /**
     * a piece's corners, triangles and materials (none: no wall has one)
     */
    solid_v(n: number): Float32Array;
    /**
     * the walls built as the game's collision: every triangle but the barriers' (their records stand for them), each with
     * its wall's material (255 a gate), and the mesh fences' panels (two triangles each, of their fence's type: their
     * wires are drawn on some presets only), about the chunk's middle (east, north, height), in pieces: binned by their
     * middles into squares of the chunk, halved until each has few enough (src/gen/collide.ts PIECE); answers how many
     */
    solids(): number;
    /**
     * where each array of the mesh lies and how long it is (a pointer and a count each; they hold until the next call):
     * positions, uvs, colours, aStyle, aWall, the triangles (16 bits each where they fit: under 65,536 corners), the box,
     * spike runs, wire panels, their triangles (the same), and the concrete's positions, colours, three looks, heights,
     * places, triangles and box
     */
    spans(): Uint32Array;
    stand_off(): void;
    /**
     * the ground the walls stand on from here on, and the page's own again
     */
    stand_on(t: GroundTerrain): void;
}

/**
 * The cracks and freed pieces a blow makes. `p`: w, h, u, v, ru, rv, peak, core, rc, block length, course height
 * (0 0: no joints), open, breach, spall, hole rx, ry (0 0: none), chip u0, u1, v, e (e < 0: none), px, seed.
 */
export function crack_pattern(p: Float64Array): CrackPatternOut;

/**
 * the point `d` m along a line (x, y in turn): a gate's middle
 */
export function point_along(pts: Float64Array, d: number): Float64Array;

/**
 * Roughen a broken mesh: `outer` the index count of the solid's own faces (first), the rest broken faces; `len` the
 * longest edge left on a broken face, `amp` how far they move, `big`..`small` the noise's wavelengths.
 */
export function roughen(positions: Float32Array, normals: Float32Array, uvs: Float32Array, indices: Uint32Array, outer: number, len: number, amp: number, big: number, small: number, seed: number): RoughOut;

/**
 * the module's memory, for the arrays `spans` points at
 */
export function wasm_memory(): any;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_buildingmesher_free: (a: number, b: number) => void;
    readonly __wbg_crackpatternout_free: (a: number, b: number) => void;
    readonly __wbg_extruder_free: (a: number, b: number) => void;
    readonly __wbg_groundbed_free: (a: number, b: number) => void;
    readonly __wbg_groundmesh_free: (a: number, b: number) => void;
    readonly __wbg_groundterrain_free: (a: number, b: number) => void;
    readonly __wbg_roughout_free: (a: number, b: number) => void;
    readonly __wbg_walls_free: (a: number, b: number) => void;
    readonly buildingmesher_add: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number) => void;
    readonly buildingmesher_clear: (a: number) => void;
    readonly buildingmesher_colors: (a: number) => [number, number];
    readonly buildingmesher_counts: (a: number) => [number, number];
    readonly buildingmesher_index_count: (a: number) => number;
    readonly buildingmesher_indices: (a: number) => [number, number];
    readonly buildingmesher_new: () => number;
    readonly buildingmesher_positions: (a: number) => [number, number];
    readonly buildingmesher_set_parts_mode: (a: number, b: number) => void;
    readonly buildingmesher_styles: (a: number) => [number, number];
    readonly buildingmesher_tank_decks: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number) => [number, number];
    readonly buildingmesher_uvs: (a: number) => [number, number];
    readonly buildingmesher_vertex_count: (a: number) => number;
    readonly buildingmesher_walls: (a: number) => [number, number];
    readonly crack_pattern: (a: number, b: number) => number;
    readonly crackpatternout_boundary: (a: number) => [number, number];
    readonly crackpatternout_crack_at: (a: number) => [number, number];
    readonly crackpatternout_crack_half: (a: number) => [number, number];
    readonly crackpatternout_crack_pts: (a: number) => [number, number];
    readonly crackpatternout_freed_dims: (a: number) => [number, number];
    readonly crackpatternout_freed_mask: (a: number) => [number, number];
    readonly crackpatternout_hole_at: (a: number) => [number, number];
    readonly crackpatternout_hole_pts: (a: number) => [number, number];
    readonly crackpatternout_piece_at: (a: number) => [number, number];
    readonly crackpatternout_piece_info: (a: number) => [number, number];
    readonly crackpatternout_piece_pts: (a: number) => [number, number];
    readonly extruder_extrude: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number) => number;
    readonly extruder_index_count: (a: number) => number;
    readonly extruder_indices: (a: number) => [number, number];
    readonly extruder_new: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number, p: number) => number;
    readonly extruder_positions: (a: number) => [number, number];
    readonly extruder_uvs: (a: number) => [number, number];
    readonly groundbed_at: (a: number, b: number, c: number) => number;
    readonly groundbed_corner: (a: number, b: number, c: number) => number;
    readonly groundbed_count: (a: number) => number;
    readonly groundbed_has: (a: number, b: number, c: number) => number;
    readonly groundbed_new: (a: number, b: number, c: number, d: number) => number;
    readonly groundbed_set: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly groundbed_tile: (a: number, b: number, c: number) => [number, number];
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
    readonly point_along: (a: number, b: number, c: number) => [number, number];
    readonly roughen: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number) => number;
    readonly roughout_indices: (a: number) => [number, number];
    readonly roughout_normals: (a: number) => [number, number];
    readonly roughout_outer: (a: number) => number;
    readonly roughout_positions: (a: number) => [number, number];
    readonly roughout_uvs: (a: number) => [number, number];
    readonly walls_barrier_prims: (a: number) => [number, number];
    readonly walls_begin: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => void;
    readonly walls_build: (a: number, b: any, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number) => void;
    readonly walls_count: (a: number) => number;
    readonly walls_fill: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly walls_forecourt_at: (a: number, b: number, c: number) => number;
    readonly walls_forecourts: (a: number, b: number, c: number) => void;
    readonly walls_gates: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number];
    readonly walls_leave_open: (a: number, b: number, c: number, d: number) => void;
    readonly walls_load: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number) => void;
    readonly walls_near: (a: number, b: number, c: number, d: number) => number;
    readonly walls_near_colour: (a: number) => number;
    readonly walls_near_dir: (a: number) => number;
    readonly walls_near_x: (a: number) => number;
    readonly walls_near_y: (a: number) => number;
    readonly walls_new: () => number;
    readonly walls_pieces: (a: number) => number;
    readonly walls_pieces_col: (a: number, b: number) => [number, number];
    readonly walls_pieces_f: (a: number, b: number, c: number) => [number, number];
    readonly walls_pieces_serial: (a: number, b: number) => number;
    readonly walls_pieces_u: (a: number, b: number, c: number) => [number, number];
    readonly walls_pieces_what: (a: number, b: number) => number;
    readonly walls_solid_i: (a: number, b: number) => [number, number];
    readonly walls_solid_m: (a: number, b: number) => [number, number];
    readonly walls_solid_v: (a: number, b: number) => [number, number];
    readonly walls_solids: (a: number) => number;
    readonly walls_spans: (a: number) => [number, number];
    readonly walls_stand_off: (a: number) => void;
    readonly walls_stand_on: (a: number, b: number) => void;
    readonly wasm_memory: () => any;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_externrefs: WebAssembly.Table;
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
