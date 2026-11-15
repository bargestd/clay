// Riding (plan S6): a person on a two-wheeler (vehicle.rs), in two tiers as a walker has.
//
// Sitting still (the cheap tier, while nothing is happening): the rider is kinematic, every part placed each step where
// the riding pose puts it on the bike as the bike will stand after the step (nerves riding.rs, the pedals going round
// and the legs with them), and its weight is part of the bike's chassis (Vehicle::take_aboard), so the bike's springs,
// tyres and the hold that keeps it up see one body. Simulated with a pedalling rider on its holds, a 15 kg bicycle was
// twisted off its line by each stroke and fell within seconds; sitting still, nothing moves the rider against the bike.
//
// Simulated on its holds (from the moment anything may touch it): anything dynamic about to reach it (Creature::near,
// as a kinematic walker wakes; its own bike aside), the bike jolted (its speed changed by more than JOLT in a step: its
// front wheel into something fixed), or the rider woken by its host (a push, a blast). Its parts go on from where they
// were placed at the speeds they were moving, and it is held to the bike at five points as a rider holds on: the hips on
// the saddle, the hands on the grips, the feet on the pedals or pegs. Each hold is a spring to its place on the bike (a
// joint's three motors along its axes; the seat's three more turn the pelvis to sit as a rider's), only as strong as
// that hold is (a hand's grip, a saddle under the hips, a foot on a pedal): it carries the rider through braking and
// bumps, and is pulled loose when the bike is stopped short under the rider (its front wheel into a car's side), which
// is what throws a rider over the bars. The nervous system keeps the seated pose (nerves riding.rs) and lets go: struck
// by a blow no muscle answers, a hold pulled further than SLIP, the bike going over. Let go, every hold is taken away and
// the body falls as any other. The bike and the rider are held up together (hold_up), as one body rolling about the line
// its tyres touch the ground along: the rider's balance, which a real one keeps by steering under its weight. Calm on
// its holds for CALM_FOR it sits still again. While it rides, the rider's parts and its own bike do not touch (world.rs
// Hooks).
//
// Cost: sitting still, the riding pose laid and its parts placed (four limbs' inverse kinematics, no joints or contacts
// of its own) and one look about it for anything coming; simulated, five joints of motors in the solver and the rider as
// a person standing still is. Nothing allocated after it is seated.
use crate::creature::nerves::riding::{self, Seat};
use crate::creature::nerves::Mode;
use crate::creature::plan::{Kind as PlanKind, Role};
use crate::creature::pose::MAX_PARTS;
use crate::creature::Creature;
use crate::vehicle::{saddle, Saddle, Vehicle};
use crate::world::*;
use rapier3d::prelude::*;

/// Each hold's spring (N/m), damping (N s/m) and the most it pulls along each axis (N), for a 75 kg rider (scaled by the
/// rider's mass): the seat's carries the body's weight and the braking (a hard stop is 0.85 g), a hand holds as a grip
/// slips well short of its 450 N, a foot as a pedal or a peg pushes back. Together they hold about 3.5 times the body's
/// weight: braking, bumps and a lean are nothing to them, a crash pulls them loose within a step or two.
const SEAT: (f32, f32, f32) = (60_000.0, 2_000.0, 1_500.0);
const HAND: (f32, f32, f32) = (10_000.0, 400.0, 450.0);
const FOOT: (f32, f32, f32) = (6_000.0, 250.0, 400.0);
/// the seat's hold on the pelvis's turn: N m/rad, N m s/rad, the most it turns it with (N m)
const SEAT_TURN: (f32, f32, f32) = (400.0, 40.0, 200.0);
/// held up on its holds: the roll towards upright at this rate (rad/s, critically damped), at most so hard that the
/// sideways push on the whole is this much of its weight
const UPRIGHT_RATE: f32 = 6.0;
const UPRIGHT_MOST: f32 = 0.6;
/// the bike's speed changed by more than this in a step (m/s; 5 g) has jolted it: its rider is simulated
const JOLT: f32 = 0.4;
/// simulated on its holds, sitting calm this long (s: still riding, the holds pulled less than CALM_PULL, m, nothing
/// near, not hit), it sits still again
const CALM_FOR: f32 = 1.0;
const CALM_PULL: f32 = 0.03;
/// a seated adult's centre of mass over its hips' middle and ahead of it (m, the reference adult's leaning a little)
const SITTER_COM: Vector = Vector::new(0.0, 0.22, 0.06);

