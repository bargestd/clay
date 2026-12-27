//! A face as the shader reads it (src/render/signs/material.ts): four inks (red, white, yellow, black, laid in that order on
//! the plate's ground colour), a channel each. Level 0 holds each ink's signed distance (0.5 at its edge, SPREAD texels
//! either way), so its edges stay sharp however near the eye comes; every coarser level holds how much of the texel the
//! ink covers, so thin strokes fade into their true average far off and never vanish or fatten, as a distance's own mips do.
//!
//! The drawing comes in at SS times the layer's size, its edges anti-aliased; the distance is Felzenszwalb and
//! Huttenlocher's exact transform, begun from the coverage at the edges (as Mapbox's tiny-sdf does), which puts the edge
//! within a quarter of a texel (1.5 mm on a direction board).
use wasm_bindgen::prelude::*;

/// texels either side of an edge that a distance spans (src/render/signs/material.ts reads the same)
pub const SPREAD: f32 = 4.0;
pub const SS: usize = 2;
const FAR: f32 = 1e12;

#[wasm_bindgen]
pub struct Face {
    w: usize,
    h: usize,
    /// the drawing's coverage, an ink after another, SS times the layer's size
    cov: Vec<f32>,
    out: Vec<u8>,
    // scratch
    a: Vec<f32>,
    b: Vec<f32>,
    f: Vec<f32>,
    v: Vec<u32>,
    z: Vec<f32>,
}

/// the squared distance of every cell of a line of `n`, `step` apart from `at`, in place
fn edt1(g: &mut [f32], at: usize, step: usize, n: usize, f: &mut [f32], v: &mut [u32], z: &mut [f32]) {
    for i in 0..n {
        f[i] = g[at + i * step];
    }
    let mut k = 0usize;
    v[0] = 0;
    z[0] = -FAR;
    z[1] = FAR;
    for q in 1..n {
        let fq = f[q] + (q * q) as f32;
        let mut s;
        loop {
            let r = v[k] as usize;
            s = (fq - f[r] - (r * r) as f32) / (2 * (q - r)) as f32;
            if s > z[k] || k == 0 {
                break;
            }
            k -= 1;
        }
        if s > z[k] {
            k += 1;
        }
        v[k] = q as u32;
        z[k] = if k == 0 { -FAR } else { s };
        z[k + 1] = FAR;
    }
    k = 0;
    for q in 0..n {
        while z[k + 1] < q as f32 {
            k += 1;
        }
        let r = v[k] as usize;
        let d = q as f32 - r as f32;
        g[at + q * step] = d * d + f[r];
    }
}

#[wasm_bindgen]
impl Face {
    #[wasm_bindgen(constructor)]
    pub fn new(w: u32, h: u32) -> Face {
        let (w, h) = (w as usize, h as usize);
        let (dw, dh) = (w * SS, h * SS);
        let m = dw.max(dh) + 1;
        Face { w, h, cov: vec![0.0; dw * dh * 4], out: Vec::new(), a: vec![0.0; dw * dh], b: vec![0.0; dw * dh], f: vec![0.0; m], v: vec![0; m], z: vec![0.0; m + 1] }
    }

    /// ink `k`'s drawing (0 red, 1 white, 2 yellow, 3 black): a canvas's pixels, its alpha what the ink covers
    pub fn ink(&mut self, k: usize, rgba: &[u8]) {
        let n = self.w * self.h * SS * SS;
        for (c, p) in self.cov[k * n..(k + 1) * n].iter_mut().zip(rgba.chunks_exact(4)) {
            *c = p[3] as f32 * (1.0 / 255.0);
        }
    }

