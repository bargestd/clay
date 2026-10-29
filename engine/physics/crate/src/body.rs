// Loose things and fixed scenery: a body made of primitives and a material, joints between items that break when pulled
// too hard, pushes, and explosions. Creatures and vehicles build their parts with the same calls.
use crate::world::*;
use rapier3d::prelude::*;

pub struct BodyDesc {
    pub prims: Vec<Prim>,
    pub material: u8,
    pub pos: Vector,
    pub rot: Rotation,
    pub linvel: Vector,
    pub angvel: Vector,
    /// kg (0: from the material's density and the shapes' volume)
    pub mass: f32,
    /// fixed in place (scenery) rather than dynamic
    pub fixed: bool,
    /// swept against fast collisions (projectiles)
    pub ccd: bool,
    pub kind: u8,
    pub linear_damping: f32,
    pub angular_damping: f32,
}

impl Default for BodyDesc {
    fn default() -> Self {
        BodyDesc {
            prims: Vec::new(),
            material: crate::material::DEFAULT,
            pos: Vector::ZERO,
            rot: Rotation::IDENTITY,
            linvel: Vector::ZERO,
            angvel: Vector::ZERO,
            mass: 0.0,
            fixed: false,
            ccd: false,
            kind: K_PROP,
            linear_damping: 0.0,
            angular_damping: 0.05,
        }
    }
}

/// A body of primitives (one collider each); its item id.
pub fn spawn(world: &mut World, d: BodyDesc) -> Option<u32> {
    let rb = if d.fixed { RigidBodyBuilder::fixed() } else { RigidBodyBuilder::dynamic() }
        .pose(Pose::from_parts(d.pos, d.rot))
        .linvel(d.linvel)
        .angvel(d.angvel)
        .linear_damping(d.linear_damping)
        .angular_damping(d.angular_damping)
        .ccd_enabled(d.ccd)
        .build();
    let bh = world.w.bodies.insert(rb);
    let prims = d.prims.clone();
    let Some(id) = world.add_item(bh, if d.fixed { K_STATIC } else { d.kind }, d.material, prims) else {
        world.w.remove_body(bh);
        return None;
    };
    let (member, filter) = if d.fixed { (G_STATIC, G_ALL & !G_STATIC) } else if d.kind == K_DEBRIS { (G_DEBRIS, G_ALL) } else { (G_PROP, G_ALL) };
    let user = udata(id, O_NONE, NONE, 0, 0);
    for p in &d.prims {
        let mut c = finish(collider_for(p), d.material, user, member, filter);
        if !d.fixed {
            c = c.active_events(ActiveEvents::CONTACT_FORCE_EVENTS);
        }
        world.w.colliders.insert_with_parent(c.build(), bh, &mut world.w.bodies);
    }
    if !d.fixed {
        set_mass_and_events(world, bh, d.mass);
    }
    Some(id)
}

/// Scales the body's colliders to `mass` (when given) and sets their contact-force threshold to a few times its weight,
/// so a body at rest reports nothing and a hit does.
pub fn set_mass_and_events(world: &mut World, bh: RigidBodyHandle, mass: f32) {
    let colliders: Vec<ColliderHandle> = world.w.bodies[bh].colliders().to_vec();
    let mut have = 0.0;
    for &c in &colliders {
        have += world.w.colliders[c].mass();
    }
    if mass > 0.0 && have > 0.0 {
        let k = mass / have;
        for &c in &colliders {
            let col = &mut world.w.colliders[c];
            let d = col.density();
            col.set_density(d * k);
        }
    }
    let m = if mass > 0.0 { mass } else { have };
    for &c in &colliders {
        world.w.colliders[c].set_contact_force_event_threshold(2.5 * m * 9.81);
    }
    let b = &mut world.w.bodies[bh];
    b.recompute_mass_properties_from_colliders(&world.w.colliders);
}

/// One primitive at the body's origin.
pub fn prim(shape: u8, dims: [f32; 4]) -> Prim {
    Prim { shape, dims, local: Pose::IDENTITY, tint: 0 }
}

pub fn prim_at(shape: u8, dims: [f32; 4], at: Vector, rot: Rotation) -> Prim {
    Prim { shape, dims, local: Pose::from_parts(at, rot), tint: 0 }
}

