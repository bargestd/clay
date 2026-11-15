// A person on uneven ground: standing on slopes and with a foot on a kerb, shoved there, and walking over kerbs, a ramp,
// stairs and a ledge. The ground is fixed boxes on the flat floor (a slope is a box turned); the person faces +z.
//   cargo run --release --offline --example ground [-- stand|push|walk set:key=value height= mass= female= strength=
//     only=<ground name's start> each trace [build=0|1|2 back=0|0.35 every=15] dbg]
// stand: 10 s, what became of it (still standing, steps, the most it leaned, how far its centre drifted). push: shoved
// at the chest from four sides on a slope and in front of a kerb. walk: 12 s on the walk clip towards +z over each
// ground, three builds from two starts each (a single walk near an edge is a coin toss): how many walked through, let
// go of the walk and walked on, or fell. each: every walk's outcome; trace: one walk (build, back) every `every` steps,
// the walk's grounds, the feet, the pins, the loads, the knees. set:body.feel_ground=0 is the body before D18.
use engine_physics::body::{self, BodyDesc};
use engine_physics::creature::clip::ClipUse;
use engine_physics::creature::human::*;
use engine_physics::creature::nerves::{Mode, Want};
use engine_physics::creature::Creature;
use engine_physics::material;
use engine_physics::sim::Sim;
use engine_physics::world::{DT, P_BOX};
use rapier3d::prelude::*;

const MODES: [&str; 7] = ["stand", "fall", "air", "ground", "limp", "get up", "move"];

fn load_clips(s: &mut Sim) {
    let dir = concat!(env!("CARGO_MANIFEST_DIR"), "/../../../public/data/v1/engine");
    let json = std::fs::read_to_string(format!("{dir}/clips.json")).expect("clips.json: run engine/physics/tools/clip_bake.mjs");
    let bin = std::fs::read(format!("{dir}/clips.bin")).expect("clips.bin");
    s.clips = engine_physics::creature::clip::from_bake(&json, &bin).expect("clips.json and clips.bin do not match");
}

/// a fixed box: its centre, half sizes, turned `rot`
fn slab(s: &mut Sim, at: Vector, half: Vector, rot: Rotation) {
    body::spawn(&mut s.world, BodyDesc {
        prims: vec![body::prim(P_BOX, [half.x, half.y, half.z, 0.0])],
        material: material::CONCRETE,
        pos: at,
        rot,
        fixed: true,
        ..Default::default()
    });
}

/// A slab whose top runs from `z0` to `z1` (and x over -4..4) at height `top`.
fn block(s: &mut Sim, z0: f32, z1: f32, top: f32) {
    slab(s, Vector::new(0.0, top * 0.5, (z0 + z1) * 0.5), Vector::new(4.0, top * 0.5, (z1 - z0) * 0.5), Rotation::IDENTITY);
}

#[derive(Clone, Copy, Debug)]
enum Ground {
    Flat,
    /// rising towards +z by this many degrees, through the origin
    Slope(f32),
    /// a kerb this high under x > 0 (the left foot)
    KerbLeft(f32),
    /// a kerb this high from z = 0.3 on
    KerbAhead(f32),
    /// on a kerb this high that ends at z = 1.5
    KerbDown(f32),
    /// level to z = 1, then rising by this many degrees
    Ramp(f32),
    /// level, a flat 2 m wide landing beyond a 10 degree ramp down from z = 1 (from a 0.35 m platform)
    RampDown(f32),
    /// stairs up from z = 1.2: steps of rise and going, this many
    StairsUp(f32, f32, u32),
    /// stairs down from a landing, from z = 1.2
    StairsDown(f32, f32, u32),
    /// on a platform this high that ends at z = 1.5
    Ledge(f32),
}