pub struct Ride {
    pub creature: u32,
    pub vehicle: u32,
    /// the holds while its rider is simulated (seat, left hand, right hand, left foot, right foot); None sitting still
    holds: Option<[ImpulseJointHandle; 5]>,
    /// each hold's place on the bike (its frame) and on its part (the part's frame), and the part
    on_bike: [Vector; 5],
    on_part: [Vector; 5],
    parts: [usize; 5],
    /// the most the seat's or a hand's hold was pulled after the last step (m)
    pub stretch: f32,
    /// how long it has sat calm on its holds (s), and the bike's speed before the step
    calm: f32,
    was: Vector,
    /// each part's place for the riding pose (scratch)
    places: [(Vector, Rotation); MAX_PARTS],
}

/// The rider's five places on the bike (its frame): hips, grips, pedals (where the cranks have them) or pegs.
fn on_bike(sd: &Saddle, crank: f32) -> [Vector; 5] {
    let mirror = |v: Vector| Vector::new(-v.x, v.y, v.z);
    let (l, r) = if sd.crank > 0.0 {
        let (s, c) = crank.sin_cos();
        let d = Vector::new(0.0, -c, s) * sd.crank;
        (sd.feet + d, mirror(sd.feet) - d)
    } else {
        (sd.feet, mirror(sd.feet))
    };
    [sd.hip, sd.grip, mirror(sd.grip), l, r]
}

/// Where the bike holds its rider (world) with the bike standing at `pose`, for the nervous system.
fn seat_of(pose: &Pose, sd: &Saddle, crank: f32, stretch: f32, down: bool) -> Seat {
    let at = on_bike(sd, crank).map(|p| pose.transform_point(p));
    Seat { at, rot: pose.rotation, tilt: sd.tilt, lean: sd.lean, stretch, down }
}

/// A motor on every axis of `axes` pulling the joint's two frames together.
fn motors(mut j: GenericJointBuilder, axes: &[JointAxis], (k, c, cap): (f32, f32, f32)) -> GenericJointBuilder {
    for &ax in axes {
        j = j.motor_model(ax, MotorModel::ForceBased).motor_position(ax, 0.0, k, c).motor_max_force(ax, cap);
    }
    j
}

const LIN: [JointAxis; 3] = [JointAxis::LinX, JointAxis::LinY, JointAxis::LinZ];
const ANG: [JointAxis; 3] = [JointAxis::AngX, JointAxis::AngY, JointAxis::AngZ];

/// Sets or clears (vehicle NONE) the mark on every collider of the creature that keeps it from touching the bike.
fn mark(world: &mut World, c: &Creature, vehicle: u32) {
    let v = if vehicle == NONE { 0u128 } else { (vehicle as u128 + 1) << UD_RIDES_SHIFT };
    for &bh in &c.bodies {
        let Some(b) = world.w.bodies.get(bh) else { continue };
        for col in b.colliders().to_vec() {
            if let Some(co) = world.w.colliders.get_mut(col) {
                co.user_data = (co.user_data & !UD_RIDES) | v;
            }
        }
    }
}

