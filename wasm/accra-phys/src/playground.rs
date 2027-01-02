// The physics' side of the editor's Playground window (src/editor/ui/Playground.tsx; the scenes themselves are set up
// by the game worker, src/workers/playground.ts): a test's car launched at a speed and held to it on a heading until
// its first hard contact, then braked or left to roll; walls; someone of the game's walking on their own; an okada with
// its rider on it; a bump as if the player had walked into someone; everything of the game's cleared; and what each
// person's body is doing, for the window's read-out. (Kobina, 26 Oct 2026: "let's build playgrounds for testing the
// human to human rage and crash impacts".)
//
// Cost: nothing unless the window uses it; an autopilot is a few multiplies a step for its car.
use crate::anim::{HAND_L, HAND_R};
use crate::character::State;
use crate::layout::*;
use crate::rage::EV_BUMP;
use crate::vehicle::Auto;
use crate::{push_ev, Game, MODEL_REC};
use rapier3d::prelude::*;
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
impl Game {
    /// `n` more of vehicle `slot`'s model stood to its right as it stands, `gap` metres between their sides (a row for an explosion to go along)
    pub fn pg_row(&mut self, slot: i32, n: u32, gap: f32) {
        let Some((body, m)) = self.veh(slot).map(|v| (v.body, v.model)) else { return };
        let (at, q) = { let b = &self.ph.w.bodies[body]; (b.translation(), *b.rotation()) };
        let (f, r) = (q * Vector::X, q * Vector::Z);
        let wide = self.models[m as usize * MODEL_REC + 2] + gap;
        for k in 1..=n.min(8) {
            let p = at + Vector::new(r.x, 0.0, r.z).normalize_or(Vector::Z) * wide * k as f32;
            self.vehicle_spawn(m, p.x as f64 + self.ph.ox, p.y as f64, p.z as f64 - self.ph.oy, std::f32::consts::FRAC_PI_2 - (-f.z).atan2(f.x));
        }
    }
    /// Vehicle `slot` set going at `speed` (m/s) the way it faces; `hold`: an autopilot holds that speed and way until
    /// its first hard contact, after which it brakes (`brake_after`) or rolls on. False when there is no such vehicle.
    pub fn pg_launch(&mut self, slot: i32, speed: f32, hold: bool, brake_after: bool) -> bool {
        let Some(Some(v)) = self.vehicles.get_mut(slot.max(0) as usize).filter(|_| slot >= 0) else { return false };
        let Some(b) = self.ph.w.bodies.get_mut(v.body) else { return false };
        let f = b.rotation() * Vector::X;
        let way = Vector::new(f.x, 0.0, f.z).normalize_or(Vector::X);
        b.set_linvel(way * speed, true);
        b.set_angvel(Vector::ZERO, true);
        v.vel_before = way * speed;
        v.ang_before = Vector::ZERO;
        v.gear = 1;
        v.auto = hold.then_some(Auto { speed, way, brake_after });
        v.free = !hold;
        true
    }

    /// a fixed wall for a test: its middle at a city point (three.js x, y, z), half extents (along its length, up,
    /// across), turned `heading` (clockwise from north, rad)
    #[allow(clippy::too_many_arguments)]
    pub fn pg_wall(&mut self, x: f64, y: f64, z: f64, hx: f32, hy: f32, hz: f32, heading: f32) {
        let at = self.ph.to_phys(x, -z, y);
        self.props.wall(&mut self.ph, at, Vector::new(hx, hy, hz), std::f32::consts::FRAC_PI_2 - heading);
    }

    /// Everything of the game's gone but the player (and, `keep_vehicle`, what they drive): its vehicles, its people,
    /// what lies loose, the walls
    pub fn pg_clear(&mut self, keep_vehicle: bool) {
        for s in 0..VEH_CAP {
            if keep_vehicle && s as i32 == self.possessed {
                continue;
            }
            self.vehicle_remove(s as u32);
        }
        for k in 0..CHR_CAP {
            if k as i32 == self.player {
                continue;
            }
            if let Some(mut c) = self.chars[k].take() {
                c.remove(&mut self.ph);
            }
        }
        self.props.clear(&mut self.ph);
        self.boulder_gone();
    }

    /// person `slot` walks on their own at `speed` (m/s) the way `heading` (clockwise from north, rad); 0 stands. Not
    /// the player.
    pub fn char_stroll(&mut self, slot: i32, heading: f32, speed: f32) -> bool {
        if slot < 0 || slot == self.player {
            return false;
        }
        let Some(Some(c)) = self.chars.get_mut(slot as usize) else { return false };
        // (north is -z: heading h along the ground is (sin h, -cos h))
        c.stroll = Vector::new(heading.sin(), 0.0, -heading.cos()) * speed;
        true
    }

