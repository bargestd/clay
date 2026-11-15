// The world: Rapier's sets and pipeline at a fixed step, the things in it as items (what a page draws and a game
// addresses), the joints that can break, what happened in a step (impacts, touches, breaks) and the snapshot the page
// reads. Nothing here knows about creatures or vehicles; they own items and joints like anyone else (sim.rs runs them
// round the step).
//
// Cost: the step is Rapier's; after it, one pass over the joints that can break and over the step's contact events
// (both bounded), and the snapshot is written once per tick, not per step, for the items in use. Nothing is allocated
// per step once the buffers have their capacity.
use crate::material;
use rapier3d::prelude::*;
use std::sync::Mutex;

pub const DT: f32 = 1.0 / 120.0;

// ---- collision groups: what a collider is (member) and what it meets (filter); both sides must agree. Zero is never
// used as "everything": Rapier reads an empty filter as touching nothing.
pub const G_STATIC: u32 = 1;
pub const G_PROP: u32 = 2;
pub const G_CREATURE: u32 = 4;
pub const G_VEHICLE: u32 = 8;
pub const G_DEBRIS: u32 = 16;
pub const G_SENSOR: u32 = 32;
pub const G_ALL: u32 = 0xffff;

#[inline]
pub fn groups(member: u32, filter: u32) -> InteractionGroups {
    InteractionGroups::new(Group::from_bits_truncate(member), Group::from_bits_truncate(filter), InteractionTestMode::And)
}

// ---- what an item is
pub const K_STATIC: u8 = 1;
pub const K_PROP: u8 = 2;
/// a part of a creature's body
pub const K_PART: u8 = 3;
/// a vehicle's chassis or one of its crumple zones
pub const K_VEHICLE: u8 = 4;
/// drawn where its owner puts it, no body (a ray-cast wheel)
pub const K_VIRTUAL: u8 = 5;
pub const K_DEBRIS: u8 = 6;

// ---- the primitives an item is drawn with (dims as the shape takes them)
/// half extents x, y, z
pub const P_BOX: u8 = 0;
/// radius
pub const P_SPHERE: u8 = 1;
/// half the length of the straight part (along local y), radius
pub const P_CAPSULE: u8 = 2;
/// half height (along local y), radius
pub const P_CYLINDER: u8 = 3;
/// half extents x, y, z, then the rounding radius
pub const P_ROUNDBOX: u8 = 4;
/// a plane without end, solid below its local origin, facing its local +y: a floor (no dims). A floor as a box 800 m
/// across gave a foot a contact 9 cm deep out of nowhere (box against box with one face that wide, the foot first in
/// the pair) and threw the body 4 m into the air
pub const P_PLANE: u8 = 5;

// ---- owners, in a collider's user data
pub const O_NONE: u8 = 0;
pub const O_CREATURE: u8 = 1;
pub const O_VEHICLE: u8 = 2;
pub const NONE: u32 = u32::MAX;

/// A collider's user data: its item (low 32 bits), the owner's kind and index (+1, so 0 is none), the part within the
/// owner, and the part's self-collision class (two parts of one creature touch only when their classes differ).
#[inline]
pub fn udata(item: u32, okind: u8, owner: u32, part: u8, class: u8) -> u128 {
    let o = if owner == NONE { 0u128 } else { owner as u128 + 1 };
    (item as u128) | (o << 32) | ((okind as u128) << 56) | ((part as u128) << 64) | ((class as u128) << 72)
}
#[inline]
pub fn ud_item(u: u128) -> u32 {
    u as u32
}
#[inline]
pub fn ud_owner(u: u128) -> u32 {
    let o = ((u >> 32) & 0xff_ffff) as u32;
    if o == 0 { NONE } else { o - 1 }
}
#[inline]
pub fn ud_okind(u: u128) -> u8 {
    (u >> 56) as u8
}
#[inline]
pub fn ud_part(u: u128) -> u8 {
    (u >> 64) as u8
}
#[inline]
pub fn ud_class(u: u128) -> u8 {
    (u >> 72) as u8
}
/// a part that touches nothing of its own creature for now (a standing person's arms against their sides: contacts
/// that hold nothing up and were a third of a standing person's solver work)
pub const UD_QUIET: u128 = 1 << 80;
/// a rider's part: the vehicle it rides, + 1 (0: none), in bits 96 to 119. It does not touch that vehicle while it
/// rides (ride.rs: the holds place it; a thigh against the tank only fought them)
pub const UD_RIDES_SHIFT: u32 = 96;
pub const UD_RIDES: u128 = 0xff_ffff << UD_RIDES_SHIFT;
#[inline]
pub fn ud_rides(u: u128) -> u32 {
    ((u & UD_RIDES) >> UD_RIDES_SHIFT) as u32
}

