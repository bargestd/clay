// The water the physics has (src/water): the sea told sixty times a second and run on to the physics' own steps, against the same sea told
// at the very moment asked for. In centimetres, by how far off the shore; then what a place, a telling and a step cost.
// `cargo run --release --example seacheck`
use accra_phys::water::sea::{Sea, *};
use accra_sea::waves::{COPIES, LAYER};

const N: usize = 128;
const LAYERS_N: usize = 4;

/// the sea at the time `t` of its own clock, `at` of the physics', as the page would tell it (the swell's, the surf's and the wind's clocks each at its own pace)
pub fn tell(s: &mut Sea, at: f64, t: f64, kind: u8, tide: f64) { tell_with(s, at, t, kind, tide, &|_, _| {}) }
fn tell_with(s: &mut Sea, at: f64, t: f64, kind: u8, tide: f64, more: &dyn Fn(&mut Sea, f64)) {
    let i = &mut s.inbox;
    i[KIND] = kind as f64;
    i[AT] = at;
    i[TIDE] = tide;
    i[LIFT] = if kind == SHEET { 0.36 } else { 0.0 };
    let v = [1.0, 1200.0 + t, tide, 0.0, -60.0, 1.0, -1.0, -1.0];
    i[SURF..SURF + 8].copy_from_slice(&v);
    let w = [0.94, 0.34, 1.0 / 107.0, 0.1, 1.0, (30.0 + t) % 240.0];
    i[WIND..WIND + 6].copy_from_slice(&w);
    let o = OPEN + 3;
    (i[OPEN], i[OPEN + 1], i[OPEN + 2]) = (LAYERS_N as f64, 0.0, 0.0);
    for k in 0..COPIES {
        let p = [0.13 + k as f64 * 0.21 - t * 0.011 * (k as f64 + 1.0), 0.71 - k as f64 * 0.13 + t * 0.007 * k as f64, 1.0 / 5f64.sqrt(), 0.0];
        i[o + k * 4..o + k * 4 + 4].copy_from_slice(&p);
    }
    for k in 0..LAYERS_N {
        let (a, tile) = (0.4 + k as f64 * 0.7, [160.0, 73.0, 31.0, 13.0][k]);
        let l = [a.cos(), a.sin(), 1.0 / tile, [0.45, 0.22, 0.09, 0.03][k], 0.3 - t * (9.81 * tile / 8.0 / 6.283f64).sqrt() / tile, 0.6];
        i[o + COPIES * 4 + k * LAYER..o + COPIES * 4 + (k + 1) * LAYER].copy_from_slice(&l);
    }
    i[INLAND] = 0.0;
    i[BLOCK_N] = 0.0;
    more(s, t);
    s.told();
}
fn sea() -> Sea {
    let mut s = Sea::new();
    noises(&mut s);
    // (the shore along z = 0, the sea to the north of it: more than 0 on land)
    let d: Vec<f32> = (0..200 * 200).map(|q| ((q / 200) as f32 + 0.5) * 2.0 - 350.0).collect();
    s.shore.floats(-200.0, -350.0, 2.0, 200, &d);
    s.calm.floats(-200.0, -350.0, 2.0, 200, &vec![0.0; 200 * 200]);
    s
}
pub fn noises(s: &mut Sea) {
    // (a noise with some length to it: sums of sines, so that a scrolled copy is smooth)
    for k in 0..COPIES {
        let h: Vec<f32> = (0..N * N).map(|q| {
            let (x, y) = ((q % N) as f32 / N as f32 * 6.2832, (q / N) as f32 / N as f32 * 6.2832);
            (1..9).map(|m| ((m as f32 * x + (m * 3 % 7) as f32 * y + (k * m) as f32).sin()) / m as f32).sum::<f32>() * 0.5
        }).collect();
        s.noise(k, N, &h);
    }
}

