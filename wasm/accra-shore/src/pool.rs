//! The water that moves round a thing as it goes in and comes out: a square of it, some ten times the thing's width, that opens in a
//! hollow, stands up in a collar, comes back as a dome, runs out in rings, and is drawn up in a cone under what is lifted. A sheet of
//! water's own waves (the wave equation on a grid, nine neighbours a cell), pushed by plunge.rs; the numbers are those of the sketch
//! Kobina liked (docs/research/sea-shore/page/close.js). src/render/shore/plunge.ts draws it over the sea.
//!
//! Lengths are in a coconut's: times `l` for the thing it is (its half width over 10 cm), times in the root of that. Cost: nothing at
//! rest; while it moves, side x side cells twice a sixtieth of a second (160: some 50,000), four at a time. Nothing is allocated after `new`.

/// how wide it is, in a coconut's metres
pub const WIDE: f32 = 2.1;
const STEP: f32 = 0.0084;
/// the waves' speed there, m/s
const FAST: f32 = 0.55;
const MOST: f32 = 0.16;
const LUT: usize = 256;
/// how far out a push is felt, in its own radii
const REACH: f32 = 3.4;

pub struct Pool {
    pub n: usize,
    /// where its middle is, how high the sea stands there and how it leans (rise a metre east, a metre south), how large
    pub x: f32, pub z: f32, pub level: f32, pub lean: [f32; 2], pub l: f32,
    pub on: bool, pub used: f32,
    h: Vec<f32>, was: Vec<f32>, foam: Vec<f32>, push: Vec<f32>, froth: Vec<f32>,
    late: f32, quiet: f32,
    /// the most it stood up or down at the last step
    most: f32,
    /// as it is drawn, cell by cell, in half floats: its height, how it leans across and along (a little smoothed), its foam
    pub out: Vec<u16>,
}
/// a half float of one no larger than a few hundred; the smallest (under 0.00006) go to nothing
#[inline]
fn half(x: f32) -> u16 { let b = x.to_bits(); let e = b & 0x7FFF_FFFF; ((b >> 16) & 0x8000) as u16 | if e < 0x3880_0000 { 0 } else { ((e - 0x3800_0000) >> 13) as u16 } }
fn grain(i: usize, j: usize) -> f32 { let mut a = (i as u32).wrapping_mul(0x9E37_79B1) ^ (j as u32).wrapping_mul(0x85EB_CA77); a ^= a >> 15; a = a.wrapping_mul(0x2C1B_3C6D); a ^= a >> 13; (a >> 8) as f32 / 16777216.0 }

