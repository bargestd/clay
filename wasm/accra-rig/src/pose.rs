//! A pose as Clay keeps it (src/editor/rig/skeleton.ts PoseData: the controls' values, each bone's own turn in
//! degrees, the hips' move) and what makes it matrices: the controls' turns (src/npc/pose.ts applyControls), each
//! bone's whole turn (skeleton.ts poseTurns), Clay's posePerson on 18 bones (skeleton.ts poseMatrices) and on 48 with
//! the fingers (ik.ts streetMatrices), a frame as a pose (skeleton.ts poseOf, tidyPose) and a bone turned in the world
//! (skeleton.ts setBoneWorld). The pose's two maps keep JavaScript's key order (a control's turns are added in it).
use crate::jsmath::{atan2, asin, max, min, round, PI};
use crate::m3::*;

pub const NB: usize = 18;
pub const NF: usize = 30;
pub const NALL: usize = NB + NF;
/// the most controls (src/npc/pose.ts CONTROLS: 56)
pub const NC: usize = 64;
pub const PARENT: [i32; NB] = [-1, 0, 1, 2, 3, 2, 5, 6, 2, 8, 9, 0, 11, 12, 0, 14, 15, 10];
pub const HIPS: usize = 0;
pub const CHEST: usize = 2;
pub const HEAD: usize = 4;
pub const HAND_L: usize = 7;
pub const HAND_R: usize = 10;
pub const FOOT_L: usize = 13;
pub const FOOT_R: usize = 16;
pub const PROP: usize = 17;

/// a pose: `t` each bone's own turn (degrees; a bone not in the map reads as 0, which is how every reader takes an
/// absent one), `v` the controls' values by control id, both in insertion order, `at` the hips' move
#[derive(Clone, Copy)]
pub struct Pose {
    pub t: [V3; NB],
    pub t_has: u32,
    pub t_order: [u8; NB],
    pub t_n: u8,
    pub v_key: [u8; NC],
    pub v_val: [f64; NC],
    pub v_n: u8,
    pub at: V3,
}
impl Pose {
    pub const REST: Pose = Pose { t: [[0.0; 3]; NB], t_has: 0, t_order: [0; NB], t_n: 0, v_key: [0; NC], v_val: [0.0; NC], v_n: 0, at: [0.0; 3] };
    #[inline]
    pub fn t_set(&mut self, b: usize, x: V3) {
        self.t[b] = x;
        if self.t_has & (1 << b) == 0 {
            self.t_has |= 1 << b;
            self.t_order[self.t_n as usize] = b as u8;
            self.t_n += 1;
        }
    }
    #[inline]
    pub fn v_get(&self, k: usize) -> Option<f64> {
        for i in 0..self.v_n as usize {
            if self.v_key[i] as usize == k {
                return Some(self.v_val[i]);
            }
        }
        None
    }
    #[inline]
    pub fn v_set(&mut self, k: usize, x: f64) {
        for i in 0..self.v_n as usize {
            if self.v_key[i] as usize == k {
                self.v_val[i] = x;
                return;
            }
        }
        let n = self.v_n as usize;
        if n < NC {
            self.v_key[n] = k as u8;
            self.v_val[n] = x;
            self.v_n += 1;
        }
    }
}

// ---- the controls (src/npc/pose.ts CONTROLS, sent by the wrapper as data)

pub const TURN: u8 = 0;
pub const CURL: u8 = 1;
pub const SPREAD: u8 = 2;

/// one bone's axis a turn control moves: `fac` is the side's way (−1 a mirrored right about Y or Z)
#[derive(Clone, Copy)]
pub struct Effect {
    pub bone: u8,
    pub axis: u8,
    pub sign: f64,
    pub fac: f64,
}
pub struct Control {
    /// TURN, CURL, SPREAD, or another (a size, a height, a length: not a pose's, skipped as turnOnly skips them)
    pub kind: u8,
    pub def: f64,
    /// a turn's effects in applyControls' order
    pub effects: Vec<Effect>,
    /// the bones a turn's effects touch (a mask)
    pub bones: u32,
    /// a curl's or spread's sides (0 left, 1 right)
    pub sides: Vec<u8>,
    pub fingers: Vec<u8>,
    pub per: [f64; 3],
}
pub struct Controls {
    pub list: Vec<Control>,
}

