//! Onto a jet ski from the water, once over her stern (edge.rs): from her swim board they walk on with the seat between their legs, a foot into each
//! footwell, hands on the seat's back, on the seat, on the bar, and sit down (docs/worklog/swim-session.md). Seen on 25 Dec 2026 without it: they stood on
//! air behind her, and their legs went through the seat on the way down onto it. craft_ride.rs asks for it as they get in; all in her own axes (x ahead,
//! y up, z to her right).
//!
//! Cost: a few sums a step for the one who gets on, for two seconds.
use super::swim::smooth;
use super::*;

/// how long it takes, s
pub const LONG: f32 = 2.4;
/// how much of it the pose they came with takes to give way
const EASE: f32 = 0.2;
/// the hips on their way: when (0 .. 1), where; before the first from where they are, after the last onto the seat. Up on their feet on her swim board, over
/// the seat's back (0.95 m, and 1.0 m behind her middle) as high as the legs allow, then down along it
const HIPS_BY: [(f32, [f32; 3]); 4] = [(0.20, [-1.36, 1.06, 0.0]), (0.38, [-1.10, 1.17, 0.02]), (0.58, [-0.78, 1.17, 0.0]), (0.78, [-0.38, 1.05, 0.0])];
/// each foot's three steps (left, right): from when to when, where the ankle ends (over her board, over her footwell; the last at the seat's own place), and
/// how high it is lifted on the way (m). They come with the left one on her board already
type Step = ([f32; 2], [f32; 3], f32);
const STEPS: [[Step; 3]; 2] = [
    [([0.15, 0.27], [-1.34, 0.53, -0.25], 0.04), ([0.42, 0.60], [-0.56, 0.45, -0.40], 0.10), ([0.78, 0.94], [0.0; 3], 0.06)],
    [([0.0, 0.18], [-1.30, 0.53, 0.25], 0.10), ([0.26, 0.44], [-0.88, 0.48, 0.40], 0.10), ([0.60, 0.78], [0.0; 3], 0.06)],
];
/// the hands (the right one; the left is its mirror): on the seat's back to pull themselves up by, along the seat, and then on the bar
const BACK: ([f32; 2], [f32; 3]) = ([0.0, 0.16], [-0.99, 1.0, 0.13]);
const ALONG: ([f32; 2], [f32; 3]) = ([0.38, 0.55], [-0.34, 0.93, 0.17]);
const BAR: [f32; 2] = [0.78, 0.95];

/// on the way up over her stern: how far in from its edge the middle of the head comes at most (her seat's back stands 0.57 m in: the climb's clip is of a
/// flat jetty, and laid the face in it), and from when to when of the climb each hand goes from the edge up to the seat's back
const FACE: f32 = 0.40;
const UP_TO: [[f32; 2]; 2] = [[0.36, 0.48], [0.42, 0.54]];

fn v(p: [f32; 3]) -> Vector {
    Vector::new(p[0], p[1], p[2])
}
/// which way a knee points astride of her, her axes: ahead, and out past the seat
pub fn knee(right: bool) -> Vector {
    Vector::new(0.7, 0.2, if right { 0.7 } else { -0.7 })
}
/// and an elbow, with the hands on her edge or her seat: out and down, a little back
pub fn elbow(right: bool) -> Vector {
    Vector::new(-0.3, -0.6, if right { 0.8 } else { -0.8 })
}

/// a smooth way through places (when, where), standing still at its ends
pub(super) fn through(k: &[(f32, Vector)], t: f32) -> Vector {
    let i = k.iter().rposition(|p| p.0 <= t).unwrap_or(0).min(k.len() - 2);
    let slope = |j: usize| if j == 0 || j == k.len() - 1 { Vector::ZERO } else { (k[j + 1].1 - k[j - 1].1) / (k[j + 1].0 - k[j - 1].0) };
    let (d, u) = (k[i + 1].0 - k[i].0, ((t - k[i].0) / (k[i + 1].0 - k[i].0)).clamp(0.0, 1.0));
    let (u2, u3) = (u * u, u * u * u);
    k[i].1 * (2.0 * u3 - 3.0 * u2 + 1.0) + slope(i) * d * (u3 - 2.0 * u2 + u) + k[i + 1].1 * (3.0 * u2 - 2.0 * u3) + slope(i + 1) * d * (u3 - u2)
}

