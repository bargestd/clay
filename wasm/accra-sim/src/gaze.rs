//! Company (25 Dec 2026: "everybody looks down at the table. At a bar people look at each other, talk and laugh"): those
//! who share a table or a stall take turns to speak, and who sits there lifts the head to whoever speaks, or, speaking,
//! to one after another. Who speaks when is worked out from the clock and the stand's key, the same for all of them with
//! nothing told between them. The head goes from wherever the motion they sit in has it (accra-clips look.rs) to the
//! other's eyes, upright, and eases back; it is left alone while a hand is at the face (a glass at the lips, a chin in a
//! hand) and for those on the phone.
use crate::hawk::Stand;
use crate::ped::*;
use crate::util::{hash32, unit};
use crate::{Sim, NONE, N_CLIP, STEP};
use accra_clips::{look, math::*, store::*};

/// one speaks for so long (s), and looks at one of the others for so long
const SPELL: f32 = 4.6;
const GLANCE: f32 = 1.9;
/// how often nobody speaks, a listener looks at who does, a speaker at one of the others
const QUIET: f32 = 0.16;
const LISTENS: f32 = 0.8;
const MEETS: f32 = 0.72;
/// who gestures as they sit is the one speaking so much oftener
const TELLS: f32 = 3.0;
/// the head goes so much of the way (the rest is the motion's own), no further round than this from the way they sit
/// (rad), and not at all to somebody further round than that
const WHOLE: f32 = 0.86;
const ROUND: f32 = 1.2;
const BEHIND: f32 = 1.6;
/// a hand's wrist nearer the head than this (m) is at the face: seen this long before it is (s)
const AT_FACE: f32 = 0.27;
const BEFORE: f32 = 0.45;
/// how quick the eyes go to somebody else, and the head up and back (1/s, two springs that do not overshoot)
const QUICK: f32 = 5.0;
const RISE: f32 = 4.5;
/// the eyes of one who stands (m over their feet, in their own size)
const STANDS: f32 = 1.6;
/// the head's turn as it goes to the picture: three angles of 8 bits (rad a step; src/npc/materials.ts GAZE)
const GAZE: f32 = 0.0123;

#[derive(Clone, Copy, Default)]
pub struct Gaze {
    /// where they look, from the way they sit (rad: left plus, up plus), how much of it the head follows, and how fast
    /// each changes
    at: [f32; 3],
    v: [f32; 3],
    /// the head's turn on top of the motion's: about the neck, down, over to a side; now and at the last snapshot
    pub turn: [f32; 3],
    pub was: [f32; 3],
}
/// the turn as the picture reads it (0: none)
pub fn word(a: [f32; 3]) -> f32 {
    if a.iter().all(|v| v.abs() < GAZE * 0.5) {
        return 0.0;
    }
    a.iter().enumerate().map(|(k, v)| (((v / GAZE).round() as i32 + 128).clamp(1, 255) as u32) << (8 * k)).sum::<u32>() as f32
}

#[derive(Clone)]
pub struct Looks { of: [u8; N_CLIP], at: Vec<[[f32; look::N]; look::AT]>, mean: Vec<V> }
impl Default for Looks { fn default() -> Self { Looks { of: [u8::MAX; N_CLIP], at: Vec::new(), mean: Vec::new() } } }

impl Looks {
    pub fn set(&mut self, v: &[f32]) {
        *self = Looks::default();
        for q in v.chunks_exact(look::CLIP) {
            let k = q[0] as usize;
            if k >= N_CLIP {
                continue;
            }
            self.of[k] = self.at.len() as u8;
            let a: [[f32; look::N]; look::AT] = core::array::from_fn(|j| core::array::from_fn(|n| q[1 + j * look::N + n]));
            self.mean.push(core::array::from_fn(|n| a.iter().map(|s| s[4 + n]).sum::<f32>() / look::AT as f32));
            self.at.push(a);
        }
    }
    fn has(&self, k: u8) -> Option<usize> {
        let q = self.of[k as usize];
        (q != u8::MAX).then_some(q as usize)
    }
    /// the head's turn and how near a hand is, `u` of a round in (0 to 1)
    fn at(&self, k: usize, u: f32) -> (Q, f32) {
        let f = u.rem_euclid(1.0) * look::AT as f32;
        let (a, t) = (f as usize % look::AT, f.fract());
        let (p, q) = (&self.at[k][a], &self.at[k][(a + 1) % look::AT]);
        (nlerp([p[0], p[1], p[2], p[3]], [q[0], q[1], q[2], q[3]], t), p[7].min(q[7]))
    }
}

