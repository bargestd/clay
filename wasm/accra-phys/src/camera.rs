// The game's camera, worked out in the game worker beside what it follows, so it can be kept out of walls with the
// world's own collision: behind and above the target, swinging round after it as it turns (a spring, quicker the
// faster it goes), the mouse or the right stick looking round it for a while before it settles back behind, the
// wheel pulling it nearer or further, and a cast from the target to where the camera wants to be that stops it in
// front of whatever is in the way. The field of view opens a little with speed.
use crate::world::{groups, Phys, DT, G_ALL, G_BUILDING, G_GROUND, G_PROP};
use crate::statics::TAG;
use rapier3d::prelude::*;

/// a hand-over from one thing followed to another eases the point looked at across over about this (s)
const HAND_T: f32 = 0.35;

pub struct Camera {
    /// where the player looks is kept while they aim or guard: it neither follows them round nor settles behind them
    pub hold: bool,
    pub pos: Vector,
    pub rot: Rotation,
    pub fov: f32,
    /// the swing behind the target (rad about up, 0 = looking along +X), and the look round it on top
    yaw: f32,
    pitch: f32,
    look_yaw: f32,
    look_pitch: f32,
    /// seconds since the player last looked round
    idle: f32,
    /// distance as a multiple of the target's own
    zoom: f32,
    dist: f32,
    started: bool,
    /// what it followed last step, the point it looked at, and how far that point is still carried from the new one's
    /// (a hand-over from the car to the person getting out, or back: eased out, not a jump of the view)
    body: Option<RigidBodyHandle>,
    target: Vector,
    carry: Vector,
    /// the water's face where the camera is (y), and whether what it follows is under it: it stays on the same side (water/people.rs)
    pub water: Option<(f32, bool)>,
    /// the view asked for at the wheel (the camera button: EYES, BEHIND, CINE and round again), kept from one vehicle to the next; `eyes_on`: this step it is the driver's own eyes
    pub kind: u8,
    pub eyes_on: bool,
    /// the cinematic view's director (wasm/accra-cine), whether the last step was its, and how many cuts there have been
    cine: accra_cine::Director,
    filmed: bool,
    pub cuts: u32,
    /// where the eyes' height over the neck is in the vehicle's own frame, eased (a gear change or a turn of the wheel moves the head, not the view)
    eye: Vector,
    /// what the area the player is in sets of the view from behind (camera_set.rs), and whether the last step stood at a place of its own
    pub set: clay_camera::View,
    stood: bool,
}

pub const BEHIND: u8 = 0;
pub const EYES: u8 = 1;
pub const CINE: u8 = 2;

/// what the director may know of the city: the ground, the buildings, the walls and the barriers as they stand in the collision (the poles and trunks left out, as for the view from behind)
struct Around<'a> {
    ph: &'a Phys,
    /// the sea, the lakes and the rivers, where there are any: their face is a floor too, or a place by the way was on the sea's bed
    water: Option<&'a crate::water::Water>,
    body: Option<RigidBodyHandle>,
}
impl Around<'_> {
    fn cast(&self, from: accra_cine::P, dir: Vector, far: f32) -> Option<f32> {
        // (a barrier or a length of guard rail hides a car behind it: only what is narrow is left out)
        let wide = |_: ColliderHandle, c: &Collider| c.user_data & TAG == 0 || { let h = c.shape().compute_local_aabb().half_extents(); h.x.max(h.z) > 0.7 };
        let mut filter = QueryFilter::default().groups(groups(G_ALL, G_GROUND | G_BUILDING | G_PROP)).predicate(&wide);
        if let Some(b) = self.body { filter = filter.exclude_rigid_body(b); }
        self.ph.w.cast_ray(&Ray::new(v3(from), dir), far, true, filter).map(|(_, t)| t)
    }
}
fn v3(p: accra_cine::P) -> Vector { Vector::new(p[0] as f32, p[1] as f32, p[2] as f32) }
fn p3(v: Vector) -> accra_cine::P { [v.x as f64, v.y as f64, v.z as f64] }
impl accra_cine::World for Around<'_> {
    fn clear(&self, from: accra_cine::P, to: accra_cine::P) -> bool { let d = v3(to) - v3(from); let l = d.length(); l < 0.01 || self.cast(from, d / l, l).is_none() }
    fn floor(&self, at: accra_cine::P) -> Option<f64> {
        let dry = self.cast(at, -Vector::Y, 40.0).map(|t| at[1] - t as f64);
        let wet = self.water.and_then(|w| w.level(self.ph, at[0] + self.ph.ox, at[2] - self.ph.oy)).map(|l| l as f64 + 0.35);
        match (dry, wet) { (Some(a), Some(b)) => Some(a.max(b)), (a, b) => a.or(b) }
    }
}

