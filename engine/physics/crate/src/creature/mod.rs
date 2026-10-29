// Creatures: bodies of jointed parts driven by muscles under a nervous system (engine/physics/docs/plan.md, D3 to D7).
// A creature is built from a body plan (plan.rs: human.rs, animal.rs), and each step its senses are read (senses.rs),
// its nervous system decides what every joint should do (nerves/), and its muscles do it (muscle.rs).
pub mod animal;
pub mod clip;
pub mod human;
pub mod muscle;
pub mod nerves;
pub mod plan;
pub mod pose;
pub mod senses;

use crate::world::*;
use muscle::{MotorPlan, Muscles, AXES};
use nerves::Nerves;
use plan::BodyPlan;
use pose::MAX_PARTS;
use rapier3d::prelude::*;
use senses::Senses;

/// how long a foot that slipped slides before it holds again (s)
const GRIP_SLIP_WAIT: f32 = 0.15;

pub struct Creature {
    pub id: u32,
    pub plan: BodyPlan,
    pub items: Vec<u32>,
    pub bodies: Vec<RigidBodyHandle>,
    pub colliders: Vec<ColliderHandle>,
    /// each part's joint to its parent (None for the root)
    pub joints: Vec<Option<ImpulseJointHandle>>,
    /// each part's subtree as a bitmask
    pub sub: Vec<u32>,
    pub senses: Senses,
    pub nerves: Nerves,
    pub muscles: Muscles,
    pub motor: MotorPlan,
    /// the arms touch nothing of the body's own (UD_QUIET) while it stands
    pub arms_quiet: bool,
    /// the extra solver passes its island has now, and the least it is given (a page's or a game's own setting)
    pub passes: u32,
    pub passes_floor: u32,
    /// the extra solver iterations (substeps) its parts have now
    pub substeps: u32,
    /// the whole-body solve's most rounds a pass now (0: the solver's own)
    pub rounds: u8,
    /// each standing foot's hold on what it stands on (grip_feet), and the time before a foot that slipped may hold again
    pub grip: [Option<ImpulseJointHandle>; plan::SUPPORT_LIMBS],
    pub grip_wait: [f32; plan::SUPPORT_LIMBS],
}

impl Creature {
    /// The creature standing on the ground point `at`, facing `heading` (radians about y; 0 faces +z), moving at `vel`.
    pub fn spawn(world: &mut World, id: u32, plan: BodyPlan, at: Vector, heading: f32, vel: Vector) -> Option<Creature> {
        let n = plan.parts.len().min(MAX_PARTS);
        let rot = Rotation::from_rotation_y(heading);
        let mut items = Vec::with_capacity(n);
        let mut bodies = Vec::with_capacity(n);
        let mut colliders = Vec::with_capacity(n);
        for (i, part) in plan.parts.iter().enumerate().take(n) {
            let pos = at + rot * part.joint;
            let core = matches!(part.role, plan::Role::Pelvis | plan::Role::Chest | plan::Role::Head);
            let rb = RigidBodyBuilder::dynamic()
                .pose(Pose::from_parts(pos, rot))
                .linvel(vel)
                .linear_damping(0.0)
                .angular_damping(0.0)
                .ccd_enabled(core)
                .additional_solver_iterations(0)
                .build();
            let bh = world.w.bodies.insert(rb);
            // (a creature's own group skips Rapier's stabilization passes: its substeps hold its joints and contacts
            // without them, and they were a sixth of its step; a prop it touches keeps them for the group)
            world.w.bodies[bh].set_skip_stabilization(true);
            let Some(item) = world.add_item(bh, K_PART, part.material, part.prims.clone()) else {
                world.w.remove_body(bh);
                for it in &items {
                    world.remove_item(*it);
                }
                return None;
            };
            {
                let it = &mut world.items[item as usize];
                it.okind = O_CREATURE;
                it.owner = id;
                it.part = i as u8;
            }
            let user = udata(item, O_CREATURE, id, i as u8, part.class);
            let mut first = None;
            for p in &part.prims {
                let c = finish(collider_for(p), part.material, user, G_CREATURE, G_ALL)
                    .active_events(ActiveEvents::CONTACT_FORCE_EVENTS)
                    .active_hooks(ActiveHooks::FILTER_CONTACT_PAIRS);
                let ch = world.w.colliders.insert_with_parent(c.build(), bh, &mut world.w.bodies);
                first.get_or_insert(ch);
            }
            crate::body::set_mass_and_events(world, bh, part.mass);
            // (a body part reports hits from a lower force than a crate: what a person feels)
            for &c in world.w.bodies[bh].colliders().to_vec().iter() {
                world.w.colliders[c].set_contact_force_event_threshold(part.mass * 9.81 * 1.5);
            }
            items.push(item);
            bodies.push(bh);
            colliders.push(first.unwrap_or(ColliderHandle::invalid()));
        }
        let mut joints = vec![None; n];
        for i in 1..n {
            let def = &plan.parts[i];
            let p = def.parent as usize;
            let mut locked = JointAxesMask::LIN_AXES;
            if def.locked[0] {
                locked |= JointAxesMask::ANG_X;
            }
            if def.locked[1] {
                locked |= JointAxesMask::ANG_Y;
            }
            if def.locked[2] {
                locked |= JointAxesMask::ANG_Z;
            }
            let mut j = GenericJointBuilder::new(locked)
                .local_anchor1(def.joint - plan.parts[p].joint)
                .local_anchor2(Vector::ZERO)
                .contacts_enabled(false);
            // (solved as one body: its joints one articulation, by the creature's id)
            if world.whole_bodies {
                j = j.articulation(id + 1);
            }
            for (a, ax) in AXES.iter().enumerate() {
                if !def.locked[a] {
                    j = j.limits(*ax, def.limits[a]).motor_model(*ax, MotorModel::ForceBased).motor_position(*ax, 0.0, 0.0, 0.0);
                }
            }
            joints[i] = Some(world.w.impulse_joints.insert(bodies[p], bodies[i], j.build(), true));
        }
        let sub = plan.subtrees();
        let nerves = Nerves::new(&plan, id);
        // (solved as one body, a servo follows its target exactly: the target's own speed fed forward then closes a loop
        // through the balance, which aims from where the body is, and the first step threw the arms at 14 m/s)
        let whole = world.whole_bodies;
        Some(Creature { id, plan, items, bodies, colliders, joints, sub, senses: Senses::default(), nerves, muscles: Muscles { no_tgt_vel: whole, ..Muscles::default() }, motor: MotorPlan::default(), arms_quiet: false, passes: 0, passes_floor: 0, substeps: 0, rounds: 0, grip: [None; plan::SUPPORT_LIMBS], grip_wait: [0.0; plan::SUPPORT_LIMBS] })
    }