#[derive(Clone, Copy, Debug)]
pub struct Prim {
    pub shape: u8,
    pub dims: [f32; 4],
    /// where it sits in its item's frame
    pub local: Pose,
    /// a colour hint for the page (0: the item's material decides)
    pub tint: u8,
}

pub struct Item {
    /// RigidBodyHandle::invalid() for a virtual item
    pub body: RigidBodyHandle,
    pub kind: u8,
    pub material: u8,
    pub okind: u8,
    pub owner: u32,
    pub part: u8,
    /// bumped each time the slot is reused, so the page never draws a new item with an old one's shape
    pub gen: u8,
    pub alive: bool,
    /// a virtual item's pose (its owner writes it every step)
    pub pose: Pose,
    pub prims: Vec<Prim>,
}

pub struct JointRec {
    pub handle: ImpulseJointHandle,
    pub a: u32,
    pub b: u32,
    /// N and N m it takes to break (f32::INFINITY: it never does)
    pub break_force: f32,
    pub break_torque: f32,
    pub alive: bool,
}

// ---- events the page and the game read (EV_REC floats each)
pub const EV_REC: usize = 12;
/// a hit: items a and b, the impulse (N s), where, the normal from a to b, the speed change of the lighter body (m/s)
pub const EV_IMPACT: f32 = 1.0;
/// a joint broke: joint, items a and b, the force (N), its torque (N m)
pub const EV_BREAK: f32 = 2.0;
/// an item was removed by the simulation itself (not by a command)
pub const EV_REMOVED: f32 = 3.0;
/// an item was added by the simulation itself (debris, a part come loose): describe it
pub const EV_ADDED: f32 = 4.0;
const EV_CAP: usize = 1024;

/// a hit is told when the lighter body's speed changed by at least this in the step (m/s)
pub const IMPACT_DV: f32 = 0.35;

// ---- the snapshot: a header, then each item slot in use
pub const SNAP_HEAD: usize = 8;
pub const ITEM_REC: usize = 8;
/// header: [time (s), steps, slots in use, layout changes, ...]
pub const H_TIME: usize = 0;
pub const H_STEPS: usize = 1;
pub const H_SLOTS: usize = 2;
pub const H_LAYOUT: usize = 3;

#[derive(Clone, Copy, Debug)]
pub struct Contact {
    pub a: ColliderHandle,
    pub b: ColliderHandle,
    /// the pair's total force this step (N)
    pub force: f32,
    pub point: Vector,
    pub normal: Vector,
}

#[derive(Clone, Copy, Debug)]
pub struct Touch {
    pub a: ColliderHandle,
    pub b: ColliderHandle,
    pub started: bool,
}

const CONTACT_CAP: usize = 512;
const TOUCH_CAP: usize = 256;

/// What a step reported (Rapier wants a handler it could share between threads; here one thread uses it, so the locks
/// never wait).
pub struct StepEvents {
    pub contacts: Mutex<Vec<Contact>>,
    pub touches: Mutex<Vec<Touch>>,
}

impl StepEvents {
    fn new() -> Self {
        StepEvents { contacts: Mutex::new(Vec::with_capacity(CONTACT_CAP)), touches: Mutex::new(Vec::with_capacity(TOUCH_CAP)) }
    }
    fn clear(&self) {
        self.contacts.lock().unwrap().clear();
        self.touches.lock().unwrap().clear();
    }
}

impl EventHandler for StepEvents {
    fn handle_collision_event(&self, _b: &RigidBodySet, _c: &ColliderSet, event: CollisionEvent, _p: Option<&ContactPair>) {
        let mut t = self.touches.lock().unwrap();
        if t.len() < TOUCH_CAP {
            t.push(Touch { a: event.collider1(), b: event.collider2(), started: event.started() });
        }
    }
    fn handle_contact_force_event(&self, _dt: Real, _b: &RigidBodySet, c: &ColliderSet, pair: &ContactPair, force: Real) {
        let mut h = self.contacts.lock().unwrap();
        if h.len() >= CONTACT_CAP {
            return;
        }
        let (mut point, mut normal, mut best) = (Vector::ZERO, Vector::Y, -1.0f32);
        if let Some(c1) = c.get(pair.collider1) {
            for m in pair.manifolds() {
                for p in &m.points {
                    if p.data.impulse > best {
                        best = p.data.impulse;
                        point = c1.position().transform_point(p.local_p1);
                        normal = m.data.normal;
                    }
                }
            }
        }
        h.push(Contact { a: pair.collider1, b: pair.collider2, force, point, normal });
    }
    fn handle_soft_body_tear_event(&self, _s: &SoftBodySet, _e: &SoftBodyTearEvent) {}
}

