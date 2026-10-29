// does the powered ragdoll stand with no push? prints hips height, chest tilt, mode every 0.1 s
use accra_phys::anim::{Anim, BonePose, Local, HIPS, NB};
use accra_phys::ragdoll::Ragdoll;
use accra_phys::world::{groups, Phys, DT, G_ALL, G_GROUND};
use rapier3d::prelude::*;
fn main() {
    let root = concat!(env!("CARGO_MANIFEST_DIR"), "/../../public/data/v1/npc/");
    let meta: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(format!("{root}people.json")).unwrap()).unwrap();
    let bin = std::fs::read(format!("{root}people.bin")).unwrap();
    let frames = meta["frames"].as_u64().unwrap() as usize;
    let skeletons = meta["skeletons"].as_u64().unwrap() as usize;
    let w = NB * 3 + NB * (skeletons - 1);
    let off = meta["anim"].as_u64().unwrap() as usize;
    let halves: Vec<u16> = bin[off..off + frames * w * 8].chunks_exact(2).map(|c| u16::from_le_bytes([c[0], c[1]])).collect();
    let heads: Vec<f32> = meta["bones"].as_array().unwrap().iter().flat_map(|b| b["head"].as_array().unwrap().iter().map(|x| x.as_f64().unwrap() as f32).collect::<Vec<_>>()).collect();
    let cj = meta["clips"].as_array().unwrap();
    let clips: Vec<f32> = cj.iter().flat_map(|c| [c["row"].as_f64().unwrap() as f32, c["len"].as_f64().unwrap() as f32, c["stride"].as_f64().unwrap() as f32]).collect();
    let idle = cj.iter().position(|c| c["name"] == "idle").unwrap();
    let anim = Anim::new(&halves, frames, skeletons, &heads, &clips);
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
