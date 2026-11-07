//! The street mind's check (docs/game/street-mind.md, step 1: nothing waits forever), on the real lane graph, with
//! only the crate's public calls so the same file runs on a copy of the crate from before the mind:
//!   - blocked by the player: a stopped car of the game's put 40 m ahead of a moving vehicle in its lane, for 90 s, on
//!     roads of one lane each way and on roads of two or more: whether that vehicle got past and when, how many of
//!     those queued behind it got past, the longest any of them was still waiting at the end, the horns meanwhile;
//!   - the city: 300 s at busy places, sampled each second: vehicles getting nowhere over 20 s and over 60 s,
//!     vehicles pushing through after their wait, deadlock loops (vehicles each held by the next, round to the first),
//!     horns a minute, and a step's time.
//!   gunzip -c public/data/v1/traffic.bin > /tmp/traffic.raw
//!   cargo run --release --example mindcheck -- /tmp/traffic.raw [city|blocked|all]
//! TRACE=1 with RUSTFLAGS="--cfg mind" (this build's own calls, not the copy's): the first vehicle every 2 s and the
//! queue at the end (ONE=1: on the roads of one lane each way)
use accra_sim::game::OB_REC;
use accra_sim::Sim;

const NONE: u32 = u32::MAX;

fn new_sim(data: &[u8], seed: u32) -> Sim {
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
    let mut sim = Sim::new(data, &cfg, &models, &clips, &variants, seed);
    assert!(sim.ok(), "not a lane graph");
    unsafe {
        std::slice::from_raw_parts_mut(sim.kz_ptr(), sim.n_parking()).fill(0.0);
        std::slice::from_raw_parts_mut(sim.wz_ptr(), sim.n_wander()).fill(0.0);
        std::slice::from_raw_parts_mut(sim.sz_ptr(), sim.n_spots()).fill(0.0);
        std::slice::from_raw_parts_mut(sim.bz_ptr(), sim.n_bird_spots()).fill(0.0);
    }
    sim
}

fn step(sim: &mut Sim, t: f32, cx: f32, cy: f32, h: f32) {
    sim.step(0.05, t, cx, cy, h, 0.0, 0.0, 0.6, 0.6, -0.2, 0.55, h, 0.0);
    let n = sim.profile_begin(4000);
    if n > 0 {
        for v in unsafe { std::slice::from_raw_parts_mut(sim.qz_ptr(), n) } {
            if v.is_nan() { *v = 0.0 }
        }
        sim.profile_commit();
    }
}

fn obstacle(sim: &mut Sim, x: f32, y: f32, z: f32, fe: f32, fnn: f32) {
    let o = unsafe { std::slice::from_raw_parts_mut(sim.game_obs_ptr().add(4), OB_REC) };
    o[..12].copy_from_slice(&[x, y, z, fe, fnn, 2.26, 0.95, 0.0, 0.0, 1.0, 0.0, 0.0]);
    if o.len() > 12 { o[12..].fill(-1.0); }
}

/// vehicles in deadlock loops: each held back by the next (veh_by), round to the first, all getting nowhere
fn loops(sim: &Sim) -> (u32, u32) {
    let (mut n_loops, mut in_loops) = (0u32, 0u32);
    for i in 0..sim.veh_hi() {
        let Some(r) = sim.veh_road(i) else { continue };
        if r.6 < 5.0 { continue }
        let (mut j, mut low, mut len) = (sim.veh_by(i), i, 1u32);
        for _ in 0..8 {
            if j == NONE { break }
            let ju = j as usize;
            if ju == i {
                // counted once, by its lowest slot
                if low == i { n_loops += 1; in_loops += len; }
                break;
            }
            if sim.veh_road(ju).map(|r| r.6 < 5.0).unwrap_or(true) { break }
            low = low.min(ju);
            len += 1;
            j = sim.veh_by(ju);
        }
    }
    (n_loops, in_loops)
}