/// The contact filter: two colliders of one owner meet only when they are parts of a creature of different classes
/// (an arm and the chest, the two legs); a vehicle's own pieces never meet each other; a rider's parts and the vehicle it
/// rides do not meet while it rides.
pub struct Hooks;

impl PhysicsHooks for Hooks {
    fn filter_contact_pair(&self, ctx: &PairFilterContext) -> Option<SolverFlags> {
        let (Some(a), Some(b)) = (ctx.colliders.get(ctx.collider1), ctx.colliders.get(ctx.collider2)) else {
            return Some(SolverFlags::COMPUTE_RIGID_IMPULSES);
        };
        let (ua, ub) = (a.user_data, b.user_data);
        let (oa, ob) = (ud_owner(ua), ud_owner(ub));
        let (ra, rb) = (ud_rides(ua), ud_rides(ub));
        if (ra != 0 && ud_okind(ub) == O_VEHICLE && ra == ob.wrapping_add(1)) || (rb != 0 && ud_okind(ua) == O_VEHICLE && rb == oa.wrapping_add(1)) {
            return None;
        }
        if oa != NONE && oa == ob && ud_okind(ua) == ud_okind(ub) {
            if ud_okind(ua) == O_CREATURE && ud_class(ua) != ud_class(ub) && (ua | ub) & UD_QUIET == 0 {
                return Some(SolverFlags::COMPUTE_RIGID_IMPULSES);
            }
            return None;
        }
        Some(SolverFlags::COMPUTE_RIGID_IMPULSES)
    }
}

pub struct World {
    pub w: PhysicsWorld,
    pub time: f64,
    pub steps: u64,
    pub items: Vec<Item>,
    free: Vec<u32>,
    pub joints: Vec<JointRec>,
    free_joints: Vec<u32>,
    pub ev: StepEvents,
    hooks: Hooks,
    /// events since the page last read them (EV_REC floats each), and how many were dropped for want of room
    pub out: Vec<f32>,
    pub dropped: u32,
    pub snap: Vec<f32>,
    /// bumped whenever an item is added or removed
    pub layout: u32,
    /// the grab (a kinematic anchor and the joint to the grabbed body)
    grab: Option<(RigidBodyHandle, ImpulseJointHandle)>,
    pub gravity: f32,
    /// creatures made from now on are solved as one body each (the vendored Rapier's articulations, docs/plan.md D13)
    /// rather than joint by joint
    pub whole_bodies: bool,
    /// contact pairs' force last step (key, N, step), direct-mapped, for telling a hit from a steady load
    pairs: Vec<(u64, f32, u64)>,
}

const PAIR_BITS: u32 = 10;
const PAIR_WAYS: usize = 4;

impl World {
    pub fn new(max_items: usize) -> World {
        let mut w = PhysicsWorld::new();
        w.integration_parameters.dt = DT;
        // (stiff muscle and joint assemblies converge much better warm-started; four substeps at 120 Hz)
        w.integration_parameters.warmstart_joints = true;
        w.integration_parameters.num_solver_iterations = 4;
        World {
            w,
            time: 0.0,
            steps: 0,
            items: Vec::with_capacity(max_items),
            free: Vec::new(),
            joints: Vec::with_capacity(256),
            free_joints: Vec::new(),
            ev: StepEvents::new(),
            hooks: Hooks,
            out: Vec::with_capacity(EV_CAP * EV_REC),
            dropped: 0,
            snap: vec![0.0; SNAP_HEAD + max_items * ITEM_REC],
            layout: 0,
            grab: None,
            gravity: 9.81,
            whole_bodies: true,
            pairs: vec![(u64::MAX, 0.0, 0); 1 << PAIR_BITS],
        }
    }

    pub fn max_items(&self) -> usize {
        (self.snap.len() - SNAP_HEAD) / ITEM_REC
    }

