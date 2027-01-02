//! Fire and smoke (src/game/blaze.ts; docs/game/vehicle-life.md, docs/research/vehicle-fire): what comes off a vehicle that steams, smokes or burns, what an
//! explosion throws, and the marks it leaves. Everything that lives is kept here, in pools of a fixed size; the page only draws what it finds in this memory.
//!
//! What is seen of fire and smoke are puffs: pictures of a moment of a real (worked out) burst, puff or flame, read from the books the page has
//! (tools/fire/bake), each lit from six sides. A puff is moved by its own lift, the air's drag and the wind, grows as its book says, and is darkened by the
//! others between it and the sun and between it and the sky, so a column has a lit side and a dark one. Flames standing on something are not kept: they
//! are made again every frame from the fires.
//!
//! A frame is one call (`step`), then the page sends the lists: puffs from back to front (`PUFF` floats), sparks and embers (`SPARK`), broken pieces
//! (a matrix and what it is), the lights (the light system's own record), and the marks on the ground when one was laid. Three's axes: x east, y up, z south.
use crate::{GroundTerrain, TerrainRef};
use wasm_bindgen::prelude::*;

type V3 = [f32; 3];
const VEH: usize = 16;
/// numbers a vehicle the page writes: its matrix (16), its box (6), its health record (24)
const CAR: usize = 46;
/// numbers a puff drawn: place and half height; turn and half width; frame, opacity, heat, wear; sun, sky, fire on it, colour; where the fire is, book
const PUFF: usize = 20;
/// numbers a spark drawn: place, width; its way (the streak), heat
const SPARK: usize = 8;
/// numbers a broken piece drawn: its matrix
const BIT: usize = 16;
/// numbers a mark: middle and reach; seed, strength, kind (0 ground, 1 wall), born; a wall's way out, or how the ground leans (up a metre, east and south)
const MARK: usize = 12;
/// a mark laid over the ground as a cloth, where the page has no picture of the depth: points a side, numbers a point (place, across, along, seed + strength)
const CLOTH: usize = 17;
const POINT: usize = 6;
/// the light system's record (wasm/accra-lights REC), and how many at most
const LIGHT: usize = 20;
const LIGHTS: usize = 12;
/// where a ball of fire has no red left in it, and where its book stops
const EMBER: f32 = 33.0; const HOLD: usize = 44;
const FRAMES: usize = 64;
/// the books
const BALL: u8 = 0;
const SMOKE: u8 = 1;
const FLAME: u8 = 2;
/// a soft round glow: a flash
const GLOW: u8 = 3;
/// drops of burning petrol in the air at once, and explosions still going on
const DROPS: usize = 48;
const BLASTS: usize = 6;
const POOLS: usize = 24;

/// what `step` tells the page
mod o {
    pub const PUFFS: usize = 0;
    pub const SPARKS: usize = 1;
    pub const BITS: usize = 2;
    pub const LIGHTS: usize = 3;
    /// marks there are, and how many times one was laid
    pub const MARKS: usize = 4;
    pub const LAID: usize = 5;
    /// where everything is kept from (three.js x, z)
    pub const OX: usize = 6;
    pub const OZ: usize = 7;
    /// the part of the screen puffs are in (-1 .. 1: left, bottom, right, top)
    pub const X0: usize = 8;
    pub const Y0: usize = 9;
    pub const X1: usize = 10;
    pub const Y1: usize = 11;
    /// anything alive at all
    pub const ANY: usize = 12;
    /// the newest shock: its middle, its age (s), how strong
    pub const SHOCK: usize = 13;
    pub const SHOCK_T: usize = 16;
    pub const SHOCK_S: usize = 17;
    /// pieces moving (their matrices are to be sent)
    pub const BITS_MOVED: usize = 18;
    /// puffs asked about: how much lamplight falls there (`ask_ptr`: x, y, z each)
    pub const ASKS: usize = 19;
    pub const N: usize = 20;
}
const ASKS: usize = 2;

/// the health record (src/game/shared.ts HL)
mod hl { pub const ENGINE: usize = 1; pub const FIRE: usize = 4; pub const BURNT: usize = 5; pub const SMOKE: usize = 6; pub const OFF: usize = 9; pub const FUMES: usize = 16; pub const GRIND: usize = 22; }

struct Rng(u32);
impl Rng {
    #[inline] fn f(&mut self) -> f32 { self.0 ^= self.0 << 13; self.0 ^= self.0 >> 17; self.0 ^= self.0 << 5; (self.0 >> 8) as f32 / 16777216.0 }
    /// -1 .. 1
    #[inline] fn s(&mut self) -> f32 { self.f() * 2.0 - 1.0 }
    #[inline] fn r(&mut self, a: f32, b: f32) -> f32 { a + (b - a) * self.f() }
    /// a way, anywhere; `low`..1 is how high it may point
    fn way(&mut self, low: f32) -> V3 { let y = self.r(low, 1.0); let a = self.f() * std::f32::consts::TAU; let q = (1.0 - y * y).max(0.0).sqrt(); [a.cos() * q, y, a.sin() * q] }
}
#[inline] fn smooth(a: f32, b: f32, x: f32) -> f32 { let t = ((x - a) / (b - a)).clamp(0.0, 1.0); t * t * (3.0 - 2.0 * t) }
#[inline] fn add(a: V3, b: V3, k: f32) -> V3 { [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k] }
#[inline] fn sub(a: V3, b: V3) -> V3 { [a[0] - b[0], a[1] - b[1], a[2] - b[2]] }
#[inline] fn dot(a: V3, b: V3) -> f32 { a[0] * b[0] + a[1] * b[1] + a[2] * b[2] }
#[inline] fn len(a: V3) -> f32 { dot(a, a).sqrt() }
/// a colour in one number, as the shader takes it apart (its root, so the dark ones keep their steps)
#[inline] fn rgb(c: V3) -> f32 { let b = |v: f32| (v.clamp(0.0, 1.0).sqrt() * 255.0 + 0.5) as u32; (b(c[0]) << 16 | b(c[1]) << 8 | b(c[2])) as f32 }
/// a slow wander, -1 .. 1, smooth, never the same twice in a while
#[inline] fn sway(t: f32, k: f32) -> f32 { ((t * 1.7 + k * 5.1).sin() + (t * 2.9 + k * 11.3).sin() * 0.7 + (t * 5.3 + k * 3.7).sin() * 0.4) / 2.1 }

#[derive(Clone, Copy)]
struct Puff {
    p: V3, v: V3, age: f32, life: f32,
    /// how big its book's metre is here, and how much bigger it gets over its life
    size: f32, grow: f32, roll: f32, spin: f32, mirror: f32,
    book: u8, frame: f32, first: f32, rate: f32,
    col: V3, thick: f32, heat: f32, lift: f32, drag: f32,
    /// the floor under it, and whether that is a deck (then it is the same everywhere)
    floor: f32, deck: bool,
    sun: f32, sky: f32, sun_to: f32, sky_to: f32, fire: V3, glow: f32, lamp: f32, seed: f32, reach: f32, dense: f32,
    /// drawn out along the way it was thrown, at first
    way: V3, long: f32,
    /// how far its book has run (s), and how long it has been smoke and nothing else (s)
    clock: f32, old: f32,
}
#[derive(Clone, Copy, Default)]
struct Spark { p: V3, v: V3, age: f32, life: f32, wide: f32, heat: f32, ember: bool, floor: f32, hops: u8 }
#[derive(Clone, Copy, Default)]
struct Bit { p: V3, v: V3, q: [f32; 4], w: V3, size: V3, still: bool, floor: f32, deck: bool, trail: f32, owed: f32, hot: f32 }
#[derive(Clone, Copy, Default)]
struct Drop { p: V3, v: V3, size: f32, owed: f32, floor: f32, deck: bool }
/// petrol burning on the ground
#[derive(Clone, Copy, Default)]
struct Pool { p: V3, wide: f32, left: f32, whole: f32, owed: f32, seed: f32, deck: bool }
/// an explosion going on
#[derive(Clone, Copy, Default)]
struct Blast { p: V3, t: f32, s: f32, k: f32, kind: u8, seed: u32, next: usize, floor: f32, deck: bool, slot: i32, lean: [f32; 2], flash: f32 }
#[derive(Clone, Copy)]
struct Car { seen: f32, m: [f32; 16], b: [f32; 6], hl: [f32; 24], v: V3, was: V3, age: f32, fire: f32, owed: [f32; 6], tick: u32 }

struct Eye { p: V3, f: V3, r: V3, u: V3, tx: f32, ty: f32 }

#[wasm_bindgen]
pub struct Blaze {
    ground: Option<TerrainRef>, flat: f32,
    books: [[[f32; FRAMES]; 3]; 3],
    puffs: Vec<Puff>, cap: usize, sparks: Vec<Spark>, spark_cap: usize, bits: Vec<Bit>, bit_cap: usize, bit_at: usize,
    drops: Vec<Drop>, pools: Vec<Pool>, blasts: Vec<Blast>, cars: [Option<Car>; VEH],
    car_in: Vec<f32>, eye_in: [f32; 20],
    list: Vec<[f32; PUFF]>, order: Vec<(f32, u32)>, draw: Vec<f32>, sdraw: Vec<f32>, bdraw: Vec<f32>, marks: Vec<f32>, cloth: Vec<f32>, mark_cap: usize, mark_at: usize, mark_n: usize, lights: Vec<f32>,
    /// what glows, for the smoke round it: place, strength
    glows: Vec<[f32; 4]>,
    ask: [f32; ASKS * 3], asked: [usize; ASKS], ask_at: usize,
    rng: Rng, t: f32, ox: f64, oz: f64, turn: usize, wind: [f32; 2], sun: V3, out: [f64; o::N], shock: [f32; 5],
    /// how many puffs a second are made beside the full preset's, by how big the pool is, and how much bigger each is for it
    rate: f32, big: f32,
}

