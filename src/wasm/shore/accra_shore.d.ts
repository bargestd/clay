/* tslint:disable */
/* eslint-disable */

export class Boats {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * all of them told again (what draws them was made again)
     */
    again(): void;
    /**
     * where the first of a boat's side is along a ray, between `from` and `to` m, whether the sea is over it or not: a click on her. (The
     * place where the ray first comes near her is short of her side, and above it where she is looked down on: a hole made there stood a
     * hand higher than the click, 24 Dec 2026.) Below her waterline she curves away under the sea, and the ray of a click a hand under it
     * passes beneath her: the plank it comes nearest is the one meant. Empty: no boat is on it
     */
    along(boats: Float32Array, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, from: number, to: number): Float64Array;
    /**
     * she was put elsewhere (the editor's drag): her matrix as she stands with nothing wrong
     */
    base(boat: number, m: Float32Array): void;
    /**
     * what the ship's program cuts out of her side and paints round it, in fours: how many holes, whether her engine is off, her
     * scale along and across; her scale up, half her width by the engine and how that changes along her, her engine's place;
     * then three fours a hole: where along her (m), its radius, how many times as long, its seed; half her width there, her keel,
     * and how each changes along her; her sides' top and its change, the way round her, and metres a radian of that. In a hull that is
     * not round, its seed less than 0 by 1 more; how high it is, how far to her +z side, and how each changes along her; the way straight
     * out of her there (up, to her +z side), and how far in it goes
     */
    cuts(boat: number): Float32Array;
    /**
     * a frame of it in one call (`step`, then every one's `moved` and the near ones' `pose`): how many are near and how many stand
     * otherwise, as near + 256 x those. `riding`: by what `ride` told, else by the clock's slow swell
     */
    frame(dt: number, t: number, x: number, z: number, tide: number, most: number, riding: boolean): number;
    /**
     * which of `boats` (a kind and a matrix each) a place of the world is on, where along her and round her, and how far off her side it
     * is (m); empty: none is near
     */
    hit(boats: Float32Array, x: number, y: number, z: number): Float64Array;
    /**
     * how she is: her state, the water in her (m3), what more of it comes a second (m3), how full (0..1), how far down she is (m)
     */
    how(boat: number): Float32Array;
    /**
     * a kind of hull (HULL), before any boat of it
     */
    hull(kind: number, data: Float32Array): void;
    jets_ptr(): number;
    near_ptr(): number;
    constructor();
    poses_ptr(): number;
    read(): number;
    /**
     * how the sea moves one of them: heave, pitch, roll, when, and their rates (the place worker's)
     */
    ride(boat: number, v: Float32Array): void;
    rim_bytes(): number;
    /**
     * her holes' ragged edges, from her outside to her inside, with their splinters, and the boards nailed over the plugged ones:
     * triangles in her model's frame, how many corners. In `read` all their places, then their normals, then where each lies on the
     * kit's wood; in `rim_bytes` all their colours (3), then the kit's picture (4)
     */
    rims(boat: number): number;
    /**
     * the boats there are and their holes. One already here (by her key) goes on as she is, unless how much water she starts with
     * was changed; a new one with an open hole is where she would have ended by now (`settled`), or starts from nothing
     */
    set(rows: Float32Array, holes: Float32Array, settled: boolean): void;
    /**
     * the water in her as a sheet in her model's frame, 25 along by 7 across: x, y, z, how deep it is there and how foamy; then a tube
     * of water a pouring hole. Nothing where she is dry, or going down, when the sea's own water stands in her
     */
    sheet(boat: number): number;
    /**
     * numbers a boat, a hole, most holes in one, numbers a place of the near and a telling of one that moved
     */
    static sizes(): Uint32Array;
    /**
     * a place on the outside of a hull of a kind that stands as `m`, `t` along her and `a` round her, and the way out of her there, in the world
     */
    spot(kind: number, m: Float32Array, t: number, a: number): Float64Array;
    /**
     * what spouts in through the near boats' holes since last asked: groups of drops for the page's splashes (their twelve numbers:
     * splash.rs), about (ox, oz)
     */
    spouts(t: number, ox: number, oz: number): number;
    stands_ptr(): number;
    /**
     * `dt` s on, for an eye at (x, z), the nearest `most` in full; gives how many of them are near (their places in `near`)
     */
    step(dt: number, t: number, x: number, z: number, tide: number, most: number): number;
    /**
     * she is struck: a hole of radius `r` (m) at t along her and a round her, `long` times as long. One near another joins it.
     * Gives her holes as they now are (HOLE numbers each, less whose), for the page to keep
     */
    strike(boat: number, t: number, a: number, r: number, long: number): Float32Array;
}

