//! What the game's people and vehicles touch the ground with, written down as it happens for the shore's sand and water
//! (wasm/accra-touch: one record a foot put down, one a stretch a tyre rolled; read by src/workers/shore.worker.ts).
//!
//! The feet are the drawn ones (character.rs `sole`: after the clips, the stepping and the standing), the tyres the
//! physics' own contacts. Cost: nothing but one compare a step until the page sets a window (Quality.shorePrints); then a
//! distance a person and a vehicle, and only a mark itself asks whether the ground there is off the carriageways.
use crate::character::State;
use crate::vehicle::{astride, ROLE_QUAD};
use crate::world::DT;
use crate::{Game, CHR_CAP, VEH_CAP};
use accra_touch::{kind, sole_press, MID, Sole, Step, Touch, Track, Writer, BIKE, BODY, BY_GAME, CAR, FOOT, LEFT, QUAD, RUN, SHOE, SLID, TRAINER, WET, WHEEL};
use accra_sea::heard::splash_heard as heard;
use rapier3d::prelude::*;
use wasm_bindgen::prelude::*;

/// a tyre that slides harder than this drags the ground with it (vehicle.rs Wheel::skid)
const DRAGS: f32 = 0.2;
/// what goes through the sea's level slower than this (m/s) makes no splash to speak of
const DROPS: f32 = 0.8;

/// what goes into the water with a splash, for the ear (src/game/sound.ts): where (three.js), how loud (0 .. 1), how big (0 .. 1 a float, 1 .. 2 a hand or a
/// fish, 2 .. 3 a body, a hull), whose
pub const EV_SPLASH: f32 = 24.0;
/// the same one's next is heard only after so long (s), unless it is much louder
const AGAIN: f32 = 0.16;

/// Where a person's soles are in their rest pose: the middle of one, out from its ankle and ahead of it (m), and how far its
/// toes turn out (rad)
pub struct Lies {
    pub out: f32,
    pub ahead: f32,
    pub toe: f32,
}
/// Adam's people's, on every body and shoe: straight ahead (measured on their packs, 23 Dec 2026)
pub const STRAIGHT: Lies = Lies { out: 0.0, ahead: MID, toe: 0.0 };
/// the main character's, who stands with his toes out on his own skeleton (measured on his shoes, the same day)
const HIS: Lies = Lies { out: 0.068, ahead: 0.100, toe: 0.337 };

pub struct Touching {
    pub w: Writer,
    /// the skeleton that is the main character's own (Game::set_skeleton), if he has come
    pub his: Option<usize>,
    /// the sea's level now (m over its mean): what falls through it is written down
    pub sea: f32,
    /// each person's feet and each vehicle's tyres, as they last marked; a person's fall speed last step (m/s)
    soles: [[Sole; 2]; CHR_CAP],
    fell: [f32; CHR_CAP],
    tracks: [[Track; 4]; VEH_CAP],
    /// the splashes of this step for the ear, and when (steps) and how loud each one's last was
    loud: Vec<[f32; 8]>,
    last: [(u32, f32); 256],
    now: u32,
}

impl Touching {
    /// something of a person's into the water (water/people.rs)
    #[allow(clippy::too_many_arguments)]
    pub fn splash(&mut self, x: f64, y: f32, z: f64, dir: f32, speed: f32, mass: f32, wide: f32, who: u32) {
        self.hear(x, y, z, speed, mass, who);
        if self.w.on() && self.w.near(x, z) {
            self.w.push(x, z, Touch { y, dir, kind: kind(BODY, wide, WET, 0, who & 255), press: speed, len: mass, ..Touch::default() });
        }
    }
    /// ... and for the ear, on a sand or off one: the same one's not over and over
    fn hear(&mut self, x: f64, y: f32, z: f64, speed: f32, mass: f32, who: u32) {
        let (s, big) = heard(speed, mass);
        let (at, was) = self.last[(who & 255) as usize];
        if !(s > 0.02) || self.loud.len() == self.loud.capacity() || ((self.now.wrapping_sub(at) as f32) * DT < AGAIN && s < was + 0.15) {
            return;
        }
        self.last[(who & 255) as usize] = (self.now, s);
        self.loud.push([EV_SPLASH, x as f32, y, z as f32, s.min(1.0), big, who as f32, 0.0]);
    }
    pub fn new() -> Touching {
        Touching { w: Writer::new(BY_GAME), his: None, sea: 0.0, soles: [[Sole::default(); 2]; CHR_CAP], fell: [0.0; CHR_CAP], tracks: [[Track::default(); 4]; VEH_CAP], loud: Vec::with_capacity(8), last: [(0, 0.0); 256], now: 1 << 20 }
    }
}

