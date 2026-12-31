//! Known cases: what people know breaks, breaks; what they know does not, does not.
use super::kinds::{KINDS, RAMS};
use super::table::*;
use super::*;

const HIGH: Caps = Caps { loose: 96, pieces: 14, voices: 10, scrapes: 3, soft: 2 };
fn kind(id: &str) -> u16 { KINDS.iter().position(|k| k.id == id).unwrap() as u16 }
fn ram(id: &str) -> u16 { RAM + RAMS.iter().position(|k| k.id == id).unwrap() as u16 }
fn world(ground: &str) -> (Phys, Matter) {
    let mut ph = Phys::new();
    let c = ColliderBuilder::cuboid(60.0, 0.5, 60.0).translation(Vector::new(0.0, -0.5, 0.0)).collision_groups(groups(G_GROUND, G_ALL)).user_data(mat_bits(by_id(ground)));
    ph.w.insert_collider(c, None);
    (ph, Matter::new(HIGH))
}
/// the same made of slabs side by side, level with one another, a seam every 5 m
fn seamed(ground: &str) -> (Phys, Matter) {
    let mut ph = Phys::new();
    for k in -8..8 {
        let c = ColliderBuilder::cuboid(60.0, 0.5, 2.5).translation(Vector::new(0.0, -0.5, k as f32 * 5.0 + 0.9)).collision_groups(groups(G_GROUND, G_ALL)).user_data(mat_bits(by_id(ground)));
        ph.w.insert_collider(c, None);
    }
    (ph, Matter::new(HIGH))
}
fn put(ph: &mut Phys, m: &mut Matter, id: u32, k: u16, h: f32) { m.place(ph, id, Placed { kind: k, at: Pose::from_translation(Vector::new(id as f32 * 5.0, h, 0.0)), own: vec![], touched: false }); }
fn run(ph: &mut Phys, m: &mut Matter, s: f32) { for _ in 0..(s / DT) as usize { m.step(ph); } }
/// does it break when let go from `h` m over that ground
fn breaks(k: &str, ground: &str, h: f32) -> bool { let (mut ph, mut m) = world(ground); put(&mut ph, &mut m, 0, kind(k), h); run(&mut ph, &mut m, 2.0); m.count[1] > 0 }
/// parts still in their place after it is struck, how many broke, and the striker's speed (km/h) a while after
fn struck(k: &str, by: &str, kmh: f32, secs: f32) -> (usize, u32, f32) {
    let (mut ph, mut m) = world("concrete");
    put(&mut ph, &mut m, 0, kind(k), 0.0);
    let r = &RAMS[(ram(by) - RAM) as usize];
    let s = m.throw(&mut ph, ram(by), Pose::from_translation(Vector::new(0.3, if r.wheels { 0.0 } else { 0.2 }, -6.0)) * Pose::from_rotation(Rotation::from_rotation_y(-std::f32::consts::FRAC_PI_2)), Vector::new(0.0, if r.wheels { 0.0 } else { 9.81 * 0.5 * 5.0 / (kmh / 3.6) }, kmh / 3.6), r.kg, 60.0).unwrap();
    run(&mut ph, &mut m, secs);
    let left = m.slot_of(0).map_or(0, |s| m.things[s].as_ref().unwrap().parts.iter().filter(|p| !p.gone).count());
    let v = m.things[s].as_ref().map_or(0.0, |t| ph.w.bodies[t.body].linvel().length() * 3.6);
    (left, m.count[1], v)
}

