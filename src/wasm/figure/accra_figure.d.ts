/* tslint:disable */
/* eslint-disable */

/**
 * a layer as built (layerForm.ts LayerBuilt), its arrays taken out once each
 */
export class Built {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    take_base_tris(): Uint32Array;
    take_exposed(): Uint8Array;
    take_field(): Float32Array;
    take_layer(): Uint32Array;
    take_skin(): Uint32Array;
}

/**
 * layerForm.ts pantsCover: whether hidden, and the cut (`take_cut`, empty when none: `has_cut` says)
 */
export class Cover {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    has_cut(): boolean;
    hidden(): boolean;
    take_cut(): Uint8Array;
}

/**
 * The far level's own normals over its runs (figure.ts farNormals): the positions written into `p_ptr` over `runs`,
 * `make`, the normals read from `n_ptr` over the same runs. One a far level's index
 */
export class FarNormals {
    free(): void;
    [Symbol.dispose](): void;
    is_empty(): boolean;
    len(): number;
    make(): void;
    n_ptr(): number;
    constructor(ix: Uint32Array, vertices: number);
    /**
     * the packed positions (written by the page) and normals (read), `len` floats each
     */
    p_ptr(): number;
    /**
     * the runs, in floats: start, count and the start in the packed arrays, a run
     */
    runs(): Uint32Array;
}

/**
 * A person's switches made in its body worker (layerForm.ts makeForm): the body sent once (`set_body`, the hems
 * made on it kept: four), the levels once a pack (`add_level`), the outfit's garments each switch (`cover`), then
 * `make`; the form's arrays taken out after (`take_*`)
 */
export class FormKernel {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * a street level (FormLevel): its number, its triangles in render vertices, its groups flat (first, count, part)
     */
    add_level(name: number, full: Uint32Array, groups: Int32Array): void;
    clear_levels(): void;
    cover_add(positions: Float32Array, index: Uint32Array): void;
    /**
     * the outfit's garments for the next `make` (cleared, then each added)
     */
    cover_clear(): void;
    /**
     * the form's arrays let go (after the takes)
     */
    done(): void;
    has_body(): boolean;
    /**
     * the switch's form (FormAsk: `has_cover` the garments added count; `lift`, `hide`, `shoe_hide` None when null);
     * its bits (PANTS_MODE, HIDDEN, SHOWN, HAS_*), or 0 with no body
     */
    make(level: number, base_wanted: boolean, pants_wanted: boolean, has_cover: boolean, trim: boolean, lift: Float32Array | null | undefined, hide: Uint32Array | null | undefined, hide_level: number, shoe_hide?: Uint32Array | null): number;
    constructor();
    /**
     * the body the forms are made on (FormBody); the hems made on the last one let go
     */
    set_body(src: Uint32Array, layer: Float32Array, pants: Float32Array, iso: number, vertices: number, index: Uint32Array, body_tris: number, rest_pos: Float32Array, rest_nrm: Float32Array): void;
    take_base_tris(): Uint32Array;
    take_cover(): Uint8Array;
    take_cut(): Uint8Array;
    take_editor_hid(): Uint8Array;
    take_exposed(): Uint8Array;
    take_field(): Float32Array;
    take_index(): Uint32Array;
    take_layer(): Uint32Array;
    take_lvl_full(): Uint32Array;
    take_lvl_hem(): Float32Array;
    take_lvl_hid(): Uint8Array;
    take_lvl_index(): Uint32Array;
    take_lvl_layer(): Uint32Array;
    take_lvl_skin(): Uint32Array;
    take_outer(): Uint32Array;
    take_skin(): Uint32Array;
}

/**
 * layerForm.ts hideAtLevel: `a` hidden in place; the vertices hidden all round and the cover (`has_*` say whether)
 */
export class Hid {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    has_cover(): boolean;
    has_hid(): boolean;
    take_cover(): Uint8Array;
    take_hid(): Uint8Array;
}

/**
 * layerForm.ts levelLayer: `verts` marked in place; the skin, the layer and the corners added (in order)
 */
export class LevelLayer {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    take_layer(): Uint32Array;
    take_outer(): Uint32Array;
    take_skin(): Uint32Array;
}

/**
 * figure.ts farParts' own() (`ok` false: a corner with no stand-in vertex)
 */
export class Own {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    ok(): boolean;
    take(): Uint16Array;
}

/**
 * meshes for the pants' rays: the outfit's garments as fitted at rest, each its positions and triangles
 */
export class RayMeshes {
    free(): void;
    [Symbol.dispose](): void;
    add(positions: Float32Array, index: Uint32Array): void;
    clear(): void;
    count(): number;
    constructor();
}

