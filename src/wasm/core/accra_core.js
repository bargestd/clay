/* @ts-self-types="./accra_core.d.ts" */

export class Copies {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        CopiesFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_copies_free(ptr, 0);
    }
    /**
     * @param {number} mesh
     * @returns {number}
     */
    count(mesh) {
        const ret = wasm.copies_count(this.__wbg_ptr, mesh);
        return ret >>> 0;
    }
    /**
     * the lists for this eye (`view`: VIEW floats, viewCull.ts pack; `x`, `y`, `z` the eye itself). `flat`: levels go by the distance over the ground
     * @param {Float32Array} view
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {boolean} flat
     */
    fill(view, x, y, z, flat) {
        const ptr0 = passArrayF32ToWasm0(view, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.copies_fill(this.__wbg_ptr, ptr0, len0, x, y, z, flat);
    }
    /**
     * a kind, or that kind other than it was: `meshes` a level (-1 none), `ends` a level (m), `stretch` three a level
     * @param {number} id
     * @param {Int32Array} meshes
     * @param {Float32Array} ends
     * @param {number} lift
     * @param {number} ball
     * @param {number} high
     * @param {Float32Array} stretch
     */
    kind(id, meshes, ends, lift, ball, high, stretch) {
        const ptr0 = passArray32ToWasm0(meshes, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(ends, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF32ToWasm0(stretch, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        wasm.copies_kind(this.__wbg_ptr, id, ptr0, len0, ptr1, len1, lift, ball, high, ptr2, len2);
    }
    /**
     * what stood within `near` m of here is down: gone from every list, and from the chunk whenever it comes again
     * @param {number} x
     * @param {number} z
     * @param {number} near
     */
    lose(x, z, near) {
        wasm.copies_lose(this.__wbg_ptr, x, z, near);
    }
    /**
     * @param {number} mesh
     * @returns {number}
     */
    mats_ptr(mesh) {
        const ret = wasm.copies_mats_ptr(this.__wbg_ptr, mesh);
        return ret >>> 0;
    }
    /**
     * one more mesh: its number
     * @param {boolean} casts
     * @returns {number}
     */
    mesh(casts) {
        const ret = wasm.copies_mesh(this.__wbg_ptr, casts);
        return ret >>> 0;
    }
    /**
     * @param {number} extra
     * @param {boolean} whole
     */
    constructor(extra, whole) {
        const ret = wasm.copies_new(extra, whole);
        this.__wbg_ptr = ret;
        CopiesFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @param {number} mesh
     * @returns {number}
     */
    own_ptr(mesh) {
        const ret = wasm.copies_own_ptr(this.__wbg_ptr, mesh);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    placed() {
        const ret = wasm.copies_placed(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} mesh
     * @returns {number}
     */
    seen(mesh) {
        const ret = wasm.copies_seen(this.__wbg_ptr, mesh);
        return ret >>> 0;
    }
    /**
     * a chunk's placements in place of what it had; none: it is gone
     * @param {number} key
     * @param {Float32Array} recs
     */
    set(key, recs) {
        const ptr0 = passArrayF32ToWasm0(recs, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.copies_set(this.__wbg_ptr, key, ptr0, len0);
    }
    /**
     * @returns {number}
     */
    get looked() {
        const ret = wasm.__wbg_get_copies_looked(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} arg0
     */
    set looked(arg0) {
        wasm.__wbg_set_copies_looked(this.__wbg_ptr, arg0);
    }
}
if (Symbol.dispose) Copies.prototype[Symbol.dispose] = Copies.prototype.free;

export class Core {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        CoreFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_core_free(ptr, 0);
    }
    /**
     * a new row; drawn as ever until its bounds are told
     * @returns {number}
     */
    add() {
        const ret = wasm.core_add(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * its bounds are not known, or it asked for it
     * @param {number} r
     */
    always(r) {
        wasm.core_always(this.__wbg_ptr, r);
    }
    /**
     * the occlusion's answer to the `seq`th asking, a byte a box in the room (1: behind the walls, 2: as far as was drawn then: wasm/accra-vis cull). A box that came after the asking is not hidden by it
     * @param {number} seq
     * @param {number} n
     */
    answer(seq, n) {
        wasm.core_answer(this.__wbg_ptr, seq, n);
    }
    /**
     * and its answer about the shadows, the same way: a bit a cascade where the box's shadow may be seen (wasm/accra-vis shade)
     * @param {number} seq
     * @param {number} n
     */
    answer_shades(seq, n) {
        wasm.core_answer_shades(this.__wbg_ptr, seq, n);
    }
    /**
     * @returns {number}
     */
    boxes() {
        const ret = wasm.core_boxes(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    boxes_hidden() {
        const ret = wasm.core_boxes_hidden(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    boxes_in_view() {
        const ret = wasm.core_boxes_in_view(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * a row's boxes (for a drawing of them): six numbers each, then 1 where it is behind the walls
     * @param {number} r
     * @returns {Float32Array}
     */
    boxes_of(r) {
        const ret = wasm.core_boxes_of(this.__wbg_ptr, r);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * whether it casts the sun's shadow: its boxes are told again where that changes
     * @param {number} r
     * @param {boolean} on
     */
    casts(r, on) {
        wasm.core_casts(this.__wbg_ptr, r, on);
    }
    /**
     * @returns {Float32Array}
     */
    changed_boxes() {
        const ret = wasm.core_changed_boxes(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Uint8Array}
     */
    changed_casts() {
        const ret = wasm.core_changed_casts(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * @returns {Uint32Array}
     */
    changed_gone() {
        const ret = wasm.core_changed_gone(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Uint32Array}
     */
    changed_ids() {
        const ret = wasm.core_changed_ids(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * What the occlusion is to be told before it is asked the `seq`th time: boxes put (`set_ids`, `set_boxes`, six numbers each) and taken (`gone`). True when there is any
     * @param {number} seq
     * @returns {boolean}
     */
    changes(seq) {
        const ret = wasm.core_changes(this.__wbg_ptr, seq);
        return ret !== 0;
    }
    /**
     * A kind's `n` copies, their matrices in the room (16 numbers each), what they are copies of being this box in its own axes; `m` where they all stand
     * @param {number} r
     * @param {number} n
     * @param {number} x0
     * @param {number} y0
     * @param {number} z0
     * @param {number} x1
     * @param {number} y1
     * @param {number} z1
     * @param {Float32Array} m
     */
    copies(r, n, x0, y0, z0, x1, y1, z1, m) {
        const ptr0 = passArrayF32ToWasm0(m, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.core_copies(this.__wbg_ptr, r, n, x0, y0, z0, x1, y1, z1, ptr0, len0);
    }
    /**
     * @param {number} r
     */
    drop_row(r) {
        wasm.core_drop_row(this.__wbg_ptr, r);
    }
    /**
     * `n` faces of four corners each, the first corners of all, then the second of all, and so on, in the room: as `mesh` has them
     * @param {number} r
     * @param {number} n
     * @param {number} kind
     * @param {number} stride
     * @param {number} scale
     * @param {Float32Array} m
     * @returns {number}
     */
    faces(r, n, kind, stride, scale, m) {
        const ptr0 = passArrayF32ToWasm0(m, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.core_faces(this.__wbg_ptr, r, n, kind, stride, scale, ptr0, len0);
        return ret;
    }
    /**
     * the eye went too far from where it asked, or nothing is asked any more
     */
    forget() {
        wasm.core_forget(this.__wbg_ptr);
    }
    /**
     * @returns {number}
     */
    judged() {
        const ret = wasm.core_judged(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * Who is out of sight of this picture (`vp` projection times view): how many rows, their numbers at `out_ptr`. A row that is drawn as ever is never among them.
     * `good`: which of the occlusion's answers still hold: 2 all, 1 those of boxes wholly within what was drawn then (the camera has turned past it), 0 none (the eye has gone too far)
     * @param {Float32Array} vp
     * @param {number} good
     * @returns {number}
     */
    look(vp, good) {
        const ptr0 = passArrayF32ToWasm0(vp, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.core_look(this.__wbg_ptr, ptr0, len0, good);
        return ret >>> 0;
    }
    /**
     * A mesh from its own corners, in the room: `n` corners of three `kind`s (0 f32, 1 i16, 2 u16, 3 i8, 4 u8), `stride` bytes apart, times `scale`; then at byte `at` its
     * `ni` numbers of 2 or 4 bytes (`wide`; `ni` 0: every three corners a triangle). Returns the half diagonal of all of it, in its own axes
     * @param {number} r
     * @param {number} n
     * @param {number} kind
     * @param {number} stride
     * @param {number} scale
     * @param {number} at
     * @param {number} ni
     * @param {boolean} wide
     * @param {Float32Array} m
     * @returns {number}
     */
    mesh(r, n, kind, stride, scale, at, ni, wide, m) {
        const ptr0 = passArrayF32ToWasm0(m, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.core_mesh(this.__wbg_ptr, r, n, kind, stride, scale, at, ni, wide, ptr0, len0);
        return ret;
    }
    /**
     * `side`: the squares' side (m; Quality.seen)
     * @param {number} side
     */
    constructor(side) {
        const ret = wasm.core_new(side);
        this.__wbg_ptr = ret;
        CoreFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @returns {number}
     */
    out_ptr() {
        const ret = wasm.core_out_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * how far a shader moves what is boxed next (m)
     * @param {number} m
     */
    pad(m) {
        wasm.core_pad(this.__wbg_ptr, m);
    }
    /**
     * room for `bytes` that the page writes before the next call; its place in the memory (which may have grown: the views over it are made again)
     * @param {number} bytes
     * @returns {number}
     */
    room(bytes) {
        const ret = wasm.core_room(this.__wbg_ptr, bytes);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    rows() {
        const ret = wasm.core_rows(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * The casters no shadow of which is seen in some of the sun's first `cascades`: how many, at `out_ptr` two numbers each: the row, and a bit for each cascade it is left out of
     * @param {number} cascades
     * @returns {number}
     */
    unshaded(cascades) {
        const ret = wasm.core_unshaded(this.__wbg_ptr, cascades);
        return ret >>> 0;
    }
    /**
     * one box in its own axes, through its matrix
     * @param {number} r
     * @param {number} x0
     * @param {number} y0
     * @param {number} z0
     * @param {number} x1
     * @param {number} y1
     * @param {number} z1
     * @param {Float32Array} m
     */
    whole(r, x0, y0, z0, x1, y1, z1, m) {
        const ptr0 = passArrayF32ToWasm0(m, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.core_whole(this.__wbg_ptr, r, x0, y0, z0, x1, y1, z1, ptr0, len0);
    }
}
if (Symbol.dispose) Core.prototype[Symbol.dispose] = Core.prototype.free;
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
        "./accra_core_bg.js": import0,
    };
}

const CopiesFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_copies_free(ptr, 1));
const CoreFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_core_free(ptr, 1));

function getArrayF32FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getFloat32ArrayMemory0().subarray(ptr / 4, ptr / 4 + len);
}

function getArrayU32FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getUint32ArrayMemory0().subarray(ptr / 4, ptr / 4 + len);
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
        module_or_path = new URL('accra_core_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
