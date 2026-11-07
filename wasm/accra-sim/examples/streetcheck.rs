//! The street's manners round what stands in the way (Kobina, 7 Nov 2026: walkers "walk through buildings", "attempt to
//! walk through cars or motor bikes ... parked on their path", "through knocked down obstacles poles"; vehicles "passed
//! over a fallen electric pole"), on the real lane graph with the room beside the roads (walkroom.bin), A/B on one build
//! with Sim::street_off (OFF=7 all off, as before):
//!   - the city: walkers whose body is past the room beside their road (in a wall or a house), walkers inside a parked
//!     car or a vehicle standing still, sampled twice a second;
//!   - a pole lying across a road of one lane each way (and over its verges), then one lying along its kerb lane:
//!     vehicles whose body met it, that went round it, that turned round, and walkers inside it;
//!   - the step's time.
//!   gunzip -c public/data/v1/traffic.bin > /tmp/traffic.raw; gunzip -c public/data/v1/walkroom.bin > /tmp/walkroom.raw
//!   cargo run --release --example streetcheck -- /tmp/traffic.raw /tmp/walkroom.raw [x y] [seconds]
//!   OFF=7 cargo run --release --example streetcheck -- ...      (the same, the new manners off)
use accra_sim::game::OB_REC;
use accra_sim::Sim;

fn meet(ax: f32, ay: f32, af: f32, ag: f32, al: f32, aw: f32, bx: f32, by: f32, bf: f32, bg: f32, bl: f32, bw: f32) -> bool {
    let (dx, dy) = (bx - ax, by - ay);
    for (ux, uy) in [(af, ag), (-ag, af), (bf, bg), (-bg, bf)] {
        let ra = (af * ux + ag * uy).abs() * al + (af * uy - ag * ux).abs() * aw;
        let rb = (bf * ux + bg * uy).abs() * bl + (bf * uy - bg * ux).abs() * bw;
        if (dx * ux + dy * uy).abs() > ra + rb {
            return false;
        }
    }
    true
}

fn heights(sim: &mut Sim) {
    let n = sim.profile_begin(4000);
    if n > 0 {
        for v in unsafe { std::slice::from_raw_parts_mut(sim.qz_ptr(), n) } {
            if v.is_nan() {
                *v = 0.0
            }
        }
        sim.profile_commit();
    }
}

/// a step, and how long it took (ms)
fn step(sim: &mut Sim, t: f32, cx: f32, cy: f32) -> f64 {
    let t0 = std::time::Instant::now();
    sim.step(0.05, t, cx, cy, 2.0, 0.0, 0.0, 0.6, 0.6, -0.2, 0.55, 2.0, 0.0);
    let ms = t0.elapsed().as_secs_f64() * 1000.0;
    heights(sim);
    ms
}

/// a thing lying in the street (game.rs OK_THING): middle, the way it lies, half its length and width, and the room the
/// physics would have measured beyond each of its faces
fn thing(sim: &mut Sim, x: f32, y: f32, z: f32, fe: f32, fnn: f32, hl: f32, hw: f32, room: [f32; 4]) {
    let o = unsafe { std::slice::from_raw_parts_mut(sim.game_obs_ptr().add(4), OB_REC) };
    o[..12].copy_from_slice(&[x, y, z, fe, fnn, hl, hw, 0.0, 0.0, 3.0, 0.0, 0.0]);
    o[12..16].copy_from_slice(&room);
}

fn inside(px: f32, py: f32, x: f32, y: f32, fe: f32, fnn: f32, hl: f32, hw: f32, r: f32) -> bool {
    let (dx, dy) = (px - x, py - y);
    (dx * fe + dy * fnn).abs() < hl + r && (-dx * fnn + dy * fe).abs() < hw + r
}