#[wasm_bindgen]
impl Blaze {
    /// room for so many puffs, sparks, broken pieces and marks on the ground
    #[wasm_bindgen(constructor)]
    pub fn new(puffs: usize, sparks: usize, bits: usize, marks: usize) -> Blaze {
        let rate = (puffs as f32 / 448.0).clamp(0.2, 1.3).powf(0.8);
        Blaze {
            ground: None, flat: 0.0, books: [[[1.0; FRAMES]; 3]; 3], puffs: Vec::with_capacity(puffs), cap: puffs, sparks: Vec::with_capacity(sparks), spark_cap: sparks, bits: Vec::with_capacity(bits), bit_cap: bits, bit_at: 0,
            drops: Vec::with_capacity(DROPS), pools: Vec::with_capacity(POOLS), blasts: Vec::with_capacity(BLASTS), cars: [None; VEH], car_in: vec![0.0; CAR], eye_in: [0.0; 20],
            list: Vec::with_capacity(puffs + 160), order: Vec::with_capacity(puffs + 160), draw: vec![0.0; (puffs + 160) * PUFF], sdraw: vec![0.0; sparks * SPARK], bdraw: vec![0.0; bits * BIT], marks: vec![0.0; marks * MARK], cloth: Vec::new(), mark_cap: marks, mark_at: 0, mark_n: 0, lights: vec![0.0; LIGHTS * LIGHT],
            glows: Vec::with_capacity(32), ask: [0.0; ASKS * 3], asked: [0; ASKS], ask_at: 0, rng: Rng(0x2545f491), t: 0.0, ox: 0.0, oz: 0.0, turn: 0, wind: [0.0; 2], sun: [0.3, 0.9, 0.3], out: [0.0; o::N], shock: [0.0, 0.0, 0.0, 1e3, 0.0],
            rate, big: (1.0 / rate).powf(0.35),
        }
    }
    pub fn on(&mut self, t: &GroundTerrain) { self.ground = Some(t.inner()); }
    /// the ground's height where there is no terrain (the playground)
    pub fn flat(&mut self, h: f32) { self.flat = h; }
    /// what the books' frames show: for each book its frames' times, how wide each is (m) and how far its middle has risen
    pub fn set_books(&mut self, b: &[f32]) { for (i, v) in b.iter().enumerate().take(3 * 3 * FRAMES) { self.books[i / (3 * FRAMES)][i / FRAMES % 3][i % FRAMES] = *v; } }
    /// everything gone, and the dice thrown from `seed` on (a scrub back in the playground)
    pub fn clear(&mut self, seed: u32) { self.puffs.clear(); self.sparks.clear(); self.bits.clear(); self.bit_at = 0; self.drops.clear(); self.pools.clear(); self.blasts.clear(); self.cars = [None; VEH]; self.mark_n = 0; self.mark_at = 0; self.rng = Rng(seed.wrapping_mul(0x9e3779b9) | 1); self.t = 0.0; self.turn = 0; self.shock[3] = 1e3; self.out[o::LAID] += 1.0; }

    pub fn car_ptr(&self) -> *const f32 { self.car_in.as_ptr() }
    /// the eye: place, ahead, right, up (3 each), half the view's width and height (tangents), the sun's way (3), the wind (2), how much a flame's light counts beside the day's (1: night)
    pub fn eye_ptr(&self) -> *const f32 { self.eye_in.as_ptr() }
    pub fn puff_ptr(&self) -> *const f32 { self.draw.as_ptr() }
    pub fn spark_ptr(&self) -> *const f32 { self.sdraw.as_ptr() }
    pub fn bit_ptr(&self) -> *const f32 { self.bdraw.as_ptr() }
    pub fn mark_ptr(&self) -> *const f32 { self.marks.as_ptr() }
    /// the marks as cloths over the ground (`CLOTH` x `CLOTH` points each), made from now on
    pub fn cloths(&mut self) { self.cloth = vec![0.0; self.mark_cap * CLOTH * CLOTH * POINT]; for i in 0..self.mark_n { self.spread(i); } }
    pub fn cloth_ptr(&self) -> *const f32 { self.cloth.as_ptr() }
    pub fn light_ptr(&self) -> *const f32 { self.lights.as_ptr() }
    pub fn ask_ptr(&self) -> *const f32 { self.ask.as_ptr() }
    pub fn out_ptr(&self) -> *const f64 { self.out.as_ptr() }
    pub fn puff_room(&self) -> usize { self.draw.len() / PUFF }

    /// a vehicle as this snapshot has it: what the page wrote at `car_ptr`
    pub fn vehicle(&mut self, slot: usize) {
        if slot >= VEH { return; }
        let c: [f32; CAR] = self.car_in[..].try_into().unwrap(); let mut m = [0f32; 16]; m.copy_from_slice(&c[..16]);
        let (wx, wz) = (c[12], c[14]);
        self.near(wx as f64, wz as f64);
        m[12] = (wx as f64 - self.ox) as f32; m[14] = (wz as f64 - self.oz) as f32;
        let p = [m[12], m[13], m[14]]; let mut b = [0f32; 6]; b.copy_from_slice(&c[16..22]); let mut h = [0f32; 24]; h.copy_from_slice(&c[22..46]);
        let old = self.cars[slot].filter(|k| self.t - k.seen < 0.5 && len(sub(p, k.was)) < 12.0);
        let dt = old.map_or(0.0, |k| self.t - k.seen);
        let v = match old { Some(k) if dt > 1e-3 => { let n = [(p[0] - k.was[0]) / dt, (p[1] - k.was[1]) / dt, (p[2] - k.was[2]) / dt]; [k.v[0] + (n[0] - k.v[0]) * 0.4, k.v[1] + (n[1] - k.v[1]) * 0.4, k.v[2] + (n[2] - k.v[2]) * 0.4] } Some(k) => k.v, None => [0.0; 3] };
        // (a snapshot with no time gone since the last one keeps where it was measured from)
        let (seen, was) = match old { Some(k) if dt <= 1e-3 => (k.seen, k.was), _ => (self.t, p) };
        self.cars[slot] = Some(Car { seen, m, b, hl: h, v, was, age: old.map_or(0.0, |k| k.age), fire: old.map_or(h[hl::FIRE], |k| k.fire), owed: old.map_or([0.0; 6], |k| k.owed), tick: old.map_or(slot as u32 * 7919, |k| k.tick) });
    }
    /// a vehicle that no longer smokes
    pub fn forget(&mut self, slot: usize) { if slot < VEH { self.cars[slot] = None; } }

    /// an explosion at (x, height, z): `strength` 1 is a car's tank. `slot`: whose, -1 none
    pub fn blast(&mut self, x: f64, y: f32, z: f64, strength: f32, slot: i32) {
        self.near(x, z);
        let p = [(x - self.ox) as f32, y, (z - self.oz) as f32]; let (floor, deck) = self.under(p);
        let s = strength.clamp(0.15, 4.0); let seed = (self.rng.f() * 1e9) as u32; let kind = (self.rng.f() * 5.0) as u8; let a = self.rng.f() * 6.283; let l = self.rng.r(0.5, 3.0);
        if self.blasts.len() >= BLASTS { self.blasts.remove(0); }
        self.blasts.push(Blast { p, t: 0.0, s, k: s.powf(0.3333), kind, seed, next: 0, floor, deck, slot, lean: [a.cos() * l, a.sin() * l], flash: 1.0 });
        self.shock = [p[0], p[1], p[2], 0.0, s];
        self.burst(self.blasts.len() - 1);
    }
    /// petrol alight on the ground, or something small burning by itself: how wide (m), how long (s)
    pub fn catch(&mut self, x: f64, y: f32, z: f64, wide: f32, secs: f32) {
        self.near(x, z); let p = [(x - self.ox) as f32, y, (z - self.oz) as f32]; let (floor, deck) = self.under(p);
        self.pool([p[0], floor.max(y - 0.4), p[2]], wide, secs, deck);
    }
    /// bare metal on the road: where, which way it goes (m/s), how hard (0 .. 1)
    pub fn spark(&mut self, x: f64, y: f32, z: f64, vx: f32, vz: f32, hard: f32) {
        self.near(x, z); let p = [(x - self.ox) as f32, y, (z - self.oz) as f32]; let (floor, _) = self.under(p);
        self.strike(p, [vx, 0.0, vz], hard, floor);
    }
    /// a mark laid by hand: on the ground (`wall` 0), or on a wall whose way out is (nx, nz)
    pub fn mark(&mut self, x: f64, y: f32, z: f64, reach: f32, strength: f32, nx: f32, nz: f32) { self.near(x, z); let p = [(x - self.ox) as f32, y, (z - self.oz) as f32]; let s = self.rng.f(); self.lay(p, reach, strength, if nx == 0.0 && nz == 0.0 { 0.0 } else { 1.0 }, s, [nx, nz]); }

    /// a frame: everything moved on by `dt`, and the lists for the page written
    pub fn step(&mut self, dt: f32) {
        let e = self.eye_in; let (ex, ez) = (e[0] as f64, e[2] as f64);
        self.sun = [e[14], e[15], e[16]]; self.wind = [e[17], e[18]];
        let busy = !self.puffs.is_empty() || !self.sparks.is_empty() || !self.pools.is_empty() || !self.blasts.is_empty() || !self.drops.is_empty() || self.cars.iter().any(|c| c.is_some());
        self.t += dt; self.shock[3] += dt;
        for k in [o::PUFFS, o::SPARKS, o::LIGHTS, o::BITS_MOVED, o::ASKS] { self.out[k] = 0.0; }
        let moving = self.bits.iter().any(|b| !b.still);
        self.out[o::ANY] = (busy || moving) as u8 as f64;
        self.out[o::MARKS] = self.mark_n as f64; self.out[o::BITS] = self.bits.len() as f64;
        if !busy && !moving { return; }
        if (ex - self.ox).abs() > 900.0 || (ez - self.oz).abs() > 900.0 { self.relay(ex, ez); }
        let eye = Eye { p: [(ex - self.ox) as f32, e[1], (ez - self.oz) as f32], f: [e[3], e[4], e[5]], r: [e[6], e[7], e[8]], u: [e[9], e[10], e[11]], tx: e[12], ty: e[13] };
        if dt > 0.0 {
            self.emit(dt); self.go_off(dt); self.burn_pools(dt); self.fly(dt); self.drift(dt); self.throw(dt); self.tumble(dt);
        }
        self.glow_list(); self.shade(dt); self.picture(&eye); self.light_list();
        self.out[o::OX] = self.ox; self.out[o::OZ] = self.oz;
        for k in 0..3 { self.out[o::SHOCK + k] = self.shock[k] as f64; } self.out[o::SHOCK_T] = self.shock[3] as f64; self.out[o::SHOCK_S] = self.shock[4] as f64;
    }
    /// what the page found of the lamps' light at the puffs asked about
    pub fn told(&mut self, a: f32, b: f32) { for (k, v) in [a, b].into_iter().enumerate().take(self.out[o::ASKS] as usize) { let i = self.asked[k]; if let Some(p) = self.puffs.get_mut(i) { p.lamp = v; } } }
}

