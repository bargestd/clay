// A native test of how quickly the player's vehicles gather and lose speed (Kobina, 25 Oct 2026: "Acceleration
// increases too fast and deceleration also same"), on flat asphalt, with the keyboard's inputs as the page sends them
// (W and S are 0 or 1 at once: src/game/input.ts):
//   - full throttle from rest: the times to 30, 50 and 100 km/h, the mean acceleration over the first half second;
//   - off the throttle at 50 km/h (nothing pressed, in gear): the deceleration over the first 2 s, the time to 30;
//   - full brake from 50 km/h: the stopping distance and the mean deceleration.
// Against a small sedan on the road: 0-50 in 4 to 5 s, 0-100 in 11 to 13 s; coasting from 50 at 0.3 to 0.6 m/s2; hard
// braking at 7 to 8 m/s2. An okada (125 cc): 0-50 in about 5 s. `cargo run --release --example pace`
use accra_phys::vehicle::{Drive, Vehicle};
use accra_phys::world::{groups, Phys, DT, G_ALL, G_GROUND};
use rapier3d::prelude::*;

fn world() -> Phys {
    let mut ph = Phys::new();
    ph.w.colliders.insert(
        ColliderBuilder::cuboid(5000.0, 1.0, 5000.0).translation(Vector::new(0.0, -1.0, 0.0)).friction(1.0).collision_groups(groups(G_GROUND, G_ALL)).build(),
    );
    ph
}

fn step(ph: &mut Phys, v: &mut Vehicle, d: Drive) {
    v.drive = d;
    v.step(ph);
    ph.step();
}

fn x(ph: &Phys, v: &Vehicle) -> f32 { ph.w.bodies[v.body].translation().x }

/// (name, model numbers as vehicles.json gives them: role, length, width, height, front and rear axle, wheel radius,
/// half the track)
const KINDS: [(&str, [f32; 8]); 8] = [
    ("sedan", [0.0, 4.518, 1.996, 1.449, 1.36, -1.24, 0.31, 0.745]),
    ("hatch", [1.0, 3.868, 1.936, 1.494, 1.16, -1.22, 0.29, 0.72]),
    ("suv", [2.0, 4.688, 2.136, 1.77, 1.42, -1.33, 0.365, 0.795]),
    ("pickup", [3.0, 5.368, 2.096, 1.757, 1.75, -1.33, 0.37, 0.78]),
    ("trotro", [4.0, 5.0, 2.086, 2.0, 1.6, -1.29, 0.33, 0.745]),
    ("truck", [5.0, 7.58, 2.84, 3.57, 2.45, -2.55, 0.47, 0.98]),
    ("bus", [6.0, 12.76, 3.12, 3.475, 3.55, -3.0, 0.5, 1.09]),
    ("okada", [7.0, 1.998, 0.786, 1.738, 0.7, -0.57, 0.3, 0.0275]),
];

fn make(ph: &mut Phys, m: &[f32; 8]) -> Vehicle {
    let mut v = Vehicle::new(ph, m[0] as u32, m[0] as u32, m[1], m[2], m[3], m[4], m[5], m[6], m[7], Vector::new(0.0, 0.3, 0.0), 0.0, None);
    for _ in 0..180 {
        step(ph, &mut v, Drive::default());
    }
    v
}

fn main() {
    let full = Drive { throttle: 1.0, ..Drive::default() };
    println!("{:>7} | {:>6} {:>6} {:>7} {:>11} {:>9} | {:>12} {:>9} | {:>9} {:>11} {:>10} {:>12}", "", "0-30", "0-50", "0-100", "first 0.5 s", "top 40 s",
        "coast 50 2 s", "50-30", "brake 50", "mean decel", "peak decel", "tap S 0.2 s");
    for (name, m) in KINDS {
        // ---- from rest, full throttle
        let mut ph = world();
        let mut v = make(&mut ph, &m);
        let (mut t, mut t30, mut t50, mut t100, mut first) = (0.0f32, None, None, None, 0.0f32);
        while t < 40.0 {
            step(&mut ph, &mut v, full);
            t += DT;
            let kmh = v.speed * 3.6;
            if (t - 0.5).abs() < DT * 0.5 { first = v.speed / t; }
            if t30.is_none() && kmh >= 30.0 { t30 = Some(t); }
            if t50.is_none() && kmh >= 50.0 { t50 = Some(t); }
            if t100.is_none() && kmh >= 100.0 { t100 = Some(t); }
        }
        let top = v.speed * 3.6;
        // ---- off the throttle at 50, in gear
        let mut ph = world();
        let mut v = make(&mut ph, &m);
        while v.speed * 3.6 < 50.0 { step(&mut ph, &mut v, full); }
        // (the throttle eased off over half a second at 50 so the run starts in the gear a driver cruises in)
        for _ in 0..60 { let thr = if v.speed * 3.6 < 50.0 { 0.3 } else { 0.0 }; step(&mut ph, &mut v, Drive { throttle: thr, ..Drive::default() }); }
        let (s0, mut tc, mut t30c, mut coast2) = (v.speed, 0.0f32, None, 0.0f32);
        while tc < 30.0 && t30c.is_none() {
            step(&mut ph, &mut v, Drive::default());
            tc += DT;
            if (tc - 2.0).abs() < DT * 0.5 { coast2 = (s0 - v.speed) / 2.0; }
            if v.speed * 3.6 <= 30.0 { t30c = Some(tc); }
        }
        // ---- full brake from 50
        let mut ph = world();
        let mut v = make(&mut ph, &m);
        while v.speed * 3.6 < 51.0 { step(&mut ph, &mut v, full); }
        for _ in 0..30 { step(&mut ph, &mut v, Drive::default()); }
        while v.speed * 3.6 > 50.0 { step(&mut ph, &mut v, Drive::default()); }
        let (x0, sb, mut tb, mut peak) = (x(&ph, &v), v.speed, 0.0f32, 0.0f32);
        while v.speed > 0.05 && tb < 20.0 {
            let before = v.speed;
            step(&mut ph, &mut v, Drive { brake: 1.0, ..Drive::default() });
            tb += DT;
            peak = peak.max((before - v.speed) / DT);
        }
        let dist = x(&ph, &v) - x0;
        // ---- a tap of S at 50 km/h: 0.2 s pressed, then let go; the speed lost once the pedal is up again
        let mut ph = world();
        let mut v = make(&mut ph, &m);
        while v.speed * 3.6 < 51.0 { step(&mut ph, &mut v, full); }
        for _ in 0..30 { step(&mut ph, &mut v, Drive::default()); }
        while v.speed * 3.6 > 50.0 { step(&mut ph, &mut v, Drive::default()); }
        let s_tap = v.speed;
        for _ in 0..24 { step(&mut ph, &mut v, Drive { brake: 1.0, ..Drive::default() }); }
        for _ in 0..24 { step(&mut ph, &mut v, Drive::default()); }
        // (less what coasting the same 0.4 s takes)
        let tap = (s_tap - v.speed) * 3.6 - coast2 * 0.4 * 3.6;
        let f = |t: Option<f32>| t.map(|t| format!("{t:.1} s")).unwrap_or("never".into());
        println!("{name:>7} | {:>6} {:>6} {:>7} {:>7.2} m/s2 {:>5.0} km/h | {:>7.2} m/s2 {:>9} | {:>7.1} m {:>6.2} m/s2 {:>5.2} m/s2 {:>6.1} km/h",
            f(t30), f(t50), f(t100), first, top, coast2, f(t30c), dist, sb / tb, peak, tap);
    }
}
