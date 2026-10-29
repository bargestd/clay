//! Accra Flight's engines, impacts and voices, played from recordings on the audio thread (src/sound/mixer.worklet.ts
//! runs this module in an AudioWorklet). The workers write what is heard into a shared block (src/sound/bus.ts): the
//! street simulation its nearest vehicles and its horns, the game its own vehicles and what happens to them and its
//! people; the worklet copies that in (`eng_ptr`, `shot_ptr`) and asks for 128 samples at a time (`render`, read at
//! `out_ptr`). The recordings are the sound bank (bank.rs), handed in once (`bank_alloc`, `bank_fill`, `bank_tables`).
//!
//! Plain exported functions, no wasm-bindgen: an AudioWorkletGlobalScope has no TextDecoder for its glue. One mixer
//! a module instance, made by `init`; nothing is allocated after the bank.

pub mod bank;
pub mod dsp;
pub mod engine;
pub mod layout;
pub mod shot;

use bank::Bank;
use core::cell::UnsafeCell;
use engine::{Engine, BLOCK};
use layout::*;
use shot::Shot;

/// the largest render asked for (the Web Audio render quantum)
pub const MAX_FRAMES: usize = 128;
/// samples the worklet hands in a call of `bank_fill`
pub const FILL: usize = 16384;

pub struct Mixer {
    pub rate: f32,
    pub bank: Bank,
    pub eng: Vec<Engine>,
    pub shots: Vec<Shot>,
    pub table: [f32; ENG_CAP * ENG_REC],
    pub queue: [f32; SHOT_Q * SHOT_REC],
    pub fill: [f32; FILL],
    pub out: [f32; 2 * MAX_FRAMES],
    pub master: f32,
    pub engines_on: usize,
    /// a sample to sample smoothing of the master level
    level: f32,
    /// below 30 Hz nothing a speaker plays, and it eats the headroom: taken out of both sides
    hp: [dsp::Svf; 2],
}

impl Mixer {
    pub fn new(rate: f32, shots: usize) -> Mixer {
        Mixer {
            rate,
            bank: Bank::new(),
            eng: (0..ENG_CAP).map(|_| Engine::new(rate)).collect(),
            shots: (0..shots.max(1)).map(|_| Shot::new(rate)).collect(),
            table: [0.0; ENG_CAP * ENG_REC],
            queue: [0.0; SHOT_Q * SHOT_REC],
            fill: [0.0; FILL],
            out: [0.0; 2 * MAX_FRAMES],
            master: 1.0,
            engines_on: 0,
            level: 1.0,
            hp: [dsp::Svf::new(30.0, 0.7, rate), dsp::Svf::new(30.0, 0.7, rate)],
        }
    }

    /// the engine records in `table` are new
    pub fn update(&mut self) {
        for (k, e) in self.eng.iter_mut().enumerate() {
            e.update(&self.table[k * ENG_REC..(k + 1) * ENG_REC], &self.bank);
        }
    }

    /// the first `n` records of `queue` start now
    pub fn shots(&mut self, n: usize) {
        for k in 0..n.min(SHOT_Q) {
            // (a free one, else the one with least left to play)
            let mut best = 0;
            let mut least = f32::MAX;
            for (i, s) in self.shots.iter().enumerate() {
                let left = s.left(&self.bank);
                if left < least {
                    least = left;
                    best = i;
                    if !s.live {
                        break;
                    }
                }
            }
            self.shots[best].start(&self.queue[k * SHOT_REC..(k + 1) * SHOT_REC], &self.bank);
        }
    }

