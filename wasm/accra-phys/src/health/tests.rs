//! What a vehicle's condition does (health.rs), each part on its own: a flat field, a wall, a kerb. `cargo test health`
use super::*;
use crate::traffic::{CMD_ALARM, CMD_REC};
use crate::EV_REC;

const SEDAN: [f32; 19] = [0.0, 4.518, 1.996, 1.449, 1.36, -1.24, 0.31, 0.745, 0.17, 0.55, -0.37, 1.0, 0.93, -1.45, 0.36, -0.8, 0.93, 1.379, 0.76];
/// a motorbike, a bicycle, a bus
const MOTO: [f32; 19] = [7.0, 1.998, 0.786, 1.738, 0.7, -0.57, 0.3, 0.0275, 0.0, 0.8, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0];
const BUS: [f32; 19] = [6.0, 11.0, 2.5, 3.2, 3.2, -2.9, 0.5, 1.0, 2.0, 1.3, -0.6, 1.0, 5.0, -5.0, 4.8, -4.9, 1.2, 3.0, 1.1];
/// a bonnet hinged at the windscreen's foot, a boot at the rear window's (lids.rs LID_REC)
fn lids() -> Vec<f32> {
    let mut t = vec![0.0f32; 64];
    for (lid, pivot, angle, edge) in [(0usize, [0.95, 0.95], 1.0, [2.1, 0.72]), (1, [-1.5, 1.0], -1.1, [-2.15, 0.9])] {
        let o = lid * 22;
        t[o] = 1.0;
        t[o + 1..o + 3].copy_from_slice(&pivot);
        t[o + 4] = angle;
        t[o + 7] = 1.0;
        t[44 + lid * 4..46 + lid * 4].copy_from_slice(&edge);
        t[47 + lid * 4] = 0.7;
    }
    t
}
/// a flat field, and boxes on it: x, north, height of the middle, half extents (x, north... as chunk_prims takes them), heading
fn field(boxes: &[[f32; 7]]) -> Game {
    let mut g = Game::new();
    g.set_models(&[SEDAN, MOTO, BUS].concat());
    g.set_kinds(&[0, 0, 0]);
    g.set_lids(&[lids(), vec![0.0; 64], vec![0.0; 64]].concat());
    g.chunk_begin(1, 0.0, 0.0, true);
    g.chunk_heightfield(65, 65, 15.625, -500.0, 500.0, &vec![0.0; 65 * 65]);
    let mut p = Vec::new();
    for b in boxes { p.extend([0.0, b[0], b[1], b[2], b[3], b[4], b[5], b[6], 99.0, 0.0, 0.0, 0.0, 0.0, 0.0]); }
    if !p.is_empty() { g.chunk_prims(&p); }
    g.chunk_end();
    g
}
/// runs it, the events it gave added to `ev`
fn run(g: &mut Game, secs: f32, ev: &mut Vec<[f32; EV_REC]>) {
    for k in 0..(secs * 120.0) as usize {
        g.step(k % 2 == 0);
        let all = unsafe { std::slice::from_raw_parts(g.ev_ptr(), g.ev_len()) };
        for e in all.chunks_exact(EV_REC) { ev.push(e.try_into().unwrap()); }
        g.ev_clear();
    }
}
fn set(g: &mut Game, k: usize, v: f32) { unsafe { *(g.input_ptr() as *mut f32).add(k) = v; } }
fn rec(g: &Game, s: i32) -> [f32; HEALTH_REC] { g.vehicles[s as usize].as_ref().unwrap().health.n }
/// a sedan sent east along the field at `kmh` from 24 m short of x = 40, its middle line at `north`
fn sent(g: &mut Game, kmh: f32, north: f64, gap: f32) -> i32 {
    let v = g.vehicle_spawn(0, 40.0 - gap as f64, 0.2, -north, std::f32::consts::FRAC_PI_2);
    let mut no = Vec::new();
    run(g, 0.6, &mut no);
    assert!(g.pg_launch(v, kmh / 3.6, true, true));
    v
}
fn wall() -> Game { field(&[[40.5, 0.0, 1.5, 0.5, 10.0, 1.5, 0.0]]) }

/// a crash of a sedan at `kmh` into a wall, its middle line at `north` of the wall's: what is left of it `after` seconds on
fn crash(kmh: f32, north: f64, after: f32) -> (Game, i32, Vec<[f32; EV_REC]>) {
    let mut g = wall();
    let mut ev = Vec::new();
    let v = sent(&mut g, kmh, north, 12.0);
    for _ in 0..1200 {
        run(&mut g, 1.0 / 60.0, &mut ev);
        if g.vehicle_speed(v) < kmh / 3.6 * 0.5 { break; }
    }
    run(&mut g, after, &mut ev);
    (g, v, ev)
}
fn count(ev: &[[f32; EV_REC]], kind: f32) -> usize { ev.iter().filter(|e| e[0] == kind).count() }
fn bits(g: &Game, s: i32, i: usize) -> u32 { g.vehicles[s as usize].as_ref().unwrap().health.bits(i) }
/// a car as new, a full tank, whatever its number made of it
fn fresh(g: &mut Game, x: f64, z: f64) -> i32 {
    let v = g.vehicle_spawn(0, x, 0.2, z, std::f32::consts::FRAC_PI_2);
    let h = &mut g.vehicles[v as usize].as_mut().unwrap().health;
    (h.n[HL_FUEL], h.n[HL_AGE], h.n[HL_DIRT], h.n[HL_RUST]) = (1.0, 0.1, 0.0, 0.0);
    v
}

