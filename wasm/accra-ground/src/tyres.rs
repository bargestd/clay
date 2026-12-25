//! Tyres on the ground (src/game/tyres.ts; 25 Dec 2026, Kobina: "do this task you suggested ... the older tyre-mark
//! loop"): from what the physics says of each tyre, the marks it leaves, the smoke, dust and mud off it, and the wear in
//! the grass. The rings the page draws from (marks, puffs) and the wear's map live in this memory; the page sends the
//! ranges it is told of. It is here, and not in accra-phys, because each tyre stands on the ground as drawn, which this
//! module holds.
//!
//! A frame is two calls: `feet` finds where each tyre stands and how high the ground is, and lists the tyres on soft
//! ground; the page writes what that ground is (dusty, wet: the painted classes, the rain, the waves, which only it has)
//! and `roll` does the rest. The numbers are the TypeScript's bit for bit (tools/game/tyrecheck.mjs): worked in f64, kept
//! in f32 where it kept them in a Float32Array. Two things are not as it was: the wear's map stays round the player (`wear`),
//! and a track runs on over a change of ground, where it had a gap (`with_gaps`: as it was).
use crate::js::{hyp, jround};
use crate::wear::Wear;
use crate::{GroundTerrain, TerrainRef};
use wasm_bindgen::prelude::*;

/// vehicles at most, wheels each, floats a vehicle's record (src/game/shared.ts VEH_CAP, VEH_REC)
const VEH: usize = 16;
const WHEELS: usize = VEH * 4;
const REC: usize = 32;
/// floats a mark's segment and a puff (src/game/tyres.ts)
const SEG: usize = 10;
const PUFF: usize = 8;
/// a tyre leaves a mark past this skid; and a puff of smoke past that one
const MARK_SKID: f64 = 0.18;
const SMOKE_SKID: f64 = 0.3;
/// a dust trail behind a tyre rolling on dry, dusty soft ground past this speed (m/s), and how many puffs a second at most
const TRAIL_SPEED: f64 = 3.0;
const TRAIL_RATE: f64 = 7.0;
/// mud thrown from a tyre on ground wetter than this (0 .. 1), and how many clots a second at most, a tyre
const MUD_WET: f64 = 0.35;
const MUD_RATE: f64 = 9.0;
/// the wear's map laid again round the player when they have gone this far from its middle, m; metres a texel; m across
const RELAY: f64 = 16.0;
const TEXEL: f64 = 0.25;
const SIZE: f64 = 64.0;

/// a vehicle's record (src/game/shared.ts V)
mod v {
    pub const MODEL: usize = 7;
    pub const FLAGS: usize = 8;
    pub const WHEEL_Y: usize = 12;
    pub const SPEED: usize = 16;
    pub const WHEELS: usize = 20;
    pub const ROLE: usize = 21;
    pub const SLOT: usize = 22;
    pub const TYRES: usize = 25;
}

/// what `roll` and `feet` tell the page (`out_ptr`)
mod o {
    /// segments begun (the ring's place of the first, how many), segments kept; puffs begun, the newest's start (s)
    pub const SEG_AT: usize = 0;
    pub const SEG_NEW: usize = 1;
    pub const SEG_N: usize = 2;
    pub const PUFF_AT: usize = 3;
    pub const PUFF_NEW: usize = 4;
    pub const PUFF_T: usize = 5;
    /// how hard the player's own tyres slide on a road
    pub const LOUD: usize = 6;
    /// where the marks are kept from (three.js x, z)
    pub const OX: usize = 7;
    pub const OZ: usize = 8;
    /// the wear's map: its west and north edges, whether there is any wear, its rows to send (first, last; none: first past last)
    pub const WEAR_X: usize = 9;
    pub const WEAR_Z: usize = 10;
    pub const WEAR_ANY: usize = 11;
    pub const WEAR_R0: usize = 12;
    pub const WEAR_R1: usize = 13;
    pub const N: usize = 14;
}