/// the ground's height at (x, z)
fn height(g: Ground, x: f32, z: f32) -> f32 {
    match g {
        Ground::Flat => 0.0,
        Ground::Slope(d) => z * d.to_radians().tan(),
        Ground::KerbLeft(h) => if x > 0.0 { h } else { 0.0 },
        Ground::KerbAhead(h) => if z > 0.3 { h } else { 0.0 },
        Ground::KerbDown(h) | Ground::Ledge(h) => if z < 1.5 { h } else { 0.0 },
        Ground::Ramp(d) => (z - 1.0).max(0.0) * d.to_radians().tan(),
        Ground::RampDown(d) => (0.35 - (z - 1.0).max(0.0) * d.to_radians().tan()).max(0.0),
        Ground::StairsUp(r, g2, n) => (((z - 1.2) / g2).floor() + 1.0).clamp(0.0, n as f32) * r,
        Ground::StairsDown(r, g2, n) => (n as f32 - (((z - 1.2) / g2).floor() + 1.0).clamp(0.0, n as f32)) * r,
    }
}

fn build(s: &mut Sim, g: Ground) {
    match g {
        Ground::Flat => {}
        Ground::Slope(d) => {
            let a = -d.to_radians();
            let rot = Rotation::from_rotation_x(a);
            let n = rot * Vector::Y;
            slab(s, Vector::ZERO - n * 0.5, Vector::new(4.0, 0.5, 12.0), rot);
        }
        Ground::KerbLeft(h) => slab(s, Vector::new(1.5, h * 0.5, 0.0), Vector::new(1.5, h * 0.5, 3.0), Rotation::IDENTITY),
        Ground::KerbAhead(h) => block(s, 0.3, 12.0, h),
        Ground::KerbDown(h) | Ground::Ledge(h) => block(s, -4.0, 1.5, h),
        Ground::Ramp(d) => {
            let a = -d.to_radians();
            let rot = Rotation::from_rotation_x(a);
            let (n, along) = (rot * Vector::Y, rot * Vector::Z);
            // (its top from z = 1 on, rising)
            slab(s, Vector::new(0.0, 0.0, 1.0) + along * 8.0 - n * 0.5, Vector::new(4.0, 0.5, 8.0), rot);
        }
        Ground::RampDown(d) => {
            block(s, -4.0, 1.0, 0.35);
            let a = d.to_radians();
            let rot = Rotation::from_rotation_x(a);
            let (n, along) = (rot * Vector::Y, rot * Vector::Z);
            let len = 0.35 / a.sin();
            slab(s, Vector::new(0.0, 0.35, 1.0) + along * (len * 0.5) - n * 0.25, Vector::new(4.0, 0.25, len * 0.5), rot);
        }
        Ground::StairsUp(r, g2, n) => {
            for i in 0..n {
                let z0 = 1.2 + i as f32 * g2;
                block(s, z0, if i + 1 == n { z0 + 4.0 } else { z0 + g2 }, (i + 1) as f32 * r);
            }
        }
        Ground::StairsDown(r, g2, n) => {
            block(s, -4.0, 1.2, n as f32 * r);
            for i in 1..n {
                let z0 = 1.2 + (i - 1) as f32 * g2;
                block(s, z0, z0 + g2, (n - i) as f32 * r);
            }
        }
    }
}

struct Setup {
    spec: HumanSpec,
    sets: Vec<(String, f32)>,
}

fn make(o: &Setup, g: Ground, heading: f32) -> (Sim, u32) {
    make_at(o, o.spec, g, heading, 0.0)
}

/// (set down `back` m back along -z: the ground then meets it at another point of its walk's cycle)
fn make_at(o: &Setup, spec: HumanSpec, g: Ground, heading: f32, back: f32) -> (Sim, u32) {
    let mut s = Sim::new(4096);
    body::ground(&mut s.world, 400.0, material::CONCRETE);
    build(&mut s, g);
    load_clips(&mut s);
    // (set down with its higher foot on the ground: the feet are 9 cm either side of the middle)
    let left = Rotation::from_rotation_y(heading) * Vector::X * 0.09;
    let y = height(g, left.x, left.z - back).max(height(g, -left.x, -left.z - back)) + 0.005;
    let id = s.add_creature(|w, id| Creature::spawn(w, id, human(spec), Vector::new(0.0, y, -back), heading, Vector::ZERO)).unwrap();
    let c = s.creature(id).unwrap();
    for (k, v) in &o.sets {
        c.nerves.params.set_key(k, *v);
    }
    (s, id)
}

