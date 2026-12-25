/* @ts-self-types="./accra_shore.d.ts" */

export class Boats {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        BoatsFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_boats_free(ptr, 0);
    }
    /**
     * all of them told again (what draws them was made again)
     */
    again() {
        wasm.boats_again(this.__wbg_ptr);
    }
    /**
     * where the first of a boat's side is along a ray, between `from` and `to` m, whether the sea is over it or not: a click on her. (The
     * place where the ray first comes near her is short of her side, and above it where she is looked down on: a hole made there stood a
     * hand higher than the click, 24 Dec 2026.) Below her waterline she curves away under the sea, and the ray of a click a hand under it
     * passes beneath her: the plank it comes nearest is the one meant. Empty: no boat is on it
     * @param {Float32Array} boats
     * @param {number} ox
     * @param {number} oy
     * @param {number} oz
     * @param {number} dx
     * @param {number} dy
     * @param {number} dz
     * @param {number} from
     * @param {number} to
     * @returns {Float64Array}
     */
    along(boats, ox, oy, oz, dx, dy, dz, from, to) {
        const ptr0 = passArrayF32ToWasm0(boats, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.boats_along(this.__wbg_ptr, ptr0, len0, ox, oy, oz, dx, dy, dz, from, to);
        var v2 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v2;
    }
    /**
     * she was put elsewhere (the editor's drag): her matrix as she stands with nothing wrong
     * @param {number} boat
     * @param {Float32Array} m
     */
    base(boat, m) {
        const ptr0 = passArrayF32ToWasm0(m, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.boats_base(this.__wbg_ptr, boat, ptr0, len0);
    }
    /**
     * what the ship's program cuts out of her side and paints round it, in fours: how many holes, whether her engine is off, her
     * scale along and across; her scale up, half her width by the engine and how that changes along her, her engine's place;
     * then three fours a hole: where along her (m), its radius, how many times as long, its seed; half her width there, her keel,
     * and how each changes along her; her sides' top and its change, the way round her, and metres a radian of that. In a hull that is
     * not round, its seed less than 0 by 1 more; how high it is, how far to her +z side, and how each changes along her; the way straight
     * out of her there (up, to her +z side), and how far in it goes
     * @param {number} boat
     * @returns {Float32Array}
     */
    cuts(boat) {
        const ret = wasm.boats_cuts(this.__wbg_ptr, boat);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * a frame of it in one call (`step`, then every one's `moved` and the near ones' `pose`): how many are near and how many stand
     * otherwise, as near + 256 x those. `riding`: by what `ride` told, else by the clock's slow swell
     * @param {number} dt
     * @param {number} t
     * @param {number} x
     * @param {number} z
     * @param {number} tide
     * @param {number} most
     * @param {boolean} riding
     * @returns {number}
     */
    frame(dt, t, x, z, tide, most, riding) {
        const ret = wasm.boats_frame(this.__wbg_ptr, dt, t, x, z, tide, most, riding);
        return ret >>> 0;
    }
    /**
     * which of `boats` (a kind and a matrix each) a place of the world is on, where along her and round her, and how far off her side it
     * is (m); empty: none is near
     * @param {Float32Array} boats
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @returns {Float64Array}
     */
    hit(boats, x, y, z) {
        const ptr0 = passArrayF32ToWasm0(boats, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.boats_hit(this.__wbg_ptr, ptr0, len0, x, y, z);
        var v2 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v2;
    }
    /**
     * how she is: her state, the water in her (m3), what more of it comes a second (m3), how full (0..1), how far down she is (m)
     * @param {number} boat
     * @returns {Float32Array}
     */
    how(boat) {
        const ret = wasm.boats_how(this.__wbg_ptr, boat);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * a kind of hull (HULL), before any boat of it
     * @param {number} kind
     * @param {Float32Array} data
     */
    hull(kind, data) {
        const ptr0 = passArrayF32ToWasm0(data, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.boats_hull(this.__wbg_ptr, kind, ptr0, len0);
    }
    /**
     * @returns {number}
     */
    jets_ptr() {
        const ret = wasm.boats_jets_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    near_ptr() {
        const ret = wasm.boats_near_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    constructor() {
        const ret = wasm.boats_new();
        this.__wbg_ptr = ret;
        BoatsFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @returns {number}
     */
    poses_ptr() {
        const ret = wasm.boats_poses_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    read() {
        const ret = wasm.boats_read(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * how the sea moves one of them: heave, pitch, roll, when, and their rates (the place worker's)
     * @param {number} boat
     * @param {Float32Array} v
     */
    ride(boat, v) {
        const ptr0 = passArrayF32ToWasm0(v, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.boats_ride(this.__wbg_ptr, boat, ptr0, len0);
    }
    /**
     * @returns {number}
     */
    rim_bytes() {
        const ret = wasm.boats_rim_bytes(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * her holes' ragged edges, from her outside to her inside, with their splinters, and the boards nailed over the plugged ones:
     * triangles in her model's frame, how many corners. In `read` all their places, then their normals, then where each lies on the
     * kit's wood; in `rim_bytes` all their colours (3), then the kit's picture (4)
     * @param {number} boat
     * @returns {number}
     */
    rims(boat) {
        const ret = wasm.boats_rims(this.__wbg_ptr, boat);
        return ret >>> 0;
    }
    /**
     * the boats there are and their holes. One already here (by her key) goes on as she is, unless how much water she starts with
     * was changed; a new one with an open hole is where she would have ended by now (`settled`), or starts from nothing
     * @param {Float32Array} rows
     * @param {Float32Array} holes
     * @param {boolean} settled
     */
    set(rows, holes, settled) {
        const ptr0 = passArrayF32ToWasm0(rows, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(holes, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        wasm.boats_set(this.__wbg_ptr, ptr0, len0, ptr1, len1, settled);
    }
    /**
     * the water in her as a sheet in her model's frame, 25 along by 7 across: x, y, z, how deep it is there and how foamy; then a tube
     * of water a pouring hole. Nothing where she is dry, or going down, when the sea's own water stands in her
     * @param {number} boat
     * @returns {number}
     */
    sheet(boat) {
        const ret = wasm.boats_sheet(this.__wbg_ptr, boat);
        return ret >>> 0;
    }
    /**
     * numbers a boat, a hole, most holes in one, numbers a place of the near and a telling of one that moved
     * @returns {Uint32Array}
     */
    static sizes() {
        const ret = wasm.boats_sizes();
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * a place on the outside of a hull of a kind that stands as `m`, `t` along her and `a` round her, and the way out of her there, in the world
     * @param {number} kind
     * @param {Float32Array} m
     * @param {number} t
     * @param {number} a
     * @returns {Float64Array}
     */
    spot(kind, m, t, a) {
        const ptr0 = passArrayF32ToWasm0(m, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.boats_spot(this.__wbg_ptr, kind, ptr0, len0, t, a);
        var v2 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v2;
    }
    /**
     * what spouts in through the near boats' holes since last asked: groups of drops for the page's splashes (their twelve numbers:
     * splash.rs), about (ox, oz)
     * @param {number} t
     * @param {number} ox
     * @param {number} oz
     * @returns {number}
     */
    spouts(t, ox, oz) {
        const ret = wasm.boats_spouts(this.__wbg_ptr, t, ox, oz);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    stands_ptr() {
        const ret = wasm.boats_stands_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * `dt` s on, for an eye at (x, z), the nearest `most` in full; gives how many of them are near (their places in `near`)
     * @param {number} dt
     * @param {number} t
     * @param {number} x
     * @param {number} z
     * @param {number} tide
     * @param {number} most
     * @returns {number}
     */
    step(dt, t, x, z, tide, most) {
        const ret = wasm.boats_step(this.__wbg_ptr, dt, t, x, z, tide, most);
        return ret >>> 0;
    }
    /**
     * she is struck: a hole of radius `r` (m) at t along her and a round her, `long` times as long. One near another joins it.
     * Gives her holes as they now are (HOLE numbers each, less whose), for the page to keep
     * @param {number} boat
     * @param {number} t
     * @param {number} a
     * @param {number} r
     * @param {number} long
     * @returns {Float32Array}
     */
    strike(boat, t, a, r, long) {
        const ret = wasm.boats_strike(this.__wbg_ptr, boat, t, a, r, long);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
}
if (Symbol.dispose) Boats.prototype[Symbol.dispose] = Boats.prototype.free;

export class Laid {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        LaidFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_laid_free(ptr, 0);
    }
    /**
     * what has gone in by `now`, on a square of `n` cells of `cell` m with its corner at (x, z): how many squares of 16 cells
     * @param {number} now
     * @param {number} x
     * @param {number} z
     * @param {number} n
     * @param {number} cell
     * @returns {number}
     */
    lay(now, x, z, n, cell) {
        const ret = wasm.laid_lay(this.__wbg_ptr, now, x, z, n, cell);
        return ret >>> 0;
    }
    /**
     * `most`: squares written in one frame
     * @param {number} most
     */
    constructor(most) {
        const ret = wasm.laid_new(most);
        this.__wbg_ptr = ret;
        LaidFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * the rings of a sheet, about (ox, oz), their times less `epoch`
     * @param {Float32Array} a
     * @param {number} ox
     * @param {number} oz
     * @param {number} epoch
     */
    put(a, ox, oz, epoch) {
        const ptr0 = passArrayF32ToWasm0(a, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.laid_put(this.__wbg_ptr, ptr0, len0, ox, oz, epoch);
    }
    /**
     * @returns {number}
     */
    read() {
        const ret = wasm.laid_read(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    waiting() {
        const ret = wasm.laid_waiting(this.__wbg_ptr);
        return ret >>> 0;
    }
}
if (Symbol.dispose) Laid.prototype[Symbol.dispose] = Laid.prototype.free;

export class Plunge {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        PlungeFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_plunge_free(ptr, 0);
    }
    /**
     * @returns {number}
     */
    begun() {
        const ret = wasm.plunge_begun(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    begun_ptr() {
        const ret = wasm.plunge_begun_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    bodies_ptr() {
        const ret = wasm.plunge_bodies_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    clear() {
        wasm.plunge_clear(this.__wbg_ptr);
    }
    /**
     * one drop let go somewhere else (a boat's gunwale, a car's sill in the rain): its radius, and what is under it: water (`wet`) or not
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} r
     * @param {number} level
     * @param {boolean} wet
     */
    drip(x, y, z, r, level, wet) {
        wasm.plunge_drip(this.__wbg_ptr, x, y, z, r, level, wet);
    }
    /**
     * @returns {number}
     */
    drops() {
        const ret = wasm.plunge_drops(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    drops_ptr() {
        const ret = wasm.plunge_drops_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * what went in this step (HIT), and the rings begun in it (x, y, z, how high, how wide, foam)
     * @returns {number}
     */
    hits() {
        const ret = wasm.plunge_hits(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    hits_ptr() {
        const ret = wasm.plunge_hits_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * a thing let go at (x, y, z), its middle, already falling at `speed`; one of that id goes on from there. `r` half its width, `tall`
     * half its height, `flat` 0 (round underneath) to 1, `dense` its weight against water's, `leak` how much of that it takes on a second
     * @param {number} id
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} yaw
     * @param {number} speed
     * @param {number} r
     * @param {number} tall
     * @param {number} flat
     * @param {number} mass
     * @param {number} dense
     * @param {number} leak
     */
    let_go(id, x, y, z, yaw, speed, r, tall, flat, mass, dense, leak) {
        wasm.plunge_let_go(this.__wbg_ptr, id, x, y, z, yaw, speed, r, tall, flat, mass, dense, leak);
    }
    /**
     * @returns {number}
     */
    many() {
        const ret = wasm.plunge_many(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * `most`: drops in the air at once; `side`: cells a side of the water that moves round a thing (0: none does)
     * @param {number} most
     * @param {number} side
     */
    constructor(most, side) {
        const ret = wasm.plunge_new(most, side);
        this.__wbg_ptr = ret;
        PlungeFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @param {number} k
     * @returns {number}
     */
    pool_ptr(k) {
        const ret = wasm.plunge_pool_ptr(this.__wbg_ptr, k);
        return ret >>> 0;
    }
    /**
     * how high the sea stands at the `k`th's middle, and how it leans there: its rise a metre east and a metre south
     * @param {number} k
     * @param {number} level
     * @param {number} east
     * @param {number} south
     */
    pool_sea(k, level, east, south) {
        wasm.plunge_pool_sea(this.__wbg_ptr, k, level, east, south);
    }
    /**
     * @returns {number}
     */
    pool_side() {
        const ret = wasm.plunge_pool_side(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the waters that move: how many there may be, what is told of each (POOL floats), and the `k`th cell by cell: its height, how it leans across and along, its foam (half floats)
     * @returns {number}
     */
    pools() {
        const ret = wasm.plunge_pools(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    pools_ptr() {
        const ret = wasm.plunge_pools_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    rings() {
        const ret = wasm.plunge_rings(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    rings_ptr() {
        const ret = wasm.plunge_rings_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the water's level and the bed's height where the `k`th of them is
     * @param {number} k
     * @param {number} level
     * @param {number} bed
     */
    sea(k, level, bed) {
        wasm.plunge_sea(this.__wbg_ptr, k, level, bed);
    }
    /**
     * @returns {number}
     */
    sheets() {
        const ret = wasm.plunge_sheets(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    sheets_ptr() {
        const ret = wasm.plunge_sheets_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * numbers a drop, a sheet, a ring, a thing, a hit; most sheets, most rings; numbers a moving water
     * @returns {Uint32Array}
     */
    static sizes() {
        const ret = wasm.plunge_sizes();
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {number} id
     * @returns {number}
     */
    state(id) {
        const ret = wasm.plunge_state(this.__wbg_ptr, id);
        return ret;
    }
    /**
     * `dt` s on; whether there is anything to draw
     * @param {number} dt
     * @returns {boolean}
     */
    step(dt) {
        const ret = wasm.plunge_step(this.__wbg_ptr, dt);
        return ret !== 0;
    }
    /**
     * @param {number} id
     */
    take(id) {
        wasm.plunge_take(this.__wbg_ptr, id);
    }
    /**
     * where water runs off it: places on its lowest edges, in its own frame about its middle (none told: round its underside)
     * @param {number} id
     * @param {Float32Array} at
     */
    tips(id, at) {
        const ptr0 = passArrayF32ToWasm0(at, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.plunge_tips(this.__wbg_ptr, id, ptr0, len0);
    }
    /**
     * lifted out of the water from where it lies, or, held over it, let go again
     * @param {number} id
     */
    turn(id) {
        wasm.plunge_turn(this.__wbg_ptr, id);
    }
}
if (Symbol.dispose) Plunge.prototype[Symbol.dispose] = Plunge.prototype.free;

export class Runs {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        RunsFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_runs_free(ptr, 0);
    }
    /**
     * @returns {number}
     */
    line() {
        const ret = wasm.runs_line(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the places' map, ROWS x WIDE texels of four half floats, and its line's six 64-bit floats (`Along`), as of the last step
     * @returns {number}
     */
    map() {
        const ret = wasm.runs_map(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * `n`: the floats of the block's header and columns
     * @param {number} n
     */
    constructor(n) {
        const ret = wasm.runs_new(n);
        this.__wbg_ptr = ret;
        RunsFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * nine 64-bit floats: the edge now and the furthest it was lately (m up the beach), the last waves' places, how wet
     * the sand is at each, how far up the waves have planed it
     * @returns {number}
     */
    out() {
        const ret = wasm.runs_out(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * where the block's header and columns are written
     * @returns {number}
     */
    room() {
        const ret = wasm.runs_room(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the block in the room, seen from (x, z): whether its water comes within `reach` m (the numbers are told either way:
     * the beach is seen from further off than its window is drawn)
     * @param {number} x
     * @param {number} z
     * @param {number} reach
     * @returns {boolean}
     */
    step(x, z, reach) {
        const ret = wasm.runs_step(this.__wbg_ptr, x, z, reach);
        return ret !== 0;
    }
}
if (Symbol.dispose) Runs.prototype[Symbol.dispose] = Runs.prototype.free;

/**
 * A wash where no sea runs (the shore's playground on the presets that have none yet, and the tests): a wave every 8.5 s
 * up the sand and back, each its own height, along the columns given (x, z of the waterline and the way up the beach)
 */
export class StandIn {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        StandInFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_standin_free(ptr, 0);
    }
    /**
     * @returns {number}
     */
    block() {
        const ret = wasm.standin_block(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    len() {
        const ret = wasm.standin_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {Float32Array} cols
     */
    constructor(cols) {
        const ptr0 = passArrayF32ToWasm0(cols, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.standin_new(ptr0, len0);
        this.__wbg_ptr = ret;
        StandInFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * the water at `t` s, a metre between two columns
     * @param {number} t
     */
    step(t) {
        wasm.standin_step(this.__wbg_ptr, t);
    }
}
if (Symbol.dispose) StandIn.prototype[Symbol.dispose] = StandIn.prototype.free;

export class Touches {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        TouchesFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_touches_free(ptr, 0);
    }
    /**
     * how deep the water is over a square from (x0, z0), `n` x `n` places `cell` m apart, as last told (0: none there)
     * @param {number} x0
     * @param {number} z0
     * @param {number} cell
     * @param {number} n
     * @returns {Float32Array}
     */
    deeps(x0, z0, cell, n) {
        const ret = wasm.touches_deeps(this.__wbg_ptr, x0, z0, cell, n);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * something of `mass` kg and `wide` m going in at `speed` m/s at a world place, `now`; false where there is no water
     * @param {number} x
     * @param {number} z
     * @param {number} mass
     * @param {number} speed
     * @param {number} wide
     * @param {number} now
     * @returns {boolean}
     */
    dropped(x, z, mass, speed, wide, now) {
        const ret = wasm.touches_dropped(this.__wbg_ptr, x, z, mass, speed, wide, now);
        return ret !== 0;
    }
    /**
     * all prints forgotten ("Clear prints")
     */
    forget() {
        wasm.touches_forget(this.__wbg_ptr);
    }
    /**
     * the prints made in play inside an outline (x, z world m) forgotten
     * @param {Float32Array} ring
     */
    forget_in(ring) {
        const ptr0 = passArrayF32ToWasm0(ring, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.touches_forget_in(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * the prints made since they were last asked for, `INST` floats each about the ring's origin (`origin`): how many
     * @returns {number}
     */
    fresh() {
        const ret = wasm.touches_fresh(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the last `most` records are kept (a power of two)
     * @param {number} most
     */
    constructor(most) {
        const ret = wasm.touches_new(most);
        this.__wbg_ptr = ret;
        TouchesFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * the ring's origin (world m, x and z)
     * @returns {Float64Array}
     */
    origin() {
        const ret = wasm.touches_origin(this.__wbg_ptr);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * how many prints so far
     * @returns {number}
     */
    printed() {
        const ret = wasm.touches_printed(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * prints are kept from now on: the last `most` (a power of two), each `life` seconds; the pictures' squares (two a picture) and
     * the shapes (SHAPE floats each)
     * @param {number} most
     * @param {number} life
     * @param {Float32Array} squares
     * @param {Float32Array} shapes
     */
    prints(most, life, squares, shapes) {
        const ptr0 = passArrayF32ToWasm0(squares, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(shapes, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        wasm.touches_prints(this.__wbg_ptr, most, life, ptr0, len0, ptr1, len1);
    }
    /**
     * where a list of `n` records of 32 bytes, its header one of them, is to be written
     * @param {number} n
     * @returns {number}
     */
    room(n) {
        const ret = wasm.touches_room(this.__wbg_ptr, n);
        return ret >>> 0;
    }
    /**
     * where the sea block's `n` floats are to be written
     * @param {number} n
     * @returns {number}
     */
    sea_room(n) {
        const ret = wasm.touches_sea_room(this.__wbg_ptr, n);
        return ret >>> 0;
    }
    /**
     * where the last answer lies
     * @returns {number}
     */
    sheet() {
        const ret = wasm.touches_sheet(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the records from number `from` on (those still kept), after a header as the writers' (origin, how many)
     * @param {number} from
     * @returns {Uint32Array}
     */
    since(from) {
        const ret = wasm.touches_since(this.__wbg_ptr, from);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the Splash points: x, y, z (world m), how high (m), how often (s), 1 tied to the surf; six floats each
     * @param {Float64Array} p
     * @param {number} now
     */
    splash_points(p, now) {
        const ptr0 = passArrayF64ToWasm0(p, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.touches_splash_points(this.__wbg_ptr, ptr0, len0, now);
    }
    /**
     * @returns {number}
     */
    splash_sheet() {
        const ret = wasm.touches_splash_sheet(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * what there is to draw, put one after another in `splash_sheet`: groups of drops, crowns, rings, dark spots, clouds of sand (how many of each)
     * @returns {Uint32Array}
     */
    splashed() {
        const ret = wasm.touches_splashed(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * Quality.shoreSplash: how many groups of drops one splash may have, and whether the big ones throw a crown (0: none of this)
     * `fine`: what is dropped is drawn by the page itself (Quality.shoreDrops)
     * `stirs`: the sand stirred up under the water is told of too (Quality.shoreCloud)
     * @param {number} most
     * @param {boolean} crowns
     * @param {boolean} fine
     * @param {boolean} stirs
     */
    splashing(most, crowns, fine, stirs) {
        wasm.touches_splashing(this.__wbg_ptr, most, crowns, fine, stirs);
    }
    /**
     * the points whose time has come (`near` m about (x, z)); the surf's go as the wash turns to run up, at least `every` apart
     * @param {number} x
     * @param {number} z
     * @param {number} near
     * @param {number} now
     */
    spout(x, z, near, now) {
        wasm.touches_spout(this.__wbg_ptr, x, z, near, now);
    }
    /**
     * the list in `room` put in, sent at `now` (s, this worker's clock); how many
     * @param {number} now
     * @returns {number}
     */
    take(now) {
        const ret = wasm.touches_take(this.__wbg_ptr, now);
        return ret >>> 0;
    }
    /**
     * how many of the last answer (`within`) were the tracks', at its front
     * @returns {number}
     */
    theirs() {
        const ret = wasm.touches_theirs(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * how many so far, how many the writers had no room for, then how many of each kind (0 to 7) from each writer (0 to 3)
     * @returns {Uint32Array}
     */
    told() {
        const ret = wasm.touches_told(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the tracks laid by hand: their lines (x, z, the ground's height; one after another), where each begins and the
     * end, and eight floats each (`lay`). They stay as they are until the wash takes them
     * @param {Float32Array} pts
     * @param {Uint32Array} start
     * @param {Float32Array} sets
     * @returns {number}
     */
    tracks(pts, start, sets) {
        const ptr0 = passArrayF32ToWasm0(pts, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(start, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF32ToWasm0(sets, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ret = wasm.touches_tracks(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2);
        return ret >>> 0;
    }
    /**
     * The block in the room is the water at `now` (this worker's clock): what it runs over goes. How many prints went, or
     * went by half
     * @param {number} now
     * @returns {number}
     */
    washed(now) {
        const ret = wasm.touches_washed(this.__wbg_ptr, now);
        return ret >>> 0;
    }
    /**
     * the water at a world place as last told: depth (m; 0 none), speed, its surface's height
     * @param {number} x
     * @param {number} z
     * @returns {Float32Array}
     */
    water(x, z) {
        const ret = wasm.touches_water(this.__wbg_ptr, x, z);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * The prints that reach into the strips of ground given (x0, z0, x1, z1 each, metres about (ox, oz)), oldest first,
     * as they are at `now`; about (ox, oz). Those still to be given fresh are left out: they come
     * @param {number} ox
     * @param {number} oz
     * @param {Float32Array} strips
     * @param {number} now
     * @returns {number}
     */
    within(ox, oz, strips, now) {
        const ptr0 = passArrayF32ToWasm0(strips, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.touches_within(this.__wbg_ptr, ox, oz, ptr0, len0, now);
        return ret >>> 0;
    }
}
if (Symbol.dispose) Touches.prototype[Symbol.dispose] = Touches.prototype.free;

export class TurfMap {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        TurfMapFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_turfmap_free(ptr, 0);
    }
    /**
     * A window of `n` x `n` texels of `s` m from its west and north corner (x0, z0), `band` m either side of an outline.
     * A row is `n` texels of two bytes, then `n` more: the distance (128 at the outline, more inside; `band` m at 1 and
     * 255) and the sharpness; then the patch whose outline it is (0: none near and no patch here) and the patch on its
     * other side (0: the ground's own). Two blocks side by side in a two-byte texture.
     * @param {number} x0
     * @param {number} z0
     * @param {number} s
     * @param {number} n
     * @param {number} band
     * @returns {Uint8Array}
     */
    draw(x0, z0, s, n, band) {
        const ret = wasm.turfmap_draw(this.__wbg_ptr, x0, z0, s, n, band);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    constructor() {
        const ret = wasm.turfmap_new();
        this.__wbg_ptr = ret;
        TurfMapFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * the patches: their outlines one after another (x, z: world m), where each begins (and the end), each node's
     * sharpness (0 natural .. 1 sharp), each patch's slot (1 ..)
     * @param {Float32Array} pts
     * @param {Uint32Array} start
     * @param {Float32Array} sharp
     * @param {Uint8Array} slots
     */
    set(pts, start, sharp, slots) {
        const ptr0 = passArrayF32ToWasm0(pts, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(start, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF32ToWasm0(sharp, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArray8ToWasm0(slots, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        wasm.turfmap_set(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3);
    }
}
if (Symbol.dispose) TurfMap.prototype[Symbol.dispose] = TurfMap.prototype.free;

export class Wade {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        WadeFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_wade_free(ptr, 0);
    }
    /**
     * @returns {number}
     */
    at() {
        const ret = wasm.wade_at(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * `n`: the floats of the sea block
     * @param {number} n
     */
    constructor(n) {
        const ret = wasm.wade_new(n);
        this.__wbg_ptr = ret;
        WadeFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @returns {number}
     */
    out() {
        const ret = wasm.wade_out(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    room() {
        const ret = wasm.wade_room(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the first `n` of those told: how many of them stand in water, theirs first in `out`, the rest nought
     * @param {number} n
     * @returns {number}
     */
    step(n) {
        const ret = wasm.wade_step(this.__wbg_ptr, n);
        return ret >>> 0;
    }
}
if (Symbol.dispose) Wade.prototype[Symbol.dispose] = Wade.prototype.free;

export class Wrack {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        WrackFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_wrack_free(ptr, 0);
    }
    /**
     * the pieces within `reach` of (x, z), the nearest `most` of them: how many floats, written at `sheet`: how many of
     * each piece there are (`KINDS` of them), then the pieces, one kind after another
     * @param {number} x
     * @param {number} z
     * @param {number} reach
     * @param {number} most
     * @returns {number}
     */
    near(x, z, reach, most) {
        const ret = wasm.wrack_near(this.__wbg_ptr, x, z, reach, most);
        return ret >>> 0;
    }
    constructor() {
        const ret = wasm.wrack_new();
        this.__wbg_ptr = ret;
        WrackFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * the lines (x, z world m, one after another), where each begins and the end, and four floats a line: half its width,
     * pieces a metre of it, how broken up, its dice; `weights`: how many of each piece there are, against the others
     * @param {Float32Array} pts
     * @param {Uint32Array} start
     * @param {Float32Array} lines
     * @param {Float32Array} weights
     */
    set(pts, start, lines, weights) {
        const ptr0 = passArrayF32ToWasm0(pts, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(start, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF32ToWasm0(lines, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArrayF32ToWasm0(weights, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        wasm.wrack_set(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3);
    }
    /**
     * @returns {number}
     */
    sheet() {
        const ret = wasm.wrack_sheet(this.__wbg_ptr);
        return ret >>> 0;
    }
}
if (Symbol.dispose) Wrack.prototype[Symbol.dispose] = Wrack.prototype.free;

/**
 * a mesh's triangles sorted by group: `of` each point's group (a triangle's is its first point's), `groups` of them; first how many indices each has
 * @param {Uint32Array} idx
 * @param {Uint8Array} of
 * @param {number} groups
 * @returns {Uint32Array}
 */
export function by_group(idx, of, groups) {
    const ptr0 = passArray32ToWasm0(idx, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray8ToWasm0(of, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.by_group(ptr0, len0, ptr1, len1, groups);
    var v3 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v3;
}

/**
 * up to `n` places water drips from: where its underside comes lowest within a hand or so, and round its overhangs' edges; x, y, z each
 * @param {Float32Array} pos
 * @param {Uint32Array} idx
 * @param {number} n
 * @param {number} seed
 * @returns {Float32Array}
 */
export function drip_points(pos, idx, n, seed) {
    const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray32ToWasm0(idx, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.drip_points(ptr0, len0, ptr1, len1, n, seed);
    var v3 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v3;
}

/**
 * a coconut in its husk lying on its side, about its middle, `r` m to its sides: a little longer than wide, three soft ridges along it,
 * drawn in to the stem's end and dented there. As `stone`, then where each corner is in the picture of one (-1 to 1 about its middle:
 * either half has the whole of it, so there is no seam)
 * @param {number} r
 * @param {number} seed
 * @returns {Float32Array}
 */
export function husk(r, seed) {
    const ret = wasm.husk(r, seed);
    var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v1;
}

/**
 * the patches' outlines set in their map as `TurfMap.set` takes them, but where `half` is over 0 the points given are a line,
 * and its outline is `half` metres either side of it
 * @param {TurfMap} map
 * @param {Float32Array} pts
 * @param {Uint32Array} start
 * @param {Float32Array} sharp
 * @param {Uint8Array} slots
 * @param {Float32Array} half
 */
export function outlines(map, pts, start, sharp, slots, half) {
    _assertClass(map, TurfMap);
    const ptr0 = passArrayF32ToWasm0(pts, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray32ToWasm0(start, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passArrayF32ToWasm0(sharp, wasm.__wbindgen_malloc);
    const len2 = WASM_VECTOR_LEN;
    const ptr3 = passArray8ToWasm0(slots, wasm.__wbindgen_malloc);
    const len3 = WASM_VECTOR_LEN;
    const ptr4 = passArrayF32ToWasm0(half, wasm.__wbindgen_malloc);
    const len4 = WASM_VECTOR_LEN;
    wasm.outlines(map.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4);
}

/**
 * a stone about its middle, some `r` m to its sides: a ball cut flat by planes, its edges worn, its faces uneven: the places of the
 * corners of its 5,120 triangles (x, y, z each), then the way each faces
 * @param {number} r
 * @param {number} seed
 * @returns {Float32Array}
 */
export function stone(r, seed) {
    const ret = wasm.stone(r, seed);
    var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v1;
}

/**
 * `n` places on the faces the sky sees, as likely as there is of each seen from above: x, y, z and the way it faces, six floats each
 * @param {Float32Array} pos
 * @param {Uint32Array} idx
 * @param {number} n
 * @param {number} seed
 * @returns {Float32Array}
 */
export function strike_points(pos, idx, n, seed) {
    const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray32ToWasm0(idx, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.strike_points(ptr0, len0, ptr1, len1, n, seed);
    var v3 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v3;
}

/**
 * a tile of `n` x `n` of `many` crossing waves (the sketch's own): its slopes across and along, how steep it is, its curving, in steps
 * of 1/255 about the middle, six times its spread from one end to the other
 * @param {number} n
 * @param {number} many
 * @param {number} lo
 * @param {number} hi
 * @param {number} spread
 * @param {number} seed
 * @returns {Uint8Array}
 */
export function waves_tile(n, many, lo, hi, spread, seed) {
    const ret = wasm.waves_tile(n, many, lo, hi, spread, seed);
    var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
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
        "./accra_shore_bg.js": import0,
    };
}

const BoatsFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_boats_free(ptr, 1));
const LaidFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_laid_free(ptr, 1));
const PlungeFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_plunge_free(ptr, 1));
const RunsFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_runs_free(ptr, 1));
const StandInFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_standin_free(ptr, 1));
const TouchesFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_touches_free(ptr, 1));
const TurfMapFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_turfmap_free(ptr, 1));
const WadeFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_wade_free(ptr, 1));
const WrackFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_wrack_free(ptr, 1));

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
        module_or_path = new URL('accra_shore_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