/// Where they are at `t` (0 .. 1): the hips, the ankles (left, right), the wrists. `from`: the hips as they came; `was`: the ankles and wrists then (left,
/// right, left, right); `sit`: the hips seated; `feet`, `hands`: the seat's own places for ankles and wrists
pub fn at(t: f32, from: Vector, was: [Vector; 4], sit: Vector, feet: [Vector; 2], hands: [Vector; 2]) -> (Vector, [Vector; 2], [Vector; 2]) {
    // the hips: a smooth way through all of them
    let mut k = [(0.0, from); HIPS_BY.len() + 2];
    for (k, h) in k[1..].iter_mut().zip(HIPS_BY) {
        *k = (h.0, v(h.1));
    }
    k[HIPS_BY.len() + 1] = (1.0, sit);
    let hips = through(&k, t);
    // the feet: up and out to the side first, so that they go over her board's edge and round the seat's back, not into them
    let foot = |j: usize| {
        let mut p = was[j];
        for (n, (by, to, lift)) in STEPS[j].into_iter().enumerate() {
            let w = (t - by[0]) / (by[1] - by[0]);
            if w <= 0.0 {
                break;
            }
            let to = if n == 2 { feet[j] } else { v(to) };
            let (soon, late) = (smooth(w / 0.65), smooth((w - 0.2) / 0.8));
            p = Vector::new(p.x + (to.x - p.x) * late, p.y + (to.y - p.y) * soon + (w.min(1.0) * std::f32::consts::PI).sin() * lift, p.z + (to.z - p.z) * soon);
        }
        p
    };
    let hand = |j: usize| {
        let side = |p: [f32; 3]| Vector::new(p[0], p[1], if j == 0 { -p[2] } else { p[2] });
        let mut p = was[2 + j];
        for (by, to) in [(BACK.0, side(BACK.1)), (ALONG.0, side(ALONG.1)), (BAR, hands[j])] {
            let w = smooth((t - by[0]) / (by[1] - by[0]));
            p += (to - p) * w;
            // (off one thing and over to the next)
            p.y += (w * std::f32::consts::PI).sin() * 0.05;
        }
        p
    };
    (hips, [foot(0), foot(1)], [hand(0), hand(1)])
}

