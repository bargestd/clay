//! the simulation's step time with the camera at a place and height, standing still (scratch: the commit's crate and
//! now). STRIDE=3 for the commit's model layout, 5 for now's
use accra_sim::Sim;
fn main() {
    let args: Vec<String> = std::env::args().collect();
    let data = std::fs::read(&args[1]).expect("traffic.raw");
    let (cx, cy, h): (f32, f32, f32) = (args[2].parse().unwrap(), args[3].parse().unwrap(), args[4].parse().unwrap());
    let secs: f32 = args.get(5).and_then(|v| v.parse().ok()).unwrap_or(90.0);
    let cfg = [700.0, 900.0, 600.0, 300.0, 300.0, 3.0, 256.0, 48.0, 8.0, 24.0, 2500.0, 400.0, 350.0];
    let sizes = [4.45f32, 1.7, 0.31, 3.8, 1.64, 0.29, 4.6, 1.84, 0.365, 5.3, 1.8, 0.37, 5.0, 1.72, 0.33, 7.6, 2.4, 0.47, 12.8, 2.6, 0.5, 2.0, 0.8, 0.3];
    let models: Vec<f32> = if std::env::var("STRIDE").ok().as_deref() == Some("3") { sizes.to_vec() } else { (0..8).flat_map(|m| [sizes[m * 3], sizes[m * 3 + 1], sizes[m * 3 + 2], m as f32, 1.0]).collect() };
    let mut clips = [0.0f32; 60];
    let table: [(f32, f32); 20] = [(30.0, 1.3), (30.0, 1.2), (30.0, 1.15), (26.0, 1.4733), (38.0, 1.14), (38.0, 0.8233), (34.0, 1.1333), (20.0, 3.2), (120.0, 0.0),
        (210.0, 0.0), (150.0, 0.0), (150.0, 0.0), (150.0, 0.0), (120.0, 0.0), (120.0, 0.0), (150.0, 0.0), (60.0, 0.0), (27.0, 0.0), (22.0, 2.1267), (30.0, 1.15)];
    let mut row = 0.0;
    for (k, &(len, stride)) in table.iter().enumerate() { clips[k * 3] = row; clips[k * 3 + 1] = len; clips[k * 3 + 2] = stride; row += len; }
    let variants = [0.0, 0.0, 32.0, 0.0, 1.0, 0.0, 1.0, 1.0, 33.0, 2.0, 1.0, 0.0, 0.0, 0.0, 48.0, 0.0, 1.0, 0.0, 1.0, 1.0, 32.0, 0.0, 1.0, 0.0,
        1.0, 1.0, 38.0, 2.0, 1.0, 0.0, 0.0, 0.0, 96.0, 1.0, 1.0, 0.0, 1.0, 1.0, 34.0, 2.0, 1.0, 0.0, 0.0, 3.0, 8.0, 1.0, 1.0, 0.0];
    let mut sim = Sim::new(&data, &cfg, &models, &clips, &variants, 12345);
    unsafe {
        std::slice::from_raw_parts_mut(sim.kz_ptr(), sim.n_parking()).fill(0.0);
        std::slice::from_raw_parts_mut(sim.wz_ptr(), sim.n_wander()).fill(0.0);
        std::slice::from_raw_parts_mut(sim.sz_ptr(), sim.n_spots()).fill(0.0);
        std::slice::from_raw_parts_mut(sim.bz_ptr(), sim.n_bird_spots()).fill(0.0);
    }
    let mut ms = Vec::new();
    for k in 0..(secs / 0.05) as usize {
        let t = k as f32 * 0.05;
        let s0 = std::time::Instant::now();
        // looking north-east and a little down
        sim.step(0.05, t, cx, cy, h, 0.0, 0.0, 0.6, 0.78, -0.1, 0.55, 60.0, 0.0);
        let n = sim.profile_begin(4000);
        if n > 0 { for v in unsafe { std::slice::from_raw_parts_mut(sim.qz_ptr(), n) } { if v.is_nan() { *v = 0.0 } } sim.profile_commit(); }
        if t > 20.0 { ms.push(s0.elapsed().as_secs_f64() * 1e3) }
    }
    ms.sort_by(|a, b| a.partial_cmp(b).unwrap());
    println!("{:.3} {:.3} vehicles {} people {}", ms[ms.len() / 2], ms[ms.len() * 99 / 100], sim.vehicles(), sim.people());
}
