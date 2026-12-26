//! The level crossings (src/rail/crossings.ts, which says what each thing is and why; Rust since 20 Dec 2026, bit for bit:
//! tools/terrain/roadeditcheck.mjs): the track's line across each, the table's shape, its height over the road at a point and
//! how far the track comes down to it. Held once a worker, in the module that holds the ground there: the roads' kernels
//! (wasm/accra-gen) ask it where it lies, the others through the page's side.
use crate::js::{hi, hyp, jround, lo, or1};
use std::cell::RefCell;
use std::rc::Rc;
use wasm_bindgen::prelude::*;

// crossings.ts XING, RAIL_TOP
pub const RAIL_TOP: f64 = 0.51;
const TOP: f64 = RAIL_TOP - 0.006;
pub const HEAD_UP: f64 = 0.003;
const FLUSH: f64 = 0.012;
const SLOPE: f64 = 0.1;
const OUT: f64 = 0.6;
pub const FW: f64 = 0.065;
pub const FD: f64 = 0.045;
pub const CHECK: f64 = 0.05;
pub const TROUGH: f64 = 0.22;
pub const TROUGH_DEPTH: f64 = 0.04;
pub const SINK: f64 = 0.012;
const EASE: f64 = 20.0;
const DROP_W: f64 = 3.0;
const SIN_MIN: f64 = 0.3;
const CELL: f64 = 32.0;

pub fn head_width(gauge: f64) -> f64 { if gauge >= 1400.0 { 0.072 } else { 0.0635 } }

/// one crossing (crossings.ts has what each measure is)
pub struct Cross {
    /// its line's points, `step` m apart
    pub p: Vec<[f64; 2]>,
    pub step: f64,
    pub a: f64,
    pub b: f64,
    pub k: f64,
    pub g: f64,
    pub t: f64,
    pub d: f64,
    pub top: f64,
    pub drop: f64,
    pub tx: f64,
    pub ty: f64,
    pub cx: f64,
    pub cy: f64,
    pub gauge: f64,
    pub fin: u8,
    pub bb: [f64; 4],
    half: f64,
    warn: f32,
}

impl Cross {
    /// the line's direction `s` m along
    pub fn dir(&self, s: f64) -> [f64; 2] {
        let j = hi(0.0, lo(self.p.len() as f64 - 2.0, (s / self.step).floor())) as usize;
        let (dx, dy) = (self.p[j + 1][0] - self.p[j][0], self.p[j + 1][1] - self.p[j][1]);
        let l = or1(hyp(dx, dy));
        [dx / l, dy / l]
    }
    /// the point `s` m along the line and `d` m to the left of it
    pub fn point(&self, s: f64, d: f64) -> [f64; 2] {
        let m = self.p.len();
        let f = hi(0.0, lo(m as f64 - 1.000001, s / self.step));
        let j = (f.floor() as usize).min(m - 2);
        let t = f - j as f64;
        let ([ax, ay], [bx, by]) = (self.p[j], self.p[j + 1]);
        let (a, b) = (self.p[j.saturating_sub(1)], self.p[(m - 1).min(j + 2)]);
        let (mut ux, mut uy, mut vx, mut vy) = (bx - a[0], by - a[1], b[0] - ax, b[1] - ay);
        let (ul, vl) = (or1(hyp(ux, uy)), or1(hyp(vx, vy)));
        ux /= ul;
        uy /= ul;
        vx /= vl;
        vy /= vl;
        let (mut nx, mut ny) = (-(uy + (vy - uy) * t), ux + (vx - ux) * t);
        let nl = or1(hyp(nx, ny));
        nx /= nl;
        ny /= nl;
        [ax + (bx - ax) * t + nx * d, ay + (by - ay) * t + ny * d]
    }
    /// a map point's place by it: metres along its line, and to the left of it
    pub fn frame(&self, x: f64, y: f64) -> [f64; 2] {
        let last = self.p.len() as i64 - 2;
        let g = (self.a + self.b) / 2.0 + (x - self.cx) * self.tx + (y - self.cy) * self.ty;
        let j0 = hi(0.0, lo(last as f64, (g / self.step).floor())) as i64;
        let (mut best, mut out) = (f64::INFINITY, [0.0, 0.0]);
        for j in (j0 - 2).max(0)..=(j0 + 2).min(last) {
            let ([ax, ay], [bx, by]) = (self.p[j as usize], self.p[j as usize + 1]);
            let (ex, ey) = (bx - ax, by - ay);
            let l2 = or1(ex * ex + ey * ey);
            let l = l2.sqrt();
            let tt = ((x - ax) * ex + (y - ay) * ey) / l2;
            let tc = hi(0.0, lo(1.0, tt));
            let (px, py) = (ax + ex * tc - x, ay + ey * tc - y);
            let d2 = px * px + py * py;
            if d2 < best { best = d2; out = [(j as f64 + tt) * self.step, (ex * (y - ay) - ey * (x - ax)) / l]; }
        }
        out
    }
    /// the table's height over the road `e` m from the track's middle
    pub fn lift_across(&self, e: f64) -> f64 { if e <= self.t { self.top } else if e < self.d { self.top * (self.d - e) / (self.d - self.t) } else { 0.0 } }
    /// the strip of track where the raised sidewalks stop: from, to along the line, half its width
    pub fn strip(&self) -> [f64; 3] {
        let w = self.d + 0.48;
        let sk = self.k.abs() * w + 3.0;
        [hi(0.0, self.a - sk), lo((self.p.len() as f64 - 1.0) * self.step, self.b + sk), w]
    }
    fn holds(&self, x: f64, y: f64) -> bool { !(x < self.bb[0] || y < self.bb[1] || x > self.bb[2] || y > self.bb[3]) }
    /// whether its box meets this one
    pub fn meets(&self, b: &[f64; 4]) -> bool { self.bb[0] <= b[2] && self.bb[2] >= b[0] && self.bb[1] <= b[3] && self.bb[3] >= b[1] }
    /// whether its middle is in the box (its far sides left out)
    pub fn within(&self, b: &[f64; 4]) -> bool { self.cx >= b[0] && self.cx < b[2] && self.cy >= b[1] && self.cy < b[3] }
}

