//! Three numbers and a turn, in f32: forward, left, up in the aircraft; east, north, up in the world.
use std::ops::{Add, AddAssign, Mul, Neg, Sub};
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct V(pub f32, pub f32, pub f32);
impl Add for V { type Output = V; fn add(self, o: V) -> V { V(self.0 + o.0, self.1 + o.1, self.2 + o.2) } }
impl Sub for V { type Output = V; fn sub(self, o: V) -> V { V(self.0 - o.0, self.1 - o.1, self.2 - o.2) } }
impl Mul<f32> for V { type Output = V; fn mul(self, k: f32) -> V { V(self.0 * k, self.1 * k, self.2 * k) } }
impl Neg for V { type Output = V; fn neg(self) -> V { V(-self.0, -self.1, -self.2) } }
impl AddAssign for V { fn add_assign(&mut self, o: V) { *self = *self + o; } }
impl V {
    pub fn dot(self, o: V) -> f32 { self.0 * o.0 + self.1 * o.1 + self.2 * o.2 }
    pub fn cross(self, o: V) -> V { V(self.1 * o.2 - self.2 * o.1, self.2 * o.0 - self.0 * o.2, self.0 * o.1 - self.1 * o.0) }
    pub fn len(self) -> f32 { self.dot(self).sqrt() }
    pub fn unit(self) -> V { self * (1.0 / self.len().max(1e-9)) }
}
/// a turn: w, x, y, z
#[derive(Clone, Copy, Debug)]
pub struct Q(pub f32, pub f32, pub f32, pub f32);
impl Q {
    /// by its heading (clockwise from north), nose up and bank to the right (rad)
    pub fn of(heading: f32, pitch: f32, bank: f32) -> Q {
        let about = |a: V, t: f32| { let (s, c) = (t * 0.5).sin_cos(); Q(c, a.0 * s, a.1 * s, a.2 * s) };
        about(V(0.0, 0.0, 1.0), std::f32::consts::FRAC_PI_2 - heading).then(about(V(0.0, 1.0, 0.0), -pitch)).then(about(V(1.0, 0.0, 0.0), bank))
    }
    /// this turn of what `o` has turned
    pub fn then(self, o: Q) -> Q { let (a, b) = (self, o); Q(a.0 * b.0 - a.1 * b.1 - a.2 * b.2 - a.3 * b.3, a.0 * b.1 + a.1 * b.0 + a.2 * b.3 - a.3 * b.2, a.0 * b.2 - a.1 * b.3 + a.2 * b.0 + a.3 * b.1, a.0 * b.3 + a.1 * b.2 - a.2 * b.1 + a.3 * b.0) }
    /// turned on at `w` (rad/s, in the aircraft's own axes) for `dt`
    pub fn on(self, w: V, dt: f32) -> Q { let d = self.then(Q(0.0, w.0, w.1, w.2)); let h = 0.5 * dt; let q = Q(self.0 + d.0 * h, self.1 + d.1 * h, self.2 + d.2 * h, self.3 + d.3 * h); let k = 1.0 / (q.0 * q.0 + q.1 * q.1 + q.2 * q.2 + q.3 * q.3).sqrt(); Q(q.0 * k, q.1 * k, q.2 * k, q.3 * k) }
    /// forward, left and up as they lie in the world
    pub fn axes(self) -> [V; 3] { let Q(w, x, y, z) = self;
        [V(1.0 - 2.0 * (y * y + z * z), 2.0 * (x * y + w * z), 2.0 * (x * z - w * y)), V(2.0 * (x * y - w * z), 1.0 - 2.0 * (x * x + z * z), 2.0 * (y * z + w * x)), V(2.0 * (x * z + w * y), 2.0 * (y * z - w * x), 1.0 - 2.0 * (x * x + y * y))] }
}
