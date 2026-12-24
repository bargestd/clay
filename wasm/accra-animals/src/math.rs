//! Small vectors and turns. A turn is a 3 x 3 kept by columns.
pub type V = [f32; 3];
#[inline] pub fn add(a: V, b: V) -> V { [a[0] + b[0], a[1] + b[1], a[2] + b[2]] }
#[inline] pub fn sub(a: V, b: V) -> V { [a[0] - b[0], a[1] - b[1], a[2] - b[2]] }
#[inline] pub fn mul(a: V, k: f32) -> V { [a[0] * k, a[1] * k, a[2] * k] }
#[inline] pub fn clamp(x: f32, a: f32, b: f32) -> f32 { if x < a { a } else if x > b { b } else { x } }
#[inline] pub fn mix(a: f32, b: f32, t: f32) -> f32 { a + (b - a) * t }
#[inline] pub fn ease(t: f32) -> f32 { let t = clamp(t, 0.0, 1.0); t * t * (3.0 - 2.0 * t) }
#[inline] pub fn frac(x: f32) -> f32 { x - x.floor() }
/// toward `b` by a share that does not depend on the frame's length
#[inline] pub fn ease_to(a: f32, b: f32, rate: f32, dt: f32) -> f32 { a + (b - a) * (1.0 - (-rate * dt).exp()) }
/// toward `b` by at most `d`
#[inline] pub fn step_to(a: f32, b: f32, d: f32) -> f32 { a + clamp(b - a, -d, d) }
/// the short way round from `a` to `b`
#[inline] pub fn turn(a: f32, b: f32) -> f32 { let d = (b - a) / core::f32::consts::TAU; (d - (d + 0.5).floor()) * core::f32::consts::TAU }

#[derive(Clone, Copy)]
pub struct M(pub [V; 3]);
impl M {
    pub const I: M = M([[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]]);
    /// about the animal's left-right line: positive puts the nose down, a hanging leg back
    #[inline] pub fn x(a: f32) -> M { let (s, c) = a.sin_cos(); M([[1.0, 0.0, 0.0], [0.0, c, s], [0.0, -s, c]]) }
    /// about up: positive to its left
    #[inline] pub fn y(a: f32) -> M { let (s, c) = a.sin_cos(); M([[c, 0.0, -s], [0.0, 1.0, 0.0], [s, 0.0, c]]) }
    /// about ahead: positive lifts its left
    #[inline] pub fn z(a: f32) -> M { let (s, c) = a.sin_cos(); M([[c, s, 0.0], [-s, c, 0.0], [0.0, 0.0, 1.0]]) }
    #[inline] pub fn v(&self, p: V) -> V { let m = &self.0; [m[0][0] * p[0] + m[1][0] * p[1] + m[2][0] * p[2], m[0][1] * p[0] + m[1][1] * p[1] + m[2][1] * p[2], m[0][2] * p[0] + m[1][2] * p[1] + m[2][2] * p[2]] }
    #[inline] pub fn m(&self, b: &M) -> M { M([self.v(b.0[0]), self.v(b.0[1]), self.v(b.0[2])]) }
}
#[derive(Clone, Copy)]
pub struct Rng(pub u32);
impl Rng {
    pub fn next(&mut self) -> f32 {
        let mut x = self.0.wrapping_add(0x9e37_79b9); self.0 = x;
        x ^= x >> 16; x = x.wrapping_mul(0x21f0_aaad); x ^= x >> 15; x = x.wrapping_mul(0x735a_2d97); x ^= x >> 15;
        (x >> 8) as f32 / 16_777_216.0
    }
    pub fn range(&mut self, a: f32, b: f32) -> f32 { a + (b - a) * self.next() }
}
