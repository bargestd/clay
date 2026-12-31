/* @ts-self-types="./accra_tops.d.ts" */

export class Tops {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        TopsFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_tops_free(ptr, 0);
    }
    /**
     * a new grid over the chunk's square (world x east, y north, m) and REACH round it
     * @param {number} cx0
     * @param {number} cy0
     * @param {number} cx1
     * @param {number} cy1
     */
    begin(cx0, cy0, cx1, cy1) {
        wasm.tops_begin(this.__wbg_ptr, cx0, cy0, cx1, cy1);
    }
    /**
     * room for n bytes of colours, four a corner: the fourth is the finish (src/render/heroMaterial.ts)
     * @param {number} n
     * @returns {number}
     */
    col_ptr(n) {
        const ret = wasm.tops_col_ptr(this.__wbg_ptr, n);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    corner_nx() {
        const ret = wasm.tops_corner_nx(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    corner_ny() {
        const ret = wasm.tops_corner_ny(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    corner_ptr() {
        const ret = wasm.tops_corner_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    corner_x0() {
        const ret = wasm.tops_corner_x0(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    corner_y0() {
        const ret = wasm.tops_corner_y0(this.__wbg_ptr);
        return ret;
    }
    /**
     * face records (src/gen/hero/out.ts HeroFaces), staged as the corners a, b, c, d one after the other (count * 3
     * floats each), about (ox, 0, oz): the triangles a, b, c and a, c, d
     * @param {number} count
     * @param {number} ox
     * @param {number} oz
     */
    faces(count, ox, oz) {
        wasm.tops_faces(this.__wbg_ptr, count, ox, oz);
    }
    /**
     * with the lattice's terrain written (each at least 0): empties the cells at the ground's height and crops; the
     * result's length in bytes (0 when no cell is left), read through out_ptr and the out_* numbers
     * @returns {number}
     */
    finish() {
        const ret = wasm.tops_finish(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * room for n 16-bit indices (a mesh whose indices are a Uint16Array, staged without widening)
     * @param {number} n
     * @returns {number}
     */
    idx16_ptr(n) {
        const ret = wasm.tops_idx16_ptr(this.__wbg_ptr, n);
        return ret >>> 0;
    }
    /**
     * room for n indices
     * @param {number} n
     * @returns {number}
     */
    idx_ptr(n) {
        const ret = wasm.tops_idx_ptr(this.__wbg_ptr, n);
        return ret >>> 0;
    }
    /**
     * listed triangles: n_pos floats, nine a triangle
     * @param {number} n_pos
     * @param {number} ox
     * @param {number} oz
     */
    listed(n_pos, ox, oz) {
        wasm.tops_listed(this.__wbg_ptr, n_pos, ox, oz);
    }
    /**
     * the box of the cells marked and the lattice over it: the number of lattice corners whose terrain the caller
     * is to write through `corner_ptr` (corner (a, b) at x = corner_x0 + a * 32, y = corner_y0 + b * 32, row by row),
     * 0 when nothing was marked
     * @returns {number}
     */
    marked() {
        const ret = wasm.tops_marked(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the same with the 16-bit indices staged through `idx16_ptr`
     * @param {number} n_pos
     * @param {number} n_idx
     * @param {number} ox
     * @param {number} oz
     */
    mesh16(n_pos, n_idx, ox, oz) {
        wasm.tops_mesh16(this.__wbg_ptr, n_pos, n_idx, ox, oz);
    }
    /**
     * an indexed mesh: n_pos floats of positions (three's axes, about (ox, 0, oz)) and n_idx indices, as staged
     * @param {number} n_pos
     * @param {number} n_idx
     * @param {number} ox
     * @param {number} oz
     */
    mesh(n_pos, n_idx, ox, oz) {
        wasm.tops_mesh(this.__wbg_ptr, n_pos, n_idx, ox, oz);
    }
    /**
     * @returns {number}
     */
    need_ptr() {
        const ret = wasm.tops_need_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    constructor() {
        const ret = wasm.tops_new();
        this.__wbg_ptr = ret;
        TopsFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @returns {number}
     */
    out_base() {
        const ret = wasm.tops_out_base(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    out_nx() {
        const ret = wasm.tops_out_nx(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    out_ny() {
        const ret = wasm.tops_out_ny(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    out_ptr() {
        const ret = wasm.tops_out_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    out_x0() {
        const ret = wasm.tops_out_x0(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    out_y0() {
        const ret = wasm.tops_out_y0(this.__wbg_ptr);
        return ret;
    }
    /**
     * room for n floats of positions; the caller writes them at the pointer returned (a view made after this call)
     * @param {number} n
     * @returns {number}
     */
    pos_ptr(n) {
        const ret = wasm.tops_pos_ptr(this.__wbg_ptr, n);
        return ret >>> 0;
    }
    /**
     * the staged corners put where they stand: by three's own sixteen numbers, in place (before `walls_of`)
     * @param {number} n_pos
     * @param {Float32Array} m
     */
    stand(n_pos, m) {
        const ptr0 = passArrayF32ToWasm0(m, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.tops_stand(this.__wbg_ptr, n_pos, ptr0, len0);
    }
    /**
     * an indexed mesh in an object's own axes, turned about the vertical (cosine c, sine s of three's rotation.y)
     * and standing at (ox, oy, oz) in three's axes
     * @param {number} n_pos
     * @param {number} n_idx
     * @param {number} ox
     * @param {number} oy
     * @param {number} oz
     * @param {number} c
     * @param {number} s
     */
    turned(n_pos, n_idx, ox, oy, oz, c, s) {
        wasm.tops_turned(this.__wbg_ptr, n_pos, n_idx, ox, oy, oz, c, s);
    }
    /**
     * The solid upright walls among listed triangles (n_pos floats, nine a triangle, in world axes, and their colours, as
     * staged) drawn from both sides: how many (uprights.rs WALL numbers each at `walls_ptr`)
     * @param {number} n_pos
     * @returns {number}
     */
    walls(n_pos) {
        const ret = wasm.tops_walls(this.__wbg_ptr, n_pos);
        return ret >>> 0;
    }
    /**
     * The same among an indexed mesh's triangles (in world axes, about (x, z)), each seen from its own side alone: a chunk's compound walls. None under a metre
     * wide is told: their piers' faces are two thirds of them and hide next to nothing
     * @param {number} n_pos
     * @param {number} n_idx
     * @param {number} x
     * @param {number} z
     * @returns {number}
     */
    walls_of(n_pos, n_idx, x, z) {
        const ret = wasm.tops_walls_of(this.__wbg_ptr, n_pos, n_idx, x, z);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    walls_ptr() {
        const ret = wasm.tops_walls_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
}
if (Symbol.dispose) Tops.prototype[Symbol.dispose] = Tops.prototype.free;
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
        "./accra_tops_bg.js": import0,
    };
}

const TopsFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_tops_free(ptr, 1));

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
        module_or_path = new URL('accra_tops_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