    /// `n` (at most 128) samples into `out`: left, then right
    pub fn render(&mut self, n: usize) {
        let n = n.min(MAX_FRAMES);
        let (l, r) = self.out.split_at_mut(MAX_FRAMES);
        l[..n].fill(0.0);
        r[..n].fill(0.0);
        let bank = &self.bank;
        let mut at = 0;
        while at < n {
            let m = BLOCK.min(n - at);
            for e in self.eng.iter_mut() {
                if e.live {
                    e.render(&mut l[at..at + m], &mut r[at..at + m], m, bank);
                }
            }
            for s in self.shots.iter_mut() {
                if s.live {
                    s.render(&mut l[at..at + m], &mut r[at..at + m], m, bank);
                }
            }
            at += m;
        }
        self.engines_on = self.eng.iter().filter(|e| e.live).count();
        // the master level, then a soft knee over 0.6 so a pile-up never clips
        let to = self.master;
        for i in 0..n {
            self.level += (to - self.level) * 0.002;
            l[i] = knee(self.hp[0].hp(l[i]) * self.level);
            r[i] = knee(self.hp[1].hp(r[i]) * self.level);
        }
    }
}

#[inline]
fn knee(x: f32) -> f32 {
    let a = x.abs();
    if a <= 0.6 {
        x
    } else {
        let u = (a - 0.6) / 0.4;
        (0.6 + 0.4 * u / (1.0 + u)).copysign(x)
    }
}

// ---- the module's face to the worklet: one mixer, made by `init`

struct One(UnsafeCell<Option<Mixer>>);
// (the audio thread is the only one that touches it)
unsafe impl Sync for One {}
static ONE: One = One(UnsafeCell::new(None));

#[inline]
fn mixer() -> &'static mut Mixer {
    // SAFETY: wasm here is single-threaded and the worklet calls `init` before anything else
    unsafe { (*ONE.0.get()).as_mut().unwrap_unchecked() }
}

/// make the mixer: the context's sample rate and how many one-shots may play at once
#[no_mangle]
pub extern "C" fn init(rate: f32, shots: u32) {
    unsafe { *ONE.0.get() = Some(Mixer::new(rate, shots as usize)) };
}

/// where the engine records go (ENG_CAP x ENG_REC floats)
#[no_mangle]
pub extern "C" fn eng_ptr() -> *mut f32 {
    mixer().table.as_mut_ptr()
}

#[no_mangle]
pub extern "C" fn eng_update() {
    mixer().update();
}

/// where new one-shots go (SHOT_Q x SHOT_REC floats)
#[no_mangle]
pub extern "C" fn shot_ptr() -> *mut f32 {
    mixer().queue.as_mut_ptr()
}

#[no_mangle]
pub extern "C" fn shots(n: u32) {
    mixer().shots(n as usize);
}

#[no_mangle]
pub extern "C" fn out_ptr() -> *const f32 {
    mixer().out.as_ptr()
}

#[no_mangle]
pub extern "C" fn render(n: u32) {
    mixer().render(n as usize);
}

#[no_mangle]
pub extern "C" fn set_master(v: f32) {
    mixer().master = v.clamp(0.0, 2.0);
}

/// room for the bank: `n` samples recorded at `rate` (memory grows here, once: the worklet takes its views again after)
#[no_mangle]
pub extern "C" fn bank_alloc(n: u32, rate: f32) {
    let m = mixer();
    let out = m.rate;
    m.bank.alloc(n as usize, rate, out);
}

/// where the worklet puts the next FILL samples of the bank
#[no_mangle]
pub extern "C" fn fill_ptr() -> *mut f32 {
    mixer().fill.as_mut_ptr()
}

/// the `n` samples in the fill buffer are the bank's from `at`
#[no_mangle]
pub extern "C" fn bank_fill(at: u32, n: u32) {
    let Mixer { bank, fill, .. } = mixer();
    bank.fill(at as usize, &fill[..(n as usize).min(FILL)]);
}

/// where the bank's tables go (bank.rs TABLE_LEN floats)
#[no_mangle]
pub extern "C" fn table_ptr() -> *mut f32 {
    mixer().bank.table.as_mut_ptr()
}

/// the bank and its tables are in: it plays
#[no_mangle]
pub extern "C" fn bank_tables() {
    mixer().bank.tables();
}

/// engines sounding after the last render
#[no_mangle]
pub extern "C" fn engines_on() -> u32 {
    mixer().engines_on as u32
}

/// one-shots sounding
#[no_mangle]
pub extern "C" fn shots_on() -> u32 {
    mixer().shots.iter().filter(|s| s.live).count() as u32
}
