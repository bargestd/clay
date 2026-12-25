//! What lives under the water, in the place worker (src/gen/place/seaLife.ts hands over): the editor's Sea life areas, each laid out once
//! from its numbers and its seed; the layer everywhere else under the water, whose cells of rock, plants and fish are dealt from seeded
//! rules as the camera comes near and kept in a bounded cache; and, an ask at a time as the camera moves, which plants and rocks are drawn
//! at which level of detail and which groups of fish, laid side by side in one block of numbers for the page.
//!
//! It was TypeScript until 24 Dec 2026 (seaLife.ts, seaAmbient.ts, seaLayout.ts) and lays out and chooses the same, to the bit, when it is
//! asked to by the old rules (tools/sea/lifecheck.mjs). What the page asks for now goes further: a kind's levels end by its size, only what
//! is inside the view's four sides is sent, a shoal goes to the near model only when it may be near, and from over the water only what can
//! be seen down through it is. (25 Dec 2026: which model a fish is drawn with goes by the fish, where it swims at the page's clock and how
//! many pixels long it is there, of the four levels each kind has.)
//!
//! The ground and the water are other kernels' and the worker's own (`Env`): asked a place at a time, only while a cell is made. Sines and
//! powers are the browser's own, so that a cell is the same one it always was.
use crate::heard::splash_heard;
use crate::js;
use std::collections::{HashMap, VecDeque};
use std::hash::{BuildHasherDefault, Hasher};
use std::rc::Rc;
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
extern "C" {
    #[wasm_bindgen(js_namespace = Math)]
    fn sin(x: f64) -> f64;
    #[wasm_bindgen(js_namespace = Math)]
    fn cos(x: f64) -> f64;
    #[wasm_bindgen(js_namespace = Math)]
    fn pow(x: f64, y: f64) -> f64;
    #[wasm_bindgen(js_namespace = Math)]
    fn atan2(y: f64, x: f64) -> f64;
    #[wasm_bindgen(js_namespace = Math)]
    fn cbrt(x: f64) -> f64;
    #[wasm_bindgen(js_namespace = performance)]
    fn now() -> f64;
    /// the ground and the water at a place (x, y north): seaAmbient.ts ENV
    pub type Env;
    #[wasm_bindgen(method, structural)]
    fn height(this: &Env, x: f64, y: f64) -> f64;
    /// the water's surface there (NaN: none); `kind` is then that water's: 0 the sea, 1 inland
    #[wasm_bindgen(method, structural)]
    fn water(this: &Env, x: f64, y: f64) -> f64;
    #[wasm_bindgen(method, structural, getter)]
    fn kind(this: &Env) -> f64;
}
/// the bed and the water a group of fish is put in: the page's (`Env`), or a river's as it was just built (river_life.rs)
pub(crate) trait Place {
    /// the bed's height at (x, y north); the water's level there (NaN: none), and which water that is (0 the sea, 1 inland)
    fn height(&self, x: f64, y: f64) -> f64;
    fn water(&self, x: f64, y: f64) -> f64;
    fn kind(&self) -> f64;
}
impl Place for Env {
    fn height(&self, x: f64, y: f64) -> f64 { Env::height(self, x, y) }
    fn water(&self, x: f64, y: f64) -> f64 { Env::water(self, x, y) }
    fn kind(&self) -> f64 { Env::kind(self) }
}

const PI: f64 = std::f64::consts::PI;
/// the numbers of a plant, a fish, a rock's foot (src/render/seaLife/species.ts SEA_INST, FISH_INST; a foot: x, y north, its radius, which
/// of FORMS, its base's height, its size, turn and stretch)
const PLANT: usize = 8;
const FISH: usize = 16;
const FOOT: usize = 8;
const LEVELS: usize = 3;
/// the rows a kind of fish has in what is sent, a level of detail each
const SWUM: usize = 4;
/// a kind's row of numbers as seaLife.ts gives it, and a fish's
const PLANT_ROW: usize = 22;
const FISH_ROW: usize = 22;
/// what is changed of a kind in the editor: whether, how many, how big, its depths its own, its colour its own
const SET_ROW: usize = 5;
const SEED: u32 = 0x5ea1f00d;
/// the cells' sides (m), and the plants a 100 m² of the best bed (species.ts AMB_CELL, AMB_FISH_CELL, AMB_DENSITY)
const CELL: f64 = 32.0;
const FISH_CELL: f64 = 128.0;
const DENSITY: f64 = 70.0;
/// the areas' grid (m), and the most plants an area has
const GRID: f64 = 16.0;
const AREA_MAX: f64 = 60000.0;
/// the most cells kept beyond those in the window (rock, plants, fish)
const KEEP: [usize; 3] = [1600, 420, 64];
const CHASE_P: f64 = 0.3;
/// a formation this long or more (m) is drawn to this many times the plants' range: a landmark
const LANDMARK: f64 = 8.0;
const ROCK_REACH: f64 = 1.35;
/// what of the new choice is on (seaLife.ts RULES)
const SIZES: u32 = 1;
const PLANES: u32 = 2;
const SPLIT: u32 = 4;
/// the block's first numbers: how many of each kind at each level, then how many fish of each species at each of SWUM levels
pub const HEAD: usize = 192;
/// from over the water, what stands lower than this under it (m) is only seen where the look goes down by more than this for each metre it
/// goes along: the sea hands its floor over from there on (src/render/gpuocean/vendor/shaders/ocean.wgsl fsMain, `hand`, whose 0.1 this
/// is; its other half is the knee-deep water, which this many metres are well clear of)
const HANDS: f64 = 0.1;
const SHOAL: f64 = 2.0;
/// a fish that is to leap is sent so long before it starts (s): the page may ask no oftener than every 1.3 s
const SOON: f64 = 1.6;

// ------------------------------------------------------------------ small things

/// core/hash.ts hash32
#[inline]
pub(crate) fn hash32(mut x: u32) -> u32 { x ^= x >> 16; x = x.wrapping_mul(0x7feb352d); x ^= x >> 15; x = x.wrapping_mul(0x846ca68b); x ^ (x >> 16) }
/// a whole number as JavaScript's integer sums take it
#[inline]
fn int(x: f64) -> u32 { x as i64 as u32 }
#[inline]
fn mul(x: i32, k: u32) -> u32 { (x as u32).wrapping_mul(k) }
#[inline]
fn key(i: i32, j: i32) -> u32 { ((i.wrapping_add(32768)) as u32).wrapping_mul(65536).wrapping_add(j.wrapping_add(32768) as u32) }

/// a seeded stream of numbers 0..1 (seaLayout.ts seeded); or a half, always
pub(crate) struct Rnd { state: u32, half: bool }
impl Rnd {
    pub(crate) fn new(seed: u32) -> Rnd { Rnd { state: if seed == 0 { 1 } else { seed }, half: false } }
    fn half() -> Rnd { Rnd { state: 1, half: true } }
    #[inline]
    pub(crate) fn next(&mut self) -> f64 {
        if self.half { return 0.5; }
        self.state = hash32(self.state.wrapping_add(0x9e3779b9));
        (self.state & 0xffffff) as f64 / 16777216.0
    }
}

/// a smooth noise 0..1 (value noise on a lattice, smoothstepped), seeded
#[inline]
fn vnoise(x: f64, y: f64, seed: u32) -> f64 {
    let (i, j) = (x.floor(), y.floor());
    let (fx, fy) = (x - i, y - j);
    let (u, v) = (fx * fx * (3.0 - 2.0 * fx), fy * fy * (3.0 - 2.0 * fy));
    let (a0, a1) = (int(i).wrapping_mul(0x27d4eb2d), int(i + 1.0).wrapping_mul(0x27d4eb2d));
    let (b0, b1) = (int(j).wrapping_mul(0x165667b1), int(j + 1.0).wrapping_mul(0x165667b1));
    let h = |a: u32, b: u32| hash32(a ^ b ^ seed) as f64 / 4294967296.0;
    (h(a0, b0) * (1.0 - u) + h(a1, b0) * u) * (1.0 - v) + (h(a0, b1) * (1.0 - u) + h(a1, b1) * u) * v
}
#[inline]
fn smooth(a: f64, b: f64, x: f64) -> f64 { let t = js::min(1.0, js::max(0.0, (x - a) / (b - a))); t * t * (3.0 - 2.0 * t) }

/// the reef field at a point (0 sand .. 1 the heart of a reef): where the coast's rock runs out under the sea, in patches some tens of
/// metres across, ragged
fn reef_at(x: f64, y: f64) -> f64 { vnoise(x / 120.0, y / 120.0, SEED ^ 0x77) * 0.65 + vnoise(x / 38.0, y / 38.0, SEED ^ 0x99) * 0.35 }
/// the seagrass (or tape grass) meadows (0 bare sand .. 1 a meadow), their edges soft over a few metres
fn meadow_at(x: f64, y: f64) -> f64 { smooth(0.52, 0.64, vnoise(x / 48.0, y / 48.0, SEED ^ 0x3a) * 0.72 + vnoise(x / 13.0, y / 13.0, SEED ^ 0x3b) * 0.28) }
/// the two fields, for the look-dev tools (seaAmbient.ts seaHabitat)
#[wasm_bindgen]
pub fn life_reef(x: f64, y: f64) -> f64 { reef_at(x, y) }
#[wasm_bindgen]
pub fn life_meadow(x: f64, y: f64) -> f64 { meadow_at(x, y) }

/// an area's bed: its rocky patches (0 sand .. 1 rock), tens of metres across, ragged
fn rocky_at(x: f64, y: f64, seed: u32) -> f64 { smooth(0.48, 0.62, vnoise(x / 22.0, y / 22.0, seed ^ 0x51) * 0.75 + vnoise(x / 6.0, y / 6.0, seed ^ 0x77) * 0.25) }

/// a number 0..1 of a thing's own (the `n`th of cell `k`): a changed kind is thinned by it, so fewer are always some of the more, and
/// nothing else is dealt differently for it
fn own(k: u32, n: u32, salt: u32) -> f64 { (hash32(k ^ (n + 1).wrapping_mul(0x9e3779b1) ^ salt ^ SEED) & 0xffffff) as f64 / 16777216.0 }

/// a ring of points (x, y north): its box, and whether a point is in it (geom.ts inside)
struct Ring { b: [f64; 4], p: Vec<[f64; 2]> }
impl Ring {
    fn new(p: &[f64]) -> Ring {
        let p: Vec<[f64; 2]> = p.chunks_exact(2).map(|c| [c[0], c[1]]).collect();
        let mut b = [f64::INFINITY, f64::INFINITY, f64::NEG_INFINITY, f64::NEG_INFINITY];
        for q in &p { b = [js::min(b[0], q[0]), js::min(b[1], q[1]), js::max(b[2], q[0]), js::max(b[3], q[1])]; }
        Ring { b, p }
    }
    fn holds(&self, x: f64, y: f64) -> bool {
        let mut c = false;
        let Some(mut a) = self.p.last().copied() else { return false };
        for &q in &self.p {
            if (q[1] > y) != (a[1] > y) && x < ((a[0] - q[0]) * (y - q[1])) / (a[1] - q[1]) + q[0] { c = !c; }
            a = q;
        }
        c
    }
    fn area(&self) -> f64 {
        let mut s = 0.0;
        let Some(mut a) = self.p.last().copied() else { return 0.0 };
        for &q in &self.p { s += (a[0] + q[0]) * (a[1] - q[1]); a = q; }
        (s / 2.0).abs()
    }
}
fn in_area(rings: &[Ring], x: f64, y: f64) -> bool { rings.iter().any(|a| x >= a.b[0] && x <= a.b[2] && y >= a.b[1] && y <= a.b[3] && a.holds(x, y)) }

/// the cells by their numbers: whole ones, a multiply spreads them
#[derive(Default)]
struct Spread(u64);
impl Hasher for Spread {
    fn finish(&self) -> u64 { self.0 }
    fn write(&mut self, b: &[u8]) { for x in b { self.0 = (self.0 ^ *x as u64).wrapping_mul(0x100000001b3); } }
    fn write_u32(&mut self, x: u32) { let h = (x as u64).wrapping_mul(0x9e3779b97f4a7c15); self.0 = h ^ (h >> 29); }
}
type Cells<T> = HashMap<u32, T, BuildHasherDefault<Spread>>;

// ------------------------------------------------------------------ the kinds

#[derive(Clone)]
struct Plant { depth: [f64; 4], size: [f64; 2], rock: f64, sway: f64, water: f64, formation: bool, ambient: f64, reach: f64, high: f64, square: bool, loose: bool, colours: Vec<u32> }
#[derive(Clone)]
pub(crate) struct Kind {
    len: [f64; 2], shoal: f64, spacing: f64, speed: f64, wander: [f64; 2], water: f64, bottom: bool, alone: bool, depth: [f64; 2], over: [f64; 2], pub(crate) group: [f64; 2],
    /// how likely a group of it is in a cell where it can live; whether it keeps by the rock; a predator's rose, how far out it turns, and
    /// its speed through the ball
    odds: f64, by_rock: bool, rose: f64, dash: f64,
    /// whether it keeps just under the surface
    surface: bool,
    /// how high it leaps out of the water (m; 0: it does not), and how often a fish does (s)
    leap: [f64; 2],
}
/// the kinds' numbers, as they were made or as the editor has them (src/gen/place/seaKinds.ts)
#[derive(Clone)]
pub(crate) struct Kinds { plants: Vec<Plant>, pub(crate) fish: Vec<Kind> }
impl Kinds {
    pub(crate) fn read(p: &[f64], f: &[f64]) -> Kinds {
        Kinds {
            plants: p.chunks_exact(PLANT_ROW).map(|r| Plant { depth: [r[0], r[1], r[2], r[3]], size: [r[4], r[5]], rock: r[6], sway: r[7], water: r[8], formation: r[9] > 0.0, ambient: r[10], reach: r[11],
                high: r[12], square: r[13] > 0.0, loose: r[21] > 0.0, colours: r[15..15 + r[14] as usize].iter().map(|c| *c as u32).collect() }).collect(),
            fish: f.chunks_exact(FISH_ROW).map(|r| Kind { len: [r[0], r[1]], shoal: r[2], spacing: r[3], speed: r[4], wander: [r[5], r[6]], water: r[7], bottom: r[8] == 1.0, alone: r[8] == 2.0, depth: [r[9], r[10]],
                over: [r[11], r[12]], group: [r[13], r[14]], odds: r[15], by_rock: r[16] > 0.0, rose: r[17], dash: r[18], surface: r[19] > 0.0, leap: [r[20], r[21]] }).collect(),
        }
    }
}
/// a kind that was changed: how many and how big against as made, whether its depths or its colour are its own now
#[derive(Clone, Copy)]
struct Set { many: f64, size: f64, depth: bool, colour: bool }
fn sets(r: &[f64]) -> Vec<Option<Set>> { r.chunks_exact(SET_ROW).map(|r| (r[0] > 0.0).then_some(Set { many: r[1], size: r[2], depth: r[3] > 0.0, colour: r[4] > 0.0 })).collect() }

/// what every layout reads
struct Rules {
    made: Kinds, kinds: Kinds,
    plant_set: Vec<Option<Set>>, fish_set: Vec<Option<Set>>,
    /// what is changed: a formation, a plant or loose rock, a fish
    rocks: bool, plants: bool, fish: bool,
    /// the formations (outcrop, ledge, boulders), the predators of a chase (white, hammerhead, marlin, tuna) and its bait
    forms: [usize; 3], preds: [usize; 4], baits: [usize; 3],
    /// each formation's top over a grid (reefrock.rs TOPS), far down everywhere till its model is made
    tops: [Vec<f32>; 3],
    /// the kinds that grow on rock, and on sand
    on_rock: Vec<bool>, on_sand: Vec<bool>,
    /// a colour's eighth of a number as light
    lin: Vec<f64>,
    /// round a circle in ten and in twelve; and the four points round a formation's middle
    ten: Vec<[f64; 2]>, twelve: Vec<[f64; 2]>, four: [[f64; 2]; 4],
    /// the turn of a sea fan square to the surge
    fan: f64,
    /// the editor's areas shown: the layer everywhere keeps out of them
    rings: Vec<Ring>,
}

