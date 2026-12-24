/* tslint:disable */
/* eslint-disable */

/**
 * what a hair worker keeps of the base for its grows (grow.ts init's `hp` and `ring`), and grow.ts's own loops
 */
export class HairGrowKit {
    free(): void;
    [Symbol.dispose](): void;
    hash_a(): number;
    hash(face: Uint8Array): void;
    hash_b(): number;
    /**
     * scalpHash: begun, given each face's bytes, its two lanes read
     */
    hash_begin(): void;
    hp_len(): number;
    /**
     * the base's places on his head (3 a vertex)
     */
    hp_ptr(): number;
    /**
     * the base's `n` places, its triangles, the hair head's fit (scale, offset)
     */
    constructor(pos: Float32Array, n: number, tri: Uint32Array, scale: number, ox: number, oy: number, oz: number);
    /**
     * overRoots: his roots' cache with more roots (read through the pointers, then let go with roots_drop)
     */
    over_roots(tri: Uint32Array, data: Float32Array, start: Uint32Array, per_tri: Uint16Array, over: number): void;
    /**
     * the rings (ringsOf: `at` n + 1, `nb`), for the proof
     */
    ring_at_ptr(): number;
    ring_nb_len(): number;
    ring_nb_ptr(): number;
    roots_data_ptr(): number;
    roots_drop(): void;
    roots_n(): number;
    roots_per_tri_ptr(): number;
    roots_start_ptr(): number;
    roots_tri_ptr(): number;
    /**
     * grow's two passes over the rings, on its `edit` (4 a vertex), in place
     */
    smooth(edit: Float32Array): void;
}

/**
 * place.ts nearAnchors for one PlaceCtx: its anchors given once
 */
export class HairNear {
    free(): void;
    [Symbol.dispose](): void;
    at_ptr(): number;
    /**
     * nearAnchors(c, pos): false for its null; else each vertex's four in `at_ptr` (u32) and `w_ptr` (f32), 4 a vertex
     */
    near(pos: Float32Array): boolean;
    /**
     * `anchor_at` PlaceCtx.anchorAt, `anchor_ids` anchorIds, `render_of` renderOf, `anchor_head` anchorHead
     */
    constructor(anchor_at: Float32Array, anchor_ids: Uint32Array, render_of: Uint32Array, anchor_head: number);
    w_ptr(): number;
}

/**
 * place.ts PlaceCtx: what every placing reads, given once a worker
 */
