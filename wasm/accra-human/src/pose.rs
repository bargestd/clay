//! The full rig posed (ADR-0003's editor and close levels): MakeHuman's 163 bones driven by the street's 18 turns, so
//! the editor's character plays the very clips the street does, with twist bones and pose-space correctives.
//!
//! - **The input** is a street pose: 18 bones' 3 × 4 matrices from the street rest to the pose (a clip's frame moved
//!   onto the body's own joints, Clay's ownMatrices), of which the turns and the hips' matrix are read.
//! - **Distribution.** Each full bone takes a turn made from its street bone's: the spine's and the chest's bends are
//!   split over two bones each and the neck's over three; the clavicle and the shoulder take 15 % and 35 % of the upper
//!   arm's swing (a shrug as the arm rises); the **twist bones** take half a twist: upperarm01 and upperleg01 half their
//!   own bone's twist, lowerarm02 and lowerleg02 half the hand's and the foot's, so a twist is spread along the limb
//!   instead of wringing one joint. Joints follow their parents' turns from the street rest (forward kinematics).
//! - **Skinning** is linear blending of the full rig's weights, cut to the editor's 8 influences (ADR-0013: a vertex's
//!   heaviest 8, scaled back to one; the rig has up to 9, mean 3). PROMPT §5.1 asks 8 only around the face and
//!   shoulders, 4 elsewhere, if measurably needed: cut to 4 moves the upper chest and neck up to 30 mm, the shoulder
//!   27 mm and the hips 13 mm over the range-of-motion poses (examples/influences.rs); cut to 8, 0.46 mm at worst.
//! - **Correctives.** Readers take each street bone's turn from its parent apart into swing and twist and project the
//!   swing onto key axes (shoulder forward, side and back; elbow; wrist flex and extend; hip forward, side and back,
//!   the last the glute's; knee; neck four ways). At each key angle the body is posed both by linear blending and by
//!   dual-quaternion blending (which keeps volume at a bend); their difference, carried back to the rest, is that
//!   key's corrective shape. A pose adds the shapes by piecewise-linear weights of the readers before skinning, so
//!   at a key pose linear blending gives dual quaternions' shape, and the street's program never changes.
//!   The shapes are made per body (they depend on its shape), when the editor bakes.
//! - **Fingers and extra turns** (Phase 9, ADR-0013). A pose may carry the street's 30 finger bones too (48 matrices,
//!   Clay's posePerson with its finger controls): each full finger bone then follows its street finger bone, else its
//!   hand. And any full bone may take an **extra turn** of its own (a quaternion in the rest's axes: a metacarpal's
//!   cup, a toe, a twist bone's share), laid on after its rule's: a bone's whole turn is its parent's, its rule's turn
//!   from its parent's rule's, then its extra, so an extra carries down its chain as a finger's curl does.

use crate::rig::{Rig, StreetRest, INFLUENCES, STREET, STREET_ALL};

// the skinning loops in wasm SIMD (pose_simd.rs; Adam at scale, plan item 4)
#[cfg(all(target_arch = "wasm32", target_feature = "simd128"))]
#[path = "pose_simd.rs"]
mod pose_simd;

// the correctives' keys for the WebGPU kernel's bench only (pose_keys.rs; Adam at scale, plan item 5; not landed)
#[cfg(feature = "gpukernel")]
#[path = "pose_keys.rs"]
mod pose_keys;

pub type Quat = [f32; 4]; // x, y, z, w
pub type M3 = [f32; 9]; // by rows

const I3: M3 = [1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0];
const QI: Quat = [0.0, 0.0, 0.0, 1.0];
/// the share of the dual-quaternion difference a shoulder's or hip's corrective keeps
pub const BALL: f32 = 0.5;
/// the editor's influences per vertex (ADR-0013)
pub const EDITOR_INFLUENCES: usize = 8;

/// the full rig's weights cut to `EDITOR_INFLUENCES` per vertex (each vertex's heaviest, scaled back to a sum of one)
#[derive(Clone, Debug, Default)]
pub struct Influences {
    pub offsets: Vec<u32>,
    pub bone: Vec<u8>,
    pub w: Vec<f32>,
}

impl Influences {
    pub fn cut(rig: &Rig, most: usize) -> Influences {
        let mut out = Influences { offsets: vec![0], ..Default::default() };
        for v in 0..rig.offsets.len() - 1 {
            let mut ks: Vec<usize> = (rig.offsets[v] as usize..rig.offsets[v + 1] as usize).collect();
            // heaviest first; equal weights in the file's order (a stable sort), so the cut is the same every time
            ks.sort_by_key(|&k| std::cmp::Reverse(rig.full_w[k]));
            ks.truncate(most);
            let sum: f32 = ks.iter().map(|&k| rig.full_w[k] as f32).sum();
            for &k in &ks {
                out.bone.push(rig.full_bone[k]);
                out.w.push(rig.full_w[k] as f32 / sum);
            }
            out.offsets.push(out.bone.len() as u32);
        }
        out
    }
}