/// the numbers a plant or a rock is laid out as: x, y, z (three.js), turn, size (m), stretch, phase, colour
type Laid = [f64; PLANT];

/// round a circle in `n`
pub(crate) fn circle(n: usize) -> Vec<[f64; 2]> { (0..n).map(|a| { let t = (a as f64 / n as f64) * PI * 2.0; [cos(t), sin(t)] }).collect() }
/// a colour's eighth of a number as light
pub(crate) fn lin_table() -> Vec<f64> { (0..256).map(|c| { let s = c as f64 / 255.0; if s <= 0.04045 { s / 12.92 } else { pow((s + 0.055) / 1.055, 2.4) } }).collect() }
/// a colour of a kind's, varied a little, as three keeps it (linear), in 24 bits
pub(crate) fn colour(lin: &[f64], hex: u32, rnd: &mut Rnd) -> f64 {
    let k = 0.82 + 0.3 * rnd.next();
    let warm = (rnd.next() - 0.5) * 0.12;
    let (r, g, b) = (lin[(hex >> 16 & 255) as usize] * k * (1.0 + warm), lin[(hex >> 8 & 255) as usize] * k, lin[(hex & 255) as usize] * k * (1.0 - warm));
    let q = |x: f64| js::round(js::min(1.0, js::max(0.0, x)) * 255.0);
    q(r) * 65536.0 + q(g) * 256.0 + q(b)
}

impl Rules {
    fn colour(&self, hex: u32, rnd: &mut Rnd) -> f64 { colour(&self.lin, hex, rnd) }
    /// a plant of a kind on the bed at (x, y north): its numbers, and how high it reaches
    fn plant(&self, p: &Plant, x: f64, y: f64, bed: f64, rnd: &mut Rnd, size: f64) -> (Laid, f64) {
        let s = if size > 0.0 { size } else { p.size[0] + (p.size[1] - p.size[0]) * pow(rnd.next(), 1.3) };
        // (a rock is sunk into the bed; a plant stands on it)
        let y_bed = bed - if p.sway == 0.0 { s * 0.08 } else { 0.04 };
        // (a sea fan grows square to the surge, give or take)
        let yaw = if p.square { self.fan + (rnd.next() - 0.5) * 0.7 } else { rnd.next() * PI * 2.0 };
        let stretch = (if p.formation { 0.8 } else { 0.85 }) + (if p.formation { 0.45 } else { 0.3 }) * rnd.next();
        let phase = rnd.next();
        let hex = p.colours[(rnd.next() * p.colours.len() as f64).floor() as usize];
        ([x, y_bed, -y, yaw, s, stretch, phase, self.colour(hex, rnd)], y_bed + s)
    }
    /// a rock formation at (x, y), `size` long, on the bed (sunk to the lowest of its middle and four points round it), its top kept under
    /// the surface; none where there is no room for it. Its foot is 0.45 of its size
    #[allow(clippy::too_many_arguments)]
    fn formation(&self, p: &Plant, x: f64, y: f64, size: f64, level: f64, env: &Env, rnd: &mut Rnd) -> Option<Laid> {
        let hr = p.high;
        let mut lo = env.height(x, y);
        let r = size * 0.35;
        for f in &self.four { lo = js::min(lo, env.height(x + f[0] * r, y + f[1] * r)); }
        // (no taller than the water over it allows: stretched as it may be, and two fifths of the water left over it. A rock whose top all but
        // reached the surface came through the troughs of the waves, and lay in the water before the eye as a flat pale patch with cut edges,
        // 24 Dec 2026)
        let room = js::min(level - 0.8 - lo, 0.6 * (level - lo)) / 1.25;
        let mut s = size;
        if s * hr > room { s = room / hr; }
        if s < p.size[0] * 0.6 { return None; }
        let y_bed = lo - s * hr * 0.08;
        let yaw = rnd.next() * PI * 2.0;
        let stretch = 0.8 + 0.45 * rnd.next();
        let phase = rnd.next();
        let hex = p.colours[(rnd.next() * p.colours.len() as f64).floor() as usize];
        Some([x, y_bed, -y, yaw, s, stretch, phase, self.colour(hex, rnd)])
    }
    /// the top of the formation whose foot is `f` over (x, y north), `turn` its turn's cosine and sine: its height, or NaN off it or where it
    /// is too steep for a plant to hold
    fn top(&self, f: &[f32], turn: [f64; 2], x: f64, y: f64) -> f64 {
        let (n, x0, step) = crate::reefrock::TOPS;
        let h = &self.tops[f[3] as usize];
        let (s, st, [c, sn]) = (f[5] as f64, f[7] as f64, turn);
        // (into the model's frame: its turn undone, src/render/seaLife/index.ts, its size taken off)
        let (dx, dz, sxz) = (x - f[0] as f64, -(y - f[1] as f64), s / st.sqrt());
        let (ux, uz) = ((c * dx - sn * dz) / sxz, (sn * dx + c * dz) / sxz);
        let (gx, gz) = ((ux - x0) / step, (uz - x0) / step);
        let (i, j) = (gx.floor(), gz.floor());
        if !(i >= 1.0 && j >= 1.0 && i < n as f64 - 2.0 && j < n as f64 - 2.0) { return f64::NAN; }
        let at = j as usize * n + i as usize;
        let (a, b, cc, d) = (h[at] as f64, h[at + 1] as f64, h[at + n] as f64, h[at + n + 1] as f64);
        if a < -1e8 || b < -1e8 || cc < -1e8 || d < -1e8 { return f64::NAN; }
        // (too steep: the slope across a cell more than about 50 degrees)
        let (fx, fz) = (gx - i, gz - j);
        let slope = js::max(js::max(js::max((b - a).abs(), (cc - a).abs()), (d - b).abs()), (d - cc).abs()) / step;
        if slope * st * st.sqrt() > 1.2 { return f64::NAN; }
        let hu = (a * (1.0 - fx) + b * fx) * (1.0 - fz) + (cc * (1.0 - fx) + d * fx) * fz;
        f[4] as f64 + hu * s * st
    }
}

/// a kind picked by its weight
fn pick(w: &[f32], sum: f64, rnd: &mut Rnd) -> usize {
    let (mut p, mut k) = (rnd.next() * sum, 0);
    while k < w.len() - 1 && (w[k] <= 0.0 || p > w[k] as f64) { p -= w[k] as f64; k += 1; }
    k
}

// ------------------------------------------------------------------ what is laid out

/// plants or rocks laid out: an area's, or a cell's
#[derive(Default)]
struct Bed {
    inst: Vec<f32>, sp: Vec<u8>,
    /// what each stands on (0 the bed, else a formation's kind plus one: with that kind hidden, what grows on its top is not drawn either);
    /// none: all on the bed
    on: Vec<u8>,
    /// a cell's rocks' feet, FOOT numbers each, and their turns' cosines and sines
    feet: Vec<f32>, turns: Vec<[f64; 2]>,
    /// round all of it (three.js): its box's middle and half its diagonal, and its biggest one
    middle: [f64; 3], half: f64, big: f64,
    /// in inland water, all of it
    inland: bool,
}
impl Bed {
    fn push(&mut self, k: usize, on: u8, l: Laid) { self.inst.extend(l.map(|v| v as f32)); self.sp.push(k as u8); self.on.push(on); }
    fn n(&self) -> usize { self.sp.len() }
    /// all of it is in
    fn done(mut self) -> Bed {
        let (mut lo, mut hi) = ([f32::INFINITY; 3], [f32::NEG_INFINITY; 3]);
        for p in self.inst.chunks_exact(PLANT) {
            for a in 0..3 { lo[a] = lo[a].min(p[a]); hi[a] = hi[a].max(p[a]); }
            self.big = self.big.max(p[4] as f64);
        }
        if self.n() > 0 {
            for a in 0..3 { self.middle[a] = (lo[a] as f64 + hi[a] as f64) / 2.0; }
            self.half = js::hypot3(hi[0] as f64 - lo[0] as f64, hi[1] as f64 - lo[1] as f64, hi[2] as f64 - lo[2] as f64) / 2.0 + 1e-3;
        }
        self.turns = self.feet.chunks_exact(FOOT).map(|f| [cos(f[6] as f64), sin(f[6] as f64)]).collect();
        self
    }
}
/// a group of fish: its middle (three.js), the radius it keeps within, a chase or not, its fish by species, its number, the highest bed
/// round its way, whether it is in inland water, and whether it keeps just under the surface
#[derive(Clone)]
pub(crate) struct Group { at: [f64; 3], r: f64, chase: bool, pub(crate) parts: Vec<(usize, Rc<Vec<f32>>)>, pub(crate) n: usize, bed: f64, inland: bool, top: bool }

/// the highest bed round a circle of radius `r` round (x, y), or NaN where it leaves the water or is shallower than `least` (or the water is
/// not `kind`)
#[allow(clippy::too_many_arguments)]
fn ring_bed<P: Place>(env: &P, round: &[[f64; 2]], x: f64, y: f64, r: f64, kind: f64, least: f64) -> f64 {
    let mut top = env.height(x, y);
    for c in round {
        let (px, py) = (x + c[0] * r, y + c[1] * r);
        let l = env.water(px, py);
        if l.is_nan() || (kind != 2.0 && env.kind() != kind) { return f64::NAN; }
        let b = env.height(px, py);
        if l - b < least { return f64::NAN; }
        top = js::max(top, b);
    }
    top
}

/// a group of `count` fish of a kind (`f` its number) round (x, y north), over the sea's ground or a river's own bed: `Rules::group`
#[allow(clippy::too_many_arguments)]
pub(crate) fn group<P: Place>(ten: &[[f64; 2]], kind: &Kind, f: usize, count: f64, x: f64, y: f64, env: &P, rnd: &mut Rnd, depths: Option<[f64; 2]>) -> Option<Group> {
    let level = env.water(x, y);
    if level.is_nan() { return None; }
    let wk = env.kind();
    if kind.water != 2.0 && kind.water != wk { return None; }
    let depth = level - env.height(x, y);
    if depth < kind.over[0] + 0.6 || depths.is_some_and(|d| depth < d[0] || depth > d[1]) { return None; }
    let (mut r, mut bed) = (kind.wander[0] + (kind.wander[1] - kind.wander[0]) * rnd.next(), f64::NAN);
    while r >= 1.5 {
        bed = ring_bed(env, ten, x, y, r * 1.3, wk, kind.over[0] + 0.4);
        if !bed.is_nan() { break; }
        r *= 0.7;
    }
    if bed.is_nan() || r < 1.5 { return None; }
    let (mut lo, mut hi) = (bed + kind.over[0], js::min(level - 0.5, bed + kind.over[1]));
    // (under the waves' own troughs)
    if kind.surface { hi = js::max(lo, level - 0.8); lo = js::max(lo, hi - 0.8); }
    if hi < lo - 0.05 { return None; }
    let cy = lo + js::max(0.0, hi - lo) * (0.2 + 0.6 * rnd.next());
    let bob = js::min(if kind.bottom || kind.surface { 0.15 } else { 0.6 }, js::max(0.05, (hi - lo) / 2.0));
    let omega = (kind.speed / r) * if rnd.next() < 0.5 { -1.0 } else { 1.0 };
    let phase = rnd.next() * PI * 2.0;
    let mean = (kind.len[0] + kind.len[1]) / 2.0;
    let ext = if count > 1.0 { kind.spacing * mean * cbrt(count) } else { 0.0 };
    let mut out = Vec::with_capacity(count as usize * FISH);
    for _ in 0..count as usize {
        // (its fish in a loose ellipsoid round the group's point, longest along the way it swims; by the bed, flat)
        let o = if count > 1.0 { in_ball(rnd) } else { [0.0; 3] };
        let len = kind.len[0] + (kind.len[1] - kind.len[0]) * rnd.next();
        let flat = if kind.bottom { 0.15 } else { 0.45 };
        let own = rnd.next() * PI * 2.0;
        // (kept under the water at the top of its path's rise and of its own, 0.15 m: under the waves' troughs at sea. Shoals that kept high in still
        // water swam as much as 0.9 m over it, 25 Dec 2026)
        // (and its belly clear of the bed at the bottom of them: a big mudfish lay half in the mud, 25 Dec 2026)
        let up = js::min(js::max(o[1] * js::min(ext * flat, bob + 0.3), bed + 0.02 + 0.15 + 0.2 * len + bob - cy), level - if wk != 0.0 { 0.1 } else { 0.35 } - 0.15 - 0.2 * len - bob - cy);
        // (one that leaps, from no deeper than it can drive up from; some higher and oftener than others, by its own number)
        let leaps = kind.leap[0] > 0.0 && level - cy - up < 4.5;
        let part = |k: f64| (own * k).fract();
        let [water, high, every] = if leaps { [if wk != 0.0 { level } else { 0.0 }, kind.leap[0] * (0.45 + 0.55 * part(5.3)), kind.leap[1] * (0.7 + 0.6 * part(2.9)) * if wk != 0.0 { -1.0 } else { 1.0 }] } else { [0.0; 3] };
        out.extend([x, cy, -y, r, omega, phase, bob, len, o[0] * ext * 1.5, up, o[2] * ext * 0.9, own, water, high, every, code(f, 0.0, 0.0)].map(|v| v as f32));
    }
    Some(Group { at: [x, cy, -y], r: r * 1.35 + ext * 1.5 + kind.len[1] * 2.0, chase: false, parts: vec![(f, Rc::new(out))], n: count as usize, bed, inland: wk != 0.0, top: kind.surface })
}

impl Rules {
    /// a group of `count` fish of species `f` round (x, y north): its path's radius from the species' roaming (smaller where the water will not
    /// have it), its height over the bed from the species' (`depths`: the water's depth it lives in); none where it does not fit
    #[allow(clippy::too_many_arguments)]
    fn group(&self, t: &Kinds, f: usize, count: f64, x: f64, y: f64, env: &Env, rnd: &mut Rnd, depths: Option<[f64; 2]>) -> Option<Group> {
        group(&self.ten, &t.fish[f], f, count, x, y, env, rnd, depths)
    }

