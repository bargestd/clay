// What a standing creature costs a step, split: its senses, nervous system and muscles (pre_step) against Rapier's
// step, for `n` humans standing apart as statues, after a second to settle. Native; the wasm build runs slower.
//   cargo run --release --offline --example cost [-- n=1] [-- xpgs=0] [-- secs=3] [-- free]
//   free: their balance on (not statues); rebuild: the joints rebuilt every step (Rapier's get_mut), to compare
use engine_physics::creature::human::*;
use engine_physics::creature::Creature;
use engine_physics::sim::Sim;
use engine_physics::world::DT;
use engine_physics::{body, material};
use rapier3d::prelude::*;
use std::time::Instant;

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let num = |k: &str, d: f32| args.iter().find_map(|a| a.strip_prefix(k)).and_then(|v| v.parse::<f32>().ok()).unwrap_or(d);
    let n = num("n=", 1.0) as usize;
    let xpgs = num("xpgs=", -1.0);
    let secs = num("secs=", 3.0);
    let free = args.iter().any(|a| a == "free");
    let mut s = Sim::new(4096);
    body::ground(&mut s.world, 200.0, material::CONCRETE);
    // (back: each solver pass also sweeps the joints back, leaves to root; the patched joint_sweep_back)
    // (rounds=N: the most rounds of the whole-body solve's active set a pass)
    if let Some(r) = std::env::args().find_map(|a| a.strip_prefix("rounds=").and_then(|v| v.parse::<usize>().ok())) {
        s.world.w.integration_parameters.articulation_rounds = r;
    }
    if std::env::args().any(|a| a == "back") {
        s.world.w.integration_parameters.joint_sweep_back = true;
    }
    let mut ids = Vec::new();
    for k in 0..n {
        let at = Vector::new((k % 8) as f32 * 3.0, 0.0, (k / 8) as f32 * 3.0);
        // (animal=dog|goat|cow: that animal instead of a person)
        let plan = match args.iter().find_map(|a| a.strip_prefix("animal=")) {
            Some(k) => {
                use engine_physics::creature::animal::{quadruped, Animal};
                let (a, m) = match k { "goat" => (Animal::Goat, 45.0), "cow" => (Animal::Cow, 550.0), _ => (Animal::Dog, 30.0) };
                quadruped(a, m)
            }
            None => human(HumanSpec::default()),
        };
        let id = s.add_creature(|w, id| Creature::spawn(w, id, plan, at, 0.0, Vector::ZERO)).unwrap();
        let c = s.creature(id).unwrap();
        if !free {
            c.nerves.params.set_key("debug.statue", 1.0);
        }
        c.muscles.rebuild = args.iter().any(|a| a == "rebuild");
        // (floor=: the least extra solver passes it keeps when steady; nogrip: planted feet not held)
        c.passes_floor = num("floor=", 0.0) as u32;
        for kv in args.iter().filter_map(|a| a.strip_prefix("set:")) {
            if let Some((k, v)) = kv.split_once('=') {
                c.nerves.params.set_key(k, v.parse().unwrap_or(0.0));
            }
        }
        if args.iter().any(|a| a == "nogrip") {
            c.nerves.params.set_key("body.grip", 0.0);
        }
        // (nolimits: no angular limit rows, to see what they cost; nohands: the wrists locked solid)
        let nolimits = args.iter().any(|a| a == "nolimits");
        let nohands = args.iter().any(|a| a == "nohands");
        let js: Vec<_> = c.joints.iter().enumerate().filter_map(|(i, j)| j.map(|j| (i, j))).collect();
        let bs = c.bodies.clone();
        for (i, jh) in js {
            if let Some(j) = s.world.w.impulse_joints.get_mut(jh, true) {
                if nolimits {
                    j.data.limit_axes = JointAxesMask::empty();
                }
                if nohands && (i == HAND_L || i == HAND_R) {
                    j.data.lock_axes(JointAxesMask::ANG_AXES);
                    j.data.motor_axes = JointAxesMask::empty();
                    j.data.limit_axes = JointAxesMask::empty();
                }
            }
        }
        let xsub = num("xsub=", -1.0);
        if xsub >= 0.0 {
            for &b in &bs {
                s.world.w.bodies[b].set_additional_solver_iterations(xsub as usize);
            }
        }
        if xpgs >= 0.0 {
            for b in bs {
                s.world.w.bodies[b].set_additional_pgs_iterations(xpgs as usize);
            }
        }
        ids.push(id);
    }
    // a second to settle, untimed
    for _ in 0..120 {
        s.step(1);
    }
    // (lay=0|1|2: then each laid on its back, front or side, the clips loaded, the stay short: what getting up costs)
    if let Some(how) = args.iter().find_map(|a| a.strip_prefix("lay=")).and_then(|v| v.parse::<u32>().ok()) {
        let dir = concat!(env!("CARGO_MANIFEST_DIR"), "/../../../public/data/v1/engine");
        let json = std::fs::read_to_string(format!("{dir}/clips.json")).expect("clips.json");
        let bin = std::fs::read(format!("{dir}/clips.bin")).expect("clips.bin");
        s.clips = engine_physics::creature::clip::from_bake(&json, &bin).expect("clips");
        let w = &mut s.world;
        for c in s.creatures.iter_mut().flatten() {
            c.nerves.params.set_key("ground.stay", 0.3);
            c.lay(w, how);
        }
        for _ in 0..120 {
            s.step(1);
        }
    }
    // (knock=J: then each pushed sideways at the second part with J N s, and timed from there: what falling and lying cost)
    let knock = num("knock=", 0.0);
    if knock != 0.0 {
        let w = &mut s.world;
        for c in s.creatures.iter_mut().flatten() {
            let p = c.senses.parts[1].com;
            c.push(w, 1, Vector::new(knock, 0.0, 0.0), p);
            // (ko: and knocked out with it)
            if args.iter().any(|a| a == "ko") {
                c.nerves.state.conscious = 0.0;
            }
        }
    }
    let _ = rapier3d::articulation_stats();
    let mut points = 0usize;
    let mut modes_seen: Vec<(String, u32)> = Vec::new();
    let steps = (secs / DT) as u32;
    let (mut pre, mut phys) = (0.0f64, 0.0f64);
    // Rapier's own stages (its counters), summed: collision detection, islands, the solver's assembly and resolution,
    // CCD, the rest
    let mut st = [0.0f64; 7];
    let mut passes_sum = 0.0f64;
    let (mut per_c, mut steps_c) = ([0.0f64; 64], [0u32; 64]);
    // (again=s: knocked again every s seconds, so a long run stays in falling and lying; for a profiler)
    let again = num("again=", 0.0);
    for step in 0..steps {
        if again > 0.0 && knock != 0.0 && step > 0 && step % ((again / DT) as u32).max(1) == 0 {
            let w = &mut s.world;
            for (k, c) in s.creatures.iter_mut().flatten().enumerate() {
                let p = c.senses.parts[1].com;
                let way = if (step / ((again / DT) as u32).max(1) + k as u32) % 2 == 0 { 1.0 } else { -1.0 };
                c.push(w, 1, Vector::new(0.0, knock * 0.6, knock * way), p);
                if args.iter().any(|a| a == "ko") {
                    c.nerves.state.conscious = 0.0;
                }
            }
        }
        let t0 = Instant::now();
        for c in s.creatures.iter_mut().flatten() {
            c.pre_step(&mut s.world, &s.clips, DT);
        }
        let t1 = Instant::now();
        s.world.step_physics();
        let t2 = Instant::now();
        for (k, c) in s.creatures.iter().flatten().enumerate() {
            passes_sum += c.passes as f64;
            if k < 64 {
                per_c[k] += c.passes as f64;
                steps_c[k] = steps_c[k].max(c.nerves.balance.steps);
            }
        }
        points += s.world.w.narrow_phase.contact_pairs().map(|p| p.manifolds().iter().map(|m| m.points.len()).sum::<usize>()).sum::<usize>();
        if let Some(c) = s.creatures.iter().flatten().next() {
            let m = format!("{:?}", c.nerves.mode);
            match modes_seen.iter_mut().find(|x| x.0 == m) { Some(x) => x.1 += 1, None => modes_seen.push((m, 1)) }
        }
        pre += (t1 - t0).as_secs_f64();
        phys += (t2 - t1).as_secs_f64();
        let c = &s.world.w.physics_pipeline.counters;
        for (k, v) in [c.stages.collision_detection_time.time_ms(), c.stages.island_construction_time.time_ms(), c.solver.velocity_assembly_time.time_ms(),
            c.solver.velocity_resolution_time.time_ms(), c.solver.velocity_writeback_time.time_ms(), c.stages.ccd_time.time_ms(), c.stages.update_time.time_ms()].iter().enumerate() {
            st[k] += v / 1000.0;
        }
    }
    let per = |x: f64| x * 1e6 / steps as f64;
    println!("  extra solver passes a creature, on average: {:.2}", passes_sum / (steps as f64 * n as f64));
    let (solves, rounds, let_go, held, unsettled) = rapier3d::articulation_stats();
    println!(
        "  whole-body solves a step {:.2}, rounds a solve {:.2}, unsettled {:.0}% (motors let go {:.1}, held again {:.1} a solve); contact points a step {:.1}; modes (first creature): {}",
        solves as f64 / steps as f64,
        rounds as f64 / solves.max(1) as f64,
        unsettled as f64 * 100.0 / solves.max(1) as f64,
        let_go as f64 / solves.max(1) as f64,
        held as f64 / solves.max(1) as f64,
        points as f64 / steps as f64,
        modes_seen.iter().map(|(m, k)| format!("{m} {:.0}%", *k as f64 * 100.0 / steps as f64)).collect::<Vec<_>>().join(", ")
    );
    println!(
        "  rapier stages a step: collision {:.1} us, islands {:.1}, solver assembly {:.1}, resolution {:.1}, writeback {:.1}, ccd {:.1}, update {:.1}",
        per(st[0]), per(st[1]), per(st[2]), per(st[3]), per(st[4]), per(st[5]), per(st[6])
    );
    if args.iter().any(|a| a == "pairs") {
        // (which parts touch what, for the first creature: pairs with contact points this step)
        let mut seen: Vec<(String, usize)> = Vec::new();
        let name = |c: ColliderHandle, s: &Sim| -> String {
            use engine_physics::world::{ud_okind, ud_owner, ud_part, O_CREATURE};
            let u = s.world.w.colliders[c].user_data;
            if ud_okind(u) == O_CREATURE { format!("{}#{}", s.creatures[ud_owner(u) as usize].as_ref().unwrap().plan.parts[ud_part(u) as usize].name, ud_owner(u)) } else { "world".into() }
        };
        for p in s.world.w.narrow_phase.contact_pairs() {
            let n: usize = p.manifolds().iter().map(|m| m.points.len()).sum();
            if n == 0 {
                continue;
            }
            let (a, b) = (name(p.collider1, &s), name(p.collider2, &s));
            if !(a.ends_with("#0") || b.ends_with("#0")) {
                continue;
            }
            let k = if a < b { format!("{a} - {b}") } else { format!("{b} - {a}") };
            match seen.iter_mut().find(|x| x.0 == k) { Some(x) => x.1 += n, None => seen.push((k, n)) }
        }
        seen.sort();
        for (k, n) in seen { println!("  {k}: {n} points"); }
    }
    if args.iter().any(|a| a == "counters") {
        // (Rapier's own breakdown, of the last step)
        println!("{}", s.world.w.physics_pipeline.counters);
    }
    let modes: Vec<String> = ids.iter().filter_map(|&id| s.creatures[id as usize].as_ref()).map(|c| format!("{:?}", c.nerves.mode)).collect();
    println!("  modes at the end: {}", modes.join(" "));
    println!("  passes a creature: {}", (0..n.min(64)).map(|k| format!("{:.2} ({} st)", per_c[k] / steps as f64, steps_c[k])).collect::<Vec<_>>().join(", "));
    let standing = ids.iter().filter(|&&id| s.creatures[id as usize].as_ref().is_some_and(|c| c.senses.com.y > 0.8)).count();
    println!(
        "{n} creature(s){}: pre_step {:.1} us + rapier {:.1} us = {:.1} us a step, {:.1} us a creature; {standing} of {n} still up",
        if free { ", balancing" } else { ", statues" },
        per(pre),
        per(phys),
        per(pre + phys),
        per(pre + phys) / n as f64
    );
}
