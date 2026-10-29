// The first steps of a statue, each step: the centre of mass's height and rise, and every leg joint's servo impulse
// (N m s, x axis), to see which one throws the body up.
use engine_physics::body;
use engine_physics::creature::human::*;
use engine_physics::creature::muscle::AXES;
use engine_physics::creature::Creature;
use engine_physics::material;
use engine_physics::sim::Sim;
use rapier3d::prelude::*;

fn main() {
    let mut s = Sim::new(4096);
    s.world.w.integration_parameters.static_contact_softness.natural_frequency = 240.0;
    s.world.w.integration_parameters.static_contact_softness.damping_ratio = 5.0;
    body::ground(&mut s.world, 100.0, material::CONCRETE);
    let id = s.add_creature(|w, id| Creature::spawn(w, id, human(HumanSpec::default()), Vector::ZERO, 0.0, Vector::ZERO)).unwrap();
    s.creature(id).unwrap().nerves.params.set_key("debug.statue", 1.0);
    for k in 0..14 {
        s.step(1);
        let (com, vel, joints, sup) = {
            let c = s.creature(id).unwrap();
            (c.senses.com, c.senses.vel, c.joints.clone(), c.senses.support)
        };
        let mut line = format!("step {k:2} com y {:.4} vy {:+.3} sup {sup:017b} |", com.y, vel.y);
        for (name, j) in [("hipL", THIGH_L), ("kneeL", SHIN_L), ("ankL", FOOT_L), ("lumbar", ABDOMEN), ("neck", NECK)] {
            let jd = &s.world.w.impulse_joints.get(joints[j].unwrap()).unwrap().data;
            let m = |a: usize| jd.motor(AXES[a]).map_or(0.0, |m| m.impulse);
            line += &format!(" {name} {:+.2}/{:+.2}/{:+.2}", m(0), m(1), m(2));
        }
        println!("{line}");
    }
}
