//! Clay's street clips as Adam plays them (src/human/rig/clips.ts poseAt, unscale; retarget.ts contactsOf, legLength,
//! ClipPlayer). The frames themselves come from the wrapper as clips.ts `frame` gives them (each frame's matrices read
//! from the pack's half floats, made pure turns again), once a page; a clip's contacts are found once a page for
//! every person (TypeScript finds them once a person: the same numbers, as they are the rig's own and not a body's).
use crate::ik::{clamp_pose, Limits, Solver, LIMITED};
use crate::jsmath::{hypot2, hypot3, max, min};
use crate::m3::*;
use crate::pose::*;

pub const FPS: f64 = 30.0;

#[derive(Clone, Copy)]
pub struct Clip {
    pub row: usize,
    pub len: usize,
    pub stride: f64,
    /// kind 'loop'
    pub looped: bool,
}
/// a foot on the ground from frame `from` to `to` (retarget.ts Contact; foot 0 left, 1 right)
#[derive(Clone, Copy)]
pub struct Contact {
    pub foot: u8,
    pub from: f64,
    pub to: f64,
}

pub struct ClipSet {
    pub clips: Vec<Clip>,
    /// every frame's 18 matrices (12 each), unscaled, by row
    pub frames: Vec<f32>,
    /// the rig's rest joints (clips.ts Clips.rest)
    pub rest: Body,
    /// each clip's contacts, found when it is first played (`ensure`)
    pub contacts: Vec<Option<Vec<Contact>>>,
    cache: TurnCache,
}

/// clips.ts unscale: each bone's 3 × 3 made orthonormal by rows
pub fn unscale(m: &mut [f32]) {
    for b in 0..NB {
        let o = b * 12;
        let mut x = [m[o] as f64, m[o + 1] as f64, m[o + 2] as f64];
        let mut y = [m[o + 4] as f64, m[o + 5] as f64, m[o + 6] as f64];
        let or1 = |h: f64| if h == 0.0 || h.is_nan() { 1.0 } else { h };
        let lx = or1(hypot3(x[0], x[1], x[2]));
        for v in x.iter_mut() {
            *v /= lx;
        }
        let d = x[0] * y[0] + x[1] * y[1] + x[2] * y[2];
        for i in 0..3 {
            y[i] -= d * x[i];
        }
        let ly = or1(hypot3(y[0], y[1], y[2]));
        for v in y.iter_mut() {
            *v /= ly;
        }
        let z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
        for i in 0..3 {
            m[o + i] = x[i] as f32;
            m[o + 4 + i] = y[i] as f32;
            m[o + 8 + i] = z[i] as f32;
        }
    }
}

impl ClipSet {
    pub fn new(info: &[f64], frames: Vec<f32>, rest: &[f64]) -> ClipSet {
        let clips: Vec<Clip> = info.chunks_exact(4).map(|c| Clip { row: c[0] as usize, len: c[1] as usize, stride: c[2], looped: c[3] != 0.0 }).collect();
        let n = clips.len();
        ClipSet { clips, frames, rest: Body::new(rest), contacts: vec![None; n], cache: TurnCache::new() }
    }
    /// a clip's contacts found, if they are not yet (when it is played: never in a step)
    pub fn ensure(&mut self, c: usize) {
        if self.contacts[c].is_none() {
            let mut cache = std::mem::replace(&mut self.cache, TurnCache::new());
            let k = self.contacts_of(c, &mut cache);
            self.cache = cache;
            self.contacts[c] = Some(k);
        }
    }
    /// clips.ts poseAt: time `t` of a clip as a pose on the rig, its two nearest frames blended, looped or held
    pub fn pose_at(&self, c: usize, t: f64, looped: bool) -> Pose {
        let clip = &self.clips[c];
        let len = clip.len as f64;
        let mut fr = t * FPS;
        fr = if looped { ((fr % len) + len) % len } else { max(0.0, min(len - 1.0, fr)) };
        let f0 = fr.floor();
        let f1 = if f0 + 1.0 >= len { if looped { 0.0 } else { f0 } } else { f0 + 1.0 };
        let k = fr - f0;
        let row = |f: f64| clip.row + max(0.0, min(len - 1.0, f)) as usize;
        let a = &self.frames[row(f0) * NB * 12..][..NB * 12];
        let b = &self.frames[row(f1) * NB * 12..][..NB * 12];
        let mut m = [0.0f32; NB * 12];
        for i in 0..NB * 12 {
            m[i] = (a[i] as f64 * (1.0 - k) + b[i] as f64 * k) as f32;
        }
        unscale(&mut m);
        pose_of(&m, &self.rest.h0)
    }
    /// retarget.ts rootAt: how far the root has travelled at frame `f`, the stride times `k` a cycle
    #[inline]
    pub fn root_at(&self, c: usize, f: f64, k: f64) -> V3 {
        let clip = &self.clips[c];
        [0.0, 0.0, (clip.stride * k * f) / clip.len as f64]
    }

