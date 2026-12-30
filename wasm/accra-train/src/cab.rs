//! The cab round the desk (docs/research/train, step 3): its lining, windows' reveals, doors, floor and step, back wall with the switches' cabinet, seat,
//! ceiling and sun blind, from the photographs of the class 632, 600 and 2014 Links' cabs (docs/screens/rail/refs/train, sources.md). It is laid into the
//! desk's own two models, so it costs no draw of its own. The lining is the body's surface itself moved in, so it meets the glass at every point.
//! Light: each corner of it carries how much of the sky its windows show it and how much of the ceiling's lamps, the desk and the seat standing in the way.
//! A car's axes, as desk.rs. Where a photograph does not show it (the cab's depth, the step, the folding seat) it is ours.
use crate::desk::{Desk, Fr, By};
use crate::drive::ctl;
use crate::pesa::{self, Body};
use crate::skin::{Skin, Surface, Shape};
use crate::solid::{add, cross, dot, mul, sub, unit, Solid, V3};
use std::f32::consts::{PI, TAU};

/// the cab's paints, after the desk's (src/rail/pesaDesk.ts, in this order); all carry their light where the desk's carry a picture's place
pub mod id {
    pub const LINING: u8 = 29; pub const DARK: u8 = 30; pub const CLOTH: u8 = 31; pub const MOULD: u8 = 32; pub const FLOORING: u8 = 33; pub const WALL: u8 = 34; pub const CHIP: u8 = 35; pub const LAMP: u8 = 36;
    pub const RED: u8 = 37; pub const NOSING: u8 = 38; pub const SMOKED: u8 = 39; pub const BLIND: u8 = 40; pub const GREEN: u8 = 41; pub const METAL: u8 = 42; pub const OUT: u8 = 255;
}
use id::*;
const BACK: f32 = 18.03; const STEP: f32 = 18.72; const LOW: f32 = 1.42; const HIGH: f32 = 1.64; const CEIL: f32 = 3.45;
/// the parts that are doors (the shader turns them by the car's own state, not the desk's): the outer doors' leaves, the inner door's
pub const LEAF: u8 = 250; pub const INNER: u8 = 251;
const DOOR: [f32; 4] = pesa::CAB_DOOR; const PANE: [f32; 4] = [18.21, 18.56, 2.53, 3.04];
/// the blind: its roller's place, the way it comes down, how far
const ROLL: V3 = [19.840, 0.0, 3.400]; const FALL: V3 = [0.690, 0.0, -0.724]; const DROP: f32 = 0.52;

fn smooth(a: f32, b: f32, x: f32) -> f32 { let t = ((x - a) / (b - a)).clamp(0.0, 1.0); t * t * (3.0 - 2.0 * t) }

/// the lining: the body's surface moved in, thick between the windows and drawn back round each, rounded over into the ceiling
struct Lining { win: Vec<[f32; 2]> }
impl Surface for Lining {
    fn at(&self, u: f32, v: f32) -> V3 {
        let p = Body.at(u, v); let side = 1.0 - smooth(18.70, 20.20, p[0]);
        let d = pesa::poly(p[0], p[2], &self.win);
        let deep = 0.075 + side * (0.060 * smooth(0.02, 0.24, d) * smooth(18.66, 18.84, p[0]) + 0.15 * smooth(3.10, 3.60, p[2]) * smooth(0.40, 1.25, p[1].abs()));
        sub(p, mul(Body.normal(u, v), deep))
    }
    fn normal(&self, u: f32, v: f32) -> V3 {
        let e = 2e-3; let (u0, u1) = ((u - e).max(0.0), (u + e).min(2.0));
        let mut n = cross(sub(self.at(u, (v + e).min(1.0)), self.at(u, v - e)), sub(self.at(u1, v), self.at(u0, v))); if u > 1.9995 { n[1] = 0.0; } unit(n)
    }
}

// ------------------------------------------------------------------ builders
/// a flat sheet in even cells (so that its light has corners to lie on): `a` its corner, `u` and `v` its sides, facing u x v
pub fn sheet(s: &mut Solid, a: V3, u: V3, v: V3, cell: f32, id: u8) {
    let c = |d: V3| ((dot(d, d).sqrt() / cell).ceil() as u32).max(1); let (nu, nv) = (c(u), c(v)); let n = unit(cross(u, v)); let b = s.count();
    for j in 0..=nv { for i in 0..=nu { s.v(add(a, add(mul(u, i as f32 / nu as f32), mul(v, j as f32 / nv as f32))), n, id, [0, 0]); } }
    for j in 0..nv { for i in 0..nu { let q = b + j * (nu + 1) + i; s.tri(q, q + 1, q + nu + 2); s.tri(q, q + nu + 2, q + nu + 1); } }
}
/// rows of closed rings shaded round, closed at both ends
pub fn loft(s: &mut Solid, rows: &[Vec<V3>], id: u8) {
    let (n, m) = (rows.len(), rows[0].len()); let mid = |r: &Vec<V3>| mul(r.iter().fold([0.0; 3], |a, &p| add(a, p)), 1.0 / m as f32);
    let way = { let k = n / 2; let c = mid(&rows[k]); let q = cross(sub(rows[k][1], rows[k][m - 1]), sub(rows[(k + 1).min(n - 1)][0], rows[k.max(1) - 1][0])); if dot(q, sub(rows[k][0], c)) < 0.0 { -1.0 } else { 1.0 } };
    let b = s.count();
    for i in 0..n { for j in 0..m { let a = sub(rows[i][(j + 1) % m], rows[i][(j + m - 1) % m]); let c = sub(rows[(i + 1).min(n - 1)][j], rows[i.max(1) - 1][j]); s.v(rows[i][j], unit(mul(cross(a, c), way)), id, [0, 0]); } }
    let mut t = |a: u32, c: u32, d: u32| if way > 0.0 { s.tri(a, c, d) } else { s.tri(a, d, c) };
    for i in 0..n as u32 - 1 { for j in 0..m as u32 { let (p, q) = (b + i * m as u32 + j, b + i * m as u32 + (j + 1) % m as u32); let w = m as u32; t(p, q, q + w); t(p, q + w, p + w); } }
    for (i, e) in [(0usize, 1usize), (n - 1, n - 2)] { let (c, out) = (mid(&rows[i]), unit(sub(mid(&rows[i]), mid(&rows[e])))); let k = s.v(c, out, id, [0, 0]); let b = s.count(); for p in &rows[i] { s.v(*p, out, id, [0, 0]); }
        for j in 0..m as u32 { let (p, q) = (b + j, b + (j + 1) % m as u32); let g = cross(sub(rows[i][j as usize], c), sub(rows[i][(j as usize + 1) % m], c)); if dot(g, out) > 0.0 { s.tri(k, p, q) } else { s.tri(k, q, p) } } }
}
/// a ring in the plane of `x` and `y`, `n` corners, squarer with `e`
pub fn ring(o: V3, x: V3, y: V3, a: f32, b: f32, e: f32, n: usize) -> Vec<V3> {
    (0..n).map(|k| { let (s, c) = (TAU * (k as f32 + 0.5) / n as f32).sin_cos(); let f = |v: f32| v.signum() * v.abs().powf(2.0 / e); add(o, add(mul(x, a * f(c)), mul(y, b * f(s)))) }).collect()
}
/// a stuffed pad along a line: at each step (place, half width, half thickness, how far its sides stand up); `x` across, `up` out of its face
pub fn pad(s: &mut Solid, line: &[(V3, f32, f32, f32)], x: V3, n: usize, id: u8) {
    let m = line.len();
    let rows: Vec<Vec<V3>> = (0..m).map(|i| { let d = unit(sub(line[(i + 1).min(m - 1)].0, line[i.max(1) - 1].0)); let up = unit(cross(x, d)); let (o, a, b, h) = line[i];
        ring(o, x, up, a, b, 3.6, n).into_iter().map(|p| { let q = sub(p, o); let k = (dot(q, x) / a).abs(); let t = dot(q, up); if t > 0.0 { add(p, mul(up, h * smooth(0.45, 0.85, k) * (1.0 - smooth(0.9, 1.05, k) * 0.6))) } else { p } }).collect() }).collect();
    loft(s, &rows, id);
}

