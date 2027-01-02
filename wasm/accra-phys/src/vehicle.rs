// Vehicles: a chassis rigid body held up by wheels cast against the world each step. Each wheel is a ray from its
// suspension's mount straight down the chassis; where it meets the ground a spring and damper push the chassis up and
// the tyre pushes it along and across, by its slip:
//   - along: the engine's torque through an automatic gearbox to the driven wheels, the brakes, rolling resistance;
//   - across: a slip-angle curve (Pacejka's form, B 8, C 1.6, E 0.6), blended at walking pace into a force that
//     simply cancels sideways sliding (the curve is unstable near standstill);
//   - both together inside the friction circle of the wheel's load, so a car pushed past its grip slides;
//   - the handbrake locks the rear wheels and takes most of their side grip: a slide on demand.
// Anti-roll bars share the load across each axle; air drag grows with the square of the speed. A motorbike has the
// same two wheels in a line and a lean controller that banks it into the turn the steering asks for (a real bike's
// balance is a rider's work; here it is a PD torque about its long axis), which lets go once it has fallen. A bicycle
// (ROLE_BIKE, tools/npc/bikes.py) is a motorbike pedalled: no engine and no gears, the rider's power at the rear wheel
// (bike.power; Shift half again), as hard a push as legs give at walking pace (bike.push), and S its brakes alone; its
// cranks turn with the rear wheel while it is pedalled and stand still while it coasts (`crank`, drawn and ridden by).
//
// The model is the street-life one (src/npc/assets.ts): it faces +X, its right is +Z, its ground point is its origin.
// Sizes and wheels come from vehicles.json; mass, engine and gearing from its role (ROLES).
//
// Cost: per vehicle per step four ray casts and some arithmetic (no allocation); a few vehicles are simulated like
// this (the player's and those it has touched), the rest of the traffic stays on the street-life worker's rails.
use crate::tune::{get, on, T};
use crate::world::{groups, Phys, DT, G_ALL, G_BUILDING, G_DEBRIS, G_GROUND, G_PROP, G_VEHICLE};
use rapier3d::prelude::*;

/// what drives the vehicle this step
#[derive(Clone, Copy, Default)]
pub struct Drive {
    pub throttle: f32,
    pub brake: f32,
    pub steer: f32,
    pub handbrake: f32,
}

/// a role's numbers: mass (kg), engine peak torque (N m), redline (rpm), share of drive on the front axle, drag area
/// (Cd x A, m2), the steering's lock at walking pace (rad), gears and final drive
struct Role {
    mass: f32,
    torque: f32,
    redline: f32,
    front: f32,
    cda: f32,
    lock: f32,
    gears: &'static [f32],
    fin: f32,
}

const CAR_GEARS: &[f32] = &[3.6, 2.2, 1.5, 1.12, 0.9, 0.74];
const HEAVY_GEARS: &[f32] = &[6.2, 3.9, 2.6, 1.75, 1.3, 1.0];
const QUAD_GEARS: &[f32] = &[2.6, 1.75, 1.25, 1.0];
const MOTO_GEARS: &[f32] = &[2.9, 2.0, 1.55, 1.28, 1.08];

/// sedan, hatch, 4x4, pickup, trotro, truck, bus, okada (src/npc/layout.ts MODELS). (Kobina, 25 Oct 2026: "Acceleration
/// increases too fast and deceleration also same": the sedan had a 2.5-litre's torque, 0-50 km/h in 3.9 s, 0-100 in 8.8
/// and 200 km/h; now a Corolla or an Accent's, 0-50 in 4.2 s, 0-100 in 11.3, 170 km/h, and the hatch, 4x4, pickup and
/// trotro as the city's own are (examples/pace.rs). The okada was geared so tall that first gear went to 100 km/h and it
/// topped 158: now a small bike's torque through a 125's overall gearing, 0-50 in 5.3 s, 101 km/h at the top)
/// (and the bicycle: a 15 kg bike and its 75 kg rider, sitting up: CdA 0.5)
/// (and the quad bike, 22 Dec 2026: a 250 kg utility quad and its 80 kg rider, a 500's torque through its belt drive, all
/// four wheels driven)
const ROLES: [Role; 10] = [
    Role { mass: 1300.0, torque: 165.0, redline: 6500.0, front: 1.0, cda: 0.65, lock: 0.62, gears: CAR_GEARS, fin: 3.9 },
    Role { mass: 1100.0, torque: 130.0, redline: 6500.0, front: 1.0, cda: 0.62, lock: 0.65, gears: CAR_GEARS, fin: 4.0 },
    Role { mass: 1900.0, torque: 250.0, redline: 6000.0, front: 0.45, cda: 0.95, lock: 0.58, gears: CAR_GEARS, fin: 3.9 },
    Role { mass: 1850.0, torque: 300.0, redline: 5000.0, front: 0.0, cda: 1.0, lock: 0.58, gears: CAR_GEARS, fin: 3.7 },
    Role { mass: 2400.0, torque: 260.0, redline: 4800.0, front: 0.0, cda: 1.2, lock: 0.6, gears: CAR_GEARS, fin: 4.3 },
    Role { mass: 8000.0, torque: 1100.0, redline: 3000.0, front: 0.0, cda: 4.0, lock: 0.55, gears: HEAVY_GEARS, fin: 4.6 },
    Role { mass: 11000.0, torque: 1300.0, redline: 2800.0, front: 0.0, cda: 6.5, lock: 0.6, gears: HEAVY_GEARS, fin: 4.9 },
    Role { mass: 260.0, torque: 15.0, redline: 9500.0, front: 0.0, cda: 0.55, lock: 0.55, gears: MOTO_GEARS, fin: 9.0 },
    Role { mass: 90.0, torque: 0.0, redline: 1.0, front: 0.0, cda: 0.5, lock: 0.7, gears: &[1.0], fin: 1.0 },
    Role { mass: 330.0, torque: 26.0, redline: 7500.0, front: 0.4, cda: 0.8, lock: 0.6, gears: QUAD_GEARS, fin: 10.5 },
];

