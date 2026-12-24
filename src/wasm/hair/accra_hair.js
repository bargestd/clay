/* @ts-self-types="./accra_hair.d.ts" */

/**
 * what a hair worker keeps of the base for its grows (grow.ts init's `hp` and `ring`), and grow.ts's own loops
 */
export class HairGrowKit {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        HairGrowKitFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_hairgrowkit_free(ptr, 0);
    }
    /**
     * @returns {number}
     */
    hash_a() {
        const ret = wasm.hairgrowkit_hash_a(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {Uint8Array} face
     */
    hash(face) {
        const ptr0 = passArray8ToWasm0(face, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.hairgrowkit_hash(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * @returns {number}
     */
    hash_b() {
        const ret = wasm.hairgrowkit_hash_b(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * scalpHash: begun, given each face's bytes, its two lanes read
     */
    hash_begin() {
        wasm.hairgrowkit_hash_begin(this.__wbg_ptr);
    }
    /**
     * @returns {number}
     */
    hp_len() {
        const ret = wasm.hairgrowkit_hp_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the base's places on his head (3 a vertex)
     * @returns {number}
     */
    hp_ptr() {
        const ret = wasm.hairgrowkit_hp_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the base's `n` places, its triangles, the hair head's fit (scale, offset)
     * @param {Float32Array} pos
     * @param {number} n
     * @param {Uint32Array} tri
     * @param {number} scale
     * @param {number} ox
     * @param {number} oy
     * @param {number} oz
     */
    constructor(pos, n, tri, scale, ox, oy, oz) {
        const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(tri, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.hairgrowkit_new(ptr0, len0, n, ptr1, len1, scale, ox, oy, oz);
        this.__wbg_ptr = ret;
        HairGrowKitFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * overRoots: his roots' cache with more roots (read through the pointers, then let go with roots_drop)
     * @param {Uint32Array} tri
     * @param {Float32Array} data
     * @param {Uint32Array} start
     * @param {Uint16Array} per_tri
     * @param {number} over
     */
    over_roots(tri, data, start, per_tri, over) {
        const ptr0 = passArray32ToWasm0(tri, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(data, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray32ToWasm0(start, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArray16ToWasm0(per_tri, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        wasm.hairgrowkit_over_roots(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, over);
    }
    /**
     * the rings (ringsOf: `at` n + 1, `nb`), for the proof
     * @returns {number}
     */
    ring_at_ptr() {
        const ret = wasm.hairgrowkit_ring_at_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    ring_nb_len() {
        const ret = wasm.hairgrowkit_ring_nb_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    ring_nb_ptr() {
        const ret = wasm.hairgrowkit_ring_nb_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    roots_data_ptr() {
        const ret = wasm.hairgrowkit_roots_data_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    roots_drop() {
        wasm.hairgrowkit_roots_drop(this.__wbg_ptr);
    }
    /**
     * @returns {number}
     */
    roots_n() {
        const ret = wasm.hairgrowkit_roots_n(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    roots_per_tri_ptr() {
        const ret = wasm.hairgrowkit_roots_per_tri_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    roots_start_ptr() {
        const ret = wasm.hairgrowkit_roots_start_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    roots_tri_ptr() {
        const ret = wasm.hairgrowkit_roots_tri_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * grow's two passes over the rings, on its `edit` (4 a vertex), in place
     * @param {Float32Array} edit
     */
    smooth(edit) {
        var ptr0 = passArrayF32ToWasm0(edit, wasm.__wbindgen_malloc);
        var len0 = WASM_VECTOR_LEN;
        wasm.hairgrowkit_smooth(this.__wbg_ptr, ptr0, len0, edit);
    }
}
if (Symbol.dispose) HairGrowKit.prototype[Symbol.dispose] = HairGrowKit.prototype.free;

/**
 * place.ts nearAnchors for one PlaceCtx: its anchors given once
 */
export class HairNear {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        HairNearFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_hairnear_free(ptr, 0);
    }
    /**
     * @returns {number}
     */
    at_ptr() {
        const ret = wasm.hairnear_at_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * nearAnchors(c, pos): false for its null; else each vertex's four in `at_ptr` (u32) and `w_ptr` (f32), 4 a vertex
     * @param {Float32Array} pos
     * @returns {boolean}
     */
    near(pos) {
        const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.hairnear_near(this.__wbg_ptr, ptr0, len0);
        return ret !== 0;
    }
    /**
     * `anchor_at` PlaceCtx.anchorAt, `anchor_ids` anchorIds, `render_of` renderOf, `anchor_head` anchorHead
     * @param {Float32Array} anchor_at
     * @param {Uint32Array} anchor_ids
     * @param {Uint32Array} render_of
     * @param {number} anchor_head
     */
    constructor(anchor_at, anchor_ids, render_of, anchor_head) {
        const ptr0 = passArrayF32ToWasm0(anchor_at, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(anchor_ids, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray32ToWasm0(render_of, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ret = wasm.hairnear_new(ptr0, len0, ptr1, len1, ptr2, len2, anchor_head);
        this.__wbg_ptr = ret;
        HairNearFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @returns {number}
     */
    w_ptr() {
        const ret = wasm.hairnear_w_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
}
if (Symbol.dispose) HairNear.prototype[Symbol.dispose] = HairNear.prototype.free;

/**
 * place.ts PlaceCtx: what every placing reads, given once a worker
 */
export class HairPlaceCtx {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        HairPlaceCtxFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_hairplacectx_free(ptr, 0);
    }
    /**
     * the hair head's fit (json.fit: `scale`, offset `ox`, `oy`, `oz`), hm08's base places, each base vertex's render
     * vertex, the anchors (base vertices, the head's first), their base places, how many are the head's, the base's
     * triangles and each vertex's (CSR)
     * @param {number} scale
     * @param {number} ox
     * @param {number} oy
     * @param {number} oz
     * @param {Float32Array} base_pos
     * @param {Uint32Array} render_of
     * @param {Uint32Array} anchor_ids
     * @param {Float32Array} anchor_src
     * @param {number} anchor_head
     * @param {Uint32Array} base_tri
     * @param {Uint32Array} vt_at
     * @param {Uint32Array} vt_tri
     */
    constructor(scale, ox, oy, oz, base_pos, render_of, anchor_ids, anchor_src, anchor_head, base_tri, vt_at, vt_tri) {
        const ptr0 = passArrayF32ToWasm0(base_pos, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(render_of, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray32ToWasm0(anchor_ids, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArrayF32ToWasm0(anchor_src, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ptr4 = passArray32ToWasm0(base_tri, wasm.__wbindgen_malloc);
        const len4 = WASM_VECTOR_LEN;
        const ptr5 = passArray32ToWasm0(vt_at, wasm.__wbindgen_malloc);
        const len5 = WASM_VECTOR_LEN;
        const ptr6 = passArray32ToWasm0(vt_tri, wasm.__wbindgen_malloc);
        const len6 = WASM_VECTOR_LEN;
        const ret = wasm.hairplacectx_new(scale, ox, oy, oz, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, anchor_head, ptr4, len4, ptr5, len5, ptr6, len6);
        this.__wbg_ptr = ret;
        HairPlaceCtxFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
}
if (Symbol.dispose) HairPlaceCtx.prototype[Symbol.dispose] = HairPlaceCtx.prototype.free;

/**
 * a person's placing in the hair worker (grow.ts Placing: its memo, the style it grew last, what it is placed on),
 * and its last placing's answers, read through the pointers
 */
export class HairPlacing {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        HairPlacingFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_hairplacing_free(ptr, 0);
    }
    /**
     * @returns {number}
     */
    cards_n() {
        const ret = wasm.hairplacing_cards_n(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    cards_nrm_ptr() {
        const ret = wasm.hairplacing_cards_nrm_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    cards_pos_ptr() {
        const ret = wasm.hairplacing_cards_pos_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    cards_tan_ptr() {
        const ret = wasm.hairplacing_cards_tan_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * `push`: how far it is drawn standing off where it was fitted (fit.ts ShellGarment.push; 0 none)
     * @param {Float32Array} positions
     * @param {Uint32Array} index
     * @param {Uint32Array} tucked
     * @param {boolean} has_tucked
     * @param {number} push
     */
    garment_add(positions, index, tucked, has_tucked, push) {
        const ptr0 = passArrayF32ToWasm0(positions, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(index, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray32ToWasm0(tucked, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        wasm.hairplacing_garment_add(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, has_tucked, push);
    }
    /**
     * the clothes worn: none, then each that can lie under hair (fit.ts UNDER_HAIR) added
     */
    garments_clear() {
        wasm.hairplacing_garments_clear(this.__wbg_ptr);
    }
    /**
     * @returns {boolean}
     */
    has_cards() {
        const ret = wasm.hairplacing_has_cards(this.__wbg_ptr);
        return ret !== 0;
    }
    hat_clear() {
        wasm.hairplacing_hat_clear(this.__wbg_ptr);
    }
    /**
     * the hat worn (hat.ts HatVolume: `head` its centre, rim centre, rim normal, rows, cols), or none
     * @param {Float64Array} head
     * @param {Float32Array} radius
     * @param {Float32Array} rim
     */
    hat_set(head, radius, rim) {
        const ptr0 = passArrayF64ToWasm0(head, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(radius, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF32ToWasm0(rim, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        wasm.hairplacing_hat_set(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2);
    }
    /**
     * grow.ts keepGrown: a new style (its sets and cards follow)
     */
    keep_begin() {
        wasm.hairplacing_keep_begin(this.__wbg_ptr);
    }
    /**
     * its cards as grown (his head space): places, normals, the strands' directions
     * @param {Float32Array} pos
     * @param {Int8Array} nrm
     * @param {Int8Array} tan
     */
    keep_cards(pos, nrm, tan) {
        const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray8ToWasm0(nrm, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray8ToWasm0(tan, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        wasm.hairplacing_keep_cards(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2);
    }
    /**
     * the cards' rest (after keep_cards): the card vertices bound to the body and their binding
     * @param {Uint32Array} vertex
     * @param {number} bind_count
     * @param {Uint32Array} tri
     * @param {Float32Array} bary
     * @param {Float32Array} lift
     * @param {Uint32Array} bvertex
     */
    keep_rest(vertex, bind_count, tri, bary, lift, bvertex) {
        const ptr0 = passArray32ToWasm0(vertex, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(tri, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF32ToWasm0(bary, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArrayF32ToWasm0(lift, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ptr4 = passArray32ToWasm0(bvertex, wasm.__wbindgen_malloc);
        const len4 = WASM_VECTOR_LEN;
        wasm.hairplacing_keep_rest(this.__wbg_ptr, ptr0, len0, bind_count, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4);
    }
    /**
     * one of its sets: `kind` 0 the head's, 1 the face's; its strands' count, binding and randoms (aRnd)
     * @param {number} kind
     * @param {number} count
     * @param {number} bind_count
     * @param {Uint32Array} tri
     * @param {Float32Array} bary
     * @param {Float32Array} lift
     * @param {Uint32Array} vertex
     * @param {Float32Array} rnd
     */
    keep_set(kind, count, bind_count, tri, bary, lift, vertex, rnd) {
        const ptr0 = passArray32ToWasm0(tri, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(bary, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF32ToWasm0(lift, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArray32ToWasm0(vertex, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ptr4 = passArrayF32ToWasm0(rnd, wasm.__wbindgen_malloc);
        const len4 = WASM_VECTOR_LEN;
        wasm.hairplacing_keep_set(this.__wbg_ptr, kind, count, bind_count, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4);
    }
    constructor() {
        const ret = wasm.hairplacing_new();
        this.__wbg_ptr = ret;
        HairPlacingFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * placeNow: the hair onto the character; false where it answers null (nothing grown, no positions)
     * @param {HairPlaceCtx} ctx
     * @returns {boolean}
     */
    place(ctx) {
        _assertClass(ctx, HairPlaceCtx);
        const ret = wasm.hairplacing_place(this.__wbg_ptr, ctx.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * @returns {number}
     */
    res_ptr() {
        const ret = wasm.hairplacing_res_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} i
     * @returns {number}
     */
    root_ptr(i) {
        const ret = wasm.hairplacing_root_ptr(this.__wbg_ptr, i);
        return ret >>> 0;
    }
    /**
     * @param {number} i
     * @returns {number}
     */
    rot_ptr(i) {
        const ret = wasm.hairplacing_rot_ptr(this.__wbg_ptr, i);
        return ret >>> 0;
    }
    /**
     * @param {number} i
     * @returns {number}
     */
    set_count(i) {
        const ret = wasm.hairplacing_set_count(this.__wbg_ptr, i);
        return ret >>> 0;
    }
    /**
     * @param {number} i
     * @returns {number}
     */
    set_kind(i) {
        const ret = wasm.hairplacing_set_kind(this.__wbg_ptr, i);
        return ret;
    }
    /**
     * the character's render positions (PlaceRequest.pos)
     * @param {Float32Array} pos
     */
    set_pos(pos) {
        const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.hairplacing_set_pos(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * the answers: the sets (their kinds, counts, roots and turns: 4 f32 a root), the cards (`cards_n` vertices:
     * places f32 ×3, normals and directions i8 ×4), the numbers (`res_ptr`, f64: place.rs R_*)
     * @returns {number}
     */
    sets() {
        const ret = wasm.hairplacing_sets(this.__wbg_ptr);
        return ret >>> 0;
    }
}
if (Symbol.dispose) HairPlacing.prototype[Symbol.dispose] = HairPlacing.prototype.free;

/**
 * fit.ts SkinIndex: hm08's triangles with a corner above `min_y` hashed on a 1 cm lattice (base places), and roots
 * bound to them
 */
export class HairSkin {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        HairSkinFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_hairskin_free(ptr, 0);
    }
    /**
     * @returns {number}
     */
    bary_ptr() {
        const ret = wasm.hairskin_bary_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * SkinIndex.bind(json, roots, reach): `roots` in his head space (3 a root), `scale` and `ox`, `oy`, `oz` the hair
     * head's fit (json.fit.scale, json.fit.offset); the binding into this one's buffers (`count`, `*_ptr`). Its count
     * @param {Float32Array} roots
     * @param {number} reach
     * @param {number} scale
     * @param {number} ox
     * @param {number} oy
     * @param {number} oz
     * @returns {number}
     */
    bind(roots, reach, scale, ox, oy, oz) {
        const ptr0 = passArrayF32ToWasm0(roots, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.hairskin_bind(this.__wbg_ptr, ptr0, len0, reach, scale, ox, oy, oz);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    count() {
        const ret = wasm.hairskin_count(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    lift_ptr() {
        const ret = wasm.hairskin_lift_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * `pos` hm08's base places (3 a vertex), `tri` its triangles (3 a triangle), `min_y` the cut (base places)
     * @param {Float32Array} pos
     * @param {Uint32Array} tri
     * @param {number} min_y
     */
    constructor(pos, tri, min_y) {
        const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(tri, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.hairskin_new(ptr0, len0, ptr1, len1, min_y);
        this.__wbg_ptr = ret;
        HairSkinFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * grow.ts onTheSkin(bind.lift, facial ? rnd : null) on the last binding: `facial` false, rnd is not read
     * @param {Float32Array} rnd
     * @param {boolean} facial
     */
    on_the_skin(rnd, facial) {
        const ptr0 = passArrayF32ToWasm0(rnd, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.hairskin_on_the_skin(this.__wbg_ptr, ptr0, len0, facial);
    }
    /**
     * grow.ts restOf's binding: `pos` the cards' vertices (his head space), bound within `reach`, only the bound kept
     * (the binding packed in the buffers, each one's card vertex in `rest_vertex_ptr`). How many
     * @param {Float32Array} pos
     * @param {number} reach
     * @param {number} scale
     * @param {number} ox
     * @param {number} oy
     * @param {number} oz
     * @returns {number}
     */
    rest(pos, reach, scale, ox, oy, oz) {
        const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.hairskin_rest(this.__wbg_ptr, ptr0, len0, reach, scale, ox, oy, oz);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    rest_vertex_ptr() {
        const ret = wasm.hairskin_rest_vertex_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    tri_ptr() {
        const ret = wasm.hairskin_tri_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    vertex_ptr() {
        const ret = wasm.hairskin_vertex_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
}
if (Symbol.dispose) HairSkin.prototype[Symbol.dispose] = HairSkin.prototype.free;

/**
 * a grown head's cards and strands cut to what its level may cost (slim.rs)
 */
export class HairSlim {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        HairSlimFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_hairslim_free(ptr, 0);
    }
    /**
     * the cards within `most` triangles: the triangles left
     * @param {Float32Array} pos
     * @param {Int8Array} nrm
     * @param {Uint32Array} index
     * @param {number} most
     * @returns {number}
     */
    cards(pos, nrm, index, most) {
        const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray8ToWasm0(nrm, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray32ToWasm0(index, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ret = wasm.hairslim_cards(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, most);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    cards_had() {
        const ret = wasm.hairslim_cards_had(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    cards_kept() {
        const ret = wasm.hairslim_cards_kept(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the kept ones of an attribute (`size` bytes each), read through `out_ptr`
     * @param {Uint8Array} src
     * @param {number} size
     */
    gather(src, size) {
        const ptr0 = passArray8ToWasm0(src, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.hairslim_gather(this.__wbg_ptr, ptr0, len0, size);
    }
    /**
     * @returns {number}
     */
    index_len() {
        const ret = wasm.hairslim_index_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    index_ptr() {
        const ret = wasm.hairslim_index_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    kept() {
        const ret = wasm.hairslim_kept(this.__wbg_ptr);
        return ret >>> 0;
    }
    constructor() {
        const ret = wasm.hairslim_new();
        this.__wbg_ptr = ret;
        HairSlimFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @returns {number}
     */
    out_ptr() {
        const ret = wasm.hairslim_out_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    pos_ptr() {
        const ret = wasm.hairslim_pos_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the strands within each part's cap: each part's widening
     * @param {Float32Array} rnd
     * @param {Float32Array} map
     * @param {Uint32Array} caps
     * @param {Uint8Array} drawn
     * @param {number} wider
     * @returns {Float32Array}
     */
    strands(rnd, map, caps, drawn, wider) {
        const ptr0 = passArrayF32ToWasm0(rnd, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(map, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray32ToWasm0(caps, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArray8ToWasm0(drawn, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ret = wasm.hairslim_strands(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, wider);
        var v5 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v5;
    }
}
if (Symbol.dispose) HairSlim.prototype[Symbol.dispose] = HairSlim.prototype.free;

/**
 * trimAtSlits: the brow hairs cut at the slits (`len` cut in place)
 * @param {number} count
 * @param {Float32Array} rnd
 * @param {Float32Array} root
 * @param {Float32Array} comb
 * @param {Float32Array} len
 * @param {Float64Array} slits
 */
export function hair_trim_at_slits(count, rnd, root, comb, len, slits) {
    const ptr0 = passArrayF32ToWasm0(rnd, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArrayF32ToWasm0(root, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passArrayF32ToWasm0(comb, wasm.__wbindgen_malloc);
    const len2 = WASM_VECTOR_LEN;
    var ptr3 = passArrayF32ToWasm0(len, wasm.__wbindgen_malloc);
    var len3 = WASM_VECTOR_LEN;
    const ptr4 = passArrayF64ToWasm0(slits, wasm.__wbindgen_malloc);
    const len4 = WASM_VECTOR_LEN;
    wasm.hair_trim_at_slits(count, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, len, ptr4, len4);
}
function __wbg_get_imports() {
    const import0 = {
        __proto__: null,
        __wbg___wbindgen_copy_to_typed_array_88899a52af046901: function(arg0, arg1, arg2) {
            new Uint8Array(arg2.buffer, arg2.byteOffset, arg2.byteLength).set(getArrayU8FromWasm0(arg0, arg1));
        },
        __wbg___wbindgen_throw_41e9ee4f547fc59a: function(arg0, arg1) {
            throw new Error(getStringFromWasm0(arg0, arg1));
        },
        __wbg_acos_79e843e0fb37ffe7: function(arg0) {
            const ret = Math.acos(arg0);
            return ret;
        },
        __wbg_atan2_b595631233298db1: function(arg0, arg1) {
            const ret = Math.atan2(arg0, arg1);
            return ret;
        },
        __wbg_now_afc159379b756d21: function() {
            const ret = performance.now();
            return ret;
        },
        __wbindgen_init_externref_table: function() {
            const table = wasm.__wbindgen_externrefs;
            const offset = table.grow(4);
            table.set(0, undefined);
            table.set(offset + 0, undefined);
            table.set(offset + 1, null);
            table.set(offset + 2, true);
            table.set(offset + 3, false);
        },
    };
    return {
        __proto__: null,
        "./accra_hair_bg.js": import0,
    };
}

const HairGrowKitFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_hairgrowkit_free(ptr, 1));
const HairNearFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_hairnear_free(ptr, 1));
const HairPlaceCtxFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_hairplacectx_free(ptr, 1));
const HairPlacingFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_hairplacing_free(ptr, 1));
const HairSkinFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_hairskin_free(ptr, 1));
const HairSlimFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_hairslim_free(ptr, 1));

function _assertClass(instance, klass) {
    if (!(instance instanceof klass)) {
        throw new Error(`expected instance of ${klass.name}`);
    }
}

function getArrayF32FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getFloat32ArrayMemory0().subarray(ptr / 4, ptr / 4 + len);
}

function getArrayU8FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getUint8ArrayMemory0().subarray(ptr / 1, ptr / 1 + len);
}

let cachedFloat32ArrayMemory0 = null;
function getFloat32ArrayMemory0() {
    if (cachedFloat32ArrayMemory0 === null || cachedFloat32ArrayMemory0.byteLength === 0) {
        cachedFloat32ArrayMemory0 = new Float32Array(wasm.memory.buffer);
    }
    return cachedFloat32ArrayMemory0;
}

let cachedFloat64ArrayMemory0 = null;
function getFloat64ArrayMemory0() {
    if (cachedFloat64ArrayMemory0 === null || cachedFloat64ArrayMemory0.byteLength === 0) {
        cachedFloat64ArrayMemory0 = new Float64Array(wasm.memory.buffer);
    }
    return cachedFloat64ArrayMemory0;
}

function getStringFromWasm0(ptr, len) {
    return decodeText(ptr >>> 0, len);
}

let cachedUint16ArrayMemory0 = null;
function getUint16ArrayMemory0() {
    if (cachedUint16ArrayMemory0 === null || cachedUint16ArrayMemory0.byteLength === 0) {
        cachedUint16ArrayMemory0 = new Uint16Array(wasm.memory.buffer);
    }
    return cachedUint16ArrayMemory0;
}

let cachedUint32ArrayMemory0 = null;
function getUint32ArrayMemory0() {
    if (cachedUint32ArrayMemory0 === null || cachedUint32ArrayMemory0.byteLength === 0) {
        cachedUint32ArrayMemory0 = new Uint32Array(wasm.memory.buffer);
    }
    return cachedUint32ArrayMemory0;
}

let cachedUint8ArrayMemory0 = null;
function getUint8ArrayMemory0() {
    if (cachedUint8ArrayMemory0 === null || cachedUint8ArrayMemory0.byteLength === 0) {
        cachedUint8ArrayMemory0 = new Uint8Array(wasm.memory.buffer);
    }
    return cachedUint8ArrayMemory0;
}

function passArray16ToWasm0(arg, malloc) {
    const ptr = malloc(arg.length * 2, 2) >>> 0;
    getUint16ArrayMemory0().set(arg, ptr / 2);
    WASM_VECTOR_LEN = arg.length;
    return ptr;
}

function passArray32ToWasm0(arg, malloc) {
    const ptr = malloc(arg.length * 4, 4) >>> 0;
    getUint32ArrayMemory0().set(arg, ptr / 4);
    WASM_VECTOR_LEN = arg.length;
    return ptr;
}

function passArray8ToWasm0(arg, malloc) {
    const ptr = malloc(arg.length * 1, 1) >>> 0;
    getUint8ArrayMemory0().set(arg, ptr / 1);
    WASM_VECTOR_LEN = arg.length;
    return ptr;
}

function passArrayF32ToWasm0(arg, malloc) {
    const ptr = malloc(arg.length * 4, 4) >>> 0;
    getFloat32ArrayMemory0().set(arg, ptr / 4);
    WASM_VECTOR_LEN = arg.length;
    return ptr;
}

function passArrayF64ToWasm0(arg, malloc) {
    const ptr = malloc(arg.length * 8, 8) >>> 0;
    getFloat64ArrayMemory0().set(arg, ptr / 8);
    WASM_VECTOR_LEN = arg.length;
    return ptr;
}

let cachedTextDecoder = new TextDecoder('utf-8', { ignoreBOM: true, fatal: true });
cachedTextDecoder.decode();
const MAX_SAFARI_DECODE_BYTES = 2146435072;
let numBytesDecoded = 0;
function decodeText(ptr, len) {
    numBytesDecoded += len;
    if (numBytesDecoded >= MAX_SAFARI_DECODE_BYTES) {
        cachedTextDecoder = new TextDecoder('utf-8', { ignoreBOM: true, fatal: true });
        cachedTextDecoder.decode();
        numBytesDecoded = len;
    }
    return cachedTextDecoder.decode(getUint8ArrayMemory0().subarray(ptr, ptr + len));
}

let WASM_VECTOR_LEN = 0;

let wasmModule, wasmInstance, wasm;
function __wbg_finalize_init(instance, module) {
    wasmInstance = instance;
    wasm = instance.exports;
    wasmModule = module;
    cachedFloat32ArrayMemory0 = null;
    cachedFloat64ArrayMemory0 = null;
    cachedUint16ArrayMemory0 = null;
    cachedUint32ArrayMemory0 = null;
    cachedUint8ArrayMemory0 = null;
    wasm.__wbindgen_start();
    return wasm;
}

async function __wbg_load(module, imports) {
    if (typeof Response === 'function' && module instanceof Response) {
        if (!module.ok) {
            throw new Error(`failed to fetch Wasm: ${module.status} ${module.statusText} fetching '${module.url}'`);
        }

        if (typeof WebAssembly.instantiateStreaming === 'function') {
            try {
                return await WebAssembly.instantiateStreaming(module, imports);
            } catch (e) {
                const validResponse = expectedResponseType(module.type);

                if (validResponse && module.headers.get('Content-Type') !== 'application/wasm') {
                    console.warn("`WebAssembly.instantiateStreaming` failed because your server does not serve Wasm with `application/wasm` MIME type. Falling back to `WebAssembly.instantiate` which is slower. Original error:\n", e);

                } else { throw e; }
            }
        }

        const bytes = await module.arrayBuffer();
        return await WebAssembly.instantiate(bytes, imports);
    } else {
        const instance = await WebAssembly.instantiate(module, imports);

        if (instance instanceof WebAssembly.Instance) {
            return { instance, module };
        } else {
            return instance;
        }
    }

    function expectedResponseType(type) {
        switch (type) {
            case 'basic': case 'cors': case 'default': return true;
        }
        return false;
    }
}

function initSync(module) {
    if (wasm !== undefined) return wasm;


    if (module !== undefined) {
        if (Object.getPrototypeOf(module) === Object.prototype) {
            ({module} = module)
        } else {
            console.warn('using deprecated parameters for `initSync()`; pass a single object instead')
        }
    }

    const imports = __wbg_get_imports();
    if (!(module instanceof WebAssembly.Module)) {
        module = new WebAssembly.Module(module);
    }
    const instance = new WebAssembly.Instance(module, imports);
    return __wbg_finalize_init(instance, module);
}

/** made once a page: a second init while the first is in flight waits for it (tools/build-wasm.mjs, initOnce) */
let __wbg_init_once;
function __wbg_init(module_or_path) {
    if (wasm !== undefined) return Promise.resolve(wasm);
    return __wbg_init_once ??= __wbg_init_first(module_or_path).catch((e) => { __wbg_init_once = undefined; throw e; });
}
async function __wbg_init_first(module_or_path) {
    if (wasm !== undefined) return wasm;


    if (module_or_path !== undefined) {
        if (Object.getPrototypeOf(module_or_path) === Object.prototype) {
            ({module_or_path} = module_or_path)
        } else {
            console.warn('using deprecated parameters for the initialization function; pass a single object instead')
        }
    }

    if (module_or_path === undefined) {
        module_or_path = new URL('accra_hair_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