fn lining(s: &mut Solid, near: bool) {
    let sf = Lining { win: pesa::cab_window() }; let shield = pesa::shield();
    let (nu, nv) = if near { (38, 34) } else { (9, 8) }; let (v0, v1) = (Body::v_of(1.38), Body::v_of(3.80));
    let us: Vec<f32> = (0..=nu).map(|k| 1.26 + 0.74 * k as f32 / nu as f32).collect(); let vs: Vec<f32> = (0..=nv).map(|k| v0 + (v1 - v0) * k as f32 / nv as f32).collect();
    let f_back = |p: V3| p[0] - BACK; let f_top = |p: V3| CEIL - p[2]; let f_win = |p: V3| if p[0] < 18.4 { 1.0 } else { pesa::poly(p[0], p[2], &sf.win) - 0.015 };
    let f_door = |p: V3| pesa::rect(p[0], p[2], DOOR, 0.07); let f_pane = |p: V3| pesa::rect(p[0], p[2], PANE, 0.10) - 0.012;
    let f_open = |p: V3| (pesa::poly(p[1], p[2], &shield) + 0.045).max(2.66 - p[2]).max(p[2] - 3.335).max(19.62 - p[0]);
    let f_rim = |p: V3| { let (a, b) = ((pesa::poly(p[1], p[2], &shield) - 0.030).max(2.60 - p[2]).max(p[2] - 3.372), 19.80 - p[0]); let r = 0.06; if a > -r && b > -r { ((a + r).powi(2) + (b + r).powi(2)).sqrt() - r } else { a.max(b) } };
    let f_under = |p: V3| (p[2] - 2.52).max(19.98 - p[0]);       // (behind the desk nothing is seen)
    let mut k = Skin::grid(&sf, &us, &vs, LINING);
    let mut sh: Vec<Shape> = vec![Box::new(f_back), Box::new(f_top), Box::new(f_win), Box::new(f_open), Box::new(f_door), Box::new(f_pane)];
    if near { sh.push(Box::new(|p: V3| f_rim(p))); }
    k.refine(&sh, if near { 0.003 } else { 0.03 }, if near { 0.006 } else { 0.04 });
    k.cut(&f_back, &[LINING], OUT); k.cut(&f_top, &[LINING], OUT - 1); k.cut(&f_under, &[LINING], OUT);
    k.cut(&f_win, &[LINING], OUT - 2); k.cut(&f_open, &[LINING], OUT - 2); k.cut(&|p| f_rim(p), &[LINING], DARK);
    k.cut_part(&f_door, &[LINING], WALL, Some(LEAF)); k.cut(&f_pane, &[WALL], OUT - 2);
    let keep = [LINING, DARK, WALL];
    for left in [true, false] {
        // (laid as an outside, then turned about: the cab sees its other face)
        let mut t = Solid::new(s.fine); k.lay(&mut t, &|t| t.id == LINING || t.id == DARK, 0.0, left); k.lay(&mut t, &|t| t.id == WALL, 0.022, left);
        for n in t.n.iter_mut() { *n = -*n; } for q in t.i.chunks_exact_mut(3) { q.swap(1, 2); }
        let b = s.count(); s.p.extend(&t.p); s.n.extend(&t.n); s.a.extend(&t.a); s.i.extend(t.i.iter().map(|i| i + b));
        // (over the windscreen it is seen from outside too, past the destination's display: a dark back to it)
        { let at = |i: u32| { let o = i as usize * 3; [t.p[o], t.p[o + 1], t.p[o + 2]] }; let n = |i: u32| { let o = i as usize * 3; [t.n[o], t.n[o + 1], t.n[o + 2]] };
          for q in t.i.chunks(3) { if q.iter().all(|&i| at(i)[0] > 19.1 && at(i)[2] > 3.16) { let c: Vec<u32> = q.iter().map(|&i| s.v(sub(at(i), mul(n(i), 0.004)), mul(n(i), -1.0), DARK, [0, 0])).collect(); s.tri(c[0], c[2], c[1]); } } }
        k.lip(s, &k.rim(&|t| t.id == LINING, Some(&|t| t.id == WALL)), 0.0, 0.034, DARK, left);
        { let r = k.rim(&|t| t.part == LEAF, Some(&|t| t.part != LEAF)); k.lip(s, &r, 0.022, 0.060, DARK, left); }
        // from the lining out to the glass: a wall along each opening's edge between the two surfaces
        for (i, j, t) in k.rim(&|t| keep.contains(&t.id), Some(&|t| t.id == OUT - 2)) {
            let m = |q: V3| if left { q } else { [q[0], -q[1], q[2]] }; let lift = if t.id == WALL { 0.022 } else { 0.0 };
            let at = |i: u32, f: f32| { let q = k.uv[i as usize]; let (a, n) = (k.p[i as usize], sf.normal(q[0], q[1])); let a = add(a, mul(n, lift)); let b = sub(Body.at(q[0], q[1]), mul(Body.normal(q[0], q[1]), 0.012)); add(a, mul(sub(b, a), f)) };
            let (a, b, c, d) = (m(at(i, 0.0)), m(at(j, 0.0)), m(at(j, 1.0)), m(at(i, 1.0)));
            let (cx, cz) = if k.p[i as usize][0] > 19.78 { (20.4, 3.05) } else if t.id == WALL { (18.385, 2.785) } else { (19.2, 2.58) };
            let hole = if cx > 20.0 { [a[0] + 0.3, 0.0, cz] } else { [cx, a[1], cz] };
            let g = cross(sub(b, a), sub(c, a)); let idp = if t.id == LINING { LINING } else { DARK };
            s.part = t.part; if dot(g, sub(hole, a)) > 0.0 { s.face(&[a, b, c, d], idp) } else { s.face(&[a, d, c, b], idp) } s.part = 0;
        }
    }
    // the ceiling, row by row between the lining's own edges
    let mut e: Vec<V3> = k.rim(&|t| t.id == LINING || t.id == DARK, Some(&|t| t.id == OUT - 1)).into_iter().flat_map(|(i, j, _)| [k.p[i as usize], k.p[j as usize]]).collect();
    e.sort_by(|a, b| a[0].total_cmp(&b[0]).then(b[1].total_cmp(&a[1]))); e.dedup_by(|a, b| (a[0] - b[0]).abs() < 1e-4 && (a[1] - b[1]).abs() < 1e-3);
    let m = if near { 14u32 } else { 4 }; let b = s.count();
    for p in &e { for j in 0..=m { s.v([p[0], p[1] * (1.0 - 2.0 * j as f32 / m as f32), CEIL], [0.0, 0.0, -1.0], LINING, [0, 0]); } }
    for i in 0..e.len() as u32 - 1 { for j in 0..m { let q = b + i * (m + 1) + j; s.tri(q, q + m + 1, q + m + 2); s.tri(q, q + m + 2, q + 1); } }
    // and over it: its back, and a dark wall behind the display's box
    let b = s.count(); for p in &e { for d in [1.0f32, -1.0] { s.v([p[0], p[1] * d, CEIL + 0.004], [0.0, 0.0, 1.0], DARK, [0, 0]); } }
    for i in 0..e.len() as u32 - 1 { let q = b + i * 2; s.tri(q, q + 1, q + 3); s.tri(q, q + 3, q + 2); }
    let b = s.count(); for j in 0..=6 { let z = CEIL + 0.066 * j as f32; let w = Body::row(Body::v_of(z))[2] - 0.05; for d in [-1.0f32, 1.0] { s.v([18.68, w * d, z], [1.0, 0.0, 0.0], DARK, [0, 0]); } }
    for j in 0..6 { let q = b + j * 2; s.tri(q, q + 1, q + 3); s.tri(q, q + 3, q + 2); }
}

