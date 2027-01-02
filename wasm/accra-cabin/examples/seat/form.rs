//! The seats in full detail, before the remesher (Kobina, 31 Dec 2026: "I want our seats to look good up-close at before we remesh to save on tris further, while keeping
//! shape"). Built only for tools/npc/seats.mjs (examples/seats.rs), which brings each piece down a step at a time through his remesher and keeps the levels in seats.bin;
//! kit.rs places those. Only what shows in an outline is form here: the bolsters, the lumbar, the domed top, the rolled front edge, the rounded corners. Seams and piping are
//! the pictures' (their normal map).
//!
//! A piece is made at a size of its own (W across, T tall, the cushion `long`) and stretched to the seat it is for. Each corner knows where it is on every
//! picture the piece has (its own and, a little past their edges, the others'), so that a face of a level may lie across a border.
use accra_cabin::design::{Design, Seat};
use accra_cabin::kit::table;
use accra_cabin::mesh::*;
use std::collections::HashMap;

pub const W: f32 = 0.50;
pub const T: f32 = 0.60;
/// a closed piece: each corner's place on each of its `charts` pictures, each face's picture (`SHUT`: only there to close it, left out of the levels)
#[derive(Default)]
pub struct Piece { pub p: Vec<V>, pub charts: Vec<u8>, pub uv: Vec<Vec<Uv>>, pub idx: Vec<u32>, pub face: Vec<u8>, /** a point well inside it */ pub middle: Option<V>, at: HashMap<[i32; 3], u32> }
pub const SHUT: u8 = 255;
impl Piece {
    fn new(charts: &[u8]) -> Piece { Piece { charts: charts.to_vec(), ..Default::default() } }
    fn grid(&mut self, chart: u8, nu: usize, nv: usize, f: &dyn Fn(usize, usize) -> (V, Vec<Uv>)) {
        let mut ids = vec![0u32; nu * nv];
        for j in 0..nv { for i in 0..nu { let (p, uv) = f(i, j); let key = p.map(|x| (x * 1e4).round() as i32); let next = self.p.len() as u32; let id = *self.at.entry(key).or_insert(next); if id == next { self.p.push(p); self.uv.push(uv.iter().map(|q| [q[0].clamp(0.0, 1.0), q[1].clamp(0.0, 1.0)]).collect()); } ids[j * nu + i] = id; } }
        let from = self.idx.len();
        for j in 0..nv - 1 { for i in 0..nu - 1 { let a = j * nu + i; let q = [ids[a], ids[a + 1], ids[a + nu + 1], ids[a + nu]]; for t in [[q[0], q[1], q[2]], [q[0], q[2], q[3]]] { if t[0] == t[1] || t[1] == t[2] || t[2] == t[0] { continue; } self.idx.extend(t); self.face.push(chart); } } }
        // (it faces away from the piece's middle, whichever way it was laid)
        let mut s = 0.0; for t in self.idx[from..].chunks_exact(3) { let q = [self.p[t[0] as usize], self.p[t[1] as usize], self.p[t[2] as usize]]; s += dot(cross(sub(q[1], q[0]), sub(q[2], q[0])), sub(q[0], self.middle.unwrap())); }
        if s < 0.0 { for t in self.idx[from..].chunks_exact_mut(3) { t.swap(1, 2); } } }
    /// each corner's direction, over all it belongs to but what only closes it
    pub fn round(&self) -> Vec<V> {
        let mut n = vec![[0.0f32; 3]; self.p.len()];
        for (t, &f) in self.idx.chunks_exact(3).zip(&self.face) { if f == SHUT { continue; } let q = [self.p[t[0] as usize], self.p[t[1] as usize], self.p[t[2] as usize]]; let c = unit(cross(sub(q[1], q[0]), sub(q[2], q[0])));
            for k in 0..3 { let (a, b) = (unit(sub(q[(k + 1) % 3], q[k])), unit(sub(q[(k + 2) % 3], q[k]))); let w = dot(a, b).clamp(-1.0, 1.0).acos(); n[t[k] as usize] = mad(n[t[k] as usize], c, w); } }
        n.into_iter().map(unit).collect()
    }
}
/// a drawn outline with its corners taken off
fn soft(l: &[(f32, f32)], x: f32) -> f32 { let r = 0.05; (-4..=4).map(|k| table(l, (x + r * k as f32 / 4.0).clamp(0.0, 1.0))).sum::<f32>() / 9.0 }
/// a square's edge rounded over: 1 inside, 0 at 1
fn over(a: f32, p: f32) -> f32 { (1.0 - a.abs().min(1.0).powf(p)).max(0.0).powf(1.0 / p) }
fn bell(x: f32, at: f32, r: f32) -> f32 { let q = ((x - at) / r).abs().min(1.0); 0.5 + 0.5 * (std::f32::consts::PI * q).cos() }
fn quarter(t: f32) -> f32 { (t * std::f32::consts::FRAC_PI_2).sin() }
/// steps with one more a millimetre in from each end: beside a border between two pictures, where tools/npc/seats.mjs raises it for the remesher to keep
fn beside(mut l: Vec<f32>, by: f32) -> Vec<f32> { let n = l.len(); let (a, b) = (l[0], l[n - 1]); l.insert(n - 1, b - by * (b - a).signum()); l.insert(1, a + by * (b - a).signum()); l }

