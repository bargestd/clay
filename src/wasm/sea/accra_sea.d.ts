/* tslint:disable */
/* eslint-disable */

/**
 * the boats under way, on the page (src/render/water/boatRuns.ts)
 */
export class BoatRuns {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * the places along them the page says the water of: x, z each
     */
    along(): Float32Array;
    /**
     * what of the water each wake lies on: 16 a wake (run.rs BOXES)
     */
    boxes_ptr(): number;
    /**
     * the boats at `t` (the runs' clock), and the wakes of the nearest to (x, z): how many
     */
    frame(t: number, x: number, z: number, reach: number, most: number): number;
    /**
     * where the first boat of the last run is: x, z, the way she goes (x, z), how fast (the one the test page sends past)
     */
    last(t: number): Float64Array;
    constructor();
    /**
     * where each painting's boats begin, and the end of the last
     */
    paintings(): Uint32Array;
    place_ptr(): number;
    /**
     * how the boats ride (the place worker's answer: 4 a boat, and 4 more of the water on their sides), for what they throw up
     */
    rides(at: Float32Array, wave: Float32Array): void;
    round_ptr(): number;
    /**
     * all the runs there are (run.rs Runs::set), and how deep the canoes and the jet skis sit; how many go
     */
    set(row: Float64Array, canoe: number, ski: number): number;
    /**
     * numbers a wake, the places in one, numbers before them; a tile's side (m) and its texels
     */
    static sizes(): Float64Array;
    /**
     * the water they throw up to `t` (spray.rs), measured from (ox, oz), seen from (x, z): how many groups of drops
     */
    spray(t: number, ox: number, oz: number, x: number, z: number, flat: number, room: number): number;
    spray_ptr(): number;
    tiles_ptr(): number;
    trail_ptr(): number;
}

/**
 * what floats, in the place worker (src/gen/place/buoy.ts)
 */
export class Buoys {
    free(): void;
    [Symbol.dispose](): void;
    at_ptr(): number;
    /**
     * the surf: the beaches (bed.rs Beach::read), each floater's place off the shore (3: m, and the way out, x and z), and
     * the page's waves now (Sea::surf_state)
     */
    beach(row: Float64Array): void;
    calm(calm: Float32Array): void;
    floaters(hulls: Float32Array): void;
    constructor(size: number);
    /**
     * one of the noise's fields
     */
    noise(k: number, heights: Float32Array): void;
    off(off: Float32Array): void;
    rate_ptr(): number;
    /**
     * `t`: the page's clock, `run`: the boats' own
     */
    step(t: number, run: number): void;
    surf(state: Float64Array): void;
    /**
     * the boats under way (run.rs), and the water along their runs (buoy.rs WATER a mark); they come after those handed to `floaters`
     */
    under_way(row: Float64Array, water: Float32Array): number;
    /**
     * with the wind's waves: the water against each one's waterline, 4 a floater
     */
    wave_ptr(): number;
    /**
     * a water's waves now: the sea's (0) or the inland water's (1); no layers and no copies: that water is not there
     */
    waves(kind: number, ox: number, oz: number, copies: Float32Array, layers: Float32Array): void;
    /**
     * the wind's waves as the page drew them last (src/render/gpuocean/windsea.ts `now`): cos and sin of the first sheet's turn, one
     * over its side, how steep, how long against their own lengths, the clock; none: there are none
     */
    wind(now: Float64Array): void;
}

export class CraftMesh {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    /**
     * least x, y, z, most x, y, z
     */
    bounds(): Float32Array;
    colours(): Uint8Array;
    indices(): Uint16Array;
    kit(): Uint8Array;
    normals(): Float32Array;
    places(): Float32Array;
    uvs(): Float32Array;
}

/**
 * the boats as models (craft.rs), made in the place worker (src/render/craft.ts), and one of them at one level
 */
export class CraftPack {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * from how far off (m) her middle and her far model are drawn
     */
    static far(kind: number): Float32Array;
    /**
     * her inside as a volume the sea is kept out of (craft.rs hull; empty: none)
     */
    hull(kind: number): Float32Array;
    make(kind: number, design: number, level: number, up: boolean, flags: boolean): CraftMesh | undefined;
    /**
     * `pack`: public/textures/craft.bin (empty: the canoes go without their motors, and there are no jet skis)
     */
    constructor(pack: Uint8Array);
}

