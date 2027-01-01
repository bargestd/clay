//! A screen as a list of plates and letters, sixteen numbers each: middle, size, (cos, sin) of its turn, corner's round, unused, the letter's cell (none: plain), colour.
//! Written here a few times a second and drawn by the page in one go (src/render/plates.ts). First the train's (wasm/accra-train screen.rs, Dec 2026), shared since the jet's flight deck.
pub type C = [f32; 4];
/// letters without the allocator
pub struct Txt { pub b: [u8; 64], pub n: usize }
impl Default for Txt { fn default() -> Self { Self::new() } }
impl Txt {
    pub fn new() -> Txt { Txt { b: [0; 64], n: 0 } }
    pub fn s(mut self, t: &[u8]) -> Txt { for &c in t { if self.n < 64 { self.b[self.n] = c; self.n += 1; } } self }
    pub fn n(mut self, v: f32, dec: u32) -> Txt { let k = 10u32.pow(dec); let q = (v.abs() * k as f32 + 0.5) as u32; if v < 0.0 && q > 0 { self = self.s(b"-"); } let mut d = [0u8; 10]; let mut i = 0; let mut x = q; while i <= dec as usize || x > 0 { d[i] = b'0' + (x % 10) as u8; x /= 10; i += 1; } for j in (0..i).rev() { if dec > 0 && j + 1 == dec as usize { self = self.s(b"."); } self = self.s(&[d[j]]); } self }
    pub fn two(self, v: u32) -> Txt { self.s(&[b'0' + (v / 10 % 10) as u8, b'0' + (v % 10) as u8]) }
    pub fn clock(self, t: f32, sec: bool) -> Txt { let q = t.max(0.0) as u32; let a = self.two(q / 3600 % 24).s(b":").two(q / 60 % 60); if sec { a.s(b":").two(q % 60) } else { a } }
    pub fn far(self, m: f32) -> Txt { if m < 1000.0 { self.n((m / 10.0).round() * 10.0, 0).s(b" m") } else { self.n(m / 1000.0, 1).s(b" km") } }
}
/// what writes: the list, how far each letter moves the pen (of its size), where the letters stand in the picture (eighths of a 2048 wide one: their top, its height), the screen's own corner
pub struct Pen { pub q: Vec<f32>, pub last: Vec<f32>, wide: [f32; 96], top: f32, tall: f32, pub o: [f32; 2] }
impl Pen {
    pub fn new(wide: &[f32], top: f32, tall: f32, most: usize) -> Pen { let mut w = [0.5; 96]; for (a, b) in w.iter_mut().zip(wide) { *a = *b; } Pen { q: Vec::with_capacity(16 * most), last: Vec::with_capacity(16 * most), wide: w, top, tall, o: [0.0; 2] } }
    /// begun anew, the last one kept to be held against it
    pub fn fresh(&mut self) { std::mem::swap(&mut self.q, &mut self.last); self.q.clear(); }
    pub fn changed(&self) -> bool { self.q != self.last }
    pub fn put(&mut self, x: f32, y: f32, w: f32, h: f32, turn: f32, round: f32, c: C) { let (s, k) = turn.sin_cos(); self.q.extend_from_slice(&[self.o[0] + x, self.o[1] + y, w, h, k, s, round, 0.0, 0.0, 0.0, 0.0, 0.0, c[0], c[1], c[2], c[3]]); }
    /** a plate by its left top corner */ pub fn plate(&mut self, x: f32, y: f32, w: f32, h: f32, round: f32, c: C) { self.put(x + w * 0.5, y + h * 0.5, w, h, 0.0, round, c); }
    pub fn len(&self, t: &[u8], size: f32) -> f32 { t.iter().map(|&c| self.wide[(c.max(32) - 32).min(95) as usize]).sum::<f32>() * size }
    /** words, their middle height at y; `side` 0 from x on, 1 about x, 2 up to x */
    pub fn say(&mut self, x: f32, y: f32, size: f32, side: u32, c: C, t: &[u8]) {
        let mut x = x - self.len(t, size) * [0.0, 0.5, 1.0][side as usize];
        for &l in t { let k = (l.max(32) - 32).min(95) as usize; let w = self.wide[k] * size;
            // (a cell is 64 of the picture's points, the letter 48 high in it, its pen 8 in)
            if k > 0 { let e = size * 64.0 / 48.0; let (u, v) = ((k % 32) as f32 * 8.0, self.top + (k / 32) as f32 * 8.0); self.q.extend_from_slice(&[self.o[0] + x + e * 0.5 - size * 8.0 / 48.0, self.o[1] + y, e, e, 1.0, 0.0, 0.0, 1.0, u / 256.0, v / self.tall, (u + 8.0) / 256.0, (v + 8.0) / self.tall, c[0], c[1], c[2], c[3]]); }
            x += w; }
    }
    pub fn txt(&mut self, x: f32, y: f32, size: f32, side: u32, c: C, t: Txt) { let (b, n) = (t.b, t.n); self.say(x, y, size, side, c, &b[..n]); }
}
