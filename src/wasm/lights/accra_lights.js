/* @ts-self-types="./accra_lights.d.ts" */

/**
 * a shape's arrays, asked for once at load
 */
export class LampShape {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        LampShapeFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_lampshape_free(ptr, 0);
    }
    /**
     * @returns {Uint8Array}
     */
    col() {
        const ret = wasm.lampshape_col(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * @returns {Int16Array}
     */
    ext() {
        const ret = wasm.lampshape_ext(this.__wbg_ptr);
        var v1 = getArrayI16FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 2, 2);
        return v1;
    }
    /**
     * @returns {Uint16Array}
     */
    idx() {
        const ret = wasm.lampshape_idx(this.__wbg_ptr);
        var v1 = getArrayU16FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 2, 2);
        return v1;
    }
    /**
     * @param {number} shape_no
     * @param {number} level
     */
    constructor(shape_no, level) {
        const ret = wasm.lampshape_new(shape_no, level);
        this.__wbg_ptr = ret;
        LampShapeFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @returns {Int8Array}
     */
    nrm() {
        const ret = wasm.lampshape_nrm(this.__wbg_ptr);
        var v1 = getArrayI8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * @returns {Float32Array}
     */
    pos() {
        const ret = wasm.lampshape_pos(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
}
if (Symbol.dispose) LampShape.prototype[Symbol.dispose] = LampShape.prototype.free;

export class Lamps {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        LampsFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_lamps_free(ptr, 0);
    }
    /**
     * @returns {number}
     */
    get beams() {
        const ret = wasm.__wbg_get_lamps_beams(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the pass's entries written by the last frame's call, and how many of the chosen have a beam
     * @returns {number}
     */
    get passed() {
        const ret = wasm.__wbg_get_lamps_passed(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the pass's block (ENTRY floats an entry, `passed` of them)
     * @returns {number}
     */
    block_ptr() {
        const ret = wasm.lamps_block_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * They are in: `n` of them, the snapshot's origin (east, north); `beams` false: none shows its beam
     * @param {number} n
     * @param {number} ox
     * @param {number} oy
     * @param {boolean} beams
     */
    chosen(n, ox, oy, beams) {
        wasm.lamps_chosen(this.__wbg_ptr, n, ox, oy, beams);
    }
    /**
     * Once a frame at night: every chosen vehicle's lamps where they are now (`alpha`: how far between its two places),
     * among `lights`' moving lights from the `at`th on, two head lamps (one on a motorbike, one for both far off) and the
     * tail lamps as one; and into the pass's block the ones whose beam shows. How many lights were written.
     * `reach`: the head lamps' reach as a share of their look's length (Quality.lightsBeamReach)
     * @param {Lights} lights
     * @param {number} at
     * @param {number} alpha
     * @param {number} haze
     * @param {number} reach
     * @returns {number}
     */
    light(lights, at, alpha, haze, reach) {
        _assertClass(lights, Lights);
        const ret = wasm.lamps_light(this.__wbg_ptr, lights.__wbg_ptr, at, alpha, haze, reach);
        return ret >>> 0;
    }
    /**
     * How model `m`'s head lamps light (src/npc/headlights.ts HeadlightLook: the same names and units)
     * @param {number} m
     * @param {number} length
     * @param {number} spread
     * @param {number} spread_v
     * @param {number} aim
     * @param {number} intensity
     * @param {number} warmth
     * @param {number} haze
     */
    look(m, length, spread, spread_v, aim, intensity, warmth, haze) {
        wasm.lamps_look(this.__wbg_ptr, m, length, spread, spread_v, aim, intensity, warmth, haze);
    }
    /**
     * `room`: entries of the night light pass's block (0: no pass)
     * @param {number} room
     * @param {number} merge_at
     */
    constructor(room, merge_at) {
        const ret = wasm.lamps_new(room, merge_at);
        this.__wbg_ptr = ret;
        LampsFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * The same with no local lights: every chosen vehicle in the pass's block, which lights the surfaces too
     * @param {number} alpha
     * @param {number} haze
     */
    pass_only(alpha, haze) {
        wasm.lamps_pass_only(this.__wbg_ptr, alpha, haze);
    }
    /**
     * checking: model `m`'s head lamps and tail lamps, five numbers each
     * @param {number} m
     * @returns {Float32Array}
     */
    placed(m) {
        const ret = wasm.lamps_placed(this.__wbg_ptr, m);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * Where every model's lamps are: `found`, FOUND numbers a model, as its geometry has them (wasm/accra-cars `lamps`), and a
     * guess from its size (`sizes`, `heights`) for one with none
     * @param {Float32Array} found
     * @param {Float32Array} sizes
     * @param {Float32Array} heights
     */
    places(found, sizes, heights) {
        const ptr0 = passArrayF32ToWasm0(found, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(sizes, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF32ToWasm0(heights, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        wasm.lamps_places(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2);
    }
    /**
     * where a new snapshot's chosen vehicles go (SEL floats each)
     * @returns {number}
     */
    sel_ptr() {
        const ret = wasm.lamps_sel_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} arg0
     */
    set beams(arg0) {
        wasm.__wbg_set_lamps_beams(this.__wbg_ptr, arg0);
    }
    /**
     * the pass's entries written by the last frame's call, and how many of the chosen have a beam
     * @param {number} arg0
     */
    set passed(arg0) {
        wasm.__wbg_set_lamps_passed(this.__wbg_ptr, arg0);
    }
}
if (Symbol.dispose) Lamps.prototype[Symbol.dispose] = Lamps.prototype.free;

export class Lights {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        LightsFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_lights_free(ptr, 0);
    }
    /**
     * @returns {number}
     */
    get kept() {
        const ret = wasm.__wbg_get_lights_kept(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * last frame: candidates looked at, lights kept, static lights known
     * @returns {number}
     */
    get looked() {
        const ret = wasm.__wbg_get_lights_looked(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    cam_ptr() {
        const ret = wasm.lights_cam_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * candela straight ahead of a light of this type (placed.rs DEF) with so many lumens
     * @param {number} kind
     * @param {number} lumens
     * @param {number} full
     * @param {number} gone
     * @returns {number}
     */
    candela(kind, lumens, full, gone) {
        const ret = wasm.lights_candela(this.__wbg_ptr, kind, lumens, full, gone);
        return ret;
    }
    /**
     * @param {number} time
     * @param {number} hour
     */
    clock(time, hour) {
        wasm.lights_clock(this.__wbg_ptr, time, hour);
    }
    /**
     * static lights known
     * @returns {number}
     */
    count() {
        const ret = wasm.lights_count(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * This frame's block from the camera (`cam_ptr`) and `n_dyn` moving lights (lamps.rs `light`); returns the lights kept.
     * @param {number} n_dyn
     * @returns {number}
     */
    frame(n_dyn) {
        const ret = wasm.lights_frame(this.__wbg_ptr, n_dyn);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    jobs() {
        const ret = wasm.lights_jobs(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the views to draw into the atlas before this frame's scene: shadows::JOB floats each
     * @returns {number}
     */
    jobs_ptr() {
        const ret = wasm.lights_jobs_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    lamp_count() {
        const ret = wasm.lights_lamp_count(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    lamp_glow() {
        const ret = wasm.lights_lamp_glow(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    lamp_list() {
        const ret = wasm.lights_lamp_list(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    lamp_origin() {
        const ret = wasm.lights_lamp_origin(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    lamp_rows() {
        const ret = wasm.lights_lamp_rows(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    lamp_runs() {
        const ret = wasm.lights_lamp_runs(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * after the camera and the clock: this frame's lamps (fittings.rs `Fittings::frame`)
     * @param {number} cap
     * @param {number} reach
     * @returns {number}
     */
    lamps(cap, reach) {
        const ret = wasm.lights_lamps(this.__wbg_ptr, cap, reach);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    lamps_known() {
        const ret = wasm.lights_lamps_known(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {boolean}
     */
    lamps_torch() {
        const ret = wasm.lights_lamps_torch(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * The light at a place on a surface facing n, nothing in the way: the total (lux), then the eight lights that give the
     * most, key and lux each. For the editor and the agents, on a click, never a frame
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} nx
     * @param {number} ny
     * @param {number} nz
     * @param {boolean} night
     * @returns {Float32Array}
     */
    lux_at(x, y, z, nx, ny, nz, night) {
        const ret = wasm.lights_lux_at(this.__wbg_ptr, x, y, z, nx, ny, nz, night);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    constructor() {
        const ret = wasm.lights_new();
        this.__wbg_ptr = ret;
        LightsFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @returns {number}
     */
    out_ptr() {
        const ret = wasm.lights_out_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * an owner's records as they were sent (measuring only: the page leaves a kind of light out and gives it back)
     * @param {number} owner
     * @returns {Float32Array}
     */
    owner_recs(owner) {
        const ret = wasm.lights_owner_recs(this.__wbg_ptr, owner);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * (look-dev: lamps held where they were put, tools/signs/signshots.mjs) records among this frame's moving lights, from
     * place `at` on; how many went in
     * @param {number} at
     * @param {Float32Array} recs
     * @returns {number}
     */
    put_dyn(at, recs) {
        const ptr0 = passArrayF32ToWasm0(recs, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.lights_put_dyn(this.__wbg_ptr, at, ptr0, len0);
        return ret >>> 0;
    }
    /**
     * @param {number} owner
     */
    remove_owner(owner) {
        wasm.lights_remove_owner(this.__wbg_ptr, owner);
    }
    /**
     * the lamps are drawn (before any light is set)
     * @param {boolean} on
     */
    set_lamps(on) {
        wasm.lights_set_lamps(this.__wbg_ptr, on);
    }
    /**
     * the lights of one owner (a chunk, a junction, the editor's set), replacing what it had; empty: none
     * @param {number} owner
     * @param {Float32Array} recs
     */
    set_owner(owner, recs) {
        const ptr0 = passArrayF32ToWasm0(recs, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.lights_set_owner(this.__wbg_ptr, owner, ptr0, len0);
    }
    /**
     * an owner's lights from what the editor set (placed.rs DEF floats a light), replacing what it had
     * @param {number} owner
     * @param {Float32Array} defs
     */
    set_placed(owner, defs) {
        const ptr0 = passArrayF32ToWasm0(defs, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.lights_set_placed(this.__wbg_ptr, owner, ptr0, len0);
    }
    /**
     * the shapes, stop planes, behaviours and shadows on: `tiles` in the shadow atlas (0: no shadows), `lights` with a
     * shadow at most, `redraws` of them drawn again a frame at most
     * @param {boolean} on
     * @param {number} tiles
     * @param {number} lights
     * @param {number} redraws
     */
    set_shapes(on, tiles, lights, redraws) {
        wasm.lights_set_shapes(this.__wbg_ptr, on, tiles, lights, redraws);
    }
    /**
     * something that throws a shadow moved within r of here
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} r
     */
    shadow_touch(x, y, z, r) {
        wasm.lights_shadow_touch(this.__wbg_ptr, x, y, z, r);
    }
    /**
     * @returns {number}
     */
    words() {
        const ret = wasm.lights_words(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    words_all() {
        const ret = wasm.lights_words_all(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} arg0
     */
    set kept(arg0) {
        wasm.__wbg_set_lights_kept(this.__wbg_ptr, arg0);
    }
    /**
     * last frame: candidates looked at, lights kept, static lights known
     * @param {number} arg0
     */
    set looked(arg0) {
        wasm.__wbg_set_lights_looked(this.__wbg_ptr, arg0);
    }
}
if (Symbol.dispose) Lights.prototype[Symbol.dispose] = Lights.prototype.free;

/**
 * A hand-built model's lamps (src/gen/landmarkLamps.ts LampRow, ten floats each; a heading that is no number: a bulb, all round)
 * where the model stands: `at` its anchor (east, north), how far the editor moved it (east, north, up), its turn, its scale (east, up, north)
 * @param {Float64Array} rows
 * @param {Float64Array} at
 * @returns {Float32Array}
 */
export function bar_lamps(rows, at) {
    const ptr0 = passArrayF64ToWasm0(rows, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArrayF64ToWasm0(at, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.bar_lamps(ptr0, len0, ptr1, len1);
    var v3 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v3;
}

/**
 * The fuel stations' canopies: one flood for the lamps of some nine metres of ceiling (wasm/accra-gen fuelfaces.rs station_things, twelve floats a record: x, up, -y, its reach,
 * its candela, how large it is, its kelvin)
 * @param {Float32Array} recs
 * @returns {Float32Array}
 */
export function canopy_lamps(recs) {
    const ptr0 = passArrayF32ToWasm0(recs, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.canopy_lamps(ptr0, len0);
    var v2 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v2;
}

/**
 * The face of a mesh nearest a place, within so far of it: its nearest point and its normal turned to the place's side (six
 * numbers; none: nothing that near). What a lamp of a model is fixed to, in the model editor (src/editor/model/lights.tsx)
 * @param {Float32Array} pos
 * @param {Uint32Array} idx
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @param {number} within
 * @returns {Float64Array}
 */
export function nearest_face(pos, idx, x, y, z, within) {
    const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray32ToWasm0(idx, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.nearest_face(ptr0, len0, ptr1, len1, x, y, z, within);
    var v3 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
    return v3;
}

/**
 * Every signal head's three lenses as lights, each lit while its head shows it (the signals' clock, lib.rs `frame`)
 * @param {Float32Array} heads
 * @returns {Float32Array}
 */
export function signal_lenses(heads) {
    const ptr0 = passArrayF32ToWasm0(heads, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.signal_lenses(ptr0, len0);
    var v2 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v2;
}

/**
 * The lights of a chunk's street furniture (type, x, y, z, heading, variant a prop): each lamp head a spot at its lens, down and a
 * little out over the road. None from one that does not work, nor one knocked down (`knocked`: src/game/broken.ts, six floats each,
 * east, north, .., 1 for one down)
 * @param {Float32Array} props
 * @param {boolean} kit
 * @param {Float32Array} knocked
 * @returns {Float32Array}
 */
export function street_lamps(props, kit, knocked) {
    const ptr0 = passArrayF32ToWasm0(props, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArrayF32ToWasm0(knocked, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.street_lamps(ptr0, len0, kit, ptr1, len1);
    var v3 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v3;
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
        "./accra_lights_bg.js": import0,
    };
}

const LampShapeFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_lampshape_free(ptr, 1));
const LampsFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_lamps_free(ptr, 1));
const LightsFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_lights_free(ptr, 1));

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

function getArrayI8FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getInt8ArrayMemory0().subarray(ptr / 1, ptr / 1 + len);
}

function getArrayU16FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getUint16ArrayMemory0().subarray(ptr / 2, ptr / 2 + len);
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

function passArray32ToWasm0(arg, malloc) {
    const ptr = malloc(arg.length * 4, 4) >>> 0;
    getUint32ArrayMemory0().set(arg, ptr / 4);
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
        module_or_path = new URL('accra_lights_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
