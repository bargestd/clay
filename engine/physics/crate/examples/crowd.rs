// A crowd walking by motion capture: `n` people on lanes 3 m apart, each back and forth over 20 m, in the kinematic
// tier (their parts following the clip exactly while they walk calmly) or all simulated; balls rolled across the lanes
// now and then. What a step costs, split into the creatures' own work and Rapier's stages, and how many were kinematic.
// The clips are the bake's (engine/physics/tools/clip_bake.mjs, in public/data/v1/engine, out of git).
//   cargo run --release --offline [--features profile] --example crowd [-- n=16 secs=20 active balls=4 ball=20@6]
// active: none kinematic; balls=s: a ball every s seconds (ball=kg@m/s, rolled across at chest height).
use engine_physics::body;
use engine_physics::creature::clip::ClipUse;
use engine_physics::creature::human::*;
use engine_physics::creature::nerves::{Mode, Want};
use engine_physics::creature::Creature;
use engine_physics::material;
use engine_physics::sim::Sim;
use engine_physics::world::DT;
use rapier3d::prelude::*;
use std::time::Instant;

fn load_clips(s: &mut Sim) {
    let dir = concat!(env!("CARGO_MANIFEST_DIR"), "/../../../public/data/v1/engine");
    let json = std::fs::read_to_string(format!("{dir}/clips.json")).expect("clips.json: run engine/physics/tools/clip_bake.mjs");
    let bin = std::fs::read(format!("{dir}/clips.bin")).expect("clips.bin");
    s.clips = engine_physics::creature::clip::from_bake(&json, &bin).expect("clips.json and clips.bin do not match");
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let arg = |k: &str| args.iter().find_map(|a| a.strip_prefix(&format!("{k}="))).map(|v| v.to_string());
    let num = |k: &str, d: f32| arg(k).and_then(|v| v.parse().ok()).unwrap_or(d);
    let n = num("n", 16.0) as usize;
    let secs = num("secs", 20.0);
    let active = args.iter().any(|a| a == "active");
    let every = num("balls", 0.0);
    let (ball_kg, ball_v) = arg("ball").and_then(|v| v.split_once('@').and_then(|(a, b)| Some((a.parse::<f32>().ok()?, b.parse::<f32>().ok()?)))).unwrap_or((20.0, 6.0));
    let mut s = Sim::new(8192);
    body::ground(&mut s.world, 400.0, material::CONCRETE);
    load_clips(&mut s);
    let clip = s.clips.iter().position(|c| c.using == ClipUse::Walk && c.looped).expect("no walk clip");
    let mut ids = Vec::new();
    for i in 0..n {
        let x = i as f32 * 3.0;
        // (staggered along their lanes, so they are not in step)
        let z = -8.0 + (i as f32 * 3.7) % 16.0;
        let id = s.add_creature(|w, id| Creature::spawn(w, id, human(HumanSpec::default()), Vector::new(x, 0.0, z), 0.0, Vector::ZERO)).unwrap();
        let c = s.creature(id).unwrap();
        let mut w = Want::new(clip, 0.0);
        w.route = Some([Vec2::new(x, 10.0), Vec2::new(x, -10.0)]);
        c.nerves.want = Some(w);
        c.tier_kinematic = !active;
        ids.push(id);
    }
    let steps = (secs / DT) as usize;
    let (mut pre, mut phys) = (0.0f64, 0.0f64);
    let mut stages = [0.0f64; 5];
    let (mut kin_steps, mut balls, mut falls) = (0usize, 0, 0);
    let mut last_mode = vec![Mode::Stand; n];
    // (the first 3 s, setting off, not counted)
    let from = (3.0 / DT) as usize;
    for k in 0..steps {
        let t = k as f32 * DT;
        if every > 0.0 && k > from && k % ((every / DT) as usize).max(1) == 0 {
            // (rolled across all the lanes at chest height from the left, at a place along them that moves on)
            let z = -6.0 + (balls as f32 * 4.3) % 12.0;
            body::spawn(&mut s.world, body::BodyDesc {
                prims: vec![body::prim(engine_physics::world::P_SPHERE, [0.15, 0.0, 0.0, 0.0])],
                material: material::RUBBER,
                pos: Vector::new(-3.0, 1.2, z),
                linvel: Vector::new(ball_v, 0.0, 0.0),
                mass: ball_kg,
                ccd: true,
                ..Default::default()
            });
            balls += 1;
        }
        let t0 = Instant::now();
        for c in s.creatures.iter_mut().flatten() {
            c.pre_step(&mut s.world, &s.clips, DT);
        }
        let t1 = Instant::now();
        s.world.step_physics();
        let t2 = Instant::now();
        if k >= from {
            pre += (t1 - t0).as_secs_f64();
            phys += (t2 - t1).as_secs_f64();
            let c = &s.world.w.physics_pipeline.counters;
            for (i, v) in [c.stages.collision_detection_time.time_ms(), c.stages.island_construction_time.time_ms(), c.solver.velocity_assembly_time.time_ms(),
                c.solver.velocity_resolution_time.time_ms(), c.stages.update_time.time_ms()].iter().enumerate() {
                stages[i] += v / 1000.0;
            }
            for (i, &id) in ids.iter().enumerate() {
                let c = s.creatures[id as usize].as_ref().unwrap();
                kin_steps += c.kinematic as usize;
                if c.nerves.mode == Mode::Fall && last_mode[i] != Mode::Fall {
                    falls += 1;
                }
                last_mode[i] = c.nerves.mode;
            }
        }
        let _ = t;
    }
    let counted = (steps - from) as f64;
    let us = |x: f64| x * 1e6 / counted;
    let walking = ids.iter().filter(|&&id| s.creatures[id as usize].as_ref().is_some_and(|c| c.nerves.mode == Mode::Move)).count();
    println!(
        "{n} walking ({}), {secs} s: a step {:.0} us = creatures {:.0} + Rapier {:.0} ({:.1} us a person); kinematic {:.0}% of the time; {balls} balls, {falls} falls; walking at the end {walking}",
        if active { "all simulated" } else { "kinematic tier" },
        us(pre + phys),
        us(pre),
        us(phys),
        us(pre + phys) / n as f64,
        100.0 * kin_steps as f64 / (counted * n as f64),
    );
    if args.iter().any(|a| a == "stages") {
        println!("  Rapier's stages (us a step, with --features profile): collision {:.1}, islands {:.1}, assembly {:.1}, resolution {:.1}, update {:.1}", us(stages[0]), us(stages[1]), us(stages[2]), us(stages[3]), us(stages[4]));
    }
}
