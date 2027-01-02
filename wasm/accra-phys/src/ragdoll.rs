// An active ragdoll, after NaturalMotion's Euphoria: the person as fourteen rigid bodies joined with human limits, whose
// joints have muscles (Rapier's joint motors, solved inside the step, so they can be stiff without blowing up) that
// pull towards a pose the animation gives, and a behaviour that decides how strong each group of muscles is and what
// they aim for:
//   - balance: legs and trunk strong, an upright assist on the hips and chest (the work a person's balance does), so
//     a shove twists and rocks the body and it stands again;
//   - struck (by a vehicle): the bumper takes the legs from under them (they move with it, the body above lags and
//     folds over the bonnet), the legs go, the arms brace towards what hit them, the chin tucks;
//   - fall: once it is leaning too far or low, the knees bend, the arms reach out the way it is falling to break the
//     fall, the neck holds the head off the ground;
//   - ground: down and sliding to a stop, it curls (knees drawn up, hands to the head and middle) and stirs a while,
//     longer the harder it was hit;
//   - limp: on the ground and still, a little tone left, the limbs as they lie;
// then the character gets up (character.rs: into a get-up clip from the back or the front, from the pose it lies in).
// (Kobina, 25 Oct 2026: "when they're knocked by a car they fall like a tree and get up like a tree": a car's hit was
// a push at the chest with the legs held stiff by the balance behaviour, against a box the car's whole height, and
// getting up was the lying pose turned back into standing about the hips.)
//
// Bodies sit at their bone's joint, turned as the bone is (the rest pose has every bone along the model's axes), so a
// joint's relative turn is the bone's local turn, which is what the motors are given. Self-collision is off (Euphoria
// too keeps it to a few pairs); the body meets the world, vehicles and loose things.
//
// Cost: fourteen bodies and thirteen joints in the step while it is down (a person standing animated has one kinematic
// capsule); a few muscle targets set a step.
use crate::anim::*;
use crate::tune::{get, T};
use crate::world::{groups, Phys, DT, G_BUILDING, G_DEBRIS, G_GROUND, G_PROP, G_RAGDOLL, G_TRAFFIC, G_VEHICLE};
use rapier3d::prelude::*;

pub const NPB: usize = 14;
/// the bones with bodies, and each one's parent body
pub const PB_BONE: [usize; NPB] = [HIPS, SPINE, CHEST, HEAD, UARM_L, FARM_L, UARM_R, FARM_R, THIGH_L, SHIN_L, FOOT_L, THIGH_R, SHIN_R, FOOT_R];
pub const PB_PARENT: [i32; NPB] = [-1, 0, 1, 2, 2, 4, 2, 6, 0, 8, 9, 0, 11, 12];
const MASS: [f32; NPB] = [11.0, 9.0, 16.0, 6.0, 2.1, 1.7, 2.1, 1.7, 9.0, 3.8, 1.1, 9.0, 3.8, 1.1];
/// muscle groups: legs, trunk, arms, neck
const GROUP: [usize; NPB] = [1, 1, 1, 3, 2, 2, 2, 2, 0, 0, 0, 0, 0, 0];
/// each joint's range about the model's X (left: + bends forward), Y (up: twist) and Z (forward: + leans left), rad
const LIMITS: [[[f32; 2]; 3]; NPB] = [
    [[0.0, 0.0]; 3],
    [[-0.5, 0.7], [-0.5, 0.5], [-0.4, 0.4]],
    [[-0.4, 0.5], [-0.4, 0.4], [-0.3, 0.3]],
    [[-0.7, 0.9], [-1.1, 1.1], [-0.6, 0.6]],
    [[-2.8, 0.9], [-1.3, 1.3], [-0.4, 2.6]],
    [[-2.6, 0.05], [-1.4, 1.4], [-0.1, 0.1]],
    [[-2.8, 0.9], [-1.3, 1.3], [-2.6, 0.4]],
    [[-2.6, 0.05], [-1.4, 1.4], [-0.1, 0.1]],
    [[-2.2, 0.6], [-0.7, 0.7], [-0.4, 1.1]],
    [[-0.05, 2.6], [-0.2, 0.2], [-0.1, 0.1]],
    [[-0.7, 0.9], [-0.3, 0.3], [-0.35, 0.35]],
    [[-2.2, 0.6], [-0.7, 0.7], [-1.1, 0.4]],
    [[-0.05, 2.6], [-0.2, 0.2], [-0.1, 0.1]],
    [[-0.7, 0.9], [-0.3, 0.3], [-0.35, 0.35]],
];
const AXES: [JointAxis; 3] = [JointAxis::AngX, JointAxis::AngY, JointAxis::AngZ];
/// each joint's muscle at full strength: stiffness (N m a radian) and damping (N m s a radian), force-based (a knee
/// carries the body above it, which a motor scaled by the shin's own inertia cannot)
const MUSCLE: [(f32, f32); NPB] = [
    (0.0, 0.0),
    (900.0, 55.0),
    (700.0, 45.0),
    (120.0, 8.0),
    (160.0, 9.0),
    (90.0, 5.0),
    (160.0, 9.0),
    (90.0, 5.0),
    (1500.0, 80.0),
    (1500.0, 70.0),
    (500.0, 22.0),
    (1500.0, 80.0),
    (1500.0, 70.0),
    (500.0, 22.0),
];

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Mode {
    Balance,
    Struck,
    Fall,
    Ground,
    Limp,
}

