// The spine joint of a statue with glued feet, every step: angle, joint speed, the motor's impulse, the activation and
// the cap it was given. For finding why it folds.
use engine_physics::body;
use engine_physics::creature::human::*;
use engine_physics::creature::pose::{local, motor_angles};
use engine_physics::creature::Creature;
use engine_physics::material;
use engine_physics::sim::Sim;
use rapier3d::prelude::*;

fn main() {
    let mut s = Sim::new(4096);
    body::ground(&mut s.world, 100.0, material::CONCRETE);
    let id = s.add_creature(|w, id| Creature::spawn(w, id, human(HumanSpec::default()), Vector::ZERO, 0.0, Vector::ZERO)).unwrap();
    {
        let c = s.creature(id).unwrap();
        c.nerves.params.set_key("debug.statue", 1.0);
        c.nerves.params.set_key("bal.gravity", 0.0);
    }
    let (fl, fr) = { let c = s.creature(id).unwrap(); (c.bodies[FOOT_L], c.bodies[FOOT_R]) };
    for b in [fl, fr] {
        s.world.w.bodies[b].set_body_type(RigidBodyType::Fixed, true);
    }
    for k in 0..60 {
        s.step(1);
        let (now, w, jh, pitch, chest) = {
            let c = s.creature(id).unwrap();
            let se = &c.senses;
            let now = motor_angles(local(se.parts[PELVIS].rot, se.parts[ABDOMEN].rot));
            let w = se.parts[PELVIS].rot.inverse() * (se.parts[ABDOMEN].angvel - se.parts[PELVIS].angvel);
            let pitch = ((se.parts[PELVIS].rot * Vector::Z).y).asin().to_degrees();
            let chest = motor_angles(local(se.parts[ABDOMEN].rot, se.parts[CHEST].rot))[0].to_degrees();
            (now, w, c.joints[ABDOMEN].unwrap(), pitch, chest)
        };
        let j = s.world.w.impulse_joints.get(jh).unwrap();
        let imp = [0.0, 0.0, 0.0, j.data.motor(JointAxis::AngX).map_or(0.0, |m| m.impulse), 0.0, 0.0];
        let m = j.data.motor(JointAxis::AngX).copied();
        println!(
            "step {k:3} lumbar x {:+7.3} deg  w {:+7.3} rad/s  impulse x {:+8.3}  motor target {:+.3} k {:.0} c {:.0} max {:.0}  pelvis pitch {:+.2}  chest x {:+.3}",
            now[0].to_degrees(), w.x, imp[3], m.map_or(0.0, |m| m.target_pos), m.map_or(0.0, |m| m.stiffness), m.map_or(0.0, |m| m.damping), m.map_or(0.0, |m| m.max_force), pitch, chest
        );
    }
}
