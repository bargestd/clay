//! People walking through people (Kobina, 25 Oct 2026: "humans walking through humans and cars"): a run of the real
//! lane graph (as trafficcheck.rs), sampled twice a second after the first 20 s, counting pairs of people closer than
//! 0.45 m between their middles (bodies inside each other) by what each was doing, and how many different pairs; and
//! people inside a vehicle's body (as trafficcheck counts them).
//!   gunzip -c public/data/v1/traffic.bin > /tmp/traffic.raw
//!   cargo run --release --example crowdcheck -- /tmp/traffic.raw [x y] [seconds]
use accra_sim::Sim;
use std::collections::{BTreeMap, BTreeSet};

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let data = std::fs::read(&args[1]).expect("traffic.raw");
    let cx: f32 = args.get(2).and_then(|v| v.parse().ok()).unwrap_or(1417.0);
    let cy: f32 = args.get(3).and_then(|v| v.parse().ok()).unwrap_or(-6843.0);
    let secs: f32 = args.get(4).and_then(|v| v.parse().ok()).unwrap_or(300.0);
    let cfg = [700.0, 600.0, 600.0, 300.0, 0.0, 3.0, 256.0, 48.0, 8.0, 24.0, 2500.0, 400.0, 0.0];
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
    unsafe {
        std::slice::from_raw_parts_mut(sim.kz_ptr(), sim.n_parking()).fill(0.0);
        std::slice::from_raw_parts_mut(sim.wz_ptr(), sim.n_wander()).fill(0.0);
        std::slice::from_raw_parts_mut(sim.sz_ptr(), sim.n_spots()).fill(0.0);
        std::slice::from_raw_parts_mut(sim.bz_ptr(), sim.n_bird_spots()).fill(0.0);
    }
    const STATE: [&str; 5] = ["walking", "waiting", "crossing", "standing", "pausing"];
    let (mut close, mut samples, mut people_n) = (0u32, 0u32, 0u64);
    let mut pairs: BTreeSet<(usize, usize)> = BTreeSet::new();
    let mut why: BTreeMap<String, u32> = BTreeMap::new();
    let (mut inside, mut inside_pairs) = (0u32, BTreeSet::new());
    let mut inside_why: BTreeMap<String, u32> = BTreeMap::new();
    const WHY: [&str; 8] = ["free", "car", "signal", "give way", "person", "stop", "?", "?"];
    let mut step_ms: Vec<f64> = Vec::new();
    let dt = 0.05f32;
    for k in 0..(secs / dt) as usize {
        let t = k as f32 * dt;
        let s0 = std::time::Instant::now();
        sim.step(dt, t, cx, cy, 80.0, 0.0, 0.0, 0.6, 0.6, -0.53, 0.55, 60.0, 0.0);
        if t > 20.0 { step_ms.push(s0.elapsed().as_secs_f64() * 1e3) }
        let n = sim.profile_begin(4000);
        if n > 0 {
            for v in unsafe { std::slice::from_raw_parts_mut(sim.qz_ptr(), n) } { if v.is_nan() { *v = 0.0 } }
            sim.profile_commit();
        }
        if t < 20.0 || k % 10 != 0 { continue }
        samples += 1;
        let hi = sim.ped_hi();
        let ps: Vec<(usize, f32, f32, u8, u8)> = (0..hi).filter_map(|i| sim.ped_state(i).map(|(x, y, s)| (i, x, y, s, sim.ped_gait(i).map(|g| g.6).unwrap_or(0)))).collect();
        people_n += ps.len() as u64;
        for a in 0..ps.len() {
            for b in a + 1..ps.len() {
                let (p, q) = (ps[a], ps[b]);
                // (a dog on a lead walks beside its owner: dogs are their own kind, 2, and left out)
                if p.4 == 2 || q.4 == 2 || (p.1 - q.1).abs() > 0.45 || (p.2 - q.2).abs() > 0.45 { continue }
                if (p.1 - q.1).hypot(p.2 - q.2) >= 0.45 { continue }
                // two standing together at a stall or a stop are placed apart by their spots; both standing still is not
                // walking through each other
                if p.3 == 3 && q.3 == 3 { continue }
                close += 1;
                pairs.insert((p.0, q.0));
                let (sa, sb) = (STATE[p.3 as usize % 5], STATE[q.3 as usize % 5]);
                let key = if sa <= sb { format!("{sa} / {sb}") } else { format!("{sb} / {sa}") };
                *why.entry(key).or_insert(0) += 1;
            }
        }
        // people inside a vehicle's body (less 10 cm along, 5 cm across), as trafficcheck.rs
        for i in 0..sim.veh_hi() {
            let Some(v) = sim.veh_pose(i) else { continue };
            let Some((_, _, len, wid, vv, why_v, jam, pushed)) = sim.veh_road(i) else { continue };
            let (fe, fnn) = (v[2].sin(), -v[2].cos());
            for p in &ps {
                let (dx, dy) = (p.1 - v[0], p.2 - v[1]);
                if dx.abs() > 8.0 || dy.abs() > 8.0 { continue }
                let (along, lat) = (dx * fe + dy * fnn, dx * fnn - dy * fe);
                if along.abs() < len * 0.5 - 0.1 && lat.abs() < wid * 0.5 - 0.05 {
                    inside += 1;
                    inside_pairs.insert((i, p.0));
                    let key = format!("person {}, vehicle {} (held for {}{}{})", STATE[p.3 as usize % 5], if vv > 0.3 { "moving" } else { "standing" }, WHY[why_v as usize & 7],
                        if pushed { ", going regardless" } else { "" }, if jam > 9.0 { ", jammed" } else { "" });
                    *inside_why.entry(key).or_insert(0) += 1;
                }
            }
        }
    }
    step_ms.sort_by(|a, b| a.total_cmp(b));
    println!("{} samples, {:.0} people a sample; step median {:.3} ms, p99 {:.3}", samples, people_n as f64 / samples.max(1) as f64,
        step_ms[step_ms.len() / 2], step_ms[step_ms.len() * 99 / 100]);
    println!("people inside each other (middles under 0.45 m apart, not both standing): {close} ({} pairs)", pairs.len());
    let mut w: Vec<(String, u32)> = why.into_iter().collect();
    w.sort_by(|a, b| b.1.cmp(&a.1));
    for (k, n) in w.iter().take(8) { println!("  {k}: {n}") }
    println!("people inside a vehicle: {inside} ({} pairs)", inside_pairs.len());
    let mut w: Vec<(String, u32)> = inside_why.into_iter().collect();
    w.sort_by(|a, b| b.1.cmp(&a.1));
    for (k, n) in w.iter().take(10) { println!("  {k}: {n}") }
}
