//! The drawn waves lean: the sea's own waves carry the water at their crests forward and in their troughs back (ocean.wgsl sampleWaves `disp`, up to a
//! metre in the shallows), and the swell and the small waves that stand on it go with it. So what is drawn at a place is the height of another place,
//! half a metre off, and on a wave's slope that is 15 cm: swimmers and boats lay that much too deep or too high at times (25 Dec 2026).
//!
//! `back` says where the water drawn at a place came from. It is solved on a grid of `CELL` m, once a cell a step however many ask, and read between its
//! corners. The sideways noise is worked out here from the heights the page tells (accra-sea noise.rs `gravity`: the sum of the heights along the way
//! they travel), a field at a time.
use accra_sea::waves::{held, Noise, Waves, COPIES, LAYER};
use std::cell::Cell;

/// a cell of the grid the way back is solved on, m; how many it holds (a power of two); how often a corner is looked at again
const CELL: f64 = 1.5;
const HELD: usize = 4096;
const TURNS: usize = 3;
/// the way each of the five fields travels, degrees (noise.rs ANGLES)
const ANGLES: [f64; COPIES] = [-10.0, -5.0, 0.0, 5.0, 10.0];

#[derive(Clone, Copy, Default)]
struct Corner { key: u64, dx: f32, dz: f32 }

/// how the page draws them (vendor/ocean.js): choppiness, the lean of tall crests (x, z), 1 over the waves' height, their number in 1 m
#[derive(Clone, Copy, Default, PartialEq)]
pub struct Lean { pub chop: f64, pub x: f64, pub z: f64, pub amp: f64, pub k: f64 }

pub struct Sideways {
    pub lean: Lean,
    size: usize,
    /// field after field, as the heights are
    shifts: Vec<f32>,
    /// 1 over how much they shift, by the middle one, the other way round (noise.js: crests draw together)
    gain: f64,
    /// which fields are still to be worked out (a bit each)
    due: u32,
    held: Box<[Cell<Corner>]>,
    /// the step the corners are of
    step: u32,
}

impl Default for Sideways {
    fn default() -> Self {
        Sideways { lean: Lean::default(), size: 0, shifts: Vec::new(), gain: 0.0, due: 0, held: Vec::new().into_boxed_slice(), step: 1 }
    }
}

impl Sideways {
    /// a field of the heights has come
    pub fn field(&mut self, k: usize, size: usize) {
        if !size.is_power_of_two() { return; }
        if self.size != size { self.size = size; self.shifts = vec![0.0; size * size * COPIES]; self.due = 0; }
        self.due |= 1 << k;
    }
    /// one of the fields still due is worked out (some 10 ms: one a word from the page)
    pub fn work(&mut self, noise: &Noise) {
        if self.due == 0 || noise.size != self.size { return; }
        let (k, n) = (self.due.trailing_zeros() as usize, self.size * self.size);
        self.due &= self.due - 1;
        along(&noise.heights[k * n..(k + 1) * n], &mut self.shifts[k * n..(k + 1) * n], self.size, ANGLES[k].to_radians());
        if k == COPIES / 2 {
            let all: f64 = self.shifts[k * n..(k + 1) * n].iter().map(|v| (*v as f64).powi(2)).sum();
            self.gain = -1.0 / (all / n as f64).sqrt().max(1e-9);
        }
    }
    /// whether it is known how they lean
    pub fn on(&self) -> bool { self.due == 0 && self.size > 0 && self.lean.chop > 0.0 }
    /// the sea has gone on: what is held is of before
    pub fn fresh(&mut self) { self.step = self.step.wrapping_add(1).max(1); }

    /// the same the other way, for the checks: what the water that stands at (x, z) is carried by when it is drawn
    pub fn on_from(&self, w: &Waves, origin: [f64; 2], noise: &Noise, x: f64, z: f64, (share, deep, cell): (f64, f64, f64)) -> [f64; 2] {
        let (d, m) = (self.shift(w, noise, x - origin[0], z - origin[1], cell), self.much(share, deep));
        [d[0] * m, d[1] * m]
    }
    fn much(&self, share: f64, deep: f64) -> f64 { share * (1.0 / (self.lean.k * deep.max(0.05)).tanh()).clamp(1.0, 2.5) * accra_sea::bed::smooth(-0.1, 0.6, deep) }