    /// person `slot`, down, falling from now on: no balance to stand it out (a test's limp drop)
    /// (a check) the player at the wheel of what they drive: how far each hand (left, right) is from where it holds the
    /// model's steering wheel turned as it is now, in scratch 0 .. 1 (m); false where there is no wheel or nobody at it
    pub fn pg_rim_gap(&mut self) -> bool {
        let Some(Some(v)) = self.vehicles.get(self.possessed.max(0) as usize).filter(|_| self.possessed >= 0) else { return false };
        let Some((c0, n, r)) = self.steering(v.model) else { return false };
        let Some(Some(c)) = self.chars.get(self.player.max(0) as usize).filter(|_| self.player >= 0) else { return false };
        let b = &self.ph.w.bodies[v.body];
        let want = crate::board::rim_hands(c0, n, r, v.steer).map(|h| b.translation() + b.rotation() * h);
        let turn = Rotation::from_rotation_y(c.yaw);
        for (k, bone) in [crate::anim::HAND_L, crate::anim::HAND_R].into_iter().enumerate() {
            self.scratch[k] = (c.root + turn * c.pose.pos[bone] - want[k]).length() as f64;
        }
        true
    }

    /// (a check) on a bicycle: how far each ankle and wrist is from where ride.rs put it (left foot, right, left hand,
    /// right; m) in scratch 0 .. 3, the bike's lean (rad) and its cranks' angle in 4 and 5; false when not on one
    pub fn pg_ride_gap(&mut self) -> bool {
        let Some(Some(v)) = self.vehicles.get(self.possessed.max(0) as usize).filter(|_| self.possessed >= 0) else { return false };
        if v.role != crate::vehicle::ROLE_BIKE && v.role != crate::vehicle::ROLE_QUAD {
            return false;
        }
        let (lean, crank) = (v.lean, v.crank);
        let Some(Some(c)) = self.chars.get(self.player.max(0) as usize).filter(|_| self.player >= 0) else { return false };
        let turn = Rotation::from_rotation_y(c.yaw);
        for (k, bone) in [crate::anim::FOOT_L, crate::anim::FOOT_R, crate::anim::HAND_L, crate::anim::HAND_R].into_iter().enumerate() {
            self.scratch[k] = (c.root + turn * c.pose.pos[bone] - self.ride.want[k]).length() as f64;
        }
        self.scratch[4] = lean as f64;
        self.scratch[5] = crank as f64;
        // (the trunk's lean forward from upright, rad: the chest over the hips in the rider's own frame, +z forward)
        let d = c.pose.pos[crate::anim::CHEST] - c.pose.pos[crate::anim::HIPS];
        self.scratch[6] = d.z.atan2(d.y) as f64;
        self.scratch[7] = self.ride.lean as f64;
        true
    }

    /// (a check) vehicle `slot` held still far from the focus (traffic.rs park_far)
    pub fn vehicle_frozen(&self, slot: i32) -> bool {
        self.vehicles.get(slot.max(0) as usize).and_then(|v| v.as_ref()).is_some_and(|v| v.frozen)
    }

    pub fn char_fall(&mut self, slot: i32) -> bool {
        let Some(Some(c)) = self.chars.get_mut(slot.max(0) as usize).filter(|_| slot >= 0) else { return false };
        let Some(r) = c.ragdoll.as_mut() else { return false };
        r.fall_now();
        true
    }

    /// okada `slot` with its rider on it (the model's own: thrown off by a hard hit), or not
    pub fn vehicle_rider(&mut self, slot: i32, on: bool) {
        if let Some(Some(v)) = self.vehicles.get_mut(slot.max(0) as usize).filter(|_| slot >= 0) {
            v.rider = on;
        }
    }

    /// person `slot` bumped as if the player had walked into them at `speed` (m/s): the event the graphs answer
    pub fn pg_bump(&mut self, slot: i32, speed: f32) -> bool {
        if slot < 0 || slot == self.player || !self.chars.get(slot as usize).is_some_and(|c| c.is_some()) {
            return false;
        }
        push_ev(&mut self.ev, [EV_BUMP, slot as f32, self.player as f32, speed, 0.0, 0.0, 0.0, 0.0]);
        true
    }

    /// A ladder to climb (the moves kit's): its foot at a city point (three.js x, y, z), climbed facing `heading` (clockwise
    /// from north, rad), leaning `lean` from upright (rad), its top `h` over its foot
    pub fn pg_ladder(&mut self, x: f64, y: f64, z: f64, heading: f32, lean: f32, h: f32) {
        let at = self.ph.to_phys(x, -z, y);
        if let Some(k) = self.anim.as_mut().and_then(|a| a.kit.as_mut()) {
            k.ladders.push(crate::character::traverse::Ladder { at, dir: std::f32::consts::PI - heading, lean, h });
        }
    }

