/* @ts-self-types="./accra_sea.d.ts" */

/**
 * the boats under way, on the page (src/render/water/boatRuns.ts)
 */
export class BoatRuns {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        BoatRunsFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_boatruns_free(ptr, 0);
    }
    /**
     * the places along them the page says the water of: x, z each
     * @returns {Float32Array}
     */
    along() {
        const ret = wasm.boatruns_along(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * what of the water each wake lies on: 16 a wake (run.rs BOXES)
     * @returns {number}
     */
    boxes_ptr() {
        const ret = wasm.boatruns_boxes_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * she is as the physics has her (`driven_in` written): whether it had her before, how far from then to now, how long that is (s), where
     * either counts its places from (east, north), the boats' clock, the eye, how many times as far her leaner levels are drawn
     * @param {number} i
     * @param {boolean} before
     * @param {number} f
     * @param {number} gap
     * @param {number} pox
     * @param {number} poy
     * @param {number} ox
     * @param {number} oy
     * @param {number} t
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} times
     */
    driven(i, before, f, gap, pox, poy, ox, oy, t, x, y, z, times) {
        wasm.boatruns_driven(this.__wbg_ptr, i, before, f, gap, pox, poy, ox, oy, t, x, y, z, times);
    }
    /**
     * @returns {number}
     */
    driven_in() {
        const ret = wasm.boatruns_driven_in(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    driven_out() {
        const ret = wasm.boatruns_driven_out(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the player's boats (driven.rs), beside the runs: how many there may be, the numbers told of one (twice: before and now) and given back of one
     * @returns {Uint32Array}
     */
    static driven_sizes() {
        const ret = wasm.boatruns_driven_sizes();
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the boats at `t` (the runs' clock), and the wakes of the nearest to (x, z): how many
     * @param {number} t
     * @param {number} x
     * @param {number} z
     * @param {number} reach
     * @param {number} most
     * @returns {number}
     */
    frame(t, x, z, reach, most) {
        const ret = wasm.boatruns_frame(this.__wbg_ptr, t, x, z, reach, most);
        return ret >>> 0;
    }
    /**
     * where the first boat of the last run is: x, z, the way she goes (x, z), how fast (the one the test page sends past)
     * @param {number} t
     * @returns {Float64Array}
     */
    last(t) {
        const ret = wasm.boatruns_last(this.__wbg_ptr, t);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    constructor() {
        const ret = wasm.boatruns_new();
        this.__wbg_ptr = ret;
        BoatRunsFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * where each painting's boats begin, and the end of the last
     * @returns {Uint32Array}
     */
    paintings() {
        const ret = wasm.boatruns_paintings(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {number}
     */
    place_ptr() {
        const ret = wasm.boatruns_place_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * how the boats ride (the place worker's answer: 4 a boat, and 4 more of the water on their sides), for what they throw up
     * @param {Float32Array} at
     * @param {Float32Array} wave
     */
    rides(at, wave) {
        const ptr0 = passArrayF32ToWasm0(at, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(wave, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        wasm.boatruns_rides(this.__wbg_ptr, ptr0, len0, ptr1, len1);
    }
    /**
     * @returns {number}
     */
    round_ptr() {
        const ret = wasm.boatruns_round_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * all the runs there are (run.rs Runs::set), and how deep the canoes and the jet skis sit; how many go
     * @param {Float64Array} row
     * @param {number} canoe
     * @param {number} ski
     * @returns {number}
     */
    set(row, canoe, ski) {
        const ptr0 = passArrayF64ToWasm0(row, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.boatruns_set(this.__wbg_ptr, ptr0, len0, canoe, ski);
        return ret >>> 0;
    }
    /**
     * numbers a wake, the places in one, numbers before them; a tile's side (m) and its texels
     * @returns {Float64Array}
     */
    static sizes() {
        const ret = wasm.boatruns_sizes();
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * the water they throw up to `t` (spray.rs), measured from (ox, oz), seen from (x, z): how many groups of drops
     * @param {number} t
     * @param {number} ox
     * @param {number} oz
     * @param {number} x
     * @param {number} z
     * @param {number} flat
     * @param {number} room
     * @returns {number}
     */
    spray(t, ox, oz, x, z, flat, room) {
        const ret = wasm.boatruns_spray(this.__wbg_ptr, t, ox, oz, x, z, flat, room);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    spray_ptr() {
        const ret = wasm.boatruns_spray_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the `i`th is a craft of kind `kind` now; under 0: nobody's
     * @param {number} i
     * @param {number} kind
     * @returns {boolean}
     */
    takes(i, kind) {
        const ret = wasm.boatruns_takes(this.__wbg_ptr, i, kind);
        return ret !== 0;
    }
    /**
     * @returns {number}
     */
    tiles_ptr() {
        const ret = wasm.boatruns_tiles_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    trail_ptr() {
        const ret = wasm.boatruns_trail_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
}
if (Symbol.dispose) BoatRuns.prototype[Symbol.dispose] = BoatRuns.prototype.free;

/**
 * what floats, in the place worker (src/gen/place/buoy.ts)
 */
export class Buoys {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        BuoysFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_buoys_free(ptr, 0);
    }
    /**
     * @returns {number}
     */
    at_ptr() {
        const ret = wasm.buoys_at_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the surf: the beaches (bed.rs Beach::read), each floater's place off the shore (3: m, and the way out, x and z), and
     * the page's waves now (Sea::surf_state)
     * @param {Float64Array} row
     */
    beach(row) {
        const ptr0 = passArrayF64ToWasm0(row, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.buoys_beach(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * @param {Float32Array} calm
     */
    calm(calm) {
        const ptr0 = passArrayF32ToWasm0(calm, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.buoys_calm(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * @param {Float32Array} hulls
     */
    floaters(hulls) {
        const ptr0 = passArrayF32ToWasm0(hulls, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.buoys_floaters(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * @param {number} size
     */
    constructor(size) {
        const ret = wasm.buoys_new(size);
        this.__wbg_ptr = ret;
        BuoysFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * one of the noise's fields
     * @param {number} k
     * @param {Float32Array} heights
     */
    noise(k, heights) {
        const ptr0 = passArrayF32ToWasm0(heights, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.buoys_noise(this.__wbg_ptr, k, ptr0, len0);
    }
    /**
     * @param {Float32Array} off
     */
    off(off) {
        const ptr0 = passArrayF32ToWasm0(off, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.buoys_off(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * @returns {number}
     */
    rate_ptr() {
        const ret = wasm.buoys_rate_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * `t`: the page's clock, `run`: the boats' own
     * @param {number} t
     * @param {number} run
     */
    step(t, run) {
        wasm.buoys_step(this.__wbg_ptr, t, run);
    }
    /**
     * @param {Float64Array} state
     */
    surf(state) {
        const ptr0 = passArrayF64ToWasm0(state, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.buoys_surf(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * the boats under way (run.rs), and the water along their runs (buoy.rs WATER a mark); they come after those handed to `floaters`
     * @param {Float64Array} row
     * @param {Float32Array} water
     * @returns {number}
     */
    under_way(row, water) {
        const ptr0 = passArrayF64ToWasm0(row, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(water, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.buoys_under_way(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        return ret >>> 0;
    }
    /**
     * with the wind's waves: the water against each one's waterline, 4 a floater
     * @returns {number}
     */
    wave_ptr() {
        const ret = wasm.buoys_wave_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * a water's waves now: the sea's (0) or the inland water's (1); no layers and no copies: that water is not there
     * @param {number} kind
     * @param {number} ox
     * @param {number} oz
     * @param {Float32Array} copies
     * @param {Float32Array} layers
     */
    waves(kind, ox, oz, copies, layers) {
        const ptr0 = passArrayF32ToWasm0(copies, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(layers, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        wasm.buoys_waves(this.__wbg_ptr, kind, ox, oz, ptr0, len0, ptr1, len1);
    }
    /**
     * the wind's waves as the page drew them last (src/render/gpuocean/windsea.ts `now`): cos and sin of the first sheet's turn, one
     * over its side, how steep, how long against their own lengths, the clock; none: there are none
     * @param {Float64Array} now
     */
    wind(now) {
        const ptr0 = passArrayF64ToWasm0(now, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.buoys_wind(this.__wbg_ptr, ptr0, len0);
    }
}
if (Symbol.dispose) Buoys.prototype[Symbol.dispose] = Buoys.prototype.free;

export class Catch {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        CatchFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_catch_free(ptr, 0);
    }
    /**
     * @returns {Float32Array}
     */
    static far() {
        const ret = wasm.catch_far();
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * a kind of fish at a level of the pack's, one after the other: for each kind its nearer and its farther level (src/render/catch.ts KINDS)
     * @param {number} layer
     * @param {Int16Array} places
     * @param {Int8Array} normals
     * @param {Uint16Array} uvs
     * @param {Uint16Array} index
     */
    fish(layer, places, normals, uvs, index) {
        const ptr0 = passArray16ToWasm0(places, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray8ToWasm0(normals, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray16ToWasm0(uvs, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArray16ToWasm0(index, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        wasm.catch_fish(this.__wbg_ptr, layer, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3);
    }
    /**
     * catch `which` (src/render/catch.ts CATCHES) at a level, near to far
     * @param {number} which
     * @param {number} level
     * @returns {CatchMesh}
     */
    make(which, level) {
        const ret = wasm.catch_make(this.__wbg_ptr, which, level);
        return CatchMesh.__wrap(ret);
    }
    constructor() {
        const ret = wasm.catch_new();
        this.__wbg_ptr = ret;
        CatchFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
}
if (Symbol.dispose) Catch.prototype[Symbol.dispose] = Catch.prototype.free;

/**
 * a catch made: corners (m), normals (4 x i8), places on the picture (2 x u16), its shade and which picture (4 x u8; 255: none, its colour alone)
 */
export class CatchMesh {
    static __wrap(ptr) {
        const obj = Object.create(CatchMesh.prototype);
        obj.__wbg_ptr = ptr;
        CatchMeshFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        CatchMeshFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_catchmesh_free(ptr, 0);
    }
    /**
     * @returns {Uint32Array}
     */
    indices() {
        const ret = wasm.catchmesh_indices(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Uint8Array}
     */
    looks() {
        const ret = wasm.catchmesh_looks(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * @returns {Int8Array}
     */
    normals() {
        const ret = wasm.catchmesh_normals(this.__wbg_ptr);
        var v1 = getArrayI8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * @returns {Float32Array}
     */
    places() {
        const ret = wasm.catchmesh_places(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Uint16Array}
     */
    uvs() {
        const ret = wasm.catchmesh_uvs(this.__wbg_ptr);
        var v1 = getArrayU16FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 2, 2);
        return v1;
    }
}
if (Symbol.dispose) CatchMesh.prototype[Symbol.dispose] = CatchMesh.prototype.free;

export class CraftMesh {
    static __wrap(ptr) {
        const obj = Object.create(CraftMesh.prototype);
        obj.__wbg_ptr = ptr;
        CraftMeshFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        CraftMeshFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_craftmesh_free(ptr, 0);
    }
    /**
     * least x, y, z, most x, y, z
     * @returns {Float32Array}
     */
    bounds() {
        const ret = wasm.craftmesh_bounds(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Uint8Array}
     */
    colours() {
        const ret = wasm.craftmesh_colours(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * @returns {Uint16Array}
     */
    indices() {
        const ret = wasm.craftmesh_indices(this.__wbg_ptr);
        var v1 = getArrayU16FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 2, 2);
        return v1;
    }
    /**
     * @returns {Uint8Array}
     */
    kit() {
        const ret = wasm.craftmesh_kit(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * what of it is taken out of her (a boat's rod): where in its indices that begins, how many, to the last (0: nothing)
     * @returns {Uint32Array}
     */
    lent() {
        const ret = wasm.craftmesh_lent(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Float32Array}
     */
    normals() {
        const ret = wasm.craftmesh_normals(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Float32Array}
     */
    places() {
        const ret = wasm.craftmesh_places(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * what of it turns when it is steered: where in its indices that begins, how many (0: nothing)
     * @returns {Uint32Array}
     */
    steers() {
        const ret = wasm.craftmesh_steers(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Float32Array}
     */
    uvs() {
        const ret = wasm.craftmesh_uvs(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
}
if (Symbol.dispose) CraftMesh.prototype[Symbol.dispose] = CraftMesh.prototype.free;

/**
 * the boats as models (craft.rs), made in the place worker (src/render/craft.ts), and one of them at one level
 */
export class CraftPack {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        CraftPackFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_craftpack_free(ptr, 0);
    }
    /**
     * from how far off (m) her middle and her far model are drawn
     * @param {number} kind
     * @returns {Float32Array}
     */
    static far(kind) {
        const ret = wasm.craftpack_far(kind);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * a canoe's flags: x, y, the pole's height, the flag's length and height of each (craft.rs)
     * @param {number} kind
     * @returns {Float32Array}
     */
    static flags(kind) {
        const ret = wasm.craftpack_flags(kind);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * her inside as a volume the sea is kept out of (craft.rs hull; empty: none)
     * @param {number} kind
     * @returns {Float32Array}
     */
    hull(kind) {
        const ret = wasm.craftpack_hull(this.__wbg_ptr, kind);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {number} kind
     * @param {number} design
     * @param {number} level
     * @param {boolean} up
     * @param {boolean} flags
     * @returns {CraftMesh | undefined}
     */
    make(kind, design, level, up, flags) {
        const ret = wasm.craftpack_make(this.__wbg_ptr, kind, design, level, up, flags);
        return ret === 0 ? undefined : CraftMesh.__wrap(ret);
    }
    /**
     * `pack`: public/textures/craft.bin (empty: the canoes go without their motors, and there are no jet skis)
     * @param {Uint8Array} pack
     */
    constructor(pack) {
        const ptr0 = passArray8ToWasm0(pack, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.craftpack_new(ptr0, len0);
        this.__wbg_ptr = ret;
        CraftPackFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
}
if (Symbol.dispose) CraftPack.prototype[Symbol.dispose] = CraftPack.prototype.free;

/**
 * the boats the sea is kept out of (hull.rs)
 */
export class HullBlock {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        HullBlockFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_hullblock_free(ptr, 0);
    }
    /**
     * the boats under way, from boat `first` on, where their runs have them now
     * @param {number} first
     * @param {BoatRuns} runs
     */
    follow(first, runs) {
        _assertClass(runs, BoatRuns);
        wasm.hullblock_follow(this.__wbg_ptr, first, runs.__wbg_ptr);
    }
    /**
     * @param {number} x
     * @param {number} z
     * @param {number} t
     * @param {boolean} riding
     * @param {number} lift
     * @param {number} most
     * @returns {number}
     */
    frame(x, z, t, riding, lift, most) {
        const ret = wasm.hullblock_frame(this.__wbg_ptr, x, z, t, riding, lift, most);
        return ret >>> 0;
    }
    constructor() {
        const ret = wasm.hullblock_new();
        this.__wbg_ptr = ret;
        HullBlockFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @param {number} boat
     * @param {Float32Array} m
     * @param {number} share
     * @param {boolean} open
     */
    place(boat, m, share, open) {
        const ptr0 = passArrayF32ToWasm0(m, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.hullblock_place(this.__wbg_ptr, boat, ptr0, len0, share, open);
    }
    /**
     * @returns {number}
     */
    ptr() {
        const ret = wasm.hullblock_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} first
     * @param {Float32Array} at
     * @param {Float32Array} rate
     */
    ride(first, at, rate) {
        const ptr0 = passArrayF32ToWasm0(at, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(rate, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        wasm.hullblock_ride(this.__wbg_ptr, first, ptr0, len0, ptr1, len1);
    }
    /**
     * @param {Float32Array} rows
     */
    set(rows) {
        const ptr0 = passArrayF32ToWasm0(rows, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.hullblock_set(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * another hull for one of them, and how many of the last stand by their matrices alone: the player's (driven.rs)
     * @param {number} boat
     * @param {Float32Array} hull
     */
    shape(boat, hull) {
        const ptr0 = passArrayF32ToWasm0(hull, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.hullblock_shape(this.__wbg_ptr, boat, ptr0, len0);
    }
    /**
     * its length, a hull's length in it, and a boat's in `set`
     * @returns {Uint32Array}
     */
    static sizes() {
        const ret = wasm.hullblock_sizes();
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {number} n
     */
    stand(n) {
        wasm.hullblock_stand(this.__wbg_ptr, n);
    }
}
if (Symbol.dispose) HullBlock.prototype[Symbol.dispose] = HullBlock.prototype.free;

/**
 * those that leap, on the page: which of them goes through the surface now or is about to, and how high the drawn water stood there as it went out
 * and as it fell back, for the fish's vertex shader (fishGlsl.ts uLeaps). A wave's crest stood over a small one from its leap to its splash
 * before (25 Dec 2026)
 */
export class Leaps {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        LeapsFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_leaps_free(ptr, 0);
    }
    /**
     * those that went through the surface in this frame, for the ear: how many, and where (x, y, z), how loud and how big each was (splash_heard)
     * @returns {number}
     */
    heard() {
        const ret = wasm.leaps_heard(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    heard_at() {
        const ret = wasm.leaps_heard_at(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    static most() {
        const ret = wasm.leaps_most();
        return ret >>> 0;
    }
    constructor() {
        const ret = wasm.leaps_new();
        this.__wbg_ptr = ret;
        LeapsFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @returns {number}
     */
    row() {
        const ret = wasm.leaps_row(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the leapers there are now (their FISH numbers)
     * @param {Float32Array} rows
     */
    set(rows) {
        const ptr0 = passArrayF32ToWasm0(rows, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.leaps_set(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * the water there, over its mean (m). One first met in the air (the clock sent on, or more at it than there is room for) is taken to have come
     * out of water as high as that it falls to: from the mean, a small one flew under the swell
     * @param {number} k
     * @param {number} up
     */
    stands(k, up) {
        wasm.leaps_stands(this.__wbg_ptr, k, up);
    }
    /**
     * a frame, the sea's mean at `sea`: how many are at it. Each is then asked for (`x`, `z`: NaN when nothing more of it is wanted) and told (`stands`)
     * @param {number} t
     * @param {number} sea
     * @returns {number}
     */
    tick(t, sea) {
        const ret = wasm.leaps_tick(this.__wbg_ptr, t, sea);
        return ret >>> 0;
    }
    /**
     * @param {number} k
     * @returns {number}
     */
    x(k) {
        const ret = wasm.leaps_x(this.__wbg_ptr, k);
        return ret;
    }
    /**
     * @param {number} k
     * @returns {number}
     */
    z(k) {
        const ret = wasm.leaps_z(this.__wbg_ptr, k);
        return ret;
    }
}
if (Symbol.dispose) Leaps.prototype[Symbol.dispose] = Leaps.prototype.free;

/**
 * which of its models each placement is drawn with (levels.rs; src/render/placedAssets.ts)
 */
export class Levels {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        LevelsFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_levels_free(ptr, 0);
    }
    /**
     * a batch: its placements' matrices, their colours, their waterlines (none: they do not float), whether the water stands against
     * their sides (Quality.surf 2 and up), and from how far off (m) its middle and far models are drawn; which batch it is
     * @param {Float32Array} m
     * @param {Float32Array} c
     * @param {Float32Array} wl
     * @param {boolean} waved
     * @param {Float32Array} far
     * @returns {number}
     */
    add(m, c, wl, waved, far) {
        const ptr0 = passArrayF32ToWasm0(m, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(c, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF32ToWasm0(wl, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArrayF32ToWasm0(far, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ret = wasm.levels_add(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, waved, ptr3, len3);
        return ret >>> 0;
    }
    /**
     * @param {number} i
     * @returns {number}
     */
    changed(i) {
        const ret = wasm.levels_changed(this.__wbg_ptr, i);
        return ret >>> 0;
    }
    /**
     * @param {number} batch
     * @param {number} level
     * @returns {number}
     */
    count(batch, level) {
        const ret = wasm.levels_count(this.__wbg_ptr, batch, level);
        return ret >>> 0;
    }
    /**
     * boats under way, `first` the first of them among the runs': where they are now, a frame; whether another model is drawn for one
     * @param {number} batch
     * @param {BoatRuns} runs
     * @param {number} first
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} times
     * @returns {boolean}
     */
    go(batch, runs, first, x, y, z, times) {
        _assertClass(runs, BoatRuns);
        const ret = wasm.levels_go(this.__wbg_ptr, batch, runs.__wbg_ptr, first, x, y, z, times);
        return ret !== 0;
    }
    constructor() {
        const ret = wasm.levels_new();
        this.__wbg_ptr = ret;
        LevelsFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * how many batches are laid out another way with the eye there; and which
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} times
     * @returns {number}
     */
    pick(x, y, z, times) {
        const ret = wasm.levels_pick(this.__wbg_ptr, x, y, z, times);
        return ret >>> 0;
    }
    /**
     * where a level's stream of a batch lies (null: it has none), room for all the batch's placements; how many numbers each of the
     * streams has an instance: `streams`
     * @param {number} batch
     * @param {number} level
     * @param {number} stream
     * @returns {number}
     */
    ptr(batch, level, stream) {
        const ret = wasm.levels_ptr(this.__wbg_ptr, batch, level, stream);
        return ret >>> 0;
    }
    /**
     * @param {number} batch
     * @param {number} k
     * @param {Float32Array} m
     */
    put(batch, k, m) {
        const ptr0 = passArrayF32ToWasm0(m, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.levels_put(this.__wbg_ptr, batch, k, ptr0, len0);
    }
    /**
     * @param {number} batch
     * @param {Float32Array} a
     * @param {Float32Array} v
     * @param {Float32Array} w
     */
    ride(batch, a, v, w) {
        const ptr0 = passArrayF32ToWasm0(a, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(v, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF32ToWasm0(w, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        wasm.levels_ride(this.__wbg_ptr, batch, ptr0, len0, ptr1, len1, ptr2, len2);
    }
    /**
     * @returns {Uint32Array}
     */
    static streams() {
        const ret = wasm.levels_streams();
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {number} batch
     * @param {number} level
     * @param {number} i
     * @returns {number}
     */
    whose(batch, level, i) {
        const ret = wasm.levels_whose(this.__wbg_ptr, batch, level, i);
        return ret >>> 0;
    }
}
if (Symbol.dispose) Levels.prototype[Symbol.dispose] = Levels.prototype.free;

/**
 * what lives under the water
 */
export class Life {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        LifeFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_life_free(ptr, 0);
    }
    /**
     * an area's box (5 numbers), its plants, its fish, its water
     * @param {number} slot
     * @returns {Float64Array}
     */
    about(slot) {
        const ret = wasm.life_about(this.__wbg_ptr, slot);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * an area laid out into a slot; how many fish it has
     * @param {any} env
     * @param {number} slot
     * @param {Float64Array} ring
     * @param {Float64Array} nums
     * @param {number} fish_cap
     * @returns {number}
     */
    area(env, slot, ring, nums, fish_cap) {
        const ptr0 = passArrayF64ToWasm0(ring, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF64ToWasm0(nums, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.life_area(this.__wbg_ptr, env, slot, ptr0, len0, ptr1, len1, fish_cap);
        return ret;
    }
    /**
     * the areas shown now, by their slots in order, and their outlines (all in a row, `lens` corners each), which the layer everywhere keeps
     * out of
     * @param {Uint32Array} slots
     * @param {Float64Array} rings
     * @param {Uint32Array} lens
     */
    areas(slots, rings, lens) {
        const ptr0 = passArray32ToWasm0(slots, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF64ToWasm0(rings, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray32ToWasm0(lens, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        wasm.life_areas(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2);
    }
    /**
     * @param {number} slot
     */
    drop_area(slot) {
        wasm.life_drop_area(this.__wbg_ptr, slot);
    }
    /**
     * the kinds as the editor has them, and what of each is changed: what was made with the old numbers is forgotten
     * @param {Float64Array} plants
     * @param {Float64Array} fish
     * @param {Float64Array} plant_set
     * @param {Float64Array} fish_set
     */
    kinds(plants, fish, plant_set, fish_set) {
        const ptr0 = passArrayF64ToWasm0(plants, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF64ToWasm0(fish, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF64ToWasm0(plant_set, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArrayF64ToWasm0(fish_set, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        wasm.life_kinds(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3);
    }
    /**
     * @returns {number}
     */
    len() {
        const ret = wasm.life_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the nearest of the kinds asked for (bits) to the camera: among the areas' and the cells round it; else round the nearest places where the
     * first of them can live; else one made there. What was found (seaLife.ts FOUND; none: empty)
     * @param {any} env
     * @param {number} cx
     * @param {number} cz
     * @param {number} plants
     * @param {number} fish
     * @param {boolean} hunts
     * @param {boolean} shoals
     * @param {number} density
     * @param {number} chases
     * @param {number} fish_cap
     * @returns {Float64Array}
     */
    nearest(env, cx, cz, plants, fish, hunts, shoals, density, chases, fish_cap) {
        const ret = wasm.life_nearest(this.__wbg_ptr, env, cx, cz, plants, fish, hunts, shoals, density, chases, fish_cap);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * the kinds' numbers as they were made (seaAmbient.ts rows), which are the formations, the predators and the bait, the
     * way of the surge, and where the levels of detail end
     * @param {Float64Array} plants
     * @param {Float64Array} fish
     * @param {Uint32Array} who
     * @param {Float64Array} surge
     * @param {Float64Array} look
     */
    constructor(plants, fish, who, surge, look) {
        const ptr0 = passArrayF64ToWasm0(plants, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF64ToWasm0(fish, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray32ToWasm0(who, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArrayF64ToWasm0(surge, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ptr4 = passArrayF64ToWasm0(look, wasm.__wbindgen_malloc);
        const len4 = WASM_VECTOR_LEN;
        const ret = wasm.life_new(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4);
        this.__wbg_ptr = ret;
        LifeFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * what was laid out by the last ask: where it lies and how long it is
     * @returns {number}
     */
    out() {
        const ret = wasm.life_out(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * forget every cell (the ground or the water changed: the editor's sculpting, sea bed, classes; or a kind's numbers)
     */
    reset() {
        wasm.life_reset(this.__wbg_ptr);
    }
    /**
     * and what goes with it: cells still to make, the time it took (ms), fish, groups, chases, the cells kept (plants and rock, fish), made,
     * their time (ms), whether the fish are sent
     * @param {number} k
     * @returns {number}
     */
    said(k) {
        const ret = wasm.life_said(this.__wbg_ptr, k);
        return ret;
    }
    /**
     * which plants are drawn at which level of detail, and which fish, for an ask (seaLife.ts REQ). Plants: a row for each kind and level (kind
     * x 3 + level) of those in its band and its fades. Each plant ends where it fades out: the small kinds sooner, and from the near level's
     * end the plants thin out, by their own phase (the one drawn the same at every ask); formations go to the range, their levels by their
     * size. A level that would hold more than its share of the cap is thinned evenly (by another of the plant's numbers). Fish: the groups in
     * range and view, nearest first, whole, up to the cap, the chases to theirs
     * @param {any} env
     * @param {Float64Array} q
     * @param {Uint32Array} room
     */
    select(env, q, room) {
        const ptr0 = passArrayF64ToWasm0(q, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(room, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        wasm.life_select(this.__wbg_ptr, env, ptr0, len0, ptr1, len1);
    }
    /**
     * the look-dev seam: a group of a species (or a chase of `pred` through `bait`, 0 or more) pinned at (x, y north); the first fish's numbers of
     * its last part (none: it does not fit)
     * @param {any} env
     * @param {number} sp
     * @param {number} count
     * @param {number} pred
     * @param {number} bait
     * @param {number} x
     * @param {number} y
     * @returns {Float32Array}
     */
    show(env, sp, count, pred, bait, x, y) {
        const ret = wasm.life_show(this.__wbg_ptr, env, sp, count, pred, bait, x, y);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * a formation's top, when its model is made (reefrock.rs tops)
     * @param {number} form
     * @param {Float32Array} h
     */
    tops(form, h) {
        const ptr0 = passArrayF32ToWasm0(h, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.life_tops(this.__wbg_ptr, form, ptr0, len0);
    }
    /**
     * the pins taken away
     */
    unpin() {
        wasm.life_unpin(this.__wbg_ptr);
    }
}
if (Symbol.dispose) Life.prototype[Symbol.dispose] = Life.prototype.free;

/**
 * the surf by itself, for the plain sheet of Low and Medium (src/render/water/plainSurf.ts)
 */
export class PlainSurf {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        PlainSurfFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_plainsurf_free(ptr, 0);
    }
    /**
     * @param {Float64Array} row
     */
    beach(row) {
        const ptr0 = passArrayF64ToWasm0(row, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.plainsurf_beach(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * @returns {Float64Array}
     */
    bed() {
        const ret = wasm.plainsurf_bed(this.__wbg_ptr);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * @param {Float32Array} data
     */
    coast_texels(data) {
        const ptr0 = passArrayF32ToWasm0(data, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.plainsurf_coast_texels(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * how much of its surf there is (swell.rs ease), and the seconds between its waves as they come (surf.rs pace)
     * @returns {number}
     */
    ease() {
        const ret = wasm.plainsurf_ease(this.__wbg_ptr);
        return ret;
    }
    /**
     * @param {number} x
     * @param {number} z
     * @returns {number}
     */
    film(x, z) {
        const ret = wasm.plainsurf_film(this.__wbg_ptr, x, z);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    film_ptr() {
        const ret = wasm.plainsurf_film_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * whether there are water looks: two maps more after the first, a side x a side x 4 bytes each
     * @returns {boolean}
     */
    looks() {
        const ret = wasm.plainsurf_looks(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * @returns {number}
     */
    map() {
        const ret = wasm.plainsurf_map(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    mid_x() {
        const ret = wasm.plainsurf_mid_x(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    mid_y() {
        const ret = wasm.plainsurf_mid_y(this.__wbg_ptr);
        return ret;
    }
    constructor() {
        const ret = wasm.plainsurf_new();
        this.__wbg_ptr = ret;
        PlainSurfFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @returns {number}
     */
    period() {
        const ret = wasm.plainsurf_period(this.__wbg_ptr);
        return ret;
    }
    /**
     * @param {number} n
     * @returns {Uint8Array}
     */
    static ripples(n) {
        const ret = wasm.plainsurf_ripples(n);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * the sea block of its wash (plain.rs), once the coast field is here (as Sea::set_coast and coast_texels); `film`: its
     * length, for a camera at (x east, z south); its place in memory
     * @param {number} x0
     * @param {number} y1
     * @param {number} res
     * @param {number} w
     * @param {number} h
     * @param {Int32Array} rows
     * @param {number} texels
     */
    set_coast(x0, y1, res, w, h, rows, texels) {
        const ptr0 = passArray32ToWasm0(rows, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.plainsurf_set_coast(this.__wbg_ptr, x0, y1, res, w, h, ptr0, len0, texels);
    }
    /**
     * a window for the same (wasm/accra-phys water/sea.rs), `n` a side on the coast field's own texels from (`i`, `j`): how far each is from the
     * waterline, half floats, less than 0 at sea; past the field's reach by the coarse map (shore.rs near; `near`: rows of `w` places of two
     * bytes, the first at (nx, nz) world, `res` m each), as the sheet's shader has it, and 1000 inland. Once the coast is here (`set_coast`)
     * @param {number} i
     * @param {number} j
     * @param {number} n
     * @param {Uint8Array} near
     * @param {number} w
     * @param {number} nx
     * @param {number} nz
     * @param {number} res
     * @returns {Uint16Array}
     */
    shore_window(i, j, n, near, w, nx, nz, res) {
        const ptr0 = passArray8ToWasm0(near, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.plainsurf_shore_window(this.__wbg_ptr, i, j, n, ptr0, len0, w, nx, nz, res);
        var v2 = getArrayU16FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 2, 2);
        return v2;
    }
    /**
     * @returns {Uint32Array}
     */
    static size() {
        const ret = wasm.plainsurf_size();
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the waves as they are now, for what is in the water (swell.rs state)
     * @returns {Float64Array}
     */
    state() {
        const ret = wasm.plainsurf_state(this.__wbg_ptr);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * a frame at (x east, y north). 1: the tables changed, 2: the map did
     * @param {number} dt
     * @param {number} x
     * @param {number} y
     * @param {number} tide
     * @returns {number}
     */
    step(dt, x, y, tide) {
        const ret = wasm.plainsurf_step(this.__wbg_ptr, dt, x, y, tide);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    tables() {
        const ret = wasm.plainsurf_tables(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    waves() {
        const ret = wasm.plainsurf_waves(this.__wbg_ptr);
        return ret >>> 0;
    }
}
if (Symbol.dispose) PlainSurf.prototype[Symbol.dispose] = PlainSurf.prototype.free;

/**
 * one of the rocks of the sea bed in the making (reefrock.rs), for src/render/seaLife/models.ts in the place worker: 0 the loose rock,
 * 1 the outcrop, 2 the ledge, 3 the pile of boulders
 */
export class ReefRock {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        ReefRockFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_reefrock_free(ptr, 0);
    }
    /**
     * @param {number} level
     * @returns {Uint8Array}
     */
    colours(level) {
        const ret = wasm.reefrock_colours(this.__wbg_ptr, level);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * @param {number} level
     * @returns {Uint8Array}
     */
    ext(level) {
        const ret = wasm.reefrock_ext(this.__wbg_ptr, level);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * @param {number} level
     * @returns {Uint16Array}
     */
    indices(level) {
        const ret = wasm.reefrock_indices(this.__wbg_ptr, level);
        var v1 = getArrayU16FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 2, 2);
        return v1;
    }
    /**
     * @param {number} kind
     */
    constructor(kind) {
        const ret = wasm.reefrock_new(kind);
        this.__wbg_ptr = ret;
        ReefRockFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @param {number} level
     * @returns {Int8Array}
     */
    normals(level) {
        const ret = wasm.reefrock_normals(this.__wbg_ptr, level);
        var v1 = getArrayI8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * a level's numbers when it is made (0 near, 1 middle, 2 far): models.ts SeaMesh
     * @param {number} level
     * @returns {Float32Array}
     */
    places(level) {
        const ret = wasm.reefrock_places(this.__wbg_ptr, level);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * a step more, of about `work` places of its shape felt; whether there is more to do
     * @param {number} work
     * @returns {boolean}
     */
    step(work) {
        const ret = wasm.reefrock_step(this.__wbg_ptr, work);
        return ret !== 0;
    }
    /**
     * @param {number} level
     * @returns {number}
     */
    top(level) {
        const ret = wasm.reefrock_top(this.__wbg_ptr, level);
        return ret;
    }
    /**
     * how high its near level is over a grid, for the plants that stand on it (models.ts TopField)
     * @returns {Float32Array}
     */
    tops() {
        const ret = wasm.reefrock_tops(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
}
if (Symbol.dispose) ReefRock.prototype[Symbol.dispose] = ReefRock.prototype.free;

/**
 * the rivers of a build, and what is laid out in them
 */
export class RiverLife {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        RiverLifeFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_riverlife_free(ptr, 0);
    }
    /**
     * @returns {number}
     */
    groups() {
        const ret = wasm.riverlife_groups(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * what was laid: five numbers each (a kind of plant with its cell's middle, or -1 and a kind of fish; where its numbers are in `inst`, how many)
     * @returns {Float64Array}
     */
    heads() {
        const ret = wasm.riverlife_heads(this.__wbg_ptr);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * @returns {number}
     */
    inst() {
        const ret = wasm.riverlife_inst(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * what lives in them, from the built world: `grid` where its first corner is, its step and its sides, with the bed, the water's level and its flow
     * on it; `most`: how far plants are drawn, the most plants, the most fish; `tape`: tape grass's sizes, then its colours; `kinds`: the rivers' fish
     * (life.rs FISH_ROW numbers each) and `who`: which of the sea's kinds each is
     * @param {Float64Array} grid
     * @param {Float32Array} h
     * @param {Float32Array} water
     * @param {Float32Array} fx
     * @param {Float32Array} fz
     * @param {Float64Array} most
     * @param {Float64Array} tape
     * @param {Float64Array} kinds
     * @param {Uint32Array} who
     */
    lay(grid, h, water, fx, fz, most, tape, kinds, who) {
        const ptr0 = passArrayF64ToWasm0(grid, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(h, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF32ToWasm0(water, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArrayF32ToWasm0(fx, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ptr4 = passArrayF32ToWasm0(fz, wasm.__wbindgen_malloc);
        const len4 = WASM_VECTOR_LEN;
        const ptr5 = passArrayF64ToWasm0(most, wasm.__wbindgen_malloc);
        const len5 = WASM_VECTOR_LEN;
        const ptr6 = passArrayF64ToWasm0(tape, wasm.__wbindgen_malloc);
        const len6 = WASM_VECTOR_LEN;
        const ptr7 = passArrayF64ToWasm0(kinds, wasm.__wbindgen_malloc);
        const len7 = WASM_VECTOR_LEN;
        const ptr8 = passArray32ToWasm0(who, wasm.__wbindgen_malloc);
        const len8 = WASM_VECTOR_LEN;
        wasm.riverlife_lay(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, ptr5, len5, ptr6, len6, ptr7, len7, ptr8, len8);
    }
    /**
     * `nodes`: NODE numbers each, a river's after another's; `many`: how many each river has; `sets`: SET numbers a river; `ids`: its seed
     * @param {Float64Array} nodes
     * @param {Uint32Array} many
     * @param {Float64Array} sets
     * @param {Uint32Array} ids
     */
    constructor(nodes, many, sets, ids) {
        const ptr0 = passArrayF64ToWasm0(nodes, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(many, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF64ToWasm0(sets, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArray32ToWasm0(ids, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ret = wasm.riverlife_new(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3);
        this.__wbg_ptr = ret;
        RiverLifeFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @returns {number}
     */
    plants() {
        const ret = wasm.riverlife_plants(this.__wbg_ptr);
        return ret;
    }
    /**
     * the rocks, laid along each river before it is built: ROCK numbers each
     * @returns {Float64Array}
     */
    rocks() {
        const ret = wasm.riverlife_rocks(this.__wbg_ptr);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
}
if (Symbol.dispose) RiverLife.prototype[Symbol.dispose] = RiverLife.prototype.free;

/**
 * one water's: the sea's, or the inland water's (no coast, no wash)
 */
export class Sea {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        SeaFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_sea_free(ptr, 0);
    }
    /**
     * see `part`
     * @param {number} part
     */
    apart(part) {
        wasm.sea_apart(this.__wbg_ptr, part);
    }
    /**
     * asks for the sea block from the next frame on; its floats. (Made here only at the first asking, for whoever reads it before
     * that frame: it was made again at every asking, over the frame's own and with the tide at 0, 23 Dec 2026)
     * @param {boolean} on
     * @returns {number}
     */
    ask_block(on) {
        const ret = wasm.sea_ask_block(this.__wbg_ptr, on);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    block_ptr() {
        const ret = wasm.sea_block_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    static block_size() {
        const ret = wasm.sea_block_size();
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    static blocks_a_side() {
        const ret = wasm.sea_blocks_a_side();
        return ret >>> 0;
    }
    /**
     * some more of its texels, in order: 4 channels each, the first the distance, which alone is kept
     * @param {Float32Array} data
     */
    coast_texels(data) {
        const ptr0 = passArrayF32ToWasm0(data, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.sea_coast_texels(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * one frame. In: seconds, seconds the waves move, the level's share, the water's depth, the camera (3), the local
     * frame's origin (2), how near the shore the film is drawn from and how far along it, the grid's cell, the
     * water's level at the camera (NaN: none there), layers, the least and most height, world to clip (16), the
     * noise's copies (20), the layers (6 each). Out: sea.ts OUT.
     */
    frame() {
        wasm.sea_frame(this.__wbg_ptr);
    }
    /**
     * the waves' height at world (x, z), as of the last frame
     * @param {number} x
     * @param {number} z
     * @returns {number}
     */
    height(x, z) {
        const ret = wasm.sea_height(this.__wbg_ptr, x, z);
        return ret;
    }
    /**
     * @returns {number}
     */
    in_ptr() {
        const ret = wasm.sea_in_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * a row of blocks of the grid's index buffer
     * @param {number} row
     * @returns {Uint32Array}
     */
    indices(row) {
        const ret = wasm.sea_indices(this.__wbg_ptr, row);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the drawn water's level at world (x, z), m over the mean sea, as of the last frame: the sum a floater rides on (buoy.rs
     * step) at one point, for what is thrown up off the water. `off`: how far off the shore that is (m, NaN: not known);
     * `calm`: the share of the waves sheltered water lacks. In the wash the sea block has it, not this
     * @param {number} x
     * @param {number} z
     * @param {number} off
     * @param {number} calm
     * @returns {number}
     */
    level(x, z, off, calm) {
        const ret = wasm.sea_level(this.__wbg_ptr, x, z, off, calm);
        return ret;
    }
    /**
     * @returns {Float32Array}
     */
    lod_along() {
        const ret = wasm.sea_lod_along(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {number}
     */
    lod_draws() {
        const ret = wasm.sea_lod_draws(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * makes the meshes by pieces (lod.rs) and gives all their index lists, once; and the lattice along the shore (metres along, cell's width)
     * @returns {Uint16Array}
     */
    lod_indices() {
        const ret = wasm.sea_lod_indices(this.__wbg_ptr);
        var v1 = getArrayU16FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 2, 2);
        return v1;
    }
    /**
     * this frame's pieces (four numbers each) and draws (five each: indices, pieces, first index, 0, first piece)
     * @returns {number}
     */
    lod_pieces() {
        const ret = wasm.sea_lod_pieces(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * `n` cells a side of the grid, `cell` m each out to `linear` cells
     * @param {SeaNoise} noise
     * @param {number} n
     * @param {number} cell
     * @param {number} linear
     */
    constructor(noise, n, cell, linear) {
        _assertClass(noise, SeaNoise);
        const ret = wasm.sea_new(noise.__wbg_ptr, n, cell, linear);
        this.__wbg_ptr = ret;
        SeaFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * the local frame moved: the table and the wash's columns are handed out in it
     * @param {number} x
     * @param {number} z
     */
    origin(x, z) {
        wasm.sea_origin(this.__wbg_ptr, x, z);
    }
    /**
     * @returns {number}
     */
    out_ptr() {
        const ret = wasm.sea_out_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    runs_ptr() {
        const ret = wasm.sea_runs_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the inland water's coarse grid: 0 where there is none
     * @param {Uint8Array} look
     * @param {number} w
     * @param {number} h
     * @param {number} cell
     * @param {number} x0
     * @param {number} y1
     */
    set_cells(look, w, h, cell, x0, y1) {
        const ptr0 = passArray8ToWasm0(look, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.sea_set_cells(this.__wbg_ptr, ptr0, len0, w, h, cell, x0, y1);
    }
    /**
     * the coast field (CoastGrid): its rows (4 numbers each), and room for its texels
     * @param {number} x0
     * @param {number} y1
     * @param {number} res
     * @param {number} w
     * @param {number} h
     * @param {Int32Array} rows
     * @param {number} texels
     */
    set_coast(x0, y1, res, w, h, rows, texels) {
        const ptr0 = passArray32ToWasm0(rows, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.sea_set_coast(this.__wbg_ptr, x0, y1, res, w, h, ptr0, len0, texels);
    }
    /**
     * the beaches' beds and what was drawn on them (src/render/water/beach.ts beachRow; bed.rs Beach::read)
     * @param {Float64Array} row
     */
    surf_beach(row) {
        const ptr0 = passArrayF64ToWasm0(row, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.sea_surf_beach(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * @returns {Float64Array}
     */
    surf_bed() {
        const ret = wasm.sea_surf_bed(this.__wbg_ptr);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * @returns {number}
     */
    surf_map() {
        const ret = wasm.sea_surf_map(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * how much of it there is (0: none, and nothing is kept for it)
     * @param {number} on
     */
    surf_on(on) {
        wasm.sea_surf_on(this.__wbg_ptr, on);
    }
    /**
     * samples off the shore, rows a table, tables, the map's cells a side
     * @returns {Uint32Array}
     */
    static surf_size() {
        const ret = wasm.sea_surf_size();
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the drawn bed near the camera (swell.rs own_bed)
     * the waves as they are now, for what floats (swell.rs state)
     * @returns {Float64Array}
     */
    surf_state() {
        const ret = wasm.sea_surf_state(this.__wbg_ptr);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * what the frame hands the GPU: the tables as half floats, the waves, the map of places
     * @returns {number}
     */
    surf_tables() {
        const ret = wasm.sea_surf_tables(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    surf_waves() {
        const ret = wasm.sea_surf_waves(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    table_ptr() {
        const ret = wasm.sea_table_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the other instance's wash: its texels lie at `wash_ptr` already, or are about to (true). False: it is of another stretch of the
     * shore than the table is of by now, and is left
     * @param {number} z_base
     * @param {number} slid
     * @param {number} fresh
     * @param {number} shift
     * @param {number} laid
     * @returns {boolean}
     */
    wash_in(z_base, slid, fresh, shift, laid) {
        const ret = wasm.sea_wash_in(this.__wbg_ptr, z_base, slid, fresh, shift, laid);
        return ret !== 0;
    }
    /**
     * how many times the wash's sheets of foam were laid (chain.rs)
     * @returns {number}
     */
    wash_laid() {
        const ret = wasm.sea_wash_laid(this.__wbg_ptr);
        return ret;
    }
    /**
     * what the wash is for `wash_in`, after a frame
     * @returns {Float64Array}
     */
    wash_out() {
        const ret = wasm.sea_wash_out(this.__wbg_ptr);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * @returns {number}
     */
    wash_ptr() {
        const ret = wasm.sea_wash_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * and as the card gets it, made when asked for (chain.rs sent)
     * @returns {number}
     */
    wash_sent() {
        const ret = wasm.sea_wash_sent(this.__wbg_ptr);
        return ret >>> 0;
    }
}
if (Symbol.dispose) Sea.prototype[Symbol.dispose] = Sea.prototype.free;

/**
 * a model, packed: what src/render/seaLife/models.ts SeaMesh holds
 */
export class SeaModel {
    static __wrap(ptr) {
        const obj = Object.create(SeaModel.prototype);
        obj.__wbg_ptr = ptr;
        SeaModelFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        SeaModelFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_seamodel_free(ptr, 0);
    }
    /**
     * @returns {Uint8Array}
     */
    col() {
        const ret = wasm.seamodel_col(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * @returns {Uint8Array}
     */
    ext() {
        const ret = wasm.seamodel_ext(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * @returns {Uint16Array}
     */
    idx() {
        const ret = wasm.seamodel_idx(this.__wbg_ptr);
        var v1 = getArrayU16FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 2, 2);
        return v1;
    }
    /**
     * @returns {Int8Array}
     */
    nrm() {
        const ret = wasm.seamodel_nrm(this.__wbg_ptr);
        var v1 = getArrayI8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * a plant by its number (models.ts GROWS) at level `lod` (0 near, 2 far; the rivers' have one), its flex times `sway`
     * @param {number} kind
     * @param {number} lod
     * @param {number} sway
     * @returns {SeaModel}
     */
    static plant(kind, lod, sway) {
        const ret = wasm.seamodel_plant(kind, lod, sway);
        return SeaModel.__wrap(ret);
    }
    /**
     * (each handed over once)
     * @returns {Float32Array}
     */
    pos() {
        const ret = wasm.seamodel_pos(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {number}
     */
    top() {
        const ret = wasm.seamodel_top(this.__wbg_ptr);
        return ret;
    }
}
if (Symbol.dispose) SeaModel.prototype[Symbol.dispose] = SeaModel.prototype.free;

/**
 * the wave noise, the same for every instance
 */
export class SeaNoise {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        SeaNoiseFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_seanoise_free(ptr, 0);
    }
    /**
     * all of them, for another instance
     * @returns {Float32Array}
     */
    all() {
        const ret = wasm.seanoise_all(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * one of its fields, before any water is made with it
     * @param {number} k
     * @param {Float32Array} heights
     */
    field(k, heights) {
        const ptr0 = passArrayF32ToWasm0(heights, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.seanoise_field(this.__wbg_ptr, k, ptr0, len0);
    }
    /**
     * @param {number} size
     */
    constructor(size) {
        const ret = wasm.seanoise_new(size);
        this.__wbg_ptr = ret;
        SeaNoiseFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
}
if (Symbol.dispose) SeaNoise.prototype[Symbol.dispose] = SeaNoise.prototype.free;

/**
 * all of it at once, each part handed over once
 */
export class SeaNoiseMade {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        SeaNoiseMadeFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_seanoisemade_free(ptr, 0);
    }
    /**
     * rgba16float, the five one after another
     * @returns {Uint16Array}
     */
    gravity() {
        const ret = wasm.seanoisemade_gravity(this.__wbg_ptr);
        var v1 = getArrayU16FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 2, 2);
        return v1;
    }
    /**
     * their heights alone, for what samples them on this side (lib.rs SeaNoise)
     * @returns {Float32Array}
     */
    heights() {
        const ret = wasm.seanoisemade_heights(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    constructor() {
        const ret = wasm.seanoisemade_new();
        this.__wbg_ptr = ret;
        SeaNoiseMadeFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * the side of them all (texels); the gravity waves along it, and their shift's slope a texel; the ripples along it
     * @returns {Float64Array}
     */
    numbers() {
        const ret = wasm.seanoisemade_numbers(this.__wbg_ptr);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * rgba16float, red alone, with its smaller copies behind it
     * @returns {Uint16Array}
     */
    pattern() {
        const ret = wasm.seanoisemade_pattern(this.__wbg_ptr);
        var v1 = getArrayU16FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 2, 2);
        return v1;
    }
    /**
     * @returns {Float32Array}
     */
    ripple_height() {
        const ret = wasm.seanoisemade_ripple_height(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Uint16Array}
     */
    ripples() {
        const ret = wasm.seanoisemade_ripples(this.__wbg_ptr);
        var v1 = getArrayU16FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 2, 2);
        return v1;
    }
}
if (Symbol.dispose) SeaNoiseMade.prototype[Symbol.dispose] = SeaNoiseMade.prototype.free;

export class SplashRows {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        SplashRowsFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_splashrows_free(ptr, 0);
    }
    clear() {
        wasm.splashrows_clear(this.__wbg_ptr);
    }
    /**
     * the sheet into the rows: so many groups of drops, then crowns, then rings; its times less `epoch`, to keep a float's milliseconds;
     * `now` by the clock it was told by
     * @param {number} drops
     * @param {number} crowns
     * @param {number} rings
     * @param {number} epoch
     * @param {number} now
     */
    lay(drops, crowns, rings, epoch, now) {
        wasm.splashrows_lay(this.__wbg_ptr, drops, crowns, rings, epoch, now);
    }
    /**
     * how many of a row are to be drawn
     * @param {number} row
     * @returns {number}
     */
    live(row) {
        const ret = wasm.splashrows_live(this.__wbg_ptr, row);
        return ret >>> 0;
    }
    /**
     * so many groups of drops, crowns and rings at once
     * @param {number} drops
     * @param {number} crowns
     * @param {number} rings
     */
    constructor(drops, crowns, rings) {
        const ret = wasm.splashrows_new(drops, crowns, rings);
        this.__wbg_ptr = ret;
        SplashRowsFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * where the page writes how high the ground is there
     * @returns {number}
     */
    rain_ground() {
        const ret = wasm.splashrows_rain_ground(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * and what the rain falls on, over `y`: the ground or the sea on it; none where that is deeper than a shin, as its own surface has the
     * rain's rings
     * @param {number} tide
     * @param {number} y
     * @returns {number}
     */
    rain_high(tide, y) {
        const ret = wasm.splashrows_rain_high(this.__wbg_ptr, tide, y);
        return ret >>> 0;
    }
    /**
     * the places of the rain's square about (x, z): x, y (north) each
     * @param {number} x
     * @param {number} z
     * @returns {number}
     */
    rain_places(x, z) {
        const ret = wasm.splashrows_rain_places(this.__wbg_ptr, x, z);
        return ret >>> 0;
    }
    /**
     * up on those waves
     */
    raise() {
        wasm.splashrows_raise(this.__wbg_ptr);
    }
    /**
     * @param {number} row
     * @returns {number}
     */
    row_ptr(row) {
        const ret = wasm.splashrows_row_ptr(this.__wbg_ptr, row);
        return ret >>> 0;
    }
    /**
     * the first `n` groups that stand on the sea's level, `tide`: out past the wash there is a wave there, and it is asked for at so many
     * places (`spots_ptr`: x, z from the sheet's own place, and room for its height)
     * @param {number} n
     * @param {number} tide
     * @returns {number}
     */
    spots(n, tide) {
        const ret = wasm.splashrows_spots(this.__wbg_ptr, n, tide);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    spots_ptr() {
        const ret = wasm.splashrows_spots_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * room for a sheet of `n` groups, for the page to write it in
     * @param {number} n
     * @returns {number}
     */
    stage(n) {
        const ret = wasm.splashrows_stage(this.__wbg_ptr, n);
        return ret >>> 0;
    }
    /**
     * one that lies in this memory already (the boats': BoatRuns.spray_ptr)
     * @param {number} from
     * @param {number} n
     */
    take(from, n) {
        wasm.splashrows_take(this.__wbg_ptr, from, n);
    }
    /**
     * when the last of them is down (by the sheets' clock less its epoch)
     * @returns {number}
     */
    until() {
        const ret = wasm.splashrows_until(this.__wbg_ptr);
        return ret;
    }
}
if (Symbol.dispose) SplashRows.prototype[Symbol.dispose] = SplashRows.prototype.free;

/**
 * one water's
 */
export class WaveSums {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        WaveSumsFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_wavesums_free(ptr, 0);
    }
    /**
     * a frame of `dt` s. The rest is vendor/ocean.js's: `params` by their names there, how many layers, the noises' waves a tile,
     * how fast the ripples' copies part, and the local frame's origin
     * @param {number} dt
     * @param {number} wind_speed
     * @param {number} wavelength
     * @param {number} amplitude
     * @param {number} spread
     * @param {number} wave_dir
     * @param {number} dispersion
     * @param {number} lean
     * @param {number} ripple
     * @param {number} ripple_scale
     * @param {number} aniso
     * @param {number} count
     * @param {number} tile
     * @param {number} cap_tile
     * @param {number} cap_dispersion
     * @param {number} ox
     * @param {number} oz
     */
    frame(dt, wind_speed, wavelength, amplitude, spread, wave_dir, dispersion, lean, ripple, ripple_scale, aniso, count, tile, cap_tile, cap_dispersion, ox, oz) {
        wasm.wavesums_frame(this.__wbg_ptr, dt, wind_speed, wavelength, amplitude, spread, wave_dir, dispersion, lean, ripple, ripple_scale, aniso, count, tile, cap_tile, cap_dispersion, ox, oz);
    }
    /**
     * @returns {number}
     */
    static len() {
        const ret = wasm.wavesums_len();
        return ret >>> 0;
    }
    constructor() {
        const ret = wasm.wavesums_new();
        this.__wbg_ptr = ret;
        WaveSumsFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * where the frame's numbers lie, and how many
     * @returns {number}
     */
    ptr() {
        const ret = wasm.wavesums_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
}
if (Symbol.dispose) WaveSums.prototype[Symbol.dispose] = WaveSums.prototype.free;

/**
 * what lies on a fishing beach and off it (fleet.rs): `ask` how many drawn up, afloat, wooden boats, smokers, umbrellas, which canoes, the
 * seed; rows of eight numbers
 * @param {Float64Array} ring
 * @param {Uint32Array} ask
 * @param {any} on
 * @returns {Float64Array}
 */
export function beachFleet(ring, ask, on) {
    const ptr0 = passArrayF64ToWasm0(ring, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray32ToWasm0(ask, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.beachFleet(ptr0, len0, ptr1, len1, on);
    var v3 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
    return v3;
}

/**
 * an open hull as something that takes on water (craft_table.rs floods); empty: nothing that fills
 * @param {number} kind
 * @param {number} load
 * @param {number} stations
 * @returns {Float32Array}
 */
export function craftFloods(kind, load, stations) {
    const ret = wasm.craftFloods(kind, load, stations);
    var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v1;
}

/**
 * how a craft lies on the ground (craft_table.rs lies): turned up towards her stern, towards her left (rad), her origin's height
 * @param {number} kind
 * @param {number} long
 * @param {number} beam
 * @param {number} foot
 * @param {Float32Array} ground
 * @returns {Float32Array}
 */
export function craftLies(kind, long, beam, foot, ground) {
    const ptr0 = passArrayF32ToWasm0(ground, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.craftLies(kind, long, beam, foot, ptr0, len0);
    var v2 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v2;
}

/**
 * what a craft is in numbers, for the page (craft_table.rs; src/render/craft.ts CraftData): her length, her beam, how high the still water
 * stands against her with nobody aboard and with her usual crew, whether she takes water in over her sides, her rail (0: her sections are
 * round), the point she is steered about (her model's x, y, z) and how far it turns; empty: a wreck, or no craft
 * @param {number} kind
 * @returns {Float32Array}
 */
export function craftNumbers(kind) {
    const ret = wasm.craftNumbers(kind);
    var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v1;
}

/**
 * the canoes' designs, for the one model that is all of them (craft.rs paints: nine fours a size)
 * @returns {Float32Array}
 */
export function craftPaints() {
    const ret = wasm.craftPaints();
    var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v1;
}

/**
 * her hull at `n` places from her bow to her stern: half her width, her keel, her side's top (m), each
 * @param {number} kind
 * @param {number} n
 * @returns {Float32Array}
 */
export function craftStations(kind, n) {
    const ret = wasm.craftStations(kind, n);
    var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v1;
}

/**
 * a plate of the foam's (froth.rs) with its smaller copies: 0 the bubbles, 1 the foam's four layers, 2 the torn water of the boats'
 * spray (bytes)
 * @param {number} which
 * @returns {Uint8Array}
 */
export function froth_plate(which) {
    const ret = wasm.froth_plate(which);
    var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
    return v1;
}

/**
 * their sides, texels
 * @returns {Uint32Array}
 */
export function froth_sizes() {
    const ret = wasm.froth_sizes();
    var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v1;
}

/**
 * the triangles of a row of blocks of a grid `n` cells wide, and of the last row if that has fewer cells
 * @param {number} n
 * @returns {Uint16Array}
 */
export function grid_indices(n) {
    const ret = wasm.grid_indices(n);
    var v1 = getArrayU16FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 2, 2);
    return v1;
}

/**
 * its corners, rows `from` to `to`: x and z round its middle (the shader draws it out from there: warpVertex), and nothing
 * @param {number} n
 * @param {number} cell
 * @param {number} from
 * @param {number} to
 * @returns {Float32Array}
 */
export function grid_vertices(n, cell, from, to) {
    const ret = wasm.grid_vertices(n, cell, from, to);
    var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v1;
}

/**
 * the same for the page, of one fish: where, and its heading
 * @param {Float32Array} a
 * @param {number} t
 * @param {number} sea
 * @returns {Float64Array}
 */
export function life_fish_at(a, t, sea) {
    const ptr0 = passArrayF32ToWasm0(a, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.life_fish_at(ptr0, len0, t, sea);
    var v2 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
    return v2;
}

/**
 * the first of these fish a ray meets (the editor's click), each a rod along it: which (-1: none) and how far
 * @param {Float32Array} rows
 * @param {number} t
 * @param {number} sea
 * @param {Float64Array} ray
 * @param {number} within
 * @returns {Float64Array}
 */
export function life_fish_pick(rows, t, sea, ray, within) {
    const ptr0 = passArrayF32ToWasm0(rows, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArrayF64ToWasm0(ray, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.life_fish_pick(ptr0, len0, t, sea, ptr1, len1, within);
    var v3 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
    return v3;
}

/**
 * @param {number} x
 * @param {number} y
 * @returns {number}
 */
export function life_meadow(x, y) {
    const ret = wasm.life_meadow(x, y);
    return ret;
}

/**
 * the two fields, for the look-dev tools (seaAmbient.ts seaHabitat)
 * @param {number} x
 * @param {number} y
 * @returns {number}
 */
export function life_reef(x, y) {
    const ret = wasm.life_reef(x, y);
    return ret;
}

/**
 * the triangles of half the ribbon, `across` cells wide and `along` long in all: the other half's are the same, further on
 * @param {number} across
 * @param {number} along
 * @returns {Uint16Array}
 */
export function ribbon_indices(across, along) {
    const ret = wasm.ribbon_indices(across, along);
    var v1 = getArrayU16FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 2, 2);
    return v1;
}

/**
 * its corners: how far across it they are (0 to 1), how far along (m; as far apart as the grid's there), and how wide a cell is there
 * @param {number} across
 * @param {number} along
 * @param {number} cell
 * @param {number} linear
 * @returns {Float32Array}
 */
export function ribbon_vertices(across, along, cell, linear) {
    const ret = wasm.ribbon_vertices(across, along, cell, linear);
    var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v1;
}

/**
 * a place of the fishing rod's once it is bent (craft_table.rs rod_at)
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @param {number} up
 * @param {number} aside
 * @returns {Float32Array}
 */
export function rodAt(x, y, z, up, aside) {
    const ret = wasm.rodAt(x, y, z, up, aside);
    var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v1;
}

/**
 * how far a pull of so many newtons at its tip, as the rod lies, bends it up and aside (m)
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @returns {Float32Array}
 */
export function rodBend(x, y, z) {
    const ret = wasm.rodBend(x, y, z);
    var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v1;
}

/**
 * a frame's worth of a rod in the hand: `io` holds its x, y and z in the world (9) and is given the line's places (ROD_LINE of 3: craft_table.rs
 * rod_line) from the rod's origin, whose end is at ex, ey, ez from there; the eye `far` off: the level of detail to draw, `was` the one drawn
 * @param {Float32Array} io
 * @param {number} up
 * @param {number} aside
 * @param {number} ex
 * @param {number} ey
 * @param {number} ez
 * @param {number} slack
 * @param {number} far
 * @param {number} was
 * @returns {number}
 */
export function rodLine(io, up, aside, ex, ey, ez, slack, far, was) {
    var ptr0 = passArrayF32ToWasm0(io, wasm.__wbindgen_malloc);
    var len0 = WASM_VECTOR_LEN;
    const ret = wasm.rodLine(ptr0, len0, io, up, aside, ex, ey, ez, slack, far, was);
    return ret >>> 0;
}

/**
 * the signed distance to the shore over the coast grid, out to sea too, as half floats (the water worker's:
 * shore.rs field)
 * @param {Int32Array} rows
 * @param {Float32Array} data
 * @param {number} w
 * @param {number} h
 * @param {number} res
 * @returns {Uint16Array}
 */
export function shore_field(rows, data, w, h, res) {
    const ptr0 = passArray32ToWasm0(rows, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArrayF32ToWasm0(data, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.shore_field(ptr0, len0, ptr1, len1, w, h, res);
    var v3 = getArrayU16FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 2, 2);
    return v3;
}

/**
 * the sea near the shore on a coarse grid, for a sheet that has no field of its own (src/render/water/plainSurf.ts; shore.rs
 * near): depth and distance, a byte each. Arguments as shore_shelf's
 * @param {Uint16Array} z
 * @param {number} w
 * @param {Float64Array} at
 * @param {Uint16Array} field
 * @param {Float64Array} fat
 * @returns {Uint8Array}
 */
export function shore_near(z, w, at, field, fat) {
    const ptr0 = passArray16ToWasm0(z, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArrayF64ToWasm0(at, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passArray16ToWasm0(field, wasm.__wbindgen_malloc);
    const len2 = WASM_VECTOR_LEN;
    const ptr3 = passArrayF64ToWasm0(fat, wasm.__wbindgen_malloc);
    const len3 = WASM_VECTOR_LEN;
    const ret = wasm.shore_near(ptr0, len0, w, ptr1, len1, ptr2, len2, ptr3, len3);
    var v5 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
    return v5;
}

/**
 * the beaches' shelf laid into a heightmap (shore.rs shelf). `z`: its numbers; `at`: its corner (west, north), spacing, and
 * metres as `off` + n x `step`. `field`: the distance to the waterline in half floats (shore_field), `fat`: its cells a row,
 * corner, spacing; `calm`: how sheltered the water is, half floats too, on a grid of its own (`cat`; empty:
 * none). Gives the numbers back
 * @param {Uint16Array} z
 * @param {number} w
 * @param {Float64Array} at
 * @param {Uint16Array} field
 * @param {Float64Array} fat
 * @param {Uint16Array} calm
 * @param {Float64Array} cat
 * @param {Float64Array} row
 * @returns {Uint16Array}
 */
export function shore_shelf(z, w, at, field, fat, calm, cat, row) {
    const ptr0 = passArray16ToWasm0(z, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArrayF64ToWasm0(at, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passArray16ToWasm0(field, wasm.__wbindgen_malloc);
    const len2 = WASM_VECTOR_LEN;
    const ptr3 = passArrayF64ToWasm0(fat, wasm.__wbindgen_malloc);
    const len3 = WASM_VECTOR_LEN;
    const ptr4 = passArray16ToWasm0(calm, wasm.__wbindgen_malloc);
    const len4 = WASM_VECTOR_LEN;
    const ptr5 = passArrayF64ToWasm0(cat, wasm.__wbindgen_malloc);
    const len5 = WASM_VECTOR_LEN;
    const ptr6 = passArrayF64ToWasm0(row, wasm.__wbindgen_malloc);
    const len6 = WASM_VECTOR_LEN;
    const ret = wasm.shore_shelf(ptr0, len0, w, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, ptr5, len5, ptr6, len6);
    var v8 = getArrayU16FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 2, 2);
    return v8;
}

/**
 * no camera to go by: everything is seen
 */
export function view_none() {
    wasm.view_none();
}

/**
 * the camera of this frame: where, how turned (a quaternion), its projection's elements 0, 5, 8 and 9, and how high the picture is
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @param {number} qx
 * @param {number} qy
 * @param {number} qz
 * @param {number} qw
 * @param {number} p0
 * @param {number} p5
 * @param {number} p8
 * @param {number} p9
 * @param {number} tall
 */
export function view_set(x, y, z, qx, qy, qz, qw, p0, p5, p8, p9, tall) {
    wasm.view_set(x, y, z, qx, qy, qz, qw, p0, p5, p8, p9, tall);
}

/**
 * @returns {Float64Array}
 */
export function windsea_sheets() {
    const ret = wasm.windsea_sheets();
    var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
    return v1;
}

/**
 * the wind's own short waves (windsea.rs): each one's start; and for the shader a sheet's side (m), how its tile lies against
 * the wind (radians), its longest and its shortest wave (m), four numbers a sheet
 * @returns {Float32Array}
 */
export function windsea_start() {
    const ret = wasm.windsea_start();
    var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v1;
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
        __wbg_atan2_10e51fb9802170e0: function(arg0, arg1) {
            const ret = Math.atan2(arg0, arg1);
            return ret;
        },
        __wbg_cbrt_01bdc0e217233b80: function(arg0) {
            const ret = Math.cbrt(arg0);
            return ret;
        },
        __wbg_cos_838b943dd68d146c: function(arg0) {
            const ret = Math.cos(arg0);
            return ret;
        },
        __wbg_height_5fd4e00acb2e936f: function(arg0, arg1, arg2) {
            const ret = arg0.height(arg1, arg2);
            return ret;
        },
        __wbg_high_bb4646e3b5650751: function(arg0, arg1, arg2) {
            const ret = arg0.high(arg1, arg2);
            return ret;
        },
        __wbg_kind_2ffb74916adb4ce8: function(arg0) {
            const ret = arg0.kind;
            return ret;
        },
        __wbg_now_8d7744a449926474: function() {
            const ret = performance.now();
            return ret;
        },
        __wbg_pow_85cdc09f22ea6ad2: function(arg0, arg1) {
            const ret = Math.pow(arg0, arg1);
            return ret;
        },
        __wbg_sin_9f703fa35391a739: function(arg0) {
            const ret = Math.sin(arg0);
            return ret;
        },
        __wbg_water_50b1ddc22f951fd1: function(arg0, arg1, arg2) {
            const ret = arg0.water(arg1, arg2);
            return ret;
        },
        __wbg_water_ed057d950392328c: function(arg0, arg1, arg2) {
            const ret = arg0.water(arg1, arg2);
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
        "./accra_sea_bg.js": import0,
    };
}

const BoatRunsFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_boatruns_free(ptr, 1));
const BuoysFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_buoys_free(ptr, 1));
const CatchFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_catch_free(ptr, 1));
const CatchMeshFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_catchmesh_free(ptr, 1));
const CraftMeshFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_craftmesh_free(ptr, 1));
const CraftPackFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_craftpack_free(ptr, 1));
const HullBlockFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_hullblock_free(ptr, 1));
const LeapsFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_leaps_free(ptr, 1));
const LevelsFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_levels_free(ptr, 1));
const LifeFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_life_free(ptr, 1));
const PlainSurfFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_plainsurf_free(ptr, 1));
const ReefRockFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_reefrock_free(ptr, 1));
const RiverLifeFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_riverlife_free(ptr, 1));
const SeaFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_sea_free(ptr, 1));
const SeaModelFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_seamodel_free(ptr, 1));
const SeaNoiseFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_seanoise_free(ptr, 1));
const SeaNoiseMadeFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_seanoisemade_free(ptr, 1));
const SplashRowsFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_splashrows_free(ptr, 1));
const WaveSumsFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_wavesums_free(ptr, 1));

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
        module_or_path = new URL('accra_sea_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
