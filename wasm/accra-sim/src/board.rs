//! Passengers (Kobina, 30 Dec 2026: "then passengers boarding"): in from the street, through a gate that opens for them, out to where the train's doors stop, aboard when it stands there with its
//! doors open and those getting off are out, to a seat, and off again at a station further on, back through the gates and away.
//!
//! The page says where things are: each station near as a plan of its floors (accra-train boarding.rs), the seats, and with every step where the trains near are, which doors stand open and whether
//! they will for some seconds yet. So it is the train on the screen they board, driven by its timetable or by the player. Which gates and sliding doors they need is told back (`board_told`).
//!
//! On foot in a station a passenger's place is the city's (Peds x, y, z). Aboard it is the car's: the page puts them where it draws the car in that very frame (src/npc/materials.ts `rideOf`), or at
//! 100 km/h they would trail a metre behind their seats, the simulation being told twenty times a second. Their city place is kept too, for what is chosen by distance.
//!
//! Cost: at most `most` passengers (Quality.passengers); each step goes over them, and over one another on foot. A way through a station (a direction for each square of its plan) is made the first time
//! somebody goes there, one a step.
use crate::ped::*;
use crate::util::{hash32, turn, unit};
use crate::{Sim, NONE, STEP};
use std::cmp::Reverse;
use std::collections::BinaryHeap;
use wasm_bindgen::prelude::*;

/// trains told of at a time; numbers each: its own (-1 none), its doors (the first car's left and right, the red's), whether they stay open some seconds yet (1) and it is at the end of its line (2), its speed, the cars' two matrices
pub const TRAINS: usize = 2;
const TRAIN_F: usize = 39;
/// the doorway's middle along a car (pesa.rs DOOR), and a car's half width there
const DOOR_X: f32 = 9.38;
const HALF: f32 = 1.41;
/// ways through a station: to each gate from the street and from the platform, to where each doorway stops, out to the pavement each way
const TO_STREET_GATE: usize = 0;
const TO_INNER_GATE: usize = 5;
const TO_DOOR_AT: usize = 10;
const TO_EXIT: usize = 12;
const WAYS: usize = 14;
/// how far to each side of the gates' line somebody stands before a lane, and is past it (m)
const BEFORE: f32 = 1.45;
/// of those aboard, how many get off at a stop
const LEAVES: f32 = 0.45;
/// from standing to sitting and back (s): the change of motion takes as long (materials.ts poseGlsl, 4 a second)
const SITS: f32 = 0.25;
const NO: u8 = 255;
/// a rider's height in the record stands this much over their own for each car (m): it says which car's place the rest is in (src/npc/materials.ts `rideOf`)
pub const RIDES: f32 = 4096.0;

struct Plan {
    key: u32, e: f32, n: f32, u: f32, a: f32, s: f32, c: f32, busy: f32, gate_y: f32, lanes: [f32; 5], slides: Vec<[f32; 2]>,
    w: usize, h: usize, x0: f32, y0: f32, cell: f32, z: Vec<f32>, ways: Vec<Option<Vec<u8>>>,
    /// who is in each lane; when each door and gate was last asked for; the next to come; new till then
    taken: [u32; 5], told: Vec<f32>, next: f32, fresh: f32,
    /// those who stand and sit there, not passengers (its own axes)
    others: Vec<[f32; 2]>,
}
const AROUND: [(i32, i32); 8] = [(1, 0), (1, 1), (0, 1), (-1, 1), (-1, 0), (-1, -1), (0, -1), (1, -1)];
impl Plan {
    fn to(&self, x: f32, y: f32) -> [f32; 2] { [self.e + x * self.c - y * self.s, self.n + x * self.s + y * self.c] }
    fn own(&self, x: f32, y: f32) -> [f32; 2] { let (dx, dy) = (x - self.e, y - self.n); [dx * self.c + dy * self.s, -dx * self.s + dy * self.c] }
    fn at(&self, x: f32, y: f32) -> Option<usize> {
        let (i, j) = (((x - self.x0) / self.cell).floor(), ((y - self.y0) / self.cell).floor());
        (i >= 0.0 && j >= 0.0 && i < self.w as f32 && j < self.h as f32).then(|| i as usize + j as usize * self.w)
    }
    fn free(&self, x: f32, y: f32) -> bool { self.at(x, y).is_some_and(|k| self.z[k] < 90.0) }
    /// the floor there: between the squares' middles, so a ramp is a ramp
    fn floor(&self, x: f32, y: f32) -> Option<f32> {
        let here = self.at(x, y)?;
        let mid = self.z[here];
        if mid > 90.0 { return None; }
        let (fx, fy) = ((x - self.x0) / self.cell - 0.5, (y - self.y0) / self.cell - 0.5);
        let (i, j) = (fx.floor(), fy.floor());
        let (tx, ty) = (fx - i, fy - j);
        let g = |a: f32, b: f32| { let (a, b) = (a.clamp(0.0, self.w as f32 - 1.0) as usize, b.clamp(0.0, self.h as f32 - 1.0) as usize); let z = self.z[a + b * self.w]; if z > 90.0 || (z - mid).abs() > 0.3 { mid } else { z } };
        Some((g(i, j) * (1.0 - tx) + g(i + 1.0, j) * tx) * (1.0 - ty) + (g(i, j + 1.0) * (1.0 - tx) + g(i + 1.0, j + 1.0) * tx) * ty)
    }
    /// where a way leads
    fn end(&self, way: usize) -> [f32; 2] {
        match way { 0..=4 => [self.lanes[way], self.gate_y + BEFORE], 5..=9 => [self.lanes[way - 5], self.gate_y - BEFORE], 10 => [-DOOR_X, 1.6], 11 => [DOOR_X, 1.6], 12 => [-22.0, 28.4], _ => [22.0, 28.4] }
    }
    /// The way to `way`'s end from every square: which of the eight round it is next (NO: none). A square by a wall costs more, so nobody hugs it
    fn lead(&self, way: usize) -> Vec<u8> {
        let mut next = vec![NO; self.z.len()];
        let mut cost = vec![u32::MAX; self.z.len()];
        let mut todo = BinaryHeap::new();
        let [x, y] = self.end(way);
        let Some(k) = self.at(x, y).filter(|&k| self.z[k] < 90.0) else { return next };
        cost[k] = 0;
        todo.push(Reverse((0u32, k as u32)));
        let is = |i: i32, j: i32| i >= 0 && j >= 0 && i < self.w as i32 && j < self.h as i32 && self.z[i as usize + j as usize * self.w] < 90.0;
        while let Some(Reverse((c, k))) = todo.pop() {
            let k = k as usize;
            if c > cost[k] { continue; }
            let (i, j) = ((k % self.w) as i32, (k / self.w) as i32);
            for (d, (dx, dy)) in AROUND.iter().enumerate() {
                let (a, b) = (i + dx, j + dy);
                if !is(a, b) || (dx * dy != 0 && !(is(a, j) && is(i, b))) { continue; }
                let m = a as usize + b as usize * self.w;
                if (self.z[m] - self.z[k]).abs() > 0.25 { continue; }
                let wall = AROUND.iter().any(|(q, r)| !is(a + q, b + r));
                let t = c + if dx * dy != 0 { 7 } else { 5 } + if wall { 6 } else { 0 };
                if t < cost[m] { cost[m] = t; next[m] = (d as u8 + 4) & 7; todo.push(Reverse((t, m as u32))); }
            }
        }
        next
    }
    /// from a place, the point some squares on along a way (None: no way from there)
    fn ahead(&self, way: usize, x: f32, y: f32) -> Option<[f32; 2]> {
        let l = self.ways[way].as_ref()?;
        let mut k = self.at(x, y)?;
        if l[k] == NO {
            // (pushed off the plan's open squares: the nearest that leads there)
            let (i, j) = ((k % self.w) as i32, (k / self.w) as i32);
            let end = self.end(way);
            if (end[0] - x).hypot(end[1] - y) < 0.5 { return Some(end); }
            k = AROUND.iter().filter_map(|(a, b)| { let (a, b) = (i + a, j + b); (a >= 0 && b >= 0 && a < self.w as i32 && b < self.h as i32).then(|| a as usize + b as usize * self.w) }).find(|&m| l[m] != NO)?;
        } else {
            for _ in 0..3 { if l[k] == NO { break; } let (a, b) = AROUND[l[k] as usize]; k = (k as i32 + a + b * self.w as i32) as usize; }
        }
        if l[k] == NO { return Some(self.end(way)); }
        Some([self.x0 + ((k % self.w) as f32 + 0.5) * self.cell, self.y0 + ((k / self.w) as f32 + 0.5) * self.cell])
    }
}

