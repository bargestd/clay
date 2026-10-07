//! Accra Flight geometry kernels (WebAssembly).
//!
//! M0 holds the building-extrusion kernel used for the TypeScript-vs-wasm A/B: terrain-sampled bases, walls with
//! metre-space facade UVs, earcut roofs with courtyards. It mirrors `src/gen/kernelTs.ts` line for line so the
//! comparison measures the runtime, not the algorithm. M5 adds the straight skeleton and roof builders here.

use earcut::Earcut;
use wasm_bindgen::prelude::*;

struct Grid {
    data: Vec<u16>,
    w: usize,
    h: usize,
    x0: f64,
    y0: f64,
    x1: f64,
    y1: f64,
    res: f64,
}

impl Grid {
    #[inline]
    fn sample(&self, x: f64, y: f64) -> f64 {
        let mut fx = (x - self.x0) / self.res - 0.5;
        let mut fy = (self.y1 - y) / self.res - 0.5;
        fx = fx.clamp(0.0, self.w as f64 - 1.001);
        fy = fy.clamp(0.0, self.h as f64 - 1.001);
        let i = fx as usize;
        let j = fy as usize;
        let tx = fx - i as f64;
        let ty = fy - j as f64;
        let o = j * self.w + i;
        let a = &self.data;
        (a[o] as f64 * (1.0 - tx) + a[o + 1] as f64 * tx) * (1.0 - ty)
            + (a[o + self.w] as f64 * (1.0 - tx) + a[o + self.w + 1] as f64 * tx) * ty
    }
}

#[wasm_bindgen]
pub struct Extruder {
    detail: Grid,
    ring: Grid,
    h_offset: f64,
    h_step: f64,
    pos: Vec<f32>,
    uv: Vec<f32>,
    idx: Vec<u32>,
    earcut: Earcut<f64>,
    tris: Vec<u32>,
    flat: Vec<[f64; 2]>,
    holes: Vec<u32>,
    ring_buf: Vec<f64>,
}

#[wasm_bindgen]
impl Extruder {
    #[wasm_bindgen(constructor)]
    #[allow(clippy::too_many_arguments)]
    pub fn new(detail: &[u16], dw: usize, dh: usize, dbounds: &[f64], dres: f64,
               ring: &[u16], rw: usize, rh: usize, rbounds: &[f64], rres: f64, h_offset: f64, h_step: f64) -> Extruder {
        let g = |data: &[u16], w, h, b: &[f64], res| Grid { data: data.to_vec(), w, h, x0: b[0], y0: b[1], x1: b[2], y1: b[3], res };
        Extruder {
            detail: g(detail, dw, dh, dbounds, dres),
            ring: g(ring, rw, rh, rbounds, rres),
            h_offset, h_step,
            pos: Vec::new(), uv: Vec::new(), idx: Vec::new(),
            earcut: Earcut::new(), tris: Vec::new(), flat: Vec::new(), holes: Vec::new(), ring_buf: Vec::new(),
        }
    }

    #[inline]
    fn height_at(&self, x: f64, y: f64) -> f64 {
        let d = &self.detail;
        let g = if x >= d.x0 && x <= d.x1 && y >= d.y0 && y <= d.y1 { d } else { &self.ring };
        self.h_offset + g.sample(x, y) * self.h_step
    }

