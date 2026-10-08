//! Native validator: run the straight skeleton over every shipped footprint and report failures and speed.
//!   cargo run --release --example skelcheck -- <footprints.fp> [failures.txt]
//! The .fp file comes from tools/export_footprints.py.

use accra_gen::skeleton::{signed_area, Skeleton};
use std::io::Write;
use std::time::Instant;

struct Bld {
    key: u32,
    kind: u8,
    rings: Vec<Vec<[f64; 2]>>,
    height: f32,
}

fn read_fp(path: &str) -> Vec<Bld> {
    let b = std::fs::read(path).expect("read footprints");
    assert_eq!(&b[0..4], b"FPR1");
    let n = u32::from_le_bytes(b[4..8].try_into().unwrap()) as usize;
    let mut o = 8usize;
    let mut out = Vec::with_capacity(n);
    for _ in 0..n {
        let key = u32::from_le_bytes(b[o..o + 4].try_into().unwrap());
        let kind = b[o + 5];
        let nr = b[o + 7] as usize;
        let height = f32::from_le_bytes(b[o + 8..o + 12].try_into().unwrap());
        o += 16;
        let mut lens = Vec::new();
        for _ in 0..nr {
            lens.push(u16::from_le_bytes(b[o..o + 2].try_into().unwrap()) as usize);
            o += 2;
        }
        let mut rings = Vec::new();
        for l in lens {
            let mut r = Vec::with_capacity(l);
            for _ in 0..l {
                let x = f64::from_le_bytes(b[o..o + 8].try_into().unwrap());
                let y = f64::from_le_bytes(b[o + 8..o + 16].try_into().unwrap());
                r.push([x, y]);
                o += 16;
            }
            rings.push(r);
        }
        out.push(Bld { key, kind, rings, height });
    }
    out
}

/// Orient (outer CCW, holes CW) and move to the building's centre so numbers stay small.
fn prepare(b: &Bld) -> (Vec<Vec<[f64; 2]>>, f64) {
    let c = b.rings[0][0];
    let mut rings: Vec<Vec<[f64; 2]>> = b
        .rings
        .iter()
        .map(|r| r.iter().map(|p| [p[0] - c[0], p[1] - c[1]]).collect())
        .collect();
    for (i, r) in rings.iter_mut().enumerate() {
        let a = signed_area(r);
        if (i == 0 && a < 0.0) || (i > 0 && a > 0.0) {
            r.reverse();
        }
    }
    let area = rings.iter().enumerate().map(|(i, r)| if i == 0 { signed_area(r) } else { -signed_area(r).abs() }).sum::<f64>();
    (rings, area)
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let path = args.get(1).expect("footprints.fp");
    let fail_path = args.get(2);
    let blds = read_fp(path);
    println!("{} footprints", blds.len());
    let mut sk = Skeleton::new();
    let modes: [(&str, f64); 2] = [("hip (no cap)", f64::INFINITY), ("hip capped at 3 m offset", 3.0)];
    let mut fail_out = fail_path.map(|p| std::fs::File::create(p).unwrap());
    for (name, cap) in modes {
        let t0 = Instant::now();
        let mut fails = 0usize;
        let mut by_n = [0usize; 6]; // failures by vertex-count bucket: <=4, <=6, <=8, <=12, <=24, more
        let mut tot_n = [0usize; 6];
        let mut events = 0u64;
        let mut samples = Vec::new();
        for b in &blds {
            let (rings, area) = prepare(b);
            if area <= 0.0 {
                continue;
            }
            let n: usize = rings[0].len();
            let bucket = if n <= 4 { 0 } else if n <= 6 { 1 } else if n <= 8 { 2 } else if n <= 12 { 3 } else if n <= 24 { 4 } else { 5 };
            tot_n[bucket] += 1;
            let weights = vec![1.0; rings.iter().map(|r| r.len()).sum()];
            let ok = sk.compute(&rings, &weights, cap) && sk.validate(area).is_ok();
            events += sk.events as u64;
            if !ok {
                fails += 1;
                by_n[bucket] += 1;
                if samples.len() < 12 {
                    samples.push((b.key, b.kind, n, rings[0].len(), area));
                }
                if let Some(f) = fail_out.as_mut() {
                    let _ = writeln!(f, "{} {} {} {}", name.replace(' ', "_"), b.key, b.kind, rings.len());
                    for r in &rings {
                        let s: Vec<String> = r.iter().map(|p| format!("{:.3},{:.3}", p[0], p[1])).collect();
                        let _ = writeln!(f, "  {}", s.join(" "));
                    }
                }
            }
        }
        let dt = t0.elapsed().as_secs_f64();
        println!(
            "{}: {} failures of {} ({:.3}%), {:.2} us/building, {:.1} events/building",
            name,
            fails,
            blds.len(),
            100.0 * fails as f64 / blds.len() as f64,
            dt * 1e6 / blds.len() as f64,
            events as f64 / blds.len() as f64
        );
        println!("   by outer vertex count (<=4, <=6, <=8, <=12, <=24, more): failed {:?} of {:?}", by_n, tot_n);
        for s in samples.iter().take(6) {
            println!("   e.g. key {} type {} outer {} area {:.1}", s.0, s.1, s.3, s.4);
        }
    }
    let _ = blds.iter().map(|b| b.height).sum::<f32>();
}
