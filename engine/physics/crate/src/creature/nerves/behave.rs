// The behaviours: what the body does in each situation the brain recognises, written as limb targets over the motor
// plan (the patent's abilities). Whole-body ones (catch fall, protect the head, the high fall, on the ground, limp) take
// the body; reactions (brace, look, flinch, reach for the wound, loosening after a hit) are laid over whatever the body
// is doing, each on its limbs with a weight. Their shapes follow endorphin's and Euphoria's behaviour libraries
// (research.md section 2); their numbers are the parameter table's (params.rs).
use super::cpg::Cpg;
use super::limb::{lengths, orient_two, reach};
use super::params::{Params, P};
use crate::creature::muscle::MotorPlan;
use crate::creature::plan::{BodyPlan, Role};
use crate::creature::pose::{blend, heading_of, local, rx, ry, rz, xz};
use crate::creature::senses::Senses;
use rapier3d::prelude::*;

#[inline]
fn set(mp: &mut MotorPlan, j: usize, target: Rotation, w: f32, effort: f32, gravity: f32) {
    mp.target[j] = target;
    mp.stiffness[j] = w;
    mp.damping[j] = 1.0;
    mp.effort[j] = effort;
    mp.gravity[j] = gravity;
}

/// Lays `target` over joint `j` with weight `k` (0 keeps what is there, 1 replaces it), stiffness blended too.
#[inline]
pub fn over(mp: &mut MotorPlan, j: usize, target: Rotation, w: f32, effort: f32, k: f32) {
    if k <= 0.0 {
        return;
    }
    mp.target[j] = blend(mp.target[j], target, k);
    mp.stiffness[j] += (w - mp.stiffness[j]) * k;
    mp.effort[j] += (effort - mp.effort[j]) * k;
    mp.gravity[j] = mp.gravity[j].max(k);
}

/// the joints of the current pose (each part against its parent): a target that keeps the body as it is
pub fn hold_current(plan: &BodyPlan, s: &Senses, mp: &mut MotorPlan) {
    for i in 1..s.n {
        let p = plan.parts[i].parent as usize;
        mp.target[i] = local(s.parts[p].rot, s.parts[i].rot);
    }
}

/// the way the body is falling, along the ground: its speed's way, or (slow) the way it leans
pub fn fall_dir(plan: &BodyPlan, s: &Senses) -> Vec2 {
    let v = xz(s.vel);
    if v.length() > 0.4 {
        return v.normalize();
    }
    let chest = *plan.limbs.spine.last().unwrap();
    let lean = xz(s.parts[chest].com - s.parts[plan.limbs.spine[0]].pos);
    lean.normalize_or(xz(s.parts[chest].rot * Vector::Z))
}