/// The back: x ahead, y up it, z across, from its foot; `k`: how fine
pub fn back(d: &Seat, k: usize) -> Piece {
    let mut m = Piece::new(&[0, 1, 2]); m.middle = Some([0.0, 0.45 * T, 0.0]); let half = 0.5 * W; const Z: f32 = 0.88; const TOP: f32 = 0.85;
    let crest = 0.5 * (d.seam_in + 1.0) + 0.05;
    let dome = |v: f32| over((v - TOP).max(0.0) / (1.0 - TOP), 2.3);
    let front = |a: f32, v: f32| 0.074 + 0.014 * bell(v, 0.33, 0.33) - 0.006 * smooth(0.55, 0.95, v)
        - 0.012 * (1.0 - (a / d.seam_in).min(1.0).powi(2)) * (1.0 - smooth(0.6, 0.95, v)) + d.puff * bell(a, crest, 0.34).powf(0.8) * smooth(-0.15, 0.2, v) * (1.0 - smooth(0.42, 0.86, v));
    let rear = |a: f32, v: f32| -(0.086 - 0.034 * v) - 0.008 * (1.0 - a * a) * bell(v, 0.45, 0.5);
    let mid = |v: f32| mix(front(1.0, v), rear(1.0, v), 0.5);
    let wide = |v: f32| soft(&d.front, 1.0 - v);
    let at = |z: f32, v: f32, back: bool| -> V { let a = z.abs(); let e = mid(v); let f = if back { rear(a, v) } else { front(a, v) }; [e + (f - e) * over(a, if back { 4.6 } else { 3.6 }) * dome(v), v * T, z * wide(v) * half] };
    let nv = 7 * k; let vs: Vec<f32> = (0..=nv).map(|j| { let t = j as f32 / nv as f32; if t < 0.62 { t / 0.62 * TOP } else { TOP + (1.0 - TOP) * quarter((t - 0.62) / 0.38) } }).collect(); let vs = { let mut v = vs; let n = v.len(); v.insert(n - 1, 1.0 - 5e-6); v };
    // how far round its section a place is, from the front's border (0) to the back's (1)
    let ring = |t: f32| -> (f32, bool) { if t < 0.5 { (Z + (1.0 - Z) * quarter(2.0 * t), false) } else { (Z + (1.0 - Z) * quarter(2.0 - 2.0 * t), true) } };
    let (steps, all): (Vec<f32>, f32) = { let l: Vec<V> = (0..=64).map(|i| { let (z, b) = ring(i as f32 / 64.0); at(z, 0.5, b) }).collect(); let mut t = vec![0.0f32]; for w in l.windows(2) { let e = sub(w[1], w[0]); t.push(t[t.len() - 1] + dot(e, e).sqrt()); } let e = t[t.len() - 1]; (t.iter().map(|x| x / e).collect(), e) };
    let round = |z: f32, b: bool| -> f32 { let a = z.abs(); if a <= Z { let o = (Z - a) * 0.95 * half / all; return if b { 1.0 + o } else { -o }; } let q = ((a - Z) / (1.0 - Z)).clamp(0.0, 1.0).asin() / std::f32::consts::PI; let t = if b { 1.0 - q } else { q } * 64.0; let i = (t as usize).min(63); mix(steps[i], steps[i + 1], t - i as f32) };
    let uv = |z: f32, v: f32, b: bool| -> Vec<Uv> { let a = z.abs(); let s = if z < 0.0 { -1.0 } else { 1.0 };
        // (past its own edge a picture goes on over the top, or on round the side)
        let on = |own: bool| if own || v > 0.8 { a } else { 2.0 - a };
        let seen = |a: f32| { let a = a / Z; let (w, e) = (soft(&d.front, 1.0 - v), soft(&d.seen, 1.0 - v)); a * w + (e - w).min(0.0) * ((a - d.seam_in / Z) / (1.0 - d.seam_in / Z)).max(0.0) };
        let r = round(z, b); let down = 1.0 - v;
        vec![[0.5 - 0.5 * s * seen(on(!b)), d.lead + (1.0 - d.lead) * down], [0.5 + 0.5 * s * on(b) / Z * 0.965 * soft(&d.rear, down), down], [0.06 + 0.86 * r, down - d.turn * smooth(0.45, 1.0, r) * (1.0 - smooth(0.55, 0.8, down)) * smooth(0.0, 0.2, down)]] };
    let nz = 8 * k; let zs: Vec<f32> = (0..=nz).map(|i| Z * (2.0 * i as f32 / nz as f32 - 1.0)).collect(); let zs = beside(zs, 0.004); let rs = beside((0..=4 * k).map(|i| i as f32 / (4 * k) as f32).collect(), 0.0106); let nr = rs.len() - 1;
    for (c, b) in [(0u8, false), (1, true)] { m.grid(c, zs.len(), vs.len(), &|i, j| (at(zs[i], vs[j], b), uv(zs[i], vs[j], b))); }
    for s in [-1.0f32, 1.0] { m.grid(2, nr + 1, vs.len(), &|i, j| { let (z, b) = ring(rs[i]); (at(s * z, vs[j], b), uv(s * z, vs[j], b)) }); }
    let around: Vec<f32> = (0..=nr / 2).rev().map(|i| -ring(rs[i]).0).chain(zs[1..zs.len() - 1].iter().copied()).chain((0..=nr / 2).map(|i| ring(rs[i]).0)).collect();
    m.grid(SHUT, around.len(), 2, &|i, j| (at(around[i], 0.0, j == 1), uv(around[i], 0.0, j == 1)));
    m
}

