// Vehicles (plan S6, D8): a chassis of primitives carried on four ray-cast wheels (Rapier's
// DynamicRayCastVehicleController: each wheel a spring and damper along a ray down from the chassis, its tyre's grip along
// and across its way limited by the load on it), driven to hold a speed, braked and steered; drawn as its primitives and
// four wheels (virtual items, placed where the rays put them after each step). Its shapes are what matters when it
// strikes a person: the bumper at the shins, the bonnet's edge at the thighs, the bonnet and the windscreen where the
// trunk and head come down (a saloon: the person wraps over it), or a van's high flat front (the person is thrown ahead
// of it). The wheels' rays see only fixed ground, so a body lying in the road is pushed by the chassis, not driven over.
//
// Two wheels (a bicycle, a motorbike): the same, on two rays in line, the wheels solid pieces of the chassis that meet
// anything but the ground (a car's side, a person) while it runs; its springs, drive and brakes sized for its rider's
// weight too. Ridden (ride.rs) it is held up, leaning for its turn, and its rider steers it for the heading it holds:
// with its rider sitting still, the rider's weight is part of its chassis and it is held up alone (hold_upright); with
// its rider simulated on its holds, the two are held up together (ride.rs hold_up). Ridden no more, it falls, and once it
// is down (tipped past DOWN_ROLL) the rays are done with and it lies and slides on its pieces, wheels and all.
// Not yet: crumple zones, glass breaking, trucks, a passenger behind the rider.
//
// Cost: a ray a wheel a step and the chassis's colliders in the broad phase; nothing allocated after it is made.
use crate::material;
use crate::world::*;
use rapier3d::control::{DynamicRayCastVehicleController, WheelTuning};
use rapier3d::prelude::*;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Kind {
    /// a small saloon: 4.6 m, 1300 kg, the bonnet's edge 0.76 m up
    Saloon,
    /// a panel van: 5.0 m, 2200 kg, a flat front 1.1 m up
    Van,
    /// a city bicycle: 1.05 m between its wheels, 15 kg, the saddle 0.94 m up
    Bicycle,
    /// a 125 cc commuter motorbike (Accra's okada): 1.28 m between its wheels, 120 kg, the seat 0.8 m up
    Motorbike,
}

impl Kind {
    /// on two wheels (ridden, ride.rs)
    pub fn two_wheels(self) -> bool {
        matches!(self, Kind::Bicycle | Kind::Motorbike)
    }
}

/// one primitive of a chassis (its frame: +z forward, +y up, the origin on the ground under the middle of the
/// wheelbase as it stands), with its own material and the page's tint
struct Piece {
    shape: u8,
    dims: [f32; 4],
    at: Vector,
    rot: Rotation,
    material: u8,
    tint: u8,
    /// a two-wheeler's wheel: it meets the ground only once the vehicle is down (its ray carries it till then)
    wheel: bool,
}

/// paint, bumpers and tyres, as Prim tints (the page's TINTS)
const PAINT: u8 = 4;
const BLACK: u8 = 2;
const BLUE: u8 = 5;
const GREY: u8 = 10;

/// A slab (half width, half thickness) whose top face runs from (z0, y0) to (z1, y1) in the chassis's side view.
fn slab(z0: f32, y0: f32, z1: f32, y1: f32, half_w: f32, half_t: f32, material: u8, tint: u8) -> Piece {
    let (dz, dy) = (z1 - z0, y1 - y0);
    let len = (dz * dz + dy * dy).sqrt();
    // (its own +z along the face, pointing the way z grows; turned about x: +z goes to (0, -sin a, cos a))
    let (fz, fy) = if dz >= 0.0 { (dz, dy) } else { (-dz, -dy) };
    let turn = (-fy).atan2(fz);
    let normal = Vector::new(0.0, turn.cos(), turn.sin());
    let mid = Vector::new(0.0, (y0 + y1) * 0.5, (z0 + z1) * 0.5) - normal * half_t;
    Piece { shape: P_BOX, dims: [half_w, half_t, len * 0.5, 0.0], at: mid, rot: Rotation::from_rotation_x(turn), material, tint, wheel: false }
}

/// A box from (z0, y0) to (z1, y1), half width `half_w`.
fn block(z0: f32, y0: f32, z1: f32, y1: f32, half_w: f32, material: u8, tint: u8) -> Piece {
    Piece {
        shape: P_BOX,
        dims: [half_w, (y1 - y0).abs() * 0.5, (z1 - z0).abs() * 0.5, 0.0],
        at: Vector::new(0.0, (y0 + y1) * 0.5, (z0 + z1) * 0.5),
        rot: Rotation::IDENTITY,
        material,
        tint,
        wheel: false,
    }
}