impl Controls {
    /// from the wrapper's flat table: per control kind, def, both, key ends in R, side (0 none, 1 L, 2 R), joints
    /// (count, then bone, its mirror, the bone's name ends in L, axis, sign), fingers (count, then each), per (3)
    pub fn read(d: &[f64]) -> Controls {
        let mut list = Vec::new();
        let mut i = 1;
        let n = d[0] as usize;
        for _ in 0..n {
            let kind = d[i] as u8;
            let def = d[i + 1];
            let both = d[i + 2] != 0.0;
            let key_r = d[i + 3] != 0.0;
            let side = d[i + 4] as u8;
            let nj = d[i + 5] as usize;
            i += 6;
            let joints: Vec<(u8, u8, bool, u8, f64)> = (0..nj).map(|j| {
                let o = i + j * 5;
                (d[o] as u8, d[o + 1] as u8, d[o + 2] != 0.0, d[o + 3] as u8, d[o + 4])
            }).collect();
            i += nj * 5;
            let nf = d[i] as usize;
            let fingers: Vec<u8> = (0..nf).map(|f| d[i + 1 + f] as u8).collect();
            i += 1 + nf;
            let per = [d[i], d[i + 1], d[i + 2]];
            i += 3;
            // applyControls: a sided control's right (its key ends in R, its joints named by the left), both sides of
            // a `both` control, else the bone itself
            let right = !both && key_r && joints.iter().any(|j| j.2);
            let mut effects = Vec::new();
            let mut bones = 0u32;
            if kind == TURN {
                for &(b, mb, ends_l, axis, sign) in &joints {
                    let sides: &[(u8, f64)] = if right { &[(mb, -1.0)] } else if both && ends_l { &[(b, 1.0), (mb, -1.0)] } else { &[(b, 1.0)] };
                    for &(bone, sd) in sides {
                        effects.push(Effect { bone, axis, sign, fac: if axis == 0 { 1.0 } else { sd } });
                        bones |= 1 << bone;
                    }
                }
            }
            let sides = match side { 2 => vec![1u8], 1 => vec![0u8], _ => vec![0u8, 1u8] };
            list.push(Control { kind, def, effects, bones, sides, fingers, per });
        }
        Controls { list }
    }

