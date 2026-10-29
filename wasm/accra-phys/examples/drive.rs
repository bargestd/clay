// A native test drive of the vehicle model on flat ground: settling, acceleration, braking, cornering, a kerb, the
// handbrake and the motorbike's lean. `cargo run --release --example drive`
use accra_phys::vehicle::{Drive, Vehicle};
use accra_phys::world::{groups, Phys, DT, G_ALL, G_GROUND};
use rapier3d::prelude::*;
use std::time::Instant;

fn world() -> Phys {
    let mut ph = Phys::new();
    ph.w.colliders.insert(
        ColliderBuilder::cuboid(3000.0, 1.0, 3000.0).translation(Vector::new(0.0, -1.0, 0.0)).friction(1.0).collision_groups(groups(G_GROUND, G_ALL)).build(),
    );
    ph
}

fn run(ph: &mut Phys, v: &mut Vehicle, d: Drive, secs: f32) {
    v.drive = d;
    for _ in 0..(secs / DT) as usize {
        v.step(ph);
        ph.step();
    }
}

fn pos(ph: &Phys, v: &Vehicle) -> Vector { ph.w.bodies[v.body].translation() }

fn sedan(ph: &mut Phys, at: Vector, yaw: f32) -> Vehicle {
    Vehicle::new(ph, 0, 0, 4.518, 1.996, 1.449, 1.36, -1.24, 0.31, 0.745, at, yaw, Some(&[0.93, -1.45, 0.36, -0.8, 0.93, 1.379, 0.76]))
}

