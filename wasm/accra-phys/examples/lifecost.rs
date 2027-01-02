// What a vehicle's condition (health.rs) costs: a step of the game with sixteen vehicles near, standing and with one of them driven round. The same
// build with the condition on and off (hl.on) a round each in turn, so that the machine's other work falls on both alike: medians and the best of 30 rounds of 600 steps each, after four to warm
// up. `cargo run --release --example lifecost`
use accra_phys::layout::*;
use accra_phys::{tune, Game};

fn set(g: &mut Game, i: usize, v: f32) { unsafe { *(g.input_ptr() as *mut f32).add(i) = v; } }

/// sixteen standing 6 to 8 m apart, and `row` more beside each other 0.8 m apart
fn stand(row: u32) -> (Game, i32) {
    let mut g = Game::new();
    g.set_models(&[0.0, 4.518, 1.996, 1.449, 1.36, -1.24, 0.31, 0.745, 0.17, 0.55, -0.37, 1.0, 0.93, -1.45, 0.36, -0.8, 0.93, 1.379, 0.76]);
    g.chunk_begin(1, 0.0, 0.0, true);
    g.chunk_heightfield(65, 65, 7.8125, -250.0, 250.0, &vec![0.0; 65 * 65]);
    g.chunk_end();
    for k in 0..16 - row { g.vehicle_spawn(0, 40.0 + (k % 4) as f64 * 6.0, 0.2, 40.0 + (k / 4) as f64 * 8.0, 0.0); }
    let mut first = -1;
    for k in 0..row { let v = g.vehicle_spawn(0, k as f64 * 2.8, 0.2, 0.0, 0.0); if k == 0 { first = v; } }
    for k in 0..240usize { g.step(k % 2 == 0); g.ev_clear(); }
    (g, first)
}

/// at rest, one on fire, and a row of five blown up: each stepped in turn, a round of 120 steps each
fn worse() {
    let (mut rest, _) = stand(1);
    let (mut fire, v) = stand(1);
    let mut t = [Vec::new(), Vec::new()];
    for round in 0..124 {
        // (another before its fuse runs out)
        if round % 40 == 0 { fire = stand(1).0; fire.service(v, 9, 60.0, 0.0); }
        for (i, g) in [&mut rest, &mut fire].into_iter().enumerate() {
            let a = std::time::Instant::now();
            for k in 0..120usize { g.step(k % 2 == 0); g.ev_clear(); }
            if round >= 4 { t[i].push(a.elapsed().as_secs_f64() * 1e6 / 120.0); }
        }
    }
    for v in &mut t { v.sort_by(f64::total_cmp); }
    println!("at rest {:.1} us a step (best {:.1}); one of them on fire {:.1} (best {:.1})", t[0][60], t[0][0], t[1][60], t[1][0]);
    // ---- the row: each step by itself, the best of eight the same (the same steps each time: nothing in it is by chance)
    let (mut best, mut blasts) = (vec![f64::MAX; 120 * 30], Vec::new());
    for turn in 0..8 {
        let (mut g, v) = stand(5);
        g.service(v, 7, 0.0, 0.0);
        for (k, b) in best.iter_mut().enumerate() {
            let a = std::time::Instant::now();
            g.step(k % 2 == 0);
            *b = b.min(a.elapsed().as_secs_f64() * 1e6);
            let e = unsafe { std::slice::from_raw_parts(g.ev_ptr(), g.ev_len()) };
            if turn == 0 { for e in e.chunks_exact(EV_REC) { if e[0] == 27.0 { blasts.push(k); } } }
            g.ev_clear();
        }
    }
    let mean = |r: std::ops::Range<usize>| best[r.clone()].iter().sum::<f64>() / r.len() as f64;
    let worst = best.iter().cloned().fold(0.0, f64::max);
    println!("a row of five: {} blasts at {:?} s; over the 12 s of it {:.1} us a step, the worst step {:.0} us (step {}), the steps of the blasts {:?} us; burnt out and still, {:.1} us a step",
        blasts.len(), blasts.iter().map(|b| (*b as f32 / 12.0).round() / 10.0).collect::<Vec<_>>(), mean(0..1440), worst, best.iter().position(|b| *b == worst).unwrap(), blasts.iter().map(|b| best[*b].round()).collect::<Vec<_>>(), mean(3000..3600));
}

fn main() {
    worse();
    for driven in [false, true] {
        let mut g = Game::new();
        g.set_models(&[0.0, 4.518, 1.996, 1.449, 1.36, -1.24, 0.31, 0.745, 0.17, 0.55, -0.37, 1.0, 0.93, -1.45, 0.36, -0.8, 0.93, 1.379, 0.76]);
        g.chunk_begin(1, 0.0, 0.0, true);
        g.chunk_heightfield(65, 65, 7.8125, -250.0, 250.0, &vec![0.0; 65 * 65]);
        g.chunk_end();
        for k in 0..16 { g.vehicle_spawn(0, 40.0 + (k % 4) as f64 * 6.0, 0.2, 40.0 + (k / 4) as f64 * 8.0, 0.0); }
        if driven { let v = g.vehicle_spawn(0, 0.0, 0.2, 0.0, 0.0); let v = if v < 0 { 0 } else { v }; g.possess(v); }
        let mut t = [Vec::new(), Vec::new()];
        for round in 0..64 {
            tune::set_tune(tune::T::HlOn as u32, if round % 2 == 0 { 1.0 } else { 0.0 });
            let a = std::time::Instant::now();
            for k in 0..600usize {
                set(&mut g, IN_THROTTLE, if driven { 0.35 } else { 0.0 });
                set(&mut g, IN_STEER, if driven { 1.0 } else { 0.0 });
                g.step(k % 2 == 0);
                g.ev_clear();
            }
            if round >= 4 { t[round % 2].push(a.elapsed().as_secs_f64() * 1e6 / 600.0); }
        }
        for v in &mut t { v.sort_by(f64::total_cmp); }
        println!("{}: on {:.1} us a step (best {:.1}), off {:.1} (best {:.1})", if driven { "16 near, one driven in a circle" } else { "16 near, standing" }, t[0][15], t[0][0], t[1][15], t[1][0]);
    }
}
