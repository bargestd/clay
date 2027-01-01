//! Where one can walk in a place of the terminal: what stands in the way, by squares of 4 m, and its floors, one over another, with their slopes and what carries one along (escalators, belts).
use crate::hall::Hall;
use wasm_bindgen::prelude::*;

/// a floor over an oblong: level, or rising with x (`along` 0) or y (1) from z0 to z1; `goes`: metres a second it carries what stands on it
#[derive(Clone, Copy)]
pub struct Floor { pub r: [f32; 4], pub z0: f32, pub z1: f32, pub along: u8, pub goes: [f32; 2] }
impl Floor { pub fn at(&self, x: f32, y: f32) -> Option<f32> { let r = self.r; if x < r[0] || x > r[2] || y < r[1] || y > r[3] { return None; } let t = if self.along == 0 { (x - r[0]) / (r[2] - r[0]) } else { (y - r[1]) / (r[3] - r[1]) }; Some(self.z0 + (self.z1 - self.z0) * t) } }
/// a floor on any plan that turns left and bends nowhere inwards, level or sloping any way (`g`: how much it rises each way)
#[derive(Clone)]
pub struct Ramp { pub p: Vec<[f32; 2]>, pub z: f32, pub g: [f32; 2] }
impl Ramp {
    /// `z`: how high it is at its first three corners
    pub fn new(p: &[[f32; 2]], z: &[f32]) -> Ramp { let (a, b) = ([p[1][0] - p[0][0], p[1][1] - p[0][1]], [p[2][0] - p[0][0], p[2][1] - p[0][1]]); let (u, v, d) = (z[1] - z[0], z[2] - z[0], a[0] * b[1] - a[1] * b[0]); Ramp { p: p.to_vec(), z: z[0], g: [(u * b[1] - v * a[1]) / d, (v * a[0] - u * b[0]) / d] } }
    pub fn at(&self, x: f32, y: f32) -> Option<f32> { let n = self.p.len(); for i in 0..n { let (a, b) = (self.p[i], self.p[(i + 1) % n]); let d = [b[0] - a[0], b[1] - a[1]]; if d[0] * (y - a[1]) - d[1] * (x - a[0]) < -0.01 * d[0].hypot(d[1]) { return None; } } Some(self.z + self.g[0] * (x - self.p[0][0]) + self.g[1] * (y - self.p[0][1])) }
}
/// `blocks`: x0, y0, x1, y1, from and to what height; `area`: as far as one may go
#[derive(Default)]
pub struct Walk { pub blocks: Vec<[f32; 6]>, pub floors: Vec<Floor>, /** floors on other plans, and walls that run any way (from, to, the floor's height at either end), each by the squares it is in */ pub ramps: Vec<Ramp>, pub sides: Vec<[f32; 6]>, pub turned: Vec<(Vec<u16>, Vec<u16>)>, pub area: [f32; 4], pub cells: Vec<Vec<u16>>, pub wide: usize, pub deep: usize, /** what bars the way now and may not later (a lift's doors), and the lifts' cabins: an oblong and how high its floor is */ pub live: Vec<[f32; 6]>, pub cars: Vec<([f32; 4], f32)> }
const CELL: f32 = 4.0;
impl Walk {
    pub fn sort(&mut self) {
        let a = self.area; self.wide = ((a[2] - a[0]) / CELL).ceil() as usize + 1; self.deep = ((a[3] - a[1]) / CELL).ceil() as usize + 1; self.cells = vec![vec![]; self.wide * self.deep];
        for i in 0..self.blocks.len() { let q = self.blocks[i]; let (x0, y0) = self.cell(q[0] - 0.6, q[1] - 0.6); let (x1, y1) = self.cell(q[2] + 0.6, q[3] + 0.6); for j in y0..=y1 { for k in x0..=x1 { self.cells[j * self.wide + k].push(i as u16); } } }
        self.turned = vec![Default::default(); self.cells.len()]; let over = |p: &[[f32; 2]]| { let f = |k: usize, lo: bool| p.iter().map(|q| q[k]).fold(if lo { f32::MAX } else { f32::MIN }, |a, b| if lo { a.min(b) } else { a.max(b) }); [f(0, true), f(1, true), f(0, false), f(1, false)] };
        let boxes: Vec<(bool, usize, [f32; 4])> = self.ramps.iter().enumerate().map(|(i, r)| (true, i, over(&r.p))).chain(self.sides.iter().enumerate().map(|(i, s)| (false, i, over(&[[s[0], s[1]], [s[2], s[3]]])))).collect();
        for (floor, i, q) in boxes { let (x0, y0) = self.cell(q[0] - 0.6, q[1] - 0.6); let (x1, y1) = self.cell(q[2] + 0.6, q[3] + 0.6); for j in y0..=y1 { for k in x0..=x1 { let t = &mut self.turned[j * self.wide + k]; if floor { t.0.push(i as u16); } else { t.1.push(i as u16); } } } }
    }
    fn cell(&self, x: f32, y: f32) -> (usize, usize) { ((((x - self.area[0]) / CELL).max(0.0) as usize).min(self.wide - 1), (((y - self.area[1]) / CELL).max(0.0) as usize).min(self.deep - 1)) }
    /// the floor under a body whose feet are at z: the highest it can step up to
    pub fn ground(&self, x: f32, y: f32, z: f32) -> (f32, [f32; 2]) { let mut o = (f32::MIN, [0.0; 2]); for f in &self.floors { if let Some(h) = f.at(x, y) { if h <= z + 0.5 && h > o.0 { o = (h, f.goes); } } } { let (i, j) = self.cell(x, y); for &k in &self.turned[j * self.wide + i].0 { if let Some(h) = self.ramps[k as usize].at(x, y) { if h <= z + 0.5 && h > o.0 { o = (h, [0.0; 2]); } } } } for (r, h) in &self.cars { if x > r[0] && x < r[2] && y > r[1] && y < r[3] && *h <= z + 0.5 && *h > o.0 { o = (*h, [0.0; 2]); } } if o.0 == f32::MIN { (z, [0.0; 2]) } else { o } }
    /// what a straight look from a to b meets first, as a share of the way (1: nothing)
    pub fn sees(&self, a: [f32; 3], b: [f32; 3]) -> bool { let n = 40; !(1..n).any(|i| { let t = i as f32 / n as f32; let p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; let (i, j) = self.cell(p[0], p[1]); self.cells[j * self.wide + i].iter().any(|&k| { let q = self.blocks[k as usize]; p[0] > q[0] && p[0] < q[2] && p[1] > q[1] && p[1] < q[3] && p[2] > q[4] && p[2] < q[5] }) }) }
}
#[wasm_bindgen]
impl Hall {
    /// a step of a body `r` wide from a place, its feet at z: where it ends (x, y, z), slid along what it meets
    pub fn step(&self, x: f32, y: f32, z: f32, dx: f32, dy: f32, r: f32) -> Vec<f32> {
        let (w, mut p, n) = (&self.walk, [x, y, z], ((dx.hypot(dy) / 0.15).ceil() as i32).clamp(1, 20)); let a = w.area;
        for _ in 0..n { let was = p; p[0] = (p[0] + dx / n as f32).clamp(a[0] + r, a[2] - r); p[1] = (p[1] + dy / n as f32).clamp(a[1] + r, a[3] - r); let (i, j) = w.cell(p[0], p[1]);
            for q in w.cells[j * w.wide + i].iter().map(|&b| w.blocks[b as usize]).chain(w.live.iter().copied()) { if q[4] > p[2] + 1.75 || q[5] < p[2] + 0.4 { continue; } let (cx, cy) = (p[0].clamp(q[0], q[2]), p[1].clamp(q[1], q[3])); let (ex, ey) = (p[0] - cx, p[1] - cy); let e = ex.hypot(ey);
                if e >= r { continue; } if e > 1e-4 { p[0] = cx + ex / e * r; p[1] = cy + ey / e * r; } else { let o = [p[0] - q[0], q[2] - p[0], p[1] - q[1], q[3] - p[1]]; let k = (0..4).min_by(|a, b| o[*a].total_cmp(&o[*b])).unwrap(); match k { 0 => p[0] = q[0] - r, 1 => p[0] = q[2] + r, 2 => p[1] = q[1] - r, _ => p[1] = q[3] + r } } }
            for s in w.turned[j * w.wide + i].1.iter().map(|&k| w.sides[k as usize]) { let d = [s[2] - s[0], s[3] - s[1]]; let t = (((p[0] - s[0]) * d[0] + (p[1] - s[1]) * d[1]) / (d[0] * d[0] + d[1] * d[1])).clamp(0.0, 1.0); let foot = s[4] + (s[5] - s[4]) * t; if p[2] < foot - 0.6 || p[2] > foot + 2.3 { continue; } let (ex, ey) = (p[0] - s[0] - d[0] * t, p[1] - s[1] - d[1] * t); let e = ex.hypot(ey); if e < r && e > 1e-4 { p[0] += ex / e * (r - e); p[1] += ey / e * (r - e); } }
            // (one thing must not push a body into another: it stays where it was)
            if w.cells[j * w.wide + i].iter().any(|&b| { let q = w.blocks[b as usize]; q[4] <= p[2] + 1.75 && q[5] >= p[2] + 0.4 && p[0] > q[0] && p[0] < q[2] && p[1] > q[1] && p[1] < q[3] }) { p = was; continue; }
            p[2] = w.ground(p[0], p[1], p[2]).0; }
        p.to_vec()
    }
    /// how high the floor under a place is, a slope's own foot aside (the mirror's plane)
    pub fn floor_at(&self, x: f32, y: f32, z: f32) -> f32 { let g = self.walk.ground(x, y, z).0; if (g - z).abs() < 0.6 { g } else { z } }
    /// what carries one who stands there: metres a second across and along
    pub fn carried(&self, x: f32, y: f32, z: f32) -> Vec<f32> { let g = self.walk.ground(x, y, z); if (g.0 - z).abs() < 0.3 { g.1.to_vec() } else { vec![0.0, 0.0] } }
}
