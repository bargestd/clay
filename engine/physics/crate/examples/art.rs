// The whole-body solve (the vendored Rapier's articulations) on cases with known answers, against Rapier's own rows:
// two boxes on a ball joint in zero gravity, the joint's motors holding it (a push on one carries both away as one
// rigid body: momentum kept, no turn at the joint, the anchors together); then the motors capped low (the joint gives);
// then the same with three solver passes a substep (the cap bounds a substep's sum, not each pass's); then a chain of
// five hanging under gravity, held straight by motors.
//   cargo run --release --offline --example art
use rapier3d::prelude::*;

fn world(gravity: Vector) -> (RigidBodySet, ColliderSet, ImpulseJointSet, MultibodyJointSet, PhysicsPipeline, IslandManager, DefaultBroadPhase, NarrowPhase, CCDSolver, IntegrationParameters, Vector) {
    let mut ip = IntegrationParameters::default();
    ip.dt = 1.0 / 120.0;
    ip.warmstart_joints = true;
    (RigidBodySet::new(), ColliderSet::new(), ImpulseJointSet::new(), MultibodyJointSet::new(), PhysicsPipeline::new(), IslandManager::new(), DefaultBroadPhase::new(), NarrowPhase::new(), CCDSolver::new(), ip, gravity)
}

fn chain(n: usize, whole: bool, cap: f32, gravity: Vector, push: Option<Vector>, twist: Option<Vector>, steps: usize, label: &str) {
    chain_passes(n, whole, cap, gravity, push, twist, steps, label, 1);
}

#[allow(clippy::too_many_arguments)]
fn chain_passes(n: usize, whole: bool, cap: f32, gravity: Vector, push: Option<Vector>, twist: Option<Vector>, steps: usize, label: &str, passes: usize) {
    let (mut bodies, mut colliders, mut joints, mut mb, mut pipe, mut islands, mut bp, mut np, mut ccd, mut ip, g) = world(gravity);
    ip.num_internal_pgs_iterations = passes;
    let len = 0.4;
    let mut hs = Vec::new();
    for k in 0..n {
        let rb = RigidBodyBuilder::dynamic().translation(Vector::new(0.0, 10.0 - k as f32 * len, 0.0)).build();
        let h = bodies.insert(rb);
        colliders.insert_with_parent(ColliderBuilder::cuboid(0.05, len * 0.5, 0.05).density(1000.0).build(), h, &mut bodies);
        hs.push(h);
    }
    for k in 1..n {
        let mut j = GenericJointBuilder::new(JointAxesMask::LIN_AXES)
            .local_anchor1(Vector::new(0.0, -len * 0.5, 0.0))
            .local_anchor2(Vector::new(0.0, len * 0.5, 0.0))
            .contacts_enabled(false);
        for ax in [JointAxis::AngX, JointAxis::AngY, JointAxis::AngZ] {
            j = j.motor_model(ax, MotorModel::ForceBased).motor_velocity(ax, 0.0, 1.0e5).motor_max_force(ax, cap);
        }
        if whole {
            j = j.articulation(1);
        }
        joints.insert(hs[k - 1], hs[k], j.build(), true);
    }
    if let Some(j) = push {
        bodies[hs[n - 1]].apply_impulse(j, true);
    }
    if let Some(t) = twist {
        bodies[hs[n - 1]].apply_torque_impulse(t, true);
    }
    let p0: Vector = hs.iter().map(|&h| bodies[h].linvel() * bodies[h].mass()).sum();
    let mut soft = SoftBodySet::new();
    for _ in 0..steps {
        pipe.step(g, &ip, &mut islands, &mut bp, &mut np, &mut bodies, &mut colliders, &mut joints, &mut mb, &mut soft, &mut ccd, &(), &());
    }
    let p1: Vector = hs.iter().map(|&h| bodies[h].linvel() * bodies[h].mass()).sum();
    // the joints: anchor gaps and relative spins
    let (mut gap, mut spin, mut bend) = (0.0f32, 0.0f32, 0.0f32);
    for k in 1..n {
        let (a, b) = (&bodies[hs[k - 1]], &bodies[hs[k]]);
        let pa = a.position() * Vector::new(0.0, -len * 0.5, 0.0);
        let pb = b.position() * Vector::new(0.0, len * 0.5, 0.0);
        gap = gap.max((pa - pb).length());
        spin = spin.max((b.angvel() - a.angvel()).length());
        let q = a.rotation().inverse() * *b.rotation();
        bend = bend.max(2.0 * q.xyz().length().asin());
    }
    let top = &bodies[hs[0]];
    let w0 = bodies[hs[0]].angvel();
    println!("{:<40}        top part spinning {:+.3},{:+.3},{:+.3}", "", w0.x, w0.y, w0.z);
    println!(
        "{label:<40} {}: momentum {:+.3},{:+.3},{:+.3} -> {:+.3},{:+.3},{:+.3}  anchor gap {:.2} mm  relative spin {:.3} rad/s  bend {:.1} deg  top at y {:.2}",
        if whole { "whole" } else { "rows " },
        p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, gap * 1000.0, spin, bend.to_degrees(), top.translation().y
    );
}

fn main() {
    let zero = Vector::ZERO;
    let down = Vector::new(0.0, -9.81, 0.0);
    for whole in [false, true] {
        chain(2, whole, 1.0e6, zero, Some(Vector::new(3.0, 0.0, 0.0)), None, 120, "two, pushed sideways, 1 s");
        chain(2, whole, 1.0e6, zero, None, Some(Vector::new(0.2, 0.0, 0.0)), 1, "two, end twisted, 1 step");
        chain(2, whole, 1.0e6, zero, None, Some(Vector::new(0.2, 0.0, 0.0)), 120, "two, end twisted, 1 s");
        chain(2, whole, 0.5, zero, None, Some(Vector::new(0.2, 0.0, 0.0)), 120, "two, end twisted, capped 0.5 N m, 1 s");
        chain_passes(2, whole, 0.5, zero, None, Some(Vector::new(0.2, 0.0, 0.0)), 120, "the same, three passes a substep", 3);
        chain(2, whole, 0.0, zero, None, Some(Vector::new(0.2, 0.0, 0.0)), 1, "two, end twisted, no strength, 1 step");
        chain(2, whole, 0.0, zero, None, Some(Vector::new(0.2, 0.0, 0.0)), 60, "two, end twisted, no strength, 0.5 s");
        chain(3, whole, 0.0, zero, Some(Vector::new(1.0, 0.0, 0.0)), None, 60, "three, end pushed, no strength, 0.5 s");
        chain(5, whole, 1.0e6, zero, None, Some(Vector::new(0.2, 0.0, 0.0)), 1, "five, end twisted, 1 step");
        chain(5, whole, 1.0e6, down, None, None, 240, "five falling, held straight, 2 s");
    }
}
