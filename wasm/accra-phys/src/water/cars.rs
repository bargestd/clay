//! Cars, vans, buses, quads and motorbikes in the water: what holds them up, what comes in, what holds them back, and when whoever drives has to
//! swim. A few lines from lib.rs `step`; a craft's hull is boat.rs, and none of this is hers.
//!
//! A closed car floats: her cabin and boot shut out more water than she weighs, so she lies in it to the door handles, the engine's end low. It comes
//! in by the seams all the while, and at once by an open door, runs to her low end, and she goes down by the nose in about `CarSinks` seconds. A quad
//! has only its tyres and a motorbike next to nothing. The engine dies as the water reaches its intake, and does not go again.
//!
//! What shuts the water out is eighteen boxes in her body, three along her, two across and three high, each pushed up at its own middle by what of it
//! is under: so it holds whichever way she lies. The water in her stands level in the same boxes. One of them costs 0.65 microseconds a step on flat water
//! (`COST=1 carsea`), and on the sea the seven places asked besides, 0.42 each; a car away from the water is one look at the water under her.
use crate::tune::{get, T};
use crate::vehicle::{astride, Drive, ROLE_BIKE, ROLE_BOAT, ROLE_MOTO, ROLE_QUAD};
use crate::world::DT;
use crate::{Game, MODEL_REC};
use rapier3d::prelude::*;
use wasm_bindgen::prelude::*;

/// sea water, kg a cubic metre
const RHO: f32 = 1025.0;
/// the boxes' middles along her and across her, as shares of her length and width
const ALONG: [f32; 3] = [-0.33, 0.0, 0.33];
const ACROSS: [f32; 2] = [-0.27, 0.27];
/// how much of the box round her shuts the water out, below her windows and above, by thirds of her length from the tail: the engine's bay lets it in
const LOW: [f32; 3] = [0.62, 0.74, 0.24];
const HIGH: [f32; 3] = [0.3, 0.72, 0.1];
/// her floor over the ground and her windows' sill, as shares of her height; the intake, as one of the sill
const FLOOR: f32 = 0.17;
const SILL: f32 = 0.6;
const INTAKE: f32 = 0.92;
/// the hole an open door is, by the seams' (they fill her in CarSinks, it in seconds)
const DOOR: f32 = 14.0;
/// of the air in her, what stays (under her roof); how much of the water in her runs to her low end (the seats and the tunnel hold the rest)
const PEAK: f32 = 0.06;
const RUNS: f32 = 0.6;

/// One of them and the water
#[derive(Clone, Copy)]
struct Wet {
    body: RigidBodyHandle,
    /// the water in her, as a share of what she holds; how much of her was under at the last step
    flood: f32,
    under: f32,
    /// the engine had water: it does not go again
    dead: bool,
    /// how long whoever drives has had it over their mouth, s
    gulp: f32,
}

#[derive(Default)]
pub struct Cars {
    list: Vec<Option<Wet>>,
}

impl Cars {
    /// Before a vehicle's step: a drowned engine gives nothing, and does not go into reverse
    pub fn drive(&self, slot: usize, speed: f32, d: Drive) -> Drive {
        match self.list.get(slot).copied().flatten() {
            Some(w) if w.dead => Drive { throttle: 0.0, brake: if speed > 0.6 { d.brake } else { 0.0 }, ..d },
            _ => d,
        }
    }
}

impl Cars {
    /// how much of the vehicle in `slot` is under water (0 .. 1), and whether water has killed its engine (health.rs)
    pub(crate) fn under(&self, slot: usize) -> (f32, bool) { self.list.get(slot).copied().flatten().map_or((0.0, false), |w| (w.under, w.dead)) }
    /// its engine dried out and put right (health.rs service): it goes again
    pub(crate) fn mend(&mut self, slot: usize) { if let Some(Some(w)) = self.list.get_mut(slot) { w.dead = false; } }
}

/// Out of a car at height `y` in deep water (lib.rs exit_vehicle, `level` from car_wet), where their feet are put: at the surface as deep as a man
/// floats; a sunk car's driver comes up from her
pub fn out_at(y: f32, level: f32) -> f32 {
    if y < level - 2.2 { y } else { level - 1.5 }
}

impl Game {
    /// whether the water she is in is too deep to step out of her by the door (lib.rs exit_vehicle): how high it stands there
    pub(crate) fn car_wet(&self, slot: i32) -> Option<f32> {
        let v = self.vehicles.get(slot.max(0) as usize)?.as_ref().filter(|v| slot >= 0 && v.boat.is_none())?;
        let p = self.ph.w.bodies.get(v.body)?.translation();
        let a = self.water.at(&self.ph, p.x as f64 + self.ph.ox, p.z as f64 - self.ph.oy)?;
        (a.depth() > 1.1).then_some(a.level)
    }

