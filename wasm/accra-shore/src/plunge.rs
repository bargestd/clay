//! A thing dropped into the water and lifted out of it again, near the eye (Quality.shoreDrops; docs/research/sea-shore/page/close.js,
//! the sketch Kobina liked): how it falls, floats or sinks; the crown it throws, the jet that comes up after it, the round drops off
//! both; the water that hangs between it and the sea as it leaves, the strings that run off it and slow to drips; and the ring each
//! drop leaves. src/render/shore/plunge.ts draws what lies here.
//!
//! Everything goes by the seconds it is given, so slow motion and a pause are the caller's. Lengths grow with the thing's size,
//! speeds and times with its root (Froude), so a car's crown stands longer than a coconut's. The sea round it moves with it (pool.rs).
//!
//! Cost: nothing with nothing in the air and nothing dripping. Else one pass over the drops there are (at most `most`), a few sums a
//! thing. Nothing is allocated after `new` but a thing's own tips.
use crate::pool::Pool;
use wasm_bindgen::prelude::*;

/// a drop as it is drawn: where, its radius, how it goes, how much longer than wide
pub const DROP: usize = 8;
/// a sheet of water: where, the thing's radius; which (CROWN, JET, WEB, DRAPE), its age (s), its speed (m/s), its seed; how far the
/// thing is over the water (m), how many times a coconut's size, how flat underneath, how high its middle is over its lowest
pub const SHEET: usize = 12;
/// a thing: where its middle is, how it is turned (yaw, pitch, roll), its state, how wet, how long it has been out (s), the water's level there, its id, how much of it is under
pub const BODY: usize = 12;
/// a ring: where, its age (s), how high (m), how wide what made it (m), foam, its seed
pub const RING: usize = 8;
/// a thing gone in this step: x, z, mass, speed, how wide
pub const HIT: usize = 5;
const CROWN: f32 = 0.0;
const JET: f32 = 1.0;
const WEB: f32 = 2.0;
const DRAPE: f32 = 3.0;
const G: f32 = 9.81;
const RINGS: usize = 160;
const SHEETS: usize = 12;
/// how long a ring is drawn (s)
const RING_LIFE: f32 = 1.5;
/// things whose water moves at once, and what is told of each: whether it does, where, the sea's level there, how it leans east and south, half its width, how large
const POOLS: usize = 3;
pub const POOL: usize = 8;

pub const FALLS: u8 = 0;
pub const IN: u8 = 1;
pub const LIFTS: u8 = 2;
pub const HELD: u8 = 3;

#[derive(Clone, Copy, Default)]
struct Drop { p: [f32; 3], r: f32, v: [f32; 3], long: f32, wait: f32, level: f32, wet: bool }
#[derive(Clone, Copy, Default)]
struct Sheet { p: [f32; 3], r: f32, md: f32, t: f32, v: f32, seed: f32, of: u32, l: f32, flat: f32, tall: f32, gap: f32, shed: bool }
#[derive(Clone, Copy, Default)]
struct Ring { p: [f32; 3], t: f32, high: f32, wide: f32, foam: f32, seed: f32 }
/// a place water runs off a thing by: where (its own frame), how much, how long it takes to run dry, what has gathered
#[derive(Clone, Copy, Default)]
struct Tip { p: [f32; 3], k: f32, tau: f32, full: f32 }
struct Body {
    id: u32,
    p: [f32; 3], v: [f32; 3],
    yaw: f32, turn: [f32; 2], spin: [f32; 2],
    /// half its width, half its height, how flat it is underneath, its mass (kg), its weight against water's, how much of that it takes on a second
    r: f32, tall: f32, flat: f32, mass: f32, dense: f32, leak: f32,
    level: f32, bed: f32,
    state: u8, t: f32, wet: f32, peak: f32, up: bool, hold: f32,
    tips: Vec<Tip>,
}

#[wasm_bindgen]
pub struct Plunge {
    drops: Vec<Drop>, sheets: Vec<Sheet>, rings: Vec<Ring>, bodies: Vec<Body>,
    out_drops: Vec<f32>, out_sheets: Vec<f32>, out_rings: Vec<f32>, out_bodies: Vec<f32>, hits: Vec<f32>, fresh: Vec<f32>, out_pools: Vec<f32>,
    pools: Vec<Pool>,
    most: usize, dice: u32,
}

fn turned(b: &Body, q: [f32; 3]) -> [f32; 3] {
    let ((sp, cp), (sr, cr), (sy, cy)) = (b.turn[0].sin_cos(), b.turn[1].sin_cos(), b.yaw.sin_cos());
    // (roll about z, pitch about x, then yaw about y: three's 'YXZ')
    let a = [q[0] * cr - q[1] * sr, q[0] * sr + q[1] * cr, q[2]];
    let c = [a[0], a[1] * cp - a[2] * sp, a[1] * sp + a[2] * cp];
    [b.p[0] + c[0] * cy + c[2] * sy, b.p[1] + c[1], b.p[2] - c[0] * sy + c[2] * cy]
}

