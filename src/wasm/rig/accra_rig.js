/* @ts-self-types="./accra_rig.d.ts" */

export class Palette {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        PaletteFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_palette_free(ptr, 0);
    }
    /**
     * FullPalette.set: each slot's bone's matrix into the rows (as they are) and the bone texture's layout
     */
    full() {
        wasm.palette_full(this.__wbg_ptr);
    }
    /**
     * @returns {number}
     */
    inp_len() {
        const ret = wasm.palette_inp_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    inp_ptr() {
        const ret = wasm.palette_inp_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    mats_ptr() {
        const ret = wasm.palette_mats_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * `bone`: each slot's bone (its matrix's place in the input, 12 floats each); `inputs`: the input's floats
     * @param {Uint16Array} bone
     * @param {number} inputs
     */
    constructor(bone, inputs) {
        const ptr0 = passArray16ToWasm0(bone, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.palette_new(ptr0, len0, inputs);
        this.__wbg_ptr = ret;
        PaletteFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @returns {number}
     */
    rows_ptr() {
        const ret = wasm.palette_rows_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    slots() {
        const ret = wasm.palette_slots(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * StreetPalette.set: each slot's matrix (the street's: the first bones in order) into the bone texture's layout
     */
    street() {
        wasm.palette_street(this.__wbg_ptr);
    }
}
if (Symbol.dispose) Palette.prototype[Symbol.dispose] = Palette.prototype.free;

export class Rig {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        RigFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_rig_free(ptr, 0);
    }
    /**
     * a person (HumanRig's constructor): its street joints (48 × 3), its limits (18 × [has, x lo, x hi, y lo, y hi,
     * z lo, z hi]; empty: none), whether it has the expressions' info (visemes); answers its slot
     * @param {Float64Array} rest
     * @param {Float64Array} limits
     * @param {boolean} info
     * @returns {number}
     */
    add(rest, limits, info) {
        const ptr0 = passArrayF64ToWasm0(rest, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF64ToWasm0(limits, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.rig_add(this.__wbg_ptr, ptr0, len0, ptr1, len1, info);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    capacity() {
        const ret = wasm.rig_capacity(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * a face asked (Human.setFace), with the person's seed and its clip's start: `preset` its index (−1 null, −2 a
     * name that is no preset), `viseme` its index (−1 null or empty, −2 a name that is none), `clip` 0 none, 1
     * cycle, 2 talk, 3 another; `arkit` (shape, weight) pairs, the names that are shapes
     * @param {number} slot
     * @param {number} preset
     * @param {number} intensity
     * @param {number} viseme
     * @param {number} strength
     * @param {number} clip
     * @param {boolean} idle
     * @param {number} seed
     * @param {number} t0
     * @param {Float64Array} arkit
     */
    face_ask(slot, preset, intensity, viseme, strength, clip, idle, seed, t0, arkit) {
        const ptr0 = passArrayF64ToWasm0(arkit, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.rig_face_ask(this.__wbg_ptr, slot, preset, intensity, viseme, strength, clip, idle, seed, t0, ptr0, len0);
    }
    /**
     * a rig face channel's shape (−1: none), as RigBatch names a channel
     * @param {number} ch
     * @param {number} shape
     */
    face_channel(ch, shape) {
        wasm.rig_face_channel(this.__wbg_ptr, ch, shape);
    }
    /**
     * the expressions for the faces (face.rs FaceInfo::new's tables; rig/wasm.ts makes them from the topology's):
     * false when the manifest has more shapes than a face holds (the page keeps the TypeScript's face then)
     * @param {Float64Array} shapes
     * @param {Float64Array} by_age
     * @param {Float64Array} sets
     * @param {Float64Array} names
     * @param {Float64Array} looks
     * @returns {boolean}
     */
    face_info(shapes, by_age, sets, names, looks) {
        const ptr0 = passArrayF64ToWasm0(shapes, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF64ToWasm0(by_age, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF64ToWasm0(sets, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArrayF64ToWasm0(names, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ptr4 = passArrayF64ToWasm0(looks, wasm.__wbindgen_malloc);
        const len4 = WASM_VECTOR_LEN;
        const ret = wasm.rig_face_info(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4);
        return ret !== 0;
    }
    /**
     * @returns {number}
     */
    face_ptr() {
        const ret = wasm.rig_face_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * Human.faceTick: the slot's shader weights (`fw`) made from its ask, its idle life at `t`, and its rig's face
     * (the last whole step's), capped for `age`; 1 when made, 0 when nothing moves and nothing was asked since
     * @param {number} slot
     * @param {number} t
     * @param {number} age
     * @returns {number}
     */
    face_step(slot, t, age) {
        const ret = wasm.rig_face_step(this.__wbg_ptr, slot, t, age);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    face_stride() {
        const ret = wasm.rig_face_stride(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    fw_ptr() {
        const ret = wasm.rig_fw_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    fw_stride() {
        const ret = wasm.rig_fw_stride(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * rig/posed.ts headMatrix(heeled, fromRest) for the slot's last `heeled` matrices: the posed head's map from the
     * rest, THREE.Matrix4's multiplyMatrices of the two made 4 × 4 by Matrix4.set (the same sums in the same order), its
     * 16 elements at the returned pointer
     * @param {number} slot
     * @returns {number}
     */
    head(slot) {
        const ret = wasm.rig_head(this.__wbg_ptr, slot);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    heeled_ptr() {
        const ret = wasm.rig_heeled_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    ins_ptr() {
        const ret = wasm.rig_ins_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * pose.lookAt
     * @param {number} slot
     * @param {boolean} on
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {boolean} eyes_only
     */
    look_at(slot, on, x, y, z, eyes_only) {
        wasm.rig_look_at(this.__wbg_ptr, slot, on, x, y, z, eyes_only);
    }
    /**
     * `controls`: the controls' table (pose.rs Controls::read); `special`: the control ids of headNod, headTurn,
     * fingersCurlL, thumbCurlL, fingersCurlR, thumbCurlR; `capacity`: the slots made now (more grow the buffers)
     * @param {Float64Array} controls
     * @param {Uint32Array} special
     * @param {number} capacity
     */
    constructor(controls, special, capacity) {
        const ptr0 = passArrayF64ToWasm0(controls, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(special, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.rig_new(ptr0, len0, ptr1, len1, capacity);
        this.__wbg_ptr = ret;
        RigFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * the person's time (HumanRig's `now`)
     * @param {number} slot
     * @returns {number}
     */
    now(slot) {
        const ret = wasm.rig_now(this.__wbg_ptr, slot);
        return ret;
    }
    /**
     * anim.play (the clip by its index; the options resolved: speed ?? 1, blendIn ?? 0.2, footLock ?? true)
     * @param {number} slot
     * @param {number} clip
     * @param {number} layer
     * @param {number} speed
     * @param {number} blend_in
     * @param {boolean} foot_lock
     */
    play(slot, clip, layer, speed, blend_in, foot_lock) {
        wasm.rig_play(this.__wbg_ptr, slot, clip, layer, speed, blend_in, foot_lock);
    }
    /**
     * face.playViseme: (viseme id or −1, at, dur, strength) a key, from now
     * @param {number} slot
     * @param {Float64Array} d
     */
    play_visemes(slot, d) {
        const ptr0 = passArrayF64ToWasm0(d, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.rig_play_visemes(this.__wbg_ptr, slot, ptr0, len0);
    }
    /**
     * the last whole step's pose (HumanRig.update's `pose`) at the returned pointer: t's count, (bone, x, y, z) each in
     * the map's order, v's count, (control, value) each, then at
     * @param {number} slot
     * @returns {number}
     */
    pose_out(slot) {
        const ret = wasm.rig_pose_out(this.__wbg_ptr, slot);
        return ret >>> 0;
    }
    /**
     * @param {number} slot
     */
    remove(slot) {
        wasm.rig_remove(this.__wbg_ptr, slot);
    }
    /**
     * @returns {number}
     */
    root_ptr() {
        const ret = wasm.rig_root_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * anim.seek
     * @param {number} slot
     * @param {number} t
     * @param {number} layer
     */
    seek(slot, t, layer) {
        wasm.rig_seek(this.__wbg_ptr, slot, t, layer);
    }
    /**
     * pose.set: the held pose under the clips, as `pose_out` lays a pose out
     * @param {number} slot
     * @param {Float64Array} d
     */
    set_base(slot, d) {
        const ptr0 = passArrayF64ToWasm0(d, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.rig_set_base(this.__wbg_ptr, slot, ptr0, len0);
    }
    /**
     * HumanRig.setBody
     * @param {number} slot
     * @param {Float64Array} rest
     * @param {Float64Array} limits
     */
    set_body(slot, rest, limits) {
        const ptr0 = passArrayF64ToWasm0(rest, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF64ToWasm0(limits, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        wasm.rig_set_body(this.__wbg_ptr, slot, ptr0, len0, ptr1, len1);
    }
    /**
     * the clips: per clip its row, length, stride and whether it loops; every row's 18 matrices (clips.ts frame);
     * the rig's rest joints (18 × 3)
     * @param {Float64Array} info
     * @param {Float32Array} frames
     * @param {Float64Array} rest
     */
    set_clips(info, frames, rest) {
        const ptr0 = passArrayF64ToWasm0(info, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(frames, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF64ToWasm0(rest, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        wasm.rig_set_clips(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2);
    }
    /**
     * face.setExpression: (channel, weight) pairs in the object's order
     * @param {number} slot
     * @param {Float64Array} d
     */
    set_expression(slot, d) {
        const ptr0 = passArrayF64ToWasm0(d, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.rig_set_expression(this.__wbg_ptr, slot, ptr0, len0);
    }
    /**
     * the head's map from the rest (RigInfo.fromRest's head: 3 × 4 by rows) for `head`
     * @param {number} slot
     * @param {Float32Array} m
     */
    set_from_rest(slot, m) {
        const ptr0 = passArrayF32ToWasm0(m, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.rig_set_from_rest(this.__wbg_ptr, slot, ptr0, len0);
    }
    /**
     * pose.setGrip (side 0 left, 1 right)
     * @param {number} slot
     * @param {number} side
     * @param {boolean} on
     * @param {number} fingers
     * @param {number} thumb
     */
    set_grip(slot, side, on, fingers, thumb) {
        wasm.rig_set_grip(this.__wbg_ptr, slot, side, on, fingers, thumb);
    }
    /**
     * pose.setHeel
     * @param {number} slot
     * @param {boolean} on
     * @param {number} pitch_l
     * @param {number} pitch_r
     * @param {number} lift
     */
    set_heel(slot, on, pitch_l, pitch_r, lift) {
        wasm.rig_set_heel(this.__wbg_ptr, slot, on, pitch_l, pitch_r, lift);
    }
    /**
     * pose.setIK (limb: ik.ts LIMBS' order; `on` false takes the goal away)
     * @param {number} slot
     * @param {number} limb
     * @param {boolean} on
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {boolean} has_pole
     * @param {number} px
     * @param {number} py
     * @param {number} pz
     * @param {number} weight
     */
    set_ik(slot, limb, on, x, y, z, has_pole, px, py, pz, weight) {
        wasm.rig_set_ik(this.__wbg_ptr, slot, limb, on, x, y, z, has_pole, px, py, pz, weight);
    }
    /**
     * anim.setSpeed
     * @param {number} slot
     * @param {number} s
     * @param {number} layer
     */
    set_speed(slot, s, layer) {
        wasm.rig_set_speed(this.__wbg_ptr, slot, s, layer);
    }
    /**
     * the heel the street's own matrices (flag 8) are made in (spawn.ts: withHeel(out.pose, this.heel))
     * @param {number} slot
     * @param {boolean} on
     * @param {number} pitch_l
     * @param {number} pitch_r
     * @param {number} lift
     */
    set_street_heel(slot, on, pitch_l, pitch_r, lift) {
        wasm.rig_set_street_heel(this.__wbg_ptr, slot, on, pitch_l, pitch_r, lift);
    }
    /**
     * the visemes' weights: their count, then each one's count and (channel, weight) pairs
     * @param {Float64Array} d
     */
    set_visemes(d) {
        const ptr0 = passArrayF64ToWasm0(d, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.rig_set_visemes(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * anim.state: [clip (−1: none), t, w] at `state_ptr`
     * @param {number} slot
     * @param {number} layer
     * @returns {number}
     */
    state(slot, layer) {
        const ret = wasm.rig_state(this.__wbg_ptr, slot, layer);
        return ret >>> 0;
    }
    /**
     * a step for slots 0..count, each by its `ins` (dt, flags); a slot with flags 0 is left as it is, and each slot's
     * flags are 0 again after it (a slot steps when it is asked to, that frame)
     * @param {number} count
     */
    step(count) {
        wasm.rig_step(this.__wbg_ptr, count);
    }
    /**
     * one slot's step (HumanRig.update for one person), by its `ins`
     * @param {number} slot
     */
    step_one(slot) {
        wasm.rig_step_one(this.__wbg_ptr, slot);
    }
    /**
     * anim.stop
     * @param {number} slot
     * @param {number} layer
     * @param {number} blend_out
     */
    stop(slot, layer, blend_out) {
        wasm.rig_stop(this.__wbg_ptr, slot, layer, blend_out);
    }
    /**
     * @returns {number}
     */
    street_ptr() {
        const ret = wasm.rig_street_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
}
if (Symbol.dispose) Rig.prototype[Symbol.dispose] = Rig.prototype.free;
function __wbg_get_imports() {
    const import0 = {
        __proto__: null,
        __wbg___wbindgen_throw_41e9ee4f547fc59a: function(arg0, arg1) {
            throw new Error(getStringFromWasm0(arg0, arg1));
        },
        __wbg_acos_b28aafb9ad3684b5: function(arg0) {
            const ret = Math.acos(arg0);
            return ret;
        },
        __wbg_asin_8bf12ad6a1ee8651: function(arg0) {
            const ret = Math.asin(arg0);
            return ret;
        },
        __wbg_atan2_8aaeaa284796f513: function(arg0, arg1) {
            const ret = Math.atan2(arg0, arg1);
            return ret;
        },
        __wbg_cos_43597bad7bea39d9: function(arg0) {
            const ret = Math.cos(arg0);
            return ret;
        },
        __wbg_sin_c40435f7a5753602: function(arg0) {
            const ret = Math.sin(arg0);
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
        "./accra_rig_bg.js": import0,
    };
}

const PaletteFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_palette_free(ptr, 1));
const RigFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_rig_free(ptr, 1));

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

function passArrayF32ToWasm0(arg, malloc) {
    const ptr = malloc(arg.length * 4, 4) >>> 0;
    getFloat32ArrayMemory0().set(arg, ptr / 4);
    WASM_VECTOR_LEN = arg.length;
    return ptr;
}

function passArrayF64ToWasm0(arg, malloc) {
    const ptr = malloc(arg.length * 8, 8) >>> 0;
    getFloat64ArrayMemory0().set(arg, ptr / 8);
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
        module_or_path = new URL('accra_rig_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
