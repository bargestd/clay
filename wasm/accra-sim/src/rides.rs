//! Beach rides: quad bikes ridden back and forth along the sand and quads standing for hire (Quality.beachRides,
//! public/data/v1/beach-rides.json; Kobina, 22 Dec 2026). A track is a line on the map, resampled here once into a loop
//! a point a metre: out along the right of the line, round at its end, back along its other side and round again, so a
//! rider's whole way is one number, how far round the loop they are. Each keeps clear of what is in its way (people, the
//! game's player and things, quads, slower riders) by moving over within its side's room, slows for bends by the sideways pull they
//! would feel, and stops short of what it cannot get round. The host gives every point the ground's height once, on its
//! two sides as well as its middle, so the wheels meet a sloping beach wherever across the track they are.
//!
//! They are drawn as the street's vehicles are, records of the same kind (out.rs): the quad's own model slot (vehicles.json,
//! role `quad`), which the traffic never picks (its weight is 0). The rider is one of Adam's people seated on the
//! record (src/npc/rider.ts), a copy of it in the riders' groups. The game's near list has them too, to be hit, taken
//! and ridden (game.rs: slots RIDE and up).
//!
//! Cost: with none asked for or the camera beyond their reach, a distance test a track a step. In reach: one pass over
//! the people for those by the tracks (at most NEAR_CAP), then per rider those few; a handful of riders (RIDE_CAP at
//! most, the preset's number). Nothing allocated after set_rides.

use crate::game::{OB_REC, OK_PERSON};
use crate::ped::{K_STRAY, PF_GAME};
use crate::util::{hash32, pack_hex, turn, unit};
use crate::veh::boxes_meet;
use crate::{Sim, STEP};
use wasm_bindgen::prelude::*;

/// ridden at most, and standing for hire at most
pub const RIDE_CAP: usize = 16;
pub const HIRE_CAP: usize = 16;
/// a ride's slot in the game's near list: this plus its place; one for hire this and half as many again (game.rs)
pub const RIDE: u32 = 1 << 22;
pub const HIRE: u32 = (1 << 22) + (1 << 21);
/// how far across the loop its heights are taken either side (m)
const ACROSS: f32 = 1.6;
/// how far a rider moves over from their line at most (m), and how fast (m/s)
const OVER: f32 = 2.1;
const OVER_RATE: f32 = 1.3;
/// how fast that sideways speed itself changes (m/s2)
const OVER_ACC: f32 = 2.6;
/// the quad's half length and width as others see it, and the room it keeps from a person and from a thing (m)
const HALF_L: f32 = 1.04;
const HALF_W: f32 = 0.52;
const ROOM_P: f32 = 0.95;
const ROOM_T: f32 = 0.45;
/// sideways pull a rider takes a bend at, how hard they pull away and brake (m/s2)
const LAT_G: f32 = 2.6;
const ACC: f32 = 1.7;
const BRAKE: f32 = 3.2;
/// how tight a quad turns at the track's ends, and the least it can (m, its middle)
const TURN_R: f32 = 3.0;
const LEAST_R: f32 = 2.4;
/// the quad's axles from its middle (m), and how far its tyres press into the sand
const AXLE: f32 = 0.7;
const WHEELBASE: f32 = 1.4;
const SINK: f32 = 0.018;
/// people and things kept in mind a step
const NEAR_CAP: usize = 96;
/// the hired quads' paints: red, blue, yellow, green, black
const PAINTS: [u32; 5] = [0xC4161C, 0x1A4FA8, 0xE8B008, 0x1F7A35, 0x16181B];

/// one track's loop in the points' arrays
struct Loop {
    at: usize,
    n: usize,
    riders: usize,
    v0: f32,
    v1: f32,
    /// its middle and how far its points are from it
    mx: f32,
    my: f32,
    r: f32,
    /// its riders are out (the camera within reach)
    live: bool,
}

