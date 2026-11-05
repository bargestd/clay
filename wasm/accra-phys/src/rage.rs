// Road rage (Kobina, 25 Oct 2026: "we'll need road rage animations: 1. drivers with humans (char and NPC) 2. human and
// humans"). The physics notices; the graphs decide (src/game/graphs/road.rage.graph.json):
//
// - a near miss: a vehicle going faster than rage.fast past someone on their feet within rage.close of its side, not touching
//   them. The game's people (the player on foot, people it has taken) by the game's vehicles and the street's cars; the
//   street's people by the player's vehicle, whom the game takes to react (traffic.rs: handed back once they have);
// - a bump: the player on foot pushing into someone (one of the game's, or of the street's, taken for it);
// - and the gestures the graphs play in answer (gesture.rs, character.rs), with the player at the wheel drawn there
//   (Character::sit) so a driver's rage shows.
//
// Cost (perf-gate): a look every EVERY steps (30 a second): the game's people (at most 8) against its vehicles (16) and
// the street's cars near (32), a handful of multiplies each; the player's vehicle against the street's people near (24);
// the player against people within a metre. Nothing allocated.
use crate::anim::NB;
use crate::character::State;
use crate::gesture::{near_miss, Gesture, Move};
use crate::layout::*;
use crate::tune::{get, on, T};
use crate::vehicle::two_wheeled;
use crate::{push_ev, Game, MODEL_REC};
use rapier3d::prelude::*;
use wasm_bindgen::prelude::*;

/// a near miss: someone nearly hit (person, the vehicle or -1 for a car of the street's, its speed m/s, where it was:
/// city x, y, z, how far it passed from them m)
pub const EV_NEARMISS: f32 = 9.0;
/// a bump: someone bumped into (person, by whom, how fast they came m/s)
pub const EV_BUMP: f32 = 10.0;

/// near misses and bumps are looked for every this many steps
const EVERY: u32 = 4;
// A near miss: a vehicle passing faster than rage.fast (6 m/s, 22 km/h) within rage.close (1.5 m) of someone's side;
// not again for that person for rage.cool (4 s), nor a street person taken for one. A bump: the player pushing into
// someone faster than rage.bumpV (0.8 m/s: a walk) within rage.bumpR (0.85 m) between their middles; not again for
// rage.bumpCool (1.2 s): a second bump soon after is the one that starts a fight. Someone raged at who gets further than
// rage.leave (5 m) is let go. Tunables (tune.rs).
/// people slots kept free for the people vehicles knock over (a street person is not taken to rage into the last ones)
const KEEP_FREE: usize = 2;

#[derive(Default)]
pub struct Rage {
    /// by person slot: no near miss before, no bump before (physics seconds)
    near: [f64; CHR_CAP],
    bump: [f64; CHR_CAP],
    /// street people (their key) lately taken to rage, and until when they are left alone
    street: [(u32, f64); 8],
    at: usize,
    tick: u32,
    /// the watch runs once the road-rage pack is in (set_rage; Quality.gameRage)
    on: bool,
}

impl Rage {
    fn cooled(&self, key: u32, now: f64) -> bool {
        self.street.iter().any(|&(k, t)| k == key && now < t)
    }
    fn cool(&mut self, key: u32, until: f64) {
        self.street[self.at] = (key, until);
        self.at = (self.at + 1) % self.street.len();
    }
}

#[wasm_bindgen]
impl Game {
    /// How the road-rage pack's clips play (rage.json, src/workers/game.worker.ts): per clip 22 numbers, its index in
    /// the game's clips, whole (1), seated (1), a still pose's seconds held, then its path (nine x, z points).
    pub fn set_rage(&mut self, meta: &[f32]) {
        if self.anim.is_none() {
            return;
        }
        self.rage.on = true;
        self.set_clip_moves(meta);
    }

    /// How a pack's clips play as moves of the whole body or gestures (rage.json, moves.json): per clip 22 numbers as
    /// set_rage takes them
    pub fn set_clip_moves(&mut self, meta: &[f32]) {
        let Some(a) = self.anim.as_mut() else { return };
        a.moves.resize(a.clips.len(), Move::default());
        for r in meta.chunks_exact(22) {
            let Some(m) = a.moves.get_mut(r[0] as usize) else { continue };
            let mut path = [0.0; 18];
            path.copy_from_slice(&r[4..22]);
            *m = Move { whole: r[1] > 0.5, seated: r[2] > 0.5, hold: r[3], path };
        }
    }

