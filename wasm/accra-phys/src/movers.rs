//! Boxes the page moves about: a lift's cabin and its doors, a platform, a gate (30 Dec 2026, for the lift in Chale City Mall). The page says where each is and how
//! fast it rises, a few times a second or every frame; between two tellings it goes on at that speed, and what it is off by is taken up over a few steps, so nothing
//! jerks with the page's frames. Who stands on one that carries goes with it: their feet, their drawn body, their planted feet (character.rs shift).
//!
//! Fixed bodies put where they are, not kinematic ones: Rapier's character controller gives whoever touches a kinematic body that body's own speed along the contact,
//! both ways, so a door standing shut beside someone held them where they stood (examples/lift.rs). Who is carried is carried here.
//!
//! Cost: a body each, eight at most, made when first told; a few sums a step while one moves, nothing while all stand still.
use crate::world::{groups, Phys, DT, G_ALL, G_BUILDING, G_GROUND};
use crate::{character::Character, Game};
use rapier3d::prelude::*;
use wasm_bindgen::prelude::*;

/// east, north, height of its middle (m), its half sizes along, up and across, how it is turned about up (rad), how fast it rises (m/s), what it is: 0 not there, 1 a
/// box in the way, 2 one that carries as well
pub const MOVER_REC: usize = 9;
pub const MOVER_CAP: usize = 8;
/// of what it is off by, so much a step; further off than this it is put there (m)
const TAKES_UP: f32 = 0.12;
const JUMPS: f32 = 0.6;
/// who is on it: over its top by no more, under it by no more (m)
const OVER: f32 = 0.12;
const UNDER: f32 = 0.35;

#[derive(Clone, Copy)]
struct Mover {
    body: RigidBodyHandle,
    half: Vector,
    turn: f32,
    /// where it was last told to be, gone on at `rises` since
    told: f32,
    rises: f32,
    at: f32,
    east: f64,
    north: f64,
    kind: u8,
}

#[derive(Default)]
pub struct Movers {
    all: Vec<Option<Mover>>,
}

impl Movers {
    pub fn set(&mut self, ph: &mut Phys, r: &[f64]) {
        for (i, p) in r.chunks_exact(MOVER_REC).take(MOVER_CAP).enumerate() {
            if self.all.len() <= i { self.all.push(None); }
            let kind = p[8] as u8;
            let half = Vector::new(p[3] as f32, p[4] as f32, p[5] as f32).max(Vector::splat(0.005));
            let gone = self.all[i].is_some_and(|m| kind == 0 || (m.half - half).abs().max_element() > 1e-4);
            if gone { if let Some(m) = self.all[i].take() { ph.w.remove_body(m.body); } }
            if kind == 0 { continue; }
            let up = p[2] as f32;
            if let Some(m) = self.all[i].as_mut() {
                let moved = (m.east - p[0]).abs() > 1e-3 || (m.north - p[1]).abs() > 1e-3 || (m.turn - p[6] as f32).abs() > 1e-4;
                (m.east, m.north, m.turn, m.told, m.rises, m.kind) = (p[0], p[1], p[6] as f32, up, p[7] as f32, kind);
                if moved || (m.at - up).abs() > JUMPS {
                    m.at = up;
                    let pose = Pose::from_parts(ph.to_phys(p[0], p[1], p[2]), Rotation::from_rotation_y(m.turn));
                    if let Some(b) = ph.w.bodies.get_mut(m.body) { b.set_position(pose, true); }
                }
                continue;
            }
            let at = Pose::from_parts(ph.to_phys(p[0], p[1], p[2]), Rotation::from_rotation_y(p[6] as f32));
            let body = ph.w.bodies.insert(RigidBodyBuilder::fixed().pose(at).build());
            let member = if kind == 2 { G_GROUND } else { G_BUILDING };
            ph.w.colliders.insert_with_parent(ColliderBuilder::cuboid(half.x, half.y, half.z).friction(0.9).collision_groups(groups(member, G_ALL)).build(), body, &mut ph.w.bodies);
            self.all[i] = Some(Mover { body, half, turn: p[6] as f32, told: up, rises: p[7] as f32, at: up, east: p[0], north: p[1], kind });
        }
        for m in self.all.iter_mut().skip(r.len() / MOVER_REC) { if let Some(m) = m.take() { ph.w.remove_body(m.body); } }
    }
    /// a step on, before the people take theirs
    pub fn step(&mut self, ph: &mut Phys, chars: &mut [Option<Character>]) {
        for m in self.all.iter_mut().flatten() {
            if m.rises == 0.0 && m.at == m.told { continue; }
            m.told += m.rises * DT;
            let was = m.at;
            let off = m.told - (m.at + m.rises * DT);
            m.at = if m.rises == 0.0 && off.abs() < 0.0005 { m.told } else { m.at + m.rises * DT + off * TAKES_UP };
            let by = m.at - was;
            let to = ph.to_phys(m.east, m.north, m.at as f64);
            if let Some(b) = ph.w.bodies.get_mut(m.body) { b.set_position(Pose::from_parts(to, Rotation::from_rotation_y(m.turn)), true); }
            if m.kind != 2 { continue; }
            let (s, c) = m.turn.sin_cos();
            let top = was + m.half.y;
            for q in chars.iter_mut().flatten() {
                let d = q.pos - to;
                let (x, z) = (d.x * c - d.z * s, d.x * s + d.z * c);
                if q.ragdoll.is_none() && x.abs() < m.half.x && z.abs() < m.half.z && q.pos.y < top + OVER && q.pos.y > top - UNDER { q.shift(Vector::new(0.0, by, 0.0)); }
            }
        }
    }
}

