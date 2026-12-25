//! How a person holds themselves when it is not their gait that says so: fists up, a bat back, and facing one way while they go another (hands.rs says
//! what and which way). A loop's trunk and arms over the gaits', its legs too while they stand; covered up, the loop closes into a second one.
//!
//! Cost: nothing held, one compare a step; held, one or two poses sampled and 18 turns blended. Nothing allocated.
use super::*;

/// how long it takes to come up (s), and to cover (a blow is on its way)
const COMES: f32 = 0.2;
const COVERS: f32 = 0.09;
/// how far the legs turn off the way they face to go another (rad), and from how far off it they go backwards instead (and forwards again)
const LEGS: f32 = 1.05;
const BACK: [f32; 2] = [1.45, 1.95];

#[derive(Clone, Copy, Default)]
pub struct Ready {
    /// the loop held, and the one it closes into
    pub base: Option<usize>,
    pub cover: Option<usize>,
    pub up: bool,
    pub guard: bool,
    /// the way they face (a heading), whatever way they go; None: the way they go
    pub faces: Option<f32>,
    /// how much of it shows, of that the cover, and how much of the legs is its own
    pub w: f32,
    pub g: f32,
    pub legs: f32,
    t: f32,
    back: bool,
}

/// the shorter way round from one heading to another
pub fn round(from: f32, to: f32) -> f32 {
    (to - from + std::f32::consts::PI).rem_euclid(std::f32::consts::TAU) - std::f32::consts::PI
}

impl Character {
    /// the step's heading for someone who faces `ready.faces`, going at `want`; and which way their legs go (-1: backwards)
    pub(super) fn sidles(&mut self, want: Vector) -> f32 {
        let Some(f) = self.ready.faces else { return 1.0 };
        let mut off = 0.0;
        if want.length() > 0.2 {
            off = round(f, want.x.atan2(want.z));
            self.ready.back = off.abs() > BACK[!self.ready.back as usize];
            if self.ready.back { off -= std::f32::consts::PI.copysign(off); }
        } else { self.ready.back = false; }
        self.heading += round(self.heading, f + off.clamp(-LEGS, LEGS)) * (11.0 * DT).min(1.0);
        if self.ready.back { -1.0 } else { 1.0 }
    }

    /// how far their trunk is turned from their legs to face it (rad)
    pub fn twist(&self) -> f32 {
        self.ready.faces.map_or(0.0, |f| round(self.heading, f).clamp(-1.4, 1.4))
    }

    pub(super) fn readies(&mut self, anim: &Anim) {
        let r = &mut self.ready;
        if !r.up && r.w <= 0.0 { return; }
        let to = |v: f32, on: bool, t: f32| (v + if on { DT } else { -DT } / t).clamp(0.0, 1.0);
        (r.w, r.g) = (to(r.w, r.up, COMES), to(r.g, r.guard, COVERS));
        let Some(k) = r.base.and_then(|b| anim.clips.get(b).map(|c| (b, c.len.max(1) as f32 / 30.0))) else { return };
        r.t += DT;
        let (w, g, t) = (smooth(r.w), smooth(r.g), r.t);
        let mut l = Local::default();
        anim.sample(k.0, t / k.1, &mut l);
        if let Some(c) = r.cover.filter(|_| g > 0.0) {
            let mut m = Local::default();
            anim.sample(c, t / (anim.clips[c].len.max(1) as f32 / 30.0), &mut m);
            blend(&mut l, &m, g);
        }
        let legs = w * (1.0 - self.pace / 0.8).clamp(0.0, 1.0);
        self.ready.legs = legs;
        let faced = (Rotation::from_rotation_y(self.twist()) * l.rot[HIPS] * l.rot[SPINE]).normalize();
        let own = self.local.rot[HIPS] * self.local.rot[SPINE];
        for b in [HIPS, THIGH_L, SHIN_L, FOOT_L, THIGH_R, SHIN_R, FOOT_R] {
            self.local.rot[b] = nlerp(self.local.rot[b], l.rot[b], legs);
        }
        self.local.hips = self.local.hips.lerp(l.hips, legs);
        self.local.rot[SPINE] = (self.local.rot[HIPS].inverse() * nlerp(own, faced, w)).normalize();
        for b in [CHEST, NECK, HEAD, UARM_L, FARM_L, HAND_L, UARM_R, FARM_R, HAND_R] {
            self.local.rot[b] = nlerp(self.local.rot[b], l.rot[b], w);
        }
    }

    /// what is drawn next comes from what is drawn now, over so long (s)
    pub fn blend_from(&mut self, secs: f32) {
        self.ease_from();
        (self.ease, self.ease_len) = (secs, secs);
    }
}

fn smooth(x: f32) -> f32 { x * x * (3.0 - 2.0 * x) }
