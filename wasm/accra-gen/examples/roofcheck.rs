//! Native validator for the whole building shell (walls + roof) over every shipped footprint:
//! fallback rates per style, mesh sizes, speed, and structural checks of the output.
//!   cargo run --release --example roofcheck -- <footprints.fp> [fallbacks.txt]
//! The .fp file comes from tools/export_footprints.py.

use accra_gen::roof::{Bld, Outcome, Roofer, CLS_ROOF_SLOPE_DEFAULT, STYLE_FLAT, STYLE_GABLE, STYLE_HIP, STYLE_SECRET, STYLE_SKILLION};
use accra_gen::skeleton::signed_area;
use std::io::Write;
use std::time::Instant;

struct Fp {
    key: u32,
    kind: u8,
    rings: Vec<Vec<[f64; 2]>>,
    height: f32,
}

fn read_fp(path: &str) -> Vec<Fp> {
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
        out.push(Fp { key, kind, rings, height });
    }
    out
}

fn orient(rings: &mut [Vec<[f64; 2]>]) -> f64 {
    for (i, r) in rings.iter_mut().enumerate() {
        let a = signed_area(r);
        if (i == 0 && a < 0.0) || (i > 0 && a > 0.0) {
            r.reverse();
        }
    }
    rings.iter().enumerate().map(|(i, r)| if i == 0 { signed_area(r) } else { -signed_area(r).abs() }).sum()
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let blds = read_fp(args.get(1).expect("footprints.fp"));
    let mut fb_file = args.get(2).map(|p| std::fs::File::create(p).unwrap());
    println!("{} footprints", blds.len());
    let styles = [("hip", STYLE_HIP), ("gable", STYLE_GABLE), ("flat", STYLE_FLAT), ("skillion", STYLE_SKILLION), ("secret", STYLE_SECRET)];
    let mut roofer = Roofer::new();
    for (name, style) in styles {
        roofer.clear();
        let mut counts = [0u32; 7];
        let (mut verts, mut tris) = (0u64, 0u64);
        let mut bad_index = 0u32;
        let mut nan = 0u32;
        let mut down = 0u64;
        let mut roof_tris = 0u64;
        let mut worst_us = 0.0f64;
        let t0 = Instant::now();
        for f in &blds {
            let mut rings = f.rings.clone();
            let area = orient(&mut rings);
            if area <= 0.0 {
                continue;
            }
            let h = (f.height as f64).max(2.5);
            let b = Bld {
                rings,
                style,
                pitch: 0.25,
                overhang: 0.3,
                max_rise: if style == STYLE_HIP && area > 400.0 { 2.0 } else { 0.0 },
                y_base: 0.0,
                y_eave: h,
                y_ground: 0.0,
                parapet: 0.6,
                u_off: 0.0,
                wall_rgb: [200, 200, 190],
                roof_rgb: [140, 80, 60],
                wall_cls: 0,
                roof_cls: CLS_ROOF_SLOPE_DEFAULT,
                typ: 1,
                floors: 1,
                seed: 7,
                front: 255,
                party: 0,
                roof_kind: 0,
                parts: 0,
                tank_deck: if style == STYLE_SECRET && f.key % 2 == 0 { 3.0 } else { 0.0 },
            };
            let before_v = roofer.mesh.vertex_count();
            let before_i = roofer.mesh.idx.len();
            let t1 = Instant::now();
            let out = roofer.add(&b);
            let us = t1.elapsed().as_secs_f64() * 1e6;
            if us > worst_us {
                worst_us = us;
            }
            if us > 3000.0 {
                println!("   slow: {} key {} {:.0} us, rings {:?}", name, f.key, us, b.rings.iter().map(|r| r.len()).collect::<Vec<_>>());
            }
            counts[out as usize] += 1;
            verts += (roofer.mesh.vertex_count() - before_v) as u64;
            tris += ((roofer.mesh.idx.len() - before_i) / 3) as u64;
            if out != Outcome::Skeleton && out != Outcome::Skillion && (style == STYLE_HIP || style == STYLE_GABLE) {
                if let Some(fo) = fb_file.as_mut() {
                    let _ = writeln!(fo, "{} {} {:?} {} {}", name, f.key, out, f.kind, b.rings.len());
                    for r in &b.rings {
                        let s: Vec<String> = r.iter().map(|p| format!("{:.2},{:.2}", p[0], p[1])).collect();
                        let _ = writeln!(fo, "  {}", s.join(" "));
                    }
                }
            }
            // structural checks on this building's slice of the mesh every 7th building (keeps the run fast)
            if f.key % 7 == 0 {
                let m = &roofer.mesh;
                let vc = m.vertex_count();
                for &i in &m.idx[before_i..] {
                    if i >= vc {
                        bad_index += 1;
                    }
                }
                for p in &m.pos[(before_v as usize) * 3..] {
                    if !p.is_finite() {
                        nan += 1;
                    }
                }
                for t in m.idx[before_i..].chunks_exact(3) {
                    let (a, bb, c) = (t[0] as usize, t[1] as usize, t[2] as usize);
                    if m.sty[a * 4] != CLS_ROOF_SLOPE_DEFAULT {
                        continue;
                    }
                    let p = |i: usize| [m.pos[i * 3] as f64, m.pos[i * 3 + 1] as f64, m.pos[i * 3 + 2] as f64];
                    let (pa, pb, pc) = (p(a), p(bb), p(c));
                    let e1 = [pb[0] - pa[0], pb[2] - pa[2]];
                    let e2 = [pc[0] - pa[0], pc[2] - pa[2]];
                    let ny = e1[1] * e2[0] - e1[0] * e2[1];
                    roof_tris += 1;
                    if ny < -1e-9 {
                        down += 1;
                    }
                }
            }
            if roofer.mesh.vertex_count() > 4_000_000 {
                roofer.clear();
            }
        }
        let dt = t0.elapsed().as_secs_f64();
        let n = blds.len() as f64;
        println!(
            "{:9} skeleton {} / no-eaves {} / hip-instead {} / flat {} / skillion {} / skipped {} / secret {}   {:.1} verts, {:.1} tris per building, {:.2} us/building (worst {:.0} us)",
            name, counts[0], counts[1], counts[2], counts[3], counts[4], counts[5], counts[6], verts as f64 / n, tris as f64 / n, dt * 1e6 / n, worst_us
        );
        println!("          checks: bad indices {}, non-finite {}, downward roof triangles {} of {} sampled", bad_index, nan, down, roof_tris);
    }
}
