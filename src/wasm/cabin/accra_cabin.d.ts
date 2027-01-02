/* tslint:disable */
/* eslint-disable */

/**
 * A packed level mended (mend.rs): its vertices and corners in, the same out, with more of them. `lids`: mend.rs `lids`
 * a body's front, to put its badge on by hand
 */
export class BodyFront {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * the badge alone, from its rows: packed vertices, three a triangle
     */
    badge(rows: Float32Array): Uint8Array;
    /**
     * the part under it: its top, its foot, and the height of its middle for a badge `tall`
     */
    middle(y: number, z: number, tall: number): Float32Array;
    constructor(vertices: Uint8Array, idx: Uint32Array);
    /**
     * where a ray meets it (nothing: it does not)
     */
    ray(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number): Float32Array;
}

export class Cabin {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * where the always, the boot's and the bonnet's triangles end in the index
     */
    ends(): Uint32Array;
    indices(): Uint32Array;
    /**
     * `pos` three floats a vertex, `idx`, each vertex's part and the last byte of its colour: the body's packed level; `design`: its file as it stands (src/npc/cabins), and its seats'
     */
    constructor(pos: Float32Array, idx: Uint32Array, part: Uint8Array, low: Uint8Array, numbers: Float32Array, doors: Float32Array, design: string, seats: Uint8Array, light: boolean);
    /**
     * each door: its panel, its side, its window's foot (its height at x = 0, its slope), how many corners its shape has and its inner panel's path, the corners of both
     */
    paths(): Float32Array;
    /**
     * the body's own corners to draw with it (Body::shell)
     */
    shell(): Uint32Array;
    tally(): string;
    vertices(): Uint8Array;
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

export class MendedBody {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * where the always, the boot's and the bonnet's end in the index
     */
    ends(): Uint32Array;
    indices(): Uint32Array;
    constructor(vertices: Uint8Array, idx: Uint32Array, lids: Float32Array);
    tally(): string;
    vertices(): Uint8Array;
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

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_bodyfront_free: (a: number, b: number) => void;
    readonly __wbg_cabin_free: (a: number, b: number) => void;
    readonly __wbg_job_free: (a: number, b: number) => void;
    readonly __wbg_mendedbody_free: (a: number, b: number) => void;
    readonly __wbg_mixer_free: (a: number, b: number) => void;
    readonly __wbg_tracer_free: (a: number, b: number) => void;
    readonly bodyfront_badge: (a: number, b: number, c: number) => [number, number];
    readonly bodyfront_middle: (a: number, b: number, c: number, d: number) => [number, number];
    readonly bodyfront_new: (a: number, b: number, c: number, d: number) => number;
    readonly bodyfront_ray: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number];
    readonly cabin_ends: (a: number) => [number, number];
    readonly cabin_indices: (a: number) => [number, number];
    readonly cabin_new: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number, p: number, q: number) => [number, number, number];
    readonly cabin_paths: (a: number) => [number, number];
    readonly cabin_shell: (a: number) => [number, number];
    readonly cabin_tally: (a: number) => [number, number];
    readonly cabin_vertices: (a: number) => [number, number];
    readonly job_new: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => number;
    readonly job_out: (a: number, b: number) => [number, number];
    readonly job_points: (a: number) => number;
    readonly job_run: (a: number, b: number, c: number, d: number) => number;
    readonly mendedbody_ends: (a: number) => [number, number];
    readonly mendedbody_indices: (a: number) => [number, number];
    readonly mendedbody_new: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly mendedbody_tally: (a: number) => [number, number];
    readonly mendedbody_vertices: (a: number) => [number, number];
    readonly mixer_bytes: (a: number) => number;
    readonly mixer_keep: (a: number, b: number, c: number, d: number) => void;
    readonly mixer_mix: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => number;
    readonly mixer_new: () => number;
    readonly mixer_ptr: (a: number, b: number) => number;
    readonly mixer_put: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
    readonly mixer_room: (a: number, b: number, c: number, d: number) => void;
    readonly tracer_add: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number) => void;
    readonly tracer_new: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly tracer_propose: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly tracer_ready: (a: number) => number;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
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