    /// what the waves at (x, z), in the frame their scrolls are for, carry the water sideways there, in deep water and at their full height. `cell`: how
    /// wide the cells of the mesh are there (waves.rs held)
    fn shift(&self, w: &Waves, noise: &Noise, x: f64, z: f64, cell: f64) -> [f64; 2] {
        let (n2, s, m) = (self.size * self.size, self.size as f64, self.size - 1);
        // (a texel stands in its middle: waves.rs height_in)
        let half = 0.5 / s;
        let (mut dx, mut dz, mut h) = (0.0, 0.0, 0.0);
        for l in w.layers[..w.n * LAYER].chunks_exact(LAYER) {
            let held = held(l, self.size, cell);
            if held <= 0.0 { continue; }
            let (u0, v0) = ((x * l[0] + z * l[1]) * l[2] + l[4] - half, (-x * l[1] + z * l[0]) * l[2] + l[5] - half);
            let (mut side, mut up) = (0.0, 0.0);
            for k in 0..COPIES {
                let c = &w.copies[k * 4..k * 4 + 4];
                let (u, v) = (u0 + c[0], v0 + c[1]);
                let (u, v) = ((u - u.floor()) * s, (v - v.floor()) * s);
                let (i, j) = (u as usize, v as usize);
                let (fx, fy) = (u - i as f64, v - j as f64);
                let (i0, j0, i1, j1) = (i & m, j & m, (i + 1) & m, (j + 1) & m);
                let q = [(j0 * self.size + i0, (1.0 - fx) * (1.0 - fy)), (j0 * self.size + i1, fx * (1.0 - fy)), (j1 * self.size + i0, (1.0 - fx) * fy), (j1 * self.size + i1, fx * fy)];
                let (a, b) = (&self.shifts[k * n2..(k + 1) * n2], &noise.heights[k * n2..(k + 1) * n2]);
                for (o, by) in q { side += c[2] * by * a[o] as f64; up += c[2] * by * b[o] as f64; }
            }
            let d = self.lean.chop * self.gain * held * l[3] * side;
            dx += d * l[0];
            dz += d * l[1];
            h += held * l[3] * up;
        }
        // (only tall crests lean)
        let e = (h * self.lean.amp).max(0.0);
        let f = e * e / (1.0 + e) / self.lean.amp.max(1e-6);
        [dx + self.lean.x * f, dz + self.lean.z * f]
    }

    /// Where the water drawn at (x, z) stood: (x, z) less what carries it there. `own`: the waves now and where their scrolls count from; `by`: how much
    /// of them there is at a place, how deep it is there (m), and how wide the mesh's cells are
    pub fn back(&self, w: &Waves, origin: [f64; 2], noise: &Noise, x: f64, z: f64, by: &dyn Fn(f64, f64) -> (f64, f64, f64)) -> [f64; 2] {
        let (gx, gz) = (x / CELL, z / CELL);
        let (i, j) = (gx.floor(), gz.floor());
        let (fx, fz) = ((gx - i) as f32, (gz - j) as f32);
        let mut o = [0.0f32; 2];
        for (a, b, t) in [(0, 0, (1.0 - fx) * (1.0 - fz)), (1, 0, fx * (1.0 - fz)), (0, 1, (1.0 - fx) * fz), (1, 1, fx * fz)] {
            let c = self.corner(w, origin, noise, i as i32 + a, j as i32 + b, by);
            o[0] += t * c.dx;
            o[1] += t * c.dz;
        }
        [x - o[0] as f64, z - o[1] as f64]
    }
    fn corner(&self, w: &Waves, origin: [f64; 2], noise: &Noise, i: i32, j: i32, by: &dyn Fn(f64, f64) -> (f64, f64, f64)) -> Corner {
        // (the step and the corner in one number: 32 bits of the one, 16 of each of the other's, which come round again in 98 km)
        let key = (self.step as u64) << 32 | (i as u32 as u64 & 0xffff) << 16 | (j as u32 as u64 & 0xffff);
        let slot = &self.held[(i.wrapping_mul(73) ^ j.wrapping_mul(1571)) as usize & (HELD - 1)];
        let was = slot.get();
        if was.key == key { return was; }
        let (x, z) = (i as f64 * CELL, j as f64 * CELL);
        let (share, deep, cell) = by(x, z);
        let much = self.much(share, deep);
        let (mut dx, mut dz) = (0.0, 0.0);
        if much > 0.02 {
            for _ in 0..TURNS {
                let d = self.shift(w, noise, x - dx - origin[0], z - dz - origin[1], cell);
                (dx, dz) = (d[0] * much, d[1] * much);
            }
        }
        let c = Corner { key, dx: dx as f32, dz: dz as f32 };
        slot.set(c);
        c
    }
    /// room for the corners, once there are waves that lean
    pub fn room(&mut self) { if self.held.is_empty() { self.held = vec![Cell::new(Corner::default()); HELD].into_boxed_slice(); } }
}

