/* @ts-self-types="./accra_veg.d.ts" */

/**
 * what an edit leaves: the added plants to be stood on the ground, and the beds
 */
export class Edits {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        EditsFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_edits_free(ptr, 0);
    }
    /**
     * @returns {number}
     */
    add_n() {
        const ret = wasm.edits_add_n(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * floats (x, y, record) a plant to be stood on the ground: the city's own x, y
     * @returns {number}
     */
    add_ptr() {
        const ret = wasm.edits_add_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    beds_n() {
        const ret = wasm.edits_beds_n(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the beds: x, z from the chunk's middle, (the ground's height, the caller's), crown radius, base, top, leaf, then a
     * row of leaves, a seed, and which record it is under
     * @returns {number}
     */
    beds_ptr() {
        const ret = wasm.edits_beds_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * nothing from an edit: a chunk with none
     */
    clear() {
        wasm.edits_clear(this.__wbg_ptr);
    }
    /**
     * Every road-side tree of a chunk's records (inst, prm, as the edits left them: one whose crown, or the metre
     * past it, is over a road surface of road_mask's, where the painted leaves lay before) not given its own leaves by
     * an edit nor switched off by one: a bed of `row` (the default leaves, LV floats; Kobina, 21 Dec 2026: "add fallen
     * leaves to only the plant that had the previous flat texture (only road side trees)"). Not the shrubs or the
     * palms. Without road_mask for this chunk, none. Returns the beds there are now.
     * @param {Float32Array} inst
     * @param {Uint8Array} prm
     * @param {Float32Array} row
     * @param {number} key
     * @returns {number}
     */
    default_beds(inst, prm, row, key) {
        const ptr0 = passArrayF32ToWasm0(inst, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray8ToWasm0(prm, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF32ToWasm0(row, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ret = wasm.edits_default_beds(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, key);
        return ret >>> 0;
    }
    constructor() {
        const ret = wasm.edits_new();
        this.__wbg_ptr = ret;
        EditsFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * The chunk's road surfaces (the road pack's: `verts` x, y pairs times `q` from the chunk's centre, `rings` each
     * ring's vertex count, `surfs` each surface's ring count, its holes after its outline) filled at 2 m, for
     * default_beds' road-side trees. Empty: a chunk with no roads.
     * @param {Int32Array} verts
     * @param {number} q
     * @param {Uint16Array} rings
     * @param {Uint16Array} surfs
     */
    road_mask(verts, q, rings, surfs) {
        const ptr0 = passArray32ToWasm0(verts, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray16ToWasm0(rings, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray16ToWasm0(surfs, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        wasm.edits_road_mask(this.__wbg_ptr, ptr0, len0, q, ptr1, len1, ptr2, len2);
    }
    /**
     * Where the city's own plants of the next chunk do not stand: on a station's plot or a platform (`plots`: nine numbers each, src/rail/laid.ts `clear`, of which the
     * first six are read) and on a track (`tracks`: x0, y0, x1, y1). What is planted by hand stands where it was put. Taken by one `edit`, then forgotten
     * @param {Float64Array} plots
     * @param {Float64Array} tracks
     */
    set_clear(plots, tracks) {
        const ptr0 = passArrayF64ToWasm0(plots, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF64ToWasm0(tracks, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        wasm.edits_set_clear(this.__wbg_ptr, ptr0, len0, ptr1, len1);
    }
    /**
     * four floats a tree's model and a shrub's kind: radius, base and top at scale 1, leaf
     * @param {Float32Array} models
     * @param {Float32Array} shrubs
     */
    set_crowns(models, shrubs) {
        const ptr0 = passArrayF32ToWasm0(models, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(shrubs, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        wasm.edits_set_crowns(this.__wbg_ptr, ptr0, len0, ptr1, len1);
    }
}
if (Symbol.dispose) Edits.prototype[Symbol.dispose] = Edits.prototype.free;

/**
 * The tables, the plants' worker-side code: one a generation worker, filled once from TypeScript
 */
export class Plants {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        PlantsFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_plants_free(ptr, 0);
    }
    /**
     * One chunk's plants (src/gen/vegetation.ts buildVegChunk): its `count` placements (x, y in 1/4096ths of the chunk,
     * a, b, and the shrubs' stored kinds where `kinds` is not empty), its 16 cells' counts, its key, centre and side;
     * `density` the share kept (the large always), `only` the look checks' one model (-1 none). Returns the plants
     * kept; their records in inst / prm (the ground's height left 0), the cells' counts, and their places in lxy.
     * @param {Uint16Array} x
     * @param {Uint16Array} y
     * @param {Uint8Array} a
     * @param {Uint8Array} b
     * @param {Uint8Array} kinds
     * @param {Uint16Array} cells
     * @param {number} key
     * @param {number} c0
     * @param {number} c1
     * @param {number} size
     * @param {number} density
     * @param {number} only
     * @returns {number}
     */
    build(x, y, a, b, kinds, cells, key, c0, c1, size, density, only) {
        const ptr0 = passArray16ToWasm0(x, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray16ToWasm0(y, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray8ToWasm0(a, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArray8ToWasm0(b, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ptr4 = passArray8ToWasm0(kinds, wasm.__wbindgen_malloc);
        const len4 = WASM_VECTOR_LEN;
        const ptr5 = passArray16ToWasm0(cells, wasm.__wbindgen_malloc);
        const len5 = WASM_VECTOR_LEN;
        const ret = wasm.plants_build(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, ptr5, len5, key, c0, c1, size, density, only);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    cells_ptr() {
        const ret = wasm.plants_cells_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * src/veg/dealt.ts vegDeal: a tree's model and record scale by its species and tone (a plant placed by hand)
     * @param {number} sp
     * @param {number} tone
     * @param {number} x
     * @param {number} y
     * @param {number} h
     * @param {number} hp
     * @param {number} s
     * @returns {number}
     */
    deal(sp, tone, x, y, h, hp, s) {
        const ret = wasm.plants_deal(this.__wbg_ptr, sp, tone, x, y, h, hp, s);
        return ret;
    }
    /**
     * src/veg/dealt.ts vegDealCity: one of the pipeline's trees, its colour the city's; its tone after in `tone()`
     * @param {number} sp
     * @param {number} tone
     * @param {number} x
     * @param {number} y
     * @param {number} h
     * @param {number} hp
     * @param {number} s
     * @returns {number}
     */
    deal_city(sp, tone, x, y, h, hp, s) {
        const ret = wasm.plants_deal_city(this.__wbg_ptr, sp, tone, x, y, h, hp, s);
        return ret;
    }
    /**
     * A chunk's records (inst, prm, cells) with its edits, into inst / prm / cells; returns how many.
     * `removed`: the plants taken out (qx * 4096 + qy); `masks`: the areas' bits, one after the other
     * @param {Edits} e
     * @param {Float32Array} inst
     * @param {Uint8Array} prm
     * @param {Uint16Array} cells
     * @param {Int32Array} removed
     * @param {Float64Array} added
     * @param {Float64Array} areas
     * @param {Uint8Array} masks
     * @param {Float32Array} leaves
     * @param {number} key
     * @param {number} c0
     * @param {number} c1
     * @param {number} size
     * @param {number} density
     * @returns {number}
     */
    edit(e, inst, prm, cells, removed, added, areas, masks, leaves, key, c0, c1, size, density) {
        _assertClass(e, Edits);
        const ptr0 = passArrayF32ToWasm0(inst, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray8ToWasm0(prm, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray16ToWasm0(cells, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArray32ToWasm0(removed, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ptr4 = passArrayF64ToWasm0(added, wasm.__wbindgen_malloc);
        const len4 = WASM_VECTOR_LEN;
        const ptr5 = passArrayF64ToWasm0(areas, wasm.__wbindgen_malloc);
        const len5 = WASM_VECTOR_LEN;
        const ptr6 = passArray8ToWasm0(masks, wasm.__wbindgen_malloc);
        const len6 = WASM_VECTOR_LEN;
        const ptr7 = passArrayF32ToWasm0(leaves, wasm.__wbindgen_malloc);
        const len7 = WASM_VECTOR_LEN;
        const ret = wasm.plants_edit(this.__wbg_ptr, e.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, ptr5, len5, ptr6, len6, ptr7, len7, key, c0, c1, size, density);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    inst_ptr() {
        const ret = wasm.plants_inst_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    lxy_ptr() {
        const ret = wasm.plants_lxy_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    constructor() {
        const ret = wasm.plants_new();
        this.__wbg_ptr = ret;
        PlantsFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @returns {number}
     */
    prm_ptr() {
        const ret = wasm.plants_prm_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the city's colours (src/veg/dealt.ts): the three colour pools (coloured, green and yellow, green and white), their
     * shares, the green's share in flower, the colour kind and the flamboyant
     * @param {Int32Array} pools
     * @param {Float64Array} shares
     * @param {number} flowering
     * @param {number} colour_kind
     * @param {number} flamboyant
     */
    set_city(pools, shares, flowering, colour_kind, flamboyant) {
        const ptr0 = passArray32ToWasm0(pools, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF64ToWasm0(shares, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        wasm.plants_set_city(this.__wbg_ptr, ptr0, len0, ptr1, len1, flowering, colour_kind, flamboyant);
    }
    /**
     * the city's colours dealt (the default) or every tree as its pipeline tone says, as before 12 Dec 2026 (the look
     * checks' ?vegcity=0, to measure what the colours cost)
     * @param {boolean} on
     */
    set_city_on(on) {
        wasm.plants_set_city_on(this.__wbg_ptr, on);
    }
    /**
     * the shrubs' kinds a plant placed by hand is dealt from (src/veg/shrubs.ts SHRUB_GARDEN)
     * @param {Uint32Array} k
     * @param {Float64Array} w
     */
    set_garden(k, w) {
        const ptr0 = passArray32ToWasm0(k, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF64ToWasm0(w, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        wasm.plants_set_garden(this.__wbg_ptr, ptr0, len0, ptr1, len1);
    }
    /**
     * every kind's height range (its sizes' lowest and highest over 0) and its look rows: `looks` rows of `len` models
     * from `at` in `rows`
     * @param {Float64Array} lo
     * @param {Float64Array} hi
     * @param {Uint32Array} at
     * @param {Uint32Array} looks
     * @param {Uint32Array} len
     * @param {Int32Array} rows
     */
    set_kinds(lo, hi, at, looks, len, rows) {
        const ptr0 = passArrayF64ToWasm0(lo, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF64ToWasm0(hi, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray32ToWasm0(at, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArray32ToWasm0(looks, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ptr4 = passArray32ToWasm0(len, wasm.__wbindgen_malloc);
        const len4 = WASM_VECTOR_LEN;
        const ptr5 = passArray32ToWasm0(rows, wasm.__wbindgen_malloc);
        const len5 = WASM_VECTOR_LEN;
        wasm.plants_set_kinds(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, ptr5, len5);
    }
    /**
     * the palms' models by species (-1 none), the species' heights, the height classes' factors, the size classes' scales
     * @param {Int32Array} palms
     * @param {Float64Array} species_h
     * @param {Float64Array} ht
     * @param {Float64Array} scale
     */
    set_misc(palms, species_h, ht, scale) {
        const ptr0 = passArray32ToWasm0(palms, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF64ToWasm0(species_h, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF64ToWasm0(ht, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArrayF64ToWasm0(scale, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        wasm.plants_set_misc(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3);
    }
    /**
     * every model's height at scale 1, kind and whether it flowers (src/veg/eden.gen.ts VEG_TREE_MODELS)
     * @param {Float64Array} height
     * @param {Int32Array} kind
     * @param {Uint8Array} flower
     */
    set_models(height, kind, flower) {
        const ptr0 = passArrayF64ToWasm0(height, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(kind, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray8ToWasm0(flower, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        wasm.plants_set_models(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2);
    }
    /**
     * the pools: `of` (64: species * 8 + tone, the pool it deals from or -1), each pool `n` entries from `at` and its
     * `total`; the entries' kind, look, running weight and tone
     * @param {Int32Array} of
     * @param {Uint32Array} at
     * @param {Uint32Array} n
     * @param {Float64Array} total
     * @param {Int32Array} kind
     * @param {Uint8Array} look
     * @param {Float32Array} acc
     * @param {Uint8Array} tone
     */
    set_pools(of, at, n, total, kind, look, acc, tone) {
        const ptr0 = passArray32ToWasm0(of, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(at, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray32ToWasm0(n, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArrayF64ToWasm0(total, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ptr4 = passArray32ToWasm0(kind, wasm.__wbindgen_malloc);
        const len4 = WASM_VECTOR_LEN;
        const ptr5 = passArray8ToWasm0(look, wasm.__wbindgen_malloc);
        const len5 = WASM_VECTOR_LEN;
        const ptr6 = passArrayF32ToWasm0(acc, wasm.__wbindgen_malloc);
        const len6 = WASM_VECTOR_LEN;
        const ptr7 = passArray8ToWasm0(tone, wasm.__wbindgen_malloc);
        const len7 = WASM_VECTOR_LEN;
        wasm.plants_set_pools(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, ptr5, len5, ptr6, len6, ptr7, len7);
    }
    /**
     * the shrubs' kind lists (src/veg/shrubs.ts SHRUB_ANY, NEW_WILD, NEW_GARDEN): kinds and weights
     * @param {Uint32Array} any_k
     * @param {Float64Array} any_w
     * @param {Uint32Array} wild_k
     * @param {Float64Array} wild_w
     * @param {Uint32Array} garden_k
     * @param {Float64Array} garden_w
     */
    set_shrubs(any_k, any_w, wild_k, wild_w, garden_k, garden_w) {
        const ptr0 = passArray32ToWasm0(any_k, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF64ToWasm0(any_w, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray32ToWasm0(wild_k, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArrayF64ToWasm0(wild_w, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ptr4 = passArray32ToWasm0(garden_k, wasm.__wbindgen_malloc);
        const len4 = WASM_VECTOR_LEN;
        const ptr5 = passArrayF64ToWasm0(garden_w, wasm.__wbindgen_malloc);
        const len5 = WASM_VECTOR_LEN;
        wasm.plants_set_shrubs(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, ptr5, len5);
    }
    /**
     * the tone the last deal_city dealt
     * @returns {number}
     */
    tone() {
        const ret = wasm.plants_tone(this.__wbg_ptr);
        return ret >>> 0;
    }
}
if (Symbol.dispose) Plants.prototype[Symbol.dispose] = Plants.prototype.free;

export class Selector {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        SelectorFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_selector_free(ptr, 0);
    }
    /**
     * A chunk's plants: `inst` is x, y, z, scale a plant (x and z from the chunk origin, y the ground height), `prm`
     * its four parameter bytes, `cells` the 16 cell counts in order.
     * @param {number} key
     * @param {number} ox
     * @param {number} oz
     * @param {Float32Array} inst
     * @param {Uint8Array} prm
     * @param {Uint16Array} cells
     */
    add_chunk(key, ox, oz, inst, prm, cells) {
        const ptr0 = passArrayF32ToWasm0(inst, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray8ToWasm0(prm, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray16ToWasm0(cells, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        wasm.selector_add_chunk(this.__wbg_ptr, key, ox, oz, ptr0, len0, ptr1, len1, ptr2, len2);
    }
    /**
     * How much tree stands over each part of the square of side `2 half` centred on (`ox`, `oz`) (a chunk's), as
     * CAN_N x CAN_N bytes (row j at z = oz - half + (j + 0.5) cell, x the same way): 255 under a crown, falling off
     * to 0 a little past its edge, where its leaves still fall. From the trees of every loaded chunk that reach the
     * square, so a crown over a chunk's edge is in both chunks' tiles; shrubs and plants under 3 m left out. The
     * roads' fallen leaves lie only where this is (src/render/canopyAtlas.ts, roadMaterial.ts ROAD_LEAVES). Returns
     * the trees laid; the tile is at `canopy_ptr` until the next call.
     * @param {number} ox
     * @param {number} oz
     * @param {number} half
     * @returns {number}
     */
    canopy(ox, oz, half) {
        const ret = wasm.selector_canopy(this.__wbg_ptr, ox, oz, half);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    canopy_ptr() {
        const ret = wasm.selector_canopy_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    chunk_count() {
        const ret = wasm.selector_chunk_count(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    far_b_ptr() {
        const ret = wasm.selector_far_b_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * The chunk last added: its block (u32::MAX: it has no impostors), the first plant of its run, its plants, its
     * block's origin, and its records (`far_n()` of them in `far_f`, four floats each, and `far_b`, a word each).
     * @returns {number}
     */
    far_block() {
        const ret = wasm.selector_far_block(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the block the last add or remove left without a chunk (u32::MAX: none): the page may free it
     * @returns {number}
     */
    far_emptied() {
        const ret = wasm.selector_far_emptied(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    far_f_ptr() {
        const ret = wasm.selector_far_f_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    far_n() {
        const ret = wasm.selector_far_n(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    far_ox() {
        const ret = wasm.selector_far_ox(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    far_oz() {
        const ret = wasm.selector_far_oz(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    far_start() {
        const ret = wasm.selector_far_start(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the last pass in numbers (HEAD floats): the lists' counts, the thresholds at 24, plants looked at at 27, runs
     * at 33, plants held at 34, blocks in use at 35
     * @returns {number}
     */
    head_ptr() {
        const ret = wasm.selector_head_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    hidden() {
        const ret = wasm.selector_hidden(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the impostors' hiding after the last pass (`hide`): rows of HIDE_W floats, as many as the view's rows
     * @returns {number}
     */
    hide_ptr() {
        const ret = wasm.selector_hide_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * where list `l` (model * 4 + rung) started in the output after the last pass, and how many records it put there
     * @param {number} l
     * @returns {number}
     */
    list_at(l) {
        const ret = wasm.selector_list_at(this.__wbg_ptr, l);
        return ret >>> 0;
    }
    /**
     * @param {number} l
     * @returns {number}
     */
    list_count(l) {
        const ret = wasm.selector_list_count(this.__wbg_ptr, l);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    loaded() {
        const ret = wasm.selector_loaded(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * `caps`: the records the trees of each rung may take in all (cards, mid crown, far crown, shadow), then each
     * shrub kind's on its near and far rungs, fade bands included. A rung's stretch comes first (its models' lists in
     * it one after another: `list_at` and `list_cap` of a tree's list are its rung's), then each shrub list's own place
     * @param {Uint32Array} caps
     */
    constructor(caps) {
        const ptr0 = passArray32ToWasm0(caps, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.selector_new(ptr0, len0);
        this.__wbg_ptr = ret;
        SelectorFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @returns {number}
     */
    out_b_ptr() {
        const ret = wasm.selector_out_b_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    out_f_ptr() {
        const ret = wasm.selector_out_f_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * records `out_f` and `out_b` hold (every list's place, used or not)
     * @returns {number}
     */
    out_len() {
        const ret = wasm.selector_out_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    ranges_len() {
        const ret = wasm.selector_ranges_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the runs of impostors in view: block, first index byte, indices, three floats a run
     * @returns {number}
     */
    ranges_ptr() {
        const ret = wasm.selector_ranges_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} key
     */
    remove_chunk(key) {
        wasm.selector_remove_chunk(this.__wbg_ptr, key);
    }
    /**
     * The instance lists for a camera. `p`:
     *   0..3  camera position (world, three.js axes)
     *   3     pixels a metre of plant covers at a metre's distance (viewport height / (2 tan(fov / 2)))
     *   4..7  pixel heights where cards, the mid crown and the far crown end (0 for cards: none on this preset)
     *   7     fade band (share of a threshold on each side of it)
     *   8     extra share kept on each side for the camera's travel until the next call
     *   9..12 caps: plants as cards, as mid crowns, as far crowns
     *   12    shadow range (m, horizontal; 0 = none)   13 its cap
     *   14,15 the origin the records are written from (x, z)
     *   16..40 six planes of the (widened) view frustum, normals inward: nx, ny, nz, d
     *   40    the radius impostors are drawn within (m, horizontal)   41 the height on screen under which they are not (px)
     *   42,43 the shrubs' near and far models above these heights on screen (px)   44,45 their caps
     *   46..55 the hiding (`hide`, Quality.vegHide): the view's turn (world to view, rows), 55, 56 the wide frustum's
     *   scales, 57 its rows (0: off), 58 how far the camera may go before the next call (m); 60 is the worker's
     * The records are in `out_f` and `out_b` at each list's place; the counts and the rest are in `head`. Returns the
     * number of records written.
     * @param {Float32Array} p
     * @returns {number}
     */
    select(p) {
        const ptr0 = passArrayF32ToWasm0(p, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.selector_select(this.__wbg_ptr, ptr0, len0);
        return ret >>> 0;
    }
    /**
     * Keep the impostors: `verts` vertices a plant (4, or 8 with a trunk strip), `plants` to a block, a chunk within
     * `span` metres of its block's origin.
     * @param {number} verts
     * @param {number} plants
     * @param {number} span
     */
    set_far(verts, plants, span) {
        wasm.selector_set_far(this.__wbg_ptr, verts, plants, span);
    }
    /**
     * per tree model (src/veg/eden.gen.ts VEG_TREE_MODELS): its height at scale 1 (m)
     * @param {Float32Array} height
     */
    set_models(height) {
        const ptr0 = passArrayF32ToWasm0(height, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.selector_set_models(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * per shrub kind: its height at scale 1 (m)
     * @param {Float32Array} height
     */
    set_shrubs(height) {
        const ptr0 = passArrayF32ToWasm0(height, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.selector_set_shrubs(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * the pixel thresholds of the last pass (0 cards, 1 mid crown, 2 far crown); f32::MAX = that rung is off
     * @param {number} k
     * @returns {number}
     */
    shrub_threshold(k) {
        const ret = wasm.selector_shrub_threshold(this.__wbg_ptr, k);
        return ret;
    }
    /**
     * @param {number} k
     * @returns {number}
     */
    threshold(k) {
        const ret = wasm.selector_threshold(this.__wbg_ptr, k);
        return ret;
    }
    /**
     * plants the last pass looked at one by one, and plants held
     * @returns {number}
     */
    visited() {
        const ret = wasm.selector_visited(this.__wbg_ptr);
        return ret >>> 0;
    }
}
if (Symbol.dispose) Selector.prototype[Symbol.dispose] = Selector.prototype.free;

export class TexKit {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        TexKitFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_texkit_free(ptr, 0);
    }
    /**
     * the memory let go (the worker keeps the module for the next picture)
     */
    clear() {
        wasm.texkit_clear(this.__wbg_ptr);
    }
    /**
     * src/veg/coverMips.ts coverMips over the loaded picture: its levels below it down to 1 x 1 (`levels()` of them),
     * `ch` the cover's channel, `cut` the shader's test, `srgb` the colour averaged as light. Each value as the
     * TypeScript makes it, in the same order (a byte's cover and its sRGB decode read from tables of what the division
     * and the decode give; a texel's place among the tiles from per-column and per-row tables), rows walked as slices
     * @param {number} ch
     * @param {number} cut
     * @param {boolean} srgb
     * @returns {number}
     */
    cover(ch, cut, srgb) {
        const ret = wasm.texkit_cover(this.__wbg_ptr, ch, cut, srgb);
        return ret >>> 0;
    }
    /**
     * src/workers/veg.worker.ts halveFlat, `times` over (each while both sides are over 8): the loaded picture's sides
     * halved, its colour averaged as light where `srgb`, its alpha as it is. The result is the picture (`px`, `width`,
     * `height`)
     * @param {number} times
     * @param {boolean} srgb
     */
    halve_flat(times, srgb) {
        wasm.texkit_halve_flat(this.__wbg_ptr, times, srgb);
    }
    /**
     * src/workers/veg.worker.ts halve, `times` over (while a layer's side is over 8): a strip of `layers` square layers
     * each to half its side, the mean of four texels. The result is the picture (`width` its layers' side)
     * @param {number} times
     * @param {number} layers
     */
    halve_layers(times, layers) {
        wasm.texkit_halve_layers(this.__wbg_ptr, times, layers);
    }
    /**
     * @returns {number}
     */
    height() {
        const ret = wasm.texkit_height(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * level `l` (1 the first below the picture)'s start in `out`, width and height
     * @param {number} l
     * @returns {number}
     */
    level_at(l) {
        const ret = wasm.texkit_level_at(this.__wbg_ptr, l);
        return ret >>> 0;
    }
    /**
     * @param {number} l
     * @returns {number}
     */
    level_h(l) {
        const ret = wasm.texkit_level_h(this.__wbg_ptr, l);
        return ret >>> 0;
    }
    /**
     * @param {number} l
     * @returns {number}
     */
    level_w(l) {
        const ret = wasm.texkit_level_w(this.__wbg_ptr, l);
        return ret >>> 0;
    }
    /**
     * The picture written into `room` as the decoder gave it (top row first), made RGBA with alpha as stored and bottom
     * row first, within each of `layers` bands of rows on its own (a strip of square layers: each layer's rows turned
     * in place, as src/workers/veg.worker.ts flipInto did). `fmt`: 0 RGBA, 1 RGBX (alpha 255), 2 BGRA, 3 BGRX.
     * @param {number} fmt
     * @param {number} layers
     */
    load(fmt, layers) {
        wasm.texkit_load(this.__wbg_ptr, fmt, layers);
    }
    /**
     * The mip levels below the loaded picture, down to 1 x 1, made here so the GPU makes none while the game runs
     * (13 Dec 2026: three.js rebuilt a texture array's every level after each layer it sent, 118 times for the barks
     * and the shrubs, about 17 ms of the GPU's time each). The picture is a strip of `layers` layers, each `width` x
     * height / `layers` (one: a flat picture); each texel the mean of the four under it, its colour averaged as light
     * where `srgb` (the sRGB decode table, the 4096-step encode), its alpha and a linear picture's channels as they
     * are, rounded. Each level holds all the layers one after another (`level_at`, and `level_w` x `level_h` a layer);
     * returns how many levels. Checked against the GPU's own generateMipmap: tools/veg/texcheck.ts mipCheck
     * @param {number} layers
     * @param {boolean} srgb
     * @returns {number}
     */
    mips(layers, srgb) {
        const ret = wasm.texkit_mips(this.__wbg_ptr, layers, srgb);
        return ret >>> 0;
    }
    /**
     * @param {Float32Array} lin
     * @param {Uint8Array} enc
     */
    constructor(lin, enc) {
        const ptr0 = passArrayF32ToWasm0(lin, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray8ToWasm0(enc, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.texkit_new(ptr0, len0, ptr1, len1);
        this.__wbg_ptr = ret;
        TexKitFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @returns {number}
     */
    out_ptr() {
        const ret = wasm.texkit_out_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    px_len() {
        const ret = wasm.texkit_px_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    px_ptr() {
        const ret = wasm.texkit_px_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * Room for a w x h picture (RGBA): its bytes are written straight into it (`px_ptr`), then `load` sorts them
     * @param {number} w
     * @param {number} h
     * @returns {number}
     */
    room(w, h) {
        const ret = wasm.texkit_room(this.__wbg_ptr, w, h);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    width() {
        const ret = wasm.texkit_width(this.__wbg_ptr);
        return ret >>> 0;
    }
}
if (Symbol.dispose) TexKit.prototype[Symbol.dispose] = TexKit.prototype.free;
function __wbg_get_imports() {
    const import0 = {
        __proto__: null,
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
        "./accra_veg_bg.js": import0,
    };
}

const EditsFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_edits_free(ptr, 1));
const PlantsFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_plants_free(ptr, 1));
const SelectorFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_selector_free(ptr, 1));
const TexKitFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_texkit_free(ptr, 1));

function _assertClass(instance, klass) {
    if (!(instance instanceof klass)) {
        throw new Error(`expected instance of ${klass.name}`);
    }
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
        module_or_path = new URL('accra_veg_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
