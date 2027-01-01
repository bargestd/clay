/* tslint:disable */
/* eslint-disable */

/**
 * `signs`: middle (3), way along (2), width, height, which; `lamps`: place, kind (0 pendant, 1 under a canopy, 2 in a low ceiling, 3 in a booth); `cams`: the security cameras (place, the way each looks, how far down)
 */
export class Hall {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * the security cameras: place (3), the way each looks (degrees, as the page's `faces`), how far up or down
     */
    cams(): Float32Array;
    /**
     * what carries one who stands there: metres a second across and along
     */
    carried(x: number, y: number, z: number): Float32Array;
    colours(k: number): Uint8Array;
    deck_at(y: number): number;
    edit_at(k: number, i: number): Float32Array;
    edit_box(k: number): Float32Array;
    /**
     * all that differs from how it was made, twenty floats each: part, which, from which, there or not, where
     */
    edit_changed(): Float32Array;
    edit_fixed(k: number): boolean;
    /**
     * which one it was first made from, and where that stood when the terminal was made
     */
    edit_from(k: number, i: number): number;
    /**
     * the number a new one of a part gets
     */
    edit_next(k: number): number;
    edit_on(k: number, i: number): boolean;
    /**
     * its things made ready to be edited; `boxes`: six floats a part where the page has a model of its own for it (least, most), else zeros
     */
    edit_open(boxes: Float32Array): void;
    /**
     * the nearest thing on a ray (its way one metre long) before `far`: how far, which part, which one; nothing: empty
     */
    edit_pick(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, far: number): Float32Array;
    /**
     * one set so: where, from which it was made, there or not. The part's places follow
     */
    edit_put(k: number, i: number, from: number, on: boolean, m: Float32Array): void;
    /**
     * (asked of the hall whose walk is everybody's) what bars the way at a thing goes where it goes. `key`: the thing; `from`: the one it was made from, which stood at `was`; `b` its own box
     */
    edit_walk(key: number, from: number, was: Float32Array, b: Float32Array, on: boolean, m: Float32Array): void;
    /**
     * how far a ray goes before a wall or a floor
     */
    edit_wall(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number): number;
    edit_was(k: number, i: number): Float32Array;
    /**
     * how high the floor under a place is, a slope's own foot aside (the mirror's plane)
     */
    floor_at(x: number, y: number, z: number): number;
    /**
     * where its plants stand, a matrix each: 0 a metre of the mall's hedge (along the islands' tops, in the troughs), 1 and 2 the two strelitzias in the gallery's pots, 3 a fern in the tall vases, 4 the monstera in its own pot
     */
    greens(kind: number): Float32Array;
    index(k: number): Uint32Array;
    /**
     * another part's floors, what stands on them and its lifts walked with this one's: the terminal is one building
     */
    join(o: Hall): void;
    lamps(): Float32Array;
    leaf_place(i: number, k: number): Float32Array;
    /**
     * the lift's button looked at, or the one a hand near it would press (its lift times 16, and which): -1 none
     */
    lift_aim(x: number, y: number, z: number, dx: number, dy: number, dz: number): number;
    /**
     * where the cabin's model stands when it is at the lower floor (src/mall/home.ts `lift`), and the lift's middle
     */
    lift_cabin(i: number): Float32Array;
    /**
     * the leaf that is the cabin
     */
    lift_car(i: number): number;
    /**
     * does the lift stand open at one's own floor, or is one in it (what the page says)
     */
    lift_in(x: number, y: number, z: number): boolean;
    lift_leaves(i: number): number;
    lift_lit(i: number): number;
    /**
     * a lift's own shapes: 0 its shaft, then its leaves (the last of them the cabin's own fittings), then what lights up
     */
    lift_piece(i: number, k: number): Piece;
    lift_press(k: number): void;
    lift_signs(i: number): Uint8Array;
    lifts(): number;
    /**
     * the lifts `dt` later, who is about at `who` (x, y, z of their feet): each leaf that moved, as its lift, its number and its place (18 numbers)
     */
    lifts_step(dt: number, who: Float32Array): Float32Array;
    constructor(which: number, level: number);
    normals(k: number): Int8Array;
    part_name(k: number): string;
    part_places(k: number): Float32Array;
    /**
     * whether a part never rests (steps, a belt's plates, what rides on it)
     */
    part_runs(k: number): boolean;
    parts(): number;
    /**
     * a part's places where they lie in this module's memory: address and how many numbers
     */
    place_at(k: number): number;
    place_long(k: number): number;
    /**
     * where a part with no shape of its own stands, a matrix each: the mall's models are drawn there
     */
    places_of(name: string): Float32Array;
    /**
     * 0 the shell, 1 its glass, 2 the roof's steel, 3 its panes of sky, then the parts, then the parts from farther off
     */
    positions(k: number): Float32Array;
    /**
     * the screens that show them: middle (3), width, height, all facing the hall (-x)
     */
    screens(): Float32Array;
    /**
     * the mall's branches: nine numbers each (gallery.rs `shop`)
     */
    shops(): Float32Array;
    /**
     * an eye in a room whose door is shut: as far as it can see there (m); 0 where it sees on
     */
    shut_in(x: number, y: number, z: number): number;
    signs(): Float32Array;
    /**
     * what stands in them, walked round too: from, to and the floor (accra-mall lib.rs `branch_walls`)
     */
    stands(s: Float32Array): void;
    /**
     * a step of a body `r` wide from a place, its feet at z: where it ends (x, y, z), slid along what it meets
     */
    step(x: number, y: number, z: number, dx: number, dy: number, r: number): Float32Array;
    /**
     * `dt` seconds later, the eye at a place and others' feet at `who` (x, y, z each): which parts have moved, a bit each (0 to 31), the fourth whether a door did
     */
    tick(dt: number, x: number, y: number, z: number, who: Float32Array): Uint32Array;
}

export class Job {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * `room` its least corner and its most; `n` points each way, the outer ones `inset` in from the walls; `defs` the lamps to trace (placed.rs DEF)
     */
    constructor(room: Float32Array, nx: number, ny: number, nz: number, inset: number, defs: Float32Array, bounces: number);
    /**
     * every point's answers: for each lamp 12 numbers (red's mean and lean, green's, blue's; lux for a lumen), then the sky's four (1: all of it).
     * Points inside something take their neighbours' answer
     */
    out(shut: number): Float32Array;
    points(): number;
    /**
     * `more` paths from every point, with the doors open (0) or shut (1); how many there are now
     */
    run(t: Tracer, shut: number, more: number): number;
}

/**
 * The page's side: the rooms' kept answers, and what they add up to now
 */
export class Mixer {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * what is kept (bytes)
     */
    bytes(): number;
    /**
     * only these lamps kept
     */
    keep(id: number, keys: Float32Array): void;
    /**
     * The room as it is lit now (`defs` as the light system has them, each with how strong its bounce is after DEF - 1): whether it changed since last
     * time by enough to see. `door` 0 open to 1 shut; `units` what a lux is in the picture. The numbers are at `ptr`: four blocks of the points
     * (red, green, blue, the sky), four half floats a point
     */
    mix(id: number, defs: Float32Array, time: number, hour: number, night: boolean, door: number, units: number): boolean;
    constructor();
    ptr(id: number): number;
    /**
     * a trace's answers (`Job.out`) for these lamps (their keys), in place of what was kept of them
     */
    put(id: number, shut: number, keys: Float32Array, data: Float32Array): void;
    /**
     * a room begun again, with nothing kept
     */
    room(id: number, points: number, flat: boolean): void;
}

/**
 * a shape handed over once
 */
export class Piece {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    colours(): Uint8Array;
    index(): Uint32Array;
    normals(): Int8Array;
    positions(): Float32Array;
}

export class Tracer {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * a model's triangles where it stands (`mat` three's, sixteen; no `index`: every three corners), of one colour; `when` 0 always there, 1 with the
     * doors open, 2 with them shut. Then `ready`
     */
    add(pos: Float32Array, index: Uint32Array, mat: Float32Array, rgb: Float32Array, when: number): void;
    constructor(pos: Float32Array, rgb: Float32Array, when: Uint8Array);
    /**
     * Six numbers, a room's least and most corner, found from a place in it: out from it each way to what is met (the middle of many looks, so a
     * table or a doorway does not stand for the wall). `far`: as far as it looks
     */
    propose(x: number, y: number, z: number, far: number): Float32Array;
    /**
     * the tree over what was added; how many triangles
     */
    ready(): number;
}