impl Character {
    /// Up over her stern, at `u` of the climb: the trunk as upright as keeps the head this side of her seat (`at`, `n`: her edge and the way out from it, the
    /// physics' axes; `hold`: the edge in hers), and the hands from the edge up to the seat's back
    pub(super) fn over_stern(&mut self, anim: &Anim, at: Vector, n: Vector, hold: Vector, u: f32) {
        let turn = Rotation::from_rotation_y(self.yaw);
        let (hub, hips) = (self.root + turn * self.pose.pos[SPINE], self.hips());
        let d = turn * (self.pose.pos[HEAD] + self.pose.rot[HEAD] * Vector::new(0.0, 0.08, 0.02) - self.pose.pos[SPINE]);
        let (a, long) = (-d.dot(n), d.length().max(0.2));
        let most = ((FACE + (hub - at).dot(n)) / long).clamp(-0.3, 1.0).asin();
        let by = (a.atan2(d.y) - most).clamp(0.0, 1.4);
        if by > 0.0 {
            // (the face still down at what they climb onto)
            for (b, share) in [(SPINE, -0.55), (CHEST, -0.5), (HEAD, 0.4)] {
                self.local.rot[b] = (Rotation::from_rotation_x(by * share) * self.local.rot[b]).normalize();
            }
            anim.fk(&self.local, self.skel, &mut self.pose);
            self.root = hips - turn * self.pose.pos[HIPS];
        }
        let side = Vector::Y.cross(-n);
        for (j, s) in [(0, 1.0f32), (1, -1.0)] {
            let w = smooth((u - UP_TO[j][0]) / (UP_TO[j][1] - UP_TO[j][0]));
            let edge = at + side * s * super::edge::APART + n * 0.03 + Vector::Y * 0.035;
            let back = at - n * (BACK.1[0] - hold.x) + Vector::Y * (BACK.1[1] - hold.y) + side * s * BACK.1[2];
            // (low and out round the chest: straight up it came so near the shoulder that the elbow flew round)
            let bow = (w * std::f32::consts::PI).sin();
            self.reach(j == 1, edge.lerp(back, w) + (side * s * 0.09 - Vector::Y * 0.07) * bow, 1.0);
            // (the elbow out and down: left to the clip it flew round as the hand came near the shoulder)
            let to = elbow(j == 1);
            self.elbow_to(j == 1, Vector::Y * to.y - n * to.x - side * to.z, smooth((u - 0.2) / 0.16));
        }
    }
    /// The pose they are drawn in is kept: `ease_kept` lets it give way to what they do next
    pub(crate) fn carry_pose(&mut self) {
        self.from = self.local;
    }
    /// The kept pose still in what `ride` has just drawn, at `t` of getting in (0 .. 1), about the same hips
    pub(crate) fn ease_kept(&mut self, anim: &Anim, hip: Vector, t: f32) {
        let w = smooth(t / EASE);
        if w >= 1.0 {
            return;
        }
        let mut l = self.from;
        blend(&mut l, &self.local, w);
        self.local = l;
        anim.fk(&self.local, self.skel, &mut self.pose);
        self.root = hip - Rotation::from_rotation_y(self.yaw) * self.pose.pos[HIPS];
    }
    /// the pose as it is drawn, its limbs where they were laid (`local` is of before that)
    pub(super) fn drawn(&self) -> Local {
        let mut l = self.local;
        for (b, &p) in crate::anim::PARENT.iter().enumerate() {
            l.rot[b] = if p < 0 { self.pose.rot[b] } else { (self.pose.rot[p as usize].inverse() * self.pose.rot[b]).normalize() };
        }
        l
    }
    /// That is kept, for `settle`
    pub(crate) fn carry_drawn(&mut self) {
        self.from = self.drawn();
    }
    /// The kept pose still in the one just drawn: `t` s after it was kept, over `long` s, the hips from where they were (`from`, the world's), and turned as they
    /// were then (`yaw`): nobody is at a tiller in the step in which they sit down
    pub(crate) fn settle(&mut self, anim: &Anim, from: Vector, yaw: f32, t: f32, long: f32) {
        let w = smooth(t / long);
        if w >= 1.0 {
            return;
        }
        let hips = self.hips();
        let to = self.drawn();
        let mut l = self.from;
        l.rot[HIPS] = (Rotation::from_rotation_y(yaw - self.yaw) * l.rot[HIPS]).normalize();
        blend(&mut l, &to, w);
        anim.fk(&l, self.skel, &mut self.pose);
        self.root = from.lerp(hips, w) - Rotation::from_rotation_y(self.yaw) * self.pose.pos[HIPS];
    }
    /// A knee turned about the line from its hip to its ankle until it points `toward` (the world's), by `w` of the way: the ankle stays where it is
    pub(crate) fn knee_to(&mut self, right: bool, toward: Vector, w: f32) {
        self.bend_to(if right { (THIGH_R, SHIN_R, FOOT_R) } else { (THIGH_L, SHIN_L, FOOT_L) }, toward, w);
    }
    /// An elbow likewise
    pub(crate) fn elbow_to(&mut self, right: bool, toward: Vector, w: f32) {
        self.bend_to(if right { (UARM_R, FARM_R, HAND_R) } else { (UARM_L, FARM_L, HAND_L) }, toward, w);
    }
    /// The same of any limb: its root, its joint, its end
    fn bend_to(&mut self, (a, b, c): (usize, usize, usize), toward: Vector, w: f32) {
        if w > 0.0 {
            self.touch(limbs::LIMBS.iter().position(|l| l[0] == a).map_or(0, |i| 1 << i));
        }
        let to = Rotation::from_rotation_y(-self.yaw) * toward;
        let p = &mut self.pose;
        let (hip, axis) = (p.pos[a], (p.pos[c] - p.pos[a]).normalize_or(Vector::NEG_Y));
        let off = |v: Vector| v - axis * v.dot(axis);
        let (now, want) = (off(p.pos[b] - hip), off(to));
        if now.length() < 0.01 || want.length() < 0.05 {
            return;
        }
        let by = axis.dot(now.cross(want)).atan2(now.dot(want));
        let q = Rotation::from_axis_angle(axis, by * w);
        p.pos[b] = hip + q * (p.pos[b] - hip);
        for k in [a, b] {
            p.rot[k] = (q * p.rot[k]).normalize();
        }
    }
    /// their ankles and wrists as they are drawn (left, right, left, right), in the axes of `pose`
    pub(crate) fn limbs(&self, pose: &Pose3) -> [Vector; 4] {
        let turn = Rotation::from_rotation_y(self.yaw);
        [FOOT_L, FOOT_R, HAND_L, HAND_R].map(|b| pose.inverse_transform_point(self.root + turn * self.pose.pos[b]))
    }
}
