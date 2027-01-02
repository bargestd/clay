//! The game's people and cars with the water (character/swim.rs, craft_ride.rs): what a step of the game asks and tells. A few calls from lib.rs `step`.
use crate::character::swim::{Ask, Bound, Doing, CLIPS};
use crate::character::State;
use crate::layout::*;
use crate::{Game, stamina};
use accra_sea::craft_table as table;
use rapier3d::prelude::*;
use wasm_bindgen::prelude::*;

/// how fast a craft runs at somebody to knock them under, m/s
const HULL: f32 = 2.5;
/// how long they swim after one that drifts off before they give it up, s
const BOUND: f32 = 20.0;
/// how far off they see a craft to swim to (m)
const SWIMS_TO: f32 = 9.0;

/// Where a jet ski is held at her stern, and the way out from there (her axes): by the very edge of her swim board. The table's hold is 0.3 m in on it, and
/// legs hung from there went down through it
fn astern(she: &table::Kind) -> Option<(Vector, Vector)> {
    let k = she.climbs.first()?;
    Some((Vector::new(0.1 - she.long * 0.5, k.hold[1] - 0.03, k.hold[2]), Vector::new(-k.into[0], 0.0, -k.into[1])))
}

impl Game {
    /// Before the people's step: the water where each of them is, and what the player asks of the swimmer
    pub(crate) fn people_wet(&mut self, view: Vector, across: f32, ahead: f32, held: u32, pressed: u32) {
        if !self.water.any() {
            return;
        }
        let (ox, oz) = (self.ph.ox, self.ph.oy);
        for (i, c) in self.chars.iter_mut().enumerate() {
            let Some(c) = c.as_mut() else { continue };
            if c.state == State::Seated {
                continue;
            }
            // (at the hips, once the body lies in it)
            let p = match (&c.ragdoll, c.swim.on()) {
                (Some(r), _) => self.ph.w.bodies[r.bodies[0]].translation(),
                (_, true) => c.swim.p,
                _ => c.pos,
            };
            c.swim.wet = self.water.at(&self.ph, p.x as f64 + ox, p.z as f64 - oz);
            if i as i32 == self.player {
                let fast = held & B_SPRINT != 0 && self.stamina.level > 1;
                c.swim.ask = Ask { view, ahead, across, fast, slow: held & B_WALK != 0 || self.stamina.level == 0, up: held & B_JUMP != 0, up_now: pressed & B_JUMP != 0,
                    down: held & B_CROUCH != 0, down_now: pressed & B_CROUCH != 0, on: true };
                let ski = self.craft0.wrapping_add(table::JET);
                c.swim.stern = self.vehicles.iter().enumerate().filter(|_| c.swim.on()).find_map(|(i, v)| {
                    let v = v.as_ref().filter(|v| v.model == ski)?;
                    let (at, n) = astern(v.boat.as_ref()?.k)?;
                    let far = self.ph.w.bodies.get(v.body)?.translation() - c.swim.p;
                    (far.length() < 3.5).then_some((v.body, at, n, i as i32))
                });
            }
        }
        self.edge_of();
    }

    /// how far off her side F finds a craft (m): the way they walk to one on the sand; from the water they swim to her, and a wave takes them metres apart
    pub(crate) fn swims_to(&self, walked: f32) -> f32 {
        let swims = self.chars.get(self.player.max(0) as usize).and_then(|c| c.as_ref()).is_some_and(|c| self.player >= 0 && c.swim.on());
        if swims { walked.max(SWIMS_TO) } else { walked }
    }

    /// F at a craft by someone who swims: they swim to her, take hold of her and climb in. False when the player is not swimming
    pub(crate) fn swim_to(&mut self, slot: usize) -> bool {
        let Some(c) = self.chars.get_mut(self.player.max(0) as usize).and_then(|c| c.as_mut()).filter(|c| self.player >= 0 && c.state == State::Animated && c.swim.on()) else { return false };
        c.swim.bound = Some(Bound { slot, t: 0.0, at: f32::NAN, near: false });
        true
    }