impl Pool {
    pub fn new(n: usize) -> Pool {
        let v = || vec![0f32; n * n];
        // (by the square of how far out it is, in its radii)
        let at = |k: usize| k as f32 / (LUT - 1) as f32 * REACH * REACH;
        let end = (-0.38 * REACH * REACH).exp() * 0.38;
        Pool { n, x: 0.0, z: 0.0, level: 0.0, lean: [0.0; 2], l: 1.0, on: false, used: 0.0, h: v(), was: v(), foam: v(), late: 0.0, quiet: 0.0, most: 0.0, out: vec![0; n * n * 4],
            push: (0..LUT).map(|k| { let q = at(k); (-q).exp() - 0.38 * (-0.38 * q).exp() + end * (q / (REACH * REACH)) }).collect(), froth: (0..LUT).map(|k| (-0.55 * at(k)).exp()).collect() }
    }
    pub fn lay(&mut self, x: f32, z: f32, level: f32, l: f32) {
        self.x = x; self.z = z; self.level = level; self.lean = [0.0; 2]; self.l = l; self.on = true; self.late = 0.0; self.quiet = 0.0; self.most = 0.0;
        for v in [&mut self.h, &mut self.was, &mut self.foam] { v.fill(0.0); }
        self.out.fill(0);
    }
    /// half its width, m
    pub fn half(&self) -> f32 { 0.5 * WIDE * self.l }
    pub fn holds(&self, x: f32, z: f32, l: f32) -> bool { self.on && self.l / l < 1.6 && l / self.l < 1.6 && (x - self.x).hypot(z - self.z) < 0.4 * self.half() }
    /// whether a drop's ring at (x, z) is for it: inside it, its cells fine enough, and still so rough that one more is not seen alone
    pub fn takes(&self, x: f32, z: f32) -> bool { self.on && self.l < 1.8 && self.most > 0.008 && (x - self.x).abs().max((z - self.z).abs()) < 0.84 * self.half() }
    /// the water pushed up by `w` m (under 0: down) round (x, z), `r` m wide each way. `still`: where it is put it stays till it falls
    /// back of itself; else it goes on the way it was pushed. `white`: beaten to froth
    pub fn push(&mut self, x: f32, z: f32, r: f32, w: f32, still: bool, white: f32) {
        let n = self.n;
        let cell = WIDE / n as f32;
        let (cx, cz, r, w) = ((x - self.x) / self.l / cell + 0.5 * n as f32, (z - self.z) / self.l / cell + 0.5 * n as f32, (r / self.l / cell).max(1.0), w / self.l);
        let far = r * REACH;
        let (i0, i1) = ((cx - far).max(1.0) as usize, ((cx + far) as usize + 1).min(n - 1));
        let (j0, j1) = ((cz - far).max(1.0) as usize, ((cz + far) as usize + 1).min(n - 1));
        let on = (LUT - 1) as f32 / (far * far);
        let keep = if still { 1.0 } else { 0.25 };
        for j in j0..j1 {
            let dz = j as f32 + 0.5 - cz;
            for i in i0..i1 {
                let dx = i as f32 + 0.5 - cx;
                let q = (dx * dx + dz * dz) * on;
                if q >= (LUT - 2) as f32 { continue; }
                let (k, f) = (q as usize, q.fract());
                let g = self.push[k] + (self.push[k + 1] - self.push[k]) * f;
                let o = j * n + i;
                self.h[o] += w * g;
                self.was[o] += w * g * keep;
                if white > 0.0 { self.foam[o] = self.foam[o].max(white * self.froth[k] * (0.55 + 0.6 * grain(i, j))).min(1.0); }
            }
        }
        self.quiet = 0.0;
    }
    fn wave(&mut self) {
        let n = self.n;
        let k = FAST * STEP / (WIDE / n as f32);
        // (no faster than the grid can carry it)
        let k = (k * k * 1.6).min(0.45) / 6.0;
        for j in 1..n - 1 {
            let (up, mid, dn) = (&self.h[(j - 1) * n..j * n], &self.h[j * n..(j + 1) * n], &self.h[(j + 1) * n..(j + 2) * n]);
            let to = &mut self.was[j * n + 1..(j + 1) * n - 1];
            let m = to.len();
            let (u0, u1, u2) = (&up[..m], &up[1..m + 1], &up[2..m + 2]);
            let (m0, m1, m2) = (&mid[..m], &mid[1..m + 1], &mid[2..m + 2]);
            let (d0, d1, d2) = (&dn[..m], &dn[1..m + 1], &dn[2..m + 2]);
            for i in 0..m {
                let c = m1[i];
                let lap = 4.0 * (u1[i] + d1[i] + m0[i] + m2[i]) + u0[i] + u2[i] + d0[i] + d2[i] - 20.0 * c;
                let v = c + (c - to[i] + k * lap) * 0.996;
                to[i] = (v * 0.9985).max(-MOST).min(MOST);
            }
        }
        std::mem::swap(&mut self.h, &mut self.was);
        // (what comes to its edge is let out, and not sent back)
        let e = n / 14;
        for j in 0..n {
            let a = j.min(n - 1 - j);
            let row = j * n;
            let whole = a < e;
            for i in 0..n {
                if !whole && i >= e && i < n - e { continue; }
                let d = a.min(i).min(n - 1 - i) as f32 / e as f32;
                let f = 0.94 + 0.06 * d.min(1.0);
                self.h[row + i] *= f; self.was[row + i] *= f;
            }
        }
    }
    /// how high it stands `far` m from its middle, m, on the whole
    pub fn round(&self, far: f32) -> f32 {
        let (n, c) = (self.n, self.n / 2);
        let d = ((far / self.l / (WIDE / n as f32)) as usize).min(c - 1);
        (self.h[c * n + c + d] + self.h[c * n + c - d] + self.h[(c + d) * n + c] + self.h[(c - d) * n + c]) * 0.25 * self.l
    }
    /// how high it stands at its middle, m
    pub fn middle(&self) -> f32 { self.h[self.n / 2 * self.n + self.n / 2] * self.l }
    /// `dt` s on
    pub fn step(&mut self, dt: f32) {
        if !self.on { return; }
        self.used += dt;
        self.late += dt / self.l.sqrt();
        let many = ((self.late / STEP) as usize).min(8);
        if many == 0 { return; }
        self.late = if many == 8 { 0.0 } else { self.late - many as f32 * STEP };
        for _ in 0..many { self.wave(); }
        let t = many as f32 * STEP;
        let (slow, fast) = ((-t * 0.55).exp(), (-t * 1.15).exp());
        let (mut high, mut white) = (0f32, 0f32);
        // (thin froth goes sooner than thick)
        for (f, h) in self.foam.iter_mut().zip(&self.h) { *f *= if *f > 0.3 { slow } else { fast }; high = high.max(h.abs()); white = white.max(*f); }
        self.write();
        self.most = high;
        self.quiet = if high < 0.0011 && white < 0.03 { self.quiet + t } else { 0.0 };
        if self.quiet > 0.4 { self.on = false; }
    }
    fn write(&mut self) {
        let n = self.n;
        let by = n as f32 / WIDE / 8.0;
        for j in 1..n - 1 {
            let (up, mid, dn) = (&self.h[(j - 1) * n..j * n], &self.h[j * n..(j + 1) * n], &self.h[(j + 1) * n..(j + 2) * n]);
            let (to, foam) = (&mut self.out[(j * n + 1) * 4..((j + 1) * n - 1) * 4], &self.foam[j * n + 1..(j + 1) * n - 1]);
            for ((((o, u), m), d), f) in to.chunks_exact_mut(4).zip(up.windows(3)).zip(mid.windows(3)).zip(dn.windows(3)).zip(foam) {
                let high = (4.0 * m[1] + 2.0 * (m[0] + m[2] + u[1] + d[1]) + u[0] + u[2] + d[0] + d[2]) / 16.0;
                let (x, z) = ((u[2] + 2.0 * m[2] + d[2]) - (u[0] + 2.0 * m[0] + d[0]), (d[0] + 2.0 * d[1] + d[2]) - (u[0] + 2.0 * u[1] + u[2]));
                o[0] = half(high); o[1] = half(x * by); o[2] = half(z * by); o[3] = half(*f);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn middle(p: &Pool) -> f32 { p.h[p.n / 2 * p.n + p.n / 2] }
    #[test]
    fn halves() { for (x, h) in [(0.0, 0), (1.0, 0x3C00), (-2.0, 0xC000), (0.5, 0x3800), (0.1, 0x2E66), (1e-6, 0)] { assert_eq!(half(x), h, "{x}"); } }
    #[test]
    fn a_hollow_comes_back_as_a_dome_and_runs_out() {
        let mut p = Pool::new(160);
        p.lay(5.0, 3.0, 0.0, 1.0);
        p.push(5.0, 3.0, 0.105, -0.085, true, 1.0);
        p.step(0.017);
        assert!(middle(&p) < -0.03, "{}", middle(&p));
        let (mut top, mut at) = (0f32, 0.0);
        for k in 0..60 { p.step(1.0 / 60.0); if middle(&p) > top { top = middle(&p); at = k as f32 / 60.0; } }
        println!("dome {top} m at {at} s");
        assert!(top > 0.02 && at < 0.6);
        for _ in 0..600 { p.step(1.0 / 60.0); }
        assert!(!p.on, "at rest in ten seconds");
    }
    #[test]
    fn a_cars_is_a_coconuts_drawn_larger() {
        let (mut a, mut b) = (Pool::new(96), Pool::new(96));
        a.lay(0.0, 0.0, 0.0, 1.0); b.lay(0.0, 0.0, 0.0, 9.0);
        a.push(0.0, 0.0, 0.1, -0.08, true, 0.0); b.push(0.0, 0.0, 0.9, -0.72, true, 0.0);
        for _ in 0..20 { a.step(0.0168); b.step(0.0504); }
        assert!(a.h.iter().zip(&b.h).all(|(a, b)| (a - b).abs() < 2e-3));
    }
}
