//! A model's three levels as they are made: near, true sections (angles, plates, discs); middle, a strip for each member,
//! which the page draws as covered as the member is wide; far, a few fat strips with how much of each is steel. Frame:
//! three's axes, y up, x across the line (+ its left as drawn), z along it; metres.

pub type P = [f32; 3];
pub fn add(a: P, b: P) -> P { [a[0] + b[0], a[1] + b[1], a[2] + b[2]] }
pub fn sub(a: P, b: P) -> P { [a[0] - b[0], a[1] - b[1], a[2] - b[2]] }
pub fn mul(a: P, k: f32) -> P { [a[0] * k, a[1] * k, a[2] * k] }
pub fn dot(a: P, b: P) -> f32 { a[0] * b[0] + a[1] * b[1] + a[2] * b[2] }
pub fn cross(a: P, b: P) -> P { [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]] }
pub fn len(a: P) -> f32 { dot(a, a).sqrt() }
pub fn norm(a: P) -> P { mul(a, 1.0 / len(a).max(1e-9)) }
pub fn mix(a: P, b: P, t: f32) -> P { [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t] }

/// the materials (src/render/grid MATS holds what each looks like, in this order)
pub mod mat {
    pub const STEEL: u8 = 0; pub const ALU: u8 = 1; pub const PORCELAIN: u8 = 2; pub const GLASS: u8 = 3; pub const PAINT: u8 = 4;
    pub const RUBBER: u8 = 5; pub const CONCRETE: u8 = 6; pub const DUCT_BLUE: u8 = 7; pub const DUCT_GREY: u8 = 8; pub const SIGN: u8 = 10;
    pub const WIRE: u8 = 13;
}
/// a vertex's flags: the tower's own steel (what a paint covers)
pub const F_STEEL: u8 = 1;

#[derive(Clone, Copy)]
pub struct Vert { pub p: P, pub n: P, pub uv: [f32; 2], pub mat: u8, pub fl: u8 }
#[derive(Default)]
pub struct Mesh { pub v: Vec<Vert>, pub i: Vec<u32> }
#[derive(Clone, Copy)]
pub struct Strip { pub a: P, pub b: P, pub r: f32, pub mat: u8, pub fl: u8 }
/// a fat strip of the far level: its half width at either end, how much of it is steel (0 to 1)
#[derive(Clone, Copy)]
pub struct Fat { pub a: P, pub b: P, pub ra: f32, pub rb: f32, pub dens: f32, pub mat: u8 }
/// where a wire's string hangs or pulls from; `earth` a shield wire, clamped with no string
#[derive(Clone, Copy)]
pub struct Hold { pub p: P, pub earth: bool }

#[derive(Default)]
pub struct Model {
    pub near: Mesh, pub mid: Mesh, pub nstrips: Vec<Strip>, pub mstrips: Vec<Strip>, pub far: Vec<Fat>, pub holds: Vec<Hold>,
    /// boxes that stop a car or a person: middle, half sizes (its frame)
    pub solids: Vec<(P, P)>,
}

thread_local! { static COARSE: std::cell::Cell<bool> = const { std::cell::Cell::new(false) }; }
/// makes a model's near mesh in its second cut, for where a round thing's sides and a plate's edge are under a pixel or so: the
/// same shapes with half the sides, half the sheds, angles without their thin edges, nothing under a few centimetres
pub fn coarsely<T>(on: bool, f: impl FnOnce() -> T) -> T { COARSE.with(|c| c.set(on)); let r = f(); COARSE.with(|c| c.set(false)); r }
pub fn coarse() -> bool { COARSE.with(|c| c.get()) }