    /// the pose at the wheel (vehicles.json driver.poses.rig: the drivers' own, tools/npc/cabin.py), the rig's 18
    /// skinning matrices by rows with the hips' joint at the origin
    pub fn set_seat_pose(&mut self, m: &[f32]) {
        let Some(a) = self.anim.as_ref() else { return };
        if m.len() >= NB * 12 {
            self.seat = Some(a.local_of(m));
        }
    }

    /// Person `slot` plays clip `clip` (the game's clips: people.json's, then rage.json's) for `secs` (0: once, its
    /// own length), turning to face a city point (x, y, z) when `aim`; `queue`: after the one it plays. False when there
    /// is no such person, or they are down.
    pub fn char_gesture(&mut self, slot: i32, clip: u32, secs: f32, x: f64, y: f64, z: f64, aim: bool, queue: bool) -> bool {
        let Some(a) = self.anim.as_ref() else { return false };
        if slot < 0 || clip as usize >= a.clips.len() {
            return false;
        }
        let at = aim.then(|| self.ph.to_phys(x, -z, y));
        // (aimed at someone of the game's, it follows them: whoever stands within a metre of the place, or the player's
        // vehicle there)
        let who = at.map(|p| self.person_at(p, slot)).unwrap_or(-1);
        let Some(Some(c)) = self.chars.get_mut(slot as usize) else { return false };
        if c.state == State::Down {
            return false;
        }
        let mut g = Gesture::new(a, clip as usize, secs, at);
        g.who = who;
        c.play(g, queue);
        true
    }

    pub fn char_gesturing(&self, slot: i32) -> bool {
        slot >= 0 && self.chars.get(slot as usize).and_then(|c| c.as_ref()).is_some_and(|c| c.gesturing())
    }

    /// The person nearest `slot` within `radius` (m) in front of them, on their feet: one of the game's, or one of the
    /// street's, whom the game takes (handed back once they have stood a while). -1: nobody.
    pub fn person_near(&mut self, slot: i32, radius: f32) -> i32 {
        let Some(me) = (if slot < 0 { None } else { self.chars.get(slot as usize).and_then(|c| c.as_ref()) }) else { return -1 };
        let (at, fwd) = (me.pos, Vector::new(me.heading.sin(), 0.0, me.heading.cos()));
        let ahead = |p: Vector| {
            let d = Vector::new(p.x - at.x, 0.0, p.z - at.z);
            let l = d.length();
            (l < radius && (p.y - at.y).abs() < 1.5 && (l < 0.3 || d.dot(fwd) > 0.3 * l)).then_some(l)
        };
        let mut best = (-1i32, f32::MAX, false);
        for (k, c) in self.chars.iter().enumerate() {
            let Some(c) = c else { continue };
            if k as i32 == slot || !matches!(c.state, State::Animated | State::GettingUp) {
                continue;
            }
            if let Some(l) = ahead(c.pos).filter(|&l| l < best.1) {
                best = (k as i32, l, false);
            }
        }
        for w in 0..self.street_walkers() {
            let Some((feet, _, _)) = self.street_walker(w) else { continue };
            if let Some(l) = ahead(feet).filter(|&l| l < best.1) {
                best = (w as i32, l, true);
            }
        }
        if best.2 {
            return self.take_person_standing(best.0 as usize).map(|s| s as i32).unwrap_or(-1);
        }
        best.0
    }
}

impl Game {
    /// where person `k` is (physics): at the wheel, where their vehicle is
    fn person_pos(&self, k: usize) -> Option<Vector> {
        let c = self.chars.get(k)?.as_ref()?;
        if c.state == State::Seated && k as i32 == self.player && self.possessed >= 0 {
            let v = self.vehicles.get(self.possessed as usize)?.as_ref()?;
            return Some(self.ph.w.bodies[v.body].translation());
        }
        Some(match &c.ragdoll {
            Some(r) => self.ph.w.bodies[r.bodies[0]].translation(),
            None => c.pos,
        })
    }

    /// the person of the game's (not `me`) standing within a metre of `p`, or at the wheel of a vehicle within its
    /// length of it; -1: nobody
    fn person_at(&self, p: Vector, me: i32) -> i32 {
        let mut best = (-1, 1.0f32);
        for k in 0..CHR_CAP {
            if k as i32 == me {
                continue;
            }
            let Some(at) = self.person_pos(k) else { continue };
            let seated = self.chars[k].as_ref().is_some_and(|c| c.state == State::Seated);
            let d = Vector::new(at.x - p.x, 0.0, at.z - p.z).length() / if seated { 3.0 } else { 1.0 };
            if d < best.1 {
                best = (k as i32, d);
            }
        }
        best.0
    }