    pub fn remove(&self, world: &mut World) {
        for jh in self.grip.iter().flatten() {
            world.w.impulse_joints.remove(*jh, false);
        }
        for &it in &self.items {
            world.remove_item(it);
        }
    }

    /// Before the world's step: senses, the nervous system, the muscles.
    pub fn pre_step(&mut self, world: &mut World, clips: &[clip::Clip], dt: f32) {
        self.senses.update(world, &self.plan, &self.bodies, &self.colliders, self.id, dt);
        if self.nerves.wants_sight() {
            self.senses.look(world, self.id, 6.0, self.plan.height);
        }
        self.nerves.step(&self.plan, &self.sub, &self.senses, clips, &mut self.motor, &mut self.muscles, dt);
        // (its simulation level: extra solver passes and substeps by what it is doing, nerves.level)
        let (want, sub, rounds) = self.nerves.level(&self.plan, &self.senses);
        let want = want.max(self.passes_floor);
        if rounds != self.rounds {
            self.rounds = rounds;
            if let Some(rb) = self.bodies.first().and_then(|&b| world.w.bodies.get_mut(b)) {
                rb.set_articulation_rounds(rounds);
            }
        }
        if sub != self.substeps {
            self.substeps = sub;
            for &b in &self.bodies {
                if let Some(rb) = world.w.bodies.get_mut(b) {
                    rb.set_additional_solver_iterations(sub as usize);
                }
            }
        }
        if want != self.passes {
            self.passes = want;
            for &b in &self.bodies {
                if let Some(rb) = world.w.bodies.get_mut(b) {
                    rb.set_additional_pgs_iterations(want as usize);
                }
            }
        }
        // (standing, the arms hang against the sides: contacts that hold nothing up, measured at a third of the
        // solver's work for a standing person; they come back the moment it falls, lies or is in the air)
        let quiet = self.nerves.mode == nerves::Mode::Stand;
        if quiet != self.arms_quiet {
            self.arms_quiet = quiet;
            for (i, part) in self.plan.parts.iter().enumerate() {
                if !matches!(part.role, plan::Role::UpperArm | plan::Role::Forearm | plan::Role::Hand) {
                    continue;
                }
                let Some(b) = world.w.bodies.get(self.bodies[i]) else { continue };
                for c in b.colliders().to_vec() {
                    if let Some(co) = world.w.colliders.get_mut(c) {
                        co.user_data = if quiet { co.user_data | UD_QUIET } else { co.user_data & !UD_QUIET };
                    }
                }
            }
        }
        self.grip_feet(world, dt);
        // (the hits have been felt)
        self.senses.nhits = 0;
        self.muscles.apply(world, &self.plan, &self.sub, &self.bodies, &self.joints, &self.senses, &self.motor, dt);
        self.nerves.apply_cheats(world, &self.plan, &self.bodies, &self.senses, dt);
    }