/// the way between the cab and the saloon: half its width, its sill, its head
pub const WAY: [f32; 3] = [0.325, 1.45, 3.22];
/// a wall across the car at x that faces `way`, as wide as `wide` says at each height, with the way through left open
#[allow(clippy::too_many_arguments)]
pub fn pierced(s: &mut Solid, x: f32, way: f32, z0: f32, z1: f32, wide: &dyn Fn(f32) -> f32, near: bool, id: u8) {
    let (dz, dy) = if near { (0.13, 0.13) } else { (0.45, 0.5) };
    let cuts = |a: f32, b: f32, d: f32| -> Vec<f32> { let n = ((b - a) / d).ceil().max(1.0) as usize; (0..=n).map(|k| a + (b - a) * k as f32 / n as f32).collect() };
    let mut zs = cuts(z0, WAY[1], dz); zs.pop(); let low = zs.len(); zs.extend(cuts(WAY[1], WAY[2], dz)); let high = zs.len() - 1; zs.extend(cuts(WAY[2], z1, dz).into_iter().skip(1));
    let mut ys = cuts(-1.0, 0.0, dy); ys.pop(); let left = ys.len(); ys.extend(cuts(0.0, 1.0, if near { 0.25 } else { 1.0 })); let right = ys.len() - 1; ys.extend(cuts(0.0, 1.0, dy).into_iter().skip(1));
    let b = s.count(); let w = ys.len() as u32;
    for &z in &zs { let e = wide(z); for (j, &t) in ys.iter().enumerate() { let y = if j < left { -WAY[0] + (e - WAY[0]) * t } else if j <= right { WAY[0] * (2.0 * t - 1.0) } else { WAY[0] + (e - WAY[0]) * t }; s.v([x, y, z], [way, 0.0, 0.0], id, [0, 0]); } }
    for i in 0..zs.len() - 1 { for j in 0..ys.len() - 1 { if i >= low && i < high && j >= left && j < right { continue; }
        let q = b + i as u32 * w + j as u32; let (a, c, d, e) = (q, q + 1, q + w + 1, q + w); if way > 0.0 { s.tri(a, c, d); s.tri(a, d, e); } else { s.tri(a, d, c); s.tri(a, e, d); } } }
}

fn floor(s: &mut Solid, near: bool) {
    let c = if near { 0.13 } else { 0.5 }; let w = 1.39;
    sheet(s, [BACK, -w, LOW], [STEP - BACK, 0.0, 0.0], [0.0, 2.0 * w, 0.0], c, FLOORING); sheet(s, [STEP, -w, HIGH], [1.75, 0.0, 0.0], [0.0, 2.0 * w, 0.0], c, FLOORING);
    sheet(s, [STEP, w, LOW], [0.0, -2.0 * w, 0.0], [0.0, 0.0, HIGH - LOW], c, DARK);
    // the step's edge: a ribbed strip in black and yellow
    s.cuboid([STEP - 0.004, -1.30, HIGH - 0.032], [STEP + 0.045, 1.30, HIGH + 0.004], 0.003, NOSING);
}