/// every crossing, found by the 32 m square a point is in
pub struct Field {
    pub x: Vec<Cross>,
    /// the squares that hold any, in order: each with the crossings in it
    key: Vec<u32>,
    start: Vec<u32>,
    list: Vec<u32>,
    /// each sunk crossing's ground (wasm/accra-gen/src/roads/xing.rs `plane`), once made
    pub plane: RefCell<Vec<Option<[f64; 2]>>>,
}
fn cell(v: f64) -> i64 { (v / CELL).floor() as i64 }
fn key(i: i64, j: i64) -> u32 { ((i + 32768) * 65536 + (j + 32768)) as u32 }

impl Field {
    /// each: how many points, the first (m), the gauge (mm), the spacing, the road's extent (a, b), its direction (2), the
    /// finish, whether it is sunk, then the steps from point to point (cm: x, y each)
    fn new(f: &[f64], n: usize) -> Field {
        let mut s = Field { x: Vec::with_capacity(n), key: Vec::new(), start: vec![0], list: Vec::new(), plane: RefCell::new(vec![None; n]) };
        let mut at: Vec<(u32, u32)> = Vec::new();
        let mut q = 0;
        for i in 0..n {
            let h = &f[q..q + 11];
            let (m, gauge, a, b, rx, ry) = (h[0] as usize, h[3], h[5], h[6], h[7], h[8]);
            q += 11;
            let (mut xd, mut yd) = (jround(h[1] * 100.0), jround(h[2] * 100.0));
            let (mut x0, mut y0, mut x1, mut y1) = (f64::INFINITY, f64::INFINITY, f64::NEG_INFINITY, f64::NEG_INFINITY);
            let mut p = Vec::with_capacity(m);
            for j in 0..m {
                if j > 0 { xd += f[q]; yd += f[q + 1]; q += 2; }
                let (px, py) = (xd / 100.0, yd / 100.0);
                p.push([px, py]);
                x0 = lo(x0, px);
                x1 = hi(x1, px);
                y0 = lo(y0, py);
                y1 = hi(y1, py);
            }
            let sunk = h[10] == 1.0;
            let (g, top) = (gauge / 2000.0, if sunk { FLUSH } else { TOP });
            let t = g + head_width(gauge) + OUT;
            let mut c = Cross { p, step: h[4], a, b, k: 0.0, g, t, d: t + top / SLOPE, top, drop: if sunk { TOP - FLUSH } else { 0.0 }, tx: 0.0, ty: 0.0, cx: 0.0, cy: 0.0, gauge, fin: h[9] as u8, bb: [0.0; 4],
                half: (b - a).abs() / 2.0, warn: (45.0 + 15.0 * ((((i as u32 + 1).wrapping_mul(0x9E37_79B1) >> 8) & 0xffff) as f64 / 65535.0)) as f32 };
            [c.cx, c.cy] = c.point((a + b) / 2.0, 0.0);
            [c.tx, c.ty] = c.dir((a + b) / 2.0);
            let rt = rx * c.tx + ry * c.ty;
            let mut rn = -rx * c.ty + ry * c.tx;
            if rn.abs() < SIN_MIN { rn = if rn < 0.0 { -SIN_MIN } else { SIN_MIN }; }
            c.k = rt / rn;
            let d = hi(c.d, if c.drop > 0.0 { DROP_W } else { 0.0 }) + 0.5;
            c.bb = [x0 - d, y0 - d, x1 + d, y1 + d];
            for ci in cell(x0 - d)..=cell(x1 + d) { for cj in cell(y0 - d)..=cell(y1 + d) { at.push((key(ci, cj), i as u32)); } }
            s.x.push(c);
        }
        crate::small::sort(&mut at, |a, b| a.0 < b.0);
        for (k, i) in at {
            if s.key.last() != Some(&k) { s.key.push(k); s.start.push(s.list.len() as u32); }
            s.list.push(i);
            *s.start.last_mut().unwrap() = s.list.len() as u32;
        }
        s
    }
    /// the crossings whose box is near a point
    #[inline]
    fn at(&self, x: f64, y: f64) -> &[u32] {
        match self.key.binary_search(&key(cell(x), cell(y))) {
            Ok(k) => &self.list[self.start[k] as usize..self.start[k + 1] as usize],
            Err(_) => &[],
        }
    }
    /// how far the track comes down at (x, y) to the sunk crossings near it
    pub fn drop_at(&self, x: f64, y: f64) -> f64 {
        let mut h = 0.0;
        for &i in self.at(x, y) {
            let c = &self.x[i as usize];
            if c.drop <= h || !c.holds(x, y) { continue; }
            let [s, d] = c.frame(x, y);
            if d.abs() > DROP_W { continue; }
            let sk = c.k.abs() * c.t;
            let out = hi(hi(0.0, c.a - sk - s), s - c.b - sk);
            if out >= EASE { continue; }
            let t = out / EASE;
            h = hi(h, c.drop * (1.0 - t * t * (3.0 - 2.0 * t)));
        }
        h
    }
    /// the highest table's height over the road at (x, y)
    pub fn lift_at(&self, x: f64, y: f64) -> f64 {
        let mut h = 0.0;
        for &i in self.at(x, y) {
            let c = &self.x[i as usize];
            if !c.holds(x, y) { continue; }
            let [s, d] = c.frame(x, y);
            let e = d.abs();
            if e >= c.d { continue; }
            let sh = c.k * d;
            if s < c.a + sh || s > c.b + sh { continue; }
            h = hi(h, c.lift_across(e));
        }
        h
    }
    /// a ballast line's end: the crossing whose table it stops at or short of, from and to along its line, and 1 ahead of
    /// the end, -1 behind it (crossings.ts reachTable)
    pub fn reach_table(&self, x: f64, y: f64, ux: f64, uy: f64, w: f64) -> Option<(usize, [f64; 3])> {
        for &i in self.at(x, y) {
            let c = &self.x[i as usize];
            if !c.holds(x, y) { continue; }
            let [s, d] = c.frame(x, y);
            if d.abs() > c.g + 0.5 { continue; }
            let sk = 0.5 * c.k.abs() * w + 0.03;
            let q = c.dir(s);
            let toward = ux * q[0] + uy * q[1] > 0.0;
            let to = if toward { c.a - sk } else { c.b + sk };
            let gap = if toward { to - s } else { s - to };
            if !(-3.0..=15.0).contains(&gap) || gap.abs() < 0.01 { continue; }
            return Some((i as usize, [s, to, if gap > 0.0 { 1.0 } else { -1.0 }]));
        }
        None
    }
    pub fn on_track(&self, x: f64, y: f64, pad: f64) -> bool {
        self.at(x, y).iter().any(|&i| {
            let c = &self.x[i as usize];
            if !c.holds(x, y) { return false; }
            let [s, d] = c.frame(x, y);
            d.abs() < c.d + pad && s >= 0.0 && s <= (c.p.len() as f64 - 1.0) * c.step
        })
    }
    pub fn near(&self, b: &[f64; 4]) -> bool { self.x.iter().any(|c| c.meets(b)) }
    /// where a line crosses the crossings' track: from, to along it each, in order and merged (crossings.ts across)
    pub fn across(&self, p: &[f64], pad: f64, out: &mut Vec<f64>) {
        out.clear();
        let n = p.len() / 2;
        if n < 2 { return; }
        let mut bb = [f64::INFINITY, f64::INFINITY, f64::NEG_INFINITY, f64::NEG_INFINITY];
        for q in p.chunks_exact(2) { bb = [lo(bb[0], q[0]), lo(bb[1], q[1]), hi(bb[2], q[0]), hi(bb[3], q[1])]; }
        let mut pairs: Vec<[f64; 2]> = Vec::new();
        for c in &self.x {
            if !c.meets(&bb) { continue; }
            let mut acc = 0.0;
            for q in 0..n - 1 {
                let (px, py) = (p[2 * q], p[2 * q + 1]);
                let (ex, ey) = (p[2 * q + 2] - px, p[2 * q + 3] - py);
                let l = hyp(ex, ey);
                if l > 0.0 { for w in c.p.windows(2) {
                    let [ax, ay] = w[0];
                    let (fx, fy) = (w[1][0] - ax, w[1][1] - ay);
                    let den = ex * fy - ey * fx;
                    if den.abs() < 1e-9 { continue; }
                    let (t, u) = (((ax - px) * fy - (ay - py) * fx) / den, ((ax - px) * ey - (ay - py) * ex) / den);
                    if !(0.0..=1.0).contains(&t) || !(0.0..=1.0).contains(&u) { continue; }
                    let sin = den.abs() / (l * or1(hyp(fx, fy)));
                    let h = lo(12.0, (c.d + pad) / hi(0.25, sin));
                    pairs.push([acc + t * l - h, acc + t * l + h]);
                } }
                acc += l;
            }
        }
        crate::small::sort(&mut pairs, |a, b| a[0] < b[0]);
        for [f, t] in pairs {
            match out.last_mut() { Some(e) if f <= *e => *e = hi(*e, t), _ => out.extend_from_slice(&[f, t]) }
        }
    }
}

