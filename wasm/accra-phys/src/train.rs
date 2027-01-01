//! The trains near the player, solid (Kobina, 30 Dec 2026: "yes, heavy lorries only", of what takes a train off its rails). A train on its line is the page's one
//! number along it (accra-train drive.rs, accra-ground timetable.rs): the page tells where its two cars are and how fast they go, a frame at a time; between two
//! tellings they go on at that speed. They push what they meet as the hundred tons they are, a car of the street's in their way becomes the physics' first
//! (traffic.rs adopt_car), whoever stands before one is knocked down, and what a vehicle's blow was is told back (EV_TRAIN): the train's own Rust says whether it
//! keeps the rails (drive.rs struck).
//!
//! The player aboard, at its desk or on a seat, is with it: the collision round them, the street and their own parked lorry down the line are where the train is.
//!
//! A jet is one of these too (src/airport/cityJets.ts: its number from JETS on). The one the player flies feels what stands in its way (`felt`): whatever is solid in the
//! game, trees to their whole height, told back the same way with no vehicle in it (-1). Whatever is made solid later stops a jet with nothing added here.
//!
//! Cost: two bodies a train, four trains at most, made when one comes near and gone when it leaves; a few sums a step while one runs, nothing with none near.
use crate::character::State;
use crate::statics::{tag_tree, untag};
use crate::world::{groups, Phys, DT, G_ALL, G_BUILDING, G_PROP, G_TRAFFIC, G_VEHICLE};
use crate::{push_ev, Game, Hit, MODEL_REC};
use rapier3d::prelude::*;
use wasm_bindgen::prelude::*;

/// a train: its two cars' places as three keeps a matrix (x to the car's nose from the joint, y up from the rails' top, z to its right), then its speed the first car's
/// way (m/s), and its number, the page's
pub const TRAIN_REC: usize = 34;
pub const TRAIN_CAP: usize = 4;
/// a vehicle struck by a train: its slot, the train's number, its mass (kg), how fast they met (m/s), and where (city x, height, three's z)
pub const EV_TRAIN: f32 = 25.0;
/// a car's box (m): from its end at the joint to its nose, over the rails, half across
const TAIL: f32 = 0.35; const NOSE: f32 = 21.6; const LOW: f32 = 0.28; const HIGH: f32 = 3.98; const HALF: f32 = 1.43;
/// of what it is off by, so much a step; further off than this it is put there (m)
const TAKES_UP: f32 = 0.12; const JUMPS: f32 = 6.0;
/// told once a blow: not again for the same vehicle for so long (s)
const AGAIN: f64 = 1.0;
/// the first of the jets' numbers; a jet's own shape in its first car's axes (x to its nose, y up, z to its right; 0.9 m over the ground, 18 m aft of its nose): its body,
/// wings, tail and fin, each from, to and how far round
const JETS: i32 = 100;
const JET: [([f32; 3], [f32; 3], f32); 6] = [([16.6, 1.7, 0.0], [-15.0, 2.6, 0.0], 1.3), ([2.0, 0.75, 1.0], [-3.6, 1.1, 12.2], 0.35), ([2.0, 0.75, -1.0], [-3.6, 1.1, -12.2], 0.35),
    ([-15.5, 5.1, 0.0], [-18.0, 5.3, 4.3], 0.25), ([-15.5, 5.1, 0.0], [-18.0, 5.3, -4.3], 0.25), ([-13.5, 3.0, 0.0], [-17.5, 5.3, 0.0], 0.5)];
/// of a tree's height, where its crown begins, and how far round that is
const CROWN: f32 = 0.5; const ROUND: f32 = 0.14; /// the tallest tree there is (m)
const TALLEST: f32 = 40.0;
/// slower than this it stands (m/s)
const STANDS: f32 = 0.02;

#[derive(Clone, Copy)]
struct Car { body: RigidBodyHandle, told: [f64; 3], at: [f64; 3], turn: Rotation, vel: Vector, stands: bool }
struct Train { id: i32, cars: [Car; 2] }
#[derive(Default)]
pub struct Trains { all: Vec<Train>, /** the one the player is on (its number, -1 none) */ pub aboard: i32, struck: Vec<(usize, f64)>, on: bool }

