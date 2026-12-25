//! The surf as the page runs it: the waves on their way in, the tables of what the bed does to them, the map of places near
//! the camera, and the surface's height for whoever is on it. surf.wgsl reads the same numbers and does the same sums.
use crate::bed::{smooth, Beach, SHIFT, SHORE_SLOPE};
use crate::js;
use crate::shore::{CELL, N};
use crate::surf::{Making, NH, Swell, Table, HMAX, NS, ROWS, STEPS};

/// beds x (gap, bar)
pub const BLOCKS: usize = 4;
/// the waves handed out
pub const WAVES: usize = 20;
/// the tide moves this far (m) before the tables are made again, one a frame
const TIDE_STEP: f64 = 0.02;
/// a table is made over so many frames
const FRAMES: usize = 5;
/// rows of the map of places made a frame
const MAP_ROWS: usize = 4;
/// seconds one surf goes flat in, and the next one rises, when the camera comes nearer to that one's shore
const CHANGE: f64 = 3.0;
const UNSET: usize = usize::MAX;
const COAST: usize = usize::MAX - 1;
/// from this far off a drawn surf's waves are the sea's (m), and further than this moved in a frame the camera has jumped
const HEARD: f64 = 900.0;
/// the plain sheet's film runs up the sand and back in so many seconds (plainSurf.ts)
const WASH_S: f64 = 8.5;
const JUMP: f64 = 400.0;
/// the surf's waves go over into the sea's own no farther off the shore than this, m
const REACH: f64 = 700.0;

/// a half float
pub fn half(v: f32) -> u16 {
    let b = v.to_bits();
    let (sign, e, m) = (((b >> 16) & 0x8000) as u16, ((b >> 23) & 0xff) as i32 - 112, b & 0x7f_ffff);
    if e >= 31 { return sign | 0x7bff; }
    if e <= 0 { return if e < -10 { sign } else { sign | (((m | 0x80_0000) >> (14 - e)) as u16) }; }
    // (a carry out of the mantissa goes into the exponent, as it should)
    (sign | ((e as u16) << 10) | (m >> 13) as u16) + ((m >> 12) & 1) as u16
}

/// and back
pub fn unhalf(h: u16) -> f32 {
    let (s, e, m) = (if h & 0x8000 != 0 { -1.0f32 } else { 1.0 }, (h >> 10) & 31, (h & 1023) as f32);
    s * if e == 0 { m * 2f32.powi(-24) } else { (1.0 + m / 1024.0) * 2f32.powi(e as i32 - 15) }
}

/// a place's own numbers (Surf::spot), the way in to one distance off the shore by each table (Surf::out)
#[derive(Clone, Copy)]
struct Spot([f64; 4]);
struct Out([([f64; 4], f64); BLOCKS]);
/// the places' numbers from the frames before (Surf::feet), and what they were for
#[derive(Default)]
pub struct Feet { key: Option<(u64, usize, u64)>, spots: Vec<([f64; 2], Spot)> }

pub struct Surf {
    /// how many beaches it was given
    beaches: u64,
    pub on: f64,
    pub swell: Swell,
    pub beach: Beach,
    /// which bed of its own (Beach::own) the second pair of tables is for: the nearest one (`usize::MAX`: none)
    pub near: usize,
    /// whose waves these are (Shore::surf), the nearest shore's (COAST: the coast's own, UNSET: not chosen yet); how much of
    /// them there is while one gives way to another
    pub whose: usize,
    pub ease: f64,
    /// seconds later a metre east and a metre north; the place the waves' ages are for (world x, y north)
    pub slow: [f64; 2],
    pub at: [f64; 2],
    /// the page's local frame (world x, z)
    pub origin: [f64; 2],
    pub tide: f64,
    /// the waves' clock, s
    pub time: f64,
    /// how far off the shore the surf's waves are gone into the sea's own, m, by how many of them are handed out; and the age of the youngest
    /// one there is any need of
    pub reach: f64,
    young: f64,
    /// how far off the shore a wave is broken at all, by its height in deep water (the tables' rows; no higher one less far); the highest share of
    /// the swell on the map, and whether a water look is on it; and those two of the map being made
    breaks: [[f32; NH]; BLOCKS],
    most: [(u8, bool); 2],
    /// whether a drawn bed is anywhere on the map, and on the one being made: with none the surface's programs leave it out (programs.ts own)
    pub own: [bool; 2],
    tables: Vec<Table>,
    made: [f64; BLOCKS],
    /// the one being made, and whose place it takes
    making: Option<(usize, Making)>,
    /// the tables for the GPU, a block after another, and the block sent next (BLOCKS: none)
    pub halves: Vec<u16>,
    pub dirty: usize,
    /// a wave each: seconds since it set out, height, its own number; and in the fourth, one each: seconds later a metre along
    /// x and along z, what is added to that, how much foam, whether there are water looks near, how far out their foam lies, how far out they go (surf.wgsl)
    pub waves: [[f32; 4]; WAVES],
    /// the map's middle (world x, y north), its bytes, the one being made and its next row
    pub mid: [f64; 2],
    pub map: Vec<u8>,
    next: Vec<u8>,
    next_mid: [f64; 2],
    row: usize,
    pub map_dirty: bool,
}

