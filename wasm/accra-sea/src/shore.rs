//! The shore as the surf sees it: how far off it every place in the sea is, and what it is like there (is there a bar or
//! a gap in it, how much of the swell comes in, how early).
pub use crate::bed::{noise, Shore, SHIFT};
use crate::bed::{smooth, Beach, NEAR, REACH};

/// where a value is unknown yet
const FAR: f32 = 1e9;

/// the signed distance to the waterline over the whole coast grid (m, + on land), row by row from the north: what is
/// stored near the shore as it is, and out to sea from there on the way to the nearest shore, its corners rounded more the
/// further out, as waves bend round to a coast and lose its small bays. `rows`, `data`: CoastGrid's (terrainSampler.ts)
pub fn field(rows: &[i32], data: &[f32], w: usize, h: usize, res: f32) -> Vec<f32> {
    const KEEP: f32 = 45.0;
    // (the stored distance past `KEEP` is not trusted: it is what the pipeline stopped at, 150 m, over much of it)
    let mut d = vec![0.0f32; w * h];
    let mut open = vec![false; w * h];
    for j in 0..h {
        let r = &rows[j * 4..j * 4 + 4];
        let (i0, i1, o, sign) = (r[0] as usize, r[1] as usize, r[2] as usize, r[3]);
        let some = i1 > i0;
        for i in 0..w {
            let k = j * w + i;
            let v = if some && i >= i0 && i < i1 { data[o + (i - i0) * 4] }
                else if sign & (if some && i >= i1 { 2 } else { 1 }) != 0 { -FAR } else { FAR };
            if v < -KEEP { open[k] = true; d[k] = FAR; } else if v > KEEP * 4.0 { d[k] = 4096.0; } else { d[k] = v; }
        }
    }
    // ---- the way there: |grad| = 1 from the known band out, by sweeps in the four orders (depths positive here)
    let get = |d: &[f32], open: &[bool], k: usize| if open[k] { d[k] } else if d[k] <= 0.0 { -d[k] } else { FAR };
    for sweep in 0..8 {
        let (fx, fy) = (sweep & 1 == 0, sweep & 2 == 0);
        for jj in 0..h {
            let j = if fy { jj } else { h - 1 - jj };
            for ii in 0..w {
                let i = if fx { ii } else { w - 1 - ii };
                let k = j * w + i;
                if !open[k] { continue; }
                let mut a = FAR;
                if i > 0 { a = a.min(get(&d, &open, k - 1)); }
                if i + 1 < w { a = a.min(get(&d, &open, k + 1)); }
                let mut b = FAR;
                if j > 0 { b = b.min(get(&d, &open, k - w)); }
                if j + 1 < h { b = b.min(get(&d, &open, k + w)); }
                let (lo, hi) = (a.min(b), a.max(b));
                if lo >= FAR { continue; }
                let v = if hi - lo >= res { lo + res } else { 0.5 * (lo + hi + (2.0 * res * res - (hi - lo) * (hi - lo)).sqrt()) };
                if v < d[k] { d[k] = v; }
            }
        }
    }
    // ---- rounded: a few hundred metres of sea off the coast, blended with their neighbours again and again
    let mut near: Vec<u32> = Vec::new();
    for j in 1..h - 1 { for i in 1..w - 1 { let k = j * w + i; if open[k] && d[k] < 700.0 { near.push(k as u32); } } }
    let mut next = vec![0.0f32; near.len()];
    for _ in 0..60 {
        for (n, &k) in next.iter_mut().zip(&near) {
            let k = k as usize;
            let mean = 0.25 * (get(&d, &open, k - 1) + get(&d, &open, k + 1) + get(&d, &open, k - w) + get(&d, &open, k + w));
            let t = ((d[k] - KEEP) / 220.0).clamp(0.0, 1.0);
            // (a neighbour on land has no distance out to sea: the texel is left)
            *n = if mean < FAR * 0.2 { d[k] + (mean - d[k]) * 0.9 * t } else { d[k] };
        }
        for (n, &k) in next.iter().zip(&near) { d[k as usize] = *n; }
    }
    for (v, o) in d.iter_mut().zip(&open) { if *o { *v = -v.min(4096.0); } }
    d
}

