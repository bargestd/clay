/* @ts-self-types="./accra_map.d.ts" */

export class MapData {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        MapDataFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_mapdata_free(ptr, 0);
    }
    /**
     * a set of the overview's polylines (pipeline pack.py encode_lines: a start in `unit` m, then int16 deltas split
     * into byte planes): `kind` 0 roads, 1 waterways, 2 railways, 3 aeroways, with their classes and widths (dm) where
     * the set has them
     * @param {number} kind
     * @param {number} unit
     * @param {Uint32Array} len
     * @param {Int32Array} start
     * @param {Uint8Array} lo
     * @param {Uint8Array} hi
     * @param {Uint8Array} cls
     * @param {Uint16Array} width
     */
    add_lines(kind, unit, len, start, lo, hi, cls, width) {
        const ptr0 = passArray32ToWasm0(len, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(start, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray8ToWasm0(lo, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArray8ToWasm0(hi, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ptr4 = passArray8ToWasm0(cls, wasm.__wbindgen_malloc);
        const len4 = WASM_VECTOR_LEN;
        const ptr5 = passArray16ToWasm0(width, wasm.__wbindgen_malloc);
        const len5 = WASM_VECTOR_LEN;
        wasm.mapdata_add_lines(this.__wbg_ptr, kind, unit, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, ptr5, len5);
    }
    /**
     * the grid over the lines, once they are all in: each line listed once in every cell its segments cross
     */
    build_index() {
        wasm.mapdata_build_index(this.__wbg_ptr);
    }
    /**
     * the band copied in made kept row `r`: each cell the class most of the cells under it have, their cover averaged
     * @param {number} r
     */
    ground_band(r) {
        wasm.mapdata_ground_band(this.__wbg_ptr, r);
    }
    /**
     * the ground grid to come (`w` x `h` cells of `res` m over the map's bounds, rows north-first), kept at `keep` m (a
     * whole multiple): the rows each kept row is made of, a band. Kept as it comes, the worker copies the whole grid
     * to `ground_ptr` at once; kept coarser, a band at a time (`ground_band`), so the whole grid is never in wasm's
     * memory
     * @param {number} w
     * @param {number} h
     * @param {number} res
     * @param {number} keep
     * @returns {number}
     */
    ground_begin(w, h, res, keep) {
        const ret = wasm.mapdata_ground_begin(this.__wbg_ptr, w, h, res, keep);
        return ret >>> 0;
    }
    /**
     * the ground is all in: the band goes
     */
    ground_end() {
        wasm.mapdata_ground_end(this.__wbg_ptr);
    }
    /**
     * where the worker copies the grid (kept as it comes) or the next band
     * @returns {number}
     */
    ground_ptr() {
        const ret = wasm.mapdata_ground_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the ground cells' size kept (m)
     * @returns {number}
     */
    ground_res() {
        const ret = wasm.mapdata_ground_res(this.__wbg_ptr);
        return ret;
    }
    /**
     * the runs before each group's end, NG of them
     * @returns {number}
     */
    group_end_ptr() {
        const ret = wasm.mapdata_group_end_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * what is held, in bytes (the ground, the lines, the grid)
     * @returns {number}
     */
    held_bytes() {
        const ret = wasm.mapdata_held_bytes(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    lines() {
        const ret = wasm.mapdata_lines(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * a map over the bounds (local m: x east, y north)
     * @param {number} x0
     * @param {number} y0
     * @param {number} x1
     * @param {number} y1
     */
    constructor(x0, y0, x1, y1) {
        const ret = wasm.mapdata_new(x0, y0, x1, y1);
        this.__wbg_ptr = ret;
        MapDataFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * the ground's colours over `w` x `h` pixels of `px` m, the top-left corner at (x, y): each pixel the mean of up to
     * 4 x 4 samples of the cells under it (RGBA, opaque). Read through `rgba` until the next call
     * @param {number} x
     * @param {number} y
     * @param {number} px
     * @param {number} w
     * @param {number} h
     * @returns {number}
     */
    paint_ground(x, y, px, w, h) {
        const ret = wasm.mapdata_paint_ground(this.__wbg_ptr, x, y, px, w, h);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    pts_len() {
        const ret = wasm.mapdata_pts_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    pts_ptr() {
        const ret = wasm.mapdata_pts_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    rgba_len() {
        const ret = wasm.mapdata_rgba_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * a run's line's width (m)
     * @returns {number}
     */
    run_w_ptr() {
        const ret = wasm.mapdata_run_w_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * a run is (its first point, its points)
     * @returns {number}
     */
    runs_ptr() {
        const ret = wasm.mapdata_runs_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the lines of the groups in `mask` over a tile (`size` px of `mpp` m, its top-left corner at x, y) as runs of
     * points in the tile's pixels: cut to the tile grown by `pad` px, a point dropped while it is within `tol` px of
     * the last one kept; in group order (`group_end`). The number of runs
     * @param {number} x
     * @param {number} y
     * @param {number} mpp
     * @param {number} size
     * @param {number} mask
     * @param {number} pad
     * @param {number} tol
     * @returns {number}
     */
    select(x, y, mpp, size, mask, pad, tol) {
        const ret = wasm.mapdata_select(this.__wbg_ptr, x, y, mpp, size, mask, pad, tol);
        return ret >>> 0;
    }
    /**
     * the ground's colours: the ten classes (r, g, b each), the colour built-over ground goes to, the colour off the
     * map, and the cover over which a cell goes from its class's colour to the built one (smoothly: 0.15 to 0.6 keeps
     * the scattered cover of the outskirts from speckling); water is never built
     * @param {Uint8Array} land
     * @param {Uint8Array} built
     * @param {Uint8Array} _void
     * @param {number} lo
     * @param {number} hi
     */
    set_palette(land, built, _void, lo, hi) {
        const ptr0 = passArray8ToWasm0(land, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray8ToWasm0(built, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray8ToWasm0(_void, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        wasm.mapdata_set_palette(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, lo, hi);
    }
}
if (Symbol.dispose) MapData.prototype[Symbol.dispose] = MapData.prototype.free;

export class Roads {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        RoadsFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_roads_free(ptr, 0);
    }
    /**
     * @returns {number}
     */
    edges() {
        const ret = wasm.roads_edges(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the next piece of traffic.bin, unpacked: 0 while more is wanted, 1 once the roads are whole (the rest of the
     * file is not needed), -1 if it is not a lane graph this reads
     * @param {Uint8Array} b
     * @returns {number}
     */
    feed(b) {
        const ptr0 = passArray8ToWasm0(b, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.roads_feed(this.__wbg_ptr, ptr0, len0);
        return ret;
    }
    /**
     * what it holds (bytes)
     * @returns {number}
     */
    held_bytes() {
        const ret = wasm.roads_held_bytes(this.__wbg_ptr);
        return ret;
    }
    /**
     * the last route's length (m), and the nodes it settled
     * @returns {number}
     */
    length() {
        const ret = wasm.roads_length(this.__wbg_ptr);
        return ret;
    }
    constructor() {
        const ret = wasm.roads_new();
        this.__wbg_ptr = ret;
        RoadsFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @returns {number}
     */
    nodes() {
        const ret = wasm.roads_nodes(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    pts_ptr() {
        const ret = wasm.roads_pts_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * whether the roads are whole
     * @returns {boolean}
     */
    ready() {
        const ret = wasm.roads_ready(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * a route from (fx, fy) to (tx, ty) (local m): on foot (mode 0), in a vehicle (1: from the road it is on, its way
     * along a one-way road kept) or for a camera (2: as a vehicle, but from whichever road near it serves best), its
     * estimate weighted by `weight` (1: the shortest; more: fewer junctions searched, a little longer). Each end may be
     * on any road within SIDE m of the nearest (the far side of a dual carriageway), the walk to it counted. The number
     * of points (pts_ptr), 0 when either place has no road within `reach` m or no road joins them
     * @param {number} fx
     * @param {number} fy
     * @param {number} tx
     * @param {number} ty
     * @param {number} mode
     * @param {number} reach
     * @param {number} weight
     * @returns {number}
     */
    route(fx, fy, tx, ty, mode, reach, weight) {
        const ret = wasm.roads_route(this.__wbg_ptr, fx, fy, tx, ty, mode, reach, weight);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    visited() {
        const ret = wasm.roads_visited(this.__wbg_ptr);
        return ret >>> 0;
    }
}
if (Symbol.dispose) Roads.prototype[Symbol.dispose] = Roads.prototype.free;

export class Signs {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        SignsFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_signs_free(ptr, 0);
    }
    /**
     * x, y (local m) and kind (0 to 7), three a sign, in the order they are drawn
     * @param {Float32Array} at
     */
    constructor(at) {
        const ptr0 = passArrayF32ToWasm0(at, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.signs_new(ptr0, len0);
        this.__wbg_ptr = ret;
        SignsFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @returns {number}
     */
    ptr() {
        const ret = wasm.signs_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the signs from west `w` to east `e` and south `s` to north `n`, in their order; after them the nearest of each kind to (x, y), in that
     * view or not, its kind with NEAREST added. How many; they are at `ptr`, three numbers each
     * @param {number} w
     * @param {number} s
     * @param {number} e
     * @param {number} n
     * @param {number} x
     * @param {number} y
     * @returns {number}
     */
    view(w, s, e, n, x, y) {
        const ret = wasm.signs_view(this.__wbg_ptr, w, s, e, n, x, y);
        return ret >>> 0;
    }
}
if (Symbol.dispose) Signs.prototype[Symbol.dispose] = Signs.prototype.free;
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
        "./accra_map_bg.js": import0,
    };
}

const MapDataFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_mapdata_free(ptr, 1));
const RoadsFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_roads_free(ptr, 1));
const SignsFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_signs_free(ptr, 1));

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
        module_or_path = new URL('accra_map_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
