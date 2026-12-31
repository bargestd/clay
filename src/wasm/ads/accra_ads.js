/* @ts-self-types="./accra_ads.d.ts" */

export class Ads {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        AdsFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_ads_free(ptr, 0);
    }
    /**
     * @param {number} k
     * @returns {number}
     */
    count(k) {
        const ret = wasm.ads_count(this.__wbg_ptr, k);
        return ret >>> 0;
    }
    /**
     * the lights a group's lit stands send into the street at night (Kobina, 16 Dec 2026: "are they real lights? why is
     * the light not affect the surroundings"), LIGHT_REC floats each for src/render/lights: a board's face, lit by its
     * floods (drawn on the face itself in its shader, FACE_LIGHT_GLSL), throws its light forward and down from in
     * front of it, onto the ground, the pole, cars, people and trees there, and not back onto its own face (its cone
     * looks away from it); a lightbox lights the ground and the rail round its foot. Stands knocked down: none. Made
     * when the group changes (or what was knocked down), never a frame.
     * @param {number} key
     * @returns {Float32Array}
     */
    lights(key) {
        const ret = wasm.ads_lights(this.__wbg_ptr, key);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the stand that stood within GONE_R of (east, north), made with its foot at the origin and facing north (heading
     * 0), for the game's loose body of it to carry (src/render/ads/stands.ts debris): per piece its number, matrix (16)
     * and instance (INST); empty when none stood there. Called once a knocked-down stand, never a frame.
     * @param {number} x
     * @param {number} y
     * @returns {Float32Array}
     */
    loose(x, y) {
        const ret = wasm.ads_loose(this.__wbg_ptr, x, y);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {number} k
     * @returns {number}
     */
    mats_ptr(k) {
        const ret = wasm.ads_mats_ptr(this.__wbg_ptr, k);
        return ret >>> 0;
    }
    /**
     * `arch`: ARCH floats a piece (PIECES of them); `aspect`: each picture's width over height; `boards`: the layers
     * the rule billboards choose among
     * @param {Float32Array} arch
     * @param {Float32Array} aspect
     * @param {Float32Array} boards
     */
    constructor(arch, aspect, boards) {
        const ptr0 = passArrayF32ToWasm0(arch, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(aspect, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF32ToWasm0(boards, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ret = wasm.ads_new(ptr0, len0, ptr1, len1, ptr2, len2);
        this.__wbg_ptr = ret;
        AdsFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @param {number} k
     * @returns {number}
     */
    own_ptr(k) {
        const ret = wasm.ads_own_ptr(this.__wbg_ptr, k);
        return ret >>> 0;
    }
    /**
     * those of them the picture may show: they stand first, the others only cast
     * @param {number} k
     * @returns {number}
     */
    seen(k) {
        const ret = wasm.ads_seen(this.__wbg_ptr, k);
        return ret >>> 0;
    }
    /**
     * which are drawn at which level: `view` viewCull.pack's 33 floats; the camera in three's axes; the big pieces' near
     * and far reach, the small ones' (m). Each list `level * PIECES + piece`
     * @param {Float32Array} view
     * @param {number} cx
     * @param {number} cy
     * @param {number} cz
     * @param {number} near
     * @param {number} far
     * @param {number} near_small
     * @param {number} far_small
     */
    select(view, cx, cy, cz, near, far, near_small, far_small) {
        const ptr0 = passArrayF32ToWasm0(view, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.ads_select(this.__wbg_ptr, ptr0, len0, cx, cy, cz, near, far, near_small, far_small);
    }
    /**
     * a road chunk's furniture (Props.set's array: type, x, y, z, heading, variant): its rule billboards and street
     * lights' signs made into stands, kept under the chunk's key; an empty one takes the chunk out. True when it had or
     * has any (a refresh is due)
     * @param {number} key
     * @param {Float32Array} props
     * @returns {boolean}
     */
    set(key, props) {
        const ptr0 = passArrayF32ToWasm0(props, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.ads_set(this.__wbg_ptr, key, ptr0, len0);
        return ret !== 0;
    }
    /**
     * where furniture the game knocked down stood (east, north pairs): stands there are left out
     * @param {Float32Array} xy
     */
    set_gone(xy) {
        const ptr0 = passArrayF32ToWasm0(xy, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.ads_set_gone(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * stands of their own (placed in the editor, and this game's own runs), STAND floats each, all of a group each time
     * @param {number} key
     * @param {Float32Array} recs
     * @returns {boolean}
     */
    set_stands(key, recs) {
        const ptr0 = passArrayF32ToWasm0(recs, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.ads_set_stands(this.__wbg_ptr, key, ptr0, len0);
        return ret !== 0;
    }
    /**
     * pieces held
     * @returns {number}
     */
    total() {
        const ret = wasm.ads_total(this.__wbg_ptr);
        return ret >>> 0;
    }
}
if (Symbol.dispose) Ads.prototype[Symbol.dispose] = Ads.prototype.free;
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
        "./accra_ads_bg.js": import0,
    };
}

const AdsFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_ads_free(ptr, 1));

function getArrayF32FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getFloat32ArrayMemory0().subarray(ptr / 4, ptr / 4 + len);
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
        module_or_path = new URL('accra_ads_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
