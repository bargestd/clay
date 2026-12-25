//! What the street's people, their dogs and the quads touch the ground with, written down for the shore's sand
//! (wasm/accra-touch; read by src/workers/shore.worker.ts). Nobody is posed for it: a clip's footfalls are known
//! (accra-touch steps.rs, baked from the clips), so a foot comes down where and when the shader (src/npc/materials.ts)
//! draws it: between two snapshots a body goes straight from one place to the other while its clip runs on.
//!
//! Cost: one compare a step until the page sets a window (Quality.shorePrints); then a distance a person, and for those
//! in the window two or three compares, and a sine and a cosine only when a foot comes down.
use crate::ped::{K_STRAY, PF_DOG, PF_GAME};
use crate::rides::RIDE_CAP;
use crate::util::{hash32, turn, unit};
use crate::{Sim, N_CLIP};
use accra_touch::steps::{between, find, place, Clip};
use accra_touch::{kind, sole_press, Touch, Track, Writer, BY_STREET, FLAT, FOOT, HIND, LEFT, LEATHER, MID, PAW, QUAD, RUN, SHOE, TRAINER, WHEEL};
use wasm_bindgen::prelude::*;

/// a dog's paws from its middle, left ones first of each pair (m, a dog of size 1: people.json `dog.pivots`), when in a
/// stride each stands under its hip (legs in diagonal pairs), how far a stride takes it, and a paw's length
const PAWS: [(f32, f32, f32, u32); 4] = [(0.085, 0.20, 0.0, LEFT), (-0.085, 0.20, 0.5, 0), (0.08, -0.24, 0.5, LEFT | HIND), (-0.08, -0.24, 0.0, HIND)];
const DOG_STRIDE: f32 = core::f32::consts::TAU / 6.6;
const DOG_PAW: f32 = 0.055;
/// a quad's tyres: half between their middles, half between the axles (rides.rs AXLE), their width (m), what they press
/// the ground with (kPa: balloon tyres, a fifth of a car's)
const QUAD_X: f32 = 0.40;
const QUAD_Z: f32 = 0.70;
const QUAD_TYRE: f32 = 0.25;
const QUAD_KPA: f32 = 25.0;

