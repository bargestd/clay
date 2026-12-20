//! A crash's fracture of a wall or a jersey unit (src/destruct): the crack pattern a blow makes and the roughening of
//! the broken faces. Kobina, 15 Nov 2026: "yes, port to Rust" (the TypeScript took 160 ms a breach in a generation
//! worker, over the 50 ms a job may take). The slicing stays in three-pinata (src/destruct/vendor), as he asked; these
//! are the loops round it: per flaw, per cell, per vertex.
//!
//! The pattern, in the face's own metres (u along it, v up from its foot):
//!   1. the face's surface strain under the blow: a bulge away from a bumper-shaped contact, and on a hard blow a
//!      crushed core round it; its largest principal strain and that strain's direction (`strain_at`);
//!   2. flaws over the face, each with its own strength (Weibull, m = 6): where the strain beats a flaw's strength a
//!      crack starts, the most overstressed first, unless one already runs within the distance a crack relieves;
//!   3. each crack grows both ways at right angles to the largest strain, deflected by self-affine noise and drawn into
//!      the mortar joints, until its tip drive (amplified by the root of its length) no longer breaks the material or
//!      it meets another crack (a T-junction); now and then it branches; its opening is elliptical;
//!   4. what comes away is an outline (a breach's two edges, a hole knocked through along the courses, a jersey unit's
//!      top on the struck side), broken up along its joints (no long bars) or across it; the crushed core is split
//!      piece by piece, each cut across its long axis;
//!   5. the pieces are the raster's regions between cracks inside the outline; the holes the freed cells grown by two.
//! Everything comes from the blow and its seed: the same blow breaks the same way in every worker.

use std::collections::HashMap;
use std::hash::{BuildHasherDefault, Hasher};
use wasm_bindgen::prelude::*;

// ---------------------------------------------------------------- small helpers

/// a fast hasher for integer keys (FxHash's step)
#[derive(Default, Clone, Copy)]
struct Fx(u64);
impl Hasher for Fx {
    fn finish(&self) -> u64 {
        self.0
    }
    fn write(&mut self, bytes: &[u8]) {
        for b in bytes {
            self.write_u64(*b as u64);
        }
    }
    fn write_u32(&mut self, i: u32) {
        self.write_u64(i as u64);
    }
    fn write_i32(&mut self, i: i32) {
        self.write_u64(i as u32 as u64);
    }
    fn write_u64(&mut self, i: u64) {
        self.0 = (self.0.rotate_left(5) ^ i).wrapping_mul(0x517c_c1b7_2722_0a95);
    }
}
type FxMap<K, V> = HashMap<K, V, BuildHasherDefault<Fx>>;

/// an unordered pair of ids as one key
#[inline]
fn pair(a: u32, b: u32) -> u64 {
    if a < b { ((a as u64) << 32) | b as u64 } else { ((b as u64) << 32) | a as u64 }
}

/// a small generator from a seed (mulberry32: src/gen/wallDamage.ts dice)
struct Dice(u32);
impl Dice {
    fn new(seed: u32) -> Dice {
        Dice(seed)
    }
    fn next(&mut self) -> f64 {
        self.0 = self.0.wrapping_add(0x6d2b_79f5);
        let mut t = self.0;
        t = (t ^ (t >> 15)).wrapping_mul(t | 1);
        t ^= t.wrapping_add((t ^ (t >> 7)).wrapping_mul(t | 61));
        (t ^ (t >> 14)) as f64 / 4_294_967_296.0
    }
}

/// a seed as JavaScript's integer operators see it
#[inline]
fn i32s(s: f64) -> i32 {
    (s as i64) as i32
}

/// JavaScript's Math.round (half up)
#[inline]
fn jround(x: f64) -> f64 {
    (x + 0.5).floor()
}

// ---------------------------------------------------------------- noise: hashed value noise

#[inline]
fn hash2(ix: i32, iy: i32, seed: i32) -> f64 {
    let mut h = ix.wrapping_mul(374_761_393).wrapping_add(iy.wrapping_mul(668_265_263)).wrapping_add(seed.wrapping_mul(1_442_695_041));
    h = (h ^ ((h as u32 >> 13) as i32)).wrapping_mul(1_274_126_177);
    ((h ^ ((h as u32 >> 16) as i32)) & 0xffff) as f64 / 32767.5 - 1.0
}

/// 2D value noise of wavelength `wl`, about -1.7 .. 1.7
fn noise(x: f64, y: f64, wl: f64, seed: i32) -> f64 {
    let (xx, yy) = (x / wl, y / wl);
    let (fxl, fyl) = (xx.floor(), yy.floor());
    let (ix, iy) = (fxl as i32, fyl as i32);
    let (fx, fy) = (xx - fxl, yy - fyl);
    let sx = fx * fx * fx * (fx * (fx * 6.0 - 15.0) + 10.0);
    let sy = fy * fy * fy * (fy * (fy * 6.0 - 15.0) + 10.0);
    let a = hash2(ix, iy, seed);
    let b = hash2(ix + 1, iy, seed);
    let c = hash2(ix, iy + 1, seed);
    let d = hash2(ix + 1, iy + 1, seed);
    ((a + (b - a) * sx) * (1.0 - sy) + (c + (d - c) * sx) * sy) * 1.7
}

#[inline]
fn hash3(ix: i32, iy: i32, iz: i32, seed: i32) -> f64 {
    let mut h = ix
        .wrapping_mul(374_761_393)
        .wrapping_add(iy.wrapping_mul(668_265_263))
        .wrapping_add(iz.wrapping_mul(2_246_822_519u32 as i32))
        .wrapping_add(seed.wrapping_mul(1_442_695_041));
    h = (h ^ ((h as u32 >> 13) as i32)).wrapping_mul(1_274_126_177);
    ((h ^ ((h as u32 >> 16) as i32)) & 0xffff) as f64 / 32767.5 - 1.0
}

fn noise3(x: f64, y: f64, z: f64, seed: i32) -> f64 {
    let (flx, fly, flz) = (x.floor(), y.floor(), z.floor());
    let (ix, iy, iz) = (flx as i32, fly as i32, flz as i32);
    let (fx, fy, fz) = (x - flx, y - fly, z - flz);
    let s = |f: f64| f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    let (sx, sy, sz) = (s(fx), s(fy), s(fz));
    let l = |a: f64, b: f64, t: f64| a + (b - a) * t;
    l(
        l(l(hash3(ix, iy, iz, seed), hash3(ix + 1, iy, iz, seed), sx), l(hash3(ix, iy + 1, iz, seed), hash3(ix + 1, iy + 1, iz, seed), sx), sy),
        l(l(hash3(ix, iy, iz + 1, seed), hash3(ix + 1, iy, iz + 1, seed), sx), l(hash3(ix, iy + 1, iz + 1, seed), hash3(ix + 1, iy + 1, iz + 1, seed), sx), sy),
        sz,
    )
}

/// self-affine fBm: wavelengths from `big` down to `small`, each octave 2^-H of the last; unit-ish spread
fn fbm3(x: f64, y: f64, z: f64, big: f64, small: f64, hh: f64, seed: i32) -> f64 {
    let (mut a, mut sum, mut tot, mut wl, mut k) = (1.0, 0.0, 0.0, big, 0i32);
    let g = 2f64.powf(-hh);
    while wl >= small * 0.999 {
        sum += a * noise3(x / wl, y / wl, z / wl, seed.wrapping_add(97 * k));
        tot += a * a;
        a *= g;
        wl /= 2.0;
        k += 1;
    }
    sum / tot.sqrt() * 1.6
}

// ---------------------------------------------------------------- the blow

struct Blow {
    w: f64,
    h: f64,
    u: f64,
    v: f64,
    ru: f64,
    rv: f64,
    peak: f64,
    core: f64,
    rc: f64,
    /// block length and course height (0: no joints, precast)
    bl: f64,
    bh: f64,
    open: f64,
    breach: f64,
    spall: f64,
    hole: Option<(f64, f64)>,
    chip: Option<(f64, f64, f64, f64)>,
    px: f64,
    seed: f64,
}
impl Blow {
    fn bond(&self) -> bool {
        self.bl > 0.0
    }
    fn s(&self, salt: i32) -> i32 {
        i32s(self.seed).wrapping_add(salt)
    }
    fn dice(&self, x: u32) -> Dice {
        Dice::new((i32s(self.seed) as u32) ^ x)
    }
}

/// the largest principal surface strain at (u, v) over the strength, and its direction
fn strain_at(b: &Blow, u: f64, v: f64) -> (f64, f64) {
    let (du, dv) = (u - b.u, v - b.v);
    let s = b.peak * b.rv * b.rv / 2.0;
    let (a, bb) = (2.0 / (b.ru * b.ru), 2.0 / (b.rv * b.rv));
    let w = (-du * du / (b.ru * b.ru) - dv * dv / (b.rv * b.rv)).exp();
    let mut exx = s * w * (a - a * a * du * du);
    let mut eyy = s * w * (bb - bb * bb * dv * dv);
    let mut exy = -s * w * a * bb * du * dv;
    if b.core > 0.0 {
        let r2 = b.rc * b.rc;
        let wc = (-(du * du + dv * dv) / r2).exp();
        exx += b.core * wc * (1.0 - 2.0 * du * du / r2);
        eyy += b.core * wc * (1.0 - 2.0 * dv * dv / r2);
        exy -= b.core * wc * 2.0 * du * dv / r2;
    }
    let tr = (exx + eyy) / 2.0;
    let df = ((exx - eyy) / 2.0).hypot(exy);
    (tr + df, 0.5 * (2.0 * exy).atan2(exx - eyy))
}

struct Crack {
    pts: Vec<f32>,
    half: Vec<f32>,
}