export class Laid {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * what has gone in by `now`, on a square of `n` cells of `cell` m with its corner at (x, z): how many squares of 16 cells
     */
    lay(now: number, x: number, z: number, n: number, cell: number): number;
    /**
     * `most`: squares written in one frame
     */
    constructor(most: number);
    /**
     * the rings of a sheet, about (ox, oz), their times less `epoch`
     */
    put(a: Float32Array, ox: number, oz: number, epoch: number): void;
    read(): number;
    waiting(): number;
}

export class Plunge {
    free(): void;
    [Symbol.dispose](): void;
    begun(): number;
    begun_ptr(): number;
    bodies_ptr(): number;
    clear(): void;
    /**
     * one drop let go somewhere else (a boat's gunwale, a car's sill in the rain): its radius, and what is under it: water (`wet`) or not
     */
    drip(x: number, y: number, z: number, r: number, level: number, wet: boolean): void;
    drops(): number;
    drops_ptr(): number;
    /**
     * what went in this step (HIT), and the rings begun in it (x, y, z, how high, how wide, foam)
     */
    hits(): number;
    hits_ptr(): number;
    /**
     * a thing let go at (x, y, z), its middle, already falling at `speed`; one of that id goes on from there. `r` half its width, `tall`
     * half its height, `flat` 0 (round underneath) to 1, `dense` its weight against water's, `leak` how much of that it takes on a second
     */
    let_go(id: number, x: number, y: number, z: number, yaw: number, speed: number, r: number, tall: number, flat: number, mass: number, dense: number, leak: number): void;
    many(): number;
    /**
     * `most`: drops in the air at once; `side`: cells a side of the water that moves round a thing (0: none does)
     */
    constructor(most: number, side: number);
    pool_ptr(k: number): number;
    /**
     * how high the sea stands at the `k`th's middle, and how it leans there: its rise a metre east and a metre south
     */
    pool_sea(k: number, level: number, east: number, south: number): void;
    pool_side(): number;
    /**
     * the waters that move: how many there may be, what is told of each (POOL floats), and the `k`th cell by cell: its height, how it leans across and along, its foam (half floats)
     */
    pools(): number;
    pools_ptr(): number;
    rings(): number;
    rings_ptr(): number;
    /**
     * the water's level and the bed's height where the `k`th of them is
     */
    sea(k: number, level: number, bed: number): void;
    sheets(): number;
    sheets_ptr(): number;
    /**
     * numbers a drop, a sheet, a ring, a thing, a hit; most sheets, most rings; numbers a moving water
     */
    static sizes(): Uint32Array;
    state(id: number): number;
    /**
     * `dt` s on; whether there is anything to draw
     */
    step(dt: number): boolean;
    take(id: number): void;
    /**
     * where water runs off it: places on its lowest edges, in its own frame about its middle (none told: round its underside)
     */
    tips(id: number, at: Float32Array): void;
    /**
     * lifted out of the water from where it lies, or, held over it, let go again
     */
    turn(id: number): void;
}

export class Runs {
    free(): void;
    [Symbol.dispose](): void;
    line(): number;
    /**
     * the places' map, ROWS x WIDE texels of four half floats, and its line's six 64-bit floats (`Along`), as of the last step
     */
    map(): number;
    /**
     * `n`: the floats of the block's header and columns
     */
    constructor(n: number);
    /**
     * nine 64-bit floats: the edge now and the furthest it was lately (m up the beach), the last waves' places, how wet
     * the sand is at each, how far up the waves have planed it
     */
    out(): number;
    /**
     * where the block's header and columns are written
     */
    room(): number;
    /**
     * the block in the room, seen from (x, z): whether its water comes within `reach` m (the numbers are told either way:
     * the beach is seen from further off than its window is drawn)
     */
    step(x: number, z: number, reach: number): boolean;
}

/**
 * A wash where no sea runs (the shore's playground on the presets that have none yet, and the tests): a wave every 8.5 s
 * up the sand and back, each its own height, along the columns given (x, z of the waterline and the way up the beach)
 */
export class StandIn {
    free(): void;
    [Symbol.dispose](): void;
    block(): number;
    len(): number;
    constructor(cols: Float32Array);
    /**
     * the water at `t` s, a metre between two columns
     */
    step(t: number): void;
}