#[test]
fn rows_are_whole() {
    for (k, m) in MATS.iter().enumerate() {
        assert_eq!(by_id(m.id), k, "{} is there twice", m.id);
        assert!(m.parent.is_empty() || by_id(m.parent) > 0, "{}'s parent {}", m.id, m.parent);
        let b = Book::new();
        for f in 0..MAT_F { assert!(!b.mat(k, f).0.is_nan(), "{} has no field {f}", m.id); }
    }
    for p in PAIRS { assert!(by_id(p.0) > 0 && by_id(p.1) > 0, "{p:?}"); }
    for k in KINDS.iter() { assert!(k.parts.len() <= PARTS); for p in k.parts { assert!(by_id(p.mat) > 0, "{} {}", k.id, p.mat); } assert!(k.fill.0.is_empty() || by_id(k.fill.0) > 0); }
}
#[test]
fn weights_are_real() {
    let m = Matter::new(HIGH);
    let kg = |id: &str| -> f32 { let k = kind(id); def(k).iter().enumerate().map(|(i, d)| m.make_part(k, i, d, None).kg).sum() };
    for (id, lo, hi) in [("block", 28.0, 32.0), ("bottle", 0.25, 0.6), ("chair", 1.6, 3.6), ("tyre", 8.0, 16.0), ("drum", 12.0, 22.0), ("gas", 9.0, 18.0), ("table", 14.0, 32.0), ("roof_sheet", 3.5, 6.5), ("pot", 1.5, 6.0), ("coconut", 1.5, 2.6), ("carton", 0.2, 0.6), ("container_shop", 900.0, 1700.0), ("manhole", 50.0, 95.0), ("dummy", 65.0, 80.0), ("goat", 20.0, 40.0), ("car", 1100.0, 1500.0), ("cow", 250.0, 500.0)] {
        let w = kg(id);
        eprintln!("{id}: {w:.2} kg");
        assert!(w >= lo && w <= hi, "{id} weighs {w}");
    }
}
#[test]
fn what_breaks_when_dropped() {
    let mut bad = vec![];
    for (k, g, h, want) in [
        ("bottle", "concrete", 1.2, true), ("bottle", "concrete", 0.2, false), ("bottle", "grass", 1.2, false), ("bottle", "sand", 1.2, false),
        ("block", "concrete", 2.2, true), ("block", "concrete", 0.4, false), ("block", "sand", 1.5, false), ("tile", "concrete", 0.8, true),
        ("pot", "concrete", 1.0, true), ("tomatoes", "concrete", 1.5, true), ("coconut", "concrete", 9.0, true), ("coconut", "concrete", 1.0, false), ("yam", "concrete", 0.4, false),
        ("chair", "concrete", 0.8, false), ("jerrycan", "concrete", 0.6, false), ("jerrycan", "concrete", 6.0, true), ("tyre", "concrete", 4.0, false), ("plank", "concrete", 1.5, false), ("kerb", "concrete", 0.3, false),
    ] {
        let got = breaks(k, g, h);
        eprintln!("{k} from {h} m on {g}: {}", if got { "breaks" } else { "holds" });
        if got != want { bad.push((k, g, h, want)); }
    }
    assert!(bad.is_empty(), "wrong: {bad:?}");
}
#[test]
fn what_a_blow_does() {
    for (k, by, v, s) in [("block_wall", "stone", 45.0, 2.0), ("block_wall", "hammer", 45.0, 2.0), ("block_wall", "saloon", 10.0, 2.0), ("block_wall", "saloon", 30.0, 2.0), ("block_wall", "saloon", 60.0, 2.0), ("window", "stone", 45.0, 2.0), ("shop_glass", "stone", 45.0, 2.0), ("shop_glass", "person", 18.0, 2.0), ("shop_glass", "saloon", 20.0, 2.0),
        ("wood_kiosk", "person", 18.0, 2.0), ("wood_kiosk", "saloon", 50.0, 3.0), ("booth", "saloon", 40.0, 3.0), ("container_shop", "saloon", 40.0, 2.0), ("container_shop", "tipper", 50.0, 3.0), ("gate", "saloon", 15.0, 2.0), ("gate", "saloon", 60.0, 2.0), ("windscreen", "stone", 45.0, 2.0), ("polytank", "saloon", 40.0, 3.0), ("fence", "saloon", 50.0, 2.0), ("road_sign", "okada", 40.0, 2.0), ("bollard", "saloon", 40.0, 2.0)] {
        let (left, broke, after) = struck(k, by, v, s);
        eprintln!("{k} by {by} at {v}: {left} of {} parts stand, {broke} broke, it goes on at {after:.0} km/h", KINDS[kind(k) as usize].parts.len());
    }
    assert_eq!(struck("block_wall", "stone", 45.0, 2.0).0, 60, "a stone leaves a block wall standing");
    assert!(struck("block_wall", "saloon", 6.0, 2.0).0 >= 56, "a nudge leaves a block wall standing");
    let w = struck("block_wall", "saloon", 60.0, 2.0);
    assert!((8..45).contains(&w.0), "a car at 60 makes a hole its own width and leaves the ends: {} of 60", w.0);
    let w = struck("window", "stone", 45.0, 2.0);
    assert!(w.0 >= 7 && w.1 >= 1, "a stone takes one pane and leaves the rest: {w:?}");
    assert_eq!(struck("shop_glass", "stone", 30.0, 2.0).1, 0, "toughened glass stands a small stone");
    let w = struck("shop_glass", "saloon", 20.0, 2.0);
    assert!(w.1 >= 1, "a car at 20 breaks a shop front: {w:?}");
    assert_eq!(struck("wood_kiosk", "person", 18.0, 2.0).0, 11, "a kiosk stands a person");
    assert!(struck("wood_kiosk", "saloon", 50.0, 3.0).0 < 4, "and comes down under a car");
    assert_eq!(struck("gate", "saloon", 5.0, 2.0).0, 4, "a gate stands a nudge");
    assert!(struck("gate", "saloon", 40.0, 2.0).0 < 4 && struck("gate", "tipper", 40.0, 2.0).0 < 4, "and its leaves swing in before a car or a lorry");
    assert!(struck("bollard", "saloon", 15.0, 2.0).2 < 2.0, "a bollard stops a slow car");
    assert_eq!(struck("windscreen", "stone", 45.0, 2.0).1, 0, "a windscreen cracks and holds");
}
#[test]
fn it_floats_or_sinks() {
    for (k, want) in [("plank", true), ("coconut", true), ("drum", true), ("water_bottle", true), ("chair", true), ("block", false), ("stone", false), ("gas", true), ("tile", false), ("bamboo", true)] {
        let (mut ph, mut m) = world("concrete");
        m.tank = Some(Tank { min: Vector::new(-4.0, 0.0, -4.0), max: Vector::new(4.0, 2.0, 4.0) });
        put(&mut ph, &mut m, 0, kind(k), 2.3);
        run(&mut ph, &mut m, 8.0);
        let y = m.slot_of(0).map(|s| ph.w.bodies[m.things[s].as_ref().unwrap().body].center_of_mass().y).unwrap_or(-9.0);
        eprintln!("{k}: {y:.2}");
        assert_eq!(y > 1.3, want, "{k} rests at {y}");
    }
}
#[test]
fn rain_and_oil_are_slippery() {
    let far = |ground: &str, rain: f32| { let (mut ph, mut m) = world(ground); m.rain = rain; m.rain_felt = 1.0; let s = m.throw(&mut ph, SAMPLE + by_id("tyre") as u16, Pose::from_translation(Vector::new(0.0, 0.0, 0.0)) * Pose::from_rotation(Rotation::from_rotation_x(std::f32::consts::FRAC_PI_2)), Vector::new(8.0, 0.0, 0.0), 0.0, 60.0).unwrap(); run(&mut ph, &mut m, 5.0); ph.w.bodies[m.things[s].as_ref().unwrap().body].translation().x };
    let (dry, wet, grass) = (far("asphalt", 0.0), far("asphalt", 1.0), far("grass", 1.0));
    eprintln!("a tyre on its side at 8 m/s slides {dry:.1} m dry, {wet:.1} wet, {grass:.1} on wet grass");
    assert!(dry < wet && wet < grass);
}
#[test]
fn it_comes_back_when_left_and_not_before() {
    let (mut ph, mut m) = world("concrete");
    put(&mut ph, &mut m, 0, kind("bottle"), 1.5);
    run(&mut ph, &mut m, 2.0);
    assert!(m.count[1] > 0);
    assert_eq!(m.away(&mut ph, 3.0, 0.0, 60.0), 0);
    assert_eq!(m.away(&mut ph, 300.0, 0.0, 60.0), 1);
    assert_eq!(m.things.iter().flatten().count(), 1);
}
#[test]
fn caps_hold() {
    let (mut ph, mut m) = world("concrete");
    m.caps = Caps { loose: 32, pieces: 4, voices: 4, scrapes: 1, soft: 0 };
    for i in 0..40 { m.throw(&mut ph, kind("bottle"), Pose::from_translation(Vector::new(i as f32 * 0.5 - 10.0, 2.0, 0.0)), Vector::ZERO, 0.0, f32::INFINITY); }
    let mut most = 0;
    for _ in 0..300 { m.step(&mut ph); most = most.max(m.things.iter().flatten().filter(|t| t.age > 1).count()); }
    eprintln!("{most} pieces at the most, {} made", m.count[2]);
    assert!(most <= 32 && m.count[2] > 60);
}
#[test]
fn cloth_and_foam_bend() {
    let (mut ph, mut m) = world("concrete");
    put(&mut ph, &mut m, 0, kind("tarpaulin"), 0.0);
    put(&mut ph, &mut m, 1, kind("mattress"), 0.0);
    assert_eq!(m.soft_live, 2);
    m.throw(&mut ph, kind("bottle"), Pose::from_translation(Vector::new(5.0, 1.4, 0.0)), Vector::ZERO, 0.0, f32::INFINITY);
    m.throw(&mut ph, SAMPLE + by_id("coconut") as u16, Pose::from_translation(Vector::new(0.0, 2.6, 0.0)), Vector::ZERO, 0.0, f32::INFINITY);
    run(&mut ph, &mut m, 3.0);
    let s = m.things[m.slot_of(0).unwrap()].as_ref().unwrap().soft.unwrap();
    let low = ph.w.soft_bodies[s].particle_positions().fold(9.0f32, |a, p| a.min(p.y));
    eprintln!("the tarpaulin's lowest point is {low:.2} m, {} broke", m.count[1]);
    assert!(low > 0.8 && low < 1.95, "a coconut lies in it at {low}");
    assert_eq!(m.count[1], 0, "a bottle dropped on foam lives");
}
#[test]
fn pieces_weigh_what_it_did() {
    let mut d = Dice(5);
    for how in [Cut::Lumps, Cut::Shards, Cut::Splinters, Cut::Crumbs] {
        let h = Vector::new(0.4, 0.3, 0.05);
        let c = shatter::cut(&Solid::cuboid(h), h, Vector::new(0.1, 0.0, 0.05), 14, how, &mut d);
        let v: f32 = c.iter().map(|s| s.weigh().0).sum();
        assert!((v / (8.0 * h.x * h.y * h.z) - 1.0).abs() < 0.01 && c.len() > 8, "{} pieces, {v}", c.len());
    }
}