/// a grid of crack points, for the nearest crack to a point
struct Near {
    cell: f64,
    nx: i64,
    ny: i64,
    heads: Vec<i32>,
    next: Vec<i32>,
    us: Vec<f64>,
    vs: Vec<f64>,
}
impl Near {
    fn new(w: f64, h: f64) -> Near {
        let cell = 0.05;
        let nx = (w / cell).ceil() as i64 + 1;
        let ny = (h / cell).ceil() as i64 + 1;
        Near { cell, nx, ny, heads: vec![-1; (nx * ny) as usize], next: Vec::new(), us: Vec::new(), vs: Vec::new() }
    }
    fn add(&mut self, u: f64, v: f64) {
        let i = ((u / self.cell).floor() as i64).clamp(0, self.nx - 1);
        let j = ((v / self.cell).floor() as i64).clamp(0, self.ny - 1);
        let k = self.us.len() as i32;
        self.us.push(u);
        self.vs.push(v);
        let c = (j * self.nx + i) as usize;
        self.next.push(self.heads[c]);
        self.heads[c] = k;
    }
    fn nearest(&self, u: f64, v: f64, r: f64) -> i32 {
        let c = self.cell;
        let i0 = 0.max(((u - r) / c).floor() as i64);
        let i1 = (self.nx - 1).min(((u + r) / c).floor() as i64);
        let j0 = 0.max(((v - r) / c).floor() as i64);
        let j1 = (self.ny - 1).min(((v + r) / c).floor() as i64);
        let (mut best, mut bd) = (-1, r * r);
        for j in j0..=j1 {
            for i in i0..=i1 {
                let mut k = self.heads[(j * self.nx + i) as usize];
                while k >= 0 {
                    let (du, dv) = (self.us[k as usize] - u, self.vs[k as usize] - v);
                    let d = du * du + dv * dv;
                    if d < bd {
                        bd = d;
                        best = k;
                    }
                    k = self.next[k as usize];
                }
            }
        }
        best
    }
}

// ---------------------------------------------------------------- 2, 3. the traced cracks

const STEP: f64 = 0.004;
const WEIBULL_M: f64 = 6.0;
const WEIBULL_NORM: f64 = 0.9277;
const PI: f64 = std::f64::consts::PI;

fn keep(line: &[f64], wmax: f64, near: &mut Near, out: &mut Vec<Crack>) {
    let m = line.len() / 2;
    if m < 3 {
        return;
    }
    let mut s = vec![0f32; m];
    for k in 1..m {
        s[k] = (s[k - 1] as f64 + (line[2 * k] - line[2 * k - 2]).hypot(line[2 * k + 1] - line[2 * k - 1])) as f32;
    }
    if (s[m - 1] as f64) < 0.03 {
        return;
    }
    let mut half = vec![0f32; m];
    for k in 0..m {
        let x = s[k] as f64 / s[m - 1] as f64;
        half[k] = (wmax * (1.0 - x * x).max(0.0).sqrt() + 0.00015) as f32;
    }
    out.push(Crack { pts: line.iter().map(|&x| x as f32).collect(), half });
    for k in 0..m {
        near.add(line[2 * k], line[2 * k + 1]);
    }
}

#[allow(clippy::too_many_arguments)]
fn grow(b: &Blow, near: &Near, r: &mut Dice, pending: &mut Vec<(f64, f64, f64, i32)>, mut u: f64, mut v: f64, mut dirn: f64, depth: i32) -> Vec<f64> {
    let mut line = vec![u, v];
    let (mut length, mut jrun) = (0.0, 0.0);
    for _ in 0..700 {
        let (e1, a) = strain_at(b, u, v);
        let mut t = a + PI / 2.0;
        if (t - dirn).cos() < 0.0 {
            t += PI;
        }
        t += 0.35 * noise(u, v, 0.18, b.s(4)) + 0.4 * noise(u, v, 0.05, b.s(5)) + 0.25 * noise(u, v, 0.012, b.s(6));
        if b.bond() {
            // (into a mortar joint for a block's length or a course's height, then out of it)
            let (bl, bh) = (b.bl, b.bh);
            let row = (v / bh).floor() as i64;
            let dvj = v - jround(v / bh) * bh;
            let off = (row & 1) as f64 * bl / 2.0;
            let duj = (u - off) - jround((u - off) / bl) * bl;
            if jrun < bl * 0.7 && dvj.abs() < 0.010 && t.sin().abs() < 0.55 {
                t = if t.cos() > 0.0 { 0.0 } else { PI };
                v -= dvj * 0.5;
                jrun += STEP;
            } else if jrun < bh * 1.2 && duj.abs() < 0.010 && t.cos().abs() < 0.55 {
                t = if t.sin() > 0.0 { PI / 2.0 } else { -PI / 2.0 };
                u -= duj * 0.5;
                jrun += STEP;
            } else {
                jrun = (jrun - STEP * 0.3).max(0.0);
            }
        }
        dirn = (0.65 * dirn.sin() + 0.35 * t.sin()).atan2(0.65 * dirn.cos() + 0.35 * t.cos());
        u += STEP * dirn.cos();
        v += STEP * dirn.sin();
        length += STEP;
        let drive = e1 * (1.0 + length.min(0.25) / 0.04).sqrt();
        if drive < 1.9 * (1.0 + 0.15 * noise(u, v, 0.03, b.s(7))) {
            break;
        }
        if u < 0.002 || u > b.w - 0.002 || v < 0.002 || v > b.h - 0.002 {
            line.push(accra_ground::small::clamp(u, 0.0, b.w));
            line.push(accra_ground::small::clamp(v, 0.0, b.h));
            break;
        }
        if length > 0.012 {
            let k = near.nearest(u, v, STEP * 1.5);
            if k >= 0 {
                // meets a crack: a T-junction
                line.push(near.us[k as usize]);
                line.push(near.vs[k as usize]);
                break;
            }
        }
        line.push(u);
        line.push(v);
        if depth < 2 && drive > 3.2 && length > 0.04 && r.next() < 0.010 {
            let side = if r.next() < 0.5 { -1.0 } else { 1.0 };
            pending.push((u, v, dirn + side * (0.35 + 0.35 * r.next()), depth + 1));
        }
    }
    line
}

fn trace_cracks(b: &Blow, near: &mut Near, out: &mut Vec<Crack>) {
    let mut r = b.dice(0x2c1b_3c6d);
    // flaws, each with its strength; the overstressed ones in order, worst first
    let n = jround(500.0 * b.w * b.h).max(0.0) as usize;
    let (mut fu, mut fv, mut ratio, mut fe) = (vec![0f32; n], vec![0f32; n], vec![0f32; n], vec![0f32; n]);
    let mut order: Vec<usize> = Vec::new();
    for k in 0..n {
        fu[k] = (r.next() * b.w) as f32;
        fv[k] = (r.next() * b.h) as f32;
        let s = (-(1.0 - r.next() * 0.999999).ln()).powf(1.0 / WEIBULL_M) / WEIBULL_NORM;
        fe[k] = strain_at(b, fu[k] as f64, fv[k] as f64).0 as f32;
        ratio[k] = (fe[k] as f64 / s) as f32;
        if ratio[k] >= 1.0 {
            order.push(k);
        }
    }
    accra_ground::small::sort(&mut order, |&x, &y| ratio[y] < ratio[x]);
    let mut pending: Vec<(f64, f64, f64, i32)> = Vec::new();
    for &k in &order {
        if out.len() > 120 {
            break;
        }
        let e1 = fe[k] as f64;
        let shield = 0.30 * (1.0 / e1).sqrt();
        let (u0, v0) = (fu[k] as f64, fv[k] as f64);
        if near.nearest(u0, v0, shield) >= 0 {
            continue;
        }
        let a = strain_at(b, u0, v0).1;
        let wmax = 0.0016f64.min(b.open * e1.sqrt());
        let first = out.len();
        let l1 = grow(b, near, &mut r, &mut pending, u0, v0, a + PI / 2.0, 0);
        keep(&l1, wmax, near, out);
        let l2 = grow(b, near, &mut r, &mut pending, u0, v0, a - PI / 2.0, 0);
        keep(&l2, wmax, near, out);
        while let Some((u, v, d, depth)) = pending.pop() {
            let pw = if out.len() > first { out[out.len() - 1].half[0] as f64 * 0.5 } else { wmax * 0.5 };
            let l = grow(b, near, &mut r, &mut pending, u, v, d, depth);
            keep(&l, pw, near, out);
        }
    }
}

/// a crack from (u0, v0) to (u1, v1) wandering as mortar and block break, back on the line at its ends
#[allow(clippy::too_many_arguments)]
fn wander(b: &Blow, u0: f64, v0: f64, u1: f64, v1: f64, amp: f64, salt: i32, out: &mut Vec<f64>) {
    let l = (u1 - u0).hypot(v1 - v0);
    let n = 2.max((l / 0.006).ceil() as i64);
    let ll = if l == 0.0 { 1.0 } else { l };
    let (nu, nv) = (-(v1 - v0) / ll, (u1 - u0) / ll);
    let start = if out.is_empty() { 0 } else { 1 };
    for k in start..=n {
        let t = k as f64 / n as f64;
        let (u, v) = (u0 + (u1 - u0) * t, v0 + (v1 - v0) * t);
        let o = amp
            * 1f64.min(6.0 * t).min(6.0 * (1.0 - t))
            * (0.7 * noise(u, v, 0.07, b.s(salt)) + 0.45 * noise(u, v, 0.02, b.s(salt + 1)) + 0.2 * noise(u, v, 0.007, b.s(salt + 2)));
        out.push(u + nu * o);
        out.push(v + nv * o);
    }
}

fn add_line(line: &[f64], w: f32, near: &mut Near, out: &mut Vec<Crack>) {
    let m = line.len() / 2;
    out.push(Crack { pts: line.iter().map(|&x| x as f32).collect(), half: vec![w; m] });
    for k in 0..m {
        near.add(line[2 * k], line[2 * k + 1]);
    }
}

