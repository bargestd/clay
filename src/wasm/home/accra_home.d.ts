/* tslint:disable */
/* eslint-disable */

export class HomeWork {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * the doors nearest the hero as the physics' moving boxes, eight (accra-phys movers.rs MOVER_REC, MOVER_CAP: east, north, its middle's height, half sizes along, up and across, turn,
     * rise, 1 there or 0 not); into `bars_ptr`. How many numbers of them are not as last asked: 0, nothing to tell
     */
    bars(e: number, n: number, u: number, a: number): number;
    bars_ptr(): number;
    /**
     * the door a hand would find from there, looking that way; -1 none
     */
    door(x: number, y: number, z: number, dx: number, dy: number): number;
    /**
     * the floor under a body whose feet are at z: the highest it can step up to
     */
    ground(x: number, y: number, z: number): number;
    /**
     * what was to be heard since: 1 opens or 2 shuts, its kind, its place
     */
    heard(): number;
    /**
     * the hero's feet are here, and he goes that way (nothing where he stands): the doors he comes to open, away from him
     */
    here(x: number, y: number, z: number, dx: number, dy: number): void;
    is_open(k: number): boolean;
    kinds(): Uint8Array;
    leaves(): number;
    /**
     * each leaf's place: sixteen floats, three's axes, in the house's own way
     */
    leaves_ptr(): number;
    /**
     * `blocks`, `floors`: six numbers each (make/house.rs); `doors`: kind, place, the way it runs, width: seven each; `area`: as far as one may go
     */
    constructor(blocks: Float32Array, floors: Float32Array, doors: Float32Array, area: Float32Array);
    /**
     * a thing that stops a body, moved (the editor): its block `k`, its middle, its floor, its width, depth and height, its turn; no height: taken away
     */
    place(k: number, x: number, y: number, z: number, w: number, d: number, high: number, turn: number): void;
    /**
     * a hand on the door he looks at: opens or shuts it, and it stays so; its number, or -1
     */
    press(x: number, y: number, z: number, dx: number, dy: number): number;
    /**
     * how high the rain stops over each of `w` by `h` square metres from (e0, n0), 0.1 m a step over `u` (the roof over its rooms; a floor or a deck over one's head outside them)
     */
    roof_map(e: number, n: number, a: number, e0: number, n0: number, w: number, h: number): Uint8Array;
    /**
     * what stands still, as boxes for the game's physics (accra-phys PRIM_REC: box, its middle, half sizes, turn, fixed): the house stands at `e`, `n`, its floor `u` high, turned `a`
     */
    solids(e: number, n: number, u: number, a: number): Float64Array;
    /**
     * a step of a body `r` wide from where its feet are: where it ends, slid along what it meets; `doors`: whether shut ones stop it
     */
    step(x: number, y: number, z: number, dx: number, dy: number, r: number, doors: boolean): Float32Array;
    take_heard(): Float32Array;
    /**
     * time goes on: how many leaves moved (the fans turn with `fans`)
     */
    tick(dt: number, fans: boolean): number;
}

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_homework_free: (a: number, b: number) => void;
    readonly homework_bars: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly homework_bars_ptr: (a: number) => number;
    readonly homework_door: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly homework_ground: (a: number, b: number, c: number, d: number) => number;
    readonly homework_heard: (a: number) => number;
    readonly homework_here: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly homework_is_open: (a: number, b: number) => number;
    readonly homework_kinds: (a: number) => [number, number];
    readonly homework_leaves: (a: number) => number;
    readonly homework_leaves_ptr: (a: number) => number;
    readonly homework_new: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => number;
    readonly homework_place: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => void;
    readonly homework_press: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly homework_roof_map: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => [number, number];
    readonly homework_solids: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly homework_step: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => [number, number];
    readonly homework_take_heard: (a: number) => [number, number];
    readonly homework_tick: (a: number, b: number, c: number) => number;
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