fn add(a: [f32; 3], b: [f32; 3]) -> [f32; 3] {
    [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
}
fn sub(a: [f32; 3], b: [f32; 3]) -> [f32; 3] {
    [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}
fn dot(a: [f32; 3], b: [f32; 3]) -> f32 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
fn scale(a: [f32; 3], s: f32) -> [f32; 3] {
    [a[0] * s, a[1] * s, a[2] * s]
}
fn unit(a: [f32; 3]) -> [f32; 3] {
    let l = dot(a, a).sqrt();
    if l > 0.0 {
        scale(a, 1.0 / l)
    } else {
        a
    }
}
pub fn app(m: &M3, v: [f32; 3]) -> [f32; 3] {
    [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]]
}
fn tr(m: &M3) -> M3 {
    [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]]
}

pub fn qmul(a: Quat, b: Quat) -> Quat {
    [
        a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
        a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
        a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
        a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
    ]
}
fn qconj(q: Quat) -> Quat {
    [-q[0], -q[1], -q[2], q[3]]
}
fn qnorm(q: Quat) -> Quat {
    let l = (q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3]).sqrt();
    [q[0] / l, q[1] / l, q[2] / l, q[3] / l]
}
/// a turn of `angle` radians about the unit `axis`
pub fn qaxis(axis: [f32; 3], angle: f32) -> Quat {
    let (s, c) = (0.5 * angle).sin_cos();
    [axis[0] * s, axis[1] * s, axis[2] * s, c]
}
pub fn qmat(q: Quat) -> M3 {
    let [x, y, z, w] = q;
    [
        1.0 - 2.0 * (y * y + z * z),
        2.0 * (x * y - z * w),
        2.0 * (x * z + y * w),
        2.0 * (x * y + z * w),
        1.0 - 2.0 * (x * x + z * z),
        2.0 * (y * z - x * w),
        2.0 * (x * z - y * w),
        2.0 * (y * z + x * w),
        1.0 - 2.0 * (x * x + y * y),
    ]
}
/// the rotation of a 3 × 3 matrix (Shepperd), shortest (w ≥ 0)
pub fn matq(m: &M3) -> Quat {
    let t = m[0] + m[4] + m[8];
    let q = if t > 0.0 {
        let s = (t + 1.0).sqrt() * 2.0;
        [(m[7] - m[5]) / s, (m[2] - m[6]) / s, (m[3] - m[1]) / s, 0.25 * s]
    } else if m[0] > m[4] && m[0] > m[8] {
        let s = (1.0 + m[0] - m[4] - m[8]).sqrt() * 2.0;
        [0.25 * s, (m[1] + m[3]) / s, (m[2] + m[6]) / s, (m[7] - m[5]) / s]
    } else if m[4] > m[8] {
        let s = (1.0 + m[4] - m[0] - m[8]).sqrt() * 2.0;
        [(m[1] + m[3]) / s, 0.25 * s, (m[5] + m[7]) / s, (m[2] - m[6]) / s]
    } else {
        let s = (1.0 + m[8] - m[0] - m[4]).sqrt() * 2.0;
        [(m[2] + m[6]) / s, (m[5] + m[7]) / s, 0.25 * s, (m[3] - m[1]) / s]
    };
    let q = qnorm(q);
    if q[3] < 0.0 {
        [-q[0], -q[1], -q[2], -q[3]]
    } else {
        q
    }
}
/// q to the power f (a fraction of its turn about the same axis)
pub fn qpow(q: Quat, f: f32) -> Quat {
    let q = if q[3] < 0.0 { [-q[0], -q[1], -q[2], -q[3]] } else { q };
    let v = [q[0], q[1], q[2]];
    let s = dot(v, v).sqrt();
    if s < 1e-9 {
        return QI;
    }
    let angle = 2.0 * s.atan2(q[3]);
    qaxis(scale(v, 1.0 / s), angle * f)
}
/// q = swing · twist, the twist about the unit `axis`
pub fn swing_twist(q: Quat, axis: [f32; 3]) -> (Quat, Quat) {
    let p = scale(axis, dot([q[0], q[1], q[2]], axis));
    let t = [p[0], p[1], p[2], q[3]];
    let l = (t[0] * t[0] + t[1] * t[1] + t[2] * t[2] + t[3] * t[3]).sqrt();
    let twist = if l < 1e-9 { QI } else { [t[0] / l, t[1] / l, t[2] / l, t[3] / l] };
    (qmul(q, qconj(twist)), twist)
}
/// a turn's rotation vector (axis times angle, radians)
pub fn rotvec(q: Quat) -> [f32; 3] {
    let q = if q[3] < 0.0 { [-q[0], -q[1], -q[2], -q[3]] } else { q };
    let v = [q[0], q[1], q[2]];
    let s = dot(v, v).sqrt();
    if s < 1e-9 {
        return [0.0; 3];
    }
    scale(v, 2.0 * s.atan2(q[3]) / s)
}

/// how a full bone's turn is made from the street's (module comment)
#[derive(Clone, Copy, Debug, PartialEq)]
enum Rule {
    /// its street bone's turn
    Rigid(u8),
    /// a finger bone: its street finger bone's turn when the pose carries the fingers, else its hand's
    Finger(u8, u8),
    /// the street bone's parent's turn, then a fraction of the street bone's own turn from it
    Part(u8, f32),
    /// the parent's, then a fraction of the swing only
    Swing(u8, f32),
    /// the parent's, then the whole swing and a fraction of the twist
    SwingTwist(u8, f32),
    /// the street bone's turn, then a fraction of its child's twist
    ChildTwist(u8, u8, f32),
}

