//! Where a train's cars and bogies stand this frame, at which level each is drawn, and what its shader is told (lamps, doors,
//! wipers); and which door is under a ray. The page (src/rail/pesa.ts) gives the rails' top at six places and copies the answers
//! to the GPU. All of it was in that file until 29 Dec 2026; the same numbers (tools/train/standcheck.mjs).
use crate::{doors::Doors, solid};

type D3 = [f64; 3]; type M = [f64; 16];
const NOSE: f64 = 21.87; const WHEEL: f64 = 0.39;
/// what the page writes: the rails' top at -16.82, 0 and 16.82 (pesa.rs BOGIE) along the train, then each of them 1.2 m on; the eye; its metres along the line, which way it goes, its cab in use (-1: none),
/// its wipers' stroke, its lamps (1 lit, 2 full, 4 the saloon, 8 the saloon is modelled); its doors (doors.rs `out`)
/// off the rails (16 of its lamps' bits) its two cars' matrices after those, as the wreck has them (accra-phys wreck.rs)
pub const IN: usize = 18 + 3 + 5 + 16 + 32;
/// a car: its matrix, then level (-1: not drawn), how far, doors left and right, wiper, the packed state, the plain state, inner and toilet door packed, the cab's distance, cab doors left and right, the inner door, what its nose shows (lamps.rs `front`)
pub const CAR: usize = 32;
/// a bogie: its matrix, level, how far its wheels have turned
pub const BOG: usize = 20;
pub struct Stand { pub i: [f64; IN], pub near: [f64; 4], pub car: [f32; 2 * CAR], pub bog: [f32; 3 * BOG], pub m: [f32; 16] }

fn sub(a: D3, b: D3) -> D3 { [a[0] - b[0], a[1] - b[1], a[2] - b[2]] }
fn dot(a: D3, b: D3) -> f64 { a[0] * b[0] + a[1] * b[1] + a[2] * b[2] }
fn far(a: D3, b: D3) -> f64 { let d = sub(a, b); dot(d, d).sqrt() }
fn unit(a: D3) -> D3 { let l = dot(a, a).sqrt(); let k = 1.0 / if l == 0.0 { 1.0 } else { l }; [a[0] * k, a[1] * k, a[2] * k] }
fn cross(a: D3, b: D3) -> D3 { [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]] }
/// at `p`, its nose to `to`, upright
fn frame(p: D3, to: D3) -> M { let f = unit(sub(to, p)); let r = unit(cross(f, [0.0, 1.0, 0.0])); let u = cross(r, f); [f[0], f[1], f[2], 0.0, u[0], u[1], u[2], 0.0, r[0], r[1], r[2], 0.0, p[0], p[1], p[2], 1.0] }
fn put(o: &mut [f32], m: &M) { for (o, v) in o.iter_mut().zip(m) { *o = *v as f32; } }
/// how far `c` is from the car between its joint `a` and the way to `b`
fn off(a: D3, b: D3, c: D3) -> f64 { let f = sub(b, a); let l = dot(f, f).sqrt(); let u = (dot(sub(c, a), f) / l).clamp(0.0, NOSE); let k = u / l; far([a[0] + f[0] * k, a[1] + f[1] * k, a[2] + f[2] * k], c) }

