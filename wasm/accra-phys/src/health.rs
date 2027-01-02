//! A vehicle's condition (Kobina, 1 Jan 2027: fuel, health, wheels coming off, smoke, fire, explosions, dirt, rust, ageing, alarms, a respray). What each number
//! means, who writes it and who reads it: docs/game/vehicle-life.md. The page reads it from HEALTH_OFF. Every number one may want to change is a tunable (tune.rs, "Condition").
//!
//! How it goes: what a crash did to a vehicle is taken once a step from its hardest contact (`health_hit`, `health_blow`), by where it struck and how much speed it took from the vehicle, added
//! up over the one crash (a wall takes its speed in several steps), so the same wall at the same speed costs the same however the contacts fell. Its wheels are hurt by blows near them, by
//! a kerb's face and by a fall (vehicle.rs writes down both); what is left of each (`size`, `grip`, `drag`, `toe`) is read by vehicle.rs where it asks the ground what holds it up.
//!
//! Cost: a vehicle that is whole, parked and has nothing going on costs a comparison a step. One that is driven: its fuel and its engine, some twenty operations a step; its dirt, its age, its
//! smoke and its heat every twelfth step, each vehicle on its own. An explosion looks once round what is near it. Nothing is allocated but the loose wheel or lid itself.
use crate::layout::*;
use crate::props::{KIND_LID, KIND_WHEEL};
use crate::tune::{get, on, T};
use crate::vehicle::{two_wheeled, Vehicle, ROLE_BIKE, ROLE_BOAT, ROLE_QUAD};
use crate::world::{groups, DT, G_ALL, G_BUILDING, G_PROP};
use crate::{damage, hash32, push_ev, statics, Game, MODEL_REC};
use rapier3d::prelude::*;
use wasm_bindgen::prelude::*;

/// an explosion: slot, x, height, z (three.js, as every event's place), strength (1 a car's), what fuel was left (0 .. 1), which of its chain it is (0 the first)
pub const EV_BLAST: f32 = 27.0;
/// a wheel: slot, which, what (1 burst, 2 bent, 3 came off), x, height, z
pub const EV_WHEEL: f32 = 28.0;
/// a lid torn off: slot, which (0 the bonnet, 1 the boot), x, height, z
pub const EV_LID_OFF: f32 = 29.0;
/// an alarm goes: slot (-1: a parked car of the street's), x, height, z, for how long (s), its kind (0 the horn, 1 a siren)
pub const EV_ALARM: f32 = 30.0;
/// it has caught fire: slot, x, height, z
pub const EV_CATCH: f32 = 31.0;
/// bare metal on the road: slot, x, height, z, which way it goes (x, z: unit), how hard (0 .. 1)
pub const EV_SPARK: f32 = 32.0;

/// a wheel's bits in HL_WHEELS, three a wheel
pub const FLAT: u32 = 1;
pub const BENT: u32 = 2;
pub const GONE: u32 = 4;
/// what a model is (set_kinds): driven by a battery; the police's, an ambulance, a fire engine; its engine at the tail
pub const ELECTRIC: u8 = 1;
pub const OFFICIAL: u8 = 2;
pub const TAIL: u8 = 4;

/// a spring pressed in by more than this in a step is a step in the road, not its slope (m; vehicle.rs); a city's kerb is 15 cm
pub const KERB: f32 = 0.08;
/// a contact that took less speed than this is a lean, not a blow (m/s), and a crash is over once nothing has struck for so long (s)
const LEAN: f32 = 0.6;
const CRASH: f32 = 0.35;
/// the slow part runs once in so many steps (fuel and the engine every step)
const SLOW: u32 = 12;
/// the engine below this is dead, below BURNS it catches fire, below STEAM it steams, below DARK the smoke is dark (the agreement's)
const DEAD: f32 = 0.02;
const BURNS: f32 = 0.12;
const DARK: f32 = 0.35;
const STEAM: f32 = 0.55;
/// how long an engine smokes after it last ran (s), and the smoke after a fire
const WARM: f32 = 120.0;
/// one explosion takes at most so many of the street's cars, its people, its furniture; the street's alarms it sets off
const TAKES_CARS: usize = 3;
/// an explosion hurts whoever is in it, or right beside it, as a vehicle going at this would (m/s; by the odds of injury.rs nobody lives through it: the player lies as long as the longest lies)
const BLOWN: f32 = 24.0;
const TAKES_PEOPLE: usize = 4;
const TAKES_THINGS: usize = 6;
const RINGS: usize = 6;

/// what a vehicle's tank holds (litres, by role; a motorbike's fuel lasts as long as a lorry's: FuelFor) and how fast it empties against a car's
const TANK: [(f32, f32); 11] = [(50.0, 1.0), (42.0, 0.95), (80.0, 1.1), (76.0, 1.05), (70.0, 1.0), (220.0, 0.85), (260.0, 0.85), (12.0, 0.9), (0.0, 0.0), (14.0, 0.9), (60.0, 1.1)];

#[derive(Clone, Copy)]
pub struct Health {
    /// the record as the page reads it
    pub n: [f32; HEALTH_REC],
    /// every wheel as it should be: vehicle.rs then asks nothing of the four arrays below
    pub whole: bool,
    /// what its engine gives of its own (0: it has stopped), and the throttle it was given this step (vehicle.rs writes it)
    pub power: f32,
    pub gas: f32,
    /// how far the steering is pulled (rad, right +), and how far round its wobble is
    pub pull: f32,
    shake: f32,
    /// what is left of each wheel: its radius and its grip as shares, what it drags (of its load), how far it points out of true (rad)
    pub size: [f32; 4],
    pub grip: [f32; 4],
    pub drag: [f32; 4],
    pub toe: [f32; 4],
    /// this step's kerb strikes ((rise over KERB) x speed) and landings (m/s), written by vehicle.rs, taken here
    pub knocks: [f32; 4],
    pub falls: [f32; 4],
    /// it blew up: every window and lamp of it is broken (damage.rs)
    pub blown: bool,
    /// its own number (who it is), and what its model is (ELECTRIC ..)
    seed: u32,
    kind: u8,
    /// how hurt each wheel is (1: off), and how far it has gone on a flat (m)
    hurt: [f32; 4],
    ran: [f32; 4],
    /// the hole in its tank (0 .. 1: how fast it empties)
    hole: f32,
    /// the crash under way: the speed it has taken so far (m/s), and since its last contact (s)
    sum: f32,
    /// how it went as its crash began (m/s)
    began: Vector,
    since: f32,
    /// seconds of smoke left in a stopped engine, seconds since it blew up or burnt out (-1: it has not), how near it is to catching from what burns beside it (0 .. 1)
    warm: f32,
    ashes: f32,
    heat: f32,
    /// until it catches fire (s, -1: nothing says it will), the fuse it will have (0: its own long one), which of a chain it is
    soon: f32,
    short: f32,
    chain: u8,
    /// on fire
    burns: bool,
    /// the engine cut out for so much longer (s); since the last spark (s); how long each lid has stood in the wind (s); how long somebody has sat in the fire (s)
    cut: f32,
    spark: f32,
    flap: [f32; 2],
    cook: f32,
    /// it has an alarm; the player has driven it; until the alarm goes (s, -1: not)
    alarmed: bool,
    owned: bool,
    ring: f32,
    /// something is going on that needs a step of its own though it is parked
    pub busy: bool,
}
impl Default for Health {
    fn default() -> Self {
        let mut n = [0.0; HEALTH_REC];
        (n[HL_BODY], n[HL_ENGINE], n[HL_FUEL], n[HL_TANK], n[HL_FUSE]) = (1.0, 1.0, 0.6, 50.0, -1.0);
        Health {
            n, whole: true, power: 1.0, gas: 0.0, pull: 0.0, shake: 0.0, size: [1.0; 4], grip: [1.0; 4], drag: [0.0; 4], toe: [0.0; 4], knocks: [0.0; 4], falls: [0.0; 4], blown: false,
            seed: 0, kind: 0, hurt: [0.0; 4], ran: [0.0; 4], hole: 0.0, sum: 0.0, began: Vector::ZERO, since: 9.0, warm: 0.0, ashes: -1.0, heat: 0.0, soon: -1.0, short: 0.0, chain: 0, burns: false, cut: 0.0,
            spark: 0.0, flap: [0.0; 2], cook: 0.0, alarmed: false, owned: false, ring: -1.0, busy: false,
        }
    }
}

fn fract(x: f32) -> f32 { x - x.floor() }
/// a share of a number's hash, 0 .. 1
fn part(x: u32) -> f32 { (hash32(x) >> 8) as f32 / (1 << 24) as f32 }
fn over(x: f32, from: f32, to: f32) -> f32 { ((x - from) / (to - from).max(1e-3)).clamp(0.0, 1.0) }

/// How old, how dirty and how rusty a vehicle is before anybody touches it, as the street's are drawn (docs/game/vehicle-life.md; src/npc/wear.ts has the same sum, in the shader): by the paint
/// it came with and its model's slot. Age, dirt, rust
pub fn worn(paint: f32, model: f32, role: u32, taxi: bool, official: bool) -> [f32; 3] {
    let h = fract(paint * 0.00009173 + model * 0.618);
    let d = fract(paint * 0.0000513 + model * 0.377);
    let work = (4..=6).contains(&role);
    // (an ambulance and a police van are lorries by their role, and kept as the police's are)
    let (age, dirt) = if official { (0.1 + 0.2 * h, 0.05 + 0.15 * d) }
        else if work { (0.35 + 0.6 * h, 0.1 + 0.42 * d * d) }
        else if taxi { (0.3 + 0.5 * h, 0.05 + 0.25 * d * d) }
        else { (if h < 0.2 { 0.55 + 1.5 * (0.2 - h) } else { 0.05 + 0.5625 * (h - 0.2) }, 0.015 + 0.3 * d * d * d) };
    [age, dirt, ((age - 0.5) * 1.1).clamp(0.0, 1.0) * (0.4 + 0.6 * d)]
}

/// whether a vehicle has an alarm: most private cars that are not old; no bike, trotro, lorry, bus, taxi, nor one of the police's
fn has_alarm(role: u32, taxi: bool, official: bool, age: f32, seed: u32) -> bool {
    role <= 3 && !taxi && !official && age < 0.55 && part(seed ^ 0xa1a2) < get(T::HlAlarmShare)
}

