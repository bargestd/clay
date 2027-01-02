/* @ts-self-types="./accra_home.d.ts" */

export class HomeWork {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        HomeWorkFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_homework_free(ptr, 0);
    }
    /**
     * the doors nearest the hero as the physics' moving boxes, eight (accra-phys movers.rs MOVER_REC, MOVER_CAP: east, north, its middle's height, half sizes along, up and across, turn,
     * rise, 1 there or 0 not); into `bars_ptr`. How many numbers of them are not as last asked: 0, nothing to tell
     * @param {number} e
     * @param {number} n
     * @param {number} u
     * @param {number} a
     * @returns {number}
     */
    bars(e, n, u, a) {
        const ret = wasm.homework_bars(this.__wbg_ptr, e, n, u, a);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    bars_ptr() {
        const ret = wasm.homework_bars_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the door a hand would find from there, looking that way; -1 none
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} dx
     * @param {number} dy
     * @returns {number}
     */
    door(x, y, z, dx, dy) {
        const ret = wasm.homework_door(this.__wbg_ptr, x, y, z, dx, dy);
        return ret;
    }
    /**
     * the floor under a body whose feet are at z: the highest it can step up to
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @returns {number}
     */
    ground(x, y, z) {
        const ret = wasm.homework_ground(this.__wbg_ptr, x, y, z);
        return ret;
    }
    /**
     * what was to be heard since: 1 opens or 2 shuts, its kind, its place
     * @returns {number}
     */
    heard() {
        const ret = wasm.homework_heard(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the hero's feet are here, and he goes that way (nothing where he stands): the doors he comes to open, away from him
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} dx
     * @param {number} dy
     */
    here(x, y, z, dx, dy) {
        wasm.homework_here(this.__wbg_ptr, x, y, z, dx, dy);
    }
    /**
     * @param {number} k
     * @returns {boolean}
     */
    is_open(k) {
        const ret = wasm.homework_is_open(this.__wbg_ptr, k);
        return ret !== 0;
    }
    /**
     * @returns {Uint8Array}
     */
    kinds() {
        const ret = wasm.homework_kinds(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * @returns {number}
     */
    leaves() {
        const ret = wasm.homework_leaves(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * each leaf's place: sixteen floats, three's axes, in the house's own way
     * @returns {number}
     */
    leaves_ptr() {
        const ret = wasm.homework_leaves_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * `blocks`, `floors`: six numbers each (make/house.rs); `doors`: kind, place, the way it runs, width: seven each; `area`: as far as one may go
     * @param {Float32Array} blocks
     * @param {Float32Array} floors
     * @param {Float32Array} doors
     * @param {Float32Array} area
     */
    constructor(blocks, floors, doors, area) {
        const ptr0 = passArrayF32ToWasm0(blocks, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(floors, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF32ToWasm0(doors, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArrayF32ToWasm0(area, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ret = wasm.homework_new(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3);
        this.__wbg_ptr = ret;
        HomeWorkFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * a thing that stops a body, moved (the editor): its block `k`, its middle, its floor, its width, depth and height, its turn; no height: taken away
     * @param {number} k
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} w
     * @param {number} d
     * @param {number} high
     * @param {number} turn
     */
    place(k, x, y, z, w, d, high, turn) {
        wasm.homework_place(this.__wbg_ptr, k, x, y, z, w, d, high, turn);
    }
    /**
     * a hand on the door he looks at: opens or shuts it, and it stays so; its number, or -1
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} dx
     * @param {number} dy
     * @returns {number}
     */
    press(x, y, z, dx, dy) {
        const ret = wasm.homework_press(this.__wbg_ptr, x, y, z, dx, dy);
        return ret;
    }
    /**
     * how high the rain stops over each of `w` by `h` square metres from (e0, n0), 0.1 m a step over `u` (the roof over its rooms; a floor or a deck over one's head outside them)
     * @param {number} e
     * @param {number} n
     * @param {number} a
     * @param {number} e0
     * @param {number} n0
     * @param {number} w
     * @param {number} h
     * @returns {Uint8Array}
     */
    roof_map(e, n, a, e0, n0, w, h) {
        const ret = wasm.homework_roof_map(this.__wbg_ptr, e, n, a, e0, n0, w, h);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * what stands still, as boxes for the game's physics (accra-phys PRIM_REC: box, its middle, half sizes, turn, fixed): the house stands at `e`, `n`, its floor `u` high, turned `a`
     * @param {number} e
     * @param {number} n
     * @param {number} u
     * @param {number} a
     * @returns {Float64Array}
     */
    solids(e, n, u, a) {
        const ret = wasm.homework_solids(this.__wbg_ptr, e, n, u, a);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * a step of a body `r` wide from where its feet are: where it ends, slid along what it meets; `doors`: whether shut ones stop it
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} dx
     * @param {number} dy
     * @param {number} r
     * @param {boolean} doors
     * @returns {Float32Array}
     */
    step(x, y, z, dx, dy, r, doors) {
        const ret = wasm.homework_step(this.__wbg_ptr, x, y, z, dx, dy, r, doors);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Float32Array}
     */
    take_heard() {
        const ret = wasm.homework_take_heard(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * time goes on: how many leaves moved (the fans turn with `fans`)
     * @param {number} dt
     * @param {boolean} fans
     * @returns {number}
     */
    tick(dt, fans) {
        const ret = wasm.homework_tick(this.__wbg_ptr, dt, fans);
        return ret >>> 0;
    }
}
if (Symbol.dispose) HomeWork.prototype[Symbol.dispose] = HomeWork.prototype.free;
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
        "./accra_home_bg.js": import0,
    };
}

const HomeWorkFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_homework_free(ptr, 1));

function getArrayF32FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getFloat32ArrayMemory0().subarray(ptr / 4, ptr / 4 + len);
}

function getArrayF64FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getFloat64ArrayMemory0().subarray(ptr / 8, ptr / 8 + len);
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
        module_or_path = new URL('accra_home_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
