//! Adam's face a frame (src/human/expressions.ts and spawn.ts Human.faceTick, ported bit for bit; Kobina, 13 Dec
//! 2026: "if anthing can be come rust/wasm it must become rust/wasm"): the shader's weights, one per shape in the
//! manifest's order, from what is asked of a face (a preset at an intensity, a viseme, the ARKit layer, a clip: the
//! presets in turn or talk), its idle life (blinks, micro-saccades, the breath) and the rig's own face over them,
//! capped for the age, the correctives at their pair's product, the always-on seal at 1.
//!
//! The same numbers as the TypeScript, to the bit: f64 in its order, rounded to f32 where it stores into the
//! Float32Array, Math.min and Math.max as JavaScript's, Math.cos the page's own (jsmath.rs). What is decided once is
//! kept: the names made shape indices when the expressions are sent (a weight whose name is no shape, or a
//! corrective's, is dropped there: shapeWeights drops it at the end, and each name's weight is its own, so nothing
//! else changes), the asked weights made when the face is asked (askedWeights: the same each frame), the looks' degrees
//! for the saccades. A name's weight is held by its shape: absent is +0 (`(out[n] ?? 0) + v` is `0 + v` either way;
//! a mixed weight is never −0 after Math.max(0, …)), and which shapes were given a weight is kept as bits, since only
//! those are written (the age's cap of an absent one would be 0 anyway, unless the cap were NaN). Nothing is
//! allocated in a step.
use crate::jsmath::{cos, max, min, PI};

/// the most shapes a manifest may have (79 in the pack of 21 Nov 2026)
pub const SMAX: usize = 128;
/// expressions.ts TALK_SOUNDS' length
const TALK_N: usize = 17;
/// the idle life's names: eyeBlinkLeft, eyeBlinkRight, breathe, nostrilFlare, then eyeLook{In, Out, Up, Down}{Left},
/// the same {Right}
const IDLE_N: usize = 12;
const BLINK_L: usize = 0;
const BLINK_R: usize = 1;
const BREATHE: usize = 2;
const NOSTRIL: usize = 3;
const LOOK0: usize = 4;
const IN: usize = 0;
const OUT: usize = 1;
const UP: usize = 2;
const DOWN: usize = 3;

/// bits of shapes (SMAX of them)
#[derive(Clone, Copy, Default)]
pub struct Bits(u128);
impl Bits {
    #[inline]
    fn set(&mut self, i: usize) {
        self.0 |= 1u128 << i;
    }
    #[inline]
    fn has(&self, i: usize) -> bool {
        self.0 >> i & 1 != 0
    }
}

/// the expressions (Topology['expressions']) as indices: what every person's face shares
pub struct FaceInfo {
    pub n: usize,
    /// a corrective's pair (at.get(of) ?? −1 each); (−2, −2): not a corrective with a pair
    cor: [(i16, i16); SMAX],
    always: Bits,
    exempt: Bits,
    by_age: Vec<(f64, f64)>,
    /// the presets in Object.keys order, each its (shape, ARKit weight) pairs; the visemes the same
    presets: Vec<Vec<(u8, f64)>>,
    visemes: Vec<Vec<(u8, f64)>>,
    neutral: i32,
    /// TALK_SOUNDS and 'sil' as visemes (−1: not one)
    talk: [i32; TALK_N],
    sil: i32,
    /// the idle life's names as shapes (−1: none)
    idle: [i16; IDLE_N],
    /// the degrees a look shape of the idle's turns at 1 (idleWeights deg), in the idle's look order
    deg: [f64; 8],
    /// the rig's face channels as shapes (−1: none)
    pub chan: Vec<i16>,
}

/// what a person's face asks (Human.faceAsk), its seed and its clip's start
#[derive(Clone, Copy)]
pub struct FaceSlot {
    /// 0 none, 1 cycle, 2 talk, 3 another name
    clip: u8,
    idle: bool,
    intensity: f64,
    strength: f64,
    seed: u32,
    t0: f64,
    dirty: bool,
    made: bool,
    /// the asked weights' shapes (askedWeights' keys that are shapes)
    asked: Bits,
}
impl FaceSlot {
    pub const NEW: FaceSlot = FaceSlot { clip: 0, idle: false, intensity: 1.0, strength: 1.0, seed: 0, t0: 0.0, dirty: true, made: false, asked: Bits(0) };
}

