// Killed, and blood (Kobina, 1 Nov 2026: "when I knock them down, some impacts should kill them but they get back up";
// "add blood ooze when vehicle strongly hits NPC or drives on them"). Someone of the street's (or the game's own: a
// jacked driver, a thrown rider) struck by a vehicle is killed with odds that rise with its speed (kill.at, the speed
// at which one in two dies, and kill.spread: one in twenty at 30 km/h, nineteen in twenty at 70, as the pedestrian
// studies have it), and always when a vehicle is driven over them where they lie (kill.runOver). Killed, the ragdoll
// lets go of everything (ragdoll.rs dead): no bracing, no stirring, limp, and never up again; the street is told they
// are gone once they are out of sight (traffic.rs traffic_tend, CMD_GIVE_PERSON's GIVE_DEAD). The player is never
// killed. Struck harder than kill.bloodAt, run over or killed, they bleed: once the body has lain still a moment,
// EV_BLOOD says where and how much, and the page lets a pool ooze out from under them (src/game/blood.ts).
//
// Cost: a hash on each strike; while someone lies down, each step, their hips and chest against the footprint of each
// game vehicle and street car near (at most 8 people x 16 + the street's pool, a few flops each; nothing when nobody
// is down). Nothing allocated.
use crate::character::State;
use crate::ragdoll::Mode;
use crate::tune::{get, on, T};
use crate::vehicle::two_wheeled;
use crate::{hash32, push_ev, Game, MODEL_REC};
use rapier3d::prelude::*;

/// someone killed (person, the vehicle or -1); blood oozing from under someone lying still (person, how much 0 .. 1,
/// x, y, z in city coordinates, 1 killed)
pub const EV_KILLED: f32 = 12.0;
pub const EV_BLOOD: f32 = 13.0;
/// lying: the hips or the chest this low over the ground (m) is under a vehicle that drives over them
const UNDER: f32 = 0.45;
/// driven over at walking pace and more (m/s)
const OVER_V: f32 = 0.8;
/// still this long (s) before the blood comes
const STILL: f32 = 0.5;

impl Game {
    /// Person `k` struck by a vehicle going at `speed` (m/s, along the ground) by vehicle `by` (-1 none of the game's):
    /// killed by the odds (the top of this file), and bleeding when it was hard
    pub(crate) fn injure(&mut self, k: usize, speed: f32, by: i32) {
        if k as i32 == self.player {
            return;
        }
        let kmh = speed * 3.6;
        let odds = 1.0 / (1.0 + (-(kmh - get(T::KillAt)) / get(T::KillSpread).max(0.1)).exp());
        // (the same blow, the same end: the time and who, hashed)
        let roll = hash32((self.ph.time * 120.0) as u32 ^ (k as u32).wrapping_mul(0x9E37_79B9) ^ speed.to_bits()) as f32 / u32::MAX as f32;
        let blood = get(T::BloodAt);
        if let Some(Some(c)) = self.chars.get_mut(k) {
            if kmh > blood {
                c.bleed = c.bleed.max((0.3 + (kmh - blood) / 50.0).min(1.0));
            }
        }
        if roll < odds {
            self.kill(k, by);
        }
    }

    /// person `k` killed, by vehicle `by` (-1 none of the game's)
    pub(crate) fn kill(&mut self, k: usize, by: i32) {
        let Some(Some(c)) = self.chars.get_mut(k) else { return };
        if c.dead || k as i32 == self.player {
            return;
        }
        c.dead = true;
        c.bleed = c.bleed.max(0.6);
        if let Some(r) = c.ragdoll.as_mut() {
            r.dead = true;
        }
        push_ev(&mut self.ev, [EV_KILLED, k as f32, by as f32, 0.0, 0.0, 0.0, 0.0, 0.0]);
    }

    /// After the step: anyone lying on the ground a vehicle drives over (its footprint over their hips or chest, going
    /// at walking pace or more) is killed (kill.runOver) and bleeds; and someone bleeding who has come to rest bleeds
    /// out where they lie (EV_BLOOD)
    pub(crate) fn injuries(&mut self) {
        for k in 0..self.chars.len() {
            let Some(c) = self.chars[k].as_ref() else { continue };
            if c.state != State::Down || k as i32 == self.player {
                continue;
            }
            let Some(r) = c.ragdoll.as_ref() else { continue };
            let mode = r.mode;
            let lying = matches!(mode, Mode::Fall | Mode::Ground | Mode::Limp);
            let (hips, chest) = (self.ph.w.bodies[r.bodies[0]].translation(), self.ph.w.bodies[r.bodies[2]].translation());
            let ground = c.root.y;
            let (still, bleed, bled, dead) = (r.still, c.bleed, c.bled, c.dead);
            // run over
            if lying && (!dead || bleed < 1.0) && on(T::RunOver) && (hips.y - ground < UNDER || chest.y - ground < UNDER) {
                if let Some(by) = self.driven_over(&[hips, chest]) {
                    self.kill(k, by);
                    if let Some(Some(c)) = self.chars.get_mut(k) {
                        c.bleed = 1.0;
                    }
                }
            }
            // bled out where they lie
            if bleed > 0.0 && !bled && lying && still > STILL && mode != Mode::Fall {
                let at = (hips + chest) * 0.5;
                let (x, z) = ((at.x as f64 + self.ph.ox) as f32, (at.z as f64 - self.ph.oy) as f32);
                push_ev(&mut self.ev, [EV_BLOOD, k as f32, bleed, x, ground, z, dead as u32 as f32, 0.0]);
                if let Some(Some(c)) = self.chars.get_mut(k) {
                    c.bled = true;
                }
            }
        }
    }

    /// the vehicle (the game's slot, or -1 a street car) whose footprint is over any of `pts` while it moves, if any
    fn driven_over(&self, pts: &[Vector]) -> Option<i32> {
        let inside = |t: Vector, f: Vector, hl: f32, hw: f32| {
            pts.iter().any(|p| {
                let d = Vector::new(p.x - t.x, 0.0, p.z - t.z);
                let along = d.dot(f);
                let across = d.dot(Vector::new(-f.z, 0.0, f.x));
                along.abs() < hl && across.abs() < hw && p.y < t.y + UNDER + 0.3
            })
        };
        for (s, v) in self.vehicles.iter().enumerate() {
            let Some(v) = v else { continue };
            // (a bicycle's or an okada's weight is no one's death)
            // (nor a craft's: what lies in the water before her goes aside)
            if v.frozen || v.boat.is_some() || two_wheeled(v.role) || v.speed.abs() < OVER_V {
                continue;
            }
            let b = &self.ph.w.bodies[v.body];
            let m = &self.models[v.model as usize * MODEL_REC..];
            let f = b.rotation() * Vector::X;
            let f = Vector::new(f.x, 0.0, f.z).normalize_or(Vector::X);
            if inside(b.translation(), f, m[1] * 0.5 - 0.15, m[2] * 0.5 - 0.1) {
                return Some(s as i32);
            }
        }
        for k in 0..self.street_cars() {
            let Some((t, vel, (hl, hw))) = self.street_car(k) else { continue };
            let sp = vel.length();
            if sp < OVER_V || !inside(t, vel / sp, hl - 0.15, hw - 0.1) {
                continue;
            }
            return Some(-1);
        }
        None
    }
}