/// what the cinematic view films: the vehicle's middle, its turn, its speed, and its half sizes (length, height, width)
pub struct Film {
    pub at: Vector,
    pub way: Vector,
    pub vel: Vector,
    pub half: [f32; 3],
    pub body: RigidBodyHandle,
}

/// The driver's eyes: where their head's joint is drawn (physics), the vehicle's middle and turn, and how much of its lean the view takes (a bike leans under
/// its rider, who keeps the head nearly level)
pub struct Eyes {
    pub head: Vector,
    pub at: Vector,
    pub turn: Rotation,
    pub roll: f32,
    /// how far down it looks by itself (rad, below zero): to the bars of what is straddled, the dash of what sits high
    pub down: f32,
    /// out in the open, astride: the eye sees wider, or the bars and the hands on them are under the picture
    pub astride: bool,
    pub speed: f32,
}

/// from the head's joint to between the eyes, and on clear of the face (m: ahead, up); how far round it can be turned (rad)
const EYE: [f32; 2] = [0.13, 0.085];
/// the same astride, and how much wider it sees (degrees). No further back: the head is not drawn from in here, but the eyes and the neck's end are
const EYE_ASTRIDE: [f32; 3] = [0.13, 0.11, 13.0];
const EYE_ROUND: f32 = 1.9;

/// what the camera follows this step
pub struct Follow {
    pub at: Vector,
    /// the way it faces (unit, along the ground), its speed (m/s) and its size (m: how far back to sit)
    pub heading: Vector,
    pub speed: f32,
    pub size: f32,
    pub height: f32,
    /// the body to leave out of the camera's cast
    pub body: Option<RigidBodyHandle>,
    /// how readily it swings round behind (1 a vehicle; a person on foot much less, so one can turn to face the camera)
    pub swing: f32,
}

impl Camera {
    pub fn new() -> Self {
        Camera { hold: false, pos: Vector::ZERO, rot: Rotation::IDENTITY, fov: 60.0, yaw: 0.0, pitch: -0.18, look_yaw: 0.0, look_pitch: 0.0, idle: 9.0, zoom: 1.0, dist: 6.0, started: false,
            body: None, target: Vector::ZERO, carry: Vector::ZERO, water: None, kind: BEHIND, eyes_on: false, cine: Default::default(), filmed: false, cuts: 0, eye: Vector::ZERO, set: clay_camera::PLAIN, stood: false }
    }

    /// the way the camera looks (unit)
    pub fn view(&self) -> Vector {
        self.rot * -Vector::Z
    }

    /// the way the player has it look (unit), wherever it was kept to by a wall or the water's face
    pub fn aim(&self) -> Vector {
        let (yaw, pitch) = (self.yaw + self.look_yaw, (self.pitch + self.look_pitch).clamp(-1.2, 0.5));
        Vector::new(yaw.cos() * pitch.cos(), pitch.sin(), -yaw.sin() * pitch.cos())
    }

    /// the camera button: from the driver's eyes to behind, to the cinematic view, and round again
    pub fn next(&mut self) { self.kind = match self.kind { EYES => BEHIND, BEHIND => CINE, _ => EYES }; self.cine.reset(); }