/// Catch fall: the arms reach straight for the ground where the chest will come down (FallReach chest heights out along
/// the fall), the legs give, the head is held off the ground; once the hands touch, the arms give over the absorb
/// time. Falling backwards, the trunk first twists round towards the fall.
#[allow(clippy::too_many_arguments)]
pub fn catch_fall(plan: &BodyPlan, s: &Senses, p: &Params, mp: &mut MotorPlan, dir: Vec2, since: f32, hands_down: f32, weight: f32) {
    let chest = *plan.limbs.spine.last().unwrap();
    let ch = &s.parts[chest];
    let facing = xz(ch.rot * Vector::Z).normalize_or(dir);
    let backwards = facing.dot(dir) < -0.3;
    let ground = s.ground_y;
    let reach_k = p.get(P::FallReach);
    let h = (ch.pos.y - ground).max(0.2);
    let aim = xz(ch.pos) + dir * (reach_k * h);
    // across the line of the fall, towards the chest's left
    let left = xz(ch.rot * Vector::X);
    let mut perp = Vec2::new(-dir.y, dir.x);
    if perp.dot(left) < 0.0 {
        perp = -perp;
    }
    let sh_w = plan.limbs.arms.iter().filter_map(|a| a.first()).map(|&u| plan.parts[u].joint.x.abs()).fold(0.0, f32::max);
    let apart = sh_w * (0.6 + 1.4 * p.get(P::ArmsApart));
    let absorb = p.get(P::Absorb).max(0.01);
    let give = if hands_down > 0.0 { (1.0 - hands_down / absorb).clamp(0.25, 1.0) } else { 1.0 };
    let arm_w = p.get(P::FallArms) * give;
    for (k, arm) in plan.limbs.arms.iter().enumerate() {
        if arm.len() < 3 {
            continue;
        }
        let side = if k == 0 { 1.0 } else { -1.0 };
        let target2 = aim + perp * (side * apart * 0.5);
        let target = Vector::new(target2.x, ground + 0.04, target2.y);
        let shoulder = s.parts[arm[0]].pos;
        // elbows a little bent, pointing back along the reach
        let pole = (shoulder - target).normalize_or(Vector::Y) + Vector::Y * 0.3;
        let t = reach(plan, arm, shoulder, ch.rot, target, pole, s.parts[arm[1]].rot, -1.0);
        let wrist = rz(side * -0.5) * rx(-0.6);
        over(mp, arm[0], t[0], arm_w, 1.0, weight);
        over(mp, arm[1], t[1] * rx(-0.15 * give), arm_w, 1.0, weight);
        over(mp, arm[2], wrist, arm_w * 0.6, 0.8, weight);
    }
    // the legs give, the hips sit a little
    for leg in plan.limbs.legs.iter() {
        if leg.len() < 3 {
            continue;
        }
        over(mp, leg[0], rx(-0.45), p.get(P::FallLegs), 0.5, weight);
        over(mp, leg[1], rx(0.7), p.get(P::FallLegs), 0.5, weight);
        over(mp, leg[2], rx(0.15), p.get(P::FallLegs), 0.4, weight);
    }
    // the trunk: firm; falling backwards it twists round towards the fall, quicker the more urgent
    let twist = if backwards { (p.get(P::TwistBack) * (since * 3.0).min(1.0)).min(1.0) } else { 0.0 };
    let turn = if backwards { let a = dir.perp_dot(facing); if a >= 0.0 { -1.2 } else { 1.2 } } else { 0.0 };
    let spine = &plan.limbs.spine;
    let n = (spine.len() - 1).max(1) as f32;
    for &j in spine.iter().skip(1) {
        over(mp, j, ry(turn * twist / n) * rx(0.12), p.get(P::FallTrunk), 0.9, weight);
    }
    // the head held off the ground: up when falling forwards, chin in when falling back
    if plan.limbs.head.len() >= 2 {
        let (nk, hd) = (plan.limbs.head[0], plan.limbs.head[1]);
        let tilt = if backwards && twist < 0.6 { 0.55 } else { -0.35 };
        over(mp, nk, rx(tilt * 0.6), p.get(P::NeckStiffness), 1.0, weight);
        over(mp, hd, rx(tilt * 0.4), p.get(P::NeckStiffness), 1.0, weight);
    }
}