struct Train {
    id: i32, doors: [f32; 4], stays: bool, /** the end of its line: everybody gets off */ ends: bool, v: f32, m: [[f32; 16]; 2],
    /// who has each place (a passenger's ped), filled once, the station it stands at (its key; 0 none) and since when
    has: Vec<u32>, filled: bool, at: u32, since: f32,
}
impl Train {
    /// a place in a car (x to its cab, y to its left, z up, the way it looks) into the city's, and back
    fn out(&self, car: usize, q: [f32; 4]) -> [f32; 4] {
        let m = &self.m[car];
        let (x, y, z) = (q[0], q[2], -q[1]);
        [m[0] * x + m[4] * y + m[8] * z + m[12], -(m[2] * x + m[6] * y + m[10] * z + m[14]), m[1] * x + m[5] * y + m[9] * z + m[13], q[3] + (-m[2]).atan2(m[0])]
    }
    fn inside(&self, car: usize, q: [f32; 4]) -> [f32; 4] {
        let m = &self.m[car];
        let d = [q[0] - m[12], q[2] - m[13], -q[1] - m[14]];
        let r = |k: usize| m[k] * d[0] + m[k + 1] * d[1] + m[k + 2] * d[2];
        [r(0), -r(8), r(4), q[3] - (-m[2]).atan2(m[0])]
    }
}

#[derive(Clone, Copy, PartialEq, Debug)]
enum At {
    /// from the street to a gate, in its lane, on to the platform, waiting there, to the train's door
    Come, LaneIn, Cross, Wait, Door,
    /// aboard: to the aisle, along it, before the seat, sitting down, sat, getting up, back to the aisle, along it to the door, out of it
    Board, Aisle, Seat, Sitting, Sat, Rising, ToAisle, ToDoor, Out,
    /// to a gate, in its lane, away
    Back, LaneOut, Away,
}
struct Rider { ped: u32, at: At, plan: u32, lane: u8, door: u8, side: f32, train: u8, seat: u16, spot: [f32; 2], since: f32, from: [f32; 3], to: [f32; 3], sill: f32, slow: f32, seen: [f32; 2], push: bool, pace: f32, off: f32 }

pub struct Board {
    pub most: usize, plans: Vec<Plan>, trains: Vec<Train>, riders: Vec<Rider>, places: Vec<[f32; 6]>, floors: Vec<f32>, told: Vec<f32>,
    /// by ped: the car they are in (1 and up: twice the train's number here, and the car), their place in it at this step and at the last snapshot
    pub ride: Vec<u8>, pub loc: Vec<[f32; 4]>, pub was: Vec<[f32; 4]>, walk: Vec<(u32, f32, f32)>, n: u32,
}
impl Board {
    pub fn new(cap: usize) -> Board { Board { most: 0, plans: vec![], trains: vec![], riders: vec![], places: vec![], floors: vec![], told: vec![], ride: vec![0; cap], loc: vec![[0.0; 4]; cap], was: vec![[0.0; 4]; cap], walk: vec![], n: 0 } }
    pub(crate) fn count(&self) -> usize { self.riders.len() }
    fn floor(&self, x: f32) -> f32 { let t = (x / 0.25).clamp(0.0, self.floors.len() as f32 - 1.0); let k = t as usize; let b = self.floors[(k + 1).min(self.floors.len() - 1)]; self.floors[k] + (b - self.floors[k]) * (t - k as f32) }
    /// the aisle's middle: past the red car's toilet it is over to the left
    fn aisle(car: usize, x: f32) -> f32 { if car == 1 { 0.38 * ((x - 2.3) / 0.6).clamp(0.0, 1.0) * ((7.6 - x) / 0.6).clamp(0.0, 1.0) } else { 0.0 } }
    /// aboard a train that moves: the game's bodies are not made of them there (game.rs), they would trail behind it
    pub(crate) fn moving(&self, i: usize) -> bool { let r = self.ride[i]; r > 0 && self.trains.get((r as usize - 1) / 2).is_none_or(|t| t.v.abs() > 0.3) }
}

#[wasm_bindgen]
impl Sim {
    /// how many passengers there may be (Quality.passengers), and where they sit (accra-train boarding.rs `rider_places`)
    pub fn board_places(&mut self, most: usize, d: &[f32]) {
        let n = d.first().map_or(0, |v| *v as usize);
        if d.len() < 2 + n * 6 { return; }
        self.bd.most = most;
        self.bd.places = d[1..1 + n * 6].chunks_exact(6).map(|q| [q[0], q[1], q[2], q[3], q[4], q[5]]).collect();
        self.bd.floors = d[1 + n * 6..].to_vec();
    }
    /// the stations near, each as `plan` has it (accra-train boarding.rs), one after another. One that is where it was keeps its people
    pub fn board_stations(&mut self, d: &[f32]) {
        let mut next: Vec<Plan> = vec![];
        let mut o = 0;
        while o + 13 < d.len() {
            let q = &d[o..];
            let ns = q[12] as usize;
            let g = 13 + ns * 2;
            let (w, h) = (q[g] as usize, q[g + 1] as usize);
            let end = g + 5 + w * h;
            if q.len() < end { break; }
            o += end;
            let old = self.bd.plans.iter().position(|p| p.key == q[0] as u32 && (p.e - q[1]).abs() + (p.n - q[2]).abs() + (p.u - q[3]).abs() + (p.a - q[4]).abs() < 1e-3 && p.z.len() == w * h);
            if let Some(k) = old { let mut p = self.bd.plans.swap_remove(k); p.busy = q[5]; next.push(p); continue; }
            next.push(Plan { key: q[0] as u32, e: q[1], n: q[2], u: q[3], a: q[4], s: q[4].sin(), c: q[4].cos(), busy: q[5], gate_y: q[6], lanes: core::array::from_fn(|k| q[7 + k]), slides: q[13..g].chunks_exact(2).map(|c| [c[0], c[1]]).collect(),
                w, h, x0: q[g + 2], y0: q[g + 3], cell: q[g + 4], z: q[g + 5..end].to_vec(), ways: (0..WAYS).map(|_| None).collect(), taken: [NONE; 5], told: vec![-9.0; ns + 5], next: self.t, fresh: self.t + 2.0, others: vec![] });
        }
        self.bd.plans = next;
    }
    /// the trains near, TRAIN_F numbers each: told before each step
    pub fn board_trains(&mut self, d: &[f32]) {
        for (k, q) in d.chunks_exact(TRAIN_F).take(TRAINS).enumerate() {
            let id = q[0] as i32;
            let n = self.bd.places.len();
            if self.bd.trains.len() <= k { self.bd.trains.push(Train { id: -1, doors: [0.0; 4], stays: false, ends: false, v: 0.0, m: [[0.0; 16]; 2], has: vec![NONE; n], filled: false, at: 0, since: 0.0 }); }
            if self.bd.trains[k].id != id {
                // (another train here now: whoever is in the one before goes with it)
                for i in 0..self.bd.riders.len() { let r = &self.bd.riders[i]; let p = r.ped as usize; if self.bd.ride[p] as usize == 0 || (self.bd.ride[p] as usize - 1) / 2 != k { continue; } if self.rides_on(i) { self.remove_ped(p); } }
                let t = &mut self.bd.trains[k];
                (t.id, t.filled, t.at) = (id, false, 0);
                t.has = vec![NONE; n];
            }
            let t = &mut self.bd.trains[k];
            t.doors.copy_from_slice(&q[1..5]);
            (t.stays, t.ends) = (q[5] as u32 & 1 != 0, q[5] as u32 & 2 != 0);
            t.v = q[6];
            for c in 0..2 { t.m[c].copy_from_slice(&q[7 + c * 16..23 + c * 16]); }
        }
    }
    /// the sliding doors and gates somebody needs now, three numbers each: the station's key, which door (the gates after the sliding ones, below 0: -1 the first), where they stand (y); read and forgotten
    pub fn board_told(&mut self) -> Vec<f32> { std::mem::take(&mut self.bd.told) }
    pub fn board_asks(&self) -> usize { self.bd.told.len() }
    /// for the checks: each passenger's ped, what they are at, the station or train (below 0), their place in the city, their way, their place in the car
    pub fn board_probe(&self) -> Vec<f32> {
        self.bd.riders.iter().flat_map(|r| { let i = r.ped as usize; let l = self.bd.loc[i]; [i as f32, r.at as u8 as f32, if self.bd.ride[i] > 0 { -(self.bd.ride[i] as f32) } else { r.plan as f32 }, self.p.x[i], self.p.y[i], self.p.z[i], self.p.h[i], l[0], l[1], l[2], l[3], self.p.clip[i] as f32] }).collect()
    }
}