/// what stops a body
const MEETS: u32 = G_GROUND | G_BUILDING | G_PROP | G_VEHICLE | G_DEBRIS | G_TRAFFIC;

/// how much of a vehicle's velocity each body takes when it strikes someone (the bumper and the bonnet's edge take the
/// legs and hips with them, the trunk and head lag: what folds a person over a car)
const STRIKE: [f32; NPB] = [0.5, 0.3, 0.15, 0.1, 0.15, 0.15, 0.15, 0.15, 0.85, 1.0, 1.0, 0.85, 1.0, 1.0];

pub struct Ragdoll {
    pub bodies: [RigidBodyHandle; NPB],
    joints: [Option<ImpulseJointHandle>; NPB],
    pub skel: usize,
    /// muscle strength 0 .. 1: legs, trunk, arms, neck
    pub strength: [f32; 4],
    /// the upright assist, 0 .. 1
    pub assist: f32,
    pub mode: Mode,
    /// seconds in this mode; seconds the body has been nearly still
    pub time: f32,
    pub still: f32,
    /// the way it is falling (unit, along the ground)
    pub fall: Vector,
    /// how hard it was hit (m/s: a vehicle's speed), which sets how long it stays down; a seed for how it stirs
    pub hard: f32,
    seed: f32,
    /// killed (character.rs dead): no bracing, no stirring, limp from the moment it is down
    pub dead: bool,
}

/// a bone's turn relative to its body's parent body: the head's body hangs off the chest through the neck
fn rel(target: &Local, i: usize) -> Rotation {
    let b = PB_BONE[i];
    if b == HEAD {
        target.rot[NECK] * target.rot[HEAD]
    } else {
        target.rot[b]
    }
}