/// a yard with nothing done to it comes to rest: no blows, nothing awake, cloth too
#[test]
fn a_still_yard_sleeps() {
    let (mut ph, mut m) = world("concrete");
    for (i, k) in ["tarpaulin", "mattress", "rice", "carton", "table", "block_wall"].into_iter().enumerate() {
        m.place(&mut ph, i as u32, Placed { kind: kind(k), at: Pose::from_translation(Vector::new(i as f32 * 5.0, 0.0, 0.0)), own: vec![], touched: false });
    }
    run(&mut ph, &mut m, 6.0);
    let n = m.count[0];
    run(&mut ph, &mut m, 4.0);
    assert_eq!(m.count[0], n, "still knocking");
    assert!(ph.w.soft_bodies.iter().all(|(_, s)| s.is_sleeping()), "a cloth that never sleeps");
}

/// a vehicle sounds of a car: never of a container, nor of a bar of steel
#[test]
fn a_car_does_not_ring() {
    for r in RAMS.iter().filter(|r| ["okada", "saloon", "trotro", "tipper"].contains(&r.id)) {
        let (set, _) = Book::new().mat(by_id(r.mat), f::SOUND);
        assert_eq!(SETS[set as usize].id, "vehicle", "{}", r.id);
    }
}

/// how far a thing has gone, how deep it is caved in, and how many of its parts are still on it
fn shoved(k: &str, by: &str, kmh: f32) -> (f32, f32, usize, f32) {
    let (mut ph, mut m) = world("concrete");
    put(&mut ph, &mut m, 0, kind(k), 0.0);
    let kg: f32 = m.things[m.slot_of(0).unwrap()].as_ref().unwrap().parts.iter().map(|p| p.kg).sum();
    let r = &RAMS[(ram(by) - RAM) as usize];
    let reach = if let kinds::Shape::Cuboid(x, _, _) = r.shape { x } else { 0.3 };
    m.throw(&mut ph, ram(by), Pose::from_translation(Vector::new(0.3, 0.0, 2.2 + reach)) * Pose::from_rotation(Rotation::from_rotation_y(std::f32::consts::FRAC_PI_2)), Vector::new(0.0, 0.0, -kmh / 3.6), 0.0, 60.0);
    run(&mut ph, &mut m, 4.0);
    let t = m.things[m.slot_of(0).unwrap()].as_ref().unwrap();
    (ph.w.bodies[t.body].translation().length(), t.bent.iter().fold(0.0, |a, b| a.max(b.deep)), t.parts.iter().filter(|p| !p.gone).count(), kg)
}
/// welded steel caves in and is shoved along whole; the harder it is struck the deeper and the further
#[test]
fn welded_things_cave_in_whole() {
    for (k, by, v) in [("container_shop", "person", 18.0), ("car", "saloon", 40.0), ("container_shop", "saloon", 10.0), ("container_shop", "saloon", 20.0), ("container_shop", "saloon", 40.0), ("container_shop", "saloon", 70.0), ("container_shop", "tipper", 40.0), ("booth", "person", 18.0), ("booth", "saloon", 40.0)] {
        let (far, deep, left, kg) = shoved(k, by, v);
        eprintln!("{k} ({kg:.0} kg) by {by} at {v}: caved in {:.0} cm, shoved {far:.1} m, {left} parts on it", deep * 100.0);
        let welds = KINDS[kind(k) as usize].parts.iter().filter(|p| p.set.contains(&(f::HOLD, HOLD_WELD))).count();
        assert!(left >= welds, "{k} by {by} at {v} came apart: {left} of {welds}");
    }
    let (a, b) = (shoved("container_shop", "saloon", 20.0), shoved("container_shop", "saloon", 60.0));
    assert!(b.1 > a.1 * 1.5 && b.0 > a.0, "{a:?} {b:?}");
    // (a band chosen by hand: the whole push goes in at the middle of the bumper, none of it lost to spinning the box)
    assert!((0.1..0.75).contains(&b.1), "at 60 it caves in {} m", b.1);
}
#[test]
fn a_sign_folds_and_stays() {
    let (mut ph, mut m) = world("concrete");
    put(&mut ph, &mut m, 0, kind("road_sign"), 0.0);
    m.throw(&mut ph, ram("saloon"), Pose::from_translation(Vector::new(0.0, 0.0, 6.0)) * Pose::from_rotation(Rotation::from_rotation_y(std::f32::consts::FRAC_PI_2)), Vector::new(0.0, 0.0, -11.0), 0.0, 3.0);
    run(&mut ph, &mut m, 6.0);
    let t = m.things[m.slot_of(0).unwrap()].as_ref().unwrap();
    let b = &ph.w.bodies[t.body];
    let up = (*b.rotation() * Vector::Y).y;
    eprintln!("the sign leans to {up:.2}, its foot at {:?}", b.position().transform_point(Vector::ZERO));
    assert!(up < 0.6 && b.position().transform_point(Vector::ZERO).length() < 0.25 && !t.parts[0].gone);
}