    /// A new item in a free slot (None when the world is full).
    pub fn add_item(&mut self, body: RigidBodyHandle, kind: u8, material: u8, prims: Vec<Prim>) -> Option<u32> {
        let id = if let Some(id) = self.free.pop() {
            let it = &mut self.items[id as usize];
            it.gen = it.gen.wrapping_add(1) & 15;
            it.body = body;
            it.kind = kind;
            it.material = material;
            it.okind = O_NONE;
            it.owner = NONE;
            it.part = 0;
            it.alive = true;
            it.pose = Pose::IDENTITY;
            it.prims = prims;
            id
        } else {
            if self.items.len() >= self.max_items() {
                return None;
            }
            self.items.push(Item { body, kind, material, okind: O_NONE, owner: NONE, part: 0, gen: 0, alive: true, pose: Pose::IDENTITY, prims });
            (self.items.len() - 1) as u32
        };
        self.layout = self.layout.wrapping_add(1);
        Some(id)
    }

    /// Takes an item away with its body (and the body's colliders and joints).
    pub fn remove_item(&mut self, id: u32) {
        let Some(it) = self.items.get_mut(id as usize) else { return };
        if !it.alive {
            return;
        }
        it.alive = false;
        it.prims.clear();
        let body = it.body;
        it.body = RigidBodyHandle::invalid();
        if body != RigidBodyHandle::invalid() {
            if let Some((anchor, _)) = self.grab {
                if self.grabbed_body() == Some(body) {
                    self.w.remove_body(anchor);
                    self.grab = None;
                }
            }
            self.w.remove_body(body);
        }
        // (joints of the body went with it)
        for j in self.joints.iter_mut() {
            if j.alive && (j.a == id || j.b == id) {
                j.alive = false;
            }
        }
        self.free.push(id);
        self.layout = self.layout.wrapping_add(1);
    }

    /// Everything taken away: items, joints, the grab; the clock goes on.
    pub fn clear(&mut self) {
        self.release();
        for i in 0..self.items.len() {
            self.remove_item(i as u32);
        }
        for j in 0..self.joints.len() {
            self.remove_joint(j as u32);
        }
        self.out.clear();
    }

    pub fn item_body(&self, id: u32) -> Option<RigidBodyHandle> {
        let it = self.items.get(id as usize)?;
        (it.alive && it.body != RigidBodyHandle::invalid()).then_some(it.body)
    }

    pub fn item_of_collider(&self, c: ColliderHandle) -> u32 {
        self.w.colliders.get(c).map_or(NONE, |c| ud_item(c.user_data))
    }

    /// A joint the world watches (and breaks when it is pulled harder than it can take).
    pub fn add_joint(&mut self, a: u32, b: u32, joint: impl Into<GenericJoint>, break_force: f32, break_torque: f32) -> Option<u32> {
        let (ba, bb) = (self.item_body(a)?, self.item_body(b)?);
        let handle = self.w.impulse_joints.insert(ba, bb, joint, true);
        let rec = JointRec { handle, a, b, break_force, break_torque, alive: true };
        Some(if let Some(i) = self.free_joints.pop() {
            self.joints[i as usize] = rec;
            i
        } else {
            self.joints.push(rec);
            (self.joints.len() - 1) as u32
        })
    }

    pub fn remove_joint(&mut self, j: u32) {
        let Some(rec) = self.joints.get_mut(j as usize) else { return };
        if rec.alive {
            rec.alive = false;
            self.w.impulse_joints.remove(rec.handle, true);
            self.free_joints.push(j);
        }
    }

    /// An event for the page and the game (dropped, and counted, once the buffer is full).
    #[inline]
    pub fn emit(&mut self, rec: [f32; EV_REC]) {
        if self.out.len() + EV_REC <= EV_CAP * EV_REC {
            self.out.extend_from_slice(&rec);
        } else {
            self.dropped += 1;
        }
    }

    /// Rapier's step (with the contact filter and the event handler), then the joints that break.
    pub fn step_physics(&mut self) {
        self.ev.clear();
        self.w.gravity = Vector::new(0.0, -self.gravity, 0.0);
        self.w.step_with_events(&self.hooks, &self.ev);
        self.time += DT as f64;
        self.steps += 1;
        self.breaks();
        self.impacts();
    }