/// Reaching for a hold with arm `k` (Senses::reach_around, or what the hand holds): the wrist just off it, the elbow
/// bent out and down; on a wall the palm flat on it (the wrist bent back, WALL_WRIST off the wall), on a thing to hold
/// the hand closing round it (GRIP_WRIST short of it towards the shoulder). `push` (0..1) pushes the body off a wall:
/// the wrist aimed an arm's length into it square from the shoulder, so the arm straightens against it.
#[allow(clippy::too_many_arguments)]
pub fn reach_hold(plan: &BodyPlan, s: &Senses, mp: &mut MotorPlan, k: usize, h: &crate::creature::senses::Hold, w: f32, push: f32, weight: f32) {
    let Some(arm) = plan.limbs.arms.get(k) else { return };
    if arm.len() < 3 || weight <= 0.0 {
        return;
    }
    let sc = plan.scale_len;
    let side = if k == 0 { 1.0 } else { -1.0 };
    let parent = plan.parts[arm[0]].parent.max(0) as usize;
    let shoulder = s.parts[arm[0]].pos;
    let wrist = if h.grip {
        h.at + (shoulder - h.at).normalize_or(h.normal) * (GRIP_WRIST * sc)
    } else {
        // (straight towards the wall, as far as the arm reaches: on it the arm takes the body's weight along its bones,
        // where reached for with the elbow bent it folded; pushing off, square to it)
        let (l1, l2) = lengths(plan, arm);
        let toward = shoulder + (h.at + h.normal * (WALL_WRIST * sc) - shoulder).normalize_or(-h.normal) * (l1 + l2);
        toward.lerp(shoulder - h.normal * (l1 + l2), push)
    };
    let left = s.parts[parent].rot * Vector::X;
    let pole = Vector::NEG_Y + left * (0.6 * side);
    let t = reach(plan, arm, shoulder, s.parts[parent].rot, wrist, pole, s.parts[arm[1]].rot, -1.0);
    over(mp, arm[0], t[0], w, 1.0, weight);
    over(mp, arm[1], t[1], w, 1.0, weight);
    over(mp, arm[2], if h.grip { rx(0.3) } else { rz(side * -0.3) * rx(-0.9) }, w * 0.6, 0.8, weight);
}

/// reaching for a hold: the wrist this far off a wall, and this far short of a thing to hold (m, the reference adult's)
const WALL_WRIST: f32 = 0.07;
const GRIP_WRIST: f32 = 0.09;

/// Diving, falling forwards from a run (laid over catch fall or protect the head): the hips straight with the trunk,
/// the knees bent so the shins come up behind, the back arched a little, so it lands on its hands and chest. Bent at
/// the hips, as a standing fall's catch on the knees has it, a runner knocked from behind swung its legs over its head
/// (0.11 s legs over the head a fall on average, up to 0.7 s on its hands or head); straight-legged, as standing
/// balance left it, it went down stiff as a plank. False falling backwards: catch fall's turn towards the fall has it.
pub fn dive(plan: &BodyPlan, s: &Senses, p: &Params, mp: &mut MotorPlan, dir: Vec2) -> bool {
    let chest = *plan.limbs.spine.last().unwrap();
    let facing = xz(s.parts[chest].rot * Vector::Z).normalize_or(dir);
    if facing.dot(dir) < -0.3 {
        return false;
    }
    for leg in plan.limbs.legs.iter() {
        if leg.len() < 3 {
            continue;
        }
        over(mp, leg[0], rx(DIVE_HIP), p.get(P::FallLegs), 0.6, 1.0);
        over(mp, leg[1], rx(DIVE_KNEE), p.get(P::FallLegs), 0.6, 1.0);
        over(mp, leg[2], rx(0.3), p.get(P::FallLegs), 0.5, 1.0);
    }
    let spine = &plan.limbs.spine;
    let n = (spine.len() - 1).max(1) as f32;
    for &j in spine.iter().skip(1) {
        over(mp, j, rx(-DIVE_ARCH / n), p.get(P::FallTrunk), 0.9, 1.0);
    }
    true
}

/// diving: the hips this far back of straight (rad), the knees bent this much, the back arched this much in all
const DIVE_HIP: f32 = 0.2;
const DIVE_KNEE: f32 = 0.9;
const DIVE_ARCH: f32 = 0.2;