#[inline]
fn clamp01(x: f64) -> f64 {
    max(0.0, min(1.0, x))
}
#[inline]
fn smooth(x: f64) -> f64 {
    let t = max(0.0, min(1.0, x));
    t * t * (3.0 - 2.0 * t)
}
/// lowbias32 (expressions.ts hash32, src/core/hash.ts)
#[inline]
pub fn hash32(mut x: u32) -> u32 {
    x ^= x >> 16;
    x = x.wrapping_mul(0x7feb_352d);
    x ^= x >> 15;
    x = x.wrapping_mul(0x846c_a68b);
    x ^= x >> 16;
    x
}
/// ECMAScript's ToInt32, as bits (an integer below 2^63 by the integer unit: fmod is a software loop in wasm)
#[inline]
fn to_u32(x: f64) -> u32 {
    if !x.is_finite() {
        return 0;
    }
    if x.abs() < 9.2e18 {
        return x as i64 as u32;
    }
    x.trunc().rem_euclid(4_294_967_296.0) as u64 as u32
}
/// `k % m` for an integer `k` (a floor's) and a small whole `m`, as JavaScript's % gives it (the dividend's sign; the
/// zero's sign is lost, which no caller reads): by the integer unit below 2^53
#[inline]
fn rem_int(k: f64, m: i64) -> f64 {
    if k.abs() < 9.0e15 {
        (k as i64 % m) as f64
    } else {
        k % m as f64
    }
}
#[inline]
fn unit(x: u32) -> f64 {
    hash32(x) as f64 / 4_294_967_296.0
}
/// expressions.ts blinkProfile
fn blink_profile(u: f64) -> f64 {
    if u < 0.0 || u > 0.26 {
        return 0.0;
    }
    if u < 0.08 {
        let x = u / 0.08;
        return x * x * (3.0 - 2.0 * x);
    }
    if u < 0.12 {
        return 1.0;
    }
    let x = 1.0 - (u - 0.12) / 0.14;
    x * x * (3.0 - 2.0 * x)
}
const BLINK_SLOT: f64 = 5.0;
/// expressions.ts blinkAt
fn blink_at(t: f64, seed: u32) -> f64 {
    let k = (t / BLINK_SLOT).floor();
    let mut w = 0.0;
    for j in [k - 1.0, k] {
        let at = j * BLINK_SLOT + unit(seed ^ to_u32(j).wrapping_mul(0x9e37_79b9)) * (BLINK_SLOT - 0.5);
        w = max(w, blink_profile(t - at));
    }
    w
}
/// expressions.ts breathRate
fn breath_rate(age: f64) -> f64 {
    if age <= 1.0 {
        return 35.0;
    }
    if age <= 6.0 {
        return 35.0 - ((35.0 - 22.0) * (age - 1.0)) / 5.0;
    }
    if age <= 16.0 {
        return 22.0 - ((22.0 - 14.0) * (age - 6.0)) / 10.0;
    }
    14.0
}
const CYCLE_HOLD: f64 = 1.4;
const CYCLE_EASE: f64 = 0.5;
const TALK_STEP: f64 = 0.11;

/// a frame's weights by shape, and which shapes have one (a Weights object's keys)
pub struct W {
    pub v: [f64; SMAX],
    pub has: Bits,
}
impl W {
    pub const NEW: W = W { v: [0.0; SMAX], has: Bits(0) };
    /// mix's step for one name: added, clamped to 0..1
    #[inline]
    fn mix(&mut self, s: usize, v: f64) {
        self.v[s] = clamp01(self.v[s] + v);
        self.has.set(s);
    }
}