/// one pair at one speed, told in numbers: what stands of the thing, how far each side went in, the striker's speed just after
/// and at the end, how far the thing went and how high its highest loose part flew
struct Told { left: usize, of: usize, broke: u32, mine: f32, its: f32, just: f32, end: f32, went: f32, high: f32, lean: f32, water: f32, spun: f32 }
fn tell(k: &str, by: &str, kmh: f32, x: f32, h: f32) -> Told {
    let (mut ph, mut m) = world("asphalt");
    put(&mut ph, &mut m, 0, kind(k), 0.0);
    let r = &RAMS[(ram(by) - RAM) as usize];
    let reach = if let kinds::Shape::Cuboid(x, _, _) = r.shape { if r.wheels { x } else { 0.3 } } else { 0.3 };
    let half = def(kind(k)).iter().map(|p| { let (_, _, h) = volumes(&Form::Of(p.shape), 0.0); p.at[2] + h.z.max(h.x.min(h.y)) }).fold(0.0f32, f32::max);
    let gap = 0.5;
    let v = kmh / 3.6;
    let h = if h > 0.0 { h - r.up } else { h };
    let at = Pose::from_translation(Vector::new(x, h, half + reach + gap)) * Pose::from_rotation(Rotation::from_rotation_y(std::f32::consts::FRAC_PI_2));
    let back = std::env::var("BACK").is_ok();
    let (at, v) = if back { (Pose::from_translation(Vector::new(x, h, -half - reach - gap)) * Pose::from_rotation(Rotation::from_rotation_y(-std::f32::consts::FRAC_PI_2)), -v) } else { (at, v) };
    let s = m.throw(&mut ph, ram(by), at, Vector::new(0.0, 0.0, -v), if r.wheels { 0.0 } else { r.kg }, 60.0).unwrap();
    let v = v.abs();
    let start = ph.w.bodies[m.things[m.slot_of(0).unwrap()].as_ref().unwrap().body].translation();
    let mut o = Told { left: 0, of: def(kind(k)).len(), broke: 0, mine: 0.0, its: 0.0, just: 0.0, end: 0.0, went: 0.0, high: 0.0, lean: 0.0, water: 0.0, spun: 0.0 };
    let hit = gap / v;
    let n = (4.0 / DT) as usize;
    for i in 0..n {
        m.step(&mut ph);
        let t = i as f32 * DT;
        if let Some(q) = m.things[s].as_ref() {
            let c = ph.w.bodies[q.body].linvel().length() * 3.6;
            if std::env::var("TRACE").is_ok() && i % 2 == 0 && t < hit + 1.0 { eprintln!("t{t:.3} striker {c:.1} km/h at {:.2?}", ph.w.bodies[q.body].translation().to_array()); }
            if t < hit + 0.3 { o.just = c; }
            o.end = c;
            o.mine = q.bent.iter().fold(0.0, |a: f32, b| a.max(b.deep));
        }
        if let Some(q) = m.slot_of(0).and_then(|s| m.things[s].as_ref()) {
            let b = &ph.w.bodies[q.body];
            o.its = q.bent.iter().fold(0.0, |a: f32, b| a.max(b.deep));
            o.left = q.parts.iter().filter(|p| !p.gone).count();
            o.went = (b.translation() - start).length();
            o.lean = (*b.rotation() * Vector::Y).y.clamp(-1.0, 1.0).acos().to_degrees();
            o.high = o.high.max(b.center_of_mass().y);
            o.spun = q.rack.length();
        } else { o.left = 0; }
    }
    o.broke = m.count[1];
    o.water = m.hook.puddles.iter().map(|p| p.l).sum();
    o
}
#[test]
#[ignore]
fn table() {
    for (by, h) in [("saloon", 0.0), ("tipper", 0.0), ("okada", 0.0), ("person", 0.0), ("hammer", 1.0), ("stone", 1.3)] {
        let v: &[f32] = match by { "saloon" => &[15.0, 40.0, 70.0], "tipper" => &[15.0, 50.0], "okada" => &[20.0, 45.0], "person" => &[10.0, 20.0], "hammer" => &[35.0], _ => &[50.0] };
        eprintln!("\n== {by}: thing, km/h | stand of, broke | depth of striker, of thing (cm) | km/h just after, at end | went m, high m, lean deg, frame over m, litres out");
        for k in KINDS.iter() {
            for v in v {
                let t = tell(k.id, by, *v, 0.15, h);
                eprintln!("{:15} {:3} | {:2}/{:2} {:2} | {:3.0} {:3.0} | {:3.0} {:3.0} | {:5.1} {:4.1} {:4.0} {:.2} {:.0}", k.id, v, t.left, t.of, t.broke, t.mine * 100.0, t.its * 100.0, t.just, t.end, t.went, t.high, t.lean, t.spun, t.water);
            }
        }
    }
}

/// one pair, told blow by blow: TRACE=1 PAIR=saloon,block_wall,40,0.15,0
#[test]
#[ignore]
fn trace() {
    let p = std::env::var("PAIR").unwrap();
    let p: Vec<&str> = p.split(',').collect();
    let n = |i: usize| p[i].parse::<f32>().unwrap();
    let t = tell(p[1], p[0], n(2), n(3), n(4));
    eprintln!("{} of {} stand, {} broke, striker in {:.2}, thing in {:.2}, {:.0} km/h after, went {:.1}, high {:.1}, lean {:.0}, over {:.2}, out {:.0}", t.left, t.of, t.broke, t.mine, t.its, t.just, t.went, t.high, t.lean, t.spun, t.water);
}

/// how a body flies: its middle, its lean, and the car's speed, every twentieth of a second. PAIR as for trace
#[test]
#[ignore]
fn flight() {
    for (v, k) in [(15.0f32, "dummy"), (40.0, "dummy"), (70.0, "dummy"), (40.0, "goat"), (40.0, "cow")] {
        let (mut ph, mut m) = world("asphalt");
        put(&mut ph, &mut m, 0, kind(k), 0.0);
        let s = m.throw(&mut ph, ram("saloon"), Pose::from_translation(Vector::new(0.2, 0.0, 2.6)) * Pose::from_rotation(Rotation::from_rotation_y(std::f32::consts::FRAC_PI_2)), Vector::new(0.0, 0.0, -v / 3.6), 0.0, 60.0).unwrap();
        eprint!("{k} at {v}: ");
        for i in 0..300 {
            m.step(&mut ph);
            if i % 12 == 0 { let b = &ph.w.bodies[m.things[m.slot_of(0).unwrap()].as_ref().unwrap().body]; let c = &ph.w.bodies[m.things[s].as_ref().unwrap().body]; let p = b.center_of_mass(); eprint!("[{:.1} up {:.1}, {:.0}deg, car {:.1} {:.0}] ", -p.z, p.y, (*b.rotation() * Vector::Y).y.clamp(-1.0, 1.0).acos().to_degrees(), -c.translation().z, c.linvel().length() * 3.6); }
        }
        eprintln!();
    }
    // the rider goes on when the bike stops
    let (mut ph, mut m) = world("asphalt");
    put(&mut ph, &mut m, 0, kind("container_shop"), 0.0);
    m.throw(&mut ph, ram("okada"), Pose::from_translation(Vector::new(0.0, 0.0, 3.0)) * Pose::from_rotation(Rotation::from_rotation_y(std::f32::consts::FRAC_PI_2)), Vector::new(0.0, 0.0, -12.0), 0.0, 60.0).unwrap();
    for i in 0..240 { m.step(&mut ph); if i % 20 == 0 { for t in m.things.iter().flatten().filter(|t| t.kind == ram("okada")) { let b = &ph.w.bodies[t.body]; let p = b.center_of_mass(); eprint!("{}{} [{:.1} up {:.1} {:.0}km/h] ", t.age, t.parts.len(), -p.z, p.y, b.linvel().length() * 3.6); } eprintln!(); } }
    // a sledgehammer at one place in a wall, again and again
    let (mut ph, mut m) = world("asphalt");
    put(&mut ph, &mut m, 0, kind("block_wall"), 0.0);
    for n in 1..9 {
        let r = &RAMS[(ram("hammer") - RAM) as usize];
        m.throw(&mut ph, ram("hammer"), Pose::from_translation(Vector::new(0.0, 1.0 - r.up, 0.6)) * Pose::from_rotation(Rotation::from_rotation_y(std::f32::consts::FRAC_PI_2)), Vector::new(0.0, 0.0, -10.0), r.kg, 1.0);
        run(&mut ph, &mut m, 1.2);
        let t = m.things[m.slot_of(0).unwrap()].as_ref().unwrap();
        eprintln!("blow {n}: {} of 60 stand, {} broke, most worn {:.2}, marks {}", t.parts.iter().filter(|p| !p.gone).count(), m.count[1], t.parts.iter().map(|p| p.wear).fold(0.0, f32::max), t.parts.iter().map(|p| p.marks.len()).sum::<usize>());
    }
}

