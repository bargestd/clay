//! The waves' height at a place, as the shaders draw them (gpuocean's vendor/chain.js sampleWaveLevel, sampleWaveHeight):
//! the sum over the layers of five scrolled copies of a noise that repeats, one height field a copy.

/// numbers a layer: dx, dz, 1 / tile, amplitude, scroll u, v (vendor/ocean.js layerCache)
pub const LAYER: usize = 6;
pub const COPIES: usize = 5;
/// the most layers there can be (vendor/ocean.js MAX_LAYERS)
pub const MAX_LAYERS: usize = 8;

/// the noise: COPIES fields of size x size heights
pub struct Noise {
    pub size: usize,
    pub heights: Vec<f32>,
}
impl Noise {
    pub fn new(size: usize) -> Self { Noise { size, heights: vec![0.0; size * size * COPIES] } }
}

/// what scrolls: a copy's offset u, v and weight; the layers in use
#[derive(Clone)]
pub struct Waves {
    pub copies: [f64; COPIES * 4],
    pub layers: [f64; MAX_LAYERS * LAYER],
    pub n: usize,
}

#[inline(always)]
fn bilinear(t: &[f32], size: usize, u: f64, v: f64) -> f64 {
    let s = size as f64;
    let x = (u - u.floor()) * s;
    let y = (v - v.floor()) * s;
    let (xf, yf) = (x.floor(), y.floor());
    // (u - floor(u) can round up to 1: the remainder, a comparison here, not a division)
    let wrap = |i: usize| if i >= size { i - size } else { i };
    let (x0, y0) = (wrap(xf as usize), wrap(yf as usize));
    let (x1, y1) = (wrap(x0 + 1), wrap(y0 + 1));
    let (fx, fy) = (x - xf, y - yf);
    let at = |i: usize, j: usize| t[j * size + i] as f64;
    let a = at(x0, y0) * (1.0 - fx) + at(x1, y0) * fx;
    let b = at(x0, y1) * (1.0 - fx) + at(x1, y1) * fx;
    a * (1.0 - fy) + b * fy
}

/// where the sums run two numbers at once: the machine's own two-wide instructions (the same sums in the same order as `bilinear`, bit for bit)
#[cfg(target_arch = "wasm32")]
#[inline(always)]
fn pairs(heights: &[f32], size: usize, copies: &[f64; COPIES * 4], u0: f64, v0: f64) -> f64 {
    use core::arch::wasm32::*;
    let (n2, last) = (size * size, size - 1);
    assert!(size.is_power_of_two() && heights.len() == n2 * COPIES);
    let (at, s, one) = (f64x2(u0, v0), f64x2_splat(size as f64), f64x2_splat(1.0));
    let mut sh = 0.0;
    for k in 0..COPIES {
        let c = &copies[k * 4..k * 4 + 4];
        let p = f64x2_add(at, f64x2(c[0], c[1]));
        let p = f64x2_mul(f64x2_sub(p, f64x2_floor(p)), s);
        let whole = f64x2_floor(p);
        let f = f64x2_sub(p, whole);
        let cell = i32x4_trunc_sat_f64x2_zero(whole);
        let (x0, y0) = (i32x4_extract_lane::<0>(cell) as usize & last, i32x4_extract_lane::<1>(cell) as usize & last);
        let (x1, y1) = ((x0 + 1) & last, (y0 + 1) & last);
        // SAFETY: each of the four is under `size` and k under COPIES: all under n2 * COPIES, the length asserted above
        let h = |x: usize, y: usize| unsafe { *heights.get_unchecked(k * n2 + y * size + x) as f64 };
        let (fx, fy) = (f64x2_splat(f64x2_extract_lane::<0>(f)), f64x2_extract_lane::<1>(f));
        // (the rows y0 and y1, each between its two)
        let r = f64x2_add(f64x2_mul(f64x2(h(x0, y0), h(x0, y1)), f64x2_sub(one, fx)), f64x2_mul(f64x2(h(x1, y0), h(x1, y1)), fx));
        sh += c[2] * (f64x2_extract_lane::<0>(r) * (1.0 - fy) + f64x2_extract_lane::<1>(r) * fy);
    }
    sh
}

/// how much of a layer is left in a mesh with cells `cell` m wide
pub fn held(l: &[f64], size: usize, cell: f64) -> f64 { 1.0 - crate::bed::smooth(2.0, 6.0, cell * l[2] * size as f64) }

impl Waves {
    pub fn new() -> Self { Waves { copies: [0.0; COPIES * 4], layers: [0.0; MAX_LAYERS * LAYER], n: 0 } }
    pub fn set(&mut self, copies: &[f64], layers: &[f64], n: usize) {
        self.copies.copy_from_slice(&copies[..COPIES * 4]);
        self.n = n.min(MAX_LAYERS);
        self.layers[..self.n * LAYER].copy_from_slice(&layers[..self.n * LAYER]);
    }

    /// the height (m) at (x, z) in the local frame the layers' scrolls are for
    pub fn height(&self, noise: &Noise, x: f64, z: f64) -> f64 { self.height_in(noise, x, z, 0.0) }
    /// the same as a mesh with cells `cell` m wide draws it: a layer too short for it is faded out (ocean.wgsl sampleWaves `att`)
    pub fn height_in(&self, noise: &Noise, x: f64, z: f64, cell: f64) -> f64 {
        // (a texel's height stands in its middle, as the shaders read the picture of it. Read from its corner the waves lay half a texel off the drawn ones,
        // 0.45 m along the longest, 26 Dec 2026)
        let (n2, half) = (noise.size * noise.size, 0.5 / noise.size as f64);
        let mut sum = 0.0;
        for l in self.layers[..self.n * LAYER].chunks_exact(LAYER) {
            let held = held(l, noise.size, cell);
            if held <= 0.0 { continue; }
            let u0 = (x * l[0] + z * l[1]) * l[2] + l[4] - half;
            let v0 = (-x * l[1] + z * l[0]) * l[2] + l[5] - half;
            #[cfg(target_arch = "wasm32")]
            if noise.size.is_power_of_two() { sum += held * l[3] * pairs(&noise.heights, noise.size, &self.copies, u0, v0); continue; }
            let mut sh = 0.0;
            for k in 0..COPIES {
                let c = &self.copies[k * 4..k * 4 + 4];
                sh += c[2] * bilinear(&noise.heights[k * n2..(k + 1) * n2], noise.size, u0 + c[0], v0 + c[1]);
            }
            sum += held * l[3] * sh;
        }
        sum
    }
}