    /// applyControls(turnOnly(v)) over `turns`, the fingers' too when asked
    pub fn apply(&self, p: &Pose, turns: &mut [V3; NB], mut fingers: Option<&mut Fingers>) {
        for i in 0..p.v_n as usize {
            let c = &self.list[p.v_key[i] as usize];
            let v = p.v_val[i];
            if c.kind > SPREAD || !v.is_finite() {
                continue;
            }
            if c.kind == TURN {
                for e in &c.effects {
                    let x = rad(v - c.def) * e.sign;
                    turns[e.bone as usize][e.axis as usize] += x * e.fac;
                }
            } else if let Some(f) = fingers.as_deref_mut() {
                for &side in &c.sides {
                    let side = side as usize;
                    if c.kind == SPREAD {
                        for k in 1..5 {
                            f.spread[side * 5 + k] += rad(v - c.def) * (2 - k as i32) as f64 * 0.5;
                        }
                        continue;
                    }
                    for &fi in &c.fingers {
                        for j in 0..3 {
                            f.curl[side * 15 + fi as usize * 3 + j] += rad(v - c.def) * c.per[j];
                        }
                    }
                }
            }
        }
    }
    /// one bone's part of `apply`: its turn from `t0` with the controls added in their order
    #[inline]
    pub fn apply_bone(&self, p: &Pose, b: usize, mut t: V3) -> V3 {
        for i in 0..p.v_n as usize {
            let c = &self.list[p.v_key[i] as usize];
            if c.kind != TURN || c.bones & (1 << b) == 0 {
                continue;
            }
            let v = p.v_val[i];
            if !v.is_finite() {
                continue;
            }
            for e in &c.effects {
                if e.bone as usize == b {
                    let x = rad(v - c.def) * e.sign;
                    t[e.axis as usize] += x * e.fac;
                }
            }
        }
        t
    }
    /// poseTurns(p)[b]: the bone's own turn (radians) with its controls'
    #[inline]
    pub fn bone_turn(&self, p: &Pose, b: usize) -> V3 {
        let t = p.t[b];
        self.apply_bone(p, b, [rad(t[0]), rad(t[1]), rad(t[2])])
    }
    /// controlTurns(p.v).turns[b]
    #[inline]
    pub fn control_turn(&self, p: &Pose, b: usize) -> V3 {
        self.apply_bone(p, b, [0.0, 0.0, 0.0])
    }
    /// poseTurns(p)
    pub fn pose_turns(&self, p: &Pose, turns: &mut [V3; NB]) {
        for b in 0..NB {
            let t = p.t[b];
            turns[b] = [rad(t[0]), rad(t[1]), rad(t[2])];
        }
        self.apply(p, turns, None);
    }
    /// poseFingers(p): controlTurns(p.v).fingers
    pub fn pose_fingers(&self, p: &Pose, f: &mut Fingers) {
        *f = Fingers::NONE;
        let mut turns = [[0.0; 3]; NB];
        self.apply(p, &mut turns, Some(f));
    }
}

/// how far each finger bone curls and each finger spreads (pose.ts FingerTurns)
#[derive(Clone, Copy, PartialEq)]
pub struct Fingers {
    pub curl: [f64; NF],
    pub spread: [f64; 10],
}
impl Fingers {
    pub const NONE: Fingers = Fingers { curl: [0.0; NF], spread: [0.0; 10] };
    fn same_bits(&self, o: &Fingers) -> bool {
        self.curl.iter().zip(o.curl.iter()).all(|(a, b)| a.to_bits() == b.to_bits())
            && self.spread.iter().zip(o.spread.iter()).all(|(a, b)| a.to_bits() == b.to_bits())
    }
}

/// a bone's turn from its angles (pose.ts turnOf: X alone when Y and Z are 0)
#[inline]
pub fn turn_of(t: &V3) -> M3 {
    if t[1] == 0.0 && t[2] == 0.0 {
        rx(t[0])
    } else {
        mul(&rz(t[2]), &mul(&ry(t[1]), &rx(t[0])))
    }
}

/// a turn as its angles about X, Y, Z (skeleton.ts eulerOf)
#[inline]
pub fn euler_of(m: &M3) -> V3 {
    let sy = -m[6];
    if sy.abs() > 0.99999 {
        return [0.0, asin(max(-1.0, min(1.0, sy))), atan2(-m[1], m[4])];
    }
    [atan2(m[7], m[8]), asin(sy), atan2(m[3], m[0])]
}

/// bone `b`'s turn in matrices `m` (skeleton.ts rotOf)
#[inline]
pub fn rot_of(m: &[f32], b: usize) -> M3 {
    let o = b * 12;
    [m[o] as f64, m[o + 1] as f64, m[o + 2] as f64, m[o + 4] as f64, m[o + 5] as f64, m[o + 6] as f64, m[o + 8] as f64, m[o + 9] as f64, m[o + 10] as f64]
}
/// where `m` puts bone `b`'s rest point `p` (skeleton.ts moved)
#[inline]
pub fn moved(m: &[f32], b: usize, p: &V3) -> V3 {
    let o = b * 12;
    let f = |i: usize| m[o + i] as f64;
    [
        f(0) * p[0] + f(1) * p[1] + f(2) * p[2] + f(3),
        f(4) * p[0] + f(5) * p[1] + f(6) * p[2] + f(7),
        f(8) * p[0] + f(9) * p[1] + f(10) * p[2] + f(11),
    ]
}