impl Health {
    /// A vehicle's as it is found
    pub fn new(model: u32, role: u32, paint: f32, taxi: bool, kind: u8, seed: u32) -> Health {
        let mut h = Health { seed, kind, ..Health::default() };
        [h.n[HL_AGE], h.n[HL_DIRT], h.n[HL_RUST]] = worn(paint, model as f32, role, taxi, kind & OFFICIAL != 0);
        h.n[HL_TANK] = TANK[(role as usize).min(10)].0;
        // (most between a third and nearly full; one in some twelve runs low)
        let (a, b) = (part(seed ^ 0xf0e1), part(seed ^ 0x77b3));
        h.n[HL_FUEL] = if h.n[HL_TANK] <= 0.0 { 0.0 } else if b < 0.08 { 0.06 + 0.1 * a } else { 0.32 + 0.63 * a };
        h.alarmed = has_alarm(role, taxi, kind & OFFICIAL != 0, h.n[HL_AGE], seed);
        h
    }
    /// A craft's: her tank by her kind (a jet ski's is small), none for one that is paddled. No crash, fire or dirt of hers is this file's
    pub fn afloat(kind: u32, engine: bool, seed: u32) -> Health {
        let mut h = Health::new(0, ROLE_BOAT, 0.0, false, OFFICIAL, seed);
        [h.n[HL_AGE], h.n[HL_DIRT], h.n[HL_RUST]] = [0.3, 0.0, 0.0];
        h.n[HL_TANK] = if !engine { 0.0 } else if kind == accra_sea::craft_table::JET { 45.0 } else { 60.0 };
        if !engine { h.n[HL_FUEL] = 0.0; }
        h
    }
    /// wheel `i`'s bits
    /// its engine is at its tail: a bus's, and a model's marked so
    pub fn tail_engined(&self, role: u32) -> bool { self.kind & TAIL != 0 || role == 6 }
    pub fn bits(&self, i: usize) -> u32 { (self.n[HL_WHEELS] as u32 >> (3 * i)) & 7 }
    fn mark(&mut self, i: usize, bit: u32) { self.n[HL_WHEELS] = (self.n[HL_WHEELS] as u32 | bit << (3 * i)) as f32; self.whole = false; }
    /// it has no wheel there
    pub fn gone(&self, i: usize) -> bool { self.bits(i) & GONE != 0 }
    pub fn electric(&self) -> bool { self.kind & ELECTRIC != 0 }
    /// its engine can turn: not dead, not burnt, something left in the tank (a bicycle has none to ask)
    pub fn can_run(&self) -> bool { self.n[HL_ENGINE] > DEAD && self.n[HL_BURNT] < 1.0 && (self.n[HL_TANK] <= 0.0 || self.n[HL_FUEL] > 0.0) }
    /// it is on fire
    pub fn burning(&self) -> bool { self.burns }

    /// What is left of each wheel, for vehicle.rs: `speed` (m/s) for its wobble
    fn wheels_now(&mut self, v: f32, n: usize, lefts: [f32; 4], fronts: [bool; 4], radius: f32) {
        self.shake = (self.shake + v / radius.max(0.1) * DT) % std::f32::consts::TAU;
        let (sway, fast, going) = (self.shake.sin(), (v.abs() / 14.0).min(1.3), (v.abs() / 4.0).min(1.0));
        let mut pull = 0.0;
        for i in 0..n {
            let b = self.bits(i);
            (self.size[i], self.grip[i], self.drag[i], self.toe[i]) = (1.0, 1.0, 0.0, 0.0);
            if b == 0 { continue; }
            let worn = (self.ran[i] / get(T::HlRim).max(1.0)).min(1.0);
            let bad = self.hurt[i].clamp(0.3, 1.0);
            let mut p = 0.0;
            if b & GONE != 0 {
                // (the brake's disc, or the drum: steel on the road, hardly any hold sideways)
                (self.size[i], self.grip[i], self.drag[i]) = (0.46, 0.3, 0.5);
                p = 0.05;
            } else {
                if b & FLAT != 0 {
                    // (rubber under the rim, then the rim alone)
                    self.size[i] = 0.87 - 0.12 * worn;
                    self.grip[i] *= 0.68 - 0.26 * worn;
                    self.drag[i] += 0.035 + 0.1 * worn;
                    p += 0.014 + 0.014 * worn;
                }
                if b & BENT != 0 {
                    self.grip[i] *= 0.88;
                    self.drag[i] += 0.03 + 0.05 * bad;
                    // (toes out, and it wobbles as it turns)
                    self.toe[i] = lefts[i] * (0.03 + 0.07 * bad) + 0.03 * bad * sway * fast;
                    p += 0.012 + 0.02 * bad;
                }
            }
            // (`lefts`: -1 for a wheel on the left, 1 on the right, 0 in the middle; the steering goes to the side that drags)
            pull += lefts[i] * p * going * if fronts[i] { 1.0 } else { 0.35 } + if b & (BENT | FLAT) != 0 && fronts[i] { 0.012 * sway * fast } else { 0.0 };
        }
        self.pull = pull;
    }
}

/// a contact that took speed from a vehicle: how much, how it is weighed against the step's others, where and which way into it (the vehicle's frame)
#[derive(Clone, Copy)]
struct Blow { dv: f32, s: f32, at: Vector, into: Vector }
/// one of the street's parked cars about to have its alarm go: until then (s), where, its kind
#[derive(Clone, Copy)]
struct Ring { t: f32, at: Vector, kind: f32 }

#[derive(Default)]
pub struct Life {
    /// by model: what it is (set_kinds)
    kinds: Vec<u8>,
    blows: [Option<Blow>; VEH_CAP],
    rings: [Option<Ring>; RINGS],
    tick: u32,
    rng: u32,
    /// until another may blow up (s): a chain is a row of bangs, never one
    gap: f32,
}
impl Life {
    /// a slot has a new vehicle in it
    pub(crate) fn forget(&mut self, slot: usize) { if let Some(b) = self.blows.get_mut(slot) { *b = None; } }
    fn roll(&mut self) -> f32 { self.rng = hash32(self.rng.wrapping_add(0x9e37_79b9)); (self.rng >> 8) as f32 / (1 << 24) as f32 }
    fn kind(&self, m: usize) -> u8 { self.kinds.get(m).copied().unwrap_or(0) }
}

impl Game {
    pub(crate) fn health_write(vehicles: &[Option<Vehicle>], o: &mut [f32]) {
        for (k, v) in vehicles.iter().enumerate().take(VEH_CAP) {
            let r = HEALTH_OFF + k * HEALTH_REC;
            o[r..r + HEALTH_REC].copy_from_slice(&v.as_ref().map_or(Health::default().n, |v| v.health.n));
        }
    }
    /// The condition of a vehicle of model `m` come into the game, by the paint it came with and its own number
    pub(crate) fn health_new(&self, m: usize, role: u32, paint: f32, taxi: bool, seed: u32) -> Health { Health::new(m as u32, role, paint, taxi, self.life.kind(m), seed) }

    /// where a place of vehicle `slot` is, as events give it
    fn place(&self, p: Vector) -> [f32; 3] { [(p.x as f64 + self.ph.ox) as f32, p.y, (p.z as f64 - self.ph.oy) as f32] }

    /// Vehicle `slot` was struck at `at` (physics), the push `into` it, and lost `dv` of its speed this step: kept until the step is done, the hardest of its contacts (one that leans on the
    /// ground beside it is not what stopped it)
    pub(crate) fn health_hit(&mut self, slot: usize, at: Vector, into: Vector, dv: f32) {
        if dv < LEAN || slot >= VEH_CAP { return; }
        let Some(v) = self.vehicles[slot].as_ref().filter(|v| v.boat.is_none()) else { return };
        let s = dv * (1.0 - 0.9 * into.y.abs());
        if s < LEAN * 0.5 || self.life.blows[slot].is_some_and(|b| b.s >= s) { return; }
        let inv = self.ph.w.bodies[v.body].position().inverse();
        self.life.blows[slot] = Some(Blow { dv, s, at: inv * at, into: inv.rotation * into });
    }

    /// What the crash under way took this step: the engine, the body, the tank, a wheel near it, a lid
    fn health_blow(&mut self, slot: usize, b: Blow) {
        let Some(v) = self.vehicles[slot].as_mut() else { return };
        // (what was stopped by a thing that gave way went on again: knock_loose. What it lost in the end is what counts)
        let now = self.ph.w.bodies[v.body].linvel() - v.vel_before;
        let dv = b.dv.min(Vector::new(now.x, 0.0, now.z).length());
        if dv < LEAN { return; }
        let (role, model, half) = (v.role, v.model as usize, self.models[v.model as usize * MODEL_REC + 1] * 0.5);
        let (going, before) = (self.ph.w.bodies[v.body].linvel(), v.vel_before);
        let h = &mut v.health;
        if h.since > CRASH { (h.sum, h.began) = (0.0, before); }
        let was = h.sum;
        // (one crash's blows add up to what it has lost since it began, no more: a wing that scrapes along a rail is struck ten times, and goes on)
        h.sum = was.max(dv).max((was + dv).min((going - h.began).length()));
        h.since = 0.0;
        h.busy = true;
        let sum = h.sum;
        let took = |from: f32, to: f32| over(sum, from, to) - over(was, from, to);
        // ---- the engine, by how near the blow was to where it is and how squarely it came; the rest of it a little from anywhere
        let along = if h.kind & TAIL != 0 || role == 6 { -b.at.x } else { b.at.x } / half;
        let near = (over(along, 0.0, 0.5) * (0.55 + 0.45 * b.into.x.abs())).max(0.12);
        let took_all = took(get(T::HlFrom), get(T::HlDead));
        h.n[HL_ENGINE] = (h.n[HL_ENGINE] - took_all * near).max(0.0);
        h.n[HL_BODY] = (h.n[HL_BODY] - took_all * get(T::HlBody)).max(0.0);
        h.warm = WARM;
        // ---- the tank, at the tail (a battery lies under the floor; a bicycle has none)
        let tail = over(-b.at.x / half, 0.35, 0.85);
        let hit = (sum - get(T::HlTank)) / 8.0;
        let mut lit = false;
        if hit > 0.0 && tail > 0.0 && h.n[HL_TANK] > 0.0 && !h.electric() {
            let before = h.hole;
            h.hole = h.hole.max((0.25 + hit).min(1.0) * tail);
            lit = before < 0.45 && h.hole >= 0.45;
        }
        // ---- a fire it has already goes quicker
        if h.burns && h.n[HL_FUSE] > 0.0 { h.n[HL_FUSE] = (h.n[HL_FUSE] - dv * 0.6).max(0.05); }
        // ---- the wheels near it
        let mut hurt = [0.0f32; 4];
        // (near enough its middle line, it is both sides' alike)
        let across = b.at.z * over(b.at.z.abs() / v.wheels[0].mount.z.abs().max(0.3), 0.25, 0.6);
        // (a side that slides along a rail or a wall has the wing before its wheels: they get less of it)
        let on = (self.ph.w.bodies[v.body].rotation() * Vector::X).dot(going).abs();
        let slid = 1.0 - 0.35 * over(b.into.z.abs(), 0.6, 0.95) * over(on, 3.0, 8.0);
        for i in 0..v.n {
            let w = &v.wheels[i];
            let (dx, dz) = ((b.at.x - w.mount.x) * 0.77, (across - w.mount.z) * if two_wheeled(role) { 0.5 } else { 1.6 });
            let close = (1.0 - ((dx * dx + dz * dz).sqrt() * 0.31 / w.radius.max(0.2) - 0.8).max(0.0) / 0.9).clamp(0.0, 1.0);
            let close = close * slid;
            if close > 0.0 { hurt[i] = (over(sum * close, get(T::HlWheelFrom), get(T::HlWheelOff)) - over(was * close, get(T::HlWheelFrom), get(T::HlWheelOff))) * 1.02; }
        }
        // ---- the lids: the one it struck
        let square = b.into.x.abs() > 0.5;
        let tear = (sum > get(T::HlLid) && was <= get(T::HlLid) && square).then(|| if b.at.x > half * 0.7 { 0 } else if b.at.x < -half * 0.7 { 1 } else { 9 });
        let parked = !v.running;
        let _ = model;
        if lit && self.life.roll() < 0.75 { let t = 0.8 + 4.0 * self.life.roll(); if let Some(v) = self.vehicles[slot].as_mut() { if v.health.soon < 0.0 { v.health.soon = t; } } }
        for (i, by) in hurt.into_iter().enumerate() { if by > 0.0 { self.wheel_hurt(slot, i, by); } }
        if let Some(lid) = tear.filter(|l| *l < 2) { self.lid_off(slot, lid); }
        if parked { self.alarm_set(slot, 0.1); }
    }