/// what is struck goes the way that thing goes: up onto the bonnet, over the bars, a hole on the third blow
#[test]
fn hits_look_like_themselves() {
    let car = tell("car", "saloon", 40.0, 0.15, 0.0);
    assert!(car.mine > 0.04 && car.its > 0.15 && car.just < 25.0 && car.just > 8.0, "two cars crush and go on together: {:.2} {:.2} {:.0}", car.mine, car.its, car.just);
    let tank = tell("polytank", "saloon", 40.0, 0.15, 0.0);
    assert!(tank.water > 100.0, "a full tank pours: {:.0} l", tank.water);
    let pole = tell("concrete_pole", "saloon", 40.0, 0.15, 0.0);
    assert!(pole.just < 6.0 && pole.mine > 0.3, "a pole stops a car, which crushes: {:.0} km/h {:.2} m", pole.just, pole.mine);
    let sign = tell("road_sign", "saloon", 40.0, 0.15, 0.0);
    assert!(sign.just > 28.0 && sign.lean > 40.0, "a sign lies down before it: {:.0} km/h {:.0} deg", sign.just, sign.lean);
    // a person is taken up, not run into the ground
    let (mut ph, mut m) = world("asphalt");
    put(&mut ph, &mut m, 0, kind("dummy"), 0.0);
    m.throw(&mut ph, ram("saloon"), Pose::from_translation(Vector::new(0.2, 0.0, 2.6)) * Pose::from_rotation(Rotation::from_rotation_y(std::f32::consts::FRAC_PI_2)), Vector::new(0.0, 0.0, -40.0 / 3.6), 0.0, 60.0);
    let (mut high, mut far) = (0.0f32, 0.0f32);
    for _ in 0..360 { m.step(&mut ph); let p = ph.w.bodies[m.things[m.slot_of(0).unwrap()].as_ref().unwrap().body].center_of_mass(); high = high.max(p.y); far = -p.z; }
    assert!(high > 1.05 && (8.0..25.0).contains(&far), "up {high:.2} m, thrown {far:.1} m");
    // a sledgehammer pits a wall before it goes through
    let (mut ph, mut m) = world("asphalt");
    put(&mut ph, &mut m, 0, kind("block_wall"), 0.0);
    let r = &RAMS[(ram("hammer") - RAM) as usize];
    let mut through = 0;
    for n in 1..9 {
        m.throw(&mut ph, ram("hammer"), Pose::from_translation(Vector::new(0.0, 1.0 - r.up, 0.6)) * Pose::from_rotation(Rotation::from_rotation_y(std::f32::consts::FRAC_PI_2)), Vector::new(0.0, 0.0, -10.0), r.kg, 1.0);
        run(&mut ph, &mut m, 1.2);
        if through == 0 && m.count[1] > 0 { through = n; }
    }
    assert!((2..8).contains(&through), "through on blow {through}");
}

/// where every piece of a struck thing ends up: PAIR as for trace, BACK from its other side
#[test]
#[ignore]
fn wreck() {
    let pair = std::env::var("PAIR").unwrap();
    let q: Vec<&str> = pair.split(',').collect();
    let (mut ph, mut m) = world("asphalt");
    put(&mut ph, &mut m, 0, kind(q[1]), 0.0);
    let w = if std::env::var("BACK").is_ok() { 1.0 } else { -1.0 };
    m.throw(&mut ph, ram(q[0]), Pose::from_translation(Vector::new(q[3].parse().unwrap(), 0.0, (-3.6 - if let kinds::Shape::Cuboid(x, ..) = RAMS[(ram(q[0]) - RAM) as usize].shape { x } else { 0.0 }) * w)) * Pose::from_rotation(Rotation::from_rotation_y(-std::f32::consts::FRAC_PI_2 * w)), Vector::new(0.0, 0.0, w * q[2].parse::<f32>().unwrap() / 3.6), 0.0, 60.0).unwrap();
    for i in 0..480 {
        m.step(&mut ph);
        if i % if std::env::var("FINE").is_ok() { 4 } else { 40 } != 3 { continue; }
        eprintln!("t{:.2}", (i + 1) as f32 * DT);
        for t in m.things.iter().flatten() {
            let b = &ph.w.bodies[t.body];
            let p = b.position() * t.parts.iter().find(|p| !p.gone).unwrap().at;
            let names: Vec<&str> = t.parts.iter().filter(|p| !p.gone).map(|p| if t.kind >= RAM { "striker" } else { def(t.kind)[p.nth as usize].name }).take(3).collect();
            eprintln!("  {names:?} at {:.2?} own up {:.2} v {:.2} w {:.2?} bent {:.2?}", p.translation.to_array(), (p.rotation * Vector::Y).y, b.linvel().length(), b.angvel().to_array(), t.bent.iter().map(|m| (m.deep, m.at.to_array(), m.n.to_array())).collect::<Vec<_>>());
        }
    }
}