impl FaceInfo {
    /// from the tables rig/wasm.ts makes (RigBatch's constructor):
    /// - `shapes`: 4 a shape: its pair (or −2, −2), always, exempt;
    /// - `by_age`: (age, cap) rows;
    /// - `sets`: the presets' count, each its count and (shape, weight) pairs; then the visemes' the same;
    /// - `names`: neutral's preset, 'sil' and TALK_SOUNDS as visemes, the idle's 12 names as shapes, the idle's 8 look
    ///   names' ids (the first shape of their name; −1 none);
    /// - `looks`: 3 a look: its shape's name id, its yaw and pitch at 1 (degrees)
    pub fn new(shapes: &[f64], by_age: &[f64], sets: &[f64], names: &[f64], looks: &[f64]) -> FaceInfo {
        let n = (shapes.len() / 4).min(SMAX);
        let mut cor = [(-2i16, -2i16); SMAX];
        let (mut always, mut exempt) = (Bits(0), Bits(0));
        for i in 0..n {
            let o = i * 4;
            cor[i] = (shapes[o] as i16, shapes[o + 1] as i16);
            if shapes[o + 2] != 0.0 {
                always.set(i);
            }
            if shapes[o + 3] != 0.0 {
                exempt.set(i);
            }
        }
        let mut k = 0;
        let read = |k: &mut usize| {
            let c = sets[*k] as usize;
            *k += 1;
            let mut out = Vec::with_capacity(c);
            for _ in 0..c {
                let m = sets[*k] as usize;
                *k += 1;
                out.push((0..m).map(|j| (sets[*k + j * 2] as u8, sets[*k + j * 2 + 1])).collect::<Vec<_>>());
                *k += m * 2;
            }
            out
        };
        let presets = read(&mut k);
        let visemes = read(&mut k);
        let mut talk = [-1i32; TALK_N];
        for (i, t) in talk.iter_mut().enumerate() {
            *t = names[2 + i] as i32;
        }
        let mut idle = [-1i16; IDLE_N];
        for (i, x) in idle.iter_mut().enumerate() {
            *x = names[2 + TALK_N + i] as i16;
        }
        // (idleWeights deg: the first look whose shape's name is the name, |yawDeg || pitchDeg|; none: 30)
        let mut deg = [30.0f64; 8];
        for (i, d) in deg.iter_mut().enumerate() {
            let id = names[2 + TALK_N + IDLE_N + i];
            if let Some(l) = looks.chunks_exact(3).find(|l| id >= 0.0 && l[0] == id) {
                let y = l[1];
                *d = (if y == 0.0 || y.is_nan() { l[2] } else { y }).abs();
            }
        }
        FaceInfo {
            n,
            cor,
            always,
            exempt,
            by_age: by_age.chunks_exact(2).map(|r| (r[0], r[1])).collect(),
            presets,
            visemes,
            neutral: names[0] as i32,
            talk,
            sil: names[1] as i32,
            idle,
            deg,
            chan: Vec::new(),
        }
    }

    /// expressions.ts ageCap
    fn age_cap(&self, age: f64) -> f64 {
        let t = &self.by_age;
        if t.is_empty() {
            return 1.0;
        }
        if age <= t[0].0 {
            return t[0].1;
        }
        for i in 1..t.len() {
            if age <= t[i].0 {
                let ((a0, c0), (a1, c1)) = (t[i - 1], t[i]);
                return c0 + ((c1 - c0) * (age - a0)) / (a1 - a0);
            }
        }
        t[t.len() - 1].1
    }

    /// askedWeights (the face asked as weights: none is Neutral unless a viseme or a clip has the mouth), into `w` and
    /// `has`. `preset`: its index, −1 null, −2 a name that is none; `viseme`: its index, −1 null or empty, −2 a name
    /// that is none; `arkit`: (shape, weight) pairs (the names that are shapes)
    #[allow(clippy::too_many_arguments)]
    pub fn asked(&self, w: &mut [f64], has: &mut Bits, preset: i32, intensity: f64, viseme: i32, strength: f64, clip: u8, arkit: &[f64]) {
        let mut x = W::NEW;
        let p = if preset == -1 { if viseme != -1 || clip != 0 { -1 } else { self.neutral } } else { preset };
        if p >= 0 {
            for &(s, v) in &self.presets[p as usize] {
                x.mix(s as usize, v * intensity);
            }
        }
        if viseme >= 0 {
            for &(s, v) in &self.visemes[viseme as usize] {
                x.mix(s as usize, v * strength);
            }
        }
        for a in arkit.chunks_exact(2) {
            x.mix(a[0] as usize, a[1]);
        }
        w[..SMAX].copy_from_slice(&x.v);
        *has = x.has;
    }