fn main() {
    // settle
    let mut ph = world();
    let mut v = sedan(&mut ph, Vector::new(0.0, 0.3, 0.0), 0.0);
    run(&mut ph, &mut v, Drive::default(), 2.0);
    println!("settled: origin y {:.3} m (0 = the model on the ground), wheel drops {:?}", pos(&ph, &v).y,
        v.wheels.iter().take(4).map(|w| (w.drop * 1000.0).round() / 1000.0).collect::<Vec<_>>());

    // parked on a 4% camber with nothing pressed: it holds
    let mut ph2 = Phys::new();
    let tilt = Rotation::from_rotation_x(0.04f32.atan());
    ph2.w.colliders.insert(ColliderBuilder::cuboid(300.0, 1.0, 300.0).position(Pose::from_parts(Vector::new(0.0, -1.0, 0.0), tilt)).friction(1.0)
        .collision_groups(groups(G_GROUND, G_ALL)).build());
    let mut p = sedan(&mut ph2, Vector::new(0.0, 0.4, 0.0), 0.0);
    run(&mut ph2, &mut p, Drive::default(), 2.0);
    let a = pos(&ph2, &p);
    run(&mut ph2, &mut p, Drive::default(), 10.0);
    let m = pos(&ph2, &p) - a;
    println!("parked on a 4% slope, nothing pressed: moved {:.3} m in 10 s ({:.3} of it forwards, speed {:.4} m/s)", m.length(),
        m.dot(ph2.w.bodies[p.body].rotation() * Vector::X), p.speed);

    // acceleration
    let mut t = 0.0;
    let mut t100 = None;
    let mut t60 = None;
    v.drive = Drive { throttle: 1.0, ..Drive::default() };
    let t0 = Instant::now();
    let mut steps = 0;
    while t < 30.0 {
        v.step(&mut ph);
        ph.step();
        steps += 1;
        t += DT;
        let kmh = v.speed * 3.6;
        if t60.is_none() && kmh >= 60.0 { t60 = Some(t); }
        if t100.is_none() && kmh >= 100.0 { t100 = Some(t); }
        if (t * 120.0).round() as i32 % 600 == 0 { println!("  t {:4.1} s  {:5.1} km/h  gear {}  rpm {:5.0}", t, kmh, v.gear, v.rpm); }
    }
    let us = t0.elapsed().as_secs_f64() * 1e6 / steps as f64;
    println!("0-60 {:.1} s, 0-100 {:.1} s, after 30 s {:.0} km/h (native step with one car {:.1} us)", t60.unwrap_or(-1.0), t100.unwrap_or(-1.0), v.speed * 3.6, us);

    // off the throttle at 100: how far until 50, in gear
    let mut ph3 = world();
    let mut c = sedan(&mut ph3, Vector::new(0.0, 0.3, 0.0), 0.0);
    run(&mut ph3, &mut c, Drive::default(), 1.0);
    c.drive = Drive { throttle: 1.0, ..Drive::default() };
    while c.speed * 3.6 < 100.0 { c.step(&mut ph3); ph3.step(); }
    let (x0, mut t) = (pos(&ph3, &c).x, 0.0);
    c.drive = Drive::default();
    while c.speed * 3.6 > 50.0 && t < 60.0 { c.step(&mut ph3); ph3.step(); t += DT; }
    println!("off the throttle from 100 km/h: 50 km/h after {:.0} m, {:.1} s (gear {})", (pos(&ph3, &c).x - x0).abs(), t, c.gear);

    // braking from 100
    let mut ph = world();
    let mut v = sedan(&mut ph, Vector::new(0.0, 0.3, 0.0), 0.0);
    run(&mut ph, &mut v, Drive { throttle: 1.0, ..Drive::default() }, 14.0);
    while v.speed * 3.6 > 100.0 { run(&mut ph, &mut v, Drive::default(), DT); }
    let x0 = pos(&ph, &v).x;
    let mut tb = 0.0;
    while v.speed > 0.1 && tb < 20.0 { run(&mut ph, &mut v, Drive { brake: 1.0, ..Drive::default() }, DT); tb += DT; }
    println!("braking from 100 km/h: {:.1} m in {:.1} s (a road car: 36 to 40 m)", pos(&ph, &v).x - x0, tb);
    run(&mut ph, &mut v, Drive { brake: 1.0, ..Drive::default() }, 2.0);
    println!("  holding S after stopping: gear {} speed {:.1} km/h (reverse)", v.gear, v.speed * 3.6);

    // cornering at 60 km/h, half lock
    let mut ph = world();
    let mut v = sedan(&mut ph, Vector::new(0.0, 0.3, 0.0), 0.0);
    while v.speed * 3.6 < 60.0 { run(&mut ph, &mut v, Drive { throttle: 1.0, ..Drive::default() }, DT); }
    for steer in [0.3f32, 0.6, 1.0] {
        let mut lat = 0.0;
        for _ in 0..480 {
            let s = v.speed;
            let thr = if s * 3.6 < 60.0 { 0.6 } else { 0.0 };
            run(&mut ph, &mut v, Drive { throttle: thr, steer, ..Drive::default() }, DT);
            let b = &ph.w.bodies[v.body];
            lat = b.angvel().y.abs() * b.linvel().length();
        }
        let b = &ph.w.bodies[v.body];
        let up = b.rotation() * Vector::Y;
        println!("cornering at {:.0} km/h, steer {:.1}: lateral {:.2} g, roll {:.1} deg", b.linvel().length() * 3.6, steer, lat / 9.81, (1.0 - up.y).acos().to_degrees().min(90.0) * 0.0 + up.x.atan2(up.y).abs().max(up.z.atan2(up.y).abs()).to_degrees());
    }

    // a kerb: 15 cm across the way at 20 km/h
    let mut ph = world();
    ph.w.colliders.insert(ColliderBuilder::cuboid(10.0, 0.075, 50.0).translation(Vector::new(40.0, 0.075, 0.0)).collision_groups(groups(G_GROUND, G_ALL)).build());
    let mut v = sedan(&mut ph, Vector::new(0.0, 0.3, 0.0), 0.0);
    while v.speed * 3.6 < 20.0 { run(&mut ph, &mut v, Drive { throttle: 0.6, ..Drive::default() }, DT); }
    let mut maxy: f32 = 0.0;
    for _ in 0..600 { run(&mut ph, &mut v, Drive { throttle: 0.25, ..Drive::default() }, DT); maxy = maxy.max(pos(&ph, &v).y); }
    println!("kerb 15 cm at 20 km/h: now at x {:.1} (kerb from 30 to 50), y {:.2}, speed {:.0} km/h, highest {:.2}", pos(&ph, &v).x, pos(&ph, &v).y, v.speed * 3.6, maxy);

    // the handbrake at 50 km/h with a little steer
    let mut ph = world();
    let mut v = sedan(&mut ph, Vector::new(0.0, 0.3, 0.0), 0.0);
    while v.speed * 3.6 < 50.0 { run(&mut ph, &mut v, Drive { throttle: 1.0, ..Drive::default() }, DT); }
    run(&mut ph, &mut v, Drive { steer: 0.5, handbrake: 1.0, ..Drive::default() }, 1.2);
    let b = &ph.w.bodies[v.body];
    let f = b.rotation() * Vector::X;
    let vel = b.linvel();
    let slip = (vel.normalize_or_zero().dot(f)).clamp(-1.0, 1.0).acos().to_degrees();
    println!("handbrake turn from 50 km/h: heading turned {:.0} deg, sliding {:.0} deg to its heading, speed {:.0} km/h", (-f.z).atan2(f.x).to_degrees(), slip, vel.length() * 3.6);

    // the okada
    let mut ph = world();
    let mut m = Vehicle::new(&mut ph, 7, 7, 1.998, 0.786, 1.738, 0.7, -0.57, 0.3, 0.0275, Vector::new(0.0, 0.3, 0.0), 0.0, None);
    run(&mut ph, &mut m, Drive::default(), 1.5);
    println!("okada at rest: fallen {}, lean {:.1} deg, y {:.3}", m.fallen, m.lean.to_degrees(), pos(&ph, &m).y);
    while m.speed * 3.6 < 50.0 { run(&mut ph, &mut m, Drive { throttle: 1.0, ..Drive::default() }, DT); }
    let mut t50 = 0.0; let _ = &mut t50;
    for steer in [0.3f32, -0.5] {
        run(&mut ph, &mut m, Drive { throttle: 0.35, steer, ..Drive::default() }, 4.0);
        let b = &ph.w.bodies[m.body];
        println!("okada steer {:+.1} at {:.0} km/h: lean {:+.1} deg, fallen {}, turning {:.1} deg/s", steer, m.speed * 3.6, m.lean.to_degrees(), m.fallen, b.angvel().y.to_degrees());
    }
    run(&mut ph, &mut m, Drive { brake: 1.0, ..Drive::default() }, 4.0);
    println!("okada stopped: speed {:.1} km/h, lean {:+.1} deg, fallen {}", m.speed * 3.6, m.lean.to_degrees(), m.fallen);
    okada_brake();
}