/// a corrective key: a street bone's swing about `axis` (rest space) reaching `angle`
#[derive(Clone, Debug)]
pub struct Key {
    pub bone: u8,
    pub axis: [f32; 3],
    pub angle: f32,
    /// how much of the dual-quaternion difference the shape keeps: the ball joints' wide swings (shoulder, hip)
    /// balloon under dual quaternions, so they keep half (rom-compare.png)
    pub strength: f32,
    pub name: String,
}

/// a key's shape: rest-space offsets of the vertices it moves
#[derive(Clone, Debug, Default)]
pub struct Shape {
    pub idx: Vec<u32>,
    pub d: Vec<[f32; 3]>,
}

#[derive(Clone)]
pub struct Poser {
    rules: Vec<Rule>,
    parent: Vec<i32>,
    /// the full bones' heads in the street rest
    head: Vec<[f32; 3]>,
    /// the street bones' joints in the rest, and each one's twist axis
    own: Vec<[f32; 3]>,
    axis: Vec<[f32; 3]>,
    pub keys: Vec<Key>,
    pub shapes: Vec<Shape>,
    /// the turns of a pose: street (18) and full, and the full skin matrices (turn, translation)
    st: Vec<Quat>,
    /// the street's 30 finger bones' turns, when the pose carries them
    fingers: Option<Vec<Quat>>,
    /// each full bone's extra turn (none: all the identity)
    extra: Option<Vec<Quat>>,
    pub g: Vec<M3>,
    pub t: Vec<[f32; 3]>,
    /// each key's full skin matrices (its pose's), kept by make_shapes for shapes_of
    key_g: Vec<Vec<M3>>,
    key_t: Vec<Vec<[f32; 3]>>,
    /// readers' weights for the keys, last pose
    pub active: Vec<f32>,
    /// the weights the full rig skins with
    pub inf: Influences,
}

/// the street bone each street bone's twist axis points at (none: a fixed direction)
fn axis_child(s: usize) -> Option<usize> {
    match s {
        0 => Some(1),           // hips -> spine
        1 => Some(2),           // spine -> chest
        2 => Some(3),           // chest -> neck
        3 => Some(4),           // neck -> head
        5 | 8 => Some(s + 1),   // upper arm -> forearm
        6 | 9 => Some(s + 1),   // forearm -> hand
        7 => Some(18 + 2 * 3),  // left hand -> middle1L
        10 => Some(33 + 2 * 3), // right hand -> middle1R
        11 | 14 => Some(s + 1), // thigh -> shin
        12 | 15 => Some(s + 1), // shin -> foot
        _ => None,
    }
}

impl Poser {
    /// the body's full rig in the street rest (`joints`: the full-rig joints as baked; `rest`: its street rest)
    pub fn new(rig: &Rig, rest: &StreetRest, joints: &[f32]) -> Poser {
        let sid = |n: &str| rig.street_names.iter().position(|s| s == n).unwrap() as u8;
        // each joint carried into the rest by the street bone of the first bone it starts (else ends)
        let nj = joints.len() / 3;
        let mut carrier = vec![u8::MAX; nj];
        for b in &rig.bones {
            if carrier[b.head as usize] == u8::MAX {
                carrier[b.head as usize] = b.street;
            }
        }
        for b in &rig.bones {
            if carrier[b.tail as usize] == u8::MAX {
                carrier[b.tail as usize] = b.street;
            }
        }
        let rest_joint = |j: usize| -> [f32; 3] {
            let s = if carrier[j] == u8::MAX { 0 } else { carrier[j] as usize };
            let p = [joints[3 * j], joints[3 * j + 1], joints[3 * j + 2]];
            add(crate::rig::apply_turn(&rest.turn[s], sub(p, rest.at[s])), rest.own[s])
        };
        let head: Vec<[f32; 3]> = rig.bones.iter().map(|b| rest_joint(b.head as usize)).collect();
        let parent = rig.bones.iter().map(|b| b.parent).collect();
        let rules = rig
            .bones
            .iter()
            .map(|b| {
                let side = if b.name.ends_with(".L") { "L" } else if b.name.ends_with(".R") { "R" } else { "" };
                let stem = b.name.trim_end_matches(".L").trim_end_matches(".R");
                let s = |n: &str| sid(&format!("{n}{side}"));
                match stem {
                    "spine04" => Rule::Part(sid("spine"), 0.5),
                    "spine02" => Rule::Part(sid("chest"), 0.5),
                    "neck01" => Rule::Part(sid("neck"), 1.0 / 3.0),
                    "neck02" => Rule::Part(sid("neck"), 2.0 / 3.0),
                    "clavicle" => Rule::Swing(s("upperArm"), 0.15),
                    "shoulder01" => Rule::Swing(s("upperArm"), 0.35),
                    "upperarm01" => Rule::SwingTwist(s("upperArm"), 0.5),
                    "lowerarm02" => Rule::ChildTwist(s("forearm"), s("hand"), 0.5),
                    "upperleg01" => Rule::SwingTwist(s("thigh"), 0.5),
                    "lowerleg02" => Rule::ChildTwist(s("shin"), s("foot"), 0.5),
                    // finger bones have no turn of their own in a street pose: their hand's
                    _ if (b.street as usize) >= STREET => {
                        let mut k = b.street as usize;
                        while k >= STREET {
                            k = rig.street_parent[k] as usize;
                        }
                        Rule::Finger(k as u8, b.street)
                    }
                    _ => Rule::Rigid(b.street),
                }
            })
            .collect();
        let own: Vec<[f32; 3]> = rest.own.clone();
        let axis = (0..STREET)
            .map(|s| match axis_child(s) {
                Some(c) => unit(sub(own[c], own[s])),
                None if s == 4 => [0.0, 1.0, 0.0],
                None => [0.0, 0.0, 1.0],
            })
            .collect();
        let mut p = Poser {
            rules,
            parent,
            head,
            own,
            axis,
            keys: Vec::new(),
            shapes: Vec::new(),
            st: vec![QI; STREET],
            fingers: None,
            extra: None,
            g: vec![I3; rig.bones.len()],
            t: vec![[0.0; 3]; rig.bones.len()],
            key_g: Vec::new(),
            key_t: Vec::new(),
            active: Vec::new(),
            inf: Influences::cut(rig, EDITOR_INFLUENCES),
        };
        // each key's axis square to its bone's twist axis, so the reader gives the key's angle at the key's pose, and
        // square to the bone's earlier axes (bar its own line), so one key's pose turns no other key on
        let mut ks = keys(&sid);
        for i in 0..ks.len() {
            let t = p.axis[ks[i].bone as usize];
            let mut a = sub(ks[i].axis, scale(t, dot(ks[i].axis, t)));
            for j in 0..i {
                let c = dot(unit(a), ks[j].axis);
                if ks[j].bone == ks[i].bone && c.abs() < 0.999 {
                    a = sub(a, scale(ks[j].axis, dot(a, ks[j].axis)));
                }
            }
            ks[i].axis = unit(a);
        }
        p.keys = ks;
        p
    }

