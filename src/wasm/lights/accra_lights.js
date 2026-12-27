/* @ts-self-types="./accra_lights.d.ts" */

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
     * @returns {number}
     */
    words() {
        const ret = wasm.lights_words(this.__wbg_ptr);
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
