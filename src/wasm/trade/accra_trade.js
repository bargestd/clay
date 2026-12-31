/* @ts-self-types="./accra_trade.d.ts" */

/**
 * Drinks somebody else has put out, one by one (Chale City Mall's shelves: wasm/accra-mall stock.rs says which stand where): dealt to the same meshes by the
 * same rules as the stands' own. Its calls are named as `Trade`'s, so src/render/tradeDrinks.ts draws either
 */
export class Shelf {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        ShelfFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_shelf_free(ptr, 0);
    }
    /**
     * dealt as seen from there (three's axes); `view` as `select` has it
     * @param {Float32Array} view
     * @param {number} x
     * @param {number} y
     * @param {number} z
     */
    deal(view, x, y, z) {
        const ptr0 = passArrayF32ToWasm0(view, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.shelf_deal(this.__wbg_ptr, ptr0, len0, x, y, z);
    }
    /**
     * @param {number} level
     * @returns {number}
     */
    drinks_count(level) {
        const ret = wasm.shelf_drinks_count(this.__wbg_ptr, level);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    drinks_nearest() {
        const ret = wasm.shelf_drinks_nearest(this.__wbg_ptr);
        return ret;
    }
    /**
     * @param {number} level
     * @returns {number}
     */
    drinks_ptr(level) {
        const ret = wasm.shelf_drinks_ptr(this.__wbg_ptr, level);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    drinks_step() {
        const ret = wasm.shelf_drinks_step(this.__wbg_ptr);
        return ret;
    }
    constructor() {
        const ret = wasm.shelf_new();
        this.__wbg_ptr = ret;
        ShelfFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * the bottles there are, 16 floats each (drinks.rs BOTTLE)
     * @param {Float32Array} bottles
     */
    put(bottles) {
        const ptr0 = passArrayF32ToWasm0(bottles, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.shelf_put(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * @param {Float32Array} needs
     */
    set_drink_needs(needs) {
        const ptr0 = passArrayF32ToWasm0(needs, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.shelf_set_drink_needs(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * @param {number} reach
     * @param {number} most
     * @param {number} real
     * @param {number} near
     * @param {Uint32Array} room
     * @param {number} ice_to
     * @param {number} ice_room
     * @param {number} feet_to
     */
    set_drink_reach(reach, most, real, near, room, ice_to, ice_room, feet_to) {
        const ptr0 = passArray32ToWasm0(room, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.shelf_set_drink_reach(this.__wbg_ptr, reach, most, real, near, ptr0, len0, ice_to, ice_room, feet_to);
    }
}
if (Symbol.dispose) Shelf.prototype[Symbol.dispose] = Shelf.prototype.free;

export class Trade {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        TradeFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_trade_free(ptr, 0);
    }
    /**
     * stands whose ground is wanted after a `select`: four points each at `points_ptr` (x, y as f64), their heights to be
     * written at `heights_ptr` (f64), then `grounded`
     * @returns {number}
     */
    asked() {
        const ret = wasm.trade_asked(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * stands at a level at the last refresh
     * @param {number} level
     * @returns {number}
     */
    at_level(level) {
        const ret = wasm.trade_at_level(this.__wbg_ptr, level);
        return ret >>> 0;
    }
    /**
     * what somebody carries on their head: the bottles of a set in its own frame, packed one of 64 ways (BOTTLE floats each;
     * src/render/tradeLoads.ts, once for each look at loading; its painted faces are told the same `look`)
     * @param {number} set
     * @param {number} look
     * @param {number} chill
     * @returns {Float32Array}
     */
    carried_drinks(set, look, chill) {
        const ret = wasm.trade_carried_drinks(this.__wbg_ptr, set, look, chill);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * what is solid of the city's own in a box of the ground, for its block's collision job (src/gen/collide.ts), which
     * has the ground: PRIM_REC each, and in the last three whether the ground's height at the stand is still to be added
     * (1) and the stand's own x, y
     * @param {number} x0
     * @param {number} y0
     * @param {number} x1
     * @param {number} y1
     * @param {number} hour
     * @returns {Float32Array}
     */
    city_solids(x0, y0, x1, y1, hour) {
        const ret = wasm.trade_city_solids(this.__wbg_ptr, x0, y0, x1, y1, hour);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * how far the nearest stand drawn in its pieces is from the last `select`'s camera (m; infinite: none)
     * @returns {number}
     */
    closest() {
        const ret = wasm.trade_closest(this.__wbg_ptr);
        return ret;
    }
    /**
     * @param {number} mesh
     * @returns {number}
     */
    count(mesh) {
        const ret = wasm.trade_count(this.__wbg_ptr, mesh);
        return ret >>> 0;
    }
    /**
     * the stands open near a place, the nearest `cap` of them, for the street life (wasm/accra-sim hawk.rs set_stands,
     * CROWD_F floats each: key, east, north, foot, three's yaw, how busy, the seller's x and z, pose, how many customers'
     * places, four of them, how far the seller's feet are over the foot, and each customer's, what each does; then what each
     * sits on, the seller first: seats.rs). The places are sized with the stand; a key is
     * the stand's for good (the city's its record's number, a placed one's from its seed)
     * @param {number} x
     * @param {number} y
     * @param {number} r
     * @param {number} cap
     * @param {number} hour
     * @returns {Float32Array}
     */
    crowd(x, y, r, cap, hour) {
        const ret = wasm.trade_crowd(this.__wbg_ptr, x, y, r, cap, hour);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the drinks of the last `select` dealt to their meshes again, the eye having gone further than `drinks_step` (three's axes)
     * @param {number} cx
     * @param {number} cy
     * @param {number} cz
     */
    deal_drinks(cx, cy, cz) {
        wasm.trade_deal_drinks(this.__wbg_ptr, cx, cy, cz);
    }
    /**
     * the bottles of a list after a `select` or a `deal_drinks` (drinks.rs LISTS; after them the lumps of ice near and further, the
     * mugs' handles near, further and plain, those whose feet are drawn), BOTTLE floats each at `drinks_ptr`
     * @param {number} level
     * @returns {number}
     */
    drinks_count(level) {
        const ret = wasm.trade_drinks_count(this.__wbg_ptr, level);
        return ret >>> 0;
    }
    /**
     * how far off the nearest of them is (m)
     * @returns {number}
     */
    drinks_nearest() {
        const ret = wasm.trade_drinks_nearest(this.__wbg_ptr);
        return ret;
    }
    /**
     * @param {number} level
     * @returns {number}
     */
    drinks_ptr(level) {
        const ret = wasm.trade_drinks_ptr(this.__wbg_ptr, level);
        return ret >>> 0;
    }
    /**
     * how far the eye may go before they are dealt again (m; infinite: there are none)
     * @returns {number}
     */
    drinks_step() {
        const ret = wasm.trade_drinks_step(this.__wbg_ptr);
        return ret;
    }
    /**
     * the city's own of a kind (its recipe) that stands where an edit says it did, by its record's index, or -1. `z`: its foot's
     * height, of one on a floor or a shelf, where others stand right over it (NaN: on the ground, or not known)
     * @param {number} kind
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @returns {number}
     */
    find(kind, x, y, z) {
        const ret = wasm.trade_find(this.__wbg_ptr, kind, x, y, z);
        return ret;
    }
    /**
     * whether the shops' goods are other than at the last call (their solids are asked for again)
     * @returns {boolean}
     */
    fronts_moved() {
        const ret = wasm.trade_fronts_moved(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * the heights are written: the stands stand on the ground (another `select` draws them)
     */
    grounded() {
        wasm.trade_grounded(this.__wbg_ptr);
    }
    /**
     * @returns {number}
     */
    heights_ptr() {
        const ret = wasm.trade_heights_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} mesh
     * @returns {number}
     */
    insts_ptr(mesh) {
        const ret = wasm.trade_insts_ptr(this.__wbg_ptr, mesh);
        return ret >>> 0;
    }
    /**
     * a car has knocked over the stand whose solid box stood over (x, y): not drawn from now on. What its loose body is
     * drawn with: its recipe, its box's middle over its foot (x, its underside, z), its size, its colours A, B, C, and
     * its age and seed as an instance has them. Empty: none stands there
     * @param {number} x
     * @param {number} y
     * @returns {Float32Array}
     */
    knock(x, y) {
        const ret = wasm.trade_knock(this.__wbg_ptr, x, y);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the lamps of the stands open near a place, the nearest `cap` of them, as records of the local lights (20 floats:
     * src/render/lights/records.ts writeLight): a bare LED bulb each, most of them cool, one in three warm
     * @param {number} x
     * @param {number} y
     * @param {number} r
     * @param {number} cap
     * @param {number} hour
     * @returns {Float32Array}
     */
    lamps(x, y, r, cap, hour) {
        const ret = wasm.trade_lamps(this.__wbg_ptr, x, y, r, cap, hour);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the light of the lamps over each, one float (barlight.rs)
     * @param {number} mesh
     * @returns {number}
     */
    lits_ptr(mesh) {
        const ret = wasm.trade_lits_ptr(this.__wbg_ptr, mesh);
        return ret >>> 0;
    }
    /**
     * the stand knocked loose that stood at (x, y), where its body is now: `p` and `q` the underside of its solid box and
     * its turn (three's). Its matrix (column by column) and its instance are at `loose_ptr`, twenty numbers; no size when
     * none stood there. Once a frame for each loose one (src/game/draw.ts drawLoose)
     * @param {number} x
     * @param {number} y
     * @param {number} px
     * @param {number} py
     * @param {number} pz
     * @param {number} qx
     * @param {number} qy
     * @param {number} qz
     * @param {number} qw
     */
    loose(x, y, px, py, pz, qx, qy, qz, qw) {
        wasm.trade_loose(this.__wbg_ptr, x, y, px, py, pz, qx, qy, qz, qw);
    }
    /**
     * @returns {number}
     */
    loose_ptr() {
        const ret = wasm.trade_loose_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} mesh
     * @returns {number}
     */
    mats_ptr(mesh) {
        const ret = wasm.trade_mats_ptr(this.__wbg_ptr, mesh);
        return ret >>> 0;
    }
    /**
     * the stands standing on known ground within `r` m of a place, the city's and the placed: 8 floats each (recipe, x, y,
     * foot, heading's sine and cosine, size, seed), at most `cap`, for their people and their solids
     * @param {number} x
     * @param {number} y
     * @param {number} r
     * @param {number} cap
     * @param {number} hour
     * @returns {Float32Array}
     */
    near(x, y, r, cap, hour) {
        const ret = wasm.trade_near(this.__wbg_ptr, x, y, r, cap, hour);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * `meshes`: how many the pack has; `recipes`, `pieces`, `colours`: its tables
     * @param {number} meshes
     * @param {Float32Array} recipes
     * @param {Float32Array} pieces
     * @param {Float32Array} colours
     */
    constructor(meshes, recipes, pieces, colours) {
        const ptr0 = passArrayF32ToWasm0(recipes, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(pieces, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF32ToWasm0(colours, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ret = wasm.trade_new(meshes, ptr0, len0, ptr1, len1, ptr2, len2);
        this.__wbg_ptr = ret;
        TradeFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * what the matrices of the last `select` are told from (the city's x and y, m): the page sets the group there. Far from
     * the city's middle a float knows a place to a millimetre, which is seen on a glass at arm's length
     * @returns {number}
     */
    origin_x() {
        const ret = wasm.trade_origin_x(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    origin_y() {
        const ret = wasm.trade_origin_y(this.__wbg_ptr);
        return ret;
    }
    /**
     * the outlines of the city's and the placed stands in a box of the ground (and a kiosk's length round it), eight floats
     * each (four corners, x and y), for what a house's yard is laid out with after them (wasm/accra-gen yard.rs `stands`)
     * @param {number} x0
     * @param {number} y0
     * @param {number} x1
     * @param {number} y1
     * @returns {Float32Array}
     */
    outlines(x0, y0, x1, y1) {
        const ret = wasm.trade_outlines(this.__wbg_ptr, x0, y0, x1, y1);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the colour (0xRRGGBB) a stand of a seed picks for itself where none is set: `k` 0 its A, 1 its B, 2 its C
     * @param {number} recipe
     * @param {number} seed
     * @param {number} k
     * @returns {number}
     */
    own_colour(recipe, seed, k) {
        const ret = wasm.trade_own_colour(this.__wbg_ptr, recipe, seed, k);
        return ret;
    }
    /**
     * the stand a ray meets first (three's axes, `d` of length 1) within `far` m: how far along, which of the city's
     * (its record's index; -1 - n the nth placed), its recipe, x, y, foot. Empty: none
     * @param {number} ox
     * @param {number} oy
     * @param {number} oz
     * @param {number} dx
     * @param {number} dy
     * @param {number} dz
     * @param {number} far
     * @returns {Float32Array}
     */
    pick(ox, oy, oz, dx, dy, dz, far) {
        const ret = wasm.trade_pick(this.__wbg_ptr, ox, oy, oz, dx, dy, dz, far);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the same of the ones placed in the editor, `feet` the height each stands at
     * @param {Float32Array} feet
     * @param {number} hour
     * @returns {Float32Array}
     */
    placed_solids(feet, hour) {
        const ptr0 = passArrayF32ToWasm0(feet, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.trade_placed_solids(this.__wbg_ptr, ptr0, len0, hour);
        var v2 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v2;
    }
    /**
     * @returns {number}
     */
    points_ptr() {
        const ret = wasm.trade_points_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the ground the stands take within `r` m of a place, for the grass to be kept off it (src/render/grassPress.ts), as
     * its two attributes take them, one after the other, four floats a stand in each, in three's axes: the middle of what
     * is solid of it and its foot (x, y, z, 0); the way its width runs (x, z), half its depth and its width. Shut ones too:
     * the ground under them is as trodden
     * @param {number} x
     * @param {number} y
     * @param {number} r
     * @param {number} cap
     * @returns {Float32Array}
     */
    press_boxes(x, y, r, cap) {
        const ret = wasm.trade_press_boxes(this.__wbg_ptr, x, y, r, cap);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the city's own as it came: its record
     * @param {number} i
     * @returns {Float32Array}
     */
    record(i) {
        const ret = wasm.trade_record(this.__wbg_ptr, i);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * how many of them, the first, are in the picture; the others only throw a shadow into it
     * @param {number} mesh
     * @returns {number}
     */
    seen(mesh) {
        const ret = wasm.trade_seen(this.__wbg_ptr, mesh);
        return ret >>> 0;
    }
    /**
     * which are drawn at which level: `view` viewCull.pack's 33 floats, the camera in three's axes, the levels' reach (m;
     * near 0: none are made into pieces), the hour (0..24)
     * @param {Float32Array} view
     * @param {number} cx
     * @param {number} cy
     * @param {number} cz
     * @param {number} near
     * @param {number} mid
     * @param {number} far
     * @param {number} hour
     */
    select(view, cx, cy, cz, near, mid, far, hour) {
        const ptr0 = passArrayF32ToWasm0(view, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.trade_select(this.__wbg_ptr, ptr0, len0, cx, cy, cz, near, mid, far, hour);
    }
    /**
     * the lamps of the hand-built bars (barlight.rs LAMP floats each), all of them each time: what stands in them has their
     * light where no real light reaches
     * @param {Float32Array} rows
     */
    set_bar_lamps(rows) {
        const ptr0 = passArrayF32ToWasm0(rows, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.trade_set_bar_lamps(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * where the hawkers at red lights keep their stores now (the simulation's: src/render/tradeLoads.ts): x, y, height,
     * heading each, of recipe `recipe`
     * @param {number} recipe
     * @param {Float32Array} at
     */
    set_bases(recipe, at) {
        const ptr0 = passArrayF32ToWasm0(at, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.trade_set_bases(this.__wbg_ptr, recipe, ptr0, len0);
    }
    /**
     * the city's own: REC floats each, all of them, once
     * @param {Float32Array} recs
     */
    set_city(recs) {
        const ptr0 = passArrayF32ToWasm0(recs, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.trade_set_city(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * the city's own as the pipeline packs them (public/data/v1/stands.bin, pipeline/accra_pipeline/trade.py: "TRD2", the
     * count, the cells, each cell's place and first stand, then the columns); how many there are, 0 for another file
     * @param {Uint8Array} b
     * @returns {number}
     */
    set_city_file(b) {
        const ptr0 = passArray8ToWasm0(b, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.trade_set_city_file(this.__wbg_ptr, ptr0, len0);
        return ret >>> 0;
    }
    /**
     * the pieces as they are at arm's reach (trade_close.bin, Quality.tradeClose): within `reach` m; `swaps` four numbers
     * each: a piece's near solid and clear mesh and its close ones (-1: no such part), numbered on from the pack's own
     * @param {number} reach
     * @param {number} meshes
     * @param {Int32Array} swaps
     */
    set_close(reach, meshes, swaps) {
        const ptr0 = passArray32ToWasm0(swaps, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.trade_set_close(this.__wbg_ptr, reach, meshes, ptr0, len0);
    }
    /**
     * from how far off each mesh is good enough for each drink (bottles.rs `bottle_needs`)
     * @param {Float32Array} needs
     */
    set_drink_needs(needs) {
        const ptr0 = passArrayF32ToWasm0(needs, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.trade_set_drink_needs(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * within `reach` m of the eye a stand's drinks are drawn one by one, `most` at most (Quality.drinks), seen through nearer than
     * `real`; what their meshes' distances are taken by; each list's room (drinks.rs LISTS); the ice's reach and room; how near
     * their feet are drawn
     * @param {number} reach
     * @param {number} most
     * @param {number} real
     * @param {number} near
     * @param {Uint32Array} room
     * @param {number} ice_to
     * @param {number} ice_room
     * @param {number} feet_to
     */
    set_drink_reach(reach, most, real, near, room, ice_to, ice_room, feet_to) {
        const ptr0 = passArray32ToWasm0(room, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.trade_set_drink_reach(this.__wbg_ptr, reach, most, real, near, ptr0, len0, ice_to, ice_room, feet_to);
    }
    /**
     * the drinks' places at the end of trade.bin (drinks.rs `put`)
     * @param {Float32Array} sets
     * @param {Float32Array} places
     * @param {Float32Array} lists
     * @param {Uint32Array} items
     */
    set_drinks(sets, places, lists, items) {
        const ptr0 = passArrayF32ToWasm0(sets, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(places, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF32ToWasm0(lists, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArray32ToWasm0(items, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        wasm.trade_set_drinks(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3);
    }
    /**
     * the editor's changes to the city's own (EDIT floats each), all of them each time
     * @param {Float32Array} edits
     */
    set_edits(edits) {
        const ptr0 = passArrayF32ToWasm0(edits, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.trade_set_edits(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * the recipe each kind of shop puts outside (src/gen/openings.ts SHOP_KINDS' order)
     * @param {Uint32Array} of
     */
    set_front_recipes(of) {
        const ptr0 = passArray32ToWasm0(of, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.trade_set_front_recipes(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * a chunk's props (src/gen/buildingDetail.ts: type, x, y, ground, heading, variant): the goods out in front of its
     * shops are taken from them; none drops the chunk's
     * @param {number} key
     * @param {Float32Array} props
     */
    set_fronts(key, props) {
        const ptr0 = passArrayF32ToWasm0(props, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.trade_set_fronts(this.__wbg_ptr, key, ptr0, len0);
    }
    /**
     * where each recipe's lamp hangs: three floats a recipe, x, height (below 0: it has none), z
     * @param {Float32Array} t
     */
    set_lamps(t) {
        const ptr0 = passArrayF32ToWasm0(t, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.trade_set_lamps(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * how far the long recipes' far form is drawn (Quality.tradeLong, m; 0 or less than the others' reach: as the others)
     * @param {number} reach
     */
    set_long(reach) {
        wasm.trade_set_long(this.__wbg_ptr, reach);
    }
    /**
     * stands drawn at the near level at most (Quality.tradeNearCap; 0: all within its reach)
     * @param {number} n
     */
    set_near_cap(n) {
        wasm.trade_set_near_cap(this.__wbg_ptr, n);
    }
    /**
     * who stands at each recipe's stands, seventeen floats a recipe: the seller's x, height and z, the pose (-1 nobody, 0
     * standing, 1 seated), how many places customers have, four of those (x, z), and what each does there (hawk.rs STAND_F)
     * @param {Float32Array} t
     */
    set_people(t) {
        const ptr0 = passArrayF32ToWasm0(t, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.trade_set_people(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * the ones placed from the asset library: REC floats each, all of them each time
     * @param {Float32Array} recs
     */
    set_placed(recs) {
        const ptr0 = passArrayF32ToWasm0(recs, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.trade_set_placed(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * what in the recipes is sat on, and the tables: eight floats each (seats.rs Place, after the recipe's number)
     * @param {Float32Array} t
     */
    set_seats(t) {
        const ptr0 = passArrayF32ToWasm0(t, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.trade_set_seats(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * the recipes' solid boxes, seven floats each (the recipe, its middle and size in the stand's frame): a stand is
     * solid as the one box round them
     * @param {Float32Array} boxes
     */
    set_solids(boxes) {
        const ptr0 = passArrayF32ToWasm0(boxes, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.trade_set_solids(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * how far the eye may go before the stands are chosen again (m; infinite: none has drinks to draw soon, and none near was left out
     * for being beside the view)
     * @returns {number}
     */
    stands_step() {
        const ret = wasm.trade_stands_step(this.__wbg_ptr);
        return ret;
    }
    /**
     * the stations nearest a place, at most `cap`: middle (east, north) and reach each, for the porters (hawk.rs
     * set_porters)
     * @param {number} x
     * @param {number} y
     * @param {number} cap
     * @returns {Float32Array}
     */
    stations_near(x, y, cap) {
        const ret = wasm.trade_stations_near(this.__wbg_ptr, x, y, cap);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {number}
     */
    total() {
        const ret = wasm.trade_total(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the ground moved (a sculpt, a road laid again): every stand on it asks again
     */
    unground() {
        wasm.trade_unground(this.__wbg_ptr);
    }
    /**
     * the city's own whose place, as the city has them, is in a box of the ground: their records' indices
     * @param {number} x0
     * @param {number} y0
     * @param {number} x1
     * @param {number} y1
     * @returns {Uint32Array}
     */
    within(x0, y0, x1, y1) {
        const ret = wasm.trade_within(this.__wbg_ptr, x0, y0, x1, y1);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
}
if (Symbol.dispose) Trade.prototype[Symbol.dispose] = Trade.prototype.free;

/**
 * its triangles, the wall's first: it hides most of the rest
 * @param {Uint32Array} sizes
 * @param {number} k
 * @returns {Uint16Array}
 */
export function bottle_faces(sizes, k) {
    const ptr0 = passArray32ToWasm0(sizes, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.bottle_faces(ptr0, len0, k);
    var v2 = getArrayU16FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 2, 2);
    return v2;
}

/**
 * each drink's height (m), then from how many metres each mesh is good enough for it, its cap on, then off
 * @param {Uint8Array} file
 * @returns {Float32Array}
 */
export function bottle_needs(file) {
    const ptr0 = passArray8ToWasm0(file, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.bottle_needs(ptr0, len0);
    var v2 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v2;
}

/**
 * its vertices: which column (0 the one towards the eye, whole numbers either way), which ring (of all the meshes' together), and
 * packed in one: 1 for the top's · 4 x the mesh · 64 x how many columns there are each side of the middle
 * @param {Uint32Array} sizes
 * @param {number} k
 * @returns {Float32Array}
 */
export function bottle_points(sizes, k) {
    const ptr0 = passArray32ToWasm0(sizes, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.bottle_points(ptr0, len0, k);
    var v2 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v2;
}

/**
 * the drinks' table as the shader reads it, four floats a texel: the file's own rows, then for each drink the rows its rings take.
 * A mesh's head: steps, columns on them each side, a cork's steps, flags (rings.py) · a wall's ring: how far along
 * the outline, the least and the greatest rise of its faces, the outline's sample · a top's ring: how far along, 1 a hem, 0, its part
 * @param {Uint8Array} file
 * @returns {Float32Array}
 */
export function bottle_table(file) {
    const ptr0 = passArray8ToWasm0(file, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.bottle_table(ptr0, len0);
    var v2 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v2;
}

/**
 * its triangles
 * @param {number} along
 * @param {number} round
 * @returns {Uint16Array}
 */
export function handle_faces(along, round) {
    const ret = wasm.handle_faces(along, round);
    var v1 = getArrayU16FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 2, 2);
    return v1;
}

/**
 * half a mug's handle (part 4): how far round the half towards the eye 0..1, how far up it; the vertex shader bends it by its
 * row's bow
 * @param {number} along
 * @param {number} round
 * @returns {Float32Array}
 */
export function handle_points(along, round) {
    const ret = wasm.handle_points(along, round);
    var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v1;
}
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
        "./accra_trade_bg.js": import0,
    };
}

const ShelfFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_shelf_free(ptr, 1));
const TradeFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_trade_free(ptr, 1));

function getArrayF32FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getFloat32ArrayMemory0().subarray(ptr / 4, ptr / 4 + len);
}

function getArrayU16FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getUint16ArrayMemory0().subarray(ptr / 2, ptr / 2 + len);
}

function getArrayU32FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getUint32ArrayMemory0().subarray(ptr / 4, ptr / 4 + len);
}

let cachedFloat32ArrayMemory0 = null;
function getFloat32ArrayMemory0() {
    if (cachedFloat32ArrayMemory0 === null || cachedFloat32ArrayMemory0.byteLength === 0) {
        cachedFloat32ArrayMemory0 = new Float32Array(wasm.memory.buffer);
    }
    return cachedFloat32ArrayMemory0;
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
        module_or_path = new URL('accra_trade_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