    /// set a street pose: 18 bones' 3 × 4 matrices (by rows), street rest to pose, or 48 with the fingers'
    pub fn set_street(&mut self, m: &[f32]) {
        assert!(m.len() >= STREET * 12);
        let turn = |b: usize| {
            let o = 12 * b;
            matq(&[m[o], m[o + 1], m[o + 2], m[o + 4], m[o + 5], m[o + 6], m[o + 8], m[o + 9], m[o + 10]])
        };
        for b in 0..STREET {
            self.st[b] = turn(b);
        }
        self.fingers = if m.len() >= STREET_ALL * 12 { Some((STREET..STREET_ALL).map(turn).collect()) } else { None };
        let o = 0; // the hips' matrix places the root
        let hips = [m[o], m[o + 1], m[o + 2], m[o + 3], m[o + 4], m[o + 5], m[o + 6], m[o + 7], m[o + 8], m[o + 9], m[o + 10], m[o + 11]];
        self.solve(&hips);
    }

    /// the full bones' extra turns (4 per bone, x y z w, in the rest's axes; empty: none), for the next pose
    pub fn set_extra(&mut self, e: &[f32]) {
        let n = self.rules.len();
        self.extra = if e.len() >= 4 * n && e.chunks(4).take(n).any(|q| q[3] < 0.999_999 || q[0] != 0.0 || q[1] != 0.0 || q[2] != 0.0) {
            Some(e.chunks(4).take(n).map(|q| qnorm([q[0], q[1], q[2], q[3]])).collect())
        } else {
            None
        };
    }

    /// the full rig's turns and skin matrices for the street turns set
    fn solve(&mut self, hips: &[f32; 12]) {
        let street_parent = [-1i32, 0, 1, 2, 3, 2, 5, 6, 2, 8, 9, 0, 11, 12, 0, 14, 15, 10];
        let st = &self.st;
        let local = |s: usize| -> Quat {
            let p = street_parent[s];
            if p < 0 {
                st[s]
            } else {
                qmul(qconj(st[p as usize]), st[s])
            }
        };
        let par = |s: usize| -> Quat {
            let p = street_parent[s];
            if p < 0 {
                QI
            } else {
                st[p as usize]
            }
        };
        let mut pos = vec![[0.0f32; 3]; self.rules.len()];
        // (with extra turns: each bone's rule turn kept, and its whole turn built down the chain)
        let mut rule_q = vec![QI; if self.extra.is_some() { self.rules.len() } else { 0 }];
        let mut whole = rule_q.clone();
        for b in 0..self.rules.len() {
            let q = match self.rules[b] {
                Rule::Rigid(s) => st[s as usize],
                Rule::Finger(hand, f) => match &self.fingers {
                    Some(fs) => fs[f as usize - STREET],
                    None => st[hand as usize],
                },
                Rule::Part(s, f) => qmul(par(s as usize), qpow(local(s as usize), f)),
                Rule::Swing(s, f) => {
                    let (sw, _) = swing_twist(local(s as usize), self.axis[s as usize]);
                    qmul(par(s as usize), qpow(sw, f))
                }
                Rule::SwingTwist(s, f) => {
                    let (sw, tw) = swing_twist(local(s as usize), self.axis[s as usize]);
                    qmul(par(s as usize), qmul(sw, qpow(tw, f)))
                }
                Rule::ChildTwist(s, c, f) => {
                    let (_, tw) = swing_twist(local(c as usize), self.axis[c as usize]);
                    qmul(st[s as usize], qpow(tw, f))
                }
            };
            let q = match &self.extra {
                None => q,
                Some(e) => {
                    rule_q[b] = q;
                    let p = self.parent[b];
                    let w = if p < 0 { q } else { qmul(whole[p as usize], qmul(qconj(rule_q[p as usize]), q)) };
                    whole[b] = qnorm(qmul(w, e[b]));
                    whole[b]
                }
            };
            let g = qmat(qnorm(q));
            let p = self.parent[b];
            pos[b] = if p < 0 {
                let h = self.head[b];
                [
                    hips[0] * h[0] + hips[1] * h[1] + hips[2] * h[2] + hips[3],
                    hips[4] * h[0] + hips[5] * h[1] + hips[6] * h[2] + hips[7],
                    hips[8] * h[0] + hips[9] * h[1] + hips[10] * h[2] + hips[11],
                ]
            } else {
                let p = p as usize;
                add(pos[p], app(&self.g[p], sub(self.head[b], self.head[p])))
            };
            self.g[b] = g;
            self.t[b] = sub(pos[b], app(&g, self.head[b]));
        }
        // the readers
        self.active.clear();
        let mut k = 0;
        while k < self.keys.len() {
            // a group: keys on one bone and axis, angles rising
            let mut e = k + 1;
            while e < self.keys.len() && self.keys[e].bone == self.keys[k].bone && self.keys[e].axis == self.keys[k].axis {
                e += 1;
            }
            let s = self.keys[k].bone as usize;
            let (sw, _) = swing_twist(local(s), self.axis[s]);
            let sigma = dot(rotvec(sw), self.keys[k].axis);
            for i in k..e {
                let a = self.keys[i].angle;
                let lo = if i == k { 0.0 } else { self.keys[i - 1].angle };
                let w = if sigma <= lo {
                    0.0
                } else if sigma <= a {
                    (sigma - lo) / (a - lo)
                } else if i + 1 < e {
                    let hi = self.keys[i + 1].angle;
                    ((hi - sigma) / (hi - a)).max(0.0)
                } else {
                    1.0
                };
                self.active.push(w.clamp(0.0, 1.0));
            }
            k = e;
        }
    }

