// A native test of street furniture coming loose: a car into a street light at a walking pace (it stands), then at 40
// km/h (it comes loose, the car carries on); into a bus shelter at 20 km/h (it stops the car) and at 45 (torn down). `cargo run --release --example breakaway`
use accra_phys::layout::*;
use accra_phys::Game;

fn set(g: &mut Game, i: usize, v: f32) { unsafe { *(g.input_ptr() as *mut f32).add(i) = v; } }

fn run(speed_kmh: f32, what: &str, prim: &[f32]) {
    let mut g = Game::new();
    // one model: a sedan (role, length, width, height, front axle, rear axle, radius, half track, the driver's seat)
    g.set_models(&[0.0, 4.518, 1.996, 1.449, 1.36, -1.24, 0.31, 0.745, 0.17, 0.55, -0.37, 1.0, 0.93, -1.45, 0.36, -0.8, 0.93, 1.379, 0.76]);
    // a flat chunk at the origin: a heightfield at 0, and the piece of furniture
    g.chunk_begin(1, 0.0, 0.0, true);
    let n = 65usize;
    g.chunk_heightfield(n as u32, n as u32, 7.8125, -250.0, 250.0, &vec![0.0; n * n]);
    g.chunk_prims(prim);
    g.chunk_end();
    // the car facing east (heading pi/2 clockwise from north), on its wheels
    let v = g.vehicle_spawn(0, 0.0, 0.2, 0.0, std::f32::consts::FRAC_PI_2);
    g.possess(v);
    let mut broke = None;
    let mut t = 0.0;
    for k in 0..(12.0 * 120.0) as usize {
        let sp = g.vehicle_speed(v) * 3.6;
        set(&mut g, IN_THROTTLE, if sp < speed_kmh { 1.0 } else { 0.0 });
        g.step(k % 2 == 0);
        let n = g.ev_len();
        let ev = unsafe { std::slice::from_raw_parts(g.ev_ptr(), n) };
        for e in ev.chunks_exact(EV_REC) {
            if e[0] == 1.0 && speed_kmh > 20.0 { println!("  hit at {t:.2}: force {:.0}, what {}, jolt {:.2}", e[2], e[3], e[7]); }
            if e[0] == 6.0 && broke.is_none() {
                broke = Some((t, e[6] * 3.6));
            }
        }
        g.ev_clear();
        t += 1.0 / 120.0;
        g.vehicle_pos(v);
        if g.scratch(0) > 60.0 { break; }
    }
    g.vehicle_pos(v);
    g.write();
    let out = unsafe { std::slice::from_raw_parts(g.out_ptr(), g.out_len()) };
    println!("{what} at {speed_kmh} km/h: {}; the car at x {:.1} m going {:.0} km/h; loose bodies {}",
        match broke { Some((t, s)) => format!("knocked loose at {t:.1} s (the car at {s:.0} km/h)"), None => "it stood".into() },
        g.scratch(0), g.vehicle_speed(v) * 3.6, out[S_NBOX]);
    if broke.is_none() { return; }
    // the light as it falls and lies: where its centre is and how far it turned in each second (it once spun on the road
    // like a fan's blade: props.rs crown)
    set(&mut g, IN_THROTTLE, 0.0);
    set(&mut g, IN_BRAKE, 1.0);
    let mut prev = [0.0f32, 0.0, 0.0, 1.0];
    let mut line = String::new();
    for k in 0..(12.0 * 120.0) as usize {
        // (braking to a stop, then letting go: held S would reverse it back into the light)
        if k == 360 { set(&mut g, IN_BRAKE, 0.0); }
        g.step(true);
        g.ev_clear();
        g.write();
        let out = unsafe { std::slice::from_raw_parts(g.out_ptr(), g.out_len()) };
        let q = [out[BOX_OFF + 3], out[BOX_OFF + 4], out[BOX_OFF + 5], out[BOX_OFF + 6]];
        // (turned over the whole second, not between two steps: a lying pole's contact jitter is no turn)
        if k % 120 == 119 {
            let d = (q[0] * prev[0] + q[1] * prev[1] + q[2] * prev[2] + q[3] * prev[3]).abs().min(1.0);
            let rate = 2.0 * d.acos() * 57.3;
            g.vehicle_pos(v);
            // (its up: 1 standing, 0 lying, -1 on its head)
            let up = 1.0 - 2.0 * (q[0] * q[0] + q[2] * q[2]);
            line += &format!(" {}s: at {:.1} {:.2} {:.1} up {:.2} {:.0} deg/s (car x {:.1} z {:.1});", (k + 1) / 120, out[BOX_OFF], out[BOX_OFF + 1], out[BOX_OFF + 2], up, rate, g.scratch(0), g.scratch(2));
            prev = q;
        }
    }
    println!("  the {what} after:{line}");
}

fn main() {
    // a street light 40 m east of the car's start (a capsule 8 m tall, radius 0.12: as src/gen/collide.ts makes one)
    let light = [1.0, 40.0, 0.0, 4.0, 0.12, 3.88, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0];
    run(12.0, "light", &light);
    run(40.0, "light", &light);
    // a bus shelter there, its road side to the north (heading 0), the car meeting its large end
    let shelter = [3.0, 42.0, 0.0, 1.31, 0.0, 0.0, 0.0, 0.0, 11.0, 0.0, 0.0, 0.0, 0.0, 0.0];
    run(20.0, "shelter", &shelter);
    run(45.0, "shelter", &shelter);
    // trees (type 40, as src/gen/collide.ts makes their trunks: a capsule to 4 m; scale, height 7 m): a young tree
    // (trunk 0.15 m) breaks at 40 km/h; a street tree (0.35 m) stops the car
    let young = [1.0, 42.0, 0.0, 2.0, 0.15, 1.85, 0.0, 0.0, 200.0, 0.0, 0.0, 0.0, 1.0, 7.0];
    run(40.0, "young tree", &young);
    let big = [1.0, 42.0, 0.0, 2.0, 0.35, 1.65, 0.0, 0.0, 200.0, 0.0, 0.0, 0.0, 1.6, 12.0];
    run(40.0, "street tree", &big);
}
