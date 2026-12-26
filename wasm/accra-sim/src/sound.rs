//! The street's vehicles heard from the camera (Quality.engineVoices, engineReach): after a step, the loudest few
//! within reach, each kept in the same slot while it is heard (so its voice on the audio thread goes on), written as
//! engine records (wasm/accra-audio layout.rs, src/sound/bus.ts): who, what, how fast and how hard it pulls, how far,
//! from which side, how fast it comes or goes, whether it brakes, and how near the edge of what is heard.
//!
//! Cost: a pass over the live vehicles (the preset's cap, never the city) with a squared distance each, and for those
//! in reach a score and an insertion into a list of at most twelve; nothing allocated. Off (no voices): not called.

use crate::out::{H_EVENT, H_EVENTS};
use crate::veh::VF_BRAKE;
use crate::{Sim, M_BUS, M_MOTO, M_TROTRO, M_TRUCK};

pub const SND_CAP: usize = 12;
pub const SND_REC: usize = 12;
/// (the record's fields: wasm/accra-audio layout.rs E_*)
const E_ID: usize = 0;
const E_KIND: usize = 1;
const E_SEED: usize = 2;
const E_SPEED: usize = 3;
const E_ACC: usize = 4;
const E_DIST: usize = 7;
const E_PAN: usize = 8;
const E_RADIAL: usize = 9;
const E_FLAGS: usize = 10;
const E_FADE: usize = 11;
const EF_BRAKE: f32 = 8.0;
/// a horn on the bus: how far, from which side, its seed (24 bits), how long after the step (s), the vehicle's kind; and how far one is heard (m)
pub const SHOT: usize = 5;
const EAR: f64 = 250.0;
/// a vehicle already heard keeps its slot unless one this much louder wants it
const KEEP: f32 = 1.6;

/// how long a vector is, as JavaScript's Math.hypot adds it up (over its greatest, what each sum loses taken off the next)
fn long(v: [f64; 3]) -> f64 {
    let m = v.iter().fold(0.0f64, |m, c| m.max(c.abs()));
    if m == 0.0 { return 0.0; }
    let (mut sum, mut lost) = (0.0f64, 0.0f64);
    for c in v {
        let n = c.abs() / m;
        let (add, was) = (n * n - lost, sum);
        sum = was + add;
        lost = (sum - was) - add;
    }
    sum.sqrt() * m
}

pub struct Sound {
    pub k: usize,
    pub reach: f32,
    pub out: [f32; SND_CAP * SND_REC],
    /// the step's horns (`horns`)
    pub shots: Vec<f32>,
    /// per slot: the vehicle (index + 1, 0 free), when it was born (an index reused is someone else), its speed last
    /// time, its acceleration eased
    veh: [u32; SND_CAP],
    born: [f32; SND_CAP],
    v0: [f32; SND_CAP],
    acc: [f32; SND_CAP],
    id: [u32; SND_CAP],
    ids: u32,
    best: [(f32, u32); SND_CAP],
    t: f32,
}

impl Sound {
    pub fn new() -> Sound {
        Sound {
            k: 0, reach: 0.0, out: [0.0; SND_CAP * SND_REC], shots: Vec::with_capacity(8 * 3 * SHOT), veh: [0; SND_CAP], born: [0.0; SND_CAP], v0: [0.0; SND_CAP],
            acc: [0.0; SND_CAP], id: [0; SND_CAP], ids: 0, best: [(0.0, 0); SND_CAP], t: 0.0,
        }
    }
}

impl Sim {
    /// The horns of the snapshot just written (east, north, height, voice each), heard from the camera. The voice's two low bits are the
    /// vehicle's kind, those above the pattern its driver chose (mind.rs horn_voice): a tap; two taps; a long one, as three overlapping
    pub(crate) fn horns(&mut self) {
        let (c, o, s) = (&self.cam, &self.out, &mut self.snd);
        s.shots.clear();
        let (fx, fy) = (c.fx as f64, c.fy as f64);
        let fl = long([fx, fy, 0.0]);
        let fl = if fl == 0.0 { 1.0 } else { fl };
        let (rx, ry) = (fy / fl, -fx / fl);
        for e in o[H_EVENT..].chunks_exact(4).take(o[H_EVENTS] as usize) {
            let (dx, dy, dz) = (e[0] as f64 - c.x as f64, e[1] as f64 - c.y as f64, e[2] as f64 - c.z as f64);
            let d = long([dx, dy, dz]).max(0.5);
            if !(d < EAR) { continue; }
            let (v, pan) = (e[3] as i32, (dx * rx + dy * ry) / d);
            let seed = (e[0] as f64 * 7919.0 + e[1] as f64 * 104729.0) as i64 as i32;
            let (n, gap) = match v >> 2 { 0 => (1, 0.0), 1 => (2, 0.28), _ => (3, 0.3) };
            for r in 0..n { s.shots.extend_from_slice(&[d as f32, pan as f32, (seed.wrapping_add(r) & 0xff_ffff) as f32, r as f32 * gap, (v & 3) as f32]); }
        }
    }

