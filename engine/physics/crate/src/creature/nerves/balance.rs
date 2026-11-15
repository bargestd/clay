// Balance, the brainstem's work: keeping the centre of mass over the feet. The capture point (where the body would
// come to rest: centre of mass plus velocity over sqrt(g / h)) decides the strategy, as in the postural literature
// (Horak and Nashner's ankle, hip and stepping strategies, a continuum):
//   - ankle strategy: the standing legs move the hips to bring the centre of mass back over the middle of the feet,
//     against both where it is and where it is heading; the legs are posed by inverse kinematics from the planted
//     feet to the wanted pelvis (the patent's limb controllers), so the motors carry it out;
//   - hip strategy: when the ankles cannot hold it, the trunk bends towards the fall, which throws the hips back;
//   - stepping: once the capture point has stayed outside the feet (less a margin) for the postural delay, a foot swings
//     to where the body will be after the prediction time (Euphoria's predictionTime), re-aimed every step of its
//     swing; stance feet are kept apart, never crossed;
// and it gives up when the chest leans past its limit, the centre of mass sinks too low, or the steps run out.
// At an edge (teeter.on: the ground a little way past the feet, the way the capture point runs, lower by teeter.drop or
// more) no step goes over it: it holds on with its ankles and hips while the arms windmill (mod.rs), and falls over it
// only when it cannot.
// Staggering (Euphoria's staggerFall): once it has needed two steps, or was knocked off a walk, and its capture point is
// well outside its feet, it turns towards where it is going (a shove from the side becomes a stumble forward its steps
// can keep up with), steps quicker, leans into it, and gives up later; the arms flail and the head looks where it goes
// (mod.rs, behave.rs). Each staggering step leaves the legs weaker, so a stagger it cannot catch ends in a fall.
//
// Cost: a handful of vector operations and three two-bone solves a step; nothing allocated.
use super::limb::{lengths, orient_two, reach};
use super::params::{Params, P};
use crate::creature::muscle::MotorPlan;
use crate::creature::plan::BodyPlan;
use crate::creature::pose::{heading_of, inside, rz, xz, Pose};
use crate::creature::senses::Senses;
use rapier3d::prelude::*;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Outcome {
    /// standing, steady
    Steady,
    /// working at it (a push, a step)
    Busy,
    /// gave up: falling
    Lost,
}

#[derive(Clone)]
pub struct Balance {
    /// the leg stepping (-1: none), its progress (0..1 and past it while it feels for the ground), where it left from
    /// and where it is going (ankle points, world)
    pub swing: i32,
    pub phase: f32,
    pub from: Vector,
    pub to: Vector,
    /// the ground the swinging foot left, the ground where it comes down, and the highest on its way between (felt by
    /// the senses where it asked last step, `feel`)
    pub from_g: f32,
    pub to_g: f32,
    pub way_g: f32,
    /// the ground's normal where it comes down (the sole turns to it as it lands)
    pub to_n: Vector,
    /// places on the ground to feel next step (Nerves::ask): where the swinging foot goes, a third and two thirds along
    pub feel: [Vec2; 4],
    pub n_feel: usize,
    /// an edge the way the capture point runs (teeter.on), its way (xz), and how long it is kept after it was last felt
    pub edge: bool,
    pub edge_dir: Vec2,
    edge_for: f32,
    pub steps: u32,
    /// how long the capture point has been outside the feet
    pub out_for: f32,
    /// the heading the body keeps (radians about y)
    pub heading: f32,
    pub started: bool,
    /// steps lose strength as a stagger goes on (1: full)
    pub weak: f32,
    pub stagger: bool,
    /// how hard it staggers (0..1: its capture point from the step margin to 30 cm past it, eased), for the arms and the
    /// head; 0 when not staggering
    pub urgency: f32,
    /// read-outs: the capture point, how far inside the feet it is, the hips' wanted shift
    pub cp: Vec2,
    pub cp_in: f32,
    pub shift: Vec2,
    /// time since the body last needed to work
    pub calm: f32,
    /// the swinging foot has left the ground this step (a step that never lifted is not a step)
    pub lifted: bool,
    /// why it last gave up (for the read-outs): 1 no feet down, 2 leaning, 3 sunk, 4 out of steps, 5 capture point far out
    pub why: u8,
    /// (read-outs) where the swinging ankle is aimed this step
    pub swing_at: Vector,
    /// this step crosses over in front of the stance foot; the foot whose last step crossed over (-1: none)
    pub crossing: bool,
    pub crossed: i32,
    /// how far the hips are let down to take a landing (m); it eases off as the legs push back up; the time since
    /// the landing (no stepping while the legs take it)
    pub crouch: f32,
    pub landed: f32,
    /// (read-outs) where the hips are sent this step
    pub pel_goal: Vector,
}