    /// once a step, the cinematic view; false: nowhere to film from, or the player aims (the view from behind then). Steering goes on as ever
    pub fn step_cine(&mut self, ph: &Phys, water: Option<&crate::water::Water>, f: &Film, zoom: f32) -> bool {
        // (the collision is held some way round the player: no farther off than that is known to be open)
        let s = accra_cine::Subject { at: p3(f.at), way: p3(f.way), vel: p3(f.vel), half: f.half[0] as f64, high: f.half[1] as f64 * 2.0, wide: f.half[2] as f64, air: false, reach: 85.0 };
        let was = self.cine.cuts;
        let shot = if self.hold { None } else { self.cine.step(&s, &Around { ph, water, body: Some(f.body) }, zoom as f64, DT as f64) };
        let Some(p) = shot else { return false };
        self.pos = v3(p.eye);
        let d = v3(p.dir);
        self.rot = Rotation::from_rotation_y((-d.x).atan2(-d.z)) * Rotation::from_rotation_x(d.y.clamp(-1.0, 1.0).asin());
        self.fov = p.fov as f32;
        if self.cine.cuts != was || !self.filmed || self.stood { self.cuts = self.cuts.wrapping_add(1); }
        self.filmed = true;
        self.stood = false;
        self.eyes_on = false;
        self.body = None;
        true
    }

    /// carried round with what they stand on (rad about up): a craft's deck (craft_ride.rs)
    pub fn turn(&mut self, by: f32) { self.yaw += by; }
    /// how nearly it looks the way `heading` goes (cos: 1 behind it, -1 in its face)
    pub fn behind(&self, heading: Vector) -> f32 { let y = self.yaw + self.look_yaw; heading.x * y.cos() - heading.z * y.sin() }

    /// thrown so far round and up (rad: a gun's kick)
    pub fn nudge(&mut self, yaw: f32, pitch: f32) {
        self.look_yaw += yaw;
        self.look_pitch = (self.look_pitch + pitch).min(0.6);
    }

    /// put somewhere new, and not stepped since
    pub fn is_cut(&self) -> bool { !self.started && !self.eyes_on && !self.filmed && !self.stood }

    /// once a step, stood at a place an area gives it, turned after what it follows
    pub fn step_stand(&mut self, at: Vector, f: &Follow) {
        let target = f.at + Vector::new(0.0, f.height * 0.7, 0.0);
        if !self.stood {
            self.cuts = self.cuts.wrapping_add(1);
            self.target = target;
        }
        self.stood = true;
        (self.eyes_on, self.filmed, self.body) = (false, false, None);
        self.target += (target - self.target) * (DT * 9.0).min(1.0);
        self.pos = at;
        let d = (self.target - at).normalize_or(Vector::X);
        self.rot = Rotation::from_rotation_y((-d.x).atan2(-d.z)) * Rotation::from_rotation_x(d.y.clamp(-1.0, 1.0).asin());
        self.fov = (50.0 + self.set.wide).clamp(15.0, 110.0);
        // (one walks by what one sees: ahead is away from it)
        (self.yaw, self.look_yaw, self.look_pitch) = ((-d.z).atan2(d.x), 0.0, 0.0);
    }

    /// a cut: the next step puts the camera straight behind what it follows (the player put somewhere new), the look
    /// turned back to ahead
    pub fn cut(&mut self) {
        self.started = false;
        self.carry = Vector::ZERO;
        self.look_yaw = 0.0;
        self.look_pitch = 0.0;
    }

    /// the physics' origin moved (world.rs recentre): the camera's place moves with the world, or it was left a
    /// kilometre behind and flew back over the city in a quarter of a second
    pub fn shift(&mut self, d: Vector) {
        if self.pos != Vector::ZERO {
            self.pos += d;
        }
        self.target += d;
        self.cine.shift(p3(d));
    }