#[test]
fn a_nose_hit_costs_the_engine_by_its_speed() {
    let engine = |kmh: f32| { let (g, v, _) = crash(kmh, 0.0, 0.3); rec(&g, v)[HL_ENGINE] };
    let (slow, e30, e60, e90) = (engine(12.0), engine(30.0), engine(60.0), engine(90.0));
    println!("engine after a wall at 12, 30, 60, 90 km/h: {slow:.2} {e30:.2} {e60:.2} {e90:.2}");
    assert!(slow > 0.97, "a knock cost the engine {slow}");
    assert!((0.68..0.82).contains(&e30), "30 km/h: {e30}");
    assert!((0.2..0.55).contains(&e60), "60 km/h: {e60}");
    assert!(e90 < 0.1, "90 km/h: {e90}");
    // (it smokes at 60, and it is the car that was hit, not the bonnet alone)
    let (g, v, _) = crash(60.0, 0.0, 2.5);
    assert!(rec(&g, v)[HL_SMOKE] > 0.3 && rec(&g, v)[HL_BODY] < 0.7);
}

#[test]
fn crashes_add_up() {
    let (mut g, v, mut ev) = crash(30.0, 0.0, 0.6);
    let one = rec(&g, v)[HL_ENGINE];
    for _ in 0..3 {
        // (back off and into it again)
        let b = g.vehicles[v as usize].as_ref().unwrap().body;
        let p = g.ph.w.bodies[b].translation();
        g.ph.w.bodies.get_mut(b).unwrap().set_translation(Vector::new(p.x - 8.0, p.y, p.z), true);
        assert!(g.pg_launch(v, 30.0 / 3.6, true, true));
        run(&mut g, 2.0, &mut ev);
    }
    let four = rec(&g, v)[HL_ENGINE];
    println!("one crash at 30 leaves {one:.2}, four {four:.2}");
    assert!(one > 0.68 && four < 0.3, "{one} then {four}");
}

#[test]
fn a_corner_hit_takes_the_wheel() {
    for (north, which) in [(-10.5, 0), (10.6, 1)] {
        let (mut g, v, mut ev) = crash(50.0, north, 0.5);
        assert!(bits(&g, v, which) & GONE != 0, "wheel {which}: {:?}", rec(&g, v));
        assert_eq!((0..4).filter(|i| bits(&g, v, *i) & GONE != 0).count(), 1);
        // it is a body of its own, drawn from its record, and it rolls away
        assert_eq!(g.props.count(KIND_WHEEL), 1);
        let (p0, v0) = g.props.last(&g.ph, KIND_WHEEL).unwrap();
        run(&mut g, 1.5, &mut ev);
        let (p1, _) = g.props.last(&g.ph, KIND_WHEEL).unwrap();
        println!("wheel {which} went {:.1} m in 1.5 s, from {:.1} m/s, height {:.2}", (p1 - p0).length(), v0.length(), p1.y);
        assert!(p1.y > 0.02 && p1.y < 3.0);
        assert!(ev.iter().any(|e| e[0] == EV_WHEEL && e[2] == which as f32 && e[3] == 3.0));
        // the car sits down on that corner
        let b = g.vehicles[v as usize].as_ref().unwrap().body;
        let side = (g.ph.w.bodies[b].rotation() * Vector::Z).y * if which == 0 { 1.0 } else { -1.0 };
        assert!(side > 0.01, "it does not lean on its hub: {side}");
    }
    // the same corner at a walking pace does not
    let (g, v, _) = crash(18.0, -10.5, 0.5);
    assert_eq!(rec(&g, v)[HL_WHEELS], 0.0);
}

#[test]
fn kerbs_are_driven_over_every_day() {
    for (kmh, ruins) in [(20.0, false), (30.0, false), (40.0, false), (50.0, true), (80.0, true)] {
        let mut g = field(&[[45.0, 0.0, 0.075, 5.0, 10.0, 0.075, 0.0]]);
        let mut ev = Vec::new();
        let v = sent(&mut g, kmh, 0.0, 12.0);
        run(&mut g, 2.5, &mut ev);
        println!("kerb at {kmh}: wheels {:o} (a wheel a digit)", rec(&g, v)[HL_WHEELS] as u32);
        assert_eq!(rec(&g, v)[HL_WHEELS] != 0.0, ruins, "{kmh} km/h");
        assert_eq!((0..4).filter(|i| bits(&g, v, *i) & GONE != 0).count(), 0);
        assert_eq!(rec(&g, v)[HL_ENGINE], 1.0);
    }
    // a ramp is no kerb, and a drop of a storey is a landing
    let g = { let mut g = field(&[]); let v = g.vehicle_spawn(0, 0.0, 2.5, 0.0, 0.0); run(&mut g, 2.0, &mut Vec::new()); assert_eq!(rec(&g, v)[HL_WHEELS], 0.0); g };
    drop(g);
    let mut g = field(&[]);
    let v = g.vehicle_spawn(0, 0.0, 6.0, 0.0, 0.0);
    run(&mut g, 2.5, &mut Vec::new());
    assert!(rec(&g, v)[HL_WHEELS] != 0.0, "a fall of 6 m");
}