/// The cushion: x ahead from the hip, y up from its top, z across
pub fn pad(d: &Seat, k: usize) -> Piece {
    let mut m = Piece::new(&[3, 4]); m.middle = Some([0.12, -0.07, 0.0]); let half = 0.5 * W; const DEEP: f32 = 0.125; const R: f32 = 0.05; const Z: f32 = 0.86; const FACE: f32 = 0.745;
    let long = d.long + 0.01; const REAR: f32 = -0.17; const EIGHTH: f32 = std::f32::consts::FRAC_PI_4;
    // along it: flat, rolled over its front edge, down its face
    let run = |s: f32| -> (f32, f32) { let turn = |a: f32| (long - R + R * a.sin(), -R * (1.0 - a.cos())); let arc = R * EIGHTH; if s < FACE { let flat = long - R - REAR; let q = s / FACE * (flat + arc); if q < flat { (REAR + q, 0.0) } else { turn((q - flat) / R) } }
        else { let q = (s - FACE) / (1.0 - FACE) * (arc + DEEP - R); if q < arc { turn(EIGHTH + q / R) } else { let y = q - arc; (long - 0.10 * y, -R - y) } } };
    let top = |a: f32, s: f32| { let f = (s / FACE).min(1.0); let on = 1.0 - smooth(0.80, 1.06, s / FACE); 0.022 * smooth(0.35, 0.95, f) - 0.010 * bell(f, 0.25, 0.4) - 0.008 * (1.0 - (a / 0.6).min(1.0).powi(2)) * on + d.puff * 0.72 * bell(a, 0.80, 0.34) * on * smooth(-0.3, 0.25, f) };
    let at = |z: f32, s: f32, down: f32| -> V { let a = z.abs(); let (x, y) = run(s); let y0 = y + top(a, s) * (1.0 - smooth(FACE, 1.0, s)); let y1 = (y0 - 0.034 * (1.0 - over(((a - 0.72) / 0.28).max(0.0), 2.2)) * (1.0 - smooth(0.9, 1.0, s))).max(-DEEP);
        // (its front corners turned off in plan)
        let turn = 0.05 * (1.0 - over(((a - 0.55) / 0.45).max(0.0), 2.2)) * smooth(0.3, 1.0, s);
        [x - turn, mix(y1, -DEEP, down), z * half * (0.985 - 0.02 * down * down + 0.022 * (std::f32::consts::PI * down.min(1.0)).sin())] };
    let ns = 7 * k; let ss: Vec<f32> = (0..=ns).map(|j| { let t = j as f32 / ns as f32; if t < 0.45 { t / 0.45 * 0.62 } else { 0.62 + 0.38 * (t - 0.45) / 0.55 } }).collect();
    let nz = 8 * k; let zs: Vec<f32> = (0..=nz).map(|i| Z * (2.0 * i as f32 / nz as f32 - 1.0)).collect();
    let zs = beside(zs, 0.004);
    let uv = |z: f32, s: f32, t: f32| -> Vec<Uv> { let a = z.abs(); vec![[0.5 + 0.47 * z.signum() * (a / Z + if a > 0.999 { t } else { 0.0 }), s], [0.02 + 0.96 * s, 0.03 + 0.94 * t]] };
    m.grid(3, zs.len(), ss.len(), &|i, j| (at(zs[i], ss[j], 0.0), uv(zs[i], ss[j], -(Z - zs[i].abs()))));
    let ts: Vec<f32> = { let mut l: Vec<f32> = (0..=3 * k).map(|j| j as f32 / (3 * k) as f32).collect(); l.insert(1, 0.0074); l }; let nd = ts.len() - 1; let side = |t: f32| if t < 0.4 { (Z + (1.0 - Z) * quarter(t / 0.4), 0.0) } else { (1.0, (t - 0.4) / 0.6) };
    for s in [-1.0f32, 1.0] { m.grid(4, ss.len(), nd + 1, &|i, j| { let t = ts[j]; let (z, down) = side(t); (at(s * z, ss[i], down), uv(s * z, ss[i], t)) }); }
    // (under it, and behind)
    m.grid(SHUT, ss.len(), 2, &|i, j| { let z = if j == 0 { -1.0 } else { 1.0 }; (at(z, ss[i], 1.0), uv(z, ss[i], 1.0)) });
    let rim: Vec<(f32, f32)> = (0..=nd).rev().map(|j| { let (z, d) = side(ts[j]); (-z, d) }).chain(zs[1..zs.len() - 1].iter().map(|&z| (z, 0.0))).chain((0..=nd).map(|j| side(ts[j]))).collect(); let c = [REAR, -0.09, 0.0];
    m.grid(SHUT, rim.len(), 2, &|i, j| if j == 0 { (at(rim[i].0, 0.0, rim[i].1), uv(rim[i].0, 0.0, 0.0)) } else { (c, uv(0.0, 0.0, 0.0)) });
    m.grid(SHUT, 2, 2, &|i, j| if j == 0 { (at(if i == 0 { -1.0 } else { 1.0 }, 0.0, 1.0), uv(1.0, 0.0, 1.0)) } else { (c, uv(0.0, 0.0, 0.0)) });
    m
}

