//! Every place one can walk to in the jet (wasm/accra-flight aboard.rs), by its real cabin, flight deck and seats: the eye never comes near enough to anything to look through it, and the seats, the last row
//! and the door are all reached from the ground.
use accra_airport::plane::{cabin, deck, rows, seat, PAIR};
use accra_flight::aboard::{eye, Aboard, FLOOR};
use std::collections::HashMap;
type T = [[f32; 3]; 3];
fn off(p: [f32; 3], t: &T) -> f32 {
    // (the nearest place on a triangle)
    let s = |a: [f32; 3], b: [f32; 3]| [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; let d = |a: [f32; 3], b: [f32; 3]| a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    let on = |v: f32, w: f32| { let q: Vec<f32> = (0..3).map(|i| t[0][i] + v * (t[1][i] - t[0][i]) + w * (t[2][i] - t[0][i]) - p[i]).collect(); q.iter().map(|v| v * v).sum::<f32>().sqrt() };
    let (ab, ac, ap) = (s(t[1], t[0]), s(t[2], t[0]), s(p, t[0])); let (d1, d2) = (d(ab, ap), d(ac, ap)); if d1 <= 0.0 && d2 <= 0.0 { return on(0.0, 0.0); }
    let bp = s(p, t[1]); let (d3, d4) = (d(ab, bp), d(ac, bp)); if d3 >= 0.0 && d4 <= d3 { return on(1.0, 0.0); } let vc = d1 * d4 - d3 * d2; if vc <= 0.0 && d1 >= 0.0 && d3 <= 0.0 { return on(d1 / (d1 - d3).max(1e-12), 0.0); }
    let cp = s(p, t[2]); let (d5, d6) = (d(ab, cp), d(ac, cp)); if d6 >= 0.0 && d5 <= d6 { return on(0.0, 1.0); } let vb = d5 * d2 - d1 * d6; if vb <= 0.0 && d2 >= 0.0 && d6 <= 0.0 { return on(0.0, d2 / (d2 - d6).max(1e-12)); }
    let va = d3 * d6 - d5 * d4; if va <= 0.0 && d4 - d3 >= 0.0 && d5 - d6 >= 0.0 { let w = (d4 - d3) / ((d4 - d3) + (d5 - d6)).max(1e-12); return on(1.0 - w, w); } let k = 1.0 / (va + vb + vc).max(1e-12); on(vb * k, vc * k)
}
struct Near(HashMap<i32, Vec<T>>);
impl Near {
    fn new(door: bool) -> Near {
        let mut o: HashMap<i32, Vec<T>> = HashMap::new(); let mut add = |m: &accra_rooms::Mesh, at: [f32; 3]| for t in m.idx.chunks_exact(3) { let q: Vec<[f32; 3]> = t.iter().map(|&i| { let p = &m.pos[i as usize * 3..]; [p[0] + at[0], -p[2] + at[1], p[1] + at[2]] }).collect(); let q = [q[0], q[1], q[2]];
            let (a, b) = q.iter().fold((f32::MAX, f32::MIN), |o, p| (o.0.min(p[1]), o.1.max(p[1]))); for k in ((a - 0.4) * 4.0).floor() as i32..=((b + 0.4) * 4.0).floor() as i32 { o.entry(k).or_default().push(q); } };
        add(&cabin::cabin(door), [0.0; 3]); add(&deck::deck().m, [0.0; 3]); let s = seat::pair(1); for left in [true, false] { for y in rows(left) { add(&s, [if left { PAIR } else { -PAIR }, y, FLOOR]); } } Near(o)
    }
    fn to(&self, p: [f32; 3]) -> f32 { self.0.get(&((p[1] * 4.0).floor() as i32)).map_or(9.0, |v| v.iter().map(|t| off(p, t)).fold(9.0, f32::min)) }
}
/// every place reached from one, by steps of 4 cm
fn reached(a: &Aboard, from: [f32; 3]) -> HashMap<(i32, i32, bool), [f32; 3]> {
    let key = |p: [f32; 3]| ((p[0] * 25.0).round() as i32, (p[1] * 25.0).round() as i32, p[2] > 1.5); let mut o = HashMap::from([(key(from), from)]); let mut todo = vec![from];
    while let Some(p) = todo.pop() { for (x, y) in [(0.04, 0.0), (-0.04, 0.0), (0.0, 0.04), (0.0, -0.04)] { let q = [p[0] + x, p[1] + y]; if !(-4.0..6.0).contains(&q[0]) || !(-2.0..26.0).contains(&q[1]) { continue; } if let Some(f) = a.floor(q[0], q[1], p[2]) { let q = [q[0], q[1], f]; if (f - p[2]).abs() < 0.4 && !o.contains_key(&key(q)) { o.insert(key(q), q); todo.push(q); } } } } o
}
#[test]
fn nobody_looks_through_the_wall() {
    for door in [true, false] {
        let (a, near) = (Aboard { door, ..Default::default() }, Near::new(door)); let all = reached(&a, [0.0, 9.0, FLOOR]); let mut worst: Vec<(f32, [f32; 3])> = all.values().filter(|p| p[2] > 1.5).map(|&p| (near.to([p[0], p[1], p[2] + eye(p[0], p[1], p[2])]), p)).collect(); worst.sort_by(|a, b| a.0.total_cmp(&b.0));
        println!("door open {door}: {} places aboard, {} in all; the nearest the eye comes: {:?}", worst.len(), all.len(), &worst[..4]); assert!(worst[0].0 > 0.10, "{:?}", worst[0]);
        // (and the body, at the hip, the waist and the chest)
        for h in [0.45f32, 0.9, 1.2] { let w = all.values().filter(|p| p[2] > 2.3).map(|&p| (near.to([p[0], p[1], p[2] + h]), p)).fold((9.0f32, [0.0; 3]), |o, v| if v.0 < o.0 { v } else { o }); println!("   at {h} m: {w:?}"); assert!(w.0 > 0.02, "{h}: {w:?}"); }
        let is = |x: f32, y: f32, z: f32| all.values().any(|p| (p[0] - x).abs() < 0.05 && (p[1] - y).abs() < 0.06 && (p[2] - z).abs() < 0.2);
        assert!(is(0.0, 3.2, FLOOR) && is(0.0, 24.6, FLOOR)); assert_eq!(is(4.0, 4.8, 0.0), door, "down the stairs to the ground");
    }
}
#[test]
fn from_the_ground_to_the_seat() {
    let mut a = Aboard::default(); a.put(4.5, 4.786, 0.0, 1.5 * std::f32::consts::PI, 0.0); for _ in 0..400 { a.stride(0.0, 0.02); } assert!(a.o[2] > 2.3 && a.o[0] < 0.4, "{:?}", a.o);
    a.turn(-0.5 * std::f32::consts::PI, 0.0); assert!((a.o[3] - std::f32::consts::PI).abs() < 0.01); for _ in 0..200 { a.stride(0.0, 0.02); } println!("{:?}", a.o); assert!(a.o[1] < 3.3 && a.o[6] == accra_flight::aboard::LEFT, "{:?}", a.o);
    a.turn(0.9, 0.0); assert_eq!(a.o[6], accra_flight::aboard::RIGHT); a.turn(std::f32::consts::PI - 0.9, 0.0); for _ in 0..1500 { a.stride(0.0, 0.02); } assert!(a.o[1] > 24.5, "{:?}", a.o);
    // (from a passenger's seat, where nobody can stand)
    a.put(0.86, 12.62, 1.94, 3.7, 0.0); for _ in 0..200 { a.stride(0.0, 0.02); } assert!(a.o[0].abs() < 0.16 && a.o[2] == FLOOR, "{:?}", a.o);
}
