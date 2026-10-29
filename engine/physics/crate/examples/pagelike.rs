// The ragdoll page's Standing scene, natively and step for step as the page's worker makes it (a world of 8192 items,
// cleared, a 400 m ground, the human), with the page's read-out every 0.1 s: to tell the wasm build from the scene.
//   cargo run --release --offline --example pagelike [-- ground=400] [-- secs=2.5]
use engine_physics::creature::human::*;
use engine_physics::creature::Creature;
use engine_physics::sim::Sim;
use engine_physics::{body, material};
use rapier3d::prelude::*;

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let num = |k: &str, d: f32| args.iter().find_map(|a| a.strip_prefix(k)).and_then(|v| v.parse::<f32>().ok()).unwrap_or(d);
    let half = num("ground=", 400.0);
    let secs = num("secs=", 2.5);
    let mut s = Sim::new(8192);
    s.clear();
    // (groundlast: the human made first, so its parts are items 0 to 16 and the ground 17)
    let ground_last = args.iter().any(|a| a == "groundlast");
    if !ground_last {
        body::ground(&mut s.world, half, material::CONCRETE);
    }
    let mut id = s.add_creature(|w, id| Creature::spawn(w, id, human(HumanSpec::default()), Vector::ZERO, 0.0, Vector::ZERO)).unwrap();
    if ground_last {
        body::ground(&mut s.world, half, material::CONCRETE);
    }
    // (again: as the page does on each scene, the world cleared and the human made again)
    if args.iter().any(|a| a == "again") {
        for _ in 0..240 {
            s.step(1);
        }
        s.world.out.clear();
        s.clear();
        if args.iter().any(|a| a == "freshpipe") {
            s.world.w.physics_pipeline = PhysicsPipeline::new();
        }
        if args.iter().any(|a| a == "freshphase") {
            s.world.w.islands = IslandManager::new();
            s.world.w.broad_phase = BroadPhaseBvh::new();
            s.world.w.narrow_phase = NarrowPhase::new();
        }
        body::ground(&mut s.world, half, material::CONCRETE);
        id = s.add_creature(|w, id| Creature::spawn(w, id, human(HumanSpec::default()), Vector::ZERO, 0.0, Vector::ZERO)).unwrap();
    }
    if args.iter().any(|a| a == "noff") {
        s.creature(id).unwrap().muscles.no_ff = true;
    }
    println!("t mode lean tilt pain cp_in(cm) steps comY hits");
    let mut lim_before = [0u8; 24];
    let mut hits = 0;
    for k in 0..(secs * 120.0) as u32 {
        s.step(1);
        let out = &s.world.out;
        for e in out.chunks_exact(engine_physics::world::EV_REC).filter(|e| e[0] == engine_physics::world::EV_IMPACT) {
            hits += 1;
            if args.iter().any(|a| a == "showhits") && k < 600 && k > 300 {
                println!("  step {k}: impact items {} - {}, impulse {:.2} N s, dv {:.2}, normal ({:+.2} {:+.2} {:+.2})", e[1], e[2], e[3], e[10], e[7], e[8], e[9]);
            }
        }
        s.world.out.clear();
        if args.iter().any(|a| a == "early") && k < 12 {
            let c = s.creature(id).unwrap();
            let se = &c.senses;
            println!("step {k}: contact {:017b} support {:017b} poly {} centre ({:+.3} {:+.3}) com ({:+.3} {:+.3}) hits {} lean {:.2}", se.contact, se.support, se.poly_n, se.poly_center.x, se.poly_center.y, se.com.x, se.com.z, hits, se.lean.to_degrees());
        }
        if args.iter().any(|a| a == "blow") && k < 20 {
            // (limit rows switched: which joint, which axes, its angles and its limits)
            use engine_physics::creature::pose::{local, motor_angles};
            let c = s.creatures[id as usize].as_ref().unwrap();
            for i in 1..c.plan.parts.len() {
                let l = c.muscles.lim[i];
                if l != lim_before[i] {
                    let p = c.plan.parts[i].parent as usize;
                    let rb = |j: usize| *s.world.w.bodies[c.bodies[j]].rotation();
                    let a = motor_angles(local(rb(p), rb(i)));
                    let d = &c.plan.parts[i];
                    println!("  step {k}: {} limit rows {:06b} -> {:06b}; angles {:+.2} {:+.2} {:+.2}; limits {:?} {:?} {:?}", d.name, lim_before[i], l, a[0], a[1], a[2], d.limits[0], d.limits[1], d.limits[2]);
                    lim_before[i] = l;
                }
            }
        }
        if args.iter().any(|a| a == "blow") && (10..14).contains(&k) {
            let c = s.creatures[id as usize].as_ref().unwrap();
            let mut line = format!("  step {k} speeds:");
            for (i, &b) in c.bodies.iter().enumerate() {
                line += &format!(" {} {:.2}", c.plan.parts[i].name, s.world.w.bodies[b].linvel().length());
            }
            println!("{line}");
            let fr = c.colliders[16];
            for pair in s.world.w.narrow_phase.contact_pairs_with(fr) {
                for m in pair.manifolds() {
                    for p in &m.points {
                        println!("    foot_r contact: dist {:+.4} impulse {:.3} (pair {:?}-{:?})", p.dist, p.data.impulse, pair.collider1.into_raw_parts().0, pair.collider2.into_raw_parts().0);
                    }
                }
            }
            let mo = &c.muscles;
            println!("    caps ankle_r {:?} knee_r {:?} hip_r {:?}; nerves mode {:?} balance swing {} ", mo.cap[16], mo.cap[15], mo.cap[14], c.nerves.mode, c.nerves.balance.swing);
        }
        if args.iter().any(|a| a == "blow") {
            // (each step: the fastest part and its speed, the feet's heights)
            let c = s.creatures[id as usize].as_ref().unwrap();
            let (mut best, mut bi) = (0.0f32, 0usize);
            for (i, &b) in c.bodies.iter().enumerate() {
                let v = s.world.w.bodies[b].linvel().length();
                if v > best { best = v; bi = i; }
            }
            let fy = |i: usize| s.world.w.bodies[c.bodies[i]].translation().y;
            if best > 1.0 || k % 30 == 0 {
                println!("  step {k}: fastest {} at {:.2} m/s; feet y {:.3} {:.3}; pelvis y {:.3}", c.plan.parts[bi].name, best, fy(13), fy(16), fy(0));
            }
        }
        if k % 12 == 11 {
            let c = s.creature(id).unwrap();
            let r = c.nerves.report(&c.senses);
            println!("{:.1} {} {:.1} {:.1} {:.2} {:.1} {} {:.3} {}", (k + 1) as f32 / 120.0, r[0], c.senses.lean.to_degrees(), r[17].to_degrees(), r[9], r[4] * 100.0, r[6], r[14], hits);
        }
    }
}