/// a breach's two edges from the foot to the top, stepping along the joints; the outline between them
fn breach_edges(b: &Blow, near: &mut Near, out: &mut Vec<Crack>) -> Vec<f64> {
    let mut r = b.dice(0x51ed_270b);
    let (bl, bh) = if b.bond() { (b.bl, b.bh) } else { (0.45, 0.225) };
    for side in [-1.0f64, 1.0] {
        let mut line: Vec<f64> = Vec::new();
        let mut u = b.u + side * b.breach * (0.85 + 0.3 * r.next());
        let mut v = -0.02;
        if !b.bond() {
            // (precast concrete: no courses to step along; the edge runs up in two or three ragged stretches)
            let n = 2 + (r.next() * 2.0).floor() as i32;
            for k in 1..=n {
                let v1 = if k == n { b.h + 0.02 } else { (b.h * k as f64) / n as f64 + (r.next() - 0.5) * 0.2 };
                let u1 = accra_ground::small::clamp(u + side * (r.next() - 0.25) * 0.35, 0.01, b.w - 0.01);
                wander(b, u, v, u1, v1, 0.04, 15 + k, &mut line);
                u = u1;
                v = v1;
            }
        }
        while b.bond() && v < b.h + 0.015 {
            // up a course (a head joint, or through a block now and then, aslant), then along the bed joint
            let up = (b.h + 0.02).min(((v.max(0.0) / bh + 1e-6).floor() + 1.0) * bh);
            let slant = if r.next() < 0.45 { (r.next() - 0.5) * bl * 0.7 } else { 0.0 };
            wander(b, u, v, u + slant, up, 0.03, 11, &mut line);
            u += slant;
            v = up;
            if v >= b.h + 0.015 {
                break;
            }
            let q = r.next();
            let step = if q < 0.2 { -bl / 2.0 } else if q < 0.4 { 0.0 } else if q < 0.85 { bl / 2.0 } else { bl };
            let nu = accra_ground::small::clamp(u + side * step * (0.8 + 0.4 * r.next()), 0.01, b.w - 0.01);
            if (nu - u).abs() > 1e-3 {
                wander(b, u, v, nu, v, 0.025, 13, &mut line);
            }
            u = nu;
        }
        add_line(&line, 0.0025, near, out);
    }
    // (up the left edge, back down the right)
    let l = &out[out.len() - 2].pts;
    let rr = &out[out.len() - 1].pts;
    let mut poly: Vec<f64> = l.iter().map(|&x| x as f64).collect();
    let mut k = rr.len() as i64 - 2;
    while k >= 0 {
        poly.push(rr[k as usize] as f64);
        poly.push(rr[k as usize + 1] as f64);
        k -= 2;
    }
    poly
}

fn ring_crack(poly: &[f64], w: f32, near: &mut Near, out: &mut Vec<Crack>) {
    let mut pts = poly.to_vec();
    pts.push(poly[0]);
    pts.push(poly[1]);
    add_line(&pts, w, near, out);
}

/// a hole knocked through about the blow: along the joints where the wall has them, a ragged oval where it has none
fn hole_edge(b: &Blow, near: &mut Near, out: &mut Vec<Crack>) -> Vec<f64> {
    let mut r = b.dice(0x7f4a_7c15);
    let (rx, ry) = b.hole.unwrap();
    let mut poly: Vec<f64> = Vec::new();
    if b.bond() {
        let (bl, bh) = (b.bl, b.bh);
        let mut rows: Vec<(f64, f64, f64, f64)> = Vec::new();
        let mut row = 0f64.max(((b.v - ry) / bh).floor()) as i64;
        while (row as f64) * bh < b.h.min(b.v + ry) {
            let v0 = row as f64 * bh;
            let v1 = b.h.min(v0 + bh);
            let dv = ((v0 + v1) / 2.0 - b.v) / ry;
            if dv.abs() < 1.0 {
                let w = rx * (1.0 - dv * dv).sqrt();
                let off = (row & 1) as f64 * bl / 2.0;
                let a = ((b.u - w * (0.75 + 0.5 * r.next()) - off) / bl + 0.5).floor() * bl + off;
                let c = ((b.u + w * (0.75 + 0.5 * r.next()) - off) / bl - 0.5).ceil() * bl + off;
                if c - a >= bl * 0.9 {
                    rows.push((a.max(0.02), c.min(b.w - 0.02), v0, v1));
                }
            }
            row += 1;
        }
        if rows.is_empty() {
            return Vec::new();
        }
        let n = rows.len();
        wander(b, rows[0].1, rows[0].2, rows[0].0, rows[0].2, 0.025, 61, &mut poly);
        for k in 0..n {
            let (a, _, v0, v1) = rows[k];
            if k > 0 && (a - rows[k - 1].0).abs() > 1e-3 {
                wander(b, rows[k - 1].0, v0, a, v0, 0.025, 62 + k as i32, &mut poly);
            }
            wander(b, a, v0, a, v1, 0.022, 70 + k as i32, &mut poly);
        }
        wander(b, rows[n - 1].0, rows[n - 1].3, rows[n - 1].1, rows[n - 1].3, 0.025, 63, &mut poly);
        for k in (0..n).rev() {
            let (_, c, v0, v1) = rows[k];
            if k < n - 1 && (c - rows[k + 1].1).abs() > 1e-3 {
                wander(b, rows[k + 1].1, v1, c, v1, 0.025, 64 + k as i32, &mut poly);
            }
            wander(b, c, v1, c, v0, 0.022, 80 + k as i32, &mut poly);
        }
        poly.truncate(poly.len() - 2);
    } else {
        let n = 48;
        for k in 0..n {
            let a = (k as f64 / n as f64) * PI * 2.0;
            let f = 1.0 + 0.18 * noise(a.cos(), a.sin(), 0.7, b.s(65)) + 0.08 * noise(a.cos() * 3.0, a.sin() * 3.0, 0.7, b.s(66));
            poly.push(accra_ground::small::clamp(b.u + rx * f * a.cos(), 0.02, b.w - 0.02));
            poly.push(accra_ground::small::clamp(b.v + ry * f * a.sin(), 0.02, b.h - 0.02));
        }
    }
    ring_crack(&poly, 0.002, near, out);
    poly
}

/// a piece of the top broken off (a jersey unit's struck side): over the top, down, along, up and over the top
fn chip_edge(b: &Blow, near: &mut Near, out: &mut Vec<Crack>) -> Vec<f64> {
    let (u0, u1, v, e) = b.chip.unwrap();
    let top = b.h + 0.03;
    let mut line: Vec<f64> = Vec::new();
    wander(b, u0 - e, top, u0 + e * 0.35, v + 0.02, 0.012, 91, &mut line);
    let n = 2.max(((u1 - u0 - e * 0.7) / 0.12).ceil() as i64);
    let (mut pu, mut pv) = (u0 + e * 0.35, v + 0.02);
    for k in 1..=n {
        let qu = u0 + e * 0.35 + (u1 - u0 - e * 0.7) * (k as f64 / n as f64);
        let qv = if k == n { v + 0.02 } else { v + 0.02 + 0.03 * noise(qu, v, 0.2, b.s(92)) };
        wander(b, pu, pv, qu, qv, 0.012, 93 + k as i32, &mut line);
        pu = qu;
        pv = qv;
    }
    wander(b, pu, pv, u1 + e, top, 0.012, 99, &mut line);
    add_line(&line, 0.002, near, out);
    line
}

/// (u, v) inside the closed outline (even-odd)
fn inside(poly: &[f64], u: f64, v: f64) -> bool {
    let mut c = false;
    let mut j = poly.len() - 2;
    let mut i = 0;
    while i < poly.len() {
        let (ui, vi, uj, vj) = (poly[i], poly[i + 1], poly[j], poly[j + 1]);
        if (vi > v) != (vj > v) && u < ((uj - ui) * (v - vi)) / (vj - vi) + ui {
            c = !c;
        }
        j = i;
        i += 2;
    }
    c
}

/// the outline's span across the face at height v, or none
fn span_at(poly: &[f64], v: f64) -> Option<(f64, f64)> {
    let (mut a, mut c) = (f64::INFINITY, f64::NEG_INFINITY);
    let mut j = poly.len() - 2;
    let mut i = 0;
    while i < poly.len() {
        let (vi, vj) = (poly[i + 1], poly[j + 1]);
        if (vi > v) != (vj > v) {
            let u = poly[i] + ((poly[j] - poly[i]) * (v - vi)) / (vj - vi);
            a = a.min(u);
            c = c.max(u);
        }
        j = i;
        i += 2;
    }
    if c > a { Some((a, c)) } else { None }
}

