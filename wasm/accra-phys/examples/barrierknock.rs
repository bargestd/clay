// A native test of the median barriers and guard rails struck by a car (lib.rs rail_hit, jersey_hit): a sedan into a
// steel guard rail at angles and speeds (how far it bends, the car's speed and heading after, whether it got through),
// and into a line of jersey units (whether a unit is shoved off its line, how far it went, the car after).
// `cargo run --release --example barrierknock`
use accra_phys::layout::*;
use accra_phys::Game;

fn set(g: &mut Game, i: usize, v: f32) { unsafe { *(g.input_ptr() as *mut f32).add(i) = v; } }

/// the line the barriers stand on: 5 m north of the car's lane, from 40 m to 200 m east
const LINE_N: f32 = 5.0;

/// a guard rail along the line as src/gen/collide.ts barrierPrims makes one: spans of 2 m, capsules 0.62 m thick lying
/// along it, their top at the beam's (0.75 m: beams on both faces)
fn rail() -> Vec<f32> {
    let mut r = Vec::new();
    let mut x = 40.0;
    while x < 200.0 {
        r.extend_from_slice(&[7.0, x + 1.0, LINE_N, 0.75 - 0.31, 1.0 - 0.31, 0.31, 0.0, 0.0, 43.0, 0.0, std::f32::consts::FRAC_PI_2, 0.0, 0.0, 0.0]);
        x += 2.0;
    }
    r
}

/// the same spans as a plain wall (no type a blow does anything to)
fn wall() -> Vec<f32> {
    let mut r = rail();
    for p in r.chunks_exact_mut(14) { p[8] = 200.0; }
    r
}

/// a line of jersey units, 3.8 m each, a centimetre apart
fn jersey() -> Vec<f32> {
    let mut r = Vec::new();
    let mut x = 40.0;
    while x < 200.0 {
        r.extend_from_slice(&[6.0, x + 1.9, LINE_N, 0.0, 1.895, 0.81, 0.0, 0.0, 42.0, 0.0, std::f32::consts::FRAC_PI_2, 0.0, 0.0, 0.0]);
        x += 3.8;
    }
    r
}

fn world(prim: &[f32]) -> Game {
    let mut g = Game::new();
    // one model: a sedan (as examples/breakaway.rs)
    g.set_models(&[0.0, 4.518, 1.996, 1.449, 1.36, -1.24, 0.31, 0.745, 0.17, 0.55, -0.37, 1.0, 0.93, -1.45, 0.36, -0.8, 0.93, 1.379, 0.76]);
    g.chunk_begin(1, 0.0, 0.0, true);
    let n = 65usize;
    g.chunk_heightfield(n as u32, n as u32, 7.8125, -250.0, 250.0, &vec![0.0; n * n]);
    g.chunk_prims(prim);
    g.chunk_end();
    g
}

struct Out { bend: f32, shoved: bool, speed: f32, s03: f32, along: f32, through: bool, north: f32 }

/// a car run up to `kmh` and into the line at `deg` degrees (0 along it, 90 straight at it), striking it about 120 m east
fn drive(prim: &[f32], kmh: f32, deg: f32) -> Out {
    let mut g = world(prim);
    let a = deg.to_radians();
    let v = kmh / 3.6;
    let run = 12.0 + 1.3 * v * v / (2.0 * 2.9);
    // (from where a straight run of `run` m at this angle meets the line 120 m east, the car's middle half its width short)
    let (e0, n0) = (120.0 - run * a.cos(), LINE_N - 1.4 - run * a.sin());
    let car = g.vehicle_spawn(0, e0 as f64, 0.2, -n0 as f64, std::f32::consts::FRAC_PI_2 - a);
    g.possess(car);
    let (mut bend, mut shoved, mut hit) = (0.0f32, false, false);
    let (mut after, mut s03, mut along) = (0, 0.0f32, 0.0f32);
    for k in 0..(20.0 * 120.0) as usize {
        let sp = g.vehicle_speed(car) * 3.6;
        set(&mut g, IN_THROTTLE, if !hit && sp < kmh { 1.0 } else { 0.0 });
        g.step(k % 2 == 0);
        let n = g.ev_len();
        let ev = unsafe { std::slice::from_raw_parts(g.ev_ptr(), n) };
        for e in ev.chunks_exact(EV_REC) {
            if e[0] == 1.0 { hit = true; }
            if e[0] == 15.0 { bend = bend.max(e[6]); }
            if e[0] == 6.0 && e[1] == 42.0 { shoved = true; }
        }
        g.ev_clear();
        if hit { after += 1; }
        // (0.3 s after the first contact: its speed along the ground, and along the line, east)
        if after == 36 {
            g.vehicle_velocity(car);
            let (vx, vz) = (g.scratch(0) as f32, g.scratch(2) as f32);
            s03 = (vx * vx + vz * vz).sqrt() * 3.6;
            along = vx * 3.6;
        }
        if after > 120 { break; }
    }
    g.vehicle_pos(car);
    let north = -g.scratch(2) as f32;
    g.vehicle_velocity(car);
    let speed = ((g.scratch(0) * g.scratch(0) + g.scratch(2) * g.scratch(2)).sqrt() * 3.6) as f32;
    Out { bend, shoved, speed, s03, along, through: north > LINE_N + 0.5, north }
}

