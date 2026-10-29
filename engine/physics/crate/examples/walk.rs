// A person moving by motion capture (nerves/moving.rs): walking or running on its clip, pinned to its path, knocked
// off it, and walking on. The clips are the bake's (engine/physics/tools/clip_bake.mjs, in public/data/v1/engine, out of
// git).
//   cargo run --release --offline --example walk [-- secs=12 run heading=0 turn=1.2@4 stop=8 shove=60@4 side=left
//     part=chest height=1.75 mass=75 strength=1 set:key=value quiet]
//   cargo run --release --offline --example walk -- battery [run]
// Without `battery`: every 1/4 s its mode, phase, speed up, where it is, its speed, how far off its path, the pins' force.
// `turn=a@t`: sent the way `a` (rad) from `t` s; `stop=t`: asked to stop at `t` s; `shove=Ns@t`: shoved at `part` from
// `side` (behind, front, left, right) at `t` s. `battery`: shoves of 20 to 200 N s at the chest from four sides while it
// walks, each sorted by what became of it (kept walking; staggered and walked on; fell, got up and walked on; still
// down at the end) and what each state cost a step.
use engine_physics::body;
use engine_physics::creature::clip::ClipUse;
use engine_physics::creature::human::*;
use engine_physics::creature::nerves::{Mode, Want};
use engine_physics::creature::pose::xz;
use engine_physics::creature::Creature;
use engine_physics::material;
use engine_physics::sim::Sim;
use engine_physics::world::DT;
use rapier3d::prelude::*;
use std::time::Instant;

/// the bake's clips (engine/physics/tools/clip_bake.mjs, in public/data/v1/engine, out of git)
fn load_clips(s: &mut Sim) {
    let dir = concat!(env!("CARGO_MANIFEST_DIR"), "/../../../public/data/v1/engine");
    let json = std::fs::read_to_string(format!("{dir}/clips.json")).expect("clips.json: run engine/physics/tools/clip_bake.mjs");
    let bin = std::fs::read(format!("{dir}/clips.bin")).expect("clips.bin");
    s.clips = engine_physics::creature::clip::from_bake(&json, &bin).expect("clips.json and clips.bin do not match");
}

struct Setup {
    spec: HumanSpec,
    run: bool,
    heading: f32,
    sets: Vec<(String, f32)>,
    /// may go kinematic while it walks calmly
    tier: bool,
}

fn make(o: &Setup) -> (Sim, u32) {
    let mut s = Sim::new(4096);
    body::ground(&mut s.world, 400.0, material::CONCRETE);
    load_clips(&mut s);
    let id = s.add_creature(|w, id| Creature::spawn(w, id, human(o.spec), Vector::ZERO, o.heading, Vector::ZERO)).unwrap();
    let using = if o.run { ClipUse::Run } else { ClipUse::Walk };
    let clip = s.clips.iter().position(|c| c.using == using && c.looped).expect("no walk or run clip: re-run clip_bake.mjs");
    let c = s.creature(id).unwrap();
    for (k, v) in &o.sets {
        c.nerves.params.set_key(k, *v);
    }
    c.nerves.want = Some(Want::new(clip, o.heading));
    c.tier_kinematic = o.tier;
    (s, id)
}

fn side_dir(side: &str, heading: f32) -> Vector {
    // (the body faces +z turned by heading; its left is +x turned so)
    let d = match side {
        "front" => -Vector::Z,
        "left" => -Vector::X,
        "right" => Vector::X,
        _ => Vector::Z,
    };
    Rotation::from_rotation_y(heading) * d
}

const MODES: [&str; 7] = ["stand", "fall", "air", "ground", "limp", "get up", "move"];

#[derive(Default)]
struct Costs {
    /// us and steps by state: moving, standing, reacting/down, getting up, kinematic
    us: [f64; 5],
    n: [u64; 5],
}

