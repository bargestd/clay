/* tslint:disable */
/* eslint-disable */

export class Physics {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * Everything taken away (items, joints); the page adds its ground again.
     */
    clear(): void;
    clear_events(): void;
    /**
     * A motion clip for every creature of its body plan to play (clip.rs): what it is for (0 getting up from the back,
     * 1 from the front, 2 from lying prone), the parts it was made for, frames a second and frames. Its index; its
     * frames follow through `clip_frames`.
     */
    clip_add(using: number, parts: number, fps: number, len: number): number;
    /**
     * `count` frames of clip `clip` from frame `first`, from `params` (the clip's record a frame); false when they do
     * not fit
     */
    clip_frames(clip: number, first: number, count: number): boolean;
    /**
     * Makes clip `clip` a loop (a walk, a run) that travels (tx, 0, tz) a cycle (m, the reference adult's)
     */
    clip_loop(clip: number, tx: number, tz: number): void;
    /**
     * An animal (0 dog, 1 goat, 2 cow) of `mass` kg standing at (x, z) facing `heading`. Its id, or -1.
     */
    creature_animal(kind: number, x: number, z: number, heading: number, mass: number): number;
    /**
     * creature `id`'s number `k` (NaN: none)
     */
    creature_get(id: number, k: number): number;
    /**
     * A human standing on the ground at (x, z), facing `heading` (rad about y; 0 faces +z): its height (m), mass (kg),
     * build (0 male .. 1 female) and strength (1 an average adult's). Its id, or -1.
     */
    creature_human(x: number, z: number, heading: number, height: number, mass: number, female: number, strength: number): number;
    /**
     * Creature `id`'s joints into `out` (JOINT_REC floats each, its parts but the root, in order); the floats written
     */
    creature_joints(id: number): number;
    /**
     * Creature `id` laid on the ground where it is, still: `how` 0 on its back, 1 on its front, 2 on its side (turned
     * about its own axes, so whichever way it faced), as if it had fallen and lain a moment
     */
    creature_lay(id: number, how: number): void;
    /**
     * Creature `id` lifted `h` metres, as it stands, its parts still (to be dropped)
     */
    creature_lift(id: number, h: number): void;
    /**
     * Creature `id` moves by motion capture (nerves/moving.rs) on the clip made for `using` (3 walk, 4 run) the way
     * `heading` (rad about y; 0 faces +z): it sets off once it stands steady, turns towards `heading` as it goes, and
     * walks on after anything that knocks it. False when there is no such clip for its body plan.
     */
    creature_move(id: number, using: number, heading: number): boolean;
    /**
     * (checks) creature `id`'s muscles without gravity's load given as torques
     */
    creature_no_ff(id: number, on: boolean): void;
    /**
     * The nervous system's numbers as JSON, in their order (an index is a number's key for `creature_set`):
     * [{key, group, label, unit, def, min, max, doc}]
     */
    creature_params(): string;
    /**
     * The names of creature `id`'s parts as JSON, in their order (a part's index is its number in the item
     * descriptions and in `creature_joints`)
     */
    creature_parts(id: number): string;
    /**
     * An impulse (N s) on part `part` of creature `id`, at a world point (a shove, a blow)
     */
    creature_push(id: number, part: number, jx: number, jy: number, jz: number, px: number, py: number, pz: number): void;
    creature_remove(id: number): void;
    /**
     * What creature `id` senses and does now, into `out` (CREATURE_REPORT floats); 0 when there is no such creature
     */
    creature_report(id: number): number;
    /**
     * Creature `id` walks back and forth between (x0, z0) and (x1, z1) on the clip made for `using` (3 walk, 4 run),
     * making for the first point first. False when there is no such clip for its body plan.
     */
    creature_route(id: number, using: number, x0: number, z0: number, x1: number, z1: number): boolean;
    /**
     * creature `id`'s number `k` set to `v` (clamped to its range); false when there is no such creature or number
     */
    creature_set(id: number, k: number, v: number): boolean;
    /**
     * The least extra inner solver passes creature `id`'s island has (it adds its own while it reacts:
     * body.react_passes), for tuning
     */
    creature_solver(id: number, extra: number): void;
    /**
     * Creature `id` stops moving where it is (it finishes its step and stands).
     */
    creature_stop(id: number): void;
    /**
     * Whether creature `id` may go kinematic (its cheapest tier: its parts follow its clip exactly) while it walks
     * calmly on a clip; anything dynamic coming near wakes it.
     */
    creature_tier(id: number, kinematic: boolean): void;
    /**
     * Creature `id`'s parts set going at a velocity (m/s), all together: thrown, or dropped moving
     */
    creature_velocity(id: number, vx: number, vy: number, vz: number): void;
    /**
     * How the creatures are into `out`: how many, how many kinematic, then how many in each mode (stand, fall, air,
     * ground, limp, get up, move); the floats written.
     */
    creatures_summary(): number;
    /**
     * What an item is and how to draw it, into `out`: kind, material, owner's kind, owner, part, generation, the number
     * of primitives, then PRIM_REC floats each. Returns the floats written (0: no such item).
     */
    describe(item: number): number;
    /**
     * The kinetic energy of everything that moves (J), and its momentum into `out` (N s).
     */
    energy(): number;
    events_len(): number;
    events_ptr(): number;
    explode(x: number, y: number, z: number, radius: number, power: number): number;
    grab(item: number, x: number, y: number, z: number, strength: number): boolean;
    grab_move(x: number, y: number, z: number): void;
    ground(half: number, material: number): number;
    impulse(item: number, jx: number, jy: number, jz: number, px: number, py: number, pz: number): void;
    /**
     * An item's mass, velocity, angular velocity and kinetic energy into `out`; false when it has no body.
     */
    item_info(item: number): boolean;
    joint(kind: number, a: number, b: number, x: number, y: number, z: number, ax: number, ay: number, az: number, lo: number, hi: number, break_force: number, break_torque: number): number;
    kick(item: number, vx: number, vy: number, vz: number): void;
    constructor(max_items: number);
    out_ptr(): number;
    params_ptr(): number;
    /**
     * The first item along a ray; `out` gets the point and the normal. -1: nothing.
     */
    pick(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number): number;
    release(): void;
    remove(item: number): void;
    remove_joint(j: number): void;
    /**
     * Creature `creature` (a person) riding two-wheeler `vehicle` (ride.rs): seated on it, moving with it. False when it
     * cannot (not a person, not a two-wheeler, already ridden, down, out cold).
     */
    ride(creature: number, vehicle: number): boolean;
    set_gravity(g: number): void;
    /**
     * An item's material, live: friction, bounce and (keeping its shape) density.
     */
    set_material(item: number, material: number): void;
    /**
     * solver substeps a step (Rapier's num_solver_iterations)
     */
    set_solver(iterations: number): void;
    set_velocity(item: number, vx: number, vy: number, vz: number, wx: number, wy: number, wz: number): void;
    snap_cap(): number;
    /**
     * floats of the snapshot in use (the header and every slot up to the last used)
     */
    snap_len(): number;
    snap_ptr(): number;
    /**
     * A body from `params`: nprims, material, fixed, ccd, kind, mass, position, rotation (x y z w), velocity, angular
     * velocity, linear and angular damping; then each primitive: shape, four dims, local position, local rotation, tint.
     */
    spawn(): number;
    step(n: number): void;
    time(): number;
    /**
     * A vehicle (0 a saloon, 1 a van, 2 a bicycle, 3 a motorbike) on the ground at (x, z) facing `heading`, moving at
     * `speed` (m/s) and holding it; its driver brakes hard `brake_after` s after it strikes someone (< 0: drives on). A
     * two-wheeler stands only while someone rides it (`ride`). Its id, or -1.
     */
    vehicle_add(kind: number, x: number, z: number, heading: number, speed: number, brake_after: number): number;
    /**
     * Vehicle `id` holds `cruise` m/s (< 0: it rolls), brakes by `brake` (0..1) and turns its front wheels `steer` rad
     */
    vehicle_drive(id: number, cruise: number, brake: number, steer: number): void;
    /**
     * A two-wheeler's rider steers for `heading` (rad about +y, 0 faces +z; NaN: `vehicle_drive`'s steer stands).
     */
    vehicle_heading(id: number, heading: number): void;
    vehicle_remove(id: number): void;
    /**
     * Vehicle `id` into `out`: its speed (m/s), how long since it struck someone (s; -1 not yet), its speed then, where
     * it is (x y z), its rider (0 none, 1 sitting still, 2 simulated on its holds), whether it is down, its lean (rad, +
     * to its left). Returns the floats written (0: no such vehicle).
     */
    vehicle_report(id: number): number;
}

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_physics_free: (a: number, b: number) => void;
    readonly physics_clear: (a: number) => void;
    readonly physics_clear_events: (a: number) => void;
    readonly physics_clip_add: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly physics_clip_frames: (a: number, b: number, c: number, d: number) => number;
    readonly physics_clip_loop: (a: number, b: number, c: number, d: number) => void;
    readonly physics_creature_animal: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly physics_creature_get: (a: number, b: number, c: number) => number;
    readonly physics_creature_human: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => number;
    readonly physics_creature_joints: (a: number, b: number) => number;
    readonly physics_creature_lay: (a: number, b: number, c: number) => void;
    readonly physics_creature_lift: (a: number, b: number, c: number) => void;
    readonly physics_creature_move: (a: number, b: number, c: number, d: number) => number;
    readonly physics_creature_no_ff: (a: number, b: number, c: number) => void;
    readonly physics_creature_params: (a: number) => [number, number];
    readonly physics_creature_parts: (a: number, b: number) => [number, number];
    readonly physics_creature_push: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => void;
    readonly physics_creature_remove: (a: number, b: number) => void;
    readonly physics_creature_report: (a: number, b: number) => number;
    readonly physics_creature_route: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => number;
    readonly physics_creature_set: (a: number, b: number, c: number, d: number) => number;
    readonly physics_creature_solver: (a: number, b: number, c: number) => void;
    readonly physics_creature_stop: (a: number, b: number) => void;
    readonly physics_creature_tier: (a: number, b: number, c: number) => void;
    readonly physics_creature_velocity: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly physics_creatures_summary: (a: number) => number;
    readonly physics_describe: (a: number, b: number) => number;
    readonly physics_energy: (a: number) => number;
    readonly physics_events_len: (a: number) => number;
    readonly physics_events_ptr: (a: number) => number;
    readonly physics_explode: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly physics_grab: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly physics_grab_move: (a: number, b: number, c: number, d: number) => void;
    readonly physics_ground: (a: number, b: number, c: number) => number;
    readonly physics_impulse: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => void;
    readonly physics_item_info: (a: number, b: number) => number;
    readonly physics_joint: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number) => number;
    readonly physics_kick: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly physics_new: (a: number) => number;
    readonly physics_out_ptr: (a: number) => number;
    readonly physics_params_ptr: (a: number) => number;
    readonly physics_pick: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => number;
    readonly physics_release: (a: number) => void;
    readonly physics_remove: (a: number, b: number) => void;
    readonly physics_remove_joint: (a: number, b: number) => void;
    readonly physics_ride: (a: number, b: number, c: number) => number;
    readonly physics_set_gravity: (a: number, b: number) => void;
    readonly physics_set_material: (a: number, b: number, c: number) => void;
    readonly physics_set_solver: (a: number, b: number) => void;
    readonly physics_set_velocity: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => void;
    readonly physics_snap_cap: (a: number) => number;
    readonly physics_snap_len: (a: number) => number;
    readonly physics_snap_ptr: (a: number) => number;
    readonly physics_spawn: (a: number) => number;
    readonly physics_step: (a: number, b: number) => void;
    readonly physics_time: (a: number) => number;
    readonly physics_vehicle_add: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => number;
    readonly physics_vehicle_drive: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly physics_vehicle_heading: (a: number, b: number, c: number) => void;
    readonly physics_vehicle_remove: (a: number, b: number) => void;
    readonly physics_vehicle_report: (a: number, b: number) => number;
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