    /// lerpW(a, b, t) mixed into `w`: each name of either, (a ?? 0)·(1 − t) + (b ?? 0)·t; `ka`, `kb` the sets' scales
    /// (presetWeights' intensity, visemeWeights' strength)
    fn lerp_mix(w: &mut W, a: &[(u8, f64)], ka: f64, b: &[(u8, f64)], kb: f64, t: f64) {
        let mut bv = [0.0f64; SMAX];
        let (mut bh, mut ah) = (Bits(0), Bits(0));
        for &(s, v) in b {
            bv[s as usize] = v * kb;
            bh.set(s as usize);
        }
        for &(s, v) in a {
            let s = s as usize;
            ah.set(s);
            let vb = if bh.has(s) { bv[s] } else { 0.0 };
            w.mix(s, (v * ka) * (1.0 - t) + vb * t);
        }
        for &(s, _) in b {
            let s = s as usize;
            if !ah.has(s) {
                w.mix(s, 0.0 * (1.0 - t) + bv[s] * t);
            }
        }
    }

    /// cycleWeights mixed in: each preset held, then eased into the next
    fn cycle(&self, w: &mut W, t: f64, intensity: f64) {
        const EMPTY: &[(u8, f64)] = &[];
        let step = CYCLE_HOLD + CYCLE_EASE;
        let k = (t / step).floor();
        let u = t - k * step;
        let at = |i: f64| -> &[(u8, f64)] {
            if self.presets.is_empty() {
                return EMPTY;
            }
            // (names[k % n]: −0 % n is −0, names[−0] is names[0]; a negative index, none)
            let j = rem_int(i, self.presets.len() as i64);
            if j >= 0.0 && j.is_finite() { &self.presets[j as usize] } else { EMPTY }
        };
        let (a, b) = (at(k), at(k + 1.0));
        let x = smooth((u - CYCLE_HOLD) / CYCLE_EASE);
        FaceInfo::lerp_mix(w, a, intensity, b, intensity, x);
    }

    /// talkAt: the viseme at step k (−1 none)
    fn talk_at(&self, k: f64, seed: u32) -> i32 {
        let h = hash32(seed ^ to_u32(k + 1.0).wrapping_mul(0x27d4_eb2d));
        if h % 23 == 0 || rem_int(k, 29) > 25.0 {
            return self.sil;
        }
        self.talk[((h >> 8) % TALK_N as u32) as usize]
    }
    /// talkWeights mixed in: a seeded run of visemes, eased into the next
    fn talk(&self, w: &mut W, t: f64, seed: u32, strength: f64) {
        const EMPTY: &[(u8, f64)] = &[];
        let k = (t / TALK_STEP).floor();
        let u = (t - k * TALK_STEP) / TALK_STEP;
        let set = |v: i32| -> &[(u8, f64)] { if v >= 0 { &self.visemes[v as usize] } else { EMPTY } };
        let (a, b) = (set(self.talk_at(k, seed)), set(self.talk_at(k + 1.0, seed)));
        FaceInfo::lerp_mix(w, a, strength, b, strength, smooth((u - 0.4) / 0.6));
    }