    /// After the vehicles' step
    pub(crate) fn cars_wet(&mut self) {
        if !self.water.any() {
            return;
        }
        let (ox, oz) = (self.ph.ox, self.ph.oy);
        let mut list = std::mem::take(&mut self.water.cars.list);
        if list.len() < self.vehicles.len() {
            list.resize(self.vehicles.len(), None);
        }
        let mut out = false;
        for (k, v) in self.vehicles.iter_mut().enumerate() {
            let old = &mut list[k];
            let Some(v) = v.as_mut().filter(|v| v.role != ROLE_BOAT && !v.frozen) else { continue };
            let Some(b) = self.ph.w.bodies.get(v.body) else { continue };
            // (another car in the slot: a dry one)
            if old.is_some_and(|w| w.body != v.body) {
                *old = None;
            }
            let pose = *b.position();
            let at = pose.translation;
            let (x, z) = (at.x as f64 + ox, at.z as f64 - oz);
            let m = &self.models[v.model as usize * MODEL_REC..];
            let (len, wide, high) = (m[1], m[2], m[3]);
            // (one look at her middle says no for every car that is not at the water's edge)
            let Some(mid) = self.water.at(&self.ph, x, z).filter(|a| at.y < a.level + len * 0.5) else {
                *old = None;
                continue;
            };
            if b.is_sleeping() && old.is_some_and(|w| w.flood >= 1.0 - PEAK) {
                continue;
            }
            let w = old.get_or_insert(Wet { body: v.body, flood: 0.0, under: 0.0, dead: false, gulp: 0.0 });
            let (fwd, up, side) = (pose.rotation * Vector::X, pose.rotation * Vector::Y, pose.rotation * Vector::Z);
            let (mass, vel, flow) = (b.mass(), b.linvel(), mid.flow());
            // (what shuts the water out of a quad is its tyres, of a motorbike next to nothing, and no water comes into them)
            let solid = match v.role { ROLE_QUAD => 0.24, ROLE_MOTO => 0.05, ROLE_BIKE => 0.012, _ => 0.0 };
            let (floor, sill) = if solid > 0.0 { (0.0, high * 0.5) } else { (high * FLOOR, high * SILL) };
            let half = (sill - floor) * 0.5;
            let rows = [(floor + half * 0.5, half), (floor + half * 1.5, half), ((sill + high) * 0.5, high - sill)];
            // the boxes: where each is, what it holds, and how much of it is under
            let (mut p, mut vol, mut wet, mut tall) = ([Vector::ZERO; 18], [0.0f32; 18], [0.0f32; 18], [0.0f32; 18]);
            let (mut most, mut holds, mut out_all) = (0.0, 0.0, 0.0);
            for i in 0..3 {
                for j in 0..2 {
                    let foot = at + fwd * (ALONG[i] * len) + side * (ACROSS[j] * wide);
                    let level = self.water.level(&self.ph, foot.x as f64 + ox, foot.z as f64 - oz).unwrap_or(mid.level);
                    for (r, (y, h)) in rows.iter().enumerate() {
                        let n = (i * 2 + j) * 3 + r;
                        p[n] = foot + up * *y;
                        vol[n] = if solid > 0.0 { if r < 2 { solid / 12.0 } else { 0.0 } } else { len * wide / 6.0 * h * if r < 2 { LOW[i] } else { HIGH[i] } };
                        tall[n] = (h * up.y.abs() + len / 3.0 * fwd.y.abs() + wide * 0.5 * side.y.abs()).max(0.1);
                        wet[n] = ((level - p[n].y) / tall[n] + 0.5).clamp(0.0, 1.0);
                        most += wet[n] * h / high / 6.0;
                        holds += vol[n];
                        out_all += vol[n] * wet[n];
                    }
                }
            }
            if most <= 0.0 {
                w.under = 0.0;
                continue;
            }
            // the water in her, level: how high it stands (eight halvings between her lowest and her highest box)
            let inside = |h: f32, n: usize| ((h - p[n].y) / tall[n] + 0.5).clamp(0.0, 1.0);
            let mut stands = f32::NEG_INFINITY;
            if w.flood > 0.0 && solid == 0.0 {
                let (mut a, mut c) = (at.y - len, at.y + len);
                for _ in 0..10 {
                    let h = (a + c) * 0.5;
                    if (0..18).map(|n| inside(h, n) * vol[n]).sum::<f32>() < w.flood * holds { a = h } else { c = h }
                }
                stands = (a + c) * 0.5;
            }
            // (the engine, the seats and the steel themselves: some of her never fills)
            let bulk = mass / 3600.0 / 12.0;
            let (g, each) = (get(T::Gravity), mass / 18.0);
            let mut push = [Vector::ZERO; 18];
            for n in 0..18 {
                let low = n % 3 < 2;
                let within = if solid > 0.0 { 0.0 } else { vol[n] * (RUNS * inside(stands, n) + (1.0 - RUNS) * w.flood) };
                let lift = (vol[n] * wet[n] + if low { bulk * wet[n] } else { 0.0 } - within) * RHO * g * DT;
                // the water's hold on her: hard across her and under her, less along her; never more than what stops her there
                let r = b.velocity_at_point(p[n]) - flow;
                let hold = |axis: Vector, cda: f32| {
                    let u = r.dot(axis);
                    let top = 0.5 * each * u.abs();
                    axis * -((0.5 * u.abs() + 0.35) * u * RHO * cda * wet[n] * DT).clamp(-top, top)
                };
                push[n] = Vector::new(0.0, lift, 0.0) + hold(fwd, wide * high * 0.34 / 18.0) + hold(side, len * high * 0.75 / 18.0) + hold(up, len * wide * 0.9 / 18.0);
            }
            // what comes in: by the seams while it stands higher round her than in her (afloat it always does, by what she weighs), by an open door at once
            if solid == 0.0 && w.flood < 1.0 - PEAK {
                let keeps = mass / RHO / holds;
                let over = ((out_all / holds - w.flood) / keeps).clamp(0.0, 1.5).sqrt();
                w.flood = (w.flood + DT / get(T::CarSinks).max(1.0) * (1.0 - keeps).clamp(0.2, 0.9) * over * (1.0 + DOOR * v.door)).min(1.0 - PEAK);
            }
            // the engine: water at the intake, up at her nose (a quad's and a motorbike's higher, for their size)
            let intake = at + fwd * (len * 0.36) + up * if solid > 0.0 { high * 0.62 } else { sill * INTAKE };
            if !w.dead && v.role != ROLE_BIKE && intake.y < mid.level {
                w.dead = true;
                v.running = false;
            }
            // (in with a splash: as she meets it, by how fast)
            let speed = (vel - flow).length();
            if w.under < 0.06 && most >= 0.06 && speed > 2.0 {
                self.touch.splash(x, mid.level, z, fwd.x.atan2(fwd.z), speed, mass, wide, 100 + k as u32);
            }
            w.under = most;
            // whoever drives: off a quad or a motorbike as it goes down under them, out of a car once the water in her is over their mouth
            if k as i32 == self.possessed {
                let ride = astride(v.role);
                let mouth = (at + pose.rotation * Vector::new(m[8], m[9] + 0.65, m[10])).y;
                let gone = if ride { mid.level - at.y > high * 0.95 && mid.depth() > 1.1 } else { stands > mouth && mid.level > mouth };
                w.gulp = if gone { w.gulp + DT } else { 0.0 };
                out = w.gulp > if ride { 0.25 } else { 1.5 };
            }
            if let Some(b) = self.ph.w.bodies.get_mut(v.body) {
                // (lain still on the bed, full: left to sleep)
                if w.flood < 1.0 - PEAK || vel.length() > 0.03 || b.angvel().length() > 0.03 {
                    for n in 0..18 {
                        b.apply_impulse_at_point(push[n], p[n], true);
                    }
                }
            }
        }
        self.water.cars.list = list;
        if out {
            self.exit_vehicle(true);
        }
    }
}

