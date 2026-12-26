//! The solid upright walls found in listed triangles (src/uprights.rs), told and written out:
//!   uprights <file.tris> [out.json]      (a count, then nine floats a triangle, then a finish a corner)
use accra_tops::uprights::{Uprights, WALL};
use std::io::Write;

fn main() {
    let a: Vec<String> = std::env::args().collect();
    let b = std::fs::read(&a[1]).unwrap();
    let v = u32::from_le_bytes(b[0..4].try_into().unwrap()) as usize;
    let pos: Vec<f32> = b[4..4 + v * 12].chunks_exact(4).map(|c| f32::from_le_bytes(c.try_into().unwrap())).collect();
    let fin = &b[4 + v * 12..4 + v * 13];
    let mut u = Uprights::default();
    u.begin(pos[0] as f64, -pos[2] as f64);
    u.two = true;
    let mut passed = 0;
    for (k, p) in pos.chunks_exact(9).enumerate() {
        if accra_tops::uprights::holed(fin[k * 3]) {
            passed += 1;
            continue;
        }
        u.tri(p[0] as f64, p[1] as f64, p[2] as f64, p[3] as f64, p[4] as f64, p[5] as f64, p[6] as f64, p[7] as f64, p[8] as f64);
    }
    let n = u.finish();
    let area: f32 = u.out.chunks_exact(WALL).map(|w| (w[2] - w[0]).hypot(w[3] - w[1]) * (w[5] - w[4])).sum();
    println!("{}: {} triangles ({passed} of finishes with holes), {n} walls, {:.0} square metres", a[1].rsplit('/').next().unwrap(), v / 3, area);
    if let Some(f) = a.get(2) {
        let mut o = std::fs::File::create(f).unwrap();
        write!(o, "[").unwrap();
        for (i, w) in u.out.chunks_exact(WALL).enumerate() {
            write!(o, "{}{:?}", if i > 0 { "," } else { "" }, w).unwrap();
        }
        writeln!(o, "]").unwrap();
    }
}
