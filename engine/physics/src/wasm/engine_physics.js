/* @ts-self-types="./engine_physics.d.ts" */

export class Physics {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        PhysicsFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_physics_free(ptr, 0);
    }
    /**
     * Everything taken away (items, joints); the page adds its ground again.
     */
    clear() {
        wasm.physics_clear(this.__wbg_ptr);
    }
    clear_events() {
        wasm.physics_clear_events(this.__wbg_ptr);
    }
    /**
     * A motion clip for every creature of its body plan to play (clip.rs): what it is for (0 getting up from the back,
     * 1 from the front, 2 from lying prone), the parts it was made for, frames a second and frames. Its index; its
     * frames follow through `clip_frames`.
     * @param {number} using
     * @param {number} parts
     * @param {number} fps
     * @param {number} len
     * @returns {number}
     */
    clip_add(using, parts, fps, len) {
        const ret = wasm.physics_clip_add(this.__wbg_ptr, using, parts, fps, len);
        return ret;
    }
    /**
     * `count` frames of clip `clip` from frame `first`, from `params` (the clip's record a frame); false when they do
     * not fit
     * @param {number} clip
     * @param {number} first
     * @param {number} count
     * @returns {boolean}
     */
    clip_frames(clip, first, count) {
        const ret = wasm.physics_clip_frames(this.__wbg_ptr, clip, first, count);
        return ret !== 0;
    }
    /**
     * Makes clip `clip` a loop (a walk, a run) that travels (tx, 0, tz) a cycle (m, the reference adult's)
     * @param {number} clip
     * @param {number} tx
     * @param {number} tz
     */
    clip_loop(clip, tx, tz) {
        wasm.physics_clip_loop(this.__wbg_ptr, clip, tx, tz);
    }
    /**
     * An animal (0 dog, 1 goat, 2 cow) of `mass` kg standing at (x, z) facing `heading`. Its id, or -1.
     * @param {number} kind
     * @param {number} x
     * @param {number} z
     * @param {number} heading
     * @param {number} mass
     * @returns {number}
     */
    creature_animal(kind, x, z, heading, mass) {
        const ret = wasm.physics_creature_animal(this.__wbg_ptr, kind, x, z, heading, mass);
        return ret;
    }
    /**
     * creature `id`'s number `k` (NaN: none)
     * @param {number} id
     * @param {number} k
     * @returns {number}
     */
    creature_get(id, k) {
        const ret = wasm.physics_creature_get(this.__wbg_ptr, id, k);
        return ret;
    }
    /**
     * A human standing on the ground at (x, z), facing `heading` (rad about y; 0 faces +z): its height (m), mass (kg),
     * build (0 male .. 1 female) and strength (1 an average adult's). Its id, or -1.
     * @param {number} x
     * @param {number} z
     * @param {number} heading
     * @param {number} height
     * @param {number} mass
     * @param {number} female
     * @param {number} strength
     * @returns {number}
     */
    creature_human(x, z, heading, height, mass, female, strength) {
        const ret = wasm.physics_creature_human(this.__wbg_ptr, x, z, heading, height, mass, female, strength);
        return ret;
    }
    /**
     * Creature `id`'s joints into `out` (JOINT_REC floats each, its parts but the root, in order); the floats written
     * @param {number} id
     * @returns {number}
     */
    creature_joints(id) {
        const ret = wasm.physics_creature_joints(this.__wbg_ptr, id);
        return ret >>> 0;
    }
    /**
     * Creature `id` laid on the ground where it is, still: `how` 0 on its back, 1 on its front, 2 on its side (turned
     * about its own axes, so whichever way it faced), as if it had fallen and lain a moment
     * @param {number} id
     * @param {number} how
     */
    creature_lay(id, how) {
        wasm.physics_creature_lay(this.__wbg_ptr, id, how);
    }
    /**
     * Creature `id` lifted `h` metres, as it stands, its parts still (to be dropped)
     * @param {number} id
     * @param {number} h
     */
    creature_lift(id, h) {
        wasm.physics_creature_lift(this.__wbg_ptr, id, h);
    }
    /**
     * Creature `id` moves by motion capture (nerves/moving.rs) on the clip made for `using` (3 walk, 4 run) the way
     * `heading` (rad about y; 0 faces +z): it sets off once it stands steady, turns towards `heading` as it goes, and
     * walks on after anything that knocks it. False when there is no such clip for its body plan.
     * @param {number} id
     * @param {number} using
     * @param {number} heading
     * @returns {boolean}
     */
    creature_move(id, using, heading) {
        const ret = wasm.physics_creature_move(this.__wbg_ptr, id, using, heading);
        return ret !== 0;
    }
    /**
     * (checks) creature `id`'s muscles without gravity's load given as torques
     * @param {number} id
     * @param {boolean} on
     */
    creature_no_ff(id, on) {
        wasm.physics_creature_no_ff(this.__wbg_ptr, id, on);
    }
    /**
     * The nervous system's numbers as JSON, in their order (an index is a number's key for `creature_set`):
     * [{key, group, label, unit, def, min, max, doc}]
     * @returns {string}
     */
    creature_params() {
        let deferred1_0;
        let deferred1_1;
        try {
            const ret = wasm.physics_creature_params(this.__wbg_ptr);
            deferred1_0 = ret[0];
            deferred1_1 = ret[1];
            return getStringFromWasm0(ret[0], ret[1]);
        } finally {
            wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * The names of creature `id`'s parts as JSON, in their order (a part's index is its number in the item
     * descriptions and in `creature_joints`)
     * @param {number} id
     * @returns {string}
     */
    creature_parts(id) {
        let deferred1_0;
        let deferred1_1;
        try {
            const ret = wasm.physics_creature_parts(this.__wbg_ptr, id);
            deferred1_0 = ret[0];
            deferred1_1 = ret[1];
            return getStringFromWasm0(ret[0], ret[1]);
        } finally {
            wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * An impulse (N s) on part `part` of creature `id`, at a world point (a shove, a blow)
     * @param {number} id
     * @param {number} part
     * @param {number} jx
     * @param {number} jy
     * @param {number} jz
     * @param {number} px
     * @param {number} py
     * @param {number} pz
     */
    creature_push(id, part, jx, jy, jz, px, py, pz) {
        wasm.physics_creature_push(this.__wbg_ptr, id, part, jx, jy, jz, px, py, pz);
    }
    /**
     * @param {number} id
     */
    creature_remove(id) {
        wasm.physics_creature_remove(this.__wbg_ptr, id);
    }
    /**
     * What creature `id` senses and does now, into `out` (CREATURE_REPORT floats); 0 when there is no such creature
     * @param {number} id
     * @returns {number}
     */
    creature_report(id) {
        const ret = wasm.physics_creature_report(this.__wbg_ptr, id);
        return ret >>> 0;
    }
    /**
     * Creature `id` walks back and forth between (x0, z0) and (x1, z1) on the clip made for `using` (3 walk, 4 run),
     * making for the first point first. False when there is no such clip for its body plan.
     * @param {number} id
     * @param {number} using
     * @param {number} x0
     * @param {number} z0
     * @param {number} x1
     * @param {number} z1
     * @returns {boolean}
     */
    creature_route(id, using, x0, z0, x1, z1) {
        const ret = wasm.physics_creature_route(this.__wbg_ptr, id, using, x0, z0, x1, z1);
        return ret !== 0;
    }
    /**
     * creature `id`'s number `k` set to `v` (clamped to its range); false when there is no such creature or number
     * @param {number} id
     * @param {number} k
     * @param {number} v
     * @returns {boolean}
     */
    creature_set(id, k, v) {
        const ret = wasm.physics_creature_set(this.__wbg_ptr, id, k, v);
        return ret !== 0;
    }
    /**
     * The least extra inner solver passes creature `id`'s island has (it adds its own while it reacts:
     * body.react_passes), for tuning
     * @param {number} id
     * @param {number} extra
     */
    creature_solver(id, extra) {
        wasm.physics_creature_solver(this.__wbg_ptr, id, extra);
    }
    /**
     * Creature `id` stops moving where it is (it finishes its step and stands).
     * @param {number} id
     */
    creature_stop(id) {
        wasm.physics_creature_stop(this.__wbg_ptr, id);
    }
    /**
     * Whether creature `id` may go kinematic (its cheapest tier: its parts follow its clip exactly) while it walks
     * calmly on a clip; anything dynamic coming near wakes it.
     * @param {number} id
     * @param {boolean} kinematic
     */
    creature_tier(id, kinematic) {
        wasm.physics_creature_tier(this.__wbg_ptr, id, kinematic);
    }
    /**
     * Creature `id`'s parts set going at a velocity (m/s), all together: thrown, or dropped moving
     * @param {number} id
     * @param {number} vx
     * @param {number} vy
     * @param {number} vz
     */
    creature_velocity(id, vx, vy, vz) {
        wasm.physics_creature_velocity(this.__wbg_ptr, id, vx, vy, vz);
    }
    /**
     * How the creatures are into `out`: how many, how many kinematic, then how many in each mode (stand, fall, air,
     * ground, limp, get up, move); the floats written.
     * @returns {number}
     */
    creatures_summary() {
        const ret = wasm.physics_creatures_summary(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * What an item is and how to draw it, into `out`: kind, material, owner's kind, owner, part, generation, the number
     * of primitives, then PRIM_REC floats each. Returns the floats written (0: no such item).
     * @param {number} item
     * @returns {number}
     */
    describe(item) {
        const ret = wasm.physics_describe(this.__wbg_ptr, item);
        return ret >>> 0;
    }
    /**
     * The kinetic energy of everything that moves (J), and its momentum into `out` (N s).
     * @returns {number}
     */
    energy() {
        const ret = wasm.physics_energy(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    events_len() {
        const ret = wasm.physics_events_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    events_ptr() {
        const ret = wasm.physics_events_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} radius
     * @param {number} power
     * @returns {number}
     */
    explode(x, y, z, radius, power) {
        const ret = wasm.physics_explode(this.__wbg_ptr, x, y, z, radius, power);
        return ret >>> 0;
    }
    /**
     * @param {number} item
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} strength
     * @returns {boolean}
     */
    grab(item, x, y, z, strength) {
        const ret = wasm.physics_grab(this.__wbg_ptr, item, x, y, z, strength);
        return ret !== 0;
    }
    /**
     * @param {number} x
     * @param {number} y
     * @param {number} z
     */
    grab_move(x, y, z) {
        wasm.physics_grab_move(this.__wbg_ptr, x, y, z);
    }
    /**
     * @param {number} half
     * @param {number} material
     * @returns {number}
     */
    ground(half, material) {
        const ret = wasm.physics_ground(this.__wbg_ptr, half, material);
        return ret;
    }
    /**
     * @param {number} item
     * @param {number} jx
     * @param {number} jy
     * @param {number} jz
     * @param {number} px
     * @param {number} py
     * @param {number} pz
     */
    impulse(item, jx, jy, jz, px, py, pz) {
        wasm.physics_impulse(this.__wbg_ptr, item, jx, jy, jz, px, py, pz);
    }
    /**
     * An item's mass, velocity, angular velocity and kinetic energy into `out`; false when it has no body.
     * @param {number} item
     * @returns {boolean}
     */
    item_info(item) {
        const ret = wasm.physics_item_info(this.__wbg_ptr, item);
        return ret !== 0;
    }
    /**
     * @param {number} kind
     * @param {number} a
     * @param {number} b
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} ax
     * @param {number} ay
     * @param {number} az
     * @param {number} lo
     * @param {number} hi
     * @param {number} break_force
     * @param {number} break_torque
     * @returns {number}
     */
    joint(kind, a, b, x, y, z, ax, ay, az, lo, hi, break_force, break_torque) {
        const ret = wasm.physics_joint(this.__wbg_ptr, kind, a, b, x, y, z, ax, ay, az, lo, hi, break_force, break_torque);
        return ret;
    }
    /**
     * @param {number} item
     * @param {number} vx
     * @param {number} vy
     * @param {number} vz
     */
    kick(item, vx, vy, vz) {
        wasm.physics_kick(this.__wbg_ptr, item, vx, vy, vz);
    }
    /**
     * @param {number} max_items
     */
    constructor(max_items) {
        const ret = wasm.physics_new(max_items);
        this.__wbg_ptr = ret;
        PhysicsFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @returns {number}
     */
    out_ptr() {
        const ret = wasm.physics_out_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    params_ptr() {
        const ret = wasm.physics_params_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * The first item along a ray; `out` gets the point and the normal. -1: nothing.
     * @param {number} ox
     * @param {number} oy
     * @param {number} oz
     * @param {number} dx
     * @param {number} dy
     * @param {number} dz
     * @param {number} max
     * @returns {number}
     */
    pick(ox, oy, oz, dx, dy, dz, max) {
        const ret = wasm.physics_pick(this.__wbg_ptr, ox, oy, oz, dx, dy, dz, max);
        return ret;
    }
    release() {
        wasm.physics_release(this.__wbg_ptr);
    }
    /**
     * @param {number} item
     */
    remove(item) {
        wasm.physics_remove(this.__wbg_ptr, item);
    }
    /**
     * @param {number} j
     */
    remove_joint(j) {
        wasm.physics_remove_joint(this.__wbg_ptr, j);
    }
    /**
     * Creature `creature` (a person) riding two-wheeler `vehicle` (ride.rs): seated on it, moving with it. False when it
     * cannot (not a person, not a two-wheeler, already ridden, down, out cold).
     * @param {number} creature
     * @param {number} vehicle
     * @returns {boolean}
     */
    ride(creature, vehicle) {
        const ret = wasm.physics_ride(this.__wbg_ptr, creature, vehicle);
        return ret !== 0;
    }
    /**
     * @param {number} g
     */
    set_gravity(g) {
        wasm.physics_set_gravity(this.__wbg_ptr, g);
    }
    /**
     * An item's material, live: friction, bounce and (keeping its shape) density.
     * @param {number} item
     * @param {number} material
     */
    set_material(item, material) {
        wasm.physics_set_material(this.__wbg_ptr, item, material);
    }
    /**
     * solver substeps a step (Rapier's num_solver_iterations)
     * @param {number} iterations
     */
    set_solver(iterations) {
        wasm.physics_set_solver(this.__wbg_ptr, iterations);
    }
    /**
     * @param {number} item
     * @param {number} vx
     * @param {number} vy
     * @param {number} vz
     * @param {number} wx
     * @param {number} wy
     * @param {number} wz
     */
    set_velocity(item, vx, vy, vz, wx, wy, wz) {
        wasm.physics_set_velocity(this.__wbg_ptr, item, vx, vy, vz, wx, wy, wz);
    }
    /**
     * @returns {number}
     */
    snap_cap() {
        const ret = wasm.physics_snap_cap(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * floats of the snapshot in use (the header and every slot up to the last used)
     * @returns {number}
     */
    snap_len() {
        const ret = wasm.physics_snap_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    snap_ptr() {
        const ret = wasm.physics_snap_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * A body from `params`: nprims, material, fixed, ccd, kind, mass, position, rotation (x y z w), velocity, angular
     * velocity, linear and angular damping; then each primitive: shape, four dims, local position, local rotation, tint.
     * @returns {number}
     */
    spawn() {
        const ret = wasm.physics_spawn(this.__wbg_ptr);
        return ret;
    }
    /**
     * @param {number} n
     */
    step(n) {
        wasm.physics_step(this.__wbg_ptr, n);
    }
    /**
     * @returns {number}
     */
    time() {
        const ret = wasm.physics_time(this.__wbg_ptr);
        return ret;
    }
    /**
     * A vehicle (0 a saloon, 1 a van, 2 a bicycle, 3 a motorbike) on the ground at (x, z) facing `heading`, moving at
     * `speed` (m/s) and holding it; its driver brakes hard `brake_after` s after it strikes someone (< 0: drives on). A
     * two-wheeler stands only while someone rides it (`ride`). Its id, or -1.
     * @param {number} kind
     * @param {number} x
     * @param {number} z
     * @param {number} heading
     * @param {number} speed
     * @param {number} brake_after
     * @returns {number}
     */
    vehicle_add(kind, x, z, heading, speed, brake_after) {
        const ret = wasm.physics_vehicle_add(this.__wbg_ptr, kind, x, z, heading, speed, brake_after);
        return ret;
    }
    /**
     * Vehicle `id` holds `cruise` m/s (< 0: it rolls), brakes by `brake` (0..1) and turns its front wheels `steer` rad
     * @param {number} id
     * @param {number} cruise
     * @param {number} brake
     * @param {number} steer
     */
    vehicle_drive(id, cruise, brake, steer) {
        wasm.physics_vehicle_drive(this.__wbg_ptr, id, cruise, brake, steer);
    }
    /**
     * A two-wheeler's rider steers for `heading` (rad about +y, 0 faces +z; NaN: `vehicle_drive`'s steer stands).
     * @param {number} id
     * @param {number} heading
     */
    vehicle_heading(id, heading) {
        wasm.physics_vehicle_heading(this.__wbg_ptr, id, heading);
    }
    /**
     * @param {number} id
     */
    vehicle_remove(id) {
        wasm.physics_vehicle_remove(this.__wbg_ptr, id);
    }
    /**
     * Vehicle `id` into `out`: its speed (m/s), how long since it struck someone (s; -1 not yet), its speed then, where
     * it is (x y z), its rider (0 none, 1 sitting still, 2 simulated on its holds), whether it is down, its lean (rad, +
     * to its left). Returns the floats written (0: no such vehicle).
     * @param {number} id
     * @returns {number}
     */
    vehicle_report(id) {
        const ret = wasm.physics_vehicle_report(this.__wbg_ptr, id);
        return ret >>> 0;
    }
}
if (Symbol.dispose) Physics.prototype[Symbol.dispose] = Physics.prototype.free;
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
        "./engine_physics_bg.js": import0,
    };
}

const PhysicsFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_physics_free(ptr, 1));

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

let wasmModule, wasmInstance, wasm;
function __wbg_finalize_init(instance, module) {
    wasmInstance = instance;
    wasm = instance.exports;
    wasmModule = module;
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
        module_or_path = new URL('engine_physics_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
