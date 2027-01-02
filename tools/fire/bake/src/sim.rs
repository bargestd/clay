//! Hot gas as a fluid in a box that repeats: velocity, temperature, soot and fuel, moved by MacCormack steps, kept together by a pressure solved in the
//! frequency domain (fft.rs), with the swelling of what burns as a source in it. Lengths in metres, times in seconds, temperature 0 (air) to about 1.3 (flame).
use crate::{fft::{fft3, C}, par::{par, P}};
pub type V4 = [f32; 4];

pub struct Rules {
    /// share of the fuel burnt a second where it has air, and how hot it must be for it
    pub burn: f32, pub light: f32,
    /// how much slower where there is only fuel (0..1)
    pub rich: f32,
    /// heat and soot one of fuel gives, and how far it swells
    pub heat: f32, pub soot: f32, pub swell: f32,
    /// cooling: by radiation (fourth power) and by the air
    pub glow: f32, pub cool: f32,
    /// lift of one of temperature (m/s²), weight of one of soot
    pub lift: f32, pub weight: f32,
    /// eddies held up against the grid's own smoothing, and pushed in where it is hot
    pub confine: f32, pub stir: f32, pub stir_scale: f32,
    /// what is left of the soot and the speed after a second
    pub fade: f32, pub drag: f32,
}
pub struct Sim {
    pub n: [usize; 3], pub h: f32, pub t: f32,
    /// velocity (m/s) and how fast the gas swells here (1/s)
    pub u: Vec<V4>,
    /// temperature, soot, fuel, age
    pub q: Vec<V4>,
    a: Vec<V4>, b: Vec<V4>, c0: Vec<C>, c1: Vec<C>,
    noise: Vec<V4>,
    /// the bottom layers where a flame is fed, and the edge where everything is let go
    pub feed: Option<Box<dyn Fn(f32, [f32; 3]) -> V4 + Sync>>, pub edge: f32,
}
const NN: usize = 64;
pub fn hash(mut x: u32) -> u32 { x ^= x >> 16; x = x.wrapping_mul(0x7feb352d); x ^= x >> 15; x = x.wrapping_mul(0x846ca68b); x ^ (x >> 16) }
pub fn rnd(x: u32) -> f32 { hash(x) as f32 / 4294967296.0 }
#[inline] fn smooth(a: f32, b: f32, x: f32) -> f32 { let t = ((x - a) / (b - a)).clamp(0.0, 1.0); t * t * (3.0 - 2.0 * t) }

/// between eight neighbours, round the edges; and their least and most
#[inline(always)]
fn tri(f: &[V4], n: [usize; 3], p: [f32; 3]) -> (V4, V4, V4) {
    let w = |v: f32, n: usize| -> (usize, usize, f32) { let fl = v.floor(); let i = (fl as i32).rem_euclid(n as i32) as usize; (i, if i + 1 == n { 0 } else { i + 1 }, v - fl) };
    let (x0, x1, fx) = w(p[0], n[0]); let (y0, y1, fy) = w(p[1], n[1]); let (z0, z1, fz) = w(p[2], n[2]);
    let at = |x: usize, y: usize, z: usize| unsafe { *f.get_unchecked((z * n[1] + y) * n[0] + x) };
    let c = [at(x0, y0, z0), at(x1, y0, z0), at(x0, y1, z0), at(x1, y1, z0), at(x0, y0, z1), at(x1, y0, z1), at(x0, y1, z1), at(x1, y1, z1)];
    let (mut o, mut lo, mut hi) = ([0f32; 4], [0f32; 4], [0f32; 4]);
    for k in 0..4 {
        let l = |a: f32, b: f32, t: f32| a + (b - a) * t;
        o[k] = l(l(l(c[0][k], c[1][k], fx), l(c[2][k], c[3][k], fx), fy), l(l(c[4][k], c[5][k], fx), l(c[6][k], c[7][k], fx), fy), fz);
        let (mut a, mut b) = (c[0][k], c[0][k]);
        for v in &c[1..] { a = a.min(v[k]); b = b.max(v[k]); }
        lo[k] = a; hi[k] = b;
    }
    (o, lo, hi)
}

