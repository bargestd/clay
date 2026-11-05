// A native test of the drift (the drift's key, veh.driftKey: S, held with the wheel turned at speed, vehicle.rs) and of
// how hard the tyres slide
// (their skid, for the marks, smoke and screech: src/game/tyres.ts): a car at 60 km/h on the flat, then S and the wheel
// to the left; how far its tail swings out (the slide's angle to its heading), its yaw rate, the speed it keeps, the
// rear tyres' skid; then S let go: the grip back. And for comparison the handbrake with the wheel turned (not the
// drift's key: the brakes), S alone (braking), plain cornering at the limit, and the soft ground under it (the
// heightfield off the road; a road across it).
// `cargo run --release --example drift`
use accra_phys::layout::*;
use accra_phys::Game;

fn set(g: &mut Game, i: usize, v: f32) { unsafe { *(g.input_ptr() as *mut f32).add(i) = v; } }
fn out(g: &Game, i: usize) -> f32 { unsafe { *g.out_ptr().add(i) } }

fn world() -> Game {
    let mut g = Game::new();
    g.set_models(&[0.0, 4.518, 1.996, 1.449, 1.36, -1.24, 0.31, 0.745, 0.17, 0.55, -0.37, 1.0, 0.93, -1.45, 0.36, -0.8, 0.93, 1.379, 0.76]);
    g.chunk_begin(1, 0.0, 0.0, true);
    let n = 65usize;
    g.chunk_heightfield(n as u32, n as u32, 7.8125, -250.0, 250.0, &vec![0.0; n * n]);
    // a carriageway along north = 0 from east -200 to 200, 5 m each side of its middle (statics.rs ROAD_REC)
    g.chunk_roads(&[-200.0, 0.0, 200.0, 0.0, 5.0, 2.0]);
    g.chunk_end();
    g
}

/// up to 60 km/h east, then `secs` of the inputs given; prints what the car did
fn run(label: &str, brake: f32, hand: f32, steer: f32, secs: f32) {
    let mut g = world();
    let v = g.vehicle_spawn(0, -150.0, 0.0, 0.0, std::f32::consts::FRAC_PI_2);
    g.possess(v);
    let mut k = 0usize;
    while g.vehicle_speed(v) * 3.6 < 60.0 && k < 2400 {
        set(&mut g, IN_THROTTLE, 1.0);
        g.step(k % 2 == 0);
        k += 1;
    }
    set(&mut g, IN_THROTTLE, 0.0);
    let (mut slide_max, mut yaw_max, mut skid_max, mut drift_max) = (0.0f32, 0.0f32, 0.0f32, 0.0f32);
    for k in 0..(secs * 120.0) as usize {
        set(&mut g, IN_BRAKE, brake);
        set(&mut g, IN_HANDBRAKE, hand);
        set(&mut g, IN_STEER, steer);
        g.step(k % 2 == 0);
        g.write();
        let o = VEH_OFF;
        let (qx, qy, qz, qw) = (out(&g, o + 3), out(&g, o + 4), out(&g, o + 5), out(&g, o + 6));
        let (fx, fz) = (1.0 - 2.0 * (qy * qy + qz * qz), 2.0 * (qx * qz - qw * qy));
        g.vehicle_velocity(v);
        let (vx, vz) = (g.scratch(0) as f32, g.scratch(2) as f32);
        let sp = (vx * vx + vz * vz).sqrt();
        if sp > 2.0 {
            let c = ((fx * vx + fz * vz) / sp / (fx * fx + fz * fz).sqrt()).clamp(-1.0, 1.0);
            slide_max = slide_max.max(c.acos().to_degrees());
        }
        if std::env::var_os("TRACE").is_some() && k % 24 == 0 && sp > 0.5 {
            let c = ((fx * vx + fz * vz) / sp / (fx * fx + fz * fz).sqrt()).clamp(-1.0, 1.0);
            g.vehicle_velocity(v);
            println!("  t {:.1}: {:.0} km/h, slide {:.0} deg, drift {:.2}, yaw rate {:.2}", k as f32 / 120.0, sp * 3.6, c.acos().to_degrees(), out(&g, o + 30), 0.0);
        }
        skid_max = skid_max.max(out(&g, o + 27).max(out(&g, o + 28)));
        drift_max = drift_max.max(out(&g, o + 30));
        let _ = &mut yaw_max;
    }
    g.vehicle_velocity(v);
    let sp = (g.scratch(0).powi(2) + g.scratch(2).powi(2)).sqrt() * 3.6;
    g.write();
    let soft = out(&g, VEH_OFF + 29) as u32;
    g.vehicle_pos(v);
    println!("{label}: slid up to {slide_max:.0} deg off its heading; rear tyres' skid up to {skid_max:.2}; drift {drift_max:.2}; {sp:.0} km/h after {secs} s; \
              at north {:.1} (the road 5 m each side), wheels on soft ground {:04b}, on something {:04b}", -g.scratch(2), soft & 15, soft >> 4);
}

fn main() {
    run("S and the wheel left at 60 km/h, 2 s", 1.0, 0.0, -1.0, 2.0);
    run("S and the wheel left at 60 km/h, 1 s, then let go", 1.0, 0.0, -1.0, 1.0);
    run("the handbrake and the wheel left at 60 km/h (its brakes, not the drift's key), 2 s", 0.0, 1.0, -1.0, 2.0);
    run("S alone at 60 km/h (the brakes), 2 s", 1.0, 0.0, 0.0, 2.0);
    run("the wheel left alone at 60 km/h, 2 s", 0.0, 0.0, -1.0, 2.0);
    run("nothing, 1 s (on the road)", 0.0, 0.0, 0.0, 1.0);
}