impl Blaze {
    /// where things are kept from, chosen when the first of them comes
    fn near(&mut self, x: f64, z: f64) {
        let none = self.puffs.is_empty() && self.bits.is_empty() && self.mark_n == 0 && self.pools.is_empty() && self.blasts.is_empty() && self.cars.iter().all(|c| c.is_none());
        if none { self.ox = (x / 64.0).round() * 64.0; self.oz = (z / 64.0).round() * 64.0; } else if (x - self.ox).abs() > 2000.0 || (z - self.oz).abs() > 2000.0 { self.relay(x, z); }
    }
    fn relay(&mut self, x: f64, z: f64) {
        let (nx, nz) = ((x / 64.0).round() * 64.0, (z / 64.0).round() * 64.0); let d = [(self.ox - nx) as f32, 0.0, (self.oz - nz) as f32];
        for p in &mut self.puffs { p.p = add(p.p, d, 1.0); } for p in &mut self.sparks { p.p = add(p.p, d, 1.0); } for p in &mut self.bits { p.p = add(p.p, d, 1.0); } for p in &mut self.drops { p.p = add(p.p, d, 1.0); } for p in &mut self.pools { p.p = add(p.p, d, 1.0); } for p in &mut self.blasts { p.p = add(p.p, d, 1.0); }
        for c in self.cars.iter_mut().flatten() { c.m[12] += d[0]; c.m[14] += d[2]; c.was = add(c.was, d, 1.0); }
        for m in self.marks.chunks_exact_mut(MARK).take(self.mark_n) { m[0] += d[0]; m[2] += d[2]; } for p in self.cloth.chunks_exact_mut(POINT) { p[0] += d[0]; p[2] += d[2]; }
        for k in 0..3 { self.shock[k] += d[k]; }
        for i in 0..self.bits.len() { self.place(i); }
        self.ox = nx; self.oz = nz; self.out[o::LAID] += 1.0; self.out[o::BITS_MOVED] = 1.0;
    }
    /// the ground under a place, and whether it stands on something over it (a deck)
    fn under(&self, p: V3) -> (f32, bool) { let g = self.land(p[0], p[2]); if p[1] > g + 2.6 { (p[1] - 0.6, true) } else { (g, false) } }
    fn land(&self, x: f32, z: f32) -> f32 {
        match &self.ground { Some(t) => { let t = t.borrow(); let (x, y) = (x as f64 + self.ox, -(z as f64 + self.oz)); (match &t.bed { Some(b) => t.drawn(Some(&b.borrow()), x, y, false), None => t.drawn(None, x, y, false) }) as f32 } None => self.flat }
    }
    fn lay(&mut self, p: V3, reach: f32, strength: f32, kind: f32, seed: f32, out: [f32; 2]) {
        if self.mark_cap == 0 { return; }
        // (one on top of another of the same kind and size: the old one is made darker and no new one is laid)
        let (mut n, mut again) = (0, false);
        for m in self.marks.chunks_exact_mut(MARK).take(self.mark_n) { let d = (m[0] - p[0]).powi(2) + (m[2] - p[2]).powi(2); if m[6] == kind && d < (reach * 0.35).powi(2) && m[3] > reach * 0.6 && (kind == 0.0 || (m[1] - p[1]).abs() < 1.0) { m[5] = (m[5] + strength * 0.5).min(if strength < 0.5 && m[5] < 0.6 { 0.58 } else { 1.0 }); self.out[o::LAID] += 1.0; again = true; break; } n += 1; }
        if again { self.spread(n); return; }
        let i = self.mark_at; self.mark_at = (i + 1) % self.mark_cap; self.mark_n = (self.mark_n + 1).min(self.mark_cap);
        self.marks[i * MARK..][..MARK].copy_from_slice(&[p[0], p[1], p[2], reach, seed, strength.min(1.0), kind, self.t, out[0], out[1], 0.0, 0.0]);
        if kind == 0.0 { let e = (reach * 0.5).max(0.3); let (a, b, c, d) = (self.land(p[0] + e, p[2]), self.land(p[0] - e, p[2]), self.land(p[0], p[2] + e), self.land(p[0], p[2] - e)); let flat = p[1] > self.land(p[0], p[2]) + 0.5; let m = &mut self.marks[i * MARK..][..MARK]; if !flat { m[8] = (a - b) / (2.0 * e); m[9] = (c - d) / (2.0 * e); } }
        self.spread(i);
        self.out[o::LAID] += 1.0; self.out[o::MARKS] = self.mark_n as f64;
    }
    /// a mark's cloth laid: on the ground as it is under each of its points, or flat against its wall
    fn spread(&mut self, i: usize) {
        if self.cloth.is_empty() { return; }
        let m: [f32; MARK] = self.marks[i * MARK..][..MARK].try_into().unwrap(); let wall = m[6] == 1.0; let deck = !wall && m[1] > self.land(m[0], m[2]) + 0.5;
        for j in 0..CLOTH { for k in 0..CLOTH {
            let (u, v) = (k as f32 / (CLOTH - 1) as f32 * 2.0 - 1.0, j as f32 / (CLOTH - 1) as f32 * 2.0 - 1.0);
            let p = if wall { [m[0] - m[9] * u * m[3] + m[8] * 0.02, m[1] + v * m[3], m[2] + m[8] * u * m[3] + m[9] * 0.02] } else { let (x, z) = (m[0] + u * m[3], m[2] + v * m[3]); [x, if deck { m[1] } else { self.land(x, z) } + 0.035, z] };
            self.cloth[((i * CLOTH + j) * CLOTH + k) * POINT..][..POINT].copy_from_slice(&[p[0], p[1], p[2], u, v, (m[4] * 64.0).floor().min(63.0) + if wall { 64.0 } else { 0.0 } + m[5].min(0.999)]);
        } }
    }
    /// room for a puff: with none, the one nearest its end makes it, if that is nearer than `worth` of its life
    fn put(&mut self, p: Puff, worth: f32) {
        if self.cap == 0 { return; }
        if self.puffs.len() < self.cap { self.puffs.push(p); return; }
        let (mut at, mut most) = (0, 0.0); for (i, q) in self.puffs.iter().enumerate() { let k = q.age / q.life; if k > most { most = k; at = i; } }
        if most > worth { self.puffs[at] = p; }
    }
    fn puff(&mut self, book: u8, p: V3, v: V3, size: f32, life: f32) -> Puff {
        let r = &mut self.rng; let (roll, mirror, seed, spin) = (r.s() * if book == BALL { 0.6 } else { 3.1 }, if r.f() < 0.5 { -1.0 } else { 1.0 }, r.f(), r.s() * 0.12);
        Puff { p, v, age: 0.0, life, size, grow: 0.0, roll, spin, mirror, book, frame: 0.0, first: 0.0, rate: 1.0, col: [0.05; 3], thick: 1.0, heat: 0.0, lift: 0.0, drag: 1.0, floor: f32::NEG_INFINITY, deck: false, sun: 1.0, sky: 1.0, sun_to: 1.0, sky_to: 1.0, fire: [0.0; 3], glow: 0.0, lamp: 0.0, seed, reach: 0.0, dense: 0.0, way: [0.0; 3], long: 0.0, clock: 0.0, old: 0.0 }
    }

    /// black smoke that has come from a fire: the late pictures of the ball's own book, as large as a puff of that size would be
    fn billow(&mut self, p: V3, v: V3, size: f32, life: f32) -> Puff {
        let k = self.books[SMOKE as usize][1][20] / self.books[BALL as usize][1][36].max(0.1); let mut q = self.puff(BALL, p, v, size * k, life);
        q.first = self.rng.r(EMBER, 40.0).floor(); q.frame = q.first; q.rate = self.rng.r(0.7, 1.3); q.roll *= 2.0; q
    }

