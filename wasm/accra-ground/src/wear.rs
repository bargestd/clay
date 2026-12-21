//! The grass worn by tyres (src/render/grassWear.ts; 21 Dec 2026, Kobina: "Can't we optimize the wear map rust port?
//! ... Ts cannot objectively beat wasm like that"). The map is a byte a texel (wear), 256 texels a side at a quarter of a
//! metre, and it lives here: the texture is sent from this memory as it is, the worn segments are written here by the
//! page as they come and stamped in one call a frame (or a whole re-lay in one), and only the rows touched are sent.
//! The 20 Dec port that lost to the TypeScript (0.26 against 0.22 ms for 2,000 segments) took one call a segment.
//!
//! Each texel is as the TypeScript made it (removed 21 Dec; its loop is the test's `plain` below): a segment's capsule, deepest
//! on its line, the deepest stamp a texel has had kept. The rows are clipped to the stretch of the segment within reach
//! of each, so the texels tested are about those near the line, not its whole box, and a texel takes no root or division
//! (a texel at an exact half may round the other way from the TypeScript: one step in 255, test below).
use wasm_bindgen::prelude::*;

/// texels a side, and metres a texel
pub const N: usize = 256;
const TEXEL: f64 = 0.25;
/// 1 / TEXEL (a power of two: the same bits as dividing)
const PER_M: f64 = 4.0;
/// worn segments held for one stamp: six numbers each (ax, az, bx, bz, width, strength; three.js x, z)
pub const SEGS: usize = 4096;

#[wasm_bindgen]
pub struct Wear {
    data: Vec<u8>,
    segs: Vec<f64>,
    row0: i32,
    row1: i32,
}

/// JavaScript's Math.round (half up), for the same bytes as the TypeScript
#[inline]
fn js_round(x: f64) -> f64 {
    let f = x.floor();
    if x - f >= 0.5 { f + 1.0 } else { f }
}

#[wasm_bindgen]
impl Wear {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Wear { Wear { data: vec![0; N * N], segs: vec![0.0; SEGS * 6], row0: 0, row1: N as i32 - 1 } }

    /// the map (N x N bytes), for the texture to be sent from
    pub fn data_ptr(&self) -> *const u8 { self.data.as_ptr() }
    /// where the page writes the segments to stamp (SEGS x 6 numbers)
    pub fn segs_ptr(&mut self) -> *mut f64 { self.segs.as_mut_ptr() }
    pub fn segs_cap(&self) -> u32 { SEGS as u32 }

    /// the first and last row written since `sent` (first past last: none)
    pub fn row0(&self) -> i32 { self.row0 }
    pub fn row1(&self) -> i32 { self.row1 }
    pub fn sent(&mut self) { self.row0 = N as i32; self.row1 = -1; }

    /// no wear: every texel 0, every row to send
    pub fn clear(&mut self) {
        self.data.fill(0);
        self.row0 = 0;
        self.row1 = N as i32 - 1;
    }

    /// The first `n` segments written at `segs_ptr` stamped into the map, whose west and north edges are (x0, z0); the
    /// rows written since the last call, to send (first * 65536 + last + 1; 0 for none), and they are then forgotten
    pub fn stamp(&mut self, n: u32, x0: f64, z0: f64) -> u32 {
        let n = (n as usize).min(SEGS);
        for s in 0..n {
            let g = &self.segs[s * 6..s * 6 + 6];
            let (ax, az, bx, bz, width, strength) = (g[0], g[1], g[2], g[3], g[4], g[5]);
            let (rows, r0, r1) = stamp_one(&mut self.data, x0, z0, ax, az, bx, bz, width, strength);
            if rows {
                self.row0 = self.row0.min(r0);
                self.row1 = self.row1.max(r1);
            }
        }
        let out = if self.row1 >= self.row0 { (self.row0 as u32) << 16 | (self.row1 as u32 + 1) } else { 0 };
        self.sent();
        out
    }
}

impl Default for Wear { fn default() -> Self { Self::new() } }