/// a spring that comes to rest without going past
fn ease(x: &mut f32, v: &mut f32, to: f32, w: f32) {
    *v += (w * w * (to - *x) - 2.0 * w * *v) * STEP;
    *x += *v * STEP;
}

impl Sim {
    /// how far through a round of their motion somebody is at `t` (0 to 1)
    fn round_at(&self, i: usize, t: f32) -> f32 {
        let (p, len) = (&self.p, self.clip[self.p.clip[i] as usize][1]);
        if self.clip_is[p.clip[i] as usize].0 & F_SIPS != 0 {
            (crate::out::sip(t, p.seed[i], len, p.clip_rate[i]) / len as f64).rem_euclid(1.0) as f32
        } else {
            ((t - p.clip_t0[i]) * p.clip_rate[i] * 30.0 / len).rem_euclid(1.0)
        }
    }
    /// somebody's eyes (east, north, up)
    fn eyes(&self, i: usize) -> [f32; 3] {
        let p = &self.p;
        let (sn, c, size) = (p.h[i].sin(), p.h[i].cos(), p.scale[i]);
        let e = match self.looks.has(p.clip[i]) {
            Some(k) => {
                let (m, mid) = (self.looks.mean[k], self.mids.get((self.var_row[p.variant[i] as usize] / self.rows).round() as usize).copied().unwrap_or(0.95));
                [m[0], m[1] + mid, m[2]]
            }
            None => [0.0, STANDS, 0.08],
        };
        // (ahead of them is (sin, -cos), to their left (cos, sin))
        [p.x[i] + (sn * e[2] + c * e[0]) * size, p.y[i] + (-c * e[2] + sn * e[0]) * size, p.z[i] + e[1] * size]
    }
    /// whom somebody at stand `s` looks at now
    fn looks_at(&self, i: usize, s: &Stand) -> Option<usize> {
        let on_phone = |j: usize| self.clip_is[self.p.clip[j] as usize].0 & F_PROP != 0;
        if on_phone(i) {
            return None;
        }
        let seed = self.p.seed[i];
        // (each a little after the turn changes)
        let t = self.t + unit(hash32(s.key)) * 60.0 - 0.1 - 0.55 * unit(hash32(seed ^ 0x6A7E));
        let turn = hash32(s.key ^ hash32((t / SPELL).floor() as i32 as u32 ^ 0x6A7E_0001));
        if unit(turn) < QUIET {
            return None;
        }
        let there = || s.who.iter().filter(|&&j| j != NONE).map(|&j| j as usize);
        let says = |j: usize| if on_phone(j) { 0.0 } else if self.clip_is[self.p.clip[j] as usize].1 & WITH != 0 { TELLS } else { 1.0 };
        let mut at = unit(hash32(turn ^ 1)) * there().map(says).sum::<f32>();
        let speaker = there().find(|&j| { at -= says(j); at < 0.0 && says(j) > 0.0 })?;
        if speaker != i {
            return (unit(hash32(turn ^ seed)) < LISTENS).then_some(speaker);
        }
        let g = hash32(seed ^ hash32((t / GLANCE).floor() as i32 as u32));
        let n = there().count() - 1;
        if n == 0 || unit(g) > MEETS {
            return None;
        }
        there().filter(|&j| j != i).nth(hash32(g) as usize % n)
    }