#[test]
fn it_limps_on_three_wheels() {
    let limp = |off: Option<usize>, bit: f32, secs: f32| {
        let mut g = field(&[]);
        let mut ev = Vec::new();
        let v = fresh(&mut g, 0.0, 0.0);
        if let Some(i) = off { assert!(g.service(v, 8, i as f32, bit)); }
        g.possess(v);
        run(&mut g, 0.5, &mut ev);
        set(&mut g, IN_THROTTLE, 1.0);
        run(&mut g, secs, &mut ev);
        let b = g.vehicles[v as usize].as_ref().unwrap().body;
        let (p, f) = (g.ph.w.bodies[b].translation(), g.ph.w.bodies[b].rotation() * Vector::X);
        (g.vehicle_speed(v) * 3.6, rec(&g, v)[HL_GRIND], count(&ev, EV_SPARK), f.z.atan2(f.x).to_degrees(), p.y)
    };
    let (whole, no_rear, no_front, flat, bent) = (limp(None, 0.0, 14.0), limp(Some(2), 3.0, 14.0), limp(Some(0), 3.0, 14.0), limp(Some(0), 1.0, 14.0), limp(Some(0), 2.0, 14.0));
    // (which way it is pulled, before it has gone all the way round)
    let pulled = [limp(Some(0), 3.0, 3.0).3, limp(Some(0), 1.0, 3.0).3, limp(Some(0), 2.0, 3.0).3, -limp(Some(1), 2.0, 3.0).3];
    println!("degrees turned to its side in 3 s: {pulled:.1?}");
    println!("km/h after 14 s at full throttle, grind, sparks, degrees turned right, height\n whole {whole:.2?}\n no rear left {no_rear:.2?}\n no front left {no_front:.2?}\n front left flat {flat:.2?}\n front left bent {bent:.2?}");
    assert!(whole.0 > 110.0 && whole.1 == 0.0 && whole.2 == 0 && whole.3.abs() < 3.0);
    for l in [no_rear, no_front] { assert!(l.0 > 12.0 && l.0 < whole.0 * 0.75, "{}", l.0); assert!(l.2 > 40, "metal on the road: {} {}", l.1, l.2); }
    assert!(no_rear.1 > 0.5);
    // (it pulls to the side of the bad wheel: the left)
    for l in pulled { assert!(l < -1.5, "pulled {pulled:?}"); }
    assert!(flat.0 < whole.0 && bent.0 < whole.0);
}

#[test]
fn a_burning_car_blows_up_in_its_time() {
    let mut g = field(&[]);
    let mut ev = Vec::new();
    let v = fresh(&mut g, 0.0, 0.0);
    run(&mut g, 0.5, &mut ev);
    assert!(g.service(v, 6, 0.95, 0.0));
    run(&mut g, 5.0, &mut ev);
    assert_eq!(count(&ev, EV_CATCH), 1);
    assert!(rec(&g, v)[HL_FIRE] > 0.0 && rec(&g, v)[HL_FUSE] > 0.0);
    let mut secs = 0.0;
    let mut up = 0.0f32;
    while count(&ev, EV_BLAST) == 0 && secs < 30.0 { run(&mut g, 0.1, &mut ev); secs += 0.1; }
    let b = g.vehicles[v as usize].as_ref().unwrap().body;
    for _ in 0..30 { run(&mut g, 0.05, &mut ev); up = up.max(g.ph.w.bodies[b].translation().y); }
    println!("it blew up {secs:.1} s after 5 s of fire, and hopped {up:.2} m; lids off {}, wheels {:o}", rec(&g, v)[HL_OFF], rec(&g, v)[HL_WHEELS] as u32);
    assert!((0.0..20.0).contains(&secs) && up > 0.25 && up < 4.0);
    let h = rec(&g, v);
    assert!(h[HL_BURNT] == 1.0 && h[HL_ENGINE] == 0.0 && h[HL_FIRE] == 1.0 && h[HL_FUSE] == -1.0);
    // it cannot be got into, it burns a minute, smokes, and is a wreck
    assert!(!g.enter_vehicle(v, true));
    run(&mut g, 80.0, &mut ev);
    assert!(rec(&g, v)[HL_FIRE] < 0.05 && rec(&g, v)[HL_SMOKE] > 0.3);
    run(&mut g, 110.0, &mut ev);
    assert_eq!(rec(&g, v)[HL_SMOKE], 0.0);
    assert_eq!(count(&ev, EV_BLAST), 1);
}

#[test]
fn five_in_a_row_go_one_after_another() {
    let mut g = field(&[]);
    let mut ev = Vec::new();
    let cars: Vec<i32> = (0..5).map(|k| fresh(&mut g, 0.0, k as f64 * 2.7)).collect();
    let far = fresh(&mut g, 0.0, 60.0);
    run(&mut g, 0.5, &mut ev);
    ev.clear();
    g.service(cars[0], 7, 0.0, 0.0);
    let (mut when, mut all) = (Vec::new(), Vec::new());
    for k in 0..400 {
        run(&mut g, 0.1, &mut ev);
        for e in ev.drain(..) { if e[0] == EV_BLAST { when.push(k as f32 * 0.1); all.push(e); } }
    }
    println!("blasts at {when:.1?} s, chain {:?}", all.iter().map(|e| e[7]).collect::<Vec<_>>());
    assert_eq!(all.len(), 5, "{when:?}");
    for w in when.windows(2) { assert!(w[1] - w[0] > 0.05, "together: {when:?}"); }
    assert!(*when.last().unwrap() > 2.0 && *when.last().unwrap() < 30.0);
    assert!(all.iter().skip(1).all(|e| e[7] >= 1.0));
    assert_eq!(rec(&g, far)[HL_BURNT], 0.0);
}

