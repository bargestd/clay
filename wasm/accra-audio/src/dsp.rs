//! The few building blocks every sound here is made of: a noise source, a state-variable filter (Cytomic's TPT form:
//! stable while its frequency moves), one-pole smoothing, and a sine kept as a turning phasor (no `sin` a sample).

use core::f32::consts::PI;

/// xorshift32: a sample of noise is three shifts and a multiply
#[derive(Clone, Copy)]
pub struct Rng(pub u32);

impl Rng {
    pub fn new(seed: u32) -> Rng {
        Rng(hash32(seed) | 1)
    }
    #[inline]
    pub fn next(&mut self) -> u32 {
        let mut x = self.0;
        x ^= x << 13;
        x ^= x >> 17;
        x ^= x << 5;
        self.0 = x;
        x
    }
    /// 0 .. 1
    #[inline]
    pub fn f(&mut self) -> f32 {
        (self.next() >> 8) as f32 * (1.0 / 16_777_216.0)
    }
    /// -1 .. 1
    #[inline]
    pub fn s(&mut self) -> f32 {
        (self.next() as i32) as f32 * (1.0 / 2_147_483_648.0)
    }
    /// lo .. hi
    #[inline]
    pub fn range(&mut self, lo: f32, hi: f32) -> f32 {
        lo + (hi - lo) * self.f()
    }
}

/// lowbias32, as src/core/hash.ts has it
#[inline]
pub fn hash32(mut x: u32) -> u32 {
    x ^= x >> 16;
    x = x.wrapping_mul(0x7feb_352d);
    x ^= x >> 15;
    x = x.wrapping_mul(0x846c_a68b);
    x ^= x >> 16;
    x
}

/// A state-variable filter: low, band and high pass from one state. `set` costs a `tan` (control rate only).
#[derive(Clone, Copy, Default)]
pub struct Svf {
    a1: f32,
    a2: f32,
    a3: f32,
    k: f32,
    ic1: f32,
    ic2: f32,
}

impl Svf {
    pub fn new(hz: f32, q: f32, rate: f32) -> Svf {
        let mut f = Svf::default();
        f.set(hz, q, rate);
        f
    }
    pub fn set(&mut self, hz: f32, q: f32, rate: f32) {
        let g = (PI * (hz / rate).clamp(1e-5, 0.49)).tan();
        let k = 1.0 / q.max(0.05);
        self.k = k;
        self.a1 = 1.0 / (1.0 + g * (g + k));
        self.a2 = g * self.a1;
        self.a3 = g * self.a2;
    }
    #[inline]
    fn tick(&mut self, v0: f32) -> (f32, f32) {
        let v3 = v0 - self.ic2;
        let v1 = self.a1 * self.ic1 + self.a2 * v3;
        let v2 = self.ic2 + self.a2 * self.ic1 + self.a3 * v3;
        self.ic1 = 2.0 * v1 - self.ic1;
        self.ic2 = 2.0 * v2 - self.ic2;
        (v2, v1)
    }
    #[inline]
    pub fn lp(&mut self, x: f32) -> f32 {
        self.tick(x).0
    }
    /// band pass with a peak of 1 at its frequency
    #[inline]
    pub fn bp(&mut self, x: f32) -> f32 {
        let k = self.k;
        self.tick(x).1 * k
    }
    #[inline]
    pub fn hp(&mut self, x: f32) -> f32 {
        let (l, b) = self.tick(x);
        x - self.k * b - l
    }
    pub fn clear(&mut self) {
        self.ic1 = 0.0;
        self.ic2 = 0.0;
    }
}

/// the coefficient of a one-pole smoother with corner `hz`: y += k * (x - y)
#[inline]
pub fn pole(hz: f32, rate: f32) -> f32 {
    1.0 - (-2.0 * PI * hz / rate).exp()
}

/// the per-sample multiplier that takes a level down by 1/e in `secs`
#[inline]
pub fn decay(secs: f32, rate: f32) -> f32 {
    if secs <= 0.0 {
        0.0
    } else {
        (-1.0 / (secs * rate)).exp()
    }
}

/// A sine as a phasor turned a step a sample; its step is set at control rate, and it is pulled back to the unit
/// circle then (a turn rounds off slowly).
#[derive(Clone, Copy)]
pub struct Phasor {
    re: f32,
    im: f32,
    c: f32,
    s: f32,
}

impl Default for Phasor {
    fn default() -> Phasor {
        Phasor { re: 1.0, im: 0.0, c: 1.0, s: 0.0 }
    }
}

impl Phasor {
    pub fn set(&mut self, hz: f32, rate: f32) {
        let w = 2.0 * PI * (hz / rate).min(0.49);
        self.c = w.cos();
        self.s = w.sin();
        let m = 1.0 / (self.re * self.re + self.im * self.im).sqrt().max(1e-6);
        self.re *= m;
        self.im *= m;
    }
    #[inline]
    pub fn tick(&mut self) -> f32 {
        let re = self.re * self.c - self.im * self.s;
        self.im = self.re * self.s + self.im * self.c;
        self.re = re;
        self.im
    }
}

/// equal power: the left and right gains for a pan from -1 (left) to 1 (right), never wholly in one ear
#[inline]
pub fn pan_gains(pan: f32) -> (f32, f32) {
    let a = (pan.clamp(-1.0, 1.0) * 0.85 + 1.0) * (PI * 0.25);
    (a.cos(), a.sin())
}

/// how loud a sound `d` metres away is against one at `near` metres (the inverse distance law, held at 1 inside it)
#[inline]
pub fn spread(d: f32, near: f32) -> f32 {
    (near / d.max(near * 0.5)).min(1.5)
}

/// the air's and the street's dulling of a sound `d` metres away: a one-pole corner (Hz)
#[inline]
pub fn air_hz(d: f32) -> f32 {
    20_000.0 / (1.0 + d.max(0.0) / 18.0)
}

/// the Doppler factor for a source going away from the listener at `radial` m/s (negative: coming)
#[inline]
pub fn doppler(radial: f32) -> f32 {
    (343.0 / (343.0 + radial.clamp(-80.0, 80.0))).clamp(0.75, 1.3)
}