    /// a step of one who sits at a stand
    pub(crate) fn step_seated(&mut self, i: usize) {
        let Some(k) = self.looks.has(self.p.clip[i]) else { return };
        let at = self.p.spot[i];
        if at == NONE {
            return;
        }
        let s = &self.hk.stands[at as usize];
        let mut to = None;
        if s.who.iter().filter(|&&j| j != NONE).count() > 1 && self.looks.at(k, self.round_at(i, self.t)).1 > AT_FACE && self.looks.at(k, self.round_at(i, self.t + BEFORE)).1 > AT_FACE {
            to = self.looks_at(i, s).and_then(|j| {
                let (a, b) = (self.eyes(i), self.eyes(j));
                let (d, sn, c) = ([b[0] - a[0], b[1] - a[1], b[2] - a[2]], self.p.h[i].sin(), self.p.h[i].cos());
                let (ahead, left) = (d[0] * sn - d[1] * c, d[0] * c + d[1] * sn);
                let y = left.atan2(ahead);
                (y.abs() < BEHIND).then(|| [y.clamp(-ROUND, ROUND), (d[2] / ahead.hypot(left).max(0.2)).atan().clamp(-0.5, 0.6)])
            });
        }
        let mut g = self.p.gaze[i];
        if g.at[2] < 0.004 && to.is_none() {
            // (at rest: nothing to work out, nothing for the picture to turn)
            self.p.gaze[i] = Gaze { was: g.was, ..Gaze::default() };
            return;
        }
        if let Some(q) = to {
            if g.at[2] < 0.02 {
                (g.at[0], g.at[1], g.v[0], g.v[1]) = (q[0], q[1], 0.0, 0.0);
            }
            let ([y, u, _], [vy, vu, _]) = (&mut g.at, &mut g.v);
            ease(y, vy, q[0], QUICK);
            ease(u, vu, q[1], QUICK);
        }
        ease(&mut g.at[2], &mut g.v[2], if to.is_some() { WHOLE } else { 0.0 }, RISE);
        // from where the motion has the head now to upright and facing there: its turn about the up, the side and the front
        let (q, _) = self.looks.at(k, self.round_at(i, self.t));
        let ((sy, cy), (su, cu)) = (g.at[0].sin_cos(), g.at[1].sin_cos());
        let r = qinv(q);
        let (x, up, z) = (qv(r, [cy, 0.0, -sy]), qv(r, [-sy * su, cu, -cy * su]), qv(r, [sy * cu, su, cy * cu]));
        let w = g.at[2].clamp(0.0, 1.0);
        g.turn = [(z[0].atan2(z[2]) * w).clamp(-1.3, 1.3), ((-z[1]).clamp(-1.0, 1.0).asin() * w).clamp(-0.9, 0.9), (x[1].atan2(up[1]) * w).clamp(-0.6, 0.6)];
        self.p.gaze[i] = g;
    }
}

/// somebody with company, for the checks (examples/sitcheck.rs): their clip, where in it, the head's turn, how much of the
/// way it goes, and from their eyes to those they look at (left, up, ahead of the way they sit; m), if at anybody
#[derive(Clone, Copy, Debug)]
pub struct Looker { pub who: usize, pub clip: u8, pub u: f32, pub turn: [f32; 3], pub w: f32, pub to: Option<V>, pub free: bool }
impl Sim {
    /// how many places say somebody is there who is not, and people at a stand that no place of it knows of
    pub fn places_wrong(&self) -> usize {
        let p = &self.p;
        let ghosts = self.hk.stands.iter().enumerate().flat_map(|(k, s)| s.who.iter().map(move |&j| (k, j))).filter(|&(k, j)| j != NONE && !(p.alive[j as usize] && p.kind[j as usize] == K_STALL && p.spot[j as usize] == k as u32)).count();
        ghosts + (0..p.hi).filter(|&i| p.alive[i] && p.kind[i] == K_STALL && p.spot[i] != NONE && self.hk.stands[p.spot[i] as usize].who.iter().filter(|&&j| j == i as u32).count() != 1).count()
    }
    pub fn lookers(&self) -> Vec<Looker> {
        let p = &self.p;
        (0..p.hi).filter(|&i| p.alive[i] && p.kind[i] == K_STALL && p.spot[i] != NONE && self.looks.has(p.clip[i]).is_some())
            .filter(|&i| self.hk.stands[p.spot[i] as usize].who.iter().filter(|&&j| j != NONE).count() > 1)
            .map(|i| {
                let k = self.looks.has(p.clip[i]).unwrap();
                let to = self.looks_at(i, &self.hk.stands[p.spot[i] as usize]).map(|j| {
                    let (a, b, (sn, c)) = (self.eyes(i), self.eyes(j), p.h[i].sin_cos());
                    let d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
                    [d[0] * c + d[1] * sn, d[2], d[0] * sn - d[1] * c]
                });
                Looker { who: i, clip: p.clip[i], u: self.round_at(i, self.t), turn: p.gaze[i].turn, w: p.gaze[i].at[2], to, free: self.looks.at(k, self.round_at(i, self.t)).1 > AT_FACE }
            }).collect()
    }
}