impl Ragdoll {
    /// The ragdoll in `pose` (model space) placed at `root` turned `turn`, every body moving at `vel` plus what the
    /// pose's change from `prev` over a step gives it.
    #[allow(clippy::too_many_arguments)]
    pub fn new(ph: &mut Phys, anim: &Anim, skel: usize, pose: &BonePose, prev: &BonePose, root: Vector, turn: Rotation, vel: Vector) -> Ragdoll {
        let h = anim.heads[skel.min(anim.heads.len() - 1)];
        let member = groups(G_RAGDOLL, MEETS);
        let mut bodies = [RigidBodyHandle::invalid(); NPB];
        for i in 0..NPB {
            let b = PB_BONE[i];
            let at = root + turn * pose.pos[b];
            let rot = turn * pose.rot[b];
            let v = vel + turn * (pose.pos[b] - prev.pos[b]) / DT;
            let body = RigidBodyBuilder::dynamic()
                .pose(Pose3::from_parts(at, rot))
                .linvel(v)
                .angular_damping(get(T::RagDamping))
                .linear_damping(0.05)
                .additional_solver_iterations(4)
                .ccd_enabled(i == 0 || i == 2 || i == 3)
                .build();
            let hd = ph.w.bodies.insert(body);
            let child = |c: usize| h[c] - h[b];
            let shape = match b {
                HIPS => ColliderBuilder::capsule_from_endpoints(child(THIGH_L) * 0.8 + Vector::new(0.0, 0.05, 0.0), child(THIGH_R) * 0.8 + Vector::new(0.0, 0.05, 0.0), 0.11),
                SPINE => ColliderBuilder::capsule_from_endpoints(Vector::ZERO, child(CHEST), 0.1),
                CHEST => {
                    let up = (h[NECK] - h[CHEST]).y;
                    ColliderBuilder::cuboid(0.15, up * 0.5, 0.09).translation(Vector::new(0.0, up * 0.5, 0.0))
                }
                HEAD => ColliderBuilder::ball(0.1).translation(Vector::new(0.0, 0.09, 0.02)),
                UARM_L | UARM_R => ColliderBuilder::capsule_from_endpoints(Vector::ZERO, child(b + 1), 0.05),
                FARM_L | FARM_R => ColliderBuilder::capsule_from_endpoints(Vector::ZERO, child(b + 1) * 1.35, 0.042),
                THIGH_L | THIGH_R => ColliderBuilder::capsule_from_endpoints(Vector::ZERO, child(b + 1), 0.07),
                SHIN_L | SHIN_R => ColliderBuilder::capsule_from_endpoints(Vector::ZERO, child(b + 1), 0.05),
                _ => ColliderBuilder::cuboid(0.045, 0.035, 0.1).translation(Vector::new(0.0, -0.045, 0.06)),
            };
            ph.w.colliders.insert_with_parent(shape.mass(MASS[i] * get(T::RagMass)).friction(get(T::RagFriction)).restitution(0.05).collision_groups(member).build(), hd, &mut ph.w.bodies);
            bodies[i] = hd;
        }
        let mut joints = [None; NPB];
        for i in 1..NPB {
            let p = PB_PARENT[i] as usize;
            let (b, pb) = (PB_BONE[i], PB_BONE[p]);
            // the head's joint is the neck's
            let anchor = if b == HEAD { h[NECK] } else { h[b] };
            let mut j = SphericalJointBuilder::new()
                .local_anchor1(anchor - h[pb])
                .local_anchor2(anchor - h[b])
                .contacts_enabled(false);
            for (k, ax) in AXES.iter().enumerate() {
                j = j.limits(*ax, LIMITS[i][k]).motor_model(*ax, MotorModel::ForceBased);
            }
            joints[i] = Some(ph.w.impulse_joints.insert(bodies[p], bodies[i], j.build(), true));
        }
        let seed = (root.x * 12.9898 + root.z * 78.233).sin().abs();
        Ragdoll { bodies, joints, skel, strength: [0.9, 0.9, 0.6, 0.8], assist: 1.0, mode: Mode::Balance, time: 0.0, still: 0.0, fall: Vector::X, hard: 0.0, seed, dead: false }
    }