// How fast the pedals follow what is asked (a key is all or nothing at once, a foot takes a moment to press a pedal
// down and less to lift it, so a tap of W or S is a touch), the brakes at full pedal (0.95 g; it was 1.1 g, then 0.8:
// Kobina, 25 Oct 2026, "pressing the reverse button also decelerates slower than it should"), the engine's and the
// gearbox's drag off the throttle in gear ("continued acceleration when I leave the accelerator button": it slowed at
// 0.5 m/s2 from 50 km/h, a car in neutral's coast; now 1.2 to 1.4 m/s2 with the tyres and the air, fading out below
// walking pace), the tyres' grip, the springs, the drift: tunables (tune.rs, the Playground window), their defaults
// what the game plays with.
pub const ROLE_MOTO: u32 = 7;
pub const ROLE_BIKE: u32 = 8;
/// a motorbike or a bicycle: two wheels in a line, held up by the lean
pub fn two_wheeled(role: u32) -> bool {
    role == ROLE_MOTO || role == ROLE_BIKE
}
/// a quad bike (tools/npc/quad.py): four wheels as a car's, sat astride as a bike is
pub const ROLE_QUAD: u32 = 9;
/// what floats (boat.rs): no wheels, her hull holds her up
pub const ROLE_BOAT: u32 = 10;
/// ridden sat astride, nobody at a wheel in a cabin: got on at its side, no doors, no driver's seat
pub fn astride(role: u32) -> bool {
    two_wheeled(role) || role == ROLE_QUAD
}
/// a quad's low, soft, knobbed tyres: their grip of a car's on the road and on sand or earth, what sand takes from them
/// as they roll (of the load) and what it takes of their side grip's bite (a quad pushes and slides wide on sand);
/// its springs of a car's rate; how far its rider hangs their weight into a turn (m, of a rider's 80 kg)
const QUAD_ROAD: f32 = 0.74;
const QUAD_SAND: f32 = 0.6;
const SAND_ROLL: f32 = 0.055;
const SAND_BITE: f32 = 0.55;
const QUAD_SUSP: f32 = 1.5;
const QUAD_HANG: f32 = 0.22;
/// a model's cabin as vehicles.json gives it (cabin.box): the glass's foot ahead and behind (m along the model), its
/// top ahead and behind, the waist's height and the roof's, half the cabin's width
pub const CABIN: usize = 7;
/// a bicycle's brakes, of a car's (veh.brakeG): about 0.55 g, short of tipping it over its front wheel
const BIKE_BRAKE: f32 = 0.58;
/// the speed veh.stopTime is a stop's length from (m/s: 100 km/h), and the shortest a stop is planned (s)
const STOP_REF: f32 = 100.0 / 3.6;
const STOP_MIN: f32 = 0.5;
/// a motorbike's and a bicycle's brakes at full pedal (g), as they were tuned before the cars' grew (veh.brakeG)
const TWO_WHEEL_BRAKE_G: f32 = 0.95;
/// a bicycle stopped under its rider leans onto their left foot (rad)
const STAND_TILT: f32 = 0.14;
/// how much faster than its bars take it a motorbike may turn about up (rad/s): the lean's own wobble, not a slide
const YAW_BAND: f32 = 0.1;

const IDLE: f32 = 900.0;
const SHIFT_TIME: f32 = 0.25;
/// the springs' mounts above the wheels' tops (m)
const MOUNT_UP: f32 = 0.12;

#[derive(Clone, Copy, Default)]
pub struct Wheel {
    /// the suspension's mount in the chassis (m): ahead, up, right
    pub mount: Vector,
    pub(crate) radius: f32,
    steers: bool,
    pub(crate) front: bool,
    /// the spring's compression last step (m) and now, the load on the tyre (N)
    comp_prev: f32,
    pub comp: f32,
    pub(crate) load: f32,
    /// the contact this step: point, normal, the tyre's forward and right along the ground
    pub(crate) hit: bool,
    pub point: Vector,
    normal: Vector,
    fwd: Vector,
    right: Vector,
    /// how far the wheel has turned (rad), for drawing
    pub spin: f32,
    /// the wheel's centre below its mount (m), for drawing
    pub drop: f32,
    /// how hard the tyre slides on what it stands on (0 .. 1: marks, smoke and its screech start past a fifth), and the
    /// collider it stands on
    pub skid: f32,
    pub ground: Option<ColliderHandle>,
}

pub struct Vehicle {
    pub body: RigidBodyHandle,
    pub model: u32,
    pub role: u32,
    pub wheels: [Wheel; 4],
    pub n: usize,
    /// the steering's angle now (rad, right +), the gear (-1 reverse, 1 ..), engine speed (rpm)
    pub steer: f32,
    pub gear: i32,
    pub rpm: f32,
    shift: f32,
    /// the gear change under way's length (s)
    shift_len: f32,
    /// forward speed (m/s, signed), for the HUD and the gearbox
    pub speed: f32,
    pub drive: Drive,
    /// a motorbike that has gone over: its lean controller lets go until it is reset
    pub fallen: bool,
    /// a motorbike taken from the street with its rider still on it (the model's own rider: lib.rs draws it), and
    /// whether anyone rides it this step (that rider, or the player): nobody on it, nothing balances it once it moves
    /// or leans (it stands on its stand while it is still and upright)
    pub rider: bool,
    pub ridden: bool,
    pub lean: f32,
    pub brake_lights: bool,
    /// head and tail lamps on
    pub lights: bool,
    /// its velocity and turn before this step, for how sharply a hit changed it (and to put back what a hit on
    /// something that gave way should not have taken: lib.rs knock_loose)
    pub vel_before: Vector,
    pub ang_before: Vector,
    /// its dents (damage.rs), and whether they changed since it was last worked out
    pub dents: Vec<crate::damage::Dent>,
    pub dented: bool,
    /// nobody at the wheel: its brakes hold it whichever way it rolls, and never put it into reverse as S does
    pub driverless: bool,
    /// how far into a drift it is (0 .. 1): S held with the wheel turned at speed
    pub drift: f32,
    /// where the throttle, brake and handbrake are (0 .. 1), following `drive` at the pedals' rates
    pedals: [f32; 3],
    /// how long the brakes have been on (s), and the stop's length, worked out as they went on (veh.stopTime by the speed)
    stop_t: f32,
    stop_len: f32,
    /// its inertia about up (kg m2)
    i_yaw: f32,
    /// nobody at the wheel, a test's autopilot holds it at a speed on a heading until it hits something (lib.rs pg_launch)
    pub auto: Option<Auto>,
    /// nobody at the wheel and the brakes off: it rolls on (a test's car after its hit, when asked)
    pub free: bool,
    /// how far its driver's door is open (0 shut .. 1 its full angle): someone getting in or out (board.rs)
    pub door: f32,
    /// its bonnet, its boot and its outside mirrors (lids.rs)
    pub lids: crate::lids::Lid,
    /// its condition (health.rs)
    pub health: crate::health::Health,
    /// its engine running: driven, or left running by the driver it was taken from (getting in starts nothing then)
    pub running: bool,
    /// the street's driver still at its wheel (a car taken from the traffic, not a parked one): drawn there, and out of
    /// it when the player takes it (board.rs jacks)
    pub driver: bool,
    /// held still where it stands, far from the focus, its body out of the world (traffic.rs park_far)
    pub frozen: bool,
    /// a bicycle's cranks: how far they have turned (rad, forwards; 0 .. 2 pi), the rear wheel's turns a crank turn
    /// (its model's: lib.rs set_bikes), and Shift held (pedalled harder)
    pub crank: f32,
    pub ratio: f32,
    pub sprint: bool,
    /// a quad on soft ground (sand, earth, grass: surface.rs, asked by lib.rs each step), eased 0 .. 1
    pub soft: bool,
    sand: f32,
    /// a craft's hull, engine and paddle (ROLE_BOAT)
    pub boat: Option<Box<crate::boat::Boat>>,
}

/// a test's autopilot: the speed it holds (m/s), the way it holds (unit, along the ground), and after its first hard
/// contact whether it brakes or rolls on
#[derive(Clone, Copy)]
pub struct Auto {
    pub speed: f32,
    pub way: Vector,
    pub brake_after: bool,
}

impl Vehicle {
    /// the most its engine turns (rpm)
    pub fn redline(&self) -> f32 { ROLES[(self.role as usize).min(ROLES.len() - 1)].redline }

