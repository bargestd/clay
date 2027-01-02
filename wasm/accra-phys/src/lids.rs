//! A vehicle's bonnet and boot, opened and shut by hand, and its outside mirrors, broken off (Kobina, 1 Jan 2027: "Bonnets and boots that open in the game",
//! "Side mirrors that break off").
//!
//! - **A lid**: on foot before a standing vehicle's nose or behind its tail, E (pad Y) opens it, and E again shuts it: they face it, step back as far as it swings out
//!   (character/ready.rs sidles) and bend to it where it is low, the right hand on its free edge and along with it (character.rs lean, reach). One of the game's, or a parked car of the street's, which is the game's from then on. A hard enough crash
//!   nose first springs the bonnet off its catch.
//! - **A mirror**: what a moving vehicle's mirror sweeps into (a wall, a pole, another car) takes it off, and so does a blow beside it. It falls as a loose body
//!   (props.rs KIND_MIRROR), drawn with the vehicle's own mirror (src/game/draw.ts).
//!
//! The page draws both from LIDS_OFF. Cost a step: a few sums a vehicle; for one that moves, a short cast of a small ball for each mirror it still has.
use crate::board::EV_DOOR;
use crate::layout::*;
use crate::vehicle::Vehicle;
use crate::world::{groups, DT, G_ALL, G_BUILDING, G_CHAR, G_GROUND, G_PEDS, G_PROP, G_RAGDOLL, G_SENSOR, G_TRAFFIC, G_VEHICLE};
use crate::{push_ev, Game};
use rapier3d::parry::query::ShapeCastOptions;
use rapier3d::prelude::*;

/// floats a model (src/workers/game.worker.ts lidTable): the hinges of the bonnet's halves and the boot's (eleven each: kind, pivot, angle, axis, then a side
/// door's own), the free edge of each lid (its middle, half its width; 0: none), and the mirrors, left and right (the middle, half the size; 0: none)
pub const LID_REC: usize = 64;
/// a mirror is off: the vehicle's slot, 0 left or 1 right, where
pub const EV_MIRROR: f32 = 26.0;
/// how near the lid's edge one stands to work it (m), and how fast the vehicle may still roll (m/s)
const NEAR: f32 = 1.15;
const STILL: f32 = 0.5;
/// the hand gets to the edge (s), then the lid goes up, or down (s), and the hand lets go at this much of its way
const REACH: f32 = 0.24;
const UP: f32 = 0.85;
const DOWN: f32 = 0.65;
/// and this much longer for each metre it swings out towards them (s); how far from its edge they stand (m)
const SWINGS: f32 = 0.75;
const STANDS: f32 = 0.36;
const LET_GO: f32 = 0.72;
/// a bonnet off its catch, and the jolt at the nose that does it (m/s)
pub(crate) const AJAR: f32 = 0.24;
const SPRUNG: f32 = 7.0;
/// a mirror goes at no less than this (m/s), and by a blow this near it (m) of this jolt (m/s)
const SNAP: f32 = 2.5;
const BLOW_R: f32 = 0.35;
const BLOW: f32 = 2.5;
const MIRROR_KG: f32 = 0.9;

/// who is at a lid: the vehicle, which lid (0 the bonnet, 1 the boot), since when (s), whether it opens, and where along its edge
#[derive(Clone, Copy)]
struct Hand { slot: usize, lid: usize, t: f32, open: bool, z: f32 }

#[derive(Default)]
pub struct Lids { rec: Vec<[f32; LID_REC]>, /** how far past its nose, and past its tail, a model's lid swings out (m) */ out: Vec<[f32; 2]>, hand: Option<Hand> }

/// how a vehicle's lids stand (0 shut .. 1) and where they go to, and which of its mirrors are off (1 left, 2 right)
#[derive(Clone, Copy, Default)]
pub struct Lid { pub at: [f32; 2], pub to: [f32; 2], pub off: u8 }

