/* @ts-self-types="./accra_cabin.d.ts" */

/**
 * A packed level mended (mend.rs): its vertices and corners in, the same out, with more of them. `lids`: mend.rs `lids`
 * a body's front, to put its badge on by hand
 */
export class BodyFront {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        BodyFrontFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_bodyfront_free(ptr, 0);
    }
    /**
     * the badge alone, from its rows: packed vertices, three a triangle
     * @param {Float32Array} rows
     * @returns {Uint8Array}
     */
    badge(rows) {
        const ptr0 = passArrayF32ToWasm0(rows, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.bodyfront_badge(this.__wbg_ptr, ptr0, len0);
        var v2 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v2;
    }
    /**
     * the part under it: its top, its foot, and the height of its middle for a badge `tall`
     * @param {number} y
     * @param {number} z
     * @param {number} tall
     * @returns {Float32Array}
     */
    middle(y, z, tall) {
        const ret = wasm.bodyfront_middle(this.__wbg_ptr, y, z, tall);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {Uint8Array} vertices
     * @param {Uint32Array} idx
     */
    constructor(vertices, idx) {
        const ptr0 = passArray8ToWasm0(vertices, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(idx, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.bodyfront_new(ptr0, len0, ptr1, len1);
        this.__wbg_ptr = ret;
        BodyFrontFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * where a ray meets it (nothing: it does not)
     * @param {number} ox
     * @param {number} oy
     * @param {number} oz
     * @param {number} dx
     * @param {number} dy
     * @param {number} dz
     * @returns {Float32Array}
     */
    ray(ox, oy, oz, dx, dy, dz) {
        const ret = wasm.bodyfront_ray(this.__wbg_ptr, ox, oy, oz, dx, dy, dz);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
}
if (Symbol.dispose) BodyFront.prototype[Symbol.dispose] = BodyFront.prototype.free;

export class Cabin {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        CabinFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_cabin_free(ptr, 0);
    }
    /**
     * where the always, the boot's and the bonnet's triangles end in the index
     * @returns {Uint32Array}
     */
    ends() {
        const ret = wasm.cabin_ends(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Uint32Array}
     */
    indices() {
        const ret = wasm.cabin_indices(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * `pos` three floats a vertex, `idx`, each vertex's part and the last byte of its colour: the body's packed level; `design`: its file as it stands (src/npc/cabins), and its seats'
     * @param {Float32Array} pos
     * @param {Uint32Array} idx
     * @param {Uint8Array} part
     * @param {Uint8Array} low
     * @param {Float32Array} numbers
     * @param {Float32Array} doors
     * @param {string} design
     * @param {Uint8Array} seats
     * @param {boolean} light
     */
    constructor(pos, idx, part, low, numbers, doors, design, seats, light) {
        const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(idx, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray8ToWasm0(part, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArray8ToWasm0(low, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ptr4 = passArrayF32ToWasm0(numbers, wasm.__wbindgen_malloc);
        const len4 = WASM_VECTOR_LEN;
        const ptr5 = passArrayF32ToWasm0(doors, wasm.__wbindgen_malloc);
        const len5 = WASM_VECTOR_LEN;
        const ptr6 = passStringToWasm0(design, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len6 = WASM_VECTOR_LEN;
        const ptr7 = passArray8ToWasm0(seats, wasm.__wbindgen_malloc);
        const len7 = WASM_VECTOR_LEN;
        const ret = wasm.cabin_new(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, ptr5, len5, ptr6, len6, ptr7, len7, light);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0];
        CabinFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * each door: its panel, its side, its window's foot (its height at x = 0, its slope), how many corners its shape has and its inner panel's path, the corners of both
     * @returns {Float32Array}
     */
    paths() {
        const ret = wasm.cabin_paths(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the body's own corners to draw with it (Body::shell)
     * @returns {Uint32Array}
     */
    shell() {
        const ret = wasm.cabin_shell(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {string}
     */
    tally() {
        let deferred1_0;
        let deferred1_1;
        try {
            const ret = wasm.cabin_tally(this.__wbg_ptr);
            deferred1_0 = ret[0];
            deferred1_1 = ret[1];
            return getStringFromWasm0(ret[0], ret[1]);
        } finally {
            wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * @returns {Uint8Array}
     */
    vertices() {
        const ret = wasm.cabin_vertices(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
}
if (Symbol.dispose) Cabin.prototype[Symbol.dispose] = Cabin.prototype.free;

export class Job {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        JobFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_job_free(ptr, 0);
    }
    /**
     * `room` its least corner and its most; `n` points each way, the outer ones `inset` in from the walls; `defs` the lamps to trace (placed.rs DEF)
     * @param {Float32Array} room
     * @param {number} nx
     * @param {number} ny
     * @param {number} nz
     * @param {number} inset
     * @param {Float32Array} defs
     * @param {number} bounces
     */
    constructor(room, nx, ny, nz, inset, defs, bounces) {
        const ptr0 = passArrayF32ToWasm0(room, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(defs, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.job_new(ptr0, len0, nx, ny, nz, inset, ptr1, len1, bounces);
        this.__wbg_ptr = ret;
        JobFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * every point's answers: for each lamp 12 numbers (red's mean and lean, green's, blue's; lux for a lumen), then the sky's four (1: all of it).
     * Points inside something take their neighbours' answer
     * @param {number} shut
     * @returns {Float32Array}
     */
    out(shut) {
        const ret = wasm.job_out(this.__wbg_ptr, shut);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {number}
     */
    points() {
        const ret = wasm.job_points(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * `more` paths from every point, with the doors open (0) or shut (1); how many there are now
     * @param {Tracer} t
     * @param {number} shut
     * @param {number} more
     * @returns {number}
     */
    run(t, shut, more) {
        _assertClass(t, Tracer);
        const ret = wasm.job_run(this.__wbg_ptr, t.__wbg_ptr, shut, more);
        return ret >>> 0;
    }
}
if (Symbol.dispose) Job.prototype[Symbol.dispose] = Job.prototype.free;

export class MendedBody {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        MendedBodyFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_mendedbody_free(ptr, 0);
    }
    /**
     * where the always, the boot's and the bonnet's end in the index
     * @returns {Uint32Array}
     */
    ends() {
        const ret = wasm.mendedbody_ends(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Uint32Array}
     */
    indices() {
        const ret = wasm.mendedbody_indices(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {Uint8Array} vertices
     * @param {Uint32Array} idx
     * @param {Float32Array} lids
     */
    constructor(vertices, idx, lids) {
        const ptr0 = passArray8ToWasm0(vertices, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(idx, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF32ToWasm0(lids, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ret = wasm.mendedbody_new(ptr0, len0, ptr1, len1, ptr2, len2);
        this.__wbg_ptr = ret;
        MendedBodyFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @returns {string}
     */
    tally() {
        let deferred1_0;
        let deferred1_1;
        try {
            const ret = wasm.mendedbody_tally(this.__wbg_ptr);
            deferred1_0 = ret[0];
            deferred1_1 = ret[1];
            return getStringFromWasm0(ret[0], ret[1]);
        } finally {
            wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * @returns {Uint8Array}
     */
    vertices() {
        const ret = wasm.mendedbody_vertices(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
}
if (Symbol.dispose) MendedBody.prototype[Symbol.dispose] = MendedBody.prototype.free;

/**
 * The page's side: the rooms' kept answers, and what they add up to now
 */
export class Mixer {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        MixerFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_mixer_free(ptr, 0);
    }
    /**
     * what is kept (bytes)
     * @returns {number}
     */
    bytes() {
        const ret = wasm.mixer_bytes(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * only these lamps kept
     * @param {number} id
     * @param {Float32Array} keys
     */
    keep(id, keys) {
        const ptr0 = passArrayF32ToWasm0(keys, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.mixer_keep(this.__wbg_ptr, id, ptr0, len0);
    }
    /**
     * The room as it is lit now (`defs` as the light system has them, each with how strong its bounce is after DEF - 1): whether it changed since last
     * time by enough to see. `door` 0 open to 1 shut; `units` what a lux is in the picture. The numbers are at `ptr`: four blocks of the points
     * (red, green, blue, the sky), four half floats a point
     * @param {number} id
     * @param {Float32Array} defs
     * @param {number} time
     * @param {number} hour
     * @param {boolean} night
     * @param {number} door
     * @param {number} units
     * @returns {boolean}
     */
    mix(id, defs, time, hour, night, door, units) {
        const ptr0 = passArrayF32ToWasm0(defs, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.mixer_mix(this.__wbg_ptr, id, ptr0, len0, time, hour, night, door, units);
        return ret !== 0;
    }
    constructor() {
        const ret = wasm.mixer_new();
        this.__wbg_ptr = ret;
        MixerFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @param {number} id
     * @returns {number}
     */
    ptr(id) {
        const ret = wasm.mixer_ptr(this.__wbg_ptr, id);
        return ret >>> 0;
    }
    /**
     * a trace's answers (`Job.out`) for these lamps (their keys), in place of what was kept of them
     * @param {number} id
     * @param {number} shut
     * @param {Float32Array} keys
     * @param {Float32Array} data
     */
    put(id, shut, keys, data) {
        const ptr0 = passArrayF32ToWasm0(keys, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(data, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        wasm.mixer_put(this.__wbg_ptr, id, shut, ptr0, len0, ptr1, len1);
    }
    /**
     * a room begun again, with nothing kept
     * @param {number} id
     * @param {number} points
     * @param {boolean} flat
     */
    room(id, points, flat) {
        wasm.mixer_room(this.__wbg_ptr, id, points, flat);
    }
}
if (Symbol.dispose) Mixer.prototype[Symbol.dispose] = Mixer.prototype.free;

export class Tracer {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        TracerFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_tracer_free(ptr, 0);
    }
    /**
     * a model's triangles where it stands (`mat` three's, sixteen; no `index`: every three corners), of one colour; `when` 0 always there, 1 with the
     * doors open, 2 with them shut. Then `ready`
     * @param {Float32Array} pos
     * @param {Uint32Array} index
     * @param {Float32Array} mat
     * @param {Float32Array} rgb
     * @param {number} when
     */
    add(pos, index, mat, rgb, when) {
        const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(index, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF32ToWasm0(mat, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArrayF32ToWasm0(rgb, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        wasm.tracer_add(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, when);
    }
    /**
     * @param {Float32Array} pos
     * @param {Float32Array} rgb
     * @param {Uint8Array} when
     */
    constructor(pos, rgb, when) {
        const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(rgb, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray8ToWasm0(when, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ret = wasm.tracer_new(ptr0, len0, ptr1, len1, ptr2, len2);
        this.__wbg_ptr = ret;
        TracerFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * Six numbers, a room's least and most corner, found from a place in it: out from it each way to what is met (the middle of many looks, so a
     * table or a doorway does not stand for the wall). `far`: as far as it looks
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} far
     * @returns {Float32Array}
     */
    propose(x, y, z, far) {
        const ret = wasm.tracer_propose(this.__wbg_ptr, x, y, z, far);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the tree over what was added; how many triangles
     * @returns {number}
     */
    ready() {
        const ret = wasm.tracer_ready(this.__wbg_ptr);
        return ret >>> 0;
    }
}
if (Symbol.dispose) Tracer.prototype[Symbol.dispose] = Tracer.prototype.free;
function __wbg_get_imports() {
    const import0 = {
        __proto__: null,
        __wbg___wbindgen_throw_41e9ee4f547fc59a: function(arg0, arg1) {
            throw new Error(getStringFromWasm0(arg0, arg1));
        },
        __wbindgen_generic_0000000000000001: function(arg0, arg1) {
            // Cast intrinsic for `Ref(String) -> Externref`.
            const ret = getStringFromWasm0(arg0, arg1);
            return ret;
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
        "./accra_cabin_bg.js": import0,
    };
}

const BodyFrontFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_bodyfront_free(ptr, 1));
const CabinFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_cabin_free(ptr, 1));
const JobFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_job_free(ptr, 1));
const MendedBodyFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_mendedbody_free(ptr, 1));
const MixerFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_mixer_free(ptr, 1));
const TracerFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_tracer_free(ptr, 1));

function _assertClass(instance, klass) {
    if (!(instance instanceof klass)) {
        throw new Error(`expected instance of ${klass.name}`);
    }
}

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

function takeFromExternrefTable0(idx) {
    const value = wasm.__wbindgen_externrefs.get(idx);
    wasm.__externref_table_dealloc(idx);
    return value;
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
        module_or_path = new URL('accra_cabin_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