impl Plunge {
    fn die(&mut self) -> f32 {
        let mut x = self.dice;
        x ^= x << 13; x ^= x >> 17; x ^= x << 5;
        self.dice = x;
        (x >> 8) as f32 / 16777216.0
    }
    fn put(&mut self, d: Drop) { if self.drops.len() < self.most { self.drops.push(d); } }
    fn ring(&mut self, p: [f32; 3], high: f32, wide: f32, foam: f32) {
        let seed = self.die();
        // (a wide one round a thing whose water moves is in that water)
        if !(wide > 0.1 && self.pools.iter().any(|q| q.holds(p[0], p[2], wide / 0.2))) {
            if self.rings.len() >= RINGS { self.rings.remove(0); }
            self.rings.push(Ring { p, t: 0.0, high, wide, foam, seed });
        }
        self.fresh.extend([p[0], p[1], p[2], high, wide, foam]);
    }
    fn sheet(&mut self, s: Sheet) { if self.sheets.len() < SHEETS { self.sheets.push(s); } }
    /// the moving water a thing of that size is in at (x, z): the one that is there, or one laid there, in place of the one longest used
    fn pool(&mut self, x: f32, z: f32, level: f32, l: f32) -> Option<&mut Pool> {
        let k = match self.pools.iter().position(|p| p.holds(x, z, l)) {
            Some(k) => k,
            None => {
                let k = (0..self.pools.len()).max_by(|a, b| { let old = |k: usize| if self.pools[k].on { self.pools[k].used } else { f32::MAX }; old(*a).total_cmp(&old(*b)) })?;
                self.pools[k].lay(x, z, level, l);
                k
            }
        };
        self.pools[k].used = 0.0;
        Some(&mut self.pools[k])
    }
    /// a thing of radius `r` met the water at `speed`: the crown, the jet after it, the drops off its rim, the ring
    fn hit(&mut self, k: usize, speed: f32) {
        let b = &self.bodies[k];
        let (r, flat, tall, level, id, mass) = (b.r, b.flat, b.tall, b.level, b.id, b.mass);
        let (x, z, deep) = (b.p[0], b.p[2], b.level - b.bed);
        let l = r / 0.1;
        let s = l.sqrt();
        self.hits.extend([x, z, mass, speed, 2.0 * r]);
        let v0 = (3.0 * s).min(0.55 * speed * (1.0 + 0.35 * l.ln()).max(0.6));
        let at = [x, level, z];
        let e = 0.5 * mass * speed * speed;
        if let Some(p) = self.pool(x, z, level, l) { let hard = (speed / (4.4 * s)).min(1.25); p.push(x, z, 1.05 * r, -0.085 * l * hard, true, (hard * 1.6).min(1.0)); }
        self.ring(at, (0.035 * v0 * s).min(0.35), 2.0 * r, (e / 60.0).min(1.0));
        if speed < 0.7 { return; }
        let seed = self.die() * 9.0;
        self.sheet(Sheet { p: at, r, md: CROWN, t: 0.0, v: v0, seed, of: id, l, flat, tall, gap: 0.0, shed: false });
        if deep > 0.8 * r {
            let up = (1.95 + self.die() * 0.4) * s * (speed / 4.4).min(1.25) * (1.0 - 0.6 * flat);
            let seed = self.die() * 9.0;
            self.sheet(Sheet { p: at, r, md: JET, t: -0.27 * s, v: up, seed, of: id, l, flat, tall, gap: 0.0, shed: false });
        }
        let n = ((330.0 * s.powf(0.7) * (v0 / (2.4 * s)).min(1.2)) as usize).min(self.most / 2);
        // (the drops leave the rim where its fingers are: as many handfuls as there are fingers)
        for _ in 0..n {
            let a = self.die() * std::f32::consts::TAU;
            let a = a + 0.09 * (15.0 * a + seed).sin();
            let late = self.die() * 0.16;
            let u = self.die();
            let up = v0 * (0.55 + 0.85 * u * (1.0 - late * 2.4));
            let out = v0 * (0.35 + 0.55 * self.die());
            let rr = (0.0011 + 0.0062 * self.die().powf(3.2)) * s.sqrt().min(1.5);
            let q = r * (1.0 + 0.25 * self.die());
            let long = if self.die() < 0.35 { 2.0 + 5.0 * self.die() } else { 0.3 };
            let (sn, cs) = a.sin_cos();
            self.put(Drop { p: [x + cs * q, level + 0.01, z + sn * q], r: rr, v: [cs * out, up, sn * out], long, wait: late * s, level, wet: true });
        }
    }
    /// water running off a thing out of the water, by its tips: strings while there is much of it, then drips, slower and slower
    fn run_off(&mut self, k: usize, dt: f32) {
        let b = &self.bodies[k];
        let (t, v, state, wide) = (b.t, b.v[1], b.state, b.r / 0.1);
        let floor = b.level.max(b.bed);
        let wet = b.level > b.bed + 0.004;
        for i in 0..self.bodies[k].tips.len() {
            let b = &self.bodies[k];
            let q = b.tips[i];
            let p = turned(b, q.p);
            // (under water, or still in the web that hangs from it)
            if p[1] < floor + 0.004 { continue; }
            let rate = q.k * (52.0 * (-t / q.tau).exp() + 0.22);
            let full = q.full + rate * dt;
            self.bodies[k].tips[i].full = full.fract();
            for _ in 0..(full as usize).min(3) {
                // (much of it runs together in a string, little of it gathers and falls)
                let string = (rate / 26.0).min(1.0);
                // (off a large thing it pours, in ropes as thick as a finger)
                let r = (0.0021 + 0.0012 * self.die() + 0.0014 * string * self.die()) * (1.0 + string * (0.28 * (wide - 1.0)).clamp(0.0, 3.2));
                let long = if string > 0.25 { 3.0 + 9.0 * string * self.die() } else { 0.45 };
                let j = 0.10 * string;
                let v = [(self.die() - 0.5) * j, if state == LIFTS { v * 0.35 } else { 0.0 } - 0.25 * string * self.die(), (self.die() - 0.5) * j];
                self.put(Drop { p: [p[0], p[1] - r, p[2]], r, v, long, wait: 0.0, level: floor, wet });
            }
        }
    }
    fn body(&mut self, k: usize, dt: f32) {
        let b = &mut self.bodies[k];
        b.t += dt;
        let l = b.r / 0.1;
        let s = l.sqrt();
        match b.state {
            FALLS => {
                b.v[1] -= G * dt;
                for i in 0..3 { b.p[i] += b.v[i] * dt; }
                for i in 0..2 { b.turn[i] += b.spin[i] * dt; }
                if b.level > b.bed + 0.03 && b.p[1] - 0.8 * b.tall < b.level {
                    let speed = -b.v[1];
                    b.state = IN; b.t = 0.0; b.wet = 1.0; b.v[1] *= 0.5; b.peak = 0.0; b.up = false;
                    b.spin = [b.spin[0] * 0.6 + 0.4 * (b.yaw * 7.3).sin(), b.spin[1] * 0.6 + 0.4 * (b.yaw * 3.1).cos()];
                    self.hit(k, speed);
                } else if b.p[1] - b.tall < b.bed {
                    // (on sand: it stays where it falls, a little sunk in)
                    b.p[1] = b.bed + b.tall * 0.94; b.v = [0.0; 3]; b.spin = [0.0; 2]; b.state = IN; b.t = 0.0;
                }
            }
            IN => {
                let sub = ((b.level - (b.p[1] - b.tall)) / (2.0 * b.tall)).clamp(0.0, 1.0);
                if sub > 0.0 { b.dense = (b.dense + b.leak * dt * sub).min(1.7); b.wet = 1.0; }
                let was = b.v[1];
                b.v[1] += (-G + G / b.dense * sub) * dt;
                // (the water it has to push aside: more the faster and the wider, less to a heavy thing: a stone sinks two metres a second)
                let slow = (-dt * sub * (3.4 / (s * (1.0 + 4.0 * (b.dense - 1.0).max(0.0))) + 0.9 * b.v[1].abs() / (2.0 * b.tall * b.dense.max(1.0).powf(1.5)))).exp();
                b.v[1] *= slow;
                b.v[0] *= slow; b.v[2] *= slow;
                for i in 0..3 { b.p[i] += b.v[i] * dt; }
                if b.p[1] - b.tall < b.bed { b.p[1] = b.bed + b.tall; b.v[1] = b.v[1].max(0.0); for q in &mut b.spin { *q *= (-6.0 * dt).exp(); } }
                for i in 0..2 {
                    // (rocks back upright, a stone lies as it fell)
                    b.spin[i] = (b.spin[i] - if b.dense < 1.2 { 9.0 * b.turn[i] / s } else { 0.0 } * dt) * (-1.4 * dt / s).exp();
                    b.turn[i] += b.spin[i] * dt;
                }
                b.peak = b.peak.max(b.v[1].abs());
                // (each time it turns at the top or the bottom of its bobbing, a ring goes out)
                let push = (sub > 0.0 && sub < 1.0 && b.v[1].abs() > 0.03).then_some((b.p[0], b.p[2], b.level, l, 1.2 * b.r, b.v[1] * dt * 0.55));
                if let Some((x, z, level, l, r, w)) = push { if let Some(p) = self.pool(x, z, level, l) { p.push(x, z, r, w, false, 0.0); } }
                let b = &mut self.bodies[k];
                if sub > 0.02 && sub < 0.98 && was.signum() != b.v[1].signum() {
                    let (p, high, wide) = ([b.p[0], b.level, b.p[2]], (0.05 * b.peak * s).min(0.12), 2.0 * b.r);
                    let some = b.peak > 0.05;
                    b.peak = 0.0;
                    if some { self.ring(p, high, wide, 0.0); }
                }
            }
            LIFTS => {
                let fast = 0.95 * s.clamp(0.9, 1.35);
                let high = b.level.max(b.bed) + b.tall + b.hold;
                let left = high - b.p[1];
                b.v[1] = (b.v[1] + 2.6 * dt).min(fast).min((left * 3.0).max(0.05));
                b.p[1] += b.v[1] * dt;
                b.p[0] += b.v[0] * dt; b.p[2] += b.v[2] * dt;
                b.v[0] *= (-2.0 * dt).exp(); b.v[2] *= (-2.0 * dt).exp();
                for i in 0..2 { b.spin[i] = (b.spin[i] - 9.0 * b.turn[i] * dt) * (-1.8 * dt).exp(); b.turn[i] += b.spin[i] * dt; }
                let (top, low) = (b.p[1] + b.tall - b.level, b.p[1] - b.tall - b.level);
                let wet = b.level > b.bed + 0.02;
                if low < 0.0 { b.t = 0.0; b.wet = 1.0; }
                let (id, p, r, flat, tall, v) = (b.id, [b.p[0], b.level, b.p[2]], b.r, b.flat, b.tall, b.v[1]);
                if left < 0.02 { b.state = HELD; b.v = [0.0; 3]; }
                let (was_up, up) = (b.up, b.up || (wet && top > -0.25 * tall));
                b.up = up;
                if up && !was_up {
                    // (the water domes over it, and hangs from it as it leaves)
                    let (s0, s1) = (self.die() * 9.0, self.die() * 9.0);
                    if top < 0.6 * tall && self.pools.is_empty() { self.sheet(Sheet { p, r, md: DRAPE, t: 0.0, v, seed: s0, of: id, l, flat, tall, gap: 0.0, shed: false }); self.ring(p, -0.02 * s, 2.0 * r, 0.0); }
                    self.sheet(Sheet { p, r, md: WEB, t: 0.0, v, seed: s1, of: id, l, flat, tall, gap: 0.0, shed: false });
                }
                // (the sea goes with it for a hand's breadth, and then lets go)
                if wet && up && low < 0.03 * s {
                    if let Some(q) = self.pool(p[0], p[2], p[1], l) { q.push(p[0], p[2], 1.3 * r, v * dt * 0.8, false, 0.0); }
                }
                if wet && low > 0.0 && low < 0.16 * s {
                    // (what falls out of the web as it tears)
                    let n = 180.0 * s * dt;
                    let n = n as usize + (self.die() < n.fract()) as usize;
                    for _ in 0..n {
                        let a = self.die() * std::f32::consts::TAU;
                        let q = r * (0.35 + 0.45 * self.die());
                        let (sn, cs) = a.sin_cos();
                        let d = Drop { p: [p[0] + cs * q, p[1] + low * (0.35 + 0.6 * self.die()), p[2] + sn * q], r: 0.0018 + 0.0035 * self.die(), v: [cs * 0.12, v * 0.4 - 0.3 * self.die(), sn * 0.12], long: 5.0 + 8.0 * self.die(), wait: 0.0, level: p[1], wet: true };
                        self.put(d);
                    }
                }
                self.run_off(k, dt);
                let b = &mut self.bodies[k];
                b.wet = (b.wet - dt * 0.03).max(0.2);
            }
            _ => {
                for i in 0..2 { b.spin[i] = (b.spin[i] - 9.0 * b.turn[i] * dt) * (-1.2 * dt).exp(); b.turn[i] += b.spin[i] * dt; }
                b.wet = (b.wet - dt * 0.03).max(0.2);
                if b.t < 90.0 { self.run_off(k, dt); }
            }
        }
    }
    fn fly(&mut self, dt: f32) {
        let mut i = 0;
        while i < self.drops.len() {
            let d = &mut self.drops[i];
            if d.wait > 0.0 { d.wait -= dt; i += 1; continue; }
            // (the air holds the small ones back)
            let k = (-dt * 0.0016 / d.r).exp();
            d.v[0] *= k; d.v[2] *= k;
            d.v[1] = d.v[1] * k - G * dt;
            for j in 0..3 { d.p[j] += d.v[j] * dt; }
            // (a piece of a thread draws itself round, the thick ones no slower: left long they were white petals in the air)
            d.long *= (-(if d.r > 0.0035 { (0.0077 / (d.r * d.r.sqrt())).clamp(5.0, 30.0) } else { 11.0 }) * dt).exp();
            if d.p[1] < d.level - 0.004 && d.v[1] < 0.0 {
                let q = *d;
                self.drops.swap_remove(i);
                if q.wet && q.r > 0.0022 {
                    // (in the water that moves, where there is some: hundreds of rings laid one over the other came out as black specks)
                    let high = (1.25 * q.r).min(0.0058);
                    match self.pools.iter_mut().find(|o| o.takes(q.p[0], q.p[2])) {
                        Some(o) => o.push(q.p[0], q.p[2], 0.017 + 2.0 * q.r, -high, false, 0.0),
                        None => self.ring([q.p[0], q.level, q.p[2]], high, 2.0 * (0.012 + 2.0 * q.r), 0.0),
                    }
                    // (a big one that comes down hard throws a few of its own)
                    if q.r > 0.0032 && q.v[1] < -1.5 && self.die() < 0.6 {
                        for _ in 0..3 {
                            let a = self.die() * std::f32::consts::TAU;
                            let (sn, cs) = a.sin_cos();
                            let v = 0.12 + 0.22 * self.die();
                            let d = Drop { p: [q.p[0] + 0.006 * cs, q.level + 0.002, q.p[2] + 0.006 * sn], r: 0.0007 + 0.0008 * self.die(), v: [cs * v, 0.5 + 0.7 * self.die(), sn * v], long: 0.2, wait: 0.0, level: q.level, wet: false };
                            self.put(d);
                        }
                    }
                }
                continue;
            }
            i += 1;
        }
    }
    fn hang(&mut self, dt: f32) {
        let mut i = 0;
        while i < self.sheets.len() {
            self.sheets[i].t += dt;
            let q = self.sheets[i];
            let s = q.l.sqrt();
            let mut keep = q.t < if q.md == CROWN { 0.42 * s } else if q.md == JET { (q.v / 4.905 + 0.03).max(0.2) } else { 6.0 };
            if q.md >= WEB {
                match self.bodies.iter().find(|b| b.id == q.of) {
                    Some(b) => {
                        let e = &mut self.sheets[i];
                        e.p = [b.p[0], b.level, b.p[2]];
                        e.gap = b.p[1] - b.tall - b.level;
                        // (a web until it has torn, a drape until it has run down)
                        keep = b.state == LIFTS && if q.md == WEB { e.gap < 0.17 * s } else { q.t < 0.55 * s };
                    }
                    None => keep = false,
                }
            }
            // (the jet's tip pinches off as it stands still)
            if q.md == JET && !q.shed && q.t > 0.72 * q.v / G {
                self.sheets[i].shed = true;
                let top = q.v * q.t - 4.905 * q.t * q.t;
                let r = 0.0095 * q.l.powf(0.45);
                for n in 0..3 {
                    let d = Drop { p: [q.p[0] + (self.die() - 0.5) * 0.012, q.p[1] + top + 0.03 * n as f32, q.p[2] + (self.die() - 0.5) * 0.012], r: r * [1.0, 0.62, 0.4][n], v: [(self.die() - 0.5) * 0.12, q.v - G * q.t + 0.12 * n as f32, (self.die() - 0.5) * 0.12], long: 0.8, wait: 0.0, level: q.p[1], wet: true };
                    self.put(d);
                }
            }
            if keep { i += 1; } else { self.sheets.swap_remove(i); }
        }
    }
    fn write(&mut self) {
        self.out_drops.clear();
        for d in self.drops.iter().filter(|d| d.wait <= 0.0) { self.out_drops.extend([d.p[0], d.p[1], d.p[2], d.r, d.v[0], d.v[1], d.v[2], d.long]); }
        // (and the drop that gathers at each tip before it lets go)
        for b in self.bodies.iter().filter(|b| b.state >= LIFTS && b.t > 0.6 && b.t < 90.0) {
            for q in &b.tips {
                let rate = q.k * (52.0 * (-b.t / q.tau).exp() + 0.22);
                if rate > 9.0 || self.out_drops.len() + DROP > self.most * DROP { continue; }
                let p = turned(b, q.p);
                if p[1] < b.level + 0.01 { continue; }
                let r = 0.0027 * q.full.cbrt();
                self.out_drops.extend([p[0], p[1] - r * 0.8, p[2], r, 0.0, -0.001, 0.0, 0.35 * q.full]);
            }
        }
        self.out_sheets.clear();
        for q in self.sheets.iter().filter(|q| q.t > 0.0) {
            // (the jet stands on the dome the water comes back as)
            let of = self.pools.iter().find(|o| o.holds(q.p[0], q.p[2], q.l));
            let foot = match (of, q.md == JET, q.md == WEB) { (Some(o), true, _) => 0.92 * o.middle(), (Some(o), _, true) => o.round(1.15 * q.r), _ => 0.0 };
            let gap = q.gap - if q.md == WEB { foot } else { 0.0 };
            // (none hangs from it while the sea itself still holds to it)
            if q.md == WEB && of.is_some() && gap < 0.004 * q.l { continue; }
            self.out_sheets.extend([q.p[0], q.p[1] + foot, q.p[2], q.r, q.md, q.t, q.v, q.seed, gap, q.l, q.flat, q.tall]);
        }
        self.out_rings.clear();
        for r in &self.rings { self.out_rings.extend([r.p[0], r.p[1], r.p[2], r.t, r.high, r.wide, r.foam, r.seed]); }
        for (o, p) in self.out_pools.chunks_exact_mut(POOL).zip(&self.pools) { o.copy_from_slice(&[p.on as u32 as f32, p.x, p.z, p.level, p.lean[0], p.lean[1], p.half(), p.l]); }
        self.out_bodies.clear();
        for b in &self.bodies {
            let sub = ((b.level - (b.p[1] - b.tall)) / (2.0 * b.tall)).clamp(0.0, 1.0);
            self.out_bodies.extend([b.p[0], b.p[1], b.p[2], b.yaw, b.turn[0], b.turn[1], b.state as f32, b.wet, if b.state >= LIFTS { b.t } else { 0.0 }, b.level, b.id as f32, sub]);
        }
    }
}

