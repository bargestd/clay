//! Where the loose leaves lie along the road before and after traffic: the gutter (within 0.6 m of the kerb), the near lane, beyond.
use accra_leaves::{sim::*, world::road_d};
fn main() { let mut s = Sim::new(); s.pr.wind = 1.5; s.seed(7); let c = |s: &Sim| { let mut n = [0; 4]; for l in &s.l { if l.st == St::Free { continue; } let d = road_d(l.p.x, l.p.z); n[if d < 0.0 { 3 } else if d < 0.6 { 0 } else if d < 3.0 { 1 } else { 2 }] += 1; } n }; println!("start {:?}", c(&s));
    for k in 0..14 { s.send([1, 0, 2, 3][k % 4], 50.0 / 3.6, if k % 2 == 0 { 1.0 } else { -1.0 }, 14.0); for _ in 0..450 { s.step(1.0 / 60.0); } if k % 3 == 1 { println!("after {} {:?} air {}", k + 1, c(&s), s.nair); } } }
