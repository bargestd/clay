//! The street playground's numbers as one hash: run before and after code is moved about, the two must agree.
//! cargo run --release --example same
use accra_leaves::{lod, math::*, sim};
fn main() {
    let mut h: u64 = 0xcbf29ce484222325; let mut eat = |v: f32| { for b in v.to_bits().to_le_bytes() { h = (h ^ b as u64).wrapping_mul(0x100000001b3); } };
    for (seed, wind, wet, green) in [(1u32, 1.6f32, 0.0f32, 0.12f32), (7, 7.5, 0.0, 0.5), (23, 4.0, 0.7, 0.0)] {
        let mut s = sim::Sim::new(); s.pr.wind = wind; s.pr.green = green; s.set_wet(wet); s.seed(seed);
        let (mut out, mut tiles) = ([vec![], vec![], vec![]], [vec![], vec![], vec![]]); let mut n = 0;
        for k in 0..240 {
            if k == 20 { s.send(1, 14.0, 1.0, 20.0); } if k == 60 { s.send(2, 18.0, -1.0, 30.0); } if k == 100 { s.gale(20); }
            s.focus(-(k as f32) * 0.05); s.step(1.0 / 60.0);
            let e = lod::Eye { vp: [1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 30.0], p: v3(0.0, 1.6, 6.0), fpx: 900.0 };
            let c = lod::pack(&mut s, &e, &mut out, &mut tiles); n += c.n.iter().sum::<usize>(); for v in &out { for &x in v { eat(x); } }
        }
        for l in &s.l { eat(l.p.x); eat(l.p.y); eat(l.q.0); } for &v in s.core.iter().chain(&s.lit) { eat(v); } eprintln!("seed {seed}: {n} drawn, {} lifted", s.lifted);
    }
    println!("{h:016x}");
}
