//! Adam's rig step in wasm (Adam's code: src/human/rig/controller.ts HumanRig.update and everything it runs per step,
//! ported bit for bit; Kobina, 13 Dec 2026: "rust/wasm from TS is very important to me. Migrate all we can"). The
//! people's rigs live here, in flat per-slot buffers; one call (`step`) steps every person the page asks for, and the
//! page reads the answers through views on this module's memory (src/human/rig/wasm.ts is the glue, HumanRig's API).
//!
//! The same numbers as the TypeScript, to the bit: the arithmetic is f64 in the TypeScript's order, rounded to f32
//! exactly where it stores into a Float32Array and reads back; the transcendentals are the page's own Math functions
//! (jsmath.rs says why), their answers kept by the input's bits; Math.hypot, Math.round, Math.min and Math.max are
//! JavaScript's; the poses' maps keep JavaScript's key order, which is the order a control's turns are added in. What
//! is decided once is kept: each frame of the clips made pure turns (from the wrapper, as clips.ts makes them), a
//! clip's foot contacts (found when it is first played, for everyone), a bone's turn by its angles' bits, the fingers'
//! turns for the last fingers asked, the held ankles (retarget.ts keeps them too), a body's limits in radians. Nothing
//! is allocated in a step.
//!
//! Per slot: `ins` [dt, flags] (flags: 1 step, 2 root only, 4 the rig's street matrices, 8 the street's own, heeled),
//! `root` [3] f64, `street` and `heeled` [48 × 12] f32, `face` [n, (channel, weight) × n] f64, and the face's weights
//! for the shader `fw` [SMAX] f32 (face.rs: Human.faceTick, made by `face_step`).
mod clips;
mod face;
mod ik;
mod jsmath;
mod look;
mod m3;
mod pal;
mod pose;
mod rig;

use clips::{leg_length, ClipSet};
use face::{FaceInfo, FaceSlot, SMAX};
pub use pal::Palette;
use ik::{Bl, Heel, Limits};
use pose::{Controls, Pose, NB};
use rig::{Face, Goal, Person, Shared, VKey, FMAX};
use wasm_bindgen::prelude::*;

const STREET: usize = 48 * 12;
const FACE: usize = 1 + 2 * FMAX;
const POSE_OUT: usize = 1 + NB * 4 + 1 + pose::NC * 2 + 3;

#[wasm_bindgen]
pub struct Rig {
    sh: Shared,
    people: Vec<Option<Box<Person>>>,
    ins: Vec<f64>,
    root: Vec<f64>,
    street: Vec<f32>,
    heeled: Vec<f32>,
    face: Vec<f64>,
    pose_buf: Vec<f64>,
    state_buf: [f64; 3],
    /// the faces (face.rs): what they share, each slot's ask, its asked weights (SMAX a slot) and its shader weights
    finfo: Option<FaceInfo>,
    fslots: Vec<FaceSlot>,
    fasked: Vec<f64>,
    fw: Vec<f32>,
    /// each slot's head's map from the rest (rig/posed.ts headMatrix's `fromRest`, the head's 12), and the last head
    /// matrix made (`head`: 4 × 4 by columns, THREE.Matrix4's elements)
    from_rest: Vec<f32>,
    head_buf: [f64; 16],
}

fn limits_of(d: &[f64]) -> Option<Limits> {
    if d.len() < NB * 7 {
        return None;
    }
    let mut l: Limits = [None; NB];
    for (b, x) in l.iter_mut().enumerate() {
        let o = b * 7;
        if d[o] != 0.0 {
            *x = Some(Bl::new([d[o + 1], d[o + 2]], [d[o + 3], d[o + 4]], [d[o + 5], d[o + 6]]));
        }
    }
    Some(l)
}

