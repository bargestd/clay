//! Plain shapes: rings and the skin over them, pipes, turned things, lids, balls; and a place with a way it faces (moved here from the mall's fit.rs, wares.rs and food.rs, 31 Dec 2026).
use super::{cross, sub, unit, Mesh, P};
use std::f32::consts::{PI, TAU};

/// a skin over rings of points (each the same count, going round anticlockwise seen from the end the rings start from), smooth
pub fn skin(m: &mut Mesh, rings: &[Vec<P>], col: [u8; 3], f: u8) {
    let n = rings[0].len();
    let at = |r: usize, i: usize| rings[r][i % n];
    let base = (m.pos.len() / 3) as u32;
    for r in 0..rings.len() { for i in 0..n {
        let u = sub(at(r, i + 1), at(r, i + n - 1));
        let v = sub(rings[(r + 1).min(rings.len() - 1)][i], rings[r.saturating_sub(1)][i]);
        m.vert(at(r, i), unit(cross(v, u)), col, f);
    } }
    for r in 0..rings.len() - 1 { for i in 0..n { let (a, b, c, d) = ((r * n + i) as u32, (r * n + (i + 1) % n) as u32, ((r + 1) * n + (i + 1) % n) as u32, ((r + 1) * n + i) as u32); m.idx.extend([a + base, c + base, b + base, a + base, d + base, c + base]); } }
}
pub fn ring(c: P, rx: f32, ry: f32, n: usize, wave: f32, turn: f32) -> Vec<P> { (0..n).map(|i| { let a = i as f32 / n as f32 * TAU; let k = 1.0 + wave * (a * 3.0 + turn).sin(); [c[0] + a.cos() * rx * k, c[1] + a.sin() * ry * k, c[2]] }).collect() }
pub fn cap(m: &mut Mesh, q: &[P], col: [u8; 3], f: u8) { for i in 1..q.len() - 1 { m.tri(q[0], q[i], q[i + 1], col, f); } }
pub fn lid(m: &mut Mesh, c: P, r: f32, n: usize, col: [u8; 3], f: u8) { cap(m, &ring(c, r, r, n, 0.0, 0.0), col, f); }
pub fn ball(m: &mut Mesh, c: P, r: P, n: usize, k: usize, col: [u8; 3], f: u8) { let q: Vec<Vec<P>> = (0..=k).map(|i| { let a = 0.06 + (PI - 0.12) * i as f32 / k as f32; ring([c[0], c[1], c[2] + a.cos() * r[2]], a.sin() * r[0], a.sin() * r[1], n, 0.0, 0.0) }).collect(); skin(m, &q, col, f); }
/// a round of soft corners: `p` 1 an ellipse, less squarer
pub fn soft(c: P, rx: f32, ry: f32, n: usize, p: f32) -> Vec<P> { (0..n).map(|i| { let a = (i as f32 + 0.5) / n as f32 * TAU; let g = |v: f32| v.signum() * v.abs().powf(p); [c[0] + g(a.cos()) * rx, c[1] + g(a.sin()) * ry, c[2]] }).collect() }
/// a pipe along a path
pub fn tube(m: &mut Mesh, path: &[P], r: &[f32], n: usize, col: [u8; 3], f: u8) {
    // (a point named twice has no way along it: its ring would close to nothing, with no side to face)
    let kept: Vec<usize> = (0..path.len()).filter(|&i| i == 0 || { let d = sub(path[i], path[i - 1]); d[0] * d[0] + d[1] * d[1] + d[2] * d[2] > 1e-10 }).collect();
    if kept.len() < 2 { return; }
    let (path, r): (Vec<P>, Vec<f32>) = kept.iter().map(|&i| (path[i], r[i.min(r.len() - 1)])).unzip();
    // (one way up for the whole of it, so it does not turn about itself half way)
    let run = unit(sub(path[path.len() - 1], path[0])); let up = if run[2].abs() > 0.6 { [0.0, 1.0, 0.0] } else { [0.0, 0.0, 1.0] };
    let rings: Vec<Vec<P>> = (0..path.len()).map(|i| {
        let t = unit(sub(path[i.saturating_sub(1)], path[(i + 1).min(path.len() - 1)]));
        let u = unit(cross(up, t)); let v = cross(t, u); let q = r[i.min(r.len() - 1)];
        (0..n).map(|j| { let a = j as f32 / n as f32 * TAU; let (s, c) = a.sin_cos(); [0, 1, 2].map(|k| path[i][k] + (u[k] * c + v[k] * s) * q) }).collect()
    }).collect();
    skin(m, &rings, col, f);
    let last = rings.len() - 1; cap(m, &rings[0], col, f); let mut e = rings[last].clone(); e.reverse(); cap(m, &e, col, f);
}
/// a turned thing: rings from the top down (height, radius), its colour
pub fn turned(m: &mut Mesh, c: P, prof: &[(f32, f32)], n: usize, col: [u8; 3], f: u8) { let r: Vec<Vec<P>> = prof.iter().map(|q| ring([c[0], c[1], c[2] + q.0], q.1, q.1, n, 0.0, 0.0)).collect(); skin(m, &r, col, f); }
/// a place in a shop and the way things there face: out from the wall
#[derive(Clone, Copy)]
pub struct Spot { pub o: P, pub d: [f32; 2] }
impl Default for Spot { fn default() -> Spot { Spot { o: [0.0; 3], d: [1.0, 0.0] } } }
impl Spot {
    pub fn at(&self, x: f32, y: f32, z: f32) -> P { [self.o[0] + self.d[0] * x - self.d[1] * y, self.o[1] + self.d[1] * x + self.d[0] * y, self.o[2] + z] }
    pub fn boxed(&self, m: &mut Mesh, x: f32, y: f32, z: f32, w: f32, dep: f32, h: f32, c: [u8; 3], f: u8) { m.block(self.at(x, y, z), self.d, w, dep, h, c, f); }
}
/// where words go: a corner, the way along, the way up, the way out
#[derive(Clone, Copy)]
pub struct Face { pub o: P, pub d: P, pub up: P, pub out: P }
impl Face { pub fn at(&self, x: f32, y: f32, z: f32) -> P { let k = |i: usize| self.o[i] + self.d[i] * x + self.up[i] * y + self.out[i] * z; [k(0), k(1), k(2)] } }
/// an outside model stood at `p` facing `way` on the map, `k` times its size, as a matrix
pub fn faces(p: P, way: [f32; 2], k: [f32; 3]) -> [f32; 16] { [way[1] * k[0], 0.0, way[0] * k[0], 0.0, 0.0, k[1], 0.0, 0.0, -way[0] * k[2], 0.0, way[1] * k[2], 0.0, p[0], p[2], -p[1], 1.0] }
