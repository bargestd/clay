// Moving by motion capture (Kobina, 29 Oct 2026: people move by motion capture for the common moves, and react as
// Euphoria's do when something happens to them). A loop (a walk, a run: clip.rs) plays through the muscles, and the
// pelvis and the chest are pinned to where the clip has them along a track (the get-up's capped pins: Euphoria's cheat
// forces, PuppetMaster's pins). The muscles carry the posture, and the legs whose feet the clip has down carry the
// weight; the pins carry what a walking body of joint springs has no controller for, its balance. The track goes the
// way the body is sent, turning towards it at move.turn, and the clip's own sway rides on it. Turning, the whole clip
// leans into the turn about the ground under it (atan of speed x turn rate over g, as a person leans), so gravity gives
// the turn its push rather than the pins; and a foot on the ground keeps the way it pointed when it landed, its hip
// twisting under the turning body (as far as the hip goes), while a swinging foot comes round to the new way before
// it lands. Without that a planted leg held the clip's straight-ahead twist against the turn, and the body was dragged
// off its path.
//
// It sets off and stops where the feet pass each other (the pose nearest standing): from standing, the joints go to
// the clip's pose there while the clip waits, then it comes up to speed (move.ramp); asked to stop, it slows, finishes
// the step to that pose, and the joints and pins take it to standing over the middle of its feet.
//
// Knocked further off its path than the pins hold (move.give), it stumbles on in its walk (stagger.walk; Euphoria's
// staggers keep the feet going): the track follows the body instead of pulling it back, the pins ease off, and each
// swinging foot is carried towards the body's capture point (where the knock is taking it, against where the clip
// has it), so it lands under the body and the stance leg, going back to the clip's pose over it, brings the body back
// (the foot placement of walking controllers such as SIMBICON); the arms flail. Caught, the pins come back. Tipped too
// far, carried off faster than steps catch, or not caught in time, it lets go: the nervous system has the body as it
// is, moving, and balance steps, staggers or falls as it would from standing; once it stands steady again for
// move.resume it walks on from where it stands. Reactions (a flinch, a look, a hand to a wound, bracing) lie over the walk as over
// standing.
//
// The feet are laid for a body of joint springs: a body's foot is one rigid piece from heel to toe, Mixamo's bends at
// the toes, so laid as the clip has it a pushing-off toe went 9 cm into the ground and a swinging one scraped 2 to 3 cm
// under it, propping the body up on the wrong foot; and a swinging leg on springs trails its target, so the clip's own
// clearance (a centimetre or two, as people walk) left none. A swinging ankle is lifted by up to SWING_LIFT over its
// swing (a sine, by the clip's own contacts), the hip and knee bent for it (the thigh and shin turned the least way
// that does it, so the clip's twist stays); then each foot is turned about its ankle, no more than it must be, so
// neither its heel nor its toe goes below the ground (a swinging foot clears it by FOOT_CLEAR).
//
// Cost: two clip samples and two forward passes along the spine and down the legs a step (now and a frame ahead), the
// pins' sum over the parts; at the start, one pass over the clip's frames for where the feet pass; nothing allocated.
use super::super::clip::Clip;
use super::super::plan::{BodyPlan, Role};
use super::super::pose::{blend, heading_of, local, xz, Pose, REST};
use super::super::senses::Senses;
use super::getup::{pins, Handle};
use super::params::{Params, P};
use crate::creature::muscle::MotorPlan;
use rapier3d::prelude::*;

/// the pins hold with move.pin x the clip's speed over this (m/s, the reference adult's) on a clip faster than it: a run
/// (4.4 m/s) on 0.5 of its weight sank under its landings and lagged its pins, and let go within 4 to 15 s; from 1.25
/// of its weight four bodies (25 to 95 kg) ran 30 s. A walk (1.47 m/s) keeps move.pin
const PIN_PACE: f32 = 1.5;
/// ... and on such a clip a jump in the centre of mass's speed along the ground of this much in a step (m/s, the
/// reference adult's: 45 N s on 75 kg) is a knock, whether or not it carries the body move.give off its path. A run's own
/// toe-offs jolt it up to 0.54 m/s in a step
const KNOCK_DV: f32 = 0.6;
/// seconds (the reference adult's) the joints take from how the body stands to the clip's pose, before it sets off
const SETTLE: f32 = 0.35;
/// seconds after the clip stops in which the joints go to the standing pose and the pins to standing over the feet
const FINISH: f32 = 0.4;
/// slowing to a stop, the clip keeps this much of its speed until where the feet pass is as far ahead as slowing from
/// it to nothing takes
const STOP_CRAWL: f32 = 0.3;
/// it lets go when tipped this far (rad), whatever the pins hold
const TIP_GIVE: f32 = 0.6;
/// a swinging foot's heel and toe clear the ground by this much (m, the reference adult's)
const FOOT_CLEAR: f32 = 0.012;
/// a swinging ankle is lifted by this much at the middle of its swing (m, the reference adult's)
const SWING_LIFT: f32 = 0.04;
/// a swinging foot's clearance is all there once its lift is this share of the most (1/CLEAR_IN)
const CLEAR_IN: f32 = 10.0;
/// a laid knee bends towards the clip's knee and this much (of the thigh's length) the way the thigh faces
const KNEE_FORWARD: f32 = 0.05;
/// the pelvis's ground follows the lowest foot planted or coming down with this time constant (s): a step up is taken
/// as the weight goes onto the higher foot, a step down as the foot heads for the lower ground
const GROUND_EASE: f32 = 0.12;
/// a swinging foot is over a bump on its way once its lift is this share of the most (1/OVER_IN)
const OVER_IN: f32 = 2.5;
/// the pelvis's ground stands at most this far (m, the reference adult's) over the lower planted foot's
const REACH_SLACK: f32 = 0.04;
/// a foot the clip has down but this far over its ground (m, the reference adult's) and touching nothing: the clip
/// goes on at WAIT_RATE of its speed till it lands
const WAIT_ABOVE: f32 = 0.04;
const WAIT_RATE: f32 = 0.3;

/// the most it leans into a turn (rad), and how quickly the lean follows the turn (s)
const LEAN_MAX: f32 = 0.35;
const LEAN_TIME: f32 = 0.2;
/// a swinging foot's hip twist (move.twist) comes round to none in about this long (s)
const TWIST_BACK: f32 = 0.12;
/// stumbling on: the most a swinging foot is carried off the clip's place (m, the reference adult's); a planted foot's
/// carry eases out over this long (s), its leg bringing the body back over it
const CARRY_MAX: f32 = 0.38;
const CARRY_EASE: f32 = 0.3;
/// stumbling on: it lets go when carried off faster than this against the clip (m/s), or not caught within this long
/// (s); caught once its speed against the clip stays under this (m/s) for this long (s)
const STUMBLE_FAST: f32 = 1.5;
const STUMBLE_LONG: f32 = 2.5;
const CAUGHT_SPEED: f32 = 0.2;
const CAUGHT_FOR: f32 = 0.35;
/// ... or under this share of the clip's own speed, when that is more (a run's)
const CAUGHT_PACE: f32 = 0.12;
/// the track catches up with the body, stumbling, in about this long (s)
const TRACK_FOLLOW: f32 = 0.08;

