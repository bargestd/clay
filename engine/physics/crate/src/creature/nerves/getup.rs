// Getting up: motion capture of a person getting up (clip.rs), played through the muscles, with a capped helping force
// at the pelvis and the chest that follows the clip's own path (Euphoria's "cheat" forces, as the stay-upright assist
// is). The muscles carry the posture, joint by joint, and push on the ground where the clip does; the helper carries
// what a body of joint springs cannot answer in time on its own, its weight up off the ground, and is capped, so a body
// held down or shoved hard enough does not get up.
//
// The clip is laid where the body lies: turned about the vertical so the clip's first pelvis matches the body's own as
// nearly as it can (whichever way the head points), and moved so the two pelvises coincide. First the joints go from
// how the body lies to the clip's first pose (SETTLE), then the clip plays; at its end the body stands and balance
// takes it.
//
// Cost: one clip sample (17 slerps) and a forward pass along the spine, twice a step (now and a frame ahead, for the
// path's speed); a sum over the parts for the helper's inertia; nothing allocated.
use super::super::clip::{Clip, ClipUse};
use super::super::plan::{BodyPlan, Role};
use super::super::pose::{blend, local, xz, Pose, REST};

#[inline]
fn smooth(t: f32) -> f32 {
    let t = t.clamp(0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}
use super::super::senses::Senses;
use super::params::{Params, P};
use crate::creature::muscle::MotorPlan;
use rapier3d::prelude::*;

/// seconds the joints take to go from how the body lies to the clip's first pose
const SETTLE: f32 = 0.4;
/// the pelvis this far from where the clip has it (m, for the reference adult) for LAG_GIVE_UP seconds: it gives up
const LAG_FAR: f32 = 0.3;
const LAG_GIVE_UP: f32 = 0.5;
/// the helper carries the weight of what has risen this high off where it lay (m), in full
const LIFT_OVER: f32 = 0.3;
/// a four-legged scramble: seconds to roll onto its belly with its legs tucked under, then to push up (for its size);
/// its trunk's height lying and standing, against its joints' heights in its plan (legs straight)
const FOUR_TUCK: f32 = 0.7;
const FOUR_RISE: f32 = 0.8;
const FOUR_LIE: f32 = 0.45;
const FOUR_STAND: f32 = 0.93;
/// the share of the rise in which the paws are set flat
const FOUR_PAW_FLAT: f32 = 0.4;
/// a paw folded this far (rad) from how it stands is folded under; the longest (s, for its size) the helper then carries
/// this share of the weight while it unfolds
const FOUR_FOLDED: f32 = 0.8;
const FOUR_UNFOLD: f32 = 0.6;
const FOUR_CARRY: f32 = 0.8;

/// a four-legged body lying on its belly, its legs folded under it: hind knees forward and hocks back, fore elbows
/// back and paws forward
fn tuck(plan: &BodyPlan) -> Pose {
    use super::super::pose::rx;
    let mut p = REST;
    for leg in plan.limbs.legs.iter() {
        if leg.len() >= 3 {
            p[leg[0]] = rx(-1.3);
            p[leg[1]] = rx(2.1);
            p[leg[2]] = rx(-1.2);
        }
    }
    for arm in plan.limbs.arms.iter() {
        if arm.len() >= 3 {
            p[arm[0]] = rx(1.1);
            p[arm[1]] = rx(-2.0);
            p[arm[2]] = rx(0.6);
        }
    }
    if plan.limbs.head.len() >= 2 {
        p[plan.limbs.head[0]] = rx(-0.4);
        p[plan.limbs.head[1]] = rx(0.4);
    }
    p
}

/// seconds (for the reference adult) after the clip in which the body comes to the standing pose, its hips over the
/// middle of its feet, before balance takes it: Mixamo's get-ups end in a boxer's guard, knees bent, and balance
/// taking that over cold let a tall or weak body sink or tip within a second
const FINISH: f32 = 0.6;

/// one of the two places the helper holds (the pelvis, the chest): where the clip has it this step
#[derive(Clone, Copy, Default)]
pub struct Handle {
    pub part: usize,
    pub pos: Vector,
    pub rot: Rotation,
    pub vel: Vector,
    /// how fast it should turn (rad/s, world; a moving body's pins follow the clip's turning, a get-up's hold still)
    pub spin: Vector,
    /// how much of its share of the weight the helper carries (0..1)
    pub lift: f32,
    /// where it was when getting up began
    from_pos: Vector,
    from_rot: Rotation,
}

pub struct GetUp {
    /// the clip played (an index into the simulation's clips), or usize::MAX
    pub clip: usize,
    /// the clip's time (s), how long the settling has gone, and how long the finish (after the clip) has
    pub t: f32,
    pub settle: f32,
    pub finish: f32,
    /// the turn and place that lay the clip where the body is
    yaw: Rotation,
    origin: Vector,
    clip0: Vector,
    /// how much higher the pelvis lay than the clip's (m): taken away as the clip rises
    y_off: f32,
    ground_y: f32,
    /// the joints when it began
    from: Pose,
    pub handles: [Handle; 2],
    /// the parts the clip has on the ground now
    pub touch: u32,
    /// how long the pelvis has been far from the clip's
    pub lag: f32,
    /// the helper's force last step, as a share of the body's weight (read-outs)
    pub help: f32,
    pose: Pose,
    /// (four-legged) the time into its scramble, and the way it faces as it lies
    pub four_t: f32,
    heading: f32,
    /// (four-legged) the share of its weight the helper carries while a paw folded under unfolds, at the end of the rise
    carry: f32,
}

impl Default for GetUp {
    fn default() -> Self {
        GetUp {
            clip: usize::MAX,
            t: 0.0,
            settle: 0.0,
            finish: 0.0,
            yaw: Rotation::IDENTITY,
            origin: Vector::ZERO,
            clip0: Vector::ZERO,
            y_off: 0.0,
            ground_y: 0.0,
            from: REST,
            handles: [Handle::default(); 2],
            touch: 0,
            lag: 0.0,
            help: 0.0,
            pose: REST,
            four_t: 0.0,
            heading: 0.0,
            carry: 0.0,
        }
    }
}

/// The clip for a body lying as it does: face up, the get-up from the back; face down, from the front. None when the
/// simulation has none for this body plan.
pub fn choose(plan: &BodyPlan, s: &Senses, clips: &[Clip]) -> Option<usize> {
    let pelvis = plan.limbs.spine[0];
    let face_up = (s.parts[pelvis].rot * Vector::Z).y > 0.0;
    let want: &[ClipUse] = if face_up { &[ClipUse::GetUpBack] } else { &[ClipUse::GetUpFront, ClipUse::GetUpProne] };
    for w in want {
        if let Some(i) = clips.iter().position(|c| c.using == *w && c.parts == plan.parts.len() && c.len > 1) {
            return Some(i);
        }
    }
    None
}

impl GetUp {
    /// Lays clip `clip` where the body lies and starts from how it lies.
    pub fn begin(&mut self, plan: &BodyPlan, s: &Senses, clips: &[Clip], clip: usize) {
        let c = &clips[clip];
        self.clip = clip;
        self.carry = 0.0;
        self.t = 0.0;
        self.settle = 0.0;
        self.finish = 0.0;
        self.lag = 0.0;
        self.help = 0.0;
        let first = c.sample(0.0, &mut self.pose);
        // the turn about the vertical that best lays the clip's first pelvis on the body's (its three axes, as they
        // show along the ground: the head's way when lying, the facing way when sitting)
        let pelvis = plan.limbs.spine[0];
        let now = s.parts[pelvis].rot;
        let (mut sin, mut cos) = (0.0f32, 0.0f32);
        for ax in [Vector::X, Vector::Y, Vector::Z] {
            let u = xz(first.rot * ax);
            let v = xz(now * ax);
            sin += v.perp_dot(u);
            cos += u.dot(v);
        }
        self.yaw = Rotation::from_rotation_y(sin.atan2(cos));
        self.clip0 = first.pos;
        self.ground_y = s.ground_y;
        self.origin = Vector::new(s.parts[pelvis].pos.x, 0.0, s.parts[pelvis].pos.z);
        self.y_off = s.parts[pelvis].pos.y - (s.ground_y + first.pos.y * plan.scale_len);
        for i in 1..s.n {
            let p = plan.parts[i].parent as usize;
            self.from[i] = local(s.parts[p].rot, s.parts[i].rot);
        }
        let chest = *plan.limbs.spine.last().unwrap();
        for (h, part) in [pelvis, chest].into_iter().enumerate() {
            self.handles[h] = Handle { part, from_pos: s.parts[part].pos, from_rot: s.parts[part].rot, ..Default::default() };
        }
    }

    /// where the clip has the pelvis and the chest at clip time `t`, in the world (the parts' turns in self.pose)
    fn lay(&mut self, plan: &BodyPlan, c: &Clip, t: f32) -> ([Vector; 2], [Rotation; 2], u32) {
        let smp = c.sample(t, &mut self.pose);
        let k = plan.scale_len;
        let d = (smp.pos - self.clip0) * k;
        let flat = self.yaw * Vector::new(d.x, 0.0, d.z);
        let risen = (smp.pos.y - self.clip0.y) * k;
        let fade = (1.0 - risen / (0.25 * k)).clamp(0.0, 1.0);
        let p0 = Vector::new(self.origin.x + flat.x, self.ground_y + smp.pos.y * k + self.y_off * fade, self.origin.z + flat.z);
        let r0 = self.yaw * smp.rot;
        // along the spine to the chest
        let spine = &plan.limbs.spine;
        let (mut p, mut r) = (p0, r0);
        for w in spine.windows(2) {
            p += r * (plan.parts[w[1]].joint - plan.parts[w[0]].joint);
            r = r * self.pose[w[1]];
        }
        ([p0, p], [r0, r], smp.touch)
    }

    /// This step's joint targets and the helper's handles; false when it is over (it stands) or the body could not
    /// follow the clip (it gives up). `base` is the standing pose it ends in.
    #[allow(clippy::too_many_arguments)]
    pub fn step(&mut self, plan: &BodyPlan, s: &Senses, p: &Params, clips: &[Clip], base: &Pose, mp: &mut MotorPlan, dt: f32) -> Option<bool> {
        let c = clips.get(self.clip)?;
        if self.t >= c.duration() {
            return Some(self.finish_step(plan, s, p, c, base, mp, dt));
        }
        let rate = p.get(P::GetUpSpeed) / plan.scale_time;
        let settling = self.settle < SETTLE;
        let h = 1.0 / c.fps;
        let (pos, rot, touch) = self.lay(plan, c, self.t);
        let pose = self.pose;
        let (ahead, _, _) = if settling { (pos, rot, touch) } else { self.lay(plan, c, self.t + h) };
        let k_in = if settling { let x = self.settle / SETTLE; x * x * (3.0 - 2.0 * x) } else { 1.0 };
        for (i, hd) in self.handles.iter_mut().enumerate() {
            hd.pos = hd.from_pos.lerp(pos[i], k_in);
            hd.rot = blend(hd.from_rot, rot[i], k_in);
            hd.vel = if settling { Vector::ZERO } else { (ahead[i] - pos[i]) * (rate / h) };
            hd.lift = ((hd.pos.y - hd.from_pos.y) / (LIFT_OVER * plan.scale_len)).clamp(0.0, 1.0);
        }
        self.touch = touch;
        // ---- the joints (the clip's targets, its speed fed forward)
        mp.follow = true;
        let stiff = p.get(P::GetUpStiffness);
        for i in 1..s.n {
            mp.target[i] = blend(self.from[i], pose[i], k_in);
            mp.stiffness[i] = stiff;
            mp.damping[i] = 1.0;
            mp.effort[i] = 1.0;
            mp.gravity[i] = p.get(P::OpposeGravity);
        }
        // the legs whose feet the clip stands on carry the body, once the pelvis is off the ground
        let mut stance = [0.0f32; 2];
        if touch & (1 << plan.limbs.spine[0]) == 0 {
            for (k, leg) in plan.limbs.legs.iter().enumerate().take(2) {
                if let Some(&f) = leg.last() {
                    if touch & (1 << f) != 0 && plan.parts[f].role == Role::Foot {
                        stance[k] = 1.0;
                    }
                }
            }
        }
        let sum = stance[0] + stance[1];
        if sum > 0.0 {
            mp.stance = [stance[0] / sum, stance[1] / sum, 0.0, 0.0];
        }
        // ---- following: the pelvis too far from the clip's for too long, it gives up
        let err = (s.parts[self.handles[0].part].pos - self.handles[0].pos).length();
        self.lag = if err > LAG_FAR * plan.scale_len { self.lag + dt } else { 0.0 };
        if self.lag > LAG_GIVE_UP {
            return Some(false);
        }
        if settling {
            self.settle += dt;
        } else {
            self.t = (self.t + dt * rate).min(c.duration());
        }
        Some(true)
    }

    /// After the clip: the joints from its last pose to the standing one, the helper taking the hips to standing height
    /// over the middle of the feet, upright, and letting go; false once done.
    #[allow(clippy::too_many_arguments)]
    fn finish_step(&mut self, plan: &BodyPlan, s: &Senses, p: &Params, c: &Clip, base: &Pose, mp: &mut MotorPlan, dt: f32) -> bool {
        let (pos, rot, _) = self.lay(plan, c, c.duration());
        let last = self.pose;
        let k = smooth(self.finish / (FINISH * plan.scale_time));
        let feet: Vec2 = plan.limbs.legs.iter().take(2).filter_map(|l| l.last()).map(|&f| xz(s.parts[f].pos)).sum::<Vec2>() * 0.5;
        let pelvis = plan.limbs.spine[0];
        let yaw = Rotation::from_rotation_y(super::super::pose::heading_of(s.parts[pelvis].rot));
        let stand = Vector::new(feet.x, self.ground_y + plan.parts[pelvis].joint.y - 0.02 * plan.scale_len, feet.y);
        let (mut p_up, mut r_up) = (stand, yaw);
        for (i, hd) in self.handles.iter_mut().enumerate() {
            if i > 0 {
                // (the chest upright over the pelvis)
                let spine = &plan.limbs.spine;
                p_up = stand + yaw * (plan.parts[*spine.last().unwrap()].joint - plan.parts[pelvis].joint);
                r_up = yaw;
            }
            hd.pos = pos[i].lerp(p_up, k);
            hd.rot = blend(rot[i], r_up, k);
            hd.vel = Vector::ZERO;
            hd.lift = 0.0;
        }
        let stiff = p.get(P::GetUpStiffness);
        mp.follow = true;
        for i in 1..s.n {
            mp.target[i] = blend(last[i], base[i], k);
            mp.stiffness[i] = stiff;
            mp.damping[i] = 1.0;
            mp.effort[i] = 1.0;
            mp.gravity[i] = p.get(P::OpposeGravity);
        }
        mp.stance = [0.5, 0.5, 0.0, 0.0];
        self.finish += dt;
        self.finish < FINISH * plan.scale_time
    }

    /// A four-legged body's scramble (no clip): from where it lies, it rolls onto its belly with its legs tucked under it
    /// (FOUR_TUCK), then pushes up into its standing pose (FOUR_RISE), the helper turning it upright and lifting it along.
    pub fn begin_four(&mut self, plan: &BodyPlan, s: &Senses) {
        self.four_t = 0.0;
        self.carry = 0.0;
        self.lag = 0.0;
        self.help = 0.0;
        let (hind, chest) = (plan.limbs.spine[0], *plan.limbs.spine.last().unwrap());
        let along = xz(s.parts[chest].pos - s.parts[hind].pos);
        self.heading = if along.length_squared() > 1e-6 { along.x.atan2(along.y) } else { super::super::pose::heading_of(s.parts[hind].rot) };
        for i in 1..s.n {
            let p = plan.parts[i].parent as usize;
            self.from[i] = local(s.parts[p].rot, s.parts[i].rot);
        }
        self.ground_y = s.ground_y;
        for (h, part) in [hind, chest].into_iter().enumerate() {
            self.handles[h] = Handle { part, from_pos: s.parts[part].pos, from_rot: s.parts[part].rot, ..Default::default() };
        }
    }

    /// This step of the scramble; false once it stands (Some(false)) or it could not right itself (None).
    pub fn step_four(&mut self, plan: &BodyPlan, s: &Senses, p: &Params, base: &Pose, mp: &mut MotorPlan, dt: f32) -> Option<bool> {
        let st = plan.scale_time;
        let (t_tuck, t_rise) = (FOUR_TUCK * st, FOUR_RISE * st);
        self.four_t += dt;
        let t = self.four_t;
        let k1 = smooth(t / t_tuck);
        let k2 = smooth((t - t_tuck) / t_rise);
        let yaw = Rotation::from_rotation_y(self.heading);
        let (hind, chest) = (self.handles[0].part, self.handles[1].part);
        // (lying on its belly its trunk is about half its standing height up; standing, where it stands)
        let stand_y = |i: usize| self.ground_y + plan.parts[i].joint.y * FOUR_STAND;
        let lie_y = |i: usize| self.ground_y + plan.parts[i].joint.y * FOUR_LIE;
        let from = self.handles[0].from_pos;
        let mut hp = Vector::new(from.x, from.y + (lie_y(hind) - from.y) * k1, from.z);
        hp.y += (stand_y(hind) - lie_y(hind)) * k2;
        let cp = hp + yaw * (plan.parts[chest].joint - plan.parts[hind].joint);
        for (i, pos) in [hp, cp].into_iter().enumerate() {
            let hd = &mut self.handles[i];
            hd.pos = hd.from_pos.lerp(pos, (t / (0.3 * t_tuck)).min(1.0));
            hd.rot = blend(hd.from_rot, yaw, k1);
            hd.vel = Vector::ZERO;
            hd.lift = 0.0;
        }
        let tucked = tuck(plan);
        mp.follow = true;
        // (the paws flat early in the rise, while the helper still carries the weight: a paw still folded under when the
        // weight came on held the body up on its knuckles, and its own strength could not unfold it)
        let k2_paw = smooth((t - t_tuck) / (FOUR_PAW_FLAT * t_rise));
        for i in 1..s.n {
            let paw = matches!(plan.parts[i].role, Role::Hand | Role::Foot);
            mp.target[i] = if t < t_tuck { blend(self.from[i], tucked[i], k1) } else { blend(tucked[i], base[i], if paw { k2_paw } else { k2 }) };
            mp.stiffness[i] = p.get(P::LegStiffness);
            mp.damping[i] = 1.0;
            mp.effort[i] = 1.0;
            mp.gravity[i] = p.get(P::OpposeGravity);
        }
        if t > t_tuck {
            mp.stance = crate::creature::animal::stance_shares(plan, s);
        }
        // (still on its side well into the rise: it could not right itself)
        if t > t_tuck + 0.3 * t_rise && s.tilt > 1.0 {
            return None;
        }
        // (a paw still folded under at the end of the rise holds the body up on its knuckles, and its own strength
        // cannot unfold it under the weight: the helper carries the weight a moment longer, and the paw, unloaded,
        // unfolds)
        self.carry = 0.0;
        if t >= t_tuck + t_rise {
            let folded = (0..crate::creature::plan::SUPPORT_LIMBS).filter_map(|k| plan.support_limb(k)?.last().copied()).any(|i| {
                let par = plan.parts[i].parent.max(0) as usize;
                local(s.parts[par].rot, s.parts[i].rot).angle_between(base[i]) > FOUR_FOLDED
            });
            if folded && t < t_tuck + t_rise + FOUR_UNFOLD * st {
                self.carry = FOUR_CARRY;
                return Some(true);
            }
        }
        Some(t < t_tuck + t_rise)
    }

    /// whether the clip played to its end and the body came to stand
    pub fn done(&self, clips: &[Clip], plan: &BodyPlan) -> bool {
        clips.get(self.clip).is_some_and(|c| self.t >= c.duration()) && self.finish >= FINISH * plan.scale_time
    }

    /// The helper: a spring and damper at the pelvis and the chest towards where the clip has them (a share of the
    /// body's mass each, at the helper's rate), the weight of what has risen carried by it, capped at its strength; and
    /// a turning spring towards the clip's turn, sized by the body's inertia about the pelvis, capped. Impulses for this
    /// step: (part, force, torque).
    pub fn helper(&mut self, plan: &BodyPlan, s: &Senses, p: &Params, g: f32) -> [(usize, Vector, Vector); 2] {
        let w = p.get(P::GetUpRate) / plan.scale_time;
        let weight = s.mass * g;
        let cap_f = p.get(P::GetUpAssist) * weight * 0.5;
        let cap_t = p.get(P::GetUpTorque) * plan.scale_mass * plan.scale_len * 0.5;
        let lift = p.get(P::GetUpLift);
        let up = [lift * self.handles[0].lift + self.carry, lift * self.handles[1].lift + self.carry];
        let (out, total) = pins(s, &self.handles, w, cap_f, cap_t, up, g);
        self.help = total / weight.max(1e-3);
        out
    }
}

/// Pins (the get-up's helper, a moving body's pins): at each handle's part, a spring and damper towards where it should
/// be and how fast it should go (a share of the body's mass each, at rate `w`), plus `up` times that share's weight,
/// capped at `cap_f`; and a turning spring and damper towards its turn and how fast it should turn, sized by the body's
/// inertia about the pelvis, capped at `cap_t`. Forces for this step, (part, force, torque), and the forces' sum's size.
pub fn pins(s: &Senses, handles: &[Handle; 2], w: f32, cap_f: f32, cap_t: f32, up: [f32; 2], g: f32) -> ([(usize, Vector, Vector); 2], f32) {
    let at = s.parts[handles[0].part].com;
    let mut i_all = 0.0f32;
    for ps in &s.parts[..s.n] {
        i_all += ps.inertia + ps.mass * (ps.com - at).length_squared();
    }
    let mut out = [(0usize, Vector::ZERO, Vector::ZERO); 2];
    let mut total = 0.0;
    for (k, hd) in handles.iter().enumerate() {
        let ps = &s.parts[hd.part];
        let m = s.mass * 0.5;
        let f = (m * (w * w * (hd.pos - ps.pos) + 2.0 * w * (hd.vel - ps.vel)) + Vector::Y * (m * g * up[k])).clamp_length_max(cap_f);
        let q = hd.rot * ps.rot.inverse();
        let q = if q.w < 0.0 { -q } else { q };
        let (axis, ang) = q.to_axis_angle();
        let i = i_all * 0.5;
        let t = (axis * (ang * i * w * w) + (hd.spin - ps.angvel) * (2.0 * i * w)).clamp_length_max(cap_t);
        total += f.length();
        out[k] = (hd.part, f, t);
    }
    (out, total)
}
