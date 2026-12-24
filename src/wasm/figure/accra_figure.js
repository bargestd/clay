/* @ts-self-types="./accra_figure.d.ts" */

/**
 * a layer as built (layerForm.ts LayerBuilt), its arrays taken out once each
 */
export class Built {
    static __wrap(ptr) {
        const obj = Object.create(Built.prototype);
        obj.__wbg_ptr = ptr;
        BuiltFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        BuiltFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_built_free(ptr, 0);
    }
    /**
     * @returns {Uint32Array}
     */
    take_base_tris() {
        const ret = wasm.built_take_base_tris(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Uint8Array}
     */
    take_exposed() {
        const ret = wasm.built_take_exposed(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * @returns {Float32Array}
     */
    take_field() {
        const ret = wasm.built_take_field(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Uint32Array}
     */
    take_layer() {
        const ret = wasm.built_take_layer(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Uint32Array}
     */
    take_skin() {
        const ret = wasm.built_take_skin(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
}
if (Symbol.dispose) Built.prototype[Symbol.dispose] = Built.prototype.free;

/**
 * layerForm.ts pantsCover: whether hidden, and the cut (`take_cut`, empty when none: `has_cut` says)
 */
export class Cover {
    static __wrap(ptr) {
        const obj = Object.create(Cover.prototype);
        obj.__wbg_ptr = ptr;
        CoverFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        CoverFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_cover_free(ptr, 0);
    }
    /**
     * @returns {boolean}
     */
    has_cut() {
        const ret = wasm.cover_has_cut(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * @returns {boolean}
     */
    hidden() {
        const ret = wasm.cover_hidden(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * @returns {Uint8Array}
     */
    take_cut() {
        const ret = wasm.cover_take_cut(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
}
if (Symbol.dispose) Cover.prototype[Symbol.dispose] = Cover.prototype.free;

/**
 * The far level's own normals over its runs (figure.ts farNormals): the positions written into `p_ptr` over `runs`,
 * `make`, the normals read from `n_ptr` over the same runs. One a far level's index
 */
export class FarNormals {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        FarNormalsFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_farnormals_free(ptr, 0);
    }
    /**
     * @returns {boolean}
     */
    is_empty() {
        const ret = wasm.farnormals_is_empty(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * @returns {number}
     */
    len() {
        const ret = wasm.farnormals_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    make() {
        wasm.farnormals_make(this.__wbg_ptr);
    }
    /**
     * @returns {number}
     */
    n_ptr() {
        const ret = wasm.farnormals_n_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {Uint32Array} ix
     * @param {number} vertices
     */
    constructor(ix, vertices) {
        const ptr0 = passArray32ToWasm0(ix, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.farnormals_new(ptr0, len0, vertices);
        this.__wbg_ptr = ret;
        FarNormalsFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * the packed positions (written by the page) and normals (read), `len` floats each
     * @returns {number}
     */
    p_ptr() {
        const ret = wasm.farnormals_p_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the runs, in floats: start, count and the start in the packed arrays, a run
     * @returns {Uint32Array}
     */
    runs() {
        const ret = wasm.farnormals_runs(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
}
if (Symbol.dispose) FarNormals.prototype[Symbol.dispose] = FarNormals.prototype.free;

/**
 * A person's switches made in its body worker (layerForm.ts makeForm): the body sent once (`set_body`, the hems
 * made on it kept: four), the levels once a pack (`add_level`), the outfit's garments each switch (`cover`), then
 * `make`; the form's arrays taken out after (`take_*`)
 */
export class FormKernel {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        FormKernelFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_formkernel_free(ptr, 0);
    }
    /**
     * a street level (FormLevel): its number, its triangles in render vertices, its groups flat (first, count, part)
     * @param {number} name
     * @param {Uint32Array} full
     * @param {Int32Array} groups
     */
    add_level(name, full, groups) {
        const ptr0 = passArray32ToWasm0(full, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(groups, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        wasm.formkernel_add_level(this.__wbg_ptr, name, ptr0, len0, ptr1, len1);
    }
    clear_levels() {
        wasm.formkernel_clear_levels(this.__wbg_ptr);
    }
    /**
     * @param {Float32Array} positions
     * @param {Uint32Array} index
     */
    cover_add(positions, index) {
        const ptr0 = passArrayF32ToWasm0(positions, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(index, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        wasm.formkernel_cover_add(this.__wbg_ptr, ptr0, len0, ptr1, len1);
    }
    /**
     * the outfit's garments for the next `make` (cleared, then each added)
     */
    cover_clear() {
        wasm.formkernel_cover_clear(this.__wbg_ptr);
    }
    /**
     * the form's arrays let go (after the takes)
     */
    done() {
        wasm.formkernel_done(this.__wbg_ptr);
    }
    /**
     * @returns {boolean}
     */
    has_body() {
        const ret = wasm.formkernel_has_body(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * the switch's form (FormAsk: `has_cover` the garments added count; `lift`, `hide`, `shoe_hide` None when null);
     * its bits (PANTS_MODE, HIDDEN, SHOWN, HAS_*), or 0 with no body
     * @param {number} level
     * @param {boolean} base_wanted
     * @param {boolean} pants_wanted
     * @param {boolean} has_cover
     * @param {boolean} trim
     * @param {Float32Array | null | undefined} lift
     * @param {Uint32Array | null | undefined} hide
     * @param {number} hide_level
     * @param {Uint32Array | null} [shoe_hide]
     * @returns {number}
     */
    make(level, base_wanted, pants_wanted, has_cover, trim, lift, hide, hide_level, shoe_hide) {
        var ptr0 = isLikeNone(lift) ? 0 : passArrayF32ToWasm0(lift, wasm.__wbindgen_malloc);
        var len0 = WASM_VECTOR_LEN;
        var ptr1 = isLikeNone(hide) ? 0 : passArray32ToWasm0(hide, wasm.__wbindgen_malloc);
        var len1 = WASM_VECTOR_LEN;
        var ptr2 = isLikeNone(shoe_hide) ? 0 : passArray32ToWasm0(shoe_hide, wasm.__wbindgen_malloc);
        var len2 = WASM_VECTOR_LEN;
        const ret = wasm.formkernel_make(this.__wbg_ptr, level, base_wanted, pants_wanted, has_cover, trim, ptr0, len0, ptr1, len1, hide_level, ptr2, len2);
        return ret >>> 0;
    }
    constructor() {
        const ret = wasm.formkernel_new();
        this.__wbg_ptr = ret;
        FormKernelFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * the body the forms are made on (FormBody); the hems made on the last one let go
     * @param {Uint32Array} src
     * @param {Float32Array} layer
     * @param {Float32Array} pants
     * @param {number} iso
     * @param {number} vertices
     * @param {Uint32Array} index
     * @param {number} body_tris
     * @param {Float32Array} rest_pos
     * @param {Float32Array} rest_nrm
     */
    set_body(src, layer, pants, iso, vertices, index, body_tris, rest_pos, rest_nrm) {
        const ptr0 = passArray32ToWasm0(src, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(layer, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF32ToWasm0(pants, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArray32ToWasm0(index, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ptr4 = passArrayF32ToWasm0(rest_pos, wasm.__wbindgen_malloc);
        const len4 = WASM_VECTOR_LEN;
        const ptr5 = passArrayF32ToWasm0(rest_nrm, wasm.__wbindgen_malloc);
        const len5 = WASM_VECTOR_LEN;
        wasm.formkernel_set_body(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, iso, vertices, ptr3, len3, body_tris, ptr4, len4, ptr5, len5);
    }
    /**
     * @returns {Uint32Array}
     */
    take_base_tris() {
        const ret = wasm.formkernel_take_base_tris(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Uint8Array}
     */
    take_cover() {
        const ret = wasm.formkernel_take_cover(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * @returns {Uint8Array}
     */
    take_cut() {
        const ret = wasm.formkernel_take_cut(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * @returns {Uint8Array}
     */
    take_editor_hid() {
        const ret = wasm.formkernel_take_editor_hid(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * @returns {Uint8Array}
     */
    take_exposed() {
        const ret = wasm.formkernel_take_exposed(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * @returns {Float32Array}
     */
    take_field() {
        const ret = wasm.formkernel_take_field(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Uint32Array}
     */
    take_index() {
        const ret = wasm.formkernel_take_index(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Uint32Array}
     */
    take_layer() {
        const ret = wasm.formkernel_take_layer(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Uint32Array}
     */
    take_lvl_full() {
        const ret = wasm.formkernel_take_lvl_full(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Float32Array}
     */
    take_lvl_hem() {
        const ret = wasm.formkernel_take_lvl_hem(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Uint8Array}
     */
    take_lvl_hid() {
        const ret = wasm.formkernel_take_lvl_hid(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * @returns {Uint32Array}
     */
    take_lvl_index() {
        const ret = wasm.formkernel_take_lvl_index(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Uint32Array}
     */
    take_lvl_layer() {
        const ret = wasm.formkernel_take_lvl_layer(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Uint32Array}
     */
    take_lvl_skin() {
        const ret = wasm.formkernel_take_lvl_skin(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Uint32Array}
     */
    take_outer() {
        const ret = wasm.formkernel_take_outer(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Uint32Array}
     */
    take_skin() {
        const ret = wasm.formkernel_take_skin(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
}
if (Symbol.dispose) FormKernel.prototype[Symbol.dispose] = FormKernel.prototype.free;

/**
 * layerForm.ts hideAtLevel: `a` hidden in place; the vertices hidden all round and the cover (`has_*` say whether)
 */
export class Hid {
    static __wrap(ptr) {
        const obj = Object.create(Hid.prototype);
        obj.__wbg_ptr = ptr;
        HidFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        HidFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_hid_free(ptr, 0);
    }
    /**
     * @returns {boolean}
     */
    has_cover() {
        const ret = wasm.hid_has_cover(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * @returns {boolean}
     */
    has_hid() {
        const ret = wasm.hid_has_hid(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * @returns {Uint8Array}
     */
    take_cover() {
        const ret = wasm.hid_take_cover(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * @returns {Uint8Array}
     */
    take_hid() {
        const ret = wasm.hid_take_hid(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
}
if (Symbol.dispose) Hid.prototype[Symbol.dispose] = Hid.prototype.free;

/**
 * layerForm.ts levelLayer: `verts` marked in place; the skin, the layer and the corners added (in order)
 */
export class LevelLayer {
    static __wrap(ptr) {
        const obj = Object.create(LevelLayer.prototype);
        obj.__wbg_ptr = ptr;
        LevelLayerFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        LevelLayerFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_levellayer_free(ptr, 0);
    }
    /**
     * @returns {Uint32Array}
     */
    take_layer() {
        const ret = wasm.levellayer_take_layer(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Uint32Array}
     */
    take_outer() {
        const ret = wasm.levellayer_take_outer(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Uint32Array}
     */
    take_skin() {
        const ret = wasm.levellayer_take_skin(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
}
if (Symbol.dispose) LevelLayer.prototype[Symbol.dispose] = LevelLayer.prototype.free;

/**
 * figure.ts farParts' own() (`ok` false: a corner with no stand-in vertex)
 */
export class Own {
    static __wrap(ptr) {
        const obj = Object.create(Own.prototype);
        obj.__wbg_ptr = ptr;
        OwnFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        OwnFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_own_free(ptr, 0);
    }
    /**
     * @returns {boolean}
     */
    ok() {
        const ret = wasm.own_ok(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * @returns {Uint16Array}
     */
    take() {
        const ret = wasm.own_take(this.__wbg_ptr);
        var v1 = getArrayU16FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 2, 2);
        return v1;
    }
}
if (Symbol.dispose) Own.prototype[Symbol.dispose] = Own.prototype.free;

/**
 * meshes for the pants' rays: the outfit's garments as fitted at rest, each its positions and triangles
 */
export class RayMeshes {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        RayMeshesFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_raymeshes_free(ptr, 0);
    }
    /**
     * @param {Float32Array} positions
     * @param {Uint32Array} index
     */
    add(positions, index) {
        const ptr0 = passArrayF32ToWasm0(positions, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(index, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        wasm.raymeshes_add(this.__wbg_ptr, ptr0, len0, ptr1, len1);
    }
    clear() {
        wasm.raymeshes_clear(this.__wbg_ptr);
    }
    /**
     * @returns {number}
     */
    count() {
        const ret = wasm.raymeshes_count(this.__wbg_ptr);
        return ret >>> 0;
    }
    constructor() {
        const ret = wasm.raymeshes_new();
        this.__wbg_ptr = ret;
        RayMeshesFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
}
if (Symbol.dispose) RayMeshes.prototype[Symbol.dispose] = RayMeshes.prototype.free;

/**
 * skin.ts ridgeLayout less its once-a-topology check: `out` written (copied back); the hands' uniforms read after
 * from `uniforms` (32 × 4 doubles), the bits which hands were written (1 the first block's, 2 the second's)
 */
export class Ridges {
    static __wrap(ptr) {
        const obj = Object.create(Ridges.prototype);
        obj.__wbg_ptr = ptr;
        RidgesFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        RidgesFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_ridges_free(ptr, 0);
    }
    /**
     * @returns {number}
     */
    bits() {
        const ret = wasm.ridges_bits(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {Float64Array}
     */
    uniforms() {
        const ret = wasm.ridges_uniforms(this.__wbg_ptr);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
}
if (Symbol.dispose) Ridges.prototype[Symbol.dispose] = Ridges.prototype.free;

/**
 * @param {Float32Array} a
 * @returns {boolean}
 */
export function all_zero(a) {
    const ptr0 = passArrayF32ToWasm0(a, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.all_zero(ptr0, len0);
    return ret !== 0;
}

/**
 * baseLayer.ts baseLayerIndices: the layer, the skin and the exposed vertices, as a Built (its field and baseTris
 * empty)
 * @param {Uint32Array} index
 * @param {number} body_tris
 * @param {Float32Array} field
 * @param {number} iso
 * @param {number} inside
 * @returns {Built}
 */
export function base_layer_indices(index, body_tris, field, iso, inside) {
    const ptr0 = passArray32ToWasm0(index, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArrayF32ToWasm0(field, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.base_layer_indices(ptr0, len0, body_tris, ptr1, len1, iso, inside);
    return Built.__wrap(ret);
}

/**
 * layerForm.ts buildLayer
 * @param {Uint32Array} src
 * @param {Float32Array} base
 * @param {number} vertices
 * @param {Uint32Array} ix
 * @param {number} body_tris
 * @param {number} iso
 * @param {Uint8Array | null} [cut]
 * @returns {Built}
 */
export function build_layer(src, base, vertices, ix, body_tris, iso, cut) {
    const ptr0 = passArray32ToWasm0(src, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArrayF32ToWasm0(base, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passArray32ToWasm0(ix, wasm.__wbindgen_malloc);
    const len2 = WASM_VECTOR_LEN;
    var ptr3 = isLikeNone(cut) ? 0 : passArray8ToWasm0(cut, wasm.__wbindgen_malloc);
    var len3 = WASM_VECTOR_LEN;
    const ret = wasm.build_layer(ptr0, len0, ptr1, len1, vertices, ptr2, len2, body_tris, iso, ptr3, len3);
    return Built.__wrap(ret);
}

/**
 * @param {Uint32Array} src
 * @param {Uint8Array} labels
 * @param {number} n
 * @returns {Uint8Array}
 */
export function cloth_parts(src, labels, n) {
    const ptr0 = passArray32ToWasm0(src, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray8ToWasm0(labels, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.cloth_parts(ptr0, len0, ptr1, len1, n);
    var v3 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
    return v3;
}

/**
 * figure.ts coverBodyHair's field
 * @param {Uint8Array} hid
 * @param {Uint32Array} src
 * @param {Float32Array | null | undefined} layer
 * @param {number} len
 * @returns {Float32Array}
 */
export function cover_body_hair(hid, src, layer, len) {
    const ptr0 = passArray8ToWasm0(hid, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray32ToWasm0(src, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    var ptr2 = isLikeNone(layer) ? 0 : passArrayF32ToWasm0(layer, wasm.__wbindgen_malloc);
    var len2 = WASM_VECTOR_LEN;
    const ret = wasm.cover_body_hair(ptr0, len0, ptr1, len1, ptr2, len2, len);
    var v4 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v4;
}

/**
 * figure.ts eyeSpread: r, then the centroid's x y z
 * @param {Uint32Array} v
 * @param {Float32Array} p
 * @param {Float32Array | null | undefined} su
 * @param {Float32Array | null | undefined} sd
 * @param {number} up
 * @param {number} down
 * @returns {Float64Array}
 */
export function eye_spread(v, p, su, sd, up, down) {
    const ptr0 = passArray32ToWasm0(v, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArrayF32ToWasm0(p, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    var ptr2 = isLikeNone(su) ? 0 : passArrayF32ToWasm0(su, wasm.__wbindgen_malloc);
    var len2 = WASM_VECTOR_LEN;
    var ptr3 = isLikeNone(sd) ? 0 : passArrayF32ToWasm0(sd, wasm.__wbindgen_malloc);
    var len3 = WASM_VECTOR_LEN;
    const ret = wasm.eye_spread(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, up, down);
    var v5 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
    return v5;
}

/**
 * levels.ts farColours (the tones made: body, face 3 each, hair 3 or empty)
 * @param {Uint32Array} src
 * @param {Uint8Array} labels
 * @param {Float64Array} body
 * @param {Float64Array} face
 * @param {Float64Array} hair
 * @param {number} len
 * @returns {Float32Array}
 */
export function far_colours(src, labels, body, face, hair, len) {
    const ptr0 = passArray32ToWasm0(src, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray8ToWasm0(labels, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passArrayF64ToWasm0(body, wasm.__wbindgen_malloc);
    const len2 = WASM_VECTOR_LEN;
    const ptr3 = passArrayF64ToWasm0(face, wasm.__wbindgen_malloc);
    const len3 = WASM_VECTOR_LEN;
    const ptr4 = passArrayF64ToWasm0(hair, wasm.__wbindgen_malloc);
    const len4 = WASM_VECTOR_LEN;
    const ret = wasm.far_colours(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, len);
    var v6 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v6;
}

/**
 * @param {Uint32Array} r
 * @param {Float32Array} pa
 * @param {Float32Array} rest
 * @param {Float32Array} na
 * @param {Float32Array} ba
 * @returns {Float32Array}
 */
export function far_layer(r, pa, rest, na, ba) {
    const ptr0 = passArray32ToWasm0(r, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArrayF32ToWasm0(pa, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passArrayF32ToWasm0(rest, wasm.__wbindgen_malloc);
    const len2 = WASM_VECTOR_LEN;
    const ptr3 = passArrayF32ToWasm0(na, wasm.__wbindgen_malloc);
    const len3 = WASM_VECTOR_LEN;
    const ptr4 = passArrayF32ToWasm0(ba, wasm.__wbindgen_malloc);
    const len4 = WASM_VECTOR_LEN;
    const ret = wasm.far_layer(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4);
    var v6 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v6;
}

/**
 * figure.ts farNormals over whole arrays (the proof's, and a caller with no FarNormals)
 * @param {Float32Array} p
 * @param {Uint32Array} ix
 * @param {Float32Array} n
 */
export function far_normals_whole(p, ix, n) {
    const ptr0 = passArrayF32ToWasm0(p, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray32ToWasm0(ix, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    var ptr2 = passArrayF32ToWasm0(n, wasm.__wbindgen_malloc);
    var len2 = WASM_VECTOR_LEN;
    wasm.far_normals_whole(ptr0, len0, ptr1, len1, ptr2, len2, n);
}

/**
 * @param {Uint32Array} src
 * @param {Int32Array} local
 * @returns {Own}
 */
export function far_own(src, local) {
    const ptr0 = passArray32ToWasm0(src, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray32ToWasm0(local, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.far_own(ptr0, len0, ptr1, len1);
    return Own.__wrap(ret);
}

/**
 * baseLayer.ts fieldAt
 * @param {Uint32Array} src
 * @param {Float32Array} f
 * @param {number} vertices
 * @returns {Float32Array}
 */
export function field_at(src, f, vertices) {
    const ptr0 = passArray32ToWasm0(src, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArrayF32ToWasm0(f, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.field_at(ptr0, len0, ptr1, len1, vertices);
    var v3 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v3;
}

/**
 * layerForm.ts fillCover
 * @param {Uint32Array} f
 * @param {number} body_tris
 * @param {Uint8Array} hid
 * @param {Uint8Array} shown
 * @returns {Uint8Array}
 */
export function fill_cover(f, body_tris, hid, shown) {
    const ptr0 = passArray32ToWasm0(f, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray8ToWasm0(hid, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passArray8ToWasm0(shown, wasm.__wbindgen_malloc);
    const len2 = WASM_VECTOR_LEN;
    const ret = wasm.fill_cover(ptr0, len0, body_tris, ptr1, len1, ptr2, len2);
    var v4 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
    return v4;
}

/**
 * @param {Uint8Array} flags
 * @param {number} f
 * @returns {Uint32Array}
 */
export function flagged(flags, f) {
    const ptr0 = passArray8ToWasm0(flags, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.flagged(ptr0, len0, f);
    var v2 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v2;
}

/**
 * @param {Uint32Array} r
 * @param {Float32Array} a
 * @returns {Float32Array}
 */
export function gather3(r, a) {
    const ptr0 = passArray32ToWasm0(r, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArrayF32ToWasm0(a, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.gather3(ptr0, len0, ptr1, len1);
    var v3 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v3;
}

/**
 * figure.ts eyesMiddle's loop: x, y, z
 * @param {Float32Array} pos
 * @param {Uint32Array} idx
 * @param {number} start
 * @param {number} count
 * @returns {Float64Array}
 */
export function group_middle(pos, idx, start, count) {
    const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray32ToWasm0(idx, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.group_middle(ptr0, len0, ptr1, len1, start, count);
    var v3 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
    return v3;
}

/**
 * baseLayer.ts hemField
 * @param {Float32Array} field
 * @param {Float32Array} pos
 * @param {Uint32Array} index
 * @param {number} body_tris
 * @param {number} iso
 * @param {number} reach
 * @returns {Float32Array}
 */
export function hem_field(field, pos, index, body_tris, iso, reach) {
    const ptr0 = passArrayF32ToWasm0(field, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passArray32ToWasm0(index, wasm.__wbindgen_malloc);
    const len2 = WASM_VECTOR_LEN;
    const ret = wasm.hem_field(ptr0, len0, ptr1, len1, ptr2, len2, body_tris, iso, reach);
    var v4 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v4;
}

/**
 * figure.ts garmentHiddenIndex's loop
 * @param {Uint32Array} m
 * @param {Uint32Array} f
 * @param {number} tris
 * @returns {Uint32Array}
 */
export function hidden_index(m, f, tris) {
    const ptr0 = passArray32ToWasm0(m, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray32ToWasm0(f, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.hidden_index(ptr0, len0, ptr1, len1, tris);
    var v3 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v3;
}

/**
 * layerForm.ts hiddenVerts
 * @param {Uint32Array} m
 * @param {Uint32Array} f
 * @param {number} body_tris
 * @param {number} n
 * @returns {Uint8Array}
 */
export function hidden_verts(m, f, body_tris, n) {
    const ptr0 = passArray32ToWasm0(m, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray32ToWasm0(f, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.hidden_verts(ptr0, len0, ptr1, len1, body_tris, n);
    var v3 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
    return v3;
}

/**
 * `groups` a level's groups flat (first, count, part a group); `m` the hide (None: none), `editor_hid` the editor's
 * mask's hiddenVerts where the TypeScript would ask for it, `f` the editor's index (None: no cover made)
 * @param {number} level
 * @param {Int32Array} groups
 * @param {Uint32Array} a
 * @param {Uint32Array} full
 * @param {number} n
 * @param {Uint32Array | null | undefined} m
 * @param {number} hide_level
 * @param {Uint8Array | null | undefined} editor_hid
 * @param {Uint32Array | null | undefined} f
 * @param {number} body_tris
 * @returns {Hid}
 */
export function hide_at_level(level, groups, a, full, n, m, hide_level, editor_hid, f, body_tris) {
    const ptr0 = passArray32ToWasm0(groups, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    var ptr1 = passArray32ToWasm0(a, wasm.__wbindgen_malloc);
    var len1 = WASM_VECTOR_LEN;
    const ptr2 = passArray32ToWasm0(full, wasm.__wbindgen_malloc);
    const len2 = WASM_VECTOR_LEN;
    var ptr3 = isLikeNone(m) ? 0 : passArray32ToWasm0(m, wasm.__wbindgen_malloc);
    var len3 = WASM_VECTOR_LEN;
    var ptr4 = isLikeNone(editor_hid) ? 0 : passArray8ToWasm0(editor_hid, wasm.__wbindgen_malloc);
    var len4 = WASM_VECTOR_LEN;
    var ptr5 = isLikeNone(f) ? 0 : passArray32ToWasm0(f, wasm.__wbindgen_malloc);
    var len5 = WASM_VECTOR_LEN;
    const ret = wasm.hide_at_level(level, ptr0, len0, ptr1, len1, a, ptr2, len2, n, ptr3, len3, hide_level, ptr4, len4, ptr5, len5, body_tris);
    return Hid.__wrap(ret);
}

/**
 * figure.ts hideLayer
 * @param {Uint32Array} full
 * @param {Uint8Array} hid
 * @returns {Uint32Array}
 */
export function hide_layer(full, hid) {
    const ptr0 = passArray32ToWasm0(full, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray8ToWasm0(hid, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.hide_layer(ptr0, len0, ptr1, len1);
    var v3 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v3;
}

/**
 * skin.ts islandFrames into `out` (copied back)
 * @param {Int32Array} comp
 * @param {Uint32Array} index
 * @param {number} tris
 * @param {Float32Array} pos
 * @param {Float32Array} uv
 * @param {Float32Array} out
 */
export function island_frames(comp, index, tris, pos, uv, out) {
    const ptr0 = passArray32ToWasm0(comp, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray32ToWasm0(index, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
    const len2 = WASM_VECTOR_LEN;
    const ptr3 = passArrayF32ToWasm0(uv, wasm.__wbindgen_malloc);
    const len3 = WASM_VECTOR_LEN;
    var ptr4 = passArrayF32ToWasm0(out, wasm.__wbindgen_malloc);
    var len4 = WASM_VECTOR_LEN;
    wasm.island_frames(ptr0, len0, ptr1, len1, tris, ptr2, len2, ptr3, len3, ptr4, len4, out);
}

/**
 * layerForm.ts layerTris
 * @param {Float32Array} field
 * @param {Uint32Array} ix
 * @param {number} body_tris
 * @param {number} iso
 * @returns {Uint32Array}
 */
export function layer_tris(field, ix, body_tris, iso) {
    const ptr0 = passArrayF32ToWasm0(field, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray32ToWasm0(ix, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.layer_tris(ptr0, len0, ptr1, len1, body_tris, iso);
    var v3 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v3;
}

/**
 * @param {Uint32Array} full
 * @param {number} body
 * @param {Float32Array} hem
 * @param {number} iso
 * @param {Uint8Array} verts
 * @returns {LevelLayer}
 */
export function level_layer(full, body, hem, iso, verts) {
    const ptr0 = passArray32ToWasm0(full, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArrayF32ToWasm0(hem, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    var ptr2 = passArray8ToWasm0(verts, wasm.__wbindgen_malloc);
    var len2 = WASM_VECTOR_LEN;
    const ret = wasm.level_layer(ptr0, len0, body, ptr1, len1, iso, ptr2, len2, verts);
    return LevelLayer.__wrap(ret);
}

/**
 * figure.ts levelRunsOf: a level's triangles' runs (null past `most`: [u32::MAX])
 * @param {Uint32Array} full
 * @param {number} n
 * @param {number} most
 * @returns {Uint32Array}
 */
export function level_runs(full, n, most) {
    const ptr0 = passArray32ToWasm0(full, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.level_runs(ptr0, len0, n, most);
    var v2 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v2;
}

/**
 * figure.ts liftPants
 * @param {Uint32Array} t
 * @param {Uint32Array} ix
 * @param {Float32Array} l
 * @param {Float32Array} p
 * @param {Float32Array} n
 * @returns {Float32Array}
 */
export function lift_pants(t, ix, l, p, n) {
    const ptr0 = passArray32ToWasm0(t, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray32ToWasm0(ix, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passArrayF32ToWasm0(l, wasm.__wbindgen_malloc);
    const len2 = WASM_VECTOR_LEN;
    const ptr3 = passArrayF32ToWasm0(p, wasm.__wbindgen_malloc);
    const len3 = WASM_VECTOR_LEN;
    const ptr4 = passArrayF32ToWasm0(n, wasm.__wbindgen_malloc);
    const len4 = WASM_VECTOR_LEN;
    const ret = wasm.lift_pants(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4);
    var v6 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v6;
}

/**
 * figure.ts buildBaseLayer's marks (baseLayerVerts)
 * @param {Uint32Array} ix
 * @param {number} n
 * @returns {Uint8Array}
 */
export function marks(ix, n) {
    const ptr0 = passArray32ToWasm0(ix, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.marks(ptr0, len0, n);
    var v2 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
    return v2;
}

/**
 * layerForm.ts maskTris, one mask
 * @param {Uint32Array} a
 * @param {Uint32Array} m
 * @param {number} body_tris
 */
export function mask_tris(a, m, body_tris) {
    var ptr0 = passArray32ToWasm0(a, wasm.__wbindgen_malloc);
    var len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray32ToWasm0(m, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    wasm.mask_tris(ptr0, len0, a, ptr1, len1, body_tris);
}

/**
 * figure.ts measure: height, neck's height, hand x y z, feet's spread
 * @param {Float32Array} p
 * @returns {Float64Array}
 */
export function measure(p) {
    const ptr0 = passArrayF32ToWasm0(p, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.measure(ptr0, len0);
    var v2 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
    return v2;
}

/**
 * figure.ts nearestRest's loop
 * @param {Float32Array} pos
 * @param {number} n
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @returns {number}
 */
export function nearest(pos, n, x, y, z) {
    const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.nearest(ptr0, len0, n, x, y, z);
    return ret;
}

/**
 * @param {Float32Array} hits
 * @param {Uint32Array} t
 * @param {Uint32Array} ix
 * @param {Float32Array} pos
 * @param {boolean} trim
 * @param {Float32Array | null} [lift]
 * @returns {Cover}
 */
export function pants_cover(hits, t, ix, pos, trim, lift) {
    const ptr0 = passArrayF32ToWasm0(hits, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray32ToWasm0(t, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passArray32ToWasm0(ix, wasm.__wbindgen_malloc);
    const len2 = WASM_VECTOR_LEN;
    const ptr3 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
    const len3 = WASM_VECTOR_LEN;
    var ptr4 = isLikeNone(lift) ? 0 : passArrayF32ToWasm0(lift, wasm.__wbindgen_malloc);
    var len4 = WASM_VECTOR_LEN;
    const ret = wasm.pants_cover(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, trim, ptr4, len4);
    return Cover.__wrap(ret);
}

/**
 * baseLayer.ts pantsField's loop
 * @param {Float32Array} f
 * @param {Float32Array} base
 * @param {number} iso
 * @param {number} top
 * @param {number} ramp
 * @returns {Float32Array}
 */
export function pants_field(f, base, iso, top, ramp) {
    const ptr0 = passArrayF32ToWasm0(f, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArrayF32ToWasm0(base, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.pants_field(ptr0, len0, ptr1, len1, iso, top, ramp);
    var v3 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v3;
}

/**
 * layerForm.ts pantsHits
 * @param {RayMeshes} cover
 * @param {Uint32Array} t
 * @param {Float32Array} pos
 * @param {Float32Array} nrm
 * @param {Uint32Array} ix
 * @returns {Float32Array}
 */
export function pants_hits(cover, t, pos, nrm, ix) {
    _assertClass(cover, RayMeshes);
    const ptr0 = passArray32ToWasm0(t, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passArrayF32ToWasm0(nrm, wasm.__wbindgen_malloc);
    const len2 = WASM_VECTOR_LEN;
    const ptr3 = passArray32ToWasm0(ix, wasm.__wbindgen_malloc);
    const len3 = WASM_VECTOR_LEN;
    const ret = wasm.pants_hits(cover.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3);
    var v5 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v5;
}

/**
 * figure.ts pickBody's search (the editor's hover and click): the nearest triangle the ray meets, its first index, or
 * -1. `section`: triangles wholly at x > 0 skipped
 * @param {Float32Array} pos
 * @param {Uint32Array} idx
 * @param {number} tris
 * @param {boolean} section
 * @param {number} ox
 * @param {number} oy
 * @param {number} oz
 * @param {number} dx
 * @param {number} dy
 * @param {number} dz
 * @returns {number}
 */
export function pick_body(pos, idx, tris, section, ox, oy, oz, dx, dy, dz) {
    const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray32ToWasm0(idx, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.pick_body(ptr0, len0, ptr1, len1, tris, section, ox, oy, oz, dx, dy, dz);
    return ret;
}

/**
 * baseLayer.ts rayHits over meshes
 * @param {Float32Array} pts
 * @param {Float32Array} nrm
 * @param {RayMeshes} meshes
 * @param {number} reach
 * @param {number} cell
 * @returns {Float32Array}
 */
export function ray_hits(pts, nrm, meshes, reach, cell) {
    const ptr0 = passArrayF32ToWasm0(pts, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArrayF32ToWasm0(nrm, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    _assertClass(meshes, RayMeshes);
    const ret = wasm.ray_hits(ptr0, len0, ptr1, len1, meshes.__wbg_ptr, reach, cell);
    var v3 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v3;
}

/**
 * @param {Int32Array} comp
 * @param {Uint32Array} index
 * @param {number} tris
 * @param {Float32Array} pos
 * @param {Float32Array} nrm
 * @param {Float32Array} out
 * @returns {Ridges}
 */
export function ridge_layout(comp, index, tris, pos, nrm, out) {
    const ptr0 = passArray32ToWasm0(comp, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray32ToWasm0(index, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
    const len2 = WASM_VECTOR_LEN;
    const ptr3 = passArrayF32ToWasm0(nrm, wasm.__wbindgen_malloc);
    const len3 = WASM_VECTOR_LEN;
    var ptr4 = passArrayF32ToWasm0(out, wasm.__wbindgen_malloc);
    var len4 = WASM_VECTOR_LEN;
    const ret = wasm.ridge_layout(ptr0, len0, ptr1, len1, tris, ptr2, len2, ptr3, len3, ptr4, len4, out);
    return Ridges.__wrap(ret);
}

/**
 * figure.ts setRigWeights's loop: indices then weights, 4 a vertex each
 * @param {Uint8Array} index
 * @param {Float32Array} weight
 * @param {number} n
 * @param {number} k
 * @returns {Float32Array}
 */
export function rig_weights(index, weight, n, k) {
    const ptr0 = passArray8ToWasm0(index, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArrayF32ToWasm0(weight, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.rig_weights(ptr0, len0, ptr1, len1, n, k);
    var v3 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v3;
}

/**
 * figure.ts layerRunsNow over marks (`most`: u32::MAX for no bound): [start, count] pairs; [u32::MAX] past `most`
 * @param {Uint8Array} m
 * @param {number} most
 * @returns {Uint32Array}
 */
export function runs_marked(m, most) {
    const ptr0 = passArray8ToWasm0(m, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.runs_marked(ptr0, len0, most);
    var v2 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v2;
}

/**
 * @param {Float32Array} a
 * @param {Float32Array} b
 * @returns {boolean}
 */
export function same_f32(a, b) {
    const ptr0 = passArrayF32ToWasm0(a, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArrayF32ToWasm0(b, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.same_f32(ptr0, len0, ptr1, len1);
    return ret !== 0;
}

/**
 * @param {Uint32Array} a
 * @param {Uint32Array} b
 * @returns {boolean}
 */
export function same_u32(a, b) {
    const ptr0 = passArray32ToWasm0(a, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray32ToWasm0(b, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.same_u32(ptr0, len0, ptr1, len1);
    return ret !== 0;
}

/**
 * @param {Uint8Array} a
 * @param {Uint8Array} b
 * @returns {boolean}
 */
export function same_u8(a, b) {
    const ptr0 = passArray8ToWasm0(a, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray8ToWasm0(b, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.same_u8(ptr0, len0, ptr1, len1);
    return ret !== 0;
}

/**
 * @param {number} n
 * @returns {Float32Array}
 */
export function tile_identity(n) {
    const ret = wasm.tile_identity(n);
    var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v1;
}

/**
 * @param {Uint32Array} ix
 * @param {number} n
 * @returns {Uint32Array}
 */
export function unique_in_order(ix, n) {
    const ptr0 = passArray32ToWasm0(ix, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.unique_in_order(ptr0, len0, n);
    var v2 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v2;
}

/**
 * skin.ts uvIslands
 * @param {number} n
 * @param {Uint32Array} index
 * @param {number} tris
 * @returns {Int32Array}
 */
export function uv_islands(n, index, tris) {
    const ptr0 = passArray32ToWasm0(index, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.uv_islands(n, ptr0, len0, tris);
    var v2 = getArrayI32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v2;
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
        "./accra_figure_bg.js": import0,
    };
}

const BuiltFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_built_free(ptr, 1));
const CoverFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_cover_free(ptr, 1));
const FarNormalsFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_farnormals_free(ptr, 1));
const FormKernelFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_formkernel_free(ptr, 1));
const HidFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_hid_free(ptr, 1));
const LevelLayerFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_levellayer_free(ptr, 1));
const OwnFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_own_free(ptr, 1));
const RayMeshesFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_raymeshes_free(ptr, 1));
const RidgesFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_ridges_free(ptr, 1));

function _assertClass(instance, klass) {
    if (!(instance instanceof klass)) {
        throw new Error(`expected instance of ${klass.name}`);
    }
}

function getArrayF32FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getFloat32ArrayMemory0().subarray(ptr / 4, ptr / 4 + len);
}

function getArrayF64FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getFloat64ArrayMemory0().subarray(ptr / 8, ptr / 8 + len);
}

function getArrayI32FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getInt32ArrayMemory0().subarray(ptr / 4, ptr / 4 + len);
}

function getArrayU16FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getUint16ArrayMemory0().subarray(ptr / 2, ptr / 2 + len);
}

function getArrayU32FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getUint32ArrayMemory0().subarray(ptr / 4, ptr / 4 + len);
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

let cachedInt32ArrayMemory0 = null;
function getInt32ArrayMemory0() {
    if (cachedInt32ArrayMemory0 === null || cachedInt32ArrayMemory0.byteLength === 0) {
        cachedInt32ArrayMemory0 = new Int32Array(wasm.memory.buffer);
    }
    return cachedInt32ArrayMemory0;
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

function isLikeNone(x) {
    return x === undefined || x === null;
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
    cachedInt32ArrayMemory0 = null;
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
        module_or_path = new URL('accra_figure_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
