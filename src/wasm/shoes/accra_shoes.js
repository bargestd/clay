/* @ts-self-types="./accra_shoes.d.ts" */

/**
 * A person's poses finished (finish.ts PoseFinisher): the set-ups given once, then `finish` a pose. Inputs are
 * written through views (`position_ptr`, `normal_ptr`, `street_ptr`, `bones_ptr`) or copied from other wasm memory
 * (`finish_from`, the Human's posed buffers); outputs read through views (`position_ptr` pressed in place,
 * `hide_ptr`, `shape_*_ptr`, `bounds_ptr`). Every buffer is made at set-up.
 */
export class PoseFinish {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        PoseFinishFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_posefinish_free(ptr, 0);
    }
    /**
     * @returns {number}
     */
    bones_len() {
        const ret = wasm.posefinish_bones_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    bones_ptr() {
        const ret = wasm.posefinish_bones_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the bounds: box min x y z, max x y z, sphere centre x y z, radius (10 doubles)
     * @returns {number}
     */
    bounds_ptr() {
        const ret = wasm.posefinish_bounds_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    clear_layer() {
        wasm.posefinish_clear_layer(this.__wbg_ptr);
    }
    clear_shoes() {
        wasm.posefinish_clear_shoes(this.__wbg_ptr);
    }
    /**
     * the pose finished (PoseFinisher.finish): the skin written into `position_ptr` and the rest pressed in place,
     * the hide, the shape and the bounds made. Its bits: FINISHED_SHOES (the hide made), _SHAPE, _OUTSIDE, _NAN_SORT
     * @returns {number}
     */
    finish() {
        const ret = wasm.posefinish_finish(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * `finish` with the skin and the full rig's bones copied in from elsewhere in this module's memory (the Human's
     * posed buffers: posed_position_ptr, posed_normal_ptr, pose_bones_ptr), the street written into `street_ptr`.
     * # Safety
     * each pointer is to as many floats as this finisher holds (3 a vertex, `bones_len`) in this module's memory
     * @param {number} position
     * @param {number} normal
     * @param {number} bones
     * @returns {number}
     */
    finish_from(position, normal, bones) {
        const ret = wasm.posefinish_finish_from(this.__wbg_ptr, position, normal, bones);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    hide_len() {
        const ret = wasm.posefinish_hide_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the shoes' hide mask (a bit a triangle of the press's), `hide_len` words
     * @returns {number}
     */
    hide_ptr() {
        const ret = wasm.posefinish_hide_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * a person's finisher: `vertices` the posed skin's render vertices, `street` and `bones` its pose's floats (the
     * street's matrices, 12 a bone; the full rig's, 12 a bone)
     * @param {number} vertices
     * @param {number} street
     * @param {number} bones
     */
    constructor(vertices, street, bones) {
        const ret = wasm.posefinish_new(vertices, street, bones);
        this.__wbg_ptr = ret;
        PoseFinishFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @returns {number}
     */
    normal_ptr() {
        const ret = wasm.posefinish_normal_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the pose's skin (3 a vertex): written before `finish`, pressed in place by it
     * @returns {number}
     */
    position_ptr() {
        const ret = wasm.posefinish_position_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the base layer's shape (baseLayer.ts LayerShapeSetup): made once here (BaseLayerShape's constructor)
     * @param {Uint32Array} src
     * @param {Uint32Array} layer
     * @param {number} vertices
     * @param {Float32Array} field
     * @param {Uint8Array} exposed
     * @param {number} offset
     * @param {Uint32Array} outer
     * @param {boolean} outside
     */
    set_layer(src, layer, vertices, field, exposed, offset, outer, outside) {
        const ptr0 = passArray32ToWasm0(src, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(layer, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF32ToWasm0(field, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArray8ToWasm0(exposed, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ptr4 = passArray32ToWasm0(outer, wasm.__wbindgen_malloc);
        const len4 = WASM_VECTOR_LEN;
        const ret = wasm.posefinish_set_layer(this.__wbg_ptr, ptr0, len0, ptr1, len1, vertices, ptr2, len2, ptr3, len3, offset, ptr4, len4, outside);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * the placed shoes' press (shoe.ts ShoePress), flat: each foot's vertices (`feet_*`) and moves, each leg's
     * vertices, the triangles; `full` the full rig's foot L, foot R, shin L, shin R (−1: not in it); `b` both shoes'
     * placements on their feet (16 + 16, by columns); `shaft_b` the shafts' on the shins (empty: no shaft) with the
     * legs' weights and deep flags; the hide maps of each side and their boxes (lo xyz, hi xyz, left then right);
     * the measures (`size` 3, the stations' arrays, `back` and `front` with `has` bit 1 back, bit 2 front: not null)
     * @param {Uint32Array} feet_l
     * @param {Uint32Array} feet_r
     * @param {Uint32Array} legs_l
     * @param {Uint32Array} legs_r
     * @param {Uint32Array} tri
     * @param {Float64Array} full
     * @param {Float32Array} from_rest
     * @param {Float64Array} b
     * @param {Float64Array} shaft_b
     * @param {Float32Array} shaft_w_l
     * @param {Float32Array} shaft_w_r
     * @param {Uint8Array} shaft_deep_l
     * @param {Uint8Array} shaft_deep_r
     * @param {Float32Array} moves_l
     * @param {Float32Array} moves_r
     * @param {number} scale
     * @param {Float32Array} hide_l
     * @param {Float32Array} hide_r
     * @param {Float64Array} boxes
     * @param {Float64Array} size
     * @param {Float64Array} insole
     * @param {Float64Array} inner_width
     * @param {Float64Array} inner_mid
     * @param {Float64Array} inner_top
     * @param {number} back
     * @param {number} front
     * @param {number} has
     */
    set_shoes(feet_l, feet_r, legs_l, legs_r, tri, full, from_rest, b, shaft_b, shaft_w_l, shaft_w_r, shaft_deep_l, shaft_deep_r, moves_l, moves_r, scale, hide_l, hide_r, boxes, size, insole, inner_width, inner_mid, inner_top, back, front, has) {
        const ptr0 = passArray32ToWasm0(feet_l, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(feet_r, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray32ToWasm0(legs_l, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArray32ToWasm0(legs_r, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ptr4 = passArray32ToWasm0(tri, wasm.__wbindgen_malloc);
        const len4 = WASM_VECTOR_LEN;
        const ptr5 = passArrayF64ToWasm0(full, wasm.__wbindgen_malloc);
        const len5 = WASM_VECTOR_LEN;
        const ptr6 = passArrayF32ToWasm0(from_rest, wasm.__wbindgen_malloc);
        const len6 = WASM_VECTOR_LEN;
        const ptr7 = passArrayF64ToWasm0(b, wasm.__wbindgen_malloc);
        const len7 = WASM_VECTOR_LEN;
        const ptr8 = passArrayF64ToWasm0(shaft_b, wasm.__wbindgen_malloc);
        const len8 = WASM_VECTOR_LEN;
        const ptr9 = passArrayF32ToWasm0(shaft_w_l, wasm.__wbindgen_malloc);
        const len9 = WASM_VECTOR_LEN;
        const ptr10 = passArrayF32ToWasm0(shaft_w_r, wasm.__wbindgen_malloc);
        const len10 = WASM_VECTOR_LEN;
        const ptr11 = passArray8ToWasm0(shaft_deep_l, wasm.__wbindgen_malloc);
        const len11 = WASM_VECTOR_LEN;
        const ptr12 = passArray8ToWasm0(shaft_deep_r, wasm.__wbindgen_malloc);
        const len12 = WASM_VECTOR_LEN;
        const ptr13 = passArrayF32ToWasm0(moves_l, wasm.__wbindgen_malloc);
        const len13 = WASM_VECTOR_LEN;
        const ptr14 = passArrayF32ToWasm0(moves_r, wasm.__wbindgen_malloc);
        const len14 = WASM_VECTOR_LEN;
        const ptr15 = passArrayF32ToWasm0(hide_l, wasm.__wbindgen_malloc);
        const len15 = WASM_VECTOR_LEN;
        const ptr16 = passArrayF32ToWasm0(hide_r, wasm.__wbindgen_malloc);
        const len16 = WASM_VECTOR_LEN;
        const ptr17 = passArrayF64ToWasm0(boxes, wasm.__wbindgen_malloc);
        const len17 = WASM_VECTOR_LEN;
        const ptr18 = passArrayF64ToWasm0(size, wasm.__wbindgen_malloc);
        const len18 = WASM_VECTOR_LEN;
        const ptr19 = passArrayF64ToWasm0(insole, wasm.__wbindgen_malloc);
        const len19 = WASM_VECTOR_LEN;
        const ptr20 = passArrayF64ToWasm0(inner_width, wasm.__wbindgen_malloc);
        const len20 = WASM_VECTOR_LEN;
        const ptr21 = passArrayF64ToWasm0(inner_mid, wasm.__wbindgen_malloc);
        const len21 = WASM_VECTOR_LEN;
        const ptr22 = passArrayF64ToWasm0(inner_top, wasm.__wbindgen_malloc);
        const len22 = WASM_VECTOR_LEN;
        const ret = wasm.posefinish_set_shoes(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, ptr5, len5, ptr6, len6, ptr7, len7, ptr8, len8, ptr9, len9, ptr10, len10, ptr11, len11, ptr12, len12, ptr13, len13, ptr14, len14, scale, ptr15, len15, ptr16, len16, ptr17, len17, ptr18, len18, ptr19, len19, ptr20, len20, ptr21, len21, ptr22, len22, back, front, has);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * the layer's shape (3 a render vertex of the layer's set-up, `shape_len` floats each); `shape_out_*` kept
     * outside the skin (null: not asked)
     * @returns {number}
     */
    shape_len() {
        const ret = wasm.posefinish_shape_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    shape_nrm_ptr() {
        const ret = wasm.posefinish_shape_nrm_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    shape_out_nrm_ptr() {
        const ret = wasm.posefinish_shape_out_nrm_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    shape_out_pos_ptr() {
        const ret = wasm.posefinish_shape_out_pos_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    shape_pos_ptr() {
        const ret = wasm.posefinish_shape_pos_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    street_len() {
        const ret = wasm.posefinish_street_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    street_ptr() {
        const ret = wasm.posefinish_street_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    vertices() {
        const ret = wasm.posefinish_vertices(this.__wbg_ptr);
        return ret >>> 0;
    }
}
if (Symbol.dispose) PoseFinish.prototype[Symbol.dispose] = PoseFinish.prototype.free;

/**
 * A wearer's shoes (placed.ts PlacedShoes): its body measured, its fit stood, its poses' maps
 */
export class ShoeKit {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        ShoeKitFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_shoekit_free(ptr, 0);
    }
    /**
     * placed.ts bodyOf: the body's rest (render vertices, 3 each) and its regions (`part`, a region a vertex), the
     * regions' ids (foot.L, toes.L, shin.L, foot.R, toes.R, shin.R: BODY_REGIONS' places), the street rig's rest
     * (`r48`) and maps from the rest (`from_rest`), its street matrices at the rest pose (`rest_street`: onRestMove's)
     * and stood at the editor's rest (`street0`: stanceStreet's at pitch 0, lift 0, before onRestMove), each foot's
     * toes' joints (`toes`, 3 a foot)
     * @param {Float32Array} rest
     * @param {Uint8Array} part
     * @param {Int32Array} ids
     * @param {Float32Array} r48
     * @param {Float32Array} from_rest
     * @param {Float32Array} rest_street
     * @param {Float32Array} street0
     * @param {Float32Array} toes
     */
    body(rest, part, ids, r48, from_rest, rest_street, street0, toes) {
        const ptr0 = passArrayF32ToWasm0(rest, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray8ToWasm0(part, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray32ToWasm0(ids, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArrayF32ToWasm0(r48, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ptr4 = passArrayF32ToWasm0(from_rest, wasm.__wbindgen_malloc);
        const len4 = WASM_VECTOR_LEN;
        const ptr5 = passArrayF32ToWasm0(rest_street, wasm.__wbindgen_malloc);
        const len5 = WASM_VECTOR_LEN;
        const ptr6 = passArrayF32ToWasm0(street0, wasm.__wbindgen_malloc);
        const len6 = WASM_VECTOR_LEN;
        const ptr7 = passArrayF32ToWasm0(toes, wasm.__wbindgen_malloc);
        const len7 = WASM_VECTOR_LEN;
        const ret = wasm.shoekit_body(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, ptr5, len5, ptr6, len6, ptr7, len7);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * @returns {number}
     */
    body_ptr() {
        const ret = wasm.shoekit_body_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} k
     * @returns {number}
     */
    feet_len(k) {
        const ret = wasm.shoekit_feet_len(this.__wbg_ptr, k);
        return ret >>> 0;
    }
    /**
     * @param {number} k
     * @returns {number}
     */
    feet_ptr(k) {
        const ret = wasm.shoekit_feet_ptr(this.__wbg_ptr, k);
        return ret >>> 0;
    }
    /**
     * @param {number} k
     * @returns {number}
     */
    legs_len(k) {
        const ret = wasm.shoekit_legs_len(this.__wbg_ptr, k);
        return ret >>> 0;
    }
    /**
     * @param {number} k
     * @returns {number}
     */
    legs_ptr(k) {
        const ret = wasm.shoekit_legs_ptr(this.__wbg_ptr, k);
        return ret >>> 0;
    }
    /**
     * shoe.ts shoeMaps on the rows written (`at_rest`: none, the rest's identity maps): F left, right, W left, right,
     * V left, right (16 each, by columns) into `maps_ptr`. Whether the shaft's V is there
     * @param {boolean} at_rest
     * @returns {boolean}
     */
    maps(at_rest) {
        const ret = wasm.shoekit_maps(this.__wbg_ptr, at_rest);
        return ret !== 0;
    }
    /**
     * @returns {number}
     */
    maps_ptr() {
        const ret = wasm.shoekit_maps_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} k
     * @returns {number}
     */
    moves_len(k) {
        const ret = wasm.shoekit_moves_len(this.__wbg_ptr, k);
        return ret >>> 0;
    }
    /**
     * @param {number} k
     * @returns {number}
     */
    moves_ptr(k) {
        const ret = wasm.shoekit_moves_ptr(this.__wbg_ptr, k);
        return ret >>> 0;
    }
    constructor() {
        const ret = wasm.shoekit_new();
        this.__wbg_ptr = ret;
        ShoeKitFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * a pose's rows (4 × 12 floats): each foot's and each shin's street or full-rig matrix by rows, written by the
     * caller before `maps` (shoe.ts shoeMaps reads them from the street or the full rig's bones)
     * @returns {number}
     */
    rows_ptr() {
        const ret = wasm.shoekit_rows_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} k
     * @returns {number}
     */
    shaft_deep_ptr(k) {
        const ret = wasm.shoekit_shaft_deep_ptr(this.__wbg_ptr, k);
        return ret >>> 0;
    }
    /**
     * @param {number} k
     * @returns {number}
     */
    shaft_len(k) {
        const ret = wasm.shoekit_shaft_len(this.__wbg_ptr, k);
        return ret >>> 0;
    }
    /**
     * @param {number} k
     * @returns {number}
     */
    shaft_w_ptr(k) {
        const ret = wasm.shoekit_shaft_w_ptr(this.__wbg_ptr, k);
        return ret >>> 0;
    }
    /**
     * placed.ts stand's maths: the fit (`fit`: size, stretch xyz, at xyz, turn xyz, the foot's pitch and lift, squeeze,
     * auto) stood on the body in `shoe`, `street` the street matrices of its stance before onRestMove (stanceStreet's
     * streetMatrices: the rig's). Writes `stand_ptr` (STAND_LEN) and the moves, the shaft's weights and deep flags
     * @param {ShoeModel} shoe
     * @param {Float64Array} fit
     * @param {Float32Array} street
     */
    stand(shoe, fit, street) {
        _assertClass(shoe, ShoeModel);
        const ptr0 = passArrayF64ToWasm0(fit, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(street, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.shoekit_stand(this.__wbg_ptr, shoe.__wbg_ptr, ptr0, len0, ptr1, len1);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * @returns {number}
     */
    stand_ptr() {
        const ret = wasm.shoekit_stand_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * placed.ts weigh: a level's own weights from the stance (each side's vertices, the left's then the right's): how
     * much of each the shin carries, 4 a vertex (1 − w, w, 0, 0) in `weights_ptr`
     * @param {Float32Array} pos_l
     * @param {Float32Array} pos_r
     * @returns {number}
     */
    weigh(pos_l, pos_r) {
        const ptr0 = passArrayF32ToWasm0(pos_l, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(pos_r, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.shoekit_weigh(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    weights_ptr() {
        const ret = wasm.shoekit_weights_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
}
if (Symbol.dispose) ShoeKit.prototype[Symbol.dispose] = ShoeKit.prototype.free;

/**
 * A shoe's, one for all its wearers (placed.ts SharedShoe): its hide maps and their boxes, the measures the fit
 * reads, its sides' level-0 vertices (each side's as drawn: the right the left mirrored where it is so)
 */
export class ShoeModel {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        ShoeModelFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_shoemodel_free(ptr, 0);
    }
    /**
     * `boxes` the hide maps' boxes (lo xyz, hi xyz; left then right); `size` the measures' size; `back` and `front`
     * with `has` bit 1 back, bit 2 front (not null)
     * @param {Float32Array} hide_l
     * @param {Float32Array} hide_r
     * @param {Float64Array} boxes
     * @param {Float64Array} size
     * @param {Float64Array} inner_width
     * @param {Float64Array} inner_mid
     * @param {number} back
     * @param {number} front
     * @param {number} has
     * @param {Float32Array} pos_l
     * @param {Float32Array} pos_r
     */
    constructor(hide_l, hide_r, boxes, size, inner_width, inner_mid, back, front, has, pos_l, pos_r) {
        const ptr0 = passArrayF32ToWasm0(hide_l, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(hide_r, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF64ToWasm0(boxes, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArrayF64ToWasm0(size, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ptr4 = passArrayF64ToWasm0(inner_width, wasm.__wbindgen_malloc);
        const len4 = WASM_VECTOR_LEN;
        const ptr5 = passArrayF64ToWasm0(inner_mid, wasm.__wbindgen_malloc);
        const len5 = WASM_VECTOR_LEN;
        const ptr6 = passArrayF32ToWasm0(pos_l, wasm.__wbindgen_malloc);
        const len6 = WASM_VECTOR_LEN;
        const ptr7 = passArrayF32ToWasm0(pos_r, wasm.__wbindgen_malloc);
        const len7 = WASM_VECTOR_LEN;
        const ret = wasm.shoemodel_new(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, ptr5, len5, back, front, has, ptr6, len6, ptr7, len7);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0];
        ShoeModelFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
}
if (Symbol.dispose) ShoeModel.prototype[Symbol.dispose] = ShoeModel.prototype.free;

/**
 * placed.ts pairOf's own arrays: the left's vertices then the right's, the triangles a material's together (the
 * left's, then the right's), each vertex's four bones and weights, and three's bounding sphere round them
 */
export class ShoePair {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        ShoePairFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_shoepair_free(ptr, 0);
    }
    /**
     * the triangles' corners written (setIndex takes `index_len` of them when all were, else these)
     * @returns {number}
     */
    at() {
        const ret = wasm.shoepair_at(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    bone_ptr() {
        const ret = wasm.shoepair_bone_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    groups_len() {
        const ret = wasm.shoepair_groups_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the groups (start, count, material: 3 a group)
     * @returns {number}
     */
    groups_ptr() {
        const ret = wasm.shoepair_groups_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    index_len() {
        const ret = wasm.shoepair_index_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    index_ptr() {
        const ret = wasm.shoepair_index_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * `*_groups` each side's groups (material, first, count: 3 a group); `*_pos` each side's positions
     * @param {Uint32Array} l_index
     * @param {Uint32Array} r_index
     * @param {Uint32Array} l_groups
     * @param {Uint32Array} r_groups
     * @param {Float32Array} l_pos
     * @param {Float32Array} r_pos
     */
    constructor(l_index, r_index, l_groups, r_groups, l_pos, r_pos) {
        const ptr0 = passArray32ToWasm0(l_index, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(r_index, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray32ToWasm0(l_groups, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArray32ToWasm0(r_groups, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ptr4 = passArrayF32ToWasm0(l_pos, wasm.__wbindgen_malloc);
        const len4 = WASM_VECTOR_LEN;
        const ptr5 = passArrayF32ToWasm0(r_pos, wasm.__wbindgen_malloc);
        const len5 = WASM_VECTOR_LEN;
        const ret = wasm.shoepair_new(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, ptr5, len5);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0];
        ShoePairFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * 4 a vertex
     * @returns {number}
     */
    skin_len() {
        const ret = wasm.shoepair_skin_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the bounding sphere: centre xyz, radius
     * @returns {number}
     */
    sphere_ptr() {
        const ret = wasm.shoepair_sphere_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    weight_ptr() {
        const ret = wasm.shoepair_weight_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
}
if (Symbol.dispose) ShoePair.prototype[Symbol.dispose] = ShoePair.prototype.free;

/**
 * shoe.ts mirrorGeo, in place on its copies: x → −x (positions and normals), each triangle wound the other way
 * @param {Float32Array} pos
 * @param {Float32Array} nrm
 * @param {Uint32Array} index
 */
export function mirror_geo(pos, nrm, index) {
    var ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
    var len0 = WASM_VECTOR_LEN;
    var ptr1 = passArrayF32ToWasm0(nrm, wasm.__wbindgen_malloc);
    var len1 = WASM_VECTOR_LEN;
    var ptr2 = passArray32ToWasm0(index, wasm.__wbindgen_malloc);
    var len2 = WASM_VECTOR_LEN;
    wasm.mirror_geo(ptr0, len0, pos, ptr1, len1, nrm, ptr2, len2, index);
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
        __wbg_atan2_fb33a43bc9919ce3: function(arg0, arg1) {
            const ret = Math.atan2(arg0, arg1);
            return ret;
        },
        __wbg_cos_667f4ad5f65f5537: function(arg0) {
            const ret = Math.cos(arg0);
            return ret;
        },
        __wbg_hypot_a54f9311291afdba: function(arg0, arg1) {
            const ret = Math.hypot(arg0, arg1);
            return ret;
        },
        __wbg_sin_fafeda541f693d28: function(arg0) {
            const ret = Math.sin(arg0);
            return ret;
        },
        __wbindgen_generic_0000000000000001: function(arg0, arg1) {
            // Cast intrinsic for `Ref(String) -> Externref`.
            const ret = getStringFromWasm0(arg0, arg1);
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
        "./accra_shoes_bg.js": import0,
    };
}

const PoseFinishFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_posefinish_free(ptr, 1));
const ShoeKitFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_shoekit_free(ptr, 1));
const ShoeModelFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_shoemodel_free(ptr, 1));
const ShoePairFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_shoepair_free(ptr, 1));

function _assertClass(instance, klass) {
    if (!(instance instanceof klass)) {
        throw new Error(`expected instance of ${klass.name}`);
    }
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

function takeFromExternrefTable0(idx) {
    const value = wasm.__wbindgen_externrefs.get(idx);
    wasm.__externref_table_dealloc(idx);
    return value;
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
        module_or_path = new URL('accra_shoes_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