#[test]
fn a_tank_lasts_three_quarters_of_an_hour() {
    // ordinary driving: up to 50 km/h and held there, then down to a stand, half a minute of it and five seconds at the lights
    let mut g = field(&[]);
    let mut ev = Vec::new();
    let v = fresh(&mut g, 0.0, 0.0);
    g.possess(v);
    run(&mut g, 0.5, &mut ev);
    let was = rec(&g, v)[HL_FUEL];
    set(&mut g, IN_STEER, 0.35);
    let secs = 240.0;
    for k in 0..(secs * 10.0) as usize {
        let t = (k as f32 * 0.1) % 35.0;
        let kmh = g.vehicle_speed(v) * 3.6;
        set(&mut g, IN_THROTTLE, if t < 27.0 && kmh < 50.0 { 0.55 } else { 0.0 });
        set(&mut g, IN_BRAKE, if t >= 27.0 && kmh > 2.0 { 0.4 } else { 0.0 });
        run(&mut g, 0.1, &mut ev);
    }
    let mins = secs / 60.0 / (was - rec(&g, v)[HL_FUEL]);
    set(&mut g, IN_THROTTLE, 0.0); set(&mut g, IN_BRAKE, 0.0);
    let was = rec(&g, v)[HL_FUEL];
    run(&mut g, 60.0, &mut ev);
    let idle = 1.0 / (was - rec(&g, v)[HL_FUEL]);
    println!("a tank lasts {mins:.0} minutes of ordinary driving, {idle:.0} standing with the engine on");
    assert!((38.0..52.0).contains(&mins), "{mins}");
    assert!(idle > 150.0);
    // the last of it: it coughs, dies and rolls on; fuel, and it goes again
    g.vehicles[v as usize].as_mut().unwrap().health.n[HL_FUEL] = 0.004;
    set(&mut g, IN_THROTTLE, 1.0);
    run(&mut g, 25.0, &mut ev);
    assert_eq!(rec(&g, v)[HL_FUEL], 0.0);
    let car = g.vehicles[v as usize].as_ref().unwrap();
    assert!(!car.running && car.rpm == 0.0 && car.health.power == 0.0);
    g.service(v, 0, 10.0, 0.0);
    assert!((rec(&g, v)[HL_FUEL] - 0.2).abs() < 1e-3);
    run(&mut g, 6.0, &mut ev);
    assert!(g.vehicle_speed(v) > 8.0 && g.vehicles[v as usize].as_ref().unwrap().running);
}

#[test]
fn repair_puts_all_of_it_back() {
    let (mut g, v, mut ev) = crash(85.0, -10.5, 1.0);
    g.service(v, 8, 3.0, 3.0);
    g.service(v, 13, 1.0, 0.0);
    g.service(v, 4, 1234.0, 3.0);
    let h = rec(&g, v);
    assert!(h[HL_ENGINE] < 0.5 && h[HL_WHEELS] != 0.0 && h[HL_OFF] as u32 == 3, "{h:?}");
    ev.clear();
    assert!(g.service(v, 1, 0.0, 0.0));
    run(&mut g, 1.0, &mut ev);
    let h = rec(&g, v);
    assert_eq!((h[HL_ENGINE], h[HL_BODY], h[HL_WHEELS], h[HL_OFF], h[HL_FIRE], h[HL_FUSE]), (1.0, 1.0, 0.0, 0.0, 0.0, -1.0));
    assert_eq!((h[HL_PAINT], h[HL_FINISH]), (1234.0, 3.0));
    assert!(g.vehicles[v as usize].as_ref().unwrap().dents.is_empty() && count(&ev, crate::EV_DENT) == 1);
    // and it drives
    g.possess(v);
    set(&mut g, IN_BRAKE, 1.0);
    run(&mut g, 3.0, &mut ev);
    assert!(g.vehicle_speed(v) < -2.0, "{}", g.vehicle_speed(v));
}

#[test]
fn an_open_bonnet_flies_off_and_an_alarm_goes() {
    let mut g = field(&[]);
    let mut ev = Vec::new();
    let v = fresh(&mut g, -150.0, 0.0);
    g.vehicles[v as usize].as_mut().unwrap().lids.to[0] = crate::lids::AJAR;
    run(&mut g, 0.5, &mut ev);
    g.pg_launch(v, 14.0, true, true);
    run(&mut g, 3.0, &mut ev);
    assert_eq!(rec(&g, v)[HL_OFF], 0.0, "it went at 50 km/h");
    g.pg_launch(v, 24.0, true, true);
    run(&mut g, 2.0, &mut ev);
    assert_eq!(rec(&g, v)[HL_OFF], 1.0);
    assert_eq!((count(&ev, EV_LID_OFF), g.props.count(KIND_LID)), (1, 1));
    // a parked car with an alarm, knocked; one its driver left open to nobody
    let mut g = field(&[]);
    let (a, b) = (fresh(&mut g, 0.0, 0.0), fresh(&mut g, -12.0, 0.0));
    g.vehicles[a as usize].as_mut().unwrap().health.alarmed = true;
    g.vehicles[b as usize].as_mut().unwrap().health.alarmed = false;
    run(&mut g, 0.5, &mut ev);
    ev.clear();
    g.pg_launch(b, 4.0, true, true);
    run(&mut g, 4.0, &mut ev);
    assert_eq!(count(&ev, EV_ALARM), 1, "{:?}", ev.iter().filter(|e| e[0] == EV_ALARM).collect::<Vec<_>>());
    assert!(rec(&g, a)[HL_ALARM] > 15.0);
    // the thief gets in and it goes on; the owner gets in and it stops
    g.take_wheel(a as usize);
    assert!(rec(&g, a)[HL_ALARM] > 0.0);
    g.take_wheel(a as usize);
    assert_eq!(rec(&g, a)[HL_ALARM], 0.0);
}