    /// linear blending on the full rig: `rest` positions (3 per vertex) to `out`; with `shapes`, the correctives first
    pub fn lbs(&self, _rig: &Rig, rest: &[f32], correct: bool, out: &mut [f32]) {
        out.copy_from_slice(rest);
        if correct {
            for (k, s) in self.shapes.iter().enumerate() {
                let a = self.active.get(k).copied().unwrap_or(0.0);
                if a == 0.0 {
                    continue;
                }
                for (i, &v) in s.idx.iter().enumerate() {
                    let v = v as usize;
                    out[3 * v] += a * s.d[i][0];
                    out[3 * v + 1] += a * s.d[i][1];
                    out[3 * v + 2] += a * s.d[i][2];
                }
            }
        }
        #[cfg(all(target_arch = "wasm32", target_feature = "simd128"))]
        if crate::simd::on() {
            return self.lbs_simd(out);
        }
        for v in 0..self.inf.offsets.len() - 1 {
            let x = [out[3 * v], out[3 * v + 1], out[3 * v + 2]];
            let mut o = [0.0f32; 3];
            for k in self.inf.offsets[v] as usize..self.inf.offsets[v + 1] as usize {
                let (b, w) = (self.inf.bone[k] as usize, self.inf.w[k]);
                o = add(o, scale(add(app(&self.g[b], x), self.t[b]), w));
            }
            out[3 * v..3 * v + 3].copy_from_slice(&o);
        }
    }

    /// dual-quaternion blending on the full rig
    pub fn dqs(&self, _rig: &Rig, rest: &[f32], out: &mut [f32]) {
        #[cfg(all(target_arch = "wasm32", target_feature = "simd128"))]
        if crate::simd::on() {
            return self.dqs_simd(rest, out);
        }
        let dq: Vec<(Quat, Quat)> = self
            .g
            .iter()
            .zip(&self.t)
            .map(|(g, t)| {
                let r = matq(g);
                (r, scale4(qmul([t[0], t[1], t[2], 0.0], r), 0.5))
            })
            .collect();
        for v in 0..self.inf.offsets.len() - 1 {
            let (mut br, mut bd) = ([0.0f32; 4], [0.0f32; 4]);
            let first = dq[self.inf.bone[self.inf.offsets[v] as usize] as usize].0;
            for k in self.inf.offsets[v] as usize..self.inf.offsets[v + 1] as usize {
                let (b, w) = (self.inf.bone[k] as usize, self.inf.w[k]);
                let (r, d) = dq[b];
                let w = if dot4(r, first) < 0.0 { -w } else { w };
                for i in 0..4 {
                    br[i] += w * r[i];
                    bd[i] += w * d[i];
                }
            }
            let n = dot4(br, br).sqrt();
            let (br, bd) = (scale4(br, 1.0 / n), scale4(bd, 1.0 / n));
            let x = [rest[3 * v], rest[3 * v + 1], rest[3 * v + 2]];
            let t = qmul(bd, qconj(br));
            let o = add(app(&qmat(br), x), [2.0 * t[0], 2.0 * t[1], 2.0 * t[2]]);
            out[3 * v..3 * v + 3].copy_from_slice(&o);
        }
    }

