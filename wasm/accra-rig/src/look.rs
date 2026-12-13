//! src/human/rig/look.ts: the head's and eyes' look-at (the saccades, the head's follow, the eyes held on the target,
//! the blink coupled to a big gaze shift), and the face's weights it makes (by channel id: lib.rs LOOK_CHANNELS).
use crate::jsmath::{atan2, hypot2, max, min, PI};
use crate::m3::V3;

const EYE_OUT: f64 = 30.0;
const EYE_UP: f64 = 25.0;
const EYE_DOWN: f64 = 30.0;
const EYE_REST: f64 = 17.0;
const HEAD_T: f64 = 0.33;
const PURSUIT: f64 = 30.0;

/// the channels a look writes (lib.rs registers these names first, in this order)
pub const IN_L: u16 = 0;
pub const OUT_L: u16 = 1;
pub const UP_L: u16 = 2;
pub const DOWN_L: u16 = 3;
pub const IN_R: u16 = 4;
pub const OUT_R: u16 = 5;
pub const UP_R: u16 = 6;
pub const DOWN_R: u16 = 7;
pub const BLINK_L: u16 = 8;
pub const BLINK_R: u16 = 9;

#[inline]
fn clamp(x: f64, a: f64, b: f64) -> f64 {
    max(a, min(b, x))
}
#[inline]
fn lerp(a: f64, b: f64, t: f64) -> f64 {
    a + (b - a) * t
}
/// expressions.ts blinkProfile
#[inline]
pub fn blink_profile(u: f64) -> f64 {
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
/// look.ts rand
#[inline]
fn rand(i: f64) -> f64 {
    let i = (i as i64) as u32;
    let mut x = (i ^ 0x9e37_79b9).wrapping_mul(0x85eb_ca6b);
    x = (x ^ (x >> 13)).wrapping_mul(0xc2b2_ae35);
    (x ^ (x >> 16)) as f64 / 4294967296.0
}

#[derive(Clone, Copy)]
struct Sac {
    from: [f64; 2],
    to: [f64; 2],
    t0: f64,
    ms: f64,
}

/// a look's answer: the head's nod and turn (degrees), the weights (channel, value) in look.ts's order
pub struct LookOut {
    pub nod: f64,
    pub turn: f64,
    pub w: [(u16, f64); 6],
    pub n: usize,
}

#[derive(Clone, Copy)]
pub struct LookAt {
    gaze: [f64; 2],
    head: [f64; 2],
    head_v: [f64; 2],
    sac: Option<Sac>,
    blink_t0: f64,
    seed: f64,
    pub eyes_only: bool,
    /// the head's reach from the limits (look.ts reach): turn, up, down; none: 80, 60, 50
    pub reach: [f64; 3],
}
impl LookAt {
    pub fn new() -> LookAt {
        LookAt { gaze: [0.0; 2], head: [0.0; 2], head_v: [0.0; 2], sac: None, blink_t0: -1.0, seed: 1.0, eyes_only: false, reach: [80.0, 60.0, 50.0] }
    }
    pub fn step(&mut self, now: f64, dt: f64, want: Option<[f64; 2]>) -> LookOut {
        let w = want.unwrap_or([0.0, 0.0]);
        let off = hypot2(w[0] - self.gaze[0], w[1] - self.gaze[1]);
        if self.sac.is_none() && off > max(1.0, PURSUIT * dt * 1.5) {
            let amp = off;
            let ms = 21.0 + 2.2 * amp.abs();
            self.sac = Some(Sac { from: self.gaze, to: w, t0: now, ms });
            let r = rand(self.seed);
            self.seed += 1.0;
            if r < max(0.0, min(1.0, (amp.abs() - 25.0) / 8.0)) {
                self.blink_t0 = now;
            }
        }
        if let Some(s) = self.sac {
            let u = clamp(((now - s.t0) * 1000.0) / s.ms, 0.0, 1.0);
            let k = u * u * (3.0 - 2.0 * u);
            self.gaze = [lerp(s.from[0], s.to[0], k), lerp(s.from[1], s.to[1], k)];
            if u >= 1.0 {
                self.sac = None;
            }
        } else {
            let k = min(1.0, (PURSUIT * dt) / max(1e-6, off));
            self.gaze = [lerp(self.gaze[0], w[0], k), lerp(self.gaze[1], w[1], k)];
        }
        let r = self.reach;
        let (mut hy, mut hp) = (0.0, 0.0);
        if !self.eyes_only {
            let ex = w[0] - clamp(w[0], -EYE_REST, EYE_REST);
            let ep = w[1] - clamp(w[1], -EYE_REST * 0.6, EYE_REST * 0.6);
            hy = clamp(ex, -r[0], r[0]);
            hp = clamp(ep, -r[2], r[1]);
        }
        let om = 4.6 / HEAD_T;
        for (i, goal) in [(0usize, hy), (1usize, hp)] {
            let a = om * om * (goal - self.head[i]) - 2.0 * om * self.head_v[i];
            self.head_v[i] += a * dt;
            self.head[i] += self.head_v[i] * dt;
        }
        let eye_yaw = clamp(self.gaze[0] - self.head[0], -EYE_OUT, EYE_OUT);
        let eye_pitch = clamp(self.gaze[1] - self.head[1], -EYE_DOWN, EYE_UP);
        let mut out = LookOut { nod: -self.head[1], turn: self.head[0], w: [(0, 0.0); 6], n: 0 };
        for left in [true, false] {
            let toward = if eye_yaw > 0.0 { if left { OUT_L } else { IN_R } } else if left { IN_L } else { OUT_R };
            out.w[out.n] = (toward, eye_yaw.abs() / EYE_OUT);
            let ud = if eye_pitch > 0.0 { if left { UP_L } else { UP_R } } else if left { DOWN_L } else { DOWN_R };
            out.w[out.n + 1] = (ud, eye_pitch.abs() / if eye_pitch > 0.0 { EYE_UP } else { EYE_DOWN });
            out.n += 2;
        }
        if self.blink_t0 >= 0.0 {
            let u = now - self.blink_t0;
            if u > 0.26 {
                self.blink_t0 = -1.0;
            } else {
                let b = blink_profile(u);
                out.w[4] = (BLINK_L, b);
                out.w[5] = (BLINK_R, b);
                out.n = 6;
            }
        }
        out
    }
}

/// look.ts dirTo: a point's yaw and pitch (degrees) from `from`, in the frame of `fwd` and `up`
pub fn dir_to(from: &V3, p: &V3, fwd: &V3, up: &V3) -> [f64; 2] {
    let d = [p[0] - from[0], p[1] - from[1], p[2] - from[2]];
    let left = [up[1] * fwd[2] - up[2] * fwd[1], up[2] * fwd[0] - up[0] * fwd[2], up[0] * fwd[1] - up[1] * fwd[0]];
    let f = d[0] * fwd[0] + d[1] * fwd[1] + d[2] * fwd[2];
    let l = d[0] * left[0] + d[1] * left[1] + d[2] * left[2];
    let u = d[0] * up[0] + d[1] * up[1] + d[2] * up[2];
    [(atan2(l, f) * 180.0) / PI, (atan2(u, hypot2(f, l)) * 180.0) / PI]
}