pub struct Touching {
    pub w: Writer,
    /// the clips whose footfalls are known, and those whose feet stand all through
    clips: [Option<&'static Clip>; N_CLIP],
    stands: [bool; N_CLIP],
    /// by person: the clip they were in at the last look and 1 more (0: not looked at then), the frame of it looked to
    /// (their pace changing moves the clip's start, and what lay between would be passed over or seen twice), and how
    /// far their dog has gone (strides)
    seen: Vec<u8>,
    upto: Vec<f32>,
    gone: Vec<f32>,
    tracks: [[Track; 4]; RIDE_CAP],
}

impl Touching {
    pub fn new() -> Touching {
        Touching { w: Writer::new(BY_STREET), clips: [None; N_CLIP], stands: [false; N_CLIP], seen: Vec::new(), upto: Vec::new(), gone: Vec::new(), tracks: [[Track::default(); 4]; RIDE_CAP] }
    }
}

impl Sim {
    /// The marks between the last snapshot and this one, before it is written (out.rs moves everyone's last place on).
    /// Their times are from the last snapshot's, which is what the picture shows as this one arrives.
    pub(crate) fn touches(&mut self) {
        if !self.touch.w.on() {
            return;
        }
        let (p, q) = (&self.p, &mut self.touch);
        let (t0, t1) = (self.t - self.span, self.t);
        for i in 0..p.hi {
            if !p.alive[i] || p.flags[i] & PF_GAME != 0 || !q.w.near(p.x[i] as f64, -p.y[i] as f64) {
                q.seen[i] = 0;
                continue;
            }
            let at = |u: f32| ((p.ox[i] + (p.x[i] - p.ox[i]) * u) as f64, -(p.oy[i] + (p.y[i] - p.oy[i]) * u) as f64, p.oz[i] + (p.z[i] - p.oz[i]) * u, p.oh[i] + turn(p.oh[i], p.h[i]) * u);
            let stray = p.kind[i] == K_STRAY;
            if stray || p.flags[i] & PF_DOG != 0 {
                // (half a metre to its owner's left and a leash ahead: out.rs)
                let (ds, side, on) = if stray { (p.scale[i], 0.0, 0.0) } else { (0.75 + 0.35 * unit(hash32(p.seed[i] ^ 0xD06)), 0.5, 0.95) };
                let far = (p.x[i] - p.ox[i]).hypot(p.y[i] - p.oy[i]);
                let (a, stride) = (q.gone[i], DOG_STRIDE * ds.max(0.3));
                let b = a + far / stride;
                for (px, pz, ph, fl) in PAWS {
                    let mark = (a - ph).floor() + 1.0 + ph;
                    if far > 1e-4 && mark <= b {
                        let u = (mark - a) / (b - a);
                        let (x, z, y, h) = at(u);
                        let (s, c) = h.sin_cos();
                        let (lx, lz) = (px * ds + side, pz * ds + on);
                        q.w.push(x + (lx * c + lz * s) as f64, z + (lz * c - lx * s) as f64, Touch { y, dir: h, t: u * self.span,
                            kind: kind(PAW, DOG_PAW * ds, fl, 0, i as u32), press: 30.0, ..Touch::default() });
                    }
                }
                q.gone[i] = b.fract();
                if stray {
                    continue;
                }
            }
            let c = p.clip[i] as usize;
            let was = std::mem::replace(&mut q.seen[i], c as u8 + 1);
            let Some(clip) = q.clips[c] else { continue };
            // the shoe: open ones are flat soles; a child's are as much shorter as the child
            let k = p.scale[i].max(0.5) * self.var_stride[p.variant[i] as usize];
            let shape = if (p.look[i] as u32 >> 9) & crate::ped::O_OPEN != 0 { FLAT } else { match self.var_shoe[p.variant[i] as usize] { 1 => LEATHER, 2 => FLAT, _ => TRAINER } };
            let size = SHOE * p.scale[i] * if self.var_f[p.variant[i] as usize] != 0 { 0.9 } else { 1.0 };
            let v = p.speed[i];
            let mut mark = |s: &accra_touch::steps::Fall, u: f32, press: f32| {
                let (x, z, y, h) = at(u);
                let (x, z, dir) = place(s, x, z, h, k, MID * p.scale[i]);
                let fl = if s.foot == 0 { LEFT } else { 0 } | if v > 2.4 { RUN } else { 0 };
                q.w.push(x, z, Touch { y, dir, t: u * self.span, kind: kind(FOOT, size, fl, shape, i as u32), press, ..Touch::default() });
            };
            if q.stands[c] {
                // (somebody who stands marks as they come to: not again each time the clip comes round)
                if was != c as u8 + 1 {
                    clip.falls.iter().for_each(|s| mark(s, 1.0, sole_press(0.0, 0.0)));
                }
                continue;
            }
            let (rate, len) = (p.clip_rate[i] * 30.0, clip.len as f32);
            let (mut a, b) = ((t0 - p.clip_t0[i]) * rate, (t1 - p.clip_t0[i]) * rate);
            if was == c as u8 + 1 {
                let d = q.upto[i] - a;
                let d = d - (d / len).round() * len;
                if d.abs() < 3.0 { a += d }
            }
            q.upto[i] = b;
            between(clip, a, b, p.once[i] != 0, |s, u| mark(s, u, sole_press(v, 0.0)));
        }
        if self.rd.model == 0 {
            return;
        }
        for i in 0..self.rd.n {
            let g = &self.rd.ride[i];
            if !g.alive || g.taken || !q.w.near(g.x as f64, -g.y as f64) {
                q.tracks[i] = Default::default();
                continue;
            }
            let (s, c) = g.h.sin_cos();
            for (k, tr) in q.tracks[i].iter_mut().enumerate() {
                let (lx, lz) = (if k % 2 == 0 { QUAD_X } else { -QUAD_X }, if k < 2 { QUAD_Z } else { -QUAD_Z });
                let (x, z) = (g.x as f64 + (lx * c + lz * s) as f64, -g.y as f64 + (lz * c - lx * s) as f64);
                let Some((len, dir)) = tr.roll(x, z, false) else { continue };
                let fl = if k % 2 == 0 { LEFT } else { 0 };
                q.w.push(x, z, Touch { y: g.z + g.slope * lz, dir, t: self.span, kind: kind(WHEEL, QUAD_TYRE, fl, QUAD, 128 + i as u32), press: QUAD_KPA, len, ..Touch::default() });
            }
        }
    }
}

#[wasm_bindgen]
impl Sim {
    /// write what touches the ground within `r` of (x, z), world metres (z south), at most `cap` marks a list (0: nothing)
    pub fn touch_window(&mut self, x: f64, z: f64, r: f32, cap: u32) {
        let q = &mut self.touch;
        q.w.window(x, z, r, cap as usize);
        if !q.w.on() {
            *q = Touching::new();
        } else if q.seen.is_empty() {
            q.seen = vec![0; self.p.alive.len()];
            q.upto = vec![0.0; self.p.alive.len()];
            q.gone = vec![0.0; self.p.alive.len()];
            for (k, c) in self.clip.iter().enumerate() {
                q.clips[k] = find(k, c[1]).filter(|_| c[0] > 0.5 || k == 0);
                q.stands[k] = q.clips[k].is_some_and(|c| c.stands());
            }
        }
    }
    /// how many marks wait, and the list's address (accra-touch `sheet`: the header and the marks, 32 bytes each)
    pub fn touch_n(&self) -> usize {
        self.touch.w.n()
    }
    pub fn touch_sheet(&mut self) -> *const u32 {
        self.touch.w.sheet().0
    }
    pub fn touch_clear(&mut self) {
        self.touch.w.clear();
    }
}

/// for the native check (examples/touchcheck.rs): what waits, and a new list
#[cfg(not(target_arch = "wasm32"))]
impl Sim {
    pub fn touch_take(&mut self) -> Vec<(f64, f64, Touch)> {
        let l = self.touch.w.list();
        self.touch.w.clear();
        l
    }
    /// a person as the snapshot holds them: place (east, north, height, heading), clip row, frames, rate and start, the
    /// row left, when, size; then the clock at the snapshot and its span, whether in the game's hands or a stray dog
    pub fn ped_drawn(&self, i: usize) -> Option<([f32; 13], u32, bool)> {
        let p = &self.p;
        if i >= p.hi || !p.alive[i] || p.kind[i] == K_STRAY || p.flags[i] & PF_GAME != 0 { return None }
        let c = self.clip[p.clip[i] as usize];
        Some(([p.x[i], p.y[i], p.z[i], p.h[i], c[0], c[1], p.clip_rate[i], p.clip_t0[i], p.clipb[i], p.clipb_t[i], p.scale[i], self.t, self.span], p.seed[i], self.touch.stands[p.clip[i] as usize]))
    }
}