#[test]
fn dirt_gathers_and_rain_takes_it() {
    let mut g = field(&[]);
    let mut ev = Vec::new();
    let v = fresh(&mut g, 0.0, 0.0);
    g.possess(v);
    set(&mut g, IN_THROTTLE, 0.5);
    set(&mut g, IN_STEER, 0.3);
    run(&mut g, 60.0, &mut ev);
    let earth = (rec(&g, v)[HL_DIRT], rec(&g, v)[HL_KM]);
    println!("{:.2} km of earth: {:.2} dirty", earth.1, earth.0);
    assert!(earth.0 > 0.3 && earth.0 < 0.9);
    // (where no carriageway is known, all is road: surface.rs)
    g.surface.remove(1);
    g.service(v, 2, 0.0, 0.0);
    run(&mut g, 60.0, &mut ev);
    let road = (rec(&g, v)[HL_DIRT], rec(&g, v)[HL_KM] - earth.1);
    g.service(v, 12, 0.9, 0.0);
    set(&mut g, IN_THROTTLE, 0.0);
    set(&mut g, IN_RAIN, 1.0);
    run(&mut g, 30.0, &mut ev);
    let runs = rec(&g, v)[HL_MUD];
    run(&mut g, 270.0, &mut ev);
    println!("a minute on the road ({:.2} km) {:.3} dirty; 0.9 dirty, runs {runs:.2} after 30 s of hard rain, {:.2} dirty after 5 minutes", road.1, road.0, rec(&g, v)[HL_DIRT]);
    assert!(road.0 > 0.0 && road.0 < 0.05 && runs > 0.01 && rec(&g, v)[HL_DIRT] < 0.35);
    g.service(v, 2, 0.0, 0.0);
    assert_eq!(rec(&g, v)[HL_DIRT], 0.0);
}

#[test]
fn a_car_is_the_age_the_street_drew_it() {
    // (the sums of docs/game/vehicle-life.md, worked by hand in f32)
    for (paint, model, role, taxi) in [(0.0f32, 0.0f32, 0u32, false), (8_421_504.0, 3.0, 3, false), (16_777_215.0, 4.0, 4, false), (12_345_678.0, 1.0, 1, true)] {
        let h = { let x: f32 = paint * 0.00009173 + model * 0.618; x - x.floor() };
        let d = { let x: f32 = paint * 0.0000513 + model * 0.377; x - x.floor() };
        let (age, dirt) = if role == 4 { (0.35 + 0.6 * h, 0.1 + 0.42 * d * d) } else if taxi { (0.3 + 0.5 * h, 0.05 + 0.25 * d * d) } else { (if h < 0.2 { 0.55 + 1.5 * (0.2 - h) } else { 0.05 + 0.5625 * (h - 0.2) }, 0.015 + 0.3 * d * d * d) };
        let new = Health::new(model as u32, role, paint, taxi, 0, 7).n;
        assert_eq!((new[HL_AGE], new[HL_DIRT]), (age, dirt));
    }
    let low = (0..4000u32).filter(|k| Health::new(0, 0, *k as f32 * 999.0, false, 0, hash32(*k)).n[HL_FUEL] < 0.2).count();
    println!("{:.1}% of cars come with a fifth of a tank or less", low as f32 / 40.0);
    assert!(low < 480);
}

#[test]
fn shots_burst_tyres_and_hole_the_tank() {
    let mut g = field(&[]);
    let mut ev = Vec::new();
    let v = fresh(&mut g, 0.0, 0.0);
    run(&mut g, 0.5, &mut ev);
    ev.clear();
    let body = g.vehicles[v as usize].as_ref().unwrap().body;
    let plate = g.ph.w.bodies[body].colliders()[0];
    // (facing east, its left is north, -z: a shot from the north at its front left wheel)
    g.health_shot(Vector::new(1.36, 0.3, -6.0), Vector::Z, 5.1, Some(plate), 0.9);
    assert_eq!(bits(&g, v, 0), FLAT);
    for _ in 0..4 { g.health_shot(Vector::new(8.0, 0.8, 0.0), -Vector::X, 5.75, Some(plate), 0.9); }
    for _ in 0..3 { g.health_shot(Vector::new(-8.0, 0.5, 0.0), Vector::X, 5.75, Some(plate), 0.9); }
    let h = g.vehicles[v as usize].as_ref().unwrap().health;
    println!("four shots at the nose: engine {:.2}; three at the tail: hole {:.2}", h.n[HL_ENGINE], h.hole);
    assert!(h.n[HL_ENGINE] < 0.7 && h.hole > 0.4);
    let was = h.n[HL_FUEL];
    run(&mut g, 5.0, &mut ev);
    assert!(rec(&g, v)[HL_FUEL] < was - 0.01);
}

#[test]
fn a_condition_is_saved_and_given_back() {
    let (mut g, v, mut ev) = crash(70.0, -10.5, 1.0);
    g.service(v, 4, 99.0, 4.0);
    let kept = g.vehicle_condition(v);
    let w = g.vehicle_spawn(0, -100.0, 0.2, 0.0, 0.0);
    g.set_vehicle_condition(w, &kept);
    run(&mut g, 0.1, &mut ev);
    for k in [HL_ENGINE, HL_BODY, HL_FUEL, HL_WHEELS, HL_OFF, HL_PAINT, HL_FINISH, HL_AGE] { assert!((rec(&g, w)[k] - kept[k]).abs() < 1e-3, "{k}: {} {}", rec(&g, w)[k], kept[k]); }
    assert!(!g.vehicles[w as usize].as_ref().unwrap().health.whole);
}

#[test]
fn bikes_buckle_and_batteries_burn() {
    let mut g = field(&[]);
    let mut ev = Vec::new();
    let m = g.vehicle_spawn(1, 0.0, 0.2, 0.0, 0.0);
    g.wheel_hurt(m as usize, 0, 3.0);
    assert_eq!(bits(&g, m, 0), FLAT | BENT);
    g.set_kinds(&[ELECTRIC, 0, 0]);
    let e = fresh(&mut g, 30.0, 0.0);
    g.ignite(e as usize, 0.0, 0);
    g.ignite(m as usize, 0.0, 0);
    run(&mut g, 70.0, &mut ev);
    assert_eq!(count(&ev, EV_BLAST), 0);
    assert!(rec(&g, e)[HL_BURNT] == 1.0 && rec(&g, m)[HL_BURNT] == 1.0, "{} {}", rec(&g, e)[HL_BURNT], rec(&g, m)[HL_BURNT]);
}