    /// the correctives for this body: at each key, dual quaternions' shape less linear blending's, carried back to
    /// the rest by the inverse of the vertex's blended turn. `rest`: the body in the street rest
    pub fn make_shapes(&mut self, rig: &Rig, rest: &[f32]) {
        let n = rest.len() / 3;
        let (mut l, mut d) = (vec![0.0f32; 3 * n], vec![0.0f32; 3 * n]);
        let mut shapes = Vec::with_capacity(self.keys.len());
        let hips = [1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0];
        self.key_g.clear();
        self.key_t.clear();
        let (fingers, extra) = (self.fingers.take(), self.extra.take());
        for k in 0..self.keys.len() {
            let key = self.keys[k].clone();
            self.st = vec![QI; STREET];
            // the key's bone turned, and everything below it with it
            let q = qaxis(key.axis, key.angle);
            let street_parent = [-1i32, 0, 1, 2, 3, 2, 5, 6, 2, 8, 9, 0, 11, 12, 0, 14, 15, 10];
            for s in 0..STREET {
                let mut a = s as i32;
                while a >= 0 && a != key.bone as i32 {
                    a = street_parent[a as usize];
                }
                if a >= 0 {
                    self.st[s] = q;
                }
            }
            self.solve(&hips);
            self.key_g.push(self.g.clone());
            self.key_t.push(self.t.clone());
            self.lbs(rig, rest, false, &mut l);
            self.dqs(rig, rest, &mut d);
            let mut sh = Shape::default();
            for v in 0..n {
                let dw = [d[3 * v] - l[3 * v], d[3 * v + 1] - l[3 * v + 1], d[3 * v + 2] - l[3 * v + 2]];
                if dot(dw, dw) < 1e-8 {
                    continue; // under 0.1 mm
                }
                // the vertex's blended turn, inverted (near a rotation: its transpose would do, the inverse is exact)
                let mut m = [0.0f32; 9];
                for i in self.inf.offsets[v] as usize..self.inf.offsets[v + 1] as usize {
                    let (b, w) = (self.inf.bone[i] as usize, self.inf.w[i]);
                    for j in 0..9 {
                        m[j] += w * self.g[b][j];
                    }
                }
                if let Some(inv) = inv3(&m) {
                    sh.idx.push(v as u32);
                    sh.d.push(scale(app(&inv, dw), key.strength));
                }
            }
            shapes.push(sh);
        }
        self.shapes = shapes;
        self.st = vec![QI; STREET];
        self.solve(&hips);
        self.fingers = fingers;
        self.extra = extra;
    }

    /// the correctives of another mesh on this rig, made by make_shapes' rule (Wardrobe Phase D, ADR-0020): a garment,
    /// `rest` its positions in this body's street rest, `inf` its full-rig weights. At each key, dual quaternions'
    /// shape less linear blending's, carried back by the inverse of the vertex's blended turn, at the key's strength;
    /// an offset under `drop` left out. Cloth stands further from the bones than the skin it covers, and linear
    /// blending loses more of it on the outside of a bend, so the body's own shapes, carried across, fall short
    pub fn shapes_of(&self, rest: &[f32], inf: &Influences, drop: f32, full: bool) -> Vec<Shape> {
        let n = inf.offsets.len().saturating_sub(1);
        let drop2 = drop * drop;
        let mut out = Vec::with_capacity(self.key_g.len());
        for (k, (g, t)) in self.key_g.iter().zip(&self.key_t).enumerate() {
            let strength = if full { 1.0 } else { self.keys.get(k).map_or(1.0, |x| x.strength) };
            let dq: Vec<(Quat, Quat)> = g
                .iter()
                .zip(t)
                .map(|(g, t)| {
                    let r = matq(g);
                    (r, scale4(qmul([t[0], t[1], t[2], 0.0], r), 0.5))
                })
                .collect();
            let mut sh = Shape::default();
            let mv = Self::moved(g, t);
            for v in 0..n {
                let (a, b) = (inf.offsets[v] as usize, inf.offsets[v + 1] as usize);
                if a == b || !(a..b).any(|i| mv[inf.bone[i] as usize]) {
                    continue;
                }
                let x = [rest[3 * v], rest[3 * v + 1], rest[3 * v + 2]];
                // linear blending, and the blended turn
                let (mut l, mut m) = ([0.0f32; 3], [0.0f32; 9]);
                let (mut br, mut bd) = ([0.0f32; 4], [0.0f32; 4]);
                let first = dq[inf.bone[a] as usize].0;
                for i in a..b {
                    let (bone, w) = (inf.bone[i] as usize, inf.w[i]);
                    l = add(l, scale(add(app(&g[bone], x), t[bone]), w));
                    for j in 0..9 {
                        m[j] += w * g[bone][j];
                    }
                    let (r, d) = dq[bone];
                    let w = if dot4(r, first) < 0.0 { -w } else { w };
                    for j in 0..4 {
                        br[j] += w * r[j];
                        bd[j] += w * d[j];
                    }
                }
                let nq = dot4(br, br).sqrt();
                let (br, bd) = (scale4(br, 1.0 / nq), scale4(bd, 1.0 / nq));
                let tq = qmul(bd, qconj(br));
                let dqs = add(app(&qmat(br), x), [2.0 * tq[0], 2.0 * tq[1], 2.0 * tq[2]]);
                let dw = sub(dqs, l);
                if dot(dw, dw) < 1e-8 {
                    continue; // under 0.1 mm, as the body's
                }
                if let Some(inv) = inv3(&m) {
                    let d = scale(app(&inv, dw), strength);
                    if dot(d, d) >= drop2 {
                        sh.idx.push(v as u32);
                        sh.d.push(d);
                    }
                }
            }
            out.push(sh);
        }
        out
    }

