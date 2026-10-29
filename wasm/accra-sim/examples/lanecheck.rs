//! Do vehicles slide sideways? Kobina, 22 Oct 2026: "when they're switching lanes they just drift, never turning wheels
//! or angle tilt on the direction of movement". A run of the real lane graph (as simcheck.rs), every vehicle's move in
//! each step set against the way it faces: how fast it goes sideways (m/s, across its heading), how far its path
//! points off its heading while it moves (degrees), and, while it changes lane or pulls in, how far its front wheels
//! steer. Positions are the simulation's own, step to step (the drawing interpolates between them). And how jagged
//! its turning is (Kobina, 22 Oct 2026: curves look "steppy/jagged ... like the vehicles follow the jagged or
//! polygon-like curves of the roads"): how far its heading turns in a step, and how much that changes from one step to
//! the next (a corner taken at once is a spike: none, the whole turn, none).
//! What moved sideways or turned at once is sorted by where it was (changing lane, pulling in, near an edge's end: the
//! junctions' turns, in a squeeze, else).
//!   gunzip -c public/data/v1/traffic.bin > /tmp/traffic.raw
//!   cargo run --release --example lanecheck -- /tmp/traffic.raw [x y] [seconds]
//! and with BENDS=1 the centre lines' corners instead (how sharp, how far apart, how far the rounding runs from them);
//! PEDS=1 the people (steps that jump, steps backwards); SHOW=1 the sideways moves near an edge's end; SHOWJ=1 the turns
//! taken at once (over 20 degrees); TRACE_EDGE=<directed edge> its vehicles step by step over its first 14 m.
use accra_sim::Sim;

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let data = std::fs::read(&args[1]).expect("traffic.raw");
    let cx: f32 = args.get(2).and_then(|v| v.parse().ok()).unwrap_or(2080.0);
    let cy: f32 = args.get(3).and_then(|v| v.parse().ok()).unwrap_or(-5850.0);
    let secs: f32 = args.get(4).and_then(|v| v.parse().ok()).unwrap_or(240.0);
    let cfg = [700.0, 900.0, 600.0, 300.0, 300.0, 3.0, 256.0, 48.0, 8.0, 24.0, 2500.0, 400.0, 350.0];
    // length, width, wheel radius, role, weight (lib.rs MODEL_STRIDE): the eight roles' own models
    let sizes = [4.45, 1.7, 0.31, 3.8, 1.64, 0.29, 4.6, 1.84, 0.365, 5.3, 1.8, 0.37, 5.0, 1.72, 0.33, 7.6, 2.4, 0.47, 12.8, 2.6, 0.5, 2.0, 0.8, 0.3];
    let models: Vec<f32> = (0..8).flat_map(|m| [sizes[m * 3], sizes[m * 3 + 1], sizes[m * 3 + 2], m as f32, 1.0]).collect();
    let mut clips = [0.0f32; 60];
    for k in 0..20 {
        clips[k * 3] = k as f32 * 40.0;
        clips[k * 3 + 1] = 32.0;
        clips[k * 3 + 2] = if k < 8 { 1.15 } else { 0.0 };
    }
    let variants = [0.0f32; 48];
    let mut sim = Sim::new(&data, &cfg, &models, &clips, &variants, 12345);
    assert!(sim.ok(), "not a lane graph");
    unsafe {
        std::slice::from_raw_parts_mut(sim.kz_ptr(), sim.n_parking()).fill(0.0);
        std::slice::from_raw_parts_mut(sim.wz_ptr(), sim.n_wander()).fill(0.0);
        std::slice::from_raw_parts_mut(sim.sz_ptr(), sim.n_spots()).fill(0.0);
        std::slice::from_raw_parts_mut(sim.bz_ptr(), sim.n_bird_spots()).fill(0.0);
    }
    if std::env::var("BENDS").is_ok() {
        // the corners of the centre lines: how sharp, how far apart, and how far a curve through them (a quadratic
        // blend over half the shorter piece either side) would run from the corner
        let b = sim.bends();
        let mut ang: Vec<f32> = b.iter().map(|x| x[0]).collect();
        let mut seg: Vec<f32> = b.iter().map(|x| x[1].min(x[2])).collect();
        let mut dev: Vec<f32> = b.iter().map(|x| x[1].min(x[2]) * 0.25 * (x[0].to_radians() * 0.5).sin()).collect();
        let q = |v: &mut Vec<f32>, p: f32| { v.sort_by(|a, b| a.partial_cmp(b).unwrap()); v[((v.len() - 1) as f32 * p) as usize] };
        println!("{} corners; turn p50 {:.1} p90 {:.1} p99 {:.1} deg; shorter piece p10 {:.1} p50 {:.1} p90 {:.1} m; curve off the corner p50 {:.2} p90 {:.2} p99 {:.2} max {:.2} m",
            b.len(), q(&mut ang, 0.5), q(&mut ang, 0.9), q(&mut ang, 0.99), q(&mut seg, 0.1), q(&mut seg, 0.5), q(&mut seg, 0.9), q(&mut dev, 0.5), q(&mut dev, 0.9), q(&mut dev, 0.99), q(&mut dev, 1.0));
        return;
    }
    let dt = 0.05f32;
    if std::env::var("PEDS").is_ok() {
        // the people, who walk offset from the same centre lines: steps that jump (over 0.6 m in 50 ms, three times a
        // run) or go backwards against the way they face (over 0.05 m), counted step to step
        let steps = (secs / dt) as usize;
        let mut prev: Vec<Option<[f32; 3]>> = Vec::new();
        let (mut moves, mut jumps, mut back) = (0u64, 0u64, 0u64);
        for k in 0..steps {
            let t = k as f32 * dt;
            sim.step(dt, t, cx + t * 8.0, cy, 80.0, 8.0, 0.0, 0.6, 0.6, -0.53, 0.55, 60.0, 0.0);
            let n = sim.profile_begin(4000);
            if n > 0 {
                for v in unsafe { std::slice::from_raw_parts_mut(sim.qz_ptr(), n) } { if v.is_nan() { *v = 0.0 } }
                sim.profile_commit();
            }
            let hi = sim.ped_hi();
            prev.resize(hi.max(prev.len()), None);
            for i in 0..hi {
                let now = sim.ped_pose(i);
                if let (Some(a), Some(b)) = (prev[i], now) {
                    let (dx, dy) = (b[0] - a[0], b[1] - a[1]);
                    let d = (dx * dx + dy * dy).sqrt();
                    if d < 5.0 && t > 20.0 && d > 0.01 {
                        moves += 1;
                        if d > 0.6 { jumps += 1 }
                        if dx * b[2].sin() - dy * b[2].cos() < -0.05 { back += 1 }
                    }
                }
                prev[i] = now;
            }
        }
        println!("people: {} moves, {} jumps over 0.6 m in a step, {} backwards over 5 cm", moves, jumps, back);
        return;
    }
    let steps = (secs / dt) as usize;
    let mut prev: Vec<Option<[f32; 8]>> = Vec::new();
    // sideways speeds of every move (m/s), those at a crawl (under 1.5 m/s forward), the angle of the path off the
    // heading for moves of at least 1.5 m/s (degrees), and the steer while off the lane's middle
    let (mut side, mut crawl, mut slip, mut steer_lc) = (Vec::new(), Vec::new(), Vec::new(), Vec::new());
    let (mut changes, mut off_steps, mut off_still_moving) = (0u32, 0u64, 0u64);
    let (mut whys, mut odd) = ([0u32; 5], 0);
    // the heading's turn in each step while moving (degrees), its change from the step before, and the last turn by slot
    let (mut turn_step, mut jerk) = (Vec::new(), Vec::new());
    let mut last_turn: Vec<f32> = Vec::new();
    let (mut jwhy, mut big, mut traced) = ([0u32; 5], 0, 0);
    for k in 0..steps {
        let t = k as f32 * dt;
        let x = cx + t * 8.0;
        sim.step(dt, t, x, cy, 80.0, 8.0, 0.0, 0.6, 0.6, -0.53, 0.55, 60.0, 0.0);
        let n = sim.profile_begin(4000);
        if n > 0 {
            for v in unsafe { std::slice::from_raw_parts_mut(sim.qz_ptr(), n) } {
                if v.is_nan() { *v = 0.0 }
            }
            sim.profile_commit();
        }
        let hi = sim.veh_hi();
        prev.resize(hi.max(prev.len()), None);
        last_turn.resize(hi.max(last_turn.len()), f32::NAN);
        for i in 0..hi {
            let now = sim.veh_pose(i);
            if let (Some(a), Some(b)) = (prev[i], now) {
                // the same vehicle on the same edge (a slot taken again, or a new edge, is not a move to measure)
                let (dx, dy) = (b[0] - a[0], b[1] - a[1]);
                // (turning: across edges too, the junctions' turns, while it is the same vehicle moving)
                let moving = (dx * dx + dy * dy).sqrt() > 1.5 * dt && dx.abs() < 5.0 && dy.abs() < 5.0;
                if moving && t > 20.0 {
                    let tr = (((b[2] - a[2]) + std::f32::consts::PI).rem_euclid(std::f32::consts::TAU) - std::f32::consts::PI).to_degrees();
                    turn_step.push(tr.abs());
                    if !last_turn[i].is_nan() {
                        let j = (tr - last_turn[i]).abs();
                        jerk.push(j);
                        if j > 1.0 {
                            let m = sim.veh_more(i);
                            let why = if b[7] != a[7] { 0 } else if m[0] < 20.0 || m[1] - m[0] < 20.0 { 1 } else if m[2] < 1.0 { 2 } else if m[4] > 0.0 { 3 } else { 4 };
                            jwhy[why] += 1;
                            if j > 20.0 && big < 8 && std::env::var("SHOWJ").is_ok() {
                                big += 1;
                                println!("  turn jumps {:.1} deg: edge {} -> {}, s {:.1}/{:.1}, v {:.1}, moved {:.2} m", j, a[7], b[7], m[0], m[1], b[3], (dx * dx + dy * dy).sqrt());
                            }
                        }
                    }
                    last_turn[i] = tr;
                } else {
                    last_turn[i] = f32::NAN;
                }
                if b[7] == a[7] && dx.abs() < 5.0 && dy.abs() < 5.0 && t > 20.0 {
                    if b[6] != a[6] { changes += 1 }
                    // facing (east, north) = (sin h, -cos h); its right (-cos h, -sin h); the heading half way
                    let h = a[2] + (((b[2] - a[2]) + std::f32::consts::PI).rem_euclid(std::f32::consts::TAU) - std::f32::consts::PI) * 0.5;
                    let (fe, fnn) = (h.sin(), -h.cos());
                    let (along, lat) = (dx * fe + dy * fnn, dx * -fnn + dy * fe);
                    let (va, vl) = (along / dt, (lat / dt).abs());
                    side.push(vl);
                    if vl > 0.3 && t > 20.0 {
                        // what it was doing: changing lane, pulling in, near either end of its edge, in a squeeze
                        let m = sim.veh_more(i);
                        let why = if m[2] < 1.0 { 0 } else if m[3].abs() > 0.02 { 1 } else if m[0] < 20.0 || m[1] - m[0] < 20.0 { 2 } else if m[4] > 0.0 { 3 } else { 4 };
                        whys[why] += 1;
                        if why == 2 && odd < 14 && std::env::var("SHOW").is_ok() { odd += 1; println!("  near an end: v {:.1} sideways {:.2} s {:.1}/{:.1} p {:.2} over {:.0} m, shift {:.2}, steer {:.2}", va, vl, m[0], m[1], m[2], m[5], b[4], b[5]) }
                    }
                    if va < 1.5 { crawl.push(vl) } else { slip.push(lat.abs().atan2(along).to_degrees()) }
                    if b[4].abs() > 0.05 {
                        off_steps += 1;
                        if va > 0.2 { off_still_moving += 1 }
                        steer_lc.push(b[5].abs().to_degrees());
                    }
                }
            }
            if now.is_none() { last_turn[i] = f32::NAN }
            // one edge's vehicles, step by step (TRACE_EDGE=<directed edge>)
            if let (Some(b), Ok(te)) = (now, std::env::var("TRACE_EDGE")) {
                let m = sim.veh_more(i);
                if b[7] == te.parse::<f32>().unwrap_or(-1.0) && m[0] < 14.0 && traced < 60 {
                    traced += 1;
                    println!("  #{} t {:.2} s {:.2} x {:.2} y {:.2} heading {:.1} v {:.1} lane {} steer {:.2}", i, t, m[0], b[0], b[1], b[2].to_degrees(), b[3], b[6], b[5]);
                }
            }
            prev[i] = now;
        }
    }
    let q = |v: &mut Vec<f32>, p: f32| -> f32 {
        if v.is_empty() { return 0.0 }
        v.sort_by(|a, b| a.partial_cmp(b).unwrap());
        v[((v.len() - 1) as f32 * p) as usize]
    };
    let over = |v: &Vec<f32>, x: f32| v.iter().filter(|&&a| a > x).count();
    println!("{} moves measured, {} lane changes", side.len(), changes);
    println!("moves over 0.3 m/s sideways: {} changing lane, {} pulling in or out, {} within 20 m of an edge's end, {} in a squeeze, {} else", whys[0], whys[1], whys[2], whys[3], whys[4]);
    println!("sideways speed (m/s): p50 {:.3}  p99 {:.3}  p99.9 {:.3}  max {:.3}; moves over 0.3 m/s sideways: {}", q(&mut side, 0.5), q(&mut side, 0.99), q(&mut side, 0.999), q(&mut side, 1.0), over(&side, 0.3));
    println!("at a crawl (under 1.5 m/s ahead), sideways: p99 {:.3}  max {:.3} m/s; over 0.1 m/s: {} of {}", q(&mut crawl, 0.99), q(&mut crawl, 1.0), over(&crawl, 0.1), crawl.len());
    println!("path off the heading, moving: p99 {:.2}  p99.9 {:.2}  max {:.2} degrees; over 3 degrees: {}", q(&mut slip, 0.99), q(&mut slip, 0.999), q(&mut slip, 1.0), over(&slip, 3.0));
    println!("turning, moving: heading turns a step p99 {:.2}  p99.9 {:.2}  max {:.2} deg; its change step to step p99 {:.2}  p99.9 {:.2}  max {:.2} deg; changes over 1 deg: {} of {}",
        q(&mut turn_step, 0.99), q(&mut turn_step, 0.999), q(&mut turn_step, 1.0), q(&mut jerk, 0.99), q(&mut jerk, 0.999), q(&mut jerk, 1.0), over(&jerk, 1.0), jerk.len());
    println!("  those over 1 deg: {} onto the next edge, {} within 20 m of an edge's end, {} changing lane, {} in a squeeze, {} else", jwhy[0], jwhy[1], jwhy[2], jwhy[3], jwhy[4]);
    println!("off its lane's middle: {} vehicle-steps ({} of them moving); front wheels then: p50 {:.2}  p90 {:.2}  max {:.2} degrees",
        off_steps, off_still_moving, q(&mut steer_lc, 0.5), q(&mut steer_lc, 0.9), q(&mut steer_lc, 1.0));
}