    /// A vehicle of `role` (0 .. 7) and the model's size and wheels, its ground point at `at` facing `yaw` (radians
    /// about up, 0 = +X: east). `cabin`: the model's cabin (vehicles.json cabin.box, CABIN numbers), for its shape.
    #[allow(clippy::too_many_arguments)]
    pub fn new(ph: &mut Phys, model: u32, role: u32, len: f32, wid: f32, hgt: f32, axle_f: f32, axle_r: f32, radius: f32,
        half_track: f32, at: Vector, yaw: f32, cabin: Option<&[f32]>) -> Vehicle {
        let r = &ROLES[(role as usize).min(ROLES.len() - 1)];
        let moto = two_wheeled(role);
        let bike = role == ROLE_BIKE;
        let mass = r.mass * get(T::Mass);
        let n = if moto { 2 } else { 4 };
        // (mounts a little above the wheels' tops; the springs: springs())
        let up = MOUNT_UP;
        let mut wheels = [Wheel::default(); 4];
        // front left, front right, rear left, rear right (left is -Z)
        let place = [(axle_f, -half_track, true), (axle_f, half_track, true), (axle_r, -half_track, false), (axle_r, half_track, false)];
        for i in 0..n {
            let (x, z, front) = if moto { (if i == 0 { axle_f } else { axle_r }, 0.0, i == 0) } else { place[i] };
            wheels[i] = Wheel { mount: Vector::new(x, radius + up, z), radius, steers: front, front, drop: up, ..Wheel::default() };
        }
        // the chassis: a rounded box from just above the wheels' bottom to the roof; the centre of mass low, as an engine,
        // gearbox and floor put it
        let clear = if bike { radius * 0.8 } else if moto { 0.32 } else { radius * 0.85 };
        let (hx, hz) = ((len * 0.5 - 0.05).max(0.3), (wid * 0.5 - 0.08).max(0.15));
        // (a bicycle's: its rider's weight, most of the whole, high over the saddle)
        let com_y = if bike { hgt * 0.95 } else if moto { 0.62 } else if role == ROLE_QUAD { 0.42 } else if role >= 5 { hgt * 0.36 } else { radius + 0.24 };
        let inertia = Vector::new(
            mass / 12.0 * (hgt * hgt + wid * wid),
            mass / 12.0 * (len * len + wid * wid),
            mass / 12.0 * (len * len + hgt * hgt),
        );
        let body = RigidBodyBuilder::dynamic()
            .pose(Pose::from_parts(at, Rotation::from_rotation_y(yaw)))
            .ccd_enabled(true)
            .can_sleep(false)
            .build();
        let h = ph.w.bodies.insert(body);
        let part = |b: ColliderBuilder| b.friction(0.4).restitution(0.1).collision_groups(groups(G_VEHICLE, G_ALL))
            .active_events(ActiveEvents::CONTACT_FORCE_EVENTS).contact_force_event_threshold(mass * 9.81 * 1.5);
        // (a car's body up to its waist the whole length, its cabin a hull of the glass's slopes above that: someone it
        // runs into rides up the bonnet onto the windscreen, as a person struck by a car does, where a box the car's
        // whole height met them as a wall and pushed them over stiff. A van, a truck, a bus and the okada stay boxes,
        // as flat-fronted as they are)
        let waist = cabin.filter(|c| c.len() >= CABIN && role <= 3 && c[4] > clear + 0.3 && c[5] > c[4] + 0.2 && c[0] > c[1] && c[2] > c[3]);
        let top = waist.map(|c| c[4]).unwrap_or(hgt);
        let (hy, cy) = (((top - clear) * 0.5 - 0.05).max(0.2), clear + (top - clear) * 0.5);
        // (a car's body: its nose at a little over half the waist's height, the bonnet rising to the windscreen's foot,
        // the boot falling from the rear window's to the tail; a box for the rest)
        let body = waist.and_then(|c| {
            let (x0, x1, y0, y1) = (-hx, hx, clear, top);
            let nose = clear + (top - clear) * 0.55;
            let tail = clear + (top - clear) * 0.8;
            let mut pts = [Vector::ZERO; 16];
            for (i, &(x, y)) in [(x1, y0), (x1, nose), ((x1 - 0.25).max(c[0]), nose + (top - nose) * 0.45), (c[0], y1), (c[1], y1),
                ((x0 + 0.2).min(c[1]), tail + (top - tail) * 0.5), (x0, tail), (x0, y0)].iter().enumerate() {
                pts[i * 2] = Vector::new(x, y, -hz);
                pts[i * 2 + 1] = Vector::new(x, y, hz);
            }
            ColliderBuilder::round_convex_hull(&pts, 0.03)
        });
        // (the mass's properties about the collider's own origin: the hull's is the body's, the box's its middle)
        let oy = if body.is_some() { 0.0 } else { cy };
        let col = match body {
            Some(b) => part(b),
            None => part(ColliderBuilder::round_cuboid(hx, hy, hz, 0.05)).translation(Vector::new(0.0, cy, 0.0)),
        };
        let col = col.mass_properties(MassProperties::new(Vector::new(0.0, com_y - oy, 0.0), mass, inertia)).build();
        ph.w.colliders.insert_with_parent(col, h, &mut ph.w.bodies);
        if let Some(c) = waist {
            let w = c[6].min(hz);
            let (y0, y1) = (c[4] - 0.06, c[5]);
            let pts = [
                Vector::new(c[0], y0, -w), Vector::new(c[0], y0, w), Vector::new(c[1], y0, -w), Vector::new(c[1], y0, w),
                Vector::new(c[2], y1, -w * 0.9), Vector::new(c[2], y1, w * 0.9), Vector::new(c[3], y1, -w * 0.9), Vector::new(c[3], y1, w * 0.9),
            ];
            if let Some(b) = ColliderBuilder::convex_hull(&pts) {
                ph.w.colliders.insert_with_parent(part(b).density(0.0).build(), h, &mut ph.w.bodies);
            }
        }
        Vehicle::with(h, model, role, wheels, n, inertia.y)
    }

    /// everything of a vehicle at rest round its body
    fn with(h: RigidBodyHandle, model: u32, role: u32, wheels: [Wheel; 4], n: usize, i_yaw: f32) -> Vehicle {
        Vehicle {
            body: h,
            model,
            role,
            wheels,
            n,
            steer: 0.0,
            gear: 1,
            rpm: IDLE,
            shift: 0.0,
            shift_len: SHIFT_TIME,
            speed: 0.0,
            drive: Drive::default(),
            fallen: false,
            rider: false,
            ridden: false,
            lean: 0.0,
            brake_lights: false,
            lights: false,
            vel_before: Vector::ZERO,
            ang_before: Vector::ZERO,
            dents: Vec::with_capacity(crate::damage::MAX_DENTS),
            dented: false,
            driverless: false,
            drift: 0.0,
            pedals: [0.0; 3],
            stop_t: 0.0,
            stop_len: 0.0,
            i_yaw,
            auto: None,
            free: false,
            door: 0.0,
            lids: Default::default(),
            health: Default::default(),
            running: false,
            driver: false,
            frozen: false,
            crank: 0.0,
            ratio: 2.5,
            sprint: false,
            soft: false,
            sand: 0.0,
            boat: None,
        }
    }

