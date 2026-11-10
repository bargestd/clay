/* @ts-self-types="./accra_grass.d.ts" */

export class Grass {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        GrassFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_grass_free(ptr, 0);
    }
    /**
     * a mesh that brings grass: its positions (xyz), its triangles (none: in order), a byte a vertex (1: on grass), its
     * world matrix (column-major). Each grass triangle's box marks the 2 m cells under it
     * @param {number} id
     * @param {Float32Array} pos
     * @param {Uint32Array} index
     * @param {Uint8Array} mark
     * @param {Float32Array} m
     */
    add_mesh(id, pos, index, mark, m) {
        const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(index, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray8ToWasm0(mark, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArrayF32ToWasm0(m, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        wasm.grass_add_mesh(this.__wbg_ptr, id, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3);
    }
    /**
     * The tiles each ring should draw this frame, in three parts by their nearest distance (each part is drawn thinned
     * for its own nearest distance: a ring's square reaches well past its own distance at its corners), each part's
     * tiles in the open and under trees only apart (those under trees are drawn with fewer blades, and only within
     * their own reach).
     *   cam: camera x, y, z (world), the ground's height under it, the reach (m); [7] the reach under trees (m)
     *   vp: the view-projection to cull with (padded by the caller), column-major
     *   rings: per ring tile (m), half its square (m), the index of the ring within it (-1: none), and the distances
     *   (m) its second and third parts begin at
     *   out: per ring, part and ground (full, thin) its tiles (i, j a pair, from its square's west and north corner),
     *   at offsets of `cap` pairs a list
     *   info: per ring its six lists' tile counts, then its square's corner (x0, z0)
     * @param {Float32Array} cam
     * @param {Float32Array} vp
     * @param {Float32Array} rings
     * @param {number} cap
     * @param {Uint16Array} out
     * @param {Float32Array} info
     */
    cull(cam, vp, rings, cap, out, info) {
        const ptr0 = passArrayF32ToWasm0(cam, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(vp, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF32ToWasm0(rings, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        var ptr3 = passArray16ToWasm0(out, wasm.__wbindgen_malloc);
        var len3 = WASM_VECTOR_LEN;
        var ptr4 = passArrayF32ToWasm0(info, wasm.__wbindgen_malloc);
        var len4 = WASM_VECTOR_LEN;
        wasm.grass_cull(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, cap, ptr3, len3, out, ptr4, len4, info);
    }
    constructor() {
        const ret = wasm.grass_new();
        this.__wbg_ptr = ret;
        GrassFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * The plants that stand round the camera, each kind's near ones and far ones.
     *   cam: camera x, y, z (world), the ground's height under it, the blades' reach, the near models' reach (m), the
     *   plants' reach (m)
     *   vp: the view-projection to cull with (padded), column-major
     *   kinds: per kind its plants a m² on average, its patches' size (m), its tallest (m), a share of the cell it fills
     *   out: per kind and model (near, far) its plants as (x, z from the camera's 4 m cell corner, seed, -), at offsets
     *   of `cap` plants each; counts: per kind and model how many
     * @param {Float32Array} cam
     * @param {Float32Array} vp
     * @param {Float32Array} kinds
     * @param {number} cap
     * @param {Float32Array} out
     * @param {Uint32Array} counts
     */
    plants(cam, vp, kinds, cap, out, counts) {
        const ptr0 = passArrayF32ToWasm0(cam, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(vp, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF32ToWasm0(kinds, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        var ptr3 = passArrayF32ToWasm0(out, wasm.__wbindgen_malloc);
        var len3 = WASM_VECTOR_LEN;
        var ptr4 = passArray32ToWasm0(counts, wasm.__wbindgen_malloc);
        var len4 = WASM_VECTOR_LEN;
        wasm.grass_plants(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, cap, ptr3, len3, out, ptr4, len4, counts);
    }
    /**
     * a mesh left: its grass out of the cells it marked
     * @param {number} id
     */
    remove_mesh(id) {
        wasm.grass_remove_mesh(this.__wbg_ptr, id);
    }
    /**
     * the ground classes (a byte a 10 m cell, the class in its low nibble; rows north to south from y1), as the terrain
     * has them, which of them grow grass (a bit a class: the Grass settings' "grows on"; grass 2 and the sparse class 4
     * by default, the forest floor 3 too) and which in the open (all but the forest floor: its tiles are listed apart),
     * each widened by a cell
     * @param {Uint8Array} classes
     * @param {number} w
     * @param {number} h
     * @param {number} x0
     * @param {number} y1
     * @param {number} grows
     * @param {number} full
     */
    set_classes(classes, w, h, x0, y1, grows, full) {
        const ptr0 = passArray8ToWasm0(classes, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.grass_set_classes(this.__wbg_ptr, ptr0, len0, w, h, x0, y1, grows, full);
    }
}
if (Symbol.dispose) Grass.prototype[Symbol.dispose] = Grass.prototype.free;
function __wbg_get_imports() {
    const import0 = {
        __proto__: null,
        __wbg___wbindgen_copy_to_typed_array_88899a52af046901: function(arg0, arg1, arg2) {
            new Uint8Array(arg2.buffer, arg2.byteOffset, arg2.byteLength).set(getArrayU8FromWasm0(arg0, arg1));
        },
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
        "./accra_grass_bg.js": import0,
    };
}

const GrassFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_grass_free(ptr, 1));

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
        module_or_path = new URL('accra_grass_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
