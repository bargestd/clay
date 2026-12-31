//! What the mall's shaders asked again at every pixel, worked out once: how far in the sun comes, and the noise its stuffs are drawn with (30 Dec 2026, tools/perf/ablate.mjs:
//! 2.2 and 1.5 ms of High's frame in the main walkway).
use super::*;
fn smooth(a: f32, b: f32, x: f32) -> f32 { let t = ((x - a) / (b - a)).clamp(0.0, 1.0); t * t * (3.0 - 2.0 * t) }
/// the shaders' own hash of a cell (src/mall/material.ts mh)
fn hash(x: f32, y: f32) -> f32 {
    let f = |v: f32| v - v.floor(); let mut q = [f(x * 0.1031), f(y * 0.1031), f(x * 0.1031)]; let d = q[0] * (q[1] + 33.33) + q[1] * (q[2] + 33.33) + q[2] * (q[0] + 33.33); for v in &mut q { *v += d; } f((q[0] + q[1]) * q[2])
}
/// a square of cells, `n` a side, that joins on itself: each one's own value and those of the next along, the next up and the one past both, so one read draws the noise between them
#[wasm_bindgen]
pub fn noise_tile(n: usize) -> Vec<u8> {
    let v = |i: usize, j: usize| (hash((i % n) as f32, (j % n) as f32) * 255.0 + 0.5) as u8; let mut o = Vec::with_capacity(n * n * 4);
    for j in 0..n { for i in 0..n { o.extend([v(i, j), v(i + 1, j), v(i, j + 1), v(i + 1, j + 1)]); } } o
}
#[wasm_bindgen]
impl Mall {
    /// how much of the sun may come to a place (src/mall/place.ts mallOpen, with the city's shadows): all under the open court, none 14 m in from it, and by the ways out
    pub fn open_at(&self, x: f32, y: f32) -> f32 {
        let r = &self.court_ring; let n = r.len(); let area: f32 = (0..n).map(|i| { let (a, b) = (r[i], r[(i + 1) % n]); a[0] * b[1] - b[0] * a[1] }).sum(); let s = area.signum();
        let d = (0..n).map(|i| { let (a, b) = (r[i], r[(i + 1) % n]); let v = [b[0] - a[0], b[1] - a[1]]; let l = v[0].hypot(v[1]).max(1e-6); (s * v[1] * (x - a[0]) - s * v[0] * (y - a[1])) / l }).fold(-1e9, f32::max);
        self.gates.chunks_exact(4).fold(1.0 - smooth(10.0, 14.0, d), |k, g| {
            let l = (g[2] - g[0]).hypot(g[3] - g[1]).max(1e-6); let c = [(g[0] + g[2]) * 0.5, (g[1] + g[3]) * 0.5]; let mut o = [(g[3] - g[1]) / l, (g[0] - g[2]) / l]; if o[0] * (c[0] + 10.0) + o[1] * (c[1] - 15.0) < 0.0 { o = [-o[0], -o[1]]; }
            let v = [x - c[0], y - c[1]]; let (out, by) = (v[0] * o[0] + v[1] * o[1], (v[1] * o[0] - v[0] * o[1]).abs()); if by <= l * 0.5 + 2.0 && out <= 8.0 { k.max(smooth(-9.0, -7.0, out)) } else { k }
        })
    }
    /// that, over a square of the plan from (`x`, `y`), `side` m, as `n` bytes a side
    pub fn open_field(&self, n: usize, x: f32, y: f32, side: f32) -> Vec<u8> {
        let s = side / n as f32; let mut o = Vec::with_capacity(n * n); for j in 0..n { for i in 0..n { o.push((self.open_at(x + (i as f32 + 0.5) * s, y + (j as f32 + 0.5) * s) * 255.0 + 0.5) as u8); } } o
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn the_sun_comes_in_from_the_court_and_by_the_ways_out() {
        let m = Mall::new(vec![], vec![], vec![], &[-10., 0., 10., 0., 10., 20., -10., 20.], &[-400., 0., -399., 0., -399., 1.], vec![], vec![], vec![], vec![-4., 100., 4., 100.], vec![]);
        assert_eq!(m.open_at(0.0, 10.0), 1.0, "under the sky"); assert_eq!(m.open_at(18.0, 10.0), 1.0, "8 m in"); assert!((m.open_at(22.0, 10.0) - 0.5).abs() < 1e-4, "half way to none"); assert_eq!(m.open_at(26.0, 10.0), 0.0);
        assert_eq!(m.open_at(0.0, 95.0), 1.0, "in by the gate"); assert_eq!(m.open_at(0.0, 90.0), 0.0); assert_eq!(m.open_at(7.0, 98.0), 0.0, "beside it");
        let f = m.open_field(64, -64.0, -14.0, 128.0); assert_eq!((f[12 * 64 + 32], f[0]), (255, 0));
    }
    #[test]
    fn the_noise_tile_joins_on_itself() {
        let n = 64; let t = noise_tile(n); let v = |i: usize, j: usize, k: usize| t[(j * n + i) * 4 + k];
        for j in 0..n { for i in 0..n { assert_eq!(v(i, j, 1), v((i + 1) % n, j, 0)); assert_eq!(v(i, j, 2), v(i, (j + 1) % n, 0)); assert_eq!(v(i, j, 3), v((i + 1) % n, (j + 1) % n, 0)); } }
        let mean = t.iter().map(|&b| b as f32).sum::<f32>() / t.len() as f32; assert!((mean - 127.5).abs() < 4.0, "{mean}");
    }
}
