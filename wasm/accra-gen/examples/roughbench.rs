//! The roughening's phases timed natively on real inputs (a breach's 21 meshes dumped from the fracture):
//! cargo run --release --example roughbench -- <file>
use accra_gen::fracture::{roughen, PHASES};
use std::time::Instant;

fn main() {
    let path = std::env::args().nth(1).expect("file");
    let b = std::fs::read(path).unwrap();
    let mut o = 0usize;
    let u32 = |o: &mut usize| { let v = u32::from_le_bytes(b[*o..*o + 4].try_into().unwrap()); *o += 4; v as usize };
    let n = u32(&mut o);
    let mut meshes = Vec::new();
    for _ in 0..n {
        let f32s = |o: &mut usize, n: usize| { let v: Vec<f32> = (0..n).map(|k| f32::from_le_bytes(b[*o + 4 * k..*o + 4 * k + 4].try_into().unwrap())).collect(); *o += 4 * n; v };
        let np = u32(&mut o); let p = f32s(&mut o, np);
        let nn = u32(&mut o); let nm = f32s(&mut o, nn);
        let nt = u32(&mut o); let t = f32s(&mut o, nt);
        let ni = u32(&mut o); let idx: Vec<u32> = (0..ni).map(|k| u32::from_le_bytes(b[o + 4 * k..o + 4 * k + 4].try_into().unwrap())).collect(); o += 4 * ni;
        let outer = u32(&mut o) as u32;
        let len = f32::from_le_bytes(b[o..o + 4].try_into().unwrap()) as f64; o += 8;
        meshes.push((p, nm, t, idx, outer, len));
    }
    for round in 0..3 {
        *PHASES.lock().unwrap() = [0.0; 9];
        let t0 = Instant::now();
        let (mut v, mut tr) = (0, 0);
        for (i, (p, nm, t, idx, outer, len)) in meshes.iter().enumerate() {
            let r = roughen(p, nm, t, idx, *outer, *len, if i == 0 { 0.018 } else { 0.018 }, 0.25, (len * 0.8).max(0.015), 7);
            let (a, c) = r.sizes(); v += a; tr += c;
        }
        let ph = *PHASES.lock().unwrap();
        println!("round {round}: {:.1} ms, {v} verts {tr} tris; phases (places, tj-walk, bisect, own/held/rings, noise, rest, tj-cnt, tj-cells): {}", t0.elapsed().as_secs_f64() * 1e3,
            ph.iter().map(|x| format!("{:.1}", x * 1e3)).collect::<Vec<_>>().join(" "));
    }
}
