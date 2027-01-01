/* @ts-self-types="./accra_crowd.d.ts" */

export class CrowdWalk {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        CrowdWalkFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_crowdwalk_free(ptr, 0);
    }
    /**
     * a walker on a circle of radius `r` at angle `a0`, going `dir` round, at most `v` m/s; its slot, or -1
     * @param {number} r
     * @param {number} a0
     * @param {number} dir
     * @param {number} v
     * @returns {number}
     */
    add(r, a0, dir, v) {
        const ret = wasm.crowdwalk_add(this.__wbg_ptr, r, a0, dir, v);
        return ret;
    }
    /**
     * @returns {number}
     */
    cap() {
        const ret = wasm.crowdwalk_cap(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * room for `cap` walkers (and `cap` rows a frame)
     * @param {number} cap
     */
    constructor(cap) {
        const ret = wasm.crowdwalk_new(cap);
        this.__wbg_ptr = ret;
        CrowdWalkFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @returns {number}
     */
    out_ptr() {
        const ret = wasm.crowdwalk_out_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} i
     */
    remove(i) {
        wasm.crowdwalk_remove(this.__wbg_ptr, i);
    }
    /**
     * @returns {number}
     */
    rows_ptr() {
        const ret = wasm.crowdwalk_rows_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * a walker's pace at its clip's full speed (m/s), as its travel showed it
     * @param {number} i
     * @param {number} v
     */
    set_v(i, v) {
        wasm.crowdwalk_set_v(this.__wbg_ptr, i, v);
    }
    /**
     * the frame's `n` rows stepped
     * @param {number} n
     * @param {number} dt
     * @param {number} clear
     * @param {boolean} steer
     */
    step(n, dt, clear, steer) {
        wasm.crowdwalk_step(this.__wbg_ptr, n, dt, clear, steer);
    }
}
if (Symbol.dispose) CrowdWalk.prototype[Symbol.dispose] = CrowdWalk.prototype.free;

export class FarCrowd {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        FarCrowdFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_farcrowd_free(ptr, 0);
    }
    /**
     * a person's slot (-1: full)
     * @returns {number}
     */
    add_person() {
        const ret = wasm.farcrowd_add_person(this.__wbg_ptr);
        return ret;
    }
    /**
     * a draw of person `p` in batch `k`: `count` indices from `first`; its row (-1: none left)
     * @param {number} k
     * @param {number} p
     * @param {number} first
     * @param {number} count
     * @returns {number}
     */
    add_row(k, p, first, count) {
        const ret = wasm.farcrowd_add_row(this.__wbg_ptr, k, p, first, count);
        return ret;
    }
    /**
     * @param {number} k
     * @returns {number}
     */
    counts_ptr(k) {
        const ret = wasm.farcrowd_counts_ptr(this.__wbg_ptr, k);
        return ret >>> 0;
    }
    /**
     * @param {number} k
     * @returns {number}
     */
    draws(k) {
        const ret = wasm.farcrowd_draws(this.__wbg_ptr, k);
        return ret >>> 0;
    }
    /**
     * @param {number} p
     */
    drop_person(p) {
        wasm.farcrowd_drop_person(this.__wbg_ptr, p);
    }
    /**
     * @param {number} k
     * @param {number} r
     */
    drop_row(k, r) {
        wasm.farcrowd_drop_row(this.__wbg_ptr, k, r);
    }
    /**
     * the frame: every batch's draws of the people seen, each row's matrix its person's; the draws in all
     * @returns {number}
     */
    frame() {
        const ret = wasm.farcrowd_frame(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} k
     * @param {number} s
     * @param {number} n
     */
    give_index(k, s, n) {
        wasm.farcrowd_give_index(this.__wbg_ptr, k, s, n);
    }
    /**
     * @param {number} k
     * @param {number} s
     * @param {number} n
     */
    give_verts(k, s, n) {
        wasm.farcrowd_give_verts(this.__wbg_ptr, k, s, n);
    }
    /**
     * the lengths of the draws' rows and the matrices (three's textures' data)
     * @param {number} k
     * @returns {number}
     */
    ids_len(k) {
        const ret = wasm.farcrowd_ids_len(this.__wbg_ptr, k);
        return ret >>> 0;
    }
    /**
     * @param {number} k
     * @returns {number}
     */
    ids_ptr(k) {
        const ret = wasm.farcrowd_ids_ptr(this.__wbg_ptr, k);
        return ret >>> 0;
    }
    /**
     * a batch's room: vertices, indices, draws
     * @param {number} k
     * @param {number} verts
     * @param {number} index
     * @param {number} rows
     */
    kind(k, verts, index, rows) {
        wasm.farcrowd_kind(this.__wbg_ptr, k, verts, index, rows);
    }
    /**
     * @returns {number}
     */
    levels_ptr() {
        const ret = wasm.farcrowd_levels_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} k
     * @returns {number}
     */
    mats_len(k) {
        const ret = wasm.farcrowd_mats_len(this.__wbg_ptr, k);
        return ret >>> 0;
    }
    /**
     * @param {number} k
     * @returns {number}
     */
    mats_ptr(k) {
        const ret = wasm.farcrowd_mats_ptr(this.__wbg_ptr, k);
        return ret >>> 0;
    }
    /**
     * a map's levels for a layer `size` px square: its pixels (`w` x `h`, RGBA, rows from the top as decoded)
     * resampled to `size` (bilinear, as light for sRGB) unless already that, then halved to 1 px (each texel the mean
     * of the four under it, as light for sRGB); every level one after the other, read at `levels_ptr`. Its length
     * (`flip`: its rows from the bottom, as three sends a picture with flipY)
     * @param {Uint8Array} src
     * @param {number} w
     * @param {number} h
     * @param {number} size
     * @param {boolean} srgb
     * @param {boolean} flip
     * @returns {number}
     */
    mips(src, w, h, size, srgb, flip) {
        const ptr0 = passArray8ToWasm0(src, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.farcrowd_mips(this.__wbg_ptr, ptr0, len0, w, h, size, srgb, flip);
        return ret >>> 0;
    }
    /**
     * room for `people` people and `kinds` batches (each given its room by `kind`)
     * @param {number} people
     * @param {number} kinds
     */
    constructor(people, kinds) {
        const ret = wasm.farcrowd_new(people, kinds);
        this.__wbg_ptr = ret;
        FarCrowdFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @returns {number}
     */
    places_ptr() {
        const ret = wasm.farcrowd_places_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {Uint16Array} src
     * @param {number} base
     * @returns {number}
     */
    rebase16(src, base) {
        const ptr0 = passArray16ToWasm0(src, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.farcrowd_rebase16(this.__wbg_ptr, ptr0, len0, base);
        return ret >>> 0;
    }
    /**
     * a geometry's indices moved by `base` (its vertices' first in the batch), read at `scratch_ptr`
     * @param {Uint32Array} src
     * @param {number} base
     * @returns {number}
     */
    rebase32(src, base) {
        const ptr0 = passArray32ToWasm0(src, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.farcrowd_rebase32(this.__wbg_ptr, ptr0, len0, base);
        return ret >>> 0;
    }
    /**
     * @param {number} k
     * @returns {number}
     */
    rows_hi(k) {
        const ret = wasm.farcrowd_rows_hi(this.__wbg_ptr, k);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    scratch_ptr() {
        const ret = wasm.farcrowd_scratch_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    seen_ptr() {
        const ret = wasm.farcrowd_seen_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} k
     * @returns {number}
     */
    starts_ptr(k) {
        const ret = wasm.farcrowd_starts_ptr(this.__wbg_ptr, k);
        return ret >>> 0;
    }
    /**
     * @param {number} k
     * @param {number} n
     * @returns {number}
     */
    take_index(k, n) {
        const ret = wasm.farcrowd_take_index(this.__wbg_ptr, k, n);
        return ret;
    }
    /**
     * `n` vertices' room in batch `k`, its first (-1: none)
     * @param {number} k
     * @param {number} n
     * @returns {number}
     */
    take_verts(k, n) {
        const ret = wasm.farcrowd_take_verts(this.__wbg_ptr, k, n);
        return ret;
    }
    /**
     * @param {number} k
     * @returns {number}
     */
    used_index(k) {
        const ret = wasm.farcrowd_used_index(this.__wbg_ptr, k);
        return ret >>> 0;
    }
    /**
     * @param {number} k
     * @returns {number}
     */
    used_rows(k) {
        const ret = wasm.farcrowd_used_rows(this.__wbg_ptr, k);
        return ret >>> 0;
    }
    /**
     * what batch `k` has handed out: vertices, indices, rows
     * @param {number} k
     * @returns {number}
     */
    used_verts(k) {
        const ret = wasm.farcrowd_used_verts(this.__wbg_ptr, k);
        return ret >>> 0;
    }
}
if (Symbol.dispose) FarCrowd.prototype[Symbol.dispose] = FarCrowd.prototype.free;

export class PathWalk {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        PathWalkFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_pathwalk_free(ptr, 0);
    }
    clear() {
        wasm.pathwalk_clear(this.__wbg_ptr);
    }
    /**
     * the `most` nearest a place within `range` (m), walkers by their number and the standing after them; one that is drawn already keeps its place against
     * one a little nearer
     * @param {number} x
     * @param {number} y
     * @param {number} most
     * @param {number} range
     * @returns {Uint32Array}
     */
    nearest(x, y, most, range) {
        const ret = wasm.pathwalk_nearest(this.__wbg_ptr, x, y, most, range);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    constructor() {
        const ret = wasm.pathwalk_new();
        this.__wbg_ptr = ret;
        PathWalkFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @returns {number}
     */
    out_ptr() {
        const ret = wasm.pathwalk_out_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * a path (x, y pairs), `people` on it, spread along it by `seed`; how many walkers there are now
     * @param {Float64Array} pts
     * @param {boolean} closed
     * @param {number} width
     * @param {number} people
     * @param {number} seed
     * @returns {number}
     */
    path(pts, closed, width, people, seed) {
        const ptr0 = passArrayF64ToWasm0(pts, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.pathwalk_path(this.__wbg_ptr, ptr0, len0, closed, width, people, seed);
        return ret >>> 0;
    }
    /**
     * @param {number} i
     * @param {boolean} on
     */
    set_made(i, on) {
        wasm.pathwalk_set_made(this.__wbg_ptr, i, on);
    }
    /**
     * a walker's own pace (m/s, its clip's on its body)
     * @param {number} i
     * @param {number} v
     */
    set_v(i, v) {
        wasm.pathwalk_set_v(this.__wbg_ptr, i, v);
    }
    /**
     * those who stand (x, y pairs): gone round. Told after the paths
     * @param {Float64Array} at
     */
    stand(at) {
        const ptr0 = passArrayF64ToWasm0(at, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.pathwalk_stand(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * @param {number} dt
     */
    step(dt) {
        wasm.pathwalk_step(this.__wbg_ptr, dt);
    }
    /**
     * @returns {number}
     */
    travel_ptr() {
        const ret = wasm.pathwalk_travel_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
}
if (Symbol.dispose) PathWalk.prototype[Symbol.dispose] = PathWalk.prototype.free;

/**
 * the far stand-in's base layer's rest (farBody.ts FarStandIn): the variant's rest and Adam's offset from the
 * person's skin, which the scale leaves as it is: `rest[i] + offset[i] / scale`, in doubles and rounded once as
 * JavaScript's numbers are, so the same floats as the TypeScript's to the bit
 * @param {Float32Array} rest
 * @param {Float32Array} offset
 * @param {number} scale
 * @returns {Float32Array}
 */
export function layer_rest(rest, offset, scale) {
    const ptr0 = passArrayF32ToWasm0(rest, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArrayF32ToWasm0(offset, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.layer_rest(ptr0, len0, ptr1, len1, scale);
    var v3 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v3;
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
        "./accra_crowd_bg.js": import0,
    };
}

const CrowdWalkFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_crowdwalk_free(ptr, 1));
const FarCrowdFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_farcrowd_free(ptr, 1));
const PathWalkFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_pathwalk_free(ptr, 1));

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
        module_or_path = new URL('accra_crowd_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
