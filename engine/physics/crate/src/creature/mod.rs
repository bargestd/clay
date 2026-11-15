// Creatures: bodies of jointed parts driven by muscles under a nervous system (engine/physics/docs/plan.md, D3 to D7).
// A creature is built from a body plan (plan.rs: human.rs, animal.rs), and each step its senses are read (senses.rs),
// its nervous system decides what every joint should do (nerves/), and its muscles do it (muscle.rs).
//
// Its cheapest tier (D6's kinematic mode; plan D15): a creature walking calmly on a clip, allowed it by its host
// (`tier_kinematic`), has its parts follow the clip exactly as kinematic bodies: no senses, nerves, muscles, joints or
// contacts with the ground, only the clip laid and its parts placed. Anything dynamic coming near (its gap closing
// within WAKE_AHEAD, or under WAKE_GAP) wakes it before it touches: its parts become dynamic again with the clip's
// speeds, and it walks on in Mode::Move, its pins taking whatever hits it. Walking calmly again for CALM_FOR it goes
// back. While kinematic its joints are off and its parts' colliders too (Rapier solved the joints of a kinematic tree
// and kept 17 colliders in its broad phase: 12 us of a 13 us step); one sensor capsule round the whole body (`proxy`)
// stands in for them, so a ray (a shot, a pick) still finds it. Two kinematic creatures pass through each other
// (keeping people apart is the host's steering). A rider sitting its bike while nothing happens is kinematic the same
// way (ride.rs places its parts on the bike each step; `riding` is the vehicle it sits), and wakes the same way.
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
use pose::{xz, MAX_PARTS};
use rapier3d::prelude::*;
use senses::Senses;