impl Sim {
    fn rides_on(&self, k: usize) -> bool { let r = &self.bd.riders[k]; self.p.alive[r.ped as usize] && self.p.kind[r.ped as usize] == K_BOARD && self.p.spot[r.ped as usize] == k as u32 }

    /// somebody new, dressed; where they are is still to be said
    fn board_new(&mut self, at: At, plan: u32) -> Option<usize> {
        if self.bd.riders.len() >= self.bd.most || self.p.n >= self.cfg.ped_cap { return None; }
        let i = self.p.alloc()?;
        self.bd.n = self.bd.n.wrapping_add(1);
        let seed = hash32(self.bd.n.wrapping_mul(0x9E37_79B1) ^ 0xB0A2_D001 ^ plan);
        self.dress(i, seed, false, D_ADULT);
        let k = self.bd.riders.len();
        let old = self.p.traits[i] & T_OLD != 0;
        let p = &mut self.p;
        p.alive[i] = true;
        p.n += 1;
        p.kind[i] = K_BOARD;
        p.state[i] = S_STAND;
        p.spot[i] = k as u32;
        p.flags[i] = 0;
        p.load[i] = 0;
        p.cnext[i] = NONE;
        p.speed[i] = 0.0;
        p.clip[i] = C_IDLE;
        p.clip_t0[i] = -8.0 * unit(hash32(seed ^ 3));
        p.clip_rate[i] = 1.0;
        self.bd.ride[i] = 0;
        let u = |s: u32| unit(hash32(seed ^ s));
        self.bd.riders.push(Rider { ped: i as u32, at, plan, lane: NO, door: (u(5) > 0.5) as u8, side: 1.0, train: NO, seat: 0, spot: [0.0; 2], since: self.t, from: [0.0; 3], to: [0.0; 3], sill: 0.0, slow: 0.0, seen: [0.0; 2], push: true,
            pace: if old { 0.95 } else { 1.18 + 0.28 * u(6) }, off: 0.6 * (u(7) - 0.5) });
        Some(k)
    }

    fn board_put(&mut self, k: usize, x: f32, y: f32, z: f32, h: f32) {
        let i = self.bd.riders[k].ped as usize;
        (self.p.x[i], self.p.y[i], self.p.z[i], self.p.h[i]) = (x, y, z, h);
        self.placed(i);
        self.ft.anew(i);
    }

    /// put into a car at a place of it: from now on it carries them
    fn board_in(&mut self, k: usize, t: usize, car: usize, q: [f32; 4]) {
        let i = self.bd.riders[k].ped as usize;
        self.bd.riders[k].train = t as u8;
        self.bd.ride[i] = (t * 2 + car + 1) as u8;
        self.bd.loc[i] = q;
        self.bd.was[i] = self.bd.trains[t].inside(car, [self.p.ox[i], self.p.oy[i], self.p.oz[i], self.p.oh[i]]);
    }

    fn stand_clip(&mut self, i: usize) {
        let sd = self.p.seed[i];
        // (aboard no phone before the seat: by the window the hand went through the glass)
        let c = if self.bd.ride[i] > 0 { C_IDLE } else { match (sd >> 11) % 8 { 0..=2 => C_IDLE, 3 | 4 => C_IDLE + 1, 5 => C_IDLE + 2, _ => phone_clip(&self.clip, self.var_f[self.p.variant[i] as usize] != 0, sd) } };
        self.set_clip(i, c, 0.9 + 0.2 * unit(sd ^ 0x77));
    }

    /// Turned and moved towards a place, on foot in a car or a station: where to, in the axes given; how far it was. `x`, `y` and `h` in those axes, `most` the pace
    fn stride(&mut self, i: usize, at: &mut [f32; 3], to: [f32; 2], most: f32, near: f32) -> f32 {
        let (dx, dy) = (to[0] - at[0], to[1] - at[1]);
        let d = dx.hypot(dy);
        let want = if d < near { 0.0 } else { most.min((d - near) * 2.5 + 0.35) };
        let v = self.p.speed[i];
        let v = v + (want - v).clamp(-2.6 * STEP, 1.8 * STEP);
        self.p.speed[i] = if want == 0.0 && v < 0.3 { 0.0 } else { v };
        if d > 1e-4 && self.p.speed[i] > 0.0 {
            let dh = turn(at[2], dx.atan2(-dy));
            at[2] += dh.clamp(-5.0 * STEP, 5.0 * STEP);
            // (round first, then on: nobody walks sideways)
            let go = (self.p.speed[i] * dh.cos().max(0.12) * STEP).min(d);
            at[0] += dx / d * go;
            at[1] += dy / d * go;
        }
        let v = self.p.speed[i];
        if v > 0.12 { self.walk_clip(i, v); } else { self.stand_clip(i); }
        d
    }

    fn turn_to(&mut self, i: usize, h: f32) -> bool { let d = turn(self.p.h[i], h); self.p.h[i] += d.clamp(-3.0 * STEP, 3.0 * STEP); d.abs() < 0.1 }