#[derive(Clone, Copy, Default)]
pub struct Ride {
    pub alive: bool,
    /// its rider is a woman; braking
    pub woman: bool,
    pub brake: bool,
    lp: usize,
    seed: u32,
    /// how far round the loop, across it (m, left above 0) and where across it is making for
    s: f32,
    off: f32,
    to: f32,
    /// how fast it moves over now (m/s)
    e: f32,
    pub v: f32,
    pub x: f32,
    pub y: f32,
    pub z: f32,
    pub h: f32,
    pub slope: f32,
    pub steer: f32,
    pub spin: f32,
    pub col: f32,
    pub ox: f32,
    pub oy: f32,
    pub oz: f32,
    pub oh: f32,
    /// the game has it: gone until the camera has been away
    pub taken: bool,
}

#[derive(Clone, Copy, Default)]
pub struct Hire {
    pub x: f32,
    pub y: f32,
    pub z: f32,
    pub h: f32,
    pub slope: f32,
    pub col: f32,
    pub taken: bool,
}

#[derive(Default)]
pub struct Rides {
    /// the quad's model slot (0: none, nothing drawn or stepped)
    pub model: usize,
    loops: Vec<Loop>,
    /// the loops' points three abreast (left, middle, right), then two for each quad for hire (its axles)
    pub(crate) px: Vec<f32>,
    pub(crate) py: Vec<f32>,
    pub(crate) pz: Vec<f32>,
    pub ride: [Ride; RIDE_CAP],
    pub n: usize,
    pub hire: [Hire; HIRE_CAP],
    pub n_hire: usize,
    /// where the hired ones' points begin
    hire_at: usize,
    /// what the riders keep clear of this step: place, velocity, the room its middle needs
    near: Vec<[f32; 5]>,
    /// drawn this snapshot (out.rs): the group of each ride, then of each for hire
    pub b: [u16; RIDE_CAP + HIRE_CAP],
}

/// how far from the camera the riders are out (m), given the vehicles' own radius
fn reach(veh_radius: f32) -> f32 {
    veh_radius.clamp(160.0, 420.0)
}

/// `line` a point a metre (both ends kept)
fn resample(line: &[[f32; 2]], closed: bool, step: f32) -> Vec<[f32; 2]> {
    let mut pts = line.to_vec();
    if closed {
        pts.push(line[0]);
    }
    let total: f32 = pts.windows(2).map(|w| (w[1][0] - w[0][0]).hypot(w[1][1] - w[0][1])).sum();
    let n = (total / step).round().max(4.0) as usize;
    let d = total / n as f32;
    let mut out = Vec::with_capacity(n + 1);
    let (mut k, mut from) = (0usize, 0.0f32);
    for i in 0..=n {
        let s = (d * i as f32).min(total);
        while k + 2 < pts.len() {
            let l = (pts[k + 1][0] - pts[k][0]).hypot(pts[k + 1][1] - pts[k][1]);
            if from + l >= s {
                break;
            }
            from += l;
            k += 1;
        }
        let l = (pts[k + 1][0] - pts[k][0]).hypot(pts[k + 1][1] - pts[k][1]).max(1e-6);
        let u = ((s - from) / l).clamp(0.0, 1.0);
        out.push([pts[k][0] + (pts[k + 1][0] - pts[k][0]) * u, pts[k][1] + (pts[k + 1][1] - pts[k][1]) * u]);
    }
    if closed {
        out.pop();
    }
    out
}

/// corners rounded: each point the mean of those `r` either side (the ends of an open line stay)
fn smooth(p: &[[f32; 2]], r: usize, closed: bool) -> Vec<[f32; 2]> {
    let n = p.len();
    (0..n).map(|i| {
        let w = if closed { r } else { r.min(i).min(n - 1 - i) };
        let (mut x, mut y) = (0.0, 0.0);
        for k in 0..=2 * w {
            let q = p[(i + n + k - w) % n];
            x += q[0];
            y += q[1];
        }
        let c = (2 * w + 1) as f32;
        [x / c, y / c]
    }).collect()
}

