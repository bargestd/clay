/* @ts-self-types="./accra_ladder.d.ts" */

export class LadderPick {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        LadderPickFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_ladderpick_free(ptr, 0);
    }
    /**
     * the people it has room for (`io` holds as many blocks; `changes` twice as many numbers)
     * @returns {number}
     */
    capacity() {
        const ret = wasm.ladderpick_capacity(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    changes_ptr() {
        const ret = wasm.ladderpick_changes_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    clock() {
        const ret = wasm.ladderpick_clock(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    counts_ptr() {
        const ret = wasm.ladderpick_counts_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    io_ptr() {
        const ret = wasm.ladderpick_io_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the ladder's levels: each one's line (px), its lower part's line (0: none) and its body (-1: not drawn)
     * @param {Float64Array} lines
     * @param {Float64Array} lows
     * @param {Int32Array} bodies
     */
    constructor(lines, lows, bodies) {
        const ptr0 = passArrayF64ToWasm0(lines, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF64ToWasm0(lows, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray32ToWasm0(bodies, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ret = wasm.ladderpick_new(ptr0, len0, ptr1, len1, ptr2, len2);
        this.__wbg_ptr = ret;
        LadderPickFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * the frame's pick over the first `n` people in `io`: `k` the screen's pixels a metre a metre off (its height over
     * twice the tangent of half the field of view), the camera at (cx, cy, cz), `dt` s on; `scale` LINES.scale,
     * `shadow_last` LADDER_RANK.shadowLast, `keep`, `take_s` and `below` CAP's (take_s 0: the pick before 14 Dec 2026),
     * `switches` the body's switches a frame, `c0` … `c4` the caps (Infinity: none). The number of changes
     * @param {number} n
     * @param {number} k
     * @param {number} cx
     * @param {number} cy
     * @param {number} cz
     * @param {number} dt
     * @param {number} scale
     * @param {boolean} shadow_last
     * @param {number} keep
     * @param {number} take_s
     * @param {number} below
     * @param {number} switches
     * @param {number} c0
     * @param {number} c1
     * @param {number} c2
     * @param {number} c3
     * @param {number} c4
     * @returns {number}
     */
    pick(n, k, cx, cy, cz, dt, scale, shadow_last, keep, take_s, below, switches, c0, c1, c2, c3, c4) {
        const ret = wasm.ladderpick_pick(this.__wbg_ptr, n, k, cx, cy, cz, dt, scale, shadow_last, keep, take_s, below, switches, c0, c1, c2, c3, c4);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    press_ptr() {
        const ret = wasm.ladderpick_press_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * room for `n` people (the state of those it had kept; a new one's zero), as ladder.ts grows its arrays: to twice
     * the people, at least 16, when it has fewer than `n`
     * @param {number} n
     */
    reserve(n) {
        wasm.ladderpick_reserve(this.__wbg_ptr, n);
    }
    /**
     * @returns {number}
     */
    seated_ptr() {
        const ret = wasm.ladderpick_seated_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the ladder's clock, and a person's state, taken from the TypeScript's pick (the first frame this one picks)
     * @param {number} t
     */
    set_clock(t) {
        wasm.ladderpick_set_clock(this.__wbg_ptr, t);
    }
    /**
     * @param {number} i
     * @param {number} since
     * @param {number} press
     * @param {number} seated
     */
    set_person(i, since, press, seated) {
        wasm.ladderpick_set_person(this.__wbg_ptr, i, since, press, seated);
    }
    /**
     * the state, for the proof against the TypeScript (ladderproof.mjs)
     * @returns {number}
     */
    since_ptr() {
        const ret = wasm.ladderpick_since_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
}
if (Symbol.dispose) LadderPick.prototype[Symbol.dispose] = LadderPick.prototype.free;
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
        "./accra_ladder_bg.js": import0,
    };
}

const LadderPickFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_ladderpick_free(ptr, 1));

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

function passArray32ToWasm0(arg, malloc) {
    const ptr = malloc(arg.length * 4, 4) >>> 0;
    getUint32ArrayMemory0().set(arg, ptr / 4);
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
    cachedFloat64ArrayMemory0 = null;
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
        module_or_path = new URL('accra_ladder_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
