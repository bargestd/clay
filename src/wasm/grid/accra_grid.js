/* @ts-self-types="./accra_grid.d.ts" */

export class Grid {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        GridFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_grid_free(ptr, 0);
    }
    /**
     * each span's lowest clearance (m)
     * @returns {Float32Array}
     */
    clearances() {
        const ret = wasm.grid_clearances(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {number} k
     * @returns {Uint16Array}
     */
    cut_index(k) {
        const ret = wasm.grid_cut_index(this.__wbg_ptr, k);
        var v1 = getArrayU16FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 2, 2);
        return v1;
    }
    /**
     * the near mesh in its lighter cut
     * @param {number} k
     * @returns {Int16Array}
     */
    cut_verts(k) {
        const ret = wasm.grid_cut_verts(this.__wbg_ptr, k);
        var v1 = getArrayI16FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 2, 2);
        return v1;
    }
    /**
     * where each yard's gravel lies, the same way
     * @returns {Float32Array}
     */
    floors() {
        const ret = wasm.grid_floors(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the gantries lines are pulled to: x, y, turn (from east), kind of node (line.rs PORTAL), yard, column (6 floats each)
     * @returns {Float32Array}
     */
    gates() {
        const ret = wasm.grid_gates(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {number} k
     * @returns {number}
     */
    kind_q(k) {
        const ret = wasm.grid_kind_q(this.__wbg_ptr, k);
        return ret;
    }
    /**
     * @returns {number}
     */
    kinds() {
        const ret = wasm.grid_kinds(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the red lamps' places (three's axes)
     * @returns {Float32Array}
     */
    lamps() {
        const ret = wasm.grid_lamps(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * what of it lights, as src/render/lights/records.ts writes a light (20 floats): the yards' floodlights, the tops' red lamps
     * @returns {Float32Array}
     */
    lights() {
        const ret = wasm.grid_lights(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {number} k
     * @returns {Uint16Array}
     */
    mid_index(k) {
        const ret = wasm.grid_mid_index(this.__wbg_ptr, k);
        var v1 = getArrayU16FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 2, 2);
        return v1;
    }
    /**
     * @param {number} k
     * @returns {Int16Array}
     */
    mid_verts(k) {
        const ret = wasm.grid_mid_verts(this.__wbg_ptr, k);
        var v1 = getArrayI16FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 2, 2);
        return v1;
    }
    /**
     * @param {number} k
     * @returns {Uint16Array}
     */
    near_index(k) {
        const ret = wasm.grid_near_index(this.__wbg_ptr, k);
        var v1 = getArrayU16FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 2, 2);
        return v1;
    }
    /**
     * a kind's near mesh, made when it is first near: its vertices (12 bytes each), then `near_index`
     * @param {number} k
     * @returns {Int16Array}
     */
    near_verts(k) {
        const ret = wasm.grid_near_verts(this.__wbg_ptr, k);
        var v1 = getArrayI16FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 2, 2);
        return v1;
    }
    /**
     * how near the nearest of a kind that is seen stands (m)
     * @param {number} k
     * @returns {number}
     */
    nearest(k) {
        const ret = wasm.grid_nearest(this.__wbg_ptr, k);
        return ret;
    }
    constructor() {
        const ret = wasm.grid_new();
        this.__wbg_ptr = ret;
        GridFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * what a ray meets first, a click's: how far along, 1 right on it (0 a few pixels off), its line, its node (-1 a wire). Nothing met: empty
     * @param {number} ox
     * @param {number} oy
     * @param {number} oz
     * @param {number} dx
     * @param {number} dy
     * @param {number} dz
     * @returns {Float32Array}
     */
    pick(ox, oy, oz, dx, dy, dz) {
        const ret = wasm.grid_pick(this.__wbg_ptr, ox, oy, oz, dx, dy, dz);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * what in a yard a ray meets first, a click's: how far along, its yard, its part. Nothing met: empty
     * @param {number} ox
     * @param {number} oy
     * @param {number} oz
     * @param {number} dx
     * @param {number} dy
     * @param {number} dz
     * @returns {Float32Array}
     */
    pick_yard(ox, oy, oz, dx, dy, dz) {
        const ret = wasm.grid_pick_yard(this.__wbg_ptr, ox, oy, oz, dx, dy, dz);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * how far each yard reaches in its own frame: least u and v, most u and v
     * @returns {Float32Array}
     */
    rects() {
        const ret = wasm.grid_rects(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * what is drawn at which level: `view` viewCull.pack's 33 floats; the camera (three's axes); the near reach, the
     * middle one, the towers' far one, the wires' (m)
     * @param {Float32Array} view
     * @param {number} cx
     * @param {number} cy
     * @param {number} cz
     * @param {number} near
     * @param {number} mid
     * @param {number} far
     * @param {number} wires
     * @param {boolean} casts
     */
    select(view, cx, cy, cz, near, mid, far, wires, casts) {
        const ptr0 = passArrayF32ToWasm0(view, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.grid_select(this.__wbg_ptr, ptr0, len0, cx, cy, cz, near, mid, far, wires, casts);
    }
    /**
     * the big transformers' bodies (public/grid/gear.bin), before a yard that has one
     * @param {Uint8Array} b
     */
    set_bodies(b) {
        const ptr0 = passArray8ToWasm0(b, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.grid_set_bodies(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * every line, all of them each time: line.rs HEAD and NODE floats, and each span's ground (SAMPLES)
     * @param {Float32Array} recs
     * @param {Float32Array} ground
     */
    set_lines(recs, ground) {
        const ptr0 = passArrayF32ToWasm0(recs, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(ground, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        wasm.grid_set_lines(this.__wbg_ptr, ptr0, len0, ptr1, len1);
    }
    /**
     * every yard, all of them each time: yard.rs HEAD floats and its EDITs
     * @param {Float32Array} recs
     */
    set_yards(recs) {
        const ptr0 = passArrayF32ToWasm0(recs, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.grid_set_yards(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * what stands in the yards on the ground under each, not at its yard's one height: the ground there, in the order of
     * `things` (none: all at their yard's). What hangs between two goes from the one's height to the other's
     * @param {Float32Array} ground
     */
    settle(ground) {
        const ptr0 = passArrayF32ToWasm0(ground, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.grid_settle(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * @param {number} l
     * @returns {number}
     */
    solid_count(l) {
        const ret = wasm.grid_solid_count(this.__wbg_ptr, l);
        return ret >>> 0;
    }
    /**
     * @param {number} l
     * @returns {number}
     */
    solid_ptr(l) {
        const ret = wasm.grid_solid_ptr(this.__wbg_ptr, l);
        return ret >>> 0;
    }
    /**
     * what of it stops a car or a person (PRIM_REC, as wasm/accra-masts solids)
     * @returns {Float32Array}
     */
    solids() {
        const ret = wasm.grid_solids(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * strips in the table
     * @returns {number}
     */
    table_len() {
        const ret = wasm.grid_table_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    table_ptr() {
        const ret = wasm.grid_table_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} l
     * @returns {number}
     */
    thin_count(l) {
        const ret = wasm.grid_thin_count(this.__wbg_ptr, l);
        return ret >>> 0;
    }
    /**
     * @param {number} l
     * @returns {number}
     */
    thin_ptr(l) {
        const ret = wasm.grid_thin_ptr(this.__wbg_ptr, l);
        return ret >>> 0;
    }
    /**
     * what stands in the yards: x, y, turn, gear, part, yard (6 floats each)
     * @returns {Float32Array}
     */
    things() {
        const ret = wasm.grid_things(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the towers as laid: x, y, foot, turn, shape (-1 a gantry), stout, steps, line, node, its height, reach, 0 (12 floats each)
     * @returns {Float32Array}
     */
    towers() {
        const ret = wasm.grid_towers(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {number}
     */
    version() {
        const ret = wasm.grid_version(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} l
     * @returns {number}
     */
    wire_count(l) {
        const ret = wasm.grid_wire_count(this.__wbg_ptr, l);
        return ret >>> 0;
    }
    /**
     * @param {number} l
     * @returns {number}
     */
    wire_ptr(l) {
        const ret = wasm.grid_wire_ptr(this.__wbg_ptr, l);
        return ret >>> 0;
    }
    /**
     * the box round a part of a yard on the map (three's axes: least, most), or round all of it (`part` below 0)
     * @param {number} yard
     * @param {number} part
     * @returns {Float32Array}
     */
    yard_box(yard, part) {
        const ret = wasm.grid_yard_box(this.__wbg_ptr, yard, part);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
}
if (Symbol.dispose) Grid.prototype[Symbol.dispose] = Grid.prototype.free;

/**
 * `n` quads' indices, four corners each (the thin lists' geometry)
 * @param {number} n
 * @returns {Uint16Array}
 */
export function quads(n) {
    const ret = wasm.quads(n);
    var v1 = getArrayU16FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 2, 2);
    return v1;
}

/**
 * how far one yard (its record: yard.rs HEAD and EDITs) will reach, before it stands: its rectangle, then its floor's
 * @param {Float32Array} rec
 * @returns {Float32Array}
 */
export function yard_rect(rec) {
    const ptr0 = passArrayF32ToWasm0(rec, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.yard_rect(ptr0, len0);
    var v2 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v2;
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
        "./accra_grid_bg.js": import0,
    };
}

const GridFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_grid_free(ptr, 1));

function getArrayF32FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getFloat32ArrayMemory0().subarray(ptr / 4, ptr / 4 + len);
}

function getArrayI16FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getInt16ArrayMemory0().subarray(ptr / 2, ptr / 2 + len);
}

function getArrayU16FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getUint16ArrayMemory0().subarray(ptr / 2, ptr / 2 + len);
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

let cachedUint8ArrayMemory0 = null;
function getUint8ArrayMemory0() {
    if (cachedUint8ArrayMemory0 === null || cachedUint8ArrayMemory0.byteLength === 0) {
        cachedUint8ArrayMemory0 = new Uint8Array(wasm.memory.buffer);
    }
    return cachedUint8ArrayMemory0;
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
    cachedInt16ArrayMemory0 = null;
    cachedUint16ArrayMemory0 = null;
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
        module_or_path = new URL('accra_grid_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
