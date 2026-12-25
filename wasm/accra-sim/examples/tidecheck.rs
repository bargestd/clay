//! Nobody on a beach stands deep in the sea (ped.rs WADE; 25 Dec 2026): a run of the real lane graph at Labadi with the sand as a slope of
//! 7 cm a metre up from the mean waterline, the sea brought from low water to high in four minutes, held, and let down again. Every 20 s: how many people
//! are out on the sand, how many stand more than 0.45 m under the still sea, and the deepest. `off`: without the sea told (as it was).
//!   gunzip -c public/data/v1/traffic.bin > /tmp/traffic.raw
//!   cargo run --release --example tidecheck -- /tmp/traffic.raw [off]
use accra_sim::Sim;

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let data = std::fs::read(&args[1]).expect("traffic.raw");
    let off = args.get(2).is_some_and(|v| v == "off");
    let (cx, cy) = (8998.0f32, -5308.0f32);
    // (m inland of the mean waterline there, and the sand's height)
    let up = |x: f32, y: f32| -0.259 * (x - cx) + 0.966 * (y - cy);
    let sand = |x: f32, y: f32| (0.07 * up(x, y)).clamp(-3.0, 4.0);
    let cfg = [700.0, 600.0, 600.0, 300.0, 0.0, 3.0, 256.0, 48.0, 8.0, 24.0, 2500.0, 400.0, 0.0];
    let models: Vec<f32> = (0..8).flat_map(|m| [4.45, 1.7, 0.31, m as f32, 1.0]).collect();
    let mut clips = [0.0f32; 120];
    for k in 0..20 {
        clips[k * 3] = k as f32 * 40.0;
        clips[k * 3 + 1] = 32.0;
        clips[k * 3 + 2] = if k < 8 { 1.15 } else if k == 18 { 2.13 } else if k == 19 { 1.15 } else { 0.0 };
    }
    let variants = [0.0, 0.0, 32.0, 0.0, 1.0, 0.0, 1.0, 1.0, 33.0, 2.0, 1.0, 0.0];
    let mut sim = Sim::new(&data, &cfg, &models, &clips, &variants, 12345);
    assert!(sim.ok(), "not a lane graph");
    let n = sim.n_wander();
    let pts: Vec<(f32, f32)> = unsafe { std::slice::from_raw_parts(sim.wx_ptr(), n).iter().copied().zip(std::slice::from_raw_parts(sim.wy_ptr(), n).iter().copied()).collect() };
    unsafe {
        std::slice::from_raw_parts_mut(sim.kz_ptr(), sim.n_parking()).fill(3.0);
        for (z, &(x, y)) in std::slice::from_raw_parts_mut(sim.wz_ptr(), n).iter_mut().zip(&pts) { *z = sand(x, y) }
        std::slice::from_raw_parts_mut(sim.sz_ptr(), sim.n_spots()).fill(3.0);
        std::slice::from_raw_parts_mut(sim.bz_ptr(), sim.n_bird_spots()).fill(3.0);
    }
    let dt = 0.05f32;
    let mut worst = 0.0f32;
    for k in 0..(660.0 / dt) as usize {
        let t = k as f32 * dt;
        let sea = if t < 240.0 { -0.5 + t / 240.0 } else if t < 420.0 { 0.5 } else { 0.5 - (t - 420.0) / 240.0 };
        if !off { sim.set_sea(sea) }
        sim.step(dt, t, cx, cy, 80.0, 0.0, 0.0, 0.6, 0.6, -0.53, 0.55, 60.0, 0.0);
        let q = sim.profile_begin(4000);
        if q > 0 {
            for v in unsafe { std::slice::from_raw_parts_mut(sim.qz_ptr(), q) } { if v.is_nan() { *v = 3.0 } }
            sim.profile_commit();
        }
        if k % 400 != 399 { continue }
        let (mut out, mut under, mut deepest) = (0, 0, 0.0f32);
        for (x, y, _) in (0..sim.ped_hi()).filter_map(|i| sim.ped_state(i)) {
            let d = sea - sand(x, y);
            if (x - cx).hypot(y - cy) < 250.0 && up(x, y) < 40.0 {
                out += 1;
                if d > 0.45 { under += 1 }
                deepest = deepest.max(d);
            }
        }
        worst = worst.max(deepest);
        println!("{:>4.0} s  sea {:+.2}  on the sand {:>3}  deeper than 0.45 m {:>3}  deepest {:.2} m", t, sea, out, under, deepest);
    }
    println!("deepest of all {:.2} m", worst);
    if !off && worst > 0.6 { std::process::exit(1) }
}
