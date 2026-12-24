// cargo run --release --example cnex -- <out dir>: grows and bakes the crack tiles natively, timed, as raw RGBA
// (<kind>-WxH.rgba), with the same numbers the game's worker uses (src/render/crackNet.ts KINDS: keep the two the same)
use accra_cracks::{Net, Params};
use std::time::Instant;
fn main() {
    let out = std::env::args().nth(1).unwrap_or(".".into());
    let kinds: [(&str, Params); 4] = [
        ("fatigue", Params { w: 2048, h: 128, wrap_y: false, seed: 11, smin: 260.0, wav: 0.07, aniso: 1.5, lines: 1, line_amp: 7.0, spall: 0.12, junc: 0.25, attract: 0.3, max_cracks: 6000, mid: 0.15 }),
        ("block", Params { w: 640, h: 640, wrap_y: true, seed: 21, smin: 420.0, wav: 0.06, aniso: 1.2, lines: 1, line_amp: 36.0, spall: 0.08, junc: 0.15, attract: 0.3, max_cracks: 6000, mid: 0.15 }),
        ("yard", Params { w: 768, h: 768, wrap_y: true, seed: 31, smin: 72000.0, wav: 0.03, aniso: 1.0, lines: 1, line_amp: 12.0, spall: 0.02, junc: 0.08, attract: 0.3, max_cracks: 400, mid: 0.15 }),
        ("mud", Params { w: 512, h: 512, wrap_y: true, seed: 41, smin: 1000.0, wav: 0.08, aniso: 1.0, lines: 1, line_amp: 18.0, spall: 0.2, junc: 0.3, attract: 0.3, max_cracks: 6000, mid: 0.15 }),
    ];
    for (name, p) in kinds.iter() {
        let t0 = Instant::now();
        let mut net = Net::new(*p);
        net.start();
        let mut worst = 0f64;
        let mut slices = 0;
        loop {
            let s0 = Instant::now();
            let done = net.step(600_000);
            worst = worst.max(s0.elapsed().as_secs_f64() * 1e3);
            slices += 1;
            if done {
                break;
            }
        }
        let t1 = t0.elapsed();
        let px = net.bake();
        let t2 = t0.elapsed();
        std::fs::write(format!("{out}/{name}-{}x{}.rgba", p.w, p.h), &px).unwrap();
        println!("{name}: {} cracks, largest piece {}, grow {:.1} ms in {slices} slices (worst {worst:.1}), bake {:.1} ms", net.crack_count(), net.largest_piece(), t1.as_secs_f64() * 1e3, (t2 - t1).as_secs_f64() * 1e3);
    }
}