impl Costs {
    fn add(&mut self, mode: Mode, kinematic: bool, us: f64) {
        let k = match mode {
            _ if kinematic => 4,
            Mode::Move => 0,
            Mode::Stand => 1,
            Mode::GetUp => 3,
            _ => 2,
        };
        self.us[k] += us;
        self.n[k] += 1;
    }
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let arg = |k: &str| args.iter().find_map(|a| a.strip_prefix(&format!("{k}="))).map(|v| v.to_string());
    let num = |k: &str, d: f32| arg(k).and_then(|v| v.parse().ok()).unwrap_or(d);
    let at = |k: &str| arg(k).and_then(|v| v.split_once('@').and_then(|(a, b)| Some((a.parse::<f32>().ok()?, b.parse::<f32>().ok()?))));
    let o = Setup {
        spec: HumanSpec { height: num("height", REF_HEIGHT), mass: num("mass", REF_MASS), female: num("female", 0.0), strength: num("strength", 1.0) },
        run: args.iter().any(|a| a == "run"),
        tier: args.iter().any(|a| a == "tier"),
        heading: num("heading", 0.0),
        sets: args.iter().filter_map(|a| a.strip_prefix("set:")).filter_map(|kv| kv.split_once('=')).map(|(k, v)| (k.to_string(), v.parse().unwrap_or(0.0))).collect(),
    };
    if args.iter().any(|a| a == "fk") {
        fk(&o);
        return;
    }
    if args.iter().any(|a| a == "battery") {
        battery(&o);
        return;
    }
    let secs = num("secs", 12.0);
    let quiet = args.iter().any(|a| a == "quiet");
    let (mut s, id) = make(&o);
    let shove = at("shove");
    let turn = at("turn");
    let stop = arg("stop").and_then(|v| v.parse::<f32>().ok());
    let side = arg("side").unwrap_or_else(|| "behind".into());
    // (route=square: round a 6 m square turning left, as the ragdoll page's Walking scene steers it; route=back: there
    // and back over 8 m)
    let route: Vec<(f32, f32)> = match arg("route").as_deref() {
        Some("square") => vec![(0.0, 6.0), (6.0, 6.0), (6.0, 0.0), (0.0, 0.0)],
        Some("back") => vec![(0.0, 8.0), (0.0, 0.0)],
        _ => vec![],
    };
    let mut leg = 0usize;
    // (ball=kg@m/s@t: a ball thrown at its chest from its left at t, 3 m off; its speed after, to tell a body that took
    // the blow from one that stood like a wall)
    let ball = arg("ball").and_then(|v| {
        let p: Vec<f32> = v.split('@').filter_map(|x| x.parse().ok()).collect();
        (p.len() == 3).then(|| (p[0], p[1], p[2]))
    });
    let mut ball_item: Option<u32> = None;
    let part = arg("part").unwrap_or_else(|| "chest".into());
    let steps = (secs / DT) as usize;
    let mut costs = Costs::default();
    let mut last_mode = Mode::Stand;
    let (mut let_go, mut falls, mut moving, mut kin) = (0, 0, 0.0f32, 0.0f32);
    for k in 0..steps {
        let t = k as f32 * DT;
        if let Some((ns, when)) = shove {
            if (t - when).abs() < DT * 0.5 {
                let c = s.creatures[id as usize].as_mut().unwrap();
                let pi = c.plan.index(&part).unwrap_or(2);
                let ps = c.senses.parts[pi];
                let d = side_dir(&side, c.nerves.mover.yaw);
                c.push(&mut s.world, pi, d * ns, ps.com);
                println!("  -- shoved {ns} N s at the {part} from {side}");
            }
        }
        if let Some((a, when)) = turn {
            if (t - when).abs() < DT * 0.5 {
                if let Some(w) = s.creature(id).unwrap().nerves.want.as_mut() {
                    w.heading = a;
                }
                println!("  -- sent the way {a} rad");
            }
        }
        if let Some((kg, v, when)) = ball {
            if (t - when).abs() < DT * 0.5 {
                let c = s.creature(id).unwrap();
                let (at, yaw) = (c.senses.parts[2].com, c.nerves.mover.yaw);
                // (its left is +x turned by its heading; aimed a little ahead, where it will be)
                let left = Rotation::from_rotation_y(yaw) * Vector::X;
                let ahead = Rotation::from_rotation_y(yaw) * Vector::Z * 1.4 * (3.0 / v);
                let from = at + left * 3.0;
                let dir = (at + ahead - from).normalize();
                ball_item = engine_physics::body::spawn(&mut s.world, engine_physics::body::BodyDesc {
                    prims: vec![engine_physics::body::prim(engine_physics::world::P_SPHERE, [0.15, 0.0, 0.0, 0.0])],
                    material: engine_physics::material::RUBBER,
                    pos: from,
                    linvel: dir * v,
                    mass: kg,
                    ccd: true,
                    ..Default::default()
                });
                println!("  -- ball {kg} kg at {v} m/s from its left");
            }
            if let Some(it) = ball_item {
                if (t - when - 0.8).abs() < DT * 0.5 {
                    let bh = s.world.items[it as usize].body;
                    let bv = s.world.w.bodies[bh].linvel();
                    println!("  -- the ball 0.8 s on: {:.2} m/s ({:.2} across, {:.2} back towards where it came from)", bv.length(), bv.length(), -bv.dot((s.world.w.bodies[bh].translation() - s.creature(id).unwrap().senses.com).normalize_or_zero()));
                }
            }
        }
        if !route.is_empty() && k % 4 == 0 {
            let c = s.creature(id).unwrap();
            let com = c.senses.com;
            let (mut tx, mut tz) = route[leg % route.len()];
            if (tx - com.x).hypot(tz - com.z) < 0.8 {
                leg += 1;
                println!("  -- corner {leg}");
                (tx, tz) = route[leg % route.len()];
            }
            if let Some(w) = c.nerves.want.as_mut() {
                w.heading = (tx - com.x).atan2(tz - com.z);
            }
        }
        if stop.is_some_and(|w| (t - w).abs() < DT * 0.5) {
            s.creature(id).unwrap().nerves.want = None;
            println!("  -- asked to stop");
        }
        let t0 = Instant::now();
        s.step(1);
        let us = t0.elapsed().as_secs_f64() * 1e6;
        if args.iter().any(|a| a == "dbgk") && t > 2.5 && t < 3.3 {
            let c = s.creatures[id as usize].as_ref().unwrap();
            let b = &s.world.w.bodies[c.bodies[0]];
            println!("{t:6.3} kin {} type {:?} body ({:.3} {:.3} {:.3}) senses ({:.3} {:.3}) root ({:.3} {:.3}) clip t {:.3} go {:.2} phase {:?}",
                c.kinematic, b.body_type(), b.translation().x, b.translation().y, b.translation().z, c.senses.parts[0].pos.x, c.senses.parts[0].pos.z,
                c.nerves.mover.root.0.x, c.nerves.mover.root.0.z, c.nerves.mover.t, c.nerves.mover.go, c.nerves.mover.phase);
        }
        let c = s.creature(id).unwrap();
        costs.add(c.nerves.mode, c.kinematic, us);
        let mode = c.nerves.mode;
        if last_mode == Mode::Move && mode == Mode::Stand && c.nerves.want.is_some() {
            let_go += 1;
        }
        if mode == Mode::Fall && last_mode != Mode::Fall {
            falls += 1;
        }
        if mode == Mode::Move {
            moving += DT;
        }
        if c.kinematic {
            kin += DT;
        }
        if args.iter().any(|a| a == "dbgt") && mode == Mode::Move && k % 6 == 0 {
            let plan = c.plan.clone();
            let p = c.nerves.params.clone();
            let senses = c.senses.clone();
            let f = c.nerves.mover.pins(&plan, &senses, &p, 9.81);
            let cap = p.get(engine_physics::creature::nerves::params::P::MoveTorque) * plan.scale_mass * plan.scale_len * 0.5;
            let hd = c.nerves.mover.handles;
            let yaw_err = |k: usize| {
                let q = hd[k].rot * senses.parts[hd[k].part].rot.inverse();
                let q = if q.w < 0.0 { -q } else { q };
                let (ax, ang) = q.to_axis_angle();
                (ax * ang).y
            };
            println!("    torque pelvis ({:6.1} {:6.1} {:6.1}) chest ({:6.1} {:6.1} {:6.1}) cap {:.0}  yaw err pelvis {:5.2} chest {:5.2}  spin y {:5.2}",
                f[0].2.x, f[0].2.y, f[0].2.z, f[1].2.x, f[1].2.y, f[1].2.z, cap, yaw_err(0), yaw_err(1), senses.parts[0].angvel.y);
        }
        if args.iter().any(|a| a == "dbg") && mode == Mode::Move && k % 6 == 0 {
            let m = &c.nerves.mover;
            let (fl, fr) = (13usize, 16usize);
            println!(
                "{:6.2}s t {:.3} clip touch {}{} body {}{} load {:4.0} {:4.0}  pin ({:5.2} {:4.2} {:5.2}) at ({:5.2} {:4.2} {:5.2}) pin v {:4.2} body v {:4.2}  feet z {:5.2} {:5.2}  yaw {:5.2} body {:5.2} lean {:4.1} up ({:5.2} {:5.2})",
                t,
                m.t,
                (m.touch >> fl) & 1,
                (m.touch >> fr) & 1,
                (c.senses.contact >> fl) & 1,
                (c.senses.contact >> fr) & 1,
                c.senses.foot_load[0],
                c.senses.foot_load[1],
                m.handles[0].pos.x,
                m.handles[0].pos.y,
                m.handles[0].pos.z,
                c.senses.parts[0].pos.x,
                c.senses.parts[0].pos.y,
                c.senses.parts[0].pos.z,
                m.handles[0].vel.z,
                c.senses.parts[0].vel.z,
                c.senses.parts[fl].pos.z,
                c.senses.parts[fr].pos.z,
                m.yaw,
                engine_physics::creature::pose::heading_of(c.senses.parts[0].rot),
                m.lean.to_degrees(),
                c.senses.up.x,
                c.senses.up.z,
            );
        }
        if !quiet && (k % 30 == 0 || mode != last_mode) {
            let m = &c.nerves.mover;
            let pel = c.senses.parts[0].pos;
            println!(
                "{t:5.2}s {:7}{} {:?} go {:.2} at ({:6.2}, {:4.2}, {:6.2}) {:4.2} m/s off {:4.2} pins {:3.0}% tilt {:4.1} deg steps {}",
                MODES[mode as usize],
                if c.kinematic { "K" } else { " " },
                m.phase,
                m.go,
                pel.x,
                pel.y,
                pel.z,
                xz(c.senses.vel).length(),
                m.off,
                m.help * 100.0,
                c.senses.tilt.to_degrees(),
                c.nerves.balance.steps,
            );
        }
        last_mode = mode;
    }
    let c = s.creature(id).unwrap();
    let at = c.senses.parts[0].pos;
    println!("{secs} s: moving {moving:.1} s ({kin:.1} s kinematic), let go {let_go} times, fell {falls} times; ends {} at ({:.2}, {:.2}), {:.1} m from the start", MODES[c.nerves.mode as usize], at.x, at.z, xz(at).length());
    print_costs(&costs);
    if args.iter().any(|a| a == "tier") {
        // (the wake query alone, 2000 times where it ended)
        let c = s.creatures[id as usize].as_ref().unwrap();
        let t0 = Instant::now();
        let mut n = 0;
        for _ in 0..2000 {
            n += c.near(&s.world) as u32;
        }
        println!("wake query: {:.2} us each ({n} near)", t0.elapsed().as_secs_f64() * 1e6 / 2000.0);
    }
}

