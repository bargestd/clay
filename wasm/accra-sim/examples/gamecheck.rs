//! The street's manners towards the game's player (game.rs), on the real lane graph:
//!   - a "player's car" stood still in a moving vehicle's lane, 40 m ahead of it: the vehicle stops behind it (the
//!     least gap it left, and how fast it was going when it got there), and drives on once it is taken away;
//!   - the same at the player's speed driving ahead of it: it follows, never closer than its standing gap;
//!   - the near list round the player: how many vehicles and people, the nearest's distance;
//!   - a person taken (knocked down) and given back: gone from the near list while held, back after;
//!   - a step's time with sixteen obstacles against none.
//!   gunzip -c public/data/v1/traffic.bin > /tmp/traffic.raw
//!   cargo run --release --example gamecheck -- /tmp/traffic.raw [x y]
use accra_sim::game::{NP_OFF, NP_REC, NV_OFF, OB_REC};
use accra_sim::Sim;

fn meet(ax: f32, ay: f32, af: f32, ag: f32, al: f32, aw: f32, bx: f32, by: f32, bf: f32, bg: f32, bl: f32, bw: f32) -> bool {
    let (dx, dy) = (bx - ax, by - ay);
    for (ux, uy) in [(af, ag), (-ag, af), (bf, bg), (-bg, bf)] {
        let ra = (af * ux + ag * uy).abs() * al + (af * uy - ag * ux).abs() * aw;
        let rb = (bf * ux + bg * uy).abs() * bl + (bf * uy - bg * ux).abs() * bw;
        if (dx * ux + dy * uy).abs() > ra + rb { return false; }
    }
    true
}

fn heights(sim: &mut Sim) {
    let n = sim.profile_begin(4000);
    if n > 0 {
        for v in unsafe { std::slice::from_raw_parts_mut(sim.qz_ptr(), n) } { if v.is_nan() { *v = 0.0 } }
        sim.profile_commit();
    }
}

fn step(sim: &mut Sim, t: f32, cx: f32, cy: f32) {
    sim.step(0.05, t, cx, cy, 2.0, 0.0, 0.0, 0.6, 0.6, -0.2, 0.55, 2.0, 0.0);
    heights(sim);
}