    fn breaks(&mut self) {
        let inv_dt = 1.0 / DT;
        for i in 0..self.joints.len() {
            let rec = &self.joints[i];
            if !rec.alive || (rec.break_force == f32::INFINITY && rec.break_torque == f32::INFINITY) {
                continue;
            }
            let Some(j) = self.w.impulse_joints.get(rec.handle) else { continue };
            let im = j.impulses;
            let f = (im[0] * im[0] + im[1] * im[1] + im[2] * im[2]).sqrt() * inv_dt;
            let t = (im[3] * im[3] + im[4] * im[4] + im[5] * im[5]).sqrt() * inv_dt;
            if f > rec.break_force || t > rec.break_torque {
                let (a, b) = (rec.a, rec.b);
                self.remove_joint(i as u32);
                self.emit([EV_BREAK, i as f32, a as f32, b as f32, f, t, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0]);
            }
        }
    }

    /// The step's hard contacts as impact events: told when the lighter body's speed changed enough and the pair pushed
    /// at least twice as hard as it did the step before (a stack's steady load is not a hit).
    fn impacts(&mut self) {
        let contacts = std::mem::take(&mut *self.ev.contacts.lock().unwrap());
        for c in contacts.iter() {
            let (Some(ca), Some(cb)) = (self.w.colliders.get(c.a), self.w.colliders.get(c.b)) else { continue };
            let impulse = c.force * DT;
            let mass_of = |col: &Collider| col.parent().and_then(|p| self.w.bodies.get(p)).filter(|b| b.is_dynamic()).map(|b| b.mass());
            let light = match (mass_of(ca), mass_of(cb)) {
                (Some(a), Some(b)) => a.min(b),
                (Some(a), None) | (None, Some(a)) => a,
                _ => continue,
            };
            // (the pair's force last step, from a table keyed by the two colliders, four ways to a key: two pairs
            // that met in one slot used to evict each other every step, so each step's steady load read as a new blow:
            // a standing person's feet, after the world was cleared and their colliders' numbers came round again)
            let key = ((c.a.into_raw_parts().0 as u64) << 32) | c.b.into_raw_parts().0 as u64;
            let base = (key.wrapping_mul(0x9E37_79B9_7F4A_7C15) >> (64 - PAIR_BITS)) as usize;
            let mask = (1usize << PAIR_BITS) - 1;
            let (mut slot, mut prev, mut oldest) = (usize::MAX, 0.0f32, u64::MAX);
            for w in 0..PAIR_WAYS {
                let i = (base + w) & mask;
                let (k, f, s) = self.pairs[i];
                if k == key {
                    slot = i;
                    if s + 1 == self.steps {
                        prev = f;
                    }
                    break;
                }
                // (else the stalest of the four goes)
                if s < oldest || k == u64::MAX {
                    oldest = if k == u64::MAX { 0 } else { s };
                    slot = i;
                }
            }
            self.pairs[slot] = (key, c.force, self.steps);
            let dv = impulse / light.max(1e-3);
            if dv >= IMPACT_DV && c.force >= 2.0 * prev {
                let (a, b) = (ud_item(ca.user_data), ud_item(cb.user_data));
                self.emit([EV_IMPACT, a as f32, b as f32, impulse, c.point.x, c.point.y, c.point.z, c.normal.x, c.normal.y, c.normal.z, dv, 0.0]);
            }
        }
        // (the vector back, with its capacity)
        let mut back = contacts;
        back.clear();
        *self.ev.contacts.lock().unwrap() = back;
    }

    /// The snapshot: each slot in use, its state (1 alive, 2 asleep, plus its generation x 16) and pose.
    pub fn write_snapshot(&mut self) {
        let n = self.items.len();
        self.snap[H_TIME] = self.time as f32;
        self.snap[H_STEPS] = self.steps as f32;
        self.snap[H_SLOTS] = n as f32;
        self.snap[H_LAYOUT] = self.layout as f32;
        for (i, it) in self.items.iter().enumerate() {
            let o = SNAP_HEAD + i * ITEM_REC;
            if !it.alive {
                self.snap[o] = 0.0;
                continue;
            }
            let (pose, asleep) = if it.body == RigidBodyHandle::invalid() {
                (it.pose, false)
            } else if let Some(b) = self.w.bodies.get(it.body) {
                (*b.position(), b.is_sleeping())
            } else {
                (it.pose, false)
            };
            let state = if asleep { 2.0 } else { 1.0 };
            let (t, q) = (pose.translation, pose.rotation);
            self.snap[o..o + ITEM_REC].copy_from_slice(&[state + (it.gen as f32) * 16.0, t.x, t.y, t.z, q.x, q.y, q.z, q.w]);
        }
    }

