/* @ts-self-types="./accra_cars.d.ts" */

export class Level {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        LevelFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_level_free(ptr, 0);
    }
    /**
     * The bytes are in: the part added after those before it, its vertices of model `slot`
     * `oct`: its three bytes of normal are an octahedron's twelve bits twice (wasm/accra-cabin fair.rs: a near body's, made even), not x, y and z in a byte each
     * @param {number} slot
     * @param {boolean} oct
     */
    add(slot, oct) {
        wasm.level_add(this.__wbg_ptr, slot, oct);
    }
    /**
     * @returns {number}
     */
    col_ptr() {
        const ret = wasm.level_col_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * how many corners list `k` has: 0 the body's, 1 the windows' (none: they are in the body), 2 those without the cabin
     * @param {number} k
     * @returns {number}
     */
    corners(k) {
        const ret = wasm.level_corners(this.__wbg_ptr, k);
        return ret >>> 0;
    }
    /**
     * @param {number} k
     * @returns {number}
     */
    corners_ptr(k) {
        const ret = wasm.level_corners_ptr(this.__wbg_ptr, k);
        return ret >>> 0;
    }
    /**
     * All its parts are in: its corners as `how` says (SPLIT, PANE, OKADA, PLAIN, WIDE), and its lamps
     * @param {number} how
     */
    done(how) {
        wasm.level_done(this.__wbg_ptr, how);
    }
    /**
     * whether all of it came fine (a geometry of several parts is fine or not as one)
     * @returns {boolean}
     */
    fine() {
        const ret = wasm.level_fine(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * @returns {number}
     */
    fine_ptr() {
        const ret = wasm.level_fine_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * A geometry the page holds already (the car editor's, edited): its vertices' part bytes and slots, its corners
     * @param {Uint8Array} pm
     * @param {Uint32Array} corners
     */
    given(pm, corners) {
        const ptr0 = passArray8ToWasm0(pm, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(corners, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        wasm.level_given(this.__wbg_ptr, ptr0, len0, ptr1, len1);
    }
    /**
     * eleven numbers: which lamps it has (1 head lamps, 2 tail lamps), then five of each: the place of a pair's middle ahead
     * of the model's (behind: under nought), its height and side, half the lamps' separation (0: one lamp), the lens's radius
     * @returns {number}
     */
    lamps_ptr() {
        const ret = wasm.level_lamps_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    constructor() {
        const ret = wasm.level_new();
        this.__wbg_ptr = ret;
        LevelFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @returns {number}
     */
    nrm_ptr() {
        const ret = wasm.level_nrm_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    pm_ptr() {
        const ret = wasm.level_pm_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    pos_ptr() {
        const ret = wasm.level_pos_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * Room for a packed part's bytes: `nv` vertices of `size` bytes, then `ni` corners of four bytes (`wide`) or two
     * @param {number} nv
     * @param {number} size
     * @param {number} ni
     * @param {boolean} wide
     * @returns {number}
     */
    room(nv, size, ni, wide) {
        const ret = wasm.level_room(this.__wbg_ptr, nv, size, ni, wide);
        return ret >>> 0;
    }
    /**
     * a new geometry: nothing in it yet
     */
    start() {
        wasm.level_start(this.__wbg_ptr);
    }
    /**
     * @returns {number}
     */
    uv_ptr() {
        const ret = wasm.level_uv_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    vertices() {
        const ret = wasm.level_vertices(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * its corners are of four bytes (else two)
     * @returns {boolean}
     */
    wide() {
        const ret = wasm.level_wide(this.__wbg_ptr);
        return ret !== 0;
    }
}
if (Symbol.dispose) Level.prototype[Symbol.dispose] = Level.prototype.free;

/**
 * what comes off a vehicle, out of its own model (loose.rs): its corners are in `narrow` or in `broad`, the other empty
 * @param {Float32Array} pos
 * @param {Uint8Array} pm
 * @param {Uint8Array} col
 * @param {Uint16Array} narrow
 * @param {Uint32Array} broad
 * @param {number} what
 * @returns {Uint32Array}
 */
export function loose_part(pos, pm, col, narrow, broad, what) {
    const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray8ToWasm0(pm, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passArray8ToWasm0(col, wasm.__wbindgen_malloc);
    const len2 = WASM_VECTOR_LEN;
    const ptr3 = passArray16ToWasm0(narrow, wasm.__wbindgen_malloc);
    const len3 = WASM_VECTOR_LEN;
    const ptr4 = passArray32ToWasm0(broad, wasm.__wbindgen_malloc);
    const len4 = WASM_VECTOR_LEN;
    const ret = wasm.loose_part(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, what);
    var v6 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v6;
}

/**
 * the square of patterns dirt, mud, rust and soot are laid by (wear.rs), `n` by `n`, four bytes each
 * @param {number} n
 * @returns {Uint8Array}
 */
export function wear_tile(n) {
    const ret = wasm.wear_tile(n);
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
        "./accra_cars_bg.js": import0,
    };
}

const LevelFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_level_free(ptr, 1));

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
        module_or_path = new URL('accra_cars_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