/// a vehicle model's wheels (vehicles.json): the axles, the tyre's radius, half the track
#[derive(Clone, Copy)]
struct Model { axle_f: f64, axle_r: f64, r: f64, track: f64 }

/// a tyre this frame: its vehicle, its wheel, its place in what is kept; where its foot stands (three.js x, y, z), the
/// ground's height there and what it is
#[derive(Clone, Copy, Default)]
struct Foot { i: usize, w: usize, k: usize, x: f64, y: f64, z: f64, gr: f64, dusty: f64, wet: f64, soft: bool, on: bool }

#[wasm_bindgen]
pub struct Tyres {
    ground: Option<TerrainRef>,
    veh: Vec<f32>,
    models: Vec<Option<Model>>,
    segs: Vec<f32>,
    seg_cap: usize,
    seg_at: usize,
    seg_n: usize,
    puffs: Vec<f32>,
    puff_cap: usize,
    puff_at: usize,
    ox: f64,
    oz: f64,
    last: [f32; WHEELS * 3],
    last_on: [bool; WHEELS],
    last_soft: [bool; WHEELS],
    last_mk: [f32; WHEELS],
    owed: [f32; WHEELS],
    owed_t: [f32; WHEELS],
    owed_m: [f32; WHEELS],
    seed: u32,
    last_t: f64,
    dt: f64,
    feet: Vec<Foot>,
    /// the tyres asked about: x, y (east, north) and the ground's height going out, dusty and wet coming in
    ask: Vec<f64>,
    asked: Vec<usize>,
    /// a gap in a track at each change of ground, as the TypeScript had it (tools/game/tyrecheck.mjs)
    gaps: bool,
    wear: Option<Wear>,
    any: bool,
    cx: f64,
    cz: f64,
    out: [f64; o::N],
}

/// three.js Vector3.applyQuaternion
#[inline]
fn turn(q: [f64; 4], x: f64, y: f64, z: f64) -> (f64, f64, f64) {
    let [qx, qy, qz, qw] = q;
    let tx = 2.0 * (qy * z - qz * y);
    let ty = 2.0 * (qz * x - qx * z);
    let tz = 2.0 * (qx * y - qy * x);
    (x + qw * tx + qy * tz - qz * ty, y + qw * ty + qz * tx - qx * tz, z + qw * tz + qx * ty - qy * tx)
}

#[wasm_bindgen]
impl Tyres {
    /// room for so many marks and puffs (0: none of them), and whether the grass shows the wear
    #[wasm_bindgen(constructor)]
    pub fn new(seg_cap: usize, puff_cap: usize, grass: bool) -> Tyres {
        let mut puffs = vec![0.0; puff_cap * PUFF];
        // (every puff's start "never": the pool is drawn whole)
        for p in puffs.chunks_exact_mut(PUFF) { p[3] = -1e6; }
        let mut out = [0.0; o::N];
        out[o::PUFF_T] = -1e6;
        out[o::WEAR_R0] = 1.0;
        Tyres {
            ground: None, veh: vec![0.0; VEH * REC], models: Vec::new(), segs: vec![0.0; seg_cap * SEG], seg_cap, seg_at: 0, seg_n: 0, puffs, puff_cap, puff_at: 0,
            ox: f64::NAN, oz: f64::NAN, last: [0.0; WHEELS * 3], last_on: [false; WHEELS], last_soft: [false; WHEELS], last_mk: [0.0; WHEELS],
            owed: [0.0; WHEELS], owed_t: [0.0; WHEELS], owed_m: [0.0; WHEELS], seed: 0, last_t: -1.0, dt: 0.0, feet: Vec::with_capacity(WHEELS),
            ask: vec![0.0; WHEELS * 5], asked: Vec::with_capacity(WHEELS), gaps: false, wear: (grass && seg_cap > 0).then(Wear::new), any: false, cx: f64::NAN, cz: f64::NAN, out,
        }
    }