/**
 * the boats the sea is kept out of (hull.rs)
 */
export class HullBlock {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * the boats under way, from boat `first` on, where their runs have them now
     */
    follow(first: number, runs: BoatRuns): void;
    frame(x: number, z: number, t: number, riding: boolean, lift: number, most: number): number;
    constructor();
    place(boat: number, m: Float32Array, share: number, open: boolean): void;
    ptr(): number;
    ride(first: number, at: Float32Array, rate: Float32Array): void;
    set(rows: Float32Array): void;
    /**
     * its length, a hull's length in it, and a boat's in `set`
     */
    static sizes(): Uint32Array;
}

/**
 * which of its models each placement is drawn with (levels.rs; src/render/placedAssets.ts)
 */
export class Levels {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * a batch: its placements' matrices, their colours, their waterlines (none: they do not float), whether the water stands against
     * their sides (Quality.surf 2 and up), and from how far off (m) its middle and far models are drawn; which batch it is
     */
    add(m: Float32Array, c: Float32Array, wl: Float32Array, waved: boolean, far: Float32Array): number;
    changed(i: number): number;
    count(batch: number, level: number): number;
    /**
     * boats under way, `first` the first of them among the runs': where they are now, a frame; whether another model is drawn for one
     */
    go(batch: number, runs: BoatRuns, first: number, x: number, y: number, z: number, times: number): boolean;
    constructor();
    /**
     * how many batches are laid out another way with the eye there; and which
     */
    pick(x: number, y: number, z: number, times: number): number;
    /**
     * where a level's stream of a batch lies (null: it has none), room for all the batch's placements; how many numbers each of the
     * streams has an instance: `streams`
     */
    ptr(batch: number, level: number, stream: number): number;
    put(batch: number, k: number, m: Float32Array): void;
    ride(batch: number, a: Float32Array, v: Float32Array, w: Float32Array): void;
    static streams(): Uint32Array;
    whose(batch: number, level: number, i: number): number;
}

/**
 * what lives under the water
 */
export class Life {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * an area's box (5 numbers), its plants, its fish, its water
     */
    about(slot: number): Float64Array;
    /**
     * an area laid out into a slot; how many fish it has
     */
    area(env: any, slot: number, ring: Float64Array, nums: Float64Array, fish_cap: number, no: number): number;
    /**
     * the areas shown now, by their slots in order, and their outlines (all in a row, `lens` corners each), which the layer everywhere keeps
     * out of
     */
    areas(slots: Uint32Array, rings: Float64Array, lens: Uint32Array): void;
    drop_area(slot: number): void;
    /**
     * the kinds as the editor has them, and what of each is changed: what was made with the old numbers is forgotten
     */
    kinds(plants: Float64Array, fish: Float64Array, plant_set: Float64Array, fish_set: Float64Array): void;
    len(): number;
    /**
     * the nearest of the kinds asked for (bits) to the camera: among the areas' and the cells round it; else round the nearest places where the
     * first of them can live; else one made there. What was found (seaLife.ts FOUND; none: empty)
     */
    nearest(env: any, cx: number, cz: number, plants: number, fish: number, hunts: boolean, shoals: boolean, density: number, chases: number, fish_cap: number): Float64Array;
    /**
     * the kinds' numbers as they were made (seaAmbient.ts rows), which are the formations, the predators and the bait, the
     * way of the surge, and where the levels of detail end
     */
    constructor(plants: Float64Array, fish: Float64Array, who: Uint32Array, surge: Float64Array, look: Float64Array);
    /**
     * what was laid out by the last ask: where it lies and how long it is
     */
    out(): number;
    /**
     * forget every cell (the ground or the water changed: the editor's sculpting, sea bed, classes; or a kind's numbers)
     */
    reset(): void;
    /**
     * and what goes with it: cells still to make, the time it took (ms), fish, groups, chases, the cells kept (plants and rock, fish), made,
     * their time (ms), whether the fish are sent
     */
    said(k: number): number;
    /**
     * which plants are drawn at which level of detail, and which fish, for an ask (seaLife.ts REQ). Plants: a row for each kind and level (kind
     * x 3 + level) of those in its band and its fades. Each plant ends where it fades out: the small kinds sooner, and from the near level's
     * end the plants thin out, by their own phase (the one drawn the same at every ask); formations go to the range, their levels by their
     * size. A level that would hold more than its share of the cap is thinned evenly (by another of the plant's numbers). Fish: the groups in
     * range and view, nearest first, whole, up to the cap, the chases to theirs
     */
    select(env: any, q: Float64Array, room: Uint32Array): void;
    /**
     * the look-dev seam: a group of a species (or a chase of `pred` through `bait`, 0 or more) pinned at (x, y north); the first fish's numbers of
     * its last part (none: it does not fit)
     */
    show(env: any, sp: number, count: number, pred: number, bait: number, x: number, y: number): Float32Array;
    /**
     * a formation's top, when its model is made (reefrock.rs tops)
     */
    tops(form: number, h: Float32Array): void;
    /**
     * the pins taken away
     */
    unpin(): void;
}