/// One segment into the map; whether any row was in reach, and the first and last
#[allow(clippy::too_many_arguments)]
#[inline]
fn stamp_one(d: &mut [u8], x0: f64, z0: f64, ax: f64, az: f64, bx: f64, bz: f64, width: f64, strength: f64) -> (bool, i32, i32) {
    let r = width * 0.5 + TEXEL * 0.5;
    let v = js_round(strength * 255.0);
    let top = N as f64 - 1.0;
    let i0 = ((ax.min(bx) - r - x0) * PER_M).floor().max(0.0);
    let i1 = ((ax.max(bx) + r - x0) * PER_M).floor().min(top);
    let j0 = ((az.min(bz) - r - z0) * PER_M).floor().max(0.0);
    let j1 = ((az.max(bz) + r - z0) * PER_M).floor().min(top);
    if i0 > i1 || j0 > j1 { return (false, 0, 0); }
    let (dx, dz) = (bx - ax, bz - az);
    let l2 = (dx * dx + dz * dz).max(1e-6);
    // (once a segment, not a texel: the reciprocals, and the depth over the square of the reach, so no root or division
    // is taken a texel)
    let (il2, r2) = (1.0 / l2, r * r);
    let ir2 = 1.0 / r2;
    // (the rows' stretch is widened a texel either way, so a reciprocal here changes no texel tested)
    let idz = 1.0 / dz;
    let (i0, i1, j0, j1) = (i0 as usize, i1 as usize, j0 as usize, j1 as usize);
    for j in j0..=j1 {
        let pz = z0 + (j as f64 + 0.5) * TEXEL;
        // (the stretch of the segment within r of this row, and r either side of it: no texel outside is reached)
        let (xa, xb) = if dz.abs() < 1e-9 {
            if (az - pz).abs() > r { continue; }
            (ax.min(bx), ax.max(bx))
        } else {
            let (ta, tb) = ((pz - r - az) * idz, (pz + r - az) * idz);
            let (lo, hi) = (ta.min(tb).max(0.0), ta.max(tb).min(1.0));
            if lo > hi { continue; }
            let (xl, xh) = (ax + dx * lo, ax + dx * hi);
            (xl.min(xh), xl.max(xh))
        };
        let a = (((xa - r - x0) * PER_M).floor() - 1.0).max(i0 as f64) as usize;
        let b = (((xb + r - x0) * PER_M).floor() + 1.0).min(i1 as f64) as usize;
        if a > b { continue; }
        let (oz, ez) = (pz - az, (pz - az) * dz);
        let row = &mut d[j * N + a..=j * N + b];
        let mut px = x0 + (a as f64 + 0.5) * TEXEL;
        for t in row.iter_mut() {
            let ox = px - ax;
            px += TEXEL;
            let u = ((ox * dx + ez) * il2).clamp(0.0, 1.0);
            let (qx, qz) = (dx * u - ox, dz * u - oz);
            let q2 = qx * qx + qz * qz;
            if q2 >= r2 { continue; }
            // (Math.round of a positive number: half up)
            let w = (v * (1.0 - q2 * ir2) + 0.5).floor();
            if w > *t as f64 { *t = w as u8; }
        }
    }
    (true, j0 as i32, j1 as i32)
}

#[cfg(test)]
mod tests {
    use super::*;

    /// the TypeScript's loop, over the whole box (grassWear.ts GrassWearTs.add), a byte a texel
    #[allow(clippy::too_many_arguments)]
    fn plain(d: &mut [u8], x0: f64, z0: f64, ax: f64, az: f64, bx: f64, bz: f64, width: f64, strength: f64) {
        let r = width * 0.5 + TEXEL * 0.5;
        let v = js_round(strength * 255.0);
        let i0 = ((ax.min(bx) - r - x0) / TEXEL).floor().max(0.0) as i64;
        let i1 = ((ax.max(bx) + r - x0) / TEXEL).floor().min(N as f64 - 1.0) as i64;
        let j0 = ((az.min(bz) - r - z0) / TEXEL).floor().max(0.0) as i64;
        let j1 = ((az.max(bz) + r - z0) / TEXEL).floor().min(N as f64 - 1.0) as i64;
        if i0 > i1 || j0 > j1 { return; }
        let (dx, dz) = (bx - ax, bz - az);
        let l2 = (dx * dx + dz * dz).max(1e-6);
        for j in j0..=j1 {
            let pz = z0 + (j as f64 + 0.5) * TEXEL;
            for i in i0..=i1 {
                let px = x0 + (i as f64 + 0.5) * TEXEL;
                let u = (((px - ax) * dx + (pz - az) * dz) / l2).max(0.0).min(1.0);
                let (qx, qz) = (ax + dx * u - px, az + dz * u - pz);
                let e = (qx * qx + qz * qz).sqrt() / r;
                if e >= 1.0 { continue; }
                let k = j as usize * N + i as usize;
                let w = js_round(v * (1.0 - e * e));
                if w > d[k] as f64 { d[k] = w as u8; }
            }
        }
    }

    #[test]
    fn clipped_rows_are_the_whole_box() {
        let (mut a, mut w) = (vec![0u8; N * N], Wear::new());
        let (x0, z0) = (-32.0, -32.0);
        let mut seed = 7u32;
        let mut rnd = || { seed ^= seed << 13; seed ^= seed >> 17; seed ^= seed << 5; seed as f64 / 4294967296.0 };
        let mut n = 0;
        for _ in 0..3000 {
            let (ax, az) = (rnd() * 70.0 - 35.0, rnd() * 70.0 - 35.0);
            let (l, t) = (rnd() * 1.5, rnd() * 6.283);
            // (some level, some upright, some no longer than a point)
            let (bx, bz) = match n % 5 { 0 => (ax + l, az), 1 => (ax, az + l), 2 => (ax, az), _ => (ax + l * t.cos(), az + l * t.sin()) };
            let (width, strength) = (0.1 + rnd() * 0.5, rnd());
            plain(&mut a, x0, z0, ax, az, bx, bz, width, strength);
            w.segs[n * 6..n * 6 + 6].copy_from_slice(&[ax, az, bx, bz, width, strength]);
            n += 1;
            if n == SEGS { w.stamp(n as u32, x0, z0); n = 0; }
        }
        w.stamp(n as u32, x0, z0);
        assert!(a.iter().filter(|&&b| b > 0).count() > 10000);
        // (no root or division a texel, so a texel may round the other way at an exact half: at most one step in 255)
        let (mut off, mut most) = (0, 0);
        for (x, y) in a.iter().zip(&w.data) { let e = (*x as i32 - *y as i32).abs(); if e > 0 { off += 1; } most = most.max(e); }
        println!("texels off {off} of {}, by at most {most}", a.iter().filter(|&&b| b > 0).count());
        assert!(most <= 1 && off * 1000 < a.len());
    }
}