    /// A step on foot through a station towards `to`, round whoever is in the way; how far it still is
    fn on_foot(&mut self, k: usize, pl: usize, to: [f32; 2], near: f32) -> f32 {
        let r = &self.bd.riders[k];
        let (i, pace, slow) = (r.ped as usize, r.pace, r.slow);
        let p = &self.bd.plans[pl];
        let [x, y] = p.own(self.p.x[i], self.p.y[i]);
        let (dx, dy) = (to[0] - x, to[1] - y);
        let d = dx.hypot(dy);
        let (mut gx, mut gy) = if d > 1e-3 { (dx / d, dy / d) } else { (0.0, 0.0) };
        let mut most = pace;
        // (stuck for a while: straight on, for a second)
        if d > near && self.t > slow && !matches!(r.at, At::LaneIn | At::LaneOut) {
            let mut by = |ox: f32, oy: f32| {
                let (ex, ey) = (x - ox, y - oy);
                let l = ex.hypot(ey);
                if !(0.01..0.8).contains(&l) { return; }
                let ahead = -(ex * dx + ey * dy) / (l * d.max(0.01));
                if ahead < -0.2 { return; }
                let f = (0.8 - l) / 0.8;
                // (out of the way to the right, and slower behind somebody close)
                gx += (ex / l * 0.7 + dy / d * 0.9) * f;
                gy += (ey / l * 0.7 - dx / d * 0.9) * f;
                if l < 0.55 && ahead > 0.6 { most = most.min(0.45); }
            };
            for &(j, ox, oy) in &self.bd.walk { if j != i as u32 { let o = p.own(ox, oy); by(o[0], o[1]); } }
            for o in &p.others { by(o[0], o[1]); }
        }
        let l = gx.hypot(gy);
        let aim = if l > 0.05 { let q = d.min(1.0).max(near + 0.05); [x + gx / l * q, y + gy / l * q] } else { to };
        let aim = if d < 0.6 { to } else { aim };
        let a = p.a;
        let mut at = [x, y, self.p.h[i] - a];
        self.stride(i, &mut at, aim, most, if d < near { 9.0 } else { 0.0 });
        let p = &self.bd.plans[pl];
        // (a gate's lane is no square of the plan, nor is a sill: between them they walk straight)
        let ok = |x: f32, y: f32| p.free(x, y);
        let lane = matches!(self.bd.riders[k].at, At::LaneIn | At::LaneOut) || to[1] < 0.6;
        let (mx, my) = (at[0] - x, at[1] - y);
        let l = mx.hypot(my).max(1e-4);
        // (a little ahead of them: on the very edge of a square they were in it by the last digit, and through a column)
        let (tx, ty) = (mx / l * 0.03, my / l * 0.03);
        let [nx, ny] = if lane || ok(at[0] + tx, at[1] + ty) { [at[0], at[1]] } else if !ok(x, y) {
            // (in where nobody can stand: out to the nearest square where one can)
            let c = p.cell;
            AROUND.iter().map(|(a, b)| [x + *a as f32 * c, y + *b as f32 * c]).find(|q| ok(q[0], q[1])).map_or([at[0], at[1]], |q| [x + (q[0] - x) * 0.2, y + (q[1] - y) * 0.2])
        } else if mx.abs() > 0.012 && ok(at[0] + tx, y) { [at[0], y] } else if my.abs() > 0.012 && ok(x, at[1] + ty) { [x, at[1]] } else {
            let q = if (i & 1 == 0) == (l < 1e-3 || mx.abs() < 0.012) { 0.045 } else { -0.045 };
            if mx.abs() < my.abs() && ok(x + q, y) { [x + q, y] } else if ok(x, y + q) { [x, y + q] } else { [x, y] }
        };
        let z = p.floor(nx, ny).map(|z| z + p.u).unwrap_or(self.p.z[i]);
        let w = p.to(nx, ny);
        (self.p.x[i], self.p.y[i]) = (w[0], w[1]);
        self.p.z[i] += (z - self.p.z[i]).clamp(-1.2 * STEP, 1.2 * STEP);
        self.p.h[i] = at[2] + a;
        // (the doors that slide, for one who is on the way through)
        let t = self.t;
        let p = &mut self.bd.plans[pl];
        if self.p.speed[i] > 0.2 {
            for (q, s) in p.slides.iter().enumerate() { if (s[0] - nx).hypot(s[1] - ny) < 2.3 && t - p.told[q] > 0.5 { p.told[q] = t; self.bd.told.extend([p.key as f32, q as f32, ny]); } }
        }
        // stuck: no nearer in three seconds
        let r = &mut self.bd.riders[k];
        if (r.seen[0] - nx).hypot(r.seen[1] - ny) > 0.35 { r.seen = [nx, ny]; r.since = r.since.max(t - 3.0); r.slow = r.slow.min(t); r.push = true; r.from[2] = t; } else if d > near && t - r.from[2] > 3.0 { r.from[2] = t; r.slow = t + 1.2; }
        d
    }

    /// a step along one of the station's ways; how far its end is
    fn along(&mut self, k: usize, pl: usize, way: usize, made: &mut bool) -> f32 {
        if self.bd.plans[pl].ways[way].is_none() {
            if *made { return 99.0; }
            *made = true;
            let l = self.bd.plans[pl].lead(way);
            self.bd.plans[pl].ways[way] = Some(l);
        }
        let i = self.bd.riders[k].ped as usize;
        let p = &self.bd.plans[pl];
        let [x, y] = p.own(self.p.x[i], self.p.y[i]);
        let end = p.end(way);
        let d = (end[0] - x).hypot(end[1] - y);
        let to = if d < 0.8 { end } else { p.ahead(way, x, y).unwrap_or(end) };
        self.on_foot(k, pl, to, 0.0);
        d
    }

    /// a place on the platform by a doorway, with room round it
    fn wait_spot(&self, pl: usize, door: u8, seed: u32) -> [f32; 2] {
        let p = &self.bd.plans[pl];
        let mut best = ([0.0; 2], -1.0f32);
        for t in 0..10u32 {
            let u = |s: u32| unit(hash32(seed ^ s ^ t * 0x1357));
            let q = [if door == 0 { -DOOR_X } else { DOOR_X } + (u(21) - 0.5) * 9.0, 1.5 + 2.1 * u(22)];
            if !p.free(q[0], q[1]) || !p.free(q[0] + 0.3, q[1]) || !p.free(q[0] - 0.3, q[1]) { continue; }
            let room = self.bd.riders.iter().filter(|r| r.plan == p.key && matches!(r.at, At::Cross | At::Wait)).map(|r| r.spot).chain(p.others.iter().copied()).map(|o| (o[0] - q[0]).hypot(o[1] - q[1])).fold(2.5, f32::min);
            if room > best.1 { best = (q, room); }
            if room > 1.2 { break; }
        }
        best.0
    }

    /// Somebody in a lane: laid the ticket on, the gate opens, through it to `sg` of the line. True when they are through
    fn in_lane(&mut self, k: usize, pl: usize, sg: f32) -> bool {
        let (i, lane) = (self.bd.riders[k].ped as usize, self.bd.riders[k].lane as usize);
        let t = self.t;
        let wait = t - self.bd.riders[k].to[2];
        let p = &mut self.bd.plans[pl];
        let y = p.own(self.p.x[i], self.p.y[i])[1];
        if wait > 0.5 && (y - p.gate_y) * sg < 0.55 {
            let q = p.slides.len() + lane;
            if t - p.told[q] > 0.5 { p.told[q] = t; self.bd.told.extend([p.key as f32, -1.0 - lane as f32, y]); }
        }
        let (gx, gy, a) = (p.lanes[lane], p.gate_y, p.a);
        if wait < 1.0 {
            // (up to the reader, and looking the way they go)
            if wait < 0.4 { self.p.speed[i] = 0.0; }
            self.stand_clip(i);
            self.turn_to(i, a + if sg < 0.0 { 0.0 } else { std::f32::consts::PI });
            return false;
        }
        // (to its middle first, then straight through)
        let x = p.own(self.p.x[i], self.p.y[i])[0];
        let to = if (x - gx).abs() > 0.05 && (y - gy) * sg < 0.0 { [gx, y + sg * 0.3] } else { [gx, gy + sg * (BEFORE + 0.1)] };
        self.on_foot(k, pl, to, 0.0);
        let y = self.bd.plans[pl].own(self.p.x[i], self.p.y[i])[1];
        if (y - gy) * sg > 0.85 { self.bd.plans[pl].taken[lane] = NONE; self.bd.riders[k].lane = NO; return true; }
        false
    }