fn print_costs(c: &Costs) {
    let names = ["moving", "standing", "reacting or down", "getting up", "kinematic"];
    let mut line = String::from("cost a step (us, natively, mean):");
    for k in 0..5 {
        if c.n[k] > 0 {
            line += &format!("  {} {:.1} ({} steps)", names[k], c.us[k] / c.n[k] as f64, c.n[k]);
        }
    }
    println!("{line}");
}

/// Shoves at the chest while it walks: what became of it.
fn battery(o: &Setup) {
    let sides = ["behind", "front", "left", "right"];
    let mut costs = Costs::default();
    println!("shove at the chest while {} (N s)   {:30}{:30}{:30}{:30}", if o.run { "running" } else { "walking" }, sides[0], sides[1], sides[2], sides[3]);
    for ns in [20.0f32, 40.0, 60.0, 80.0, 120.0, 160.0, 200.0] {
        let mut line = format!("{ns:6.0}                              ");
        for side in sides {
            let (mut s, id) = make(o);
            let (mut left, mut fell, mut back_at) = (false, false, -1.0f32);
            let (mut min_mode, mut steps) = (Mode::Move, 0);
            let shove_at = 4.0;
            let end = 20.0;
            for k in 0..(end / DT) as usize {
                let t = k as f32 * DT;
                if (t - shove_at).abs() < DT * 0.5 {
                    let c = s.creatures[id as usize].as_mut().unwrap();
                    let ps = c.senses.parts[2];
                    let d = side_dir(side, c.nerves.mover.yaw);
                    c.push(&mut s.world, 2, d * ns, ps.com);
                }
                let t0 = Instant::now();
                s.step(1);
                let us = t0.elapsed().as_secs_f64() * 1e6;
                let c = s.creature(id).unwrap();
                costs.add(c.nerves.mode, c.kinematic, us);
                if t > shove_at {
                    let m = c.nerves.mode;
                    if m != Mode::Move && !left {
                        left = true;
                    }
                    if matches!(m, Mode::Fall | Mode::Ground | Mode::Limp | Mode::GetUp) {
                        fell = true;
                        min_mode = m;
                    }
                    steps = steps.max(c.nerves.balance.steps);
                    if left && m == Mode::Move && back_at < 0.0 {
                        back_at = t - shove_at;
                    }
                }
            }
            let _ = min_mode;
            let what = if !left {
                "kept walking".to_string()
            } else if back_at >= 0.0 && !fell {
                format!("{steps} steps, on at {back_at:.1}s")
            } else if back_at >= 0.0 {
                format!("fell, up, on at {back_at:.1}s")
            } else if fell {
                "fell, not walking".to_string()
            } else {
                format!("{steps} steps, not walking")
            };
            line += &format!("{what:30}");
        }
        println!("{line}");
    }
    print_costs(&costs);
}