/// A tube of radius `r` from (z0, y0) to (z1, y1) in the side view, `x` across (a frame's tube, a fork's leg).
fn tube(x: f32, z0: f32, y0: f32, z1: f32, y1: f32, r: f32, material: u8, tint: u8) -> Piece {
    let (dz, dy) = (z1 - z0, y1 - y0);
    let len = (dz * dz + dy * dy).sqrt();
    // (a capsule lies along its own y: turned about x, y goes to (0, cos a, sin a))
    Piece {
        shape: P_CAPSULE,
        dims: [(len * 0.5).max(1e-3), r, 0.0, 0.0],
        at: Vector::new(x, (y0 + y1) * 0.5, (z0 + z1) * 0.5),
        rot: Rotation::from_rotation_x(dz.atan2(dy)),
        material,
        tint,
        wheel: false,
    }
}

/// A tube across, `half` either side of the middle, at (z, y) (a handlebar).
fn across(z: f32, y: f32, half: f32, r: f32, material: u8, tint: u8) -> Piece {
    Piece {
        shape: P_CAPSULE,
        dims: [half, r, 0.0, 0.0],
        at: Vector::new(0.0, y, z),
        rot: Rotation::from_rotation_z(std::f32::consts::FRAC_PI_2),
        material,
        tint,
        wheel: false,
    }
}

/// A two-wheeler's wheel: a disc of `radius`, `half_w` thick either side, its axle at (z, radius).
fn wheel(z: f32, radius: f32, half_w: f32) -> Piece {
    Piece {
        shape: P_CYLINDER,
        dims: [half_w, radius, 0.0, 0.0],
        at: Vector::new(0.0, radius, z),
        rot: Rotation::from_rotation_z(std::f32::consts::FRAC_PI_2),
        material: material::TYRE,
        tint: BLACK,
        wheel: true,
    }
}

/// A bumper: a rounded box from (z0, y0) to (z1, y1).
fn bumper(z0: f32, y0: f32, z1: f32, y1: f32, half_w: f32) -> Piece {
    let mut p = block(z0, y0, z1, y1, half_w, material::PLASTIC, BLACK);
    p.shape = P_ROUNDBOX;
    p.dims[3] = 0.05;
    p
}

/// What a kind of vehicle is: its pieces, mass (kg), centre of mass (its frame), principal inertia (kg m^2; about x, y,
/// z), wheel radius, the wheels' places (half track, half wheelbase; a two-wheeler's half track is 0), its most driving
/// force per kilogram it carries and itself (N/kg), and its springs' frequency loaded (Hz; 0: the cars' SPRING per kg).
struct Build {
    pieces: Vec<Piece>,
    mass: f32,
    com: Vector,
    inertia: Vector,
    radius: f32,
    half_track: f32,
    half_base: f32,
    drive: f32,
    spring_hz: f32,
}

/// Where a two-wheeler's rider sits (its frame): the hip joints' middle over the saddle, the grips (the left's; the
/// right is its mirror), the pedals' axle and the cranks' length (0: footpegs at `feet`, the left's), how far the
/// pelvis tilts forward on the saddle and how much further the trunk leans (rad).
#[derive(Clone, Copy, Debug)]
pub struct Saddle {
    pub hip: Vector,
    pub grip: Vector,
    pub feet: Vector,
    pub crank: f32,
    pub tilt: f32,
    pub lean: f32,
}

/// a bicycle's cranks turn once for this many turns of its back wheel (a city bike's middle gear: about 70 a minute
/// at 18 km/h), faster than that in a higher gear: at most CADENCE (rad/s, 76 a minute)
const GEAR: f32 = 2.0;
const CADENCE: f32 = 8.0;

/// The rider's places on a kind of two-wheeler (None for a car). For a 1.75 m adult: on the bicycle the leg is all but
/// straight with the pedal at the bottom and the trunk leans 34 degrees; on the motorbike the knees come up under the
/// tank's back, the trunk leans 20 degrees.
pub fn saddle(kind: Kind) -> Option<Saddle> {
    match kind {
        Kind::Bicycle => Some(Saddle {
            hip: Vector::new(0.0, 1.02, -0.27),
            grip: Vector::new(0.25, 1.03, 0.30),
            feet: Vector::new(0.11, 0.28, -0.08),
            crank: 0.17,
            tilt: 0.25,
            lean: 0.35,
        }),
        Kind::Motorbike => Some(Saddle {
            hip: Vector::new(0.0, 0.88, -0.17),
            grip: Vector::new(0.32, 1.04, 0.36),
            feet: Vector::new(0.20, 0.32, -0.02),
            crank: 0.0,
            tilt: 0.1,
            lean: 0.25,
        }),
        _ => None,
    }
}