/// what comes away coming apart: along its bed joints, head joints (never more than two blocks without one) and now
/// and then through a block; without joints, across it every 0.2 to 0.6 m and along it now and then
fn chunks_in(b: &Blow, poly: &[f64], out: &mut Vec<Crack>) {
    let mut r = b.dice(0x1f83_d9ab);
    let add = |pts: &[f64], w: f32, out: &mut Vec<Crack>| {
        if pts.len() >= 4 {
            out.push(Crack { pts: pts.iter().map(|&x| x as f32).collect(), half: vec![w; pts.len() / 2] });
        }
    };
    let near = |u: f64, v: f64| (-((u - b.u).powi(2)) / (b.ru * b.ru * 1.5) - ((v - b.v).powi(2)) / (b.rv * b.rv * 3.0)).exp();
    let (mut v0, mut v1) = (f64::INFINITY, f64::NEG_INFINITY);
    let mut k = 1;
    while k < poly.len() {
        v0 = v0.min(poly[k]);
        v1 = v1.max(poly[k]);
        k += 2;
    }
    v0 = v0.max(0.0);
    v1 = v1.min(b.h);
    if !b.bond() {
        let (mut u0, mut u1) = (f64::INFINITY, f64::NEG_INFINITY);
        let mut k = 0;
        while k < poly.len() {
            u0 = u0.min(poly[k]);
            u1 = u1.max(poly[k]);
            k += 2;
        }
        let mut u = u0 + 0.15 + 0.2 * r.next();
        while u < u1 - 0.12 {
            let lean = (r.next() - 0.5) * 0.25;
            let mut pts = Vec::new();
            wander(b, u - lean, v0 - 0.03, u + lean, v1 + 0.03, 0.012, 101, &mut pts);
            add(&pts, 0.0012, out);
            u += 0.2 + 0.4 * (1.0 - near(u, b.v)) * (0.6 + 0.8 * r.next());
        }
        if v1 - v0 > 0.25 && r.next() < 0.7 {
            let vm = v0 + (v1 - v0) * (0.35 + 0.3 * r.next());
            let mut pts = Vec::new();
            let ve = vm + (r.next() - 0.5) * 0.1;
            wander(b, u0 - 0.03, vm, u1 + 0.03, ve, 0.012, 103, &mut pts);
            add(&pts, 0.0012, out);
        }
        return;
    }
    let (bl, bh) = (b.bl, b.bh);
    let r0 = (v0 / bh).floor() as i64;
    let r1 = (v1 / bh).ceil() as i64;
    // the bed joints first, half a block at a time: nearly all of each, never two halves running left whole
    let mut beds: Vec<Vec<Vec<f64>>> = Vec::new();
    for row in r0..=r1 {
        let c0 = row as f64 * bh;
        let mut runs: Vec<Vec<f64>> = Vec::new();
        if row != 0 && c0 < b.h - 1e-3 {
            let sp = span_at(poly, c0 + 1e-3).or_else(|| span_at(poly, c0 - bh / 2.0)).or_else(|| span_at(poly, c0 + bh / 2.0));
            if let Some((sa, sb)) = sp {
                let (ul, ur) = (sa - 0.03, sb + 0.03);
                let (mut run0, mut miss) = (-1.0f64, 0);
                let mut u = ul;
                while u < ur {
                    let on = r.next() < 0.9 + 0.08 * near(u, c0) || miss >= 1;
                    miss = if on { 0 } else { miss + 1 };
                    if on && run0 < 0.0 {
                        run0 = u;
                    }
                    if (!on || u + bl / 2.0 >= ur) && run0 >= 0.0 {
                        let end = if on { ur } else { u };
                        if end - run0 > 0.02 {
                            let mut pts = Vec::new();
                            wander(b, run0 - 0.012, c0, end + 0.012, c0, 0.010, 21 + row as i32, &mut pts);
                            add(&pts, 0.0018, out);
                            runs.push(pts);
                        }
                        run0 = -1.0;
                    }
                    u += bl / 2.0;
                }
            }
        }
        beds.push(runs);
    }
    // the bed joint's drawn line under course `row` at u, else its straight height
    let bed_at = |row: i64, u: f64, outv: f64| -> f64 {
        let idx = row - r0;
        if idx >= 0 && (idx as usize) < beds.len() {
            for p in &beds[idx as usize] {
                if u < p[0] || u > p[p.len() - 2] {
                    continue;
                }
                let mut k = 2;
                while k < p.len() {
                    if p[k] >= u {
                        let f = (u - p[k - 2]) / (p[k] - p[k - 2]).max(1e-6);
                        return p[k - 1] + (p[k + 1] - p[k - 1]) * f + outv;
                    }
                    k += 2;
                }
            }
        }
        row as f64 * bh + outv * 1.5
    };
    for row in r0..r1 {
        let c0 = row as f64 * bh;
        let c1 = b.h.min(c0 + bh);
        let vm = (c0 + c1) / 2.0;
        let Some((sa, sb)) = span_at(poly, vm) else { continue };
        let (ul, ur) = (sa - 0.03, sb + 0.03);
        let off = (row & 1) as f64 * bl / 2.0;
        let mut last = ul;
        let mut u = ((ul - off) / bl).floor() * bl + off;
        while u < ur {
            let nh = near(u, vm);
            if u > ul && (r.next() < 0.85 + 0.13 * nh || u - last > 1.9 * bl) {
                let mut pts = Vec::new();
                wander(b, u, bed_at(row, u, -0.009), u, bed_at(row + 1, u, 0.009), 0.008, 31, &mut pts);
                add(&pts, 0.0016, out);
                last = u;
            }
            if r.next() < 0.3 + 0.5 * nh {
                // through the block, aslant, sometimes twice
                let a = u + bl * (0.15 + 0.7 * r.next());
                let c = (a + (r.next() - 0.5) * bl * 0.8).max(ul).min(ur);
                let mut pts = Vec::new();
                wander(b, a, bed_at(row, a, -0.009), c, bed_at(row + 1, c, 0.009), 0.007, 41, &mut pts);
                add(&pts, 0.0014, out);
                last = last.max(a.min(c));
                if r.next() < 0.4 * nh {
                    let e = u + bl * r.next();
                    let va = c0 + bh * (0.2 + 0.6 * r.next());
                    let vb = c0 + bh * r.next();
                    let mut q = Vec::new();
                    wander(b, u - 0.01, va, e + bl * 0.6, vb, 0.006, 51, &mut q);
                    add(&q, 0.0012, out);
                }
            }
            u += bl;
        }
    }
}

// ---------------------------------------------------------------- raster helpers

/// an 8-connected line of cells from (x0, y0) to (x1, y1) (cell units) set to `val`
#[allow(clippy::too_many_arguments)]
fn line_cells(g: &mut [i32], gw: i64, gh: i64, x0: f64, y0: f64, x1: f64, y1: f64, val: i32) {
    let (mut x, mut y) = (x0.floor() as i64, y0.floor() as i64);
    let (xx, yy) = (x1.floor() as i64, y1.floor() as i64);
    let (dx, dy) = ((xx - x).abs(), -(yy - y).abs());
    let (sx, sy) = (if x < xx { 1 } else { -1 }, if y < yy { 1 } else { -1 });
    let mut err = dx + dy;
    for _ in 0..100_000 {
        if x >= 0 && x < gw && y >= 0 && y < gh {
            g[(y * gw + x) as usize] = val;
        }
        if x == xx && y == yy {
            break;
        }
        let e2 = 2 * err;
        if e2 >= dy {
            err += dy;
            x += sx;
        }
        if e2 <= dx {
            err += dx;
            y += sy;
        }
    }
}

/// flood-fill (4-connected) the cells equal to `from` reachable from `seed` with `to`; the cells into `cells`
#[allow(clippy::too_many_arguments)]
fn fill(g: &mut [i32], gw: usize, gh: usize, seed: usize, from: i32, to: i32, stack: &mut Vec<usize>, cells: &mut Vec<usize>) -> usize {
    stack.clear();
    cells.clear();
    stack.push(seed);
    g[seed] = to;
    while let Some(c) = stack.pop() {
        cells.push(c);
        let x = c % gw;
        let y = c / gw;
        if x > 0 && g[c - 1] == from {
            g[c - 1] = to;
            stack.push(c - 1);
        }
        if x < gw - 1 && g[c + 1] == from {
            g[c + 1] = to;
            stack.push(c + 1);
        }
        if y > 0 && g[c - gw] == from {
            g[c - gw] = to;
            stack.push(c - gw);
        }
        if y < gh - 1 && g[c + gw] == from {
            g[c + gw] = to;
            stack.push(c + gw);
        }
    }
    cells.len()
}

// ---------------------------------------------------------------- 4. the crushed core

const PX: f64 = 0.005;

fn crush_core(b: &Blow, out: &mut Vec<Crack>) {
    // (cells of 2.5 mm, or of a fifth of the pieces' raster: crushed pieces finer than that are dust)
    let mut r = b.dice(0x6a09_e667);
    let px = 0.0025f64.max(b.px * 0.45);
    let (ru, rv) = (b.rc * 1.7, b.rc * 1.15);
    let u0 = (b.u - 2.0 * ru).max(0.0);
    let v0 = (b.v - 2.0 * rv).max(0.0);
    let gw = ((b.w.min(b.u + 2.0 * ru) - u0) / px).ceil() as i64;
    let gh = ((b.h.min(b.v + 2.0 * rv) - v0) / px).ceil() as i64;
    if gw < 4 || gh < 4 {
        return;
    }
    let (gwu, ghu) = (gw as usize, gh as usize);
    // the core (an uneven ellipse), less the cracks already through it
    let mut g = vec![0i32; gwu * ghu];
    for j in 0..ghu {
        for i in 0..gwu {
            let u = u0 + (i as f64 + 0.5) * px;
            let v = v0 + (j as f64 + 0.5) * px;
            let (du, dv) = ((u - b.u) / ru, (v - b.v) / rv);
            if (du * du + dv * dv).sqrt() < 1.0 + 0.3 * noise(u, v, 0.15, b.s(31)) {
                g[j * gwu + i] = 1;
            }
        }
    }
    for c in out.iter() {
        let mut k = 2;
        while k < c.pts.len() {
            line_cells(&mut g, gw, gh, (c.pts[k - 2] as f64 - u0) / px, (c.pts[k - 1] as f64 - v0) / px, (c.pts[k] as f64 - u0) / px, (c.pts[k + 1] as f64 - v0) / px, -1);
            k += 2;
        }
    }
    let (mut stack, mut buf) = (Vec::new(), Vec::new());
    let mut next = 2i32;
    let mut queue: Vec<(i32, i32, Vec<usize>)> = Vec::new();
    let mut marked: Vec<usize> = Vec::new();
    for c in 0..g.len() {
        if g[c] == 1 {
            fill(&mut g, gwu, ghu, c, 1, next, &mut stack, &mut buf);
            queue.push((next, 0, buf.clone()));
            next += 1;
        }
    }
    let mut q = 0;
    while q < queue.len() && q < 600 {
        let (lab, lvl) = (queue[q].0, queue[q].1);
        let cells = std::mem::take(&mut queue[q].2);
        q += 1;
        if cells.len() < 6 {
            continue;
        }
        let (mut su, mut sv) = (0.0, 0.0);
        for &c in &cells {
            su += (c % gwu) as f64;
            sv += (c / gwu) as f64;
        }
        let nc = cells.len() as f64;
        let (cu, cv) = (su / nc, sv / nc);
        let rru = (u0 + (cu + 0.5) * px - b.u) / ru;
        let rrv = (v0 + (cv + 0.5) * px - b.v) / rv;
        let rr = (rru * rru + rrv * rrv).sqrt();
        let size = 0.022 + 0.06 * rr.powf(1.5).min(1.0);
        if nc * px * px < size * size * 1.2 {
            continue;
        }
        // its long axis (second moments), and a cut across it near the middle
        let (mut cuu, mut cvv, mut cuv) = (0.0, 0.0, 0.0);
        for &c in &cells {
            let x = (c % gwu) as f64 - cu;
            let y = (c / gwu) as f64 - cv;
            cuu += x * x;
            cvv += y * y;
            cuv += x * y;
        }
        let ang = 0.5 * (2.0 * cuv).atan2(cuu - cvv);
        let ext = (cuu.max(cvv) / nc).sqrt() * 2.0;
        let mut sx = cu + ang.cos() * (r.next() - 0.5) * 0.36 * ext;
        let mut sy = cv + ang.sin() * (r.next() - 0.5) * 0.36 * ext;
        let s0: usize;
        let inb = sx >= 0.0 && sy >= 0.0 && sx < gw as f64 && sy < gh as f64;
        if inb && g[(sy.floor() as usize) * gwu + sx.floor() as usize] == lab {
            s0 = (sy.floor() as usize) * gwu + sx.floor() as usize;
        } else {
            s0 = cells[(r.next() * nc).floor() as usize];
            sx = (s0 % gwu) as f64 + 0.5;
            sy = (s0 / gwu) as f64 + 0.5;
        }
        let w = (0.00025f64.max(0.0009 - 0.00012 * lvl as f64) * if rr < 0.5 { 1.2 } else { 1.0 }) as f32;
        let mark = -2 - lab;
        g[s0] = mark;
        marked.clear();
        marked.push(s0);
        let base = ang + PI / 2.0;
        for sgn in [1.0f64, -1.0] {
            let (mut x, mut y, mut walk) = (sx, sy, 0.0);
            let mut pts = vec![u0 + x * px, v0 + y * px];
            for _ in 0..600 {
                walk += (r.next() - 0.5) * 0.06;
                let (u, v) = (u0 + x * px, v0 + y * px);
                let d = base + if sgn < 0.0 { PI } else { 0.0 } + walk + 0.4 * noise(u, v, 0.02, b.s(40 + lvl)) + 0.2 * noise(u, v, 0.006, b.s(50 + lvl));
                x += 0.6 * d.cos();
                y += 0.6 * d.sin();
                let (i, j) = (x.floor() as i64, y.floor() as i64);
                if i < 0 || j < 0 || i >= gw || j >= gh {
                    break;
                }
                pts.push(u0 + x * px);
                pts.push(v0 + y * px);
                let c = (j as usize) * gwu + i as usize;
                if g[c] != lab && g[c] != mark {
                    break;
                }
                if g[c] != mark {
                    g[c] = mark;
                    marked.push(c);
                }
            }
            if pts.len() >= 4 {
                out.push(Crack { half: vec![w; pts.len() / 2], pts: pts.iter().map(|&x| x as f32).collect() });
            }
        }
        for &c in &marked {
            g[c] = -1;
        }
        // what the cut left: its pieces, each split again in turn
        for &c in &cells {
            if g[c] == lab {
                fill(&mut g, gwu, ghu, c, lab, next, &mut stack, &mut buf);
                queue.push((next, lvl + 1, buf.clone()));
                next += 1;
            }
        }
    }
}

