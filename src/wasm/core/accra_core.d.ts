/* tslint:disable */
/* eslint-disable */

export class Copies {
    free(): void;
    [Symbol.dispose](): void;
    count(mesh: number): number;
    /**
     * the lists for this eye (`view`: VIEW floats, viewCull.ts pack; `x`, `y`, `z` the eye itself). `flat`: levels go by the distance over the ground
     */
    fill(view: Float32Array, x: number, y: number, z: number, flat: boolean): void;
    /**
     * a kind, or that kind other than it was: `meshes` a level (-1 none), `ends` a level (m), `stretch` three a level
     */
    kind(id: number, meshes: Int32Array, ends: Float32Array, lift: number, ball: number, high: number, stretch: Float32Array): void;
    /**
     * what stood within `near` m of here is down: gone from every list, and from the chunk whenever it comes again
     */
    lose(x: number, z: number, near: number): void;
    mats_ptr(mesh: number): number;
    /**
     * one more mesh: its number
     */
    mesh(casts: boolean): number;
    constructor(extra: number, whole: boolean);
    own_ptr(mesh: number): number;
    placed(): number;
    seen(mesh: number): number;
    /**
     * a chunk's placements in place of what it had; none: it is gone
     */
    set(key: number, recs: Float32Array): void;
    looked: number;
}

export class Core {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * a new row; drawn as ever until its bounds are told
     */
    add(): number;
    /**
     * its bounds are not known, or it asked for it
     */
    always(r: number): void;
    /**
     * the occlusion's answer to the `seq`th asking, a byte a box in the room (1: behind the walls, 2: as far as was drawn then: wasm/accra-vis cull). A box that came after the asking is not hidden by it
     */
    answer(seq: number, n: number): void;
    /**
     * and its answer about the shadows, the same way: a bit a cascade where the box's shadow may be seen (wasm/accra-vis shade)
     */
    answer_shades(seq: number, n: number): void;
    boxes(): number;
    boxes_hidden(): number;
    boxes_in_view(): number;
    /**
     * a row's boxes (for a drawing of them): six numbers each, then 1 where it is behind the walls
     */
    boxes_of(r: number): Float32Array;
    /**
     * whether it casts the sun's shadow: its boxes are told again where that changes
     */
    casts(r: number, on: boolean): void;
    changed_boxes(): Float32Array;
    changed_casts(): Uint8Array;
    changed_gone(): Uint32Array;
    changed_ids(): Uint32Array;
    /**
     * What the occlusion is to be told before it is asked the `seq`th time: boxes put (`set_ids`, `set_boxes`, six numbers each) and taken (`gone`). True when there is any
     */
    changes(seq: number): boolean;
    /**
     * A kind's `n` copies, their matrices in the room (16 numbers each), what they are copies of being this box in its own axes; `m` where they all stand
     */
    copies(r: number, n: number, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, m: Float32Array): void;
    drop_row(r: number): void;
    /**
     * `n` faces of four corners each, the first corners of all, then the second of all, and so on, in the room: as `mesh` has them
     */
    faces(r: number, n: number, kind: number, stride: number, scale: number, m: Float32Array): number;
    /**
     * the eye went too far from where it asked, or nothing is asked any more
     */
    forget(): void;
    judged(): number;
    /**
     * Who is out of sight of this picture (`vp` projection times view): how many rows, their numbers at `out_ptr`. A row that is drawn as ever is never among them.
     * `good`: which of the occlusion's answers still hold: 2 all, 1 those of boxes wholly within what was drawn then (the camera has turned past it), 0 none (the eye has gone too far)
     */
    look(vp: Float32Array, good: number): number;
    /**
     * A mesh from its own corners, in the room: `n` corners of three `kind`s (0 f32, 1 i16, 2 u16, 3 i8, 4 u8), `stride` bytes apart, times `scale`; then at byte `at` its
     * `ni` numbers of 2 or 4 bytes (`wide`; `ni` 0: every three corners a triangle). Returns the half diagonal of all of it, in its own axes
     */
    mesh(r: number, n: number, kind: number, stride: number, scale: number, at: number, ni: number, wide: boolean, m: Float32Array): number;
    /**
     * `side`: the squares' side (m; Quality.seen)
     */
    constructor(side: number);
    out_ptr(): number;
    /**
     * how far a shader moves what is boxed next (m)
     */
    pad(m: number): void;
    /**
     * room for `bytes` that the page writes before the next call; its place in the memory (which may have grown: the views over it are made again)
     */
    room(bytes: number): number;
    rows(): number;
    /**
     * The casters no shadow of which is seen in some of the sun's first `cascades`: how many, at `out_ptr` two numbers each: the row, and a bit for each cascade it is left out of
     */
    unshaded(cascades: number): number;
    /**
     * one box in its own axes, through its matrix
     */
    whole(r: number, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, m: Float32Array): void;
}

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_copies_free: (a: number, b: number) => void;
    readonly __wbg_core_free: (a: number, b: number) => void;
    readonly __wbg_get_copies_looked: (a: number) => number;
    readonly __wbg_set_copies_looked: (a: number, b: number) => void;
    readonly copies_count: (a: number, b: number) => number;
    readonly copies_fill: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
    readonly copies_kind: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number) => void;
    readonly copies_lose: (a: number, b: number, c: number, d: number) => void;
    readonly copies_mats_ptr: (a: number, b: number) => number;
    readonly copies_mesh: (a: number, b: number) => number;
    readonly copies_new: (a: number, b: number) => number;
    readonly copies_own_ptr: (a: number, b: number) => number;
    readonly copies_placed: (a: number) => number;
    readonly copies_seen: (a: number, b: number) => number;
    readonly copies_set: (a: number, b: number, c: number, d: number) => void;
    readonly core_add: (a: number) => number;
    readonly core_always: (a: number, b: number) => void;
    readonly core_answer: (a: number, b: number, c: number) => void;
    readonly core_answer_shades: (a: number, b: number, c: number) => void;
    readonly core_boxes: (a: number) => number;
    readonly core_boxes_hidden: (a: number) => number;
    readonly core_boxes_in_view: (a: number) => number;
    readonly core_boxes_of: (a: number, b: number) => [number, number];
    readonly core_casts: (a: number, b: number, c: number) => void;
    readonly core_changed_boxes: (a: number) => [number, number];
    readonly core_changed_casts: (a: number) => [number, number];
    readonly core_changed_gone: (a: number) => [number, number];
    readonly core_changed_ids: (a: number) => [number, number];
    readonly core_changes: (a: number, b: number) => number;
    readonly core_copies: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number) => void;
    readonly core_drop_row: (a: number, b: number) => void;
    readonly core_faces: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => number;
    readonly core_forget: (a: number) => void;
    readonly core_judged: (a: number) => number;
    readonly core_look: (a: number, b: number, c: number, d: number) => number;
    readonly core_mesh: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number) => number;
    readonly core_new: (a: number) => number;
    readonly core_out_ptr: (a: number) => number;
    readonly core_pad: (a: number, b: number) => void;
    readonly core_room: (a: number, b: number) => number;
    readonly core_rows: (a: number) => number;
    readonly core_unshaded: (a: number, b: number) => number;
    readonly core_whole: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number) => void;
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