fn city(data: &[u8]) {
    let places = [("central", 2080.0f32, -5850.0f32), ("circle", 430.0, -4600.0), ("makola", 1452.0, -6845.0), ("tetteh quarshie", 4880.0, 1330.0), ("junction", 5491.0, -2573.0)];
    println!("the city: 300 s at each place, the camera 40 m up, sampled each second after the first 30 s");
    let (mut all_ms, mut tot) = (Vec::new(), [0u64; 6]);
    let mut tot_st = [0u64; 2];
    let only = std::env::var("PLACE").ok();
    for (name, cx, cy) in places {
        if only.as_deref().is_some_and(|p| !name.starts_with(p)) { continue }
        let mut sim = new_sim(data, std::env::var("SEED").ok().and_then(|v| v.parse().ok()).unwrap_or(12345));
        #[cfg(mind)]
        if let Some(o) = std::env::var("OFF").ok().and_then(|v| v.parse().ok()) { sim.mind_off(o) }
        let mut ms = Vec::new();
        let (mut over20, mut over60, mut pushed, mut lp, mut inlp, mut samples) = (0u64, 0u64, 0u64, 0u64, 0u64, 0u64);
        let mut veh = 0u64;
        let mut honk0 = 0;
        // what the head of each stuck queue holds back for: free, car, signal, give way, person, dwell, a game obstacle's
        // or none (the chain ran out or round)
        let mut heads = [0u64; 7];
        // the same measure on any build: seconds each slot has stood (under 0.5 m/s), not at a red light, and its seed
        let mut stood = vec![(0.0f32, 0u32); 4096];
        let (mut st20, mut st60) = (0u64, 0u64);
        for k in 0..(300.0 / 0.05) as usize {
            let t = k as f32 * 0.05;
            let s0 = std::time::Instant::now();
            step(&mut sim, t, cx, cy, 40.0);
            if t > 30.0 { ms.push(s0.elapsed().as_secs_f64() * 1e3) }
            if k == 600 { honk0 = sim.honks() }
            if t > 30.0 && k % 20 == 0 {
                samples += 1;
                veh += sim.vehicles() as u64;
                for i in 0..sim.veh_hi() {
                    if let Some(r) = sim.veh_road(i) {
                        if r.6 > 20.0 {
                            over20 += 1;
                            let (mut h, mut n) = (i, 0);
                            while n < 12 {
                                let b = sim.veh_by(h);
                                if b == NONE || b as usize == i { break }
                                h = b as usize;
                                n += 1;
                            }
                            let w = sim.veh_road(h).map(|r| r.5 as usize).unwrap_or(6).min(6);
                            heads[w] += 1;
                        }
                        if r.6 > 60.0 { over60 += 1 }
                        if r.7 { pushed += 1 }
                    }
                }
                for i in 0..sim.veh_hi().min(4096) {
                    match (sim.veh_pose(i), sim.veh_road(i)) {
                        (Some(q), Some(r)) => {
                            // (a slot dead at the last sample is a new vehicle now)
                            if stood[i].1 == 0 { stood[i] = (0.0, 1) }
                            if q[3] < 0.5 && r.5 != 2 { stood[i].0 += 1.0 } else { stood[i].0 = 0.0 }
                            if stood[i].0 > 20.0 { st20 += 1 }
                            if stood[i].0 > 60.0 { st60 += 1 }
                        }
                        _ => stood[i] = (0.0, 0),
                    }
                }
                let (a, b) = loops(&sim);
                lp += a as u64;
                inlp += b as u64;
            }
        }
        let horns = sim.honks() - honk0;
        ms.sort_by(|a, b| a.total_cmp(b));
        let s = samples as f64;
        println!("  {name:16} vehicles {:5.0}  over 20 s {:5.1}  over 60 s {:5.1}  pushing {:4.1}  loops {:4.2} ({:4.1} vehicles)  horns {:5.1}/min  step median {:.3} ms p99 {:.3}",
            veh as f64 / s, over20 as f64 / s, over60 as f64 / s, pushed as f64 / s, lp as f64 / s, inlp as f64 / s, horns as f64 / 4.5, ms[ms.len() / 2], ms[ms.len() * 99 / 100]);
        println!("                   standing (not at a light) over 20 s {:5.1}  over 60 s {:5.1}", st20 as f64 / s, st60 as f64 / s);
        #[cfg(mind)]
        println!("                   deadlocks broken {}  flashes {}  decisions {}", sim.mind_broken(), sim.mind_flashes(), sim.mind_decided());
        tot_st[0] += st20;
        tot_st[1] += st60;
        println!("                   stuck over 20 s by what their queue's head holds for (free car signal give-way person dwell other): {:?}", heads.map(|h| (h as f64 / s * 10.0).round() / 10.0));
        for (q, v) in [over20, over60, pushed, lp, inlp, horns as u64].iter().enumerate() { tot[q] += v }
        all_ms.extend(ms);
    }
    all_ms.sort_by(|a, b| a.total_cmp(b));
    let s = 270.0 * places.len() as f64;
    println!("  all places: standing (not at a light) over 20 s {:.1}  over 60 s {:.1}", tot_st[0] as f64 / (270.0 * places.len() as f64), tot_st[1] as f64 / (270.0 * places.len() as f64));
    println!("  all places: over 20 s {:.1}  over 60 s {:.1}  pushing {:.1}  loops {:.2} ({:.1} vehicles)  horns {:.1}/min  step median {:.3} ms p99 {:.3}",
        tot[0] as f64 / s, tot[1] as f64 / s, tot[2] as f64 / s, tot[3] as f64 / s, tot[4] as f64 / s, tot[5] as f64 / (4.5 * places.len() as f64),
        all_ms[all_ms.len() / 2], all_ms[all_ms.len() * 99 / 100]);
}