    /// the engine records for where the camera is now
    pub(crate) fn sound_pass(&mut self) {
        let (k, reach) = (self.snd.k.min(SND_CAP), self.snd.reach);
        if k == 0 {
            return;
        }
        let dt = (self.t - self.snd.t).clamp(0.0, 0.5);
        self.snd.t = self.t;
        let c = self.cam;
        let r2 = reach * reach;
        let v = &self.v;
        // the loudest k: louder kinds and those pulling count for more, held ones a little for staying
        let mut n = 0usize;
        for i in 0..v.hi {
            if !v.alive[i] {
                continue;
            }
            let (dx, dy, dz) = (v.x[i] - c.x, v.y[i] - c.y, v.z[i] - c.z);
            let d2 = dx * dx + dy * dy + dz * dz;
            if d2 > r2 {
                continue;
            }
            let kind = v.kind[i];
            let loud = match kind {
                M_TRUCK => 1.6,
                M_BUS => 1.4,
                M_TROTRO => 1.3,
                M_MOTO => 1.2,
                _ => 1.0,
            } * (0.5 + (v.v[i] / 8.0).min(1.0));
            let held = self.snd.veh.iter().any(|&s| s == i as u32 + 1);
            let score = loud / d2.max(16.0) * if held { KEEP } else { 1.0 };
            // (insert into the list, loudest first)
            if n < k || score > self.snd.best[n - 1].0 {
                let mut j = if n < k { n } else { n - 1 };
                while j > 0 && self.snd.best[j - 1].0 < score {
                    self.snd.best[j] = self.snd.best[j - 1];
                    j -= 1;
                }
                self.snd.best[j] = (score, i as u32);
                if n < k {
                    n += 1;
                }
            }
        }
        let s = &mut self.snd;
        // slots whose vehicle is no longer among them: freed
        for slot in 0..SND_CAP {
            let who = s.veh[slot];
            if who == 0 {
                continue;
            }
            let i = (who - 1) as usize;
            let kept = slot < k && i < v.hi && v.alive[i] && v.born[i] == s.born[slot] && s.best[..n].iter().any(|b| b.1 as usize == i);
            if !kept {
                s.veh[slot] = 0;
            }
        }
        // the new ones into free slots
        for b in 0..n {
            let i = s.best[b].1 as usize;
            if s.veh[..k].iter().any(|&w| w as usize == i + 1) {
                continue;
            }
            if let Some(slot) = (0..k).find(|&q| s.veh[q] == 0) {
                s.veh[slot] = i as u32 + 1;
                s.born[slot] = v.born[i];
                s.v0[slot] = v.v[i];
                s.acc[slot] = 0.0;
                s.ids = (s.ids + 1) & 0xff_ffff;
                s.id[slot] = s.ids.max(1);
            }
        }
        // the records
        let len = (c.fx * c.fx + c.fy * c.fy).sqrt().max(1e-4);
        let (rx, ry) = (c.fy / len, -c.fx / len);
        for slot in 0..SND_CAP {
            let o = &mut s.out[slot * SND_REC..(slot + 1) * SND_REC];
            let who = s.veh[slot];
            if who == 0 {
                o[E_ID] = 0.0;
                continue;
            }
            let i = (who - 1) as usize;
            let (dx, dy, dz) = (v.x[i] - c.x, v.y[i] - c.y, v.z[i] - c.z);
            let d = (dx * dx + dy * dy + dz * dz).sqrt().max(0.1);
            let speed = v.v[i];
            if dt > 0.0 {
                let a = (speed - s.v0[slot]) / dt;
                s.acc[slot] += (a - s.acc[slot]) * 0.5;
                s.v0[slot] = speed;
            }
            // its way: three's yaw (veh.rs: +Z along travel, X east, Z south)
            let (sh, ch) = v.h[i].sin_cos();
            let (vx, vy) = (sh * speed - c.vx, -ch * speed - c.vy);
            o[E_ID] = s.id[slot] as f32;
            o[E_KIND] = v.kind[i] as f32;
            o[E_SEED] = (v.seed[i] & 0xff_ffff) as f32;
            o[E_SPEED] = speed;
            o[E_ACC] = s.acc[slot];
            o[E_DIST] = d;
            o[E_PAN] = (dx * rx + dy * ry) / d;
            o[E_RADIAL] = (dx * vx + dy * vy) / d;
            o[E_FLAGS] = if v.flags[i] & VF_BRAKE != 0 { EF_BRAKE } else { 0.0 };
            o[E_FADE] = ((reach - d) / (0.25 * reach)).clamp(0.0, 1.0);
        }
    }
}