/// Protect the head: hands to the sides of the head, forearms before the face, chin in, knees drawn up a little.
pub fn protect_head(plan: &BodyPlan, s: &Senses, p: &Params, mp: &mut MotorPlan, weight: f32) {
    let head = *plan.limbs.head.last().unwrap_or(&0);
    let hd = &s.parts[head];
    let chest = *plan.limbs.spine.last().unwrap();
    for (k, arm) in plan.limbs.arms.iter().enumerate() {
        if arm.len() < 3 {
            continue;
        }
        let side = if k == 0 { 1.0 } else { -1.0 };
        let target = hd.com + hd.rot * Vector::new(side * 0.09 * plan.scale_len, 0.02, 0.06 * plan.scale_len);
        let shoulder = s.parts[arm[0]].pos;
        let pole = s.parts[chest].rot * Vector::new(side * 0.4, -1.0, 0.6);
        let t = reach(plan, arm, shoulder, s.parts[chest].rot, target, pole, s.parts[arm[1]].rot, -1.0);
        over(mp, arm[0], t[0], 15.0, 1.0, weight);
        over(mp, arm[1], t[1], 15.0, 1.0, weight);
        over(mp, arm[2], rz(side * -0.3), 10.0, 0.8, weight);
    }
    if plan.limbs.head.len() >= 2 {
        over(mp, plan.limbs.head[0], rx(0.5), p.get(P::NeckStiffness), 1.0, weight);
        over(mp, plan.limbs.head[1], rx(0.3), p.get(P::NeckStiffness), 1.0, weight);
    }
    for &j in plan.limbs.spine.iter().skip(1) {
        over(mp, j, rx(0.35), p.get(P::TrunkStiffness), 1.0, weight);
    }
    for leg in plan.limbs.legs.iter() {
        if leg.len() >= 2 {
            over(mp, leg[0], rx(-1.1), 9.0, 0.8, weight);
            over(mp, leg[1], rx(1.5), 9.0, 0.8, weight);
        }
    }
}

/// Body foetal: curled into a ball, arms over the head (roll up).
pub fn foetal(plan: &BodyPlan, s: &Senses, p: &Params, mp: &mut MotorPlan, weight: f32) {
    protect_head(plan, s, p, mp, weight);
    for leg in plan.limbs.legs.iter() {
        if leg.len() >= 3 {
            over(mp, leg[0], rx(-1.7), 10.0, 0.9, weight);
            over(mp, leg[1], rx(2.0), 10.0, 0.9, weight);
            over(mp, leg[2], rx(0.4), 6.0, 0.6, weight);
        }
    }
    for &j in plan.limbs.spine.iter().skip(1) {
        over(mp, j, rx(0.55), 11.0, 1.0, weight);
    }
}