/// a wave comes in as a row of stretches, each some thirty to seventy metres long, highest in its middle and next to nothing between
/// two, and each at an angle of its own (surf.wgsl surfPiece, where it is told). How long one's place is, and what stands between them
const PIECE: f32 = 84.0;
const BETWEEN: f32 = 0.14;
/// the most a wave is late by itself anywhere, s, for waves `EASY` s apart
const BENT: f64 = 2.5;
const EASY: f64 = 6.0;
fn mixed(mut x: u32) -> u32 {
    x ^= x >> 16; x = x.wrapping_mul(0x21f0_aaad); x ^= x >> 15; x = x.wrapping_mul(0x735a_2d97);
    x ^ (x >> 15)
}
/// how many seconds later the wave with the number `id` is at world (x, z) than as a whole (for waves `EASY` s apart), and the share of its
/// height there. In 32 bits, as the shaders have it
fn piece(id: f32, x: f64, z: f64) -> (f64, f64) {
    let step = |a: f32, b: f32, v: f32| { let t = ((v - a) / (b - a)).clamp(0.0, 1.0); t * t * (3.0 - 2.0 * t) };
    let key = id.to_bits();
    let at = ((0.9659 * x - 0.2588 * z) / PIECE as f64) as f32 + (mixed(key) & 4095) as f32 / 4096.0;
    let j = at.floor();
    let f = at - j;
    let h = mixed(key ^ (j as i32 as u32).wrapping_mul(0x9e37_79b1));
    let a = |k: u32| ((h >> (8 * k)) & 255) as f32 / 255.0;
    let wide = 0.2 + 0.21 * a(0);
    let from = wide + 0.06;
    let e = (f - (from + (0.94 - wide - from) * a(1))) / wide;
    let m = e.abs().min(1.0);
    let top = if a(2) < 0.14 { BETWEEN } else { 0.72 + 0.42 * (a(2) - 0.14) / 0.86 };
    let lean = (0.9 + 1.1 * a(3)) * if (id >= 0.5) != (a(3) < 0.16) { -1.0 } else { 1.0 };
    let late = step(0.0, 0.1, f.min(1.0 - f)) * (lean * e.clamp(-1.25, 1.25) - 0.35 * (1.0 - m * m));
    // (next to nothing where it goes over from the one's lateness to the other's: surf.wgsl)
    let ends = 0.25 + 0.75 * step(0.02, 0.13, f.min(1.0 - f));
    (late as f64, ((BETWEEN + (top - BETWEEN) * (1.0 - step(0.3, 1.0, m))) * ends) as f64)
}

fn sech2(x: f64) -> f64 { let c = 1.0 / x.min(16.0).cosh(); c * c }
fn mix(a: f64, b: f64, t: f64) -> f64 { a + (b - a) * t }
/// a wave's shape (surf.wgsl): the seconds its lip takes to come down, how sharp it is by itself (1/m; `pace`: s to the next), how far it has
/// reared up by the seconds since it broke
fn falls(h: f64) -> f64 { 0.58 * h.max(0.06).sqrt() }
fn sharp(h: f64, d: f64, c: f64, pace: f64) -> f64 { let e = d.max(0.15); (0.75 * h / (e * e * e)).sqrt().clamp(4.6 / (c * pace).max(4.0), 1.6) }
fn rears(st: f64) -> f64 { smooth(-2.6, 0.1, st) * (1.0 - smooth(3.0, 5.5, st)) }

impl Surf {
    pub fn new() -> Self {
        Surf { beaches: 0, own: [true; 2], on: 0.0, swell: Swell::default(), beach: Beach::default(), near: usize::MAX, whose: UNSET, ease: 1.0, slow: [0.0; 2], at: [0.0; 2], origin: [0.0; 2], tide: 0.0, time: 1200.0, reach: REACH, young: 0.0, breaks: [[0.0; NH]; BLOCKS], most: [(255, true); 2], tables: (0..BLOCKS).map(|_| Table::new()).collect(),
            made: [f64::NAN; BLOCKS], making: None, halves: vec![0; BLOCKS * ROWS * NS * 4], dirty: BLOCKS, waves: [[0.0; 4]; WAVES], mid: [f64::NAN; 2], map: vec![0; N * N * 4], next: vec![0; N * N * 4], 
            next_mid: [f64::NAN; 2], row: N, map_dirty: false }
    }
    /// everything is made again (the swell or a bed was changed)
    pub fn remake(&mut self) { self.made = [f64::NAN; BLOCKS]; self.making = None; }
    /// the beds and what is drawn on the shore, changed: all of it is made again
    pub fn set_beach(&mut self, b: Beach) {
        self.beach = b;
        self.beaches += 1;
        // (the looks' maps only where a look is drawn)
        let size = N * N * if self.beach.looks.is_empty() { 4 } else { 12 };
        if size != self.map.len() { self.map = vec![0; size]; self.next = vec![0; size]; }
        self.near = usize::MAX;
        self.whose = UNSET;
        self.ease = 1.0;
        self.remake();
        self.next_mid = [f64::NAN; 2];
        // (all the map at once, not a few rows a frame: what was changed is being looked at)
        self.mid = [f64::NAN; 2];
        self.row = N;
    }