/// there and back as one loop: right of the line by `half`, round the end, back along the other side, round again. The
/// turns are wider than the two ways are apart: a little out to the right first, then round (they reach about 6 m past
/// the line's ends)
fn there_and_back(line: &[[f32; 2]], half: f32) -> Vec<[f32; 2]> {
    let c = smooth(&resample(line, false, 1.0), 6, false);
    let n = c.len();
    let dir = |i: usize| {
        let (a, b) = (c[i.saturating_sub(1)], c[(i + 1).min(n - 1)]);
        let l = (b[0] - a[0]).hypot(b[1] - a[1]).max(1e-6);
        [(b[0] - a[0]) / l, (b[1] - a[1]) / l]
    };
    let mut out = Vec::with_capacity(2 * n + 24);
    let arc = |out: &mut Vec<[f32; 2]>, at: [f32; 2], d: [f32; 2]| {
        // (from the right of `d` round ahead to its left: in the frame ahead, left)
        let r = TURN_R.max(half);
        let x = (4.0 * r * r - (half + r) * (half + r)).max(0.0).sqrt();
        let mut put = |u: f32, w: f32| out.push([at[0] + d[0] * u - d[1] * w, at[1] + d[1] * u + d[0] * w]);
        // (how far round the way out goes before the way round begins)
        let b = (x / (2.0 * r)).asin();
        for k in 1..6 {
            let (s, c) = (b * k as f32 / 6.0).sin_cos();
            put(r * s, -(half + r) + r * c);
        }
        let from = -core::f32::consts::FRAC_PI_2 - b;
        for k in 0..=24 {
            let (s, c) = (from - 2.0 * from * k as f32 / 24.0).sin_cos();
            put(x + r * c, r * s);
        }
        for k in (1..6).rev() {
            let (s, c) = (b * k as f32 / 6.0).sin_cos();
            put(r * s, half + r - r * c);
        }
    };
    for i in 0..n {
        let d = dir(i);
        out.push([c[i][0] + d[1] * half, c[i][1] - d[0] * half]);
    }
    arc(&mut out, c[n - 1], dir(n - 1));
    for i in (0..n).rev() {
        let d = dir(i);
        out.push([c[i][0] - d[1] * half, c[i][1] + d[0] * half]);
    }
    let d = dir(0);
    arc(&mut out, c[0], [-d[0], -d[1]]);
    let even = resample(&out, true, 1.0);
    smooth(&even, 1, true)
}

fn paint(c: f32, seed: u32) -> f32 {
    let base = if c >= 0.0 { c as u32 } else { PAINTS[(seed >> 5) as usize % PAINTS.len()] };
    // (a shade of its own in the blue's low bits: the rider's look is taken from the paint, src/npc/rider.ts)
    pack_hex(base) + (seed & 15) as f32
}