/// a grid of numbers over the coast: cells of `res` m from its north-west corner (x0 east, y1 north), their middles
pub struct Grid<'a, T> { pub data: &'a [T], pub w: usize, pub h: usize, pub x0: f64, pub y1: f64, pub res: f64 }
impl<T: Copy + Into<f64>> Grid<'_, T> {
    /// bilinear at (x, y north); None outside
    pub fn at(&self, x: f64, y: f64) -> Option<f64> {
        let (fx, fy) = ((x - self.x0) / self.res - 0.5, (self.y1 - y) / self.res - 0.5);
        if !(fx >= 0.0 && fy >= 0.0 && fx < self.w as f64 - 1.0 && fy < self.h as f64 - 1.0) { return None; }
        let (i, j) = (fx as usize, fy as usize);
        let (tx, ty) = (fx - i as f64, fy - j as f64);
        let v = |i: usize, j: usize| -> f64 { self.data[j * self.w + i].into() };
        Some((v(i, j) * (1.0 - tx) + v(i + 1, j) * tx) * (1.0 - ty) + (v(i, j + 1) * (1.0 - tx) + v(i + 1, j + 1) * tx) * ty)
    }
}

/// the beaches' shelf laid into a heightmap (`z`: 16-bit numbers, metres are `off` + n x `step`): from the surf's bed at the
/// shore (bed.rs) the bottom falls away over a kilometre as a shelf does, and goes over into the bed there was by two. Off
/// Labadi that one was a cliff: 5 m deep at 200 m, 23 at 300, 43 at 400, which stood under the horizon as a hard dark band.
/// `off_shore`: the distance to the waterline (field above); `calm`: how sheltered the water is (0..1; basins and lagoons
/// keep the bed they have). Returns the rows that changed
#[allow(clippy::too_many_arguments)]
pub fn shelf(z: &mut [u16], w: usize, x0: f64, y1: f64, res: f64, off: f64, step: f64, off_shore: &Grid<f32>, calm: Option<&Grid<f32>>, b: &Beach) -> (usize, usize) {
    let h = z.len() / w;
    let (mut a0, mut a1) = (h, 0);
    for j in 0..h {
        let y = y1 - (j as f64 + 0.5) * res;
        for i in 0..w {
            let x = x0 + (i as f64 + 0.5) * res;
            let Some(dw) = off_shore.at(x, y) else { continue };
            let s = -dw;
            if !(5.0..2000.0).contains(&s) { continue; }
            let was = off + z[j * w + i] as f64 * step;
            // (a harbour's floor is dug, whatever lay there)
            if let Some((k, d)) = b.floor(x, y).filter(|_| s >= NEAR && was < 0.5) {
                z[j * w + i] = ((was + (-d - was) * k - off) / step).round().clamp(0.0, 65535.0) as u16;
                a0 = a0.min(j); a1 = a1.max(j + 1);
                if k >= 0.999 { continue; }
            }
            let still = calm.and_then(|c| c.at(x, y)).unwrap_or(0.0);
            if still >= 0.999 { continue; }
            let was = off + z[j * w + i] as f64 * step;
            // (land stands where the distance is not to be trusted: an island, a pier's tip)
            if was > 0.5 && s > 40.0 { continue; }
            let mut to = if s < REACH { b.height(s, x, y) } else if s < 1000.0 { -b.bed.depth(s, 1.0) } else { -b.bed.depth(1000.0, 1.0) - (s - 1000.0) * 0.045 };
            // (banks and hollows on it, none by the surf)
            to *= 1.0 + (0.1 * noise(x, y, 420.0, 31) + 0.05 * noise(x, y, 170.0, 32)) * smooth(115.0, 320.0, s);
            // (where the sea was shallower than this further out, it stays so)
            to += (to.max(was) - to) * smooth(200.0, 400.0, s);
            let k = (1.0 - smooth(700.0, 2000.0, s)) * (1.0 - still);
            let n = ((was + (to - was) * k - off) / step).round().clamp(0.0, 65535.0) as u16;
            if n != z[j * w + i] { z[j * w + i] = n; a0 = a0.min(j); a1 = a1.max(j + 1); }
        }
    }
    (a0.min(a1), a1)
}

