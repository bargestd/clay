//! Where a vehicle's inside is seen from outside past its windows: a crack at a pillar, a lid's gap with nothing under it. Run by tools/npc/insideleaks.py.
//!   cargo run --release --example leaks -- <in.bin> [step m]
//! Rays from 36 sides, a step apart; what is met first counts as it is drawn: a face turned away is not there (the street's bodies are one-sided), glass is a window.
use accra_bounce::bvh::*; use accra_cabin::{mend::{unpack, GLASS}, mesh::*}; use std::{collections::HashMap, fs};
struct Car { name: String, s: Scene, at: Vec<(bool, u8, V)>, lo: V, hi: V }
type Spot = HashMap<[i32; 3], (usize, V, u8, [f32; 2])>;
fn look(c: &Car, step: f32) -> (usize, Spot) {
    let mid = mul(add(c.lo, c.hi), 0.5); let r = 0.5 * dot(sub(c.hi, c.lo), sub(c.hi, c.lo)).sqrt(); let (mut n, mut spots) = (0, Spot::new());
    for el in [4.0f32, 18.0, 42.0] { for az in 0..12 {
        let (a, e) = ((az as f32 * 30.0 + 7.0).to_radians(), el.to_radians()); let out = [a.cos() * e.cos(), e.sin(), a.sin() * e.cos()]; let d = mul(out, -1.0);
        let u = unit(cross(out, [0.0, 1.0, 0.0])); let v = cross(u, out); let k = (r / step) as i32;
        for i in -k..k { for j in -k..k {
            let mut o = add(add(mid, mul(out, r + 1.0)), add(mul(u, i as f32 * step), mul(v, j as f32 * step)));
            for _ in 0..24 {
                let Some(h) = c.s.hit(o, [d[0] + 1e-6, d[1] + 1e-6, d[2] + 1e-6], 20.0, 0, false) else { break }; let f = &c.s.face[h.tri as usize]; let (inn, part, _) = c.at[f.1[0] as usize]; let p = add(o, mul(d, h.t));
                if !inn && part == GLASS { break; }
                if dot(f.0, d) > 0.0 { o = add(o, mul(d, h.t + 2e-4)); continue; }
                if inn { n += 1; let q = spots.entry(p.map(|x| (x / 0.08).floor() as i32)).or_insert((0, p, part, [az as f32 * 30.0 + 7.0, el])); q.0 += 1; }
                break;
            }
        } }
    } }
    (n, spots)
}
fn main() {
    let a: Vec<String> = std::env::args().collect(); let b = fs::read(&a[1]).unwrap(); let step: f32 = a.get(2).and_then(|x| x.parse().ok()).unwrap_or(0.008); let u = |o: usize| u32::from_le_bytes(b[o..o + 4].try_into().unwrap()) as usize;
    let mut at = 4; let mut cars = vec![];
    for _ in 0..u(0) {
        let nl = u(at); let name = String::from_utf8_lossy(&b[at + 4..at + 4 + nl]).to_string(); at += 4 + nl; let (mut p, mut id, mut of) = (vec![], vec![], vec![]);
        for inn in [false, true] {
            let (nv, ni) = (u(at), u(at + 4)); at += 8; let v = &b[at..at + nv * 24]; at += nv * 24; let i: Vec<u32> = (0..ni).map(|k| u(at + k * 4) as u32).collect(); at += ni * 4;
            for t in unpack(v, &i) { for c in &t.c { p.extend(c.p); } id.extend([of.len() as f32, 0.0, 0.0]); of.push((inn, t.part, t.mid())); }
        }
        let (mut lo, mut hi) = ([f32::MAX; 3], [f32::MIN; 3]); for q in p.chunks_exact(3) { for k in 0..3 { lo[k] = lo[k].min(q[k]); hi[k] = hi[k].max(q[k]); } }
        let n = id.len() / 3; cars.push(Car { name, s: Scene::new(&p, &id, &vec![0; n]), at: of, lo, hi });
    }
    let next = std::sync::atomic::AtomicUsize::new(0); let got = std::sync::Mutex::new(vec![]);
    std::thread::scope(|t| { for _ in 0..6 { t.spawn(|| loop { let k = next.fetch_add(1, std::sync::atomic::Ordering::Relaxed); let Some(c) = cars.get(k) else { break }; let r = look(c, step); got.lock().unwrap().push((k, r)); }); } });
    let mut got = got.into_inner().unwrap(); got.sort_by_key(|g| std::cmp::Reverse(g.1 .0));
    for (k, (n, spots)) in got {
        let mut s: Vec<_> = spots.into_values().collect(); s.sort_by_key(|q| std::cmp::Reverse(q.0));
        println!("{:30} {:7.0} cm2 over 36 views  {}", cars[k].name, n as f32 * step * step * 1e4, s.iter().take(7).map(|(m, p, part, w)| format!("[{:.2} {:.2} {:.2}] {m} p{part} from {:.0}/{:.0}", p[0], p[1], p[2], w[0], w[1])).collect::<Vec<_>>().join("  "));
    }
}
