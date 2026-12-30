//! What a line laid in the editor works out for what is laid with it (src/rail/laid.ts holds the document and hands these on): the other lines a crossing's road goes over, how far past
//! its own track a crossing's gates stand, the road put down with it, where the city's plants and walls keep off a station and a platform, what a train off its rails may run into, and the
//! lines cut up as the road chunks hold them. Made when the document changes, or when a train comes off; nothing a frame.
use crate::{approach::Approach, way::RailWay};
use std::f64::consts::{FRAC_PI_2, PI};
use wasm_bindgen::prelude::*;

fn cm(v: f64) -> f64 { (v * 100.0).round() / 100.0 }
fn fine(v: f64) -> f64 { (v * 1e4).round() / 1e4 }
#[wasm_bindgen]
impl RailWay {
    /// Where a straight road through (x, y) in the direction `r`, `reach` m each way, goes over this line: how far along the line, the road's turn there from square, how far along the
    /// road. One nearly along the track cannot cross it
    pub fn met(&self, x: f64, y: f64, r: f64, reach: f64) -> Vec<f64> {
        let (n, mut o) = (((2.0 * reach) / 5.0).ceil(), vec![]); if n < 1.0 { return o; } let (c, s) = (r.cos(), r.sin()); let at = |d: f64| { let q = self.near(x + d * c, y + d * s); [q[0], q[1]] }; let mut was: Option<[f64; 2]> = None;
        for i in 0..=n as usize {
            let d = -reach + (2.0 * reach * i as f64) / n; let q = at(d);
            if let Some(w) = was { if q[0] > 1.0 && q[0] < self.length() - 1.0 && w[1] != 0.0 && w[1] * q[1] <= 0.0 && q[1].abs() + w[1].abs() < 12.0 {
                let (mut a, mut b) = (w[0], d); for _ in 0..20 { let m = (a + b) / 2.0; if at(m)[1] * w[1] > 0.0 { a = m; } else { b = m; } }
                let s = at(b)[0]; let mut t = (r - self.place(s)[2] - FRAC_PI_2) % PI; if t > FRAC_PI_2 { t -= PI; } if t < -FRAC_PI_2 { t += PI; } if t.abs() < 1.15 { o.extend([s, t, b]); } } }
            was = Some([d, q[1]]);
        }
        o
    }
    /// `off` m to one side of it `s` m along (right: +): east, north, its heading, then the place on the line itself
    pub fn beside(&self, s: f64, off: f64) -> Vec<f64> { let [x, y, h, _] = self.place(s); vec![x + off * h.sin(), y - off * h.cos(), h, x, y] }
    /// it within `r` m of a place, every 4 m: east, north
    pub fn bed_by(&self, x: f64, y: f64, r: f64) -> Vec<f64> { let m = self.near(x, y)[0]; let (mut s, to, mut o) = ((m - r).max(0.0), self.length().min(m + r), vec![]); while s <= to { let a = self.place(s); if (a[0] - x).hypot(a[1] - y) < r { o.extend([a[0], a[1]]); } s += 4.0; } o }
    /// a platform beside it as boxes 10 m long, those within `r` m of a place: each box's middle (east, north), its turn, then the line's place there (its height is the ground's at that)
    #[allow(clippy::too_many_arguments)]
    pub fn boxes_by(&self, s: f64, off: f64, long: f64, x: f64, y: f64, r: f64) -> Vec<f64> { let mut o = vec![]; let mut d = -long / 2.0 + 5.0; while d < long / 2.0 { let b = self.beside(s + d, off); if (b[0] - x).hypot(b[1] - y) < r { o.extend([b[0], b[1], b[2], b[3], b[4]]); } d += 10.0; } o }
    /// Where the city's plants, walls and kiosks keep off a platform `long` by `wide` m beside it, a station's plot (half along, out) behind it, and the drive to its road (approach.rs),
    /// with a tree's crown to spare: as a fuel station's forecourt is told (src/fuel/index.ts fuelCutRows). `side` 1 right of the line, -1 left
    #[allow(clippy::too_many_arguments)]
    pub fn clear(&self, s: f64, side: f64, off: f64, long: f64, wide: f64, station: bool, plot_x: f64, plot_y: f64, drive_along: f64, drive_out: f64) -> Vec<f64> {
        let mut o = vec![]; let (wide, half) = (wide.max(if station { 6.5 } else { 2.0 }), (long / 2.0).max(if station { 32.0 } else { 1.0 })); let n = (half / 10.0).ceil();
        let mut put = |at: f64, y0: f64, y1: f64, hu: f64| { let b = self.beside(at, side * (off + (y0 + y1) / 2.0)); o.extend([cm(b[0]), cm(b[1]), fine(b[2].cos()), fine(b[2].sin()), (hu * 10.0).round() / 10.0, (y1 - y0) / 2.0, 0.0, 0.0, 0.0]); };
        for i in 0..n as usize { put(s - half + (2 * i + 1) as f64 * half / n, -1.0, wide + 1.0, half / n + 1.0); }
        if station { put(s, 0.0, plot_y + 1.5, plot_x + 2.5); }
        if station && drive_out >= 1.0 { let b = self.beside(s, side * off); let (sn, c) = (b[2] + if side > 0.0 { PI } else { 0.0 }).sin_cos();
            for p in Approach::new(drive_along as f32, drive_out as f32).pieces().chunks_exact(6).map(|p| [p[0] as f64, p[1] as f64, p[2] as f64, p[3] as f64, p[4] as f64, p[5] as f64]) { o.extend([cm(b[0] + p[0] * c - p[1] * sn), cm(b[1] + p[0] * sn + p[1] * c), fine(p[2] * c - p[3] * sn), fine(p[2] * sn + p[3] * c), (p[4] * 10.0).round() / 10.0, cm(p[5]), 0.0, 0.0, 0.0]); } }
        o
    }
}
/// how far past its own track a crossing's gates stand, before and after it: beyond tracks laid close beside (up to 30 m). `met`: how far along the road each other track is
#[wasm_bindgen] pub fn gates_past(met: &[f64]) -> Vec<f64> { let mut m = met.to_vec(); m.sort_by(|p, q| p.abs().total_cmp(&q.abs())); let (mut a, mut b) = (0.0, 0.0); for d in m { if d < 0.0 && -d - a < 30.0 { a = -d; } if d > 0.0 && d - b < 30.0 { b = d; } } vec![a, b] }
/// The road put down with a crossing, `reach` m each way: a corner every 6 m along so that it lies down on uneven ground. How many corners its ring has, the corners; then each marking: 0 a
/// dash down its middle between one track and the next, 1 a stop line (each comes up on its right: Ghana drives on the right), which side it is on, its number there, and its two ends.
/// `turn` rad from square to the track; `met`: the other tracks along it; `lines` 1: dashes, 2: stop lines
#[allow(clippy::too_many_arguments)]
#[wasm_bindgen] pub fn crossing_road(x: f64, y: f64, heading: f64, turn: f64, wide: f64, reach: f64, met: &[f64], lines: u32) -> Vec<f64> {
    let r = heading + FRAC_PI_2 + turn; let (u, w, sk, cs) = ([r.cos(), r.sin()], wide / 2.0, turn.tan(), turn.cos()); let at = |d: f64, o: f64| [x + u[0] * d + u[1] * o, y + u[1] * d - u[0] * o]; let m = (reach / 6.0).round().max(1.0); let n = 2 * m as usize + 1;
    let mut o = vec![2.0 * n as f64]; let side = |w: f64, i: usize| at((i as f64 / m - 1.0) * reach, w); for i in 0..n { o.extend(side(w, i)); } for i in (0..n).rev() { o.extend(side(-w, i)); }
    let past = gates_past(met);
    for d in [-1.0f64, 1.0] {
        if lines & 1 != 0 && wide >= 5.0 { let mut t: Vec<f64> = std::iter::once(0.0).chain(met.iter().map(|q| q * d)).filter(|q| *q >= 0.0).collect(); t.sort_by(f64::total_cmp); t.push(reach + 11.0); for (i, p) in t.windows(2).enumerate() { if p[1] - p[0] > 26.0 { let (a, b) = (at(d * (p[0] + 11.0), 0.0), at(d * (p[1] - 11.0), 0.0)); o.extend([0.0, d, i as f64, a[0], a[1], b[0], b[1]]); } } }
        if lines & 2 != 0 { let k = |o: f64| -d * (7.9 / cs + past[if d > 0.0 { 0 } else { 1 }]) - o * sk; let (o0, o1) = (0.15 * d, (w - 0.15) * d); let (a, b) = (at(k(o0), o0), at(k(o1), o1)); o.extend([1.0, d, 0.0, a[0], a[1], b[0], b[1]]); }
    }
    o
}
/// The drawn lines as a pack of roads with nothing else in it, cut at the chunks' borders as the pipeline cuts them, a run after another chunk by chunk (src/data/roads.ts: kind 30)
#[wasm_bindgen] #[derive(Default)] pub struct LinePack { at: Vec<[i32; 2]>, runs: Vec<(usize, u8, Vec<i32>)>, by: std::collections::HashMap<[i32; 2], usize> }
impl LinePack { fn of(&mut self, k: [i32; 2]) -> usize { let at = &mut self.at; *self.by.entry(k).or_insert_with(|| { at.push(k); at.len() - 1 }) } }
#[wasm_bindgen]
impl LinePack {
    #[wasm_bindgen(constructor)] pub fn new() -> LinePack { LinePack::default() }
    /// a line, `wide` as the pack has it, open at `gaps`
    pub fn line(&mut self, way: &RailWay, wide: u8, x0: f64, y0: f64, chunk: f64, q: f64, gaps: &[f64]) { let r = way.runs(x0, y0, chunk, q, gaps); let mut i = 0; while i < r.len() { let n = 2 * r[i + 2] as usize; let c = self.of([r[i], r[i + 1]]); self.runs.push((c, wide, r[i + 3..i + 3 + n].to_vec())); i += 3 + n; } }
    /// the chunks these places are in are in it too (a road drawn with a crossing reaches them)
    pub fn reach(&mut self, p: &[f64], x0: f64, y0: f64, chunk: f64) { for p in p.chunks_exact(2) { self.of([((p[0] - x0) / chunk).floor() as i32, ((p[1] - y0) / chunk).floor() as i32]); } }
    /// put in order, chunk by chunk; then each chunk: i, j, its first run, how many
    pub fn chunks(&mut self) -> Vec<i32> { self.runs.sort_by_key(|r| r.0); let mut o: Vec<i32> = self.at.iter().flat_map(|c| [c[0], c[1], 0, 0]).collect(); for (k, r) in self.runs.iter().enumerate() { let c = &mut o[4 * r.0..4 * r.0 + 4]; if c[3] == 0 { c[2] = k as i32; } c[3] += 1; } let mut k = 0; for c in o.chunks_exact_mut(4) { c[2] = k; k += c[3]; } o }
    pub fn wide(&self) -> Vec<u8> { self.runs.iter().map(|r| r.1).collect() } pub fn long(&self) -> Vec<u16> { self.runs.iter().map(|r| (r.2.len() / 2) as u16).collect() }
    pub fn first(&self) -> Vec<u32> { self.runs.iter().scan(0u32, |n, r| { let k = *n; *n += (r.2.len() / 2) as u32; Some(k) }).collect() } pub fn points(&self) -> Vec<i32> { self.runs.iter().flat_map(|r| r.2.iter().copied()).collect() }
}
#[cfg(test)] mod tests { use super::*;
    #[test] fn a_road_over_two_tracks() {
        let w = RailWay::new(&[-500.0, 40.0, 0.0, 500.0, 40.0, 0.0], 700.0); let m = w.met(3.0, 0.0, FRAC_PI_2, 80.0); assert_eq!(m.len(), 3); assert!((m[0] - 503.0).abs() < 0.01 && m[1].abs() < 1e-6 && (m[2] - 40.0).abs() < 0.01, "{m:?}"); assert!(w.met(0.0, 0.0, 0.02, 80.0).is_empty() && w.met(0.0, 0.0, FRAC_PI_2, 30.0).is_empty());
        assert_eq!(gates_past(&[25.0, 40.0, -31.0, 90.0]), [0.0, 40.0]);
        let r = crossing_road(3.0, 0.0, 0.0, 0.0, 7.0, 80.0, &[40.0], 3); let n = r[0] as usize; assert_eq!(n, 54); let p = &r[1..1 + 2 * n]; assert!(p.chunks(2).all(|p| (p[0] - 3.0).abs() < 3.6 && p[1].abs() < 80.1)); let marks = &r[1 + 2 * n..]; assert_eq!(marks.len(), 7 * 5, "{marks:?}");
        let mut k = LinePack::new(); k.line(&w, 143, -750.0, -750.0, 500.0, 0.05, &[100.0, 110.0]); k.reach(&[3.0, 3.0, 3.0, 900.0], -750.0, -750.0, 500.0); let c = k.chunks(); assert_eq!(c.chunks(4).map(|c| c[3]).sum::<i32>(), 4, "{c:?}"); assert_eq!(k.first().len(), 4); assert_eq!(c.len(), 16);
    }
}
