// does the powered ragdoll stand with no push? prints hips height, chest tilt, mode every 0.1 s
use accra_phys::anim::{BonePose, Local, HIPS, NB};
use accra_phys::ragdoll::Ragdoll;
use accra_phys::world::{groups, Phys, DT, G_ALL, G_GROUND};
use rapier3d::prelude::*;
mod pack;
fn main() {
    let p = pack::pack();
    let (idle, anim) = (p.at("idle"), p.anim());
    let mut ph = Phys::new();
    ph.w.colliders.insert(ColliderBuilder::cuboid(500.0, 1.0, 500.0).translation(Vector::new(0.0, -1.0, 0.0)).friction(1.0).collision_groups(groups(G_GROUND, G_ALL)).build());
    let mut l = Local::default();
    anim.sample(idle, 0.0, &mut l);
    let mut pose = BonePose::default();
    anim.fk(&l, 2, &mut pose);
    println!("idle pose: hips {:?} footL {:?} footR {:?} head {:?}", pose.pos[HIPS], pose.pos[13], pose.pos[16], pose.pos[4]);
    for b in 0..NB { let q = l.rot[b]; print!("{}:({:.2},{:.2},{:.2}) ", b, 2.0*q.x.asin(), 2.0*q.y.asin(), 2.0*q.z.asin()); } println!();
    let mut r = Ragdoll::new(&mut ph, &anim, 2, &pose, &pose, Vector::new(0.0, 0.02, 0.0), Rotation::IDENTITY, Vector::ZERO);
    for k in 0..(2.5 / DT) as usize {
        r.step(&mut ph, &l, 0.0);
        ph.step();
        if k % 12 == 0 {
            let hp = ph.w.bodies[r.bodies[0]].translation();
            let up = ph.w.bodies[r.bodies[2]].rotation() * Vector::Y;
            let fl = ph.w.bodies[r.bodies[10]].translation();
            println!("t {:.1}: {:?} hips y {:.2} chest tilt {:.0} deg, left foot y {:.2}", k as f32 * DT, r.mode, hp.y, up.y.clamp(-1.0, 1.0).acos().to_degrees(), fl.y);
        }
    }
}