    /// Every step: a gesture aimed at someone keeps facing them, and ends (with whatever was to follow it at them) once
    /// they are further than rage.leave away. (Kobina, 25 Oct 2026: "after bumping into the NPCs and they starting a rage
    /// with me they still act like they're attacking me when I leave their presence": they raged on at the place the
    /// player had stood, for as long as the graph's clips ran.)
    pub(crate) fn rage_follow(&mut self) {
        for k in 0..CHR_CAP {
            let Some(who) = self.chars[k].as_ref().and_then(|c| c.gesture.as_ref()).map(|g| g.who).filter(|&w| w >= 0) else { continue };
            let there = self.person_pos(who as usize);
            let Some(c) = self.chars[k].as_mut() else { continue };
            let gone = there.is_none_or(|p| Vector::new(p.x - c.pos.x, 0.0, p.z - c.pos.z).length() > get(T::Leave));
            if let Some(g) = c.gesture.as_mut() {
                if gone {
                    g.stop();
                } else {
                    g.at = there;
                }
            }
            if gone && c.queued.is_some_and(|q| q.who == who) {
                c.queued = None;
            }
        }
    }

    /// After the step: the player at the wheel of a car drawn in its seat (the drivers' pose, a gesture over it)
    pub(crate) fn seat_people(&mut self) {
        let (Some(a), Some(seat)) = (self.anim.as_ref(), self.seat.as_ref()) else { return };
        if self.possessed < 0 || self.player < 0 {
            return;
        }
        let Some(Some(v)) = self.vehicles.get(self.possessed as usize) else { return };
        let m = &self.models[v.model as usize * MODEL_REC..(v.model as usize + 1) * MODEL_REC];
        // (an okada's rider is its own, a bicycle's rider is drawn on it by ride.rs; a model with no seat has nobody drawn)
        if two_wheeled(v.role) || m[11] < 0.5 {
            return;
        }
        let b = &self.ph.w.bodies[v.body];
        let hip = b.translation() + b.rotation() * Vector::new(m[8], m[9], m[10]);
        // (the model's +Z forward is the vehicle's +X)
        let turn = *b.rotation() * Rotation::from_rotation_y(std::f32::consts::FRAC_PI_2);
        // (the hands on the model's own steering wheel, turning it as the wheels are turned: Kobina, 31 Oct 2026, "use the
        // steering position to pose the drivers in cars including me ... I want the driver hands to be steering")
        let hands = self.steering(v.model).map(|(c, n, r)| crate::board::rim_hands(c, n, r, v.steer).map(|h| b.translation() + b.rotation() * h));
        if let Some(Some(c)) = self.chars.get_mut(self.player as usize) {
            if c.state == State::Seated {
                c.sit(a, seat, hip, turn);
                if let Some([l, r]) = hands {
                    c.reach(false, l, 1.0);
                    c.reach(true, r, 1.0);
                }
            }
        }
    }

