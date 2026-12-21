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
     * a mesh that brings grass: its positions (xyz), its triangles (none: in order), what tells its grass a vertex (a
     * road's layer, a byte each: 11 is grass; or a landmark's colours, four bytes each, the finish in the last, plus 128
     * on a flat polygon: 13 and 14 are grass), its world matrix (column-major). Each grass triangle's box marks the 2 m
     * cells under it
     * @param {number} id
     * @param {Float32Array} pos
     * @param {Uint32Array} index
     * @param {Uint8Array} layer
     * @param {Uint8Array} col
     * @param {Float32Array} m
     */
    add_mesh(id, pos, index, layer, col, m) {
        const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(index, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray8ToWasm0(layer, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArray8ToWasm0(col, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ptr4 = passArrayF32ToWasm0(m, wasm.__wbindgen_malloc);
        const len4 = WASM_VECTOR_LEN;
        wasm.grass_add_mesh(this.__wbg_ptr, id, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4);
    }
    /**
     * The tiles each ring should draw this frame, in three parts by their nearest distance (each part is drawn thinned
     * for its own nearest distance: a ring's square reaches well past its own distance at its corners), each part's
     * tiles in the open and under trees only apart (those under trees are drawn with fewer blades, and only within
     * their own reach).
     *   cam: camera x, y, z (world), the ground's height under it, the reach (m); [7] the reach under trees (m)
     *   vp: the view-projection to cull with (padded by the caller), column-major
     *   rings: per ring tile (m), half its square (m), the index of the ring within it (-1: none), and the distances
     *   (m) its second and third parts begin at, and 1 for a ring of mown blades (its tiles over mown patches only)
     *   info: per ring its six lists' tile counts (full and thin ground, a part after another), then its square's
     *   corner (x0, z0)
     * The tiles themselves (i, j a pair, from the square's west and north corner), a list after another: tiles_ptr,
     * tiles_len.
     *
     * What it costs is the tiles in view: a row's stretch in view is worked out, not looked for tile by tile, and the
     * ground under a tile is asked once, when the ring first comes over it.
     * @param {Float32Array} cam
     * @param {Float32Array} vp
     * @param {Float32Array} rings
     * @param {Float32Array} info
     */
    cull(cam, vp, rings, info) {
        const ptr0 = passArrayF32ToWasm0(cam, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(vp, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF32ToWasm0(rings, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        var ptr3 = passArrayF32ToWasm0(info, wasm.__wbindgen_malloc);
        var len3 = WASM_VECTOR_LEN;
        wasm.grass_cull(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, info);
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
     *   kinds: per kind its plants a m² on average, its patches' size (m; 0 or under: placed evenly, out to minus it if
     *   under), its tallest (m), a share of the cell it fills
     *   cap: the most plants a kind and model; counts: per kind and model how many
     * The plants themselves (x, z from the camera's 4 m cell corner, two seeds), a kind's near ones, its far ones, the
     * next kind's: plants_ptr, plants_len.
     *
     * Where a plant stands is the world's, not the view's: each kind's are placed once, a little past the reach, and
     * again when the camera has gone that far; a frame asks them only their distance and the view.
     * @param {Float32Array} cam
     * @param {Float32Array} vp
     * @param {Float32Array} kinds
     * @param {number} cap
     * @param {Uint32Array} counts
     */
    plants(cam, vp, kinds, cap, counts) {
        const ptr0 = passArrayF32ToWasm0(cam, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(vp, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF32ToWasm0(kinds, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        var ptr3 = passArray32ToWasm0(counts, wasm.__wbindgen_malloc);
        var len3 = WASM_VECTOR_LEN;
        wasm.grass_plants(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, cap, ptr3, len3, counts);
    }
    /**
     * @returns {number}
     */
    plants_len() {
        const ret = wasm.grass_plants_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    plants_ptr() {
        const ret = wasm.grass_plants_ptr(this.__wbg_ptr);
        return ret >>> 0;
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
    /**
     * the fields that are not mown (as set_mown), and each one's grass: 2 all of it, 1 thin, 0 none
     * @param {Float32Array} pts
     * @param {Uint32Array} start
     * @param {Uint8Array} grass
     */
    set_fields(pts, start, grass) {
        const ptr0 = passArrayF32ToWasm0(pts, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(start, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray8ToWasm0(grass, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        wasm.grass_set_fields(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2);
    }
    /**
     * the mown patches' outlines (world x, z; `start`: where each begins, and the end)
     * @param {Float32Array} pts
     * @param {Uint32Array} start
     */
    set_mown(pts, start) {
        const ptr0 = passArrayF32ToWasm0(pts, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(start, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        wasm.grass_set_mown(this.__wbg_ptr, ptr0, len0, ptr1, len1);
    }
    /**
     * @returns {number}
     */
    tiles_len() {
        const ret = wasm.grass_tiles_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    tiles_ptr() {
        const ret = wasm.grass_tiles_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
}
if (Symbol.dispose) Grass.prototype[Symbol.dispose] = Grass.prototype.free;

/**
 * One kind's model (PLANT_KINDS' order), near (lod 0) or far (lod 1), a plant of height h (m). Each array is taken once.
 */
export class Plant {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        PlantFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_plant_free(ptr, 0);
    }
    /**
     * @returns {Uint8Array}
     */
    col() {
        const ret = wasm.plant_col(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * @returns {Uint16Array}
     */
    index() {
        const ret = wasm.plant_index(this.__wbg_ptr);
        var v1 = getArrayU16FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 2, 2);
        return v1;
    }
    /**
     * @param {number} kind
     * @param {number} lod
     * @param {number} h
     * @param {number} seed
     */
    constructor(kind, lod, h, seed) {
        const ret = wasm.plant_new(kind, lod, h, seed);
        this.__wbg_ptr = ret;
        PlantFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @returns {Int8Array}
     */
    nrm() {
        const ret = wasm.plant_nrm(this.__wbg_ptr);
        var v1 = getArrayI8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * @returns {Float32Array}
     */
    pos() {
        const ret = wasm.plant_pos(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Uint8Array}
     */
    sway() {
        const ret = wasm.plant_sway(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
}
if (Symbol.dispose) Plant.prototype[Symbol.dispose] = Plant.prototype.free;

/**
 * A tile: `n` x `n` blades (tufts) jittered over a `size` m square, the triangles by the blades' shares, lowest first.
 * shape: 0 fine, 1 a triangle, 2 a tuft, 3 a mown blade, 4 a mown blade near. Each array is taken once.
 */
export class Tile {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        TileFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_tile_free(ptr, 0);
    }
    /**
     * @returns {number}
     */
    get per() {
        const ret = wasm.__wbg_get_tile_per(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} arg0
     */
    set per(arg0) {
        wasm.__wbg_set_tile_per(this.__wbg_ptr, arg0);
    }
    /**
     * @returns {Float32Array}
     */
    blade() {
        const ret = wasm.tile_blade(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Uint16Array}
     */
    index() {
        const ret = wasm.tile_index(this.__wbg_ptr);
        var v1 = getArrayU16FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 2, 2);
        return v1;
    }
    /**
     * @param {number} n
     * @param {number} size
     * @param {number} shape
     * @param {number} seed
     */
    constructor(n, size, shape, seed) {
        const ret = wasm.tile_new(n, size, shape, seed);
        this.__wbg_ptr = ret;
        TileFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @returns {Float32Array}
     */
    pos() {
        const ret = wasm.tile_pos(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
}
if (Symbol.dispose) Tile.prototype[Symbol.dispose] = Tile.prototype.free;

export class TurfMap {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        TurfMapFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_turfmap_free(ptr, 0);
    }
    /**
     * A window of `n` x `n` texels of `s` m from its west and north corner (x0, z0), `band` m either side of an outline.
     * A row is `n` texels of two bytes, then `n` more: the distance (128 at the outline, more inside; `band` m at 1 and
     * 255) and the sharpness; then the patch whose outline it is (0: none near and no patch here) and the patch on its
     * other side (0: the ground's own). Two blocks side by side in a two-byte texture.
     * @param {number} x0
     * @param {number} z0
     * @param {number} s
     * @param {number} n
     * @param {number} band
     * @returns {Uint8Array}
     */
    draw(x0, z0, s, n, band) {
        const ret = wasm.turfmap_draw(this.__wbg_ptr, x0, z0, s, n, band);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    constructor() {
        const ret = wasm.turfmap_new();
        this.__wbg_ptr = ret;
        TurfMapFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * the patches: their outlines one after another (x, z: world m), where each begins (and the end), each node's
     * sharpness (0 natural .. 1 sharp), each patch's slot (1 ..)
     * @param {Float32Array} pts
     * @param {Uint32Array} start
     * @param {Float32Array} sharp
     * @param {Uint8Array} slots
     */
    set(pts, start, sharp, slots) {
        const ptr0 = passArrayF32ToWasm0(pts, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(start, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF32ToWasm0(sharp, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArray8ToWasm0(slots, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        wasm.turfmap_set(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3);
    }
}
if (Symbol.dispose) TurfMap.prototype[Symbol.dispose] = TurfMap.prototype.free;

/**
 * the blades' noise (256 x 256 RGBA, repeating every 64 m: what each channel is, src/grass/noise.ts)
 * @returns {Uint8Array}
 */
export function noise_texture() {
    const ret = wasm.noise_texture();
    var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
    return v1;
}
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
const PlantFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_plant_free(ptr, 1));
const TileFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_tile_free(ptr, 1));
const TurfMapFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_turfmap_free(ptr, 1));

function getArrayF32FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getFloat32ArrayMemory0().subarray(ptr / 4, ptr / 4 + len);
}

function getArrayI8FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getInt8ArrayMemory0().subarray(ptr / 1, ptr / 1 + len);
}

function getArrayU16FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getUint16ArrayMemory0().subarray(ptr / 2, ptr / 2 + len);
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

let cachedInt8ArrayMemory0 = null;
function getInt8ArrayMemory0() {
    if (cachedInt8ArrayMemory0 === null || cachedInt8ArrayMemory0.byteLength === 0) {
        cachedInt8ArrayMemory0 = new Int8Array(wasm.memory.buffer);
    }
    return cachedInt8ArrayMemory0;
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
    cachedInt8ArrayMemory0 = null;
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
