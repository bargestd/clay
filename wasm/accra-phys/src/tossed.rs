//! Off what they rode, never through it (Kobina's lead, 25 Dec 2026: "his body never inside the hull"). Whoever is thrown or knocked off a craft, a quad or a
//! bike comes off in the pose they rode in, a leg down each side of the seat, which is inside the one solid shape she has: the solver pushed the leg out
//! by the nearest face, which was her bottom, and there they hung, their foot out under the keel, never still, so never up again. So the body passes her
//! until it is out: up first, by what their feet need to be over her, and out to the side that is nearest and free, by when they come down; and meets her
//! again from there. Every other thing it meets all the while. `examples/craftoff.rs` holds it to that.
//! `room_at`: whether somebody can stand at a place, for who gets off (craft_ride.rs craft_off, lib.rs exit_vehicle).
use crate::character::State;
use crate::world::{groups, DT, G_ALL, G_BUILDING, G_CHAR, G_PEDS, G_PROP, G_RAGDOLL, G_TRAFFIC, G_VEHICLE};
use crate::Game;
use rapier3d::prelude::*;

/// the least and the most they go up (m/s), how far past her outline their hips come down (m), and the most they are taken aside (m/s)
const UP: [f32; 2] = [2.2, 4.4];
const PAST: f32 = 0.4;
const ASIDE: f32 = 4.5;

/// the player, on their way off vehicle `slot`: for how long (s), when they are to be past her, which way (the world's)
#[derive(Clone, Copy, Debug)]
pub struct Tossed { slot: usize, t: f32, long: f32, to: Vector }

/// a vehicle's solid shape: where it stands, how it goes, its box in its own axes
struct Solid { pose: Pose, vel: Vector, lo: Vector, hi: Vector }

impl Solid {
    /// how far `p` is yet from being past her along `to` (a level way); abreast of `p`, or her whole length
    fn left(&self, p: Vector, to: Vector, whole: bool) -> f32 {
        let l = self.pose.inverse_transform_point(p);
        let x = if whole { [self.lo.x, self.hi.x] } else { [l.x.clamp(self.lo.x, self.hi.x); 2] };
        let mut most = f32::MIN;
        for x in x { for y in [self.lo.y, self.hi.y] { for z in [self.lo.z, self.hi.z] { most = most.max((self.pose.transform_point(Vector::new(x, y, z)) - p).dot(to)); } } }
        most
    }
    /// the ways off her: to both sides (over on her side: out of her opening), over her bow, over her stern
    fn ways(&self) -> [(Vector, bool); 4] {
        let q = self.pose.rotation;
        let flat = |v: Vector, or: Vector| v.with_y(0.0).normalize_or(or);
        let ahead = flat(q * Vector::X, Vector::X);
        let aside = Vector::new(-ahead.z, 0.0, ahead.x);
        let open = q * Vector::Y;
        let sides = if open.y.abs() < 0.6 { [flat(open, aside); 2] } else { [aside, -aside] };
        [(sides[0], false), (sides[1], false), (ahead, true), (-ahead, true)]
    }
}

impl Game {
    fn solid(&self, slot: usize) -> Option<Solid> {
        let b = &self.ph.w.bodies[self.vehicles.get(slot)?.as_ref()?.body];
        let (mut lo, mut hi) = (Vector::splat(f32::MAX), Vector::splat(f32::MIN));
        for &c in b.colliders() {
            let c = &self.ph.w.colliders[c];
            if c.is_sensor() { continue; }
            let a = c.shape().compute_aabb(c.position_wrt_parent()?);
            (lo, hi) = (lo.min(a.mins), hi.max(a.maxs));
        }
        (lo.x < hi.x).then_some(Solid { pose: *b.position(), vel: b.linvel(), lo, hi })
    }

