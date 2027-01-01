//! The jet's inside, seats, gear, fans and stairs made and lit once: cargo run --release --example planepack -- <crj-shell.bin> <out: pipeline/cache/airport/plane/crj-inside-full.bin>, then node tools/airport/planethin.mjs
//! Out: "PLN1", the header's length, its JSON (meshes: name, corners, indices, at; where the seats stand; what the light's bytes are worth), then the corners (24 bytes: place
//! 3 f32, way 3 i8 and the part it moves with, colour and finish 4 u8, light 2 u8 as square roots, 2 spare) and the 32-bit indices of each.
use accra_airport::plane::{cabin, deck, gear, light, rows, seat, PAIR, FLOOR};
use accra_rooms::Mesh;
use light::{Placed, Room};

fn shell(path: &str) -> Vec<f32> {
    let b = std::fs::read(path).expect("the shell, from planehull.py pack"); let u = |o: usize| u32::from_le_bytes(b[o..o + 4].try_into().unwrap()) as usize; let head = u(4);
    let h = std::str::from_utf8(&b[8..8 + head]).unwrap(); let num = |k: &str| -> usize { let i = h.find(k).unwrap() + k.len(); h[i..].trim_start_matches([':', ' ', '"']).split([',', '}']).next().unwrap().trim().parse().unwrap() };
    let (n, m) = (num("\"corners"), num("\"indices")); let at = 8 + head;
    let p = |i: usize| -> [f32; 3] { std::array::from_fn(|k| f32::from_le_bytes(b[at + i * 20 + k * 4..at + i * 20 + k * 4 + 4].try_into().unwrap())) };
    (0..m).flat_map(|i| { let o = at + n * 20 + i * 2; p(u16::from_le_bytes([b[o], b[o + 1]]) as usize) }).collect()
}
fn main() {
    let a: Vec<String> = std::env::args().collect(); let t0 = std::time::Instant::now();
    let shell = shell(&a[1]);
    let (inside, deck, stairs) = (cabin::cabin(true), deck::deck(), gear::stairs()); let deck::Deck { m: deck, ink, words } = deck; let leaf = cabin::shut_door();
    let pairs: Vec<seat_at> = [true, false].iter().flat_map(|&l| rows(l).into_iter().map(move |y| (if l { PAIR } else { -PAIR }, y))).collect();
    let seats: Vec<Mesh> = (0..3).map(seat::pair).collect();
    let mut things = vec![Placed { mesh: &inside, at: [0.0; 3], set: 0 }, Placed { mesh: &deck, at: [0.0; 3], set: 1 }];
    for &(x, y) in &pairs { things.push(Placed { mesh: &seats[1], at: [x, y, FLOOR], set: 2 }); }
    let mut room = Room::new(&things, &shell, true);
    // (the seats' light: of one in the middle of the cabin, on each side, evened)
    let of = |room: &Room, m: &Mesh, rays: usize| -> Vec<[f32; 2]> { let (p, q) = (room.gather(m, [PAIR, 13.822, FLOOR], rays), room.gather(m, [-PAIR, 13.822, FLOOR], rays));
        let mut o = p; let nv = m.pos.len() / 3; let mut near = std::collections::HashMap::new(); for i in 0..nv { near.insert([(-m.pos[i * 3] * 500.0).round() as i32, (m.pos[i * 3 + 1] * 500.0).round() as i32, (m.pos[i * 3 + 2] * 500.0).round() as i32, -(m.nrm[i * 4] as i32) / 16, m.nrm[i * 4 + 1] as i32 / 16], i); }
        // (the right side's is the left's in a mirror)
        for i in 0..nv { if let Some(&j) = near.get(&[(m.pos[i * 3] * 500.0).round() as i32, (m.pos[i * 3 + 1] * 500.0).round() as i32, (m.pos[i * 3 + 2] * 500.0).round() as i32, m.nrm[i * 4] as i32 / 16, m.nrm[i * 4 + 1] as i32 / 16]) { for k in 0..2 { o[i][k] = 0.5 * (o[i][k] + q[j][k]); } } } o };
    let first = if a.iter().any(|v| v == "--quick") { 32 } else { 96 };
    for _ in 0..4 { let (l0, l1, l2) = (room.gather(&inside, [0.0; 3], first), room.gather(&deck, [0.0; 3], first), of(&room, &seats[1], first)); room.settle(&[&l0, &l1, &l2]); }
    let quick = a.iter().any(|v| v == "--quick"); let rays = if quick { 128 } else { 640 }; let (mut l0, mut l1) = (room.gather(&inside, [0.0; 3], rays), room.gather(&deck, [0.0; 3], rays)); light::even(&inside, &mut l0); let mut ll = room.gather(&leaf, [0.0; 3], rays); light::even(&leaf, &mut ll); for v in &mut ll { v[1] *= 0.35; } /* (the light is the open door's; shut, little sky comes in there) */ light::even(&deck, &mut l1); let li = room.gather(&ink, [0.0; 3], rays / 4);
    let ls: Vec<Vec<[f32; 2]>> = seats.iter().map(|m| { let mut l = of(&room, m, rays); light::even(m, &mut l); l }).collect();
    let mut all: Vec<f32> = l0.iter().map(|v| v[0]).collect(); all.sort_by(f32::total_cmp); let mut sky: Vec<f32> = l0.iter().map(|v| v[1]).collect(); sky.sort_by(f32::total_cmp);
    let top = [all[all.len() * 995 / 1000].max(0.01), sky[sky.len() * 998 / 1000].max(0.01)];
    let outside: Vec<(String, Mesh)> = (0..3).map(|l| (format!("gear{l}"), gear::gear(l))).chain((0..3).map(|l| (format!("fan{l}"), gear::fan(l)))).chain((0..3).map(|l| (format!("wheel{l}"), gear::lone(l)))).chain([("stairs".to_string(), stairs)]).collect();
    let mut blob: Vec<u8> = Vec::new(); let mut list = Vec::new();
    let mut put = |name: &str, m: &Mesh, l: Option<&Vec<[f32; 2]>>| {
        // (corners that are the same in everything are one)
        let (mut seen, mut at, mut corners) = (std::collections::HashMap::<[u8; 24], u32>::new(), Vec::new(), Vec::<u8>::new());
        for i in 0..m.pos.len() / 3 { let mut c = [0u8; 24]; for k in 0..3 { c[k * 4..k * 4 + 4].copy_from_slice(&m.pos[i * 3 + k].to_le_bytes()); c[12 + k] = m.nrm[i * 4 + k] as u8; } c[15] = m.nrm[i * 4 + 3] as u8; /* (the part it moves with) */ c[16..20].copy_from_slice(&m.col[i * 4..i * 4 + 4]);
            let v = l.map_or([0.0; 2], |l| l[i]); for k in 0..2 { c[20 + k] = ((v[k] / top[k]).clamp(0.0, 1.0).sqrt() * 255.0).round() as u8; }
            let n = seen.len() as u32; at.push(*seen.entry(c).or_insert_with(|| { corners.extend(c); n })); }
        let idx: Vec<u32> = m.idx.chunks_exact(3).map(|t| [at[t[0] as usize], at[t[1] as usize], at[t[2] as usize]]).filter(|t| t[0] != t[1] && t[1] != t[2] && t[0] != t[2]).flatten().collect();
        list.push(format!("{{\"name\":\"{name}\",\"corners\":{},\"indices\":{},\"at\":{}}}", seen.len(), idx.len(), blob.len()));
        blob.extend(&corners); for i in &idx { blob.extend(i.to_le_bytes()); }
        println!("{name}: {} triangles, {} corners", idx.len() / 3, seen.len());
    };
    put("cabin", &inside, Some(&l0)); put("deck", &deck, Some(&l1)); put("ink", &ink, Some(&li)); put("leaf", &leaf, Some(&ll)); for (k, m) in seats.iter().enumerate() { put(&format!("seat{k}"), m, Some(&ls[k])); } for (n, m) in &outside { put(n, m, None); }
    let head = format!("{{\"words\":[{}],\"meshes\":[{}],\"light\":[{},{}],\"seats\":[{}]}}", words.iter().map(|w| format!("\"{w}\"")).collect::<Vec<_>>().join(","), list.join(","), top[0], top[1], pairs.iter().map(|p| format!("[{:.3},{:.3},{FLOOR}]", p.0, p.1)).collect::<Vec<_>>().join(","));
    let mut head = head.into_bytes(); while head.len() % 4 != 0 { head.push(b' '); }
    let mut out = b"PLN1".to_vec(); out.extend((head.len() as u32).to_le_bytes()); out.extend(&head); out.extend(&blob); std::fs::write(&a[2], &out).unwrap();
    println!("{} pairs of seats, {} KB, the light's tops {top:?}, {:.1} s", pairs.len(), out.len() / 1024, t0.elapsed().as_secs_f32());
}
#[allow(non_camel_case_types)] type seat_at = (f32, f32);
