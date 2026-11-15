// The simulation: the world and everything that acts in it each step. A step is: every rider is told where its bike
// holds it; every creature senses, its nervous system decides and its muscles are set; the holds of riders who let go
// are taken away; every vehicle's wheels push on its chassis; Rapier steps; the step's hits on creatures' parts are handed to their senses
// (felt next step, as pain, a startle, a knock-out) and their changes of behaviour are told as events. The page or a
// game calls `step` from its own fixed clock and reads the snapshot and the events after.
use crate::creature::clip::Clip;
use crate::creature::senses::Hit;
use crate::creature::Creature;
use crate::ride::Ride;
use crate::vehicle::{Kind as VehicleKind, Vehicle};
use crate::world::{World, DT, EV_IMPACT, EV_REC, K_VEHICLE, O_CREATURE, O_VEHICLE};
use rapier3d::prelude::*;

/// a creature changed behaviour: creature, new mode, old mode, time (s), its centre of mass x y z
pub const EV_CREATURE: f32 = 10.0;
/// a foot's change of speed (m/s) from what it stands on that counts as a hit: only a landing near the hardest the legs
/// take in a crouch (nerves LAND_MAX, 8 m/s; the foot itself rebounds past that); a 2 m drop felt as a blow went slack
/// in the legs as it landed
const FOOT_LAND_DV: f32 = 9.0;

pub struct Sim {
    pub world: World,
    pub creatures: Vec<Option<Creature>>,
    /// the motion clips every creature may play (one of each, shared)
    pub clips: Vec<Clip>,
    pub vehicles: Vec<Option<Vehicle>>,
    /// people riding two-wheelers (ride.rs)
    pub rides: Vec<Ride>,
}

impl Sim {
    pub fn new(max_items: usize) -> Sim {
        Sim { world: World::new(max_items), creatures: Vec::new(), clips: Vec::new(), vehicles: Vec::new(), rides: Vec::new() }
    }

    /// `n` steps of 1/120 s, then the snapshot.
    pub fn step(&mut self, n: u32) {
        for _ in 0..n {
            for r in self.rides.iter_mut() {
                if let (Some(Some(c)), Some(Some(v))) = (self.creatures.get_mut(r.creature as usize), self.vehicles.get_mut(r.vehicle as usize)) {
                    r.before(&mut self.world, c, v, DT);
                }
            }
            for c in self.creatures.iter_mut().flatten() {
                c.pre_step(&mut self.world, &self.clips, DT);
            }
            // (riders who let go: off)
            let mut i = self.rides.len();
            while i > 0 {
                i -= 1;
                let (cid, vid) = (self.rides[i].creature as usize, self.rides[i].vehicle as usize);
                let off = match self.creatures.get(cid) {
                    Some(Some(c)) => self.rides[i].let_go(c),
                    _ => true,
                };
                if off {
                    let mut r = self.rides.swap_remove(i);
                    let c = self.creatures.get_mut(cid).and_then(|c| c.as_mut());
                    let v = self.vehicles.get_mut(vid).and_then(|v| v.as_mut());
                    r.end(&mut self.world, c, v);
                }
            }
            for r in self.rides.iter() {
                if let (Some(Some(c)), Some(Some(v))) = (self.creatures.get(r.creature as usize), self.vehicles.get(r.vehicle as usize)) {
                    r.hold_up(&mut self.world, c, v, DT);
                }
            }
            for v in self.vehicles.iter_mut().flatten() {
                v.pre_step(&mut self.world, DT);
            }
            let start = self.world.out.len();
            self.world.step_physics();
            for v in self.vehicles.iter_mut().flatten() {
                v.post_step(&mut self.world, DT);
            }
            for r in self.rides.iter_mut() {
                if let (Some(Some(c)), Some(Some(v))) = (self.creatures.get_mut(r.creature as usize), self.vehicles.get_mut(r.vehicle as usize)) {
                    r.after(&mut self.world, c, v, DT);
                }
            }
            self.feel_hits(start);
            for c in self.creatures.iter_mut().flatten() {
                if c.nerves.changed {
                    let (m, f, com) = (c.nerves.mode as u8 as f32, c.nerves.from_mode as u8 as f32, c.senses.com);
                    let t = self.world.time as f32;
                    self.world.emit([EV_CREATURE, c.id as f32, m, f, t, com.x, com.y, com.z, 0.0, 0.0, 0.0, 0.0]);
                }
            }
        }
        self.world.write_snapshot();
    }