/// the back wall: the glass door to the saloon in its middle, the switches' cabinet to the right as the driver turns round, a tall cupboard to the left
fn wall(k: &mut Desk, near: bool) {
    pierced(&mut k.s, BACK, 1.0, LOW - 0.02, CEIL + 0.02, &|z| Body::row(Body::v_of(z))[2] - 0.05, near, WALL);
    let f = Fr { o: [BACK, 0.0, 0.0], u: [0.0, 1.0, 0.0], v: [0.0, 0.0, 1.0], n: [1.0, 0.0, 0.0] };
    // the door: a frame, the leaf of dark glass, its handle and lock, hinges
    for (a, c) in [([-0.375, LOW, 0.0], [-0.325, 3.36, 0.022]), ([0.325, LOW, 0.0], [0.375, 3.36, 0.022]), ([-0.375, WAY[2], 0.0], [0.375, 3.36, 0.022]), ([-0.325, LOW, 0.0], [0.325, WAY[1], 0.012])] { k.block(&f, a, c, 0.004, DARK); }
    k.s.part = INNER; k.block(&f, [-0.318, WAY[1] + 0.006, -0.034], [0.318, WAY[2] - 0.006, -0.004], 0.003, SMOKED);
    if near {
        { let f = Fr { o: add(f.o, [-0.017, 0.0, 0.0]), ..f }; k.block(&f, [0.235, 2.33, 0.013], [0.285, 2.53, 0.021], 0.004, METAL); k.s.lathe(f.at(0.26, 2.47, 0.02), f.n, &[[0.0, 0.012], [0.038, 0.011], [0.038, 0.0]], METAL); k.s.tube(&[f.at(0.262, 2.47, 0.054), f.at(0.21, 2.47, 0.056), f.at(0.145, 2.468, 0.054)], 0.0095, METAL); k.s.lathe(f.at(0.26, 2.38, 0.02), f.n, &[[0.0, 0.0125], [0.006, 0.012], [0.006, 0.0]], METAL); } k.s.part = 0;
        for z in [1.72, 2.42, 3.10] { k.s.tube(&[f.at(-0.322, z - 0.05, 0.026), f.at(-0.322, z + 0.05, 0.026)], 0.010, METAL); }
    }
    k.s.part = 0;
    let seam = |k: &mut Desk, r: [f32; 4]| { let w = 0.0034; for q in [[r[0], r[1], r[2], r[1] + w], [r[0], r[3] - w, r[2], r[3]], [r[0], r[1], r[0] + w, r[3]], [r[2] - w, r[1], r[2], r[3]]] { k.quad(&f, q, 0.0014, crate::desk::id::VOID, [0; 4], false); } };
    let lock = |k: &mut Desk, u: f32, z: f32| { k.s.lathe(f.at(u, z, 0.0), f.n, &[[0.0, 0.016], [0.003, 0.015], [0.004, 0.010], [0.002, 0.0095], [0.002, 0.0]], METAL); k.block(&f, [u - 0.0075, z - 0.0018, 0.002], [u + 0.0075, z + 0.0018, 0.0035], 0.0, crate::desk::id::VOID); };
    // the cabinet: a white tray sunk round a dark green plate, its switches in square frames under their covers
    let (x0, x1, z0, z1) = (0.50, 0.94, 2.06, 2.98);
    k.block(&f, [x0 - 0.035, z0 - 0.045, 0.0], [x1 + 0.035, z1 + 0.035, 0.012], 0.006, WALL); k.block(&f, [x0, z0 + 0.14, 0.012], [x1, z1, 0.0145], 0.001, GREEN);
    if near {
        for (u, z) in [(x0 - 0.018, z0 - 0.025), (x1 + 0.018, z0 - 0.025), (x0 - 0.018, z1 + 0.018), (x1 + 0.018, z1 + 0.018), (x0 - 0.018, 2.52), (x1 + 0.018, 2.52)] { k.s.lathe(f.at(u, z, 0.012), f.n, &[[0.0, 0.006], [0.0018, 0.0055], [0.0025, 0.003], [0.0025, 0.0]], METAL); }
        // k: turned switch, w: white button, r: red button, c: a switch under its grey cover, o: a dark window
        for (r, line) in ["kwkc.k", "wrcwkc", "wwkkkk", "wkkco.", "c.kkcc", "kw.ckc"].iter().enumerate() { for (i, c) in line.chars().enumerate() { if c == '.' { continue; }
            let g = f.to(x0 + 0.046 + i as f32 * 0.0696, z1 - 0.066 - r as f32 * 0.119); let e = 0.012 + 0.0025;
            k.block(&g, [-0.021, -0.021, e], [0.021, 0.021, e + 0.005], 0.0015, METAL); k.block(&g, [-0.0165, -0.0165, e + 0.005], [0.0165, 0.0165, e + 0.0056], 0.0, crate::desk::id::VOID);
            k.sign(&g.to(0.0, 0.0375), ((r * 5 + i * 3) % 15) as u8, 0.0125, e + 0.0004, crate::desk::id::INK);
            match c {
                'w' | 'r' => k.block(&g, [-0.0155, -0.0155, e + 0.004], [0.0155, 0.0155, e + 0.010], 0.002, if c == 'w' { CHIP } else { RED }),
                'k' => { let a = [0.7f32, 0.0, -0.7][(r + i) % 3]; let h = g.spun(a); k.s.lathe(g.at(0.0, 0.0, e + 0.005), g.n, &[[0.0, 0.0155], [0.008, 0.0145], [0.009, 0.013], [0.009, 0.0]], MOULD); k.block(&h, [-0.0045, -0.015, e + 0.013], [0.0045, 0.0165, e + 0.027], 0.002, MOULD); k.block(&h, [-0.0009, 0.002, e + 0.0268], [0.0009, 0.0155, e + 0.0274], 0.0, crate::desk::id::POINTER); }
                'c' => { k.s.lathe(g.at(0.0, 0.0, e + 0.004), g.n, &[[0.0, 0.0255], [0.016, 0.0250], [0.022, 0.0225], [0.024, 0.017], [0.024, 0.0]], CHIP); k.block(&g, [-0.006, -0.036, e + 0.002], [0.006, -0.022, e + 0.014], 0.002, CHIP); }
                _ => k.block(&g, [-0.0155, -0.0155, e + 0.005], [0.0155, 0.0155, e + 0.0062], 0.001, SMOKED),
            } } }
        // the batteries' meters and a pressure gauge
        for (u, a) in [(x0 + 0.075, 0.35f32), (x0 + 0.205, -0.3)] { let g = f.to(u, z0 + 0.062); k.block(&g, [-0.052, -0.052, 0.012], [0.052, 0.052, 0.022], 0.003, MOULD); k.block(&g, [-0.044, -0.044, 0.022], [0.044, 0.044, 0.0224], 0.0, crate::desk::id::FACE);
            let h = g.to(0.022, -0.030).spun(0.785 + a); k.block(&h, [-0.0008, 0.0, 0.0226], [0.0008, 0.058, 0.0232], 0.0, crate::desk::id::NEEDLE_K); for j in 0..9 { let h = g.to(0.022, -0.030).spun(-0.02 + j as f32 * 0.2); k.block(&h, [-0.0006, if j % 4 == 0 { 0.050 } else { 0.055 }, 0.0225], [0.0006, 0.061, 0.0227], 0.0, crate::desk::id::NEEDLE_K); } }
        { let g = f.to(x1 - 0.06, z0 + 0.066); k.s.lathe(g.at(0.0, 0.0, 0.012), g.n, &[[0.0, 0.040], [0.014, 0.039], [0.018, 0.035], [0.018, 0.031], [0.008, 0.030], [0.008, 0.0]], MOULD); k.quad(&g, [-0.030, -0.030, 0.030, 0.030], 0.0206, crate::desk::id::INK, [64, 192, 128, 255], true); k.block(&g.spun(0.6), [-0.001, -0.006, 0.0209], [0.001, 0.021, 0.0216], 0.0, crate::desk::id::NEEDLE_R); }
        // cupboards: under the cabinet, over it, and the tall one
        for r in [[0.45, 1.50, 0.99, 1.98], [0.45, 3.06, 0.99, 3.34], [-1.12, 1.50, -0.44, 2.52], [-1.12, 2.55, -0.44, 3.32]] { seam(k, r); let u = if r[0] > 0.0 { r[0] + 0.04 } else { r[2] - 0.04 }; lock(k, u, r[1] + (r[3] - r[1]) * 0.22); lock(k, u, r[1] + (r[3] - r[1]) * 0.78); }
        for j in 0..9 { let z = 3.04 + 0.018 * j as f32; k.block(&f, [-0.98, z, 0.0], [-0.58, z + 0.007, 0.003], 0.001, crate::desk::id::VOID); }
        // coats' hooks by the door
        for z in [3.02f32, 3.12] { k.s.tube(&[f.at(-0.405, z, 0.0), f.at(-0.405, z, 0.03), f.at(-0.405, z + 0.02, 0.042)], 0.005, METAL); }
    }
    // the second seat, folded up against the cupboard
    let g = f.to(-0.78, 0.0); let y = [0.0, 1.0, 0.0]; let n = if near { 20 } else { 8 };
    k.block(&g, [-0.215, 1.80, 0.0], [0.215, 1.90, 0.075], 0.012, MOULD); for d in [-0.19f32, 0.19] { k.s.rod(g.at(d - 0.02, 1.90, 0.055), g.at(d + 0.02, 1.90, 0.055), 0.026, METAL); }
    pad(&mut k.s, &[(g.at(0.0, 1.89, 0.075), 0.16, 0.022, 0.0), (g.at(0.0, 1.905, 0.078), 0.195, 0.032, 0.0), (g.at(0.0, 1.95, 0.080), 0.208, 0.036, 0.004), (g.at(0.0, 2.10, 0.082), 0.210, 0.036, 0.006), (g.at(0.0, 2.24, 0.080), 0.206, 0.035, 0.004), (g.at(0.0, 2.285, 0.076), 0.188, 0.030, 0.0), (g.at(0.0, 2.30, 0.072), 0.15, 0.020, 0.0)], y, n, CLOTH);
    pad(&mut k.s, &[(g.at(0.0, 2.40, 0.030), 0.16, 0.020, 0.0), (g.at(0.0, 2.415, 0.033), 0.195, 0.030, 0.0), (g.at(0.0, 2.55, 0.036), 0.205, 0.033, 0.005), (g.at(0.0, 2.68, 0.033), 0.195, 0.030, 0.0), (g.at(0.0, 2.695, 0.030), 0.16, 0.020, 0.0)], y, n, CLOTH);
}