/**
 * skin.ts ridgeLayout less its once-a-topology check: `out` written (copied back); the hands' uniforms read after
 * from `uniforms` (32 × 4 doubles), the bits which hands were written (1 the first block's, 2 the second's)
 */
export class Ridges {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    bits(): number;
    uniforms(): Float64Array;
}

export function all_zero(a: Float32Array): boolean;

/**
 * baseLayer.ts baseLayerIndices: the layer, the skin and the exposed vertices, as a Built (its field and baseTris
 * empty)
 */
export function base_layer_indices(index: Uint32Array, body_tris: number, field: Float32Array, iso: number, inside: number): Built;

/**
 * layerForm.ts buildLayer
 */
export function build_layer(src: Uint32Array, base: Float32Array, vertices: number, ix: Uint32Array, body_tris: number, iso: number, cut?: Uint8Array | null): Built;

export function cloth_parts(src: Uint32Array, labels: Uint8Array, n: number): Uint8Array;

/**
 * figure.ts coverBodyHair's field
 */
export function cover_body_hair(hid: Uint8Array, src: Uint32Array, layer: Float32Array | null | undefined, len: number): Float32Array;

/**
 * figure.ts eyeSpread: r, then the centroid's x y z
 */
export function eye_spread(v: Uint32Array, p: Float32Array, su: Float32Array | null | undefined, sd: Float32Array | null | undefined, up: number, down: number): Float64Array;

/**
 * levels.ts farColours (the tones made: body, face 3 each, hair 3 or empty)
 */
export function far_colours(src: Uint32Array, labels: Uint8Array, body: Float64Array, face: Float64Array, hair: Float64Array, len: number): Float32Array;

export function far_layer(r: Uint32Array, pa: Float32Array, rest: Float32Array, na: Float32Array, ba: Float32Array): Float32Array;

/**
 * figure.ts farNormals over whole arrays (the proof's, and a caller with no FarNormals)
 */
export function far_normals_whole(p: Float32Array, ix: Uint32Array, n: Float32Array): void;

export function far_own(src: Uint32Array, local: Int32Array): Own;

/**
 * baseLayer.ts fieldAt
 */
export function field_at(src: Uint32Array, f: Float32Array, vertices: number): Float32Array;

/**
 * layerForm.ts fillCover
 */
export function fill_cover(f: Uint32Array, body_tris: number, hid: Uint8Array, shown: Uint8Array): Uint8Array;

export function flagged(flags: Uint8Array, f: number): Uint32Array;

export function gather3(r: Uint32Array, a: Float32Array): Float32Array;

/**
 * figure.ts eyesMiddle's loop: x, y, z
 */
export function group_middle(pos: Float32Array, idx: Uint32Array, start: number, count: number): Float64Array;

/**
 * baseLayer.ts hemField
 */
export function hem_field(field: Float32Array, pos: Float32Array, index: Uint32Array, body_tris: number, iso: number, reach: number): Float32Array;

/**
 * figure.ts garmentHiddenIndex's loop
 */
export function hidden_index(m: Uint32Array, f: Uint32Array, tris: number): Uint32Array;

/**
 * layerForm.ts hiddenVerts
 */
export function hidden_verts(m: Uint32Array, f: Uint32Array, body_tris: number, n: number): Uint8Array;

/**
 * `groups` a level's groups flat (first, count, part a group); `m` the hide (None: none), `editor_hid` the editor's
 * mask's hiddenVerts where the TypeScript would ask for it, `f` the editor's index (None: no cover made)
 */
export function hide_at_level(level: number, groups: Int32Array, a: Uint32Array, full: Uint32Array, n: number, m: Uint32Array | null | undefined, hide_level: number, editor_hid: Uint8Array | null | undefined, f: Uint32Array | null | undefined, body_tris: number): Hid;

/**
 * figure.ts hideLayer
 */
export function hide_layer(full: Uint32Array, hid: Uint8Array): Uint32Array;

/**
 * skin.ts islandFrames into `out` (copied back)
 */
export function island_frames(comp: Int32Array, index: Uint32Array, tris: number, pos: Float32Array, uv: Float32Array, out: Float32Array): void;

/**
 * layerForm.ts layerTris
 */
export function layer_tris(field: Float32Array, ix: Uint32Array, body_tris: number, iso: number): Uint32Array;

export function level_layer(full: Uint32Array, body: number, hem: Float32Array, iso: number, verts: Uint8Array): LevelLayer;

/**
 * figure.ts levelRunsOf: a level's triangles' runs (null past `most`: [u32::MAX])
 */