fn smooth(x: f32) -> f32 { let x = x.clamp(0.0, 1.0); x * x * (3.0 - 2.0 * x) }

impl Lids {
    /// a lid's free edge and half its width, where model `m` has one that opens
    fn edge(&self, m: u32, lid: usize) -> Option<(Vector, f32)> {
        let r = self.rec.get(m as usize)?;
        let (h, e) = (lid * 22, 44 + lid * 4);
        (r[e + 3] > 0.0 && (r[h + 4] != 0.0 || r[h + 15] != 0.0)).then(|| (Vector::new(r[e], r[e + 1], r[e + 2]), r[e + 3]))
    }
    /// its edge with the lid `open` (0 .. 1), `z` along it: turned about the hinge, or the half's where it opens in two
    fn held(&self, m: u32, lid: usize, z: f32, open: f32) -> Vector {
        let Some((e, _)) = self.edge(m, lid) else { return Vector::ZERO };
        let r = &self.rec[m as usize];
        let h = &r[lid * 22 + if z > 0.0 { 11 } else { 0 }..];
        let (pivot, axis) = (Vector::new(h[1], h[2], h[3]), Vector::new(h[5], h[6], h[7]));
        pivot + Rotation::from_axis_angle(axis.normalize_or(Vector::Z), h[4] * open) * (Vector::new(e.x, e.y, z) - pivot)
    }
    /// how far out from where its edge is shut the lid's edge is, `open` (0 .. 1), at a height that meets somebody
    fn sweep(&self, m: u32, lid: usize, open: f32) -> f32 {
        let Some((e, w)) = self.edge(m, lid) else { return 0.0 };
        [-0.5 * w, 0.5 * w].into_iter().map(|z| self.held(m, lid, z, open)).filter(|p| p.y < 2.0).map(|p| if lid == 0 { p.x - e.x } else { e.x - p.x }).fold(0.0, f32::max)
    }
    /// which lid of model `m` standing at `p` (the vehicle's axes) is before, its lids as open as `at`, how far from its edge, and where along it
    /// (`gone`: the ones torn off it, 1 the bonnet, 2 the boot: nothing to take hold of)
    fn before(&self, m: u32, p: Vector, at: [f32; 2], gone: u32) -> Option<(usize, f32, f32)> {
        (0..2).filter(|lid| gone & (1 << lid) == 0).filter_map(|lid| {
            let (e, w) = self.edge(m, lid)?;
            let gap = if lid == 0 { p.x - e.x } else { e.x - p.x };
            (gap > -0.2 && gap < NEAR + self.sweep(m, lid, smooth(at[lid])) && p.z.abs() < w + 0.3).then(|| (lid, gap, p.z.clamp(0.12 - w, w - 0.12)))
        }).min_by(|a, b| a.1.total_cmp(&b.1))
    }
    /// A lid torn off (health.rs lid_off), `open` as it stood: its middle half way from the hinge to the free edge, as it is shut (the model's frame: what the page draws it
    /// round), half its size, where that middle is now and how it is turned
    pub(crate) fn torn(&self, m: u32, lid: usize, open: f32) -> Option<(Vector, Vector, Vector, Rotation)> {
        let (e, w) = self.edge(m, lid)?;
        let r = &self.rec[m as usize];
        let (one, two) = (r[lid * 22 + 4] != 0.0, r[lid * 22 + 15] != 0.0);
        let h = &r[lid * 22 + if one { 0 } else { 11 }..];
        let (pivot, axis) = (Vector::new(h[1], h[2], 0.0), Vector::new(h[5], h[6], h[7]).normalize_or(Vector::Z));
        let mid = Vector::new((pivot.x + e.x) * 0.5, (pivot.y + e.y) * 0.5, 0.0);
        // (one that opens in two halves, a van's rear doors, goes as the two of them shut)
        let turn = if one && two && axis.y.abs() > 0.5 { Rotation::IDENTITY } else { Rotation::from_axis_angle(axis, h[4] * open) };
        let half = Vector::new(((pivot.x - e.x).abs() * 0.5).max(0.04), ((pivot.y - e.y).abs() * 0.5).clamp(0.03, 1.2), w.max(0.2));
        Some((mid, half, pivot + turn * (mid - pivot), turn))
    }
    fn mirror(&self, m: u32, side: usize) -> Option<(Vector, Vector)> {
        let r = self.rec.get(m as usize)?;
        let e = 52 + side * 6;
        (r[e + 3] > 0.0).then(|| (Vector::new(r[e], r[e + 1], r[e + 2]), Vector::new(r[e + 3], r[e + 4], r[e + 5])))
    }
}

