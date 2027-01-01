//! Upstairs: the stair and the lift in the hall, the gallery round it, and behind an arch Golden Fowl Cinemas: a long low lobby and five raked halls in the
//! building's own cinema block (docs/research/accra-mall; blender/landmarks/accra_mall.py, block C). Worked out in the block's own axes: t along its front,
//! v out of it towards the court, z up. Every part is a piece of its own, so what cannot be seen from where one stands is not drawn.
use super::{finish::*, fit::{Fit, Piece, Rng, Spot, X}, letters::{self, Face, Letters, SHOPS}, lift::{Lift, Mark}, wares::{lump, pad, tube}, Mall, Mesh, Unit, COURT, HALL, P};
use wasm_bindgen::prelude::*;

const S: f32 = std::f32::consts::FRAC_1_SQRT_2; const PI: f32 = std::f32::consts::PI;
const F: Spot = Spot { o: [0.0; 3], d: [S, S] };
type C = [u8; 3];
/// the upper floor's level, the hall's ceiling, the slab's underside
pub const UP: f32 = 4.7; pub const ROOF: f32 = COURT + HALL; const SOFFIT: f32 = 4.34;
/// a walker over this is upstairs or on the way there: no floor of the ground's reaches it
pub const HALF: f32 = 1.6;
/// the cinema's front, the block's end by the corridor, the lobby's back wall, the lobby's ceiling over its floor
pub const FRONT: f32 = -26.8; pub const END: f32 = 19.2; const BACK: f32 = -33.7; const LOW: f32 = 3.15;
/// the stair: its head at the gallery, its landing, its foot; its two sides
const HEAD: f32 = -4.6; const TREAD: f32 = 0.29; const FLIGHT: usize = 15; const LAND: f32 = 1.4; const S0: f32 = -16.2; const S1: f32 = -13.4;
const FOOT: f32 = HEAD + 2.0 * FLIGHT as f32 * TREAD + LAND;
/// the lift's shaft, at the gallery's edge
const LIFT: [f32; 4] = [-4.6, -2.3, -12.9, -10.6];
/// a hall: where the first begins, how wide each, its depth, its rows
const H0: f32 = -31.2; const HW: f32 = 10.06; const DEEP: f32 = 20.2; const ROWS: usize = 13; const FIRST: f32 = 4.9; const PITCH: f32 = 1.1; const RISE: f32 = 0.32; const AISLE: f32 = 2.05; pub const HALLS: usize = 5;
const HV: f32 = BACK - 0.2; const TALL: f32 = 7.6;
const PURPLE: C = [58, 30, 84]; const DEEP_P: C = [34, 18, 52]; const LIME: C = [146, 184, 44]; const GOLD: C = [214, 162, 56]; const BLACK: C = [16, 15, 18]; const CREAM: C = [226, 212, 184]; const STEEL: C = [168, 171, 176]; const RED: C = [148, 24, 32]; const NAVY: C = [26, 32, 66]; const WHITE: C = [236, 234, 228];

pub fn tv(x: f32, y: f32) -> (f32, f32) { ((x + y) * S, (y - x) * S) }
pub(crate) fn at(t: f32, v: f32, z: f32) -> P { F.at(t, v, z) }
fn seg(a: (f32, f32), b: (f32, f32)) -> [f32; 4] { let (p, q) = (at(a.0, a.1, 0.0), at(b.0, b.1, 0.0)); [p[0], p[1], q[0], q[1]] }
fn bx(m: &mut Mesh, t: [f32; 2], v: [f32; 2], z: [f32; 2], c: C, f: u8) { m.block(at((t[0] + t[1]) * 0.5, (v[0] + v[1]) * 0.5, z[0]), F.d, t[1] - t[0], v[1] - v[0], z[1] - z[0], c, f); }
/// a wall from a to b, its face to the right of the way it runs
fn wall(m: &mut Mesh, a: (f32, f32), b: (f32, f32), lo: f32, hi: f32, c: C, f: u8) { m.quad([at(a.0, a.1, lo), at(b.0, b.1, lo), at(b.0, b.1, hi), at(a.0, a.1, hi)], c, f); }
fn flat(m: &mut Mesh, t: [f32; 2], v: [f32; 2], z: f32, c: C, f: u8) { m.quad([at(t[0], v[0], z), at(t[1], v[0], z), at(t[1], v[1], z), at(t[0], v[1], z)], c, f); }
fn under(m: &mut Mesh, t: [f32; 2], v: [f32; 2], z: f32, c: C, f: u8) { m.quad([at(t[0], v[1], z), at(t[1], v[1], z), at(t[1], v[0], z), at(t[0], v[0], z)], c, f); }
/// a lamp let into a ceiling
fn spot(m: &mut Mesh, t: f32, v: f32, z: f32, r: f32, c: C) { super::disc(m, at(t, v, z - 0.006), r * 1.25, [206, 206, 204], METAL, 0.0); super::disc(m, at(t, v, z - 0.01), r, c, LAMP, 0.0); }
/// where words or a picture go on a wall whose way out is `out` (t, v): the way along is to the right of who reads it
fn on(t: f32, v: f32, z: f32, out: (f32, f32)) -> Face { let d = at(-out.1, out.0, 0.0); let n = at(out.0, out.1, 0.0); Face { o: at(t, v, z), d, up: [0., 0., 1.], out: n } }
/// a rail of steel and glass along a line, posts and all: over a level edge or down a stair
fn rail(m: &mut Mesh, g: &mut Mesh, a: P, b: P) {
    let d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; let l = d[0].hypot(d[1]); if l < 0.12 { return; }
    let p = |k: f32, z: f32| [a[0] + d[0] * k, a[1] + d[1] * k, a[2] + d[2] * k + z]; let n = (l / 1.3).ceil().max(1.0) as usize; let w = [d[0] / l, d[1] / l];
    tube(m, &[p(0.0, 1.06), p(1.0, 1.06)], &[0.024, 0.024], 10, STEEL, ANODISED); tube(m, &[p(0.0, 0.1), p(1.0, 0.1)], &[0.012, 0.012], 6, STEEL, ANODISED);
    for i in 0..=n { let k = (i as f32 / n as f32).clamp(0.03 / l, 1.0 - 0.03 / l); m.block(p(k, 0.0), w, 0.05, 0.014, 1.05, STEEL, ANODISED); m.block(p(k, 0.0), w, 0.12, 0.09, 0.012, STEEL, ANODISED); }
    for i in 0..n { let (e, f) = ((i as f32 + 0.0) / n as f32 + 0.06 / l, (i + 1) as f32 / n as f32 - 0.06 / l); g.quad([p(e, 0.14), p(f, 0.14), p(f, 0.98), p(e, 0.98)], [255; 3], GLOSS); for z in [0.3, 0.82] { for k in [e, f] { m.block(p(k, z), w, 0.05, 0.026, 0.045, STEEL, ANODISED); } } }
}
/// the stair's level at a place along it, as a foot feels it
fn stair(t: f32, foot: f32) -> f32 { let h = (UP - foot) / (2 * FLIGHT + 2) as f32; let half = (FLIGHT + 1) as f32 * h; let run = FLIGHT as f32 * TREAD; let u = t - HEAD; if u < run { UP - half * (u / run).max(0.0) } else if u < run + LAND { UP - half } else { UP - half - half * ((u - run - LAND) / run).min(1.0) } }
/// upstairs' floors and the stair for the physics: strips along t between v's, each as far as its level holds (three's axes, nine numbers a triangle)
pub fn floors(foot: f32) -> Vec<f32> {
    let mut o = Vec::new(); let mut quad = |a: P, b: P, c: P, d: P| for p in [a, b, c, a, c, d] { o.extend([p[0], p[2], -p[1]]); };
    let step = 0.275f32; let (n, m) = (((END - H0) / step).ceil() as usize, ((-6.2 - (HV - DEEP)) / step).ceil() as usize);
    for j in 0..m { let v0 = HV - DEEP + j as f32 * step; let mut run: Option<(usize, f32, f32)> = None;
        for i in 0..=n { let t = H0 + (i as f32 + 0.5) * step; let z = if i < n { upstairs(t, v0 + 0.02).map(|a| (a.0, upstairs(t, v0 + step - 0.02).map_or(a.0, |b| b.0))) } else { None };
            // (a rake's own edge is walked as a slope: the far side's level at the near side)
            if run.map(|r| Some((r.1, r.2))) != Some(z) { if let Some((s, z0, z1)) = run { let (a, b) = (H0 + s as f32 * step, H0 + i as f32 * step); quad(at(a, v0, z0), at(b, v0, z0), at(b, v0 + step, z1), at(a, v0 + step, z1)); } run = z.map(|q| (i, q.0, q.1)); } } }
    let mut t = HEAD; while t < FOOT - 0.01 { let e = [HEAD + FLIGHT as f32 * TREAD, HEAD + FLIGHT as f32 * TREAD + LAND, FOOT].into_iter().find(|e| *e > t + 0.01).unwrap(); quad(at(t, S0, stair(t, foot)), at(e, S0, stair(e, foot)), at(e, S1, stair(e, foot)), at(t, S1, stair(t, foot))); t = e; }
    o
}
/// is a line of what stops one a side of the lift's shaft (both its ends on it), and not a rail that ends there
pub(crate) fn of_shaft(s: &[f32; 4]) -> bool { let [a, b, c, d] = LIFT; [(s[0], s[1]), (s[2], s[3])].iter().all(|q| { let (t, v) = tv(q.0, q.1); t > a - 0.03 && t < b + 0.03 && v > c - 0.03 && v < d + 0.03 }) }
/// a triangle of the hall's floor without what lies in the lift's shaft, where the cabin has a floor of its own
pub fn round_the_lift(c: [[f32; 2]; 3]) -> Vec<[[f32; 2]; 3]> {
    let [a, b, v0, v1] = LIFT; let mut p: Vec<(f32, f32)> = c.iter().map(|q| tv(q[0], q[1])).collect(); let mut out = Vec::new(); let back = |q: (f32, f32)| { let w = at(q.0, q.1, 0.0); [w[0], w[1]] };
    if (0..3).all(|i| p[i].0 <= a) || (0..3).all(|i| p[i].0 >= b) || (0..3).all(|i| p[i].1 <= v0) || (0..3).all(|i| p[i].1 >= v1) { return vec![c]; }
    // (cut along one side of it after another: what is outside that side is kept, the rest goes on to the next, and what is left lies in it)
    for side in [|q: (f32, f32)| q.0 - LIFT[0] + 0.02, |q: (f32, f32)| LIFT[1] - q.0, |q: (f32, f32)| q.1 - LIFT[2], |q: (f32, f32)| LIFT[3] - q.1] as [fn((f32, f32)) -> f32; 4] {
        let cut = |s: f32| { let mut o: Vec<(f32, f32)> = Vec::new(); for i in 0..p.len() { let (q, r) = (p[i], p[(i + 1) % p.len()]); let (e, f) = (side(q) * s, side(r) * s); if e >= 0.0 { o.push(q); } if (e > 0.0 && f < 0.0) || (e < 0.0 && f > 0.0) { let k = e / (e - f); o.push((q.0 + (r.0 - q.0) * k, q.1 + (r.1 - q.1) * k)); } } o };
        let (kept, rest) = (cut(-1.0), cut(1.0)); for i in 2..kept.len() { out.push([back(kept[0]), back(kept[i - 1]), back(kept[i])]); } p = rest; if p.len() < 3 { break; }
    }
    out
}
/// what is upstairs at a place: its level, and which part (1 the gallery, 2 the lobby, 3 burgers, 4 on: the halls)
pub fn upstairs(t: f32, v: f32) -> Option<(f32, u8)> {
    if t > -11.0 && t < END && v > FRONT && v < -6.2 && (t < HEAD || v < -22.2) { return Some((UP, 1)); }
    if v <= FRONT && v > BACK - 0.1 && t > H0 && t < END { return Some((UP, if t < 11.35 { 2 } else { 3 })); }
    if v >= FRONT && v < -20.5 && t > -27.0 && t <= -11.0 { return Some((UP, 2)); }
    let k = ((t - H0) / HW).floor(); if v <= BACK - 0.1 && v > HV - DEEP && k >= 0.0 && (k as usize) < HALLS { return Some((UP + rake(t - H0 - k * HW, HV - v), 4 + k as u8)); }
    None
}
/// a hall's floor over its foot: rows, and the steps beside them as a slope
fn rake(a: f32, b: f32) -> f32 { if a < AISLE { ((b - FIRST + 0.36) / PITCH).clamp(0.0, ROWS as f32 - 1.0) * RISE } else { ((b - FIRST) / PITCH).floor().clamp(0.0, ROWS as f32 - 1.0) * RISE } }