#[wasm_bindgen]
impl Rig {
    /// `controls`: the controls' table (pose.rs Controls::read); `special`: the control ids of headNod, headTurn,
    /// fingersCurlL, thumbCurlL, fingersCurlR, thumbCurlR; `capacity`: the slots made now (more grow the buffers)
    #[wasm_bindgen(constructor)]
    pub fn new(controls: &[f64], special: &[u32], capacity: usize) -> Rig {
        let mut sp = [0usize; 6];
        for (i, s) in special.iter().take(6).enumerate() {
            sp[i] = *s as usize;
        }
        jsmath::init();
        let mut r = Rig {
            sh: Shared { ctl: Controls::read(controls), clips: None, visemes: Vec::new(), special: sp, clip_leg: 1.0 },
            people: Vec::new(),
            ins: Vec::new(),
            root: Vec::new(),
            street: Vec::new(),
            heeled: Vec::new(),
            face: Vec::new(),
            pose_buf: vec![0.0; POSE_OUT],
            state_buf: [0.0; 3],
            finfo: None,
            fslots: Vec::new(),
            fasked: Vec::new(),
            fw: Vec::new(),
            from_rest: Vec::new(),
            head_buf: [0.0; 16],
        };
        r.grow(capacity.max(1));
        r
    }
    fn grow(&mut self, n: usize) {
        if n <= self.people.len() {
            return;
        }
        self.people.resize_with(n, || None);
        self.ins.resize(n * 2, 0.0);
        self.root.resize(n * 3, 0.0);
        self.street.resize(n * STREET, 0.0);
        self.heeled.resize(n * STREET, 0.0);
        self.face.resize(n * FACE, 0.0);
        self.fslots.resize(n, FaceSlot::NEW);
        self.fasked.resize(n * SMAX, 0.0);
        self.fw.resize(n * SMAX, 0.0);
        self.from_rest.resize(n * 12, 0.0);
    }
    /// the clips: per clip its row, length, stride and whether it loops; every row's 18 matrices (clips.ts frame);
    /// the rig's rest joints (18 × 3)
    pub fn set_clips(&mut self, info: &[f64], frames: Vec<f32>, rest: &[f64]) {
        let set = ClipSet::new(info, frames, rest);
        self.sh.clip_leg = leg_length(&set.rest.h0);
        self.sh.clips = Some(set);
    }
    /// the visemes' weights: their count, then each one's count and (channel, weight) pairs
    pub fn set_visemes(&mut self, d: &[f64]) {
        let mut v = Vec::new();
        let mut i = 1;
        for _ in 0..d[0] as usize {
            let n = d[i] as usize;
            v.push((0..n).map(|k| (d[i + 1 + k * 2] as u16, d[i + 2 + k * 2])).collect());
            i += 1 + n * 2;
        }
        self.sh.visemes = v;
    }
    /// a person (HumanRig's constructor): its street joints (48 × 3), its limits (18 × [has, x lo, x hi, y lo, y hi,
    /// z lo, z hi]; empty: none), whether it has the expressions' info (visemes); answers its slot
    pub fn add(&mut self, rest: &[f64], limits: &[f64], info: bool) -> u32 {
        let slot = match self.people.iter().position(|p| p.is_none()) {
            Some(s) => s,
            None => {
                let n = self.people.len();
                self.grow(n * 2);
                n
            }
        };
        self.people[slot] = Some(Box::new(Person::new(&self.sh, rest, limits_of(limits), info)));
        self.ins[slot * 2 + 1] = 0.0;
        for x in &mut self.root[slot * 3..slot * 3 + 3] {
            *x = 0.0;
        }
        for x in &mut self.street[slot * STREET..(slot + 1) * STREET] {
            *x = 0.0;
        }
        for x in &mut self.heeled[slot * STREET..(slot + 1) * STREET] {
            *x = 0.0;
        }
        self.face[slot * FACE] = 0.0;
        self.fslots[slot] = FaceSlot::NEW;
        for x in &mut self.fw[slot * SMAX..(slot + 1) * SMAX] {
            *x = 0.0;
        }
        slot as u32
    }
    pub fn remove(&mut self, slot: u32) {
        if let Some(p) = self.people.get_mut(slot as usize) {
            *p = None;
            self.ins[slot as usize * 2 + 1] = 0.0;
        }
    }
    fn person(&mut self, slot: u32) -> &mut Person {
        self.people[slot as usize].as_mut().expect("no person in that slot")
    }
    /// HumanRig.setBody
    pub fn set_body(&mut self, slot: u32, rest: &[f64], limits: &[f64]) {
        let l = limits_of(limits);
        let p = self.people[slot as usize].as_mut().expect("no person in that slot");
        p.set_body(&self.sh, rest, l);
    }
    /// anim.play (the clip by its index; the options resolved: speed ?? 1, blendIn ?? 0.2, footLock ?? true)
    pub fn play(&mut self, slot: u32, clip: u32, layer: u32, speed: f64, blend_in: f64, foot_lock: bool) {
        if let Some(c) = self.sh.clips.as_mut() {
            c.ensure(clip as usize);
        }
        let p = self.people[slot as usize].as_mut().expect("no person in that slot");
        p.play(&self.sh, clip as usize, layer as usize, speed, blend_in, foot_lock);
    }
    /// anim.stop
    pub fn stop(&mut self, slot: u32, layer: u32, blend_out: f64) {
        self.person(slot).stop(layer as usize, blend_out);
    }
    /// anim.seek
    pub fn seek(&mut self, slot: u32, t: f64, layer: u32) {
        if let Some(Some(l)) = self.person(slot).layers.get_mut(layer as usize) {
            l.t = t;
        }
    }
    /// anim.setSpeed
    pub fn set_speed(&mut self, slot: u32, s: f64, layer: u32) {
        if let Some(Some(l)) = self.person(slot).layers.get_mut(layer as usize) {
            l.speed = s;
        }
    }
    /// anim.state: [clip (−1: none), t, w] at `state_ptr`
    pub fn state(&mut self, slot: u32, layer: u32) -> *const f64 {
        let s = match self.person(slot).layers.get(layer as usize) {
            Some(Some(l)) => [l.clip as f64, l.t, l.w],
            _ => [-1.0, 0.0, 0.0],
        };
        self.state_buf = s;
        self.state_buf.as_ptr()
    }
    /// pose.setIK (limb: ik.ts LIMBS' order; `on` false takes the goal away)
    #[allow(clippy::too_many_arguments)]
    pub fn set_ik(&mut self, slot: u32, limb: u8, on: bool, x: f64, y: f64, z: f64, has_pole: bool, px: f64, py: f64, pz: f64, weight: f64) {
        let g = if on { Some(Goal { limb, at: [x, y, z], pole: if has_pole { Some([px, py, pz]) } else { None }, weight }) } else { None };
        self.person(slot).set_ik(limb, g);
    }
    /// pose.lookAt
    pub fn look_at(&mut self, slot: u32, on: bool, x: f64, y: f64, z: f64, eyes_only: bool) {
        let p = self.person(slot);
        p.look_at = if on { Some([x, y, z]) } else { None };
        p.looker.eyes_only = eyes_only;
    }
    /// pose.setGrip (side 0 left, 1 right)
    pub fn set_grip(&mut self, slot: u32, side: u32, on: bool, fingers: f64, thumb: f64) {
        self.person(slot).grip[side as usize & 1] = if on { Some((fingers, thumb)) } else { None };
    }
    /// pose.setHeel
    pub fn set_heel(&mut self, slot: u32, on: bool, pitch_l: f64, pitch_r: f64, lift: f64) {
        self.person(slot).heel = if on { Some(Heel { pitch: [pitch_l, pitch_r], lift }) } else { None };
    }
    /// the heel the street's own matrices (flag 8) are made in (spawn.ts: withHeel(out.pose, this.heel))
    pub fn set_street_heel(&mut self, slot: u32, on: bool, pitch_l: f64, pitch_r: f64, lift: f64) {
        self.person(slot).street_heel = if on { Some(Heel { pitch: [pitch_l, pitch_r], lift }) } else { None };
    }
    /// pose.set: the held pose under the clips, as `pose_out` lays a pose out
    pub fn set_base(&mut self, slot: u32, d: &[f64]) {
        let mut p = Pose::REST;
        let mut i = 1;
        for _ in 0..d[0] as usize {
            p.t_set(d[i] as usize, [d[i + 1], d[i + 2], d[i + 3]]);
            i += 4;
        }
        let nv = d[i] as usize;
        i += 1;
        for _ in 0..nv {
            p.v_set(d[i] as usize, d[i + 1]);
            i += 2;
        }
        p.at = [d[i], d[i + 1], d[i + 2]];
        self.person(slot).base = p;
    }
    /// face.setExpression: (channel, weight) pairs in the object's order
    pub fn set_expression(&mut self, slot: u32, d: &[f64]) {
        let mut f = Face::NONE;
        for c in d.chunks_exact(2) {
            f.set(c[0] as u16, c[1]);
        }
        self.person(slot).expr = f;
    }
    /// face.playViseme: (viseme id or −1, at, dur, strength) a key, from now
    pub fn play_visemes(&mut self, slot: u32, d: &[f64]) {
        let keys: Vec<VKey> = d.chunks_exact(4).map(|c| VKey { vis: c[0] as i32, at: c[1], dur: c[2], strength: c[3] }).collect();
        let p = self.person(slot);
        let now = p.now;
        p.visemes = Some((keys, now));
    }