/// The high fall: the arms windmill and the legs pedal (the spinal oscillators), the trunk arches a little; within the
/// landing time it readies a landing: legs down and slightly apart, knees soft, arms out.
pub fn high_fall(plan: &BodyPlan, s: &Senses, p: &Params, cpg: &mut Cpg, mp: &mut MotorPlan, weight: f32) {
    let landing = s.landing > 0.0 && s.landing < p.get(P::LandTime);
    let pi = std::f32::consts::PI;
    if landing {
        cpg.quiet();
    } else {
        let a = p.get(P::Windmill);
        let l = p.get(P::Pedal);
        cpg.set([a, a, l, l, 0.0, 0.0], p.get(P::Rhythm), [0.0, pi, 0.5 * pi, 1.5 * pi, 0.0, 0.0], 0.05);
    }
    for (k, arm) in plan.limbs.arms.iter().enumerate() {
        if arm.len() < 3 {
            continue;
        }
        let side = if k == 0 { 1.0 } else { -1.0 };
        let (c, sn) = (cpg.cos(k), cpg.sin(k));
        let ua = if landing { rz(side * 1.3) * rx(-0.4) } else { rx(-1.4 + 1.2 * c) * rz(side * (1.0 + 0.5 * sn)) };
        over(mp, arm[0], ua, 10.0, 0.9, weight);
        over(mp, arm[1], rx(-0.5 - 0.3 * (sn * 0.5 + 0.5)), 9.0, 0.8, weight);
        over(mp, arm[2], rx(0.0), 6.0, 0.6, weight);
    }
    for (k, leg) in plan.limbs.legs.iter().enumerate() {
        if leg.len() < 3 {
            continue;
        }
        let side = if k == 0 { 1.0 } else { -1.0 };
        let (c, sn) = (cpg.cos(2 + k), cpg.sin(2 + k));
        if landing {
            // (the feet set under the centre of mass, a little apart, knees a little bent, soles flat and facing the
            // way the body faces: set by joint angles they hung ahead of the hips, and a landing on them threw the
            // body over backwards)
            let pelvis = plan.limbs.spine[0];
            let prot = s.parts[pelvis].rot;
            let yaw = Rotation::from_rotation_y(heading_of(prot));
            let hip = s.parts[leg[0]].pos;
            let (l1, l2) = lengths(plan, leg);
            let lat = (hip - s.parts[pelvis].pos).dot(yaw * Vector::X);
            let under = Vector::new(s.com.x, 0.0, s.com.z) + yaw * Vector::new(lat * 1.1, 0.0, 0.0);
            let ankle = Vector::new(under.x, hip.y - 0.93 * (l1 + l2), under.z);
            let t = reach(plan, leg, hip, prot, ankle, yaw * Vector::Z, yaw, 1.0);
            over(mp, leg[0], t[0], 12.0, 1.0, weight);
            over(mp, leg[1], t[1], 12.0, 1.0, weight);
            over(mp, leg[2], t[2], 10.0, 1.0, weight);
            let _ = side;
        } else {
            over(mp, leg[0], rx(-0.7 + 0.6 * c), 10.0, 0.9, weight);
            over(mp, leg[1], rx(0.9 + 0.6 * sn), 10.0, 0.9, weight);
            over(mp, leg[2], rx(0.2), 6.0, 0.6, weight);
        }
    }
    for &j in plan.limbs.spine.iter().skip(1) {
        over(mp, j, rx(-0.08), p.get(P::TrunkStiffness), 0.9, weight);
    }
    if plan.limbs.head.len() >= 2 {
        over(mp, plan.limbs.head[0], rx(0.15), p.get(P::NeckStiffness), 1.0, weight);
        over(mp, plan.limbs.head[1], Rotation::IDENTITY, p.get(P::NeckStiffness), 1.0, weight);
    }
}

/// Teetering at an edge (Euphoria's teeter): both arms circling together on the spinal oscillators, up in front and
/// down past the hips, as an arm's turning the way the body pitches pushes the body back the other way; elbows soft,
/// the head looking down at the edge. `k`: how hard (the capture point past the feet).
pub fn teeter(plan: &BodyPlan, p: &Params, cpg: &mut Cpg, mp: &mut MotorPlan, k: f32) {
    cpg.set([1.0, 1.0, 0.0, 0.0, 0.0, 0.0], p.get(P::Rhythm), [0.0; 6], 0.05);
    for (j, arm) in plan.limbs.arms.iter().enumerate() {
        if arm.len() < 3 {
            continue;
        }
        let side = if j == 0 { 1.0 } else { -1.0 };
        let (c, sn) = (cpg.cos(j), cpg.sin(j));
        over(mp, arm[0], rx(-1.3 + 1.3 * c) * rz(side * (0.5 + 0.35 * sn)), 10.0, 0.9, k);
        over(mp, arm[1], rx(-0.4), 8.0, 0.8, k);
        over(mp, arm[2], rx(0.0), 6.0, 0.6, k);
    }
    if plan.limbs.head.len() >= 2 {
        over(mp, plan.limbs.head[0], rx(0.3), p.get(P::NeckStiffness), 1.0, k);
        over(mp, plan.limbs.head[1], rx(0.2), p.get(P::NeckStiffness), 1.0, k);
    }
}