/// The okada braked hard while leaned in a turn (25 Oct 2026: it spun round). Up to speed, then a steady turn with
/// the key held (D or A: the wheel at full, at the steering's rate) for 3 s, then S at once with the wheel still held
/// or let go; and braked going straight with a nudge as the brakes come on (a turn about up of 0.5 rad/s, 29 degrees a
/// second: a kerb, a pothole). While it slows: its slide (the heading against the way it goes, at over 1 m/s), how fast
/// it turned about up, how far its heading turned against how far its path did, whether it went over, and how far it
/// took to stop.
fn okada_brake() {
    println!("okada braked hard in a turn: {:>6} {:>5} {:>6} | {:>6} {:>8} | {:>9} {:>8} {:>9} {:>7} {:>6}", "km/h", "steer", "held", "lean",
        "turn/s", "slide max", "yaw max", "heading", "path", "stop");
    let mut cases = Vec::new();
    for kmh in [40.0f32, 60.0] {
        for steer in [1.0f32, -1.0, 0.5] {
            for held in [true, false] {
                cases.push((kmh, steer, held, false));
            }
        }
    }
    cases.push((50.0, 0.0, true, true));
    for (kmh, steer, held, kick) in cases {
                let mut ph = world();
                let mut m = Vehicle::new(&mut ph, 7, 7, 1.998, 0.786, 1.738, 0.7, -0.57, 0.3, 0.0275, Vector::new(0.0, 0.3, 0.0), 0.0, None);
                run(&mut ph, &mut m, Drive::default(), 1.0);
                while m.speed * 3.6 < kmh { run(&mut ph, &mut m, Drive { throttle: 1.0, ..Drive::default() }, DT); }
                for _ in 0..360 {
                    let thr = if m.speed * 3.6 < kmh { 0.6 } else { 0.0 };
                    run(&mut ph, &mut m, Drive { throttle: thr, steer, ..Drive::default() }, DT);
                }
                let (lean, turn) = (m.lean.to_degrees(), ph.w.bodies[m.body].angvel().y.to_degrees());
                let heading = |ph: &Phys, m: &Vehicle| { let f = ph.w.bodies[m.body].rotation() * Vector::X; (-f.z).atan2(f.x) };
                let course = |ph: &Phys, m: &Vehicle| { let v = ph.w.bodies[m.body].linvel(); (-v.z).atan2(v.x) };
                let wrap = |a: f32| { let mut a = a; while a > std::f32::consts::PI { a -= std::f32::consts::TAU; } while a < -std::f32::consts::PI { a += std::f32::consts::TAU; } a };
                if kick {
                    let b = &mut ph.w.bodies[m.body];
                    let w = b.angvel();
                    b.set_angvel(w + Vector::new(0.0, 0.5, 0.0), true);
                }
                let (h0, c0, x0) = (heading(&ph, &m), course(&ph, &m), pos(&ph, &m));
                let (mut dh, mut dc, mut hl, mut cl) = (0.0f32, 0.0f32, h0, c0);
                let (mut slide, mut yaw, mut t, mut path) = (0.0f32, 0.0f32, 0.0f32, 0.0f32);
                let mut last = x0;
                while t < 8.0 {
                    run(&mut ph, &mut m, Drive { brake: 1.0, steer: if held { steer } else { 0.0 }, ..Drive::default() }, DT);
                    t += DT;
                    let b = &ph.w.bodies[m.body];
                    let p = b.translation();
                    path += (p - last).length();
                    last = p;
                    let (h, c) = (heading(&ph, &m), course(&ph, &m));
                    dh += wrap(h - hl);
                    hl = h;
                    yaw = yaw.max(b.angvel().y.abs());
                    if b.linvel().length() > 1.0 {
                        slide = slide.max(wrap(h - c).abs());
                        dc += wrap(c - cl);
                        cl = c;
                    } else {
                        cl = c;
                    }
                    if b.linvel().length() < 0.1 { break; }
                }
                let _ = (h0, c0);
                println!("{:>34} {:>6.0} {:>+5.1} {:>6} | {:>+5.1}° {:>6.1}°/s | {:>8.0}° {:>6.0}°/s {:>+8.0}° {:>+6.0}° {:>5.1}m {:>4.1}s{}", "", kmh, steer,
                    if kick { "nudged" } else if held { "held" } else { "let go" }, lean, turn, slide.to_degrees(), yaw.to_degrees(), dh.to_degrees(), dc.to_degrees(), path, t,
                    if m.fallen { "  went over" } else { "" });
    }
}