/// the crossings for the page's side (src/rail/crossings.ts Crossings)
#[wasm_bindgen]
pub struct RailCrossings { f: Rc<Field> }
impl RailCrossings {
    /// for the kernels compiled with this crate
    pub fn inner(&self) -> Rc<Field> { self.f.clone() }
}
#[wasm_bindgen]
impl RailCrossings {
    #[wasm_bindgen(constructor)]
    pub fn new(f: &[f64], n: usize) -> RailCrossings { RailCrossings { f: Rc::new(Field::new(f, n)) } }
    /// eight numbers a crossing: the road's extent (a, b), the skew, how far the table reaches, its middle, half the road's
    /// extent along the track, how long before a train it is shut
    pub fn rows(&self) -> Vec<f64> {
        self.f.x.iter().flat_map(|c| [c.a, c.b, c.k, c.d, c.cx, c.cy, c.half, c.warn as f64]).collect()
    }
    pub fn boxes(&self) -> Vec<f64> { self.f.x.iter().flat_map(|c| c.bb).collect() }
    /// ten numbers a crossing for the street's graph (wasm/accra-sim graph.rs set_fine): its box, and its strip of track, where the
    /// sidewalks stop: the middle, the way there, half its length, half its width
    #[cfg(feature = "street")]
    pub fn strips(&self) -> Vec<f32> {
        self.f.x.iter().flat_map(|c| {
            let [a, b, w] = c.strip();
            let ([px, py], [dx, dy]) = (c.point((a + b) / 2.0, 0.0), c.dir((a + b) / 2.0));
            [c.bb[0], c.bb[1], c.bb[2], c.bb[3], px, py, dx, dy, (b - a) / 2.0, w].map(|v| v as f32)
        }).collect()
    }
    pub fn dir(&self, i: usize, s: f64) -> Vec<f64> { self.f.x[i].dir(s).to_vec() }
    pub fn point(&self, i: usize, s: f64, d: f64) -> Vec<f64> { self.f.x[i].point(s, d).to_vec() }
    pub fn strip(&self, i: usize) -> Vec<f64> { self.f.x[i].strip().to_vec() }
    pub fn drop_at(&self, x: f64, y: f64) -> f64 { self.f.drop_at(x, y) }
    pub fn lift_at(&self, x: f64, y: f64) -> f64 { self.f.lift_at(x, y) }
    pub fn on_track(&self, x: f64, y: f64, pad: f64) -> bool { self.f.on_track(x, y, pad) }
    /// the crossings whose middle is in the box
    pub fn within(&self, x0: f64, y0: f64, x1: f64, y1: f64) -> Vec<u32> {
        self.f.x.iter().enumerate().filter(|(_, c)| c.within(&[x0, y0, x1, y1])).map(|(i, _)| i as u32).collect()
    }
}