/// Staggering (Euphoria's staggerFall with armsWindmill): the arms thrown out to the sides and circling on the spinal
/// oscillators, out of step with each other, elbows soft; and the head turned to where the body is going, looking down
/// at the ground there. `k` is how hard it staggers.
pub fn stagger(plan: &BodyPlan, s: &Senses, p: &Params, cpg: &mut Cpg, mp: &mut MotorPlan, k: f32) {
    let pi = std::f32::consts::PI;
    let a = p.get(P::StaggerArms) * k;
    cpg.set([a, a, 0.0, 0.0, 0.0, 0.0], p.get(P::StaggerArmRate) / plan.scale_time, [0.0, 0.6 * pi, 0.0, 0.0, 0.0, 0.0], 0.1);
    for (i, arm) in plan.limbs.arms.iter().enumerate() {
        if arm.len() < 3 {
            continue;
        }
        let side = if i == 0 { 1.0 } else { -1.0 };
        let (c, sn) = (cpg.cos(i), cpg.sin(i));
        // (out to the side about 60 degrees, swinging forward and back and up and down about it)
        over(mp, arm[0], rx(-0.4 + 0.7 * c) * rz(side * (1.05 + 0.35 * sn)), 9.0, 0.8, k.min(1.0));
        over(mp, arm[1], rx(-0.5 - 0.3 * (sn * 0.5 + 0.5)), 8.0, 0.7, k.min(1.0));
        over(mp, arm[2], rx(0.0), 6.0, 0.6, k.min(1.0));
    }
    let v = Vector::new(s.vel.x, 0.0, s.vel.z);
    if p.get(P::StaggerLook) > 0.0 && v.length() > 0.3 {
        let at = Vector::new(s.com.x, s.ground_y, s.com.z) + v.normalize() * (1.5 * plan.scale_len);
        look_at(plan, s, p, mp, at, p.get(P::StaggerLook) * k.min(1.0));
    }
}

/// Lying hurt: a curled pose that writhes on the spinal oscillators with noise, its size by how much it hurts, fading.
pub fn writhe(plan: &BodyPlan, p: &Params, cpg: &mut Cpg, mp: &mut MotorPlan, hurt: f32, weight: f32) {
    let a = (p.get(P::Writhe) * hurt).min(1.5);
    let pi = std::f32::consts::PI;
    cpg.set([a, a * 0.9, a * 0.8, a * 0.7, a * 0.6, a * 0.4], p.get(P::WritheSpeed), [0.0, 0.7 * pi, 0.3 * pi, 1.3 * pi, 0.5 * pi, 0.9 * pi], 0.35);
    for (k, arm) in plan.limbs.arms.iter().enumerate() {
        if arm.len() < 3 {
            continue;
        }
        let side = if k == 0 { 1.0 } else { -1.0 };
        over(mp, arm[0], rx(-0.9 + 0.5 * cpg.cos(k)) * rz(side * (0.3 + 0.3 * cpg.sin(k))), 8.0, 0.6, weight);
        over(mp, arm[1], rx(-1.4 - 0.4 * cpg.sin(k)), 8.0, 0.6, weight);
    }
    for (k, leg) in plan.limbs.legs.iter().enumerate() {
        if leg.len() < 3 {
            continue;
        }
        over(mp, leg[0], rx(-0.9 + 0.5 * cpg.cos(2 + k)), 8.0, 0.6, weight);
        over(mp, leg[1], rx(1.3 + 0.4 * cpg.sin(2 + k)), 8.0, 0.6, weight);
    }
    let n = (plan.limbs.spine.len() - 1).max(1) as f32;
    for &j in plan.limbs.spine.iter().skip(1) {
        over(mp, j, rx((0.3 + 0.25 * cpg.cos(4)) / n) * ry(0.25 * cpg.sin(4) / n), 9.0, 0.7, weight);
    }
    if plan.limbs.head.len() >= 2 {
        over(mp, plan.limbs.head[0], rx(0.35 + 0.15 * cpg.cos(5)), 9.0, 0.8, weight);
    }
}

/// Limp: the body as it lies, with only its resting tone (unconscious, or relaxed on the ground).
pub fn limp(plan: &BodyPlan, s: &Senses, mp: &mut MotorPlan, tone: f32, stiffness: f32) {
    hold_current(plan, s, mp);
    for i in 1..s.n {
        mp.stiffness[i] = stiffness;
        mp.damping[i] = 1.5;
        mp.effort[i] = tone;
        mp.gravity[i] = 0.0;
    }
}