impl Game {
    pub(crate) fn lids_set(&mut self, v: &[f32]) {
        self.lids.rec = v.chunks_exact(LID_REC).map(|c| c.try_into().unwrap()).collect();
        self.lids.out = (0..self.lids.rec.len()).map(|m| [0, 1].map(|lid| (0..=8).map(|k| self.lids.sweep(m as u32, lid, k as f32 / 8.0)).fold(0.0, f32::max))).collect();
    }

    /// the lid the player stands before: one of the game's vehicles, or a parked car of the street's (its number there)
    fn lid_near(&self, me: Vector) -> Option<(Result<usize, usize>, usize, f32)> {
        let mut best: Option<(Result<usize, usize>, usize, f32, f32)> = None;
        let mut look = |who, m: u32, pose: Pose, at: [f32; 2], gone: u32| if let Some((lid, gap, z)) = self.lids.before(m, pose.inverse() * me, at, gone) {
            if best.is_none_or(|b| gap < b.3) { best = Some((who, lid, z, gap)); }
        };
        for (k, v) in self.vehicles.iter().enumerate() {
            let Some(v) = v.as_ref().filter(|v| v.boat.is_none() && v.speed.abs() < STILL) else { continue };
            look(Ok(k), v.model, *self.ph.w.bodies[v.body].position(), v.lids.at, v.health.n[HL_OFF] as u32);
        }
        for (k, m, pose) in self.parked() { look(Err(k), m, pose, [0.0; 2], 0); }
        best.map(|b| (b.0, b.1, b.2))
    }

    /// E on foot: the lid they stand before opens, or shuts
    pub(crate) fn lid_press(&mut self) {
        if self.lids.hand.is_some() || self.board.is_some() { return }
        let Some(me) = self.chars.get(self.player.max(0) as usize).and_then(|c| c.as_ref()).filter(|c| c.state == crate::character::State::Animated).map(|c| c.pos) else { return };
        let Some((who, lid, z)) = self.lid_near(me) else { return };
        let Some(slot) = (match who { Ok(k) => Some(k), Err(k) => self.adopt_car(k) }) else { return };
        let Some(v) = self.vehicles[slot].as_mut() else { return };
        self.lids.hand = Some(Hand { slot, lid, t: 0.0, open: v.lids.to[lid] < 0.9, z });
    }

    /// the way they go while they have a hand to a lid: clear of it as it comes out, and after it as it goes back; facing it. None: no lid, or they walk off
    pub(crate) fn lids_want(&mut self, moving: bool) -> Option<Vector> {
        let h = self.lids.hand?;
        if moving { self.lids.hand = None; return None; }
        let v = self.vehicles.get(h.slot).and_then(|v| v.as_ref())?;
        let (model, at, to, pose) = (v.model, v.lids.at[h.lid], if h.open { 1.0 } else { 0.0 }, *self.ph.w.bodies[v.body].position());
        let (e, _) = self.lids.edge(model, h.lid)?;
        // (a little ahead of it, so that it never catches them up)
        let out = [at, at + 0.15, at + 0.3].into_iter().map(|a| self.lids.sweep(model, h.lid, smooth(if h.open { a.min(to) } else { at }))).fold(0.0, f32::max) + STANDS;
        let c = self.chars.get_mut(self.player.max(0) as usize).and_then(|c| c.as_mut()).filter(|c| c.state == crate::character::State::Animated)?;
        let spot = pose * Vector::new(if h.lid == 0 { e.x + out } else { e.x - out }, 0.0, h.z * 0.8);
        let (go, to) = (Vector::new(spot.x - c.pos.x, 0.0, spot.z - c.pos.z), pose.translation - c.pos);
        c.ready.faces = Some(to.x.atan2(to.z));
        Some(if go.length() < 0.06 { Vector::ZERO } else { (go * 5.0).clamp_length_max(1.7) })
    }