    /// a chase: a ball of `bait` milling round its slow path, and its predators hunting through it on a four-petalled rose, fastest through
    /// the ball, rising to it from below. None where the water is too shallow or the ball's path or the predators' reach leaves it. `most`:
    /// the most fish it may hold
    #[allow(clippy::too_many_arguments)]
    fn chase(&self, t: &Kinds, pred: usize, bait: usize, x: f64, y: f64, env: &Env, rnd: &mut Rnd, most: f64) -> Option<Group> {
        let (p, b) = (&t.fish[pred], &t.fish[bait]);
        let level = env.water(x, y);
        if level.is_nan() || env.kind() != 0.0 { return None; }
        let hunters = if pred == self.preds[3] { 4.0 + (rnd.next() * 3.0).floor() } else if pred == self.preds[1] { 1.0 + if rnd.next() < 0.4 { 1.0 } else { 0.0 } } else { 1.0 };
        let count = js::min(most - hunters, js::round(110.0 + 110.0 * rnd.next()));
        if count < 30.0 { return None; }
        // (the reach of its rose: how far out it turns; its speed through the ball)
        let a = p.rose * (0.85 + 0.3 * rnd.next());
        let r = 3.0 + 4.0 * rnd.next();
        let bed = ring_bed(env, &self.twelve, x, y, r + a, 0.0, 6.0);
        if bed.is_nan() { return None; }
        // (a bait ball: its fish a body length or so apart, packed; some 1.5 m across for 200 sardines)
        let rb = (b.len[0] + b.len[1]) / 2.0 * cbrt(count) * 1.4;
        let (lo, hi) = (bed + js::max(rb + 1.5, 0.25 * a + 1.5), level - rb - 1.5);
        if hi < lo { return None; }
        let cy = lo + (hi - lo) * 0.45 * rnd.next();
        let va = js::max(0.0, js::min(0.25 * a, cy - bed - 1.5));
        let omega = 0.3 / r;
        let phase = rnd.next() * PI * 2.0;
        let om = p.dash / (2.0 * a);
        let phi = rnd.next() * PI * 2.0;
        let (mut prey, mut preds) = (Vec::with_capacity(count as usize * FISH), Vec::with_capacity(hunters as usize * FISH));
        for _ in 0..count as usize {
            let o = in_ball(rnd);
            let len = b.len[0] + (b.len[1] - b.len[0]) * rnd.next();
            let own = rnd.next() * PI * 2.0;
            prey.extend([x, cy, -y, r, omega, phase, va, len, js::hypot(o[0], o[2]) * rb, o[1] * rb * 0.8, atan2(o[2], o[0]), own, a, om, phi, code(bait, 1.0, hunters)].map(|v| v as f32));
        }
        for j in 0..hunters as usize {
            let len = p.len[0] + (p.len[1] - p.len[0]) * rnd.next();
            let up = (rnd.next() - 0.5) * 0.8;
            let own = rnd.next() * PI * 2.0;
            preds.extend([x, cy, -y, r, omega, phase, va, len, j as f64, up, 0.0, own, a, om, phi, code(pred, 2.0, hunters)].map(|v| v as f32));
        }
        Some(Group { at: [x, cy, -y], r: r + a * 1.05 + rb + p.len[1], chase: true, parts: vec![(bait, Rc::new(prey)), (pred, Rc::new(preds))], n: (count + hunters) as usize, bed, inland: false, top: false })
    }
}
/// a fish's last number: its species, its part (0 a shoal's or a lone one, 1 bait, 2 a hunter), how many hunters (species.ts FISH_INST)
fn code(sp: usize, role: f64, hunters: f64) -> f64 { sp as f64 + 64.0 * role + 256.0 * hunters }

/// where a fish is at a time (s) and which way it heads (three.js), as its vertex shader puts it (src/render/seaLife/fishPose.ts): `a` its
/// FISH numbers. The bait of a chase as it mills, not as it parts round a hunter
fn pose(a: &[f32], t: f64, sea: f64) -> ([f64; 3], [f64; 3]) {
    let v = |k: usize| a[k] as f64;
    let (r, om, ph) = (js::max(v(3), 1.0), v(4), v(5));
    let role = (v(15) / 64.0).floor() % 4.0;
    let path = |ang: f64, bob: f64| [v(0) + r * (ang.cos() + 0.25 * (2.0 * ang + ph).cos()), v(1) + bob * (1.3 * ang + ph * 2.0).sin(), v(2) + r * (0.75 * ang.sin() + 0.25 * (2.0 * ang + 1.7).sin())];
    let unit = |d: [f64; 3]| { let l = js::max(1e-9, (d[0] * d[0] + d[1] * d[1] + d[2] * d[2]).sqrt()); d.map(|x| x / l) };
    if role == 2.0 {
        let (c, j, reach, w, phi, dip) = (path(om * t + ph, 0.25), v(8), v(12), v(13), v(14), v(6));
        let th = w * t + phi + j * 1.9;
        let rot = th + phi * 1.7 + j * 0.8;
        let (c2, s2, cr, sr) = ((2.0 * th).cos(), (2.0 * th).sin(), rot.cos(), rot.sin());
        let (rr, dr) = (reach * c2, -2.0 * reach * s2);
        return ([c[0] + rr * cr, c[1] - dip * c2 * c2 + v(9), c[2] + rr * sr], unit([(dr * cr - rr * sr) * w, 2.0 * dip * (4.0 * th).sin() * w, (dr * sr + rr * cr) * w]));
    }
    if role == 1.0 {
        let c = path(om * t + ph, 0.25);
        let th = v(10) + 1.1 / js::max(v(8), 0.35) * t;
        return ([c[0] + th.cos() * v(8), c[1] + v(9), c[2] + th.sin() * v(8)], [-th.sin(), 0.0, th.cos()]);
    }
    let ang = om * t + ph + v(8) / r * om.signum();
    let (p, bob) = (path(ang, v(6)), v(6));
    let d = [r * (-ang.sin() - 0.5 * (2.0 * ang + ph).sin()) * om, bob * 1.3 * (1.3 * ang + ph * 2.0).cos() * om, r * (0.75 * ang.cos() + 0.5 * (2.0 * ang + 1.7).cos()) * om];
    let h = (d[0] * d[0] + d[2] * d[2]).sqrt() + 0.001;
    let f = unit([d[0] + 0.001, js::min(0.5 * h, js::max(-0.5 * h, d[1])), d[2]]);
    let s = unit([-f[2], 0.0, f[0]]);
    let up = [s[1] * f[2] - s[2] * f[1], s[2] * f[0] - s[0] * f[2], s[0] * f[1] - s[1] * f[0]];
    let (across, high) = (v(10) + 0.35 * (t * 0.71 + v(11)).sin(), v(9) + 0.15 * (t * 0.53 + v(11) * 1.7).sin());
    let at = std::array::from_fn(|k| p[k] + s[k] * across + up[k] * high);
    if v(13) > 0.0 { leap(a, t, sea, at, f, om.abs() * r) } else { (at, f) }
}
/// how high the water stands over one that leaps (the shader's fWater): its own if that is inland, else the sea's with its tide, as high as `sea`. (The
/// tide was left out here: a small one took half a second longer to come up than it was reckoned to, and flew by a wave gone by, 25 Dec 2026)
fn over(a: &[f32], sea: f64) -> f64 { if a[14] < 0.0 { a[12] as f64 } else { sea } }
/// a fish's leap (its last numbers: where its water stands, if inland; how high; how often): how long it is into it (s), how long it drives up
/// from its depth, how long it flies (s), and how fast it comes out (m/s)
fn leap_at(a: &[f32], t: f64, sea: f64) -> [f64; 4] {
    let v = |k: usize| a[k] as f64;
    let (every, up) = (v(14).abs(), (19.62 * v(13)).sqrt());
    let u = t / every + v(11) * 0.15915494;
    [(u - u.floor()) * every, js::max(0.25, 2.0 * (over(a, sea) - v(1) - v(9)) / up), up / 4.905, up]
}
/// where it is then (the shader's fLeap, src/render/seaLife/fishGlsl.ts)
fn leap(a: &[f32], t: f64, sea: f64, mut p: [f64; 3], f: [f64; 3], speed: f64) -> ([f64; 3], [f64; 3]) {
    let ([u, r, air, v], water) = (leap_at(a, t, sea), over(a, sea));
    let go = 0.8 * v;
    if u > 2.0 * r + air + 16.0 { return (p, f); }
    let (mut up, mut ahead) = (0.0, 0.0);
    let far = if u < r {
        let s = u / r;
        p[1] += (water - p[1]) * s * s; up = v * s; ahead = go * s;
        0.5 * go * r * s * s
    } else if u < r + air {
        let q = u - r;
        p[1] = water + v * q - 4.905 * q * q; up = v - 9.81 * q; ahead = go;
        go * (0.5 * r + q)
    } else if u < 2.0 * r + air {
        let s = (u - r - air) / r;
        p[1] += (water - p[1]) * (1.0 - s) * (1.0 - s); up = -v * (1.0 - s); ahead = go * (1.0 - s);
        go * (0.5 * r + air + r * (s - 0.5 * s * s))
    } else { go * (r + air) * (1.0 - smooth(0.0, 16.0, u - 2.0 * r - air)) };
    let l = js::max(1e-9, js::hypot(f[0], f[2]));
    let level = [f[0] / l, f[2] / l];
    let d = [f[0] * speed + level[0] * ahead, f[1] * speed + up, f[2] * speed + level[1] * ahead];
    let n = js::max(1e-9, js::hypot3(d[0], d[1], d[2]));
    ([p[0] + level[0] * far, p[1], p[2] + level[1] * far], d.map(|x| x / n))
}
/// those that leap, on the page: which of them goes through the surface now or is about to, and how high the drawn water stood there as it went out
/// and as it fell back, for the fish's vertex shader (fishGlsl.ts uLeaps). A wave's crest stood over a small one from its leap to its splash
/// before (25 Dec 2026)
#[wasm_bindgen]
#[derive(Default)]
pub struct Leaps { fish: Vec<f32>, row: [f32; LEAPS * 3], ask: [[f64; 2]; LEAPS], back: [bool; LEAPS], first: [bool; LEAPS], air: [bool; LEAPS], heard: [f32; LEAPS * 5], n_heard: usize }
/// as many at once
const LEAPS: usize = 6;
#[wasm_bindgen]
impl Leaps {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Leaps { Leaps::default() }
    pub fn most() -> usize { LEAPS }
    /// the leapers there are now (their FISH numbers)
    pub fn set(&mut self, rows: &[f32]) { self.fish.clear(); self.fish.extend_from_slice(rows); }
    /// a frame, the sea's mean at `sea`: how many are at it. Each is then asked for (`x`, `z`: NaN when nothing more of it is wanted) and told (`stands`)
    pub fn tick(&mut self, t: f64, sea: f64) -> usize {
        let (was, back, air_was, mut n) = (self.row, self.back, self.air, 0);
        self.n_heard = 0;
        for a in self.fish.chunks_exact(FISH) {
            // (inland water stands still)
            if n == LEAPS || !(a[14] > 0.0) { continue; }
            let [u, r, air, _] = leap_at(a, t, sea);
            // (its splash lasts a second and a half after it is back)
            if u > 2.0 * r + air + 1.5 { continue; }
            let own = a[11];
            let kept = (0..LEAPS).find(|&k| was[k * 3] == own && (u >= r || !back[k]));
            let o = n * 3;
            self.row[o] = own;
            for i in 1..3 { self.row[o + i] = kept.map_or(0.0, |k| was[k * 3 + i]); }
            (self.back[n], self.first[n]) = (u >= r, kept.is_none());
            // (through the surface since the last frame: out of it, or back into it, which is twice as loud)
            self.air[n] = u >= r && u < r + air;
            if let Some(k) = kept.filter(|&k| air_was[k] != self.air[n]) {
                let ([x, _, z], len, v) = (pose(a, t, sea).0, a[7], (19.62 * a[13]).sqrt());
                let (s, big) = splash_heard(v * if self.air[n] { 0.6 } else { 1.0 }, 11.0 * len * len * len);
                let up = was[k * 3 + if self.air[n] { 1 } else { 2 }] as f64;
                self.heard[self.n_heard * 5..][..5].copy_from_slice(&[x as f32, (sea + up) as f32, z as f32, s.min(1.0), big]);
                self.n_heard += 1;
            }
            let at = if u < r { Some(t + r - u) } else if u < r + air { Some(t + r + air - u) } else { None };
            self.ask[n] = at.map_or([f64::NAN; 2], |t| { let (p, _) = pose(a, t, sea); [p[0], p[2]] });
            n += 1;
        }
        for k in n..LEAPS { self.row[k * 3] = -1.0; self.back[k] = false; self.air[k] = false; }
        n
    }
    pub fn x(&self, k: usize) -> f64 { self.ask[k][0] }
    pub fn z(&self, k: usize) -> f64 { self.ask[k][1] }
    /// the water there, over its mean (m). One first met in the air (the clock sent on, or more at it than there is room for) is taken to have come
    /// out of water as high as that it falls to: from the mean, a small one flew under the swell
    pub fn stands(&mut self, k: usize, up: f32) { self.row[k * 3 + 2] = up; if !self.back[k] || self.first[k] { self.row[k * 3 + 1] = up; } }
    pub fn row(&self) -> *const f32 { self.row.as_ptr() }
    /// those that went through the surface in this frame, for the ear: how many, and where (x, y, z), how loud and how big each was (splash_heard)
    pub fn heard(&self) -> usize { self.n_heard }
    pub fn heard_at(&self) -> *const f32 { self.heard.as_ptr() }
}
/// the same for the page, of one fish: where, and its heading
#[wasm_bindgen]
pub fn life_fish_at(a: &[f32], t: f64, sea: f64) -> Vec<f64> { let (p, f) = pose(a, t, sea); vec![p[0], p[1], p[2], f[0], f[1], f[2]] }
/// the first of these fish a ray meets (the editor's click), each a rod along it: which (-1: none) and how far
#[wasm_bindgen]
pub fn life_fish_pick(rows: &[f32], t: f64, sea: f64, ray: &[f64], within: f64) -> Vec<f64> {
    let (mut best, mut which) = (within, -1.0);
    for (n, a) in rows.chunks_exact(FISH).enumerate() {
        let (p, f) = pose(a, t, sea);
        let len = a[7] as f64;
        let to: [f64; 3] = std::array::from_fn(|k| p[k] - ray[k]);
        let dot = |a: &[f64], b: &[f64]| a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
        let along = dot(&to, &ray[3..6]);
        if along <= 0.0 || along >= best { continue; }
        // (the nearest the ray and the fish's own line come to one another, along the fish at most 0.4 of its length)
        let (b, e) = (dot(&f, &ray[3..6]), dot(&to, &f));
        let s = js::max(-0.4 * len, js::min(0.4 * len, (b * along - e) / js::max(1e-6, 1.0 - b * b)));
        let on: [f64; 3] = std::array::from_fn(|k| to[k] + f[k] * s);
        let q = js::max(0.0, dot(&on, &ray[3..6]));
        let off = (0..3).map(|k| { let x = on[k] - ray[3 + k] * q; x * x }).sum::<f64>().sqrt();
        if off < len * 0.14 + 0.004 * along { best = along; which = n as f64; }
    }
    vec![which, best]
}

fn in_ball(rnd: &mut Rnd) -> [f64; 3] {
    loop {
        let o = [rnd.next() * 2.0 - 1.0, rnd.next() * 2.0 - 1.0, rnd.next() * 2.0 - 1.0];
        if o[0] * o[0] + o[1] * o[1] + o[2] * o[2] <= 1.0 { return o; }
    }
}

// ------------------------------------------------------------------ the layer everywhere, a cell at a time

/// a kept cell: when it was last in a window, and which it was of those put in
struct Kept<T> { used: i64, no: u64, it: Rc<T> }
/// a cell's fish
struct Shoals { groups: Vec<Rc<Group>> }
/// what is asked of the layer: how dense, how many chases, the most fish; a change makes its cells again
#[derive(Clone, Copy, PartialEq)]
struct Asked { density: f64, chases: f64, cap: f64 }

#[derive(Default)]
struct Kitchen {
    forms: Cells<Kept<Bed>>,
    /// the rock as it was dealt, kept beside `forms` while a rock kind is changed, the oldest first
    dealt: Cells<Rc<Bed>>, line: VecDeque<u32>,
    cells: Cells<Kept<Bed>>,
    shoals: Cells<Kept<Shoals>>,
    /// how high the bed of a cell comes (its corners and its middle)
    beds: Cells<f32>,
    no: u64,
}
impl Kitchen {
    fn clear_beds(&mut self) { self.forms.clear(); self.dealt.clear(); self.line.clear(); self.cells.clear(); }
    fn clear(&mut self) { self.clear_beds(); self.shoals.clear(); self.beds.clear(); }

    /// the highest of a cell's bed, by its corners and its middle
    fn bed(&mut self, env: &Env, i: i32, j: i32) -> f64 {
        if self.beds.len() > 16384 { self.beds.clear(); }
        *self.beds.entry(key(i, j)).or_insert_with(|| {
            let (x, y) = (i as f64 * CELL, j as f64 * CELL);
            [[0.5, 0.5], [0.0, 0.0], [1.0, 0.0], [0.0, 1.0], [1.0, 1.0]].iter().map(|f| env.height(x + f[0] * CELL, y + f[1] * CELL) as f32).fold(f32::NEG_INFINITY, f32::max)
        }) as f64
    }

