// (check) A dynamic body made kinematic after it was made, then moved by set_next_kinematic_position each step: does
// the vendored Rapier move it? With and without the creature's per-body settings (skip stabilisation, CCD).
//   cargo run --release --offline --example kin
use rapier3d::prelude::*;

fn run(skip: bool, ccd: bool, from_start: bool) {
    let mut w = PhysicsWorld::new();
    w.integration_parameters.dt = 1.0 / 120.0;
    let gb = w.bodies.insert(RigidBodyBuilder::fixed().build());
    w.colliders.insert_with_parent(ColliderBuilder::cuboid(50.0, 0.1, 50.0).translation(Vector::new(0.0, -0.1, 0.0)).build(), gb, &mut w.bodies);
    let rb = if from_start { RigidBodyBuilder::kinematic_position_based() } else { RigidBodyBuilder::dynamic() };
    let h = w.bodies.insert(rb.translation(Vector::new(0.0, 1.0, 0.0)).ccd_enabled(ccd).build());
    w.colliders.insert_with_parent(ColliderBuilder::ball(0.1).build(), h, &mut w.bodies);
    if skip {
        w.bodies[h].set_skip_stabilization(true);
    }
    for _ in 0..10 {
        w.step();
    }
    w.bodies[h].set_body_type(RigidBodyType::KinematicPositionBased, true);
    let y0 = w.bodies[h].translation().y;
    for k in 0..60 {
        let p = Vector::new(k as f32 * 0.01, y0, 0.0);
        w.bodies[h].set_next_kinematic_position(Pose::from_translation(p));
        w.step();
    }
    let b = &w.bodies[h];
    println!("skip {skip:5} ccd {ccd:5} kinematic from start {from_start:5}: at x {:.3} (asked 0.59), vel {:.2}", b.translation().x, b.linvel().x);
}

/// two bodies on a ball joint (an articulation or not), both made kinematic, both moved
fn jointed(art: u32, motors: bool) {
    let mut w = PhysicsWorld::new();
    w.integration_parameters.dt = 1.0 / 120.0;
    let mut hs = Vec::new();
    for k in 0..2 {
        let h = w.bodies.insert(RigidBodyBuilder::dynamic().translation(Vector::new(0.0, 2.0 - k as f32 * 0.5, 0.0)).build());
        w.colliders.insert_with_parent(ColliderBuilder::ball(0.1).build(), h, &mut w.bodies);
        hs.push(h);
    }
    let mut j = GenericJointBuilder::new(JointAxesMask::LIN_AXES).local_anchor1(Vector::new(0.0, -0.5, 0.0)).articulation(art);
    if motors {
        j = j.motor_model(JointAxis::AngX, MotorModel::ForceBased).motor_position(JointAxis::AngX, 0.0, 100.0, 10.0);
    }
    w.impulse_joints.insert(hs[0], hs[1], j.build(), true);
    w.step();
    for &h in &hs {
        w.bodies[h].set_body_type(RigidBodyType::KinematicPositionBased, true);
    }
    let y = [w.bodies[hs[0]].translation().y, w.bodies[hs[1]].translation().y];
    for k in 0..60 {
        for (i, &h) in hs.iter().enumerate() {
            w.bodies[h].set_next_kinematic_position(Pose::from_translation(Vector::new(k as f32 * 0.01, y[i], 0.0)));
        }
        w.step();
    }
    println!("jointed, articulation {art}, motors {motors:5}: at x {:.3} {:.3} (asked 0.59)", w.bodies[hs[0]].translation().x, w.bodies[hs[1]].translation().x);
}

/// a kinematic body moving at 1.2 m/s made dynamic and pushed (0, 0, 1) N s at once: its speed after the next step
fn wake(push_after: bool) {
    let mut w = PhysicsWorld::new();
    w.integration_parameters.dt = 1.0 / 120.0;
    let h = w.bodies.insert(RigidBodyBuilder::kinematic_position_based().translation(Vector::new(0.0, 5.0, 0.0)).build());
    w.colliders.insert_with_parent(ColliderBuilder::ball(0.1).density(1000.0).build(), h, &mut w.bodies);
    for k in 0..30 {
        w.bodies[h].set_next_kinematic_position(Pose::from_translation(Vector::new(k as f32 * 0.01, 5.0, 0.0)));
        w.step();
    }
    let v0 = w.bodies[h].linvel();
    let m = w.bodies[h].mass();
    w.bodies[h].set_body_type(RigidBodyType::Dynamic, true);
    let v1 = w.bodies[h].linvel();
    if !push_after {
        w.bodies[h].apply_impulse(Vector::new(0.0, 0.0, 1.0), true);
    }
    w.step();
    if push_after {
        w.bodies[h].apply_impulse(Vector::new(0.0, 0.0, 1.0), true);
        w.step();
    }
    let v2 = w.bodies[h].linvel();
    println!("woken (pushed {}): kinematic vel ({:.2} {:.2} {:.2}), after the switch ({:.2} {:.2} {:.2}), a step on ({:.2} {:.2} {:.2}); mass {m:.2}, push gives {:.2} m/s",
        if push_after { "a step later" } else { "at once" }, v0.x, v0.y, v0.z, v1.x, v1.y, v1.z, v2.x, v2.y, v2.z, 1.0 / m);
}

fn main() {
    wake(false);
    wake(true);
    for (skip, ccd, start) in [(false, false, false), (true, false, false), (false, true, false), (true, true, false), (false, false, true)] {
        run(skip, ccd, start);
    }
    for (art, motors) in [(0, false), (1, false), (0, true), (1, true)] {
        jointed(art, motors);
    }
}
