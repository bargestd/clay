/* @ts-self-types="./accra_vis.d.ts" */

export class Vis {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        VisFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_vis_free(ptr, 0);
    }
    /**
     * A building chunk's occluders (src/gen/occluders.ts): per building n, y0, y1 (dm), then n vertices (dm from the
     * chunk centre, x east, y north), counter-clockwise. `ox`, `oy`: the chunk centre (m; x east, y north).
     * @param {number} key
     * @param {number} ox
     * @param {number} oy
     * @param {Int16Array} data
     */
    add_chunk(key, ox, oy, data) {
        const ptr0 = passArray16ToWasm0(data, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.vis_add_chunk(this.__wbg_ptr, key, ox, oy, ptr0, len0);
    }
    /**
     * A hand-built model's solid upright walls (UPRIGHT numbers each, metres of the world), by a key of its own: each hides like a building of one wall.
     * @param {number} key
     * @param {Float32Array} data
     */
    add_uprights(key, data) {
        const ptr0 = passArrayF32ToWasm0(data, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.vis_add_uprights(this.__wbg_ptr, key, ptr0, len0);
    }
    /**
     * buildings drawn at the last request
     * @returns {number}
     */
    buildings() {
        const ret = wasm.vis_buildings(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    chunk_count() {
        const ret = wasm.vis_chunk_count(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * One request: `vp` the camera's projection times view (16 numbers, column-major), the camera in three's axes,
     * the occluders' range (m). `side`, `up`: how far along the ground and up or down the eye may be from there when the
     * answer is used (m): the walls' edges are drawn in by as much as they can move against what is behind them. `turn`: how
     * far it may have turned by then (radians): the walls are drawn over that much more than the view. Returns how many boxes
     * are hidden; `out()` holds for each 1 where it is, 2 where it is and goes on past the side of what was drawn (it holds
     * only while the camera has turned no more than that), 0 where it may show.
     * @param {Float32Array} vp
     * @param {number} cx
     * @param {number} cy
     * @param {number} cz
     * @param {number} range
     * @param {number} side
     * @param {number} up
     * @param {number} turn
     * @returns {number}
     */
    cull(vp, cx, cy, cz, range, side, up, turn) {
        const ptr0 = passArrayF32ToWasm0(vp, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.vis_cull(this.__wbg_ptr, ptr0, len0, cx, cy, cz, range, side, up, turn);
        return ret >>> 0;
    }
    /**
     * Ids no longer judged.
     * @param {Uint32Array} ids
     */
    free_boxes(ids) {
        const ptr0 = passArray32ToWasm0(ids, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.vis_free_boxes(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * @param {number} w
     * @param {number} h
     */
    constructor(w, h) {
        const ret = wasm.vis_new(w, h);
        this.__wbg_ptr = ret;
        VisFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @returns {number}
     */
    out_len() {
        const ret = wasm.vis_out_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    out_ptr() {
        const ret = wasm.vis_out_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} key
     */
    remove_chunk(key) {
        wasm.vis_remove_chunk(this.__wbg_ptr, key);
    }
    /**
     * Boxes to judge: `ids[k]` takes `boxes[6k .. 6k + 6]` (min x, y, z, max x, y, z in three's axes).
     * `casts[k]`: 1 where what it is of casts the sun's shadow (none given: none does).
     * @param {Uint32Array} ids
     * @param {Float32Array} boxes
     * @param {Uint8Array} casts
     */
    set_boxes(ids, boxes, casts) {
        const ptr0 = passArray32ToWasm0(ids, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(boxes, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray8ToWasm0(casts, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        wasm.vis_set_boxes(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2);
    }
    /**
     * The ground's heights on a grid (rows from north to south, `nx` a row; three's x and z of the first; `step` apart, m): where the sun's shadows end
     * @param {number} x0
     * @param {number} z0
     * @param {number} step
     * @param {number} nx
     * @param {Float32Array} heights
     */
    set_ground(x0, z0, step, nx, heights) {
        const ptr0 = passArrayF32ToWasm0(heights, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.vis_set_ground(this.__wbg_ptr, x0, z0, step, nx, ptr0, len0);
    }
    /**
     * Whose shadow may be seen, after `cull` and by its picture: `(sx, sy, sz)` the way to the sun (a unit), `ends` three numbers a cascade: the view depths it is read between and how
     * far off a shadow's soft edge is read (m; one after the other, at most eight cascades). Each caster's box goes down along the light to the ground, a piece at a time; a piece out of the wider view, or behind the walls,
     * shades nothing that is seen. `shaded_ptr` holds a bit a cascade for each box. As the answers `2` of `cull`, it holds only while the eye has gone and turned no more than was asked for.
     * Returns how many casters shade nothing that is seen
     * @param {number} sx
     * @param {number} sy
     * @param {number} sz
     * @param {number} side
     * @param {Float32Array} ends
     * @returns {number}
     */
    shade(sx, sy, sz, side, ends) {
        const ptr0 = passArrayF32ToWasm0(ends, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.vis_shade(this.__wbg_ptr, sx, sy, sz, side, ptr0, len0);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    shaded_len() {
        const ret = wasm.vis_shaded_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    shaded_ptr() {
        const ret = wasm.vis_shaded_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * walls drawn at the last request
     * @returns {number}
     */
    walls() {
        const ret = wasm.vis_walls(this.__wbg_ptr);
        return ret >>> 0;
    }
}
if (Symbol.dispose) Vis.prototype[Symbol.dispose] = Vis.prototype.free;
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
        "./accra_vis_bg.js": import0,
    };
}

const VisFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_vis_free(ptr, 1));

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
        module_or_path = new URL('accra_vis_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
