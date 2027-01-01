//! What the parts are laid in: a frame on the plan, and the faces a part is made of.
pub type P3 = [f64; 3];

/// a frame on the plan: u along the bearing `h` (degrees clockwise from north), v to its right. Seen from in front of a face
/// that looks along +v, u runs to the right
#[derive(Clone, Copy, Debug)]
pub struct Frame { pub o: [f64; 2], pub u: [f64; 2], pub v: [f64; 2] }
impl Frame {
    pub fn new(x: f64, y: f64, h: f64) -> Frame { let (s, c) = h.to_radians().sin_cos(); Frame { o: [x, y], u: [s, c], v: [c, -s] } }
    pub fn at(&self, u: f64, v: f64) -> [f64; 2] { [self.o[0] + self.u[0] * u + self.v[0] * v, self.o[1] + self.u[1] * u + self.v[1] * v] }
    pub fn p(&self, u: f64, v: f64, z: f64) -> P3 { let q = self.at(u, v); [q[0], q[1], z] }
    /// a place on the map as this frame has it
    pub fn of(&self, x: f64, y: f64) -> [f64; 2] { let d = [x - self.o[0], y - self.o[1]]; [d[0] * self.u[0] + d[1] * self.u[1], d[0] * self.v[0] + d[1] * self.v[1]] }
    /// the bearing of its u (degrees)
    pub fn bearing(&self) -> f64 { self.u[0].atan2(self.u[1]).to_degrees() }
}

/// what a face is made of: its colour (sRGB, red the highest byte), its finish (src/gen/hero/out.ts FIN, 16 + a cell of the
/// signs' sheet, LAMP, LIT), how rough, how much metal, how dark in its corner, how worn
#[derive(Clone, Copy, PartialEq, Debug)]
pub struct Paint { pub rgb: u32, pub fin: u8, pub e: [u8; 4] }
pub mod fin {
    pub const RENDER: u8 = 0;
    pub const CONCRETE: u8 = 1;
    pub const ACP: u8 = 2;
    pub const TILE: u8 = 4;
    pub const METAL: u8 = 6;
    pub const LOUVRE: u8 = 8;
    pub const RIBBED: u8 = 10;
    pub const SIGN: u8 = 16;
    pub const LAMP: u8 = 48;
    /// its own colour given off at night
    pub const LIT: u8 = 65;
}
const fn q(v: f64) -> u8 { (v * 255.0) as u8 }
/// a ribbed sheet's metalness that says: lamps are set in it, and at night the floor they light gives it light back (src/render/heroMaterial.ts hUnder)
const UNDERLIT: u8 = 2;
/// a metalness that says: inside a shop, whose lamps are on by day too (the same, hIndoors)
const INDOORS: u8 = 3;
impl Paint {
    pub const fn acp(rgb: u32) -> Paint { Paint { rgb, fin: fin::ACP, e: [q(0.34), q(0.35), 255, 0] } }
    pub const fn metal(rgb: u32) -> Paint { Paint { rgb, fin: fin::METAL, e: [q(0.42), q(0.8), 255, 0] } }
    pub const fn render(rgb: u32) -> Paint { Paint { rgb, fin: fin::RENDER, e: [q(0.86), 0, 255, 0] } }
    pub const fn concrete(rgb: u32) -> Paint { Paint { rgb, fin: fin::CONCRETE, e: [q(0.92), 0, 255, 0] } }
    pub const fn sheet(rgb: u32) -> Paint { Paint { rgb, fin: fin::RIBBED, e: [q(0.5), q(0.3), 255, 0] } }
    /// a ceiling of sheets with lamps in it
    pub const fn soffit(rgb: u32, lit: bool) -> Paint { Paint { rgb, fin: fin::RIBBED, e: [q(0.5), if lit { UNDERLIT } else { q(0.3) }, 255, 0] } }
    pub const fn tile(rgb: u32) -> Paint { Paint { rgb, fin: fin::TILE, e: [q(0.35), 0, 255, 0] } }
    pub const fn lamp(rgb: u32) -> Paint { Paint { rgb, fin: fin::LAMP, e: [q(0.3), 0, 255, 0] } }
    pub const fn lit(rgb: u32) -> Paint { Paint { rgb, fin: fin::LIT, e: [q(0.3), 0, 255, 0] } }
    /// in a shop: what its lamps throw on it is its own, by day and by night
    pub fn indoors(mut self) -> Paint { self.e[1] = INDOORS; self }
    pub fn worn(mut self, k: f64) -> Paint { self.e[3] = q(k.clamp(0.0, 1.0)); self }
    pub fn dark(mut self, k: f64) -> Paint { self.e[2] = q(k.clamp(0.0, 1.0)); self }
}