fn main() {
    if std::env::args().any(|a| a == "--bench") { bench(); return; }
    println!("steel guard rail (a sedan of 1,300 kg):");
    for (kmh, deg) in [(30.0, 15.0), (50.0, 20.0), (80.0, 20.0), (100.0, 25.0), (100.0, 60.0), (30.0, 90.0)] {
        let o = drive(&rail(), kmh, deg);
        println!("  {kmh} km/h at {deg} deg: bent {:.2} m; 0.3 s after {:.0} km/h ({:.0} along the rail), 1 s after {:.0} km/h; {} ({:.1} m north)", o.bend, o.s03, o.along, o.speed,
            if o.through { "through it" } else { "held" }, o.north);
        let w = drive(&wall(), kmh, deg);
        println!("     the same into a plain wall: 0.3 s after {:.0} km/h ({:.0} along), 1 s after {:.0} km/h", w.s03, w.along, w.speed);
    }
    println!("jersey units (2 t each):");
    for (kmh, deg) in [(25.0, 90.0), (35.0, 90.0), (50.0, 90.0), (60.0, 20.0), (100.0, 20.0), (120.0, 25.0)] {
        let o = drive(&jersey(), kmh, deg);
        println!("  {kmh} km/h at {deg} deg: {}; 0.3 s after {:.0} km/h ({:.0} along the line), 1 s after {:.0} km/h; {} ({:.1} m north)", if o.shoved { "a unit shoved off its line" } else { "stood" },
            o.s03, o.along, o.speed, if o.through { "through the line" } else { "held" }, o.north);
    }
}

/// what the barriers cost the physics: a chunk of 500 m with a median's worth of them (250 rail spans and 130 jersey
/// units, about what the N1's busiest chunk holds) against none: the chunk's colliders made, and a step with a car
/// driving along beside them (`cargo run --release --example barrierknock -- --bench`)
#[allow(dead_code)]
pub fn bench() {
    use std::time::Instant;
    let mut prim = Vec::new();
    for k in 0..250 { let x = -240.0 + k as f32 * 2.0; prim.extend_from_slice(&[7.0, x, LINE_N, 0.44, 0.69, 0.31, 0.0, 0.0, 43.0, 0.0, 1.5708, 0.0, 0.0, 0.0]); }
    for k in 0..130 { let x = -240.0 + k as f32 * 3.8; prim.extend_from_slice(&[6.0, x, -LINE_N, 0.0, 1.895, 0.81, 0.0, 0.0, 42.0, 0.0, 1.5708, 0.0, 0.0, 0.0]); }
    for (name, p) in [("none", Vec::new()), ("250 rail spans + 130 jersey units", prim)] {
        let mut best_make = f64::MAX;
        let mut best_step = f64::MAX;
        for _ in 0..5 {
            let mut g = Game::new();
            g.set_models(&[0.0, 4.518, 1.996, 1.449, 1.36, -1.24, 0.31, 0.745, 0.17, 0.55, -0.37, 1.0, 0.93, -1.45, 0.36, -0.8, 0.93, 1.379, 0.76]);
            let t0 = Instant::now();
            g.chunk_begin(1, 0.0, 0.0, true);
            let n = 65usize;
            g.chunk_heightfield(n as u32, n as u32, 7.8125, -250.0, 250.0, &vec![0.0; n * n]);
            g.chunk_prims(&p);
            g.chunk_end();
            best_make = best_make.min(t0.elapsed().as_secs_f64() * 1000.0);
            let car = g.vehicle_spawn(0, -200.0, 0.2, 0.0, std::f32::consts::FRAC_PI_2);
            g.possess(car);
            for k in 0..240 { set(&mut g, IN_THROTTLE, 1.0); g.step(k % 2 == 0); g.ev_clear(); }
            let t1 = Instant::now();
            for k in 0..600 { set(&mut g, IN_THROTTLE, 1.0); g.step(k % 2 == 0); g.ev_clear(); }
            best_step = best_step.min(t1.elapsed().as_secs_f64() * 1000.0 / 600.0);
        }
        println!("  {name}: chunk made in {best_make:.2} ms, a step {best_step:.3} ms (best of 5)");
    }
}