export class HairPlaceCtx {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * the hair head's fit (json.fit: `scale`, offset `ox`, `oy`, `oz`), hm08's base places, each base vertex's render
     * vertex, the anchors (base vertices, the head's first), their base places, how many are the head's, the base's
     * triangles and each vertex's (CSR)
     */
    constructor(scale: number, ox: number, oy: number, oz: number, base_pos: Float32Array, render_of: Uint32Array, anchor_ids: Uint32Array, anchor_src: Float32Array, anchor_head: number, base_tri: Uint32Array, vt_at: Uint32Array, vt_tri: Uint32Array);
}

/**
 * a person's placing in the hair worker (grow.ts Placing: its memo, the style it grew last, what it is placed on),
 * and its last placing's answers, read through the pointers
 */
export class HairPlacing {
    free(): void;
    [Symbol.dispose](): void;
    cards_n(): number;
    cards_nrm_ptr(): number;
    cards_pos_ptr(): number;
    cards_tan_ptr(): number;
    /**
     * `push`: how far it is drawn standing off where it was fitted (fit.ts ShellGarment.push; 0 none)
     */
    garment_add(positions: Float32Array, index: Uint32Array, tucked: Uint32Array, has_tucked: boolean, push: number): void;
    /**
     * the clothes worn: none, then each that can lie under hair (fit.ts UNDER_HAIR) added
     */
    garments_clear(): void;
    has_cards(): boolean;
    hat_clear(): void;
    /**
     * the hat worn (hat.ts HatVolume: `head` its centre, rim centre, rim normal, rows, cols), or none
     */
    hat_set(head: Float64Array, radius: Float32Array, rim: Float32Array): void;
    /**
     * grow.ts keepGrown: a new style (its sets and cards follow)
     */
    keep_begin(): void;
    /**
     * its cards as grown (his head space): places, normals, the strands' directions
     */
    keep_cards(pos: Float32Array, nrm: Int8Array, tan: Int8Array): void;
    /**
     * the cards' rest (after keep_cards): the card vertices bound to the body and their binding
     */
    keep_rest(vertex: Uint32Array, bind_count: number, tri: Uint32Array, bary: Float32Array, lift: Float32Array, bvertex: Uint32Array): void;
    /**
     * one of its sets: `kind` 0 the head's, 1 the face's; its strands' count, binding and randoms (aRnd)
     */
    keep_set(kind: number, count: number, bind_count: number, tri: Uint32Array, bary: Float32Array, lift: Float32Array, vertex: Uint32Array, rnd: Float32Array): void;
    constructor();
    /**
     * placeNow: the hair onto the character; false where it answers null (nothing grown, no positions)
     */
    place(ctx: HairPlaceCtx): boolean;
    res_ptr(): number;
    root_ptr(i: number): number;
    rot_ptr(i: number): number;
    set_count(i: number): number;
    set_kind(i: number): number;
    /**
     * the character's render positions (PlaceRequest.pos)
     */
    set_pos(pos: Float32Array): void;
    /**
     * the answers: the sets (their kinds, counts, roots and turns: 4 f32 a root), the cards (`cards_n` vertices:
     * places f32 ×3, normals and directions i8 ×4), the numbers (`res_ptr`, f64: place.rs R_*)
     */
    sets(): number;
}

/**
 * fit.ts SkinIndex: hm08's triangles with a corner above `min_y` hashed on a 1 cm lattice (base places), and roots
 * bound to them
 */
export class HairSkin {
    free(): void;
    [Symbol.dispose](): void;
    bary_ptr(): number;
    /**
     * SkinIndex.bind(json, roots, reach): `roots` in his head space (3 a root), `scale` and `ox`, `oy`, `oz` the hair
     * head's fit (json.fit.scale, json.fit.offset); the binding into this one's buffers (`count`, `*_ptr`). Its count
     */
    bind(roots: Float32Array, reach: number, scale: number, ox: number, oy: number, oz: number): number;
    count(): number;
    lift_ptr(): number;
    /**
     * `pos` hm08's base places (3 a vertex), `tri` its triangles (3 a triangle), `min_y` the cut (base places)
     */
    constructor(pos: Float32Array, tri: Uint32Array, min_y: number);
    /**
     * grow.ts onTheSkin(bind.lift, facial ? rnd : null) on the last binding: `facial` false, rnd is not read
     */
    on_the_skin(rnd: Float32Array, facial: boolean): void;
    /**
     * grow.ts restOf's binding: `pos` the cards' vertices (his head space), bound within `reach`, only the bound kept
     * (the binding packed in the buffers, each one's card vertex in `rest_vertex_ptr`). How many
     */
    rest(pos: Float32Array, reach: number, scale: number, ox: number, oy: number, oz: number): number;
    rest_vertex_ptr(): number;
    tri_ptr(): number;
    vertex_ptr(): number;
}

/**
 * a grown head's cards and strands cut to what its level may cost (slim.rs)
 */
export class HairSlim {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * the cards within `most` triangles: the triangles left
     */
    cards(pos: Float32Array, nrm: Int8Array, index: Uint32Array, most: number): number;
    cards_had(): number;
    cards_kept(): number;
    /**
     * the kept ones of an attribute (`size` bytes each), read through `out_ptr`
     */
    gather(src: Uint8Array, size: number): void;
    index_len(): number;
    index_ptr(): number;
    kept(): number;
    constructor();
    out_ptr(): number;
    pos_ptr(): number;
    /**
     * the strands within each part's cap: each part's widening
     */
    strands(rnd: Float32Array, map: Float32Array, caps: Uint32Array, drawn: Uint8Array, wider: number): Float32Array;
}

/**
 * trimAtSlits: the brow hairs cut at the slits (`len` cut in place)
 */
export function hair_trim_at_slits(count: number, rnd: Float32Array, root: Float32Array, comb: Float32Array, len: Float32Array, slits: Float64Array): void;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_hairgrowkit_free: (a: number, b: number) => void;
    readonly __wbg_hairnear_free: (a: number, b: number) => void;
    readonly __wbg_hairplacectx_free: (a: number, b: number) => void;
    readonly __wbg_hairplacing_free: (a: number, b: number) => void;
    readonly __wbg_hairskin_free: (a: number, b: number) => void;
    readonly __wbg_hairslim_free: (a: number, b: number) => void;
    readonly hair_trim_at_slits: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: any, k: number, l: number) => void;
    readonly hairgrowkit_hash: (a: number, b: number, c: number) => void;
    readonly hairgrowkit_hash_a: (a: number) => number;
    readonly hairgrowkit_hash_b: (a: number) => number;
    readonly hairgrowkit_hash_begin: (a: number) => void;
    readonly hairgrowkit_hp_len: (a: number) => number;
    readonly hairgrowkit_hp_ptr: (a: number) => number;
    readonly hairgrowkit_new: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => number;
    readonly hairgrowkit_over_roots: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number) => void;
    readonly hairgrowkit_ring_at_ptr: (a: number) => number;
    readonly hairgrowkit_ring_nb_len: (a: number) => number;
    readonly hairgrowkit_ring_nb_ptr: (a: number) => number;
    readonly hairgrowkit_roots_data_ptr: (a: number) => number;
    readonly hairgrowkit_roots_drop: (a: number) => void;
    readonly hairgrowkit_roots_n: (a: number) => number;
    readonly hairgrowkit_roots_per_tri_ptr: (a: number) => number;
    readonly hairgrowkit_roots_start_ptr: (a: number) => number;
    readonly hairgrowkit_roots_tri_ptr: (a: number) => number;
    readonly hairgrowkit_smooth: (a: number, b: number, c: number, d: any) => void;
    readonly hairnear_at_ptr: (a: number) => number;
    readonly hairnear_near: (a: number, b: number, c: number) => number;
    readonly hairnear_new: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => number;
    readonly hairnear_w_ptr: (a: number) => number;
    readonly hairplacectx_new: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number, p: number, q: number, r: number, s: number) => number;
    readonly hairplacing_cards_n: (a: number) => number;
    readonly hairplacing_cards_nrm_ptr: (a: number) => number;
    readonly hairplacing_cards_pos_ptr: (a: number) => number;
    readonly hairplacing_cards_tan_ptr: (a: number) => number;
    readonly hairplacing_garment_add: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => void;
    readonly hairplacing_garments_clear: (a: number) => void;
    readonly hairplacing_has_cards: (a: number) => number;
    readonly hairplacing_hat_clear: (a: number) => void;
    readonly hairplacing_hat_set: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
    readonly hairplacing_keep_begin: (a: number) => void;
    readonly hairplacing_keep_cards: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
    readonly hairplacing_keep_rest: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number) => void;
    readonly hairplacing_keep_set: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number) => void;
    readonly hairplacing_new: () => number;
    readonly hairplacing_place: (a: number, b: number) => number;
    readonly hairplacing_res_ptr: (a: number) => number;
    readonly hairplacing_root_ptr: (a: number, b: number) => number;
    readonly hairplacing_rot_ptr: (a: number, b: number) => number;
    readonly hairplacing_set_count: (a: number, b: number) => number;
    readonly hairplacing_set_kind: (a: number, b: number) => number;
    readonly hairplacing_set_pos: (a: number, b: number, c: number) => void;
    readonly hairplacing_sets: (a: number) => number;
    readonly hairskin_bary_ptr: (a: number) => number;
    readonly hairskin_bind: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => number;
    readonly hairskin_count: (a: number) => number;
    readonly hairskin_lift_ptr: (a: number) => number;
    readonly hairskin_new: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly hairskin_on_the_skin: (a: number, b: number, c: number, d: number) => void;
    readonly hairskin_rest: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => number;
    readonly hairskin_rest_vertex_ptr: (a: number) => number;
    readonly hairskin_tri_ptr: (a: number) => number;
    readonly hairskin_vertex_ptr: (a: number) => number;
    readonly hairslim_cards: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => number;
    readonly hairslim_cards_had: (a: number) => number;
    readonly hairslim_cards_kept: (a: number) => number;
    readonly hairslim_gather: (a: number, b: number, c: number, d: number) => void;
    readonly hairslim_index_len: (a: number) => number;
    readonly hairslim_index_ptr: (a: number) => number;
    readonly hairslim_kept: (a: number) => number;
    readonly hairslim_new: () => number;
    readonly hairslim_out_ptr: (a: number) => number;
    readonly hairslim_pos_ptr: (a: number) => number;
    readonly hairslim_strands: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number) => [number, number];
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
