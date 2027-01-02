//! What is done to the player's camera from outside it: how hard what they are in or their own legs were just knocked (the page shakes the
//! picture and the pad by it: src/camera/shake.ts), and what the area they are in sets of it (world.json `triggers` with a `camera`). Both
//! are wasm/clay-camera's; here is only who the player is and where.
//!
//! Cost: a few sums a step; the areas ten times a second, none with none.
use crate::{character::State, world::DT, Game};
use clay_camera::{Felt, Places};
use rapier3d::prelude::*;
use wasm_bindgen::prelude::*;

/// a knock is told of for at least so long (s), so that no picture misses it
const TOLD: f32 = 0.05;
/// struck off one's feet, and how much of what a body lying about is knocked is felt
const STRUCK: f32 = 0.6;
const LYING: f32 = 0.6;

#[derive(Default)]
pub struct CameraSet {
    felt: Felt,
    now: f32,
    /// of the step before: how fast they fell, and whether they were down
    fell: f32,
    down: bool,
    places: Places,
}

#[wasm_bindgen]
impl Game {
    /// the areas that set the camera, all anew: as Areas::set has them, and clay-camera VIEW numbers each (three.js)
    pub fn camera_areas(&mut self, areas: &[f64], views: &[f64]) {
        self.cam_set.places.set(areas, views);
    }
}
impl Game {
    /// once a step, after the physics and before the camera's own; where an area has the camera stand
    pub(crate) fn camera_set(&mut self) -> Option<Vector> {
        let c = self.chars.get(self.player.max(0) as usize).and_then(|c| c.as_ref()).filter(|_| self.player >= 0);
        let car = self.vehicles.get(self.possessed.max(0) as usize).and_then(|v| v.as_ref()).filter(|_| self.possessed >= 0).map(|v| &self.ph.w.bodies[v.body]);
        let lying = c.and_then(|c| c.ragdoll.as_ref()).map(|r| &self.ph.w.bodies[r.bodies[0]]);
        let s = &mut self.cam_set;
        // (put somewhere else: that is no crash)
        if self.cam.is_cut() {
            s.felt.fresh();
            s.fell = 0.0;
        }
        let down = car.is_none() && c.is_some_and(|c| c.state == State::Down);
        let knock = match (car, lying) {
            (Some(b), _) => s.felt.step(self.possessed + 1, b.linvel().into()),
            (_, Some(b)) => s.felt.step(-1, b.linvel().into()) * LYING,
            _ => {
                s.felt.fresh();
                match c {
                    Some(c) if c.fall_speed() == 0.0 => Felt::landed(s.fell),
                    _ => 0.0,
                }
            }
        };
        s.fell = c.filter(|_| car.is_none() && lying.is_none()).map_or(0.0, |c| c.fall_speed());
        let struck = if down && !s.down { STRUCK } else { 0.0 };
        s.down = down;
        s.now = knock.max(struck).max(s.now - DT / TOLD);
        let at = car.or(lying).map(|b| b.translation()).or(c.map(|c| c.pos)).unwrap_or(self.cam.pos);
        let (ox, oy) = (self.ph.ox, self.ph.oy);
        let sets = s.places.step(at.x as f64 + ox, at.y as f64, at.z as f64 - oy, DT);
        self.cam.set = s.places.now();
        if !sets || self.cam.hold { return None; }
        s.places.stand().map(|p| Vector::new((p[0] - ox) as f32, p[1] as f32, (p[2] + oy) as f32))
    }
}
impl CameraSet {
    /// for the page: S_FELT and S_SHAKES
    pub(crate) fn told(&self) -> (f32, f32) {
        (self.now, self.places.now().shake)
    }
}