export function level_runs(full: Uint32Array, n: number, most: number): Uint32Array;

/**
 * figure.ts liftPants
 */
export function lift_pants(t: Uint32Array, ix: Uint32Array, l: Float32Array, p: Float32Array, n: Float32Array): Float32Array;

/**
 * figure.ts buildBaseLayer's marks (baseLayerVerts)
 */
export function marks(ix: Uint32Array, n: number): Uint8Array;

/**
 * layerForm.ts maskTris, one mask
 */
export function mask_tris(a: Uint32Array, m: Uint32Array, body_tris: number): void;

/**
 * figure.ts measure: height, neck's height, hand x y z, feet's spread
 */
export function measure(p: Float32Array): Float64Array;

/**
 * figure.ts nearestRest's loop
 */
export function nearest(pos: Float32Array, n: number, x: number, y: number, z: number): number;

export function pants_cover(hits: Float32Array, t: Uint32Array, ix: Uint32Array, pos: Float32Array, trim: boolean, lift?: Float32Array | null): Cover;

/**
 * baseLayer.ts pantsField's loop
 */
export function pants_field(f: Float32Array, base: Float32Array, iso: number, top: number, ramp: number): Float32Array;

/**
 * layerForm.ts pantsHits
 */
export function pants_hits(cover: RayMeshes, t: Uint32Array, pos: Float32Array, nrm: Float32Array, ix: Uint32Array): Float32Array;

/**
 * figure.ts pickBody's search (the editor's hover and click): the nearest triangle the ray meets, its first index, or
 * -1. `section`: triangles wholly at x > 0 skipped
 */
export function pick_body(pos: Float32Array, idx: Uint32Array, tris: number, section: boolean, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number): number;

/**
 * baseLayer.ts rayHits over meshes
 */
export function ray_hits(pts: Float32Array, nrm: Float32Array, meshes: RayMeshes, reach: number, cell: number): Float32Array;

export function ridge_layout(comp: Int32Array, index: Uint32Array, tris: number, pos: Float32Array, nrm: Float32Array, out: Float32Array): Ridges;

/**
 * figure.ts setRigWeights's loop: indices then weights, 4 a vertex each
 */
export function rig_weights(index: Uint8Array, weight: Float32Array, n: number, k: number): Float32Array;

/**
 * figure.ts layerRunsNow over marks (`most`: u32::MAX for no bound): [start, count] pairs; [u32::MAX] past `most`
 */
export function runs_marked(m: Uint8Array, most: number): Uint32Array;

export function same_f32(a: Float32Array, b: Float32Array): boolean;

export function same_u32(a: Uint32Array, b: Uint32Array): boolean;

export function same_u8(a: Uint8Array, b: Uint8Array): boolean;

export function tile_identity(n: number): Float32Array;

export function unique_in_order(ix: Uint32Array, n: number): Uint32Array;

/**
 * skin.ts uvIslands
 */