    /// the ground the tyres stand on (none given: its height is asked of the page with the rest, for every tyre)
    pub fn on(&mut self, t: &GroundTerrain) { self.ground = Some(t.inner()); }
    /// tracks broken at each change of ground, as they were: for the proof against the TypeScript alone
    pub fn with_gaps(&mut self) { self.gaps = true; }
    /// the vehicle models: five numbers each (front axle, rear axle, radius, half track, there or not), by their place
    pub fn set_models(&mut self, m: &[f64]) {
        self.models = m.chunks_exact(5).map(|m| (m[4] != 0.0).then_some(Model { axle_f: m[0], axle_r: m[1], r: m[2], track: m[3] })).collect();
    }

    /// where the page writes the vehicles' records, and where the rings, the questions, the wear's map and the answers lie
    pub fn veh_ptr(&self) -> *const f32 { self.veh.as_ptr() }
    pub fn seg_ptr(&self) -> *const f32 { self.segs.as_ptr() }
    pub fn puff_ptr(&self) -> *const f32 { self.puffs.as_ptr() }
    pub fn ask_ptr(&self) -> *const f64 { self.ask.as_ptr() }
    pub fn wear_ptr(&self) -> *const u8 { self.wear.as_ref().map_or(std::ptr::null(), |w| w.data.as_ptr()) }
    pub fn out_ptr(&self) -> *const f64 { self.out.as_ptr() }

    /// Where each tyre of the `n` vehicles written stands (`ox`, `oy`: the snapshot's own origin, `time` its clock), and
    /// the height of the ground there; how many the page is to tell of (`ask`: five numbers each), or -1 for a snapshot
    /// already seen
    pub fn feet(&mut self, n: usize, ox: f64, oy: f64, time: f64) -> i32 {
        self.out[o::SEG_NEW] = 0.0;
        self.out[o::PUFF_NEW] = 0.0;
        self.out[o::LOUD] = 0.0;
        self.feet.clear();
        self.asked.clear();
        if time == self.last_t { return -1; }
        self.dt = if self.last_t >= 0.0 { (time - self.last_t).min(0.1) } else { 0.0 };
        self.last_t = time;
        for i in 0..n.min(VEH) {
            let c: [f32; REC] = self.veh[i * REC..][..REC].try_into().unwrap();
            let f = |k: usize| c[k] as f64;
            let slot = f(v::SLOT) as usize;
            let Some(m) = self.models.get(f(v::MODEL) as usize).copied().flatten() else { continue };
            if slot >= VEH { continue; }
            let wheels = (f(v::WHEELS) as usize).min(4);
            let (px, py, pz) = (f(0) + ox, f(1), f(2) - oy);
            let (moto, bits) = (wheels == 2, f(v::TYRES + 4) as u32);
            let q = [f(3), f(4), f(5), f(6)];
            self.origin(px, pz);
            for w in 0..wheels {
                let front = if moto { w == 0 } else { w < 2 };
                // the tyre's foot: its axle, its side, under its centre
                let side = if moto { 0.0 } else { (if w % 2 == 1 { 1.0 } else { -1.0 }) * m.track };
                let (vx, vy, vz) = turn(q, if front { m.axle_f } else { m.axle_r }, f(v::WHEEL_Y + w) - m.r, side);
                let (soft, on) = (bits >> w & 1 == 1, bits >> (4 + w) & 1 == 1);
                let mut foot = Foot { i, w, k: slot * 4 + w, x: px + vx, y: py + vy, z: pz + vz, soft, on, ..Default::default() };
                let (x, y) = (foot.x, -foot.z);
                // on the drawn surface: the terrain's own height (its mesh is finer than the collision's)
                if let Some(t) = &self.ground { let t = t.borrow(); foot.gr = match &t.bed { Some(b) => t.drawn(Some(&b.borrow()), x, y, false), None => t.drawn(None, x, y, false) }; }
                if self.ground.is_none() || (soft && on) {
                    let a = &mut self.ask[self.asked.len() * 5..][..5];
                    a.copy_from_slice(&[x, y, foot.gr, 0.0, 0.0]);
                    self.asked.push(self.feet.len());
                }
                self.feet.push(foot);
            }
        }
        self.asked.len() as i32
    }