/// (fk) the clip laid on this body by its joints alone: each frame, the soles' heel and toe heights over the ground and
/// what the clip says touches it, the pelvis's height and lean
fn fk(o: &Setup) {
    use engine_physics::creature::pose::REST;
    let (s, id) = make(o);
    let mut s = s;
    let c = s.creature(id).unwrap();
    let plan = c.plan.clone();
    let using = if o.run { ClipUse::Run } else { ClipUse::Walk };
    let clip = s.clips.iter().find(|c| c.using == using).unwrap();
    let mut pose = REST;
    fn place(plan: &engine_physics::creature::plan::BodyPlan, pose: &engine_physics::creature::pose::Pose, root: Vector, rot: Rotation, i: usize) -> (Vector, Rotation) {
        let par = plan.parts[i].parent;
        if par < 0 {
            return (root, rot);
        }
        let (p, r) = place(plan, pose, root, rot, par as usize);
        (p + r * (plan.parts[i].joint - plan.parts[par as usize].joint), r * pose[i])
    }
    println!("frame touch(L R)  L heel  toe    R heel  toe   (cm over the ground)  pelvis y  lean fwd  lean side (deg)");
    for f in 0..clip.len {
        let smp = clip.sample(f as f32 / clip.fps, &mut pose);
        let root = smp.pos * plan.scale_len;
        let mut line = format!("{f:5} {}{}            ", (smp.touch >> 13) & 1, (smp.touch >> 16) & 1);
        for foot in [13usize, 16] {
            let (p, r) = place(&plan, &pose, root, smp.rot, foot);
            let pr = &plan.parts[foot].prims[0];
            let c = pr.local.translation;
            let heel = p + r * (c + Vector::new(0.0, -pr.dims[1], -pr.dims[2]));
            let toe = p + r * (c + Vector::new(0.0, -pr.dims[1], pr.dims[2]));
            line += &format!("{:6.1} {:6.1}  ", heel.y * 100.0, toe.y * 100.0);
        }
        let up = smp.rot * Vector::Y;
        line += &format!("   {:.3}   {:6.1}   {:6.1}", root.y, up.z.asin().to_degrees(), up.x.asin().to_degrees());
        println!("{line}");
    }
}