    /// Planted feet hold (static friction kept exactly): while it stands, a foot that carries weight and is not stepping
    /// is held along the ground where it stands, by a joint to what it stands on that leaves it free to lift and turn;
    /// let go when it steps, lifts or the body does anything but stand, and when holding it would take more push along
    /// the ground than the pair's friction gives under the foot's load (a real slip: it slides, and holds again a
    /// moment later). Rapier's friction, within its few passes, let a loaded foot creep 4 cm a second under the push of
    /// the legs' own servos, and a body standing still drew its feet together and fell in 10 to 40 s. A joint of two rows
    /// a planted foot; made and let go only as feet land and lift.
    fn grip_feet(&mut self, world: &mut World, dt: f32) {
        let on = self.nerves.params.get(nerves::params::P::Grip) > 0.0;
        let per = world.w.integration_parameters.num_solver_iterations as f32 / dt;
        for k in 0..plan::SUPPORT_LIMBS {
            let Some(&foot) = self.plan.support_limb(k).and_then(|l| l.last()) else { continue };
            self.grip_wait[k] = (self.grip_wait[k] - dt).max(0.0);
            let load = self.senses.foot_load[k];
            let under = self.senses.foot_on[k];
            let want = on
                && self.nerves.mode == nerves::Mode::Stand
                && self.nerves.balance.swing != k as i32
                && self.senses.support & (1 << foot) != 0
                && under.is_some()
                && self.grip_wait[k] <= 0.0;
            if let Some(jh) = self.grip[k] {
                let mut keep = want;
                if let (true, Some(j), Some((_, mu))) = (keep, world.w.impulse_joints.get(jh), under) {
                    // (slipping: the hold's push along the ground past what friction gives the foot's load)
                    let push = Vec2::new(j.impulses[0], j.impulses[2]).length() * per;
                    if push > mu * load {
                        keep = false;
                        self.grip_wait[k] = GRIP_SLIP_WAIT;
                    }
                }
                if !keep {
                    world.w.impulse_joints.remove(jh, true);
                    self.grip[k] = None;
                }
            } else if want {
                let Some((ub, _)) = under else { continue };
                let Some(b) = world.w.bodies.get(ub) else { continue };
                // (held at the middle of the sole, on the ground)
                let ps = &self.senses.parts[foot];
                // (a quadruped's paw: the bottom of its segment)
                let at = if self.plan.kind == plan::Kind::Biped {
                    Vector::new(0.0, -self.plan.ankle_height, self.plan.foot_len * (0.5 - self.plan.ankle_along))
                } else {
                    let len = self.plan.parts[foot].prims.first().map_or(self.plan.ankle_height, |p| -p.local.translation.y * 2.0);
                    Vector::new(0.0, -len, 0.0)
                };
                let p = ps.pos + ps.rot * at;
                let a1 = b.position().inverse_transform_point(p);
                let j = GenericJointBuilder::new(JointAxesMask::LIN_X | JointAxesMask::LIN_Z).local_anchor1(a1).local_anchor2(at).build();
                self.grip[k] = Some(world.w.impulse_joints.insert(ub, self.bodies[foot], j, true));
            }
        }
    }

    /// Laid on the ground where it stands, still: `how` 0 on its back, 1 on its front, 2 on its side (turned about its own
    /// axes, whichever way it faced), as if it had fallen and lain a moment.
    pub fn lay(&mut self, world: &mut World, how: u32) {
        use pose::{heading_of, rx, rz};
        let pelvis = self.plan.limbs.spine[0];
        let Some(pb) = world.w.bodies.get(self.bodies[pelvis]) else { return };
        let yaw = Rotation::from_rotation_y(heading_of(*pb.rotation()));
        let local = match how {
            1 => rx(std::f32::consts::FRAC_PI_2),
            2 => rz(std::f32::consts::FRAC_PI_2),
            _ => rx(-std::f32::consts::FRAC_PI_2),
        };
        let turn = yaw * local * yaw.inverse();
        let pivot = Vector::new(pb.translation().x, self.senses.ground_y, pb.translation().z);
        let lift = Vector::new(0.0, 0.16 * self.plan.scale_len, 0.0);
        for &b in &self.bodies {
            if let Some(rb) = world.w.bodies.get_mut(b) {
                let p = pivot + turn * (rb.translation() - pivot) + lift;
                let r = turn * *rb.rotation();
                rb.set_position(Pose::from_parts(p, r), true);
                rb.set_linvel(Vector::ZERO, true);
                rb.set_angvel(Vector::ZERO, true);
            }
        }
        for jh in self.grip.iter_mut() {
            if let Some(j) = jh.take() {
                world.w.impulse_joints.remove(j, true);
            }
        }
        self.nerves.go(nerves::Mode::Ground);
    }

    /// which part an item is, if it is one of this creature's
    pub fn part_of(&self, item: u32) -> Option<usize> {
        self.items.iter().position(|&i| i == item)
    }

    /// An impulse (N s) on one part at a world point, as a hit the nervous system feels.
    pub fn push(&mut self, world: &mut World, part: usize, j: Vector, at: Vector) {
        if let Some(&bh) = self.bodies.get(part) {
            if let Some(b) = world.w.bodies.get_mut(bh) {
                b.apply_impulse_at_point(j, at, true);
            }
        }
    }

    /// the body's total kinetic energy and momentum
    pub fn momentum(&self) -> (f32, Vector) {
        let (mut e, mut p) = (0.0, Vector::ZERO);
        for ps in &self.senses.parts[..self.senses.n] {
            e += 0.5 * ps.mass * ps.vel.length_squared();
            p += ps.vel * ps.mass;
        }
        (e, p)
    }
}