    /// Which way they swim to the craft they are bound for (m/s along the water; None: for none). A direction held gives it up, as it does on the way to a car
    pub(crate) fn swim_want(&mut self, moving: bool) -> Option<Vector> {
        let c = self.chars.get_mut(self.player.max(0) as usize)?.as_mut()?;
        let mut b = c.swim.bound?;
        let her = self.vehicles.get(b.slot).and_then(|v| v.as_ref()).and_then(|v| Some((v.boat.as_ref()?.k, v.model - self.craft0, self.ph.w.bodies.get(v.body)?.position())));
        let (Some((k, kind, pose)), false) = (her, moving || b.t > BOUND || c.state != State::Animated || !c.swim.on()) else {
            c.swim.bound = None;
            return None;
        };
        // (up from under water first; hanging on her, up at once)
        c.swim.ask.up |= matches!(c.swim.doing, Doing::Under | Doing::Stand);
        c.swim.ask.up_now |= matches!(c.swim.doing, Doing::Hold(_));
        c.swim.ask.fast = self.stamina.level > 0;
        c.swim.ask.ahead = 0.0;
        // (at the middle of her abreast of them, or of her end; an open one's where there is room to come down inside, seen as they set out and when near)
        let (me, p) = (c.hips(), pose.inverse_transform_point(c.hips()));
        let near = p.z.abs() < 2.5;
        if b.at.is_nan() || near && !b.near {
            let x = p.x.clamp(-k.long * 0.36, k.long * 0.36);
            b.at = if k.open { crate::craft_ride::comes_down(kind, k, x, if p.z < 0.0 { -1.0 } else { 1.0 }).0.x } else { x };
        }
        (b.t, b.near) = (b.t + crate::world::DT, near);
        c.swim.bound = Some(b);
        // (abreast of that place first, then straight at her)
        let out = if (p.x - b.at).abs() > 0.2 && p.z.abs() > k.section(b.at).half { (k.section(b.at).half + 0.55) * p.z.signum() } else { 0.0 };
        let to = pose.transform_point(Vector::new(b.at, 0.0, out)) - me;
        Some(Vector::new(to.x, 0.0, to.z).normalize_or(Vector::X) * 1.6)
    }

    /// which craft an edge taken hold of is, and round to a jet ski's stern
    fn edge_of(&mut self) {
        for c in self.chars.iter_mut().flatten() {
            let Doing::Hold(e) = &mut c.swim.doing else { continue };
            if e.craft != -1 {
                continue;
            }
            e.craft = -2;
            let Some((slot, v)) = self.vehicles.iter().enumerate().find_map(|(i, v)| Some((i, v.as_ref()?)).filter(|v| Some(v.1.body) == e.body)) else { continue };
            let Some(b) = v.boat.as_ref() else { continue };
            e.craft = slot as i32;
            if v.model == self.craft0.wrapping_add(table::JET) {
                if let Some((at, n)) = astern(b.k) {
                    (e.at, e.n, e.round) = (at, n, true);
                }
            }
        }
    }

    /// After it: over her side by now, a craft has them (craft_ride.rs)
    pub(crate) fn people_board(&mut self) {
        let Some(slot) = self.chars.get(self.player.max(0) as usize).and_then(|c| c.as_ref()).filter(|_| self.player >= 0).map(|c| c.swim.board).filter(|b| *b >= 0) else { return };
        let went = self.craft_board(self.player, slot, -1, true);
        if let Some(Some(c)) = self.chars.get_mut(self.player as usize) {
            c.swim.board = -1;
            if !went {
                // (no room for them: over her side all the same, on their feet)
                if let Doing::Climb(e, _) = &mut c.swim.doing { e.craft = -2; }
            }
        }
    }

    /// How fast vehicle `vs`, going `vel`, comes at person `k`. A craft lifts and swings with every wave, and whoever swims beside her does too: she knocks
    /// them only by running at them, faster than they go themselves, and never who holds on to her or climbs in (None: no blow at all)
    pub(crate) fn hull_hit(&self, k: usize, vs: i32, vel: Vector) -> Option<Vector> {
        let Some(v) = self.vehicles.get(vs.max(0) as usize).and_then(|v| v.as_ref()).filter(|v| vs >= 0 && v.boat.is_some()) else { return Some(vel) };
        let c = self.chars.get(k)?.as_ref()?;
        if c.held().is_some_and(|e| e.body == Some(v.body)) {
            return None;
        }
        let own = if c.swim.on() { c.swim.v + c.swim.carried } else { c.vel };
        let at = (vel - own).with_y(0.0);
        (at.length() > HULL).then_some(at)
    }

    /// what the player does in the water costs them, and wets them
    pub(crate) fn player_effort(&mut self) -> Option<stamina::Doing> {
        let c = self.chars.get_mut(self.player.max(0) as usize)?.as_mut()?;
        if c.state == State::Seated {
            return None;
        }
        let deep = if c.swim.on() || c.state == State::Down && c.swim.soaked > 0.0 { 2.0 } else { c.wet_to() };
        self.stamina.soak(deep, std::mem::take(&mut c.swim.gasp));
        c.swim.effort().map(|effort| stamina::Doing::Swim { effort })
    }

