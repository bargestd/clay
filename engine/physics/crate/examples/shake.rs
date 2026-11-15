// How much a person's parts shake, state by state: standing, pushed, hit by a thrown ball, knocked down (lying and
// getting up), walking on its muscles or kinematic, stumbling. Shake is motion faster than a body's own (about 10 Hz and
// up): each step, each body's origin and centre of mass (what a page draws) less a smoothing of them over +-50 ms (a
// quadratic Savitzky-Golay over 13 steps), in mm. Per state: its step time (native), the worst part each step (median,
// p95, the most) and how often it is over 1 and 3 mm (a pixel at a few metres), the part that shakes most, and the
// step-to-step chatter alone. A blow's own jolt shows too (in the most, not the median), and so does a swinging foot's
// landing (walk kin, the clip's own motion, is the floor for walking).
//   cargo run --release --offline --example shake [-- case=stand|pushed|hard|hit|down|walk|"walk kin"|stumble
//     set:key=value peaks=mm spectrum=part [joint] dbg=part nocop noff noswing tgtvel turn=rad]
// peaks: every step over that, with how the part moved around it (and when it changed tier); spectrum: what is left of
// a part's centre (its joint with `joint`) after the smoothing, by 5 Hz band, per state held a second (a tremor's
// frequency names its loop); dbg: a joint's servo each step from 5 s; nocop, noff, noswing, tgtvel: the muscles without
// the foot's load cap, the gravity feed-forward or the swing carry, or with the target's speed fed forward.
// (29-30 Oct: found the kinematic walker's feet flipping at push off and knees wobbling, and the 11.6 Hz tremor of a
// person standing still, getting up or lying with no extra solver passes; docs/worklog/physics-engine-session.md)
use engine_physics::body;
use engine_physics::creature::clip::ClipUse;
use engine_physics::creature::human::*;
use engine_physics::creature::nerves::Want;
use engine_physics::creature::Creature;
use engine_physics::material;
use engine_physics::sim::Sim;
use engine_physics::world::DT;
use rapier3d::prelude::*;

const MODES: [&str; 7] = ["stand", "fall", "air", "ground", "limp", "get up", "move"];

/// smoothing weights, +-6 steps
fn sg(i: i32) -> f32 {
    3.0 * (125.0 - 5.0 * (i * i) as f32) / 2145.0
}

fn load_clips(s: &mut Sim) {
    let dir = concat!(env!("CARGO_MANIFEST_DIR"), "/../../../public/data/v1/engine");
    let json = std::fs::read_to_string(format!("{dir}/clips.json")).expect("clips.json: run engine/physics/tools/clip_bake.mjs");
    let bin = std::fs::read(format!("{dir}/clips.bin")).expect("clips.bin");
    s.clips = engine_physics::creature::clip::from_bake(&json, &bin).expect("clips.json and clips.bin do not match");
}

struct Case {
    name: &'static str,
    secs: f32,
    walk: bool,
    /// walks kinematic when calm (the clip's own motion: what the walk's footfalls alone give)
    kin: bool,
    /// a shove at the chest: when (s) and the impulse (N s)
    push: Option<(f32, Vector)>,
    /// a ball from 4 m in front at chest height, at 2 s: kg, m/s
    ball: Option<(f32, f32)>,
}

