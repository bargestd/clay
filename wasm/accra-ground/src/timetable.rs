//! The trains' timetable (Kobina, 30 Oct 2026: Pesa's Link, unit 002, Tema Harbour to Afienya; a second unit on the old line from
//! Accra Central to Tema). Where a train is follows from the clock alone: it shuttles end to end, standing at each station.
//! src/rail/trains.ts draws the trains where this puts them; the street simulation and the flagmen shut each level crossing before
//! them from the same clock (README D5: the road is stopped 45 to 60 s before a train and opened once it is clear). The port of
//! src/rail/timetable.ts (29 Dec 2026), bit for bit: tools/rail/timecheck.mjs. It lies here, beside the crossings it shuts, because
//! the page and the simulation's worker both hold this module.
//!
//! Cost: a binary search of a train's few dozen legs and a few multiplications; `step`, every quarter second, two or three of those
//! a crossing (90), nothing allocated.
use wasm_bindgen::prelude::*;

/// along the train from its joint: the noses; s at a station, at either end before going back; m/s2, starting and stopping
const NOSE: f64 = 21.87; const DWELL: f64 = 40.0; const TURN: f64 = 150.0; const ACCEL: f64 = 0.7;
/// how near a train is (s) when even the bold stop for it: the okadas that slip past the flag do it before this (02-level-crossings.md 3: Sakumono 2012, Avenor 2025)
const NEAR: f64 = 15.0;

struct Leg { t0: f64, t1: f64, s0: f64, s1: f64, run: bool }
struct Shuttle { legs: Vec<Leg>, period: f64, offset: f64, vmax: f64 }
impl Shuttle {
    /// out and back between the stops, running and standing
    fn new(stops: &mut Vec<f64>, vmax: f64) -> Shuttle {
        let (mut legs, mut t) = (vec![], 0.0);
        for _ in 0..2 {
            for (k, &s) in stops.iter().enumerate() {
                let dwell = if k == 0 { TURN } else { DWELL }; legs.push(Leg { t0: t, t1: t + dwell, s0: s, s1: s, run: false }); t += dwell;
                let Some(&next) = stops.get(k + 1) else { break }; let d = (next - s).abs();
                // accelerate, run at vmax, brake (or a triangle where the stations are close)
                let long = if d >= (vmax * vmax) / ACCEL { d / vmax + vmax / ACCEL } else { 2.0 * (d / ACCEL).sqrt() };
                legs.push(Leg { t0: t, t1: t + long, s0: s, s1: next, run: true }); t += long;
            }
            stops.reverse();
        }
        Shuttle { legs, period: t, offset: 0.0, vmax }
    }
    /// the leg it is in at `t` on the trains' clock, and the time into its period
    fn leg(&self, t: f64) -> (usize, f64) { let tt = (((t + self.offset) % self.period) + self.period) % self.period; (self.legs.partition_point(|l| l.t0 <= tt).max(1) - 1, tt) }
    /// the joint's place along its route (m)
    fn place(&self, t: f64) -> f64 {
        let (k, tt) = self.leg(t); let l = &self.legs[k]; if !l.run { return l.s0; }
        let (dt, d, sg, long) = (tt - l.t0, (l.s1 - l.s0).abs(), (l.s1 - l.s0).signum(), l.t1 - l.t0); let v = self.vmax.min((d * ACCEL).sqrt()); let ta = v / ACCEL;
        let x = if dt < ta { 0.5 * ACCEL * dt * dt } else if dt > long - ta { let r = long - dt; d - 0.5 * ACCEL * r * r } else { 0.5 * ACCEL * ta * ta + v * (dt - ta) };
        l.s0 + sg * d.min(x.max(0.0))
    }
}
struct Site { route: usize, rs: f64, half: f64, warn: f64 }