/// the driver's seat: an air-sprung foot in its bellows, a cushion and a back with their sides stood up, a head rest, two arms
fn seat(s: &mut Solid, near: bool) {
    let y = [0.0, -1.0, 0.0]; let n = if near { 32 } else { 10 }; let x = 19.24;
    s.cuboid([x - 0.20, -0.17, HIGH], [x + 0.22, 0.17, HIGH + 0.022], 0.006, MOULD); s.lathe([x, 0.0, HIGH + 0.02], [0.0, 0.0, 1.0], &[[0.0, 0.15], [0.025, 0.145], [0.03, 0.12]], METAL);
    { let mut q = vec![[0.03, 0.12]]; let folds = if near { 6 } else { 2 }; for k in 0..folds { let z = 0.03 + 0.25 * k as f32 / folds as f32; let h = 0.25 / folds as f32; q.push([z + h * 0.35, 0.158]); q.push([z + h * 0.65, 0.158]); q.push([z + h, 0.128]); } q.push([0.285, 0.0]); s.lathe([x, 0.0, HIGH + 0.02], [0.0, 0.0, 1.0], &q, crate::desk::id::RUBBER); }
    s.cuboid([x - 0.20, -0.205, 1.945], [x + 0.21, 0.205, 2.005], 0.015, MOULD); s.cuboid([x - 0.17, -0.225, 1.985], [x + 0.24, 0.225, 2.02], 0.008, MOULD);
    // the cushion, from the back to its rounded front
    let cush: Vec<(V3, f32, f32, f32)> = [(19.00, 2.080, 0.17, 0.030, 0.0), (19.02, 2.082, 0.215, 0.048, 0.006), (19.08, 2.084, 0.238, 0.058, 0.020), (19.20, 2.082, 0.246, 0.060, 0.026), (19.34, 2.086, 0.246, 0.060, 0.022), (19.43, 2.088, 0.242, 0.058, 0.012), (19.49, 2.078, 0.230, 0.050, 0.004), (19.52, 2.064, 0.205, 0.036, 0.0), (19.533, 2.050, 0.165, 0.018, 0.0)].map(|q| ([q.0, 0.0, q.1], q.2, q.3, q.4)).to_vec();
    pad(s, &even(&cush, if near { 26 } else { 6 }), y, n, CLOTH);
    // the back: its small hollow at the loins, then the head's own pad on two rods; a shell behind
    let back: Vec<(V3, f32, f32, f32)> = [(19.052, 2.115, 0.17, 0.026, 0.0), (19.046, 2.135, 0.212, 0.046, 0.008), (19.040, 2.20, 0.236, 0.058, 0.026), (19.036, 2.30, 0.246, 0.064, 0.034), (19.020, 2.42, 0.248, 0.060, 0.036), (18.996, 2.54, 0.240, 0.055, 0.030), (18.972, 2.63, 0.222, 0.050, 0.018), (18.960, 2.68, 0.196, 0.040, 0.004), (18.955, 2.70, 0.155, 0.022, 0.0)].map(|q| ([q.0, 0.0, q.1], q.2, q.3, q.4)).to_vec();
    pad(s, &even(&back, if near { 30 } else { 7 }), y, n, CLOTH);
    let shell: Vec<(V3, f32, f32, f32)> = back.iter().map(|q| ([q.0[0] - 0.042, 0.0, q.0[2]], q.1 * 0.985, q.2 * 0.72, 0.0)).collect(); pad(s, &even(&shell, if near { 14 } else { 5 }), y, n, MOULD);
    for d in [-0.07f32, 0.07] { s.rod([18.945, d, 2.66], [18.935, d, 2.76], 0.008, METAL); }
    let head: Vec<(V3, f32, f32, f32)> = [(18.944, 2.728, 0.10, 0.020, 0.0), (18.942, 2.738, 0.128, 0.036, 0.0), (18.938, 2.78, 0.142, 0.044, 0.010), (18.932, 2.83, 0.138, 0.042, 0.008), (18.926, 2.865, 0.118, 0.032, 0.0), (18.923, 2.877, 0.085, 0.016, 0.0)].map(|q| ([q.0, 0.0, q.1], q.2, q.3, q.4)).to_vec();
    pad(s, &even(&head, if near { 16 } else { 5 }), y, n, MOULD);
    for d in [-1.0f32, 1.0] {
        s.lathe([19.00, d * 0.235, 2.335], [0.0, d, 0.0], &[[0.0, 0.034], [0.045, 0.034], [0.05, 0.030], [0.05, 0.0]], MOULD);
        let a: Vec<(V3, f32, f32, f32)> = [(18.965, 2.332, 0.016, 0.014, 0.0), (18.975, 2.334, 0.026, 0.026, 0.0), (19.06, 2.342, 0.029, 0.027, 0.0), (19.20, 2.352, 0.031, 0.024, 0.0), (19.285, 2.356, 0.030, 0.022, 0.0), (19.305, 2.356, 0.024, 0.016, 0.0), (19.312, 2.356, 0.014, 0.008, 0.0)].map(|q| ([q.0, d * 0.305, q.1], q.2, q.3, q.4)).to_vec(); pad(s, &even(&a, if near { 12 } else { 4 }), y, if near { 16 } else { 8 }, MOULD);
    }
    if near { // the back's wheel, the levers under the cushion, the belt of the rails it slides on
        s.lathe([19.02, -0.225, 2.17], [0.0, -1.0, 0.0], &[[0.0, 0.02], [0.03, 0.02], [0.03, 0.040], [0.036, 0.043], [0.048, 0.043], [0.052, 0.038], [0.052, 0.0]], MOULD);
        for (x0, d) in [(19.36f32, -1.0f32), (19.28, -1.0), (19.34, 1.0)] { s.tube(&[[x0, d * 0.20, 2.0], [x0 + 0.01, d * 0.25, 2.0], [x0 + 0.05, d * 0.268, 2.005]], 0.007, MOULD); }
        for d in [-0.15f32, 0.15] { s.cuboid([x - 0.36, d - 0.018, HIGH], [x + 0.30, d + 0.018, HIGH + 0.012], 0.003, METAL); }
    }
}
/// a table of steps walked evenly, smooth through them
fn even(q: &[(V3, f32, f32, f32)], n: usize) -> Vec<(V3, f32, f32, f32)> {
    let v = |k: usize| { let a = q[k]; [a.0[0], a.0[1], a.0[2], a.1, a.2, a.3] }; let m = q.len();
    let mut at = vec![0.0f32]; for k in 1..m { let (a, b) = (v(k - 1), v(k)); at.push(at[k - 1] + ((b[0] - a[0]).powi(2) + (b[2] - a[2]).powi(2) + (b[3] - a[3]).powi(2)).sqrt()); }
    (0..=n).map(|i| { let d = at[m - 1] * i as f32 / n as f32; let k = (1..m - 1).find(|&k| at[k] >= d).unwrap_or(m - 1); let t = ((d - at[k - 1]) / (at[k] - at[k - 1])).clamp(0.0, 1.0); let (a, b, c, e) = (v(k.max(2) - 2), v(k - 1), v(k), v((k + 1).min(m - 1)));
        let f = |j: usize| (0.5 * (2.0 * b[j] + (c[j] - a[j]) * t + (2.0 * a[j] - 5.0 * b[j] + 4.0 * c[j] - e[j]) * t * t + (3.0 * b[j] - a[j] - 3.0 * c[j] + e[j]) * t * t * t)).max(if j > 2 { 0.0 } else { -9.0 }); ([f(0), f(1), f(2)], f(3).max(0.004), f(4).max(0.004), f(5)) }).collect()
}