/**
 * the surf by itself, for the plain sheet of Low and Medium (src/render/water/plainSurf.ts)
 */
export class PlainSurf {
    free(): void;
    [Symbol.dispose](): void;
    beach(row: Float64Array): void;
    bed(): Float64Array;
    coast_texels(data: Float32Array): void;
    /**
     * how much of its surf there is (swell.rs ease), and the seconds between its waves as they come (surf.rs pace)
     */
    ease(): number;
    film(x: number, z: number): number;
    film_ptr(): number;
    /**
     * whether there are water looks: two maps more after the first, a side x a side x 4 bytes each
     */
    looks(): boolean;
    map(): number;
    mid_x(): number;
    mid_y(): number;
    constructor();
    period(): number;
    static ripples(n: number): Uint8Array;
    /**
     * the sea block of its wash (plain.rs), once the coast field is here (as Sea::set_coast and coast_texels); `film`: its
     * length, for a camera at (x east, z south); its place in memory
     */
    set_coast(x0: number, y1: number, res: number, w: number, h: number, rows: Int32Array, texels: number): void;
    static size(): Uint32Array;
    /**
     * a frame at (x east, y north). 1: the tables changed, 2: the map did
     */
    step(dt: number, x: number, y: number, tide: number): number;
    tables(): number;
    waves(): number;
}

/**
 * one of the rocks of the sea bed in the making (reefrock.rs), for src/render/seaLife/models.ts in the place worker: 0 the loose rock,
 * 1 the outcrop, 2 the ledge, 3 the pile of boulders
 */
export class ReefRock {
    free(): void;
    [Symbol.dispose](): void;
    colours(level: number): Uint8Array;
    ext(level: number): Uint8Array;
    indices(level: number): Uint16Array;
    constructor(kind: number);
    normals(level: number): Int8Array;
    /**
     * a level's numbers when it is made (0 near, 1 middle, 2 far): models.ts SeaMesh
     */
    places(level: number): Float32Array;
    /**
     * a step more, of about `work` places of its shape felt; whether there is more to do
     */
    step(work: number): boolean;
    top(level: number): number;
    /**
     * how high its near level is over a grid, for the plants that stand on it (models.ts TopField)
     */
    tops(): Float32Array;
}

/**
 * one water's: the sea's, or the inland water's (no coast, no wash)
 */