fn build(kind: Kind) -> Build {
    let (steel, glass) = (material::STEEL, material::GLASS);
    match kind {
        // (a small saloon's front: the bumper's face 0.25 to 0.55 m up, the bonnet's edge 0.76 m up 2.2 m ahead of the
        // middle, the bonnet rising to 0.95 m at the windscreen's foot (a wrap-around distance of 1.9 m, as a family
        // car's), the windscreen raked 27 degrees off the flat up to the roof at 1.42 m)
        Kind::Saloon => Build {
            pieces: vec![
                block(-2.15, 0.18, 1.95, 0.72, 0.89, steel, PAINT),
                bumper(1.95, 0.25, 2.3, 0.55, 0.86),
                block(1.95, 0.55, 2.22, 0.76, 0.86, steel, PAINT),
                slab(2.22, 0.76, 1.15, 0.95, 0.86, 0.06, steel, PAINT),
                block(0.23, 0.72, 1.15, 0.95, 0.80, steel, PAINT),
                block(0.23, 0.95, 0.75, 1.14, 0.78, steel, PAINT),
                slab(1.15, 0.95, 0.23, 1.42, 0.78, 0.03, glass, 0),
                block(-1.2, 0.72, 0.23, 1.40, 0.78, steel, PAINT),
                slab(0.23, 1.45, -1.2, 1.45, 0.78, 0.03, steel, PAINT),
                block(-1.5, 1.0, -1.2, 1.18, 0.78, steel, PAINT),
                slab(-1.2, 1.42, -1.75, 1.0, 0.78, 0.03, glass, 0),
                block(-2.25, 0.72, -1.2, 1.0, 0.86, steel, PAINT),
                bumper(-2.3, 0.25, -2.15, 0.55, 0.86),
            ],
            mass: 1300.0,
            com: Vector::new(0.0, 0.55, 0.15),
            inertia: Vector::new(1800.0, 2100.0, 500.0),
            radius: 0.31,
            half_track: 0.77,
            half_base: 1.35,
            drive: 3.0,
            spring_hz: 0.0,
        },
        // (a panel van's front: the bumper 0.3 to 0.62 m up, a short bonnet whose edge is 1.1 m up, a steep windscreen to
        // the roof at 2.2 m)
        Kind::Van => Build {
            pieces: vec![
                block(-2.45, 0.30, 1.6, 2.2, 0.97, steel, PAINT),
                bumper(2.15, 0.30, 2.5, 0.62, 0.95),
                block(1.6, 0.30, 2.4, 1.1, 0.95, steel, PAINT),
                slab(2.4, 1.1, 2.0, 1.2, 0.95, 0.05, steel, PAINT),
                slab(2.0, 1.2, 1.55, 2.05, 0.92, 0.03, glass, 0),
                bumper(-2.55, 0.30, -2.45, 0.62, 0.95),
            ],
            mass: 2200.0,
            com: Vector::new(0.0, 0.85, 0.2),
            inertia: Vector::new(4200.0, 4600.0, 1300.0),
            radius: 0.34,
            half_track: 0.86,
            half_base: 1.6,
            drive: 2.5,
            spring_hz: 0.0,
        },
        // (a city bicycle: 700c wheels 1.05 m apart, the bottom bracket 0.28 m up, the saddle 0.94 m up behind it, the
        // bars 1.03 m up; a frame of tubes, the wheels solid discs)
        Kind::Bicycle => Build {
            pieces: vec![
                wheel(0.52, 0.34, 0.02),
                wheel(-0.52, 0.34, 0.02),
                tube(0.0, -0.08, 0.28, -0.29, 0.86, 0.016, steel, BLUE),
                tube(0.0, -0.27, 0.82, 0.38, 0.86, 0.016, steel, BLUE),
                tube(0.0, -0.08, 0.28, 0.40, 0.68, 0.018, steel, BLUE),
                tube(0.0, -0.08, 0.28, -0.52, 0.34, 0.012, steel, BLUE),
                tube(0.0, -0.28, 0.80, -0.52, 0.34, 0.010, steel, BLUE),
                tube(0.0, 0.40, 0.68, 0.52, 0.34, 0.014, steel, GREY),
                tube(0.0, 0.40, 0.68, 0.33, 1.03, 0.014, steel, GREY),
                across(0.30, 1.03, 0.28, 0.012, steel, GREY),
                block(-0.39, 0.89, -0.15, 0.95, 0.075, material::PLASTIC, BLACK),
            ],
            mass: 15.0,
            com: Vector::new(0.0, 0.52, 0.0),
            inertia: Vector::new(1.6, 1.5, 0.35),
            radius: 0.34,
            half_track: 0.0,
            half_base: 0.52,
            drive: 2.0,
            spring_hz: 4.0,
        },
        // (a 125 cc commuter: 18 inch wheels 1.28 m apart, the engine low between them, the tank's back rising from the
        // seat to its top 0.97 m up (what a rider's hips ride up in a crash), the seat 0.8 m up, the bars 1.04 m up, a
        // headlamp before them)
        Kind::Motorbike => Build {
            pieces: vec![
                wheel(0.64, 0.30, 0.05),
                wheel(-0.64, 0.30, 0.05),
                block(-0.28, 0.24, 0.26, 0.58, 0.14, steel, GREY),
                tube(0.0, 0.52, 0.97, -0.62, 0.70, 0.03, steel, GREY),
                slab(0.04, 0.80, 0.24, 0.97, 0.12, 0.08, steel, PAINT),
                block(0.22, 0.72, 0.44, 0.97, 0.12, steel, PAINT),
                block(-0.66, 0.70, 0.04, 0.80, 0.14, material::PLASTIC, BLACK),
                block(-0.92, 0.66, -0.62, 0.74, 0.11, steel, GREY),
                tube(0.09, 0.50, 1.00, 0.64, 0.30, 0.025, steel, GREY),
                tube(-0.09, 0.50, 1.00, 0.64, 0.30, 0.025, steel, GREY),
                tube(0.0, -0.64, 0.30, -0.05, 0.42, 0.04, steel, GREY),
                block(0.56, 0.84, 0.72, 1.04, 0.11, steel, PAINT),
                across(0.36, 1.04, 0.37, 0.015, steel, GREY),
            ],
            mass: 120.0,
            com: Vector::new(0.0, 0.50, 0.0),
            inertia: Vector::new(20.0, 19.0, 7.0),
            radius: 0.30,
            half_track: 0.0,
            half_base: 0.64,
            drive: 3.0,
            spring_hz: 2.0,
        },
    }
}