#[wasm_bindgen]
impl Plunge {
    /// `most`: drops in the air at once; `side`: cells a side of the water that moves round a thing (0: none does)
    #[wasm_bindgen(constructor)]
    pub fn new(most: usize, side: usize) -> Plunge {
        let v = |n: usize| Vec::with_capacity(n);
        Plunge { drops: Vec::with_capacity(most), sheets: Vec::with_capacity(SHEETS), rings: Vec::with_capacity(RINGS), bodies: Vec::with_capacity(16),
            out_drops: v(most * DROP + DROP), out_sheets: v(SHEETS * SHEET), out_rings: v(RINGS * RING), out_bodies: v(16 * BODY), hits: v(16 * HIT), fresh: v(RINGS * 6), out_pools: vec![0.0; POOLS * POOL], pools: (0..if side > 0 { POOLS } else { 0 }).map(|_| Pool::new(side)).collect(), most, dice: 0x2545_f491 }
    }
    /// numbers a drop, a sheet, a ring, a thing, a hit; most sheets, most rings; numbers a moving water
    pub fn sizes() -> Vec<u32> { [DROP, SHEET, RING, BODY, HIT, SHEETS, RINGS, POOL].map(|n| n as u32).to_vec() }
    /// a thing let go at (x, y, z), its middle, already falling at `speed`; one of that id goes on from there. `r` half its width, `tall`
    /// half its height, `flat` 0 (round underneath) to 1, `dense` its weight against water's, `leak` how much of that it takes on a second
    #[allow(clippy::too_many_arguments)]
    pub fn let_go(&mut self, id: u32, x: f32, y: f32, z: f32, yaw: f32, speed: f32, r: f32, tall: f32, flat: f32, mass: f32, dense: f32, leak: f32) {
        self.bodies.retain(|b| b.id != id);
        if self.bodies.len() >= 16 { self.bodies.remove(0); }
        let spin = [0.5 * (yaw * 5.1).sin(), 0.5 * (yaw * 9.7).cos()].map(|v| v * (1.0 - 0.7 * flat));
        self.bodies.push(Body { id, p: [x, y, z], v: [0.0, -speed, 0.0], yaw, turn: [0.0; 2], spin, r, tall, flat, mass, dense, leak, level: 0.0, bed: -5.0, state: FALLS, t: 0.0, wet: 0.0, peak: 0.0, up: false, hold: (0.55 * (r / 0.1).sqrt()).min(1.4), tips: Vec::new() });
        self.tips(id, &[]);
        // (there at once for whoever asks where it falls, to say how high the water and the ground are)
        self.write();
    }
    /// where water runs off it: places on its lowest edges, in its own frame about its middle (none told: round its underside)
    pub fn tips(&mut self, id: u32, at: &[f32]) {
        let Some(k) = self.bodies.iter().position(|b| b.id == id) else { return };
        let (r, tall, l) = (self.bodies[k].r, self.bodies[k].tall, self.bodies[k].r / 0.1);
        let mut l0: Vec<Tip> = Vec::new();
        let many = if at.is_empty() { (3.0 + 3.0 * l.sqrt()) as usize } else { at.len() / 3 };
        for i in 0..many {
            let p = if at.is_empty() {
                let (a, q) = (self.die() * std::f32::consts::TAU, r * 0.42 * self.die().sqrt());
                [a.cos() * q, -tall * (1.0 - (q / r).powi(2)).sqrt(), a.sin() * q]
            } else { [at[i * 3], at[i * 3 + 1], at[i * 3 + 2]] };
            let h = self.die();
            l0.push(Tip { p, k: 0.35 + 0.65 * self.die(), tau: (0.45 + 1.6 * h * h) * l.sqrt().max(0.8), full: self.die() });
        }
        self.bodies[k].tips = l0;
    }
    /// lifted out of the water from where it lies, or, held over it, let go again
    pub fn turn(&mut self, id: u32) {
        if let Some(b) = self.bodies.iter_mut().find(|b| b.id == id) {
            match b.state {
                IN => { b.state = LIFTS; b.t = 0.0; b.v = [0.0; 3]; b.up = false; b.leak *= 0.0; }
                LIFTS | HELD => { b.state = FALLS; b.t = 0.0; b.v = [0.0; 3]; }
                _ => {}
            }
        }
    }
    pub fn state(&self, id: u32) -> i32 { self.bodies.iter().find(|b| b.id == id).map_or(-1, |b| b.state as i32) }
    pub fn take(&mut self, id: u32) { self.bodies.retain(|b| b.id != id); }
    pub fn clear(&mut self) { self.bodies.clear(); self.drops.clear(); self.sheets.clear(); self.rings.clear(); for p in &mut self.pools { p.on = false; } }
    pub fn many(&self) -> usize { self.bodies.len() }
    /// the water's level and the bed's height where the `k`th of them is
    pub fn sea(&mut self, k: usize, level: f32, bed: f32) { if let Some(b) = self.bodies.get_mut(k) { b.level = level; b.bed = bed; } }
    /// one drop let go somewhere else (a boat's gunwale, a car's sill in the rain): its radius, and what is under it: water (`wet`) or not
    pub fn drip(&mut self, x: f32, y: f32, z: f32, r: f32, level: f32, wet: bool) { self.put(Drop { p: [x, y, z], r, v: [0.0; 3], long: 0.4, wait: 0.0, level, wet }); }
    /// `dt` s on; whether there is anything to draw
    pub fn step(&mut self, dt: f32) -> bool {
        self.hits.clear();
        self.fresh.clear();
        let dt = dt.clamp(0.0, 0.1);
        if dt > 0.0 {
            let n = (dt / 0.0084).ceil().max(1.0);
            let d = dt / n;
            for _ in 0..n as usize {
                for k in 0..self.bodies.len() { self.body(k, d); }
                self.hang(d);
                self.fly(d);
                for p in &mut self.pools { p.step(d); }
                for r in &mut self.rings { r.t += d; }
            }
            self.rings.retain(|r| r.t < RING_LIFE * (r.wide * 4.0).clamp(0.6, 2.2));
        }
        self.write();
        !(self.out_drops.is_empty() && self.out_sheets.is_empty() && self.out_rings.is_empty()) || self.pools.iter().any(|p| p.on)
    }
    pub fn drops(&self) -> usize { self.out_drops.len() / DROP }
    pub fn drops_ptr(&self) -> *const f32 { self.out_drops.as_ptr() }
    pub fn sheets(&self) -> usize { self.out_sheets.len() / SHEET }
    pub fn sheets_ptr(&self) -> *const f32 { self.out_sheets.as_ptr() }
    pub fn rings(&self) -> usize { self.out_rings.len() / RING }
    pub fn rings_ptr(&self) -> *const f32 { self.out_rings.as_ptr() }
    pub fn bodies_ptr(&self) -> *const f32 { self.out_bodies.as_ptr() }
    /// the waters that move: how many there may be, what is told of each (POOL floats), and the `k`th cell by cell: its height, how it leans across and along, its foam (half floats)
    pub fn pools(&self) -> usize { self.pools.len() }
    pub fn pool_side(&self) -> usize { self.pools.first().map_or(0, |p| p.n) }
    pub fn pools_ptr(&self) -> *const f32 { self.out_pools.as_ptr() }
    pub fn pool_ptr(&self, k: usize) -> *const u16 { self.pools[k].out.as_ptr() }
    /// how high the sea stands at the `k`th's middle, and how it leans there: its rise a metre east and a metre south
    pub fn pool_sea(&mut self, k: usize, level: f32, east: f32, south: f32) { if let Some(p) = self.pools.get_mut(k) { p.level = level; p.lean = [east, south]; } }
    /// what went in this step (HIT), and the rings begun in it (x, y, z, how high, how wide, foam)
    pub fn hits(&self) -> usize { self.hits.len() / HIT }
    pub fn hits_ptr(&self) -> *const f32 { self.hits.as_ptr() }
    pub fn begun(&self) -> usize { self.fresh.len() / 6 }
    pub fn begun_ptr(&self) -> *const f32 { self.fresh.as_ptr() }
}