/// each finger bone's axes (pose.ts fingerAxes)
#[derive(Clone, Copy)]
pub struct FingerAxes {
    pub curl: [V3; NF],
    pub spread: [V3; 10],
}
pub fn finger_axes(f: &[V3]) -> FingerAxes {
    let mut out = FingerAxes { curl: [[0.0; 3]; NF], spread: [[0.0; 3]; 10] };
    let (mut nc, mut ns) = (0, 0);
    for side in 0..2 {
        let j = |finger: usize, joint: usize| f[side * 15 + finger * 3 + joint];
        let across = sub(&j(1, 0), &j(4, 0));
        let along = sub(&j(2, 1), &j(2, 0));
        let mut n = unit(&cross(&across, &along));
        if side == 0 {
            n = sc(&n, -1.0);
        }
        for finger in 0..5 {
            for joint in 0..3 {
                let d = if joint < 2 { sub(&j(finger, joint + 1), &j(finger, joint)) } else { sub(&j(finger, 2), &j(finger, 1)) };
                let c = cross(&d, &n);
                out.curl[nc] = if len(&c) > 1e-9 { unit(&c) } else { [0.0, 0.0, 1.0] };
                nc += 1;
                if joint == 0 {
                    let sp = cross(&d, &across);
                    out.spread[ns] = if len(&sp) > 1e-9 { unit(&sp) } else { [1.0, 0.0, 0.0] };
                    ns += 1;
                }
            }
        }
    }
    out
}
/// each finger bone's turn about its joint (pose.ts fingerLocals)
pub fn finger_locals(axes: &FingerAxes, t: &Fingers, out: &mut [M3; NF]) {
    for k in 0..NF {
        let side = k / 15;
        let finger = (k % 15) / 3;
        let joint = k % 3;
        let c = axis_turn(&axes.curl[k], t.curl[k]);
        let sp = if joint == 0 { t.spread[side * 5 + finger] } else { 0.0 };
        out[k] = if sp != 0.0 { mul(&axis_turn(&axes.spread[side * 5 + finger], sp), &c) } else { c };
    }
}
#[inline]
fn finger_parent(k: usize) -> usize {
    if k % 3 == 0 {
        if k < 15 { HAND_L } else { HAND_R }
    } else {
        NB + k - 1
    }
}

/// a skeleton's rest joints as posePerson takes them at size 1: `h0` as given, `h` about the hips (hip + (j − hip)·1,
/// which is not always j to the bit)
#[derive(Clone)]
pub struct Body {
    pub nb: usize,
    pub h0: [V3; NALL],
    pub h: [V3; NALL],
    pub axes: Option<FingerAxes>,
}
impl Body {
    pub fn new(rest: &[f64]) -> Body {
        let nb = if rest.len() >= NALL * 3 { NALL } else { NB };
        let mut h0 = [[0.0; 3]; NALL];
        for b in 0..nb {
            h0[b] = [rest[b * 3], rest[b * 3 + 1], rest[b * 3 + 2]];
        }
        let hip = h0[HIPS];
        let s: V3 = [1.0, 1.0 * 1.0, 1.0];
        let mut h = [[0.0; 3]; NALL];
        for b in 0..nb {
            let j = h0[b];
            h[b] = add(&hip, &[(j[0] - hip[0]) * s[0], (j[1] - hip[1]) * s[1], (j[2] - hip[2]) * s[2]]);
        }
        let axes = if nb > NB { Some(finger_axes(&h[NB..NALL])) } else { None };
        Body { nb, h0, h, axes }
    }
}