impl Sim {
    pub fn new(n: [usize; 3], size: f32, seed: u32) -> Sim {
        let m = n[0] * n[1] * n[2];
        let noise = (0..NN * NN * NN).map(|i| { let i = i as u32 ^ seed.wrapping_mul(0x9e3779b9); [rnd(i) * 2.0 - 1.0, rnd(i ^ 0x1234567) * 2.0 - 1.0, rnd(i ^ 0x7654321) * 2.0 - 1.0, rnd(i ^ 0x3adb33f) * 2.0 - 1.0] }).collect();
        Sim { n, h: size / n[0] as f32, t: 0.0, u: vec![[0.0; 4]; m], q: vec![[0.0; 4]; m], a: vec![[0.0; 4]; m], b: vec![[0.0; 4]; m], c0: vec![[0.0; 2]; m], c1: vec![[0.0; 2]; m], noise, feed: None, edge: 0.06 }
    }
    /// smooth noise at a point (m), one wave about `s` metres long
    pub fn noise(&self, p: [f32; 3], s: f32) -> V4 {
        // (turned off the grid's own ways, and eased between its points, so none of its lines show)
        let k = 2.0 / s; let r = [(0.48 * p[0] + 0.6 * p[1] + 0.64 * p[2]) * k + 17.3, (-0.8 * p[0] + 0.6 * p[1] + 0.0375 * p[2]) * k + 5.1, (-0.36 * p[0] - 0.53 * p[1] + 0.768 * p[2]) * k + 31.7];
        let e = |v: f32| { let f = v.floor(); let t = v - f; f + t * t * (3.0 - 2.0 * t) };
        tri(&self.noise, [NN; 3], [e(r[0]), e(r[1]), e(r[2])]).0
    }
    pub fn fill(&mut self, f: impl Fn(&Sim, [f32; 3]) -> (V4, V4) + Sync) {
        let (mut u, mut q) = (std::mem::take(&mut self.u), std::mem::take(&mut self.q));
        let [nx, ny, nz] = self.n; let (pu, pq) = (P(u.as_mut_ptr()), P(q.as_mut_ptr())); let s = &*self;
        par(nz, |z| { let (pu, pq) = (&pu, &pq); for y in 0..ny { for x in 0..nx { let (a, b) = f(s, [(x as f32 + 0.5) * s.h, (y as f32 + 0.5) * s.h, (z as f32 + 0.5) * s.h]); let i = (z * ny + y) * nx + x; unsafe { *pu.0.add(i) = a; *pq.0.add(i) = b; } } } });
        self.u = u; self.q = q;
    }
    pub fn quickest(&self) -> f32 { self.u.iter().step_by(3).map(|v| v[0] * v[0] + v[1] * v[1] + v[2] * v[2]).fold(0.0, f32::max).sqrt() }