    /// the bones key `k`'s pose moves off the street rest (its turn or its shift past 1e-6): a vertex none of whose
    /// bones it moves is where it was, by either blending, and parts by nothing
    fn moved(g: &[M3], t: &[[f32; 3]]) -> Vec<bool> {
        g.iter()
            .zip(t)
            .map(|(g, t)| {
                let id = [1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0];
                g.iter().zip(id).any(|(a, b)| (a - b).abs() > 1e-6) || t.iter().any(|x| x.abs() > 1e-6)
            })
            .collect()
    }

    /// how far two sets of weights for the same mesh (`rest` its positions in this body's street rest) part at each key's
    /// pose by linear blending: one list a key, one distance a vertex (ADR-0030's fade: a garment's weights against the
    /// body's under it, where the body's correctives carried across still hold)
    pub fn parting(&self, rest: &[f32], a: &Influences, b: &Influences) -> Vec<Vec<f32>> {
        let n = a.offsets.len().saturating_sub(1).min(b.offsets.len().saturating_sub(1));
        let lbs = |inf: &Influences, g: &[M3], t: &[[f32; 3]], v: usize, x: [f32; 3]| {
            let mut l = [0.0f32; 3];
            for i in inf.offsets[v] as usize..inf.offsets[v + 1] as usize {
                let bone = inf.bone[i] as usize;
                l = add(l, scale(add(app(&g[bone], x), t[bone]), inf.w[i]));
            }
            l
        };
        self.key_g
            .iter()
            .zip(&self.key_t)
            .map(|(g, t)| {
                let mv = Self::moved(g, t);
                let touched = |inf: &Influences, v: usize| (inf.offsets[v] as usize..inf.offsets[v + 1] as usize).any(|i| mv[inf.bone[i] as usize]);
                (0..n)
                    .map(|v| {
                        if !touched(a, v) && !touched(b, v) {
                            return 0.0;
                        }
                        let x = [rest[3 * v], rest[3 * v + 1], rest[3 * v + 2]];
                        let d = sub(lbs(a, g, t, v, x), lbs(b, g, t, v, x));
                        dot(d, d).sqrt()
                    })
                    .collect()
            })
            .collect()
    }

    /// the street's own skinning of the same pose (18 bones, 4 influences: Clay's program), for comparison
    pub fn street_lbs(&self, rig: &Rig, rest: &[f32], m: &[f32], out: &mut [f32]) {
        #[cfg(all(target_arch = "wasm32", target_feature = "simd128"))]
        if crate::simd::on() {
            return Self::street_lbs_simd(rig, rest, m, out);
        }
        for v in 0..rest.len() / 3 {
            let x = [rest[3 * v], rest[3 * v + 1], rest[3 * v + 2]];
            let mut o = [0.0f32; 3];
            for k in 0..INFLUENCES {
                let w = rig.skin_w[v][k];
                if w == 0.0 {
                    continue;
                }
                let mut b = rig.skin_bone[v][k] as usize;
                while b >= STREET {
                    b = rig.street_parent[b] as usize; // fingers move with their hand
                }
                let r = &m[12 * b..12 * b + 12];
                o = add(o, scale([r[0] * x[0] + r[1] * x[1] + r[2] * x[2] + r[3], r[4] * x[0] + r[5] * x[1] + r[6] * x[2] + r[7], r[8] * x[0] + r[9] * x[1] + r[10] * x[2] + r[11]], w));
            }
            out[3 * v..3 * v + 3].copy_from_slice(&o);
        }
        let _ = STREET_ALL;
    }

    /// the street bones' matrices for street turns (18 quaternions) about this body's own rest joints, the hips
    /// carried by `hips_at` (Clay's ownMatrices, for a pose made here rather than read from a clip)
    pub fn street_matrices(&self, turns: &[Quat], hips_at: [f32; 3]) -> Vec<f32> {
        let street_parent = [-1i32, 0, 1, 2, 3, 2, 5, 6, 2, 8, 9, 0, 11, 12, 0, 14, 15, 10];
        let mut p = vec![[0.0f32; 3]; STREET];
        let mut out = vec![0.0f32; 12 * STREET];
        for b in 0..STREET {
            let g = qmat(turns[b]);
            p[b] = if street_parent[b] < 0 {
                add(self.own[b], hips_at)
            } else {
                let q = street_parent[b] as usize;
                add(p[q], app(&qmat(turns[q]), sub(self.own[b], self.own[q])))
            };
            let t = sub(p[b], app(&g, self.own[b]));
            for r in 0..3 {
                out[12 * b + 4 * r..12 * b + 4 * r + 3].copy_from_slice(&g[3 * r..3 * r + 3]);
                out[12 * b + 4 * r + 3] = t[r];
            }
        }
        out
    }

    /// the street's twist axis of a street bone, in the rest
    pub fn axis(&self, s: usize) -> [f32; 3] {
        self.axis[s]
    }

