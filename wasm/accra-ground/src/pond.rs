//! A lake or a slow river let into flat ground (src/render/water/lakes.ts, the Water pack): from its outline, or its line and width, the
//! hole it leaves in the ground, the bed that falls away from its bank, and the sheet its water lies in. All three are one grid of
//! distances to the bank read three ways, so they meet to the millimetre. Made when the water is drawn or reshaped, never in a frame.
use wasm_bindgen::prelude::*;

/// the bed and the water go on under the ground this far past the bank (m, or two steps of the grid), so no gap shows from low down
const PAST: f32 = 1.5;
/// the most places the distance is worked out at
const MOST: f64 = 400_000.0;

#[wasm_bindgen]
pub struct Pond { bed: Vec<f32>, bed_n: Vec<f32>, bed_i: Vec<u32>, hole: Vec<f32>, water_i: Vec<u32> }

#[wasm_bindgen]
impl Pond {
    /// `line`: x east, y north, one after another; `width` over 0: a river along them, else they are an outline. `depth` of the bed under
    /// the ground, `slope` how steeply it falls from the bank, `level` the water's height (all from the ground, m; the level is negative)
    #[wasm_bindgen(constructor)]
    pub fn new(line: &[f64], width: f64, depth: f64, slope: f64, level: f64, ground: f64) -> Pond {
        let mut o = Pond { bed: vec![], bed_n: vec![], bed_i: vec![], hole: vec![], water_i: vec![] };
        let p: Vec<[f64; 2]> = line.chunks_exact(2).map(|q| [q[0], q[1]]).collect();
        let river = width > 0.0;
        if p.len() < if river { 2 } else { 3 } { return o; }
        let half = width * 0.5;
        let (mut a, mut b) = ([f64::INFINITY; 2], [f64::NEG_INFINITY; 2]);
        for q in &p { for k in 0..2 { a[k] = a[k].min(q[k] - half); b[k] = b[k].max(q[k] + half); } }
        let span = (b[0] - a[0]).max(b[1] - a[1]);
        let mut step = if river { (width / 16.0).clamp(0.25, 4.0) } else { (span / 110.0).clamp(0.3, 8.0) };
        step = step.max(((b[0] - a[0] + 8.0 * step) * (b[1] - a[1] + 8.0 * step) / MOST).sqrt());
        let past = (PAST as f64).max(step * 2.0);
        let (x0, y0) = (a[0] - past - step, a[1] - past - step);
        let (nx, ny) = (((b[0] - x0 + past) / step).ceil() as usize + 2, ((b[1] - y0 + past) / step).ceil() as usize + 2);
        // how far each place is from the bank, less than nothing in the water
        let far = |x: f64, y: f64| -> f64 {
            let (mut d, mut inside) = (f64::INFINITY, false);
            for k in if river { 1 } else { 0 }..p.len() {
                let (u, v) = (p[(k + p.len() - 1) % p.len()], p[k]);
                let (ex, ey, wx, wy) = (v[0] - u[0], v[1] - u[1], x - u[0], y - u[1]);
                let t = ((wx * ex + wy * ey) / (ex * ex + ey * ey).max(1e-9)).clamp(0.0, 1.0);
                let (dx, dy) = (wx - t * ex, wy - t * ey);
                d = d.min(dx * dx + dy * dy);
                if (u[1] > y) != (v[1] > y) && x < u[0] + (y - u[1]) / (v[1] - u[1]) * ex { inside = !inside; }
            }
            let d = d.sqrt();
            if river { d - half } else if inside { -d } else { d }
        };
        let mut sd = vec![0f32; nx * ny];
        for j in 0..ny { for i in 0..nx { sd[j * nx + i] = far(x0 + i as f64 * step, y0 + j as f64 * step) as f32; } }
        let at = |i: usize, j: usize| sd[j.min(ny - 1) * nx + i.min(nx - 1)];
        // (steep at the bank, easing to level at the bottom; just under the ground past it)
        let fall = |s: f32| -> f32 { if s >= 0.0 { -0.02 - s * 0.05 } else { let d = depth.max(0.05) as f32; -0.02 - (d - 0.02).max(0.03) * (1.0 - (-(-s) * slope as f32 / d).exp()) } };
        let mut of = vec![u32::MAX; nx * ny];
        let past = past as f32;
        for j in 0..ny - 1 { for i in 0..nx - 1 {
            let c = [j * nx + i, j * nx + i + 1, (j + 1) * nx + i + 1, (j + 1) * nx + i];
            let s = c.map(|k| sd[k]);
            if s.iter().all(|&v| v > past) { continue; }
            for &k in &c { if of[k] == u32::MAX {
                of[k] = (o.bed.len() / 3) as u32;
                let (ci, cj) = (k % nx, k / nx);
                o.bed.extend([(x0 + ci as f64 * step) as f32, ground as f32 + fall(sd[k]), -(y0 + cj as f64 * step) as f32]);
                let w = 2.0 * step as f32;
                let gx = (fall(at(ci + 1, cj)) - fall(at(ci.saturating_sub(1), cj))) / w;
                let gy = (fall(at(ci, cj + 1)) - fall(at(ci, cj.saturating_sub(1)))) / w;
                let l = (gx * gx + gy * gy + 1.0).sqrt();
                o.bed_n.extend([-gx / l, 1.0 / l, gy / l]);
            } }
            let v = c.map(|k| of[k]);
            let quad = [v[0], v[1], v[2], v[0], v[2], v[3]];
            o.bed_i.extend(quad);
            if s.iter().any(|&v| fall(v) < level as f32) { o.water_i.extend(quad); }
            // the hole: the cell cut along the bank
            if s.iter().any(|&v| v < 0.0) {
                let q = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)].map(|(i, j)| [x0 + i as f64 * step, y0 + j as f64 * step]);
                let mut cut: Vec<[f64; 2]> = Vec::with_capacity(6);
                for k in 0..4 {
                    let n = (k + 1) % 4;
                    if s[k] < 0.0 { cut.push(q[k]); }
                    if (s[k] < 0.0) != (s[n] < 0.0) { let t = (s[k] / (s[k] - s[n])) as f64; cut.push([q[k][0] + (q[n][0] - q[k][0]) * t, q[k][1] + (q[n][1] - q[k][1]) * t]); }
                }
                for k in 1..cut.len().saturating_sub(1) { for r in [cut[0], cut[k], cut[k + 1]] { o.hole.extend([r[0] as f32, ground as f32, -r[1] as f32]); } }
            }
        } }
        o
    }
    pub fn bed(&self) -> Vec<f32> { self.bed.clone() }
    pub fn normals(&self) -> Vec<f32> { self.bed_n.clone() }
    pub fn faces(&self) -> Vec<u32> { self.bed_i.clone() }
    /// its corners are the bed's: the page lays them at the water's level
    pub fn water(&self) -> Vec<u32> { self.water_i.clone() }
    pub fn hole(&self) -> Vec<f32> { self.hole.clone() }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn area(p: &Pond) -> f64 { p.hole.chunks_exact(9).map(|t| { let t: Vec<f64> = t.iter().map(|&v| v as f64).collect(); 0.5 * ((t[3] - t[0]) * (t[8] - t[2]) - (t[6] - t[0]) * (t[5] - t[2])).abs() }).sum() }
    #[test]
    fn a_square_lake_and_a_straight_river() {
        let p = Pond::new(&[0.0, 0.0, 40.0, 0.0, 40.0, 30.0, 0.0, 30.0], 0.0, 3.0, 0.5, -0.3, 0.0);
        assert!((area(&p) - 1200.0).abs() < 3.0, "{}", area(&p));
        let low = p.bed.chunks_exact(3).map(|v| v[1]).fold(0.0, f32::min);
        assert!(low < -2.5 && low > -3.05, "{low}");
        assert!(p.bed.chunks_exact(3).all(|v| v[1] < 0.0) && !p.water_i.is_empty() && p.water_i.len() <= p.bed_i.len());
        // (every face looks up)
        for t in p.bed_i.chunks_exact(3) { let v = |k: usize| { let a = t[k] as usize * 3; [p.bed[a], p.bed[a + 2]] }; let (a, b, c) = (v(0), v(1), v(2)); assert!((b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]) > 0.0); }
        let r = Pond::new(&[0.0, 0.0, 100.0, 0.0], 8.0, 1.5, 0.6, -0.3, 0.0);
        assert!((area(&r) - (800.0 + std::f64::consts::PI * 16.0)).abs() < 4.0, "{}", area(&r));
        assert!(Pond::new(&[0.0, 0.0, 1.0, 0.0], 0.0, 1.0, 0.5, -0.3, 0.0).bed.is_empty());
    }
}
