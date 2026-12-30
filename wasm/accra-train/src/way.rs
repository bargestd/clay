//! A railway line laid by hand (Kobina, 29 Dec 2026: "just the rail line tracks for now. adding vehicle crossings and other infra"): its nodes, each a corner with
//! the radius of the bend that rounds it, made into what everything of a railway is built from. The same form as the city's lines (pipeline rail_track.py: a sample
//! every 2 m, centimetres from the one before, a Gaussian of 6 m along it so that a bend begins and ends softly), so ballast, track, crossings and driving take a line
//! drawn here as they take one of the map's. Worked out when a node moves, never a frame: 5 km in 0.3 ms.
use wasm_bindgen::prelude::*;

const STEP: f64 = 2.0; const SOFT: f64 = 6.0;
/// what a passenger is let feel sideways in a bend (m/s2, no cant: the new line's are laid nearly flat), which sets its speed
const SIDE: f64 = 0.65;
// rail_track.py XING_*
const REACH: f64 = 6.6; const EASE: f64 = 20.0; const SIN_MIN: f64 = 0.3;

#[wasm_bindgen]
pub struct RailWay { p: Vec<[f64; 2]>, step: f64, len: f64, arcs: Vec<[f64; 3]>, node: Vec<f64>, radius: Vec<f32>, o: [f64; 5], up: Vec<f32>, every: f64 }
#[wasm_bindgen]
impl RailWay {
    /// `nodes`: east, north and the radius wanted there (m; 0: `soft`, as wide as fits up to it) of each
    #[wasm_bindgen(constructor)]
    pub fn new(nodes: &[f64], soft: f64) -> RailWay {
        let q: Vec<[f64; 3]> = nodes.chunks_exact(3).map(|n| [n[0], n[1], n[2]]).collect(); let n = q.len();
        let d = |a: usize, b: usize| (q[b][0] - q[a][0]).hypot(q[b][1] - q[a][1]).max(1e-6);
        // each corner's tangent length: what its radius asks, but no more than its share of the straights beside it
        let (mut cut, mut turn) = (vec![0.0; n], vec![0.0; n]);
        for i in 1..n.saturating_sub(1) {
            let (a, b) = (dir(q[i - 1], q[i]), dir(q[i], q[i + 1])); let t = (a[0] * b[1] - a[1] * b[0]).atan2(a[0] * b[0] + a[1] * b[1]); turn[i] = t;
            cut[i] = (if q[i][2] > 0.0 { q[i][2] } else { soft }) * (t.abs() * 0.5).min(1.5).tan();
        }
        let ask = cut.clone();
        for i in 1..n.saturating_sub(1) { for (j, l) in [(i - 1, d(i - 1, i)), (i + 1, d(i, i + 1))] { let both = ask[i] + ask[j]; if both > l { cut[i] = f64::min(cut[i], ask[i] * l / both); } } }
        // walked: straights and arcs, a point every half metre at most a metre
        let mut w: Vec<[f64; 2]> = vec![]; let (mut arcs, mut node, mut radius) = (vec![], vec![0.0; n], vec![0.0f32; n]); let mut s = 0.0;
        let mut go = |x: [f64; 2], s: &mut f64| { if let Some(l) = w.last() { let m = (x[0] - l[0]).hypot(x[1] - l[1]); if m < 1e-9 { return; } *s += m; } w.push(x); };
        for i in 0..n {
            if i == 0 || i + 1 == n || cut[i] < 1e-6 { go([q[i][0], q[i][1]], &mut s); node[i] = s; continue; }
            let (a, t) = (dir(q[i - 1], q[i]), turn[i]); let r = cut[i] / (t.abs() * 0.5).min(1.5).tan(); let from = [q[i][0] - a[0] * cut[i], q[i][1] - a[1] * cut[i]];
            go(from, &mut s); let s0 = s; let m = ((r * t.abs()).ceil() as usize).max(2); let c = [from[0] - a[1] * r * t.signum(), from[1] + a[0] * r * t.signum()];
            for k in 1..=m { let g = t * k as f64 / m as f64; let (sn, cs) = g.sin_cos(); let e = [from[0] - c[0], from[1] - c[1]]; go([c[0] + e[0] * cs - e[1] * sn, c[1] + e[0] * sn + e[1] * cs], &mut s); }
            node[i] = (s0 + s) * 0.5; radius[i] = r as f32; arcs.push([s0, s, t.signum() / r]);
        }
        // a sample every 2 m, eased along it (its ends as they are)
        let len = s.max(0.01); let m = ((len / STEP).ceil() as usize).max(1) + 1; let step = len / (m - 1) as f64;
        let mut p = Vec::with_capacity(m); let (mut k, mut at) = (0, 0.0);
        if w.len() < 2 { let o = w.first().copied().unwrap_or([0.0; 2]); w = vec![o, [o[0] + 0.01, o[1]]]; }
        for i in 0..m { let g = i as f64 * step; loop { let l = (w[k + 1][0] - w[k][0]).hypot(w[k + 1][1] - w[k][1]); if at + l >= g - 1e-9 || k + 2 >= w.len() { let t = ((g - at) / l).clamp(0.0, 1.0); p.push([w[k][0] + (w[k + 1][0] - w[k][0]) * t, w[k][1] + (w[k + 1][1] - w[k][1]) * t]); break; } at += l; k += 1; } }
        if !arcs.is_empty() { let r = (3.0 * SOFT / step) as isize; let g: Vec<f64> = (-r..=r).map(|k| (-0.5 * (k as f64 * step / SOFT).powi(2)).exp()).collect(); let sum: f64 = g.iter().sum(); let last = m as isize - 1;
            p = (0..=last).map(|i| { let mut o = [0.0; 2]; for (k, w) in (-r..=r).zip(&g) { let j = i + k; for c in 0..2 { o[c] += w * if j < 0 { 2.0 * p[0][c] - p[(-j).min(last) as usize][c] } else if j > last { 2.0 * p[last as usize][c] - p[(2 * last - j).max(0) as usize][c] } else { p[j as usize][c] }; } } [o[0] / sum, o[1] / sum] }).collect(); }
        RailWay { p, step, len, arcs, node, radius, o: [0.0; 5], up: vec![], every: 1.0 }
    }
    /// a line of the city's own (public/data/v1/rail/routes.json): its samples as they are, `step` m apart, each `unit`s on from the one before. No nodes: its bends are measured
    /// from the samples, over 40 m each way, so that a surveyed line's small shakes are no bends
    pub fn along(x0: f64, y0: f64, dx: &[i32], dy: &[i32], unit: f64, step: f64) -> RailWay {
        let (mut a, mut b) = ((x0 / unit).round() as i64, (y0 / unit).round() as i64); let mut p = vec![[a as f64 * unit, b as f64 * unit]]; for (x, y) in dx.iter().zip(dy) { a += *x as i64; b += *y as i64; p.push([a as f64 * unit, b as f64 * unit]); } let n = p.len(); let len = step * (n.max(2) - 1) as f64; let w = (40.0 / step).ceil() as usize;
        // the turn between the chord behind and the chord ahead, over their length
        let k: Vec<f64> = (0..n).map(|i| { let (a, b) = (i.saturating_sub(w), (i + w).min(n - 1)); if i == a || i == b { return 0.0; } let (u, v) = ([p[i][0] - p[a][0], p[i][1] - p[a][1]], [p[b][0] - p[i][0], p[b][1] - p[i][1]]);
            (u[0] * v[1] - u[1] * v[0]).atan2(u[0] * v[0] + u[1] * v[1]) / ((b - a) as f64 * 0.5 * step) }).collect();
        // stretches bent tighter than 2 km are its arcs, each as tight as its tightest
        let (mut arcs, mut i) = (vec![], 0); while i < n { if k[i].abs() < 0.0005 { i += 1; continue; } let (a, sg) = (i, k[i].signum()); let mut most = 0.0f64; while i < n && k[i] * sg >= 0.0005 { most = most.max(k[i] * sg); i += 1; } arcs.push([a as f64 * step, i as f64 * step, sg * most]); }
        RailWay { p, step, len, arcs, node: vec![], radius: vec![], o: [0.0; 5], up: vec![], every: 1.0 }
    }
    pub fn length(&self) -> f64 { self.len }
    /// how far along each node's bend has its middle, and its radius as laid (0: none)
    pub fn nodes(&self) -> Vec<f64> { self.node.clone() }
    pub fn radii(&self) -> Vec<f32> { self.radius.clone() }
    /// its first sample, then centimetres from the one before (x, y) of each after it: as the track's file has it
    pub fn samples(&self) -> Vec<i32> { let q: Vec<[i32; 2]> = self.p.iter().map(|p| [(p[0] * 100.0).round() as i32, (p[1] * 100.0).round() as i32]).collect(); let mut o = vec![q[0][0], q[0][1]]; for w in q.windows(2) { o.extend([w[1][0] - w[0][0], w[1][1] - w[0][1]]); } o }
    /// where `s` m along it is, read from `out`: east, north, its heading (rad, counterclockwise from east), its bend (1/m, + to the left), its own height or none (`rise`)
    pub fn at(&mut self, s: f64) { let p = self.place(s); let z = if self.up.len() < 2 { f64::NAN } else { let f = (s / self.every).clamp(0.0, self.up.len() as f64 - 1.000001); let i = f as usize; let (a, b) = (self.up[i] as f64, self.up[i + 1] as f64); a + (b - a) * (f - i as f64) }; self.o = [p[0], p[1], p[2], p[3], z]; }
    /// The heights the line's own file has for it (bridges, cuttings), a sample every `step` m, `n` of them; `runs`: each stretch that has any, its first sample and how many, their
    /// centimetres one stretch after another in `cm`. `at` tells them after the bend: not a number where the line lies on the ground
    pub fn rise(&mut self, step: f64, n: usize, runs: &[u32], cm: &[i32]) { self.up = vec![f32::NAN; n]; self.every = step; let mut k = 0; for r in runs.chunks_exact(2) { for j in 0..r[1] as usize { self.up[r[0] as usize + j] = (cm[k + j] as f64 / 100.0) as f32; } k += r[1] as usize; } }
    pub fn out(&self) -> *const f64 { self.o.as_ptr() }
    /// the place on it nearest to a point: how far along, how far to the right of it
    pub fn near(&self, x: f64, y: f64) -> Vec<f64> {
        let mut best = (f64::MAX, 0.0, 0.0);
        for (i, w) in self.p.windows(2).enumerate() { let (e, g) = ([w[1][0] - w[0][0], w[1][1] - w[0][1]], [x - w[0][0], y - w[0][1]]); let l2 = (e[0] * e[0] + e[1] * e[1]).max(1e-12); let t = ((g[0] * e[0] + g[1] * e[1]) / l2).clamp(0.0, 1.0);
            let d = [g[0] - e[0] * t, g[1] - e[1] * t]; let m = d[0] * d[0] + d[1] * d[1]; if m < best.0 { best = (m, (i as f64 + t) * self.step, (e[1] * g[0] - e[0] * g[1]) / l2.sqrt()); } }
        vec![best.1, best.2.signum() * best.0.sqrt()]
    }
    /// for the driving, every `step` m from its start: east, north, its bend, its limit (km/h, the bends' own up to `most`)
    pub fn drive(&self, step: f64, most: f64) -> Vec<f64> {
        let n = (self.len / step).floor() as usize + 1; let mut o = Vec::with_capacity(4 * n);
        for i in 0..n { let s = i as f64 * step; let p = self.place(s); let mut v = most;
            for a in &self.arcs { if s > a[0] - step && s < a[1] + step { v = v.min((((SIDE / a[2].abs()).sqrt() * 3.6 + 0.01) / 5.0).floor() * 5.0).max(10.0); } }
            let k: f64 = self.arcs.iter().map(|a| a[2] * smooth((s - a[0]) / 24.0 + 0.5) * smooth((a[1] - s) / 24.0 + 0.5)).sum(); o.extend([p[0], p[1], k, v]); }
        o
    }
    /// A train's service on it: how fast it goes (m/s: the line's own speed `most`, km/h, held to its tightest bend) and where it stops, in order: its stations and stops
    /// (`at`), or one end and the other where it has fewer than two of them. It keeps to the longest stretch with no rails taken up (`gaps`), its own half-length clear of
    /// both ends; none on a stretch too short to run on
    pub fn service(&self, most: f64, gaps: &[f64], at: &[f64]) -> Vec<f64> {
        let mut g: Vec<[f64; 2]> = gaps.chunks_exact(2).map(|g| [g[0].max(0.0), g[1].min(self.len)]).filter(|g| g[1] > g[0]).collect(); g.sort_by(|a, b| a[0].total_cmp(&b[0])); g.push([self.len, self.len]);
        let (mut from, mut best) = (0.0f64, [0.0f64; 2]); for c in g { if c[0] - from > best[1] - best[0] { best = [from, c[0]]; } from = from.max(c[1]); }
        let (a, b) = (best[0] + HALF_TRAIN, best[1] - HALF_TRAIN); if b - a < RUN { return vec![]; }
        let mut stops: Vec<f64> = at.iter().copied().filter(|s| *s > best[0] && *s < best[1]).map(|s| s.clamp(a, b)).collect(); stops.sort_by(f64::total_cmp); stops.dedup_by(|x, y| *x - *y < 60.0);
        if stops.len() < 2 || stops[stops.len() - 1] - stops[0] < RUN { stops.extend([a, b]); stops.sort_by(f64::total_cmp); let n = stops.len(); let mut out = vec![stops[0]]; for k in 1..n - 1 { if stops[k] - out[out.len() - 1] > 60.0 && b - stops[k] > 60.0 { out.push(stops[k]); } } out.push(b); stops = out; }
        let (lo, hi) = (stops[0], stops[stops.len() - 1]); let v = self.arcs.iter().filter(|q| q[1] > lo && q[0] < hi).map(|q| (SIDE / q[2].abs()).sqrt() * 3.6).fold(most, f64::min).max(15.0);
        let mut o = vec![v / 3.6]; o.extend(stops); o
    }
    /// The line as the road chunks hold their railway: runs cut at the chunks' borders (`chunk` m a side, the first's corner at `x0`, `y0`), a point every 4 m, `gaps` (from, to along it)
    /// left out. Each run: its chunk (i, j), how many points, then each point from the chunk's middle (`q` m a unit)
    pub fn runs(&self, x0: f64, y0: f64, chunk: f64, q: f64, gaps: &[f64]) -> Vec<i32> {
        let mut o: Vec<i32> = vec![]; let cell = |p: [f64; 2]| [((p[0] - x0) / chunk).floor(), ((p[1] - y0) / chunk).floor()];
        let mut end = |c: [f64; 2], r: &mut Vec<[f64; 2]>| { if r.len() > 1 { let m = [x0 + (c[0] + 0.5) * chunk, y0 + (c[1] + 0.5) * chunk]; o.extend([c[0] as i32, c[1] as i32, r.len() as i32]); for p in r.iter() { o.extend([((p[0] - m[0]) / q).round() as i32, ((p[1] - m[1]) / q).round() as i32]); } } r.clear(); };
        let mut from = 0.0; let mut cuts: Vec<[f64; 2]> = gaps.chunks_exact(2).map(|g| [g[0].max(0.0), g[1].min(self.len)]).filter(|g| g[1] > g[0]).collect(); cuts.sort_by(|a, b| a[0].total_cmp(&b[0])); cuts.push([self.len, f64::MAX]);
        for g in cuts { if g[0] > from + 0.2 {
            let n = ((g[0] - from) / 4.0).ceil() as usize; let mut r: Vec<[f64; 2]> = vec![]; let mut c = [f64::NAN; 2]; let mut last = [0.0; 2];
            for i in 0..=n { let a = self.place(from + (g[0] - from) * i as f64 / n as f64); let p = [a[0], a[1]]; let k = cell(p);
                // (across a border, or two at a corner: the points on them belong to both sides)
                while i > 0 && k != c { let mut t = 1.0; let mut ax = 0; for x in 0..2 { if k[x] != c[x] { let b = [x0, y0][x] + k[x].max(c[x]) * chunk; let b = if (k[x] - c[x]).abs() > 1.5 { [x0, y0][x] + (c[x] + if k[x] > c[x] { 1.0 } else { 0.0 }) * chunk } else { b }; let u = (b - last[x]) / (p[x] - last[x]); if u < t { t = u; ax = x; } } }
                    let e = [last[0] + (p[0] - last[0]) * t.clamp(0.0, 1.0), last[1] + (p[1] - last[1]) * t.clamp(0.0, 1.0)]; r.push(e); end(c, &mut r); c[ax] += (k[ax] - c[ax]).signum(); r.push(e); last = e; }
                if i == 0 { c = k; } if r.last().map_or(true, |e| (e[0] - p[0]).hypot(e[1] - p[1]) > 0.15) { r.push(p); } last = p; }
            end(c, &mut r); } from = from.max(g[1]); }
        o
    }
    /// A level crossing of it `s` m along, for a road `wide` m wide turned `turn` rad from square to it, as the city's file has one (rail_track.py): first sample (cm: x, y), the
    /// road's edges along the samples, how far along they start, their step, the road's direction (east, north), then the samples' centimetres
    pub fn cross(&self, s: f64, wide: f64, turn: f64) -> Vec<f64> {
        let h = self.place(s)[2] + std::f64::consts::FRAC_PI_2 + turn; let sn = turn.cos().abs().max(SIN_MIN); let e = wide * 0.5 / sn + 0.5; let reach = REACH * (1.0 - sn * sn).max(0.0).sqrt() / sn + 2.0 + EASE;
        let (lo, hi) = ((s - e - reach).max(0.0), (s + e + reach).min(self.len)); let m = ((hi - lo).ceil() as usize).max(1); let g = (hi - lo) / m as f64;
        let q: Vec<[f64; 2]> = (0..=m).map(|i| { let p = self.place(lo + i as f64 * g); [(p[0] * 100.0).round(), (p[1] * 100.0).round()] }).collect();
        let mut o = vec![q[0][0], q[0][1], s - e - lo, s + e - lo, lo, g, h.cos(), h.sin()]; for w in q.windows(2) { o.extend([w[1][0] - w[0][0], w[1][1] - w[0][1]]); } o
    }
}
impl RailWay {
    pub fn place(&self, s: f64) -> [f64; 4] {
        let n = self.p.len(); let f = (s / self.step).clamp(0.0, n as f64 - 1.000001); let i = f as usize; let t = f - i as f64; let (b, c) = (self.p[i], self.p[i + 1]);
        let a = if i > 0 { self.p[i - 1] } else { [2.0 * b[0] - c[0], 2.0 * b[1] - c[1]] }; let d = if i + 2 < n { self.p[i + 2] } else { [2.0 * c[0] - b[0], 2.0 * c[1] - b[1]] };
        let (mut o, mut v, mut w) = ([0.0; 2], [0.0; 2], [0.0; 2]);
        for k in 0..2 { let (k1, k2, k3) = (0.5 * (c[k] - a[k]), 0.5 * (2.0 * a[k] - 5.0 * b[k] + 4.0 * c[k] - d[k]), 0.5 * (3.0 * (b[k] - c[k]) + d[k] - a[k])); o[k] = b[k] + ((k3 * t + k2) * t + k1) * t; v[k] = (3.0 * k3 * t + 2.0 * k2) * t + k1; w[k] = 6.0 * k3 * t + 2.0 * k2; }
        // (past an end: on straight)
        let l = v[0].hypot(v[1]).max(1e-9); let past = if s < 0.0 { s } else { (s - self.len).max(0.0) };
        [o[0] + v[0] / l * past, o[1] + v[1] / l * past, v[1].atan2(v[0]), (v[0] * w[1] - v[1] * w[0]) / (l * l * l)]
    }
}
/// half a train's length and 2 m more; the shortest way worth a train (m)
const HALF_TRAIN: f64 = 24.0; const RUN: f64 = 250.0;
fn dir(a: [f64; 3], b: [f64; 3]) -> [f64; 2] { let d = [b[0] - a[0], b[1] - a[1]]; let l = d[0].hypot(d[1]).max(1e-9); [d[0] / l, d[1] / l] }
fn smooth(t: f64) -> f64 { let t = t.clamp(0.0, 1.0); t * t * (3.0 - 2.0 * t) }

