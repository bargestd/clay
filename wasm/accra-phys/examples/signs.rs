// A native test of a car driven into the street's signs (src/gen/collide.ts furniture, lib.rs knock_loose), as Kobina
// meets them in the city: a sedan held on a line east at 30, 60 and 90 km/h, the sign 25 m on, met square (on the
// car's centre line) and on a corner (0.75 m off it). For each: whether the sign came loose, the car's speed 1.5 s
// after, how far its heading turned, its fastest turn, and how far it tipped (roll or pitch); and with nothing there,
// to compare. A sign should give and let the car go on, barely turned; a billboard's leg is drawn where its collider
// stands. `cargo run --release --example signs`
use accra_phys::layout::*;
use accra_phys::Game;

fn set(g: &mut Game, i: usize, v: f32) { unsafe { *(g.input_ptr() as *mut f32).add(i) = v; } }
fn out(g: &Game, i: usize) -> f32 { unsafe { *g.out_ptr().add(i) } }

/// the car's heading (deg, from east, left +), roll and pitch (deg) from the snapshot's turn
fn turn(g: &Game) -> (f32, f32, f32) {
    let (x, y, z, w) = (out(g, VEH_OFF + 3), out(g, VEH_OFF + 4), out(g, VEH_OFF + 5), out(g, VEH_OFF + 6));
    let r = |vx: f32, vy: f32, vz: f32| {
        // q v q*
        let (tx, ty, tz) = (2.0 * (y * vz - z * vy), 2.0 * (z * vx - x * vz), 2.0 * (x * vy - y * vx));
        (vx + w * tx + (y * tz - z * ty), vy + w * ty + (z * tx - x * tz), vz + w * tz + (x * ty - y * tx))
    };
    let f = r(1.0, 0.0, 0.0);
    let s = r(0.0, 0.0, 1.0);
    ((-f.2).atan2(f.0).to_degrees(), s.1.asin().to_degrees(), f.1.asin().to_degrees())
}

/// a sign `rec` (PRIM_REC numbers, its place filled in) at 25 m east, `off` m north of the car's line, met at `kmh`
fn run(kmh: f32, off: f32, rec: Option<&[f32]>) -> String {
    let mut g = Game::new();
    g.set_models(&[0.0, 4.518, 1.996, 1.449, 1.36, -1.24, 0.31, 0.745, 0.17, 0.55, -0.37, 1.0, 0.93, -1.45, 0.36, -0.8, 0.93, 1.379, 0.76]);
    g.chunk_begin(1, 0.0, 0.0, true);
    let n = 65usize;
    g.chunk_heightfield(n as u32, n as u32, 7.8125, -250.0, 250.0, &vec![0.0; n * n]);
    if let Some(r) = rec {
        let mut p = r.to_vec();
        for k in (0..p.len()).step_by(14) {
            p[k + 1] += 25.0;
            p[k + 2] += off;
        }
        g.chunk_prims(&p);
    }
    g.chunk_end();
    // up to speed before the line's start (x -150), held on north = 0 until the sign
    let v = g.vehicle_spawn(0, -150.0, 0.0, 0.0, std::f32::consts::FRAC_PI_2);
    g.possess(v);
    let mut broke = false;
    let (mut t_hit, mut max_rate, mut tip) = (None::<usize>, 0.0f32, 0.0f32);
    let mut prev_yaw = 0.0;
    let mut speed_after = 0.0;
    let mut yaw_after = 0.0;
    for k in 0..(40.0 * 120.0) as usize {
        g.vehicle_pos(v);
        let x = g.scratch(0) as f32;
        let sp = g.vehicle_speed(v) * 3.6;
        // (the throttle held to the speed until the sign, then nothing pressed: what the car does by itself)
        let before = x < 25.0 - 3.0;
        set(&mut g, IN_THROTTLE, if before && sp < kmh { 1.0 } else { 0.0 });
        g.vehicle_velocity(v);
        let vn = -g.scratch(2) as f32;
        g.vehicle_pos(v);
        let north = -g.scratch(2) as f32;
        set(&mut g, IN_STEER, if before { (0.04 * north + 0.12 * vn).clamp(-0.3, 0.3) } else { 0.0 });
        g.step(k % 2 == 0);
        g.write();
        for e in unsafe { std::slice::from_raw_parts(g.ev_ptr(), g.ev_len()) }.chunks_exact(EV_REC) {
            if e[0] == 6.0 { broke = true; }
        }
        g.ev_clear();
        let (yaw, roll, pitch) = turn(&g);
        if t_hit.is_none() && x > 25.0 - 3.5 && !before {
            t_hit = Some(k);
        }
        // (unwrapped: across +-180 deg a step's turn is the short way round)
        let d = (yaw - prev_yaw + 540.0).rem_euclid(360.0) - 180.0;
        if let Some(t) = t_hit {
            max_rate = max_rate.max((d * 120.0).abs());
            yaw_after += d;
            tip = tip.max(roll.abs()).max(pitch.abs());
            if k == t + 180 {
                speed_after = sp;
                break;
            }
        }
        prev_yaw = yaw;
    }
    format!("{:>3} km/h, {:>4.2} m off: {:<11} 1.5 s on {:>5.1} km/h, turned {:>6.1} deg (fastest {:>5.0} deg/s), tipped {:>4.1} deg",
        kmh, off, if rec.is_none() { "(nothing)" } else if broke { "came loose," } else { "stood," }, speed_after, yaw_after, max_rate, tip)
}

fn main() {
    // (as src/gen/collide.ts and src/workers/game.worker.ts make them: kind, east, north, centre height, sizes, turn,
    // type, variant, heading; the boards face the car, west: their width runs north and south)
    let face = 1.5 * std::f32::consts::PI;
    let stop = [1.0, 0.0, 0.0, 1.3, 0.05, 1.25, 0.0, 0.0, 6.0, 0.0, 0.0, 0.0, 0.0, 0.0];
    let bill_l = [1.0, 0.0, 0.0, 4.1, 0.35, 3.75, 0.0, 0.0, 12.0, 0.0, 0.0, 0.0, 0.0, 0.0];
    let bill_m = [4.0, 0.0, 0.0, 3.1, 0.0, 0.0, 0.0, 0.0, 13.0, 0.0, face, 0.0, 0.0, 0.0];
    let board = [5.0, 0.0, 0.0, 1.645, 2.0, 2.1, 1.19, 0.0, 201.0, 5.0, face, 0.0, 0.0, 0.0];
    let mast = [1.0, 0.0, 0.0, 3.75, 0.17, 3.58, 0.0, 0.0, 201.0, 7.0, face, 0.0, 0.0, 0.0];
    let cases: [(&str, Option<&[f32]>, &[f32]); 6] = [
        ("nothing", None, &[0.0]),
        ("stop sign", Some(&stop[..]), &[0.0, 0.75]),
        ("large billboard (its mast)", Some(&bill_l[..]), &[0.0, 0.75]),
        ("medium billboard (between its legs, then a leg square and on a corner)", Some(&bill_m[..]), &[0.0, 2.0, 2.75]),
        ("direction board (between its posts, then a post)", Some(&board[..]), &[0.0, 1.36]),
        ("overhead board's mast", Some(&mast[..]), &[0.0, 0.75]),
    ];
    for (name, rec, offs) in cases {
        println!("{name}:");
        for kmh in [30.0, 60.0, 90.0] {
            for &off in offs {
                println!("  {}", run(kmh, off, rec));
            }
        }
    }
}