#[wasm_bindgen]
impl Sim {
    /// The rides (src/workers/sim.worker.ts, from beach-rides.json): `model` the quad's slot, `most` how many ridden at
    /// once (the preset's). `d`: how many tracks, then each: riders wanted, slowest and fastest (m/s), 1 where the line
    /// closes on itself (0: there and back), how far apart the two ways run (m), how many points, and those (x, y);
    /// then how many quads for hire, each x, y, the way it faces (degrees clockwise from north), its paint (0xRRGGBB, below 0:
    /// one of the usual). The heights are the host's to give after (rides_x/y/z), then rides_ready.
    pub fn set_rides(&mut self, d: &[f32], model: u32, most: u32) {
        let mut r = Rides { model: 0, near: Vec::with_capacity(NEAR_CAP), ..Default::default() };
        let mut o = 0usize;
        let mut next = |k: usize| -> &[f32] {
            let a = &d[o.min(d.len())..(o + k).min(d.len())];
            o += k;
            a
        };
        let tracks = next(1).first().copied().unwrap_or(0.0) as usize;
        let mut want = Vec::new();
        for _ in 0..tracks {
            let h: Vec<f32> = next(6).to_vec();
            if h.len() < 6 {
                break;
            }
            let line: Vec<[f32; 2]> = next(2 * h[5] as usize).chunks_exact(2).map(|p| [p[0], p[1]]).collect();
            if line.len() < 2 {
                continue;
            }
            let pts = if h[3] > 0.5 && line.len() > 2 { smooth(&resample(&line, true, 1.0), 3, true) } else { there_and_back(&line, (h[4] * 0.5).max(1.8)) };
            let n = pts.len();
            let at = r.px.len() / 3;
            let (mut mx, mut my) = (0.0, 0.0);
            for i in 0..n {
                let (a, b) = (pts[(i + n - 1) % n], pts[(i + 1) % n]);
                let l = (b[0] - a[0]).hypot(b[1] - a[1]).max(1e-6);
                let (tx, ty) = ((b[0] - a[0]) / l, (b[1] - a[1]) / l);
                for k in [ACROSS, 0.0, -ACROSS] {
                    r.px.push(pts[i][0] - ty * k);
                    r.py.push(pts[i][1] + tx * k);
                }
                mx += pts[i][0] / n as f32;
                my += pts[i][1] / n as f32;
            }
            let rad = pts.iter().map(|p| (p[0] - mx).hypot(p[1] - my)).fold(0.0, f32::max);
            want.push(h[0].max(0.0) as usize);
            r.loops.push(Loop { at, n, riders: 0, v0: h[1].max(1.0), v1: h[2].max(h[1]).max(1.0), mx, my, r: rad, live: false });
        }
        // (the preset's riders dealt a track at a time, so each beach has some)
        let most = (most as usize).min(RIDE_CAP);
        while r.n < most {
            let mut any = false;
            for k in 0..r.loops.len() {
                if r.loops[k].riders < want[k] && r.n < most {
                    r.loops[k].riders += 1;
                    r.ride[r.n].lp = k;
                    r.n += 1;
                    any = true;
                }
            }
            if !any {
                break;
            }
        }
        r.hire_at = r.px.len();
        let hires = next(1).first().copied().unwrap_or(0.0) as usize;
        for k in 0..hires.min(HIRE_CAP) {
            let h = next(4).to_vec();
            if h.len() < 4 {
                break;
            }
            // (three's yaw, +Z along its way: east sin h, north -cos h)
            let (s, c) = h[2].to_radians().sin_cos();
            for a in [AXLE, -AXLE] {
                r.px.push(h[0] + s * a);
                r.py.push(h[1] + c * a);
            }
            r.hire[k] = Hire { x: h[0], y: h[1], h: s.atan2(-c), col: paint(h[3], hash32(k as u32 ^ 0x9A4D)), ..Default::default() };
            r.n_hire = k + 1;
        }
        r.pz = vec![0.0; r.px.len()];
        r.model = if r.n + r.n_hire > 0 { (model as usize).min(crate::N_MODEL - 1) } else { 0 };
        self.cull.ridden(r.model);
        self.rd = r;
    }
    pub fn rides_n(&self) -> usize { self.rd.px.len() }
    pub fn rides_x_ptr(&self) -> *const f32 { self.rd.px.as_ptr() }
    pub fn rides_y_ptr(&self) -> *const f32 { self.rd.py.as_ptr() }
    pub fn rides_z_ptr(&mut self) -> *mut f32 { self.rd.pz.as_mut_ptr() }
    /// the heights are in (or in again): the ones for hire stand on them
    pub fn rides_ready(&mut self) {
        let r = &mut self.rd;
        for k in 0..r.n_hire {
            let a = r.hire_at + 2 * k;
            let h = &mut r.hire[k];
            h.z = (r.pz[a] + r.pz[a + 1]) * 0.5 - SINK;
            h.slope = (r.pz[a] - r.pz[a + 1]) / (2.0 * AXLE);
        }
    }
}

impl Rides {
    /// the loop's point at `s`, `off` left of it: east, north, height, and the way it goes there
    fn at(&self, lp: usize, s: f32, off: f32) -> [f32; 5] {
        let l = &self.loops[lp];
        let s = s.rem_euclid(l.n as f32);
        let (i, u) = (s as usize % l.n, s.fract());
        let j = (i + 1) % l.n;
        // (across: the left point at +ACROSS, the right one at -ACROSS)
        let w = (off / ACROSS).clamp(-1.5, 1.5);
        let across = |a: &[f32], i: usize| {
            let q = 3 * (l.at + i);
            if w >= 0.0 { a[q + 1] + (a[q] - a[q + 1]) * w } else { a[q + 1] + (a[q + 2] - a[q + 1]) * -w }
        };
        let mix = |a: &[f32]| across(a, i) * (1.0 - u) + across(a, j) * u;
        // (its way: eased between the points' own, each across its left and right)
        let way = |i: usize| {
            let q = 3 * (l.at + i);
            [(self.py[q] - self.py[q + 2]) / (2.0 * ACROSS), -(self.px[q] - self.px[q + 2]) / (2.0 * ACROSS)]
        };
        let (a, b) = (way(i), way(j));
        let (tx, ty) = (a[0] * (1.0 - u) + b[0] * u, a[1] * (1.0 - u) + b[1] * u);
        let t = tx.hypot(ty).max(1e-6);
        [mix(&self.px), mix(&self.py), mix(&self.pz), tx / t, ty / t]
    }

