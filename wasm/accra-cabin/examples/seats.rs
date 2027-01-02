//! cargo run --release --example seats -- <folder> <how fine> <design.json> ...: the seats in full detail (seat/form.rs) for tools/npc/seats.mjs: <design>-<piece>.bin: how many corners, how many faces, how many
//! pictures it has, which; places, directions, each corner's place on each picture, each face's picture (255: only closes it), faces
#[path = "seat/form.rs"] mod form;
use accra_cabin::*;
fn main() {
    let out = std::env::args().nth(1).unwrap(); let k: usize = std::env::args().nth(2).map_or(5, |x| x.parse().unwrap());
    for f in std::env::args().skip(3) { let d = design::Design::read(&std::fs::read_to_string(&f).unwrap()).unwrap(); for (n, p) in form::pieces(&d, k).iter().enumerate() {
        let mut b: Vec<u8> = vec![]; let mut int = |x: u32| b.extend(x.to_le_bytes()); int(p.p.len() as u32); int(p.face.len() as u32); int(p.charts.len() as u32); for &c in &p.charts { int(c as u32); }
        for q in p.p.iter().chain(&p.round()) { for x in q { b.extend(x.to_le_bytes()); } } for q in p.uv.iter().flatten() { for x in q { b.extend(x.to_le_bytes()); } } for &c in &p.face { b.extend((c as u32).to_le_bytes()); } for x in &p.idx { b.extend(x.to_le_bytes()); }
        std::fs::write(format!("{out}/{}-{n}.bin", d.id), b).unwrap(); println!("{} {n}: {} triangles", d.id, p.face.iter().filter(|&&f| f != form::SHUT).count());
    } }
}
