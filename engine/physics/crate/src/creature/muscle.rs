// The muscles: what the nervous system's motor commands become at the joints. Each joint's muscles are a damped spring
// towards the commanded turn, applied as a torque between the two parts each step, whose
//   - stiffness is a natural frequency (rad/s; Euphoria's 6 to 16 scale, damping 1 critical) times the inertia the
//     joint moves: its own limb, or, when the limb stands on something, the whole body above it; capped at 30 Hz;
//   - strength is the joint's isometric torque in the direction it pulls (human.rs), times the activation (which
//     follows the command with a 15 ms rise and a 50 ms fall), times Hill's force-velocity factor (less while
//     shortening fast, up to 1.6 while being stretched);
// and gravity is opposed explicitly ("oppose gravity" in Euphoria's terms): a standing leg carries its own segments
// and its share of the trunk, the arms and any swinging leg; every other joint holds up the limb hanging from it.
//
// Cost per creature per step: one pass over joints x parts for the inertias and the weights, two torque impulses a
// joint; nothing allocated.
use super::plan::BodyPlan;
use super::pose::{local, motor_angles, MAX_PARTS};
use super::senses::Senses;
use crate::world::World;
use rapier3d::prelude::*;

pub const AXES: [JointAxis; 3] = [JointAxis::AngX, JointAxis::AngY, JointAxis::AngZ];
const MAX_W: f32 = std::f32::consts::TAU * 30.0;
/// activation's time constants (s): rising, falling
const T_RISE: f32 = 0.015;
const T_FALL: f32 = 0.05;
/// the servo's velocity row: rigid (its softness 1/(dt x this) is negligible next to any body's inverse inertia)
const SERVO_DAMP: f32 = 1.0e5;
/// a joint's limit rows are in Rapier's solver only while it is this near an end (rad), or heading for one this fast
/// (s of travel): away from its ends the servo keeps it inside them, and the rows would be a quarter of the solver's
/// work for nothing (measured: 88 -> 68 us a creature a step without them)
const LIMIT_NEAR: f32 = 0.15;
/// a muscle's fastest shortening against the joint's speed limit: the servo is capped at the limit, the muscle can
/// shorten twice as fast (at one fifth of its fastest it still pulls 64% of its isometric force, not the 44% the limit
/// as its fastest gave, which left a swinging hip too weak to bring its leg through)
const HILL_VMAX: f32 = 2.0;
/// the most of a swinging hip's torque moved onto the standing thigh (N m, for the reference adult)
const SWING_CARRY_MAX: f32 = 300.0;
/// a target moving more than this in a step (rad) jumped (a new behaviour) rather than moved
const TGT_JUMP: f32 = 0.25;
const LIMIT_AHEAD: f32 = 0.05;

/// What the nervous system asks of every joint this step.
#[derive(Clone)]
pub struct MotorPlan {
    /// each joint's target: the part's turn relative to its parent
    pub target: [Rotation; MAX_PARTS],
    /// natural frequency (rad/s)
    pub stiffness: [f32; MAX_PARTS],
    /// damping ratio (1: critical)
    pub damping: [f32; MAX_PARTS],
    /// how hard the muscles may pull, 0..1 of their strength
    pub effort: [f32; MAX_PARTS],
    /// how much of gravity the joint opposes, 0..1
    pub gravity: [f32; MAX_PARTS],
    /// each standing limb's share of carrying the body (0: not standing on it): the legs, then a quadruped's fore legs
    /// (plan.rs support_limb)
    pub stance: [f32; 4],
    /// the targets come from a clip, not from where the body is: their own speed is fed forward even where it is not by
    /// default (Muscles::no_tgt_vel)
    pub follow: bool,
}

impl Default for MotorPlan {
    fn default() -> Self {
        MotorPlan {
            target: [Rotation::IDENTITY; MAX_PARTS],
            stiffness: [0.0; MAX_PARTS],
            damping: [1.0; MAX_PARTS],
            effort: [0.0; MAX_PARTS],
            gravity: [0.0; MAX_PARTS],
            stance: [0.0; 4],
            follow: false,
        }
    }
}

