/* @ts-self-types="./accra_train.d.ts" */

export class Approach {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        ApproachFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_approach_free(ptr, 0);
    }
    /**
     * where the ground is wanted: each row's two sides and its middle, x and y
     * @returns {Float32Array}
     */
    asks() {
        const ret = wasm.approach_asks(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * `along`: where it meets the road, along from the station's middle; `out`: how far out from the platform's edge
     * @param {number} along
     * @param {number} out
     */
    constructor(along, out) {
        const ret = wasm.approach_new(along, out);
        this.__wbg_ptr = ret;
        ApproachFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * The ground there, from the platform's top. The heights of it: from the slab to the road, lifted where the ground between comes through, no step from one row to the next
     * @param {Float32Array} ground
     */
    on(ground) {
        const ptr0 = passArrayF32ToWasm0(ground, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.approach_on(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * its middle line as pieces for the clearing of plants and walls: x, y of each piece's middle, the way it goes, half its length and half its width
     * @returns {Float32Array}
     */
    pieces() {
        const ret = wasm.approach_pieces(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * as the car park is (accra-phys statics.rs PRIM_REC), for a station whose middle is at `e`, `n`, `u`, turned `a`
     * @param {number} e
     * @param {number} n
     * @param {number} u
     * @param {number} a
     * @returns {Float32Array}
     */
    solids(e, n, u, a) {
        const ret = wasm.approach_solids(this.__wbg_ptr, e, n, u, a);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the station's own trees (five numbers each, x and y first) without those that would stand on it or at its kerb
     * @param {Float32Array} trees
     * @returns {Float32Array}
     */
    spares(trees) {
        const ptr0 = passArrayF32ToWasm0(trees, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.approach_spares(this.__wbg_ptr, ptr0, len0);
        var v2 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v2;
    }
}
if (Symbol.dispose) Approach.prototype[Symbol.dispose] = Approach.prototype.free;

/**
 * the driver's hands and eye (hands.rs): the browser's events in, the controls and the camera's place out
 */
export class CabHands {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        CabHandsFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_cabhands_free(ptr, 0);
    }
    /**
     * @param {number} yaw
     * @param {number} pitch
     * @param {number} fov
     */
    aim(yaw, pitch, fov) {
        wasm.cabhands_aim(this.__wbg_ptr, yaw, pitch, fov);
    }
    /**
     * @param {LiveDesk} desk
     * @param {number} x
     * @param {number} y
     * @returns {number}
     */
    at(desk, x, y) {
        _assertClass(desk, LiveDesk);
        const ret = wasm.cabhands_at(this.__wbg_ptr, desk.__wbg_ptr, x, y);
        return ret;
    }
    /**
     * @param {Driving} d
     */
    blur(d) {
        _assertClass(d, Driving);
        wasm.cabhands_blur(this.__wbg_ptr, d.__wbg_ptr);
    }
    /**
     * where the car's matrix goes; where the eye's is
     * (`step` says: 1 seated, 2 something to say, 4 a control under the pointer)
     * @returns {number}
     */
    car_ptr() {
        const ret = wasm.cabhands_car_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {Driving} d
     * @param {LiveDesk} desk
     * @param {number} x
     * @param {number} y
     * @param {number} py
     */
    down(d, desk, x, y, py) {
        _assertClass(d, Driving);
        _assertClass(desk, LiveDesk);
        wasm.cabhands_down(this.__wbg_ptr, d.__wbg_ptr, desk.__wbg_ptr, x, y, py);
    }
    /**
     * @returns {number}
     */
    fov() {
        const ret = wasm.cabhands_fov(this.__wbg_ptr);
        return ret;
    }
    /**
     * a key of `cab_keys` pressed or let go; what the page has to do (hands::does)
     * @param {Driving} d
     * @param {number} k
     * @param {boolean} down
     * @returns {number}
     */
    key(d, k, down) {
        _assertClass(d, Driving);
        const ret = wasm.cabhands_key(this.__wbg_ptr, d.__wbg_ptr, k, down);
        return ret >>> 0;
    }
    /**
     * @param {Driving} d
     * @param {number} x
     * @param {number} y
     * @param {number} py
     * @param {number} dx
     * @param {number} dy
     * @param {number} high
     */
    moved(d, x, y, py, dx, dy, high) {
        _assertClass(d, Driving);
        wasm.cabhands_moved(this.__wbg_ptr, d.__wbg_ptr, x, y, py, dx, dy, high);
    }
    constructor() {
        const ret = wasm.cabhands_new();
        this.__wbg_ptr = ret;
        CabHandsFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * what was last touched and how it stands, once ("" when nothing was)
     * @param {Driving} d
     * @returns {string}
     */
    said(d) {
        let deferred1_0;
        let deferred1_1;
        try {
            _assertClass(d, Driving);
            const ret = wasm.cabhands_said(this.__wbg_ptr, d.__wbg_ptr);
            deferred1_0 = ret[0];
            deferred1_1 = ret[1];
            return getStringFromWasm0(ret[0], ret[1]);
        } finally {
            wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * @returns {boolean}
     */
    seated() {
        const ret = wasm.cabhands_seated(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * @param {boolean} on
     */
    sit(on) {
        wasm.cabhands_sit(this.__wbg_ptr, on);
    }
    /**
     * @param {Driving} d
     * @param {LiveDesk} desk
     * @param {number} dt
     * @param {number} wide
     * @returns {number}
     */
    step(d, desk, dt, wide) {
        _assertClass(d, Driving);
        _assertClass(desk, LiveDesk);
        const ret = wasm.cabhands_step(this.__wbg_ptr, d.__wbg_ptr, desk.__wbg_ptr, dt, wide);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    under() {
        const ret = wasm.cabhands_under(this.__wbg_ptr);
        return ret;
    }
    /**
     * @param {Driving} d
     */
    up(d) {
        _assertClass(d, Driving);
        wasm.cabhands_up(this.__wbg_ptr, d.__wbg_ptr);
    }
    /**
     * @returns {number}
     */
    view_ptr() {
        const ret = wasm.cabhands_view_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {Driving} d
     * @param {number} by
     */
    wheel(d, by) {
        _assertClass(d, Driving);
        wasm.cabhands_wheel(this.__wbg_ptr, d.__wbg_ptr, by);
    }
}
if (Symbol.dispose) CabHands.prototype[Symbol.dispose] = CabHands.prototype.free;

/**
 * a train driven, for a page without the game's worker (the game steps `drive::Drive` in its own)
 */
export class Driving {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        DrivingFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_driving_free(ptr, 0);
    }
    /**
     * @returns {number}
     */
    block_ptr() {
        const ret = wasm.driving_block_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {boolean}
     */
    change_ends() {
        const ret = wasm.driving_change_ends(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * @param {number} t
     */
    clock(t) {
        wasm.driving_clock(this.__wbg_ptr, t);
    }
    /**
     * @returns {number}
     */
    controls_ptr() {
        const ret = wasm.driving_controls_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    derail() {
        wasm.driving_derail(this.__wbg_ptr);
    }
    /**
     * how far each door stands open and its lamp, eight numbers a car (doors.rs)
     * @returns {number}
     */
    doors_ptr() {
        const ret = wasm.driving_doors_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {boolean}
     */
    engines_on() {
        const ret = wasm.driving_engines_on(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * what happened since last asked (drive::event), once
     * @returns {number}
     */
    events() {
        const ret = wasm.driving_events(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} bits
     */
    help(bits) {
        wasm.driving_help(this.__wbg_ptr, bits);
    }
    /**
     * @returns {number}
     */
    helps() {
        const ret = wasm.driving_helps(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {string}
     */
    hint() {
        let deferred1_0;
        let deferred1_1;
        try {
            const ret = wasm.driving_hint(this.__wbg_ptr);
            deferred1_0 = ret[0];
            deferred1_1 = ret[1];
            return getStringFromWasm0(ret[0], ret[1]);
        } finally {
            wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * the engines stopped, or started; whether they are to run now
     * @returns {boolean}
     */
    ignition() {
        const ret = wasm.driving_ignition(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * @param {Float64Array} row
     * @returns {boolean}
     */
    load(row) {
        const ptr0 = passArrayF64ToWasm0(row, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.driving_load(this.__wbg_ptr, ptr0, len0);
        return ret !== 0;
    }
    /**
     * @returns {number}
     */
    mass() {
        const ret = wasm.driving_mass(this.__wbg_ptr);
        return ret;
    }
    constructor() {
        const ret = wasm.driving_new();
        this.__wbg_ptr = ret;
        DrivingFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * off the rails, and how (drive::off; 0: on them); taken off here and now; what the wreck does; lifted back on
     * @returns {number}
     */
    off() {
        const ret = wasm.driving_off(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} n
     */
    people(n) {
        wasm.driving_people(this.__wbg_ptr, n);
    }
    /**
     * where the joint is along the line, drawn between two steps
     * @returns {number}
     */
    place() {
        const ret = wasm.driving_place(this.__wbg_ptr);
        return ret;
    }
    /**
     * when it is due at each stop from a cab: `start` (s of the day), `pace` m/s between them, `stand` s at each, to the ten seconds
     * @param {number} cab
     * @param {number} start
     * @param {number} pace
     * @param {number} stand
     * @returns {Float32Array}
     */
    plan(cab, start, pace, stand) {
        const ret = wasm.driving_plan(this.__wbg_ptr, cab, start, pace, stand);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * a hand on a door; what it did (0 nothing, 1 it opens, 2 it shuts, 3 it is locked)
     * @param {number} car
     * @param {number} door
     * @returns {number}
     */
    press(car, door) {
        const ret = wasm.driving_press(this.__wbg_ptr, car, door);
        return ret >>> 0;
    }
    /**
     * @param {number} kind
     */
    rail(kind) {
        wasm.driving_rail(this.__wbg_ptr, kind);
    }
    ready() {
        wasm.driving_ready(this.__wbg_ptr);
    }
    rerail() {
        wasm.driving_rerail(this.__wbg_ptr);
    }
    /**
     * already going, as a train taken over on the way is (m/s, up its line)
     * @param {number} v
     */
    roll(v) {
        wasm.driving_roll(this.__wbg_ptr, v);
    }
    /**
     * `dt` seconds on, in steps of 1/120 s (at most a quarter of a second caught up)
     * @param {number} dt
     */
    run(dt) {
        wasm.driving_run(this.__wbg_ptr, dt);
    }
    /**
     * the whole of it as numbers, for a saved game, and back (keep.rs; false: not one of these, nothing changed)
     * @returns {Float64Array}
     */
    save() {
        const ret = wasm.driving_save(this.__wbg_ptr);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * @param {number} control
     * @param {number} v
     */
    set(control, v) {
        wasm.driving_set(this.__wbg_ptr, control, v);
    }
    /**
     * @param {Float32Array} due
     */
    set_due(due) {
        const ptr0 = passArrayF32ToWasm0(due, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.driving_set_due(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * @param {number} s0
     * @param {number} step
     * @param {Float32Array} z
     * @param {Float32Array} bend
     * @param {Float32Array} limit
     * @param {Float32Array} stops
     * @param {Float32Array} due
     */
    set_line(s0, step, z, bend, limit, stops, due) {
        const ptr0 = passArrayF32ToWasm0(z, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(bend, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF32ToWasm0(limit, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArrayF32ToWasm0(stops, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ptr4 = passArrayF32ToWasm0(due, wasm.__wbindgen_malloc);
        const len4 = WASM_VECTOR_LEN;
        wasm.driving_set_line(this.__wbg_ptr, s0, step, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4);
    }
    /**
     * its rails: their gauge (m), the stretches without any (from, to), buffers at the start and the end
     * @param {number} gauge
     * @param {Float32Array} gaps
     * @param {boolean} start
     * @param {boolean} end
     */
    set_rails(gauge, gaps, start, end) {
        const ptr0 = passArrayF32ToWasm0(gaps, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.driving_set_rails(this.__wbg_ptr, gauge, ptr0, len0, start, end);
    }
    /**
     * the same place on a line that has just been laid anew (set_line): only its number along it differs
     * @param {number} s
     */
    shift(s) {
        wasm.driving_shift(this.__wbg_ptr, s);
    }
    /**
     * @param {number} s
     * @param {number} cab
     */
    stand(s, cab) {
        wasm.driving_stand(this.__wbg_ptr, s, cab);
    }
    /**
     * it ran into a vehicle: its mass (kg), how fast they met (m/s); true: that took it off the rails
     * @param {number} kg
     * @param {number} met
     * @returns {boolean}
     */
    struck(kg, met) {
        const ret = wasm.driving_struck(this.__wbg_ptr, kg, met);
        return ret !== 0;
    }
    /**
     * @param {number} v
     * @param {number} jolt
     * @param {number} over
     */
    thrown(v, jolt, over) {
        wasm.driving_thrown(this.__wbg_ptr, v, jolt, over);
    }
    /**
     * whether a vehicle of `kg` met at `met` m/s takes a train off its rails
     * @param {number} kg
     * @param {number} met
     * @returns {boolean}
     */
    static throws(kg, met) {
        const ret = wasm.driving_throws(kg, met);
        return ret !== 0;
    }
    /**
     * @returns {number}
     */
    velocity() {
        const ret = wasm.driving_velocity(this.__wbg_ptr);
        return ret;
    }
}
if (Symbol.dispose) Driving.prototype[Symbol.dispose] = Driving.prototype.free;

/**
 * The crossings and signals of one line as a train passes: each shuts before it and opens behind it; a signal goes red once a train is in the stretch it guards. Fixed rows, no allocation a frame
 */
export class LineLife {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        LineLifeFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_linelife_free(ptr, 0);
    }
    /**
     * as another stood, whose crossing `from[k]` is this one's k (or none: -1): the document has changed, not the train
     * @param {LineLife} was
     * @param {Int32Array} from
     */
    carry(was, from) {
        _assertClass(was, LineLife);
        const ptr0 = passArray32ToWasm0(from, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.linelife_carry(this.__wbg_ptr, was.__wbg_ptr, ptr0, len0);
    }
    /**
     * @returns {number}
     */
    count() {
        const ret = wasm.linelife_count(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * `crossings`: (along, half its width along the track, 1 worked by hand, its line's number) each; `signals`: (along, the way it faces a train from: 1 up the line, -1 down it, how far it guards, 1 a semaphore, its line's number) each; `lines` of them
     * @param {Float64Array} crossings
     * @param {Float64Array} signals
     * @param {number} lines
     */
    constructor(crossings, signals, lines) {
        const ptr0 = passArrayF64ToWasm0(crossings, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF64ToWasm0(signals, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.linelife_new(ptr0, len0, ptr1, len1, lines);
        this.__wbg_ptr = ret;
        LineLifeFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @returns {number}
     */
    out() {
        const ret = wasm.linelife_out(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * a frame on, with half a train's length. Out: for each crossing how far down its booms are (0 to 1) and how long its lamps have flashed (s, 0: dark); then each signal, 1 red, 0 clear (an arm moves between)
     * @param {number} dt
     * @param {number} half
     */
    step(dt, half) {
        wasm.linelife_step(this.__wbg_ptr, dt, half);
    }
    /**
     * the train on line `k`: its middle and its speed (none there: far off)
     * @param {number} k
     * @param {number} s
     * @param {number} v
     */
    train(k, s, v) {
        wasm.linelife_train(this.__wbg_ptr, k, s, v);
    }
}
if (Symbol.dispose) LineLife.prototype[Symbol.dispose] = LineLife.prototype.free;

/**
 * The drawn lines as a pack of roads with nothing else in it, cut at the chunks' borders as the pipeline cuts them, a run after another chunk by chunk (src/data/roads.ts: kind 30)
 */
export class LinePack {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        LinePackFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_linepack_free(ptr, 0);
    }
    /**
     * put in order, chunk by chunk; then each chunk: i, j, its first run, how many
     * @returns {Int32Array}
     */
    chunks() {
        const ret = wasm.linepack_chunks(this.__wbg_ptr);
        var v1 = getArrayI32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Uint32Array}
     */
    first() {
        const ret = wasm.linepack_first(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * a line, `wide` as the pack has it, open at `gaps`
     * @param {RailWay} way
     * @param {number} wide
     * @param {number} x0
     * @param {number} y0
     * @param {number} chunk
     * @param {number} q
     * @param {Float64Array} gaps
     */
    line(way, wide, x0, y0, chunk, q, gaps) {
        _assertClass(way, RailWay);
        const ptr0 = passArrayF64ToWasm0(gaps, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.linepack_line(this.__wbg_ptr, way.__wbg_ptr, wide, x0, y0, chunk, q, ptr0, len0);
    }
    /**
     * @returns {Uint16Array}
     */
    long() {
        const ret = wasm.linepack_long(this.__wbg_ptr);
        var v1 = getArrayU16FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 2, 2);
        return v1;
    }
    constructor() {
        const ret = wasm.linepack_new();
        this.__wbg_ptr = ret;
        LinePackFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @returns {Int32Array}
     */
    points() {
        const ret = wasm.linepack_points(this.__wbg_ptr);
        var v1 = getArrayI32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the chunks these places are in are in it too (a road drawn with a crossing reaches them)
     * @param {Float64Array} p
     * @param {number} x0
     * @param {number} y0
     * @param {number} chunk
     */
    reach(p, x0, y0, chunk) {
        const ptr0 = passArrayF64ToWasm0(p, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.linepack_reach(this.__wbg_ptr, ptr0, len0, x0, y0, chunk);
    }
    /**
     * @returns {Uint8Array}
     */
    wide() {
        const ret = wasm.linepack_wide(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
}
if (Symbol.dispose) LinePack.prototype[Symbol.dispose] = LinePack.prototype.free;

/**
 * a desk alive: the state of its parts for the shader, what its screens show, what the hand is on
 */
export class LiveDesk {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        LiveDeskFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_livedesk_free(ptr, 0);
    }
    /**
     * @returns {number}
     */
    count() {
        const ret = wasm.livedesk_count(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * `wide`: the letters' widths; `names`: the stops', a line each
     * @param {Float32Array} wide
     * @param {string} names
     * @param {Float32Array} stops
     * @param {Float32Array} due
     */
    constructor(wide, names, stops, due) {
        const ptr0 = passArrayF32ToWasm0(wide, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(names, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF32ToWasm0(stops, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArrayF32ToWasm0(due, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ret = wasm.livedesk_new(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3);
        this.__wbg_ptr = ret;
        LiveDeskFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} dx
     * @param {number} dy
     * @param {number} dz
     * @returns {number}
     */
    pick(x, y, z, dx, dy, dz) {
        const ret = wasm.livedesk_pick(this.__wbg_ptr, x, y, z, dx, dy, dz);
        return ret;
    }
    /**
     * @param {number} control
     * @returns {Float32Array}
     */
    place(control) {
        const ret = wasm.livedesk_place(this.__wbg_ptr, control);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the screens drawn again: how many plates, or 0 when nothing has changed
     * @param {Float32Array} block
     * @param {Float32Array} controls
     * @returns {number}
     */
    screens(block, controls) {
        const ptr0 = passArrayF32ToWasm0(block, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(controls, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.livedesk_screens(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    screens_ptr() {
        const ret = wasm.livedesk_screens_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {Float32Array} due
     */
    set_due(due) {
        const ptr0 = passArrayF32ToWasm0(due, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.livedesk_set_due(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * @param {Float32Array} block
     * @param {Float32Array} controls
     * @param {number} under
     * @returns {number}
     */
    state(block, controls, under) {
        const ptr0 = passArrayF32ToWasm0(block, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(controls, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.livedesk_state(this.__wbg_ptr, ptr0, len0, ptr1, len1, under);
        return ret >>> 0;
    }
    /**
     * @returns {Float32Array}
     */
    table() {
        const ret = wasm.livedesk_table(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
}
if (Symbol.dispose) LiveDesk.prototype[Symbol.dispose] = LiveDesk.prototype.free;

/**
 * a mesh handed over: numbers a vertex as its reader takes them, and the triangles
 */
export class Mesh {
    static __wrap(ptr) {
        const obj = Object.create(Mesh.prototype);
        obj.__wbg_ptr = ptr;
        MeshFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        MeshFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_mesh_free(ptr, 0);
    }
    /**
     * @returns {Uint32Array}
     */
    indices() {
        const ret = wasm.mesh_indices(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * loose stones' corners as the track's shader keeps its parts': along, `part`, across, seed
     * @param {number} part
     * @returns {Float32Array}
     */
    marks(part) {
        const ret = wasm.mesh_marks(this.__wbg_ptr, part);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * (made once: copied out)
     * @returns {Float32Array}
     */
    vertices() {
        const ret = wasm.mesh_vertices(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
}
if (Symbol.dispose) Mesh.prototype[Symbol.dispose] = Mesh.prototype.free;

/**
 * a solid handed over: places (3), normals (3, bytes), paint, part, u, v (4 bytes), triangles
 */
export class Model {
    static __wrap(ptr) {
        const obj = Object.create(Model.prototype);
        obj.__wbg_ptr = ptr;
        ModelFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        ModelFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_model_free(ptr, 0);
    }
    /**
     * @returns {Uint32Array}
     */
    indices() {
        const ret = wasm.model_indices(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Int8Array}
     */
    normals() {
        const ret = wasm.model_normals(this.__wbg_ptr);
        var v1 = getArrayI8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * @returns {Uint8Array}
     */
    paint() {
        const ret = wasm.model_paint(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * (made once: copied out). x along the car, y up, z to its right: three's axes
     * @returns {Float32Array}
     */
    places() {
        const ret = wasm.model_places(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
}
if (Symbol.dispose) Model.prototype[Symbol.dispose] = Model.prototype.free;

/**
 * the models as they ship (pack.rs), read out one by one
 */
export class Pack {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        PackFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_pack_free(ptr, 0);
    }
    /**
     * @param {number} k
     * @returns {Uint32Array}
     */
    indices(k) {
        const ret = wasm.pack_indices(this.__wbg_ptr, k);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {Uint8Array} bytes
     */
    constructor(bytes) {
        const ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.pack_new(ptr0, len0);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0];
        PackFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @param {number} k
     * @returns {Int8Array}
     */
    normals(k) {
        const ret = wasm.pack_normals(this.__wbg_ptr, k);
        var v1 = getArrayI8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * @param {number} k
     * @returns {Uint8Array}
     */
    paint(k) {
        const ret = wasm.pack_paint(this.__wbg_ptr, k);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * @param {number} k
     * @returns {Float32Array}
     */
    places(k) {
        const ret = wasm.pack_places(this.__wbg_ptr, k);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {number} k
     * @returns {Uint8Array}
     */
    plain(k) {
        const ret = wasm.pack_plain(this.__wbg_ptr, k);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
}
if (Symbol.dispose) Pack.prototype[Symbol.dispose] = Pack.prototype.free;

/**
 * A station's plants as the city's plant layer takes a chunk's (src/render/vegetation.ts `attach`): its beds' shrubs, close along each, and its trees.
 */
export class Planting {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        PlantingFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_planting_free(ptr, 0);
    }
    /**
     * @returns {number}
     */
    get ox() {
        const ret = wasm.__wbg_get_planting_ox(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get oz() {
        const ret = wasm.__wbg_get_planting_oz(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {Uint16Array}
     */
    cells() {
        const ret = wasm.planting_cells(this.__wbg_ptr);
        var v1 = getArrayU16FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 2, 2);
        return v1;
    }
    /**
     * @returns {Uint8Array}
     */
    looks() {
        const ret = wasm.planting_looks(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * `beds`: station.json's (x0, y0, x1, y1, its soil, how tall, light); `trees`: x, y, z, the model's number, how tall over the model's own; `high`: each shrub kind's height at a scale of 1;
     * `m`: the station's own matrix; `chunk`: a chunk's side (m); `step`: a model's step in a record's scale
     * @param {Float32Array} beds
     * @param {Float32Array} trees
     * @param {Float32Array} high
     * @param {Float32Array} m
     * @param {number} chunk
     * @param {number} step
     */
    constructor(beds, trees, high, m, chunk, step) {
        const ptr0 = passArrayF32ToWasm0(beds, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(trees, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF32ToWasm0(high, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArrayF32ToWasm0(m, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ret = wasm.planting_new(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, chunk, step);
        this.__wbg_ptr = ret;
        PlantingFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @returns {Float32Array}
     */
    records() {
        const ret = wasm.planting_records(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {number} arg0
     */
    set ox(arg0) {
        wasm.__wbg_set_planting_ox(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set oz(arg0) {
        wasm.__wbg_set_planting_oz(this.__wbg_ptr, arg0);
    }
}
if (Symbol.dispose) Planting.prototype[Symbol.dispose] = Planting.prototype.free;

/**
 * a platform along a line: its slab in the road's materials, and what stands on it in this file's paints, both from `o` (three's axes)
 */
export class Platform {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        PlatformFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_platform_free(ptr, 0);
    }
    /**
     * @returns {Uint8Array}
     */
    colours() {
        const ret = wasm.platform_colours(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * @returns {Uint32Array}
     */
    indices() {
        const ret = wasm.platform_indices(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Uint8Array}
     */
    layers() {
        const ret = wasm.platform_layers(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * `from`..`to` m along the line, on its right (`side` 1) or left (-1); `top` over the rails, `wide`, its edge `gap` from the track's middle; `old`: the old line's (plain concrete, no band);
     * `roof`: how much of its length is under the canopy (m); `rails`: the rails' top every 2 m along the whole line; `east`, `north`, `up`: where it is measured from
     * @param {RailWay} way
     * @param {number} from
     * @param {number} to
     * @param {number} side
     * @param {number} top
     * @param {number} wide
     * @param {number} gap
     * @param {boolean} old
     * @param {number} roof
     * @param {Float32Array} rails
     * @param {number} east
     * @param {number} north
     * @param {number} up
     */
    constructor(way, from, to, side, top, wide, gap, old, roof, rails, east, north, up) {
        _assertClass(way, RailWay);
        const ptr0 = passArrayF32ToWasm0(rails, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.platform_new(way.__wbg_ptr, from, to, side, top, wide, gap, old, roof, ptr0, len0, east, north, up);
        this.__wbg_ptr = ret;
        PlatformFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @returns {Float32Array}
     */
    places() {
        const ret = wasm.platform_places(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Model}
     */
    steel() {
        const ret = wasm.platform_steel(this.__wbg_ptr);
        return Model.__wrap(ret);
    }
}
if (Symbol.dispose) Platform.prototype[Symbol.dispose] = Platform.prototype.free;

export class RailWay {
    static __wrap(ptr) {
        const obj = Object.create(RailWay.prototype);
        obj.__wbg_ptr = ptr;
        RailWayFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        RailWayFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_railway_free(ptr, 0);
    }
    /**
     * a line of the city's own (public/data/v1/rail/routes.json): its samples as they are, `step` m apart, each `unit`s on from the one before. No nodes: its bends are measured
     * from the samples, over 40 m each way, so that a surveyed line's small shakes are no bends
     * @param {number} x0
     * @param {number} y0
     * @param {Int32Array} dx
     * @param {Int32Array} dy
     * @param {number} unit
     * @param {number} step
     * @returns {RailWay}
     */
    static along(x0, y0, dx, dy, unit, step) {
        const ptr0 = passArray32ToWasm0(dx, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(dy, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.railway_along(x0, y0, ptr0, len0, ptr1, len1, unit, step);
        return RailWay.__wrap(ret);
    }
    /**
     * where `s` m along it is, read from `out`: east, north, its heading (rad, counterclockwise from east), its bend (1/m, + to the left), its own height or none (`rise`)
     * @param {number} s
     */
    at(s) {
        wasm.railway_at(this.__wbg_ptr, s);
    }
    /**
     * it within `r` m of a place, every 4 m: east, north
     * @param {number} x
     * @param {number} y
     * @param {number} r
     * @returns {Float64Array}
     */
    bed_by(x, y, r) {
        const ret = wasm.railway_bed_by(this.__wbg_ptr, x, y, r);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * `off` m to one side of it `s` m along (right: +): east, north, its heading, then the place on the line itself
     * @param {number} s
     * @param {number} off
     * @returns {Float64Array}
     */
    beside(s, off) {
        const ret = wasm.railway_beside(this.__wbg_ptr, s, off);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * a platform beside it as boxes 10 m long, those within `r` m of a place: each box's middle (east, north), its turn, then the line's place there (its height is the ground's at that)
     * @param {number} s
     * @param {number} off
     * @param {number} long
     * @param {number} x
     * @param {number} y
     * @param {number} r
     * @returns {Float64Array}
     */
    boxes_by(s, off, long, x, y, r) {
        const ret = wasm.railway_boxes_by(this.__wbg_ptr, s, off, long, x, y, r);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * Where the city's plants, walls and kiosks keep off a platform `long` by `wide` m beside it, a station's plot (half along, out) behind it, and the drive to its road (approach.rs),
     * with a tree's crown to spare: as a fuel station's forecourt is told (src/fuel/index.ts fuelCutRows). `side` 1 right of the line, -1 left
     * @param {number} s
     * @param {number} side
     * @param {number} off
     * @param {number} long
     * @param {number} wide
     * @param {boolean} station
     * @param {number} plot_x
     * @param {number} plot_y
     * @param {number} drive_along
     * @param {number} drive_out
     * @returns {Float64Array}
     */
    clear(s, side, off, long, wide, station, plot_x, plot_y, drive_along, drive_out) {
        const ret = wasm.railway_clear(this.__wbg_ptr, s, side, off, long, wide, station, plot_x, plot_y, drive_along, drive_out);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * A level crossing of it `s` m along, for a road `wide` m wide turned `turn` rad from square to it, as the city's file has one (rail_track.py): first sample (cm: x, y), the
     * road's edges along the samples, how far along they start, their step, the road's direction (east, north), then the samples' centimetres
     * @param {number} s
     * @param {number} wide
     * @param {number} turn
     * @returns {Float64Array}
     */
    cross(s, wide, turn) {
        const ret = wasm.railway_cross(this.__wbg_ptr, s, wide, turn);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * for the driving, every `step` m from its start: east, north, its bend, its limit (km/h, the bends' own up to `most`)
     * @param {number} step
     * @param {number} most
     * @returns {Float64Array}
     */
    drive(step, most) {
        const ret = wasm.railway_drive(this.__wbg_ptr, step, most);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * @returns {number}
     */
    length() {
        const ret = wasm.railway_length(this.__wbg_ptr);
        return ret;
    }
    /**
     * Where a straight road through (x, y) in the direction `r`, `reach` m each way, goes over this line: how far along the line, the road's turn there from square, how far along the
     * road. One nearly along the track cannot cross it
     * @param {number} x
     * @param {number} y
     * @param {number} r
     * @param {number} reach
     * @returns {Float64Array}
     */
    met(x, y, r, reach) {
        const ret = wasm.railway_met(this.__wbg_ptr, x, y, r, reach);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * the place on it nearest to a point: how far along, how far to the right of it
     * @param {number} x
     * @param {number} y
     * @returns {Float64Array}
     */
    near(x, y) {
        const ret = wasm.railway_near(this.__wbg_ptr, x, y);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * `nodes`: east, north and the radius wanted there (m; 0: `soft`, as wide as fits up to it) of each
     * @param {Float64Array} nodes
     * @param {number} soft
     */
    constructor(nodes, soft) {
        const ptr0 = passArrayF64ToWasm0(nodes, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.railway_new(ptr0, len0, soft);
        this.__wbg_ptr = ret;
        RailWayFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * how far along each node's bend has its middle, and its radius as laid (0: none)
     * @returns {Float64Array}
     */
    nodes() {
        const ret = wasm.railway_nodes(this.__wbg_ptr);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * @returns {number}
     */
    out() {
        const ret = wasm.railway_out(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {Float32Array}
     */
    radii() {
        const ret = wasm.railway_radii(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * The heights the line's own file has for it (bridges, cuttings), a sample every `step` m, `n` of them; `runs`: each stretch that has any, its first sample and how many, their
     * centimetres one stretch after another in `cm`. `at` tells them after the bend: not a number where the line lies on the ground
     * @param {number} step
     * @param {number} n
     * @param {Uint32Array} runs
     * @param {Int32Array} cm
     */
    rise(step, n, runs, cm) {
        const ptr0 = passArray32ToWasm0(runs, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(cm, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        wasm.railway_rise(this.__wbg_ptr, step, n, ptr0, len0, ptr1, len1);
    }
    /**
     * The line as the road chunks hold their railway: runs cut at the chunks' borders (`chunk` m a side, the first's corner at `x0`, `y0`), a point every 4 m, `gaps` (from, to along it)
     * left out. Each run: its chunk (i, j), how many points, then each point from the chunk's middle (`q` m a unit)
     * @param {number} x0
     * @param {number} y0
     * @param {number} chunk
     * @param {number} q
     * @param {Float64Array} gaps
     * @returns {Int32Array}
     */
    runs(x0, y0, chunk, q, gaps) {
        const ptr0 = passArrayF64ToWasm0(gaps, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.railway_runs(this.__wbg_ptr, x0, y0, chunk, q, ptr0, len0);
        var v2 = getArrayI32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v2;
    }
    /**
     * its first sample, then centimetres from the one before (x, y) of each after it: as the track's file has it
     * @returns {Int32Array}
     */
    samples() {
        const ret = wasm.railway_samples(this.__wbg_ptr);
        var v1 = getArrayI32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * A train's service on it: how fast it goes (m/s: the line's own speed `most`, km/h, held to its tightest bend) and where it stops, in order: its stations and stops
     * (`at`), or one end and the other where it has fewer than two of them. It keeps to the longest stretch with no rails taken up (`gaps`), its own half-length clear of
     * both ends; none on a stretch too short to run on
     * @param {number} most
     * @param {Float64Array} gaps
     * @param {Float64Array} at
     * @returns {Float64Array}
     */
    service(most, gaps, at) {
        const ptr0 = passArrayF64ToWasm0(gaps, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF64ToWasm0(at, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.railway_service(this.__wbg_ptr, most, ptr0, len0, ptr1, len1);
        var v3 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v3;
    }
}
if (Symbol.dispose) RailWay.prototype[Symbol.dispose] = RailWay.prototype.free;

/**
 * the saloon made at load: both cars' shells, Kobina's seats with the light each stands in, the maps the sun is stopped by (saloon.rs)
 */
export class SaloonMaker {
    static __wrap(ptr) {
        const obj = Object.create(SaloonMaker.prototype);
        obj.__wbg_ptr = ptr;
        SaloonMakerFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        SaloonMakerFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_saloonmaker_free(ptr, 0);
    }
    /**
     * @returns {Uint8Array}
     */
    mask() {
        const ret = wasm.saloonmaker_mask(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * `seats`: public/textures/seats.bin
     * @param {Uint8Array} seats
     */
    constructor(seats) {
        const ptr0 = passArray8ToWasm0(seats, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.saloonmaker_new(ptr0, len0);
        this.__wbg_ptr = ret;
        SaloonMakerFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @param {number} k
     * @returns {Uint32Array}
     */
    seat_indices(k) {
        const ret = wasm.saloonmaker_seat_indices(this.__wbg_ptr, k);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {number} kind
     * @returns {Uint8Array}
     */
    seat_light(kind) {
        const ret = wasm.saloonmaker_seat_light(this.__wbg_ptr, kind);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * @param {number} k
     * @returns {Int8Array}
     */
    seat_normals(k) {
        const ret = wasm.saloonmaker_seat_normals(this.__wbg_ptr, k);
        var v1 = getArrayI8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * @param {number} k
     * @returns {Float32Array}
     */
    seat_places(k) {
        const ret = wasm.saloonmaker_seat_places(this.__wbg_ptr, k);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {number} k
     * @returns {Uint16Array}
     */
    seat_uvs(k) {
        const ret = wasm.saloonmaker_seat_uvs(this.__wbg_ptr, k);
        var v1 = getArrayU16FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 2, 2);
        return v1;
    }
    /**
     * the seats alone: the rest is in the pack
     * @param {Uint8Array} seats
     * @returns {SaloonMaker}
     */
    static seats_only(seats) {
        const ptr0 = passArray8ToWasm0(seats, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.saloonmaker_seats_only(ptr0, len0);
        return SaloonMaker.__wrap(ret);
    }
    /**
     * @param {boolean} red
     * @param {number} level
     * @returns {Model[]}
     */
    shell(red, level) {
        const ret = wasm.saloonmaker_shell(this.__wbg_ptr, red, level);
        var v1 = getArrayJsValueFromWasm0(ret[0], ret[1]);
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Uint8Array}
     */
    tops() {
        const ret = wasm.saloonmaker_tops(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
}
if (Symbol.dispose) SaloonMaker.prototype[Symbol.dispose] = SaloonMaker.prototype.free;

/**
 * which seats are drawn this frame, at which level (saloon.rs `Pick`); read where it lies
 */
export class SeatPick {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        SeatPickFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_seatpick_free(ptr, 0);
    }
    begin() {
        wasm.seatpick_begin(this.__wbg_ptr);
    }
    /**
     * @param {boolean} red
     * @param {number} door_l
     * @param {number} door_r
     * @param {boolean} lit
     */
    car(red, door_l, door_r, lit) {
        wasm.seatpick_car(this.__wbg_ptr, red, door_l, door_r, lit);
    }
    /**
     * @param {number} k
     * @returns {number}
     */
    count(k) {
        const ret = wasm.seatpick_count(this.__wbg_ptr, k);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    eye() {
        const ret = wasm.seatpick_eye(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * where the page writes the car's matrix, the view's six planes, and the eye with the three levels' ends
     * @returns {number}
     */
    matrix() {
        const ret = wasm.seatpick_matrix(this.__wbg_ptr);
        return ret >>> 0;
    }
    constructor() {
        const ret = wasm.seatpick_new();
        this.__wbg_ptr = ret;
        SeatPickFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @param {number} k
     * @returns {number}
     */
    places(k) {
        const ret = wasm.seatpick_places(this.__wbg_ptr, k);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    planes() {
        const ret = wasm.seatpick_planes(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * how many of a kind both cars hold
     * @param {number} kind
     * @returns {number}
     */
    seats(kind) {
        const ret = wasm.seatpick_seats(this.__wbg_ptr, kind);
        return ret >>> 0;
    }
    /**
     * @param {number} k
     * @returns {number}
     */
    states(k) {
        const ret = wasm.seatpick_states(this.__wbg_ptr, k);
        return ret >>> 0;
    }
}
if (Symbol.dispose) SeatPick.prototype[Symbol.dispose] = SeatPick.prototype.free;

/**
 * The pieces standing along the lines, sorted each time the eye has moved a metre (or a crossing works) into what is drawn: each sort's near ones, its far ones, none past `reach`
 */
export class SideSet {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        SideSetFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_sideset_free(ptr, 0);
    }
    /**
     * where sort `k`'s begin, near (0) or far (1)
     * @param {number} k
     * @param {number} level
     * @returns {number}
     */
    at(k, level) {
        const ret = wasm.sideset_at(this.__wbg_ptr, k, level);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    counts() {
        const ret = wasm.sideset_counts(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * how many of sort `k` there can be
     * @param {number} k
     * @returns {number}
     */
    most(k) {
        const ret = wasm.sideset_most(this.__wbg_ptr, k);
        return ret >>> 0;
    }
    /**
     * rows of eight: its sort, east, up, north, heading (rad from east), what drives it (-1 nothing, -2 always lit, else k: crossing k, or 10000 + k: signal k), its words' cell, 0
     * @param {Float64Array} rows
     * @param {number} sorts
     */
    constructor(rows, sorts) {
        const ptr0 = passArrayF64ToWasm0(rows, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.sideset_new(ptr0, len0, sorts);
        this.__wbg_ptr = ret;
        SideSetFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * whether anything is to be drawn anew: twenty numbers each (its matrix; booms' fall, lamps' time, words' cell, 0), sort by sort, near then far
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} near
     * @param {number} reach
     * @param {LineLife} life
     * @returns {boolean}
     */
    step(x, y, z, near, reach, life) {
        _assertClass(life, LineLife);
        const ret = wasm.sideset_step(this.__wbg_ptr, x, y, z, near, reach, life.__wbg_ptr);
        return ret !== 0;
    }
}
if (Symbol.dispose) SideSet.prototype[Symbol.dispose] = SideSet.prototype.free;

export class Stage {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        StageFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_stage_free(ptr, 0);
    }
    /**
     * the drive to the road with it (approach.rs), for a station turned `a`
     * @param {Approach} d
     * @param {number} a
     */
    approach(d, a) {
        _assertClass(d, Approach);
        wasm.stage_approach(this.__wbg_ptr, d.__wbg_ptr, a);
    }
    /**
     * @returns {Float32Array}
     */
    beds() {
        const ret = wasm.stage_beds(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Uint32Array}
     */
    indices() {
        const ret = wasm.stage_indices(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * its lamps' heads (x, y, z in the station's own way), and its beds as station.json has them
     * @returns {Float32Array}
     */
    lamps() {
        const ret = wasm.stage_lamps(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Uint8Array}
     */
    light() {
        const ret = wasm.stage_light(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * `mid`: how far along the line its middle is; `half` its length, `wide` its width past the building; `side` 1 right of the line, -1 left; `rails`: the rails' top every 2 m, less the
     * station's own level
     * @param {RailWay} way
     * @param {number} mid
     * @param {number} half
     * @param {number} side
     * @param {number} gap
     * @param {number} wide
     * @param {Float32Array} rails
     * @param {number} east
     * @param {number} north
     * @param {Float32Array} slab
     */
    constructor(way, mid, half, side, gap, wide, rails, east, north, slab) {
        _assertClass(way, RailWay);
        const ptr0 = passArrayF32ToWasm0(rails, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(slab, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.stage_new(way.__wbg_ptr, mid, half, side, gap, wide, ptr0, len0, east, north, ptr1, len1);
        this.__wbg_ptr = ret;
        StageFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @returns {Int8Array}
     */
    normals() {
        const ret = wasm.stage_normals(this.__wbg_ptr);
        var v1 = getArrayI8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * @returns {Float32Array}
     */
    places() {
        const ret = wasm.stage_places(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Uint16Array}
     */
    spots() {
        const ret = wasm.stage_spots(this.__wbg_ptr);
        var v1 = getArrayU16FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 2, 2);
        return v1;
    }
    /**
     * @returns {Uint8Array}
     */
    tints() {
        const ret = wasm.stage_tints(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
}
if (Symbol.dispose) Stage.prototype[Symbol.dispose] = Stage.prototype.free;

export class StationWork {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        StationWorkFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_stationwork_free(ptr, 0);
    }
    /**
     * whether one of `r` round there is in a wall, a counter, a seat
     * @param {number} x
     * @param {number} y
     * @param {number} r
     * @returns {boolean}
     */
    blocked(x, y, r) {
        const ret = wasm.stationwork_blocked(this.__wbg_ptr, x, y, r);
        return ret !== 0;
    }
    /**
     * Who is in the station at `hour`, as the street's simulation takes who stands and sits at the market's stands (accra-sim hawk.rs STAND_F): a clerk at each ticket window, one behind
     * the cafe's counter, people at the machines, on the benches and the seats, and with `wait` along the platform (without: those who board stand there, boarding.rs). Its middle at `e`, `n`, `u`, turned `a`; `key` its people's own, 64 apart
     * @param {number} e
     * @param {number} n
     * @param {number} u
     * @param {number} a
     * @param {number} key
     * @param {number} hour
     * @param {number} share
     * @param {boolean} wait
     * @returns {Float32Array}
     */
    crowd(e, n, u, a, key, hour, share, wait) {
        const ret = wasm.stationwork_crowd(this.__wbg_ptr, e, n, u, a, key, hour, share, wait);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * a hand on a door before one (who looks along `fx`, `fy`): whether there was one, 1 opened, 2 shut
     * @param {number} x
     * @param {number} y
     * @param {number} fx
     * @param {number} fy
     * @returns {number}
     */
    door(x, y, fx, fy) {
        const ret = wasm.stationwork_door(this.__wbg_ptr, x, y, fx, fy);
        return ret >>> 0;
    }
    /**
     * @param {number} x
     * @param {number} y
     * @param {number} fx
     * @param {number} fy
     * @returns {number}
     */
    door_near(x, y, fx, fy) {
        const ret = wasm.stationwork_door_near(this.__wbg_ptr, x, y, fx, fy);
        return ret;
    }
    /**
     * an eye that flies at `x`, `y`, `z`: the doors open for it as for a walker, and shut after it
     * @param {number} x
     * @param {number} y
     * @param {number} z
     */
    eye(x, y, z) {
        wasm.stationwork_eye(this.__wbg_ptr, x, y, z);
    }
    /**
     * @param {number} x
     * @param {number} y
     * @returns {number}
     */
    floor(x, y) {
        const ret = wasm.stationwork_floor(this.__wbg_ptr, x, y);
        return ret;
    }
    /**
     * @param {number} k
     * @param {number} y
     */
    gate_for(k, y) {
        wasm.stationwork_gate_for(this.__wbg_ptr, k, y);
    }
    /**
     * a box in each lane whose gate is shut (accra-phys movers.rs MOVER_REC: east, north, its middle's height, half sizes along, up and across, turn, rise, 1 there or 0 not), for a
     * station as `solids` has it: nobody walks through a gate that has not let them
     * @param {number} e
     * @param {number} n
     * @param {number} u
     * @param {number} a
     * @returns {Float64Array}
     */
    gates(e, n, u, a) {
        const ret = wasm.stationwork_gates(this.__wbg_ptr, e, n, u, a);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * @returns {number}
     */
    heard() {
        const ret = wasm.stationwork_heard(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {Uint8Array}
     */
    kinds() {
        const ret = wasm.stationwork_kinds(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * which lanes stand open, as bits
     * @returns {number}
     */
    lanes() {
        const ret = wasm.stationwork_lanes(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    leaves() {
        const ret = wasm.stationwork_leaves(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * each leaf's place: sixteen floats, three's axes, in the station's own way
     * @returns {number}
     */
    leaves_ptr() {
        const ret = wasm.stationwork_leaves_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * which leaves show red, by their numbers in the list, as bits: a cubicle taken, or shut with the walker in it
     * @returns {bigint}
     */
    locked() {
        const ret = wasm.stationwork_locked(this.__wbg_ptr);
        return BigInt.asUintN(64, ret);
    }
    /**
     * what is in reach and looked at: its number, or -1
     * @param {number} x
     * @param {number} y
     * @param {number} fx
     * @param {number} fy
     * @returns {number}
     */
    near(x, y, fx, fy) {
        const ret = wasm.stationwork_near(this.__wbg_ptr, x, y, fx, fy);
        return ret;
    }
    /**
     * @param {Float32Array} stops
     * @param {Float32Array} doors
     * @param {Float32Array} spots
     * @param {number} half
     * @param {number} wide
     */
    constructor(stops, doors, spots, half, wide) {
        const ptr0 = passArrayF32ToWasm0(stops, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(doors, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF32ToWasm0(spots, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ret = wasm.stationwork_new(ptr0, len0, ptr1, len1, ptr2, len2, half, wide);
        this.__wbg_ptr = ret;
        StationWorkFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * a lane's gate opened to one who may pass
     * @param {number} lane
     */
    pass(lane) {
        wasm.stationwork_pass(this.__wbg_ptr, lane);
    }
    /**
     * The station for its passengers: its middle at `e`, `n`, `u`, turned `a`; `key` its own; `busy` how full it is (0 to 1). Then the gates' line and each lane's middle, how many sliding doors and
     * where, the plan's columns, rows, first corner and square, and of each square the floor's height, or 99 where nobody can stand
     * @param {number} e
     * @param {number} n
     * @param {number} u
     * @param {number} a
     * @param {number} key
     * @param {number} hour
     * @param {number} share
     * @returns {Float32Array}
     */
    plan(e, n, u, a, key, hour, share) {
        const ret = wasm.stationwork_plan(this.__wbg_ptr, e, n, u, a, key, hour, share);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * a click along a ray (in the station's own axes): the nearest leaf it meets within `far`. -1 none, 1 opened, 2 shut, 3 slid, 10 and over: a gate of that lane, which is not opened by it
     * @param {number} ox
     * @param {number} oy
     * @param {number} oz
     * @param {number} dx
     * @param {number} dy
     * @param {number} dz
     * @param {number} far
     * @returns {number}
     */
    press(ox, oy, oz, dx, dy, dz, far) {
        const ret = wasm.stationwork_press(this.__wbg_ptr, ox, oy, oz, dx, dy, dz, far);
        return ret;
    }
    /**
     * which lanes are shut fast, as bits
     * @returns {number}
     */
    shut() {
        const ret = wasm.stationwork_shut(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the street's people at its doors (accra-sim board.rs): the sliding door `k` held open for one who comes by, or lane `k`'s gate opened to one who stands at `y`
     * @param {number} k
     */
    slide_for(k) {
        wasm.stationwork_slide_for(this.__wbg_ptr, k);
    }
    /**
     * what of it stops a person or a car in the game (wasm/accra-phys statics.rs PRIM_REC, in the city's metres), for its middle at `e`, `n`, `u`, turned `a` rad: its walls and counters, and its
     * floors as boxes, the slopes in steps of a few centimetres. Its doors are not among them: they open for whoever comes
     * @param {number} e
     * @param {number} n
     * @param {number} u
     * @param {number} a
     * @returns {Float32Array}
     */
    solids(e, n, u, a) {
        const ret = wasm.stationwork_solids(this.__wbg_ptr, e, n, u, a);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the doors and gates `dt` on; how many leaves moved
     * @param {number} dt
     * @returns {number}
     */
    step(dt) {
        const ret = wasm.stationwork_step(this.__wbg_ptr, dt);
        return ret >>> 0;
    }
    /**
     * a cubicle (the nth of them) taken by somebody, or free again: its door shut and locked
     * @param {number} nth
     * @param {boolean} on
     */
    take(nth, on) {
        wasm.stationwork_take(this.__wbg_ptr, nth, on);
    }
    /**
     * @returns {Float32Array}
     */
    take_heard() {
        const ret = wasm.stationwork_take_heard(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * a walker of `r` round goes `dx`, `dy`: where to, and the floor there; a hinged door walked into swings open before them. `edge`: kept from stepping off the platform
     * @param {number} x
     * @param {number} y
     * @param {number} dx
     * @param {number} dy
     * @param {number} r
     * @param {boolean} edge
     * @returns {Float32Array}
     */
    walk(x, y, dx, dy, r, edge) {
        const ret = wasm.stationwork_walk(this.__wbg_ptr, x, y, dx, dy, r, edge);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
}
if (Symbol.dispose) StationWork.prototype[Symbol.dispose] = StationWork.prototype.free;

/**
 * what the trains' lamps light this frame (lamps.rs); read where it lies
 */
export class TrainLamps {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        TrainLampsFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_trainlamps_free(ptr, 0);
    }
    /**
     * @param {number} x
     * @param {number} y
     * @param {number} z
     */
    begin(x, y, z) {
        wasm.trainlamps_begin(this.__wbg_ptr, x, y, z);
    }
    /**
     * @param {boolean} red
     * @param {number} front
     * @param {boolean} lit
     * @param {number} left
     * @param {number} right
     */
    car(red, front, lit, left, right) {
        wasm.trainlamps_car(this.__wbg_ptr, red, front, lit, left, right);
    }
    /**
     * @returns {number}
     */
    count() {
        const ret = wasm.trainlamps_count(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    lights() {
        const ret = wasm.trainlamps_lights(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    matrix() {
        const ret = wasm.trainlamps_matrix(this.__wbg_ptr);
        return ret >>> 0;
    }
    constructor() {
        const ret = wasm.trainlamps_new();
        this.__wbg_ptr = ret;
        TrainLampsFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
}
if (Symbol.dispose) TrainLamps.prototype[Symbol.dispose] = TrainLamps.prototype.free;

/**
 * what is heard of a train this frame (sounds.rs); read where it lies
 */
export class TrainSounds {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        TrainSoundsFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_trainsounds_free(ptr, 0);
    }
    /**
     * where its two cars' matrices go
     * @returns {number}
     */
    cars() {
        const ret = wasm.trainsounds_cars(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    engines() {
        const ret = wasm.trainsounds_engines(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    hear() {
        const ret = wasm.trainsounds_hear(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} kind
     * @param {number} to
     */
    level(kind, to) {
        wasm.trainsounds_level(this.__wbg_ptr, kind, to);
    }
    constructor() {
        const ret = wasm.trainsounds_new();
        this.__wbg_ptr = ret;
        TrainSoundsFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * how long the rails it runs on are, bolted end to end (m); 0: welded
     * @param {number} long
     */
    rails(long) {
        wasm.trainsounds_rails(this.__wbg_ptr, long);
    }
    /**
     * @returns {number}
     */
    runs() {
        const ret = wasm.trainsounds_runs(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    shots() {
        const ret = wasm.trainsounds_shots(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {Driving} of
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} rx
     * @param {number} ry
     * @param {number} rz
     * @param {number} dt
     * @returns {number}
     */
    step(of, x, y, z, rx, ry, rz, dt) {
        _assertClass(of, Driving);
        const ret = wasm.trainsounds_step(this.__wbg_ptr, of.__wbg_ptr, x, y, z, rx, ry, rz, dt);
        return ret >>> 0;
    }
    /**
     * the sound `test_names` has at `k`, alone; 99: enough
     * @param {number} k
     */
    test(k) {
        wasm.trainsounds_test(this.__wbg_ptr, k);
    }
}
if (Symbol.dispose) TrainSounds.prototype[Symbol.dispose] = TrainSounds.prototype.free;

/**
 * where a train stands and how it is drawn (stand.rs): the page writes `input`, steps, and reads the rest where it lies
 */
export class TrainStand {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        TrainStandFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_trainstand_free(ptr, 0);
    }
    /**
     * @returns {number}
     */
    bogies() {
        const ret = wasm.trainstand_bogies(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * where both cars' matrices go for `door`
     * @returns {number}
     */
    both() {
        const ret = wasm.trainstand_both(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    cars() {
        const ret = wasm.trainstand_cars(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the door under the view's (x, y): 8 x the car + the door, -1 none (`cam`: the camera's matrix; its half height a metre off; its width over its height)
     * @param {Driving} of
     * @param {Float32Array} cam
     * @param {number} x
     * @param {number} y
     * @param {number} tall
     * @param {number} wide
     * @param {number} reach
     * @returns {number}
     */
    door(of, cam, x, y, tall, wide, reach) {
        _assertClass(of, Driving);
        const ptr0 = passArrayF32ToWasm0(cam, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.trainstand_door(this.__wbg_ptr, of.__wbg_ptr, ptr0, len0, x, y, tall, wide, reach);
        return ret;
    }
    /**
     * @returns {number}
     */
    input() {
        const ret = wasm.trainstand_input(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} a
     * @param {number} b
     * @param {number} c
     * @param {number} d
     */
    constructor(a, b, c, d) {
        const ret = wasm.trainstand_new(a, b, c, d);
        this.__wbg_ptr = ret;
        TrainStandFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * a car whose joint is at one place and whose nose is towards the other: its matrix
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} tx
     * @param {number} ty
     * @param {number} tz
     * @returns {number}
     */
    one(x, y, z, tx, ty, tz) {
        const ret = wasm.trainstand_one(this.__wbg_ptr, x, y, z, tx, ty, tz);
        return ret >>> 0;
    }
    step() {
        wasm.trainstand_step(this.__wbg_ptr);
    }
}
if (Symbol.dispose) TrainStand.prototype[Symbol.dispose] = TrainStand.prototype.free;

/**
 * A train seen from outside: from behind it, or by the cinematic camera (wasm/accra-cine). For its driver and for whoever rides in it
 */
export class TrainView {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        TrainViewFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_trainview_free(ptr, 0);
    }
    constructor() {
        const ret = wasm.trainview_new();
        this.__wbg_ptr = ret;
        TrainViewFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    reset() {
        wasm.trainview_reset(this.__wbg_ptr);
    }
    /**
     * @returns {number}
     */
    shot() {
        const ret = wasm.trainview_shot(this.__wbg_ptr);
        return ret;
    }
    /**
     * its middle (three's), the way its driven end points, its speed that way (m/s), its whole length; `look`: the player's own turn, round and up. The camera's matrix goes to `view_ptr`, its field of view (degrees) after it
     * @param {boolean} film
     * @param {any} lands
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} dx
     * @param {number} dy
     * @param {number} dz
     * @param {number} speed
     * @param {number} long
     * @param {number} round
     * @param {number} up
     * @param {number} zoom
     * @param {number} dt
     */
    step(film, lands, x, y, z, dx, dy, dz, speed, long, round, up, zoom, dt) {
        wasm.trainview_step(this.__wbg_ptr, film, lands, x, y, z, dx, dy, dz, speed, long, round, up, zoom, dt);
    }
    /**
     * @returns {number}
     */
    view_ptr() {
        const ret = wasm.trainview_view_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
}
if (Symbol.dispose) TrainView.prototype[Symbol.dispose] = TrainView.prototype.free;

/**
 * @returns {string}
 */
export function cab_keys() {
    let deferred1_0;
    let deferred1_1;
    try {
        const ret = wasm.cab_keys();
        deferred1_0 = ret[0];
        deferred1_1 = ret[1];
        return getStringFromWasm0(ret[0], ret[1]);
    } finally {
        wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
    }
}

/**
 * @returns {string}
 */
export function control_names() {
    let deferred1_0;
    let deferred1_1;
    try {
        const ret = wasm.control_names();
        deferred1_0 = ret[0];
        deferred1_1 = ret[1];
        return getStringFromWasm0(ret[0], ret[1]);
    } finally {
        wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
    }
}

/**
 * @returns {Float32Array}
 */
export function control_ranges() {
    const ret = wasm.control_ranges();
    var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v1;
}

/**
 * how a crossing is guarded: 0 not at all, 1 half barriers with lights, 2 barriers right across with lights, 3 the old hand barriers, 4 lights alone
 * (a number each in rows of six: kind, boom's length, east, north, heading (rad from east), and 1 where it moves or is lit with the crossing)
 * @param {RailWay} way
 * @param {number} s
 * @param {number} wide
 * @param {number} turn
 * @param {number} guard
 * @param {boolean} signs
 * @param {boolean} stops
 * @param {number} posts
 * @param {number} away
 * @param {number} before
 * @param {number} after
 * @returns {Float64Array}
 */
export function crossing_gear(way, s, wide, turn, guard, signs, stops, posts, away, before, after) {
    _assertClass(way, RailWay);
    const ret = wasm.crossing_gear(way.__wbg_ptr, s, wide, turn, guard, signs, stops, posts, away, before, after);
    var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
    return v1;
}

/**
 * The road put down with a crossing, `reach` m each way: a corner every 6 m along so that it lies down on uneven ground. How many corners its ring has, the corners; then each marking: 0 a
 * dash down its middle between one track and the next, 1 a stop line (each comes up on its right: Ghana drives on the right), which side it is on, its number there, and its two ends.
 * `turn` rad from square to the track; `met`: the other tracks along it; `lines` 1: dashes, 2: stop lines
 * @param {number} x
 * @param {number} y
 * @param {number} heading
 * @param {number} turn
 * @param {number} wide
 * @param {number} reach
 * @param {Float64Array} met
 * @param {number} lines
 * @returns {Float64Array}
 */
export function crossing_road(x, y, heading, turn, wide, reach, met, lines) {
    const ptr0 = passArrayF64ToWasm0(met, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.crossing_road(x, y, heading, turn, wide, reach, ptr0, len0, lines);
    var v2 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
    return v2;
}

/**
 * the desk's words, and its controls' names, ranges and the driver's eye, for the page
 * @returns {string}
 */
export function desk_words() {
    let deferred1_0;
    let deferred1_1;
    try {
        const ret = wasm.desk_words();
        deferred1_0 = ret[0];
        deferred1_1 = ret[1];
        return getStringFromWasm0(ret[0], ret[1]);
    } finally {
        wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
    }
}

/**
 * @returns {string}
 */
export function door_names() {
    let deferred1_0;
    let deferred1_1;
    try {
        const ret = wasm.door_names();
        deferred1_0 = ret[0];
        deferred1_1 = ret[1];
        return getStringFromWasm0(ret[0], ret[1]);
    } finally {
        wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
    }
}

/**
 * @returns {Float32Array}
 */
export function driver_eye() {
    const ret = wasm.driver_eye();
    var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v1;
}

/**
 * how far past its own track a crossing's gates stand, before and after it: beyond tracks laid close beside (up to 30 m). `met`: how far along the road each other track is
 * @param {Float64Array} met
 * @returns {Float64Array}
 */
export function gates_past(met) {
    const ptr0 = passArrayF64ToWasm0(met, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.gates_past(ptr0, len0);
    var v2 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
    return v2;
}

/**
 * @returns {string}
 */
export function lock_words() {
    let deferred1_0;
    let deferred1_1;
    try {
        const ret = wasm.lock_words();
        deferred1_0 = ret[0];
        deferred1_1 = ret[1];
        return getStringFromWasm0(ret[0], ret[1]);
    } finally {
        wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
    }
}

/**
 * a piece of track's loose stones: `len` m long, `n` of them (stones.rs)
 * @param {number} len
 * @param {number} n
 * @param {number} seed
 * @returns {Mesh}
 */
export function loose_stones(len, n, seed) {
    const ret = wasm.loose_stones(len, n, seed);
    return Mesh.__wrap(ret);
}

/**
 * @param {boolean} joint
 * @param {number} level
 * @returns {Model}
 */
export function pesa_bogie(joint, level) {
    const ret = wasm.pesa_bogie(joint, level);
    return Model.__wrap(ret);
}

/**
 * a car of unit 002 at a level: its solid, then its glass
 * @param {boolean} red
 * @param {number} level
 * @returns {Model[]}
 */
export function pesa_car(red, level) {
    const ret = wasm.pesa_car(red, level);
    var v1 = getArrayJsValueFromWasm0(ret[0], ret[1]);
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v1;
}

/**
 * the desk's model at a level, then the ink and glass over it
 * @param {number} level
 * @returns {Model[]}
 */
export function pesa_desk(level) {
    const ret = wasm.pesa_desk(level);
    var v1 = getArrayJsValueFromWasm0(ret[0], ret[1]);
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v1;
}

/**
 * what casts a car's shadow: its third level without its panes, so that the sun comes in through them
 * @param {boolean} red
 * @returns {Model}
 */
export function pesa_shell(red) {
    const ret = wasm.pesa_shell(red);
    return Model.__wrap(ret);
}

/**
 * Where passengers sit, two to each of Kobina's benches: how many, then of each its car (1 the red), x, y to the left, the floor under it, which way it looks (1 the cab), the seat's height; then the floor
 * @returns {Float32Array}
 */
export function rider_places() {
    const ret = wasm.rider_places();
    var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v1;
}

/**
 * a trackside piece's model (`kind`), its boom so long, near (0) or far (1)
 * @param {number} kind
 * @param {number} size
 * @param {number} level
 * @returns {Model}
 */
export function side_piece(kind, size, level) {
    const ret = wasm.side_piece(kind, size, level);
    return Model.__wrap(ret);
}

/**
 * @returns {string}
 */
export function sound_levels() {
    let deferred1_0;
    let deferred1_1;
    try {
        const ret = wasm.sound_levels();
        deferred1_0 = ret[0];
        deferred1_1 = ret[1];
        return getStringFromWasm0(ret[0], ret[1]);
    } finally {
        wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
    }
}

/**
 * the sounds that can be tried, then the kinds that have a level, a line each
 * @returns {string}
 */
export function sound_tests() {
    let deferred1_0;
    let deferred1_1;
    try {
        const ret = wasm.sound_tests();
        deferred1_0 = ret[0];
        deferred1_1 = ret[1];
        return getStringFromWasm0(ret[0], ret[1]);
    } finally {
        wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
    }
}
function __wbg_get_imports() {
    const import0 = {
        __proto__: null,
        __wbg___wbindgen_throw_41e9ee4f547fc59a: function(arg0, arg1) {
            throw new Error(getStringFromWasm0(arg0, arg1));
        },
        __wbg_at_e9d3a2e89d9172c5: function(arg0, arg1, arg2) {
            const ret = arg0.at(arg1, arg2);
            return ret;
        },
        __wbg_model_new: function(arg0) {
            const ret = Model.__wrap(arg0);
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
        "./accra_train_bg.js": import0,
    };
}

const ApproachFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_approach_free(ptr, 1));
const CabHandsFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_cabhands_free(ptr, 1));
const DrivingFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_driving_free(ptr, 1));
const LineLifeFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_linelife_free(ptr, 1));
const LinePackFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_linepack_free(ptr, 1));
const LiveDeskFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_livedesk_free(ptr, 1));
const MeshFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_mesh_free(ptr, 1));
const ModelFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_model_free(ptr, 1));
const PackFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_pack_free(ptr, 1));
const PlantingFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_planting_free(ptr, 1));
const PlatformFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_platform_free(ptr, 1));
const RailWayFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_railway_free(ptr, 1));
const SaloonMakerFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_saloonmaker_free(ptr, 1));
const SeatPickFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_seatpick_free(ptr, 1));
const SideSetFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_sideset_free(ptr, 1));
const StageFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_stage_free(ptr, 1));
const StationWorkFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_stationwork_free(ptr, 1));
const TrainLampsFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_trainlamps_free(ptr, 1));
const TrainSoundsFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_trainsounds_free(ptr, 1));
const TrainStandFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_trainstand_free(ptr, 1));
const TrainViewFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_trainview_free(ptr, 1));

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

function getArrayJsValueFromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    const mem = getDataViewMemory0();
    const result = [];
    for (let i = ptr; i < ptr + 4 * len; i += 4) {
        result.push(wasm.__wbindgen_externrefs.get(mem.getUint32(i, true)));
    }
    wasm.__externref_drop_slice(ptr, len);
    return result;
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
    cachedDataViewMemory0 = null;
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
        module_or_path = new URL('accra_train_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
