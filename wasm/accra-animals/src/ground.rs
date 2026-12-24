//! The ground's height under them, from the terrain's own corners: asked of the page where they are not known, kept in a
//! table of a fixed size (a corner that lands on another's place takes it).
pub const STEP: f32 = 3.90625;
const N: usize = 1 << 14;
pub struct Ground { key: Vec<u32>, h: Vec<f32>, asked: Vec<u32>, pub x0: f64, pub z0: f64, pub ask: Vec<i32>, now: u32 }
#[inline] fn slot(i: i32, j: i32) -> (usize, u32) { let k = ((i as u32) << 16 | (j as u32 & 0xffff)).wrapping_add(1); let mut h = k.wrapping_mul(0x9e37_79b1); h ^= h >> 15; ((h as usize) & (N - 1), k) }
impl Ground {
    pub fn new(x0: f64, z0: f64) -> Ground { Ground { key: vec![0; N], h: vec![0.0; N], asked: vec![0; N], x0, z0, ask: Vec::with_capacity(4096), now: 100 } }
    pub fn frame(&mut self) { self.now += 1; self.ask.clear(); }
    pub fn put(&mut self, i: i32, j: i32, h: f32) { let (s, k) = slot(i, j); self.key[s] = k; self.h[s] = h; }
    pub fn forget(&mut self) { self.key.fill(0); self.asked.fill(0); }
    fn corner(&mut self, i: i32, j: i32) -> Option<f32> {
        let (s, k) = slot(i, j);
        if self.key[s] == k { return Some(self.h[s]); }
        // (asked again only after a while: the answer takes a few frames)
        if self.now - self.asked[s] > 40 && self.ask.len() < 4000 { self.asked[s] = self.now; self.ask.push(i); self.ask.push(j); }
        None
    }
    /// the drawn terrain's height: two triangles a cell, split as it splits them
    pub fn at(&mut self, x: f64, z: f64) -> Option<f32> {
        let (u, v) = ((x - self.x0) as f32 / STEP, (z - self.z0) as f32 / STEP);
        let (i, j) = (u.floor(), v.floor()); let (f, g) = (u - i, v - j); let (i, j) = (i as i32, j as i32);
        let (a, b, c, d) = (self.corner(i, j), self.corner(i + 1, j), self.corner(i, j + 1), self.corner(i + 1, j + 1));
        let (a, b, c, d) = (a?, b?, c?, d?);
        Some(if f + g < 1.0 { a + (b - a) * f + (c - a) * g } else { d + (c - d) * (1.0 - f) + (b - d) * (1.0 - g) })
    }
}