    /// a cell's rock formations: in a reef's patch one to five (sometimes a big outcrop, a landmark), on the sand now and then a lone pile of
    /// boulders; each sitting on the bed, kept under the surface
    fn form(&mut self, g: &Rules, env: &Env, i: i32, j: i32, density: f64) -> Rc<Bed> {
        let k = key(i, j);
        if let Some(c) = self.forms.get(&k) { return c.it.clone(); }
        let made = self.dealt(g, env, i, j, density);
        // (dealt with nothing changed it is in already)
        if !g.rocks { return made; }
        let c = Rc::new(change_forms(g, env, &made, i, j, density));
        self.no += 1;
        self.forms.insert(k, Kept { used: -1, no: self.no, it: c.clone() });
        c
    }
    /// a cell's rock as it is dealt, whatever kinds were changed
    fn dealt(&mut self, g: &Rules, env: &Env, i: i32, j: i32, density: f64) -> Rc<Bed> {
        let k = key(i, j);
        if g.rocks { if let Some(c) = self.dealt.get(&k) { return c.clone(); } } else if let Some(c) = self.forms.get(&k) { return c.it.clone(); }
        let (x0, y0) = (i as f64 * CELL, j as f64 * CELL);
        let mut rnd = Rnd::new(hash32(mul(i, 0x2c1b3c6d) ^ mul(j, 0x297a2d39) ^ SEED ^ 0x40c));
        let reef = reef_at(x0 + 16.0, y0 + 16.0);
        let n = if reef > 0.52 { (smooth(0.52, 0.8, reef) * 4.5 * js::min(1.5, density) + 0.6 + rnd.next() * 0.8).floor() } else if rnd.next() < 0.05 * density { 1.0 } else { 0.0 };
        let mut b = (Bed::default(), Vec::new());
        deal_forms(g, &g.made, env, [x0, y0], reef, n, &mut b, &mut rnd, false);
        let c = Rc::new(formed(b));
        self.no += 1;
        if g.rocks {
            self.dealt.insert(k, c.clone());
            self.line.push_back(k);
            if self.dealt.len() > KEEP[0] * 2 { if let Some(o) = self.line.pop_front() { self.dealt.remove(&o); } }
        } else { self.forms.insert(k, Kept { used: -1, no: self.no, it: c.clone() }); }
        c
    }
    /// the rock in a cell and round it that has any (a foot near the edge reaches across)
    fn round(&mut self, g: &Rules, env: &Env, i: i32, j: i32, density: f64, changed: bool) -> Vec<Rc<Bed>> {
        let mut out = Vec::new();
        for dj in -1..=1 { for di in -1..=1 {
            let f = if changed { self.form(g, env, i + di, j + dj, density) } else { self.dealt(g, env, i + di, j + dj, density) };
            if f.n() > 0 { out.push(f); }
        } }
        out
    }
    /// a cell's plants: on a jittered grid at the density's step, each spot weighed for every kind by the bed's habitat there: on a
    /// formation's top (the rock's plants), round its foot (the rock's plants, crowding, thinning to nothing some metres off), in a meadow
    /// (seagrass, tape grass), or on bare sand (almost nothing)
    fn cell(&mut self, g: &Rules, env: &Env, i: i32, j: i32, density: f64) -> Rc<Bed> {
        let feet = self.round(g, env, i, j, density, false);
        let c = deal_cell(g, &g.made, env, i, j, density, &feet, 0, None);
        if !g.plants && !g.rocks { return Rc::new(c.done()); }
        let feet = self.round(g, env, i, j, density, true);
        Rc::new(change_cell(g, env, &c, i, j, density, &feet).done())
    }
    /// a cell's fish: each species' group by its odds where the water suits it (at sea or inland, the depth), the reef's fish by the rock, and
    /// a chase now and then
    fn shoal(&mut self, g: &Rules, env: &Env, i: i32, j: i32, a: Asked) -> Rc<Shoals> {
        let cap = js::max(60.0, a.cap);
        // (the formations in it: the 4 x 4 rock cells it holds)
        let mut rock: Vec<[f64; 3]> = Vec::new();
        for dj in 0..4 { for di in 0..4 {
            let f = self.dealt(g, env, i * 4 + di, j * 4 + dj, a.density);
            rock.extend(f.feet.chunks_exact(FOOT).map(|f| [f[0] as f64, f[1] as f64, f[2] as f64]));
        } }
        let c = deal_fish(g, env, i, j, a, cap, &rock);
        Rc::new(if g.fish { change_fish(g, env, c, i, j, a.density, cap) } else { c })
    }
}

/// what `deal_forms` and `change_forms` lay: the rock, and its feet as they are counted out
type Rocks = (Bed, Vec<f64>);
fn formed((mut b, feet): Rocks) -> Bed { b.feet = feet.iter().map(|v| *v as f32).collect(); b.on.clear(); b.done() }

/// `n` places for rock in a cell, each a formation where one can stand clear of those there are (added to); `more`: only the changed kinds
/// there is to be more of, by their odds
#[allow(clippy::too_many_arguments)]
fn deal_forms(g: &Rules, t: &Kinds, env: &Env, at: [f64; 2], reef: f64, n: f64, out: &mut Rocks, rnd: &mut Rnd, more: bool) {
    let in_reef = reef > 0.52;
    let mut dry = out.0.n() == 0;
    for _ in 0..n.max(0.0) as usize {
        let (x, y) = (at[0] + rnd.next() * CELL, at[1] + rnd.next() * CELL);
        let level = env.water(x, y);
        let inland = !level.is_nan() && env.kind() == 1.0;
        let (which, big, sz) = (rnd.next(), rnd.next(), rnd.next());
        if level.is_nan() || in_area(&g.rings, x, y) { continue; }
        let depth = level - env.height(x, y);
        let form = if inland || !in_reef { 2 } else if depth > 5.0 && which < 0.35 { 1 } else if depth > 2.5 && which < 0.8 { 0 } else { 2 };
        let k = g.forms[form];
        let p = &t.plants[k];
        if depth < p.depth[0] { continue; }
        if more && !g.plant_set[k].is_some_and(|s| rnd.next() < (s.many - 1.0) / 2.0) { continue; }
        // (a big outcrop in the heart of a reef, now and then: seen from afar)
        let size = if form == 0 && reef > 0.66 && big < 0.25 { 9.0 + 6.0 * sz } else { p.size[0] + (p.size[1] - p.size[0]) * pow(sz, 1.6) };
        // (not standing in another of this cell's: they may touch, as a reef's rocks do)
        if out.1.chunks_exact(FOOT).any(|f| js::hypot(x - f[0], y - f[1]) < (f[2] + size * 0.45) * 0.75) { continue; }
        let Some(l) = g.formation(p, x, y, size, level, env, rnd) else { continue };
        out.0.push(k, 0, l);
        out.0.inland = inland && (dry || out.0.inland);
        dry = false;
        out.1.extend([x, y, l[4] * 0.45, form as f64, l[1], l[4], l[3], l[5]]);
    }
}
/// a cell's rock with the changed kinds' own numbers over it: thinned, sized (each where it stands), and more places dealt for a kind there is
/// more of, clear of the rest. The other kinds stay as they are
fn change_forms(g: &Rules, env: &Env, c: &Bed, i: i32, j: i32, density: f64) -> Bed {
    let k0 = key(i, j);
    let mut out: Rocks = Default::default();
    for n in 0..c.n() {
        let was: Laid = std::array::from_fn(|a| c.inst[n * PLANT + a] as f64);
        let f = &c.feet[n * FOOT..(n + 1) * FOOT];
        let k = c.sp[n] as usize;
        let Some(s) = g.plant_set[k] else { out.0.push(k, 0, was); out.1.extend(f.iter().map(|v| *v as f64)); continue };
        let (x, y, p) = (was[0], -was[2], &g.kinds.plants[k]);
        let level = env.water(x, y);
        let level = if level.is_nan() { 0.0 } else { level };
        let deep = level - env.height(x, y);
        if own(k0, n as u32, 0x11) >= s.many || (s.depth && (deep < p.depth[0] || deep > p.depth[3])) { continue; }
        // (as it was dealt when its size is as made, or there is no water over it to grow in)
        let grown = if s.size == 1.0 { None } else { g.formation(p, x, y, was[4] * s.size, level, env, &mut Rnd::half()) };
        let foot = grown.map_or(f[2] as f64, |l| l[4] * 0.45);
        let mut l = grown.unwrap_or(was);
        // (its turn, its stretch and its colour as they were)
        l[3] = was[3]; l[5] = was[5]; l[6] = was[6];
        l[7] = if s.colour { g.colour(p.colours[0], &mut Rnd::new(hash32(k0 ^ (n as u32 + 1).wrapping_mul(0x51ab)))) } else { was[7] };
        out.0.push(k, 0, l);
        out.1.extend([x, y, foot, f[3] as f64, l[1], l[4], l[3], l[5]]);
    }
    let most = g.plant_set.iter().zip(&g.kinds.plants).fold(1.0f64, |m, (s, p)| match s { Some(s) if p.formation => js::max(m, s.many), _ => m });
    if most > 1.0 {
        let at = [i as f64 * CELL, j as f64 * CELL];
        let reef = reef_at(at[0] + 16.0, at[1] + 16.0);
        let mut rnd = Rnd::new(hash32(mul(i, 0x2c1b3c6d) ^ mul(j, 0x297a2d39) ^ SEED ^ 0x7e1));
        // (as many places as the most any kind may have, so the draw for each stays the same as another is changed)
        let n = if reef > 0.52 { (smooth(0.52, 0.8, reef) * 4.5 * js::min(1.5, density) * 2.0 + 0.6 + rnd.next() * 0.8).floor() } else if rnd.next() < 0.05 * density * 2.0 { 1.0 } else { 0.0 };
        deal_forms(g, &g.kinds, env, at, reef, n, &mut out, &mut rnd, true);
    }
    // (whether it is inland is only asked of cells as they were dealt)
    out.0.inland = c.inland && most <= 1.0;
    formed(out)
}

/// how much of a kind grows this deep (0..1), by its four depths
fn suits(d: &[f64; 4], deep: f64) -> f64 { if deep <= d[0] || deep >= d[3] { 0.0 } else { smooth(d[0], d[1], deep) * (1.0 - smooth(d[2], d[3], deep)) } }

/// whether one of this kind at this depth is wanted, with a number 0..1
type Take<'a> = &'a dyn Fn(usize, f64, f64) -> bool;
/// a cell's plants dealt once, among the rock round it; `deal` 0 as made, else a further deal with numbers of its own
#[allow(clippy::too_many_arguments)]
fn deal_cell(g: &Rules, t: &Kinds, env: &Env, i: i32, j: i32, density: f64, round: &[Rc<Bed>], deal: u32, take: Option<Take>) -> Bed {
    let (x0, y0) = (i as f64 * CELL, j as f64 * CELL);
    let mut rnd = Rnd::new(hash32(mul(i, 0x27d4eb2d) ^ mul(j, 0x165667b1) ^ SEED ^ deal.wrapping_mul(0x3c6ef35f)));
    let mut out = Bed::default();
    // (dry or not: five points; all the sea alike lets the plants skip their own water test)
    let (mut wet, mut sea, mut level, mut kind) = (0, 0, 0.0, 0.0);
    for f in [[0.5, 0.5], [0.05, 0.05], [0.95, 0.05], [0.05, 0.95], [0.95, 0.95]] {
        let l = env.water(x0 + f[0] * CELL, y0 + f[1] * CELL);
        if l.is_nan() { continue; }
        wet += 1;
        level = l; kind = env.kind();
        if kind == 0.0 { sea += 1; }
    }
    if wet == 0 { return out; }
    let (all_sea, mut at_sea) = (sea == 5, false);
    let step = (100.0 / js::max(1e-3, DENSITY * density)).sqrt();
    let kinds = t.plants.len();
    let mut w = [0f32; 32];
    // (each rock's foot, and how far off (squared) it is out of a plant's mind: past where its plants thin to nothing and past its top)
    let feet: Vec<(&[f32], [f64; 2], f64, f64, f64, f64)> = round.iter().flat_map(|b| b.feet.chunks_exact(FOOT).zip(&b.turns)).map(|(f, turn)| {
        let foot = f[2] as f64;
        let far = js::max(foot * 1.5, foot * 0.95 + 4.5) + 1e-3;
        (f, *turn, f[0] as f64, f[1] as f64, foot, far * far)
    }).collect();
    let mut gy = y0 + step / 2.0;
    while gy < y0 + CELL {
        let mut gx = x0 + step / 2.0;
        while gx < x0 + CELL {
            let x = gx + (rnd.next() - 0.5) * step * 0.9;
            let y = gy + (rnd.next() - 0.5) * step * 0.9;
            let r1 = rnd.next();
            gx += step;
            if in_area(&g.rings, x, y) { continue; }
            // the rock: on a formation's top (its height there), inside one's foot (no plant), or how near one's foot
            let (mut top, mut near, mut under, mut stands) = (f64::NAN, 0.0f64, false, 0u8);
            for &(f, turn, fx, fy, foot, far) in &feet {
                let (dx, dy) = (x - fx, y - fy);
                if dx * dx + dy * dy > far { continue; }
                let d = js::hypot(dx, dy);
                if d < foot * 1.5 {
                    let h = g.top(f, turn, x, y);
                    // (NaN: none yet)
                    #[allow(clippy::neg_cmp_op_on_partial_ord)]
                    if !h.is_nan() && !(h <= top) { top = h; stands = g.forms[f[3] as usize] as u8 + 1; }
                    if d < foot * 0.85 { under = true; }
                }
                near = js::max(near, 1.0 - smooth(0.0, 4.5, d - foot * 0.95));
            }
            let on_rock = !top.is_nan();
            if !on_rock && under { continue; }
            let (bed, mut lvl, mut wk) = if all_sea { (env.height(x, y), level, kind) } else {
                let l = env.water(x, y);
                if l.is_nan() { continue; }
                (env.height(x, y), l, env.kind())
            };
            if all_sea { if bed > -0.2 && !on_rock { continue; } lvl = 0.0; wk = 0.0; }
            // (what grows on the rock's top stands on it, sunk a little into its craggy surface)
            let base = if on_rock { js::max(bed, top) } else { bed };
            let depth = lvl - base;
            if depth < 0.2 { continue; }
            let meadow = if wk == 1.0 { meadow_at(x * 1.3, y * 1.3) } else { meadow_at(x, y) };
            let mut sum = 0.0;
            for k in 0..kinds {
                let (p, made) = (&t.plants[k], &g.made.plants[k]);
                let dp = &p.depth;
                w[k] = 0.0;
                if p.formation || made.ambient <= 0.0 || (p.water != 2.0 && p.water != wk) || depth <= dp[0] || depth >= dp[3] { continue; }
                // (its habitat: the rock's kinds on and round the rock, a trickle on the sand (drift); the sand's in the meadows, away from
                // the rock; the others a little of both)
                let hab = if on_rock { if g.on_rock[k] { 2.2 } else { 0.0 } } else if g.on_rock[k] { js::max(near * near, 0.012) } else if g.on_sand[k] { meadow * (1.0 - near) } else { 0.5 * near + 0.08 * meadow };
                if hab <= 0.0 { continue; }
                let in_depth = smooth(dp[0], dp[1], depth) * (1.0 - smooth(dp[2], dp[3], depth));
                let across = 4.0 + k as f64 * 1.3;
                let patch = vnoise(x / across, y / across, SEED ^ (0x1000 + k as u32 * 0x3b));
                w[k] = (made.ambient * in_depth * hab * (0.35 + 1.3 * patch * patch)) as f32;
                sum += w[k] as f64;
            }
            // (thinner down the deep bed, where little light reaches)
            // (and none on the open sea's sand where the waves break over it: they tear it up. Sea grass stood knee-deep in the breakers, 24 Dec 2026)
            let calm = if wk == 0.0 && !on_rock { smooth(2.3, 3.2, depth) } else { 1.0 };
            if sum <= 0.0 || r1 > js::min(1.0, sum * 1.5) * calm * (1.0 - 0.7 * smooth(25.0, 70.0, depth)) { continue; }
            let k = pick(&w[..kinds], sum, &mut rnd);
            if let Some(take) = take { if !take(k, depth, rnd.next()) { continue; } }
            let p = &t.plants[k];
            out.push(k, if on_rock && top > bed { stands } else { 0 }, g.plant(p, x, y, if on_rock { base - 0.03 } else { bed }, &mut rnd, -1.0).0);
            at_sea |= wk == 0.0;
            // (a meadow's heart is a carpet: its grass in tufts closer together and fuller)
            if g.on_sand[k] && meadow > 0.6 {
                for _ in 0..if meadow > 0.85 { 2 } else { 1 } {
                    let ex = x + (rnd.next() - 0.5) * step * 0.8;
                    let ey = y + (rnd.next() - 0.5) * step * 0.8;
                    let eb = env.height(ex, ey);
                    if lvl - eb < 0.3 { continue; }
                    let size = p.size[0] + (p.size[1] - p.size[0]) * (0.5 + 0.5 * rnd.next());
                    out.push(k, 0, g.plant(p, ex, ey, eb, &mut rnd, size).0);
                }
            }
        }
        gy += step;
    }
    out.inland = !at_sea;
    out
}
/// a cell's plants with the changed kinds' own numbers over them: thinned where they stand, sized, coloured, their depths; those on a rock
/// that moved or went follow it; then more of a kind there is more of, dealt between the rest. The other kinds stay as they are
fn change_cell(g: &Rules, env: &Env, c: &Bed, i: i32, j: i32, density: f64, round: &[Rc<Bed>]) -> Bed {
    let k0 = key(i, j);
    let mut out = Bed::default();
    for n in 0..c.n() {
        let a: Laid = std::array::from_fn(|q| c.inst[n * PLANT + q] as f64);
        let (k, on, x, y) = (c.sp[n] as usize, c.on[n], a[0], -a[2]);
        let s = g.plant_set[k];
        let mut yb = a[1];
        if g.rocks && (!round.is_empty() || on > 0) {
            let (mut top, mut under) = (f64::NAN, false);
            for (f, turn) in round.iter().flat_map(|b| b.feet.chunks_exact(FOOT).zip(&b.turns)) {
                let (d, foot) = (js::hypot(x - f[0] as f64, y - f[1] as f64), f[2] as f64);
                if d >= foot * 1.5 { continue; }
                let h = g.top(f, *turn, x, y);
                #[allow(clippy::neg_cmp_op_on_partial_ord)]
                if !h.is_nan() && !(h <= top) { top = h; }
                if d < foot * 0.85 { under = true; }
            }
            if on > 0 {
                if top.is_nan() { continue; }
                let b = js::max(env.height(x, y), top) - 0.03 - 0.04;
                if (b - yb).abs() > 1e-3 { yb = b; }
            } else if top > yb + 0.1 || (under && top.is_nan()) { continue; }
        }
        let p = &g.kinds.plants[k];
        if let Some(s) = s {
            let mut keep = s.many;
            if s.depth {
                let level = env.water(x, y);
                let deep = (if level.is_nan() { 0.0 } else { level }) - (yb + 0.04);
                let was = suits(&g.made.plants[k].depth, deep);
                keep *= if was > 0.0 { suits(&p.depth, deep) / was } else { 0.0 };
            }
            if own(k0, n as u32, 0x22) >= keep { continue; }
        }
        let (size, big) = (a[4], s.map_or(1.0, |s| s.size));
        // (a loose rock is sunk by its size)
        if big != 1.0 && p.sway == 0.0 { yb -= size * (big - 1.0) * 0.08; }
        let colour = if s.is_some_and(|s| s.colour) { g.colour(p.colours[0], &mut Rnd::new(hash32(k0 ^ (n as u32 + 1).wrapping_mul(0x77d1)))) } else { a[7] };
        out.push(k, on, [x, yb, a[2], a[3], size * big, a[5], a[6], colour]);
    }
    // (each further deal of the cell gives a kind once more of what suits it there, less what it has from the first)
    let deals = g.plant_set.iter().zip(&g.kinds.plants).fold(0.0f64, |m, (s, p)| match s { Some(s) if !p.formation => js::max(m, (s.many - if s.depth { 0.0 } else { 1.0 }).ceil()), _ => m });
    out.inland = c.inland && deals < 1.0;
    for e in 1..=deals as u32 {
        let more = deal_cell(g, &g.kinds, env, i, j, density, round, e, Some(&|k, deep, r| {
            let Some(s) = g.plant_set[k] else { return false };
            let has = if s.depth { suits(&g.made.plants[k].depth, deep) / js::max(1e-4, suits(&g.kinds.plants[k].depth, deep)) } else { 1.0 };
            r < s.many - js::min(s.many, has) - (e as f64 - 1.0)
        }));
        out.inst.extend(&more.inst); out.sp.extend(&more.sp); out.on.extend(&more.on);
    }
    out
}

