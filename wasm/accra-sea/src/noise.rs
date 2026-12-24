//! The noise gpuocean's waves, ripples and foam scroll, made once at load: src/render/gpuocean/vendor/noise.js in Rust, line for
//! line where the order of the sums decides the last bit (tools/sea/framecheck.mjs lays the two side by side). There it was a
//! fifth of a second of the page's own thread at every start, and what it had worked with stayed in the page; here the water
//! worker makes it and is ended (src/render/gpuocean/pictures.ts).
//!
//! - gravity waves: five fields, each with its waves lying a few degrees another way: height, sideways shift, the two slopes;
//! - ripples: one field, the same every way round;
//! - the pattern foam is worn away by, with its smaller copies.
#![cfg(feature = "wasm")]
use crate::js;
use wasm_bindgen::prelude::*;

const N: usize = 256;
const ANGLES: [f64; 5] = [-10.0, -5.0, 0.0, 5.0, 10.0];
const SEEDS: [u32; 5] = [23456, 45678, 12345, 34567, 56789];

/// mulberry32, as the script has it
struct Rnd(u32);
impl Rnd {
    fn next(&mut self) -> f64 {
        self.0 = self.0.wrapping_add(0x6d2b79f5);
        let mut t = self.0;
        t = (t ^ (t >> 15)).wrapping_mul(t | 1);
        t ^= t.wrapping_add((t ^ (t >> 7)).wrapping_mul(t | 61));
        (t ^ (t >> 14)) as f64 / 4294967296.0
    }
    fn plate(&mut self) -> Vec<f32> { (0..N * N).map(|_| (self.next() * 2.0 - 1.0) as f32).collect() }
}

/// a half float: what is smaller than the smallest normal one is 0, what is larger than the largest is that (vendor/gpu.js floatToHalf)
fn half(v: f32) -> u16 {
    let bits = v.to_bits();
    let sign = ((bits >> 16) & 0x8000) as u16;
    let e = ((bits >> 23) & 0xff) as i32 - 112;
    if e <= 0 { return sign; }
    if e >= 31 { return sign | 0x7bff; }
    sign | (e as u16) << 10 | ((bits & 0x7fffff) >> 13) as u16
}

/// the transform along the columns of a plate, all of them a row at a time (one after another they are the same sums, bit for bit)
fn columns(re: &mut [f64], im: &mut [f64], inverse: bool) {
    let mut j = 0;
    for i in 1..N {
        let mut bit = N >> 1;
        while j & bit != 0 { j ^= bit; bit >>= 1; }
        j ^= bit;
        if i < j {
            let (a, b) = re.split_at_mut(j * N);
            a[i * N..i * N + N].swap_with_slice(&mut b[..N]);
            let (a, b) = im.split_at_mut(j * N);
            a[i * N..i * N + N].swap_with_slice(&mut b[..N]);
        }
    }
    let mut len = 2;
    while len <= N {
        let ang = if inverse { 2.0 } else { -2.0 } * std::f64::consts::PI / len as f64;
        let (wr, wi) = (ang.cos(), ang.sin());
        for i in (0..N).step_by(len) {
            let (mut cr, mut ci) = (1.0f64, 0.0f64);
            for j in 0..len >> 1 {
                let (a, b) = ((i + j) * N, (i + j + (len >> 1)) * N);
                let (ra, rb) = re.split_at_mut(b);
                let (ia, ib) = im.split_at_mut(b);
                let (ra, rb, ia, ib) = (&mut ra[a..a + N], &mut rb[..N], &mut ia[a..a + N], &mut ib[..N]);
                for x in 0..N {
                    let tr = rb[x] * cr - ib[x] * ci;
                    let ti = rb[x] * ci + ib[x] * cr;
                    rb[x] = ra[x] - tr;
                    ib[x] = ia[x] - ti;
                    ra[x] += tr;
                    ia[x] += ti;
                }
                let t = cr * wr - ci * wi;
                ci = cr * wi + ci * wr;
                cr = t;
            }
        }
        len <<= 1;
    }
    if inverse { for v in re.iter_mut().chain(im) { *v /= N as f64; } }
}
fn turned(f: &mut [f64]) { for y in 0..N { for x in 0..y { f.swap(y * N + x, x * N + y); } } }
/// along the rows, then along the columns
fn fft2d(re: &mut [f64], im: &mut [f64], inverse: bool) {
    turned(re); turned(im);
    columns(re, im, inverse);
    turned(re); turned(im);
    columns(re, im, inverse);
}