export function uv_islands(n: number, index: Uint32Array, tris: number): Int32Array;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_built_free: (a: number, b: number) => void;
    readonly __wbg_cover_free: (a: number, b: number) => void;
    readonly __wbg_farnormals_free: (a: number, b: number) => void;
    readonly __wbg_formkernel_free: (a: number, b: number) => void;
    readonly __wbg_hid_free: (a: number, b: number) => void;
    readonly __wbg_levellayer_free: (a: number, b: number) => void;
    readonly __wbg_own_free: (a: number, b: number) => void;
    readonly __wbg_raymeshes_free: (a: number, b: number) => void;
    readonly __wbg_ridges_free: (a: number, b: number) => void;
    readonly all_zero: (a: number, b: number) => number;
    readonly base_layer_indices: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => number;
    readonly build_layer: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number) => number;
    readonly built_take_base_tris: (a: number) => [number, number];
    readonly built_take_exposed: (a: number) => [number, number];
    readonly built_take_field: (a: number) => [number, number];
    readonly built_take_layer: (a: number) => [number, number];
    readonly built_take_skin: (a: number) => [number, number];
    readonly cloth_parts: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly cover_body_hair: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number];
    readonly cover_has_cut: (a: number) => number;
    readonly cover_hidden: (a: number) => number;
    readonly cover_take_cut: (a: number) => [number, number];
    readonly eye_spread: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number) => [number, number];
    readonly far_colours: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number) => [number, number];
    readonly far_layer: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number) => [number, number];
    readonly far_normals_whole: (a: number, b: number, c: number, d: number, e: number, f: number, g: any) => void;
    readonly far_own: (a: number, b: number, c: number, d: number) => number;
    readonly farnormals_is_empty: (a: number) => number;
    readonly farnormals_len: (a: number) => number;
    readonly farnormals_make: (a: number) => void;
    readonly farnormals_n_ptr: (a: number) => number;
    readonly farnormals_new: (a: number, b: number, c: number) => number;
    readonly farnormals_p_ptr: (a: number) => number;
    readonly farnormals_runs: (a: number) => [number, number];
    readonly field_at: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly fill_cover: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number];
    readonly flagged: (a: number, b: number, c: number) => [number, number];
    readonly formkernel_add_level: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly formkernel_clear_levels: (a: number) => void;
    readonly formkernel_cover_add: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly formkernel_cover_clear: (a: number) => void;
    readonly formkernel_done: (a: number) => void;
    readonly formkernel_has_body: (a: number) => number;
    readonly formkernel_make: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number) => number;
    readonly formkernel_new: () => number;
    readonly formkernel_set_body: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number, p: number) => void;
    readonly formkernel_take_base_tris: (a: number) => [number, number];
    readonly formkernel_take_cover: (a: number) => [number, number];
    readonly formkernel_take_cut: (a: number) => [number, number];
    readonly formkernel_take_editor_hid: (a: number) => [number, number];
    readonly formkernel_take_exposed: (a: number) => [number, number];
    readonly formkernel_take_field: (a: number) => [number, number];
    readonly formkernel_take_index: (a: number) => [number, number];
    readonly formkernel_take_layer: (a: number) => [number, number];
    readonly formkernel_take_lvl_full: (a: number) => [number, number];
    readonly formkernel_take_lvl_hem: (a: number) => [number, number];
    readonly formkernel_take_lvl_hid: (a: number) => [number, number];
    readonly formkernel_take_lvl_index: (a: number) => [number, number];
    readonly formkernel_take_lvl_layer: (a: number) => [number, number];
    readonly formkernel_take_lvl_skin: (a: number) => [number, number];
    readonly formkernel_take_outer: (a: number) => [number, number];
    readonly formkernel_take_skin: (a: number) => [number, number];
    readonly gather3: (a: number, b: number, c: number, d: number) => [number, number];
    readonly group_middle: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number];
    readonly hem_field: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => [number, number];
    readonly hid_has_cover: (a: number) => number;
    readonly hid_has_hid: (a: number) => number;
    readonly hid_take_cover: (a: number) => [number, number];
    readonly hid_take_hid: (a: number) => [number, number];
    readonly hidden_index: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly hidden_verts: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number];
    readonly hide_at_level: (a: number, b: number, c: number, d: number, e: number, f: any, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number, p: number, q: number) => number;
    readonly hide_layer: (a: number, b: number, c: number, d: number) => [number, number];
    readonly island_frames: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: any) => void;
    readonly layer_tris: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number];
    readonly level_layer: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: any) => number;
    readonly level_runs: (a: number, b: number, c: number, d: number) => [number, number];
    readonly levellayer_take_layer: (a: number) => [number, number];
    readonly levellayer_take_outer: (a: number) => [number, number];
    readonly levellayer_take_skin: (a: number) => [number, number];
    readonly lift_pants: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number) => [number, number];
    readonly marks: (a: number, b: number, c: number) => [number, number];
    readonly mask_tris: (a: number, b: number, c: any, d: number, e: number, f: number) => void;
    readonly measure: (a: number, b: number) => [number, number];
    readonly nearest: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly own_ok: (a: number) => number;
    readonly own_take: (a: number) => [number, number];
    readonly pants_cover: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number) => number;
    readonly pants_field: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number];
    readonly pants_hits: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => [number, number];
    readonly pick_body: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number) => number;
    readonly ray_hits: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number];
    readonly raymeshes_add: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly raymeshes_clear: (a: number) => void;
    readonly raymeshes_count: (a: number) => number;
    readonly raymeshes_new: () => number;
    readonly ridge_layout: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: any) => number;
    readonly ridges_bits: (a: number) => number;
    readonly ridges_uniforms: (a: number) => [number, number];
    readonly rig_weights: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number];
    readonly runs_marked: (a: number, b: number, c: number) => [number, number];
    readonly same_f32: (a: number, b: number, c: number, d: number) => number;
    readonly same_u32: (a: number, b: number, c: number, d: number) => number;
    readonly same_u8: (a: number, b: number, c: number, d: number) => number;
    readonly tile_identity: (a: number) => [number, number];
    readonly unique_in_order: (a: number, b: number, c: number) => [number, number];
    readonly uv_islands: (a: number, b: number, c: number, d: number) => [number, number];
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