/// what is made upstairs: 0 the gallery's own (it goes with the mall's shell), 1 the lobby, then the halls; the glass of each; what stops a walker
#[derive(Default)]
pub struct Upper { pub parts: Vec<Mesh>, pub panes: Vec<Mesh>, pub ground: Vec<[f32; 4]>, pub solids: Vec<[f32; 4]>, pub rails: usize, pub boards: Vec<[f32; 8]>, pub lamps: Vec<[f32; 4]>, pub seats: Vec<Vec<f32>>, pub foot: f32, pub leaves: Vec<super::doors::Leaf>, pub fixed: Vec<super::front::Fixed>, pub lift: Lift, /** the lift's front whole, for the physics of things, which its doors do not reach */ pub shut: [f32; 4] }
fn board(out: &mut Vec<[f32; 8]>, f: &Face, w: f32, h: f32, id: f32) { out.push([f.o[0], f.o[1], f.o[2], f.d[0], f.d[1], w, h, id]); }

pub fn make(words: &Letters, sign: usize, foot: f32) -> Upper {
    let mut u = Upper { foot, ..Upper::default() };
    gallery(&mut u, words, sign); u.rails = u.solids.len(); lobby(&mut u, words); for k in 0..HALLS { hall(&mut u, words, k); }
    u
}
fn gallery(u: &mut Upper, words: &Letters, sign: usize) {
    let (mut m, mut g) = (Mesh::default(), Mesh::default()); let foot = u.foot;
    // ---- the floor over the hall's two sides, its edge, its underside
    let floors = [([-11.0, HEAD], [FRONT, -6.4]), ([HEAD, END], [FRONT, -22.4])];
    for (t, v) in floors { flat(&mut m, t, v, UP, [216, 204, 180], WALK); under(&mut m, t, v, SOFFIT, WHITE, CEILING); }
    // (the hall's ceiling stops short of the long wall where that bends: the sky showed there)
    under(&mut m, [-11.4, -7.5], [-30.0, -6.0], ROOF + 0.004, WHITE, CEILING);
    let edge = |m: &mut Mesh, a: (f32, f32), b: (f32, f32)| { wall(m, a, b, SOFFIT, UP, WHITE, PAINT); };
    edge(&mut m, (HEAD, -6.4), (-11.0, -6.4)); edge(&mut m, (HEAD, -22.4), (HEAD, -6.4)); edge(&mut m, (END, -22.4), (HEAD, -22.4)); edge(&mut m, (END, FRONT), (END, -22.4));
    // (a steel lip along it, a line of light under that)
    for (t, v) in [([-10.4, HEAD + 0.02], [-6.42, -6.37]), ([HEAD - 0.02, HEAD + 0.03], [-22.4, -6.4]), ([HEAD, END + 0.03], [-22.42, -22.37]), ([END - 0.02, END + 0.03], [FRONT, -22.4])] { bx(&mut m, t, v, [UP - 0.05, UP + 0.012], STEEL, ANODISED); }
    // the wall over the shops' fronts up to it, and the block's own end
    bx(&mut m, [-10.6, 5.55], [-27.4, -26.62], [3.42, SOFFIT + 0.01], WHITE, PAINT); bx(&mut m, [5.5, END], [-26.9, -26.62], [4.05, SOFFIT + 0.01], WHITE, PAINT);
    wall(&mut m, (END, -37.0), (END, FRONT), 4.2, ROOF, [214, 205, 190], PAINT);
    // posts under it
    for (t, v) in [(-4.95, -22.75), (4.9, -22.75), (15.2, -22.75), (-4.95, -8.2)] {
        let f = -1.1; tube(&mut m, &[at(t, v, f), at(t, v, SOFFIT)], &[0.2, 0.2], 20, [222, 218, 208], SATIN); tube(&mut m, &[at(t, v, f), at(t, v, 0.28)], &[0.215, 0.215], 20, STEEL, ANODISED);
        for i in 0..4 { let (a, b) = (i as f32 * PI * 0.5, (i + 1) as f32 * PI * 0.5); u.ground.push(seg((t + 0.2 * a.cos(), v + 0.2 * a.sin()), (t + 0.2 * b.cos(), v + 0.2 * b.sin()))); }
    }
    for (t, v) in [(-7.6, -8.5), (-7.6, -12.0), (-7.6, -15.5), (-7.6, -19.0), (-7.6, -22.5), (-3.4, -24.6), (0.4, -24.6), (4.2, -24.6), (8.0, -24.6), (11.8, -24.6), (15.6, -24.6)] { spot(&mut m, t, v, SOFFIT, 0.13, [255, 238, 210]); let p = at(t, v, SOFFIT - 0.03); u.lamps.push([p[0], p[1], p[2], 0.0]); }
    // (and in the hall's ceiling over it, with great drums hung over the opening)
    for (t, v) in [(-7.6, -9.0), (-7.6, -13.5), (-7.6, -18.0), (-7.6, -23.0), (-3.2, -24.6), (1.0, -24.6), (5.2, -24.6), (9.4, -24.6), (13.6, -24.6), (17.6, -24.6)] { spot(&mut m, t, v, ROOF, 0.17, [255, 240, 214]); let p = at(t, v, ROOF - 0.04); u.lamps.push([p[0], p[1], p[2], 3.0]); }
    for (t, v, r, z) in [(1.2f32, -9.6f32, 0.62f32, 6.35f32), (7.4, -10.6, 0.8, 6.7), (13.6, -9.4, 0.62, 6.25), (1.6, -19.2, 0.7, 6.55), (8.6, -17.4, 0.62, 6.1), (14.6, -18.0, 0.8, 6.6)] {
        let h = r * 0.5; tube(&mut m, &[at(t, v, z), at(t, v, z + h)], &[r, r], 40, [240, 226, 196], CLOTH); for e in [z - 0.012, z + h] { tube(&mut m, &[at(t, v, e), at(t, v, e + 0.012)], &[r + 0.006, r + 0.006], 40, GOLD, ANODISED); }
        super::disc(&mut m, at(t, v, z + 0.02), r * 0.96, [255, 232, 196], LAMP, 0.0); tube(&mut m, &[at(t, v, z + h), at(t, v, ROOF)], &[0.008, 0.008], 6, STEEL, ANODISED); tube(&mut m, &[at(t, v, ROOF - 0.03), at(t, v, ROOF)], &[0.07, 0.07], 14, STEEL, ANODISED);
        let p = at(t, v, z - 0.05); u.lamps.push([p[0], p[1], p[2], 4.0]);
    }
    // ---- the stair: stone treads, red between them, closed under
    let n = 2 * FLIGHT + 2; let h = (UP - foot) / n as f32; let v = [S0, S1]; let mut t = HEAD; let mut z = UP;
    for i in 0..n {
        z -= h; let wide = if i == FLIGHT { LAND } else { TREAD };
        wall(&mut m, (t, S0), (t, S1), z, z + h - 0.035, RED, SATIN);
        if i == n - 1 { break; }
        bx(&mut m, [t - 0.004, t + wide + 0.022], v, [z - 0.035, z], [214, 206, 190], STONES); bx(&mut m, [t + wide - 0.03, t + wide + 0.0235], [S0 + 0.12, S1 - 0.12], [z - 0.02, z + 0.0015], [52, 50, 50], PAINT);
        for (s, a, b) in [(S0 + 0.02, t, t + wide), (S1 - 0.02, t + wide, t)] { let lo = foot - 0.5; m.quad([at(a, s, lo), at(b, s, lo), at(b, s, z - 0.035), at(a, s, z - 0.035)], CREAM, STONES); }
        t += wide;
    }
    wall(&mut m, (HEAD, S0), (HEAD, S1), foot - 0.6, SOFFIT, CREAM, STONES);
    // (its strings, and the rails on them)
    let run = FLIGHT as f32 * TREAD; let half = (FLIGHT + 1) as f32 * h; let line = [(HEAD, UP), (HEAD + run, UP - half), (HEAD + run + LAND, UP - half), (FOOT, foot + h * 0.5)];
    for s in [S0, S1] {
        for w in line.windows(2) { let (a, b) = (w[0], w[1]); let e = if s == S0 { -0.03 } else { 0.03 };
            for (o, flip) in [(e, s == S0), (-e, s != S0)] { let q = [at(a.0, s + o, a.1 - 0.3), at(b.0, s + o, b.1 - 0.3), at(b.0, s + o, b.1 + 0.1), at(a.0, s + o, a.1 + 0.1)]; if flip { m.quad(q, WHITE, SATIN); } else { m.quad([q[1], q[0], q[3], q[2]], WHITE, SATIN); } }
            m.quad([at(a.0, s - 0.03, a.1 + 0.1), at(b.0, s - 0.03, b.1 + 0.1), at(b.0, s + 0.03, b.1 + 0.1), at(a.0, s + 0.03, a.1 + 0.1)], WHITE, SATIN);
            rail(&mut m, &mut g, at(a.0, s, a.1 + 0.1), at(b.0, s, b.1 + 0.1)); }
        u.ground.push(seg((HEAD, s), (FOOT, s))); u.solids.push(seg((HEAD, s), (FOOT, s)));
    }
    u.ground.push(seg((HEAD, S0), (HEAD, S1)));
    // ---- the rails round the opening
    let e = 0.07; let mut run = |a: (f32, f32), b: (f32, f32)| { rail(&mut m, &mut g, at(a.0, a.1, UP), at(b.0, b.1, UP)); u.solids.push(seg(a, b)); };
    run((-9.55, -6.4 - e), (HEAD - e, -6.4 - e)); run((HEAD - e, -6.4 - e), (HEAD - e, LIFT[3])); run((HEAD - e, LIFT[2]), (HEAD - e, S1)); run((HEAD - e, S0), (HEAD - e, -22.4 - e)); run((HEAD - e, -22.4 - e), (END - e, -22.4 - e)); run((END - e, -22.4 - e), (END - e, FRONT));
    // ---- along the long wall: what the shops below have to say in lit frames, a slatted bench under each
    for (a, b, k, id) in [((-9.5f32, -3.2f32), (-9.5f32, -11.2f32), 0.68f32, 501.0f32), ((-9.5, -11.2), (-10.9, -16.9), 0.5, 412.0), ((-10.9, -16.9), (-10.1, -29.3), 0.2, 530.0), ((-10.9, -16.9), (-10.1, -29.3), 0.56, 437.0)] {
        let l = (b.0 - a.0).hypot(b.1 - a.1); let n = (-(b.1 - a.1) / l, (b.0 - a.0) / l); let c = (a.0 + (b.0 - a.0) * k + n.0 * 0.02, a.1 + (b.1 - a.1) * k + n.1 * 0.02); let f = on(c.0, c.1, UP, n); let s = Spot { o: f.o, d: [-f.d[0], -f.d[1]] };
        s.boxed(&mut m, 0.0, 0.04, 1.02, 1.62, 0.08, 2.12, [26, 25, 28], SATIN); let q = s.at(0.0, 0.083, 2.08); u.boards.push([q[0], q[1], q[2], f.d[0], f.d[1], 1.5, 2.0, id]);
        for j in 0..5 { s.boxed(&mut m, 0.0, 0.22 + j as f32 * 0.085, 0.42, 2.1, 0.07, 0.035, [164, 112, 66], WOOD); } for x in [-0.82f32, 0.82] { s.boxed(&mut m, x, 0.39, 0.0, 0.05, 0.42, 0.42, [34, 34, 38], SATIN); }
        let (p, q) = (s.at(-1.05, 0.62, 0.0), s.at(1.05, 0.62, 0.0)); u.solids.push([p[0], p[1], q[0], q[1]]);
    }
    // ---- the lift: a stone shaft, steel doors on both floors, its buttons
    let [a, b, c, d] = LIFT; let top = UP + 2.95; let (ds, de) = (c + 0.55, d - 0.55);
    wall(&mut m, (b, d), (a - 0.02, d), -1.2, top, CREAM, STONES); wall(&mut m, (b, c), (b, d), -1.2, top, CREAM, STONES); wall(&mut m, (a - 0.02, c), (b, c), -1.2, top, CREAM, STONES); flat(&mut m, [a - 0.02, b], [c, d], top, CREAM, STONES);
    let low = foot - 0.40;
    for (lo, hi) in [(low - 0.4, SOFFIT), (UP, top)] {
        let z = if lo < 0.0 { low } else { lo }; let a = a - 0.02;
        wall(&mut m, (a, d), (a, de), lo, hi, CREAM, STONES); wall(&mut m, (a, ds), (a, c), lo, hi, CREAM, STONES); wall(&mut m, (a, de), (a, ds), z + 2.12, hi, CREAM, STONES);
        for (p, q) in [(de - 0.06, de + 0.06), (ds - 0.06, ds + 0.06)] { bx(&mut m, [a - 0.03, a + 0.05], [p, q], [z, z + 2.18], STEEL, ANODISED); } bx(&mut m, [a - 0.03, a + 0.05], [ds, de], [z + 2.1, z + 2.18], STEEL, ANODISED);
    }
    // (its doors, its buttons and the cabin that goes between the two floors: lift.rs)
    u.lift = Lift::make(&mut m, &mut u.leaves, F, [a - 0.0, b, c, d], [ds, de], [low, UP], [Mark::G, Mark::One]); let mid = (ds + de) * 0.5; let (p, q) = (at(a, mid, low), at(a - 1.0, mid, low));
    u.shut = seg((a, d), (a, c));
    u.fixed.push((super::home::LIFT, super::front::faces(at(Lift::cabin(a), mid, low + 0.002), [q[0] - p[0], q[1] - p[1]], [1.0, 0.98, 1.0])));
    let mut bars = vec![[a, c, b, c], [b, c, b, d], [b, d, a, d], [a, d, a, de], [a, ds, a, c]]; bars.extend(u.lift.walls()); for [t0, v0, t1, v1] in bars { u.ground.push(seg((t0, v0), (t1, v1))); u.solids.push(seg((t0, v0), (t1, v1))); }
    for (z, k) in [(low + 2.6, 0.0), (UP + 2.6, 0.0)] { let p = at(Lift::cabin(a), mid, z); u.lamps.push([p[0], p[1], p[2], k]); }
    // ---- the cinema's front: an arch of black and white scallops lit from behind, posters each side of it
    let (tc, hw, spring, rise) = (1.0f32, 2.75f32, 1.5f32, 1.05f32); let (l, r) = (-10.7, 11.3); let arch = |a: f32| (tc - hw * a.cos(), UP + spring + rise * a.sin());
    let v = FRONT; let k = 28; let pts: Vec<(f32, f32)> = (0..=k).map(|i| arch(PI * i as f32 / k as f32)).collect();
    wall(&mut m, (tc - hw, v), (l, v), UP, ROOF, DEEP_P, SATIN); wall(&mut m, (r, v), (tc + hw, v), UP, ROOF, DEEP_P, SATIN);
    let deep = 0.6; for w in pts.windows(2) { let (p, q) = (w[0], w[1]); m.quad([at(q.0, v, q.1), at(p.0, v, p.1), at(p.0, v, ROOF), at(q.0, v, ROOF)], DEEP_P, SATIN); m.quad([at(q.0, v, q.1), at(q.0, v - deep, q.1), at(p.0, v - deep, p.1), at(p.0, v, p.1)], DEEP_P, SATIN); }
    wall(&mut m, (tc - hw, v - deep), (tc - hw, v), UP, UP + spring, DEEP_P, SATIN); wall(&mut m, (tc + hw, v), (tc + hw, v - deep), UP, UP + spring, DEEP_P, SATIN);
    // (its line, foot to foot, cut into lobes)
    let mut path: Vec<(f32, f32)> = vec![(tc - hw, UP + 0.02)]; path.extend(&pts); path.push((tc + hw, UP + 0.02));
    let len: Vec<f32> = path.windows(2).map(|w| (w[1].0 - w[0].0).hypot(w[1].1 - w[0].1)).collect(); let all: f32 = len.iter().sum(); let lobes = 27usize;
    let along = |s: f32| -> ((f32, f32), (f32, f32)) { let mut s = s.clamp(0.0, all - 1e-3); let mut i = 0; while s > len[i] { s -= len[i]; i += 1; } let (a, b) = (path[i], path[i + 1]); let k = s / len[i]; let d = ((b.0 - a.0) / len[i], (b.1 - a.1) / len[i]); ((a.0 + (b.0 - a.0) * k, a.1 + (b.1 - a.1) * k), (-d.1, d.0)) };
    let lobe = |m: &mut Mesh, i: usize, inner: f32, reach: f32, z: f32, c: C, f: u8, thick: f32| {
        let w = all / lobes as f32; let (a, b) = (i as f32 * w, (i + 1) as f32 * w); let n = 9; let r = w * 0.5;
        let ring: Vec<(f32, f32)> = (0..=n).map(|j| { let q = PI * j as f32 / n as f32; let (p, o) = along(a + r - r * 0.99 * q.cos()); let e = reach + r * 0.62 * q.sin(); (p.0 + o.0 * e, p.1 + o.1 * e) }).collect();
        let base: Vec<(f32, f32)> = (0..=n).map(|j| { let q = PI * j as f32 / n as f32; let (p, o) = along(a + r - r * 0.99 * q.cos()); (p.0 + o.0 * inner, p.1 + o.1 * inner) }).collect(); let _ = b;
        for j in 0..n { let (p, q, s, t) = (base[j], base[j + 1], ring[j + 1], ring[j]); m.quad([at(q.0, v + z, q.1), at(p.0, v + z, p.1), at(t.0, v + z, t.1), at(s.0, v + z, s.1)], c, f); if thick > 0.0 { m.quad([at(s.0, v + z, s.1), at(t.0, v + z, t.1), at(t.0, v + z - thick, t.1), at(s.0, v + z - thick, s.1)], c, f); } }
        if thick > 0.0 { for (p, s) in [(ring[0], base[0]), (base[n], ring[n])] { m.quad([at(p.0, v + z, p.1), at(s.0, v + z, s.1), at(s.0, v + z - thick, s.1), at(p.0, v + z - thick, p.1)], c, f); } }
    };
    for i in 0..lobes { lobe(&mut m, i, -0.02, 0.30, 0.012, [255, 204, 130], GLOWS, 0.0); lobe(&mut m, i, 0.0, 0.19, 0.09, if i % 2 == 0 { BLACK } else { [244, 242, 236] }, GLOSS, 0.06); }
    // (bulbs under it)
    for i in 1..20 { let p = arch(PI * i as f32 / 20.0); for d in [0.16, 0.44] { let o = at(p.0, v - d, p.1); lump(&mut m, [o[0], o[1], o[2] - 0.03], [0.032, 0.032, 0.032], 8, 5, 0.0, 0.0, [255, 214, 150], LAMP); } }
    for s in [-1.0f32, 1.0] { u.solids.push(seg((tc + s * hw, v), (tc + s * hw, v - deep))); } u.solids.push(seg((l, v), (tc - hw, v))); u.solids.push(seg((tc + hw, v), (r, v)));
    // the name over it
    let (cap, gap) = (0.34f32, 0.42f32); let wide = words.wide(sign, 1.0); let total = (1.25 + gap + wide) * cap; let f = on(tc + total * 0.5, v, UP + 3.02, (0.0, 1.0)); let side = Some(([110, 78, 20], SATIN));
    words.put(&mut m, SHOPS + sign, &f, 0.0, -0.04, cap * 1.25, 0.03, 0.05, [255, 200, 60], GLOWS, side); words.put(&mut m, 2 * SHOPS + sign, &f, 0.0, -0.04, cap * 1.25, 0.032, 0.05, [255, 96, 20], GLOWS, None); words.put(&mut m, sign, &f, (1.25 + gap) * cap, 0.0, cap, 0.03, 0.05, [255, 200, 60], GLOWS, side);
    let mut case = |t: f32, id: f32| { bx(&mut m, [t - 0.86, t + 0.86], [v, v + 0.07], [UP + 0.25, UP + 2.72], [22, 20, 24], SATIN); bx(&mut m, [t - 0.86, t + 0.86], [v + 0.07, v + 0.085], [UP + 2.68, UP + 2.72], GOLD, ANODISED); bx(&mut m, [t - 0.86, t + 0.86], [v + 0.07, v + 0.085], [UP + 0.25, UP + 0.29], GOLD, ANODISED); board(&mut u.boards, &on(t, v + 0.074, UP + 1.485, (0.0, 1.0)), 1.56, 2.34, id); };
    for (t, id) in [(-3.3, 10.0), (-5.3, 11.0), (-7.3, 12.0), (-9.3, 30.0), (5.3, 13.0), (7.3, 14.0), (9.4, 10.0)] { case(t, id); }
    for (a, b) in [(l + 0.6, tc - hw - 0.42), (tc + hw + 0.42, r)] { bx(&mut m, [a, b], [v, v + 0.03], [UP, UP + 0.16], GOLD, ANODISED); }
    u.parts.push(m); u.panes.push(g);
}
/// a hall's door in the lobby's wall: from, to
fn door(k: usize) -> [f32; 2] { let t = H0 + k as f32 * HW + 0.3; [t, t + 1.6] }
fn lobby(u: &mut Upper, words: &Letters) {
    let mut m = Mesh::default(); let v0 = FRONT - 0.6; let (a, b) = (H0, 11.25); let top = UP + LOW; let bay = [-27.0f32, -11.2]; let bv = -20.6;
    flat(&mut m, [-10.6, b], [BACK, FRONT], UP, [216, 204, 180], WALK); flat(&mut m, [a, -10.6], [BACK, FRONT - 0.2], UP, [96, 34, 86], FOYER); flat(&mut m, bay, [FRONT - 0.2, bv], UP, [96, 34, 86], FOYER);
    bx(&mut m, [-10.63, -10.57], [BACK, FRONT - 0.2], [UP, UP + 0.004], GOLD, ANODISED);
    under(&mut m, [a, b], [BACK, FRONT], top, [30, 26, 34], PAINT); under(&mut m, bay, [FRONT, bv], top, [30, 26, 34], PAINT);
    // its walls: a dark foot, plum, a gilt line, and over it darker
    let mut side = |q: (f32, f32), p: (f32, f32), lo: f32| { let z = |h: f32| UP + h; if lo < 0.1 { wall(&mut m, p, q, UP, z(0.14), BLACK, SATIN); wall(&mut m, p, q, z(0.14), z(1.05), DEEP_P, SATIN); wall(&mut m, p, q, z(1.05), z(1.09), GOLD, ANODISED); wall(&mut m, p, q, z(1.09), top, [98, 44, 112], CLOTH); } else { wall(&mut m, p, q, z(lo), top, [98, 44, 112], CLOTH); } };
    // (the back wall, with the halls' doorways in it)
    let mut t = b; for k in (0..HALLS).rev() { let d = door(k); if d[1] < t { side((d[1], BACK), (t, BACK), 0.0); } side((d[0], BACK), (d[1], BACK), 2.2); t = d[0]; } side((a, BACK), (t, BACK), 0.0);
    side((a, FRONT - 0.2), (a, BACK), 0.0); side((bay[0], FRONT - 0.2), (a, FRONT - 0.2), 0.0); side((bay[0], bv), (bay[0], FRONT - 0.2), 0.0); side((bay[1], bv), (bay[0], bv), 0.0); side((bay[1], FRONT - 0.2), (bay[1], bv), 0.0);
    side((b, BACK), (b, v0), 0.0);
    // (behind the front, each side of the arch)
    let (al, ar, crown) = (1.0 - 2.75, 1.0 + 2.75, UP + 1.5); side((al, v0), (bay[1], v0), 0.0); side((bay[1], v0), (bay[1], FRONT - 0.2), 0.0); side((b, v0), (ar, v0), 0.0);
    let k = 28; let arch = |i: usize| { let a = PI * i as f32 / k as f32; (1.0 - 2.75 * a.cos(), crown + 1.05 * a.sin()) };
    for i in 0..k { let (p, q) = (arch(i), arch(i + 1)); m.quad([at(p.0, v0, p.1), at(q.0, v0, q.1), at(q.0, v0, top), at(p.0, v0, top)], [98, 44, 112], CLOTH); }
    for w in [((a, BACK), (a, FRONT - 0.2)), ((a, FRONT - 0.2), (bay[0], FRONT - 0.2)), ((bay[0], FRONT - 0.2), (bay[0], bv)), ((bay[0], bv), (bay[1], bv)), ((bay[1], bv), (bay[1], v0)), ((bay[1], v0), (al, v0)), ((ar, v0), (b, v0)), ((b, v0), (b, BACK))] { u.solids.push(seg(w.0, w.1)); }
    // ---- its light: long lines let into the ceiling, small lamps between them, a warmer row over the counter
    for i in 0..9 { let t = -29.0 + i as f32 * 4.7; bx(&mut m, [t - 0.05, t + 0.05], [BACK + 0.9, FRONT - 1.4], [top - 0.012, top], [255, 196, 120], LAMP); for v in [-28.9f32, -31.6] { let p = at(t, v, top - 0.05); u.lamps.push([p[0], p[1], p[2], 1.0]); } if i < 8 { for v in [-28.6f32, -30.4, -32.2] { spot(&mut m, t + 2.35, v, top, 0.06, [255, 220, 170]); } } }
    for i in 0..5 { let t = -25.2 + i as f32 * 3.05; let p = at(t, -24.6, top - 0.05); u.lamps.push([p[0], p[1], p[2], 1.0]); spot(&mut m, t, -24.6, top, 0.13, [255, 210, 150]); let p = at(t, -21.7, top - 0.05); u.lamps.push([p[0], p[1], p[2], 1.0]); spot(&mut m, t, -21.7, top, 0.07, [255, 220, 170]); }
    // ---- the halls' doors: a steel frame, the number lit over it; posters between them
    for k in 0..HALLS {
        let d = door(k); let z = UP + 2.2;
        for (p, q) in [(d[0] - 0.08, d[0]), (d[1], d[1] + 0.08)] { bx(&mut m, [p, q], [HV, BACK + 0.04], [UP, z + 0.08], STEEL, ANODISED); } bx(&mut m, [d[0], d[1]], [HV, BACK + 0.04], [z, z + 0.08], STEEL, ANODISED);
        let c = (d[0] + d[1]) * 0.5; bx(&mut m, [c - 0.9, c + 0.9], [BACK, BACK + 0.1], [z + 0.18, z + 0.68], BLACK, GLOSS); board(&mut u.boards, &on(c, BACK + 0.104, z + 0.43, (0.0, 1.0)), 1.72, 0.43, 20.0 + k as f32);
        // (the leaves, each with its round window, on springs)
        for (i, id) in [(2.7f32, k), (4.7, (k + 2) % 5), (6.7, (k + 3) % 5)] { let t = d[1] + i; if t + 0.7 > b.min(d[0] + HW - 0.2) { continue; } bx(&mut m, [t - 0.68, t + 0.68], [BACK, BACK + 0.06], [UP + 0.5, UP + 2.46], [22, 20, 24], SATIN); board(&mut u.boards, &on(t, BACK + 0.064, UP + 1.48, (0.0, 1.0)), 1.24, 1.86, 10.0 + id as f32); }
        u.solids.push(seg((d[1], BACK), (if k + 1 < HALLS { door(k + 1)[0] } else { b }, BACK)));
    }
    u.solids.push(seg((a, BACK), (door(0)[0], BACK)));
    let _ = words;
    u.parts.push(m); u.panes.push(Mesh::default());
}
fn hall(u: &mut Upper, words: &Letters, k: usize) {
    let mut m = Mesh::default(); let t0 = H0 + k as f32 * HW + 0.1; let w = HW - 0.2; let top = UP + TALL; let q = |a: f32, b: f32| (t0 + a, HV - b); let end = DEEP;
    let row = |r: usize| (if r == 0 { 0.0 } else { FIRST + r as f32 * PITCH }, if r + 1 == ROWS { end } else { FIRST + (r + 1) as f32 * PITCH }, UP + r as f32 * RISE);
    let fl = |m: &mut Mesh, a: [f32; 2], b: [f32; 2], z: f32, c: C, f: u8| flat(m, [t0 + a[0], t0 + a[1]], [HV - b[1], HV - b[0]], z, c, f);
    // ---- the floor, a step a row, and between them by the wall a half step, each edge lit
    for r in 0..ROWS {
        let (b0, b1, z) = row(r); fl(&mut m, [0.0, w], [b0, b1], z, [44, 34, 92], FOYER);
        if r > 0 { wall(&mut m, q(w, b0), q(0.0, b0), z - RISE, z, [30, 26, 58], CARPET); m.block(at(t0 + (AISLE - 0.1) * 0.5, HV - b0 + 0.18, z - RISE), F.d, AISLE - 0.1, 0.36, RISE * 0.5, [44, 34, 92], FOYER);
            for (b, z) in [(b0 - 0.36, z - RISE * 0.5), (b0, z)] { m.block(at(t0 + (AISLE - 0.1) * 0.5, HV - b + 0.008, z - 0.03), F.d, AISLE - 0.14, 0.016, 0.03, [120, 122, 126], ANODISED); m.block(at(t0 + (AISLE - 0.1) * 0.5, HV - b + 0.018, z - 0.022), F.d, AISLE - 0.3, 0.006, 0.01, [255, 176, 70], GLOWS); } }
    }
    // ---- walls and ceiling: cloth, the ceiling black and far off
    wall(&mut m, q(0.0, end), q(0.0, 0.0), UP, top, PURPLE, CLOTH); wall(&mut m, q(w, 0.0), q(w, end), UP, top, PURPLE, CLOTH); wall(&mut m, q(w, end), q(0.0, end), UP, top, PURPLE, CLOTH); under(&mut m, [t0, t0 + w], [HV - end, HV], top, [14, 13, 16], PAINT);
    // (the wall the door is in, and the one the screen hangs on, a little before it)
    let d = door(k); let (da, db) = (d[0] - t0, d[1] - t0); let sb = 0.6;
    wall(&mut m, q(0.0, 0.0), q(da, 0.0), UP, top, BLACK, CLOTH); wall(&mut m, q(da, 0.0), q(db, 0.0), UP + 2.2, top, BLACK, CLOTH); wall(&mut m, q(db, 0.0), q(AISLE, 0.0), UP, top, BLACK, CLOTH); wall(&mut m, q(AISLE, 0.0), q(AISLE, sb), UP, top, BLACK, CLOTH); wall(&mut m, q(AISLE, sb), q(w, sb), UP, top, BLACK, CLOTH);
    let [sa, sw, sz, sh] = SCREEN_AT; for (a, b, z0, z1) in [(sa - 0.14, sa, sz - 0.14, sz + sh + 0.14), (sa + sw, sa + sw + 0.14, sz - 0.14, sz + sh + 0.14), (sa, sa + sw, sz - 0.14, sz), (sa, sa + sw, sz + sh, sz + sh + 0.14)] { bx(&mut m, [t0 + a, t0 + b], [HV - sb - 0.12, HV - sb], [UP + z0, UP + z1], [10, 10, 12], CLOTH); }
    // a low stage under it, a drape each side
    bx(&mut m, [t0 + AISLE + 0.1, t0 + w], [HV - sb - 0.8, HV - sb], [UP, UP + 0.3], BLACK, CARPET);
    // ---- along the walls: pleated lime panels with a lamp in the middle of each, speakers over them
    for (side, a) in [(0.0f32, 0.0f32), (1.0, w)] { for i in 0..5 {
        let b = 2.6 + i as f32 * 3.9; let z = UP + (((b - FIRST) / PITCH).max(0.0) * RISE).min(RISE * ROWS as f32) + 0.75; let s = if side == 0.0 { 1.0 } else { -1.0 }; let n = 11; let g = 0.12;
        for j in 0..n { let x = b + (j as f32 - n as f32 * 0.5) * g; for (p, r) in [((0.02f32, x), (0.085f32, x + g * 0.5)), ((0.085, x + g * 0.5), (0.02, x + g))] { let (e, f) = (q(a + s * p.0, p.1), q(a + s * r.0, r.1)); if side == 0.0 { wall(&mut m, f, e, z, z + 2.3, LIME, GARMENT_PLAIN); } else { wall(&mut m, e, f, z, z + 2.3, LIME, GARMENT_PLAIN); } } }
        for h in [z - 0.03, z + 2.3] { bx_ab(&mut m, t0, a + if s > 0.0 { 0.0 } else { -0.1 }, a + if s > 0.0 { 0.1 } else { 0.0 }, b - n as f32 * g * 0.5 - 0.03, b + n as f32 * g * 0.5 + 0.03, h, h + 0.03, GOLD, ANODISED); }
        let (p, r) = if s > 0.0 { (0.08, 0.2) } else { (-0.2, -0.08) }; bx_ab(&mut m, t0, a + p, a + r, b - 0.07, b + 0.07, z + 0.95, z + 1.35, [26, 24, 26], SATIN); for (h, k) in [(z + 1.351, 0.01), (z + 0.94, 0.009)] { bx_ab(&mut m, t0, a + p + s.min(0.0).abs() * 0.0 + 0.02, a + r - 0.02, b - 0.05, b + 0.05, h, h + k, [255, 198, 120], LAMP); }
        let o = at(t0 + a + s * 0.24, HV - b, z + 1.4); u.lamps.push([o[0], o[1], o[2], 2.0]);
        let (p, r) = if s > 0.0 { (0.02, 0.34) } else { (-0.34, -0.02) }; if i > 0 { bx_ab(&mut m, t0, a + p, a + r, b + 1.7, b + 2.2, z + 2.3, z + 3.0, [20, 20, 22], SATIN); }
    } }
    // (the house lights, kept low: small lamps let into the ceiling)
    for i in 0..6 { for a in [w * 0.28, w * 0.72] { let b = 2.6 + i as f32 * 3.2; let (t, v) = q(a, b); spot(&mut m, t, v, top, 0.1, [255, 206, 140]); let p = at(t, v, top - 0.05); u.lamps.push([p[0], p[1], p[2], 5.0]); } }
    // ---- the projector's window at the back, and the way out by the door
    { let z = UP + TALL - 1.5; let c = q(w * 0.5 + 0.6, end); bx(&mut m, [c.0 - 0.45, c.0 + 0.45], [c.1, c.1 + 0.05], [z, z + 0.5], [30, 30, 32], SATIN); bx(&mut m, [c.0 - 0.36, c.0 + 0.36], [c.1 + 0.05, c.1 + 0.055], [z + 0.08, z + 0.42], [210, 224, 255], GLOWS); }
    { let c = (da + db) * 0.5; bx(&mut m, [t0 + c - 0.42, t0 + c + 0.42], [HV - 0.06, HV], [UP + 2.36, UP + 2.62], [10, 92, 46], GLOWS); let cap = 0.13; let wide = words.wide(letters::EXIT, cap); let f = on(t0 + c - wide * 0.5, HV - 0.062, UP + 2.425, (0.0, -1.0)); words.put(&mut m, letters::EXIT, &f, 0.0, 0.0, cap, 0.0, 0.0, [236, 255, 240], GLOWS, None); }
    // ---- the seats, thirteen across, sixteen in the last row
    let mut seats = Vec::new(); let gap = 0.565;
    for r in 0..ROWS {
        let (_, _, z) = row(r); let b = FIRST + r as f32 * PITCH + 0.68 + if r + 1 == ROWS { 0.55 } else { 0.0 }; let n = 13; let a0 = AISLE + 0.12 + gap * 0.5;
        for i in 0..n { let a = a0 + i as f32 * gap; if a + gap * 0.5 > w - 0.05 { break; } let p = at(t0 + a, HV - b, z); let (sn, cs) = (F.d[1], F.d[0]); seats.extend([cs, 0.0, -sn, 0.0, 0.0, 1.0, 0.0, 0.0, sn, 0.0, cs, 0.0, p[0], p[2], -p[1], 1.0]); }
        u.solids.push(seg(q(AISLE + 0.1, b + 0.12), q(w, b + 0.12)));
    }
    for (a, b) in [(q(0.0, 0.0), q(0.0, end)), (q(0.0, end), q(w, end)), (q(w, end), q(w, 0.0)), (q(db, 0.0), q(AISLE, 0.0)), (q(AISLE, 0.0), q(AISLE, sb)), (q(AISLE, sb), q(w, sb)), (q(0.0, 0.0), q(da, 0.0))] { u.solids.push(seg(a, b)); }
    u.seats.push(seats); u.parts.push(m); u.panes.push(Mesh::default());
}
const GARMENT_PLAIN: u8 = CLOTH;
#[allow(clippy::too_many_arguments)]
fn bx_ab(m: &mut Mesh, t0: f32, a0: f32, a1: f32, b0: f32, b1: f32, z0: f32, z1: f32, c: C, f: u8) { bx(m, [t0 + a0, t0 + a1], [HV - b1, HV - b0], [z0, z1], c, f); }
/// the halls' doors: two padded leaves each on springs, a slot of glass in each
pub fn leaves() -> Vec<super::doors::Leaf> {
    let mut out = Vec::new();
    for k in 0..HALLS { let d = door(k); let w = (d[1] - d[0]) * 0.5; let n = [at(0.0, 1.0, 0.0)[0], at(0.0, 1.0, 0.0)[1]];
        for (t, s) in [(d[0], 1.0f32), (d[1], -1.0)] {
            let (mut m, mut g) = (Mesh::default(), Mesh::default()); let lw = w - 0.004; let (a, b, lo, hi) = (lw * 0.5 - 0.1, lw * 0.5 + 0.1, 1.05, 1.75); let col = [104, 18, 34];
            for (x0, x1, z0, z1) in [(0.004, a, 0.008, 2.19), (b, lw, 0.008, 2.19), (a, b, 0.008, lo), (a, b, hi, 2.19)] { m.block([(x0 + x1) * 0.5, 0.0, z0], X, x1 - x0, 0.045, z1 - z0, col, LEATHER); }
            for e in [-1.0f32, 1.0] { for (x0, x1, z0, z1) in [(a - 0.02, a, lo - 0.02, hi + 0.02), (b, b + 0.02, lo - 0.02, hi + 0.02), (a, b, lo - 0.02, lo), (a, b, hi, hi + 0.02), (0.01, lw - 0.006, 0.01, 0.28)] { m.block([(x0 + x1) * 0.5, e * 0.025, z0], X, x1 - x0, 0.006, z1 - z0, STEEL, ANODISED); } for x in [0.12f32, 0.28, lw - 0.28, lw - 0.12] { for z in [0.45f32, 0.75, 1.95] { lump(&mut m, [x, e * 0.024, z], [0.011, 0.006, 0.011], 8, 4, 0.0, 0.0, GOLD, ANODISED); } } tube(&mut m, &[[lw - 0.07, e * 0.06, 0.85], [lw - 0.07, e * 0.06, 1.2]], &[0.011, 0.011], 8, GOLD, ANODISED); for z in [0.88f32, 1.17] { tube(&mut m, &[[lw - 0.07, 0.0, z], [lw - 0.07, e * 0.06, z]], &[0.008, 0.008], 6, GOLD, ANODISED); } }
            g.quad([[a, 0.0, lo], [b, 0.0, lo], [b, 0.0, hi], [a, 0.0, hi]], [255; 3], GLOSS);
            out.push(super::doors::Leaf::swing(-3 - k as i32, at(t, (BACK + HV) * 0.5, UP + 0.004), [F.d[0] * s, F.d[1] * s], n, w, (m, g), false));
        } }
    out
}
/// a hall's screen: across from, how wide, how high over the floor, how tall
const SCREEN_AT: [f32; 4] = [2.3, 7.36, 0.95, 3.13];

