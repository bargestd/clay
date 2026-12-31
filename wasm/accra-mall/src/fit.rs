//! The shops fitted out: bays along the walls, tables on the floor, a counter, and the goods on them, worked out from the shop's own shape, its trade and a
//! seed. What stands is one mesh a shop; what is for sale is instances of a few pieces every shop shares (`piece`), each with a plain far form.
//! A thing's own axes: x along the wall, y out from it, z up, its middle on the floor or on what it stands on.
use super::{finish::*, food, shops, stock::{self, Stock}, sub, unit, wares, Mall, Mesh, P};
use std::f32::consts::{PI, TAU};
use wasm_bindgen::prelude::*;

/// the colour a copy brings (material.ts)
pub(crate) const OWN: [u8; 3] = [255, 0, 255];
pub const SHIRT: usize = 0; pub const JACKET: usize = 1; pub const FOLDED: usize = 2; pub const TROUSERS: usize = 3; pub const FROCK: usize = 4; pub const PIECES: usize = stock::PIECES;

pub(crate) struct Rng(pub u32);
impl Rng {
    pub fn new(seed: u32) -> Rng { let mut r = Rng(seed.wrapping_mul(0x9E37_79B9) | 1); r.f(); r.f(); r }
    pub fn f(&mut self) -> f32 { let mut x = self.0; x ^= x << 13; x ^= x >> 17; x ^= x << 5; self.0 = x; (x >> 8) as f32 / 16_777_216.0 }
    pub fn of<T: Copy>(&mut self, a: &[T]) -> T { a[((self.f() * a.len() as f32) as usize).min(a.len() - 1)] }
}

/// a skin over rings of points (each the same count, going round anticlockwise seen from the end the rings start from), smooth
pub(crate) fn skin(m: &mut Mesh, rings: &[Vec<P>], col: [u8; 3], f: u8) {
    let n = rings[0].len();
    let at = |r: usize, i: usize| rings[r][i % n];
    let base = (m.pos.len() / 3) as u32;
    for r in 0..rings.len() { for i in 0..n {
        let u = sub(at(r, i + 1), at(r, i + n - 1));
        let v = sub(rings[(r + 1).min(rings.len() - 1)][i], rings[r.saturating_sub(1)][i]);
        m.vert(at(r, i), unit(super::cross(v, u)), col, f);
    } }
    for r in 0..rings.len() - 1 { for i in 0..n { let (a, b, c, d) = ((r * n + i) as u32, (r * n + (i + 1) % n) as u32, ((r + 1) * n + (i + 1) % n) as u32, ((r + 1) * n + i) as u32); m.idx.extend([a + base, c + base, b + base, a + base, d + base, c + base]); } }
}
pub(crate) fn ring(c: P, rx: f32, ry: f32, n: usize, wave: f32, turn: f32) -> Vec<P> { (0..n).map(|i| { let a = i as f32 / n as f32 * TAU; let k = 1.0 + wave * (a * 3.0 + turn).sin(); [c[0] + a.cos() * rx * k, c[1] + a.sin() * ry * k, c[2]] }).collect() }
pub(crate) const X: [f32; 2] = [1.0, 0.0];

/// what is for sale, once each: `far` its plain form
pub fn piece(k: usize, far: bool) -> Mesh {
    if k >= stock::FAR_ROW { return stock::piece(k); }
    if k >= wares::FIRST { return wares::piece(k, far); }
    if k > FROCK { return food::piece(k, far); }
    let mut m = Mesh::default();
    let steel = [170, 172, 176];
    match (k, far) {
        // (hung from the rail: the hook's top is the middle; it faces along y)
        (SHIRT | JACKET, true) => m.block([0.0, 0.0, -0.86], X, 0.46, 0.06, 0.76, OWN, GARMENT),
        (SHIRT | JACKET, false) => {
            let j = k == JACKET; let long = if j { 0.78 } else { 0.72 };
            let r: Vec<(f32, f32, f32, f32)> = [(0.0, 0.055, 0.036, 0.0), (0.04, 0.16, 0.046, 0.0), (0.1, 0.216, 0.055, 0.04), (0.45, 0.205, 0.05, 0.12), (0.99, 0.222, 0.042, 0.2), (1.0, 0.21, 0.032, 0.2)].iter().map(|q| (-0.09 - q.0 * long, q.1, q.2, q.3)).collect();
            wares::trunk(&mut m, &r, 10, OWN, GARMENT);
            for s in [-1.0f32, 1.0] { let e = if j { -0.66 } else { -0.56 }; wares::sleeve(&mut m, s, &[([0.13, 0.0, -0.15], 0.04), ([0.2, 0.0, -0.18], 0.052), ([0.242, 0.0, -0.25], 0.054), ([0.268, 0.004, -0.42], 0.044), ([0.262, 0.01, e], 0.036)], 6, OWN, GARMENT); }
            if j { wares::dressed(&mut m, &r, -0.1, 2); }
            wares::hanger(&mut m, -0.08, false);
        }
        (FOLDED, true) => m.block([0.0, 0.0, 0.0], X, 0.26, 0.32, 0.034, OWN, GARMENT),
        // (a rounded slab: the fold to the front)
        (FOLDED, false) => {
            let h = 0.036; let r: Vec<Vec<P>> = [(1.0f32, 0.014f32), (0.8, 0.003), (0.45, 0.0), (0.12, 0.004), (0.0, 0.014)].iter().map(|q| wares::soft([0.0, 0.0, q.0 * h], 0.13 - q.1, 0.16 - q.1, 14, 0.3)).collect();
            skin(&mut m, &r, OWN, GARMENT); for i in 1..13 { m.tri(r[0][0], r[0][i], r[0][i + 1], OWN, GARMENT); }
        }
        (TROUSERS, true) => m.block([0.0, 0.0, -0.72], X, 0.34, 0.05, 0.6, OWN, GARMENT),
        (TROUSERS, false) => { wares::trunk(&mut m, &[(-0.12, 0.172, 0.022, 0.0), (-0.14, 0.174, 0.034, 0.02), (-0.4, 0.165, 0.036, 0.06), (-0.72, 0.15, 0.036, 0.08)], 10, OWN, GARMENT); m.block([0.0, 0.0, -0.12], X, 0.38, 0.018, 0.018, steel, METAL); m.block([0.0, 0.0, -0.1], X, 0.008, 0.008, 0.1, steel, METAL); }
        // a dress on its hanger
        (FROCK, true) => { m.block([0.0, 0.0, -0.56], X, 0.36, 0.07, 0.46, OWN, GARMENT); m.block([0.0, 0.0, -1.12], X, 0.5, 0.09, 0.56, OWN, GARMENT); }
        (FROCK, false) => {
            wares::trunk(&mut m, &[(-0.09, 0.075, 0.034, 0.0), (-0.12, 0.165, 0.046, 0.0), (-0.24, 0.18, 0.058, 0.03), (-0.45, 0.145, 0.05, 0.06), (-0.7, 0.2, 0.062, 0.14), (-1.1, 0.258, 0.076, 0.26), (-1.11, 0.24, 0.06, 0.26)], 14, OWN, GARMENT);
            for s in [-1.0f32, 1.0] { wares::sleeve(&mut m, s, &[([0.11, 0.0, -0.145], 0.042), ([0.175, 0.0, -0.165], 0.052), ([0.22, 0.0, -0.225], 0.056), ([0.235, 0.0, -0.3], 0.06)], 6, OWN, GARMENT); }
            wares::hanger(&mut m, -0.08, false);
        }
        _ => {}
    }
    m
}