fn deal_fish(g: &Rules, env: &Env, i: i32, j: i32, a: Asked, cap: f64, rock: &[[f64; 3]]) -> Shoals {
    let t = &g.made;
    let (x0, y0) = (i as f64 * FISH_CELL, j as f64 * FISH_CELL);
    let mut rnd = Rnd::new(hash32(mul(i, 0x632be5ab) ^ mul(j, 0x85157af5) ^ SEED ^ 0xf15));
    let (mut groups, mut n) = (Vec::new(), 0.0);
    // (a chase first, so the cap leaves it room)
    if a.chases > 0.0 && rnd.next() < CHASE_P * js::min(2.0, a.chases) {
        let x = x0 + (0.2 + 0.6 * rnd.next()) * FISH_CELL;
        let y = y0 + (0.2 + 0.6 * rnd.next()) * FISH_CELL;
        let level = env.water(x, y);
        let sea = !level.is_nan() && env.kind() == 0.0;
        let depth = if level.is_nan() { 0.0 } else { level - env.height(x, y) };
        let able: Vec<usize> = g.preds.iter().copied().filter(|p| depth >= t.fish[*p].depth[0]).collect();
        let baits: Vec<usize> = g.baits.iter().copied().filter(|b| depth >= t.fish[*b].depth[0] && depth <= t.fish[*b].depth[1]).collect();
        if sea && !able.is_empty() && !baits.is_empty() {
            let pred = able[(rnd.next() * able.len() as f64).floor() as usize];
            let bait = baits[(rnd.next() * baits.len() as f64).floor() as usize];
            if let Some(c) = g.chase(t, pred, bait, x, y, env, &mut rnd, cap) { n += c.n as f64; groups.push(Rc::new(c)); }
        }
    }
    for (f, kind) in t.fish.iter().enumerate() {
        let p = kind.odds * js::min(1.5, a.density);
        // (the draw is taken for every species, so a cell's other groups stay where they were when one changes)
        let (roll, size, at) = (rnd.next(), rnd.next(), rnd.next());
        let turn = rnd.next() * PI * 2.0;
        let (mut gx, mut gy) = (x0 + rnd.next() * FISH_CELL, y0 + rnd.next() * FISH_CELL);
        if roll >= p { continue; }
        // (the reef's fish by a formation, just off its foot)
        if kind.by_rock && !rock.is_empty() {
            let r = rock[(at * rock.len() as f64).floor() as usize];
            let d = r[2] + 1.5 + 2.0 * size;
            gx = r[0] + cos(turn) * d; gy = r[1] + sin(turn) * d;
        }
        let count = js::max(1.0, js::round(kind.group[0] + (kind.group[1] - kind.group[0]) * size));
        if n + count > cap { continue; }
        if let Some(c) = g.group(t, f, count, gx, gy, env, &mut rnd, Some(kind.depth)) { n += c.n as f64; groups.push(Rc::new(c)); }
    }
    Shoals { groups }
}
/// a cell's fish with the changed kinds' own numbers over them: fewer groups of a kind, or more in each, their size, the depths they keep to.
/// The other kinds stay as they are
fn change_fish(g: &Rules, env: &Env, c: Shoals, i: i32, j: i32, density: f64, cap: f64) -> Shoals {
    let k0 = key(i, j);
    let (mut groups, mut has, mut n): (Vec<Rc<Group>>, _, _) = (Vec::new(), vec![false; g.kinds.fish.len()], 0.0);
    for w in &c.groups {
        if w.chase {
            // (a hunt keeps its fish; a changed kind in it is its new size)
            let mut to = (**w).clone();
            for (sp, a) in &mut to.parts {
                let Some(s) = g.fish_set[*sp] else { continue };
                if s.size != 1.0 { for v in Rc::make_mut(a).chunks_exact_mut(FISH) { v[7] = (v[7] as f64 * s.size) as f32; } }
            }
            n += w.n as f64;
            groups.push(Rc::new(to));
            continue;
        }
        let f = w.parts[0].0;
        has[f] = true;
        let Some(s) = g.fish_set[f] else { n += w.n as f64; groups.push(w.clone()); continue };
        let kind = &g.kinds.fish[f];
        let level = env.water(w.at[0], -w.at[2]);
        let deep = (if level.is_nan() { 0.0 } else { level }) - env.height(w.at[0], -w.at[2]);
        if own(k0, f as u32, 0x33) >= s.many || (s.depth && (deep < kind.depth[0] || deep > kind.depth[1])) { continue; }
        let wn = w.n as f64;
        let want = js::max(wn, js::min(cap - n, js::round(wn * js::max(1.0, s.many))));
        let (was, wide) = (&w.parts[0].1, s.size * cbrt(want / wn));
        let mut rnd = Rnd::new(hash32(k0 ^ (f as u32 + 1).wrapping_mul(0x6d2b)));
        let mut a: Vec<f32> = was.to_vec();
        // (more of them: each the double of one there, set elsewhere in the shoal, which is that much wider)
        for _ in w.n..want as usize {
            let from = (rnd.next() * wn).floor() as usize * FISH;
            let at = (rnd.next() * wn).floor() as usize * FISH;
            let o = a.len();
            a.extend_from_slice(&was[from..from + FISH]);
            a[o + 8] = -was[from + 8]; a[o + 9] = was[at + 9]; a[o + 10] = -was[at + 10]; a[o + 11] = (rnd.next() * PI * 2.0) as f32;
        }
        for v in a.chunks_exact_mut(FISH) {
            for (q, by) in [(7, s.size), (8, wide), (9, js::min(wide, 1.5)), (10, wide)] { v[q] = (v[q] as f64 * by) as f32; }
        }
        n += want;
        groups.push(Rc::new(Group { r: w.r * js::max(1.0, wide), parts: vec![(f, Rc::new(a))], n: want as usize, ..(**w).clone() }));
    }
    // (a kind let into other depths: a group of it where there was none)
    for (f, s) in g.fish_set.iter().enumerate() {
        let Some(s) = s else { continue };
        if !s.depth || has[f] { continue; }
        let kind = &g.kinds.fish[f];
        let mut rnd = Rnd::new(hash32(k0 ^ (f as u32 + 1).wrapping_mul(0x1f35)));
        let (roll, size) = (rnd.next(), rnd.next());
        let (x, y) = ((i as f64 + rnd.next()) * FISH_CELL, (j as f64 + rnd.next()) * FISH_CELL);
        if roll >= kind.odds * js::min(1.5, density) * js::min(1.0, s.many) { continue; }
        let count = js::max(1.0, js::round((kind.group[0] + (kind.group[1] - kind.group[0]) * size) * js::max(1.0, s.many)));
        if n + count > cap { continue; }
        if let Some(c) = g.group(&g.kinds, f, count, x, y, env, &mut rnd, Some(kind.depth)) { n += c.n as f64; groups.push(Rc::new(c)); }
    }
    Shoals { groups }
}

// ------------------------------------------------------------------ an area of the editor's

/// an area laid out: its plants, its fish's groups, its box (three.js x, z least and most, the highest plant's top), its water
struct Area { bed: Rc<Bed>, groups: Vec<Rc<Group>>, fish: f64, about: [f64; 5], water: f64 }

/// lay an area out (its plants, formations, shoals and chases). `nums`: its seed, density, shoal size and chases, then each plant's share and
/// each fish's shoals
fn lay_area(g: &Rules, env: &Env, ring: &[f64], nums: &[f64], fish_cap: f64) -> Area {
    let (ring, seed) = (Ring::new(ring), nums[0] as u32);
    let seed = if seed == 0 { 1 } else { seed };
    let mut rnd = Rnd::new(seed);
    let (t, b) = (&g.kinds, ring.b);
    let kinds = t.plants.len();
    let (density, shoal_size, chases, mix, shoals) = (nums[1], nums[2], nums[3], &nums[4..4 + kinds], &nums[4 + kinds..]);
    // the step between plants for the density asked, thinned to the area's cap
    let area = js::max(1.0, ring.area());
    let want = js::min(AREA_MAX, (area * js::max(0.0, density)) / 100.0);
    let step = if want > 0.0 { (area / want).sqrt() } else { f64::INFINITY };
    let mut bed = Bed::default();
    let (mut top, mut water) = (f64::NEG_INFINITY, 0.0);
    // the formations: a share of the area's floor each (a 10 m outcrop to every 2,500 m² at a share of 1)
    let mut feet: Vec<[f64; 3]> = Vec::new();
    for (k, p) in t.plants.iter().enumerate() {
        if !p.formation || mix[k] <= 0.0 { continue; }
        let n = js::round((area / 2500.0) * mix[k] * (0.7 + 0.6 * rnd.next()));
        for _ in 0..n as usize {
            let (x, y) = (b[0] + rnd.next() * (b[2] - b[0]), b[1] + rnd.next() * (b[3] - b[1]));
            let level = env.water(x, y);
            let kind = if level.is_nan() { 0.0 } else { env.kind() };
            if !ring.holds(x, y) || level.is_nan() || level - env.height(x, y) < p.depth[0] { continue; }
            let size = p.size[0] + (p.size[1] - p.size[0]) * pow(rnd.next(), 1.4);
            let Some(l) = g.formation(p, x, y, size, level, env, &mut rnd) else { continue };
            let foot = l[4] * 0.45;
            bed.push(k, 0, l);
            feet.push([x, y, foot * foot]);
            top = js::max(top, l[1] + l[4] * 0.5);
            water = kind;
        }
    }
    if step.is_finite() && t.plants.iter().zip(mix).any(|(p, m)| *m > 0.0 && !p.formation) {
        let mut w = [0f32; 32];
        let mut gy = b[1] + step / 2.0;
        while gy < b[3] {
            let mut gx = b[0] + step / 2.0;
            while gx < b[2] {
                let x = gx + (rnd.next() - 0.5) * step * 0.9;
                let y = gy + (rnd.next() - 0.5) * step * 0.9;
                gx += step;
                if !ring.holds(x, y) || feet.iter().any(|f| { let (dx, dy) = (x - f[0], y - f[1]); dx * dx + dy * dy < f[2] }) { continue; }
                let level = env.water(x, y);
                if level.is_nan() { continue; }
                let kind = env.kind();
                let floor = env.height(x, y);
                let depth = level - floor;
                if depth < 0.2 { continue; }
                water = kind;
                // (each kind's weight at this spot: its share, its depth, the ground it wants, its own patches)
                let rocky = rocky_at(x, y, seed);
                let mut sum = 0.0;
                for (k, p) in t.plants.iter().enumerate() {
                    let dp = &p.depth;
                    w[k] = 0.0;
                    if p.formation || mix[k] <= 0.0 || (p.water != 2.0 && p.water != kind) || depth <= dp[0] || depth >= dp[3] { continue; }
                    let in_depth = smooth(dp[0], dp[1], depth) * (1.0 - smooth(dp[2], dp[3], depth));
                    let ground = p.rock * rocky + (1.0 - p.rock) * (1.0 - rocky);
                    let across = 5.0 + k as f64 * 1.7;
                    let v = mix[k] * in_depth * ground * pow(vnoise(x / across, y / across, seed ^ (0x1000 + k as u32 * 0x3b)), 2.2) * 3.2;
                    w[k] = v as f32;
                    sum += v;
                }
                // (thin where nothing suits the bed: a bed of patches, not an even lawn)
                if sum <= 0.0 || rnd.next() > js::min(1.0, sum * 1.4) { continue; }
                let k = pick(&w[..kinds], sum, &mut rnd);
                let (l, high) = g.plant(&t.plants[k], x, y, floor, &mut rnd, -1.0);
                top = js::max(top, high);
                bed.push(k, 0, l);
            }
            gy += step;
        }
    }
    // the shoals: each a group round a point under the water, its path kept under the water and over the bed
    let (mut groups, mut n): (Vec<Rc<Group>>, f64) = (Vec::new(), 0.0);
    let place = |rnd: &mut Rnd, groups: &mut Vec<Rc<Group>>, n: &mut f64, make: &mut dyn FnMut(&mut Rnd, f64, f64) -> Option<Group>| {
        for _ in 0..40 {
            let (x, y) = (b[0] + rnd.next() * (b[2] - b[0]), b[1] + rnd.next() * (b[3] - b[1]));
            if !ring.holds(x, y) { continue; }
            if let Some(c) = make(rnd, x, y) { *n += c.n as f64; groups.push(Rc::new(c)); return; }
        }
    };
    for (f, kind) in t.fish.iter().enumerate() {
        for _ in 0..js::max(0.0, shoals[f].floor()) as usize {
            let count = if kind.alone { 1.0 } else { js::max(1.0, js::round(js::max(1.0, shoal_size) * js::max(kind.shoal, 0.01) * (0.7 + 0.6 * rnd.next()))) };
            if n + count > fish_cap { break; }
            place(&mut rnd, &mut groups, &mut n, &mut |rnd, x, y| g.group(t, f, count, x, y, env, rnd, None));
        }
    }
    // the chases asked for (a predator of the deep enough water's, its bait)
    for _ in 0..js::max(0.0, chases.floor()) as usize {
        // (each kind of fish in turn, against one of them drawn anew each time: the first that is the one drawn, so the areas saved keep their
        // hunts. When none was, the first of them: this used to throw then, and none of the areas showed)
        let mut draw = |of: &[usize]| (0..t.fish.len()).find(|f| of[(rnd.next() * of.len() as f64).floor() as usize] == *f).unwrap_or(of[0]);
        let (pred, bait) = (draw(&g.preds), draw(&g.baits));
        let has = n;
        place(&mut rnd, &mut groups, &mut n, &mut |rnd, x, y| {
            if has + 60.0 > fish_cap { return None; }
            g.chase(t, pred, bait, x, y, env, rnd, fish_cap - has)
        });
    }
    Area { bed: Rc::new(bed.done()), groups, fish: n, about: [b[0], -b[3], b[2], -b[1], if top.is_finite() { top } else { 0.0 }], water }
}