    /// the moves kit's ladders gone
    pub fn pg_ladders_clear(&mut self) {
        if let Some(k) = self.anim.as_mut().and_then(|a| a.kit.as_mut()) {
            k.ladders.clear();
        }
    }

    /// how person `slot` walks: 0 as everyone, 1 old and slow, 2 a shuffle, 3 with a stick, 4 with a walking frame
    pub fn char_style(&mut self, slot: i32, style: u32) -> bool {
        let Some(Some(c)) = self.chars.get_mut(slot.max(0) as usize).filter(|_| slot >= 0) else { return false };
        c.trav.style = (style as u8).min(crate::character::traverse::STYLES - 1);
        // (an old person stands as their own standing clip does)
        c.reset_stance();
        true
    }

    /// person `slot` made to do one of the kit's: 0 crouch, 1 stand up, 2 squat, 3 jump (or go over what is ahead), 4 dive
    pub fn char_do(&mut self, slot: i32, what: u32) -> bool {
        let Some(a) = self.anim.as_ref().filter(|a| a.kit.is_some()) else { return false };
        let Some(Some(c)) = self.chars.get_mut(slot.max(0) as usize).filter(|_| slot >= 0) else { return false };
        let want = c.stroll;
        match what {
            0 => c.trav.crouch = c.grounded,
            1 => { c.stand(&self.ph); c.squat(false); }
            2 => c.squat(true),
            3 => c.spring(&self.ph, a, want),
            _ => c.dive(&self.ph, a, want),
        }
        true
    }

    /// person `slot` shows clip `id` of the kit where they stand, from `frame` at `rate` (0: held there); -1: no more
    pub fn char_show(&mut self, slot: i32, id: i32, frame: f32, rate: f32) -> bool {
        let Some(a) = self.anim.as_ref().filter(|a| a.kit.is_some()) else { return false };
        let Some(Some(c)) = self.chars.get_mut(slot.max(0) as usize).filter(|_| slot >= 0) else { return false };
        c.show(a, id, frame, rate);
        true
    }

    /// what person `slot` is doing of the kit's (character/traverse.rs state), with in scratch 0 the clip, 1 its frame (a
    /// climber's height), 2 how they walk, 3 .. 6 what the last jump press found ahead (how far, how high, how deep, the
    /// ground past it; -1 nothing), 7 .. 12 where their wrists rest in their own skeleton (left, right: what the page hangs
    /// a stick or a frame from)
    pub fn char_doing(&mut self, slot: i32) -> i32 {
        let Some(c) = (if slot < 0 { None } else { self.chars.get(slot as usize).and_then(|c| c.as_ref()) }) else { return -1 };
        let (s, id, f) = c.trav.state();
        let (style, found) = (c.trav.style, c.trav.found);
        self.scratch[0] = id as f64;
        self.scratch[1] = f as f64;
        self.scratch[2] = style as f64;
        for k in 0..4 {
            self.scratch[3 + k] = found[k] as f64;
        }
        if let Some(a) = self.anim.as_ref() {
            let h = &a.heads[c.skel.min(a.heads.len() - 1)];
            for (k, b) in [HAND_L, HAND_R].into_iter().enumerate() {
                for (i, v) in [h[b].x, h[b].y, h[b].z].into_iter().enumerate() {
                    self.scratch[7 + k * 3 + i] = v as f64;
                }
            }
        }
        s
    }

    /// What person `slot`'s body is doing (character.rs mode: 0 on its feet ... 7 at the wheel; -1 nobody there), with
    /// in scratch 0 .. 2 its hips (city x, y, z), 3 the hips' height over the ground, 4 their speed (m/s), 5 seconds in
    /// this, 6 the gesture it plays (its clip, -1 none), 7 the vehicle that knocked it down (-1 none)
    pub fn char_info(&mut self, slot: i32) -> i32 {
        let Some(c) = (if slot < 0 { None } else { self.chars.get(slot as usize).and_then(|c| c.as_ref()) }) else { return -1 };
        let (mode, secs) = c.mode();
        let (hips, vel) = match &c.ragdoll {
            Some(r) => { let b = &self.ph.w.bodies[r.bodies[0]]; (b.translation(), b.linvel()) }
            None => (c.root + Rotation::from_rotation_y(c.yaw) * c.pose.pos[crate::anim::HIPS], c.vel),
        };
        let ground = if c.state == State::Down { c.root.y } else { c.pos.y };
        let (gesture, by) = (c.gesture.as_ref().map(|g| g.clip as f64).unwrap_or(-1.0), c.hit_by as f64);
        self.put(hips);
        self.scratch[3] = (hips.y - ground) as f64;
        self.scratch[4] = vel.length() as f64;
        self.scratch[5] = secs as f64;
        self.scratch[6] = gesture;
        self.scratch[7] = by;
        mode
    }
}
