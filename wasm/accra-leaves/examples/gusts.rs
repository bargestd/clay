//! What a pass of each vehicle does to a settled drift, by speed and state. Prints JSON. (cargo run --release --example gusts)
use accra_leaves::sim::*;
fn run(kind: usize, kmh: f32, wet: f32, rot: bool) -> (f32, f32, f32) {
    let mut s = Sim::new(); s.pr.wind = 0.0; s.pr.fall = 0.0; s.pr.budget = 6000; s.pr.mix = [1.0, 1.0, 1.0, 0.0, 0.0, 0.0, 0.0, 0.0]; s.pr.rot = if rot { 1.0 } else { 0.0 }; s.pr.wet = wet; s.seed(7);
    for _ in 0..240 { s.step(1.0 / 60.0); } let n0 = s.l.iter().filter(|l| l.st == St::Rest && accra_leaves::world::road_d(l.p.x, l.p.z) > 0.0 && l.p.x.abs() < 6.0).count() as f32; let at: Vec<_> = s.l.iter().map(|l| (l.p, l.st)).collect();
    s.send(kind, kmh / 3.6, 1.0, 14.0); let mut pk = 0.0f32; let t = ((34.0 / (kmh / 3.6)) * 60.0) as i32 + 200; let mut high = 0.0f32;
    for _ in 0..t { s.step(1.0 / 60.0); let w = s.air.at(0.0, 0.3); pk = pk.max(w.0.hypot(w.1)); for l in &s.l { if l.st == St::Air { high = high.max(l.p.y); } } }
    let mv = s.l.iter().zip(&at).filter(|(l, a)| a.1 == St::Rest && accra_leaves::world::road_d(a.0.x, a.0.z) > 0.0 && a.0.x.abs() < 6.0 && (l.st != St::Rest || (l.p - a.0).len() > 0.05)).count() as f32;
    (pk, mv / n0 * 100.0, high)
}
fn main() { let v = [10.0, 20.0, 30.0, 40.0, 50.0, 60.0, 80.0, 100.0]; println!("{{");
    for (k, n) in ["taxi", "trotro", "truck", "okada"].iter().enumerate() { let r: Vec<_> = v.iter().map(|&s| run(k, s, 0.0, true)).collect(); println!("\"{}\":{{\"gust\":{:?},\"moved\":{:?},\"high\":{:?}}},", n, r.iter().map(|a| (a.0 * 10.0).round() / 10.0).collect::<Vec<_>>(), r.iter().map(|a| a.1.round()).collect::<Vec<_>>(), r.iter().map(|a| (a.2 * 10.0).round() / 10.0).collect::<Vec<_>>()); }
    let w: Vec<_> = v.iter().map(|&s| run(1, s, 0.7, true).1.round()).collect(); println!("\"trotro_wet\":{:?}}}", w);
    let mut s = Sim::new(); s.seed(7); for _ in 0..600 { s.step(1.0 / 60.0); } let (a, n, l) = (s.nair, s.nrest, s.lifted); let t = std::time::Instant::now(); for _ in 0..300 { s.step(1.0 / 60.0); } eprintln!("calm: air {a} rest {n} lifted {l}, step {:.2} ms", t.elapsed().as_secs_f32() * 1000.0 / 300.0);
    let mh = s.core.iter().zip(&s.lit).map(|(a, b)| a + b).fold(0.0f32, f32::max); eprintln!("max heap {mh:.3} core {:.3} lit {:.3}", s.core.iter().cloned().fold(0.0, f32::max), s.lit.iter().cloned().fold(0.0, f32::max));
}