// ------------------------------------------------------------------ what is drawn

/// a plant in range and in view: its bed, which of it, where it has faded out, and the levels it is sent for
struct Cand { bed: u32, k: u32, end: f32, mask: u8, was: u8 }
/// what an ask says (seaLife.ts REQ, in this order)
struct Ask<'a>(&'a [f64]);
impl Ask<'_> {
    fn v3(&self, k: usize) -> [f64; 3] { [self.0[k], self.0[k + 1], self.0[k + 2]] }
}
/// what a look takes in: the eye, the way it looks, the cone's cosine and sine, and the view's four sides, turned inwards, with how far the eye
/// goes at its speed before the answer is in (m)
struct View { at: [f64; 3], fwd: [f64; 3], cone: [f64; 2], sides: [[f64; 3]; 4], n: usize, go: f64 }
impl View {
    /// how far a place is out of the cone (less than 0: in it)
    #[inline]
    fn out(&self, d: [f64; 3], d2: f64) -> f64 {
        let along = d[0] * self.fwd[0] + d[1] * self.fwd[1] + d[2] * self.fwd[2];
        js::max(0.0, d2 - along * along).sqrt() * self.cone[0] - along * self.cone[1]
    }
    /// whether a ball is wholly past one of the sides
    #[inline]
    fn past(&self, d: [f64; 3], r: f64) -> bool { self.sides[..self.n].iter().any(|s| d[0] * s[0] + d[1] * s[1] + d[2] * s[2] < -r - self.go) }
}

/// what lives under the water
#[wasm_bindgen]
pub struct Life {
    g: Rules,
    look: Look,
    /// the areas by their slots; those shown now in their order; their plants by the grid's cells (which area, which plant)
    slots: Vec<Option<Rc<Area>>>, list: Vec<Rc<Area>>, grid: Cells<Vec<[u32; 2]>>,
    k: Kitchen,
    asked: Option<Asked>,
    stamp: i64,
    /// the cells made in this ask, and how long that took (ms)
    made: u32, made_ms: f64,
    /// the grid's cells round the camera's, nearest first, for a range
    order: (f64, Vec<[i32; 2]>),
    /// groups pinned by the look-dev seam, always chosen
    pins: Vec<Rc<Group>>,
    /// the fish are to be sent whatever they are
    anew: bool,
    beds: Vec<Rc<Bed>>, schools: Vec<Rc<Shoals>>, cand: Vec<Cand>, near: Vec<(Rc<Group>, f64, f64)>,
    /// the plants laid out now and those of the ask before, each with where its rows start
    now: Vec<f32>, now_at: Vec<usize>, then: Vec<f32>, then_at: Vec<usize>,
    /// the fish chosen, a row a species a level, and those of the ask before
    swum: Vec<Vec<f32>>, swam: Vec<Vec<f32>>,
    /// what is sent (HEAD numbers, the plants' rows that changed, the fish), and what is said with it
    out: Vec<f32>, said: [f64; 10],
    /// the nearest one found: seaLife.ts FOUND
    found: Vec<f64>,
}

/// which of the layer's cells
#[derive(Clone, Copy, PartialEq)]
enum Of { Rock, Plants, Fish }

#[wasm_bindgen]
impl Life {
    /// the kinds' numbers as they were made (seaAmbient.ts rows), which are the formations, the predators and the bait, the
    /// way of the surge, and where the levels of detail end
    #[wasm_bindgen(constructor)]
    pub fn new(plants: &[f64], fish: &[f64], who: &[u32], surge: &[f64], look: &[f64]) -> Life {
        let made = Kinds::read(plants, fish);
        let lin = lin_table();
        let who: Vec<usize> = who.iter().map(|k| *k as usize).collect();
        let (np, nf, n) = (made.plants.len(), made.fish.len(), crate::reefrock::TOPS.0);
        let g = Rules {
            on_rock: made.plants.iter().map(|p| !p.formation && p.rock >= 0.7).collect(), on_sand: made.plants.iter().map(|p| !p.formation && p.rock <= 0.1).collect(),
            kinds: made.clone(), made, plant_set: vec![None; np], fish_set: vec![None; nf], rocks: false, plants: false, fish: false,
            forms: [who[0], who[1], who[2]], preds: [who[3], who[4], who[5], who[6]], baits: [who[7], who[8], who[9]],
            tops: std::array::from_fn(|_| vec![-1e9; n * n]), lin, ten: circle(10), twelve: circle(12),
            four: std::array::from_fn(|a| { let t = a as f64 * 1.571 + 0.4; [cos(t), sin(t)] }), fan: atan2(surge[0], surge[1]), rings: Vec::new(),
        };
        Life {
            g, look: Look::read(look), slots: Vec::new(), list: Vec::new(), grid: Cells::default(), k: Kitchen::default(), asked: None, stamp: 0, made: 0, made_ms: 0.0, order: (-1.0, Vec::new()), pins: Vec::new(), anew: true,
            beds: Vec::new(), schools: Vec::new(), cand: Vec::new(), near: Vec::new(), now: Vec::new(), now_at: vec![0; np * LEVELS + 1], then: Vec::new(), then_at: vec![0; np * LEVELS + 1],
            swum: vec![Vec::new(); nf * SWUM + 1], swam: vec![Vec::new(); nf * SWUM + 1],
            out: Vec::new(), said: [0.0; 10], found: Vec::new(),
        }
    }
    /// the kinds as the editor has them, and what of each is changed: what was made with the old numbers is forgotten
    pub fn kinds(&mut self, plants: &[f64], fish: &[f64], plant_set: &[f64], fish_set: &[f64]) {
        let g = &mut self.g;
        g.kinds = Kinds::read(plants, fish);
        g.plant_set = sets(plant_set);
        g.fish_set = sets(fish_set);
        let any = |form: bool| g.kinds.plants.iter().zip(&g.plant_set).any(|(p, s)| p.formation == form && s.is_some());
        (g.rocks, g.plants, g.fish) = (any(true), any(false), g.fish_set.iter().any(|s| s.is_some()));
        self.reset();
        self.anew = true;
    }
    /// a formation's top, when its model is made (reefrock.rs tops)
    pub fn tops(&mut self, form: usize, h: &[f32]) { self.g.tops[form] = h.to_vec(); }
    /// forget every cell (the ground or the water changed: the editor's sculpting, sea bed, classes; or a kind's numbers)
    pub fn reset(&mut self) { self.k.clear(); }

    /// an area laid out into a slot; how many fish it has
    pub fn area(&mut self, env: &Env, slot: usize, ring: &[f64], nums: &[f64], fish_cap: f64) -> f64 {
        if self.slots.len() <= slot { self.slots.resize_with(slot + 1, || None); }
        let a = lay_area(&self.g, env, ring, nums, fish_cap);
        let n = a.fish;
        self.slots[slot] = Some(Rc::new(a));
        n
    }
    pub fn drop_area(&mut self, slot: usize) { self.slots[slot] = None; }
    /// an area's box (5 numbers), its plants, its fish, its water
    pub fn about(&self, slot: usize) -> Vec<f64> {
        let Some(a) = &self.slots[slot] else { return Vec::new() };
        let mut v = a.about.to_vec();
        v.extend([a.bed.n() as f64, a.fish, a.water]);
        v
    }
    /// the areas shown now, by their slots in order, and their outlines (all in a row, `lens` corners each), which the layer everywhere keeps
    /// out of
    pub fn areas(&mut self, slots: &[u32], rings: &[f64], lens: &[u32]) {
        self.list = slots.iter().filter_map(|s| self.slots[*s as usize].clone()).collect();
        let mut at = 0;
        self.g.rings = lens.iter().map(|n| { let to = at + *n as usize * 2; let r = Ring::new(&rings[at..to]); at = to; r }).collect();
        self.k.clear_beds();
        self.grid.clear();
        for (ai, a) in self.list.iter().enumerate() {
            for (k, p) in a.bed.inst.chunks_exact(PLANT).enumerate() {
                self.grid.entry(key((p[0] as f64 / GRID).floor() as i32, (p[2] as f64 / GRID).floor() as i32)).or_default().push([ai as u32, k as u32]);
            }
        }
        self.anew = true;
    }

    /// which plants are drawn at which level of detail, and which fish, for an ask (seaLife.ts REQ). Plants: a row for each kind and level (kind
    /// x 3 + level) of those in its band and its fades. Each plant ends where it fades out: the small kinds sooner, and from the near level's
    /// end the plants thin out, by their own phase (the one drawn the same at every ask); formations go to the range, their levels by their
    /// size. A level that would hold more than its share of the cap is thinned evenly (by another of the plant's numbers). Fish: the groups in
    /// range and view, nearest first, whole, up to the cap, the chases to theirs
    pub fn select(&mut self, env: &Env, q: &[f64], room: &[u32]) {
        let t0 = now();
        let r = Ask(q);
        let (cam, fwd, up, vel) = (r.v3(0), r.v3(3), r.v3(6), r.v3(9));
        let [cone_c, cone_s, sin_h, cos_h, sin_v, cos_v] = [q[12], q[13], q[14], q[15], q[16], q[17]];
        let (range, cap, fish_cap) = (q[18], q[19], q[20]);
        let a = Asked { density: q[21], chases: q[22], cap: fish_cap };
        let (force, pm, fm, hunts, shoals) = (q[23] > 0.0, q[24] as i64 as u32, q[25] as i64 as u32, q[26] > 0.0, q[27] > 0.0);
        let (rules, budget) = (q[28] as u32, q[29]);
        // (from over the water: the lowest that is seen through it, and its surface; not a number: the eye is in the water, or nothing covers it)
        let above = !q[30].is_nan();
        let (floor, level) = (q[30], q[31]);
        let go = js::min(6.0, 0.08 * js::hypot3(vel[0], vel[1], vel[2]));
        let mut view = View { at: cam, fwd, cone: [cone_c, cone_s], sides: [[0.0; 3]; 4], n: 0, go };
        if rules & PLANES != 0 {
            let right = [fwd[1] * up[2] - fwd[2] * up[1], fwd[2] * up[0] - fwd[0] * up[2], fwd[0] * up[1] - fwd[1] * up[0]];
            for (side, s, c) in [(right, sin_h, cos_h), (up, sin_v, cos_v)] {
                // (a view as wide as that has no sides)
                if c < 0.02 { continue; }
                for sign in [1.0, -1.0] { view.sides[view.n] = std::array::from_fn(|k| s * fwd[k] + sign * c * side[k]); view.n += 1; }
            }
        }
        let forms_shown = self.g.kinds.plants.iter().enumerate().any(|(k, p)| p.formation && pm >> k & 1 == 1);
        let plants_shown = self.g.kinds.plants.iter().enumerate().any(|(k, p)| !p.formation && pm >> k & 1 == 1);
        let fish_shown = (0..self.g.kinds.fish.len()).any(|k| fm >> k & 1 == 1);
        // the layer's cells in the window (made as the budget allows)
        self.beds.clear(); self.schools.clear(); self.cand.clear(); self.near.clear();
        let deep = above.then_some(floor - 4.0);
        let mut pending = false;
        if a.density > 0.0 {
            self.asking(a);
            self.made = 0; self.made_ms = 0.0;
            self.stamp += 1;
            let t1 = now();
            let (x, y) = (cam[0], -cam[2]);
            // (where it will be in 2.5 s, at most a range and a half ahead)
            let sp = js::hypot(vel[0], vel[2]);
            let lead = if sp > 0.5 { js::min(2.5, (range * 1.5) / sp) } else { 0.0 };
            let to = [x, y, x + vel[0] * lead, y - vel[2] * lead];
            if forms_shown { pending |= self.window(Of::Rock, env, a, to, range * ROCK_REACH + 8.0, budget * 0.4, t1, deep); }
            if plants_shown { pending |= self.window(Of::Plants, env, a, to, range + 4.0, budget, t1, deep); }
            if fish_shown { pending |= self.window(Of::Fish, env, a, to, range + 40.0, budget * 1.4, t1, deep); }
        }
        let lod = Bands::new(&self.look, range, rules & SIZES != 0, 1.5 + go);
        let mut c = Chooser { g: &self.g, view: &view, range, lod: &lod, pm, above: above.then_some((floor, level)), count: [0; 3], cand: &mut self.cand };
        // the areas' plants, by their grid's cells round the camera
        let from = self.beds.len();
        if !self.list.is_empty() && pm != 0 {
            self.beds.extend(self.list.iter().map(|a| a.bed.clone()));
            if self.order.0 != range {
                let (far, n) = (range * 1.05, ((range * 1.05) / GRID).ceil() as i32 + 1);
                let mut o: Vec<([i32; 2], f64)> = Vec::new();
                for j in -n..=n { for i in -n..=n {
                    let d = js::max(0.0, js::hypot(i as f64, j as f64) - 1.42) * GRID;
                    if d <= far { o.push(([i, j], d)); }
                } }
                o.sort_by(|a, b| a.1.total_cmp(&b.1));
                self.order = (range, o.into_iter().map(|o| o.0).collect());
            }
            let (ci, cj) = ((cam[0] / GRID).floor() as i32, (cam[2] / GRID).floor() as i32);
            for o in &self.order.1 {
                let Some(cell) = self.grid.get(&key(ci + o[0], cj + o[1])) else { continue };
                for &[ai, k] in cell { c.consider(&self.list[ai as usize].bed, from as u32 + ai, k as usize, false); }
            }
        }
        for (b, bed) in self.beds[..from].iter().enumerate() {
            // (all of a cell out of range or out of the view)
            if c.none(bed) { continue; }
            // (inland water is not seen through from over it)
            let hid = above && bed.inland;
            for k in 0..bed.n() { c.consider(bed, b as u32, k, hid); }
        }
        let count = c.count;
        // each level's share kept when over its cap (sixteenths: a change moves a sixteenth)
        let keep: [f64; LEVELS] = std::array::from_fn(|l| {
            let lim = (cap * self.look.lod_share[l]).floor();
            js::max(1.0 / 16.0, if count[l] as f64 > lim { ((lim / count[l] as f64) * 16.0).floor() / 16.0 } else { 1.0 })
        });
        self.lay(&keep, rules & SIZES != 0, range, room, force);
        self.school(&view, range, fish_cap, a.chases, fm, hunts, shoals, rules & SPLIT != 0, above.then_some((floor, level)), force, [q[32], q[33], q[34]]);
        self.said[0] = pending as u32 as f64;
        self.said[1] = now() - t0;
        self.said[5] = (self.k.cells.len() + self.k.forms.len()) as f64;
        self.said[6] = self.k.shoals.len() as f64;
        self.said[7] = self.made as f64;
        self.said[8] = self.made_ms;
    }
    /// what was laid out by the last ask: where it lies and how long it is
    pub fn out(&self) -> *const f32 { self.out.as_ptr() }
    pub fn len(&self) -> usize { self.out.len() }
    /// and what goes with it: cells still to make, the time it took (ms), fish, groups, chases, the cells kept (plants and rock, fish), made,
    /// their time (ms), whether the fish are sent
    pub fn said(&self, k: usize) -> f64 { self.said[k] }