    /// A craft of `kind` (accra_sea::craft_table) as model `model`, her floor line's middle at `at`, facing `yaw` (as `new`)
    pub fn afloat(ph: &mut Phys, model: u32, kind: u32, at: Vector, yaw: f32) -> Option<Vehicle> {
        let b = crate::boat::Boat::new(kind)?;
        let h = b.body(ph, at, yaw);
        let mut v = Vehicle::with(h, model, ROLE_BOAT, [Wheel::default(); 4], 0, 0.0);
        v.boat = Some(Box::new(b));
        Some(v)
    }

    /// A craft's step: her hull against the water there, driven as a car is asked to be (W ahead, S astern, A and D the helm; a paddle: boat.rs stroke)
    pub fn sail(&mut self, ph: &mut Phys, water: &crate::water::Water) {
        let Some(b) = ph.w.bodies.get(self.body) else { return };
        (self.vel_before, self.ang_before) = (b.linvel(), b.angvel());
        let pose = *b.position();
        let Some(boat) = self.boat.as_mut() else { return };
        boat.look(&pose, ph, &|x, z| water.wets(x, z), &|x, z| water.at(ph, x, z));
        let d = self.drive;
        boat.hard = self.sprint;
        // (left at the wheel's last word while whoever steers walks about her: craft_ride.rs)
        let (ahead, somebody) = if self.driverless { (boat.lash, boat.lash > 0.0) } else { (d.throttle, true) };
        // (out of fuel, her engine gives nothing; a paddle asks for none)
        let ahead = if boat.k.drive.is_some() && self.health.power <= 0.0 { 0.0 } else { ahead };
        boat.driven(ahead, if self.driverless { 0.0 } else { d.brake }, if self.driverless { 0.0 } else { d.steer }, d.handbrake * !self.driverless as u32 as f32, somebody);
        let s = boat.k.seats[0].at;
        boat.step(ph, self.body, 9.81, Vector::new(s[0], s[1], s[2]));
        boat.lines(ph, self.body);
        let q = pose.rotation;
        self.speed = self.vel_before.dot(q * Vector::X);
        self.steer = boat.turned();
        self.lean = -(q * Vector::Z).y.clamp(-1.0, 1.0).asin();
        self.gear = if boat.engine < -0.02 { -1 } else { 1 };
        // (an engine idles, and turns as it is asked to; a screw out of the water races)
        self.rpm = if self.running && boat.k.drive.is_some() { let e = boat.engine.abs(); 900.0 + 5200.0 * e * if boat.screw_wet { 0.75 + 0.25 * (boat.through / boat.k.drive.map_or(1.0, |d| d.top)).clamp(0.0, 1.0) } else { 1.2 } } else { 0.0 };
        self.health.gas = boat.engine.abs();
        self.fallen = boat.over > 0.6;
    }

    /// what the autopilot asks for this step: the throttle or the brakes towards its speed, the wheel towards its way
    pub fn autopilot(&self, ph: &Phys) -> Drive {
        let Some(a) = self.auto else { return Drive::default() };
        let Some(b) = ph.w.bodies.get(self.body) else { return Drive::default() };
        let f = b.rotation() * Vector::X;
        let f = Vector::new(f.x, 0.0, f.z).normalize_or(a.way);
        let speed = b.linvel().dot(f);
        let err = f.cross(a.way).y.atan2(f.dot(a.way));
        Drive {
            throttle: ((a.speed - speed) * 0.6).clamp(0.0, 1.0),
            brake: ((speed - a.speed) * 0.4).clamp(0.0, 1.0),
            // (right is +: a way to the left of where it faces, err > 0, turns it left; a turn to the left, angvel.y > 0,
            // eased by a little right)
            steer: (-err * 3.0 + b.angvel().y * 0.4).clamp(-1.0, 1.0),
            handbrake: 0.0,
        }
    }

