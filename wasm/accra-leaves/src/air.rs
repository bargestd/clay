//! The air at leaf height: a flat grid of wind that flows round walls and trunks (stable fluids: carry, push, project),
//! with the cars in it. What a car does comes out of the same sums at any speed: it shoves air out at its nose, drags it
//! along its side, and leaves a wake that spins and dies away. `k` is the wake's churning, which lifts leaves.
use crate::math::*;
use crate::world::*;
pub const FC: f32 = 0.15; pub const FX: usize = 120; pub const FZ: usize = 74;
#[derive(Clone, Copy)]
pub struct Car { pub x: f32, pub z: f32, pub dir: f32, pub speed: f32, pub kind: usize, pub on: bool }
pub struct Air { pub x0: f32, pub u: Vec<f32>, pub v: Vec<f32>, pub k: Vec<f32>, p: Vec<f32>, t: Vec<f32>, t2: Vec<f32>, t3: Vec<f32>, pub solid: Vec<bool> }
impl Air {
    pub fn new(x0: f32) -> Air { let n = FX * FZ; let mut a = Air::empty(x0, n); a.solids(); a }
    fn solids(&mut self) { for j in 0..FZ { for i in 0..FX { self.solid[j * FX + i] = ground(self.x0 + (i as f32 + 0.5) * FC, Z0 + (j as f32 + 0.5) * FC) > 0.6; } } }
    /// the window moves n segments along the street: the air in it stays where it is in the world
    pub fn scroll(&mut self, n: i32) { let d = n * (SEG / FC + 0.5) as i32; self.x0 += n as f32 * SEG;
        for a in [&mut self.u, &mut self.v, &mut self.k, &mut self.p] { for j in 0..FZ { let r = &mut a[j * FX..(j + 1) * FX]; if d > 0 { r.copy_within(d as usize.., 0); let e = r[FX - 1 - d as usize]; r[FX - d as usize..].fill(e); } else { let m = (-d) as usize; r.copy_within(..FX - m, m); let e = r[m]; r[..m].fill(e); } } }
        self.solids(); }
    fn empty(x0: f32, n: usize) -> Air { let solid = vec![false; n];
        Air { x0, u: vec![0.0; n], v: vec![0.0; n], k: vec![0.0; n], p: vec![0.0; n], t: vec![0.0; n], t2: vec![0.0; n], t3: vec![0.0; n], solid }
    }
    fn sample(a: &[f32], fx: f32, fz: f32) -> f32 {
        let (x, z) = (clamp(fx, 0.0, FX as f32 - 1.001), clamp(fz, 0.0, FZ as f32 - 1.001)); let (i, j) = (x as usize, z as usize); let (f, g) = (x - i as f32, z - j as f32); let o = j * FX + i;
        (a[o] * (1.0 - f) + a[o + 1] * f) * (1.0 - g) + (a[o + FX] * (1.0 - f) + a[o + FX + 1] * f) * g
    }
    /// wind (east, south) and the churning at a point
    pub fn at(&self, x: f32, z: f32) -> (f32, f32, f32) { let (a, b) = ((x - self.x0) / FC - 0.5, (z - Z0) / FC - 0.5); (Self::sample(&self.u, a, b), Self::sample(&self.v, a, b), Self::sample(&self.k, a, b)) }
    pub fn step(&mut self, dt: f32, time: f32, wind: f32, dx: f32, dz: f32, gust: f32, cars: &[Car], blow: (f32, f32, f32, f32)) {
        let n = FX * FZ; let s = dt / FC;
        for j in 0..FZ { for i in 0..FX { let o = j * FX + i; let (x, z) = (i as f32 - self.u[o] * s, j as f32 - self.v[o] * s);
            self.t[o] = Self::sample(&self.u, x, z); self.t2[o] = Self::sample(&self.v, x, z); self.t3[o] = Self::sample(&self.k, x, z); } }
        std::mem::swap(&mut self.u, &mut self.t); std::mem::swap(&mut self.v, &mut self.t2); std::mem::swap(&mut self.k, &mut self.t3);
        // the breeze above feeds it: gust fronts several metres across ride down the wind
        let mixin = 1.0 - (-dt * 1.4f32).exp(); let kd = (-dt * 1.5f32).exp();
        for j in 0..FZ { for i in 0..FX { let o = j * FX + i; let (x, z) = (self.x0 + i as f32 * FC, Z0 + j as f32 * FC);
            let (al, ac) = (x * dx + z * dz, z * dx - x * dz); let ph = al - time * (wind * 0.9 + 0.4);
            let g = noise(ph * 0.16, ac * 0.11 + time * 0.05, 1) * 0.7 + noise(ph * 0.55, ac * 0.4, 2) * 0.3; let g = ((g - 0.38) * 2.6).max(-0.75);
            let sw = (noise(ph * 0.22, ac * 0.2 + 9.0, 3) - 0.5) * 1.3 * gust; let m = wind * (1.0 + gust * g); let (sa, ca) = sw.sin_cos();
            self.u[o] += ((dx * ca - dz * sa) * m - self.u[o]) * mixin; self.v[o] += ((dz * ca + dx * sa) * m - self.v[o]) * mixin;
            self.k[o] = self.k[o] * kd + dt * 0.10 * m * m; } }
        for c in cars.iter().filter(|c| c.on) {
            // (a motorbike's air is wider than it is)
            let (l, w, _, block, wake) = CARS[c.kind]; let w = w.max(1.3); let us = c.dir * c.speed;
            let (a, b) = (((c.x - l * 1.6 - self.x0) / FC) as i32, ((c.x + l * 1.6 - self.x0) / FC) as i32);
            for j in (((c.z - w * 1.1 - Z0) / FC) as i32).max(0)..=(((c.z + w * 1.1 - Z0) / FC) as i32).min(FZ as i32 - 1) { for i in a.max(0)..=b.min(FX as i32 - 1) {
                let o = j as usize * FX + i as usize; let (x, z) = (self.x0 + (i as f32 + 0.5) * FC, Z0 + (j as f32 + 0.5) * FC);
                let (al, ac) = ((x - c.x) * c.dir, (z - c.z) / (w * 0.5));
                if al.abs() < l * 0.5 && ac.abs() < 1.0 { let t = 1.0 - (-dt * 60.0f32 * 0.8).exp(); self.u[o] += (us * block - self.u[o]) * t; self.k[o] += dt * 0.35 * wake * c.speed * c.speed * 0.1; }
                else if al < -l * 0.5 && al > -l * 1.4 { let f = (1.0 - (-al - l * 0.5) / (l * 0.9)) * (-ac * ac * 0.9).exp(); self.u[o] += (us * block * 0.9 - self.u[o]) * (1.0 - (-dt * 9.0 * f).exp()); self.k[o] += dt * wake * f * c.speed * c.speed * 0.16; self.v[o] += (ac * c.speed * block * 0.30 - self.v[o]) * (1.0 - (-dt * 7.0 * f).exp()); }
                else if al.abs() <= l * 0.5 && ac.abs() < 2.0 { let f = 2.0 - ac.abs(); self.k[o] += dt * wake * f * c.speed * c.speed * 0.04; self.u[o] += (us * block * 0.8 - self.u[o]) * (1.0 - (-dt * 9.0 * f * block).exp());
                    // and is thrown outward off its sides
                    self.v[o] += (ac.signum() * c.speed * block * 0.42 - self.v[o]) * (1.0 - (-dt * 10.0 * f * block).exp()); } } }
        }
        if blow.2 != 0.0 || blow.3 != 0.0 { // a leaf blower in the hand
            let r = 0.75f32; for j in 0..FZ { for i in 0..FX { let (x, z) = (self.x0 + (i as f32 + 0.5) * FC - blow.0, Z0 + (j as f32 + 0.5) * FC - blow.1); let q = (x * x + z * z) / (r * r);
                if q < 4.0 { let f = (-q * 1.5).exp(); let o = j * FX + i; self.u[o] += blow.2 * f * dt * 14.0; self.v[o] += blow.3 * f * dt * 14.0; self.k[o] += f * dt * 14.0 * (blow.2 * blow.2 + blow.3 * blow.3).sqrt() * 0.5; } } } }
        // spin kept from smearing away
        for j in 1..FZ - 1 { for i in 1..FX - 1 { let o = j * FX + i; self.t[o] = (self.v[o + 1] - self.v[o - 1] - self.u[o + FX] + self.u[o - FX]) * 0.5; } }
        for j in 2..FZ - 2 { for i in 2..FX - 2 { let o = j * FX + i; let (gx, gz) = (self.t[o + 1].abs() - self.t[o - 1].abs(), self.t[o + FX].abs() - self.t[o - FX].abs()); let l = (gx * gx + gz * gz).sqrt() + 0.05; let e = 2.2 * dt * self.t[o] / l; self.u[o] += gz * e; self.v[o] -= gx * e; } }
        for o in 0..n { if self.solid[o] { self.u[o] = 0.0; self.v[o] = 0.0; self.k[o] = 0.0; } }
        // no air made or lost: pressure turns the flow aside
        for j in 1..FZ - 1 { for i in 1..FX - 1 { let o = j * FX + i; self.t[o] = (self.u[o + 1] - self.u[o - 1] + self.v[o + FX] - self.v[o - FX]) * 0.5; } }
        for it in 0..26 { for j in 1..FZ - 1 { let mut i = 1 + (j + it) % 2; while i < FX - 1 { let o = j * FX + i; if !self.solid[o] {
            let c = self.p[o]; let g = |q: usize| if self.solid[q] { c } else { self.p[q] };
            self.p[o] = c * -0.45 + 1.45 * 0.25 * (g(o - 1) + g(o + 1) + g(o - FX) + g(o + FX) - self.t[o]); } i += 2; } } }
        for j in 1..FZ - 1 { for i in 1..FX - 1 { let o = j * FX + i; if self.solid[o] { continue; } let c = self.p[o]; let g = |q: usize| if self.solid[q] { c } else { self.p[q] };
            self.u[o] -= 0.5 * (g(o + 1) - g(o - 1)); self.v[o] -= 0.5 * (g(o + FX) - g(o - FX)); } }
        for o in 0..n { let m = (self.u[o] * self.u[o] + self.v[o] * self.v[o]).sqrt(); if m > 26.0 { self.u[o] *= 26.0 / m; self.v[o] *= 26.0 / m; } self.k[o] = self.k[o].min(60.0); }
    }
}
