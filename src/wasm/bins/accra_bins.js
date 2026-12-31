/* @ts-self-types="./accra_bins.d.ts" */

export class Bins {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        BinsFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_bins_free(ptr, 0);
    }
    /**
     * @param {number} k
     * @returns {number}
     */
    count(k) {
        const ret = wasm.bins_count(this.__wbg_ptr, k);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    heights_ptr() {
        const ret = wasm.bins_heights_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * skips and home bins to lay after a `select`: four points each at `points_ptr` (x, y), their heights wanted at `heights_ptr`
     * @returns {number}
     */
    laid() {
        const ret = wasm.bins_laid(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the litter and the roaches on the drawn ground: each skip's own matrix, its up-and-down sheared to the ground's
     * slope (a plane through the four heights round the skip), turned half round when they lie behind it
     */
    lay() {
        wasm.bins_lay(this.__wbg_ptr);
    }
    /**
     * @param {number} k
     * @returns {number}
     */
    mats_ptr(k) {
        const ret = wasm.bins_mats_ptr(this.__wbg_ptr, k);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    near_ptr() {
        const ret = wasm.bins_near_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * once a frame: the nearest of each list that is drawn only close by, from (x, y, z) in three's axes, at `near_ptr`:
     * the distances to a skip's flies, a heap's, a home bin's, the skips' litter, the home bins' and the roaches
     * (infinite: none), then where the nearest of the three swarms are (x, y, z each)
     * @param {number} x
     * @param {number} y
     * @param {number} z
     */
    nearest(x, y, z) {
        wasm.bins_nearest(this.__wbg_ptr, x, y, z);
    }
    constructor() {
        const ret = wasm.bins_new();
        this.__wbg_ptr = ret;
        BinsFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @param {number} k
     * @returns {number}
     */
    own_ptr(k) {
        const ret = wasm.bins_own_ptr(this.__wbg_ptr, k);
        return ret >>> 0;
    }
    /**
     * the city's own a ray meets first (three's axes, `d` of length 1) and within `far` m (`far_big` the skips and heaps:
     * as far as they are drawn): how far along, its type, x, y, foot, heading and variant as the city has it, and which
     * edit is its (-1 none). Empty: none
     * @param {number} ox
     * @param {number} oy
     * @param {number} oz
     * @param {number} dx
     * @param {number} dy
     * @param {number} dz
     * @param {number} far
     * @param {number} far_big
     * @returns {Float32Array}
     */
    pick(ox, oy, oz, dx, dy, dz, far, far_big) {
        const ret = wasm.bins_pick(this.__wbg_ptr, ox, oy, oz, dx, dy, dz, far, far_big);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {number}
     */
    points_ptr() {
        const ret = wasm.bins_points_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * those of them the picture may show: they stand first, the others only cast
     * @param {number} k
     * @returns {number}
     */
    seen(k) {
        const ret = wasm.bins_seen(this.__wbg_ptr, k);
        return ret >>> 0;
    }
    /**
     * which are drawn at which level: `view` viewCull.pack's 33 floats; the camera in three's axes; the levels' reach
     * (m): near and middle (the skip and its heaps `big` times that), far for the bins and for the skips and heaps.
     * Each list `level * MODELS + model`
     * @param {Float32Array} view
     * @param {number} cx
     * @param {number} cy
     * @param {number} cz
     * @param {number} near
     * @param {number} mid
     * @param {number} big
     * @param {number} far
     * @param {number} far_big
     */
    select(view, cx, cy, cz, near, mid, big, far, far_big) {
        const ptr0 = passArrayF32ToWasm0(view, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.bins_select(this.__wbg_ptr, ptr0, len0, cx, cy, cz, near, mid, big, far, far_big);
    }
    /**
     * a chunk's building detail (Props.set's array: type, x, y, z, heading, variant), its bins kept; an empty one takes
     * the chunk out. True when it had or has any (a refresh is due)
     * @param {number} key
     * @param {Float32Array} props
     * @returns {boolean}
     */
    set(key, props) {
        const ptr0 = passArrayF32ToWasm0(props, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.bins_set(this.__wbg_ptr, key, ptr0, len0);
        return ret !== 0;
    }
    /**
     * the editor's changes to the city's own (EDIT floats each), all of them each time: every chunk's made again from what
     * came. (As the world loads, and on a step in the editor: never in flight)
     * @param {Float32Array} edits
     */
    set_edits(edits) {
        const ptr0 = passArrayF32ToWasm0(edits, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.bins_set_edits(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * the ones placed from the editor's asset library, under their own key: PLACED floats each (type, x, y, z, heading,
     * variant, colour, size)
     * @param {number} key
     * @param {Float32Array} recs
     * @returns {boolean}
     */
    set_placed(key, recs) {
        const ptr0 = passArrayF32ToWasm0(recs, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.bins_set_placed(this.__wbg_ptr, key, ptr0, len0);
        return ret !== 0;
    }
    /**
     * records held
     * @returns {number}
     */
    total() {
        const ret = wasm.bins_total(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the city's own that stand in a box of the ground (x0, y0 to x1, y1), as the city has them: for each what `pick`
     * gives but the distance (the editor's list of a block's)
     * @param {number} x0
     * @param {number} y0
     * @param {number} x1
     * @param {number} y1
     * @returns {Float32Array}
     */
    within(x0, y0, x1, y1) {
        const ret = wasm.bins_within(this.__wbg_ptr, x0, y0, x1, y1);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
}
if (Symbol.dispose) Bins.prototype[Symbol.dispose] = Bins.prototype.free;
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
        "./accra_bins_bg.js": import0,
    };
}

const BinsFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_bins_free(ptr, 1));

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
        module_or_path = new URL('accra_bins_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
