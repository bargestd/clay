/* @ts-self-types="./accra_mall.d.ts" */

export class Mall {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        MallFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_mall_free(ptr, 0);
    }
    /**
     * the same with the open court's own sky in it: where in the picture anything of the open air is, empty where nothing is
     * @param {Float32Array} m
     * @param {number} ex
     * @param {number} ey
     * @param {number} which
     * @returns {Float32Array}
     */
    air_in_view(m, ex, ey, which) {
        const ptr0 = passArrayF32ToWasm0(m, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.mall_air_in_view(this.__wbg_ptr, ptr0, len0, ex, ey, which);
        var v2 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v2;
    }
    /**
     * where one stands having just come in to a shop, and the way that shows the most of it: east, north, level, turn (degrees from north). Clear of what
     * stands there; empty for a shop with no room to stand
     * @param {number} i
     * @returns {Float32Array}
     */
    arrive(i) {
        const ret = wasm.mall_arrive(this.__wbg_ptr, i);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * what is out of sight (sight.rs): left out (as it comes) or drawn all the same, to compare the two
     * @param {boolean} on
     */
    ask_walls(on) {
        wasm.mall_ask_walls(this.__wbg_ptr, on);
    }
    /**
     * The last shop is a branch of one of the mall's in another building (the airport's: src/mall/branch.ts): its floor, how high its front may go, whose lettering it has, which part of
     * that building it is in. None of the mall is made then
     * @param {number} z
     * @param {number} tall
     * @param {number} word
     * @param {number} part
     */
    at_branch(z, tall, word, part) {
        wasm.mall_at_branch(this.__wbg_ptr, z, tall, word, part);
    }
    /**
     * @returns {Float32Array}
     */
    boards() {
        const ret = wasm.mall_boards(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * what a walker meets of its shops: from, to, the floor it stands on (five numbers each)
     * @returns {Float32Array}
     */
    branch_walls() {
        const ret = wasm.mall_branch_walls(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * everything but what is in the shops; how many triangles
     * @returns {number}
     */
    build() {
        const ret = wasm.mall_build(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the last shop's ceiling (0xrrggbb), before `build`
     * @param {number} c
     */
    ceiling(c) {
        wasm.mall_ceiling(this.__wbg_ptr, c);
    }
    /**
     * the floors: the walkways on their slopes, the court, every room, upstairs and the stair to it
     * @returns {Float32Array}
     */
    collide_floors() {
        const ret = wasm.mall_collide_floors(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the walls, the fittings and the rails, but not the doors (`leaf_line`), nor the lift's (`lift_movers`)
     * @returns {Float32Array}
     */
    collide_walls() {
        const ret = wasm.mall_collide_walls(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {boolean} glass
     * @returns {Uint8Array}
     */
    colours(glass) {
        const ret = wasm.mall_colours(this.__wbg_ptr, glass);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * the jets' pad: its middle (east, north, up), the way its long side runs (rad, anticlockwise from east), its size, its jets along and across
     * @returns {Float32Array}
     */
    court_pad() {
        const ret = wasm.mall_court_pad(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * is the floor of the open court seen from a place over the roofs, no further than `far`: the pit is some 8 m deep under its parapet and 40 m across
     * @param {number} x
     * @param {number} y
     * @param {number} up
     * @param {number} far
     * @returns {boolean}
     */
    court_seen(x, y, up, far) {
        const ret = wasm.mall_court_seen(this.__wbg_ptr, x, y, up, far);
        return ret !== 0;
    }
    /**
     * the door a hand could reach from a place facing a way (east, north): the shop's number (-1 none, -2 the mall's own), and whether it is open
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} fx
     * @param {number} fy
     * @returns {Int32Array}
     */
    door_near(x, y, z, fx, fy) {
        const ret = wasm.mall_door_near(this.__wbg_ptr, x, y, z, fx, fy);
        var v1 = getArrayI32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * a shop's door: its middle and the way out of it
     * @param {number} i
     * @returns {Float32Array}
     */
    door_of(i) {
        const ret = wasm.mall_door_of(this.__wbg_ptr, i);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the doors a step on, given who is about (east, north, their level, ...): each leaf that moved, its number then its place (17 numbers)
     * @param {number} dt
     * @param {Float32Array} who
     * @returns {Float32Array}
     */
    doors(dt, who) {
        const ptr0 = passArrayF32ToWasm0(who, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.mall_doors(this.__wbg_ptr, dt, ptr0, len0);
        var v2 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v2;
    }
    /**
     * rows of drinks in all, tins and bottles
     * @returns {Uint32Array}
     */
    drink_rows() {
        const ret = wasm.mall_drink_rows(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * which thing for sale is which of the city's drinks (-1: none); before anything is fitted
     * @param {Int32Array} of
     */
    drinks(of) {
        const ptr0 = passArray32ToWasm0(of, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.mall_drinks(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * the pieces that stand where they are and bear what is on them: tables, sofas, beds
     * @returns {Uint32Array}
     */
    firm_pieces() {
        const ret = wasm.mall_firm_pieces(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the court's tables, the same way: its shop is one past the last
     * @param {number} seed
     * @returns {number}
     */
    fit_court(seed) {
        const ret = wasm.mall_fit_court(this.__wbg_ptr, seed);
        return ret >>> 0;
    }
    /**
     * a kiosk in the walkways (kiosk.rs), after the court; how many there are
     * @param {number} k
     * @returns {number}
     */
    fit_kiosk(k) {
        const ret = wasm.mall_fit_kiosk(this.__wbg_ptr, k);
        return ret >>> 0;
    }
    /**
     * lamps of its own (east, north, up)
     * @returns {Float32Array}
     */
    fit_lamps() {
        const ret = wasm.mall_fit_lamps(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * a shop fitted out (kinds as `fit`): its standing things into `room_*`, its goods into `goods_*`; how many goods. Its solids stay, for `step`
     * @param {number} i
     * @param {number} kind
     * @param {number} style
     * @param {number} seed
     * @returns {number}
     */
    fit_shop(i, kind, style, seed) {
        const ret = wasm.mall_fit_shop(this.__wbg_ptr, i, kind, style, seed);
        return ret >>> 0;
    }
    /**
     * the outside models that are no shop's goods (lift cabins, the doors' eyes, seats in the walkways): the places of one kind
     * @param {number} k
     * @returns {Float32Array}
     */
    fixed_at(k) {
        const ret = wasm.mall_fixed_at(this.__wbg_ptr, k);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {number} x
     * @param {number} y
     * @returns {number}
     */
    floor(x, y) {
        const ret = wasm.mall_floor(this.__wbg_ptr, x, y);
        return ret;
    }
    /**
     * how far a place is from the inside: 0 in the mall, else metres to the nearest way in
     * @param {number} x
     * @param {number} y
     * @returns {number}
     */
    from_in(x, y) {
        const ret = wasm.mall_from_in(this.__wbg_ptr, x, y);
        return ret;
    }
    /**
     * how deep shop `i` is behind one of its fronts (m)
     * @param {number} i
     * @param {number} ax
     * @param {number} ay
     * @param {number} bx
     * @param {number} by
     * @returns {number}
     */
    front_deep(i, ax, ay, bx, by) {
        const ret = wasm.mall_front_deep(this.__wbg_ptr, i, ax, ay, bx, by);
        return ret;
    }
    /**
     * a front (a shop's, then the mall's ways out): 0 near by, 1 far off, 2 what its letters throw on the wall
     * @param {number} i
     * @param {number} what
     * @returns {Piece}
     */
    front_piece(i, what) {
        const ret = wasm.mall_front_piece(this.__wbg_ptr, i, what);
        return Piece.__wrap(ret);
    }
    /**
     * how high a shop's glass goes
     * @param {number} i
     * @returns {number}
     */
    front_top(i) {
        const ret = wasm.mall_front_top(this.__wbg_ptr, i);
        return ret;
    }
    /**
     * the shops' fronts then the mall's own ways out
     * @returns {number}
     */
    fronts() {
        const ret = wasm.mall_fronts(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * which fronts are within `r` of a place
     * @param {number} x
     * @param {number} y
     * @param {number} r
     * @returns {Uint8Array}
     */
    fronts_near(x, y, r) {
        const ret = wasm.mall_fronts_near(this.__wbg_ptr, x, y, r);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * @param {number} lot
     * @param {boolean} far
     * @returns {Uint8Array}
     */
    goods_colours(lot, far) {
        const ret = wasm.mall_goods_colours(this.__wbg_ptr, lot, far);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * how many of each piece, in the order the places and colours below are in
     * @param {number} lot
     * @param {boolean} far
     * @returns {Uint32Array}
     */
    goods_counts(lot, far) {
        const ret = wasm.mall_goods_counts(this.__wbg_ptr, lot, far);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * a lot's places and colours, in the order of its counts
     * @param {number} lot
     * @param {boolean} far
     * @returns {Float32Array}
     */
    goods_places(lot, far) {
        const ret = wasm.mall_goods_places(this.__wbg_ptr, lot, far);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * where the plants of a kind stand: a matrix each (three's axes)
     * @param {number} kind
     * @returns {Float32Array}
     */
    green_places(kind) {
        const ret = wasm.mall_green_places(this.__wbg_ptr, kind);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * a shop's ceiling lamps, on a grid square to its door: at most about sixteen however large it is (east, north, up)
     * @param {number} i
     * @returns {Float32Array}
     */
    hall_lamps(i) {
        const ret = wasm.mall_hall_lamps(this.__wbg_ptr, i);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * What the ear at (x, y), standing on `z` and turned `yaw` degrees from north, hears: every tenth of a second LOOPS going sounds first (their count is in
     * `heard_loops`), then what happened. `people` 0 to 1: how busy the mall is. How many numbers there are at `heard_ptr`
     * @param {number} dt
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} yaw
     * @param {number} people
     * @returns {number}
     */
    hear(dt, x, y, z, yaw, people) {
        const ret = wasm.mall_hear(this.__wbg_ptr, dt, x, y, z, yaw, people);
        return ret >>> 0;
    }
    /**
     * something happened that the mall does not see by itself (the lift taken, a shutter going, a thing knocked over): heard at the next `hear`. `sort` and `loud` 0 to 1 as `KNOCK` has them
     * @param {number} what
     * @param {number} sort
     * @param {number} loud
     * @param {number} x
     * @param {number} y
     * @param {number} z
     */
    heard_happen(what, sort, loud, x, y, z) {
        wasm.mall_heard_happen(this.__wbg_ptr, what, sort, loud, x, y, z);
    }
    /**
     * whether the going sounds are in what was heard last
     * @returns {boolean}
     */
    heard_loops() {
        const ret = wasm.mall_heard_loops(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * @returns {number}
     */
    heard_ptr() {
        const ret = wasm.mall_heard_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * how many numbers the going sounds take, and one thing that happened
     * @returns {Uint32Array}
     */
    heard_sizes() {
        const ret = wasm.mall_heard_sizes(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {boolean} glass
     * @returns {Uint32Array}
     */
    index(glass) {
        const ret = wasm.mall_index(this.__wbg_ptr, glass);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the water dispenser's bottle among the city's drinks: upright, and on its neck
     * @param {number} up
     * @param {number} turned
     */
    kegs(up, turned) {
        wasm.mall_kegs(this.__wbg_ptr, up, turned);
    }
    /**
     * one of them moved since they were laid last
     * @returns {boolean}
     */
    kegs_moved() {
        const ret = wasm.mall_kegs_moved(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * @returns {number}
     */
    kiosks() {
        const ret = wasm.mall_kiosks(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * Something was heard at (x, y, z), `hard` or only slid: which of `knock_names` it is, by the loose thing nearest there; -1 when the mall has no recording of it.
     * `broke`: a plate, a cup, a vase in pieces
     * @param {boolean} broke
     * @param {boolean} hard
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @returns {number}
     */
    knock_as(broke, hard, x, y, z) {
        const ret = wasm.mall_knock_as(this.__wbg_ptr, broke, hard, x, y, z);
        return ret;
    }
    /**
     * @returns {string}
     */
    static knock_names() {
        let deferred1_0;
        let deferred1_1;
        try {
            const ret = wasm.mall_knock_names();
            deferred1_0 = ret[0];
            deferred1_1 = ret[1];
            return getStringFromWasm0(ret[0], ret[1]);
        } finally {
            wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * the line a door's leaf bars now, and its foot: x, y, x, y, z
     * @param {number} i
     * @returns {Float32Array}
     */
    leaf_line(i) {
        const ret = wasm.mall_leaf_line(this.__wbg_ptr, i);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * a leaf's metal or its glass, made where it hinges
     * @param {number} i
     * @param {boolean} glass
     * @returns {Piece}
     */
    leaf_piece(i, glass) {
        const ret = wasm.mall_leaf_piece(this.__wbg_ptr, i, glass);
        return Piece.__wrap(ret);
    }
    /**
     * @param {number} i
     * @returns {Float32Array}
     */
    leaf_place(i) {
        const ret = wasm.mall_leaf_place(this.__wbg_ptr, i);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {number} i
     * @returns {number}
     */
    leaf_shop(i) {
        const ret = wasm.mall_leaf_shop(this.__wbg_ptr, i);
        return ret;
    }
    /**
     * how wide a leaf is
     * @param {number} i
     * @returns {number}
     */
    leaf_wide(i) {
        const ret = wasm.mall_leaf_wide(this.__wbg_ptr, i);
        return ret;
    }
    /**
     * @returns {number}
     */
    leaves() {
        const ret = wasm.mall_leaves(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * how far each leaf's hinge is within `r` of a place: 1 near, 0 not
     * @param {number} x
     * @param {number} y
     * @param {number} r
     * @returns {Uint8Array}
     */
    leaves_near(x, y, r) {
        const ret = wasm.mall_leaves_near(this.__wbg_ptr, x, y, r);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * the lettering (tools/mall/letters.py), before `build`
     * @param {Uint8Array} file
     */
    letters(file) {
        const ptr0 = passArray8ToWasm0(file, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.mall_letters(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * @returns {Uint8Array}
     */
    levels() {
        const ret = wasm.mall_levels(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * the button someone's eye rests on within reach (east, north, up; the way they look), or -1: `CALL` on
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} dx
     * @param {number} dy
     * @param {number} dz
     * @returns {number}
     */
    lift_aim(x, y, z, dx, dy, dz) {
        const ret = wasm.mall_lift_aim(this.__wbg_ptr, x, y, z, dx, dy, dz);
        return ret;
    }
    /**
     * the cabin's floor under someone who rides in it, or `z` as they gave it
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @returns {number}
     */
    lift_floor(x, y, z) {
        const ret = wasm.mall_lift_floor(this.__wbg_ptr, x, y, z);
        return ret;
    }
    /**
     * @returns {number}
     */
    lift_lit() {
        const ret = wasm.mall_lift_lit(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * what of it moves and stands in one's way, for the game's physics (wasm/accra-phys movers.rs MOVER_REC, the mall's place in the city added): the cabin's floor, which
     * carries, each landing's doors and the cabin's own while they are shut
     * @param {number} east
     * @param {number} north
     * @param {number} up
     * @returns {Float64Array}
     */
    lift_movers(east, north, up) {
        const ret = wasm.mall_lift_movers(this.__wbg_ptr, east, north, up);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * what a hand near it presses without looking for it: the call button by its doors; inside, the other floor's. -1: nothing
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @returns {number}
     */
    lift_near(x, y, z) {
        const ret = wasm.mall_lift_near(this.__wbg_ptr, x, y, z);
        return ret;
    }
    /**
     * @param {number} i
     */
    lift_press(i) {
        wasm.mall_lift_press(this.__wbg_ptr, i);
    }
    /**
     * @param {number} i
     * @returns {Piece}
     */
    lift_sign(i) {
        const ret = wasm.mall_lift_sign(this.__wbg_ptr, i);
        return Piece.__wrap(ret);
    }
    /**
     * @param {number} i
     * @returns {boolean}
     */
    lift_sign_rides(i) {
        const ret = wasm.mall_lift_sign_rides(this.__wbg_ptr, i);
        return ret !== 0;
    }
    /**
     * what lights up: how many, one's shape and whether it goes with the cabin, and which burn now
     * @returns {number}
     */
    lift_signs() {
        const ret = wasm.mall_lift_signs(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * where its cabin's floor is, and its two levels
     * @returns {Float32Array}
     */
    lift_state() {
        const ret = wasm.mall_lift_state(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * has what `lift_movers` tells changed since this was last asked
     * @returns {boolean}
     */
    lift_stirs() {
        const ret = wasm.mall_lift_stirs(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * what a look from there along (`d`, a metre long) meets first: a shop and how far off it is; -1 for the mall itself (its floors, ceilings and walls); nothing: []
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} dx
     * @param {number} dy
     * @param {number} dz
     * @param {number} far
     * @returns {Float32Array}
     */
    look(x, y, z, dx, dy, dz, far) {
        const ret = wasm.mall_look(this.__wbg_ptr, x, y, z, dx, dy, dz, far);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * how many there are, given now, moved or broken
     * @returns {Uint32Array}
     */
    loose_count() {
        const ret = wasm.mall_loose_count(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {number}
     */
    loose_edits() {
        const ret = wasm.mall_loose_edits(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {Uint32Array}
     */
    loose_give() {
        const ret = wasm.mall_loose_give(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * What lies elsewhere or is broken, put back as it was made once nobody is within `far` m of its place nor of it (0: all of it); how many copies to write
     * @param {number} x
     * @param {number} y
     * @param {number} far
     * @returns {number}
     */
    loose_home(x, y, far) {
        const ret = wasm.mall_loose_home(this.__wbg_ptr, x, y, far);
        return ret >>> 0;
    }
    /**
     * @returns {Uint32Array}
     */
    loose_hues() {
        const ret = wasm.mall_loose_hues(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {string}
     */
    static loose_made_of() {
        let deferred1_0;
        let deferred1_1;
        try {
            const ret = wasm.mall_loose_made_of();
            deferred1_0 = ret[0];
            deferred1_1 = ret[1];
            return getStringFromWasm0(ret[0], ret[1]);
        } finally {
            wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * One stands at (x, y) on `z`: which loose things the physics is to have, the nearest `most` within `reach` m, and which it is to let go of. True when
     * either list has something in it (`loose_give`, `loose_take`)
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} reach
     * @param {number} most
     * @returns {boolean}
     */
    loose_near(x, y, z, reach, most) {
        const ret = wasm.mall_loose_near(this.__wbg_ptr, x, y, z, reach, most);
        return ret !== 0;
    }
    /**
     * @returns {Uint32Array}
     */
    static loose_open() {
        const ret = wasm.mall_loose_open();
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * of those to give, the pieces they are, the shops they are in and their matrices
     * @returns {Uint32Array}
     */
    loose_pieces() {
        const ret = wasm.mall_loose_pieces(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Float32Array}
     */
    loose_places() {
        const ret = wasm.mall_loose_places(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Uint32Array}
     */
    loose_shops() {
        const ret = wasm.mall_loose_shops(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * each loose piece: its number, what it is made of (`loose_made_of`), its form, 1 when it never breaks, its weight, its pieces' colour
     * @returns {Float32Array}
     */
    static loose_table() {
        const ret = wasm.mall_loose_table();
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Uint32Array}
     */
    loose_take() {
        const ret = wasm.mall_loose_take(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * what the physics said of them after a step (own.rs, 18 numbers each); how many copies are to be written again, at `loose_edits`
     * @param {Float32Array} told
     * @returns {number}
     */
    loose_told(told) {
        const ptr0 = passArrayF32ToWasm0(told, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.mall_loose_told(this.__wbg_ptr, ptr0, len0);
        return ret >>> 0;
    }
    /**
     * @param {number} k
     * @returns {Float32Array}
     */
    lot(k) {
        const ret = wasm.mall_lot(this.__wbg_ptr, k);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * how many lots the last shop fitted has, and one's middle and reach
     * @returns {number}
     */
    lots() {
        const ret = wasm.mall_lots(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the kind each unit is fitted as (255: none), before the places are asked for: a shop with a mirror gets one of its own
     * @param {Uint8Array} kinds
     */
    mirrors(kinds) {
        const ptr0 = passArray8ToWasm0(kinds, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.mall_mirrors(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * @returns {Float32Array}
     */
    near_bottles() {
        const ret = wasm.mall_near_bottles(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the drinks laid for an eye there (three's axes: stock.rs `Near::lay`); how many bottles
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} reach
     * @param {number} most
     * @param {number} two
     * @returns {number}
     */
    near_drinks(x, y, z, reach, most, two) {
        const ret = wasm.mall_near_drinks(this.__wbg_ptr, x, y, z, reach, most, two);
        return ret >>> 0;
    }
    /**
     * @param {number} kind
     * @returns {Uint8Array}
     */
    near_looks(kind) {
        const ret = wasm.mall_near_looks(this.__wbg_ptr, kind);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * @param {number} kind
     * @returns {Float32Array}
     */
    near_places(kind) {
        const ret = wasm.mall_near_places(this.__wbg_ptr, kind);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {Float32Array} court
     * @param {Float32Array} hall
     * @param {Float32Array} ways
     * @param {Float32Array} court_ring
     * @param {Float32Array} hall_ring
     * @param {Float32Array} hall_top
     * @param {Float32Array} tops
     * @param {Float32Array} walls
     * @param {Float32Array} gates
     * @param {Float32Array} lamps
     */
    constructor(court, hall, ways, court_ring, hall_ring, hall_top, tops, walls, gates, lamps) {
        const ptr0 = passArrayF32ToWasm0(court, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(hall, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF32ToWasm0(ways, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArrayF32ToWasm0(court_ring, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ptr4 = passArrayF32ToWasm0(hall_ring, wasm.__wbindgen_malloc);
        const len4 = WASM_VECTOR_LEN;
        const ptr5 = passArrayF32ToWasm0(hall_top, wasm.__wbindgen_malloc);
        const len5 = WASM_VECTOR_LEN;
        const ptr6 = passArrayF32ToWasm0(tops, wasm.__wbindgen_malloc);
        const len6 = WASM_VECTOR_LEN;
        const ptr7 = passArrayF32ToWasm0(walls, wasm.__wbindgen_malloc);
        const len7 = WASM_VECTOR_LEN;
        const ptr8 = passArrayF32ToWasm0(gates, wasm.__wbindgen_malloc);
        const len8 = WASM_VECTOR_LEN;
        const ptr9 = passArrayF32ToWasm0(lamps, wasm.__wbindgen_malloc);
        const len9 = WASM_VECTOR_LEN;
        const ret = wasm.mall_new(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, ptr5, len5, ptr6, len6, ptr7, len7, ptr8, len8, ptr9, len9);
        this.__wbg_ptr = ret;
        MallFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @param {boolean} glass
     * @returns {Int8Array}
     */
    normals(glass) {
        const ret = wasm.mall_normals(this.__wbg_ptr, glass);
        var v1 = getArrayI8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * how much of the sun may come to a place (src/mall/place.ts mallOpen, with the city's shadows): all under the open court, none 14 m in from it, and by the ways out
     * @param {number} x
     * @param {number} y
     * @returns {number}
     */
    open_at(x, y) {
        const ret = wasm.mall_open_at(this.__wbg_ptr, x, y);
        return ret;
    }
    /**
     * that, over a square of the plan from (`x`, `y`), `side` m, as `n` bytes a side
     * @param {number} n
     * @param {number} x
     * @param {number} y
     * @param {number} side
     * @returns {Uint8Array}
     */
    open_field(n, x, y, side) {
        const ret = wasm.mall_open_field(this.__wbg_ptr, n, x, y, side);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * which parts of that building are looked into (a bit each), before `sight`
     * @param {number} on
     */
    open_parts(on) {
        wasm.mall_open_parts(this.__wbg_ptr, on);
    }
    /**
     * @returns {Uint8Array}
     */
    pane_colours() {
        const ret = wasm.mall_pane_colours(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * @returns {Uint32Array}
     */
    pane_index() {
        const ret = wasm.mall_pane_index(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Int8Array}
     */
    pane_normals() {
        const ret = wasm.mall_pane_normals(this.__wbg_ptr);
        var v1 = getArrayI8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * the glass of its cases, as the room
     * @returns {Float32Array}
     */
    pane_positions() {
        const ret = wasm.mall_pane_positions(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * which part a place is in: 0 the ground floor, 1 the gallery or the stair, 2 the lobby, 3 burgers, 4 on: a hall
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @returns {number}
     */
    part_at(x, y, z) {
        const ret = wasm.mall_part_at(this.__wbg_ptr, x, y, z);
        return ret;
    }
    /**
     * and where what lies past the building is, the sky with it: over the court only above its walls' heads, which hide all behind them from the floor within
     * @param {Float32Array} m
     * @param {number} ex
     * @param {number} ey
     * @param {number} which
     * @returns {Float32Array}
     */
    past_in_view(m, ex, ey, which) {
        const ptr0 = passArrayF32ToWasm0(m, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.mall_past_in_view(this.__wbg_ptr, ptr0, len0, ex, ey, which);
        var v2 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v2;
    }
    /**
     * how full each lot is drawn from a place: 2 full, 1 plain, 0 not (its shop's picture stands in). The nearest `full` within `near` metres (half that in a
     * supermarket, whose lots are many), the rest while their shop is within `mid`. A lot keeps its level until 1.5 m past where it changed. True when any changed
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} near
     * @param {number} mid
     * @param {number} full
     * @returns {boolean}
     */
    pick(x, y, z, near, mid, full) {
        const ret = wasm.mall_pick(this.__wbg_ptr, x, y, z, near, mid, full);
        return ret !== 0;
    }
    /**
     * @param {boolean} glass
     * @returns {Float32Array}
     */
    positions(glass) {
        const ret = wasm.mall_positions(this.__wbg_ptr, glass);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * every rack as a box: its middle, half its size, how it is turned (three's axes)
     * @returns {Float32Array}
     */
    rack_blocks() {
        const ret = wasm.mall_rack_blocks(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {number} kind
     * @returns {Uint8Array}
     */
    rack_colours(kind) {
        const ret = wasm.mall_rack_colours(this.__wbg_ptr, kind);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * how many racks stand in the mall; for the light's bake each one's design, place and shop's colour
     * @returns {number}
     */
    rack_count() {
        const ret = wasm.mall_rack_count(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} key
     * @returns {number}
     */
    rack_design(key) {
        const ret = wasm.mall_rack_design(this.__wbg_ptr, key);
        return ret >>> 0;
    }
    /**
     * each design's key, and how wide, deep and high it is
     * @returns {Float32Array}
     */
    rack_designs() {
        const ret = wasm.mall_rack_designs(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * what a design stands in; `of` the goods on it: the piece, then where the next piece's begin
     * @param {number} design
     * @returns {Piece}
     */
    rack_frame(design) {
        const ret = wasm.mall_rack_frame(this.__wbg_ptr, design);
        return Piece.__wrap(ret);
    }
    /**
     * @param {number} design
     * @param {number} kind
     * @returns {Float32Array}
     */
    rack_goods(design, kind) {
        const ret = wasm.mall_rack_goods(this.__wbg_ptr, design, kind);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {number} design
     * @param {number} kind
     * @returns {Uint8Array}
     */
    rack_goods_looks(design, kind) {
        const ret = wasm.mall_rack_goods_looks(this.__wbg_ptr, design, kind);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * every design there can be, whether a shop has it or not, in one order: what tools/mall/racks.mjs takes pictures of
     * @returns {Uint32Array}
     */
    static rack_keys() {
        const ret = wasm.mall_rack_keys();
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the most that can be near at once within `reach` m of an eye anywhere: racks, then rows of goods of each kind
     * @param {number} reach
     * @returns {Uint32Array}
     */
    rack_most(reach) {
        const ret = wasm.mall_rack_most(this.__wbg_ptr, reach);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * how many near the eye now
     * @returns {number}
     */
    rack_near() {
        const ret = wasm.mall_rack_near(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} i
     * @returns {Float32Array}
     */
    rack_place(i) {
        const ret = wasm.mall_rack_place(this.__wbg_ptr, i);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the racks of a kind in view, near or far, or (kind -1) all whose goods are pictures: places, and each one's colour with its design after it
     * @param {number} kind
     * @returns {Float32Array}
     */
    rack_places(kind) {
        const ret = wasm.mall_rack_places(this.__wbg_ptr, kind);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * after `racks_pick`: the near racks' rows of a kind (0 to 4: stock.rs ROW on)
     * @param {number} kind
     * @returns {Float32Array}
     */
    rack_rows(kind) {
        const ret = wasm.mall_rack_rows(this.__wbg_ptr, kind);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {number} kind
     * @returns {Uint8Array}
     */
    rack_rows_looks(kind) {
        const ret = wasm.mall_rack_rows_looks(this.__wbg_ptr, kind);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * What each rack is drawn as for an eye there (map axes, `z` its feet) looking along (`dx`, `dy`), `cos` of half as wide as it sees and some more (-1: all
     * round): itself within `near` m (0.5 m more once it is), else its picture, nothing where its shop is a picture itself; `near` below nothing: every one its picture. True when anything changed
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} dx
     * @param {number} dy
     * @param {number} cos
     * @param {number} near
     * @returns {boolean}
     */
    racks_pick(x, y, z, dx, dy, cos, near) {
        const ret = wasm.mall_racks_pick(this.__wbg_ptr, x, y, z, dx, dy, cos, near);
        return ret !== 0;
    }
    /**
     * the last shop is upstairs (its floor at the gallery's level): said before `build`
     */
    raise() {
        wasm.mall_raise(this.__wbg_ptr);
    }
    /**
     * how high the ceiling is over the mall's own ground (0.1 m a step, 0: open air) on a grid of cells `step` wide from (x0, y0): what the rain stops at (src/render/rain.ts)
     * @param {number} x0
     * @param {number} y0
     * @param {number} step
     * @param {number} w
     * @param {number} h
     * @returns {Uint8Array}
     */
    roof_map(x0, y0, step, w, h) {
        const ret = wasm.mall_roof_map(this.__wbg_ptr, x0, y0, step, w, h);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * a roof is over a place in the mall (the court has none)
     * @param {number} x
     * @param {number} y
     * @returns {boolean}
     */
    roofed(x, y) {
        const ret = wasm.mall_roofed(this.__wbg_ptr, x, y);
        return ret !== 0;
    }
    /**
     * @returns {Uint8Array}
     */
    room_colours() {
        const ret = wasm.mall_room_colours(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * @returns {Uint32Array}
     */
    room_index() {
        const ret = wasm.mall_room_index(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Int8Array}
     */
    room_normals() {
        const ret = wasm.mall_room_normals(this.__wbg_ptr);
        var v1 = getArrayI8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * @returns {Float32Array}
     */
    room_positions() {
        const ret = wasm.mall_room_positions(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the shops, the court, and the kiosks that have anything in them
     * @returns {number}
     */
    rooms() {
        const ret = wasm.mall_rooms(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * a hall's screen: its middle (three's axes), the way it faces, how wide, how tall
     * @param {number} k
     * @returns {Float32Array}
     */
    screen(k) {
        const ret = wasm.mall_screen(this.__wbg_ptr, k);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Piece}
     */
    static seat() {
        const ret = wasm.mall_seat();
        return Piece.__wrap(ret);
    }
    /**
     * a seat in reach in a hall: where one sits (east, north, the seat's level)
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @returns {Float32Array}
     */
    seat_near(x, y, z) {
        const ret = wasm.mall_seat_near(this.__wbg_ptr, x, y, z);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {number} k
     * @returns {Float32Array}
     */
    seats(k) {
        const ret = wasm.mall_seats(this.__wbg_ptr, k);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * what of the open air can be seen from an eye there: 1 the sky, over the court, and a bit each from 2 on for the ways out the ground outside is seen through.
     * (From the upper floor any of it is all of it)
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @returns {number}
     */
    sees(x, y, z) {
        const ret = wasm.mall_sees(this.__wbg_ptr, x, y, z);
        return ret >>> 0;
    }
    /**
     * can the open air be seen from an eye there: through one of the ways out, or over the court
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @returns {boolean}
     */
    sees_out(x, y, z) {
        const ret = wasm.mall_sees_out(this.__wbg_ptr, x, y, z);
        return ret !== 0;
    }
    /**
     * the mall's walls as they stand empty, for what is thrown (`collide_walls` has the fittings too, as high as one's chest)
     * @returns {Float32Array}
     */
    shell_walls() {
        const ret = wasm.mall_shell_walls(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * four bytes a metre: the ground floor's two places (255: none), and the upper floor's two
     * @returns {Uint8Array}
     */
    shine_map() {
        const ret = wasm.mall_shine_map(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * east, north, up of each place: the walkways', the shops with mirrors', then the upper floor's
     * @returns {Float32Array}
     */
    shine_places() {
        const ret = wasm.mall_shine_places(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the shop a place at a level is in, or -1
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @returns {number}
     */
    shop_at(x, y, z) {
        const ret = wasm.mall_shop_at(this.__wbg_ptr, x, y, z);
        return ret;
    }
    /**
     * @param {number} i
     * @returns {Float32Array}
     */
    shop_lamps(i) {
        const ret = wasm.mall_shop_lamps(this.__wbg_ptr, i);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * deep in a hall with its door shut: nothing of the mall outside can be seen from there (the hall whose door faces the arch: the shell still can)
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @returns {number}
     */
    shut_in(x, y, z) {
        const ret = wasm.mall_shut_in(this.__wbg_ptr, x, y, z);
        return ret;
    }
    /**
     * a shop's shutters, down: steel slats from the head of its front to the floor, a bar along the foot; empty where it has none
     * @param {number} i
     * @returns {Piece}
     */
    shutter(i) {
        const ret = wasm.mall_shutter(this.__wbg_ptr, i);
        return Piece.__wrap(ret);
    }
    /**
     * what the shutters bar, for the game's physics (its records, `at` the mall's anchor in the city and its datum); `down`: 1 for each shop whose shutter is down
     * @param {number} ax
     * @param {number} ay
     * @param {number} az
     * @param {Uint8Array} down
     * @returns {Float32Array}
     */
    shutter_solids(ax, ay, az, down) {
        const ptr0 = passArray8ToWasm0(down, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.mall_shutter_solids(this.__wbg_ptr, ax, ay, az, ptr0, len0);
        var v2 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v2;
    }
    /**
     * Looks round from an eye there (`z` its feet) that looks along (`dx`, `dy`, `dz` up), its picture `tw` and `th` to either side of its middle a metre off (`tw` nothing: all round).
     * True when `sights` came out another
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} dx
     * @param {number} dy
     * @param {number} dz
     * @param {number} tw
     * @param {number} th
     * @returns {boolean}
     */
    sight(x, y, z, dx, dy, dz, tw, th) {
        const ret = wasm.mall_sight(this.__wbg_ptr, x, y, z, dx, dy, dz, tw, th);
        return ret !== 0;
    }
    /**
     * 1 where it is in sight: each lot (as `levels`), each shop's room (`rooms`), each shop's front and each gate (as `fronts_near`), each door's leaf (as `leaves_near`)
     * @returns {Uint8Array}
     */
    sights() {
        const ret = wasm.mall_sights(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * once the shops are fitted: where each going sound comes from. `kinds`: each shop's (fitout.ts KINDS), 0 where it has none. How many places
     * @param {Uint8Array} kinds
     * @returns {number}
     */
    sound_places(kinds) {
        const ptr0 = passArray8ToWasm0(kinds, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.mall_sound_places(this.__wbg_ptr, ptr0, len0);
        return ret >>> 0;
    }
    /**
     * a walker of half a width `r` from one place (east, north, the level they stand at) by a step, kept off the walls of the storey they are on: where they
     * are, their level, the shop they are in (-1: none)
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} dx
     * @param {number} dy
     * @param {number} r
     * @returns {Float32Array}
     */
    step(x, y, z, dx, dy, r) {
        const ret = wasm.mall_step(this.__wbg_ptr, x, y, z, dx, dy, r);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * what the shops sell (`stock::Stock::new`), before any is fitted
     * @param {Float32Array} items
     * @param {Float32Array} mesh
     */
    stock(items, mesh) {
        const ptr0 = passArrayF32ToWasm0(items, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(mesh, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        wasm.mall_stock(this.__wbg_ptr, ptr0, len0, ptr1, len1);
    }
    /**
     * where in the picture the sun can fall on anything (src/mall/place.ts mallOpen): under the open court and as far round it as it comes in, by the gates, and outside
     * @param {Float32Array} m
     * @param {number} ex
     * @param {number} ey
     * @param {number} which
     * @returns {Float32Array}
     */
    sun_in_view(m, ex, ey, which) {
        const ptr0 = passArrayF32ToWasm0(m, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.mall_sun_in_view(this.__wbg_ptr, ptr0, len0, ex, ey, which);
        var v2 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v2;
    }
    /**
     * the till one could pay at from there: the shop's number (one past the last: the court's; then the kiosks), or -1
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @returns {number}
     */
    till_near(x, y, z) {
        const ret = wasm.mall_till_near(this.__wbg_ptr, x, y, z);
        return ret;
    }
    /**
     * @returns {Float32Array}
     */
    tills() {
        const ret = wasm.mall_tills(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * 1 for each box (its two corners on the plan, then its top) of the city that stays under the roofs seen from an eye in the mall that sees the open air by the court alone: it looks out over the
     * head of the court's far wall. The eye may be half a metre off
     * @param {number} ex
     * @param {number} ey
     * @param {number} ez
     * @param {Float32Array} boxes
     * @returns {Uint8Array}
     */
    under_roofs(ex, ey, ez, boxes) {
        const ptr0 = passArrayF32ToWasm0(boxes, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.mall_under_roofs(this.__wbg_ptr, ex, ey, ez, ptr0, len0);
        var v2 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v2;
    }
    /**
     * a shop: its ring anticlockwise, what each edge is (0 a wall, 2 its front, 3 its back on a passage), the edge its door is in (-1: none), its floor's
     * triangles; its wall, its floor and its own colour (0xrrggbb), its floor's finish; its lettering's
     * two colours and its front (`front::Look`)
     * @param {Float32Array} ring
     * @param {Uint8Array} kinds
     * @param {number} door
     * @param {Float32Array} tris
     * @param {number} wall
     * @param {number} floor
     * @param {number} floor_f
     * @param {number} accent
     * @param {number} ink
     * @param {number} second
     * @param {Uint8Array} look
     */
    unit(ring, kinds, door, tris, wall, floor, floor_f, accent, ink, second, look) {
        const ptr0 = passArrayF32ToWasm0(ring, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray8ToWasm0(kinds, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF32ToWasm0(tris, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArray8ToWasm0(look, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        wasm.mall_unit(this.__wbg_ptr, ptr0, len0, ptr1, len1, door, ptr2, len2, wall, floor, floor_f, accent, ink, second, ptr3, len3);
    }
    /**
     * the ground floor's shop a place is in, or -1
     * @param {number} x
     * @param {number} y
     * @returns {number}
     */
    unit_at(x, y) {
        const ret = wasm.mall_unit_at(this.__wbg_ptr, x, y);
        return ret;
    }
    /**
     * @param {number} i
     * @returns {number}
     */
    unit_level(i) {
        const ret = wasm.mall_unit_level(this.__wbg_ptr, i);
        return ret;
    }
    /**
     * @returns {Float32Array}
     */
    upper_boards() {
        const ret = wasm.mall_upper_boards(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * lamps: east, north, up, which (0 under the gallery, 1 the lobby's, 2 a hall's wall)
     * @returns {Float32Array}
     */
    upper_lamps() {
        const ret = wasm.mall_upper_lamps(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * upstairs' parts: 1 the lobby, 2 on the halls (0 is in the shell)
     * @returns {number}
     */
    upper_parts() {
        const ret = wasm.mall_upper_parts(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} i
     * @param {boolean} glass
     * @returns {Piece}
     */
    upper_piece(i, glass) {
        const ret = wasm.mall_upper_piece(this.__wbg_ptr, i, glass);
        return Piece.__wrap(ret);
    }
    /**
     * which upstairs parts can be seen from an eye there (bit 0 the lobby, then a bit a hall): from the hall the lobby through its arch; a hall from itself, or by its door
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @returns {number}
     */
    upper_seen(x, y, z) {
        const ret = wasm.mall_upper_seen(this.__wbg_ptr, x, y, z);
        return ret >>> 0;
    }
    /**
     * a door opened or shut by hand: both its leaves, away from who does it, and left as they are put a good while
     * @param {number} i
     * @param {number} x
     * @param {number} y
     */
    use_door(i, x, y) {
        wasm.mall_use_door(this.__wbg_ptr, i, x, y);
    }
    /**
     * where in the picture those ways out are (`which`: of `sees`): left, foot, right, head, each from 0 to 1; the whole of it standing by one (`e`: the eye); empty
     * where none is. `m`: from the mall's axes to the picture's, three's sixteen numbers
     * @param {Float32Array} m
     * @param {number} ex
     * @param {number} ey
     * @param {number} which
     * @returns {Float32Array}
     */
    ways_in_view(m, ex, ey, which) {
        const ptr0 = passArrayF32ToWasm0(m, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.mall_ways_in_view(this.__wbg_ptr, ptr0, len0, ex, ey, which);
        var v2 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v2;
    }
}
if (Symbol.dispose) Mall.prototype[Symbol.dispose] = Mall.prototype.free;

export class Panes {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        PanesFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_panes_free(ptr, 0);
    }
    /**
     * @returns {number}
     */
    across() {
        const ret = wasm.panes_across(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * each picture's place on the sheet: left, foot, width, height, the first of its three
     * @returns {Uint32Array}
     */
    cells() {
        const ret = wasm.panes_cells(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Float32Array}
     */
    depths() {
        const ret = wasm.panes_depths(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {number}
     */
    down() {
        const ret = wasm.panes_down(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * `fronts`: seven numbers each: its ends as seen from outside, left to right (east, north), the floor and the head of its opening, and how deep the shop is behind it
     * @param {Float32Array} fronts
     */
    constructor(fronts) {
        const ptr0 = passArrayF32ToWasm0(fronts, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.panes_new(ptr0, len0);
        this.__wbg_ptr = ret;
        PanesFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @returns {Float32Array}
     */
    pictures() {
        const ret = wasm.panes_pictures(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * a corner's place on its front (m from its middle), its picture's middle and half its size on the sheet, and its front's direction and half its size
     * @returns {Float32Array}
     */
    places() {
        const ret = wasm.panes_places(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Float32Array}
     */
    positions() {
        const ret = wasm.panes_positions(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the triangles of those that are shown (1), into the page's own list; how many numbers of it are set
     * @param {Uint8Array} on
     * @param {Uint16Array} into
     * @returns {number}
     */
    shown(on, into) {
        const ptr0 = passArray8ToWasm0(on, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        var ptr1 = passArray16ToWasm0(into, wasm.__wbindgen_malloc);
        var len1 = WASM_VECTOR_LEN;
        const ret = wasm.panes_shown(this.__wbg_ptr, ptr0, len0, ptr1, len1, into);
        return ret >>> 0;
    }
    /**
     * @returns {Float32Array}
     */
    sizes() {
        const ret = wasm.panes_sizes(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
}
if (Symbol.dispose) Panes.prototype[Symbol.dispose] = Panes.prototype.free;

/**
 * a piece's mesh, near or far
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
     * how many are made here; the pack's own meshes come after them
     * @returns {number}
     */
    static count() {
        const ret = wasm.piece_count();
        return ret >>> 0;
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
     * @param {number} k
     * @param {boolean} far
     */
    constructor(k, far) {
        const ret = wasm.piece_new(k, far);
        this.__wbg_ptr = ret;
        PieceFinalization.register(this, this.__wbg_ptr, this);
        return this;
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

/**
 * a metre of clipped hedge's leaves: sprays from the trees' own pictures (public/mall/green.webp, tools/mall/green.py) laid over its skin, `share` of them, each larger the fewer there are.
 * Nine numbers a corner, three's axes: place, the way it is lit (the plant's own, not the card's), its spot on the picture, how much light reaches it
 * @param {number} share
 * @returns {Float32Array}
 */
export function hedge(share) {
    const ret = wasm.hedge(share);
    var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v1;
}

/**
 * a square of cells, `n` a side, that joins on itself: each one's own value and those of the next along, the next up and the one past both, so one read draws the noise between them
 * @param {number} n
 * @returns {Uint8Array}
 */
export function noise_tile(n) {
    const ret = wasm.noise_tile(n);
    var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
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
        "./accra_mall_bg.js": import0,
    };
}

const MallFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_mall_free(ptr, 1));
const PanesFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_panes_free(ptr, 1));
const PieceFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_piece_free(ptr, 1));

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
        module_or_path = new URL('accra_mall_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
