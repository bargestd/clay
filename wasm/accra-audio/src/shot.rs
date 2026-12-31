//! One-shots, from recordings (bank.rs): one of its kind's clips at random, a little higher or lower each time, louder
//! the harder it was. Some kinds have a second set they take instead: a heavy crash past a light one, a mast's long
//! ring past a post's knock, a diesel's starter, a woman's voice (by the speaker's pitch). An argument goes on, clip
//! after clip, for as long as it was asked to. A voice inside a car comes muffled.
//!
//! Cost: per playing shot per sample one clip read, two one-pole filters; nothing once it has ended.

use crate::bank::{Bank, ShotKit};
use crate::dsp::{air_hz, pan_gains, pole, spread, Rng};
use crate::layout::*;
use crate::room::behind;

pub struct Shot {
    pub live: bool,
    rate: f32,
    rng: Rng,
    wait: u32,
    clip: i32,
    set: usize,
    kind: usize,
    pos: f32,
    step: f32,
    /// seconds of an argument still to come after this clip
    more: f32,
    gain: f32,
    gl: f32,
    gr: f32,
    air_k: f32,
    air: f32,
    muf_k: f32,
    muf: f32,
}

impl Shot {
    pub fn new(rate: f32) -> Shot {
        Shot {
            live: false, rate, rng: Rng::new(7), wait: 0, clip: -1, set: 0, kind: 0, pos: 0.0, step: 1.0, more: 0.0, gain: 0.0,
            gl: 0.7, gr: 0.7, air_k: 1.0, air: 0.0, muf_k: 1.0, muf: 0.0,
        }
    }

    /// what is left of it, for choosing one to give up when all are playing
    pub fn left(&self, bank: &Bank) -> f32 {
        if !self.live {
            return 0.0;
        }
        let rest = bank.clip(self.clip).map_or(0.0, |c| (c.len as f32 - self.pos) / (self.step * self.rate).max(1.0));
        self.gain * (rest + self.more).min(1.0)
    }

    fn pick(&mut self, k: &ShotKit) -> i32 {
        let n = k.n[self.set];
        if n == 0 {
            return -1;
        }
        k.set[self.set][(self.rng.f() * n as f32) as usize % n]
    }

