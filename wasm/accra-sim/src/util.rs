//! Hashing and a small generator. `hash32` is the project's lowbias32, bit for bit with src/core/hash.ts.

pub const NONE: u32 = u32::MAX;

#[inline]
pub fn hash32(mut x: u32) -> u32 {
    x ^= x >> 16;
    x = x.wrapping_mul(0x7FEB_352D);
    x ^= x >> 15;
    x = x.wrapping_mul(0x846C_A68B);
    x ^= x >> 16;
    x
}

/// 0 .. 1 from a hash
#[inline]
/// (from the hash's top 24 bits: a hash shifted down first leaves this a fraction of its range, so take other bits of
/// one by rotating it, `unit(h.rotate_right(k))`; 22 Oct 2026, every walker's speed came out within 0.95 to 1.02 m/s)
pub fn unit(h: u32) -> f32 {
    (h >> 8) as f32 * (1.0 / 16_777_216.0)
}

pub struct Rng(pub u32);

impl Rng {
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
        unit(self.next())
    }
    #[inline]
    pub fn range(&mut self, a: f32, b: f32) -> f32 {
        a + (b - a) * self.f()
    }
    #[inline]
    pub fn below(&mut self, n: u32) -> u32 {
        ((self.next() >> 8) as u64 * n as u64 >> 24) as u32
    }
}

/// r, g, b (0 .. 1, linear) as one exact float: the shaders unpack it (square-root encoded, 8 bits a channel)
#[inline]
pub fn pack_rgb(r: f32, g: f32, b: f32) -> f32 {
    let q = |v: f32| (v.clamp(0.0, 1.0).sqrt() * 255.0 + 0.5) as u32;
    (q(r) * 65536 + q(g) * 256 + q(b)) as f32
}

#[inline]
pub fn hex(c: u32) -> (f32, f32, f32) {
    let s = |v: u32| {
        let x = (v & 255) as f32 / 255.0;
        x * x * (x * 0.305_306 + 0.682_171) + x * 0.012_523 // sRGB to linear, close fit
    };
    (s(c >> 16), s(c >> 8), s(c))
}

#[inline]
pub fn pack_hex(c: u32) -> f32 {
    let (r, g, b) = hex(c);
    pack_rgb(r, g, b)
}

/// the shortest signed turn from angle a to b
#[inline]
pub fn turn(a: f32, b: f32) -> f32 {
    let mut d = b - a;
    while d > core::f32::consts::PI {
        d -= core::f32::consts::TAU;
    }
    while d < -core::f32::consts::PI {
        d += core::f32::consts::TAU;
    }
    d
}
