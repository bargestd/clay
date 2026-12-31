/* tslint:disable */
/* eslint-disable */

export class Tops {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * a new grid over the chunk's square (world x east, y north, m) and REACH round it
     */
    begin(cx0: number, cy0: number, cx1: number, cy1: number): void;
    /**
     * room for n bytes of colours, four a corner: the fourth is the finish (src/render/heroMaterial.ts)
     */
    col_ptr(n: number): number;
    corner_nx(): number;
    corner_ny(): number;
    corner_ptr(): number;
    corner_x0(): number;
    corner_y0(): number;
    /**
     * face records (src/gen/hero/out.ts HeroFaces), staged as the corners a, b, c, d one after the other (count * 3
     * floats each), about (ox, 0, oz): the triangles a, b, c and a, c, d
     */
    faces(count: number, ox: number, oz: number): void;
    /**
     * with the lattice's terrain written (each at least 0): empties the cells at the ground's height and crops; the
     * result's length in bytes (0 when no cell is left), read through out_ptr and the out_* numbers
     */
    finish(): number;
    /**
     * room for n 16-bit indices (a mesh whose indices are a Uint16Array, staged without widening)
     */
    idx16_ptr(n: number): number;
    /**
     * room for n indices
     */
    idx_ptr(n: number): number;
    /**
     * listed triangles: n_pos floats, nine a triangle
     */
    listed(n_pos: number, ox: number, oz: number): void;
    /**
     * the box of the cells marked and the lattice over it: the number of lattice corners whose terrain the caller
     * is to write through `corner_ptr` (corner (a, b) at x = corner_x0 + a * 32, y = corner_y0 + b * 32, row by row),
     * 0 when nothing was marked
     */
    marked(): number;
    /**
     * the same with the 16-bit indices staged through `idx16_ptr`
     */
    mesh16(n_pos: number, n_idx: number, ox: number, oz: number): void;
    /**
     * an indexed mesh: n_pos floats of positions (three's axes, about (ox, 0, oz)) and n_idx indices, as staged
     */
    mesh(n_pos: number, n_idx: number, ox: number, oz: number): void;
    need_ptr(): number;
    constructor();
    out_base(): number;
    out_nx(): number;
    out_ny(): number;
    out_ptr(): number;
    out_x0(): number;
    out_y0(): number;
    /**
     * room for n floats of positions; the caller writes them at the pointer returned (a view made after this call)
     */
    pos_ptr(n: number): number;
    /**
     * the staged corners put where they stand: by three's own sixteen numbers, in place (before `walls_of`)
     */
    stand(n_pos: number, m: Float32Array): void;
    /**
     * an indexed mesh in an object's own axes, turned about the vertical (cosine c, sine s of three's rotation.y)
     * and standing at (ox, oy, oz) in three's axes
     */
    turned(n_pos: number, n_idx: number, ox: number, oy: number, oz: number, c: number, s: number): void;
    /**
     * The solid upright walls among listed triangles (n_pos floats, nine a triangle, in world axes, and their colours, as
     * staged) drawn from both sides: how many (uprights.rs WALL numbers each at `walls_ptr`)
     */
    walls(n_pos: number): number;
    /**
     * The same among an indexed mesh's triangles (in world axes, about (x, z)), each seen from its own side alone: a chunk's compound walls. None under a metre
     * wide is told: their piers' faces are two thirds of them and hide next to nothing
     */
    walls_of(n_pos: number, n_idx: number, x: number, z: number): number;
    walls_ptr(): number;
}

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_tops_free: (a: number, b: number) => void;
    readonly tops_begin: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly tops_col_ptr: (a: number, b: number) => number;
    readonly tops_corner_nx: (a: number) => number;
    readonly tops_corner_ny: (a: number) => number;
    readonly tops_corner_ptr: (a: number) => number;
    readonly tops_corner_x0: (a: number) => number;
    readonly tops_corner_y0: (a: number) => number;
    readonly tops_faces: (a: number, b: number, c: number, d: number) => void;
    readonly tops_finish: (a: number) => number;
    readonly tops_idx16_ptr: (a: number, b: number) => number;
    readonly tops_idx_ptr: (a: number, b: number) => number;
    readonly tops_listed: (a: number, b: number, c: number, d: number) => void;
    readonly tops_marked: (a: number) => number;
    readonly tops_mesh: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly tops_mesh16: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly tops_need_ptr: (a: number) => number;
    readonly tops_new: () => number;
    readonly tops_out_base: (a: number) => number;
    readonly tops_out_nx: (a: number) => number;
    readonly tops_out_ny: (a: number) => number;
    readonly tops_out_ptr: (a: number) => number;
    readonly tops_out_x0: (a: number) => number;
    readonly tops_out_y0: (a: number) => number;
    readonly tops_pos_ptr: (a: number, b: number) => number;
    readonly tops_stand: (a: number, b: number, c: number, d: number) => void;
    readonly tops_turned: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => void;
    readonly tops_walls: (a: number, b: number) => number;
    readonly tops_walls_of: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly tops_walls_ptr: (a: number) => number;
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
