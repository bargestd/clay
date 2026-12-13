/* tslint:disable */
/* eslint-disable */

export class Remesher {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * see source.rs Material::from_params for the order
     */
    add_material(params: Float32Array): number;
    /**
     * RGBA bytes, row 0 first; returns the texture's number for add_material
     */
    add_texture(w: number, h: number, data: Uint8Array, flip_v: boolean, wrap_s: number, wrap_t: number, ox: number, oy: number, rx: number, ry: number): number;
    /**
     * `size`: the textures' side; `samples`: 1 or 4 a texel; `reach`: how far along the normal the original is
     * looked for, in the new mesh's mean edge lengths
     */
    bake_begin(size: number, samples: number, reach: number): void;
    bake_finish(dilate: number): string;
    /**
     * the next `rows` rows; the share done (1 when there is nothing to bake)
     */
    bake_step(rows: number): number;
    clear_materials(): void;
    /**
     * colours a vertex (4, linear), where the file had them and its UVs were kept; else empty
     */
    colors(): Float32Array;
    /**
     * about `target` triangles, by collapsing the edges that change the shape least; edges sharper than
     * `crease_deg` are kept sharp
     */
    decimate(target: number, crease_deg: number): string;
    /**
     * about `target` triangles by edge collapse, keeping the file's own UVs: UV seams (both sides, still split),
     * openings, materials and separate pieces stay, and attributes are read off the surface where two vertices
     * meet. Nothing is unwrapped or baked: the mesh is ready for the getters at once, with `tri_materials`.
     * `crease_deg` as for decimate. For garments (keepuv.rs)
     */
    decimate_keep_uv(target: number, crease_deg: number): string;
    /**
     * four vertices a face; a triangle's fourth is 0xffffffff
     */
    faces(): Uint32Array;
    indices(): Uint32Array;
    constructor();
    normals(): Float32Array;
    positions(): Float32Array;
    prepare(): string;
    /**
     * about `target` quads, following the surface's directions; `smooth` rounds of relaxing
     */
    remesh_quads(target: number, smooth: number, seed: number): string;
    /**
     * the original's triangles: positions (3 a vertex), and where the file has them normals (3), UVs (2) and
     * colours (4, linear), else empty; three indices a triangle; a material number a triangle
     */
    set_geometry(pos: Float32Array, nrm: Float32Array, uv: Float32Array, col: Float32Array, idx: Uint32Array, tri_mat: Uint32Array): void;
    take_color(): Uint8Array;
    take_emissive(): Uint8Array;
    take_normal(): Uint8Array;
    take_orm(): Uint8Array;
    tangents(): Float32Array;
    /**
     * a material number a triangle, in the order of `indices` (after decimate_keep_uv: its triangles come sorted
     * by material; else empty, the baked mesh being one material)
     */
    tri_materials(): Uint32Array;
    /**
     * new UVs: `angle` is how far a face may lean from its chart's direction (degrees), `crease` the angle above
     * which an edge is shaded sharp (180: none), `pad` the gap between charts as a share of the atlas's side
     */
    unwrap(angle: number, crease: number, pad: number): string;
    uvs(): Float32Array;
    /**
     * the faces' edges, two vertices each
     */
    wire(): Uint32Array;
}

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_remesher_free: (a: number, b: number) => void;
    readonly remesher_add_material: (a: number, b: number, c: number) => number;
    readonly remesher_add_texture: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number) => number;
    readonly remesher_bake_begin: (a: number, b: number, c: number, d: number) => void;
    readonly remesher_bake_finish: (a: number, b: number) => [number, number];
    readonly remesher_bake_step: (a: number, b: number) => number;
    readonly remesher_clear_materials: (a: number) => void;
    readonly remesher_colors: (a: number) => [number, number];
    readonly remesher_decimate: (a: number, b: number, c: number) => [number, number, number, number];
    readonly remesher_decimate_keep_uv: (a: number, b: number, c: number) => [number, number, number, number];
    readonly remesher_faces: (a: number) => [number, number];
    readonly remesher_indices: (a: number) => [number, number];
    readonly remesher_new: () => number;
    readonly remesher_normals: (a: number) => [number, number];
    readonly remesher_positions: (a: number) => [number, number];
    readonly remesher_prepare: (a: number) => [number, number];
    readonly remesher_remesh_quads: (a: number, b: number, c: number, d: number) => [number, number, number, number];
    readonly remesher_set_geometry: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number) => void;
    readonly remesher_take_color: (a: number) => [number, number];
    readonly remesher_take_emissive: (a: number) => [number, number];
    readonly remesher_take_normal: (a: number) => [number, number];
    readonly remesher_take_orm: (a: number) => [number, number];
    readonly remesher_tangents: (a: number) => [number, number];
    readonly remesher_tri_materials: (a: number) => [number, number];
    readonly remesher_unwrap: (a: number, b: number, c: number, d: number) => [number, number];
    readonly remesher_uvs: (a: number) => [number, number];
    readonly remesher_wire: (a: number) => [number, number];
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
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