/// the filter 5 a^|k| - 4 a^(2|k|) + a^(3|k|) as a function of the wave's number
struct Transfer { d: [f64; 3], c: [f64; 3], gain: f64 }
const COEFFS: [f64; 3] = [5.0, -4.0, 1.0];
impl Transfer {
    fn new(sigma: f64) -> Self {
        let a = (-1.0 / sigma).exp();
        // (a ** k of the script, whose last bit is not always the product's)
        let d = [a, a.powf(2.0), a.powf(3.0)];
        let mut gain = 0.0;
        for k in 0..3 { gain += COEFFS[k] * (1.0 + d[k]) / (1.0 - d[k]); }
        Transfer { d, c: std::array::from_fn(|k| COEFFS[k] * (1.0 - d[k] * d[k])), gain }
    }
    fn at(&self, cw: f64) -> f64 {
        let mut num = 0.0;
        for k in 0..3 { let d = self.d[k]; num += self.c[k] / (1.0 - 2.0 * d * cw + d * d); }
        num / self.gain
    }
}

/// one of the five: its height, its sideways shift, that shift's spread
fn gravity(seed: u32, angle: f64) -> (Vec<f32>, Vec<f32>, f64) {
    const M: usize = N * N;
    let mut re: Vec<f64> = Rnd(seed).plate().iter().map(|&v| v as f64).collect();
    let mut im = vec![0.0f64; M];
    fft2d(&mut re, &mut im, false);
    let (ca, sa) = (angle.cos(), angle.sin());
    let (near, wide, cross) = (Transfer::new(3.0), Transfer::new(9.0), Transfer::new(14.0));
    let (mut dre, mut dim) = (vec![0.0f64; M], vec![0.0f64; M]);
    let w = |k: usize| 2.0 * std::f64::consts::PI * (if k > N / 2 { k as f64 - N as f64 } else { k as f64 }) / N as f64;
    for ky in 0..N {
        let wy = w(ky);
        for kx in 0..N {
            let (i, wx) = (ky * N + kx, w(kx));
            let along = wx * ca + wy * sa;
            let over = -wx * sa + wy * ca;
            let c = along.cos();
            let g = (near.at(c) - wide.at(c)) * cross.at(over.cos());
            let (hr, hi) = (re[i] * g, im[i] * g);
            re[i] = hr;
            im[i] = hi;
            // the sum along the way they travel; the filter is 0 at along = 0 twice over, so nothing grows without end
            let (ar, ai) = (1.0 - c, along.sin());
            let m = ar * ar + ai * ai;
            if m > 1e-12 {
                dre[i] = (hr * ar + hi * ai) / m;
                dim[i] = (hi * ar - hr * ai) / m;
            } else {
                re[i] = 0.0;
                im[i] = 0.0;
            }
        }
    }
    fft2d(&mut re, &mut im, true);
    fft2d(&mut dre, &mut dim, true);
    let mut h: Vec<f32> = re.iter().map(|&v| v as f32).collect();
    let sigma = (square(&h) / M as f64).sqrt();
    for v in &mut h { *v = (*v as f64 / sigma) as f32; }
    let d: Vec<f32> = dre.iter().map(|&v| (v / sigma) as f32).collect();
    let sd = (square(&d) / M as f64).sqrt();
    (h, d, sd)
}
fn square(f: &[f32]) -> f64 { let mut s = 0.0; for &v in f { s += v as f64 * v as f64; } s }

