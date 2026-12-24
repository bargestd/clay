//! A fingerprint of everything the roof kernel makes, over every shipped footprint: a hash of each output buffer for
//! every style, kind of roof and pass (the shells, the parts), so a change to the kernel can be shown to leave the
//! roofs there were as they were, byte for byte (run before and after, compare the text).
//!   cargo run --release --example roofhash -- <footprints.fp> [every nth footprint, 1]
//! The .fp file comes from tools/export_footprints.py.
use accra_gen::roof::{Bld, Roofer, STYLE_FLAT, STYLE_GABLE, STYLE_HIP, STYLE_SECRET, STYLE_SKILLION};
use accra_gen::skeleton::signed_area;

fn fnv(mut h: u64, b: &[u8]) -> u64 {
    let (w, r) = b.as_chunks::<8>();
    for c in w {
        h = (h ^ u64::from_le_bytes(*c)).wrapping_mul(0x9E37_79B9_7F4A_7C15).rotate_left(29);
    }
    for &c in r {
        h = (h ^ c as u64).wrapping_mul(0x100_0000_01B3);
    }
    h
}
fn bytes<T: Copy>(v: &[T]) -> &[u8] {
    // (plain numbers, read as the bytes they are)
    unsafe { std::slice::from_raw_parts(v.as_ptr() as *const u8, std::mem::size_of_val(v)) }
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let b = std::fs::read(args.get(1).expect("footprints.fp")).expect("read footprints");
    let step: usize = args.get(2).and_then(|s| s.parse().ok()).unwrap_or(1);
    let n = u32::from_le_bytes(b[4..8].try_into().unwrap()) as usize;
    let mut o = 8usize;
    let mut fps: Vec<(u32, f32, Vec<Vec<[f64; 2]>>)> = Vec::with_capacity(n);
    for _ in 0..n {
        let key = u32::from_le_bytes(b[o..o + 4].try_into().unwrap());
        let nr = b[o + 7] as usize;
        let h = f32::from_le_bytes(b[o + 8..o + 12].try_into().unwrap());
        o += 16;
        let lens: Vec<usize> = (0..nr).map(|i| u16::from_le_bytes(b[o + 2 * i..o + 2 * i + 2].try_into().unwrap()) as usize).collect();
        o += 2 * nr;
        let mut rings = Vec::new();
        for l in lens {
            let mut r: Vec<[f64; 2]> = (0..l)
                .map(|i| [f64::from_le_bytes(b[o + 16 * i..o + 16 * i + 8].try_into().unwrap()), f64::from_le_bytes(b[o + 16 * i + 8..o + 16 * i + 16].try_into().unwrap())])
                .collect();
            o += 16 * l;
            let a = signed_area(&r);
            if (rings.is_empty() && a < 0.0) || (!rings.is_empty() && a > 0.0) {
                r.reverse();
            }
            rings.push(r);
        }
        fps.push((key, h, rings));
    }
    println!("{} footprints, every {}", n, step);
    let mut r = Roofer::new();
    for (name, style) in [("hip", STYLE_HIP), ("gable", STYLE_GABLE), ("flat", STYLE_FLAT), ("skillion", STYLE_SKILLION), ("secret", STYLE_SECRET)] {
        for parts in [false, true] {
            r.parts_mode = parts;
            r.clear();
            let mut h = [0xcbf2_9ce4_8422_2325u64; 7];
            let (mut nv, mut nt) = (0u64, 0u64);
            let mut counts = [0u32; 7];
            let mut flush = |r: &mut Roofer, h: &mut [u64; 7], nv: &mut u64, nt: &mut u64| {
                let m = &r.mesh;
                *nv += m.vertex_count() as u64;
                *nt += m.idx.len() as u64 / 3;
                for (k, s) in [bytes(&m.pos), bytes(&m.uv), bytes(&m.col), bytes(&m.sty), bytes(&m.wall), bytes(&m.open), bytes(&m.idx)].into_iter().enumerate() {
                    h[k] = fnv(h[k], s);
                }
                r.clear();
            };
            for (key, hgt, rings) in fps.iter().step_by(step) {
                if rings.is_empty() || signed_area(&rings[0]) <= 0.0 {
                    continue;
                }
                let kind = (key % 9) as u8;                       // (0 to 8: the kinds there were)
                let area = signed_area(&rings[0]);
                let bld = Bld {
                    rings: rings.clone(),
                    style,
                    pitch: 0.2 + 0.05 * ((key >> 4) % 8) as f64,
                    overhang: if style == STYLE_SECRET { 0.0 } else { 0.1 * ((key >> 7) % 6) as f64 },
                    max_rise: if style == STYLE_HIP && area > 400.0 { 2.0 } else { 0.0 },
                    y_base: 0.0,
                    y_eave: (*hgt as f64).max(2.5),
                    y_ground: 0.0,
                    parapet: 0.6 + 0.1 * ((key >> 9) % 5) as f64,
                    u_off: 0.0,
                    wall_rgb: [200, 200, 190],
                    roof_rgb: [140, 80, 60],
                    wall_cls: 0,
                    roof_cls: 6 + (key % 3) as u8,
                    typ: 1 + (key % 21) as u8,
                    floors: 1 + (key % 4) as u8,
                    seed: (key % 256) as u8,
                    front: if key % 5 == 0 { 255 } else { (key % 4) as u8 },
                    party: ((key >> 3) & 15) as u16 as _,
                    roof_kind: kind | (((key >> 11) & 15) as u8) << 4,
                    parts: (key >> 2) & 0x1FF,
                    tank_deck: if style == STYLE_SECRET && key % 2 == 0 { 3.0 } else { 0.0 },
                };
                counts[r.add(&bld) as usize] += 1;
                if r.mesh.vertex_count() > 2_000_000 {
                    flush(&mut r, &mut h, &mut nv, &mut nt);
                }
            }
            flush(&mut r, &mut h, &mut nv, &mut nt);
            println!("{:8} {:6} {:?} v {} t {}", name, if parts { "parts" } else { "shells" }, counts, nv, nt);
            println!("    pos {:016x} uv {:016x} col {:016x} sty {:016x} wall {:016x} open {:016x} idx {:016x}", h[0], h[1], h[2], h[3], h[4], h[5], h[6]);
        }
    }
}