/// the suspension: stiffness and damping per kilogram of the vehicle (Rapier's are; about 1.4 Hz, a fifth of critical
/// damping), its length at rest (m), and the tyres' grip (1: dry asphalt)
const SPRING: f32 = 20.0;
const DAMP_IN: f32 = 1.4;
const DAMP_OUT: f32 = 2.2;
const SUSPENSION: f32 = 0.3;
const GRIP: f32 = 0.9;
/// holding its speed: the driving force answers a shortfall over this long (s)
const CRUISE_TIME: f32 = 0.5;
/// braking hard, it slows by this much of g (an emergency stop on a dry road). The controller's tyres would hold twice
/// their grip along their way (Bullet's, which it follows, weighs the impulse along the way at half against the grip):
/// braked up to that, a car stopped from 40 km/h at 1.8 g
const BRAKE_G: f32 = 0.85;
/// a two-wheeler tipped past this (rad) is down, and one whose speed a blow changed by more than WRECK_DV in a step (m/s:
/// a car's bumper, a wall) is wrecked and down at once: running on its rays a struck motorbike was pushed down through
/// the road, its wheels meeting nothing but the car, and the saloon that struck it at 40 km/h rode up over it and rolled
const DOWN_ROLL: f32 = 1.0;
const WRECK_DV: f32 = 3.0;
/// a ridden two-wheeler's rider steers back to the heading it holds at this rate (1/s), turning at most HEAD_TURN (rad/s)
/// and no faster than HEAD_G of sideways pull allows at its speed (a commuter's brisk corner; asked for 1.1 g at
/// 40 km/h, the tyres let go and a motorbike leant for the turn fell inside it), the bars at most HEAD_STEER (rad); it
/// leans for its turn eased over TURN_EASE (s)
const HEAD_RATE: f32 = 2.0;
const HEAD_TURN: f32 = 1.0;
const HEAD_G: f32 = 0.4;
const HEAD_STEER: f32 = 0.35;
const TURN_EASE: f32 = 0.25;
/// held up with its rider aboard: towards the lean its turn wants at this rate (rad/s, critically damped), at most so
/// hard that the sideways push is this much of the weight
const UPRIGHT_RATE: f32 = 8.0;
const UPRIGHT_MOST: f32 = 0.6;
/// a seated adult's own inertia about its centre of mass (kg m^2 for 75 kg; about x, y, z)
const SITTER: Vector = Vector::new(8.0, 6.0, 9.0);
/// its springs' damping against critical, loaded (a two-wheeler's)
const TWO_DAMPING: f32 = 0.5;

