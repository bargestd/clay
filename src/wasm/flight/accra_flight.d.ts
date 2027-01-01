/* tslint:disable */
/* eslint-disable */

export class Flight {
    free(): void;
    [Symbol.dispose](): void;
    air(from: number, speed: number, rough: number): void;
    aloft(x: number, y: number, z: number, heading: number, speed: number, path: number, landing: boolean): void;
    /**
     * the landing lights' beam, twenty numbers, good until the next are asked for
     */
    beam(): number;
    /**
     * the jet's matrix, in three's axes
     */
    body(): number;
    control(k: number): number;
    /**
     * an aircraft's own lamps (lamps.rs `craft`, twelve floats each)
     */
    static craft_lamps(jumbo: boolean): Float32Array;
    crash(): void;
    door(open: boolean): void;
    drag(dx: number, dy: number): void;
    drop_it(): void;
    events(): number;
    /**
     * on foot (aboard.rs): where one is (x, aft, floor, yaw, pitch, the eye over the floor, what is at hand)
     */
    foot(): number;
    grab(): number;
    ground(level: number, east: number, north: number): void;
    /**
     * a frame of the hands: bank, pitch, rudder, lever, brake, trim as the keys have them; `seated`: a pilot is
     */
    hands(dt: number, seated: boolean, bank: number, pitch: number, rudder: number, lever: number, brake: number, trim: number): void;
    /**
     * what is heard of it (sound.rs `Ear::hear`): seventeen numbers
     */
    hear(x: number, y: number, z: number, rx: number, ry: number, rz: number, inside: boolean, runs: boolean, dt: number): number;
    help(): number;
    input(): number;
    /**
     * a runway's lamps (lamps.rs, eight floats each)
     */
    static lamps(x: number, y: number, way: number, long: number, wide: number, level: number): Float32Array;
    letters(wide: Float32Array): void;
    /**
     * how the frame the walls are in lies: its middle and its turn from the east (rad)
     */
    lie(x: number, y: number, turn: number): void;
    look(dt: number): number;
    /**
     * the apron's floodlight masts (field.rs): x, y, the way each faces, in the airport's plan
     */
    static masts(): Float32Array;
    /**
     * met something solid, going so fast (m/s): a walking pace stops it, anything faster wrecks it
     */
    met(speed: number): void;
    /**
     * its middle of weight in the model: aft of the nose, up from the ground
     */
    static middle(): Float32Array;
    constructor();
    notch(by: number): boolean;
    out(): number;
    /**
     * its paint, sixteen floats a piece; and what is solid of the stairs truck and the jumbo, as the physics takes it (field.rs)
     */
    static paint(x: number, y: number, way: number, long: number, wide: number, near: number, far: number): Float32Array;
    static part_table(): Float32Array;
    /**
     * every part as it stands, four numbers each; and what they turn about (fixed): eight each
     */
    parts(): number;
    place(x: number, aft: number, up: number, yaw: number, pitch: number): void;
    /**
     * the pointer at a place in the view (-1 to 1 each way, `wide` the view's width over its height): the control there, or -1
     */
    point(x: number, y: number, wide: number): number;
    pose(): number;
    press(control: number): void;
    pushed(): boolean;
    /**
     * where its nose, tips and tail are: east and north of each; and the roofs there, given back
     */
    reach(): Float64Array;
    rise(): void;
    roofs(at: Float32Array): void;
    /**
     * `dt` seconds on, in steps of 1/120 s (at most a quarter of a second caught up)
     */
    run(dt: number): void;
    runway(x: number, y: number, way: number, long: number, level: number): void;
    /**
     * what the last touched control is and how it stands; what the page is to know (hands.rs `told`)
     */
    said(): string;
    /**
     * the screens' places in their one picture, as shares of it; its size
     */
    static screen_table(): Float32Array;
    /**
     * into a pilot's seat; and out of it
     */
    seat(left: boolean): void;
    set_control(k: number, v: number): void;
    set_help(bits: number): void;
    static solids(jumbo: boolean, e: number, n: number, up: number, turn: number): Float32Array;
    stand(x: number, y: number, heading: number): void;
    stride(right: number, ahead: number): void;
    told(): number;
    top(low: number, high: number): void;
    tower(x: number, y: number, z: number): void;
    /**
     * pushed back by a tug at so many m/s (0: let go); only from standing still
     */
    tug(speed: number): void;
    turn(yaw: number, pitch: number): void;
    view(): number;
    /**
     * what stands about the field: six numbers a box (west, south, east, north, foot, top)
     */
    walls(b: Float32Array): void;
    /**
     * seen from (eye.rs): which way, the looker's own turn (rad), how far; `look` gives the camera's matrix, and its fov
     */
    watch(kind: number, right: number, up: number, far: number): void;
    /**
     * written again: how many plates and letters there are (0: nothing has changed)
     */
    write(): number;
    written(): number;
    zoom(k: number): void;
}

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_flight_free: (a: number, b: number) => void;
    readonly flight_air: (a: number, b: number, c: number, d: number) => void;
    readonly flight_aloft: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => void;
    readonly flight_beam: (a: number) => number;
    readonly flight_body: (a: number) => number;
    readonly flight_control: (a: number, b: number) => number;
    readonly flight_craft_lamps: (a: number) => [number, number];
    readonly flight_crash: (a: number) => void;
    readonly flight_door: (a: number, b: number) => void;
    readonly flight_drag: (a: number, b: number, c: number) => void;
    readonly flight_drop_it: (a: number) => void;
    readonly flight_events: (a: number) => number;
    readonly flight_foot: (a: number) => number;
    readonly flight_grab: (a: number) => number;
    readonly flight_ground: (a: number, b: number, c: number, d: number) => void;
    readonly flight_hands: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => void;
    readonly flight_hear: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number) => number;
    readonly flight_help: (a: number) => number;
    readonly flight_input: (a: number) => number;
    readonly flight_lamps: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number];
    readonly flight_letters: (a: number, b: number, c: number) => void;
    readonly flight_lie: (a: number, b: number, c: number, d: number) => void;
    readonly flight_look: (a: number, b: number) => number;
    readonly flight_masts: () => [number, number];
    readonly flight_met: (a: number, b: number) => void;
    readonly flight_middle: () => [number, number];
    readonly flight_new: () => number;
    readonly flight_notch: (a: number, b: number) => number;
    readonly flight_out: (a: number) => number;
    readonly flight_paint: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number];
    readonly flight_part_table: () => [number, number];
    readonly flight_parts: (a: number) => number;
    readonly flight_place: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly flight_point: (a: number, b: number, c: number, d: number) => number;
    readonly flight_pose: (a: number) => number;
    readonly flight_press: (a: number, b: number) => void;
    readonly flight_pushed: (a: number) => number;
    readonly flight_reach: (a: number) => [number, number];
    readonly flight_rise: (a: number) => void;
    readonly flight_roofs: (a: number, b: number, c: number) => void;
    readonly flight_run: (a: number, b: number) => void;
    readonly flight_runway: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly flight_said: (a: number) => [number, number];
    readonly flight_screen_table: () => [number, number];
    readonly flight_seat: (a: number, b: number) => void;
    readonly flight_set_control: (a: number, b: number, c: number) => void;
    readonly flight_set_help: (a: number, b: number) => void;
    readonly flight_solids: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly flight_stand: (a: number, b: number, c: number, d: number) => void;
    readonly flight_stride: (a: number, b: number, c: number) => void;
    readonly flight_told: (a: number) => number;
    readonly flight_top: (a: number, b: number, c: number) => void;
    readonly flight_tower: (a: number, b: number, c: number, d: number) => void;
    readonly flight_tug: (a: number, b: number) => void;
    readonly flight_turn: (a: number, b: number, c: number) => void;
    readonly flight_view: (a: number) => number;
    readonly flight_walls: (a: number, b: number, c: number) => void;
    readonly flight_watch: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly flight_write: (a: number) => number;
    readonly flight_written: (a: number) => number;
    readonly flight_zoom: (a: number, b: number) => void;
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