    /// The step's impacts on creatures' parts, to their senses: which part, how hard, from which way.
    fn feel_hits(&mut self, start: usize) {
        let mut i = start;
        while i + EV_REC <= self.world.out.len() {
            let e: [f32; EV_REC] = self.world.out[i..i + EV_REC].try_into().unwrap();
            i += EV_REC;
            if e[0] != EV_IMPACT {
                continue;
            }
            let (a, b) = (e[1] as u32, e[2] as u32);
            let owner = |it: u32| self.world.items.get(it as usize).filter(|x| x.alive && x.okind == O_CREATURE).map(|x| (x.owner, x.part as usize));
            let (oa, ob) = (owner(a), owner(b));
            // (a vehicle striking someone: its driver's clock starts)
            let vehicle = |it: u32| self.world.items.get(it as usize).filter(|x| x.alive && x.okind == O_VEHICLE && x.kind == K_VEHICLE).map(|x| x.owner);
            if let Some(v) = vehicle(a).filter(|_| ob.is_some()).or(vehicle(b).filter(|_| oa.is_some())) {
                if let Some(Some(vh)) = self.vehicles.get_mut(v as usize) {
                    vh.strike(&self.world);
                }
            }
            // (a creature touching itself is not a hit)
            if let (Some(x), Some(y)) = (oa, ob) {
                if x.0 == y.0 {
                    continue;
                }
            }
            let impulse = e[3];
            let point = Vector::new(e[4], e[5], e[6]);
            let normal = Vector::new(e[7], e[8], e[9]);
            for (o, other, sign) in [(oa, b, -1.0f32), (ob, a, 1.0f32)] {
                let Some((cid, part)) = o else { continue };
                let Some(Some(c)) = self.creatures.get_mut(cid as usize) else { continue };
                // how hard: the part's own change of speed across the step (what a blow does to it; the weight a foot
                // carries, or a step landing, is not a blow), gravity's share of it taken off
                let Some(&bh) = c.bodies.get(part) else { continue };
                let before = c.senses.parts[part].vel;
                let after = self.world.w.bodies.get(bh).map_or(before, |b| b.linvel());
                let dv = ((after - before) + Vector::new(0.0, 9.81 * DT, 0.0)).length();
                // (a foot pushed up by what it stands on is taking weight as the body shifts it, not a blow: only a
                // landing hard enough to feel counts; otherwise a standing body's swaying hurt its feet)
                let dir = normal * sign;
                let foot = c.plan.parts.get(part).is_some_and(|d| d.role == crate::creature::plan::Role::Foot);
                if dv < if foot && dir.y > 0.5 { FOOT_LAND_DV } else { 0.3 } {
                    continue;
                }
                let fixed = self.world.items.get(other as usize).is_none_or(|x| x.kind == crate::world::K_STATIC);
                c.senses.hit(Hit { part, impulse, dv, point, dir, other, fixed });
            }
        }
    }

    pub fn add_creature(&mut self, make: impl FnOnce(&mut World, u32) -> Option<Creature>) -> Option<u32> {
        let id = self.creatures.iter().position(|c| c.is_none()).unwrap_or(self.creatures.len()) as u32;
        let c = make(&mut self.world, id)?;
        if id as usize == self.creatures.len() {
            self.creatures.push(Some(c));
        } else {
            self.creatures[id as usize] = Some(c);
        }
        Some(id)
    }