/**
 * whether an eye there could see what stands on the apron in the oblong from (x0, y0) to (x1, y1). From the check-in hall only through the opening to passport control, and past the ends of the wall
 * behind the shops; from its gallery and from baggage claim and what lies beyond it, not at all. tools/airport/hallapron.mjs holds the pictures with and without against each other
 */
export function apron_seen(x: number, y: number, z: number, x0: number, y0: number, x1: number, y1: number): boolean;

/**
 * the same, for the page: where each aircraft stands
 */
export function gate_door(i: number): Float32Array;

/**
 * a plant that grew in open ground, drawn in at its foot until it stands within `mouth` m of its middle and so comes out of a pot by its mouth; it spreads as it did from 0.6 m up.
 * `pos`: x, y, z and one more each, 1/1024 m, y up
 */
export function gather(pos: Int16Array, mouth: number): Int16Array;

export function masts(): Float32Array;

/**
 * the noise the stuffs are drawn with: the mall's own (accra-mall fields.rs noise_tile), four neighbours in one texel, joining on itself
 */
export function noise(n: number): Uint8Array;

/**
 * which part of the terminal a place is in: 0 the check-in hall with its gallery and the way up, 1 arrivals with the corridor off the aircraft, 2 from passport control to the aircraft
 */
export function place_at(x: number, y: number, z: number): number;

/**
 * which parts are to be drawn for an eye at a place (a bit each): its own, and those an opening to which is in its view (`m`: the picture's matrix times the eye's, the world's axes)
 */
export function seen(x: number, y: number, z: number, m: Float32Array): number;

/**
 * for what flies away from here: the building and its links as boxes (west, south, east, north, foot, top)
 */
