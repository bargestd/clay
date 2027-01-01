/* @ts-self-types="./accra_gen.d.ts" */

export class BalconyLayout {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        BalconyLayoutFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_balconylayout_free(ptr, 0);
    }
    /**
     * IDX floats a balcony: centre x, y, height, radius, then (start, count) in each list
     * @returns {Float32Array}
     */
    index() {
        const ret = wasm.balconylayout_index(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * list `k`'s records (REC floats each)
     * @param {number} k
     * @returns {Float32Array}
     */
    list(k) {
        const ret = wasm.balconylayout_list(this.__wbg_ptr, k);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    constructor() {
        const ret = wasm.balconylayout_new();
        this.__wbg_ptr = ret;
        BalconyLayoutFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * lays out the balconies in `specs` (SPEC floats each); returns how many
     * @param {Float32Array} specs
     * @returns {number}
     */
    run(specs) {
        const ptr0 = passArrayF32ToWasm0(specs, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.balconylayout_run(this.__wbg_ptr, ptr0, len0);
        return ret >>> 0;
    }
}
if (Symbol.dispose) BalconyLayout.prototype[Symbol.dispose] = BalconyLayout.prototype.free;

export class BalconySelect {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        BalconySelectFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_balconyselect_free(ptr, 0);
    }
    /**
     * a chunk's parts (replacing what the key had)
     * @param {number} key
     * @param {Float32Array} l0
     * @param {Float32Array} l1
     * @param {Float32Array} l2
     * @param {Float32Array} l3
     * @param {Float32Array} l4
     * @param {Float32Array} l5
     * @param {Float32Array} l6
     * @param {Float32Array} index
     */
    add(key, l0, l1, l2, l3, l4, l5, l6, index) {
        const ptr0 = passArrayF32ToWasm0(l0, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(l1, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF32ToWasm0(l2, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArrayF32ToWasm0(l3, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ptr4 = passArrayF32ToWasm0(l4, wasm.__wbindgen_malloc);
        const len4 = WASM_VECTOR_LEN;
        const ptr5 = passArrayF32ToWasm0(l5, wasm.__wbindgen_malloc);
        const len5 = WASM_VECTOR_LEN;
        const ptr6 = passArrayF32ToWasm0(l6, wasm.__wbindgen_malloc);
        const len6 = WASM_VECTOR_LEN;
        const ptr7 = passArrayF32ToWasm0(index, wasm.__wbindgen_malloc);
        const len7 = WASM_VECTOR_LEN;
        wasm.balconyselect_add(this.__wbg_ptr, key, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, ptr5, len5, ptr6, len6, ptr7, len7);
    }
    /**
     * @returns {number}
     */
    balconies() {
        const ret = wasm.balconyselect_balconies(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} k
     * @returns {number}
     */
    count(k) {
        const ret = wasm.balconyselect_count(this.__wbg_ptr, k);
        return ret >>> 0;
    }
    /**
     * the balconies held within `r` of (x, y): each its centre, height, radius, distance, its first record (x, y,
     * heading, length, depth) and its count in every list (the look tool: tools/looks/balconies.mjs)
     * @param {number} x
     * @param {number} y
     * @param {number} r
     * @returns {Float32Array}
     */
    near(x, y, r) {
        const ret = wasm.balconyselect_near(this.__wbg_ptr, x, y, r);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    constructor() {
        const ret = wasm.balconyselect_new();
        this.__wbg_ptr = ret;
        BalconySelectFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @returns {number}
     */
    out_len() {
        const ret = wasm.balconyselect_out_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    out_ptr() {
        const ret = wasm.balconyselect_out_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} key
     */
    remove(key) {
        wasm.balconyselect_remove(this.__wbg_ptr, key);
    }
    /**
     * Choose and copy. Returns false (and copies nothing) when a mesh would need more than its cap: `count(k)` then
     * says how many, for the page to grow its buffers and ask again.
     * @param {Float32Array} p
     * @returns {boolean}
     */
    select(p) {
        const ptr0 = passArrayF32ToWasm0(p, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.balconyselect_select(this.__wbg_ptr, ptr0, len0);
        return ret !== 0;
    }
    /**
     * the records each mesh's region holds: the page's buffers are this size
     * @param {Uint32Array} caps
     */
    set_caps(caps) {
        const ptr0 = passArray32ToWasm0(caps, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.balconyselect_set_caps(this.__wbg_ptr, ptr0, len0);
    }
}
if (Symbol.dispose) BalconySelect.prototype[Symbol.dispose] = BalconySelect.prototype.free;

export class BinSites {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        BinSitesFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_binsites_free(ptr, 0);
    }
    /**
     * a job starts: the chunk's centre and size (m)
     * @param {number} ox
     * @param {number} oy
     * @param {number} size
     */
    begin(ox, oy, size) {
        wasm.binsites_begin(this.__wbg_ptr, ox, oy, size);
    }
    /**
     *
     *     * A building of the chunk, as the building-detail job plans it: its pack index, kind, context and seed; its
     *     * outline (x, y corners), the index of its front edge (the pack's; 255 none), its door's and its yard tanks'
     *     * spots (NaN: none). A house may get a bin in its yard; a shop a drum at its front; a market a skip.
     *
     *
     *     * The chunk's buildings, one call: `meta` four a building (pack index, kind, context, seed), `front` its front edge
     *     * (255 none), `spots` four (door x, y, yard tanks x, y: NaN none), `lens` its outline's corners, `rings` the
     *     * outlines' x, y run on one after another. Then `finish`.
     *
     * @param {Yard} y
     * @param {Uint32Array} meta
     * @param {Uint8Array} front
     * @param {Float32Array} spots
     * @param {Uint16Array} lens
     * @param {Float32Array} rings
     */
    buildings(y, meta, front, spots, lens, rings) {
        _assertClass(y, Yard);
        const ptr0 = passArray32ToWasm0(meta, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray8ToWasm0(front, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF32ToWasm0(spots, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArray16ToWasm0(lens, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ptr4 = passArrayF32ToWasm0(rings, wasm.__wbindgen_malloc);
        const len4 = WASM_VECTOR_LEN;
        wasm.binsites_buildings(this.__wbg_ptr, y.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4);
    }
    /**
     * the gates' bins and the junctions' skips, once the chunk's buildings are in; the records in `take`
     * @param {Yard} y
     */
    finish(y) {
        _assertClass(y, Yard);
        wasm.binsites_finish(this.__wbg_ptr, y.__wbg_ptr);
    }
    /**
     * the chunk's own gates (every width): their points quantised from (cx, cy), headings (256 a turn: the street on
     *     *  the left), widths (dm)
     * @param {Int16Array} gq
     * @param {Uint8Array} head
     * @param {Uint8Array} w
     * @param {number} cx
     * @param {number} cy
     * @param {number} q
     */
    gates(gq, head, w, cx, cy, q) {
        const ptr0 = passArray16ToWasm0(gq, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray8ToWasm0(head, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray8ToWasm0(w, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        wasm.binsites_gates(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, cx, cy, q);
    }
    /**
     * the road pack's lines of a chunk (quantised from (cx, cy)): the carriageways' centre lines' (kind 40) ends
     * @param {Uint8Array} kind
     * @param {Uint16Array} len
     * @param {Uint32Array} first
     * @param {Int32Array} verts
     * @param {number} v_lo
     * @param {number} cx
     * @param {number} cy
     * @param {number} q
     */
    lines(kind, len, first, verts, v_lo, cx, cy, q) {
        const ptr0 = passArray8ToWasm0(kind, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray16ToWasm0(len, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray32ToWasm0(first, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArray32ToWasm0(verts, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        wasm.binsites_lines(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, v_lo, cx, cy, q);
    }
    /**
     * after `finish`: the skips placed, each with the strips before and behind it its litter could lie on. How many (0:
     *     *  nothing more to ask; a chunk has one or two, most none)
     * @returns {number}
     */
    litter_begin() {
        const ret = wasm.binsites_litter_begin(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * each skip told where its litter lies (its variant's bits 10-11: 0 before it, 1 behind it, 2 nowhere, and then no
     *     *  roaches either, bit 14: wasm/accra-bins)
     */
    litter_end() {
        wasm.binsites_litter_end(this.__wbg_ptr);
    }
    /**
     * the road pack's lines of a chunk near (quantised from (cx, cy)): its kerbs, drains, ditches, crossings and
     *     *  barriers; `w` their widths (dm)
     * @param {Uint8Array} kind
     * @param {Uint16Array} len
     * @param {Uint32Array} first
     * @param {Uint8Array} w
     * @param {Int32Array} verts
     * @param {number} v_lo
     * @param {number} cx
     * @param {number} cy
     * @param {number} q
     */
    litter_lines(kind, len, first, w, verts, v_lo, cx, cy, q) {
        const ptr0 = passArray8ToWasm0(kind, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray16ToWasm0(len, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray32ToWasm0(first, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArray8ToWasm0(w, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ptr4 = passArray32ToWasm0(verts, wasm.__wbindgen_malloc);
        const len4 = WASM_VECTOR_LEN;
        wasm.binsites_litter_lines(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, v_lo, cx, cy, q);
    }
    /**
     * the compound walls of a chunk near
     * @param {Uint16Array} len
     * @param {Uint32Array} first
     * @param {Int32Array} verts
     * @param {number} v_lo
     * @param {number} cx
     * @param {number} cy
     * @param {number} q
     */
    litter_walls(len, first, verts, v_lo, cx, cy, q) {
        const ptr0 = passArray16ToWasm0(len, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(first, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray32ToWasm0(verts, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        wasm.binsites_litter_walls(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, v_lo, cx, cy, q);
    }
    constructor() {
        const ret = wasm.binsites_new();
        this.__wbg_ptr = ret;
        BinSitesFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * the yard plants of the chunk's buildings, as the preset deals them (src/gen/yardPlants.ts, the yard-plants
     *     *  session's): `taken` x, y from the chunk centre (cx, cy) and radius, a circle each (yardTaken); `gardens` x, y from
     *     *  the centre, half long, half short, heading in 256ths of a turn clockwise from north, kind, 0 (yardGardens). No
     *     *  bin is put on them (a gate bin grew through a bougainvillea in the first look)
     * @param {Float32Array} taken
     * @param {Float32Array} gardens
     * @param {number} cx
     * @param {number} cy
     */
    plants(taken, gardens, cx, cy) {
        const ptr0 = passArrayF32ToWasm0(taken, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(gardens, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        wasm.binsites_plants(this.__wbg_ptr, ptr0, len0, ptr1, len1, cx, cy);
    }
    /**
     * the road pack's surfaces of a chunk (as Yard::roads takes them, with their kinds: src/data/pack.ts rsKind)
     * @param {Uint8Array} kind
     * @param {Uint32Array} ring_first
     * @param {Uint16Array} rings
     * @param {Uint32Array} ring_vert
     * @param {Uint16Array} ring_len
     * @param {Int32Array} verts
     * @param {number} r_lo
     * @param {number} v_lo
     * @param {number} cx
     * @param {number} cy
     * @param {number} q
     */
    surfaces(kind, ring_first, rings, ring_vert, ring_len, verts, r_lo, v_lo, cx, cy, q) {
        const ptr0 = passArray8ToWasm0(kind, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(ring_first, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray16ToWasm0(rings, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArray32ToWasm0(ring_vert, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ptr4 = passArray16ToWasm0(ring_len, wasm.__wbindgen_malloc);
        const len4 = WASM_VECTOR_LEN;
        const ptr5 = passArray32ToWasm0(verts, wasm.__wbindgen_malloc);
        const len5 = WASM_VECTOR_LEN;
        wasm.binsites_surfaces(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, ptr5, len5, r_lo, v_lo, cx, cy, q);
    }
    /**
     * the records placed: type, x, y, heading (clockwise from north), variant, half sizes along and out
     * @returns {Float32Array}
     */
    take() {
        const ret = wasm.binsites_take(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
}
if (Symbol.dispose) BinSites.prototype[Symbol.dispose] = BinSites.prototype.free;

/**
 * Walls and roofs of a chunk's buildings (straight-skeleton roofs, parapets, eaves). The caller decides what to build
 * (style, pitch, colours, heights) per building; this builds the geometry. See `roof.rs` for the output layout.
 */
export class BuildingMesher {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        BuildingMesherFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_buildingmesher_free(ptr, 0);
    }
    /**
     * `rings`: rings per building; `ring_len`: vertices per ring; `verts`: x, y pairs in `quant` units relative to
     * (ox, oy). `params` (f32 x 12 per building): style, pitch, overhang, maxRise, yBase, yEave, yGround, parapet,
     * uOff, front edge, party-wall mask, parts bits (style < 0 skips the building; a secret roof's maxRise is its open
     * deck for the water tanks, roof.rs Bld::tank_deck). `bytes` (u8 x 12): wall rgb, roof rgb, wall class, roof class, type, floors, seed, roof kind and age.
     * @param {Uint8Array} rings
     * @param {Uint16Array} ring_len
     * @param {Int32Array} verts
     * @param {Float32Array} params
     * @param {Uint8Array} bytes
     * @param {number} ox
     * @param {number} oy
     * @param {number} quant
     */
    add(rings, ring_len, verts, params, bytes, ox, oy, quant) {
        const ptr0 = passArray8ToWasm0(rings, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray16ToWasm0(ring_len, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray32ToWasm0(verts, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArrayF32ToWasm0(params, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ptr4 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
        const len4 = WASM_VECTOR_LEN;
        wasm.buildingmesher_add(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, ox, oy, quant);
    }
    clear() {
        wasm.buildingmesher_clear(this.__wbg_ptr);
    }
    /**
     * @returns {Uint8Array}
     */
    colors() {
        const ret = wasm.buildingmesher_colors(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * Outcome counts: skeleton, without eaves, hip instead of gable, flat fallback, skillion, skipped.
     * @returns {Uint32Array}
     */
    counts() {
        const ret = wasm.buildingmesher_counts(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {number}
     */
    index_count() {
        const ret = wasm.buildingmesher_index_count(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {Uint32Array}
     */
    indices() {
        const ret = wasm.buildingmesher_indices(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    constructor() {
        const ret = wasm.buildingmesher_new();
        this.__wbg_ptr = ret;
        BuildingMesherFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * Per vertex the openings' tag (roof.rs Mesh::open).
     * @returns {Uint8Array}
     */
    opens() {
        const ret = wasm.buildingmesher_opens(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * Low and Medium (src/gen/plainThatch.ts): the shells made so far with the plain shells' texture coordinates
     * (src/gen/buildings.ts) in place of the kernel's, for the houses with thatch there (thatch_shell.rs)
     */
    plain_uvs() {
        wasm.buildingmesher_plain_uvs(this.__wbg_ptr);
    }
    /**
     * @returns {Float32Array}
     */
    positions() {
        const ret = wasm.buildingmesher_positions(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * The parts pass (Quality.roofParts, roof.rs roofparts): with `on`, `add` emits each pitched roof's parts (caps,
     * flashing, fascia, gutters, downpipes) in place of its shell. Then `params[11]` holds the parts' bits, the wall
     * colour the fascia's and `params[6]` the lowest ground under the house (the downpipes' feet).
     * The loggias of the next `add`'s buildings (src/gen/balconies.ts balconyCuts): 7 floats a hole, the building's
     * index in the input, its outer-ring edge, u0 and u1 along the edge (m), y0 and y1 (absolute), the recess's depth.
     * They stay until set again (an empty array clears them); the parts pass ignores them.
     * @param {Float32Array} cuts
     */
    set_cuts(cuts) {
        const ptr0 = passArrayF32ToWasm0(cuts, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.buildingmesher_set_cuts(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * The openings' tag every vertex of the next `add` carries (roof.rs Mesh::open): `tag` the chunk's ci & 15 |
     * (cj & 15) << 4, `base` the index the first building of the input takes in the chunk's openings records
     * (src/gen/openings.ts). A building whose index is 4096 or more gets no record (its vertices say none).
     * @param {number} tag
     * @param {number} base
     */
    set_open_tag(tag, base) {
        wasm.buildingmesher_set_open_tag(this.__wbg_ptr, tag, base);
    }
    /**
     * @param {boolean} on
     */
    set_parts_mode(on) {
        wasm.buildingmesher_set_parts_mode(this.__wbg_ptr, on);
    }
    /**
     * @returns {Float32Array}
     */
    straw_bounds() {
        const ret = wasm.buildingmesher_straw_bounds(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Uint8Array}
     */
    straw_colors() {
        const ret = wasm.buildingmesher_straw_colors(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * The thatch roofs' straw of a parts pass (roof.rs thatch): how many indices it has (0: no house has it), and its
     * buffers in the hand-built models' layout, in plan relative to the last `add`'s (ox, oy).
     * @returns {number}
     */
    straw_count() {
        const ret = wasm.buildingmesher_straw_count(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {Uint32Array}
     */
    straw_indices() {
        const ret = wasm.buildingmesher_straw_indices(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Float32Array}
     */
    straw_normals() {
        const ret = wasm.buildingmesher_straw_normals(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * where its plan is from (local metres), and its bounds about there (three.js axes: the least, then the most)
     * @returns {Float64Array}
     */
    straw_origin() {
        const ret = wasm.buildingmesher_straw_origin(this.__wbg_ptr);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * @returns {Uint8Array}
     */
    straw_pbr() {
        const ret = wasm.buildingmesher_straw_pbr(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * @returns {Float32Array}
     */
    straw_positions() {
        const ret = wasm.buildingmesher_straw_positions(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Float32Array}
     */
    straw_uvs() {
        const ret = wasm.buildingmesher_straw_uvs(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Uint8Array}
     */
    styles() {
        const ret = wasm.buildingmesher_styles(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * Where each secret roof leaves its slab open for the water tanks (roof.rs Roofer::tank_deck_of), for the same
     * input as `add` (builds nothing): 7 floats a building, the deck's corner x, y, the unit way back along the edge
     * into it, the unit way along the edge out of it (the square is corner + s * back + t * along, s and t in 0 to
     * side), and the side; side 0 where there is none.
     * @param {Uint8Array} rings
     * @param {Uint16Array} ring_len
     * @param {Int32Array} verts
     * @param {Float32Array} params
     * @param {Uint8Array} bytes
     * @param {number} ox
     * @param {number} oy
     * @param {number} quant
     * @returns {Float32Array}
     */
    tank_decks(rings, ring_len, verts, params, bytes, ox, oy, quant) {
        const ptr0 = passArray8ToWasm0(rings, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray16ToWasm0(ring_len, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray32ToWasm0(verts, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArrayF32ToWasm0(params, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ptr4 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
        const len4 = WASM_VECTOR_LEN;
        const ret = wasm.buildingmesher_tank_decks(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, ox, oy, quant);
        var v6 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v6;
    }
    /**
     * @returns {Float32Array}
     */
    uvs() {
        const ret = wasm.buildingmesher_uvs(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {number}
     */
    vertex_count() {
        const ret = wasm.buildingmesher_vertex_count(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * Per vertex [wall segment length (0.25 m), edge class, segment hash, 0].
     * @returns {Uint8Array}
     */
    walls() {
        const ret = wasm.buildingmesher_walls(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
}
if (Symbol.dispose) BuildingMesher.prototype[Symbol.dispose] = BuildingMesher.prototype.free;

/**
 * a chunk's buildings as solids: one a worker, its buffers kept
 */
export class ChunkSolids {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        ChunkSolidsFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_chunksolids_free(ptr, 0);
    }
    /**
     * the next chunk, its middle here; `file`: its open buildings (empty: it has none). How many (-1: not such a file)
     * @param {number} x
     * @param {number} y
     * @param {Uint8Array} file
     * @returns {number}
     */
    begin(x, y, file) {
        const ptr0 = passArray8ToWasm0(file, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.chunksolids_begin(this.__wbg_ptr, x, y, ptr0, len0);
        return ret;
    }
    /**
     * The chunk's buildings: a number each of `kind` (the pack's type), `h` and `minh` (dm), `rings` and `skip` (1: left
     * out), the rings' lengths and their corners (`quant` metres from the chunk's middle, as they stand now); `edits`: the
     * ones the editor changed (EDIT)
     * @param {GroundTerrain} g
     * @param {number} quant
     * @param {Uint8Array} kind
     * @param {Uint16Array} h
     * @param {Uint16Array} minh
     * @param {Uint8Array} rings
     * @param {Uint16Array} len
     * @param {Int32Array} verts
     * @param {Uint8Array} skip
     * @param {Float64Array} edits
     */
    buildings(g, quant, kind, h, minh, rings, len, verts, skip, edits) {
        _assertClass(g, GroundTerrain);
        const ptr0 = passArray8ToWasm0(kind, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray16ToWasm0(h, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray16ToWasm0(minh, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArray8ToWasm0(rings, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ptr4 = passArray16ToWasm0(len, wasm.__wbindgen_malloc);
        const len4 = WASM_VECTOR_LEN;
        const ptr5 = passArray32ToWasm0(verts, wasm.__wbindgen_malloc);
        const len5 = WASM_VECTOR_LEN;
        const ptr6 = passArray8ToWasm0(skip, wasm.__wbindgen_malloc);
        const len6 = WASM_VECTOR_LEN;
        const ptr7 = passArrayF64ToWasm0(edits, wasm.__wbindgen_malloc);
        const len7 = WASM_VECTOR_LEN;
        wasm.chunksolids_buildings(this.__wbg_ptr, g.__wbg_ptr, quant, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, ptr5, len5, ptr6, len6, ptr7, len7);
    }
    /**
     * everything as pieces (roads/collide.rs Out): where the pieces' rows, the corners and the indices lie, each with how
     * many numbers
     * @returns {number}
     */
    finish() {
        const ret = wasm.chunksolids_finish(this.__wbg_ptr);
        return ret >>> 0;
    }
    constructor() {
        const ret = wasm.chunksolids_new();
        this.__wbg_ptr = ret;
        ChunkSolidsFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * The fuel stations whose canopies stand in the chunk (src/fuel/row.ts)
     * @param {GroundTerrain} g
     * @param {Float64Array} rows
     */
    stations(g, rows) {
        _assertClass(g, GroundTerrain);
        const ptr0 = passArrayF64ToWasm0(rows, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.chunksolids_stations(this.__wbg_ptr, g.__wbg_ptr, ptr0, len0);
    }
}
if (Symbol.dispose) ChunkSolids.prototype[Symbol.dispose] = ChunkSolids.prototype.free;

/**
 * a whole mesh of it, staged and made: one a worker
 */
export class ConcKernel {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        ConcKernelFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_conckernel_free(ptr, 0);
    }
    /**
     * The mesh from what was staged, its least corner here: where the places, colours, looks, heights, metres and indices
     * lie, each with how many
     * @param {number} x0
     * @param {number} y0
     * @param {number} z0
     * @returns {number}
     */
    finish(x0, y0, z0) {
        const ret = wasm.conckernel_finish(this.__wbg_ptr, x0, y0, z0);
        return ret >>> 0;
    }
    constructor() {
        const ret = wasm.conckernel_new();
        this.__wbg_ptr = ret;
        ConcKernelFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * room for `nv` vertices and `nf` faces: where the places, colours, three parts of the look, heights and faces go
     * @param {number} nv
     * @param {number} nf
     * @returns {number}
     */
    room(nv, nf) {
        const ret = wasm.conckernel_room(this.__wbg_ptr, nv, nf);
        return ret >>> 0;
    }
}
if (Symbol.dispose) ConcKernel.prototype[Symbol.dispose] = ConcKernel.prototype.free;

/**
 * A blow's crack pattern (src/destruct/crackPattern.ts reads it): its cracks, the pieces it frees, where they were,
 * the holes they left and the outline of what comes away. Flat arrays, each list with its starts (in floats).
 */
export class CrackPatternOut {
    static __wrap(ptr) {
        const obj = Object.create(CrackPatternOut.prototype);
        obj.__wbg_ptr = ptr;
        CrackPatternOutFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        CrackPatternOutFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_crackpatternout_free(ptr, 0);
    }
    /**
     * @returns {Float32Array}
     */
    boundary() {
        const ret = wasm.crackpatternout_boundary(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Uint32Array}
     */
    crack_at() {
        const ret = wasm.crackpatternout_crack_at(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Float32Array}
     */
    crack_half() {
        const ret = wasm.crackpatternout_crack_half(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Float32Array}
     */
    crack_pts() {
        const ret = wasm.crackpatternout_crack_pts(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Float64Array}
     */
    freed_dims() {
        const ret = wasm.crackpatternout_freed_dims(this.__wbg_ptr);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * @returns {Uint8Array}
     */
    freed_mask() {
        const ret = wasm.crackpatternout_freed_mask(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * @returns {Uint32Array}
     */
    hole_at() {
        const ret = wasm.crackpatternout_hole_at(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Float32Array}
     */
    hole_pts() {
        const ret = wasm.crackpatternout_hole_pts(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Uint32Array}
     */
    piece_at() {
        const ret = wasm.crackpatternout_piece_at(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Float32Array}
     */
    piece_info() {
        const ret = wasm.crackpatternout_piece_info(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Float32Array}
     */
    piece_pts() {
        const ret = wasm.crackpatternout_piece_pts(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
}
if (Symbol.dispose) CrackPatternOut.prototype[Symbol.dispose] = CrackPatternOut.prototype.free;

export class Extruder {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        ExtruderFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_extruder_free(ptr, 0);
    }
    /**
     * Extrude every building of a chunk. Returns the vertex count; read buffers with positions()/uvs()/indices().
     * @param {Uint8Array} rings
     * @param {Uint16Array} ring_len
     * @param {Int32Array} verts
     * @param {Uint16Array} heights_dm
     * @param {number} ox
     * @param {number} oy
     * @param {number} quant
     * @returns {number}
     */
    extrude(rings, ring_len, verts, heights_dm, ox, oy, quant) {
        const ptr0 = passArray8ToWasm0(rings, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray16ToWasm0(ring_len, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray32ToWasm0(verts, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArray16ToWasm0(heights_dm, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ret = wasm.extruder_extrude(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ox, oy, quant);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    index_count() {
        const ret = wasm.extruder_index_count(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {Uint32Array}
     */
    indices() {
        const ret = wasm.extruder_indices(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {Uint16Array} detail
     * @param {number} dw
     * @param {number} dh
     * @param {Float64Array} dbounds
     * @param {number} dres
     * @param {Uint16Array} ring
     * @param {number} rw
     * @param {number} rh
     * @param {Float64Array} rbounds
     * @param {number} rres
     * @param {number} h_offset
     * @param {number} h_step
     */
    constructor(detail, dw, dh, dbounds, dres, ring, rw, rh, rbounds, rres, h_offset, h_step) {
        const ptr0 = passArray16ToWasm0(detail, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF64ToWasm0(dbounds, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray16ToWasm0(ring, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArrayF64ToWasm0(rbounds, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ret = wasm.extruder_new(ptr0, len0, dw, dh, ptr1, len1, dres, ptr2, len2, rw, rh, ptr3, len3, rres, h_offset, h_step);
        this.__wbg_ptr = ret;
        ExtruderFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @returns {Float32Array}
     */
    positions() {
        const ret = wasm.extruder_positions(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Float32Array}
     */
    uvs() {
        const ret = wasm.extruder_uvs(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
}
if (Symbol.dispose) Extruder.prototype[Symbol.dispose] = Extruder.prototype.free;

/**
 * the ground laid flat under the roads, as the road chunks made it (RoadBed)
 */
export class GroundBed {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        GroundBedFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_groundbed_free(ptr, 0);
    }
    /**
     * @param {number} x
     * @param {number} y
     * @returns {number}
     */
    at(x, y) {
        const ret = wasm.groundbed_at(this.__wbg_ptr, x, y);
        return ret;
    }
    /**
     * @param {number} i
     * @param {number} j
     * @returns {number}
     */
    corner(i, j) {
        const ret = wasm.groundbed_corner(this.__wbg_ptr, i, j);
        return ret;
    }
    /**
     * @returns {number}
     */
    count() {
        const ret = wasm.groundbed_count(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} ci
     * @param {number} cj
     * @returns {boolean}
     */
    has(ci, cj) {
        const ret = wasm.groundbed_has(this.__wbg_ptr, ci, cj);
        return ret !== 0;
    }
    /**
     * @param {number} x0
     * @param {number} y1
     * @param {number} gx
     * @param {number} gy
     */
    constructor(x0, y1, gx, gy) {
        const ret = wasm.groundbed_new(x0, y1, gx, gy);
        this.__wbg_ptr = ret;
        GroundBedFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * a chunk's tile (empty: none)
     * @param {number} ci
     * @param {number} cj
     * @param {Float32Array} z
     */
    set(ci, cj, z) {
        const ptr0 = passArrayF32ToWasm0(z, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.groundbed_set(this.__wbg_ptr, ci, cj, ptr0, len0);
    }
    /**
     * a chunk's tile, a copy (empty: none)
     * @param {number} ci
     * @param {number} cj
     * @returns {Float32Array}
     */
    tile(ci, cj) {
        const ret = wasm.groundbed_tile(this.__wbg_ptr, ci, cj);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
}
if (Symbol.dispose) GroundBed.prototype[Symbol.dispose] = GroundBed.prototype.free;

/**
 * the ground as the terrain draws it, on a bed (MeshGround)
 */
export class GroundMesh {
    static __wrap(ptr) {
        const obj = Object.create(GroundMesh.prototype);
        obj.__wbg_ptr = ptr;
        GroundMeshFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        GroundMeshFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_groundmesh_free(ptr, 0);
    }
    /**
     * @param {number} x
     * @param {number} y
     * @param {boolean} high
     * @returns {number}
     */
    at(x, y, high) {
        const ret = wasm.groundmesh_at(this.__wbg_ptr, x, y, high);
        return ret;
    }
    /**
     * @param {number} i
     * @param {number} j
     * @returns {number}
     */
    bare(i, j) {
        const ret = wasm.groundmesh_bare(this.__wbg_ptr, i, j);
        return ret;
    }
    /**
     * @param {number} i
     * @param {number} j
     * @param {boolean} sculpted
     * @returns {number}
     */
    corner(i, j, sculpted) {
        const ret = wasm.groundmesh_corner(this.__wbg_ptr, i, j, sculpted);
        return ret;
    }
    /**
     * Convex polygons (in the room: how many numbers each has, then its x, y pairs; `n` numbers in all) split until
     * each piece lies on the ground as drawn (drape.rs): the answer in the same form; returns its length
     * @param {number} n
     * @param {number} level
     * @param {number} force
     * @param {boolean} fine
     * @param {boolean} high
     * @returns {number}
     */
    drape(n, level, force, fine, high) {
        const ret = wasm.groundmesh_drape(this.__wbg_ptr, n, level, force, fine, high);
        return ret >>> 0;
    }
    /**
     * n x n heights as drawn, `cell` apart from (x0, y1) eastward, its rows southward (the collision's heightfield)
     * @param {number} x0
     * @param {number} y1
     * @param {number} cell
     * @param {number} n
     * @returns {Float32Array}
     */
    field(x0, y1, cell, n) {
        const ret = wasm.groundmesh_field(this.__wbg_ptr, x0, y1, cell, n);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {number} x
     * @param {number} y
     * @param {boolean} sculpted
     * @returns {number}
     */
    flat_at(x, y, sculpted) {
        const ret = wasm.groundmesh_flat_at(this.__wbg_ptr, x, y, sculpted);
        return ret;
    }
    /**
     * `n` points' heights (x, y pairs in the room) into the answer, as drawn
     * @param {number} n
     * @param {boolean} high
     */
    heights(n, high) {
        wasm.groundmesh_heights(this.__wbg_ptr, n, high);
    }
    /**
     * where a line needs points to stay on the ground as drawn: how many parameters, in the answer
     * @param {number} x0
     * @param {number} y0
     * @param {number} x1
     * @param {number} y1
     * @param {boolean} fine
     * @param {boolean} high
     * @returns {number}
     */
    line(x0, y0, x1, y1, fine, high) {
        const ret = wasm.groundmesh_line(this.__wbg_ptr, x0, y0, x1, y1, fine, high);
        return ret >>> 0;
    }
    /**
     * on no bed (`on_bed`: on one)
     * @param {GroundTerrain} t
     */
    constructor(t) {
        _assertClass(t, GroundTerrain);
        const ret = wasm.groundmesh_new(t.__wbg_ptr);
        this.__wbg_ptr = ret;
        GroundMeshFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @param {GroundTerrain} t
     * @param {GroundBed} b
     * @returns {GroundMesh}
     */
    static on_bed(t, b) {
        _assertClass(t, GroundTerrain);
        _assertClass(b, GroundBed);
        const ret = wasm.groundmesh_on_bed(t.__wbg_ptr, b.__wbg_ptr);
        return GroundMesh.__wrap(ret);
    }
    /**
     * @param {number} x
     * @param {number} y
     * @param {boolean} high
     * @returns {number}
     */
    road_at(x, y, high) {
        const ret = wasm.groundmesh_road_at(this.__wbg_ptr, x, y, high);
        return ret;
    }
    /**
     * the market stands' solids (wasm/accra-trade city_solids: 14 numbers each, the twelfth whether it stands on the
     * ground, the last two its foot) stood on the ground as drawn, from a chunk's centre: src/gen/collide.ts collideStands
     * @param {Float32Array} recs
     * @param {number} cx
     * @param {number} cy
     */
    stand(recs, cx, cy) {
        var ptr0 = passArrayF32ToWasm0(recs, wasm.__wbindgen_malloc);
        var len0 = WASM_VECTOR_LEN;
        wasm.groundmesh_stand(this.__wbg_ptr, ptr0, len0, recs, cx, cy);
    }
}
if (Symbol.dispose) GroundMesh.prototype[Symbol.dispose] = GroundMesh.prototype.free;

/**
 * the ground (TerrainSampler)
 */
export class GroundTerrain {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        GroundTerrainFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_groundterrain_free(ptr, 0);
    }
    /**
     * @param {number} x
     * @param {number} y
     * @returns {number}
     */
    bare_at(x, y) {
        const ret = wasm.groundterrain_bare_at(this.__wbg_ptr, x, y);
        return ret;
    }
    /**
     * @param {number} x
     * @param {number} y
     * @returns {number}
     */
    base_at(x, y) {
        const ret = wasm.groundterrain_base_at(this.__wbg_ptr, x, y);
        return ret;
    }
    /**
     * the beaches' beds under the surf (src/render/water/beach.ts beachRow); empty: none
     * @param {Float64Array} row
     */
    beach(row) {
        const ptr0 = passArrayF64ToWasm0(row, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.groundterrain_beach(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * the ground laid flat under the roads, for every height here (none: undefined)
     * @param {GroundBed} b
     */
    bed(b) {
        _assertClass(b, GroundBed);
        wasm.groundterrain_bed(this.__wbg_ptr, b.__wbg_ptr);
    }
    /**
     * a block's chords (sculpt.ts SculptField.chords)
     * @param {number} ci
     * @param {number} cj
     * @returns {Float32Array}
     */
    chords(ci, cj) {
        const ret = wasm.groundterrain_chords(this.__wbg_ptr, ci, cj);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {Float64Array} b
     * @param {number} res
     * @param {number} w
     * @param {number} h
     * @param {Int32Array} rows
     * @param {Float32Array} data
     */
    coast(b, res, w, h, rows, data) {
        const ptr0 = passArrayF64ToWasm0(b, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(rows, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF32ToWasm0(data, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        wasm.groundterrain_coast(this.__wbg_ptr, ptr0, len0, res, w, h, ptr1, len1, ptr2, len2);
    }
    /**
     * @returns {number}
     */
    coast_ptr() {
        const ret = wasm.groundterrain_coast_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} x
     * @param {number} y
     * @param {boolean} high
     * @returns {number}
     */
    drawn_at(x, y, high) {
        const ret = wasm.groundterrain_drawn_at(this.__wbg_ptr, x, y, high);
        return ret;
    }
    /**
     * @param {number} x
     * @param {number} y
     * @returns {boolean}
     */
    fine_off(x, y) {
        const ret = wasm.groundterrain_fine_off(this.__wbg_ptr, x, y);
        return ret !== 0;
    }
    /**
     * the heightmaps changed: what was made from them is made again
     */
    forget() {
        wasm.groundterrain_forget(this.__wbg_ptr);
    }
    /**
     * metres the grading adds (`high`: the ground as it was beside a cutting)
     * @param {number} x
     * @param {number} y
     * @param {boolean} high
     * @returns {number}
     */
    grade_at(x, y, high) {
        const ret = wasm.groundterrain_grade_at(this.__wbg_ptr, x, y, high);
        return ret;
    }
    /**
     * the gradings: four numbers a patch (its corner, its size, in mesh steps), and their three surfaces one after another
     * @param {number} x0
     * @param {number} y1
     * @param {number} res
     * @param {Int32Array} at
     * @param {Float32Array} z
     */
    grade(x0, y1, res, at, z) {
        const ptr0 = passArray32ToWasm0(at, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(z, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        wasm.groundterrain_grade(this.__wbg_ptr, x0, y1, res, ptr0, len0, ptr1, len1);
    }
    /**
     * @param {number} x
     * @param {number} y
     * @returns {number}
     */
    height_at(x, y) {
        const ret = wasm.groundterrain_height_at(this.__wbg_ptr, x, y);
        return ret;
    }
    /**
     * `n` points' heights (x, y pairs in the room) into the answer: heightAt, or with `unsculpted` the ground without the
     * editor's sculpting
     * @param {number} n
     * @param {boolean} unsculpted
     */
    heights(n, unsculpted) {
        wasm.groundterrain_heights(this.__wbg_ptr, n, unsculpted);
    }
    /**
     * @param {number} x
     * @param {number} y
     * @returns {number}
     */
    high_at(x, y) {
        const ret = wasm.groundterrain_high_at(this.__wbg_ptr, x, y);
        return ret;
    }
    /**
     * the ground laid flat under a chunk's roads (drape.rs level_chunk; empty: nothing moves)
     * @param {number} i0
     * @param {number} j0
     * @param {Uint8Array} mask
     * @returns {Float32Array}
     */
    level_chunk(i0, j0, mask) {
        const ptr0 = passArray8ToWasm0(mask, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.groundterrain_level_chunk(this.__wbg_ptr, i0, j0, ptr0, len0);
        var v2 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v2;
    }
    /**
     * where a heightmap lies (0 the detail one, 1 the ring), so a worker keeps no other copy of it
     * @param {number} which
     * @returns {number}
     */
    map_ptr(which) {
        const ret = wasm.groundterrain_map_ptr(this.__wbg_ptr, which);
        return ret >>> 0;
    }
    /**
     * @param {number} x
     * @param {number} y
     * @returns {number}
     */
    natural_at(x, y) {
        const ret = wasm.groundterrain_natural_at(this.__wbg_ptr, x, y);
        return ret;
    }
    /**
     * the heightmaps (north-first rows of 16-bit numbers: metres are `off` + n x `step`), each with its bounds (west,
     * south, east, north) and spacing
     * @param {Uint16Array} detail
     * @param {number} dw
     * @param {number} dh
     * @param {Float64Array} db
     * @param {number} dres
     * @param {Uint16Array} ring
     * @param {number} rw
     * @param {number} rh
     * @param {Float64Array} rb
     * @param {number} rres
     * @param {number} off
     * @param {number} step
     */
    constructor(detail, dw, dh, db, dres, ring, rw, rh, rb, rres, off, step) {
        const ptr0 = passArray16ToWasm0(detail, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF64ToWasm0(db, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray16ToWasm0(ring, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArrayF64ToWasm0(rb, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ret = wasm.groundterrain_new(ptr0, len0, dw, dh, ptr1, len1, dres, ptr2, len2, rw, rh, ptr3, len3, rres, off, step);
        this.__wbg_ptr = ret;
        GroundTerrainFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    no_bed() {
        wasm.groundterrain_no_bed(this.__wbg_ptr);
    }
    /**
     * where the last batch's answer lies
     * @returns {number}
     */
    out_ptr() {
        const ret = wasm.groundterrain_out_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * room for a batch of `n` numbers: where to write them
     * @param {number} n
     * @returns {number}
     */
    room(n) {
        const ret = wasm.groundterrain_room(this.__wbg_ptr, n);
        return ret >>> 0;
    }
    /**
     * rows of a heightmap from `j0` changed
     * @param {number} which
     * @param {number} j0
     * @param {Uint16Array} z
     */
    rows(which, j0, z) {
        const ptr0 = passArray16ToWasm0(z, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.groundterrain_rows(this.__wbg_ptr, which, j0, ptr0, len0);
    }
    /**
     * @param {number} which
     * @param {number} x
     * @param {number} y
     * @returns {number}
     */
    sample(which, x, y) {
        const ret = wasm.groundterrain_sample(this.__wbg_ptr, which, x, y);
        return ret;
    }
    /**
     * metres sculpted at (x, y); the highest raise and the deepest cut of any tile so far
     * @param {number} x
     * @param {number} y
     * @returns {number}
     */
    sculpt_at(x, y) {
        const ret = wasm.groundterrain_sculpt_at(this.__wbg_ptr, x, y);
        return ret;
    }
    /**
     * @returns {number}
     */
    sculpt_down() {
        const ret = wasm.groundterrain_sculpt_down(this.__wbg_ptr);
        return ret;
    }
    /**
     * the editor's sculpting: its grid of blocks, no block sculpted yet (`gx` 0: no sculpting)
     * @param {number} x0
     * @param {number} y0
     * @param {number} chunk
     * @param {number} gx
     * @param {number} gy
     */
    sculpt(x0, y0, chunk, gx, gy) {
        wasm.groundterrain_sculpt(this.__wbg_ptr, x0, y0, chunk, gx, gy);
    }
    /**
     * a block's tile (empty: not sculpted)
     * @param {number} ci
     * @param {number} cj
     * @param {Float32Array} z
     */
    sculpt_tile(ci, cj, z) {
        const ptr0 = passArrayF32ToWasm0(z, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.groundterrain_sculpt_tile(this.__wbg_ptr, ci, cj, ptr0, len0);
    }
    /**
     * @returns {number}
     */
    sculpt_up() {
        const ret = wasm.groundterrain_sculpt_up(this.__wbg_ptr);
        return ret;
    }
    /**
     * @param {number} x
     * @param {number} y
     * @returns {number}
     */
    unsculpted_at(x, y) {
        const ret = wasm.groundterrain_unsculpted_at(this.__wbg_ptr, x, y);
        return ret;
    }
}
if (Symbol.dispose) GroundTerrain.prototype[Symbol.dispose] = GroundTerrain.prototype.free;

export class Landmark {
    static __wrap(ptr) {
        const obj = Object.create(Landmark.prototype);
        obj.__wbg_ptr = ptr;
        LandmarkFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        LandmarkFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_landmark_free(ptr, 0);
    }
    /**
     * Where everything lies in this module's memory: the ground's level, the triangles drawn; ten numbers for the
     * opaque, the glass and the clear mesh (vertices; where the positions, normals, texture coordinates, colours and
     * `extra` begin; the bounding sphere), all 0 where there is none; and sixteen a shape (the ten, its copies, where
     * their matrices begin, the sphere round them all)
     * @returns {Float64Array}
     */
    info() {
        const ret = wasm.landmark_info(this.__wbg_ptr);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * The model's lamps' light worked into it (`rows`: LAMP floats each, in the scene; `off`: how far from true it may be
     * between two corners, of 1): its opaque mesh has more triangles after, so `info` is read after this.
     * @param {Float32Array} rows
     * @param {number} off
     */
    lamps(rows, off) {
        const ptr0 = passArrayF32ToWasm0(rows, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.landmark_lamps(this.__wbg_ptr, ptr0, len0, off);
    }
    /**
     * the model on level ground at `h`
     * @param {Uint8Array} bin
     * @param {Float64Array} objs
     * @param {Int32Array} prims
     * @param {Int32Array} shapes
     * @param {Uint8Array} mid
     * @param {Float64Array} at
     * @param {number} h
     * @returns {Landmark}
     */
    static level(bin, objs, prims, shapes, mid, at, h) {
        const ptr0 = passArray8ToWasm0(bin, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF64ToWasm0(objs, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray32ToWasm0(prims, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArray32ToWasm0(shapes, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ptr4 = passArray8ToWasm0(mid, wasm.__wbindgen_malloc);
        const len4 = WASM_VECTOR_LEN;
        const ptr5 = passArrayF64ToWasm0(at, wasm.__wbindgen_malloc);
        const len5 = WASM_VECTOR_LEN;
        const ret = wasm.landmark_level(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, ptr5, len5, h);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return Landmark.__wrap(ret[0]);
    }
    /**
     * the model on the terrain. `bin`: the file's binary part; `mid`: a byte a ground group, 1 for one that stands on the
     * mean ground under it; `at`: the anchor (east, north), where its ground level is taken (from the anchor), the metres
     * of a course of thatch
     * @param {Uint8Array} bin
     * @param {Float64Array} objs
     * @param {Int32Array} prims
     * @param {Int32Array} shapes
     * @param {Uint8Array} mid
     * @param {Float64Array} at
     * @param {GroundTerrain} t
     * @returns {Landmark}
     */
    static on(bin, objs, prims, shapes, mid, at, t) {
        const ptr0 = passArray8ToWasm0(bin, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF64ToWasm0(objs, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray32ToWasm0(prims, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArray32ToWasm0(shapes, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ptr4 = passArray8ToWasm0(mid, wasm.__wbindgen_malloc);
        const len4 = WASM_VECTOR_LEN;
        const ptr5 = passArrayF64ToWasm0(at, wasm.__wbindgen_malloc);
        const len5 = WASM_VECTOR_LEN;
        _assertClass(t, GroundTerrain);
        const ret = wasm.landmark_on(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, ptr5, len5, t.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return Landmark.__wrap(ret[0]);
    }
}
if (Symbol.dispose) Landmark.prototype[Symbol.dispose] = Landmark.prototype.free;

/**
 * A bar's fittings as one mesh for the GPU: positions as four 16-bit whole numbers (the fourth unused), normals as four
 * signed bytes, texture coordinates as two half floats, aCol and aPbr. A position times `step` is metres from
 * (`x`, the model's ground, `z`), the bar's middle in the model's own frame.
 *
 * aPbr's third byte is free: no hand-built model says how shaded a corner is (`_o`), so it is 255 in all of them. It is
 * kept for the light of the bar's own lamps on the vertex at night, the wrong way round (255 none), so that a mesh
 * nothing was worked out for looks as it did. The lists stay here until the page's side has copied them: a pass over
 * `pos`, `nrm` and `pbr` after `read` needs no second reading.
 */
export class NearKit {
    static __wrap(ptr) {
        const obj = Object.create(NearKit.prototype);
        obj.__wbg_ptr = ptr;
        NearKitFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        NearKitFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_nearkit_free(ptr, 0);
    }
    /**
     * @returns {number}
     */
    col_ptr() {
        const ret = wasm.nearkit_col_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * how many of the indices are what shows from afar: the first
     * @returns {number}
     */
    far() {
        const ret = wasm.nearkit_far(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    idx_ptr() {
        const ret = wasm.nearkit_idx_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    indices() {
        const ret = wasm.nearkit_indices(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    nrm_ptr() {
        const ret = wasm.nearkit_nrm_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    pbr_ptr() {
        const ret = wasm.nearkit_pbr_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    pos_ptr() {
        const ret = wasm.nearkit_pos_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * a bar's file (unzipped) read and set out; nothing where it is not one
     * @param {Uint8Array} file
     * @returns {NearKit | undefined}
     */
    static read(file) {
        const ptr0 = passArray8ToWasm0(file, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.nearkit_read(ptr0, len0);
        return ret === 0 ? undefined : NearKit.__wrap(ret);
    }
    /**
     * two bytes an index, or four
     * @returns {boolean}
     */
    short() {
        const ret = wasm.nearkit_short(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * @returns {number}
     */
    step() {
        const ret = wasm.nearkit_step(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    uv_ptr() {
        const ret = wasm.nearkit_uv_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    verts() {
        const ret = wasm.nearkit_verts(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    x() {
        const ret = wasm.nearkit_x(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    z() {
        const ret = wasm.nearkit_z(this.__wbg_ptr);
        return ret;
    }
}
if (Symbol.dispose) NearKit.prototype[Symbol.dispose] = NearKit.prototype.free;

/**
 * one a worker, its buffers kept
 */
export class PlainShells {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        PlainShellsFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_plainshells_free(ptr, 0);
    }
    /**
     * a chunk's mesh, its middle here; `near`: its open buildings' and stations' near one
     * @param {number} x
     * @param {number} y
     * @param {boolean} near
     */
    begin(x, y, near) {
        wasm.plainshells_begin(this.__wbg_ptr, x, y, near);
    }
    /**
     * the box round it: east, up, south, the least and the most
     * @returns {Float32Array}
     */
    bounds() {
        const ret = wasm.plainshells_bounds(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * The chunk's buildings: the pack's columns (solids.rs `buildings` has the first), `mark` (SKIP and the others),
     * `opens` the chunk's open buildings (ROW), `edits` as solids.rs has them; for a near mesh the chunk's solids file and
     * its triangles' colours (RGB565 each). -1: a file that is not one
     * @param {GroundTerrain} g
     * @param {number} quant
     * @param {Uint8Array} kind
     * @param {Uint16Array} h
     * @param {Uint16Array} minh
     * @param {Uint8Array} rings
     * @param {Uint16Array} len
     * @param {Int32Array} verts
     * @param {Uint8Array} flags
     * @param {Uint32Array} key
     * @param {Uint8Array} roof
     * @param {Uint16Array} col
     * @param {Uint16Array} rcol
     * @param {Uint8Array} mark
     * @param {Float64Array} opens
     * @param {Float64Array} edits
     * @param {Uint8Array} file
     * @param {Uint16Array} paint
     * @returns {number}
     */
    buildings(g, quant, kind, h, minh, rings, len, verts, flags, key, roof, col, rcol, mark, opens, edits, file, paint) {
        _assertClass(g, GroundTerrain);
        const ptr0 = passArray8ToWasm0(kind, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray16ToWasm0(h, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray16ToWasm0(minh, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArray8ToWasm0(rings, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ptr4 = passArray16ToWasm0(len, wasm.__wbindgen_malloc);
        const len4 = WASM_VECTOR_LEN;
        const ptr5 = passArray32ToWasm0(verts, wasm.__wbindgen_malloc);
        const len5 = WASM_VECTOR_LEN;
        const ptr6 = passArray8ToWasm0(flags, wasm.__wbindgen_malloc);
        const len6 = WASM_VECTOR_LEN;
        const ptr7 = passArray32ToWasm0(key, wasm.__wbindgen_malloc);
        const len7 = WASM_VECTOR_LEN;
        const ptr8 = passArray8ToWasm0(roof, wasm.__wbindgen_malloc);
        const len8 = WASM_VECTOR_LEN;
        const ptr9 = passArray16ToWasm0(col, wasm.__wbindgen_malloc);
        const len9 = WASM_VECTOR_LEN;
        const ptr10 = passArray16ToWasm0(rcol, wasm.__wbindgen_malloc);
        const len10 = WASM_VECTOR_LEN;
        const ptr11 = passArray8ToWasm0(mark, wasm.__wbindgen_malloc);
        const len11 = WASM_VECTOR_LEN;
        const ptr12 = passArrayF64ToWasm0(opens, wasm.__wbindgen_malloc);
        const len12 = WASM_VECTOR_LEN;
        const ptr13 = passArrayF64ToWasm0(edits, wasm.__wbindgen_malloc);
        const len13 = WASM_VECTOR_LEN;
        const ptr14 = passArray8ToWasm0(file, wasm.__wbindgen_malloc);
        const len14 = WASM_VECTOR_LEN;
        const ptr15 = passArray16ToWasm0(paint, wasm.__wbindgen_malloc);
        const len15 = WASM_VECTOR_LEN;
        const ret = wasm.plainshells_buildings(this.__wbg_ptr, g.__wbg_ptr, quant, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, ptr5, len5, ptr6, len6, ptr7, len7, ptr8, len8, ptr9, len9, ptr10, len10, ptr11, len11, ptr12, len12, ptr13, len13, ptr14, len14, ptr15, len15);
        return ret;
    }
    /**
     * Where the mesh lies: the positions, the facade numbers, the colours (three bytes a corner, four in a near mesh) and
     * the indices, each with how many numbers; whether those are 16 bits; how many of them are the open buildings' blocks;
     * how many buildings; and a near mesh's boxes, four numbers a corner
     * @returns {number}
     */
    finish() {
        const ret = wasm.plainshells_finish(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the buildings whose blocks come first, by their numbers in the slice
     * @returns {Uint32Array}
     */
    heads() {
        const ret = wasm.plainshells_heads(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * `counts`: how many colours each list has, `colours`: theirs one after another; `lut`: the 32 levels of a tagged
     * colour's red and blue, then the 64 of its green
     * @param {Uint8Array} colours
     * @param {Uint8Array} counts
     * @param {Uint8Array} lut
     */
    constructor(colours, counts, lut) {
        const ptr0 = passArray8ToWasm0(colours, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray8ToWasm0(counts, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray8ToWasm0(lut, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ret = wasm.plainshells_new(ptr0, len0, ptr1, len1, ptr2, len2);
        this.__wbg_ptr = ret;
        PlainShellsFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * The fuel stations whose canopies stand in the chunk (a near mesh's), from their rows (src/fuel/row.ts)
     * @param {GroundTerrain} g
     * @param {Float64Array} rows
     */
    stations(g, rows) {
        _assertClass(g, GroundTerrain);
        const ptr0 = passArrayF64ToWasm0(rows, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.plainshells_stations(this.__wbg_ptr, g.__wbg_ptr, ptr0, len0);
    }
}
if (Symbol.dispose) PlainShells.prototype[Symbol.dispose] = PlainShells.prototype.free;

/**
 * the crossings for the page's side (src/rail/crossings.ts Crossings)
 */
export class RailCrossings {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        RailCrossingsFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_railcrossings_free(ptr, 0);
    }
    /**
     * @returns {Float64Array}
     */
    boxes() {
        const ret = wasm.railcrossings_boxes(this.__wbg_ptr);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * @param {number} i
     * @param {number} s
     * @returns {Float64Array}
     */
    dir(i, s) {
        const ret = wasm.railcrossings_dir(this.__wbg_ptr, i, s);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * @param {number} x
     * @param {number} y
     * @returns {number}
     */
    drop_at(x, y) {
        const ret = wasm.railcrossings_drop_at(this.__wbg_ptr, x, y);
        return ret;
    }
    /**
     * @param {number} x
     * @param {number} y
     * @returns {number}
     */
    lift_at(x, y) {
        const ret = wasm.railcrossings_lift_at(this.__wbg_ptr, x, y);
        return ret;
    }
    /**
     * @param {Float64Array} f
     * @param {number} n
     */
    constructor(f, n) {
        const ptr0 = passArrayF64ToWasm0(f, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.railcrossings_new(ptr0, len0, n);
        this.__wbg_ptr = ret;
        RailCrossingsFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @param {number} x
     * @param {number} y
     * @param {number} pad
     * @returns {boolean}
     */
    on_track(x, y, pad) {
        const ret = wasm.railcrossings_on_track(this.__wbg_ptr, x, y, pad);
        return ret !== 0;
    }
    /**
     * @param {number} i
     * @param {number} s
     * @param {number} d
     * @returns {Float64Array}
     */
    point(i, s, d) {
        const ret = wasm.railcrossings_point(this.__wbg_ptr, i, s, d);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * eight numbers a crossing: the road's extent (a, b), the skew, how far the table reaches, its middle, half the road's
     * extent along the track, how long before a train it is shut
     * @returns {Float64Array}
     */
    rows() {
        const ret = wasm.railcrossings_rows(this.__wbg_ptr);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * @param {number} i
     * @returns {Float64Array}
     */
    strip(i) {
        const ret = wasm.railcrossings_strip(this.__wbg_ptr, i);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * the crossings whose middle is in the box
     * @param {number} x0
     * @param {number} y0
     * @param {number} x1
     * @param {number} y1
     * @returns {Uint32Array}
     */
    within(x0, y0, x1, y1) {
        const ret = wasm.railcrossings_within(this.__wbg_ptr, x0, y0, x1, y1);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
}
if (Symbol.dispose) RailCrossings.prototype[Symbol.dispose] = RailCrossings.prototype.free;

/**
 * a road chunk's collision as it is made: one a worker
 */
export class RoadCollide {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        RoadCollideFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_roadcollide_free(ptr, 0);
    }
    /**
     * the next chunk, its middle here
     * @param {number} x
     * @param {number} y
     */
    begin(x, y) {
        wasm.roadcollide_begin(this.__wbg_ptr, x, y);
    }
    /**
     * the ground cut across the cuttings' edges and over the open drains (staged doubles: `no` numbers of openings, each
     * how many corners and their x, y; `nt` of what is in them, nine a triangle), and laid again where it is sculpted
     * @param {GroundMesh} g
     * @param {number} no
     * @param {number} nt
     */
    cuts(g, no, nt) {
        _assertClass(g, GroundMesh);
        wasm.roadcollide_cuts(this.__wbg_ptr, g.__wbg_ptr, no, nt);
    }
    /**
     * everything as pieces (Out): where the pieces' rows, the corners and the indices lie, and the cells cut (a cell's row,
     * column and which triangles, ((row << 8 | column) << 2 | which)); each with how many numbers
     * @returns {number}
     */
    finish() {
        const ret = wasm.roadcollide_finish(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * A staged hand-built model's collision (`np` floats of places then as many of normals; a colour of four bytes a
     * corner), the triangles whose middles lie in this chunk: the ones painted green (a deck, a ramp, a walkway) or,
     * unpainted, facing up are driven on, the ones painted red or not facing up are solid (piers, parapets, walls)
     * @param {number} np
     */
    model(np) {
        wasm.roadcollide_model(this.__wbg_ptr, np);
    }
    constructor() {
        const ret = wasm.roadcollide_new();
        this.__wbg_ptr = ret;
        RoadCollideFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * the triangles of a staged drawn mesh (`np` floats of places, three.js axes, and `ni` indices) that rise `rise` over
     * the ground drawn under them (the heightfield's triangles: what lies on it already collides as the heightfield)
     * @param {GroundMesh} g
     * @param {number} np
     * @param {number} ni
     * @param {number} rise
     */
    raised(g, np, ni, rise) {
        _assertClass(g, GroundMesh);
        wasm.roadcollide_raised(this.__wbg_ptr, g.__wbg_ptr, np, ni, rise);
    }
    /**
     * room for `nf` floats, `ni` whole numbers, `nd` doubles and `nb` bytes: where each lies, in that order
     * @param {number} nf
     * @param {number} ni
     * @param {number} nd
     * @param {number} nb
     * @returns {number}
     */
    room(nf, ni, nd, nb) {
        const ret = wasm.roadcollide_room(this.__wbg_ptr, nf, ni, nd, nb);
        return ret >>> 0;
    }
}
if (Symbol.dispose) RoadCollide.prototype[Symbol.dispose] = RoadCollide.prototype.free;

export class RoadKernel {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        RoadKernelFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_roadkernel_free(ptr, 0);
    }
    /**
     * along `n` staged points: a guardrail (0) or a median barrier (1), broken either side of a railway crossing's track, as
     * the drains are (the train runs through), or a slab over a drain `hw` either side (2)
     * @param {GroundMesh} g
     * @param {number} n
     * @param {number} what
     * @param {number} hw
     */
    along(g, n, what, hw) {
        _assertClass(g, GroundMesh);
        wasm.roadkernel_along(this.__wbg_ptr, g.__wbg_ptr, n, what, hw);
    }
    /**
     * list `slot` of surfaces: `n` staged, each its number then its rings
     * @param {number} slot
     * @param {number} n
     */
    areas(slot, n) {
        wasm.roadkernel_areas(this.__wbg_ptr, slot, n);
    }
    /**
     * an arrow from the first of `n` staged points to the last
     * @param {GroundMesh} g
     * @param {number} n
     * @param {number} hw
     * @param {number} kind
     * @param {number} fade
     * @param {number} size
     * @param {number} base
     * @param {boolean} keep
     * @returns {number}
     */
    arrow(g, n, hw, kind, fade, size, base, keep) {
        _assertClass(g, GroundMesh);
        const ret = wasm.roadkernel_arrow(this.__wbg_ptr, g.__wbg_ptr, n, hw, kind, fade, size, base, keep);
        return ret >>> 0;
    }
    /**
     * The chunk's carriageways' centre lines, which the road shader draws its wear by: metres along the way (running on
     * across chunk borders), offset from the centre line (left of travel positive) and the half width, with the lanes,
     * traffic level, wear and seed as the colour. `n` staged: points, half width, the colour (3), metres along at the first
     * point, then the points. A look set on the road, or on a stretch of it, takes the line in parts, each in its look; the
     * rank stays, so the road still runs through its junctions as it did. `rows`, four a look: its traffic, wear, seed (no
     * number: the road's own) and dust as the fourth road coordinate carries it (0: the city's)
     * @param {number} n
     * @param {RoadLooks} looks
     * @param {Float64Array} rows
     */
    axes(n, looks, rows) {
        _assertClass(looks, RoadLooks);
        const ptr0 = passArrayF64ToWasm0(rows, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.roadkernel_axes(this.__wbg_ptr, n, looks.__wbg_ptr, ptr0, len0);
    }
    /**
     * The ground laid flat under `n` staged rings (each a surface's) in the chunk of the bounds given, whose corner is the
     * terrain's mesh corner (i0, j0), and level with the rails at the sunk crossings; where its tile lies (none: it is as it
     * is)
     * @param {GroundTerrain} g
     * @param {number} n
     * @param {number} i0
     * @param {number} j0
     * @param {number} x0
     * @param {number} y0
     * @param {number} x1
     * @param {number} y1
     * @returns {number}
     */
    bed(g, n, i0, j0, x0, y0, x1, y1) {
        _assertClass(g, GroundTerrain);
        const ret = wasm.roadkernel_bed(this.__wbg_ptr, g.__wbg_ptr, n, i0, j0, x0, y0, x1, y1);
        return ret >>> 0;
    }
    /**
     * the railway's bridges, banks and ballast (rail.rs; `n` staged records) ...
     * @param {GroundMesh} g
     * @param {number} n
     * @param {number} base
     * @returns {number}
     */
    beds(g, n, base) {
        _assertClass(g, GroundMesh);
        const ret = wasm.roadkernel_beds(this.__wbg_ptr, g.__wbg_ptr, n, base);
        return ret >>> 0;
    }
    /**
     * a chunk: its bounds, and whether its block is sculpted; nothing else reaching it yet
     * @param {number} x0
     * @param {number} y0
     * @param {number} x1
     * @param {number} y1
     * @param {boolean} fine
     */
    begin(x0, y0, x1, y1, fine) {
        wasm.roadkernel_begin(this.__wbg_ptr, x0, y0, x1, y1, fine);
    }
    /**
     * the staged rings cut to the chunk, in their place; whether anything is left of them
     * @returns {boolean}
     */
    clip() {
        const ret = wasm.roadkernel_clip(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * the level crossings from now on (none: they are off)
     * @param {RailCrossings} x
     */
    crossings(x) {
        _assertClass(x, RailCrossings);
        wasm.roadkernel_crossings(this.__wbg_ptr, x.__wbg_ptr);
    }
    /**
     * which of the chunk's neighbours the crossings' tables laid in it reach into (xing.rs `reach`), and 16 where it lays
     * any
     * @returns {number}
     */
    crossings_here() {
        const ret = wasm.roadkernel_crossings_here(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * `n` staged areas (rings each) that cut the city's surfaces away, and after the first `before` of them what the level
     * crossings cut (`rails`: 1 their tables, 2 the sidewalks' strips of track); whether any is near
     * @param {number} n
     * @param {number} before
     * @param {number} rails
     * @returns {boolean}
     */
    cut(n, before, rails) {
        const ret = wasm.roadkernel_cut(this.__wbg_ptr, n, before, rails);
        return ret !== 0;
    }
    /**
     * the chunk's elevated roads (decks.rs; `n` staged records, the chunk's centre, the pack's quantum): where three
     * batches lie, the decks, those over an open drain, and their paint
     * @param {GroundMesh} g
     * @param {number} n
     * @param {number} ox
     * @param {number} oy
     * @param {number} q
     * @param {boolean} replaced
     * @param {boolean} all
     * @param {number} solid
     * @param {number} up
     * @param {number} paint
     * @param {boolean} keep
     * @returns {number}
     */
    decks(g, n, ox, oy, q, replaced, all, solid, up, paint, keep) {
        _assertClass(g, GroundMesh);
        const ret = wasm.roadkernel_decks(this.__wbg_ptr, g.__wbg_ptr, n, ox, oy, q, replaced, all, solid, up, paint, keep);
        return ret >>> 0;
    }
    /**
     * `flags`: 1 the concrete library, 2 covered drains' traced tops, 4 road wear, 8 the drains as collision
     * @param {number} flags
     * @param {number} solid
     * @param {number} mask
     * @param {number} conc
     * @param {number} cover
     */
    detail(flags, solid, mask, conc, cover) {
        wasm.roadkernel_detail(this.__wbg_ptr, flags, solid, mask, conc, cover);
    }
    /**
     * A city drain along `n` staged points: open (kind 0), covered (1, `cover` the editor's kind a stretch) or a ditch (2),
     * stopped either side of a railway crossing (a culvert carries it under the track)
     * @param {GroundMesh} g
     * @param {number} n
     * @param {number} hw
     * @param {number} k
     * @param {number} kind
     * @param {Uint8Array} cover
     */
    drain(g, n, hw, k, kind, cover) {
        _assertClass(g, GroundMesh);
        const ptr0 = passArray8ToWasm0(cover, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.roadkernel_drain(this.__wbg_ptr, g.__wbg_ptr, n, hw, k, kind, ptr0, len0);
    }
    /**
     * the floor of an open drain under (x, y) (NaN: none), on the ground as a chunk's roads lie on it ...
     * @param {GroundMesh} g
     * @param {number} x
     * @param {number} y
     * @param {boolean} fine
     * @param {boolean} high
     * @returns {number}
     */
    drain_floor(g, x, y, fine, high) {
        _assertClass(g, GroundMesh);
        const ret = wasm.roadkernel_drain_floor(this.__wbg_ptr, g.__wbg_ptr, x, y, fine, high);
        return ret;
    }
    /**
     * ... or as it is, where a chunk has none
     * @param {GroundTerrain} g
     * @param {number} x
     * @param {number} y
     * @returns {number}
     */
    drain_floor_bare(g, x, y) {
        _assertClass(g, GroundTerrain);
        const ret = wasm.roadkernel_drain_floor_bare(this.__wbg_ptr, g.__wbg_ptr, x, y);
        return ret;
    }
    /**
     * the open drains from now on (drains.rs)
     * @param {Float64Array} rows
     */
    drains(rows) {
        const ptr0 = passArrayF64ToWasm0(rows, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.roadkernel_drains(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * A road drain made in the editor of the city's, merged or broken apart (`gaps`): its part in the chunk, built as the
     * city's are, capped only at its own ends; slabs each by the chunk its start is in
     * @param {GroundMesh} g
     * @param {number} n
     * @param {Uint32Array} gaps
     * @param {number} hw
     * @param {number} k
     * @param {number} kind
     * @param {Uint8Array} cover
     */
    drawn_drain(g, n, gaps, hw, k, kind, cover) {
        _assertClass(g, GroundMesh);
        const ptr0 = passArray32ToWasm0(gaps, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray8ToWasm0(cover, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        wasm.roadkernel_drawn_drain(this.__wbg_ptr, g.__wbg_ptr, n, ptr0, len0, hw, k, kind, ptr1, len1);
    }
    /**
     * a kerb drawn or made in the editor along `n` staged points, in parts where it has `gaps`: its part in the chunk
     * @param {GroundMesh} g
     * @param {number} n
     * @param {Uint32Array} gaps
     * @param {number} paint
     * @param {Uint32Array} nodes
     */
    drawn_kerb(g, n, gaps, paint, nodes) {
        _assertClass(g, GroundMesh);
        const ptr0 = passArray32ToWasm0(gaps, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(nodes, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        wasm.roadkernel_drawn_kerb(this.__wbg_ptr, g.__wbg_ptr, n, ptr0, len0, paint, ptr1, len1);
    }
    /**
     * a line of paint drawn in the editor along `n` staged points (in parts where it has `gaps`): its part in the chunk
     * @param {GroundMesh} g
     * @param {number} n
     * @param {Uint32Array} gaps
     * @param {number} hw
     * @param {number} kind
     * @param {number} fade
     * @param {number} size
     * @param {number} seed
     * @param {number} base
     * @param {boolean} keep
     * @returns {number}
     */
    drawn_paint(g, n, gaps, hw, kind, fade, size, seed, base, keep) {
        _assertClass(g, GroundMesh);
        const ptr0 = passArray32ToWasm0(gaps, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.roadkernel_drawn_paint(this.__wbg_ptr, g.__wbg_ptr, n, ptr0, len0, hw, kind, fade, size, seed, base, keep);
        return ret >>> 0;
    }
    /**
     * A speed ramp on a road drawn in the editor (src/workers/drawnRoads.ts), across it at (x, y), where it runs (tx, ty):
     * the paved table in the look given, on the road's top (`lift` over the ground), from edge to edge (`half` m either
     * side), or in two where a raised median parts it (`median` m either side: 0 none); where its batch lies. The answer:
     * how far it reaches along and across, then its signs, `edge` m from its middle to the road's edge (x, y, the ground,
     * head each; `ramps`: where the road's are)
     * @param {GroundTerrain} g
     * @param {number} lift
     * @param {number} x
     * @param {number} y
     * @param {number} tx
     * @param {number} ty
     * @param {Float64Array} look
     * @param {number} half
     * @param {number} median
     * @param {number} edge
     * @param {number} seed
     * @param {Float64Array} near
     * @returns {number}
     */
    drawn_ramp(g, lift, x, y, tx, ty, look, half, median, edge, seed, near) {
        _assertClass(g, GroundTerrain);
        const ptr0 = passArrayF64ToWasm0(look, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF64ToWasm0(near, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.roadkernel_drawn_ramp(this.__wbg_ptr, g.__wbg_ptr, lift, x, y, tx, ty, ptr0, len0, half, median, edge, seed, ptr1, len1);
        return ret >>> 0;
    }
    /**
     * the dropped kerbs (drops.ts rows)
     * @param {Float64Array} rows
     */
    drops(rows) {
        const ptr0 = passArrayF64ToWasm0(rows, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.roadkernel_drops(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * dust on the edges of the staged surface, number `k` of list 0; `spill`: not where a surface of list 1 lies beside it
     * @param {GroundMesh} g
     * @param {number} k
     * @param {number} earth
     * @param {boolean} spill
     * @param {RoadLooks} looks
     * @param {Float64Array} rows
     * @param {number} base
     * @param {boolean} keep
     * @returns {number}
     */
    dust(g, k, earth, spill, looks, rows, base, keep) {
        _assertClass(g, GroundMesh);
        _assertClass(looks, RoadLooks);
        const ptr0 = passArrayF64ToWasm0(rows, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.roadkernel_dust(this.__wbg_ptr, g.__wbg_ptr, k, earth, spill, looks.__wbg_ptr, ptr0, len0, base, keep);
        return ret >>> 0;
    }
    /**
     * The real edges of the carriageways in list 0, for the dust that gathers against them: not the chunk's borders, not
     * seams with another road's surface, not an edge a reshaped kerb has left (`n` staged fills); then the reshaped
     * kerbs' new lines (`more`: x0, y0, x1, y1 each)
     * @param {number} n
     * @param {Float64Array} more
     */
    edges(n, more) {
        const ptr0 = passArrayF64ToWasm0(more, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.roadkernel_edges(this.__wbg_ptr, n, ptr0, len0);
    }
    /**
     * the planes a look set on a road ends at (RoadLooks.ends)
     * @param {Float64Array} e
     */
    ends(e) {
        const ptr0 = passArrayF64ToWasm0(e, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.roadkernel_ends(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * the side faces of a raised surface `lift` m up (the staged rings), from under the ground to its top, the top lowered
     * where a dropped kerb lowers the surface. With `cut`, the city's: only outside the surfaces drawn over it, and along
     * the edges of those cutting through it
     * @param {GroundMesh} g
     * @param {number} lift
     * @param {boolean} cut
     */
    faces(g, lift, cut) {
        _assertClass(g, GroundMesh);
        wasm.roadkernel_faces(this.__wbg_ptr, g.__wbg_ptr, lift, cut);
    }
    /**
     * what the staged kerbs reshaped in the editor lay beside them (fills.rs), into the answer: how many numbers
     * @param {number} x0
     * @param {number} y0
     * @param {number} x1
     * @param {number} y1
     * @returns {number}
     */
    fills(x0, y0, x1, y1) {
        const ret = wasm.roadkernel_fills(this.__wbg_ptr, x0, y0, x1, y1);
        return ret >>> 0;
    }
    /**
     * The street furniture and the cables as staged (furn.rs `lay`), in the chunk about (ox, oy): where two batches lie, the
     * speed ramps and their paint, then the records, the cables and their cells, each a place and a length
     * @param {GroundMesh} g
     * @param {number} ox
     * @param {number} oy
     * @param {number} q
     * @param {number} seed
     * @param {number} solid
     * @param {number} paint
     * @param {boolean} keep
     * @returns {number}
     */
    furnish(g, ox, oy, q, seed, solid, paint, keep) {
        _assertClass(g, GroundMesh);
        const ret = wasm.roadkernel_furnish(this.__wbg_ptr, g.__wbg_ptr, ox, oy, q, seed, solid, paint, keep);
        return ret >>> 0;
    }
    /**
     * grates along a kerb or covers along a centre line of `n` staged points, each part between its `gaps` on its own (the
     * medians are list 2)
     * @param {GroundMesh} g
     * @param {number} n
     * @param {Uint32Array} gaps
     * @param {boolean} kerb
     * @param {boolean} own
     * @param {number} hl
     * @param {number} hw
     * @param {RoadLooks} looks
     * @param {Float64Array} rows
     * @param {number} base
     * @param {boolean} keep
     * @returns {number}
     */
    grates(g, n, gaps, kerb, own, hl, hw, looks, rows, base, keep) {
        _assertClass(g, GroundMesh);
        const ptr0 = passArray32ToWasm0(gaps, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        _assertClass(looks, RoadLooks);
        const ptr1 = passArrayF64ToWasm0(rows, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.roadkernel_grates(this.__wbg_ptr, g.__wbg_ptr, n, ptr0, len0, kerb, own, hl, hw, looks.__wbg_ptr, ptr1, len1, base, keep);
        return ret >>> 0;
    }
    /**
     * A hatched area, its outline `n` staged points: its part in the chunk draped on the ground, u along the whole area's
     * main axis and w across it, metres about its middle (so each chunk's part carries on the stripes of the next), and an
     * edge line round it, 0.15 m wide. `seed` below 0: the edge's by its place
     * @param {GroundMesh} g
     * @param {number} n
     * @param {number} fade
     * @param {number} seed
     * @param {number} size
     * @param {number} edge
     * @param {number} base
     * @param {boolean} keep
     * @returns {number}
     */
    hatch(g, n, fade, seed, size, edge, base, keep) {
        _assertClass(g, GroundMesh);
        const ret = wasm.roadkernel_hatch(this.__wbg_ptr, g.__wbg_ptr, n, fade, seed, size, edge, base, keep);
        return ret >>> 0;
    }
    /**
     * A city kerb along `n` staged points in `paint` (`set`: the editor's, over any look's), drain holes at `nodes`. Along a
     * road whose look was set, or a stretch of it: in parts, each in its side's paint and section, capped where the section
     * changes. `rows`, two a side of a look: its section, its paint (no number: the kerb's own)
     * @param {GroundMesh} g
     * @param {number} n
     * @param {number} paint
     * @param {boolean} set
     * @param {Uint32Array} nodes
     * @param {RoadLooks} looks
     * @param {Float64Array} rows
     */
    kerb(g, n, paint, set, nodes, looks, rows) {
        _assertClass(g, GroundMesh);
        const ptr0 = passArray32ToWasm0(nodes, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        _assertClass(looks, RoadLooks);
        const ptr1 = passArrayF64ToWasm0(rows, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        wasm.roadkernel_kerb(this.__wbg_ptr, g.__wbg_ptr, n, paint, set, ptr0, len0, looks.__wbg_ptr, ptr1, len1);
    }
    /**
     * the paint a city kerb has of its own (its line as the pack has it: `n` staged points): bare 0, yellow 1, white 2.
     * About one kerb line in five is painted in 1 m blocks (roundabouts, medians and junctions in the reference pass), and
     * those the pack says (`always`), from 12 m long
     * @param {number} n
     * @param {boolean} always
     * @returns {number}
     */
    kerb_paint(n, always) {
        const ret = wasm.roadkernel_kerb_paint(this.__wbg_ptr, n, always);
        return ret;
    }
    /**
     * the staged rings as a surface in one colour, or a worn carriageway (AXES)
     * @param {GroundMesh} g
     * @param {number} layer
     * @param {number} lift
     * @param {number} r
     * @param {number} gr
     * @param {number} b
     * @param {number} flags
     * @param {number} base
     * @returns {number}
     */
    lay(g, layer, lift, r, gr, b, flags, base) {
        _assertClass(g, GroundMesh);
        const ret = wasm.roadkernel_lay(this.__wbg_ptr, g.__wbg_ptr, layer, lift, r, gr, b, flags, base);
        return ret >>> 0;
    }
    /**
     * the tables of the level crossings whose middle is in the chunk, each laid whole (it may reach a few metres into the
     * next)
     * @param {GroundMesh} g
     * @param {number} base
     * @returns {number}
     */
    lay_crossings(g, base) {
        _assertClass(g, GroundMesh);
        const ret = wasm.roadkernel_lay_crossings(this.__wbg_ptr, g.__wbg_ptr, base);
        return ret >>> 0;
    }
    /**
     * ... piece by piece in the looks of the roads it lies along (surf.rs Paint::Looks), else as its place has it, along
     * its edges or (`main`) its main axis
     * @param {GroundMesh} g
     * @param {RoadLooks} looks
     * @param {number} mode
     * @param {Float64Array} rows
     * @param {number} layer
     * @param {number} lift
     * @param {boolean} main
     * @param {number} flags
     * @param {number} base
     * @returns {number}
     */
    lay_looks(g, looks, mode, rows, layer, lift, main, flags, base) {
        _assertClass(g, GroundMesh);
        _assertClass(looks, RoadLooks);
        const ptr0 = passArrayF64ToWasm0(rows, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.roadkernel_lay_looks(this.__wbg_ptr, g.__wbg_ptr, looks.__wbg_ptr, mode, ptr0, len0, layer, lift, main, flags, base);
        return ret >>> 0;
    }
    /**
     * ... in block paving: its design (a pattern that is no number: the one its place has), laid along its edges (`angle` no
     * number), along its main axis (infinite) or at an angle
     * @param {GroundMesh} g
     * @param {number} lift
     * @param {number} pattern
     * @param {number} scheme
     * @param {number} tone
     * @param {number} angle
     * @param {number} flags
     * @param {number} base
     * @returns {number}
     */
    lay_paved(g, lift, pattern, scheme, tone, angle, flags, base) {
        _assertClass(g, GroundMesh);
        const ret = wasm.roadkernel_lay_paved(this.__wbg_ptr, g.__wbg_ptr, lift, pattern, scheme, tone, angle, flags, base);
        return ret >>> 0;
    }
    /**
     * the concrete's look from here on (src/surface/look.ts packConcrete)
     * @param {Uint8Array} b
     */
    look(b) {
        const ptr0 = passArray8ToWasm0(b, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.roadkernel_look(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * Where what was made lies: the solid's and the mask's spans as `batch` has them (14 each), the concrete's (its places,
     * colours, three parts of the look, heights and faces, each with its length, its bounds' place, its vertices), the
     * covers' (places, where on it, params, indices, bounds, vertices), the pits' openings and insides
     * @returns {number}
     */
    made() {
        const ret = wasm.roadkernel_made(this.__wbg_ptr);
        return ret >>> 0;
    }
    constructor() {
        const ret = wasm.roadkernel_new();
        this.__wbg_ptr = ret;
        RoadKernelFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    no_crossings() {
        wasm.roadkernel_no_crossings(this.__wbg_ptr);
    }
    /**
     * whether (x, y) is on one of them (but number `but`)
     * @param {number} slot
     * @param {number} x
     * @param {number} y
     * @param {number} but
     * @returns {boolean}
     */
    on_area(slot, x, y, but) {
        const ret = wasm.roadkernel_on_area(this.__wbg_ptr, slot, x, y, but);
        return ret !== 0;
    }
    /**
     * @param {number} n
     * @returns {number}
     */
    open_rails(n) {
        const ret = wasm.roadkernel_open_rails(this.__wbg_ptr, n);
        return ret >>> 0;
    }
    /**
     * how many numbers the last answer has
     * @returns {number}
     */
    out_len() {
        const ret = wasm.roadkernel_out_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    out_ptr() {
        const ret = wasm.roadkernel_out_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * whether any of `n` staged points is within `r` m of an open drain's opening
     * @param {number} n
     * @param {number} r
     * @returns {boolean}
     */
    over_drain(n, r) {
        const ret = wasm.roadkernel_over_drain(this.__wbg_ptr, n, r);
        return ret !== 0;
    }
    /**
     * A line of the city's paint along `n` staged points: off the speed ramps, and in the looks set on its road. `seed`: the
     * line's, for how worn it is, from freshly repainted to almost gone; `across`: a stop line or a zebra, whole in its
     * road's look. `rows`, three a look: its paint's fade (no number: the line's own), whether it has ruts, whether its
     * centre lines are its class's (yellow: `centre`)
     * @param {GroundMesh} g
     * @param {number} n
     * @param {number} hw
     * @param {number} kind
     * @param {number} seed
     * @param {boolean} across
     * @param {boolean} centre
     * @param {RoadLooks} looks
     * @param {Float64Array} rows
     * @param {number} base
     * @param {boolean} keep
     * @returns {number}
     */
    paint(g, n, hw, kind, seed, across, centre, looks, rows, base, keep) {
        _assertClass(g, GroundMesh);
        _assertClass(looks, RoadLooks);
        const ptr0 = passArrayF64ToWasm0(rows, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.roadkernel_paint(this.__wbg_ptr, g.__wbg_ptr, n, hw, kind, seed, across, centre, looks.__wbg_ptr, ptr0, len0, base, keep);
        return ret >>> 0;
    }
    /**
     * the city's railways opened from now on at these places (middle x, y and half the way across), and `n` staged lines on the ground opened at them: how many they are then
     * @param {Float64Array} rows
     */
    rail_cuts(rows) {
        const ptr0 = passArrayF64ToWasm0(rows, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.roadkernel_rail_cuts(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * the speed ramps' looks from now on (src/workers/protocol.ts GenRamps: x, y, high, top, slope, across each)
     * @param {Float32Array} f
     */
    ramp_looks(f) {
        const ptr0 = passArrayF32ToWasm0(f, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.roadkernel_ramp_looks(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * The speed ramps near the chunk, which the lines along the road stop at (laid at the road's level, they showed through
     * the table; a stop line or a zebra on one is painted on it): `n` staged, each its kind, east, north, heading, and its
     * road's width
     * @param {number} n
     */
    ramps_near(n) {
        wasm.roadkernel_ramps_near(this.__wbg_ptr, n);
    }
    /**
     * a ribbon of paint along `n` staged points
     * @param {GroundMesh} g
     * @param {number} n
     * @param {number} hw
     * @param {number} kind
     * @param {number} fade
     * @param {number} size
     * @param {number} seed
     * @param {number} along0
     * @param {number} base
     * @param {boolean} keep
     * @returns {number}
     */
    ribbon(g, n, hw, kind, fade, size, seed, along0, base, keep) {
        _assertClass(g, GroundMesh);
        const ret = wasm.roadkernel_ribbon(this.__wbg_ptr, g.__wbg_ptr, n, hw, kind, fade, size, seed, along0, base, keep);
        return ret >>> 0;
    }
    /**
     * room for `n` numbers to be staged; where
     * @param {number} n
     * @returns {number}
     */
    room(n) {
        const ret = wasm.roadkernel_room(this.__wbg_ptr, n);
        return ret >>> 0;
    }
    /**
     * patches, holes, stains or puddles over the staged surface
     * @param {GroundMesh} g
     * @param {number} density
     * @param {number} seed
     * @param {boolean} fresh
     * @param {boolean} puddles
     * @param {RoadLooks} looks
     * @param {Float64Array} rows
     * @param {number} base
     * @param {boolean} keep
     * @returns {number}
     */
    scatter(g, density, seed, fresh, puddles, looks, rows, base, keep) {
        _assertClass(g, GroundMesh);
        _assertClass(looks, RoadLooks);
        const ptr0 = passArrayF64ToWasm0(rows, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.roadkernel_scatter(this.__wbg_ptr, g.__wbg_ptr, density, seed, fresh, puddles, looks.__wbg_ptr, ptr0, len0, base, keep);
        return ret >>> 0;
    }
    /**
     * the ballast shaped from now on, or as it was (Quality.ballast)
     * @param {boolean} on
     */
    shape_ballast(on) {
        wasm.roadkernel_shape_ballast(this.__wbg_ptr, on);
    }
    /**
     * ... and its plain sleepers and rails
     * @param {GroundMesh} g
     * @param {number} n
     * @param {number} base
     * @returns {number}
     */
    sleepers(g, n, base) {
        _assertClass(g, GroundMesh);
        const ret = wasm.roadkernel_sleepers(this.__wbg_ptr, g.__wbg_ptr, n, base);
        return ret >>> 0;
    }
    /**
     * the oil on the forecourts of these fuel stations (src/fuel/row.ts), as far as this chunk goes
     * @param {GroundMesh} g
     * @param {Float64Array} rows
     * @param {number} base
     * @param {boolean} keep
     * @returns {number}
     */
    stains(g, rows, base, keep) {
        _assertClass(g, GroundMesh);
        const ptr0 = passArrayF64ToWasm0(rows, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.roadkernel_stains(this.__wbg_ptr, g.__wbg_ptr, ptr0, len0, base, keep);
        return ret >>> 0;
    }
    /**
     * the wires of the city's pole looks (furn.rs): for each of the three how many, then across, over the foot, sag each
     * @param {Float64Array} a
     */
    wires(a) {
        const ptr0 = passArrayF64ToWasm0(a, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.roadkernel_wires(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * the placed structures' zones from now on (decks.rs Zones)
     * @param {Float64Array} rows
     */
    zones(rows) {
        const ptr0 = passArrayF64ToWasm0(rows, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.roadkernel_zones(this.__wbg_ptr, ptr0, len0);
    }
}
if (Symbol.dispose) RoadKernel.prototype[Symbol.dispose] = RoadKernel.prototype.free;

export class RoadLooks {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        RoadLooksFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_roadlooks_free(ptr, 0);
    }
    /**
     * the look at a point: twice its number, and 1 when right of its line; -1 none
     * @param {number} x
     * @param {number} y
     * @param {number} mode
     * @returns {number}
     */
    at(x, y, mode) {
        const ret = wasm.roadlooks_at(this.__wbg_ptr, x, y, mode);
        return ret;
    }
    /**
     * the ends of the looks' lines in the box: x, y, the way along the line there, how far across it reaches, each
     * @param {number} x0
     * @param {number} y0
     * @param {number} x1
     * @param {number} y1
     * @returns {Float64Array}
     */
    ends(x0, y0, x1, y1) {
        const ret = wasm.roadlooks_ends(this.__wbg_ptr, x0, y0, x1, y1);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * whether any look lies near the box
     * @param {number} x0
     * @param {number} y0
     * @param {number} x1
     * @param {number} y1
     * @returns {boolean}
     */
    near(x0, y0, x1, y1) {
        const ret = wasm.roadlooks_near(this.__wbg_ptr, x0, y0, x1, y1);
        return ret !== 0;
    }
    /**
     * `lines`: every look's line, x, y a point; `starts`: where each begins (points), and the end; `hw`: half widths
     * @param {Float64Array} lines
     * @param {Uint32Array} starts
     * @param {Float64Array} hw
     */
    constructor(lines, starts, hw) {
        const ptr0 = passArrayF64ToWasm0(lines, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(starts, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF64ToWasm0(hw, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ret = wasm.roadlooks_new(ptr0, len0, ptr1, len1, ptr2, len2);
        this.__wbg_ptr = ret;
        RoadLooksFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * a line as runs of one look each: from and to (metres along it) and the look as `at` gives it; empty: none of it
     *     *  has one
     * @param {Float64Array} pts
     * @param {number} mode
     * @returns {Float64Array}
     */
    runs(pts, mode) {
        const ptr0 = passArrayF64ToWasm0(pts, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.roadlooks_runs(this.__wbg_ptr, ptr0, len0, mode);
        var v2 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v2;
    }
}
if (Symbol.dispose) RoadLooks.prototype[Symbol.dispose] = RoadLooks.prototype.free;

/**
 * A broken mesh with its broken faces split to `len` and moved by one 3D self-affine noise field (so pieces that met
 * still fit), the solid's own faces flat and still (src/destruct/crackFracture.ts roughen reads it).
 */
export class RoughOut {
    static __wrap(ptr) {
        const obj = Object.create(RoughOut.prototype);
        obj.__wbg_ptr = ptr;
        RoughOutFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        RoughOutFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_roughout_free(ptr, 0);
    }
    /**
     * @returns {Uint32Array}
     */
    indices() {
        const ret = wasm.roughout_indices(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Float32Array}
     */
    normals() {
        const ret = wasm.roughout_normals(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {number}
     */
    outer() {
        const ret = wasm.roughout_outer(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {Float32Array}
     */
    positions() {
        const ret = wasm.roughout_positions(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Float32Array}
     */
    uvs() {
        const ret = wasm.roughout_uvs(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
}
if (Symbol.dispose) RoughOut.prototype[Symbol.dispose] = RoughOut.prototype.free;

/**
 * one a worker
 */
export class StationFaces {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        StationFacesFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_stationfaces_free(ptr, 0);
    }
    /**
     * The stations of `rows` (src/fuel/row.ts) about the chunk's middle: three lists' spans, the large parts, the small, the glass
     * @param {GroundTerrain} g
     * @param {Float64Array} rows
     * @param {number} x
     * @param {number} y
     * @returns {number}
     */
    lay(g, rows, x, y) {
        _assertClass(g, GroundTerrain);
        const ptr0 = passArrayF64ToWasm0(rows, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.stationfaces_lay(this.__wbg_ptr, g.__wbg_ptr, ptr0, len0, x, y);
        return ret >>> 0;
    }
    constructor() {
        const ret = wasm.stationfaces_new();
        this.__wbg_ptr = ret;
        StationFacesFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
}
if (Symbol.dispose) StationFaces.prototype[Symbol.dispose] = StationFaces.prototype.free;

export class Walls {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        WallsFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_walls_free(ptr, 0);
    }
    /**
     * the median barriers and guard rails as pieces of their own, each its own collider a crash can move (wasm/accra-phys
     * lib.rs jersey_hit, rail_hit), PRIM_REC numbers each: a jersey unit as its section swept along it (its foot on the
     * ground, its top, its mesh in the variant), a rail's span post to post as a capsule lying along it at its beams (as
     * deep as the rail, both faces or the one, its top at the beams' top)
     * @returns {Float64Array}
     */
    barrier_prims() {
        const ret = wasm.walls_barrier_prims(this.__wbg_ptr);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * a chunk begun: its middle and size (m); for the M0 program (`plain`), the wire panels made, a fresh break's look
     * @param {number} ox
     * @param {number} oy
     * @param {number} size
     * @param {boolean} plain
     * @param {boolean} wires
     * @param {Uint8Array} fresh
     */
    begin(ox, oy, size, plain, wires, fresh) {
        const ptr0 = passArray8ToWasm0(fresh, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.walls_begin(this.__wbg_ptr, ox, oy, size, plain, wires, ptr0, len0);
    }
    /**
     * every wall built, without the stretches its gates stand in (`cuts`: each gate's middle, its direction along the
     * wall, half its opening) and, but for his own, where a footbridge's way comes down (`ways`: a line and half its
     * width); `bends`, `damage`: the session's crashes (walls.ts BEND_REC, wallDamage.ts DMG_REC)
     * @param {any} site
     * @param {boolean} cut
     * @param {Float64Array} cuts
     * @param {Float64Array} ways
     * @param {Float32Array} bends
     * @param {Float32Array} damage
     */
    build(site, cut, cuts, ways, bends, damage) {
        const ptr0 = passArrayF64ToWasm0(cuts, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF64ToWasm0(ways, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF32ToWasm0(bends, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArrayF32ToWasm0(damage, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        wasm.walls_build(this.__wbg_ptr, site, cut, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3);
    }
    /**
     * how many walls and gates were built
     * @returns {number}
     */
    count() {
        const ret = wasm.walls_count(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * a gap walled up, in the look of the wall last found near
     * @param {number} ax
     * @param {number} ay
     * @param {number} bx
     * @param {number} by
     */
    fill(ax, ay, bx, by) {
        wasm.walls_fill(this.__wbg_ptr, ax, ay, bx, by);
    }
    /**
     * @param {number} x
     * @param {number} y
     * @returns {boolean}
     */
    forecourt_at(x, y) {
        const ret = wasm.walls_forecourt_at(this.__wbg_ptr, x, y);
        return ret !== 0;
    }
    /**
     * the landmarks' forecourts through the city (west, south, east, north each), once
     * @param {Float64Array} r
     */
    forecourts(r) {
        const ptr0 = passArrayF64ToWasm0(r, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.walls_forecourts(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * the gates' piers and, without the models (`kit`: Quality.gates), their leaves, eighteen numbers a gate: x, y, its
     * direction along the wall (x, y), the way across its opening (x, y), width, height, its paint and its piers'
     * colour, whether it has piers, lamps, its seed, the side of a door beside it, then its piers' places in `piers`
     * (first, count), and for the door's leaf its width and place; answers the ground at each
     * @param {Float64Array} recs
     * @param {Float64Array} piers
     * @param {boolean} kit
     * @returns {Float64Array}
     */
    gates(recs, piers, kit) {
        const ptr0 = passArrayF64ToWasm0(recs, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF64ToWasm0(piers, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.walls_gates(this.__wbg_ptr, ptr0, len0, ptr1, len1, kit);
        var v3 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v3;
    }
    /**
     * whether this chunk's walls leave them open, and the fuel stations near it
     * @param {boolean} on
     * @param {Float64Array} stations
     */
    leave_open(on, stations) {
        const ptr0 = passArrayF64ToWasm0(stations, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.walls_leave_open(this.__wbg_ptr, on, ptr0, len0);
    }
    /**
     * the walls to build, in order (ROW numbers each): `pts` x, y in turn; `verts` the pack's corners, `quant` m a step
     * from the chunk's middle; `zs` a height for each point of the lines that have their own; `looks` 12 bytes each
     * @param {Float64Array} rows
     * @param {Float64Array} pts
     * @param {Int32Array} verts
     * @param {number} quant
     * @param {Float64Array} zs
     * @param {Float64Array} gaps
     * @param {Uint8Array} looks
     */
    load(rows, pts, verts, quant, zs, gaps, looks) {
        const ptr0 = passArrayF64ToWasm0(rows, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF64ToWasm0(pts, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray32ToWasm0(verts, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArrayF64ToWasm0(zs, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ptr4 = passArrayF64ToWasm0(gaps, wasm.__wbindgen_malloc);
        const len4 = WASM_VECTOR_LEN;
        const ptr5 = passArray8ToWasm0(looks, wasm.__wbindgen_malloc);
        const len5 = WASM_VECTOR_LEN;
        wasm.walls_load(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, quant, ptr3, len3, ptr4, len4, ptr5, len5);
    }
    /**
     * the wall segment nearest (x, y) within `r` m: its row, or -1 (its direction and the point on it: near_*)
     * @param {number} x
     * @param {number} y
     * @param {number} r
     * @returns {number}
     */
    near(x, y, r) {
        const ret = wasm.walls_near(this.__wbg_ptr, x, y, r);
        return ret;
    }
    /**
     * ... and its colour (0xrrggbb)
     * @returns {number}
     */
    near_colour() {
        const ret = wasm.walls_near_colour(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    near_dir() {
        const ret = wasm.walls_near_dir(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    near_x() {
        const ret = wasm.walls_near_x(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    near_y() {
        const ret = wasm.walls_near_y(this.__wbg_ptr);
        return ret;
    }
    constructor() {
        const ret = wasm.walls_new();
        this.__wbg_ptr = ret;
        WallsFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * the pieces a crash's fracture threw, once (FracturePieces): how many; each one's serial, what it is, and its arrays
     * @returns {number}
     */
    pieces() {
        const ret = wasm.walls_pieces(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} n
     * @returns {Uint8Array}
     */
    pieces_col(n) {
        const ret = wasm.walls_pieces_col(this.__wbg_ptr, n);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * 0 the bodies, 1 positions, 2 normals, 3 the rubble
     * @param {number} n
     * @param {number} k
     * @returns {Float32Array}
     */
    pieces_f(n, k) {
        const ret = wasm.walls_pieces_f(this.__wbg_ptr, n, k);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {number} n
     * @returns {number}
     */
    pieces_serial(n) {
        const ret = wasm.walls_pieces_serial(this.__wbg_ptr, n);
        return ret;
    }
    /**
     * 0 the triangles, 1 where each body's begin
     * @param {number} n
     * @param {number} k
     * @returns {Uint32Array}
     */
    pieces_u(n, k) {
        const ret = wasm.walls_pieces_u(this.__wbg_ptr, n, k);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {number} n
     * @returns {number}
     */
    pieces_what(n) {
        const ret = wasm.walls_pieces_what(this.__wbg_ptr, n);
        return ret;
    }
    /**
     * @param {number} n
     * @returns {Uint32Array}
     */
    solid_i(n) {
        const ret = wasm.walls_solid_i(this.__wbg_ptr, n);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {number} n
     * @returns {Uint8Array}
     */
    solid_m(n) {
        const ret = wasm.walls_solid_m(this.__wbg_ptr, n);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * a piece's corners, triangles and materials (none: no wall has one)
     * @param {number} n
     * @returns {Float32Array}
     */
    solid_v(n) {
        const ret = wasm.walls_solid_v(this.__wbg_ptr, n);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the walls built as the game's collision: every triangle but the barriers' (their records stand for them), each with
     * its wall's material (255 a gate), and the mesh fences' panels (two triangles each, of their fence's type: their
     * wires are drawn on some presets only), about the chunk's middle (east, north, height), in pieces: binned by their
     * middles into squares of the chunk, halved until each has few enough (src/gen/collide.ts PIECE); answers how many
     * @returns {number}
     */
    solids() {
        const ret = wasm.walls_solids(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * where each array of the mesh lies and how long it is (a pointer and a count each; they hold until the next call):
     * positions, uvs, colours, aStyle, aWall, the triangles (16 bits each where they fit: under 65,536 corners), the box,
     * spike runs, wire panels, their triangles (the same), and the concrete's positions, colours, three looks, heights,
     * places, triangles and box
     * @returns {Uint32Array}
     */
    spans() {
        const ret = wasm.walls_spans(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    stand_off() {
        wasm.walls_stand_off(this.__wbg_ptr);
    }
    /**
     * the ground the walls stand on from here on, and the page's own again
     * @param {GroundTerrain} t
     */
    stand_on(t) {
        _assertClass(t, GroundTerrain);
        wasm.walls_stand_on(this.__wbg_ptr, t.__wbg_ptr);
    }
}
if (Symbol.dispose) Walls.prototype[Symbol.dispose] = Walls.prototype.free;

export class Yard {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        YardFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_yard_free(ptr, 0);
    }
    /**
     * a chunk's gathering starts: its centre (world m) and a chunk's size; what was gathered and placed goes
     * @param {number} ox
     * @param {number} oy
     * @param {number} size
     */
    begin(ox, oy, size) {
        wasm.yard_begin(this.__wbg_ptr, ox, oy, size);
    }
    /**
     * a placed thing's outline (x, y corners of a closed ring) in the way of what is placed after it
     * @param {Float32Array} ring
     */
    block(ring) {
        const ptr0 = passArrayF32ToWasm0(ring, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.yard_block(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * the gathered lines into the grid (over the chunk and a margin), and each gate given its building
     */
    build() {
        wasm.yard_build(this.__wbg_ptr);
    }
    /**
     *
     *     * Where building `b`'s carport stands, if anywhere: `widths` to try in turn (m: a double's then a single's, or
     *     * one), its depth `d_min` to `d_max`, its yard tanks' spot (`tank_x` NaN: none), its front door's (`door_x` NaN: not
     *     * known; the wall nearest its gate is taken for its front). `posts_out`: the model's posts stand on its +x side
     *     * (a single cantilever's, a single fabric shade's), to be turned away from the house. Its depth (0: none); its
     *     * front's middle, width and heading in `fit_*`; its outline placed (what comes after keeps clear of it).
     *     *
     *     * Kobina, 12 Dec 2026: "carport are usually by the right or left wall of a house. orthogonal to the entrance". So:
     *     * along one of the house's side walls (those at right angles to the wall its door is in), half a metre out from
     *     * it (its eaves), its open end to the front, from about the front corner backwards; a car's run of free ground in
     *     * front of it; only for a house with a vehicle gate; the side nearer the gate first.
     *
     * @param {number} b
     * @param {Float32Array} widths
     * @param {number} d_min
     * @param {number} d_max
     * @param {number} tank_x
     * @param {number} tank_y
     * @param {number} door_x
     * @param {number} door_y
     * @param {boolean} posts_out
     * @returns {number}
     */
    carport(b, widths, d_min, d_max, tank_x, tank_y, door_x, door_y, posts_out) {
        const ptr0 = passArrayF32ToWasm0(widths, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.yard_carport(this.__wbg_ptr, b, ptr0, len0, d_min, d_max, tank_x, tank_y, door_x, door_y, posts_out);
        return ret;
    }
    /**
     * what the job placed goes (a new job on the same chunk)
     */
    clear_placed() {
        wasm.yard_clear_placed(this.__wbg_ptr);
    }
    /**
     * the last carport's heading: its gate's line (radians from east; its depth to the right of it)
     * @returns {number}
     */
    fit_head() {
        const ret = wasm.yard_fit_head(this.__wbg_ptr);
        return ret;
    }
    /**
     * the last carport's width (m)
     * @returns {number}
     */
    fit_w() {
        const ret = wasm.yard_fit_w(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    fit_x() {
        const ret = wasm.yard_fit_x(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    fit_y() {
        const ret = wasm.yard_fit_y(this.__wbg_ptr);
        return ret;
    }
    /**
     * a walls chunk's gates: their points (quantised from (cx, cy)), headings (256 a turn: the street on the left)
     *     *  and widths (dm); those a car goes through
     * @param {Int16Array} gq
     * @param {Uint8Array} head
     * @param {Uint8Array} w
     * @param {number} cx
     * @param {number} cy
     * @param {number} q
     */
    gates(gq, head, w, cx, cy, q) {
        const ptr0 = passArray16ToWasm0(gq, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray8ToWasm0(head, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray8ToWasm0(w, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        wasm.yard_gates(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, cx, cy, q);
    }
    constructor() {
        const ret = wasm.yard_new();
        this.__wbg_ptr = ret;
        YardFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     *
     *     * A pack slice's buildings' outlines (their first rings): `ring_first` the buildings' first rings, `ring_vert` and
     *     * `ring_len` the rings from ring `r_lo`, `verts` the vertices from vertex `v_lo`, quantised from (cx, cy); building
     *     * indices from `b0`. A neighbour's (`own` false) only within reach of the chunk.
     *
     * @param {Uint32Array} ring_first
     * @param {Uint32Array} ring_vert
     * @param {Uint16Array} ring_len
     * @param {Int32Array} verts
     * @param {number} r_lo
     * @param {number} v_lo
     * @param {number} b0
     * @param {number} cx
     * @param {number} cy
     * @param {number} q
     * @param {boolean} own
     */
    outlines(ring_first, ring_vert, ring_len, verts, r_lo, v_lo, b0, cx, cy, q, own) {
        const ptr0 = passArray32ToWasm0(ring_first, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(ring_vert, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray16ToWasm0(ring_len, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArray32ToWasm0(verts, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        wasm.yard_outlines(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, r_lo, v_lo, b0, cx, cy, q, own);
    }
    /**
     *
     *     * Whether a closed ring (x, y corners) overlaps anything placed (a carport's outline): an edge of one crossing an
     *     * edge of the other, or a corner of one inside the other. For what stands over the ground beside a house (a first
     *     * floor's balcony comes down to a carport's roof).
     *
     * @param {Float32Array} ring
     * @returns {boolean}
     */
    placed_hits(ring) {
        const ptr0 = passArrayF32ToWasm0(ring, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.yard_placed_hits(this.__wbg_ptr, ptr0, len0);
        return ret !== 0;
    }
    /**
     * a plants chunk's plants (quantised in `vq` steps over a chunk of `size`, centred on (cx, cy)): those over 2 m
     * @param {Uint16Array} x
     * @param {Uint16Array} y
     * @param {Uint8Array} a
     * @param {Uint8Array} b
     * @param {number} cx
     * @param {number} cy
     * @param {number} size
     * @param {number} vq
     */
    plants(x, y, a, b, cx, cy, size, vq) {
        const ptr0 = passArray16ToWasm0(x, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray16ToWasm0(y, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray8ToWasm0(a, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArray8ToWasm0(b, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        wasm.yard_plants(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, cx, cy, size, vq);
    }
    /**
     * the plants gathered into their grid
     */
    plants_done() {
        wasm.yard_plants_done(this.__wbg_ptr);
    }
    /**
     * @returns {boolean}
     */
    ready() {
        const ret = wasm.yard_ready(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     *
     *     * A pack slice's road surfaces (carriageways, raised sidewalks, shoulders: no carport stands on them; look check r4,
     *     * 12 Dec 2026, carports on the pavement in front of houses with no wall on their street side): `ring_first` and
     *     * `rings` the surfaces' first ring and count, `ring_vert` and `ring_len` the rings from ring `r_lo`, `verts` the
     *     * vertices from vertex `v_lo`, quantised from (cx, cy). Their edges go in as obstacles (owner -2).
     *
     * @param {Uint32Array} ring_first
     * @param {Uint16Array} rings
     * @param {Uint32Array} ring_vert
     * @param {Uint16Array} ring_len
     * @param {Int32Array} verts
     * @param {number} r_lo
     * @param {number} v_lo
     * @param {number} cx
     * @param {number} cy
     * @param {number} q
     */
    roads(ring_first, rings, ring_vert, ring_len, verts, r_lo, v_lo, cx, cy, q) {
        const ptr0 = passArray32ToWasm0(ring_first, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray16ToWasm0(rings, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray32ToWasm0(ring_vert, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArray16ToWasm0(ring_len, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ptr4 = passArray32ToWasm0(verts, wasm.__wbindgen_malloc);
        const len4 = WASM_VECTOR_LEN;
        wasm.yard_roads(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, r_lo, v_lo, cx, cy, q);
    }
    /**
     *
     *     * How far out (m) from the line at (ax, ay) along (ux, uy), between u0 and u1 along it, the ground is free, up to
     *     * `reach`; outward is to the right of (ux, uy). `own` a building whose outline is not in the way (-9: none).
     *
     * @param {number} ax
     * @param {number} ay
     * @param {number} ux
     * @param {number} uy
     * @param {number} u0
     * @param {number} u1
     * @param {number} reach
     * @param {number} own
     * @returns {number}
     */
    room(ax, ay, ux, uy, u0, u1, reach, own) {
        const ret = wasm.yard_room(this.__wbg_ptr, ax, ay, ux, uy, u0, u1, reach, own);
        return ret;
    }
    /**
     * the selling points standing in the chunk, eight floats each (four corners, x and y): no porch, carport, bin or shop's
     *     *  goods where one stands (19 Dec 2026, Nima: a porch's slab through a kiosk)
     * @param {Float32Array} rings
     */
    stands(rings) {
        const ptr0 = passArrayF32ToWasm0(rings, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.yard_stands(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * whether a plant over 2 m reaches into the box from (ax, ay) along (ux, uy) u0..u1 and out (to its right) v0..v1
     * @param {number} ax
     * @param {number} ay
     * @param {number} ux
     * @param {number} uy
     * @param {number} u0
     * @param {number} u1
     * @param {number} v0
     * @param {number} v1
     * @returns {boolean}
     */
    tree_in(ax, ay, ux, uy, u0, u1, v0, v1) {
        const ret = wasm.yard_tree_in(this.__wbg_ptr, ax, ay, ux, uy, u0, u1, v0, v1);
        return ret !== 0;
    }
    /**
     * the plants' heights: by the a byte (the species' height times its size step), and the 4 height classes' factors
     * @param {Float32Array} h
     * @param {Float32Array} ht
     */
    tree_table(h, ht) {
        const ptr0 = passArrayF32ToWasm0(h, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(ht, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        wasm.yard_tree_table(this.__wbg_ptr, ptr0, len0, ptr1, len1);
    }
    /**
     * a walls chunk's lines: `verts` quantised (x, y) from (cx, cy), `lens` each line's count of them, in order
     * @param {Int32Array} verts
     * @param {Uint16Array} lens
     * @param {number} cx
     * @param {number} cy
     * @param {number} q
     */
    walls(verts, lens, cx, cy, q) {
        const ptr0 = passArray32ToWasm0(verts, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray16ToWasm0(lens, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        wasm.yard_walls(this.__wbg_ptr, ptr0, len0, ptr1, len1, cx, cy, q);
    }
}
if (Symbol.dispose) Yard.prototype[Symbol.dispose] = Yard.prototype.free;

/**
 * One g_i_j.bin, held in the module's memory for as long as its pack tile is near (the worker frees it).
 */
export class YardFile {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        YardFileFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_yardfile_free(ptr, 0);
    }
    /**
     * @param {Uint16Array} b
     * @param {Uint8Array} n
     * @param {Uint8Array} k
     * @param {Int16Array} q
     * @param {Uint8Array} a
     * @param {Uint8Array} s
     */
    constructor(b, n, k, q, a, s) {
        const ptr0 = passArray16ToWasm0(b, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray8ToWasm0(n, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray8ToWasm0(k, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArray16ToWasm0(q, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ptr4 = passArray8ToWasm0(a, wasm.__wbindgen_malloc);
        const len4 = WASM_VECTOR_LEN;
        const ptr5 = passArray8ToWasm0(s, wasm.__wbindgen_malloc);
        const len5 = WASM_VECTOR_LEN;
        const ret = wasm.yardfile_new(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, ptr5, len5);
        this.__wbg_ptr = ret;
        YardFileFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
}
if (Symbol.dispose) YardFile.prototype[Symbol.dispose] = YardFile.prototype.free;

export class YardPlants {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        YardPlantsFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_yardplants_free(ptr, 0);
    }
    /**
     * @returns {number}
     */
    added_len() {
        const ret = wasm.yardplants_added_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    added_ptr() {
        const ret = wasm.yardplants_added_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     *
     *     * Deal the yards of the houses `lo..hi` of `f` (a chunk's slice of its building pack), the chunk `key` (ci * 4096 +
     *     * cj) of side `size` m. `share` the preset's (Quality.yardPlants: 0 none, 1 Accra's rates), `level` what it draws
     *     * (1 trees only, 2 also shrubs and the garden's crops, 3 also the pots and their plants and the ridges), `edits` 4
     *     * bytes a house of the slice (or empty). Returns the plants dealt; the props and gardens are read after.
     *
     * @param {YardFile} f
     * @param {number} lo
     * @param {number} hi
     * @param {number} key
     * @param {number} size
     * @param {number} share
     * @param {number} level
     * @param {Uint8Array} edits
     * @returns {number}
     */
    deal(f, lo, hi, key, size, share, level, edits) {
        _assertClass(f, YardFile);
        const ptr0 = passArray8ToWasm0(edits, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.yardplants_deal(this.__wbg_ptr, f.__wbg_ptr, lo, hi, key, size, share, level, ptr0, len0);
        return ret >>> 0;
    }
    /**
     *
     *     * `deal`'s gardens alone (for a job that reads only their rectangles):
     *     * the same rectangles as a full deal's, as each garden is decided by its own spot's hash and its house's, and
     *     * nothing else dealt. Returns the gardens' count (`gardens_ptr`); the plants, props and taken ground are left empty
     *
     * @param {YardFile} f
     * @param {number} lo
     * @param {number} hi
     * @param {number} key
     * @param {number} size
     * @param {number} share
     * @param {Uint8Array} edits
     * @returns {number}
     */
    deal_gardens(f, lo, hi, key, size, share, edits) {
        _assertClass(f, YardFile);
        const ptr0 = passArray8ToWasm0(edits, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.yardplants_deal_gardens(this.__wbg_ptr, f.__wbg_ptr, lo, hi, key, size, share, ptr0, len0);
        return ret >>> 0;
    }
    /**
     *
     *     * The ground points the last deal's props stand on, for the job to read the drawn ground at (`foot_ptr`: x, y in
     *     * the world, two floats a point): each record's own point, then for a ridge the ends of its pieces. Returns the
     *     * count; `pack_props` takes the heights in this order.
     *
     * @param {number} cx
     * @param {number} cy
     * @returns {number}
     */
    foot_points(cx, cy) {
        const ret = wasm.yardplants_foot_points(this.__wbg_ptr, cx, cy);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    foot_ptr() {
        const ret = wasm.yardplants_foot_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    gardens_len() {
        const ret = wasm.yardplants_gardens_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    gardens_ptr() {
        const ret = wasm.yardplants_gardens_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    inst_ptr() {
        const ret = wasm.yardplants_inst_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    m_cells_ptr() {
        const ret = wasm.yardplants_m_cells_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    m_inst_ptr() {
        const ret = wasm.yardplants_m_inst_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    m_prm_ptr() {
        const ret = wasm.yardplants_m_prm_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     *
     *     * The chunk's own plants (`cells` counts, records grouped by cell in that order) with the last deal's put in the
     *     * cells they stand in; the yard's records keep their foot (inst[1]) for the job to add the ground's height to (those
     *     * are the last `added` of each cell: their indices are read with `added_ptr`). Returns the count.
     *
     * @param {Float32Array} inst
     * @param {Uint8Array} prm
     * @param {Uint16Array} cells
     * @returns {number}
     */
    merge(inst, prm, cells) {
        const ptr0 = passArrayF32ToWasm0(inst, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray8ToWasm0(prm, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray16ToWasm0(cells, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ret = wasm.yardplants_merge(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2);
        return ret >>> 0;
    }
    constructor() {
        const ret = wasm.yardplants_new();
        this.__wbg_ptr = ret;
        YardPlantsFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     *
     *     * The last deal's props, ready to draw (src/render/yardPlants.ts): sorted by model, each 20 floats [model, red,
     *     * green, blue (linear), then its matrix (three.js's column order, x east, y up, z south, in the world: the chunk's centre `cx`, `cy` added)],
     *     * standing at `feet` (each record's ground height, m: the job's drawn ground) plus its own foot. A ridge's length in
     *     * pieces of RIDGE_PIECE m (each its own record, a variant of four). Returns the count.
     *
     * @param {Float32Array} feet
     * @param {number} cx
     * @param {number} cy
     * @returns {number}
     */
    pack_props(feet, cx, cy) {
        const ptr0 = passArrayF32ToWasm0(feet, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.yardplants_pack_props(this.__wbg_ptr, ptr0, len0, cx, cy);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    packed_ptr() {
        const ret = wasm.yardplants_packed_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the ground taken by the last deal's plants and pots: (x, y from the chunk's centre, radius m) each, the count
     * the last deal's plants
     * @returns {number}
     */
    plants_len() {
        const ret = wasm.yardplants_plants_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    prm_ptr() {
        const ret = wasm.yardplants_prm_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    props_len() {
        const ret = wasm.yardplants_props_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    props_ptr() {
        const ret = wasm.yardplants_props_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the tree models, once: 11 x [model, height, crown radius] (src/gen/yardPlants.ts treeTable)
     * @param {Float32Array} t
     */
    set_trees(t) {
        const ptr0 = passArrayF32ToWasm0(t, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.yardplants_set_trees(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * @returns {number}
     */
    taken_len() {
        const ret = wasm.yardplants_taken_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    taken_ptr() {
        const ret = wasm.yardplants_taken_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
}
if (Symbol.dispose) YardPlants.prototype[Symbol.dispose] = YardPlants.prototype.free;

/**
 * A chunk's carriageway centre lines for the game (wasm/accra-phys statics.rs ROAD_REC: a spawn goes on the nearest): per
 * segment east and north at each end (m from the chunk's centre), half the width (m), then lanes | one-way << 4. From the
 * pack's lines of the chunk: each one's axis (none: below 0), how many points, its width (dm), their points one after
 * another, and the axes' attributes (the low five bits)
 * @param {Int32Array} ax
 * @param {Uint16Array} len
 * @param {Uint8Array} w
 * @param {Int32Array} v
 * @param {Uint8Array} attr
 * @param {number} q
 * @returns {Float32Array}
 */
export function carriageways(ax, len, w, v, attr, q) {
    const ptr0 = passArray32ToWasm0(ax, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray16ToWasm0(len, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passArray8ToWasm0(w, wasm.__wbindgen_malloc);
    const len2 = WASM_VECTOR_LEN;
    const ptr3 = passArray32ToWasm0(v, wasm.__wbindgen_malloc);
    const len3 = WASM_VECTOR_LEN;
    const ptr4 = passArray8ToWasm0(attr, wasm.__wbindgen_malloc);
    const len4 = WASM_VECTOR_LEN;
    const ret = wasm.carriageways(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, q);
    var v6 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v6;
}

/**
 * The cracks and freed pieces a blow makes. `p`: w, h, u, v, ru, rv, peak, core, rc, block length, course height
 * (0 0: no joints), open, breach, spall, hole rx, ry (0 0: none), chip u0, u1, v, e (e < 0: none), px, seed.
 * @param {Float64Array} p
 * @returns {CrackPatternOut}
 */
export function crack_pattern(p) {
    const ptr0 = passArrayF64ToWasm0(p, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.crack_pattern(ptr0, len0);
    return CrackPatternOut.__wrap(ret);
}

/**
 * `out`: 1 for each building left out (drawn by someone else, moved, a roof on posts); the rest as solids.rs `buildings` has
 * it, `verts` from the chunk's middle (ox, oy)
 * @param {GroundTerrain} g
 * @param {number} ox
 * @param {number} oy
 * @param {number} q
 * @param {Uint16Array} h
 * @param {Uint16Array} minh
 * @param {Uint8Array} rings
 * @param {Uint16Array} len
 * @param {Int32Array} verts
 * @param {Uint8Array} out
 * @returns {Int16Array}
 */
export function occluders(g, ox, oy, q, h, minh, rings, len, verts, out) {
    _assertClass(g, GroundTerrain);
    const ptr0 = passArray16ToWasm0(h, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray16ToWasm0(minh, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passArray8ToWasm0(rings, wasm.__wbindgen_malloc);
    const len2 = WASM_VECTOR_LEN;
    const ptr3 = passArray16ToWasm0(len, wasm.__wbindgen_malloc);
    const len3 = WASM_VECTOR_LEN;
    const ptr4 = passArray32ToWasm0(verts, wasm.__wbindgen_malloc);
    const len4 = WASM_VECTOR_LEN;
    const ptr5 = passArray8ToWasm0(out, wasm.__wbindgen_malloc);
    const len5 = WASM_VECTOR_LEN;
    const ret = wasm.occluders(g.__wbg_ptr, ox, oy, q, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, ptr5, len5);
    var v7 = getArrayI16FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 2, 2);
    return v7;
}

/**
 * which of these points (x, y pairs) lie on a station's forecourt (`rows`: src/fuel/index.ts fuelCutRows): 1 each
 * (src/gen/roads.ts: the rule-placed billboards stand off them)
 * @param {Float64Array} rows
 * @param {Float64Array} xy
 * @returns {Uint8Array}
 */
export function on_forecourt(rows, xy) {
    const ptr0 = passArrayF64ToWasm0(rows, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArrayF64ToWasm0(xy, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.on_forecourt(ptr0, len0, ptr1, len1);
    var v3 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
    return v3;
}

/**
 * which of a mesh's points (three.js axes) are on one of the ramps (x, y, the road's way, how far it reaches along and
 * across it each): the paint of a drawn road stops there
 * @param {Float32Array} p
 * @param {Float64Array} ramps
 * @returns {Uint8Array}
 */
export function on_ramps(p, ramps) {
    const ptr0 = passArrayF32ToWasm0(p, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArrayF64ToWasm0(ramps, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.on_ramps(ptr0, len0, ptr1, len1);
    var v3 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
    return v3;
}

/**
 * and each opening of their mask, which holds both ways up, once: the anticlockwise copy
 * @param {Float32Array} p
 * @param {Uint32Array} idx
 * @returns {Float64Array}
 */
export function pit_open(p, idx) {
    const ptr0 = passArrayF32ToWasm0(p, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray32ToWasm0(idx, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.pit_open(ptr0, len0, ptr1, len1);
    var v3 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
    return v3;
}

/**
 * What the drains drawn in the editor (src/gen/drains.ts: their surfaces, three.js axes; a surface's kind the first of four
 * bytes a corner) add to a chunk's pits: their surfaces but the water as what is inside
 * @param {Float32Array} p
 * @param {Uint8Array} surf
 * @param {Uint32Array} idx
 * @param {number} water
 * @returns {Float64Array}
 */
export function pit_tris(p, surf, idx, water) {
    const ptr0 = passArrayF32ToWasm0(p, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray8ToWasm0(surf, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passArray32ToWasm0(idx, wasm.__wbindgen_malloc);
    const len2 = WASM_VECTOR_LEN;
    const ret = wasm.pit_tris(ptr0, len0, ptr1, len1, ptr2, len2, water);
    var v4 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
    return v4;
}

/**
 * the point `d` m along a line (x, y in turn): a gate's middle
 * @param {Float64Array} pts
 * @param {number} d
 * @returns {Float64Array}
 */
export function point_along(pts, d) {
    const ptr0 = passArrayF64ToWasm0(pts, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.point_along(ptr0, len0, d);
    var v2 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
    return v2;
}

/**
 * Roughen a broken mesh: `outer` the index count of the solid's own faces (first), the rest broken faces; `len` the
 * longest edge left on a broken face, `amp` how far they move, `big`..`small` the noise's wavelengths.
 * @param {Float32Array} positions
 * @param {Float32Array} normals
 * @param {Float32Array} uvs
 * @param {Uint32Array} indices
 * @param {number} outer
 * @param {number} len
 * @param {number} amp
 * @param {number} big
 * @param {number} small
 * @param {number} seed
 * @returns {RoughOut}
 */
export function roughen(positions, normals, uvs, indices, outer, len, amp, big, small, seed) {
    const ptr0 = passArrayF32ToWasm0(positions, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArrayF32ToWasm0(normals, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passArrayF32ToWasm0(uvs, wasm.__wbindgen_malloc);
    const len2 = WASM_VECTOR_LEN;
    const ptr3 = passArray32ToWasm0(indices, wasm.__wbindgen_malloc);
    const len3 = WASM_VECTOR_LEN;
    const ret = wasm.roughen(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, outer, len, amp, big, small, seed);
    return RoughOut.__wrap(ret);
}

/**
 * What stands on these stations' forecourts, on the same ground as their islands, for src/fuel/forecourt.ts: the pumps (kind: the company, and 16 more for their pictures),
 * the small things (32 and accra-fuel station.rs `Thing`), the air and water's board (40). The older the station, the duller its things.
 * Last, the light of the canopies' lamps (48: `FLOOD`), which is no model: x, up, -y, how far it reaches (m), its candela
 * @param {GroundTerrain} g
 * @param {Float64Array} rows
 * @returns {Float32Array}
 */
export function station_things(g, rows) {
    _assertClass(g, GroundTerrain);
    const ptr0 = passArrayF64ToWasm0(rows, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.station_things(g.__wbg_ptr, ptr0, len0);
    var v2 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v2;
}

/**
 * the module's memory, for the arrays `spans` points at
 * @returns {any}
 */
export function wasm_memory() {
    const ret = wasm.wasm_memory();
    return ret;
}
function __wbg_get_imports() {
    const import0 = {
        __proto__: null,
        __wbg_Error_30c8987f7c2ed4e2: function(arg0, arg1) {
            const ret = Error(getStringFromWasm0(arg0, arg1));
            return ret;
        },
        __wbg___wbindgen_copy_to_typed_array_88899a52af046901: function(arg0, arg1, arg2) {
            new Uint8Array(arg2.buffer, arg2.byteOffset, arg2.byteLength).set(getArrayU8FromWasm0(arg0, arg1));
        },
        __wbg___wbindgen_memory_caa4a6165639c8b5: function() {
            const ret = wasm.memory;
            return ret;
        },
        __wbg___wbindgen_throw_41e9ee4f547fc59a: function(arg0, arg1) {
            throw new Error(getStringFromWasm0(arg0, arg1));
        },
        __wbg_bodiesAt_8d226850ca42ccb9: function(arg0, arg1, arg2) {
            const ret = arg1.bodiesAt(arg2 >>> 0);
            const ptr1 = passArrayF32ToWasm0(ret, wasm.__wbindgen_malloc);
            const len1 = WASM_VECTOR_LEN;
            getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
        },
        __wbg_bodiesIdx_5afaedf1c2fe82ad: function(arg0, arg1, arg2) {
            const ret = arg1.bodiesIdx(arg2 >>> 0);
            const ptr1 = passArray32ToWasm0(ret, wasm.__wbindgen_malloc);
            const len1 = WASM_VECTOR_LEN;
            getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
        },
        __wbg_bodiesOf_4c709aea0649e9a1: function(arg0, arg1, arg2) {
            const ret = arg1.bodiesOf(arg2 >>> 0);
            const ptr1 = passArrayF64ToWasm0(ret, wasm.__wbindgen_malloc);
            const len1 = WASM_VECTOR_LEN;
            getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
        },
        __wbg_cracksOf_489184b29768f172: function(arg0, arg1, arg2) {
            const ret = arg1.cracksOf(arg2 >>> 0);
            const ptr1 = passArrayF32ToWasm0(ret, wasm.__wbindgen_malloc);
            const len1 = WASM_VECTOR_LEN;
            getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
        },
        __wbg_cut_25e8cf32c1fbc99b: function(arg0, arg1, arg2) {
            const ret = arg0.cut(arg1, arg2);
            return ret;
        },
        __wbg_heightAt_e9bcfec5066100e9: function(arg0, arg1, arg2) {
            const ret = arg0.heightAt(arg1, arg2);
            return ret;
        },
        __wbg_placed_89d284d923e93394: function(arg0, arg1, arg2, arg3) {
            const ret = arg1.placed(getArrayF64FromWasm0(arg2, arg3));
            const ptr1 = passArrayF64ToWasm0(ret, wasm.__wbindgen_malloc);
            const len1 = WASM_VECTOR_LEN;
            getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
        },
        __wbg_restAt_98a2a51e82a13272: function(arg0, arg1, arg2) {
            const ret = arg1.restAt(arg2 >>> 0);
            const ptr1 = passArrayF32ToWasm0(ret, wasm.__wbindgen_malloc);
            const len1 = WASM_VECTOR_LEN;
            getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
        },
        __wbg_restIdx_2abfba85f198f803: function(arg0, arg1, arg2) {
            const ret = arg1.restIdx(arg2 >>> 0);
            const ptr1 = passArray32ToWasm0(ret, wasm.__wbindgen_malloc);
            const len1 = WASM_VECTOR_LEN;
            getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
        },
        __wbg_rubbleOf_c956cd9b2858672c: function(arg0, arg1, arg2) {
            const ret = arg1.rubbleOf(arg2 >>> 0);
            const ptr1 = passArrayF32ToWasm0(ret, wasm.__wbindgen_malloc);
            const len1 = WASM_VECTOR_LEN;
            getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
        },
        __wbg_span_65c15237fac08bec: function(arg0, arg1, arg2, arg3) {
            const ret = arg1.span(getArrayF64FromWasm0(arg2, arg3));
            const ptr1 = passArrayF64ToWasm0(ret, wasm.__wbindgen_malloc);
            const len1 = WASM_VECTOR_LEN;
            getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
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
        "./accra_gen_bg.js": import0,
    };
}

const BalconyLayoutFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_balconylayout_free(ptr, 1));
const BalconySelectFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_balconyselect_free(ptr, 1));
const BinSitesFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_binsites_free(ptr, 1));
const BuildingMesherFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_buildingmesher_free(ptr, 1));
const ChunkSolidsFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_chunksolids_free(ptr, 1));
const ConcKernelFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_conckernel_free(ptr, 1));
const CrackPatternOutFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_crackpatternout_free(ptr, 1));
const ExtruderFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_extruder_free(ptr, 1));
const GroundBedFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_groundbed_free(ptr, 1));
const GroundMeshFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_groundmesh_free(ptr, 1));
const GroundTerrainFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_groundterrain_free(ptr, 1));
const LandmarkFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_landmark_free(ptr, 1));
const NearKitFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_nearkit_free(ptr, 1));
const PlainShellsFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_plainshells_free(ptr, 1));
const RailCrossingsFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_railcrossings_free(ptr, 1));
const RoadCollideFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_roadcollide_free(ptr, 1));
const RoadKernelFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_roadkernel_free(ptr, 1));
const RoadLooksFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_roadlooks_free(ptr, 1));
const RoughOutFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_roughout_free(ptr, 1));
const StationFacesFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_stationfaces_free(ptr, 1));
const WallsFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_walls_free(ptr, 1));
const YardFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_yard_free(ptr, 1));
const YardFileFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_yardfile_free(ptr, 1));
const YardPlantsFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_yardplants_free(ptr, 1));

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

function getArrayI16FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getInt16ArrayMemory0().subarray(ptr / 2, ptr / 2 + len);
}

function getArrayU32FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getUint32ArrayMemory0().subarray(ptr / 4, ptr / 4 + len);
}

function getArrayU8FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getUint8ArrayMemory0().subarray(ptr / 1, ptr / 1 + len);
}

let cachedDataViewMemory0 = null;
function getDataViewMemory0() {
    if (cachedDataViewMemory0 === null || cachedDataViewMemory0.buffer.detached === true || (cachedDataViewMemory0.buffer.detached === undefined && cachedDataViewMemory0.buffer !== wasm.memory.buffer)) {
        cachedDataViewMemory0 = new DataView(wasm.memory.buffer);
    }
    return cachedDataViewMemory0;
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

let cachedInt16ArrayMemory0 = null;
function getInt16ArrayMemory0() {
    if (cachedInt16ArrayMemory0 === null || cachedInt16ArrayMemory0.byteLength === 0) {
        cachedInt16ArrayMemory0 = new Int16Array(wasm.memory.buffer);
    }
    return cachedInt16ArrayMemory0;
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
    cachedDataViewMemory0 = null;
    cachedFloat32ArrayMemory0 = null;
    cachedFloat64ArrayMemory0 = null;
    cachedInt16ArrayMemory0 = null;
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
        module_or_path = new URL('accra_gen_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