    /// Wheel `i` of `slot` hurt by so much (1: as much as takes one off): flat or bent first, by which it is, then both, then off. A motorbike's and a bicycle's buckle and stay
    pub(crate) fn wheel_hurt(&mut self, slot: usize, i: usize, by: f32) {
        let Some(v) = self.vehicles.get_mut(slot).and_then(|v| v.as_mut()).filter(|v| i < v.n) else { return };
        // (a lorry's are made for more)
        let by = by * if v.role == 5 || v.role == 6 { 0.45 } else { 1.0 };
        let two = two_wheeled(v.role);
        let h = &mut v.health;
        if h.gone(i) { return; }
        h.hurt[i] = (h.hurt[i] + by).min(if two { 0.95 } else { 2.0 });
        h.busy = true;
        let (hurt, was) = (h.hurt[i], h.bits(i));
        let first = if part(h.seed ^ (i as u32) << 8 ^ 0x51) < 0.5 && v.role != ROLE_BIKE { FLAT } else { BENT };
        let mut want = was;
        if hurt > 0.2 { want |= if was == 0 { first } else { 0 }; }
        if hurt > 0.5 { want |= FLAT | BENT; }
        for (bit, what) in [(FLAT, 1.0), (BENT, 2.0)] {
            if want & bit == 0 || was & bit != 0 { continue; }
            self.wheel_mark(slot, i, bit, what);
        }
        if let Some(Some(v)) = self.vehicles.get_mut(slot) {
            let h = &mut v.health;
            if h.bits(i) & BENT != 0 { h.n[HL_BEND + i] = (0.07 + 0.3 * (hurt - 0.2).clamp(0.0, 0.8)) * if part(h.seed ^ (i as u32) << 9) < 0.7 { 1.0 } else { -1.0 }; }
        }
        if hurt >= 1.0 { self.wheel_off(slot, i); }
    }
    fn wheel_mark(&mut self, slot: usize, i: usize, bit: u32, what: f32) {
        let Some(Some(v)) = self.vehicles.get_mut(slot) else { return };
        v.health.mark(i, bit);
        let at = *self.ph.w.bodies[v.body].position() * v.wheels[i].mount;
        let p = self.place(at);
        push_ev(&mut self.ev, [EV_WHEEL, slot as f32, i as f32, what, p[0], p[1], p[2], 0.0]);
    }

    /// Wheel `i` comes off: a body of its own that rolls on as fast as it went
    pub(crate) fn wheel_off(&mut self, slot: usize, i: usize) {
        let Some(Some(v)) = self.vehicles.get_mut(slot) else { return };
        if i >= v.n || v.health.gone(i) || two_wheeled(v.role) { return; }
        v.health.mark(i, GONE);
        v.health.busy = true;
        v.health.n[HL_BEND + i] = 0.0;
        let (w, b) = (&v.wheels[i], &self.ph.w.bodies[v.body]);
        let pose = *b.position();
        let side = w.mount.z.signum();
        let wide = w.radius * if v.role == 5 || v.role == 6 { 0.5 } else { 0.36 };
        let from = w.mount - Vector::Y * w.drop;
        let (vel, spin) = (b.velocity_at_point(pose * from), b.angvel());
        // (what the crash that took it stopped is the car, not the wheel: thrown from the corner, it rolls off the way it was pushed out)
        let (along, lost) = (vel.dot(pose.rotation * Vector::X), (v.vel_before - b.linvel()).length());
        let (yaw, go) = if lost > 3.0 { (0.9 * side, along.max(0.5 * lost)) } else { (0.12 * side, along) };
        let way = pose.rotation * Rotation::from_rotation_y(-yaw);
        // (out along its axle until it is clear of the arch, at least half its own width; pushed on out, harder by a harder blow, and its top with it: one that does not roll falls on its face)
        let (push, tip) = (1.1 + 0.16 * lost.min(14.0), 2.4 - 1.8 * over(go.abs(), 2.0, 8.0));
        let (r, model, kg) = (w.radius, v.model, match v.role { 5 | 6 => 75.0, ROLE_QUAD => 9.0, _ => 19.0 } * (w.radius / 0.31).powi(2).min(1.6));
        let out = way * Vector::X * go - pose.rotation * Vector::X * along;
        let shape = SharedShape::cylinder(wide * 0.5, r);
        let lie = Pose::from_parts(Vector::ZERO, Rotation::from_rotation_x(std::f32::consts::FRAC_PI_2));
        let body = v.body;
        let gap = self.clear_by(body, &shape, Pose::from_parts(pose * from, way) * lie, pose.rotation * Vector::Z * side, (wide * 0.5).max(0.1), 0.9);
        let at = pose * (from + Vector::Z * side * gap.unwrap_or(wide));
        self.props.part(&mut self.ph, shape, lie, at, way, kg, vel + out + pose.rotation * Vector::new(0.0, 0.6 + 0.05 * go.abs(), side * push),
            spin + way * Vector::new(side * tip, 0.0, -go / r), KIND_WHEEL, model as f32, slot as f32, i as f32, false);
        let p = self.place(at);
        push_ev(&mut self.ev, [EV_WHEEL, slot as f32, i as f32, 3.0, p[0], p[1], p[2], 0.0]);
    }

    /// The tyres of `slot`'s wheels that are still on burn off them: it stands on its rims
    fn tyres_burn(&mut self, slot: usize) {
        let Some(Some(v)) = self.vehicles.get_mut(slot) else { return };
        let (n, h) = (v.n, &mut v.health);
        for i in 0..n {
            if h.gone(i) { continue; }
            h.mark(i, FLAT);
            h.ran[i] = get(T::HlRim);
        }
        h.busy = true;
    }

    /// How far along `way` a part at `at` must go to be clear of vehicle `body`'s own hull (m; `least` at the least). None: further than `most`
    fn clear_by(&self, body: RigidBodyHandle, shape: &SharedShape, at: Pose, way: Vector, least: f32, most: f32) -> Option<f32> {
        let mut gap = least;
        while gap <= most {
            let p = Pose::from_parts(at.translation + way * gap, at.rotation);
            let meets = self.ph.w.bodies[body].colliders().iter().map(|c| &self.ph.w.colliders[*c])
                .any(|c| matches!(rapier3d::parry::query::contact(&p, shape.as_ref(), c.position(), c.shape(), 0.02), Ok(Some(_))));
            if !meets { return Some(gap); }
            gap += 0.05;
        }
        None
    }

    /// The wheels and the lids that have come to rest against the vehicle they are off, on its roof or under its side: each pushed off the nearer side of it. Every SLOW-th step, and only while
    /// there are any this young
    fn parts_off(&mut self) {
        for (body, slot) in self.props.young(&self.ph) {
            let Some(v) = self.vehicles.get(slot).and_then(|v| v.as_ref()) else { continue };
            let t = &self.models[v.model as usize * MODEL_REC..];
            let car = &self.ph.w.bodies[v.body];
            let (pose, goes) = (*car.position(), car.linvel());
            let at = pose.inverse() * self.ph.w.bodies[body].translation();
            if at.x.abs() > t[1] * 0.5 + 0.15 || at.z.abs() > t[2] * 0.5 + 0.1 || at.y > t[3] + 0.7 { continue; }
            let side = if at.z < 0.0 { -1.0 } else { 1.0 };
            let b = &mut self.ph.w.bodies[body];
            b.set_linvel(goes + pose.rotation * Vector::new(0.0, 1.7, side * 2.3), true);
        }
    }