    /// Struck by a vehicle going at `vel`: each body takes its share of the vehicle's velocity along the ground
    /// (STRIKE), the hips a little lift from the bonnet's edge, and the behaviour is struck.
    pub fn strike(&mut self, ph: &mut Phys, vel: Vector) {
        let flat = Vector::new(vel.x, 0.0, vel.z);
        let speed = flat.length();
        for i in 0..NPB {
            if let Some(b) = ph.w.bodies.get_mut(self.bodies[i]) {
                let k = get(T::StrikeLift) / 0.07;
                let lift = if i == 0 { speed * 0.07 * k } else if i >= 8 { speed * 0.04 * k } else { 0.0 };
                let share = STRIKE[i] * if i >= 8 { get(T::StrikeLegs) } else { get(T::StrikeBody) };
                b.set_linvel(b.linvel() + flat * share + Vector::new(0.0, lift, 0.0), true);
            }
        }
        if speed > 0.1 {
            self.fall = flat / speed;
        }
        self.hard = self.hard.max(speed);
        self.mode = Mode::Struck;
        self.time = 0.0;
        self.assist = 0.0;
    }

    /// Hurt by what is no vehicle (an explosion: health.rs) as badly as by one going at `speed`: the legs gone, and down for as long as that keeps somebody down
    pub fn hurt(&mut self, speed: f32) {
        self.hard = self.hard.max(speed);
        (self.mode, self.time, self.assist) = (Mode::Struck, 0.0, 0.0);
    }

    /// falling from now on, the balance let go
    pub fn fall_now(&mut self) {
        self.mode = Mode::Fall;
        self.time = 0.0;
        self.assist = 0.0;
    }

    /// how long it lies stirring once down (s), by how hard it was hit
    fn down_for(&self) -> f32 {
        // (at least the least asked for, whatever the most is set to)
        let least = get(T::GroundMin);
        (least + self.hard * get(T::GroundPer)).min(get(T::GroundMax).max(least)) + self.seed * 0.5
    }

    /// In the water (character/swim.rs): each part held up by what it displaces (the chest most, for its breath; the legs least), taken along by the
    /// water's own way and slowed by it. `a`: the water at the hips
    pub fn float(&self, ph: &mut Phys, a: &crate::water::At, dead: bool) {
        let c = ph.w.bodies[self.bodies[0]].translation();
        let flow = a.flow();
        for i in 0..NPB {
            let Some(b) = ph.w.bodies.get_mut(self.bodies[i]) else { continue };
            let p = b.center_of_mass();
            let level = a.level + a.slope_x * (p.x - c.x) + a.slope_z * (p.z - c.z);
            // (half as thick as the part is)
            let r = if i < 4 { 0.12 } else { 0.07 };
            let under = ((level - p.y + r) / (2.0 * r)).clamp(0.0, 1.0);
            if under <= 0.0 {
                continue;
            }
            // (how much lighter than water: a breath in the chest; the dead lie lower)
            let light = match i { 2 => 1.16, 3 => 1.02, 0 | 1 => 1.03, 4..=7 => 1.0, _ => 0.97 } - if dead { 0.02 } else { 0.0 };
            let v = b.linvel();
            let past = flow * (-((level - p.y - 0.5).max(0.0) / 1.2)).exp() - v;
            let slow = (1.4 + 1.5 * past.length()) * under * DT;
            let dv = Vector::Y * (get(T::Gravity) * light * under * DT) + past * slow.min(0.4);
            b.set_linvel(v + dv, true);
            b.set_angvel(b.angvel() * (1.0 - (2.2 * under * DT)), true);
        }
    }

    /// the whole body `dv` faster (tossed.rs)
    pub fn shift(&self, ph: &mut Phys, dv: Vector) {
        for h in self.bodies {
            if let Some(b) = ph.w.bodies.get_mut(h) {
                b.set_linvel(b.linvel() + dv, true);
            }
        }
    }
    /// whether vehicles stop it: not the one it comes off, while it is still in her (tossed.rs)
    pub fn meets_vehicles(&self, ph: &mut Phys, on: bool) {
        for h in self.bodies {
            let Some(c) = ph.w.bodies.get(h).and_then(|b| b.colliders().first().copied()) else { continue };
            if let Some(c) = ph.w.colliders.get_mut(c) {
                c.set_collision_groups(groups(G_RAGDOLL, MEETS & if on { u32::MAX } else { !(G_VEHICLE | G_TRAFFIC) }));
            }
        }
    }