    /// retarget.ts contactsOf: where an ankle is low and still on the ground as the clip travels
    fn contacts_of(&self, c: usize, cache: &mut TurnCache) -> Vec<Contact> {
        let clip = self.clips[c];
        let looped = clip.looped;
        let n = clip.len;
        let ctl = Controls { list: Vec::new() };
        let mut ank: [Vec<V3>; 2] = [Vec::with_capacity(n), Vec::with_capacity(n)];
        for f in 0..n {
            let p = self.pose_at(c, f as f64 / FPS, looped);
            let mut m = [0.0f32; NB * 12];
            pose_matrices(&ctl, &self.rest, &p, cache, &mut m);
            for (i, ft) in [FOOT_L, FOOT_R].into_iter().enumerate() {
                let j = moved(&m, ft, &self.rest.h0[ft]);
                let r = self.root_at(c, f as f64, 1.0);
                ank[i].push([j[0] + r[0], j[1] + r[1], j[2] + r[2]]);
            }
        }
        let mut out = Vec::new();
        let speed = (clip.stride / n as f64) * FPS;
        for (ft, a) in ank.iter().enumerate() {
            let mut low = f64::INFINITY;
            for p in a {
                low = min(low, p[1]);
            }
            let mut on: Vec<bool> = (0..n).map(|f| {
                let p = a[f];
                let q = if f + 1 < n { a[f + 1] } else if looped { [a[0][0], a[0][1], a[0][2] + clip.stride] } else { a[f] };
                let v = hypot2(q[0] - p[0], q[2] - p[2]) * FPS;
                p[1] < low + 0.03 && v < max(0.15, speed / 3.0)
            }).collect();
            // (a gap of one frame closed)
            for f in 0..n {
                if !on[f] && on[(f + n - 1) % n] && on[(f + 1) % n] && (looped || (f > 0 && f < n - 1)) {
                    on[f] = true;
                }
            }
            // runs, a loop's last joined to its first
            let mut runs: Vec<(usize, usize)> = Vec::new();
            for f in 0..n {
                if on[f] && (if f == 0 { !(looped && on[n - 1]) } else { !on[f - 1] }) {
                    let mut e = f;
                    while e + 1 < f + n && on[(e + 1) % n] && (looped || e + 1 < n) {
                        e += 1;
                    }
                    runs.push((f, e));
                }
            }
            if looped && on.iter().all(|&x| x) {
                runs.clear();
                runs.push((0, n - 1));
            }
            for (s, e) in runs {
                if e - s + 1 >= 3 {
                    out.push(Contact { foot: ft as u8, from: s as f64, to: e as f64 });
                }
            }
        }
        out
    }
}

/// a's leg (retarget.ts legLength): hip joint to knee, knee to ankle, the ankle's height, both sides' mean
pub fn leg_length(r: &[V3]) -> f64 {
    let mut s = 0.0;
    for [t, k, f] in [[11usize, 12, 13], [14, 15, 16]] {
        s += len(&sub(&r[k], &r[t])) + len(&sub(&r[f], &r[k])) + r[f][1];
    }
    s / 2.0
}

/// the frames a lock blends in and out over (retarget.ts ramp)
#[inline]
fn ramp(k: &Contact) -> f64 {
    min(2.0, (k.to - k.from) / 4.0)
}