    /// The tyres `feet` found, with what the page told of them: marks, puffs and wear begun at `now` (s on the page's clock)
    pub fn roll(&mut self, now: f64) {
        for (a, &k) in self.ask.chunks_exact(5).zip(&self.asked) {
            let f = &mut self.feet[k];
            f.gr = a[2];
            if f.soft && f.on { f.dusty = a[3]; f.wet = a[4]; }
        }
        let mut loud: f64 = 0.0;
        let (at, pat) = (self.seg_at, self.puff_at);
        for n in 0..self.feet.len() {
            let foot = self.feet[n];
            let Foot { i, w, k, soft, on, dusty, wet, .. } = foot;
            let rec = |j: usize| self.veh[i * REC + j] as f64;
            let (wheels, role, way) = (rec(v::WHEELS), rec(v::ROLE), rec(v::SPEED));
            let (speed, skid, player) = (way.abs(), rec(v::TYRES + w), rec(v::FLAGS) as u32 & 4 != 0);
            let q = [rec(3), rec(4), rec(5), rec(6)];
            let (heavy, moto) = ((4.0..=6.0).contains(&role), wheels == 2.0);
            let width = if moto { 0.12 } else if heavy { 0.3 } else { 0.2 };
            let (x, z) = (foot.x - self.ox, foot.z - self.oz);
            // on a road no lower than the road laid on it (a deck's is where the wheel stands)
            let y = if soft { foot.gr } else { foot.y.max(foot.gr + 0.05) };
            // what the soft ground is: dusty, wet (a track in it 1 .. 2 by how wet, past a damp start)
            let mk = if soft && wet > 0.25 { 1.0 + wet.min(1.0) } else if soft { 1.0 } else { 0.0 };
            let marking = on && (skid > MARK_SKID || (soft && speed > 1.0));
            if player && on && !soft { loud = loud.max(skid); }
            if self.seg_cap > 0 && marking {
                let l = k * 3;
                let turned = self.last_soft[k] != soft;
                if self.last_on[k] && !(turned && self.gaps) {
                    let d = hyp(x - self.last[l] as f64, z - self.last[l + 2] as f64);
                    // (moved, not driven: further than it goes in 0.4 s. A plain 3 m broke a fast car's track at every slow frame)
                    if d > 3.0 + speed * 0.4 {
                        self.keep(l, x, y, z);
                        if turned { self.last_soft[k] = soft; self.last_mk[k] = mk as f32; }
                    } else if d > (speed * 0.03).max(0.3) {
                        let strength = if soft { (0.45 + 0.45 * skid + 0.015 * speed + 0.2 * wet).min(0.95) } else { 0.35 + 0.65 * skid };
                        // (from one ground to the next over a couple of metres: the classes are 10 m cells)
                        // (from a road to soft ground, or back: joined to what was there)
                        if turned { self.last_soft[k] = soft; self.last_mk[k] = mk as f32; }
                        else if soft { self.last_mk[k] = (self.last_mk[k] as f64 + (mk - self.last_mk[k] as f64) * (d / 1.5).min(1.0)) as f32; }
                        let kind = if soft { self.last_mk[k] as f64 } else { mk };
                        self.segment(l, x, y, z, if soft { width * 1.35 } else { width }, kind, strength, now);
                        self.keep(l, x, y, z);
                    }
                } else {
                    self.keep(l, x, y, z);
                    self.last_on[k] = true;
                    self.last_soft[k] = soft;
                    self.last_mk[k] = mk as f32;
                }
            } else { self.last_on[k] = false; }
            if self.puff_cap == 0 { continue; }
            let dt = self.dt;
            let ahead = || turn(q, 1.0, 0.0, 0.0);
            // smoke from a road, dust from soft ground: puffs owed by how hard it slides
            if on && skid > SMOKE_SKID && dt > 0.0 && dusty >= 0.0 {
                self.owed[k] = (self.owed[k] as f64 + dt * (if soft { 14.0 } else { 22.0 }) * (skid - SMOKE_SKID) / (1.0 - SMOKE_SKID) * (if heavy { 1.4 } else { 1.0 })) as f32;
                // (carried on a little the way the car goes)
                let (fx, _, fz) = ahead();
                while self.owed[k] >= 1.0 { self.owed[k] -= 1.0; self.puff(x, y + 0.15, z, fx * way * 0.25, 0.0, fz * way * 0.25, if soft { 1 } else { 0 }, now); }
            } else { self.owed[k] = 0.0; }
            // rolling on soft ground: a trail of dust behind a rear tyre where it is dry and dusty, clots of mud from every
            // tyre where it is wet
            if !(soft && on && dt > 0.0) { self.owed_t[k] = 0.0; self.owed_m[k] = 0.0; continue; }
            let share = (self.puff_cap as f64 / 96.0).min(1.0);
            let (fx, _, fz) = ahead();
            if wet < MUD_WET {
                self.owed_m[k] = 0.0;
                if (if moto { w == 1 } else { w >= 2 }) && dusty > 0.15 && speed > TRAIL_SPEED {
                    self.owed_t[k] = (self.owed_t[k] as f64 + dt * TRAIL_RATE * share * dusty * (1.0 - wet / MUD_WET) * ((speed - TRAIL_SPEED) / 8.0).min(1.0)) as f32;
                    while self.owed_t[k] >= 1.0 { self.owed_t[k] -= 1.0; self.puff(x, y + 0.1, z, fx * way * 0.08, 0.0, fz * way * 0.08, 2, now); }
                } else { self.owed_t[k] = 0.0; }
            } else {
                self.owed_t[k] = 0.0;
                if speed > 2.5 {
                    self.owed_m[k] = (self.owed_m[k] as f64 + dt * MUD_RATE * share * wet.min(1.0) * (speed / 12.0).min(1.0)) as f32;
                    while self.owed_m[k] >= 1.0 { self.owed_m[k] -= 1.0; self.puff(x - fx * 0.3, y + 0.25, z - fz * 0.3, fx * way * 0.35, 1.8, fz * way * 0.35, 3, now); }
                } else { self.owed_m[k] = 0.0; }
            }
        }
        self.out[o::SEG_AT] = at as f64;
        self.out[o::PUFF_AT] = pat as f64;
        self.out[o::SEG_N] = self.seg_n as f64;
        self.out[o::LOUD] = loud;
        self.out[o::OX] = self.ox;
        self.out[o::OZ] = self.oz;
    }