    /// the look-dev seam: a group of a species (or a chase of `pred` through `bait`, 0 or more) pinned at (x, y north); the first fish's numbers of
    /// its last part (none: it does not fit)
    #[allow(clippy::too_many_arguments)]
    pub fn show(&mut self, env: &Env, sp: usize, count: f64, pred: i32, bait: usize, x: f64, y: f64) -> Vec<f32> {
        let mut rnd = Rnd::new(hash32(int(x.floor()) ^ int(y.floor()).wrapping_mul(7919)));
        let t = &self.g.kinds;
        let c = if pred >= 0 { self.g.chase(t, pred as usize, bait, x, y, env, &mut rnd, 400.0) } else { self.g.group(t, sp, js::max(1.0, count), x, y, env, &mut rnd, None) };
        let Some(c) = c else { return Vec::new() };
        let a = c.parts[c.parts.len() - 1].1[..FISH].to_vec();
        self.pins.push(Rc::new(c));
        self.anew = true;
        a
    }
    /// the pins taken away
    pub fn unpin(&mut self) { self.pins.clear(); self.anew = true; }

    /// the nearest of the kinds asked for (bits) to the camera: among the areas' and the cells round it; else round the nearest places where the
    /// first of them can live; else one made there. What was found (seaLife.ts FOUND; none: empty)
    #[allow(clippy::too_many_arguments)]
    pub fn nearest(&mut self, env: &Env, cx: f64, cz: f64, plants: u32, fish: u32, hunts: bool, shoals: bool, density: f64, chases: f64, fish_cap: f64) -> Vec<f64> {
        self.found.clear();
        let a = Asked { density, chases, cap: fish_cap };
        let mut n = Nearest { env, at: [cx, cz], plants, fish, hunts, shoals, best: f64::INFINITY, ans: Vec::new() };
        for a in &self.list {
            if plants != 0 { n.bed(&self.g, &a.bed); }
            if fish != 0 { for c in &a.groups { n.group(c); } }
        }
        if density > 0.0 { self.near_cells(&mut n, a, cx, -cz, 2); }
        if !n.ans.is_empty() { return n.ans; }
        // where the first of the kinds lives
        let k = (0..self.g.kinds.plants.len()).find(|q| plants >> q & 1 == 1);
        let f = if hunts && !shoals { Some(self.g.preds[0]) } else { (0..self.g.kinds.fish.len()).find(|q| fish >> q & 1 == 1) };
        let (lo, hi, kind) = match (k, f) {
            (Some(k), _) => { let p = &self.g.kinds.plants[k]; (p.depth[1], p.depth[2], p.water) }
            (_, Some(f)) => { let p = &self.g.kinds.fish[f]; (js::max(p.depth[0], p.over[0] + 1.0), p.depth[1], p.water) }
            _ => return n.ans,
        };
        let (mut at, mut first) = (0.0, None);
        for _ in 0..10 {
            if !n.ans.is_empty() { break; }
            let Some(s) = wet_spot(env, cx, -cz, kind, lo, hi, at) else { break };
            if first.is_none() { first = Some(s); }
            if density > 0.0 { self.near_cells(&mut n, a, s[0], s[1], 1); }
            at = s[2] + 90.0;
        }
        let Some([x, y, _]) = first else { return n.ans };
        if !n.ans.is_empty() { return n.ans; }
        let mut rnd = Rnd::new(hash32(int(x.floor()) ^ int(y.floor()).wrapping_mul(7919)));
        let g = &self.g;
        if let Some(k) = k {
            let p = &g.kinds.plants[k];
            let size = (p.size[0] + p.size[1]) / 2.0;
            if p.formation { let level = env.water(x, y); if let Some(l) = g.formation(p, x, y, size, level, env, &mut rnd) { n.plant(g, k, l); } }
            else { let bed = env.height(x, y); n.plant(g, k, g.plant(p, x, y, bed, &mut rnd, size).0); }
        } else if let Some(f) = f {
            let p = &g.kinds.fish[f];
            let c = if hunts && !shoals { g.chase(&g.kinds, f, g.baits[0], x, y, env, &mut rnd, 400.0) }
                else { g.group(&g.kinds, f, js::max(1.0, js::round((p.group[0] + p.group[1]) / 2.0)), x, y, env, &mut rnd, None) };
            if let Some(c) = c { n.group(&c); }
        }
        n.ans
    }
}

/// where the levels of detail end, as the page's shaders have them too (species.ts, each by its name there)
struct Look { lod_share: [f64; LEVELS], plant_lods: [f64; 2], plant_fade: f64, formation_lods: [f64; 2], thin_end: f64, size_lods: [[f64; 2]; 2], size_fade: f64, fish_px: [f64; SWUM - 1], fish_fade: f64 }
impl Look {
    fn read(v: &[f64]) -> Look {
        Look { lod_share: [v[0], v[1], v[2]], plant_lods: [v[3], v[4]], plant_fade: v[5], formation_lods: [v[6], v[7]], thin_end: v[8], size_lods: [[v[9], v[10]], [v[11], v[12]]], size_fade: v[13], fish_px: [v[14], v[15], v[16]], fish_fade: v[17] }
    }
}

/// where the levels end for a range; `sizes`: by a plant's own size as well, and then with up to `slack` (m) about each band for how far the eye
/// goes before the next answer is in
struct Bands<'a> { look: &'a Look, end: [f64; 2], fade: f64, sizes: bool, slack: f64 }
impl Bands<'_> {
    fn new(look: &Look, range: f64, sizes: bool, slack: f64) -> Bands<'_> { Bands { look, end: [look.plant_lods[0] * range, look.plant_lods[1] * range], fade: look.plant_fade * range, sizes, slack } }
    /// a plant's levels at a distance as the range alone has them, and those it is sent for
    #[inline]
    fn of(&self, p: &Plant, size: f64, d: f64) -> [u8; 2] {
        let [b1, b2] = self.end;
        let form = p.formation;
        let e = if form { [js::max(b1, size * self.look.formation_lods[0]), js::max(b2, size * self.look.formation_lods[1])] } else { [b1, b2] };
        let was = (d < e[0]) as u8 | ((d >= e[0] - self.fade && d < e[1]) as u8) << 1 | ((d >= e[1] - self.fade) as u8) << 2;
        if !self.sizes || form { return [was, was]; }
        let by = &self.look.size_lods[p.loose as usize];
        let e = [js::min(b1, size * by[0]), js::min(b2, size * by[1])];
        let f = [js::min(self.fade, self.look.size_fade * e[0]), js::min(self.fade, self.look.size_fade * e[1])];
        // (a fade as long as the range's needs none; the shorter it is, the more of it one step goes through)
        let s = f.map(|f| self.slack * (1.0 - f / self.fade));
        [was, (d < e[0] + s[0]) as u8 | ((d >= e[0] - f[0] - s[0] && d < e[1] + s[1]) as u8) << 1 | ((d >= e[1] - f[1] - s[1]) as u8) << 2]
    }
}

struct Chooser<'a> { g: &'a Rules, view: &'a View, range: f64, lod: &'a Bands<'a>, pm: u32, above: Option<(f64, f64)>, count: [u32; LEVELS], cand: &'a mut Vec<Cand> }
impl Chooser<'_> {
    /// whether nothing of a cell can be in range and in the cone: by the ball round it
    fn none(&self, b: &Bed) -> bool {
        if b.n() == 0 { return true; }
        let d: [f64; 3] = std::array::from_fn(|a| b.middle[a] - self.view.at[a]);
        let d2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
        let far = js::max(self.range * ROCK_REACH, self.range + LANDMARK * 0.5) + b.half + 0.01;
        d2 > far * far || self.view.out(d, d2) > b.half + b.big + 1.01
    }
    /// a plant: of a kind shown (and standing on one), in range, in view, in which bands; kept as a candidate. `hid`: it cannot be seen from
    /// where the eye is
    #[inline]
    fn consider(&mut self, b: &Bed, bed: u32, k: usize, hid: bool) {
        let s = b.sp[k] as usize;
        if self.pm >> s & 1 == 0 { return; }
        if let Some(on) = b.on.get(k) { if *on > 0 && self.pm >> (on - 1) & 1 == 0 { return; } }
        let i = &b.inst[k * PLANT..(k + 1) * PLANT];
        let (d, size) = ([i[0] as f64 - self.view.at[0], i[1] as f64 - self.view.at[1], i[2] as f64 - self.view.at[2]], i[4] as f64);
        let (p, range) = (&self.g.kinds.plants[s], self.range);
        // (a big formation is a landmark: drawn beyond the plants' range)
        let reach = if p.formation { if size >= LANDMARK { range * ROCK_REACH } else { range + size * 0.5 } } else { p.reach * range };
        let d2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
        if d2 >= reach * reach { return; }
        // (in the view's cone, the plant's own size round it: the distance from its middle to the cone's side)
        let rad = (if p.formation { size * 0.6 } else { size }) + 1.0;
        if self.view.out(d, d2) > rad { return; }
        // (where it ends: a plant of a low phase goes on to the kind's reach, one of a high phase stops soon after the near level's end;
        // formations to the end)
        let (off, ph, b1) = (d2.sqrt(), i[6] as f64, self.lod.end[0]);
        let end = if p.formation { reach } else { js::min(reach, b1 + 2.0 * self.lod.fade + (reach - b1) * js::min(1.0, (1.0 - ph) / (1.0 - self.lod.look.thin_end))) };
        if off >= end { return; }
        let [was, mask] = self.lod.of(p, size, off);
        for l in 0..LEVELS { self.count[l] += (was >> l & 1) as u32; }
        if hid || self.view.past(d, rad) { return; }
        if let Some((floor, level)) = self.above {
            // (its top: a plant is drawn up to 1.45 times its size high, stretched and a little larger far off; a rock not 0.6)
            let top = i[1] as f64 + size * if p.formation { 0.6 } else { 1.45 };
            if top < floor || (top < level - SHOAL && self.view.at[1] - top < HANDS * (off - size)) { return; }
        }
        self.cand.push(Cand { bed, k: k as u32, end: end as f32, mask, was });
    }
}

impl Life {
    /// the numbers the cells are made with: others, and they are all made again
    fn asking(&mut self, a: Asked) { if self.asked != Some(a) { self.reset(); self.asked = Some(a); } }

    /// the cells round the camera's (`to`: x, y north, and where it is going) within `r` of it, by distance, then those within `r` of where it
    /// is going; each made if it is not yet while the budget lasts, and those in range noted down. `deep`: cells whose bed all lies under this
    /// are passed over (nothing of them is seen). Whether any of those round the camera is still to make
    #[allow(clippy::too_many_arguments)]
    fn window(&mut self, of: Of, env: &Env, a: Asked, to: [f64; 4], r: f64, budget: f64, t0: f64, deep: Option<f64>) -> bool {
        let size = if of == Of::Fish { FISH_CELL } else { CELL };
        let mut pending = false;
        // (what keeps to the surface, or leaps, is seen over any bed)
        let top = self.g.kinds.fish.iter().any(|k| k.surface || k.leap[0] > 0.0);
        for ahead in [false, true] {
            let (cx, cy) = if ahead { (to[2], to[3]) } else { (to[0], to[1]) };
            if ahead && cx == to[0] && cy == to[1] { break; }
            let (n, ci, cj) = ((r / size).ceil() as i32 + 1, (cx / size).floor() as i32, (cy / size).floor() as i32);
            // (nearest first: rings of cells outwards)
            for ring in 0..=n { for dj in -ring..=ring {
                let edge = dj.abs() == ring;
                let mut di = -ring;
                while di <= ring {
                    let (i, j) = (ci + di, cj + dj);
                    di += if edge || ring == 0 { 1 } else { 2 * ring };
                    // (the cell's nearest point to the centre)
                    let dx = js::max(js::max(i as f64 * size - cx, 0.0), cx - (i + 1) as f64 * size);
                    let dy = js::max(js::max(j as f64 * size - cy, 0.0), cy - (j + 1) as f64 * size);
                    if dx * dx + dy * dy > r * r { continue; }
                    if let Some(deep) = deep.filter(|_| of != Of::Fish || !top) {
                        let up = if of == Of::Fish { (0..16).map(|q| self.k.bed(env, i * 4 + q % 4, j * 4 + q / 4)).fold(f64::NEG_INFINITY, f64::max) } else { self.k.bed(env, i, j) };
                        if up < deep { continue; }
                    }
                    let (k, stamp) = (key(i, j), self.stamp);
                    let have = match of { Of::Rock => self.k.forms.contains_key(&k), Of::Plants => self.k.cells.contains_key(&k), Of::Fish => self.k.shoals.contains_key(&k) };
                    if !have {
                        let tm = now();
                        if tm - t0 > budget && !(ring == 0 && !ahead) { if !ahead { pending = true; } continue; }
                        self.make(of, env, i, j, a);
                        self.made += 1;
                        self.made_ms += now() - tm;
                    }
                    let fresh = |u: &mut i64| { let f = *u != stamp; *u = stamp; f && !ahead };
                    match of {
                        Of::Fish => if let Some(c) = self.k.shoals.get_mut(&k) { if fresh(&mut c.used) { self.schools.push(c.it.clone()); } },
                        _ => if let Some(c) = (if of == Of::Rock { &mut self.k.forms } else { &mut self.k.cells }).get_mut(&k) { if fresh(&mut c.used) && c.it.n() > 0 { self.beds.push(c.it.clone()); } },
                    }
                }
            } }
        }
        // (drop the cells not used for a while, the oldest first, when there are more than the window and the margin)
        match of { Of::Rock => trim(&mut self.k.forms, KEEP[0], self.stamp), Of::Plants => trim(&mut self.k.cells, KEEP[1], self.stamp), Of::Fish => trim(&mut self.k.shoals, KEEP[2], self.stamp) }
        pending
    }
    /// a cell made and put in, if it is not
    fn make(&mut self, of: Of, env: &Env, i: i32, j: i32, a: Asked) {
        let (k, g) = (key(i, j), &self.g);
        match of {
            Of::Rock => { self.k.form(g, env, i, j, a.density); }
            Of::Plants => if !self.k.cells.contains_key(&k) { let it = self.k.cell(g, env, i, j, a.density); self.k.no += 1; self.k.cells.insert(k, Kept { used: -1, no: self.k.no, it }); },
            Of::Fish => if !self.k.shoals.contains_key(&k) { let it = self.k.shoal(g, env, i, j, a); self.k.no += 1; self.k.shoals.insert(k, Kept { used: -1, no: self.k.no, it }); },
        }
    }
    /// the cells round (x, y north), `n` of each kind of cell out from its own, made now whatever they take, for the nearest of a kind
    fn near_cells(&mut self, near: &mut Nearest, a: Asked, x: f64, y: f64, n: i32) {
        self.asking(a);
        let (ci, cj, fi, fj) = ((x / CELL).floor() as i32, (y / CELL).floor() as i32, (x / FISH_CELL).floor() as i32, (y / FISH_CELL).floor() as i32);
        let (rock, plants) = self.g.kinds.plants.iter().enumerate().fold((false, false), |(r, p), (k, q)| { let on = near.plants >> k & 1 == 1; (r || (on && q.formation), p || (on && !q.formation)) });
        for dj in -n..=n { for di in -n..=n {
            let (i, j) = (ci + di, cj + dj);
            if rock { self.make(Of::Rock, near.env, i, j, a); if let Some(c) = self.k.forms.get_mut(&key(i, j)) { c.used = self.stamp; near.bed(&self.g, &c.it); } }
            if plants { self.make(Of::Plants, near.env, i, j, a); if let Some(c) = self.k.cells.get_mut(&key(i, j)) { c.used = self.stamp; near.bed(&self.g, &c.it); } }
            if near.fish != 0 && di.abs() <= 1 && dj.abs() <= 1 {
                self.make(Of::Fish, near.env, fi + di, fj + dj, a);
                if let Some(c) = self.k.shoals.get_mut(&key(fi + di, fj + dj)) { c.used = self.stamp; for g in &c.it.groups { near.group(g); } }
            }
        } }
    }

