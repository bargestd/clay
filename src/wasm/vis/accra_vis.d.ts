/* tslint:disable */
/* eslint-disable */

export class Vis {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * A building chunk's occluders (src/gen/occluders.ts): per building n, y0, y1 (dm), then n vertices (dm from the
     * chunk centre, x east, y north), counter-clockwise. `ox`, `oy`: the chunk centre (m; x east, y north).
     */
    add_chunk(key: number, ox: number, oy: number, data: Int16Array): void;
    /**
     * A hand-built model's solid upright walls (UPRIGHT numbers each, metres of the world), by a key of its own: each hides like a building of one wall.
     */
    add_uprights(key: number, data: Float32Array): void;
    /**
     * buildings drawn at the last request
     */
    buildings(): number;
    chunk_count(): number;
    /**
     * One request: `vp` the camera's projection times view (16 numbers, column-major), the camera in three's axes,
     * the occluders' range (m). `side`, `up`: how far along the ground and up or down the eye may be from there when the
     * answer is used (m): the walls' edges are drawn in by as much as they can move against what is behind them. `turn`: how
     * far it may have turned by then (radians): the walls are drawn over that much more than the view. Returns how many boxes
     * are hidden; `out()` holds for each 1 where it is, 2 where it is and goes on past the side of what was drawn (it holds
     * only while the camera has turned no more than that), 0 where it may show.
     */
    cull(vp: Float32Array, cx: number, cy: number, cz: number, range: number, side: number, up: number, turn: number): number;
    /**
     * Ids no longer judged.
     */
    free_boxes(ids: Uint32Array): void;
    constructor(w: number, h: number);
    out_len(): number;
    out_ptr(): number;
    remove_chunk(key: number): void;
    /**
     * Boxes to judge: `ids[k]` takes `boxes[6k .. 6k + 6]` (min x, y, z, max x, y, z in three's axes).
     * `casts[k]`: 1 where what it is of casts the sun's shadow (none given: none does).
     */
    set_boxes(ids: Uint32Array, boxes: Float32Array, casts: Uint8Array): void;
    /**
     * The ground's heights on a grid (rows from north to south, `nx` a row; three's x and z of the first; `step` apart, m): where the sun's shadows end
     */
    set_ground(x0: number, z0: number, step: number, nx: number, heights: Float32Array): void;
    /**
     * Whose shadow may be seen, after `cull` and by its picture: `(sx, sy, sz)` the way to the sun (a unit), `ends` three numbers a cascade: the view depths it is read between and how
     * far off a shadow's soft edge is read (m; one after the other, at most eight cascades). Each caster's box goes down along the light to the ground, a piece at a time; a piece out of the wider view, or behind the walls,
     * shades nothing that is seen. `shaded_ptr` holds a bit a cascade for each box. As the answers `2` of `cull`, it holds only while the eye has gone and turned no more than was asked for.
     * Returns how many casters shade nothing that is seen
     */
    shade(sx: number, sy: number, sz: number, side: number, ends: Float32Array): number;
    shaded_len(): number;
    shaded_ptr(): number;
    /**
     * walls drawn at the last request
     */
    walls(): number;
}

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_vis_free: (a: number, b: number) => void;
    readonly vis_add_chunk: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly vis_add_uprights: (a: number, b: number, c: number, d: number) => void;
    readonly vis_buildings: (a: number) => number;
    readonly vis_chunk_count: (a: number) => number;
    readonly vis_cull: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number) => number;
    readonly vis_free_boxes: (a: number, b: number, c: number) => void;
    readonly vis_new: (a: number, b: number) => number;
    readonly vis_out_len: (a: number) => number;
    readonly vis_out_ptr: (a: number) => number;
    readonly vis_remove_chunk: (a: number, b: number) => void;
    readonly vis_set_boxes: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
    readonly vis_set_ground: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
    readonly vis_shade: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => number;
    readonly vis_shaded_len: (a: number) => number;
    readonly vis_shaded_ptr: (a: number) => number;
    readonly vis_walls: (a: number) => number;
    readonly __wbindgen_externrefs: WebAssembly.Table;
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