    /// the expressions for the faces (face.rs FaceInfo::new's tables; rig/wasm.ts makes them from the topology's):
    /// false when the manifest has more shapes than a face holds (the page keeps the TypeScript's face then)
    pub fn face_info(&mut self, shapes: &[f64], by_age: &[f64], sets: &[f64], names: &[f64], looks: &[f64]) -> bool {
        if shapes.len() / 4 > SMAX {
            return false;
        }
        self.finfo = Some(FaceInfo::new(shapes, by_age, sets, names, looks));
        true
    }
    /// a rig face channel's shape (−1: none), as RigBatch names a channel
    pub fn face_channel(&mut self, ch: u32, shape: i32) {
        if let Some(f) = self.finfo.as_mut() {
            let c = ch as usize;
            if f.chan.len() <= c {
                f.chan.resize(c + 1, -1);
            }
            f.chan[c] = shape as i16;
        }
    }
    /// a face asked (Human.setFace), with the person's seed and its clip's start: `preset` its index (−1 null, −2 a
    /// name that is no preset), `viseme` its index (−1 null or empty, −2 a name that is none), `clip` 0 none, 1
    /// cycle, 2 talk, 3 another; `arkit` (shape, weight) pairs, the names that are shapes
    #[allow(clippy::too_many_arguments)]
    pub fn face_ask(&mut self, slot: u32, preset: i32, intensity: f64, viseme: i32, strength: f64, clip: u32, idle: bool, seed: u32, t0: f64, arkit: &[f64]) {
        let s = slot as usize;
        if let Some(info) = self.finfo.as_ref() {
            face::ask(info, &mut self.fslots[s], &mut self.fasked[s * SMAX..(s + 1) * SMAX], preset, intensity, viseme, strength, clip.min(3) as u8, idle, seed, t0, arkit);
        }
    }
    /// Human.faceTick: the slot's shader weights (`fw`) made from its ask, its idle life at `t`, and its rig's face
    /// (the last whole step's), capped for `age`; 1 when made, 0 when nothing moves and nothing was asked since
    pub fn face_step(&mut self, slot: u32, t: f64, age: f64) -> u32 {
        let s = slot as usize;
        let Some(info) = self.finfo.as_ref() else { return 0 };
        let f = &mut self.fslots[s];
        let o = s * FACE;
        let rn = self.face[o] as usize;
        if face::still(f, rn) {
            return 0;
        }
        face::done(f);
        info.weights(f, &self.fasked[s * SMAX..(s + 1) * SMAX], &self.face[o + 1..o + 1 + rn * 2], t, age, &mut self.fw[s * SMAX..(s + 1) * SMAX]);
        1
    }
    /// the head's map from the rest (RigInfo.fromRest's head: 3 × 4 by rows) for `head`
    pub fn set_from_rest(&mut self, slot: u32, m: &[f32]) {
        let s = slot as usize;
        self.from_rest[s * 12..(s + 1) * 12].copy_from_slice(&m[..12]);
    }
    /// rig/posed.ts headMatrix(heeled, fromRest) for the slot's last `heeled` matrices: the posed head's map from the
    /// rest, THREE.Matrix4's multiplyMatrices of the two made 4 × 4 by Matrix4.set (the same sums in the same order), its
    /// 16 elements at the returned pointer
    pub fn head(&mut self, slot: u32) -> *const f64 {
        let s = slot as usize;
        let h = &self.heeled[s * STREET + pose::HEAD * 12..s * STREET + pose::HEAD * 12 + 12];
        let f = &self.from_rest[s * 12..(s + 1) * 12];
        // (Matrix4.set's elements: n11 n21 n31 n41 down the first column)
        let el = |m: &[f32]| -> [f64; 16] {
            [m[0] as f64, m[4] as f64, m[8] as f64, 0.0, m[1] as f64, m[5] as f64, m[9] as f64, 0.0, m[2] as f64, m[6] as f64, m[10] as f64, 0.0, m[3] as f64, m[7] as f64, m[11] as f64, 1.0]
        };
        m3::mul4(&el(h), &el(f), &mut self.head_buf);
        self.head_buf.as_ptr()
    }
    pub fn fw_ptr(&self) -> *const f32 {
        self.fw.as_ptr()
    }
    pub fn fw_stride(&self) -> usize {
        SMAX
    }

