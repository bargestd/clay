/* tslint:disable */
/* eslint-disable */

export class BalconyLayout {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * IDX floats a balcony: centre x, y, height, radius, then (start, count) in each list
     */
    index(): Float32Array;
    /**
     * list `k`'s records (REC floats each)
     */
    list(k: number): Float32Array;
    constructor();
    /**
     * lays out the balconies in `specs` (SPEC floats each); returns how many
     */
    run(specs: Float32Array): number;
}

export class BalconySelect {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * a chunk's parts (replacing what the key had)
     */
    add(key: number, l0: Float32Array, l1: Float32Array, l2: Float32Array, l3: Float32Array, l4: Float32Array, l5: Float32Array, l6: Float32Array, index: Float32Array): void;
    balconies(): number;
    count(k: number): number;
    /**
     * the balconies held within `r` of (x, y): each its centre, height, radius, distance, its first record (x, y,
     * heading, length, depth) and its count in every list (the look tool: tools/looks/balconies.mjs)
     */
    near(x: number, y: number, r: number): Float32Array;
    constructor();
    out_len(): number;
    out_ptr(): number;
    remove(key: number): void;
    /**
     * Choose and copy. Returns false (and copies nothing) when a mesh would need more than its cap: `count(k)` then
     * says how many, for the page to grow its buffers and ask again.
     */
    select(p: Float32Array): boolean;
    /**
     * the records each mesh's region holds: the page's buffers are this size
     */
    set_caps(caps: Uint32Array): void;
}

export class BinSites {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * a job starts: the chunk's centre and size (m)
     */
    begin(ox: number, oy: number, size: number): void;
    /**
     *
     *     * A building of the chunk, as the building-detail job plans it: its pack index, kind, context and seed; its
     *     * outline (x, y corners), the index of its front edge (the pack's; 255 none), its door's and its yard tanks'
     *     * spots (NaN: none). A house may get a bin in its yard; a shop a drum at its front; a market a skip.
     *
     *
     *     * The chunk's buildings, one call: `meta` four a building (pack index, kind, context, seed), `front` its front edge
     *     * (255 none), `spots` four (door x, y, yard tanks x, y: NaN none), `lens` its outline's corners, `rings` the
     *     * outlines' x, y run on one after another. Then `finish`.
     *
     */
    buildings(y: Yard, meta: Uint32Array, front: Uint8Array, spots: Float32Array, lens: Uint16Array, rings: Float32Array): void;
    /**
     * the gates' bins and the junctions' skips, once the chunk's buildings are in; the records in `take`
     */
    finish(y: Yard): void;
    /**
     * the chunk's own gates (every width): their points quantised from (cx, cy), headings (256 a turn: the street on
     *     *  the left), widths (dm)
     */
    gates(gq: Int16Array, head: Uint8Array, w: Uint8Array, cx: number, cy: number, q: number): void;
    /**
     * the road pack's lines of a chunk (quantised from (cx, cy)): the carriageways' centre lines' (kind 40) ends
     */
    lines(kind: Uint8Array, len: Uint16Array, first: Uint32Array, verts: Int32Array, v_lo: number, cx: number, cy: number, q: number): void;
    /**
     * after `finish`: the skips placed, each with the strips before and behind it its litter could lie on. How many (0:
     *     *  nothing more to ask; a chunk has one or two, most none)
     */
    litter_begin(): number;
    /**
     * each skip told where its litter lies (its variant's bits 10-11: 0 before it, 1 behind it, 2 nowhere, and then no
     *     *  roaches either, bit 14: wasm/accra-bins)
     */
    litter_end(): void;
    /**
     * the road pack's lines of a chunk near (quantised from (cx, cy)): its kerbs, drains, ditches, crossings and
     *     *  barriers; `w` their widths (dm)
     */
    litter_lines(kind: Uint8Array, len: Uint16Array, first: Uint32Array, w: Uint8Array, verts: Int32Array, v_lo: number, cx: number, cy: number, q: number): void;
    /**
     * the compound walls of a chunk near
     */
    litter_walls(len: Uint16Array, first: Uint32Array, verts: Int32Array, v_lo: number, cx: number, cy: number, q: number): void;
    constructor();
    /**
     * the yard plants of the chunk's buildings, as the preset deals them (src/gen/yardPlants.ts, the yard-plants
     *     *  session's): `taken` x, y from the chunk centre (cx, cy) and radius, a circle each (yardTaken); `gardens` x, y from
     *     *  the centre, half long, half short, heading in 256ths of a turn clockwise from north, kind, 0 (yardGardens). No
     *     *  bin is put on them (a gate bin grew through a bougainvillea in the first look)
     */
    plants(taken: Float32Array, gardens: Float32Array, cx: number, cy: number): void;
    /**
     * the road pack's surfaces of a chunk (as Yard::roads takes them, with their kinds: src/data/pack.ts rsKind)
     */
    surfaces(kind: Uint8Array, ring_first: Uint32Array, rings: Uint16Array, ring_vert: Uint32Array, ring_len: Uint16Array, verts: Int32Array, r_lo: number, v_lo: number, cx: number, cy: number, q: number): void;
    /**
     * the records placed: type, x, y, heading (clockwise from north), variant, half sizes along and out
     */
    take(): Float32Array;
}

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
    /**
     * Per vertex the openings' tag (roof.rs Mesh::open).
     */
    opens(): Uint8Array;
    /**
     * Low and Medium (src/gen/plainThatch.ts): the shells made so far with the plain shells' texture coordinates
     * (src/gen/buildings.ts) in place of the kernel's, for the houses with thatch there (thatch_shell.rs)
     */
    plain_uvs(): void;
    positions(): Float32Array;
    /**
     * The parts pass (Quality.roofParts, roof.rs roofparts): with `on`, `add` emits each pitched roof's parts (caps,
     * flashing, fascia, gutters, downpipes) in place of its shell. Then `params[11]` holds the parts' bits, the wall
     * colour the fascia's and `params[6]` the lowest ground under the house (the downpipes' feet).
     * The loggias of the next `add`'s buildings (src/gen/balconies.ts balconyCuts): 7 floats a hole, the building's
     * index in the input, its outer-ring edge, u0 and u1 along the edge (m), y0 and y1 (absolute), the recess's depth.
     * They stay until set again (an empty array clears them); the parts pass ignores them.
     */
    set_cuts(cuts: Float32Array): void;
    /**
     * The openings' tag every vertex of the next `add` carries (roof.rs Mesh::open): `tag` the chunk's ci & 15 |
     * (cj & 15) << 4, `base` the index the first building of the input takes in the chunk's openings records
     * (src/gen/openings.ts). A building whose index is 4096 or more gets no record (its vertices say none).
     */
    set_open_tag(tag: number, base: number): void;
    set_parts_mode(on: boolean): void;
    straw_bounds(): Float32Array;
    straw_colors(): Uint8Array;
    /**
     * The thatch roofs' straw of a parts pass (roof.rs thatch): how many indices it has (0: no house has it), and its
     * buffers in the hand-built models' layout, in plan relative to the last `add`'s (ox, oy).
     */
    straw_count(): number;
    straw_indices(): Uint32Array;
    straw_normals(): Float32Array;
    /**
     * where its plan is from (local metres), and its bounds about there (three.js axes: the least, then the most)
     */
    straw_origin(): Float64Array;
    straw_pbr(): Uint8Array;
    straw_positions(): Float32Array;
    straw_uvs(): Float32Array;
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
 * a chunk's buildings as solids: one a worker, its buffers kept
 */