export class Touches {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * how deep the water is over a square from (x0, z0), `n` x `n` places `cell` m apart, as last told (0: none there)
     */
    deeps(x0: number, z0: number, cell: number, n: number): Float32Array;
    /**
     * something of `mass` kg and `wide` m going in at `speed` m/s at a world place, `now`; false where there is no water
     */
    dropped(x: number, z: number, mass: number, speed: number, wide: number, now: number): boolean;
    /**
     * all prints forgotten ("Clear prints")
     */
    forget(): void;
    /**
     * the prints made in play inside an outline (x, z world m) forgotten
     */
    forget_in(ring: Float32Array): void;
    /**
     * the prints made since they were last asked for, `INST` floats each about the ring's origin (`origin`): how many
     */
    fresh(): number;
    /**
     * the last `most` records are kept (a power of two)
     */
    constructor(most: number);
    /**
     * the ring's origin (world m, x and z)
     */
    origin(): Float64Array;
    /**
     * how many prints so far
     */
    printed(): number;
    /**
     * prints are kept from now on: the last `most` (a power of two), each `life` seconds; the pictures' squares (two a picture) and
     * the shapes (SHAPE floats each)
     */
    prints(most: number, life: number, squares: Float32Array, shapes: Float32Array): void;
    /**
     * where a list of `n` records of 32 bytes, its header one of them, is to be written
     */
    room(n: number): number;
    /**
     * where the sea block's `n` floats are to be written
     */
    sea_room(n: number): number;
    /**
     * where the last answer lies
     */
    sheet(): number;
    /**
     * the records from number `from` on (those still kept), after a header as the writers' (origin, how many)
     */
    since(from: number): Uint32Array;
    /**
     * the Splash points: x, y, z (world m), how high (m), how often (s), 1 tied to the surf; six floats each
     */
    splash_points(p: Float64Array, now: number): void;
    splash_sheet(): number;
    /**
     * what there is to draw, put one after another in `splash_sheet`: groups of drops, crowns, rings, dark spots, clouds of sand (how many of each)
     */
    splashed(): Uint32Array;
    /**
     * Quality.shoreSplash: how many groups of drops one splash may have, and whether the big ones throw a crown (0: none of this)
     * `fine`: what is dropped is drawn by the page itself (Quality.shoreDrops)
     * `stirs`: the sand stirred up under the water is told of too (Quality.shoreCloud)
     */
    splashing(most: number, crowns: boolean, fine: boolean, stirs: boolean): void;
    /**
     * the points whose time has come (`near` m about (x, z)); the surf's go as the wash turns to run up, at least `every` apart
     */
    spout(x: number, z: number, near: number, now: number): void;
    /**
     * the list in `room` put in, sent at `now` (s, this worker's clock); how many
     */
    take(now: number): number;
    /**
     * how many of the last answer (`within`) were the tracks', at its front
     */
    theirs(): number;
    /**
     * how many so far, how many the writers had no room for, then how many of each kind (0 to 7) from each writer (0 to 3)
     */
    told(): Uint32Array;
    /**
     * the tracks laid by hand: their lines (x, z, the ground's height; one after another), where each begins and the
     * end, and eight floats each (`lay`). They stay as they are until the wash takes them
     */
    tracks(pts: Float32Array, start: Uint32Array, sets: Float32Array): number;
    /**
     * The block in the room is the water at `now` (this worker's clock): what it runs over goes. How many prints went, or
     * went by half
     */
    washed(now: number): number;
    /**
     * the water at a world place as last told: depth (m; 0 none), speed, its surface's height
     */
    water(x: number, z: number): Float32Array;
    /**
     * The prints that reach into the strips of ground given (x0, z0, x1, z1 each, metres about (ox, oz)), oldest first,
     * as they are at `now`; about (ox, oz). Those still to be given fresh are left out: they come
     */
    within(ox: number, oz: number, strips: Float32Array, now: number): number;
}