    /// every lid on its way, and the hand at the one being opened or shut (after the people's poses)
    pub(crate) fn lids_step(&mut self) {
        for v in self.vehicles.iter_mut().flatten() {
            let (l, out) = (&mut v.lids, self.lids.out.get(v.model as usize).copied().unwrap_or_default());
            for k in 0..2 { if l.at[k] != l.to[k] { let by = DT / (if l.to[k] > l.at[k] { UP } else { DOWN } + out[k] * SWINGS); l.at[k] += (l.to[k] - l.at[k]).clamp(-by, by); } }
        }
        let Some(mut h) = self.lids.hand else { return };
        h.t += DT;
        self.lids.hand = None;
        let Some(v) = self.vehicles.get_mut(h.slot).and_then(|v| v.as_mut()) else { return };
        let (body, model) = (v.body, v.model);
        let pose = *self.ph.w.bodies[body].position();
        let edge = pose * self.lids.held(model, h.lid, h.z, smooth(v.lids.at[h.lid]));
        if h.t >= REACH && h.t - DT < REACH {
            v.lids.to[h.lid] = h.open as u32 as f32;
            push_ev(&mut self.ev, [EV_DOOR, h.slot as f32, h.open as u32 as f32, (edge.x as f64 + self.ph.ox) as f32, edge.y, (edge.z as f64 - self.ph.oy) as f32, 0.0, 0.0]);
        }
        let Some(c) = self.chars.get_mut(self.player.max(0) as usize).and_then(|c| c.as_mut()).filter(|c| c.state == crate::character::State::Animated) else { return };
        let out = self.lids.out.get(model as usize).map_or(0.0, |o| o[h.lid]);
        let (end, to) = (REACH + (if h.open { UP } else { DOWN } + out * SWINGS) * LET_GO, edge - c.pos);
        // (they walked off: the hand lets go, the lid goes its way)
        if h.t > end + REACH || Vector::new(to.x, 0.0, to.z).length() > 2.2 || (h.t < REACH && self.possessed >= 0) { return }
        let w = smooth(h.t / REACH).min(smooth((end + REACH - h.t) / REACH));
        // (bent to it where it is lower than a hand goes standing)
        c.lean(w * (1.25 - (edge.y - c.pos.y)).clamp(0.0, 0.7));
        c.reach(true, edge, w);
        self.lids.hand = Some(h);
    }

    /// a blow of `dv` m/s at `at` (physics) on the vehicle in `slot`: the mirror beside it goes, and a bonnet struck from ahead springs off its catch
    pub(crate) fn lids_hit(&mut self, slot: usize, at: Vector, dv: f32) {
        if dv < BLOW { return }
        let Some(v) = self.vehicles.get(slot).and_then(|v| v.as_ref()).filter(|v| v.boat.is_none()) else { return };
        let (model, off, p) = (v.model, v.lids.off, self.ph.w.bodies[v.body].position().inverse() * at);
        for side in 0..2 {
            if off & (1 << side) == 0 && self.lids.mirror(model, side).is_some_and(|(m, _)| (m - p).length() < BLOW_R) { self.mirror_off(slot, side); }
        }
        // (the boot by a blow at the tail the same way; one torn off is not there to spring: health.rs)
        for lid in 0..2 {
            if dv > SPRUNG && self.lids.edge(model, lid).is_some_and(|(e, _)| if lid == 0 { p.x > e.x - 0.6 } else { p.x < e.x + 0.6 }) {
                if let Some(v) = self.vehicles[slot].as_mut() { if v.lids.to[lid] < AJAR && v.health.n[HL_OFF] as u32 & (1 << lid) == 0 { v.lids.to[lid] = AJAR; } }
            }
        }
    }