pub struct Muscles {
    /// activation per joint per axis
    pub act: [[f32; 3]; MAX_PARTS],
    /// the torque each joint's motors may give this step (N m, per axis)
    pub cap: [[f32; 3]; MAX_PARTS],
    /// gravity's torque each joint opposed (N m)
    pub held: [f32; MAX_PARTS],
    /// how hard each joint worked last step, as a share of what it could (for fatigue and the read-outs)
    pub load: [f32; MAX_PARTS],
    /// a strength multiplier per joint (pain, fatigue and the character's strength feed it), 0..1.5
    pub scale: [f32; MAX_PARTS],
    /// each joint's spring this step (N m/rad) and the inertia it was sized for (kg m2), for the read-outs
    pub k: [f32; MAX_PARTS],
    pub inertia: [f32; MAX_PARTS],
    /// (checks only) no centre-of-pressure limit on standing ankles
    pub no_cop: bool,
    /// (checks only) gravity's load not given as torques (the servo alone holds it)
    pub no_ff: bool,
    /// (checks only) the joints changed as Rapier's get_mut has it, which rebuilds them every step
    pub rebuild: bool,
    /// (checks only) the servos without the target's own speed fed forward
    pub no_tgt_vel: bool,
    /// (checks only) the swinging hip's reaction left on the pelvis
    pub no_swing_comp: bool,
    /// the angular axes each joint has limit rows on now (JointAxesMask bits; 0xff: not yet set)
    pub lim: [u8; MAX_PARTS],
    /// each joint's target last step (its three angles), for how fast the target moves (NaN: none yet)
    pub prev_tgt: [[f32; 3]; MAX_PARTS],
    /// (checks only) the x axis's servo this step: speed asked, speed now, what it pulls against, the way it pulled, the
    /// torque it gave last step
    pub dbg: [[f32; 5]; MAX_PARTS],
}

impl Default for Muscles {
    fn default() -> Self {
        Muscles { act: [[0.8; 3]; MAX_PARTS], cap: [[0.0; 3]; MAX_PARTS], held: [0.0; MAX_PARTS], load: [0.0; MAX_PARTS], scale: [1.0; MAX_PARTS], k: [0.0; MAX_PARTS], inertia: [0.0; MAX_PARTS], no_cop: false, no_ff: false, rebuild: false, no_tgt_vel: false, no_swing_comp: false, lim: [0xff; MAX_PARTS], prev_tgt: [[f32::NAN; 3]; MAX_PARTS], dbg: [[0.0; 5]; MAX_PARTS] }
    }
}

/// Hill's force-velocity relation: the share of isometric torque at joint speed `v` (positive: shortening) for a
/// muscle whose fastest shortening is `vmax`
#[inline]
pub fn force_velocity(v: f32, vmax: f32) -> f32 {
    if v >= 0.0 {
        ((1.0 - v / vmax) / (1.0 + v / (0.25 * vmax))).max(0.0)
    } else {
        // lengthening: stronger than isometric, up to 1.6 (muscle held stretched gives 1.5 to 1.8 times its isometric
        // force; at 1.3 the knees gave way under a 2 m landing and the body sat back off its heels)
        1.0 + 0.6 * (-v / (0.3 * vmax)).min(1.0)
    }
}