export class TurfMap {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * A window of `n` x `n` texels of `s` m from its west and north corner (x0, z0), `band` m either side of an outline.
     * A row is `n` texels of two bytes, then `n` more: the distance (128 at the outline, more inside; `band` m at 1 and
     * 255) and the sharpness; then the patch whose outline it is (0: none near and no patch here) and the patch on its
     * other side (0: the ground's own). Two blocks side by side in a two-byte texture.
     */
    draw(x0: number, z0: number, s: number, n: number, band: number): Uint8Array;
    constructor();
    /**
     * the patches: their outlines one after another (x, z: world m), where each begins (and the end), each node's
     * sharpness (0 natural .. 1 sharp), each patch's slot (1 ..)
     */
    set(pts: Float32Array, start: Uint32Array, sharp: Float32Array, slots: Uint8Array): void;
}

export class Wade {
    free(): void;
    [Symbol.dispose](): void;
    at(): number;
    /**
     * `n`: the floats of the sea block
     */
    constructor(n: number);
    out(): number;
    room(): number;
    /**
     * the first `n` of those told: how many of them stand in water, theirs first in `out`, the rest nought
     */
    step(n: number): number;
}

export class Wrack {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * the pieces within `reach` of (x, z), the nearest `most` of them: how many floats, written at `sheet`: how many of
     * each piece there are (`KINDS` of them), then the pieces, one kind after another
     */
    near(x: number, z: number, reach: number, most: number): number;
    constructor();
    /**
     * the lines (x, z world m, one after another), where each begins and the end, and four floats a line: half its width,
     * pieces a metre of it, how broken up, its dice; `weights`: how many of each piece there are, against the others
     */
    set(pts: Float32Array, start: Uint32Array, lines: Float32Array, weights: Float32Array): void;
    sheet(): number;
}

/**
 * a mesh's triangles sorted by group: `of` each point's group (a triangle's is its first point's), `groups` of them; first how many indices each has
 */
export function by_group(idx: Uint32Array, of: Uint8Array, groups: number): Uint32Array;

/**
 * up to `n` places water drips from: where its underside comes lowest within a hand or so, and round its overhangs' edges; x, y, z each
 */
export function drip_points(pos: Float32Array, idx: Uint32Array, n: number, seed: number): Float32Array;

/**
 * a coconut in its husk lying on its side, about its middle, `r` m to its sides: a little longer than wide, three soft ridges along it,
 * drawn in to the stem's end and dented there. As `stone`, then where each corner is in the picture of one (-1 to 1 about its middle:
 * either half has the whole of it, so there is no seam)
 */
export function husk(r: number, seed: number): Float32Array;

/**
 * the patches' outlines set in their map as `TurfMap.set` takes them, but where `half` is over 0 the points given are a line,
 * and its outline is `half` metres either side of it
 */
export function outlines(map: TurfMap, pts: Float32Array, start: Uint32Array, sharp: Float32Array, slots: Uint8Array, half: Float32Array): void;

/**
 * a stone about its middle, some `r` m to its sides: a ball cut flat by planes, its edges worn, its faces uneven: the places of the
 * corners of its 5,120 triangles (x, y, z each), then the way each faces
 */
export function stone(r: number, seed: number): Float32Array;

/**
 * `n` places on the faces the sky sees, as likely as there is of each seen from above: x, y, z and the way it faces, six floats each
 */
export function strike_points(pos: Float32Array, idx: Uint32Array, n: number, seed: number): Float32Array;

/**
 * a tile of `n` x `n` of `many` crossing waves (the sketch's own): its slopes across and along, how steep it is, its curving, in steps
 * of 1/255 about the middle, six times its spread from one end to the other
 */
export function waves_tile(n: number, many: number, lo: number, hi: number, spread: number, seed: number): Uint8Array;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_boats_free: (a: number, b: number) => void;
    readonly __wbg_laid_free: (a: number, b: number) => void;
    readonly __wbg_plunge_free: (a: number, b: number) => void;
    readonly __wbg_runs_free: (a: number, b: number) => void;
    readonly __wbg_standin_free: (a: number, b: number) => void;
    readonly __wbg_touches_free: (a: number, b: number) => void;
    readonly __wbg_turfmap_free: (a: number, b: number) => void;
    readonly __wbg_wade_free: (a: number, b: number) => void;
    readonly __wbg_wrack_free: (a: number, b: number) => void;
    readonly boats_again: (a: number) => void;
    readonly boats_along: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number) => [number, number];
    readonly boats_base: (a: number, b: number, c: number, d: number) => void;
    readonly boats_cuts: (a: number, b: number) => [number, number];
    readonly boats_frame: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => number;
    readonly boats_hit: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number];
    readonly boats_how: (a: number, b: number) => [number, number];
    readonly boats_hull: (a: number, b: number, c: number, d: number) => void;
    readonly boats_jets_ptr: (a: number) => number;
    readonly boats_near_ptr: (a: number) => number;
    readonly boats_new: () => number;
    readonly boats_poses_ptr: (a: number) => number;
    readonly boats_read: (a: number) => number;
    readonly boats_ride: (a: number, b: number, c: number, d: number) => void;
    readonly boats_rim_bytes: (a: number) => number;
    readonly boats_rims: (a: number, b: number) => number;
    readonly boats_set: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly boats_sheet: (a: number, b: number) => number;
    readonly boats_sizes: () => [number, number];
    readonly boats_spot: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number];
    readonly boats_spouts: (a: number, b: number, c: number, d: number) => number;
    readonly boats_stands_ptr: (a: number) => number;
    readonly boats_step: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => number;
    readonly boats_strike: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number];
    readonly by_group: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly drip_points: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number];
    readonly husk: (a: number, b: number) => [number, number];
    readonly laid_lay: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly laid_new: (a: number) => number;
    readonly laid_put: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly laid_read: (a: number) => number;
    readonly laid_waiting: (a: number) => number;
    readonly outlines: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number) => void;
    readonly plunge_begun: (a: number) => number;
    readonly plunge_begun_ptr: (a: number) => number;
    readonly plunge_bodies_ptr: (a: number) => number;
    readonly plunge_clear: (a: number) => void;
    readonly plunge_drip: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
    readonly plunge_drops: (a: number) => number;
    readonly plunge_drops_ptr: (a: number) => number;
    readonly plunge_hits: (a: number) => number;
    readonly plunge_hits_ptr: (a: number) => number;
    readonly plunge_let_go: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number) => void;
    readonly plunge_many: (a: number) => number;
    readonly plunge_new: (a: number, b: number) => number;
    readonly plunge_pool_ptr: (a: number, b: number) => number;
    readonly plunge_pool_sea: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly plunge_pool_side: (a: number) => number;
    readonly plunge_pools: (a: number) => number;
    readonly plunge_pools_ptr: (a: number) => number;
    readonly plunge_rings: (a: number) => number;
    readonly plunge_rings_ptr: (a: number) => number;
    readonly plunge_sea: (a: number, b: number, c: number, d: number) => void;
    readonly plunge_sheets: (a: number) => number;
    readonly plunge_sheets_ptr: (a: number) => number;
    readonly plunge_sizes: () => [number, number];
    readonly plunge_state: (a: number, b: number) => number;
    readonly plunge_step: (a: number, b: number) => number;
    readonly plunge_take: (a: number, b: number) => void;
    readonly plunge_tips: (a: number, b: number, c: number, d: number) => void;
    readonly plunge_turn: (a: number, b: number) => void;
    readonly runs_line: (a: number) => number;
    readonly runs_map: (a: number) => number;
    readonly runs_new: (a: number) => number;
    readonly runs_out: (a: number) => number;
    readonly runs_room: (a: number) => number;
    readonly runs_step: (a: number, b: number, c: number, d: number) => number;
    readonly standin_block: (a: number) => number;
    readonly standin_len: (a: number) => number;
    readonly standin_new: (a: number, b: number) => number;
    readonly standin_step: (a: number, b: number) => void;
    readonly stone: (a: number, b: number) => [number, number];
    readonly strike_points: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number];
    readonly touches_deeps: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly touches_dropped: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => number;
    readonly touches_forget: (a: number) => void;
    readonly touches_forget_in: (a: number, b: number, c: number) => void;
    readonly touches_fresh: (a: number) => number;
    readonly touches_new: (a: number) => number;
    readonly touches_origin: (a: number) => [number, number];
    readonly touches_printed: (a: number) => number;
    readonly touches_prints: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
    readonly touches_room: (a: number, b: number) => number;
    readonly touches_sea_room: (a: number, b: number) => number;
    readonly touches_sheet: (a: number) => number;
    readonly touches_since: (a: number, b: number) => [number, number];
    readonly touches_splash_points: (a: number, b: number, c: number, d: number) => void;
    readonly touches_splash_sheet: (a: number) => number;
    readonly touches_splashed: (a: number) => [number, number];
    readonly touches_splashing: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly touches_spout: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly touches_take: (a: number, b: number) => number;
    readonly touches_theirs: (a: number) => number;
    readonly touches_told: (a: number) => [number, number];
    readonly touches_tracks: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => number;
    readonly touches_washed: (a: number, b: number) => number;
    readonly touches_water: (a: number, b: number, c: number) => [number, number];
    readonly touches_within: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly turfmap_draw: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number];
    readonly turfmap_new: () => number;
    readonly turfmap_set: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => void;
    readonly wade_at: (a: number) => number;
    readonly wade_new: (a: number) => number;
    readonly wade_out: (a: number) => number;
    readonly wade_room: (a: number) => number;
    readonly wade_step: (a: number, b: number) => number;
    readonly waves_tile: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number];
    readonly wrack_near: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly wrack_new: () => number;
    readonly wrack_set: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => void;
    readonly wrack_sheet: (a: number) => number;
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
