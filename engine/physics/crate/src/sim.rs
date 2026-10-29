// The simulation: the world and everything that acts in it each step. A step is: every creature senses, its nervous
// system decides and its muscles are set; Rapier steps; the step's hits on creatures' parts are handed to their senses
// (felt next step, as pain, a startle, a knock-out) and their changes of behaviour are told as events. The page or a
// game calls `step` from its own fixed clock and reads the snapshot and the events after.
use crate::creature::clip::Clip;
use crate::creature::senses::Hit;
use crate::creature::Creature;
use crate::world::{World, DT, EV_IMPACT, EV_REC, O_CREATURE};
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
}

impl Sim {
    pub fn new(max_items: usize) -> Sim {
        Sim { world: World::new(max_items), creatures: Vec::new(), clips: Vec::new() }
    }

    /// `n` steps of 1/120 s, then the snapshot.
    pub fn step(&mut self, n: u32) {
        for _ in 0..n {
            for c in self.creatures.iter_mut().flatten() {
                c.pre_step(&mut self.world, &self.clips, DT);
            }
            let start = self.world.out.len();
            self.world.step_physics();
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
                c.senses.hit(Hit { part, impulse, dv, point, dir, other });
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

    pub fn creature(&mut self, id: u32) -> Option<&mut Creature> {
        self.creatures.get_mut(id as usize).and_then(|c| c.as_mut())
    }

    /// Everything taken away.
    pub fn clear(&mut self) {
        self.creatures.clear();
        self.world.clear();
    }
}
