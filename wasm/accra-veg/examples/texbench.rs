//! The cover levels' time on a twig-atlas-sized picture (4096 x 2048, leaves in blobs over a clear ground), natively:
//!   cargo run --release --example texbench
use accra_veg::tex::TexKit;
use std::time::Instant;

fn hash(mut x: u32) -> u32 {
    x ^= x >> 16;
    x = x.wrapping_mul(0x7feb352d);
    x ^= x >> 15;
    x = x.wrapping_mul(0x846ca68b);
    x ^ (x >> 16)
}

fn main() {
    let lin: Vec<f32> = (0..256).map(|i| { let c = i as f64 / 255.0; (if c <= 0.04045 { c / 12.92 } else { ((c + 0.055) / 1.055).powf(2.4) }) as f32 }).collect();
    let enc: Vec<u8> = (0..4096).map(|i| { let v = i as f64 / 4095.0; (255.0 * if v <= 0.0031308 { v * 12.92 } else { 1.055 * v.powf(1.0 / 2.4) - 0.055 }).round() as u8 }).collect();
    let mut k = TexKit::new(&lin, &enc);
    let (w, h) = (4096u32, 2048u32);
    for round in 0..3 {
        let p = k.room(w, h);
        for y in 0..h {
            for x in 0..w {
                let i = ((y * w + x) * 4) as usize;
                let r = hash(y * w + x);
                // (leaves: round blobs of cover, with soft edges)
                let (cx, cy) = ((x % 64) as f32 - 32.0, (y % 64) as f32 - 32.0);
                let d = (cx * cx + cy * cy).sqrt();
                let a = if d < 20.0 { 255 } else if d < 26.0 { (255.0 * (26.0 - d) / 6.0) as u8 } else { 0 };
                unsafe {
                    *p.add(i) = (r & 255) as u8;
                    *p.add(i + 1) = ((r >> 8) & 255) as u8;
                    *p.add(i + 2) = ((r >> 16) & 255) as u8;
                    *p.add(i + 3) = a;
                }
            }
        }
        let t = Instant::now();
        k.load(2, 1);
        let lt = t.elapsed().as_secs_f64() * 1e3;
        let t = Instant::now();
        let n = k.cover(3, 0.42, true);
        let ct = t.elapsed().as_secs_f64() * 1e3;
        println!("round {round}: load {lt:.1} ms, cover {ct:.1} ms ({n} levels)");
        k.clear();
    }
}
