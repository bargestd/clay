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
    /**
     * the gates' piers and, without the models (`kit`: Quality.gates), their leaves, eighteen numbers a gate: x, y, its
     * direction along the wall (x, y), the way across its opening (x, y), width, height, its paint and its piers'
     * colour, whether it has piers, lamps, its seed, the side of a door beside it, then its piers' places in `piers`
     * (first, count), and for the door's leaf its width and place; answers the ground at each
     */
    gates(recs: Float64Array, piers: Float64Array, kit: boolean): Float64Array;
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
    readonly walls_gates: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number];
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