export class ChunkSolids {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * the next chunk, its middle here; `file`: its open buildings (empty: it has none). How many (-1: not such a file)
     */
    begin(x: number, y: number, file: Uint8Array): number;
    /**
     * The chunk's buildings: a number each of `kind` (the pack's type), `h` and `minh` (dm), `rings` and `skip` (1: left
     * out), the rings' lengths and their corners (`quant` metres from the chunk's middle, as they stand now); `edits`: the
     * ones the editor changed (EDIT)
     */
    buildings(g: GroundTerrain, quant: number, kind: Uint8Array, h: Uint16Array, minh: Uint16Array, rings: Uint8Array, len: Uint16Array, verts: Int32Array, skip: Uint8Array, edits: Float64Array): void;
    /**
     * everything as pieces (roads/collide.rs Out): where the pieces' rows, the corners and the indices lie, each with how
     * many numbers
     */
    finish(): number;
    constructor();
    /**
     * The fuel stations whose canopies stand in the chunk (src/fuel/row.ts)
     */
    stations(g: GroundTerrain, rows: Float64Array): void;
}

/**
 * a whole mesh of it, staged and made: one a worker
 */
export class ConcKernel {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * The mesh from what was staged, its least corner here: where the places, colours, looks, heights, metres and indices
     * lie, each with how many
     */
    finish(x0: number, y0: number, z0: number): number;
    constructor();
    /**
     * room for `nv` vertices and `nf` faces: where the places, colours, three parts of the look, heights and faces go
     */
    room(nv: number, nf: number): number;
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
     * the beaches' beds under the surf (src/render/water/beach.ts beachRow); empty: none
     */
    beach(row: Float64Array): void;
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

export class Landmark {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    /**
     * Where everything lies in this module's memory: the ground's level, the triangles drawn; ten numbers for the
     * opaque, the glass and the clear mesh (vertices; where the positions, normals, texture coordinates, colours and
     * `extra` begin; the bounding sphere), all 0 where there is none; and sixteen a shape (the ten, its copies, where
     * their matrices begin, the sphere round them all)
     */
    info(): Float64Array;
    /**
     * The model's lamps' light worked into it (`rows`: LAMP floats each, in the scene; `off`: how far from true it may be
     * between two corners, of 1): its opaque mesh has more triangles after, so `info` is read after this.
     */
    lamps(rows: Float32Array, off: number): void;
    /**
     * the model on level ground at `h`
     */
    static level(bin: Uint8Array, objs: Float64Array, prims: Int32Array, shapes: Int32Array, mid: Uint8Array, at: Float64Array, h: number): Landmark;
    /**
     * the model on the terrain. `bin`: the file's binary part; `mid`: a byte a ground group, 1 for one that stands on the
     * mean ground under it; `at`: the anchor (east, north), where its ground level is taken (from the anchor), the metres
     * of a course of thatch
     */
    static on(bin: Uint8Array, objs: Float64Array, prims: Int32Array, shapes: Int32Array, mid: Uint8Array, at: Float64Array, t: GroundTerrain): Landmark;
}

/**
 * A bar's fittings as one mesh for the GPU: positions as four 16-bit whole numbers (the fourth unused), normals as four
 * signed bytes, texture coordinates as two half floats, aCol and aPbr. A position times `step` is metres from
 * (`x`, the model's ground, `z`), the bar's middle in the model's own frame.
 *
 * aPbr's third byte is free: no hand-built model says how shaded a corner is (`_o`), so it is 255 in all of them. It is
 * kept for the light of the bar's own lamps on the vertex at night, the wrong way round (255 none), so that a mesh
 * nothing was worked out for looks as it did. The lists stay here until the page's side has copied them: a pass over
 * `pos`, `nrm` and `pbr` after `read` needs no second reading.
 */
export class NearKit {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    col_ptr(): number;
    /**
     * how many of the indices are what shows from afar: the first
     */
    far(): number;
    idx_ptr(): number;
    indices(): number;
    nrm_ptr(): number;
    pbr_ptr(): number;
    pos_ptr(): number;
    /**
     * a bar's file (unzipped) read and set out; nothing where it is not one
     */
    static read(file: Uint8Array): NearKit | undefined;
    /**
     * two bytes an index, or four
     */
    short(): boolean;
    step(): number;
    uv_ptr(): number;
    verts(): number;
    x(): number;
    z(): number;
}

/**
 * one a worker, its buffers kept
 */
export class PlainShells {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * a chunk's mesh, its middle here; `near`: its open buildings' and stations' near one
     */
    begin(x: number, y: number, near: boolean): void;
    /**
     * the box round it: east, up, south, the least and the most
     */
    bounds(): Float32Array;
    /**
     * The chunk's buildings: the pack's columns (solids.rs `buildings` has the first), `mark` (SKIP and the others),
     * `opens` the chunk's open buildings (ROW), `edits` as solids.rs has them; for a near mesh the chunk's solids file and
     * its triangles' colours (RGB565 each). -1: a file that is not one
     */
    buildings(g: GroundTerrain, quant: number, kind: Uint8Array, h: Uint16Array, minh: Uint16Array, rings: Uint8Array, len: Uint16Array, verts: Int32Array, flags: Uint8Array, key: Uint32Array, roof: Uint8Array, col: Uint16Array, rcol: Uint16Array, mark: Uint8Array, opens: Float64Array, edits: Float64Array, file: Uint8Array, paint: Uint16Array): number;
    /**
     * Where the mesh lies: the positions, the facade numbers, the colours (three bytes a corner, four in a near mesh) and
     * the indices, each with how many numbers; whether those are 16 bits; how many of them are the open buildings' blocks;
     * how many buildings; and a near mesh's boxes, four numbers a corner
     */
    finish(): number;
    /**
     * the buildings whose blocks come first, by their numbers in the slice
     */
    heads(): Uint32Array;
    /**
     * `counts`: how many colours each list has, `colours`: theirs one after another; `lut`: the 32 levels of a tagged
     * colour's red and blue, then the 64 of its green
     */
    constructor(colours: Uint8Array, counts: Uint8Array, lut: Uint8Array);
    /**
     * The fuel stations whose canopies stand in the chunk (a near mesh's), from their rows (src/fuel/row.ts)
     */
    stations(g: GroundTerrain, rows: Float64Array): void;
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
 * a road chunk's collision as it is made: one a worker
 */
export class RoadCollide {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * the next chunk, its middle here
     */
    begin(x: number, y: number): void;
    /**
     * the ground cut across the cuttings' edges and over the open drains (staged doubles: `no` numbers of openings, each
     * how many corners and their x, y; `nt` of what is in them, nine a triangle), and laid again where it is sculpted
     */
    cuts(g: GroundMesh, no: number, nt: number): void;
    /**
     * everything as pieces (Out): where the pieces' rows, the corners and the indices lie, and the cells cut (a cell's row,
     * column and which triangles, ((row << 8 | column) << 2 | which)); each with how many numbers
     */
    finish(): number;
    /**
     * A staged hand-built model's collision (`np` floats of places then as many of normals; a colour of four bytes a
     * corner), the triangles whose middles lie in this chunk: the ones painted green (a deck, a ramp, a walkway) or,
     * unpainted, facing up are driven on, the ones painted red or not facing up are solid (piers, parapets, walls)
     */
    model(np: number): void;
    constructor();
    /**
     * the triangles of a staged drawn mesh (`np` floats of places, three.js axes, and `ni` indices) that rise `rise` over
     * the ground drawn under them (the heightfield's triangles: what lies on it already collides as the heightfield)
     */
    raised(g: GroundMesh, np: number, ni: number, rise: number): void;
    /**
     * room for `nf` floats, `ni` whole numbers, `nd` doubles and `nb` bytes: where each lies, in that order
     */
    room(nf: number, ni: number, nd: number, nb: number): number;
}

export class RoadKernel {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * along `n` staged points: a guardrail (0) or a median barrier (1), broken either side of a railway crossing's track, as
     * the drains are (the train runs through), or a slab over a drain `hw` either side (2)
     */
    along(g: GroundMesh, n: number, what: number, hw: number): void;
    /**
     * list `slot` of surfaces: `n` staged, each its number then its rings
     */
    areas(slot: number, n: number): void;
    /**
     * an arrow from the first of `n` staged points to the last
     */
    arrow(g: GroundMesh, n: number, hw: number, kind: number, fade: number, size: number, base: number, keep: boolean): number;
    /**
     * The chunk's carriageways' centre lines, which the road shader draws its wear by: metres along the way (running on
     * across chunk borders), offset from the centre line (left of travel positive) and the half width, with the lanes,
     * traffic level, wear and seed as the colour. `n` staged: points, half width, the colour (3), metres along at the first
     * point, then the points. A look set on the road, or on a stretch of it, takes the line in parts, each in its look; the
     * rank stays, so the road still runs through its junctions as it did. `rows`, four a look: its traffic, wear, seed (no
     * number: the road's own) and dust as the fourth road coordinate carries it (0: the city's)
     */
    axes(n: number, looks: RoadLooks, rows: Float64Array): void;
    /**
     * The ground laid flat under `n` staged rings (each a surface's) in the chunk of the bounds given, whose corner is the
     * terrain's mesh corner (i0, j0), and level with the rails at the sunk crossings; where its tile lies (none: it is as it
     * is)
     */
    bed(g: GroundTerrain, n: number, i0: number, j0: number, x0: number, y0: number, x1: number, y1: number): number;
    /**
     * the railway's bridges, banks and ballast (rail.rs; `n` staged records) ...
     */
    beds(g: GroundMesh, n: number, base: number): number;
    /**
     * a chunk: its bounds, and whether its block is sculpted; nothing else reaching it yet
     */
    begin(x0: number, y0: number, x1: number, y1: number, fine: boolean): void;
    /**
     * the staged rings cut to the chunk, in their place; whether anything is left of them
     */
    clip(): boolean;
    /**
     * the level crossings from now on (none: they are off)
     */
    crossings(x: RailCrossings): void;
    /**
     * which of the chunk's neighbours the crossings' tables laid in it reach into (xing.rs `reach`), and 16 where it lays
     * any
     */
    crossings_here(): number;
    /**
     * `n` staged areas (rings each) that cut the city's surfaces away, and after the first `before` of them what the level
     * crossings cut (`rails`: 1 their tables, 2 the sidewalks' strips of track); whether any is near
     */
    cut(n: number, before: number, rails: number): boolean;
    /**
     * the chunk's elevated roads (decks.rs; `n` staged records, the chunk's centre, the pack's quantum): where three
     * batches lie, the decks, those over an open drain, and their paint
     */
    decks(g: GroundMesh, n: number, ox: number, oy: number, q: number, replaced: boolean, all: boolean, solid: number, up: number, paint: number, keep: boolean): number;
    /**
     * `flags`: 1 the concrete library, 2 covered drains' traced tops, 4 road wear, 8 the drains as collision
     */
    detail(flags: number, solid: number, mask: number, conc: number, cover: number): void;
    /**
     * A city drain along `n` staged points: open (kind 0), covered (1, `cover` the editor's kind a stretch) or a ditch (2),
     * stopped either side of a railway crossing (a culvert carries it under the track)
     */
    drain(g: GroundMesh, n: number, hw: number, k: number, kind: number, cover: Uint8Array): void;
    /**
     * the floor of an open drain under (x, y) (NaN: none), on the ground as a chunk's roads lie on it ...
     */
    drain_floor(g: GroundMesh, x: number, y: number, fine: boolean, high: boolean): number;
    /**
     * ... or as it is, where a chunk has none
     */
    drain_floor_bare(g: GroundTerrain, x: number, y: number): number;
    /**
     * the open drains from now on (drains.rs)
     */
    drains(rows: Float64Array): void;
    /**
     * A road drain made in the editor of the city's, merged or broken apart (`gaps`): its part in the chunk, built as the
     * city's are, capped only at its own ends; slabs each by the chunk its start is in
     */
    drawn_drain(g: GroundMesh, n: number, gaps: Uint32Array, hw: number, k: number, kind: number, cover: Uint8Array): void;
    /**
     * a kerb drawn or made in the editor along `n` staged points, in parts where it has `gaps`: its part in the chunk
     */
    drawn_kerb(g: GroundMesh, n: number, gaps: Uint32Array, paint: number, nodes: Uint32Array): void;
    /**
     * a line of paint drawn in the editor along `n` staged points (in parts where it has `gaps`): its part in the chunk
     */
    drawn_paint(g: GroundMesh, n: number, gaps: Uint32Array, hw: number, kind: number, fade: number, size: number, seed: number, base: number, keep: boolean): number;
    /**
     * A speed ramp on a road drawn in the editor (src/workers/drawnRoads.ts), across it at (x, y), where it runs (tx, ty):
     * the paved table in the look given, on the road's top (`lift` over the ground), from edge to edge (`half` m either
     * side), or in two where a raised median parts it (`median` m either side: 0 none); where its batch lies. The answer:
     * how far it reaches along and across, then its signs, `edge` m from its middle to the road's edge (x, y, the ground,
     * head each; `ramps`: where the road's are)
     */
    drawn_ramp(g: GroundTerrain, lift: number, x: number, y: number, tx: number, ty: number, look: Float64Array, half: number, median: number, edge: number, seed: number, near: Float64Array): number;
    /**
     * the dropped kerbs (drops.ts rows)
     */
    drops(rows: Float64Array): void;
    /**
     * dust on the edges of the staged surface, number `k` of list 0; `spill`: not where a surface of list 1 lies beside it
     */
    dust(g: GroundMesh, k: number, earth: number, spill: boolean, looks: RoadLooks, rows: Float64Array, base: number, keep: boolean): number;
    /**
     * The real edges of the carriageways in list 0, for the dust that gathers against them: not the chunk's borders, not
     * seams with another road's surface, not an edge a reshaped kerb has left (`n` staged fills); then the reshaped
     * kerbs' new lines (`more`: x0, y0, x1, y1 each)
     */
    edges(n: number, more: Float64Array): void;
    /**
     * the planes a look set on a road ends at (RoadLooks.ends)
     */
    ends(e: Float64Array): void;
    /**
     * the side faces of a raised surface `lift` m up (the staged rings), from under the ground to its top, the top lowered
     * where a dropped kerb lowers the surface. With `cut`, the city's: only outside the surfaces drawn over it, and along
     * the edges of those cutting through it
     */
    faces(g: GroundMesh, lift: number, cut: boolean): void;
    /**
     * what the staged kerbs reshaped in the editor lay beside them (fills.rs), into the answer: how many numbers
     */
    fills(x0: number, y0: number, x1: number, y1: number): number;
    /**
     * The street furniture and the cables as staged (furn.rs `lay`), in the chunk about (ox, oy): where two batches lie, the
     * speed ramps and their paint, then the records, the cables and their cells, each a place and a length
     */
    furnish(g: GroundMesh, ox: number, oy: number, q: number, seed: number, solid: number, paint: number, keep: boolean): number;
    /**
     * grates along a kerb or covers along a centre line of `n` staged points, each part between its `gaps` on its own (the
     * medians are list 2)
     */
    grates(g: GroundMesh, n: number, gaps: Uint32Array, kerb: boolean, own: boolean, hl: number, hw: number, looks: RoadLooks, rows: Float64Array, base: number, keep: boolean): number;
    /**
     * A hatched area, its outline `n` staged points: its part in the chunk draped on the ground, u along the whole area's
     * main axis and w across it, metres about its middle (so each chunk's part carries on the stripes of the next), and an
     * edge line round it, 0.15 m wide. `seed` below 0: the edge's by its place
     */
    hatch(g: GroundMesh, n: number, fade: number, seed: number, size: number, edge: number, base: number, keep: boolean): number;
    /**
     * A city kerb along `n` staged points in `paint` (`set`: the editor's, over any look's), drain holes at `nodes`. Along a
     * road whose look was set, or a stretch of it: in parts, each in its side's paint and section, capped where the section
     * changes. `rows`, two a side of a look: its section, its paint (no number: the kerb's own)
     */
    kerb(g: GroundMesh, n: number, paint: number, set: boolean, nodes: Uint32Array, looks: RoadLooks, rows: Float64Array): void;
    /**
     * the paint a city kerb has of its own (its line as the pack has it: `n` staged points): bare 0, yellow 1, white 2.
     * About one kerb line in five is painted in 1 m blocks (roundabouts, medians and junctions in the reference pass), and
     * those the pack says (`always`), from 12 m long
     */
    kerb_paint(n: number, always: boolean): number;
    /**
     * the staged rings as a surface in one colour, or a worn carriageway (AXES)
     */
    lay(g: GroundMesh, layer: number, lift: number, r: number, gr: number, b: number, flags: number, base: number): number;
    /**
     * the tables of the level crossings whose middle is in the chunk, each laid whole (it may reach a few metres into the
     * next)
     */
    lay_crossings(g: GroundMesh, base: number): number;
    /**
     * ... piece by piece in the looks of the roads it lies along (surf.rs Paint::Looks), else as its place has it, along
     * its edges or (`main`) its main axis
     */
    lay_looks(g: GroundMesh, looks: RoadLooks, mode: number, rows: Float64Array, layer: number, lift: number, main: boolean, flags: number, base: number): number;
    /**
     * ... in block paving: its design (a pattern that is no number: the one its place has), laid along its edges (`angle` no
     * number), along its main axis (infinite) or at an angle
     */
    lay_paved(g: GroundMesh, lift: number, pattern: number, scheme: number, tone: number, angle: number, flags: number, base: number): number;
    /**
     * the concrete's look from here on (src/surface/look.ts packConcrete)
     */
    look(b: Uint8Array): void;
    /**
     * Where what was made lies: the solid's and the mask's spans as `batch` has them (14 each), the concrete's (its places,
     * colours, three parts of the look, heights and faces, each with its length, its bounds' place, its vertices), the
     * covers' (places, where on it, params, indices, bounds, vertices), the pits' openings and insides
     */
    made(): number;
    constructor();
    no_crossings(): void;
    /**
     * whether (x, y) is on one of them (but number `but`)
     */
    on_area(slot: number, x: number, y: number, but: number): boolean;
    open_rails(n: number): number;
    /**
     * how many numbers the last answer has
     */
    out_len(): number;
    out_ptr(): number;
    /**
     * whether any of `n` staged points is within `r` m of an open drain's opening
     */
    over_drain(n: number, r: number): boolean;
    /**
     * A line of the city's paint along `n` staged points: off the speed ramps, and in the looks set on its road. `seed`: the
     * line's, for how worn it is, from freshly repainted to almost gone; `across`: a stop line or a zebra, whole in its
     * road's look. `rows`, three a look: its paint's fade (no number: the line's own), whether it has ruts, whether its
     * centre lines are its class's (yellow: `centre`)
     */
    paint(g: GroundMesh, n: number, hw: number, kind: number, seed: number, across: boolean, centre: boolean, looks: RoadLooks, rows: Float64Array, base: number, keep: boolean): number;
    /**
     * the city's railways opened from now on at these places (middle x, y and half the way across), and `n` staged lines on the ground opened at them: how many they are then
     */
    rail_cuts(rows: Float64Array): void;
    /**
     * the speed ramps' looks from now on (src/workers/protocol.ts GenRamps: x, y, high, top, slope, across each)
     */
    ramp_looks(f: Float32Array): void;
    /**
     * The speed ramps near the chunk, which the lines along the road stop at (laid at the road's level, they showed through
     * the table; a stop line or a zebra on one is painted on it): `n` staged, each its kind, east, north, heading, and its
     * road's width
     */
    ramps_near(n: number): void;
    /**
     * a ribbon of paint along `n` staged points
     */
    ribbon(g: GroundMesh, n: number, hw: number, kind: number, fade: number, size: number, seed: number, along0: number, base: number, keep: boolean): number;
    /**
     * room for `n` numbers to be staged; where
     */
    room(n: number): number;
    /**
     * patches, holes, stains or puddles over the staged surface
     */
    scatter(g: GroundMesh, density: number, seed: number, fresh: boolean, puddles: boolean, looks: RoadLooks, rows: Float64Array, base: number, keep: boolean): number;
    /**
     * the ballast shaped from now on, or as it was (Quality.ballast)
     */
    shape_ballast(on: boolean): void;
    /**
     * ... and its plain sleepers and rails
     */
    sleepers(g: GroundMesh, n: number, base: number): number;
    /**
     * the oil on the forecourts of these fuel stations (src/fuel/row.ts), as far as this chunk goes
     */
    stains(g: GroundMesh, rows: Float64Array, base: number, keep: boolean): number;
    /**
     * the wires of the city's pole looks (furn.rs): for each of the three how many, then across, over the foot, sag each
     */
    wires(a: Float64Array): void;
    /**
     * the placed structures' zones from now on (decks.rs Zones)
     */
    zones(rows: Float64Array): void;
}

export class RoadLooks {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * the look at a point: twice its number, and 1 when right of its line; -1 none
     */
    at(x: number, y: number, mode: number): number;
    /**
     * the ends of the looks' lines in the box: x, y, the way along the line there, how far across it reaches, each
     */
    ends(x0: number, y0: number, x1: number, y1: number): Float64Array;
    /**
     * whether any look lies near the box
     */
    near(x0: number, y0: number, x1: number, y1: number): boolean;
    /**
     * `lines`: every look's line, x, y a point; `starts`: where each begins (points), and the end; `hw`: half widths
     */
    constructor(lines: Float64Array, starts: Uint32Array, hw: Float64Array);
    /**
     * a line as runs of one look each: from and to (metres along it) and the look as `at` gives it; empty: none of it
     *     *  has one
     */
    runs(pts: Float64Array, mode: number): Float64Array;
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

/**
 * one a worker
 */
export class StationFaces {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * The stations of `rows` (src/fuel/row.ts) about the chunk's middle: three lists' spans, the large parts, the small, the glass
     */
    lay(g: GroundTerrain, rows: Float64Array, x: number, y: number): number;
    constructor();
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

export class Yard {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * a chunk's gathering starts: its centre (world m) and a chunk's size; what was gathered and placed goes
     */
    begin(ox: number, oy: number, size: number): void;
    /**
     * a placed thing's outline (x, y corners of a closed ring) in the way of what is placed after it
     */
    block(ring: Float32Array): void;
    /**
     * the gathered lines into the grid (over the chunk and a margin), and each gate given its building
     */
    build(): void;
    /**
     *
     *     * Where building `b`'s carport stands, if anywhere: `widths` to try in turn (m: a double's then a single's, or
     *     * one), its depth `d_min` to `d_max`, its yard tanks' spot (`tank_x` NaN: none), its front door's (`door_x` NaN: not
     *     * known; the wall nearest its gate is taken for its front). `posts_out`: the model's posts stand on its +x side
     *     * (a single cantilever's, a single fabric shade's), to be turned away from the house. Its depth (0: none); its
     *     * front's middle, width and heading in `fit_*`; its outline placed (what comes after keeps clear of it).
     *     *
     *     * Kobina, 12 Dec 2026: "carport are usually by the right or left wall of a house. orthogonal to the entrance". So:
     *     * along one of the house's side walls (those at right angles to the wall its door is in), half a metre out from
     *     * it (its eaves), its open end to the front, from about the front corner backwards; a car's run of free ground in
     *     * front of it; only for a house with a vehicle gate; the side nearer the gate first.
     *
     */
    carport(b: number, widths: Float32Array, d_min: number, d_max: number, tank_x: number, tank_y: number, door_x: number, door_y: number, posts_out: boolean): number;
    /**
     * what the job placed goes (a new job on the same chunk)
     */
    clear_placed(): void;
    /**
     * the last carport's heading: its gate's line (radians from east; its depth to the right of it)
     */
    fit_head(): number;
    /**
     * the last carport's width (m)
     */
    fit_w(): number;
    fit_x(): number;
    fit_y(): number;
    /**
     * a walls chunk's gates: their points (quantised from (cx, cy)), headings (256 a turn: the street on the left)
     *     *  and widths (dm); those a car goes through
     */
    gates(gq: Int16Array, head: Uint8Array, w: Uint8Array, cx: number, cy: number, q: number): void;
    constructor();
    /**
     *
     *     * A pack slice's buildings' outlines (their first rings): `ring_first` the buildings' first rings, `ring_vert` and
     *     * `ring_len` the rings from ring `r_lo`, `verts` the vertices from vertex `v_lo`, quantised from (cx, cy); building
     *     * indices from `b0`. A neighbour's (`own` false) only within reach of the chunk.
     *
     */
    outlines(ring_first: Uint32Array, ring_vert: Uint32Array, ring_len: Uint16Array, verts: Int32Array, r_lo: number, v_lo: number, b0: number, cx: number, cy: number, q: number, own: boolean): void;
    /**
     *
     *     * Whether a closed ring (x, y corners) overlaps anything placed (a carport's outline): an edge of one crossing an
     *     * edge of the other, or a corner of one inside the other. For what stands over the ground beside a house (a first
     *     * floor's balcony comes down to a carport's roof).
     *
     */
    placed_hits(ring: Float32Array): boolean;
    /**
     * a plants chunk's plants (quantised in `vq` steps over a chunk of `size`, centred on (cx, cy)): those over 2 m
     */
    plants(x: Uint16Array, y: Uint16Array, a: Uint8Array, b: Uint8Array, cx: number, cy: number, size: number, vq: number): void;
    /**
     * the plants gathered into their grid
     */
    plants_done(): void;
    ready(): boolean;
    /**
     *
     *     * A pack slice's road surfaces (carriageways, raised sidewalks, shoulders: no carport stands on them; look check r4,
     *     * 12 Dec 2026, carports on the pavement in front of houses with no wall on their street side): `ring_first` and
     *     * `rings` the surfaces' first ring and count, `ring_vert` and `ring_len` the rings from ring `r_lo`, `verts` the
     *     * vertices from vertex `v_lo`, quantised from (cx, cy). Their edges go in as obstacles (owner -2).
     *
     */
    roads(ring_first: Uint32Array, rings: Uint16Array, ring_vert: Uint32Array, ring_len: Uint16Array, verts: Int32Array, r_lo: number, v_lo: number, cx: number, cy: number, q: number): void;
    /**
     *
     *     * How far out (m) from the line at (ax, ay) along (ux, uy), between u0 and u1 along it, the ground is free, up to
     *     * `reach`; outward is to the right of (ux, uy). `own` a building whose outline is not in the way (-9: none).
     *
     */
    room(ax: number, ay: number, ux: number, uy: number, u0: number, u1: number, reach: number, own: number): number;
    /**
     * the selling points standing in the chunk, eight floats each (four corners, x and y): no porch, carport, bin or shop's
     *     *  goods where one stands (19 Dec 2026, Nima: a porch's slab through a kiosk)
     */
    stands(rings: Float32Array): void;
    /**
     * whether a plant over 2 m reaches into the box from (ax, ay) along (ux, uy) u0..u1 and out (to its right) v0..v1
     */
    tree_in(ax: number, ay: number, ux: number, uy: number, u0: number, u1: number, v0: number, v1: number): boolean;
    /**
     * the plants' heights: by the a byte (the species' height times its size step), and the 4 height classes' factors
     */
    tree_table(h: Float32Array, ht: Float32Array): void;
    /**
     * a walls chunk's lines: `verts` quantised (x, y) from (cx, cy), `lens` each line's count of them, in order
     */
    walls(verts: Int32Array, lens: Uint16Array, cx: number, cy: number, q: number): void;
}

/**
 * One g_i_j.bin, held in the module's memory for as long as its pack tile is near (the worker frees it).
 */
export class YardFile {
    free(): void;
    [Symbol.dispose](): void;
    constructor(b: Uint16Array, n: Uint8Array, k: Uint8Array, q: Int16Array, a: Uint8Array, s: Uint8Array);
}

export class YardPlants {
    free(): void;
    [Symbol.dispose](): void;
    added_len(): number;
    added_ptr(): number;
    /**
     *
     *     * Deal the yards of the houses `lo..hi` of `f` (a chunk's slice of its building pack), the chunk `key` (ci * 4096 +
     *     * cj) of side `size` m. `share` the preset's (Quality.yardPlants: 0 none, 1 Accra's rates), `level` what it draws
     *     * (1 trees only, 2 also shrubs and the garden's crops, 3 also the pots and their plants and the ridges), `edits` 4
     *     * bytes a house of the slice (or empty). Returns the plants dealt; the props and gardens are read after.
     *
     */
    deal(f: YardFile, lo: number, hi: number, key: number, size: number, share: number, level: number, edits: Uint8Array): number;
    /**
     *
     *     * `deal`'s gardens alone (for a job that reads only their rectangles):
     *     * the same rectangles as a full deal's, as each garden is decided by its own spot's hash and its house's, and
     *     * nothing else dealt. Returns the gardens' count (`gardens_ptr`); the plants, props and taken ground are left empty
     *
     */
    deal_gardens(f: YardFile, lo: number, hi: number, key: number, size: number, share: number, edits: Uint8Array): number;
    /**
     *
     *     * The ground points the last deal's props stand on, for the job to read the drawn ground at (`foot_ptr`: x, y in
     *     * the world, two floats a point): each record's own point, then for a ridge the ends of its pieces. Returns the
     *     * count; `pack_props` takes the heights in this order.
     *
     */
    foot_points(cx: number, cy: number): number;
    foot_ptr(): number;
    gardens_len(): number;
    gardens_ptr(): number;
    inst_ptr(): number;
    m_cells_ptr(): number;
    m_inst_ptr(): number;
    m_prm_ptr(): number;
    /**
     *
     *     * The chunk's own plants (`cells` counts, records grouped by cell in that order) with the last deal's put in the
     *     * cells they stand in; the yard's records keep their foot (inst[1]) for the job to add the ground's height to (those
     *     * are the last `added` of each cell: their indices are read with `added_ptr`). Returns the count.
     *
     */
    merge(inst: Float32Array, prm: Uint8Array, cells: Uint16Array): number;
    constructor();
    /**
     *
     *     * The last deal's props, ready to draw (src/render/yardPlants.ts): sorted by model, each 20 floats [model, red,
     *     * green, blue (linear), then its matrix (three.js's column order, x east, y up, z south, in the world: the chunk's centre `cx`, `cy` added)],
     *     * standing at `feet` (each record's ground height, m: the job's drawn ground) plus its own foot. A ridge's length in
     *     * pieces of RIDGE_PIECE m (each its own record, a variant of four). Returns the count.
     *
     */
    pack_props(feet: Float32Array, cx: number, cy: number): number;
    packed_ptr(): number;
    /**
     * the ground taken by the last deal's plants and pots: (x, y from the chunk's centre, radius m) each, the count
     * the last deal's plants
     */
    plants_len(): number;
    prm_ptr(): number;
    props_len(): number;
    props_ptr(): number;
    /**
     * the tree models, once: 11 x [model, height, crown radius] (src/gen/yardPlants.ts treeTable)
     */
    set_trees(t: Float32Array): void;
    taken_len(): number;
    taken_ptr(): number;
}

/**
 * A chunk's carriageway centre lines for the game (wasm/accra-phys statics.rs ROAD_REC: a spawn goes on the nearest): per
 * segment east and north at each end (m from the chunk's centre), half the width (m), then lanes | one-way << 4. From the
 * pack's lines of the chunk: each one's axis (none: below 0), how many points, its width (dm), their points one after
 * another, and the axes' attributes (the low five bits)
 */
export function carriageways(ax: Int32Array, len: Uint16Array, w: Uint8Array, v: Int32Array, attr: Uint8Array, q: number): Float32Array;

/**
 * The cracks and freed pieces a blow makes. `p`: w, h, u, v, ru, rv, peak, core, rc, block length, course height
 * (0 0: no joints), open, breach, spall, hole rx, ry (0 0: none), chip u0, u1, v, e (e < 0: none), px, seed.
 */
export function crack_pattern(p: Float64Array): CrackPatternOut;

/**
 * `out`: 1 for each building left out (drawn by someone else, moved, a roof on posts); the rest as solids.rs `buildings` has
 * it, `verts` from the chunk's middle (ox, oy)
 */
export function occluders(g: GroundTerrain, ox: number, oy: number, q: number, h: Uint16Array, minh: Uint16Array, rings: Uint8Array, len: Uint16Array, verts: Int32Array, out: Uint8Array): Int16Array;

/**
 * which of these points (x, y pairs) lie on a station's forecourt (`rows`: src/fuel/index.ts fuelCutRows): 1 each
 * (src/gen/roads.ts: the rule-placed billboards stand off them)
 */
export function on_forecourt(rows: Float64Array, xy: Float64Array): Uint8Array;

/**
 * which of a mesh's points (three.js axes) are on one of the ramps (x, y, the road's way, how far it reaches along and
 * across it each): the paint of a drawn road stops there
 */
export function on_ramps(p: Float32Array, ramps: Float64Array): Uint8Array;

/**
 * and each opening of their mask, which holds both ways up, once: the anticlockwise copy
 */
export function pit_open(p: Float32Array, idx: Uint32Array): Float64Array;

/**
 * What the drains drawn in the editor (src/gen/drains.ts: their surfaces, three.js axes; a surface's kind the first of four
 * bytes a corner) add to a chunk's pits: their surfaces but the water as what is inside
 */
export function pit_tris(p: Float32Array, surf: Uint8Array, idx: Uint32Array, water: number): Float64Array;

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
 * What stands on these stations' forecourts, on the same ground as their islands, for src/fuel/forecourt.ts: the pumps (kind: the company, and 16 more for their pictures),
 * the small things (32 and accra-fuel station.rs `Thing`), the air and water's board (40). The older the station, the duller its things.
 * Last, the light of the canopies' lamps (48: `FLOOD`), which is no model: x, up, -y, how far it reaches (m), its candela
 */
export function station_things(g: GroundTerrain, rows: Float64Array): Float32Array;

/**
 * the module's memory, for the arrays `spans` points at
 */
export function wasm_memory(): any;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_balconylayout_free: (a: number, b: number) => void;
    readonly __wbg_balconyselect_free: (a: number, b: number) => void;
    readonly __wbg_binsites_free: (a: number, b: number) => void;
    readonly __wbg_buildingmesher_free: (a: number, b: number) => void;
    readonly __wbg_chunksolids_free: (a: number, b: number) => void;
    readonly __wbg_conckernel_free: (a: number, b: number) => void;
    readonly __wbg_crackpatternout_free: (a: number, b: number) => void;
    readonly __wbg_extruder_free: (a: number, b: number) => void;
    readonly __wbg_groundbed_free: (a: number, b: number) => void;
    readonly __wbg_groundmesh_free: (a: number, b: number) => void;
    readonly __wbg_groundterrain_free: (a: number, b: number) => void;
    readonly __wbg_landmark_free: (a: number, b: number) => void;
    readonly __wbg_nearkit_free: (a: number, b: number) => void;
    readonly __wbg_plainshells_free: (a: number, b: number) => void;
    readonly __wbg_railcrossings_free: (a: number, b: number) => void;
    readonly __wbg_roadcollide_free: (a: number, b: number) => void;
    readonly __wbg_roadkernel_free: (a: number, b: number) => void;
    readonly __wbg_roadlooks_free: (a: number, b: number) => void;
    readonly __wbg_roughout_free: (a: number, b: number) => void;
    readonly __wbg_stationfaces_free: (a: number, b: number) => void;
    readonly __wbg_walls_free: (a: number, b: number) => void;
    readonly __wbg_yard_free: (a: number, b: number) => void;
    readonly __wbg_yardfile_free: (a: number, b: number) => void;
    readonly __wbg_yardplants_free: (a: number, b: number) => void;
    readonly balconylayout_index: (a: number) => [number, number];
    readonly balconylayout_list: (a: number, b: number) => [number, number];
    readonly balconylayout_new: () => number;
    readonly balconylayout_run: (a: number, b: number, c: number) => number;
    readonly balconyselect_add: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number, p: number, q: number, r: number) => void;
    readonly balconyselect_balconies: (a: number) => number;
    readonly balconyselect_count: (a: number, b: number) => number;
    readonly balconyselect_near: (a: number, b: number, c: number, d: number) => [number, number];
    readonly balconyselect_new: () => number;
    readonly balconyselect_out_len: (a: number) => number;
    readonly balconyselect_out_ptr: (a: number) => number;
    readonly balconyselect_remove: (a: number, b: number) => void;
    readonly balconyselect_select: (a: number, b: number, c: number) => number;
    readonly balconyselect_set_caps: (a: number, b: number, c: number) => void;
    readonly binsites_begin: (a: number, b: number, c: number, d: number) => void;
    readonly binsites_buildings: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number) => void;
    readonly binsites_finish: (a: number, b: number) => void;
    readonly binsites_gates: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number) => void;
    readonly binsites_lines: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number) => void;
    readonly binsites_litter_begin: (a: number) => number;
    readonly binsites_litter_end: (a: number) => void;
    readonly binsites_litter_lines: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number) => void;
    readonly binsites_litter_walls: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number) => void;
    readonly binsites_new: () => number;
    readonly binsites_plants: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
    readonly binsites_surfaces: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number, p: number, q: number, r: number) => void;
    readonly binsites_take: (a: number) => [number, number];
    readonly buildingmesher_add: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number) => void;
    readonly buildingmesher_clear: (a: number) => void;
    readonly buildingmesher_colors: (a: number) => [number, number];
    readonly buildingmesher_counts: (a: number) => [number, number];
    readonly buildingmesher_index_count: (a: number) => number;
    readonly buildingmesher_indices: (a: number) => [number, number];
    readonly buildingmesher_new: () => number;
    readonly buildingmesher_opens: (a: number) => [number, number];
    readonly buildingmesher_plain_uvs: (a: number) => void;
    readonly buildingmesher_positions: (a: number) => [number, number];
    readonly buildingmesher_set_cuts: (a: number, b: number, c: number) => void;
    readonly buildingmesher_set_open_tag: (a: number, b: number, c: number) => void;
    readonly buildingmesher_set_parts_mode: (a: number, b: number) => void;
    readonly buildingmesher_straw_bounds: (a: number) => [number, number];
    readonly buildingmesher_straw_colors: (a: number) => [number, number];
    readonly buildingmesher_straw_count: (a: number) => number;
    readonly buildingmesher_straw_indices: (a: number) => [number, number];
    readonly buildingmesher_straw_normals: (a: number) => [number, number];
    readonly buildingmesher_straw_origin: (a: number) => [number, number];
    readonly buildingmesher_straw_pbr: (a: number) => [number, number];
    readonly buildingmesher_straw_positions: (a: number) => [number, number];
    readonly buildingmesher_straw_uvs: (a: number) => [number, number];
    readonly buildingmesher_styles: (a: number) => [number, number];
    readonly buildingmesher_tank_decks: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number) => [number, number];
    readonly buildingmesher_uvs: (a: number) => [number, number];
    readonly buildingmesher_vertex_count: (a: number) => number;
    readonly buildingmesher_walls: (a: number) => [number, number];
    readonly carriageways: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number) => [number, number];
    readonly chunksolids_begin: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly chunksolids_buildings: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number, p: number, q: number, r: number, s: number) => void;
    readonly chunksolids_finish: (a: number) => number;
    readonly chunksolids_new: () => number;
    readonly chunksolids_stations: (a: number, b: number, c: number, d: number) => void;
    readonly conckernel_finish: (a: number, b: number, c: number, d: number) => number;
    readonly conckernel_new: () => number;
    readonly conckernel_room: (a: number, b: number, c: number) => number;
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
    readonly groundterrain_beach: (a: number, b: number, c: number) => void;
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
    readonly landmark_info: (a: number) => [number, number];
    readonly landmark_lamps: (a: number, b: number, c: number, d: number) => void;
    readonly landmark_level: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number) => [number, number, number];
    readonly landmark_on: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number) => [number, number, number];
    readonly nearkit_col_ptr: (a: number) => number;
    readonly nearkit_far: (a: number) => number;
    readonly nearkit_idx_ptr: (a: number) => number;
    readonly nearkit_indices: (a: number) => number;
    readonly nearkit_nrm_ptr: (a: number) => number;
    readonly nearkit_pbr_ptr: (a: number) => number;
    readonly nearkit_pos_ptr: (a: number) => number;
    readonly nearkit_read: (a: number, b: number) => number;
    readonly nearkit_short: (a: number) => number;
    readonly nearkit_step: (a: number) => number;
    readonly nearkit_uv_ptr: (a: number) => number;
    readonly nearkit_verts: (a: number) => number;
    readonly nearkit_x: (a: number) => number;
    readonly nearkit_z: (a: number) => number;
    readonly occluders: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number, p: number) => [number, number];
    readonly on_forecourt: (a: number, b: number, c: number, d: number) => [number, number];
    readonly on_ramps: (a: number, b: number, c: number, d: number) => [number, number];
    readonly pit_open: (a: number, b: number, c: number, d: number) => [number, number];
    readonly pit_tris: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number];
    readonly plainshells_begin: (a: number, b: number, c: number, d: number) => void;
    readonly plainshells_bounds: (a: number) => [number, number];
    readonly plainshells_buildings: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number, p: number, q: number, r: number, s: number, t: number, u: number, v: number, w: number, x: number, y: number, z: number, a1: number, b1: number, c1: number, d1: number, e1: number, f1: number, g1: number, h1: number, i1: number) => number;
    readonly plainshells_finish: (a: number) => number;
    readonly plainshells_heads: (a: number) => [number, number];
    readonly plainshells_new: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly plainshells_stations: (a: number, b: number, c: number, d: number) => void;
    readonly point_along: (a: number, b: number, c: number) => [number, number];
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
    readonly roadcollide_begin: (a: number, b: number, c: number) => void;
    readonly roadcollide_cuts: (a: number, b: number, c: number, d: number) => void;
    readonly roadcollide_finish: (a: number) => number;
    readonly roadcollide_model: (a: number, b: number) => void;
    readonly roadcollide_new: () => number;
    readonly roadcollide_raised: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly roadcollide_room: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly roadkernel_along: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly roadkernel_areas: (a: number, b: number, c: number) => void;
    readonly roadkernel_arrow: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => number;
    readonly roadkernel_axes: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly roadkernel_bed: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => number;
    readonly roadkernel_beds: (a: number, b: number, c: number, d: number) => number;
    readonly roadkernel_begin: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly roadkernel_clip: (a: number) => number;
    readonly roadkernel_crossings: (a: number, b: number) => void;
    readonly roadkernel_crossings_here: (a: number) => number;
    readonly roadkernel_cut: (a: number, b: number, c: number, d: number) => number;
    readonly roadkernel_decks: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number) => number;
    readonly roadkernel_detail: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly roadkernel_drain: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => void;
    readonly roadkernel_drain_floor: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly roadkernel_drain_floor_bare: (a: number, b: number, c: number, d: number) => number;
    readonly roadkernel_drains: (a: number, b: number, c: number) => void;
    readonly roadkernel_drawn_drain: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number) => void;
    readonly roadkernel_drawn_kerb: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => void;
    readonly roadkernel_drawn_paint: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number) => number;
    readonly roadkernel_drawn_ramp: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number) => number;
    readonly roadkernel_drops: (a: number, b: number, c: number) => void;
    readonly roadkernel_dust: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number) => number;
    readonly roadkernel_edges: (a: number, b: number, c: number, d: number) => void;
    readonly roadkernel_ends: (a: number, b: number, c: number) => void;
    readonly roadkernel_faces: (a: number, b: number, c: number, d: number) => void;
    readonly roadkernel_fills: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly roadkernel_furnish: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => number;
    readonly roadkernel_grates: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number) => number;
    readonly roadkernel_hatch: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => number;
    readonly roadkernel_kerb: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number) => void;
    readonly roadkernel_kerb_paint: (a: number, b: number, c: number) => number;
    readonly roadkernel_lay: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => number;
    readonly roadkernel_lay_crossings: (a: number, b: number, c: number) => number;
    readonly roadkernel_lay_looks: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number) => number;
    readonly roadkernel_lay_paved: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => number;
    readonly roadkernel_look: (a: number, b: number, c: number) => void;
    readonly roadkernel_made: (a: number) => number;
    readonly roadkernel_new: () => number;
    readonly roadkernel_no_crossings: (a: number) => void;
    readonly roadkernel_on_area: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly roadkernel_open_rails: (a: number, b: number) => number;
    readonly roadkernel_out_len: (a: number) => number;
    readonly roadkernel_out_ptr: (a: number) => number;
    readonly roadkernel_over_drain: (a: number, b: number, c: number) => number;
    readonly roadkernel_paint: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number) => number;
    readonly roadkernel_rail_cuts: (a: number, b: number, c: number) => void;
    readonly roadkernel_ramp_looks: (a: number, b: number, c: number) => void;
    readonly roadkernel_ramps_near: (a: number, b: number) => void;
    readonly roadkernel_ribbon: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number) => number;
    readonly roadkernel_room: (a: number, b: number) => number;
    readonly roadkernel_scatter: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number) => number;
    readonly roadkernel_shape_ballast: (a: number, b: number) => void;
    readonly roadkernel_sleepers: (a: number, b: number, c: number, d: number) => number;
    readonly roadkernel_stains: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly roadkernel_wires: (a: number, b: number, c: number) => void;
    readonly roadkernel_zones: (a: number, b: number, c: number) => void;
    readonly roadlooks_at: (a: number, b: number, c: number, d: number) => number;
    readonly roadlooks_ends: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly roadlooks_near: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly roadlooks_new: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly roadlooks_runs: (a: number, b: number, c: number, d: number) => [number, number];
    readonly roughen: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number) => number;
    readonly roughout_indices: (a: number) => [number, number];
    readonly roughout_normals: (a: number) => [number, number];
    readonly roughout_outer: (a: number) => number;
    readonly roughout_positions: (a: number) => [number, number];
    readonly roughout_uvs: (a: number) => [number, number];
    readonly station_things: (a: number, b: number, c: number) => [number, number];
    readonly stationfaces_lay: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly stationfaces_new: () => number;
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
    readonly yard_begin: (a: number, b: number, c: number, d: number) => void;
    readonly yard_block: (a: number, b: number, c: number) => void;
    readonly yard_build: (a: number) => void;
    readonly yard_carport: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number) => number;
    readonly yard_clear_placed: (a: number) => void;
    readonly yard_fit_head: (a: number) => number;
    readonly yard_fit_w: (a: number) => number;
    readonly yard_fit_x: (a: number) => number;
    readonly yard_fit_y: (a: number) => number;
    readonly yard_gates: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number) => void;
    readonly yard_new: () => number;
    readonly yard_outlines: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number, p: number) => void;
    readonly yard_placed_hits: (a: number, b: number, c: number) => number;
    readonly yard_plants: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number) => void;
    readonly yard_plants_done: (a: number) => void;
    readonly yard_ready: (a: number) => number;
    readonly yard_roads: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number, p: number) => void;
    readonly yard_room: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => number;
    readonly yard_stands: (a: number, b: number, c: number) => void;
    readonly yard_tree_in: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => number;
    readonly yard_tree_table: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly yard_walls: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => void;
    readonly yardfile_new: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number) => number;
    readonly yardplants_added_len: (a: number) => number;
    readonly yardplants_added_ptr: (a: number) => number;
    readonly yardplants_deal: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number) => number;
    readonly yardplants_deal_gardens: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => number;
    readonly yardplants_foot_points: (a: number, b: number, c: number) => number;
    readonly yardplants_foot_ptr: (a: number) => number;
    readonly yardplants_gardens_len: (a: number) => number;
    readonly yardplants_gardens_ptr: (a: number) => number;
    readonly yardplants_inst_ptr: (a: number) => number;
    readonly yardplants_m_cells_ptr: (a: number) => number;
    readonly yardplants_m_inst_ptr: (a: number) => number;
    readonly yardplants_m_prm_ptr: (a: number) => number;
    readonly yardplants_merge: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => number;
    readonly yardplants_new: () => number;
    readonly yardplants_pack_props: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly yardplants_packed_ptr: (a: number) => number;
    readonly yardplants_plants_len: (a: number) => number;
    readonly yardplants_prm_ptr: (a: number) => number;
    readonly yardplants_props_len: (a: number) => number;
    readonly yardplants_props_ptr: (a: number) => number;
    readonly yardplants_set_trees: (a: number, b: number, c: number) => void;
    readonly yardplants_taken_len: (a: number) => number;
    readonly yardplants_taken_ptr: (a: number) => number;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __externref_table_dealloc: (a: number) => void;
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