export class Sea {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * see `part`
     */
    apart(part: number): void;
    /**
     * asks for the sea block from the next frame on; its floats. (Made here only at the first asking, for whoever reads it before
     * that frame: it was made again at every asking, over the frame's own and with the tide at 0, 23 Dec 2026)
     */
    ask_block(on: boolean): number;
    block_ptr(): number;
    static block_size(): number;
    static blocks_a_side(): number;
    /**
     * some more of its texels, in order: 4 channels each, the first the distance, which alone is kept
     */
    coast_texels(data: Float32Array): void;
    /**
     * one frame. In: seconds, seconds the waves move, the level's share, the water's depth, the camera (3), the local
     * frame's origin (2), how near the shore the film is drawn from and how far along it, the grid's cell, the
     * water's level at the camera (NaN: none there), layers, the least and most height, world to clip (16), the
     * noise's copies (20), the layers (6 each). Out: sea.ts OUT.
     */
    frame(): void;
    /**
     * the waves' height at world (x, z), as of the last frame
     */
    height(x: number, z: number): number;
    in_ptr(): number;
    /**
     * a row of blocks of the grid's index buffer
     */
    indices(row: number): Uint32Array;
    /**
     * the drawn water's level at world (x, z), m over the mean sea, as of the last frame: the sum a floater rides on (buoy.rs
     * step) at one point, for what is thrown up off the water. `off`: how far off the shore that is (m, NaN: not known);
     * `calm`: the share of the waves sheltered water lacks. In the wash the sea block has it, not this
     */
    level(x: number, z: number, off: number, calm: number): number;
    lod_along(): Float32Array;
    lod_draws(): number;
    /**
     * makes the meshes by pieces (lod.rs) and gives all their index lists, once; and the lattice along the shore (metres along, cell's width)
     */
    lod_indices(): Uint16Array;
    /**
     * this frame's pieces (four numbers each) and draws (five each: indices, pieces, first index, 0, first piece)
     */
    lod_pieces(): number;
    /**
     * `n` cells a side of the grid, `cell` m each out to `linear` cells
     */
    constructor(noise: SeaNoise, n: number, cell: number, linear: number);
    /**
     * the local frame moved: the table and the wash's columns are handed out in it
     */
    origin(x: number, z: number): void;
    out_ptr(): number;
    runs_ptr(): number;
    /**
     * the inland water's coarse grid: 0 where there is none
     */
    set_cells(look: Uint8Array, w: number, h: number, cell: number, x0: number, y1: number): void;
    /**
     * the coast field (CoastGrid): its rows (4 numbers each), and room for its texels
     */
    set_coast(x0: number, y1: number, res: number, w: number, h: number, rows: Int32Array, texels: number): void;
    /**
     * the beaches' beds and what was drawn on them (src/render/water/beach.ts beachRow; bed.rs Beach::read)
     */
    surf_beach(row: Float64Array): void;
    surf_bed(): Float64Array;
    surf_map(): number;
    /**
     * how much of it there is (0: none, and nothing is kept for it)
     */
    surf_on(on: number): void;
    /**
     * samples off the shore, rows a table, tables, the map's cells a side
     */
    static surf_size(): Uint32Array;
    /**
     * the drawn bed near the camera (swell.rs own_bed)
     * the waves as they are now, for what floats (swell.rs state)
     */
    surf_state(): Float64Array;
    /**
     * what the frame hands the GPU: the tables as half floats, the waves, the map of places
     */
    surf_tables(): number;
    surf_waves(): number;
    table_ptr(): number;
    /**
     * the other instance's wash: its texels lie at `wash_ptr` already, or are about to (true). False: it is of another stretch of the
     * shore than the table is of by now, and is left
     */
    wash_in(z_base: number, slid: number, fresh: number, shift: number, laid: number): boolean;
    /**
     * how many times the wash's sheets of foam were laid (chain.rs)
     */
    wash_laid(): number;
    /**
     * what the wash is for `wash_in`, after a frame
     */
    wash_out(): Float64Array;
    wash_ptr(): number;
    /**
     * and as the card gets it, made when asked for (chain.rs sent)
     */
    wash_sent(): number;
}

/**
 * the wave noise, the same for every instance
 */
export class SeaNoise {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * all of them, for another instance
     */
    all(): Float32Array;
    /**
     * one of its fields, before any water is made with it
     */
    field(k: number, heights: Float32Array): void;
    constructor(size: number);
}

/**
 * all of it at once, each part handed over once
 */
export class SeaNoiseMade {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * rgba16float, the five one after another
     */
    gravity(): Uint16Array;
    /**
     * their heights alone, for what samples them on this side (lib.rs SeaNoise)
     */
    heights(): Float32Array;
    constructor();
    /**
     * the side of them all (texels); the gravity waves along it, and their shift's slope a texel; the ripples along it
     */
    numbers(): Float64Array;
    /**
     * rgba16float, red alone, with its smaller copies behind it
     */
    pattern(): Uint16Array;
    ripple_height(): Float32Array;
    ripples(): Uint16Array;
}

