// What Rapier's joint motors do, alone: a 70 kg inverted pendulum (a 1.7 m capsule) on one ball joint over a 1 kg foot
// resting on the ground (or fixed), its three angular motors force-based and stiff, aiming upright; tipped by a few
// degrees at the start. It should stand straight up again.
//   cargo run --release --offline --example motor [-- fixed] [-- k=11600] [-- iters=4]
use engine_physics::creature::pose::{local, motor_angles};
use rapier3d::prelude::*;

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let fixed = args.iter().any(|a| a == "fixed");
    let k: f32 = args.iter().find_map(|a| a.strip_prefix("k=")).and_then(|v| v.parse().ok()).unwrap_or(11600.0);
    let iters: usize = args.iter().find_map(|a| a.strip_prefix("iters=")).and_then(|v| v.parse().ok()).unwrap_or(4);
    let mut w = PhysicsWorld::new();
    w.integration_parameters.dt = 1.0 / 120.0;
    w.integration_parameters.num_solver_iterations = iters;
    w.integration_parameters.warmstart_joints = true;
    w.insert(RigidBodyBuilder::fixed().translation(Vector::new(0.0, -0.5, 0.0)), ColliderBuilder::cuboid(10.0, 0.5, 10.0).friction(0.8));
    let foot = if fixed { RigidBodyBuilder::fixed() } else { RigidBodyBuilder::dynamic() }.translation(Vector::new(0.0, 0.034, 0.03));
    let (fb, _) = w.insert(foot, ColliderBuilder::cuboid(0.045, 0.034, 0.13).mass(1.0).friction(1.0));
    let tip = 0.06f32;
    let body = RigidBodyBuilder::dynamic().pose(Pose::from_parts(Vector::new(0.0, 0.068, 0.0), Rotation::from_rotation_x(tip)));
    let (bb, _) = w.insert(body, ColliderBuilder::capsule_from_endpoints(Vector::new(0.0, 0.2, 0.0), Vector::new(0.0, 1.5, 0.0), 0.15).mass(70.0));
    let mut j = GenericJointBuilder::new(JointAxesMask::LIN_AXES).local_anchor1(Vector::new(0.0, 0.034, -0.03)).local_anchor2(Vector::ZERO).contacts_enabled(false);
    for ax in [JointAxis::AngX, JointAxis::AngY, JointAxis::AngZ] {
        j = j.limits(ax, [-0.6, 0.6]).motor_model(ax, MotorModel::ForceBased).motor_position(ax, 0.0, k, 2.0 * (k * 70.0).sqrt()).motor_max_force(ax, 5000.0);
    }
    let jh = w.impulse_joints.insert(fb, bb, j.build(), true);
    for step in 0..360 {
        w.step();
        if step % 30 == 0 {
            let (f, b) = (&w.bodies[fb], &w.bodies[bb]);
            let a = motor_angles(local(*f.rotation(), *b.rotation()));
            let imp = w.impulse_joints.get(jh).unwrap().impulses;
            println!(
                "t {:.2} joint x {:+6.2} y {:+6.2} z {:+6.2} deg  body up ({:+.3} {:+.3} {:+.3})  foot y {:.3} pitch {:+.1}  motor impulse x {:+.2} z {:+.2}",
                step as f32 / 120.0,
                a[0].to_degrees(),
                a[1].to_degrees(),
                a[2].to_degrees(),
                (b.rotation() * Vector::Y).x,
                (b.rotation() * Vector::Y).y,
                (b.rotation() * Vector::Y).z,
                f.translation().y,
                ((f.rotation() * Vector::Z).y).asin().to_degrees(),
                imp[3],
                imp[5]
            );
        }
    }
}