#[wasm_bindgen]
impl Game {
    /// the boxes the page moves, all of them, MOVER_REC numbers each
    pub fn set_movers(&mut self, r: &[f64]) { self.movers.set(&mut self.ph, r); }
    /// the ticket gates that are shut, the same way: none of them moves between two tellings
    pub fn set_gates(&mut self, r: &[f64]) { self.gates.set(&mut self.ph, r); }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn floor(up: f64, rises: f64) -> [f64; MOVER_REC] { [3.0, -4.0, up - 0.05, 1.0, 0.05, 1.0, 0.7, rises, 2.0] }
    /// a lift told of 60 times a second goes up 5 m: who stands on it stays on it, and never more than 2 cm off
    #[test]
    fn it_carries_who_stands_on_it() {
        let mut ph = Phys::new(); let mut m = Movers::default(); let (at, beside) = (ph.to_phys(3.2, -4.1, 0.0), ph.to_phys(5.5, -4.0, 0.0));
        m.set(&mut ph, &floor(0.0, 0.0)); let mut chars = vec![Some(Character::new(&mut ph, 0, 0, at, 0.0)), Some(Character::new(&mut ph, 0, 0, beside, 0.0))]; ph.step();
        let mut z = 0.0f64;
        for k in 0..1200 {
            let v = if z < 5.0 { 1.15 } else { 0.0 }; if k % 2 == 0 { m.set(&mut ph, &floor(z, v)); }
            m.step(&mut ph, &mut chars); ph.step(); z = (z + v / 120.0).min(5.0); let y = chars[0].as_ref().unwrap().pos.y as f64; assert!((y - z).abs() < 0.03, "step {k}: {y} on {z}");
        }
        assert!((chars[0].as_ref().unwrap().pos.y - 5.0).abs() < 0.002); assert_eq!(chars[1].as_ref().unwrap().pos.y, 0.0, "who stands beside it stays");
    }
    /// a door shut beside someone stops them walking into it and lets them walk away
    #[test]
    fn a_shut_door_lets_go() {
        let mut ph = Phys::new(); let mut m = Movers::default(); let at = ph.to_phys(0.0, 0.0, 0.0);
        m.set(&mut ph, &[0.0, 0.0, -0.06, 3.0, 0.06, 3.0, 0.0, 0.0, 2.0, 0.34, 0.0, 1.05, 0.02, 1.05, 0.6, 0.0, 0.0, 1.0]); let q = Character::new(&mut ph, 0, 0, at, 0.0); ph.step();
        let ctrl = rapier3d::control::KinematicCharacterController { offset: rapier3d::control::CharacterLength::Absolute(0.02), ..Default::default() }; let shape = Capsule::new_y(0.6, 0.3);
        let go = |by: f32| { let mut p = at + Vector::new(0.0, 0.92, 0.0); for _ in 0..60 { let f = QueryFilter::default().exclude_rigid_body(q.body).exclude_sensors(); let qp = ph.w.query_pipeline_with_filter(f); p += ctrl.move_shape(DT, &qp, &shape, &Pose3::from_translation(p), Vector::new(by * DT, 0.0, 0.0), |_| {}).translation; } p.x - at.x };
        assert!(go(1.4) < 0.01, "not through it"); assert!(go(-1.4) < -0.6, "and away from it");
    }
    #[test]
    fn what_is_told_away_is_gone() {
        let mut ph = Phys::new(); let mut m = Movers::default(); m.set(&mut ph, &floor(0.0, 0.0)); assert_eq!(ph.w.bodies.len(), 1); m.set(&mut ph, &floor(1.0, 0.0)); assert_eq!(ph.w.bodies.len(), 1);
        let mut f = floor(0.0, 0.0); f[8] = 0.0; m.set(&mut ph, &f); assert_eq!(ph.w.bodies.len(), 0); m.set(&mut ph, &floor(0.0, 0.0)); m.set(&mut ph, &[]); assert_eq!(ph.w.bodies.len(), 0);
    }
}