    /// The grass's wear, once a frame with where the player is (three.js x, z) and the page's clock: laid again round them,
    /// from the worn segments still kept, when they have gone RELAY m from its middle; which rows to send is in the answers.
    /// (Round them, always: the TypeScript laid it round the oldest worn segment when that was further off than RELAY, so
    /// the grass by the player lost its wear and the map was laid again every frame)
    pub fn wear(&mut self, x: f64, z: f64, now: f64) {
        self.out[o::WEAR_R0] = 1.0;
        self.out[o::WEAR_R1] = 0.0;
        let Some(mut wear) = self.wear.take() else { return };
        if self.any && ((x - self.cx).abs() > RELAY || (z - self.cz).abs() > RELAY) {
            wear.clear();
            self.centre(x, z);
            self.any = false;
            let r = (self.cx - SIZE / 2.0, self.cz - SIZE / 2.0);
            for a in self.segs[..self.seg_n * SEG].chunks_exact(SEG) {
                if a[7] < 0.5 { continue; }
                let f = |k: usize| a[k] as f64;
                let left = 1.0 - (now - f(9)) / 240.0;
                if left > 0.0 { self.any = true; wear.add(r.0, r.1, f(0) + self.ox, f(2) + self.oz, f(4) + self.ox, f(6) + self.oz, f(3), f(8) * left); }
            }
        }
        if wear.row1 >= wear.row0 && self.cx == self.cx {
            self.out[o::WEAR_R0] = wear.row0 as f64;
            self.out[o::WEAR_R1] = wear.row1 as f64;
            wear.sent();
        }
        self.out[o::WEAR_X] = self.cx - SIZE / 2.0;
        self.out[o::WEAR_Z] = self.cz - SIZE / 2.0;
        self.out[o::WEAR_ANY] = if self.any { 1.0 } else { 0.0 };
        self.wear = Some(wear);
    }
}