    /// The bonnet (0) or the boot (1) torn off: a body of its own, thrown up and back by what tore it
    pub(crate) fn lid_off(&mut self, slot: usize, lid: usize) {
        let Some(v) = self.vehicles.get(slot).and_then(|v| v.as_ref()).filter(|v| v.health.n[HL_OFF] as u32 & (1 << lid) == 0) else { return };
        let (model, body, t) = (v.model, v.body, v.lids.at[lid].clamp(0.0, 1.0));
        // (a model with none that opens keeps it)
        let Some((_, half, mid, turn)) = self.lids.torn(model, lid, t * t * (3.0 - 2.0 * t)) else { return };
        let pose = *self.ph.w.bodies[body].position();
        let (a, c) = (self.life.roll() - 0.5, self.life.roll());
        let shape = SharedShape::cuboid(half.x, half.y.max(0.03), half.z);
        // (out of its opening first: up, or off the end it is at, whichever is the shorter way clear of the body. A tailgate that stands goes back, a lid that lies goes up)
        let end = if lid == 0 { 1.0 } else { -1.0 };
        let ways = [Vector::Y, Vector::new(end, 0.25, 0.0).normalize()].map(|w| (w, self.clear_by(body, &shape, pose * Pose::from_parts(mid, turn), pose.rotation * w, 0.1, 1.5)));
        let (way, gap) = ways.into_iter().min_by(|a, b| a.1.unwrap_or(9.0).total_cmp(&b.1.unwrap_or(9.0))).unwrap();
        let at = pose * (mid + way * gap.unwrap_or(0.3));
        let b = &self.ph.w.bodies[body];
        let (vel, spin) = (b.velocity_at_point(at), b.angvel());
        // (the bonnet up and back over the screen, the boot up and behind; both to one side, so that they come down beside the vehicle and not on it)
        let aside = if c < 0.5 { -2.6 - c } else { 2.1 + c };
        let throw = if way.y > 0.9 { Vector::new(if lid == 0 { -1.6 } else { -2.6 }, 4.4 + 0.05 * vel.length(), aside) } else { Vector::new(end * 2.6, 2.2, aside * 0.5) };
        self.props.part(&mut self.ph, shape, Pose::IDENTITY, at, pose.rotation * turn, 16.0, vel * 0.8 + pose.rotation * throw,
            spin + pose.rotation * Vector::new(a * 3.0 + aside * 0.8, a * 2.0, end * 3.5), KIND_LID, model as f32, slot as f32, lid as f32, gap.is_some());
        if let Some(Some(v)) = self.vehicles.get_mut(slot) {
            v.health.n[HL_OFF] = (v.health.n[HL_OFF] as u32 | 1 << lid) as f32;
            (v.lids.at[lid], v.lids.to[lid], v.health.flap[lid]) = (0.0, 0.0, 0.0);
        }
        let p = self.place(at);
        push_ev(&mut self.ev, [EV_LID_OFF, slot as f32, lid as f32, p[0], p[1], p[2], 0.0, 0.0]);
    }

    /// It catches fire: `short` seconds to its explosion (0: its own long fuse, by chance and by how whole it is). A motorbike burns out without one, and so does a battery
    pub(crate) fn ignite(&mut self, slot: usize, short: f32, chain: u8) {
        let chance = self.life.roll();
        let Some(Some(v)) = self.vehicles.get_mut(slot) else { return };
        let bangs = !two_wheeled(v.role) && v.role != ROLE_QUAD && !v.health.electric();
        let h = &mut v.health;
        if h.burns || h.ashes >= 0.0 || v.role == ROLE_BIKE || v.role == ROLE_BOAT { return; }
        (h.burns, h.busy, h.soon, h.chain, h.cook) = (true, true, -1.0, chain, 0.0);
        h.n[HL_FIRE] = h.n[HL_FIRE].max(0.05);
        h.n[HL_FUSE] = if !bangs { -1.0 } else if short > 0.0 { short } else { (get(T::HlFuseMin) + (get(T::HlFuseMax) - get(T::HlFuseMin)).max(0.0) * chance) * (0.6 + 0.4 * h.n[HL_BODY]) };
        let at = *self.ph.w.bodies[v.body].position() * Vector::new(v.wheels[0].mount.x * if h.kind & TAIL != 0 || v.role == 6 { -1.0 } else { 1.0 }, 0.7, 0.0);
        let p = self.place(at);
        push_ev(&mut self.ev, [EV_CATCH, slot as f32, p[0], p[1], p[2], 0.0, 0.0, 0.0]);
    }

    /// The vehicles' conditions, a step of them: after the step's hits (lib.rs step)
    pub(crate) fn health_step(&mut self) {
        if !on(T::HlOn) { self.life.blows = [None; VEH_CAP]; return; }
        self.life.tick = self.life.tick.wrapping_add(1);
        self.life.gap -= DT;
        let rain = self.input[IN_RAIN].clamp(0.0, 1.0);
        let mut bang = None;
        for slot in 0..VEH_CAP.min(self.vehicles.len()) {
            if let Some(b) = self.life.blows[slot].take() { self.health_blow(slot, b); }
            let Some(v) = self.vehicles[slot].as_ref() else { continue };
            let slow = (self.life.tick + slot as u32) % SLOW == 0;
            // (parked, whole, nothing going on: only the rain may still be washing it)
            if !v.health.busy && !v.running && v.speed.abs() < 0.3 {
                if slow && rain > 0.0 && !v.frozen && v.boat.is_none() { self.health_slow(slot, rain); }
                continue;
            }
            self.health_one(slot);
            if slow { self.health_slow(slot, rain); }
            if self.vehicles[slot].as_ref().is_some_and(|v| v.health.burns && v.health.n[HL_FUSE] == 0.0) && bang.is_none() { bang = Some(slot); }
        }
        if self.life.tick % SLOW == 0 && self.props.parts > 0 { self.parts_off(); }
        if let Some(slot) = bang.filter(|_| self.life.gap <= 0.0) {
            self.life.gap = 0.12 + 0.2 * self.life.roll();
            self.blast(slot);
        }
        // the street's own parked cars whose alarms an explosion set off, each after its own moment
        for k in 0..RINGS {
            let Some(mut r) = self.life.rings[k] else { continue };
            r.t -= DT;
            if r.t > 0.0 { self.life.rings[k] = Some(r); continue; }
            self.life.rings[k] = None;
            let (p, secs) = (self.place(r.at), get(T::HlAlarmFor));
            push_ev(&mut self.ev, [EV_ALARM, -1.0, p[0], p[1], p[2], secs, r.kind, 0.0]);
            self.street_rings(r.at, secs);
        }
    }

    /// Every step of one that is driven or has something going on: kerbs and falls, its wheels, its engine, its fuel, its fuse, its alarm
    fn health_one(&mut self, slot: usize) {
        let driven = self.possessed == slot as i32;
        let Some(v) = self.vehicles[slot].as_mut() else { return };
        let (speed, n, role) = (v.speed, v.n, v.role);
        let redline = v.redline();
        let h = &mut v.health;
        h.since += DT;
        // ---- what the wheels met
        let mut hurt = [0.0f32; 4];
        for i in 0..n {
            let k = std::mem::take(&mut h.knocks[i]);
            let f = std::mem::take(&mut h.falls[i]);
            if k > 0.0 {
                let x = k / ((0.15 - KERB) * get(T::HlKerb) * (v.wheels[i].radius / 0.31).max(0.6));
                // (one kerb bends or bursts, the next takes it off; the front ones have it worst)
                if x > 1.0 { hurt[i] += ((x * x - 1.0) * 0.55).min(0.6) * if v.wheels[i].mount.x > 0.0 { 1.0 } else { 0.5 }; }
            }
            let x = f / get(T::HlFall).max(0.5);
            if x > 1.0 { hurt[i] += (x * x - 1.0) * 0.8; }
        }
        // ---- the wheels that are not right
        let mut spark = None;
        h.n[HL_GRIND] = 0.0;
        if !h.whole {
            let mut left = [0.0f32; 4];
            let mut front = [false; 4];
            for i in 0..n {
                let w = &v.wheels[i];
                left[i] = if w.mount.z.abs() < 0.12 { 0.0 } else { w.mount.z.signum() };
                front[i] = w.front || w.mount.x > 0.0;
                let b = h.bits(i);
                if b & FLAT != 0 && w.hit { h.ran[i] += speed.abs() * DT; }
                let bare = if b & GONE != 0 { 1.0 } else if b & FLAT != 0 { over(h.ran[i] / get(T::HlRim).max(1.0), 0.6, 1.0) * 0.6 } else { 0.0 };
                if bare > 0.0 && w.hit && speed.abs() > 0.5 {
                    let hard = bare * (speed.abs() / 14.0).min(1.0);
                    if hard > h.n[HL_GRIND] { h.n[HL_GRIND] = hard; spark = Some((w.point, hard)); }
                }
            }
            h.wheels_now(speed, n, left, front, v.wheels[0].radius);
            h.spark -= DT;
            if h.spark > 0.0 || speed.abs() < 2.5 { spark = None; } else if spark.is_some() { h.spark = 0.1; }
        }
        // ---- the engine and its fuel
        let cap = h.n[HL_TANK];
        let runs = (v.running || driven) && role != ROLE_BIKE;
        if runs && cap > 0.0 {
            let load = h.gas * (0.3 + 0.7 * (v.rpm / redline).clamp(0.0, 1.0));
            let idle = if h.electric() { 0.02 } else { 0.18 };
            h.n[HL_FUEL] -= DT / (get(T::HlFuelFor).max(0.1) * 60.0) * TANK[(role as usize).min(10)].1 * (idle + get(T::HlThirst) * load);
        }
        if h.hole > 0.0 { h.n[HL_FUEL] -= DT * h.hole / 75.0; }
        h.n[HL_FUEL] = h.n[HL_FUEL].max(0.0);
        // (a shut cap of its own: the sea's, a flooded one's, is water/cars.rs's)
        let able = h.can_run();
        let e = h.n[HL_ENGINE];
        let was = h.power;
        h.power = if !able { 0.0 } else if e < 0.5 { 0.3 + 1.4 * e } else { 1.0 };
        if able && runs {
            h.warm = WARM;
            // (it misses, more and more often as it goes below half, and on the last of its fuel)
            h.cut -= DT;
            if h.cut > 0.0 { h.power *= 0.06; } else {
                let odds = (0.5 - e).max(0.0) * 3.2 + if cap > 0.0 && h.n[HL_FUEL] < 0.012 { 2.2 } else { 0.0 };
                if odds > 0.0 && part(h.seed ^ self.life.tick) < odds * DT { h.cut = 0.1 + 0.35 * part(h.seed ^ self.life.tick.rotate_left(9)); }
            }
        } else { h.warm = (h.warm - DT).max(0.0); }
        // (it dies as it is driven, and goes again once there is fuel in it)
        if role != ROLE_BIKE && role != ROLE_BOAT {
            if !able { v.running = false; } else if driven { v.running = true; }
        }
        // ---- the fire's fuse
        if h.soon > 0.0 { h.soon -= DT; }
        let lit = h.soon <= 0.0 && h.soon > -1.0;
        if h.burns && h.n[HL_FUSE] > 0.0 { h.n[HL_FUSE] = (h.n[HL_FUSE] - DT).max(0.0); }
        let (short, chain) = (h.short, h.chain);
        // ---- its alarm
        let mut ring = false;
        if h.ring >= 0.0 { h.ring -= DT; if h.ring < 0.0 { h.ring = -1.0; ring = true; } }
        if h.n[HL_ALARM] > 0.0 { h.n[HL_ALARM] = if h.n[HL_BURNT] >= 1.0 { 0.0 } else { (h.n[HL_ALARM] - DT).max(0.0) }; }
        if ring { h.n[HL_ALARM] = get(T::HlAlarmFor); }
        let kind = (part(h.seed ^ 0x33c5) < 0.4) as u32 as f32;
        // ---- a lid up in the wind: it flies up, then it goes
        let mut tear = None;
        for k in 0..2 {
            let fast = speed > get(T::HlFly) * if k == 0 { 1.0 } else { 1.5 };
            if fast && v.lids.at[k] > 0.04 && h.n[HL_OFF] as u32 & (1 << k) == 0 {
                v.lids.to[k] = 1.0;
                h.flap[k] += DT;
                if h.flap[k] > 0.9 { tear = Some(k); }
            } else if h.flap[k] > 0.0 { h.flap[k] = (h.flap[k] - DT).max(0.0); }
        }
        h.busy = h.burns || (h.ashes >= 0.0 && (h.n[HL_FIRE] > 0.0 || h.n[HL_SMOKE] > 0.0)) || h.soon > -1.0 || h.ring >= 0.0 || h.n[HL_ALARM] > 0.0 || (h.warm > 0.0 && e < STEAM) || h.n[HL_SMOKE] > 0.0
            || (h.hole > 0.0 && h.n[HL_FUEL] > 0.0) || h.heat > 0.0 || h.since < CRASH || h.n[HL_FUMES] > 0.0 || h.power != was;
        // ---- what of it is more than this vehicle's own numbers
        let (body, vel) = (v.body, v.vel_before);
        for (i, by) in hurt.into_iter().enumerate() { if by > 0.0 { self.wheel_hurt(slot, i, by); } }
        if let Some((at, hard)) = spark {
            let (p, way) = (self.place(at), Vector::new(vel.x, 0.0, vel.z).normalize_or(Vector::X));
            push_ev(&mut self.ev, [EV_SPARK, slot as f32, p[0], p[1], p[2], way.x, way.z, hard]);
        }
        if let Some(k) = tear { self.lid_off(slot, k); }
        if ring {
            let p = self.place(self.ph.w.bodies[body].translation());
            push_ev(&mut self.ev, [EV_ALARM, slot as f32, p[0], p[1], p[2], get(T::HlAlarmFor), kind, 0.0]);
        }
        if lit { self.ignite(slot, short, chain); }
    }