    // ------------------------------------------------------------------ an explosion
    /// its first moment: the flash, the balls of fire, what is thrown, the ring of dust, the mark
    fn burst(&mut self, at: usize) {
        let b = self.blasts[at]; let k = b.k; let was = std::mem::replace(&mut self.rng, Rng(b.seed | 1)); let r = &mut self.rng;
        // (five kinds: round; tall; thrown to one side; low and wide; in two bursts)
        let (tall, side, low) = match b.kind { 1 => (1.35, 0.3, 0.1), 2 => (0.9, 1.5, 0.15), 3 => (0.7, 0.6, -0.1), _ => (1.0, 0.4, 0.0) };
        let lean = { let l = (b.lean[0].powi(2) + b.lean[1].powi(2)).sqrt().max(0.01); [b.lean[0] / l * side, 0.0, b.lean[1] / l * side] };
        let n = (7.0 * self.rate.max(0.45)).round() as usize; let core = add(b.p, [0.0, 0.9 * k, 0.0], 1.0);
        let mut list: [Option<Puff>; 24] = [None; 24]; let mut at_list = 0; let mut keep = |p: Puff| { if at_list < 24 { list[at_list] = Some(p); at_list += 1; } };
        let big = 1.35 * k * r.r(0.92, 1.1) * if b.kind == 4 { 0.8 } else { 1.0 };
        let seeds: [f32; 8] = std::array::from_fn(|_| r.f());
        let ball = |s: &mut Blaze, p: V3, v: V3, size: f32, rate: f32, first: f32| { let life = 26.0 + 30.0 * s.rng.f(); let mut q = s.puff(BALL, p, v, size, life * k.sqrt()); q.rate = rate; q.heat = 1.0; q.drag = 1.6; q.lift = 2.2 * k.sqrt(); q.frame = first; q.first = first; q.floor = b.floor; q.deck = b.deck; q.thick = 1.0; q };
        keep(ball(self, core, [lean[0] * 2.0, 3.2 * tall, lean[2] * 2.0], big, 0.58 + 0.1 * seeds[0], 4.0));
        // (its body: three more close about it, so that no one picture is the whole of it)
        for i in 0..3 { let a = seeds[1] * 6.28 + i as f32 * 2.1; let (o, u) = (k * (0.9 + 0.5 * seeds[2 + i]), k * (0.3 + 0.8 * seeds[5 + i % 3])); let p = [core[0] + a.cos() * o + lean[0] * 0.5, core[1] + u * tall, core[2] + a.sin() * o + lean[2] * 0.5]; keep(ball(self, p, [a.cos() * 2.6 + lean[0] * 3.0, 2.6 * tall + 2.0 * seeds[i], a.sin() * 2.6 + lean[2] * 3.0], k * (0.82 + 0.34 * seeds[7 - i]), 0.6 + 0.2 * seeds[i + 1], 3.0)); }
        for i in 0..n {
            let mut w = self.rng.way(low); let a = (i as f32 + self.rng.f() * 0.7) / n as f32 * 6.2832; let q = (1.0 - w[1] * w[1]).max(0.0).sqrt(); w[0] = a.cos() * q; w[2] = a.sin() * q; w = add(w, lean, 0.6);
            let sz = k * self.rng.r(0.36, 0.72); let out = self.rng.r(0.7, 1.9) * k; let sp = self.rng.r(4.0, 10.5) * k.sqrt();
            let p = add(core, [w[0], w[1] * tall * 0.8, w[2]], out); let p = [p[0], p[1].max(b.floor + 0.5 * k), p[2]];
            let (rate, first) = (self.rng.r(0.66, 1.05), self.rng.r(1.0, 5.0)); keep(ball(self, p, [w[0] * sp, w[1] * sp * tall + 1.5, w[2] * sp], sz, rate, first));
        }
        for p in list.into_iter().flatten() { self.put(p, 0.0); }
        // the flash
        let mut f = self.puff(GLOW, add(b.p, [0.0, 1.2 * k, 0.0], 1.0), [0.0; 3], 3.6 * k, 0.09); f.heat = 1.0; f.drag = 0.0; self.put(f, 0.0);
        self.debris(&b, (16.0 * b.k) as usize, 1.0);
        self.ring_of_dust(&b);
        // burning petrol thrown out in arcs
        for _ in 0..((9.0 * k * self.rate.max(0.5)) as usize) { if self.drops.len() >= DROPS { break; } let w = self.rng.way(0.12); let sp = self.rng.r(6.0, 15.0) * k.sqrt(); let (sz, w) = (self.rng.r(0.05, 0.16), add(w, lean, 0.4)); let p = add(b.p, [w[0] * 0.8, 0.5 + w[1] * 0.8, w[2] * 0.8], k); self.drops.push(Drop { p, v: [w[0] * sp, w[1] * sp + 2.0, w[2] * sp], size: sz * k, owed: 0.0, floor: b.floor, deck: b.deck }); }
        for _ in 0..((70.0 * k) as usize).min(self.spark_cap / 3) { let w = self.rng.way(-0.1); let sp = self.rng.r(8.0, 30.0) * k.sqrt(); let (life, wide, heat) = (self.rng.r(0.35, 1.5), self.rng.r(0.004, 0.009), self.rng.r(0.5, 1.0)); self.glint(Spark { p: add(b.p, w, 0.6 * k), v: [w[0] * sp, w[1] * sp + 1.0, w[2] * sp], life, wide, heat, floor: b.floor, ..Default::default() }); }
        for _ in 0..((34.0 * k) as usize).min(self.spark_cap / 3) { self.ember(add(b.p, [0.0, 1.5 * k, 0.0], 1.0), 2.4 * k, 4.5, b.floor); }
        // the ground under it, and the spots where petrol lay
        let g = [b.p[0], b.floor, b.p[2]]; let (s, r) = (self.rng.f(), 3.9 * k * self.rng.r(0.9, 1.15)); self.lay(g, r, 1.0, 0.0, s, [0.0; 2]);
        self.rng = was;
    }
    fn debris(&mut self, b: &Blast, n: usize, far: f32) {
        for _ in 0..n {
            if self.bit_cap == 0 { return; }
            let r = &mut self.rng; let w = r.way(0.15); let sp = r.r(5.0, 17.0) * b.k.sqrt() * far; let big = r.f().powi(2);
            let q = { let a = [r.s(), r.s(), r.s(), r.s()]; let l = (a[0] * a[0] + a[1] * a[1] + a[2] * a[2] + a[3] * a[3]).sqrt().max(1e-3); [a[0] / l, a[1] / l, a[2] / l, a[3] / l] };
            let bit = Bit { p: add(b.p, w, 0.5 * b.k), v: [w[0] * sp, w[1] * sp + 3.0, w[2] * sp], q, w: [r.s() * 14.0, r.s() * 14.0, r.s() * 14.0], size: [0.05 + 0.3 * big + 0.08 * r.f(), 0.04 + 0.16 * r.f() * (0.4 + big), 0.05 + 0.2 * big], still: false, floor: b.floor, deck: b.deck, trail: if r.f() < 0.45 { r.r(0.5, 1.5) } else { 0.0 }, owed: 0.0, hot: r.f() };
            if self.bits.len() < self.bit_cap { self.bits.push(bit); } else { self.bits[self.bit_at] = bit; self.bit_at = (self.bit_at + 1) % self.bit_cap; }
        }
    }
    fn ring_of_dust(&mut self, b: &Blast) {
        if b.p[1] - b.floor > 4.0 * b.k { return; }
        let n = (16.0 * self.rate.max(0.5)) as usize;
        for i in 0..n {
            let a = (i as f32 + self.rng.f() * 0.8) / n as f32 * 6.2832; let sp = self.rng.r(9.0, 17.0) * b.k.sqrt(); let w = [a.cos(), 0.0, a.sin()]; let sz = self.rng.r(0.28, 0.5) * b.k * self.big; let life = self.rng.r(2.2, 4.6); let up = self.rng.r(0.3, 1.1);
            let p = add([b.p[0], b.floor + 0.35, b.p[2]], w, self.rng.r(0.8, 1.6) * b.k);
            let mut q = self.puff(SMOKE, p, [w[0] * sp, up, w[2] * sp], sz, life); q.grow = 1.9; q.drag = 2.6; q.lift = 0.15; q.col = [0.25, 0.215, 0.175]; q.thick = self.rng.r(0.32, 0.55); q.first = self.rng.r(8.0, 22.0); q.rate = 0.8; q.floor = b.floor; q.deck = b.deck; self.put(q, 0.2);
        }
    }
    /// what an explosion still does after its first moment: the second burst, the smoke that rolls up out of it, its stem
    fn go_off(&mut self, dt: f32) {
        let mut i = 0;
        while i < self.blasts.len() {
            self.blasts[i].t += dt; let b = self.blasts[i]; let k = b.k; let tk = k.sqrt();
            self.blasts[i].flash = (1.0 - b.t / 0.1).max(0.0);
            let was = std::mem::replace(&mut self.rng, Rng(b.seed.wrapping_add(b.next as u32 * 7919 + 77) | 1));
            let (cap, stem) = ((10.0 * self.rate) as usize, (22.0 * self.rate) as usize); let mut next = b.next;
            // the head: black smoke turning out of the ball's top as it goes up, a ring that rolls
            while next < cap && b.t > (0.8 + 1.3 * next as f32 / cap as f32) * tk {
                let u = next as f32 / cap as f32; let a = next as f32 * 2.39996 + self.rng.f() * 0.6; let q = (self.rng.f()).sqrt() * (2.3 - 0.8 * u) * k; let sz = self.rng.r(0.42, 0.72) * k * self.big; let life = self.rng.r(24.0, 46.0) * tk;
                let y = (2.2 + 3.4 * b.t / tk * (1.0 - 0.25 * u) + self.rng.s() * 1.1) * k; let p = [b.p[0] + a.cos() * q + b.lean[0] * 0.35, (b.p[1] + y).max(b.floor + sz), b.p[2] + a.sin() * q + b.lean[1] * 0.35];
                let out = 0.9 * tk; let v = [a.cos() * out, self.rng.r(3.6, 5.6) * tk, a.sin() * out]; let mut s = self.billow(p, v, sz * 1.5, life);
                s.drag = 0.42; s.lift = self.rng.r(1.7, 2.3) * tk; s.col = [0.05, 0.046, 0.042]; s.floor = b.floor; s.deck = b.deck; self.put(s, 0.25); next += 1;
            }
            // the stem: what still burns below sends its smoke up after it
            while next >= cap && next < cap + stem && b.t > (0.7 + 5.5 * (next - cap) as f32 / stem as f32) * tk {
                let u = (next - cap) as f32 / stem as f32; let q = self.rng.f().sqrt() * 1.3 * k; let a = self.rng.f() * 6.2832; let sz = self.rng.r(0.3, 0.5) * k * self.big; let life = self.rng.r(14.0, 28.0) * tk;
                let p = [b.p[0] + a.cos() * q, b.floor + self.rng.r(0.6, 2.4) * k, b.p[2] + a.sin() * q]; let v = [self.rng.s() * 0.6, self.rng.r(2.6, 4.2) * tk, self.rng.s() * 0.6]; let mut s = self.billow(p, v, sz * 1.25, life);
                s.drag = 0.5; s.lift = self.rng.r(1.5, 2.2) * tk * (1.0 - 0.45 * u); s.col = [0.055, 0.05, 0.046]; s.thick = 0.95 - 0.35 * u; s.floor = b.floor; s.deck = b.deck; self.put(s, 0.3); next += 1;
            }
            // (the fourth kind: the tank goes a moment after the first)
            if b.kind == 4 && b.t >= 0.26 && b.t - dt < 0.26 { let (x, z) = (self.rng.s() * 1.1 * k, self.rng.s() * 1.1 * k); for n in 0..3 { let w = self.rng.way(0.2); let s = self.rng.r(0.34, 0.5) * k; let sp = self.rng.r(3.0, 8.0); let mut q = self.puff(BALL, [b.p[0] + x + w[0] * 0.5, b.p[1] + (1.4 + 0.5 * n as f32) * k, b.p[2] + z + w[2] * 0.5], [w[0] * sp, w[1] * sp + 3.0, w[2] * sp], s, 4.0); q.rate = self.rng.r(1.0, 1.4); q.heat = 1.0; q.drag = 1.6; q.lift = 2.4; q.floor = b.floor; q.deck = b.deck; self.put(q, 0.0); } let mut f = self.puff(GLOW, [b.p[0] + x, b.p[1] + 1.6 * k, b.p[2] + z], [0.0; 3], 4.0 * k, 0.13); f.heat = 0.8; self.put(f, 0.0); self.blasts[i].flash = 0.8; }
            self.blasts[i].next = next; self.rng = was;
            // petrol left burning where it stood, when nothing else there burns
            if b.slot < 0 && b.t >= 0.5 && b.t - dt < 0.5 { self.pool([b.p[0], b.floor, b.p[2]], 1.5 * k, 9.0 * k, b.deck); }
            if b.t > 8.0 * tk { self.blasts.swap_remove(i); } else { i += 1; }
        }
    }
    /// burning drops in the air: each a small flame with a thread of smoke, and a little fire where it comes down
    fn fly(&mut self, dt: f32) {
        let mut i = 0;
        while i < self.drops.len() {
            let mut d = self.drops[i]; d.v[1] -= 9.81 * dt; let k = (-0.25 * dt).exp(); d.v = [d.v[0] * k, d.v[1] * k, d.v[2] * k]; d.p = add(d.p, d.v, dt);
            let sp = len(d.v); let step = d.size * 4.2 * (1.0 / self.rate).max(0.8); d.owed += dt * sp / step;
            while d.owed > 1.0 { d.owed -= 1.0; let back = self.rng.f() * dt; if self.rng.f() < 0.22 { continue; } let p = add(d.p, d.v, -back); let hot = self.rng.f() < 0.5;
                let (sz, life) = (d.size * self.rng.r(0.8, 1.3), if hot { self.rng.r(0.5, 1.0) } else { self.rng.r(0.5, 1.2) });
                let mut q = self.puff(if hot { BALL } else { SMOKE }, p, [d.v[0] * 0.25, d.v[1] * 0.25 + 0.4, d.v[2] * 0.25], if hot { sz * 0.75 } else { sz * 0.9 }, life);
                if hot { q.first = self.rng.r(10.0, 20.0); q.frame = q.first; q.rate = 2.2; q.heat = 1.0; q.thick = 0.9; } else { q.first = 10.0; q.grow = 1.8; q.thick = 0.3; q.col = [0.07, 0.065, 0.06]; }
                q.way = [d.v[0] / sp.max(0.1), d.v[1] / sp.max(0.1), d.v[2] / sp.max(0.1)]; q.long = (step * 0.6 / (sz * 1.6)).clamp(0.2, 0.8); q.drag = 2.2; q.lift = 0.9; q.floor = d.floor; q.deck = d.deck; self.put(q, 0.55); }
            let g = if d.deck { d.floor } else if d.p[1] < d.floor + 2.0 { self.land(d.p[0], d.p[2]) } else { d.floor }; d.floor = g;
            if d.p[1] <= g + 0.03 { let (w, s) = (d.size * self.rng.r(2.2, 4.2), self.rng.r(2.0, 7.0)); self.pool([d.p[0], g, d.p[2]], w, s, d.deck); let sd = self.rng.f(); if d.size > 0.11 { self.lay([d.p[0], g, d.p[2]], w * 1.6, 0.52, 0.0, sd, [0.0; 2]); } self.drops.swap_remove(i); } else { self.drops[i] = d; i += 1; }
        }
    }
    fn pool(&mut self, p: V3, wide: f32, secs: f32, deck: bool) { if self.pools.len() >= POOLS { self.pools.remove(0); } let seed = self.rng.f() * 100.0; self.pools.push(Pool { p, wide, left: secs, whole: secs, owed: 0.0, seed, deck }); }
    fn burn_pools(&mut self, dt: f32) {
        let mut i = 0;
        while i < self.pools.len() {
            let mut d = self.pools[i]; d.left -= dt; if d.left <= 0.0 { self.pools.swap_remove(i); continue; }
            let k = (d.left / d.whole * 2.5).min(1.0); d.owed += dt * k * (5.0 + 3.0 * d.wide) * self.rate;
            while d.owed > 1.0 { d.owed -= 1.0; let a = self.rng.f() * 6.28; let q = self.rng.f() * d.wide * 0.4; let big = smooth(0.3, 1.2, d.wide); let p = [d.p[0] + a.cos() * q, d.p[1] + d.wide * self.rng.r(0.5, 1.1), d.p[2] + a.sin() * q];
                let (sz, life) = (d.wide * self.rng.r(0.16, 0.26) * self.big, self.rng.r(1.1, 2.0) + 5.0 * big); let v = [0.0, self.rng.r(1.2, 2.2), 0.0]; let mut s = self.puff(SMOKE, p, v, sz, life); s.grow = 2.8; s.drag = 0.9; s.lift = 1.2; s.thick = (0.14 + 0.5 * big) * k + 0.03; s.col = [0.06, 0.056, 0.052]; s.first = self.rng.r(0.0, 14.0); s.way = [0.0, 1.0, 0.0]; s.long = 0.6 * (1.0 - big);
                s.floor = d.p[1]; s.deck = d.deck; self.put(s, 0.6); if self.rng.f() < 0.25 { self.ember(p, d.wide * 0.3, 1.5, d.p[1]); } }
            self.pools[i] = d; i += 1;
        }
    }

