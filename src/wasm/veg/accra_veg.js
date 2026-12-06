/* @ts-self-types="./accra_veg.d.ts" */

export class Selector {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        SelectorFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_selector_free(ptr, 0);
    }
    /**
     * A chunk's plants: `inst` is x, y, z, scale a plant (x and z from the chunk origin, y the ground height), `prm`
     * its four parameter bytes, `cells` the 16 cell counts in order.
     * @param {number} key
     * @param {number} ox
     * @param {number} oz
     * @param {Float32Array} inst
     * @param {Uint8Array} prm
     * @param {Uint16Array} cells
     */
    add_chunk(key, ox, oz, inst, prm, cells) {
        const ptr0 = passArrayF32ToWasm0(inst, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray8ToWasm0(prm, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray16ToWasm0(cells, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        wasm.selector_add_chunk(this.__wbg_ptr, key, ox, oz, ptr0, len0, ptr1, len1, ptr2, len2);
    }
    /**
     * How much tree stands over each part of the square of side `2 half` centred on (`ox`, `oz`) (a chunk's), as
     * CAN_N x CAN_N bytes (row j at z = oz - half + (j + 0.5) cell, x the same way): 255 under a crown, falling off
     * to 0 a little past its edge, where its leaves still fall. From the trees of every loaded chunk that reach the
     * square, so a crown over a chunk's edge is in both chunks' tiles; shrubs and plants under 3 m left out. The
     * roads' fallen leaves lie only where this is (src/render/canopyAtlas.ts, roadMaterial.ts ROAD_LEAVES). Returns
     * the trees laid; the tile is at `canopy_ptr` until the next call.
     * @param {number} ox
     * @param {number} oz
     * @param {number} half
     * @returns {number}
     */
    canopy(ox, oz, half) {
        const ret = wasm.selector_canopy(this.__wbg_ptr, ox, oz, half);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    canopy_ptr() {
        const ret = wasm.selector_canopy_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    chunk_count() {
        const ret = wasm.selector_chunk_count(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    far_b_ptr() {
        const ret = wasm.selector_far_b_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * The chunk last added: its block (u32::MAX: it has no impostors), the first plant of its run, its plants, its
     * block's origin, and its vertices (`far_n() * verts` records in `far_f` and `far_b`).
     * @returns {number}
     */
    far_block() {
        const ret = wasm.selector_far_block(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the block the last add or remove left without a chunk (u32::MAX: none): the page may free it
     * @returns {number}
     */
    far_emptied() {
        const ret = wasm.selector_far_emptied(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    far_f_ptr() {
        const ret = wasm.selector_far_f_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    far_n() {
        const ret = wasm.selector_far_n(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    far_ox() {
        const ret = wasm.selector_far_ox(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    far_oz() {
        const ret = wasm.selector_far_oz(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    far_start() {
        const ret = wasm.selector_far_start(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the last pass in numbers (HEAD floats): the lists' counts, the thresholds at 24, plants looked at at 27, runs
     * at 33, plants held at 34, blocks in use at 35
     * @returns {number}
     */
    head_ptr() {
        const ret = wasm.selector_head_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * where list `l` (model * 4 + rung) is in the output, and how many records the last pass put there
     * @param {number} l
     * @returns {number}
     */
    list_at(l) {
        const ret = wasm.selector_list_at(this.__wbg_ptr, l);
        return ret >>> 0;
    }
    /**
     * @param {number} l
     * @returns {number}
     */
    list_count(l) {
        const ret = wasm.selector_list_count(this.__wbg_ptr, l);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    loaded() {
        const ret = wasm.selector_loaded(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * `caps`: the records each model's list may hold on each rung (cards, mid crown, far crown, shadow), then each
     * shrub kind's on its near and far rungs, fade bands included
     * @param {Uint32Array} caps
     */
    constructor(caps) {
        const ptr0 = passArray32ToWasm0(caps, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.selector_new(ptr0, len0);
        this.__wbg_ptr = ret;
        SelectorFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @returns {number}
     */
    out_b_ptr() {
        const ret = wasm.selector_out_b_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    out_f_ptr() {
        const ret = wasm.selector_out_f_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * records `out_f` and `out_b` hold (every list's place, used or not)
     * @returns {number}
     */
    out_len() {
        const ret = wasm.selector_out_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    ranges_len() {
        const ret = wasm.selector_ranges_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the runs of impostors in view: block, first index byte, indices, three floats a run
     * @returns {number}
     */
    ranges_ptr() {
        const ret = wasm.selector_ranges_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} key
     */
    remove_chunk(key) {
        wasm.selector_remove_chunk(this.__wbg_ptr, key);
    }
    /**
     * The instance lists for a camera. `p`:
     *   0..3  camera position (world, three.js axes)
     *   3     pixels a metre of plant covers at a metre's distance (viewport height / (2 tan(fov / 2)))
     *   4..7  pixel heights where cards, the mid crown and the far crown end (0 for cards: none on this preset)
     *   7     fade band (share of a threshold on each side of it)
     *   8     extra share kept on each side for the camera's travel until the next call
     *   9..12 caps: plants as cards, as mid crowns, as far crowns
     *   12    shadow range (m, horizontal; 0 = none)   13 its cap
     *   14,15 the origin the records are written from (x, z)
     *   16..40 six planes of the (widened) view frustum, normals inward: nx, ny, nz, d
     *   40    the radius impostors are drawn within (m, horizontal)   41 the height on screen under which they are not (px)
     * The records are in `out_f` and `out_b` at each list's place; the counts and the rest are in `head`. Returns the
     * number of records written.
     * @param {Float32Array} p
     * @returns {number}
     */
    select(p) {
        const ptr0 = passArrayF32ToWasm0(p, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.selector_select(this.__wbg_ptr, ptr0, len0);
        return ret >>> 0;
    }
    /**
     * Keep the impostors: `verts` vertices a plant (4, or 8 with a trunk strip), `plants` to a block, a chunk within
     * `span` metres of its block's origin.
     * @param {number} verts
     * @param {number} plants
     * @param {number} span
     */
    set_far(verts, plants, span) {
        wasm.selector_set_far(this.__wbg_ptr, verts, plants, span);
    }
    /**
     * per shrub kind: its height at scale 1 (m)
     * @param {Float32Array} height
     */
    set_shrubs(height) {
        const ptr0 = passArrayF32ToWasm0(height, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.selector_set_shrubs(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * per species: plant height at scale 1 (m) and the model it is drawn with
     * @param {Float32Array} height
     * @param {Uint8Array} arch
     */
    set_species(height, arch) {
        const ptr0 = passArrayF32ToWasm0(height, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray8ToWasm0(arch, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        wasm.selector_set_species(this.__wbg_ptr, ptr0, len0, ptr1, len1);
    }
    /**
     * the pixel thresholds of the last pass (0 cards, 1 mid crown, 2 far crown); f32::MAX = that rung is off
     * @param {number} k
     * @returns {number}
     */
    shrub_threshold(k) {
        const ret = wasm.selector_shrub_threshold(this.__wbg_ptr, k);
        return ret;
    }
    /**
     * @param {number} k
     * @returns {number}
     */
    threshold(k) {
        const ret = wasm.selector_threshold(this.__wbg_ptr, k);
        return ret;
    }
    /**
     * plants the last pass looked at one by one, and plants held
     * @returns {number}
     */
    visited() {
        const ret = wasm.selector_visited(this.__wbg_ptr);
        return ret >>> 0;
    }
}
if (Symbol.dispose) Selector.prototype[Symbol.dispose] = Selector.prototype.free;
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
        "./accra_veg_bg.js": import0,
    };
}

const SelectorFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_selector_free(ptr, 1));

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

async function __wbg_init(module_or_path) {
    if (wasm !== undefined) return wasm;


    if (module_or_path !== undefined) {
        if (Object.getPrototypeOf(module_or_path) === Object.prototype) {
            ({module_or_path} = module_or_path)
        } else {
            console.warn('using deprecated parameters for the initialization function; pass a single object instead')
        }
    }

    if (module_or_path === undefined) {
        module_or_path = new URL('accra_veg_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
