// Which way does a Rapier velocity motor turn a joint? A body on a ball joint to a fixed anchor, no gravity, its x
// motor asked for +1 rad/s (rigid): the body's angular velocity about x relative to the anchor, and its motor angle.
use engine_physics::creature::pose::{local, motor_angles};
use rapier3d::prelude::*;
fn main() {
    let mut w = PhysicsWorld::new();
    w.gravity = Vector::ZERO;
    w.integration_parameters.dt = 1.0 / 120.0;
    let a = w.insert_body(RigidBodyBuilder::fixed());
    let (b, _) = w.insert(RigidBodyBuilder::dynamic().translation(Vector::new(0.0, -0.5, 0.0)), ColliderBuilder::ball(0.1).mass(1.0));
    let mut j = GenericJointBuilder::new(JointAxesMask::LIN_AXES).local_anchor1(Vector::ZERO).local_anchor2(Vector::new(0.0, 0.5, 0.0));
    for ax in [JointAxis::AngX, JointAxis::AngY, JointAxis::AngZ] {
        j = j.motor_model(ax, MotorModel::ForceBased).limits(ax, [-1.0, 1.0]);
    }
    let jh = w.impulse_joints.insert(a, b, j.build(), true);
    {
        let jj = w.impulse_joints.get_mut(jh, true).unwrap();
        jj.data.set_motor(JointAxis::AngX, 0.0, 1.0, 0.0, 1.0e5);
        jj.data.set_motor_max_force(JointAxis::AngX, 100.0);
    }
    for k in 0..30 {
        w.step();
        if k % 10 == 9 {
            let r = *w.bodies[b].rotation();
            println!("step {k}: angvel x {:+.3}  motor angle x {:+.3} rad", w.bodies[b].angvel().x, motor_angles(local(Rotation::IDENTITY, r))[0]);
        }
    }
}