impl Mesh {
    pub fn quad(&mut self, q: [P; 4], mat: u8, fl: u8) {
        let n = norm(cross(sub(q[1], q[0]), sub(q[2], q[0])));
        self.quad_uv(q, n, [[0.0, 1.0], [1.0, 1.0], [1.0, 0.0], [0.0, 0.0]], mat, fl);
    }
    pub fn quad_uv(&mut self, q: [P; 4], n: P, uv: [[f32; 2]; 4], mat: u8, fl: u8) {
        let b = self.v.len() as u32;
        for k in 0..4 { self.v.push(Vert { p: q[k], n, uv: uv[k], mat, fl }); }
        self.i.extend([b, b + 1, b + 2, b, b + 2, b + 3]);
    }
    /// a box: its middle, three half axes
    pub fn bx(&mut self, c: P, x: P, y: P, z: P, mat: u8, fl: u8) {
        let at = |a: f32, b: f32, d: f32| add(c, add(mul(x, a), add(mul(y, b), mul(z, d))));
        let half = [len(x), len(y), len(z)];
        let cut = coarse();
        if cut && half.iter().all(|h| *h < 0.035) { return; }
        let thin = (0..3).min_by(|a, b| half[*a].total_cmp(&half[*b])).unwrap();
        for (n, u, v) in [(0, 1, 2), (1, 2, 0), (2, 0, 1)] {
            // (a face too narrow to be seen; never a plate's own two)
            if cut && n != thin && half[u].min(half[v]) < 0.012 { continue; }
            for s in [1.0f32, -1.0] {
                let q = [[-1.0f32, -1.0], [1.0, -1.0], [1.0, 1.0], [-1.0, 1.0]].map(|[a, b]| { let mut k = [0.0; 3]; k[n] = s; k[u] = a * s; k[v] = b; at(k[0], k[1], k[2]) });
                self.quad(q, mat, fl);
            }
        }
    }
    /// a tapering block standing on y0: half widths at its foot and its top
    pub fn stub(&mut self, x: f32, z: f32, y0: f32, y1: f32, w0: f32, w1: f32, mat: u8) {
        let c = [[1.0, 1.0], [1.0, -1.0], [-1.0, -1.0], [-1.0, 1.0f32]];
        let at = |k: usize, y: f32, w: f32| [x + c[k][0] * w, y, z + c[k][1] * w];
        for k in 0..4 { let j = (k + 1) % 4; self.quad([at(k, y0, w0), at(j, y0, w0), at(j, y1, w1), at(k, y1, w1)], mat, 0); }
        self.quad([at(0, y1, w1), at(1, y1, w1), at(2, y1, w1), at(3, y1, w1)], mat, 0);
    }
    /// a round thing turned about the axis from `o` along `d`: (how far along, radius) rings, `n` sides; a ring given twice
    /// is a crease
    pub fn lathe(&mut self, o: P, d: P, rings: &[(f32, f32)], n: usize, mat: u8, fl: u8) {
        let n = if coarse() { (n * 5 / 8).max(if rings.iter().any(|r| r.1 > 0.3) { 9 } else { 6 }) } else { n };
        let d = norm(d);
        let u = norm(cross(if d[1].abs() < 0.9 { [0.0, 1.0, 0.0] } else { [1.0, 0.0, 0.0] }, d));
        let v = cross(d, u);
        let slope = |a: (f32, f32), b: (f32, f32)| { let (dt, dr) = (b.0 - a.0, b.1 - a.1); let l = dt.hypot(dr).max(1e-9); (dt / l, -dr / l) };
        let base = self.v.len() as u32;
        let m = rings.len();
        for (k, r) in rings.iter().enumerate() {
            // (the normal between the two sides that meet here; at a crease, its own side's)
            let same = |a: usize, b: usize| (rings[a].0 - rings[b].0).abs() + (rings[a].1 - rings[b].1).abs() < 1e-6;
            let mut s = (0.0, 0.0);
            if k > 0 && !same(k, k - 1) { let q = slope(rings[k - 1], *r); s = (s.0 + q.0, s.1 + q.1); }
            if k + 1 < m && !same(k, k + 1) { let q = slope(*r, rings[k + 1]); s = (s.0 + q.0, s.1 + q.1); }
            for i in 0..=n {
                let (y, x) = (i as f32 / n as f32 * std::f32::consts::TAU).sin_cos();
                let o1 = add(mul(u, x), mul(v, y));
                self.v.push(Vert { p: add(o, add(mul(d, r.0), mul(o1, r.1))), n: norm(add(mul(o1, s.0), mul(d, s.1))), uv: [0.0; 2], mat, fl });
            }
        }
        let w = n as u32 + 1;
        for k in 0..m as u32 - 1 {
            if (rings[k as usize].0 - rings[k as usize + 1].0).abs() + (rings[k as usize].1 - rings[k as usize + 1].1).abs() < 1e-6 { continue; }
            for i in 0..n as u32 {
                let (a, b, c, e) = (base + k * w + i, base + k * w + i + 1, base + (k + 1) * w + i + 1, base + (k + 1) * w + i);
                if rings[k as usize].1 > 1e-5 { self.i.extend([a, b, c]); }
                if rings[k as usize + 1].1 > 1e-5 { self.i.extend([a, c, e]); }
            }
        }
    }
}

