/* @ts-self-types="./accra_yard.d.ts" */

/**
 * Every light part of it: what the player is doing at a pump or in a bay, a step at a time (src/services/play.ts asks once a frame)
 */
export class Filling {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        FillingFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_filling_free(ptr, 0);
    }
    constructor() {
        const ret = wasm.filling_new();
        this.__wbg_ptr = ret;
        FillingFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    start() {
        wasm.filling_start(this.__wbg_ptr);
    }
    /**
     * one step: `tank` its size, `share` how full it is now, `seconds` a whole tank takes. Returns what goes in now
     * @param {number} dt
     * @param {boolean} held
     * @param {number} tank
     * @param {number} share
     * @param {number} seconds
     * @returns {number}
     */
    step(dt, held, tank, share, seconds) {
        const ret = wasm.filling_step(this.__wbg_ptr, dt, held, tank, share, seconds);
        return ret;
    }
    /**
     * how fast it runs (of full flow): it opens and shuts over a moment, as a nozzle does
     * @returns {number}
     */
    get flow() {
        const ret = wasm.__wbg_get_filling_flow(this.__wbg_ptr);
        return ret;
    }
    /**
     * what has gone in, in this go (litres or kWh), and the share of the tank there was
     * @returns {number}
     */
    get given() {
        const ret = wasm.__wbg_get_filling_given(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get share() {
        const ret = wasm.__wbg_get_filling_share(this.__wbg_ptr);
        return ret;
    }
    /**
     * how fast it runs (of full flow): it opens and shuts over a moment, as a nozzle does
     * @param {number} arg0
     */
    set flow(arg0) {
        wasm.__wbg_set_filling_flow(this.__wbg_ptr, arg0);
    }
    /**
     * what has gone in, in this go (litres or kWh), and the share of the tank there was
     * @param {number} arg0
     */
    set given(arg0) {
        wasm.__wbg_set_filling_given(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set share(arg0) {
        wasm.__wbg_set_filling_share(this.__wbg_ptr, arg0);
    }
}
if (Symbol.dispose) Filling.prototype[Symbol.dispose] = Filling.prototype.free;

/**
 * a model's buffers, taken once by the page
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
     * @returns {Uint8Array}
     */
    colours() {
        const ret = wasm.model_colours(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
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
     * @returns {Uint8Array}
     */
    kit() {
        const ret = wasm.model_kit(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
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
     * @returns {Float32Array}
     */
    positions() {
        const ret = wasm.model_positions(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Float32Array}
     */
    uvs() {
        const ret = wasm.model_uvs(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
}
if (Symbol.dispose) Model.prototype[Symbol.dispose] = Model.prototype.free;

/**
 * places over the city in cells of 64 m: `near` looks at the few cells a reach touches, `nearest` goes out ring by ring and stops
 */
export class Places {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        PlacesFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_places_free(ptr, 0);
    }
    /**
     * @returns {number}
     */
    count() {
        const ret = wasm.places_count(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the nearest within `reach`, or -1; its distance goes to `out`
     * @param {number} x
     * @param {number} y
     * @param {number} reach
     * @returns {number}
     */
    near(x, y, reach) {
        const ret = wasm.places_near(this.__wbg_ptr, x, y, reach);
        return ret;
    }
    /**
     * the nearest of all: coarse squares of a kilometre outwards, until none further can be nearer
     * @param {number} x
     * @param {number} y
     * @returns {number}
     */
    nearest(x, y) {
        const ret = wasm.places_nearest(this.__wbg_ptr, x, y);
        return ret;
    }
    /**
     * x, y of each (the city's metres)
     * @param {Float32Array} xy
     */
    constructor(xy) {
        const ptr0 = passArrayF32ToWasm0(xy, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.places_new(ptr0, len0);
        this.__wbg_ptr = ret;
        PlacesFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * where the answers are: index, distance, and the same of a second
     * @returns {number}
     */
    out_ptr() {
        const ret = wasm.places_out_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * every one within `reach`, nearest first, `cap` at most
     * @param {number} x
     * @param {number} y
     * @param {number} reach
     * @param {number} cap
     * @returns {Uint32Array}
     */
    within(x, y, reach, cap) {
        const ret = wasm.places_within(this.__wbg_ptr, x, y, reach, cap);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
}
if (Symbol.dispose) Places.prototype[Symbol.dispose] = Places.prototype.free;

/**
 * every station's parts, for what a click in the editor is on. Two steps, for the ground is another module's: which boxes the ray passes near, then, told the ground under each, the first it meets
 */
export class StationPick {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        StationPickFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_stationpick_free(ptr, 0);
    }
    /**
     * the station whose ground a place is on, -1 none
     * @param {number} x
     * @param {number} y
     * @returns {number}
     */
    ground(x, y) {
        const ret = wasm.stationpick_ground(this.__wbg_ptr, x, y);
        return ret;
    }
    /**
     * of those (`of`, and the ground under each), the first the ray meets: station, part, which, how far; nothing: none
     * @param {Float64Array} ray
     * @param {Uint32Array} of
     * @param {Float64Array} ground
     * @returns {Float64Array}
     */
    hit(ray, of, ground) {
        const ptr0 = passArrayF64ToWasm0(ray, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(of, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF64ToWasm0(ground, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ret = wasm.stationpick_hit(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2);
        var v4 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v4;
    }
    /**
     * the boxes the ray may meet: their number, x, y each
     * @param {number} ox
     * @param {number} oy
     * @param {number} dx
     * @param {number} dy
     * @returns {Float64Array}
     */
    near(ox, oy, dx, dy) {
        const ret = wasm.stationpick_near(this.__wbg_ptr, ox, oy, dx, dy);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * `ends`: where each station's outline of its ground ends in `rings` (x, y one after another), in numbers
     * @param {Float64Array} rows
     * @param {Float64Array} rings
     * @param {Uint32Array} ends
     */
    constructor(rows, rings, ends) {
        const ptr0 = passArrayF64ToWasm0(rows, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF64ToWasm0(rings, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray32ToWasm0(ends, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ret = wasm.stationpick_new(ptr0, len0, ptr1, len1, ptr2, len2);
        this.__wbg_ptr = ret;
        StationPickFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
}
if (Symbol.dispose) StationPick.prototype[Symbol.dispose] = StationPick.prototype.free;

/**
 * @returns {Model}
 */
export function charger_model() {
    const ret = wasm.charger_model();
    return Model.__wrap(ret);
}

/**
 * @param {Float64Array} row
 * @returns {Float32Array}
 */
export function charger_place(row) {
    const ptr0 = passArrayF64ToWasm0(row, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.charger_place(ptr0, len0);
    var v2 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v2;
}

/**
 * one of the things about a forecourt (accra-fuel station.rs `Thing`: 1 the fire point, 2 a bin, 3 the oil, 4 a cone, 5 air and water), and what is written on the last
 * @param {number} kind
 * @param {number} company
 * @param {boolean} near
 * @returns {Model}
 */
export function forecourt_model(kind, company, near) {
    const ret = wasm.forecourt_model(kind, company, near);
    return Model.__wrap(ret);
}

/**
 * @returns {Model}
 */
export function forecourt_signs() {
    const ret = wasm.forecourt_signs();
    return Model.__wrap(ret);
}

/**
 * What stands on the forecourts of these stations (rows as src/fuel/row.ts writes them): which station, what (0 a pump), its company, x, y, the way it faces (degrees), how high
 * over the ground there, how worn
 * @param {Float64Array} rows
 * @returns {Float32Array}
 */
export function forecourts(rows) {
    const ptr0 = passArrayF64ToWasm0(rows, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.forecourts(ptr0, len0);
    var v2 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v2;
}

/**
 * how far a place is from a vehicle's own box (0 within it), and which side of it: the vehicle at x, y, its nose along `h` (rad, clockwise from north)
 * @param {number} px
 * @param {number} py
 * @param {number} x
 * @param {number} y
 * @param {number} h
 * @param {number} long
 * @param {number} wide
 * @returns {number}
 */
export function from_box(px, py, x, y, h, long, wide) {
    const ret = wasm.from_box(px, py, x, y, h, long, wide);
    return ret;
}

/**
 * how a vehicle stands in a bay: 1 in it (its middle inside the lines, along them within 35 degrees, either way round), else 0. The yard at yx, yy, its
 * heading `yh` (rad)
 * @param {number} x
 * @param {number} y
 * @param {number} h
 * @param {number} yx
 * @param {number} yy
 * @param {number} yh
 * @returns {boolean}
 */
export function in_bay(x, y, h, yx, yy, yh) {
    const ret = wasm.in_bay(x, y, h, yx, yy, yh);
    return ret !== 0;
}

/**
 * How a yard lies on its ground: the plane through the heights of a grid of points, lifted until nothing of the ground
 * shows through by more than `over`. `h`: heights, row by row, n across (x, along the road) and m back. Returns the height
 * at the middle, how it rises along x and along z, and the most the ground is below it.
 * @param {Float32Array} h
 * @param {number} n
 * @param {number} m
 * @param {number} w
 * @param {number} d
 * @param {number} over
 * @returns {Float32Array}
 */
export function lie(h, n, m, w, d, over) {
    const ptr0 = passArrayF32ToWasm0(h, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.lie(ptr0, len0, n, m, w, d, over);
    var v2 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v2;
}

/**
 * a company's pump (src/fuel/atlas.ts COMPANIES, in order): 0 all of it, 1 from across the forecourt, 2 its boxes
 * @param {number} company
 * @param {number} level
 * @returns {Model}
 */
export function pump_model(company, level) {
    const ret = wasm.pump_model(company, level);
    return Model.__wrap(ret);
}

/**
 * its pictures, in the sheet of signs (public/textures/fuel-signs.ktx2): the computer's face and the company's mark
 * @param {number} company
 * @returns {Model}
 */
export function pump_signs(company) {
    const ret = wasm.pump_signs(company);
    return Model.__wrap(ret);
}

/**
 * The solid things of the yards within a square (the city's metres), in the stands' records: the worker adds the ground's
 * height at the yard's middle. `yards`: x, y, heading (rad, clockwise from north, towards the road), trade, and how high its slab lies over the ground there
 * @param {Float32Array} yards
 * @param {number} x0
 * @param {number} y0
 * @param {number} x1
 * @param {number} y1
 * @returns {Float32Array}
 */
export function solid(yards, x0, y0, x1, y1) {
    const ptr0 = passArrayF32ToWasm0(yards, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.solid(ptr0, len0, x0, y0, x1, y1);
    var v2 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v2;
}

/**
 * Where a vehicle stands at each side of each dispenser: x, y and the way it may face (rad), two a dispenser. `d`: x, y, the way
 * one face looks (rad); `out`: from the dispenser's middle to the vehicle's
 * @param {Float32Array} d
 * @param {number} out
 * @returns {Float32Array}
 */
export function stands(d, out) {
    const ptr0 = passArrayF32ToWasm0(d, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.stands(ptr0, len0, out);
    var v2 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v2;
}

/**
 * a station's parts as boxes, for the editor's outline
 * @param {Float64Array} row
 * @returns {Float64Array}
 */
export function station_boxes(row) {
    const ptr0 = passArrayF64ToWasm0(row, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.station_boxes(ptr0, len0);
    var v2 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
    return v2;
}

/**
 * the bay: the middle of where a vehicle stands (x, z), its clear width, its depth
 * @returns {Float32Array}
 */
export function yard_bay() {
    const ret = wasm.yard_bay();
    var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v1;
}

/**
 * the shed's tubes: x, up, z of each
 * @returns {Float32Array}
 */
export function yard_lamps() {
    const ret = wasm.yard_lamps();
    var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v1;
}

/**
 * a yard of a trade (yard.rs: 0 vulcanizer, 1 spraying, 2 car wash, 3 engine works), near or from afar
 * @param {number} kind
 * @param {boolean} near
 * @returns {Model}
 */
export function yard_model(kind, near) {
    const ret = wasm.yard_model(kind, near);
    return Model.__wrap(ret);
}

/**
 * where the shop of a trade stands: x, z, half its width and depth, its height
 * @param {number} kind
 * @returns {Float32Array}
 */
export function yard_shop(kind) {
    const ret = wasm.yard_shop(kind);
    var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v1;
}

/**
 * its painted signs, one geometry for all four trades
 * @returns {Model}
 */
export function yard_signs() {
    const ret = wasm.yard_signs();
    return Model.__wrap(ret);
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
        "./accra_yard_bg.js": import0,
    };
}

const FillingFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_filling_free(ptr, 1));
const ModelFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_model_free(ptr, 1));
const PlacesFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_places_free(ptr, 1));
const StationPickFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_stationpick_free(ptr, 1));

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
    cachedInt8ArrayMemory0 = null;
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
        module_or_path = new URL('accra_yard_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
