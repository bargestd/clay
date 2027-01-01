//! A project's own street (src/own.rs): roads drawn over a graph of one far-off track fill by the number asked, only with the kinds asked,
//! and keep moving; the traffic goes round or waits behind a car placed in its way and never through it; placed cars stand where they were put.
//!   gunzip -c public/cars/own/traffic.bin > /tmp/own.raw && cargo run --release --example owncheck -- /tmp/own.raw
use accra_sim::Sim;

const NAN: f32 = f32::NAN;
fn add(out: &mut Vec<f32>, pts: &[[f32; 2]]) {
    // (a lane each way, a side street, 3 m from its middle to its edge, no pavements)
    out.extend([3.0, 1.0, 1.0, 10.0, 3.0, 0.0, 0.0, 1.0, 1.0, NAN, NAN, NAN, NAN, 0.0, 0.0, pts.len() as f32]);
    for p in pts { out.extend(p) }
}
fn run(s: &mut Sim, secs: f32, mut each: impl FnMut(&Sim)) {
    for k in 0..(secs / 0.05) as usize {
        s.step(0.05, k as f32 * 0.05, 0.0, -90.0, 45.0, 0.0, 0.0, 0.0, 0.8, -0.6, 0.5, 45.0, 0.0);
        let n = s.profile_begin(4000);
        if n > 0 {
            for v in unsafe { std::slice::from_raw_parts_mut(s.qz_ptr(), n) } { if v.is_nan() { *v = 0.0 } }
            s.profile_commit();
        }
        each(s);
    }
}
fn main() {
    let data = std::fs::read(std::env::args().nth(1).expect("the graph")).unwrap();
    let cfg = [120.0, 450.0, 0.0, 0.0, 0.0, 2.0, 256.0, 48.0, 1.0, 0.0, 2500.0, 400.0, 72.0];
    let sizes = [4.5, 1.7, 0.31, 3.9, 1.64, 0.29, 4.6, 1.84, 0.365, 5.3, 1.8, 0.37, 5.0, 1.72, 0.33, 7.6, 2.4, 0.47, 12.8, 2.6, 0.5, 2.0, 0.8, 0.3];
    let models: Vec<f32> = (0..8).flat_map(|m| [sizes[m * 3], sizes[m * 3 + 1], sizes[m * 3 + 2], m as f32, 1.0]).collect();
    let mut s = Sim::new(&data, &cfg, &models, &[0.0; 120], &[0.0; 6], 7);
    assert!(s.ok(), "not a lane graph");
    let mut e = Vec::new();
    // a round of 100 by 60 m, a street off it that ends, and one that crosses the round
    let ring: Vec<[f32; 2]> = (0..=32).map(|k| { let a = k as f32 / 32.0 * std::f32::consts::TAU; [50.0 * a.cos(), 30.0 * a.sin()] }).collect();
    add(&mut e, &ring);
    add(&mut e, &[[50.0, 0.0], [150.0, 0.0]]);
    add(&mut e, &[[0.0, -60.0], [0.0, 60.0]]);
    let arg = |k: usize, or: f32| std::env::args().nth(k).and_then(|v| v.parse().ok()).unwrap_or(or);
    s.own_traffic(arg(2, 12.0), &[1.0, 1.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0]);
    let found = s.paths_edit(&e);
    println!("sections found: {found:?}");
    // (the round in three where the street crosses it, that street in three, the street off its side)
    assert!(found.len() == 7 && found.iter().all(|&e| e >= 0.0), "a road was not laid");
    let (x, y) = (90.0, arg(3, -1.5));
    s.own_cars(&[x, y, 0.0, std::f32::consts::FRAC_PI_2, 2.0, 0xC02020 as f32, 1.0, -20.0, 80.0, 0.0, 0.0, 7.0, 0x204080 as f32, 0.0]);
    run(&mut s, 10.0, |_| {});
    println!("after 10 s: {} vehicles, {} placed; {}", s.vehicles(), s.parked_n(), s.report());
    assert_eq!(s.parked_n(), 2);
    assert!(s.vehicles() >= 5, "the roads stay empty");
    let (mut least, mut kinds, mut way, mut looks) = (f32::MAX, [0u32; 8], 0.0f32, 0u32);
    let mut worst = Vec::new();
    run(&mut s, 300.0, |s| {
        for v in s.vehicle_boxes() {
            kinds[v[6] as usize] += 1;
            way += v[7];
            looks += 1;
            // (how near its middle line comes to the placed car's box, a coarse look: corners against the box)
            let (dx, dy) = (v[0] - x, v[1] - y);
            for (a, b) in [(1.0, 1.0), (1.0, -1.0), (-1.0, 1.0), (-1.0, -1.0), (0.0, 1.0), (0.0, -1.0)] {
                let (cx, cy) = (dx + v[2] * a * v[4] * 0.5 + v[3] * b * v[5] * 0.5, dy + v[3] * a * v[4] * 0.5 - v[2] * b * v[5] * 0.5);
                let near = (cx.abs() - 2.3).max(cy.abs() - 0.92);
                if near < least { least = near; worst = v.to_vec(); }
            }
        }
    });
    println!("after 5 min: {} vehicles; nearest to the placed car {least:.2} m; kinds seen {kinds:?}; {}", s.vehicles(), s.report());
    println!("the nearest: {worst:.2?}");
    assert!(least > -0.05, "a car went through the placed one");
    assert!(kinds[2] + kinds[4] + kinds[5] + kinds[6] + kinds[7] == 0, "a kind that was not asked for");
    assert!(s.vehicles() >= 5);
    // (the few roads of a project are all in view, so nothing is taken away to clear a jam: it has to clear itself)
    let mean = way / looks as f32;
    println!("mean over the 5 min: {mean:.1} m/s");
    assert!(mean > 1.5, "the traffic stands");
}