    /// idleWeights mixed in: the blink, a micro-saccade, the breath
    fn idle(&self, w: &mut W, t: f64, seed: u32, age: f64) {
        let mut put = |name: usize, v: f64| {
            let s = self.idle[name];
            if s >= 0 {
                w.mix(s as usize, v);
            }
        };
        let b = blink_at(t, seed);
        put(BLINK_L, b);
        put(BLINK_R, b);
        let k = t.floor();
        let h = hash32(seed ^ to_u32(k + 7919.0).wrapping_mul(0x85eb_ca6b));
        let yaw = ((h & 0xffff) as f64 / 65535.0 - 0.5) * 3.0;
        let pitch = (((h >> 16) & 0xffff) as f64 / 65535.0 - 0.5) * 2.0;
        for side in 0..2 {
            // (yaw > 0 is toward the person's left: the left eye looks out, the right eye in)
            let toward = if yaw > 0.0 { if side == 0 { OUT } else { IN } } else if side == 0 { IN } else { OUT };
            let l = side * 4 + toward;
            put(LOOK0 + l, yaw.abs() / self.deg[l]);
            let vert = side * 4 + if pitch > 0.0 { UP } else { DOWN };
            put(LOOK0 + vert, pitch.abs() / self.deg[vert]);
        }
        let phase = (t * breath_rate(age)) / 60.0;
        let br = 0.5 - 0.5 * cos(2.0 * PI * phase);
        put(BREATHE, br);
        put(NOSTRIL, 0.3 * br);
    }

    /// Human.faceTick for one face: `asked` its asked weights (askedWeights), `rig` the rig's face ((channel, weight)
    /// pairs, the step's), `t` the person's time, `age` its years; the shader's weights into `out` (shapeWeights)
    pub fn weights(&self, f: &FaceSlot, asked: &[f64], rig: &[f64], t: f64, age: f64, out: &mut [f32]) {
        let mut w = W { v: [0.0; SMAX], has: f.asked };
        w.v.copy_from_slice(&asked[..SMAX]);
        let tc = t - f.t0;
        if f.clip == 1 {
            self.cycle(&mut w, tc, f.intensity);
        } else if f.clip == 2 {
            self.talk(&mut w, tc, f.seed, f.strength);
        }
        if f.idle {
            self.idle(&mut w, t, f.seed, age);
        }
        for c in rig.chunks_exact(2) {
            let s = self.chan.get(c[0] as usize).copied().unwrap_or(-1);
            if s >= 0 {
                w.mix(s as usize, c[1]);
            }
        }
        // shapeWeights: the asked capped for the age (the exempt at 1), the correctives at their pair's product, the
        // always-on at 1
        let n = self.n;
        let out = &mut out[..n];
        let cap = self.age_cap(age);
        out.fill(0.0);
        for (i, o) in out.iter_mut().enumerate() {
            if w.has.has(i) {
                *o = max(0.0, min(if self.exempt.has(i) { 1.0 } else { cap }, w.v[i])) as f32;
            }
        }
        for i in 0..n {
            let (a, b) = self.cor[i];
            if a != -2 {
                let at = |j: i16| if j >= 0 && (j as usize) < n { out[j as usize] as f64 } else { f64::NAN };
                let x = at(a) * at(b);
                out[i] = if x == 0.0 || x.is_nan() { 0.0 } else { x as f32 };
            }
            if self.always.has(i) {
                out[i] = 1.0;
            }
        }
    }
}

/// Human.faceTick's skip: nothing moves (no idle life, no clip, no rig face) and nothing was asked since the last
/// weights made
#[inline]
pub fn still(f: &FaceSlot, rig_n: usize) -> bool {
    !(f.idle || f.clip != 0 || rig_n > 0) && !f.dirty && f.made
}

/// a face asked (Human.setFace): its fields kept, the asked weights made now
#[allow(clippy::too_many_arguments)]
pub fn ask(info: &FaceInfo, f: &mut FaceSlot, asked: &mut [f64], preset: i32, intensity: f64, viseme: i32, strength: f64, clip: u8, idle: bool, seed: u32, t0: f64, arkit: &[f64]) {
    let mut has = Bits(0);
    info.asked(asked, &mut has, preset, intensity, viseme, strength, clip, arkit);
    f.asked = has;
    f.clip = clip;
    f.idle = idle;
    f.intensity = intensity;
    f.strength = strength;
    f.seed = seed;
    f.t0 = t0;
    f.dirty = true;
}
/// the weights made (faceTick's: made, nothing asked since)
#[inline]
pub fn done(f: &mut FaceSlot) {
    f.dirty = false;
    f.made = true;
}
