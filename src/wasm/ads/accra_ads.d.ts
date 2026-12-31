/* tslint:disable */
/* eslint-disable */

export class Ads {
    free(): void;
    [Symbol.dispose](): void;
    count(k: number): number;
    /**
     * the lights a group's lit stands send into the street at night (Kobina, 16 Dec 2026: "are they real lights? why is
     * the light not affect the surroundings"), LIGHT_REC floats each for src/render/lights: a board's face, lit by its
     * floods (drawn on the face itself in its shader, FACE_LIGHT_GLSL), throws its light forward and down from in
     * front of it, onto the ground, the pole, cars, people and trees there, and not back onto its own face (its cone
     * looks away from it); a lightbox lights the ground and the rail round its foot. Stands knocked down: none. Made
     * when the group changes (or what was knocked down), never a frame.
     */
    lights(key: number): Float32Array;
    /**
     * the stand that stood within GONE_R of (east, north), made with its foot at the origin and facing north (heading
     * 0), for the game's loose body of it to carry (src/render/ads/stands.ts debris): per piece its number, matrix (16)
     * and instance (INST); empty when none stood there. Called once a knocked-down stand, never a frame.
     */
    loose(x: number, y: number): Float32Array;
    mats_ptr(k: number): number;
    /**
     * `arch`: ARCH floats a piece (PIECES of them); `aspect`: each picture's width over height; `boards`: the layers
     * the rule billboards choose among
     */
    constructor(arch: Float32Array, aspect: Float32Array, boards: Float32Array);
    own_ptr(k: number): number;
    /**
     * those of them the picture may show: they stand first, the others only cast
     */
    seen(k: number): number;
    /**
     * which are drawn at which level: `view` viewCull.pack's 33 floats; the camera in three's axes; the big pieces' near
     * and far reach, the small ones' (m). Each list `level * PIECES + piece`
     */
    select(view: Float32Array, cx: number, cy: number, cz: number, near: number, far: number, near_small: number, far_small: number): void;
    /**
     * a road chunk's furniture (Props.set's array: type, x, y, z, heading, variant): its rule billboards and street
     * lights' signs made into stands, kept under the chunk's key; an empty one takes the chunk out. True when it had or
     * has any (a refresh is due)
     */
    set(key: number, props: Float32Array): boolean;
    /**
     * where furniture the game knocked down stood (east, north pairs): stands there are left out
     */
    set_gone(xy: Float32Array): void;
    /**
     * stands of their own (placed in the editor, and this game's own runs), STAND floats each, all of a group each time
     */
    set_stands(key: number, recs: Float32Array): boolean;
    /**
     * pieces held
     */
    total(): number;
}

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_ads_free: (a: number, b: number) => void;
    readonly ads_count: (a: number, b: number) => number;
    readonly ads_lights: (a: number, b: number) => [number, number];
    readonly ads_loose: (a: number, b: number, c: number) => [number, number];
    readonly ads_mats_ptr: (a: number, b: number) => number;
    readonly ads_new: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly ads_own_ptr: (a: number, b: number) => number;
    readonly ads_seen: (a: number, b: number) => number;
    readonly ads_select: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number) => void;
    readonly ads_set: (a: number, b: number, c: number, d: number) => number;
    readonly ads_set_gone: (a: number, b: number, c: number) => void;
    readonly ads_set_stands: (a: number, b: number, c: number, d: number) => number;
    readonly ads_total: (a: number) => number;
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