    /// the player, just knocked off vehicle `slot` (they are a ragdoll by now), is on their way off it
    pub(crate) fn toss(&mut self, slot: usize) {
        let Some(her) = self.solid(slot) else { return };
        let Some(r) = self.chars.get(self.player.max(0) as usize).and_then(|c| c.as_ref()).and_then(|c| c.ragdoll.as_ref()) else { return };
        let hips = self.ph.w.bodies[r.bodies[0]].translation();
        let low = r.bodies.iter().map(|&b| self.ph.w.bodies[b].translation().y).fold(f32::MAX, f32::min) - 0.08;
        let (_, v) = r.com(&self.ph);
        // (over her as she lies, no higher than somebody is thrown)
        let top = her.left(hips, Vector::Y, false) + hips.y;
        let up = (2.0 * 9.81 * (top - low + 0.05).max(0.0)).sqrt().clamp(UP[0], UP[1]);
        let long = (2.0 * up / 9.81).max(0.5);
        let f = QueryFilter::default().groups(groups(G_ALL, G_BUILDING | G_PROP | G_VEHICLE | G_TRAFFIC)).exclude_sensors().exclude_rigid_body(self.vehicles[slot].as_ref().unwrap().body);
        let rel = v - her.vel;
        let mut best = (f32::MAX, Vector::X);
        for (to, whole) in her.ways() {
            let left = her.left(hips, to, whole) + PAST;
            let shut = self.ph.w.cast_ray(&Ray::new(hips + Vector::Y * 0.2, to), left + 0.3, true, f).is_some();
            // (the way they go already is the nearer by what they cover of it)
            // (and along her only when that carries them past her end by itself: it is a long way through her else)
            let far = (left - rel.dot(to) * long).max(-1.0) + if shut { 6.0 } else { 0.0 };
            let far = if whole && far > 0.0 { far + 3.0 } else { far };
            if far < best.0 { best = (far, to); }
        }
        let rise = Vector::Y * (up + her.vel.y.max(0.0) - v.y).max(0.0);
        r.shift(&mut self.ph, rise);
        r.meets_vehicles(&mut self.ph, false);
        self.tossed = Some(Tossed { slot, t: 0.0, long, to: best.1 });
    }

    /// a step of it: taken aside as much as it takes to be past her in time; past her, and nothing of them in her, they meet her again
    pub(crate) fn toss_on(&mut self) {
        let Some(mut s) = self.tossed else { return };
        self.tossed = None;
        let Some(r) = self.chars.get(self.player.max(0) as usize).and_then(|c| c.as_ref()).filter(|c| c.state == State::Down).and_then(|c| c.ragdoll.as_ref()) else { return };
        s.t += DT;
        let Some(her) = self.solid(s.slot).filter(|_| s.t < 4.0) else { r.meets_vehicles(&mut self.ph, true); return };
        let hips = self.ph.w.bodies[r.bodies[0]].translation();
        let out = her.ways().into_iter().any(|(to, whole)| her.left(hips, to, whole) < -0.15);
        if out && !self.in_vehicle(r, s.slot) { r.meets_vehicles(&mut self.ph, true); return; }
        let (_, v) = r.com(&self.ph);
        let left = her.left(hips, s.to, false) + PAST;
        let most = if s.t > s.long { ASIDE * 0.5 } else { ASIDE };
        let need = (left / (s.long - s.t).max(0.12)).clamp(0.0, most);
        let now = (v - her.vel).dot(s.to);
        // (up out of her first, their feet over her side before they cross it)
        if now < need && s.t > s.long * 0.3 { r.shift(&mut self.ph, s.to * (need - now)); }
        self.tossed = Some(s);
    }

    /// whether any part of ragdoll `r` is in vehicle `slot`'s solid shape
    fn in_vehicle(&self, r: &crate::ragdoll::Ragdoll, slot: usize) -> bool {
        let Some(Some(v)) = self.vehicles.get(slot) else { return false };
        let hers = self.ph.w.bodies[v.body].colliders();
        r.bodies.iter().flat_map(|&b| self.ph.w.bodies[b].colliders()).any(|&a| hers.iter().any(|&b| {
            let (a, b) = (&self.ph.w.colliders[a], &self.ph.w.colliders[b]);
            matches!(rapier3d::parry::query::contact(a.position(), a.shape(), b.position(), b.shape(), 0.0), Ok(Some(k)) if k.dist < 0.0)
        }))
    }

    /// whether somebody can stand with their feet at `p` (physics), beside vehicle `slot`: nothing solid there, nobody on their feet or lying
    pub(crate) fn room_at(&self, p: Vector, slot: usize) -> bool {
        let Some(Some(v)) = self.vehicles.get(slot) else { return false };
        // (as wide as they are, a finger over the ground: an arm lying there is under their feet too)
        let (at, body) = (Pose::from_translation(p + Vector::Y * 0.93), Capsule::new_y(0.6, 0.3));
        let mut f = QueryFilter::default().groups(groups(G_ALL, G_BUILDING | G_PROP | G_VEHICLE | G_TRAFFIC | G_RAGDOLL | G_CHAR)).exclude_rigid_body(v.body);
        let me = self.chars.get(self.player.max(0) as usize).and_then(|c| c.as_ref()).map(|c| c.sensor);
        if let Some(c) = me { f = f.exclude_collider(c); }
        let free = self.ph.w.query_pipeline_with_filter(f).intersect_shape(at, &body).next().is_none();
        // (the street's own near the player, who are a body only the player's controller meets: traffic.rs)
        let peds = QueryFilter::default().groups(groups(G_CHAR, G_PEDS));
        free && self.ph.w.query_pipeline_with_filter(peds).intersect_shape(at, &body).next().is_none()
    }
}
