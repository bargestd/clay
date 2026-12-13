/* tslint:disable */
/* eslint-disable */

/**
 * A person's poses finished (finish.ts PoseFinisher): the set-ups given once, then `finish` a pose. Inputs are
 * written through views (`position_ptr`, `normal_ptr`, `street_ptr`, `bones_ptr`) or copied from other wasm memory
 * (`finish_from`, the Human's posed buffers); outputs read through views (`position_ptr` pressed in place,
 * `hide_ptr`, `shape_*_ptr`, `bounds_ptr`). Every buffer is made at set-up.
 */
export class PoseFinish {
    free(): void;
    [Symbol.dispose](): void;
    bones_len(): number;
    bones_ptr(): number;
    /**
     * the bounds: box min x y z, max x y z, sphere centre x y z, radius (10 doubles)
     */
    bounds_ptr(): number;
    clear_layer(): void;
    clear_shoes(): void;
    /**
     * the pose finished (PoseFinisher.finish): the skin written into `position_ptr` and the rest pressed in place,
     * the hide, the shape and the bounds made. Its bits: FINISHED_SHOES (the hide made), _SHAPE, _OUTSIDE, _NAN_SORT
     */
    finish(): number;
    /**
     * `finish` with the skin and the full rig's bones copied in from elsewhere in this module's memory (the Human's
     * posed buffers: posed_position_ptr, posed_normal_ptr, pose_bones_ptr), the street written into `street_ptr`.
     * # Safety
     * each pointer is to as many floats as this finisher holds (3 a vertex, `bones_len`) in this module's memory
     */
    finish_from(position: number, normal: number, bones: number): number;
    hide_len(): number;
    /**
     * the shoes' hide mask (a bit a triangle of the press's), `hide_len` words
     */
    hide_ptr(): number;
    /**
     * a person's finisher: `vertices` the posed skin's render vertices, `street` and `bones` its pose's floats (the
     * street's matrices, 12 a bone; the full rig's, 12 a bone)
     */
    constructor(vertices: number, street: number, bones: number);
    normal_ptr(): number;
    /**
     * the pose's skin (3 a vertex): written before `finish`, pressed in place by it
     */
    position_ptr(): number;
    /**
     * the base layer's shape (baseLayer.ts LayerShapeSetup): made once here (BaseLayerShape's constructor)
     */
    set_layer(src: Uint32Array, layer: Uint32Array, vertices: number, field: Float32Array, exposed: Uint8Array, offset: number, outer: Uint32Array, outside: boolean): void;
    /**
     * the placed shoes' press (shoe.ts ShoePress), flat: each foot's vertices (`feet_*`) and moves, each leg's
     * vertices, the triangles; `full` the full rig's foot L, foot R, shin L, shin R (−1: not in it); `b` both shoes'
     * placements on their feet (16 + 16, by columns); `shaft_b` the shafts' on the shins (empty: no shaft) with the
     * legs' weights and deep flags; the hide maps of each side and their boxes (lo xyz, hi xyz, left then right);
     * the measures (`size` 3, the stations' arrays, `back` and `front` with `has` bit 1 back, bit 2 front: not null)
     */
    set_shoes(feet_l: Uint32Array, feet_r: Uint32Array, legs_l: Uint32Array, legs_r: Uint32Array, tri: Uint32Array, full: Float64Array, from_rest: Float32Array, b: Float64Array, shaft_b: Float64Array, shaft_w_l: Float32Array, shaft_w_r: Float32Array, shaft_deep_l: Uint8Array, shaft_deep_r: Uint8Array, moves_l: Float32Array, moves_r: Float32Array, scale: number, hide_l: Float32Array, hide_r: Float32Array, boxes: Float64Array, size: Float64Array, insole: Float64Array, inner_width: Float64Array, inner_mid: Float64Array, inner_top: Float64Array, back: number, front: number, has: number): void;
    /**
     * the layer's shape (3 a render vertex of the layer's set-up, `shape_len` floats each); `shape_out_*` kept
     * outside the skin (null: not asked)
     */
    shape_len(): number;
    shape_nrm_ptr(): number;
    shape_out_nrm_ptr(): number;
    shape_out_pos_ptr(): number;
    shape_pos_ptr(): number;
    street_len(): number;
    street_ptr(): number;
    vertices(): number;
}

/**
 * A wearer's shoes (placed.ts PlacedShoes): its body measured, its fit stood, its poses' maps
 */