fn pct(v: &mut Vec<f64>, q: f64) -> f64 {
    v.sort_by(|a, b| a.total_cmp(b));
    if v.is_empty() { 0.0 } else { v[((v.len() - 1) as f64 * q).round() as usize] }
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let data = std::fs::read(&args[1]).expect("traffic.raw");
    let room = std::fs::read(&args[2]).expect("walkroom.raw");
    let cx: f32 = args.get(3).and_then(|v| v.parse().ok()).unwrap_or(1417.0);
    let cy: f32 = args.get(4).and_then(|v| v.parse().ok()).unwrap_or(-6843.0);
    let secs: f32 = args.get(5).and_then(|v| v.parse().ok()).unwrap_or(120.0);
    let off: u32 = std::env::var("OFF").ok().and_then(|v| v.parse().ok()).unwrap_or(0);
    let cfg = [700.0, 600.0, 600.0, 300.0, 0.0, 3.0, 256.0, 48.0, 8.0, 24.0, 2500.0, 400.0, 350.0];
    let sizes = [4.45, 1.7, 0.31, 3.8, 1.64, 0.29, 4.6, 1.84, 0.365, 5.3, 1.8, 0.37, 5.0, 1.72, 0.33, 7.6, 2.4, 0.47, 12.8, 2.6, 0.5, 2.0, 0.8, 0.3];
    let models: Vec<f32> = (0..8).flat_map(|m| [sizes[m * 3], sizes[m * 3 + 1], sizes[m * 3 + 2], m as f32, 1.0]).collect();
    let mut clips = [0.0f32; 120];
    for k in 0..20 {
        clips[k * 3] = k as f32 * 40.0;
        clips[k * 3 + 1] = 32.0;
        clips[k * 3 + 2] = if k < 8 { 1.15 } else if k == 18 { 2.13 } else if k == 19 { 1.15 } else { 0.0 };
    }
    let variants = [0.0, 0.0, 32.0, 0.0, 1.0, 0.0, 1.0, 1.0, 33.0, 2.0, 1.0, 0.0, 0.0, 0.0, 48.0, 0.0, 1.0, 0.0, 1.0, 1.0, 32.0, 0.0, 1.0, 0.0,
        1.0, 1.0, 38.0, 2.0, 1.0, 0.0, 0.0, 0.0, 96.0, 1.0, 1.0, 0.0, 1.0, 1.0, 34.0, 2.0, 1.0, 0.0, 0.0, 3.0, 8.0, 1.0, 1.0, 0.0];
    let seed: u32 = std::env::var("SEED").ok().and_then(|v| v.parse().ok()).unwrap_or(12345);
    let mut sim = Sim::new(&data, &cfg, &models, &clips, &variants, seed);
    assert!(sim.ok(), "not a lane graph");
    assert!(sim.set_room(&room), "walkroom.raw is not this lane graph's");
    sim.street_off(off);
    unsafe {
        std::slice::from_raw_parts_mut(sim.kz_ptr(), sim.n_parking()).fill(0.0);
        std::slice::from_raw_parts_mut(sim.wz_ptr(), sim.n_wander()).fill(0.0);
        std::slice::from_raw_parts_mut(sim.sz_ptr(), sim.n_spots()).fill(0.0);
        std::slice::from_raw_parts_mut(sim.bz_ptr(), sim.n_bird_spots()).fill(0.0);
    }
    // (the room as walkroom.bin has it, whatever the A/B switched off)
    let room_of = |e: usize, k: usize| -> f32 { let b = room[16 + e * 2 + k]; if b == 255 { 99.0 } else { b as f32 * 0.05 } };
    println!("street_off {off}: {}", if off == 0 { "all on" } else { "parts off" });

    // ---- the city round (cx, cy)
    let mut t = 0.0f32;
    for _ in 0..(30.0 / 0.05) as usize {
        step(&mut sim, t, cx, cy);
        t += 0.05;
    }
    let (mut walk_n, mut in_wall, mut in_wall_deep, mut in_parked, mut in_standing) = (0u64, 0u64, 0u64, 0u64, 0u64);
    let mut ms = Vec::new();
    for k in 0..(secs / 0.05) as usize {
        ms.push(step(&mut sim, t, cx, cy));
        t += 0.05;
        if k % 10 != 0 {
            continue;
        }
        for i in 0..sim.ped_hi() {
            let Some((e, side, lat, hw)) = sim.ped_lateral(i) else { continue };
            walk_n += 1;
            // (a body's half width past the room: in the wall or the house)
            let over = lat + 0.22 - (hw + room_of(e, side));
            if over > 0.0 { in_wall += 1 }
            if over > 0.3 { in_wall_deep += 1 }
            let Some((px, py, _)) = sim.ped_state(i) else { continue };
            for q in 0..sim.parked_n() {
                let b = sim.parked_box(q);
                if inside(px, py, b[0], b[1], b[2].sin(), -b[2].cos(), b[3] * 0.5, b[4] * 0.5, 0.05) {
                    in_parked += 1;
                    break;
                }
            }
            for j in 0..sim.veh_hi() {
                let (Some(p), Some(r)) = (sim.veh_pose(j), sim.veh_road(j)) else { continue };
                if p[3] < 0.3 && inside(px, py, p[0], p[1], p[2].sin(), -p[2].cos(), r.2 * 0.5, r.3 * 0.5, 0.05) {
                    in_standing += 1;
                    if std::env::var("TRACE4").is_ok() && in_standing % 10 == 1 {
                        let (qf, qg) = (p[2].sin(), -p[2].cos());
                        let (a, l) = ((px - p[0]) * qf + (py - p[1]) * qg, -(px - p[0]) * qg + (py - p[1]) * qf);
                        println!("    in #{j} (why {}, jam {:.1}, len {:.1}): person {i} {a:.1} along {l:.1} left, place {:?}, gait {:?}, vehicle de {} s {:.1}",
                            r.5, r.6, r.2, sim.ped_place(i), sim.ped_gait(i).map(|g| (g.0, g.5, g.6, g.7)), r.0, r.1);
                    }
                    break;
                }
            }
        }
    }
    let n = walk_n.max(1) as f64;
    println!("city ({cx}, {cy}), {secs} s: {walk_n} walker samples; body past the room beside their road (in a wall or house) {in_wall} ({:.1}%), \
              over 0.3 m into it {in_wall_deep} ({:.1}%); inside a parked car {in_parked} ({:.2}%); inside a vehicle standing still {in_standing} ({:.2}%)",
        100.0 * in_wall as f64 / n, 100.0 * in_wall_deep as f64 / n, 100.0 * in_parked as f64 / n, 100.0 * in_standing as f64 / n);
    let mean = ms.iter().sum::<f64>() / ms.len().max(1) as f64;
    println!("  step: mean {mean:.3} ms, p99 {:.3} ms ({} steps)", pct(&mut ms, 0.99), ms.len());

    // ---- the people's manners: heads turned and leaning, in the city as it was sampled
    {
        let (mut n, mut looking, mut leaning, mut waiting, mut waiting_looking) = (0u32, 0u32, 0u32, 0u32, 0u32);
        for i in 0..sim.ped_hi() {
            let Some((st, _, _, yaw, lean, _)) = sim.ped_manners(i) else { continue };
            n += 1;
            if yaw.abs() > 0.05 { looking += 1 }
            if lean > 0 { leaning += 1 }
            if st == 1 { waiting += 1; if yaw.abs() > 0.05 { waiting_looking += 1 } }
        }
        println!("  manners now: {n} people, {looking} with the head turned, {leaning} leaning; {waiting} waiting at a kerb, {waiting_looking} of them looking along the road");
    }
    // ---- a car of the game's driven at 12 m/s along a road with people about: their reactions
    if let Some((i0, p)) = (0..sim.veh_hi()).filter_map(|i| sim.veh_pose(i).map(|p| (i, p))).filter(|(i, p)| {
        let m = sim.veh_more(*i);
        p[3] > 4.0 && m[1] - m[0] > 120.0 && (p[0] - cx).hypot(p[1] - cy) < 300.0
    }).min_by(|a, b| (a.1[0] - cx).hypot(a.1[1] - cy).total_cmp(&(b.1[0] - cx).hypot(b.1[1] - cy))) {
        let (fe, fnn) = (p[2].sin(), -p[2].cos());
        let (mut x, mut y) = (p[0] + fe * 10.0, p[1] + fnn * 10.0);
        let z = sim.veh_z(i0);
        let (mut reacted, mut braced, mut dropped) = (std::collections::BTreeSet::new(), std::collections::BTreeSet::new(), std::collections::BTreeSet::new());
        for _ in 0..(10.0 / 0.05) as usize {
            let o = unsafe { std::slice::from_raw_parts_mut(sim.game_obs_ptr().add(4), OB_REC) };
            o[..12].copy_from_slice(&[x, y, z + 0.6, fe, fnn, 2.26, 0.95, fe * 12.0, fnn * 12.0, 1.0, 0.0, 0.0]);
            o[12..16].fill(-1.0);
            sim.game_set(1);
            step(&mut sim, t, x, y);
            t += 0.05;
            x += fe * 12.0 * 0.05;
            y += fnn * 12.0 * 0.05;
            for i in 0..sim.ped_hi() {
                let Some((_, react, brace, _, _, since)) = sim.ped_manners(i) else { continue };
                if react != 0 { reacted.insert(i); }
                if brace > 0.0 { braced.insert(i); }
                if since < 0.1 { dropped.insert(i); }
            }
        }
        sim.game_set(0);
        println!("a car of the game's at 12 m/s for 120 m: {} crossing people reacted, {} braced, {} let a head load go", reacted.len(), braced.len(), dropped.len());
    }
    // ---- a pole down: across the road (and over both verges), then along the kerb lane
    for (name, across) in [("across the road", true), ("along its kerb lane", false)] {
        let pick = (0..sim.veh_hi()).filter_map(|i| sim.veh_pose(i).map(|p| (i, p))).filter(|(i, p)| {
            let m = sim.veh_more(*i);
            p[3] > 4.0 && m[0] > 5.0 && m[1] - m[0] > 70.0 && sim.veh_lanes(*i) == (1, 1) && (p[0] - cx).hypot(p[1] - cy) < 500.0
        }).min_by(|a, b| (a.1[0] - cx).hypot(a.1[1] - cy).total_cmp(&(b.1[0] - cx).hypot(b.1[1] - cy)));
        let Some((i0, p)) = pick else { println!("pole {name}: no vehicle under way on a road of one lane each way near"); continue };
        let (fe, fnn) = (p[2].sin(), -p[2].cos());
        let (rx, ry) = (fnn, -fe);
        let (_, hw) = sim.veh_lane_w(i0);
        let lane_off = p[4];
        // (the pole's middle 35 m ahead: across, over the road's middle; along, in its lane)
        let (ox, oy) = if across { (p[0] + fe * 35.0 - rx * (hw * 0.5 + lane_off), p[1] + fnn * 35.0 - ry * (hw * 0.5 + lane_off)) } else { (p[0] + fe * 35.0, p[1] + fnn * 35.0) };
        let (pf, pg, hl, hwid) = if across { (rx, ry, hw + 2.5, 0.18) } else { (fe, fnn, 3.5, 0.18) };
        let z = sim.veh_z(i0);
        let (mut touched, mut turned, mut walkers_in) = (std::collections::BTreeSet::new(), std::collections::BTreeSet::new(), 0u32);
        let (mut before, mut past) = (std::collections::BTreeSet::new(), std::collections::BTreeSet::new());
        let mut ms = Vec::new();
        for kk in 0..(90.0 / 0.05) as usize {
            // (the room round it as the physics would measure it: across the road, a wall a metre past each end; along
            // its lane, open along the road and across it, a wall 1.5 m past the kerb)
            let room = if across { [1.0, 1.0, 6.0, 6.0] } else { [6.0, 6.0, 6.0, 6.0] };
            thing(&mut sim, ox, oy, z, pf, pg, hl, hwid, room);
            sim.game_set(1);
            ms.push(step(&mut sim, t, ox, oy));
            t += 0.05;
            for j in 0..sim.veh_hi() {
                let (Some(q), Some(r)) = (sim.veh_pose(j), sim.veh_road(j)) else { continue };
                let (qf, qg) = (q[2].sin(), -q[2].cos());
                if meet(q[0], q[1], qf, qg, r.2 * 0.5, r.3 * 0.5, ox, oy, pf, pg, hl, hwid) && touched.insert(j) && std::env::var("TRACE").is_ok() {
                    let (along, lat) = ((q[0] - ox) * fe + (q[1] - oy) * fnn, (q[0] - ox) * rx + (q[1] - oy) * ry);
                    println!("    {:.2} s: #{j} met it at {along:.1} m along, {lat:.1} m across: {:.1} m/s, turning {:.2}, why {}, jam {:.1}, lane {}, shift+pull {:.2}, round {:?}, ahead {:?}, de {}",
                        kk as f32 * 0.05, q[3], sim.veh_turning(j), r.5, r.6, q[6], q[4], sim.veh_round(j), sim.veh_game_ahead(j, 30.0).0, q[7]);
                }
                if sim.veh_turning(j) < 1.0 && std::env::var("TRACE2").is_ok() {
                    let (along, lat) = ((q[0] - ox) * fe + (q[1] - oy) * fnn, (q[0] - ox) * rx + (q[1] - oy) * ry);
                    let m = sim.veh_more(j);
                    println!("      #{j} turning {:.2}: {along:.2} along {lat:.2} across, heading {:.2}, {:.2} m/s, s {:.1} of {:.1}, de {}", sim.veh_turning(j), q[2], q[3], m[0], m[1], q[7]);
                }
                if sim.veh_turning(j) < 1.0 && turned.insert(j) && std::env::var("TRACE").is_ok() {
                    let (along, lat) = ((q[0] - ox) * fe + (q[1] - oy) * fnn, (q[0] - ox) * rx + (q[1] - oy) * ry);
                    println!("    #{j} turns round at {along:.1} m along, {lat:.1} m across, {:.1} m/s, length {:.1}", q[3], r.2);
                }
                // (along the first vehicle's way: behind the pole and heading its way, then beyond it)
                let along = (q[0] - ox) * fe + (q[1] - oy) * fnn;
                let lat = ((q[0] - ox) * rx + (q[1] - oy) * ry).abs();
                let heading_on = qf * fe + qg * fnn > 0.7;
                if lat < hw + 3.0 && heading_on && (-30.0..-3.0).contains(&along) {
                    before.insert(j);
                }
                if lat < hw + 3.0 && heading_on && along > 8.0 && before.contains(&j) {
                    past.insert(j);
                }
            }
            if std::env::var("TRACE3").is_ok() && (t * 20.0) as u32 % 200 == 0 {
                for &j in before.iter() {
                    if let (Some(q), Some(r)) = (sim.veh_pose(j), sim.veh_road(j)) {
                        let (along, lat) = ((q[0] - ox) * fe + (q[1] - oy) * fnn, (q[0] - ox) * rx + (q[1] - oy) * ry);
                        let mm = sim.veh_mind(j);
                        println!("      t {t:.0} #{j} {along:.1} along {lat:.1} across {:.1} m/s why {} jam {:.1} round {:?} decided {:.1} s, oncoming clear {}",
                            q[3], r.5, r.6, sim.veh_round(j), mm.2, sim.veh_oncoming_clear(j, 40.0));
                        if r.5 == 4 {
                            // (the people near its front)
                            let (qf, qg) = (q[2].sin(), -q[2].cos());
                            for i in 0..sim.ped_hi() {
                                let Some((px, py, st)) = sim.ped_state(i) else { continue };
                                let (a, l) = ((px - q[0]) * qf + (py - q[1]) * qg, -(px - q[0]) * qg + (py - q[1]) * qf);
                                if a > 0.0 && a < 8.0 && l.abs() < 3.0 {
                                    let pl = sim.ped_place(i);
                                    println!("        person {i}: {a:.1} ahead {l:.1} left, state {st}, place {:?}, gait {:?}", pl, sim.ped_gait(i).map(|g| (g.5, g.6, g.7)));
                                }
                            }
                        }
                    }
                }
            }
            for i in 0..sim.ped_hi() {
                if let Some((px, py, _)) = sim.ped_state(i) {
                    if inside(px, py, ox, oy, pf, pg, hl, hwid, 0.15) {
                        walkers_in += 1;
                        if std::env::var("TRACE").is_ok() && walkers_in % 600 == 1 {
                            println!("      walker {i} inside it at {:.1} s: state {:?}, gait {:?}", kk as f32 * 0.05, sim.ped_place(i), sim.ped_gait(i).map(|g| (g.0, g.5, g.6)));
                        }
                    }
                }
            }
        }
        sim.game_set(0);
        let mean = ms.iter().sum::<f64>() / ms.len().max(1) as f64;
        println!("pole {name} (35 m ahead of #{i0}, 90 s): {} came up behind it, {} got past it, {} turned round, {} met it with their body, \
                  walker samples inside it {walkers_in}; step mean {mean:.3} ms, p99 {:.3} ms",
            before.len(), past.len(), turned.len(), touched.len(), pct(&mut ms, 0.99));
        for _ in 0..(10.0 / 0.05) as usize {
            step(&mut sim, t, cx, cy);
            t += 0.05;
        }
    }
}