fn slopes(h: &[f32]) -> (Vec<f32>, Vec<f32>) {
    let (mut hx, mut hy) = (vec![0f32; N * N], vec![0f32; N * N]);
    for y in 0..N {
        let (up, down, row) = (((y + N - 1) % N) * N, ((y + 1) % N) * N, y * N);
        for x in 0..N {
            hx[row + x] = ((h[row + (x + 1) % N] as f64 - h[row + (x + N - 1) % N] as f64) * 0.5) as f32;
            hy[row + x] = ((h[down + x] as f64 - h[up + x] as f64) * 0.5) as f32;
        }
    }
    (hx, hy)
}
/// how many waves of the most there are lie along a side
fn waves_a_tile(h: &[f32], hx: &[f32]) -> f64 {
    let (mut a, mut b) = (0.0, 0.0);
    for (&v, &g) in h.iter().zip(hx) { a += v as f64 * v as f64; b += g as f64 * g as f64; }
    N as f64 * (b / a).sqrt() / (2.0 * std::f64::consts::PI)
}
fn texels(out: &mut Vec<u16>, r: &[f32], g: Option<&[f32]>, b: &[f32], a: &[f32]) {
    for i in 0..N * N { out.extend_from_slice(&[half(r[i]), g.map_or(0, |g| half(g[i])), half(b[i]), half(a[i])]); }
}

/// a line of a plate made soft: three one-pole filters each way (their sum is near a bell), the line taken round
fn soft_line(line: &[f32; N], out: &mut [f32; N], sigma: f64) {
    let a = (-1.0 / sigma).exp();
    let decays = [a, a * a, a * a * a];
    let mut tmp = [0f32; N];
    out.fill(0.0);
    let mut gain = 0.0;
    for k in 0..3 {
        let (decay, coeff) = (decays[k], COEFFS[k]);
        gain += coeff * (1.0 + decay) / (1.0 - decay);
        let mut s = 0.0f64;
        for &v in line { s = s * decay + v as f64; }
        for (t, &v) in tmp.iter_mut().zip(line) { s = s * decay + v as f64; *t = s as f32; }
        s = 0.0;
        for &v in line.iter().rev() { s = s * decay + v as f64; }
        for (t, &v) in tmp.iter_mut().zip(line).rev() { s = s * decay + v as f64; *t = (*t as f64 + s) as f32; }
        for i in 0..N { out[i] = (out[i] as f64 + coeff * (tmp[i] as f64 - line[i] as f64)) as f32; }
    }
    for v in out { *v = (*v as f64 / gain) as f32; }
}
fn soft(src: &[f32], sigma: f64) -> Vec<f32> {
    let mut f = src.to_vec();
    let (mut line, mut out) = ([0f32; N], [0f32; N]);
    for y in 0..N { line.copy_from_slice(&f[y * N..y * N + N]); soft_line(&line, &mut out, sigma); f[y * N..y * N + N].copy_from_slice(&out); }
    for x in 0..N {
        for y in 0..N { line[y] = f[y * N + x]; }
        soft_line(&line, &mut out, sigma);
        for y in 0..N { f[y * N + x] = out[y]; }
    }
    f
}
/// what lies between two sizes, its spread 1
fn band(src: &[f32], small: f64, large: f64) -> Vec<f32> {
    let (mut a, b) = (soft(src, small), soft(src, large));
    for (a, b) in a.iter_mut().zip(b) { *a = (*a as f64 - b as f64) as f32; }
    let sigma = (square(&a) / a.len() as f64).sqrt();
    for v in &mut a { *v = (*v as f64 / sigma) as f32; }
    a
}