export class SplashRows {
    free(): void;
    [Symbol.dispose](): void;
    clear(): void;
    /**
     * the sheet into the rows: so many groups of drops, then crowns, then rings; its times less `epoch`, to keep a float's milliseconds;
     * `now` by the clock it was told by
     */
    lay(drops: number, crowns: number, rings: number, epoch: number, now: number): void;
    /**
     * how many of a row are to be drawn
     */
    live(row: number): number;
    /**
     * so many groups of drops, crowns and rings at once
     */
    constructor(drops: number, crowns: number, rings: number);
    /**
     * where the page writes how high the ground is there
     */
    rain_ground(): number;
    /**
     * and what the rain falls on, over `y`: the ground or the sea on it; none where that is deeper than a shin, as its own surface has the
     * rain's rings
     */
    rain_high(tide: number, y: number): number;
    /**
     * the places of the rain's square about (x, z): x, y (north) each
     */
    rain_places(x: number, z: number): number;
    /**
     * up on those waves
     */
    raise(): void;
    row_ptr(row: number): number;
    /**
     * the first `n` groups that stand on the sea's level, `tide`: out past the wash there is a wave there, and it is asked for at so many
     * places (`spots_ptr`: x, z from the sheet's own place, and room for its height)
     */
    spots(n: number, tide: number): number;
    spots_ptr(): number;
    /**
     * room for a sheet of `n` groups, for the page to write it in
     */
    stage(n: number): number;
    /**
     * one that lies in this memory already (the boats': BoatRuns.spray_ptr)
     */
    take(from: number, n: number): void;
    /**
     * when the last of them is down (by the sheets' clock less its epoch)
     */
    until(): number;
}

/**
 * one water's
 */
export class WaveSums {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * a frame of `dt` s. The rest is vendor/ocean.js's: `params` by their names there, how many layers, the noises' waves a tile,
     * how fast the ripples' copies part, and the local frame's origin
     */
    frame(dt: number, wind_speed: number, wavelength: number, amplitude: number, spread: number, wave_dir: number, dispersion: number, lean: number, ripple: number, ripple_scale: number, aniso: number, count: number, tile: number, cap_tile: number, cap_dispersion: number, ox: number, oz: number): void;
    static len(): number;
    constructor();
    /**
     * where the frame's numbers lie, and how many
     */
    ptr(): number;
}

/**
 * a plate of the foam's (froth.rs) with its smaller copies: 0 the bubbles, 1 the foam's four layers, 2 the torn water of the boats'
 * spray (bytes)
 */
export function froth_plate(which: number): Uint8Array;

/**
 * their sides, texels
 */
export function froth_sizes(): Uint32Array;

/**
 * the triangles of a row of blocks of a grid `n` cells wide, and of the last row if that has fewer cells
 */
export function grid_indices(n: number): Uint16Array;

/**
 * its corners, rows `from` to `to`: x and z round its middle (the shader draws it out from there: warpVertex), and nothing
 */
export function grid_vertices(n: number, cell: number, from: number, to: number): Float32Array;

export function life_meadow(x: number, y: number): number;

/**
 * the two fields, for the look-dev tools (seaAmbient.ts seaHabitat)
 */
export function life_reef(x: number, y: number): number;

/**
 * the triangles of half the ribbon, `across` cells wide and `along` long in all: the other half's are the same, further on
 */
export function ribbon_indices(across: number, along: number): Uint16Array;

/**
 * its corners: how far across it they are (0 to 1), how far along (m; as far apart as the grid's there), and how wide a cell is there
 */
export function ribbon_vertices(across: number, along: number, cell: number, linear: number): Float32Array;

/**
 * the signed distance to the shore over the coast grid, out to sea too, as half floats (the water worker's:
 * shore.rs field)
 */
export function shore_field(rows: Int32Array, data: Float32Array, w: number, h: number, res: number): Uint16Array;

/**
 * the sea near the shore on a coarse grid, for a sheet that has no field of its own (src/render/water/plainSurf.ts; shore.rs
 * near): depth and distance, a byte each. Arguments as shore_shelf's
 */
export function shore_near(z: Uint16Array, w: number, at: Float64Array, field: Uint16Array, fat: Float64Array): Uint8Array;