#[cfg(test)]
mod tests {
    use super::*;
    fn way() -> RailWay { RailWay::new(&[-3500.0, 60.0, 0.0, 400.0 + 700.0 * (0.5f64 / 1.4).tan(), 60.0, 700.0, 1200.0, 560.0, 190.0, 1500.0, 560.0, 0.0], 600.0) }
    /// the bend is the circle asked for, the line starts and ends where its nodes are, and every sample lies 2 m on
    #[test]
    fn laid_as_asked() {
        let w = way(); let p = w.place(4150.0); let x = 400.0 + 700.0 * (0.5f64 / 1.4).tan(); let c = [x - 700.0 * (500f64.atan2(1200.0 - x) * 0.5).tan(), 760.0]; assert!(((p[0] - c[0]).hypot(p[1] - c[1]) - 700.0).abs() < 0.1); assert!((p[3] * 700.0 - 1.0).abs() < 0.05, "{}", 1.0 / p[3]);
        assert!((w.radius[1] - 700.0).abs() < 0.5 && (w.radius[2] - 190.0).abs() < 0.5); let e = w.p.last().unwrap(); assert!((e[0] - 1500.0).abs() < 1e-6 && (e[1] - 560.0).abs() < 1e-6 && (w.p[0][0] + 3500.0).abs() < 1e-6);
        for q in w.p.windows(2) { let d = (q[1][0] - q[0][0]).hypot(q[1][1] - q[0][1]); assert!((d - 2.0).abs() < 0.01, "{d}"); }
        let d = w.drive(10.0, 100.0); assert_eq!(d[3], 100.0); assert!(d.chunks_exact(4).any(|q| q[3] == 40.0) && d.chunks_exact(4).any(|q| q[3] == 75.0));
    }
    /// a point's nearest place on it, and back
    #[test]
    fn near_and_back() { let w = way(); for s in [3.0, 900.5, 4100.0, 4600.0] { let p = w.place(s); let (sn, cs) = p[2].sin_cos(); let n = w.near(p[0] + 5.0 * sn, p[1] - 5.0 * cs); assert!((n[0] - s).abs() < 0.2 && (n[1] - 5.0).abs() < 0.05, "{s}: {n:?}"); } }
    /// cut at the chunks and at the gaps, and nothing else lost
    #[test]
    fn a_service() {
        let w = RailWay::new(&[0.0, 0.0, 0.0, 3000.0, 0.0, 0.0], 600.0); assert_eq!(w.service(100.0, &[], &[]), vec![100.0 / 3.6, 24.0, 2976.0]); assert_eq!(w.service(100.0, &[], &[1500.0]), vec![100.0 / 3.6, 24.0, 1500.0, 2976.0]);
        assert_eq!(w.service(100.0, &[], &[2500.0, 600.0]), vec![100.0 / 3.6, 600.0, 2500.0]); assert_eq!(w.service(100.0, &[2000.0, 2012.0], &[600.0, 2500.0]), vec![100.0 / 3.6, 24.0, 600.0, 1976.0]);
        assert!(RailWay::new(&[0.0, 0.0, 0.0, 200.0, 0.0, 0.0], 600.0).service(100.0, &[], &[]).is_empty()); let v = way().service(100.0, &[], &[])[0] * 3.6; assert!(v < 100.0 && v > 30.0, "held to its bend: {v}");
    }
    #[test]
    fn runs_whole() {
        let w = way(); let r = w.runs(-5000.0, -5000.0, 500.0, 0.05, &[1000.0, 1012.0]); let (mut k, mut len, mut ends) = (0, 0.0, vec![]);
        while k < r.len() { let (ci, cj, n) = (r[k], r[k + 1], r[k + 2] as usize); let q: Vec<[f64; 2]> = r[k + 3..k + 3 + 2 * n].chunks_exact(2).map(|p| [-5000.0 + (ci as f64 + 0.5) * 500.0 + p[0] as f64 * 0.05, -5000.0 + (cj as f64 + 0.5) * 500.0 + p[1] as f64 * 0.05]).collect();
            for p in &q { assert!((p[0] + 5000.0 - ci as f64 * 500.0 - 250.0).abs() <= 250.06 && (p[1] + 5000.0 - cj as f64 * 500.0 - 250.0).abs() <= 250.06); } len += q.windows(2).map(|w| (w[1][0] - w[0][0]).hypot(w[1][1] - w[0][1])).sum::<f64>(); ends.push((q[0], *q.last().unwrap())); k += 3 + 2 * n; }
        assert!((len - (w.len - 12.0)).abs() < 0.6, "{len} of {}", w.len); assert_eq!(ends.windows(2).filter(|e| (e[0].1[0] - e[1].0[0]).hypot(e[0].1[1] - e[1].0[1]) > 0.2).count(), 1);
    }
    /// the city's samples: the same places, and a bend of 300 m found as one with its limit
    #[test]
    fn along_the_citys() {
        let mut q: Vec<[i32; 2]> = vec![]; for i in 0..400 { let s = i as f64 * 4.0; let (x, y) = if s < 600.0 { (s, 0.0) } else if s < 900.0 { let a = (s - 600.0) / 300.0; (600.0 + 300.0 * a.sin(), 300.0 - 300.0 * a.cos()) } else { let r = s - 900.0; (600.0 + 300.0 * 1f64.sin() + r * 1f64.cos(), 300.0 - 300.0 * 1f64.cos() + r * 1f64.sin()) }; q.push([(x * 100.0).round() as i32, (y * 100.0).round() as i32]); }
        let (dx, dy): (Vec<i32>, Vec<i32>) = q.windows(2).map(|w| (w[1][0] - w[0][0], w[1][1] - w[0][1])).unzip(); let w = RailWay::along(0.0, 0.0, &dx, &dy, 0.01, 4.0); assert_eq!(w.length(), 1596.0); let p = w.place(750.0); assert!((p[0] - 600.0 - 300.0 * 0.5f64.sin()).abs() < 0.05); assert_eq!(w.arcs.len(), 1); assert!((1.0 / w.arcs[0][2] - 300.0).abs() < 12.0, "{:?}", w.arcs);
        let d = w.drive(10.0, 100.0); assert_eq!((d[3], d[4 * 75 + 3], d[4 * 150 + 3]), (100.0, 50.0, 100.0)); let n = w.near(p[0], p[1]); assert!((n[0] - 750.0).abs() < 0.1);
    }
    /// corners too near each other share what there is, and nodes on top of each other or a line of one do not break it
    #[test]
    fn odd_nodes() { let w = RailWay::new(&[0.0, 0.0, 0.0, 50.0, 0.0, 700.0, 50.0, 50.0, 700.0, 100.0, 50.0, 0.0], 600.0); assert!(w.radius[1] < 50.0 && w.p.iter().all(|p| p[0].is_finite() && p[1].is_finite())); for n in [&[5.0, 5.0, 0.0][..], &[5.0, 5.0, 0.0, 5.0, 5.0, 0.0], &[0.0, 0.0, 0.0, 9.0, 0.0, 0.0, 0.0, 0.0, 0.0]] { let w = RailWay::new(n, 600.0); assert!(w.p.iter().all(|p| p[0].is_finite() && p[1].is_finite()) && w.place(3.0)[0].is_finite()); let _ = w.runs(-5000.0, -5000.0, 500.0, 0.05, &[]); } }
}