fn run(case: &Case, sets: &[(String, f32)], peaks: f32, spectrum: Option<&str>) {
    let mut s = Sim::new(4096);
    body::ground(&mut s.world, 400.0, material::CONCRETE);
    load_clips(&mut s);
    let id = s.add_creature(|w, id| Creature::spawn(w, id, human(HumanSpec::default()), Vector::ZERO, 0.0, Vector::ZERO)).unwrap();
    let c = s.creature(id).unwrap();
    for (k, v) in sets {
        c.nerves.params.set_key(k, *v);
    }
    // (nocop, noff, noswing: the muscles without the foot's load cap, the gravity feed-forward, the swing carry)
    let has = |f: &str| std::env::args().any(|a| a == f);
    c.muscles.no_cop = has("nocop");
    c.muscles.no_ff = has("noff");
    c.muscles.no_swing_comp = has("noswing");
    if has("tgtvel") {
        c.muscles.no_tgt_vel = false;
    }
    if case.walk {
        let clip = s.clips.iter().position(|c| c.using == ClipUse::Walk && c.looped).expect("no walk clip");
        s.creature(id).unwrap().nerves.want = Some(Want::new(clip, 0.0));
        s.creature(id).unwrap().tier_kinematic = case.kin;
    }
    let names: Vec<&str> = s.creature(id).unwrap().plan.parts.iter().map(|p| p.name).collect();
    let np = names.len();
    let n = (case.secs / DT) as usize;
    let mut tr: Vec<Vec<Vector>> = Vec::with_capacity(n);
    let mut modes: Vec<usize> = Vec::with_capacity(n);
    // (each state's step time, native: us summed and steps)
    let mut cost = [(0f64, 0u32); 7];
    for k in 0..n {
        let t = k as f32 * DT;
        if let Some((when, j)) = case.push {
            if (t - when).abs() < DT * 0.5 {
                let c = s.creature(id).unwrap();
                let (bh, at) = (c.bodies[CHEST], c.senses.parts[CHEST].com + Vector::new(0.0, 0.1, 0.0));
                // (turn=rad: the shove turned about the vertical, for a different fall from the same case)
                let turn: f32 = std::env::args().find_map(|a| a.strip_prefix("turn=").and_then(|v| v.parse().ok())).unwrap_or(0.0);
                s.world.w.bodies[bh].apply_impulse_at_point(Rotation::from_rotation_y(turn) * j, at, true);
            }
        }
        if let Some((kg, v)) = case.ball {
            if (t - 2.0).abs() < DT * 0.5 {
                body::spawn(&mut s.world, body::BodyDesc {
                    prims: vec![body::prim(engine_physics::world::P_SPHERE, [0.15, 0.0, 0.0, 0.0])],
                    material: material::RUBBER,
                    pos: Vector::new(0.0, 1.3, 4.0),
                    linvel: Vector::new(0.0, 0.0, -v),
                    mass: kg,
                    ccd: true,
                    ..Default::default()
                });
            }
        }
        let was = s.creature(id).unwrap().kinematic;
        let t0 = std::time::Instant::now();
        s.step(1);
        let us = t0.elapsed().as_secs_f64() * 1e6;
        let c = s.creature(id).unwrap();
        let (kinematic, mode) = (c.kinematic, c.nerves.mode as usize);
        let bodies = c.bodies.clone();
        if peaks > 0.0 && kinematic != was {
            println!("    {:6.3} s {}", (k + 1) as f32 * DT, if kinematic { "goes kinematic" } else { "simulated again" });
        }
        modes.push(mode);
        cost[mode].0 += us;
        cost[mode].1 += 1;
        // (dbg=part: that joint's servo each step from 5 s for a third of a second: the speed asked, the speed it has,
        // the gravity torque it holds, which way it pulls, the torque it gave, its cap, and the gravity feed-forward share)
        if let Some(pn) = std::env::args().find_map(|a| a.strip_prefix("dbg=").map(|v| v.to_string())) {
            let c = s.creature(id).unwrap();
            if let Some(pi) = c.plan.parts.iter().position(|p| p.name == pn) {
                let t = (k + 1) as f32 * DT;
                if (5.0..5.34).contains(&t) {
                    let d = c.muscles.dbg[pi];
                    println!("    {:.3} want {:+.4} has {:+.4} holds {:+7.2} dir {} gave {:+7.2} cap {:6.1}", t, d[0], d[1], d[2], d[3], d[4], c.muscles.cap[pi][0]);
                }
            }
        }
        // (the bodies as the world has them, what a page draws: each one's origin, its joint, and its centre of mass)
        let mut row = Vec::with_capacity(np * 2);
        for &bh in &bodies[..np] {
            let b = &s.world.w.bodies[bh];
            row.push(b.translation());
            row.push(b.center_of_mass());
        }
        tr.push(row);
    }
    // per state: each step's worst part, and each part's sum of squares
    let mut worst: Vec<Vec<f32>> = vec![Vec::new(); MODES.len()];
    // (and the step-to-step chatter alone: |x[k+1] - 2 x[k] + x[k-1]| / 4, the part of the shake at 60 Hz)
    let mut chat: Vec<Vec<(f32, usize)>> = vec![Vec::new(); MODES.len()];
    let mut sq = vec![vec![0f64; np]; MODES.len()];
    let skip = (0.5 / DT) as usize;
    for k in (6 + skip)..n.saturating_sub(6) {
        let mut w = 0f32;
        let mut wp = 0usize;
        let mut ch = (0f32, 0usize);
        for j in 0..np * 2 {
            let a = (tr[k + 1][j] - tr[k][j] * 2.0 + tr[k - 1][j]).length() * 250.0;
            if a > ch.0 {
                ch = (a, j / 2);
            }
            let mut sm = Vector::ZERO;
            for q in -6i32..=6 {
                sm += tr[(k as i32 + q) as usize][j] * sg(q);
            }
            let r = (tr[k][j] - sm).length() * 1000.0;
            if r > w {
                w = r;
                wp = j;
            }
            sq[modes[k]][j / 2] += (r * r) as f64;
        }
        worst[modes[k]].push(w);
        chat[modes[k]].push(ch);
        if peaks > 0.0 && w > peaks {
            let j = wp;
            let d = |a: usize, b: usize| (tr[a][j] - tr[b][j]) * 1000.0;
            println!("    {:6.3} s {:7} {}{} {:5.1} mm  moved by step: {:?} {:?} {:?} {:?}", k as f32 * DT, MODES[modes[k]], names[j / 2], if j % 2 == 0 { " joint" } else { " centre" }, w,
                d(k - 1, k - 2), d(k, k - 1), d(k + 1, k), d(k + 2, k + 1));
        }
    }
    println!("{}:", case.name);
    // (spectrum=part: what is left of that part's centre after the smoothing, by frequency, in each state held 1 s or
    // more: the amplitude (mm) of each 5 Hz band, to tell a tremor of a controller from a step-to-step fight)
    if let Some(name) = spectrum {
        if let Some(pi) = names.iter().position(|n| *n == name) {
            let j = pi * 2 + if std::env::args().any(|a| a == "joint") { 0 } else { 1 };
            let mut k = 6 + skip;
            while k < n.saturating_sub(6) {
                let m0 = modes[k];
                let mut e = k;
                while e < n - 6 && modes[e] == m0 {
                    e += 1;
                }
                if (e - k) as f32 * DT >= 1.0 {
                    let res: Vec<Vector> = (k..e).map(|i| {
                        let mut sm = Vector::ZERO;
                        for q in -6i32..=6 {
                            sm += tr[(i as i32 + q) as usize][j] * sg(q);
                        }
                        tr[i][j] - sm
                    }).collect();
                    let len = res.len() as f32;
                    let mut line = format!("    {} {:7} {:4.1} s:", name, MODES[m0], len * DT);
                    // (every frequency the window resolves, its power summed into its 5 Hz band; shown as the amplitude a
                    // single tone of that power would have, and the band's strongest frequency)
                    let nn = res.len();
                    let mut pw = [0f32; 13];
                    let mut top = [(0f32, 0f32); 13];
                    for m in 1..nn / 2 {
                        let f = m as f32 / (nn as f32 * DT);
                        let band = ((f / 5.0).ceil() as usize).min(12);
                        let (mut re, mut im) = (Vector::ZERO, Vector::ZERO);
                        for (i, r) in res.iter().enumerate() {
                            let ph = std::f32::consts::TAU * (m * i) as f32 / nn as f32;
                            re += *r * ph.cos();
                            im += *r * ph.sin();
                        }
                        let p = 2.0 * (re.length_squared() + im.length_squared()) / (len * len);
                        pw[band] += p;
                        if p > top[band].0 {
                            top[band] = (p, f);
                        }
                    }
                    for band in 1..=12 {
                        line += &format!(" {:>2}Hz {:4.2}", band * 5, (2.0 * pw[band]).sqrt() * 1000.0);
                    }
                    let (bb, _) = pw.iter().enumerate().max_by(|a, b| a.1.partial_cmp(b.1).unwrap()).unwrap();
                    line += &format!("   most at {:.1} Hz", top[bb].1);
                    println!("{line}");
                }
                k = e.max(k + 1);
            }
        }
    }
    for (m, ws) in worst.iter_mut().enumerate() {
        if ws.is_empty() {
            continue;
        }
        ws.sort_by(|a, b| a.partial_cmp(b).unwrap());
        let q = |f: f32| ws[((ws.len() - 1) as f32 * f) as usize];
        let over = |mm: f32| 100.0 * ws.iter().filter(|&&x| x > mm).count() as f32 / ws.len() as f32;
        let (wp, ws2) = sq[m].iter().enumerate().max_by(|a, b| a.1.partial_cmp(b.1).unwrap()).unwrap();
        print!("  {:5.1} us/step", cost[m].0 / cost[m].1.max(1) as f64);
        println!(
            "  {:7} {:5.1} s  worst part a step: median {:5.2} p95 {:6.2} most {:6.2} mm   over 1 mm {:4.0} %  over 3 mm {:4.0} %   shakiest: {} ({:.2} mm rms)",
            MODES[m],
            ws.len() as f32 * DT,
            q(0.5),
            q(0.95),
            ws[ws.len() - 1],
            over(1.0),
            over(3.0),
            names[wp],
            (ws2 / (ws.len() * 2) as f64).sqrt()
        );
        let ch = &mut chat[m];
        ch.sort_by(|a, b| a.0.partial_cmp(&b.0).unwrap());
        let mut by = vec![0usize; np];
        for &(a, p) in ch.iter() {
            if a > 0.25 {
                by[p] += 1;
            }
        }
        let (bp, bn) = by.iter().enumerate().max_by_key(|x| x.1).unwrap();
        println!(
            "  {:7}          chatter (60 Hz):        median {:5.2} p95 {:6.2} most {:6.2} mm   steps over 0.25 mm mostly {} ({} of {})",
            "",
            ch[ch.len() / 2].0,
            ch[(ch.len() - 1) * 95 / 100].0,
            ch[ch.len() - 1].0,
            names[bp],
            bn,
            ch.len()
        );
    }
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let only = args.iter().find_map(|a| a.strip_prefix("case=")).map(|v| v.to_string());
    // (peaks=mm: every step whose worst part is over that, with how the part moved the steps around it)
    let peaks: f32 = args.iter().find_map(|a| a.strip_prefix("peaks=")).and_then(|v| v.parse().ok()).unwrap_or(0.0);
    let spectrum = args.iter().find_map(|a| a.strip_prefix("spectrum=")).map(|v| v.to_string());
    let sets: Vec<(String, f32)> = args.iter().filter_map(|a| a.strip_prefix("set:")).filter_map(|kv| kv.split_once('=')).map(|(k, v)| (k.to_string(), v.parse().unwrap_or(0.0))).collect();
    let cases = [
        Case { name: "stand", secs: 10.0, walk: false, kin: false, push: None, ball: None },
        Case { name: "pushed", secs: 8.0, walk: false, kin: false, push: Some((2.0, Vector::new(-60.0, 0.0, 0.0))), ball: None },
        Case { name: "hard", secs: 12.0, walk: false, kin: false, push: Some((2.0, Vector::new(-110.0, 0.0, 0.0))), ball: None },
        Case { name: "hit", secs: 8.0, walk: false, kin: false, push: None, ball: Some((6.0, 10.0)) },
        Case { name: "down", secs: 16.0, walk: false, kin: false, push: Some((2.0, Vector::new(0.0, 0.0, -260.0))), ball: None },
        Case { name: "walk", secs: 10.0, walk: true, kin: false, push: None, ball: None },
        Case { name: "walk kin", secs: 10.0, walk: true, kin: true, push: None, ball: None },
        Case { name: "stumble", secs: 10.0, walk: true, kin: false, push: Some((4.0, Vector::new(-100.0, 0.0, 0.0))), ball: None },
    ];
    for c in &cases {
        if only.as_deref().is_none_or(|o| o == c.name) {
            run(c, &sets, peaks, spectrum.as_deref());
        }
    }
}