impl Muscles {
    /// Sets every joint's motors for this step and applies gravity's opposition.
    #[allow(clippy::too_many_arguments)]
    pub fn apply(&mut self, world: &mut World, plan: &BodyPlan, sub: &[u32], bodies: &[RigidBodyHandle], joints: &[Option<ImpulseJointHandle>], s: &Senses, mp: &MotorPlan, dt: f32) {
        let n = s.n;
        let all = if n >= 32 { u32::MAX } else { (1u32 << n) - 1 };
        let g = world.gravity;
        // ---- the standing legs and what they carry. The body above them (everything not in a standing leg) is held up
        // at the hips: each standing leg takes its share of that weight as a force at its hip joint, and the hips
        // together cancel the moment that weight has about the point between them (Coros et al.'s virtual force for
        // gravity, with the load entering each leg where it really does, at the hip)
        let mut stance_mask = 0u32;
        let mut p_mid = Vector::ZERO;
        let mut shares = 0.0;
        for k in 0..super::plan::SUPPORT_LIMBS {
            if mp.stance[k] > 0.0 {
                if let Some(&t) = plan.support_limb(k).and_then(|l| l.first()) {
                    stance_mask |= sub[t];
                    p_mid += s.parts[t].pos * mp.stance[k];
                    shares += mp.stance[k];
                }
            }
        }
        // (the load a kilogram puts on the standing legs)
        let gv = Vector::new(0.0, -g, 0.0);
        let (mut f_up, mut m_up) = (Vector::ZERO, Vector::ZERO);
        if shares > 0.0 {
            p_mid /= shares;
            for k in 0..n {
                if stance_mask & (1 << k) == 0 {
                    let ps = &s.parts[k];
                    let f = gv * ps.mass;
                    f_up += f;
                    m_up += (ps.com - p_mid).cross(f);
                }
            }
        }
        for i in 1..n {
            let Some(jh) = joints[i] else { continue };
            let p = plan.parts[i].parent as usize;
            let pj = s.parts[i].pos;
            // ---- the inertia the joint moves: its limb, the rest of the body, or (when one side stands on something)
            // the other side
            let (mut ic, mut ir) = (0.0f32, 0.0f32);
            for k in 0..n {
                let ps = &s.parts[k];
                let ik = ps.inertia + ps.mass * (ps.com - pj).length_squared();
                if sub[i] & (1 << k) != 0 {
                    ic += ik;
                } else {
                    ir += ik;
                }
            }
            let child_held = s.support & sub[i] != 0;
            let rest_held = s.support & all & !sub[i] != 0;
            // (a standing leg's joint moves the body above it, whatever else touches the ground: the other foot does
            // not make an ankle weak)
            let i_eff = if stance_mask & (1 << i) != 0 {
                ir
            } else {
                match (child_held, rest_held) {
                    (true, false) => ir,
                    (false, true) => ic,
                    _ => ic * ir / (ic + ir).max(1e-6),
                }
            }
            .max(1e-4);
            let w = mp.stiffness[i].clamp(0.0, MAX_W);
            let k_spring = i_eff * w * w;
            self.k[i] = k_spring;
            self.inertia[i] = i_eff;

            // ---- where the joint is, and how fast it turns (in its parent's frame)
            let q_now = local(s.parts[p].rot, s.parts[i].rot);
            let now = motor_angles(q_now);
            let tgt = motor_angles(mp.target[i]);
            // how fast the target moves (rad/s, per axis): a swinging leg, a reach, a clip follow it rather than lag
            // a time constant behind; a jump (a new behaviour's pose) is not a speed
            let mut tgt_vel = [0.0f32; 3];
            for a in 0..3 {
                let d = tgt[a] - self.prev_tgt[i][a];
                if d.is_finite() && d.abs() < TGT_JUMP && (!self.no_tgt_vel || mp.follow) {
                    tgt_vel[a] = d / dt;
                }
                self.prev_tgt[i][a] = tgt[a];
            }
            let w_rel = s.parts[p].rot.inverse() * (s.parts[i].angvel - s.parts[p].angvel);
            let def = &plan.parts[i];
            let effort = (mp.effort[i] * self.scale[i]).clamp(0.0, 1.5);

            // ---- the joint's ends: limit rows only near them
            let mut want_lim = 0u8;
            for a in 0..3 {
                let (lo, hi) = (def.limits[a][0], def.limits[a][1]);
                let ahead = now[a] + w_rel[a] * LIMIT_AHEAD;
                if !def.locked[a] && (now[a].min(ahead) < lo + LIMIT_NEAR || now[a].max(ahead) > hi - LIMIT_NEAR) {
                    want_lim |= 8 << a;
                }
            }
            if want_lim != self.lim[i] {
                // (the limits' values stay in the joint from its making; only which axes have rows changes)
                if let Some(j) = world.w.impulse_joints.get_mut(jh, false) {
                    j.data.limit_axes = JointAxesMask::from_bits_truncate(want_lim);
                }
                self.lim[i] = want_lim;
            }

            // ---- gravity's torque on what this joint holds up
            let mut tau_g = Vector::ZERO;
            let mut held_is_child = true;
            if mp.gravity[i] > 0.0 && s.support != 0 {
                let in_stance = stance_mask & (1 << i) != 0;
                if in_stance {
                    // a standing leg's joint holds what is above it: its share of the body's moment about the hips, the
                    // share of its weight pressing down at the hip, and the leg's own segments above the joint
                    let leg = plan.support_limb_of(i).unwrap_or(0);
                    let share = mp.stance[leg] / shares.max(1e-6);
                    let hip = plan.support_limb(leg).map_or(i, |l| l[0]);
                    tau_g = m_up * share;
                    if i != hip {
                        tau_g += (s.parts[hip].pos - pj).cross(f_up * share);
                        let own_above = sub[hip] & !sub[i];
                        for k in 0..n {
                            if own_above & (1 << k) != 0 {
                                let ps = &s.parts[k];
                                tau_g += (ps.com - pj).cross(gv * ps.mass);
                            }
                        }
                    }
                    held_is_child = false;
                } else if s.support & sub[i] == 0 {
                    // a limb hanging from this joint
                    for k in 0..n {
                        if sub[i] & (1 << k) != 0 {
                            let ps = &s.parts[k];
                            tau_g += (ps.com - pj).cross(Vector::new(0.0, -ps.mass * g, 0.0));
                        }
                    }
                }
            }
            // gravity's torque in the joint's frame (the parent's), per axis
            let tau_local = s.parts[p].rot.inverse() * tau_g;
            // a standing foot can only take a torque its load can hold down: about x, its load times the ankle's
            // distance to the toes (pressing them down) or to the heel; about z, its load times half its width. Past
            // that the heel or an edge lifts (the centre of pressure leaves the sole), so the ankle never asks more
            // (the end of a standing limb, on the ground: a foot or a paw)
            let end_of = (0..super::plan::SUPPORT_LIMBS).find(|&k| plan.support_limb(k).and_then(|l| l.last()) == Some(&i));
            let planted = stance_mask & (1 << i) != 0 && end_of.is_some();
            // (the cap for a biped's flat feet only: a quadruped's paw is a segment standing up on its tip, its joint far
            // above the ground, and capped as a flat foot its hock and wrist gave 2 N m and folded under a shove)
            let flat = end_of.filter(|_| plan.kind == super::plan::Kind::Biped);
            let cop = if let (false, true, Some(leg)) = (self.no_cop, stance_mask & (1 << i) != 0, flat) {
                // (what the foot carries now when that is more than its share of the weight: a landing loads it two or
                // three times over, and a cap from the weight alone let the ankles give way under it)
                let load = (s.mass * g * mp.stance[leg] / shares.max(1e-6)).max(s.foot_load[leg]);
                let toe = plan.foot_len * (1.0 - plan.ankle_along);
                let heel = plan.foot_len * plan.ankle_along;
                Some([[-load * heel, load * toe], [-f32::MAX, f32::MAX], [-load * plan.foot_width * 0.5, load * plan.foot_width * 0.5]])
            } else {
                None
            };

            // ---- the muscles as a servo on the joint's speed: each axis is driven towards turning at stiffness x error
            // (so the joint closes on its target with a time constant of 1/stiffness), as a rigid velocity row in
            // Rapier's solver capped at the torque the muscles can give that way (activation x isometric strength x
            // force-velocity), and for a standing foot at what its load can hold down. endorphin's effectors were
            // force-limited servos at very high gains for the same reason: the impulse solver converges rigid rows
            // well and soft springs badly (a soft motor row only feels the two bodies it joins: measured 2 N m given
            // where 60 were asked; an explicit spring sized by the limb it moves shook the body apart)
            let mut clamped = [0.0f32; 3];
            for a in 0..3 {
                let lim = def.limits[a];
                clamped[a] = if def.locked[a] { 0.0 } else { tgt[a].clamp(lim[0], lim[1]) };
            }
            let q_t = super::pose::from_motor_angles(clamped);
            let mut d = q_now.inverse() * q_t;
            if d.w < 0.0 {
                d = -d;
            }
            let err = q_now * d.to_scaled_axis();
            let mut used = 0.0f32;
            let mut held = Vector::ZERO;
            // gravity's load, given straight as torques (the feed-forward): what the joint holds up is known, so the
            // muscles pull it at once rather than the servo finding it over the solver's passes (a trunk's weight
            // reaches the ground through four joints, and four passes a step only carry part of it: the body sank)
            let mut ff = Vector::ZERO;
            // (the motors alone, changed without Rapier rebuilding its joints: the patched motors_mut, VENDORED.md)
            if self.rebuild {
                world.w.impulse_joints.get_mut(jh, false);
            }
            if let Some(m) = world.w.impulse_joints.motors_mut(jh) {
                for a in 0..3 {
                    if def.locked[a] {
                        continue;
                    }
                    let act = &mut self.act[i][a];
                    let tc = if effort > *act { T_RISE } else { T_FALL };
                    *act += (effort - *act) * (dt / tc).min(1.0);
                    let act = *act;
                    // the speed asked of the joint, and the torque it may use: the muscles pulling the way the joint
                    // must be driven (to move, or to hold against gravity when it is where it should be)
                    let v_want = (err[a] * w + tgt_vel[a]).clamp(-def.speed, def.speed);
                    let against = -tau_local[a] * if held_is_child { 1.0 } else { -1.0 };
                    held[a] = against;
                    // (a joint carrying a load pulls with the muscles that hold it; one carrying little, with the muscles
                    // that move it where it should go)
                    let carry = against.abs() > 0.1 * def.strength[a][0].min(def.strength[a][1]);
                    let need = if carry { against } else { v_want - w_rel[a] };
                    let dir = if need >= 0.0 { 1 } else { 0 };
                    let pull = if dir == 1 { 1.0 } else { -1.0 };
                    let mut cap = act * def.strength[a][dir] * force_velocity(w_rel[a] * pull, def.speed * HILL_VMAX);
                    if let Some(c) = cop {
                        cap = cap.min(if dir == 1 { c[a][1] } else { -c[a][0] }.max(0.0));
                    }
                    if a == 0 {
                        self.dbg[i] = [v_want, w_rel[a], against, dir as f32, m[AXES[a] as usize].impulse / dt];
                    }
                    if !self.no_ff {
                        let (lo, hi) = (-act * def.strength[a][0], act * def.strength[a][1]);
                        let (lo, hi) = match cop { Some(c) => (lo.max(c[a][0]), hi.min(c[a][1])), None => (lo, hi) };
                        ff[a] = (against * mp.gravity[i].min(1.5)).clamp(lo.min(0.0), hi.max(0.0));
                    }
                    let mo = &mut m[AXES[a] as usize];
                    mo.target_pos = clamped[a];
                    mo.target_vel = v_want;
                    mo.stiffness = 0.0;
                    mo.damping = SERVO_DAMP;
                    mo.max_force = cap.max(0.0);
                    self.cap[i][a] = cap;
                    used += (m[AXES[a] as usize].impulse.abs() / dt) / def.strength[a][dir].max(1e-3);
                }
            }
            if ff.length_squared() > 0.0 {
                // (on the child, and its reaction on the parent: the joint's own torque, in the world. A standing foot
                // passes its share to the ground: on the shin alone, within what the foot's load holds (cop), never on
                // the light foot, which it kicked about 30 rad/s a step for the contacts to undo: the feet chattered)
                let t = s.parts[p].rot * ff * dt;
                if !planted {
                    if let Some(b) = world.w.bodies.get_mut(bodies[i]) {
                        b.apply_torque_impulse(t, true);
                    }
                }
                if let Some(b) = world.w.bodies.get_mut(bodies[p]) {
                    b.apply_torque_impulse(-t, true);
                }
            }
            self.load[i] = used / 3.0;
            self.held[i] = held.length();
        }
        if !self.no_swing_comp {
            self.carry_swing(world, plan, bodies, joints, s, mp, dt);
        }
    }

