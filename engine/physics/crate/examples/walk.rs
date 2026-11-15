// A person moving by motion capture (nerves/moving.rs): walking or running on its clip, pinned to its path, knocked
// off it, and walking on. The clips are the bake's (engine/physics/tools/clip_bake.mjs, in public/data/v1/engine, out of
// git).
//   cargo run --release --offline --example walk [-- secs=12 run heading=0 turn=1.2@4 stop=8 shove=60@4 side=left
//     part=chest height=1.75 mass=75 strength=1 set:key=value quiet film=path route=square|back|big tier dbgm=from@to]
//   cargo run --release --offline --example walk -- battery [run]
//   cargo run --release --offline --example walk -- staggers [run]
//   cargo run --release --offline --example walk -- runfalls [phases=5]|trips
// Without `battery`: every 1/4 s its mode, phase, speed up, where it is, its speed, how far off its path, the pins' force.
// `turn=a@t`: sent the way `a` (rad) from `t` s; `stop=t`: asked to stop at `t` s; `shove=Ns@t`: shoved at `part` from
// `side` (behind, front, left, right) at `t` s. `battery`: shoves of 20 to 200 N s at the chest from four sides while it
// walks, each sorted by what became of it (kept walking; staggered and walked on; fell, got up and walked on; still
// down at the end) and what each state cost a step. `staggers`: shoves of 60 to 200 N s from four sides, each at five
// points of the walk's cycle, and what the stagger was: walked through, staggered and walked on, or fell; the steps it
// took and how long it stayed on its feet.
use engine_physics::body;
use engine_physics::creature::clip::ClipUse;
use engine_physics::creature::human::*;
use engine_physics::creature::nerves::{Mode, Want};
use engine_physics::creature::plan::Role;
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
    if args.iter().any(|a| a == "staggers") {
        staggers(&o);
        return;
    }
    if args.iter().any(|a| a == "trips") {
        trips(&o);
        return;
    }
    if args.iter().any(|a| a == "runfalls") {
        runfalls(&o, num("phases", 5.0) as usize);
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
        // (route=big: round a 30 m square, for a run)
        Some("big") => vec![(0.0, 30.0), (30.0, 30.0), (30.0, 0.0), (0.0, 0.0)],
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
    let mut film = arg("film").map(|p| std::fs::File::create(p).expect("film: cannot write there"));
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
        // (film=path: every part's joint and centre of mass 24 times a second from just before the shove to 2.5 s after,
        // for a strip of pictures: engine/physics/tools/film.mjs)
        if let (Some(f), Some((_, when))) = (film.as_mut(), shove) {
            if t > when - 0.25 && t < when + 2.5 && k % 5 == 0 {
                use std::io::Write;
                let parts: Vec<String> = c.senses.parts[..c.senses.n].iter().map(|p| format!("[{:.3},{:.3},{:.3},{:.3},{:.3},{:.3}]", p.pos.x, p.pos.y, p.pos.z, p.com.x, p.com.y, p.com.z)).collect();
                let parents: Vec<String> = c.plan.parts.iter().map(|d| d.parent.to_string()).collect();
                writeln!(f, "{{\"t\":{:.3},\"mode\":\"{}\",\"steps\":{},\"swing\":{},\"urgency\":{:.2},\"support\":{},\"parents\":[{}],\"parts\":[{}]}}",
                    t - when, MODES[mode as usize], c.nerves.balance.steps, c.nerves.balance.swing, c.nerves.balance.urgency, c.senses.support, parents.join(","), parts.join(",")).unwrap();
            }
        }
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
        // (dbgm=from@to: the legs' muscles each step between those times: asked speed, speed, gravity's torque held, the
        // torque given against its cap, about each joint's first axis)
        if let Some((a0, a1)) = arg("dbgm").and_then(|v| v.split_once('@').map(|(x, y)| (x.parse::<f32>().unwrap_or(0.0), y.parse::<f32>().unwrap_or(0.0)))) {
            if t >= a0 && t <= a1 {
                let m = &c.muscles;
                let mut line = format!("{t:6.3} {:5} clip {}{} body {}{} pel y {:4.2} |", MODES[mode as usize], (c.nerves.mover.touch >> 13) & 1, (c.nerves.mover.touch >> 16) & 1, (c.senses.contact >> 13) & 1, (c.senses.contact >> 16) & 1, c.senses.parts[0].pos.y);
                for i in [11usize, 12, 13, 14, 15, 16] {
                    let d = m.dbg[i];
                    line += &format!(" {} w {:5.1}/{:5.1} tq {:5.0}/{:4.0}", &c.plan.parts[i].name[..2], d[0], d[1], d[4], m.cap[i][0]);
                }
                println!("{line}");
            }
        }
        if args.iter().any(|a| a == "dbgs") && mode == Mode::Move && c.nerves.mover.stumble_t >= 0.0 && k % 3 == 0 {
            let m = &c.nerves.mover;
            println!("{t:6.3} move  stumble {:4.2} for {:4.2} off {:4.2} drift ({:5.2} {:5.2}) tilt {:4.2} touch {}{} v ({:5.2} {:5.2})",
                m.stumble, m.stumble_t, m.off, m.drift.x, m.drift.z, c.senses.tilt, (m.touch >> 13) & 1, (m.touch >> 16) & 1, c.senses.vel.x, c.senses.vel.z);
        }
        if args.iter().any(|a| a == "dbgs") && matches!(mode, Mode::Stand | Mode::Fall) && k % 3 == 0 {
            // (the stagger: balance's step, the capture point against the feet, why it gave up)
            let b = &c.nerves.balance;
            println!(
                "{t:6.3} {:5} swing {:2} ph {:4.2} steps {:2} cp_in {:6.3} why {} lean {:4.2} com y {:4.2} v ({:5.2} {:5.2}) weak {:4.2} urg {:4.2} hd {:5.2} pel {:5.2} sup {}{} load {:4.0} {:4.0} spin y {:5.2}",
                MODES[mode as usize], b.swing, b.phase, b.steps, b.cp_in, b.why, c.senses.lean, c.senses.com.y, c.senses.vel.x, c.senses.vel.z, b.weak, b.urgency, b.heading,
                engine_physics::creature::pose::heading_of(c.senses.parts[0].rot),
                (c.senses.support >> 13) & 1, (c.senses.support >> 16) & 1, c.senses.foot_load[0], c.senses.foot_load[1], c.senses.spin.y,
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

/// Staggers: shoves at the chest from four sides, each at five points of the walk's cycle (the result swings with where
/// the feet are), sorted by what became of it, with the steps taken before it settled or fell and how long it was on
/// its feet from the shove.
fn staggers(o: &Setup) {
    let sides = ["behind", "front", "left", "right"];
    println!("shove (N s)  side     through  stumbled (s)  on  fell   steps (on / fell)   on its feet before falling (s)");
    let (mut all_steps, mut all_fell, mut all_t, mut n_hard) = (0.0f32, 0, 0.0f32, 0);
    for ns in [60.0f32, 80.0, 100.0, 120.0, 160.0, 200.0] {
        for side in sides {
            let (mut through, mut on, mut fell, mut stumbled, mut st_t) = (0, 0, 0, 0, 0.0f32);
            let (mut st_on, mut st_fell, mut t_fell) = (0u32, 0u32, 0.0f32);
            for ph in 0..5 {
                let (mut s, id) = make(o);
                let shove_at = 4.0 + ph as f32 * 0.11;
                let (mut left, mut steps, mut fall_t, mut fall_steps, mut stum) = (false, 0u32, -1.0f32, 0u32, 0.0f32);
                for k in 0..((shove_at + 5.0) / DT) as usize {
                    let t = k as f32 * DT;
                    if (t - shove_at).abs() < DT * 0.5 {
                        let c = s.creatures[id as usize].as_mut().unwrap();
                        let ps = c.senses.parts[2];
                        let d = side_dir(side, c.nerves.mover.yaw);
                        c.push(&mut s.world, 2, d * ns, ps.com);
                    }
                    let before = s.creatures[id as usize].as_ref().map_or(0, |c| c.nerves.balance.steps);
                    s.step(1);
                    let c = s.creature(id).unwrap();
                    if t > shove_at {
                        let m = c.nerves.mode;
                        left |= m != Mode::Move;
                        stum = stum.max(c.nerves.mover.stumble_t);
                        steps = steps.max(c.nerves.balance.steps);
                        if m == Mode::Fall && fall_t < 0.0 {
                            fall_t = t - shove_at;
                            fall_steps = before.max(steps);
                        }
                    }
                }
                if fall_t >= 0.0 {
                    fell += 1;
                    st_fell += fall_steps;
                    t_fell += fall_t;
                } else if left {
                    on += 1;
                    st_on += steps;
                } else if stum > 0.0 {
                    stumbled += 1;
                    st_t += stum;
                } else {
                    through += 1;
                }
                if ns >= 120.0 {
                    n_hard += 1;
                    all_steps += if fall_t >= 0.0 { fall_steps } else { steps } as f32;
                    all_fell += (fall_t >= 0.0) as u32;
                    all_t += if fall_t >= 0.0 { fall_t } else { 5.0 };
                }
            }
            let mean = |a: u32, n: i32| if n > 0 { format!("{:.1}", a as f32 / n as f32) } else { "-".into() };
            println!(
                "{ns:8.0}     {side:7}  {through:5}  {stumbled:4} {:>5}     {on:4}  {fell:4}   {:>5} / {:<5}       {}",
                if stumbled > 0 { format!("{:.1}", st_t / stumbled as f32) } else { "-".into() },
                mean(st_on, on),
                mean(st_fell, fell),
                if fell > 0 { format!("{:.2}", t_fell / fell as f32) } else { "-".into() }
            );
        }
    }
    println!(
        "hard shoves (120 N s and over): {all_fell} of {n_hard} fell; {:.1} steps each before settling or falling; on its feet {:.2} s on average (5 s when it never fell)",
        all_steps / n_hard as f32,
        all_t / n_hard as f32
    );
}

/// How a fall went from the moment it let go: the steps it took before anything but a foot touched the ground, what
/// touched first (a hand, a knee or leg, an arm, the trunk, the head), how fast the head was going when it first
/// touched, whether it protected its head, the fastest it spun, how long it had its legs over its head, how long it went
/// straight-legged and tipped (a plank) before it was down.
#[derive(Default)]
struct FallWatch {
    at: f32,
    steps: u32,
    feet_was: u32,
    first: Option<Role>,
    head_hit: Option<f32>,
    guard: bool,
    spin: f32,
    upside: f32,
    /// how long it went with both knees straight (under 0.3 rad) and the chest tipped past 0.6 rad, before it was down
    plank: f32,
}

impl FallWatch {
    /// one step of watching: false until it falls (Mode::Fall), then for 3 s
    fn watch(&mut self, c: &Creature, t: f32) {
        if self.at <= 0.0 {
            if c.nerves.mode != Mode::Fall {
                return;
            }
            self.at = t;
        }
        if t > self.at + 3.0 {
            return;
        }
        let (mut feet, mut other) = (0u32, None);
        for i in 0..c.senses.n {
            if c.senses.contact & (1 << i) == 0 {
                continue;
            }
            match c.plan.parts[i].role {
                Role::Foot => feet |= 1 << i,
                r => other = other.or(Some(r)),
            }
            if c.plan.parts[i].role == Role::Head && self.head_hit.is_none() {
                self.head_hit = Some(c.senses.parts[i].vel.length());
            }
        }
        if self.first.is_none() {
            self.steps += (feet & !self.feet_was).count_ones();
            self.first = other;
        }
        self.feet_was = feet;
        self.guard |= c.nerves.layers & 32 != 0;
        self.spin = self.spin.max(c.senses.spin.length());
        // (upside down: the pelvis 35 cm or more over the head, on its hands or its head with its legs up)
        let head = (0..c.senses.n).find(|&i| c.plan.parts[i].role == Role::Head).unwrap_or(0);
        if c.senses.parts[0].pos.y - c.senses.parts[head].pos.y > 0.35 {
            self.upside += DT;
        }
        if self.first.is_none() && c.senses.tilt > 0.6 {
            let straight = c.plan.limbs.legs.iter().take(2).all(|l| {
                let (a, b) = (c.senses.parts[l[0]].rot, c.senses.parts[l[1]].rot);
                (a.inverse() * b).to_axis_angle().1.abs() < 0.3
            });
            if straight {
                self.plank += DT;
            }
        }
    }
}

/// Falls added up: how many, the steps, what touched first, the head's hits, guarding, spin, upside down.
#[derive(Default)]
struct Falls {
    n: u32,
    steps: u32,
    first: [u32; 5],
    head_v: f32,
    head_n: u32,
    head_max: f32,
    guards: u32,
    spin: f32,
    spin_max: f32,
    upside: f32,
    up_max: f32,
    plank: f32,
}

impl Falls {
    fn add(&mut self, w: &FallWatch) {
        if w.at <= 0.0 {
            return;
        }
        self.n += 1;
        self.steps += w.steps;
        if let Some(r) = w.first {
            self.first[match r {
                Role::Hand => 0,
                Role::Thigh | Role::Shin => 1,
                Role::UpperArm | Role::Forearm => 2,
                Role::Head | Role::Neck => 4,
                _ => 3,
            }] += 1;
        }
        if let Some(v) = w.head_hit {
            self.head_v += v;
            self.head_n += 1;
            self.head_max = self.head_max.max(v);
        }
        self.guards += w.guard as u32;
        self.spin += w.spin;
        self.spin_max = self.spin_max.max(w.spin);
        self.upside += w.upside;
        self.up_max = self.up_max.max(w.upside);
        self.plank += w.plank;
    }
    fn merge(&mut self, o: &Falls) {
        self.n += o.n;
        self.steps += o.steps;
        for k in 0..5 {
            self.first[k] += o.first[k];
        }
        self.head_v += o.head_v;
        self.head_n += o.head_n;
        self.head_max = self.head_max.max(o.head_max);
        self.guards += o.guards;
        self.spin += o.spin;
        self.spin_max = self.spin_max.max(o.spin_max);
        self.upside += o.upside;
        self.up_max = self.up_max.max(o.up_max);
        self.plank += o.plank;
    }
    fn row(&self) -> String {
        let m = |a: f32, n: u32| if n > 0 { format!("{:.1}", a / n as f32) } else { "-".into() };
        format!(
            "{:4}  {:>5}        {:4} {:3} {:3} {:5} {:4}   {:>8}   {:4}    {:>8}      {:>8}",
            self.n, m(self.steps as f32, self.n), self.first[0], self.first[1], self.first[2], self.first[3], self.first[4],
            m(self.head_v, self.head_n), self.guards, m(self.spin, self.n), if self.n > 0 { format!("{:.2}", self.upside / self.n as f32) } else { "-".into() }
        )
    }
    fn total(&self) -> String {
        let nf = self.n.max(1) as f32;
        format!(
            "{} falls ({} protecting the head): {:.1} steps each; first down hand {} leg {} arm {} trunk {} head {}; head touched in {} at {:.1} m/s on average (most {:.1}); spin {:.1} rad/s on average; legs over the head {:.2} s on average (most {:.2}); straight-legged and tipped {:.2} s on average",
            self.n, self.guards, self.steps as f32 / nf, self.first[0], self.first[1], self.first[2], self.first[3], self.first[4],
            self.head_n, self.head_v / self.head_n.max(1) as f32, self.head_max, self.spin / nf, self.upside / nf, self.up_max, self.plank / nf
        )
    }
}

const FALLS_HEAD: &str = "falls  steps  first: hand leg arm trunk head   head hit (m/s)  guard  spin (rad/s)  legs over head (s)";

/// Hard shoves at the chest while it runs (160 to 300 N s from four sides at `phases` points of the stride), and how each
/// fall went from the moment it let go (FallWatch).
fn runfalls(o: &Setup, phases: usize) {
    let sides = ["behind", "front", "left", "right"];
    println!("shove (N s)  side     {FALLS_HEAD}");
    let mut all = Falls::default();
    for ns in [160.0f32, 200.0, 250.0, 300.0] {
        for side in sides {
            let mut row = Falls::default();
            for ph in 0..phases {
                let (mut s, id) = make(o);
                let shove_at = 4.0 + ph as f32 * 0.55 / phases as f32;
                let mut w = FallWatch::default();
                for k in 0..((shove_at + 4.0) / DT) as usize {
                    let t = k as f32 * DT;
                    if (t - shove_at).abs() < DT * 0.5 {
                        let c = s.creatures[id as usize].as_mut().unwrap();
                        let ps = c.senses.parts[2];
                        let d = side_dir(side, c.nerves.mover.yaw);
                        c.push(&mut s.world, 2, d * ns, ps.com);
                    }
                    s.step(1);
                    if t > shove_at {
                        w.watch(s.creature(id).unwrap(), t);
                    }
                }
                row.add(&w);
            }
            println!("{ns:8.0}     {side:7}  {}", row.row());
            all.merge(&row);
        }
    }
    println!("{}", all.total());
}

/// Running into a bar across its way (8 cm deep, 8 to 20 cm high) at six places along a stride: whether it ran on
/// (over it, or stumbling), or fell, and how each fall went (FallWatch).
fn trips(o: &Setup) {
    println!("bar (m)  ran on  stumbled  {FALLS_HEAD}");
    let mut all = Falls::default();
    for h in [0.08f32, 0.12, 0.16, 0.20] {
        let (mut on, mut stumbled) = (0, 0);
        let mut row = Falls::default();
        for at in 0..6 {
            let (mut s, id) = make(o);
            let z = 12.0 + at as f32 * 0.21;
            body::spawn(&mut s.world, body::BodyDesc {
                prims: vec![body::prim(engine_physics::world::P_BOX, [3.0, h * 0.5, 0.04, 0.0])],
                material: material::CONCRETE,
                pos: Vector::new(0.0, h * 0.5, z),
                fixed: true,
                ..Default::default()
            });
            let mut w = FallWatch::default();
            let mut stum = false;
            for k in 0..(9.0 / DT) as usize {
                let t = k as f32 * DT;
                s.step(1);
                let c = s.creature(id).unwrap();
                stum |= c.nerves.mover.stumble_t > 0.0 && c.senses.com.z > z - 2.0;
                w.watch(c, t);
            }
            if w.at > 0.0 {
                row.add(&w);
            } else if stum {
                stumbled += 1;
            } else {
                on += 1;
            }
        }
        println!("{h:6.2}   {on:5}  {stumbled:7}    {}", row.row());
        all.merge(&row);
    }
    println!("{}", all.total());
}

/// Shoves at the chest while it walks: what became of it.
fn battery(o: &Setup) {
    let sides = ["behind", "front", "left", "right"];
    let mut costs = Costs::default();
    println!("(a fall: steps / seconds / metres from the shove to falling)");
    println!("shove at the chest while {} (N s)   {:30}{:30}{:30}{:30}", if o.run { "running" } else { "walking" }, sides[0], sides[1], sides[2], sides[3]);
    for ns in [20.0f32, 40.0, 60.0, 80.0, 120.0, 160.0, 200.0] {
        let mut line = format!("{ns:6.0}                              ");
        for side in sides {
            let (mut s, id) = make(o);
            let (mut left, mut fell, mut back_at) = (false, false, -1.0f32);
            let (mut min_mode, mut steps) = (Mode::Move, 0);
            // (the stagger before a fall: its steps, how long from the shove, how far the body went)
            let (mut fall_steps, mut fall_t, mut fall_d, mut from) = (0u32, -1.0f32, 0.0f32, Vec2::ZERO);
            let shove_at = 4.0;
            let end = 20.0;
            for k in 0..(end / DT) as usize {
                let t = k as f32 * DT;
                if (t - shove_at).abs() < DT * 0.5 {
                    let c = s.creatures[id as usize].as_mut().unwrap();
                    let ps = c.senses.parts[2];
                    let d = side_dir(side, c.nerves.mover.yaw);
                    c.push(&mut s.world, 2, d * ns, ps.com);
                    from = xz(c.senses.com);
                }
                let before = s.creatures[id as usize].as_ref().map_or(0, |c| c.nerves.balance.steps);
                let t0 = Instant::now();
                s.step(1);
                let us = t0.elapsed().as_secs_f64() * 1e6;
                let c = s.creature(id).unwrap();
                costs.add(c.nerves.mode, c.kinematic, us);
                if t > shove_at {
                    let m = c.nerves.mode;
                    if m == Mode::Fall && fall_t < 0.0 {
                        (fall_steps, fall_t, fall_d) = (before, t - shove_at, (xz(c.senses.com) - from).length());
                    }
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
                format!("fell {fall_steps}/{fall_t:.1}s/{fall_d:.1}m, on {back_at:.0}s")
            } else if fell {
                format!("fell {fall_steps}/{fall_t:.1}s/{fall_d:.1}m, down")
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