    fn make(&mut self, b: usize) { while !self.go(b, usize::MAX) {} }
    /// some steps of table `b`; whether it is in
    fn go(&mut self, b: usize, steps: usize) -> bool {
        let n = ROWS * NS * 4;
        // (no drawn bed about: the second pair is the coast's own again)
        if b >= 2 && self.beach.own.get(self.near).is_none() && !self.made[b - 2].is_nan() {
            self.tables[b] = self.tables[b - 2].clone();
            self.halves.copy_within((b - 2) * n..(b - 1) * n, b * n);
            self.breaks[b] = self.breaks[b - 2];
            self.made[b] = self.made[b - 2];
            self.dirty = b;
            self.far();
            return true;
        }
        if self.making.as_ref().is_none_or(|m| m.0 != b) {
            let bed = if b < 2 { self.beach.bed } else { self.beach.own.get(self.near).map_or(self.beach.bed, |d| d.bed) };
            self.making = Some((b, Making::new(&bed, (b % 2) as f64, self.tide, &self.swell)));
        }
        let (_, m) = self.making.as_mut().unwrap();
        if !m.go(steps) { return false; }
        let (_, m) = self.making.take().unwrap();
        let tide = m.tide();
        self.tables[b] = m.done();
        let out = &mut self.halves[b * n..(b + 1) * n];
        for (h, v) in out.iter_mut().zip(&self.tables[b].t) { *h = half(*v); }
        // (when a wave is there: past 64 s a half float goes in sixteenths of a second, a hand's breadth of the wave's way, and its
        // face was folded into chevrons. What the half leaves out goes beside it, in the fourth; the shaders add the two, 23 Dec 2026)
        for q in out[crate::surf::NH * NS * 4..(crate::surf::NH + 1) * NS * 4].chunks_exact_mut(4).zip(self.tables[b].t[crate::surf::NH * NS * 4..].chunks_exact(4)) { q.0[3] = half(q.1[0] - unhalf(q.0[0])); }
        let mut far = 0.0f32;
        for j in 0..NH {
            for i in (0..NS).rev() {
                if self.tables[b].t[(j * NS + i) * 4 + 1] > 0.001 { far = far.max(crate::surf::at((i + 1).min(NS - 1)) as f32); break; }
            }
            self.breaks[b][j] = far;
        }
        self.made[b] = tide;
        self.dirty = b;
        self.far();
        true
    }
    /// what is late anywhere, s: the shore's own bends, the wave's, and where it comes in at an angle `along` m of shore
    fn margin(&self, along: f64) -> f64 { SHIFT + BENT * self.swell.pace() / EASY + along * js::root(self.slow[0], self.slow[1]) }
    /// how far out the waves handed out reach: all those on their way in from there, and the three gone by before the last whose foam still lies
    fn far(&mut self) {
        let made = |b: &usize| !self.made[*b].is_nan();
        let of = (WAVES - 5) as f64 * self.swell.pace() - 2.0 * self.margin(REACH) - 1.0;
        let reach = (0..BLOCKS).filter(made).map(|b| self.tables[b].place(self.tables[b].ends() - of.max(8.0))).fold(REACH, f64::min).max(40.0);
        let young = (0..BLOCKS).filter(made).map(|b| self.tables[b].way(reach)[0]).fold(f64::INFINITY, f64::min) - self.margin(REACH);
        (self.reach, self.young) = (reach, young);
    }

    /// whose bed and whose waves are the camera's. One surf gives way to the next only as the camera leaves it well behind, and
    /// the sea goes flat between them: their waves are not in step
    fn pick(&mut self, dt: f64, x: f64, y: f64) {
        if !self.beach.own.is_empty() {
            let far = |k: usize| { let o = &self.beach.own[k]; js::root(o.mid[0] - x, o.mid[1] - y) - o.reach };
            // (a drawn bed before the bar that runs through it, as the ground has them: the last of those here)
            let here = (0..self.beach.own.len()).rev().find(|k| self.beach.share(*k, x, y) > 0.5);
            let k = here.unwrap_or_else(|| (0..self.beach.own.len()).min_by(|a, b| far(*a).total_cmp(&far(*b))).unwrap_or(0));
            if k != self.near && (self.near >= self.beach.own.len() || here.is_some() || far(k) < far(self.near) - 60.0) { self.near = k; self.made[2] = f64::NAN; self.made[3] = f64::NAN; self.making = None; self.next_mid = [f64::NAN; 2]; self.row = N; }
        }
        self.whose_waves(dt, x, y);
    }
    fn whose_waves(&mut self, dt: f64, x: f64, y: f64) {
        let shore = &self.beach.shore;
        let (to, d) = match shore.nearest(x, y) { Some((k, d)) if d < HEARD => (k, d), _ => (COAST, HEARD) };
        // (not back and forth between two: the one it has is kept until the other is a good deal nearer)
        let keep = shore.surf.get(self.whose).is_some_and(|q| q.line.dist(x, y) < 1.3 * d);
        // (and not before its tables are in, some frames each: `step`)
        if self.whose == to || keep { if self.ease > 0.0 || self.made.iter().all(|m| !m.is_nan()) { self.ease = (self.ease + dt / CHANGE).min(1.0); } return; }
        let cut = self.whose == UNSET || js::root(x - self.at[0], y - self.at[1]) > JUMP;
        self.ease -= dt / CHANGE;
        if !cut && self.ease > 0.0 { return; }
        self.ease = if cut { 1.0 } else { 0.0 };
        self.take(to, x, y);
        self.remake();
        self.next_mid = [f64::NAN; 2];
        self.row = N;
    }
    /// shore `to`'s waves are these from now on
    fn take(&mut self, to: usize, x: f64, y: f64) {
        self.whose = to;
        let shore = &self.beach.shore;
        // (which way the shore runs there, the sea on its right going along it; the coast as a whole runs east)
        let along = shore.surf.get(to).and_then(|q| q.line.along(x, y)).unwrap_or([1.0, 0.0]);
        self.swell = shore.surf.get(to).map_or(shore.coast, |q| q.swell);
        let slow = self.swell.slow();
        self.slow = [along[0] * slow, along[1] * slow];
    }

    /// this surf as another instance needs it to have the same waves (follow): how much of it there is, its clock, the tide,
    /// where its waves' ages are for, how much of them there is, whose they are and whose bed (-1: the coast's own; -2: not known)
    pub fn state(&self) -> [f64; 8] {
        let whose = match self.whose { COAST => -1.0, UNSET => -2.0, k => k as f64 };
        [self.on, self.time, self.tide, self.at[0], self.at[1], self.ease, whose, if self.near < self.beach.own.len() { self.near as f64 } else { -1.0 }]
    }
    /// the waves another instance has (its `state`), for the heights asked here (the place worker's, for what floats): no map and
    /// nothing for the GPU
    pub fn follow(&mut self, s: &[f64]) {
        let whose = match s[6] { -1.0 => COAST, -2.0 => UNSET, k => k as usize };
        let near = if s[7] < 0.0 { usize::MAX } else { s[7] as usize };
        self.on = s[0]; self.time = s[1]; self.tide = s[2]; self.ease = s[5];
        if whose == UNSET { self.on = 0.0; return; }
        if whose != self.whose {
            self.take(whose, s[3], s[4]);
            self.remake();
        }
        if near != self.near { self.near = near; self.made[2] = f64::NAN; self.made[3] = f64::NAN; self.making = None; }
        for b in 0..BLOCKS { if !((self.made[b] - self.tide).abs() < TIDE_STEP) { self.make(b); } }
        self.ages(s[3], s[4]);
    }