export class ShoeKit {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * placed.ts bodyOf: the body's rest (render vertices, 3 each) and its regions (`part`, a region a vertex), the
     * regions' ids (foot.L, toes.L, shin.L, foot.R, toes.R, shin.R: BODY_REGIONS' places), the street rig's rest
     * (`r48`) and maps from the rest (`from_rest`), its street matrices at the rest pose (`rest_street`: onRestMove's)
     * and stood at the editor's rest (`street0`: stanceStreet's at pitch 0, lift 0, before onRestMove), each foot's
     * toes' joints (`toes`, 3 a foot)
     */
    body(rest: Float32Array, part: Uint8Array, ids: Int32Array, r48: Float32Array, from_rest: Float32Array, rest_street: Float32Array, street0: Float32Array, toes: Float32Array): void;
    body_ptr(): number;
    feet_len(k: number): number;
    feet_ptr(k: number): number;
    legs_len(k: number): number;
    legs_ptr(k: number): number;
    /**
     * shoe.ts shoeMaps on the rows written (`at_rest`: none, the rest's identity maps): F left, right, W left, right,
     * V left, right (16 each, by columns) into `maps_ptr`. Whether the shaft's V is there
     */
    maps(at_rest: boolean): boolean;
    maps_ptr(): number;
    moves_len(k: number): number;
    moves_ptr(k: number): number;
    constructor();
    /**
     * a pose's rows (4 × 12 floats): each foot's and each shin's street or full-rig matrix by rows, written by the
     * caller before `maps` (shoe.ts shoeMaps reads them from the street or the full rig's bones)
     */
    rows_ptr(): number;
    shaft_deep_ptr(k: number): number;
    shaft_len(k: number): number;
    shaft_w_ptr(k: number): number;
    /**
     * placed.ts stand's maths: the fit (`fit`: size, stretch xyz, at xyz, turn xyz, the foot's pitch and lift, squeeze,
     * auto) stood on the body in `shoe`, `street` the street matrices of its stance before onRestMove (stanceStreet's
     * streetMatrices: the rig's). Writes `stand_ptr` (STAND_LEN) and the moves, the shaft's weights and deep flags
     */
    stand(shoe: ShoeModel, fit: Float64Array, street: Float32Array): void;
    stand_ptr(): number;
    /**
     * placed.ts weigh: a level's own weights from the stance (each side's vertices, the left's then the right's): how
     * much of each the shin carries, 4 a vertex (1 − w, w, 0, 0) in `weights_ptr`
     */
    weigh(pos_l: Float32Array, pos_r: Float32Array): number;
    weights_ptr(): number;
}

/**
 * A shoe's, one for all its wearers (placed.ts SharedShoe): its hide maps and their boxes, the measures the fit
 * reads, its sides' level-0 vertices (each side's as drawn: the right the left mirrored where it is so)
 */
export class ShoeModel {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * `boxes` the hide maps' boxes (lo xyz, hi xyz; left then right); `size` the measures' size; `back` and `front`
     * with `has` bit 1 back, bit 2 front (not null)
     */
    constructor(hide_l: Float32Array, hide_r: Float32Array, boxes: Float64Array, size: Float64Array, inner_width: Float64Array, inner_mid: Float64Array, back: number, front: number, has: number, pos_l: Float32Array, pos_r: Float32Array);
}

/**
 * placed.ts pairOf's own arrays: the left's vertices then the right's, the triangles a material's together (the
 * left's, then the right's), each vertex's four bones and weights, and three's bounding sphere round them
 */
export class ShoePair {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * the triangles' corners written (setIndex takes `index_len` of them when all were, else these)
     */
    at(): number;
    bone_ptr(): number;
    groups_len(): number;
    /**
     * the groups (start, count, material: 3 a group)
     */
    groups_ptr(): number;
    index_len(): number;
    index_ptr(): number;
    /**
     * `*_groups` each side's groups (material, first, count: 3 a group); `*_pos` each side's positions
     */
    constructor(l_index: Uint32Array, r_index: Uint32Array, l_groups: Uint32Array, r_groups: Uint32Array, l_pos: Float32Array, r_pos: Float32Array);
    /**
     * 4 a vertex
     */
    skin_len(): number;
    /**
     * the bounding sphere: centre xyz, radius
     */
    sphere_ptr(): number;
    weight_ptr(): number;
}