/// `h`, size x size, summed along `angle`: noise.rs `gravity`'s sideways shift, from its height
fn along(h: &[f32], out: &mut [f32], n: usize, angle: f64) {
    let (mut re, mut im): (Vec<f32>, Vec<f32>) = (h.to_vec(), vec![0.0; n * n]);
    both(&mut re, &mut im, n, false);
    let (ca, sa) = (angle.cos(), angle.sin());
    let w = |k: usize| 2.0 * std::f64::consts::PI * (if k > n / 2 { k as f64 - n as f64 } else { k as f64 }) / n as f64;
    for ky in 0..n {
        for kx in 0..n {
            let (a, i) = (w(kx) * ca + w(ky) * sa, ky * n + kx);
            let (ar, ai) = (1.0 - a.cos(), a.sin());
            let m = ar * ar + ai * ai;
            let (hr, hi) = (re[i] as f64, im[i] as f64);
            (re[i], im[i]) = if m > 1e-12 { (((hr * ar + hi * ai) / m) as f32, ((hi * ar - hr * ai) / m) as f32) } else { (0.0, 0.0) };
        }
    }
    both(&mut re, &mut im, n, true);
    out.copy_from_slice(&re);
}
/// the transform along the columns and then the rows (turned round between, so each pass runs along memory)
fn both(re: &mut [f32], im: &mut [f32], n: usize, inverse: bool) {
    let turn = |f: &mut [f32]| for y in 0..n { for x in 0..y { f.swap(y * n + x, x * n + y); } };
    for _ in 0..2 { columns(re, im, n, inverse); turn(re); turn(im); }
    if inverse { let by = 1.0 / (n * n) as f32; for v in re.iter_mut().chain(im) { *v *= by; } }
}
fn columns(re: &mut [f32], im: &mut [f32], n: usize, inverse: bool) {
    let bits = n.trailing_zeros();
    for i in 0..n {
        let j = i.reverse_bits() >> (usize::BITS - bits);
        if i < j { for f in [&mut *re, &mut *im] { let (a, b) = f.split_at_mut(j * n); a[i * n..(i + 1) * n].swap_with_slice(&mut b[..n]); } }
    }
    let mut len = 2;
    while len <= n {
        let ang = if inverse { 2.0 } else { -2.0 } * std::f64::consts::PI / len as f64;
        for i in (0..n).step_by(len) {
            for j in 0..len / 2 {
                let (ci, cr) = { let (s, c) = (ang * j as f64).sin_cos(); (s as f32, c as f32) };
                let (a, b) = ((i + j) * n, (i + j + len / 2) * n);
                let ((ra, rb), (ia, ib)) = (re.split_at_mut(b), im.split_at_mut(b));
                let (ra, rb, ia, ib) = (&mut ra[a..a + n], &mut rb[..n], &mut ia[a..a + n], &mut ib[..n]);
                for x in 0..n {
                    let (tr, ti) = (rb[x] * cr - ib[x] * ci, rb[x] * ci + ib[x] * cr);
                    (rb[x], ib[x]) = (ra[x] - tr, ia[x] - ti);
                    ra[x] += tr;
                    ia[x] += ti;
                }
            }
        }
        len <<= 1;
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    /// one long wave: its sum along the way it goes is a quarter behind it, and as much larger as it is longer
    #[test]
    fn a_wave_leans() {
        let n = 256;
        let k = 2.0 * std::f64::consts::PI * 12.0 / n as f64;
        let h: Vec<f32> = (0..n * n).map(|i| (k * (i % n) as f64).cos() as f32).collect();
        let mut d = vec![0.0f32; n * n];
        along(&h, &mut d, n, 0.0);
        // (the sum of cos(k i): sin(k (i + 1/2)) / (2 sin(k / 2)))
        for i in 0..n { let want = (k * (i as f64 + 0.5)).sin() / (2.0 * (k / 2.0).sin()); assert!((d[i + 7 * n] as f64 - want).abs() < 2e-3, "{i}: {} {want}", d[i + 7 * n]); }
    }
}
