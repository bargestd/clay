//! What runs on for as long as it is written (src/sound/bus.ts RUN_*): a fishing reel wound, its drag giving line, the line off the spool in a cast.
//! One looped recording each, faster and higher the faster the thing itself goes, as loud as it is told. It is written every step of the game; when it
//! is not (its level 0), it fades out in a few hundredths of a second and costs nothing after that.
//!
//! Cost: per sounding one per sample one clip read, four one-pole filters.

use crate::bank::Bank;
use crate::dsp::{air_hz, pan_gains, pole, spread};
use crate::layout::*;

#[derive(Clone, Copy, Default)]
pub struct Run {
    pub live: bool,
    clip: i32,
    pos: f32,
    step: f32,
    step_to: f32,
    gl: f32,
    gr: f32,
    gl_to: f32,
    gr_to: f32,
    air_k: f32,
    air: f32,
}

impl Run {
    /// its record is new (layout.rs R_*)
    pub fn update(&mut self, r: &[f32], bank: &Bank) {
        let what = r[R_WHAT];
        // (nor one with a number in it that is none: it would stay in the filters for good)
        let clip = if bank.ready && r[..RUN_REC].iter().all(|v| v.is_finite()) && what >= 1.0 { bank.runs.get(what as usize - 1).copied().unwrap_or(-1) } else { -1 };
        if bank.clip(clip).is_none() || r[R_LEVEL] <= 0.0 {
            (self.gl_to, self.gr_to) = (0.0, 0.0);
            return;
        }
        if !self.live || self.clip != clip {
            // (another one in its place starts from silence)
            *self = Run { live: true, clip, step: bank.step, ..Run::default() };
        }
        let d = r[R_DIST];
        let g = spread(d, 2.0) * r[R_LEVEL].min(2.0);
        let (gl, gr) = pan_gains(r[R_PAN]);
        (self.gl_to, self.gr_to) = (g * gl, g * gr);
        self.step_to = bank.step * r[R_RATE].clamp(0.35, 2.5);
        self.air_k = air_hz(d);
    }

    pub fn render(&mut self, l: &mut [f32], r: &mut [f32], n: usize, rate: f32, bank: &Bank) {
        let Some(c) = bank.clip(self.clip).filter(|_| self.live) else {
            self.live = false;
            return;
        };
        let (kg, ks, ka) = (pole(12.0, rate), pole(8.0, rate), pole(self.air_k, rate));
        let len = c.len as f32;
        for i in 0..n {
            self.gl += kg * (self.gl_to - self.gl);
            self.gr += kg * (self.gr_to - self.gr);
            self.step += ks * (self.step_to - self.step);
            self.air += ka * (bank.at(&c, self.pos) - self.air);
            self.pos += self.step;
            if self.pos >= len {
                self.pos -= len;
            }
            l[i] += self.air * self.gl;
            r[i] += self.air * self.gr;
        }
        self.live = self.gl_to + self.gr_to > 0.0 || self.gl + self.gr > 1e-4;
    }
}
