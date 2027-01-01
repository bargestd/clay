//! A door's leaf: where it hinges or runs, how far it is open. (Who opens it is told by the building it is in.)
use crate::{Mesh, P};

pub struct Leaf { pub shop: i32, pub slides: bool, pub o: P, pub d: [f32; 2], pub out: [f32; 2], pub w: f32, pub metal: Mesh, pub glass: Mesh, pub kept: bool,
    /// how far it is open: radians (past 0: outwards), or metres slid; how fast; how far it is asked; how long it stays so
    pub open: f32, pub speed: f32, pub ask: f32, pub stay: f32 }
/// a leaf wide open
pub const WIDE: f32 = 1.62;
impl Leaf {
    pub fn swing(shop: i32, o: P, d: [f32; 2], out: [f32; 2], w: f32, m: (Mesh, Mesh), kept: bool) -> Leaf { let a = if kept { -WIDE } else { 0.0 }; Leaf { shop, slides: false, o, d, out, w, metal: m.0, glass: m.1, kept, open: a, speed: 0.0, ask: a, stay: 0.0 } }
    pub fn slide(shop: i32, o: P, d: [f32; 2], out: [f32; 2], w: f32, m: (Mesh, Mesh)) -> Leaf { Leaf { slides: true, ..Leaf::swing(shop, o, d, out, w, m, false) } }
    /// the way it lies now
    pub fn way(&self) -> [f32; 2] { if self.slides { return self.d; } let (s, c) = self.open.sin_cos(); [self.d[0] * c + self.out[0] * s, self.d[1] * c + self.out[1] * s] }
    pub fn from(&self) -> [f32; 2] { let k = if self.slides { self.open } else { 0.0 }; [self.o[0] + self.d[0] * k, self.o[1] + self.d[1] * k] }
    /// the line it bars
    pub fn line(&self) -> [f32; 4] { let (a, d) = (self.from(), self.way()); [a[0], a[1], a[0] + d[0] * self.w, a[1] + d[1] * self.w] }
    /// its place for three (its own x along it, z up): the leaf is made with its outside at y times `o` where d x o is that side
    pub fn place(&self) -> [f32; 16] {
        let (a, d) = (self.from(), self.way());
        // (map x along d, y a quarter turn left of it; three's x, z, -y)
        [d[0], 0.0, -d[1], 0.0, 0.0, 1.0, 0.0, 0.0, d[1], 0.0, d[0], 0.0, a[0], self.o[2], -a[1], 1.0]
    }
    /// a sliding leaf a step on: a motor, up to its speed and easing into the stop
    pub fn glide(&mut self, dt: f32) { let gap = self.ask - self.open; let top: f32 = if gap > 0.0 { 0.85 } else { 0.42 }; let want = gap.signum() * top.min((gap.abs() * 2.6).max(0.03)); self.speed += (want - self.speed).clamp(-2.6 * dt, 2.6 * dt); if gap.abs() < 0.002 { self.open = self.ask; self.speed = 0.0; } else { let next = self.open + self.speed * dt; self.open = if (self.ask - next) * gap < 0.0 { self.ask } else { next }; } }
}
