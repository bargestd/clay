//! cargo run --release --example try -- <kind><body.bin> <design.json> <light 0|1> [out.bin]: a body (tools/npc/cabinpack.py), its inside planned and made, the counts
use accra_cabin::*;
use std::fs;
fn main() {
    let a: Vec<String> = std::env::args().collect(); let (kind, path) = a[1].split_at(1); let kind = [plan::Kind::Car, plan::Kind::Van, plan::Kind::Cab][kind.parse::<usize>().unwrap()];
    let b = fs::read(path).unwrap();
    let u = |k: usize| u32::from_le_bytes(b[k * 4..k * 4 + 4].try_into().unwrap()) as usize;
    let (nv, ni, nn, nd) = (u(0), u(1), u(2), u(3));
    let f = |at: usize, n: usize| -> Vec<f32> { (0..n).map(|k| f32::from_le_bytes(b[at + k * 4..at + k * 4 + 4].try_into().unwrap())).collect() };
    let (num, doors) = (f(16, nn), f(16 + nn * 4, nd)); let mut at = 16 + (nn + nd) * 4;
    let (mut pos, mut part, mut low) = (vec![], vec![], vec![]);
    for k in 0..nv { let o = at + k * 24; pos.extend(f(o, 3)); part.push(b[o + 15]); low.push(b[o + 19]); }
    at += nv * 24;
    let idx: Vec<u32> = (0..ni).map(|k| u32::from_le_bytes(b[at + k * 4..at + k * 4 + 4].try_into().unwrap())).collect();
    let t = std::time::Instant::now();
    let body = fit::Body::new(&pos, &idx, &part, &low);
    let felt = plan::feel(&body, &doors.chunks_exact(5).filter_map(|d| body.door(d[0] as u8 + 1, d[1], d[3], d[2] > 0.5, -9.0, &[])).collect::<Vec<_>>(), num[4], num[5]); let p = plan::plan(&felt, &num[..7], kind, num[17]);
    let k: Vec<f32> = p.frame.iter().chain(&p.hip).chain([&p.floor]).chain(&p.wheel).copied().chain([p.boot, 0.0, p.nose, 0.0, 0.0, kind as u8 as f32, p.rows.len() as f32]).chain(p.rows.iter().copied()).collect();
    let ft = fit(&k, &doors, &body);
    let m = make(&body, &ft, &design::Design::read(&fs::read_to_string(&a[2]).unwrap()).unwrap(), &fs::read(a[2].replace(".json", ".seats.bin")).unwrap(), a[3] == "1");
    let (mut v, mut i) = (vec![], vec![]); let ends = pack(&m, &mut v, &mut i);
    println!("{} vertices, {} triangles ({} always, {} boot, {} bonnet), {} KB, {:.0} ms, {} windows", m.mesh.p.len(), i.len() / 3, ends[0] / 3, (ends[1] - ends[0]) / 3, (ends[2] - ends[1]) / 3, (v.len() + i.len() * 2) >> 10, t.elapsed().as_secs_f32() * 1e3, body.rims().len());
    for (n, k) in &m.mesh.tally { print!("{n} {k}  "); } println!();
    let bad = m.mesh.p.iter().zip(&m.mesh.n).filter(|(p, n)| p.iter().chain(n.iter()).any(|x| !x.is_finite())).count(); if bad > 0 { println!("NOT NUMBERS: {bad}"); }
    if let Some(out) = a.get(4) { let mut o = vec![]; for x in [m.mesh.p.len(), ends[0], ends[1], ends[2]] { o.extend((x as u32).to_le_bytes()); } o.extend(&v); for x in &i { o.extend(x.to_le_bytes()); } fs::write(out, o).unwrap(); }
}