fn read(r: &[f64], k: usize) -> ([f64; 3], Rotation, Vector) {
    let m = &r[16 * k..16 * k + 16]; let c = |j: usize| Vector::new(m[4 * j] as f32, m[4 * j + 1] as f32, m[4 * j + 2] as f32);
    let turn = Rotation::from_mat3(&rapier3d::glamx::Mat3::from_cols(c(0), c(1), c(2))).normalize();
    // (the second car is turned round: the speed is the first one's way)
    ([m[12], -m[14], m[13]], turn, turn * Vector::X * r[32] as f32 * if k == 0 { 1.0 } else { -1.0 })
}
impl Trains {
    pub fn new() -> Trains { Trains { aboard: -1, ..Default::default() } }
    fn set(&mut self, ph: &mut Phys, r: &[f64], aboard: i32) {
        let recs: Vec<&[f64]> = r.chunks_exact(TRAIN_REC).filter(|q| q.iter().all(|v| v.is_finite())).take(TRAIN_CAP).collect();
        self.all.retain(|t| { let stays = recs.iter().any(|q| q[33] as i32 == t.id); if !stays { for c in &t.cars { ph.w.remove_body(c.body); } } stays });
        for q in recs {
            let id = q[33] as i32;
            if let Some(t) = self.all.iter_mut().find(|t| t.id == id) {
                for k in 0..2 { let (p, turn, vel) = read(q, k); let c = &mut t.cars[k]; (c.told, c.turn, c.vel) = (p, turn, vel); if (0..3).map(|j| (c.at[j] - p[j]).abs()).fold(0.0, f64::max) > JUMPS as f64 { c.at = p; } }
                continue;
            }
            let cars = [0, 1].map(|k| {
                let (p, turn, vel) = read(q, k); let body = ph.w.bodies.insert(RigidBodyBuilder::kinematic_position_based().pose(Pose::from_parts(ph.to_phys(p[0], p[1], p[2]), turn)).build());
                ph.w.colliders.insert_with_parent(ColliderBuilder::cuboid((NOSE - TAIL) * 0.5, (HIGH - LOW) * 0.5, HALF).translation(Vector::new((NOSE + TAIL) * 0.5, (HIGH + LOW) * 0.5, 0.0)).friction(0.4).restitution(0.05).collision_groups(groups(G_VEHICLE, G_ALL)).build(), body, &mut ph.w.bodies);
                Car { body, told: p, at: p, turn, vel, stands: false }
            });
            self.all.push(Train { id, cars });
        }
        self.aboard = aboard; self.on = !self.all.is_empty();
    }
    /// the train a body is a car of
    pub fn of(&self, b: RigidBodyHandle) -> Option<i32> { self.all.iter().find(|t| t.cars.iter().any(|c| c.body == b)).map(|t| t.id) }
    fn step(&mut self, ph: &mut Phys) {
        for c in self.all.iter_mut().flat_map(|t| t.cars.iter_mut()) {
            let stands = c.vel.length() < STANDS && (0..3).all(|j| (c.told[j] - c.at[j]).abs() < 0.002); if stands && c.stands { continue; }
            let v = [c.vel.x as f64, -c.vel.z as f64, c.vel.y as f64]; for j in 0..3 { c.told[j] += v[j] * DT as f64; let off = c.told[j] - (c.at[j] + v[j] * DT as f64); c.at[j] += v[j] * DT as f64 + off * TAKES_UP as f64; }
            let pose = Pose::from_parts(ph.to_phys(c.at[0], c.at[1], c.at[2]), c.turn); let Some(b) = ph.w.bodies.get_mut(c.body) else { continue };
            // (standing it is a wall: a kinematic one holds whoever walks along it, movers.rs)
            if stands != c.stands { b.set_body_type(if stands { RigidBodyType::Fixed } else { RigidBodyType::KinematicPositionBased }, true); c.stands = stands; }
            if stands { b.set_position(pose, true); } else { b.set_next_kinematic_position(pose); }
        }
    }
}