    /// what the mirrors of the vehicles that move run into this step
    pub(crate) fn mirrors_step(&mut self) {
        let ball = Ball::new(0.09);
        for slot in 0..self.vehicles.len() {
            let Some(v) = self.vehicles[slot].as_ref().filter(|v| v.speed.abs() > SNAP && v.lids.off != 3 && v.boat.is_none()) else { continue };
            let (body, model, off) = (v.body, v.model, v.lids.off);
            let b = &self.ph.w.bodies[body];
            let (pose, vel) = (*b.position(), b.linvel());
            for side in (0..2).filter(|s| off & (1 << s) == 0) {
                let Some((m, half)) = self.lids.mirror(model, side) else { continue };
                // (against another's: nobody's body has them, and it is what two cars passing close meet by)
                if let Some((who, s2)) = self.mirror_meets(slot, pose * m, vel) {
                    self.mirror_off(slot, side);
                    let k = match who { Ok(k) => Some(k), Err(k) => self.adopt_car(k) };
                    if let Some(k) = k { self.mirror_off(k, s2); }
                    continue;
                }
                // (its outer half: the inner one is over the door)
                let at = pose * (m + Vector::new(0.0, 0.0, (half.z - 0.09).max(0.0) * m.z.signum()));
                let filter = QueryFilter::default().exclude_rigid_body(body).exclude_sensors().groups(groups(G_ALL, G_GROUND | G_BUILDING | G_PROP | G_VEHICLE | G_TRAFFIC));
                if self.ph.w.cast_shape(&Pose::from_translation(at), vel, &ball, ShapeCastOptions { max_time_of_impact: DT, ..Default::default() }, filter).is_some() { self.mirror_off(slot, side); }
            }
            // (and what its own side sweeps off the ones it passes: a standing car's mirrors do not move, and are looked for by nobody else)
            if let Some((who, s2)) = self.mirror_swept(slot, pose, vel) {
                let k = match who { Ok(k) => Some(k), Err(k) => self.adopt_car(k) };
                if let Some(k) = k { self.mirror_off(k, s2); }
            }
        }
    }

    /// whose mirror one at `at`, going `vel`, meets this step: another of the game's vehicles, or a parked car of the street's (its number there); and which of the two
    fn mirror_meets(&self, slot: usize, at: Vector, vel: Vector) -> Option<(Result<usize, usize>, usize)> {
        let meets = |m: u32, off: u8, pose: Pose, its: Vector| -> Option<usize> {
            if (pose.translation - at).length_squared() > 36.0 { return None }
            (0..2).filter(|s| off & (1 << s) == 0).find(|&s| self.lids.mirror(m, s).is_some_and(|(p, _)| {
                let (d, go) = (at - pose * p, (vel - its) * DT);
                let t = (-d.dot(go) / go.length_squared().max(1e-9)).clamp(0.0, 1.0);
                go.length() > SNAP * DT && (d + go * t).length() < 0.23
            }))
        };
        for (k, v) in self.vehicles.iter().enumerate().filter(|(k, _)| *k != slot) {
            let Some(v) = v.as_ref().filter(|v| v.boat.is_none()) else { continue };
            let b = &self.ph.w.bodies[v.body];
            if let Some(s) = meets(v.model, v.lids.off, *b.position(), b.linvel()) { return Some((Ok(k), s)); }
        }
        self.parked().find_map(|(k, m, pose)| meets(m, 0, pose, Vector::ZERO).map(|s| (Err(k), s)))
    }