    /// Ten times a second: its smoke, its fire, what it burns beside it, its dirt, its age
    fn health_slow(&mut self, slot: usize, rain: f32) {
        let dt = DT * SLOW as f32;
        let (under, _) = self.water.cars.under(slot);
        let possessed = self.possessed == slot as i32;
        let Some(v) = self.vehicles[slot].as_mut() else { return };
        if v.boat.is_some() { return; }
        let at = self.ph.w.bodies[v.body].translation();
        let (east, north) = (at.x as f64 + self.ph.ox, self.ph.oy - at.z as f64);
        let m = v.speed.abs() * dt;
        let (role, running, grounded) = (v.role, v.running, v.wheels[..v.n].iter().any(|w| w.hit));
        let h = &mut v.health;
        // ---- the engine: below 0.12 it catches, unless it has burnt already
        let e = h.n[HL_ENGINE];
        if e < BURNS && !h.burns && h.ashes < 0.0 && h.soon <= -1.0 && h.warm > 0.0 && role != ROLE_BIKE && under < 0.3 { (h.soon, h.short, h.chain) = (0.6 + 3.0 * part(h.seed ^ self.life.tick), 0.0, 0); }
        // ---- its smoke: steam, then dark; while it burns all it can give; after, less and less
        let ease = |x: f32, to: f32, by: f32| x + (to - x).clamp(-by, by);
        let want = if h.burns { (0.35 + h.n[HL_FIRE]).min(1.0) } else if h.ashes >= 0.0 { if h.n[HL_FIRE] > 0.0 { 1.0 } else { (1.0 - (h.ashes - get(T::HlBurnFor)) / WARM).clamp(0.0, 1.0) * 0.7 } }
            else if h.warm > 0.0 && e < STEAM && role != ROLE_BIKE { (if e < DARK { 0.5 + 0.5 * (DARK - e) / DARK } else { 0.12 + 0.38 * (STEAM - e) / (STEAM - DARK) }) * (h.warm / 30.0).min(1.0) } else { 0.0 };
        h.n[HL_SMOKE] = ease(h.n[HL_SMOKE], want, dt * 0.5);
        // ---- at its exhaust: an old engine's, a poor one's, more with the throttle
        let old = (over(h.n[HL_AGE], 0.58, 0.95) * 0.8 + over(0.55 - e, 0.0, 0.45) * 0.5).min(1.0);
        let fumes = if running && !h.electric() && role != ROLE_BIKE { old * (0.35 + 0.65 * h.gas) } else { 0.0 };
        h.n[HL_FUMES] = ease(h.n[HL_FUMES], fumes, dt * 1.5);
        // ---- the fire
        if h.burns {
            let blasts = h.n[HL_FUSE] >= 0.0;
            h.n[HL_FIRE] = ease(h.n[HL_FIRE], 1.0, dt / if blasts { (h.n[HL_FUSE] + 1.0).clamp(1.0, 9.0) } else { 14.0 });
            h.n[HL_BURNT] = ease(h.n[HL_BURNT], if blasts { 0.4 } else { 1.0 }, dt * h.n[HL_FIRE] / 28.0);
            h.n[HL_ENGINE] = (h.n[HL_ENGINE] - dt * h.n[HL_FIRE] / 18.0).max(0.0);
            h.n[HL_BODY] = (h.n[HL_BODY] - dt * h.n[HL_FIRE] / 40.0).max(0.0);
            if !blasts && h.n[HL_BURNT] >= 1.0 { (h.burns, h.ashes, h.n[HL_ENGINE], h.n[HL_BODY], h.n[HL_FUEL]) = (false, 0.0, 0.0, 0.0, 0.0); }
            // (in the water it goes out)
            if under > 0.45 { (h.burns, h.n[HL_FIRE], h.n[HL_FUSE], h.soon) = (false, 0.0, -1.0, -1.0); }
        } else if h.ashes >= 0.0 {
            h.ashes += dt;
            if h.ashes > get(T::HlBurnFor) || under > 0.45 { h.n[HL_FIRE] = ease(h.n[HL_FIRE], 0.0, dt / if under > 0.45 { 0.5 } else { 15.0 }); }
        }
        h.heat = (h.heat - dt * 0.02).max(0.0);
        let hot = if h.burns || h.ashes >= 0.0 { h.n[HL_FIRE] } else { 0.0 };
        let (chain, mut thrown) = (h.chain, false);
        if possessed && hot > 0.25 {
            h.cook += dt * hot;
            thrown = h.cook > get(T::HlCook);
        }
        // ---- dust, mud and the rain (docs/game/vehicle-life.md: where it lies on the body is the page's)
        if grounded && m > 0.0 && role != ROLE_BIKE {
            let soft = self.surface.soft(east, north);
            let wet = rain.max(0.0);
            if soft {
                h.n[HL_DIRT] += m / get(T::HlSoft).max(1.0) * (1.0 + 1.6 * wet) * (1.05 - h.n[HL_DIRT]).max(0.0);
                h.n[HL_MUD] += m / get(T::HlSoft).max(1.0) * 2.4 * wet;
            } else {
                h.n[HL_DIRT] += m / (get(T::HlRoad).max(0.1) * 1000.0) * (1.0 + 2.0 * wet) * (0.75 - h.n[HL_DIRT]).max(0.0);
                // (what the wheels threw up dries and falls off on the road)
                h.n[HL_MUD] -= m / 9000.0;
            }
            if h.n[HL_KM] < 1e6 { h.n[HL_KM] += m * 0.001; }
            h.n[HL_AGE] = (h.n[HL_AGE] + m * 0.001 / get(T::HlAgeKm).max(1.0) * (1.0 + 2.0 * (1.0 - h.n[HL_BODY]))).min(1.0);
            // (rust goes where the paint is broken, and follows the years)
            let rust = (h.n[HL_AGE] - 0.5).max(0.0) * 1.1 + 0.35 * (1.0 - h.n[HL_BODY]);
            if rust > h.n[HL_RUST] { h.n[HL_RUST] += (rust - h.n[HL_RUST]) * m * 0.001 / 60.0; }
        }
        if rain > 0.0 {
            // (rain on dust: it runs first, then it is gone)
            let off = (dt * rain / get(T::HlWash).max(1.0) * (0.35 + h.n[HL_DIRT])).min(h.n[HL_DIRT]);
            h.n[HL_DIRT] -= off;
            h.n[HL_MUD] += off * 0.5 - dt * rain / get(T::HlWash).max(1.0) * 0.4;
        } else if h.n[HL_MUD] > 0.0 { h.n[HL_MUD] -= dt / 1500.0; }
        if under > 0.06 && m > 0.02 {
            h.n[HL_DIRT] -= dt * under.min(0.5) * 0.3;
            h.n[HL_MUD] -= dt * under.min(0.5) * 0.4;
        }
        h.n[HL_DIRT] = h.n[HL_DIRT].clamp(0.0, 1.0);
        h.n[HL_MUD] = h.n[HL_MUD].clamp(0.0, h.n[HL_DIRT].max(0.0));
        // ---- what stands beside a fire
        if hot > 0.4 {
            for k in 0..self.vehicles.len() {
                let Some(o) = self.vehicles[k].as_mut().filter(|o| k != slot && !o.health.burns && o.health.ashes < 0.0 && o.boat.is_none() && o.role != ROLE_BIKE) else { continue };
                let gap = ((self.ph.w.bodies[o.body].translation() - at).length() - 1.8).max(0.0);
                if gap > 3.2 { continue; }
                let h = &mut o.health;
                h.heat += dt * (hot * (1.0 - gap / 3.2) / get(T::HlHeat).max(0.5) * 1.6 + 0.02);
                h.busy = true;
                if h.heat >= 1.0 && h.soon <= -1.0 { (h.soon, h.short, h.chain) = (0.01, 0.0, chain.saturating_add(1)); }
            }
        }
        if thrown && self.player >= 0 {
            if let Some(Some(v)) = self.vehicles.get_mut(slot) { v.health.cook = 0.0; }
            let out = self.ph.w.bodies[self.vehicles[slot].as_ref().unwrap().body].rotation() * Vector::new(0.0, 0.0, -1.0);
            self.char_knock(self.player, out.x * 130.0, 60.0, out.z * 130.0, out.x * 2.5, 1.5, out.z * 2.5);
        }
    }