impl Game {
    /// The marks of this step: after the people and vehicles have moved, before the physics' origin does.
    pub(crate) fn touches(&mut self) {
        self.touch.now = self.touch.now.wrapping_add(1);
        self.sinks();
        for r in self.touch.loud.drain(..) {
            crate::push_ev(&mut self.ev, r);
        }
    }
    /// (what follows writes marks, and only where the page asked for them)
    fn sinks(&mut self) {
        if !self.touch.w.on() {
            return;
        }
        let (ox, oy) = (self.ph.ox, self.ph.oy);
        let t = &mut self.touch;
        t.w.pass(DT);
        for (i, c) in self.chars.iter().enumerate() {
            let near = c.as_ref().filter(|c| t.w.near(c.pos.x as f64 + ox, c.pos.z as f64 - oy));
            let Some(c) = near else {
                if t.soles[i][0].marked() || t.soles[i][1].marked() {
                    t.soles[i] = Default::default();
                }
                continue;
            };
            let v = Vector::new(c.vel.x, 0.0, c.vel.z).length();
            // (the fall it lands from, kept for the moment its feet take to settle)
            t.fell[i] = (-c.vel.y).max(t.fell[i] - 4.0 * DT).max(0.0);
            let fall = t.fell[i];
            for k in 0..2 {
                let (p, dir, down) = c.sole(k, if t.his == Some(c.skel) { &HIS } else { &STRAIGHT });
                let (x, z) = (p.x as f64 + ox, p.z as f64 - oy);
                let step = t.soles[i][k].look(down, x, z, dir, DT);
                if step == Step::None || !self.surface.soft(x, -z) {
                    continue;
                }
                let side = if k == 0 { LEFT } else { 0 } | if v > 2.4 { RUN } else { 0 };
                let press = sole_press(v, if matches!(step, Step::Slid(..)) { 0.0 } else { fall });
                let (dir, flags, len) = match step { Step::Slid(l, way) => (way, side | SLID, l), _ => (dir, side, 0.0) };
                t.w.push(x, z, Touch { y: p.y, dir, kind: kind(FOOT, SHOE, flags, TRAINER, i as u32), press, len, ..Touch::default() });
            }
        }
        for (i, v) in self.vehicles.iter().enumerate() {
            let near = v.as_ref().filter(|v| {
                let p = self.ph.w.bodies[v.body].translation();
                t.w.near(p.x as f64 + ox, p.z as f64 - oy)
            });
            let Some(v) = near else {
                t.tracks[i] = Default::default();
                continue;
            };
            for (k, w) in v.wheels[..v.n].iter().enumerate() {
                if w.ground.is_none() {
                    t.tracks[i][k].lift();
                    continue;
                }
                let (x, z) = (w.point.x as f64 + ox, w.point.z as f64 - oy);
                let drags = w.skid > DRAGS;
                let Some((len, dir)) = t.tracks[i][k].roll(x, z, drags) else { continue };
                if !self.surface.soft(x, -z) {
                    continue;
                }
                // (the tyre's width from its height, as they are made: a car's 0.32 m wheel is 20 cm wide, a lorry's
                // half metre one 31, a quad's balloon 25; a motorbike's and a bicycle's thin)
                let wide = if v.role == ROLE_QUAD { 0.25 } else if astride(v.role) { w.radius * 0.3 } else { w.radius * 0.62 };
                // (it stands on a patch about six tenths of its radius long)
                let press = w.load / (wide * w.radius * 0.6) * 1e-3;
                let flags = if k % 2 == 0 { LEFT } else { 0 } | if drags { SLID } else { 0 };
                t.w.push(x, z, Touch { y: w.point.y, dir, kind: kind(WHEEL, wide, flags, if v.role == ROLE_QUAD { QUAD } else if astride(v.role) { BIKE } else { CAR }, 128 + i as u32), press, len, ..Touch::default() });
            }
        }
        // whatever else moves and went through the sea's level this step: a thing dropped or knocked in, a body falling, a car
        // off a quay (whether there is water there, the shore's worker knows: on the sand it is nothing). Asleep, a body is not
        // looked at; one not falling costs a compare
        let sea = t.sea;
        for (h, b) in self.ph.w.active_bodies() {
            let v = b.linvel();
            if !b.is_dynamic() || v.y > -DROPS { continue; }
            let p = b.translation();
            if p.y > sea + 8.0 || p.y < sea - 3.0 { continue; }
            let (x, z) = (p.x as f64 + ox, p.z as f64 - oy);
            if !t.w.near(x, z) { continue; }
            let Some(c) = b.colliders().first().and_then(|c| self.ph.w.colliders.get(*c)) else { continue };
            let a = c.compute_aabb();
            if a.mins.y > sea || a.mins.y - v.y * DT <= sea { continue; }
            // (where the water itself is known its own face is told, and nothing over dry land; a vehicle's splash is water/cars.rs's and boat.rs's)
            let known = self.water.any();
            let level = if known { self.water.level(&self.ph, x, z) } else { Some(sea) };
            let Some(level) = level.filter(|_| !known || !self.vehicles.iter().flatten().any(|v| v.body == h)) else { continue };
            let e = a.extents();
            t.w.push(x, z, Touch { y: level, dir: v.x.atan2(v.z), kind: kind(BODY, 0.5 * (e.x * e.z).max(0.0).sqrt().clamp(0.03, 2.5), if known { WET } else { 0 }, 0, h.into_raw_parts().0 & 255), press: v.length(), len: b.mass(), ..Touch::default() });
            if known { t.hear(x, level, z, v.length(), b.mass(), 128 + (h.into_raw_parts().0 & 127)); }
        }
    }
}

