//! A signal set while the game runs (src/placed.rs; a traffic light placed in the editor): do vehicles stop for it?
//! Two runs of the real lane graph from one seed, the camera over a junction the city does not signal: one as the city
//! is, one with the junction signalled (its approaches red for the first 60 s, then green). Prints what the probe
//! found and, every 10 s, the vehicles on the approaches and those standing for a signal.
//!   gunzip -c public/data/v1/traffic.bin > /tmp/traffic.raw
//!   cargo run --release --example sigcheck -- /tmp/traffic.raw x y [seconds]
use accra_sim::Sim;

fn sim(data: &[u8]) -> Sim {
    let cfg = [700.0, 900.0, 600.0, 300.0, 300.0, 3.0, 256.0, 48.0, 8.0, 24.0, 2500.0, 400.0, 350.0];
    let sizes = [4.45, 1.7, 0.31, 3.8, 1.64, 0.29, 4.6, 1.84, 0.365, 5.3, 1.8, 0.37, 5.0, 1.72, 0.33, 7.6, 2.4, 0.47, 12.8, 2.6, 0.5, 2.0, 0.8, 0.3];
    let models: Vec<f32> = (0..8).flat_map(|m| [sizes[m * 3], sizes[m * 3 + 1], sizes[m * 3 + 2], m as f32, 1.0]).collect();
    let mut clips = [0.0f32; 60];
    for k in 0..20 {
        clips[k * 3] = k as f32 * 40.0;
        clips[k * 3 + 1] = 32.0;
        clips[k * 3 + 2] = if k < 8 { 1.15 } else { 0.0 };
    }
    let variants = [0.0f32; 48];
    let s = Sim::new(data, &cfg, &models, &clips, &variants, 12345);
    assert!(s.ok(), "not a lane graph");
    s
}

fn run(s: &mut Sim, x: f32, y: f32, secs: f32, des: &[u32], label: &str) {
    for k in 0..(secs / 0.05) as usize {
        let t = k as f32 * 0.05;
        s.step(0.05, t, x, y, 60.0, 0.0, 0.0, 0.0, 0.3, -0.95, 0.5, 60.0, 0.0);
        let n = s.profile_begin(4000);
        if n > 0 {
            for v in unsafe { std::slice::from_raw_parts_mut(s.qz_ptr(), n) } {
                if v.is_nan() { *v = 0.0 }
            }
            s.profile_commit();
        }
        if k % 200 == 199 {
            let (on, held) = s.signal_held(des);
            println!("  {label} t {:4.0} s: {on:3} vehicles on its approaches, {held:3} standing for a signal", t + 0.05);
        }
    }
}

fn main() {
    let a: Vec<String> = std::env::args().collect();
    let data = std::fs::read(&a[1]).expect("traffic.raw");
    let (x, y): (f32, f32) = (a[2].parse().unwrap(), a[3].parse().unwrap());
    let secs: f32 = a.get(4).and_then(|v| v.parse().ok()).unwrap_or(120.0);
    let mut s = sim(&data);
    let out = s.signal_probe(x, y, 40.0);
    if out.len() < 3 { println!("no road near"); return; }
    println!("{} at ({:.1}, {:.1})", if out[0] == 0.0 { "junction" } else { "crossing" }, out[1], out[2]);
    let n = (out.len() - 3) / 7;
    let mut des = Vec::new();
    let mut stops = Vec::new();
    for k in 0..n {
        let o = 3 + k * 7;
        let de = out[o] as u32;
        println!("  approach de {de}: stop line {:.1} m along, at ({:.1}, {:.1}) heading {:.0}, {:.1} m, {} lanes, city signal {}",
            out[o + 1], out[o + 2], out[o + 3], out[o + 4], out[o + 5], out[o + 6], if s.edge_signal(de) == 0xFFFF { "none".into() } else { s.edge_signal(de).to_string() });
        des.push(de);
        stops.push(out[o + 1]);
    }
    // red for the first 60 s of the clock (the green begins at 60 of a 200 s cycle and lasts 100)
    let timing: Vec<f32> = des.iter().flat_map(|_| [200.0, 60.0, 100.0]).collect();
    println!("as the city is:");
    run(&mut s, x, y, secs, &des, "city ");
    let mut s = sim(&data);
    s.signal_set(&des, &stops, &timing);
    println!("signalled (red to 60 s, then green):");
    run(&mut s, x, y, secs, &des, "signal");
}