    /// Vehicle `slot` blows up: it hops and is burnt, its glass and lamps are gone, a lid and a wheel or two with them; what is loose near it is thrown, people are knocked down or killed, the
    /// street's nearest cars become the game's and are thrown with the rest, those close enough catch fire with a short fuse of their own, and alarms go
    pub(crate) fn blast(&mut self, slot: usize) {
        let Some(v) = self.vehicles.get(slot).and_then(|v| v.as_ref()).filter(|v| v.boat.is_none() && v.health.ashes < 0.0) else { return };
        let (body, role, half) = (v.body, v.role, self.models[v.model as usize * MODEL_REC + 1] * 0.5);
        let (fuel, chain) = (v.health.n[HL_FUEL], v.health.chain);
        let at = self.ph.w.bodies[body].translation() + Vector::Y * 0.6;
        // (a lorry's or a bus's tanks are bigger; the last of a tank still goes, less)
        let strong = (0.7 + 0.3 * fuel.min(1.0)) * if role == 5 || role == 6 { 1.35 } else { 1.0 };
        let (reach, push) = (get(T::HlBlastR) * strong.sqrt(), get(T::HlBlastPush) * strong);
        let p = self.place(at);
        push_ev(&mut self.ev, [EV_BLAST, slot as f32, p[0], p[1], p[2], strong, fuel, chain as f32]);
        // ---- who is in it is out of it
        if self.possessed == slot as i32 && self.player >= 0 {
            let (a, b) = (self.life.roll() - 0.5, self.life.roll() - 0.5);
            self.char_knock(self.player, a * 260.0, 330.0, b * 260.0, a * 6.0, 5.0, b * 6.0);
            self.hurt(self.player as usize, BLOWN);
        }
        // ---- the vehicle
        let mut in_it = (false, false);
        let rolls = [self.life.roll(), self.life.roll(), self.life.roll(), self.life.roll(), self.life.roll(), self.life.roll()];
        if let Some(Some(v)) = self.vehicles.get_mut(slot) {
            let h = &mut v.health;
            (h.burns, h.blown, h.ashes, h.soon, h.heat, h.hole, h.busy, h.power) = (false, true, 0.0, -1.0, 0.0, 0.0, true, 0.0);
            for (k, x) in [(HL_BODY, 0.0), (HL_ENGINE, 0.0), (HL_FUEL, 0.0), (HL_FIRE, 1.0), (HL_BURNT, 1.0), (HL_SMOKE, 1.0), (HL_FUSE, -1.0), (HL_ALARM, 0.0), (HL_FUMES, 0.0)] { h.n[k] = x; }
            in_it = (v.driver, v.rider);
            (v.running, v.driver, v.rider) = (false, false, false);
            // (its panels are bowed out from within: damage.rs bow)
            v.dented = true;
            if self.dent_ev.len() < 8 { self.dent_ev.push(slot as u32); }
            if let Some(b) = self.ph.w.bodies.get_mut(body) {
                let light = (1600.0 / b.mass().max(300.0)).clamp(0.2, 1.3) * strong;
                b.set_linvel(b.linvel() * 0.7 + Vector::new((rolls[0] - 0.5) * 2.0, 4.1, (rolls[1] - 0.5) * 2.0) * light, true);
                b.set_angvel(b.angvel() + Vector::new((rolls[2] - 0.5) * 3.2, (rolls[3] - 0.5) * 1.6, (rolls[4] - 0.5) * 2.2) * light, true);
            }
        }
        if rolls[0] < 0.85 { self.lid_off(slot, 0); }
        if rolls[1] < 0.7 { self.lid_off(slot, 1); }
        for i in 0..4 { if self.life.roll() < 0.35 { self.wheel_off(slot, i); } else if self.life.roll() < 0.7 { self.wheel_hurt(slot, i, 0.6); } }
        self.tyres_burn(slot);
        // ---- the street's cars near it are the game's from now on, as one struck is
        let mut took = 0;
        for k in 0..self.street_cars() {
            if took >= TAKES_CARS { break; }
            if self.street_car(k).is_some_and(|c| (c.0 - at).length() < reach * 0.65) && self.adopt_car(k).is_some() { took += 1; }
        }
        // ---- every vehicle within reach
        for k in 0..self.vehicles.len() {
            if k == slot { continue; }
            let (chance, when) = (self.life.roll(), self.life.roll());
            let Some(o) = self.vehicles[k].as_mut().filter(|o| !o.frozen) else { continue };
            let Some(b) = self.ph.w.bodies.get_mut(o.body) else { continue };
            let way = b.translation() + Vector::Y * 0.5 - at;
            let far = (way.length() - 1.5).max(0.0);
            let f = 1.0 - far / reach;
            if f <= 0.0 { continue; }
            let dir = way.normalize_or(Vector::X);
            let light = (1400.0 / b.mass().max(200.0)).clamp(0.12, 2.0);
            b.set_linvel(b.linvel() + (dir + Vector::Y * 0.45) * (push * 0.5 * f * f * light), true);
            b.set_angvel(b.angvel() + Vector::new(dir.z, 0.0, -dir.x) * (1.2 * f * f * light), true);
            if o.boat.is_some() { continue; }
            let pose = *b.position();
            let h = &mut o.health;
            h.busy = true;
            h.n[HL_ENGINE] = (h.n[HL_ENGINE] - 0.45 * f * f).max(0.0);
            h.n[HL_BODY] = (h.n[HL_BODY] - 0.5 * f * f).max(0.0);
            h.warm = WARM;
            if f > 0.45 {
                let to = pose.inverse_transform_vector(dir);
                let edge = Vector::new(-to.x.signum() * (half * 0.8).min(2.0) * to.x.abs(), 0.8, -to.z.signum() * 0.85 * to.z.abs());
                damage::add(&mut o.dents, edge, to, 7.0 * f);
                o.dented = true;
                if self.dent_ev.len() < 8 && !self.dent_ev.contains(&(k as u32)) { self.dent_ev.push(k as u32); }
            }
            // (close enough, it catches: its own moment, its own short fuse, so a row goes one after another)
            if far < get(T::HlChainR) && (chain as f32) < get(T::HlChainMax) && !h.burns && h.ashes < 0.0 && chance < 0.45 + f * 0.75 {
                h.soon = 0.1 + 0.9 * when;
                h.short = 0.9 + 3.6 * chance.min(1.0) + 1.5 * far / get(T::HlChainR).max(0.5);
                h.chain = chain + 1;
            } else if h.burns && h.n[HL_FUSE] > 0.0 { h.n[HL_FUSE] = h.n[HL_FUSE].min(0.3 + 2.0 * when); }
        }
        // ---- the loose things, and the furniture that stands
        self.props.blown(&mut self.ph, at, reach, push);
        let mut things = 0;
        while things < TAKES_THINGS {
            let found = self.statics.cols().find_map(|h| {
                let c = self.ph.w.colliders.get(h)?;
                let (ty, variant, heading) = statics::untag(c.user_data)?;
                let d = c.translation() - at;
                let flat = Vector::new(d.x, 0.0, d.z);
                let f = 1.0 - flat.length() / (reach * 0.6);
                // (not what an explosion leaves standing: a tree, a pole that carries wires, a barrier, a big board on its mast)
                (f > 0.0 && !matches!(ty, 3 | 4 | 12) && ty < 200).then_some((h, ty, variant, heading, flat.normalize_or(Vector::X) * (push * 1.3 * f)))
            });
            let Some((h, ty, variant, heading, go)) = found else { break };
            things += 1;
            let still = self.ph.w.colliders.len();
            self.knock_loose(h, usize::MAX, ty, variant, heading, Some(go));
            // (one that did not give is the nearest still: no use asking again)
            if self.ph.w.colliders.get(h).is_some() && self.ph.w.colliders.len() == still { break; }
        }
        // ---- the people
        for k in 0..self.chars.len() {
            if k as i32 == self.player && self.possessed >= 0 { continue; }
            let Some(pos) = self.chars[k].as_ref().map(|c| c.pos) else { continue };
            self.blown_person(k, pos - at, reach, push);
        }
        let mut people = 0;
        for k in 0..self.street_walkers() {
            if people >= TAKES_PEOPLE { break; }
            let Some((feet, _, _)) = self.street_walker(k) else { continue };
            let way = feet - at;
            if way.length() > reach * 0.6 { continue; }
            let Some(s) = self.take_person_standing(k) else { continue };
            people += 1;
            self.blown_person(s, way, reach, push);
        }
        if in_it.0 || in_it.1 { self.thrown_out(slot, in_it.1); }
        self.alarm(at, 90.0);
        // ---- the alarms near it
        let far = get(T::HlAlarmR);
        for k in 0..self.vehicles.len() {
            let Some(v) = self.vehicles[k].as_ref() else { continue };
            let d = (self.ph.w.bodies[v.body].translation() - at).length();
            if k != slot && d < far { let t = 0.15 + 1.3 * self.life.roll(); self.alarm_set(k, t); }
        }
        let share = get(T::HlAlarmFor) > 0.0;
        for r in 0..RINGS {
            if !share || self.life.rings[r].is_some() { continue; }
            // (the nearest of the street's own that has one and is not ringing yet)
            let mut best: Option<(f32, Vector, u32)> = None;
            for (k, m, pose) in self.parked() {
                let d = (pose.translation - at).length();
                if d > far || best.is_some_and(|b| b.0 <= d) || self.life.rings.iter().flatten().any(|x| (x.at - pose.translation).length() < 0.5) { continue; }
                let Some((_, paint, taxi)) = self.street_look(k) else { continue };
                let (role, official, seed) = (self.models[m as usize * MODEL_REC] as u32, self.life.kind(m as usize) & OFFICIAL != 0, hash32(paint as u32 ^ m << 24));
                if has_alarm(role, taxi, official, worn(paint, m as f32, role, taxi, official)[0], seed) { best = Some((d, pose.translation, seed)); }
            }
            let Some((_, place, seed)) = best else { break };
            self.life.rings[r] = Some(Ring { t: 0.2 + 1.4 * self.life.roll(), at: place, kind: (part(seed ^ 0x33c5) < 0.4) as u32 as f32 });
        }
    }