/// the bones' turns (turnOf) kept by their angles' bits: a pose solved bone by bone turns one or two at a time, and
/// the same angles make the same turn
pub struct TurnCache {
    key: [[u64; 3]; NB * 2],
    val: [M3; NB * 2],
    next: [u8; NB],
}
impl TurnCache {
    pub fn new() -> TurnCache {
        // (a NaN key matches nothing a turn has)
        TurnCache { key: [[u64::MAX; 3]; NB * 2], val: [EYE; NB * 2], next: [0; NB] }
    }
    #[inline]
    pub fn get(&mut self, b: usize, t: &V3) -> M3 {
        let k = [t[0].to_bits(), t[1].to_bits(), t[2].to_bits()];
        for s in 0..2 {
            if self.key[b * 2 + s] == k {
                return self.val[b * 2 + s];
            }
        }
        let m = turn_of(t);
        let s = self.next[b] as usize;
        self.key[b * 2 + s] = k;
        self.val[b * 2 + s] = m;
        self.next[b] = (s as u8 + 1) & 1;
        m
    }
}

/// posePerson's 18 bones' whole turns and joints (no size, lengths or reach): W, P, and the origin (the hips' joint)
fn chain(body: &Body, turns: &[V3; NB], cache: &mut TurnCache, w: &mut [M3; NALL], p: &mut [V3; NALL]) -> V3 {
    let h = &body.h;
    for b in 0..PROP {
        let l = cache.get(b, &turns[b]);
        let q = PARENT[b];
        if q < 0 {
            w[b] = l;
            p[b] = h[b];
        } else {
            let q = q as usize;
            w[b] = mul(&w[q], &l);
            p[b] = add(&p[q], &app(&w[q], &sub(&h[b], &h[q])));
        }
    }
    // (the prop's own turn and joint are made, then the right hand's taken: what it made is never read)
    w[PROP] = w[HAND_R];
    p[PROP] = p[HAND_R];
    p[HIPS]
}
/// mul(w, I) to the bit without its 27 products: each entry ((0 + w·1) + w'·0) + w''·0 is the entry itself, or +0 for
/// a zero (0 + −0 is +0), when every entry is finite (an infinite or NaN one makes NaNs: then the product itself)
#[inline]
fn times_eye(w: &M3) -> M3 {
    if !w.iter().all(|x| x.is_finite()) {
        return mul(w, &EYE);
    }
    let mut o = *w;
    for x in o.iter_mut() {
        if *x == 0.0 {
            *x = 0.0;
        }
    }
    o
}
/// posePerson's matrices for bones 0..nb: (W · S)(x − h0) + P − origin, S the identity at size 1, into f32
fn write_matrices(body: &Body, nb: usize, w: &[M3; NALL], p: &[V3; NALL], origin: &V3, out: &mut [f32]) {
    for b in 0..nb {
        let m = times_eye(&w[b]);
        let t = sub(&sub(&p[b], &app(&m, &body.h0[b])), origin);
        for r in 0..3 {
            let o = b * 12 + r * 4;
            out[o] = m[r * 3] as f32;
            out[o + 1] = m[r * 3 + 1] as f32;
            out[o + 2] = m[r * 3 + 2] as f32;
            out[o + 3] = t[r] as f32;
        }
    }
}

/// skeleton.ts poseMatrices: the pose's 18 matrices on `body`, the hips back where they stand at rest and moved
pub fn pose_matrices(ctl: &Controls, body: &Body, p: &Pose, cache: &mut TurnCache, out: &mut [f32; NB * 12]) {
    let mut turns = [[0.0; 3]; NB];
    ctl.pose_turns(p, &mut turns);
    let mut w = [EYE; NALL];
    let mut pp = [[0.0; 3]; NALL];
    let origin = chain(body, &turns, cache, &mut w, &mut pp);
    write_matrices(body, NB, &w, &pp, &origin, out);
    let h = body.h0[HIPS];
    for b in 0..NB {
        for r in 0..3 {
            let o = b * 12 + r * 4 + 3;
            out[o] = (out[o] as f64 + (h[r] + p.at[r])) as f32;
        }
    }
}