    pub fn step(&mut self, dt: f32, r: &Rules) {
        self.chemistry(dt, r);
        self.push(dt, r);
        self.project();
        self.carry(dt);
        self.t += dt;
    }
    fn chemistry(&mut self, dt: f32, r: &Rules) {
        let [nx, ny, nz] = self.n; let (pu, pq) = (P(self.u.as_mut_ptr()), P(self.q.as_mut_ptr()));
        let (h, t, feed, e) = (self.h, self.t, &self.feed, self.edge);
        let (kf, kd) = (r.fade.powf(dt), r.drag.powf(dt));
        par(nz, |z| { let (pu, pq) = (&pu, &pq); for y in 0..ny { for x in 0..nx {
            let i = (z * ny + y) * nx + x; let (u, q) = unsafe { (&mut *pu.0.add(i), &mut *pq.0.add(i)) };
            if let Some(f) = feed { let s = f(t, [(x as f32 + 0.5) * h, (y as f32 + 0.5) * h, (z as f32 + 0.5) * h]); if s[3] > 0.0 { let k = 1.0 - (-s[3] * dt).exp(); q[0] += (s[0] - q[0]).max(0.0) * k; q[2] += (s[1] - q[2]).max(0.0) * k; u[1] += (s[2] - u[1]) * k; } }
            let gate = smooth(r.light, r.light + 0.15, q[0]); let air = 1.0 - r.rich * smooth(0.05, 0.6, q[2]);
            let b = (q[2] * (1.0 - (-r.burn * gate * air * dt).exp())).max(0.0);
            q[2] = (q[2] - b).max(0.0); q[0] += b * r.heat; q[1] += b * r.soot;
            let t2 = q[0] * q[0];
            q[0] = (q[0] - dt * (r.glow * t2 * t2 + r.cool * q[0])).clamp(0.0, 1.6); q[1] *= kf;
            u[3] = r.swell * b / dt;
            for k in 0..3 { u[k] *= kd; }
            // (nothing crosses the edge of the box)
            let c = |i: usize, n: usize| (i.min(n - 1 - i) as f32 + 0.5) / n as f32;
            let d = c(x, nx).min(c(z, nz)).min((ny - 1 - y) as f32 / ny as f32).min(if feed.is_some() { 1.0 } else { c(y, ny) });
            if d < e { let k = smooth(0.0, e, d).powf(dt * 30.0); for v in q.iter_mut() { *v *= k; } for v in u.iter_mut().take(3) { *v *= k; } }
        } } });
    }
    fn push(&mut self, dt: f32, r: &Rules) {
        let [nx, ny, nz] = self.n; let ih = 0.5 / self.h;
        // curl and its size
        { let u = &self.u; let pa = P(self.a.as_mut_ptr());
          par(nz, |z| { let pa = &pa; let (zm, zp) = ((z + nz - 1) % nz, (z + 1) % nz); for y in 0..ny { let (ym, yp) = ((y + ny - 1) % ny, (y + 1) % ny); for x in 0..nx { let (xm, xp) = (if x == 0 { nx - 1 } else { x - 1 }, if x + 1 == nx { 0 } else { x + 1 });
            let g = |x: usize, y: usize, z: usize| u[(z * ny + y) * nx + x];
            let (dx0, dx1, dy0, dy1, dz0, dz1) = (g(xm, y, z), g(xp, y, z), g(x, ym, z), g(x, yp, z), g(x, y, zm), g(x, y, zp));
            let w = [(dy1[2] - dy0[2] - dz1[1] + dz0[1]) * ih, (dz1[0] - dz0[0] - dx1[2] + dx0[2]) * ih, (dx1[1] - dx0[1] - dy1[0] + dy0[0]) * ih];
            unsafe { *pa.0.add((z * ny + y) * nx + x) = [w[0], w[1], w[2], (w[0] * w[0] + w[1] * w[1] + w[2] * w[2]).sqrt()]; }
          } } }); }
        let s = &*self; let (w, q, t, h) = (&s.a, &s.q, s.t, s.h); let pu = P(s.u.as_ptr() as *mut V4);
        par(nz, |z| { let pu = &pu; let (zm, zp) = ((z + nz - 1) % nz, (z + 1) % nz); for y in 0..ny { let (ym, yp) = ((y + ny - 1) % ny, (y + 1) % ny); for x in 0..nx { let (xm, xp) = (if x == 0 { nx - 1 } else { x - 1 }, if x + 1 == nx { 0 } else { x + 1 });
            let i = (z * ny + y) * nx + x; let g = |x: usize, y: usize, z: usize| w[(z * ny + y) * nx + x][3];
            let mut g3 = [g(xp, y, z) - g(xm, y, z), g(x, yp, z) - g(x, ym, z), g(x, y, zp) - g(x, y, zm)];
            let l = (g3[0] * g3[0] + g3[1] * g3[1] + g3[2] * g3[2]).sqrt() + 1e-5; for v in &mut g3 { *v /= l; }
            let (o, c) = (w[i], q[i]); let u = unsafe { &mut *pu.0.add(i) };
            let k = r.confine * h * dt * (c[0] + c[1]).min(1.0);
            u[0] += k * (g3[1] * o[2] - g3[2] * o[1]); u[1] += k * (g3[2] * o[0] - g3[0] * o[2]); u[2] += k * (g3[0] * o[1] - g3[1] * o[0]);
            u[1] += dt * (r.lift * c[0] - r.weight * c[1]);
            let hot = (c[0] * 1.5 + c[1] * 0.25).min(1.0);
            if hot > 0.02 && r.stir > 0.0 { let p = [x as f32 * h, y as f32 * h - t * 1.3, z as f32 * h]; let (n0, n1) = (s.noise(p, r.stir_scale), s.noise([p[0] + 3.1, p[1] + t * 0.7, p[2] - 1.7], r.stir_scale * 0.37)); for k in 0..3 { u[k] += dt * r.stir * hot * (n0[k] + 0.7 * n1[k]); } }
        } } });
    }
    /// the velocity made to swell by u[3] and no more
    pub fn project(&mut self) {
        let n = self.n; let [nx, ny, nz] = n; let m = (nx * ny * nz) as f32; let most = std::f32::consts::PI / self.h;
        { let u = &self.u; let (p0, p1) = (P(self.c0.as_mut_ptr()), P(self.c1.as_mut_ptr())); let l = nx * ny; par(nz, |z| { let (p0, p1) = (&p0, &p1); for i in z * l..(z + 1) * l { let v = u[i]; unsafe { *p0.0.add(i) = [v[0], v[1]]; *p1.0.add(i) = [v[2], v[3]]; } } }); }
        fft3(&mut self.c0, n, false); fft3(&mut self.c1, n, false);
        let (p0, p1) = (P(self.c0.as_mut_ptr()), P(self.c1.as_mut_ptr())); let h = self.h;
        let k = |i: usize, n: usize| -> f32 { let s = if i * 2 == n { 0.0 } else if i * 2 > n { i as f32 - n as f32 } else { i as f32 }; s * std::f32::consts::TAU / (n as f32 * h) };
        // (two real fields ride in one complex one: a place and its mirror are done together, the lower of the two doing both)
        par(nz, |z| { let (p0, p1) = (&p0, &p1); let zz = (nz - z) % nz; if zz < z { return; } for y in 0..ny { let yy = (ny - y) % ny; if zz == z && yy < y { continue; } for x in 0..nx { let xx = (nx - x) % nx; if zz == z && yy == y && xx < x { continue; }
            let (i, j) = ((z * ny + y) * nx + x, (zz * ny + yy) * nx + xx);
            unsafe {
                let (a, b, c, d) = (*p0.0.add(i), *p0.0.add(j), *p1.0.add(i), *p1.0.add(j));
                let even = |p: C, q: C| [(p[0] + q[0]) * 0.5, (p[1] - q[1]) * 0.5]; let odd = |p: C, q: C| [(p[1] + q[1]) * 0.5, (q[0] - p[0]) * 0.5];
                let (mut vx, mut vy, mut vz, dv) = (even(a, b), odd(a, b), even(c, d), odd(c, d));
                let kv = [k(x, nx), k(y, ny), k(z, nz)]; let k2 = kv[0] * kv[0] + kv[1] * kv[1] + kv[2] * kv[2];
                if k2 > 0.0 {
                    // k.v + i d, over k²
                    let s = [(kv[0] * vx[0] + kv[1] * vy[0] + kv[2] * vz[0] - dv[1]) / k2, (kv[0] * vx[1] + kv[1] * vy[1] + kv[2] * vz[1] + dv[0]) / k2];
                    for e in 0..2 { vx[e] -= kv[0] * s[e]; vy[e] -= kv[1] * s[e]; vz[e] -= kv[2] * s[e]; }
                }
                // (waves near the grid's own size are let die: they are its noise, not the gas)
                let f = { let g = k2 / (most * most); (-1.2 * g * g * g).exp() / m };
                for v in [&mut vx, &mut vy, &mut vz] { v[0] *= f; v[1] *= f; }
                *p0.0.add(i) = [vx[0] - vy[1], vx[1] + vy[0]]; *p1.0.add(i) = vz;
                if i != j { *p0.0.add(j) = [vx[0] + vy[1], vy[0] - vx[1]]; *p1.0.add(j) = [vz[0], -vz[1]]; }
            }
        } } });
        fft3(&mut self.c0, n, true); fft3(&mut self.c1, n, true);
        let (c0, c1) = (&self.c0, &self.c1); let pu = P(self.u.as_mut_ptr()); let l = nx * ny;
        par(nz, |z| { let pu = &pu; for i in z * l..(z + 1) * l { unsafe { let u = &mut *pu.0.add(i); u[0] = c0[i][0]; u[1] = c0[i][1]; u[2] = c1[i][0]; } } });
    }
    fn carry(&mut self, dt: f32) {
        let u = std::mem::take(&mut self.u); let q = std::mem::take(&mut self.q);
        self.q = self.moved(&u, q, dt);
        self.u = self.moved(&u, u.clone(), dt);
    }
    fn moved(&mut self, u: &[V4], f0: Vec<V4>, dt: f32) -> Vec<V4> {
        let n = self.n; let [nx, ny, nz] = n; let k = dt / self.h;
        { let pa = P(self.a.as_mut_ptr()); let f = &f0; par(nz, |z| { let pa = &pa; for y in 0..ny { for x in 0..nx { let i = (z * ny + y) * nx + x; let v = u[i];
            // (the way there by its middle)
            let m = tri(u, n, [x as f32 - 0.5 * k * v[0], y as f32 - 0.5 * k * v[1], z as f32 - 0.5 * k * v[2]]).0;
            unsafe { *pa.0.add(i) = tri(f, n, [x as f32 - k * m[0], y as f32 - k * m[1], z as f32 - k * m[2]]).0; } } } }); }
        let (pb, a) = (P(self.b.as_mut_ptr()), &self.a); let f = &f0;
        par(nz, |z| { let pb = &pb; for y in 0..ny { for x in 0..nx { let i = (z * ny + y) * nx + x; let v = u[i];
            let m = tri(u, n, [x as f32 - 0.5 * k * v[0], y as f32 - 0.5 * k * v[1], z as f32 - 0.5 * k * v[2]]).0;
            let back = tri(a, n, [x as f32 + k * m[0], y as f32 + k * m[1], z as f32 + k * m[2]]).0;
            let (_, lo, hi) = tri(f, n, [x as f32 - k * m[0], y as f32 - k * m[1], z as f32 - k * m[2]]);
            let mut o = [0f32; 4]; for c in 0..4 { o[c] = (a[i][c] + 0.5 * (f[i][c] - back[c])).clamp(lo[c], hi[c]); }
            unsafe { *pb.0.add(i) = o; } } } });
        std::mem::replace(&mut self.b, f0)
    }
}