    /// `follow` for one that is asked many times a second (the game's physics): where only the tide has moved the tables are made some steps
    /// a call, as `step` makes them, not all of them in one
    pub fn keep_up(&mut self, s: &[f64]) {
        let whose = match s[6] { -1.0 => COAST, -2.0 => UNSET, k => k as usize };
        let near = if s[7] < 0.0 { usize::MAX } else { s[7] as usize };
        if whose == UNSET || whose != self.whose || near != self.near || self.made.iter().any(|m| m.is_nan()) { return self.follow(s); }
        self.on = s[0]; self.tide = s[2]; self.ease = s[5]; self.at = [s[3], s[4]];
        let behind = |b: &usize| (self.made[*b] - self.tide).abs();
        let b = self.making.as_ref().map(|m| m.0).or_else(|| (0..BLOCKS).filter(|b| behind(b) >= TIDE_STEP).max_by(|a, b| behind(a).total_cmp(&behind(b))));
        if let Some(b) = b { self.go(b, STEPS / FRAMES + 1); }
        self.at_time(s[1]);
    }
    /// the waves as they are at another moment of their clock, all else as it was
    pub fn at_time(&mut self, time: f64) { self.time = time; self.ages(self.at[0], self.at[1]); }

    /// a frame: the clock, the waves, a table if the tide has moved, some of the map. (x, y): the camera, east and north
    pub fn step(&mut self, dt: f64, x: f64, y: f64) {
        self.time += dt;
        self.pick(dt, x, y);
        // (at the start all of them, each sent by `take`; where the one surf has gone flat for the next, one after another)
        if self.ease > 0.0 && self.made.iter().all(|m| m.is_nan()) { for b in 0..BLOCKS { self.make(b); } self.dirty = BLOCKS + 1; }
        else {
            // (what is in the making is finished first, then the one farthest behind the tide: taking the first of them each time, the last two
            // never got their turn while the tide moved. Of two as far, the first: the second pair is made of the coast's own where no bed is drawn)
            let behind = |b: &usize| { let d = (self.made[*b] - self.tide).abs(); if d.is_nan() { f64::INFINITY } else { d } };
            let b = self.making.as_ref().map(|m| m.0).or_else(|| (0..BLOCKS).filter(|b| behind(b) >= TIDE_STEP).min_by(|a, b| behind(b).total_cmp(&behind(a))));
            if let Some(b) = b { self.go(b, STEPS / FRAMES + 1); }
        }
        self.ages(x, y);
        self.map_rows(x, y);
    }
    /// the waves on their way in, as old as they are at (x, y): `slow` a metre away from it, along the shore
    fn ages(&mut self, x: f64, y: f64) {
        self.at = [x, y];
        let now = self.time - x * self.slow[0] - y * self.slow[1];
        let newest = ((now - self.young) / self.swell.pace()).ceil() as i64;
        for (k, w) in self.waves.iter_mut().enumerate() {
            let n = newest - k as i64;
            *w = [(now - self.swell.birth(n)) as f32, self.swell.wave(n) as f32, Swell::id(n), 0.0];
        }
        // (past where the highest of them breaks none has left foam: surf.wgsl surfOf, whose places wander by 42 m and heights by a quarter)
        let high = self.waves.iter().fold(0.0f32, |a, w| a.max(w[1])) as f64 * 1.25 * 1.14 * (self.most[0].0 as f64 / 255.0 * 2.0).max(1.0);
        let row = ((high / HMAX * (NH - 1) as f64).ceil() as usize).min(NH - 1);
        let foam = (0..BLOCKS).filter(|b| !self.made[*b].is_nan()).map(|b| self.breaks[b][row] as f64).fold(0.0, f64::max) + 45.0;
        let (sx, sz) = (self.slow[0], -self.slow[1]);
        for (w, v) in self.waves.iter_mut().zip([sx, sz, (self.origin[0] - x) * sx + (self.origin[1] + y) * sz, self.swell.foam, if self.most[0].1 && !self.beach.looks.is_empty() { 1.0 } else { 0.0 }, foam, self.reach]) { w[3] = v as f32; }
    }
    fn map_rows(&mut self, x: f64, y: f64) {
        // ---- the map: made afresh round the camera once it is 300 m from its middle, a few rows a frame
        let snap = |v: f64| (v / 256.0).round() * 256.0;
        let first = self.mid[0].is_nan();
        if self.row >= N && (self.next_mid[0].is_nan() || (x - self.mid[0]).abs().max((y - self.mid[1]).abs()) > 300.0) {
            self.next_mid = [snap(x), snap(y)];
            self.row = 0;
            self.most[1] = (0, false);
            self.own[1] = false;
        }
        if self.row < N {
            let end = if first { N } else { (self.row + MAP_ROWS).min(N) };
            for j in self.row..end {
                for i in 0..N {
                    let (px, py) = (self.next_mid[0] + (i as f64 + 0.5 - N as f64 / 2.0) * CELL, self.next_mid[1] - (j as f64 + 0.5 - N as f64 / 2.0) * CELL);
                    let o = (j * N + i) * 4;
                    let c = self.beach.cell(px, py, &self.swell, self.near);
                    self.most[1].0 = self.most[1].0.max(c[1]);
                    self.own[1] |= c[3] > 0;
                    self.next[o..o + 4].copy_from_slice(&c);
                    // (the looks' map after it, a half for the colours, a half for the rest)
                    if !self.beach.looks.is_empty() {
                        let l = self.beach.look(px, py);
                        self.most[1].1 |= l[3] > 0;
                        self.next[N * N * 4 + o..N * N * 4 + o + 4].copy_from_slice(&l[..4]);
                        self.next[N * N * 8 + o..N * N * 8 + o + 4].copy_from_slice(&l[4..]);
                    }
                }
            }
            self.row = end;
            if end == N { std::mem::swap(&mut self.map, &mut self.next); self.most[0] = self.most[1]; self.own[0] = self.own[1]; self.mid = self.next_mid; self.map_dirty = true; }
        }
    }