/// Seats a person on a two-wheeler that no one rides: laid on it in the riding pose, moving with it, sitting still, its
/// nervous system riding. None when it cannot (not a person, not a two-wheeler, already ridden, down, out cold).
pub fn seat(world: &mut World, c: &mut Creature, v: &mut Vehicle) -> Option<Ride> {
    if c.plan.kind != PlanKind::Biped || v.ridden || v.down || c.nerves.state.conscious < 0.3 {
        return None;
    }
    let sd = saddle(v.kind)?;
    c.wake(world);
    let b = world.w.bodies.get(v.body)?;
    let (pose, lin, ang, com) = (*b.position(), b.linvel(), b.angvel(), b.center_of_mass());
    let seat = seat_of(&pose, &sd, v.crank, 0.0, false);
    let spine = &c.plan.limbs.spine;
    let (arms, legs) = (&c.plan.limbs.arms, &c.plan.limbs.legs);
    let parts = [spine[0], arms[0][2], arms[1][2], legs[0][2], legs[1][2]];
    let foot = riding::foot_point(&c.plan);
    let on_part = [Vector::ZERO, riding::hand_point(&c.plan, parts[1]), riding::hand_point(&c.plan, parts[2]), foot, foot];
    let mut r = Ride {
        creature: c.id,
        vehicle: v.id,
        holds: None,
        on_bike: on_bike(&sd, v.crank),
        on_part,
        parts,
        stretch: 0.0,
        calm: 0.0,
        was: lin,
        places: [(Vector::ZERO, Rotation::IDENTITY); MAX_PARTS],
    };
    // (the body laid on it in the pose it rides in, moving with it)
    let prot = riding::pelvis_rot(&seat);
    let sp = riding::seat_pose(&c.plan, seat.at[0], prot, &seat);
    riding::places(&c.plan, seat.at[0], prot, &sp, &mut r.places);
    for (i, &bh) in c.bodies.iter().enumerate() {
        if let Some(rb) = world.w.bodies.get_mut(bh) {
            let (p, q) = r.places[i];
            rb.set_position(Pose::from_parts(p, q), true);
            rb.set_linvel(lin + ang.cross(p - com), true);
            rb.set_angvel(ang, true);
        }
    }
    for jh in c.grip.iter_mut() {
        if let Some(j) = jh.take() {
            world.w.impulse_joints.remove(j, true);
        }
    }
    mark(world, c, v.id);
    c.riding = v.id;
    c.nerves.seat = Some(seat);
    c.nerves.go(Mode::Ride);
    v.ridden = true;
    r.sit(world, c, v);
    Some(r)
}

impl Ride {
    /// whether its rider sits still (kinematic, part of the bike) rather than simulated on its holds
    pub fn still(&self) -> bool {
        self.holds.is_none()
    }

    /// Sitting still from now on: no holds, the rider kinematic, its weight aboard the bike.
    fn sit(&mut self, world: &mut World, c: &mut Creature, v: &mut Vehicle) {
        if let Some(holds) = self.holds.take() {
            for h in holds {
                world.w.impulse_joints.remove(h, true);
            }
        }
        c.sit_still(world);
        let k = c.plan.scale_len;
        let at = saddle(v.kind).map_or(Vector::ZERO, |sd| sd.hip) + SITTER_COM * k;
        v.carry(0.0);
        v.take_aboard(world, c.plan.mass, at);
        self.calm = 0.0;
        self.stretch = 0.0;
    }

    /// Simulated on its holds from now on: the rider's parts dynamic at the speeds they were placed with (no
    /// continuous collision while held: the bike's own carries it; a pelvis held at 40 km/h was stopped short by its
    /// sweep every step, 7.7 cm behind its hold), held at five points, its weight off the bike's chassis and hung on it.
    fn loosen(&mut self, world: &mut World, c: &mut Creature, v: &mut Vehicle) {
        if self.holds.is_some() {
            return;
        }
        c.wake(world);
        for &bh in &c.bodies {
            if let Some(rb) = world.w.bodies.get_mut(bh) {
                rb.enable_ccd(false);
            }
        }
        let Some(sd) = saddle(v.kind) else { return };
        let k = c.plan.mass / crate::creature::human::REF_MASS;
        let scaled = |h: (f32, f32, f32)| (h.0 * k, h.1 * k, h.2 * k);
        self.on_bike = on_bike(&sd, v.crank);
        let mut holds = [ImpulseJointHandle::invalid(); 5];
        for h in 0..5 {
            let j = GenericJointBuilder::new(JointAxesMask::empty()).local_anchor2(self.on_part[h]);
            let j = if h == 0 {
                let j = j.local_frame1(Pose::from_parts(self.on_bike[0], crate::creature::pose::rx(sd.tilt)));
                motors(motors(j, &LIN, scaled(SEAT)), &ANG, scaled(SEAT_TURN))
            } else {
                motors(j.local_anchor1(self.on_bike[h]), &LIN, scaled(if h < 3 { HAND } else { FOOT }))
            };
            holds[h] = world.w.impulse_joints.insert(v.body, c.bodies[self.parts[h]], j.build(), true);
        }
        self.holds = Some(holds);
        v.take_aboard(world, 0.0, Vector::ZERO);
        v.carry(c.plan.mass);
        self.calm = 0.0;
    }