    /// how sharply the loop bends at `s` (1 / m, left above 0)
    fn bend(&self, lp: usize, s: f32) -> f32 {
        let (a, b) = (self.at(lp, s - 1.0, 0.0), self.at(lp, s + 1.0, 0.0));
        (a[3] * b[4] - a[4] * b[3]).asin() * 0.5
    }

    fn put(&mut self, i: usize) {
        let r = self.ride[i];
        let p = self.at(r.lp, r.s, r.off);
        let (f, b) = (self.at(r.lp, r.s + AXLE, r.off), self.at(r.lp, r.s - AXLE, r.off));
        let q = &mut self.ride[i];
        q.x = p[0];
        q.y = p[1];
        q.z = (f[2] + b[2]) * 0.5 - SINK;
        q.slope = ((f[2] - b[2]) / (2.0 * AXLE)).clamp(-0.4, 0.4);
        // (moving over: the nose a little across its way)
        let a = p[4].atan2(p[3]) + (q.e / q.v.max(1.5)).atan();
        let h = a.cos().atan2(-a.sin());
        q.h = q.h + turn(q.h, h);
    }
}

impl Sim {
    /// the riders a step on; those of a track come out as the camera comes in reach of it and go as it leaves
    pub(crate) fn step_rides(&mut self) {
        if self.rd.model == 0 {
            return;
        }
        let r = &mut self.rd;
        let (cx, cy) = (self.cam.x, self.cam.y);
        let far = reach(self.cfg.veh_radius);
        let mut any = false;
        for k in 0..r.loops.len() {
            let l = &r.loops[k];
            let d = (l.mx - cx).hypot(l.my - cy) - l.r;
            let live = if l.live { d < far * 1.15 } else { d < far };
            if live != l.live {
                r.loops[k].live = live;
                let l = &r.loops[k];
                let (n, m, v0, v1) = (l.n as f32, l.riders as f32, l.v0, l.v1);
                let mut q = 0.0;
                for i in 0..r.n {
                    if r.ride[i].lp != k {
                        continue;
                    }
                    let seed = hash32(i as u32 ^ 0xBEAC_4001 ^ (self.rng.next() & 0xFFFF) << 8);
                    r.ride[i] = Ride { alive: live, lp: k, seed, woman: seed & 3 == 0, s: (q + 0.35 * unit(seed)) * n / m, v: v0 + (v1 - v0) * 0.4,
                        col: paint(-1.0, (i as u32 * 32) ^ (seed & 15)), ..Default::default() };
                    q += 1.0;
                    if live {
                        r.put(i);
                        let g = &mut r.ride[i];
                        (g.ox, g.oy, g.oz, g.oh) = (g.x, g.y, g.z, g.h);
                    }
                }
                // (the quads for hire the game took stand there again once the camera has been away)
                if !live && !r.loops.iter().any(|l| l.live) {
                    for h in r.hire.iter_mut() {
                        h.taken = false;
                    }
                }
            }
            any |= live;
        }
        if !any {
            return;
        }
        // ---- who and what is about: the people by the live tracks, the game's player and things, the ones for hire
        r.near.clear();
        let p = &self.p;
        for i in 0..p.hi {
            if !p.alive[i] || p.flags[i] & PF_GAME != 0 {
                continue;
            }
            if r.near.len() == NEAR_CAP {
                break;
            }
            if r.loops.iter().any(|l| l.live && (p.x[i] - l.mx).powi(2) + (p.y[i] - l.my).powi(2) < (l.r + 6.0).powi(2)) {
                // (near one of the riders at all: most of a beach's people are not)
                if !r.ride[..r.n].iter().any(|q| q.alive && (q.x - p.x[i]).powi(2) + (q.y - p.y[i]).powi(2) < 34.0 * 34.0) {
                    continue;
                }
                let sp = if p.state[i] == crate::ped::S_STAND { 0.0 } else { p.speed[i] };
                let room = if p.kind[i] == K_STRAY { ROOM_P - 0.2 } else { ROOM_P };
                r.near.push([p.x[i], p.y[i], p.h[i].sin() * sp, -p.h[i].cos() * sp, HALF_W + room]);
            }
        }
        for k in 0..self.gm.n {
            let o = &self.gm.obs[4 + k * OB_REC..4 + (k + 1) * OB_REC];
            if r.near.len() < NEAR_CAP {
                let room = if o[9] == OK_PERSON { ROOM_P } else { ROOM_T };
                r.near.push([o[0], o[1], o[7], o[8], HALF_W + room + (o[5] * o[6]).sqrt()]);
            }
        }
        for h in &r.hire[..r.n_hire] {
            if !h.taken && r.near.len() < NEAR_CAP {
                r.near.push([h.x, h.y, 0.0, 0.0, HALF_W + ROOM_T + 0.8]);
            }
        }
        let fixed = r.near.len();
        for i in 0..r.n {
            let g = r.ride[i];
            if !g.alive || g.taken {
                continue;
            }
            let l = &r.loops[g.lp];
            // ---- how fast they would go: their own pace, up and down a little; the bends ahead
            let wave = 0.5 + 0.5 * (self.t * 0.21 + unit(g.seed) * 6.28).sin();
            let mut v = l.v0 + (l.v1 - l.v0) * (0.25 + 0.75 * unit(g.seed.rotate_right(9))) * (0.55 + 0.45 * wave);
            // (and no further to the inside of a bend than it can turn)
            let (mut lo, mut hi, mut bends) = (-OVER, OVER, false);
            for d in [0.0, 1.0, 2.0, 3.0, 5.0, 8.0, 12.0, 16.0] {
                let k = r.bend(g.lp, g.s + d);
                if d < 4.0 && k > 0.08 {
                    hi = hi.min((1.0 / k - LEAST_R).max(0.0));
                } else if d < 4.0 && k < -0.08 {
                    lo = lo.max((1.0 / k + LEAST_R).min(0.0));
                }
                let k = k.abs();
                bends |= k > 0.08;
                let most = (LAT_G / k.max(0.004)).sqrt();
                v = v.min((most * most + 2.0 * 0.6 * BRAKE * f32::max(d - 0.5, 0.0)).sqrt());
            }
            // ---- what is in the way: each one's span across the loop that their middle must keep out of
            let look = 5.0 + g.v * 2.2;
            let here = r.at(g.lp, g.s, 0.0);
            let mut span = [(0.0f32, 0.0f32, 0.0f32, 0.0f32); 12];
            let mut m = 0;
            let mut see = |q: &[f32; 5]| {
                let (dx, dy) = (q[0] - here[0], q[1] - here[1]);
                if dx * dx + dy * dy > (look + 3.0) * (look + 3.0) || m == span.len() {
                    return;
                }
                // (where they will be by the time it is there; the loop as it runs there, not here)
                let ahead = dx * here[3] + dy * here[4];
                let when = (ahead / g.v.max(2.0)).clamp(0.0, 1.6);
                let (ex, ey) = (q[0] + q[2] * when, q[1] + q[3] * when);
                let mut best = (f32::MAX, 0.0, 0.0);
                let mut d = -1.0;
                while d < look {
                    let a = r.at(g.lp, g.s + d, 0.0);
                    let (px, py) = (ex - a[0], ey - a[1]);
                    let along = px * a[3] + py * a[4];
                    if along.abs() < best.0 {
                        best = (along.abs(), d + along, -px * a[4] + py * a[3]);
                    }
                    d += 1.5;
                }
                if best.0 > 1.6 || best.1 < -0.6 || best.2.abs() > q[4] + OVER + 0.5 {
                    return;
                }
                let along = q[2] * here[3] + q[3] * here[4];
                span[m] = (best.2 - q[4], best.2 + q[4], best.1, along);
                m += 1;
            };
            for q in &r.near[..fixed] {
                see(q);
            }
            for (k, o) in r.ride[..r.n].iter().enumerate() {
                if k == i || !o.alive || o.taken {
                    continue;
                }
                // (one ahead on the same way: followed, passed on a straight alone; one as fast let go; one behind is
                // its own rider's care)
                let ds = (o.s - g.s + 1.5 * l.n as f32).rem_euclid(l.n as f32) - 0.5 * l.n as f32;
                if o.lp == g.lp && ds.abs() < 22.0 {
                    if ds > 0.0 && (bends || (o.off - g.off).abs() < 0.3 && o.v > g.v - 0.3 && ds > 4.0) {
                        v = v.min((2.0 * 0.6 * BRAKE * (ds - 3.6).max(0.0)).sqrt() + o.v * 0.95);
                    } else if ds > 0.0 || !bends {
                        see(&[o.x, o.y, o.h.sin() * o.v, -o.h.cos() * o.v, 2.0 * HALF_W + 0.35]);
                    }
                } else {
                    see(&[o.x, o.y, o.h.sin() * o.v, -o.h.cos() * o.v, 2.0 * HALF_W + 0.35]);
                }
            }
            // (its own line wanders a hand or two; then the least move that clears them all)
            let home = 0.35 * (self.t * 0.13 + unit(g.seed.rotate_right(17)) * 6.28).sin();
            let home = home.clamp(lo, hi);
            let clear = |a: f32| span[..m].iter().all(|s| a <= s.0 || a >= s.1);
            let mut to = home;
            if !clear(home) {
                let mut best = f32::MAX;
                for k in 0..m {
                    for a in [span[k].0 - 0.02, span[k].1 + 0.02] {
                        let cost = (a - g.off).abs() + 0.3 * (a - home).abs();
                        if a >= lo && a <= hi && clear(a) && cost < best {
                            best = cost;
                            to = a;
                        }
                    }
                }
            }
            // ---- and short of any of them the quad is not clear of yet
            let mut brake = false;
            for s in &span[..m] {
                if g.off > s.0 + 0.1 && g.off < s.1 - 0.1 {
                    let gap = s.2 - HALF_L - 0.7;
                    // (how long it takes to be out of their way, moving over; if that is before it gets there, ease off only)
                    let over = if to <= s.0 { g.off - s.0 } else if to >= s.1 { s.1 - g.off } else { f32::MAX };
                    let there = over / OVER_RATE + 0.25;
                    let mut most = (2.0 * 0.7 * BRAKE * gap.max(0.0)).sqrt() + s.3.max(0.0);
                    if over < f32::MAX && gap > 0.3 {
                        most = most.max(gap / there);
                    }
                    // (one standing right before it: walked round slowly)
                    if gap < 0.3 && over < f32::MAX && s.3.abs() < 0.3 {
                        most = most.max(0.6);
                    }
                    if most < v {
                        v = most;
                    }
                }
            }
            let g = &mut r.ride[i];
            let v0 = g.v;
            g.v = if v > g.v { (g.v + ACC * STEP).min(v) } else { (g.v - BRAKE * STEP).max(v) }.max(0.0);
            brake |= g.v < v0 - 0.8 * STEP;
            g.brake = brake;
            g.to = to;
            // (over towards it, slowing as it comes there; never faster than its wheels can take it across)
            let far = to - g.off;
            let most = OVER_RATE.min((2.0 * OVER_ACC * 0.7 * far.abs()).sqrt()).min(far.abs() * 4.0);
            g.e += (most * far.signum() - g.e).clamp(-OVER_ACC * STEP, OVER_ACC * STEP);
            g.e = g.e.clamp(-0.4 * g.v, 0.4 * g.v);
            g.off = (g.off + g.e * STEP).clamp(-OVER, OVER);
            let e = g.e;
            // (inside a bend the way is shorter than the loop's middle)
            let (lp, s, off, v) = (g.lp, g.s, g.off, g.v);
            let k = r.bend(lp, s + AXLE);
            let n = r.loops[lp].n as f32;
            let g = &mut r.ride[i];
            g.s = (s + v * STEP / (1.0 - off * k).clamp(0.5, 1.5)).rem_euclid(n);
            let want = (WHEELBASE * k).atan() + (e / v.max(1.5)).atan() * 0.5;
            g.steer += (want.clamp(-0.6, 0.6) - g.steer) * 0.35;
            g.spin = (g.spin + v * STEP / self.model_wr[r.model]) % 6283.1853;
            r.put(i);
        }
    }