#[test]
fn nothing_parked_and_whole_is_worked_on() {
    let mut g = field(&[]);
    let v = fresh(&mut g, 0.0, 0.0);
    run(&mut g, 2.0, &mut Vec::new());
    let car = g.vehicles[v as usize].as_ref().unwrap();
    assert!(!car.health.busy && !car.running && car.health.whole && car.health.power == 1.0);
}

/// the street's cars: east, north, its paint, standing with nobody in it or not
fn street(g: &mut Game, cars: &[(f32, f32, f32, bool)]) {
    use crate::traffic::{NEAR_LEN, NV_OFF, NV_REC, PARKED};
    let near = unsafe { std::slice::from_raw_parts_mut(g.traffic_near_ptr(), NEAR_LEN) };
    (near[0], near[1]) = (cars.len() as f32, 0.0);
    for (k, c) in cars.iter().enumerate() {
        let slot = if c.3 { PARKED } else { 0.0 } + k as f32;
        near[NV_OFF + k * NV_REC..NV_OFF + (k + 1) * NV_REC].copy_from_slice(&[slot, 900.0 + k as f32, c.0, c.1, 0.0, 0.0, c.0, c.1, 0.0, 0.0, 0.0, 0.0, c.2, 0.0, 0.0, 0.0]);
    }
    g.traffic_arrive();
}

#[test]
fn the_streets_cars_are_thrown_and_their_alarms_go() {
    let mut g = field(&[]);
    let mut ev = Vec::new();
    let v = fresh(&mut g, 0.0, 0.0);
    // two parked beside it, twelve further off in two rows
    let mut cars = vec![(4.0, 0.0, 5.0e6, true), (-4.0, 0.0, 6.0e6, true)];
    for k in 0..12 { cars.push((22.0 + (k % 2) as f32 * 4.0, k as f32 * 2.0 - 12.0, 1.1e6 * k as f32 + 3.0e5, true)); }
    for _ in 0..8 { street(&mut g, &cars); run(&mut g, 0.06, &mut ev); }
    let took = |g: &Game| g.vehicles.iter().flatten().count() - 1;
    assert_eq!(took(&g), 0);
    ev.clear();
    g.service(v, 7, 0.0, 0.0);
    let mut told = 0;
    for _ in 0..40 {
        street(&mut g, &cars[2..]);
        run(&mut g, 0.06, &mut ev);
        told += unsafe { std::slice::from_raw_parts(g.traffic_cmd_ptr(), g.traffic_cmd_len()) }.chunks(CMD_REC).filter(|c| c[0] == CMD_ALARM && c[1] < 0.0).count();
        g.traffic_cmd_clear();
    }
    let rings = ev.iter().filter(|e| e[0] == EV_ALARM && e[1] == -1.0).count();
    println!("an explosion beside two parked cars: {} taken, {rings} of twelve parked at 25 m ring, {told} told to the street", took(&g));
    assert_eq!(took(&g), 2);
    assert!((2..=6).contains(&rings) && told == rings);
    // (the two it took are hurt; the far ones are the street's still)
    assert!(g.vehicles.iter().flatten().all(|v| v.health.n[HL_BODY] < 1.0));
}

/// where a loose part is in its vehicle's own axes, and how it is turned there
fn lies(g: &Game, v: i32, kind: u16) -> Vec<(f32, Vector, Rotation)> {
    let car = *g.ph.w.bodies[g.vehicles[v as usize].as_ref().unwrap().body].position();
    g.props.each(&g.ph, kind).map(|(which, p)| { let q = car.inverse() * p; (which, q.translation, q.rotation) }).collect()
}

#[test]
fn what_comes_off_a_standing_car_clears_it() {
    let (long, wide) = (SEDAN[1] * 0.5, SEDAN[2] * 0.5);
    for turn in 0..12 {
        let mut g = field(&[]);
        let mut ev = Vec::new();
        let v = fresh(&mut g, turn as f64 * 3.0, 0.0);
        run(&mut g, 1.0, &mut ev);
        for _ in 0..turn { g.life.roll(); }
        for i in 0..4 { g.service(v, 8, i as f32, 3.0); }
        let (at, mut first) = (lies(&g, v, KIND_WHEEL), 9.0f32);
        for (_, p, _) in &at { first = first.min(p.z.abs() - 0.055 - wide); }
        assert!(at.len() == 4 && first > 0.0, "a wheel begins {first:.2} m out of the side");
        run(&mut g, 3.0, &mut ev);
        let end = lies(&g, v, KIND_WHEEL);
        let (out, flat) = end.iter().fold((9.0f32, 1.0f32), |a, (_, p, q)| (a.0.min((p.z.abs() - wide).max(p.x.abs() - long)), a.1.min((*q * Vector::Z).y.abs())));
        for lid in 0..2 { g.service(v, 13, lid as f32, 0.0); }
        let low = lies(&g, v, KIND_LID).iter().map(|l| l.1.y).fold(9.0f32, f32::min);
        run(&mut g, 5.0, &mut ev);
        let lids = lies(&g, v, KIND_LID);
        if turn < 3 { println!("wheels begin {first:.2} m out of the side; after 3 s the nearest lies {out:.2} m off the body, axle {flat:.2} up; lids begin {low:.2} m up, after 5 s at {:.2?}", lids.iter().map(|l| l.1).collect::<Vec<_>>()); }
        assert!(out > 0.0 && flat > 0.9, "a wheel lies {out:.2} m off, its axle {flat:.2} up");
        for (which, p, _) in lids { assert!((p.z.abs() > wide || p.x.abs() > long) && p.y < 0.6, "turn {turn}: lid {which} lies at {p:.2?}"); }
    }
}