impl Default for Stand { fn default() -> Self { Stand { i: [0.0; IN], near: [0.0; 4], car: [0.0; 2 * CAR], bog: [0.0; 3 * BOG], m: [0.0; 16] } } }
impl Stand {
    fn at(&self, k: usize) -> D3 { [self.i[3 * k], self.i[3 * k + 1], self.i[3 * k + 2]] }
    fn level(&self, d: f64) -> i32 { self.near.iter().position(|n| d < *n).map_or(-1, |l| l as i32) }
    /// one car's matrix off the rails, and a place in it
    fn lies(&self, k: usize) -> M { std::array::from_fn(|q| self.i[42 + 16 * k + q]) }
    pub fn step(&mut self) {
        let lying = self.i[25] as u32 & 16 != 0; let inside = |m: &M, x: f64| -> D3 { std::array::from_fn(|q| m[q] * x + m[12 + q]) };
        if lying { let (a, b) = (self.lies(0), self.lies(1)); for (k, p) in [(0, inside(&b, 16.82)), (1, inside(&a, 0.0)), (2, inside(&a, 16.82)), (3, inside(&b, 15.62)), (4, inside(&a, 1.2)), (5, inside(&a, 18.02))] { self.i[3 * k..3 * k + 3].copy_from_slice(&p); } }
        let (eye, joint) = (self.at(6), self.at(1)); let [s, way, cab, wipe, lit] = std::array::from_fn(|k| self.i[21 + k]); let lit = lit as u32; let on = |b: u32| lit & b != 0;
        for k in 0..2 {
            let (ahead, back, sign) = if k == 0 { (self.at(2), self.at(0), 1.0) } else { (self.at(0), self.at(2), -1.0) };
            // (a car's level by how far off its nearest part is; from inside one car the way through to the other is open: it keeps its saloon)
            let near = off(joint, ahead, eye); let mut l = self.level(near); if l > 1 && on(8) && off(joint, back, eye) < 4.5 { l = 1; }
            let m = if lying { self.lies(k) } else { frame(joint, ahead) }; let d: [f64; 8] = std::array::from_fn(|q| self.i[26 + 8 * k + q]); let leads = sign == way; let r = |v: f64| (v * 127.0 + 0.5).floor();
            let mode = k as f64 + if on(1) { if leads { 2.0 } else { 4.0 } } else { 0.0 } + if on(4) { 8.0 } else { 0.0 } + if d[6] == 1.0 { 16.0 } else if d[6] == 2.0 { 64.0 } else { 0.0 } + if d[7] == 1.0 { 32.0 } else if d[7] == 2.0 { 128.0 } else { 0.0 };
            let seat = std::array::from_fn(|q| m[q] * 19.4 + m[4 + q] * 2.4 + m[12 + q]);
            let o = &mut self.car[CAR * k..CAR * (k + 1)]; put(o, &m);
            let rest = [l as f64, near, d[0], d[1], if cab == k as f64 && wipe != 0.0 { 0.5 - 0.5 * (wipe * std::f64::consts::PI * 2.0).cos() } else { 0.0 }, mode + 256.0 * r(d[2]) + 32768.0 * r(d[3]), mode, r(d[4]) + 128.0 * r(d[5]), far(seat, eye), d[2], d[3], d[4], if !on(1) { 0.0 } else if !leads { 3.0 } else if on(2) { 2.0 } else { 1.0 }];
            for (o, v) in o[16..].iter_mut().zip(rest) { *o = v as f32; }
        }
        let turn = (s / WHEEL) % (std::f64::consts::PI * 2.0);
        for k in 0..3 { let p = self.at(k); let l = self.level(far(p, eye)); let m = if lying { let mut m = self.lies((k == 0) as usize); if k == 0 { for q in [0, 1, 2, 8, 9, 10] { m[q] = -m[q]; } } m[12..15].copy_from_slice(&p); m } else { frame(p, self.at(3 + k)) }; let o = &mut self.bog[BOG * k..BOG * (k + 1)]; put(o, &m); o[16] = l as f32; o[17] = turn as f32; }
    }
    /// a car's place alone, into `m`
    pub fn one(&mut self, p: D3, to: D3) { put(&mut self.m, &frame(p, to)); }
}
/// The door a look through the view's (x, y) lands on (-1 to 1 each way; `cam` the camera's matrix, `tall` its half height at one metre, `wide` its shape), the cars' matrices one after the other: 8 x the car + the door, or -1
pub fn door(d: &Doors, cars: &[f32], cam: &[f32], x: f32, y: f32, tall: f32, wide: f32, reach: f32) -> i32 {
    let l = [x * tall * wide, y * tall, -1.0]; let ray: [f32; 3] = std::array::from_fn(|k| cam[k] * l[0] + cam[4 + k] * l[1] + cam[8 + k] * l[2]); let mut best = (f32::INFINITY, -1);
    for (c, m) in cars.chunks_exact(16).enumerate() {
        // (the car's own axes: three's x, y, z are Rust's x, z, -y)
        let into = |v: [f32; 3]| -> [f32; 3] { let q: [f32; 3] = std::array::from_fn(|a| m[4 * a] * v[0] + m[4 * a + 1] * v[1] + m[4 * a + 2] * v[2]); [q[0], -q[2], q[1]] };
        if let Some((k, t)) = d.pick(c, into(std::array::from_fn(|k| cam[12 + k] - m[12 + k])), solid::unit(into(ray)), reach) { if t < best.0 { best = (t, 8 * c as i32 + k as i32); } }
    }
    best.1
}