    /// Before a gate: into its lane if nobody is in it and it is their turn
    fn at_gate(&mut self, k: usize, pl: usize, d: f32, next: At) {
        let (i, lane) = (self.bd.riders[k].ped as u32, self.bd.riders[k].lane as usize);
        let held = self.bd.plans[pl].taken[lane];
        if d < 0.35 && (held == NONE || held == i) {
            self.bd.plans[pl].taken[lane] = i;
            let r = &mut self.bd.riders[k];
            r.at = next;
            r.to[2] = self.t;
        }
    }

    pub(crate) fn step_board(&mut self) {
        if self.bd.most == 0 || (self.bd.plans.is_empty() && self.bd.riders.is_empty() && self.bd.trains.iter().all(|t| t.id < 0)) || self.bd.places.is_empty() { return; }
        // ---- those who are gone (too far, or the game has them for good)
        let mut k = 0;
        while k < self.bd.riders.len() {
            let i = self.bd.riders[k].ped as usize;
            let r = &self.bd.riders[k];
            let gone = !self.rides_on(k);
            let lost = !gone && self.bd.ride[i] == 0 && !self.bd.plans.iter().any(|p| p.key == r.plan) || !gone && self.bd.ride[i] > 0 && self.bd.trains[(self.bd.ride[i] as usize - 1) / 2].id < 0;
            if lost { self.p.spot[i] = k as u32; self.remove_ped(i); }
            if !gone && !lost { k += 1; continue; }
            for t in &mut self.bd.trains { t.has.iter_mut().filter(|w| **w == i as u32).for_each(|w| *w = NONE); }
            for p in &mut self.bd.plans { p.taken.iter_mut().filter(|w| **w == i as u32).for_each(|w| *w = NONE); }
            self.bd.riders.swap_remove(k);
            if let Some(m) = self.bd.riders.get(k) { let j = m.ped as usize; if self.p.alive[j] && self.p.kind[j] == K_BOARD && self.p.spot[j] == self.bd.riders.len() as u32 { self.p.spot[j] = k as u32; } }
        }
        let warm = self.warm > 0.0;
        self.board_come(warm);
        // ---- which station each train stands at, its doors on the platform's side
        for t in 0..self.bd.trains.len() {
            let q = &self.bd.trains[t];
            if q.id < 0 { continue; }
            let open = q.doors.iter().cloned().fold(0.0, f32::max) > 0.02;
            let here = if !open { 0 } else { (0..4).filter(|d| q.doors[*d] > 0.02).find_map(|d| { let w = q.out(d / 2, [DOOR_X, if d % 2 == 0 { HALF } else { -HALF }, 0.0, 0.0]); self.bd.plans.iter().find(|p| { let o = p.own(w[0], w[1]); o[0].abs() < 40.0 && o[1].abs() < 1.2 && (p.u - w[2]).abs() < 2.5 }).map(|p| p.key) }).unwrap_or(0) };
            if here == q.at { continue; }
            let (t0, id, leaves) = (self.t, q.id, if q.ends { 2.0 } else { LEAVES });
            let q = &mut self.bd.trains[t];
            (q.at, q.since) = (here, t0);
            if here == 0 { continue; }
            // some of those aboard get off here (not who got on here: at the end of its line a train shuts its doors and opens them again)
            for r in 0..self.bd.riders.len() {
                let k = &self.bd.riders[r];
                if k.train == t as u8 && k.at == At::Sat && k.plan != here && unit(hash32(self.p.seed[k.ped as usize] ^ here ^ (t0 as u32) ^ id as u32)) < leaves { self.bd.riders[r].at = At::Rising; self.bd.riders[r].to[2] = -1.0; self.bd.riders[r].since = t0 + 1.6 * unit(hash32(self.p.seed[self.bd.riders[r].ped as usize] ^ 0x99)); }
            }
        }
        let mut walk = std::mem::take(&mut self.bd.walk);
        walk.clear();
        walk.extend(self.bd.riders.iter().filter(|r| self.bd.ride[r.ped as usize] == 0).map(|r| (r.ped, self.p.x[r.ped as usize], self.p.y[r.ped as usize])));
        self.bd.walk = walk;
        let mut made = false;
        for k in 0..self.bd.riders.len() {
            let i = self.bd.riders[k].ped as usize;
            if self.p.flags[i] & PF_GAME != 0 { continue; }
            if self.bd.ride[i] > 0 { self.step_aboard(k, i); } else if let Some(pl) = self.bd.plans.iter().position(|p| p.key == self.bd.riders[k].plan) { self.step_station(k, i, pl, &mut made); }
        }
    }

    fn step_station(&mut self, k: usize, i: usize, pl: usize, made: &mut bool) {
        let r = &self.bd.riders[k];
        let (lane, door, seed) = (r.lane as usize, r.door, self.p.seed[i]);
        match r.at {
            At::Come | At::Back => {
                let (first, next, from) = if r.at == At::Come { (TO_STREET_GATE, At::LaneIn, 0) } else { (TO_INNER_GATE, At::LaneOut, 2) };
                if lane > 4 {
                    // (two lanes in and two out, the wide one either way for some; the one fewer are bound for)
                    let n = |l: u8| self.bd.riders.iter().filter(|q| q.plan == r.plan && q.lane == l).count();
                    let (a, b) = (from as u8, from as u8 + 1);
                    let l = if hash32(seed ^ 0x6A7E) % 7 == 0 { 4 } else if n(a) == n(b) { a + (seed >> 9 & 1) as u8 } else if n(a) < n(b) { a } else { b };
                    self.bd.riders[k].lane = l;
                    return;
                }
                // (somebody in the lane: a step behind)
                let held = self.bd.plans[pl].taken[lane];
                let p = &self.bd.plans[pl];
                let o = p.own(self.p.x[i], self.p.y[i]);
                let end = p.end(first + lane);
                let d = (end[0] - o[0]).hypot(end[1] - o[1]);
                if held != NONE && held != i as u32 && d < 1.0 { self.p.speed[i] = 0.0; self.stand_clip(i); return; }
                let d = self.along(k, pl, first + lane, made);
                self.at_gate(k, pl, d, next);
            }
            At::LaneIn => if self.in_lane(k, pl, -1.0) { let s = self.wait_spot(pl, door, seed); let r = &mut self.bd.riders[k]; (r.at, r.spot) = (At::Cross, s); },
            At::LaneOut => if self.in_lane(k, pl, 1.0) { let r = &mut self.bd.riders[k]; r.at = At::Away; },
            At::Cross => {
                let spot = r.spot;
                let o = self.bd.plans[pl].own(self.p.x[i], self.p.y[i]);
                let d = (spot[0] - o[0]).hypot(spot[1] - o[1]);
                if o[1] < 4.6 && d < 7.0 { if self.on_foot(k, pl, spot, 0.12) < 0.2 { self.bd.riders[k].at = At::Wait; self.bd.riders[k].since = self.t; } } else { self.along(k, pl, TO_DOOR_AT + door as usize, made); }
                if o[1] < 4.6 { self.seek_train(k, pl); }
            }
            At::Wait => {
                self.p.speed[i] = 0.0;
                self.stand_clip(i);
                let h = self.bd.plans[pl].a + 1.1 * (unit(hash32(seed ^ 0x3C)) - 0.5);
                self.turn_to(i, h);
                self.seek_train(k, pl);
            }
            At::Door => self.to_door(k, i, pl),
            At::Away => {
                let way = TO_EXIT + (seed >> 13 & 1) as usize;
                let (x, y, z) = (self.p.x[i], self.p.y[i], self.p.z[i]);
                let o = self.bd.plans[pl].own(x, y);
                // (each stops at a place of their own along the pavement)
                let end = self.bd.plans[pl].end(way);
                if (end[0] - o[0]).abs() > 0.8 + 6.0 * unit(hash32(seed ^ 0xE717)) || o[1] < 27.2 { self.along(k, pl, way, made); self.bd.riders[k].since = self.t; } else {
                    self.p.speed[i] = 0.0;
                    self.stand_clip(i);
                    // (nobody has looked away for a while: they go in again, for a train of their own)
                    if self.t - self.bd.riders[k].since > 9.0 + 20.0 * unit(hash32(seed ^ 0x3E)) {
                        let key = self.bd.plans[pl].key;
                        let bound = self.bd.riders.iter().filter(|r| r.plan == key && matches!(r.at, At::Come | At::LaneIn | At::Cross | At::Wait)).count();
                        self.bd.riders[k].since = self.t;
                        if bound < (self.bd.most as f32 * 0.62 * (0.35 + 0.65 * self.bd.plans[pl].busy)).round() as usize { let r = &mut self.bd.riders[k]; (r.at, r.lane, r.door) = (At::Come, NO, (seed >> 7 & 1) as u8); return; }
                    }
                }
                // (gone once nobody sees it, out on the pavement)
                if o[1] > 27.0 && self.unseen(pl, o, z) { self.remove_ped(i); }
            }
            _ => {}
        }
    }