#[test]
fn a_blast_finds_the_walls_round_it() {
    // (a wall 3 m east of it, its face to the west; one 4 m north, which is -z; the blast at 0.6 m)
    let mut g = field(&[[3.5, 0.0, 1.2, 0.5, 6.0, 1.2, 0.0], [0.0, 4.5, 1.2, 6.0, 0.5, 1.2, 0.0]]);
    let _ = fresh(&mut g, 0.0, 2.0);
    run(&mut g, 0.3, &mut Vec::new());
    let w = g.blast_walls(0.0, 0.6, 0.0, 1.0);
    let way = |i: usize| [w[i * 3], w[i * 3 + 1], w[i * 3 + 2]].map(|x| (x * 10.0).round() / 10.0 + 0.0);
    println!("walls: {:?}", (0..8).map(way).collect::<Vec<_>>());
    assert_eq!((way(0), way(6)), ([3.0, -1.0, 0.0], [4.0, 0.0, 1.0]));
    // (south and west nothing stands, and the car two metres north is no wall)
    assert!([2, 3, 4].iter().all(|i| w[i * 3] == -1.0));
}

/// a car's shell of its own: its floor, roof, sides, bonnet and boot as a fine grid of points (the sedan's measures), and a wheel's points
fn shell() -> (Vec<f32>, Vec<f32>, Vec<u32>, Vec<u8>) {
    let (mut pos, mut nrm, mut idx, mut part) = (vec![], vec![], vec![], vec![]);
    let top = |x: f32| if x.abs() < 1.0 { 1.45 } else { 0.95 };
    for side in 0..4 {
        for i in 0..40 {
            for j in 0..12 {
                let (x, t) = (-2.2 + 4.4 * i as f32 / 39.0, j as f32 / 11.0);
                let (p, n) = match side {
                    0 => ([x, 0.3 + (top(x) - 0.3) * t, 0.85], [0.0, 0.0, 1.0]),
                    1 => ([x, 0.3 + (top(x) - 0.3) * t, -0.85], [0.0, 0.0, -1.0]),
                    2 => ([x, top(x), -0.85 + 1.7 * t], [0.0, 1.0, 0.0]),
                    _ => ([x, 0.3, -0.85 + 1.7 * t], [0.0, -1.0, 0.0]),
                };
                let k = part.len() as u32;
                if i < 39 && j < 11 { idx.extend([k, k + 1, k + 12, k + 1, k + 13, k + 12]); }
                pos.extend(p); nrm.extend(n); part.push(1);
            }
        }
    }
    pos.extend([1.3, 0.3, 0.8, 1.3, 0.6, 0.8, 1.6, 0.3, 0.8]); nrm.extend([0.0, 0.0, 1.0].repeat(3)); part.extend([128u8; 3]);
    (pos, nrm, idx, part)
}

#[test]
fn a_wreck_stands_on_its_rims_and_its_panels_are_bowed_out() {
    let mut g = field(&[]);
    let v = fresh(&mut g, 0.0, 0.0);
    let (pos, nrm, idx, part) = shell();
    g.set_mesh(0, &pos, &nrm, &idx, &part);
    run(&mut g, 1.0, &mut Vec::new());
    let stood = g.ph.w.bodies[g.vehicles[v as usize].as_ref().unwrap().body].translation().y;
    g.service(v, 7, 0.0, 0.0);
    // (at once: what its landing dents it by comes on top)
    run(&mut g, 0.02, &mut Vec::new());
    assert_eq!(g.deform(v as u32), pos.len());
    let bowed = g.def_pos.clone();
    run(&mut g, 6.0, &mut Vec::new());
    let car = g.vehicles[v as usize].as_ref().unwrap();
    let (on, flat) = (0..4).filter(|i| !car.health.gone(*i)).fold((0, 0), |a, i| (a.0 + 1, a.1 + (car.health.bits(i) & FLAT != 0) as u32));
    let low = g.ph.w.bodies[car.body].translation().y;
    assert!(!car.health.can_run() && !car.running);
    let (mut most, mut least, mut roof, mut door, mut lid, mut sill) = (0.0f32, 9.0f32, 0.0f32, 0.0f32, 0.0f32, 0.0f32);
    for i in 0..part.len() {
        let was = Vector::new(pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]);
        let m = Vector::new(bowed[3 * i], bowed[3 * i + 1], bowed[3 * i + 2]) - was;
        if part[i] == 128 || was.y < 0.31 { assert!(m.length() < 1e-4, "a wheel or the floor moved {m:?} at {was:?}"); continue; }
        most = most.max(m.length());
        // (out: never in, never down)
        assert!(m.y > -1e-4 && m.z * was.z > -1e-4, "inward {m:?} at {was:?}");
        if was.y > 1.44 { roof = roof.max(m.y); }
        if was.y > 0.94 && was.y < 0.96 && was.x.abs() > 1.3 { lid = lid.max(m.y); }
        if was.y > 0.6 && was.y < 0.9 && was.z.abs() > 0.84 { door = door.max(m.z.abs()); least = least.min(m.z.abs()); }
        if was.y < 0.42 { sill = sill.max(m.length()); }
    }
    println!("a wreck: {on} wheels on, {flat} flat; stood at {stood:.3}, now {low:.3}; panels out at most {most:.3}: roof {roof:.3} up, lids {lid:.3} up, doors {least:.3} to {door:.3} out, sills {sill:.3}");
    assert!(on == flat && roof > 0.03 && lid > 0.04 && door > 0.05 && least > 0.02 && most < 0.13);
    // ---- thirty of them: most come down on what is left of their wheels, lower than they stood
    let (mut stands, mut sum, mut lowest) = (0, 0.0f32, 9.0f32);
    for turn in 0..30 {
        let mut g = field(&[]);
        let v = fresh(&mut g, 0.0, 0.0);
        run(&mut g, 1.0, &mut Vec::new());
        for _ in 0..turn { g.life.roll(); }
        let was = g.ph.w.bodies[g.vehicles[v as usize].as_ref().unwrap().body].translation().y;
        g.service(v, 7, 0.0, 0.0);
        run(&mut g, 6.0, &mut Vec::new());
        let p = *g.ph.w.bodies[g.vehicles[v as usize].as_ref().unwrap().body].position();
        if (p.rotation * Vector::Y).y > 0.9 { stands += 1; sum += was - p.translation.y; lowest = lowest.min(was - p.translation.y); }
    }
    println!("of 30 wrecks {stands} stand, {:.3} m lower than they stood (the least {lowest:.3})", sum / stands.max(1) as f32);
    assert!(stands >= 20 && lowest > 0.02);
}

