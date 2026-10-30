//! Routes on the real roads, natively: traffic.bin (unpacked) fed in 64 kB pieces as the worker feeds it, then routes
//! between places spread over the city, driving and on foot, at estimate weights 1 (the shortest), 1.2 and 1.5: how
//! long a route takes, the nodes it settles, and how much longer the weighted ones are.
//!   gunzip -c public/data/v1/traffic.bin > /tmp/traffic.raw
//!   cargo run --release --example routecheck -- /tmp/traffic.raw [routes]
use accra_map::route::Roads;
use std::time::Instant;

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let d = std::fs::read(&args[1]).expect("traffic.bin, unpacked");
    let n: usize = args.get(2).and_then(|s| s.parse().ok()).unwrap_or(200);
    let t0 = Instant::now();
    let mut r = Roads::new();
    let mut done = 0;
    for c in d.chunks(65536) {
        done = r.feed(c);
        if done != 0 {
            break;
        }
    }
    assert_eq!(done, 1, "not read");
    println!("{} nodes, {} edges, read in {:.0} ms, {:.1} MB held", r.nodes(), r.edges(), t0.elapsed().as_secs_f64() * 1000.0, r.held_bytes() / 1048576.0);
    // one route, its points: routecheck <file> x0 y0 x1 y1 mode
    if args.len() >= 7 {
        let v: Vec<f32> = args[2..7].iter().map(|s| s.parse().unwrap()).collect();
        let p = r.route(v[0], v[1], v[2], v[3], v[4] as u8, 3000.0, 1.0);
        let o = unsafe { std::slice::from_raw_parts(r.pts_ptr(), p as usize * 2) };
        println!("{} points, {:.0} m, {} junctions", p, r.length(), r.visited());
        for k in 0..p as usize {
            println!("  {:.1} {:.1}", o[k * 2], o[k * 2 + 1]);
        }
        return;
    }
    // places: a fixed scatter over the city's middle and out to the east (local m)
    let mut s: u32 = 12345;
    let mut rnd = || {
        s = s.wrapping_mul(1664525).wrapping_add(1013904223);
        (s >> 8) as f32 / 16777216.0
    };
    let pairs: Vec<(f32, f32, f32, f32)> = (0..n).map(|_| (-6000.0 + rnd() * 22000.0, -12000.0 + rnd() * 16000.0, -6000.0 + rnd() * 22000.0, -12000.0 + rnd() * 16000.0)).collect();
    // a check: no route shorter than the straight line, none far longer; where the ones not found start and end
    let (mut short, mut ratio_max, mut sea) = (0, 0.0f32, 0);
    for &(a, b, c, e) in &pairs {
        let p = r.route(a, b, c, e, 1, 3000.0, 1.0);
        let straight = (c - a).hypot(e - b);
        if p > 0 {
            let o = unsafe { std::slice::from_raw_parts(r.pts_ptr(), p as usize * 2) };
            let (sx, sy, ex, ey) = (o[0], o[1], o[o.len() - 2], o[o.len() - 1]);
            let ends = (sx - a).hypot(sy - b) + (ex - c).hypot(ey - e);
            if r.length() + ends < straight * 0.999 {
                short += 1;
            }
            ratio_max = ratio_max.max(r.length() / straight.max(1.0));
        } else if r.route(a, b, a + 1.0, b + 1.0, 1, 3000.0, 1.0) == 0 || r.route(c, e, c + 1.0, e + 1.0, 1, 3000.0, 1.0) == 0 {
            sea += 1;
        }
    }
    println!("check: {} shorter than the straight line, longest {:.2} times it; of those not found, {} have an end with no road within 3 km", short, ratio_max, sea);
    for drive in [true, false] {
        let mut base: Vec<f32> = Vec::new();
        for w in [1.0f32, 1.2, 1.5] {
            let (mut ms, mut worst, mut vis, mut ok, mut longer, mut longer_max, mut km) = (0.0, 0.0f64, 0u64, 0, 0.0, 0.0f32, 0.0);
            for (k, &(a, b, c, e)) in pairs.iter().enumerate() {
                let t = Instant::now();
                let p = r.route(a, b, c, e, if drive { 1 } else { 0 }, 3000.0, w);
                let dt = t.elapsed().as_secs_f64() * 1000.0;
                ms += dt;
                worst = worst.max(dt);
                vis += r.visited() as u64;
                if w == 1.0 {
                    base.push(if p > 0 { r.length() } else { 0.0 });
                }
                if p > 0 {
                    ok += 1;
                    km += r.length() / 1000.0;
                    if base[k] > 0.0 {
                        let x = r.length() / base[k] - 1.0;
                        longer += x;
                        longer_max = longer_max.max(x);
                    }
                }
            }
            println!("{} w {:.1}: {}/{} found, {:.2} ms a route (worst {:.1}), {:.0} nodes settled, {:.1} km on average, {:.2}% longer (worst {:.1}%)",
                if drive { "driving" } else { "on foot" }, w, ok, n, ms / n as f64, worst, vis as f64 / n as f64, km / ok.max(1) as f32,
                100.0 * longer / ok.max(1) as f32, 100.0 * longer_max);
        }
    }
}