/// where each recent contact's ankle came down (retarget.ts ClipPlayer.held: a few kept, the oldest dropped)
pub struct Held {
    key: [(u32, u8, u64); 16],
    val: [V3; 16],
    n: usize,
    next: usize,
}
impl Held {
    pub fn new() -> Held {
        Held { key: [(0, 0, 0); 16], val: [[0.0; 3]; 16], n: 0, next: 0 }
    }
    pub fn clear(&mut self) {
        self.n = 0;
        self.next = 0;
    }
    fn get(&self, k: (u32, u8, u64)) -> Option<V3> {
        (0..self.n).find(|&i| self.key[i] == k).map(|i| self.val[i])
    }
    fn put(&mut self, k: (u32, u8, u64), v: V3) {
        self.key[self.next] = k;
        self.val[self.next] = v;
        self.next = (self.next + 1) & 15;
        self.n = (self.n + 1).min(16);
    }
}

/// a clip played on a person (retarget.ts ClipPlayer): its legs' ratio, its limits, its ankles held
pub struct Player<'a, 'b> {
    pub set: &'a ClipSet,
    pub solver: Solver<'b>,
    pub ratio: f64,
    pub limits: Option<&'a Limits>,
    pub held: &'b mut Held,
}
impl Player<'_, '_> {
    #[inline]
    pub fn root_at(&self, c: usize, fr: f64) -> V3 {
        self.set.root_at(c, fr, self.ratio)
    }
    /// the clip's pose at frame `fr` on this body, scaled and limited, unlocked
    pub fn free(&mut self, c: usize, fr: f64) -> Pose {
        let mut p = self.set.pose_at(c, fr / FPS, self.set.clips[c].looped);
        p.at = [p.at[0] * self.ratio, p.at[1] * self.ratio, p.at[2] * self.ratio];
        if let Some(l) = self.limits {
            clamp_pose(self.solver.ctl, &mut p, l, &LIMITED, &self.solver.body.h0);
        }
        p
    }
    /// an ankle's place in the world at frame `fr`, unlocked
    fn ankle(&mut self, c: usize, fr: f64, foot: usize) -> V3 {
        let p = self.free(c, fr);
        let m = self.solver.matrices(&p);
        let j = moved(&m, foot, &self.solver.body.h0[foot]);
        let r = self.root_at(c, fr);
        [j[0] + r[0], j[1] + r[1], j[2] + r[2]]
    }
    /// the clip at time `t` (s) on this body, its feet held through their contacts
    pub fn sample(&mut self, c: usize, t: f64, foot_lock: bool) -> Pose {
        let fr = t * FPS;
        let root = self.root_at(c, fr);
        let mut pose = self.free(c, fr);
        if !foot_lock {
            return pose;
        }
        let set = self.set;
        let n = set.clips[c].len as f64;
        let cyc = (fr / n).floor();
        let u = fr - cyc * n;
        for k in set.contacts[c].as_deref().unwrap_or(&[]).iter() {
            let start = if u >= k.from && u <= k.to {
                cyc * n + k.from
            } else if u + n >= k.from && u + n <= k.to {
                (cyc - 1.0) * n + k.from
            } else {
                continue;
            };
            let into = fr - start;
            let left = k.to - k.from - into;
            let rk = ramp(k);
            let w = min(min(1.0, into / rk), left / rk);
            if w <= 0.0 {
                continue;
            }
            let foot = if k.foot == 0 { FOOT_L } else { FOOT_R };
            // (the key as retarget.ts's string: the clip, the foot, the start; `${start}` is the same for −0 and 0)
            let hk = (c as u32, k.foot, if start == 0.0 { 0 } else { start.to_bits() });
            let held = match self.held.get(hk) {
                Some(h) => h,
                None => {
                    let h = self.ankle(c, start, foot);
                    self.held.put(hk, h);
                    h
                }
            };
            let target = [held[0] - root[0], held[1] - root[1], held[2] - root[2]];
            let limb = crate::ik::LIMBS[if k.foot == 0 { 2 } else { 3 }];
            self.solver.solve_limb(&mut pose, &limb, &target, None, w, self.limits);
        }
        pose
    }
}