fn blocked(data: &[u8]) {
    #[allow(unused_variables)]
    let trace = std::env::var("TRACE").is_ok();
    let busy = std::env::var("BUSY").is_ok();
    let places = [(2080.0f32, -5850.0f32), (430.0, -4600.0), (1452.0, -6845.0), (4880.0, 1330.0), (5491.0, -2573.0), (2550.0, -1111.0)];
    println!("blocked by the player: a stopped car 40 m ahead of a moving vehicle, in its lane, for 90 s");
    let mut sums = [(0u32, 0u32, 0u32, 0u32, 0.0f32, 0u32); 2];
    for (pi, &(cx, cy)) in places.iter().enumerate() {
        for one_lane in [true, false] {
            let mut sim = new_sim(data, std::env::var("SEED").ok().and_then(|v| v.parse::<u32>().ok()).unwrap_or(777) + pi as u32);
            #[cfg(mind)]
            if let Some(o) = std::env::var("OFF").ok().and_then(|v| v.parse().ok()) { sim.mind_off(o) }
            let mut t = 0.0f32;
            for _ in 0..(40.0 / 0.05) as usize {
                step(&mut sim, t, cx, cy, 2.0);
                t += 0.05;
            }
            let ok = |sim: &Sim, i: usize, p: &[f32; 8]| {
                let m = sim.veh_more(i);
                let (f, b) = sim.veh_lanes(i);
                p[3] > 5.0 && m[1] - m[0] > 90.0 && m[2] >= 1.0 && (if one_lane { f == 1 && b == 1 } else { f >= 2 })
                    && (p[0] - cx).hypot(p[1] - cy) < 500.0
            };
            // (BUSY=1: on a road of one lane each way, the one with the most coming the other way just now)
            let oncoming = |sim: &Sim, i: usize| {
                let de = sim.veh_road(i).map(|r| r.0).unwrap_or(u32::MAX);
                (0..sim.veh_hi()).filter(|&j| sim.veh_road(j).is_some_and(|r| r.0 == de ^ 1)).count()
            };
            let pick = if busy && one_lane {
                (0..sim.veh_hi()).filter_map(|i| sim.veh_pose(i).map(|p| (i, p))).filter(|(i, p)| ok(&sim, *i, p))
                    .map(|(i, p)| (i, p, oncoming(&sim, i))).filter(|q| q.2 >= 2).max_by_key(|q| q.2).map(|q| (q.0, q.1))
            } else {
                (0..sim.veh_hi()).filter_map(|i| sim.veh_pose(i).map(|p| (i, p))).filter(|(i, p)| ok(&sim, *i, p))
                    .min_by(|a, b| (a.1[0] - cx).hypot(a.1[1] - cy).total_cmp(&(b.1[0] - cx).hypot(b.1[1] - cy)))
            };
            let Some((i, p)) = pick else { continue };
            let de = p[7] as u32;
            let (fe, fnn) = (p[2].sin(), -p[2].cos());
            // in its lane's middle (its offset right of it undone)
            let (ox, oy) = (p[0] + fe * 40.0 + fnn * p[4], p[1] + fnn * 40.0 - fe * p[4]);
            let z = sim.veh_z(i);
            let honk0 = sim.honks();
            let mut passed_at: Option<f32> = None;
            // everyone who came to stand behind it on its road, and which of them got past
            let mut queued: Vec<(usize, u32)> = Vec::new();
            let mut got_past: Vec<usize> = Vec::new();
            for k in 0..(90.0 / 0.05) as usize {
                obstacle(&mut sim, ox, oy, z, fe, fnn);
                sim.game_set(1);
                step(&mut sim, t, ox, oy, 2.0);
                t += 0.05;
                #[cfg(mind)]
                {
                if trace && k % 40 == 0 && (one_lane == std::env::var("ONE").is_ok()) {
                    if let (Some(q), Some(r)) = (sim.veh_pose(i), sim.veh_road(i)) {
                        let along = (q[0] - ox) * fe + (q[1] - oy) * fnn;
                        let (lw, hw) = sim.veh_lane_w(i);
                        let md = sim.veh_mind(i);
                        let ga = sim.veh_game_ahead(i, 12.0);
                        println!("      game ahead {:?}  shifts {:?}  len {:.2} wid {:.2}  {}", ga.0, ga.1.map(|v| (v * 100.0).round() / 100.0), r.2, r.3, sim.veh_round_why(i));
                        println!("    t {:4.0}  along {:6.1}  v {:4.1}  lane {} off {:5.2} lc {:.2}  why {}  by {}  jam {:5.1}  round {:?} for {:4.1}  lc_len {:.1}  lane w {:.2} half w {:.2}  clear 30 m {}  gheld {}",
                            k as f32 * 0.05, along, q[3], q[6], q[4], md.6, r.5, sim.veh_by(i) as i64, r.6, sim.veh_game_round(i), md.2, md.3, lw, hw, sim.veh_oncoming_clear(i, 30.0), md.4);
                    }
                }
                }
                for j in 0..sim.veh_hi() {
                    let (Some(q), Some(r)) = (sim.veh_pose(j), sim.veh_road(j)) else { continue };
                    let along = (q[0] - ox) * fe + (q[1] - oy) * fnn;
                    let side = ((q[0] - ox) * fnn - (q[1] - oy) * fe).abs();
                    let key = sim.veh_more(j)[0].to_bits() ^ j as u32; // (not a key: the slot is enough with the check below)
                    let _ = key;
                    if r.0 == de && along < -3.0 && along > -80.0 && side < 4.0 && r.4 < 0.5 && !queued.iter().any(|&(s, _)| s == j) {
                        queued.push((j, k as u32));
                    }
                    if along > 2.26 + r.2 * 0.5 && side < 6.0 && queued.iter().any(|&(s, _)| s == j) && !got_past.contains(&j) {
                        got_past.push(j);
                    }
                    if j == i && passed_at.is_none() && along > 2.26 + r.2 * 0.5 && side < 6.0 {
                        passed_at = Some(k as f32 * 0.05);
                    }
                }
            }
            #[cfg(mind)]
            if trace && (one_lane == std::env::var("ONE").is_ok()) {
                for &(j, _) in &queued {
                    if let (Some(q), Some(r)) = (sim.veh_pose(j), sim.veh_road(j)) {
                        let m = sim.veh_more(j);
                        let md = sim.veh_mind(j);
                        let along = (q[0] - ox) * fe + (q[1] - oy) * fnn;
                        let side = (q[0] - ox) * fnn - (q[1] - oy) * fe;
                        println!("      #{j}: lane {} of {:?}  s {:5.1} of {:5.1}  along {:6.1} right {:5.1}  off {:5.2}  v {:4.1}  why {}  by {}  gheld {}  jam {:5.1}  round for {:4.1} s  side {}  lc {:.2} of {:.1}  past {}",
                            q[6], sim.veh_lanes(j), m[0], m[1], along, side, q[4], q[3], r.5, sim.veh_by(j) as i64, md.4, r.6, md.2, md.5, md.6, md.3, got_past.contains(&j));
                        if md.4 { println!("         {}", sim.veh_round_why(j)); }
                    }
                }
            }
            // still waiting behind it at the end: the longest of those
            let mut longest = 0.0f32;
            let mut waiting = 0;
            for &(j, since) in &queued {
                if got_past.contains(&j) { continue }
                let Some(q) = sim.veh_pose(j) else { continue };
                let along = (q[0] - ox) * fe + (q[1] - oy) * fnn;
                if along < 0.0 && along > -90.0 && q[3] < 1.0 {
                    waiting += 1;
                    longest = longest.max(90.0 - since as f32 * 0.05);
                }
            }
            let horns = sim.honks() - honk0;
            #[cfg(mind)]
            println!("    asks {}  stopped to let them through {}  flashes {}  decided {}  (the first: {:.2} m wide)", sim.mind_asks(), sim.mind_yields(), sim.mind_flashes(), sim.mind_yield_asked(), p[0].max(0.0) * 0.0 + sim.veh_road(i).map(|r| r.3).unwrap_or(-1.0));
            println!("  {} lane{}  #{i} near ({cx:.0}, {cy:.0}): past it {}; queued {}, got past {}, still waiting {} (longest {:.0} s); horns {}",
                if one_lane { "one" } else { "two+" }, if one_lane { " each way" } else { "s" },
                passed_at.map(|s| format!("after {s:4.1} s")).unwrap_or("never       ".into()), queued.len(), got_past.len(), waiting, longest, horns);
            let s = &mut sums[if one_lane { 0 } else { 1 }];
            s.0 += 1;
            if passed_at.is_some() { s.1 += 1 }
            s.2 += queued.len() as u32;
            s.3 += got_past.len() as u32;
            s.4 = s.4.max(longest);
            s.5 += horns;
            sim.game_set(0);
        }
    }
    for (k, s) in sums.iter().enumerate() {
        println!("  {}: the first got past in {} of {}; of {} queued {} got past; longest still waiting {:.0} s; horns {}",
            if k == 0 { "one lane each way" } else { "two lanes or more" }, s.1, s.0, s.2, s.3, s.4, s.5);
    }
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let data = std::fs::read(&args[1]).expect("traffic.raw");
    let what = args.get(2).map(|s| s.as_str()).unwrap_or("all");
    if what == "blocked" || what == "all" { blocked(&data) }
    if what == "city" || what == "all" { city(&data) }
}
