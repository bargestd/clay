/* tslint:disable */
/* eslint-disable */

export class Blaze {
    free(): void;
    [Symbol.dispose](): void;
    ask_ptr(): number;
    bit_ptr(): number;
    /**
     * an explosion at (x, height, z): `strength` 1 is a car's tank. `slot`: whose, -1 none
     */
    blast(x: number, y: number, z: number, strength: number, slot: number): void;
    car_ptr(): number;
    /**
     * petrol alight on the ground, or something small burning by itself: how wide (m), how long (s)
     */
    catch(x: number, y: number, z: number, wide: number, secs: number): void;
    /**
     * everything gone, and the dice thrown from `seed` on (a scrub back in the playground)
     */
    clear(seed: number): void;
    cloth_ptr(): number;
    /**
     * the marks as cloths over the ground (`CLOTH` x `CLOTH` points each), made from now on
     */
    cloths(): void;
    /**
     * the eye: place, ahead, right, up (3 each), half the view's width and height (tangents), the sun's way (3), the wind (2), how much a flame's light counts beside the day's (1: night)
     */
    eye_ptr(): number;
    /**
     * the ground's height where there is no terrain (the playground)
     */
    flat(h: number): void;
    /**
     * a vehicle that no longer smokes
     */
    forget(slot: number): void;
    light_ptr(): number;
    /**
     * a mark laid by hand: on the ground (`wall` 0), or on a wall whose way out is (nx, nz)
     */
    mark(x: number, y: number, z: number, reach: number, strength: number, nx: number, nz: number): void;
    mark_ptr(): number;
    /**
     * room for so many puffs, sparks, broken pieces and marks on the ground
     */
    constructor(puffs: number, sparks: number, bits: number, marks: number);
    on(t: GroundTerrain): void;
    out_ptr(): number;
    puff_ptr(): number;
    puff_room(): number;
    /**
     * what the books' frames show: for each book its frames' times, how wide each is (m) and how far its middle has risen
     */
    set_books(b: Float32Array): void;
    /**
     * bare metal on the road: where, which way it goes (m/s), how hard (0 .. 1)
     */
    spark(x: number, y: number, z: number, vx: number, vz: number, hard: number): void;
    spark_ptr(): number;
    /**
     * a frame: everything moved on by `dt`, and the lists for the page written
     */
    step(dt: number): void;
    /**
     * what the page found of the lamps' light at the puffs asked about
     */
    told(a: number, b: number): void;
    /**
     * a vehicle as this snapshot has it: what the page wrote at `car_ptr`
     */
    vehicle(slot: number): void;
}