/// how long a foot that slipped slides before it holds again (s)
const GRIP_SLIP_WAIT: f32 = 0.15;
/// a hand closes on a hold once its palm is this near the point it reached for, or touching anything this near it (m, the
/// reference adult's), where the thing is nearest the palm; held, it lets go when pulled HAND_SLIP off it. Its hold is a
/// spring of HAND_K (N/m) and HAND_C (N s/m) a 75 kg body's, capped at hold.grip each way
const GRAB_NEAR: f32 = 0.06;
const GRAB_TOUCH: f32 = 0.2;
const HAND_SLIP: f32 = 0.1;
const HAND_K: f32 = 20_000.0;
const HAND_C: f32 = 400.0;
/// the kinematic tier: anything dynamic whose gap to the body (a vertical cylinder of BODY_R) is under WAKE_GAP, or
/// closing within WAKE_AHEAD at the speed between them, wakes it; looked for within WAKE_LOOK of it (m, s; lengths the
/// reference adult's)
const BODY_R: f32 = 0.35;
const WAKE_GAP: f32 = 0.15;
const WAKE_AHEAD: f32 = 0.2;
const WAKE_LOOK: f32 = 2.5;
/// walking calmly this long (s), its pelvis within CALM_OFF of its path (m) and not hit for CALM_AFTER_HIT (s), it goes
/// kinematic; the parts' offsets from the clip then ease out over KIN_BLEND (s)
const CALM_FOR: f32 = 1.0;
const CALM_OFF: f32 = 0.05;
const CALM_AFTER_HIT: f32 = 2.0;
const KIN_BLEND: f32 = 0.25;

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
    /// its host lets it go kinematic while it walks calmly on a clip; and whether it is now
    pub tier_kinematic: bool,
    pub kinematic: bool,
    /// how long it has walked calmly; made kinematic at the start of the next step
    calm_for: f32,
    to_kinematic: bool,
    /// gone kinematic: each part's offset from where the clip has it (eased out over KIN_BLEND), and the time since
    kin_off: [(Vector, Rotation); MAX_PARTS],
    kin_t: f32,
    /// each part's place and turn as the clip lays it (scratch)
    places: [(Vector, Rotation); MAX_PARTS],
    /// the sensor round the whole body that stands in for its parts while kinematic (on the pelvis)
    pub proxy: ColliderHandle,
    /// the vehicle it rides (ride.rs; NONE: none): kinematic, it sits it as ride.rs places it; its bike never wakes it
    pub riding: u32,
    /// each hand's hold on a thing it closed on (a rail, a post, an edge: grip_hands): the joint, and the hold
    pub hand_hold: [Option<(ImpulseJointHandle, senses::Hold)>; 2],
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
        // (the stand-in for the parts while kinematic: a capsule from the ground to the head, a sensor, weightless, off;
        // only a two-legged body moves on clips, so only it has one)
        let proxy = if plan.kind != plan::Kind::Biped {
            ColliderHandle::invalid()
        } else {
            let r = 0.25 * plan.scale_len;
            let hip = plan.parts[0].joint.y;
            let user = world.w.colliders.get(colliders[0]).map_or(0, |c| c.user_data);
            let c = ColliderBuilder::capsule_y((plan.height * 0.5 - r).max(0.05), r)
                .translation(Vector::new(0.0, plan.height * 0.5 - hip, 0.0))
                .sensor(true)
                .density(0.0)
                .user_data(user)
                .collision_groups(groups(G_CREATURE, G_ALL))
                .enabled(false);
            world.w.colliders.insert_with_parent(c.build(), bodies[0], &mut world.w.bodies)
        };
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
        Some(Creature { id, plan, items, bodies, colliders, joints, sub, senses: Senses::default(), nerves, muscles: Muscles { no_tgt_vel: whole, ..Muscles::default() }, motor: MotorPlan::default(), arms_quiet: false, passes: 0, passes_floor: 0, substeps: 0, rounds: 0, grip: [None; plan::SUPPORT_LIMBS], grip_wait: [0.0; plan::SUPPORT_LIMBS],
            tier_kinematic: false, kinematic: false, calm_for: 0.0, to_kinematic: false, kin_off: [(Vector::ZERO, Rotation::IDENTITY); MAX_PARTS], kin_t: 0.0, places: [(Vector::ZERO, Rotation::IDENTITY); MAX_PARTS], proxy, riding: NONE, hand_hold: [None; 2] })
    }

    pub fn remove(&self, world: &mut World) {
        for jh in self.grip.iter().flatten() {
            world.w.impulse_joints.remove(*jh, false);
        }
        for (jh, _) in self.hand_hold.iter().flatten() {
            world.w.impulse_joints.remove(*jh, false);
        }
        for &it in &self.items {
            world.remove_item(it);
        }
    }

    /// Before the world's step: senses, the nervous system, the muscles (or, kinematic, its parts placed on the clip).
    pub fn pre_step(&mut self, world: &mut World, clips: &[clip::Clip], dt: f32) {
        if self.to_kinematic {
            self.to_kinematic = false;
            self.go_kinematic(world);
        }
        if self.kinematic {
            // (sitting a bike: ride.rs placed it)
            if self.riding != NONE {
                return;
            }
            if self.glide(world, clips, dt) {
                return;
            }
            self.go_dynamic(world);
        }
        let n_asks = self.nerves.n_asks;
        let feel = (self.nerves.params.get(nerves::params::P::FeelGround) > 0.5).then_some(&self.nerves.asks[..n_asks]);
        self.senses.update(world, &self.plan, &self.bodies, &self.colliders, self.id, feel, dt);
        if self.nerves.wants_sight() {
            self.senses.look(world, self.id, 6.0, self.plan.height);
        }
        // (what its hands hold, and while it falls, staggers or teeters, what is within reach to catch itself on)
        self.senses.held = [self.hand_hold[0].map(|h| h.1), self.hand_hold[1].map(|h| h.1)];
        for (jh, _) in self.hand_hold.iter().flatten() {
            if let Some(j) = world.w.impulse_joints.get(*jh) {
                let at = world.w.bodies.get(j.body1()).map_or(j.data.local_anchor1(), |b| b.position().transform_point(j.data.local_anchor1()));
                self.senses.lean_on(pose::xz(at));
            }
        }
        if self.nerves.wants_reach() {
            let dir = self.nerves.reach_dir(&self.senses);
            self.senses.reach_around(world, &self.plan, dir);
        } else {
            self.senses.holds = [None; 2];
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
        // (standing or walking, the arms hang and swing against the sides: contacts that hold nothing up, measured at a
        // third of the solver's work for a standing person; they come back the moment it falls, lies or is in the air)
        let quiet = matches!(self.nerves.mode, nerves::Mode::Stand | nerves::Mode::Move);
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
        self.grip_hands(world);
        // (the hits have been felt)
        self.senses.nhits = 0;
        self.muscles.apply(world, &self.plan, &self.sub, &self.bodies, &self.joints, &self.senses, &self.motor, dt);
        self.nerves.apply_cheats(world, &self.plan, &self.bodies, &self.senses, dt);
        // (walking calmly on its clip a while, nothing near: kinematic from the next step)
        let mv = &self.nerves.mover;
        let calm = self.tier_kinematic
            && self.nerves.mode == nerves::Mode::Move
            && mv.cruising(&self.plan)
            && mv.off < CALM_OFF * self.plan.scale_len * mv.stray()
            && self.nerves.state.hit_ago > CALM_AFTER_HIT
            && self.nerves.want.is_some_and(|w| w.clip == mv.clip);
        self.calm_for = if calm { self.calm_for + dt } else { 0.0 };
        if self.calm_for >= CALM_FOR && !self.near(world) {
            self.to_kinematic = true;
            self.calm_for = 0.0;
        }
    }

    /// Whether anything dynamic but itself is near enough to touch it soon: its gap to the body (a vertical cylinder at
    /// the pelvis, from the ground to the head) under WAKE_GAP or closing within WAKE_AHEAD. One box query of the
    /// broad phase's tree, then a sphere test a body found.
    pub fn near(&self, world: &World) -> bool {
        let k = self.plan.scale_len;
        let at = self.senses.parts[0].pos;
        let (low, high) = (self.senses.ground_y - 0.1, self.senses.ground_y + self.plan.height + 0.2);
        let reach = (BODY_R + WAKE_LOOK) * k;
        let aabb = Aabb::new(Vector::new(at.x - reach, low, at.z - reach), Vector::new(at.x + reach, high, at.z + reach));
        for (_, col) in world.w.intersect_aabb_conservative(aabb, QueryFilter::only_dynamic()) {
            if ud_okind(col.user_data) == O_CREATURE && ud_owner(col.user_data) == self.id {
                continue;
            }
            if ud_okind(col.user_data) == O_VEHICLE && ud_owner(col.user_data) == self.riding {
                continue;
            }
            let Some(b) = col.parent().and_then(|h| world.w.bodies.get(h)) else { continue };
            let bb = col.compute_aabb();
            let (c, r) = (bb.center(), bb.half_extents().length());
            let dxz = Vec2::new(c.x - at.x, c.z - at.z).length();
            let dy = if c.y < low { low - c.y } else if c.y > high { c.y - high } else { 0.0 };
            let gap = (dxz * dxz + dy * dy).sqrt() - r - BODY_R * k;
            let closing = (b.linvel() - self.senses.vel).length();
            if gap < WAKE_GAP * k + closing * WAKE_AHEAD {
                return true;
            }
        }
        false
    }

    /// Kinematic: the clip on by a step and every part set to where it lays it (the offsets it went kinematic with
    /// easing out); the senses kept from the placing. False when it must be simulated instead (something near, asked
    /// to stop or to change its clip).
    fn glide(&mut self, world: &mut World, clips: &[clip::Clip], dt: f32) -> bool {
        if self.near(world) {
            return false;
        }
        let k = self.plan.scale_len;
        let at = xz(self.nerves.mover.root.0);
        let mv_clip = self.nerves.mover.clip;
        let Some(w) = self.nerves.want.as_mut() else { return false };
        if w.clip != mv_clip {
            return false;
        }
        w.steer(at, 0.8 * k);
        let heading = w.heading;
        if !self.nerves.mover.glide(&self.plan, &self.nerves.params, clips, heading, &self.senses, dt) {
            return false;
        }
        self.nerves.mover.place_all(&self.plan, &mut self.places);
        let f = 1.0 - { let x = (self.kin_t / KIN_BLEND).clamp(0.0, 1.0); x * x * (3.0 - 2.0 * x) };
        self.kin_t += dt;
        let s = &mut self.senses;
        let (mut com, mut vel, mut m) = (Vector::ZERO, Vector::ZERO, 0.0);
        for (i, &bh) in self.bodies.iter().enumerate() {
            let (mut p, mut r) = self.places[i];
            if f > 0.0 {
                p += self.kin_off[i].0 * f;
                r = Rotation::IDENTITY.slerp(self.kin_off[i].1, f) * r;
            }
            if let Some(b) = world.w.bodies.get_mut(bh) {
                b.set_next_kinematic_position(Pose::from_parts(p, r));
            }
            // (its senses as the clip moves it: the part's centre of mass kept where it sits on the part)
            let ps = &mut s.parts[i];
            let c = p + r * (ps.rot.inverse() * (ps.com - ps.pos));
            ps.vel = (c - ps.com) / dt;
            ps.com = c;
            ps.pos = p;
            ps.rot = r;
            com += c * ps.mass;
            vel += ps.vel * ps.mass;
            m += ps.mass;
        }
        if m > 0.0 {
            s.com = com / m;
            s.vel = vel / m;
        }
        // (the ground under the placed soles and where the walk asked, for the next step's laying)
        if self.nerves.params.get(nerves::params::P::FeelGround) > 0.5 {
            let mv = &self.nerves.mover;
            self.senses.feel_under(world);
            self.senses.feel_ground(world, &self.plan, &mv.asks[..mv.n_asks]);
        }
        true
    }

    /// Kinematic: every part follows the clip from the next step (its offset from it now eased out).
    fn go_kinematic(&mut self, world: &mut World) {
        self.nerves.mover.place_all(&self.plan, &mut self.places);
        for (i, &bh) in self.bodies.iter().enumerate() {
            let Some(b) = world.w.bodies.get_mut(bh) else { continue };
            let (cp, cr) = self.places[i];
            self.kin_off[i] = (b.translation() - cp, *b.rotation() * cr.inverse());
            b.set_body_type(RigidBodyType::KinematicPositionBased, true);
            // (its mass kept as the body's own while its colliders are off: a collider off weighs nothing, and a part
            // woken weightless took no push until Rapier's next step)
            let mp = b.mass_properties().local_mprops;
            b.set_additional_mass_properties(mp, false);
        }
        self.solid(world, false);
        for jh in self.grip.iter_mut() {
            if let Some(j) = jh.take() {
                world.w.impulse_joints.remove(j, true);
            }
        }
        self.let_go_hands(world);
        self.kinematic = true;
        self.kin_t = 0.0;
        // (its nerves rest while it glides: no change of mode to tell)
        self.nerves.changed = false;
    }

    /// Kinematic sitting a vehicle (ride.rs places every part each step, `place`): its joints, colliders and planted feet
    /// off as a walker's are, its nervous system resting.
    pub fn sit_still(&mut self, world: &mut World) {
        for &bh in &self.bodies {
            let Some(b) = world.w.bodies.get_mut(bh) else { continue };
            b.set_body_type(RigidBodyType::KinematicPositionBased, true);
            let mp = b.mass_properties().local_mprops;
            b.set_additional_mass_properties(mp, false);
        }
        self.solid(world, false);
        for jh in self.grip.iter_mut() {
            if let Some(j) = jh.take() {
                world.w.impulse_joints.remove(j, true);
            }
        }
        self.let_go_hands(world);
        self.kinematic = true;
        self.nerves.changed = false;
    }

    /// Kinematic: every part to `places` (each part's joint place and turn, world) by the end of the step, and its senses
    /// kept from it (each part's centre of mass where it sits on the part, its speed from how far it goes).
    pub fn place(&mut self, world: &mut World, places: &[(Vector, Rotation)], dt: f32) {
        // (its nervous system rests, but its time in the mode goes on)
        self.nerves.time += dt;
        self.nerves.mode_t += dt;
        let s = &mut self.senses;
        s.n = self.bodies.len();
        let (mut com, mut vel, mut m) = (Vector::ZERO, Vector::ZERO, 0.0);
        for (i, &bh) in self.bodies.iter().enumerate() {
            let (p, r) = places[i];
            let ps = &mut s.parts[i];
            let mut local = Vector::ZERO;
            if let Some(b) = world.w.bodies.get_mut(bh) {
                b.set_next_kinematic_position(Pose::from_parts(p, r));
                let mp = b.mass_properties().local_mprops;
                local = mp.local_com;
                ps.mass = mp.mass();
            }
            let c = p + r * local;
            ps.vel = (c - ps.com) / dt;
            ps.com = c;
            ps.pos = p;
            ps.rot = r;
            com += c * ps.mass;
            vel += ps.vel * ps.mass;
            m += ps.mass;
        }
        if m > 0.0 {
            s.com = com / m;
            s.vel = vel / m;
        }
    }

    /// Its joints and its parts' colliders on (simulated) or off with the stand-in on (kinematic).
    fn solid(&self, world: &mut World, on: bool) {
        for jh in self.joints.iter().flatten() {
            if let Some(j) = world.w.impulse_joints.get_mut(*jh, false) {
                j.data.set_enabled(on);
            }
        }
        for &bh in &self.bodies {
            let Some(b) = world.w.bodies.get(bh) else { continue };
            for c in b.colliders().to_vec() {
                if c != self.proxy {
                    if let Some(co) = world.w.colliders.get_mut(c) {
                        co.set_enabled(on);
                    }
                }
            }
        }
        if let Some(co) = world.w.colliders.get_mut(self.proxy) {
            co.set_enabled(!on);
        }
    }

    /// Simulated from now on if it was kinematic (something is about to act on it: a push, a grab, a blast).
    pub fn wake(&mut self, world: &mut World) {
        if self.kinematic {
            self.go_dynamic(world);
        }
    }

    /// Simulated again, from the clip's own speeds (a kinematic body's, kept as it turns dynamic), in Mode::Move.
    fn go_dynamic(&mut self, world: &mut World) {
        self.solid(world, true);
        for &bh in &self.bodies {
            if let Some(b) = world.w.bodies.get_mut(bh) {
                // (its colliders carry its mass again from the next step; until then the mass it had stands)
                b.set_additional_mass_properties(MassProperties::default(), false);
                b.set_body_type(RigidBodyType::Dynamic, true);
            }
        }
        // (the muscles' last targets are from before it went kinematic: their speed would be a jump)
        self.muscles.prev_tgt = [[f32::NAN; 3]; MAX_PARTS];
        self.kinematic = false;
        self.calm_for = 0.0;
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

    /// Hands hold on (Nerves::hold_want: a rail, a post, an edge it reaches for): a hand whose palm comes within
    /// GRAB_NEAR of its hold closes on it, a spring from the palm to the point held capped at the grip (hold.grip, by
    /// strength and size) each way, so a body falling on it is slowed only as hard as a hand can hold; it lets go when the
    /// nerves no longer want it, or pulled HAND_SLIP off it.
    fn grip_hands(&mut self, world: &mut World) {
        let p = &self.nerves.params;
        let grip = p.get(nerves::params::P::HoldGrip) * p.get(nerves::params::P::Strength) * self.plan.scale_mass.powf(2.0 / 3.0);
        let k = self.plan.scale_mass;
        let sc = self.plan.scale_len;
        for a in 0..2 {
            let Some(&hand) = self.plan.limbs.arms[a].last() else { continue };
            let at_hand = nerves::riding::hand_point(&self.plan, hand);
            let Some(hb) = world.w.bodies.get(self.bodies[hand]) else { continue };
            let palm = hb.position().transform_point(at_hand);
            let want = self.nerves.hold_want[a];
            if let Some((jh, _)) = self.hand_hold[a] {
                let slipped = world.w.impulse_joints.get(jh).is_none_or(|j| {
                    let held = world.w.bodies.get(j.body1()).map_or(j.data.local_anchor1(), |b| b.position().transform_point(j.data.local_anchor1()));
                    (held - palm).length() > HAND_SLIP * sc
                });
                if want.is_none() || slipped {
                    world.w.impulse_joints.remove(jh, true);
                    self.hand_hold[a] = None;
                }
            } else if let Some(h) = want {
                let Some(b) = world.w.bodies.get(h.body) else { continue };
                let near = (palm - h.at).length();
                let touching = self.senses.contact & (1 << hand) != 0;
                if grip <= 0.0 || (near > GRAB_NEAR * sc && !(touching && near < GRAB_TOUCH * sc)) {
                    continue;
                }
                // (closed where the thing is nearest the palm: the point reached for moves as the shoulder does)
                let at = world.w.colliders.get(h.collider).map_or(h.at, |c| c.shape().project_point(c.position(), palm, true).point);
                let mut j = GenericJointBuilder::new(JointAxesMask::empty()).local_anchor1(b.position().inverse_transform_point(at)).local_anchor2(at_hand);
                for ax in [JointAxis::LinX, JointAxis::LinY, JointAxis::LinZ] {
                    j = j.motor_model(ax, MotorModel::ForceBased).motor_position(ax, 0.0, HAND_K * k, HAND_C * k).motor_max_force(ax, grip);
                }
                let jh = world.w.impulse_joints.insert(h.body, self.bodies[hand], j.build(), true);
                self.hand_hold[a] = Some((jh, h));
            }
        }
    }

    /// Both hands let go of whatever they hold.
    pub fn let_go_hands(&mut self, world: &mut World) {
        for a in 0..2 {
            if let Some((jh, _)) = self.hand_hold[a].take() {
                world.w.impulse_joints.remove(jh, true);
            }
        }
    }

    /// Laid on the ground where it stands, still: `how` 0 on its back, 1 on its front, 2 on its side (turned about its own
    /// axes, whichever way it faced), as if it had fallen and lain a moment.
    pub fn lay(&mut self, world: &mut World, how: u32) {
        use pose::{heading_of, rx, rz};
        self.wake(world);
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
        self.let_go_hands(world);
        self.nerves.go(nerves::Mode::Ground);
    }

    /// which part an item is, if it is one of this creature's
    pub fn part_of(&self, item: u32) -> Option<usize> {
        self.items.iter().position(|&i| i == item)
    }

    /// An impulse (N s) on one part at a world point, as a hit the nervous system feels (kinematic, it wakes first).
    pub fn push(&mut self, world: &mut World, part: usize, j: Vector, at: Vector) {
        if self.kinematic {
            self.go_dynamic(world);
        }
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