    /// Extrude every building of a chunk. Returns the vertex count; read buffers with positions()/uvs()/indices().
    #[allow(clippy::too_many_arguments)]
    pub fn extrude(&mut self, rings: &[u8], ring_len: &[u16], verts: &[i32], heights_dm: &[u16], ox: f64, oy: f64, quant: f64) -> u32 {
        self.pos.clear();
        self.uv.clear();
        self.idx.clear();
        let mut r = 0usize; // ring cursor
        let mut v = 0usize; // vertex cursor (pairs)
        for (b, &nr) in rings.iter().enumerate() {
            let nr = nr as usize;
            let h = (heights_dm[b] as f64 / 10.0).max(2.5);
            // outer ring, counter-clockwise
            let n0 = ring_len[r] as usize;
            self.ring_buf.clear();
            let (mut sx, mut sy) = (0.0, 0.0);
            for k in 0..n0 {
                let x = ox + verts[(v + k) * 2] as f64 * quant;
                let y = oy + verts[(v + k) * 2 + 1] as f64 * quant;
                self.ring_buf.push(x);
                self.ring_buf.push(y);
                sx += x;
                sy += y;
            }
            let mut a2 = 0.0;
            for k in 0..n0 {
                let k2 = (k + 1) % n0;
                a2 += self.ring_buf[2 * k] * self.ring_buf[2 * k2 + 1] - self.ring_buf[2 * k2] * self.ring_buf[2 * k + 1];
            }
            if a2 < 0.0 {
                reverse(&mut self.ring_buf, n0);
            }
            let (cx, cy) = (sx / n0 as f64, sy / n0 as f64);
            let g = self.height_at(cx, cy);
            let mut gmin = g;
            for k in 0..n0 {
                gmin = gmin.min(self.height_at(self.ring_buf[2 * k], self.ring_buf[2 * k + 1]));
            }
            let yt = g + h;
            let yb = gmin - 0.6;
            // walls for every ring
            let mut vv = v;
            for rr in 0..nr {
                let n = ring_len[r + rr] as usize;
                let mut rx: Vec<f64> = Vec::new();
                let src: &[f64] = if rr == 0 {
                    &self.ring_buf
                } else {
                    for k in 0..n {
                        rx.push(ox + verts[(vv + k) * 2] as f64 * quant);
                        rx.push(oy + verts[(vv + k) * 2 + 1] as f64 * quant);
                    }
                    let mut a = 0.0;
                    for k in 0..n {
                        let k2 = (k + 1) % n;
                        a += rx[2 * k] * rx[2 * k2 + 1] - rx[2 * k2] * rx[2 * k + 1];
                    }
                    if a > 0.0 {
                        reverse(&mut rx, n);
                    }
                    &rx
                };
                let w0 = (self.pos.len() / 3) as u32;
                let mut u = 0.0f64;
                for k in 0..=n {
                    let kk = k % n;
                    if k > 0 {
                        let pk = k - 1;
                        u += ((src[2 * kk] - src[2 * pk]).powi(2) + (src[2 * kk + 1] - src[2 * pk + 1]).powi(2)).sqrt();
                    }
                    let (x, y) = (src[2 * kk], src[2 * kk + 1]);
                    self.pos.extend_from_slice(&[x as f32, yb as f32, -y as f32, x as f32, yt as f32, -y as f32]);
                    self.uv.extend_from_slice(&[u as f32, (yb - g) as f32, u as f32, (yt - g) as f32]);
                }
                for k in 0..n as u32 {
                    let b0 = w0 + 2 * k;
                    self.idx.extend_from_slice(&[b0, b0 + 2, b0 + 3, b0, b0 + 3, b0 + 1]);
                }
                vv += n;
            }
            // flat roof with courtyards
            self.flat.clear();
            self.holes.clear();
            let base = (self.pos.len() / 3) as u32;
            for k in 0..n0 {
                let (x, y) = (self.ring_buf[2 * k], self.ring_buf[2 * k + 1]);
                self.flat.push([x, y]);
                self.pos.extend_from_slice(&[x as f32, yt as f32, -y as f32]);
                self.uv.extend_from_slice(&[0.0, (yt - g) as f32]);
            }
            let mut hv = v + n0;
            for rr in 1..nr {
                self.holes.push(self.flat.len() as u32);
                let n = ring_len[r + rr] as usize;
                for k in 0..n {
                    let x = ox + verts[(hv + k) * 2] as f64 * quant;
                    let y = oy + verts[(hv + k) * 2 + 1] as f64 * quant;
                    self.flat.push([x, y]);
                    self.pos.extend_from_slice(&[x as f32, yt as f32, -y as f32]);
                    self.uv.extend_from_slice(&[0.0, (yt - g) as f32]);
                }
                hv += n;
            }
            self.earcut.earcut(self.flat.iter().copied(), &self.holes, &mut self.tris);
            for t in self.tris.chunks_exact(3) {
                let (a, bb, c) = (base + t[0], base + t[1], base + t[2]);
                // wind to face +Y
                let ax = self.pos[a as usize * 3];
                let az = self.pos[a as usize * 3 + 2];
                let cyv = (self.pos[bb as usize * 3 + 2] - az) * (self.pos[c as usize * 3] - ax)
                    - (self.pos[bb as usize * 3] - ax) * (self.pos[c as usize * 3 + 2] - az);
                if cyv >= 0.0 { self.idx.extend_from_slice(&[a, bb, c]); } else { self.idx.extend_from_slice(&[a, c, bb]); }
            }
            for rr in 0..nr {
                v += ring_len[r + rr] as usize;
            }
            r += nr;
        }
        (self.pos.len() / 3) as u32
    }

    pub fn positions(&self) -> Vec<f32> { self.pos.clone() }
    pub fn uvs(&self) -> Vec<f32> { self.uv.clone() }
    pub fn indices(&self) -> Vec<u32> { self.idx.clone() }
    pub fn index_count(&self) -> u32 { self.idx.len() as u32 }
}

fn reverse(a: &mut [f64], n: usize) {
    for k in 0..n / 2 {
        let o = n - 1 - k;
        a.swap(2 * k, 2 * o);
        a.swap(2 * k + 1, 2 * o + 1);
    }
}