    /// whether nobody could see somebody come or go there (a station's own axes): out of the view, far, or behind the station's building
    fn unseen(&self, pl: usize, o: [f32; 2], z: f32) -> bool {
        let p = &self.bd.plans[pl];
        let c = &self.cam;
        let w = p.to(o[0], o[1]);
        if (w[0] - c.x).hypot(w[1] - c.y) > 90.0 || !c.sees(w[0], w[1], z + 1.0, 1.5) { return true; }
        let e = p.own(c.x, c.y);
        let at = |y: f32| e[0] + (o[0] - e[0]) * (y - e[1]) / (o[1] - e[1]);
        e[1] < 6.0 && c.z < p.u + 3.0 && at(7.0).abs() < 15.5 && at(20.0).abs() < 15.5
    }

    /// one who waits: a train here with its doors open and a place free
    fn seek_train(&mut self, k: usize, pl: usize) {
        let i = self.bd.riders[k].ped as usize;
        // (not all at once)
        if (self.step_no.wrapping_add(i as u32 * 7)) % 12 != 0 { return; }
        let key = self.bd.plans[pl].key;
        let Some(t) = self.bd.trains.iter().position(|t| t.id >= 0 && t.at == key && t.stays) else { return };
        let x = self.bd.plans[pl].own(self.p.x[i], self.p.y[i])[0];
        let mut best = (f32::MAX, 0usize, [0.0f32; 2]);
        for d in 0..4 { if self.bd.trains[t].doors[d] > 0.9 { let w = self.board_door(t, d, HALF + 0.3); let o = self.bd.plans[pl].own(w[0], w[1]); if o[1].abs() < 1.5 && (o[0] - x).abs() < best.0 { best = ((o[0] - x).abs(), d, o); } } }
        if best.0 > 60.0 { return; }
        let car = best.1 / 2;
        let q = &self.bd.trains[t];
        let sd = hash32(self.p.seed[i] ^ 0x5EA7);
        // (a place in the car they get into, one with nobody beside it sooner)
        let mut seat = (f32::MIN, usize::MAX);
        for (n, p) in self.bd.places.iter().enumerate() { if q.has[n] != NONE || p[0] as usize != car { continue; } let v = unit(hash32(sd ^ n as u32)) - if q.has[n ^ 1] != NONE { 0.6 } else { 0.0 } - (p[1] - DOOR_X).abs() * 0.05; if v > seat.0 { seat = (v, n); } }
        if seat.1 == usize::MAX { return; }
        self.bd.trains[t].has[seat.1] = i as u32;
        let r = &mut self.bd.riders[k];
        (r.at, r.train, r.seat, r.door, r.side) = (At::Door, t as u8, seat.1 as u16, best.1 as u8, if best.1 % 2 == 0 { 1.0 } else { -1.0 });
    }

    /// a doorway's middle in the city, `y` m from the car's own middle
    fn board_door(&self, t: usize, d: usize, y: f32) -> [f32; 4] { self.bd.trains[t].out(d / 2, [DOOR_X, if d % 2 == 0 { y } else { -y }, 0.6, 0.0]) }

    /// To the train's door, beside it while others get off, and in. Shut before they are in: they wait for the next
    fn to_door(&mut self, k: usize, i: usize, pl: usize) {
        let r = &self.bd.riders[k];
        let (t, d, off) = (r.train as usize, r.door as usize, r.off);
        let q = &self.bd.trains[t];
        if q.at != r.plan || q.doors[d] < 0.9 || !q.stays {
            let seat = r.seat as usize;
            self.bd.trains[t].has[seat] = NONE;
            let door = (self.bd.plans[pl].own(self.p.x[i], self.p.y[i])[0] > 0.0) as u8;
            let spot = self.wait_spot(pl, door, self.p.seed[i]);
            let r = &mut self.bd.riders[k];
            (r.at, r.train, r.door, r.spot) = (At::Cross, NO, door, spot);
            return;
        }
        let w = self.board_door(t, d, HALF + 0.45);
        let o = self.bd.plans[pl].own(w[0], w[1]);
        let here = self.bd.plans[pl].own(self.p.x[i], self.p.y[i]);
        // those still to get off by this door go first (for twelve seconds); two at a time go in
        let since = self.t - self.bd.trains[t].since;
        let out = since < 1.5 || since < 12.0 && self.bd.riders.iter().any(|q| q.train == t as u8 && matches!(q.at, At::Rising | At::ToAisle | At::ToDoor | At::Out) && self.bd.places[q.seat as usize][0] as usize == d / 2);
        let full = self.bd.riders.iter().enumerate().any(|(j, q)| j != k && q.train == t as u8 && q.door as usize == d && q.at == At::Board && (q.off > 0.0) == (off > 0.0));
        if out || full {
            let sg = if here[0] > o[0] { 1.0 } else { -1.0 };
            // (in the order they came: the nearer ones nearer)
            let n = self.bd.riders.iter().filter(|q| q.train == t as u8 && q.door as usize == d && q.at == At::Door && q.ped != i as u32).filter(|q| { let h = self.bd.plans[pl].own(self.p.x[q.ped as usize], self.p.y[q.ped as usize]); (h[0] > o[0]) == (sg > 0.0) && (h[0] - o[0]).abs() < (here[0] - o[0]).abs() }).count() as f32;
            let to = [o[0] + sg * (1.15 + 0.62 * n), 1.0 + 0.25 * (n % 2.0)];
            if self.on_foot(k, pl, to, 0.15) < 0.25 { let h = self.bd.plans[pl].a; self.turn_to(i, h - sg * 0.5); }
            return;
        }
        let e = [o[0] + off, 0.55];
        let to = if (here[0] - e[0]).abs() > 0.5 && here[1] < 1.0 || (here[0] - e[0]).abs() > 1.6 { [e[0], 1.0] } else { [e[0], o[1].max(0.35)] };
        self.on_foot(k, pl, to, 0.0);
        let here = self.bd.plans[pl].own(self.p.x[i], self.p.y[i]);
        if (here[0] - e[0]).abs() < 0.35 && here[1] < 0.62 {
            let car = d / 2;
            let l = self.bd.trains[t].inside(car, [self.p.x[i], self.p.y[i], self.p.z[i], self.p.h[i]]);
            self.board_in(k, t, car, l);
            let r = &mut self.bd.riders[k];
            (r.at, r.sill) = (At::Board, l[2]);
        }
    }