/// what is heard when they meet, in order: PAIRS=striker,thing,kmh,x;...
#[test]
#[ignore]
fn noise() {
    for pair in std::env::var("PAIRS").unwrap().split(';') {
        let q: Vec<&str> = pair.split(',').collect();
        let (mut ph, mut m) = world("asphalt");
        put(&mut ph, &mut m, 0, kind(q[1]), 0.0);
        let h = q.get(4).map_or(0.0, |h| h.parse().unwrap());
        m.throw(&mut ph, ram(q[0]), Pose::from_translation(Vector::new(q[3].parse().unwrap(), h, -3.0 - if let kinds::Shape::Cuboid(x, ..) = RAMS[(ram(q[0]) - RAM) as usize].shape { x } else { 1.0 })) * Pose::from_rotation(Rotation::from_rotation_y(-std::f32::consts::FRAC_PI_2)), Vector::new(0.0, 0.0, q[2].parse::<f32>().unwrap() / 3.6), 0.0, 60.0).unwrap();
        let mut heard = vec![];
        for i in 0..480 {
            m.ev.clear();
            m.step(&mut ph);
            for e in m.ev.chunks_exact(12) {
                if e[0] == EV_SOUND { heard.push(format!("{:.2}s {}{}{} {:.0}dB x{:.2}", i as f32 * DT, SETS[e[4] as usize].id, if e[6] > 0.0 { "!" } else { "" }, if e[8] > 0.0 { "~" } else { "" }, 20.0 * e[5].log10(), e[7])); }
            }
        }
        eprintln!("== {pair}: {} plays\n   {}", heard.len(), heard.iter().take(22).cloned().collect::<Vec<_>>().join(", "));
    }
}

/// a vehicle into a welded box from its open side, from eight run-ups, both ways round, on one floor and on slabs side by side: how far its nose got past
/// the far wall as it is bent (m), and how upright the box stayed at worst
fn run_into(by: &str, k: &str, kmh: f32) -> Vec<(f32, f32)> {
    let r = &RAMS[(ram(by) - RAM) as usize];
    let kinds::Shape::Cuboid(nose, ..) = r.shape else { return vec![] };
    let mut o = vec![];
    for (turned, ground, seams) in [(false, "asphalt", false), (true, "asphalt", true), (true, "concrete", true)] {
        for i in 0..8 {
            let (mut ph, mut m) = if seams { seamed(ground) } else { world(ground) };
            let w = if turned { 1.0 } else { -1.0 };
            m.place(&mut ph, 0, Placed { kind: kind(k), at: Pose::from_rotation(Rotation::from_rotation_y(if turned { std::f32::consts::PI } else { 0.0 })), own: vec![], touched: false });
            let s = m.throw(&mut ph, ram(by), Pose::from_translation(Vector::new(0.0, 0.0, (3.0 + nose + i as f32 * 0.043) * w)) * Pose::from_rotation(Rotation::from_rotation_y(std::f32::consts::FRAC_PI_2 * w)), Vector::new(0.0, 0.0, -kmh / 3.6 * w), 0.0, 60.0).unwrap();
            let (mut out, mut up) = (f32::NEG_INFINITY, 1.0f32);
            for _ in 0..360 {
                m.step(&mut ph);
                let (Some(a), Some(t)) = (m.things[s].as_ref(), m.slot_of(0).and_then(|s| m.things[s].as_ref())) else { break };
                let (a, b) = (ph.w.bodies[a.body].position(), ph.w.bodies[t.body].position());
                let deep = t.bent.iter().filter(|m| m.n.z > 0.5 && m.at.z > 0.0).fold(0.0f32, |x, m| x.max(m.deep));
                out = out.max(b.inverse_transform_point(a.transform_point(Vector::new(nose, 0.0, 0.0))).z - 1.19 - deep);
                up = up.min((b.rotation * Vector::Y).y);
            }
            o.push((out, up));
        }
    }
    o
}
/// nothing drives through a container, whatever its run-up
#[test]
fn a_container_holds_what_drives_into_it() {
    for (by, kmh) in [("tipper", 50.0), ("saloon", 40.0), ("saloon", 70.0)] {
        let o = run_into(by, "container_shop", kmh);
        assert!(o.iter().all(|(out, up)| *out < 0.35 && *up > 0.9), "{by} at {kmh}: {o:.2?}");
    }
}
/// two vehicles go into one another as far as both are dented and no further, and both are dented
#[test]
fn two_cars_stop_at_their_dents() {
    for (by, kmh) in [("saloon", 50.0f32), ("saloon", 70.0), ("saloon", 90.0), ("trotro", 70.0), ("tipper", 70.0)] {
        for (i, seams) in [(0, false), (1, true), (2, false), (3, true)] {
            let kinds::Shape::Cuboid(nose, ..) = RAMS[(ram(by) - RAM) as usize].shape else { continue };
            let (mut ph, mut m) = if seams { seamed("asphalt") } else { world("asphalt") };
            m.place(&mut ph, 0, Placed { kind: kind("car"), at: Pose::IDENTITY, own: vec![], touched: false });
            let s = m.throw(&mut ph, ram(by), Pose::from_translation(Vector::new(0.0, 0.0, 3.0 + nose + i as f32 * 0.07)) * Pose::from_rotation(Rotation::from_rotation_y(std::f32::consts::FRAC_PI_2)), Vector::new(0.0, 0.0, -kmh / 3.6), 0.0, 60.0).unwrap();
            for step in 0..480 {
                m.step(&mut ph);
                let (a, t) = (m.things[s].as_ref().unwrap(), m.things[m.slot_of(0).unwrap()].as_ref().unwrap());
                let deep = |t: &Thing| t.bent.iter().fold(0.0f32, |x, m| x.max(m.deep));
                let (a_at, t_at) = (ph.w.bodies[a.body].position(), ph.w.bodies[t.body].position());
                let past = 0.88 - t_at.inverse_transform_point(a_at.transform_point(Vector::new(nose, 0.0, 0.0))).z;
                // (in the crash itself two steps of its way further: that is when they are found touching; and they are eased out, not flung)
                let slack = if step < 479 { 0.12 + kmh / 3.6 * DT * 2.0 } else { 0.15 };
                assert!(past < deep(a) + deep(t) + slack, "{by} at {kmh}, run-up {i}, step {step}: {past:.2} m in, dented {:.2} and {:.2}", deep(a), deep(t));
                if step == 479 && by == "saloon" { assert!(deep(a) > 0.1 && deep(t) > deep(a), "{by} at {kmh}: {:.2} {:.2}", deep(a), deep(t)); }
            }
        }
    }
}
/// the same told for any pair: PAIRS=striker,thing,kmh;...
#[test]
#[ignore]
fn held() {
    for pair in std::env::var("PAIRS").unwrap().split(';') {
        let q: Vec<&str> = pair.split(',').collect();
        let o = run_into(q[0], q[1], q[2].parse().unwrap());
        eprintln!("== {pair}: nose past its far wall (m) and lowest up\n   {}", o.iter().map(|(a, b)| format!("{a:.2}/{b:.2}")).collect::<Vec<_>>().chunks(8).map(|c| c.join("  ")).collect::<Vec<_>>().join("\n   "));
    }
}