/// how near two lines come (m)
fn apart(a: (Vector, Vector), b: (Vector, Vector)) -> f32 {
    let (d, e, r) = (a.1 - a.0, b.1 - b.0, a.0 - b.0); let (dd, ee, de, dr, er) = (d.dot(d).max(1e-6), e.dot(e).max(1e-6), d.dot(e), d.dot(r), e.dot(r)); let n = dd * ee - de * de;
    let s = if n > 1e-5 { ((de * er - dr * ee) / n).clamp(0.0, 1.0) } else { 0.0 }; let t = ((de * s + er) / ee).clamp(0.0, 1.0); let s = ((de * t - dr) / dd).clamp(0.0, 1.0); (r + d * s - e * t).length()
}
/// what a jet at `at` touches: anything solid but the ground and its own two bodies
fn felt(ph: &Phys, at: Pose, own: [RigidBodyHandle; 2]) -> Option<Vector> {
    let near = QueryFilter::default().groups(groups(G_ALL, G_BUILDING | G_PROP | G_VEHICLE | G_TRAFFIC)).exclude_sensors().exclude_rigid_body(own[0]); let q = ph.w.query_pipeline_with_filter(near);
    let line = JET.map(|(a, b, r)| (at * Vector::from(a), at * Vector::from(b), r)); let (mut lo, mut hi) = (line[0].0, line[0].0); for l in &line { for p in [l.0, l.1] { lo = lo.min(p - Vector::splat(l.2)); hi = hi.max(p + Vector::splat(l.2)); } }
    // (a tree's trunk is solid to 4 m, which is what a car meets: a jet meets the whole of it, so they are looked for from far under)
    let wide = Vector::splat(TALLEST * ROUND); for (_, c) in q.intersect_aabb_conservative(Aabb::new(lo - wide.with_y(TALLEST), hi + wide.with_y(0.0))) {
        if c.parent() == Some(own[1]) || (c.parent().is_none() && c.user_data == 0 && c.shape().as_heightfield().is_some()) { continue; }
        if untag(c.user_data).is_some_and(|t| t.0 == crate::TREE) {
            let tall = tag_tree(c.user_data).2; let foot = c.translation() - Vector::Y * c.shape().as_capsule().map_or(0.0, |k| k.half_height() + k.radius); let r = c.shape().as_capsule().map_or(0.2, |k| k.radius);
            let (top, crown) = (foot + Vector::Y * tall, foot + Vector::Y * tall * CROWN); let round = tall * ROUND;
            if line.iter().any(|l| apart((l.0, l.1), (foot, top - Vector::Y * round)) < l.2 + r || apart((l.0, l.1), (crown, top - Vector::Y * round)) < l.2 + round) { return Some(c.translation()); }
            continue;
        }
        let a = c.compute_aabb(); if (0..3).any(|k| a.maxs[k] < lo[k] || a.mins[k] > hi[k]) { continue; }
        for l in &line { if rapier3d::parry::query::intersection_test(&Pose::IDENTITY, &Capsule::new(l.0, l.1, l.2), c.position(), c.shape()).is_ok_and(|h| h.intersecting) { return Some((l.0 + l.1) * 0.5); } }
    }
    None
}