    /// the near list's quads (game.rs game_near): each one's slot by squared distance from (px, py), pushed on `cand`
    pub(crate) fn rides_near(rd: &Rides, px: f32, py: f32, r2: f32, cand: &mut Vec<(f32, u32)>) {
        if rd.model == 0 {
            return;
        }
        for (i, g) in rd.ride[..rd.n].iter().enumerate() {
            let d2 = (g.x - px).powi(2) + (g.y - py).powi(2);
            if g.alive && !g.taken && d2 < r2 && cand.len() < cand.capacity() {
                cand.push((d2, RIDE + i as u32));
            }
        }
        for (i, h) in rd.hire[..rd.n_hire].iter().enumerate() {
            let d2 = (h.x - px).powi(2) + (h.y - py).powi(2);
            if !h.taken && d2 < r2 && cand.len() < cand.capacity() {
                cand.push((d2, HIRE + i as u32));
            }
        }
    }

    /// and one's record there: slot, key, place and yaw now and at the last snapshot, speed, model, paint, flags (1 brake
    /// lights, 8 a woman rides it), climb
    pub(crate) fn ride_near_rec(rd: &Rides, slot: u32, o: &mut [f32]) {
        let m = rd.model as f32;
        if slot >= HIRE {
            let h = &rd.hire[(slot - HIRE) as usize];
            o.copy_from_slice(&[slot as f32, slot as f32, h.x, h.y, h.z, h.h, h.x, h.y, h.z, h.h, 0.0, m, h.col, 0.0, h.slope, 0.0]);
        } else {
            let g = &rd.ride[(slot - RIDE) as usize];
            let h = g.oh + turn(g.oh, g.h);
            o.copy_from_slice(&[slot as f32, slot as f32, g.x, g.y, g.z, h, g.ox, g.oy, g.oz, g.oh, g.v, m, g.col, g.brake as u32 as f32 + if g.woman { 8.0 } else { 0.0 }, g.slope, 0.0]);
        }
    }

