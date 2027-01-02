// The physics world: Rapier's sets and pipeline at a fixed 1/120 s, the collision groups, the floating origin and
// the events of a step, kept in vectors sized once (nothing allocated per step unless a step has more contacts than
// they hold, and then the extra are dropped, not grown).
use rapier3d::prelude::*;
use std::sync::Mutex;

pub const DT: f32 = 1.0 / 120.0;

// Collision groups. A collider's filter says what it touches; both sides must agree (InteractionTestMode::And).
// Zero is never used as "everything" here: Rapier reads an empty filter as touching nothing (Clay found that the
// hard way, flight-sim packages/physics/README.md), so every collider is given its groups explicitly.
pub const G_GROUND: u32 = 1; // terrain, road decks, kerbs: what wheels and feet stand on
pub const G_BUILDING: u32 = 2;
pub const G_PROP: u32 = 4; // walls, poles, street furniture
pub const G_VEHICLE: u32 = 8;
pub const G_CHAR: u32 = 16; // a character's capsule while it walks
pub const G_RAGDOLL: u32 = 32;
pub const G_SENSOR: u32 = 64;
pub const G_DEBRIS: u32 = 128;
/// a car of the street's near the player (traffic.rs): kinematic, meets only what the game moves
pub const G_TRAFFIC: u32 = 256;
/// a person of the street's near the player (traffic.rs): a body only the player's character controller meets
pub const G_PEDS: u32 = 512;
pub const G_ALL: u32 = 0xffff;
pub const G_STATIC: u32 = G_GROUND | G_BUILDING | G_PROP;

#[inline]
pub fn groups(member: u32, filter: u32) -> InteractionGroups {
    InteractionGroups::new(Group::from_bits_truncate(member), Group::from_bits_truncate(filter), InteractionTestMode::And)
}

/// a contact that pushed harder than its colliders' threshold: the pair and the total force (N)
#[derive(Clone, Copy, Debug)]
pub struct Hit {
    pub a: ColliderHandle,
    pub b: ColliderHandle,
    pub force: f32,
    /// where (world) and the way from `a` to `b` (world), from the contact that pushed hardest
    pub point: Vector,
    pub normal: Vector,
    /// the middle of the whole contact, all the points of it that touch: a nose flat on a wall is struck in its middle, not at the corner that met it first (health.rs)
    pub mid: Vector,
}

/// a sensor or a pair with collision events that started (true) or stopped touching
#[derive(Clone, Copy, Debug)]
pub struct Touch {
    pub a: ColliderHandle,
    pub b: ColliderHandle,
    pub started: bool,
}

const HIT_CAP: usize = 64;
const TOUCH_CAP: usize = 64;

pub struct Events {
    // (Rapier asks for a handler it could share between threads; one thread uses it here, so the locks never wait)
    pub hits: Mutex<Vec<Hit>>,
    pub touches: Mutex<Vec<Touch>>,
}

impl Events {
    fn new() -> Self {
        Events { hits: Mutex::new(Vec::with_capacity(HIT_CAP)), touches: Mutex::new(Vec::with_capacity(TOUCH_CAP)) }
    }
    fn clear(&self) {
        self.hits.lock().unwrap().clear();
        self.touches.lock().unwrap().clear();
    }
}

impl EventHandler for Events {
    fn handle_collision_event(&self, _b: &RigidBodySet, _c: &ColliderSet, event: CollisionEvent, _p: Option<&ContactPair>) {
        let mut t = self.touches.lock().unwrap();
        if t.len() < TOUCH_CAP {
            t.push(Touch { a: event.collider1(), b: event.collider2(), started: event.started() });
        }
    }
    fn handle_contact_force_event(&self, _dt: Real, _b: &RigidBodySet, c: &ColliderSet, pair: &ContactPair, force: Real) {
        let mut h = self.hits.lock().unwrap();
        if h.len() < HIT_CAP {
            let (mut point, mut normal, mut best) = (Vector::ZERO, Vector::Y, -1.0f32);
            let (mut mid, mut all) = (Vector::ZERO, 0.0f32);
            if let Some(c1) = c.get(pair.collider1) {
                for m in pair.manifolds() {
                    for p in &m.points {
                        if p.dist < 0.02 {
                            mid += c1.position().transform_point(p.local_p1);
                            all += 1.0;
                        }
                        if p.data.impulse > best {
                            best = p.data.impulse;
                            point = c1.position().transform_point(p.local_p1);
                            normal = m.data.normal;
                        }
                    }
                }
            }
            h.push(Hit { a: pair.collider1, b: pair.collider2, force, point, normal, mid: if all > 0.0 { mid / all } else { point } });
        }
    }
    fn handle_soft_body_tear_event(&self, _s: &SoftBodySet, _e: &SoftBodyTearEvent) {}
}