/// the water where it is drawn: what stands at a place is carried sideways, and there the physics has to have it (centimetres)
fn leaning(time: &dyn Fn(usize, &mut dyn FnMut(usize)) -> f64) {
    let mut s = sea();
    let row = |a: f64| 6.2832 / a;
    // (as the game's: eight waves to a tile, each layer's waves 0.6 of the one's before, 0.3 m in all)
    for k in 0..COPIES {
        let h: Vec<f32> = (0..N * N).map(|q| {
            let (x, y) = ((q % N) as f32 / N as f32 * 6.2832, (q / N) as f32 / N as f32 * 6.2832);
            (5..13).map(|m| (m as f32 * x + ((m * 3 + k as i32) % 5 - 2) as f32 * y + (k as i32 * m) as f32).sin()).sum::<f32>() * 0.5
        }).collect();
        s.noise(k, N, &h);
    }
    let layers = |s: &mut Sea, t: f64| {
        let o = OPEN + 3 + COPIES * 4;
        s.inbox[OPEN] = 8.0;
        for k in 0..8 {
            let (a, long): (f64, f64) = (0.6 + [0.0, 0.5, -0.5, 0.25, -0.25, 0.8, -0.8, 0.1][k] * 0.7, 22.0 * 0.68f64.powi(k as i32));
            let l = [a.cos(), a.sin(), 1.0 / (8.0 * long), 0.3 * 0.733 * 0.68f64.powi(k as i32), 0.3 + 0.17 * k as f64 - t * (9.81 * long / 6.283f64).sqrt() / (8.0 * long), 0.6];
            s.inbox[o + k * LAYER..o + (k + 1) * LAYER].copy_from_slice(&l);
        }
    };
    for on in [false, true] {
        for k in 0..8 { tell_with(&mut s, 100.0 + k as f64 / 60.0, 100.0 + k as f64 / 60.0, WAVES, 0.3, &layers); }
        s.side.lean = accra_phys::water::sideways::Lean { chop: 1.5, x: 0.4, z: 0.3, amp: 1.0 / 0.3, k: row(22.0) };
        for (from, to) in [(4.0, 20.0), (20.0, 60.0), (60.0, 150.0), (150.0, 340.0)] {
            let (mut all, mut worst, mut far, mut n) = (0.0f64, 0.0f64, 0.0f64, 0);
            for q in 0..4000u32 {
                let r = |k: u32| (((q * 7919 + k * 15485863).wrapping_mul(0x9e37_79b1) >> 8) & 0xffff) as f64 / 65536.0;
                if q % 40 == 0 { tell_with(&mut s, 101.0 + q as f64 / 60.0, 101.0 + q as f64 / 60.0, WAVES, 0.3, &layers); }
                let (x, z) = (r(1) * 300.0 - 150.0, -(from + r(2) * (to - from)));
                let Some(d) = s.drawn(x, z) else { println!("nothing is known of how they lean"); return };
                let lean = s.side.lean;
                if !on { s.side.lean.chop = 0.0; }
                let y = s.place(d[0], d[1]).level;
                s.side.lean = lean;
                (all, worst, far, n) = (all + (y - d[2]).powi(2), worst.max((y - d[2]).abs()), far.max((d[0] - x).hypot(d[1] - z)), n + 1);
            }
            println!("  {} {from:.0} to {to:.0} m out: {:.1} cm off what is drawn (most {:.1}); carried up to {far:.2} m", if on { "leaning" } else { "upright" }, (all / n as f64).sqrt() * 100.0, worst * 100.0);
        }
    }
    let at = |q: usize| ((q % 40) as f64 * 0.25 + (q / 400) as f64 * 7.0 % 90.0, -60.0 - (q % 400 / 40) as f64 * 0.3);
    let mut sum = 0.0;
    let all = time(40000, &mut |q| { if q % 400 == 0 { s.side.fresh(); } let (x, z) = at(q); sum += s.place(x, z).level; });
    s.side.lean.chop = 0.0;
    let was = time(40000, &mut |q| { let (x, z) = at(q); sum += s.place(x, z).level; });
    println!("  a place: {was:.2} us upright, {all:.2} leaning (400 round a boat a step) {}", if sum > 1e9 { "!" } else { "" });
}

