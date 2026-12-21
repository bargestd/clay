//! Small vectors, quaternions and noise.
#[derive(Clone, Copy, Default, Debug)]
pub struct V3 { pub x: f32, pub y: f32, pub z: f32 }
pub const fn v3(x: f32, y: f32, z: f32) -> V3 { V3 { x, y, z } }
impl V3 {
    pub fn dot(self, o: V3) -> f32 { self.x * o.x + self.y * o.y + self.z * o.z }
    pub fn cross(self, o: V3) -> V3 { v3(self.y * o.z - self.z * o.y, self.z * o.x - self.x * o.z, self.x * o.y - self.y * o.x) }
    pub fn len(self) -> f32 { self.dot(self).sqrt() }
    pub fn norm(self) -> V3 { let l = self.len(); if l > 1e-9 { self * (1.0 / l) } else { v3(0.0, 1.0, 0.0) } }
}
impl std::ops::Add for V3 { type Output = V3; fn add(self, o: V3) -> V3 { v3(self.x + o.x, self.y + o.y, self.z + o.z) } }
impl std::ops::Sub for V3 { type Output = V3; fn sub(self, o: V3) -> V3 { v3(self.x - o.x, self.y - o.y, self.z - o.z) } }
impl std::ops::Mul<f32> for V3 { type Output = V3; fn mul(self, s: f32) -> V3 { v3(self.x * s, self.y * s, self.z * s) } }

/// x, y, z, w
#[derive(Clone, Copy, Debug)]
pub struct Q(pub f32, pub f32, pub f32, pub f32);
impl Default for Q { fn default() -> Q { Q(0.0, 0.0, 0.0, 1.0) } }
impl Q {
    pub fn axis(a: V3, ang: f32) -> Q { let (s, c) = (ang * 0.5).sin_cos(); Q(a.x * s, a.y * s, a.z * s, c) }
    pub fn mul(self, b: Q) -> Q {
        Q(self.3 * b.0 + self.0 * b.3 + self.1 * b.2 - self.2 * b.1, self.3 * b.1 - self.0 * b.2 + self.1 * b.3 + self.2 * b.0,
          self.3 * b.2 + self.0 * b.1 - self.1 * b.0 + self.2 * b.3, self.3 * b.3 - self.0 * b.0 - self.1 * b.1 - self.2 * b.2)
    }
    pub fn rot(self, v: V3) -> V3 { let u = v3(self.0, self.1, self.2); let t = u.cross(v) * 2.0; v + t * self.3 + u.cross(t) }
    pub fn norm(self) -> Q { let l = (self.0 * self.0 + self.1 * self.1 + self.2 * self.2 + self.3 * self.3).sqrt().max(1e-9); Q(self.0 / l, self.1 / l, self.2 / l, self.3 / l) }
    pub fn nlerp(self, b: Q, t: f32) -> Q {
        let d = self.0 * b.0 + self.1 * b.1 + self.2 * b.2 + self.3 * b.3;
        let s = if d < 0.0 { -t } else { t }; let u = 1.0 - t;
        Q(self.0 * u + b.0 * s, self.1 * u + b.1 * s, self.2 * u + b.2 * s, self.3 * u + b.3 * s).norm()
    }
    /// the turn that takes up (0,1,0) to n, after a heading about up
    pub fn face(n: V3, heading: f32) -> Q {
        let w = 1.0 + n.y;
        let t = if w < 1e-4 { Q(1.0, 0.0, 0.0, 0.0) } else { Q(n.z, 0.0, -n.x, w).norm() };
        t.mul(Q::axis(v3(0.0, 1.0, 0.0), heading))
    }
}
pub struct Rng(pub u32);
impl Rng {
    pub fn u(&mut self) -> u32 { let mut x = self.0; x ^= x << 13; x ^= x >> 17; x ^= x << 5; self.0 = x; x }
    pub fn f(&mut self) -> f32 { (self.u() >> 8) as f32 / 16777216.0 }
    pub fn s(&mut self) -> f32 { self.f() * 2.0 - 1.0 }
    pub fn r(&mut self, a: f32, b: f32) -> f32 { a + (b - a) * self.f() }
}
pub fn hash2(x: i32, y: i32, s: i32) -> f32 {
    let mut h = (x as u32).wrapping_mul(1664525) ^ (y as u32).wrapping_mul(22695477).wrapping_add(2654435769) ^ (s as u32).wrapping_mul(374761393);
    h ^= h >> 15; h = h.wrapping_mul(2246822519); h ^= h >> 13; h = h.wrapping_mul(3266489917); h ^= h >> 16;
    h as f32 / 4294967296.0
}
pub fn noise(x: f32, y: f32, s: i32) -> f32 {
    let (xf, yf) = (x.floor(), y.floor()); let (i, j) = (xf as i32, yf as i32); let (f, g) = (x - xf, y - yf);
    let (u, v) = (f * f * (3.0 - 2.0 * f), g * g * (3.0 - 2.0 * g));
    let (a, b, c, d) = (hash2(i, j, s), hash2(i + 1, j, s), hash2(i, j + 1, s), hash2(i + 1, j + 1, s));
    a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}
pub fn fbm(x: f32, y: f32, s: i32) -> f32 { noise(x, y, s) * 0.53 + noise(x * 2.1, y * 2.1, s + 1) * 0.3 + noise(x * 4.3, y * 4.3, s + 2) * 0.17 }
pub fn clamp(x: f32, a: f32, b: f32) -> f32 { if x < a { a } else if x > b { b } else { x } }
pub fn ss(a: f32, b: f32, x: f32) -> f32 { let t = clamp((x - a) / (b - a), 0.0, 1.0); t * t * (3.0 - 2.0 * t) }
pub fn mix(a: f32, b: f32, t: f32) -> f32 { a + (b - a) * t }