    pub fn remove(&self, ph: &mut Phys) {
        for h in self.bodies {
            ph.w.remove_body(h);
        }
    }

    /// where the whole body's mass is and how it moves
    pub fn com(&self, ph: &Phys) -> (Vector, Vector) {
        let (mut c, mut v, mut m) = (Vector::ZERO, Vector::ZERO, 0.0);
        for (i, h) in self.bodies.iter().enumerate() {
            let b = &ph.w.bodies[*h];
            c += b.center_of_mass() * MASS[i];
            v += b.linvel() * MASS[i];
            m += MASS[i];
        }
        (c / m, v / m)
    }

    /// One step of the behaviour, then the muscles towards `target` (the animation's pose, local turns). `ground`: the
    /// height of the ground under the body.
    pub fn step(&mut self, ph: &mut Phys, target: &Local, ground: f32) {
        self.time += DT;
        let (_, v) = self.com(ph);
        let hips = &ph.w.bodies[self.bodies[0]];
        let chest = &ph.w.bodies[self.bodies[2]];
        let chest_up = chest.rotation() * Vector::Y;
        let tilt = chest_up.y.clamp(-1.0, 1.0).acos();
        let height = hips.translation().y - ground;
        let speed = v.length();
        self.still = if speed < 0.25 { self.still + DT } else { 0.0 };
        let flat = Vector::new(v.x, 0.0, v.z);
        if flat.length() > 0.3 {
            self.fall = flat.normalize();
        }
        // (the hips near the ground and the body slowing: down)
        let lying = height < 0.42 && speed < 2.0;
        match self.mode {
            Mode::Balance => {
                // standing it out: the assist fades over a second and a half; past 40 degrees, or with the hips low,
                // it is a fall
                self.assist = (1.0 - self.time / get(T::AssistFade)).max(0.25);
                if self.dead || tilt > 0.7 || height < 0.62 || (self.time > 0.4 && self.assist < 0.3 && tilt > 0.45) {
                    self.mode = Mode::Fall;
                    self.time = 0.0;
                }
            }
            Mode::Struck => {
                // the legs gone, the trunk and the arms bracing: until it is past the bonnet or down
                self.assist = 0.0;
                self.strength = [get(T::StruckLegs), 0.45, get(T::StruckArms), 0.8];
                if self.time > get(T::StruckT) || (lying && self.time > 0.15) {
                    self.mode = Mode::Fall;
                    self.time = 0.0;
                }
            }
            Mode::Fall => {
                self.assist = 0.0;
                // (killed: nothing reaches out to break the fall)
                self.strength = if self.dead { [0.04, 0.06, 0.04, 0.1] } else { [get(T::FallLegs), get(T::FallTrunk), get(T::FallArms), 0.7] };
                // (or caught on something, never quite still: 25 Dec 2026)
                if (lying && self.time > 0.25) || (self.still > 0.4 && self.time > 0.6) || (self.time > 4.0 && speed < 1.5) {
                    self.mode = if self.dead { Mode::Limp } else { Mode::Ground };
                    self.time = 0.0;
                }
            }
            Mode::Ground if self.dead => {
                self.mode = Mode::Limp;
                self.time = 0.0;
            }
            Mode::Ground => {
                // curled and stirring, weaker as it goes
                self.assist = 0.0;
                let k = (1.0 - self.time / self.down_for()).max(0.0);
                self.strength = [0.06 + 0.12 * k, 0.08 + 0.14 * k, 0.1 + 0.2 * k, 0.15 + 0.2 * k];
                if self.time > self.down_for() && (self.still > 0.2 || self.time > self.down_for() + 2.0 && speed < 1.5) {
                    self.mode = Mode::Limp;
                    self.time = 0.0;
                }
            }
            Mode::Limp => {
                self.assist = 0.0;
                let t = get(T::Limp) * if self.dead { 0.5 } else { 1.0 };
                self.strength = [0.04 * t, 0.05 * t, 0.04 * t, 0.1 * t];
            }
        }
        // the muscles
        let mut aim = *target;
        let chest_rot = *chest.rotation();
        let x = Rotation::from_rotation_x;
        let z = Rotation::from_rotation_z;
        match self.mode {
            Mode::Struck => {
                // hands out to what hit them (back the way the body is carried), elbows bent to take it; knees giving
                let d = chest_rot.inverse() * -self.fall;
                let (fwd, side) = (d.z.clamp(-1.0, 1.0), d.x.clamp(-1.0, 1.0));
                let raise = -1.3 * fwd.max(0.0) - 0.4;
                aim.rot[UARM_L] = x(raise) * z(0.3 + 0.8 * side.max(0.0));
                aim.rot[UARM_R] = x(raise) * z(-0.3 - 0.8 * (-side).max(0.0));
                aim.rot[FARM_L] = x(-0.9);
                aim.rot[FARM_R] = x(-0.9);
                aim.rot[SPINE] = x(0.25);
                aim.rot[CHEST] = x(0.15);
                aim.rot[NECK] = x(0.45);
                aim.rot[HEAD] = Rotation::IDENTITY;
                for (t, s) in [(THIGH_L, SHIN_L), (THIGH_R, SHIN_R)] {
                    aim.rot[t] = x(-0.4);
                    aim.rot[s] = x(0.9);
                }
            }
            Mode::Fall => {
                // break the fall: arms out the way it is going, elbows a little bent, chin in, knees bent and the
                // hips folding (not a plank tipping over)
                let d = chest_rot.inverse() * self.fall;
                let fwd = d.z.clamp(-1.0, 1.0);
                let side = d.x.clamp(-1.0, 1.0);
                let raise = -1.2 * fwd.max(0.0) + 0.5 * (-fwd).max(0.0);
                aim.rot[UARM_L] = x(raise) * z(0.4 + 0.9 * side.max(0.0));
                aim.rot[UARM_R] = x(raise) * z(-0.4 - 0.9 * (-side).max(0.0));
                aim.rot[FARM_L] = x(-0.5);
                aim.rot[FARM_R] = x(-0.5);
                aim.rot[SPINE] = x(0.2);
                aim.rot[NECK] = x(0.3);
                aim.rot[HEAD] = Rotation::IDENTITY;
                let k = self.seed * 0.4;
                aim.rot[THIGH_L] = x(-0.5 - k);
                aim.rot[SHIN_L] = x(0.9 + k);
                aim.rot[THIGH_R] = x(-0.35 + k * 0.5);
                aim.rot[SHIN_R] = x(0.7);
            }
            Mode::Ground => {
                // curled on the ground: knees drawn up (one more than the other, by turns), a hand to the head and one
                // to the middle, the head held; slowly, as someone hurt shifts
                let t = self.time * (1.6 + self.seed) + self.seed * 6.0;
                let (a, b) = (t.sin(), (t * 0.7 + 1.3).sin());
                aim.rot[SPINE] = x(0.35 + 0.1 * b);
                aim.rot[CHEST] = x(0.2);
                aim.rot[NECK] = x(0.5);
                aim.rot[HEAD] = Rotation::IDENTITY;
                aim.rot[THIGH_L] = x(-0.9 - 0.35 * a);
                aim.rot[SHIN_L] = x(1.5 + 0.2 * a);
                aim.rot[THIGH_R] = x(-0.6 + 0.3 * a) * z(-0.1);
                aim.rot[SHIN_R] = x(1.2 - 0.2 * a);
                aim.rot[UARM_L] = x(-1.6 - 0.3 * b) * z(0.5);
                aim.rot[FARM_L] = x(-2.0);
                aim.rot[UARM_R] = x(-0.7) * z(-0.3);
                aim.rot[FARM_R] = x(-1.6 - 0.3 * b);
            }
            Mode::Limp => {
                // as it lies: knees and elbows a little bent, nothing straightened
                aim.rot[THIGH_L] = x(-0.3);
                aim.rot[SHIN_L] = x(0.5);
                aim.rot[THIGH_R] = x(-0.2);
                aim.rot[SHIN_R] = x(0.35);
                aim.rot[FARM_L] = x(-0.5);
                aim.rot[FARM_R] = x(-0.4);
                aim.rot[UARM_L] = z(0.35);
                aim.rot[UARM_R] = z(-0.35);
            }
            Mode::Balance => {}
        }
        for i in 1..NPB {
            let Some(jh) = self.joints[i] else { continue };
            let s = self.strength[GROUP[i]];
            let m = get(T::Muscle);
            let (k, c) = (MUSCLE[i].0 * s * m, (MUSCLE[i].1 * s.sqrt() + 0.5) * m);
            let mut q = rel(&aim, i);
            if q.w < 0.0 {
                q = -q;
            }
            let t = [2.0 * q.x.clamp(-1.0, 1.0).asin(), 2.0 * q.y.clamp(-1.0, 1.0).asin(), 2.0 * q.z.clamp(-1.0, 1.0).asin()];
            if let Some(j) = ph.w.impulse_joints.get_mut(jh, false) {
                for (a, ax) in AXES.iter().enumerate() {
                    let l = LIMITS[i][a];
                    j.data.set_motor_position(*ax, t[a].clamp(l[0], l[1]), k, c);
                }
            }
        }
        // the upright assist: a torque on the hips and the chest about the level axis that rights them, and a little
        // damping of their tumble
        if self.assist > 0.0 {
            // (gravity's pull on a 77 kg body leaning about its feet is about 720 N m a radian: together these are about
            // three times that at full assist, so a shove is stood out, and a fading assist lets a bigger one win)
            for i in [0usize, 2] {
                let b = &mut ph.w.bodies[self.bodies[i]];
                let up = b.rotation() * Vector::Y;
                let axis = up.cross(Vector::Y);
                let w = b.angvel();
                let w_level = w - Vector::Y * w.y;
                let tq = (axis * 1100.0 - w_level * 160.0) * self.assist * get(T::Assist);
                b.apply_torque_impulse(tq * DT, true);
            }
        }
    }