// ---------------------------------------------------------------- 5. the pieces

/// the outline of the cells labelled `lab` (walked along cell sides, the region on the left), in cells
fn outline(g: &[i32], gw: i64, gh: i64, lab: i32, start: usize) -> Vec<f64> {
    let ins = |x: i64, y: i64| x >= 0 && y >= 0 && x < gw && y < gh && g[(y * gw + x) as usize] == lab;
    let (sx, sy) = (start as i64 % gw, start as i64 / gw);
    let (mut x, mut y, mut d) = (sx, sy, 0usize);
    const L: [[i64; 2]; 4] = [[0, 0], [-1, 0], [-1, -1], [0, -1]];
    const R: [[i64; 2]; 4] = [[0, -1], [0, 0], [-1, 0], [-1, -1]];
    const DX: [i64; 4] = [1, 0, -1, 0];
    const DY: [i64; 4] = [0, 1, 0, -1];
    let mut pts = Vec::new();
    for _ in 0..4 * g.len() {
        pts.push(x as f64);
        pts.push(y as f64);
        let left = ins(x + L[d][0], y + L[d][1]);
        let right = ins(x + R[d][0], y + R[d][1]);
        if (left && right) || (!left && right) {
            d = (d + 3) % 4;
        } else if !left && !right {
            d = (d + 1) % 4;
        }
        x += DX[d];
        y += DY[d];
        if x == sx && y == sy {
            break;
        }
    }
    pts
}

/// Douglas-Peucker on a closed ring
fn simplify(ring: &[f64], tol: f64) -> Vec<f64> {
    let n = ring.len() / 2;
    if n < 4 {
        return ring.to_vec();
    }
    let mut keepv = vec![false; n];
    keepv[0] = true;
    let (mut far, mut fd) = (0usize, -1.0);
    for k in 1..n {
        let d = (ring[2 * k] - ring[0]).hypot(ring[2 * k + 1] - ring[1]);
        if d > fd {
            fd = d;
            far = k;
        }
    }
    keepv[far] = true;
    let mut stack = vec![(0usize, far), (far, n)];
    while let Some((a, b)) = stack.pop() {
        let (ax, ay) = (ring[2 * a], ring[2 * a + 1]);
        let (bx, by) = (ring[2 * (b % n)], ring[2 * (b % n) + 1]);
        let l = (bx - ax).hypot(by - ay);
        let l = if l == 0.0 { 1e-9 } else { l };
        let (mut best, mut bd) = (usize::MAX, tol);
        for k in a + 1..b {
            let (px, py) = (ring[2 * (k % n)], ring[2 * (k % n) + 1]);
            let d = ((bx - ax) * (ay - py) - (ax - px) * (by - ay)).abs() / l;
            if d > bd {
                bd = d;
                best = k;
            }
        }
        if best != usize::MAX {
            keepv[best % n] = true;
            stack.push((a, best));
            stack.push((best, b));
        }
    }
    let mut out = Vec::new();
    for k in 0..n {
        if keepv[k] {
            out.push(ring[2 * k]);
            out.push(ring[2 * k + 1]);
        }
    }
    out
}

struct Freed {
    gw: usize,
    gh: usize,
    px: f64,
    u0: f64,
    v0: f64,
    mask: Vec<u8>,
}

struct Pieces {
    outlines: Vec<Vec<f32>>,
    info: Vec<(f64, f64, f64)>,
    freed: Freed,
    holes: Vec<Vec<f32>>,
}

fn pieces_of(b: &Blow, cracks: &[Crack], boundary: Option<&[f64]>) -> Pieces {
    let px = b.px;
    // the raster: over what may come away, a few cells round it, on the face
    let (mut a0, mut a1, mut c0, mut c1) = (f64::INFINITY, f64::NEG_INFINITY, f64::INFINITY, f64::NEG_INFINITY);
    if let Some(bd) = boundary {
        let mut k = 0;
        while k < bd.len() {
            a0 = a0.min(bd[k]);
            a1 = a1.max(bd[k]);
            c0 = c0.min(bd[k + 1]);
            c1 = c1.max(bd[k + 1]);
            k += 2;
        }
    } else {
        let rr = b.rc * 2.8;
        a0 = b.u - rr;
        a1 = b.u + rr;
        c0 = b.v - rr;
        c1 = b.v + rr;
    }
    let u0 = (a0 - 6.0 * px).max(0.0);
    let v0 = (c0 - 6.0 * px).max(0.0);
    let uu1 = b.w.min(a1 + 6.0 * px);
    let vv1 = b.h.min(c1 + 6.0 * px);
    let gw = (((uu1 - u0) / px).ceil() as i64).max(1);
    let gh = (((vv1 - v0) / px).ceil() as i64).max(1);
    let (gwu, ghu) = (gw as usize, gh as usize);
    let mut g = vec![1i32; gwu * ghu];
    for c in cracks {
        let mut k = 2;
        while k < c.pts.len() {
            line_cells(&mut g, gw, gh, (c.pts[k - 2] as f64 - u0) / px, (c.pts[k - 1] as f64 - v0) / px, (c.pts[k] as f64 - u0) / px, (c.pts[k + 1] as f64 - v0) / px, 0);
            k += 2;
        }
    }
    let (mut stack, mut buf) = (Vec::new(), Vec::new());
    let mut r = b.dice(0x3c6e_f372);
    let mut outlines = Vec::new();
    let mut info = Vec::new();
    let mut mask = vec![0u8; gwu * ghu];
    let open_foot = v0 > 1e-6;
    let open_top = vv1 < b.h - 1e-6;
    let mut lab = 2;
    for c in 0..g.len() {
        if g[c] != 1 {
            continue;
        }
        let n = fill(&mut g, gwu, ghu, c, 1, lab, &mut stack, &mut buf);
        let (mut su, mut sv, mut held) = (0.0, 0.0, false);
        for &k in &buf {
            let (x, y) = (k % gwu, k / gwu);
            su += x as f64;
            sv += y as f64;
            if x == 0 || x == gwu - 1 || (y == 0 && open_foot) || (y == ghu - 1 && open_top) {
                held = true;
            }
        }
        let area = n as f64 * px * px;
        let cu = u0 + (su / n as f64 + 0.5) * px;
        let cv = v0 + (sv / n as f64 + 0.5) * px;
        let mut free = false;
        if !held {
            if let Some(bd) = boundary {
                let (x, y) = (c % gwu, c / gwu);
                free = inside(bd, u0 + (x as f64 + 0.5) * px, v0 + (y as f64 + 0.5) * px);
            } else if b.spall > 0.0 {
                let dc = (cu - b.u).hypot(cv - b.v);
                free = area < 0.006 && dc < b.rc * 1.6 && r.next() < b.spall * (1.0 - dc / (b.rc * 1.6));
            }
        }
        if free && n >= 4 {
            let ring = simplify(&outline(&g, gw, gh, lab, c), 2.2 * (0.005 / px).min(1.0));
            if ring.len() >= 6 {
                let mut o = Vec::with_capacity(ring.len());
                let mut k = 0;
                while k < ring.len() {
                    o.push((u0 + ring[k] * px) as f32);
                    o.push((v0 + ring[k + 1] * px) as f32);
                    k += 2;
                }
                outlines.push(o);
                info.push((area, cu, cv));
                for &q in &buf {
                    mask[q] = 1;
                }
            }
        }
        lab += 1;
    }
    // the holes: the freed cells grown by two (over the cracks between pieces), each run of them outlined
    let mut hole = vec![0i32; gwu * ghu];
    for c in 0..g.len() {
        if mask[c] == 0 {
            continue;
        }
        let (x, y) = ((c % gwu) as i64, (c / gwu) as i64);
        for j in 0.max(y - 2)..=(gh - 1).min(y + 2) {
            for i in 0.max(x - 2)..=(gw - 1).min(x + 2) {
                hole[(j * gw + i) as usize] = 1;
            }
        }
    }
    let mut holes = Vec::new();
    let mut hl = 2;
    for c in 0..hole.len() {
        if hole[c] != 1 {
            continue;
        }
        fill(&mut hole, gwu, ghu, c, 1, hl, &mut stack, &mut buf);
        let ring = simplify(&outline(&hole, gw, gh, hl, c), 1.6 * (0.005 / px).min(1.0));
        if ring.len() >= 6 {
            let mut h = Vec::with_capacity(ring.len());
            let mut k = 0;
            while k < ring.len() {
                h.push((u0 + ring[k] * px) as f32);
                h.push((v0 + ring[k + 1] * px) as f32);
                k += 2;
            }
            holes.push(h);
        }
        hl += 1;
    }
    Pieces { outlines, info, freed: Freed { gw: gwu, gh: ghu, px, u0, v0, mask }, holes }
}

