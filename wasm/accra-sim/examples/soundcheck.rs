//! The engines heard (sound.rs), natively over the real lane graph: the camera at street level at a busy place, the
//! simulation stepped as the worker steps it, and after each step the sound pass, timed; then what it chose: how many
//! engines, of which kinds, how far, how often a slot changed hands (a voice cut off), and records out of range.
//!   gunzip -c public/data/v1/traffic.bin > /tmp/traffic.raw
//!   cargo run --release --example soundcheck -- /tmp/traffic.raw [x y] [voices] [reach]
//! Setup as simcheck.rs has it (flat ground, the eight roles' own models).
use accra_sim::Sim;
use std::time::Instant;

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let data = std::fs::read(&args[1]).expect("traffic.raw");
    let cx: f32 = args.get(2).and_then(|v| v.parse().ok()).unwrap_or(1452.0);
    let cy: f32 = args.get(3).and_then(|v| v.parse().ok()).unwrap_or(-6845.0);
    let voices: usize = args.get(4).and_then(|v| v.parse().ok()).unwrap_or(12);
    let reach: f32 = args.get(5).and_then(|v| v.parse().ok()).unwrap_or(150.0);
    let cfg = [700.0, 900.0, 600.0, 300.0, 300.0, 3.0, 256.0, 48.0, 8.0, 24.0, 2500.0, 400.0, 350.0];
    let sizes = [4.45, 1.7, 0.31, 3.8, 1.64, 0.29, 4.6, 1.84, 0.365, 5.3, 1.8, 0.37, 5.0, 1.72, 0.33, 7.6, 2.4, 0.47, 12.8, 2.6, 0.5, 2.0, 0.8, 0.3];
    let models: Vec<f32> = (0..8).flat_map(|m| [sizes[m * 3], sizes[m * 3 + 1], sizes[m * 3 + 2], m as f32, 1.0]).collect();
    let mut clips = [0.0f32; 60];
    for k in 0..20 {
        clips[k * 3] = k as f32 * 40.0;
        clips[k * 3 + 1] = 32.0;
        clips[k * 3 + 2] = if k < 8 { 1.15 } else if k == 18 { 2.13 } else if k == 19 { 1.15 } else { 0.0 };
    }
    let variants = [0.0, 0.0, 32.0, 0.0, 1.0, 0.0, 1.0, 1.0, 33.0, 2.0, 1.0, 0.0, 0.0, 0.0, 48.0, 0.0, 1.0, 0.0, 1.0, 1.0, 32.0, 0.0, 1.0, 0.0,
        1.0, 1.0, 38.0, 2.0, 1.0, 0.0, 0.0, 0.0, 96.0, 1.0, 1.0, 0.0, 1.0, 1.0, 34.0, 2.0, 1.0, 0.0, 0.0, 3.0, 8.0, 1.0, 1.0, 0.0];
    let mut sim = Sim::new(&data, &cfg, &models, &clips, &variants, 12345);
    assert!(sim.ok(), "not a lane graph");
    unsafe {
        for (n, p) in [(sim.n_parking(), sim.kz_ptr()), (sim.n_wander(), sim.wz_ptr()), (sim.n_spots(), sim.sz_ptr()), (sim.n_bird_spots(), sim.bz_ptr())] {
            std::slice::from_raw_parts_mut(p, n).fill(0.0);
        }
    }
    sim.sound_set(voices, reach);
    let (mut total, mut worst, mut passes) = (0.0f64, 0.0f64, 0u64);
    let (mut heard, mut changes, mut out_of_reach, mut bad_pan) = (0u64, 0u64, 0u64, 0u64);
    let mut kinds = [0u64; 8];
    let mut last_id = [0.0f32; 12];
    let mut near = f32::MAX;
    let secs = 90.0;
    for k in 0..(secs / 0.05) as usize {
        let t = k as f32 * 0.05;
        // standing at the kerb 2 m up, turning slowly
        let a = t * 0.05;
        sim.step(0.05, t, cx, cy, 2.0, 0.0, 0.0, a.sin(), a.cos(), -0.05, 0.55, 2.0, 0.0);
        let n = sim.profile_begin(4000);
        if n > 0 {
            unsafe { std::slice::from_raw_parts_mut(sim.qz_ptr(), n).fill(0.0) };
            sim.profile_commit();
        }
        let s = Instant::now();
        sim.sound();
        let dt = s.elapsed().as_secs_f64() * 1e6;
        if t < 10.0 {
            continue;
        }
        total += dt;
        worst = worst.max(dt);
        passes += 1;
        let rec = unsafe { std::slice::from_raw_parts(sim.sound_ptr(), sim.sound_len()) };
        for slot in 0..12 {
            let r = &rec[slot * 12..slot * 12 + 12];
            if r[0] != last_id[slot] && last_id[slot] != 0.0 && r[0] != 0.0 {
                changes += 1;
            }
            last_id[slot] = r[0];
            if r[0] == 0.0 {
                continue;
            }
            heard += 1;
            kinds[r[1] as usize] += 1;
            near = near.min(r[7]);
            if r[7] > reach + 1.0 {
                out_of_reach += 1;
            }
            if r[8].abs() > 1.001 || r[8].is_nan() {
                bad_pan += 1;
            }
        }
    }
    let names = ["sedan", "hatch", "suv", "pickup", "trotro", "truck", "bus", "okada"];
    println!("{} vehicles live at the end; {voices} voices within {reach} m of ({cx}, {cy})", sim.vehicles());
    println!("sound pass: mean {:.1} µs, worst {:.1} µs over {passes} passes", total / passes as f64, worst);
    println!("engines heard: {:.1} a pass on average, nearest {near:.1} m; slots changing hands {:.2} a second; out of reach {out_of_reach}, bad pans {bad_pan}",
        heard as f64 / passes as f64, changes as f64 / (passes as f64 * 0.05));
    println!("kinds: {}", names.iter().zip(kinds.iter()).map(|(n, k)| format!("{n} {:.0}%", *k as f64 * 100.0 / heard.max(1) as f64)).collect::<Vec<_>>().join(", "));
}