    /// the strips of the surf's own mesh (sheet.rs): the first wave that has one, and how many do. The first is the last still
    /// further off than `out` m everywhere, the last the first that is ashore everywhere
    pub fn strips(&self, out: f64) -> (usize, usize) {
        let more = self.margin(150.0);
        let from = self.tables.iter().map(|t| t.way(out)[0]).fold(f64::INFINITY, f64::min) - more;
        let to = self.tables.iter().map(Table::ends).fold(0.0, f64::max) + more;
        let first = self.waves.iter().rposition(|w| (w[0] as f64) < from).unwrap_or(0);
        let last = self.waves.iter().position(|w| w[0] as f64 > to).unwrap_or(WAVES - 1);
        (first, (last + 1).saturating_sub(first).min(10))
    }

    /// from how far off the shore to how far each of those strips may reach anywhere along them (m): half way to the wave before it and to the one
    /// behind it (surfMesh.wgsl cs_columns). The first not less than the second: there is nothing of it
    pub fn spans(&self, first: usize, count: usize, out: f64, to: &mut Vec<[f64; 2]>) {
        let more = self.margin(150.0);
        let made = || self.tables.iter();
        // (the last wave there is and the first have none beyond them)
        let near = |k: usize| self.waves.get(k).map_or(-40.0, |w| made().map(|t| t.place(w[0] as f64 + more)).fold(f64::INFINITY, f64::min));
        let far = |k: usize| made().map(|t| t.place(self.waves[k][0] as f64 - more)).fold(f64::NEG_INFINITY, f64::max);
        to.clear();
        // (one surf just gone flat for the next, its tables still in the making: anywhere. With none of them there was nothing of any for four
        // frames, and the bed lay bare)
        if self.made.iter().any(|m| m.is_nan()) { to.resize(count, [-2.0, out + 1.5]); return; }
        for k in first..first + count {
            let sea = if k == first { out + 1.0 } else { (0.5 * (far(k) + far(k - 1))).min(out + 1.0) };
            to.push([(0.5 * (near(k) + near(k + 1))).max(-2.0), sea + 0.5]);
        }
    }

    /// how much of the open sea's own short waves is left `s` m off the shore (surf.wgsl surfChop)
    pub fn chop(&self, s: f64) -> f64 { 1.0 + (0.3 + 0.7 * smooth(20.0, 160.0, s) - 1.0) * self.on }

    /// how much of the waves a water look drawn over world (x, y north) takes out (bed.rs look)
    pub fn stilled(&self, x: f64, y: f64) -> f32 { let l = self.beach.look(x, y); (l[6] as f32 / 255.0) * (l[3] as f32 / 255.0) }

    /// the drawn bed the second pair of tables is for, as the terrain draws it: its ten numbers, its cusps' size and spacing and
    /// the way they run (east, north). None: no bed of its own near
    pub fn own_bed(&self) -> Vec<f64> {
        let Some(o) = self.beach.own.get(self.near) else { return Vec::new() };
        let (b, c) = (o.bed, o.cusps);
        vec![b.step, b.face, b.terrace, b.wide, b.trough, b.bar_at, b.bar_top, b.bar_wide, b.past, b.shelf, c.size, c.every.max(4.0), c.dir[0], c.dir[1]]
    }

    /// how old a wave is at a place, less what it is late by there, and how much of its height it has (surf.wgsl surfPiece)
    fn at_place(&self, w: &[f32; 4], x: f64, z: f64) -> (f64, f64) { let p = piece(w[2], x, z); (w[0] as f64 - p.0 * self.swell.pace() / EASY, p.1) }

    /// the tide's own waterline: how far up the beach from the mean one, m
    pub fn up(&self) -> f64 { self.tide / SHORE_SLOPE }