    /// person `k`, `way` from an explosion: thrown down by it, killed if close, or hurt
    fn blown_person(&mut self, k: usize, way: Vector, reach: f32, push: f32) {
        let far = way.length();
        let f = 1.0 - far / (reach * 0.75);
        if f <= 0.0 { return; }
        let dir = Vector::new(way.x, 0.0, way.z).normalize_or(Vector::X);
        let go = dir * (push * 22.0 * f) + Vector::Y * (push * 14.0 * f);
        self.char_knock(k as i32, go.x, go.y, go.z, dir.x * push * 0.5 * f, push * 0.3 * f, dir.z * push * 0.5 * f);
        // (as badly as by a vehicle going so: injury.rs. The player is never killed, and lies as long as one struck so hard does)
        self.hurt(k, BLOWN * f);
        if far < get(T::HlKill) { self.kill(k, -1); } else { self.injure(k, 14.0 * f, -1); }
    }

    /// person `k`, thrown down, hurt as badly as by a vehicle going at `speed`
    fn hurt(&mut self, k: usize, speed: f32) {
        if let Some(r) = self.chars.get_mut(k).and_then(|c| c.as_mut()).and_then(|c| c.ragdoll.as_mut()) { r.hurt(speed); }
    }

    /// Whoever was at the wheel of `slot` (or in its saddle: `rider`) as it blew up, the player apart: a person of the game's thrown out of its door or off it, and killed. Its passengers are
    /// drawn by the page alone: there is nobody to throw
    fn thrown_out(&mut self, slot: usize, rider: bool) {
        let (Some(k), Some(v)) = (self.chars.iter().position(|c| c.is_none()), self.vehicles[slot].as_ref()) else { return };
        let (role, model, b) = (v.role, v.model, &self.ph.w.bodies[v.body]);
        let (pose, vel) = (*b.position(), b.linvel());
        let way = pose.rotation * -Vector::Z;
        if rider { self.throw_rider(slot, vel, way * 7.0); } else {
            let w = self.traffic.wreck[slot];
            let woman = crate::board::driver_woman(w.paint, role, w.flags);
            let (Some(&variant), Some(a)) = (self.drivers.get(woman as usize).filter(|&&x| x != 255), self.anim.as_ref()) else { return };
            let skel = self.skels.get(variant as usize).copied().unwrap_or(0) as usize;
            let f = pose.rotation * Vector::X;
            let at = pose * Vector::new(0.2, 0.3, -(self.models[model as usize * MODEL_REC + 2] * 0.5 + 0.45));
            let mut c = crate::character::Character::new(&mut self.ph, skel, variant as u32, at, f.x.atan2(f.z));
            c.step(&mut self.ph, a, &self.gaits, Vector::ZERO);
            c.knock(&mut self.ph, a, Vector::ZERO, vel + way * 5.0 + Vector::Y * 4.0);
            c.hit_by = -1;
            self.chars[k] = Some(c);
            let mut look = [0.0; 10];
            look[..3].copy_from_slice(&[w.paint, model as f32, woman as u32 as f32]);
            self.traffic.street[k] = crate::traffic::Street::own(look, pose.translation, 0.0, true);
            push_ev(&mut self.ev, [crate::EV_DOWN, k as f32, -1.0, 0.0, 0.0, 0.0, 0.0, 0.0]);
        }
        self.hurt(k, BLOWN);
        self.kill(k, -1);
    }

    /// The alarm of `slot` goes after `after` seconds, if it has one, nobody is in it and it is not going already
    pub(crate) fn alarm_set(&mut self, slot: usize, after: f32) {
        let in_it = self.possessed == slot as i32;
        let Some(v) = self.vehicles.get_mut(slot).and_then(|v| v.as_mut()).filter(|v| !v.running && !v.driver && !in_it) else { return };
        let h = &mut v.health;
        if !h.alarmed || h.ring >= 0.0 || h.n[HL_ALARM] > 0.0 || h.n[HL_BURNT] >= 1.0 || get(T::HlAlarmFor) <= 0.0 { return; }
        (h.ring, h.busy) = (after.max(0.0), true);
    }

    /// The player is at the wheel of `slot` (`was` it running): their own stops its alarm; one they never drove may set it off
    pub(crate) fn health_taken(&mut self, slot: usize, was: bool) {
        let roll = self.life.roll();
        let Some(h) = self.vehicles.get_mut(slot).and_then(|v| v.as_mut()).map(|v| &mut v.health) else { return };
        h.busy = true;
        h.cook = 0.0;
        if h.owned { (h.ring, h.n[HL_ALARM]) = (-1.0, 0.0); return; }
        h.owned = true;
        if h.alarmed && !was && h.n[HL_ALARM] <= 0.0 && roll < get(T::HlThief) { h.ring = 0.35; }
    }

    /// Body `b` was struck by a hand or a bat, or shot, at `at`: a parked car's alarm
    pub(crate) fn health_knocked(&mut self, b: RigidBodyHandle, _at: Vector) {
        if let Some(k) = self.vehicles.iter().position(|v| v.as_ref().is_some_and(|v| v.body == b)) { self.alarm_set(k, 0.1); return; }
        // (one of the street's, parked: it stays the street's)
        let Some(k) = self.traffic.car_of(b) else { return };
        let Some((_, m, pose)) = self.parked().find(|p| p.0 == k) else { return };
        let Some((_, paint, taxi)) = self.street_look(k) else { return };
        let (role, official, seed) = (self.models[m as usize * MODEL_REC] as u32, self.life.kind(m as usize) & OFFICIAL != 0, hash32(paint as u32 ^ m << 24));
        if !has_alarm(role, taxi, official, worn(paint, m as f32, role, taxi, official)[0], seed) { return; }
        if self.life.rings.iter().flatten().any(|x| (x.at - pose.translation).length() < 0.5) { return; }
        if let Some(r) = self.life.rings.iter_mut().find(|r| r.is_none()) { *r = Some(Ring { t: 0.1, at: pose.translation, kind: (part(seed ^ 0x33c5) < 0.4) as u32 as f32 }); }
    }

    /// A shot from `from` along `dir` that went `far`, and met `world` (a collider) there: a tyre it went through bursts; the engine or the tank behind the plate it struck suffers
    pub(crate) fn health_shot(&mut self, from: Vector, dir: Vector, far: f32, world: Option<ColliderHandle>, hurts: f32) {
        if !on(T::HlOn) { return; }
        let hit = world.and_then(|h| self.ph.w.colliders.get(h)).and_then(|c| c.parent());
        // (a parked car of the street's that is shot is the game's from then on)
        if let Some(k) = hit.and_then(|b| self.traffic.car_of(b)).filter(|k| self.parked().any(|p| p.0 == *k)) { let _ = self.adopt_car(k); }
        let mut burst = None;
        for (slot, v) in self.vehicles.iter().enumerate() {
            let Some(v) = v.as_ref().filter(|v| v.boat.is_none() && !v.frozen) else { continue };
            let pose = *self.ph.w.bodies[v.body].position();
            let (o, d) = (pose.inverse() * from, pose.inverse_transform_vector(dir));
            if o.length() > far + 12.0 { continue; }
            for i in 0..v.n {
                if v.health.bits(i) & (FLAT | GONE) != 0 { continue; }
                let c = v.wheels[i].mount - Vector::Y * v.wheels[i].drop;
                // (where it is nearest the wheel's middle, and there within its tread: a wheel is thin)
                let t = (c - o).dot(d);
                let gap = o + d * t - c;
                let wide = if two_wheeled(v.role) { 0.08 } else { 0.16 };
                let flat = Vector::new(gap.x, gap.y, 0.0).length();
                if t > 0.0 && t < far + 0.35 && flat < v.wheels[i].radius && gap.z.abs() < wide + 0.1 && burst.is_none_or(|b: (usize, usize, f32)| t < b.2) { burst = Some((slot, i, t)); }
            }
        }
        if let Some((slot, i, _)) = burst {
            if let Some(Some(v)) = self.vehicles.get_mut(slot) { v.health.hurt[i] = v.health.hurt[i].max(0.25); v.health.busy = true; }
            self.wheel_mark(slot, i, FLAT, 1.0);
            self.alarm_set(slot, 0.1);
            return;
        }
        let Some(b) = hit else { return };
        let Some(slot) = self.vehicles.iter().position(|v| v.as_ref().is_some_and(|v| v.body == b && v.boat.is_none())) else { return };
        let luck = self.life.roll();
        let pose = *self.ph.w.bodies[b].position();
        let Some(v) = self.vehicles[slot].as_mut() else { return };
        let half = self.models[v.model as usize * MODEL_REC + 1] * 0.5;
        let (p, d) = (pose.inverse() * (from + dir * far), pose.inverse_transform_vector(dir));
        let h = &mut v.health;
        h.busy = true;
        h.n[HL_BODY] = (h.n[HL_BODY] - 0.01).max(0.0);
        // (through the plate and on a little: what it comes to there)
        let q = p + d * 0.35;
        let along = if h.kind & TAIL != 0 || v.role == 6 { -q.x } else { q.x } / half;
        if along > 0.42 && q.y < 1.15 && v.role != ROLE_BIKE {
            h.n[HL_ENGINE] = (h.n[HL_ENGINE] - 0.11 * hurts.clamp(0.4, 2.0)).max(0.0);
            h.warm = WARM;
        } else if -q.x / half > 0.35 && q.y < 0.85 && h.n[HL_TANK] > 0.0 && !h.electric() {
            h.hole = (h.hole + 0.16).min(1.0);
            // (fuel on a hot pipe: one in five, more with each)
            if luck < 0.12 + h.hole * 0.35 && h.soon <= -1.0 && !h.burns && h.ashes < 0.0 { (h.soon, h.short, h.chain) = (0.3 + 1.5 * luck, 0.0, 0); }
        }
        self.alarm_set(slot, 0.1);
    }

