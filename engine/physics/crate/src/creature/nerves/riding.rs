// Riding, the body's part (sim's ride.rs holds the body to the bike): sitting on a bicycle's or a motorbike's saddle,
// the hands on its grips and the feet on its pedals or pegs, the trunk leaning to the bars and the head up to look
// ahead. The pose is laid from the pelvis as it is (the seat's hold keeps it on the saddle, tilted as a rider's), the
// arms and legs reached to the bike's points by the limbs' inverse kinematics; a bicycle's pedals go round, and the legs
// with them. Let go (a blow no muscle answers, a hold pulled loose, the bike going over), the body falls as any other.
use super::limb::reach;
use super::params::{Params, P};
use crate::creature::muscle::MotorPlan;
use crate::creature::plan::{BodyPlan, Role};
use crate::creature::pose::{rx, rz, Pose, MAX_PARTS, REST};
use crate::creature::senses::Senses;
use rapier3d::prelude::*;

/// Where the rider is held this step (ride.rs writes it before the nervous system runs).
#[derive(Clone, Copy, Debug)]
pub struct Seat {
    /// where the hips go, the left and right grips, the left and right pedals or pegs (world)
    pub at: [Vector; 5],
    /// the bike's turn, the pelvis's tilt forward on the saddle and the trunk's lean beyond it (rad)
    pub rot: Rotation,
    pub tilt: f32,
    pub lean: f32,
    /// the most the seat's or a hand's hold was pulled after the last step (m), and whether the bike is going over
    pub stretch: f32,
    pub down: bool,
}

/// A hold pulled further than this (m, the reference adult's) has come loose: the rider is off.
pub const SLIP: f32 = 0.08;

/// where a hand holds a grip (the hand's frame: the middle of its palm)
pub fn hand_point(plan: &BodyPlan, hand: usize) -> Vector {
    plan.parts[hand].prims.first().map_or(Vector::ZERO, |p| p.local.translation)
}

/// where a foot stands on a pedal or a peg (its frame: the ball of the foot, on the sole)
pub fn foot_point(plan: &BodyPlan) -> Vector {
    Vector::new(0.0, -plan.ankle_height, plan.foot_len * (0.72 - plan.ankle_along))
}

/// the pelvis's turn sitting (world)
pub fn pelvis_rot(seat: &Seat) -> Rotation {
    seat.rot * rx(seat.tilt)
}

/// part `j`'s joint place and turn from its parent's in `place`, its joint turned `q`
fn fk(plan: &BodyPlan, place: &[(Vector, Rotation)], j: usize, q: Rotation) -> (Vector, Rotation) {
    let par = plan.parts[j].parent.max(0) as usize;
    let (pp, pr) = place[par];
    (pp + pr * (plan.parts[j].joint - plan.parts[par].joint), pr * q)
}

/// The seated pose (each joint against its parent) for a body whose pelvis is at `pelvis` turned `prot`: the trunk
/// leaning by the seat's lean, the head brought back up to look along the bike, the hands on the grips palms down with
/// the elbows out and down, the feet on the pedals or pegs with the knees forward and a little out.
pub fn seat_pose(plan: &BodyPlan, pelvis: Vector, prot: Rotation, seat: &Seat) -> Pose {
    let mut pose = REST;
    let mut place = [(Vector::ZERO, Rotation::IDENTITY); MAX_PARTS];
    let spine = &plan.limbs.spine;
    place[spine[0]] = (pelvis, prot);
    let n = (spine.len() - 1).max(1) as f32;
    for &j in spine.iter().skip(1) {
        pose[j] = rx(seat.lean / n);
        place[j] = fk(plan, &place, j, pose[j]);
    }
    if plan.limbs.head.len() >= 2 {
        let back = -(seat.tilt + seat.lean);
        pose[plan.limbs.head[0]] = rx(back * 0.6);
        pose[plan.limbs.head[1]] = rx(back * 0.4);
    }
    let chest = *spine.last().unwrap();
    for (k, arm) in plan.limbs.arms.iter().enumerate() {
        if arm.len() < 3 {
            continue;
        }
        let side = if k == 0 { 1.0 } else { -1.0 };
        let shoulder = fk(plan, &place, arm[0], Rotation::IDENTITY).0;
        let hr = seat.rot * rz(side * std::f32::consts::FRAC_PI_2) * rx(-1.3);
        let wrist = seat.at[1 + k] - hr * hand_point(plan, arm[2]);
        let pole = seat.rot * Vector::new(side * 0.6, -0.6, -0.5);
        let t = reach(plan, arm, shoulder, place[chest].1, wrist, pole, hr, -1.0);
        pose[arm[0]] = t[0];
        pose[arm[1]] = t[1];
        pose[arm[2]] = t[2];
    }
    for (k, leg) in plan.limbs.legs.iter().enumerate() {
        if leg.len() < 3 {
            continue;
        }
        let side = if k == 0 { 1.0 } else { -1.0 };
        let hip = fk(plan, &place, leg[0], Rotation::IDENTITY).0;
        let fr = seat.rot * rx(0.1);
        let ankle = seat.at[3 + k] - fr * foot_point(plan);
        let pole = seat.rot * Vector::new(side * 0.35, 0.1, 1.0);
        let t = reach(plan, leg, hip, prot, ankle, pole, fr, 1.0);
        pose[leg[0]] = t[0];
        pose[leg[1]] = t[1];
        pose[leg[2]] = t[2];
    }
    pose
}

/// Every part's joint place and turn (world) for `pose` with the pelvis at `pelvis` turned `prot`, into `out` (parents
/// come before children in a plan, so one pass).
pub fn places(plan: &BodyPlan, pelvis: Vector, prot: Rotation, pose: &Pose, out: &mut [(Vector, Rotation)]) {
    let n = plan.parts.len().min(out.len());
    out[0] = (pelvis, prot);
    for i in 1..n {
        out[i] = fk(plan, out, i, pose[i]);
    }
}

/// Riding: the seated pose at the posture's stiffnesses (the legs' as standing, the arms' as balancing), its weight held.
pub fn ride(plan: &BodyPlan, s: &Senses, p: &Params, mp: &mut MotorPlan, seat: &Seat) {
    let pelvis = plan.limbs.spine[0];
    let pose = seat_pose(plan, s.parts[pelvis].pos, s.parts[pelvis].rot, seat);
    for i in 1..s.n {
        let w = match plan.parts[i].role {
            Role::Thigh | Role::Shin | Role::Foot => P::LegStiffness,
            Role::UpperArm | Role::Forearm | Role::Hand => P::ArmStiffness,
            Role::Neck | Role::Head => P::NeckStiffness,
            _ => P::TrunkStiffness,
        };
        mp.target[i] = pose[i];
        mp.stiffness[i] = p.get(w);
        mp.damping[i] = 1.0;
        mp.effort[i] = 1.0;
        mp.gravity[i] = 1.0;
    }
    // (the pose's own speed fed forward: a bicycle's pedals go round once a second, and the legs trailed them 4 cm)
    mp.follow = true;
}
