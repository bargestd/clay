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

impl Waves {
    pub fn new() -> Self { Waves { copies: [0.0; COPIES * 4], layers: [0.0; MAX_LAYERS * LAYER], n: 0 } }
    pub fn set(&mut self, copies: &[f64], layers: &[f64], n: usize) {
        self.copies.copy_from_slice(&copies[..COPIES * 4]);
        self.n = n.min(MAX_LAYERS);
        self.layers[..self.n * LAYER].copy_from_slice(&layers[..self.n * LAYER]);
    }

    /// the height (m) at (x, z) in the local frame the layers' scrolls are for
    pub fn height(&self, noise: &Noise, x: f64, z: f64) -> f64 {
        let n2 = noise.size * noise.size;
        let mut sum = 0.0;
        for l in self.layers[..self.n * LAYER].chunks_exact(LAYER) {
            let u0 = (x * l[0] + z * l[1]) * l[2] + l[4];
            let v0 = (-x * l[1] + z * l[0]) * l[2] + l[5];
            let mut sh = 0.0;
            for k in 0..COPIES {
                let c = &self.copies[k * 4..k * 4 + 4];
                sh += c[2] * bilinear(&noise.heights[k * n2..(k + 1) * n2], noise.size, u0 + c[0], v0 + c[1]);
            }
            sum += l[3] * sh;
        }
        sum
    }
}