/// a place in a shop and the way things there face: out from the wall
#[derive(Clone, Copy)]
pub struct Spot { pub o: P, pub d: [f32; 2] }
impl Spot {
    pub fn at(&self, x: f32, y: f32, z: f32) -> P { [self.o[0] + self.d[0] * x - self.d[1] * y, self.o[1] + self.d[1] * x + self.d[0] * y, self.o[2] + z] }
    pub fn boxed(&self, m: &mut Mesh, x: f32, y: f32, z: f32, w: f32, dep: f32, h: f32, c: [u8; 3], f: u8) { m.block(self.at(x, y, z), self.d, w, dep, h, c, f); }
}
pub struct Fit { pub room: Mesh, pub goods: Vec<(usize, [f32; 16], [u8; 4])>, pub solids: Vec<[f32; 4]>, pub boards: Vec<[f32; 8]>, pub lamps: Vec<f32>, pub panes: Mesh, /** whole racks: which design, where, the shop's own colour (racks.rs) */ pub racks: Vec<(u32, Spot, [u8; 3])>, /** where one stands to pay */ pub pays: Vec<P> }
/// one lot of a shop's goods, drawn at one level: a small shop is one, a supermarket one for each 7 m square of it, another large shop 14
pub struct Part { pub(crate) shop: usize, pub(crate) whole: bool, /** a lot of a middling shop: as near as it is itself, but a shop still counts once */ mid: bool, pub(crate) c: [f32; 2], pub(crate) r: f32, n: [Vec<u32>; 2], all: usize, pub(crate) level: u8 }
impl Fit {
    pub fn empty() -> Fit { Fit { room: Mesh::default(), goods: Vec::new(), solids: Vec::new(), boards: Vec::new(), lamps: Vec::new(), panes: Mesh::default(), racks: Vec::new(), pays: Vec::new() } }
    /// a piece at a place, turned (0: facing out), its colour
    pub(crate) fn put(&mut self, k: usize, s: &Spot, x: f32, y: f32, z: f32, turn: f32, size: f32, c: [u8; 3]) { self.set(k, s, x, y, z, turn, size, [c[0], c[1], c[2], 255]); }
    /// the same for a row of goods (stock.rs): its four bytes say what it is, and the last whether it is drawn far off
    pub(crate) fn lay(&mut self, k: usize, s: &Spot, x: f32, y: f32, z: f32, turn: f32, c: [u8; 4]) { self.set(k, s, x, y, z, turn, 1.0, c); }
    #[allow(clippy::too_many_arguments)]
    fn set(&mut self, k: usize, s: &Spot, x: f32, y: f32, z: f32, turn: f32, size: f32, c: [u8; 4]) {
        let p = s.at(x, y, z);
        let a = s.d[1].atan2(s.d[0]) + turn; let (sn, cs) = a.sin_cos();
        // (map axes to three's: x, z, -y)
        self.goods.push((k, [cs * size, 0.0, -sn * size, 0.0, 0.0, size, 0.0, 0.0, sn * size, 0.0, cs * size, 0.0, p[0], p[2], -p[1], 1.0], c));
    }
    pub(crate) fn stop(&mut self, s: &Spot, x: f32, y: f32, w: f32, dep: f32) { let q = [(-1.0, -1.0), (1.0, -1.0), (1.0, 1.0), (-1.0, 1.0f32)].map(|(i, j)| s.at(x + i * w * 0.5, y + j * dep * 0.5, 0.0)); for i in 0..4 { let e = q[(i + 1) % 4]; self.solids.push([q[i][0], q[i][1], e[0], e[1]]); } }
}
/// how far one walks before what is in sight is asked again (fitout.ts `frame`)
const STEP: f32 = 0.4;
/// one open side of the shop one stands in: the eye, the ways to its right end and its left (a metre long), the side's own way out and a point on it
pub(crate) struct Gap { e: [f32; 2], right: [f32; 2], left: [f32; 2], out: [f32; 2], on: [f32; 2] }
pub(crate) fn gaps(u: &super::Unit, e: [f32; 2]) -> Vec<Gap> {
    (0..u.ring.len()).filter(|&i| u.kinds[i] == 2).map(|i| {
        // (as if one had gone the next step already; close to it, all before it is in sight)
        let (on, _, d, out, l) = u.edge(i); let q = [e[0] - on[0], e[1] - on[1]]; let deep = -(q[0] * out[0] + q[1] * out[1]) - STEP; let along = q[0] * d[0] + q[1] * d[1];
        let way = |s: f32, side: f32| { let v = if deep < 0.6 { [d[0] * side, d[1] * side] } else { [d[0] * s + out[0] * deep, d[1] * s + out[1] * deep] }; let n = v[0].hypot(v[1]); [v[0] / n, v[1] / n] };
        Gap { e, right: way(-along - STEP, -1.0), left: way(l - along + STEP, 1.0), out, on }
    }).collect()
}
/// may any of what stands within these corners, and so much round them, be seen through one of the open sides
pub(crate) fn in_sight(gaps: &[Gap], ring: &[[f32; 2]], round: f32) -> bool {
    let side = |a: [f32; 2], b: [f32; 2]| a[0] * b[1] - a[1] * b[0]; let wide = round + STEP + 0.3;
    gaps.iter().any(|g| { let far = |by: f32, f: &dyn Fn([f32; 2]) -> f32| ring.iter().map(|p| f(*p)).fold(f32::MIN, f32::max) + by > 0.0; let to = |p: [f32; 2]| [p[0] - g.e[0], p[1] - g.e[1]];
        far(round + 0.05, &|p| (p[0] - g.on[0]) * g.out[0] + (p[1] - g.on[1]) * g.out[1]) && far(wide, &|p| side(g.right, to(p))) && far(wide, &|p| -side(g.left, to(p))) })
}
pub(crate) fn inside(r: &[[f32; 2]], x: f32, y: f32) -> f32 {
    let mut best = f32::MAX;
    for i in 0..r.len() { let (a, b) = (r[i], r[(i + 1) % r.len()]); let (dx, dy) = (b[0] - a[0], b[1] - a[1]); let t = (((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy).max(1e-9)).clamp(0.0, 1.0); best = best.min((x - a[0] - dx * t).hypot(y - a[1] - dy * t)); }
    if super::off_ring(r, x, y) == 0.0 { best } else { -best }
}
pub(crate) const SUITS: [[u8; 3]; 7] = [[32, 36, 52], [40, 40, 44], [74, 76, 82], [58, 44, 36], [22, 22, 26], [92, 88, 78], [38, 52, 64]];
pub(crate) const SHIRTS: [[u8; 3]; 10] = [[240, 240, 236], [196, 212, 232], [120, 150, 196], [232, 208, 214], [44, 58, 92], [158, 40, 48], [214, 196, 160], [66, 92, 70], [30, 30, 34], [224, 164, 70]];
pub(crate) const DENIM: [[u8; 3]; 5] = [[44, 62, 96], [70, 96, 138], [30, 38, 58], [116, 140, 172], [28, 28, 32]];
/// Kobina, 28 Dec 2026: African Star's phone, the one that works (his second file); false leaves them all out
const PHONES_IN: bool = true;
fn phone(st: &Stock, f: &mut Fit, s: &Spot, x: f32, y: f32, z: f32, size: f32, r: &mut Rng) { let c = r.of(&CASES); if PHONES_IN { st.thing(f, s, stock::PHONE, x, y, z, 0.0, size, c); } }
/// a phone's case: the blue it was made in, and the others it comes in
const CASES: [[u8; 3]; 7] = [[74, 140, 206], [74, 140, 206], [34, 36, 40], [236, 236, 232], [196, 60, 54], [60, 128, 92], [228, 178, 70]];

/// `kind`: 2 phones and computers, 3 to 5 what is eaten (food.rs), 10 on the other trades (shops.rs). `style` picks the palette and the mix
pub fn fit(u: &super::Unit, st: &Stock, kind: u8, style: u32, seed: u32) -> Fit {
    match kind { 43 => return super::cinema::snacks(u, seed), 3 => return food::market(u, st, seed), 4 => return food::counter(u, st, style, seed), 5 => return food::bottles(u, st, seed), k if k >= shops::FIRST => return shops::fit(u, st, k, seed), _ => {} }
    let mut f = Fit::empty();
    let mut r = Rng(seed.wrapping_mul(0x9E37_79B9) | 1); r.f(); r.f();
    let (dark, white) = ([52, 42, 36], [238, 237, 233]);
    let wood = if style & 1 == 0 { [150, 108, 72] } else { [96, 68, 48] };
    let mut m = Mesh::default();
    let (da, db, _, out, _) = u.edge(u.door.max(0) as usize);
    let door = [(da[0] + db[0]) * 0.5, (da[1] + db[1]) * 0.5];
    let into = [-out[0], -out[1]];
    // the counter goes on the wall furthest from the door that is long enough
    let long = |i: usize| u.edge(i).4;
    let walls: Vec<usize> = (0..u.ring.len()).filter(|&i| u.kinds[i] != 2 && long(i) > 1.5).collect();
    let back = walls.iter().copied().filter(|&i| long(i) > 2.8).max_by(|&a, &b| { let far = |i: usize| { let (p, q, _, _, l) = u.edge(i); ((p[0] + q[0]) * 0.5 - door[0]).hypot((p[1] + q[1]) * 0.5 - door[1]) + l.min(6.0) * 0.3 }; far(a).total_cmp(&far(b)) });
    for &i in &walls {
        let (a, _, d, _, l) = u.edge(i);
        // (seen from in the shop: the edge runs the other way, and out from the wall is in)
        let s0 = |t: f32| Spot { o: [a[0] + d[0] * t - d[1] * 0.125, a[1] + d[1] * t + d[0] * 0.125, u.z], d };
        let n = ((l - 0.5) / 1.24).floor().max(1.0) as usize; let w = (l - 0.5) / n as f32;
        for k in 0..n {
            let s = s0(0.25 + w * (k as f32 + 0.5));
            // (not across another wall, nor into a window)
            let room = |y: f32| [-0.42f32, 0.0, 0.42].iter().map(|x| { let p = s.at(x * w, y, 0.0); inside(&u.ring, p[0], p[1]) }).fold(f32::MAX, f32::min);
            if room(0.62) < 0.2 { continue; }
            if Some(i) == back && ((k as f32 + 0.5) / n as f32 - 0.5).abs() * l < 1.5 {
                if k == n / 2 { let x0 = if n % 2 == 0 { -w * 0.5 } else { 0.0 }; let q = s.at(x0, 0.075, 2.02); f.boards.push([q[0], q[1], q[2], -s.d[0], -s.d[1], 1.9f32.min(w * 0.98), 1.9f32.min(w * 0.98) * 0.25, shops::NAME]); s.boxed(&mut m, x0, 0.062, 2.0 - 1.9f32.min(w * 0.98) * 0.125, 1.9f32.min(w * 0.98) + 0.04, 0.02, 1.9f32.min(w * 0.98) * 0.25 + 0.04, dark, SATIN); counter(&mut f, &mut m, &s, u, st, kind, &mut r); }
                s.boxed(&mut m, 0.0, 0.03, 0.0, w, 0.05, 2.7, u.accent, PAINT);
                continue;
            }
            s.boxed(&mut m, -w * 0.5, 0.09, 0.0, 0.05, 0.18, 2.55, wood, WOOD); s.boxed(&mut m, w * 0.5, 0.09, 0.0, 0.05, 0.18, 2.55, wood, WOOD); s.boxed(&mut m, 0.0, 0.21, 2.55, w + 0.05, 0.42, 0.07, wood, WOOD);
            s.boxed(&mut m, 0.0, 0.41, 2.535, w - 0.1, 0.03, 0.014, [255, 238, 210], LAMP);
            f.stop(&s, 0.0, 0.2, w, 0.42);
            phone_bay(&mut f, &mut m, &s, st, w, style, &mut r, white, dark);
        }
    }
    // the floor: tables square to the door, clear of the walls, the way in and one another
    let along = [out[1], -out[0]];
    let (gx, gy) = (3.0, 2.2);
    for a in -6..=6 { for b in 0..12 {
        let (x, y) = (a as f32 * gx + gx * 0.5, 2.7 + b as f32 * gy);
        let p = [door[0] + along[0] * x + into[0] * y, door[1] + along[1] * x + into[1] * y];
        let s = Spot { o: [p[0], p[1], u.z], d: along };
        let clear = [(-0.95, -0.5), (0.95, -0.5), (0.95, 0.5), (-0.95, 0.5f32)].iter().map(|q| { let p = s.at(q.0, q.1, 0.0); inside(&u.ring, p[0], p[1]) }).fold(f32::MAX, f32::min);
        if clear < 1.25 { continue; }
        phone_table(&mut f, &mut m, &s, st, style, &mut r, wood, white);
    } }
    // the windows
    for i in (0..u.ring.len()).filter(|&i| u.kinds[i] == 2) {
        let (a, _, d, _, l) = u.edge(i);
        let gap = if i as i32 == u.door { u.doorway() } else { (-1.0, -1.0) };
        let n = (l / 1.25) as usize;
        for k in 0..n {
            let t = l * (k as f32 + 0.5) / n.max(1) as f32;
            if t > gap.0 - 0.45 && t < gap.1 + 0.45 { continue; }
            let s = Spot { o: [a[0] + d[0] * t - d[1] * 0.62, a[1] + d[1] * t + d[0] * 0.62, u.z], d: [-d[0], -d[1]] };
            if inside(&u.ring, s.o[0], s.o[1]) < 0.4 { continue; }
            s.boxed(&mut m, 0.0, 0.0, 0.0, l / n as f32 + 0.002, 0.8, 0.12, white, PAINT);
            s.boxed(&mut m, 0.0, 0.0, 0.12, 0.34, 0.34, 0.88, white, GLOSS); s.boxed(&mut m, 0.0, 0.0, 0.98, 0.345, 0.345, 0.012, u.accent, GLOSS); if style % 3 == 2 && k % 2 == 0 { let c = shade(&mut r); st.thing(&mut f, &s, stock::LAPTOP, 0.0, 0.0, 0.992, 0.0, 1.0, c); } else { for x in [-0.08f32, 0.08] { phone(st, &mut f, &s, x, 0.02, 0.992, 1.2, &mut r); } }
            f.stop(&s, 0.0, 0.0, 0.5, 0.5);
        }
    }
    let mut k = shops::Kit::new(u, st, seed); k.tracks(); m.add(&k.m);
    f.room = m;
    f
}
/// any bytes: a laptop's say only which picture its screen shows
fn shade(r: &mut Rng) -> [u8; 3] { [(r.f() * 255.0) as u8, (r.f() * 255.0) as u8, 128] }
pub(crate) fn counter(f: &mut Fit, m: &mut Mesh, s: &Spot, u: &super::Unit, st: &Stock, kind: u8, r: &mut Rng) {
    let y = 1.35;
    s.boxed(m, 0.0, y, 0.0, 2.4, 0.6, 0.96, u.accent, PAINT); s.boxed(m, 0.0, y, 0.96, 2.5, 0.7, 0.04, [236, 234, 230], GLOSS); s.boxed(m, 0.0, y + 0.305, 0.0, 2.4, 0.012, 0.1, [40, 38, 36], METAL);
    // (the shop's machines, their screens to who serves; the keys before each)
    for (k, x) in [-0.62f32, 0.62].into_iter().enumerate() { let c = stock::shows(2 + k); st.thing(f, s, stock::MONITOR, x, y + 0.02, 1.0, PI, 0.86, c); st.thing(f, s, super::home::KEYBOARD, x, y - 0.2, 1.0, PI, 0.92, [255; 3]); }
    s.boxed(m, 0.15, y + 0.12, 1.0, 0.09, 0.16, 0.035, [46, 48, 52], GLOSS);
    if kind == 2 { let i = st.pick(stock::PHONES, r); st.row(f, s, -0.2, y + 0.26, 1.0, i, [0.3, 0.2, 0.1], 3, 0.0, r); }
    f.stop(s, 0.0, y, 2.5, 0.7); f.pays.push(s.at(0.0, y + 0.8, 0.0));
}
#[allow(clippy::too_many_arguments)]
fn phone_bay(f: &mut Fit, m: &mut Mesh, s: &Spot, st: &Stock, w: f32, style: u32, r: &mut Rng, white: [u8; 3], dark: [u8; 3]) {
    s.boxed(m, 0.0, 0.03, 0.0, w - 0.05, 0.04, 2.55, white, PAINT); s.boxed(m, 0.0, 0.2, 0.0, w - 0.05, 0.38, 0.72, white, GLOSS); s.boxed(m, 0.0, 0.2, 0.72, w - 0.05, 0.4, 0.03, dark, WOOD);
    if style % 3 == 2 && r.f() < 0.7 { let n = (w / 0.42) as i32; for i in 0..n { let c = shade(r); st.thing(f, s, stock::LAPTOP, (i as f32 - (n - 1) as f32 * 0.5) * 0.42, 0.21, 0.75, 0.0, 1.0, c); } }
    else { let n = (w / 0.24) as i32; for i in 0..n { phone(st, f, s, (i as f32 - (n - 1) as f32 * 0.5) * 0.24, 0.24, 0.75, 1.0, r); } }
    if r.f() < 0.3 { s.boxed(m, 0.0, 0.07, 1.25, w - 0.14, 0.05, (w - 0.14) * 0.6, [16, 16, 18], GLOSS); let c = shade(r); st.thing(f, s, stock::PANEL, 0.0, 0.0975, 1.275, 0.0, w - 0.19, c); }
    // boxes on two shelves, and over them the small things on their hooks, three deep
    else if r.f() < 0.4 {
        for j in 0..4 { let z = 1.02 + j as f32 * 0.36; s.boxed(m, 0.0, 0.14, z - 0.02, w - 0.08, 0.2, 0.02, white, GLOSS); let d = if j % 2 == 0 { stock::PHONES } else { stock::BOXES }; for x in [-0.25f32, 0.25] { let i = st.pick(d, r); st.row(f, s, x * w, 0.225, z, i, [w * 0.5 - 0.06, 0.32, 0.17], 8, 0.0, r); } }
    } else {
        let n = ((w - 0.1) / 0.14) as i32;
        for j in 0..5 { let z = 1.04 + j as f32 * 0.29; let i = st.pick(stock::HANG, r); for k in 0..n { if r.f() < 0.04 { continue; } let i = if r.f() < 0.3 { st.pick(stock::HANG, r) } else { i }; let (x, h) = ((k as f32 - (n - 1) as f32 * 0.5) * 0.14, st.items[i].h); s.boxed(m, x, 0.14, z + h - 0.014, 0.004, 0.19, 0.004, dark, METAL); st.row(f, s, x, 0.19, z, i, [0.05, 0.25, 0.13], 1, 0.0, r); } }
    }
}
fn phone_table(f: &mut Fit, m: &mut Mesh, s: &Spot, st: &Stock, style: u32, r: &mut Rng, wood: [u8; 3], white: [u8; 3]) {
    s.boxed(m, 0.0, 0.0, 0.84, 1.9, 0.8, 0.06, if style & 1 == 0 { wood } else { white }, if style & 1 == 0 { WOOD } else { GLOSS });
    for x in [-0.82f32, 0.82] { s.boxed(m, x, 0.0, 0.0, 0.08, 0.7, 0.84, if style & 1 == 0 { wood } else { white }, if style & 1 == 0 { WOOD } else { GLOSS }); }
    let laptops = style % 3 == 2 && r.f() < 0.7; let sale = laptops && r.f() < 0.4;
    for (y, t) in [(-0.2f32, PI), (0.2, 0.0)] { let sp = Spot { o: s.at(0.0, y, 0.9), d: if t == 0.0 { s.d } else { [-s.d[0], -s.d[1]] } }; if sale { for i in 0..3 { let c = shade(r); let x = (i as f32 - 1.0) * 0.62; st.thing(f, &sp, stock::MONITOR_SALE, x, 0.04, 0.0, 0.0, 0.95, c); s.boxed(m, x, y + 0.15 * y.signum(), 0.9, 0.36, 0.11, 0.014, [24, 24, 26], GLOSS); } } else if laptops { for i in 0..3 { let c = shade(r); st.thing(f, &sp, stock::LAPTOP, (i as f32 - 1.0) * 0.56, 0.02, 0.0, (i as f32 - 1.0) * 0.08, 1.0, c); } } else { for i in 0..6 { phone(st, f, &sp, (i as f32 - 2.5) * 0.28, 0.06, 0.0, 1.0, r); } } }
    f.stop(s, 0.0, 0.0, 1.9, 0.8);
}

/// what a piece is drawn as far off
fn far_of(k: usize) -> usize { if stock::is_row(k) { stock::FAR_ROW } else { k } }

#[wasm_bindgen]
impl Mall {
    /// a shop fitted out (kinds as `fit`): its standing things into `room_*`, its goods into `goods_*`; how many goods. Its solids stay, for `step`
    pub fn fit_shop(&mut self, i: usize, kind: u8, style: u32, seed: u32) -> usize {
        let mut f = fit(&self.units[i], &self.stock, kind, style, seed); if self.units[i].up && kind == 4 { super::cinema::tables(&mut f, &self.stock, seed); }
        self.keep(f, i)
    }
    /// the court's tables, the same way: its shop is one past the last
    pub fn fit_court(&mut self, seed: u32) -> usize { let (f, greens) = super::court::court(self, seed); self.greens = greens; let n = self.units.len(); self.keep(f, n) }
    /// a kiosk in the walkways (kiosk.rs), after the court; how many there are
    pub fn fit_kiosk(&mut self, k: usize) -> usize { let f = shops::kiosk::fit(&self.units[0], &self.stock, k, |x, y| self.floor(x, y)); let n = self.units.len(); self.keep(f, n + 1 + k) }
    pub fn kiosks(&self) -> usize { shops::kiosk::PLACES.len() }
    pub(crate) fn keep(&mut self, mut f: Fit, shop: usize) -> usize {
        let n = f.goods.len();
        let floor = self.units.get(shop).map_or(f32::MAX, |u| u.tris.chunks_exact(6).map(|t| ((t[2] - t[0]) * (t[5] - t[1]) - (t[4] - t[0]) * (t[3] - t[1])).abs() * 0.5).sum::<f32>());
        let (big, mid) = (floor > 600.0, floor > 160.0 && floor <= 600.0);
        // (shelves of packets are dear close by and one box a row beyond: small squares. Clothes and the rest cost a draw a kind: larger ones)
        let side = if f.goods.iter().filter(|g| g.0 >= stock::ROW && g.0 < stock::FIRST_MESH).count() * 2 > n { 7.0 } else if mid { 10.0 } else { 14.0 };
        let cell = |g: &(usize, [f32; 16], [u8; 4])| if big || mid { ((g.1[12] / side).floor() as i32, (g.1[14] / side).floor() as i32) } else { (0, 0) };
        f.goods.sort_by_key(|g| (cell(g), g.0));
        self.first = self.parts.len();
        let mut i = 0;
        while i < n {
            let c = cell(&f.goods[i]); let mut j = i; let (mut lo, mut hi) = ([f32::MAX; 2], [f32::MIN; 2]);
            let mut count = [vec![0u32; PIECES], vec![0u32; PIECES]];
            while j < n && cell(&f.goods[j]) == c { let g = &f.goods[j]; let p = [g.1[12], -g.1[14]]; for k in 0..2 { lo[k] = lo[k].min(p[k]); hi[k] = hi[k].max(p[k]); } if stock::is_drink(&self.stock, g.0, g.2) { self.rows.push(stock::DrinkRow { part: self.parts.len(), kind: g.0 - stock::ROW, m: g.1, c: g.2 }); } else { self.loose.add(self.parts.len(), g.0, count[0][g.0], (g.2[3] > 0).then_some(count[1][far_of(g.0)]), g.1, g.2); count[0][g.0] += 1; } if g.2[3] > 0 { count[1][far_of(g.0)] += 1; } j += 1; }
            self.parts.push(Part { shop, whole: !big && !mid, mid, c: [(lo[0] + hi[0]) * 0.5, (lo[1] + hi[1]) * 0.5], r: (hi[0] - lo[0]).hypot(hi[1] - lo[1]) * 0.5 + 0.5, n: count, all: j - i, level: 0 });
            i = j;
        }
        if self.units.get(shop).map_or(false, |u| u.up) { self.upper.solids.extend(&f.solids); } else { self.solids.extend(&f.solids); }
        self.pays.extend(f.pays.iter().map(|p| (shop, *p)));
        self.keep_racks(&f, shop);
        self.fitted = Some(f);
        self.file();
        n
    }
    /// how many lots the last shop fitted has, and one's middle and reach
    pub fn lots(&self) -> usize { self.parts.len() - self.first }
    pub fn lot(&self, k: usize) -> Vec<f32> { let p = &self.parts[self.first + k]; vec![p.c[0], p.c[1], p.r] }
    /// lamps of its own (east, north, up)
    pub fn fit_lamps(&self) -> Vec<f32> { self.f().lamps.clone() }
    pub fn boards(&self) -> Vec<f32> { self.f().boards.iter().flatten().copied().collect() }
    fn f(&self) -> &Fit { self.fitted.as_ref().unwrap() }
    pub fn room_positions(&self) -> Vec<f32> { self.f().room.pos.clone() }
    pub fn room_normals(&self) -> Vec<i8> { self.f().room.nrm.clone() }
    pub fn room_colours(&self) -> Vec<u8> { self.f().room.col.clone() }
    pub fn room_index(&self) -> Vec<u32> { self.f().room.idx.clone() }
    /// the glass of its cases, as the room
    pub fn pane_positions(&self) -> Vec<f32> { self.f().panes.pos.clone() }
    pub fn pane_normals(&self) -> Vec<i8> { self.f().panes.nrm.clone() }
    pub fn pane_colours(&self) -> Vec<u8> { self.f().panes.col.clone() }
    pub fn pane_index(&self) -> Vec<u32> { self.f().panes.idx.clone() }
    /// how many of each piece, in the order the places and colours below are in
    pub fn goods_counts(&self, lot: usize, far: bool) -> Vec<u32> { self.parts[self.first + lot].n[far as usize].clone() }
    /// a lot's places and colours, in the order of its counts
    pub fn goods_places(&self, lot: usize, far: bool) -> Vec<f32> { self.of(lot, far).iter().flat_map(|g| g.1).collect() }
    pub fn goods_colours(&self, lot: usize, far: bool) -> Vec<u8> { self.of(lot, far).iter().flat_map(|g| g.2).collect() }
    fn of(&self, lot: usize, far: bool) -> Vec<(usize, [f32; 16], [u8; 4])> {
        let k = self.first + lot; let from: usize = self.parts[self.first..k].iter().map(|p| p.all).sum();
        let mut v = self.f().goods[from..from + self.parts[k].all].to_vec();
        if far { v.retain(|g| g.2[3] > 0); v.sort_by_key(|g| far_of(g.0)); } else { v.retain(|g| !stock::is_drink(&self.stock, g.0, g.2)); }
        v
    }
    /// how full each lot is drawn from a place: 2 full, 1 plain, 0 not (its shop's picture stands in). The nearest `full` within `near` metres (half that in a
    /// supermarket, whose lots are many), the rest while their shop is within `mid`. A lot keeps its level until 1.5 m past where it changed. True when any changed
    pub fn pick(&mut self, x: f32, y: f32, z: f32, near: f32, mid: f32, full: usize) -> bool {
        // (a shop on the other storey is as far again as three times the height between)
        let shop = |i: usize| { let u = self.units.get(i); let other = u.map_or(z > super::cinema::HALF, |u| u.up != (z > super::cinema::HALF)); super::off_ring(u.map_or(&self.court_ring, |u| &u.ring), x, y) + if other { 11.0 } else { 0.0 } };
        let mut by: Vec<(f32, f32, usize)> = self.parts.iter().enumerate().map(|(k, p)| { let near = ((x - p.c[0]).hypot(y - p.c[1]) - p.r).max(0.0); let s = if p.shop > self.units.len() { near } else { shop(p.shop) }; (if p.whole { s } else { near }, s, k) }).collect();
        by.sort_by(|a, b| a.0.total_cmp(&b.0));
        let mut changed = false; let (mut lots, mut seen) = (0, Vec::<usize>::new());
        for &(d, s, k) in by.iter() {
            let p = &mut self.parts[k]; let was = p.level; let near = if p.whole || p.mid { near } else { near * 0.4 };
            // (a large shop's lots count one each, any other shop once)
            let rank = if p.whole || p.mid { let at = seen.iter().position(|&q| q == p.shop).unwrap_or_else(|| { seen.push(p.shop); seen.len() - 1 }); lots + at } else { lots += 1; lots - 1 + seen.len() };
            let v = if d < near + if was == 2 { 1.5 } else { 0.0 } && rank < full { 2 } else if s < mid + if was >= 1 { 1.5 } else { 0.0 } { 1 } else { 0 };
            if v != was { p.level = v; changed = true; }
        }
        changed
    }
    /// what is out of sight (sight.rs): left out (as it comes) or drawn all the same, to compare the two
    pub fn ask_walls(&mut self, on: bool) { self.bare = !on; }
    /// which thing for sale is which of the city's drinks (-1: none); before anything is fitted
    pub fn drinks(&mut self, of: Vec<i32>) { self.stock.drink = of; }
    /// the water dispenser's bottle among the city's drinks: upright, and on its neck
    pub fn kegs(&mut self, up: i32, turned: i32) { self.near.keg = [up, turned]; }
    /// one of them moved since they were laid last
    pub fn kegs_moved(&self) -> bool { self.near.stale }
    /// rows of drinks in all, tins and bottles
    pub fn drink_rows(&self) -> Vec<u32> { (0..2).map(|k| self.rows.iter().filter(|r| r.kind == k).count() as u32).collect() }
    /// the drinks laid for an eye there (three's axes: stock.rs `Near::lay`); how many bottles
    pub fn near_drinks(&mut self, x: f32, y: f32, z: f32, reach: f32, most: usize, two: f32) -> usize {
        let (parts, racks) = (&self.parts, &self.racks); self.near.lay(&self.stock, &self.rows, |p| if p >= stock::RACK { racks.list[p - stock::RACK].level == 2 } else { parts[p].level == 2 }, [x, y, z], reach, most, two);
        self.near.stale = false; for (i, m, turned) in self.loose.kegs(|p| parts[p].level > 0) { let row = self.near.keg; self.near.keg(m, row, turned, (i as f32 * 0.618).fract()); }
        self.near.bottles.len() / 16
    }
    pub fn near_bottles(&self) -> Vec<f32> { self.near.bottles.clone() }
    pub fn near_places(&self, kind: usize) -> Vec<f32> { self.near.places[kind].clone() }
    pub fn near_looks(&self, kind: usize) -> Vec<u8> { self.near.looks[kind].clone() }
    pub fn levels(&self) -> Vec<u8> { self.parts.iter().map(|p| p.level).collect() }
}
/// a piece's mesh, near or far
#[wasm_bindgen]
pub struct Piece { m: Mesh }
impl Piece { pub fn of(m: Mesh) -> Piece { Piece { m } } }
#[wasm_bindgen]
impl Piece {
    #[wasm_bindgen(constructor)]
    pub fn new(k: usize, far: bool) -> Piece { let m = piece(k, far); Piece { m: if k < stock::FAR_ROW && super::loose::loose(k) { super::whole::whole(m) } else { m } } }
    /// how many are made here; the pack's own meshes come after them
    pub fn count() -> usize { stock::FIRST_MESH }
    pub fn positions(&self) -> Vec<f32> { self.m.pos.clone() }
    pub fn normals(&self) -> Vec<i8> { self.m.nrm.clone() }
    pub fn colours(&self) -> Vec<u8> { self.m.col.clone() }
    pub fn index(&self) -> Vec<u32> { self.m.idx.clone() }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn from_inside_a_shop_only_what_lies_before_its_open_side_is_in_sight() {
        // a room 8 m wide and 6 deep, open to the south (y 0), the eye 5 m in
        let g = [Gap { e: [4.0, 5.0], right: [0.0, 0.0], left: [0.0, 0.0], out: [0.0, -1.0], on: [0.0, 0.0] }]; let n = |v: [f32; 2]| { let l = v[0].hypot(v[1]); [v[0] / l, v[1] / l] };
        let g = [Gap { right: n([-4.4, -4.6]), left: n([4.4, -4.6]), ..g.into_iter().next().unwrap() }]; let shop = |x: f32, y: f32| [[x, y], [x + 6.0, y], [x + 6.0, y + 6.0], [x, y + 6.0]];
        assert!(in_sight(&g, &shop(1.0, -20.0), 0.0), "across the walkway"); assert!(!in_sight(&g, &shop(0.0, 6.2), 0.0), "behind its back wall"); assert!(!in_sight(&g, &shop(8.2, 0.2), 0.0), "beside it"); assert!(!in_sight(&g, &shop(30.0, -8.0), 0.0), "far along the row across");
    }
    #[test]
    fn goods_stay_in_the_shop_and_the_way_in_is_clear() {
        let mut m = Mall::new(vec![], vec![], vec![], &[-300., 0., -299., 0., -299., 1.], &[-400., 0., -399., 0., -399., 1.], vec![], vec![], vec![], vec![], vec![]);
        m.unit(&[0., -11., 9., -11., 9., 0., 0., 0.], vec![0, 0, 2, 0], 2, vec![], 0, 0, 1, 0, 0, 0, &[1, 0, 0, 0, 0, 1]);
        m.build();
        let st = stock::tests::few();
        for kind in [1u8, 2] { for seed in 1..20 {
            let f = fit(&m.units[0], &st, kind, seed, seed);
            assert!(f.goods.len() > 60, "{kind} {seed}: {}", f.goods.len());
            for g in &f.goods { let (x, y) = (g.1[12], -g.1[14]); assert!(x > 0.1 && x < 8.9 && y > -10.9 && y < -0.1, "{} at {x} {y}", g.0); }
            for s in &f.solids { let (x, y) = ((s[0] + s[2]) * 0.5, (s[1] + s[3]) * 0.5); assert!(!(x > 3.6 && x < 5.4 && y > -1.8), "in the doorway: {x} {y}"); }
        } }
        for (kind, style) in [(4u8, 0u32), (4, 1), (4, 2), (4, 3), (4, 5), (5, 0)] { let f = fit(&m.units[0], &st, kind, style, 5); let n = f.goods.len() + f.racks.len() * 12; assert!(n > 30, "{kind} {style}: {n}"); for q in &f.racks { assert!(q.1.o[0] > 0.0 && q.1.o[0] < 9.0 && q.1.o[1] > -11.0 && q.1.o[1] < 0.0); } for g in &f.goods { let (x, y) = (g.1[12], -g.1[14]); assert!(x > 0.0 && x < 9.0 && y > -11.0 && y < 0.0, "{} at {x} {y}", g.0); } }
        for kind in 10u8..=42 { for seed in 1..12 {
            let f = fit(&m.units[0], &st, kind, seed, seed);
            if ![24, 26, 36].contains(&kind) { assert!(f.goods.len() > 25, "{kind} {seed}: {}", f.goods.len()); }
            for g in &f.goods { let (x, y) = (g.1[12], -g.1[14]); assert!(g.1.iter().all(|v| v.is_finite()) && x > -0.02 && x < 9.02 && y > -11.02 && y < 0.02, "{kind} {seed}: {} at {x} {y}", g.0); }
            for s in &f.solids { let (x, y) = ((s[0] + s[2]) * 0.5, (s[1] + s[3]) * 0.5); assert!(!(x > 3.6 && x < 5.4 && y > -1.6), "{kind} {seed}, in the doorway: {x} {y}"); }
        } }
        for k in 0..Piece::count() { let (a, b) = (piece(k, false), piece(k, true)); assert!(k == 5 || !a.idx.is_empty()); eprintln!("piece {k}: {} and {} triangles", a.idx.len() / 3, b.idx.len() / 3); assert!(a.pos.iter().all(|v| v.is_finite())); for m in [&a, &b] { assert!(m.nrm.chunks(4).all(|n| n[..3] != [0; 3]), "piece {k} has a corner with no way out"); } }
        // (a pipe whose path names a point twice is the pipe without it)
        let (mut a, mut b) = (Mesh::default(), Mesh::default()); super::super::wares::tube(&mut a, &[[0.0; 3], [0.0; 3], [0.0, 0.0, 1.0]], &[0.1], 6, [0; 3], 0); super::super::wares::tube(&mut b, &[[0.0; 3], [0.0, 0.0, 1.0]], &[0.1], 6, [0; 3], 0); assert!(a.nrm == b.nrm && a.idx == b.idx);
    }
}
