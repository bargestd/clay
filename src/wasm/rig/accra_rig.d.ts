/* tslint:disable */
/* eslint-disable */

export class Palette {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * FullPalette.set: each slot's bone's matrix into the rows (as they are) and the bone texture's layout
     */
    full(): void;
    inp_len(): number;
    inp_ptr(): number;
    mats_ptr(): number;
    /**
     * `bone`: each slot's bone (its matrix's place in the input, 12 floats each); `inputs`: the input's floats
     */
    constructor(bone: Uint16Array, inputs: number);
    rows_ptr(): number;
    slots(): number;
    /**
     * StreetPalette.set: each slot's matrix (the street's: the first bones in order) into the bone texture's layout
     */
    street(): void;
}

export class Rig {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * a person (HumanRig's constructor): its street joints (48 × 3), its limits (18 × [has, x lo, x hi, y lo, y hi,
     * z lo, z hi]; empty: none), whether it has the expressions' info (visemes); answers its slot
     */
    add(rest: Float64Array, limits: Float64Array, info: boolean): number;
    capacity(): number;
    /**
     * a face asked (Human.setFace), with the person's seed and its clip's start: `preset` its index (−1 null, −2 a
     * name that is no preset), `viseme` its index (−1 null or empty, −2 a name that is none), `clip` 0 none, 1
     * cycle, 2 talk, 3 another; `arkit` (shape, weight) pairs, the names that are shapes
     */
    face_ask(slot: number, preset: number, intensity: number, viseme: number, strength: number, clip: number, idle: boolean, seed: number, t0: number, arkit: Float64Array): void;
    /**
     * a rig face channel's shape (−1: none), as RigBatch names a channel
     */
    face_channel(ch: number, shape: number): void;
    /**
     * the expressions for the faces (face.rs FaceInfo::new's tables; rig/wasm.ts makes them from the topology's):
     * false when the manifest has more shapes than a face holds (the page keeps the TypeScript's face then)
     */
    face_info(shapes: Float64Array, by_age: Float64Array, sets: Float64Array, names: Float64Array, looks: Float64Array): boolean;
    face_ptr(): number;
    /**
     * Human.faceTick: the slot's shader weights (`fw`) made from its ask, its idle life at `t`, and its rig's face
     * (the last whole step's), capped for `age`; 1 when made, 0 when nothing moves and nothing was asked since
     */
    face_step(slot: number, t: number, age: number): number;
    face_stride(): number;
    fw_ptr(): number;
    fw_stride(): number;
    /**
     * rig/posed.ts headMatrix(heeled, fromRest) for the slot's last `heeled` matrices: the posed head's map from the
     * rest, THREE.Matrix4's multiplyMatrices of the two made 4 × 4 by Matrix4.set (the same sums in the same order), its
     * 16 elements at the returned pointer
     */
    head(slot: number): number;
    heeled_ptr(): number;
    ins_ptr(): number;
    /**
     * pose.lookAt
     */
    look_at(slot: number, on: boolean, x: number, y: number, z: number, eyes_only: boolean): void;
    /**
     * `controls`: the controls' table (pose.rs Controls::read); `special`: the control ids of headNod, headTurn,
     * fingersCurlL, thumbCurlL, fingersCurlR, thumbCurlR; `capacity`: the slots made now (more grow the buffers)
     */
    constructor(controls: Float64Array, special: Uint32Array, capacity: number);
    /**
     * the person's time (HumanRig's `now`)
     */
    now(slot: number): number;
    /**
     * anim.play (the clip by its index; the options resolved: speed ?? 1, blendIn ?? 0.2, footLock ?? true)
     */
    play(slot: number, clip: number, layer: number, speed: number, blend_in: number, foot_lock: boolean): void;
    /**
     * face.playViseme: (viseme id or −1, at, dur, strength) a key, from now
     */
    play_visemes(slot: number, d: Float64Array): void;
    /**
     * the last whole step's pose (HumanRig.update's `pose`) at the returned pointer: t's count, (bone, x, y, z) each in
     * the map's order, v's count, (control, value) each, then at
     */
    pose_out(slot: number): number;
    remove(slot: number): void;
    root_ptr(): number;
    /**
     * anim.seek
     */
    seek(slot: number, t: number, layer: number): void;
    /**
     * pose.set: the held pose under the clips, as `pose_out` lays a pose out
     */
    set_base(slot: number, d: Float64Array): void;
    /**
     * HumanRig.setBody
     */
    set_body(slot: number, rest: Float64Array, limits: Float64Array): void;
    /**
     * the clips: per clip its row, length, stride and whether it loops; every row's 18 matrices (clips.ts frame);
     * the rig's rest joints (18 × 3)
     */
    set_clips(info: Float64Array, frames: Float32Array, rest: Float64Array): void;
    /**
     * face.setExpression: (channel, weight) pairs in the object's order
     */
    set_expression(slot: number, d: Float64Array): void;
    /**
     * the head's map from the rest (RigInfo.fromRest's head: 3 × 4 by rows) for `head`
     */
    set_from_rest(slot: number, m: Float32Array): void;
    /**
     * pose.setGrip (side 0 left, 1 right)
     */
    set_grip(slot: number, side: number, on: boolean, fingers: number, thumb: number): void;
    /**
     * pose.setHeel
     */
    set_heel(slot: number, on: boolean, pitch_l: number, pitch_r: number, lift: number): void;
    /**
     * pose.setIK (limb: ik.ts LIMBS' order; `on` false takes the goal away)
     */
    set_ik(slot: number, limb: number, on: boolean, x: number, y: number, z: number, has_pole: boolean, px: number, py: number, pz: number, weight: number): void;
    /**
     * anim.setSpeed
     */
    set_speed(slot: number, s: number, layer: number): void;
    /**
     * the heel the street's own matrices (flag 8) are made in (spawn.ts: withHeel(out.pose, this.heel))
     */
    set_street_heel(slot: number, on: boolean, pitch_l: number, pitch_r: number, lift: number): void;
    /**
     * the visemes' weights: their count, then each one's count and (channel, weight) pairs
     */
    set_visemes(d: Float64Array): void;
    /**
     * anim.state: [clip (−1: none), t, w] at `state_ptr`
     */
    state(slot: number, layer: number): number;
    /**
     * a step for slots 0..count, each by its `ins` (dt, flags); a slot with flags 0 is left as it is, and each slot's
     * flags are 0 again after it (a slot steps when it is asked to, that frame)
     */
    step(count: number): void;
    /**
     * one slot's step (HumanRig.update for one person), by its `ins`
     */
    step_one(slot: number): void;
    /**
     * anim.stop
     */
    stop(slot: number, layer: number, blend_out: number): void;
    street_ptr(): number;
}

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_palette_free: (a: number, b: number) => void;
    readonly __wbg_rig_free: (a: number, b: number) => void;
    readonly palette_full: (a: number) => void;
    readonly palette_inp_len: (a: number) => number;
    readonly palette_inp_ptr: (a: number) => number;
    readonly palette_mats_ptr: (a: number) => number;
    readonly palette_new: (a: number, b: number, c: number) => number;
    readonly palette_rows_ptr: (a: number) => number;
    readonly palette_slots: (a: number) => number;
    readonly palette_street: (a: number) => void;
    readonly rig_add: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly rig_capacity: (a: number) => number;
    readonly rig_face_ask: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number) => void;
    readonly rig_face_channel: (a: number, b: number, c: number) => void;
    readonly rig_face_info: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number) => number;
    readonly rig_face_ptr: (a: number) => number;
    readonly rig_face_step: (a: number, b: number, c: number, d: number) => number;
    readonly rig_face_stride: (a: number) => number;
    readonly rig_fw_ptr: (a: number) => number;
    readonly rig_fw_stride: (a: number) => number;
    readonly rig_head: (a: number, b: number) => number;
    readonly rig_heeled_ptr: (a: number) => number;
    readonly rig_ins_ptr: (a: number) => number;
    readonly rig_look_at: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
    readonly rig_new: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly rig_now: (a: number, b: number) => number;
    readonly rig_play: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
    readonly rig_play_visemes: (a: number, b: number, c: number, d: number) => void;
    readonly rig_pose_out: (a: number, b: number) => number;
    readonly rig_remove: (a: number, b: number) => void;
    readonly rig_root_ptr: (a: number) => number;
    readonly rig_seek: (a: number, b: number, c: number, d: number) => void;
    readonly rig_set_base: (a: number, b: number, c: number, d: number) => void;
    readonly rig_set_body: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly rig_set_clips: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
    readonly rig_set_expression: (a: number, b: number, c: number, d: number) => void;
    readonly rig_set_from_rest: (a: number, b: number, c: number, d: number) => void;
    readonly rig_set_grip: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly rig_set_heel: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly rig_set_ik: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number) => void;
    readonly rig_set_speed: (a: number, b: number, c: number, d: number) => void;
    readonly rig_set_street_heel: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly rig_set_visemes: (a: number, b: number, c: number) => void;
    readonly rig_state: (a: number, b: number, c: number) => number;
    readonly rig_step: (a: number, b: number) => void;
    readonly rig_step_one: (a: number, b: number) => void;
    readonly rig_stop: (a: number, b: number, c: number, d: number) => void;
    readonly rig_street_ptr: (a: number) => number;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