/**
 * the beaches' shelf laid into a heightmap (shore.rs shelf). `z`: its numbers; `at`: its corner (west, north), spacing, and
 * metres as `off` + n x `step`. `field`: the distance to the waterline in half floats (shore_field), `fat`: its cells a row,
 * corner, spacing; `calm`: how sheltered the water is, half floats too, on a grid of its own (`cat`; empty:
 * none). Gives the numbers back
 */
export function shore_shelf(z: Uint16Array, w: number, at: Float64Array, field: Uint16Array, fat: Float64Array, calm: Uint16Array, cat: Float64Array, row: Float64Array): Uint16Array;

/**
 * no camera to go by: everything is seen
 */
export function view_none(): void;

/**
 * the camera of this frame: where, how turned (a quaternion), its projection's elements 0, 5, 8 and 9, and how high the picture is
 */
export function view_set(x: number, y: number, z: number, qx: number, qy: number, qz: number, qw: number, p0: number, p5: number, p8: number, p9: number, tall: number): void;

export function windsea_sheets(): Float64Array;

/**
 * the wind's own short waves (windsea.rs): each one's start; and for the shader a sheet's side (m), how its tile lies against
 * the wind (radians), its longest and its shortest wave (m), four numbers a sheet
 */
export function windsea_start(): Float32Array;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_boatruns_free: (a: number, b: number) => void;
    readonly __wbg_buoys_free: (a: number, b: number) => void;
    readonly __wbg_craftmesh_free: (a: number, b: number) => void;
    readonly __wbg_craftpack_free: (a: number, b: number) => void;
    readonly __wbg_hullblock_free: (a: number, b: number) => void;
    readonly __wbg_levels_free: (a: number, b: number) => void;
    readonly __wbg_life_free: (a: number, b: number) => void;
    readonly __wbg_plainsurf_free: (a: number, b: number) => void;
    readonly __wbg_reefrock_free: (a: number, b: number) => void;
    readonly __wbg_sea_free: (a: number, b: number) => void;
    readonly __wbg_seanoise_free: (a: number, b: number) => void;
    readonly __wbg_seanoisemade_free: (a: number, b: number) => void;
    readonly __wbg_splashrows_free: (a: number, b: number) => void;
    readonly __wbg_wavesums_free: (a: number, b: number) => void;
    readonly boatruns_along: (a: number) => [number, number];
    readonly boatruns_boxes_ptr: (a: number) => number;
    readonly boatruns_frame: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly boatruns_last: (a: number, b: number) => [number, number];
    readonly boatruns_new: () => number;
    readonly boatruns_paintings: (a: number) => [number, number];
    readonly boatruns_place_ptr: (a: number) => number;
    readonly boatruns_rides: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly boatruns_round_ptr: (a: number) => number;
    readonly boatruns_set: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly boatruns_sizes: () => [number, number];
    readonly boatruns_spray: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => number;
    readonly boatruns_spray_ptr: (a: number) => number;
    readonly boatruns_tiles_ptr: (a: number) => number;
    readonly boatruns_trail_ptr: (a: number) => number;
    readonly buoys_at_ptr: (a: number) => number;
    readonly buoys_beach: (a: number, b: number, c: number) => void;
    readonly buoys_calm: (a: number, b: number, c: number) => void;
    readonly buoys_floaters: (a: number, b: number, c: number) => void;
    readonly buoys_new: (a: number) => number;
    readonly buoys_noise: (a: number, b: number, c: number, d: number) => void;
    readonly buoys_off: (a: number, b: number, c: number) => void;
    readonly buoys_rate_ptr: (a: number) => number;
    readonly buoys_step: (a: number, b: number, c: number) => void;
    readonly buoys_surf: (a: number, b: number, c: number) => void;
    readonly buoys_under_way: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly buoys_wave_ptr: (a: number) => number;
    readonly buoys_waves: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => void;
    readonly buoys_wind: (a: number, b: number, c: number) => void;
    readonly craftmesh_bounds: (a: number) => [number, number];
    readonly craftmesh_colours: (a: number) => [number, number];
    readonly craftmesh_indices: (a: number) => [number, number];
    readonly craftmesh_kit: (a: number) => [number, number];
    readonly craftmesh_normals: (a: number) => [number, number];
    readonly craftmesh_places: (a: number) => [number, number];
    readonly craftmesh_uvs: (a: number) => [number, number];
    readonly craftpack_far: (a: number) => [number, number];
    readonly craftpack_hull: (a: number, b: number) => [number, number];
    readonly craftpack_make: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly craftpack_new: (a: number, b: number) => number;
    readonly froth_plate: (a: number) => [number, number];
    readonly froth_sizes: () => [number, number];
    readonly grid_indices: (a: number) => [number, number];
    readonly grid_vertices: (a: number, b: number, c: number, d: number) => [number, number];
    readonly hullblock_follow: (a: number, b: number, c: number) => void;
    readonly hullblock_frame: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => number;
    readonly hullblock_new: () => number;
    readonly hullblock_place: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly hullblock_ptr: (a: number) => number;
    readonly hullblock_ride: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly hullblock_set: (a: number, b: number, c: number) => void;
    readonly hullblock_sizes: () => [number, number];
    readonly levels_add: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number) => number;
    readonly levels_changed: (a: number, b: number) => number;
    readonly levels_count: (a: number, b: number, c: number) => number;
    readonly levels_go: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => number;
    readonly levels_new: () => number;
    readonly levels_pick: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly levels_ptr: (a: number, b: number, c: number, d: number) => number;
    readonly levels_put: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly levels_ride: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => void;
    readonly levels_streams: () => [number, number];
    readonly levels_whose: (a: number, b: number, c: number, d: number) => number;
    readonly life_about: (a: number, b: number) => [number, number];
    readonly life_area: (a: number, b: any, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => number;
    readonly life_areas: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
    readonly life_drop_area: (a: number, b: number) => void;
    readonly life_kinds: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => void;
    readonly life_len: (a: number) => number;
    readonly life_meadow: (a: number, b: number) => number;
    readonly life_nearest: (a: number, b: any, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number) => [number, number];
    readonly life_new: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number) => number;
    readonly life_out: (a: number) => number;
    readonly life_reef: (a: number, b: number) => number;
    readonly life_reset: (a: number) => void;
    readonly life_said: (a: number, b: number) => number;
    readonly life_select: (a: number, b: any, c: number, d: number, e: number, f: number) => void;
    readonly life_show: (a: number, b: any, c: number, d: number, e: number, f: number, g: number, h: number) => [number, number];
    readonly life_tops: (a: number, b: number, c: number, d: number) => void;
    readonly life_unpin: (a: number) => void;
    readonly plainsurf_beach: (a: number, b: number, c: number) => void;
    readonly plainsurf_bed: (a: number) => [number, number];
    readonly plainsurf_coast_texels: (a: number, b: number, c: number) => void;
    readonly plainsurf_ease: (a: number) => number;
    readonly plainsurf_film: (a: number, b: number, c: number) => number;
    readonly plainsurf_film_ptr: (a: number) => number;
    readonly plainsurf_looks: (a: number) => number;
    readonly plainsurf_map: (a: number) => number;
    readonly plainsurf_mid_x: (a: number) => number;
    readonly plainsurf_mid_y: (a: number) => number;
    readonly plainsurf_new: () => number;
    readonly plainsurf_period: (a: number) => number;
    readonly plainsurf_ripples: (a: number) => [number, number];
    readonly plainsurf_set_coast: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => void;
    readonly plainsurf_size: () => [number, number];
    readonly plainsurf_step: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly plainsurf_tables: (a: number) => number;
    readonly plainsurf_waves: (a: number) => number;
    readonly reefrock_colours: (a: number, b: number) => [number, number];
    readonly reefrock_ext: (a: number, b: number) => [number, number];
    readonly reefrock_indices: (a: number, b: number) => [number, number];
    readonly reefrock_new: (a: number) => number;
    readonly reefrock_normals: (a: number, b: number) => [number, number];
    readonly reefrock_places: (a: number, b: number) => [number, number];
    readonly reefrock_step: (a: number, b: number) => number;
    readonly reefrock_top: (a: number, b: number) => number;
    readonly reefrock_tops: (a: number) => [number, number];
    readonly ribbon_indices: (a: number, b: number) => [number, number];
    readonly ribbon_vertices: (a: number, b: number, c: number, d: number) => [number, number];
    readonly sea_apart: (a: number, b: number) => void;
    readonly sea_ask_block: (a: number, b: number) => number;
    readonly sea_block_ptr: (a: number) => number;
    readonly sea_block_size: () => number;
    readonly sea_blocks_a_side: () => number;
    readonly sea_coast_texels: (a: number, b: number, c: number) => void;
    readonly sea_frame: (a: number) => void;
    readonly sea_height: (a: number, b: number, c: number) => number;
    readonly sea_in_ptr: (a: number) => number;
    readonly sea_indices: (a: number, b: number) => [number, number];
    readonly sea_level: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly sea_lod_along: (a: number) => [number, number];
    readonly sea_lod_draws: (a: number) => number;
    readonly sea_lod_indices: (a: number) => [number, number];
    readonly sea_lod_pieces: (a: number) => number;
    readonly sea_new: (a: number, b: number, c: number, d: number) => number;
    readonly sea_origin: (a: number, b: number, c: number) => void;
    readonly sea_out_ptr: (a: number) => number;
    readonly sea_runs_ptr: (a: number) => number;
    readonly sea_set_cells: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => void;
    readonly sea_set_coast: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => void;
    readonly sea_surf_beach: (a: number, b: number, c: number) => void;
    readonly sea_surf_bed: (a: number) => [number, number];
    readonly sea_surf_map: (a: number) => number;
    readonly sea_surf_on: (a: number, b: number) => void;
    readonly sea_surf_size: () => [number, number];
    readonly sea_surf_state: (a: number) => [number, number];
    readonly sea_surf_tables: (a: number) => number;
    readonly sea_surf_waves: (a: number) => number;
    readonly sea_table_ptr: (a: number) => number;
    readonly sea_wash_in: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly sea_wash_laid: (a: number) => number;
    readonly sea_wash_out: (a: number) => [number, number];
    readonly sea_wash_ptr: (a: number) => number;
    readonly sea_wash_sent: (a: number) => number;
    readonly seanoise_all: (a: number) => [number, number];
    readonly seanoise_field: (a: number, b: number, c: number, d: number) => void;
    readonly seanoise_new: (a: number) => number;
    readonly seanoisemade_gravity: (a: number) => [number, number];
    readonly seanoisemade_heights: (a: number) => [number, number];
    readonly seanoisemade_new: () => number;
    readonly seanoisemade_numbers: (a: number) => [number, number];
    readonly seanoisemade_pattern: (a: number) => [number, number];
    readonly seanoisemade_ripple_height: (a: number) => [number, number];
    readonly seanoisemade_ripples: (a: number) => [number, number];
    readonly shore_field: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number];
    readonly shore_near: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => [number, number];
    readonly shore_shelf: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number) => [number, number];
    readonly splashrows_clear: (a: number) => void;
    readonly splashrows_lay: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly splashrows_live: (a: number, b: number) => number;
    readonly splashrows_new: (a: number, b: number, c: number) => number;
    readonly splashrows_rain_ground: (a: number) => number;
    readonly splashrows_rain_high: (a: number, b: number, c: number) => number;
    readonly splashrows_rain_places: (a: number, b: number, c: number) => number;
    readonly splashrows_raise: (a: number) => void;
    readonly splashrows_row_ptr: (a: number, b: number) => number;
    readonly splashrows_spots: (a: number, b: number, c: number) => number;
    readonly splashrows_spots_ptr: (a: number) => number;
    readonly splashrows_stage: (a: number, b: number) => number;
    readonly splashrows_take: (a: number, b: number, c: number) => void;
    readonly splashrows_until: (a: number) => number;
    readonly view_none: () => void;
    readonly view_set: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number) => void;
    readonly wavesums_frame: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number, p: number, q: number, r: number) => void;
    readonly wavesums_len: () => number;
    readonly wavesums_new: () => number;
    readonly wavesums_ptr: (a: number) => number;
    readonly windsea_sheets: () => [number, number];
    readonly windsea_start: () => [number, number];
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