    /// the map of places at world (x, y north) as the plain sheet reads it (plainSurf.ts surfAt): its four bytes, 0 to 1
    fn place(&self, x: f64, y: f64) -> [f64; 4] {
        let none = [1.0, 0.5, 0.5, 0.0];
        if self.mid[0].is_nan() { return none; }
        let wide = N as f64 * CELL;
        let (u, v) = ((x - self.mid[0]) / wide + 0.5, (self.mid[1] - y) / wide + 0.5);
        let e = u.min(v).min(1.0 - u).min(1.0 - v);
        if e <= 0.004 { return none; }
        let k = smooth(0.004, 0.06, e);
        let (fx, fy) = (u * N as f64 - 0.5, v * N as f64 - 0.5);
        let (i, j) = (fx.floor(), fy.floor());
        let (tx, ty) = (fx - i, fy - j);
        let o = (j as usize * N + i as usize) * 4;
        std::array::from_fn(|c| {
            let t = |d: usize| self.map[o + d + c] as f64 / 255.0;
            let (a, b) = (t(0) + (t(4) - t(0)) * tx, t(N * 4) + (t(N * 4 + 4) - t(N * 4)) * tx);
            none[c] + (a + (b - a) * ty - none[c]) * k
        })
    }
    /// the plain sheet's wash at a place on the shore, world (x, y north): how far up the beach from the still waterline its edge
    /// is (m), how fast it goes (m/s, up the beach) and how much foam there is at it. plainSurf.ts surfAt's film
    pub fn wash(&self, x: f64, y: f64) -> [f64; 3] {
        if self.on * self.ease <= 0.0 { return [0.0; 3]; }
        let p = self.place(x, y);
        let (bar, own) = ((p[0] * 2.0 - 1.0).max(0.0), p[3]);
        let way = |t: usize| { let (a, b) = (self.tables[t].ends(), self.tables[t + 1].ends()); a + (b - a) * bar };
        let late = way(if own > 0.5 { 2 } else { 0 }) + (p[2] * 2.0 - 1.0) * SHIFT + (x - self.at[0]) * self.slow[0] + (y - self.at[1]) * self.slow[1];
        // (over before the third one after it is there, however short the swell; of the two whose water may be on the sand, the one farther up)
        let wash = WASH_S.min(self.swell.pace());
        let z = -y;
        let mut film = [0.0; 3];
        for (w, (age, part)) in self.waves.iter().map(|w| (w, self.at_place(w, x, z))).filter(|w| w.1.0 >= late).take(2) {
            let crest = w[1] as f64 * part * p[1] * 2.0 * self.on * self.ease;
            let (t, run) = ((age - late) / wash, 2.2 + 3.4 * crest.max(0.0).sqrt());
            if t < 1.0 && run * 4.0 * t * (1.0 - t) >= film[0] { film = [run * 4.0 * t * (1.0 - t), run * 4.0 * (1.0 - 2.0 * t) / wash, (1.0 - (t - 0.5).max(0.0) * 1.4).max(0.0)]; }
        }
        film
    }

    /// the surf's surface over the still sea at world (x, y north), `s` m off the mean waterline, `calm` how sheltered it is;
    /// and how broken the water is there (0 to 1). surf.wgsl surfHere and surfEta
    pub fn height(&self, x: f64, y: f64, s: f64, calm: f64) -> (f64, f64) { let h = self.height_in(x, y, s, calm); (h.0, h.1) }
    /// the same, and how wide the cells of the mesh are that draws it there (m; 0: as fine as any): what stands on it is faded by that (waves.rs held)
    pub fn height_in(&self, x: f64, y: f64, s: f64, calm: f64) -> (f64, f64, f64) {
        let on = self.share_on(s, calm);
        if on <= 0.001 || s < -crate::surf::IN { return (0.0, 0.0, 0.0); }
        self.height_at(x, y, s, on, &self.spot(x, y), &self.out(s))
    }
    fn share_on(&self, s: f64, calm: f64) -> f64 { self.on * self.ease * (1.0 - calm) * (1.0 - smooth(0.6 * self.reach, self.reach, s)) }
    /// the shore's own numbers at a place: its bar, its share of the swell, how late its waves are, how much of the drawn bed near by it has
    fn spot(&self, x: f64, y: f64) -> Spot {
        Spot([self.beach.shore.bar(x, y).0, self.beach.swell(x, y, &self.swell), self.beach.shore.late(x, y),
            if self.near < self.beach.own.len() { self.beach.share(self.near, x, y) } else { 0.0 }])
    }
    /// what each table says of the way in to `s` m off the shore, and to its end
    fn out(&self, s: f64) -> Out { Out(std::array::from_fn(|t| (self.tables[t].way(s), self.tables[t].ends()))) }
    /// what the places' own numbers hang on: while it is the same, so are they (`feet`)
    fn spots_for(&self) -> (u64, usize, u64) { (self.beaches, self.near, self.swell.height.to_bits()) }

    /// `height` with no calm at places all as far off the shore, their own numbers kept from frame to frame: at those `every` one apart of `at`, and the last
    pub fn feet(&self, kept: &mut Feet, at: impl Fn(usize) -> [f64; 2], n: usize, every: usize, s: f64, to: &mut [f64]) {
        let on = self.share_on(s, 0.0);
        if on <= 0.001 || s < -crate::surf::IN { to[..n].fill(0.0); return; }
        let key = self.spots_for();
        if kept.key != Some(key) { kept.key = Some(key); kept.spots.clear(); kept.spots.resize(n, ([f64::NAN; 2], Spot([0.0; 4]))); }
        let out = self.out(s);
        for j in (0..n - 1).step_by(every).chain([n - 1]) {
            let p = at(j);
            let k = &mut kept.spots[j];
            if k.0 != p { *k = (p, self.spot(p[0], p[1])); }
            to[j] = self.height_at(p[0], p[1], s, on, &k.1, &out).0;
        }
    }

