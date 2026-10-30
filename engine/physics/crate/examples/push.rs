// The push battery, natively: a human stands on its own for 3 s (does it stay up, and where does it settle), then is
// shoved at the chest from each side with growing impulses; what it does (stands it out, steps, falls) and how many
// steps; a drop from a height; and the cost of a step.
//   cargo run --release --offline --example push [-- quick set:key=value]
use engine_physics::body;
use engine_physics::creature::human::{human, HumanSpec, CHEST};
use engine_physics::creature::nerves::Mode;
use engine_physics::creature::Creature;
use engine_physics::material;
use engine_physics::sim::Sim;
use rapier3d::prelude::*;
use std::time::Instant;

/// (xpgs=: the creature's island's extra inner solver passes)
fn xpgs() -> Option<usize> {
    std::env::args().find_map(|a| a.strip_prefix("xpgs=").and_then(|v| v.parse().ok()))
}

fn world_with_human(spec: HumanSpec, at: Vector) -> (Sim, u32) {
    let mut s = Sim::new(4096);
    body::ground(&mut s.world, 100.0, material::CONCRETE);
    let id = s.add_creature(|w, id| Creature::spawn(w, id, human(spec), at, 0.0, Vector::ZERO)).unwrap();
    // (back: each solver pass also sweeps the joints back, leaves to root; the patched joint_sweep_back)
    if std::env::args().any(|a| a == "back") {
        s.world.w.integration_parameters.joint_sweep_back = true;
    }
    if std::env::args().any(|a| a == "nocarry") {
        s.creature(id).unwrap().muscles.no_swing_comp = true;
    }
    // (set:key=value: a nervous-system number)
    for a in std::env::args() {
        if let Some((k, v)) = a.strip_prefix("set:").and_then(|kv| kv.split_once('=')) {
            if let Ok(v) = v.parse() {
                s.creature(id).unwrap().nerves.params.set_key(k, v);
            }
        }
    }
    if let Some(x) = xpgs() {
        let bs = s.creature(id).unwrap().bodies.clone();
        for b in bs {
            s.world.w.bodies[b].set_additional_pgs_iterations(x);
        }
    }
    (s, id)
}

struct Run {
    mode: Mode,
    steps: u32,
    max_tilt: f32,
    fell_at: f32,
    ms: f64,
    com: Vector,
}

fn run(s: &mut Sim, id: u32, secs: f32, push_at: f32, push: Vector) -> Run {
    let n = (secs * 120.0) as u32;
    let mut out = Run { mode: Mode::Stand, steps: 0, max_tilt: 0.0, fell_at: -1.0, ms: 0.0, com: Vector::ZERO };
    let t0 = Instant::now();
    for k in 0..n {
        let t = k as f32 / 120.0;
        if push.length() > 0.0 && (t - push_at).abs() < 0.5 / 120.0 {
            let c = s.creature(id).unwrap();
            let at = c.senses.parts[CHEST].com + Vector::new(0.0, 0.1, 0.0);
            let bh = c.bodies[CHEST];
            s.world.w.bodies[bh].apply_impulse_at_point(push, at, true);
        }
        s.step(1);
        let c = s.creature(id).unwrap();
        out.max_tilt = out.max_tilt.max(c.senses.tilt);
        out.steps = out.steps.max(c.nerves.balance.steps);
        if c.nerves.mode != Mode::Stand && out.fell_at < 0.0 {
            out.fell_at = t;
        }
        out.mode = c.nerves.mode;
        out.com = c.senses.com;
    }
    out.ms = t0.elapsed().as_secs_f64() * 1000.0 / n as f64;
    out
}

fn main() {
    let quick = std::env::args().any(|a| a == "quick");
    // ---- standing still
    let (mut s, id) = world_with_human(HumanSpec::default(), Vector::new(0.0, 0.0, 0.0));
    let r = run(&mut s, id, 3.0, 0.0, Vector::ZERO);
    let c = s.creature(id).unwrap();
    println!(
        "stand 3 s: {:?}, com ({:.3}, {:.3}, {:.3}), pelvis y {:.3} (stands at {:.3}), max tilt {:.1} deg, steps {}, {:.3} ms a step",
        r.mode,
        r.com.x,
        r.com.y,
        r.com.z,
        c.senses.parts[0].pos.y,
        c.plan.hip_height,
        r.max_tilt.to_degrees(),
        r.steps,
        r.ms
    );
    if quick {
        return;
    }
    // ---- pushes: from the front (pushed back), behind (forwards), the left and the right
    // (each push three times, straight and turned 10 degrees either way: near the edge of what it can take one run is a
    // coin toss, three tell more; how many it stood, and its steps on average)
    println!("\npush at the chest (N s)   forward          back             left             right            (stood of 3, mean steps)");
    let mut total = 0;
    for imp in [20.0f32, 40.0, 60.0, 80.0, 100.0, 130.0] {
        let mut line = format!("{imp:6.0}                   ");
        for dir in [Vector::Z, -Vector::Z, Vector::X, -Vector::X] {
            let (mut stood, mut steps) = (0, 0);
            for turn in [-0.17f32, 0.0, 0.17] {
                let d = Rotation::from_rotation_y(turn) * dir;
                let (mut s, id) = world_with_human(HumanSpec::default(), Vector::ZERO);
                let r = run(&mut s, id, 5.0, 1.0, d * imp);
                if r.mode == Mode::Stand {
                    stood += 1;
                }
                steps += r.steps;
            }
            total += stood;
            line += &format!("{:17}", format!("{stood}/3, {:.0} st", steps as f32 / 3.0));
        }
        println!("{line}");
    }
    println!("stood {total} of 72");
    // ---- dropped from 2 m standing
    let (mut s, id) = world_with_human(HumanSpec::default(), Vector::new(0.0, 2.0, 0.0));
    let r = run(&mut s, id, 4.0, 0.0, Vector::ZERO);
    println!("\ndropped from 2 m: {:?} after, max tilt {:.0} deg", r.mode, r.max_tilt.to_degrees());
}