    // ------------------------------------------------------------------ a vehicle
    fn emit(&mut self, dt: f32) {
        for n in 0..VEH {
            let Some(mut c) = self.cars[n] else { continue };
            if self.t - c.seen > 0.6 { self.cars[n] = None; continue; }
            c.age += dt; c.fire += (c.hl[hl::FIRE] - c.fire) * (1.0 - (-dt * 0.8).exp());
            let m = c.m; let w = |p: V3| [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
            let b = c.b; let (l, h, wd) = (b[3] - b[0], b[4] - b[1], b[5] - b[2]); let (floor, deck) = self.under([m[12], m[13] + 0.3, m[14]]);
            let open = (c.hl[hl::OFF] as u32) & 1 == 1; let fire = c.fire; let air = [c.v[0] * 0.55, c.v[1].clamp(-2.0, 2.0) * 0.3, c.v[2] * 0.55]; let going = len(c.v);
            let (front, top) = (b[3], b[1] + h * 0.62);
            // ---- from under the bonnet: steam, then grey, then thick and black
            let smoke = c.hl[hl::SMOKE].clamp(0.0, 1.0);
            if smoke > 0.02 && fire < 0.35 {
                let eng = c.hl[hl::ENGINE]; let dark = smooth(0.5, 0.16, eng); let steam = smooth(0.34, 0.52, eng);
                c.owed[0] += dt * (11.0 + 21.0 * smoke) * self.rate * (1.0 + going * 0.05).min(2.0);
                while c.owed[0] > 1.0 { c.owed[0] -= 1.0; let r = &mut self.rng;
                    // (shut, it finds its way out at the bonnet's edges: the back by the windscreen, the two sides, the grille; open, from the whole bay)
                    let (x, y, z) = if open { (front - l * r.r(0.08, 0.27), top - 0.05, wd * 0.3 * r.s()) } else { let u = r.f(); if u < 0.5 { (front - l * 0.275, top + 0.03, wd * 0.34 * r.s()) } else if u < 0.85 { (front - l * r.r(0.06, 0.25), top - 0.05, wd * 0.4 * if r.f() < 0.5 { -1.0 } else { 1.0 }) } else { (front - 0.02, b[1] + h * 0.42, wd * 0.28 * r.s()) } };
                    let back = r.f() * dt; let p = add(w([x, y, z]), c.v, -back);
                    let sz = r.r(0.035, 0.07) * (0.7 + 0.7 * smoke) * if open { 1.7 } else { 1.0 } * self.big; let up = r.r(0.5, 1.1) + 1.1 * dark; let life = (r.r(1.5, 2.6) + 4.5 * dark * smoke) * (1.0 - 0.45 * steam);
                    let g = 0.42 - 0.34 * dark; let col = if steam > 0.5 { [0.82, 0.83, 0.85] } else { [g, g * 0.985, g * 0.965] }; let (first, grow, side) = (r.r(14.0, 40.0), r.r(6.0, 9.0), r.s() * 0.22);
                    let mut q = self.puff(SMOKE, p, [air[0] + side, air[1] + up, air[2] - side], sz, life); q.grow = grow; q.drag = 1.5; q.lift = 0.9 + 1.5 * dark; q.thick = (0.2 + 0.62 * dark + 0.12 * smoke) * (1.0 - 0.3 * steam); q.col = col; q.first = first; q.rate = 1.3; q.floor = floor; q.deck = deck; self.put(q, 0.6); }
            }
            // ---- an old engine's exhaust
            let fumes = c.hl[hl::FUMES].clamp(0.0, 1.0);
            if fumes > 0.02 && fire < 0.1 {
                c.owed[1] += dt * (3.0 + 14.0 * fumes) * self.rate;
                while c.owed[1] > 1.0 { c.owed[1] -= 1.0; let back = self.rng.f() * dt; let p = add(w([b[0] - 0.04, b[1] + h * 0.17, wd * 0.28]), c.v, -back); let kick = 1.6 + 2.2 * fumes; let f = [-m[0] * kick, 0.15, -m[2] * kick]; let (sz, life, first) = (self.rng.r(0.022, 0.036) * self.big, self.rng.r(0.9, 1.8) + fumes, self.rng.r(8.0, 20.0));
                    let mut q = self.puff(SMOKE, p, add(f, c.v, 0.5), sz, life); q.grow = 9.0; q.drag = 2.4; q.lift = 0.35; q.thick = 0.12 + 0.3 * fumes; q.col = [0.36, 0.40, 0.47]; q.first = first; q.floor = floor; q.deck = deck; self.put(q, 0.7); }
            }
            // ---- alight: rolls of flame let go of, and the black column over them
            if fire > 0.03 {
                let full = smooth(0.3, 0.75, fire); c.owed[2] += dt * (4.0 + 11.0 * fire) * self.rate; c.owed[3] += dt * (2.5 + 6.5 * fire) * self.rate; c.owed[4] += dt * (6.0 + 22.0 * fire);
                while c.owed[3] > 1.0 { c.owed[3] -= 1.0; let p = self.seat(&c, full, &w); let up = self.rng.r(1.6, 3.2); let sz = self.rng.r(0.1, 0.19) * (0.6 + 0.7 * fire); let mut q = self.puff(BALL, add(p, [0.0, 0.25 + 0.3 * fire, 0.0], 1.0), [air[0] * 1.2, up, air[2] * 1.2], sz, 1.7); q.first = self.rng.r(6.0, 14.0); q.frame = q.first; q.rate = self.rng.r(1.3, 1.9); q.heat = 0.9; q.drag = 1.1; q.lift = 3.4; q.thick = 0.85; q.floor = floor; q.deck = deck; self.put(q, 0.45); }
                while c.owed[2] > 1.0 { c.owed[2] -= 1.0; let p = self.seat(&c, full, &w); let sz = self.rng.r(0.13, 0.23) * (0.6 + 0.85 * fire) * self.big; let (up, life) = (self.rng.r(2.4, 3.8), self.rng.r(6.0, 11.0) * (0.6 + 0.6 * fire)); let p = [p[0] + (m[12] + m[0] * l * 0.1 - p[0]) * 0.45 + self.rng.s() * 0.25, p[1] + 0.5 + 0.9 * fire * self.rng.f(), p[2] + (m[14] + m[2] * l * 0.1 - p[2]) * 0.45 + self.rng.s() * 0.25]; let lumpy = self.rng.f() < 0.55; let mut q = if lumpy { let mut q = self.billow(p, [air[0], up, air[2]], sz * 2.1, life); q.old = 0.3; q } else { let mut q = self.puff(SMOKE, p, [air[0], up, air[2]], sz * 1.35, life); q.grow = self.rng.r(2.6, 3.8); q.first = self.rng.r(8.0, 24.0); q }; q.drag = 0.7; q.lift = 2.6; q.thick = 0.7 + 0.3 * fire; q.col = [0.05, 0.046, 0.043]; q.floor = floor; q.deck = deck; self.put(q, 0.5); }
                while c.owed[4] > 1.0 { c.owed[4] -= 1.0; let p = self.seat(&c, full, &w); self.ember(p, 0.5, 2.6, floor); }
                // the ground under it goes black bit by bit
                c.owed[5] += dt * fire; if c.owed[5] > 2.5 { c.owed[5] = 0.0; if going < 1.0 { let q = w([l * 0.18 * self.rng.s(), 0.0, 0.0]); let s = self.rng.f(); self.lay([q[0], floor, q[2]], l * 0.66, 0.3, 0.0, s, [0.0; 2]); } }
            }
            let grind = c.hl[hl::GRIND]; if grind > 0.02 && going > 1.5 { let p = w([if c.tick & 1 == 0 { l * 0.3 } else { -l * 0.3 }, 0.02, wd * 0.4]); c.owed[5] += dt * 0.0; if self.rng.f() < dt * 60.0 { self.strike(p, c.v, grind, floor); } }
            self.cars[n] = Some(c);
        }
    }
    /// somewhere a burning vehicle burns: the bay, and the cabin's windows once it has got there
    fn seat(&mut self, c: &Car, full: f32, w: &dyn Fn(V3) -> V3) -> V3 {
        let b = c.b; let (l, h, wd) = (b[3] - b[0], b[4] - b[1], b[5] - b[2]); let r = &mut self.rng;
        if r.f() > full * 0.62 { w([b[3] - l * r.r(0.07, 0.27), b[1] + h * 0.6, wd * 0.34 * r.s()]) } else { let s = if r.f() < 0.5 { -1.0 } else { 1.0 }; w([b[0] + l * r.r(0.24, 0.66), b[1] + h * r.r(0.72, 1.0), wd * r.r(0.12, 0.46) * s]) }
    }
    /// metal on the road: bright bits thrown back along the way
    fn strike(&mut self, p: V3, v: V3, hard: f32, floor: f32) {
        let sp = len(v).max(0.1); let n = (3.0 + 16.0 * hard.clamp(0.0, 1.5) * (sp / 14.0).clamp(0.3, 1.6)) as usize;
        for _ in 0..n { let r = &mut self.rng; let k = r.r(0.15, 0.85); let out = r.r(0.4, 3.4); let a = r.f() * 6.2832;
            let s = Spark { p: [p[0] + r.s() * 0.05, p[1].max(floor + 0.03), p[2] + r.s() * 0.05], v: [v[0] * k + a.cos() * out, r.r(0.6, 1.2 + 2.6 * hard), v[2] * k + a.sin() * out], life: r.r(0.18, 0.8), wide: r.r(0.0022, 0.0055), heat: r.r(0.55, 1.1), floor, ..Default::default() }; self.glint(s); }
    }
    fn ember(&mut self, p: V3, wide: f32, secs: f32, floor: f32) { let r = &mut self.rng; let a = r.f() * 6.28; let q = r.f() * wide; let s = Spark { p: [p[0] + a.cos() * q, p[1] + r.f() * wide, p[2] + a.sin() * q], v: [r.s() * 1.2, r.r(1.5, 5.0), r.s() * 1.2], life: secs * r.r(0.4, 1.0), wide: r.r(0.003, 0.008), heat: r.r(0.45, 0.9), ember: true, floor, ..Default::default() }; self.glint(s); }
    fn glint(&mut self, s: Spark) { if self.sparks.len() < self.spark_cap { self.sparks.push(s); } else if self.spark_cap > 0 { let i = (self.rng.f() * self.spark_cap as f32) as usize % self.spark_cap; if !s.ember { self.sparks[i] = s; } } }

    // ------------------------------------------------------------------ everything moved on
    fn drift(&mut self, dt: f32) {
        let wind = self.wind; let t = self.t; self.turn = self.turn.wrapping_add(1); let turn = self.turn; let times = self.books[BALL as usize][0];
        let mut i = 0;
        while i < self.puffs.len() {
            let mut p = self.puffs[i]; p.age += dt;
            if p.age >= p.life { self.puffs.swap_remove(i); continue; }
            if (i + turn) % 24 == 0 && !p.deck && p.floor.is_finite() { let g = self.land(p.p[0], p.p[2]); p.floor = g; }
            if p.drag > 0.0 {
                let h = (p.p[1] - if p.floor.is_finite() { p.floor } else { 0.0 }).max(0.0); let w = (0.3 + 0.07 * h).min(1.15); let cool = (-p.age * 0.16).exp(); let k = 1.0 - (-p.drag * dt).exp();
                // (the air is never still: it sways what is in it, more for what has been in it longer)
                let s = 0.25 + 0.09 * h.min(8.0); let (sx, sz) = (sway(t * 0.35 + p.p[1] * 0.11, p.seed), sway(t * 0.31 + p.p[1] * 0.13, p.seed + 3.3));
                p.v[0] += (wind[0] * w + sx * s - p.v[0]) * k; p.v[2] += (wind[1] * w + sz * s - p.v[2]) * k; p.v[1] += p.lift * cool * dt * (1.0 + p.drag * 0.4) - p.v[1] * k;
            }
            p.p = add(p.p, p.v, dt); p.roll += p.spin * dt;
            // (a ball of fire goes on as the smoke it turned into: its book slows when the last of the red is gone, and stops before its top leaves the picture)
            if p.book == BALL { if p.frame >= EMBER { p.old += dt; } p.clock += dt * p.rate * if p.frame >= EMBER { 0.16 } else { 1.0 }; let want = times[(p.first as usize).min(FRAMES - 1)] + p.clock; let mut f = p.frame as usize; while f < HOLD && times[f + 1] <= want { f += 1; } p.frame = if f < HOLD { f as f32 + ((want - times[f]) / (times[f + 1] - times[f]).max(1e-4)).clamp(0.0, 0.999) } else { HOLD as f32 }; }
            else if p.book == SMOKE { let k = 1.0 - (-p.age * p.rate * 2.2 / p.life.min(9.0)).exp(); p.frame = p.first + ((FRAMES - 2) as f32 - p.first) * k.min(1.0); }
            // (its foot on the ground, not in it)
            if p.floor.is_finite() && p.book != GLOW { let r = self.half(&p) * 0.55; if p.p[1] < p.floor + r { let up = p.floor + r - p.p[1]; p.p[1] += up * (1.0 - (-6.0 * dt).exp()); if p.v[1] < 0.0 { p.v[1] = 0.0; } } }
            self.puffs[i] = p; i += 1;
        }
    }
    /// half of how high a puff is drawn (m)
    #[inline] fn half(&self, p: &Puff) -> f32 {
        if p.book == GLOW { return p.size; }
        let w = &self.books[p.book as usize][1]; let f = (p.frame as usize).min(FRAMES - 2); let k = p.frame - f as f32; let wide = w[f] + (w[f + 1] - w[f]) * k;
        // (smoke keeps growing after its book has stopped: quickly at first, then ever slower)
        wide * 0.5 * p.size * if p.book == SMOKE { 1.0 + p.grow * (1.0 - (-p.age * 0.55).exp()) * 0.55 + p.grow * 0.045 * p.age.min(30.0).powf(0.75) } else if p.book == BALL { 1.0 + 0.17 * p.old.powf(0.72) } else { 1.0 }
    }
    fn throw(&mut self, dt: f32) {
        let wind = self.wind; let t = self.t; let mut i = 0;
        while i < self.sparks.len() {
            let mut s = self.sparks[i]; s.age += dt; if s.age >= s.life { self.sparks.swap_remove(i); continue; }
            if s.ember { let k = 1.0 - (-1.6 * dt).exp(); let e = s.wide * 9000.0; s.v[0] += (wind[0] + 1.6 * sway(t * 1.9, e) - s.v[0]) * k; s.v[2] += (wind[1] + 1.6 * sway(t * 1.7, e + 2.0) - s.v[2]) * k; s.v[1] += (1.7 * (1.0 - s.age / s.life) + 0.9 * sway(t * 2.3, e + 4.0) - 0.5 - s.v[1]) * k; }
            else { s.v[1] -= 9.81 * dt; let k = (-0.7 * dt).exp(); s.v = [s.v[0] * k, s.v[1] * k, s.v[2] * k]; }
            s.p = add(s.p, s.v, dt);
            if s.p[1] < s.floor + 0.012 { s.p[1] = s.floor + 0.012; if s.v[1] < 0.0 { let j = 1.0 + 0.5 * self.rng.s(); s.v[1] *= -0.42 * j; s.v[0] = s.v[0] * 0.66 + self.rng.s() * 0.4; s.v[2] = s.v[2] * 0.66 + self.rng.s() * 0.4; s.hops += 1; } }
            self.sparks[i] = s; i += 1;
        }
    }
    fn tumble(&mut self, dt: f32) {
        let mut any = false;
        for i in 0..self.bits.len() {
            let mut b = self.bits[i]; if b.still { continue; } any = true;
            b.v[1] -= 9.81 * dt; let k = (-0.22 * dt).exp(); b.v = [b.v[0] * k, b.v[1] * k, b.v[2] * k]; b.p = add(b.p, b.v, dt); b.hot = (b.hot - dt * 0.3).max(0.0);
            let [x, y, z, w] = b.q; let h = 0.5 * dt; let [a, c, d] = b.w; let q = [x + h * (a * w + c * z - d * y), y + h * (c * w + d * x - a * z), z + h * (d * w + a * y - c * x), w - h * (a * x + c * y + d * z)]; let l = (q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3]).sqrt(); b.q = [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
            if !b.deck && b.p[1] < b.floor + 2.0 { b.floor = self.land(b.p[0], b.p[2]); }
            let rest = b.floor + b.size[1] * 0.5 + 0.005;
            if b.p[1] < rest { b.p[1] = rest; if b.v[1] < -1.2 { b.v = [b.v[0] * 0.55 + self.rng.s() * 0.6, -b.v[1] * 0.26, b.v[2] * 0.55 + self.rng.s() * 0.6]; b.w = [b.w[0] * 0.5 + self.rng.s() * 3.0, b.w[1] * 0.5, b.w[2] * 0.5 + self.rng.s() * 3.0]; if b.hot > 0.3 { let (p, v, f) = (b.p, b.v, b.floor); self.strike(p, [v[0], 0.0, v[2]], 0.12, f); } }
                else { b.v = [b.v[0] * 0.9, 0.0, b.v[2] * 0.9];
                    // (down on its flat side)
                    let yaw = (2.0 * (b.q[3] * b.q[1] + b.q[0] * b.q[2])).atan2(1.0 - 2.0 * (b.q[1] * b.q[1] + b.q[0] * b.q[0])); let k = 1.0 - (-14.0 * dt).exp(); let to = [0.0, (yaw * 0.5).sin(), 0.0, (yaw * 0.5).cos()]; let s = if b.q[1] * to[1] + b.q[3] * to[3] < 0.0 { -1.0 } else { 1.0 }; for e in 0..4 { b.q[e] += (to[e] * s - b.q[e]) * k; } let l = b.q.iter().map(|v| v * v).sum::<f32>().sqrt(); for v in &mut b.q { *v /= l; } b.w = [0.0; 3];
                    if len(b.v) < 0.15 && b.q[0].abs() + b.q[2].abs() < 0.03 { b.still = true; } } }
            if b.trail > 0.0 { b.trail -= dt; b.owed += dt * 24.0 * self.rate; while b.owed > 1.0 { b.owed -= 1.0; let back = self.rng.f() * dt; let (life, first) = (self.rng.r(0.6, 1.3), self.rng.r(6.0, 16.0)); let sp = len(b.v).max(0.1); let mut q = self.puff(SMOKE, add(b.p, b.v, -back), [b.v[0] * 0.12, b.v[1] * 0.12 + 0.2, b.v[2] * 0.12], 0.07 + b.size[0] * 0.16, life); q.grow = 2.6; q.drag = 2.6; q.lift = 0.5; q.way = [b.v[0] / sp, b.v[1] / sp, b.v[2] / sp]; q.long = (sp / 24.0 / 0.35).min(1.8); q.thick = 0.3; q.col = [0.13, 0.12, 0.115]; q.first = first; q.floor = b.floor; q.deck = b.deck; self.put(q, 0.6); } }
            self.bits[i] = b; self.place(i);
        }
        if any { self.out[o::BITS_MOVED] = 1.0; } self.out[o::BITS] = self.bits.len() as f64;
    }
    fn place(&mut self, i: usize) {
        let b = &self.bits[i]; let [x, y, z, w] = b.q; let s = b.size;
        let c = [1.0 - 2.0 * (y * y + z * z), 2.0 * (x * y + z * w), 2.0 * (x * z - y * w), 2.0 * (x * y - z * w), 1.0 - 2.0 * (x * x + z * z), 2.0 * (y * z + x * w), 2.0 * (x * z + y * w), 2.0 * (y * z - x * w), 1.0 - 2.0 * (x * x + y * y)];
        self.bdraw[i * BIT..][..BIT].copy_from_slice(&[c[0] * s[0], c[1] * s[0], c[2] * s[0], 0.0, c[3] * s[1], c[4] * s[1], c[5] * s[1], 0.0, c[6] * s[2], c[7] * s[2], c[8] * s[2], 0.0, b.p[0], b.p[1], b.p[2], 1.0]);
    }