    pub fn step(&mut self, ph: &mut Phys) {
        let role = &ROLES[(self.role as usize).min(ROLES.len() - 1)];
        let moto = two_wheeled(self.role);
        let bike = self.role == ROLE_BIKE;
        let quad = self.role == ROLE_QUAD;
        let Some(b) = ph.w.bodies.get(self.body) else { return };
        self.vel_before = b.linvel();
        self.ang_before = b.angvel();
        let pose = *b.position();
        let q = pose.rotation;
        let up = q * Vector::Y;
        let fwd_body = q * Vector::X;
        let right_body = q * Vector::Z;
        let v_body = b.linvel();
        let mass = b.mass();
        let speed = v_body.dot(fwd_body);
        self.speed = speed;
        let d = self.drive;
        let g = get(T::Gravity);
        // (a quad's tyres: on the road and on sand, eased from one to the other over a fifth of a second)
        if quad {
            self.sand += (self.soft as u32 as f32 - self.sand).clamp(-DT * 5.0, DT * 5.0);
        }
        let mu = get(T::Grip) * if quad { QUAD_ROAD + (QUAD_SAND - QUAD_ROAD) * self.sand } else { 1.0 };
        // (the brakes' most: a car's veh.brakeG; a motorbike's and a bicycle's the 0.95 g they were tuned at, short of
        // going over the bars, whatever the cars' is)
        let brake_g = if moto { TWO_WHEEL_BRAKE_G } else { get(T::BrakeG) };
        // (a car's tyres hold more along the road than across it under the brakes: veh.brakeGrip)
        let brake_grip = if moto { 1.0 } else { get(T::BrakeGrip) };
        // the suspension: the springs at SuspHz with the vehicle's mass shared among its wheels (a quarter more on the
        // bike), damped at SuspDamp of critical; each sits at its static compression with the wheel centre at the
        // model's own height (the ground point at y = 0 on level ground)
        let corner = mass / self.n as f32;
        let wn = 2.0 * std::f32::consts::PI * get(T::SuspHz) * if moto { 1.25 } else if quad { QUAD_SUSP } else { 1.0 };
        let k = corner * wn * wn;
        let c = 2.0 * get(T::SuspDamp) * (k * corner).sqrt();
        let ar = k * get(T::AntiRoll);
        let l_nat = MOUNT_UP + g / (wn * wn);

        // ---- steering: the lock narrows with speed, and the wheel turns at a rate
        let lock = role.lock * get(T::SteerLock) / (1.0 + speed.abs() * if moto || quad { 0.14 } else { 0.06 });
        // (a wheel bent, flat or gone pulls it to its side: health.rs)
        let target = d.steer.clamp(-1.0, 1.0) * lock + self.health.pull;
        let rate = get(T::SteerRate) * if target.abs() < self.steer.abs() { 1.6 } else { 1.0 };
        self.steer += (target - self.steer).clamp(-rate * DT, rate * DT);

        // ---- the gearbox, and braking into reverse as GTA does: S brakes, then reverses once stopped
        // (the pedals follow the keys at their rates, on the fixed step; nobody at the wheel, they are where asked)
        let asked = [d.throttle.clamp(0.0, 1.0), d.brake.clamp(0.0, 1.0), d.handbrake.clamp(0.0, 1.0)];
        if self.driverless {
            self.pedals = asked;
        } else {
            let rates = [(get(T::ThrottleOn), get(T::ThrottleOff)), (get(T::BrakeOn), get(T::BrakeOff)), (get(T::BrakeOn), get(T::BrakeOff))];
            for k in 0..3 {
                let (on, off) = rates[k];
                self.pedals[k] += (asked[k] - self.pedals[k]).clamp(-off * DT, on * DT);
            }
        }
        let (mut throttle, mut brake) = (self.pedals[0], self.pedals[1]);
        // (into reverse once all but stopped: at 0.8 m/s the reverse's push ended a stop in veh.stopTime early)
        // (an engine that has stopped drives neither way: S is its brakes, health.rs)
        let power = if bike { 1.0 } else { self.health.power };
        if self.gear > 0 && brake > 0.1 && throttle < 0.1 && speed < 0.3 && !moto && !self.driverless && self.drift <= 0.0 && power > 0.0 {
            self.gear = -1;
        } else if self.gear < 0 && ((throttle > 0.1 && speed > -0.8) || power <= 0.0) {
            self.gear = 1;
        }
        if self.gear < 0 {
            core::mem::swap(&mut throttle, &mut brake);
            // reverse tops out at a walking-to-jogging 25 km/h
            if speed < -7.0 {
                throttle = 0.0;
            }
        }
        self.health.gas = throttle;
        // ---- the drift (Kobina, 25 Oct 2026: "drifting with holding the reverse key + left or right turn"): going
        // forward at speed with S held and the wheel turned, S is not only the brakes: the rear tyres keep rolling and lose
        // most of their side grip, the brakes only brush the speed off, and a turn about up starts the slide the way
        // the wheel is turned; counter-steering holds it, the throttle feeds it; let go of S and the grip comes back
        // over a third of a second. Below 36 km/h S brakes and reverses as before
        // (the drift's key is veh.driftKey: S, Kobina's choice on 5 Nov 2026, after the handbrake was tried as GTA has
        // it; the handbrake when it is not the drift's key is the brakes. Braking straight never drifts)
        let flat = Vector::new(v_body.x, 0.0, v_body.z).length();
        let key = get(T::DriftKey).round() as i32;
        let asks = (key != 1 && d.handbrake > 0.5) || (key != 0 && d.brake > 0.3);
        let drifting = !moto && !self.driverless && on(T::DriftOn) && self.gear > 0 && asks && d.steer.abs() > 0.3
            && (speed > get(T::DriftSpeed) || (self.drift > 0.0 && flat > 3.5));
        let start = drifting && self.drift < 0.6;
        self.drift = if drifting { (self.drift + DT * 4.0).min(1.0) } else { (self.drift - DT * 3.0).max(0.0) };
        // the handbrake of a car driven, not drifting: the brakes (a parked car's locks its rear wheels: below)
        if !self.driverless && !moto {
            brake = brake.max(self.pedals[2]);
        }
        // (a third of the brakes are kept in a drift: at a seventh, braking into a corner too barely slowed the car. A
        // third of the brakes it was tuned with, 0.95 g, whatever the cars' brakes are now)
        if self.drift > 0.0 {
            let tuned = 1.0 + (TWO_WHEEL_BRAKE_G / brake_g.max(0.1) - 1.0) * self.drift;
            brake *= (1.0 - get(T::DriftBrake) * self.drift) * tuned;
        }

        self.brake_lights = brake > 0.05 || self.drift > 0.5;
        // (stopped with nothing pressed, it holds where it is, as an automatic in park does: no creeping down a camber)
        let hold = if throttle < 0.05 && (brake < 0.05 || self.driverless) && speed.abs() < 1.0 { 0.6 } else { 0.0 };
        let ratio = |g: i32| if g < 0 { -3.4 * role.fin } else { role.gears[(g as usize - 1).min(role.gears.len() - 1)] * role.fin };

        // ---- the wheels: cast, then loads with the anti-roll bars, then tyre forces
        let filter = QueryFilter::default()
            .exclude_rigid_body(self.body)
            .groups(groups(G_ALL, G_GROUND | G_BUILDING | G_PROP | G_VEHICLE | G_DEBRIS));
        let mut grounded = 0;
        let mut drive_speed = 0.0f32;
        let mut driven = 0.0f32;
        for i in 0..self.n {
            let w = &mut self.wheels[i];
            let mount = pose * w.mount;
            // (a tyre flat or a wheel gone stands lower, on its rim or its brake disc: health.rs)
            let round = w.radius * self.health.size[i];
            let reach = l_nat + round;
            let ray = Ray::new(mount, -up);
            w.comp_prev = w.comp;
            // (`up`: further into its tyre than the spring can give)
            let (was, mut up) = (w.hit, 0.0);
            match ph.w.cast_ray_and_get_normal(&ray, reach, true, filter) {
                Some((ground, hit)) => {
                    w.ground = Some(ground);
                    let l = (hit.time_of_impact - round).max(0.0);
                    up = (round - hit.time_of_impact).max(0.0);
                    w.comp = l_nat - l;
                    w.drop = l;
                    w.hit = true;
                    w.point = ray.point_at(hit.time_of_impact);
                    w.normal = hit.normal;
                    grounded += 1;
                }
                None => {
                    w.comp = 0.0;
                    w.drop = l_nat;
                    w.hit = false;
                    w.ground = None;
                }
            }
            if w.hit {
                // (what its wheel met: a kerb's face taken at speed, the ground after a fall: health.rs makes a burst tyre or a bent rim of it)
                let rise = w.comp - w.comp_prev + up;
                if was && rise > crate::health::KERB {
                    // (less what the slope it is on lifts it by: a ramp is not a kerb)
                    let step = rise - speed.abs() * DT * (1.0 - w.normal.y * w.normal.y).max(0.0).sqrt() / w.normal.y.max(0.2);
                    self.health.knocks[i] = (step - crate::health::KERB).max(0.0) * speed.abs();
                    self.health.busy = true;
                } else if !was {
                    self.health.falls[i] = -ph.w.bodies[self.body].velocity_at_point(w.point).dot(w.normal);
                    self.health.busy |= self.health.falls[i] > 3.0;
                }
                // the tyre's heading on the ground
                let (s, c) = if w.steers || !self.health.whole { let a = if w.steers { self.steer } else { 0.0 } + self.health.toe[i]; (a.sin(), a.cos()) } else { (0.0, 1.0) };
                let f_w = q * Vector::new(c, 0.0, s);
                let n = w.normal;
                let f = (f_w - n * f_w.dot(n)).normalize_or_zero();
                w.fwd = f;
                w.right = f.cross(n);
            }
            let share = if w.front { role.front } else { 1.0 - role.front };
            if share > 0.0 {
                let v = ph.w.bodies[self.body].velocity_at_point(if w.hit { w.point } else { mount });
                drive_speed += v.dot(fwd_body) * share;
                driven += share;
            }
        }
        let wheel_speed = if driven > 0.0 { drive_speed / driven } else { speed };
        let r0 = self.wheels[0].radius;

        // ---- the engine: speed from the driven wheels (the clutch slips at walking pace), torque from its curve
        if self.shift > 0.0 {
            self.shift -= DT;
        }
        let g_ratio = ratio(self.gear);
        let wheel_rpm = (wheel_speed / r0) * g_ratio * 60.0 / (2.0 * std::f32::consts::PI);
        self.rpm = wheel_rpm.abs().max(IDLE + throttle * 1800.0 * (1.0 - (wheel_rpm.abs() / 2500.0).min(1.0)));
        // (stopped for good, or out of fuel: it turns no more, and what rolls on is the car)
        if power <= 0.0 {
            self.rpm = 0.0;
        }
        if self.gear > 0 && self.shift <= 0.0 {
            if self.rpm > role.redline * 0.88 && (self.gear as usize) < role.gears.len() {
                self.gear += 1;
                self.shift = SHIFT_TIME;
                self.shift_len = SHIFT_TIME;
            } else if self.rpm < role.redline * 0.42 && self.gear > 1 {
                self.gear -= 1;
                self.shift = SHIFT_TIME * 0.6;
                self.shift_len = SHIFT_TIME * 0.6;
            }
        }
        let x = self.rpm / role.redline - 0.6;
        let curve = (1.0 - x * x / 0.36 * 0.45).max(0.3);
        // (off the throttle in gear the engine holds it back, more the faster it turns (veh.coast), and less as the pedal
        // comes up; none near a stop, where the hold takes over)
        // (through a gear change an automatic keeps some of its push, eased down and back up: Kobina, 5 Nov 2026, "For
        // acceleration, make this natural"; it had none for a quarter of a second, a jolt of 50 g/s each change)
        let change = if self.shift > 0.0 && self.gear > 0 {
            let u = 1.0 - self.shift / self.shift_len.max(DT);
            1.0 - (1.0 - get(T::ShiftDip)) * (std::f32::consts::PI * u.clamp(0.0, 1.0)).sin()
        } else { 1.0 };
        let torque = if self.rpm > role.redline || throttle < 0.05 { 0.0 } else { role.torque * get(T::Power) * curve * throttle * change * power };
        let lift = (1.0 - throttle / 0.3).clamp(0.0, 1.0);
        let coast = if power > 0.0 { 1.0 } else { 0.35 } * mass * (get(T::Coast) + get(T::CoastRevs) * (self.rpm / role.redline).min(1.0)) * (speed.abs() / 2.5).min(1.0) * lift;
        let mut drive_force = torque * g_ratio * 0.85 / r0 - speed.signum() * coast;
        if bike {
            // pedalled: the rider's power at the rear wheel, as hard as legs push at walking pace; nothing holds it back
            // off the pedals but the tyres and the air (it freewheels)
            let power = get(T::BikePower) * if self.sprint { 1.5 } else { 1.0 };
            drive_force = if self.gear > 0 && speed > -0.5 { throttle * (power / speed.max(0.5)).min(get(T::BikePush)) } else { 0.0 };
            self.gear = 1;
            self.rpm = 0.0;
        }

        // ---- the brakes of a vehicle driven bring it to a stop in veh.stopTime from whatever speed it went when they went
        // on (Kobina, 5 Nov 2026: "should decelerate to 0m/s in 3secs. make this settable"), pressed harder the longer S
        // is held, as a foot presses a pedal ("the only unnatural feeling is that the deceleration happens uniformly ...
        // use amount of time the key is pressed to ramp up the amount of deceleration"): the press goes from
        // veh.brakeBite of its last at the first touch to all of it by the stop's end (veh.brakeCurve: 1 a steady rise,
        // above 1 slow and then quicker), so a tap only slows the car a little. Every step the press's size is worked out
        // again from the speed left and the press still to come (so a slope and the pedal's travel are made up for), less
        // what already slows it (the engine held back off the throttle, the tyres' rolling, the air), no more than the
        // brakes give (veh.brakeG); the pedal's share of the brakes follows from it
        if !self.driverless && brake > 0.05 && self.drift <= 0.0 {
            // (the stop's length from the speed as the brakes went on: veh.stopTime from 100 km/h, in proportion from
            // slower, Kobina's choice, 5 Nov 2026, after every stop took 2.5 s and one from 30 km/h felt long; at least
            // STOP_MIN)
            if self.stop_t <= 0.0 {
                self.stop_len = (get(T::StopTime) * speed.abs() / STOP_REF).max(STOP_MIN);
            }
            self.stop_t += DT;
            let (stop, bite, curve) = (self.stop_len, get(T::BrakeBite), get(T::BrakeCurve));
            let other = (-drive_force * speed.signum()).max(0.0) / mass + get(T::Roll) * g + 0.6 * role.cda * get(T::Drag) * speed * speed / mass;
            let want = if self.stop_t < stop - 0.05 {
                // (the press now, and all of it from now to the end: v = size x that. Where a press rising from veh.brakeBite
                // would have to end past what the brakes and tyres give, from speed, it starts as much firmer as it must:
                // Kobina, 5 Nov 2026, "make 100km/h should stop at 2.5"; from city speeds it rises from the light touch)
                let t = self.stop_t;
                let (d, q) = (stop - t, (stop - t * (t / stop).powf(curve)) / (curve + 1.0));
                let top = g * brake_g.min(0.9 * mu * brake_grip) + other;
                let b = if d - q > 1e-4 { bite.max((speed.abs() / top - q) / (d - q)).min(1.0) } else { bite };
                let press = b + (1.0 - b) * (t / stop).powf(curve);
                speed.abs() * press / (q + b * (d - q)).max(1e-3)
            } else {
                speed.abs() / 0.05
            };
            brake *= ((want - other) / (g * brake_g)).clamp(0.0, 1.0);
        } else if brake <= 0.05 {
            self.stop_t = 0.0;
        }

        // ---- loads: spring, damper, anti-roll
        let mut load = [0.0f32; 4];
        for i in 0..self.n {
            let w = &self.wheels[i];
            if w.hit {
                load[i] = (k * w.comp + c * (w.comp - w.comp_prev) / DT).max(0.0);
            }
        }
        if !moto {
            for axle in [0usize, 2] {
                let (l, r) = (&self.wheels[axle], &self.wheels[axle + 1]);
                if l.hit && r.hit {
                    let t = ar * (l.comp - r.comp);
                    load[axle] = (load[axle] + t).max(0.0);
                    load[axle + 1] = (load[axle + 1] - t).max(0.0);
                }
            }
        }

        // ---- tyre forces, applied as impulses at the contacts
        let body = &mut ph.w.bodies[self.body];
        let brake_max = mass * g * brake_g / self.n as f32;
        // (with ABS, the brakes shared by the load on each wheel, as a car's electronic brake force distribution shares
        // them: with the front's 1.2 to the rear's 0.8 the front wheels reached their grip first, and a stop from 80 km/h
        // asked of the brakes took a quarter of a second longer)
        let all_load: f32 = load[..self.n].iter().sum();
        let ebd = !self.driverless && !moto && on(T::Abs) && all_load > 0.0;
        let roll = get(T::Roll) + SAND_ROLL * self.sand;
        let bite_y = 8.0 * (1.0 - (1.0 - SAND_BITE) * self.sand);
        // (what a car's turn about up weighs: twice its mass; a quad's own)
        let turn_m = if quad { self.i_yaw } else { mass * 2.0 };
        for i in 0..self.n {
            let w = &mut self.wheels[i];
            // (a wheel that is not right: what is left of its grip, what holds it back, no push and no brakes at a hub without one: health.rs)
            let (mu, roll, gone) = if self.health.whole { (mu, roll, false) } else { (mu * self.health.grip[i], roll + self.health.drag[i], self.health.gone(i)) };
            w.load = load[i];
            if !w.hit {
                w.spin += wheel_speed / w.radius * DT;
                w.skid = 0.0;
                continue;
            }
            let fz = load[i];
            let v = body.velocity_at_point(w.point);
            let vx = v.dot(w.fwd);
            let vy = v.dot(w.right);
            let share = if w.front { role.front } else { 1.0 - role.front };
            let axle_n = if moto { 1.0 } else { 2.0 };
            // (a parked car's handbrake locks its rear wheels; a driven car's handbrake is its brakes or its drift)
            let locked = !w.front && d.handbrake > 0.5 && self.driverless;
            // across: the slip curve, blended into a sideways stop at walking pace
            let alpha = vy.atan2(vx.abs().max(0.5));
            let ba = bite_y * alpha;
            let mu_y = mu * (1.6 * (ba - 0.6 * (ba - ba.atan())).atan()).sin();
            let mut fy = -fz * mu_y;
            let pace = (v.length() / 4.0).min(1.0);
            let fy_stop = (-vy * corner / DT * 0.6).clamp(-mu * fz, mu * fz);
            fy = fy * pace + fy_stop * (1.0 - pace);
            if locked {
                fy *= 0.35;
            }
            // (drifting, the rear tyres hold under half their side grip; past 40 degrees of slide they bite again, all of it
            // by 75, so a drift held with the wheel turned is a drift and not a spin)
            if !w.front && self.drift > 0.0 {
                let slip = vy.abs().atan2(vx.abs().max(0.5));
                let bite = ((slip - 0.7) / 0.6).clamp(0.0, 1.0);
                fy *= 1.0 - get(T::DriftGrip) * self.drift * (1.0 - bite);
            }
            // along: what the tyre has left along once it corners (a vehicle driven: traction control and ABS keep the
            // engine's push and the brakes inside it, so a wheel neither spins nor locks: Kobina, 5 Nov 2026, marks only
            // when "screeching or drifting". Without, the inner front wheel of a car turning on the keys spun under the
            // throttle and marked the road through every bend)
            let room = ((mu * fz) * (mu * fz) - fy * fy).max(0.0).sqrt();
            let driver = !self.driverless;
            let push = if driven > 0.0 && share > 0.0 && !gone { drive_force * share / axle_n } else { 0.0 };
            let mut fx = push;
            let stop = vx.abs() * corner / DT;
            // (a bicycle's at most BIKE_BRAKE of the car's, more of it behind: its rider's weight high over the front wheel
            // took it over the bars at the car's 0.95 g)
            let bf = brake.max(hold) * brake_max * if bike { BIKE_BRAKE * if w.front { 0.8 } else { 1.2 } } else if ebd { fz * self.n as f32 / all_load } else if w.front { 1.2 } else { 0.8 };
            fx -= if gone { 0.0 } else { vx.signum() * bf.min(stop) };
            // (the push along the way it rolls held to what is left by traction control, the hold against it, the brakes
            // and the engine's braking together, by ABS)
            let along = fx * if vx < 0.0 { -1.0 } else { 1.0 };
            // (under a driver's brakes the tyre holds veh.brakeGrip more along than its grip: a stop from 100 km/h in 2.5 s
            // asks 1.13 g, more than dry asphalt's 1.05 gives, and bends keep their grip)
            let bg = if driver && along < 0.0 && self.drift <= 0.0 { brake_grip } else { 1.0 };
            if driver && ((along > 0.0 && on(T::Traction)) || (along < 0.0 && on(T::Abs))) {
                let cap = if along > 0.0 { 0.95 * room } else { 0.9 * ((mu * bg * fz) * (mu * bg * fz) - fy * fy).max(0.0).sqrt() };
                fx = fx.clamp(-cap, cap);
            }
            fx -= vx.signum() * (roll * if gone { fz.max(mass * 9.81 * 0.2) } else { fz }).min(stop);
            if locked {
                fx = -vx.signum() * (0.8 * mu * fz).min(stop);
            }
            // the friction circle (longer along under a driver's brakes)
            // (steel on the road slides: what holds it is what it drags)
            let lim = if gone { (mu * fz).max(roll * mass * 9.81 * 0.2) } else { mu * fz * bg };
            let tot = (fx * fx + fy * fy).sqrt();
            // how hard it slides: sideways past the curve's grip (a drift, a corner taken too fast), locked, or braked or
            // driven past what the tyre holds
            // (Kobina, 5 Nov 2026: marks "should only happen on grass or lawns and in some cases like speeding off on dirt
            // roads or screeching or drifting": a tyre cornering at its grip's peak, about 15 degrees of slip, is not
            // sliding. Only the sideways speed past veh.skidSlip counts, a drift's or a spin's; at 0.6 m/s sideways
            // every hard turn on the keys marked the road)
            let slide_y = (vy.abs() - vx.abs() * get(T::SkidSlip).to_radians().tan()).max(0.0);
            let slide_x = if locked { vx.abs() } else if tot > lim * 1.05 && vx.abs() > 3.0 { (1.0 - lim / tot) * (vx.abs() + 4.0) * 0.5 } else { 0.0 };
            w.skid = (((slide_y * slide_y + slide_x * slide_x).sqrt() - 0.5) / 4.0).clamp(0.0, 1.0);
            if gone {
                w.skid = 0.0;
            }
            if tot > lim && tot > 0.0 {
                let s = lim / tot;
                fx *= s;
                fy *= s;
            }
            // (the load along the ground's normal, as the tyre meets it: along the body's own up, the springs pushed it
            // forwards as its nose dipped under the brakes (a stop asked of them took 3 % longer, 10 % from 100 km/h) and
            // out of a bend as it rolled. A face steeper than 45 degrees, a kerb's side, keeps the body's up)
            let along = if w.normal.dot(up) > 0.7 { w.normal } else { up };
            let f = along * fz + w.fwd * fx + w.right * fy;
            body.apply_impulse_at_point(f * DT, w.point, true);
            w.spin += if locked { 0.0 } else { vx / w.radius * DT };
        }
        // (a drift begun: the turn about up that swings the tail out the way the wheel is turned; in one, no faster a
        // turn than about 90 degrees a second, so it slides round the corner rather than spinning)
        if start && grounded >= 3 {
            body.apply_torque_impulse(up * (-d.steer.signum() * turn_m * 3.0 * DT), true);
        }
        if self.drift > 0.0 && grounded >= 3 {
            let yaw = body.angvel().dot(up);
            let max = 1.6;
            if yaw.abs() > max {
                body.apply_torque_impulse(up * (-(yaw - yaw.clamp(-max, max)) * turn_m * 0.5 * self.drift), true);
            }
            // (and its slide kept under about 45 degrees: the heading turned back towards where it goes, as a driver's
            // counter-steer would, the harder the further past 35 it is)
            let v = body.linvel();
            let flat = Vector::new(v.x, 0.0, v.z);
            if flat.length() > 2.0 {
                let f = Vector::new(fwd_body.x, 0.0, fwd_body.z).normalize_or(Vector::X);
                let g = flat.normalize();
                let beta = f.cross(g).dot(Vector::Y).atan2(f.dot(g));
                let over = beta.abs() - 0.6;
                if over > 0.0 {
                    body.apply_torque_impulse(up * (beta.signum() * over * turn_m * 12.0 * self.drift * DT), true);
                }
            }
        }
        // (a quad's rider hangs into the turn: their weight to its inside, as far as the turn's pull asks)
        if quad && self.ridden && grounded >= 2 {
            let pull = (-body.angvel().dot(up) * speed / g).clamp(-1.0, 1.0);
            body.apply_torque_impulse(fwd_body * (pull * 80.0 * g * QUAD_HANG * DT), true);
        }
        // (held: what is left of its creep, along and across, taken out at its middle within what the tyres' grip allows)
        if hold > 0.0 && grounded >= 2 {
            let v = body.linvel();
            let j = (fwd_body * v.dot(fwd_body) + right_body * v.dot(right_body)) * mass;
            let lim = mu * mass * g * DT;
            let l = j.length();
            body.apply_impulse(-j * if l > lim { lim / l } else { 1.0 }, true);
        }
        // (a bicycle's cranks: with the rear wheel while it is pedalled, still while it coasts)
        if bike {
            let rear = &self.wheels[self.n - 1];
            if d.throttle > 0.05 && rear.hit {
                let rate = speed.max(0.0) / rear.radius / self.ratio.max(0.5);
                self.crank = (self.crank + rate * DT).rem_euclid(std::f32::consts::TAU);
                self.rpm = rate * 60.0 / std::f32::consts::TAU;
            }
        }
        for i in 0..self.n {
            self.wheels[i].spin %= std::f32::consts::TAU;
        }

        // ---- air
        let v = body.linvel();
        let drag = -v * (0.5 * 1.2 * role.cda * get(T::Drag) * v.length());
        body.apply_impulse(drag * DT, true);
        if grounded == 0 {
            // a little damping of the spin in the air, so a jump lands rather than tumbling
            let av = body.angvel();
            body.apply_torque_impulse(-av * (mass * 0.4 * DT), true);
        }

        // ---- the motorbike's (and the bicycle's) lean: banked into the turn the steering asks for
        if moto {
            let lean = -right_body.y.clamp(-1.0, 1.0).asin();
            self.lean = lean;
            if lean.abs() > 1.15 && speed.abs() > 1.0 {
                self.fallen = true;
            }
            // (nobody on it: a bike struck from under its rider, or one left rolling, goes over)
            if !self.ridden && (lean.abs() > 0.3 || speed.abs() > 3.0) {
                self.fallen = true;
            }
            if !self.fallen {
                // the lean that balances the turn it is actually making (v x yaw rate against gravity), with a little of
                // the turn the steering asks for so the bike starts to bank as the bars turn. Only as much of the turn as
                // the bars ask for, and none the other way: braked hard in a lean the braking's pull, low and off to the
                // side of the bike's weight, turns it out of the corner, and leaning into that turn fed it until the bike
                // spun round (examples/drive.rs okada_brake; 25 Oct 2026). Now it stands up as the bars straighten
                let wheelbase = (self.wheels[0].mount.x - self.wheels[1].mount.x).abs().max(0.8);
                let yaw = -body.angvel().dot(up);
                let asked = speed * speed * self.steer.tan() / (g * wheelbase);
                let turn = speed * yaw / g;
                let turn = if turn * asked <= 0.0 { 0.0 } else if turn.abs() > asked.abs() { asked } else { turn };
                let mut want = (turn * 0.8 + asked * 0.2).atan().clamp(-0.85, 0.85);
                // at walking pace the rider's feet are down: upright, held harder; a bicycle stopped under its rider tips
                // onto the left foot they put down (ride.rs)
                let feet = 1.0 - (speed.abs() / 4.0).min(1.0);
                want *= 1.0 - feet;
                if bike && self.ridden && speed.abs() < 0.5 && d.throttle < 0.05 {
                    want = -STAND_TILT;
                }
                let rate = body.angvel().dot(fwd_body);
                let i_roll = mass * 0.35;
                let tq = (want - lean) * (120.0 + 180.0 * feet) - rate * (22.0 + 18.0 * feet);
                body.apply_torque_impulse(fwd_body * (tq * i_roll * DT), true);
                // a bike's front wheel trails its steering axis and so follows where the bike goes: it turns no faster
                // than its bars and speed take it (v tan(steer) / wheelbase) and does not slide round. Here the turn about
                // up past that, by more than YAW_BAND, is taken out, half a step, within what the tyres could turn it by.
                // (Hard braking takes the rear's load, and with it the grip that kept the tail behind: a nudge, the
                // braking's pull in a lean, and the tail came round)
                if self.wheels[0].hit {
                    let r = body.angvel().dot(up);
                    let bars = -speed * self.steer.tan() / wheelbase;
                    let excess = r - r.clamp(bars.min(0.0) - YAW_BAND, bars.max(0.0) + YAW_BAND);
                    if excess != 0.0 {
                        let lim = mu * mass * g * wheelbase * 0.5 * DT;
                        body.apply_torque_impulse(up * (-(excess * self.i_yaw * 0.5).clamp(-lim, lim)), true);
                    }
                }
            }
        }
    }

