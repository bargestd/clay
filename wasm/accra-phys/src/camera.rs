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
}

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
            body: None, target: Vector::ZERO, carry: Vector::ZERO, water: None }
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

    /// carried round with what they stand on (rad about up): a craft's deck (craft_ride.rs)
    pub fn turn(&mut self, by: f32) { self.yaw += by; }
    /// how nearly it looks the way `heading` goes (cos: 1 behind it, -1 in its face)
    pub fn behind(&self, heading: Vector) -> f32 { let y = self.yaw + self.look_yaw; heading.x * y.cos() - heading.z * y.sin() }

    /// thrown so far round and up (rad: a gun's kick)
    pub fn nudge(&mut self, yaw: f32, pitch: f32) {
        self.look_yaw += yaw;
        self.look_pitch = (self.look_pitch + pitch).min(0.6);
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
    }

    /// once a step: the look and wheel of this frame (the first step of it) and what it follows
    pub fn step(&mut self, ph: &Phys, f: &Follow, look_x: f32, look_y: f32, zoom: f32) {
        let want_yaw = (-f.heading.z).atan2(f.heading.x);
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
        let want_dist = (f.size * 1.1 + 2.5) * self.zoom;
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
        let ray = Ray::new(target, -back);
        let reach = match ph.w.cast_ray(&ray, self.dist, true, filter) {
            Some((_, t)) => (t - 0.35).max(0.6),
            None => self.dist,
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
        self.rot = Rotation::from_rotation_y(yaw_l) * Rotation::from_rotation_x(pitch_l);
        self.fov = 60.0 + (f.speed.abs() * 0.35).min(14.0);
    }
}