    // ------------------------------------------------------------------ light
    /// what glows: the fires, and each explosion while its balls burn
    fn glow_list(&mut self) {
        self.glows.clear(); let t = self.t;
        for (n, c) in self.cars.iter().enumerate() { let Some(c) = c else { continue }; if c.fire < 0.03 { continue; } let m = c.m; let h = c.b[4] - c.b[1]; let full = smooth(0.3, 0.75, c.fire); let x = (c.b[3] - (c.b[3] - c.b[0]) * (0.18 + 0.2 * full), c.b[1] + h * 1.05); self.glows.push([m[0] * x.0 + m[4] * x.1 + m[12], m[1] * x.0 + m[5] * x.1 + m[13] + 0.35 * c.fire, m[2] * x.0 + m[6] * x.1 + m[14], c.fire.powf(1.2) * (1.0 + 0.2 * sway(t * 4.3, n as f32) + 0.1 * sway(t * 9.7, n as f32 + 2.0))]); }
        for b in &self.blasts { let s = (1.0 - smooth(0.0, 1.35 * b.k.sqrt(), b.t)).powf(1.5); let pow = b.s.powf(0.7) * (10.0 * s * (1.0 + 0.15 * sway(t * 11.0, 3.0)) + 13.0 * b.flash); if pow > 0.05 { self.glows.push([b.p[0], b.p[1] + (1.2 + 3.0 * b.t) * b.k, b.p[2], pow]); } }
        for d in &self.pools { let k = (d.left / d.whole * 2.5).min(1.0); self.glows.push([d.p[0], d.p[1] + d.wide * 0.7, d.p[2], 0.45 * d.wide * d.wide * k * (1.0 + 0.25 * sway(t * 5.1, d.seed))]); }
    }
    /// how much of the sun and the sky gets to each puff through the others, a part of them a frame; and the fires' light on it
    fn shade(&mut self, dt: f32) {
        let n = self.puffs.len(); if n == 0 { return; }
        let sun = self.sun; let part = (n / 96 + 1).min(8); let ease = 1.0 - (-dt * 7.0).exp();
        for i in 0..n {
            let young = self.puffs[i].age < dt * 1.5;
            if (i + self.turn) % part == 0 || young {
                let p = self.puffs[i].p; let (mut a, mut b) = (0f32, 0f32);
                for (j, q) in self.puffs.iter().enumerate() {
                    if j == i || q.book == GLOW { continue; } let d = sub(q.p, p); let r = q.reach; let r2 = r * r; let k = q.dense;
                    let s = dot(d, sun); if s > 0.0 { let e = dot(d, d) - s * s; if e < r2 { let f = 1.0 - e / r2; a += k * f * (s / r).min(1.0); } }
                    if d[1] > 0.0 { let e = d[0] * d[0] + d[2] * d[2]; if e < r2 { let f = 1.0 - e / r2; b += k * f * (d[1] / r).min(1.0); } }
                }
                // (sky comes from all over, not from straight up alone: it is never all shut out)
                let (s, k) = ((-a * 1.1).exp() * 0.95 + 0.05, (-b * 0.55).exp() * 0.75 + 0.25); let p = &mut self.puffs[i]; p.sun_to = s; p.sky_to = k; if young { p.sun = s; p.sky = k; }
                let mut f = [0f32; 3]; let mut g = 0f32; let me = p.p; for l in &self.glows { let d = [l[0] - me[0], l[1] - me[1], l[2] - me[2]]; let d2 = dot(d, d) + 0.7; let e = l[3] / d2; let q = e / d2.sqrt(); f = add(f, d, q); g += e; } p.fire = f; p.glow = g;
            }
            let p = &mut self.puffs[i]; p.sun += (p.sun_to - p.sun) * ease; p.sky += (p.sky_to - p.sky) * ease;
        }
        // two puffs a frame are asked about the lamps near them
        let mut k = 0; for s in 0..ASKS { let i = (self.ask_at + s) % n; self.asked[s] = i; let p = self.puffs[i].p; self.ask[s * 3..s * 3 + 3].copy_from_slice(&[p[0], p[1], p[2]]); k += 1; } self.ask_at = (self.ask_at + ASKS) % n; self.out[o::ASKS] = k as f64;
    }
    fn light_list(&mut self) {
        // the brightest few, as the light system takes them
        let mut at = 0; let g = &mut self.glows; g.sort_unstable_by(|a, b| b[3].total_cmp(&a[3]));
        for l in g.iter().take(LIGHTS) { if l[3] < 0.03 { break; } let c = l[3] * 560.0 * self.eye_in[19]; let big = l[3] > 3.0; let r = &mut self.lights[at * LIGHT..][..LIGHT]; r.fill(0.0);
            r[0] = (l[0] as f64 + self.ox) as f32; r[1] = l[1]; r[2] = (l[2] as f64 + self.oz) as f32; r[3] = (9.0 + 16.0 * l[3].powf(0.35)).min(70.0); r[7] = -2.0; r[8] = c * 1.75; r[9] = c * if big { 0.86 } else { 0.74 }; r[10] = c * if big { 0.3 } else { 0.18 }; r[12] = 0.5 + 0.4 * l[3].min(4.0); r[14] = 16.0; r[15] = 260.0; at += 1; }
        self.out[o::LIGHTS] = at as f64;
    }