    /// aboard: the way to the seat, sat, up again and out
    fn step_aboard(&mut self, k: usize, i: usize) {
        let ride = self.bd.ride[i] as usize - 1;
        let (t, car) = (ride / 2, ride % 2);
        let r = &self.bd.riders[k];
        let p = self.bd.places[r.seat as usize];
        let l = self.bd.loc[i];
        let mut at = [l[0], l[1], l[3]];
        let front = [p[1] + p[4] * 0.36, p[2]];
        let pace = r.pace * 0.85;
        let mut z = None;
        match r.at {
            At::Board => { let to = [DOOR_X + r.off * (at[1].abs() / HALF).min(1.0), Board::aisle(car, DOOR_X)]; if self.stride(i, &mut at, to, pace, 0.0) < 0.3 { self.bd.riders[k].at = At::Aisle; } }
            At::Aisle => { let sg = (front[0] - at[0]).signum(); let x = if (front[0] - at[0]).abs() < 0.6 { front[0] } else { at[0] + sg * 0.6 }; if self.stride(i, &mut at, [x, Board::aisle(car, x)], pace, 0.0) < 0.12 && x == front[0] { self.bd.riders[k].at = At::Seat; } }
            At::Seat => {
                let d = self.stride(i, &mut at, front, 0.7, 0.0);
                if d < 0.09 {
                    self.p.speed[i] = 0.0;
                    self.stand_clip(i);
                    let dh = turn(at[2], if p[4] > 0.0 { std::f32::consts::FRAC_PI_2 } else { -std::f32::consts::FRAC_PI_2 });
                    at[2] += dh.clamp(-3.4 * STEP, 3.4 * STEP);
                    if dh.abs() < 0.12 { self.board_sit(k, i, t, car, [front[0], front[1], l[2]]); return; }
                }
            }
            At::Sitting | At::Rising => {
                let up = r.at == At::Rising;
                if up && self.t < r.since { z = Some(l[2]); } else {
                    if up && r.to[2] < 0.0 {
                        let f = self.bd.floor(front[0]);
                        self.bd.riders[k].from = [l[0], l[1], l[2]];
                        self.bd.riders[k].to = [front[0], front[1], f];
                        self.bd.riders[k].since = self.t;
                        self.p.speed[i] = 0.0;
                        self.stand_clip(i);
                    }
                    let r = &mut self.bd.riders[k];
                    let u = ((self.t - r.since) / SITS).clamp(0.0, 1.0);
                    (at[0], at[1]) = (r.from[0] + (r.to[0] - r.from[0]) * u, r.from[1] + (r.to[1] - r.from[1]) * u);
                    z = Some(r.from[2] + (r.to[2] - r.from[2]) * u);
                    if u >= 1.0 { r.at = if up { At::ToAisle } else { At::Sat }; r.since = self.t; }
                }
            }
            At::Sat => z = Some(l[2]),
            At::ToAisle => { let to = [front[0], Board::aisle(car, front[0])]; if self.stride(i, &mut at, to, 0.7, 0.0) < 0.14 { self.bd.trains[t].has[self.bd.riders[k].seat as usize] = NONE; self.bd.riders[k].at = At::ToDoor; } }
            At::ToDoor => {
                // (it left before they were out, as a driver may: back to a seat till the next stop)
                if self.bd.trains[t].at == 0 && self.bd.trains[t].v.abs() > 0.3 {
                    let sd = hash32(self.p.seed[i] ^ self.step_no);
                    let q = &self.bd.trains[t];
                    let free = self.bd.places.iter().enumerate().filter(|(n, p)| q.has[*n] == NONE && p[0] as usize == car).max_by_key(|(n, _)| (q.has[*n ^ 1] == NONE, hash32(sd ^ *n as u32))).map(|(n, _)| n);
                    if let Some(n) = free { self.bd.trains[t].has[n] = i as u32; let r = &mut self.bd.riders[k]; (r.seat, r.at) = (n as u16, At::Aisle); return; }
                }
                let sg = (DOOR_X - at[0]).signum();
                let x = if (DOOR_X - at[0]).abs() < 0.6 { DOOR_X } else { at[0] + sg * 0.6 };
                let q = &self.bd.trains[t];
                let open = (0..2).find(|s| q.doors[car * 2 + s] > 0.9 && q.at != 0);
                // (the door is shut, or somebody stands before them: they wait for it to open)
                let ahead = self.bd.riders.iter().any(|q| q.ped != i as u32 && self.bd.ride[q.ped as usize] == self.bd.ride[i] && matches!(q.at, At::ToDoor | At::Out) && { let o = self.bd.loc[q.ped as usize]; (o[0] - at[0]) * sg > 0.02 && (o[0] - at[0]).abs() < 0.5 });
                let to = [x, Board::aisle(car, x)];
                let near = (DOOR_X - at[0]).abs() < 0.3;
                self.stride(i, &mut at, to, if ahead { 0.0 } else { pace }, 0.05);
                if near { if let Some(s) = open { let r = &mut self.bd.riders[k]; (r.at, r.side, r.door) = (At::Out, if s == 0 { 1.0 } else { -1.0 }, (car * 2 + s) as u8); let w = self.bd.trains[t].at; if let Some(p) = self.bd.plans.iter().find(|p| p.key == w) { self.bd.riders[k].sill = self.bd.trains[t].inside(car, [p.e, p.n, p.u, 0.0])[2]; } } }
            }
            At::Out => {
                let (sd, off) = (r.side, r.off);
                if self.bd.trains[t].doors[r.door as usize] < 0.88 && at[1].abs() < 1.1 { self.bd.riders[k].at = At::ToDoor; } else {
                    self.stride(i, &mut at, [DOOR_X + off, sd * (HALF + 0.75)], pace, 0.0);
                    let here = self.bd.trains[t].at;
                    if at[1].abs() > HALF + 0.42 && here != 0 {
                        let w = self.bd.trains[t].out(car, [at[0], at[1], self.bd.riders[k].sill, at[2]]);
                        (self.p.x[i], self.p.y[i], self.p.z[i], self.p.h[i]) = (w[0], w[1], w[2], w[3]);
                        let o = self.bd.trains[t].out(car, self.bd.was[i]);
                        (self.p.ox[i], self.p.oy[i], self.p.oz[i], self.p.oh[i]) = (o[0], o[1], o[2], o[3]);
                        self.bd.ride[i] = 0;
                        let r = &mut self.bd.riders[k];
                        (r.at, r.plan, r.train, r.lane) = (At::Back, here, NO, NO);
                        self.ft.anew(i);
                        return;
                    }
                }
            }
            _ => {}
        }
        let floor = self.bd.floor(at[0]);
        // (over the sill: from the platform's height to the car's)
        let z = z.unwrap_or_else(|| { let u = ((HALF + 0.35 - at[1].abs()) / 0.45).clamp(0.0, 1.0); self.bd.riders[k].sill * (1.0 - u) + floor * u });
        self.bd.loc[i] = [at[0], at[1], z, at[2]];
        self.board_out(i, t, car);
    }