#[wasm_bindgen]
impl Game {
    /// how full of water a car is (0 .. 1), for the test page and the checks
    pub fn car_water(&self, slot: i32) -> f32 {
        self.water.cars.list.get(slot.max(0) as usize).copied().flatten().map_or(0.0, |w| w.flood)
    }
}

#[cfg(not(target_arch = "wasm32"))]
impl Game {
    /// for the native check: microseconds one step's `cars_wet` takes as things are now (the middle of 41 rounds of 200), everything put back after
    pub fn cars_wet_cost(&mut self, slot: i32) -> f64 {
        let Some(h) = self.vehicles.get(slot.max(0) as usize).and_then(|v| v.as_ref()).map(|v| v.body) else { return f64::NAN };
        let keep = self.water.cars.list.clone();
        let Some((lin, ang)) = self.ph.w.bodies.get(h).map(|b| (b.linvel(), b.angvel())) else { return f64::NAN };
        let mut all: Vec<f64> = (0..41).map(|_| {
            let t = std::time::Instant::now();
            for _ in 0..200 {
                self.cars_wet();
            }
            let us = t.elapsed().as_secs_f64() * 1e6 / 200.0;
            self.water.cars.list.clone_from(&keep);
            if let Some(b) = self.ph.w.bodies.get_mut(h) {
                b.set_linvel(lin, true);
                b.set_angvel(ang, true);
            }
            us
        }).collect();
        all.sort_by(f64::total_cmp);
        all[20]
    }
}