    pub fn remove_creature(&mut self, id: u32) {
        self.unseat(|r| r.creature == id);
        if let Some(slot) = self.creatures.get_mut(id as usize) {
            if let Some(c) = slot.take() {
                c.remove(&mut self.world);
            }
        }
    }

    /// The creature item `item` is a part of, if kinematic, simulated from now on (something is about to act on it).
    pub fn wake_item(&mut self, item: u32) {
        let Some(it) = self.world.items.get(item as usize).filter(|x| x.alive && x.okind == O_CREATURE) else { return };
        let owner = it.owner;
        if let Some(Some(c)) = self.creatures.get_mut(owner as usize) {
            c.wake(&mut self.world);
        }
    }

    /// Every kinematic creature within `radius` (and its own size) of `at`, simulated from now on (a blast).
    pub fn wake_near(&mut self, at: Vector, radius: f32) {
        for c in self.creatures.iter_mut().flatten() {
            if c.kinematic && (c.senses.parts[0].pos - at).length() < radius + c.plan.height {
                c.wake(&mut self.world);
            }
        }
    }

    /// A vehicle of `kind` on the ground at (x, z) facing `heading`, moving at `speed` (m/s) and holding it; its id.
    pub fn add_vehicle(&mut self, kind: VehicleKind, x: f32, z: f32, heading: f32, speed: f32) -> Option<u32> {
        let id = self.vehicles.iter().position(|v| v.is_none()).unwrap_or(self.vehicles.len()) as u32;
        let v = Vehicle::spawn(&mut self.world, id, kind, x, z, heading, speed)?;
        if id as usize == self.vehicles.len() {
            self.vehicles.push(Some(v));
        } else {
            self.vehicles[id as usize] = Some(v);
        }
        Some(id)
    }

    pub fn remove_vehicle(&mut self, id: u32) {
        // (its rider let go first: it falls next step)
        self.unseat(|r| r.vehicle == id);
        if let Some(slot) = self.vehicles.get_mut(id as usize) {
            if let Some(v) = slot.take() {
                v.remove(&mut self.world);
            }
        }
    }

    /// Creature `cid` riding two-wheeler `vid` (ride.rs): seated on it, moving with it, held. False when it cannot.
    pub fn ride(&mut self, cid: u32, vid: u32) -> bool {
        if self.rides.iter().any(|r| r.creature == cid || r.vehicle == vid) {
            return false;
        }
        let (Some(Some(c)), Some(Some(v))) = (self.creatures.get_mut(cid as usize), self.vehicles.get_mut(vid as usize)) else { return false };
        match crate::ride::seat(&mut self.world, c, v) {
            Some(r) => {
                self.rides.push(r);
                true
            }
            None => false,
        }
    }

    /// whom creature `cid` rides (a vehicle id), if anyone
    pub fn rides(&self, cid: u32) -> Option<u32> {
        self.rides.iter().find(|r| r.creature == cid).map(|r| r.vehicle)
    }

    /// The rides `which` picks ended: their holds taken away, the rider's nerves and the bike told.
    fn unseat(&mut self, which: impl Fn(&Ride) -> bool) {
        let mut i = self.rides.len();
        while i > 0 {
            i -= 1;
            if which(&self.rides[i]) {
                let mut r = self.rides.swap_remove(i);
                let c = self.creatures.get_mut(r.creature as usize).and_then(|c| c.as_mut());
                let v = self.vehicles.get_mut(r.vehicle as usize).and_then(|v| v.as_mut());
                r.end(&mut self.world, c, v);
            }
        }
    }

    pub fn vehicle(&mut self, id: u32) -> Option<&mut Vehicle> {
        self.vehicles.get_mut(id as usize).and_then(|v| v.as_mut())
    }

    pub fn creature(&mut self, id: u32) -> Option<&mut Creature> {
        self.creatures.get_mut(id as usize).and_then(|c| c.as_mut())
    }

    /// Everything taken away.
    pub fn clear(&mut self) {
        self.rides.clear();
        self.creatures.clear();
        self.vehicles.clear();
        self.world.clear();
    }
}