    /// Before the creature's step: the bike's places to its nervous system; sitting still, the rider simulated if
    /// anything may touch it (or its host woke it), else placed where the riding pose puts it on the bike as the bike
    /// will stand after the step; simulated, the feet's holds moved with the pedals.
    pub fn before(&mut self, world: &mut World, c: &mut Creature, v: &mut Vehicle, dt: f32) {
        let Some(sd) = saddle(v.kind) else { return };
        let Some(b) = world.w.bodies.get(v.body) else { return };
        let (pose, lin, ang) = (*b.position(), b.linvel(), b.angvel());
        self.was = lin;
        c.nerves.seat = Some(seat_of(&pose, &sd, v.crank, self.stretch, v.down));
        if self.still() {
            if !c.kinematic || c.near(world) {
                self.loosen(world, c, v);
            } else {
                let next = Pose::from_parts(pose.translation + lin * dt, Rotation::from_scaled_axis(ang * dt) * pose.rotation);
                let seat = seat_of(&next, &sd, v.crank, 0.0, v.down);
                let prot = riding::pelvis_rot(&seat);
                let sp = riding::seat_pose(&c.plan, seat.at[0], prot, &seat);
                riding::places(&c.plan, seat.at[0], prot, &sp, &mut self.places);
                c.place(world, &self.places, dt);
                return;
            }
        }
        if sd.crank > 0.0 {
            let now = on_bike(&sd, v.crank);
            if let Some(holds) = self.holds {
                for h in 3..5 {
                    self.on_bike[h] = now[h];
                    if let Some(j) = world.w.impulse_joints.get_mut(holds[h], false) {
                        j.data.set_local_anchor1(now[h]);
                    }
                }
            }
        }
    }

    /// The bike and its rider on its holds held upright, as one body rolling about the line under the bike: the roll's
    /// acceleration a critically damped spring wants, pushed into the bike and every part of the rider as the sideways
    /// force that rolls a rigid body so (its mass times the acceleration times its height over the line), and the bike's
    /// own turn about its centre. Held on the bike's frame alone, a spring sized for both swung a 15 kg frame under its
    /// rider, the seat's hold pulled 8 cm sideways and the rider fell off in 0.2 s; held towards the lean of its turn as
    /// well, the light frame's own wavering turn rocked it over. (Sitting still, the bike holds itself up.)
    pub fn hold_up(&self, world: &mut World, c: &Creature, v: &Vehicle, dt: f32) {
        if self.still() {
            return;
        }
        let Some(b) = world.w.bodies.get(v.body) else { return };
        let pose = *b.position();
        let (fwd, up) = (pose.rotation * Vector::Z, pose.rotation * Vector::Y);
        let err = up.cross(Vector::Y).dot(fwd);
        let spin = b.angvel().dot(fwd);
        let k = UPRIGHT_RATE;
        let mut alpha = k * k * err - 2.0 * k * spin;
        // (the whole's sideways push, sum of m h, capped)
        let base = pose.translation;
        let height = |p: Vector| (p - base).dot(up).max(0.0);
        let (mut mh, mut m) = (b.mass() * height(b.center_of_mass()), b.mass());
        for &bh in &c.bodies {
            if let Some(pb) = world.w.bodies.get(bh) {
                mh += pb.mass() * height(pb.center_of_mass());
                m += pb.mass();
            }
        }
        let most = UPRIGHT_MOST * 9.81 * m;
        if (alpha * mh).abs() > most {
            alpha = most / mh.max(1e-3) * alpha.signum();
        }
        let side = fwd.cross(up);
        for &bh in std::iter::once(&v.body).chain(c.bodies.iter()) {
            if let Some(pb) = world.w.bodies.get_mut(bh) {
                let f = side * (pb.mass() * alpha * height(pb.center_of_mass()));
                pb.apply_impulse(f * dt, true);
            }
        }
        if let Some(pb) = world.w.bodies.get_mut(v.body) {
            pb.apply_torque_impulse(fwd * (v.roll_inertia * alpha * dt), true);
        }
    }