    /// The layer with all its mips, the finest first, RGBA8
    pub fn bake(&mut self) -> Vec<u8> {
        let (w, h, dw, dh) = (self.w, self.h, self.w * SS, self.h * SS);
        let n = dw * dh;
        self.out.clear();
        self.out.resize(w * h * 4, 0);
        // the coverage at the layer's own size, for the coarser levels
        let mut lv = vec![0.0f32; w * h * 4];
        for k in 0..4 {
            let cov = &self.cov[k * n..(k + 1) * n];
            let any = cov.iter().any(|&c| c > 0.0);
            if any {
                for (i, &c) in cov.iter().enumerate() {
                    let d = 0.5 - c;
                    self.a[i] = if c >= 1.0 { 0.0 } else if c <= 0.0 { FAR } else { d.max(0.0) * d.max(0.0) };
                    self.b[i] = if c >= 1.0 { FAR } else if c <= 0.0 { 0.0 } else { (-d).max(0.0) * (-d).max(0.0) };
                }
                for g in [&mut self.a, &mut self.b] {
                    for x in 0..dw {
                        edt1(g, x, dw, dh, &mut self.f, &mut self.v, &mut self.z);
                    }
                    for y in 0..dh {
                        edt1(g, y * dw, 1, dw, &mut self.f, &mut self.v, &mut self.z);
                    }
                }
            }
            for y in 0..h {
                for x in 0..w {
                    let (mut d, mut c) = (0.0, 0.0);
                    for j in 0..SS {
                        for i in 0..SS {
                            let q = (y * SS + j) * dw + x * SS + i;
                            c += cov[q];
                            if any {
                                d += self.b[q].sqrt() - self.a[q].sqrt();
                            }
                        }
                    }
                    let q = (y * w + x) * 4 + k;
                    lv[q] = c / (SS * SS) as f32;
                    // (metres of texels: the drawn pixels' mean distance over SS)
                    let t = if any { 0.5 + d / (SS * SS * SS) as f32 / (2.0 * SPREAD) } else { 0.0 };
                    self.out[q] = (t.clamp(0.0, 1.0) * 255.0 + 0.5) as u8;
                }
            }
        }
        let (mut pw, mut ph) = (w, h);
        while pw > 1 || ph > 1 {
            let (nw, nh) = ((pw / 2).max(1), (ph / 2).max(1));
            let mut nx = vec![0.0f32; nw * nh * 4];
            for y in 0..nh {
                for x in 0..nw {
                    let (x0, y0) = (x * pw / nw, y * ph / nh);
                    let (x1, y1) = (((x + 1) * pw / nw).max(x0 + 1), ((y + 1) * ph / nh).max(y0 + 1));
                    let s = 1.0 / ((x1 - x0) * (y1 - y0)) as f32;
                    for yy in y0..y1 {
                        for xx in x0..x1 {
                            for k in 0..4 {
                                nx[(y * nw + x) * 4 + k] += lv[(yy * pw + xx) * 4 + k] * s;
                            }
                        }
                    }
                }
            }
            self.out.extend(nx.iter().map(|&c| (c.clamp(0.0, 1.0) * 255.0 + 0.5) as u8));
            lv = nx;
            (pw, ph) = (nw, nh);
        }
        std::mem::take(&mut self.out)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// a disc of white, against the disc's own distance
    #[test]
    fn a_disc_is_as_far_as_it_is() {
        let (w, h) = (64usize, 48usize);
        let mut f = Face::new(w as u32, h as u32);
        let (dw, dh) = (w * SS, h * SS);
        let (cx, cy, r) = (30.3f32 * SS as f32, 22.7f32 * SS as f32, 14.2f32 * SS as f32);
        let mut px = vec![0u8; dw * dh * 4];
        for y in 0..dh {
            for x in 0..dw {
                let d = r - ((x as f32 + 0.5 - cx).hypot(y as f32 + 0.5 - cy));
                px[(y * dw + x) * 4 + 3] = ((d + 0.5).clamp(0.0, 1.0) * 255.0) as u8;
            }
        }
        f.ink(1, &px);
        let o = f.bake();
        let mut worst = 0.0f32;
        for y in 0..h {
            for x in 0..w {
                let d = 14.2 - ((x as f32 + 0.5 - 30.3).hypot(y as f32 + 0.5 - 22.7));
                if d.abs() < 3.0 {
                    let g = (o[(y * w + x) * 4 + 1] as f32 / 255.0 - 0.5) * 2.0 * SPREAD;
                    worst = worst.max((g - d).abs());
                }
                assert_eq!(o[(y * w + x) * 4], 0);
            }
        }
        assert!(worst < 0.3, "off by {worst} texels");
        // the coarsest texel is the drawing's mean
        let m = o[o.len() - 3] as f32 / 255.0;
        let want = std::f32::consts::PI * 14.2 * 14.2 / (w * h) as f32;
        assert!((m - want).abs() < 0.03, "{m} {want}");
    }
}
