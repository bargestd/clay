// Every behaviour at once, with what each state costs: for fitting the creatures into their budget (60 us a creature a
// step, docs/plan.md) without losing what they do. One creature a run, so a step's time is that creature's; each step is
// filed under what the creature was doing (standing steady, reacting, down, getting up; people and animals apart).
//   cargo run --release --offline --example suite [-- set:key=value rows xsub=N stab=N iters=N pgs=N rounds=N only=stand,push,drop,fall,getup,animal short why]
//   rows: creatures solved joint by joint (Rapier's rows), not as one body
//   xsub: each part's extra solver iterations (2 as spawned); stab, iters, pgs: the world's stabilisation iterations,
//   solver iterations (substeps) and inner passes
use engine_physics::body;
use engine_physics::creature::animal::{quadruped, Animal};
use engine_physics::creature::human::*;
use engine_physics::creature::nerves::Mode;
use engine_physics::creature::Creature;
use engine_physics::material;
use engine_physics::sim::Sim;
use engine_physics::world::DT;
use rapier3d::prelude::*;
use std::time::Instant;

const CATS: [&str; 7] = ["person standing", "person reacting", "person down", "person getting up", "animal standing", "animal reacting/down", "animal getting up"];

struct Opts {
    sets: Vec<(String, f32)>,
    xsub: Option<usize>,
    stab: Option<usize>,
    iters: Option<usize>,
    pgs: Option<usize>,
    short: bool,
    back: bool,
    /// the most rounds of the whole-body solve's active set a pass
    rounds: Option<usize>,
    /// the old way, joint by joint (Rapier's rows), not as one body
    rows: bool,
}

#[derive(Default)]
struct Costs {
    times: [Vec<f32>; 7],
}

struct Run {
    s: Sim,
    id: u32,
}

fn clips() -> Vec<engine_physics::creature::clip::Clip> {
    let dir = concat!(env!("CARGO_MANIFEST_DIR"), "/../../../public/data/v1/engine");
    let json = std::fs::read_to_string(format!("{dir}/clips.json")).expect("clips.json: run engine/physics/tools/clip_bake.mjs");
    let bin = std::fs::read(format!("{dir}/clips.bin")).expect("clips.bin");
    engine_physics::creature::clip::from_bake(&json, &bin).expect("clips")
}