    /// whether its rider has let go (its nervous system rides no more)
    pub fn let_go(&self, c: &Creature) -> bool {
        c.nerves.mode != Mode::Ride
    }

    /// After the world's step: sitting still, the rider simulated if the bike was jolted (it goes on at the speed it was
    /// placed with, as a rider does when the bike stops under it); simulated, how far the seat's and the hands' holds were
    /// pulled, and back to sitting still once calm a while.
    pub fn after(&mut self, world: &mut World, c: &mut Creature, v: &mut Vehicle, dt: f32) {
        let Some(b) = world.w.bodies.get(v.body) else { return };
        let pose = *b.position();
        if self.still() {
            if (b.linvel() - self.was).length() > JOLT {
                self.loosen(world, c, v);
            }
            return;
        }
        let mut most = 0.0f32;
        for h in 0..3 {
            let Some(pb) = world.w.bodies.get(c.bodies[self.parts[h]]) else { continue };
            let d = pose.transform_point(self.on_bike[h]) - pb.position().transform_point(self.on_part[h]);
            most = most.max(d.length());
        }
        self.stretch = most;
        let calm = c.nerves.mode == Mode::Ride && most < CALM_PULL * c.plan.scale_len && c.nerves.state.hit_ago > CALM_FOR && !v.down;
        self.calm = if calm { self.calm + dt } else { 0.0 };
        if self.calm >= CALM_FOR && !c.near(world) {
            self.sit(world, c, v);
        }
    }

    /// How far each hold is pulled (the bike's frame, m): seat, hands, feet (0 sitting still).
    pub fn pulls(&self, world: &World, c: &Creature, v: &Vehicle) -> [Vector; 5] {
        let mut out = [Vector::ZERO; 5];
        if self.still() {
            return out;
        }
        let Some(b) = world.w.bodies.get(v.body) else { return out };
        let pose = *b.position();
        for h in 0..5 {
            let Some(pb) = world.w.bodies.get(c.bodies[self.parts[h]]) else { continue };
            out[h] = pose.inverse_transform_point(pb.position().transform_point(self.on_part[h])) - self.on_bike[h];
        }
        out
    }

    /// The rider is off: every hold taken away, the rider simulated (the creature and the vehicle, where they still are,
    /// told so).
    pub fn end(&mut self, world: &mut World, c: Option<&mut Creature>, v: Option<&mut Vehicle>) {
        if let Some(holds) = self.holds.take() {
            for h in holds {
                world.w.impulse_joints.remove(h, true);
            }
        }
        if let Some(c) = c {
            c.wake(world);
            mark(world, c, NONE);
            c.riding = NONE;
            c.nerves.seat = None;
            // (its core parts sweep again, as a person's do)
            for (i, &bh) in c.bodies.iter().enumerate() {
                let core = matches!(c.plan.parts[i].role, Role::Pelvis | Role::Chest | Role::Head);
                if let Some(rb) = world.w.bodies.get_mut(bh) {
                    rb.enable_ccd(core);
                }
            }
        }
        if let Some(v) = v {
            v.ridden = false;
            v.carry(0.0);
            v.take_aboard(world, 0.0, Vector::ZERO);
        }
    }
}