pub struct Vehicle {
    pub id: u32,
    pub kind: Kind,
    /// the chassis's item and body, and the wheels' (virtual) items (a two-wheeler's wheels are pieces of its chassis:
    /// NONE)
    pub item: u32,
    pub body: RigidBodyHandle,
    pub wheels: [u32; 4],
    ctl: DynamicRayCastVehicleController,
    /// the speed it holds along its heading (m/s; < 0 not held: it rolls), how hard it brakes (0..1), the front wheels'
    /// turn (rad, + to its left)
    pub cruise: f32,
    pub brake: f32,
    pub steer: f32,
    /// its driver brakes hard this long after it strikes someone (s; < 0 drives on), and when it first struck someone
    /// (the world's time, s; < 0 not yet) and at what speed (m/s)
    pub brake_after: f32,
    pub struck_t: f32,
    pub struck_speed: f32,
    mass: f32,
    drive: f32,
    radius: f32,
    /// each wheel's place on the chassis (where its ray starts) and its roll (rad)
    hard: [Vector; 4],
    roll: [f32; 4],
    /// (a two-wheeler) someone rides it (ride.rs), whether it is down, the weight hung on it by holds besides its own
    /// (kg; a rider simulated on its holds) and the weight aboard it (a rider sitting still, part of the chassis), its
    /// own centre of mass and inertia and those with the rider aboard about its length (kg m^2), its springs' frequency
    /// loaded (Hz), the pedals' turn (rad), its wheels' colliders, and its inertia about its length (at its centre of
    /// mass, kg m^2)
    pub ridden: bool,
    pub down: bool,
    load: f32,
    aboard: f32,
    own_com: Vector,
    own_inertia: Vector,
    roll_aboard: f32,
    com_aboard: f32,
    spring_hz: f32,
    pub crank: f32,
    wheel_cols: [ColliderHandle; 2],
    pub roll_inertia: f32,
    /// (a two-wheeler) its speed before the step
    was: Vector,
    /// (a two-wheeler) the heading its rider steers to hold (rad; NaN: `steer` is the host's), the turn it makes eased
    /// over TURN_EASE (rad/s, + to its left: what it leans for), and its wheelbase (m)
    pub heading: f32,
    pub turn: f32,
    base: f32,
    /// not yet stepped: Rapier works out a body's effective mass in its first step, and before it the wheels' braking
    /// friction divided by zero; a vehicle standing still (0 x infinity) went NaN and Rapier switched it off for good
    fresh: bool,
}