    fn height_at(&self, x: f64, y: f64, s: f64, on: f64, spot: &Spot, out: &Out) -> (f64, f64, f64) {
        let Spot([bar, share, late, own]) = *spot;
        // (the third of a wave's four is its clock; the way's is its speed, never less than 0)
        let between = |k: usize, a: f64, b: f64, f: f64| if k == 2 { crate::surf::stage(a, b, f) } else { a + (b - a) * f };
        let both = |f: &dyn Fn(usize) -> [f64; 4]| -> [f64; 4] {
            let of = |t: usize| { let (a, b) = (f(t), f(t + 1)); std::array::from_fn::<f64, 4, _>(|k| between(k, a[k], b[k], bar)) };
            let a = of(0);
            if own <= 0.01 { return a; }
            let b = of(2);
            std::array::from_fn(|k| between(k, a[k], b[k], own))
        };
        let way = both(&|t| out.0[t].0);
        let (d, c, pace) = (way[1], way[2], self.swell.pace());
        let bent = late * SHIFT + (x - self.at[0]) * self.slow[0] + (y - self.at[1]) * self.slow[1];
        let late = way[0] + bent;
        let z = -y;
        // (guessed by the time between waves, then one to either side: no wave is late by more than that)
        let mut i = (((late - self.waves[0][0] as f64) / pace).floor() as i64).clamp(0, WAVES as i64 - 2) as usize;
        let (mut q, mut p) = (self.at_place(&self.waves[i], x, z), self.at_place(&self.waves[i + 1], x, z));
        if q.0 >= late && i > 0 { i -= 1; p = q; q = self.at_place(&self.waves[i], x, z); }
        else if p.0 < late && i < WAVES - 2 { i += 1; q = p; p = self.at_place(&self.waves[i + 1], x, z); }
        let (mut xp, mut xq) = ((p.0 - late).max(0.0) * c, (late - q.0).max(0.0) * c);
        // (as far as the waves have a mesh of their own, by where the two crests are, as it has them: by the time and the speed here, which is next to
        // nothing at the water's edge, the last metres all stood as near to the crest: surf.wgsl surfOf)
        let by = 1.0 - smooth(90.0, 110.0, s);
        if by > 0.0 {
            let one = |f: &dyn Fn(usize) -> f64| both(&|t| [f(t), 0.0, 0.0, 0.0])[0];
            let to = one(&|t| out.0[t].1) + bent;
            xq = mix(xq, (one(&|t| self.tables[t].comes(to - q.0)) - s).max(0.0), by);
            xp = mix(xp, (s - one(&|t| self.tables[t].comes(to - p.0))).max(0.0), by);
        }
        let of = |w: [f32; 4], part: f64| (w[1] as f64 * part * share * on).min(HMAX);
        let (hp, hq) = (of(self.waves[i + 1], p.1), of(self.waves[i], q.1));
        let a = both(&|t| self.tables[t].wave(hp, s - xp));
        let b = both(&|t| self.tables[t].wave(hq, s + xq));
        let wet = smooth(-0.5, 2.0, s + self.up());
        let (hp, hq) = (a[0] * wet, b[0] * wet);
        // (the one that comes is a heap of broken water once its lip has come down, not before)
        let (gone, comes, fall) = (Table::broken(&a), Table::broken(&b), falls(hq));
        let bp = gone * if a[2] < -1.0 { 1.0 } else { smooth(0.0, 1.2, a[2]) };
        let bq = comes * if b[2] < -1.0 { 1.0 } else { smooth(0.95 * fall, 1.95 * fall, b[2]) };
        let (kp, kb, up) = (sharp(hp, d, c, pace), sharp(hq, d, c, pace), rears(b[2]));
        // ---- its front (surf.wgsl surfFront), and what is not that (surfRest)
        let wide = mix(1.15 / kb, hq.max(0.08) * mix(0.9, 0.52, smooth(0.1, 0.5, b[3])), up);
        // (what makes its foot uneven is left out)
        let toe = hq.max(0.12) * if b[2] < -1.0 { 2.35 } else { mix(1.9, 2.4, smooth(0.0, 3.5, b[2] - fall)) };
        let (t, n) = (xq / wide, xq / hq.max(0.08));
        let e = 1.0 + t * t;
        let swell = 1.0 / (e * e.sqrt()) - 0.13 * up * smooth(0.4, 1.95, n) * (1.0 - smooth(1.95, 6.5, n));
        let v = (xq / toe).min(1.0);
        let k = 1.0 - v * v;
        let front = hq * mix(swell, k.powf(0.8), bq);
        // (its back draws out over some seconds: surf.wgsl S.bp)
        let back = mix(sech2(kp * xp), sech2(kp * 0.5 * xp), gone * if a[2] < -1.0 { 1.0 } else { smooth(0.3, 3.4, a[2]) });
        let len = (xp + xq).max(1.0);
        let f = (xp / (xp + xq).max(0.1)).clamp(0.0, 1.0);
        let low = (mix(hp, hq, f) * (1.0 / (kp * len)).min(0.45)).min(0.3 * d);
        (hp * back + front - low, (bq * (1.0 - smooth(0.8, 1.1, xq / toe))).max(bp * (1.0 - smooth(1.5, 5.5, xp / hp.max(0.12)))), self.row(s, xp, xq, wide, toe, bq))
    }
    /// how far apart the rows of the surf's mesh lie at a place `xp` m behind one crest and `xq` before the next (surfMesh.wgsl sheetPiece `dx`): close on
    /// a wave's front, and up to some metres on its long back. `wide`, `toe`, `heap`: how wide that front is, how far its foot, how much of a heap it is
    fn row(&self, s: f64, xp: f64, xq: f64, wide: f64, toe: f64, heap: f64) -> f64 {
        // (the mesh lies from the wash's ribbon, REST_DEPTH / slope + 3.5 m out, to SHEET_OUT)
        let foot = 0.25 / SHORE_SLOPE - 0.5 - self.up();
        let there = smooth(foot + 3.0, foot + 5.0, s) * (1.0 - smooth(108.0, 111.0, s));
        if there <= 0.0 { return 0.0; }
        let dx = if xp <= xq {
            let half = (0.5 * (xp + xq)).min(111.0 - s + xp).max(0.01);
            half * 1.5 / 19.0 * (xp / half).min(1.0).cbrt()
        } else {
            let half = (xq + s - (s + 0.5 * (xq - xp)).max(foot)).max(0.01);
            let fit = (0.7 * half / (4.0 * wide)).min(1.0) * wide;
            let last = mix(4.0 * fit, toe, heap);
            if xq <= last {
                let u = xq / fit;
                mix(if u < 0.3 { 0.033 * fit } else if u < 0.8 { 0.083 * fit } else { 0.48 * fit * ((u - 0.8) / 3.2).min(1.0).cbrt() }, 0.036 * toe, heap)
            } else {
                let rest = (half - last).max(0.01);
                let w = ((xq - last) / rest).min(1.0).cbrt();
                mix(rest, half, w * w) * 1.5 * w / 18.0
            }
        };
        dx * there
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn halves() {
        for v in [0.0f32, 1.0, -2.5, 0.1, 1000.0, 6.1e-5, 1e-6] { 
            let back = unhalf(half(v));
            assert!((back - v).abs() <= v.abs() * 0.001 + 1e-6, "{v} {back}");
        }
    }
    #[test]
    fn pieces() {
        // no wave runs into the one before it, however each lies; and how they lie: how long the stretches are, their angles to the shore
        // where they break (some 4.4 m/s), how high they stand
        let sw = Swell::default();
        let late = |n: i64, x: f64| sw.birth(n) + piece(Swell::id(n), x, 5300.0).0 * sw.pace() / EASY;
        let (mut near, mut long, mut wide, mut angle) = (f64::MAX, Vec::new(), 0.0, Vec::new());
        for n in 0..300 {
            for k in 0..600 {
                let x = 8000.0 + k as f64 * 2.0;
                near = near.min(late(n + 1, x) - late(n, x));
                let high = piece(Swell::id(n), x, 5300.0).1;
                if high > 0.5 { wide += 2.0; angle.push(((late(n, x + 1.0) - late(n, x - 1.0)) * 0.5 * 4.4).atan().to_degrees()); }
                else if wide > 0.0 { long.push(wide); wide = 0.0; }
            }
        }
        long.sort_by(f64::total_cmp); angle.sort_by(f64::total_cmp);
        let of = |v: &[f64], k: f64| v[((v.len() - 1) as f64 * k) as usize];
        println!("two waves no nearer than {near:.2} s; stretches {:.0}, {:.0}, {:.0} m long (a tenth, half, nine tenths); angles {:.0}, {:.0}, {:.0}, {:.0}, {:.0} degrees (a twentieth, a quarter, half ...)",
            of(&long, 0.1), of(&long, 0.5), of(&long, 0.9), of(&angle, 0.05), of(&angle, 0.25), of(&angle, 0.5), of(&angle, 0.75), of(&angle, 0.95));
        assert!(near > 0.15);
    }
    #[test]
    fn all_periods_reach_the_shore() {
        for period in [5.0, 8.0, 12.0, 15.0, 20.0] {
            let mut s = Surf::new();
            s.on = 1.0;
            s.beach.shore.coast.period = period;
            s.step(0.0, 0.0, 0.0);
            println!("waves {period} s apart: drawn from {:.0} m out, {:.0} to {:.0} s old, the shore is {:.0} s away", s.reach, s.waves[0][0], s.waves[WAVES - 1][0], s.tables[1].ends());
            assert!(s.waves[WAVES - 4][0] as f64 > s.tables[1].ends() + SHIFT && (s.waves[0][0] as f64) < s.tables[1].way(s.reach)[0]);
        }
    }
    /// the strips cover the sea without a gap in every frame in which one drawn surf goes over into another
    #[test]
    fn hands_over() {
        let mut s = Surf::new();
        s.on = 1.0;
        s.step(0.0, 0.0, 0.0);
        s.ease = 0.0;
        s.remake();
        let mut to = Vec::new();
        for _ in 0..60 {
            s.step(1.0 / 60.0, 0.0, 0.0);
            let (first, count) = s.strips(110.0);
            s.spans(first, count, 110.0, &mut to);
            assert!(count > 0 && to.iter().any(|q| q[1] >= 110.0) && to.iter().any(|q| q[0] <= 14.0) && to.iter().all(|q| q[0] < q[1] || q[0] >= 110.0 || q[1] <= 14.0), "{to:?}");
        }
    }
    /// no table is left behind while the sea rises, at any frame rate, nor where one surf has just gone flat for another
    #[test]
    fn keeps_up_with_the_tide() {
        for fps in [120.0, 60.0, 30.0] {
            let mut s = Surf::new();
            s.on = 1.0;
            s.step(0.0, 0.0, 0.0);
            let mut worst = 0.0f64;
            for _ in 0..(5.0 * fps) as usize {
                s.tide += 0.12 / fps;
                s.step(1.0 / fps, 0.0, 0.0);
                worst = s.made.iter().fold(worst, |a, m| a.max((m - s.tide).abs()));
            }
            println!("{fps} frames a second: {worst:.3} m behind at most");
            assert!(worst < 0.12, "{worst}");
        }
    }
    #[test]
    fn rides() {
        // the surface at places off a straight shore, a quarter of a second at a time: no step in it, and waves that stand up
        let mut s = Surf::new();
        s.on = 1.0;
        s.step(0.0, 0.0, 0.0);
        let inside = s.waves[WAVES - 1][0] as f64 > s.tables[1].ends() + SHIFT;
        println!("from the deep end to the shore {:.0} s; the oldest wave is {:.0} s old; they reach {:.0} m out", s.tables[1].ends(), s.waves[WAVES - 1][0], s.reach);
        assert!(inside);
        for off in [6.0, 10.0, 13.0, 22.0, 36.0, 60.0, 150.0, 400.0] {
            let (mut lo, mut hi, mut last, mut jump) = (f64::MAX, f64::MIN, f64::NAN, 0.0f64);
            for _ in 0..2400 {
                s.step(0.05, 0.0, 0.0);
                let h = s.height(9000.0, -5300.0 - off, off, 0.0).0;
                lo = lo.min(h); hi = hi.max(h);
                if !last.is_nan() { jump = jump.max((h - last).abs()); }
                last = h;
            }
            println!("{off:>5} m out: from {lo:.2} to {hi:.2} m, at most {jump:.2} m in a twentieth of a second");
        }
    }
}