#[cfg(test)]
mod ear {
    use super::*;
    /// what is heard of a splash grows with the blow, by its size, and the same one's is not said over and over
    #[test]
    fn splashes_are_heard() {
        let (f, fb) = heard(4.0, 0.12);
        let (c, cb) = heard(2.0, 1.2);
        let (d, db) = heard(7.0, 75.0);
        assert!(f > 0.2 && f < 0.5 && fb < 1.0, "a float {f} {fb}");
        assert!(c > 0.3 && c < 0.6 && (1.0..2.0).contains(&cb), "a fish {c} {cb}");
        assert!(d > 0.95 && db >= 2.0, "a diver {d} {db}");
        let mut t = Touching::new();
        for _ in 0..4 { t.splash(0.0, 0.0, 0.0, 0.0, 2.0, 1.2, 0.2, 3); }
        assert_eq!(t.loud.len(), 1);
        t.splash(0.0, 0.0, 0.0, 0.0, 7.0, 75.0, 0.4, 3);
        t.splash(0.0, 0.0, 0.0, 0.0, 2.0, 1.2, 0.2, 4);
        assert_eq!(t.loud.len(), 3);
        t.now += 60;
        t.splash(0.0, 0.0, 0.0, 0.0, 2.0, 1.2, 0.2, 3);
        assert_eq!(t.loud.len(), 4);
        t.splash(f64::NAN, 0.0, 0.0, 0.0, f32::NAN, 1.2, 0.2, 9);
        assert_eq!(t.loud.len(), 4);
    }
}

#[wasm_bindgen]
impl Game {
    /// write what touches the ground within `r` of (x, z), world metres, at most `cap` marks a list (0: nothing)
    pub fn touch_window(&mut self, x: f64, z: f64, r: f32, cap: u32) {
        self.touch.w.window(x, z, r, cap as usize);
    }
    /// the sea's level now (m over its mean)
    pub fn touch_sea(&mut self, level: f32) {
        self.touch.sea = level;
        self.water.tide = level;
    }
    /// how many marks wait, and the list's address (accra-touch `sheet`: the header and the marks, 32 bytes each)
    pub fn touch_n(&self) -> usize {
        self.touch.w.n()
    }
    pub fn touch_sheet(&mut self) -> *const u32 {
        self.touch.w.sheet().0
    }
    pub fn touch_clear(&mut self) {
        self.touch.w.clear();
    }
}

/// for the native checks (examples/touchcheck.rs): what waits, and a new list
#[cfg(not(target_arch = "wasm32"))]
impl Game {
    pub fn touch_take(&mut self) -> Vec<(f64, f64, Touch)> {
        let l = self.touch.w.list();
        self.touch.w.clear();
        l
    }
}

/// is this person one whose feet are looked at (up and about, not lying, seated or getting up)?
pub fn afoot(s: State) -> bool {
    s == State::Animated
}