/// a fire extinguisher standing at `at`, held to the wall behind it (to its right: y less)
pub fn extinguisher(s: &mut Solid, at: V3, near: bool) { let [x, y, z] = at;
    let up = [0.0, 0.0, 1.0]; s.lathe([x, y, z + 0.004], up, &[[0.0, 0.0], [0.0, 0.066], [0.02, 0.075], [0.33, 0.075], [0.37, 0.066], [0.395, 0.043], [0.405, 0.022], [0.43, 0.022]], RED);
        s.cuboid([x - 0.03, y - 0.022, z + 0.425], [x + 0.03, y + 0.022, z + 0.468], 0.005, MOULD);
        if near { s.tube(&[[x + 0.02, y, z + 0.468], [x + 0.10, y, z + 0.482], [x + 0.135, y, z + 0.478]], 0.009, RED); s.tube(&[[x + 0.02, y, z + 0.44], [x + 0.09, y, z + 0.435], [x + 0.125, y, z + 0.425]], 0.007, METAL); s.tube(&[[x - 0.03, y, z + 0.45], [x - 0.085, y, z + 0.42], [x - 0.10, y, z + 0.33], [x - 0.092, y, z + 0.14]], 0.011, crate::desk::id::RUBBER); s.lathe([x - 0.092, y, z + 0.15], [0.0, 0.0, -1.0], &[[0.0, 0.011], [0.02, 0.013], [0.10, 0.021], [0.10, 0.0]], MOULD);
            s.lathe([x, y, z + 0.24], up, &[[0.0, 0.0755], [0.0, 0.0785], [0.022, 0.0785], [0.022, 0.0755]], METAL); s.cuboid([x - 0.02, y - 0.17, z + 0.236], [x + 0.02, y - 0.076, z + 0.266], 0.002, METAL);
            let g = Fr { o: [x, y, z + 0.13], u: [0.0, 1.0, 0.0], v: up, n: [1.0, 0.0, 0.0] }; for i in 0..7 { let a = -0.75 + 1.5 * i as f32 / 6.0; let (s0, c0) = a.sin_cos(); let t = 0.1255; let (s1, c1) = (a + 2.0 * t).sin_cos(); if i < 6 { s.face(&[g.at(0.0757 * s0, -0.04, 0.0757 * c0), g.at(0.0757 * s1, -0.04, 0.0757 * c1), g.at(0.0757 * s1, 0.085, 0.0757 * c1), g.at(0.0757 * s0, 0.085, 0.0757 * c0)], CHIP); } } }
}
/// the ceiling's lamps, outlets and dome; the fire extinguisher; the locker on the left; the doors' handles; the rails to climb in by
fn fittings(k: &mut Desk, near: bool) {
    let f = Fr { o: [0.0, 0.0, CEIL], u: [0.0, 1.0, 0.0], v: [1.0, 0.0, 0.0], n: [0.0, 0.0, -1.0] };
    for y in [-0.46f32, 0.46] { k.block(&f, [y - 0.085, 18.48, 0.0], [y + 0.085, 19.02, 0.010], 0.004, DARK); k.block(&f, [y - 0.070, 18.495, 0.010], [y + 0.070, 19.005, 0.016], 0.003, LAMP); }
    k.s.rod([ROLL[0], -0.80, ROLL[2]], [ROLL[0], 0.80, ROLL[2]], 0.026, MOULD); for y in [-0.81f32, 0.80] { k.s.cuboid([ROLL[0] - 0.035, y - 0.006, ROLL[2] - 0.035], [ROLL[0] + 0.03, y + 0.016, CEIL], 0.004, DARK); }
    extinguisher(&mut k.s, [19.02, -1.13, HIGH], near);
    // the locker by the driver's left hand, its lid
    k.s.cuboid([18.86, 1.02, HIGH], [19.34, 1.34, 2.05], 0.02, WALL); k.s.cuboid([18.85, 1.005, 2.052], [19.35, 1.34, 2.078], 0.010, DARK);
    if !near { return; }
    k.s.cuboid([19.06, 1.000, 1.99], [19.14, 1.021, 2.03], 0.004, METAL);
    for y in [-0.78f32, -0.27, 0.27, 0.78] { let g = f.to(y, 19.52); k.s.lathe(g.o, g.n, &[[0.0, 0.062], [0.006, 0.060], [0.009, 0.053], [0.004, 0.047], [0.003, 0.040]], CHIP); k.s.lathe(g.at(0.0, 0.0, 0.003), g.n, &[[0.0, 0.041], [0.004, 0.0]], MOULD); for j in 0..3 { let r = 0.012 + j as f32 * 0.012; k.s.lathe(g.at(0.0, 0.0, 0.004), g.n, &[[0.0, r - 0.0022], [0.006, r - 0.0022], [0.006, r], [0.0, r]], CHIP); } k.block(&g.spun(0.5), [-0.045, -0.0022, 0.005], [0.045, 0.0022, 0.009], 0.001, CHIP); }
    k.s.lathe(f.at(0.0, 19.20, 0.0), f.n, &[[0.0, 0.062], [0.012, 0.060], [0.018, 0.052], [0.030, 0.045], [0.043, 0.028], [0.047, 0.0]], CHIP); k.s.lathe(f.at(0.0, 18.42, 0.0), f.n, &[[0.0, 0.05], [0.016, 0.048], [0.03, 0.036], [0.032, 0.0]], CHIP);
    // the ceiling's air grille, the joints of its panels
    for j in 0..12 { let x = 18.60 + j as f32 * 0.026; k.block(&f, [-0.19, x, 0.0], [0.19, x + 0.010, 0.0025], 0.0, crate::desk::id::VOID); }
    for y in [-0.98f32, 0.98] { k.quad(&f, [y - 0.0014, BACK, y + 0.0014, 19.45], 0.0006, crate::desk::id::VOID, [0; 4], false); } k.quad(&f, [-1.05, 19.34, 1.05, 19.3428], 0.0006, crate::desk::id::VOID, [0; 4], false);
    // each outer door's lever and grab rail
    for d in [-1.0f32, 1.0] { let y = |v: f32| d * v; let z = 2.36; k.s.part = LEAF;
        k.s.cuboid([18.555, y(1.338).min(y(1.352)), z - 0.09], [18.605, y(1.338).max(y(1.352)), z + 0.07], 0.004, METAL); k.s.rod([18.58, y(1.345), z + 0.03], [18.58, y(1.295), z + 0.03], 0.011, METAL); k.s.tube(&[[18.583, y(1.298), z + 0.03], [18.53, y(1.296), z + 0.03], [18.455, y(1.298), z + 0.028]], 0.0095, METAL); k.s.part = 0;
        k.s.tube(&[[18.70, y(1.33), 1.92], [18.70, y(1.262), 1.94], [18.70, y(1.255), 2.02], [18.70, y(1.255), 2.62], [18.70, y(1.262), 2.70], [18.70, y(1.33), 2.72]], 0.0135, METAL); }
}