    /// once a step, from the driver's own eyes: fixed to the vehicle, looking ahead along it, the mouse or the stick looking round inside it
    pub fn step_eyes(&mut self, e: &Eyes, look_x: f32, look_y: f32) {
        let [ahead, up, wide] = if e.astride { EYE_ASTRIDE } else { [EYE[0], EYE[1], 0.0] };
        let here = e.turn.inverse() * (e.head - e.at) + Vector::new(0.0, up, 0.0);
        if !self.eyes_on {
            (self.filmed, self.stood) = (false, false);
            self.cuts = self.cuts.wrapping_add(1);
            self.eye = here;
            self.look_yaw = 0.0;
            self.look_pitch = 0.0;
        }
        self.eyes_on = true;
        self.eye += (here - self.eye) * (DT * 3.0).min(1.0);
        self.idle = if look_x != 0.0 || look_y != 0.0 { 0.0 } else { self.idle + DT };
        self.look_yaw = (self.look_yaw - look_x).clamp(-EYE_ROUND, EYE_ROUND);
        self.look_pitch = (self.look_pitch + look_y).clamp(-1.0, 0.8);
        // (looked round, it comes back to the road once under way; standing, it stays where it was put)
        if self.idle > 1.6 && !self.hold && e.speed.abs() > 2.0 {
            let k = (DT * 3.0).min(1.0);
            self.look_yaw -= self.look_yaw * k;
            self.look_pitch -= self.look_pitch * k;
        }
        // (its axes: ahead x, up y, right z; a camera looks along its -z)
        let f = e.turn * Vector::X;
        let yaw = (-f.z).atan2(f.x);
        let pitch = f.y.clamp(-1.0, 1.0).asin();
        let level = Rotation::from_rotation_y(yaw) * Rotation::from_rotation_z(pitch);
        let lean = (level.inverse() * e.turn).normalize();
        let turn = level * Rotation::IDENTITY.slerp(lean, e.roll);
        // (the head turns on its neck: the eyes go round with it, and it is always behind them)
        self.pos = e.at + e.turn * (self.eye + Rotation::from_rotation_y(self.look_yaw) * Vector::new(ahead, 0.0, 0.0));
        self.rot = (turn * Rotation::from_rotation_y(self.look_yaw - std::f32::consts::FRAC_PI_2) * Rotation::from_rotation_x(self.look_pitch + e.down)).normalize();
        self.fov = 62.0 + wide + self.set.wide + (e.speed.abs() * 0.12).min(5.0);
        // (and behind it, ready for the view from there)
        self.yaw = yaw;
        self.body = None;
    }