impl Game {
    /// the jet the player flies, against all that stands: told once a blow, how fast it went
    fn jet_step(&mut self) {
        if self.trains.aboard < JETS { return; } let Some(t) = self.trains.all.iter().find(|t| t.id == self.trains.aboard) else { return }; let (c, id) = (t.cars[0], t.id); let speed = c.vel.length(); if speed < 0.4 { return; }
        let now = self.ph.time; self.trains.struck.retain(|s| now - s.1 < AGAIN); if self.trains.struck.iter().any(|s| s.0 == usize::MAX) { return; }
        let own = t.cars.map(|c| c.body); let at = Pose::from_parts(self.ph.to_phys(c.at[0], c.at[1], c.at[2]), c.turn); let Some(p) = felt(&self.ph, at, own) else { return };
        self.trains.struck.push((usize::MAX, now)); let (e, n) = (p.x as f64 + self.ph.ox, self.ph.oy - p.z as f64); push_ev(&mut self.ev, [EV_TRAIN, -1.0, id as f32, 0.0, speed, e as f32, p.y, -n as f32]);
    }
    /// a step on, before the physics' own
    pub(crate) fn trains_step(&mut self) {
        if !self.trains.on && self.trains.aboard < 0 { return; }
        self.trains.step(&mut self.ph); self.jet_step();
        // the street's cars in the way of one that runs are the physics' from here on
        let mut taken = [usize::MAX; 4]; let mut n = 0;
        for c in self.trains.all.iter().flat_map(|t| &t.cars) {
            if c.vel.length() < 1.0 { continue; } let Some(b) = self.ph.w.bodies.get(c.body) else { continue }; let (at, back) = (*b.position(), b.position().inverse());
            for (k, slot, body, m) in self.traffic.street_cars() {
                let Some(q) = self.ph.w.bodies.get(body) else { continue }; if (q.translation() - at.translation).length_squared() > 40.0 * 40.0 || (m + 1) * MODEL_REC > self.models.len() || slot < 0 { continue; }
                let rel = back * *q.position(); let f = rel.rotation * Vector::X; let (hl, hw) = (self.models[m * MODEL_REC + 1] * 0.5, self.models[m * MODEL_REC + 2] * 0.5);
                let (rx, rz) = (f.x.abs() * hl + f.z.abs() * hw, f.z.abs() * hl + f.x.abs() * hw); let p = rel.translation;
                if p.x + rx > TAIL && p.x - rx < NOSE + 0.6 && p.z.abs() < HALF + rz && p.y > -1.5 && p.y < HIGH && n < taken.len() && !taken[..n].contains(&k) { taken[n] = k; n += 1; }
            }
        }
        for &k in &taken[..n] { self.adopt_car(k); }
        // whoever is aboard is where the train is, unseen and out of everything's way
        if self.player < 0 || self.possessed >= 0 { return; } let mid = self.trains.all.iter().find(|t| t.id == self.trains.aboard).map(|t| t.cars[0]);
        let Some(Some(p)) = self.chars.get_mut(self.player as usize) else { return };
        match mid {
            Some(c) => { let at = self.ph.to_phys(c.at[0], c.at[1], c.at[2]) + Vector::new(0.0, 1.1, 0.0); if p.state != State::Seated { let h = p.heading; p.seat(&mut self.ph, true, at, h); self.rides = true; } p.pos = at; p.root = at; p.vel = c.vel; }
            None if self.rides && self.trains.aboard < 0 => { let (at, h) = (p.pos, p.heading); p.seat(&mut self.ph, false, at, h); self.rides = false; }
            None => {}
        }
    }
    /// vehicle `vs`'s contact `h` with `other`: a train's? told once a blow
    pub(crate) fn train_hit(&mut self, vs: usize, other: RigidBodyHandle, h: &Hit) -> bool {
        let Some(id) = self.trains.of(other) else { return false }; let now = self.ph.time; self.trains.struck.retain(|s| now - s.1 < AGAIN); if self.trains.struck.iter().any(|s| s.0 == vs) { return true; }
        let Some(v) = self.vehicles[vs].as_ref() else { return true }; let (vel, kg) = (self.ph.w.bodies[other].linvel(), self.ph.w.bodies[v.body].mass()); let met = (vel - v.vel_before).with_y(0.0).length(); if met < 0.5 { return true; }
        self.trains.struck.push((vs, now)); let (e, n) = (h.point.x as f64 + self.ph.ox, self.ph.oy - h.point.z as f64);
        push_ev(&mut self.ev, [EV_TRAIN, vs as f32, id as f32, kg, met, e as f32, h.point.y, -n as f32]); true
    }
    pub(crate) fn aboard(&self) -> bool { self.rides && self.trains.aboard >= 0 && self.possessed < 0 }
}
#[wasm_bindgen]
impl Game {
    /// the trains near, all of them, TRAIN_REC numbers each (none: gone), and the one the player is on (-1)
    pub fn set_trains(&mut self, r: &[f64], aboard: i32) { self.trains.set(&mut self.ph, r, aboard); }
}