/// depth (as the root of its share of 64 m) and distance off the shore (2 m a step, 0 on land) of a heightmap's cells
#[allow(clippy::too_many_arguments)]
pub fn near(z: &[u16], w: usize, x0: f64, y1: f64, res: f64, off: f64, step: f64, off_shore: &Grid<f32>) -> Vec<u8> {
    let mut out = vec![0; z.len() * 2];
    for (k, (o, n)) in out.chunks_exact_mut(2).zip(z).enumerate() {
        let (i, j) = (k % w, k / w);
        let d = -(off + *n as f64 * step);
        let s = off_shore.at(x0 + (i as f64 + 0.5) * res, y1 - (j as f64 + 0.5) * res).map_or(4096.0, |dw| -dw);
        o[0] = ((d.max(0.0) / 64.0).sqrt() * 255.0 + 0.5).min(255.0) as u8;
        o[1] = (s.max(0.0) / 2.0 + 0.5).min(255.0) as u8;
    }
    out
}

/// the window of the map of places (the shaders'): cells a side and their size, m
pub const N: usize = 256;
pub const CELL: f64 = 8.0;

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn distances() {
        // a straight shore at row 20, land to the north; the band stored 3 texels either side, as the pipeline has it
        let (w, h, res) = (40usize, 120usize, 15.625f32);
        let (mut rows, mut data) = (vec![0i32; h * 4], Vec::new());
        for j in 0..h {
            let dw = (20.0 - j as f32) * res;
            rows[j * 4 + 2] = data.len() as i32;
            if dw.abs() < 150.0 { rows[j * 4 + 1] = w as i32; for _ in 0..w { data.extend([dw.clamp(-140.0, 140.0), 0.0, 0.0, 0.0]); } }
            else if dw < 0.0 { rows[j * 4 + 3] = 1; }
        }
        let d = field(&rows, &data, w, h, res);
        for j in [22usize, 30, 45, 60, 80] { let want = (20.0 - j as f32) * res; assert!((d[j * w + 20] - want).abs() < 0.5, "row {j}: {} for {want}", d[j * w + 20]); }
        assert!(d[5 * w + 3] > 0.0);
    }
    #[test]
    fn shelves() {
        // a coast along y = 0 with the sea to the south, 40 m deep all the way: the shelf laid on it
        let (w, h, res) = (64usize, 96usize, 31.25);
        let field: Vec<f32> = (0..200 * 400).map(|k| 200.0 - (k / 200) as f32 * 15.625).collect();
        let g = Grid { data: &field, w: 200, h: 400, x0: 0.0, y1: 200.0 + 7.8125, res: 15.625 };
        let (off, step) = (-100.0, 0.01);
        let mut z = vec![6000u16; w * h];
        let (a, b) = shelf(&mut z, w, 0.0, 100.0, res, off, step, &g, None, &Beach::default());
        let at = |j: usize| off + z[j * w + 20] as f64 * step;
        println!("rows {a} to {b}; {:?}", (3..80).step_by(4).map(|j| format!("{:.0} m out {:.1}", (j as f64 + 0.5) * res - 100.0, at(j))).collect::<Vec<_>>());
        assert_eq!(at(0), -40.0);
        assert!((at(8) + 4.6).abs() < 1.0 && (at(90) + 40.0).abs() < 0.02);
        for j in 5..95 { assert!((at(j + 1) - at(j)).abs() < 3.0, "row {j}"); }
    }
    #[test]
    fn gaps() {
        let s = Shore::default();
        let (mut low, n) = (0, 4000);
        for i in 0..n { if s.bar(9000.0 + i as f64 * 5.0, -5350.0).0 < 0.5 { low += 1; } }
        println!("a gap over {:.0}% of the shore", 100.0 * low as f64 / n as f64);
        assert!(low * 100 / n > 6 && low * 100 / n < 35);
    }
}
