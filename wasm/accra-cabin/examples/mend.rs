//! cargo run --release --example mend -- <bodies.bin> <out.bin>: bodies as tools/npc/bodybins.py writes them, each mended, with its counts
use accra_cabin::mend::*;
use std::fs;
fn main() {
    let a: Vec<String> = std::env::args().collect(); let b = fs::read(&a[1]).unwrap(); let u = |o: usize| u32::from_le_bytes(b[o..o + 4].try_into().unwrap()) as usize;
    let (mut at, mut out) = (4, (u(0) as u32).to_le_bytes().to_vec());
    for _ in 0..u(0) {
        let (nl, nv, ni, nk) = (u(at), u(at + 4), u(at + 8), u(at + 12)); at += 16; let name = String::from_utf8_lossy(&b[at..at + nl]).trim().to_string(); at += nl;
        let v = &b[at..at + nv * 24]; at += nv * 24; let i: Vec<u32> = (0..ni).map(|k| u(at + k * 4) as u32).collect(); at += ni * 4;
        let k: Vec<f32> = (0..nk).map(|q| f32::from_le_bytes(b[at + q * 4..at + q * 4 + 4].try_into().unwrap())).collect(); at += nk * 4;
        let t = std::time::Instant::now(); let m = mend(v, &i, &lids(&k), badge(&k), middle_of(&k), windows_of(&k), eye_of(&k)); let (v2, i2, ends) = repack(&m.ts, true);
        let bad = m.ts.iter().flat_map(|t| t.c).filter(|c| c.p.iter().chain(&c.n).any(|x| !x.is_finite())).count();
        println!("{name:32} {:6} -> {:6} (boot {}, bonnet {}) {:4.0} ms {} {}", ni / 3, ends[0] / 3, (ends[1] - ends[0]) / 3, (ends[2] - ends[1]) / 3, t.elapsed().as_secs_f32() * 1e3, m.tally.iter().map(|(n, k)| format!("{n} {k}")).collect::<Vec<_>>().join(", "), if bad > 0 { format!("NOT NUMBERS {bad}") } else { String::new() });
        for x in [v2.len() / 24, i2.len(), ends[0], ends[1]] { out.extend((x as u32).to_le_bytes()); } out.extend(&v2); for x in &i2 { out.extend(x.to_le_bytes()); }
    }
    if let Some(o) = a.get(2) { fs::write(o, out).unwrap(); }
}