export function solid_boxes(): Float32Array;

/**
 * for the page: where each of them stands, and the truck
 */
export function stand_of(k: number): Float32Array;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_hall_free: (a: number, b: number) => void;
    readonly __wbg_job_free: (a: number, b: number) => void;
    readonly __wbg_mixer_free: (a: number, b: number) => void;
    readonly __wbg_piece_free: (a: number, b: number) => void;
    readonly __wbg_tracer_free: (a: number, b: number) => void;
    readonly apron_seen: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => number;
    readonly gate_door: (a: number) => [number, number];
    readonly gather: (a: number, b: number, c: number) => [number, number];
    readonly hall_cams: (a: number) => [number, number];
    readonly hall_carried: (a: number, b: number, c: number, d: number) => [number, number];
    readonly hall_colours: (a: number, b: number) => [number, number];
    readonly hall_deck_at: (a: number, b: number) => number;
    readonly hall_edit_at: (a: number, b: number, c: number) => [number, number];
    readonly hall_edit_box: (a: number, b: number) => [number, number];
    readonly hall_edit_changed: (a: number) => [number, number];
    readonly hall_edit_fixed: (a: number, b: number) => number;
    readonly hall_edit_from: (a: number, b: number, c: number) => number;
    readonly hall_edit_next: (a: number, b: number) => number;
    readonly hall_edit_on: (a: number, b: number, c: number) => number;
    readonly hall_edit_open: (a: number, b: number, c: number) => void;
    readonly hall_edit_pick: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => [number, number];
    readonly hall_edit_put: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
    readonly hall_edit_walk: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number) => void;
    readonly hall_edit_wall: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => number;
    readonly hall_edit_was: (a: number, b: number, c: number) => [number, number];
    readonly hall_floor_at: (a: number, b: number, c: number, d: number) => number;
    readonly hall_greens: (a: number, b: number) => [number, number];
    readonly hall_index: (a: number, b: number) => [number, number];
    readonly hall_join: (a: number, b: number) => void;
    readonly hall_lamps: (a: number) => [number, number];
    readonly hall_leaf_place: (a: number, b: number, c: number) => [number, number];
    readonly hall_lift_aim: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => number;
    readonly hall_lift_cabin: (a: number, b: number) => [number, number];
    readonly hall_lift_car: (a: number, b: number) => number;
    readonly hall_lift_in: (a: number, b: number, c: number, d: number) => number;
    readonly hall_lift_leaves: (a: number, b: number) => number;
    readonly hall_lift_lit: (a: number, b: number) => number;
    readonly hall_lift_piece: (a: number, b: number, c: number) => number;
    readonly hall_lift_press: (a: number, b: number) => void;
    readonly hall_lift_signs: (a: number, b: number) => [number, number];
    readonly hall_lifts: (a: number) => number;
    readonly hall_lifts_step: (a: number, b: number, c: number, d: number) => [number, number];
    readonly hall_new: (a: number, b: number) => number;
    readonly hall_normals: (a: number, b: number) => [number, number];
    readonly hall_part_name: (a: number, b: number) => [number, number];
    readonly hall_part_places: (a: number, b: number) => [number, number];
    readonly hall_part_runs: (a: number, b: number) => number;
    readonly hall_parts: (a: number) => number;
    readonly hall_place_at: (a: number, b: number) => number;
    readonly hall_place_long: (a: number, b: number) => number;
    readonly hall_places_of: (a: number, b: number, c: number) => [number, number];
    readonly hall_positions: (a: number, b: number) => [number, number];
    readonly hall_screens: (a: number) => [number, number];
    readonly hall_shops: (a: number) => [number, number];
    readonly hall_shut_in: (a: number, b: number, c: number, d: number) => number;
    readonly hall_signs: (a: number) => [number, number];
    readonly hall_stands: (a: number, b: number, c: number) => void;
    readonly hall_step: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number];
    readonly hall_tick: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number];
    readonly job_new: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => number;
    readonly job_out: (a: number, b: number) => [number, number];
    readonly job_points: (a: number) => number;
    readonly job_run: (a: number, b: number, c: number, d: number) => number;
    readonly masts: () => [number, number];
    readonly mixer_bytes: (a: number) => number;
    readonly mixer_keep: (a: number, b: number, c: number, d: number) => void;
    readonly mixer_mix: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => number;
    readonly mixer_new: () => number;
    readonly mixer_ptr: (a: number, b: number) => number;
    readonly mixer_put: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
    readonly mixer_room: (a: number, b: number, c: number, d: number) => void;
    readonly noise: (a: number) => [number, number];
    readonly piece_colours: (a: number) => [number, number];
    readonly piece_index: (a: number) => [number, number];
    readonly piece_normals: (a: number) => [number, number];
    readonly piece_positions: (a: number) => [number, number];
    readonly place_at: (a: number, b: number, c: number) => number;
    readonly seen: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly solid_boxes: () => [number, number];
    readonly stand_of: (a: number) => [number, number];
    readonly tracer_add: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number) => void;
    readonly tracer_new: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly tracer_propose: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly tracer_ready: (a: number) => number;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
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
