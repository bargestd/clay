/* @ts-self-types="./accra_flight.d.ts" */

export class Flight {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        FlightFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_flight_free(ptr, 0);
    }
    /**
     * @param {number} from
     * @param {number} speed
     * @param {number} rough
     */
    air(from, speed, rough) {
        wasm.flight_air(this.__wbg_ptr, from, speed, rough);
    }
    /**
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} heading
     * @param {number} speed
     * @param {number} path
     * @param {boolean} landing
     */
    aloft(x, y, z, heading, speed, path, landing) {
        wasm.flight_aloft(this.__wbg_ptr, x, y, z, heading, speed, path, landing);
    }
    /**
     * the landing lights' beam, twenty numbers, good until the next are asked for
     * @returns {number}
     */
    beam() {
        const ret = wasm.flight_beam(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the jet's matrix, in three's axes
     * @returns {number}
     */
    body() {
        const ret = wasm.flight_body(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} k
     * @returns {number}
     */
    control(k) {
        const ret = wasm.flight_control(this.__wbg_ptr, k);
        return ret;
    }
    /**
     * an aircraft's own lamps (lamps.rs `craft`, twelve floats each)
     * @param {boolean} jumbo
     * @returns {Float32Array}
     */
    static craft_lamps(jumbo) {
        const ret = wasm.flight_craft_lamps(jumbo);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    crash() {
        wasm.flight_crash(this.__wbg_ptr);
    }
    /**
     * @param {boolean} open
     */
    door(open) {
        wasm.flight_door(this.__wbg_ptr, open);
    }
    /**
     * @param {number} dx
     * @param {number} dy
     */
    drag(dx, dy) {
        wasm.flight_drag(this.__wbg_ptr, dx, dy);
    }
    drop_it() {
        wasm.flight_drop_it(this.__wbg_ptr);
    }
    /**
     * @returns {number}
     */
    events() {
        const ret = wasm.flight_events(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * on foot (aboard.rs): where one is (x, aft, floor, yaw, pitch, the eye over the floor, what is at hand)
     * @returns {number}
     */
    foot() {
        const ret = wasm.flight_foot(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    grab() {
        const ret = wasm.flight_grab(this.__wbg_ptr);
        return ret;
    }
    /**
     * @param {number} level
     * @param {number} east
     * @param {number} north
     */
    ground(level, east, north) {
        wasm.flight_ground(this.__wbg_ptr, level, east, north);
    }
    /**
     * a frame of the hands: bank, pitch, rudder, lever, brake, trim as the keys have them; `seated`: a pilot is
     * @param {number} dt
     * @param {boolean} seated
     * @param {number} bank
     * @param {number} pitch
     * @param {number} rudder
     * @param {number} lever
     * @param {number} brake
     * @param {number} trim
     */
    hands(dt, seated, bank, pitch, rudder, lever, brake, trim) {
        wasm.flight_hands(this.__wbg_ptr, dt, seated, bank, pitch, rudder, lever, brake, trim);
    }
    /**
     * what is heard of it (sound.rs `Ear::hear`): seventeen numbers
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} rx
     * @param {number} ry
     * @param {number} rz
     * @param {boolean} inside
     * @param {boolean} runs
     * @param {number} dt
     * @returns {number}
     */
    hear(x, y, z, rx, ry, rz, inside, runs, dt) {
        const ret = wasm.flight_hear(this.__wbg_ptr, x, y, z, rx, ry, rz, inside, runs, dt);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    help() {
        const ret = wasm.flight_help(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    input() {
        const ret = wasm.flight_input(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * a runway's lamps (lamps.rs, eight floats each)
     * @param {number} x
     * @param {number} y
     * @param {number} way
     * @param {number} long
     * @param {number} wide
     * @param {number} level
     * @returns {Float32Array}
     */
    static lamps(x, y, way, long, wide, level) {
        const ret = wasm.flight_lamps(x, y, way, long, wide, level);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {Float32Array} wide
     */
    letters(wide) {
        const ptr0 = passArrayF32ToWasm0(wide, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.flight_letters(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * how the frame the walls are in lies: its middle and its turn from the east (rad)
     * @param {number} x
     * @param {number} y
     * @param {number} turn
     */
    lie(x, y, turn) {
        wasm.flight_lie(this.__wbg_ptr, x, y, turn);
    }
    /**
     * @param {number} dt
     * @returns {number}
     */
    look(dt) {
        const ret = wasm.flight_look(this.__wbg_ptr, dt);
        return ret;
    }
    /**
     * the apron's floodlight masts (field.rs): x, y, the way each faces, in the airport's plan
     * @returns {Float32Array}
     */
    static masts() {
        const ret = wasm.flight_masts();
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * met something solid, going so fast (m/s): a walking pace stops it, anything faster wrecks it
     * @param {number} speed
     */
    met(speed) {
        wasm.flight_met(this.__wbg_ptr, speed);
    }
    /**
     * its middle of weight in the model: aft of the nose, up from the ground
     * @returns {Float32Array}
     */
    static middle() {
        const ret = wasm.flight_middle();
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    constructor() {
        const ret = wasm.flight_new();
        this.__wbg_ptr = ret;
        FlightFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @param {number} by
     * @returns {boolean}
     */
    notch(by) {
        const ret = wasm.flight_notch(this.__wbg_ptr, by);
        return ret !== 0;
    }
    /**
     * @returns {number}
     */
    out() {
        const ret = wasm.flight_out(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * its paint, sixteen floats a piece; and what is solid of the stairs truck and the jumbo, as the physics takes it (field.rs)
     * @param {number} x
     * @param {number} y
     * @param {number} way
     * @param {number} long
     * @param {number} wide
     * @param {number} near
     * @param {number} far
     * @returns {Float32Array}
     */
    static paint(x, y, way, long, wide, near, far) {
        const ret = wasm.flight_paint(x, y, way, long, wide, near, far);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Float32Array}
     */
    static part_table() {
        const ret = wasm.flight_part_table();
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * every part as it stands, four numbers each; and what they turn about (fixed): eight each
     * @returns {number}
     */
    parts() {
        const ret = wasm.flight_parts(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} x
     * @param {number} aft
     * @param {number} up
     * @param {number} yaw
     * @param {number} pitch
     */
    place(x, aft, up, yaw, pitch) {
        wasm.flight_place(this.__wbg_ptr, x, aft, up, yaw, pitch);
    }
    /**
     * the pointer at a place in the view (-1 to 1 each way, `wide` the view's width over its height): the control there, or -1
     * @param {number} x
     * @param {number} y
     * @param {number} wide
     * @returns {number}
     */
    point(x, y, wide) {
        const ret = wasm.flight_point(this.__wbg_ptr, x, y, wide);
        return ret;
    }
    /**
     * @returns {number}
     */
    pose() {
        const ret = wasm.flight_pose(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} control
     */
    press(control) {
        wasm.flight_press(this.__wbg_ptr, control);
    }
    /**
     * @returns {boolean}
     */
    pushed() {
        const ret = wasm.flight_pushed(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * where its nose, tips and tail are: east and north of each; and the roofs there, given back
     * @returns {Float64Array}
     */
    reach() {
        const ret = wasm.flight_reach(this.__wbg_ptr);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    rise() {
        wasm.flight_rise(this.__wbg_ptr);
    }
    /**
     * @param {Float32Array} at
     */
    roofs(at) {
        const ptr0 = passArrayF32ToWasm0(at, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.flight_roofs(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * `dt` seconds on, in steps of 1/120 s (at most a quarter of a second caught up)
     * @param {number} dt
     */
    run(dt) {
        wasm.flight_run(this.__wbg_ptr, dt);
    }
    /**
     * @param {number} x
     * @param {number} y
     * @param {number} way
     * @param {number} long
     * @param {number} level
     */
    runway(x, y, way, long, level) {
        wasm.flight_runway(this.__wbg_ptr, x, y, way, long, level);
    }
    /**
     * what the last touched control is and how it stands; what the page is to know (hands.rs `told`)
     * @returns {string}
     */
    said() {
        let deferred1_0;
        let deferred1_1;
        try {
            const ret = wasm.flight_said(this.__wbg_ptr);
            deferred1_0 = ret[0];
            deferred1_1 = ret[1];
            return getStringFromWasm0(ret[0], ret[1]);
        } finally {
            wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * the screens' places in their one picture, as shares of it; its size
     * @returns {Float32Array}
     */
    static screen_table() {
        const ret = wasm.flight_screen_table();
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * into a pilot's seat; and out of it
     * @param {boolean} left
     */
    seat(left) {
        wasm.flight_seat(this.__wbg_ptr, left);
    }
    /**
     * @param {number} k
     * @param {number} v
     */
    set_control(k, v) {
        wasm.flight_set_control(this.__wbg_ptr, k, v);
    }
    /**
     * @param {number} bits
     */
    set_help(bits) {
        wasm.flight_set_help(this.__wbg_ptr, bits);
    }
    /**
     * @param {boolean} jumbo
     * @param {number} e
     * @param {number} n
     * @param {number} up
     * @param {number} turn
     * @returns {Float32Array}
     */
    static solids(jumbo, e, n, up, turn) {
        const ret = wasm.flight_solids(jumbo, e, n, up, turn);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {number} x
     * @param {number} y
     * @param {number} heading
     */
    stand(x, y, heading) {
        wasm.flight_stand(this.__wbg_ptr, x, y, heading);
    }
    /**
     * @param {number} right
     * @param {number} ahead
     */
    stride(right, ahead) {
        wasm.flight_stride(this.__wbg_ptr, right, ahead);
    }
    /**
     * @returns {number}
     */
    told() {
        const ret = wasm.flight_told(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} low
     * @param {number} high
     */
    top(low, high) {
        wasm.flight_top(this.__wbg_ptr, low, high);
    }
    /**
     * @param {number} x
     * @param {number} y
     * @param {number} z
     */
    tower(x, y, z) {
        wasm.flight_tower(this.__wbg_ptr, x, y, z);
    }
    /**
     * pushed back by a tug at so many m/s (0: let go); only from standing still
     * @param {number} speed
     */
    tug(speed) {
        wasm.flight_tug(this.__wbg_ptr, speed);
    }
    /**
     * @param {number} yaw
     * @param {number} pitch
     */
    turn(yaw, pitch) {
        wasm.flight_turn(this.__wbg_ptr, yaw, pitch);
    }
    /**
     * @returns {number}
     */
    view() {
        const ret = wasm.flight_view(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * what stands about the field: six numbers a box (west, south, east, north, foot, top)
     * @param {Float32Array} b
     */
    walls(b) {
        const ptr0 = passArrayF32ToWasm0(b, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.flight_walls(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * seen from (eye.rs): which way, the looker's own turn (rad), how far; `look` gives the camera's matrix, and its fov
     * @param {number} kind
     * @param {number} right
     * @param {number} up
     * @param {number} far
     */
    watch(kind, right, up, far) {
        wasm.flight_watch(this.__wbg_ptr, kind, right, up, far);
    }
    /**
     * written again: how many plates and letters there are (0: nothing has changed)
     * @returns {number}
     */
    write() {
        const ret = wasm.flight_write(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    written() {
        const ret = wasm.flight_written(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} k
     */
    zoom(k) {
        wasm.flight_zoom(this.__wbg_ptr, k);
    }
}
if (Symbol.dispose) Flight.prototype[Symbol.dispose] = Flight.prototype.free;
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
        "./accra_flight_bg.js": import0,
    };
}

const FlightFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_flight_free(ptr, 1));

function getArrayF32FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getFloat32ArrayMemory0().subarray(ptr / 4, ptr / 4 + len);
}

function getArrayF64FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getFloat64ArrayMemory0().subarray(ptr / 8, ptr / 8 + len);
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
        module_or_path = new URL('accra_flight_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
