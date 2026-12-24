/* @ts-self-types="./accra_look.d.ts" */

/**
 * A drawn garment's own numbers (view.ts Drawn's, kept here): its folds' rings and its rest's bends, its rest's
 * sphere and lowest point, its wrinkles' rest once wanted
 */
export class LookGarment {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        LookGarmentFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_lookgarment_free(ptr, 0);
    }
    /**
     * the regions its blends are given for (DETAIL_REGIONS at most)
     * @returns {number}
     */
    blends() {
        const ret = wasm.lookgarment_blends(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * its wrinkles' rest let go (a refit)
     */
    clear_wrinkle_rest() {
        wasm.lookgarment_clear_wrinkle_rest(this.__wbg_ptr);
    }
    /**
     * detail.ts foldRings on its UVs (`layout`, `boxes`: folds.rs Folds::rings), and the bends on `rest`; the regions
     * @param {Float32Array} uv
     * @param {Float32Array} rest
     * @param {Uint32Array} layout
     * @param {Float64Array} boxes
     * @returns {number}
     */
    fold_rings(uv, rest, layout, boxes) {
        const ptr0 = passArrayF32ToWasm0(uv, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(rest, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray32ToWasm0(layout, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArrayF64ToWasm0(boxes, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ret = wasm.lookgarment_fold_rings(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3);
        return ret >>> 0;
    }
    /**
     * @returns {boolean}
     */
    has_wrinkle_rest() {
        const ret = wasm.lookgarment_has_wrinkle_rest(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * the rest's lowest y (view.ts lowest's, a garment's part)
     * @returns {number}
     */
    lowest() {
        const ret = wasm.lookgarment_lowest(this.__wbg_ptr);
        return ret;
    }
    constructor() {
        const ret = wasm.lookgarment_new();
        this.__wbg_ptr = ret;
        LookGarmentFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * no folds (a detail gone)
     */
    no_folds() {
        wasm.lookgarment_no_folds(this.__wbg_ptr);
    }
    /**
     * a pose placed (`n` floats of the scratch's positions; PLACE_REST: the rest itself, nothing read): what `ask`s,
     * into the numbers (the sphere, the blends, the largest squeeze) and the squeeze's place
     * @param {number} n
     * @param {number} ask
     */
    place(n, ask) {
        wasm.lookgarment_place(this.__wbg_ptr, n, ask);
    }
    /**
     * its fitted rest (a fit, a refit): its lowest point, its sphere, its folds' bends there
     * @param {Float32Array} rest
     */
    set_rest(rest) {
        const ptr0 = passArrayF32ToWasm0(rest, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.lookgarment_set_rest(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * wrinkleField.ts wrinkleRest of its fitted rest, kept with its triangles; the UVs' metres a unit
     * @param {Float32Array} rest
     * @param {Float32Array} uv
     * @param {Uint32Array} index
     * @returns {number}
     */
    wrinkle_rest(rest, uv, index) {
        const ptr0 = passArrayF32ToWasm0(rest, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(uv, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray32ToWasm0(index, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ret = wasm.lookgarment_wrinkle_rest(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2);
        return ret;
    }
}
if (Symbol.dispose) LookGarment.prototype[Symbol.dispose] = LookGarment.prototype.free;

/**
 * the last block_places' round-the-body numbers (2 a vertex: Math.atan2's y and x)
 * @returns {number}
 */
export function block_args_ptr() {
    const ret = wasm.block_args_ptr();
    return ret >>> 0;
}

/**
 * recolour.ts blockPlaces (its bodice test the caller's): 4 a render vertex, empty for none (its null); the third of
 * each is the caller's to finish, Math.atan2 of the two numbers a vertex at `block_args_ptr` over Math.PI
 * @param {Float32Array} pos
 * @param {Float32Array} uv
 * @param {Float64Array} sleeves
 * @returns {Float32Array}
 */
export function block_places(pos, uv, sleeves) {
    const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArrayF32ToWasm0(uv, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passArrayF64ToWasm0(sleeves, wasm.__wbindgen_malloc);
    const len2 = WASM_VECTOR_LEN;
    const ret = wasm.block_places(ptr0, len0, ptr1, len1, ptr2, len2);
    var v4 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v4;
}

/**
 * view.ts indexOf's `inside`
 * @param {Float32Array} distance
 * @returns {Uint32Array}
 */
export function inside(distance) {
    const ptr0 = passArrayF32ToWasm0(distance, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.inside(ptr0, len0);
    var v2 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v2;
}

/**
 * the numbers' place (NUM doubles)
 * @returns {number}
 */
export function num_ptr() {
    const ret = wasm.num_ptr();
    return ret >>> 0;
}

/**
 * the squeeze's place (3 a render vertex, the last place's)
 * @returns {number}
 */
export function out_ptr() {
    const ret = wasm.out_ptr();
    return ret >>> 0;
}

/**
 * the scratch for a pose's positions, `n` floats (grown when a garment needs more: the page makes its view again
 * when the memory or the place moved)
 * @param {number} n
 * @returns {number}
 */
export function pos_ptr(n) {
    const ret = wasm.pos_ptr(n);
    return ret >>> 0;
}

/**
 * gpuSkin.ts skin8Of of a garment's skin (u16 bones) into the skin's scratch (`skin_ix_ptr`, `skin_w_ptr`: 8 a vertex,
 * the first half's 4 for every vertex, then the second's); false: its null
 * @param {number} k
 * @param {Uint16Array} index
 * @param {Float32Array} weight
 * @param {Uint8Array} slot
 * @returns {boolean}
 */
export function skin8_u16(k, index, weight, slot) {
    const ptr0 = passArray16ToWasm0(index, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArrayF32ToWasm0(weight, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passArray8ToWasm0(slot, wasm.__wbindgen_malloc);
    const len2 = WASM_VECTOR_LEN;
    const ret = wasm.skin8_u16(k, ptr0, len0, ptr1, len1, ptr2, len2);
    return ret !== 0;
}

/**
 * the same of the body's (u8 bones)
 * @param {number} k
 * @param {Uint8Array} index
 * @param {Float32Array} weight
 * @param {Uint8Array} slot
 * @returns {boolean}
 */
export function skin8_u8(k, index, weight, slot) {
    const ptr0 = passArray8ToWasm0(index, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArrayF32ToWasm0(weight, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passArray8ToWasm0(slot, wasm.__wbindgen_malloc);
    const len2 = WASM_VECTOR_LEN;
    const ret = wasm.skin8_u8(k, ptr0, len0, ptr1, len1, ptr2, len2);
    return ret !== 0;
}

/**
 * @returns {number}
 */
export function skin_ix_ptr() {
    const ret = wasm.skin_ix_ptr();
    return ret >>> 0;
}

/**
 * @returns {number}
 */
export function skin_w_ptr() {
    const ret = wasm.skin_w_ptr();
    return ret >>> 0;
}

/**
 * view.ts indexOf's fold of a tucked top's triangles into the u32 scratch (`u32_ptr`), `index.length` long
 * @param {Uint32Array} index
 * @param {Uint32Array} mask
 * @returns {number}
 */
export function tuck(index, mask) {
    const ptr0 = passArray32ToWasm0(index, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray32ToWasm0(mask, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.tuck(ptr0, len0, ptr1, len1);
    return ret >>> 0;
}
function __wbg_get_imports() {
    const import0 = {
        __proto__: null,
        __wbg___wbindgen_throw_41e9ee4f547fc59a: function(arg0, arg1) {
            throw new Error(getStringFromWasm0(arg0, arg1));
        },
        __wbg_acos_ce5cfa86f147d4a1: function(arg0) {
            const ret = Math.acos(arg0);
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
        "./accra_look_bg.js": import0,
    };
}

const LookGarmentFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_lookgarment_free(ptr, 1));

function getArrayF32FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getFloat32ArrayMemory0().subarray(ptr / 4, ptr / 4 + len);
}

function getArrayU32FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getUint32ArrayMemory0().subarray(ptr / 4, ptr / 4 + len);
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
        module_or_path = new URL('accra_look_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
