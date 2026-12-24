/* @ts-self-types="./accra_live.d.ts" */

/**
 * an outfit's live cloth (live.ts LiveOutfit), made garment by garment: `new` with the body, `add_garment` or
 * `add_none` for each spec in order, then `layers`
 */
export class LiveOutfit {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        LiveOutfitFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_liveoutfit_free(ptr, 0);
    }
    /**
     * a garment simulated (LiveSpec). `carry`: 1 its opening, 2 its rest, 4 the shoes not carrying it (each
     * `carry.x === false`); `weight` none when not a number; `uvs` its render UVs (2 a vertex) for its wrinkle field
     * @param {Float32Array} positions
     * @param {Uint32Array} index
     * @param {Uint8Array} rigid
     * @param {Uint32Array} support
     * @param {number} stiffness
     * @param {number | null | undefined} weight
     * @param {number} carry
     * @param {Uint32Array | null} [shod]
     * @param {Uint32Array | null} [taped]
     * @param {Uint32Array | null} [worn]
     * @param {Uint32Array | null} [pins]
     * @param {Uint32Array | null} [unpins]
     * @param {Float32Array | null} [uvs]
     */
    add_garment(positions, index, rigid, support, stiffness, weight, carry, shod, taped, worn, pins, unpins, uvs) {
        const ptr0 = passArrayF32ToWasm0(positions, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(index, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray8ToWasm0(rigid, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArray32ToWasm0(support, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        var ptr4 = isLikeNone(shod) ? 0 : passArray32ToWasm0(shod, wasm.__wbindgen_malloc);
        var len4 = WASM_VECTOR_LEN;
        var ptr5 = isLikeNone(taped) ? 0 : passArray32ToWasm0(taped, wasm.__wbindgen_malloc);
        var len5 = WASM_VECTOR_LEN;
        var ptr6 = isLikeNone(worn) ? 0 : passArray32ToWasm0(worn, wasm.__wbindgen_malloc);
        var len6 = WASM_VECTOR_LEN;
        var ptr7 = isLikeNone(pins) ? 0 : passArray32ToWasm0(pins, wasm.__wbindgen_malloc);
        var len7 = WASM_VECTOR_LEN;
        var ptr8 = isLikeNone(unpins) ? 0 : passArray32ToWasm0(unpins, wasm.__wbindgen_malloc);
        var len8 = WASM_VECTOR_LEN;
        var ptr9 = isLikeNone(uvs) ? 0 : passArrayF32ToWasm0(uvs, wasm.__wbindgen_malloc);
        var len9 = WASM_VECTOR_LEN;
        wasm.liveoutfit_add_garment(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, stiffness, !isLikeNone(weight), isLikeNone(weight) ? 0 : weight, carry, ptr4, len4, ptr5, len5, ptr6, len6, ptr7, len7, ptr8, len8, ptr9, len9);
    }
    /**
     * a garment left as fitted (a null spec)
     */
    add_none() {
        wasm.liveoutfit_add_none(this.__wbg_ptr);
    }
    /**
     * nothing has moved for a while (LiveOutfit.asleepOf): all garments, or those set by `set_only`
     * @returns {boolean}
     */
    asleep() {
        const ret = wasm.liveoutfit_asleep(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * @returns {boolean}
     */
    asleep_only() {
        const ret = wasm.liveoutfit_asleep_only(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * a buffer of `n` floats for the page's array in (`a`, `b`): its place in this memory (good until the next call)
     * @param {number} n
     * @returns {number}
     */
    buf_a(n) {
        const ret = wasm.liveoutfit_buf_a(this.__wbg_ptr, n);
        return ret >>> 0;
    }
    /**
     * @param {number} n
     * @returns {number}
     */
    buf_b(n) {
        const ret = wasm.liveoutfit_buf_b(this.__wbg_ptr, n);
        return ret >>> 0;
    }
    /**
     * @param {number} i
     * @returns {number}
     */
    calm(i) {
        const ret = wasm.liveoutfit_calm(this.__wbg_ptr, i);
        return ret;
    }
    /**
     * @param {number} i
     * @returns {Uint32Array}
     */
    carried(i) {
        const ret = wasm.liveoutfit_carried(this.__wbg_ptr, i);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {number} i
     * @returns {number}
     */
    carried_share(i) {
        const ret = wasm.liveoutfit_carried_share(this.__wbg_ptr, i);
        return ret;
    }
    /**
     * the `i`th garment's points simulated, its carried points as render vertices and their share
     * @param {number} i
     * @returns {number}
     */
    free_count(i) {
        const ret = wasm.liveoutfit_free_count(this.__wbg_ptr, i);
        return ret >>> 0;
    }
    /**
     * the garments (specs), and whether the `i`th is simulated
     * @returns {number}
     */
    garments() {
        const ret = wasm.liveoutfit_garments(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} i
     * @returns {boolean}
     */
    has(i) {
        const ret = wasm.liveoutfit_has(this.__wbg_ptr, i);
        return ret !== 0;
    }
    /**
     * the garments made: their layers (the rest of LiveOutfit's constructor)
     */
    layers() {
        wasm.liveoutfit_layers(this.__wbg_ptr);
    }
    /**
     * @param {number} i
     * @returns {number}
     */
    moved(i) {
        const ret = wasm.liveoutfit_moved(this.__wbg_ptr, i);
        return ret;
    }
    /**
     * the body (LiveBodyMesh): its vertices, normals, skin triangles and each vertex's region (none: unknown)
     * @param {Float32Array} pos
     * @param {Float32Array} nrm
     * @param {Uint32Array} tri
     * @param {Uint8Array | null} [part]
     */
    constructor(pos, nrm, tri, part) {
        const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(nrm, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray32ToWasm0(tri, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        var ptr3 = isLikeNone(part) ? 0 : passArray8ToWasm0(part, wasm.__wbindgen_malloc);
        var len3 = WASM_VECTOR_LEN;
        const ret = wasm.liveoutfit_new(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3);
        this.__wbg_ptr = ret;
        LiveOutfitFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @returns {number}
     */
    out_nrm_ptr() {
        const ret = wasm.liveoutfit_out_nrm_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    out_pos_ptr() {
        const ret = wasm.liveoutfit_out_pos_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * its frames still, last move (m), seconds calm
     * @param {number} i
     * @returns {number}
     */
    quiet(i) {
        const ret = wasm.liveoutfit_quiet(this.__wbg_ptr, i);
        return ret;
    }
    /**
     * the `i`th garment's cloth now as render positions and normals (LiveGarment.render), `n` floats each (zeros
     * past its render vertices, as a new Float32Array): read at `out_pos_ptr` and `out_nrm_ptr`
     * @param {number} i
     * @param {number} n
     */
    render(i, n) {
        wasm.liveoutfit_render(this.__wbg_ptr, i, n);
    }
    reset() {
        wasm.liveoutfit_reset(this.__wbg_ptr);
    }
    /**
     * the body posed: its positions in `a`, its normals in `b` (LiveOutfit.setBody)
     */
    set_body() {
        wasm.liveoutfit_set_body(this.__wbg_ptr);
    }
    /**
     * the `i`th garment's skinned place now: its render positions in `a` (LiveGarment.setGuide)
     * @param {number} i
     */
    set_guide(i) {
        wasm.liveoutfit_set_guide(this.__wbg_ptr, i);
    }
    /**
     * the garments a step steps from now (a worker's `own`), for `step_only` and `asleep_only`
     * @param {Uint32Array} only
     */
    set_only(only) {
        const ptr0 = passArray32ToWasm0(only, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.liveoutfit_set_only(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * a frame (LiveOutfit.step): the air's wind, gust, clock and its acceleration (`accel` false: none); all garments
     * @param {number} dt
     * @param {number} wx
     * @param {number} wy
     * @param {number} wz
     * @param {number} gust
     * @param {number} time
     * @param {boolean} accel
     * @param {number} ax
     * @param {number} ay
     * @param {number} az
     * @param {number} t0
     * @param {number} t1
     */
    step(dt, wx, wy, wz, gust, time, accel, ax, ay, az, t0, t1) {
        wasm.liveoutfit_step(this.__wbg_ptr, dt, wx, wy, wz, gust, time, accel, ax, ay, az, t0, t1);
    }
    /**
     * a frame of the garments set by `set_only`
     * @param {number} dt
     * @param {number} wx
     * @param {number} wy
     * @param {number} wz
     * @param {number} gust
     * @param {number} time
     * @param {boolean} accel
     * @param {number} ax
     * @param {number} ay
     * @param {number} az
     * @param {number} t0
     * @param {number} t1
     */
    step_only(dt, wx, wy, wz, gust, time, accel, ax, ay, az, t0, t1) {
        wasm.liveoutfit_step_only(this.__wbg_ptr, dt, wx, wy, wz, gust, time, accel, ax, ay, az, t0, t1);
    }
    /**
     * the `i`th garment's cloth tuned (LiveGarment.tune)
     * @param {number} i
     * @param {number} stiffness
     * @param {number | null} [weight]
     */
    tune(i, stiffness, weight) {
        wasm.liveoutfit_tune(this.__wbg_ptr, i, stiffness, !isLikeNone(weight), isLikeNone(weight) ? 0 : weight);
    }
    /**
     * the `i`th garment's wrinkle field on its last render (wrinkleField.ts wrinkleField on the rendered positions
     * against wrinkleRest of its fitted positions, UVs and triangles): 3 a render vertex at `wrinkle_ptr`; its UVs'
     * metres a unit back (the rest's uvScale), NaN when it was given no UVs
     * @param {number} i
     * @returns {number}
     */
    wrinkle(i) {
        const ret = wasm.liveoutfit_wrinkle(this.__wbg_ptr, i);
        return ret;
    }
    /**
     * the floats at `wrinkle_ptr` (3 a render vertex of the last render)
     * @returns {number}
     */
    wrinkle_len() {
        const ret = wasm.liveoutfit_wrinkle_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the last `wrinkle`'s largest squeeze (wrinkleField's answer; NaN: none), for a check
     * @returns {number}
     */
    wrinkle_most() {
        const ret = wasm.liveoutfit_wrinkle_most(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    wrinkle_ptr() {
        const ret = wasm.liveoutfit_wrinkle_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
}
if (Symbol.dispose) LiveOutfit.prototype[Symbol.dispose] = LiveOutfit.prototype.free;
function __wbg_get_imports() {
    const import0 = {
        __proto__: null,
        __wbg___wbindgen_throw_41e9ee4f547fc59a: function(arg0, arg1) {
            throw new Error(getStringFromWasm0(arg0, arg1));
        },
        __wbg_atan2_a4a6796edd45a08b: function(arg0, arg1) {
            const ret = Math.atan2(arg0, arg1);
            return ret;
        },
        __wbg_cos_1db5201dcbaeaee3: function(arg0) {
            const ret = Math.cos(arg0);
            return ret;
        },
        __wbg_pow_97b68a7d522052d1: function(arg0, arg1) {
            const ret = Math.pow(arg0, arg1);
            return ret;
        },
        __wbg_sin_5575a9a9301ffc49: function(arg0) {
            const ret = Math.sin(arg0);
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
        "./accra_live_bg.js": import0,
    };
}

const LiveOutfitFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_liveoutfit_free(ptr, 1));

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

function isLikeNone(x) {
    return x === undefined || x === null;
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
        module_or_path = new URL('accra_live_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