    /// whose mirror the body of the vehicle in `slot` has run into, and which
    fn mirror_swept(&self, slot: usize, pose: Pose, vel: Vector) -> Option<(Result<usize, usize>, usize)> {
        let body = self.vehicles[slot].as_ref()?.body;
        let cols = self.ph.w.bodies[body].colliders();
        let swept = |m: u32, off: u8, p: Pose, its: Vector| -> Option<usize> {
            if (p.translation - pose.translation).length_squared() > 36.0 || (vel - its).length() < SNAP { return None }
            (0..2).filter(|s| off & (1 << s) == 0).find(|&s| self.lids.mirror(m, s).is_some_and(|(q, half)| {
                let at = p * (q + Vector::new(0.0, 0.0, (half.z - 0.05).max(0.0) * q.z.signum()));
                cols.iter().any(|&c| { let c = &self.ph.w.colliders[c]; !c.is_sensor() && c.shape().contains_point(c.position(), at) })
            }))
        };
        for (k, v) in self.vehicles.iter().enumerate().filter(|(k, _)| *k != slot) {
            let Some(v) = v.as_ref().filter(|v| v.boat.is_none() && v.lids.off != 3) else { continue };
            let b = &self.ph.w.bodies[v.body];
            if let Some(s) = swept(v.model, v.lids.off, *b.position(), b.linvel()) { return Some((Ok(k), s)); }
        }
        self.parked().find_map(|(k, m, p)| swept(m, 0, p, Vector::ZERO).map(|s| (Err(k), s)))
    }

    /// mirror `side` (0 left, 1 right) off the vehicle in `slot`: a loose body from where it was
    pub(crate) fn mirror_off(&mut self, slot: usize, side: usize) {
        let Some(v) = self.vehicles.get_mut(slot).and_then(|v| v.as_mut()) else { return };
        let Some((m, half)) = self.lids.mirror(v.model, side) else { return };
        v.lids.off |= 1 << side;
        let b = &self.ph.w.bodies[v.body];
        let (pose, at) = (*b.position(), *b.position() * m);
        let vel = b.velocity_at_point(at) * 0.5 + pose.rotation * Vector::new(0.0, 0.0, if side == 0 { -0.5 } else { 0.5 }) + Vector::Y * 1.5;
        let spin = pose.rotation * Vector::new(2.0, if side == 0 { -7.0 } else { 7.0 }, 3.0);
        let meets = G_ALL & !(G_RAGDOLL | G_CHAR | G_SENSOR | G_PEDS | G_VEHICLE);
        self.props.piece(&mut self.ph, SharedShape::cuboid(half.x.max(0.04), half.y.max(0.04), half.z.max(0.04)), at, pose.rotation, MIRROR_KG, vel, spin, crate::props::KIND_MIRROR,
            v.model as f32, slot as f32, side as f32, meets);
        self.alarm_set(slot, 0.15);
        push_ev(&mut self.ev, [EV_MIRROR, slot as f32, side as f32, (at.x as f64 + self.ph.ox) as f32, at.y, (at.z as f64 - self.ph.oy) as f32, 0.0, 0.0]);
    }

    /// into the snapshot: a slot's bonnet, its boot, its mirrors gone
    pub(crate) fn lids_write(vehicles: &[Option<Vehicle>], o: &mut [f32]) {
        for (k, v) in vehicles.iter().enumerate().take(VEH_CAP) {
            let l = v.as_ref().map(|v| v.lids).unwrap_or_default();
            o[LIDS_OFF + k * 3..LIDS_OFF + k * 3 + 3].copy_from_slice(&[smooth(l.at[0]), smooth(l.at[1]), l.off as f32]);
        }
    }
}