    /// the game has taken one (hit hard, or ridden off): gone from the beach until the camera has been away
    pub(crate) fn ride_take(&mut self, slot: u32) -> bool {
        let r = &mut self.rd;
        let (hire, k) = if slot >= HIRE { (true, (slot - HIRE) as usize) } else { (false, (slot - RIDE) as usize) };
        if hire && k < r.n_hire && !r.hire[k].taken {
            r.hire[k].taken = true;
            return true;
        }
        if !hire && k < r.n && r.ride[k].alive && !r.ride[k].taken {
            r.ride[k].taken = true;
            return true;
        }
        false
    }
}

/// for the native checks (examples/ridecheck.rs)
#[cfg(not(target_arch = "wasm32"))]
impl Sim {
    /// the riders out: place, height, yaw, speed, how far across, slope, steering
    pub fn rides_now(&self) -> Vec<[f32; 8]> {
        self.rd.ride[..self.rd.n].iter().filter(|g| g.alive && !g.taken).map(|g| [g.x, g.y, g.z, g.h, g.v, g.off, g.slope, g.steer]).collect()
    }
    /// riders' quads in somebody now: moving, and as good as standing (walked into)
    pub fn rides_hits(&self) -> (usize, usize) {
        let p = &self.p;
        let mut n = (0, 0);
        for g in self.rd.ride[..self.rd.n].iter().filter(|g| g.alive && !g.taken) {
            for i in 0..p.hi {
                if p.alive[i] && p.flags[i] & PF_GAME == 0 && (p.x[i] - g.x).hypot(p.y[i] - g.y) < 3.0
                    && boxes_meet(g.x, g.y, g.h.sin(), -g.h.cos(), HALF_L, HALF_W, p.x[i], p.y[i], 1.0, 0.0, 0.16, 0.16) {
                    if g.v > 0.5 { n.0 += 1 } else { n.1 += 1 }
                }
            }
        }
        n
    }
    /// people about now
    pub fn people_now(&self) -> usize { (0..self.p.hi).filter(|&i| self.p.alive[i]).count() }
    /// the loops' points three abreast, then the hired ones' axles (east, north)
    pub fn rides_points(&self) -> Vec<[f32; 3]> {
        (0..self.rd.px.len()).map(|i| [self.rd.px[i], self.rd.py[i], self.rd.pz[i]]).collect()
    }
}