    /// the plants chosen, thinned to their levels' shares and laid side by side, and those rows of them that are not as they were last sent
    fn lay(&mut self, keep: &[f64; LEVELS], sizes: bool, range: f64, room: &[u32], force: bool) {
        let rows = self.g.kinds.plants.len() * LEVELS;
        let thin = |b: &Bed, k: usize| { let t = b.inst[k * PLANT + 6] as f64 * 7.31; t - t.trunc() };
        // (how many of each row there are, by sixteenths of the number they are thinned by, which a row with less room than that is thinned to)
        let mut bins = vec![[0u32; 16]; rows];
        for c in &mut self.cand {
            let b = &self.beds[c.bed as usize];
            let (k, t) = (c.k as usize, thin(b, c.k as usize));
            let s = b.sp[k] as usize;
            if sizes && !self.g.kinds.plants[s].formation {
                // (thinned as its level by the range is, whichever model it has: one that the next level thins away is gone where that begins)
                let kept = (0..LEVELS).fold(0u8, |m, l| m | ((c.was >> l & 1 == 1 && t < keep[l]) as u8) << l);
                if kept == 0 { c.mask = 0; continue; }
                for l in 0..2 { if kept & 1 << l != 0 && t >= keep[l + 1] { c.end = c.end.min((self.look.plant_lods[l] * range) as f32); break; } }
            } else { for l in 0..LEVELS { if t >= keep[l] { c.mask &= !(1 << l); } } }
            for l in 0..LEVELS { if c.mask >> l & 1 == 1 { bins[s * LEVELS + l][(t * 16.0) as usize] += 1; } }
        }
        let mut most = vec![16u8; rows];
        std::mem::swap(&mut self.now, &mut self.then);
        std::mem::swap(&mut self.now_at, &mut self.then_at);
        let mut at = 0;
        for r in 0..rows {
            let mut n: u32 = bins[r].iter().sum();
            if let Some(room) = room.get(r) { while n > *room && most[r] > 0 { most[r] -= 1; n -= bins[r][most[r] as usize]; } }
            self.now_at[r] = at;
            at += n as usize * PLANT;
        }
        self.now_at[rows] = at;
        self.now.clear();
        self.now.resize(at, 0.0);
        let mut fill = self.now_at.clone();
        for c in &self.cand {
            if c.mask == 0 { continue; }
            let b = &self.beds[c.bed as usize];
            let (k, s) = (c.k as usize, b.sp[c.k as usize] as usize);
            let i = &b.inst[k * PLANT..(k + 1) * PLANT];
            let (t, ph) = (thin(b, k), i[6] as f64);
            // (its height and turn in one number, its level with its phase: species.ts SEA_INST. A loose rock's level is four more, once its levels
            // are its size's: its material is the formations', whose are not)
            let turn = i[3] as f64 / (PI * 2.0);
            let turn = turn - turn.trunc() + 1.0;
            let tall = ((i[4] as f64 * 1000.0).floor() + (turn - turn.trunc()) * 0.999) as f32;
            let p = &self.g.kinds.plants[s];
            let loose = if sizes && p.loose { 4.0 } else { 0.0 };
            for l in 0..LEVELS {
                let r = s * LEVELS + l;
                if c.mask >> l & 1 == 0 || (t * 16.0) as u8 >= most[r] { continue; }
                self.now[fill[r]..fill[r] + PLANT].copy_from_slice(&[i[0], i[1], i[2], c.end, tall, i[5], (loose + l as f64 + ph) as f32, i[7]]);
                fill[r] += PLANT;
            }
        }
        self.out.clear();
        self.out.resize(HEAD, 0.0);
        for r in 0..rows {
            let new = &self.now[self.now_at[r]..self.now_at[r + 1]];
            // (as it is on the page already: not sent)
            if !force && *new == self.then[self.then_at[r]..self.then_at[r + 1]] { self.out[r] = -1.0; continue; }
            self.out[r] = (new.len() / PLANT) as f32;
            self.out.extend_from_slice(new);
        }
    }

    /// the fish: the groups in range and view, nearest first, whole, up to the cap (the chases to theirs); of those, by where each fish is at the
    /// page's clock, the ones in the view and the levels they may be drawn at before the next answer. `at`: the clock (s), and how many pixels a
    /// thing of a metre is high a metre off, and how high the sea stands (m)
    #[allow(clippy::too_many_arguments)]
    fn school(&mut self, view: &View, range: f64, cap: f64, chases_most: f64, fm: u32, hunts: bool, shoals: bool, split: bool, above: Option<(f64, f64)>, force: bool, at: [f64; 3]) {
        // (how many of a group's fish are of kinds shown)
        let seen = |g: &Group| g.parts.iter().filter(|p| fm >> p.0 & 1 == 1).map(|p| p.1.len() / FISH).sum::<usize>();
        let near = &mut self.near;
        let mut look = |g: &Rc<Group>| {
            if !(if g.chase { hunts } else { shoals }) || seen(g) == 0 { return; }
            let d: [f64; 3] = std::array::from_fn(|a| g.at[a] - view.at[a]);
            let d2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
            let off = d2.sqrt();
            if off - g.r > range || view.out(d, d2) > g.r + 2.0 { return; }
            near.push((g.clone(), js::max(0.0, off - g.r), off));
        };
        self.pins.iter().for_each(&mut look);
        self.list.iter().flat_map(|a| &a.groups).for_each(&mut look);
        self.schools.iter().flat_map(|c| &c.groups).for_each(&mut look);
        self.near.sort_by(|a, b| a.1.total_cmp(&b.1));
        std::mem::swap(&mut self.swum, &mut self.swam);
        self.swum.iter_mut().for_each(|r| r.clear());
        // (the last row: those about to leap, or in a leap, over again)
        let last_row = self.swum.len() - 1;
        let mut leapers = std::mem::take(&mut self.swum[last_row]);
        let (mut n, mut drawn, mut groups, mut chases, mut hunted) = (0usize, 0usize, 0.0, 0.0, 0.0);
        let look = &self.look;
        for (g, _, off) in self.near.drain(..) {
            let gn = seen(&g);
            if (n + gn) as f64 > cap || (g.chase && chases >= chases_most && !self.pins.iter().any(|p| Rc::ptr_eq(p, &g))) { continue; }
            n += gn;
            if g.chase { chases += 1.0; }
            // (one that cannot be seen takes its place in the count all the same: which others are drawn does not hang on where the eye looks)
            if view.past(std::array::from_fn(|a| g.at[a] - view.at[a]), g.r + 2.0) { continue; }
            let mut hid = false;
            if let Some((floor, level)) = above {
                let top = g.at[1] + if g.chase { 3.0 } else { 1.5 };
                hid = (split && g.inland) || (g.bed < floor && !g.top) || (top < level - SHOAL && view.at[1] - top < HANDS * (off - g.r));
                // (of a group that is not seen down there, those that leap: from a little before to a little after)
                if hid && !(split && g.parts.iter().any(|p| self.g.kinds.fish[p.0].leap[0] > 0.0)) { continue; }
            }
            if !hid { drawn += gn; }
            groups += 1.0;
            if g.chase { hunted += 1.0; }
            for (sp, a) in &g.parts {
                if fm >> sp & 1 == 0 { continue; }
                let (rows, kind) = (&mut self.swum[sp * SWUM..(sp + 1) * SWUM], &self.g.kinds.fish[*sp]);
                if !split { rows[0].extend_from_slice(a); continue; }
                // (how far a fish and the eye may go before the next answer is in: the page asks three times a second while there are fish)
                let slack = 0.3 + 0.5 * js::max(kind.speed * 1.5, if g.chase { kind.dash } else { 0.0 }) + 6.0 * view.go + if kind.leap[0] > 0.0 { 2.0 } else { 0.0 };
                for f in a.chunks_exact(FISH) {
                    if kind.leap[0] > 0.0 && f[13] > 0.0 {
                        let ([u, up, air, _], every) = (leap_at(f, at[0], at[2]), f[14].abs() as f64);
                        let soon = u > every - SOON || u < 2.0 * up + air + 1.5;
                        if hid && !soon { continue; }
                        // (its splashes: src/render/seaLife/splash.ts)
                        if above.is_some() && soon { leapers.extend_from_slice(f); }
                    } else if hid { continue; }
                    if hid { drawn += 1; }
                    let (p, len) = (pose(f, at[0], at[2]).0, f[7] as f64);
                    let d: [f64; 3] = std::array::from_fn(|a| p[a] - view.at[a]);
                    let off = (d[0] * d[0] + d[1] * d[1] + d[2] * d[2]).sqrt();
                    if off - slack > range || view.past(d, len + slack) { continue; }
                    // (where each level ends, by how long it is on the screen)
                    let end = |l: usize| len * at[1] / look.fish_px[l];
                    for (l, row) in rows.iter_mut().enumerate() {
                        if (l < SWUM - 1 && off - slack > end(l)) || (l > 0 && off + slack < end(l - 1) * (1.0 - look.fish_fade)) { continue; }
                        row.extend_from_slice(f);
                    }
                }
            }
        }
        self.swum[last_row] = leapers;
        self.said[2] = drawn as f64;
        self.said[3] = groups;
        self.said[4] = hunted;
        let send = force || self.anew || self.swum != self.swam;
        self.said[9] = send as u32 as f64;
        if !send { return; }
        self.anew = false;
        let from = self.g.kinds.plants.len() * LEVELS;
        for (r, row) in self.swum.iter().enumerate() {
            self.out[from + r] = (row.len() / FISH) as f32;
            self.out.extend_from_slice(row);
        }
    }
}

/// the cells not used for a while dropped, the oldest first, when there are more than are to be kept
fn trim<T>(m: &mut Cells<Kept<T>>, keep: usize, stamp: i64) {
    if m.len() <= keep { return; }
    let mut old: Vec<(i64, u64, u32)> = m.iter().filter(|(_, c)| stamp - c.used > 8).map(|(k, c)| (c.used, c.no, *k)).collect();
    old.sort_unstable();
    for (_, _, k) in old.iter().take(m.len() - keep) { m.remove(k); }
}

// ------------------------------------------------------------------ the nearest of a kind (the editor's Inspect)

struct Nearest<'a> { env: &'a Env, at: [f64; 2], plants: u32, fish: u32, hunts: bool, shoals: bool, best: f64, ans: Vec<f64> }
impl Nearest<'_> {
    /// (which plant, which fish, where, how big, the water over it and its bed, then its numbers)
    fn say(&mut self, plant: f64, fish: f64, at: [f64; 3], size: f64, inst: &[f64]) {
        let level = self.env.water(at[0], -at[2]);
        self.ans.clear();
        self.ans.extend([plant, fish, at[0], at[1], at[2], size, if level.is_nan() { 0.0 } else { level }, self.env.height(at[0], -at[2])]);
        self.ans.extend_from_slice(inst);
    }
    fn plant(&mut self, g: &Rules, k: usize, a: Laid) {
        let d = js::hypot(a[0] - self.at[0], a[2] - self.at[1]);
        // (a small seedling is passed over for a grown one a little further)
        let (s, z) = (a[4], g.kinds.plants[k].size);
        let cost = d + 30.0 * js::max(0.0, 1.0 - (s - z[0]) / js::max(1e-3, (z[1] - z[0]) * 0.5));
        if cost >= self.best { return; }
        self.best = cost;
        let turn = a[3] / (PI * 2.0);
        let turn = turn - turn.trunc() + 1.0;
        self.say(k as f64, -1.0, [a[0], a[1], a[2]], s, &[a[0], a[1], a[2], 1e6, (s * 1000.0).floor() + (turn - turn.trunc()) * 0.999, a[5], a[6], a[7]]);
    }
    fn bed(&mut self, g: &Rules, b: &Bed) {
        for (p, s) in b.inst.chunks_exact(PLANT).zip(&b.sp) { if self.plants >> s & 1 == 1 { self.plant(g, *s as usize, std::array::from_fn(|a| p[a] as f64)); } }
    }
    fn group(&mut self, g: &Group) {
        if !(if g.chase { self.hunts } else { self.shoals }) { return; }
        let Some((f, a)) = g.parts.iter().find(|p| self.fish >> p.0 & 1 == 1) else { return };
        let d = js::hypot(g.at[0] - self.at[0], g.at[2] - self.at[1]);
        if d >= self.best { return; }
        self.best = d;
        let one: Vec<f64> = a[..FISH].iter().map(|v| *v as f64).collect();
        self.say(-1.0, *f as f64, g.at, a[7] as f64, &one);
    }
}

/// the nearest place to (x, y north) with water of `kind` between `lo` and `hi` deep, and how far off: by rings outwards, wider the further;
/// none within 40 km
fn wet_spot(env: &Env, x: f64, y: f64, kind: f64, lo: f64, hi: f64, from: f64) -> Option<[f64; 3]> {
    let mut r = from;
    while r < 40000.0 {
        let n = js::max(1.0, js::min(96.0, ((r * 6.283) / js::max(20.0, r * 0.08)).ceil()));
        for q in 0..n as usize {
            let a = (q as f64 / n) * PI * 2.0 + r;
            let (px, py) = (x + cos(a) * r, y + sin(a) * r);
            let h = env.height(px, py);
            if kind == 0.0 && !(-h >= lo && -h <= hi) { continue; }
            let l = env.water(px, py);
            if !l.is_nan() && (kind == 2.0 || env.kind() == kind) && l - h >= lo && l - h <= hi { return Some([px, py, r]); }
        }
        r += js::max(12.0, r * 0.06);
    }
    None
}