/// how long its steps take, the longest first: PAIR=striker,thing,kmh
#[test]
#[ignore]
fn slowest() {
    let pair = std::env::var("PAIR").unwrap();
    let q: Vec<&str> = pair.split(',').collect();
    let (mut ph, mut m) = world("asphalt");
    put(&mut ph, &mut m, 0, kind(q[1]), 0.0);
    let kinds::Shape::Cuboid(nose, ..) = RAMS[(ram(q[0]) - RAM) as usize].shape else { return };
    m.throw(&mut ph, ram(q[0]), Pose::from_translation(Vector::new(0.0, 0.0, 3.0 + nose)) * Pose::from_rotation(Rotation::from_rotation_y(std::f32::consts::FRAC_PI_2)), Vector::new(0.0, 0.0, -q[2].parse::<f32>().unwrap() / 3.6), 0.0, 60.0);
    let mut took = vec![];
    for i in 0..360 {
        let t = std::time::Instant::now();
        m.step(&mut ph);
        took.push((t.elapsed().as_micros() as f32 * 0.001, i, m.things.iter().flatten().count(), ph.w.bodies.len()));
    }
    took.sort_by(|a, b| b.0.total_cmp(&a.0));
    eprintln!("ms, step, things, bodies: {:.2?}", &took[..12]);
}

/// the same as the page's worker does it, two steps a frame and what they changed made into triangles
#[test]
#[ignore]
fn frames() {
    let pair = std::env::var("PAIR").unwrap();
    let q: Vec<&str> = pair.split(',').collect();
    let mut y = super::yard::Yard::new(96, 14, 10, 3, 2);
    y.floor(by_id("concrete"), -60.0, -60.0, 60.0, 60.0, 0.0);
    y.place(0, kind(q[1]), 0.0, 0.0, 0.0, 0.0, &[]);
    for _ in 0..60 { y.step(1.0 / 60.0); while y.mesh_next() >= 0 {} }
    let kinds::Shape::Cuboid(nose, ..) = RAMS[(ram(q[0]) - RAM) as usize].shape else { return };
    y.throw(ram(q[0]), 0.0, 0.0, 3.0 + nose, 0.0, 0.0, -q[2].parse::<f32>().unwrap() / 3.6, 0.0, 14.0);
    let mut took = vec![];
    for i in 0..120 {
        let t = std::time::Instant::now();
        y.step(1.0 / 60.0);
        let a = t.elapsed().as_micros() as f32 * 0.001;
        let mut n = 0;
        while y.mesh_next() >= 0 { n += 1; if n == 24 { break; } }
        took.push((t.elapsed().as_micros() as f32 * 0.001, a, i, n));
    }
    took.sort_by(|a, b| b.0.total_cmp(&a.0));
    eprintln!("ms, of it steps, frame, meshes: {:.2?}", &took[..14]);
}

/// a tarpaulin run through by anything on wheels tears without stopping the engine, and leaves nothing behind when it is put back
#[test]
fn a_torn_tarpaulin_is_let_go() {
    let mut torn = 0;
    for by in ["okada", "saloon", "trotro", "tipper"] {
        for kmh in [15.0f32, 40.0, 70.0] {
            let (mut ph, mut m) = world("asphalt");
            put(&mut ph, &mut m, 0, kind("tarpaulin"), 0.0);
            m.throw(&mut ph, ram(by), Pose::from_translation(Vector::new(0.1, 0.0, 6.0)) * Pose::from_rotation(Rotation::from_rotation_y(std::f32::consts::FRAC_PI_2)), Vector::new(0.0, 0.0, -kmh / 3.6), 0.0, 60.0);
            run(&mut ph, &mut m, 3.0);
            if ph.w.soft_bodies.iter().count() > 1 { torn += 1; }
            m.restore(&mut ph, 0);
            assert_eq!(ph.w.soft_bodies.iter().count(), 1, "{by} at {kmh}: torn pieces left behind");
        }
    }
    eprintln!("torn apart {torn} of 12");
}