impl Run {
    fn new(o: &Opts, plan: engine_physics::creature::plan::BodyPlan, clips: &[engine_physics::creature::clip::Clip]) -> Run {
        let mut s = Sim::new(1024);
        body::ground(&mut s.world, 100.0, material::CONCRETE);
        s.clips = clips.iter().map(|c| {
            let mut d = engine_physics::creature::clip::Clip::new(c.using, c.parts, c.fps, c.len);
            d.frames.copy_from_slice(&c.frames);
            d
        }).collect();
        let ip = &mut s.world.w.integration_parameters;
        if let Some(v) = o.stab { ip.num_internal_stabilization_iterations = v; }
        if let Some(v) = o.iters { ip.num_solver_iterations = v; }
        if let Some(v) = o.pgs { ip.num_internal_pgs_iterations = v; }
        if o.back { ip.joint_sweep_back = true; }
        if let Some(v) = o.rounds { ip.articulation_rounds = v; }
        s.world.whole_bodies = !o.rows;
        let id = s.add_creature(|w, id| Creature::spawn(w, id, plan, Vector::ZERO, 0.0, Vector::ZERO)).unwrap();
        let c = s.creatures[id as usize].as_mut().unwrap();
        for (k, v) in &o.sets {
            c.nerves.params.set_key(k, *v);
        }
        if let Some(x) = o.xsub {
            for &b in &c.bodies {
                s.world.w.bodies[b].set_additional_solver_iterations(x);
            }
        }
        Run { s, id }
    }
    fn c(&mut self) -> &mut Creature {
        self.s.creatures[self.id as usize].as_mut().unwrap()
    }
    /// `secs` of steps, each timed and filed; `at` is called before each step with the time
    fn go(&mut self, secs: f32, costs: &mut Costs, mut at: impl FnMut(&mut Run, f32)) {
        let n = (secs / DT) as usize;
        for k in 0..n {
            at(self, k as f32 * DT);
            let t0 = Instant::now();
            self.s.step(1);
            let us = t0.elapsed().as_secs_f32() * 1e6;
            let c = self.c();
            let animal = c.plan.kind != engine_physics::creature::plan::Kind::Biped;
            let cat = match (c.nerves.mode, animal) {
                (Mode::Stand, false) if c.nerves.steady_for > 0.5 => 0,
                (Mode::Stand | Mode::Fall | Mode::Air | Mode::Move | Mode::Ride, false) => 1,
                (Mode::Ground | Mode::Limp, false) => 2,
                (Mode::GetUp, false) => 3,
                (Mode::Stand, true) if c.nerves.steady_for > 0.5 => 4,
                (Mode::GetUp, true) => 6,
                (_, true) => 5,
            };
            // (the first second, settling from how it was made, is not filed)
            if k as f32 * DT > 1.0 {
                costs.times[cat].push(us);
            }
        }
    }
    fn standing(&mut self) -> bool {
        let c = self.c();
        c.nerves.mode == Mode::Stand && c.senses.height > 0.8 * c.nerves.stand_com
    }
    fn push(&mut self, part: usize, j: Vector) {
        let Some(Some(c)) = self.s.creatures.get_mut(self.id as usize) else { return };
        let p = c.senses.parts[part].com;
        c.push(&mut self.s.world, part, j, p);
    }
}

