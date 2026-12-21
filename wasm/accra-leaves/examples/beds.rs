//! The game's leaves, checked without a game: cargo run --release --features game --example beds
#[cfg(not(feature = "game"))] fn main() { println!("with --features game") }
#[cfg(feature = "game")]
fn main() {
    use accra_leaves::{game::*, math::*}; use std::time::Instant;
    // ground that slopes, 20 m up; a pavement 13 cm over it east of the trunk
    let gy = |x: f64, z: f64| (20.0 + x * 0.02 + z * 0.01) as f32; let (wx, wz) = (9000.0f64, -7000.0f64);
    let bed = |x: f32, z: f32, pile: f32| [x, z, gy(wx + x as f64, wz + z as f64), 4.0, 3.0, 9.0, 2.0, 0.9, 60.0, 1.3, pile, 0.1, 0.5, 0.2, 0.3, 0.0];
    let eye = (wx + 6.0, gy(wx, wz) as f64 + 1.7, wz + 6.0); let vp = { let f = 1.2f32; [f, 0.0, 0.0, 0.0, 0.0, f, 0.0, 0.0, 0.0, 0.0, -1.0, -1.0, 0.0, 0.0, -0.1, 0.0] };
    let run = |beds: &[f32], cars: bool, wind: f32, n: usize| { let mut g = Game::new(); g.init(6000, 32.0, 300, 140.0, 320, 0.0, -20000.0); g.beds(1, beds, wx, wz);
        let y = 0.0; let q = |x: f32, z: f32| [x, gy(wx + x as f64, wz + z as f64) + 0.13, z]; let pos: Vec<f32> = [q(1.0, -9.0), q(6.0, -9.0), q(6.0, 9.0), q(1.0, 9.0)].concat(); g.mesh(7, &pos, &[0, 2, 1, 0, 3, 2], &[1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0], (wx, wz), y);
        let mut worst = 0.0f32; let mut tot = 0.0f32; let mut air = 0; for k in 0..n { let cx = -20.0 + k as f32 * 14.0 / 60.0; let c = [(wx as f32) + cx, gy(wx + cx as f64, wz - 2.0) + 0.3, wz as f32 - 2.0, 1.0, 0.0, 2.2, 0.87, 14.0]; let t = Instant::now(); g.step(1.0 / 60.0, eye, &vp, 900.0, v3(0.0, 0.0, -1.0), [wind, 0.0, 0.5], if cars { &c } else { &[] }); let t = t.elapsed().as_secs_f32() * 1e3; worst = worst.max(t); tot += t;
            let a: Vec<f32> = g.ask.chunks_exact(2).flat_map(|c| [c[0] as f32, c[1] as f32, gy(c[0] as f64 * 3.90625, c[1] as f64 * 3.90625 - 20000.0)]).collect(); g.corners(&a); air = air.max(g.counts()[3]); }
        println!("  beds {} tiles {} sheets {} air {} (most {air}) waiting {} lying {} | drawn {:?} sheets drawn {:?} reach {:.1} | step {:.3} ms, worst {worst:.2}", g.counts()[0], g.counts()[1], g.counts()[2], g.counts()[3], g.counts()[4], g.counts()[5], [0, 1, 2].map(|r| g.rest[r].len() / 8), [0, 1, 2].map(|r| g.sheet[r].len() / 4), g.range(), tot / n as f32); g };
    println!("one almond, still air"); let g = run(&bed(0.0, 0.0, 0.0), false, 1.0, 600);
    // each lying leaf is on its ground: the slope, or the pavement over it
    let (mut lo, mut hi, mut pav, mut n) = (9.0f32, -9.0f32, 0, 0); for l in &g.rest { for q in l.chunks_exact(8) { let p = [q[0], q[1], q[2]].map(f32::from_bits); let (x, z) = (p[0] as f64 + g.org.0, p[2] as f64 + g.org.1); let on = x - wx > 1.0 && x - wx < 6.0; let h = p[1] - gy(x, z) - if on { 0.13 } else { 0.0 }; pav += on as u32; n += 1; lo = lo.min(h); hi = hi.max(h); } }
    println!("  over its own ground: {lo:.4} to {hi:.4} m, {pav} of {n} on the pavement"); assert!(n > 200 && pav > 50 && lo > -0.002 && hi < 0.06, "leaves off their ground");
    let h = run(&bed(0.0, 0.0, 0.0), false, 1.0, 600); assert!(h.rest == g.rest && h.air == g.air, "not the same twice");
    println!("a car past it"); let c = run(&bed(0.0, 0.0, 0.0), true, 1.0, 120); assert!(c.counts()[3] > 5, "the car moved nothing");
    println!("a storm"); run(&bed(0.0, 0.0, 0.0), false, 14.0, 600);
    println!("a heap"); run(&bed(0.0, 0.0, 0.25), false, 1.0, 600);
    println!("a wood of 4,000"); let many: Vec<f32> = (0..4000).flat_map(|k| bed((k % 63) as f32 * 6.0 - 190.0, (k / 63) as f32 * 6.0 - 190.0, 0.0)).collect(); let w = run(&many, true, 6.0, 900); assert!(w.rest.iter().map(|v| v.len() / 8).sum::<usize>() <= 6000 && w.counts()[3] <= 300);
    println!("taken away"); let mut w = w; w.beds(1, &[], wx, wz); w.step(0.016, eye, &vp, 900.0, v3(0.0, 0.0, -1.0), [1.0, 0.0, 0.5], &[]); println!("  {:?}", w.counts()); assert!(w.rest.iter().all(|v| v.is_empty()) && w.counts()[5] == 0);
}