    /// Vehicle `slot` as new where `what` says so: its dents, glass, lamps, mirrors and lids, its wheels, its engine and its tank
    fn mended(&mut self, slot: usize, wheels_only: bool) {
        self.life.forget(slot);
        let Some(Some(v)) = self.vehicles.get_mut(slot) else { return };
        let own = v.health;
        let h = &mut v.health;
        h.n[HL_WHEELS] = 0.0;
        for i in 0..4 { h.n[HL_BEND + i] = 0.0; }
        (h.whole, h.pull, h.hurt, h.ran, h.size, h.grip, h.drag, h.toe) = (true, 0.0, [0.0; 4], [0.0; 4], [1.0; 4], [1.0; 4], [0.0; 4], [0.0; 4]);
        h.n[HL_GRIND] = 0.0;
        h.busy = true;
        if wheels_only { return; }
        let mut new = Health { seed: own.seed, kind: own.kind, alarmed: own.alarmed, owned: own.owned, busy: true, gas: own.gas, ..Health::default() };
        for k in [HL_FUEL, HL_TANK, HL_DIRT, HL_MUD, HL_AGE, HL_PAINT, HL_FINISH, HL_KM] { new.n[k] = own.n[k]; }
        // (the rust its dents had; what the years gave stays)
        new.n[HL_RUST] = own.n[HL_RUST].min(((own.n[HL_AGE] - 0.5) * 1.1).clamp(0.0, 1.0));
        v.health = new;
        v.lids.off = 0;
        (v.lids.at, v.lids.to) = ([0.0; 2], [0.0; 2]);
        v.fallen = false;
        let (was, model) = (!v.dents.is_empty() || own.blown, v.model);
        v.dents.clear();
        self.water.cars.mend(slot);
        if was {
            if let Some(Some(v)) = self.vehicles.get_mut(slot) { v.dented = true; }
            push_ev(&mut self.ev, [crate::EV_DENT, slot as f32, model as f32, 0.0, 0.0, 0.0, 0.0, 0.0]);
        }
    }
}

/// what can be asked for (`service`; src/game/shared.ts SERVICE has the same order)
pub const SERVICES: [&str; 14] = ["fuel", "repair", "wash", "tyres", "paint", "age", "hurt", "blow", "wheel", "fire", "alarm", "lock", "dirt", "lid"];

#[wasm_bindgen]
impl Game {
    /// What each model is: 1 driven by a battery, 2 the police's, an ambulance or a fire engine, 4 its engine at the tail (added up; a bus's is at its tail as it is)
    pub fn set_kinds(&mut self, k: &[u8]) { self.life.kinds = k.to_vec(); }

    /// Something done to vehicle `slot`, by its place in SERVICES: 0 fuel (`a` litres put in), 1 repair, 2 wash, 3 tyres, 4 paint (`a` the packed colour, `b` the finish), 5 age (`a`: 0 .. 1), 6 hurt
    /// (`a` off its engine and its body), 7 blow up, 8 a wheel (`a` which, `b` 1 burst, 2 bent, 3 off), 9 set on fire (`a` seconds of fuse, 0 its own), 10 its alarm goes (`a` s after), 11 its key
    /// turned: a ringing alarm stops, 12 dirt (`a`: 0 .. 1, `b` mud), 13 a lid torn off (`a` which). False: no such vehicle
    pub fn service(&mut self, slot: i32, what: u32, a: f32, b: f32) -> bool {
        let Some(s) = (slot >= 0 && self.vehicle_valid(slot)).then_some(slot as usize) else { return false };
        let (a, b) = (if a.is_finite() { a } else { 0.0 }, if b.is_finite() { b } else { 0.0 });
        match what {
            1 => self.mended(s, false),
            3 => self.mended(s, true),
            7 => self.blast(s),
            9 => self.ignite(s, a.max(0.0), 0),
            8 => {
                let i = a.clamp(0.0, 3.0) as usize;
                if b >= 3.0 { self.wheel_off(s, i); } else if self.vehicles[s].as_ref().is_some_and(|v| i < v.n) {
                    let (bit, what) = if b >= 2.0 { (BENT, 2.0) } else { (FLAT, 1.0) };
                    if let Some(Some(v)) = self.vehicles.get_mut(s) { v.health.hurt[i] = v.health.hurt[i].max(0.45); if bit == BENT { v.health.n[HL_BEND + i] = 0.16; } }
                    self.wheel_mark(s, i, bit, what);
                }
            }
            13 => self.lid_off(s, a.clamp(0.0, 1.0) as usize),
            _ => {
                let Some(Some(v)) = self.vehicles.get_mut(s) else { return false };
                let h = &mut v.health;
                match what {
                    0 => if h.n[HL_TANK] > 0.0 { h.n[HL_FUEL] = (h.n[HL_FUEL] + a.max(0.0) / h.n[HL_TANK]).min(1.0); },
                    2 => (h.n[HL_DIRT], h.n[HL_MUD]) = (0.0, 0.0),
                    4 => { (h.n[HL_PAINT], h.n[HL_FINISH]) = (a.max(0.0), b.clamp(0.0, 4.0).floor()); h.n[HL_RUST] = 0.0; if h.n[HL_BURNT] < 1.0 { h.n[HL_BURNT] = 0.0; } }
                    5 => { h.n[HL_AGE] = a.clamp(0.0, 1.0); h.n[HL_RUST] = ((h.n[HL_AGE] - 0.5) * 1.4).clamp(0.0, 1.0); }
                    6 => { h.n[HL_ENGINE] = (h.n[HL_ENGINE] - a).clamp(0.0, 1.0); h.n[HL_BODY] = (h.n[HL_BODY] - a * 0.7).clamp(0.0, 1.0); h.warm = WARM; }
                    10 => { if h.n[HL_BURNT] < 1.0 { h.ring = a.max(0.0); } }
                    11 => { h.ring = -1.0; h.n[HL_ALARM] = 0.0; }
                    12 => { h.n[HL_DIRT] = a.clamp(0.0, 1.0); h.n[HL_MUD] = b.clamp(0.0, h.n[HL_DIRT]); }
                    _ => return false,
                }
                h.busy = true;
            }
        }
        true
    }

    /// The walls near a blast (EV_BLAST's place, three.js's axes; its strength), for the soot on them (src/game/blaze.ts): eight times how far the nearest is (-1: none within 5.5 m times the
    /// cube root of the strength) and the way out of it (x, z), way i an eighth of a turn on from east towards south, from 0.9 m over the blast. Only what stands and stays: buildings, walls,
    /// barriers; no ground, no vehicle, nobody, no pole or tree. Eight rays, asked for once a blast
    pub fn blast_walls(&self, x: f64, y: f32, z: f64, strength: f32) -> Vec<f32> {
        let (from, far) = (self.ph.to_phys(x, -z, y as f64) + Vector::Y * 0.9, 5.5 * strength.max(0.0).cbrt());
        // (walls and buildings are meshes with no tag; of what is tagged a concrete barrier, and a plain block: a type no furniture has, src/render/props.ts PROP)
        let stays = |_: ColliderHandle, c: &Collider| statics::untag(c.user_data).is_none_or(|t| t.0 == crate::JERSEY || (60..crate::TREE).contains(&t.0));
        let only = QueryFilter::only_fixed().exclude_sensors().groups(groups(G_ALL, G_BUILDING | G_PROP)).predicate(&stays);
        let mut out = [-1.0, 0.0, 0.0].repeat(8);
        for (i, o) in out.chunks_exact_mut(3).enumerate() {
            let (s, c) = (i as f32 * std::f32::consts::FRAC_PI_4).sin_cos();
            let d = Vector::new(c, 0.0, s);
            let Some((_, hit)) = self.ph.w.cast_ray_and_get_normal(&Ray::new(from, d), far, true, only) else { continue };
            // (a wall's faces may be wound either way: out is the way back to the blast; what lies flat is no wall)
            let n = hit.normal * if hit.normal.dot(d) > 0.0 { -1.0 } else { 1.0 };
            let flat = (n.x * n.x + n.z * n.z).sqrt();
            if flat > 0.7 { o.copy_from_slice(&[hit.time_of_impact, n.x / flat, n.z / flat]); }
        }
        out
    }

    /// Vehicle `slot`'s condition to keep in a saved game: its record, then what is not in it. Empty: no such vehicle
    pub fn vehicle_condition(&self, slot: i32) -> Vec<f32> {
        let Some(v) = self.vehicles.get(slot.max(0) as usize).and_then(|v| v.as_ref()).filter(|_| slot >= 0) else { return Vec::new() };
        let h = &v.health;
        let mut out = h.n.to_vec();
        // (a fire is not kept: it is saved as out, and the vehicle as burnt as it was)
        (out[HL_FIRE], out[HL_FUSE], out[HL_ALARM], out[HL_GRIND]) = (0.0, -1.0, 0.0, 0.0);
        out.extend([h.hole, h.owned as u32 as f32, h.alarmed as u32 as f32, h.blown as u32 as f32, v.lids.off as f32, (h.seed >> 16) as f32, (h.seed & 0xffff) as f32]);
        out.extend(h.hurt);
        out.extend(h.ran);
        out
    }
    /// ... and given back to the vehicle made again for it
    pub fn set_vehicle_condition(&mut self, slot: i32, c: &[f32]) {
        if c.len() < HEALTH_REC + 15 || c.iter().any(|x| !x.is_finite()) { return; }
        let Some(v) = self.vehicles.get_mut(slot.max(0) as usize).and_then(|v| v.as_mut()).filter(|_| slot >= 0) else { return };
        let more = &c[HEALTH_REC..];
        let mut h = Health { kind: v.health.kind, seed: (more[5] as u32) << 16 | more[6] as u32 & 0xffff, busy: true, ..Health::default() };
        h.n.copy_from_slice(&c[..HEALTH_REC]);
        h.n[HL_SMOKE] = 0.0;
        h.n[HL_FUMES] = 0.0;
        h.whole = h.n[HL_WHEELS] == 0.0;
        (h.hole, h.owned, h.alarmed, h.blown) = (more[0], more[1] > 0.5, more[2] > 0.5, more[3] > 0.5);
        h.hurt.copy_from_slice(&more[7..11]);
        h.ran.copy_from_slice(&more[11..15]);
        // (burnt out long ago: nothing of it smokes, nothing sets it alight again)
        if h.n[HL_BURNT] >= 1.0 { h.ashes = get(T::HlBurnFor) + WARM; h.power = 0.0; }
        let (blown, model) = (h.blown, v.model);
        v.health = h;
        v.lids.off = more[4] as u8;
        if blown { v.dented = true; push_ev(&mut self.ev, [crate::EV_DENT, slot as f32, model as f32, 0.0, 0.0, 0.0, 0.0, 0.0]); }
    }
}

#[cfg(test)]
mod tests;