    /// a step for slots 0..count, each by its `ins` (dt, flags); a slot with flags 0 is left as it is, and each slot's
    /// flags are 0 again after it (a slot steps when it is asked to, that frame)
    pub fn step(&mut self, count: usize) {
        let n = count.min(self.people.len());
        for s in 0..n {
            self.step_slot(s);
        }
    }
    /// one slot's step (HumanRig.update for one person), by its `ins`
    pub fn step_one(&mut self, slot: u32) {
        if (slot as usize) < self.people.len() {
            self.step_slot(slot as usize);
        }
    }
    fn step_slot(&mut self, s: usize) {
        let flags = self.ins[s * 2 + 1] as u32;
        if flags & 1 == 0 {
            return;
        }
        self.ins[s * 2 + 1] = 0.0;
        let Some(p) = self.people[s].as_mut() else { return };
        let dt = self.ins[s * 2];
        let whole = p.update(&self.sh, dt, flags & 2 != 0, flags & 4 != 0, flags & 8 != 0, &mut self.street[s * STREET..(s + 1) * STREET], &mut self.heeled[s * STREET..(s + 1) * STREET]);
        self.root[s * 3..s * 3 + 3].copy_from_slice(&p.root);
        if whole {
            let f = &p.last_face;
            let o = s * FACE;
            self.face[o] = f.n as f64;
            for i in 0..f.n {
                self.face[o + 1 + i * 2] = f.ch[i] as f64;
                self.face[o + 2 + i * 2] = f.val[i];
            }
        }
    }
    /// the last whole step's pose (HumanRig.update's `pose`) at the returned pointer: t's count, (bone, x, y, z) each in
    /// the map's order, v's count, (control, value) each, then at
    pub fn pose_out(&mut self, slot: u32) -> *const f64 {
        let p = self.people[slot as usize].as_ref().expect("no person in that slot").last_pose;
        let o = &mut self.pose_buf;
        let mut i = 0;
        o[i] = p.t_n as f64;
        i += 1;
        for k in 0..p.t_n as usize {
            let b = p.t_order[k] as usize;
            o[i] = b as f64;
            o[i + 1..i + 4].copy_from_slice(&p.t[b]);
            i += 4;
        }
        o[i] = p.v_n as f64;
        i += 1;
        for k in 0..p.v_n as usize {
            o[i] = p.v_key[k] as f64;
            o[i + 1] = p.v_val[k];
            i += 2;
        }
        o[i..i + 3].copy_from_slice(&p.at);
        o.as_ptr()
    }
    /// the person's time (HumanRig's `now`)
    pub fn now(&self, slot: u32) -> f64 {
        self.people[slot as usize].as_ref().map_or(0.0, |p| p.now)
    }
    pub fn capacity(&self) -> usize {
        self.people.len()
    }
    pub fn ins_ptr(&self) -> *const f64 {
        self.ins.as_ptr()
    }
    pub fn root_ptr(&self) -> *const f64 {
        self.root.as_ptr()
    }
    pub fn street_ptr(&self) -> *const f32 {
        self.street.as_ptr()
    }
    pub fn heeled_ptr(&self) -> *const f32 {
        self.heeled.as_ptr()
    }
    pub fn face_ptr(&self) -> *const f64 {
        self.face.as_ptr()
    }
    pub fn face_stride(&self) -> usize {
        FACE
    }
}

// ---- the harness's checks of jsmath.rs against the page's own Math (feature selftest)
#[cfg(feature = "selftest")]
#[wasm_bindgen]
pub fn selftest_math(kind: u32, input: &[f64], out: &mut [f64]) {
    use jsmath::*;
    let n = out.len();
    for i in 0..n {
        let a = &input[i * 4..i * 4 + 4];
        out[i] = match kind {
            0 => hypot2(a[0], a[1]),
            1 => hypot3(a[0], a[1], a[2]),
            2 => hypot(a),
            3 => round(a[0]),
            4 => max(a[0], a[1]),
            5 => min(a[0], a[1]),
            6 => max3(a[0], a[1], a[2]),
            _ => 0.0,
        };
    }
}