/// a tile of `n` x `n` of `many` crossing waves (the sketch's own): its slopes across and along, how steep it is, its curving, in steps
/// of 1/255 about the middle, six times its spread from one end to the other
#[wasm_bindgen]
pub fn waves_tile(n: usize, many: usize, lo: f32, hi: f32, spread: f32, seed: u32) -> Vec<u8> {
    let mut sd = seed as u64;
    let mut die = || { sd = sd * 16807 % 2147483647; sd as f32 / 2147483647.0 };
    let mut o = vec![0f32; n * n * 4];
    let q = std::f32::consts::TAU / n as f32;
    let mut sum = 0.0;
    for _ in 0..many {
        let k = lo * (hi / lo).powf(die());
        let th = (die() + die() - 1.0) * spread;
        let (a, b, p) = ((k * th.cos()).round(), (k * th.sin()).round(), die() * std::f32::consts::TAU);
        if a == 0.0 && b == 0.0 { continue; }
        let kk = a.hypot(b);
        let m = (kk / lo).powf(-0.2);
        sum += m * m * 0.5;
        let (dx, dz, c) = (m * a / kk, m * b / kk, m * (kk / lo).powf(0.4));
        let across: Vec<(f32, f32)> = (0..n).map(|i| (q * a * i as f32).sin_cos()).collect();
        for j in 0..n {
            let (sb, cb) = (q * b * j as f32 + p).sin_cos();
            for (e, (sa, ca)) in o[j * n * 4..(j + 1) * n * 4].chunks_exact_mut(4).zip(&across) {
                let co = ca * cb - sa * sb;
                e[0] += dx * co; e[1] += dz * co; e[3] -= c * (sa * cb + ca * sb);
            }
        }
    }
    let g = 1.0 / sum.max(1e-6).sqrt();
    o.chunks_exact(4).flat_map(|e| { let (x, z) = (e[0] * g, e[1] * g); [x, z, x * x + z * z, e[3] * g] }).map(|v| ((v / 6.0 + 0.5) * 255.0 + 0.5).clamp(0.0, 255.0) as u8).collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    fn run(p: &mut Plunge, s: f32) -> (usize, usize, usize) {
        let (mut d, mut h, mut g) = (0, 0, 0);
        for _ in 0..(s * 60.0) as usize {
            for k in 0..p.many() { p.sea(k, 0.0, -3.0); }
            p.step(1.0 / 60.0);
            d = d.max(p.drops()); h = h.max(p.sheets()); g += p.begun();
        }
        (d, h, g)
    }
    #[test]
    fn a_coconut_goes_in_and_comes_out() {
        let mut p = Plunge::new(900, 96);
        p.let_go(1, 7.0, 1.15, 3.0, 0.3, 0.0, 0.1, 0.1, 0.0, 1.4, 0.6, 0.0);
        assert!(p.out_bodies[0] == 7.0 && p.out_bodies[2] == 3.0);
        let (d, h, g) = run(&mut p, 1.5);
        println!("in: {d} drops, {h} sheets, {g} rings");
        assert!(d > 200 && h == 2 && p.state(1) == IN as i32);
        // (where no water moves, each drop leaves a ring; where it does, those that fall in it go into it)
        let mut q = Plunge::new(900, 0);
        q.let_go(1, 7.0, 1.15, 3.0, 0.3, 0.0, 0.1, 0.1, 0.0, 1.4, 0.6, 0.0);
        let (_, _, all) = run(&mut q, 1.5);
        println!("{all} rings with none");
        assert!(all > 30 && g < all / 3);
        run(&mut p, 5.0);
        assert!(p.drops() == 0 && p.sheets() == 0);
        let y = p.out_bodies[1];
        assert!((-0.06..0.05).contains(&y), "floats at {y}");
        p.turn(1);
        let (d, h, _) = run(&mut p, 0.9);
        println!("out: {d} drops, {h} sheets");
        assert!(d > 25 && h >= 1);
        run(&mut p, 3.0);
        assert!(p.state(1) == HELD as i32 && p.sheets() == 0);
        // (strings slow to drips, and never end in the first minute)
        let (_, _, soon) = run(&mut p, 3.0);
        run(&mut p, 20.0);
        let (_, _, late) = run(&mut p, 10.0);
        println!("rings in 3 s: {soon}, in 10 s much later: {late}");
        assert!(late > 0 && soon as f32 / 3.0 > late as f32 / 10.0);
        // (held in one place: nothing moves)
        let was = p.out_drops.clone();
        p.step(0.0);
        assert!(was == p.out_drops);
    }
    #[test]
    fn stones_sink_cars_founder_and_sand_stops_them() {
        let mut p = Plunge::new(600, 96);
        p.let_go(1, 0.0, 2.0, 0.0, 0.0, 0.0, 0.12, 0.1, 0.2, 8.0, 2.5, 0.0);
        p.let_go(2, 9.0, 3.0, 0.0, 0.0, 0.0, 0.95, 0.72, 0.85, 1400.0, 0.55, 0.05);
        run(&mut p, 4.0);
        assert!(p.out_bodies[1] < -2.8, "the stone lies on the bed");
        let y = p.out_bodies[BODY + 1];
        assert!((-0.6..0.6).contains(&y), "the car floats at first: {y}");
        run(&mut p, 30.0);
        assert!(p.out_bodies[BODY + 1] < -2.0, "then goes down");
        p.clear();
        p.let_go(3, 0.0, 1.0, 0.0, 0.0, 0.0, 0.1, 0.1, 0.0, 1.4, 0.6, 0.0);
        for _ in 0..90 { p.sea(0, 0.0, 0.5); p.step(1.0 / 60.0); }
        assert!(p.drops() == 0 && p.sheets() == 0 && (p.out_bodies[1] - 0.594).abs() < 0.02);
    }
    #[test]
    fn the_tile_is_even() {
        let t = waves_tile(64, 60, 2.0, 26.0, 2.2, 11);
        for c in [0, 1, 3] {
            let v: Vec<f32> = t.iter().skip(c).step_by(4).map(|v| *v as f32).collect();
            let mid = v.iter().sum::<f32>() / v.len() as f32;
            assert!((mid - 127.5).abs() < 2.0 && v.iter().any(|v| *v > 170.0) && v.iter().any(|v| *v < 85.0), "{c}: {mid}");
        }
    }
    #[test]
    fn never_more_than_it_may_hold() {
        let mut p = Plunge::new(300, 96);
        for i in 0..20 { p.let_go(i, i as f32, 3.0, 0.0, 0.0, 0.0, 0.3, 0.2, 0.3, 80.0, 0.98, 0.0); }
        for _ in 0..240 { for k in 0..p.many() { p.sea(k, 0.0, -2.0); } p.step(1.0 / 30.0); assert!(p.drops() <= 300 && p.sheets() <= SHEETS && p.rings() <= RINGS); }
    }
}