/// all of it at once, each part handed over once
#[wasm_bindgen]
pub struct SeaNoiseMade { gravity: Vec<u16>, heights: Vec<f32>, ripples: Vec<u16>, ripple_height: Vec<f32>, pattern: Vec<u16>, numbers: [f64; 4] }
#[wasm_bindgen]
impl SeaNoiseMade {
    #[wasm_bindgen(constructor)]
    #[allow(clippy::new_without_default)]
    pub fn new() -> SeaNoiseMade {
        let (mut all, mut heights) = (Vec::with_capacity(5 * N * N * 4), Vec::with_capacity(5 * N * N));
        let mut made: Vec<_> = ANGLES.iter().zip(SEEDS).map(|(a, s)| gravity(s, a * std::f64::consts::PI / 180.0)).collect();
        // (one number for the shift's slope serves all five: every shift is over the straight one's spread)
        let sigma = made[2].2;
        let mut waves = 0.0;
        for (k, (h, d, _)) in made.iter_mut().enumerate() {
            for v in d.iter_mut() { *v = (*v as f64 / -sigma) as f32; }
            let (hx, hy) = slopes(h);
            if k == 2 { waves = waves_a_tile(h, &hx); }
            texels(&mut all, h, Some(d), &hx, &hy);
            heights.extend_from_slice(h);
        }
        drop(made);
        let h = band(&Rnd(54321).plate(), 2.0, 6.0);
        let (hx, hy) = slopes(&h);
        let mut ripples = Vec::with_capacity(N * N * 4);
        texels(&mut ripples, &h, None, &hx, &hy);
        SeaNoiseMade { gravity: all, heights, numbers: [N as f64, waves, -1.0 / sigma, waves_a_tile(&h, &hx)], ripples, ripple_height: h, pattern: pattern() }
    }
    /// the side of them all (texels); the gravity waves along it, and their shift's slope a texel; the ripples along it
    pub fn numbers(&self) -> Vec<f64> { self.numbers.to_vec() }
    /// rgba16float, the five one after another
    pub fn gravity(&mut self) -> Vec<u16> { std::mem::take(&mut self.gravity) }
    /// their heights alone, for what samples them on this side (lib.rs SeaNoise)
    pub fn heights(&mut self) -> Vec<f32> { std::mem::take(&mut self.heights) }
    pub fn ripples(&mut self) -> Vec<u16> { std::mem::take(&mut self.ripples) }
    pub fn ripple_height(&mut self) -> Vec<f32> { std::mem::take(&mut self.ripple_height) }
    /// rgba16float, red alone, with its smaller copies behind it
    pub fn pattern(&mut self) -> Vec<u16> { std::mem::take(&mut self.pattern) }
}

/// how thick foam lies: a web of bubbles (the lines where foam gathers) and clumps, every density of it
fn pattern() -> Vec<u16> {
    let mut rnd = Rnd(777);
    let web = band(&rnd.plate(), 2.0, 6.0);
    let mid = band(&rnd.plate(), 3.0, 9.0);
    let fine = band(&rnd.plate(), 1.0, 2.5);
    let mut cur: Vec<f32> = (0..N * N).map(|i| {
        let w = js::max(0.0, 1.0 - 1.2 * (web[i] as f64).abs());
        js::min(js::max(0.55 * w * w + 0.25 + 0.18 * mid[i] as f64 + 0.12 * fine[i] as f64, 0.0), 1.0) as f32
    }).collect();
    let (mut out, mut s) = (Vec::with_capacity(N * N * 16 / 3 + 8), N);
    loop {
        for &v in &cur { out.extend_from_slice(&[half(v), 0, 0, 0]); }
        if s == 1 { return out; }
        let h = s / 2;
        cur = (0..h * h).map(|k| {
            let o = 2 * (k / h) * s + 2 * (k % h);
            ((cur[o] as f64 + cur[o + 1] as f64 + cur[o + s] as f64 + cur[o + s + 1] as f64) / 4.0) as f32
        }).collect();
        s = h;
    }
}