impl Default for Balance {
    fn default() -> Self {
        Balance {
            swing: -1,
            phase: 0.0,
            from: Vector::ZERO,
            to: Vector::ZERO,
            from_g: 0.0,
            to_g: 0.0,
            way_g: 0.0,
            to_n: Vector::Y,
            feel: [Vec2::ZERO; 4],
            n_feel: 0,
            edge: false,
            edge_dir: Vec2::ZERO,
            edge_for: 0.0,
            steps: 0,
            out_for: 0.0,
            heading: 0.0,
            started: false,
            weak: 1.0,
            stagger: false,
            urgency: 0.0,
            cp: Vec2::ZERO,
            cp_in: 0.0,
            shift: Vec2::ZERO,
            calm: 0.0,
            lifted: false,
            why: 0,
            swing_at: Vector::ZERO,
            crossing: false,
            crossed: -1,
            crouch: 0.0,
            landed: 9.0,
            pel_goal: Vector::ZERO,
        }
    }
}

/// no step for this long after a landing (s): the legs take it first
const LAND_HOLD: f32 = 0.25;
/// the trunk's forward lean in a crouch (rad a metre the hips are let down)
const CROUCH_LEAN: f32 = 1.5;
/// a landing's crouch eases off with this time constant (s)
const LAND_RISE: f32 = 0.35;

impl Balance {
    /// Landed on its feet coming down at `v_down` (m/s): the hips go down into a crouch that takes it (about 8 cm a
    /// metre a second past a step down, at most 35 cm), then come back up
    pub fn land(&mut self, v_down: f32, sc: f32) {
        self.reset();
        self.crouch = ((v_down - 1.5).max(0.0) * 0.06 * sc).min(0.3 * sc);
        self.landed = 0.0;
    }
}

/// a stagger turns towards where it goes only above this speed (m/s), and not when that is further round than this
/// (rad) from the way it faces: going backwards, it staggers backwards
const STAGGER_TURN_SPEED: f32 = 0.5;
const STAGGER_TURN_MAX: f32 = 2.0;

#[inline]
fn wrap(a: f32) -> f32 {
    (a + std::f32::consts::PI).rem_euclid(std::f32::consts::TAU) - std::f32::consts::PI
}

/// a body going sideways faster than this (m/s) onto its loaded foot crosses the other over; slower, it side-steps
const CROSS_SPEED: f32 = 0.35;

/// how far the hips come down while a foot swings (m, for the reference adult): what lets a leg reach out a step from
/// a standing leg that is nearly straight
const STEP_DROP: f32 = 0.07;
/// an edge is felt for this far past the feet (m, the reference adult's), and kept this long after it was last felt (s)
const EDGE_LOOK: f32 = 0.2;
const EDGE_KEEP: f32 = 0.3;
/// a sole lies along a slope up to this steep (rad); past it, as on this (the edge of a step, a wall's face)
const GROUND_TILT: f32 = 0.45;