    /// The pose of the bodies now, in model space about `root` (the world's axes: drawn with no turn of its own), with
    /// the bones that have no body of their own following their neighbours.
    pub fn read(&self, ph: &Phys, anim: &Anim, root: Vector, out: &mut BonePose) {
        let h = &anim.heads[self.skel.min(anim.heads.len() - 1)];
        for i in 0..NPB {
            let b = &ph.w.bodies[self.bodies[i]];
            out.rot[PB_BONE[i]] = *b.rotation();
            out.pos[PB_BONE[i]] = b.translation() - root;
        }
        out.rot[NECK] = nlerp(out.rot[CHEST], out.rot[HEAD], 0.5);
        out.pos[NECK] = out.pos[CHEST] + out.rot[CHEST] * (h[NECK] - h[CHEST]);
        out.pos[HEAD] = out.pos[NECK] + out.rot[NECK] * (h[HEAD] - h[NECK]);
        for (hand, arm) in [(HAND_L, FARM_L), (HAND_R, FARM_R)] {
            out.rot[hand] = out.rot[arm];
            out.pos[hand] = out.pos[arm] + out.rot[arm] * (h[hand] - h[arm]);
        }
        out.rot[PROP] = out.rot[HAND_R];
        out.pos[PROP] = out.pos[HAND_R];
    }

    /// a shove: an impulse at the chest (N s)
    pub fn push(&self, ph: &mut Phys, impulse: Vector) {
        let b = &mut ph.w.bodies[self.bodies[2]];
        let at = b.translation() + Vector::new(0.0, 0.15, 0.0);
        b.apply_impulse_at_point(impulse, at, true);
    }
}