    // ------------------------------------------------------------------ the lists
    fn picture(&mut self, e: &Eye) {
        self.list.clear(); self.order.clear(); let mut rect = [1f32, 1.0, -1.0, -1.0]; let t = self.t; let room = self.draw.len() / PUFF;
        for i in 0..self.puffs.len() {
            let p = self.puffs[i]; let h = self.half(&p); let k = p.age / p.life; let up = if p.book == BALL { let w = &self.books[0][2]; let f = (p.frame as usize).min(FRAMES - 2); (w[f] + (w[f + 1] - w[f]) * (p.frame - f as f32)) * p.size * 0.35 } else { 0.0 };
            // how thick and how worn: in over a moment, then worn away from its thin parts on
            let (a, wear) = match p.book { GLOW => ((1.0 - k).powi(2), 0.0), BALL => (p.thick * smooth(0.0, if p.first > 20.0 { 0.35 } else { 0.03 }, p.age) * (1.0 - smooth(0.4, 1.0, k)) / (1.0 + 0.016 * p.old), 0.3 * smooth(0.3, 1.0, k)), _ => { let thin = 1.0 / (1.0 + 0.02 * p.age * p.grow); (p.thick * smooth(0.0, 0.1 + 0.014 * p.life, p.age) * (1.0 - smooth(0.45, 1.0, k)) * thin.max(0.35), 0.3 * smooth(0.3, 1.0, k)) } };
            // (what its neighbours are shaded by: how far it reaches, and how thick it is)
            self.puffs[i].reach = h * 0.72; self.puffs[i].dense = a * match p.book { GLOW => 0.0, BALL => 0.9, _ => 1.0 };
            let c = [p.p[0], p.p[1] + up, p.p[2]]; let far = smooth(0.35, (h * 0.9).clamp(1.2, 7.0), dot(sub(c, e.p), e.f));
            let (mut tall, mut turn) = (h, (p.roll.cos(), p.roll.sin()));
            if p.long > 0.0 { let (x, y) = (dot(p.way, e.r), dot(p.way, e.u)); let l = (x * x + y * y).sqrt(); if l > 0.05 { let m = l.min(1.0); tall = h * (1.0 + p.long * m); turn = (y / l, -x / l); } }
            self.show(e, &mut rect, c, tall, h * p.mirror, turn, [p.frame, a * far, p.heat * if p.book == GLOW { 1.0 } else { smooth(0.0, 0.02, p.age) }, wear], [p.sun, p.sky, p.glow, rgb(p.col)], [p.fire[0], p.fire[1], p.fire[2], p.book as f32 + p.lamp.clamp(0.0, 0.99)]);
        }
        // ---- flames that stand on something
        for n in 0..VEH { let Some(c) = self.cars[n] else { continue }; if c.fire < 0.03 { continue; } self.flames(e, &mut rect, &c, n); }
        for k in 0..self.pools.len() { let d = self.pools[k]; let s = (d.left / d.whole * 3.0).min(1.0) * (0.5 + 0.5 * ((d.whole - d.left) * 3.0).min(1.0)); let many = (1.5 + d.wide * 1.8).min(6.0) as usize;
            for i in 0..many { let a = d.seed + i as f32 * 2.4; let q = if many > 1 { d.wide * 0.34 * ((i as f32 + 0.5) / many as f32).sqrt() } else { 0.0 }; let h = d.wide.powf(0.75) * 0.62 * s * (0.85 + 0.3 * sway(t * 0.9, a)) * (1.0 - 0.3 * i as f32 / many as f32); self.tongue(e, &mut rect, [d.p[0] + a.cos() * q, d.p[1] - 0.02, d.p[2] + a.sin() * q], h, 1.15, a, [self.wind[0], self.wind[1]], 0.95); } }
        // from back to front
        self.order.sort_unstable_by(|a, b| b.0.total_cmp(&a.0));
        let n = self.order.len().min(room); for (k, (_, i)) in self.order.iter().take(n).enumerate() { self.draw[k * PUFF..][..PUFF].copy_from_slice(&self.list[*i as usize]); }
        self.out[o::PUFFS] = n as f64; self.out[o::X0] = rect[0] as f64; self.out[o::Y0] = rect[1] as f64; self.out[o::X1] = rect[2] as f64; self.out[o::Y1] = rect[3] as f64;
        let n = self.sparks.len(); for (i, s) in self.sparks.iter().enumerate() { let k = s.age / s.life; let f = if s.ember { (1.0 - k).powf(0.7) * (0.65 + 0.5 * sway(t * 7.0, s.wide * 5000.0)) } else { (1.0 - k * k) * if s.hops > 0 { 0.75 } else { 1.0 } }; self.sdraw[i * SPARK..][..SPARK].copy_from_slice(&[s.p[0], s.p[1], s.p[2], s.wide, s.v[0], s.v[1], s.v[2], (s.heat * f).max(0.0)]); } self.out[o::SPARKS] = n as f64;
    }
    /// the flames on a vehicle: round the bay, then out of the windows and up over the roof
    fn flames(&mut self, e: &Eye, rect: &mut [f32; 4], c: &Car, n: usize) {
        let m = c.m; let b = c.b; let (l, h, wd) = (b[3] - b[0], b[4] - b[1], b[5] - b[2]); let t = self.t; let full = smooth(0.3, 0.75, c.fire); let bay = smooth(0.02, 0.3, c.fire) * (1.0 - 0.15 * full); let open = (c.hl[hl::OFF] as u32) & 1 == 1; let dying = 1.0 - 0.5 * smooth(0.6, 1.0, c.hl[hl::BURNT]) * (1.0 - c.fire);
        let air = [self.wind[0] - c.v[0], self.wind[1] - c.v[2]]; let w = |p: V3| [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
        let s = n as f32 * 13.7; let top = b[1] + h * 0.6;
        // (where it gets out: the bay open, all over it; shut, along its edges)
        const BAY: [(f32, f32, f32); 6] = [(0.19, 0.0, 1.0), (0.27, 0.26, 0.8), (0.27, -0.24, 0.85), (0.13, 0.27, 0.55), (0.11, -0.29, 0.6), (0.05, 0.05, 0.5)];
        for (i, (x, z, k)) in BAY.iter().enumerate() { let g = bay * k * dying * (0.8 + 0.35 * sway(t * 0.8, s + i as f32 * 1.9)); if g < 0.05 { continue; } let y = if open { top - h * 0.12 } else { top - 0.03 }; let p = w([b[3] - l * x, y, wd * z]); self.tongue(e, rect, p, (0.3 + 0.95 * g) * (h / 1.45), 1.0 + 0.3 * g, s + i as f32 * 3.1, air, g.min(1.0)); }
        const CAB: [(f32, f32, f32, f32); 7] = [(0.52, 0.0, 0.9, 1.0), (0.5, 0.46, 0.7, 0.75), (0.5, -0.46, 0.7, 0.8), (0.34, 0.45, 0.7, 0.7), (0.34, -0.45, 0.7, 0.65), (0.64, 0.1, 0.66, 0.8), (0.22, -0.05, 0.68, 0.7)];
        for (i, (x, z, y, k)) in CAB.iter().enumerate() { let g = full * k * dying * (0.8 + 0.4 * sway(t * 0.7, s + 20.0 + i as f32 * 2.3)); if g < 0.05 { continue; } let p = w([b[0] + l * x, b[1] + h * y, wd * z]); self.tongue(e, rect, p, (0.35 + 1.15 * g) * (h / 1.45), 1.05, s + 9.0 + i as f32 * 2.7, air, g.min(1.0)); }
        // (oil and rubber burning under it)
        for i in 0..6 { let g = smooth(0.5, 0.95, c.fire) * (0.55 + 0.4 * sway(t * 0.8, s + 40.0 + i as f32 * 1.3)); if g < 0.1 { continue; } let p = w([b[0] + l * [0.17, 0.23, 0.79, 0.84, 0.55, 0.42][i], b[1] + [0.1, 0.05, 0.1, 0.05, 0.0, 0.0][i], wd * [0.44, 0.47, -0.44, 0.46, 0.4, -0.42][i]]); self.tongue(e, rect, p, [0.34, 0.2, 0.34, 0.24, 0.16, 0.16][i] * (0.5 + 1.1 * g), [1.1, 1.7, 1.1, 1.6, 2.6, 2.6][i], s + 30.0 + i as f32 * 1.7, air, g); }
    }
    /// one flame: its foot, half its height, how wide for it, which of the dance it is at, the air it leans with
    #[allow(clippy::too_many_arguments)]
    fn tongue(&mut self, e: &Eye, rect: &mut [f32; 4], foot: V3, half: f32, wide: f32, seed: f32, air: [f32; 2], bright: f32) {
        if half < 0.03 { return; }
        let rise = 2.2 + 1.6 * half.sqrt(); let lean = [(air[0] / rise).clamp(-1.6, 1.6), 1.0, (air[1] / rise).clamp(-1.6, 1.6)]; let l = len(lean); let ax = [lean[0] / l, lean[1] / l, lean[2] / l];
        let c = add(foot, ax, half); let d = sub(e.p, c); let dl = len(d).max(0.05); let to = [d[0] / dl, d[1] / dl, d[2] / dl];
        // seen along its own length it is as round as it is wide
        let (r, u) = (dot(ax, e.r), dot(ax, e.u)); let flat = (r * r + u * u).sqrt(); let (cs, sn) = if flat > 0.05 { (u / flat, -r / flat) } else { (1.0, 0.0) }; let side = (1.0 - dot(ax, to).powi(2)).max(0.0).sqrt(); let w = half * wide * 0.667; let h = half * side + w * (1.0 - side);
        // (each at its own pace, small ones quicker)
        let frame = (self.t * (26.0 / (0.7 + 0.5 * half)).min(40.0) + seed * 17.3).rem_euclid(FRAMES as f32); let far = smooth(0.3, 1.1 + half, dot(sub(c, e.p), e.f));
        let mirror = if (seed * 7.77).fract() < 0.5 { -1.0 } else { 1.0 };
        self.show(e, rect, c, h, w * mirror, (cs, sn), [frame, far, 0.75 + 0.35 * bright, 0.0], [1.0, 1.0, 0.0, 0.0], [0.0, 0.0, 0.0, FLAME as f32]);
    }
    /// one put in the list, if the eye has it in view
    #[allow(clippy::too_many_arguments)]
    fn show(&mut self, e: &Eye, rect: &mut [f32; 4], c: V3, h: f32, w: f32, turn: (f32, f32), mut a: [f32; 4], b: [f32; 4], f: [f32; 4]) {
        if a[1] < 0.006 || self.list.len() >= self.list.capacity() { return; }
        let d = sub(c, e.p); let z = dot(d, e.f); let r = (h * h + w * w).sqrt(); if z < 0.12 { return; }
        let (x, y) = (dot(d, e.r), dot(d, e.u)); let (sx, sy) = (z * e.tx, z * e.ty); if x - r > sx || -x - r > sx || y - r > sy || -y - r > sy { return; }
        // (a puff that covers much of the picture and is hardly there costs as much as a thick one: it goes, and fades on the way)
        if f[3] < FLAME as f32 { let over = (h * w.abs() / (sx * sy)).min(1.0); a[1] *= smooth(0.06, 0.2, a[1] / over.max(1e-3)); if a[1] < 0.006 { return; } }
        rect[0] = rect[0].min((x - r) / sx); rect[1] = rect[1].min((y - r) / sy); rect[2] = rect[2].max((x + r) / sx); rect[3] = rect[3].max((y + r) / sy);
        // (a flame stands before the smoke that hangs about it)
        let near = if f[3] >= FLAME as f32 && f[3] < GLOW as f32 { 0.3 } else if f[3] >= GLOW as f32 { 2.0 } else { 0.0 };
        self.order.push((z - near, self.list.len() as u32));
        self.list.push([c[0], c[1], c[2], h, turn.0, turn.1, w, 0.0, a[0], a[1], a[2], a[3], b[0], b[1], b[2], b[3], f[0], f[1], f[2], f[3]]);
    }
}