    /// upright on its heading where it is, its ground point at `ground` (y) and a hand's breadth up, still: a bike picked up
    /// (ride.rs pick_up)
    pub fn stand(&mut self, ph: &mut Phys, ground: f32) {
        let Some(b) = ph.w.bodies.get_mut(self.body) else { return };
        let p = *b.position();
        let f = p.rotation * Vector::X;
        let yaw = (-f.z).atan2(f.x);
        b.set_position(Pose::from_parts(Vector::new(p.translation.x, ground + 0.05, p.translation.z), Rotation::from_rotation_y(yaw)), true);
        b.set_linvel(Vector::ZERO, true);
        b.set_angvel(Vector::ZERO, true);
        self.fallen = false;
        self.lean = 0.0;
        self.gear = 1;
    }

    /// upright where it is, a metre up, still: the reset key
    pub fn reset(&mut self, ph: &mut Phys) {
        let Some(b) = ph.w.bodies.get(self.body) else { return };
        let p = *b.position();
        let f = p.rotation * Vector::X;
        let yaw = (-f.z).atan2(f.x);
        self.put(ph, p.translation + Vector::new(0.0, 1.0, 0.0), yaw);
        if let Some(b) = self.boat.as_mut() { b.reset(); }
    }
    /// upright and still with its ground point at `at`, turned `yaw` about up (arrive.rs)
    pub fn put(&mut self, ph: &mut Phys, at: Vector, yaw: f32) {
        let Some(b) = ph.w.bodies.get_mut(self.body) else { return };
        b.set_position(Pose::from_parts(at, Rotation::from_rotation_y(yaw)), true);
        b.set_linvel(Vector::ZERO, true);
        b.set_angvel(Vector::ZERO, true);
        self.fallen = false;
        self.gear = 1;
    }
}