impl Vehicle {
    /// A vehicle of `kind` standing on the ground at (x, z) facing `heading` (rad about +y; 0 faces +z), moving at
    /// `speed` (m/s) the way it faces. None when the world is full.
    pub fn spawn(world: &mut World, id: u32, kind: Kind, x: f32, z: f32, heading: f32, speed: f32) -> Option<Vehicle> {
        let b = build(kind);
        let two = kind.two_wheels();
        let rot = Rotation::from_rotation_y(heading);
        // (a hard point stands the radius, the suspension's length at rest and what the weight presses it by over the
        // ground: g / (4 SPRING) per kilogram; a two-wheeler's, g over its frequency squared)
        let sag = if b.spring_hz > 0.0 { 9.81 / (std::f32::consts::TAU * b.spring_hz).powi(2) } else { 9.81 / (4.0 * SPRING) };
        let hard_y = b.radius + SUSPENSION - sag;
        let rb = RigidBodyBuilder::dynamic()
            .pose(Pose::from_parts(Vector::new(x, 0.0, z), rot))
            .linvel(rot * Vector::Z * speed)
            .additional_mass_properties(MassProperties::new(b.com, b.mass, b.inertia))
            // (a car sweeps everything it may tunnel through; a two-wheeler does not, so a car's sweep stops at it: two
            // sweeping bodies never sweep against each other, and a struck motorbike's thin tubes sank 11 cm into the
            // saloon's body in a step, wedged under it and threw it onto its roof)
            .ccd_enabled(!two)
            .angular_damping(0.2)
            .build();
        let bh = world.w.bodies.insert(rb);
        let prims: Vec<Prim> = b.pieces.iter().map(|p| Prim { shape: p.shape, dims: p.dims, local: Pose::from_parts(p.at, p.rot), tint: p.tint }).collect();
        let Some(item) = world.add_item(bh, K_VEHICLE, material::STEEL, prims.clone()) else {
            world.w.remove_body(bh);
            return None;
        };
        let user = udata(item, O_VEHICLE, id, 0, 0);
        let mut wheel_cols = [ColliderHandle::invalid(); 2];
        let mut nw = 0;
        for (p, pc) in prims.iter().zip(&b.pieces) {
            // (weightless: the mass is the vehicle's own, at its centre of mass; a two-wheeler's wheels meet everything
            // but the ground while it runs)
            let filter = if pc.wheel { G_ALL & !G_STATIC } else { G_ALL };
            let c = finish(collider_for(p), pc.material, user, G_VEHICLE, filter)
                .density(0.0)
                .active_events(ActiveEvents::CONTACT_FORCE_EVENTS)
                .contact_force_event_threshold(2.5 * 75.0 * 9.81);
            let ch = world.w.colliders.insert_with_parent(c.build(), bh, &mut world.w.bodies);
            if pc.wheel && nw < 2 {
                wheel_cols[nw] = ch;
                nw += 1;
            }
        }
        world.items[item as usize].okind = O_VEHICLE;
        world.items[item as usize].owner = id;
        let mut ctl = DynamicRayCastVehicleController::new(bh);
        ctl.index_forward_axis = 2;
        let tuning = WheelTuning {
            suspension_stiffness: SPRING,
            suspension_compression: DAMP_IN,
            suspension_damping: DAMP_OUT,
            max_suspension_travel: 0.25,
            side_friction_stiffness: 1.0,
            friction_slip: GRIP,
            max_suspension_force: b.mass * 9.81 * 3.0,
        };
        let mut hard = [Vector::ZERO; 4];
        let mut wheels = [NONE; 4];
        let n = if two { 2 } else { 4 };
        for k in 0..n {
            // (front left, front right, back left, back right; its left is +x. A two-wheeler's: front, back)
            let side = if k % 2 == 0 { 1.0 } else { -1.0 };
            let along = if (two && k == 0) || (!two && k < 2) { 1.0 } else { -1.0 };
            hard[k] = Vector::new(side * b.half_track, hard_y, along * b.half_base);
            ctl.add_wheel(hard[k], -Vector::Y, -Vector::X, SUSPENSION, b.radius, &tuning);
            if two {
                continue;
            }
            let tyre = Prim {
                shape: P_CYLINDER,
                dims: [0.11, b.radius, 0.0, 0.0],
                local: Pose::from_parts(Vector::ZERO, Rotation::from_rotation_z(std::f32::consts::FRAC_PI_2)),
                tint: BLACK,
            };
            let w = world.add_item(RigidBodyHandle::invalid(), K_VIRTUAL, material::TYRE, vec![tyre]);
            if let Some(w) = w {
                let it = &mut world.items[w as usize];
                it.okind = O_VEHICLE;
                it.owner = id;
                it.part = (k + 1) as u8;
                wheels[k] = w;
            }
        }
        let mut v = Vehicle {
            id,
            kind,
            item,
            body: bh,
            wheels,
            ctl,
            cruise: speed,
            brake: 0.0,
            steer: 0.0,
            brake_after: -1.0,
            struck_t: -1.0,
            struck_speed: 0.0,
            mass: b.mass,
            drive: b.drive,
            radius: b.radius,
            hard,
            roll: [0.0; 4],
            ridden: false,
            down: false,
            load: 0.0,
            aboard: 0.0,
            own_com: b.com,
            own_inertia: b.inertia,
            roll_aboard: 0.0,
            com_aboard: b.com.y,
            spring_hz: b.spring_hz,
            crank: 0.0,
            wheel_cols,
            roll_inertia: b.inertia.z,
            was: rot * Vector::Z * speed,
            heading: if two { heading } else { f32::NAN },
            turn: 0.0,
            base: 2.0 * b.half_base,
            fresh: true,
        };
        v.tune();
        v.place_wheels(world);
        Some(v)
    }

    /// It carries `kg` hung on holds besides itself from now on (a rider simulated: ride.rs); a two-wheeler's springs and
    /// tyres are sized for it.
    pub fn carry(&mut self, kg: f32) {
        self.load = kg.max(0.0);
        self.tune();
    }

    /// `kg` sits aboard it as part of its chassis from now on, its centre of mass at `at` (its frame: a rider sitting
    /// still, ride.rs); 0 takes it off. The chassis weighs and turns as the two together.
    pub fn take_aboard(&mut self, world: &mut World, kg: f32, at: Vector) {
        self.aboard = kg.max(0.0);
        let m = self.mass + self.aboard;
        let com = (self.own_com * self.mass + at * self.aboard) / m;
        let par = |mass: f32, d: Vector| Vector::new(mass * (d.y * d.y + d.z * d.z), mass * (d.x * d.x + d.z * d.z), mass * (d.x * d.x + d.y * d.y));
        let inertia = self.own_inertia + par(self.mass, self.own_com - com) + SITTER * (self.aboard / 75.0) + par(self.aboard, at - com);
        if let Some(b) = world.w.bodies.get_mut(self.body) {
            b.set_additional_mass_properties(MassProperties::new(com, m, inertia), true);
        }
        self.roll_aboard = inertia.z + m * com.y * com.y;
        self.com_aboard = com.y;
        self.tune();
    }

