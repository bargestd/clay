//! What every large building walked into is made of (Chale City Mall: wasm/accra-mall; the airport: wasm/accra-airport): a mesh whose every corner says its colour and what it
//! is made of (`finish`, drawn by src/mall/material.ts), and plain shapes. A crate of its own so that a building does not bring another one's whole module with it.
//! Map axes in (x east, y north, z up), three's out (x, z, -y).
pub mod doors;
pub mod furniture;
pub mod lift;
pub mod shape;
pub use shape::Spot;

pub type P = [f32; 3];
/// what a surface is, for the shader (src/mall/material.ts FINISH)
pub mod finish { pub const PAINT: u8 = 0; pub const TILE: u8 = 1; pub const CEILING: u8 = 2; pub const METAL: u8 = 3; pub const WOOD: u8 = 4; pub const LAMP: u8 = 5; pub const CLOTH: u8 = 6; pub const GLOSS: u8 = 7; pub const PAVING: u8 = 8; pub const CARPET: u8 = 9; pub const SCREEN: u8 = 10; pub const LABEL: u8 = 11; pub const PACKS: u8 = 12; pub const TICKETS: u8 = 13; pub const ANODISED: u8 = 14; pub const SATIN: u8 = 15; pub const TILED: u8 = 16; pub const MARBLED: u8 = 17; pub const STONES: u8 = 18; pub const GLOWS: u8 = 19; pub const NEONS: u8 = 20; pub const SEAM: u8 = 21; pub const WALK: u8 = 22; pub const GARMENT: u8 = 23; pub const MIRROR: u8 = 24; pub const LEATHER: u8 = 25; pub const SLATS: u8 = 26; pub const ART: u8 = 27; pub const FOOD: u8 = 28; pub const FOYER: u8 = 29; pub const WASH: u8 = 30; pub const CHROME: u8 = 31; pub const LEDGE: u8 = 32; pub const CONCRETE: u8 = 33; pub const GRATE: u8 = 34; }

/// a mesh under way: place, normal and finish, colour
#[derive(Default, Clone)]
pub struct Mesh { pub pos: Vec<f32>, pub nrm: Vec<i8>, pub col: Vec<u8>, pub idx: Vec<u32> }
pub fn sub(a: P, b: P) -> P { [a[0] - b[0], a[1] - b[1], a[2] - b[2]] }
pub fn cross(a: P, b: P) -> P { [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]] }
pub fn unit(a: P) -> P { let l = (a[0] * a[0] + a[1] * a[1] + a[2] * a[2]).sqrt().max(1e-9); [a[0] / l, a[1] / l, a[2] / l] }
impl Mesh {
    pub fn add(&mut self, o: &Mesh) { let n = (self.pos.len() / 3) as u32; self.pos.extend(&o.pos); self.nrm.extend(&o.nrm); self.col.extend(&o.col); self.idx.extend(o.idx.iter().map(|i| i + n)); }
    pub fn vert(&mut self, p: P, n: P, c: [u8; 3], f: u8) -> u32 {
        self.pos.extend([p[0], p[2], -p[1]]);
        // (never none at all: a pixel lit by it is not a number, and at night the glow spreads that over the whole picture)
        let q = [(n[0] * 127.0) as i8, (n[2] * 127.0) as i8, (-n[1] * 127.0) as i8]; let q = if q == [0; 3] { [0, 127, 0] } else { q };
        self.nrm.extend([q[0], q[1], q[2], 0]);
        self.col.extend([c[0], c[1], c[2], f]);
        (self.pos.len() / 3 - 1) as u32
    }
    pub fn tri(&mut self, a: P, b: P, c: P, col: [u8; 3], f: u8) {
        let n = unit(cross(sub(b, a), sub(c, a)));
        let i = [self.vert(a, n, col, f), self.vert(b, n, col, f), self.vert(c, n, col, f)];
        self.idx.extend(i);
    }
    /// four corners anticlockwise from its front
    pub fn quad(&mut self, q: [P; 4], col: [u8; 3], f: u8) {
        let n = unit(cross(sub(q[1], q[0]), sub(q[3], q[0])));
        let i = q.map(|p| self.vert(p, n, col, f));
        self.idx.extend([i[0], i[1], i[2], i[0], i[2], i[3]]);
    }
    /// a box standing on `at`, its width along `d` (a unit way on the plan), its depth to the left of it
    pub fn block(&mut self, at: P, d: [f32; 2], w: f32, dep: f32, h: f32, col: [u8; 3], f: u8) {
        let q = |i: f32, j: f32, k: f32| -> P { [at[0] + d[0] * i * w * 0.5 - d[1] * j * dep * 0.5, at[1] + d[1] * i * w * 0.5 + d[0] * j * dep * 0.5, at[2] + k * h] };
        let (a, b, c, e) = (q(-1., -1., 0.), q(1., -1., 0.), q(1., 1., 0.), q(-1., 1., 0.));
        let (a1, b1, c1, e1) = (q(-1., -1., 1.), q(1., -1., 1.), q(1., 1., 1.), q(-1., 1., 1.));
        for s in [[a, b, b1, a1], [b, c, c1, b1], [c, e, e1, c1], [e, a, a1, e1], [a1, b1, c1, e1], [e, c, b, a]] { self.quad(s, col, f); }
    }
}