/// a pane of glass with a room behind it that is not there (src/gen/hero/build.ts setGlass, shopRoomPane)
#[derive(Clone, Copy)]
pub struct Pane { pub c: [u8; 4], pub room: [u8; 4], pub bar: [u8; 4] }

pub const SOLID: u8 = 0;
pub const LEAN: u8 = 1;
pub const FULL: u8 = 2;
/// what the faces go to: the collision's pieces, Low and Medium's near mesh in plain colours, or the authored buildings' faces
pub trait Out {
    const LEVEL: u8;
    /// a station begins
    fn begin(&mut self) {}
    fn paint(&mut self, _p: Paint) {}
    /// small parts, drawn from near alone
    fn near(&mut self, _on: bool) {}
    /// what comes next stands on this ground
    fn ground(&mut self, _z: f64) {}
    /// a flat face of three or more corners (the city's metres and height), counter-clockwise from the side it is seen on. `uv`: at
    /// the first corner and the third
    fn face(&mut self, c: &[P3], uv: [f64; 4]);
    fn pane(&mut self, _c: &[P3; 4], _uv: [f64; 4], _p: Pane) {}
}

/// one station's way of laying: where it goes, the frame it is in, the ground its heights are told from
pub struct Lay<'a, T: Out> { pub to: &'a mut T, pub f: Frame, pub g: f64 }
impl<T: Out> Lay<'_, T> {
    pub const DRAWN: bool = T::LEVEL != SOLID;
    pub const FULL: bool = T::LEVEL == FULL;
    pub fn paint(&mut self, p: Paint) { self.to.paint(p); }
    pub fn near(&mut self, on: bool) { self.to.near(on); }
    pub fn within<'b>(&'b mut self, f: Frame, g: f64) -> Lay<'b, T> { Lay { to: self.to, f, g } }

    /// a face turned to look along `out` (u, v, up). On an upright one the coordinates are metres along it and metres over the
    /// ground (the dust is at its foot), on a level one the frame's own metres
    pub fn face(&mut self, c: &[P3], out: P3) { self.turned(c, out, None); }
    /// the same with its own coordinates at the first corner and the third (a sign's)
    pub fn face_uv(&mut self, c: &[P3; 4], out: P3, uv: [f64; 4]) { self.turned(c, out, Some(uv)); }
    fn turned(&mut self, c: &[P3], out: P3, uv: Option<[f64; 4]>) {
        let n = normal(c);
        // (the frame's u, v, up are a left-handed set: u east of north, v to its right)
        let back = n[0] * out[0] + n[1] * out[1] + n[2] * out[2] >= 0.0;
        let k = c.len();
        let mut w = [[0.0; 3]; 8];
        for i in 0..k { w[i] = c[if back { k - 1 - i } else { i }]; }
        let uv = match uv {
            Some(q) => if back { [q[0], q[3], q[2], q[1]] } else { q },
            None => {
                let (a, b, e) = (w[0], w[1], w[2]);
                if n[2].abs() > 0.7 * (n[0] * n[0] + n[1] * n[1] + n[2] * n[2]).sqrt() { [a[0], a[1], e[0], e[1]] }
                else { let l = (b[0] - a[0]).hypot(b[1] - a[1]); let l = if l < 1e-6 { (e[0] - a[0]).hypot(e[1] - a[1]) } else { l }; [0.0, a[2] - self.g, l, e[2] - self.g] }
            }
        };
        for p in &mut w[..k] { *p = self.f.p(p[0], p[1], p[2]); }
        self.to.face(&w[..k], uv);
    }
    /// the sides of a box
    pub fn sides(&mut self, u: [f64; 2], v: [f64; 2], z: [f64; 2]) { self.some(u, v, z, 15); }
    /// a level face
    pub fn flat(&mut self, u: [f64; 2], v: [f64; 2], z: f64, up: f64) { self.face(&[[u[0], v[0], z], [u[1], v[0], z], [u[1], v[1], z], [u[0], v[1], z]], [0.0, 0.0, up]); }
    /// a box: `which` 1 -u, 2 +u, 4 -v, 8 +v, 16 top, 32 underside
    pub fn some(&mut self, u: [f64; 2], v: [f64; 2], z: [f64; 2], which: u8) {
        for (k, d) in [(0usize, -1.0), (1, 1.0)] {
            if which & [1, 2][k] != 0 { self.face(&[[u[k], v[0], z[0]], [u[k], v[1], z[0]], [u[k], v[1], z[1]], [u[k], v[0], z[1]]], [d, 0.0, 0.0]); }
            if which & [4, 8][k] != 0 { self.face(&[[u[0], v[k], z[0]], [u[1], v[k], z[0]], [u[1], v[k], z[1]], [u[0], v[k], z[1]]], [0.0, d, 0.0]); }
        }
        if which & 16 != 0 { self.flat(u, v, z[1], 1.0); }
        if which & 32 != 0 { self.flat(u, v, z[0], -1.0); }
    }
    /// a box, all of it
    pub fn block(&mut self, u: [f64; 2], v: [f64; 2], z: [f64; 2]) { self.some(u, v, z, 63); }
    /// a box standing on something
    pub fn stand(&mut self, u: [f64; 2], v: [f64; 2], z: [f64; 2]) { self.some(u, v, z, if Self::DRAWN { 31 } else { 63 }); }
    /// a straight bar between two places, of `n` sides
    pub fn bar(&mut self, a: P3, b: P3, r: f64, n: usize) {
        let d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
        let s = unit(cross(d, if d[2].abs() > 0.9 * (d[0].abs() + d[1].abs() + d[2].abs()) { [1.0, 0.0, 0.0] } else { [0.0, 0.0, 1.0] }));
        let t = unit(cross(d, s));
        let way = |k: f64| { let (sn, cs) = (k * std::f64::consts::TAU / n as f64).sin_cos(); [0, 1, 2].map(|i| cs * s[i] + sn * t[i]) };
        let on = |p: P3, k: f64| { let w = way(k); [0, 1, 2].map(|i| p[i] + r * w[i]) };
        for k in 0..n { let (i, j) = (k as f64 - 0.5, k as f64 + 0.5); self.face(&[on(a, i), on(b, i), on(b, j), on(a, j)], way(k as f64)); }
    }
    /// bars one after another
    pub fn pipe(&mut self, p: &[P3], r: f64, n: usize) { for w in p.windows(2) { self.bar(w[0], w[1], r, n); } }
    /// a round column
    pub fn round(&mut self, c: [f64; 2], r: f64, z: [f64; 2]) { self.bar([c[0], c[1], z[0]], [c[0], c[1], z[1]], r, if Self::FULL { 12 } else { 8 }); }
}

/// the normal of a face as its corners run (not made one long)
pub fn normal(c: &[P3]) -> P3 {
    let e = |i: usize, k: usize| c[i][k] - c[0][k];
    let mut n = [0.0; 3];
    for i in 1..c.len() - 1 { let (a, b) = ([e(i, 0), e(i, 1), e(i, 2)], [e(i + 1, 0), e(i + 1, 1), e(i + 1, 2)]); let x = cross(a, b); for k in 0..3 { n[k] += x[k]; } }
    n
}
pub fn cross(p: P3, q: P3) -> P3 { [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]] }
pub fn unit(p: P3) -> P3 { let l = (p[0] * p[0] + p[1] * p[1] + p[2] * p[2]).sqrt().max(1e-12); p.map(|v| v / l) }
/// a colour so much lighter or darker
pub fn shade(rgb: u32, k: f64) -> u32 { [16, 8, 0].iter().fold(0, |a, &s| a | (((((rgb >> s) & 255) as f64 * k).clamp(0.0, 255.0) as u32) << s)) }