impl Tyres {
    fn centre(&mut self, x: f64, z: f64) {
        self.cx = jround(x / TEXEL) * TEXEL;
        self.cz = jround(z / TEXEL) * TEXEL;
    }

    #[inline]
    fn keep(&mut self, l: usize, x: f64, y: f64, z: f64) {
        self.last[l] = x as f32;
        self.last[l + 1] = y as f32;
        self.last[l + 2] = z as f32;
    }

    /// where the marks and puffs are kept from: a new one when a vehicle is 2 km from it (the old marks go)
    fn origin(&mut self, x: f64, z: f64) {
        // (NaN at first: compared, it is never near)
        if (x - self.ox).abs() < 2000.0 && (z - self.oz).abs() < 2000.0 { return; }
        self.ox = jround(x / 256.0) * 256.0;
        self.oz = jround(z / 256.0) * 256.0;
        self.seg_n = 0;
        self.seg_at = 0;
        self.last_on = [false; WHEELS];
        if let Some(w) = &mut self.wear { if self.cx == self.cx { w.clear(); } }
        self.any = false;
    }

    /// a segment of mark from the wheel's last point to (x, y, z), and the wear under it
    #[allow(clippy::too_many_arguments)]
    fn segment(&mut self, l: usize, x: f64, y: f64, z: f64, width: f64, kind: f64, strength: f64, t: f64) {
        let (ax, ay, az) = (self.last[l], self.last[l + 1], self.last[l + 2]);
        self.segs[self.seg_at * SEG..][..SEG].copy_from_slice(&[ax, ay, az, width as f32, x as f32, y as f32, z as f32, kind as f32, strength as f32, t as f32]);
        self.seg_at = (self.seg_at + 1) % self.seg_cap;
        self.seg_n = (self.seg_n + 1).min(self.seg_cap);
        self.out[o::SEG_NEW] += 1.0;
        if kind <= 0.5 || self.wear.is_none() { return; }
        let (ax, az) = (ax as f64 + self.ox, az as f64 + self.oz);
        // (the first since there was any: the map laid round it)
        if !self.any {
            if self.cx != self.cx || (ax - self.cx).abs() > RELAY || (az - self.cz).abs() > RELAY { self.centre(ax, az); }
            self.any = true;
        }
        let (x0, z0) = (self.cx - SIZE / 2.0, self.cz - SIZE / 2.0);
        self.wear.as_mut().unwrap().add(x0, z0, ax, az, x + self.ox, z + self.oz, width, strength);
    }

    /// a puff (kind: 0 smoke, 1 a slide's dust, 2 a trail's dust, 3 mud)
    #[allow(clippy::too_many_arguments)]
    fn puff(&mut self, x: f64, y: f64, z: f64, vx: f64, vy: f64, vz: f64, kind: u32, t: f64) {
        self.seed = self.seed.wrapping_mul(1664525).wrapping_add(1013904223);
        let h = self.seed as f64 / 4294967296.0;
        let up = vy + 0.2 + if kind == 3 { ((h * 3.17) % 1.0) * 1.6 } else { 0.0 };
        self.puffs[self.puff_at * PUFF..][..PUFF].copy_from_slice(&[x as f32, y as f32, z as f32, t as f32,
            (vx + (h - 0.5) * 1.2) as f32, up as f32, (vz + (((h * 7.31) % 1.0) - 0.5) * 1.2) as f32, (kind as f64 + h * 0.5) as f32]);
        self.puff_at = (self.puff_at + 1) % self.puff_cap;
        self.out[o::PUFF_NEW] += 1.0;
        self.out[o::PUFF_T] = t as f32 as f64;
    }
}
