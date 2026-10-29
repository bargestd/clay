// A standing human's first seconds, every 1/20 s: what its balance sees and does, and the leg joints' targets against
// where they are. For finding what is wrong when it will not stand.
//   cargo run --release --offline --example trace [-- secs=2 hold]
//   hold: no balance at all, every joint held at the standing pose (a statue on its feet)
use engine_physics::body;
use engine_physics::creature::human::*;
use engine_physics::creature::nerves::Mode;
use engine_physics::creature::pose::{local, motor_angles};
use engine_physics::creature::Creature;
use engine_physics::material;
use engine_physics::sim::Sim;
use rapier3d::prelude::*;

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let secs: f32 = args.iter().find_map(|a| a.strip_prefix("secs=")).and_then(|v| v.parse().ok()).unwrap_or(2.0);
    let hold = args.iter().any(|a| a == "hold");
    let mut s = Sim::new(4096);
    body::ground(&mut s.world, 100.0, material::CONCRETE);
    let heading: f32 = args.iter().find_map(|a| a.strip_prefix("heading=")).and_then(|v| v.parse().ok()).unwrap_or(0.0);
    let id = s.add_creature(|w, id| Creature::spawn(w, id, human(HumanSpec::default()), Vector::ZERO, heading, Vector::ZERO)).unwrap();
    if args.iter().any(|a| a == "glue" || a == "glue1") {
        // (glue: both feet fixed where they stand; glue1: the left only, no loop through the legs)
        let one = args.iter().any(|a| a == "glue1");
        let c = s.creature(id).unwrap();
        let (fl, fr) = (c.bodies[FOOT_L], c.bodies[FOOT_R]);
        for b in if one { vec![fl] } else { vec![fl, fr] } {
            s.world.w.bodies[b].set_body_type(RigidBodyType::Fixed, true);
        }
    }
    if args.iter().any(|a| a == "nocarry") {
        s.creature(id).unwrap().muscles.no_swing_comp = true;
    }
    if args.iter().any(|a| a == "notv") {
        s.creature(id).unwrap().muscles.no_tgt_vel = true;
    }
    {
        // (xpgs=, xsub=: the creature's island's extra inner solver passes and extra solver iterations)
        let xpgs: Option<usize> = args.iter().find_map(|a| a.strip_prefix("xpgs=")).and_then(|v| v.parse().ok());
        let xsub: Option<usize> = args.iter().find_map(|a| a.strip_prefix("xsub=")).and_then(|v| v.parse().ok());
        let c = s.creature(id).unwrap();
        let bs = c.bodies.clone();
        for b in bs {
            let rb = &mut s.world.w.bodies[b];
            if let Some(v) = xpgs { rb.set_additional_pgs_iterations(v); }
            if let Some(v) = xsub { rb.set_additional_solver_iterations(v); }
        }
    }
    // (back: each solver pass also sweeps the joints back, leaves to root; the patched joint_sweep_back)
    if std::env::args().any(|a| a == "back") {
        s.world.w.integration_parameters.joint_sweep_back = true;
    }
    if let Some(h) = args.iter().find_map(|a| a.strip_prefix("drop=")).and_then(|v| v.parse::<f32>().ok()) {
        // (drop=h: lifted h metres as it stands, let go)
        let bs = s.creature(id).unwrap().bodies.clone();
        for b in bs {
            let rb = &mut s.world.w.bodies[b];
            rb.set_translation(rb.translation() + Vector::new(0.0, h, 0.0), true);
        }
    }
    if args.iter().any(|a| a == "hang") {
        // (hung by the pelvis 0.3 m up: no ground, no loop through the legs)
        let c = s.creature(id).unwrap();
        let b = c.bodies[PELVIS];
        let rb = &mut s.world.w.bodies[b];
        rb.set_translation(rb.translation() + Vector::new(0.0, 0.3, 0.0), true);
        rb.set_body_type(RigidBodyType::Fixed, true);
    }
    if args.iter().any(|a| a == "rigid") {
        let c = s.creature(id).unwrap();
        let js: Vec<_> = c.joints.iter().flatten().copied().collect();
        for jh in js {
            if let Some(j) = s.world.w.impulse_joints.get_mut(jh, true) {
                j.data.lock_axes(JointAxesMask::ANG_AXES);
            }
        }
    }
    if hold {
        // (the balance off: a very high margin and no steps; the legs held where they stand)
        let c = s.creature(id).unwrap();
        c.nerves.params.set_key("debug.statue", 1.0);
        if args.iter().any(|a| a == "strong") {
            for p in c.plan.parts.iter_mut() {
                for a in 0..3 {
                    p.strength[a][0] *= 50.0;
                    p.strength[a][1] *= 50.0;
                }
            }
            c.muscles.no_cop = true;
        }
        if args.iter().any(|a| a == "noff") {
            c.muscles.no_ff = true;
        }
        if args.iter().any(|a| a == "nograv") {
            c.nerves.params.set_key("bal.gravity", 0.0);
        }
    }
    for a in args.iter() {
        if let Some(v) = a.strip_prefix("iters=").and_then(|v| v.parse().ok()) {
            s.world.w.integration_parameters.num_solver_iterations = v;
        }
        if let Some(v) = a.strip_prefix("csf=").and_then(|v: &str| v.parse::<f32>().ok()) {
            s.world.w.integration_parameters.static_contact_softness.natural_frequency = v;
            s.world.w.integration_parameters.contact_softness.natural_frequency = v * 0.5;
        }
        if let Some(v) = a.strip_prefix("csz=").and_then(|v: &str| v.parse::<f32>().ok()) {
            s.world.w.integration_parameters.static_contact_softness.damping_ratio = v;
            s.world.w.integration_parameters.contact_softness.damping_ratio = v;
        }
        if let Some(v) = a.strip_prefix("pgs=").and_then(|v| v.parse().ok()) {
            s.world.w.integration_parameters.num_internal_pgs_iterations = v;
        }
        if let Some(v) = a.strip_prefix("feet=").and_then(|v: &str| v.parse::<f32>().ok()) {
            // feet heavier by this factor (the shins lighter by as much, so the body weighs the same)
            let c = s.creature(id).unwrap();
            let (fl, fr, sl, sr) = (c.bodies[FOOT_L], c.bodies[FOOT_R], c.bodies[SHIN_L], c.bodies[SHIN_R]);
            let fm = c.plan.parts[FOOT_L].mass;
            let sm = c.plan.parts[SHIN_L].mass;
            for (b, m) in [(fl, fm * v), (fr, fm * v), (sl, (sm - fm * (v - 1.0)).max(1.0)), (sr, (sm - fm * (v - 1.0)).max(1.0))] {
                engine_physics::body::set_mass_and_events(&mut s.world, b, m);
            }
        }
    }
    let deg = |a: f32| a.to_degrees();
    // (steps: each step's start and landing, every step, with the capture point, the target and where the foot came down)
    let steps_only = args.iter().any(|a| a == "steps");
    let mut prev_swing = -1i32;
    let t_start = std::time::Instant::now();
    // (push=N s: a shove at the chest from behind (+z) at 1 s; pushx= from the side)
    let push: f32 = args.iter().find_map(|a| a.strip_prefix("push=")).and_then(|v| v.parse().ok()).unwrap_or(0.0);
    let pushx: f32 = args.iter().find_map(|a| a.strip_prefix("pushx=")).and_then(|v| v.parse().ok()).unwrap_or(0.0);
    let every: u32 = args.iter().find_map(|a| a.strip_prefix("every=")).and_then(|v| v.parse().ok()).unwrap_or(6);
    for k in 0..(secs * 120.0) as u32 {
        if k == 120 && (push != 0.0 || pushx != 0.0) {
            let c = s.creature(id).unwrap();
            let at = c.senses.parts[CHEST].com + Vector::new(0.0, 0.1, 0.0);
            let bh = c.bodies[CHEST];
            s.world.w.bodies[bh].apply_impulse_at_point(Vector::new(pushx, 0.0, push), at, true);
        }
        s.step(1);
        if steps_only {
            let c = s.creatures[id as usize].as_ref().unwrap();
            let b = &c.nerves.balance;
            let se = &c.senses;
            if b.swing != prev_swing {
                let t = k as f32 / 120.0;
                let feet = [se.parts[FOOT_L].pos, se.parts[FOOT_R].pos];
                if b.swing >= 0 {
                    println!("{t:.2} step {} ({}) starts: com ({:+.2} {:+.2}) v ({:+.2} {:+.2}) cp ({:+.2} {:+.2}) cp_in {:+.2}; feet L ({:+.2} {:+.2}) R ({:+.2} {:+.2}); lean {:.1}",
                        b.steps, if b.swing == 0 { "left" } else { "right" }, se.com.x, se.com.z, se.vel.x, se.vel.z, b.cp.x, b.cp.y, b.cp_in, feet[0].x, feet[0].z, feet[1].x, feet[1].z, se.lean.to_degrees());
                } else {
                    let k2 = prev_swing as usize;
                    println!("{t:.2}   landed {} at ({:+.2} {:+.2}), aimed ({:+.2} {:+.2}); lifted {}; com ({:+.2} {:+.2}) v ({:+.2} {:+.2}) cp ({:+.2} {:+.2}) cp_in {:+.2}; mode {:?}",
                        if k2 == 0 { "left" } else { "right" }, feet[k2].x, feet[k2].z, b.to.x, b.to.z, b.lifted, se.com.x, se.com.z, se.vel.x, se.vel.z, b.cp.x, b.cp.y, b.cp_in, c.nerves.mode);
                }
                prev_swing = b.swing;
            }
            if c.nerves.mode != Mode::Stand && k > 120 {
                println!("{:.2} gave up ({}): lean {:.1}, com ({:+.2} {:.2} {:+.2})", k as f32 / 120.0, b.why, se.lean.to_degrees(), se.com.x, se.com.y, se.com.z);
                break;
            }
            continue;
        }
        if k % every != 0 {
            continue;
        }
        if args.iter().any(|a| a == "motor") {
            // (what the left hip's x motor holds after the step: its target speed, damping, cap, impulse; the axes)
            if let Some(Some(jh)) = s.creatures[id as usize].as_ref().map(|c| c.joints[THIGH_L]) {
                if let Some(j) = s.world.w.impulse_joints.get(jh) {
                    let m = &j.data.motors[3];
                    println!("      hipL motor x: vel {:+.3} damp {:.0} k {:.0} max {:.0} impulse {:+.4} model {:?} | motor_axes {:06b} limit_axes {:06b} locked {:06b} impulses {:?}",
                        m.target_vel, m.damping, m.stiffness, m.max_force, m.impulse, m.model, j.data.motor_axes.bits(), j.data.limit_axes.bits(), j.data.locked_axes.bits(), j.impulses);
                }
            }
        }
        let c = s.creature(id).unwrap();
        let se = &c.senses;
        let b = &c.nerves.balance;
        let mp = &c.motor;
        let pel = &se.parts[PELVIS];
        let (pitch, roll) = {
            let f = pel.rot * Vector::Z;
            let l = pel.rot * Vector::X;
            (deg(f.y.asin()), deg(l.y.asin()))
        };
        let knee_l = motor_angles(local(se.parts[THIGH_L].rot, se.parts[SHIN_L].rot))[0];
        let hip_l = motor_angles(local(pel.rot, se.parts[THIGH_L].rot));
        let ank_l = motor_angles(local(se.parts[SHIN_L].rot, se.parts[FOOT_L].rot));
        let t_hip = motor_angles(mp.target[THIGH_L]);
        let t_knee = motor_angles(mp.target[SHIN_L])[0];
        let t_ank = motor_angles(mp.target[FOOT_L]);
        println!(
            "t {:.2} {:?} com ({:+.3} {:.3} {:+.3}) v ({:+.2} {:+.2} {:+.2}) pel y {:.3} pitch {:+.1} roll {:+.1} tilt {:.1} | sup {:017b} cp_in {:+.3} swing {} ph {:.2} st {} shares {:.2}/{:.2} shift ({:+.3},{:+.3}) | hipL {:+.0}/{:+.0}/{:+.0} -> {:+.0}/{:+.0}/{:+.0} kneeL {:+.0} -> {:+.0} ankL {:+.0}/{:+.0} -> {:+.0}/{:+.0} | cap knee {:.0} held {:.0}",
            k as f32 / 120.0,
            c.nerves.mode,
            se.com.x,
            se.com.y,
            se.com.z,
            se.vel.x,
            se.vel.y,
            se.vel.z,
            pel.pos.y,
            pitch,
            roll,
            deg(se.tilt),
            se.support,
            b.cp_in,
            b.swing,
            b.phase,
            b.steps,
            mp.stance[0],
            mp.stance[1],
            b.shift.x,
            b.shift.y,
            deg(hip_l[0]),
            deg(hip_l[1]),
            deg(hip_l[2]),
            deg(t_hip[0]),
            deg(t_hip[1]),
            deg(t_hip[2]),
            deg(knee_l),
            deg(t_knee),
            deg(ank_l[0]),
            deg(ank_l[2]),
            deg(t_ank[0]),
            deg(t_ank[2]),
            c.muscles.cap[SHIN_L][0],
            c.muscles.held[SHIN_L],
        );
        if args.iter().any(|a| a == "load") {
            println!("      feet carry L {:.0} N  R {:.0} N  (weight {:.0} N); foot y L {:.3} R {:.3}; lean {:.1} deg, poly {}, gave up for {}", se.foot_load[0], se.foot_load[1], se.mass * 9.81, se.parts[FOOT_L].pos.y, se.parts[FOOT_R].pos.y, se.lean.to_degrees(), se.poly_n, b.why);
            if b.swing >= 0 {
                let f = se.parts[[FOOT_L, FOOT_R][b.swing as usize]].pos;
                let hip = se.parts[[THIGH_L, THIGH_R][b.swing as usize]].pos;
                println!("      swing {} phase {:.2} lifted {}: ankle aimed ({:+.2} {:.2} {:+.2}) is at ({:+.2} {:.2} {:+.2}); hip at ({:+.2} {:.2} {:+.2}); to ({:+.2} {:+.2})", b.swing, b.phase, b.lifted, b.swing_at.x, b.swing_at.y, b.swing_at.z, f.x, f.y, f.z, hip.x, hip.y, hip.z, b.to.x, b.to.z);
            }
        }
        if args.iter().any(|a| a == "seg") {
            // (each segment's pitch in the world: its up axis's lean forward (+) or back, degrees)
            let mut line = String::from("      pitch");
            for (name, j) in [("pelvis", PELVIS), ("abdomen", ABDOMEN), ("chest", CHEST), ("head", HEAD), ("thighL", THIGH_L), ("shinL", SHIN_L), ("footL", FOOT_L), ("thighR", THIGH_R), ("shinR", SHIN_R)] {
                let up = se.parts[j].rot * Vector::Y;
                line += &format!(" {name} {:+5.1}", up.z.atan2(up.y).to_degrees());
            }
            println!("{line}");
        }
        if args.iter().any(|a| a == "joints") {
            for (name, j) in [("hipL", THIGH_L), ("hipR", THIGH_R), ("ankR", FOOT_R), ("kneeL", SHIN_L), ("kneeR", SHIN_R), ("ankL", FOOT_L), ("ankR", FOOT_R), ("lumbar", ABDOMEN)] {
                let p = c.plan.parts[j].parent as usize;
                let now = motor_angles(local(se.parts[p].rot, se.parts[j].rot));
                let tg = motor_angles(mp.target[j]);
                let mu = &c.muscles;
                println!(
                    "      {name:6} err x {:+5.1} y {:+5.1} z {:+5.1} deg  cap {:4.0}/{:4.0}/{:4.0}  held {:4.0}  act {:.2}  | x: v_want {:+.2} w {:+.2} against {:+.1} dir {} gave {:+.1}",
                    deg(tg[0] - now[0]), deg(tg[1] - now[1]), deg(tg[2] - now[2]), mu.cap[j][0], mu.cap[j][1], mu.cap[j][2], mu.held[j], mu.act[j][0],
                    mu.dbg[j][0], mu.dbg[j][1], mu.dbg[j][2], mu.dbg[j][3], mu.dbg[j][4]
                );
            }
        }
        if c.nerves.mode != Mode::Stand && k > 240 {
            break;
        }
    }
    println!("{:.1} us a step", t_start.elapsed().as_secs_f64() * 1e6 / (secs * 120.0) as f64);
}