/// Brace for impact: hands go out to meet what comes, at the point it will arrive (clamped to reach), elbows soft; the
/// trunk leans away from it.
pub fn brace(plan: &BodyPlan, s: &Senses, p: &Params, mp: &mut MotorPlan, at: Vector, from: Vector, weight: f32) {
    let chest = *plan.limbs.spine.last().unwrap();
    let ch = &s.parts[chest];
    for (k, arm) in plan.limbs.arms.iter().enumerate() {
        if arm.len() < 3 {
            continue;
        }
        let side = if k == 0 { 1.0 } else { -1.0 };
        let shoulder = s.parts[arm[0]].pos;
        let (l1, l2) = lengths(plan, arm);
        let mut target = at + ch.rot * Vector::new(side * 0.12 * plan.scale_len, 0.0, 0.0);
        let d = target - shoulder;
        if d.length() > (l1 + l2) * 0.85 {
            target = shoulder + d.normalize() * (l1 + l2) * 0.85;
        }
        let pole = ch.rot * Vector::new(side * 0.5, -1.0, -0.3);
        let t = reach(plan, arm, shoulder, ch.rot, target, pole, s.parts[arm[1]].rot, -1.0);
        over(mp, arm[0], t[0], p.get(P::BraceStiffness), 1.0, weight);
        over(mp, arm[1], t[1], p.get(P::BraceStiffness), 1.0, weight);
        over(mp, arm[2], rx(-0.8), p.get(P::BraceStiffness) * 0.7, 0.9, weight);
    }
    // lean away: the spine bends away from where it comes from
    let away = ch.rot.inverse() * (ch.com - from).normalize_or(Vector::Z);
    let lean = p.get(P::LeanAway) * 0.25;
    for &j in plan.limbs.spine.iter().skip(1) {
        let t = mp.target[j] * rx(lean * away.z) * rz(-lean * away.x);
        over(mp, j, t, mp.stiffness[j].max(10.0), 1.0, weight);
    }
}

/// Look at a point: the neck and head turn the face to it (within their range).
pub fn look_at(plan: &BodyPlan, s: &Senses, p: &Params, mp: &mut MotorPlan, point: Vector, weight: f32) {
    if plan.limbs.head.len() < 2 {
        return;
    }
    let chest = *plan.limbs.spine.last().unwrap();
    let head = plan.limbs.head[1];
    let eye = s.parts[head].com;
    let d = (point - eye).normalize_or(s.parts[head].rot * Vector::Z);
    let yaw = d.x.atan2(d.z);
    let pitch = (-d.y).clamp(-0.9, 0.9).asin();
    let want = Rotation::from_rotation_y(yaw) * rx(pitch);
    let (a, b) = orient_two(s, chest, want, 0.45);
    over(mp, plan.limbs.head[0], a, p.get(P::NeckStiffness), 1.0, weight);
    over(mp, head, b, p.get(P::NeckStiffness), 1.0, weight);
}

/// A flinch (the startle reflex): shoulders and arms drawn in and up, the head ducked, the knees soft; `k` its strength.
pub fn flinch(plan: &BodyPlan, mp: &mut MotorPlan, k: f32) {
    for (i, arm) in plan.limbs.arms.iter().enumerate() {
        if arm.len() < 3 {
            continue;
        }
        let side = if i == 0 { 1.0 } else { -1.0 };
        over(mp, arm[0], rx(-0.7) * rz(side * 0.25), 16.0, 1.0, k);
        over(mp, arm[1], rx(-1.9), 16.0, 1.0, k);
    }
    if plan.limbs.head.len() >= 2 {
        over(mp, plan.limbs.head[0], rx(0.45), 16.0, 1.0, k);
    }
    for &j in plan.limbs.spine.iter().skip(1) {
        over(mp, j, mp.target[j] * rx(0.12), mp.stiffness[j].max(12.0), 1.0, k);
    }
}