    /// A two-wheeler's springs and dampers for its weight and what it carries, as Rapier takes them (per kilogram of the
    /// chassis alone); a car's stay SPRING and DAMP_IN/OUT per kilogram of itself.
    fn tune(&mut self) {
        if self.spring_hz <= 0.0 {
            return;
        }
        let n = self.ctl.wheels().len().max(1) as f32;
        let w = std::f32::consts::TAU * self.spring_hz;
        let chassis = self.mass + self.aboard;
        let per = (chassis + self.load) / (n * chassis);
        for wh in self.ctl.wheels_mut() {
            wh.suspension_stiffness = w * w * per;
            wh.damping_relaxation = 2.0 * TWO_DAMPING * w * per;
            wh.damping_compression = 2.0 * TWO_DAMPING * w * per * (DAMP_IN / DAMP_OUT);
            wh.max_suspension_force = (chassis + self.load) * 9.81 * 3.0;
            // (the tyres' sideways hold: Rapier works it out for the chassis alone, so the weight hung on holds is added
            // as the springs' is; for the frame alone a 75 kg rider's sway slid a bicycle's tyres out from under it)
            wh.side_friction_stiffness = (chassis + self.load) / chassis;
        }
    }

    /// Before the world's step: the drive (towards the speed it holds), the brakes and the steering, and the wheels'
    /// forces on the chassis.
    pub fn pre_step(&mut self, world: &mut World, dt: f32) {
        if self.struck_t >= 0.0 && self.brake_after >= 0.0 && world.time as f32 >= self.struck_t + self.brake_after {
            self.brake = 1.0;
            self.cruise = -1.0;
        }
        if self.fresh {
            // (its first step: its wheels push from the next)
            self.fresh = false;
            return;
        }
        let two = self.kind.two_wheels();
        if two && !self.ridden {
            // (no one rides it: it rolls on, unheld)
            self.cruise = -1.0;
            self.brake = 0.0;
        }
        let Some(b) = world.w.bodies.get(self.body) else { return };
        let rot = b.position().rotation;
        let fwd = rot * Vector::Z;
        let speed = b.linvel().dot(fwd);
        let turn = b.angvel().y;
        if two {
            self.was = b.linvel();
            let up = rot * Vector::Y;
            if !self.down && up.y < DOWN_ROLL.cos() {
                self.fall_down(world);
            }
            if self.down {
                return;
            }
            if self.aboard > 0.0 {
                self.hold_upright(world, dt);
            }
            if self.ridden && self.heading.is_finite() {
                // (its rider steers for the heading it holds: a turn towards it, the bars as a bicycle's geometry
                // turns it at this speed, the turn's own error fed back; a real rider balances by steering too, which
                // ride.rs's hold stands in for)
                let err = wrap(self.heading - fwd.x.atan2(fwd.z));
                let most = HEAD_TURN.min(HEAD_G * 9.81 / speed.abs().max(0.1));
                let want = (HEAD_RATE * err).clamp(-most, most);
                self.steer = ((1.5 * want - 0.5 * turn) * self.base / speed.abs().max(2.0)).clamp(-HEAD_STEER, HEAD_STEER);
            }
            self.turn += (turn - self.turn) * (dt / TURN_EASE).min(1.0);
            // (pedalled while it is driven, not braked or rolling, its rider sitting still: simulated on its holds, a rider
            // pedalling twisted a bicycle off its line with each stroke)
            if self.aboard > 0.0 && self.cruise >= 0.0 && self.brake <= 0.0 {
                // (the pedals go round with the back wheel: a bicycle's, through its gear)
                let rate = (speed / (self.radius * GEAR)).clamp(-CADENCE, CADENCE);
                self.crank = (self.crank + rate * dt).rem_euclid(std::f32::consts::TAU);
            }
        }
        let laden = self.mass + self.aboard + self.load;
        let force = if self.cruise >= 0.0 && self.brake <= 0.0 {
            (laden * (self.cruise - speed) / CRUISE_TIME).clamp(-self.drive * laden, self.drive * laden)
        } else {
            0.0
        };
        // (the brakes: each wheel's share of BRAKE_G)
        let n = self.ctl.wheels().len();
        let brake = self.brake.clamp(0.0, 1.0) * BRAKE_G * laden * 9.81 * dt / n as f32;
        for (k, w) in self.ctl.wheels_mut().iter_mut().enumerate() {
            // (a car's front wheels drive, a two-wheeler's back one; all brake, the front ones steer)
            let (driven, front) = if two { (k == 1, k == 0) } else { (k < 2, k < 2) };
            w.engine_force = if driven { if two { force } else { force * 0.5 } } else { 0.0 };
            w.brake = brake;
            w.steering = if front { self.steer } else { 0.0 };
        }
        let filter = QueryFilter::only_fixed().exclude_rigid_body(self.body);
        let w = &mut world.w;
        let q = w.broad_phase.as_query_pipeline_mut(w.narrow_phase.query_dispatcher(), &mut w.bodies, &mut w.colliders, filter);
        self.ctl.update_vehicle(dt, q);
    }