    /// once a step: the look and wheel of this frame (the first step of it) and what it follows
    pub fn step(&mut self, ph: &Phys, f: &Follow, look_x: f32, look_y: f32, zoom: f32) {
        let want_yaw = (-f.heading.z).atan2(f.heading.x);
        // (out of the driver's eyes: a cut, not a flight back through the roof)
        if std::mem::take(&mut self.eyes_on) | std::mem::take(&mut self.filmed) | std::mem::take(&mut self.stood) {
            self.cut();
            self.cuts = self.cuts.wrapping_add(1);
            self.pos = Vector::ZERO;
        }
        let fresh = !self.started;
        if fresh {
            self.yaw = want_yaw;
            self.started = true;
            self.carry = Vector::ZERO;
        }
        if look_x != 0.0 || look_y != 0.0 {
            self.idle = 0.0;
        } else {
            self.idle += DT;
        }
        // (on past half a turn it comes round the other side: held there, whoever turned about under it dragged the look along with them)
        let l = self.look_yaw - look_x;
        self.look_yaw = l - std::f32::consts::TAU * (l / std::f32::consts::TAU).round();
        self.look_pitch = (self.look_pitch + look_y).clamp(-0.9, 0.6);
        if self.idle > 2.0 && !self.hold {
            // settle back behind
            let k = (DT * 2.5).min(1.0);
            self.look_yaw -= self.look_yaw * k;
            self.look_pitch -= self.look_pitch * k;
        }
        self.zoom = (self.zoom * (1.0 + zoom * 0.12)).clamp(0.5, 3.0);
        // swing round after the target, faster as it goes faster (still: hardly at all, so one can walk round it)
        let mut d = want_yaw - self.yaw;
        while d > std::f32::consts::PI { d -= std::f32::consts::TAU; }
        while d < -std::f32::consts::PI { d += std::f32::consts::TAU; }
        let follow = if self.hold { 0.0 } else { (0.4 + f.speed.abs() * 0.25).min(4.0) * f.swing };
        self.yaw += d * (DT * follow).min(1.0);
        let yaw = self.yaw + self.look_yaw;
        let pitch = (self.pitch + self.look_pitch).clamp(-1.2, 0.5);
        // from the camera towards the target (pitch below zero: the camera above, looking down)
        let back = Vector::new(yaw.cos() * pitch.cos(), pitch.sin(), -yaw.sin() * pitch.cos());
        // the point it looks at: what it follows, carried over from what it followed until now (HAND_T)
        let target = f.at + Vector::new(0.0, f.height, 0.0);
        if !fresh && f.body != self.body && self.target != Vector::ZERO {
            self.carry += self.target - target;
        }
        self.body = f.body;
        self.carry -= self.carry * (DT / HAND_T).min(1.0);
        let target = target + self.carry;
        self.target = target;
        // (aiming, the view is the hands' own)
        let set = if self.hold { clay_camera::PLAIN } else { self.set };
        let want_dist = (f.size * 1.1 + 2.5) * self.zoom * set.back;
        self.dist += (want_dist - self.dist) * (DT * 4.0).min(1.0);
        // kept out of the world: a short cast from the target back to where the camera wants to be (past the street
        // furniture and the trees' trunks, thin things it would jump in front of as each went by: only the ground,
        // buildings and walls hold it in)
        // (and whatever is broad two ways, a wall or a floor of a place that sends its own solids: the thing is told by its shape, not by who sent it)
        let thin = |_: ColliderHandle, c: &Collider| c.user_data & TAG == 0 || { let h = c.shape().compute_local_aabb().half_extents(); h.x.max(h.y).max(h.z) > 0.7 && h.x + h.y + h.z - h.x.max(h.y).max(h.z) - h.x.min(h.y).min(h.z) > 0.5 };
        let mut filter = QueryFilter::default().groups(groups(G_ALL, G_GROUND | G_BUILDING | G_PROP)).predicate(&thin);
        if let Some(b) = f.body {
            filter = filter.exclude_rigid_body(b);
        }
        // (an area has it higher: along the line from what it follows to there, so that no roof comes between)
        let off = back * self.dist - Vector::new(0.0, set.up, 0.0);
        let far = off.length().max(0.01);
        let back = off / far;
        let ray = Ray::new(target, -back);
        let reach = match ph.w.cast_ray(&ray, far, true, filter) {
            Some((_, t)) => (t - 0.35).max(0.6),
            None => far,
        };
        let mut goal = target - back * reach;
        if let Some((level, under)) = self.water {
            goal.y = if under { goal.y.min(level - 0.3) } else { goal.y.max(level + 0.28) };
        }
        // a short spring on the place itself, so a bump of the car is not a jolt of the view
        self.pos = if self.pos == Vector::ZERO { goal } else { self.pos + (goal - self.pos) * (DT * 18.0).min(1.0) };
        // look at the target from there
        let dir = (target - self.pos).normalize_or_zero();
        let fwd = if dir == Vector::ZERO { back } else { dir };
        // three's camera looks along its -Z: turned by the look's heading, then its pitch, so it never rolls
        let yaw_l = (-fwd.x).atan2(-fwd.z);
        let pitch_l = fwd.y.clamp(-1.0, 1.0).asin();
        self.rot = Rotation::from_rotation_y(yaw_l) * Rotation::from_rotation_x((pitch_l + set.tip).clamp(-1.5, 1.5));
        self.fov = (60.0 + (f.speed.abs() * 0.35).min(14.0) + set.wide).clamp(15.0, 110.0);
    }
}