struct Run {
    mode: usize,
    steps: u32,
    lean: f32,
    drift: f32,
    fell: bool,
    /// where it got to (z) and the feet's heights there over the ground under them
    z: f32,
    let_go: u32,
    feet: [f32; 2],
}

/// (trace every this many steps: every=)
fn num_every() -> u32 {
    std::env::args().find_map(|a| a.strip_prefix("every=").and_then(|v| v.parse().ok())).unwrap_or(15)
}

fn run(s: &mut Sim, id: u32, secs: f32, push: Option<(f32, Vector)>) -> Run {
    run_on(s, id, secs, push, Ground::Flat)
}

fn run_on(s: &mut Sim, id: u32, secs: f32, push: Option<(f32, Vector)>, g: Ground) -> Run {
    let start = s.creature(id).unwrap().senses.com;
    let mut r = Run { mode: 0, steps: 0, lean: 0.0, drift: 0.0, fell: false, z: 0.0, let_go: 0, feet: [0.0; 2] };
    let mut was_move = false;
    for k in 0..(secs / DT) as u32 {
        let t = k as f32 * DT;
        if let Some((when, j)) = push {
            if (t - when).abs() < DT * 0.5 {
                let c = s.creature(id).unwrap();
                let (bh, at) = (c.bodies[CHEST], c.senses.parts[CHEST].com + Vector::new(0.0, 0.1, 0.0));
                s.world.w.bodies[bh].apply_impulse_at_point(j, at, true);
            }
        }
        s.step(1);
        let c = s.creature(id).unwrap();
        let m = c.nerves.mode;
        if std::env::args().any(|a| a == "trace") && k % num_every() == 0 {
            let (gy, fl, wg) = c.nerves.mover.grounds();
            let fy = |j: usize| c.senses.parts[c.plan.limbs.legs[j][2]].pos.y;
            let sup = |j: usize| c.senses.support & (1 << c.plan.limbs.legs[j][2]) != 0;
            let clip = |j: usize| c.nerves.mover.touch & (1 << c.plan.limbs.legs[j][2]) != 0;
            let knee = |j: usize| { let l = &c.plan.limbs.legs[j]; c.senses.parts[l[0]].rot.angle_between(c.senses.parts[l[1]].rot).to_degrees() };
            println!("    {:5.2} s {:6} z {:5.2} pelvis y {:.2}  walk ground {:.2} floors {:.2} {:.2} bumps {:.2} {:.2}  ankles {:.2} {:.2}  off {:.2} help {:.2} tilt {:.2} stumble {:.2}  load {:4.0} {:4.0} N  down {}{} clip {}{} knees {:3.0} {:3.0}",
                t, MODES[m as usize], c.senses.com.z, c.senses.parts[0].pos.y, gy, fl[0], fl[1], wg[0], wg[1], fy(0), fy(1), c.nerves.mover.off, c.nerves.mover.help, c.senses.tilt, c.nerves.mover.stumble,
                c.senses.foot_load[0], c.senses.foot_load[1], sup(0) as u8, sup(1) as u8, clip(0) as u8, clip(1) as u8, knee(0), knee(1));
            let hd = &c.nerves.mover.handles[0];
            let d = hd.pos - c.senses.parts[hd.part].pos;
            println!("        pelvis behind its pin by {:+.3} along, {:+.3} up, {:+.3} across; pin speed {:.2} m/s, pelvis {:.2}", d.z, d.y, d.x, hd.vel.length(), c.senses.parts[hd.part].vel.length());
            for j in 0..2 {
                let f = &c.senses.parts[c.plan.limbs.legs[j][2]];
                let sole = f.pos + f.rot * Vector::new(0.0, 0.0, c.plan.foot_len * (0.5 - c.plan.ankle_along));
                println!("        foot {j}: sole at z {:.2} y {:.2}, felt {:.3}, the ground there {:.3}", sole.z, sole.y, c.senses.foot_ground[j].0, height(g, sole.x, sole.z));
            }
        }
        if std::env::args().any(|a| a == "dbg") && k % 30 == 0 && t < 3.0 {
            println!("    {:.2} s ground_y {:.4} feet {:.4} {:.4} n {:.3?} {:.3?} probes {}", t, c.senses.ground_y, c.senses.foot_ground[0].0, c.senses.foot_ground[1].0, c.senses.foot_ground[0].1, c.senses.foot_ground[1].1, c.senses.probe_n);
        }
        if t > 1.0 {
            r.lean = r.lean.max(c.senses.lean);
        }
        r.steps = r.steps.max(c.nerves.balance.steps);
        if matches!(m, Mode::Fall | Mode::Ground | Mode::Limp | Mode::GetUp) {
            r.fell = true;
        }
        let is_move = m == Mode::Move;
        if was_move && !is_move {
            r.let_go += 1;
        }
        was_move = is_move;
        r.mode = m as usize;
    }
    let c = s.creature(id).unwrap();
    r.drift = Vector::new(c.senses.com.x - start.x, 0.0, c.senses.com.z - start.z).length();
    r.z = c.senses.com.z;
    for k in 0..2 {
        let f = c.plan.limbs.legs[k][2];
        r.feet[k] = c.senses.parts[f].pos.y - c.senses.foot_ground[k].0;
    }
    r
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let arg = |k: &str| args.iter().find_map(|a| a.strip_prefix(&format!("{k}="))).map(|v| v.to_string());
    let num = |k: &str, d: f32| arg(k).and_then(|v| v.parse().ok()).unwrap_or(d);
    let o = Setup {
        spec: HumanSpec { height: num("height", REF_HEIGHT), mass: num("mass", REF_MASS), female: num("female", 0.0), strength: num("strength", 1.0) },
        sets: args.iter().filter_map(|a| a.strip_prefix("set:")).filter_map(|kv| kv.split_once('=')).map(|(k, v)| (k.to_string(), v.parse().unwrap_or(0.0))).collect(),
    };
    let all = !args.iter().any(|a| a == "stand" || a == "push" || a == "walk");
    let want = |w: &str| all || args.iter().any(|a| a == w);
    let half_pi = std::f32::consts::FRAC_PI_2;
    if want("stand") {
        println!("standing 10 s                     end      steps  most lean  drift");
        for (name, g, h) in [
            ("flat", Ground::Flat, 0.0),
            ("slope 10, facing up", Ground::Slope(10.0), 0.0),
            ("slope 10, across", Ground::Slope(10.0), half_pi),
            ("slope 10, facing down", Ground::Slope(10.0), std::f32::consts::PI),
            ("slope 20, facing up", Ground::Slope(20.0), 0.0),
            ("slope 20, across", Ground::Slope(20.0), half_pi),
            ("left foot on a 15 cm kerb", Ground::KerbLeft(0.15), 0.0),
            ("left foot on a 30 cm step", Ground::KerbLeft(0.30), 0.0),
        ] {
            let (mut s, id) = make(&o, g, h);
            let r = run(&mut s, id, 10.0, None);
            println!("  {name:30} {:8} {:5}  {:6.1} deg  {:4.2} m{}", MODES[r.mode], r.steps, r.lean.to_degrees(), r.drift, if r.fell { "  (fell)" } else { "" });
        }
    }
    if want("push") {
        println!("\nshoved at the chest at 2 s (N s)  forward       back          left          right");
        for (name, g, h, ns) in [
            ("flat 60", Ground::Flat, 0.0, 60.0),
            ("slope 10 up, 60", Ground::Slope(10.0), 0.0, 60.0),
            ("slope 10 across, 60", Ground::Slope(10.0), half_pi, 60.0),
            ("kerb ahead 15 cm, 60", Ground::KerbAhead(0.15), 0.0, 60.0),
            ("kerb ahead 15 cm, 80", Ground::KerbAhead(0.15), 0.0, 80.0),
            ("kerb under left foot, 60", Ground::KerbLeft(0.15), 0.0, 60.0),
        ] {
            let mut line = format!("  {name:32}");
            for dir in [Vector::Z, -Vector::Z, Vector::X, -Vector::X] {
                let (mut s, id) = make(&o, g, h);
                let j = Rotation::from_rotation_y(h) * dir * ns;
                let r = run(&mut s, id, 7.0, Some((2.0, j)));
                line += &format!(" {:13}", if r.fell { "fell".to_string() } else { format!("stood, {} st", r.steps) });
            }
            println!("{line}");
        }
    }
    if want("walk") {
        // (each ground three builds (the reference man, a 50 kg woman, 1.95 m 95 kg) from two starts (0 and 0.35 m back:
        // another point of the walk's cycle at the ground's edge): a single walk is a coin toss near an edge)
        println!("\nwalking 12 s towards +z, 6 walks    walked through  let go, walked on  fell  mean got to (z)");
        let builds = [
            o.spec,
            HumanSpec { female: 1.0, mass: 50.0, ..o.spec },
            HumanSpec { height: 1.95, mass: 95.0, ..o.spec },
        ];
        let trace = args.iter().any(|a| a == "trace");
        let (mut tot_through, mut tot_fell, mut n_grounds) = (0, 0, 0);
        for (name, g) in [
            ("flat", Ground::Flat),
            ("kerb up 15 cm", Ground::KerbAhead(0.15)),
            ("kerb down 15 cm", Ground::KerbDown(0.15)),
            ("ramp up 10 deg", Ground::Ramp(10.0)),
            ("ramp down 10 deg", Ground::RampDown(10.0)),
            ("on a slope 10, up", Ground::Slope(10.0)),
            ("on a slope 10, down", Ground::Slope(-10.0)),
            ("stairs up 17/28 x5", Ground::StairsUp(0.17, 0.28, 5)),
            ("stairs down 17/28 x5", Ground::StairsDown(0.17, 0.28, 5)),
            ("ledge 30 cm", Ground::Ledge(0.30)),
            ("ledge 60 cm", Ground::Ledge(0.60)),
        ] {
            if let Some(only) = arg("only") {
                if !name.starts_with(only.as_str()) {
                    continue;
                }
            }
            let (mut through, mut on, mut fell, mut z) = (0, 0, 0, 0.0);
            for (bi, spec) in builds.iter().enumerate() {
                for back in [0.0, 0.35] {
                    if trace && (bi != num("build", 0.0) as usize || back != num("back", 0.0)) {
                        continue;
                    }
                    let (mut s, id) = make_at(&o, *spec, g, 0.0, back);
                    let clip = s.clips.iter().position(|c| c.using == ClipUse::Walk && c.looped).expect("no walk clip");
                    s.creature(id).unwrap().nerves.want = Some(Want::new(clip, 0.0));
                    let r = run_on(&mut s, id, 12.0, None, g);
                    if args.iter().any(|a| a == "each") {
                        println!("      build {bi} back {back}: got to {:.2}, let go {}, fell {}", r.z, r.let_go, r.fell);
                    }
                    if r.fell {
                        fell += 1;
                    } else if r.let_go > 0 {
                        on += 1;
                    } else {
                        through += 1;
                    }
                    z += r.z / 6.0;
                }
            }
            tot_through += through;
            tot_fell += fell;
            n_grounds += 1;
            println!("  {name:32}   {through}               {on}                  {fell}    {z:6.2}");
        }
        println!("  all: {tot_through} of {} walked through, {tot_fell} fell", 6 * n_grounds);
    }
}
