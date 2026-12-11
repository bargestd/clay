//! Small vector maths and a seeded random source: no allocation, no dependencies.
use std::ops::{Add, AddAssign, Mul, Neg, Sub};

#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct V3 { pub x: f32, pub y: f32, pub z: f32 }

pub const fn v3(x: f32, y: f32, z: f32) -> V3 { V3 { x, y, z } }
pub const UP: V3 = v3(0.0, 1.0, 0.0);

impl V3 {
    pub fn dot(self, o: V3) -> f32 { self.x * o.x + self.y * o.y + self.z * o.z }
    pub fn cross(self, o: V3) -> V3 { v3(self.y * o.z - self.z * o.y, self.z * o.x - self.x * o.z, self.x * o.y - self.y * o.x) }
    pub fn len(self) -> f32 { self.dot(self).sqrt() }
    pub fn norm(self) -> V3 { let l = self.len(); if l > 1e-9 { self * (1.0 / l) } else { UP } }
    pub fn lerp(self, o: V3, t: f32) -> V3 { self + (o - self) * t }
    pub fn horiz(self) -> V3 { v3(self.x, 0.0, self.z) }
    pub fn mulv(self, o: V3) -> V3 { v3(self.x * o.x, self.y * o.y, self.z * o.z) }
    pub fn divv(self, o: V3) -> V3 { v3(self.x / o.x, self.y / o.y, self.z / o.z) }
    pub fn min(self, o: V3) -> V3 { v3(self.x.min(o.x), self.y.min(o.y), self.z.min(o.z)) }
    pub fn max(self, o: V3) -> V3 { v3(self.x.max(o.x), self.y.max(o.y), self.z.max(o.z)) }
    /** any unit vector at right angles to this one */
    pub fn perp(self) -> V3 { let a = if self.y.abs() < 0.9 { UP } else { v3(1.0, 0.0, 0.0) }; self.cross(a).norm() }
    /** this vector turned about the unit axis `k` by `a` radians (Rodrigues) */
    pub fn rot(self, k: V3, a: f32) -> V3 { let (s, c) = a.sin_cos(); self * c + k.cross(self) * s + k * (k.dot(self) * (1.0 - c)) }
}
impl Add for V3 { type Output = V3; fn add(self, o: V3) -> V3 { v3(self.x + o.x, self.y + o.y, self.z + o.z) } }
impl AddAssign for V3 { fn add_assign(&mut self, o: V3) { self.x += o.x; self.y += o.y; self.z += o.z; } }
impl Sub for V3 { type Output = V3; fn sub(self, o: V3) -> V3 { v3(self.x - o.x, self.y - o.y, self.z - o.z) } }
impl Mul<f32> for V3 { type Output = V3; fn mul(self, k: f32) -> V3 { v3(self.x * k, self.y * k, self.z * k) } }
impl Neg for V3 { type Output = V3; fn neg(self) -> V3 { v3(-self.x, -self.y, -self.z) } }

/// SplitMix64: one seed a tree, every draw from it, so a tree grows the same every bake.
pub struct Rng(u64);
impl Rng {
    pub fn new(seed: u64) -> Rng { Rng(seed ^ 0x9E37_79B9_7F4A_7C15) }
    pub fn u64(&mut self) -> u64 {
        self.0 = self.0.wrapping_add(0x9E37_79B9_7F4A_7C15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
        z ^ (z >> 31)
    }
    /** [0, 1) */
    pub fn f(&mut self) -> f32 { (self.u64() >> 40) as f32 / (1u64 << 24) as f32 }
    pub fn range(&mut self, a: f32, b: f32) -> f32 { a + (b - a) * self.f() }
    /** about normal, mean 0, sd about 1 (three uniforms) */
    pub fn gauss(&mut self) -> f32 { (self.f() + self.f() + self.f() - 1.5) * 2.0 }
    pub fn below(&mut self, n: usize) -> usize { (self.u64() % n.max(1) as u64) as usize }
    pub fn unit(&mut self) -> V3 {
        let z = self.range(-1.0, 1.0);
        let a = self.range(0.0, std::f32::consts::TAU);
        let r = (1.0 - z * z).max(0.0).sqrt();
        v3(r * a.cos(), z, r * a.sin())
    }
}

pub fn smoothstep(a: f32, b: f32, x: f32) -> f32 { let t = ((x - a) / (b - a)).clamp(0.0, 1.0); t * t * (3.0 - 2.0 * t) }
pub fn hash2(x: i32, y: i32, s: u32) -> f32 {
    let mut h = (x as u32).wrapping_mul(0x27d4_eb2d) ^ (y as u32).wrapping_mul(0x1656_67b1) ^ s.wrapping_mul(0x9e37_79b9);
    h ^= h >> 15; h = h.wrapping_mul(0x2c1b_3c6d); h ^= h >> 12; h = h.wrapping_mul(0x297a_2d39); h ^= h >> 15;
    (h >> 8) as f32 / (1u32 << 24) as f32
}
