/* @ts-self-types="./clay_camera.d.ts" */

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
    constructor() {
        const ret = wasm.places_new();
        this.__wbg_ptr = ret;
        PlacesFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * all of them anew: the areas (accra-areas Areas::set), and VIEW numbers each
     * @param {Float64Array} areas
     * @param {Float64Array} views
     */
    set(areas, views) {
        const ptr0 = passArrayF64ToWasm0(areas, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF64ToWasm0(views, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        wasm.places_set(this.__wbg_ptr, ptr0, len0, ptr1, len1);
    }
    /**
     * @returns {number}
     */
    shake() {
        const ret = wasm.places_shake(this.__wbg_ptr);
        return ret;
    }
    /**
     * `dt` s later with the player there (three.js); false: nothing is set by any area
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} dt
     * @returns {boolean}
     */
    step(x, y, z, dt) {
        const ret = wasm.places_step(this.__wbg_ptr, x, y, z, dt);
        return ret !== 0;
    }
    /**
     * @returns {number}
     */
    wide() {
        const ret = wasm.places_wide(this.__wbg_ptr);
        return ret;
    }
}
if (Symbol.dispose) Places.prototype[Symbol.dispose] = Places.prototype.free;

export class Shake {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        ShakeFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_shake_free(ptr, 0);
    }
    /**
     * a blow on top of what shakes already (0 .. 1)
     * @param {number} kind
     * @param {number} s
     */
    add(kind, s) {
        wasm.shake_add(this.__wbg_ptr, kind, s);
    }
    /**
     * shaken all the while (0 .. 1), until it is told 0
     * @param {number} kind
     * @param {number} s
     */
    hold(kind, s) {
        wasm.shake_hold(this.__wbg_ptr, kind, s);
    }
    /**
     * the kinds there are, `KIND` numbers each, from number 1 on (0 is the plain one). What shakes now goes on where its kind is still there
     * @param {Float32Array} v
     */
    kinds(v) {
        const ptr0 = passArrayF32ToWasm0(v, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.shake_kinds(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * a blow as hard as this, where it does not shake harder already: the same one told of again adds nothing
     * @param {number} kind
     * @param {number} s
     */
    least(kind, s) {
        wasm.shake_least(this.__wbg_ptr, kind, s);
    }
    /**
     * @returns {number}
     */
    level() {
        const ret = wasm.shake_level(this.__wbg_ptr);
        return ret;
    }
    /**
     * a blow so far off (m): whole beside it, a quarter at `reach`, and nothing to speak of at three times that
     * @param {number} kind
     * @param {number} s
     * @param {number} far
     * @param {number} reach
     */
    near(kind, s, far, reach) {
        wasm.shake_near(this.__wbg_ptr, kind, s, far, reach);
    }
    constructor() {
        const ret = wasm.shake_new();
        this.__wbg_ptr = ret;
        ShakeFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * round, up and down, over (rad); then the pad's strong motor and its weak one (0 .. 1)
     * @returns {number}
     */
    out() {
        const ret = wasm.shake_out(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * `dt` s later; false: nothing shakes, and there is nothing to read
     * @param {number} dt
     * @returns {boolean}
     */
    step(dt) {
        const ret = wasm.shake_step(this.__wbg_ptr, dt);
        return ret !== 0;
    }
    /**
     * still at once: the view was put somewhere else
     */
    still() {
        wasm.shake_still(this.__wbg_ptr);
    }
}
if (Symbol.dispose) Shake.prototype[Symbol.dispose] = Shake.prototype.free;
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
        "./clay_camera_bg.js": import0,
    };
}

const PlacesFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_places_free(ptr, 1));
const ShakeFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_shake_free(ptr, 1));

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

let cachedUint8ArrayMemory0 = null;
function getUint8ArrayMemory0() {
    if (cachedUint8ArrayMemory0 === null || cachedUint8ArrayMemory0.byteLength === 0) {
        cachedUint8ArrayMemory0 = new Uint8Array(wasm.memory.buffer);
    }
    return cachedUint8ArrayMemory0;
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
        module_or_path = new URL('clay_camera_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