fn main() {
    let time = |n: usize, f: &mut dyn FnMut(usize)| {
        let t = std::time::Instant::now();
        for k in 0..n { f(k); }
        t.elapsed().as_secs_f64() * 1e6 / n as f64
    };
    leaning(&time);
    for (kind, name) in [(WAVES, "the waves (High, Ultra)"), (SHEET, "the sheet (Low, Medium)")] {
        let (mut a, mut b) = (sea(), sea());
        println!("{name}");
        for (fps, uneven) in [(60.0, 0.0), (60.0, 0.003), (30.0, 0.003)] {
            let bands = [(4.0, 20.0), (20.0, 60.0), (60.0, 150.0), (150.0, 340.0)];
            let mut worst = [(0.0f64, 0.0f64, 0usize, 0.0f64); 4];
            let mut told = -1.0;
            for step in 0..1200 {
                let t = step as f64 / 120.0;
                // (the page tells of the frame it has just drawn, one frame late; and the two clocks do not agree on when that was, by up to 3 ms)
                let frame = (t * fps).floor() / fps - 1.0 / fps;
                let off = (frame * 977.0).sin() * uneven;
                if frame > told { tell(&mut a, frame + off, frame, kind, 0.3); told = frame; }
                a.go(t);
                if step < 30 || step % 7 != 0 { continue; }
                tell(&mut b, t, t, kind, 0.3);
                for q in 0..160 {
                    let r = |k: u32| (((q as u32 * 7919 + step as u32 * 104729 + k * 15485863).wrapping_mul(0x9e37_79b1) >> 8) & 0xffff) as f64 / 65536.0;
                    let (x, off) = (r(1) * 300.0 - 150.0, 4.0 + r(2) * r(2) * 330.0);
                    let (p, w) = (a.place(x, -off), b.place(x, -off));
                    let Some(k) = bands.iter().position(|v| off >= v.0 && off < v.1) else { continue };
                    let e = (p.level - w.level).abs() * 100.0;
                    worst[k] = (worst[k].0.max(e), worst[k].1 + e * e, worst[k].2 + 1, worst[k].3.max((w.level - 0.3).abs()));
                }
            }
            for (k, v) in bands.iter().enumerate() {
                let w = worst[k];
                println!("  told at {fps} a second, clocks {:.0} ms apart, {:3} to {:3} m off: worst {:5.2} cm, usual {:5.2} cm, waves up to {:.2} m ({} places)", uneven * 1e3, v.0, v.1, w.0, (w.1 / w.2 as f64).sqrt(), w.3, w.2);
            }
        }
        tell(&mut a, 20.0, 20.0, kind, 0.3);
        let mut sum = 0.0;
        let place = time(200_000, &mut |k| sum += a.place((k % 300) as f64 - 150.0, -4.0 - (k % 97) as f64).level);
        let step = time(2_000, &mut |k| a.go(20.0 + (k % 24) as f64 / 120.0));
        let telling = time(2_000, &mut |k| tell(&mut b, 30.0 + k as f64 / 60.0, 30.0 + k as f64 / 60.0, kind, 0.3));
        let tide = time(400, &mut |k| tell(&mut b, 90.0 + k as f64 / 60.0, 90.0 + k as f64 / 60.0, kind, 0.3 + k as f64 * 0.002));
        let mut worst = 0.0f64;
        for k in 0..400 { worst = worst.max(time(1, &mut |_| tell(&mut b, 100.0 + k as f64 / 60.0, 100.0 + k as f64 / 60.0, kind, 1.1 + k as f64 * 0.002))); }
        println!("  a place {place:.2} us, a step {step:.1} us, a telling {telling:.1} us, with the tide moving {tide:.1} us (worst {worst:.0} us) [{sum:.0}]");
    }
    println!("tables from nothing: {:.0} us", time(5, &mut |_| { let mut s = Sea::new(); tell(&mut s, 0.0, 0.0, SHEET, 0.3); }));
}