#[wasm_bindgen]
pub struct Timetable { trains: Vec<Shuttle>, at: Vec<[f64; 2]>, sites: Vec<Option<Site>>, shut: Vec<u8>, held: Option<(usize, f64, f64)> }
#[wasm_bindgen]
impl Timetable {
    /// the routes' trains (routes.json's order, then the lines' drawn in the editor; each its gauge, samples, its speed in m/s, how many stations, and their places in m; `step` m a sample). No speed
    /// (0): 002 at the line's, 100 km/h, the second on the old line held to 50; the joint is kept a train's half-length from the ends
    #[wasm_bindgen(constructor)]
    pub fn new(step: f64, rows: &[f64]) -> Timetable {
        let (mut trains, mut o) = (vec![], 0);
        while o < rows.len() {
            let (g, n, top, m) = (rows[o], rows[o + 1], rows[o + 2], rows[o + 3] as usize); let (half, long) = (NOSE + 2.0, (n - 1.0) * step); let all: Vec<f64> = rows[o + 4..o + 4 + m].iter().map(|s| (long - half).min(half.max(*s))).collect(); o += 4 + m;
            let mut stops: Vec<f64> = all.iter().enumerate().filter(|&(i, s)| i == 0 || s - all[i - 1] > 60.0).map(|(_, s)| *s).collect(); let new = g == 1435.0;
            let mut s = Shuttle::new(&mut stops, if top > 0.0 { top } else if new { 27.8 } else { 13.9 }); if !new { s.offset = s.period * 0.35; } trains.push(s);
        }
        Timetable { at: vec![[0.0; 2]; trains.len()], trains, sites: vec![], shut: vec![], held: None }
    }
    pub fn count(&self) -> usize { self.trains.len() }
    /// where train `i`'s joint is along its route at `t` (s on the scene's clock)
    pub fn place(&self, i: usize, t: f64) -> f64 { match self.held { Some((k, s, _)) if k == i => s, _ => self.trains[i].place(t) } }
    /// train `i` is driven by the player: where it is and how fast (m/s, up its route), in place of its timetable; none (-1): all as timed
    pub fn hold(&mut self, i: i32, s: f64, v: f64) { self.held = (i >= 0).then_some((i as usize, s, v)); }
    fn soon(&self, i: usize, t: f64, on: f64) -> f64 { match self.held { Some((k, s, v)) if k == i => s + v * on, _ => self.trains[i].place(t + on) } }
    /// how far open its doors are at `t` (0 to 1): from 2 s after it stops, shut 3 s before it goes, two seconds each way. Running: 0
    pub fn doors(&self, i: usize, t: f64) -> f64 { let s = &self.trains[i]; let (k, tt) = s.leg(t); let l = &s.legs[k]; if l.run { return 0.0; } ((tt - l.t0 - 2.0).min(l.t1 - 3.0 - tt) * 0.5).clamp(0.0, 1.0) }
    /// when it next stands at each of its stops (s on the scene's clock, the nearest such time not yet over), in its stops' order; and how long a stop is at the least
    pub fn stops(&self, i: usize) -> Vec<f64> { let s = &self.trains[i]; let mut v: Vec<f64> = s.legs.iter().filter(|l| !l.run).map(|l| l.s0).collect(); v.sort_by(|a, b| a.total_cmp(b)); v.dedup(); v }
    /// the next `n` calls at the stop nearest to `at` m: for each when it arrives, when it leaves, and which way it goes on (1 up its route, -1 down it)
    pub fn calls(&self, i: usize, at: f64, t: f64, n: usize) -> Vec<f64> {
        let s = &self.trains[i]; let near = self.stops(i).into_iter().min_by(|a, b| (a - at).abs().total_cmp(&(b - at).abs())).unwrap_or(0.0); let (k0, tt) = s.leg(t); let base = t - tt; let mut o = vec![];
        for j in 0..s.legs.len() * (n + 1) { if o.len() >= 3 * n { break; } let k = k0 + j; let l = &s.legs[k % s.legs.len()]; if l.run || l.s0 != near { continue; } let add = base + (k / s.legs.len()) as f64 * s.period; let next = &s.legs[(k + 1) % s.legs.len()];
            o.extend([add + l.t0, add + l.t1, (next.s1 - next.s0).signum()]); }
        o
    }
    /// the way it goes then (1 up its route, -1 down it); standing, the way it will leave
    pub fn way(&self, i: usize, t: f64) -> f64 { let s = &self.trains[i]; let (k, _) = s.leg(t); let l = &s.legs[k]; let d = if l.run { l.s1 - l.s0 } else { s.legs[(k + 1) % s.legs.len()].s1 - s.place(t) }; if d < 0.0 { -1.0 } else { 1.0 } }
    /// the crossings to shut: each its route (-1: no train runs), the road's middle along it (m), half the road's extent along the track, how long before a train it is shut (s)
    pub fn watch(&mut self, route: &[i16], rs: &[f64], half: &[f32], warn: &[f32]) {
        self.sites = (0..route.len()).map(|i| (route[i] >= 0 && (route[i] as usize) < self.trains.len()).then(|| Site { route: route[i] as usize, rs: rs[i], half: half[i] as f64, warn: warn[i] as f64 })).collect(); self.shut = vec![0; route.len()];
    }
    /// The crossings' flags at `t` (1: a train is coming within the crossing's warning, is on it or has not cleared it; 2: and is within NEAR seconds of it, or on it); true if any changed. It is on the
    /// road from its nose at `rs - half` until its tail is past `rs + half`, 2 m more each way (a point at `rs` alone opened a wide road, Beach Road's 28 m, with the train's tail on half of it).
    /// Its sweep from now to `warn` seconds on is taken: it never turns round inside one (it stands at an end for TURN s)
    pub fn step(&mut self, t: f64) -> bool {
        // (where each train is and is about to be, once for all its crossings)
        let mut changed = false; for i in 0..self.trains.len() { self.at[i] = [self.place(i, t), self.soon(i, t, NEAR)]; } let ends: Vec<f64> = self.sites.iter().map(|c| c.as_ref().map_or(0.0, |c| self.soon(c.route, t, c.warn))).collect();
        for ((c, end), shut) in self.sites.iter().zip(ends).zip(&mut self.shut) {
            let v = c.as_ref().map_or(0, |c| { let e = NOSE + 2.0 + c.half; let [a, soon] = self.at[c.route]; let by = |b: f64| c.rs >= a.min(b) - e && c.rs <= a.max(b) + e; if !by(end) { 0 } else if by(soon) { 2 } else { 1 } });
            if *shut != v { *shut = v; changed = true; }
        }
        changed
    }
    pub fn flags(&self) -> Vec<u8> { self.shut.clone() }
}