/// the fingers' turns kept for the last fingers asked (a street person's are the same frame after frame)
pub struct FingerCache {
    pub key: Option<Fingers>,
    pub val: [M3; NF],
}
impl FingerCache {
    pub fn new() -> FingerCache {
        FingerCache { key: None, val: [EYE; NF] }
    }
}

/// ik.ts streetMatrices: the pose on the body's 48 joints with the pose's fingers, the hips where the pose puts them
pub fn street_matrices(ctl: &Controls, body: &Body, p: &Pose, cache: &mut TurnCache, fc: &mut FingerCache, out: &mut [f32]) {
    let mut turns = [[0.0; 3]; NB];
    ctl.pose_turns(p, &mut turns);
    let mut f = Fingers::NONE;
    ctl.pose_fingers(p, &mut f);
    let mut w = [EYE; NALL];
    let mut pp = [[0.0; 3]; NALL];
    let origin = chain(body, &turns, cache, &mut w, &mut pp);
    let nb = body.nb;
    if nb > NB {
        let axes = body.axes.as_ref().unwrap();
        let hit = matches!(&fc.key, Some(k) if k.same_bits(&f));
        if !hit {
            finger_locals(axes, &f, &mut fc.val);
            fc.key = Some(f);
        }
        let h = &body.h;
        for k in 0..NF {
            let b = NB + k;
            let q = finger_parent(k);
            w[b] = mul(&w[q], &fc.val[k]);
            pp[b] = add(&pp[q], &app(&w[q], &sub(&h[b], &h[q])));
        }
    }
    write_matrices(body, nb, &w, &pp, &origin, out);
    let h = body.h0[HIPS];
    for b in 0..nb.min(48) {
        for r in 0..3 {
            let o = b * 12 + r * 4 + 3;
            out[o] = (out[o] as f64 + (h[r] + p.at[r])) as f32;
        }
    }
}

/// skeleton.ts setBoneWorld: bone `b` turned as `wt` in the body's space, the bones above it as `m` has them; its own
/// turn becomes what is left over its controls'
pub fn set_bone_world(ctl: &Controls, p: &mut Pose, m: &[f32], b: usize, wt: &M3) {
    let q = PARENT[b];
    let l = if q < 0 { *wt } else { mul(&tr(&rot_of(m, q as usize)), wt) };
    let was = ctl.bone_turn(p, b);
    let e = euler_of(&l);
    let c = ctl.control_turn(p, b);
    let near_to = |a: f64, near: f64| a + round((near - a) / (2.0 * PI)) * 2.0 * PI;
    let t = [deg(near_to(e[0], was[0]) - c[0]), deg(near_to(e[1], was[1]) - c[1]), deg(near_to(e[2], was[2]) - c[2])];
    p.t_set(b, t);
}

/// skeleton.ts poseOf then tidyPose: a frame's matrices as every bone's own turn (to a hundredth of a degree), the
/// hips' move (to a tenth of a millimetre)
pub fn pose_of(m: &[f32], rest: &[V3]) -> Pose {
    let mut out = Pose::REST;
    let r = |x: f64, k: f64| round(x * k) / k;
    for b in 0..PROP {
        let q = PARENT[b];
        let l = if q < 0 { rot_of(m, b) } else { mul(&tr(&rot_of(m, q as usize)), &rot_of(m, b)) };
        let e = euler_of(&l);
        let t = [r(deg(e[0]), 100.0), r(deg(e[1]), 100.0), r(deg(e[2]), 100.0)];
        if t[0] != 0.0 || t[1] != 0.0 || t[2] != 0.0 {
            out.t_set(b, t);
        }
    }
    let at = sub(&moved(m, HIPS, &rest[HIPS]), &rest[HIPS]);
    out.at = [r(at[0], 1e4), r(at[1], 1e4), r(at[2], 1e4)];
    out
}