/**
 * shoe.ts mirrorGeo, in place on its copies: x → −x (positions and normals), each triangle wound the other way
 */
export function mirror_geo(pos: Float32Array, nrm: Float32Array, index: Uint32Array): void;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_posefinish_free: (a: number, b: number) => void;
    readonly __wbg_shoekit_free: (a: number, b: number) => void;
    readonly __wbg_shoemodel_free: (a: number, b: number) => void;
    readonly __wbg_shoepair_free: (a: number, b: number) => void;
    readonly mirror_geo: (a: number, b: number, c: any, d: number, e: number, f: any, g: number, h: number, i: any) => void;
    readonly posefinish_bones_len: (a: number) => number;
    readonly posefinish_bones_ptr: (a: number) => number;
    readonly posefinish_bounds_ptr: (a: number) => number;
    readonly posefinish_clear_layer: (a: number) => void;
    readonly posefinish_clear_shoes: (a: number) => void;
    readonly posefinish_finish: (a: number) => number;
    readonly posefinish_finish_from: (a: number, b: number, c: number, d: number) => number;
    readonly posefinish_hide_len: (a: number) => number;
    readonly posefinish_hide_ptr: (a: number) => number;
    readonly posefinish_new: (a: number, b: number, c: number) => number;
    readonly posefinish_normal_ptr: (a: number) => number;
    readonly posefinish_position_ptr: (a: number) => number;
    readonly posefinish_set_layer: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number) => [number, number];
    readonly posefinish_set_shoes: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number, p: number, q: number, r: number, s: number, t: number, u: number, v: number, w: number, x: number, y: number, z: number, a1: number, b1: number, c1: number, d1: number, e1: number, f1: number, g1: number, h1: number, i1: number, j1: number, k1: number, l1: number, m1: number, n1: number, o1: number, p1: number, q1: number, r1: number, s1: number, t1: number, u1: number, v1: number, w1: number, x1: number, y1: number) => [number, number];
    readonly posefinish_shape_len: (a: number) => number;
    readonly posefinish_shape_nrm_ptr: (a: number) => number;
    readonly posefinish_shape_out_nrm_ptr: (a: number) => number;
    readonly posefinish_shape_out_pos_ptr: (a: number) => number;
    readonly posefinish_shape_pos_ptr: (a: number) => number;
    readonly posefinish_street_len: (a: number) => number;
    readonly posefinish_street_ptr: (a: number) => number;
    readonly posefinish_vertices: (a: number) => number;
    readonly shoekit_body: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number, p: number, q: number) => [number, number];
    readonly shoekit_body_ptr: (a: number) => number;
    readonly shoekit_feet_len: (a: number, b: number) => number;
    readonly shoekit_feet_ptr: (a: number, b: number) => number;
    readonly shoekit_legs_len: (a: number, b: number) => number;
    readonly shoekit_legs_ptr: (a: number, b: number) => number;
    readonly shoekit_maps: (a: number, b: number) => number;
    readonly shoekit_maps_ptr: (a: number) => number;
    readonly shoekit_moves_len: (a: number, b: number) => number;
    readonly shoekit_moves_ptr: (a: number, b: number) => number;
    readonly shoekit_new: () => number;
    readonly shoekit_rows_ptr: (a: number) => number;
    readonly shoekit_shaft_deep_ptr: (a: number, b: number) => number;
    readonly shoekit_shaft_len: (a: number, b: number) => number;
    readonly shoekit_shaft_w_ptr: (a: number, b: number) => number;
    readonly shoekit_stand: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number];
    readonly shoekit_stand_ptr: (a: number) => number;
    readonly shoekit_weigh: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly shoekit_weights_ptr: (a: number) => number;
    readonly shoemodel_new: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number, p: number, q: number, r: number, s: number) => [number, number, number];
    readonly shoepair_at: (a: number) => number;
    readonly shoepair_bone_ptr: (a: number) => number;
    readonly shoepair_groups_len: (a: number) => number;
    readonly shoepair_groups_ptr: (a: number) => number;
    readonly shoepair_index_len: (a: number) => number;
    readonly shoepair_index_ptr: (a: number) => number;
    readonly shoepair_new: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number) => [number, number, number];
    readonly shoepair_skin_len: (a: number) => number;
    readonly shoepair_sphere_ptr: (a: number) => number;
    readonly shoepair_weight_ptr: (a: number) => number;
    readonly __wbindgen_externrefs: WebAssembly.Table;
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