export class Flagmen {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * The places the street simulation is asked the sidewalk's height at (its own walk_raise, so he stands where its walkers do): along the line across the road at his distance from the
     * track, from his spot in the road out past the road's edge
     */
    asks(k: number): Float32Array;
    /**
     * he is there from now on: at his post, or with a train already coming out in the road, flag up
     */
    begin(k: number, shut: boolean): void;
    /**
     * his clip has begun again: how far it has carried him along
     */
    clip(k: number, z: number): void;
    /**
     * the men by how far their posts are from a place, nearest first: which, and how far
     */
    nearest(x: number, y: number): Float64Array;
    /**
     * a man for each of these crossings
     */
    constructor(x: RailCrossings, at: Uint32Array);
    /**
     * He, as last stepped: east, north, his heading, how high over the ground he stands (a raised sidewalk's top on his side of the kerb, the kerb walked down over a stride across its
     * face as the street's walkers do: ped.rs kerb_up), how far his flag is up, eased, how far it is up, what he does, nothing
     */
    out(): number;
    /**
     * The heights there: the first raised one is the kerb's face, he waits 0.6 m in from it on the sidewalk (a narrow one: its middle). No sidewalk: as laid, on the ground
     */
    raised(k: number, up: Float32Array): void;
    /**
     * ten numbers a man: his crossing, his post, his place in the road, the way he faces there, at his post, how high the sidewalk is and how far its kerb is from him, how far from the track
     */
    rows(): Float64Array;
    /**
     * `dt` s on, his walking clip having carried him to `z` along itself: what he does now (1 sets off walking, 2 is there); `out` then holds him
     */
    step(k: number, dt: number, z: number, shut: boolean): number;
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
     * how far off the open sea's shore (x, y) is, m, more than 0 at sea; NaN where the coast's field does not reach
     */
    offshore(x: number, y: number): number;
    /**
     * where the last batch's answer lies
     */
    out_ptr(): number;
    /**
     * the mesh of the beach's rock shelf `k` in at most about `most` vertices (accra-sea rock.rs pack), over the ground without
     * the shelves; empty: there is none
     */
    rock(k: number, most: number): Float32Array;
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
 * inland water (water.worker.ts InlandAssets): the cells the ground's classes call water, where the ground is not below sea level
 * (that is the sea's) and not the open coast's beach (cells the 10 m land cover calls water there are surf)
 */
export class InlandMaps {
    free(): void;
    [Symbol.dispose](): void;
    cells(): number;
    level_coarse(): Uint16Array;
    level(): Uint16Array;
    look(): Uint8Array;
    /**
     * `classes` over `g` (cells a row, rows, west, north, size, east, south); `detail` over `dg`, metres as `off` + n x `step`; the
     * coast field's rows and numbers over `cg` (none: empty); `bodies`: x, y, level (NaN: none), area, look (0: its name does
     * not say) each; `rings`: their outlines, one after another: level, how many points, x and y each (none: empty); `levels`: x, y,
     * level each, the editor's; `own`: see own_looks
     */
    constructor(classes: Uint8Array, g: Float64Array, detail: Uint16Array, dg: Float64Array, off: number, step: number, coast_rows: Int32Array, coast: Float32Array, cg: Float64Array, bodies: Float64Array, rings: Float64Array, levels: Float64Array, own: Float64Array);
    range(): Float64Array;
    shore(): Uint16Array;
    /**
     * at half the classes' resolution, then halved again and again down to one, one after another
     */
    wet(): Uint16Array;
}

export class Lakes {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * how high the water stands at a place, m (NaN: none there). Of two outlines round it the smaller's: a pond in a salt works
     */
    level(x: number, y: number): number;
    /**
     * one after another a water: its level (m), how many points, each x east and y north
     */
    constructor(rows: Float64Array);
}

export class Pond {
    free(): void;
    [Symbol.dispose](): void;
    bed(): Float32Array;
    faces(): Uint32Array;
    hole(): Float32Array;
    /**
     * `line`: x east, y north, one after another; `width` over 0: a river along them, else they are an outline. `depth` of the bed under
     * the ground, `slope` how steeply it falls from the bank, `level` the water's height (all from the ground, m; the level is negative)
     */
    constructor(line: Float64Array, width: number, depth: number, slope: number, level: number, ground: number);
    normals(): Float32Array;
    /**
     * its corners are the bed's: the page lays them at the water's level
     */
    water(): Uint32Array;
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
     * ten numbers a crossing for the street's graph (wasm/accra-sim graph.rs set_fine): its box, and its strip of track, where the
     * sidewalks stop: the middle, the way there, half its length, half its width
     */
    strips(): Float32Array;
    /**
     * the crossings whose middle is in the box
     */
    within(x0: number, y0: number, x1: number, y1: number): Uint32Array;
}

/**
 * the sea bed in both heightmaps, and what the renderers make of them (water.worker.ts SeaBedAssets)
 */
export class SeaBedMaps {
    free(): void;
    [Symbol.dispose](): void;
    beds(which: number): Uint16Array;
    detail(): Uint16Array;
    /**
     * as SeaExtent's; `shape`: depth, edge, falloff, taper, or empty: the bed as it is
     */
    constructor(detail: Uint16Array, dg: Float64Array, ring: Uint16Array, rg: Float64Array, off: number, step: number, pts: Float64Array, shape: Float64Array);
    nodes(): Float32Array;
    ring(): Uint16Array;
    /**
     * the rows that hold sea: the detail grid's first and one after its last, the ring's
     */
    rows(): Uint32Array;
    /**
     * (0: the detail grid's, 1: the ring's)
     */
    slopes(which: number): Uint16Array;
}

/**
 * the sea's extent made into what each part of the game reads (water.worker.ts SeaAssets)
 */
export class SeaExtent {
    free(): void;
    [Symbol.dispose](): void;
    bed_detail(): Uint16Array;
    bed_ring(): Uint16Array;
    mask(): Uint8Array;
    /**
     * `detail` (empty: no beds are asked for) and `ring`, the heightmaps, with their grids (cells a row, rows, west, north, size);
     * metres are `off` + n x `step`; `pts`: the extent (x, y each), empty: the default
     */
    constructor(detail: Uint16Array, dg: Float64Array, ring: Uint16Array, rg: Float64Array, off: number, step: number, pts: Float64Array);
    nodes(): Uint8Array;
    ring(): Float64Array;
}

export class StreetGround {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * a bridge (src/bridges/path.ts Stations): what each station has (`Line`), and its road's reach left and right
     */
    bridge(x: Float64Array, y: Float64Array, z: Float64Array, z0: Float64Array, nx: Float64Array, ny: Float64Array, el: number, er: number): void;
    /**
     * the level crossings' tables a road rises onto
     */
    crossings(x: RailCrossings): void;
    high_ptr(): number;
    constructor(g: GroundMesh);
    /**
     * The editor's street paths, as points (east, north, height) or as lines in the graphics card's order (east, height, -north):
     * the heights left to the ground, whose places are listed at the end (their number last), given with a crossing's table; a
     * height of -1000 and a little is that much over the ground (a walker on a raised sidewalk). Returns how much is the answer
     */
    paths(raw: Float32Array, lines: boolean): number;
    /**
     * all the bridges given: which are over each cell
     */
    ready(): void;
    /**
     * `n` points of roads made what they stand on: each brings its own height (NaN: it is on the ground), or with `bare` none does
     */
    road(n: number, bare: boolean): void;
    /**
     * room for `n` points; where to write them, and where their heights are read
     */
    room(n: number): void;
    /**
     * `n` points on the ground as drawn
     */
    stand(n: number): void;
    /**
     * The same for stations of roads, three points each: left, right, centre. A bridge is level across, so where the centre's own
     * height is not the one it gets, both edges have the centre's: they lie beside the deck, where the lanes' own record has the
     * height from before the bridge was changed. (What it gets is rounded to be kept and its own is not, so nearly every deck is
     * made level, a bridge's or not; as the TypeScript had it, and the record is level across too)
     */
    stations(n: number): void;
    x_ptr(): number;
    y_ptr(): number;
    z_ptr(): number;
}

export class Timetable {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * the next `n` calls at the stop nearest to `at` m: for each when it arrives, when it leaves, and which way it goes on (1 up its route, -1 down it)
     */
    calls(i: number, at: number, t: number, n: number): Float64Array;
    count(): number;
    /**
     * how far open its doors are at `t` (0 to 1): from 2 s after it stops, shut 3 s before it goes, two seconds each way. Running: 0
     */
    doors(i: number, t: number): number;
    flags(): Uint8Array;
    /**
     * train `i` is driven by the player: where it is and how fast (m/s, up its route), in place of its timetable; none (-1): all as timed
     */
    hold(i: number, s: number, v: number): void;
    /**
     * the routes' trains (routes.json's order, then the lines' drawn in the editor; each its gauge, samples, its speed in m/s, how many stations, and their places in m; `step` m a sample). No speed
     * (0): 002 at the line's, 100 km/h, the second on the old line held to 50; the joint is kept a train's half-length from the ends
     */
    constructor(step: number, rows: Float64Array);
    /**
     * where train `i`'s joint is along its route at `t` (s on the scene's clock)
     */
    place(i: number, t: number): number;
    /**
     * The crossings' flags at `t` (1: a train is coming within the crossing's warning, is on it or has not cleared it; 2: and is within NEAR seconds of it, or on it); true if any changed. It is on the
     * road from its nose at `rs - half` until its tail is past `rs + half`, 2 m more each way (a point at `rs` alone opened a wide road, Beach Road's 28 m, with the train's tail on half of it).
     * Its sweep from now to `warn` seconds on is taken: it never turns round inside one (it stands at an end for TURN s)
     */
    step(t: number): boolean;
    /**
     * when it next stands at each of its stops (s on the scene's clock, the nearest such time not yet over), in its stops' order; and how long a stop is at the least
     */
    stops(i: number): Float64Array;
    /**
     * the crossings to shut: each its route (-1: no train runs), the road's middle along it (m), half the road's extent along the track, how long before a train it is shut (s)
     */
    watch(route: Int16Array, rs: Float64Array, half: Float32Array, warn: Float32Array): void;
    /**
     * the way it goes then (1 up its route, -1 down it); standing, the way it will leave
     */
    way(i: number, t: number): number;
}

export class TrackPick {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * A line of the file: `head` its gauge, length, first sample (x, y), band, steel and gone; `dx`, `dy` centimetres from the
     * sample before; `up` its lifted stretches (first sample, how many, their centimetres); `kinds` (first sample, kind) and
     * `cuts` (from, to in m) by stretch
     */
    add(head: Float64Array, dx: Int32Array, dy: Int32Array, up: Int32Array, kinds: Float64Array, cuts: Float64Array): void;
    /**
     * the rows already filled that a box, grown by `pad`, touches, filled again (their ground changed); how many
     */
    again(x0: number, y0: number, x1: number, y1: number, pad: number, feet: boolean): number;
    counts(): Uint32Array;
    data_ptr(): number;
    feet_ptr(): number;
    /**
     * every line is in: the pieces by cell; how many rows
     */
    made(): number;
    /**
     * the rows the last call filled; their samples, and the feet of their ballast (ROW x 4 numbers a row)
     */
    needed(): Uint32Array;
    constructor(t: GroundTerrain, crossings?: RailCrossings | null);
    /**
     * the batches' arrays, one after another (BATCHES x 3 x CAP x 4)
     */
    out_ptr(): number;
    /**
     * The pieces within `far` of the camera (its height over its own ground `agl`) into the batches, positions from (ox, oy): level 0 within `near`, 1 within `mid`,
     * 2 within `far`, the loose stones within `stones`; and the rows they need that no pick had yet, filled (`needed`)
     */
    pick(cx: number, cy: number, cz: number, agl: number, ox: number, oy: number, near: number, mid: number, far: number, stones: number): void;
}

/**
 * a piece for the page, read once
 */
export class TrackPiece {
    free(): void;
    [Symbol.dispose](): void;
    colours(): Float32Array;
    /**
     * (no piece has 65,536 corners: checked here)
     */
    index(): Uint16Array;
    marks(): Float32Array;
    constructor(old: boolean, lod: number);
    normals(): Float32Array;
    places(): Float32Array;
}

export class Tyres {
    free(): void;
    [Symbol.dispose](): void;
    ask_ptr(): number;
    /**
     * Where each tyre of the `n` vehicles written stands (`ox`, `oy`: the snapshot's own origin, `time` its clock), and
     * the height of the ground there; how many the page is to tell of (`ask`: five numbers each), or -1 for a snapshot
     * already seen
     */
    feet(n: number, ox: number, oy: number, time: number): number;
    /**
     * room for so many marks and puffs (0: none of them), and whether the grass shows the wear
     */
    constructor(seg_cap: number, puff_cap: number, grass: boolean);
    /**
     * the ground the tyres stand on (none given: its height is asked of the page with the rest, for every tyre)
     */
    on(t: GroundTerrain): void;
    out_ptr(): number;
    puff_ptr(): number;
    /**
     * The tyres `feet` found, with what the page told of them: marks, puffs and wear begun at `now` (s on the page's clock)
     */
    roll(now: number): void;
    seg_ptr(): number;
    /**
     * the vehicle models: five numbers each (front axle, rear axle, radius, half track, there or not), by their place
     */
    set_models(m: Float64Array): void;
    /**
     * where the page writes the vehicles' records, and where the rings, the questions, the wear's map and the answers lie
     */
    veh_ptr(): number;
    /**
     * The grass's wear, once a frame with where the player is (three.js x, z) and the page's clock: laid again round them,
     * from the worn segments still kept, when they have gone RELAY m from its middle; which rows to send is in the answers.
     * (Round them, always: the TypeScript laid it round the oldest worn segment when that was further off than RELAY, so
     * the grass by the player lost its wear and the map was laid again every frame)
     */
    wear(x: number, z: number, now: number): void;
    wear_ptr(): number;
    /**
     * tracks broken at each change of ground, as they were: for the proof against the TypeScript alone
     */
    with_gaps(): void;
}

export class WaterSeen {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * whether the camera is in one of those boxes, over it, or in a square beside one (off the map too): there it is not asked, the water is seen
     */
    by_the_sea(): boolean;
    /**
     * where the page writes the frame's camera (CAM numbers)
     */
    cam_ptr(): number;
    /**
     * the sea's extent on the ring heightmap's grid: 1 inside (empty: everywhere)
     */
    extent(mask: Uint8Array): void;
    /**
     * the inland water's coarse grid of looks, and how many looks there are
     */
    inland(grid: Uint8Array, w: number, h: number, cell: number, x0: number, y1: number, looks: number): void;
    /**
     * whether inland water can be in view within `range` m: how much of each look, near water counting for more
     */
    inland_seen(range: number): boolean;
    /**
     * how much of each look was in view at the last `inland_seen` (`inland`'s count of numbers)
     */
    looks_ptr(): number;
    constructor(t: GroundTerrain);
    /**
     * Where the sea and its shore can show, as boxes (min x, y, z, max x, y, z; three's axes), for whether any of it is seen
     * (src/render/gpuocean/seaSeen.ts; Quality.seaHide): squares of LEAF m wherever some of one is sea or shore as `sea` has them, four in one as far as they go, to
     * 512 m. As high as the waves and the swash stand, and a little wider.
     * The whole map is a tenth of a second: it is done in `parts` calls, one a frame, and nothing is told before the last
     */
    sea_boxes(wash: number, parts: number): Float32Array | undefined;
    /**
     * whether the sea can be in view within `range` m. Below sea level on the ring heightmap and inside the extent is sea,
     * and so is the shore itself, up to `wash` m up the beach from its waterline: the ring's cells are as wide as a beach
     */
    sea(range: number, wash: number): boolean;
}

/**
 * How sharp each node's edge is after a reshape (0 natural .. 1 sharp). A node kept keeps its own: by its index when as
 * many nodes are left (a drag, a move, a turn), else by its place. A new one (put on the line, a corner rounded, rings
 * merged) takes that of the old outline where it lies, which passes from each node's to the next's; off the old outline,
 * the nearer node's.
 */
export function carry_edges(old: Float64Array, levels: Float64Array, _new: Float64Array): Float64Array;

/**
 * the coast field's distance to the waterline alone, in half floats: beyond what is stored, far off on the side it is on
 * (terrainMaps.ts coastTexels' first channel)
 */
export function coast_distance(rows: Int32Array, data: Float32Array, w: number, h: number): Uint16Array;

/**
 * The flag: its stick (eight sides, `foot` to `top`, `r` at its top and a little more at its foot) and its cloth square to it along +z, `hoist` by `fly` from `high` down, in six by twelve
 * pieces (the shader hangs it: src/rail/flagmen.ts). Twelve numbers a corner: place, normal, colour, then how far down the cloth and along it, and 1 where it is cloth
 */
export function flag_corners(foot: number, top: number, r: number, high: number, hoist: number, fly: number, wood: Float32Array, red: Float32Array): Float32Array;

export function flag_faces(): Uint16Array;

/**
 * Each ring band's share of its blades this frame (src/render/grass.ts update), into `out`. `bands`: four numbers a
 * band (its near edge (m), its kind (0 grass, 1 mown, 2 new growth), its ring's blades a m², its ring's half size (m));
 * `g`: the eye's height over the ground, metres a pixel at a metre, the bound near (blades a m², cover over a blade's
 * size, height), the mown blades' lowest and highest, Quality.grassMown, MIN_PX, FAR_GROW, 1080p's metres a pixel
 */
export function grass_shares(bands: Float64Array, g: Float64Array, out: Float64Array): void;

/**
 * The mown rings' blades a m² for the plan (src/render/grass.ts plan), into `out`, one a ring: the rings from 0 to D0,
 * then doubling, out to `reach`; each the most any height of the eye (0.1 m to 60 m, x1.25) needs at its near edge
 * for blades lo to hi tall, at 1080p's metres a pixel. The number of rings. One call a plan, not one a ring.
 */
export function mown_rings(n: number, cov: number, lo: number, hi: number, reach: number, d0: number, px: number, out: Float64Array): number;

/**
 * Each ring's box (local m: west, south, east, north), four numbers a ring; a ring of fewer than three points an empty
 * one (west past east), near nothing. Rings as in `ring_cells`.
 */
export function ring_boxes(pts: Float64Array, start: Uint32Array): Float32Array;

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

/**
 * Outlines as triangles on the ground for the slots' draws (src/render/grass.ts trisOf): `ring_tris`'s, laid out as
 * drawn: each corner's place (x, 0, -y; three.js), then each corner's value, then the box over them (west, -north as
 * three's z, east, -south). Rings as in `ring_cells`.
 */
export function ring_tris_ground(pts: Float64Array, start: Uint32Array, val: Float32Array): Float32Array;

/**
 * The least of the number in column `at` over the rows `rows` of `table` (`row_w` floats a row): the share before
 * Mission grass any patch has (src/render/grass.ts fillTable). 1 with no rows.
 */
export function rows_least(table: Float32Array, row_w: number, rows: Uint32Array, at: number): number;

/**
 * The most of each of `n` numbers from column `at` on, over the rows `rows` of `table` (`row_w` floats a row): the
 * plants a m² any patch asks of each kind (src/render/grass.ts fillTable).
 */
export function rows_most(table: Float32Array, row_w: number, rows: Uint32Array, at: number, n: number): Float32Array;

/**
 * where the sea is not open sea, 0 to 1 in half floats: ground below sea level that the open sea (which reaches the ground's
 * edges) only gets to through a gap narrower than PASSAGE. Those are the lagoons that are open to it (the Densu delta) and the
 * basins behind breakwaters: still, silted water at sea level, which the heightmap cannot tell from sea
 */
export function sea_sheltered(z: Uint16Array, w: number, h: number, res: number, off: number, step: number): Uint16Array;

/**
 * The most the grass's rows ask (GrassBlades.fillTable): blades a m², new growth a m², the shortest and the tallest
 * height of those that grow any, over the rows `rows` of the patches' table (`row_w` floats a row: density, height, -,
 * new growth first) whose box (four numbers each, in `rows`' order) comes within `r` m of (x, y) (local m). A row whose
 * box is infinite counts anywhere (All grass, the roads' grass). Four numbers; no heights: 0 and 0.
 */
export function turf_bound(table: Float32Array, row_w: number, rows: Uint32Array, boxes: Float32Array, x: number, y: number, r: number): Float32Array;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_blaze_free: (a: number, b: number) => void;
    readonly __wbg_flagmen_free: (a: number, b: number) => void;
    readonly __wbg_groundbed_free: (a: number, b: number) => void;
    readonly __wbg_groundkit_free: (a: number, b: number) => void;
    readonly __wbg_groundmesh_free: (a: number, b: number) => void;
    readonly __wbg_groundterrain_free: (a: number, b: number) => void;
    readonly __wbg_inlandmaps_free: (a: number, b: number) => void;
    readonly __wbg_lakes_free: (a: number, b: number) => void;
    readonly __wbg_pond_free: (a: number, b: number) => void;
    readonly __wbg_railcrossings_free: (a: number, b: number) => void;
    readonly __wbg_seabedmaps_free: (a: number, b: number) => void;
    readonly __wbg_seaextent_free: (a: number, b: number) => void;
    readonly __wbg_streetground_free: (a: number, b: number) => void;
    readonly __wbg_timetable_free: (a: number, b: number) => void;
    readonly __wbg_trackpick_free: (a: number, b: number) => void;
    readonly __wbg_trackpiece_free: (a: number, b: number) => void;
    readonly __wbg_tyres_free: (a: number, b: number) => void;
    readonly __wbg_waterseen_free: (a: number, b: number) => void;
    readonly blaze_ask_ptr: (a: number) => number;
    readonly blaze_bit_ptr: (a: number) => number;
    readonly blaze_blast: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly blaze_car_ptr: (a: number) => number;
    readonly blaze_catch: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly blaze_clear: (a: number, b: number) => void;
    readonly blaze_cloth_ptr: (a: number) => number;
    readonly blaze_cloths: (a: number) => void;
    readonly blaze_eye_ptr: (a: number) => number;
    readonly blaze_flat: (a: number, b: number) => void;
    readonly blaze_forget: (a: number, b: number) => void;
    readonly blaze_light_ptr: (a: number) => number;
    readonly blaze_mark: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => void;
    readonly blaze_mark_ptr: (a: number) => number;
    readonly blaze_new: (a: number, b: number, c: number, d: number) => number;
    readonly blaze_on: (a: number, b: number) => void;
    readonly blaze_out_ptr: (a: number) => number;
    readonly blaze_puff_ptr: (a: number) => number;
    readonly blaze_puff_room: (a: number) => number;
    readonly blaze_set_books: (a: number, b: number, c: number) => void;
    readonly blaze_spark: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
    readonly blaze_spark_ptr: (a: number) => number;
    readonly blaze_step: (a: number, b: number) => void;
    readonly blaze_told: (a: number, b: number, c: number) => void;
    readonly blaze_vehicle: (a: number, b: number) => void;
    readonly carry_edges: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number];
    readonly coast_distance: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number];
    readonly flag_corners: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number) => [number, number];
    readonly flag_faces: () => [number, number];
    readonly flagmen_asks: (a: number, b: number) => [number, number];
    readonly flagmen_begin: (a: number, b: number, c: number) => void;
    readonly flagmen_clip: (a: number, b: number, c: number) => void;
    readonly flagmen_nearest: (a: number, b: number, c: number) => [number, number];
    readonly flagmen_new: (a: number, b: number, c: number) => number;
    readonly flagmen_out: (a: number) => number;
    readonly flagmen_raised: (a: number, b: number, c: number, d: number) => void;
    readonly flagmen_rows: (a: number) => [number, number];
    readonly flagmen_step: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly grass_shares: (a: number, b: number, c: number, d: number, e: number, f: number, g: any) => void;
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
    readonly groundterrain_offshore: (a: number, b: number, c: number) => number;
    readonly groundterrain_out_ptr: (a: number) => number;
    readonly groundterrain_rock: (a: number, b: number, c: number) => [number, number];
    readonly groundterrain_room: (a: number, b: number) => number;
    readonly groundterrain_rows: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly groundterrain_sample: (a: number, b: number, c: number, d: number) => number;
    readonly groundterrain_sculpt: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly groundterrain_sculpt_at: (a: number, b: number, c: number) => number;
    readonly groundterrain_sculpt_down: (a: number) => number;
    readonly groundterrain_sculpt_tile: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly groundterrain_sculpt_up: (a: number) => number;
    readonly groundterrain_unsculpted_at: (a: number, b: number, c: number) => number;
    readonly inlandmaps_cells: (a: number) => number;
    readonly inlandmaps_level: (a: number) => [number, number];
    readonly inlandmaps_level_coarse: (a: number) => [number, number];
    readonly inlandmaps_look: (a: number) => [number, number];
    readonly inlandmaps_new: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number, p: number, q: number, r: number, s: number, t: number, u: number, v: number, w: number, x: number) => number;
    readonly inlandmaps_range: (a: number) => [number, number];
    readonly inlandmaps_shore: (a: number) => [number, number];
    readonly inlandmaps_wet: (a: number) => [number, number];
    readonly lakes_level: (a: number, b: number, c: number) => number;
    readonly lakes_new: (a: number, b: number) => number;
    readonly mown_rings: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: any) => number;
    readonly pond_bed: (a: number) => [number, number];
    readonly pond_faces: (a: number) => [number, number];
    readonly pond_hole: (a: number) => [number, number];
    readonly pond_new: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => number;
    readonly pond_normals: (a: number) => [number, number];
    readonly pond_water: (a: number) => [number, number];
    readonly railcrossings_boxes: (a: number) => [number, number];
    readonly railcrossings_dir: (a: number, b: number, c: number) => [number, number];
    readonly railcrossings_drop_at: (a: number, b: number, c: number) => number;
    readonly railcrossings_lift_at: (a: number, b: number, c: number) => number;
    readonly railcrossings_new: (a: number, b: number, c: number) => number;
    readonly railcrossings_on_track: (a: number, b: number, c: number, d: number) => number;
    readonly railcrossings_point: (a: number, b: number, c: number, d: number) => [number, number];
    readonly railcrossings_rows: (a: number) => [number, number];
    readonly railcrossings_strip: (a: number, b: number) => [number, number];
    readonly railcrossings_strips: (a: number) => [number, number];
    readonly railcrossings_within: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly ring_boxes: (a: number, b: number, c: number, d: number) => [number, number];
    readonly ring_cells: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number) => [number, number];
    readonly ring_tris: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number];
    readonly ring_tris_ground: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number];
    readonly rows_least: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly rows_most: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number];
    readonly sea_sheltered: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number];
    readonly seabedmaps_beds: (a: number, b: number) => [number, number];
    readonly seabedmaps_detail: (a: number) => [number, number];
    readonly seabedmaps_new: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number) => number;
    readonly seabedmaps_nodes: (a: number) => [number, number];
    readonly seabedmaps_ring: (a: number) => [number, number];
    readonly seabedmaps_rows: (a: number) => [number, number];
    readonly seabedmaps_slopes: (a: number, b: number) => [number, number];
    readonly seaextent_bed_detail: (a: number) => [number, number];
    readonly seaextent_bed_ring: (a: number) => [number, number];
    readonly seaextent_mask: (a: number) => [number, number];
    readonly seaextent_new: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number) => number;
    readonly seaextent_nodes: (a: number) => [number, number];
    readonly seaextent_ring: (a: number) => [number, number];
    readonly streetground_bridge: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number) => void;
    readonly streetground_crossings: (a: number, b: number) => void;
    readonly streetground_high_ptr: (a: number) => number;
    readonly streetground_new: (a: number) => number;
    readonly streetground_paths: (a: number, b: number, c: number, d: any, e: number) => number;
    readonly streetground_ready: (a: number) => void;
    readonly streetground_road: (a: number, b: number, c: number) => void;
    readonly streetground_room: (a: number, b: number) => void;
    readonly streetground_stand: (a: number, b: number) => void;
    readonly streetground_stations: (a: number, b: number) => void;
    readonly streetground_x_ptr: (a: number) => number;
    readonly streetground_y_ptr: (a: number) => number;
    readonly streetground_z_ptr: (a: number) => number;
    readonly timetable_calls: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly timetable_count: (a: number) => number;
    readonly timetable_doors: (a: number, b: number, c: number) => number;
    readonly timetable_flags: (a: number) => [number, number];
    readonly timetable_hold: (a: number, b: number, c: number, d: number) => void;
    readonly timetable_new: (a: number, b: number, c: number) => number;
    readonly timetable_place: (a: number, b: number, c: number) => number;
    readonly timetable_step: (a: number, b: number) => number;
    readonly timetable_stops: (a: number, b: number) => [number, number];
    readonly timetable_watch: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => void;
    readonly timetable_way: (a: number, b: number, c: number) => number;
    readonly trackpick_add: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number) => void;
    readonly trackpick_again: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => number;
    readonly trackpick_counts: (a: number) => [number, number];
    readonly trackpick_data_ptr: (a: number) => number;
    readonly trackpick_feet_ptr: (a: number) => number;
    readonly trackpick_made: (a: number) => number;
    readonly trackpick_needed: (a: number) => [number, number];
    readonly trackpick_new: (a: number, b: number) => number;
    readonly trackpick_out_ptr: (a: number) => number;
    readonly trackpick_pick: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number) => void;
    readonly trackpiece_colours: (a: number) => [number, number];
    readonly trackpiece_index: (a: number) => [number, number];
    readonly trackpiece_marks: (a: number) => [number, number];
    readonly trackpiece_new: (a: number, b: number) => number;
    readonly trackpiece_normals: (a: number) => [number, number];
    readonly trackpiece_places: (a: number) => [number, number];
    readonly turf_bound: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number) => [number, number];
    readonly tyres_ask_ptr: (a: number) => number;
    readonly tyres_feet: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly tyres_new: (a: number, b: number, c: number) => number;
    readonly tyres_on: (a: number, b: number) => void;
    readonly tyres_out_ptr: (a: number) => number;
    readonly tyres_puff_ptr: (a: number) => number;
    readonly tyres_roll: (a: number, b: number) => void;
    readonly tyres_seg_ptr: (a: number) => number;
    readonly tyres_set_models: (a: number, b: number, c: number) => void;
    readonly tyres_veh_ptr: (a: number) => number;
    readonly tyres_wear: (a: number, b: number, c: number, d: number) => void;
    readonly tyres_wear_ptr: (a: number) => number;
    readonly tyres_with_gaps: (a: number) => void;
    readonly waterseen_by_the_sea: (a: number) => number;
    readonly waterseen_cam_ptr: (a: number) => number;
    readonly waterseen_extent: (a: number, b: number, c: number) => void;
    readonly waterseen_inland: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => void;
    readonly waterseen_inland_seen: (a: number, b: number) => number;
    readonly waterseen_looks_ptr: (a: number) => number;
    readonly waterseen_new: (a: number) => number;
    readonly waterseen_sea: (a: number, b: number, c: number) => number;
    readonly waterseen_sea_boxes: (a: number, b: number, c: number) => [number, number];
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