impl Model {
    /// a steel angle from a to b: its heel on the line, one flange towards `u`, the other towards `v`, `w` wide, `t` thick
    pub fn angle(&mut self, a: P, b: P, u: P, v: P, w: f32, t: f32) {
        let d = norm(sub(b, a));
        let u = norm(sub(u, mul(d, dot(u, d))));
        let v = norm(sub(sub(v, mul(d, dot(v, d))), mul(u, dot(v, u))));
        let s = [[0.0, 0.0], [w, 0.0], [w, t], [t, t], [t, w], [0.0, w]].map(|[x, y]| add(mul(u, x), mul(v, y)));
        // (wound so every side looks out, whichever way round the two flanges are)
        let flip = dot(cross(u, v), d) < 0.0;
        for k in 0..6 {
            if coarse() && (k == 1 || k == 4) { continue; }
            let j = (k + 1) % 6;
            let q = [add(a, s[k]), add(a, s[j]), add(b, s[j]), add(b, s[k])];
            self.near.quad(if flip { [q[1], q[0], q[3], q[2]] } else { q }, mat::STEEL, F_STEEL);
        }
        let c = add(mul(u, w * 0.3), mul(v, w * 0.3));
        self.mstrips.push(Strip { a: add(a, c), b: add(b, c), r: w * 0.56, mat: mat::STEEL, fl: F_STEEL });
    }
    /// a thin round thing at every level: a rod, a cable
    pub fn rod(&mut self, a: P, b: P, r: f32, mat: u8, mid: bool) {
        let s = Strip { a, b, r, mat, fl: 0 };
        self.nstrips.push(s);
        if mid { self.mstrips.push(s); }
    }
    pub fn bounds(&self) -> (f32, f32) {
        let (mut h, mut r) = (0.0f32, 0.0f32);
        let mut on = |p: P| { h = h.max(p[1]); r = r.max(p[0].hypot(p[2])); };
        self.near.v.iter().for_each(|v| on(v.p));
        self.mid.v.iter().for_each(|v| on(v.p));
        self.mstrips.iter().chain(&self.nstrips).for_each(|s| { on(s.a); on(s.b); });
        (h, r)
    }
    /// a mesh unit (m): the whole model within an i16
    pub fn unit(&self) -> f32 {
        let mut m = 0.01f32;
        let mut on = |p: P| p.iter().for_each(|x| m = m.max(x.abs()));
        self.near.v.iter().for_each(|v| on(v.p));
        self.mid.v.iter().for_each(|v| on(v.p));
        self.mstrips.iter().chain(&self.nstrips).for_each(|s| { on(s.a); on(s.b); });
        (m + 0.01) / 32767.0
    }
}

fn oct(n: P) -> [i8; 2] {
    let s = n[0].abs() + n[1].abs() + n[2].abs();
    let (mut x, mut y) = (n[0] / s, n[1] / s);
    if n[2] < 0.0 {
        let (a, b) = (x, y);
        x = (1.0 - b.abs()) * if a < 0.0 { -1.0 } else { 1.0 };
        y = (1.0 - a.abs()) * if b < 0.0 { -1.0 } else { 1.0 };
    }
    [(x * 127.0).round() as i8, (y * 127.0).round() as i8]
}
/// 12 bytes a vertex, as the masts' (tools/masts/mastmesh write): i16 position, u8 uv, material, flags, i8 normal
pub fn pack(m: &Mesh, q: f32) -> Vec<i16> {
    let mut o = Vec::with_capacity(m.v.len() * 6);
    for v in &m.v {
        for x in v.p { o.push((x / q).round() as i16); }
        let n = oct(v.n);
        o.push(i16::from_le_bytes([(v.uv[0] * 255.0) as u8, (v.uv[1] * 255.0) as u8]));
        o.push(i16::from_le_bytes([v.mat, v.fl]));
        o.push(i16::from_le_bytes([n[0] as u8, n[1] as u8]));
    }
    o
}
/// 16 bytes a corner, four a strip: i16 position, u16 half width (0.1 mm), i8 direction and side, material, flags
pub fn pack_strips(s: &[Strip], q: f32) -> Vec<i16> {
    let mut o = Vec::with_capacity(s.len() * 32);
    for s in s {
        let d = norm(sub(s.b, s.a)).map(|x| (x * 127.0).round() as i8 as u8);
        for (p, sd) in [(s.a, -1i8), (s.a, 1), (s.b, 1), (s.b, -1)] {
            for x in p { o.push((x / q).round() as i16); }
            o.push((s.r * 1e4).round().min(65535.0) as u16 as i16);
            o.push(i16::from_le_bytes([d[0], d[1]]));
            o.push(i16::from_le_bytes([d[2], sd as u8]));
            o.push(i16::from_le_bytes([s.mat, s.fl]));
            o.push(0);
        }
    }
    o
}