#[inline]
fn smooth(t: f32) -> f32 {
    let t = t.clamp(0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}

/// a turn about the vertical
#[inline]
fn yaw_rot(a: f32) -> Rotation {
    Rotation::from_rotation_y(a)
}

/// the shortest turn from `a` to `b` (rad)
#[inline]
fn wrap(d: f32) -> f32 {
    (d + std::f32::consts::PI).rem_euclid(std::f32::consts::TAU) - std::f32::consts::PI
}

/// where part `i`'s joint is and how it is turned, the pelvis at `root` turned `rot`, its joints as in `pose`
fn place(plan: &BodyPlan, pose: &Pose, root: Vector, rot: Rotation, i: usize) -> (Vector, Rotation) {
    let par = plan.parts[i].parent;
    if par < 0 {
        return (root, rot);
    }
    let (p, r) = place(plan, pose, root, rot, par as usize);
    (p + r * (plan.parts[i].joint - plan.parts[par as usize].joint), r * pose[i])
}

/// The legs in `pose` laid for the body (the pelvis at `root` turned `rot`): each ankle lifted by `lift` (m) and carried
/// along the ground by `carry` (world) with the thigh and shin turned the least way that does it, the foot keeping its
/// turn; then each foot turned about its ankle, as little as it must, so its sole's heel and toe stay over its floor
/// (`floor`: the height under the sole's middle and the ground's normal there; a slope is a plane through it).
#[allow(clippy::too_many_arguments)]
fn lay_feet(plan: &BodyPlan, pose: &mut Pose, root: Vector, rot: Rotation, floor: [(f32, Vector); 2], lift: [f32; 2], carry: [Vector; 2]) {
    for (k, leg) in plan.limbs.legs.iter().enumerate().take(2) {
        let Some(&foot) = leg.last() else { continue };
        if plan.parts[foot].role != Role::Foot || leg.len() < 3 {
            continue;
        }
        if lift[k] > 1e-4 || carry[k].length_squared() > 1e-8 {
            let (thigh, shin) = (leg[0], leg[1]);
            let hip_par = plan.parts[thigh].parent as usize;
            let (pp, pr) = place(plan, pose, root, rot, hip_par);
            let hip = pp + pr * (plan.parts[thigh].joint - plan.parts[hip_par].joint);
            let rh = pr * pose[thigh];
            let knee = hip + rh * (plan.parts[shin].joint - plan.parts[thigh].joint);
            let rs = rh * pose[shin];
            let ankle = knee + rs * (plan.parts[foot].joint - plan.parts[shin].joint);
            let rf = rs * pose[foot];
            let (l1, l2) = ((plan.parts[shin].joint - plan.parts[thigh].joint).length(), (plan.parts[foot].joint - plan.parts[shin].joint).length());
            let to = ankle + Vector::Y * lift[k] + carry[k];
            // (bent towards the clip's knee, and a little the way the thigh faces: a leg near straight at push off had
            // the clip's knee almost on the line from hip to ankle, and what was left of it to bend by swung the knee
            // from side to side, 6 mm a step; bent the way the thigh faces alone, a stumble's carried foot fell more)
            let knee2 = super::super::pose::two_bone(hip, to, l1, l2, knee - hip + rh * Vector::Z * (KNEE_FORWARD * l1));
            let a1 = Rotation::from_rotation_arc((knee - hip).normalize_or(Vector::NEG_Y), (knee2 - hip).normalize_or(Vector::NEG_Y));
            let rh2 = a1 * rh;
            let a2 = Rotation::from_rotation_arc((a1 * (ankle - knee)).normalize_or(Vector::NEG_Y), (to - knee2).normalize_or(Vector::NEG_Y));
            let rs2 = a2 * a1 * rs;
            pose[thigh] = local(pr, rh2);
            pose[shin] = local(rh2, rs2);
            pose[foot] = local(rs2, rf);
        }
        let Some(pr) = plan.parts[foot].prims.first() else { continue };
        let c = pr.local.translation;
        let heel = c + Vector::new(0.0, -pr.dims[1], -pr.dims[2]);
        let toe = c + Vector::new(0.0, -pr.dims[1], pr.dims[2]);
        let par = plan.parts[foot].parent as usize;
        let (ankle, shin) = {
            let (p, r) = place(plan, pose, root, rot, par);
            (p + r * (plan.parts[foot].joint - plan.parts[par].joint), r)
        };
        // (the floor under heel and toe: the plane of the ground through where it was felt under the sole's middle)
        let (fy, fnorm) = floor[k];
        let n = if fnorm.y > 0.3 { fnorm } else { Vector::Y };
        let r0 = shin * pose[foot];
        let mid = ankle + r0 * c;
        let plane = |q: Vector| fy - (n.x * (q.x - mid.x) + n.z * (q.z - mid.z)) / n.y;
        let (floor_t, floor_h) = (plane(ankle + r0 * toe), plane(ankle + r0 * heel));
        // (a turn about the foot's own x, its ankle's bend. Each sole point's height is a sine of the turn, so the turn
        // that brings it to the floor is solved, not stepped to: a low toe goes up the way a foot bends up, a low heel
        // the way it points, so the answer moves with the clip. Stepped, the toe of a foot the clip points down at push
        // off passed under the ankle, where either way raises it, and the foot flipped 1.5 rad between steps.)
        let r = shin * pose[foot];
        let (wt, wh) = (sole_wave(r, ankle.y, toe), sole_wave(r, ankle.y, heel));
        let mut a = 0.0;
        if wave_at(wt, 0.0) < floor_t {
            a = turn_to(wt, floor_t, -1.0, TOE_UP_MAX);
        } else if wave_at(wh, 0.0) < floor_h {
            a = turn_to(wh, floor_h, 1.0, HEEL_UP_MAX);
        }
        // (an ankle too low for both: the turn nearest that holds heel and toe at one height over their floors)
        if a != 0.0 && (wave_at(wt, a) - floor_t).min(wave_at(wh, a) - floor_h) < -1e-4 {
            let level = (wt.0 - floor_t - wh.0 + floor_h, wt.1 - wh.1, wt.2 - wh.2);
            a = match wave_roots(level, 0.0) {
                Some((x, y)) => if x.abs() < y.abs() { x } else { y },
                None => a,
            };
        }
        if a != 0.0 {
            pose[foot] = pose[foot] * Rotation::from_axis_angle(Vector::X, a);
        }
    }
}

/// the most a foot is turned to keep its toe over the ground (bent up) or its heel (pointed), rad
const TOE_UP_MAX: f32 = 1.3;
const HEEL_UP_MAX: f32 = 1.0;

/// the height of a point `pt` of a foot turned `r` (its ankle at height `y0`) as the foot turns about its own x by a:
/// k + p cos a + q sin a, as (k, p, q)
fn sole_wave(r: Rotation, y0: f32, pt: Vector) -> (f32, f32, f32) {
    let (ry, rz) = (r * Vector::Y, r * Vector::Z);
    (y0 + (r * Vector::new(pt.x, 0.0, 0.0)).y, ry.y * pt.y + rz.y * pt.z, rz.y * pt.y - ry.y * pt.z)
}

fn wave_at(w: (f32, f32, f32), a: f32) -> f32 {
    w.0 + w.1 * a.cos() + w.2 * a.sin()
}

/// the two turns (rad, in -pi..pi) where the wave is at `f`, if it ever is
fn wave_roots(w: (f32, f32, f32), f: f32) -> Option<(f32, f32)> {
    let amp = w.1.hypot(w.2);
    if amp < 1e-6 {
        return None;
    }
    let m = (f - w.0) / amp;
    if m.abs() > 1.0 {
        return None;
    }
    let (phi, d) = (w.2.atan2(w.1), m.acos());
    let wrap = |x: f32| (x + std::f32::consts::PI).rem_euclid(std::f32::consts::TAU) - std::f32::consts::PI;
    Some((wrap(phi - d), wrap(phi + d)))
}

/// the least turn the way `dir` (+1 or -1) that brings the wave up to `f`, at most `max`; where it never gets there that
/// way, the turn that way that brings it highest
fn turn_to(w: (f32, f32, f32), f: f32, dir: f32, max: f32) -> f32 {
    let best = match wave_roots(w, f) {
        Some((x, y)) => [x, y].into_iter().filter(|a| a * dir >= 0.0).map(f32::abs).fold(f32::INFINITY, f32::min),
        None => f32::INFINITY,
    };
    if best.is_finite() {
        return dir * best.min(max);
    }
    let top = w.2.atan2(w.1);
    if top * dir > 0.0 { top.clamp(-max, max) } else { 0.0 }
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Phase {
    /// from how it stands to the clip's pose, the clip waiting
    Settle,
    /// on its way (coming up to speed, or slowing)
    Going,
    /// the clip stopped: to the standing pose
    Finish,
}

pub struct Mover {
    /// the clip played (an index into the simulation's clips), or usize::MAX
    pub clip: usize,
    /// the clip's time within its cycle (s, the clip's own)
    pub t: f32,
    /// the times in the cycle where the feet pass each other (the pose nearest standing)
    pass: [f32; 2],
    /// each foot's swing in the cycle as the clip has it: when it leaves the ground and how long it is off (s)
    swing: [[f32; 2]; 2],
    /// the cycle's mean path now (world; its height unused) and the way it goes
    track: Vector,
    pub yaw: f32,
    /// how far it leans into its turn (rad; towards its left, +, when turning left)
    pub lean: f32,
    /// each leg's twist at the hip that keeps a planted foot pointing the way it landed (rad), and whether the clip had
    /// that foot down last step
    twist: [f32; 2],
    was_down: [bool; 2],
    /// how far up to speed (0..1), and whether it is slowing to a stop
    pub go: f32,
    pub stopping: bool,
    /// slowing to rest where the feet pass (the crawl is over)
    halting: bool,
    pub phase: Phase,
    /// time in this phase, and since the clip last changed (the joints blend from the old clip's pose)
    since: f32,
    mix: f32,
    ground_y: f32,
    /// the joints, and where the pins held, when this phase began
    from: Pose,
    from_pos: [Vector; 2],
    from_rot: [Rotation; 2],
    pub handles: [Handle; 2],
    pose: Pose,
    pub touch: u32,
    /// where the clip has the pelvis now (laid this step)
    pub root: (Vector, Rotation),
    /// how far the pelvis is from its pin (m), and the pins' force last step against the body's weight (read-outs)
    pub off: f32,
    pub help: f32,
    /// stumbling on in its walk: how much (0..1; the pins ease off by it), for how long (s; < 0 not stumbling), how long
    /// it has been nearly caught (s); each foot carried off the clip's place (world, along the ground)
    pub stumble: f32,
    pub stumble_t: f32,
    caught_for: f32,
    caught: bool,
    carry: [Vector; 2],
    /// the pelvis's speed against its pin's, along the ground, eased over a step (a walk's own sway is in both)
    pub drift: Vector,
    /// the ground under the walk (Mover::feel): each foot's floor and the ground's normal there, and for a swinging
    /// foot where it lifted (xz, its ground), where it will come down (xz, its ground, felt) and how far the ground half
    /// way stands above the line between them (a kerb or a stair's edge on its way); whether the clip has each foot
    /// swinging; places to feel next step
    floor: [f32; 2],
    floor_n: [Vector; 2],
    lift_at: [Vec2; 2],
    lift_g: [f32; 2],
    land_at: [Vec2; 2],
    land_g: [f32; 2],
    land_n: [Vector; 2],
    bump: [f32; 2],
    in_swing: [bool; 2],
    /// the clip's own speed (m/s, the reference adult's): the pins grow with it past a walk's (PIN_PACE)
    pace: f32,
    /// the centre of mass's speed last step (a blow is its jump)
    vel_was: Vector,
    pub asks: [Vec2; 4],
    pub n_asks: usize,
}

impl Default for Mover {
    fn default() -> Self {
        Mover {
            clip: usize::MAX,
            t: 0.0,
            pass: [0.0; 2],
            swing: [[0.0; 2]; 2],
            track: Vector::ZERO,
            yaw: 0.0,
            lean: 0.0,
            twist: [0.0; 2],
            was_down: [true; 2],
            go: 0.0,
            stopping: false,
            halting: false,
            phase: Phase::Settle,
            since: 0.0,
            mix: f32::MAX,
            ground_y: 0.0,
            from: REST,
            from_pos: [Vector::ZERO; 2],
            from_rot: [Rotation::IDENTITY; 2],
            handles: [Handle::default(); 2],
            pose: REST,
            touch: 0,
            root: (Vector::ZERO, Rotation::IDENTITY),
            off: 0.0,
            help: 0.0,
            stumble: 0.0,
            stumble_t: -1.0,
            caught_for: 0.0,
            caught: false,
            carry: [Vector::ZERO; 2],
            drift: Vector::ZERO,
            floor: [0.0; 2],
            floor_n: [Vector::Y; 2],
            lift_at: [Vec2::ZERO; 2],
            lift_g: [0.0; 2],
            land_at: [Vec2::ZERO; 2],
            land_g: [0.0; 2],
            land_n: [Vector::Y; 2],
            bump: [0.0; 2],
            in_swing: [false; 2],
            pace: 0.0,
            vel_was: Vector::ZERO,
            asks: [Vec2::ZERO; 4],
            n_asks: 0,
        }
    }
}

/// The times in a loop where the feet pass each other along its way (the gap between the ankles along +z changes sign),
/// at most two; [0, half a cycle] when it has none.
fn passing(plan: &BodyPlan, c: &Clip) -> [f32; 2] {
    let (Some(&fl), Some(&fr)) = (plan.limbs.legs[0].last(), plan.limbs.legs[1].last()) else { return [0.0, c.duration() * 0.5] };
    let mut pose = REST;
    let gap = |f: usize, pose: &mut Pose| {
        let s = c.sample(f as f32 / c.fps, pose);
        place(plan, pose, s.pos, s.rot, fl).0.z - place(plan, pose, s.pos, s.rot, fr).0.z
    };
    let mut out = [f32::NAN; 2];
    let mut k = 0;
    let first = gap(0, &mut pose);
    let mut prev = first;
    for f in 1..=c.len {
        let g = if f == c.len { first } else { gap(f, &mut pose) };
        if k < 2 && (prev < 0.0) != (g < 0.0) {
            let u = prev / (prev - g);
            out[k] = (f as f32 - 1.0 + u) / c.fps;
            k += 1;
        }
        prev = g;
    }
    if k == 0 {
        return [0.0, c.duration() * 0.5];
    }
    if k == 1 {
        out[1] = out[0];
    }
    out
}

/// Each foot's longest time off the ground in a loop, by the clip's contacts: when it leaves and how long it is off
/// (s); [0, 0] for a foot never off it.
fn swings(plan: &BodyPlan, c: &Clip) -> [[f32; 2]; 2] {
    let mut out = [[0.0f32; 2]; 2];
    let r = c.rec();
    for (k, leg) in plan.limbs.legs.iter().enumerate().take(2) {
        let Some(&foot) = leg.last() else { continue };
        let down = |f: usize| (c.frames[(f % c.len) * r] as u32) & (1 << foot) != 0;
        // (from a frame it is down, round the cycle once: the longest run up)
        let Some(start) = (0..c.len).find(|&f| down(f)) else { continue };
        let (mut best, mut run, mut from) = ((0usize, 0usize), 0usize, 0usize);
        for i in 1..=c.len {
            let f = start + i;
            if !down(f) {
                if run == 0 {
                    from = f;
                }
                run += 1;
                if run > best.1 {
                    best = (from, run);
                }
            } else {
                run = 0;
            }
        }
        if best.1 > 0 {
            // (off from the frame after the last down, back down at the frame after the last up)
            out[k] = [((best.0 % c.len) as f32 - 0.5) / c.fps, best.1 as f32 / c.fps];
        }
    }
    out
}

impl Mover {
    /// how far foot `k`'s ankle is lifted (m, the reference adult's) at cycle time `t`: a sine over its swing
    fn swing_lift(&self, k: usize, t: f32, period: f32) -> f32 {
        let [from, len] = self.swing[k];
        if len <= 0.0 {
            return 0.0;
        }
        let u = (t - from).rem_euclid(period) / len;
        if u >= 1.0 { 0.0 } else { SWING_LIFT * (std::f32::consts::PI * u).sin() }
    }

    /// where the clip has the pelvis and the chest at cycle time `t` with the track at `track`, in the world (the
    /// parts' turns in self.pose), and the parts it has on the ground
    fn lay(&mut self, plan: &BodyPlan, c: &Clip, t: f32, track: Vector) -> ([Vector; 2], [Rotation; 2], u32) {
        let smp = c.sample(t, &mut self.pose);
        let k = plan.scale_len;
        // (the clip's sway about its mean path: where the pelvis is against where the cycle's steady travel has it)
        let sway = smp.pos - c.root_at(0.0) - c.travel * (t / c.duration());
        let yr = yaw_rot(self.yaw);
        let flat = yr * Vector::new(sway.x, 0.0, sway.z) * k;
        let p0 = Vector::new(track.x + flat.x, self.ground_y + smp.pos.y * k, track.z + flat.z);
        let mut r0 = yr * smp.rot;
        if self.lean.abs() > 1e-4 {
            // (leaning into the turn about the pelvis: its left (+x turned) comes down for a left turn, and the next foot
            // lands out from under it)
            let tilt = Rotation::from_axis_angle(yr * Vector::Z, -self.lean);
            r0 = tilt * r0;
        }
        // (a planted foot's hip twisted under the turn: the thigh about its own length)
        for (j, leg) in plan.limbs.legs.iter().enumerate().take(2) {
            if let Some(&thigh) = leg.first() {
                if self.twist[j].abs() > 1e-4 {
                    self.pose[thigh] = self.pose[thigh] * Rotation::from_rotation_y(self.twist[j]);
                }
            }
        }
        let lift = [self.swing_lift(0, t, c.duration()) * k, self.swing_lift(1, t, c.duration()) * k];
        // (a swinging foot's clearance comes in and goes with its lift, over the first and last few steps of its swing:
        // all at once, as the clip's contacts change, it turned the foot a few degrees in a step, a centimetre at the
        // toe; over the first sixth of the swing, a stumbling foot scuffed and more fell)
        let clear = lift.map(|l| FOOT_CLEAR * k * (CLEAR_IN * l / (SWING_LIFT * k)).min(1.0));
        // (each foot on its own floor: the ankle raised by its floor over the pelvis's ground, and a swinging one over the
        // highest ground on its way as its lift comes in, over the first eighth of the swing or so: up a kerb or a stair
        // before it gets there)
        let mut rise = [0.0f32; 2];
        let mut floors = [(0.0f32, Vector::Y); 2];
        for j in 0..2 {
            let over = if self.in_swing[j] { self.bump[j] * (OVER_IN * lift[j] / (SWING_LIFT * k)).min(1.0) } else { 0.0 };
            rise[j] = lift[j] + self.floor[j] - self.ground_y + over;
            floors[j] = (self.floor[j] + clear[j] + over, self.floor_n[j]);
        }
        lay_feet(plan, &mut self.pose, p0, r0, floors, rise, self.carry);
        let spine = &plan.limbs.spine;
        let (mut p, mut r) = (p0, r0);
        for w in spine.windows(2) {
            p += r * (plan.parts[w[1]].joint - plan.parts[w[0]].joint);
            r = r * self.pose[w[1]];
        }
        ([p0, p], [r0, r], smp.touch)
    }

    /// Sets off on clip `clip` from how the body stands now, facing the way it faces.
    pub fn begin(&mut self, plan: &BodyPlan, s: &Senses, clips: &[Clip], clip: usize) {
        let c = &clips[clip];
        self.clip = clip;
        self.pass = passing(plan, c);
        self.swing = swings(plan, c);
        self.pace = c.travel.length() / c.duration();
        self.vel_was = s.vel;
        self.t = self.pass[0];
        let pelvis = plan.limbs.spine[0];
        self.yaw = heading_of(s.parts[pelvis].rot);
        // (the ground: the lower of the feet's; each foot standing on its own)
        self.floor = [s.foot_ground[0].0, s.foot_ground[1].0];
        self.floor_n = [s.foot_ground[0].1, s.foot_ground[1].1];
        self.ground_y = self.floor[0].min(self.floor[1]);
        self.in_swing = [false; 2];
        self.n_asks = 0;
        // (the track where the clip then has the pelvis right where it is)
        let smp = c.sample(self.t, &mut self.pose);
        let sway = smp.pos - c.root_at(0.0) - c.travel * (self.t / c.duration());
        let flat = yaw_rot(self.yaw) * Vector::new(sway.x, 0.0, sway.z) * plan.scale_len;
        self.track = Vector::new(s.parts[pelvis].pos.x - flat.x, 0.0, s.parts[pelvis].pos.z - flat.z);
        self.go = 0.0;
        self.halting = false;
        self.lean = 0.0;
        self.twist = [0.0; 2];
        self.was_down = [true; 2];
        self.stopping = false;
        self.off = 0.0;
        self.help = 0.0;
        self.stumble = 0.0;
        self.stumble_t = -1.0;
        self.caught_for = 0.0;
        self.caught = false;
        self.carry = [Vector::ZERO; 2];
        self.drift = Vector::ZERO;
        self.mix = f32::MAX;
        self.start_phase(Phase::Settle, plan, s);
    }

    /// Another clip (walk to run), at the same point of its cycle; the joints blend over the settling time.
    pub fn switch(&mut self, plan: &BodyPlan, s: &Senses, clips: &[Clip], clip: usize) {
        let (Some(old), Some(new)) = (clips.get(self.clip), clips.get(clip)) else { return };
        let phase = self.t / old.duration();
        self.clip = clip;
        self.pass = passing(plan, new);
        self.swing = swings(plan, new);
        self.pace = new.travel.length() / new.duration();
        self.t = phase * new.duration();
        self.from = self.pose;
        for (k, hd) in self.handles.iter().enumerate() {
            self.from_pos[k] = hd.pos;
            self.from_rot[k] = hd.rot;
        }
        let _ = s;
        self.mix = 0.0;
    }

    fn start_phase(&mut self, ph: Phase, plan: &BodyPlan, s: &Senses) {
        self.phase = ph;
        self.since = 0.0;
        for i in 1..s.n {
            let p = plan.parts[i].parent as usize;
            self.from[i] = local(s.parts[p].rot, s.parts[i].rot);
        }
        let parts = [plan.limbs.spine[0], *plan.limbs.spine.last().unwrap()];
        for (k, &part) in parts.iter().enumerate() {
            self.handles[k].part = part;
            self.from_pos[k] = s.parts[part].pos;
            self.from_rot[k] = s.parts[part].rot;
        }
    }

    /// This step's joint targets and pins. Some(true) while it moves; Some(false) once it has stopped and stands (balance
    /// takes it); None when it was knocked off its path (the nervous system takes it as it is). `heading`: the way it is
    /// sent; `base`: the standing pose.
    #[allow(clippy::too_many_arguments)]
    pub fn step(&mut self, plan: &BodyPlan, s: &Senses, p: &Params, clips: &[Clip], heading: f32, base: &Pose, mp: &mut MotorPlan, dt: f32) -> Option<bool> {
        let c = clips.get(self.clip)?;
        let st = plan.scale_time;
        let rate = 1.0 / st;
        let period = c.duration();
        self.since += dt;
        self.mix = (self.mix + dt).min(1e6);
        // ---- how fast, which way
        let ramp = p.get(P::MoveRamp) * st;
        match self.phase {
            Phase::Settle => {
                if self.since >= SETTLE * st {
                    let at = self.since;
                    self.phase = Phase::Going;
                    self.since = at - SETTLE * st;
                }
            }
            Phase::Going if self.stopping => {
                // (slowing, it keeps a crawl until the feet are about to pass, then comes to rest there: from `go`, slowing at
                // 1/ramp a second, the clip runs on go^2 ramp / 2 x rate)
                let stop_in = self.go * self.go * ramp * 0.5 * rate + dt * rate * self.go;
                self.halting |= self.pass.iter().any(|&q| (q - self.t).rem_euclid(period) <= stop_in);
                let floor = if self.halting { 0.0 } else { STOP_CRAWL };
                self.go = (self.go - dt / ramp).max(floor);
                if self.go <= 0.0 {
                    self.start_phase(Phase::Finish, plan, s);
                    // (from the clip's pose where it rests and where the pins held: no jump in what they ask)
                    self.from = self.pose;
                    for (k, hd) in self.handles.iter().enumerate() {
                        self.from_pos[k] = hd.pos;
                        self.from_rot[k] = hd.rot;
                    }
                }
            }
            Phase::Going => self.go = (self.go + dt / ramp).min(1.0),
            Phase::Finish => {}
        }
        if self.phase == Phase::Finish {
            return Some(self.finish(plan, s, p, base, mp, dt));
        }
        // (a foot the clip has set down that is still well above its ground, stepping down a kerb or off a ledge: the
        // clip waits for it, slowed, so the leg behind does not lift while it still carries the body; by the clip alone
        // that leg folded to 86 degrees at the knee and the body sank below its pins). Only stepping down, to ground
        // lower than it lifted from: on the flat a run's foot lands a little late, and as the clip waited for it the body
        // flew on 14 cm past its pins, a knock every second or two
        let mut wait = false;
        for (k, leg) in plan.limbs.legs.iter().enumerate().take(2) {
            if let Some(&f) = leg.last() {
                let above = s.parts[f].pos.y - self.floor[k] - plan.ankle_height;
                let down = self.floor[k] < self.lift_g[k] - WAIT_ABOVE * plan.scale_len;
                if down && self.touch & (1 << f) != 0 && s.contact & (1 << f) == 0 && above > WAIT_ABOVE * plan.scale_len {
                    wait = true;
                }
            }
        }
        let rate_was = self.go;
        if wait {
            self.go *= WAIT_RATE;
        }
        let turned = self.go_on(plan, p, c, heading, xz(s.vel).length(), dt);
        self.go = rate_was;
        self.feel(plan, s, c, self.t, dt);
        let (pos, rot, touch) = self.lay(plan, c, self.t, self.track);
        self.root = (pos[0], rot[0]);
        let pose = self.pose;
        // (a frame ahead, for the pins' speed)
        let h = 1.0 / c.fps;
        let ahead_track = self.track + yaw_rot(self.yaw) * (c.travel * (plan.scale_len * h / period));
        let (ahead, ahead_rot, _) = self.lay(plan, c, (self.t + h).rem_euclid(period), ahead_track);
        self.pose = pose;
        let settling = self.phase == Phase::Settle;
        let k_in = if settling { smooth(self.since / (SETTLE * st)) } else { smooth(self.mix / (SETTLE * st)) };
        let speed = rate * self.go / h;
        for (k, hd) in self.handles.iter_mut().enumerate() {
            hd.pos = self.from_pos[k].lerp(pos[k], k_in);
            hd.rot = blend(self.from_rot[k], rot[k], k_in);
            hd.vel = (ahead[k] - pos[k]) * speed;
            // (its turning: the clip's a frame ahead, and the way it goes turning)
            let q = ahead_rot[k] * rot[k].inverse();
            let q = if q.w < 0.0 { -q } else { q };
            let (axis, ang) = q.to_axis_angle();
            hd.spin = axis * (ang * speed) + Vector::Y * (turned / dt);
            hd.lift = 0.0;
        }
        self.touch = touch;
        // ---- the joints: the clip's pose, its speed fed forward
        mp.follow = true;
        let stiff = p.get(P::MoveStiffness);
        for i in 1..s.n {
            mp.target[i] = blend(self.from[i], pose[i], k_in);
            mp.stiffness[i] = stiff;
            mp.damping[i] = 1.0;
            mp.effort[i] = 1.0;
            mp.gravity[i] = p.get(P::OpposeGravity);
        }
        // the legs whose feet the clip has down carry the body (none in a run's flight)
        let mut stance = [0.0f32; 2];
        for (k, leg) in plan.limbs.legs.iter().enumerate().take(2) {
            if let Some(&f) = leg.last() {
                if touch & (1 << f) != 0 && plan.parts[f].role == Role::Foot {
                    stance[k] = 1.0;
                }
            }
        }
        let sum = stance[0] + stance[1];
        mp.stance = if sum > 0.0 { [stance[0] / sum, stance[1] / sum, 0.0, 0.0] } else { [0.0; 4] };
        // ---- knocked off its path: it stumbles on, or (tipped, carried off too fast, not caught in time) lets go
        let pel = s.parts[self.handles[0].part].pos;
        self.off = (pel - self.handles[0].pos).length();
        // (a blow: the centre of mass's speed along the ground jumping in a step)
        let jolt = xz(s.vel - self.vel_was).length();
        self.vel_was = s.vel;
        if settling {
            return Some(true);
        }
        // (tipped from the clip's chest, not from upright: a run leans forward 15 to 25 degrees of its own)
        let tipped = s.up.dot(self.handles[1].rot * Vector::Y).clamp(-1.0, 1.0).acos();
        if tipped > TIP_GIVE {
            return None;
        }
        // (on a clip faster than a walk, a blow is a knock however little it moves the body: pins that carry a run
        // took 120 N s from the side 12 cm off its path and ran on as if nothing had happened)
        let blow = self.pace > PIN_PACE && jolt > KNOCK_DV * plan.scale_len / plan.scale_time;
        let give = p.get(P::MoveGive) * plan.scale_len * self.stray();
        let knocked = self.off > give || blow;
        if blow && self.stumble_t >= 0.0 {
            self.caught = false;
            self.caught_for = 0.0;
        }
        if self.stumble_t < 0.0 {
            if !knocked {
                return Some(true);
            }
            if p.get(P::StaggerWalk) <= 0.0 || self.stopping {
                return None;
            }
            self.stumble_t = 0.0;
            self.caught_for = 0.0;
            self.caught = false;
            let v = s.parts[self.handles[0].part].vel - self.handles[0].vel;
            self.drift = Vector::new(v.x, 0.0, v.z);
        }
        if self.stumble(plan, s, p, period, self.pace, touch, dt) { Some(true) } else { None }
    }

    /// One step of stumbling on in its walk: the track drawn to the body, each swinging foot carried towards where the
    /// knock is taking it, a planted one's carry easing out; caught, it eases back to walking. False: let go.
    #[allow(clippy::too_many_arguments)]
    fn stumble(&mut self, plan: &BodyPlan, s: &Senses, p: &Params, period: f32, pace: f32, touch: u32, dt: f32) -> bool {
        let (sc, st) = (plan.scale_len, plan.scale_time);
        self.stumble_t += dt;
        let hd = self.handles[0];
        let pel = s.parts[hd.part].pos;
        // (the pelvis's speed against its pin's, along the ground, now and eased over a step)
        let v = s.parts[hd.part].vel - hd.vel;
        let drift = Vector::new(v.x, 0.0, v.z);
        self.drift += (drift - self.drift) * (dt / (0.25 * st)).min(1.0);
        // (how far off it is going: on a clip faster than a walk, falling behind the clip along the way it goes is not
        // counted, only across it and running ahead of it. A knocked runner whose pins ease along the ground slows to
        // 3.6 m/s against its clip's 4.4 and was never caught; caught, its pins bring it back up to speed)
        let off_way = if pace > PIN_PACE {
            let fwd = yaw_rot(self.yaw) * Vector::Z;
            let along = self.drift.dot(fwd);
            (self.drift - fwd * along + fwd * along.max(0.0)).length()
        } else {
            self.drift.length()
        };
        if off_way > STUMBLE_FAST * sc / st || (self.stumble_t > STUMBLE_LONG * st && !self.caught) {
            return false;
        }
        // (the track drawn to where the body is: the pins hold it up and turned, but no longer pull it back to the path)
        let gap = Vector::new(pel.x - hd.pos.x, 0.0, pel.z - hd.pos.z);
        self.track += gap * (dt / (TRACK_FOLLOW * st)).min(1.0);
        // (where the knock is taking it against where the clip has it: the gap and the speed over the pendulum's rate,
        // the capture point's lead)
        let w0 = (9.81 / s.height.max(0.3)).sqrt();
        let want = if self.caught { Vector::ZERO } else { (gap + self.drift / w0) * p.get(P::StaggerCatch) };
        let want = want.clamp_length_max(CARRY_MAX * sc);
        for (k, leg) in plan.limbs.legs.iter().enumerate().take(2) {
            let Some(&f) = leg.last() else { continue };
            if touch & (1 << f) == 0 {
                // (swinging: carried there over its swing, reaching it as it lands)
                let [from, len] = self.swing[k];
                let u = if len > 0.0 { ((self.t - from).rem_euclid(period) / len).min(1.0) } else { 1.0 };
                self.carry[k] = self.carry[k].lerp(want, smooth(u * 1.4));
            } else {
                self.carry[k] *= 1.0 - (dt / (CARRY_EASE * st)).min(1.0);
            }
        }
        // ---- caught: slow against the clip for a while (kept unless knocked again, at twice that); the pins come back as
        // it eases out
        // (a run's pelvis surges against its pin within each stride far more than a walk's: caught at a share of the clip's
        // speed, at least CAUGHT_SPEED; at CAUGHT_SPEED alone a runner was never caught and let go after STUMBLE_LONG)
        let speed = off_way / (sc / st);
        let slow = CAUGHT_SPEED.max(CAUGHT_PACE * pace);
        self.caught_for = if speed < slow { self.caught_for + dt } else { 0.0 };
        if self.caught_for > CAUGHT_FOR * st {
            self.caught = true;
        } else if speed > 2.0 * slow {
            self.caught = false;
        }
        let to = if self.caught { 0.0 } else { 1.0 };
        self.stumble += (to - self.stumble) * (dt / if self.caught { 0.25 * st } else { 0.03 * st }).min(1.0);
        if self.caught && self.stumble < 0.05 {
            self.stumble = 0.0;
            self.stumble_t = -1.0;
            self.caught = false;
            self.carry = [Vector::ZERO; 2];
        }
        true
    }

    /// Where the clip has part `part` (xz, world) at its cycle time `tc`, `ahead` of the clip's seconds from now, the
    /// track going on straight the way it faces.
    fn clip_at(&self, plan: &BodyPlan, c: &Clip, tc: f32, ahead: f32, part: usize) -> Vec2 {
        let mut pose = REST;
        let smp = c.sample(tc, &mut pose);
        let k = plan.scale_len;
        let yr = yaw_rot(self.yaw);
        let sway = smp.pos - c.root_at(0.0) - c.travel * (tc / c.duration());
        let flat = yr * Vector::new(sway.x, 0.0, sway.z) * k;
        let track = self.track + yr * (c.travel * (k * ahead / c.duration()));
        xz(place(plan, &pose, Vector::new(track.x + flat.x, 0.0, track.z + flat.z), yr * smp.rot, part).0)
    }

    /// The ground under the walk, from the senses (the ground under each sole, and where it asked last step): a planted
    /// foot stands on the ground felt under it; a swinging one goes from the ground it left to the ground where it will
    /// come down (where the clip has it at the swing's end, felt there), over the highest of those and of the ground half
    /// way; the pelvis's ground eases to the lowest of the feet planted and of a swinging foot's way down. Asks for a
    /// swinging foot's landing and half way (Mover::asks).
    fn feel(&mut self, plan: &BodyPlan, s: &Senses, c: &Clip, t: f32, dt: f32) {
        let sc = plan.scale_len;
        let period = c.duration();
        let felt = |at: Vec2| s.probed(at).filter(|(_, d)| *d < 0.12 * sc).map(|(g, _)| g);
        self.n_asks = 0;
        let mut low = f32::INFINITY;
        for k in 0..2 {
            let Some(&foot) = plan.limbs.legs[k].last() else { continue };
            let [from, len] = self.swing[k];
            let u = if len > 0.0 { (t - from).rem_euclid(period) / len } else { 1.0 };
            let swinging = u < 1.0;
            if swinging && !self.in_swing[k] {
                let at = xz(s.parts[foot].pos);
                self.lift_at[k] = at;
                self.lift_g[k] = self.floor[k];
                // (where the clip sets it down: its swing's end, that much of the cycle on; a walk's first step from
                // standing is half a stride, not a cycle's travel from where it lifted)
                let ahead = (from + len - t).rem_euclid(period);
                self.land_at[k] = self.clip_at(plan, c, (from + len).rem_euclid(period), ahead, foot);
                self.land_g[k] = self.floor[k];
                self.land_n[k] = self.floor_n[k];
                self.bump[k] = 0.0;
            }
            self.in_swing[k] = swinging;
            if swinging {
                if let Some(g) = felt(self.land_at[k]) {
                    self.land_g[k] = g.0;
                    self.land_n[k] = g.1;
                }
                let half = self.lift_at[k].lerp(self.land_at[k], 0.5);
                if let Some(g) = felt(half) {
                    self.bump[k] = (g.0 - (self.lift_g[k] + self.land_g[k]) * 0.5).max(0.0);
                }
                for at in [self.land_at[k], half] {
                    if self.n_asks < self.asks.len() {
                        self.asks[self.n_asks] = at;
                        self.n_asks += 1;
                    }
                }
                let e = smooth(u);
                self.floor[k] = self.lift_g[k] + (self.land_g[k] - self.lift_g[k]) * e;
                self.floor_n[k] = self.floor_n[k].lerp(self.land_n[k], e).normalize_or(Vector::Y);
                // (a foot heading down: the pelvis goes with it as it comes down)
                low = low.min(self.lift_g[k] + (self.land_g[k] - self.lift_g[k]) * u.min(1.0));
            } else {
                self.floor[k] = s.foot_ground[k].0;
                self.floor_n[k] = s.foot_ground[k].1;
                low = low.min(self.floor[k]);
            }
        }
        // (the ground under the body, on a slope rising as it goes, but no more than REACH_SLACK over the lower planted
        // foot's, so the leg behind still reaches its ground: set by that foot alone, the pelvis's ground jumped a
        // stride's rise up a ramp as the foot behind lifted, and the body lagged its pins and let go)
        if low.is_finite() {
            let want = s.ground_y.min(low + REACH_SLACK * sc);
            self.ground_y += (want - self.ground_y) * (dt / (GROUND_EASE * plan.scale_time)).min(1.0);
        }
    }

    /// (read-outs) the pelvis's ground, each foot's floor, and the bump on each swinging foot's way
    pub fn grounds(&self) -> (f32, [f32; 2], [f32; 2]) {
        (self.ground_y, self.floor, self.bump)
    }

    /// The clip on by a step on its way (not settling or stopping): the turn towards `heading` (the planted feet's hip
    /// twists, the lean at speed `v`), the clip's time and the track along the way it goes. The turn this step (rad).
    fn go_on(&mut self, plan: &BodyPlan, p: &Params, c: &Clip, heading: f32, v: f32, dt: f32) -> f32 {
        let st = plan.scale_time;
        let rate = 1.0 / st;
        let period = c.duration();
        // (on a clip faster than a walk, no faster than a walk's turn pulls it round: a run at a walk's turn rate leaned 34
        // degrees and let go in corners)
        let turn = p.get(P::MoveTurn) / st * dt * self.go * (PIN_PACE / self.pace.max(1e-3)).min(1.0);
        let turned = wrap(heading - self.yaw).clamp(-turn, turn);
        self.yaw += turned;
        // (a planted foot keeps its way as the body turns over it; a swinging one comes round)
        for (j, leg) in plan.limbs.legs.iter().enumerate().take(2) {
            let down = leg.last().is_some_and(|&f| self.touch & (1 << f) != 0);
            if down && self.was_down[j] {
                let most = p.get(P::MoveTwist);
                self.twist[j] = (self.twist[j] - turned).clamp(-most, most);
            } else if !down {
                self.twist[j] *= 1.0 - (dt / (TWIST_BACK * st)).min(1.0);
            }
            self.was_down[j] = down;
        }
        // (the lean a turn at the speed it goes takes: tan = v w / g)
        let want = (p.get(P::MoveLean) * v * turned / dt / 9.81).atan().clamp(-LEAN_MAX, LEAN_MAX);
        self.lean += (want - self.lean) * (dt / (LEAN_TIME * st)).min(1.0);
        // ---- the clip on: its time, the track along the way it goes
        let adv = dt * rate * self.go;
        let travel = yaw_rot(self.yaw) * (c.travel * (plan.scale_len * adv / period));
        self.track += Vector::new(travel.x, 0.0, travel.z);
        self.t = (self.t + adv).rem_euclid(period);
        turned
    }

    /// Kinematic (the creature's cheapest tier: its parts follow the clip exactly, nothing simulated): the clip on by a
    /// step and laid, its pelvis in `root` and its joints in the pose (place_all reads them). False when it cannot glide
    /// (no clip, not under way at full speed, asked to stop): it must be simulated.
    pub fn glide(&mut self, plan: &BodyPlan, p: &Params, clips: &[Clip], heading: f32, s: &Senses, dt: f32) -> bool {
        let Some(c) = clips.get(self.clip) else { return false };
        if self.phase != Phase::Going || self.stopping || self.go < 1.0 {
            return false;
        }
        self.since += dt;
        self.mix = (self.mix + dt).min(1e6);
        let v = c.travel.length() * plan.scale_len / c.duration() / plan.scale_time;
        self.go_on(plan, p, c, heading, v, dt);
        self.feel(plan, s, c, self.t, dt);
        let (pos, rot, touch) = self.lay(plan, c, self.t, self.track);
        self.root = (pos[0], rot[0]);
        self.touch = touch;
        true
    }

    /// Every part's joint place and turn (world) where the clip last laid the body, into `out` (parents come before
    /// children in a plan, so one pass).
    pub fn place_all(&self, plan: &BodyPlan, out: &mut [(Vector, Rotation)]) {
        let n = plan.parts.len().min(out.len());
        out[0] = self.root;
        for i in 1..n {
            let par = plan.parts[i].parent.max(0) as usize;
            let (pp, pr) = out[par];
            out[i] = (pp + pr * (plan.parts[i].joint - plan.parts[par].joint), pr * self.pose[i]);
        }
    }

    /// How much further than a walk it strays from its pins within a stride: the root of its clip's speed over a walk's
    /// (PIN_PACE), 1.71 for the run. move.give and the kinematic tier's calm grow by it: at a walk's 12 cm a runner left
    /// alone stumbled six to thirteen times a minute, and at a walk's 5 cm of calm it seldom went kinematic.
    pub fn stray(&self) -> f32 {
        (self.pace / PIN_PACE).max(1.0).sqrt()
    }

    /// whether its clip is faster than a walk (a run): let go, it dives (behave::dive)
    pub fn runs(&self) -> bool {
        self.pace > PIN_PACE
    }

    /// its clip's own speed (m/s, the reference adult's)
    pub fn pace(&self) -> f32 {
        self.pace
    }

    /// whether it is under way at full speed on its clip, neither settling, blending nor stopping (it may glide)
    pub fn cruising(&self, plan: &BodyPlan) -> bool {
        self.phase == Phase::Going && !self.stopping && self.go >= 1.0 && self.mix > SETTLE * plan.scale_time && self.stumble_t < 0.0
    }

    /// After stopping: the joints from the clip's pose to the standing one (the trailing foot comes up beside the other),
    /// the pins taking the hips to standing height where they are, upright, facing the way it went; false once done.
    /// (Pulled over the middle of the feet as the trailing foot came up, the hips were pulled back and it stood with a
    /// lurch.)
    fn finish(&mut self, plan: &BodyPlan, s: &Senses, p: &Params, base: &Pose, mp: &mut MotorPlan, dt: f32) -> bool {
        let k = smooth(self.since / (FINISH * plan.scale_time));
        let pelvis = plan.limbs.spine[0];
        let yr = yaw_rot(self.yaw);
        let at = self.from_pos[0];
        let stand = Vector::new(at.x, self.ground_y + plan.parts[pelvis].joint.y - 0.02 * plan.scale_len, at.z);
        let chest = stand + yr * (plan.parts[*plan.limbs.spine.last().unwrap()].joint - plan.parts[pelvis].joint);
        for (i, to) in [stand, chest].into_iter().enumerate() {
            let hd = &mut self.handles[i];
            hd.pos = self.from_pos[i].lerp(to, k);
            hd.rot = blend(self.from_rot[i], yr, k);
            hd.vel = Vector::ZERO;
            hd.spin = Vector::ZERO;
        }
        mp.follow = true;
        let stiff = p.get(P::MoveStiffness);
        for i in 1..s.n {
            mp.target[i] = blend(self.from[i], base[i], k);
            mp.stiffness[i] = stiff;
            mp.damping[i] = 1.0;
            mp.effort[i] = 1.0;
            mp.gravity[i] = p.get(P::OpposeGravity);
        }
        mp.stance = [0.5, 0.5, 0.0, 0.0];
        self.off = (s.parts[pelvis].pos - self.handles[0].pos).length();
        let _ = dt;
        self.since < FINISH * plan.scale_time
    }

    /// The pins: the get-up's helper (getup::pins) at the pelvis and chest, at move.rate, capped at move.pin x the
    /// body's weight (half each; more on a clip faster than a walk, PIN_PACE) and move.torque. Forces for this step.
    pub fn pins(&mut self, plan: &BodyPlan, s: &Senses, p: &Params, g: f32) -> [(usize, Vector, Vector); 2] {
        let w = p.get(P::MoveRate) / plan.scale_time;
        let weight = s.mass * g;
        // (more on a clip faster than a walk, PIN_PACE; along the ground too: held up alone at that, at a walk's along it,
        // three of eight runs let go within 30 s. A knock past move.give eases them along the ground all the same)
        let cap_f = p.get(P::MovePin) * weight * 0.5 * (self.pace / PIN_PACE).max(1.0);
        let cap_t = p.get(P::MoveTorque) * plan.scale_mass * plan.scale_len * 0.5;
        let (mut out, total) = pins(s, &self.handles, w, cap_f, cap_t, [0.0; 2], g);
        // (stumbling on: their pull along the ground eased off, so the body goes where the knock takes it and its feet
        // catch it; they still hold it up and upright. Eased whole, the trunk sank and tipped while the feet caught it)
        let ease = 1.0 - 0.8 * self.stumble;
        for o in out.iter_mut() {
            o.1 = Vector::new(o.1.x * ease, o.1.y, o.1.z * ease);
        }
        self.help = total / weight.max(1e-3);
        out
    }
}