    /// what went into the water with a splash since the last step (touch.rs)
    pub(crate) fn people_marks(&mut self) {
        let (ox, oz) = (self.ph.ox, self.ph.oy);
        for (i, c) in self.chars.iter_mut().enumerate() {
            let Some(c) = c.as_mut() else { continue };
            c.ripples();
            // (by their feet's own number: whoever comes out of it drips, and leaves wet marks)
            for m in &c.swim.marks[..c.swim.n_marks] {
                self.touch.splash(m.at.x as f64 + ox, m.at.y, m.at.z as f64 - oz, c.heading, m.v, m.mass, m.wide, i as u32);
            }
            c.swim.n_marks = 0;
        }
        // (her rail in the player's hands: the fingers round it, grip.rs; a jetty's or a rock's edge has the hands flat on it)
        if self.chars.get(self.player as usize).and_then(|c| c.as_ref()).is_some_and(|c| c.swim.on_rail()) {
            self.grips.now = [true; 2];
        }
    }

    /// The camera's place against the water: over it with a swimmer at the surface, under it with one who dives (camera.rs keeps to it)
    pub(crate) fn camera_water(&mut self) {
        let who = self.chars.get(self.player.max(0) as usize).and_then(|c| c.as_ref()).filter(|_| self.player >= 0 && self.possessed < 0);
        self.cam.water = None;
        let Some(c) = who.filter(|c| c.swim.wet.is_some()) else { return };
        let Some(a) = c.swim.wet else { return };
        let p = self.cam.pos;
        let Some(level) = self.water.level(&self.ph, p.x as f64 + self.ph.ox, p.z as f64 - self.ph.oy) else { return };
        let under = matches!(c.swim.doing, Doing::Under | Doing::Stand) && a.level - c.swim.p.y > 0.75;
        self.cam.water = Some((level, under));
    }
}

#[wasm_bindgen]
impl Game {
    /// The water's clips by their index in the game's clips (-1: none), in src/game/water.ts CLIPS' order, and how high the water stands in each
    /// (m; below 0: as swim.rs has it)
    pub fn set_water_clips(&mut self, at: &[i32], line: &[f32]) {
        let n = self.anim.as_ref().map_or(0, |a| a.clips.len()) as i32;
        let w = &mut self.gaits.moves.water;
        for k in 0..CLIPS {
            w.at[k] = at.get(k).copied().filter(|&c| c >= 0 && c < n).unwrap_or(-1);
            // (the line is the clip's: with the clip not there, the plain pose keeps its own)
            if let Some(l) = line.get(k).copied().filter(|l| *l > 0.0 && w.at[k] >= 0) {
                w.line[k] = l;
            }
        }
    }
    /// What the player does in the water (character/swim.rs Swim::state), the breath left, how deep the hips are under its face, how much the arms
    /// and legs go, the nose up (rad), the seconds of it: a read-out for the test page and the checks
    pub fn swim_state(&self) -> Vec<f32> {
        let Some(c) = self.chars.get(self.player.max(0) as usize).and_then(|c| c.as_ref()).filter(|_| self.player >= 0) else { return Vec::new() };
        let s = &c.swim;
        vec![if c.state == State::Animated { s.state() as f32 } else { -1.0 }, s.breath, s.wet.map_or(f32::NAN, |a| a.level - c.hips().y), s.go, s.pitch, s.t]
    }
}

/// for the native checks (examples/swim.rs)
#[cfg(not(target_arch = "wasm32"))]
impl Game {
    pub fn person(&self, slot: i32) -> Option<&crate::character::Character> {
        self.chars.get(slot.max(0) as usize).and_then(|c| c.as_ref())
    }
    pub fn camera_aim(&self) -> [f32; 3] {
        self.cam.aim().to_array()
    }
    pub fn camera_at(&self) -> [f32; 3] {
        [self.cam.pos.x, self.cam.pos.y, self.cam.pos.z]
    }
    pub fn spent(&self) -> [f32; 4] {
        { let w = self.stamina.wetness(); [self.stamina.energy, self.stamina.tired, w[0], w[1]] }
    }
}

// (the checks': examples/swim.rs)
#[cfg(not(target_arch = "wasm32"))]
impl Game {
    /// how a vehicle lies now
    pub fn pose_of(&self, slot: i32) -> Option<Pose3> {
        let v = self.vehicles.get(slot.max(0) as usize)?.as_ref()?;
        Some(*self.ph.w.bodies.get(v.body)?.position())
    }
}
