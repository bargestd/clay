/* @ts-self-types="./accra_radio.d.ts" */

/**
 * what a place in the round is: a song's number, or -1 - a jingle's
 */
export class Programme {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        ProgrammeFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_programme_free(ptr, 0);
    }
    /**
     * Finds what is on at `t` (s since 1970): its song (`item`), how far into it (`from`) and how long it still has (`left`). False: the station has nothing
     * @param {number} t
     * @returns {boolean}
     */
    at(t) {
        const ret = wasm.programme_at(this.__wbg_ptr, t);
        return ret !== 0;
    }
    /**
     * @returns {number}
     */
    get from() {
        const ret = wasm.programme_from(this.__wbg_ptr);
        return ret;
    }
    /**
     * Moves the station so that `item` is `from` s in at `t`: a song the player picks, one that ended before its time, the song that plays on when the list has changed.
     * False: it has no such song
     * @param {number} item
     * @param {number} from
     * @param {number} t
     * @returns {boolean}
     */
    hold(item, from, t) {
        const ret = wasm.programme_hold(this.__wbg_ptr, item, from, t);
        return ret !== 0;
    }
    /**
     * @returns {number}
     */
    get item() {
        const ret = wasm.programme_item(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get left() {
        const ret = wasm.programme_left(this.__wbg_ptr);
        return ret;
    }
    /**
     * `songs`, `jingles`: their lengths (s), less what one laps over the next
     * @param {Float32Array} songs
     * @param {Float32Array} jingles
     * @param {number} every
     * @param {number} seed
     * @param {boolean} shuffled
     */
    constructor(songs, jingles, every, seed, shuffled) {
        const ptr0 = passArrayF32ToWasm0(songs, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(jingles, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.programme_new(ptr0, len0, ptr1, len1, every, seed, shuffled);
        this.__wbg_ptr = ret;
        ProgrammeFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * the round's places, for a check
     * @returns {Int32Array}
     */
    places() {
        const ret = wasm.programme_places(this.__wbg_ptr);
        var v1 = getArrayI32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {number}
     */
    get round() {
        const ret = wasm.programme_round(this.__wbg_ptr);
        return ret;
    }
    /**
     * Moves it on to the next song (`by` 1) or back to the one before (-1) at `t`, from its beginning
     * @param {number} by
     * @param {number} t
     * @returns {boolean}
     */
    skip(by, t) {
        const ret = wasm.programme_skip(this.__wbg_ptr, by, t);
        return ret !== 0;
    }
}
if (Symbol.dispose) Programme.prototype[Symbol.dispose] = Programme.prototype.free;

export class Tags {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        TagsFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_tags_free(ptr, 0);
    }
    /**
     * @returns {string}
     */
    get artist() {
        let deferred1_0;
        let deferred1_1;
        try {
            const ret = wasm.tags_artist(this.__wbg_ptr);
            deferred1_0 = ret[0];
            deferred1_1 = ret[1];
            return getStringFromWasm0(ret[0], ret[1]);
        } finally {
            wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * @returns {number}
     */
    get ask_at() {
        const ret = wasm.tags_ask_at(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get ask_len() {
        const ret = wasm.tags_ask_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the bytes asked for; whether more are (never, once all that can be known is)
     * @param {Uint8Array} bytes
     * @returns {boolean}
     */
    feed(bytes) {
        const ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.tags_feed(this.__wbg_ptr, ptr0, len0);
        return ret !== 0;
    }
    /**
     * what the bytes are ("mp3", "m4a", "flac", "ogg", "opus", "wav", "aac"; "": none of them)
     * @returns {string}
     */
    get kind() {
        let deferred1_0;
        let deferred1_1;
        try {
            const ret = wasm.tags_kind(this.__wbg_ptr);
            deferred1_0 = ret[0];
            deferred1_1 = ret[1];
            return getStringFromWasm0(ret[0], ret[1]);
        } finally {
            wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * of a file of `size` bytes called `name`; the first bytes are asked for at once
     * @param {number} size
     * @param {string} name
     */
    constructor(size, name) {
        const ptr0 = passStringToWasm0(name, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.tags_new(size, ptr0, len0);
        this.__wbg_ptr = ret;
        TagsFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * its length by the file's own head (s), 0: it does not say
     * @returns {number}
     */
    get seconds() {
        const ret = wasm.tags_seconds(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {string}
     */
    get title() {
        let deferred1_0;
        let deferred1_1;
        try {
            const ret = wasm.tags_title(this.__wbg_ptr);
            deferred1_0 = ret[0];
            deferred1_1 = ret[1];
            return getStringFromWasm0(ret[0], ret[1]);
        } finally {
            wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
    }
}
if (Symbol.dispose) Tags.prototype[Symbol.dispose] = Tags.prototype.free;

/**
 * The noise of a receiver between two stations, made once: `n` samples at `rate`. STAND-IN for a recording (the sound bank has none of a radio): hiss with the slow
 * swell of a dial being turned and two whistles sliding past, through a small speaker's band; its ends fade to nothing, so it can be cut in anywhere.
 * @param {number} n
 * @param {number} rate
 * @param {number} seed
 * @returns {Float32Array}
 */
export function hiss(n, rate, seed) {
    const ret = wasm.hiss(n, rate, seed);
    var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v1;
}

/**
 * The nearest vehicle with a radio on in the street's snapshot (src/npc/layout.ts: twelve numbers a vehicle, `recs` the run of them): a trotro (`trotro`: 1 for each model that is
 * one) or a taxi within `reach` m of the ear (`x`, `y`, `z` in the records' own axes). Its place in the run x 2, and 1 if it is the one heard before, which is the one within 5 m
 * of where that was (`hx`, `hz`) and is kept until another is 4 m nearer; or -1.
 * @param {Float32Array} recs
 * @param {Uint8Array} trotro
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @param {number} reach
 * @param {number} hx
 * @param {number} hz
 * @returns {number}
 */
export function near(recs, trotro, x, y, z, reach, hx, hz) {
    const ptr0 = passArrayF32ToWasm0(recs, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray8ToWasm0(trotro, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.near(ptr0, len0, ptr1, len1, x, y, z, reach, hx, hz);
    return ret;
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
        "./accra_radio_bg.js": import0,
    };
}

const ProgrammeFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_programme_free(ptr, 1));
const TagsFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_tags_free(ptr, 1));

function getArrayF32FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getFloat32ArrayMemory0().subarray(ptr / 4, ptr / 4 + len);
}

function getArrayI32FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getInt32ArrayMemory0().subarray(ptr / 4, ptr / 4 + len);
}

let cachedFloat32ArrayMemory0 = null;
function getFloat32ArrayMemory0() {
    if (cachedFloat32ArrayMemory0 === null || cachedFloat32ArrayMemory0.byteLength === 0) {
        cachedFloat32ArrayMemory0 = new Float32Array(wasm.memory.buffer);
    }
    return cachedFloat32ArrayMemory0;
}

let cachedInt32ArrayMemory0 = null;
function getInt32ArrayMemory0() {
    if (cachedInt32ArrayMemory0 === null || cachedInt32ArrayMemory0.byteLength === 0) {
        cachedInt32ArrayMemory0 = new Int32Array(wasm.memory.buffer);
    }
    return cachedInt32ArrayMemory0;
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

function passStringToWasm0(arg, malloc, realloc) {
    if (realloc === undefined) {
        const buf = cachedTextEncoder.encode(arg);
        const ptr = malloc(buf.length, 1) >>> 0;
        getUint8ArrayMemory0().subarray(ptr, ptr + buf.length).set(buf);
        WASM_VECTOR_LEN = buf.length;
        return ptr;
    }

    let len = arg.length;
    let ptr = malloc(len, 1) >>> 0;

    const mem = getUint8ArrayMemory0();

    let offset = 0;

    for (; offset < len; offset++) {
        const code = arg.charCodeAt(offset);
        if (code > 0x7F) break;
        mem[ptr + offset] = code;
    }
    if (offset !== len) {
        if (offset !== 0) {
            arg = arg.slice(offset);
        }
        ptr = realloc(ptr, len, len = offset + arg.length * 3, 1) >>> 0;
        const view = getUint8ArrayMemory0().subarray(ptr + offset, ptr + len);
        const ret = cachedTextEncoder.encodeInto(arg, view);

        offset += ret.written;
        ptr = realloc(ptr, len, offset, 1) >>> 0;
    }

    WASM_VECTOR_LEN = offset;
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

const cachedTextEncoder = new TextEncoder();

if (!('encodeInto' in cachedTextEncoder)) {
    cachedTextEncoder.encodeInto = function (arg, view) {
        const buf = cachedTextEncoder.encode(arg);
        view.set(buf);
        return {
            read: arg.length,
            written: buf.length
        };
    };
}

let WASM_VECTOR_LEN = 0;

let wasmModule, wasmInstance, wasm;
function __wbg_finalize_init(instance, module) {
    wasmInstance = instance;
    wasm = instance.exports;
    wasmModule = module;
    cachedFloat32ArrayMemory0 = null;
    cachedInt32ArrayMemory0 = null;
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
        module_or_path = new URL('accra_radio_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