    /// a one-shot starts: its record (layout.rs S_*)
    pub fn start(&mut self, r: &[f32], bank: &Bank) {
        let kind = r[S_KIND] as usize;
        // (nor one with a number in it that is none: it would never end, and would stay in the filters for good)
        if !bank.ready || kind == 0 || kind >= bank.shots.len() || !r[..SHOT_REC].iter().all(|v| v.is_finite()) {
            return;
        }
        let k = bank.shots[kind];
        let s = r[S_STRENGTH].clamp(0.0, 1.0);
        let p = r[S_PARAM];
        self.rng = Rng::new((r[S_SEED] as u32) ^ ((kind as u32) << 20));
        let voice = matches!(kind as u8, SH_GRUNT | SH_SHOUT | SH_ARGUE | SH_GASP);
        let woman = voice && p.abs() > 165.0;
        // which set: the heavy one past a light hit, a mast's, a diesel's starter, a woman's voice (where there is one)
        self.set = match kind as u8 {
            SH_CRASH => (s >= 0.4) as usize,
            SH_CLANG => (p >= 1.0) as usize,
            SH_STARTER => matches!(p as u8, K_PICKUP | K_TROTRO | K_TRUCK | K_BUS) as usize,
            // (a door's latch as it opens, else its slam)
            SH_DOOR => (p >= 1.0) as usize,
            // (a body's or a hull's splash, else a hand's or a fish's)
            SH_SPLASH => (p >= 1.0) as usize,
            // (a material's harder recordings)
            k if k >= SH_MATTER => (p >= 10.0) as usize,
            _ => woman as usize,
        };
        if k.n[self.set] == 0 {
            self.set = 0;
        }
        self.kind = kind;
        self.clip = self.pick(&k);
        if bank.clip(self.clip).is_none() {
            return;
        }
        // how high: a little off each time; a voice by its speaker (a woman's from a man's clip, raised); a horn and a
        // starter by the vehicle
        let mut pitch = 1.0 + 0.05 * self.rng.s();
        if voice {
            pitch *= if woman && self.set == 0 { 1.3 } else { (p.abs() / if woman { 210.0 } else { 115.0 }).powf(0.35) };
            if kind as u8 == SH_GASP {
                pitch *= 1.12;
            }
        }
        pitch *= match (kind as u8, p as u32) {
            // (the bigger what went in, the lower: a plop by half again over its sizes, a splash by a third)
            (SH_PLOP, _) => 1.2 - 0.4 * p.clamp(0.0, 1.0),
            (SH_SPLASH, _) => 1.15 - 0.3 * (p - self.set as f32).clamp(0.0, 1.0),
            (k, _) if k >= SH_MATTER => (p % 10.0).clamp(0.4, 2.4),
            (SH_HORN, 1) => 0.72,
            (SH_HORN, 2) => 1.55,
            (SH_HORN, 3) => 1.18,
            (SH_STARTER, 7) => 1.6,
            _ => 1.0,
        };
        self.step = bank.step * pitch;
        self.pos = 0.0;
        self.more = if kind as u8 == SH_ARGUE { r[S_SECS].clamp(0.0, 8.0) - bank.clip(self.clip).map_or(0.0, |c| c.len as f32 / (self.step * self.rate)) } else { 0.0 };
        self.wait = (r[S_DELAY].max(0.0) * self.rate) as u32;
        let level = match kind as u8 {
            SH_GASP => 0.6,
            SH_BUMP => 0.5,
            SH_SCUFFLE => 0.8,
            // (a rod through the air is a whisper beside a crash)
            SH_CAST => 0.3,
            SH_FLOP => 0.7,
            // (a hand's or a foot's: there are many of them, one after another)
            SH_SPLASH if self.set == 0 => 0.65,
            _ => 1.0,
        };
        let d = r[S_DIST];
        // (what goes into the water is as quiet as it is small: a hand's stroke is no diver, 20 dB under one)
        let by = if kind as u8 >= SH_MATTER { s } else if (SH_PLOP..=SH_FLOP).contains(&(kind as u8)) { 0.05 + 0.95 * s } else { 0.35 + 0.65 * s };
        let (hz, through) = behind(r[S_BEHIND]);
        self.gain = spread(d, 4.0) * level * by * through;
        let (gl, gr) = pan_gains(r[S_PAN]);
        self.gl = gl;
        self.gr = gr;
        self.air_k = pole(air_hz(d).min(hz), self.rate);
        self.air = 0.0;
        // (a voice from inside a car: a negative pitch)
        self.muf_k = if voice && p < 0.0 { pole(900.0, self.rate) } else { 1.0 };
        self.muf = 0.0;
        self.live = true;
    }

    pub fn render(&mut self, l: &mut [f32], r: &mut [f32], n: usize, bank: &Bank) {
        if !self.live {
            return;
        }
        let mut from = 0;
        if self.wait > 0 {
            if self.wait as usize >= n {
                self.wait -= n as u32;
                return;
            }
            from = self.wait as usize;
            self.wait = 0;
        }
        let Some(mut c) = bank.clip(self.clip) else {
            self.live = false;
            return;
        };
        let (air_k, muf_k, step) = (self.air_k, self.muf_k, self.step);
        for i in from..n {
            if self.pos >= (c.len - 1) as f32 {
                // the end of this clip: the next of an argument, or the end
                if self.more > 0.4 {
                    let k = bank.shots[self.kind];
                    self.clip = self.pick(&k);
                    match bank.clip(self.clip) {
                        Some(next) => {
                            c = next;
                            self.more -= c.len as f32 / (step * self.rate);
                            self.pos = 0.0;
                        }
                        None => {
                            self.live = false;
                            return;
                        }
                    }
                } else {
                    self.live = false;
                    return;
                }
            }
            let x = bank.at(&c, self.pos);
            self.pos += step;
            self.muf += muf_k * (x - self.muf);
            self.air += air_k * (self.muf - self.air);
            let o = self.air * self.gain;
            l[i] += o * self.gl;
            r[i] += o * self.gr;
        }
    }
}
