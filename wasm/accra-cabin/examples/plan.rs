//! cargo run --release --example plan -- <kind><body.bin>...: where an inside goes in each body (tools/npc/cabinpack.py writes them; kind 0 a car, 1 a van, 2 a cab with a wall behind), a line of
//! numbers each: name, box 7, hip 3, floor, wheel 7, boot, nose, rows; and what was felt (tools/npc/insideplan.py reads it)
use accra_cabin::*;
fn main() {
    for arg in std::env::args().skip(1) {
        let (kind, path) = arg.split_at(1); let kind = [plan::Kind::Car, plan::Kind::Van, plan::Kind::Cab][kind.parse::<usize>().unwrap()];
        let b = std::fs::read(path).unwrap(); let u = |k: usize| u32::from_le_bytes(b[k * 4..k * 4 + 4].try_into().unwrap()) as usize; let (nv, ni, nn, nd) = (u(0), u(1), u(2), u(3));
        let f = |at: usize, n: usize| -> Vec<f32> { (0..n).map(|k| f32::from_le_bytes(b[at + k * 4..at + k * 4 + 4].try_into().unwrap())).collect() };
        let k = f(16, nn); let d = f(16 + nn * 4, nd); let at = 16 + (nn + nd) * 4; let (mut pos, mut part, mut low) = (vec![], vec![], vec![]);
        for q in 0..nv { let o = at + q * 24; pos.extend(f(o, 3)); part.push(b[o + 15]); low.push(b[o + 19]); }
        let at = at + nv * 24; let idx: Vec<u32> = (0..ni).map(|k| u32::from_le_bytes(b[at + k * 4..at + k * 4 + 4].try_into().unwrap())).collect();
        let body = fit::Body::new(&pos, &idx, &part, &low); let doors: Vec<fit::Door> = d.chunks_exact(5).filter_map(|d| body.door(d[0] as u8 + 1, d[1], d[3], d[2] > 0.5, -9.0, &[])).collect();
        let name = path.rsplit('/').next().unwrap().trim_end_matches(".bin"); let w = plan::feel(&body, &doors, k[4], k[5]);
        let p = plan::plan(&w, &k[..7], kind, k[17]); let v: Vec<f32> = p.frame.iter().chain(&p.hip).chain([&p.floor]).chain(&p.wheel).chain([&p.boot, &p.nose]).chain(&p.rows).copied().collect();
        println!("{name} {}", v.iter().map(|x| format!("{x}")).collect::<Vec<_>>().join(" ")); eprintln!("{name} {w:?}");
    }
}