// ---------------------------------------------------------------- the pattern, to JavaScript

/// A blow's crack pattern (src/destruct/crackPattern.ts reads it): its cracks, the pieces it frees, where they were,
/// the holes they left and the outline of what comes away. Flat arrays, each list with its starts (in floats).
#[wasm_bindgen]
pub struct CrackPatternOut {
    crack_pts: Vec<f32>,
    crack_half: Vec<f32>,
    crack_at: Vec<u32>,
    piece_pts: Vec<f32>,
    piece_at: Vec<u32>,
    piece_info: Vec<f32>,
    freed_dims: Vec<f64>,
    freed_mask: Vec<u8>,
    hole_pts: Vec<f32>,
    hole_at: Vec<u32>,
    boundary: Vec<f32>,
}

#[wasm_bindgen]
impl CrackPatternOut {
    pub fn crack_pts(&self) -> Vec<f32> { self.crack_pts.clone() }
    pub fn crack_half(&self) -> Vec<f32> { self.crack_half.clone() }
    pub fn crack_at(&self) -> Vec<u32> { self.crack_at.clone() }
    pub fn piece_pts(&self) -> Vec<f32> { self.piece_pts.clone() }
    pub fn piece_at(&self) -> Vec<u32> { self.piece_at.clone() }
    pub fn piece_info(&self) -> Vec<f32> { self.piece_info.clone() }
    pub fn freed_dims(&self) -> Vec<f64> { self.freed_dims.clone() }
    pub fn freed_mask(&self) -> Vec<u8> { self.freed_mask.clone() }
    pub fn hole_pts(&self) -> Vec<f32> { self.hole_pts.clone() }
    pub fn hole_at(&self) -> Vec<u32> { self.hole_at.clone() }
    pub fn boundary(&self) -> Vec<f32> { self.boundary.clone() }
}

/// The cracks and freed pieces a blow makes. `p`: w, h, u, v, ru, rv, peak, core, rc, block length, course height
/// (0 0: no joints), open, breach, spall, hole rx, ry (0 0: none), chip u0, u1, v, e (e < 0: none), px, seed.
#[wasm_bindgen]
pub fn crack_pattern(p: &[f64]) -> CrackPatternOut {
    let g = |k: usize| p.get(k).copied().unwrap_or(0.0);
    let b = Blow {
        w: g(0), h: g(1), u: g(2), v: g(3), ru: g(4), rv: g(5), peak: g(6), core: g(7), rc: g(8), bl: g(9), bh: g(10), open: g(11),
        breach: g(12), spall: g(13),
        hole: if g(14) > 0.0 { Some((g(14), g(15))) } else { None },
        chip: if g(19) >= 0.0 && (g(16) != 0.0 || g(17) != 0.0) { Some((g(16), g(17), g(18), g(19))) } else { None },
        px: if g(20) > 0.0 { g(20) } else { PX },
        seed: g(21),
    };
    let mut near = Near::new(b.w, b.h);
    let mut cracks: Vec<Crack> = Vec::new();
    let poly = if b.breach > 0.0 {
        Some(breach_edges(&b, &mut near, &mut cracks))
    } else if b.hole.is_some() {
        Some(hole_edge(&b, &mut near, &mut cracks))
    } else if b.chip.is_some() {
        Some(chip_edge(&b, &mut near, &mut cracks))
    } else {
        None
    };
    let boundary: Option<Vec<f64>> = poly.filter(|q| q.len() >= 6).map(|q| q.iter().map(|&x| x as f32 as f64).collect());
    trace_cracks(&b, &mut near, &mut cracks);
    if let Some(bd) = &boundary {
        chunks_in(&b, bd, &mut cracks);
    }
    if b.core > 0.0 {
        crush_core(&b, &mut cracks);
    }
    let pieces = if boundary.is_some() || b.spall > 0.0 { Some(pieces_of(&b, &cracks, boundary.as_deref())) } else { None };
    let mut out = CrackPatternOut {
        crack_pts: Vec::new(), crack_half: Vec::new(), crack_at: Vec::new(), piece_pts: Vec::new(), piece_at: Vec::new(), piece_info: Vec::new(),
        freed_dims: vec![0.0; 5], freed_mask: Vec::new(), hole_pts: Vec::new(), hole_at: Vec::new(),
        boundary: boundary.as_ref().map(|q| q.iter().map(|&x| x as f32).collect()).unwrap_or_default(),
    };
    for c in &cracks {
        out.crack_at.push(out.crack_pts.len() as u32);
        out.crack_pts.extend_from_slice(&c.pts);
        out.crack_half.extend_from_slice(&c.half);
    }
    out.crack_at.push(out.crack_pts.len() as u32);
    if let Some(pc) = pieces {
        for (o, (area, cu, cv)) in pc.outlines.iter().zip(pc.info.iter()) {
            out.piece_at.push(out.piece_pts.len() as u32);
            out.piece_pts.extend_from_slice(o);
            out.piece_info.extend_from_slice(&[*area as f32, *cu as f32, *cv as f32]);
        }
        for h in &pc.holes {
            out.hole_at.push(out.hole_pts.len() as u32);
            out.hole_pts.extend_from_slice(h);
        }
        let f = pc.freed;
        out.freed_dims = vec![f.gw as f64, f.gh as f64, f.px, f.u0, f.v0];
        out.freed_mask = f.mask;
    }
    out.piece_at.push(out.piece_pts.len() as u32);
    out.hole_at.push(out.hole_pts.len() as u32);
    out
}

// ---------------------------------------------------------------- roughening the broken faces

/// (native only: each phase's seconds, summed over calls, for examples/roughbench.rs)
#[cfg(not(target_arch = "wasm32"))]
pub static PHASES: std::sync::Mutex<[f64; 9]> = std::sync::Mutex::new([0.0; 9]);
#[cfg(not(target_arch = "wasm32"))]
fn phase(k: usize, t: &mut std::time::Instant) {
    PHASES.lock().unwrap()[k] += t.elapsed().as_secs_f64();
    *t = std::time::Instant::now();
}
#[cfg(target_arch = "wasm32")]
#[inline]
fn phase(_k: usize, _t: &mut ()) {}
#[cfg(not(target_arch = "wasm32"))]
fn clock() -> std::time::Instant {
    std::time::Instant::now()
}
#[cfg(target_arch = "wasm32")]
#[inline]
fn clock() {}

/// A broken mesh with its broken faces split to `len` and moved by one 3D self-affine noise field (so pieces that met
/// still fit), the solid's own faces flat and still (src/destruct/crackFracture.ts roughen reads it).
#[wasm_bindgen]
pub struct RoughOut {
    positions: Vec<f32>,
    normals: Vec<f32>,
    uvs: Vec<f32>,
    indices: Vec<u32>,
    outer: u32,
}

#[wasm_bindgen]
impl RoughOut {
    pub fn positions(&self) -> Vec<f32> { self.positions.clone() }
    pub fn normals(&self) -> Vec<f32> { self.normals.clone() }
    pub fn uvs(&self) -> Vec<f32> { self.uvs.clone() }
    pub fn indices(&self) -> Vec<u32> { self.indices.clone() }
    pub fn outer(&self) -> u32 { self.outer }
}

/// the places of a mesh: its vertices' positions to 0.05 mm, copies of a corner (and points a hair apart) one place
struct Places {
    q: Vec<[i32; 3]>,
    map: FxMap<(i32, i32, i32), u32>,
}
impl Places {
    fn find(&self, x: i32, y: i32, z: i32) -> Option<u32> {
        self.map.get(&(x, y, z)).copied()
    }
    fn of(&mut self, x: f64, y: f64, z: f64) -> u32 {
        let (fx, fy, fz) = (x * 2e4, y * 2e4, z * 2e4);
        let (xx, yy, zz) = (jround(fx) as i32, jround(fy) as i32, jround(fz) as i32);
        if let Some(k) = self.find(xx, yy, zz) {
            return k;
        }
        // (only the steps it is near the edge of: a copy computed a hair away rounds there)
        let st = |f: f64, i: i32| -> i32 { if f - i as f64 > 0.3 { 1 } else if f - (i as f64) < -0.3 { -1 } else { 0 } };
        let (sx, sy, sz) = (st(fx, xx), st(fy, yy), st(fz, zz));
        if sx != 0 || sy != 0 || sz != 0 {
            for a in 0..=sx.abs() {
                for b in 0..=sy.abs() {
                    for c in 0..=sz.abs() {
                        if a == 0 && b == 0 && c == 0 {
                            continue;
                        }
                        if let Some(k) = self.find(xx + a * sx, yy + b * sy, zz + c * sz) {
                            return k;
                        }
                    }
                }
            }
        }
        let k = self.q.len() as u32;
        self.q.push([xx, yy, zz]);
        self.map.insert((xx, yy, zz), k);
        k
    }
    #[inline]
    fn pos(&self, q: u32) -> [f64; 3] {
        let p = self.q[q as usize];
        [p[0] as f64 / 2e4, p[1] as f64 / 2e4, p[2] as f64 / 2e4]
    }
}