    /// On one leg, the standing leg's hip carries the swinging hip's reaction (SIMBICON's stance-hip rule, as a
    /// feed-forward): the torque the swinging hip's muscles gave last step pushes back on the pelvis, and within the
    /// solver's few passes the standing hip did not take it up, so a hard swing tipped the pelvis (to 77 degrees under
    /// an 80 N s shove) rather than bringing the leg through. It is moved off the pelvis onto the standing thigh, whose
    /// leg takes it to the ground.
    #[allow(clippy::too_many_arguments)]
    fn carry_swing(&mut self, world: &mut World, plan: &BodyPlan, bodies: &[RigidBodyHandle], joints: &[Option<ImpulseJointHandle>], s: &Senses, mp: &MotorPlan, dt: f32) {
        let legs = &plan.limbs.legs;
        if plan.kind != super::plan::Kind::Biped || legs.len() != 2 || legs[0].is_empty() || legs[1].is_empty() {
            return;
        }
        let (a, b) = (mp.stance[0] > 0.0, mp.stance[1] > 0.0);
        if a == b {
            return;
        }
        let (stance, swing) = if a { (0, 1) } else { (1, 0) };
        // (the swinging foot must be off the ground: a foot still down passes its own load)
        let (sw_hip, st_hip, sw_foot) = (legs[swing][0], legs[stance][0], *legs[swing].last().unwrap());
        if s.support & (1 << sw_foot) != 0 {
            return;
        }
        let Some(jh) = joints[sw_hip] else { return };
        let Some(m) = world.w.impulse_joints.motors_mut(jh) else { return };
        // (a motor row's impulse r gives its child -r and its parent +r about its axis, per substep)
        let per = world.w.integration_parameters.num_solver_iterations as f32 / dt;
        let r = Vector::new(m[AXES[0] as usize].impulse, m[AXES[1] as usize].impulse, m[AXES[2] as usize].impulse) * per;
        let pelvis = plan.parts[sw_hip].parent as usize;
        let t = (s.parts[pelvis].rot * r).clamp_length_max(SWING_CARRY_MAX * plan.scale_mass * plan.scale_len) * dt;
        if let Some(bp) = world.w.bodies.get_mut(bodies[pelvis]) {
            bp.apply_torque_impulse(-t, true);
        }
        if let Some(bt) = world.w.bodies.get_mut(bodies[st_hip]) {
            bt.apply_torque_impulse(t, true);
        }
    }
}
