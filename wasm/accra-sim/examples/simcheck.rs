//! A run of the simulation over the real lane graph, natively: counts, speeds, queues, horns, time a step.
//!   gunzip -c public/data/v1/traffic.bin > /tmp/traffic.raw
//!   cargo run --release --example simcheck -- /tmp/traffic.raw [x y] [seconds]
//! Heights are zero here (the host writes the terrain's); nothing in the rules depends on them.
use accra_clips::{rows, Store};
use accra_sim::Sim;
use std::time::Instant;

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let data = std::fs::read(&args[1]).expect("traffic.raw");
    let cx: f32 = args.get(2).and_then(|v| v.parse().ok()).unwrap_or(2080.0);
    let cy: f32 = args.get(3).and_then(|v| v.parse().ok()).unwrap_or(-5850.0);
    let secs: f32 = args.get(4).and_then(|v| v.parse().ok()).unwrap_or(120.0);
    let cfg = [700.0, 900.0, 600.0, 300.0, 300.0, 3.0, 256.0, 48.0, 8.0, 24.0, 2500.0, 400.0, 350.0];
    // length, width, wheel radius, role, weight (lib.rs MODEL_STRIDE): the eight roles' own models
    let sizes = [4.45, 1.7, 0.31, 3.8, 1.64, 0.29, 4.6, 1.84, 0.365, 5.3, 1.8, 0.37, 5.0, 1.72, 0.33, 7.6, 2.4, 0.47, 12.8, 2.6, 0.5, 2.0, 0.8, 0.3];
    let models: Vec<f32> = (0..8).flat_map(|m| [sizes[m * 3], sizes[m * 3 + 1], sizes[m * 3 + 2], m as f32, 1.0]).collect();
    // the clips as the page has them: first row, frames, stride (m a cycle), rows
    let st = Store::read(&std::fs::read(concat!(env!("CARGO_MANIFEST_DIR"), "/../../public/data/v1/npc/clips.bin")).unwrap()).unwrap();
    let lay = rows::layout(&st, 7, false);
    let clips: Vec<f32> = lay.table.iter().flat_map(|k| [k[0], k[1], k[2]]).collect();
    let table: Vec<f32> = lay.table.iter().zip(&st.clips).flat_map(|(k, c)| [k[0], k[1], k[2], k[3], c.flags as f32, c.legs as f32]).collect();
    // the eight people as public/data/v1/npc/people.json has them: woman, walk clip, what they wear (ped.rs VK_*), closed
    // shoe, stride against the rig's, first clip row (the Sketchfab people after them are left out here)
    let variants = [0.0, 0.0, 32.0, 0.0, 1.0, 0.0, 1.0, 1.0, 33.0, 2.0, 1.0, 0.0, 0.0, 0.0, 48.0, 0.0, 1.0, 0.0, 1.0, 1.0, 32.0, 0.0, 1.0, 0.0,
        1.0, 1.0, 38.0, 2.0, 1.0, 0.0, 0.0, 0.0, 96.0, 1.0, 1.0, 0.0, 1.0, 1.0, 34.0, 2.0, 1.0, 0.0, 0.0, 3.0, 8.0, 1.0, 1.0, 0.0];
    let t0 = Instant::now();
    let mut sim = Sim::new(&data, &cfg, &models, &clips, &variants, 12345);
    assert!(sim.ok(), "not a lane graph");
    // (nobody sits here: no legs for them)
    sim.set_clips(&table, &[], (lay.rows + lay.legs) as f32);
    // flat ground
    unsafe {
        let n = sim.n_parking();
        std::slice::from_raw_parts_mut(sim.kz_ptr(), n).fill(0.0);
        let n = sim.n_wander();
        std::slice::from_raw_parts_mut(sim.wz_ptr(), n).fill(0.0);
        let n = sim.n_spots();
        std::slice::from_raw_parts_mut(sim.sz_ptr(), n).fill(0.0);
        let n = sim.n_bird_spots();
        std::slice::from_raw_parts_mut(sim.bz_ptr(), n).fill(0.0);
    }
    println!("graph ready in {:.0} ms: {} points", t0.elapsed().as_secs_f64() * 1e3, sim.n_points());
    let steps = (secs / 0.05) as usize;
    let mut worst = 0.0f64;
    let mut worst_at = 0.0f32;
    let mut total = 0.0f64;
    let (mut over, mut samples) = ([0u64; 3], 0u64);
    let (mut rel, mut pushed) = ([0u64; 7], 0u64);
    let trace = std::env::var("TRACE").is_ok();
    let mut seen: std::collections::HashSet<(u32, u32)> = std::collections::HashSet::new();
    let mut kinds: std::collections::BTreeMap<String, u32> = std::collections::BTreeMap::new();
    let mut shown = 0;
    for k in 0..steps {
        let t = k as f32 * 0.05;
        // the camera 60 m up, drifting east at 8 m/s, looking north-east and down
        let x = cx + t * 8.0;
        let s = Instant::now();
        sim.step(0.05, t, x, cy, 80.0, 8.0, 0.0, 0.6, 0.6, -0.53, 0.55, 60.0, 0.0);
        // the host's part: heights for the roads that have come into use
        let n = sim.profile_begin(4000);
        if n > 0 {
            for v in unsafe { std::slice::from_raw_parts_mut(sim.qz_ptr(), n) } {
                if v.is_nan() {
                    *v = 0.0;
                }
            }
            sim.profile_commit();
        }
        let ms = s.elapsed().as_secs_f64() * 1e3;
        total += ms;
        if ms > worst && t > 10.0 { worst_at = t }
        worst = worst.max(ms);
        if k % 200 == 199 {
            let out = unsafe { std::slice::from_raw_parts(sim.out_ptr(), sim.out_len()) };
            let drawn: f32 = (0..45).map(|b| out[16 + b * 2 + 1]).sum();
            println!("t {:5.0} s  vehicles {:4}  people {:4}  birds {:3}  drawn {:5}  horns {:3}  {}", t, sim.vehicles(), sim.people(), sim.birds(), drawn, sim.honks(), sim.report());
        }
        // every step: pairs that have just come to overlap, and how (who was moving, what it held for)
        if trace {
            let now: std::collections::HashSet<(u32, u32)> = sim.overlap_pairs().into_iter().collect();
            for &(a, b) in now.difference(&seen) {
                let (ba, bb) = (sim.brief(a as usize), sim.brief(b as usize));
                // which of the two drove into the other: the faster one
                let (m, o, bm, bo) = if ba.2 >= bb.2 { (a, b, ba, bb) } else { (b, a, bb, ba) };
                let rel = if bm.0 == bo.0 { "same road" } else if bm.1 == bo.0 { "into the one on the road beyond" } else if bo.1 == bm.0 { "into the one behind, on the road it left" }
                    else if bm.0 == bo.0 ^ 1 { "oncoming" } else if bm.1 == bo.1 { "bound for the same road" } else { "another road" };
                let key = format!("{} | mover held for {} at {:.0} m/s{}{} | other at {:.0} m/s", rel, bm.3, (bm.2 * 0.5).round() * 2.0, if bm.4 >= 9.0 { ", creeping" } else { "" }, if bm.5 < 1.0 || bo.5 < 1.0 { ", just spawned" } else { "" },
                    (bo.2 * 0.5).round() * 2.0);
                *kinds.entry(key).or_insert(0u32) += 1;
                if shown < 14 && t > 30.0 {
                    shown += 1;
                    println!("  new overlap at t {:.2}:\n    mover {}\n    other {}", t, sim.describe(m as usize, o as usize), sim.describe(o as usize, m as usize));
                }
            }
            seen = now;
        }
        // vehicles in each other, sampled twice a second
        if k % 10 == 9 {
            let r = sim.overlap_report(if k % 400 == 399 && k > 2000 { 4 } else { 0 });
            let nums: Vec<u32> = r.split(|c: char| !c.is_ascii_digit()).filter(|w| !w.is_empty()).filter_map(|w| w.parse().ok()).collect();
            for q in 0..3 { over[q] += nums[q] as u64 }
            for q in 0..7 { rel[q] += nums[10 + q] as u64 }
            pushed += nums[9] as u64;
            samples += 1;
            if k % 400 == 399 { println!("             {}", r) }
        }
    }
    println!("step: mean {:.3} ms, worst {:.3} ms over {} steps (the worst after the first ten seconds at {:.1} s)", total / steps as f64, worst, steps, worst_at);
    println!("squeezes: {} samples in use", sim.sq_used());
    println!("vehicles in each other, mean pairs a sample over {} samples: {:.2} moving, {:.2} standing, {:.2} with a parked car",
        samples, over[0] as f64 / samples as f64, over[1] as f64 / samples as f64, over[2] as f64 / samples as f64);
    println!("  by how the two stand to each other (same lane, another lane of the road, the road beyond, joining the same road, opposite ways, roads sharing a junction, unrelated): {:?}; pushing through after a wait: {}", rel, pushed);
    if trace {
        let mut k: Vec<_> = kinds.into_iter().collect();
        k.sort_by(|a, b| b.1.cmp(&a.1));
        println!("new overlaps by kind:");
        for (name, n) in k.iter().take(24) { println!("  {:4}  {}", n, name) }
    }
}
