/* @ts-self-types="./accra_airport.d.ts" */

/**
 * `signs`: middle (3), way along (2), width, height, which; `lamps`: place, kind (0 pendant, 1 under a canopy, 2 in a low ceiling, 3 in a booth); `cams`: the security cameras (place, the way each looks, how far down)
 */
export class Hall {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        HallFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_hall_free(ptr, 0);
    }
    /**
     * the security cameras: place (3), the way each looks (degrees, as the page's `faces`), how far up or down
     * @returns {Float32Array}
     */
    cams() {
        const ret = wasm.hall_cams(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * what carries one who stands there: metres a second across and along
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @returns {Float32Array}
     */
    carried(x, y, z) {
        const ret = wasm.hall_carried(this.__wbg_ptr, x, y, z);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {number} k
     * @returns {Uint8Array}
     */
    colours(k) {
        const ret = wasm.hall_colours(this.__wbg_ptr, k);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * @param {number} y
     * @returns {number}
     */
    deck_at(y) {
        const ret = wasm.hall_deck_at(this.__wbg_ptr, y);
        return ret;
    }
    /**
     * @param {number} k
     * @param {number} i
     * @returns {Float32Array}
     */
    edit_at(k, i) {
        const ret = wasm.hall_edit_at(this.__wbg_ptr, k, i);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {number} k
     * @returns {Float32Array}
     */
    edit_box(k) {
        const ret = wasm.hall_edit_box(this.__wbg_ptr, k);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * all that differs from how it was made, twenty floats each: part, which, from which, there or not, where
     * @returns {Float32Array}
     */
    edit_changed() {
        const ret = wasm.hall_edit_changed(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {number} k
     * @returns {boolean}
     */
    edit_fixed(k) {
        const ret = wasm.hall_edit_fixed(this.__wbg_ptr, k);
        return ret !== 0;
    }
    /**
     * which one it was first made from, and where that stood when the terminal was made
     * @param {number} k
     * @param {number} i
     * @returns {number}
     */
    edit_from(k, i) {
        const ret = wasm.hall_edit_from(this.__wbg_ptr, k, i);
        return ret >>> 0;
    }
    /**
     * the number a new one of a part gets
     * @param {number} k
     * @returns {number}
     */
    edit_next(k) {
        const ret = wasm.hall_edit_next(this.__wbg_ptr, k);
        return ret >>> 0;
    }
    /**
     * @param {number} k
     * @param {number} i
     * @returns {boolean}
     */
    edit_on(k, i) {
        const ret = wasm.hall_edit_on(this.__wbg_ptr, k, i);
        return ret !== 0;
    }
    /**
     * its things made ready to be edited; `boxes`: six floats a part where the page has a model of its own for it (least, most), else zeros
     * @param {Float32Array} boxes
     */
    edit_open(boxes) {
        const ptr0 = passArrayF32ToWasm0(boxes, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.hall_edit_open(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * the nearest thing on a ray (its way one metre long) before `far`: how far, which part, which one; nothing: empty
     * @param {number} ox
     * @param {number} oy
     * @param {number} oz
     * @param {number} dx
     * @param {number} dy
     * @param {number} dz
     * @param {number} far
     * @returns {Float32Array}
     */
    edit_pick(ox, oy, oz, dx, dy, dz, far) {
        const ret = wasm.hall_edit_pick(this.__wbg_ptr, ox, oy, oz, dx, dy, dz, far);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * one set so: where, from which it was made, there or not. The part's places follow
     * @param {number} k
     * @param {number} i
     * @param {number} from
     * @param {boolean} on
     * @param {Float32Array} m
     */
    edit_put(k, i, from, on, m) {
        const ptr0 = passArrayF32ToWasm0(m, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.hall_edit_put(this.__wbg_ptr, k, i, from, on, ptr0, len0);
    }
    /**
     * (asked of the hall whose walk is everybody's) what bars the way at a thing goes where it goes. `key`: the thing; `from`: the one it was made from, which stood at `was`; `b` its own box
     * @param {number} key
     * @param {number} from
     * @param {Float32Array} was
     * @param {Float32Array} b
     * @param {boolean} on
     * @param {Float32Array} m
     */
    edit_walk(key, from, was, b, on, m) {
        const ptr0 = passArrayF32ToWasm0(was, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(b, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF32ToWasm0(m, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        wasm.hall_edit_walk(this.__wbg_ptr, key, from, ptr0, len0, ptr1, len1, on, ptr2, len2);
    }
    /**
     * how far a ray goes before a wall or a floor
     * @param {number} ox
     * @param {number} oy
     * @param {number} oz
     * @param {number} dx
     * @param {number} dy
     * @param {number} dz
     * @returns {number}
     */
    edit_wall(ox, oy, oz, dx, dy, dz) {
        const ret = wasm.hall_edit_wall(this.__wbg_ptr, ox, oy, oz, dx, dy, dz);
        return ret;
    }
    /**
     * @param {number} k
     * @param {number} i
     * @returns {Float32Array}
     */
    edit_was(k, i) {
        const ret = wasm.hall_edit_was(this.__wbg_ptr, k, i);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * how high the floor under a place is, a slope's own foot aside (the mirror's plane)
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @returns {number}
     */
    floor_at(x, y, z) {
        const ret = wasm.hall_floor_at(this.__wbg_ptr, x, y, z);
        return ret;
    }
    /**
     * where its plants stand, a matrix each: 0 a metre of the mall's hedge (along the islands' tops, in the troughs), 1 and 2 the two strelitzias in the gallery's pots, 3 a fern in the tall vases, 4 the monstera in its own pot
     * @param {number} kind
     * @returns {Float32Array}
     */
    greens(kind) {
        const ret = wasm.hall_greens(this.__wbg_ptr, kind);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {number} k
     * @returns {Uint32Array}
     */
    index(k) {
        const ret = wasm.hall_index(this.__wbg_ptr, k);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * another part's floors, what stands on them and its lifts walked with this one's: the terminal is one building
     * @param {Hall} o
     */
    join(o) {
        _assertClass(o, Hall);
        wasm.hall_join(this.__wbg_ptr, o.__wbg_ptr);
    }
    /**
     * @returns {Float32Array}
     */
    lamps() {
        const ret = wasm.hall_lamps(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {number} i
     * @param {number} k
     * @returns {Float32Array}
     */
    leaf_place(i, k) {
        const ret = wasm.hall_leaf_place(this.__wbg_ptr, i, k);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the lift's button looked at, or the one a hand near it would press (its lift times 16, and which): -1 none
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} dx
     * @param {number} dy
     * @param {number} dz
     * @returns {number}
     */
    lift_aim(x, y, z, dx, dy, dz) {
        const ret = wasm.hall_lift_aim(this.__wbg_ptr, x, y, z, dx, dy, dz);
        return ret;
    }
    /**
     * where the cabin's model stands when it is at the lower floor (src/mall/home.ts `lift`), and the lift's middle
     * @param {number} i
     * @returns {Float32Array}
     */
    lift_cabin(i) {
        const ret = wasm.hall_lift_cabin(this.__wbg_ptr, i);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the leaf that is the cabin
     * @param {number} i
     * @returns {number}
     */
    lift_car(i) {
        const ret = wasm.hall_lift_car(this.__wbg_ptr, i);
        return ret >>> 0;
    }
    /**
     * does the lift stand open at one's own floor, or is one in it (what the page says)
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @returns {boolean}
     */
    lift_in(x, y, z) {
        const ret = wasm.hall_lift_in(this.__wbg_ptr, x, y, z);
        return ret !== 0;
    }
    /**
     * @param {number} i
     * @returns {number}
     */
    lift_leaves(i) {
        const ret = wasm.hall_lift_leaves(this.__wbg_ptr, i);
        return ret >>> 0;
    }
    /**
     * @param {number} i
     * @returns {number}
     */
    lift_lit(i) {
        const ret = wasm.hall_lift_lit(this.__wbg_ptr, i);
        return ret >>> 0;
    }
    /**
     * a lift's own shapes: 0 its shaft, then its leaves (the last of them the cabin's own fittings), then what lights up
     * @param {number} i
     * @param {number} k
     * @returns {Piece}
     */
    lift_piece(i, k) {
        const ret = wasm.hall_lift_piece(this.__wbg_ptr, i, k);
        return Piece.__wrap(ret);
    }
    /**
     * @param {number} k
     */
    lift_press(k) {
        wasm.hall_lift_press(this.__wbg_ptr, k);
    }
    /**
     * @param {number} i
     * @returns {Uint8Array}
     */
    lift_signs(i) {
        const ret = wasm.hall_lift_signs(this.__wbg_ptr, i);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * @returns {number}
     */
    lifts() {
        const ret = wasm.hall_lifts(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the lifts `dt` later, who is about at `who` (x, y, z of their feet): each leaf that moved, as its lift, its number and its place (18 numbers)
     * @param {number} dt
     * @param {Float32Array} who
     * @returns {Float32Array}
     */
    lifts_step(dt, who) {
        const ptr0 = passArrayF32ToWasm0(who, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.hall_lifts_step(this.__wbg_ptr, dt, ptr0, len0);
        var v2 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v2;
    }
    /**
     * @param {number} which
     * @param {number} level
     */
    constructor(which, level) {
        const ret = wasm.hall_new(which, level);
        this.__wbg_ptr = ret;
        HallFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @param {number} k
     * @returns {Int8Array}
     */
    normals(k) {
        const ret = wasm.hall_normals(this.__wbg_ptr, k);
        var v1 = getArrayI8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * @param {number} k
     * @returns {string}
     */
    part_name(k) {
        let deferred1_0;
        let deferred1_1;
        try {
            const ret = wasm.hall_part_name(this.__wbg_ptr, k);
            deferred1_0 = ret[0];
            deferred1_1 = ret[1];
            return getStringFromWasm0(ret[0], ret[1]);
        } finally {
            wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * @param {number} k
     * @returns {Float32Array}
     */
    part_places(k) {
        const ret = wasm.hall_part_places(this.__wbg_ptr, k);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * whether a part never rests (steps, a belt's plates, what rides on it)
     * @param {number} k
     * @returns {boolean}
     */
    part_runs(k) {
        const ret = wasm.hall_part_runs(this.__wbg_ptr, k);
        return ret !== 0;
    }
    /**
     * @returns {number}
     */
    parts() {
        const ret = wasm.hall_parts(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * a part's places where they lie in this module's memory: address and how many numbers
     * @param {number} k
     * @returns {number}
     */
    place_at(k) {
        const ret = wasm.hall_place_at(this.__wbg_ptr, k);
        return ret >>> 0;
    }
    /**
     * @param {number} k
     * @returns {number}
     */
    place_long(k) {
        const ret = wasm.hall_place_long(this.__wbg_ptr, k);
        return ret >>> 0;
    }
    /**
     * where a part with no shape of its own stands, a matrix each: the mall's models are drawn there
     * @param {string} name
     * @returns {Float32Array}
     */
    places_of(name) {
        const ptr0 = passStringToWasm0(name, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.hall_places_of(this.__wbg_ptr, ptr0, len0);
        var v2 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v2;
    }
    /**
     * 0 the shell, 1 its glass, 2 the roof's steel, 3 its panes of sky, then the parts, then the parts from farther off
     * @param {number} k
     * @returns {Float32Array}
     */
    positions(k) {
        const ret = wasm.hall_positions(this.__wbg_ptr, k);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the screens that show them: middle (3), width, height, all facing the hall (-x)
     * @returns {Float32Array}
     */
    screens() {
        const ret = wasm.hall_screens(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the mall's branches: nine numbers each (gallery.rs `shop`)
     * @returns {Float32Array}
     */
    shops() {
        const ret = wasm.hall_shops(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * an eye in a room whose door is shut: as far as it can see there (m); 0 where it sees on
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @returns {number}
     */
    shut_in(x, y, z) {
        const ret = wasm.hall_shut_in(this.__wbg_ptr, x, y, z);
        return ret;
    }
    /**
     * @returns {Float32Array}
     */
    signs() {
        const ret = wasm.hall_signs(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * what stands in them, walked round too: from, to and the floor (accra-mall lib.rs `branch_walls`)
     * @param {Float32Array} s
     */
    stands(s) {
        const ptr0 = passArrayF32ToWasm0(s, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.hall_stands(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * a step of a body `r` wide from a place, its feet at z: where it ends (x, y, z), slid along what it meets
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} dx
     * @param {number} dy
     * @param {number} r
     * @returns {Float32Array}
     */
    step(x, y, z, dx, dy, r) {
        const ret = wasm.hall_step(this.__wbg_ptr, x, y, z, dx, dy, r);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * `dt` seconds later, the eye at a place and others' feet at `who` (x, y, z each): which parts have moved, a bit each (0 to 31), the fourth whether a door did
     * @param {number} dt
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {Float32Array} who
     * @returns {Uint32Array}
     */
    tick(dt, x, y, z, who) {
        const ptr0 = passArrayF32ToWasm0(who, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.hall_tick(this.__wbg_ptr, dt, x, y, z, ptr0, len0);
        var v2 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v2;
    }
}
if (Symbol.dispose) Hall.prototype[Symbol.dispose] = Hall.prototype.free;

export class Job {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        JobFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_job_free(ptr, 0);
    }
    /**
     * `room` its least corner and its most; `n` points each way, the outer ones `inset` in from the walls; `defs` the lamps to trace (placed.rs DEF)
     * @param {Float32Array} room
     * @param {number} nx
     * @param {number} ny
     * @param {number} nz
     * @param {number} inset
     * @param {Float32Array} defs
     * @param {number} bounces
     */
    constructor(room, nx, ny, nz, inset, defs, bounces) {
        const ptr0 = passArrayF32ToWasm0(room, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(defs, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.job_new(ptr0, len0, nx, ny, nz, inset, ptr1, len1, bounces);
        this.__wbg_ptr = ret;
        JobFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * every point's answers: for each lamp 12 numbers (red's mean and lean, green's, blue's; lux for a lumen), then the sky's four (1: all of it).
     * Points inside something take their neighbours' answer
     * @param {number} shut
     * @returns {Float32Array}
     */
    out(shut) {
        const ret = wasm.job_out(this.__wbg_ptr, shut);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {number}
     */
    points() {
        const ret = wasm.job_points(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * `more` paths from every point, with the doors open (0) or shut (1); how many there are now
     * @param {Tracer} t
     * @param {number} shut
     * @param {number} more
     * @returns {number}
     */
    run(t, shut, more) {
        _assertClass(t, Tracer);
        const ret = wasm.job_run(this.__wbg_ptr, t.__wbg_ptr, shut, more);
        return ret >>> 0;
    }
}
if (Symbol.dispose) Job.prototype[Symbol.dispose] = Job.prototype.free;

/**
 * The page's side: the rooms' kept answers, and what they add up to now
 */
export class Mixer {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        MixerFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_mixer_free(ptr, 0);
    }
    /**
     * what is kept (bytes)
     * @returns {number}
     */
    bytes() {
        const ret = wasm.mixer_bytes(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * only these lamps kept
     * @param {number} id
     * @param {Float32Array} keys
     */
    keep(id, keys) {
        const ptr0 = passArrayF32ToWasm0(keys, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.mixer_keep(this.__wbg_ptr, id, ptr0, len0);
    }
    /**
     * The room as it is lit now (`defs` as the light system has them, each with how strong its bounce is after DEF - 1): whether it changed since last
     * time by enough to see. `door` 0 open to 1 shut; `units` what a lux is in the picture. The numbers are at `ptr`: four blocks of the points
     * (red, green, blue, the sky), four half floats a point
     * @param {number} id
     * @param {Float32Array} defs
     * @param {number} time
     * @param {number} hour
     * @param {boolean} night
     * @param {number} door
     * @param {number} units
     * @returns {boolean}
     */
    mix(id, defs, time, hour, night, door, units) {
        const ptr0 = passArrayF32ToWasm0(defs, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.mixer_mix(this.__wbg_ptr, id, ptr0, len0, time, hour, night, door, units);
        return ret !== 0;
    }
    constructor() {
        const ret = wasm.mixer_new();
        this.__wbg_ptr = ret;
        MixerFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @param {number} id
     * @returns {number}
     */
    ptr(id) {
        const ret = wasm.mixer_ptr(this.__wbg_ptr, id);
        return ret >>> 0;
    }
    /**
     * a trace's answers (`Job.out`) for these lamps (their keys), in place of what was kept of them
     * @param {number} id
     * @param {number} shut
     * @param {Float32Array} keys
     * @param {Float32Array} data
     */
    put(id, shut, keys, data) {
        const ptr0 = passArrayF32ToWasm0(keys, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(data, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        wasm.mixer_put(this.__wbg_ptr, id, shut, ptr0, len0, ptr1, len1);
    }
    /**
     * a room begun again, with nothing kept
     * @param {number} id
     * @param {number} points
     * @param {boolean} flat
     */
    room(id, points, flat) {
        wasm.mixer_room(this.__wbg_ptr, id, points, flat);
    }
}
if (Symbol.dispose) Mixer.prototype[Symbol.dispose] = Mixer.prototype.free;

/**
 * a shape handed over once
 */
export class Piece {
    static __wrap(ptr) {
        const obj = Object.create(Piece.prototype);
        obj.__wbg_ptr = ptr;
        PieceFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        PieceFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_piece_free(ptr, 0);
    }
    /**
     * @returns {Uint8Array}
     */
    colours() {
        const ret = wasm.piece_colours(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * @returns {Uint32Array}
     */
    index() {
        const ret = wasm.piece_index(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Int8Array}
     */
    normals() {
        const ret = wasm.piece_normals(this.__wbg_ptr);
        var v1 = getArrayI8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * @returns {Float32Array}
     */
    positions() {
        const ret = wasm.piece_positions(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
}
if (Symbol.dispose) Piece.prototype[Symbol.dispose] = Piece.prototype.free;

export class Tracer {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        TracerFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_tracer_free(ptr, 0);
    }
    /**
     * a model's triangles where it stands (`mat` three's, sixteen; no `index`: every three corners), of one colour; `when` 0 always there, 1 with the
     * doors open, 2 with them shut. Then `ready`
     * @param {Float32Array} pos
     * @param {Uint32Array} index
     * @param {Float32Array} mat
     * @param {Float32Array} rgb
     * @param {number} when
     */
    add(pos, index, mat, rgb, when) {
        const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(index, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF32ToWasm0(mat, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArrayF32ToWasm0(rgb, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        wasm.tracer_add(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, when);
    }
    /**
     * @param {Float32Array} pos
     * @param {Float32Array} rgb
     * @param {Uint8Array} when
     */
    constructor(pos, rgb, when) {
        const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(rgb, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray8ToWasm0(when, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ret = wasm.tracer_new(ptr0, len0, ptr1, len1, ptr2, len2);
        this.__wbg_ptr = ret;
        TracerFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * Six numbers, a room's least and most corner, found from a place in it: out from it each way to what is met (the middle of many looks, so a
     * table or a doorway does not stand for the wall). `far`: as far as it looks
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} far
     * @returns {Float32Array}
     */
    propose(x, y, z, far) {
        const ret = wasm.tracer_propose(this.__wbg_ptr, x, y, z, far);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the tree over what was added; how many triangles
     * @returns {number}
     */
    ready() {
        const ret = wasm.tracer_ready(this.__wbg_ptr);
        return ret >>> 0;
    }
}
if (Symbol.dispose) Tracer.prototype[Symbol.dispose] = Tracer.prototype.free;

/**
 * whether an eye there could see what stands on the apron in the oblong from (x0, y0) to (x1, y1). From the check-in hall only through the opening to passport control, and past the ends of the wall
 * behind the shops; from its gallery and from baggage claim and what lies beyond it, not at all. tools/airport/hallapron.mjs holds the pictures with and without against each other
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @param {number} x0
 * @param {number} y0
 * @param {number} x1
 * @param {number} y1
 * @returns {boolean}
 */
export function apron_seen(x, y, z, x0, y0, x1, y1) {
    const ret = wasm.apron_seen(x, y, z, x0, y0, x1, y1);
    return ret !== 0;
}

/**
 * the same, for the page: where each aircraft stands
 * @param {number} i
 * @returns {Float32Array}
 */
export function gate_door(i) {
    const ret = wasm.gate_door(i);
    var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v1;
}

/**
 * a plant that grew in open ground, drawn in at its foot until it stands within `mouth` m of its middle and so comes out of a pot by its mouth; it spreads as it did from 0.6 m up.
 * `pos`: x, y, z and one more each, 1/1024 m, y up
 * @param {Int16Array} pos
 * @param {number} mouth
 * @returns {Int16Array}
 */
export function gather(pos, mouth) {
    const ptr0 = passArray16ToWasm0(pos, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.gather(ptr0, len0, mouth);
    var v2 = getArrayI16FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 2, 2);
    return v2;
}

/**
 * @returns {Float32Array}
 */
export function masts() {
    const ret = wasm.masts();
    var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v1;
}

/**
 * the noise the stuffs are drawn with: the mall's own (accra-mall fields.rs noise_tile), four neighbours in one texel, joining on itself
 * @param {number} n
 * @returns {Uint8Array}
 */
export function noise(n) {
    const ret = wasm.noise(n);
    var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
    return v1;
}

/**
 * which part of the terminal a place is in: 0 the check-in hall with its gallery and the way up, 1 arrivals with the corridor off the aircraft, 2 from passport control to the aircraft
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @returns {number}
 */
export function place_at(x, y, z) {
    const ret = wasm.place_at(x, y, z);
    return ret;
}

/**
 * which parts are to be drawn for an eye at a place (a bit each): its own, and those an opening to which is in its view (`m`: the picture's matrix times the eye's, the world's axes)
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @param {Float32Array} m
 * @returns {number}
 */
export function seen(x, y, z, m) {
    const ptr0 = passArrayF32ToWasm0(m, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.seen(x, y, z, ptr0, len0);
    return ret;
}

/**
 * for what flies away from here: the building and its links as boxes (west, south, east, north, foot, top)
 * @returns {Float32Array}
 */
export function solid_boxes() {
    const ret = wasm.solid_boxes();
    var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v1;
}

/**
 * for the page: where each of them stands, and the truck
 * @param {number} k
 * @returns {Float32Array}
 */
export function stand_of(k) {
    const ret = wasm.stand_of(k);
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
        "./accra_airport_bg.js": import0,
    };
}

const HallFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_hall_free(ptr, 1));
const JobFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_job_free(ptr, 1));
const MixerFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_mixer_free(ptr, 1));
const PieceFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_piece_free(ptr, 1));
const TracerFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_tracer_free(ptr, 1));

function _assertClass(instance, klass) {
    if (!(instance instanceof klass)) {
        throw new Error(`expected instance of ${klass.name}`);
    }
}

function getArrayF32FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getFloat32ArrayMemory0().subarray(ptr / 4, ptr / 4 + len);
}

function getArrayI16FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getInt16ArrayMemory0().subarray(ptr / 2, ptr / 2 + len);
}

function getArrayI8FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getInt8ArrayMemory0().subarray(ptr / 1, ptr / 1 + len);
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

let cachedInt16ArrayMemory0 = null;
function getInt16ArrayMemory0() {
    if (cachedInt16ArrayMemory0 === null || cachedInt16ArrayMemory0.byteLength === 0) {
        cachedInt16ArrayMemory0 = new Int16Array(wasm.memory.buffer);
    }
    return cachedInt16ArrayMemory0;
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
    cachedInt16ArrayMemory0 = null;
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
        module_or_path = new URL('accra_airport_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