    /// After the step, every EVERY: near misses and bumps (the top of this file)
    pub(crate) fn rage_watch(&mut self) {
        self.rage.tick = self.rage.tick.wrapping_add(1);
        if self.rage.tick % EVERY != 0 || !self.rage.on || !on(T::RageOn) || self.anim.is_none() {
            return;
        }
        let now = self.ph.time;
        // the game's people on their feet, passed by the game's vehicles and the street's cars
        for k in 0..CHR_CAP {
            let Some(c) = self.chars[k].as_ref() else { continue };
            if c.state != State::Animated || now < self.rage.near[k] {
                continue;
            }
            let me = c.pos;
            let mut best: Option<(i32, Vector, f32, f32)> = None;
            for (s, v) in self.vehicles.iter().enumerate() {
                let Some(v) = v else { continue };
                let b = &self.ph.w.bodies[v.body];
                let m = &self.models[v.model as usize * MODEL_REC..];
                if let Some(gap) = near_miss(me, b.translation(), b.linvel(), (m[1] * 0.5, m[2] * 0.5), get(T::NearClose), get(T::NearFast)) {
                    if best.is_none_or(|x| gap < x.3) {
                        best = Some((s as i32, b.translation(), b.linvel().length(), gap));
                    }
                }
            }
            for s in 0..self.street_cars() {
                let Some((at, vel, half)) = self.street_car(s) else { continue };
                if let Some(gap) = near_miss(me, at, vel, half, get(T::NearClose), get(T::NearFast)) {
                    if best.is_none_or(|x| gap < x.3) {
                        best = Some((-1, at, vel.length(), gap));
                    }
                }
            }
            if let Some((vs, at, speed, gap)) = best {
                self.rage.near[k] = now + get(T::NearCool) as f64;
                let (x, z) = ((at.x as f64 + self.ph.ox) as f32, (at.z as f64 - self.ph.oy) as f32);
                push_ev(&mut self.ev, [EV_NEARMISS, k as f32, vs as f32, speed, x, at.y, z, gap]);
            }
        }
        // the street's people, passed by the player's vehicle: the game takes one a look to react
        let mine = self.vehicles.get(self.possessed.max(0) as usize).and_then(|v| v.as_ref()).filter(|_| self.possessed >= 0).map(|v| {
            let b = &self.ph.w.bodies[v.body];
            let m = &self.models[v.model as usize * MODEL_REC..];
            (b.translation(), b.linvel(), (m[1] * 0.5, m[2] * 0.5))
        });
        if let Some((at, vel, half)) = mine {
            let free = self.chars.iter().filter(|c| c.is_none()).count();
            if vel.length() >= get(T::NearFast) && free > KEEP_FREE {
                for w in 0..self.street_walkers() {
                    let Some((feet, _, key)) = self.street_walker(w) else { continue };
                    if self.rage.cooled(key, now) {
                        continue;
                    }
                    let Some(gap) = near_miss(feet, at, vel, half, get(T::NearClose), get(T::NearFast)) else { continue };
                    let Some(slot) = self.take_person_standing(w) else { break };
                    self.rage.near[slot] = now + get(T::NearCool) as f64;
                    self.rage.bump[slot] = 0.0;
                    self.rage.cool(key, now + get(T::NearCool) as f64 * 2.0);
                    let (x, z) = ((at.x as f64 + self.ph.ox) as f32, (at.z as f64 - self.ph.oy) as f32);
                    push_ev(&mut self.ev, [EV_NEARMISS, slot as f32, self.possessed as f32, vel.length(), x, at.y, z, gap]);
                    break;
                }
            }
        }
        // the player on foot pushing into someone
        let Some(me) = self.chars.get(self.player.max(0) as usize).and_then(|c| c.as_ref()).filter(|_| self.player >= 0 && self.possessed < 0) else { return };
        let push = Vector::new(me.asked.x, 0.0, me.asked.z);
        if me.state != State::Animated || push.length() < get(T::BumpV) {
            return;
        }
        let (at, dir, speed) = (me.pos, push.normalize(), push.length());
        let into = |p: Vector| {
            let d = Vector::new(p.x - at.x, 0.0, p.z - at.z);
            d.length() < get(T::BumpR) && (p.y - at.y).abs() < 1.0 && d.dot(dir) > 0.5 * d.length()
        };
        for k in 0..CHR_CAP {
            if k as i32 == self.player || now < self.rage.bump[k] {
                continue;
            }
            let Some(c) = self.chars[k].as_ref() else { continue };
            if matches!(c.state, State::Animated | State::GettingUp) && into(c.pos) {
                self.rage.bump[k] = now + get(T::BumpCool) as f64;
                push_ev(&mut self.ev, [EV_BUMP, k as f32, self.player as f32, speed, 0.0, 0.0, 0.0, 0.0]);
                return;
            }
        }
        if self.chars.iter().filter(|c| c.is_none()).count() <= KEEP_FREE {
            return;
        }
        for w in 0..self.street_walkers() {
            let Some((feet, _, key)) = self.street_walker(w) else { continue };
            if self.rage.cooled(key, now) || !into(feet) {
                continue;
            }
            let Some(slot) = self.take_person_standing(w) else { return };
            self.rage.near[slot] = 0.0;
            self.rage.bump[slot] = now + get(T::BumpCool) as f64;
            self.rage.cool(key, now + get(T::NearCool) as f64 * 2.0);
            push_ev(&mut self.ev, [EV_BUMP, slot as f32, self.player as f32, speed, 0.0, 0.0, 0.0, 0.0]);
            return;
        }
    }
}