fn builds() -> Vec<(&'static str, HumanSpec)> {
    let h = |height: f32, mass: f32, female: f32, strength: f32| HumanSpec { height, mass, female, strength };
    vec![
        ("man", HumanSpec::default()),
        ("woman", h(REF_HEIGHT, REF_MASS, 1.0, 1.0)),
        ("child 1.2 m", h(1.2, 25.0, 0.0, 1.0)),
        ("woman 50 kg", h(1.55, 50.0, 1.0, 1.0)),
        ("tall 1.95 m", h(1.95, 95.0, 0.0, 1.0)),
        ("heavy 110 kg", h(REF_HEIGHT, 110.0, 0.0, 1.0)),
        ("weak 0.6", h(REF_HEIGHT, REF_MASS, 0.0, 0.6)),
        ("toddler 1.0 m", h(1.0, 16.0, 0.0, 1.0)),
    ]
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let arg = |k: &str| args.iter().find_map(|a| a.strip_prefix(&format!("{k}="))).map(|v| v.to_string());
    let o = Opts {
        sets: args.iter().filter_map(|a| a.strip_prefix("set:")).filter_map(|kv| kv.split_once('=')).map(|(k, v)| (k.to_string(), v.parse().unwrap_or(0.0))).collect(),
        xsub: arg("xsub").and_then(|v| v.parse().ok()),
        stab: arg("stab").and_then(|v| v.parse().ok()),
        iters: arg("iters").and_then(|v| v.parse().ok()),
        pgs: arg("pgs").and_then(|v| v.parse().ok()),
        short: args.iter().any(|a| a == "short"),
        back: args.iter().any(|a| a == "back"),
        rounds: arg("rounds").and_then(|v| v.parse().ok()),
        rows: args.iter().any(|a| a == "rows"),
    };
    let only: Option<Vec<String>> = arg("only").map(|v| v.split(',').map(|s| s.to_string()).collect());
    let want = |k: &str| only.as_ref().is_none_or(|o| o.iter().any(|x| x == k));
    let clips = clips();
    let mut costs = Costs::default();
    let mut lines: Vec<String> = Vec::new();
    let t_all = Instant::now();

    if want("stand") {
        // standing still, every build
        let secs = if o.short { 30.0 } else { 60.0 };
        let mut ok = 0;
        let mut fell = Vec::new();
        for (name, spec) in builds() {
            let mut r = Run::new(&o, human(spec), &clips);
            let mut first_fall = None;
            r.go(secs, &mut costs, |r, t| {
                if first_fall.is_none() && r.c().nerves.mode == Mode::Fall {
                    first_fall = Some(t);
                }
            });
            match first_fall {
                None => ok += 1,
                Some(t) => fell.push(format!("{name} at {t:.0} s")),
            }
        }
        lines.push(format!("standing {secs:.0} s: {ok} of 8 builds stood{}", if fell.is_empty() { String::new() } else { format!(" (fell: {})", fell.join(", ")) }));
    }
    if want("push") {
        // shoves at the chest from each side, the man; stood means no fall within 4 s
        let mut grid = String::new();
        let mut ok = 0;
        for ns in [20.0f32, 40.0, 60.0, 80.0] {
            grid += &format!(" {ns:.0}:");
            for (side, d) in [("f", Vector::Z), ("b", -Vector::Z), ("l", Vector::X), ("r", -Vector::X)] {
                let mut r = Run::new(&o, human(HumanSpec::default()), &clips);
                let mut fell = false;
                r.go(6.0, &mut costs, |r, t| {
                    if (t - 2.0).abs() < DT * 0.5 {
                        r.push(CHEST, d * ns);
                    }
                    if r.c().nerves.mode == Mode::Fall {
                        fell = true;
                    }
                });
                if !fell {
                    ok += 1;
                }
                grid += if fell { "x" } else { side };
            }
        }
        lines.push(format!("pushes: {ok} of 16 stood (20 to 60 N s from all four sides is 12; by strength, the sides that stood:{grid})"));
    }
    if want("drop") {
        let mut res = Vec::new();
        for h in [1.0f32, 2.0, 3.0] {
            let mut r = Run::new(&o, human(HumanSpec::default()), &clips);
            let bs = r.c().bodies.clone();
            for b in bs {
                let rb = &mut r.s.world.w.bodies[b];
                rb.set_translation(rb.translation() + Vector::new(0.0, h, 0.0), true);
            }
            let mut fell = false;
            let mut seq = String::new();
            let mut last = Mode::Stand;
            r.go(7.0, &mut costs, |r, t| {
                let m = r.c().nerves.mode;
                // (balance lets go before the body counts as in the air, a moment of Fall: down is what fails)
                if matches!(m, Mode::Ground | Mode::Limp) {
                    fell = true;
                }
                if m != last {
                    seq += &format!(" {:?}@{t:.1}", m);
                    last = m;
                }
            });
            res.push(format!("{h:.0} m {}{}", if !fell && r.standing() { "stood" } else { "fell" }, if args.iter().any(|a| a == "why") { format!(" ({})", seq.trim()) } else { String::new() }));
        }
        lines.push(format!("drops: {}", res.join(", ")));
    }
    if want("fall") {
        // shoved over (150 N s) from each side: falls, lies, gets up, stands
        let mut res = Vec::new();
        for (side, d) in [("forward", Vector::Z), ("back", -Vector::Z), ("left", Vector::X), ("right", -Vector::X)] {
            let mut r = Run::new(&o, human(HumanSpec::default()), &clips);
            let (mut fell, mut rose) = (false, false);
            r.go(25.0, &mut costs, |r, t| {
                if (t - 2.0).abs() < DT * 0.5 {
                    r.push(CHEST, d * 150.0);
                }
                match r.c().nerves.mode {
                    Mode::Fall => fell = true,
                    Mode::GetUp => rose = true,
                    _ => {}
                }
            });
            res.push(format!("{side} {}", if fell && rose && r.standing() { "up again" } else if !fell { "never fell" } else { "still down" }));
        }
        lines.push(format!("shoved over: {}", res.join(", ")));
    }
    if want("getup") {
        // laid down three ways, four builds: up and standing at 30 s
        let mut ok = 0;
        let mut miss = Vec::new();
        let b = builds();
        for (name, spec) in [b[0], b[2], b[3], b[4]] {
            for (how, way) in [(0u32, "back"), (1, "front"), (2, "side")] {
                let mut r = Run::new(&o, human(spec), &clips);
                r.c().nerves.params.set_key("ground.stay", 2.0);
                let w = &mut r.s.world;
                r.s.creatures[r.id as usize].as_mut().unwrap().lay(w, how);
                let mut rose = false;
                r.go(30.0, &mut costs, |r, _| {
                    if r.c().nerves.mode == Mode::GetUp {
                        rose = true;
                    }
                });
                if rose && r.standing() {
                    ok += 1;
                } else {
                    miss.push(format!("{name} {way}"));
                }
            }
        }
        lines.push(format!("get-ups: {ok} of 12 up at 30 s{}", if miss.is_empty() { String::new() } else { format!(" (not: {})", miss.join(", ")) }));
    }
    if want("animal") {
        let mut res = Vec::new();
        for (name, kind, mass, knock) in [("dog", Animal::Dog, 30.0f32, 250.0f32), ("goat", Animal::Goat, 45.0, 250.0), ("cow", Animal::Cow, 550.0, 3000.0)] {
            let mut r = Run::new(&o, quadruped(kind, mass), &clips);
            let secs = if o.short { 30.0 } else { 60.0 };
            let mut fell = false;
            r.go(secs, &mut costs, |r, _| {
                if r.c().nerves.mode == Mode::Fall {
                    fell = true;
                }
            });
            let still = !fell && r.c().senses.height > 0.9 * r.c().nerves.stand_com;
            let mut r = Run::new(&o, quadruped(kind, mass), &clips);
            let mut rose = false;
            let (mut seq, mut last) = (String::new(), Mode::Stand);
            r.go(20.0, &mut costs, |r, t| {
                let m = r.c().nerves.mode;
                if m != last {
                    seq += &format!(" {:?}@{t:.1}", m);
                    last = m;
                }
                if (t - 2.0).abs() < DT * 0.5 {
                    r.push(1, Vector::new(knock, 0.0, 0.0));
                    let b1 = r.c().bodies[1];
                    if let Some(b) = r.s.world.w.bodies.get_mut(b1) {
                        b.apply_torque_impulse(Vector::new(0.0, 0.0, -knock * 0.6), true);
                    }
                }
                if r.c().nerves.mode == Mode::GetUp {
                    rose = true;
                }
            });
            let back = rose && r.c().nerves.mode == Mode::Stand && r.c().senses.height > 0.9 * r.c().nerves.stand_com;
            res.push(format!(
                "{name} {} / {}{}",
                if still { "stood" } else { "sank or fell" },
                if back { "up again" } else { "not up" },
                if args.iter().any(|a| a == "why") { format!(" ({}; height {:.0}% of standing)", seq.trim(), r.c().senses.height / r.c().nerves.stand_com * 100.0) } else { String::new() }
            ));
        }
        lines.push(format!("animals (still / knocked over): {}", res.join(", ")));
    }

    for l in &lines {
        println!("{l}");
    }
    println!("cost a step (us, natively: mean, 95th percentile, steps), against 60 in wasm (about 52 natively):");
    for (k, t) in costs.times.iter_mut().enumerate() {
        if t.is_empty() {
            continue;
        }
        t.sort_by(|a, b| a.partial_cmp(b).unwrap());
        let mean = t.iter().sum::<f32>() / t.len() as f32;
        let p95 = t[(t.len() as f32 * 0.95) as usize];
        println!("  {:<22} {:6.1} {:6.1} {:>7}", CATS[k], mean, p95, t.len());
    }
    println!("({:.0} s)", t_all.elapsed().as_secs_f32());
}
