//! The drive from a station's car park to the road (Kobina, 30 Dec 2026: "fix the car park drive next"): out of the end of the car park's own drive, round a bend and square out to the road,
//! paved as the car park is, a kerb flush along each side, opening out where it meets the road. The car park's slab lies level and the ground does not: the drive goes from one to the other
//! evenly, never under the ground across its width. All in the station's own way (station.rs: x along, y from the platform's edge, z from its top).
//! Made when the station is put down; what the game's cars and people stand on of it are `solids`, a box every 0.6 m.
use crate::{solid::V3, station::{f, Part, DOWN, FX, STONE}};
use wasm_bindgen::prelude::*;
/// the middle of the car park's drive, half as wide, how much wider each side at the road, over how long, from one row to the next (m)
const LANE: f32 = 32.6; const HALF: f32 = 2.8; const FLARE: f32 = 1.8; const OPENS: f32 = 4.2; const STEP: f32 = 0.6;
/// the slab it leaves, how far it stands over the ground it crosses (over a gutter's rims too), and at its last edge, on the road
const SLAB: f32 = -DOWN - 0.12; const OVER: f32 = 0.09; const LAST: f32 = 0.012;
const PAVED: [u8; 3] = [98, 96, 94];
#[derive(Clone, Copy)] struct Row { p: [f32; 2], /** the way it goes */ d: [f32; 2], half: f32 }
#[wasm_bindgen] pub struct Approach { rows: Vec<Row>, z: Vec<f32>, low: Vec<[f32; 2]>, long: f32 }
fn side(r: &Row, k: f32) -> [f32; 2] { [r.p[0] - r.d[1] * r.half * k, r.p[1] + r.d[0] * r.half * k] }
#[wasm_bindgen]
impl Approach {
    /// `along`: where it meets the road, along from the station's middle; `out`: how far out from the platform's edge
    #[wasm_bindgen(constructor)] pub fn new(along: f32, out: f32) -> Approach {
        let sx = if along < 0.0 { -1.0f32 } else { 1.0 }; let x = along.abs().max(FX + HALF + 0.6); let y = out.max(LANE + HALF + 1.0); let r = (x - FX).min(y - LANE).min(7.0); let (a, bend, b) = (x - FX - r, r * std::f32::consts::FRAC_PI_2, y - LANE - r); let long = a + bend + b; let n = (long / STEP).ceil().max(2.0) as usize;
        let rows = (0..=n).map(|k| { let s = long * k as f32 / n as f32; let (p, d) = if s <= a { ([FX + s, LANE], [1.0, 0.0]) } else if s < a + bend { let (sn, cs) = ((s - a) / r).sin_cos(); ([FX + a + r * sn, LANE + r * (1.0 - cs)], [cs, sn]) } else { ([x, LANE + r + s - a - bend], [0.0, 1.0]) };
            let e = 1.0 - ((long - s) / OPENS).min(1.0); Row { p: [p[0] * sx, p[1]], d: [d[0] * sx, d[1]], half: HALF + FLARE * (1.0 - (1.0 - e * e).sqrt()) } }).collect();
        Approach { rows, z: vec![], low: vec![], long }
    }
    /// where the ground is wanted: each row's two sides and its middle, x and y
    pub fn asks(&self) -> Vec<f32> { self.rows.iter().flat_map(|r| [side(r, 1.0), side(r, -1.0), r.p].concat()).collect() }
    /// The ground there, from the platform's top. The heights of it: from the slab to the road, lifted where the ground between comes through, no step from one row to the next
    pub fn on(&mut self, ground: &[f32]) {
        let g: Vec<[f32; 3]> = ground.chunks_exact(3).map(|q| [q[0], q[1], q[2]]).collect(); let n = self.rows.len(); assert_eq!(g.len(), n); let top = |q: &[f32; 3]| q[0].max(q[1]).max(q[2]); let end = top(&g[n - 1]) + LAST;
        self.low = g.iter().map(|q| [q[0], q[1]]).collect(); self.z = (0..n).map(|k| { let t = k as f32 / (n - 1) as f32; let e = t * t * (3.0 - 2.0 * t); SLAB + (end - SLAB) * e }).collect();
        // (it keeps to the ground's lie, and no steeper than one in eight: what stands out is ramped up to, both ways)
        let most = self.long / (n - 1) as f32 / 8.0; for k in 1..n - 1 { let over = OVER + (LAST - OVER) * (1.0 - ((n - 1 - k) as f32 * 0.5).min(1.0)); self.z[k] = self.z[k].max(top(&g[k]) + over); }
        for k in (1..n - 1).rev() { self.z[k] = self.z[k].max(self.z[k + 1] - most); } for k in 1..n - 1 { self.z[k] = self.z[k].max(self.z[k - 1] - most); }
    }
    /// as the car park is (accra-phys statics.rs PRIM_REC), for a station whose middle is at `e`, `n`, `u`, turned `a`
    pub fn solids(&self, e: f64, n: f64, u: f64, a: f64) -> Vec<f32> {
        let (s, c) = a.sin_cos(); let mut o = vec![]; if self.z.is_empty() { return o; }
        for k in 0..self.rows.len() - 1 { let (p, q) = (&self.rows[k], &self.rows[k + 1]); let (x, y) = (((p.p[0] + q.p[0]) * 0.5) as f64, ((p.p[1] + q.p[1]) * 0.5) as f64); let (dx, dy) = (q.p[0] - p.p[0], q.p[1] - p.p[1]); let t = dy.atan2(dx) + a as f32; let z = (self.z[k] + self.z[k + 1]) * 0.5;
            o.extend([0.0, (e + x * c - y * s) as f32, (n + x * s + y * c) as f32, (u + z as f64 - 0.4) as f32, dx.hypot(dy) * 0.5 + 0.12, (p.half + q.half) * 0.5, 0.4, t, 12.0, 0.0, -t, 0.0, 0.0, 0.0]); }
        o }
    /// the station's own trees (five numbers each, x and y first) without those that would stand on it or at its kerb
    pub fn spares(&self, trees: &[f32]) -> Vec<f32> { trees.chunks_exact(5).filter(|t| self.rows.iter().all(|r| (r.p[0] - t[0]).hypot(r.p[1] - t[1]) > r.half + 1.0)).flatten().copied().collect() }
    /// its middle line as pieces for the clearing of plants and walls: x, y of each piece's middle, the way it goes, half its length and half its width
    pub fn pieces(&self) -> Vec<f32> { self.rows.chunks(8).enumerate().flat_map(|(k, c)| { let a = c[0]; let b = self.rows[((k + 1) * 8).min(self.rows.len() - 1)]; let (dx, dy) = (b.p[0] - a.p[0], b.p[1] - a.p[1]); let l = dx.hypot(dy); if l < 0.2 { return vec![]; } vec![(a.p[0] + b.p[0]) * 0.5, (a.p[1] + b.p[1]) * 0.5, dx / l, dy / l, l * 0.5 + 0.8, a.half.max(b.half) + 1.8] }).collect() }
}
impl Approach {
    pub(crate) fn draw(&self, m: &mut Part) {
        if self.z.is_empty() { return; } let at = |k: usize, w: f32, dz: f32| -> V3 { let r = &self.rows[k]; let s = side(r, w); [s[0], s[1], self.z[k] + dz] }; let edge = |k: usize| 1.0 - 0.16 / self.rows[k].half;
        for k in 0..self.rows.len() - 1 {
            // (across from right to left of the way it goes, so that the face looks up: both ways round alike)
            let e = [edge(k), edge(k + 1)]; m.pane([at(k, -e[0], 0.0), at(k + 1, -e[1], 0.0), at(k + 1, e[1], 0.0), at(k, e[0], 0.0)], PAVED, f::BLOCKS);
            // (its kerbs end before the road: past there the paving alone runs out onto it)
            for w in [-1.0f32, 1.0] { let (a, b, c, d) = (at(k, w, 0.0), at(k + 1, w, 0.0), at(k + 1, w * e[1], 0.0), at(k, w * e[0], 0.0)); m.pane(if w < 0.0 { [a, b, c, d] } else { [d, c, b, a] }, if k + 4 < self.rows.len() { STONE } else { PAVED }, if k + 4 < self.rows.len() { f::CONCRETE } else { f::BLOCKS });
                let foot = |j: usize| { let mut p = at(j, w, 0.0); p[2] = self.low[j][if w > 0.0 { 0 } else { 1 }].min(p[2]) - 0.35; p }; let q = [foot(k), foot(k + 1), b, a]; let id = m.ink(STONE, f::CONCRETE); m.s.face(&if w < 0.0 { q } else { [q[1], q[0], q[3], q[2]] }, id); }
        }
    }
}
#[cfg(test)] mod tests { use super::*;
    fn made(along: f32, out: f32, ground: impl Fn(f32, f32) -> f32) -> Approach { let mut a = Approach::new(along, out); let g: Vec<f32> = a.asks().chunks(2).map(|p| ground(p[0], p[1])).collect(); a.on(&g); a }
    /// from the car park to the road without a step, over whatever ground lies between, its faces looking up
    #[test] fn it_gets_there() { for (x, y) in [(-31.5f32, 53.4f32), (31.5, 53.4), (60.0, 40.0), (5.0, 80.0)] { for h in [-2.0f32, -1.7, -1.4] { let hill = |a: f32, b: f32| h + 0.02 * (a.abs() - FX).max(b - LANE).max(0.0) + 0.25 * (a * 0.31).sin() * (b * 0.23).cos(); let a = made(x, y, hill); let n = a.rows.len(); assert_eq!(a.z[0], SLAB); assert!((a.rows[0].p[0].abs() - FX).abs() < 1e-3 && (a.rows[n - 1].p[1] - y).abs() < 1e-3);
        for k in 1..n { let (p, q) = (&a.rows[k - 1], &a.rows[k]); let l = (q.p[0] - p.p[0]).hypot(q.p[1] - p.p[1]); assert!(l > 0.3 && l < 0.65, "{l}"); assert!((a.z[k] - a.z[k - 1]).abs() < 0.2, "a step at {k}: {:?}", &a.z[k - 1..=k]); if k < n - 1 { for w in [-1.0f32, 0.0, 1.0] { let s = side(q, w); assert!(a.z[k] > hill(s[0], s[1]) + 0.01, "under the ground at {s:?}"); } } }
        let mut m = Part::new(8); a.draw(&mut m); let up = (0..m.s.count() as usize).filter(|k| m.s.n[k * 3 + 2] > 0.7).count(); assert!(up >= (n - 1) * 12, "{up}"); assert!((0..m.s.count() as usize).all(|k| m.s.n[k * 3 + 2] > -0.1)); assert_eq!(a.solids(0.0, 0.0, 0.0, 0.0).len(), (n - 1) * 14); let (on, off) = (a.rows[n / 2].p, [a.rows[n / 2].p[0], 5.0]); assert_eq!(a.spares(&[on[0], on[1], 0.0, 1.0, 1.0, off[0], off[1], 0.0, 1.0, 1.0]), [off[0], off[1], 0.0, 1.0, 1.0]); assert!(a.pieces().len() % 6 == 0 && a.pieces().len() >= 12); } } }
}
