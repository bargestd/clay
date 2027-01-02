// What is done to the camera from outside it (src/camera_set.rs): what of driving, braking, landing and crashing is felt and what is not, and an area that stands the
// camera at a place, one that has it follow from farther off, and the camera given back. Stops with an error where one is not so. `cargo run --release --example camera`
use accra_phys::layout::*;
use accra_phys::Game;
use std::f32::consts::FRAC_PI_2;

fn set(g: &mut Game, i: usize, v: f32) { unsafe { *(g.input_ptr() as *mut f32).add(i) = v; } }
fn out(g: &Game, i: usize) -> f32 { unsafe { *g.out_ptr().add(i) } }
/// so many seconds; the most that was felt
fn run(g: &mut Game, secs: f32, throttle: f32, brake: f32) -> f32 {
    let mut most = 0.0f32;
    for _ in 0..(secs * 120.0) as usize {
        set(g, IN_THROTTLE, throttle);
        set(g, IN_BRAKE, brake);
        g.step(true);
        g.write();
        g.ev_clear();
        most = most.max(out(g, S_FELT));
    }
    most
}
fn check(what: &str, ok: bool, v: f32) { println!("{} {what}: {v:.2}", if ok { "ok  " } else { "BAD " }); if !ok { std::process::exit(1) } }

fn main() {
    let mut g = Game::new();
    g.set_models(&[0.0, 4.518, 1.996, 1.449, 1.36, -1.24, 0.31, 0.745, 0.17, 0.55, -0.37, 1.0, 0.93, -1.45, 0.36, -0.8, 0.93, 1.379, 0.76]);
    g.chunk_begin(1, 0.0, 0.0, true);
    let n = 65usize;
    g.chunk_heightfield(n as u32, n as u32, 7.8125, -250.0, 250.0, &vec![0.0; n * n]);
    g.chunk_prims(&[0.0, 120.5, 0.0, 1.5, 0.5, 10.0, 1.5, 0.0, 99.0, 0.0, 0.0, 0.0, 0.0, 0.0]);
    g.chunk_end();
    let v = g.vehicle_spawn(0, 0.0, 0.3, 0.0, FRAC_PI_2);
    g.possess(v);
    run(&mut g, 2.0, 0.0, 0.0);
    let f = run(&mut g, 3.5, 1.0, 0.0);
    check("pulling away is not felt", f == 0.0, f);
    let f = run(&mut g, 1.0, 0.0, 1.0);
    check("braking hard is not felt", f == 0.0, f);
    let f = run(&mut g, 9.0, 1.0, 0.0);
    check("a wall at speed is", f > 0.7, f);
    run(&mut g, 2.0, 0.0, 0.0);
    let f = run(&mut g, 1.0, 0.0, 0.0);
    check("and is over", f == 0.0, f);
    for (k, (up, lo, hi)) in [(0.15, 0.0, 0.0), (1.2, 0.2, 0.6), (3.0, 0.4, 0.9), (8.0, 0.7, 1.0)].into_iter().enumerate() {
        let v = g.vehicle_spawn(0, -60.0 + 12.0 * k as f64, 0.3 + up, 60.0, FRAC_PI_2);
        g.possess(v);
        let f = run(&mut g, 3.0, 0.0, 0.0);
        check(&format!("a car dropped {up} m"), (lo..=hi).contains(&f), f);
    }
    // ---- an area over x -10 .. 10 that stands the camera at (20, 6, 0), and one over 30 .. 50 that has it twice as far
    g.exit_vehicle(true);
    let sq = |x0: f64, x1: f64| [1.0, -5.0, 50.0, 0.0, 4.0, x0, -10.0, x1, -10.0, x1, 10.0, x0, 10.0];
    g.camera_areas(&[sq(-10.0, 10.0), sq(30.0, 50.0)].concat(), &[1.0, 0.0, 0.0, 0.0, 0.5, 0.2, 1.0, 20.0, 6.0, 0.0, 2.0, 1.0, 0.0, 15.0, 0.0, 0.5, 0.0, 0.0, 0.0, 0.0]);
    let eye = |g: &Game| [out(g, S_CAM) as f64, out(g, S_CAM + 1) as f64, out(g, S_CAM + 2) as f64];
    let v = g.vehicle_spawn(0, 80.0, 0.3, 0.0, FRAC_PI_2);
    g.possess(v);
    run(&mut g, 5.0, 0.0, 0.0);
    let behind = |g: &mut Game, v: i32| { g.vehicle_pos(v); g.scratch(0) - eye(g)[0] };
    let (plain, fov) = (behind(&mut g, v), out(&g, S_CAM + 7));
    let v = g.vehicle_spawn(0, 40.0, 0.3, 0.0, FRAC_PI_2);
    g.possess(v);
    run(&mut g, 4.0, 0.0, 0.0);
    let twice = behind(&mut g, v) / plain;
    check("twice as far back", (twice - 2.0).abs() < 0.15, twice as f32);
    check("and wider", (out(&g, S_CAM + 7) - fov - 15.0).abs() < 0.5, out(&g, S_CAM + 7) - fov);
    let v = g.vehicle_spawn(0, 0.0, 0.3, 0.0, FRAC_PI_2);
    g.possess(v);
    run(&mut g, 1.0, 0.0, 0.0);
    let e = eye(&g);
    check("stood where the area says", (e[0] - 20.0).abs() < 0.01 && (e[1] - 6.0).abs() < 0.01, e[0] as f32);
    check("and shaken by it", out(&g, S_SHAKES) > 0.4, out(&g, S_SHAKES));
    let cuts = out(&g, S_CUT);
    let v = g.vehicle_spawn(0, 80.0, 0.3, 30.0, FRAC_PI_2);
    g.possess(v);
    run(&mut g, 3.0, 0.0, 0.0);
    // (from where the car itself is: it may have rolled)
    let back = behind(&mut g, v);
    check("given back behind them, in one cut", (back - plain).abs() < 0.3 && out(&g, S_CUT) == cuts + 1.0, back as f32);
    check("and still", out(&g, S_SHAKES) == 0.0, out(&g, S_SHAKES));
}