    /// A two-wheeler with its rider aboard held towards the lean its turn wants (gravity and the turn's centripetal pull
    /// together; the turn it makes, eased): a critically damped spring about its length, sized by its inertia about the
    /// ground under it, capped.
    fn hold_upright(&self, world: &mut World, dt: f32) {
        let Some(b) = world.w.bodies.get_mut(self.body) else { return };
        let rot = b.position().rotation;
        let (fwd, up) = (rot * Vector::Z, rot * Vector::Y);
        let left = Vector::Y.cross(fwd).normalize_or(Vector::X);
        let want = (Vector::Y * 9.81 + left * (b.linvel().dot(fwd) * self.turn)).normalize_or(Vector::Y);
        let err = up.cross(want).dot(fwd);
        let spin = b.angvel().dot(fwd);
        let k = UPRIGHT_RATE;
        let m = self.mass + self.aboard;
        let most = UPRIGHT_MOST * 9.81 * m * self.com_aboard.max(0.3);
        let t = (self.roll_aboard * (k * k * err - 2.0 * k * spin)).clamp(-most, most);
        b.apply_torque_impulse(fwd * (t * dt), true);
    }

    /// A two-wheeler tipped over: its rays are done with, its wheels meet the ground.
    fn fall_down(&mut self, world: &mut World) {
        self.down = true;
        for &c in &self.wheel_cols {
            if let Some(co) = world.w.colliders.get_mut(c) {
                co.set_collision_groups(groups(G_VEHICLE, G_ALL));
            }
        }
        for w in self.ctl.wheels_mut() {
            w.engine_force = 0.0;
            w.brake = 0.0;
        }
    }

    /// After the world's step: the wheels drawn where the rays put them on the chassis as it now stands, rolled by how
    /// far it went.
    pub fn post_step(&mut self, world: &mut World, dt: f32) {
        let Some(b) = world.w.bodies.get(self.body) else { return };
        if self.kind.two_wheels() && !self.down && (b.linvel() - self.was).length() > WRECK_DV {
            self.fall_down(world);
        }
        let Some(b) = world.w.bodies.get(self.body) else { return };
        let pose = *b.position();
        let fwd = pose.rotation * Vector::Z;
        let speed = b.linvel().dot(fwd);
        for k in 0..4 {
            self.roll[k] = (self.roll[k] + speed * dt / self.radius).rem_euclid(std::f32::consts::TAU);
        }
        self.place_wheels_at(world, pose);
    }

    fn place_wheels(&mut self, world: &mut World) {
        let Some(b) = world.w.bodies.get(self.body) else { return };
        let pose = *b.position();
        self.place_wheels_at(world, pose);
    }

    fn place_wheels_at(&self, world: &mut World, pose: Pose) {
        let wheels = self.ctl.wheels();
        for k in 0..4 {
            let Some(w) = wheels.get(k) else { continue };
            if self.wheels[k] == NONE {
                continue;
            }
            let len = if w.raycast_info().is_in_contact { w.raycast_info().suspension_length } else { SUSPENSION };
            let at = self.hard[k] - Vector::Y * len;
            let turn = Rotation::from_rotation_y(w.steering) * Rotation::from_rotation_x(self.roll[k]);
            if let Some(it) = world.items.get_mut(self.wheels[k] as usize) {
                it.pose = pose * Pose::from_parts(at, turn);
            }
        }
    }

    /// It struck someone (sim.rs, from the step's impacts): the first time, when and how fast.
    pub fn strike(&mut self, world: &World) {
        if self.struck_t < 0.0 {
            self.struck_t = world.time as f32;
            self.struck_speed = self.speed(world).abs();
        }
    }

    /// its speed along its heading (m/s)
    pub fn speed(&self, world: &World) -> f32 {
        world.w.bodies.get(self.body).map_or(0.0, |b| b.linvel().dot(b.position().rotation * Vector::Z))
    }

    /// Takes it away (the chassis with its colliders, the wheels).
    pub fn remove(&self, world: &mut World) {
        world.remove_item(self.item);
        for &w in &self.wheels {
            if w != NONE {
                world.remove_item(w);
            }
        }
    }
}

/// the shortest turn from 0 to `a` (rad)
#[inline]
fn wrap(a: f32) -> f32 {
    (a + std::f32::consts::PI).rem_euclid(std::f32::consts::TAU) - std::f32::consts::PI
}