    // ---- the grab: a kinematic anchor the page moves, joined by a stiff, force-capped spring to a point of a body
    fn grabbed_body(&self) -> Option<RigidBodyHandle> {
        let (_, j) = self.grab?;
        self.w.impulse_joints.get(j).map(|j| j.body2())
    }

    /// Takes hold of an item at a world point; `strength` caps the pull at that many times the body's weight.
    pub fn grab(&mut self, item: u32, at: Vector, strength: f32) -> bool {
        self.release();
        let Some(bh) = self.item_body(item) else { return false };
        let (local, mass) = {
            let b = &self.w.bodies[bh];
            if !b.is_dynamic() {
                return false;
            }
            (b.position().inverse_transform_point(at), b.mass())
        };
        let anchor = self.w.insert_body(RigidBodyBuilder::kinematic_position_based().translation(at));
        // (about 4 Hz for the body's own mass, damped critically, and no more than `strength` times its weight)
        let w0 = std::f32::consts::TAU * 4.0;
        let (k, c, cap) = (mass * w0 * w0, 2.0 * mass * w0, mass * 9.81 * strength.max(0.5));
        let mut j = GenericJointBuilder::new(JointAxesMask::empty()).local_anchor1(Vector::ZERO).local_anchor2(local).contacts_enabled(false);
        for ax in [JointAxis::LinX, JointAxis::LinY, JointAxis::LinZ] {
            j = j.motor_model(ax, MotorModel::ForceBased).motor_position(ax, 0.0, k, c).motor_max_force(ax, cap);
        }
        let jh = self.w.impulse_joints.insert(anchor, bh, j.build(), true);
        self.grab = Some((anchor, jh));
        true
    }

    pub fn grab_move(&mut self, to: Vector) {
        if let Some((anchor, _)) = self.grab {
            if let Some(b) = self.w.bodies.get_mut(anchor) {
                b.set_next_kinematic_position(Pose::from_translation(to));
            }
        }
    }

    pub fn release(&mut self) {
        if let Some((anchor, _)) = self.grab.take() {
            self.w.remove_body(anchor);
        }
    }

    /// The height of the ground (anything fixed, a prop or a vehicle) at (x, z), from 50 m up; None where there is none.
    pub fn ground_at(&self, x: f32, z: f32) -> Option<f32> {
        let filter = QueryFilter::default().groups(groups(G_ALL, G_STATIC | G_PROP | G_VEHICLE));
        let ray = Ray::new(Vector::new(x, 50.0, z), Vector::NEG_Y);
        self.w.cast_ray_and_get_normal(&ray, 100.0, true, filter).map(|(_, h)| 50.0 - h.time_of_impact)
    }

    /// The first item a ray meets, where, and the surface's normal.
    pub fn pick(&self, from: Vector, dir: Vector, max: f32) -> Option<(u32, Vector, Vector)> {
        let ray = Ray::new(from, dir.normalize_or_zero());
        let (c, hit) = self.w.cast_ray_and_get_normal(&ray, max, true, QueryFilter::default())?;
        Some((self.item_of_collider(c), ray.point_at(hit.time_of_impact), hit.normal))
    }
}

/// A collider for a primitive (the same shape the page draws).
pub fn collider_for(p: &Prim) -> ColliderBuilder {
    let d = p.dims;
    let b = match p.shape {
        P_SPHERE => ColliderBuilder::ball(d[0]),
        P_CAPSULE => ColliderBuilder::capsule_y(d[0], d[1]),
        P_CYLINDER => ColliderBuilder::cylinder(d[0], d[1]),
        P_ROUNDBOX => ColliderBuilder::round_cuboid((d[0] - d[3]).max(0.001), (d[1] - d[3]).max(0.001), (d[2] - d[3]).max(0.001), d[3]),
        P_PLANE => ColliderBuilder::new(SharedShape::halfspace(Vector::Y)),
        _ => ColliderBuilder::cuboid(d[0], d[1], d[2]),
    };
    b.position(p.local)
}

/// A collider made of `material`, filed under `item` (and its owner), meeting what `filter` says.
pub fn finish(b: ColliderBuilder, material: u8, user: u128, member: u32, filter: u32) -> ColliderBuilder {
    let m = material::get(material);
    b.density(m.density)
        .friction(m.friction)
        .friction_combine_rule(CoefficientCombineRule::Min)
        .restitution(m.restitution)
        .restitution_combine_rule(CoefficientCombineRule::Max)
        .user_data(user)
        .collision_groups(groups(member, filter))
}