    /// a rider's place in the city, from their place in the car
    fn board_out(&mut self, i: usize, t: usize, car: usize) {
        let w = self.bd.trains[t].out(car, self.bd.loc[i]);
        (self.p.x[i], self.p.y[i], self.p.z[i], self.p.h[i]) = (w[0], w[1], w[2], w[3]);
    }

    /// onto the seat from `from` (the car's axes): one of the seated motions that fits them and it (sit.rs), gone to as it comes on
    fn board_sit(&mut self, k: usize, i: usize, t: usize, car: usize, from: [f32; 3]) {
        let q = self.bd.places[self.bd.riders[k].seat as usize];
        let h = if q[4] > 0.0 { std::f32::consts::FRAC_PI_2 } else { -std::f32::consts::FRAC_PI_2 };
        let w = self.bd.trains[t].out(car, [q[1], q[2], q[3], h]);
        (self.p.x[i], self.p.y[i], self.p.z[i], self.p.h[i]) = (w[0], w[1], w[2], w[3]);
        let clip = self.sit_down(i, &[q[5], -0.2, 0.0, 0.0], w[2], self.p.seed[i] ^ 0x7A1, false, self.bd.trains[t].has[self.bd.riders[k].seat as usize ^ 1] != NONE);
        let to = self.bd.trains[t].inside(car, [self.p.x[i], self.p.y[i], self.p.z[i], self.p.h[i]]);
        if let Some(c) = clip { let rate = 0.9 + 0.2 * unit(hash32(self.p.seed[i] ^ 4)); self.set_clip(i, c, rate); }
        let r = &mut self.bd.riders[k];
        (r.from, r.to, r.since, r.at) = (from, [to[0], to[1], if clip.is_some() { to[2] } else { from[2] }], self.t, At::Sitting);
        self.bd.loc[i] = [from[0], from[1], from[2], h];
        self.board_out(i, t, car);
    }

    /// who comes: those a station new to the camera has already, more from the street as its hour is, and those a train that comes near has aboard
    fn board_come(&mut self, warm: bool) {
        let most = self.bd.most;
        let r2 = self.cfg.ped_radius.powi(2);
        let near = |c: &crate::Cam, x: f32, y: f32| (x - c.x).powi(2) + (y - c.y).powi(2);
        for t in 0..self.bd.trains.len() {
            let q = &self.bd.trains[t];
            if q.id < 0 || q.filled || near(&self.cam, q.m[0][12], -q.m[0][14]) > r2 * 0.9 { continue; }
            let (id, n) = (q.id as u32, self.bd.places.len());
            self.bd.trains[t].filled = true;
            let busy = self.bd.plans.iter().map(|p| p.busy).fold(0.45, f32::max);
            for m in 0..(most as f32 * 0.55 * (0.4 + 0.6 * busy.min(1.0))).round() as u32 {
                let Some(k) = self.board_new(At::Sat, 0) else { break };
                let i = self.bd.riders[k].ped as usize;
                let h = hash32(id ^ m * 0x61C8_8647 ^ self.step_no);
                // (by themselves sooner than beside somebody)
                let Some(s) = (0..8u32).map(|a| hash32(h ^ a) as usize % n).filter(|&s| self.bd.trains[t].has[s] == NONE).min_by_key(|&s| (self.bd.trains[t].has[s ^ 1] != NONE) as u32 * (h >> 3 & 1)) else { self.remove_ped(i); break };
                self.bd.trains[t].has[s] = i as u32;
                self.bd.riders[k].seat = s as u16;
                let p = self.bd.places[s];
                let w = self.bd.trains[t].out(p[0] as usize, [p[1], p[2], p[3], 0.0]);
                self.board_put(k, w[0], w[1], w[2], w[3]);
                self.board_in(k, t, p[0] as usize, [p[1], p[2], p[3], 0.0]);
                self.board_sit(k, i, t, p[0] as usize, [p[1], p[2], p[3]]);
                // (they sit already)
                let to = self.bd.riders[k].to;
                self.bd.riders[k].at = At::Sat;
                self.p.clipb_t[i] = -10.0;
                self.bd.loc[i] = [to[0], to[1], to[2], self.bd.loc[i][3]];
                self.bd.was[i] = self.bd.loc[i];
                self.board_out(i, t, p[0] as usize);
                self.placed(i);
            }
        }
        for pl in 0..self.bd.plans.len() {
            let p = &self.bd.plans[pl];
            if near(&self.cam, p.e, p.n) > r2 * 0.8 { continue; }
            let (key, fresh) = (p.key, warm || self.t < p.fresh);
            // (who stands and sits there, once a second: walked round)
            if (self.step_no as usize + pl * 7) % 20 == 0 || fresh {
                let mut o = std::mem::take(&mut self.bd.plans[pl].others);
                o.clear();
                let p = &self.bd.plans[pl];
                o.extend((0..self.p.hi).filter(|&i| self.p.alive[i] && self.p.kind[i] == K_STALL).map(|i| p.own(self.p.x[i], self.p.y[i])).filter(|q| q[0].abs() < 34.0 && q[1] > -1.0 && q[1] < 36.0));
                self.bd.plans[pl].others = o;
            }
            let want = (most as f32 * 0.62 * (0.35 + 0.65 * self.bd.plans[pl].busy)).round() as usize;
            let bound = self.bd.riders.iter().filter(|r| r.plan == key && matches!(r.at, At::Come | At::LaneIn | At::Cross | At::Wait)).count();
            if bound >= want { continue; }
            if fresh {
                for _ in bound..want {
                    let Some(k) = self.board_new(At::Wait, key) else { break };
                    let i = self.bd.riders[k].ped as usize;
                    let s = self.wait_spot(pl, self.bd.riders[k].door, self.p.seed[i]);
                    self.bd.riders[k].spot = s;
                    let p = &self.bd.plans[pl];
                    let (w, z, h) = (p.to(s[0], s[1]), p.floor(s[0], s[1]).unwrap_or(0.0) + p.u, p.a);
                    self.board_put(k, w[0], w[1], z, h + 1.1 * (unit(hash32(self.p.seed[i] ^ 0x3C)) - 0.5));
                    self.stand_clip(i);
                    self.p.clipb_t[i] = -10.0;
                }
                continue;
            }
            if self.t < self.bd.plans[pl].next { continue; }
            // one more from the pavement, where nobody sees them come
            let sd = hash32(self.step_no ^ key);
            self.bd.plans[pl].next = self.t + 1.5 + 5.0 * unit(sd);
            let p = &self.bd.plans[pl];
            for x in if sd & 1 == 0 { [-22.0f32, 22.0, -11.0, 13.0] } else { [22.0, -22.0, 13.0, -11.0] } {
                let (w, z) = (p.to(x, 28.4), p.floor(x, 28.4));
                let Some(z) = z.map(|z| z + p.u) else { continue };
                if !self.unseen(pl, [x, 28.4], z) { continue; }
                let h = p.a + if x > 0.0 { -1.57 } else { 1.57 };
                if let Some(k) = self.board_new(At::Come, key) { self.board_put(k, w[0], w[1], z, h); }
                break;
            }
        }
    }
}
