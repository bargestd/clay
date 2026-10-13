//! A run of the simulation over the real lane graph, natively: counts, speeds, queues, horns, time a step.
//!   gunzip -c public/data/v1/traffic.bin > /tmp/traffic.raw
//!   cargo run --release --example simcheck -- /tmp/traffic.raw [x y] [seconds]
//! Heights are zero here (the host writes the terrain's); nothing in the rules depends on them.
use accra_sim::Sim;
use std::time::Instant;

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let data = std::fs::read(&args[1]).expect("traffic.raw");
    let cx: f32 = args.get(2).and_then(|v| v.parse().ok()).unwrap_or(2080.0);
    let cy: f32 = args.get(3).and_then(|v| v.parse().ok()).unwrap_or(-5850.0);
    let secs: f32 = args.get(4).and_then(|v| v.parse().ok()).unwrap_or(120.0);
    let cfg = [700.0, 900.0, 600.0, 300.0, 300.0, 3.0, 256.0, 48.0, 8.0, 24.0, 2500.0, 400.0, 350.0];
    let models = [4.85, 1.84, 4.26, 1.79, 4.9, 1.95, 5.9, 2.03, 5.2, 1.9, 7.3, 2.3, 12.2, 2.55, 2.0, 0.8];
    let mut clips = [0.0f32; 60];
    for k in 0..20 {
        clips[k * 3] = k as f32 * 40.0;
        clips[k * 3 + 1] = 32.0;
        clips[k * 3 + 2] = if k < 8 { 1.15 } else if k == 18 { 2.13 } else if k == 19 { 1.15 } else { 0.0 };
    }
    // the eight people as public/data/v1/npc/people.json has them: woman, walk clip, what they wear (ped.rs VK_*), closed shoe
    let variants = [0.0, 0.0, 32.0, 0.0, 1.0, 1.0, 33.0, 2.0, 0.0, 0.0, 48.0, 0.0, 1.0, 1.0, 32.0, 0.0, 1.0, 1.0, 38.0, 2.0, 0.0, 0.0, 96.0, 1.0, 1.0, 1.0, 34.0, 2.0,
        0.0, 3.0, 8.0, 1.0];
    let t0 = Instant::now();
    let mut sim = Sim::new(&data, &cfg, &models, &clips, &variants, 12345);
    assert!(sim.ok(), "not a lane graph");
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
    let mut total = 0.0f64;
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
        worst = worst.max(ms);
        if k % 200 == 199 {
            let out = unsafe { std::slice::from_raw_parts(sim.out_ptr(), sim.out_len()) };
            let drawn: f32 = (0..45).map(|b| out[16 + b * 2 + 1]).sum();
            println!("t {:5.0} s  vehicles {:4}  people {:4}  birds {:3}  drawn {:5}  horns {:3}  {}", t, sim.vehicles(), sim.people(), sim.birds(), drawn, sim.honks(), sim.report());
        }
    }
    println!("step: mean {:.3} ms, worst {:.3} ms over {} steps", total / steps as f64, worst, steps);
}
