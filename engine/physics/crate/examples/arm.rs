// A servo holding a limb up against gravity, as the creature's muscles do, in the smallest setting: a 10 kg, 0.43 m
// "thigh" held out level on a ball joint (limits and three force-based velocity motors, set every step through
// get_mut) from a base that is fixed, or (`free`) a 40 kg block standing on the ground, or (`chain`) with a 4 kg
// "shin" on a second such joint below it. The servo asks each axis to turn at 13 x its error, capped at 250 N m.
//   cargo run --release --offline --example arm [-- free] [-- chain] [-- iters=4]
use engine_physics::creature::pose::{local, motor_angles};
use rapier3d::prelude::*;

const AXES: [JointAxis; 3] = [JointAxis::AngX, JointAxis::AngY, JointAxis::AngZ];

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let free = args.iter().any(|a| a == "free");
    let chain = args.iter().any(|a| a == "chain");
    // (up: the limb stands straight up from its joint, an inverted pendulum, like the trunk on the hips)
    let up = args.iter().any(|a| a == "up");
    let along = if up { Vector::Y } else { Vector::Z };
    let iters: usize = args.iter().find_map(|a| a.strip_prefix("iters=")).and_then(|v| v.parse().ok()).unwrap_or(4);
    let mut w = PhysicsWorld::new();
    w.integration_parameters.dt = 1.0 / 120.0;
    w.integration_parameters.num_solver_iterations = iters;
    w.integration_parameters.warmstart_joints = true;
    w.insert(RigidBodyBuilder::fixed().translation(Vector::new(0.0, -0.5, 0.0)), ColliderBuilder::cuboid(10.0, 0.5, 10.0));
    let base = if free {
        w.insert(RigidBodyBuilder::dynamic().translation(Vector::new(0.0, 0.5, 0.0)), ColliderBuilder::cuboid(0.3, 0.5, 0.3).mass(40.0)).0
    } else {
        w.insert_body(RigidBodyBuilder::fixed().translation(Vector::new(0.0, 0.5, 0.0)))
    };
    // the thigh: along +z from its joint at the base's top, level
    let joint_at = Vector::new(0.0, 1.0, 0.0);
    let (thigh, _) = w.insert(
        RigidBodyBuilder::dynamic().translation(joint_at),
        ColliderBuilder::capsule_from_endpoints(along * 0.05, along * 0.38, 0.06).mass(10.0).collision_groups(InteractionGroups::new(Group::GROUP_2, Group::GROUP_1, InteractionTestMode::And)),
    );
    let ball = |anchor1: Vector| {
        let mut j = GenericJointBuilder::new(JointAxesMask::LIN_AXES).local_anchor1(anchor1).local_anchor2(Vector::ZERO).contacts_enabled(false);
        for ax in AXES {
            j = j.limits(ax, [-1.5, 1.5]).motor_model(ax, MotorModel::ForceBased).motor_position(ax, 0.0, 0.0, 0.0);
        }
        j.build()
    };
    let j1 = w.impulse_joints.insert(base, thigh, ball(Vector::new(0.0, 0.5, 0.0)), true);
    let mut links = vec![(base, thigh, j1)];
    if chain {
        let (shin, _) = w.insert(
            RigidBodyBuilder::dynamic().translation(joint_at + along * 0.43),
            ColliderBuilder::capsule_from_endpoints(along * 0.05, along * 0.38, 0.05).mass(4.0).collision_groups(InteractionGroups::new(Group::GROUP_2, Group::GROUP_1, InteractionTestMode::And)),
        );
        let j2 = w.impulse_joints.insert(thigh, shin, ball(along * 0.43), true);
        links.push((thigh, shin, j2));
    }
    w.bodies[thigh].set_rotation(Rotation::from_rotation_x(0.05), true);
    for step in 0..240 {
        for &(p, c, jh) in &links {
            let (rp, rc) = (*w.bodies[p].rotation(), *w.bodies[c].rotation());
            let q = local(rp, rc);
            let mut d = q.inverse();
            if d.w < 0.0 {
                d = -d;
            }
            let err = q * d.to_scaled_axis();
            let j = w.impulse_joints.get_mut(jh, true).unwrap();
            for (a, ax) in AXES.iter().enumerate() {
                j.data.set_motor(*ax, 0.0, (err[a] * 13.0).clamp(-6.0, 6.0), 0.0, 1.0e5);
                j.data.set_motor_max_force(*ax, 250.0);
            }
        }
        w.step();
        if step % 30 == 29 {
            let mut line = format!("t {:.2}", (step + 1) as f32 / 120.0);
            for &(p, c, jh) in &links {
                let a = motor_angles(local(*w.bodies[p].rotation(), *w.bodies[c].rotation()));
                let m = &w.impulse_joints.get(jh).unwrap().data.motors[3];
                line += &format!(" | joint x {:+6.2} deg, motor gave {:+7.2} N m", a[0].to_degrees(), m.impulse * 120.0);
            }
            println!("{line}");
        }
    }
}