// ---------------------------------------------------------------- the sounds table (playground/sounds.html, tools/sound/table.mjs)
/// what is heard for `secs`: [ms, set, loudness in thousandths, 1 the harder recordings + 2 a scrape, pitch in hundredths], the first 24
fn listen(ph: &mut Phys, m: &mut Matter, secs: f32) -> String {
    let (mut o, mut n) = (String::new(), 0);
    for i in 0..(secs / DT) as usize {
        m.ev.clear();
        m.step(ph);
        for e in m.ev.chunks_exact(12).filter(|e| e[0] == EV_SOUND) {
            if n < 24 { o += &format!("{}[{:.0},{},{:.0},{},{:.0}]", if n > 0 { "," } else { "" }, i as f32 * DT * 1000.0, e[4], (e[5] * 1000.0).max(1.0), (e[6] > 0.0) as u8 + 2 * (e[8] > 0.0) as u8, e[7] * 100.0); }
            n += 1;
        }
    }
    o
}
/// how it was left: parts in their place, of how many, how many broke, litres run out, how far it caved in (cm), the striker's own front (cm)
fn left(m: &Matter, k: u16, by: Option<usize>) -> String {
    let deep = |s: Option<usize>| s.and_then(|s| m.things[s].as_ref()).map_or(0.0, |t| t.bent.iter().fold(0.0f32, |a, b| a.max(b.deep)) * 100.0);
    let slot = m.slot_of(0);
    let here = slot.and_then(|s| m.things[s].as_ref()).map_or(0, |t| t.parts.iter().filter(|p| !p.gone).count());
    format!("[{here},{},{},{:.0},{:.0},{:.0}]", def(k).len(), m.count[1], m.hook.puddles.iter().map(|p| p.l).sum::<f32>(), deep(slot), deep(by))
}
/// every thing struck by every striker at three speeds, let go on three grounds, every ground walked on: the engine's own word, as JSON into $SOUNDS
#[test]
#[ignore]
fn sounds_table() {
    let out = std::env::var("SOUNDS").unwrap();
    let hits: Vec<String> = std::thread::scope(|s| {
        let all: Vec<usize> = (0..RAMS.len()).collect();
        let hs: Vec<_> = all.chunks(3).map(|c| { let c = c.to_vec(); s.spawn(move || c.iter().flat_map(|r| of_ram(*r)).collect::<Vec<_>>()) }).collect();
        hs.into_iter().flat_map(|h| h.join().unwrap()).collect()
    });
    let mut drops = vec![];
    for (n, k) in KINDS.iter().enumerate() {
        // (what is let go is what is loose: what stands by itself in the ground is not)
        if def(n as u16).iter().any(|p| p.set.iter().any(|s| s.0 == f::HOLD && matches!(s.1, HOLD_FIXED | HOLD_ROOT | HOLD_UNTIL | HOLD_NAIL))) || matches!(k.id, "container_shop" | "booth" | "car" | "guard_rail" | "polytank") { continue; }
        for g in ["concrete", "ground", "sand"] {
            let (mut ph, mut m) = world(g);
            put(&mut ph, &mut m, 0, n as u16, 1.2);
            let l = listen(&mut ph, &mut m, 2.5);
            drops.push(format!("[\"{}\",\"{g}\",{},[{l}]]", k.id, left(&m, n as u16, None)));
        }
    }
    let mut steps = vec![];
    for g in MATS.iter().filter(|m| m.group == "Ground" || matches!(m.id, "concrete" | "ceramic" | "terrazzo" | "wood" | "steel" | "roofing" | "water")) {
        for run in [false, true] {
            let (ph, mut m) = world(g.id);
            m.ev.clear();
            m.foot(ph.time, Vector::ZERO, by_id(g.id), run);
            let e: Vec<String> = m.ev.chunks_exact(12).filter(|e| e[0] == EV_SOUND).map(|e| format!("[0,{},{:.0},{},{:.0}]", e[4], e[5] * 1000.0, (e[6] > 0.0) as u8, e[7] * 100.0)).collect();
            steps.push(format!("[\"{}\",{},[{}]]", g.id, run as u8, e.join(",")));
        }
    }
    let m0 = world("concrete").1;
    let num = |m: usize, k: usize| m0.book.mat(m, k).0;
    let mats: Vec<String> = MATS.iter().enumerate().skip(1).map(|(i, m)| format!("{{\"id\":\"{}\",\"name\":\"{}\",\"group\":\"{}\",\"set\":{},\"pitch\":{:.2},\"loud\":{:.2}}}", m.id, m.name, m.group, num(i, f::SOUND), num(i, f::PITCH), num(i, f::LOUD))).collect();
    let sets: Vec<String> = SETS.iter().map(|s| format!("{{\"id\":\"{}\",\"name\":\"{}\",\"needs\":\"{}\"}}", s.id, s.name, s.needs)).collect();
    let things: Vec<String> = KINDS.iter().enumerate().map(|(n, k)| {
        let mut of: Vec<&str> = vec![];
        for p in def(n as u16) { if !of.contains(&p.mat) { of.push(p.mat); } }
        format!("{{\"id\":\"{}\",\"name\":\"{}\",\"group\":\"{}\",\"mats\":[{}]}}", k.id, k.name, k.group, of.iter().map(|m| format!("\"{m}\"")).collect::<Vec<_>>().join(","))
    }).collect();
    let rams: Vec<String> = RAMS.iter().map(|r| format!("{{\"id\":\"{}\",\"name\":\"{}\",\"kg\":{}}}", r.id, r.name, r.kg)).collect();
    std::fs::write(out, format!("{{\n\"sound0\":24,\n\"sets\":[{}],\n\"mats\":[{}],\n\"things\":[{}],\n\"rams\":[{}],\n\"steps\":[{}],\n\"drops\":[\n{}\n],\n\"hits\":[\n{}\n]\n}}\n",
        sets.join(","), mats.join(","), things.join(","), rams.join(","), steps.join(","), drops.join(",\n"), hits.join(",\n"))).unwrap();
}
fn of_ram(by: usize) -> Vec<String> {
    let r = &RAMS[by];
    let mut o = vec![];
    for (n, k) in KINDS.iter().enumerate() {
        let n = n as u16;
        let size = def(n).iter().map(|p| { let (_, _, h) = volumes(&Form::Of(p.shape), 0.0); (p.at[1] + h.y.max(h.x.min(h.z)), p.at[2].abs() + h.z.max(h.x.min(h.y))) }).fold((0.0f32, 0.0f32), |a, b| (a.0.max(b.0), a.1.max(b.1)));
        // (a leaf, a pane, a shoulder of it: not the bar between; a vehicle at its middle)
        let x = if r.wheels { 0.1 } else { match k.id { "window" => 0.3, "shop_glass" | "gate" => 0.6, "fence" => 0.4, _ => 0.0 } };
        let falls = r.kmh == 0.0;
        for t in if falls { [0.5f32, 2.0, 4.0] } else if r.wheels { [15.0, 40.0, 70.0] } else { [r.kmh * 0.4, r.kmh, r.kmh * 1.8] } {
            let (mut ph, mut m) = world("asphalt");
            put(&mut ph, &mut m, 0, n, 0.0);
            let reach = if let kinds::Shape::Cuboid(x, _, _) = r.shape { if r.wheels { x } else { 0.4 } } else { 0.3 };
            let v = t / 3.6;
            let (at, v) = if falls { (Vector::new(x, size.0 + t, 0.0), Vector::ZERO) } else { (Vector::new(x, if r.wheels { 0.0 } else { (size.0 * 0.55).min(r.up).max(0.06) - r.up }, size.1 + reach + 0.4), Vector::new(0.0, 0.0, -v)) };
            let s = m.throw(&mut ph, ram(r.id), Pose::from_translation(at) * Pose::from_rotation(Rotation::from_rotation_y(std::f32::consts::FRAC_PI_2)), v, if r.wheels { 0.0 } else { r.kg }, 60.0);
            let l = match std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| listen(&mut ph, &mut m, 3.0))) { Ok(l) => l, Err(_) => panic!("{} into {} at {t:.1} stops the engine", r.id, k.id) };
            o.push(format!("[\"{}\",\"{}\",{t:.1},{},[{l}]]", r.id, k.id, left(&m, n, s)));
        }
    }
    o
}

/// a windscreen cracks and hangs together: heard as glass all the same, and nothing goes through it unheard
#[test]
fn a_windscreen_sounds_of_glass() {
    let glass = SETS.iter().position(|s| s.id == "glass").unwrap() as f32;
    let mut bad = vec![];
    for (by, h, kmh) in [("stone", 0.95f32, 30.0), ("stone", 0.95, 45.0), ("stone", 0.95, 81.0), ("stone", 0.73, 81.0), ("hammer", 0.95, 36.0), ("hammer", 0.95, 65.0)] {
        let r = &RAMS[(ram(by) - RAM) as usize];
        let (mut ph, mut m) = world("asphalt");
        put(&mut ph, &mut m, 0, kind("windscreen"), 0.0);
        let s = m.throw(&mut ph, ram(by), Pose::from_translation(Vector::new(0.0, h - r.up, 1.1)) * Pose::from_rotation(Rotation::from_rotation_y(std::f32::consts::FRAC_PI_2)), Vector::new(0.0, 0.0, -kmh / 3.6), r.kg, 60.0).unwrap();
        let (mut heard, mut far, mut way) = (vec![], 9.0f32, String::new());
        for i in 0..(0.6 / DT) as usize {
            m.ev.clear();
            m.step(&mut ph);
            if let Some(b) = m.things[s].as_ref().and_then(|t| ph.w.bodies.get(t.body)) { let z = b.center_of_mass().z; far = far.min(z); if i < 14 { way += &format!("{z:.2} "); } }
            for e in m.ev.chunks_exact(12).filter(|e| e[0] == EV_SOUND) { heard.push(e[4]); way += &format!("[{}] ", SETS[e[4] as usize].id); }
        }
        eprintln!("{by} at {kmh}: {way}");
        if !heard.contains(&glass) || (by == "stone" && far < -0.6) { bad.push(format!("{by} at {kmh} km/h, {h} m up: glass {}, as far as {far:.2}", heard.contains(&glass))); }
    }
    assert!(bad.is_empty(), "{bad:#?}");
}
