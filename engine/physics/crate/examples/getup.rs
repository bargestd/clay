// A human laid on the ground getting up, every 1/10 s: its mode, the clip's time, how far the pelvis is from where the
// clip has it, the helper's force (share of the weight) and what touches the ground. The clips are the bake's
// (engine/physics/tools/clip_bake.mjs, in public/data/v1/engine, out of git).
//   cargo run --release --offline --example getup [-- lie=back|front|side secs=8 stay=0.5 assist=1 lift=0.5 rate=6
//     stiff=12 speed=1 quiet]
use engine_physics::body;
use engine_physics::creature::clip::ClipUse;
use engine_physics::creature::human::*;
use engine_physics::creature::nerves::params::P;
use engine_physics::creature::nerves::Mode;
use engine_physics::creature::pose::xz;
use engine_physics::creature::Creature;
use engine_physics::material;
use engine_physics::sim::Sim;
use engine_physics::world::DT;
use rapier3d::prelude::*;

/// the bake's clips (engine/physics/tools/clip_bake.mjs, in public/data/v1/engine, out of git)
pub fn load_clips(s: &mut Sim) {
    let dir = concat!(env!("CARGO_MANIFEST_DIR"), "/../../../public/data/v1/engine");
    let json = std::fs::read_to_string(format!("{dir}/clips.json")).expect("clips.json: run engine/physics/tools/clip_bake.mjs");
    let bin = std::fs::read(format!("{dir}/clips.bin")).expect("clips.bin");
    s.clips = engine_physics::creature::clip::from_bake(&json, &bin).expect("clips.json and clips.bin do not match");
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let arg = |k: &str| args.iter().find_map(|a| a.strip_prefix(&format!("{k}="))).map(|v| v.to_string());
    let num = |k: &str, d: f32| arg(k).and_then(|v| v.parse().ok()).unwrap_or(d);
    let secs = num("secs", 9.0);
    let lie = arg("lie").unwrap_or_else(|| "back".into());
    let quiet = args.iter().any(|a| a == "quiet");
    let mut s = Sim::new(4096);
    body::ground(&mut s.world, 100.0, material::CONCRETE);
    // (rows: the creature solved joint by joint, not as one body)
    s.world.whole_bodies = !args.iter().any(|a| a == "rows");
    load_clips(&mut s);
    if args.iter().any(|a| a == "noprone") {
        s.clips.retain(|c| c.using != ClipUse::GetUpProne);
    }
    if args.iter().any(|a| a == "prone") {
        s.clips.retain(|c| c.using != ClipUse::GetUpFront);
    }
    let heading = num("heading", 0.0);
    let spec = HumanSpec { height: num("height", REF_HEIGHT), mass: num("mass", REF_MASS), female: num("female", 0.0), strength: num("strength", 1.0) };
    let id = s.add_creature(|w, id| Creature::spawn(w, id, human(spec), Vector::ZERO, heading, Vector::ZERO)).unwrap();
    {
        let c = s.creature(id).unwrap();
        let p = &mut c.nerves.params;
        for kv in args.iter().filter_map(|a| a.strip_prefix("set:")) {
            // (set:key=value: any nervous-system number by its key)
            if let Some((k, v)) = kv.split_once('=') {
                p.set_key(k, v.parse().unwrap_or(0.0));
            }
        }
        p.v[P::StayDown as usize] = num("stay", 0.5);
        c.passes_floor = num("floor", 0.0) as u32;
        // (noff: the muscles without gravity's load given as torques)
        c.muscles.no_ff = args.iter().any(|a| a == "noff");
        // (notv: the servos without the target's own speed fed forward)
        c.muscles.no_tgt_vel = args.iter().any(|a| a == "notv");
        for (k, key) in [(P::GetUpAssist, "assist"), (P::GetUpLift, "lift"), (P::GetUpRate, "rate"), (P::GetUpStiffness, "stiff"), (P::GetUpSpeed, "speed"), (P::GetUpTorque, "torque")] {
            if let Some(v) = arg(key).and_then(|v| v.parse().ok()) {
                p.v[k as usize] = v;
            }
        }
    }
    if let Some(x) = arg("xsub").and_then(|v| v.parse::<usize>().ok()) {
        // (xsub=: each part's extra solver iterations, 2 as spawned)
        let bs = s.creature(id).unwrap().bodies.clone();
        for b in bs {
            s.world.w.bodies[b].set_additional_solver_iterations(x);
        }
    }
    if let Some(g) = arg("grip").and_then(|v| v.parse::<f32>().ok()) {
        // (grip=: the soles' and the ground's friction, for checking whether the feet creep)
        let ids: Vec<ColliderHandle> = s.world.w.colliders.iter().map(|(h, _)| h).collect();
        for h in ids {
            let co = &mut s.world.w.colliders[h];
            co.set_friction(g);
        }
    }
    // laid down: the whole body turned about the ground under it (back: face up, its head towards -z; front: face down;
    // side: on its left side), resting a little above the ground
    let turn = match lie.as_str() {
        "front" => Rotation::from_rotation_x(std::f32::consts::FRAC_PI_2),
        "side" => Rotation::from_rotation_z(std::f32::consts::FRAC_PI_2),
        _ => Rotation::from_rotation_x(-std::f32::consts::FRAC_PI_2),
    };
    let bs = if lie == "stand" { vec![] } else { s.creature(id).unwrap().bodies.clone() };
    for b in &bs {
        let rb = &mut s.world.w.bodies[*b];
        let p = turn * rb.translation() + Vector::new(0.0, 0.16, 0.0);
        let r = turn * *rb.rotation();
        rb.set_position(Pose::from_parts(p, r), true);
    }
    if lie != "stand" {
        s.creature(id).unwrap().nerves.go(Mode::Ground);
    }
    let steps = (secs / DT) as usize;
    let (mut stood_at, mut help_sum, mut help_max, mut help_n, mut first_up) = (-1.0f32, 0.0f32, 0.0f32, 0, -1.0f32);
    let mut last_mode = Mode::Ground;
    // (standing: the steps it took, its worst lean, and how far its centre of mass sat off the middle of its feet)
    let mut busy = [0u32; 6];
    let (mut steps_total, mut lean_max, mut off_sum, mut off_n, mut prev_steps) = (0u32, 0.0f32, 0.0f32, 0u32, 0u32);
    // (push=s:N: a shove of N N s at the chest, forward, s seconds into getting up)
    let push: Option<(f32, f32)> = arg("push").and_then(|v| {
        let (a, b) = v.split_once(':')?;
        Some((a.parse().ok()?, b.parse().ok()?))
    });
    let mut pushed = false;
    // (shove=s:N:way: a shove of N N s at the chest s seconds in, way fwd, back, left or right of the body)
    let shove: Option<(f32, f32, String)> = arg("shove").and_then(|v| {
        let mut it = v.split(':');
        Some((it.next()?.parse().ok()?, it.next()?.parse().ok()?, it.next().unwrap_or("fwd").to_string()))
    });
    let mut hands_first = None::<bool>;
    for k in 0..steps {
        if let Some((at, j, way)) = &shove {
            if (k as f32 * DT - at).abs() < DT * 0.5 {
                let Some(Some(c)) = s.creatures.get_mut(id as usize) else { break };
                let p = c.senses.parts[CHEST].com;
                let r = c.senses.parts[PELVIS].rot;
                let d = match way.as_str() { "back" => -(r * Vector::Z), "left" => r * Vector::X, "right" => -(r * Vector::X), _ => r * Vector::Z };
                let d = Vector::new(d.x, 0.0, d.z).normalize_or(Vector::Z);
                c.push(&mut s.world, CHEST, d * *j, p);
                println!("{:6.2}s  shoved {j} N s {way}", k as f32 * DT);
            }
        }
        if let Some(Some(c)) = s.creatures.get(id as usize) {
            // (what reaches the ground first in a fall: the hands, or the trunk and head)
            if hands_first.is_none() && c.nerves.mode == Mode::Fall {
                let sup = c.senses.contact;
                let hands = sup & ((1 << HAND_L) | (1 << HAND_R) | (1 << FOREARM_L) | (1 << FOREARM_R)) != 0;
                let trunk = sup & ((1 << PELVIS) | (1 << ABDOMEN) | (1 << CHEST) | (1 << HEAD)) != 0;
                if hands || trunk {
                    hands_first = Some(hands && !trunk);
                    println!("{:6.2}s  first down: {}", k as f32 * DT, if hands && !trunk { "hands" } else if hands { "hands and trunk together" } else { "trunk or head" });
                }
            }
        }
        if let (Some((at, j)), Some(t0)) = (push, (first_up >= 0.0).then_some(first_up)) {
            if !pushed && k as f32 * DT >= t0 + at {
                pushed = true;
                let Some(Some(c)) = s.creatures.get_mut(id as usize) else { break };
                let at = c.senses.parts[CHEST].com;
                let f = c.senses.parts[PELVIS].rot * Vector::Z;
                let dir = Vector::new(f.x, 0.0, f.z).normalize_or(Vector::Z);
                c.push(&mut s.world, CHEST, dir * j, at);
                println!("{:6.2}s  pushed {j} N s", k as f32 * DT);
            }
        }
        s.step(1);
        let c = s.creatures[id as usize].as_ref().unwrap();
        let t = k as f32 * DT;
        let n = &c.nerves;
        if n.mode == Mode::GetUp {
            help_sum += n.getup.help;
            help_n += 1;
            help_max = help_max.max(n.getup.help);
            if first_up < 0.0 {
                first_up = t;
            }
        }
        if n.mode == Mode::Stand && last_mode == Mode::GetUp {
            stood_at = t;
        }
        if n.mode == Mode::Stand && t > 2.0 {
            // (why it is not steady: hit, stepping, capture point near the edge, moving)
            let b = &n.balance;
            let margin = n.params.get(P::StepMargin) * c.plan.scale_len;
            if n.steady_for == 0.0 {
                busy[0] += 1;
                if c.senses.nhits > 0 || n.state.hit_ago < DT * 1.5 { busy[1] += 1; }
                if b.swing >= 0 { busy[2] += 1; }
                if b.cp_in < margin { busy[3] += 1; }
                if c.senses.vel.length() > 0.25 { busy[4] += 1; }
            }
            busy[5] += 1;
        }
        if n.mode == Mode::Stand {
            if n.balance.steps > prev_steps {
                steps_total += n.balance.steps - prev_steps;
            }
            lean_max = lean_max.max(c.senses.lean);
            if c.senses.poly_n > 2 {
                off_sum += (xz(c.senses.com) - c.senses.poly_center).length_squared();
                off_n += 1;
            }
        }
        prev_steps = n.balance.steps;
        if n.mode != last_mode {
            println!("{t:6.2}s  {:?} -> {:?}  (fatigue {:.2}, pain {:.2}, give-up reason {}, steps {}, weak {:.2})", last_mode, n.mode, n.state.fatigue,
                n.state.pain.iter().cloned().fold(0.0, f32::max), n.balance.why, n.balance.steps, n.balance.weak);
            last_mode = n.mode;
        }
        if args.iter().any(|a| a == "joints") && k % 240 == 0 && n.mode == Mode::Stand {
            // (joints: every 2 s, each joint's error from its target, x y z in degrees, and its load)
            use engine_physics::creature::pose::{local, motor_angles};
            let mut line = format!("{t:6.2} err");
            for i in 1..c.senses.n {
                let p = c.plan.parts[i].parent as usize;
                let now = motor_angles(local(c.senses.parts[p].rot, c.senses.parts[i].rot));
                let tg = motor_angles(c.motor.target[i]);
                line += &format!("  {}:{:+.1}/{:+.1}/{:+.1}", &c.plan.parts[i].name[..4.min(c.plan.parts[i].name.len())], (now[0] - tg[0]).to_degrees(), (now[1] - tg[1]).to_degrees(), (now[2] - tg[2]).to_degrees());
            }
            println!("{line}");
        }
        if args.iter().any(|a| a == "energy") && k < 40 {
            // (energy: the first steps' kinetic energy, fastest part, and muscles at their caps)
            let mut ke = 0.0f32;
            let (mut fast, mut fast_v) = (0usize, 0.0f32);
            for (i, &b) in c.bodies.iter().enumerate() {
                let rb = &s.world.w.bodies[b];
                let v = rb.linvel().length();
                ke += 0.5 * rb.mass() * rb.linvel().length_squared();
                if v > fast_v {
                    fast_v = v;
                    fast = i;
                }
            }
            let (mut at_cap, mut motors, mut worst) = (0, 0, String::new());
            let mut worst_r = 0.0f32;
            for (i, jh) in c.joints.iter().enumerate() {
                let Some(jh) = jh else { continue };
                let Some(j) = s.world.w.impulse_joints.get(*jh) else { continue };
                for k in 0..3 {
                    if !j.data.motor_axes.contains([JointAxesMask::ANG_X, JointAxesMask::ANG_Y, JointAxesMask::ANG_Z][k]) {
                        continue;
                    }
                    let m = &j.data.motors[3 + k];
                    let cap = m.max_force * DT / 4.0;
                    motors += 1;
                    let r = m.impulse.abs() / cap.max(1e-9);
                    if r > 0.99 {
                        at_cap += 1;
                    }
                    if r > worst_r {
                        worst_r = r;
                        worst = format!("{}:{k} {:.3}/{:.3} tv {:+.2}", c.plan.parts[i].name, m.impulse, cap, m.target_vel);
                    }
                }
            }
            println!("{:4} KE {:7.3} J  fastest {} {:.2} m/s  pelvis y {:.3}  at cap {at_cap}/{motors}  worst {worst}", k, ke, c.plan.parts[fast].name, fast_v, c.senses.parts[PELVIS].pos.y);
        }
        if args.iter().any(|a| a == "goal") && k % (num("every", 0.5) * 120.0).max(1.0) as usize == 0 && n.mode == Mode::Stand {
            // (goal: every half second, the pelvis against where balance sends it, and the leg joints' sagittal and
            // frontal targets against where they are, degrees)
            use engine_physics::creature::pose::{local, motor_angles};
            let pel = c.senses.parts[PELVIS].pos;
            let g = n.balance.pel_goal;
            let mut line = format!("{t:6.2} pelvis {:+.3} {:+.3} {:+.3}  goal {:+.3} {:+.3} {:+.3}  com-poly {:+.3},{:+.3} |", pel.x, pel.y, pel.z, g.x - pel.x, g.y - pel.y, g.z - pel.z,
                c.senses.com.x - c.senses.poly_center.x, c.senses.com.z - c.senses.poly_center.y);
            let (fl, fr) = (c.senses.parts[FOOT_L].pos, c.senses.parts[FOOT_R].pos);
            line += &format!(" feet L {:+.3},{:+.3} R {:+.3},{:+.3} sup {}{} load {:.0}/{:.0} stance {:.2}/{:.2} |", fl.x, fl.z, fr.x, fr.z,
                (c.senses.support >> FOOT_L) & 1, (c.senses.support >> FOOT_R) & 1, c.senses.foot_load[0], c.senses.foot_load[1], c.motor.stance[0], c.motor.stance[1]);
            for i in [THIGH_L, SHIN_L, FOOT_L, THIGH_R, SHIN_R, FOOT_R] {
                let p = c.plan.parts[i].parent as usize;
                let now = motor_angles(local(c.senses.parts[p].rot, c.senses.parts[i].rot));
                let tg = motor_angles(c.motor.target[i]);
                line += &format!(" {}:x {:+.1}>{:+.1} z {:+.1}>{:+.1}", &c.plan.parts[i].name[..2], now[0].to_degrees(), tg[0].to_degrees(), now[2].to_degrees(), tg[2].to_degrees());
            }
            println!("{line}");
        }
        if !quiet && k % 12 == 0 && n.mode == Mode::Stand {
            let sn = &c.senses;
            let b = &n.balance;
            println!(
                "{t:6.2}  Stand  steps {:2}  swing {:2}  cp_in {:+.3}  lean {:.3}  tilt {:.3}  com y {:.3}  v {:.3}  weak {:.2}  feet {:.0}/{:.0} N  steady {:.1}  shift {:+.3},{:+.3}  com-poly {:+.3},{:+.3}  stance {:.2}/{:.2}",
                b.steps, b.swing, b.cp_in, sn.lean, sn.tilt, sn.com.y, xz(sn.vel).length(), b.weak, sn.foot_load[0], sn.foot_load[1], n.steady_for,
                b.shift.x, b.shift.y, sn.com.x - sn.poly_center.x, sn.com.z - sn.poly_center.y, c.motor.stance[0], c.motor.stance[1]
            );
        } else if !quiet && k % 12 == 0 {
            let sn = &c.senses;
            let pel = sn.parts[PELVIS].pos;
            let chest = sn.parts[CHEST].pos;
            let g = &n.getup;
            let (e0, e1) = ((pel - g.handles[0].pos).length(), (chest - g.handles[1].pos).length());
            println!(
                "{t:6.2}  {:<6} clip {:4.2}  pelvis y {:4.2} err {:4.2}  chest y {:4.2} err {:4.2}  help {:4.2}  tilt {:4.2}  touch {:05x}/{:05x}",
                format!("{:?}", n.mode),
                g.t,
                pel.y,
                if n.mode == Mode::GetUp { e0 } else { 0.0 },
                chest.y,
                if n.mode == Mode::GetUp { e1 } else { 0.0 },
                g.help,
                sn.tilt,
                sn.support,
                if n.mode == Mode::GetUp { g.touch } else { 0 },
            );
        }
    }
    let c = s.creature(id).unwrap();
    println!("not steady {:.0}% of the time (hit {}, stepping {}, capture point near the edge {}, moving {} steps)", busy[0] as f32 * 100.0 / busy[5].max(1) as f32, busy[1], busy[2], busy[3], busy[4]);
    println!("standing: {steps_total} steps, lean at worst {lean_max:.3} rad, centre of mass off the feet's middle {:.1} cm rms, ended {:?} at {:.1} s",
        (off_sum / off_n.max(1) as f32).sqrt() * 100.0, c.nerves.mode, secs);
    println!(
        "lie={lie}: got up {} (began {:.2}s, stood {:.2}s); ended {:?}, tilt {:.2}, head y {:.2}; helper mean {:.2} max {:.2} of the weight",
        if stood_at >= 0.0 && c.nerves.mode == Mode::Stand { "yes" } else { "no" },
        first_up,
        stood_at,
        c.nerves.mode,
        c.senses.tilt,
        c.senses.parts[HEAD].pos.y,
        help_sum / help_n.max(1) as f32,
        help_max
    );
}