/// The head rest: y up from its foot, a cushion with its corners and its edges round, a little fuller ahead; `size` across, up, deep
pub fn head(size: [f32; 3], k: usize) -> Piece {
    let [w, t, dep] = size; let mut m = Piece::new(&[5, 6]); m.middle = Some([0.05 * t, 0.5 * t, 0.0]);
    let n = 7 * k + 2; let turn = |i: usize| match i { 1 => -1.0 + 8e-6, i if i == n - 1 => 1.0 - 8e-6, i => -((i.saturating_sub(1).min(n - 2) as f32 / (n - 2) as f32) * std::f32::consts::PI).cos() };
    let wide = |b: f32| ((1.0 - 0.10 * (0.5 + 0.5 * b)) * over(b, if b > 0.0 { 3.0 } else { 4.2 })).max(0.35);
    let p = |a: f32, b: f32, f: bool| -> V { let e = over(a, 2.7) * over(b, 2.9) * dep; [0.10 * t * (0.5 + 0.5 * b) + if f { 0.56 * e } else { -0.44 * e }, (0.5 + 0.5 * b) * t, a * wide(b) * w * 0.5] };
    let long = |f: bool, across: bool| -> Vec<f32> { let mut q = vec![0.0f32]; for i in 1..=64 { let c = |i: usize| { let x = -1.0 + i as f32 / 32.0; if across { p(x, 0.0, f) } else { p(0.0, x, f) } }; let e = sub(c(i), c(i - 1)); q.push(q[q.len() - 1] + dot(e, e).sqrt()); } let e = q[64]; q.iter().map(|x| x / e).collect() };
    let runs = [long(true, true), long(true, false), long(false, true), long(false, false)]; let run = |r: &[f32], x: f32| -> f32 { let c = x.clamp(-1.0, 1.0); let t = (c + 1.0) * 32.0; let i = (t as usize).min(63); mix(r[i], r[i + 1], t - i as f32) + 0.4 * (x - c) };
    // (the two halves' pictures lie side by side; the other half's goes on over the nearest edge)
    let uv = |a: f32, b: f32, f: bool| -> Vec<Uv> { [true, false].iter().map(|&g| { let (mut x, mut y) = (a, b); if g != f { if a.abs() >= b.abs() { x = a.signum() * (2.0 - a.abs()); } else { y = b.signum() * (2.0 - b.abs()); } }
        let h = if g { 0 } else { 2 }; let s = if g { -1.0 } else { 1.0 }; [(0.5 + 0.90 * s * (run(&runs[h], x) - 0.5) * wide(b.clamp(-0.8, 0.8))).clamp(0.02, 0.98) * 0.5 + if g { 0.0 } else { 0.5 }, 0.96 - 0.92 * run(&runs[h + 1], y)] }).collect() };
    for (c, f) in [(5u8, true), (6, false)] { m.grid(c, n + 1, n + 1, &|i, j| (p(turn(i), turn(j), f), uv(turn(i), turn(j), f))); }
    m
}

/// the three pieces of a design's seat
pub fn pieces(d: &Design, k: usize) -> [Piece; 3] { [back(&d.seat, k), pad(&d.seat, k), head(d.seat.head, k)] }