/// a seat, its sitter facing +y: a high padded back with wings, a cushion, an arm with a cup's ring in it
fn seat() -> Mesh {
    let mut m = Mesh::default(); let dark = [22, 22, 26];
    pad(&mut m, [0.0, 0.0, 0.33], [0.235, 0.235, 0.15], 0.05, 16, NAVY); m.block([0.0, -0.02, 0.27], X, 0.44, 0.4, 0.07, dark, SATIN);
    pad(&mut m, [0.0, -0.27, 0.40], [0.245, 0.075, 0.66], 0.05, 16, NAVY); pad(&mut m, [0.0, -0.215, 0.83], [0.2, 0.05, 0.2], 0.04, 12, [34, 42, 84]); pad(&mut m, [0.0, -0.225, 0.50], [0.17, 0.05, 0.22], 0.04, 12, [34, 42, 84]);
    m.block([0.0, -0.352, 0.36], X, 0.46, 0.016, 0.66, dark, SATIN);
    for s in [-1.0f32, 1.0] { m.block([s * 0.28, -0.06, 0.0], X, 0.045, 0.36, 0.56, dark, SATIN); m.block([s * 0.28, -0.04, 0.56], X, 0.062, 0.42, 0.045, [40, 38, 40], SATIN); m.block([s * 0.28, -0.06, 0.0], X, 0.07, 0.42, 0.02, dark, METAL); }
    // (the ring for a cup, in its right arm)
    let n = 14; let c = [0.28f32, 0.21, 0.585]; for i in 0..n { let (a, b) = (i as f32 / n as f32 * PI * 2.0, (i + 1) as f32 / n as f32 * PI * 2.0); let p = |a: f32, r: f32, z: f32| [c[0] + a.cos() * r, c[1] + a.sin() * r, z]; m.quad([p(a, 0.048, c[2]), p(b, 0.048, c[2]), p(b, 0.038, c[2]), p(a, 0.038, c[2])], [60, 58, 60], SATIN); m.quad([p(a, 0.048, 0.5), p(b, 0.048, 0.5), p(b, 0.048, c[2]), p(a, 0.048, c[2])], [40, 38, 40], SATIN); m.tri([c[0], c[1], 0.51], p(a, 0.04, 0.51), p(b, 0.04, 0.51), BLACK, SATIN); }
    m
}
/// the lobby's own things: the long counter for tickets, popcorn and drinks, the ropes before it, seats to wait on
pub fn snacks(u: &Unit, seed: u32) -> Fit {
    let mut f = Fit::empty(); let mut m = Mesh::default(); let mut r = Rng::new(seed); let s = Spot { o: at(-19.1, -20.6, u.z), d: [-S, -S] }; let w = 13.4f32;
    // the wall behind: white tile, menus lit over it, machines under them
    s.boxed(&mut m, 0.0, 0.03, 0.0, w, 0.04, 2.05, [226, 224, 216], TILED); s.boxed(&mut m, 0.0, 0.05, 2.02, w + 0.6, 0.1, 1.1, BLACK, SATIN);
    for i in 0..5 { let x = (i as f32 - 2.0) * 2.62; let q = s.at(x, 0.108, 2.56); f.boards.push([q[0], q[1], q[2], -s.d[0], -s.d[1], 2.5, 0.94, [31.0, 32.0, 33.0, 32.0, 31.0][i]]); }
    s.boxed(&mut m, 0.0, 0.4, 0.0, w, 0.7, 0.9, DEEP_P, SATIN); s.boxed(&mut m, 0.0, 0.41, 0.9, w + 0.04, 0.74, 0.04, [46, 44, 48], STONES); f.stop(&s, 0.0, 0.4, w, 0.76); for x in [-4.0f32, 0.0, 4.0] { f.pays.push(s.at(x, 1.2, 0.0)); }
    // popcorn: the street stalls' own machine, a size up, its panes of the mall's glass
    { let of = super::stock::FIRST_MESH; let k = 1.5f32; for x in [-4.9f32, -3.2, 3.6] {
        f.put(of + super::stock::POPPER, &s, x, 0.42, 0.94, 0.0, k, super::stock::BARE); s.boxed(&mut m, x, 0.42, 0.94 + 0.575 * k, 0.4, 0.3, 0.01, [255, 226, 170], LAMP);
        let (e, lo, hi) = (0.232 * k, 0.94 + 0.075 * k, 0.94 + 0.59 * k);
        for (a, b, c, d) in [(e, e, -e, e), (e, -e, e, e), (-e, e, -e, -e)] { f.panes.quad([s.at(x + a, 0.42 + b, lo), s.at(x + c, 0.42 + d, lo), s.at(x + c, 0.42 + d, hi), s.at(x + a, 0.42 + b, hi)], [255; 3], GLOSS); }
    } for x in [-1.42f32, -1.05, 1.1, 1.5] { f.put(of + super::stock::POPCORN, &s, x, 2.62, 1.385, 0.1 * x, 1.0, super::stock::BARE); } }
    // hot dogs turning on their rollers, the sauces by them
    { let of = super::stock::FIRST_MESH; f.put(of + super::stock::ROLLER, &s, -2.17, 0.42, 0.94, 0.0, 1.0, super::stock::BARE); for i in 0..4 { f.put(of + super::stock::SQUEEZE, &s, 2.02 + i as f32 * 0.075, 0.5, 0.94, 0.0, 1.0, [[190, 24, 20], [232, 168, 20]][i % 2]); } }
    // drinks: three machines, a row of taps on each, cups in stacks
    for x in [-1.2f32, 0.4, 5.4] { s.boxed(&mut m, x, 0.4, 0.94, 1.0, 0.6, 0.12, STEEL, ANODISED); s.boxed(&mut m, x, 0.26, 1.06, 1.0, 0.32, 0.78, BLACK, SATIN); s.boxed(&mut m, x, 0.36, 1.46, 1.0, 0.52, 0.38, [36, 34, 40], SATIN); for i in 0..5 { let a = (i as f32 - 2.0) * 0.185; s.boxed(&mut m, x + a, 0.625, 1.56, 0.15, 0.012, 0.22, [[206, 40, 40], [240, 150, 30], [90, 60, 40], [60, 150, 70], [220, 220, 226]][i], GLOWS); s.boxed(&mut m, x + a, 0.56, 1.4, 0.05, 0.07, 0.06, STEEL, ANODISED); s.boxed(&mut m, x + a, 0.6, 1.33, 0.02, 0.03, 0.09, BLACK, SATIN); } }
    for (x, n) in [(1.35f32, 9), (1.5, 7), (1.65, 8), (2.4, 6), (2.55, 9)] { for i in 0..n { f.put(super::food::CUP, &s, x, 0.45, 0.94 + i as f32 * 0.025, 0.0, 1.0, [200, 34, 40]); } }
    // the counter: a gilt foot, a lit front, a top of stone; tickets at this end, sweets under glass along it
    let y = 2.55f32; s.boxed(&mut m, 0.0, y, 0.0, w - 1.2, 0.62, 0.1, BLACK, SATIN); s.boxed(&mut m, 0.0, y, 0.1, w - 1.2, 0.66, 0.9, PURPLE, SLATS); s.boxed(&mut m, 0.0, y + 0.02, 1.0, w - 1.1, 0.78, 0.045, [38, 36, 40], STONES); s.boxed(&mut m, 0.0, y + 0.336, 0.94, w - 1.2, 0.012, 0.03, [255, 190, 90], GLOWS); s.boxed(&mut m, 0.0, y + 0.336, 0.1, w - 1.2, 0.014, 0.05, GOLD, ANODISED);
    f.stop(&s, 0.0, y, w - 1.1, 0.8);
    for (i, x) in [-5.2f32, -2.6, 0.0, 2.6, 5.2].iter().enumerate() {
        s.boxed(&mut m, *x, y - 0.05, 1.045, 0.3, 0.2, 0.02, BLACK, SATIN); s.boxed(&mut m, *x, y - 0.05, 1.06, 0.04, 0.04, 0.2, BLACK, SATIN); s.boxed(&mut m, *x, y - 0.04, 1.2, 0.36, 0.022, 0.25, BLACK, SATIN); s.boxed(&mut m, *x, y - 0.052, 1.212, 0.33, 0.004, 0.225, [90, 130, 190], SCREEN);
        s.boxed(&mut m, x + 0.36, y + 0.16, 1.045, 0.08, 0.15, 0.05, [40, 40, 44], SATIN);
        if i < 4 { let c = x + 1.3; s.boxed(&mut m, c, y + 0.02, 1.045, 1.2, 0.5, 0.02, WHITE, SATIN); s.boxed(&mut m, c, y + 0.02, 1.36, 1.24, 0.52, 0.025, STEEL, ANODISED); for e in [-0.6f32, 0.6] { s.boxed(&mut m, c + e, y + 0.02, 1.045, 0.02, 0.5, 0.32, STEEL, ANODISED); } f.panes.quad([s.at(c + 0.6, y + 0.27, 1.05), s.at(c - 0.6, y + 0.27, 1.05), s.at(c - 0.6, y + 0.27, 1.36), s.at(c + 0.6, y + 0.27, 1.36)], [255; 3], GLOSS);
            let bags = super::stock::FIRST_MESH + super::stock::POPCORN;
            if i % 2 == 0 { for j in 0..6 { for l in 0..2 { f.put(super::food::CHOC, &s, c - 0.46 + j as f32 * 0.185, y - 0.1 + l as f32 * 0.2, 1.067, (r.f() - 0.5) * 0.3, 1.0, r.of(&[[206, 40, 44], [240, 170, 40], [70, 40, 110], [40, 120, 90]])); } } }
            else { for j in 0..3 { f.put(bags, &s, c - 0.38 + j as f32 * 0.38, y, 1.067, (r.f() - 0.5) * 0.2, 1.0, super::stock::BARE); } } }
    }
    // popcorn in its bags, ready (the street stalls' own)
    for x in [-3.9f32, -3.5, 3.5, 3.9] { f.put(super::stock::FIRST_MESH + super::stock::POPCORN, &s, x, y + 0.07, 1.385, 0.1 * x, 1.0, super::stock::BARE); }
    // ---- ropes: posts and a belt between each
    let post = |m: &mut Mesh, x: f32, y: f32| { let p = s.at(x, y, 0.0); tube(m, &[[p[0], p[1], p[2]], [p[0], p[1], p[2] + 0.02]], &[0.16, 0.16], 18, STEEL, ANODISED); tube(m, &[[p[0], p[1], p[2] + 0.02], [p[0], p[1], p[2] + 0.98]], &[0.028, 0.028], 10, STEEL, ANODISED); };
    for line in 0..4 { let x = -4.5 + line as f32 * 3.0; for j in 0..3 { post(&mut m, x, 4.2 + j as f32 * 1.5); if j < 2 { s.boxed(&mut m, x, 4.95 + j as f32 * 1.5, 0.89, 0.004, 1.46, 0.05, RED, CLOTH); } } let (a, b) = (s.at(x, 4.2, 0.0), s.at(x, 7.2, 0.0)); f.solids.push([a[0], a[1], b[0], b[1]]); }
    // ---- round seats to wait on, in the long arm of it
    for t in [-29.2f32, -7.0, -3.4] { let c = at(t, if t < -20.0 { -30.2 } else { -31.0 }, u.z); let n = 18; let ring = |r: f32, z: f32| -> Vec<P> { (0..n).map(|i| { let a = i as f32 / n as f32 * PI * 2.0; [c[0] + a.cos() * r, c[1] + a.sin() * r, c[2] + z] }).collect() }; let _ = ring; let col = [150, 28, 60];
        tube(&mut m, &[[c[0], c[1], c[2]], [c[0], c[1], c[2] + 0.1]], &[0.62, 0.62], 24, BLACK, SATIN); tube(&mut m, &[[c[0], c[1], c[2] + 0.1], [c[0], c[1], c[2] + 0.36], [c[0], c[1], c[2] + 0.43], [c[0], c[1], c[2] + 0.45]], &[0.68, 0.7, 0.68, 0.62], 24, col, LEATHER); tube(&mut m, &[[c[0], c[1], c[2] + 0.44], [c[0], c[1], c[2] + 0.84], [c[0], c[1], c[2] + 0.88]], &[0.25, 0.2, 0.16], 18, [110, 20, 46], LEATHER);
        let k = Spot { o: c, d: F.d }; f.stop(&k, 0.0, 0.0, 1.1, 1.1); }
    // ---- a machine for tickets each side of the way in
    for (t, turn) in [(-6.1f32, 0.0f32), (-7.3, 0.0), (6.6, 0.0), (7.8, 0.0)] { let k = Spot { o: at(t, FRONT - 0.62, u.z), d: [-S, -S] }; let _ = turn; k.boxed(&mut m, 0.0, 0.2, 0.0, 0.62, 0.36, 1.05, DEEP_P, SATIN); k.boxed(&mut m, 0.0, 0.16, 1.05, 0.62, 0.26, 0.72, [30, 28, 34], SATIN); k.boxed(&mut m, 0.0, 0.295, 1.16, 0.5, 0.012, 0.5, [70, 50, 120], SCREEN); k.boxed(&mut m, 0.0, 0.385, 0.82, 0.3, 0.012, 0.07, BLACK, GLOSS); k.boxed(&mut m, 0.0, 0.2, 1.77, 0.66, 0.4, 0.05, GOLD, ANODISED); f.stop(&k, 0.0, 0.2, 0.62, 0.4); }
    f.room = m; f
}
/// Burger Queenmother's tables along the gallery's rail
pub fn tables(f: &mut Fit, st: &super::stock::Stock, seed: u32) { let mut r = Rng::new(seed); let _ = st; for i in 0..5 { let s = Spot { o: at(9.2 + i as f32 * 2.15, -23.6, UP), d: if i % 2 == 0 { F.d } else { [-S, -S] } }; super::food::table(f, &s, if i % 3 == 0 { 2 } else { 3 }, [106, 4, 15], &[super::food::BURGER], &mut r); } }

