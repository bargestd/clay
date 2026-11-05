//! People stepping up and down kerbs (Kobina, 1 Nov 2026: "NPC also jump to curbs"): a run of the real lane graph (as
//! crowdcheck.rs), every step after the first 20 s, each person's height change a step while crossing or walking, as a
//! vertical speed: the fastest, and how many steps went faster than HOP (a hop: crossing, the kerb's 16 cm came in a
//! fifth of a second past the kerb line; ped.rs kerb_up now walks it over a stride).
//!   gunzip -c public/data/v1/traffic.bin > /tmp/traffic.raw
//!   cargo run --release --example kerbrise -- /tmp/traffic.raw [x y] [seconds]
use accra_sim::Sim;

const HOP: f32 = 0.8;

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
    let dt = 0.05f32;
    let mut last = vec![f32::NAN; 1 << 16];
    let mut was = vec![255u8; 1 << 16];
    let (mut fastest, mut hops, mut steps) = ([0.0f32; 5], [0u32; 5], [0u64; 5]);
    for k in 0..(secs / dt) as usize {
        let t = k as f32 * dt;
        sim.step(dt, t, cx, cy, 80.0, 0.0, 0.0, 0.6, 0.6, -0.53, 0.55, 60.0, 0.0);
        let n = sim.profile_begin(4000);
        if n > 0 {
            for v in unsafe { std::slice::from_raw_parts_mut(sim.qz_ptr(), n) } { if v.is_nan() { *v = 0.0 } }
            sim.profile_commit();
        }
        for i in 0..sim.ped_hi().min(last.len()) {
            let Some((_, _, s)) = sim.ped_state(i) else { last[i] = f32::NAN; continue };
            let z = sim.ped_z(i);
            let s = s as usize % 5;
            // (the same state as the step before: a change of state may place them anew)
            if t > 20.0 && !last[i].is_nan() && was[i] as usize == s && (s == 0 || s == 2) {
                let v = (z - last[i]).abs() / dt;
                fastest[s] = fastest[s].max(v);
                hops[s] += (v > HOP) as u32;
                steps[s] += 1;
            }
            last[i] = z;
            was[i] = s as u8;
        }
    }
    for s in [0usize, 2] {
        println!("{:>8}: {} person-steps, the fastest rise or drop {:.2} m/s, {} steps faster than {HOP} m/s", STATE[s], steps[s], fastest[s], hops[s]);
    }
}
