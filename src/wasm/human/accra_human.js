/* @ts-self-types="./accra_human.d.ts" */

export class BespokeGrid {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        BespokeGridFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_bespokegrid_free(ptr, 0);
    }
    /**
     * deepest() for each point (x y z a point), within its zone's bit mask (0: every region): out takes the height
     * and the vertex's normal (4 a point), the height NaN where none was found
     * @param {Float64Array} pts
     * @param {Uint32Array} masks
     * @param {number} reach
     * @param {number} near
     * @param {Float64Array} out
     */
    deepest_all(pts, masks, reach, near, out) {
        const ptr0 = passArrayF64ToWasm0(pts, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(masks, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        var ptr2 = passArrayF64ToWasm0(out, wasm.__wbindgen_malloc);
        var len2 = WASM_VECTOR_LEN;
        wasm.bespokegrid_deepest_all(this.__wbg_ptr, ptr0, len0, ptr1, len1, reach, near, ptr2, len2, out);
    }
    /**
     * Bespoke's rest drape (ADR-0036): the made cloth (its outer surface: `rest` x y z a vertex, `tris` three a
     * triangle) let fall under gravity onto this body for `frames` frames (drape.rs: stretch hard, bending `flat` of
     * the way to lying flat, each free vertex tethered to its nearest `pinned` one and within its reach of its made
     * place, by `height`, its height over the body), kept drape.rs CLEAR off the skin of its zone (`masks`, a vertex's
     * regions as a bit mask, 0 every region): the draped positions. Nothing pinned: the cloth as made
     * @param {Float32Array} rest
     * @param {Uint32Array} tris
     * @param {Uint8Array} pinned
     * @param {Float32Array} height
     * @param {Uint32Array} masks
     * @param {number} flat
     * @param {number} frames
     * @returns {Float32Array}
     */
    drape(rest, tris, pinned, height, masks, flat, frames) {
        const ptr0 = passArrayF32ToWasm0(rest, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(tris, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray8ToWasm0(pinned, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArrayF32ToWasm0(height, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ptr4 = passArray32ToWasm0(masks, wasm.__wbindgen_malloc);
        const len4 = WASM_VECTOR_LEN;
        const ret = wasm.bespokegrid_drape(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, flat, frames);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v6 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v6;
    }
    /**
     * the maker's body as body.ts holds it: positions, unit normals, each vertex's region, the flat grid (a cell's
     * vertices are items[start[c] .. start[c + 1]]), its low corner and its size in cells
     * @param {Float32Array} pos
     * @param {Float32Array} normal
     * @param {Uint8Array} region
     * @param {Int32Array} start
     * @param {Int32Array} items
     * @param {Float64Array} lo
     * @param {Int32Array} dims
     */
    constructor(pos, normal, region, start, items, lo, dims) {
        const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(normal, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray8ToWasm0(region, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArray32ToWasm0(start, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ptr4 = passArray32ToWasm0(items, wasm.__wbindgen_malloc);
        const len4 = WASM_VECTOR_LEN;
        const ptr5 = passArrayF64ToWasm0(lo, wasm.__wbindgen_malloc);
        const len5 = WASM_VECTOR_LEN;
        const ptr6 = passArray32ToWasm0(dims, wasm.__wbindgen_malloc);
        const len6 = WASM_VECTOR_LEN;
        const ret = wasm.bespokegrid_new(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, ptr5, len5, ptr6, len6);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0];
        BespokeGridFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
}
if (Symbol.dispose) BespokeGrid.prototype[Symbol.dispose] = BespokeGrid.prototype.free;

/**
 * A garment level's cloth and what the fit does to it after the wasm's fit (cloth.ts), held in the clothes worker's
 * memory once a garment level (its people share it: fitter.ts ReadyStore): the cloth (clothOf), its rings
 * (ringsOf), the pieces seated on it (seatsOf), its waist (waistOf). A fit's cloth goes in and its render copy comes
 * out, read through the getters (one copy each)
 */
export class ClothFit {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        ClothFitFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_clothfit_free(ptr, 0);
    }
    /**
     * fitter.ts carried, then the render copy: placed glasses' `pos` carried by bone `b` (its street matrix, 12 a bone,
     * after its map from the rest), read by render_positions and render_normals
     * @param {Float32Array} pos
     * @param {Float32Array} street
     * @param {Float32Array} from_rest
     * @param {number} b
     */
    carried(pos, street, from_rest, b) {
        const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(street, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF32ToWasm0(from_rest, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        wasm.clothfit_carried(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, b);
    }
    /**
     * skinned's glasses: their rest carried to the street rest by the head's own map (`from_rest` bone `b`), read by
     * render_positions and render_normals
     * @param {Float32Array} pos
     * @param {Float32Array} from_rest
     * @param {number} b
     */
    carried_rest(pos, from_rest, b) {
        const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(from_rest, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        wasm.clothfit_carried_rest(this.__wbg_ptr, ptr0, len0, ptr1, len1, b);
    }
    /**
     * render vertices to their cloth vertices (`Uint32Array.from(ids, (r) => of[r])`: one past them 0)
     * @param {Uint32Array} ids
     * @returns {Uint32Array}
     */
    cloth_ids(ids) {
        const ptr0 = passArray32ToWasm0(ids, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.clothfit_cloth_ids(this.__wbg_ptr, ptr0, len0);
        var v2 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v2;
    }
    /**
     * fitter.ts hatVolume's crown: the triangles none of whose corners is in the brim's group (`brim` −1: none)
     * @param {number} brim
     * @returns {Uint32Array}
     */
    crown(brim) {
        const ret = wasm.clothfit_crown(this.__wbg_ptr, brim);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * fitter.ts make's placed glasses: with the editor level's 15 `anchors`, the level's rest with them after it (each
     * with its part) and `ids` theirs; else the level's rest and `ids` (WardrobeEyewear's order) on it
     * @param {Float32Array} anchors
     * @param {Uint32Array} ids
     * @param {string} reference
     * @returns {WardrobeEyewear}
     */
    eyewear(anchors, ids, reference) {
        const ptr0 = passArrayF32ToWasm0(anchors, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(ids, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passStringToWasm0(reference, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len2 = WASM_VECTOR_LEN;
        const ret = wasm.clothfit_eyewear(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return WardrobeEyewear.__wrap(ret[0]);
    }
    /**
     * placed glasses' parts (`Uint8Array.from(group, (x) => Math.max(0, x - 1))`), and with `anchors` the editor
     * level's five after them (0, 1, 2, 1, 2)
     * @param {boolean} anchors
     * @returns {Uint8Array}
     */
    eyewear_parts(anchors) {
        const ret = wasm.clothfit_eyewear_parts(this.__wbg_ptr, anchors);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * placed glasses' rest with the editor level's five anchors after the level's own vertices
     * @param {Float32Array} anchors
     * @returns {Float32Array}
     */
    eyewear_pos(anchors) {
        const ptr0 = passArrayF32ToWasm0(anchors, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.clothfit_eyewear_pos(this.__wbg_ptr, ptr0, len0);
        var v2 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v2;
    }
    /**
     * fitOne after the wasm's fit (in place on `pos`): a bottom's waist line as made (level), the pieces put back over
     * the cloth (seat), then its belt and what rides it (stiffen)
     * @param {Float32Array} pos
     */
    finish(pos) {
        var ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
        var len0 = WASM_VECTOR_LEN;
        wasm.clothfit_finish(this.__wbg_ptr, ptr0, len0, pos);
    }
    /**
     * each cloth vertex's first render vertex (Cloth.first)
     * @returns {Uint32Array}
     */
    first() {
        const ret = wasm.clothfit_first(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * fitOne's fit: the wasm's fit under what is worn (`X.fit_under(W, stack, true)`), then `finish` on it
     * @param {WardrobeGarment} x
     * @param {WardrobeBody} body
     * @param {WardrobeStack} stack
     * @returns {Float32Array}
     */
    fit_under(x, body, stack) {
        _assertClass(x, WardrobeGarment);
        _assertClass(body, WardrobeBody);
        _assertClass(stack, WardrobeStack);
        const ret = wasm.clothfit_fit_under(this.__wbg_ptr, x.__wbg_ptr, body.__wbg_ptr, stack.__wbg_ptr);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * measureStance's `wardrobe_footwear(W, foot, st, cloth.tri, side, landmarks)`
     * @param {WardrobeBody} body
     * @param {boolean} foot
     * @param {Float32Array} pos
     * @param {Int8Array} side
     * @param {string} landmarks
     * @returns {string}
     */
    footwear(body, foot, pos, side, landmarks) {
        let deferred5_0;
        let deferred5_1;
        try {
            _assertClass(body, WardrobeBody);
            const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
            const len0 = WASM_VECTOR_LEN;
            const ptr1 = passArray8ToWasm0(side, wasm.__wbindgen_malloc);
            const len1 = WASM_VECTOR_LEN;
            const ptr2 = passStringToWasm0(landmarks, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            const len2 = WASM_VECTOR_LEN;
            const ret = wasm.clothfit_footwear(this.__wbg_ptr, body.__wbg_ptr, foot, ptr0, len0, ptr1, len1, ptr2, len2);
            var ptr4 = ret[0];
            var len4 = ret[1];
            if (ret[3]) {
                ptr4 = 0; len4 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred5_0 = ptr4;
            deferred5_1 = len4;
            return getStringFromWasm0(ptr4, len4);
        } finally {
            wasm.__wbindgen_free(deferred5_0, deferred5_1, 1);
        }
    }
    /**
     * fitter.ts make's garment: `new WardrobeGarment(cloth.pos, cloth.tri, cloth.group, scaled, pinned, category,
     * template)` on this cloth, without its arrays through JavaScript
     * @param {Uint8Array} scaled
     * @param {Uint32Array} pinned
     * @param {string} category
     * @param {string} template
     * @returns {WardrobeGarment}
     */
    garment(scaled, pinned, category, template) {
        const ptr0 = passArray8ToWasm0(scaled, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(pinned, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passStringToWasm0(category, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passStringToWasm0(template, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len3 = WASM_VECTOR_LEN;
        const ret = wasm.clothfit_garment(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return WardrobeGarment.__wrap(ret[0]);
    }
    /**
     * each cloth vertex's rigid group (Cloth.group)
     * @returns {Uint8Array}
     */
    group() {
        const ret = wasm.clothfit_group(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * @returns {boolean}
     */
    has_stiff() {
        const ret = wasm.clothfit_has_stiff(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * @returns {boolean}
     */
    has_waist() {
        const ret = wasm.clothfit_has_waist(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * fitter.ts hatVolume: the crown's triangles (`brim` −1: none), and `wardrobe_hat_volume` of `pos` over them; none
     * (undefined) where no triangle is the crown's
     * @param {Float32Array} pos
     * @param {number} brim
     * @param {Uint32Array} rim
     * @param {string} landmarks
     * @returns {Float32Array | undefined}
     */
    hat_volume(pos, brim, rim, landmarks) {
        const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(rim, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passStringToWasm0(landmarks, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len2 = WASM_VECTOR_LEN;
        const ret = wasm.clothfit_hat_volume(this.__wbg_ptr, ptr0, len0, brim, ptr1, len1, ptr2, len2);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        let v4;
        if (ret[0] !== 0) {
            v4 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
            wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        }
        return v4;
    }
    /**
     * tuckOf's: `X.hide(W, cloth.pos, loops, lengths)`, on the cloth as made
     * @param {WardrobeGarment} x
     * @param {WardrobeBody} body
     * @param {Uint32Array} loops
     * @param {Uint32Array} lengths
     * @returns {Uint32Array}
     */
    hide_rest(x, body, loops, lengths) {
        _assertClass(x, WardrobeGarment);
        _assertClass(body, WardrobeBody);
        const ptr0 = passArray32ToWasm0(loops, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(lengths, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.clothfit_hide_rest(this.__wbg_ptr, x.__wbg_ptr, body.__wbg_ptr, ptr0, len0, ptr1, len1);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v3 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v3;
    }
    /**
     * fitter.ts levelAnchors: placed glasses' anchors on a level other than the editor's (the bridge, the left and
     * right hinges, the left and right tips)
     * @returns {Uint32Array}
     */
    level_anchors() {
        const ret = wasm.clothfit_level_anchors(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * cloth.ts level alone (the A/B)
     * @param {Float32Array} pos
     */
    level_only(pos) {
        var ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
        var len0 = WASM_VECTOR_LEN;
        wasm.clothfit_level_only(this.__wbg_ptr, ptr0, len0, pos);
    }
    /**
     * fitter.ts make's openings: each opening's render vertices (`ids`, `lengths` a one) as its cloth vertices, each
     * once (`[...new Set(ids.map((r) => of[r]))]`), as [count, ids...] an opening; one past the render vertices
     * (undefined in the TypeScript) 0xffffffff
     * @param {Uint32Array} ids
     * @param {Uint32Array} lengths
     * @returns {Uint32Array}
     */
    loops(ids, lengths) {
        const ptr0 = passArray32ToWasm0(ids, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(lengths, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.clothfit_loops(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        var v3 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v3;
    }
    /**
     * @returns {Float32Array}
     */
    morph_delta() {
        const ret = wasm.clothfit_morph_delta(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Uint32Array}
     */
    morph_index() {
        const ret = wasm.clothfit_morph_index(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Uint32Array}
     */
    morph_keys() {
        const ret = wasm.clothfit_morph_keys(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Uint32Array}
     */
    morph_start() {
        const ret = wasm.clothfit_morph_start(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * clothOf: the level's render positions (3 a vertex, `vertices` of them), its triangles, its rigid groups
     * @param {Float32Array} positions
     * @param {Uint32Array} indices
     * @param {Uint8Array} rigid
     * @param {number} vertices
     */
    constructor(positions, indices, rigid, vertices) {
        const ptr0 = passArrayF32ToWasm0(positions, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(indices, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray8ToWasm0(rigid, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ret = wasm.clothfit_new(ptr0, len0, ptr1, len1, ptr2, len2, vertices);
        this.__wbg_ptr = ret;
        ClothFitFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * each render vertex's cloth vertex (Cloth.of)
     * @returns {Uint32Array}
     */
    of() {
        const ret = wasm.clothfit_of(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the cloth's rest positions (Cloth.pos)
     * @returns {Float32Array}
     */
    pos() {
        const ret = wasm.clothfit_pos(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the render copy of cloth positions `pos` and of their normals (toRender, vertexNormals), read by
     * render_positions and render_normals
     * @param {Float32Array} pos
     */
    render(pos) {
        const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.clothfit_render(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * @returns {Float32Array}
     */
    render_normals() {
        const ret = wasm.clothfit_render_normals(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Float32Array}
     */
    render_positions() {
        const ret = wasm.clothfit_render_positions(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the rings' count (the openings and the whole)
     * @returns {number}
     */
    ring_count() {
        const ret = wasm.clothfit_ring_count(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * fit's rings and render copy: where the rings stand on `pos` (placeRings, PLACE numbers a ring: returned), the
     * cloth moved by their `edits` (10 a ring; none: not moved, the fit as it is) read by `ringed`, and the render
     * copy of what results (toRender of it and of its vertexNormals) read by render_positions and render_normals
     * @param {Float32Array} pos
     * @param {Float64Array} edits
     * @returns {Float64Array}
     */
    ring_fit(pos, edits) {
        const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF64ToWasm0(edits, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.clothfit_ring_fit(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        var v3 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v3;
    }
    /**
     * ring `i`'s loop (Rings.defs[i].loop)
     * @param {number} i
     * @returns {Uint32Array}
     */
    ring_loop(i) {
        const ret = wasm.clothfit_ring_loop(this.__wbg_ptr, i);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * Rings.ring and Rings.share (for the A/B)
     * @returns {Uint8Array}
     */
    ring_of() {
        const ret = wasm.clothfit_ring_of(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * @returns {Float32Array}
     */
    ring_share() {
        const ret = wasm.clothfit_ring_share(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the last ring_fit's cloth moved by its edits
     * @returns {Float32Array}
     */
    ringed() {
        const ret = wasm.clothfit_ringed(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the seated points (Seats.vertex.length)
     * @returns {number}
     */
    seat_count() {
        const ret = wasm.clothfit_seat_count(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * cloth.ts seat alone (the A/B)
     * @param {Float32Array} pos
     */
    seat_only(pos) {
        var ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
        var len0 = WASM_VECTOR_LEN;
        wasm.clothfit_seat_only(this.__wbg_ptr, ptr0, len0, pos);
    }
    /**
     * @returns {Float32Array}
     */
    seats_at() {
        const ret = wasm.clothfit_seats_at(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Uint32Array}
     */
    seats_start() {
        const ret = wasm.clothfit_seats_start(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Uint32Array}
     */
    seats_tri() {
        const ret = wasm.clothfit_seats_tri(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * Seats' arrays (for the A/B): vertex, tri, at, start
     * @returns {Uint32Array}
     */
    seats_vertex() {
        const ret = wasm.clothfit_seats_vertex(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * pose_render's map set on a garment (WardrobeGarment.set_render(of, tri), copied here, not through JavaScript)
     * @param {WardrobeGarment} x
     */
    set_render_on(x) {
        _assertClass(x, WardrobeGarment);
        wasm.clothfit_set_render_on(this.__wbg_ptr, x.__wbg_ptr);
    }
    /**
     * ringsOf: the level's openings (`ids` their render vertices, `lengths` a one), in the manifest's order
     * @param {Uint32Array} ids
     * @param {Uint32Array} lengths
     */
    set_rings(ids, lengths) {
        const ptr0 = passArray32ToWasm0(ids, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(lengths, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        wasm.clothfit_set_rings(this.__wbg_ptr, ptr0, len0, ptr1, len1);
    }
    /**
     * seatsOf on the reference's vertices `body`
     * @param {Float32Array} body
     */
    set_seats(body) {
        const ptr0 = passArrayF32ToWasm0(body, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.clothfit_set_seats(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * waistOf: its opening's cloth vertices, its category's waistband (m), its belt's triangles ([first, count] pairs)
     * @param {Uint32Array} lp
     * @param {number} width
     * @param {Uint32Array} stiff
     */
    set_waist(lp, width, stiff) {
        const ptr0 = passArray32ToWasm0(lp, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(stiff, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        wasm.clothfit_set_waist(this.__wbg_ptr, ptr0, len0, width, ptr1, len1);
    }
    /**
     * measureStance's `wardrobe_sides(st, cloth.tri, crotch)`
     * @param {Float32Array} pos
     * @param {Float32Array} crotch
     * @returns {Int8Array}
     */
    sides(pos, crotch) {
        const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(crotch, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.clothfit_sides(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v3 = getArrayI8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v3;
    }
    /**
     * @returns {Uint16Array}
     */
    skin_index() {
        const ret = wasm.clothfit_skin_index(this.__wbg_ptr);
        var v1 = getArrayU16FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 2, 2);
        return v1;
    }
    /**
     * @returns {Float32Array}
     */
    skin_weight() {
        const ret = wasm.clothfit_skin_weight(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * fitter.ts skinned's loops for one garment at a skin level: its street rest's render copy (render_positions,
     * render_normals), each render vertex's bones and weights (skin_index, skin_weight: `influences` a vertex), and its
     * correctives' morphs on the render vertices (morph_keys, and morph_start into morph_index and morph_delta)
     * @param {WardrobeGarment} x
     * @param {number} level
     * @returns {number}
     */
    skinned(x, level) {
        _assertClass(x, WardrobeGarment);
        const ret = wasm.clothfit_skinned(this.__wbg_ptr, x.__wbg_ptr, level);
        return ret >>> 0;
    }
    /**
     * measureStance's soles: each cloth vertex's side where its rigid group is one of `anchored`, else 0
     * @param {Int8Array} side
     * @param {Uint8Array} anchored
     * @returns {Int8Array}
     */
    sole_side(side, anchored) {
        const ptr0 = passArray8ToWasm0(side, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray8ToWasm0(anchored, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.clothfit_sole_side(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        var v3 = getArrayI8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v3;
    }
    /**
     * cloth.ts stiffen alone (the A/B)
     * @param {Float32Array} pos
     */
    stiffen_only(pos) {
        var ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
        var len0 = WASM_VECTOR_LEN;
        wasm.clothfit_stiffen_only(this.__wbg_ptr, ptr0, len0, pos);
    }
    /**
     * toRender of `values`, `k` a cloth vertex
     * @param {Float32Array} values
     * @param {number} k
     * @returns {Float32Array}
     */
    to_render(values, k) {
        const ptr0 = passArrayF32ToWasm0(values, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.clothfit_to_render(this.__wbg_ptr, ptr0, len0, k);
        var v2 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v2;
    }
    /**
     * its triangles (Cloth.tri)
     * @returns {Uint32Array}
     */
    tri() {
        const ret = wasm.clothfit_tri(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * tuckOf's: `X.tucked_under(W, cloth.pos, covered)`, on the cloth as made
     * @param {WardrobeGarment} x
     * @param {WardrobeBody} body
     * @param {Uint32Array} covered
     * @returns {Uint32Array}
     */
    tucked_under_rest(x, body, covered) {
        _assertClass(x, WardrobeGarment);
        _assertClass(body, WardrobeBody);
        const ptr0 = passArray32ToWasm0(covered, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.clothfit_tucked_under_rest(this.__wbg_ptr, x.__wbg_ptr, body.__wbg_ptr, ptr0, len0);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v2 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v2;
    }
    /**
     * the cloth's vertices
     * @returns {number}
     */
    vertices() {
        const ret = wasm.clothfit_vertices(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {Float32Array}
     */
    waist_at() {
        const ret = wasm.clothfit_waist_at(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {number}
     */
    waist_band() {
        const ret = wasm.clothfit_waist_band(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {Float32Array}
     */
    waist_depth() {
        const ret = wasm.clothfit_waist_depth(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Float64Array}
     */
    waist_made() {
        const ret = wasm.clothfit_waist_made(this.__wbg_ptr);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * @returns {Uint8Array}
     */
    waist_main() {
        const ret = wasm.clothfit_waist_main(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * @returns {Int32Array}
     */
    waist_on() {
        const ret = wasm.clothfit_waist_on(this.__wbg_ptr);
        var v1 = getArrayI32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the stiff band's: which 0 vertex, 1 start, 2 nbr, 3 rider, 4 on (u32); its share by stiff_share
     * @param {number} which
     * @returns {Uint32Array}
     */
    waist_stiff(which) {
        const ret = wasm.clothfit_waist_stiff(this.__wbg_ptr, which);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Float32Array}
     */
    waist_stiff_share() {
        const ret = wasm.clothfit_waist_stiff_share(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * Waist's arrays (for the A/B): theta, depth, made, main, on, at; and the stiff band's (an empty array: none)
     * @returns {Float32Array}
     */
    waist_theta() {
        const ret = wasm.clothfit_waist_theta(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
}
if (Symbol.dispose) ClothFit.prototype[Symbol.dispose] = ClothFit.prototype.free;

export class Human {
    static __wrap(ptr) {
        const obj = Object.create(Human.prototype);
        obj.__wbg_ptr = ptr;
        HumanFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        HumanFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_human_free(ptr, 0);
    }
    /**
     * what one parameter moves (ADR-0001), at the DNA set last: the number of targets, or −1 for a name not known.
     * The targets, their weights and rates are then read through the affected_* views.
     * @param {string} name
     * @returns {number}
     */
    affected(name) {
        const ptr0 = passStringToWasm0(name, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.human_affected(this.__wbg_ptr, ptr0, len0);
        return ret;
    }
    /**
     * @returns {number}
     */
    affected_ids_ptr() {
        const ret = wasm.human_affected_ids_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    affected_rates_ptr() {
        const ret = wasm.human_affected_rates_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    affected_scale() {
        const ret = wasm.human_affected_scale(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    affected_scale_rate() {
        const ret = wasm.human_affected_scale_rate(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    affected_weights_ptr() {
        const ret = wasm.human_affected_weights_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * bake the DNA set last into the buffers; the determinism hash
     * @returns {number}
     */
    bake() {
        const ret = wasm.human_bake(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the last rest bake with the expressions at `weights` (one a shape, expressions.json's order) and the looks
     * added on the CPU, normals and tangents made from the result (bake.rs): what the GPU shows, exactly. The carry is
     * made anew. For the tools and the tests; the hash
     * @param {Float32Array} weights
     * @returns {number}
     */
    bake_expression(weights) {
        const ptr0 = passArrayF32ToWasm0(weights, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.human_bake_expression(this.__wbg_ptr, ptr0, len0);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return ret[0] >>> 0;
    }
    /**
     * gather every level from the last bake (`posed`: from the last pose instead); the determinism hash
     * @param {boolean} posed
     * @returns {number}
     */
    bake_levels(posed) {
        const ret = wasm.human_bake_levels(this.__wbg_ptr, posed);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return ret[0] >>> 0;
    }
    /**
     * bake the DNA set last in the street rig's rest (arms hanging, palms in: rig.rs); the determinism hash. The
     * buffers hold the posed body; `street_ptr` its 48 street joints, `joints_ptr` its full-rig joints as morphed
     * @returns {number}
     */
    bake_street() {
        const ret = wasm.human_bake_street(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return ret[0] >>> 0;
    }
    /**
     * the street's levels cut from the pack's body (cut.rs): levels.bin for `spec`, cut::PER_LEVEL numbers a level
     * (close, near, middle, far): the triangles of the head, the hands, the feet and the body; of the eyes, the teeth,
     * the tongue and a lash set (0: left out); the face's share of the error. The same bytes for any body on show
     * @param {Float32Array} spec
     * @returns {Uint8Array}
     */
    cut_levels(spec) {
        const ptr0 = passArrayF32ToWasm0(spec, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.human_cut_levels(this.__wbg_ptr, ptr0, len0);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v2 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v2;
    }
    /**
     * the DNA set last, canonical JSON
     * @returns {string}
     */
    dna() {
        let deferred1_0;
        let deferred1_1;
        try {
            const ret = wasm.human_dna(this.__wbg_ptr);
            deferred1_0 = ret[0];
            deferred1_1 = ret[1];
            return getStringFromWasm0(ret[0], ret[1]);
        } finally {
            wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * the carry let go once its lists have been read out (the worker's bake sends them to the page, which draws them
     * on the GPU, and poses nothing with them after): its buffers freed, 13 MB a person, so a worker's next person
     * makes its carry in the same memory instead of the wasm memory growing by one a person (13 Dec 2026). Nothing of
     * the character changes; pose_expression needs `expressions` again after this
     */
    drop_carry() {
        wasm.human_drop_carry(this.__wbg_ptr);
    }
    /**
     * the DNA set last, in the binary form
     * @returns {Uint8Array}
     */
    encode() {
        const ret = wasm.human_encode(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * @returns {number}
     */
    expr_entries_ptr() {
        const ret = wasm.human_expr_entries_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the entries' floats (8 an entry)
     * @returns {number}
     */
    expr_entry_floats() {
        const ret = wasm.human_expr_entry_floats(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    expr_offsets_ptr() {
        const ret = wasm.human_expr_offsets_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    expr_seal_ptr() {
        const ret = wasm.human_expr_seal_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    expr_seal_table_len() {
        const ret = wasm.human_expr_seal_table_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    expr_seal_table_ptr() {
        const ret = wasm.human_expr_seal_table_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * carry the expressions onto the character of the last rest bake (`bake`), for the GPU (expr.rs): the per
     * render vertex lists (`expr_offsets_ptr`, 2 floats a render vertex: first entry, count), the entries
     * (`expr_entries_ptr`, 8 floats each), the eyeballs (`eye_flags`), the seal (`expr_seal_ptr`, SEAL_STRIDE floats a
     * render vertex: hold, rest gap, side; `expr_seal_table_ptr`, the eyeballs' radii, left then right). The answer (JSON): {entries, most (the longest list), scale (the face's size against the
     * base's), eyes: [cx, cy, cz, r] left then right, blinkGain (the blinks' scale, left and right), blinkColumns,
     * blinkPairs (per blink corrective, per column: its angle, the gain it adds), lipColumns (the lips' seal, per column
     * across the slit: its x in mm, its gain), sealed (render vertices held), sealTable: {rows, cols,
     * stepDeg, stride}}
     * @returns {string}
     */
    expressions() {
        let deferred2_0;
        let deferred2_1;
        try {
            const ret = wasm.human_expressions(this.__wbg_ptr);
            var ptr1 = ret[0];
            var len1 = ret[1];
            if (ret[3]) {
                ptr1 = 0; len1 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred2_0 = ptr1;
            deferred2_1 = len1;
            return getStringFromWasm0(ptr1, len1);
        } finally {
            wasm.__wbindgen_free(deferred2_0, deferred2_1, 1);
        }
    }
    /**
     * per render vertex: 0, or 1 / 2 for the left / right eyeball (the looks turn them)
     * @returns {Uint8Array}
     */
    eye_flags() {
        const ret = wasm.human_eye_flags(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * the face regions per render vertex (FACE_REGIONS index, 255 none; a part's vertices none), for the editor's
     * hover and Blend. Empty before load_face
     * @returns {Uint8Array}
     */
    face_regions() {
        const ret = wasm.human_face_regions(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * another person on the same pack (Adam's pool, src/human/pool.ts): the pack's files shared, not copied; the
     * rig, the face, the expressions and the levels as this one has them loaded; its body this one's until its own
     * DNA is set and baked. Fork once the pack is fully loaded (load_face refuses a shared pack)
     * @returns {Human}
     */
    fork() {
        const ret = wasm.human_fork(this.__wbg_ptr);
        return Human.__wrap(ret);
    }
    /**
     * another Human on this one's pack files, to load a face of its own (load_face): the targets, the base and the
     * controls shared, not read again; this one, faceless, stays as it is. The wardrobe worker's two Humans, the
     * references' without the face and the character's with it, were two whole packs (58 MB each; Adam, 13 Dec 2026).
     * Made from a faceless Human with its rig loaded, then load_face: the same Human as one read with the face
     * @returns {Human}
     */
    fork_for_face() {
        const ret = wasm.human_fork_for_face(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return Human.__wrap(ret[0]);
    }
    /**
     * the full rig's skin a render vertex as the poses skin it (pose.rs Influences::cut, the editor's 8): 8 bones a
     * vertex (rig.json's order), heaviest first, a vertex with fewer padded with bone 0 at no weight
     * @returns {Uint8Array}
     */
    full_skin_index() {
        const ret = wasm.human_full_skin_index(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * the weights to full_skin_index's bones, 8 a render vertex, summing to 1 (the padding 0)
     * @returns {Float32Array}
     */
    full_skin_weight() {
        const ret = wasm.human_full_skin_weight(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the triangle groups: (first index, index count) pairs, the body first, then each face part
     * @returns {number}
     */
    group_count() {
        const ret = wasm.human_group_count(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    groups_ptr() {
        const ret = wasm.human_groups_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    index_count() {
        const ret = wasm.human_index_count(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * index_count of them
     * @returns {number}
     */
    index_ptr() {
        const ret = wasm.human_index_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    influences() {
        const ret = wasm.human_influences(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    joint_count() {
        const ret = wasm.human_joint_count(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * 3 per full-rig joint (rig.json's order), from the last street bake
     * @returns {number}
     */
    joints_ptr() {
        const ret = wasm.human_joints_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the face's landmarks on the last bake, in face.json's order: 3 floats each as baked, then 3 each without the
     * sculpt (as baked less what the sculpt moved them, times the face's scale). Empty before load_face. For the
     * rest pose's bake (bake), not the street bake
     * @returns {Float32Array}
     */
    landmark_positions() {
        const ret = wasm.human_landmark_positions(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {number}
     */
    level_count() {
        const ret = wasm.human_level_count(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the level's triangles (three level vertices each); fixed per pack
     * @param {number} l
     * @returns {Uint32Array}
     */
    level_index(l) {
        const ret = wasm.human_level_index(this.__wbg_ptr, l);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the levels (JSON): [{name, vertices, triangles, uv, influences, fold, groups: [{part (-1 the body), first,
     * count}]}]
     * @returns {string}
     */
    level_info() {
        let deferred1_0;
        let deferred1_1;
        try {
            const ret = wasm.human_level_info(this.__wbg_ptr);
            deferred1_0 = ret[0];
            deferred1_1 = ret[1];
            return getStringFromWasm0(ret[0], ret[1]);
        } finally {
            wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * 3 per level vertex, the last level bake
     * @param {number} l
     * @returns {number}
     */
    level_normal_ptr(l) {
        const ret = wasm.human_level_normal_ptr(this.__wbg_ptr, l);
        return ret >>> 0;
    }
    /**
     * 3 per level vertex, the last level bake
     * @param {number} l
     * @returns {number}
     */
    level_position_ptr(l) {
        const ret = wasm.human_level_position_ptr(this.__wbg_ptr, l);
        return ret >>> 0;
    }
    /**
     * per level vertex, the render vertex it gathers; fixed per pack
     * @param {number} l
     * @returns {Uint32Array}
     */
    level_render(l) {
        const ret = wasm.human_level_render(this.__wbg_ptr, l);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * 4 street bones per level vertex (u8, heaviest first; the unused weigh 0); fixed per pack
     * @param {number} l
     * @returns {Uint8Array}
     */
    level_skin_index(l) {
        const ret = wasm.human_level_skin_index(this.__wbg_ptr, l);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * 4 weights per level vertex, summing to 1; fixed per pack
     * @param {number} l
     * @returns {Float32Array}
     */
    level_skin_weight(l) {
        const ret = wasm.human_level_skin_weight(this.__wbg_ptr, l);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * 4 per level vertex (none without UVs), the last level bake
     * @param {number} l
     * @returns {number}
     */
    level_tangent_ptr(l) {
        const ret = wasm.human_level_tangent_ptr(this.__wbg_ptr, l);
        return ret >>> 0;
    }
    /**
     * 2 per level vertex (empty without UVs); fixed per pack
     * @param {number} l
     * @returns {Float32Array}
     */
    level_uv(l) {
        const ret = wasm.human_level_uv(this.__wbg_ptr, l);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {number} l
     * @returns {number}
     */
    level_vertex_count(l) {
        const ret = wasm.human_level_vertex_count(this.__wbg_ptr, l);
        return ret >>> 0;
    }
    /**
     * the live drag preview for one parameter (ADR-0001 as amended in Phase 4): the DNA set last is baked with the
     * parameter raised by `up` and lowered by `down` (0: none, at a bound), and the render positions' and normals'
     * slopes each way are kept, per unit of the parameter; then the DNA itself is baked, so the bake buffers hold it.
     * A drag of dc shows bake + max(dc, 0)·slope up + min(dc, 0)·slope down: exact for a control (linear), a
     * secant for a macro, with the stature scale and the floor in it. The hash of the bake
     * @param {string} name
     * @param {number} up
     * @param {number} down
     * @returns {number}
     */
    live(name, up, down) {
        const ptr0 = passStringToWasm0(name, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.human_live(this.__wbg_ptr, ptr0, len0, up, down);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return ret[0] >>> 0;
    }
    /**
     * the live slopes: 4 × 3 floats a render vertex (positions up, positions down, normals up, normals down)
     * @returns {number}
     */
    live_ptr() {
        const ret = wasm.human_live_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * load the expressions (expressions.json, expressions.htgt: tools/human/expressions.py, ADR-0010), after the
     * face. The answer (JSON): {shapes: [{name, kind}], looks: [{shape, eye ("l" | "r"), yawDeg, pitchDeg}]}
     * @param {string} json_text
     * @param {Uint8Array} htgt
     * @returns {string}
     */
    load_expressions(json_text, htgt) {
        let deferred4_0;
        let deferred4_1;
        try {
            const ptr0 = passStringToWasm0(json_text, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            const len0 = WASM_VECTOR_LEN;
            const ptr1 = passArray8ToWasm0(htgt, wasm.__wbindgen_malloc);
            const len1 = WASM_VECTOR_LEN;
            const ret = wasm.human_load_expressions(this.__wbg_ptr, ptr0, len0, ptr1, len1);
            var ptr3 = ret[0];
            var len3 = ret[1];
            if (ret[3]) {
                ptr3 = 0; len3 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred4_0 = ptr3;
            deferred4_1 = len3;
            return getStringFromWasm0(ptr3, len3);
        } finally {
            wasm.__wbindgen_free(deferred4_0, deferred4_1, 1);
        }
    }
    /**
     * load the face (face.json, face-parts.bin, face-parts.htgt: tools/human/face.py, ADR-0009): the landmarks the
     * sculpt solve reads, and the parts, which join the bake (vertices and triangle groups after the body's) and the
     * rig. The answer (JSON): {parts: [{id, kind, vertices, triangles}], landmarks, slots, renderVertices, indices}
     * @param {string} face_json
     * @param {Uint8Array} bin
     * @param {Uint8Array} slots
     * @returns {string}
     */
    load_face(face_json, bin, slots) {
        let deferred5_0;
        let deferred5_1;
        try {
            const ptr0 = passStringToWasm0(face_json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            const len0 = WASM_VECTOR_LEN;
            const ptr1 = passArray8ToWasm0(bin, wasm.__wbindgen_malloc);
            const len1 = WASM_VECTOR_LEN;
            const ptr2 = passArray8ToWasm0(slots, wasm.__wbindgen_malloc);
            const len2 = WASM_VECTOR_LEN;
            const ret = wasm.human_load_face(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2);
            var ptr4 = ret[0];
            var len4 = ret[1];
            if (ret[3]) {
                ptr4 = 0; len4 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred5_0 = ptr4;
            deferred5_1 = len4;
            return getStringFromWasm0(ptr4, len4);
        } finally {
            wasm.__wbindgen_free(deferred5_0, deferred5_1, 1);
        }
    }
    /**
     * load the street's levels (levels.bin: tools/human/levels.py, ADR-0014), after the face and the rig; the answer
     * (JSON) is `level_info`'s
     * @param {Uint8Array} bytes
     * @returns {string}
     */
    load_levels(bytes) {
        let deferred3_0;
        let deferred3_1;
        try {
            const ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
            const len0 = WASM_VECTOR_LEN;
            const ret = wasm.human_load_levels(this.__wbg_ptr, ptr0, len0);
            var ptr2 = ret[0];
            var len2 = ret[1];
            if (ret[3]) {
                ptr2 = 0; len2 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred3_0 = ptr2;
            deferred3_1 = len2;
            return getStringFromWasm0(ptr2, len2);
        } finally {
            wasm.__wbindgen_free(deferred3_0, deferred3_1, 1);
        }
    }
    /**
     * load the rig (rig.json, rig-joints.htgt, rig-weights.bin); the answer (JSON): {bones, joints, streetBones,
     * worstCutPct (the most of a vertex's weight the cut to 4 dropped)}
     * @param {string} rig_json
     * @param {Uint8Array} joints
     * @param {Uint8Array} weights
     * @returns {string}
     */
    load_rig(rig_json, joints, weights) {
        let deferred5_0;
        let deferred5_1;
        try {
            const ptr0 = passStringToWasm0(rig_json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            const len0 = WASM_VECTOR_LEN;
            const ptr1 = passArray8ToWasm0(joints, wasm.__wbindgen_malloc);
            const len1 = WASM_VECTOR_LEN;
            const ptr2 = passArray8ToWasm0(weights, wasm.__wbindgen_malloc);
            const len2 = WASM_VECTOR_LEN;
            const ret = wasm.human_load_rig(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2);
            var ptr4 = ret[0];
            var len4 = ret[1];
            if (ret[3]) {
                ptr4 = 0; len4 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred5_0 = ptr4;
            deferred5_1 = len4;
            return getStringFromWasm0(ptr4, len4);
        } finally {
            wasm.__wbindgen_free(deferred5_0, deferred5_1, 1);
        }
    }
    /**
     * the last bake's measurements, cm, in the order of MeasurementPins (measure.rs NAMES)
     * @returns {Float32Array}
     */
    measure() {
        const ret = wasm.human_measure(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the DNA's measurements from its weights alone (cm, MeasurementPins' order): the same as `measure` after a plain
     * bake to 1e-3 cm, and right after a street bake too (which poses the bake's own positions)
     * @returns {Float32Array}
     */
    measure_weights() {
        const ret = wasm.human_measure_weights(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {string} manifest
     * @param {string} calibration
     * @param {string} measures
     * @param {Uint8Array} base
     * @param {Uint8Array} bundles
     * @param {Uint32Array} offsets
     */
    constructor(manifest, calibration, measures, base, bundles, offsets) {
        const ptr0 = passStringToWasm0(manifest, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(calibration, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passStringToWasm0(measures, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArray8ToWasm0(base, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ptr4 = passArray8ToWasm0(bundles, wasm.__wbindgen_malloc);
        const len4 = WASM_VECTOR_LEN;
        const ptr5 = passArray32ToWasm0(offsets, wasm.__wbindgen_malloc);
        const len5 = WASM_VECTOR_LEN;
        const ret = wasm.human_new(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, ptr5, len5);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0];
        HumanFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * 3 per vertex
     * @returns {number}
     */
    normal_ptr() {
        const ret = wasm.human_normal_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the full rig's skin matrices alone for a street pose (`pose`'s bones, with the extra turns set; no skinning, no
     * normals, the posed buffers left as they were): for a body skinned on the GPU on the full rig (src/human/gpuSkin.ts,
     * Adam at scale, 13 Dec 2026). Read with pose_bones_ptr
     * @param {Float32Array} street
     */
    pose_bones(street) {
        const ptr0 = passArrayF32ToWasm0(street, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.human_pose_bones(this.__wbg_ptr, ptr0, len0);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * the full bones' skin matrices of the last pose: 12 per bone (3 × 4 by rows, street rest to pose)
     * @returns {number}
     */
    pose_bones_ptr() {
        const ret = wasm.human_pose_bones_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * pose the full rig by a street pose (18 bones' 3 × 4 matrices by rows, street rest to pose: a clip's frame on
     * the body's own joints; or 48 with the fingers', ADR-0013); `mode` 0 the street's own skinning (18 bones, 4 influences), 1 the full rig, 2 the full
     * rig with its correctives, 3 dual quaternions on the full rig (the correctives' reference). The posed body is
     * in the posed_* buffers; the hash
     * @param {Float32Array} street
     * @param {number} mode
     * @returns {number}
     */
    pose(street, mode) {
        const ptr0 = passArrayF32ToWasm0(street, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.human_pose(this.__wbg_ptr, ptr0, len0, mode);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return ret[0] >>> 0;
    }
    /**
     * the last carry's character at `weights` (as bake_expression, without the bake and the carry made anew):
     * positions, normals and tangents for the tools' many expressions on one character. Needs `expressions` first
     * @param {Float32Array} weights
     * @returns {number}
     */
    pose_expression(weights) {
        const ptr0 = passArrayF32ToWasm0(weights, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.human_pose_expression(this.__wbg_ptr, ptr0, len0);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return ret[0] >>> 0;
    }
    /**
     * the full bones' extra turns for the poses after (4 per bone, x y z w in the rest's axes, rig.json's order; empty:
     * none): ADR-0013
     * @param {Float32Array} extra
     */
    pose_extra(extra) {
        const ptr0 = passArrayF32ToWasm0(extra, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.human_pose_extra(this.__wbg_ptr, ptr0, len0);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * the map the hair rides at a level the full rig skins (Adam's open items, 14 Dec 2026): the last pose's full-rig
     * head bone's skin matrix after the street head's map from the body's rest (street_from_rest's), 3 × 4 by rows,
     * the body's rest to the pose. The scalp follows the full rig's head, and that stands a few mm from the street rig's
     * (pose.rs splits the neck's and the spine's turns over more bones, each placed from its own joints): carried by the
     * street head's map, as before, the hair slid 1.5 to 6 mm on the scalp. Empty before a pose, without a rig or a
     * street bake
     * @returns {Float32Array}
     */
    pose_hair_head() {
        const ret = wasm.human_pose_hair_head(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the correctives' weights at the last pose (one per key), and the keys' names (JSON)
     * @returns {string}
     */
    pose_keys() {
        let deferred1_0;
        let deferred1_1;
        try {
            const ret = wasm.human_pose_keys(this.__wbg_ptr);
            deferred1_0 = ret[0];
            deferred1_1 = ret[1];
            return getStringFromWasm0(ret[0], ret[1]);
        } finally {
            wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * 3 per vertex, the last pose
     * @returns {number}
     */
    posed_normal_ptr() {
        const ret = wasm.human_posed_normal_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * 3 per vertex, the last pose
     * @returns {number}
     */
    posed_position_ptr() {
        const ret = wasm.human_posed_position_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * 3 per vertex
     * @returns {number}
     */
    position_ptr() {
        const ret = wasm.human_position_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the full rig on the body of the last street bake (pose.rs): its rest, its twist bones' rules and its corrective
     * shapes (made here, per body); the answer (JSON): {keys, moved (vertices over all shapes)}
     * @returns {string}
     */
    prepare_pose() {
        let deferred2_0;
        let deferred2_1;
        try {
            const ret = wasm.human_prepare_pose(this.__wbg_ptr);
            var ptr1 = ret[0];
            var len1 = ret[1];
            if (ret[3]) {
                ptr1 = 0; len1 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred2_0 = ptr1;
            deferred2_1 = len1;
            return getStringFromWasm0(ptr1, len1);
        } finally {
            wasm.__wbindgen_free(deferred2_0, deferred2_1, 1);
        }
    }
    /**
     * `prepare_pose` without its correctives (Adam at scale, 14 Dec 2026): the full rig on the body of the last street
     * bake, its 34 keys' shapes left to the first `pose` that reads them (mode 2, the `corrected` skin of the ladder's
     * L0 and L1). Every other pose, `pose_bones` and `pose_extra` read none, and the shapes depend only on this rest
     * and the rig (a bake drops the poser), so they come out the same to the bit whenever they are made. The rig is
     * about 0.6 ms of prepare_pose's 14 (the body worker's prepare: worker.ts, `?lazykeys=0` for the old way). The
     * answer as prepare_pose's ({keys, moved: 0})
     * @returns {string}
     */
    prepare_rig() {
        let deferred2_0;
        let deferred2_1;
        try {
            const ret = wasm.human_prepare_rig(this.__wbg_ptr);
            var ptr1 = ret[0];
            var len1 = ret[1];
            if (ret[3]) {
                ptr1 = 0; len1 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred2_0 = ptr1;
            deferred2_1 = len1;
            return getStringFromWasm0(ptr1, len1);
        } finally {
            wasm.__wbindgen_free(deferred2_0, deferred2_1, 1);
        }
    }
    /**
     * set the DNA from the binary form (dna.rs)
     * @param {Uint8Array} bytes
     * @returns {string}
     */
    set_dna_binary(bytes) {
        let deferred2_0;
        let deferred2_1;
        try {
            const ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
            const len0 = WASM_VECTOR_LEN;
            const ret = wasm.human_set_dna_binary(this.__wbg_ptr, ptr0, len0);
            deferred2_0 = ret[0];
            deferred2_1 = ret[1];
            return getStringFromWasm0(ret[0], ret[1]);
        } finally {
            wasm.__wbindgen_free(deferred2_0, deferred2_1, 1);
        }
    }
    /**
     * set the DNA from JSON text; the report (JSON): {ok, issues, unknown, statureM (the bake's), askedStatureM (the
     * DNA's height before the controls), scale, face: {d, sampleMax, unusual}}, or {ok: false, refused}
     * @param {string} text
     * @returns {string}
     */
    set_dna(text) {
        let deferred2_0;
        let deferred2_1;
        try {
            const ptr0 = passStringToWasm0(text, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            const len0 = WASM_VECTOR_LEN;
            const ret = wasm.human_set_dna(this.__wbg_ptr, ptr0, len0);
            deferred2_0 = ret[0];
            deferred2_1 = ret[1];
            return getStringFromWasm0(ret[0], ret[1]);
        } finally {
            wasm.__wbindgen_free(deferred2_0, deferred2_1, 1);
        }
    }
    /**
     * 4 street bones per render vertex (u8), heaviest first
     * @returns {number}
     */
    skin_index_ptr() {
        const ret = wasm.human_skin_index_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * 4 weights per render vertex, summing to 1
     * @returns {number}
     */
    skin_weight_ptr() {
        const ret = wasm.human_skin_weight_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * solve the DNA's pins (body.measurementsLocked, cm); the report (JSON): {ok, converged, worstPct, iterations,
     * evaluations, before, after (cm, every measurement), changed: [{field, key?, before, after}]}
     * @returns {string}
     */
    solve() {
        let deferred1_0;
        let deferred1_1;
        try {
            const ret = wasm.human_solve(this.__wbg_ptr);
            deferred1_0 = ret[0];
            deferred1_1 = ret[1];
            return getStringFromWasm0(ret[0], ret[1]);
        } finally {
            wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * each street bone's map from the body's rest (as the last street bake morphed it) to the street rest: 12 per bone
     * (3 × 4 by rows; x ↦ turn (x − joint) + its street joint, rig.rs street_rest and repose). ADR-0013: the stage
     * carries the expressions, made in the body's rest, onto a posed head through the head's
     * @returns {Float32Array}
     */
    street_from_rest() {
        const ret = wasm.human_street_from_rest(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * 3 per street bone (48: Clay's 18, then the fingers), in the rest, from the last street bake
     * @returns {number}
     */
    street_ptr() {
        const ret = wasm.human_street_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * 4 per vertex (w: handedness)
     * @returns {number}
     */
    tangent_ptr() {
        const ret = wasm.human_tangent_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    target_count() {
        const ret = wasm.human_target_count(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the moves `after - before` of the last pose's skin (render vertices, 3 a vertex) taken back to the rest the
     * poses skin from: each moved vertex's by the inverse of its full skin's blend there (full_skin's 8 bones, the last
     * pose's bones), so that rest moved by them is posed by those bones to `after`. The shoes' press made at a still
     * pose and kept in the rest the GPU skins (gpuSkin.ts FullPalette, the near levels): 0 where nothing moved, and the
     * move as it is where the blend cannot be turned back (a vertex squashed to nothing)
     * @param {Float32Array} before
     * @param {Float32Array} after
     * @returns {Float32Array}
     */
    unskin_moves(before, after) {
        const ptr0 = passArrayF32ToWasm0(before, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(after, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.human_unskin_moves(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v3 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v3;
    }
    /**
     * 2 per vertex
     * @returns {number}
     */
    uv_ptr() {
        const ret = wasm.human_uv_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    vertex_count() {
        const ret = wasm.human_vertex_count(this.__wbg_ptr);
        return ret >>> 0;
    }
}
if (Symbol.dispose) Human.prototype[Symbol.dispose] = Human.prototype.free;

/**
 * fitter.ts overLayer's shape: baseLayerIndices' layer and exposed skin on the base's own triangles (each base vertex
 * its own render vertex), the shape by finish.rs's twin of BaseLayerShape (PoseFinish's layer), made once a Fitter
 */
export class OverLayer {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        OverLayerFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_overlayer_free(ptr, 0);
    }
    /**
     * the body `pos` (3 a base vertex) with the layer's shape on it: `out = pos.slice()`, then BaseLayerShape.apply
     * (pos, vertexNormals(pos, tri, n), out, …) over it
     * @param {Float32Array} pos
     * @returns {Float32Array}
     */
    apply(pos) {
        const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.overlayer_apply(this.__wbg_ptr, ptr0, len0);
        var v2 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v2;
    }
    /**
     * `tri` the base's triangles, `n` its vertices, `field` the layer's field a base vertex, `iso` and `offset` the
     * contract's
     * @param {Uint32Array} tri
     * @param {number} n
     * @param {Float32Array} field
     * @param {number} iso
     * @param {number} offset
     */
    constructor(tri, n, field, iso, offset) {
        const ptr0 = passArray32ToWasm0(tri, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(field, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.overlayer_new(ptr0, len0, n, ptr1, len1, iso, offset);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0];
        OverLayerFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
}
if (Symbol.dispose) OverLayer.prototype[Symbol.dispose] = OverLayer.prototype.free;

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
 * what sink_under gives: the cloth let down (cage positions), and its triangles not drawn (packed, a bit a triangle)
 */
export class SunkCloth {
    static __wrap(ptr) {
        const obj = Object.create(SunkCloth.prototype);
        obj.__wbg_ptr = ptr;
        SunkClothFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        SunkClothFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_sunkcloth_free(ptr, 0);
    }
    /**
     * @returns {Uint32Array}
     */
    covered() {
        const ret = wasm.sunkcloth_covered(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Float32Array}
     */
    pos() {
        const ret = wasm.sunkcloth_pos(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
}
if (Symbol.dispose) SunkCloth.prototype[Symbol.dispose] = SunkCloth.prototype.free;

/**
 * `thin`, for the tools: the corners' source vertices, the new places, each triangle's source
 */
export class ThinnedMesh {
    static __wrap(ptr) {
        const obj = Object.create(ThinnedMesh.prototype);
        obj.__wbg_ptr = ptr;
        ThinnedMeshFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        ThinnedMeshFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_thinnedmesh_free(ptr, 0);
    }
    /**
     * @returns {Uint32Array}
     */
    corner() {
        const ret = wasm.thinnedmesh_corner(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Uint32Array}
     */
    of() {
        const ret = wasm.thinnedmesh_of(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Float32Array}
     */
    pos() {
        const ret = wasm.thinnedmesh_pos(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
}
if (Symbol.dispose) ThinnedMesh.prototype[Symbol.dispose] = ThinnedMesh.prototype.free;

/**
 * A body as the fit sees it (Phase C): the body cage, and the body's signed distance (geom::sdf, built once on hm08
 * and refitted to each bake). `set` takes a bake at rest, in the base's topology.
 */
export class WardrobeBody {
    static __wrap(ptr) {
        const obj = Object.create(WardrobeBody.prototype);
        obj.__wbg_ptr = ptr;
        WardrobeBodyFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        WardrobeBodyFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_wardrobebody_free(ptr, 0);
    }
    /**
     * another body for another person's fit in the same worker (Adam's pool, src/human/pool.ts): the cage, the
     * topology and the distance field as this one holds them, without reading the files and building them again
     * @returns {WardrobeBody}
     */
    fork() {
        const ret = wasm.wardrobebody_fork(this.__wbg_ptr);
        return WardrobeBody.__wrap(ret);
    }
    /**
     * @param {Uint8Array} base_bin
     * @param {Uint8Array} cage_bin
     */
    constructor(base_bin, cage_bin) {
        const ptr0 = passArray8ToWasm0(base_bin, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray8ToWasm0(cage_bin, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.wardrobebody_new(ptr0, len0, ptr1, len1);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0];
        WardrobeBodyFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * a body bake at rest (3 floats a base vertex)
     * @param {Float32Array} pos
     */
    set(pos) {
        const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.wardrobebody_set(this.__wbg_ptr, ptr0, len0);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * the base triangles the masks are over (3 base vertices each), in their order
     * @returns {Uint32Array}
     */
    triangles() {
        const ret = wasm.wardrobebody_triangles(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
}
if (Symbol.dispose) WardrobeBody.prototype[Symbol.dispose] = WardrobeBody.prototype.free;

/**
 * G4: a pair of glasses (§7.11, categories::eyewear), placed by the landmarks
 */
export class WardrobeEyewear {
    static __wrap(ptr) {
        const obj = Object.create(WardrobeEyewear.prototype);
        obj.__wbg_ptr = ptr;
        WardrobeEyewearFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        WardrobeEyewearFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_wardrobeeyewear_free(ptr, 0);
    }
    /**
     * `pos` on the reference head; `part` each vertex's (0 the front, 1 the left temple, 2 the right); `ids` the
     * bridge anchor, the left and right hinges, the left and right temple tips; `reference` the head's landmarks (JSON)
     * @param {Float32Array} pos
     * @param {Uint8Array} part
     * @param {Uint32Array} ids
     * @param {string} reference
     */
    constructor(pos, part, ids, reference) {
        const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray8ToWasm0(part, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray32ToWasm0(ids, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passStringToWasm0(reference, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len3 = WASM_VECTOR_LEN;
        const ret = wasm.wardrobeeyewear_new(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0];
        WardrobeEyewearFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * what the last solve did, as JSON
     * @returns {string}
     */
    report() {
        let deferred1_0;
        let deferred1_1;
        try {
            const ret = wasm.wardrobeeyewear_report(this.__wbg_ptr);
            deferred1_0 = ret[0];
            deferred1_1 = ret[1];
            return getStringFromWasm0(ret[0], ret[1]);
        } finally {
            wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * on a head (`landmarks`, JSON), the front pushed off `body`'s face (as last set) when `clear`; `nose` the nose
     * bridge's delta (3 floats, or empty). The positions
     * @param {WardrobeBody} body
     * @param {string} landmarks
     * @param {boolean} clear
     * @param {Float32Array} nose
     * @returns {Float32Array}
     */
    solve(body, landmarks, clear, nose) {
        _assertClass(body, WardrobeBody);
        const ptr0 = passStringToWasm0(landmarks, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(nose, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.wardrobeeyewear_solve(this.__wbg_ptr, body.__wbg_ptr, ptr0, len0, clear, ptr1, len1);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v3 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v3;
    }
}
if (Symbol.dispose) WardrobeEyewear.prototype[Symbol.dispose] = WardrobeEyewear.prototype.free;

/**
 * A garment level being fitted (Phase C): bound once on its authoring body, then fitted to any body.
 * (The garment, its binding and its skin, made on its reference and the same for everyone, are in Rc: `fork` gives
 * another person the garment without copying them; a rigid group's shape set for a body copies the garment on write,
 * a fork's own then. Adam, 13 Dec 2026)
 */
export class WardrobeGarment {
    static __wrap(ptr) {
        const obj = Object.create(WardrobeGarment.prototype);
        obj.__wbg_ptr = ptr;
        WardrobeGarmentFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        WardrobeGarmentFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_wardrobegarment_free(ptr, 0);
    }
    /**
     * C1–C2 on the authoring body (`body` set to it). `quantise`: keep the binding as HGLD v1 holds it, so every fit
     * after is the game's. What the binding found, as JSON.
     * @param {WardrobeBody} body
     * @param {boolean} quantise
     * @returns {string}
     */
    bind(body, quantise) {
        let deferred1_0;
        let deferred1_1;
        try {
            _assertClass(body, WardrobeBody);
            const ret = wasm.wardrobegarment_bind(this.__wbg_ptr, body.__wbg_ptr, quantise);
            deferred1_0 = ret[0];
            deferred1_1 = ret[1];
            return getStringFromWasm0(ret[0], ret[1]);
        } finally {
            wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * G3: the reposed shoe bent at the balls for its pitches (categories::footwear::break_ball): the street rest the
     * heel pose wants. `landmarks` the street rest's (JSON), `side` each vertex's (wardrobe_sides), `pitch` the left's
     * and the right's (wardrobe_footwear's). The bent street rest
     * @param {string} landmarks
     * @param {Int8Array} side
     * @param {Float32Array} pitch
     * @returns {Float32Array}
     */
    break_ball(landmarks, side, pitch) {
        const ptr0 = passStringToWasm0(landmarks, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray8ToWasm0(side, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF32ToWasm0(pitch, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ret = wasm.wardrobegarment_break_ball(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v4 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v4;
    }
    /**
     * E1: §8's inner and outer cages of the last fit on `body` (`fit_over`'s), cage-topology order: the inner's 3 floats
     * a cage vertex, then the outer's
     * @param {WardrobeBody} body
     * @returns {Float32Array}
     */
    cages(body) {
        _assertClass(body, WardrobeBody);
        const ret = wasm.wardrobegarment_cages(this.__wbg_ptr, body.__wbg_ptr);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {number}
     */
    corrective_count() {
        const ret = wasm.wardrobegarment_corrective_count(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} k
     * @returns {Float32Array}
     */
    corrective_deltas(k) {
        const ret = wasm.wardrobegarment_corrective_deltas(this.__wbg_ptr, k);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * J2: key `k`'s corrective on the current body (repose's) as a sparse morph target: the cloth vertices it moves, and
     * their deltas (3 a vertex) in the street rest. Its weight is the body's own key's (Human::pose_keys), mirrored
     * @param {number} k
     * @returns {Uint32Array}
     */
    corrective_ids(k) {
        const ret = wasm.wardrobegarment_corrective_ids(this.__wbg_ptr, k);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the correctives' sizes on the current body (vertices a key), as JSON
     * @returns {string}
     */
    corrective_sizes() {
        let deferred1_0;
        let deferred1_1;
        try {
            const ret = wasm.wardrobegarment_corrective_sizes(this.__wbg_ptr);
            deferred1_0 = ret[0];
            deferred1_1 = ret[1];
            return getStringFromWasm0(ret[0], ret[1]);
        } finally {
            wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * the cage vertices the garment covers (1 a covered one), from its binding: the same on every body
     * @param {WardrobeBody} body
     * @returns {Uint8Array}
     */
    cover(body) {
        _assertClass(body, WardrobeBody);
        const ret = wasm.wardrobegarment_cover(this.__wbg_ptr, body.__wbg_ptr);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * signed distances per vertex of `pos` (a pose of the garment) to the skin of `body` as last set: `mask` 0 the
     * vertex's own region and those linked to it (the fit's and the report's), 1 its own region only, 2 every region
     * @param {WardrobeBody} body
     * @param {Float32Array} pos
     * @param {number} mask
     * @returns {Float32Array}
     */
    distances_at(body, pos, mask) {
        _assertClass(body, WardrobeBody);
        const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.wardrobegarment_distances_at(this.__wbg_ptr, body.__wbg_ptr, ptr0, len0, mask);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v2 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v2;
    }
    /**
     * the last fit's signed distance per vertex to the skin of its own regions (+∞ beyond reach): the penetration
     * dots' data (I2)
     * @param {WardrobeBody} body
     * @returns {Float32Array}
     */
    distances(body) {
        _assertClass(body, WardrobeBody);
        const ret = wasm.wardrobegarment_distances(this.__wbg_ptr, body.__wbg_ptr);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the keys' own correctives that best give every recorded drape: for each vertex, the shapes S minimising
     * Σ_poses |Σ_k a_k S_k − D|² + ridge Σ_k |S_k|² (the poses' activations the same for every vertex, so one solve),
     * added to the garment's own and the record cleared. Returns how many keys were given a shape
     * @param {number} ridge
     * @param {number} smooth
     * @returns {number}
     */
    drape_fit(ridge, smooth) {
        const ret = wasm.wardrobegarment_drape_fit(this.__wbg_ptr, ridge, smooth);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return ret[0] >>> 0;
    }
    /**
     * the run under way (the check's and the look's): the skinned cloth it was last carried with, then the draped
     * @returns {Float32Array}
     */
    drape_preview() {
        const ret = wasm.wardrobegarment_drape_preview(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the run's drape recorded for the fit, in the pose the last drape_step was in: the drape less the skinned cloth,
     * carried back to the street rest by each vertex's inverse blended turn, with the activations of the keys the pose
     * drives. Returns how many vertices the drape moved more than a millimetre
     * @param {Human} human
     * @param {number} which
     * @returns {number}
     */
    drape_record(human, which) {
        _assertClass(human, Human);
        const ret = wasm.wardrobegarment_drape_record(this.__wbg_ptr, human.__wbg_ptr, which);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return ret[0] >>> 0;
    }
    /**
     * Bespoke D6 (ADR-0034), at tool time: one step of a hang's drape, in the pose `body` and `human` were last given,
     * on the reposed garment skinned as the check poses it (`which` 0 or 1, with its correctives). `first` begins the
     * run at the skinned cloth (the rest's, at the start of a sweep); otherwise the run is carried to it (drape.rs
     * Drape::step: the cloth rides the skinning) and `frames` frames solved against the posed body. Its support (the
     * vertices the hang's rule leaves the body's weights) is pinned where the skinning puts it
     * @param {WardrobeBody} body
     * @param {Human} human
     * @param {number} which
     * @param {boolean} first
     * @param {number} frames
     */
    drape_step(body, human, which, first, frames) {
        _assertClass(body, WardrobeBody);
        _assertClass(human, Human);
        const ret = wasm.wardrobegarment_drape_step(this.__wbg_ptr, body.__wbg_ptr, human.__wbg_ptr, which, first, frames);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * the triangles drawn (3 indices each): all but a tucked top's hidden ones
     * @returns {Uint32Array}
     */
    drawn() {
        const ret = wasm.wardrobegarment_drawn(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * C3–C5 on `body`, with the push-out when `resolve`: the fitted positions
     * @param {WardrobeBody} body
     * @param {boolean} resolve
     * @returns {Float32Array}
     */
    fit(body, resolve) {
        _assertClass(body, WardrobeBody);
        const ret = wasm.wardrobegarment_fit(this.__wbg_ptr, body.__wbg_ptr, resolve);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * E2: fitted over what `stack` holds (the garments put on before it, on this body), then put on the stack. A
     * garment first on is fitted as `fit` fits it. The fitted positions
     * @param {WardrobeBody} body
     * @param {WardrobeStack} stack
     * @param {boolean} resolve
     * @returns {Float32Array}
     */
    fit_over(body, stack, resolve) {
        _assertClass(body, WardrobeBody);
        _assertClass(stack, WardrobeStack);
        const ret = wasm.wardrobegarment_fit_over(this.__wbg_ptr, body.__wbg_ptr, stack.__wbg_ptr, resolve);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * fit_over without putting it on the stack: the runtime puts it on with its ring edits (put_on), so the layers
     * above fit over the cloth as edited (the K4 review: a tee's hem widened went through the jacket over it)
     * @param {WardrobeBody} body
     * @param {WardrobeStack} stack
     * @param {boolean} resolve
     * @returns {Float32Array}
     */
    fit_under(body, stack, resolve) {
        _assertClass(body, WardrobeBody);
        _assertClass(stack, WardrobeStack);
        const ret = wasm.wardrobegarment_fit_under(this.__wbg_ptr, body.__wbg_ptr, stack.__wbg_ptr, resolve);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the garment for another person in the same worker (Adam's pool, 13 Dec 2026): what it is and what was made on
     * its reference (the garment, its binding and its skin) shared, not copied; everything a fit makes on a body its
     * own from here. A fork of a garment made ready is that garment made ready again, to the bit
     * @returns {WardrobeGarment}
     */
    fork() {
        const ret = wasm.wardrobegarment_fork(this.__wbg_ptr);
        return WardrobeGarment.__wrap(ret);
    }
    /**
     * @returns {boolean}
     */
    has_render() {
        const ret = wasm.wardrobegarment_has_render(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * F1–F2 (§7.8, ADR-0021): the body's skin this garment hides, made on `body` as last set with the garment at
     * `pos` (at import: its band's reference body and the garment's rest, W7; the check also makes it on other bodies
     * to compare). `loops`: its opening loops' vertices one loop after another, `lengths` each loop's count. The base
     * vertices covered, packed (32 a word, the lowest bit first); hide_triangles and hide_report after
     * @param {WardrobeBody} body
     * @param {Float32Array} pos
     * @param {Uint32Array} loops
     * @param {Uint32Array} lengths
     * @returns {Uint32Array}
     */
    hide(body, pos, loops, lengths) {
        _assertClass(body, WardrobeBody);
        const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(loops, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray32ToWasm0(lengths, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ret = wasm.wardrobegarment_hide(this.__wbg_ptr, body.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v4 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v4;
    }
    /**
     * what the last `hide` did, as JSON
     * @returns {string}
     */
    hide_report() {
        let deferred1_0;
        let deferred1_1;
        try {
            const ret = wasm.wardrobegarment_hide_report(this.__wbg_ptr);
            deferred1_0 = ret[0];
            deferred1_1 = ret[1];
            return getStringFromWasm0(ret[0], ret[1]);
        } finally {
            wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * the base triangles the last `hide` hides, packed (HGLD's bodyHideMask at the editor level)
     * @returns {Uint32Array}
     */
    hide_triangles() {
        const ret = wasm.wardrobegarment_hide_triangles(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * J6: `hide` for the street's packed people (ADR-0026), seen from metres off and walking, not up close in the
     * editor: the cloth met `extra` farther than the template's hideDistance, and the slit's views within `slit_deg`
     * of the skin's normal (the editor's 80°: skin within 5.7 gaps of an opening drawn). Skin left drawn under cloth
     * shows through it as the street's people walk without correctives; skin hidden by a slit shows the cloth's
     * inside, a shadow at the street's distances
     * @param {WardrobeBody} body
     * @param {Float32Array} pos
     * @param {Uint32Array} loops
     * @param {Uint32Array} lengths
     * @param {number} extra
     * @param {number} slit_deg
     * @returns {Uint32Array}
     */
    hide_tuned(body, pos, loops, lengths, extra, slit_deg) {
        _assertClass(body, WardrobeBody);
        const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(loops, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray32ToWasm0(lengths, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ret = wasm.wardrobegarment_hide_tuned(this.__wbg_ptr, body.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, extra, slit_deg);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v4 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v4;
    }
    /**
     * E2 in the street rest: after `repose`, the garment pushed clear of what `stack` holds there (`body` set to the
     * street rest), and put on it; the poses start from it. The street-rest positions
     * @param {WardrobeBody} body
     * @param {WardrobeStack} stack
     * @returns {Float32Array}
     */
    layer_street(body, stack) {
        _assertClass(body, WardrobeBody);
        _assertClass(stack, WardrobeStack);
        const ret = wasm.wardrobegarment_layer_street(this.__wbg_ptr, body.__wbg_ptr, stack.__wbg_ptr);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * what the street never reads let go (the pooled worker's, once the garment is made ready; Adam, 13 Dec 2026): the
     * transfer's dense weights (skin_dense, the checks'), level 1 (the close level at 4: J2's skinned meshes and the
     * drape's record, the tools') and level 4 (the check's comparison; kept for a garment whose repose fades by it,
     * correctives 4). The levels the street poses with (0, 2) and reposes with (3) stay as they are
     */
    lean() {
        wasm.wardrobegarment_lean(this.__wbg_ptr);
    }
    /**
     * @returns {number}
     */
    leg_held() {
        const ret = wasm.wardrobegarment_leg_held(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the hang's holds off the legs on the current body (skin::hold: repose's), and how many vertices the last pose
     * moved by them
     * @returns {number}
     */
    leg_holds() {
        const ret = wasm.wardrobegarment_leg_holds(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the cage lift the last `fit_over` used (a float a cage vertex)
     * @returns {Float32Array}
     */
    lifted() {
        const ret = wasm.wardrobegarment_lifted(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * this garment's lining at `pos` on `body`, packed, a bit a triangle: settle::lining
     * @param {WardrobeBody} body
     * @param {Float32Array} pos
     * @param {number} band
     * @param {Uint32Array} loops
     * @returns {Uint32Array}
     */
    lining(body, pos, band, loops) {
        _assertClass(body, WardrobeBody);
        const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(loops, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.wardrobegarment_lining(this.__wbg_ptr, body.__wbg_ptr, ptr0, len0, band, ptr1, len1);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v3 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v3;
    }
    /**
     * `lining` of the garment at rest, on the reference body it was made on
     * @param {WardrobeBody} body
     * @param {number} band
     * @param {Uint32Array} loops
     * @returns {Uint32Array}
     */
    lining_rest(body, band, loops) {
        _assertClass(body, WardrobeBody);
        const ptr0 = passArray32ToWasm0(loops, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.wardrobegarment_lining_rest(this.__wbg_ptr, body.__wbg_ptr, band, ptr0, len0);
        var v2 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v2;
    }
    /**
     * H4–H5 (ADR-0024): this level as HGLD v1 bytes, from its binding (`bind`, quantised), its skin (`transfer_skin`),
     * its correctives (`repose` on the authoring body) and what the importer measured on it. The render vertices split
     * the cloth's at UV seams: `split` is each render vertex's cloth vertex, `uvs` 2 a render vertex, `indices` the
     * render triangles. A render vertex takes its cloth vertex's position, normal, binding, skin and group, so the
     * vertices at one rest position are one cloth vertex again when the level is read (the fit runs on the cloth).
     * `which` the skin's level (0 the full rig at 8, 1 at 4, 2 the street's 18 at 4; the correctives go with 0 and 1),
     * `level` the garment level's index, `cages` the inner then the outer cage (`cages`), `hide` the body hide mask at
     * the matching body level over `body_triangles`, `rigid_groups` the manifest's count
     * @param {WardrobeBody} body
     * @param {number} level
     * @param {number} which
     * @param {Uint32Array} split
     * @param {Float32Array} uvs
     * @param {Uint32Array} indices
     * @param {Float32Array} cages
     * @param {Uint32Array} hide
     * @param {number} body_triangles
     * @param {number} rigid_groups
     * @returns {Uint8Array}
     */
    lod(body, level, which, split, uvs, indices, cages, hide, body_triangles, rigid_groups) {
        _assertClass(body, WardrobeBody);
        const ptr0 = passArray32ToWasm0(split, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(uvs, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray32ToWasm0(indices, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArrayF32ToWasm0(cages, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ptr4 = passArray32ToWasm0(hide, wasm.__wbindgen_malloc);
        const len4 = WASM_VECTOR_LEN;
        const ret = wasm.wardrobegarment_lod(this.__wbg_ptr, body.__wbg_ptr, level, which, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, body_triangles, rigid_groups);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v6 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v6;
    }
    /**
     * `pos` the rest positions, `indices` 3 a triangle, `group` each vertex's rigid group (0 none), `scaled` the
     * rigidScaled groups' ids, `pinned` the opening loops' vertices; `category` and `template` by their registry names
     * @param {Float32Array} pos
     * @param {Uint32Array} indices
     * @param {Uint8Array} group
     * @param {Uint8Array} scaled
     * @param {Uint32Array} pinned
     * @param {string} category
     * @param {string} template
     */
    constructor(pos, indices, group, scaled, pinned, category, template) {
        const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(indices, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray8ToWasm0(group, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArray8ToWasm0(scaled, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ptr4 = passArray32ToWasm0(pinned, wasm.__wbindgen_malloc);
        const len4 = WASM_VECTOR_LEN;
        const ptr5 = passStringToWasm0(category, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len5 = WASM_VECTOR_LEN;
        const ptr6 = passStringToWasm0(template, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len6 = WASM_VECTOR_LEN;
        const ret = wasm.wardrobegarment_new(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, ptr5, len5, ptr6, len6);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0];
        WardrobeGarmentFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * ADR-0030: the garment's own correctives (one a body key; set_own_correctives' or own_push's), as sparse shapes
     * @returns {number}
     */
    own_corrective_count() {
        const ret = wasm.wardrobegarment_own_corrective_count(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} k
     * @returns {Float32Array}
     */
    own_corrective_deltas(k) {
        const ret = wasm.wardrobegarment_own_corrective_deltas(this.__wbg_ptr, k);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {number} k
     * @returns {Uint32Array}
     */
    own_corrective_ids(k) {
        const ret = wasm.wardrobegarment_own_corrective_ids(this.__wbg_ptr, k);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * ADR-0030, at tool time: the garment pushed off the body in the pose `body` and `human` were last given (a key's
     * pose, wardrobe_key_turns', or any other the tool samples), on the reposed garment. Posed as the check poses it
     * (the full rig, `which` 0 at 8 influences or 1 at 4, with its correctives), each vertex the check calls inside
     * (contact::classify's OWN or LINKED_CLEAR) is moved out along its skin's normal to `margin` (m) over it; each move
     * spreads to the cloth around within `reach`, or three times its own length when that is more (m along its edges,
     * fading as (1 - d/reach)², the largest that reaches a vertex kept) and is carried back to the street rest by the
     * inverse of the vertex's blended turn. The move is shared among the keys the pose drives, a_k / Σ a² of it to key
     * k's own corrective (the least change that gives the whole move at this pose, Σ a_k δ_k = δ); a pose that drives
     * none is left. A hang (Bespoke D6, ADR-0034) passes `lift` (m, 0 for every other garment): cloth inside a limb's
     * side or underside (its skin's normal under LIFT_NORMAL_Y up) is lifted straight up over it instead, when that
     * clears it within `lift` and within LIFT_PER_MOVE times the move out along the normal: a calf raised behind lifts
     * the hem over it, where moved out sideways the hem wrapped the ankle and the foot came through the cloth. Returns
     * how many vertices it found inside
     * @param {WardrobeBody} body
     * @param {Human} human
     * @param {number} which
     * @param {number} margin
     * @param {number} reach
     * @param {number} lift
     * @returns {number}
     */
    own_push(body, human, which, margin, reach, lift) {
        _assertClass(body, WardrobeBody);
        _assertClass(human, Human);
        const ret = wasm.wardrobegarment_own_push(this.__wbg_ptr, body.__wbg_ptr, human.__wbg_ptr, which, margin, reach, lift);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return ret[0] >>> 0;
    }
    /**
     * Bespoke D6 (ADR-0034): a hang's own correctives smoothed over about `radius` of the cloth (m), each key's moves
     * by drape_fit's Jacobi passes, the cloth at the support (a hang share under a half) kept as it is and moves under
     * `floor` (m) dropped. Many poses' pushes into one key are crumpled cloth at each pose between them; the push that
     * follows clears what the smoothing leaves inside. Returns the passes
     * @param {number} radius
     * @param {number} floor
     * @returns {number}
     */
    own_smooth(radius, floor) {
        const ret = wasm.wardrobegarment_own_smooth(this.__wbg_ptr, radius, floor);
        return ret >>> 0;
    }
    /**
     * how many of its own correctives the last set_own_correctives limited (skin::hold limit), and the steepest edge
     * of them as they are now (the check's: a move apart over its edge's length)
     * @returns {number}
     */
    own_steeped() {
        const ret = wasm.wardrobegarment_own_steeped(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    own_steepest() {
        const ret = wasm.wardrobegarment_own_steepest(this.__wbg_ptr);
        return ret;
    }
    /**
     * each vertex of `pos` (a pose of the garment) against `body` as last set (the body in the same pose):
     * skin::contact's classes, 0 clear, 1 inside its own region's skin, 2 inside a linked region's (1 and 2:
     * penetration), 3 inside where the body touches itself under the cloth, 4 inside an unlinked region's (3 and 4:
     * contact); after transfer_skin
     * @param {WardrobeBody} body
     * @param {Float32Array} pos
     * @returns {Uint8Array}
     */
    penetration_at(body, pos) {
        _assertClass(body, WardrobeBody);
        const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.wardrobegarment_penetration_at(this.__wbg_ptr, body.__wbg_ptr, ptr0, len0);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v2 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v2;
    }
    /**
     * the garment posed as the body was by its last `pose` (`street`: the same 18 matrices): `which` 0 the full rig
     * at 8 influences, 1 at 4, 4 at 8 by the body's own weights unmasked (with `correct`, the correctives first, at
     * the body's keys' weights), 2 the street's 18
     * @param {Human} human
     * @param {Float32Array} street
     * @param {number} which
     * @param {boolean} correct
     * @returns {Float32Array}
     */
    pose(human, street, which, correct) {
        _assertClass(human, Human);
        const ptr0 = passArrayF32ToWasm0(street, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.wardrobegarment_pose(this.__wbg_ptr, human.__wbg_ptr, ptr0, len0, which, correct);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v2 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v2;
    }
    /**
     * Fitter.pose's work for this garment in one call (Adam at scale, 13 Dec 2026): `pose`, then cloth.ts toRender of
     * it and of its vertexNormals, bit for bit; read with render_positions and render_normals
     * @param {Human} human
     * @param {Float32Array} street
     * @param {number} which
     * @param {boolean} correct
     */
    pose_render(human, street, which, correct) {
        _assertClass(human, Human);
        const ptr0 = passArrayF32ToWasm0(street, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.wardrobegarment_pose_render(this.__wbg_ptr, human.__wbg_ptr, ptr0, len0, which, correct);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * what the last push-out (fit_over's or layer_street's) did, as JSON: the vertices it moved, the most (m)
     * @returns {string}
     */
    pushed() {
        let deferred1_0;
        let deferred1_1;
        try {
            const ret = wasm.wardrobegarment_pushed(this.__wbg_ptr);
            deferred1_0 = ret[0];
            deferred1_1 = ret[1];
            return getStringFromWasm0(ret[0], ret[1]);
        } finally {
            wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * J1's cache: `pos`, this garment's fit_over on this body over the same garments below (kept from an earlier fit),
     * put on `stack` as fit_over leaves it, without fitting again: the layers above a changed one re-fit over it, and
     * those below are only put back. The tuck (set_tucked) must be as it was for that fit
     * @param {WardrobeBody} body
     * @param {WardrobeStack} stack
     * @param {Float32Array} pos
     */
    put_on(body, stack, pos) {
        _assertClass(body, WardrobeBody);
        _assertClass(stack, WardrobeStack);
        const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.wardrobegarment_put_on(this.__wbg_ptr, body.__wbg_ptr, stack.__wbg_ptr, ptr0, len0);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * each vertex's region (body::REGIONS) as the binding chose it
     * @returns {Uint8Array}
     */
    regions() {
        const ret = wasm.wardrobegarment_regions(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * the last pose_render's render normals
     * @returns {Float32Array}
     */
    render_normals() {
        const ret = wasm.wardrobegarment_render_normals(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the last pose_render's render positions (3 a render vertex)
     * @returns {Float32Array}
     */
    render_positions() {
        const ret = wasm.wardrobegarment_render_positions(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the last pose_render's bounding sphere, as three.js's computeBoundingSphere makes it: centre x, y, z, radius
     * @returns {Float64Array}
     */
    render_sphere() {
        const ret = wasm.wardrobegarment_render_sphere(this.__wbg_ptr);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * the last pose_render's squeeze for its wrinkles (wrinkleField.ts) against the fit's `rest`, 3 a render vertex
     * @param {WrinkleRest} rest
     * @returns {Float32Array}
     */
    render_wrinkle(rest) {
        _assertClass(rest, WrinkleRest);
        const ret = wasm.wardrobegarment_render_wrinkle(this.__wbg_ptr, rest.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * C6, the last fit's report as JSON
     * @param {WardrobeBody} body
     * @returns {string}
     */
    report(body) {
        let deferred2_0;
        let deferred2_1;
        try {
            _assertClass(body, WardrobeBody);
            const ret = wasm.wardrobegarment_report(this.__wbg_ptr, body.__wbg_ptr);
            var ptr1 = ret[0];
            var len1 = ret[1];
            if (ret[3]) {
                ptr1 = 0; len1 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred2_0 = ptr1;
            deferred2_1 = len1;
            return getStringFromWasm0(ptr1, len1);
        } finally {
            wasm.__wbindgen_free(deferred2_0, deferred2_1, 1);
        }
    }
    /**
     * the garment fitted to a body (`fitted`, in the body's rest as baked) into the street rest, by the body's own
     * weights under it (the repose's level, ADR-0020) and the body's own map (Human::street_from_rest, after
     * bake_street); with the body's correctives (prepare_pose), the garment's own through its binding (§7.7). The
     * garment in the street rest
     * @param {WardrobeBody} body
     * @param {Human} human
     * @param {Float32Array} fitted
     * @returns {Float32Array}
     */
    repose(body, human, fitted) {
        _assertClass(body, WardrobeBody);
        _assertClass(human, Human);
        const ptr0 = passArrayF32ToWasm0(fitted, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.wardrobegarment_repose(this.__wbg_ptr, body.__wbg_ptr, human.__wbg_ptr, ptr0, len0);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v2 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v2;
    }
    /**
     * §7.9's rigidity of `pos` (the largest RMS of a rigid group off its shaped rest's Kabsch fit), in metres
     * @param {Float32Array} pos
     * @returns {number}
     */
    rigidity_at(pos) {
        const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.wardrobegarment_rigidity_at(this.__wbg_ptr, ptr0, len0);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return ret[0];
    }
    /**
     * G3: the rigid groups the push-out leaves where the binding puts them (the category's `anchored`: a shoe's sole
     * and heel blocks), the cloth within fit::HOLD of them spared the push in part; the others not
     * @param {Uint8Array} groups
     */
    set_anchored(groups) {
        const ptr0 = passArray8ToWasm0(groups, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.wardrobegarment_set_anchored(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * how `repose` makes the correctives: 1 the body's through the binding's cage anchors (§7.7's formula as written,
     * the default: ADR-0020), 2 the body's through each vertex's closest skin point, 0 the garment's own by the body's
     * rule at the keys' strength, 3 at full strength (Poser::shapes_of): the check's comparisons; 4 the body's through
     * the binding faded to the garment's own by the body's rule where the garment's weights part from the body's at a
     * key (ADR-0030: a made garment's)
     * @param {number} how
     */
    set_correctives(how) {
        wasm.wardrobegarment_set_correctives(this.__wbg_ptr, how);
    }
    /**
     * the two-scale detail's strength for the next bind (§7.3, the fit template's `detail`): a street level made by
     * Kobina's remesh (tools/human/wardrobe/remesh_levels.mjs; Adam at scale, items 3 and 4, 14 Dec 2026) is bound
     * at 0, its cloth itself to the cage. The detail is the cloth's folds over its smoothed self, and a level of a few
     * hundred triangles has no folds: smoothed at the close level's ten steps its broad triangles shrank by 4 cm at
     * the median and up to 18 at the far level (the levels cut before the remesh: 9 and 27), and that gap, turned
     * with the fitted surface's frames on another body, threw a point of a zip jacket's back hem 16 cm out
     * @param {number} k
     */
    set_detail(k) {
        wasm.wardrobegarment_set_detail(this.__wbg_ptr, k);
    }
    /**
     * the template's detail strength (§7.3), before `bind`: 0 binds the garment itself, the shrink-wrap §7.3 fixes (the
     * check's comparison)
     * @param {number} k
     */
    set_detail_strength(k) {
        wasm.wardrobegarment_set_detail_strength(this.__wbg_ptr, k);
    }
    /**
     * Bespoke D6: a hang's slit for the next transfer_skin (`at` 0 none, 1 left, 2 right, 3 front, 4 back; `top` its
     * top's height on the reference)
     * @param {number} at
     * @param {number} top
     */
    set_hang_slit(at, top) {
        wasm.wardrobegarment_set_hang_slit(this.__wbg_ptr, at, top);
    }
    /**
     * the garment level this is (the fitter's, as it makes it ready: 0 the editor's .. 4 far). The stack's fit over the
     * coarse levels (CLEARANCE) runs from the near level down: the editor and close levels' cloth is fine enough for
     * the push-outs alone, and at the editor's the two would cost an outfit of four 126 ms, not 38
     * @param {number} level
     */
    set_level(level) {
        wasm.wardrobegarment_set_level(this.__wbg_ptr, level);
    }
    /**
     * G1–G2: the opening loops by name, as JSON [{"name": ..., "loop": [vertex ids]}, ...] (the manifest's, or what
     * `wardrobe_openings` matched); the waistband's band is taken from its opening
     * @param {string} json
     */
    set_openings(json) {
        const ptr0 = passStringToWasm0(json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.wardrobegarment_set_openings(this.__wbg_ptr, ptr0, len0);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * ADR-0030: the garment's own correctives, a pack's (its level's flagged ones, in cloth vertices) or the tool's:
     * `keys` each shape's body key (the flag allowed), `counts` its vertices, `ids` and `deltas` (3 a vertex, in the
     * street rest) one shape after another; a vertex twice in a shape (a pack's render copies) kept once. They replace
     * any before, are kept across bodies, and repose adds them to the body's carried across
     * @param {Uint32Array} keys
     * @param {Uint32Array} counts
     * @param {Uint32Array} ids
     * @param {Float32Array} deltas
     */
    set_own_correctives(keys, counts, ids, deltas) {
        const ptr0 = passArray32ToWasm0(keys, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(counts, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray32ToWasm0(ids, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArrayF32ToWasm0(deltas, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ret = wasm.wardrobegarment_set_own_correctives(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * the render map (cloth.ts Cloth.of: each render vertex's cloth vertex) and the cloth's triangles (Cloth.tri), for
     * pose_render: set once a garment level (its forks made after share it)
     * @param {Uint32Array} of
     * @param {Uint32Array} tri
     */
    set_render(of, tri) {
        const ptr0 = passArray32ToWasm0(of, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(tri, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        wasm.wardrobegarment_set_render(this.__wbg_ptr, ptr0, len0, ptr1, len1);
    }
    /**
     * G3–G5: a rigid group's shape on the body the next fit is for: `kind` 0 as authored, 1 scaled by `s` about its
     * centroid, 2 scaled by `s` along the unit axis (x, y, z) only
     * @param {number} group
     * @param {number} kind
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} s
     */
    set_shape(group, kind, x, y, z, s) {
        const ret = wasm.wardrobegarment_set_shape(this.__wbg_ptr, group, kind, x, y, z, s);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * G3: a shoe's toe stiffness for the next transfer_skin (0 free, 1 locked: the toe bones' weight moved onto the foot)
     * @param {number} k
     */
    set_toe_stiffness(k) {
        wasm.wardrobegarment_set_toe_stiffness(this.__wbg_ptr, k);
    }
    /**
     * E3: worn tucked, these triangles (tucked_under's) are hidden and left off the stack, so the bottom fits over the
     * rest; empty, untucked
     * @param {Uint32Array} hidden
     */
    set_tucked(hidden) {
        const ptr0 = passArray32ToWasm0(hidden, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.wardrobegarment_set_tucked(this.__wbg_ptr, ptr0, len0);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * The one-time drape (settle.rs; Kobina, 20 Dec 2026: "ahead of time drape. one only"): `pos`, this garment as
     * fitted over `stack` on `body`, given `room` (m) off what carries it, let fall by `fall` (0 as fitted, 1 all the
     * way) with a cloth of softness `soft` (0 a canvas, 1 a fine jersey) for `frames` frames, and pushed clear again of
     * the skin and of what it is worn over. The same numbers give the same cloth, so an outfit keeps the numbers alone
     * @param {WardrobeBody} body
     * @param {WardrobeStack} stack
     * @param {Float32Array} pos
     * @param {number} fall
     * @param {number} room
     * @param {number} soft
     * @param {number} frames
     * @returns {Float32Array}
     */
    settle(body, stack, pos, fall, room, soft, frames) {
        _assertClass(body, WardrobeBody);
        _assertClass(stack, WardrobeStack);
        const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.wardrobegarment_settle(this.__wbg_ptr, body.__wbg_ptr, stack.__wbg_ptr, ptr0, len0, fall, room, soft, frames);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v2 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v2;
    }
    /**
     * G5: the brim (rigid group `group`) scaled by the head: the crown's rim loop `rim` fitted (`fitted`, a fit with
     * the brim as authored) over at rest, clamped to headScale. Sets the shape for the next fit; the scale
     * @param {number} group
     * @param {Uint32Array} rim
     * @param {Float32Array} fitted
     * @returns {number}
     */
    shape_brim(group, rim, fitted) {
        const ptr0 = passArray32ToWasm0(rim, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(fitted, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.wardrobegarment_shape_brim(this.__wbg_ptr, group, ptr0, len0, ptr1, len1);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return ret[0];
    }
    /**
     * G3 (a shoe worn as one shell, its whole a rigid group `group`, side +1 left / −1 right): shaped for a foot along
     * its length as a sole is (footwear::sole_shape), across it by `across` and upright by `up` (the target foot's
     * width and height at the ball over the reference's, measured by the caller on the bodies), so a wider or higher
     * foot isn't through it; the height from the shell's sole (fit::rigid::Shape::Frame).
     * [axis x, y, z, along, across, up, ease, L_r, L_t]
     * @param {number} group
     * @param {number} side
     * @param {string} reference
     * @param {string} target
     * @param {number} across
     * @param {number} up
     * @returns {Float32Array}
     */
    shape_shell(group, side, reference, target, across, up) {
        const ptr0 = passStringToWasm0(reference, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(target, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.wardrobegarment_shape_shell(this.__wbg_ptr, group, side, ptr0, len0, ptr1, len1, across, up);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v3 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v3;
    }
    /**
     * G3: the sole (rigid group `group`, on side +1 left / −1 right) shaped for a foot: scaled along the reference
     * foot's length by (L_t + e) / (L_r + e) (footwear::sole_shape). `reference` and `target`: the landmarks as JSON.
     * [axis x, y, z, scale, ease, L_r, L_t]
     * @param {number} group
     * @param {number} side
     * @param {string} reference
     * @param {string} target
     * @returns {Float32Array}
     */
    shape_sole(group, side, reference, target) {
        const ptr0 = passStringToWasm0(reference, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(target, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.wardrobegarment_shape_sole(this.__wbg_ptr, group, side, ptr0, len0, ptr1, len1);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v3 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v3;
    }
    /**
     * the inner face's vertices bound to the outer face on the current body (skin::shell: repose's), and how many the
     * last pose placed
     * @returns {number}
     */
    shell_bound() {
        const ret = wasm.wardrobegarment_shell_bound(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    shell_placed() {
        const ret = wasm.wardrobegarment_shell_placed(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * this garment's cloth at `pos` let down where `over` (at `over_pos`) covers it, and its triangles covered to `keep`
     * metres from what shows: settle::sink
     * @param {WardrobeBody} body
     * @param {Float32Array} pos
     * @param {WardrobeGarment} over
     * @param {Float32Array} over_pos
     * @param {number} keep
     * @returns {SunkCloth}
     */
    sink_under(body, pos, over, over_pos, keep) {
        _assertClass(body, WardrobeBody);
        const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        _assertClass(over, WardrobeGarment);
        const ptr1 = passArrayF32ToWasm0(over_pos, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.wardrobegarment_sink_under(this.__wbg_ptr, body.__wbg_ptr, ptr0, len0, over.__wbg_ptr, ptr1, len1, keep);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return SunkCloth.__wrap(ret[0]);
    }
    /**
     * a level's weights (0 full at 8, 1 full at 4, 2 street at 4, 3 the repose's): bones (full-rig ids for 0–1,
     * street ids for 2–3), `influences` a vertex, heaviest first
     * @param {number} which
     * @returns {Uint16Array}
     */
    skin_bones(which) {
        const ret = wasm.wardrobegarment_skin_bones(this.__wbg_ptr, which);
        var v1 = getArrayU16FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 2, 2);
        return v1;
    }
    /**
     * the transfer's own weights before any cut: the bones that appear (full-rig ids), then a row a vertex
     * @returns {Uint16Array}
     */
    skin_dense_bones() {
        const ret = wasm.wardrobegarment_skin_dense_bones(this.__wbg_ptr);
        var v1 = getArrayU16FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 2, 2);
        return v1;
    }
    /**
     * @returns {Float32Array}
     */
    skin_dense() {
        const ret = wasm.wardrobegarment_skin_dense(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {number} which
     * @returns {number}
     */
    skin_influences(which) {
        const ret = wasm.wardrobegarment_skin_influences(this.__wbg_ptr, which);
        return ret >>> 0;
    }
    /**
     * what the last transfer did (D5's report), as JSON: stage 1's copies, stage 2's unknowns and its solve, the
     * masks' largest removal, the refills, the rigid groups, and the largest share each level's cut lost
     * @returns {string}
     */
    skin_report() {
        let deferred1_0;
        let deferred1_1;
        try {
            const ret = wasm.wardrobegarment_skin_report(this.__wbg_ptr);
            deferred1_0 = ret[0];
            deferred1_1 = ret[1];
            return getStringFromWasm0(ret[0], ret[1]);
        } finally {
            wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * @param {number} which
     * @returns {Float32Array}
     */
    skin_weights(which) {
        const ret = wasm.wardrobegarment_skin_weights(this.__wbg_ptr, which);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the smooth surface S at rest (C2), for pictures
     * @returns {Float32Array}
     */
    smooth() {
        const ret = wasm.wardrobegarment_smooth(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the fit's own strain per triangle of `pos` (a pose of the garment) against `body` as last set (the body in the
     * same pose): what the cloth adds over its cage's own change from the binding's body, as `strains(body, true)`
     * reads it for the fit (Bespoke Phase 5's check: a tight dress's stride under §14's strain gate)
     * @param {WardrobeBody} body
     * @param {Float32Array} pos
     * @returns {Float32Array}
     */
    strains_at(body, pos) {
        _assertClass(body, WardrobeBody);
        const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.wardrobegarment_strains_at(this.__wbg_ptr, body.__wbg_ptr, ptr0, len0);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v2 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v2;
    }
    /**
     * the last fit's strain per triangle, the fit's own (`own`, what the gate reads) or §7.9's as written: the
     * strain heat-map's data (I2) and the check's pictures
     * @param {WardrobeBody} body
     * @param {boolean} own
     * @returns {Float32Array}
     */
    strains(body, own) {
        _assertClass(body, WardrobeBody);
        const ret = wasm.wardrobegarment_strains(this.__wbg_ptr, body.__wbg_ptr, own);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * J2: the garment in the street rest on the current body (repose's), what a skinned mesh's rest is
     * @returns {Float32Array}
     */
    street_rest() {
        const ret = wasm.wardrobegarment_street_rest(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * D1–D3 (§7.6) on the authoring body (`body` set to it, the garment bound on it): the full rig's weights, cut to
     * 8 and to 4, and reduced to the street's bones. `landmarks`: the authoring body's, as JSON {name: [x, y, z]} (the
     * sleeves' shoulder rule). What the transfer did, as JSON
     * @param {WardrobeBody} body
     * @param {WardrobeRig} rig
     * @param {string} landmarks
     * @returns {string}
     */
    transfer_skin(body, rig, landmarks) {
        let deferred3_0;
        let deferred3_1;
        try {
            _assertClass(body, WardrobeBody);
            _assertClass(rig, WardrobeRig);
            const ptr0 = passStringToWasm0(landmarks, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            const len0 = WASM_VECTOR_LEN;
            const ret = wasm.wardrobegarment_transfer_skin(this.__wbg_ptr, body.__wbg_ptr, rig.__wbg_ptr, ptr0, len0);
            var ptr2 = ret[0];
            var len2 = ret[1];
            if (ret[3]) {
                ptr2 = 0; len2 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred3_0 = ptr2;
            deferred3_1 = len2;
            return getStringFromWasm0(ptr2, len2);
        } finally {
            wasm.__wbindgen_free(deferred3_0, deferred3_1, 1);
        }
    }
    /**
     * E3: as a top tucked into a bottom, its triangles inside it (packed, a bit a triangle), hidden: those over skin
     * the bottom's body hide mask hides (`bottom_covered`, the bottom's `hide` on the same body, its base vertices
     * packed). `pos` the top on `body` (at import, the band's reference and the garment's rest; the mask, made once
     * there, serves every body). Not kept: set_tucked
     * @param {WardrobeBody} body
     * @param {Float32Array} pos
     * @param {Uint32Array} bottom_covered
     * @returns {Uint32Array}
     */
    tucked_under(body, pos, bottom_covered) {
        _assertClass(body, WardrobeBody);
        const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(bottom_covered, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.wardrobegarment_tucked_under(this.__wbg_ptr, body.__wbg_ptr, ptr0, len0, ptr1, len1);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v3 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v3;
    }
    /**
     * the triangles the untangle looks at on the current body (a hang's all but slivers; skin::untangle: repose's), and
     * the last pose's turned before it and after it
     * @returns {number}
     */
    untangle_triangles() {
        const ret = wasm.wardrobegarment_untangle_triangles(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {Uint32Array}
     */
    untangled() {
        const ret = wasm.wardrobegarment_untangled(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
}
if (Symbol.dispose) WardrobeGarment.prototype[Symbol.dispose] = WardrobeGarment.prototype.free;

/**
 * A remeshed mesh as a street level's cloth (import::outer::level_cloth): welded, its open loops matched to the editor
 * level's openings (`ed_pos`, `loops` flat and `lens`), its render vertices by material
 */
export class WardrobeLevelCloth {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        WardrobeLevelClothFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_wardrobelevelcloth_free(ptr, 0);
    }
    /**
     * @returns {Uint32Array}
     */
    groups() {
        const ret = wasm.wardrobelevelcloth_groups(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the triangles in the render vertices, by material, and the groups (material, first triangle, count)
     * @returns {Uint32Array}
     */
    indices() {
        const ret = wasm.wardrobelevelcloth_indices(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Uint32Array}
     */
    loop_lens() {
        const ret = wasm.wardrobelevelcloth_loop_lens(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * each opening found: its index among the editor level's
     * @returns {Uint32Array}
     */
    loop_openings() {
        const ret = wasm.wardrobelevelcloth_loop_openings(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * their loops in the cloth's vertices, flat, and each one's count
     * @returns {Uint32Array}
     */
    loops() {
        const ret = wasm.wardrobelevelcloth_loops(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * `pos`, `uv` a vertex, `tri`, `mat` a triangle: the remesh's
     * @param {Float32Array} pos
     * @param {Float32Array} uv
     * @param {Uint32Array} tri
     * @param {Uint32Array} mat
     * @param {Float32Array} ed_pos
     * @param {Uint32Array} loops
     * @param {Uint32Array} lens
     */
    constructor(pos, uv, tri, mat, ed_pos, loops, lens) {
        const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(uv, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray32ToWasm0(tri, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArray32ToWasm0(mat, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ptr4 = passArrayF32ToWasm0(ed_pos, wasm.__wbindgen_malloc);
        const len4 = WASM_VECTOR_LEN;
        const ptr5 = passArray32ToWasm0(loops, wasm.__wbindgen_malloc);
        const len5 = WASM_VECTOR_LEN;
        const ptr6 = passArray32ToWasm0(lens, wasm.__wbindgen_malloc);
        const len6 = WASM_VECTOR_LEN;
        const ret = wasm.wardrobelevelcloth_new(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, ptr5, len5, ptr6, len6);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0];
        WardrobeLevelClothFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * the cloth, welded
     * @returns {Float32Array}
     */
    pos() {
        const ret = wasm.wardrobelevelcloth_pos(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the render vertices: each one's cloth vertex, and its UV
     * @returns {Uint32Array}
     */
    split() {
        const ret = wasm.wardrobelevelcloth_split(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Uint32Array}
     */
    tri() {
        const ret = wasm.wardrobelevelcloth_tri(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the open loops no opening took
     * @returns {number}
     */
    unmatched() {
        const ret = wasm.wardrobelevelcloth_unmatched(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {Float32Array}
     */
    uvs() {
        const ret = wasm.wardrobelevelcloth_uvs(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
}
if (Symbol.dispose) WardrobeLevelCloth.prototype[Symbol.dispose] = WardrobeLevelCloth.prototype.free;

/**
 * A garment's editor level's outer surface, for its street levels made again by Kobina's remesh (Adam at scale, items
 * 3 and 4, 14 Dec 2026; import::outer::outer): the main piece (its soft triangles split at the openings, the one
 * bordering half the openings' edges that lies farthest from the body) and the extras that stand off it and can be
 * seen from outside (a hood's shell, a collar's top, a pocket's face), the scraps left out
 */
export class WardrobeOuter {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        WardrobeOuterFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_wardrobeouter_free(ptr, 0);
    }
    /**
     * each extra piece's share of the main piece's area, and how far it stands off it (the 99th centile, the most, m)
     * @returns {Float64Array}
     */
    extra_stats() {
        const ret = wasm.wardrobeouter_extra_stats(this.__wbg_ptr);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * extra piece `i`'s triangles
     * @param {number} i
     * @returns {Uint32Array}
     */
    extra_tris(i) {
        const ret = wasm.wardrobeouter_extra_tris(this.__wbg_ptr, i);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the extra pieces, the largest first
     * @returns {number}
     */
    extras() {
        const ret = wasm.wardrobeouter_extras(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the main piece's triangles
     * @returns {Uint32Array}
     */
    main_tris() {
        const ret = wasm.wardrobeouter_main_tris(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * `pos`, `idx` the editor level (its render vertices); `rigid` each vertex's rigid group (0 the cloth; empty: all
     * cloth); `loops` the openings' loops in its vertices, flat, `lens` each one's count; the body's surface
     * @param {Float32Array} pos
     * @param {Uint32Array} idx
     * @param {Uint8Array} rigid
     * @param {Uint32Array} loops
     * @param {Uint32Array} lens
     * @param {Float32Array} body_pos
     * @param {Uint32Array} body_idx
     */
    constructor(pos, idx, rigid, loops, lens, body_pos, body_idx) {
        const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(idx, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray8ToWasm0(rigid, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArray32ToWasm0(loops, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ptr4 = passArray32ToWasm0(lens, wasm.__wbindgen_malloc);
        const len4 = WASM_VECTOR_LEN;
        const ptr5 = passArrayF32ToWasm0(body_pos, wasm.__wbindgen_malloc);
        const len5 = WASM_VECTOR_LEN;
        const ptr6 = passArray32ToWasm0(body_idx, wasm.__wbindgen_malloc);
        const len6 = WASM_VECTOR_LEN;
        const ret = wasm.wardrobeouter_new(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, ptr5, len5, ptr6, len6);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0];
        WardrobeOuterFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * its mean distance off the body, m
     * @returns {number}
     */
    off() {
        const ret = wasm.wardrobeouter_off(this.__wbg_ptr);
        return ret;
    }
    /**
     * the pieces the soft triangles fell into
     * @returns {number}
     */
    pieces() {
        const ret = wasm.wardrobeouter_pieces(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    scrap_share() {
        const ret = wasm.wardrobeouter_scrap_share(this.__wbg_ptr);
        return ret;
    }
    /**
     * the scraps left out, and their share of the main piece's area together
     * @returns {number}
     */
    scraps() {
        const ret = wasm.wardrobeouter_scraps(this.__wbg_ptr);
        return ret >>> 0;
    }
}
if (Symbol.dispose) WardrobeOuter.prototype[Symbol.dispose] = WardrobeOuter.prototype.free;

/**
 * The body's weights on the full rig and its street bones (rig.json, rig-weights.bin): what the skin transfer copies
 */
export class WardrobeRig {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        WardrobeRigFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_wardroberig_free(ptr, 0);
    }
    /**
     * @returns {number}
     */
    bones() {
        const ret = wasm.wardroberig_bones(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {string} rig_json
     * @param {Uint8Array} weights
     */
    constructor(rig_json, weights) {
        const ptr0 = passStringToWasm0(rig_json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray8ToWasm0(weights, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.wardroberig_new(ptr0, len0, ptr1, len1);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0];
        WardrobeRigFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * each full bone's street bone among the 18
     * @returns {Uint8Array}
     */
    street_of() {
        const ret = wasm.wardroberig_street_of(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * each base vertex's weights on the 18 street bones (a full bone's on its street bone, the fingers' on their
     * hand), 18 a vertex, summing to 1: what the street's LBS skins the body by (the importer's unposing reads them)
     * @returns {Float32Array}
     */
    street_weights() {
        const ret = wasm.wardroberig_street_weights(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
}
if (Symbol.dispose) WardrobeRig.prototype[Symbol.dispose] = WardrobeRig.prototype.free;

/**
 * What is worn on one body so far, in one state (the fit, or the street rest; Phase E): the garments put on
 * (WardrobeGarment::fit_over, layer_street) in the outfit's order, as a height field over the body cage of what is
 * drawn of each (layers::Field), and over the fit each body-cage vertex's highest outer height (the cages').
 */
export class WardrobeStack {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        WardrobeStackFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_wardrobestack_free(ptr, 0);
    }
    /**
     * nothing worn
     */
    clear() {
        wasm.wardrobestack_clear(this.__wbg_ptr);
    }
    /**
     * the heights (a float a cage vertex)
     * @returns {Float32Array}
     */
    heights() {
        const ret = wasm.wardrobestack_heights(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {WardrobeBody} body
     */
    constructor(body) {
        _assertClass(body, WardrobeBody);
        const ret = wasm.wardrobestack_new(body.__wbg_ptr);
        this.__wbg_ptr = ret;
        WardrobeStackFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @returns {number}
     */
    worn() {
        const ret = wasm.wardrobestack_worn(this.__wbg_ptr);
        return ret >>> 0;
    }
}
if (Symbol.dispose) WardrobeStack.prototype[Symbol.dispose] = WardrobeStack.prototype.free;

/**
 * Some of a level's triangles as a mesh for the remesh (import::outer::sub_mesh): `groups` the level's (material, first
 * triangle, count, three a group), `tris` the triangles wanted. Its positions, UVs, triangles and their materials
 */
export class WardrobeSubMesh {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        WardrobeSubMeshFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_wardrobesubmesh_free(ptr, 0);
    }
    /**
     * @returns {Uint32Array}
     */
    mat() {
        const ret = wasm.wardrobesubmesh_mat(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {Float32Array} pos
     * @param {Float32Array} uv
     * @param {Uint32Array} idx
     * @param {Uint32Array} groups
     * @param {Uint32Array} tris
     */
    constructor(pos, uv, idx, groups, tris) {
        const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(uv, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray32ToWasm0(idx, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArray32ToWasm0(groups, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ptr4 = passArray32ToWasm0(tris, wasm.__wbindgen_malloc);
        const len4 = WASM_VECTOR_LEN;
        const ret = wasm.wardrobesubmesh_new(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0];
        WardrobeSubMeshFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @returns {Float32Array}
     */
    pos() {
        const ret = wasm.wardrobesubmesh_pos(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Uint32Array}
     */
    tri() {
        const ret = wasm.wardrobesubmesh_tri(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Float32Array}
     */
    uv() {
        const ret = wasm.wardrobesubmesh_uv(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
}
if (Symbol.dispose) WardrobeSubMesh.prototype[Symbol.dispose] = WardrobeSubMesh.prototype.free;

/**
 * A garment's rest for its wrinkles (wrinkleField.ts WrinkleRest, made once a fit), and its scratch: the clothes
 * worker keeps one a fitted garment and works out each pose's squeeze with it (WardrobeGarment::render_wrinkle)
 */
export class WrinkleRest {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        WrinkleRestFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_wrinklerest_free(ptr, 0);
    }
    /**
     * the squeeze on `pos` (its render positions, 3 a vertex), 3 a vertex
     * @param {Float32Array} pos
     * @returns {Float32Array}
     */
    field(pos) {
        const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.wrinklerest_field(this.__wbg_ptr, ptr0, len0);
        var v2 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v2;
    }
    /**
     * the fitted garment's render positions (3 a vertex), UVs (2) and triangles
     * @param {Float32Array} pos
     * @param {Float32Array} uv
     * @param {Uint32Array} index
     */
    constructor(pos, uv, index) {
        const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(uv, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray32ToWasm0(index, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ret = wasm.wrinklerest_new(ptr0, len0, ptr1, len1, ptr2, len2);
        this.__wbg_ptr = ret;
        WrinkleRestFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * the UVs' metres a unit (the median of its triangles')
     * @returns {number}
     */
    uv_scale() {
        const ret = wasm.wrinklerest_uv_scale(this.__wbg_ptr);
        return ret;
    }
    /**
     * the render vertices it was made for
     * @returns {number}
     */
    vertices() {
        const ret = wasm.wrinklerest_vertices(this.__wbg_ptr);
        return ret >>> 0;
    }
}
if (Symbol.dispose) WrinkleRest.prototype[Symbol.dispose] = WrinkleRest.prototype.free;

/**
 * @returns {number}
 */
export function bundle_version() {
    const ret = wasm.bundle_version();
    return ret >>> 0;
}

/**
 * How near a variant's street rest, scaled about the origin (the feet), comes to a person's, over the same vertices
 * (x, y, z each): the scale that fits best (least squares) and the distances left at the vertices, as
 * `[scale, median, 95th percentile, farthest]` (m). The sums in f64, in index order.
 * @param {Float32Array} person
 * @param {Float32Array} variant
 * @returns {Float32Array}
 */
export function far_fit(person, variant) {
    const ptr0 = passArrayF32ToWasm0(person, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArrayF32ToWasm0(variant, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.far_fit(ptr0, len0, ptr1, len1);
    var v3 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v3;
}

/**
 * A level's own normals over these positions (levels.rs own_normals: area-weighted over its triangles), for a
 * variant's far rest drawn by everyone of that variant
 * @param {Float32Array} position
 * @param {Uint32Array} index
 * @returns {Float32Array}
 */
export function far_normals(position, index) {
    const ptr0 = passArrayF32ToWasm0(position, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray32ToWasm0(index, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.far_normals(ptr0, len0, ptr1, len1);
    var v3 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v3;
}

/**
 * lowbias32 (C. Wellons): the same function as `hash32` in Clay's src/core/hash.ts and the perf-rust-wasm skill's
 * bit tricks, so a seed picks the same thing in TypeScript, Python and here.
 * @param {number} x
 * @returns {number}
 */
export function hash32(x) {
    const ret = wasm.hash32(x);
    return ret >>> 0;
}

/**
 * the SIMD paths on (the default) or off (their scalar twins, the same bits): the `?simd=` A/B
 * @param {boolean} on
 */
export function set_simd(on) {
    wasm.set_simd(on);
}

/**
 * this module was built with simd128 (its SIMD paths exist)
 * @returns {boolean}
 */
export function simd_built() {
    const ret = wasm.simd_built();
    return ret !== 0;
}

/**
 * thinned to `most` triangles or a little under: the finest cells that hold it
 * @param {Float32Array} pos
 * @param {Uint32Array} tri
 * @param {number} most
 * @returns {ThinnedMesh}
 */
export function thin_mesh(pos, tri, most) {
    const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray32ToWasm0(tri, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.thin_mesh(ptr0, len0, ptr1, len1, most);
    return ThinnedMesh.__wrap(ret);
}

/**
 * The age band of a body of this age (AgeBand's number: 0 infant .. 3 adult)
 * @param {number} age
 * @returns {number}
 */
export function wardrobe_age_band(age) {
    const ret = wasm.wardrobe_age_band(age);
    return ret;
}

/**
 * Whether a body of this age must wear the base layer (W12)
 * @param {number} age
 * @returns {boolean}
 */
export function wardrobe_base_layer_required(age) {
    const ret = wasm.wardrobe_base_layer_required(age);
    return ret !== 0;
}

/**
 * the body as the last bake left it, in the base's vertices: after `bake`, the rest the garments are fitted in (the
 * check's proof that a body made here is the one fitted)
 * @param {Human} human
 * @param {number} base_vertices
 * @returns {Float32Array}
 */
export function wardrobe_body_morphed(human, base_vertices) {
    _assertClass(human, Human);
    const ret = wasm.wardrobe_body_morphed(human.__wbg_ptr, base_vertices);
    if (ret[3]) {
        throw takeFromExternrefTable0(ret[2]);
    }
    var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v1;
}

/**
 * the body as its last `pose` left it, in the base's vertices (3 floats each): `mode` 0 the street's skinning by
 * `street`, 1 the full rig, 2 the full rig with its correctives (the poser's last turns)
 * @param {Human} human
 * @param {Float32Array} street
 * @param {number} mode
 * @returns {Float32Array}
 */
export function wardrobe_body_pose(human, street, mode) {
    _assertClass(human, Human);
    const ptr0 = passArrayF32ToWasm0(street, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.wardrobe_body_pose(human.__wbg_ptr, ptr0, len0, mode);
    if (ret[3]) {
        throw takeFromExternrefTable0(ret[2]);
    }
    var v2 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v2;
}

/**
 * the body of the last street bake in the street rest, in the base's vertices
 * @param {Human} human
 * @returns {Float32Array}
 */
export function wardrobe_body_street_rest(human) {
    _assertClass(human, Human);
    const ret = wasm.wardrobe_body_street_rest(human.__wbg_ptr);
    if (ret[3]) {
        throw takeFromExternrefTable0(ret[2]);
    }
    var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v1;
}

/**
 * worker.ts 'load': the base's vertices (the most a base triangle names, plus one)
 * @param {WardrobeBody} w
 * @returns {number}
 */
export function wardrobe_body_vertices(w) {
    _assertClass(w, WardrobeBody);
    const ret = wasm.wardrobe_body_vertices(w.__wbg_ptr);
    return ret >>> 0;
}

/**
 * The body cage's counts, read by the Rust side: [base vertices, cage vertices, cage triangles, base check]
 * @param {Uint8Array} bytes
 * @returns {Uint32Array}
 */
export function wardrobe_cage_summary(bytes) {
    const ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.wardrobe_cage_summary(ptr0, len0);
    if (ret[3]) {
        throw takeFromExternrefTable0(ret[2]);
    }
    var v2 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v2;
}

/**
 * A mesh's pieces turned to face away from the body (import::outer::face_out; Adam at scale, items 3 and 4, 14 Dec
 * 2026: the remeshed street levels of the skirts whose shell is wound to face the body): `idx` 3 a triangle, returned
 * with each open piece that faces the body (`body_pos`, `body_idx`) over more of its area than away, and each closed
 * one wound inward (its signed volume under 0), turned round; the triangles within `near` (m) of the body leave the
 * vote. The last entry is how many pieces were turned
 * @param {Float32Array} pos
 * @param {Uint32Array} idx
 * @param {Float32Array} body_pos
 * @param {Uint32Array} body_idx
 * @param {number} near
 * @returns {Uint32Array}
 */
export function wardrobe_face_out(pos, idx, body_pos, body_idx, near) {
    const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray32ToWasm0(idx, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passArrayF32ToWasm0(body_pos, wasm.__wbindgen_malloc);
    const len2 = WASM_VECTOR_LEN;
    const ptr3 = passArray32ToWasm0(body_idx, wasm.__wbindgen_malloc);
    const len3 = WASM_VECTOR_LEN;
    const ret = wasm.wardrobe_face_out(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, near);
    var v5 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v5;
}

/**
 * measureStance's floor: the lowest of the street rest's heights (Math.min over every third from the second)
 * @param {Float32Array} rest
 * @returns {number}
 */
export function wardrobe_floor(rest) {
    const ptr0 = passArrayF32ToWasm0(rest, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.wardrobe_floor(ptr0, len0);
    return ret;
}

/**
 * fitter.ts footInShoe: the foot inside a shoe, a side at a time, OR'd into `covered` (a bit a base vertex)
 * @param {Uint32Array} covered
 * @param {Float32Array} body
 * @param {Float32Array} shoe
 * @param {Uint32Array} loops
 * @param {Uint32Array} lengths
 */
export function wardrobe_foot_in_shoe(covered, body, shoe, loops, lengths) {
    var ptr0 = passArray32ToWasm0(covered, wasm.__wbindgen_malloc);
    var len0 = WASM_VECTOR_LEN;
    const ptr1 = passArrayF32ToWasm0(body, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passArrayF32ToWasm0(shoe, wasm.__wbindgen_malloc);
    const len2 = WASM_VECTOR_LEN;
    const ptr3 = passArray32ToWasm0(loops, wasm.__wbindgen_malloc);
    const len3 = WASM_VECTOR_LEN;
    const ptr4 = passArray32ToWasm0(lengths, wasm.__wbindgen_malloc);
    const len4 = WASM_VECTOR_LEN;
    wasm.wardrobe_foot_in_shoe(ptr0, len0, covered, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4);
}

/**
 * G3: a pair of shoes measured (§7.10, categories::footwear): `side` each vertex's (wardrobe_sides; 0 for what the shoe
 * does not stand on, its upper: the category's anchored groups are its soles and heels), `landmarks` the body's it is
 * worn on; with `foot`, h_heel and s_b over `body`'s foot as last set. As JSON, the left then the right
 * @param {WardrobeBody} body
 * @param {boolean} foot
 * @param {Float32Array} pos
 * @param {Uint32Array} indices
 * @param {Int8Array} side
 * @param {string} landmarks
 * @returns {string}
 */
export function wardrobe_footwear(body, foot, pos, indices, side, landmarks) {
    let deferred6_0;
    let deferred6_1;
    try {
        _assertClass(body, WardrobeBody);
        const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(indices, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray8ToWasm0(side, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passStringToWasm0(landmarks, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len3 = WASM_VECTOR_LEN;
        const ret = wasm.wardrobe_footwear(body.__wbg_ptr, foot, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3);
        var ptr5 = ret[0];
        var len5 = ret[1];
        if (ret[3]) {
            ptr5 = 0; len5 = 0;
            throw takeFromExternrefTable0(ret[2]);
        }
        deferred6_0 = ptr5;
        deferred6_1 = len5;
        return getStringFromWasm0(ptr5, len5);
    } finally {
        wasm.__wbindgen_free(deferred6_0, deferred6_1, 1);
    }
}

/**
 * GEN_VERSION, for the worker and the Node tools
 * @returns {number}
 */
export function wardrobe_gen_version() {
    const ret = wasm.wardrobe_gen_version();
    return ret >>> 0;
}

/**
 * fitter.ts hash53 (cyrb53) of a string's UTF-16 code units, as hex
 * @param {string} s
 * @param {number} seed
 * @returns {string}
 */
export function wardrobe_hash53(s, seed) {
    let deferred2_0;
    let deferred2_1;
    try {
        const ptr0 = passStringToWasm0(s, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.wardrobe_hash53(ptr0, len0, seed);
        deferred2_0 = ret[0];
        deferred2_1 = ret[1];
        return getStringFromWasm0(ret[0], ret[1]);
    } finally {
        wasm.__wbindgen_free(deferred2_0, deferred2_1, 1);
    }
}

/**
 * G5: a fitted hat's HatVolume (categories::hat): `indices` the crown's triangles only, `rim` its rim loop,
 * `landmarks` the body's. Flat: centre, rim centre, rim normal, rows, columns, the radii, the rim's distances
 * @param {Float32Array} pos
 * @param {Uint32Array} indices
 * @param {Uint32Array} rim
 * @param {string} landmarks
 * @returns {Float32Array}
 */
export function wardrobe_hat_volume(pos, indices, rim, landmarks) {
    const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray32ToWasm0(indices, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passArray32ToWasm0(rim, wasm.__wbindgen_malloc);
    const len2 = WASM_VECTOR_LEN;
    const ptr3 = passStringToWasm0(landmarks, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len3 = WASM_VECTOR_LEN;
    const ret = wasm.wardrobe_hat_volume(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3);
    if (ret[3]) {
        throw takeFromExternrefTable0(ret[2]);
    }
    var v5 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v5;
}

/**
 * G3: the street pose that stands a body in its shoes (§7.10): each foot turned by its pitch (`pitch`: left, right;
 * radians, plantar flexion) at the ankle, and the hips lifted so the balls' contacts (`ball`: the left's x, y, z then
 * the right's, in the street rest) stand on `floor`. The 18 bones' matrices, then the lift (one float more)
 * @param {Human} human
 * @param {Float32Array} pitch
 * @param {Float32Array} ball
 * @param {number} floor
 * @returns {Float32Array}
 */
export function wardrobe_heel_pose(human, pitch, ball, floor) {
    _assertClass(human, Human);
    const ptr0 = passArrayF32ToWasm0(pitch, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArrayF32ToWasm0(ball, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.wardrobe_heel_pose(human.__wbg_ptr, ptr0, len0, ptr1, len1, floor);
    if (ret[3]) {
        throw takeFromExternrefTable0(ret[2]);
    }
    var v3 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v3;
}

/**
 * fitter.ts fit's hide of a garment with ring edits: `hidden |= (mask & ~(made & ~as)) | (as & ~made)`, word by word
 * @param {Uint32Array} hidden
 * @param {Uint32Array} mask
 * @param {Uint32Array} made
 * @param {Uint32Array} as_edited
 */
export function wardrobe_hide_edit(hidden, mask, made, as_edited) {
    var ptr0 = passArray32ToWasm0(hidden, wasm.__wbindgen_malloc);
    var len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray32ToWasm0(mask, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passArray32ToWasm0(made, wasm.__wbindgen_malloc);
    const len2 = WASM_VECTOR_LEN;
    const ptr3 = passArray32ToWasm0(as_edited, wasm.__wbindgen_malloc);
    const len3 = WASM_VECTOR_LEN;
    wasm.wardrobe_hide_edit(ptr0, len0, hidden, ptr1, len1, ptr2, len2, ptr3, len3);
}

/**
 * F3: a hide mask on one of the body's levels: `covered` (packed, a bit a base vertex: an outfit's is the OR of its
 * garments') to that level's triangles, packed. `level` 0 the editor's render triangles, 1–4 the street's close,
 * near, middle and far (after load_levels). A triangle is hidden when its three corners' base vertices are covered;
 * the face's parts never are
 * @param {Human} human
 * @param {number} level
 * @param {Uint32Array} covered
 * @returns {Uint32Array}
 */
export function wardrobe_hide_level(human, level, covered) {
    _assertClass(human, Human);
    const ptr0 = passArray32ToWasm0(covered, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.wardrobe_hide_level(human.__wbg_ptr, level, ptr0, len0);
    if (ret[3]) {
        throw takeFromExternrefTable0(ret[2]);
    }
    var v2 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v2;
}

/**
 * F3: the vertex records (the main character's and the close people's): `masks` the worn garments' coverages (each
 * packed over `n` base vertices, one after another, at most 32), per base vertex a bit a garment that covers it
 * @param {Uint32Array} masks
 * @param {number} n
 * @returns {Uint32Array}
 */
export function wardrobe_hide_records(masks, n) {
    const ptr0 = passArray32ToWasm0(masks, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.wardrobe_hide_records(ptr0, len0, n);
    var v2 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v2;
}

/**
 * F3: an index list (3 a triangle) with the triangles `hidden` marks taken out: the street's pack-time removal
 * @param {Uint32Array} index
 * @param {Uint32Array} hidden
 * @returns {Uint32Array}
 */
export function wardrobe_hide_strip(index, hidden) {
    const ptr0 = passArray32ToWasm0(index, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray32ToWasm0(hidden, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.wardrobe_hide_strip(ptr0, len0, ptr1, len1);
    var v3 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v3;
}

/**
 * `wardrobe_hide_level` the other way: the base vertices a level's hidden triangles stand on, packed, 32 a word. What
 * a garment keeps of its hide since 20 Dec 2026 (HGLD flag 2, tools/human/wardrobe/hide_vertices.mjs), so that it
 * holds over whatever levels the body is cut to
 * @param {Human} human
 * @param {number} level
 * @param {Uint32Array} mask
 * @returns {Uint32Array}
 */
export function wardrobe_hide_vertices(human, level, mask) {
    _assertClass(human, Human);
    const ptr0 = passArray32ToWasm0(mask, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.wardrobe_hide_vertices(human.__wbg_ptr, level, ptr0, len0);
    if (ret[3]) {
        throw takeFromExternrefTable0(ret[2]);
    }
    var v2 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v2;
}

/**
 * ADR-0030: each body corrective key's pose, as wardrobe_street_pose's turns (JSON [[street bone, axis, degrees]], the
 * axis the left side's, as the turns take it): the key's bone alone turned to the key's angle, as the body's own
 * correctives were made (Poser::make_shapes)
 * @param {Human} human
 * @returns {string}
 */
export function wardrobe_key_turns(human) {
    let deferred2_0;
    let deferred2_1;
    try {
        _assertClass(human, Human);
        const ret = wasm.wardrobe_key_turns(human.__wbg_ptr);
        var ptr1 = ret[0];
        var len1 = ret[1];
        if (ret[3]) {
            ptr1 = 0; len1 = 0;
            throw takeFromExternrefTable0(ret[2]);
        }
        deferred2_0 = ptr1;
        deferred2_1 = len1;
        return getStringFromWasm0(ptr1, len1);
    } finally {
        wasm.__wbindgen_free(deferred2_0, deferred2_1, 1);
    }
}

/**
 * E4's measure: each vertex of `above` (fitted on `body`, set to the same pose), its clearance over `below`: its
 * height over its closest skin of its own region (`region`, the garment's regions()), less `below`'s outermost
 * crossing of that line by a triangle with a corner of that region (`below_region`, the lower garment's regions());
 * NaN where `below` doesn't cross it. Negative is inside. `below_indices` may leave out triangles not drawn (a tucked
 * top's)
 * @param {WardrobeBody} body
 * @param {Float32Array} below
 * @param {Uint32Array} below_indices
 * @param {Uint8Array} below_region
 * @param {Float32Array} above
 * @param {Uint8Array} region
 * @returns {Float32Array}
 */
export function wardrobe_layer_clearance(body, below, below_indices, below_region, above, region) {
    _assertClass(body, WardrobeBody);
    const ptr0 = passArrayF32ToWasm0(below, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray32ToWasm0(below_indices, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passArray8ToWasm0(below_region, wasm.__wbindgen_malloc);
    const len2 = WASM_VECTOR_LEN;
    const ptr3 = passArrayF32ToWasm0(above, wasm.__wbindgen_malloc);
    const len3 = WASM_VECTOR_LEN;
    const ptr4 = passArray8ToWasm0(region, wasm.__wbindgen_malloc);
    const len4 = WASM_VECTOR_LEN;
    const ret = wasm.wardrobe_layer_clearance(body.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4);
    if (ret[3]) {
        throw takeFromExternrefTable0(ret[2]);
    }
    var v6 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v6;
}

/**
 * lod.ts readLod's checks of a level: 0 none failed; 1 a vertex's rigid group past the groups, 2 an index past the
 * vertices, 3 an anchor past the cage; [what, where]
 * @param {Uint8Array} rigid
 * @param {number} groups
 * @param {Uint32Array} indices
 * @param {number} vertices
 * @param {Uint16Array} cage_tri
 * @param {number} cage_triangles
 * @returns {Uint32Array}
 */
export function wardrobe_lod_check(rigid, groups, indices, vertices, cage_tri, cage_triangles) {
    const ptr0 = passArray8ToWasm0(rigid, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray32ToWasm0(indices, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passArray16ToWasm0(cage_tri, wasm.__wbindgen_malloc);
    const len2 = WASM_VECTOR_LEN;
    const ret = wasm.wardrobe_lod_check(ptr0, len0, groups, ptr1, len1, vertices, ptr2, len2, cage_triangles);
    var v4 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v4;
}

/**
 * H4 (ADR-0024): a placed garment's level (eyewear, §7.11: the landmarks place it, no cage binds it) as HGLD v1: no
 * anchors and format::FLAG_PLACED, every vertex `bone`'s alone (the head: full-rig ids with `skeleton` 0, street ids
 * with 1), its body hide mask empty and no cages. `rest` the cloth at rest on the authoring body, `group` its rigid
 * groups; `split` each render vertex's cloth vertex, `uvs` 2 a render vertex, `indices` the render triangles
 * @param {WardrobeBody} body
 * @param {number} level
 * @param {number} skeleton
 * @param {number} bone
 * @param {Float32Array} rest
 * @param {Uint8Array} group
 * @param {Uint32Array} split
 * @param {Float32Array} uvs
 * @param {Uint32Array} indices
 * @param {number} body_triangles
 * @param {number} rigid_groups
 * @returns {Uint8Array}
 */
export function wardrobe_lod_placed(body, level, skeleton, bone, rest, group, split, uvs, indices, body_triangles, rigid_groups) {
    _assertClass(body, WardrobeBody);
    const ptr0 = passArrayF32ToWasm0(rest, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray8ToWasm0(group, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passArray32ToWasm0(split, wasm.__wbindgen_malloc);
    const len2 = WASM_VECTOR_LEN;
    const ptr3 = passArrayF32ToWasm0(uvs, wasm.__wbindgen_malloc);
    const len3 = WASM_VECTOR_LEN;
    const ptr4 = passArray32ToWasm0(indices, wasm.__wbindgen_malloc);
    const len4 = WASM_VECTOR_LEN;
    const ret = wasm.wardrobe_lod_placed(body.__wbg_ptr, level, skeleton, bone, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, body_triangles, rigid_groups);
    if (ret[3]) {
        throw takeFromExternrefTable0(ret[2]);
    }
    var v6 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
    return v6;
}

/**
 * A garment level read and written back (HGLD v1): the bytes the Rust side writes, or the reason it refused them
 * @param {Uint8Array} bytes
 * @returns {Uint8Array}
 */
export function wardrobe_lod_roundtrip(bytes) {
    const ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.wardrobe_lod_roundtrip(ptr0, len0);
    if (ret[3]) {
        throw takeFromExternrefTable0(ret[2]);
    }
    var v2 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
    return v2;
}

/**
 * A manifest read by the fit's reader: "ok" and what it found, or the reason it refused it
 * @param {string} text
 * @returns {string}
 */
export function wardrobe_manifest_check(text) {
    let deferred2_0;
    let deferred2_1;
    try {
        const ptr0 = passStringToWasm0(text, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.wardrobe_manifest_check(ptr0, len0);
        deferred2_0 = ret[0];
        deferred2_1 = ret[1];
        return getStringFromWasm0(ret[0], ret[1]);
    } finally {
        wasm.__wbindgen_free(deferred2_0, deferred2_1, 1);
    }
}

/**
 * fitter.ts hide's union: the garments' covered masks (`all`, `words` each) OR'd
 * @param {Uint32Array} all
 * @param {number} words
 * @returns {Uint32Array}
 */
export function wardrobe_mask_union(all, words) {
    const ptr0 = passArray32ToWasm0(all, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.wardrobe_mask_union(ptr0, len0, words);
    var v2 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v2;
}

/**
 * G1–G2: one opening of a category measured on a fitted garment: [through (0/1), the centre's offset from its
 * landmarks', the radius, the perimeter] (m)
 * @param {Float32Array} pos
 * @param {Uint32Array} lp
 * @param {string} category
 * @param {string} opening
 * @param {string} landmarks
 * @returns {Float32Array}
 */
export function wardrobe_opening_measure(pos, lp, category, opening, landmarks) {
    const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray32ToWasm0(lp, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passStringToWasm0(category, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len2 = WASM_VECTOR_LEN;
    const ptr3 = passStringToWasm0(opening, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len3 = WASM_VECTOR_LEN;
    const ptr4 = passStringToWasm0(landmarks, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len4 = WASM_VECTOR_LEN;
    const ret = wasm.wardrobe_opening_measure(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4);
    if (ret[3]) {
        throw takeFromExternrefTable0(ret[2]);
    }
    var v6 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v6;
}

/**
 * G1–G2: a garment's openings named by its category's landmarks (categories::openings). `loops`: candidate loops one
 * after another, `lengths` each one's count (empty: the mesh's own boundary loops). `landmarks` the body's it is worn
 * on, as JSON. As JSON: the loops tried, and for each of the category's openings the loop it took (an index, or −1),
 * whether its line passes through it, and the offset of its centre
 * @param {Float32Array} pos
 * @param {Uint32Array} indices
 * @param {Uint32Array} loops
 * @param {Uint32Array} lengths
 * @param {string} category
 * @param {string} landmarks
 * @returns {string}
 */
export function wardrobe_openings(pos, indices, loops, lengths, category, landmarks) {
    let deferred8_0;
    let deferred8_1;
    try {
        const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(indices, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray32ToWasm0(loops, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArray32ToWasm0(lengths, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ptr4 = passStringToWasm0(category, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len4 = WASM_VECTOR_LEN;
        const ptr5 = passStringToWasm0(landmarks, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len5 = WASM_VECTOR_LEN;
        const ret = wasm.wardrobe_openings(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, ptr5, len5);
        var ptr7 = ret[0];
        var len7 = ret[1];
        if (ret[3]) {
            ptr7 = 0; len7 = 0;
            throw takeFromExternrefTable0(ret[2]);
        }
        deferred8_0 = ptr7;
        deferred8_1 = len7;
        return getStringFromWasm0(ptr7, len7);
    } finally {
        wasm.__wbindgen_free(deferred8_0, deferred8_1, 1);
    }
}

/**
 * fitter.ts fit's hidden mask: each garment's mask OR'd in (`masks` one after another, `words` each)
 * @param {Uint32Array} hidden
 * @param {Uint32Array} masks
 */
export function wardrobe_or_masks(hidden, masks) {
    var ptr0 = passArray32ToWasm0(hidden, wasm.__wbindgen_malloc);
    var len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray32ToWasm0(masks, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    wasm.wardrobe_or_masks(ptr0, len0, hidden, ptr1, len1);
}

/**
 * Each point's distance (`points`, 3 a point) to a surface (`b_pos`, `b_idx`), m, looked for out to `cap` (a point
 * with nothing nearer gets `cap`): the outer surface's extras, a hood or collar standing off the main piece (Adam at
 * scale, items 3 and 4, 14 Dec 2026)
 * @param {Float32Array} points
 * @param {Float32Array} b_pos
 * @param {Uint32Array} b_idx
 * @param {number} cap
 * @returns {Float32Array}
 */
export function wardrobe_point_distances(points, b_pos, b_idx, cap) {
    const ptr0 = passArrayF32ToWasm0(points, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArrayF32ToWasm0(b_pos, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passArray32ToWasm0(b_idx, wasm.__wbindgen_malloc);
    const len2 = WASM_VECTOR_LEN;
    const ret = wasm.wardrobe_point_distances(ptr0, len0, ptr1, len1, ptr2, len2, cap);
    var v4 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v4;
}

/**
 * A binding in floats quantised by the Rust side (format::quantise_binding, with its own scales): offsetScale and
 * detailScale as f32, then cageTri u16, bary u16, localOffset i16, anchorWeight u16 and detail i16, little-endian
 * and unpadded. The Phase A check compares it with lod.ts's quantiseBinding on the same floats.
 * @param {number} anchors
 * @param {Uint32Array} cage_tri
 * @param {Float32Array} bary
 * @param {Float32Array} local_offset
 * @param {Float32Array} anchor_weight
 * @param {Float32Array} detail
 * @returns {Uint8Array}
 */
export function wardrobe_quantise_binding(anchors, cage_tri, bary, local_offset, anchor_weight, detail) {
    const ptr0 = passArray32ToWasm0(cage_tri, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArrayF32ToWasm0(bary, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passArrayF32ToWasm0(local_offset, wasm.__wbindgen_malloc);
    const len2 = WASM_VECTOR_LEN;
    const ptr3 = passArrayF32ToWasm0(anchor_weight, wasm.__wbindgen_malloc);
    const len3 = WASM_VECTOR_LEN;
    const ptr4 = passArrayF32ToWasm0(detail, wasm.__wbindgen_malloc);
    const len4 = WASM_VECTOR_LEN;
    const ret = wasm.wardrobe_quantise_binding(anchors, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4);
    var v6 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
    return v6;
}

/**
 * H5 (ADR-0024): a garment level cut by half-edge collapses on the file's own UVs (import::reduce). `pos` the cloth
 * (welded), `indices` its triangles, `uv` 2 a corner (3 × triangle + corner; empty: none), `key` a triangle's material
 * and rigid group (equal where they are), `target` the triangles wanted. Six a triangle kept: its three cloth vertices,
 * then the three source corners whose UVs it keeps; then the collapses, the refusals and the passes
 * @param {Float32Array} pos
 * @param {Uint32Array} indices
 * @param {Float32Array} uv
 * @param {Uint32Array} key
 * @param {number} target
 * @returns {Uint32Array}
 */
export function wardrobe_reduce(pos, indices, uv, key, target) {
    const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray32ToWasm0(indices, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passArrayF32ToWasm0(uv, wasm.__wbindgen_malloc);
    const len2 = WASM_VECTOR_LEN;
    const ptr3 = passArray32ToWasm0(key, wasm.__wbindgen_malloc);
    const len3 = WASM_VECTOR_LEN;
    const ret = wasm.wardrobe_reduce(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, target);
    if (ret[3]) {
        throw takeFromExternrefTable0(ret[2]);
    }
    var v5 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v5;
}

/**
 * The registries as canonical JSON (keys sorted, comments dropped): the Phase A check deep-compares it with the
 * TypeScript side's registry.json
 * @returns {string}
 */
export function wardrobe_registry_canonical() {
    let deferred1_0;
    let deferred1_1;
    try {
        const ret = wasm.wardrobe_registry_canonical();
        deferred1_0 = ret[0];
        deferred1_1 = ret[1];
        return getStringFromWasm0(ret[0], ret[1]);
    } finally {
        wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
    }
}

/**
 * Which of a garment's triangles can be seen from outside the person (Adam at scale, items 3 and 4, 14 Dec 2026: the
 * street levels made by Kobina's remesh from the editor level's outer surface take a hood's shell, a collar's top and a
 * pocket's face along, and leave their linings and undersides): for each triangle `test` names, rays from its middle
 * in `rays` directions spread over the sphere (both its sides), against the garment's own triangles (`pos`, `idx`) and
 * the body's (`body_pos`, `body_idx`); a ray that meets nothing within `reach` (m) escapes. Each tested triangle's
 * escaped rays (at most 255)
 * @param {Float32Array} pos
 * @param {Uint32Array} idx
 * @param {Uint32Array} test
 * @param {Float32Array} body_pos
 * @param {Uint32Array} body_idx
 * @param {number} rays
 * @param {number} reach
 * @returns {Uint8Array}
 */
export function wardrobe_seen_from_outside(pos, idx, test, body_pos, body_idx, rays, reach) {
    const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray32ToWasm0(idx, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passArray32ToWasm0(test, wasm.__wbindgen_malloc);
    const len2 = WASM_VECTOR_LEN;
    const ptr3 = passArrayF32ToWasm0(body_pos, wasm.__wbindgen_malloc);
    const len3 = WASM_VECTOR_LEN;
    const ptr4 = passArray32ToWasm0(body_idx, wasm.__wbindgen_malloc);
    const len4 = WASM_VECTOR_LEN;
    const ret = wasm.wardrobe_seen_from_outside(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, rays, reach);
    var v6 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
    return v6;
}

/**
 * CLEARANCE's bits, this instance's fits from now (the clothes worker's 'load': the street's `?overclear=0|1|2|3`)
 * @param {number} mode
 */
export function wardrobe_set_clearance(mode) {
    wasm.wardrobe_set_clearance(mode);
}

/**
 * LEG_HOLD, this instance's reposes and poses from now (the clothes worker's 'load')
 * @param {number} on
 */
export function wardrobe_set_leg_hold(on) {
    wasm.wardrobe_set_leg_hold(on);
}

/**
 * the hold's reach, side and gap (m: skin::hold REACH, SIDE, GAP), for the tools' trials
 * @param {number} reach
 * @param {number} side
 * @param {number} gap
 */
export function wardrobe_set_leg_hold_shape(reach, side, gap) {
    wasm.wardrobe_set_leg_hold_shape(reach, side, gap);
}

/**
 * SHELL, this instance's reposes and poses from now (the clothes worker's 'load')
 * @param {number} on
 */
export function wardrobe_set_shell(on) {
    wasm.wardrobe_set_shell(on);
}

/**
 * The shell's reach (skin::shell): 1 only the hang's own vertices bound (as made), 0 every vertex (the trials'). Read
 * at each repose
 * @param {number} on
 */
export function wardrobe_set_shell_scope(on) {
    wasm.wardrobe_set_shell_scope(on);
}

/**
 * UNTANGLE, this instance's reposes and poses from now (the clothes worker's 'load')
 * @param {number} on
 */
export function wardrobe_set_untangle(on) {
    wasm.wardrobe_set_untangle(on);
}

/**
 * the untangle's rings, rounds, sweeps and growth (skin::untangle RINGS, ROUNDS, SWEEPS, GROW), for the tools' trials
 * @param {number} rings
 * @param {number} rounds
 * @param {number} sweeps
 * @param {number} grow
 */
export function wardrobe_set_untangle_shape(rings, rounds, sweeps, grow) {
    wasm.wardrobe_set_untangle_shape(rings, rounds, sweeps, grow);
}

/**
 * How far one surface strays from another (Adam at scale, items 3 and 4, 14 Dec 2026: a garment's street levels made by
 * Kobina's remesh from its editor level's outer surface, a step at a time, each step's shape measured both ways):
 * every vertex of `a` and the middle of each of its triangles (`a_idx`; empty: its vertices alone), each one's distance
 * to the surface of `b` (`b_pos`, `b_idx`), looked for out to `cap` (m; a point with nothing nearer counts as `cap`).
 * [mean, the 99th centile, the most, the points measured], m
 * @param {Float32Array} a_pos
 * @param {Uint32Array} a_idx
 * @param {Float32Array} b_pos
 * @param {Uint32Array} b_idx
 * @param {number} cap
 * @returns {Float32Array}
 */
export function wardrobe_shape_distance(a_pos, a_idx, b_pos, b_idx, cap) {
    const ptr0 = passArrayF32ToWasm0(a_pos, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray32ToWasm0(a_idx, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passArrayF32ToWasm0(b_pos, wasm.__wbindgen_malloc);
    const len2 = WASM_VECTOR_LEN;
    const ptr3 = passArray32ToWasm0(b_idx, wasm.__wbindgen_malloc);
    const len3 = WASM_VECTOR_LEN;
    const ret = wasm.wardrobe_shape_distance(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, cap);
    var v5 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v5;
}

/**
 * heel.ts shellScales: a shell's scales on a target foot, across and upright (each ball its landmark, or empty)
 * @param {Float32Array} ref_pos
 * @param {Float64Array} ref_ball
 * @param {Float32Array} pos
 * @param {Float64Array} ball
 * @returns {Float64Array}
 */
export function wardrobe_shell_scales(ref_pos, ref_ball, pos, ball) {
    const ptr0 = passArrayF32ToWasm0(ref_pos, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArrayF64ToWasm0(ref_ball, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
    const len2 = WASM_VECTOR_LEN;
    const ptr3 = passArrayF64ToWasm0(ball, wasm.__wbindgen_malloc);
    const len3 = WASM_VECTOR_LEN;
    const ret = wasm.wardrobe_shell_scales(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3);
    var v5 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
    return v5;
}

/**
 * G2: each vertex's side (+1 left, −1 right, 0 the middle) by piece under the crotch (categories::sides)
 * @param {Float32Array} pos
 * @param {Uint32Array} indices
 * @param {Float32Array} crotch
 * @returns {Int8Array}
 */
export function wardrobe_sides(pos, indices, crotch) {
    const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray32ToWasm0(indices, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passArrayF32ToWasm0(crotch, wasm.__wbindgen_malloc);
    const len2 = WASM_VECTOR_LEN;
    const ret = wasm.wardrobe_sides(ptr0, len0, ptr1, len1, ptr2, len2);
    if (ret[3]) {
        throw takeFromExternrefTable0(ret[2]);
    }
    var v4 = getArrayI8FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
    return v4;
}

/**
 * a street pose for a body (after prepare_pose): `turns` as JSON [[street bone, [axis x, y, z], degrees], ...], each a
 * local turn (the right side's axes mirrored to (x, −y, −z), as rom_sheet's), composed down the street's parents. The
 * 18 bones' 3 × 4 matrices by rows, street rest to pose: what Human::pose takes
 * @param {Human} human
 * @param {string} turns
 * @returns {Float32Array}
 */
export function wardrobe_street_pose(human, turns) {
    _assertClass(human, Human);
    const ptr0 = passStringToWasm0(turns, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.wardrobe_street_pose(human.__wbg_ptr, ptr0, len0);
    if (ret[3]) {
        throw takeFromExternrefTable0(ret[2]);
    }
    var v2 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v2;
}

/**
 * W11, Bespoke D3, D4: why a garment (its manifest) can't be worn by a body of this age and sex, or "" when it can
 * (format::Registry::unwearable; registry.ts unwearable is the same rule, and the Bespoke check compares them)
 * @param {string} manifest
 * @param {number} age
 * @param {number} sex
 * @returns {string}
 */
export function wardrobe_unwearable(manifest, age, sex) {
    let deferred2_0;
    let deferred2_1;
    try {
        const ptr0 = passStringToWasm0(manifest, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.wardrobe_unwearable(ptr0, len0, age, sex);
        deferred2_0 = ret[0];
        deferred2_1 = ret[1];
        return getStringFromWasm0(ret[0], ret[1]);
    } finally {
        wasm.__wbindgen_free(deferred2_0, deferred2_1, 1);
    }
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
        __wbg_atan2_b52352583eed0322: function(arg0, arg1) {
            const ret = Math.atan2(arg0, arg1);
            return ret;
        },
        __wbg_cos_e119b51ac9e39bc3: function(arg0) {
            const ret = Math.cos(arg0);
            return ret;
        },
        __wbg_sin_65f34a4fac2c04c5: function(arg0) {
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
        "./accra_human_bg.js": import0,
    };
}

const BespokeGridFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_bespokegrid_free(ptr, 1));
const ClothFitFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_clothfit_free(ptr, 1));
const HumanFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_human_free(ptr, 1));
const OverLayerFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_overlayer_free(ptr, 1));
const PoseFinishFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_posefinish_free(ptr, 1));
const SunkClothFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_sunkcloth_free(ptr, 1));
const ThinnedMeshFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_thinnedmesh_free(ptr, 1));
const WardrobeBodyFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_wardrobebody_free(ptr, 1));
const WardrobeEyewearFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_wardrobeeyewear_free(ptr, 1));
const WardrobeGarmentFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_wardrobegarment_free(ptr, 1));
const WardrobeLevelClothFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_wardrobelevelcloth_free(ptr, 1));
const WardrobeOuterFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_wardrobeouter_free(ptr, 1));
const WardrobeRigFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_wardroberig_free(ptr, 1));
const WardrobeStackFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_wardrobestack_free(ptr, 1));
const WardrobeSubMeshFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_wardrobesubmesh_free(ptr, 1));
const WrinkleRestFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_wrinklerest_free(ptr, 1));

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

function getArrayI8FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getInt8ArrayMemory0().subarray(ptr / 1, ptr / 1 + len);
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

let cachedInt8ArrayMemory0 = null;
function getInt8ArrayMemory0() {
    if (cachedInt8ArrayMemory0 === null || cachedInt8ArrayMemory0.byteLength === 0) {
        cachedInt8ArrayMemory0 = new Int8Array(wasm.memory.buffer);
    }
    return cachedInt8ArrayMemory0;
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

function passStringToWasm0(arg, malloc, realloc) {
    if (realloc === undefined) {
        const buf = cachedTextEncoder.encode(arg);
        const ptr = malloc(buf.length, 1) >>> 0;
        getUint8ArrayMemory0().subarray(ptr, ptr + buf.length).set(buf);
        WASM_VECTOR_LEN = buf.length;
        return ptr;
    }

    let len = arg.length;
    let ptr = malloc(len, 1) >>> 0;

    const mem = getUint8ArrayMemory0();

    let offset = 0;

    for (; offset < len; offset++) {
        const code = arg.charCodeAt(offset);
        if (code > 0x7F) break;
        mem[ptr + offset] = code;
    }
    if (offset !== len) {
        if (offset !== 0) {
            arg = arg.slice(offset);
        }
        ptr = realloc(ptr, len, len = offset + arg.length * 3, 1) >>> 0;
        const view = getUint8ArrayMemory0().subarray(ptr + offset, ptr + len);
        const ret = cachedTextEncoder.encodeInto(arg, view);

        offset += ret.written;
        ptr = realloc(ptr, len, offset, 1) >>> 0;
    }

    WASM_VECTOR_LEN = offset;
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

const cachedTextEncoder = new TextEncoder();

if (!('encodeInto' in cachedTextEncoder)) {
    cachedTextEncoder.encodeInto = function (arg, view) {
        const buf = cachedTextEncoder.encode(arg);
        view.set(buf);
        return {
            read: arg.length,
            written: buf.length
        };
    };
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
    cachedInt8ArrayMemory0 = null;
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
        module_or_path = new URL('accra_human_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