    /// the full bones' skin matrices of the last pose, 3 × 4 by rows each (street rest to pose)
    pub fn bone_matrices(&self, out: &mut Vec<f32>) {
        out.clear();
        for (g, t) in self.g.iter().zip(&self.t) {
            for r in 0..3 {
                out.extend_from_slice(&g[3 * r..3 * r + 3]);
                out.push(t[r]);
            }
        }
    }
}

fn scale4(a: Quat, s: f32) -> Quat {
    [a[0] * s, a[1] * s, a[2] * s, a[3] * s]
}
fn dot4(a: Quat, b: Quat) -> f32 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]
}
pub fn inv3(m: &M3) -> Option<M3> {
    let c = [
        m[4] * m[8] - m[5] * m[7],
        m[5] * m[6] - m[3] * m[8],
        m[3] * m[7] - m[4] * m[6],
        m[2] * m[7] - m[1] * m[8],
        m[0] * m[8] - m[2] * m[6],
        m[1] * m[6] - m[0] * m[7],
        m[1] * m[5] - m[2] * m[4],
        m[2] * m[3] - m[0] * m[5],
        m[0] * m[4] - m[1] * m[3],
    ];
    let det = m[0] * c[0] + m[1] * c[1] + m[2] * c[2];
    if det.abs() < 1e-6 {
        return None;
    }
    let k = 1.0 / det;
    Some(tr(&[c[0] * k, c[1] * k, c[2] * k, c[3] * k, c[4] * k, c[5] * k, c[6] * k, c[7] * k, c[8] * k]))
}

/// the corrective keys (ADR-0003's readers): axes in the street rest (X the person's left, Y up, Z forward), the left
/// side's, mirrored for the right (a turn's axis under x -> -x: (x, -y, -z))
fn keys(sid: &dyn Fn(&str) -> u8) -> Vec<Key> {
    let d = |x: f32| x.to_radians();
    let mut out = Vec::new();
    let mut add = |bone: &str, axis: [f32; 3], angles: &[f32], name: &str| {
        let strength = if bone.starts_with("upperArm") || bone.starts_with("thigh") { BALL } else { 1.0 };
        for &a in angles {
            out.push(Key { bone: sid(bone), axis, angle: d(a), strength, name: format!("{name} {a}") });
        }
    };
    for side in ["L", "R"] {
        let m = |a: [f32; 3]| if side == "L" { a } else { [a[0], -a[1], -a[2]] };
        add(&format!("upperArm{side}"), m([-1.0, 0.0, 0.0]), &[90.0, 150.0], &format!("shoulder forward {side}"));
        add(&format!("upperArm{side}"), m([0.0, 0.0, 1.0]), &[90.0, 150.0], &format!("shoulder side {side}"));
        add(&format!("upperArm{side}"), m([1.0, 0.0, 0.0]), &[45.0], &format!("shoulder back {side}"));
        add(&format!("forearm{side}"), m([-1.0, 0.0, 0.0]), &[90.0, 145.0], &format!("elbow {side}"));
        add(&format!("hand{side}"), m([0.0, 0.0, -1.0]), &[70.0], &format!("wrist flex {side}"));
        add(&format!("hand{side}"), m([0.0, 0.0, 1.0]), &[60.0], &format!("wrist extend {side}"));
        add(&format!("thigh{side}"), m([-1.0, 0.0, 0.0]), &[90.0, 130.0], &format!("hip forward {side}"));
        add(&format!("thigh{side}"), m([0.0, 0.0, 1.0]), &[45.0], &format!("hip side {side}"));
        add(&format!("thigh{side}"), m([1.0, 0.0, 0.0]), &[30.0], &format!("glute {side}"));
        add(&format!("shin{side}"), m([1.0, 0.0, 0.0]), &[90.0, 140.0], &format!("knee {side}"));
    }
    add("neck", [1.0, 0.0, 0.0], &[40.0], "neck forward");
    add("neck", [-1.0, 0.0, 0.0], &[35.0], "neck back");
    add("neck", [0.0, 0.0, -1.0], &[35.0], "neck left");
    add("neck", [0.0, 0.0, 1.0], &[35.0], "neck right");
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn quaternion_basics() {
        let q = qaxis(unit([0.3, -0.5, 0.8]), 1.1);
        let back = matq(&qmat(q));
        for i in 0..4 {
            assert!((back[i] - q[i]).abs() < 1e-5);
        }
        let axis = unit([0.1, -1.0, 0.05]);
        let q = qmul(qaxis([1.0, 0.0, 0.0], 0.7), qaxis(axis, 0.9));
        let (s, t) = swing_twist(q, axis);
        let r = qmul(s, t);
        for i in 0..4 {
            assert!((r[i] - q[i]).abs() < 1e-5);
        }
        // the twist is about the axis; the swing moves the axis as q does
        let tv = rotvec(t);
        let c = [tv[1] * axis[2] - tv[2] * axis[1], tv[2] * axis[0] - tv[0] * axis[2], tv[0] * axis[1] - tv[1] * axis[0]];
        assert!(dot(c, c).sqrt() < 1e-5);
        let a1 = app(&qmat(q), axis);
        let a2 = app(&qmat(s), axis);
        assert!(dot(sub(a1, a2), sub(a1, a2)).sqrt() < 1e-5);
        let h = qpow(qaxis([0.0, 1.0, 0.0], 1.0), 0.5);
        assert!((rotvec(h)[1] - 0.5).abs() < 1e-5);
    }
}
