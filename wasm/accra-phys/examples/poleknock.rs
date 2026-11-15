// A native test of utility poles struck by a car (lib.rs pole_hit): a sedan into a concrete pole and a timber one at
// speeds from 15 to 65 km/h (it stands, leans over by how much, or comes down), then two blows one after the other into
// one pole (the second leans it further, or brings it down), and the leant pole's chunk let go and come back (it stands
// leant again: a blow after leans it further). `cargo run --release --example poleknock`
use accra_phys::layout::*;
use accra_phys::Game;

fn set(g: &mut Game, i: usize, v: f32) { unsafe { *(g.input_ptr() as *mut f32).add(i) = v; } }

/// a city pole 100 m east of the car's start (room to reach 70 km/h), as src/gen/collide.ts makes one (a capsule 9 m tall, radius 0.15), its
/// variant's low bit timber
fn pole(timber: bool) -> [f32; 14] { [1.0, 100.0, 0.0, 4.5, 0.15, 4.35, 0.0, 0.0, 3.0, if timber { 1.0 } else { 0.0 }, 0.0, 0.0, 0.0, 0.0] }

fn world(prim: &[f32]) -> Game {
    let mut g = Game::new();
    // one model: a sedan (as examples/breakaway.rs)
    g.set_models(&[0.0, 4.518, 1.996, 1.449, 1.36, -1.24, 0.31, 0.745, 0.17, 0.55, -0.37, 1.0, 0.93, -1.45, 0.36, -0.8, 0.93, 1.379, 0.76]);
    chunk(&mut g, prim);
    g
}

fn chunk(g: &mut Game, prim: &[f32]) {
    g.chunk_begin(1, 0.0, 0.0, true);
    let n = 65usize;
    g.chunk_heightfield(n as u32, n as u32, 7.8125, -250.0, 250.0, &vec![0.0; n * n]);
    g.chunk_prims(prim);
    g.chunk_end();
}

/// where a car starts (east) to strike the pole at `kmh`: the run-up it needs and a little more
fn start(kmh: f32) -> f64 { let v = kmh / 3.6; 100.0 - (10.0 + 1.3 * v * v / (2.0 * 2.9)) as f64 }

/// what the blow did: (leant to degrees, came down, the car's speed after in km/h)
fn drive(g: &mut Game, v: i32, speed_kmh: f32) -> (Option<f32>, bool, f32) {
    let (mut lean, mut down) = (None, false);
    for k in 0..(25.0 * 120.0) as usize {
        let sp = g.vehicle_speed(v) * 3.6;
        set(g, IN_THROTTLE, if sp < speed_kmh { 1.0 } else { 0.0 });
        g.step(k % 2 == 0);
        let n = g.ev_len();
        let ev = unsafe { std::slice::from_raw_parts(g.ev_ptr(), n) };
        for e in ev.chunks_exact(EV_REC) {
            if e[0] == 14.0 { lean = Some(e[6].to_degrees()); }
            if e[0] == 6.0 { down = true; }
        }
        g.ev_clear();
        g.vehicle_pos(v);
        if g.scratch(0) > 120.0 || ((lean.is_some() || down) && k > 0 && g.vehicle_speed(v) < 0.3) { break; }
    }
    (lean, down, g.vehicle_speed(v) * 3.6)
}

fn say(r: (Option<f32>, bool, f32)) -> String {
    match r {
        (_, true, s) => format!("came down (the car on at {s:.0} km/h)"),
        (Some(a), false, s) => format!("leans {a:.1} deg (the car at {s:.0} km/h)"),
        (None, false, s) => format!("stood (the car at {s:.0} km/h)"),
    }
}

fn main() {
    for timber in [false, true] {
        for kmh in [15.0, 20.0, 25.0, 30.0, 40.0, 45.0, 50.0, 55.0, 60.0, 65.0] {
            let mut g = world(&pole(timber));
            let v = g.vehicle_spawn(0, start(kmh), 0.2, 0.0, std::f32::consts::FRAC_PI_2);
            g.possess(v);
            let r = drive(&mut g, v, kmh);
            println!("{} at {kmh} km/h: {}", if timber { "timber" } else { "concrete" }, say(r));
        }
    }
    // two blows into one timber pole: backed off and driven in again
    for (a, b) in [(30.0, 30.0), (35.0, 40.0)] {
        let mut g = world(&pole(true));
        let v = g.vehicle_spawn(0, start(a), 0.2, 0.0, std::f32::consts::FRAC_PI_2);
        g.possess(v);
        let r1 = drive(&mut g, v, a);
        // (another car from the start, the first out of the way)
        let w = again(&mut g, v, b);
        let r2 = drive(&mut g, w, b);
        println!("timber, {a} then {b} km/h: {}; then {}", say(r1), say(r2));
    }
    // a leant pole's chunk let go and come back: the next blow leans it further (it was remembered)
    {
        let mut g = world(&pole(true));
        let v = g.vehicle_spawn(0, start(25.0), 0.2, 0.0, std::f32::consts::FRAC_PI_2);
        g.possess(v);
        let r1 = drive(&mut g, v, 25.0);
        g.chunk_remove(1);
        chunk(&mut g, &pole(true));
        let w = again(&mut g, v, 25.0);
        let r2 = drive(&mut g, w, 25.0);
        println!("timber at 25 km/h: {}; its chunk let go and back, at 25 again: {}", say(r1), say(r2));
    }
}

/// the car `v` taken away and another put at its start for `kmh`, facing the pole, settled on its wheels
fn again(g: &mut Game, v: i32, kmh: f32) -> i32 {
    g.vehicle_remove(v as u32);
    let w = g.vehicle_spawn(0, start(kmh), 0.2, 0.0, std::f32::consts::FRAC_PI_2);
    g.possess(w);
    for _ in 0..120 { set(g, IN_THROTTLE, 0.0); g.step(true); g.ev_clear(); }
    w
}