/// the field with people's own movements from the city's packs (None: a checkout without them)
fn peopled() -> Option<Game> {
    let root = concat!(env!("CARGO_MANIFEST_DIR"), "/../../public/data/v1/npc/");
    let (street, own) = (std::fs::read(format!("{root}clips.bin")).ok()?, std::fs::read(format!("{root}clips.game.bin")).ok()?);
    let mut names = Vec::new();
    for f in ["clips.json", "clips.game.json"] {
        let j: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(format!("{root}{f}")).ok()?).ok()?;
        names.extend(j["clips"].as_array()?.iter().map(|c| c["name"].as_str().unwrap_or("").to_string()));
    }
    let mut g = field(&[]);
    g.set_anim(&street, &own, &[]);
    let at = |n: &str| names.iter().position(|x| x == n).unwrap() as u32;
    g.set_gaits(at("idle"), at("walk"), at("jog"), at("run"), at("runFast"));
    g.set_drivers(&[0, 0]);
    g.player = g.char_spawn(0, 0, 0.0, 0.05, 30.0, 0.0);
    Some(g)
}

#[test]
fn whoever_is_in_it_when_it_blows_is_hurt_as_by_a_car() {
    use crate::character::State;
    let Some(mut g) = peopled() else { println!("no packs here: not run"); return };
    // (how long the player lies and how far from where they stood, until on their feet again)
    let lies = |g: &mut Game| {
        let (from, mut t) = (g.chars[g.player as usize].as_ref().unwrap().pos, 0.0);
        run(g, 0.05, &mut Vec::new());
        while t < 20.0 && g.chars[g.player as usize].as_ref().unwrap().state != State::Animated { run(g, 0.05, &mut Vec::new()); t += 0.05; }
        (t, (g.chars[g.player as usize].as_ref().unwrap().pos - from).length())
    };
    run(&mut g, 0.5, &mut Vec::new());
    // ---- struck by a car at 80 km/h: what the game does to the player
    let v = fresh(&mut g, -14.0, 30.0);
    let b = g.vehicles[v as usize].as_ref().unwrap().body;
    g.ph.w.bodies[b].set_linvel(Vector::new(22.0, 0.0, 0.0), true);
    let mut ev = Vec::new();
    let mut hit = false;
    for _ in 0..40 { run(&mut g, 0.05, &mut ev); if g.chars[g.player as usize].as_ref().unwrap().state == State::Down { hit = true; break; } }
    let by_car = lies(&mut g);
    // ---- at the wheel as it blows up
    let v = fresh(&mut g, 60.0, 0.0);
    g.possess(v);
    run(&mut g, 0.5, &mut ev);
    assert_eq!(g.possessed, v);
    g.service(v, 7, 0.0, 0.0);
    let in_it = lies(&mut g);
    // ---- out of it while it burns, and ten metres off by the time it goes
    let me = g.player;
    let p = g.chars[me as usize].as_ref().unwrap().pos;
    let v = fresh(&mut g, p.x as f64, p.z as f64 + 13.0);
    g.service(v, 9, 3.0, 0.0);
    run(&mut g, 2.0, &mut ev);
    ev.clear();
    let mut down = false;
    for _ in 0..80 {
        run(&mut g, 0.05, &mut ev);
        down |= g.chars[me as usize].as_ref().unwrap().state == State::Down;
    }
    let went = ev.iter().any(|e| e[0] == EV_BLAST);
    // ---- a driver of the street's at the wheel
    let v = fresh(&mut g, 200.0, 0.0);
    g.vehicle_set_driver(v as u32, true);
    ev.clear();
    g.service(v, 7, 0.0, 0.0);
    run(&mut g, 6.0, &mut ev);
    let killed = ev.iter().any(|e| e[0] == crate::injury::EV_KILLED);
    println!("the player struck at 80 km/h lies {:.1} s, {:.1} m off; at the wheel as it blows up {:.1} s, {:.1} m off; 13 m off as it goes ({went}): knocked down {down}; the street's driver killed {killed}", by_car.0, by_car.1, in_it.0, in_it.1);
    assert!(hit && went && !down && killed);
    assert!(in_it.0 > 3.5 && in_it.0 > by_car.0 * 0.75);
    assert!(!g.chars[me as usize].as_ref().unwrap().dead);
}