#[inline]
fn smooth(t: f32) -> f32 {
    let t = t.clamp(0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}

impl Balance {
    pub fn reset(&mut self) {
        let h = self.heading;
        *self = Balance::default();
        self.heading = h;
    }

    /// One step of balance for a biped. Writes the legs', the trunk's, the neck's and (when it needs them) the arms'
    /// targets into `mp` over the base pose `base`; `stand_com` is the centre of mass's standing height.
    #[allow(clippy::too_many_arguments)]
    pub fn run(&mut self, plan: &BodyPlan, s: &Senses, p: &Params, base: &Pose, mp: &mut MotorPlan, stand_com: f32, gravity: f32, dt: f32) -> Outcome {
        let sc = plan.scale_len;
        let st = plan.scale_time;
        let pelvis = plan.limbs.spine[0];
        let chest = *plan.limbs.spine.last().unwrap();
        let legs = [&plan.limbs.legs[0], &plan.limbs.legs[1]];
        let pel = &s.parts[pelvis];
        if !self.started {
            self.heading = heading_of(pel.rot);
            self.started = true;
        }
        let foot_of = |k: usize| legs[k][2];
        let sup = [s.support & (1 << foot_of(0)) != 0, s.support & (1 << foot_of(1)) != 0];
        // (the way the body faces: on both feet, the way they face between them, which they keep while planted; else it
        // turns slowly towards where its pelvis faces. Following the pelvis on both feet let it turn a little over its
        // planted feet unchecked, and in 10 to 30 s of standing still the legs twisted to their limits and folded)
        let toward = if sup[0] && sup[1] && self.swing < 0 {
            let (a, b) = (heading_of(s.parts[foot_of(0)].rot), heading_of(s.parts[foot_of(1)].rot));
            (a.sin() + b.sin()).atan2(a.cos() + b.cos())
        } else {
            heading_of(pel.rot)
        };
        // (staggering and moving: towards where it goes, at the stagger's turning rate)
        let turn = p.get(P::StaggerTurn) / st;
        let dv = wrap(s.vel.x.atan2(s.vel.z) - self.heading);
        if self.stagger && turn > 0.0 && xz(s.vel).length() > STAGGER_TURN_SPEED * sc / st && dv.abs() < STAGGER_TURN_MAX {
            self.heading = wrap(self.heading + dv.clamp(-turn * dt, turn * dt));
        } else {
            self.heading += wrap(toward - self.heading) * (dt * 1.5).min(1.0);
        }
        let yaw = Rotation::from_rotation_y(self.heading);
        let fwd = yaw * Vector::Z;
        let left = yaw * Vector::X;

        if !sup[0] && !sup[1] && self.swing < 0 {
            if s.unsupported > 0.25 {
                self.why = 1;
                return Outcome::Lost;
            }
            return Outcome::Busy;
        }
        // the ground it stands on: the lower of its supporting soles' (the hips are set from it, so a foot on a kerb bends
        // its leg rather than the other reaching down for the ground), else the ground under the centre of mass
        let ground = {
            let g = (0..2).filter(|&k| sup[k]).map(|k| s.foot_ground[k].0).fold(f32::INFINITY, f32::min);
            if g.is_finite() { g } else { s.ground_y }
        };
        self.n_feel = 0;
        // a sole turned to lie on ground of normal `n` (at most GROUND_TILT from level), from its turn `level` on the flat
        let on_slope = |n: Vector, level: Rotation| {
            let n = n.normalize_or(Vector::Y);
            let a = n.angle_between(Vector::Y);
            let n = if a > GROUND_TILT { Vector::Y.slerp(n, GROUND_TILT / a) } else { n };
            Rotation::from_rotation_arc(Vector::Y, n) * level
        };
        // the middle of a sole, from its ankle
        let sole = |k: usize| {
            let f = &s.parts[foot_of(k)];
            let along = plan.foot_len * (0.5 - plan.ankle_along);
            f.pos + (f.rot * Vector::new(0.0, 0.0, along))
        };

        // ---- the capture point against the feet
        let w0 = (gravity / s.height.max(0.3)).sqrt();
        let cp = xz(s.com) + xz(s.vel) / w0;
        let (cp_in, _) = inside(&s.poly[..s.poly_n], cp);
        self.cp = cp;
        self.cp_in = cp_in;

        // ---- an edge the way the capture point runs: the ground felt EDGE_LOOK past the feet that way (asked this step,
        // answered the next); lower by teeter.drop or more, no step goes that way
        self.edge_for = (self.edge_for - dt).max(0.0);
        if p.get(P::Teeter) > 0.0 && s.poly_n > 0 && self.swing < 0 {
            let away = cp - s.poly_center;
            if away.length() > 0.02 * sc {
                let dir = away.normalize();
                let past = s.poly[..s.poly_n].iter().map(|q| (*q - s.poly_center).dot(dir)).fold(0.0, f32::max);
                let at = s.poly_center + dir * (past + EDGE_LOOK * sc);
                self.feel[self.n_feel] = at;
                self.n_feel += 1;
                if let Some((g, _)) = s.probed(at).filter(|(_, d)| *d < 0.1 * sc) {
                    if g.0 < ground - p.get(P::TeeterDrop) * sc {
                        self.edge_for = EDGE_KEEP;
                        self.edge_dir = dir;
                    }
                }
            }
        }
        if p.get(P::Teeter) <= 0.0 {
            self.edge_for = 0.0;
        }
        self.edge = self.edge_for > 0.0;

        // ---- how hard it staggers (quick to rise, slower to ease)
        let margin = p.get(P::StepMargin) * sc;
        let want = if self.stagger { ((margin - cp_in) / (0.3 * sc)).clamp(0.0, 1.0) } else { 0.0 };
        self.urgency += (want - self.urgency) * (dt / if want > self.urgency { 0.05 } else { 0.4 }).min(1.0);

        // ---- giving up (staggering: later, and never only for how far out the capture point is: its steps chase it)
        let lean_limit = if self.stagger { p.get(P::StaggerGiveUp).max(p.get(P::GiveUpLean)) } else { p.get(P::GiveUpLean) };
        let why = if s.lean > lean_limit {
            2
        } else if s.com.y - ground < p.get(P::GiveUpHeight) * stand_com - 1.5 * self.crouch {
            3
        } else if self.steps as f32 > p.get(P::MaxSteps) {
            4
        } else if s.poly_n > 0 && cp_in < -1.6 * plan.hip_height && !self.stagger {
            5
        } else {
            0
        };
        if why > 0 {
            self.why = why;
            return Outcome::Lost;
        }

        // ---- where foot k would step, coming down in t_left: the capture point then (it runs away from the stance foot's
        // centre of pressure as e^(w0 t), the linear inverted pendulum), a little past it (Euphoria's over-capture) so the
        // body comes to rest over the new feet; a closing step beside the stance foot when the capture point stays over
        // it; across in front of the stance foot when the fall is to its side; within the leg's reach. And whether it
        // crosses over.
        let aim = |k: usize, t_left: f32| -> (Vec2, bool) {
                let side = if k == 0 { 1.0 } else { -1.0 };
                let hip_half = (s.parts[legs[0][0]].pos - s.parts[legs[1][0]].pos).length() * 0.5;
                let stance = 1 - k;
                let sp = xz(s.parts[foot_of(stance)].pos);
                // where the capture point will be when the foot comes down: it runs away from the stance foot's centre of
                // pressure as e^(w0 t) (the linear inverted pendulum), with the prediction time's look further ahead. The
                // foot goes there, a little past it (Euphoria's over-capture), so the body comes to rest over the new feet
                let p_c = xz(sole(stance));
                let ahead = t_left + 0.25 * p.get(P::Prediction) * st;
                let xi = p_c + (cp - p_c) * (w0 * ahead).exp();
                let away = xi - p_c;
                let settled = away.length() < 0.6 * plan.foot_len;
                let mut target = if settled {
                    // (the capture point stays over the stance foot: a closing step, the foot set back beside it)
                    p_c
                } else {
                    xi + away.normalize_or_zero() * 0.03 * sc
                };
                // a fall towards the stance foot's side: the swing foot crosses over in front of it to land beyond it (the
                // stance foot is the loaded one and cannot lift); otherwise it lands to its own side of the body's line,
                // never across the stance foot
                let crossing = (target - sp).dot(xz(left)) * side < -hip_half * 0.5;
                let mut rel;
                if crossing {
                    rel = target - sp;
                    let past = -rel.dot(xz(left)) * side;
                    if past < hip_half * 0.6 {
                        rel -= xz(left) * side * (hip_half * 0.6 - past);
                    }
                    // (in front of the stance foot by about a foot's length, so the feet and shins pass: half that and the
                    // swinging foot ran into the other and stopped short)
                    let ahead = rel.dot(xz(fwd));
                    if ahead < plan.foot_len * 0.9 {
                        rel += xz(fwd) * (plan.foot_len * 0.9 - ahead);
                    }
                } else {
                    target += xz(left) * side * hip_half * 0.6;
                    rel = target - sp;
                    let min_side = hip_half * 1.1;
                    let across = rel.dot(xz(left)) * side;
                    if across < min_side {
                        rel += xz(left) * side * (min_side - across);
                    }
                }
                let max_len = p.get(P::MaxStep) * sc;
                if rel.length() > max_len {
                    rel = rel.normalize() * max_len;
                }
                let mut t2 = sp + rel;
                // (and within the leg's reach of where its hip will be when the foot comes down: aimed further, the foot
                // hung in the air reaching for it while the body tipped over the other foot)
                let hip = s.parts[legs[k][0]].pos + s.vel * t_left;
                let (l1, l2) = lengths(plan, legs[k]);
                // (with the hips lowered by the step's drop, as the standing leg bends to let the other reach out)
                let drop = (hip.y - STEP_DROP * sc - (ground + plan.ankle_height)).max(0.0);
                let reach_len = 0.95 * (l1 + l2);
                let flat = (reach_len * reach_len - drop * drop).max(0.0).sqrt();
                let from_hip = t2 - xz(hip);
                if from_hip.length() > flat {
                    t2 = xz(hip) + from_hip.normalize_or_zero() * flat;
                }
            (t2, crossing)
        };

        // ---- stepping
        if self.swing < 0 {
            self.landed += dt;
            let need = (s.poly_n == 0 || cp_in < margin || !(sup[0] && sup[1])) && self.landed > LAND_HOLD;
            self.out_for = if need { self.out_for + dt } else { 0.0 };
            // (the first step waits for the postural delay; the next of a stagger goes as soon as it is needed)
            let delay = if self.steps > 0 { 0.02 } else { p.get(P::PostureDelay) };
            if need && self.out_for >= delay {
                let center = if s.poly_n > 0 { s.poly_center } else { xz(s.com) };
                let dir = (cp - center).normalize_or(xz(fwd));
                let lat = dir.dot(xz(left));
                let mut k = if lat.abs() > 0.45 {
                    // a fall to one side: that side's foot steps out (the weight shifts to the other first), unless the
                    // body goes that way fast and is on it: then there is no time to unload it, and the other foot
                    // crosses over in front of it instead
                    let fall_side = if lat > 0.0 { 0 } else { 1 };
                    let total = (s.foot_load[0] + s.foot_load[1]).max(1.0);
                    let fast = xz(s.vel).dot(dir) > CROSS_SPEED * sc / st;
                    if fast && s.foot_load[fall_side] / total >= 0.6 { 1 - fall_side } else { fall_side }
                } else if !sup[0] {
                    0
                } else if !sup[1] {
                    1
                } else {
                    // forwards or back: the foot that is behind along the way the body goes swings past the other
                    let a0 = (xz(sole(0)) - xz(s.com)).dot(dir);
                    let a1 = (xz(sole(1)) - xz(s.com)).dot(dir);
                    if a0 < a1 { 0 } else { 1 }
                };
                if !sup[0] && !sup[1] {
                    k = 0;
                }
                // (never two crossovers running: after one the other foot steps out from behind it, uncrossing the legs;
                // crossing again left them scissored with the next step out of reach)
                if self.crossed >= 0 {
                    k = 1 - self.crossed as usize;
                }
                // (a step that would set the foot down where it already is helps nothing: the other foot goes. The loaded
                // foot on the falling side otherwise made the other set itself beside it again and again, a shuffle)
                let step_t = p.get(P::StepTime) * st * if self.stagger { p.get(P::StaggerQuick) } else { 1.0 };
                if (aim(k, step_t).0 - xz(s.parts[foot_of(k)].pos)).length() < 0.05 * sc {
                    k = 1 - k;
                }
                // (at an edge, no step over it: it teeters on its ankles and hips instead, and falls only if it must)
                let over_edge = self.edge && (aim(k, step_t).0 - xz(s.parts[foot_of(k)].pos)).dot(self.edge_dir) > 0.03 * sc;
                if over_edge {
                    self.out_for = 0.0;
                } else {
                    self.swing = k as i32;
                    self.phase = 0.0;
                    self.lifted = false;
                    self.from = s.parts[foot_of(k)].pos;
                    self.from_g = s.foot_ground[k].0;
                    self.to_g = self.from_g;
                    self.way_g = self.from_g;
                    self.steps += 1;
                    self.calm = 0.0;
                    if self.stagger {
                        self.weak = (self.weak - p.get(P::StaggerLoss)).max(0.2);
                    }
                }
            }
        }
        let step_time = p.get(P::StepTime) * st * if self.stagger { p.get(P::StaggerQuick) } else { 1.0 };
        if self.swing >= 0 {
            let k = self.swing as usize;
            // urgent steps are quicker
            // (at most 1.3 times quicker: a leg cannot swing a long step in much under a quarter of a second, and pressed
            // harder the foot came down short of where it was going)
            let urgency = (1.0 + (-cp_in / (0.25 * sc)).max(0.0)).min(1.3);
            self.phase += dt * urgency / step_time;
            let t_left = ((1.0 - self.phase).max(0.0)) * step_time / urgency;
            let (t2, crossing) = aim(k, t_left);
            self.crossing = crossing;
            // (where it comes down: the ground felt there, asked last step; and what lies on its way, felt a third and
            // two thirds along. Till the senses answer near enough, the ground it stands on)
            let f2 = xz(self.from);
            let felt = |at: Vec2| s.probed(at).filter(|(_, d)| *d < 0.1 * sc).map(|(g, _)| g);
            let to_ground = felt(t2);
            self.to_g = to_ground.map_or(ground, |g| g.0);
            let to_n = to_ground.map_or(Vector::Y, |g| g.1);
            self.way_g = [1.0 / 3.0, 2.0 / 3.0].iter().filter_map(|&u| felt(f2.lerp(t2, u))).fold(self.from_g.max(self.to_g), |m, g| m.max(g.0));
            for at in [t2, f2.lerp(t2, 1.0 / 3.0), f2.lerp(t2, 2.0 / 3.0)] {
                self.feel[self.n_feel] = at;
                self.n_feel += 1;
            }
            self.to_n = to_n;
            self.to = Vector::new(t2.x, self.to_g + plan.ankle_height, t2.y);
            if !sup[k] {
                self.lifted = true;
            }
            // (down again after lifting, near where it was going or late in the swing; or never lifted by the end of the
            // swing: given up as a step. A touch early and short is not a landing: the foot is lifted on)
            let near = (xz(s.parts[foot_of(k)].pos) - xz(self.to)).length() < 0.3 * (xz(self.to) - xz(self.from)).length().max(0.1 * sc);
            if (self.lifted && sup[k] && (near || self.phase > 0.9)) || self.phase > 1.7 || (!self.lifted && self.phase > 1.0) {
                self.crossed = if self.crossing && self.lifted { k as i32 } else { -1 };
                self.swing = -1;
                self.out_for = 0.0;
            }
        } else {
            self.calm += dt;
            if self.calm > 1.5 {
                self.steps = 0;
                self.stagger = false;
                self.urgency = 0.0;
                self.weak = (self.weak + dt * 0.3).min(1.0);
            }
        }

        // ---- the hips: where the centre of mass should go (the middle of the support), against where it is heading
        // (a foot on the ground that is not stepping stands, loaded or not: one carrying under the support's share flickered
        // in and out of it, and each time it was out it was reached in under the hip, so a body leaning on one foot drew
        // the other in across the ground, 9 cm in 3 s, until its feet stood together and it fell)
        let planted = |k: usize| (sup[k] || s.contact & (1 << foot_of(k)) != 0) && self.swing != k as i32;
        let stance_legs = [planted(0), planted(1)];
        let center = match (stance_legs[0], stance_legs[1]) {
            (true, true) => (xz(sole(0)) + xz(sole(1))) * 0.5,
            (true, false) => xz(sole(0)),
            (false, true) => xz(sole(1)),
            _ => xz(s.com),
        };
        let mut shift = (center - xz(s.com)) * p.get(P::AnkleGain) - xz(s.vel) / w0 * p.get(P::VelocityGain);
        let max_shift = p.get(P::MaxShift) * sc;
        if shift.length() > max_shift {
            shift = shift.normalize() * max_shift;
        }
        self.shift = shift;

        // ---- who carries the body, and how much each
        mp.stance = match (stance_legs[0], stance_legs[1]) {
            (true, true) => {
                let (a, b) = (xz(sole(0)), xz(sole(1)));
                let ab = a - b;
                let t = ((xz(s.com) - b).dot(ab) / ab.length_squared().max(1e-4)).clamp(0.05, 0.95);
                [t, 1.0 - t, 0.0, 0.0]
            }
            (true, false) => [1.0, 0.0, 0.0, 0.0],
            (false, true) => [0.0, 1.0, 0.0, 0.0],
            _ => [0.0; 4],
        };
        let (l1, l2) = lengths(plan, legs[0]);
        let knee = p.get(P::KneeBend);
        let leg_len = (l1 * l1 + l2 * l2 + 2.0 * l1 * l2 * knee.cos()).sqrt();
        // (none commanded: pulled down faster than gravity follows, both feet let go and the body fell free mid-step)
        let dip = 0.0;
        // (a landing taken in the legs: the hips let down by the crouch, rising as it eases off over about half a second)
        self.crouch *= (-dt / LAND_RISE).exp();
        let dip = dip + self.crouch;
        let pel_goal = Vector::new(pel.pos.x + shift.x, ground + plan.ankle_height + leg_len - dip, pel.pos.z + shift.y);
        self.pel_goal = pel_goal;

        // ---- the hip strategy: the trunk bends towards a capture point the ankles cannot bring back
        let err = cp - center;
        let over = |e: f32| (e.abs() - 0.04 * sc).max(0.0) * e.signum();
        // (a quick bend, at most about 20 degrees, and none while a foot swings: a stepping body keeps its trunk up;
        // held longer and further it folded the trunk flat on top of what a push at the chest already did)
        let hip_k = if self.swing >= 0 { 0.0 } else { p.get(P::HipStrategy) };
        // (and a crouch leans the trunk forward, as a squat does, so the body stays over its feet: upright in a crouch
        // it sat back past its heels after a landing and staggered away backwards)
        let bend_fwd = (hip_k * over(err.dot(xz(fwd))) / (0.2 * sc)).clamp(-0.25, 0.35) + self.crouch / sc * CROUCH_LEAN;
        let bend_side = (hip_k * over(err.dot(xz(left))) / (0.2 * sc)).clamp(-0.25, 0.25);
        // (staggering: the trunk leans the way it goes, the upper body ahead of the feet)
        let lean_in = p.get(P::StaggerLean) * self.urgency * st / sc;
        let bend_fwd = bend_fwd + (lean_in * xz(s.vel).dot(xz(fwd))).clamp(-0.2, 0.4);
        let bend_side = bend_side + (lean_in * xz(s.vel).dot(xz(left))).clamp(-0.25, 0.25);
        let pel_rot = yaw;

        // ---- legs
        let leg_w = p.get(P::LegStiffness) * self.weak.max(0.3);
        let swing_w = p.get(P::LegStiffness).max(4.0);
        for k in 0..2 {
            let chain = legs[k];
            let (th, sh, ft) = (chain[0], chain[1], chain[2]);
            let hip_off = plan.parts[th].joint - plan.parts[pelvis].joint;
            let foot_yaw = Rotation::from_rotation_y(heading_of(s.parts[ft].rot) * 0.5 + self.heading * 0.5);
            let pole = fwd;
            if stance_legs[k] {
                // from the planted foot to the wanted pelvis: the motors then carry the pelvis there
                let hip_w = pel_goal + pel_rot * hip_off;
                let ankle = s.parts[ft].pos;
                // (the sole lying on the ground it stands on: level on the flat, along a slope)
                let t = reach(plan, chain, hip_w, pel_rot, ankle, pole, on_slope(s.foot_ground[k].1, foot_yaw), 1.0);
                mp.target[th] = t[0];
                mp.target[sh] = t[1];
                mp.target[ft] = t[2];
                for &j in chain.iter() {
                    mp.stiffness[j] = leg_w;
                    mp.damping[j] = p.get(P::LegDamping);
                    mp.effort[j] = 1.0;
                    mp.gravity[j] = p.get(P::OpposeGravity);
                }
            } else if self.swing == k as i32 {
                // the swing: lift, carry, set down (and feel for the ground past the end)
                let e = smooth(self.phase);
                let from = xz(self.from);
                let to = xz(self.to);
                // (a crossing step goes forward first and across after, round the stance foot rather than through it)
                let at = if self.crossing {
                    let d = to - from;
                    let (f2, l2) = (xz(fwd), xz(left));
                    let (df, dl) = (d.dot(f2), d.dot(l2));
                    from + f2 * (df * smooth(self.phase / 0.6)) + l2 * (dl * smooth((self.phase - 0.3) / 0.6))
                } else {
                    from.lerp(to, e)
                };
                // (lifted while it is still far from where it is going: a foot let down by the clock alone touched the
                // ground short of the step)
                let left_to_go = ((xz(s.parts[ft].pos) - to).length() / (0.15 * sc)).min(1.0);
                // (up at once, the knee snapped up in the first fifth of the swing to break the foot from the ground: a
                // sine's slow start left a loaded foot on it; held while it travels; down near the end or the target)
                let up = smooth(self.phase / 0.2);
                let down = smooth((1.0 - self.phase) / 0.25).max(left_to_go * (self.phase < 1.0) as u8 as f32);
                // (from the ground it left to the ground it comes down on, lifted over the highest of them and of what
                // lies between; turned to lie on where it lands as it comes down)
                let base_g = self.from_g + (self.to_g - self.from_g) * e;
                let top = self.from_g.max(self.to_g).max(self.way_g);
                let lift = (p.get(P::StepHeight) * sc + (top - base_g)) * up.min(down);
                let y = base_g + plan.ankle_height + lift - 0.04 * sc * (self.phase - 1.0).max(0.0);
                let ankle = Vector::new(at.x, y, at.y);
                self.swing_at = ankle;
                let hip_w = s.parts[th].pos;
                let land_rot = foot_yaw.slerp(on_slope(self.to_n, foot_yaw), e);
                let t = reach(plan, chain, hip_w, s.parts[pelvis].rot, ankle, pole, land_rot, 1.0);
                mp.target[th] = t[0];
                mp.target[sh] = t[1];
                mp.target[ft] = t[2];
                for &j in chain.iter() {
                    mp.stiffness[j] = swing_w;
                    mp.damping[j] = 1.0;
                    mp.effort[j] = 1.0;
                    mp.gravity[j] = 1.0;
                }
            } else {
                // a foot off the ground and not stepping (hit, slipping): reach it down under the hip
                let hip_w = s.parts[th].pos;
                let under = Vector::new(hip_w.x, s.foot_ground[k].0 + plan.ankle_height, hip_w.z) + fwd * 0.05 * sc;
                let t = reach(plan, chain, hip_w, s.parts[pelvis].rot, under, pole, foot_yaw, 1.0);
                mp.target[th] = t[0];
                mp.target[sh] = t[1];
                mp.target[ft] = t[2];
                for &j in chain.iter() {
                    mp.stiffness[j] = swing_w;
                    mp.damping[j] = 1.0;
                    mp.effort[j] = 0.8;
                    mp.gravity[j] = 1.0;
                }
            }
        }

        // ---- the trunk: the base posture, bent by the hip strategy
        let spine = &plan.limbs.spine;
        let n_sp = (spine.len() - 1).max(1) as f32;
        for &j in spine.iter().skip(1) {
            mp.target[j] = base[j] * Rotation::from_rotation_x(bend_fwd / n_sp) * rz(bend_side / n_sp);
            mp.stiffness[j] = p.get(P::TrunkStiffness);
            mp.damping[j] = 1.0;
            mp.effort[j] = 1.0;
            mp.gravity[j] = 1.0;
        }
        // ---- the head kept level, facing the way the body faces
        if plan.limbs.head.len() >= 2 {
            let (nk, hd) = (plan.limbs.head[0], plan.limbs.head[1]);
            let (a, b) = orient_two(s, chest, yaw, 0.5);
            mp.target[nk] = a;
            mp.target[hd] = b;
            for j in [nk, hd] {
                mp.stiffness[j] = p.get(P::NeckStiffness);
                mp.damping[j] = 1.0;
                mp.effort[j] = 1.0;
                mp.gravity[j] = 1.0;
            }
        }
        // ---- the arms: hanging as the base pose has them, thrown out against a push
        let out = (p.get(P::ArmsOut) * (-(cp_in - margin)).max(0.0) / (0.12 * sc)).min(1.2);
        for (k, arm) in plan.limbs.arms.iter().enumerate() {
            if arm.is_empty() {
                continue;
            }
            let side = if k == 0 { 1.0 } else { -1.0 };
            let ua = arm[0];
            mp.target[ua] = base[ua] * rz(side * out);
            for &j in arm.iter() {
                mp.stiffness[j] = p.get(P::ArmStiffness) * (1.0 + 0.5 * out);
                mp.damping[j] = 1.0;
                mp.effort[j] = 0.7;
                mp.gravity[j] = 1.0;
                if j != ua {
                    mp.target[j] = base[j];
                }
            }
        }
        if self.swing >= 0 || cp_in < margin || s.vel.length() > 0.25 {
            Outcome::Busy
        } else {
            Outcome::Steady
        }
    }
}
