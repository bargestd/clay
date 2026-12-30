/* tslint:disable */
/* eslint-disable */

export class Clips {
    free(): void;
    [Symbol.dispose](): void;
    band(): number;
    bodies(): number;
    /**
     * the bodies' rest joints (three floats a bone, a body after another)
     */
    joints(): Float32Array;
    legs(): number;
    /**
     * for the simulation: which way the head goes in each motion of those who sit (look.rs)
     */
    looks(): Float32Array;
    /**
     * `file`: clips.bin; `sets`: the sets wanted, a bit each; `low`: the coarser rows (Low); `band`: the texture's rows a
     * column of them
     */
    constructor(file: Uint8Array, sets: number, low: boolean, band: number);
    /**
     * the clips' rows (the legs' of those who sit come after them: `legs`)
     */
    rows(): number;
    /**
     * for the simulation: how many poses the legs have, each one's: on the ground, the knees together, the hip joints' height
     * it was taken at, a leg over the other; then each body's hip joints' height at rest
     */
    seats(): Float32Array;
    /**
     * six numbers a clip: its first row, its frames at 30 a second, the metres a loop carries the body, its rows, its flags
     * (store.rs F_*), the legs that go with it (a bit a pose; store.rs WIDE)
     */
    table(): Float64Array;
    /**
     * the rows, as halves, where they lie in this module's memory
     */
    texels_at(): number;
    texels_len(): number;
    /**
     * texels a row, one band's
     */
    width(): number;
}

/**
 * The same file kept, for a pose at a time: Adam's playground, the People window and the tools (src/human/rig/clips.ts).
 */
export class Motions {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * clip `k`'s flags (store.rs F_*), and the legs that go with it if it is a seated one (a bit a pose)
     */
    flags(k: number): number;
    legs(k: number): number;
    constructor(file: Uint8Array);
    /**
     * Clip `k` at frame `f` (30 a second, whole or between two) as the rig's 18 matrices, 3 x 4 by rows, the head as large as
     * it is. A seated one: on a seat `high` m high, with the legs of pose `legs` (none given, -1: the first it goes with),
     * its feet on the ground
     */
    pose(k: number, f: number, legs: number, high: number): Float32Array;
}

/**
 * One person set down by hand (the People window, playground/hold.html): the row of legs of pose `pose` on a seat `high` m
 * high, from 1 on, and how high their hip joints are then over the floor (m); `seats`: Clips::seats
 */
export function seat_at(seats: Float32Array, pose: number, high: number): Float32Array;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_clips_free: (a: number, b: number) => void;
    readonly __wbg_motions_free: (a: number, b: number) => void;
    readonly clips_band: (a: number) => number;
    readonly clips_bodies: (a: number) => number;
    readonly clips_joints: (a: number) => [number, number];
    readonly clips_legs: (a: number) => number;
    readonly clips_looks: (a: number) => [number, number];
    readonly clips_new: (a: number, b: number, c: number, d: number, e: number) => [number, number, number];
    readonly clips_rows: (a: number) => number;
    readonly clips_seats: (a: number) => [number, number];
    readonly clips_table: (a: number) => [number, number];
    readonly clips_texels_at: (a: number) => number;
    readonly clips_texels_len: (a: number) => number;
    readonly clips_width: (a: number) => number;
    readonly motions_flags: (a: number, b: number) => number;
    readonly motions_legs: (a: number, b: number) => number;
    readonly motions_new: (a: number, b: number) => [number, number, number];
    readonly motions_pose: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly seat_at: (a: number, b: number, c: number, d: number) => [number, number];
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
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