#[cfg(test)]
mod tests {
    use super::*;
    /// `kind`: vehicles.json's role; across the track at its middle, the train coming along east
    fn meet(role: f32, long: f32, kmh: f64) -> (Vec<f32>, f64) {
        let mut g = Game::new(); g.set_models(&[role, long, if role > 4.0 { 2.5 } else { 1.8 }, if role > 4.0 { 3.2 } else { 1.45 }, long * 0.3, -long * 0.3, if role > 4.0 { 0.5 } else { 0.31 }, 0.8, 0.0, 0.5, -0.35, 1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0]);
        g.chunk_begin(1, 0.0, 0.0, true); let n = 129usize; g.chunk_heightfield(n as u32, n as u32, 7.8125, -500.0, 500.0, &vec![0.0; n * n]); g.chunk_end();
        let car = g.vehicle_spawn(0, 0.0, 0.0, 0.0, 0.0); g.player_spawn(30.0, 30.0, 0.0, 0.0); for _ in 0..60 { g.step(true); } g.ev_clear();
        let v = kmh / 3.6; let mut s = -60.0f64; let mut ev = vec![];
        for k in 0..600 {
            if k % 2 == 0 { let mut r = vec![0.0f64; TRAIN_REC]; for c in 0..2 { let d = if c == 0 { 1.0 } else { -1.0 }; let m = &mut r[16 * c..16 * c + 16]; m[0] = d; m[5] = 1.0; m[10] = d; m[15] = 1.0; m[12] = s; m[13] = 0.3; } r[32] = v; r[33] = 7.0; g.set_trains(&r, -1); }
            g.step(true); s += v / 120.0; if g.ev_len() > 0 { let e = unsafe { std::slice::from_raw_parts(g.ev_ptr(), g.ev_len()) }; for q in e.chunks_exact(8) { if q[0] == EV_TRAIN { ev.extend_from_slice(q); } } g.ev_clear(); }
        }
        g.vehicle_pos(car); (ev, g.scratch(0).hypot(g.scratch(1)))
    }
    #[test] fn a_lorry_on_the_crossing_is_struck_once_and_thrown() { let (ev, gone) = meet(6.0, 9.0, 60.0); assert_eq!(ev.len(), 8, "{ev:?}"); assert!(ev[2] == 7.0 && ev[3] > 6000.0 && (ev[4] - 60.0 / 3.6).abs() < 2.0, "{ev:?}"); assert!(gone > 5.0, "thrown {gone}"); }
    #[test] fn a_car_is_light() { let (ev, gone) = meet(0.0, 4.4, 60.0); assert!(ev.len() >= 8 && ev[3] < 2000.0, "{ev:?}"); assert!(gone > 5.0, "thrown {gone}"); }
    /// a jet flown north at 60 m/s, `up` over the ground, at something standing 100 m on and `aside` of its middle line: how fast it was when it met it
    fn flown(prim: [f32; 14], up: f64, speed: f64) -> Option<f32> {
        let mut g = Game::new(); g.chunk_begin(1, 0.0, 0.0, true); g.chunk_heightfield(3, 3, 500.0, -500.0, 500.0, &[0.0; 9]); g.chunk_end(); g.chunk_begin(4096 * 9 + 1, 0.0, 0.0, true); g.chunk_prims(&prim); g.chunk_end(); g.player_spawn(0.0, 5.0, 0.0, 0.0); g.step(true); g.ev_clear();
        let mut r = vec![0.0f64; TRAIN_REC]; for c in 0..2 { let d = if c == 0 { 1.0 } else { -1.0 }; let m = &mut r[16 * c..16 * c + 16]; m[2] = -d; m[5] = 1.0; m[8] = d; m[15] = 1.0; m[13] = up + 0.9; } r[32] = speed; r[33] = 101.0;
        for k in 0..600 { if k % 2 == 0 { r[14] = -(k as f64 / 120.0 * speed); r[30] = r[14]; g.set_trains(&r, 101); } g.step(true); if g.ev_len() > 0 { let e = unsafe { std::slice::from_raw_parts(g.ev_ptr(), g.ev_len()) }; for q in e.chunks_exact(8) { if q[0] == EV_TRAIN { assert!(q[1] == -1.0 && q[2] == 101.0); return Some(q[4]); } } g.ev_clear(); } }
        None
    }
    #[test] fn a_jet_meets_what_stands() {
        let tree = |x: f32, tall: f32| [1.0, x, 100.0, 2.0, 0.3, 1.7, 0.0, 0.0, crate::TREE as f32, 0.0, 0.0, 0.0, 1.0, tall]; let pole = |x: f32| [1.0, x, 100.0, 4.5, 0.12, 4.38, 0.0, 0.0, 3.0, 0.0, 0.0, 0.0, 0.0, 0.0];
        assert!(flown(tree(10.0, 12.0), 7.0, 60.0).is_some(), "a wing through a crown"); assert!(flown(tree(10.0, 12.0), 14.0, 60.0).is_none(), "over it"); assert!(flown(tree(20.0, 12.0), 7.0, 60.0).is_none(), "beside it");
        assert!(flown(pole(11.0), 3.0, 90.0).is_some(), "a pole at the wing's tip"); assert!(flown(pole(11.0), 11.0, 90.0).is_none(), "over the pole"); assert!(flown(pole(0.5), 0.0, 20.0).is_some(), "taxiing into it");
    }
    #[test] fn who_is_aboard_goes_with_it() {
        let mut g = Game::new(); g.chunk_begin(1, 0.0, 0.0, true); g.chunk_heightfield(3, 3, 500.0, -500.0, 500.0, &[0.0; 9]); g.chunk_end(); g.player_spawn(0.0, 5.0, 0.0, 0.0); g.step(true);
        let mut r = vec![0.0f64; TRAIN_REC]; for c in 0..2 { let d = if c == 0 { 1.0 } else { -1.0 }; let m = &mut r[16 * c..16 * c + 16]; m[0] = d; m[5] = 1.0; m[10] = d; m[15] = 1.0; m[13] = 0.3; } r[32] = 20.0;
        for k in 0..240 { r[12] = k as f64 / 6.0; r[28] = r[12]; g.set_trains(&r, 0); g.step(true); } let p = g.player(); g.char_pos(p); assert!((g.scratch(0) - 40.0).abs() < 2.0, "{}", g.scratch(0)); assert!(g.aboard());
        g.set_trains(&[], -1); g.step(true); g.char_pos(p); assert!(!g.aboard() && (g.scratch(0) - 40.0).abs() < 3.0);
    }
}