/// the blind's part and its hold; its film and its bar when it is drawn
pub fn blind(k: &mut Desk, draw: bool) {
    let p = k.part(By::Ctl(ctl::BLIND as u8), false, ROLL, FALL, 0.02, 1.0, 0); k.stretch(); k.grip(ctl::BLIND, ROLL, 0.05); k.on(p);
    if draw { let w = 0.745; let n = cross([0.0, 1.0, 0.0], FALL); let f = Fr { o: ROLL, u: [0.0, 1.0, 0.0], v: FALL, n };
        // (it faces the driver, and is seen from ahead too)
        let q = [f.at(-w, 0.0, 0.0), f.at(w, 0.0, 0.0), f.at(w, DROP, 0.0), f.at(-w, DROP, 0.0)]; k.d.picture(q, BLIND, [0; 4]); k.d.picture([q[1], q[0], q[3], q[2]], BLIND, [0; 4]); }
    k.on(0);
    let p = k.part(By::Ctl(ctl::BLIND as u8), false, ROLL, FALL, 0.02 * DROP, DROP, 0); k.on(p); if draw { let a = add(ROLL, [0.0, -0.75, 0.0]); k.s.lathe(a, [0.0, 1.0, 0.0], &[[0.0, 0.0], [0.0, 0.009], [1.5, 0.009], [1.5, 0.0]], METAL); let t = add(ROLL, mul(FALL, 0.012)); k.s.cuboid_at([0.0, 1.0, 0.0], FALL, cross([0.0, 1.0, 0.0], FALL), t, [-0.05, 0.0, -0.004], [0.05, 0.026, 0.004], 0.002, MOULD); } k.on(0);
}
/// where the blind's bar is at `t` of its way
pub fn blind_at(t: f32) -> V3 { add(ROLL, mul(FALL, DROP * (0.02 + 0.98 * t) + 0.012)) }

pub fn fit(k: &mut Desk, near: bool) {
    let from = k.s.count() as usize;
    lining(&mut k.s, near); floor(&mut k.s, near); wall(k, near); seat(&mut k.s, near); fittings(k, near);
    light(&mut k.s, from);
}

