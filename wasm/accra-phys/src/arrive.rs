// Taken to a place of the city at once (the full-screen map's "Take me there", Kobina, 1 Jan 2027: src/ui/bigMap.ts, src/workers/kit.ts `trip`): where near it one is put down,
// and the vehicle they drive put down with them, as it is (its damage, its fuel, its paint, who sits in it). Asked once a trip, when the ground there is in; nothing a step.
use crate::world::{self, Phys, G_ALL, G_BUILDING, G_GROUND, G_PROP};
use crate::{Game, MODEL_REC};
use rapier3d::prelude::*;
use std::f32::consts::TAU;
use wasm_bindgen::prelude::*;

/// a road is looked for this far from a place for somebody on foot, and for a vehicle (m)
const WALK: f64 = 150.0;
const DRIVE: f64 = 600.0;
/// open ground is looked for this far round a place with no road (m)
const ROUND: f32 = 60.0;

/// the highest ground (or deck, or paving) over a city point (east, north): its height
fn ground(ph: &Phys, e: f64, n: f64) -> Option<f32> {
    let from = ph.to_phys(e, n, 500.0);
    let f = QueryFilter::only_fixed().groups(world::groups(G_ALL, G_GROUND));
    ph.w.cast_ray(&Ray::new(from, -Vector::Y), 1000.0, true, f).map(|(_, t)| from.y - t)
}

/// open ground at a city point: nothing built over it, nothing under it, and room for somebody to stand
fn open(ph: &Phys, e: f64, n: f64) -> Option<f32> {
    let h = ground(ph, e, n)?;
    // (a canopy or a landmark's roof that is ground to walk on, a deck: the ground is under it)
    let over = QueryFilter::only_fixed().groups(world::groups(G_ALL, G_GROUND));
    if ph.w.cast_ray(&Ray::new(ph.to_phys(e, n, h as f64 - 2.0), -Vector::Y), 80.0, true, over).is_some() {
        return None;
    }
    let built = QueryFilter::only_fixed().groups(world::groups(G_ALL, G_BUILDING | G_PROP));
    let foot = ph.to_phys(e, n, h as f64);
    if ph.w.cast_ray(&Ray::new(foot + Vector::Y * 0.3, Vector::Y), 400.0, true, built).is_some() {
        return None;
    }
    let (at, body) = (Pose::from_translation(foot + Vector::Y * 1.0), Capsule::new_y(0.5, 0.4));
    let free = ph.w.query_pipeline_with_filter(built).intersect_shape(at, &body).next().is_none();
    free.then_some(h)
}

#[wasm_bindgen]
impl Game {
    /// Where somebody taken to a city point (three.js x, z) is put down: the point in scratch 0 .. 2, the way they face (clockwise from north) in 3; false: nowhere.
    /// On foot: the very point, where that is open ground or water; where something is built on it, or it is a building's or a station's own middle (`named`: a sign of the
    /// map), the edge of its road, facing it; with no road near, the nearest open ground. `driving`: the kerb-side lane of the nearest road, and nowhere else.
    pub fn arrive(&mut self, x: f64, z: f64, heading: f32, named: bool, driving: bool) -> bool {
        let (e, n) = (x, -z);
        let top = ground(&self.ph, e, n);
        // (the sea or a lake a metre deep or more: on it, and they swim)
        let water = self.water.level(&self.ph, x, z).filter(|l| top.is_none_or(|h| *l > h + 1.0));
        let here = if driving { None } else { water.or_else(|| if named { None } else { open(&self.ph, e, n) }) };
        if let Some(h) = here {
            return self.land(e, n, h, heading);
        }
        if self.road_at(x, top.unwrap_or(0.0) as f64, z, heading, !driving, if driving { DRIVE } else { WALK }) {
            if !driving {
                let (de, dn) = ((e - self.scratch[0]) as f32, (n + self.scratch[2]) as f32);
                if de.hypot(dn) > 2.0 { self.scratch[3] = de.atan2(dn) as f64; }
            }
            return true;
        }
        if driving {
            return false;
        }
        for r in 1..=(ROUND / 4.0) as i32 {
            let (far, many) = (r as f32 * 4.0, r * 6);
            for k in 0..many {
                let (s, c) = (k as f32 * TAU / many as f32).sin_cos();
                let (e1, n1) = (e + (s * far) as f64, n + (c * far) as f64);
                if let Some(h) = open(&self.ph, e1, n1) {
                    return self.land(e1, n1, h, (-s).atan2(-c));
                }
            }
        }
        top.is_some_and(|h| self.land(e, n, h, heading))
    }

    /// Vehicle `slot` stood on its wheels at a place (three.js; `y` its ground), still, and otherwise as it is. false: there is none, or it floats
    pub fn vehicle_put(&mut self, slot: i32, x: f64, y: f64, z: f64, heading: f32) -> bool {
        let at = self.ph.to_phys(x, -z, y);
        let Some(v) = self.vehicles.get(slot.max(0) as usize).and_then(|v| v.as_ref()).filter(|v| slot >= 0 && v.boat.is_none()) else { return false };
        let long = self.models[v.model as usize * MODEL_REC + 1];
        // (a street car standing there goes: traffic.rs)
        self.traffic_clear(at, long * 0.5 + 3.0);
        if let Some(Some(v)) = self.vehicles.get_mut(slot as usize) {
            v.put(&mut self.ph, at, std::f32::consts::FRAC_PI_2 - heading);
        }
        if slot == self.possessed {
            // (they were getting out as it came to a stop: not any more)
            self.leaving = None;
            self.cam.cut();
        }
        true
    }
}

impl Game {
    /// `road_near` (lib.rs), which says what it finds and where it puts it, with the road looked for within `reach` m
    pub(crate) fn road_at(&mut self, x: f64, y: f64, z: f64, heading: f32, person: bool, reach: f64) -> bool {
        let Some(r) = self.statics.road_near(x, -z, reach) else { return false };
        let (mut tx, mut ty) = r.dir;
        if !r.one_way && tx * heading.sin() + ty * heading.cos() < 0.0 {
            tx = -tx;
            ty = -ty;
        }
        let lanes = if r.one_way { r.lanes.max(1) } else { r.lanes.max(2) } as f32;
        let off = if person { (r.half - 0.6).max(0.0) } else { r.half - r.half / lanes };
        let (e, n) = (r.east + (ty * off) as f64, r.north - (tx * off) as f64);
        let filter = QueryFilter::default().groups(world::groups(world::G_ALL, world::G_GROUND));
        let mut from = self.ph.to_phys(e, n, y + 80.0);
        // (down to below the sea from wherever the point is: a camera hundreds of metres up asks from up there, and
        // rays 400 m long missed the ground, so the player was put in the air at the camera's height)
        let reach = (from.y + 100.0).max(400.0);
        let mut best: Option<f32> = None;
        for _ in 0..4 {
            let Some((_, t)) = self.ph.w.cast_ray(&Ray::new(from, -Vector::Y), reach, false, filter) else { break };
            let at = from.y - t;
            if best.is_none_or(|b| (at - y as f32).abs() < (b - y as f32).abs()) {
                best = Some(at);
            }
            from.y = at - 0.05;
        }
        let Some(h) = best else { return false };
        self.scratch[0] = e;
        self.scratch[1] = h as f64;
        self.scratch[2] = -n;
        self.scratch[3] = tx.atan2(ty) as f64;
        true
    }

    fn land(&mut self, e: f64, n: f64, h: f32, heading: f32) -> bool {
        (self.scratch[0], self.scratch[1], self.scratch[2], self.scratch[3]) = (e, h as f64, -n, heading as f64);
        true
    }
}