/// one obstacle a vehicle's size (or a person's) at a place, facing (fe, fn), moving at (ve, vn)
fn obstacle(sim: &mut Sim, k: usize, x: f32, y: f32, z: f32, fe: f32, fnn: f32, ve: f32, vn: f32, person: bool) {
    let o = unsafe { std::slice::from_raw_parts_mut(sim.game_obs_ptr().add(4 + k * OB_REC), OB_REC) };
    let (hl, hw) = if person { (0.35, 0.35) } else { (2.26, 0.95) };
    o[..12].copy_from_slice(&[x, y, z, fe, fnn, hl, hw, ve, vn, if person { 2.0 } else { 1.0 }, 0.0, 0.0]);
    o[12..].fill(-1.0);
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let data = std::fs::read(&args[1]).expect("traffic.raw");
    let cx: f32 = args.get(2).and_then(|v| v.parse().ok()).unwrap_or(2080.0);
    let cy: f32 = args.get(3).and_then(|v| v.parse().ok()).unwrap_or(-5850.0);
    let cfg = [700.0, 600.0, 600.0, 300.0, 0.0, 3.0, 256.0, 48.0, 8.0, 24.0, 2500.0, 400.0, 0.0];
    let sizes = [4.45, 1.7, 0.31, 3.8, 1.64, 0.29, 4.6, 1.84, 0.365, 5.3, 1.8, 0.37, 5.0, 1.72, 0.33, 7.6, 2.4, 0.47, 12.8, 2.6, 0.5, 2.0, 0.8, 0.3];
    let models: Vec<f32> = (0..8).flat_map(|m| [sizes[m * 3], sizes[m * 3 + 1], sizes[m * 3 + 2], m as f32, 1.0]).collect();
    let mut clips = [0.0f32; 120];
    for k in 0..20 {
        clips[k * 3] = k as f32 * 40.0;
        clips[k * 3 + 1] = 32.0;
        clips[k * 3 + 2] = if k < 8 { 1.15 } else { 0.0 };
    }
    let variants = [0.0, 0.0, 32.0, 0.0, 1.0, 0.0, 1.0, 1.0, 33.0, 2.0, 1.0, 0.0];
    let mut sim = Sim::new(&data, &cfg, &models, &clips, &variants, 4321);
    assert!(sim.ok(), "not a lane graph");
    unsafe {
        std::slice::from_raw_parts_mut(sim.kz_ptr(), sim.n_parking()).fill(0.0);
        std::slice::from_raw_parts_mut(sim.wz_ptr(), sim.n_wander()).fill(0.0);
        std::slice::from_raw_parts_mut(sim.sz_ptr(), sim.n_spots()).fill(0.0);
        std::slice::from_raw_parts_mut(sim.bz_ptr(), sim.n_bird_spots()).fill(0.0);
    }
    let mut t = 0.0f32;
    for _ in 0..(40.0 / 0.05) as usize {
        step(&mut sim, t, cx, cy);
        t += 0.05;
    }
    // a vehicle under way near the middle, on a long enough stretch: the one the obstacle goes in front of
    let pick = (0..sim.veh_hi()).filter_map(|i| sim.veh_pose(i).map(|p| (i, p))).filter(|(i, p)| {
        let m = sim.veh_more(*i);
        p[3] > 6.0 && m[1] - m[0] > 60.0 && (p[0] - cx).hypot(p[1] - cy) < 200.0
    }).min_by(|a, b| (a.1[0] - cx).hypot(a.1[1] - cy).total_cmp(&(b.1[0] - cx).hypot(b.1[1] - cy)));
    let Some((i, p)) = pick else { println!("no vehicle under way on a long enough road near ({cx}, {cy})"); return };
    let (fe, fnn) = (p[2].sin(), -p[2].cos());
    // the obstacle 40 m ahead along its heading, in its lane (its offset right of the lane's middle undone)
    let (ox, oy) = (p[0] + fe * 40.0, p[1] + fnn * 40.0);
    let z = sim.veh_z(i);
    println!("vehicle #{i} at {:.1} m/s; a stopped car put 40 m ahead of it", p[3]);
    obstacle(&mut sim, 0, ox, oy, z, fe, fnn, 0.0, 0.0, false);
    sim.game_set(1);
    let (mut least, mut v_at, mut stopped_at) = (f32::MAX, 0.0f32, -1.0f32);
    for k in 0..(20.0 / 0.05) as usize {
        step(&mut sim, t, cx, cy);
        t += 0.05;
        let Some(q) = sim.veh_pose(i) else { println!("  it left the simulation after {:.1} s", k as f32 * 0.05); break };
        // the gap from its front to the obstacle's back, along its way
        let gap = ((ox - q[0]) * fe + (oy - q[1]) * fnn) - 2.26 - sim.veh_road(i).map(|r| r.2 * 0.5).unwrap_or(2.2);
        if gap < least { least = gap; v_at = q[3]; }
        if stopped_at < 0.0 && q[3] < 0.1 { stopped_at = k as f32 * 0.05; }
        if std::env::var("TRACE").is_ok() && k % 20 == 0 {
            let (len, wid) = sim.veh_road(i).map(|r| (r.2, r.3)).unwrap_or((4.4, 1.8));
            let (qf, qg) = (q[2].sin(), -q[2].cos());
            println!("  s1 {:.0} s: gap {gap:.1} speed {:.1} lanes {:?} lane {} overlap {} round {:?}", k as f32 * 0.05, q[3], sim.veh_lanes(i), q[6],
                meet(q[0], q[1], qf, qg, len * 0.5, wid * 0.5, ox, oy, fe, fnn, 2.26, 0.95), sim.veh_round(i));
        }
    }
    println!("  least gap {least:.2} m (at {v_at:.2} m/s); stood still after {stopped_at:.1} s");
    let near = unsafe { std::slice::from_raw_parts(sim.game_near_ptr(), sim.game_near_len()) };
    let (nv, np) = (near[0] as usize, near[1] as usize);
    let d0 = if nv > 0 { (near[NV_OFF + 2] - ox).hypot(near[NV_OFF + 3] - oy) } else { f32::NAN };
    println!("  near list: {nv} vehicles (nearest {d0:.1} m), {np} people");
    // taken away: it drives on
    sim.game_set(0);
    for _ in 0..(5.0 / 0.05) as usize {
        step(&mut sim, t, cx, cy);
        t += 0.05;
    }
    println!("  obstacle gone: after 5 s it goes at {:.1} m/s", sim.veh_pose(i).map(|q| q[3]).unwrap_or(-1.0));

    // the player driving ahead of a vehicle at 8 m/s in its lane
    let pick = (0..sim.veh_hi()).filter_map(|i| sim.veh_pose(i).map(|p| (i, p))).filter(|(i, p)| {
        let m = sim.veh_more(*i);
        p[3] > 8.0 && m[1] - m[0] > 120.0 && (p[0] - cx).hypot(p[1] - cy) < 250.0
    }).min_by(|a, b| (a.1[0] - cx).hypot(a.1[1] - cy).total_cmp(&(b.1[0] - cx).hypot(b.1[1] - cy)));
    if let Some((i, p)) = pick {
        let (fe, fnn) = (p[2].sin(), -p[2].cos());
        let (mut x, mut y) = (p[0] + fe * 15.0, p[1] + fnn * 15.0);
        let z = sim.veh_z(i);
        let (mut least, mut touched, mut held) = (f32::MAX, 0, 0);
        for _ in 0..(8.0 / 0.05) as usize {
            obstacle(&mut sim, 0, x, y, z, fe, fnn, fe * 6.0, fnn * 6.0, false);
            sim.game_set(1);
            step(&mut sim, t, cx, cy);
            t += 0.05;
            x += fe * 6.0 * 0.05;
            y += fnn * 6.0 * 0.05;
            let Some(q) = sim.veh_pose(i) else { break };
            let (len, wid) = sim.veh_road(i).map(|r| (r.2, r.3)).unwrap_or((4.4, 1.8));
            let (qf, qg) = (q[2].sin(), -q[2].cos());
            // the two boxes overlapping, and the gap between them along the vehicle's heading where it is beside the line
            if meet(q[0], q[1], qf, qg, len * 0.5, wid * 0.5, x, y, fe, fnn, 2.26, 0.95) { touched += 1; }
            let side = ((x - q[0]) * qg - (y - q[1]) * qf).abs();
            if side < 2.0 { least = least.min(((x - q[0]) * qf + (y - q[1]) * qg) - 2.26 - len * 0.5); }
            if sim.veh_road(i).map(|r| r.5 == 1).unwrap_or(false) { held += 1; }
        }
        println!("vehicle #{i} at {:.1} m/s behind the player driving 6 m/s 15 m ahead: least gap {least:.2} m while in line, boxes overlapping {touched} steps, held as for a car {held} of 160; its speed then {:.1}", p[3],
            sim.veh_pose(i).map(|q| q[3]).unwrap_or(-1.0));
    }

    // a stopped car of the game's in a moving vehicle's lane on a road of one lane each way: gone round, or waited behind
    let pick = (0..sim.veh_hi()).filter_map(|i| sim.veh_pose(i).map(|p| (i, p))).filter(|(i, p)| {
        let m = sim.veh_more(*i);
        p[3] > 5.0 && m[1] - m[0] > 80.0 && sim.veh_lanes(*i) == (1, 1) && (p[0] - cx).hypot(p[1] - cy) < 400.0
    }).min_by(|a, b| (a.1[0] - cx).hypot(a.1[1] - cy).total_cmp(&(b.1[0] - cx).hypot(b.1[1] - cy)));
    if let Some((i, p)) = pick {
        let (fe, fnn) = (p[2].sin(), -p[2].cos());
        let (ox, oy) = (p[0] + fe * 40.0 + fnn * p[4], p[1] + fnn * 40.0 - fe * p[4]);
        let z = sim.veh_z(i);
        let (mut passed, mut touched, mut least_side) = (None, 0, f32::MAX);
        for k in 0..(30.0 / 0.05) as usize {
            obstacle(&mut sim, 0, ox, oy, z, fe, fnn, 0.0, 0.0, false);
            sim.game_set(1);
            step(&mut sim, t, cx, cy);
            t += 0.05;
            let Some(q) = sim.veh_pose(i) else { break };
            let (len, wid) = sim.veh_road(i).map(|r| (r.2, r.3)).unwrap_or((4.4, 1.8));
            let (qf, qg) = (q[2].sin(), -q[2].cos());
            if meet(q[0], q[1], qf, qg, len * 0.5, wid * 0.5, ox, oy, fe, fnn, 2.26, 0.95) { touched += 1; }
            let along = (q[0] - ox) * fe + (q[1] - oy) * fnn;
            if along.abs() < 2.26 + len * 0.5 { least_side = least_side.min(((q[0] - ox) * fnn - (q[1] - oy) * fe).abs() - 0.95 - wid * 0.5); }
            if passed.is_none() && along > 2.26 + len * 0.5 { passed = Some(k as f32 * 0.05); }
            if std::env::var("TRACE").is_ok() && k % 40 == 0 {
                let r = sim.veh_road(i).unwrap();
                println!("  {:.0} s: lane_w/ehw {:?} along {along:.1} speed {:.1} why {} jam {:.1} round {:?} ahead {:?} mind {:?} oncoming(40) {}", k as f32 * 0.05, sim.veh_lane_w(i), q[3], r.5, r.6,
                    sim.veh_round(i), sim.veh_game_ahead(i, 30.0).0, sim.veh_mind(i), sim.veh_oncoming_clear(i, 40.0));
            }
        }
        println!("a stopped car of the game's 40 m ahead of #{i} on a road of a lane each way: past it {}; boxes overlapping {touched} steps; least room beside it {:.2} m",
            passed.map(|s| format!("after {s:.1} s")).unwrap_or("never (waited behind)".into()), least_side);
    }
    sim.game_set(0);

    // a person near taken and given back
    obstacle(&mut sim, 0, cx, cy, 0.0, 1.0, 0.0, 0.0, 0.0, true);
    sim.game_set(1);
    step(&mut sim, t, cx, cy);
    t += 0.05;
    let near: Vec<f32> = unsafe { std::slice::from_raw_parts(sim.game_near_ptr(), sim.game_near_len()) }.to_vec();
    if near[1] > 0.0 {
        let (slot, key) = (near[NP_OFF] as u32, near[NP_OFF + 1] as u32);
        let took = sim.game_take_person(slot, key);
        step(&mut sim, t, cx, cy);
        t += 0.05;
        let near2 = unsafe { std::slice::from_raw_parts(sim.game_near_ptr(), sim.game_near_len()) };
        let listed = (0..near2[1] as usize).any(|k| near2[NP_OFF + k * NP_REC] as u32 == slot);
        let at = sim.ped_pose(slot as usize);
        sim.game_give_person(slot, key, cx + 1.0, cy, 0.0, 0.0, 0);
        step(&mut sim, t, cx, cy);
        t += 0.05;
        let near3 = unsafe { std::slice::from_raw_parts(sim.game_near_ptr(), sim.game_near_len()) };
        let back = (0..near3[1] as usize).any(|k| near3[NP_OFF + k * NP_REC] as u32 == slot);
        println!("person #{slot}: taken {took}, in the near list while held {listed} (still in the street: {}), back after {back}", at.is_some());
    }

    // a step's time: sixteen obstacles round the camera against none
    let mut ms = [Vec::new(), Vec::new()];
    for r in 0..2 {
        for k in 0..16 {
            let a = k as f32 * 0.39;
            obstacle(&mut sim, k, cx + a.cos() * 25.0, cy + a.sin() * 25.0, 0.0, a.cos(), a.sin(), a.cos() * 8.0, a.sin() * 8.0, k % 3 == 0);
        }
        for _ in 0..400 {
            sim.game_set(if r == 0 { 0 } else { 16 });
            let s0 = std::time::Instant::now();
            step(&mut sim, t, cx, cy);
            ms[r].push(s0.elapsed().as_secs_f64() * 1e3);
            t += 0.05;
        }
        ms[r].sort_by(|a, b| a.total_cmp(b));
    }
    println!("a step: no obstacles median {:.3} ms (p99 {:.3}); sixteen median {:.3} ms (p99 {:.3}); {} vehicles, {} people",
        ms[0][200], ms[0][396], ms[1][200], ms[1][396], sim.vehicles(), sim.people());
}