// ------------------------------------------------------------------ light
struct Pane { p: V3, n: V3, a: f32 }
/// the windows in pieces: where, which way in, how large
fn panes() -> Vec<Pane> {
    let mut o = vec![]; let sh = pesa::shield(); let win = pesa::cab_window(); let (nv, nu) = (6, 8);
    for i in 0..nv { let z = 2.74 + 0.62 * (i as f32 + 0.5) / nv as f32; for j in 0..nu { let y = -1.0 + 2.0 * (j as f32 + 0.5) / nu as f32; if pesa::poly(y, z, &sh) > -0.05 { continue; } let q = Body::nose(y.abs(), z); let (p, n) = (Body.at(q[0], q[1]), Body.normal(q[0], q[1])); let s = y.signum(); o.push(Pane { p: [p[0], p[1] * s, p[2]], n: [-n[0], -n[1] * s, -n[2]], a: (2.0 / nu as f32) * (0.62 / nv as f32) / n[0].max(0.3) }); } }
    for d in [-1.0f32, 1.0] {
        for i in 0..5 { for j in 0..5 { let (x, z) = (18.89 + 0.86 * (i as f32 + 0.5) / 5.0, 2.19 + 0.8 * (j as f32 + 0.5) / 5.0); if pesa::poly(x, z, &win) > 0.0 { continue; } o.push(Pane { p: [x, d * 1.42, z], n: [0.0, -d, 0.0], a: 0.86 * 0.8 / 25.0 }); } }
        for j in 0..3 { o.push(Pane { p: [18.385, d * 1.42, 2.615 + 0.17 * j as f32], n: [0.0, -d, 0.0], a: 0.35 * 0.17 }); }
    }
    o
}
/// what stands in the light's way, as boxes: the desk under its hood and its two wings, the seat, the step
const BOXES: [[V3; 2]; 6] = [[[19.80, -1.3, 1.6], [20.6, 1.3, 2.60]], [[19.42, 0.75, 1.6], [19.85, 1.3, 2.58]], [[19.40, -1.3, 1.6], [19.85, -0.66, 2.58]], [[19.72, -0.7, 2.25], [19.85, 0.75, 2.36]], [[19.05, -0.22, 1.98], [19.48, 0.22, 2.12]], [[18.94, -0.22, 2.14], [19.01, 0.22, 2.66]]];
fn blocked(a: V3, d: V3) -> bool { BOXES.iter().any(|b| { let (mut t0, mut t1) = (0.02f32, 0.98f32); for k in 0..3 { let i = 1.0 / if d[k].abs() < 1e-6 { 1e-6 } else { d[k] }; let (x, y) = ((b[0][k] - a[k]) * i, (b[1][k] - a[k]) * i); t0 = t0.max(x.min(y)); t1 = t1.min(x.max(y)); } t0 < t1 }) }
/// each corner from `from` on: the share of its sky that is window (its root, so that the dark end keeps its steps), and the lamps' light
fn light(s: &mut Solid, from: usize) {
    let w = panes(); let lamps: Vec<V3> = [-0.46f32, 0.46].iter().flat_map(|&y| [18.6f32, 18.9].map(|x| [x, y, CEIL - 0.03])).collect();
    for i in from..s.count() as usize {
        if s.a[i * 4] < LINING { continue; }
        let (p, n) = ([s.p[i * 3], s.p[i * 3 + 1], s.p[i * 3 + 2]], [s.n[i * 3], s.n[i * 3 + 1], s.n[i * 3 + 2]]); let o = add(p, mul(n, 0.045));
        let mut e = 0.0f32;
        for q in &w { let d = sub(q.p, o); let l2 = dot(d, d); let (c, g) = (dot(d, n), -dot(d, q.n)); if c <= 0.0 || g <= 0.0 { continue; } let k = c * g * q.a / (PI * l2 * l2.max(q.a * 0.5)); if k < 2e-4 || blocked(o, d) { continue; } e += k; }
        // (what the white walls give back: more of it high up by the glass than on the floor behind the seat)
        let back = 0.17 + 0.11 * smooth(1.5, 2.9, p[2]) * smooth(17.9, 19.6, p[0]) + 0.03 * n[2].max(0.0);
        let mut m = 0.10 + 0.05 * smooth(1.4, 3.0, p[2]);
        for q in &lamps { let d = sub(*q, o); let l2 = dot(d, d).max(0.02); let l = l2.sqrt(); let (c, g) = (dot(d, n) / l, d[2] / l); if c <= 0.0 || g <= 0.0 || blocked(o, d) { continue; } m += 0.30 * c * g / l2; }
        let b = |v: f32| (v.clamp(0.0, 1.0).sqrt() * 255.0) as u8; s.a[i * 4 + 2] = b(e.min(0.95) + back); s.a[i * 4 + 3] = b(m * 0.6);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    /// inside the body, no corner is not a number, few faces turned, not heavier than its share; the blind comes down in the glass's shadow
    #[test]
    fn cab() {
        for near in [true, false] { let mut k = Desk::make(if near { 0 } else { 1 }, false); let (a, b) = (k.s.i.len(), k.s.p.len()); fit(&mut k, near); let n = (k.s.i.len() - a) / 3; println!("cab near={near}: {n} triangles");
            for p in k.s.p[b..].chunks(3) { assert!(p.iter().all(|v| v.is_finite()) && p[0] > 17.98 && p[0] < 20.9 && p[1].abs() < 1.445 && p[2] > 1.35 && p[2] < 3.86, "{p:?}"); if p[2] > 1.5 { let r = Body::row(Body::v_of(p[2])); assert!(p[1].abs() < r[2] + 0.001, "through the side {p:?}"); } }
            let s = &k.s; let (mut bad, mut by) = (0, std::collections::BTreeMap::new()); let mut kinds = std::collections::BTreeMap::new();
            for t in s.i[a..].chunks(3) { let g = |a: &Vec<f32>, q: u32| { let o = q as usize * 3; [a[o], a[o + 1], a[o + 2]] }; *kinds.entry(s.a[t[0] as usize * 4]).or_insert(0) += 1; let c = cross(sub(g(&s.p, t[1]), g(&s.p, t[0])), sub(g(&s.p, t[2]), g(&s.p, t[0]))); if dot(c, c).sqrt() < 1e-8 { continue; } if dot(unit(c), add(g(&s.n, t[0]), add(g(&s.n, t[1]), g(&s.n, t[2])))) < 0.0 { bad += 1; *by.entry(s.a[t[0] as usize * 4]).or_insert(0) += 1; if bad % 30 == 1 { println!("  turned {:?} paint {}", g(&s.p, t[0]), s.a[t[0] as usize * 4]); } } }
            println!("  {bad} turned {by:?}; by paint {kinds:?}"); assert!(bad * 200 < n); assert!(n < if near { 34_000 } else { 5_000 }); }
        for t in [0.0, 0.5, 1.0] { let p = blind_at(t); let z = p[2] - 3.0; let glass = 20.4404 - 0.8947 * z - 0.3934 * z * z - 0.5776 * 0.09; println!("blind {t}: {p:?}, {:.3} m inside the glass", glass - p[0]); assert!(glass - p[0] > 0.03); }
    }
}