#[wasm_bindgen]
impl Mall {
    /// the last shop is upstairs (its floor at the gallery's level): said before `build`
    pub fn raise(&mut self) { if let Some(u) = self.units.last_mut() { u.z = UP; u.up = true; } }
    /// upstairs' parts: 1 the lobby, 2 on the halls (0 is in the shell)
    pub fn upper_parts(&self) -> usize { self.upper.parts.len() }
    pub fn upper_piece(&mut self, i: usize, glass: bool) -> Piece { Piece::of(std::mem::take(if glass { &mut self.upper.panes[i] } else { &mut self.upper.parts[i] })) }
    pub fn upper_boards(&self) -> Vec<f32> { self.upper.boards.iter().flatten().copied().collect() }
    /// lamps: east, north, up, which (0 under the gallery, 1 the lobby's, 2 a hall's wall)
    pub fn upper_lamps(&self) -> Vec<f32> { self.upper.lamps.iter().flatten().copied().collect() }
    pub fn seat() -> Piece { Piece::of(seat()) }
    pub fn seats(&self, k: usize) -> Vec<f32> { self.upper.seats[k].clone() }
    /// a hall's screen: its middle (three's axes), the way it faces, how wide, how tall
    pub fn screen(&self, k: usize) -> Vec<f32> { let [a, w, z, h] = SCREEN_AT; let p = at(H0 + k as f32 * HW + 0.1 + a + w * 0.5, HV - 0.625, UP + z + h * 0.5); let n = at(0.0, -1.0, 0.0); vec![p[0], p[2], -p[1], n[0], n[2], -n[1], w, h] }
    /// which part a place is in: 0 the ground floor, 1 the gallery or the stair, 2 the lobby, 3 burgers, 4 on: a hall
    pub fn part_at(&self, x: f32, y: f32, z: f32) -> u8 { if z < HALF { return 0; } let (t, v) = tv(x, y); upstairs(t, v).map_or(1, |q| q.1) }
    /// which upstairs parts can be seen from an eye there (bit 0 the lobby, then a bit a hall): from the hall the lobby through its arch; a hall from itself, or by its door
    pub fn upper_seen(&self, x: f32, y: f32, z: f32) -> u32 {
        let (t, v) = tv(x, y); let p = self.part_at(x, y, z);
        if p >= 4 { let k = p as u32 - 4; return 1 | (2 << k); }
        let mut m = if p == 2 || (t > -12.0 && t < 24.0 && v > -37.0 && v < 2.0) { 1 } else { 0 };
        if p == 2 { for k in 0..HALLS { let d = door(k); if ((d[0] + d[1]) * 0.5 - t).hypot(BACK - v) < 9.0 { m |= 2 << k; } } }
        m
    }
    /// deep in a hall with its door shut: nothing of the mall outside can be seen from there (the hall whose door faces the arch: the shell still can)
    pub fn shut_in(&self, x: f32, y: f32, z: f32) -> u8 { let p = self.part_at(x, y, z); if p < 4 || tv(x, y).1 > HV - 3.0 || self.leaves.iter().any(|l| l.open != 0.0 && l.o[2] > HALF && tv(l.o[0], l.o[1]).1 < BACK + 0.05) { 0 } else if p == 7 { 1 } else { 2 } }
    /// a seat in reach in a hall: where one sits (east, north, the seat's level)
    pub fn seat_near(&self, x: f32, y: f32, z: f32) -> Vec<f32> { let p = self.part_at(x, y, z); if p < 4 { return vec![]; } self.upper.seats[p as usize - 4].chunks_exact(16).map(|m| ((m[12] - x).hypot(-m[14] - y), m)).filter(|q| q.0 < 1.3).min_by(|a, b| a.0.total_cmp(&b.0)).map_or(vec![], |q| vec![q.1[12], -q.1[14], q.1[13]]) }
}
impl Mall {
    /// the level a walker stands at: `z` where they were; how much of the plan is upstairs
    pub(crate) fn level(&self, x: f32, y: f32, z: f32) -> f32 {
        let (t, v) = tv(x, y); if self.upper.parts.is_empty() { return self.floor(x, y); }
        if let Some(f) = self.upper.lift.under(t, v, z) { return f; }
        if t >= HEAD && t <= FOOT && v > S0 && v < S1 { return stair(t, self.upper.foot); }
        if z > HALF { return upstairs(t, v).map_or(UP, |q| q.0); }
        self.floor(x, y)
    }
    /// the stair's foot: the ground there
    pub(crate) fn foot(&self) -> f32 { let p = at(FOOT, (S0 + S1) * 0.5, 0.0); self.floor(p[0], p[1]) }
}
/// a triangle of the hall's ceiling cut back to what is over the hall alone, not in the cinema's block
pub fn over_hall(t: &[f32]) -> Vec<[f32; 2]> {
    let p: Vec<(f32, f32)> = t.chunks_exact(2).map(|c| tv(c[0], c[1])).collect(); let mut out = Vec::new();
    let cut = |p: &[(f32, f32)], d: &dyn Fn((f32, f32)) -> f32| -> Vec<(f32, f32)> { let mut o = Vec::new(); for i in 0..p.len() { let (a, b) = (p[i], p[(i + 1) % p.len()]); let (x, y) = (d(a), d(b)); if x >= 0.0 { o.push(a); } if (x >= 0.0) != (y >= 0.0) { let k = x / (x - y); o.push((a.0 + (b.0 - a.0) * k, a.1 + (b.1 - a.1) * k)); } } o };
    let east = cut(&p, &|q| q.0 - END); let west = cut(&cut(&p, &|q| END - q.0), &|q| q.1 - FRONT);
    for r in [east, west] { for i in 1..r.len().max(2) - 1 { for q in [r[0], r[i], r[i + 1]] { let w = at(q.0, q.1, 0.0); out.push([w[0], w[1]]); } } }
    out
}
pub fn in_block(x: f32, y: f32) -> bool { let (t, v) = tv(x, y); t < END && v < FRONT }
/// upstairs' own places for the polish's pictures
pub fn shine() -> Vec<[f32; 3]> { [(-7.2, -9.5), (-7.2, -19.5), (0.5, -24.6), (8.5, -24.6), (16.0, -24.6), (4.5, -30.5), (-4.0, -30.5), (-12.5, -30.0), (-19.0, -26.5), (-27.0, -30.0)].iter().map(|q| at(q.0, q.1, UP + 1.7)).collect() }