pub struct Phys {
    pub w: PhysicsWorld,
    /// the origin of physics coordinates: east and north (m), whole multiples of ORIGIN_STEP
    pub ox: f64,
    pub oy: f64,
    pub ev: Events,
    pub time: f64,
}

/// the origin moves in steps of this, once the focus is more than ORIGIN_REACH from it
const ORIGIN_STEP: f64 = 256.0;
const ORIGIN_REACH: f64 = 1024.0;

impl Phys {
    pub fn new() -> Self {
        let mut w = PhysicsWorld::new();
        w.gravity = Vector::new(0.0, -9.81, 0.0);
        w.integration_parameters.dt = DT;
        Phys { w, ox: 0.0, oy: 0.0, ev: Events::new(), time: 0.0 }
    }

    /// a city point (east, north, height) in physics coordinates
    #[inline]
    pub fn to_phys(&self, east: f64, north: f64, up: f64) -> Vector {
        Vector::new((east - self.ox) as f32, up as f32, (self.oy - north) as f32)
    }

    /// Moves the origin under the focus (east, north) when it has gone more than a kilometre from it: every body and
    /// every collider without one shifts by the same whole number of metres, a kinematic body's move for the coming
    /// step with it. Returns the shift (physics), if it moved.
    ///
    /// Called just before `step`, after everything that casts into the world for this step has cast: the world's
    /// queries read the broad phase's tree, which only the step brings up to date, so a cast between this and the
    /// step finds the world where it was (the wheels found nothing under them). The step updates the tree in bulk,
    /// cheaper than telling it collider by collider here (1.2 to 1.7 ms against 6.6 to 14.5 for 14,000 colliders,
    /// native: examples/origin.rs).
    pub fn recentre(&mut self, east: f64, north: f64) -> Option<Vector> {
        if (east - self.ox).abs() < ORIGIN_REACH && (north - self.oy).abs() < ORIGIN_REACH {
            return None;
        }
        let nx = (east / ORIGIN_STEP).round() * ORIGIN_STEP;
        let ny = (north / ORIGIN_STEP).round() * ORIGIN_STEP;
        let shift = Vector::new((self.ox - nx) as f32, 0.0, (ny - self.oy) as f32);
        self.ox = nx;
        self.oy = ny;
        for (_, b) in self.w.bodies.iter_mut() {
            let next = b.next_position().translation + shift;
            let t = b.translation() + shift;
            b.set_translation(t, false);
            // (set_translation puts the next place there too: a person or a street car would stand still a step)
            if b.is_kinematic() {
                b.set_next_kinematic_translation(next);
            }
        }
        for (_, c) in self.w.colliders.iter_mut() {
            if c.parent().is_none() {
                let t = c.translation() + shift;
                c.set_translation(t);
            }
        }
        Some(shift)
    }

    pub fn step(&mut self) {
        self.step_hooked(&());
    }

    /// a step with contact hooks (matter/mod.rs: what a blow does to what it strikes)
    pub fn step_hooked(&mut self, hooks: &dyn PhysicsHooks) {
        self.ev.clear();
        // (gravity as tuned: tune.rs world.gravity)
        self.w.gravity = Vector::new(0.0, -crate::tune::get(crate::tune::T::Gravity), 0.0);
        self.w.step_with_events(hooks, &self.ev);
        self.time += DT as f64;
    }
}