/// The ground: a slab whose top is at y = 0, `half` metres each way.
/// (`half` is kept for the callers; the floor is a plane without end, P_PLANE)
pub fn ground(world: &mut World, half: f32, material: u8) -> Option<u32> {
    let _ = half;
    spawn(world, BodyDesc { prims: vec![prim_at(P_PLANE, [0.0; 4], Vector::ZERO, Rotation::IDENTITY)], material, fixed: true, ..Default::default() })
}

/// A push: an impulse (N s) at a world point.
pub fn impulse(world: &mut World, item: u32, j: Vector, at: Vector) {
    if let Some(bh) = world.item_body(item) {
        if let Some(b) = world.w.bodies.get_mut(bh) {
            b.apply_impulse_at_point(j, at, true);
        }
    }
}

/// A change of speed (m/s) for the whole item, whatever its mass (endorphin's force events are these).
pub fn kick(world: &mut World, item: u32, dv: Vector) {
    if let Some(bh) = world.item_body(item) {
        if let Some(b) = world.w.bodies.get_mut(bh) {
            let v = b.linvel() + dv;
            b.set_linvel(v, true);
        }
    }
}

/// An explosion at `at`: every dynamic body within `radius` is thrown outwards and a little up, by `power` N s at the
/// centre falling off with the square of the distance, its speed change capped at 60 m/s; applied a little off its
/// centre of mass towards the blast, so it spins too. Returns how many bodies it moved.
pub fn explode(world: &mut World, at: Vector, radius: f32, power: f32) -> u32 {
    let mut n = 0;
    for i in 0..world.items.len() {
        let Some(bh) = world.item_body(i as u32) else { continue };
        let b = &mut world.w.bodies[bh];
        if !b.is_dynamic() {
            continue;
        }
        let c = b.center_of_mass();
        let d = c - at;
        let dist = d.length();
        if dist >= radius {
            continue;
        }
        let f = (1.0 - dist / radius).powi(2);
        let dir = (d / dist.max(0.05) + Vector::new(0.0, 0.35, 0.0)).normalize_or_zero();
        let j = (power * f).min(60.0 * b.mass());
        let off = -dir * 0.1;
        b.apply_impulse_at_point(dir * j, c + off, true);
        n += 1;
    }
    n
}

pub const J_FIXED: u8 = 0;
/// free about the axis (limits in radians)
pub const J_HINGE: u8 = 1;
/// free to turn every way
pub const J_BALL: u8 = 2;
/// free along the axis (limits in metres)
pub const J_SLIDER: u8 = 3;
/// no further apart than the limit's upper value
pub const J_ROPE: u8 = 4;

/// A joint between two items at a world point, about or along a world axis; it breaks past `break_force` (N) or
/// `break_torque` (N m). Its index (None when either item has no body).
#[allow(clippy::too_many_arguments)]
pub fn joint(world: &mut World, kind: u8, a: u32, b: u32, at: Vector, axis: Vector, limits: [f32; 2], break_force: f32, break_torque: f32) -> Option<u32> {
    let (ba, bb) = (world.item_body(a)?, world.item_body(b)?);
    let pa = *world.w.bodies[ba].position();
    let pb = *world.w.bodies[bb].position();
    // the joint's frame: x along the axis, at the point
    let ax = axis.normalize_or(Vector::X);
    let frame = Pose::from_parts(at, Rotation::from_rotation_arc(Vector::X, ax));
    let f1 = pa.inverse() * frame;
    let f2 = pb.inverse() * frame;
    let mut j = match kind {
        J_FIXED => GenericJointBuilder::new(JointAxesMask::LOCKED_FIXED_AXES),
        J_HINGE => GenericJointBuilder::new(JointAxesMask::LOCKED_REVOLUTE_AXES),
        J_BALL => GenericJointBuilder::new(JointAxesMask::LOCKED_SPHERICAL_AXES),
        J_SLIDER => GenericJointBuilder::new(JointAxesMask::LOCKED_PRISMATIC_AXES),
        _ => {
            let len = limits[1].max(0.0);
            let rope = RopeJointBuilder::new(len).local_anchor1(f1.translation).local_anchor2(f2.translation).build();
            return world.add_joint(a, b, rope, break_force, break_torque);
        }
    }
    .local_frame1(f1)
    .local_frame2(f2)
    .contacts_enabled(false);
    if limits[0] < limits[1] {
        if kind == J_HINGE {
            j = j.limits(JointAxis::AngX, limits);
        } else if kind == J_SLIDER {
            j = j.limits(JointAxis::LinX, limits);
        }
    }
    world.add_joint(a, b, j.build(), break_force, break_torque)
}