/// Reach for a wound: the hand that can reach it goes to the part that hurts.
pub fn reach_wound(plan: &BodyPlan, s: &Senses, p: &Params, mp: &mut MotorPlan, part: usize, weight: f32) {
    let chest = *plan.limbs.spine.last().unwrap();
    // the arm not hurt itself, on the wound's side if both can
    let hurt_arm = plan.limbs.arms.iter().position(|a| a.contains(&part));
    let wound = s.parts[part].com;
    let ch = &s.parts[chest];
    let side_of = (ch.rot.inverse() * (wound - ch.com)).x;
    let pick = match hurt_arm {
        Some(k) => 1 - k,
        None => if side_of >= 0.0 { 0 } else { 1 },
    };
    let Some(arm) = plan.limbs.arms.get(pick) else { return };
    if arm.len() < 3 {
        return;
    }
    let shoulder = s.parts[arm[0]].pos;
    let (l1, l2) = lengths(plan, arm);
    if (wound - shoulder).length() > (l1 + l2) * 1.05 {
        return;
    }
    let side = if pick == 0 { 1.0 } else { -1.0 };
    let pole = ch.rot * Vector::new(side * 0.6, -0.5, -0.6);
    let t = reach(plan, arm, shoulder, ch.rot, wound, pole, s.parts[arm[1]].rot, -1.0);
    over(mp, arm[0], t[0], 11.0, 0.9, weight);
    over(mp, arm[1], t[1], 11.0, 0.9, weight);
    over(mp, arm[2], rx(-0.3), 8.0, 0.7, weight);
    // the trunk curls a little towards it (conscious pain)
    let lean = (ch.rot.inverse() * (wound - ch.com)).normalize_or_zero();
    let _ = p;
    for &j in plan.limbs.spine.iter().skip(1) {
        let t = mp.target[j] * rx(0.15 * lean.y.abs().max(0.4)) * rz(0.1 * lean.x);
        over(mp, j, t, mp.stiffness[j], mp.effort[j], weight * 0.6);
    }
}

/// After a hit, the region hit goes slack for a moment and comes back (Euphoria's looseness).
pub fn loosen(plan: &BodyPlan, mp: &mut MotorPlan, part: usize, k: f32) {
    // the limb the part is on, or the trunk
    let limb: &[usize] = plan
        .limbs
        .arms
        .iter()
        .chain(plan.limbs.legs.iter())
        .find(|l| l.contains(&part))
        .map(|l| l.as_slice())
        .unwrap_or(&plan.limbs.spine[1..]);
    for &j in limb {
        mp.stiffness[j] *= 1.0 - 0.7 * k;
    }
    if let Some(&nk) = plan.limbs.head.first() {
        mp.stiffness[nk] *= 1.0 - 0.4 * k;
    }
}

/// A standing posture for a biped (slightly soft elbows), the base the behaviours bend.
pub fn stance_pose(plan: &BodyPlan) -> crate::creature::pose::Pose {
    let mut pose = crate::creature::pose::REST;
    for (i, d) in plan.parts.iter().enumerate() {
        match d.role {
            Role::Forearm => pose[i] = rx(-0.18),
            Role::UpperArm => pose[i] = rz(if d.side < 0 { 0.06 } else { -0.06 }),
            _ => {}
        }
    }
    pose
}

/// the heading the body faces (its pelvis)
pub fn facing(plan: &BodyPlan, s: &Senses) -> f32 {
    heading_of(s.parts[plan.limbs.spine[0]].rot)
}

/// which parts are on the ground (touching and held up)
pub fn on_ground(plan: &BodyPlan, s: &Senses, roles: &[Role]) -> bool {
    plan.parts.iter().enumerate().any(|(i, d)| roles.contains(&d.role) && s.support & (1 << i) != 0)
}

pub fn set_all(plan: &BodyPlan, mp: &mut MotorPlan, n: usize, w: f32, effort: f32, gravity: f32) {
    let _ = plan;
    for j in 1..n {
        set(mp, j, mp.target[j], w, effort, gravity);
    }
}