#[cfg(test)]
mod tests {
    use super::*;
    fn mall() -> Mall {
        let c = |t: f32, v: f32| { let p = at(t, v, 0.0); [p[0], p[1]] };
        let ring: Vec<f32> = [(-60.0, -80.0), (-59.0, -80.0), (-59.0, -79.0)].iter().flat_map(|q| c(q.0, q.1)).collect();
        let mut m = Mall::new(vec![], vec![], vec![], &ring, &[-400., 0., -399., 0., -399., 1.], vec![], vec![], vec![], vec![], vec![]);
        let u: Vec<f32> = [(11.4, -26.8), (11.4, -33.6), (19.0, -33.6), (19.0, -26.8)].iter().flat_map(|q| c(q.0, q.1)).collect();
        m.unit(&u, vec![0, 0, 0, 2], 3, vec![], 0, 0, 1, 0, 0, 0, &[4, 0, 4, 0, 0, 1]); m.raise(); m.build(); m
    }
    fn go(m: &Mall, from: (f32, f32), z: f32, way: &[(f32, f32)]) -> (f32, f32, f32, u8) {
        let p = at(from.0, from.1, 0.0); let (mut x, mut y, mut z) = (p[0], p[1], z);
        for q in way { let g = at(q.0, q.1, 0.0); for _ in 0..4000 { let d = [g[0] - x, g[1] - y]; let l = d[0].hypot(d[1]); if l < 0.06 { break; } let k = 0.05f32.min(l) / l; let s = m.step(x, y, z, d[0] * k, d[1] * k, 0.3); x = s[0]; y = s[1]; z = s[2]; } }
        let (t, v) = tv(x, y); (t, v, z, m.part_at(x, y, z))
    }
    #[test]
    fn one_walks_up_the_stair_to_a_seat_and_not_through_it() {
        let m = mall(); let f = m.foot();
        let g = go(&m, (8.0, -14.8), f, &[(6.0, -14.8), (-6.0, -14.8)]); assert!((g.2 - UP).abs() < 0.01 && g.3 == 1, "{g:?}");
        let g = go(&m, (8.0, -14.8), f, &[(6.0, -14.8), (-7.0, -14.8), (-7.0, -24.0), (1.0, -24.6), (1.0, -30.0), (-10.0, -32.0), (-10.0, -40.0)]); assert!(g.3 == 6 && g.2 > UP + 0.3, "{g:?}");
        let g = go(&m, (-8.0, -14.8), m.floor(-5.0, 10.0), &[(2.0, -14.8)]); assert!(g.0 < HEAD - 0.2 && g.2 < 0.0, "under the gallery the stair is a wall: {g:?}");
        let g = go(&m, (-7.0, -20.0), UP, &[(0.0, -20.0)]); assert!(g.0 < HEAD && g.2 == UP, "the rail holds: {g:?}");
        let g = go(&m, (0.0, -10.0), f, &[(0.0, -20.0)]); assert!(g.1 > S1, "nor through its side: {g:?}");
    }
    #[test]
    fn a_hall_has_its_seats_on_its_steps() {
        let m = mall(); for k in 0..HALLS { let s = m.seats(k); assert!(s.len() / 16 > 160, "{}", s.len() / 16); for q in s.chunks_exact(16) { let (t, v) = tv(q[12], -q[14]); let l = upstairs(t, v).unwrap(); assert!(l.1 as usize == 4 + k && (l.0 - q[13]).abs() < 1e-3, "{k}: {t} {v} {l:?} {}", q[13]); } }
        eprintln!("seat {} triangles, {} a hall, parts {:?}", seat().idx.len() / 3, m.seats(0).len() / 16, m.upper.parts.iter().map(|p| p.idx.len() / 3).collect::<Vec<_>>());
    }
}
