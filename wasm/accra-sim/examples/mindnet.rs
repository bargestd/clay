//! The street mind's network slot, end to end (mind.rs): record the rules' decisions, and run with a trained network in
//! their place, counting how often it chose as the rules would have and what the traffic did.
//!   gunzip -c public/data/v1/traffic.bin > /tmp/traffic.raw
//!   cargo run --release --example mindnet -- /tmp/traffic.raw record /tmp/held.f32      (the rules' decisions, 5 places)
//!   cd pipeline && uv run python ../tools/npc/mind_train.py /tmp/held.f32 /tmp/held_net.f32
//!   cargo run --release --example mindnet -- /tmp/traffic.raw run /tmp/held_net.f32     (the network in their place)
use accra_sim::Sim;
use std::io::Write;

const N_IN: usize = 12;
const N_OUT: usize = 4;
const REC_CAP: usize = 8192;
const REC_W: usize = 2 + N_IN + N_OUT;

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
    unsafe {
        std::slice::from_raw_parts_mut(sim.kz_ptr(), sim.n_parking()).fill(0.0);
        std::slice::from_raw_parts_mut(sim.wz_ptr(), sim.n_wander()).fill(0.0);
        std::slice::from_raw_parts_mut(sim.sz_ptr(), sim.n_spots()).fill(0.0);
        std::slice::from_raw_parts_mut(sim.bz_ptr(), sim.n_bird_spots()).fill(0.0);
    }
    sim
}

fn step(sim: &mut Sim, t: f32, cx: f32, cy: f32) {
    sim.step(0.05, t, cx, cy, 40.0, 0.0, 0.0, 0.6, 0.6, -0.2, 0.55, 40.0, 0.0);
    let n = sim.profile_begin(4000);
    if n > 0 {
        for v in unsafe { std::slice::from_raw_parts_mut(sim.qz_ptr(), n) } {
            if v.is_nan() { *v = 0.0 }
        }
        sim.profile_commit();
    }
}

const PLACES: [(f32, f32); 5] = [(2080.0, -5850.0), (430.0, -4600.0), (1452.0, -6845.0), (4880.0, 1330.0), (5491.0, -2573.0)];

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let data = std::fs::read(&args[1]).expect("traffic.raw");
    let mode = args.get(2).map(|s| s.as_str()).unwrap_or("record");
    let path = args.get(3).expect("a file");
    if mode == "record" {
        let mut f = std::io::BufWriter::new(std::fs::File::create(path).unwrap());
        let mut total = 0u64;
        for (pi, &(cx, cy)) in PLACES.iter().enumerate() {
            for seed in [11u32, 22] {
                let mut sim = new_sim(&data, seed + pi as u32 * 100);
                sim.mind_record(true);
                let mut read = 0u32;
                for k in 0..(300.0 / 0.05) as usize {
                    step(&mut sim, k as f32 * 0.05, cx, cy);
                    // (the ring read out before it wraps: REC_CAP records, a few hundred decisions a second at most)
                    let n = sim.mind_rec_n();
                    if n.wrapping_sub(read) as usize >= REC_CAP / 2 || k + 1 == (300.0 / 0.05) as usize {
                        let ring = unsafe { std::slice::from_raw_parts(sim.mind_rec_ptr(), REC_CAP * REC_W) };
                        while read != n {
                            let at = (read as usize % REC_CAP) * REC_W;
                            for v in &ring[at..at + REC_W] {
                                f.write_all(&v.to_le_bytes()).unwrap();
                            }
                            read = read.wrapping_add(1);
                            total += 1;
                        }
                    }
                }
            }
        }
        println!("{total} decisions written to {path} ({REC_W} floats each: decision, slot, {N_IN} inputs, {N_OUT} outputs)");
    } else {
        let bytes = std::fs::read(path).expect("weights");
        let w: Vec<f32> = bytes.chunks_exact(4).map(|c| f32::from_le_bytes([c[0], c[1], c[2], c[3]])).collect();
        for (label, net) in [("rules", false), ("network", true)] {
            let (mut agree, mut made, mut stood60, mut samples) = (0u64, 0u64, 0u64, 0u64);
            let mut ms = Vec::new();
            for (pi, &(cx, cy)) in PLACES.iter().enumerate() {
                // (seeds the recording did not see)
                let mut sim = new_sim(&data, 9000 + pi as u32);
                if net {
                    assert!(sim.mind_net(0, &w, true), "{} weights: not a network this build reads", w.len());
                }
                let mut stood = vec![0.0f32; 4096];
                for k in 0..(300.0 / 0.05) as usize {
                    let s0 = std::time::Instant::now();
                    step(&mut sim, k as f32 * 0.05, cx, cy);
                    if k > 600 { ms.push(s0.elapsed().as_secs_f64() * 1e3) }
                    if k > 600 && k % 20 == 0 {
                        samples += 1;
                        for i in 0..sim.veh_hi().min(4096) {
                            match (sim.veh_pose(i), sim.veh_road(i)) {
                                (Some(q), Some(r)) => {
                                    if q[3] < 0.5 && r.5 != 2 { stood[i] += 1.0 } else { stood[i] = 0.0 }
                                    if stood[i] > 60.0 { stood60 += 1 }
                                }
                                _ => stood[i] = 0.0,
                            }
                        }
                    }
                }
                let a = sim.mind_agree(0);
                agree += a[0] as u64;
                made += a[1] as u64;
            }
            ms.sort_by(|a, b| a.total_cmp(b));
            println!("{label:8} standing (not at a light) over 60 s {:.1} a place; step median {:.3} ms p99 {:.3}{}", stood60 as f64 / samples as f64,
                ms[ms.len() / 2], ms[ms.len() * 99 / 100],
                if net { format!("; the network chose as the rules would have {agree} of {made} times ({:.1}%)", agree as f64 * 100.0 / made.max(1) as f64) } else { String::new() });
        }
    }
}