/// Roughen a broken mesh: `outer` the index count of the solid's own faces (first), the rest broken faces; `len` the
/// longest edge left on a broken face, `amp` how far they move, `big`..`small` the noise's wavelengths.
#[wasm_bindgen]
#[allow(clippy::too_many_arguments)]
pub fn roughen(positions: &[f32], normals: &[f32], uvs: &[f32], indices: &[u32], outer: u32, len: f64, amp: f64, big: f64, small: f64, seed: i32) -> RoughOut {
    #[allow(unused_mut, clippy::let_unit_value)]
    let mut tc = clock();
    let mut p: Vec<f64> = positions.iter().map(|&x| x as f64).collect();
    let mut nm: Vec<f64> = normals.iter().map(|&x| x as f64).collect();
    let mut tx: Vec<f64> = uvs.iter().map(|&x| x as f64).collect();
    let mut tris: Vec<u32> = indices.to_vec();
    let mut brk: Vec<bool> = (0..tris.len() / 3).map(|t| (t * 3) as u32 >= outer).collect();
    let mut places = Places { q: Vec::new(), map: FxMap::default() };
    let mut pid: Vec<u32> = (0..p.len() / 3).map(|i| places.of(p[3 * i], p[3 * i + 1], p[3 * i + 2])).collect();

    phase(0, &mut tc);
    // T-junctions: where the parts of what stays meet, one side's edge may run past a corner of the other's; moved
    // apart they would open a slit, so each such edge (a triangle on one side only) is split at every broken face's
    // place lying on it first
    {
        let mut cnt: FxMap<u64, u32> = FxMap::default();
        for t in tris.chunks_exact(3) {
            for e in 0..3 {
                *cnt.entry(pair(pid[t[e] as usize], pid[t[(e + 1) % 3] as usize])).or_insert(0) += 1;
            }
        }
        const G: f64 = 0.05;
        let cell = |x: f64, y: f64, z: f64| ((x / G).floor() as i32, (y / G).floor() as i32, (z / G).floor() as i32);
        let mut bp = vec![false; places.q.len()];
        for (t, &b) in brk.iter().enumerate() {
            if b {
                for k in 0..3 {
                    bp[pid[tris[3 * t + k] as usize] as usize] = true;
                }
            }
        }
        // (a corner lying on another face's edge ends edges of its own with a triangle on one side only: the
        // candidates are those edges' broken corners, on a grid of 5 cm cells)
        let mut cand = vec![false; places.q.len()];
        for t in tris.chunks_exact(3) {
            for e in 0..3 {
                let (a, c) = (pid[t[e] as usize], pid[t[(e + 1) % 3] as usize]);
                if cnt.get(&pair(a, c)).copied().unwrap_or(0) == 1 {
                    cand[a as usize] |= bp[a as usize];
                    cand[c as usize] |= bp[c as usize];
                }
            }
        }
        phase(6, &mut tc);
        let mut at = vec![0u32; places.q.len()];
        for (i, &q) in pid.iter().enumerate() {
            at[q as usize] = i as u32;
        }
        phase(7, &mut tc);
        let mut cells: FxMap<(i32, i32, i32), Vec<u32>> = FxMap::default();
        for (q, &c) in cand.iter().enumerate() {
            if c {
                let [x, y, z] = places.pos(q as u32);
                cells.entry(cell(x, y, z)).or_default().push(q as u32);
            }
        }
        let mut on: Vec<(u32, f64)> = Vec::new();
        let mut t = 0;
        while t < tris.len() / 3 {
            for e in 0..3 {
                let (ia, ib, ix) = (tris[3 * t + e] as usize, tris[3 * t + (e + 1) % 3] as usize, tris[3 * t + (e + 2) % 3] as usize);
                // (a broken face's corner lies only on an edge one of whose ends is a broken face's too: where a broken
                // face meets an own face, their boundary's ends are both's; the long edges among own faces are skipped)
                if !bp[pid[ia] as usize] && !bp[pid[ib] as usize] {
                    continue;
                }
                if cnt.get(&pair(pid[ia], pid[ib])).copied().unwrap_or(0) != 1 {
                    continue;
                }
                let (ax, ay, az) = (p[3 * ia], p[3 * ia + 1], p[3 * ia + 2]);
                let (dx, dy, dz) = (p[3 * ib] - ax, p[3 * ib + 1] - ay, p[3 * ib + 2] - az);
                let l2 = dx * dx + dy * dy + dz * dz;
                if l2 < 1e-10 {
                    continue;
                }
                on.clear();
                // (the cells under the edge's box, each once)
                let (c0, c1) = (cell(ax.min(ax + dx) - 1e-4, ay.min(ay + dy) - 1e-4, az.min(az + dz) - 1e-4), cell(ax.max(ax + dx) + 1e-4, ay.max(ay + dy) + 1e-4, az.max(az + dz) + 1e-4));
                for i in c0.0..=c1.0 {
                    for j in c0.1..=c1.1 {
                        for k in c0.2..=c1.2 {
                            let Some(list) = cells.get(&(i, j, k)) else { continue };
                            for &q in list {
                                if q == pid[ia] || q == pid[ib] {
                                    continue;
                                }
                                let [qx, qy, qz] = places.pos(q);
                                let (px, py, pz) = (qx - ax, qy - ay, qz - az);
                                let f2 = (px * dx + py * dy + pz * dz) / l2;
                                if f2 <= 1e-4 || f2 >= 1.0 - 1e-4 {
                                    continue;
                                }
                                let (ex, ey, ez) = (px - dx * f2, py - dy * f2, pz - dz * f2);
                                if ex * ex + ey * ey + ez * ez < 1e-9 && !on.iter().any(|&(qq, _)| qq == q) {
                                    on.push((q, f2));
                                }
                            }
                        }
                    }
                }
                if on.is_empty() {
                    continue;
                }
                accra_ground::small::sort(&mut on, |u, w| u.1 < w.1);
                // the triangle as a fan from its far corner over the edge's new points (each a vertex of its own)
                let mut prev = ia as u32;
                let mut fan: Vec<u32> = Vec::new();
                for &(q, f) in &on {
                    let v = (p.len() / 3) as u32;
                    let src = at[q as usize] as usize;
                    p.extend_from_slice(&[p[3 * src], p[3 * src + 1], p[3 * src + 2]]);
                    nm.extend_from_slice(&[
                        nm[3 * ia] + (nm[3 * ib] - nm[3 * ia]) * f,
                        nm[3 * ia + 1] + (nm[3 * ib + 1] - nm[3 * ia + 1]) * f,
                        nm[3 * ia + 2] + (nm[3 * ib + 2] - nm[3 * ia + 2]) * f,
                    ]);
                    tx.extend_from_slice(&[tx[2 * ia] + (tx[2 * ib] - tx[2 * ia]) * f, tx[2 * ia + 1] + (tx[2 * ib + 1] - tx[2 * ia + 1]) * f]);
                    pid.push(q);
                    fan.extend_from_slice(&[prev, v, ix as u32]);
                    prev = v;
                }
                fan.extend_from_slice(&[prev, ib as u32, ix as u32]);
                tris[3 * t] = fan[0];
                tris[3 * t + 1] = fan[1];
                tris[3 * t + 2] = fan[2];
                let bt = brk[t];
                for k in (3..fan.len()).step_by(3) {
                    tris.extend_from_slice(&fan[k..k + 3]);
                    brk.push(bt);
                }
                break;
            }
            t += 1;
        }
    }

    phase(1, &mut tc);
    // longest-edge bisection of the broken faces; every triangle along a split edge (its own face or a broken one) is
    // split there too, so no edge is left with a point in its middle
    let len2 = len * len;
    let d2 = |p: &Vec<f64>, i: u32, j: u32| {
        let (i, j) = (i as usize * 3, j as usize * 3);
        (p[i] - p[j]).powi(2) + (p[i + 1] - p[j + 1]).powi(2) + (p[i + 2] - p[j + 2]).powi(2)
    };
    let mut mids: FxMap<u64, u32> = FxMap::default();
    let mut split: FxMap<u64, ()> = FxMap::default();
    // (the places on broken faces, grown as the faces are split)
    let mut on_brk = vec![false; places.q.len()];
    for t in 0..brk.len() {
        if brk[t] {
            for k in 0..3 {
                on_brk[pid[tris[3 * t + k] as usize] as usize] = true;
            }
        }
    }
    fn near_brk(pid: &[u32], on: &[bool], a: u32, b: u32, c: u32) -> bool {
        let f = |v: u32| on.get(pid[v as usize] as usize).copied().unwrap_or(true);
        f(a) || f(b) || f(c)
    }
    for _ in 0..12 {
        split.clear();
        for t in 0..brk.len() {
            if !brk[t] {
                continue;
            }
            let (a, c, e) = (tris[3 * t], tris[3 * t + 1], tris[3 * t + 2]);
            let (l0, l1, l2) = (d2(&p, a, c), d2(&p, c, e), d2(&p, e, a));
            let m = l0.max(l1).max(l2);
            if m > len2 {
                let k = if m == l0 { pair(pid[a as usize], pid[c as usize]) } else if m == l1 { pair(pid[c as usize], pid[e as usize]) } else { pair(pid[e as usize], pid[a as usize]) };
                split.insert(k, ());
            }
        }
        if split.is_empty() {
            break;
        }
        let n0 = brk.len();
        for t in 0..n0 {
            let (v0, v1, v2) = (tris[3 * t], tris[3 * t + 1], tris[3 * t + 2]);
            // (an own face's triangle away from every broken face shares no edge with one)
            if !brk[t] && !near_brk(&pid, &on_brk, v0, v1, v2) {
                continue;
            }
            let (mut best, mut bl) = (-1i32, -1.0);
            if split.contains_key(&pair(pid[v0 as usize], pid[v1 as usize])) {
                bl = d2(&p, v0, v1);
                best = 0;
            }
            if split.contains_key(&pair(pid[v1 as usize], pid[v2 as usize])) {
                let l = d2(&p, v1, v2);
                if l > bl {
                    bl = l;
                    best = 1;
                }
            }
            if split.contains_key(&pair(pid[v2 as usize], pid[v0 as usize])) {
                let l = d2(&p, v2, v0);
                if l > bl {
                    best = 2;
                }
            }
            if best < 0 {
                continue;
            }
            let (a, c, e) = match best {
                0 => (v0, v1, v2),
                1 => (v1, v2, v0),
                _ => (v2, v0, v1),
            };
            // (an edge's middle, by its two vertices; placed from the two places, so every copy of it is the same point)
            let key = if a < c { ((a as u64) << 32) | c as u64 } else { ((c as u64) << 32) | a as u64 };
            let m = match mids.get(&key) {
                Some(&m) => m,
                None => {
                    let m = (p.len() / 3) as u32;
                    let (pa, pc) = (places.q[pid[a as usize] as usize], places.q[pid[c as usize] as usize]);
                    let (x, y, z) = ((pa[0] as f64 + pc[0] as f64) / 4e4, (pa[1] as f64 + pc[1] as f64) / 4e4, (pa[2] as f64 + pc[2] as f64) / 4e4);
                    p.extend_from_slice(&[x, y, z]);
                    let (ai, ci) = (a as usize, c as usize);
                    nm.extend_from_slice(&[(nm[3 * ai] + nm[3 * ci]) / 2.0, (nm[3 * ai + 1] + nm[3 * ci + 1]) / 2.0, (nm[3 * ai + 2] + nm[3 * ci + 2]) / 2.0]);
                    tx.extend_from_slice(&[(tx[2 * ai] + tx[2 * ci]) / 2.0, (tx[2 * ai + 1] + tx[2 * ci + 1]) / 2.0]);
                    let q = places.of(x, y, z);
                    pid.push(q);
                    if q as usize >= on_brk.len() {
                        on_brk.resize(q as usize + 1, false);
                    }
                    if brk[t] {
                        on_brk[q as usize] = true;
                    }
                    mids.insert(key, m);
                    m
                }
            };
            tris[3 * t] = a;
            tris[3 * t + 1] = m;
            tris[3 * t + 2] = e;
            tris.extend_from_slice(&[m, c, e]);
            let bt = brk[t];
            brk.push(bt);
        }
    }

    phase(2, &mut tc);
    // which places lie on the solid's own faces (up to three of their normals there): those move only along them
    let np = places.q.len();
    let nv = p.len() / 3;
    let mut own_n = vec![0f64; np * 9];
    let mut own_c = vec![0u8; np];
    let mut on_broken = vec![false; np];
    for t in 0..brk.len() {
        for k in 0..3 {
            let i = tris[3 * t + k] as usize;
            let q = pid[i] as usize;
            if brk[t] {
                on_broken[q] = true;
                continue;
            }
            let c = own_c[q] as usize;
            let (nx, ny, nz) = (nm[3 * i], nm[3 * i + 1], nm[3 * i + 2]);
            let dup = (0..c).any(|m| (own_n[q * 9 + 3 * m] * nx + own_n[q * 9 + 3 * m + 1] * ny + own_n[q * 9 + 3 * m + 2] * nz).abs() > 0.999);
            if !dup && c < 3 {
                own_n[q * 9 + 3 * c] = nx;
                own_n[q * 9 + 3 * c + 1] = ny;
                own_n[q * 9 + 3 * c + 2] = nz;
                own_c[q] = c as u8 + 1;
            }
        }
    }
    // (any place on an edge with a triangle on one side only: a mismatch the splitting did not mend, held still)
    let mut held = vec![false; np];
    {
        let mut cnt: FxMap<u64, u32> = FxMap::default();
        for t in tris.chunks_exact(3) {
            for e in 0..3 {
                let (a, c) = (pid[t[e] as usize], pid[t[(e + 1) % 3] as usize]);
                if a != c {
                    *cnt.entry(pair(a, c)).or_insert(0) += 1;
                }
            }
        }
        for t in 0..brk.len() {
            if !brk[t] {
                continue;
            }
            for e in 0..3 {
                let (a, c) = (pid[tris[3 * t + e] as usize], pid[tris[3 * t + (e + 1) % 3] as usize]);
                if a != c && cnt.get(&pair(a, c)).copied().unwrap_or(0) == 1 {
                    held[a as usize] = true;
                    held[c as usize] = true;
                }
            }
        }
    }
    // how far each broken place is from the solid's own faces, in rings: the roughness grows from nothing at them to
    // its full depth two rings in
    let mut ring = vec![255u8; np];
    for q in 0..np {
        if on_broken[q] && (own_c[q] > 0 || held[q]) {
            ring[q] = 0;
        }
    }
    for r in 0..3u8 {
        for t in 0..brk.len() {
            if !brk[t] {
                continue;
            }
            let (a, c, e) = (pid[tris[3 * t] as usize] as usize, pid[tris[3 * t + 1] as usize] as usize, pid[tris[3 * t + 2] as usize] as usize);
            if ring[a].min(ring[c]).min(ring[e]) == r {
                for q in [a, c, e] {
                    if ring[q] > r + 1 {
                        ring[q] = r + 1;
                    }
                }
            }
        }
    }
    phase(3, &mut tc);
    // each touched place's move: one 3D noise field (so two pieces that met still meet)
    let mut dmove = vec![0f64; np * 3];
    let mut basis: Vec<[f64; 3]> = Vec::with_capacity(3);
    for q in 0..np {
        if !on_broken[q] || own_c[q] > 0 || held[q] {
            continue;
        }
        let ramp = (ring[q] as f64 / 2.0).min(1.0);
        let [x, y, z] = places.pos(q as u32);
        let a = amp * ramp;
        let mut dx = a * fbm3(x, y, z, big, small, 0.8, seed);
        let mut dy = a * fbm3(x, y, z, big, small, 0.8, seed.wrapping_add(1));
        let mut dz = a * fbm3(x, y, z, big, small, 0.8, seed.wrapping_add(2));
        basis.clear();
        for m in 0..own_c[q] as usize {
            let (mut nx, mut ny, mut nz) = (own_n[q * 9 + 3 * m], own_n[q * 9 + 3 * m + 1], own_n[q * 9 + 3 * m + 2]);
            for bv in &basis {
                let dq = nx * bv[0] + ny * bv[1] + nz * bv[2];
                nx -= dq * bv[0];
                ny -= dq * bv[1];
                nz -= dq * bv[2];
            }
            let l = (nx * nx + ny * ny + nz * nz).sqrt();
            if l < 1e-3 {
                continue;
            }
            let (nx, ny, nz) = (nx / l, ny / l, nz / l);
            basis.push([nx, ny, nz]);
            let dd = dx * nx + dy * ny + dz * nz;
            dx -= dd * nx;
            dy -= dd * ny;
            dz -= dd * nz;
        }
        dmove[3 * q] = dx;
        dmove[3 * q + 1] = dy;
        dmove[3 * q + 2] = dz;
    }
    phase(4, &mut tc);
    let mut qp = vec![0f32; p.len()];
    for i in 0..nv {
        let q = pid[i] as usize;
        for k in 0..3 {
            qp[3 * i + k] = (p[3 * i + k] + dmove[3 * q + k]) as f32;
        }
    }
    // the broken faces' normals, smooth over them
    let mut acc = vec![0f64; np * 3];
    let mut used = vec![false; nv];
    for t in 0..brk.len() {
        if !brk[t] {
            continue;
        }
        let (a, c, e) = (tris[3 * t] as usize, tris[3 * t + 1] as usize, tris[3 * t + 2] as usize);
        let (ux, uy, uz) = ((qp[3 * c] - qp[3 * a]) as f64, (qp[3 * c + 1] - qp[3 * a + 1]) as f64, (qp[3 * c + 2] - qp[3 * a + 2]) as f64);
        let (vx, vy, vz) = ((qp[3 * e] - qp[3 * a]) as f64, (qp[3 * e + 1] - qp[3 * a + 1]) as f64, (qp[3 * e + 2] - qp[3 * a + 2]) as f64);
        let (nx, ny, nz) = (uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
        for i in [a, c, e] {
            let q = pid[i] as usize;
            acc[3 * q] += nx;
            acc[3 * q + 1] += ny;
            acc[3 * q + 2] += nz;
            used[i] = true;
        }
    }
    let mut nn: Vec<f32> = nm.iter().map(|&x| x as f32).collect();
    for i in 0..nv {
        if !used[i] {
            continue;
        }
        let q = pid[i] as usize;
        let l = (acc[3 * q].powi(2) + acc[3 * q + 1].powi(2) + acc[3 * q + 2].powi(2)).sqrt();
        let l = if l == 0.0 { 1.0 } else { l };
        nn[3 * i] = (acc[3 * q] / l) as f32;
        nn[3 * i + 1] = (acc[3 * q + 1] / l) as f32;
        nn[3 * i + 2] = (acc[3 * q + 2] / l) as f32;
    }
    let mut idx = Vec::with_capacity(tris.len());
    for t in 0..brk.len() {
        if !brk[t] {
            idx.extend_from_slice(&tris[3 * t..3 * t + 3]);
        }
    }
    let outer = idx.len() as u32;
    for t in 0..brk.len() {
        if brk[t] {
            idx.extend_from_slice(&tris[3 * t..3 * t + 3]);
        }
    }
    phase(5, &mut tc);
    RoughOut { positions: qp, normals: nn, uvs: tx.iter().map(|&x| x as f32).collect(), indices: idx, outer }
}

/// (native only) the output's sizes, for examples/roughbench.rs
#[cfg(not(target_arch = "wasm32"))]
impl RoughOut {
    pub fn sizes(&self) -> (usize, usize) {
        (self.positions.len() / 3, self.indices.len() / 3)
    }
}
