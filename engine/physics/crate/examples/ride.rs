// A person riding a bicycle or a motorbike (vehicle.rs, ride.rs, nerves riding.rs): along a straight road, braked hard
// or turned, ridden into the side of a parked car, or struck from the side by one. What it reports: how steady the rider
// sits (the holds' pull, how the trunk and the hands move against the bike), how the bike holds up, and in a crash how
// the rider comes off: what it first touched, where the head came down, how far the body was thrown, how it ended.
//   cargo run --release --offline --example ride [-- moto kmh=18 secs=10 brake=4 turn=1.57@3 every=0.5 set:key=value]
//   cargo run --release --offline --example ride -- into [moto kmh=40 film=path]   (into a parked saloon's side)
//   cargo run --release --offline --example ride -- struck [moto kmh=18 car=40 film=path]   (a saloon into its side)
//   cargo run --release --offline --example ride -- battery   (both crashes at their speeds, both bikes)
use engine_physics::body;
use engine_physics::creature::human::*;
use engine_physics::creature::nerves::Mode;
use engine_physics::creature::plan::Role;
use engine_physics::creature::Creature;
use engine_physics::material;
use engine_physics::sim::Sim;
use engine_physics::vehicle::Kind;
use engine_physics::world::DT;
use rapier3d::prelude::*;
use std::time::Instant;

const MODES: [&str; 8] = ["stand", "fall", "air", "ground", "limp", "get up", "move", "ride"];

static SETS: std::sync::OnceLock<Vec<(String, f32)>> = std::sync::OnceLock::new();

fn person(s: &mut Sim, at: Vector) -> u32 {
    let id = s.add_creature(|w, id| Creature::spawn(w, id, human(HumanSpec::default()), at, 0.0, Vector::ZERO)).unwrap();
    for (k, v) in SETS.get().map_or(&[][..], |x| &x[..]) {
        s.creature(id).unwrap().nerves.params.set_key(k, *v);
    }
    id
}

/// whether any collider of body `b` touches any collider of body `other`, and the first contact point (world)
fn touching(w: &PhysicsWorld, b: RigidBodyHandle, other: RigidBodyHandle) -> Option<Vector> {
    let body = w.bodies.get(b)?;
    for &c in body.colliders() {
        for pair in w.narrow_phase.contact_pairs_with(c) {
            if !pair.has_any_active_contact() {
                continue;
            }
            let o = if pair.collider1 == c { pair.collider2 } else { pair.collider1 };
            if w.colliders.get(o).and_then(|x| x.parent()) != Some(other) {
                continue;
            }
            for m in pair.manifolds() {
                if let Some(p) = m.points.first() {
                    return Some(w.colliders[pair.collider1].position().transform_point(p.local_p1));
                }
            }
        }
    }
    None
}

/// whether any collider of body `b` touches fixed ground
fn on_ground(w: &PhysicsWorld, b: RigidBodyHandle) -> bool {
    let Some(body) = w.bodies.get(b) else { return false };
    body.colliders().iter().any(|&c| {
        w.narrow_phase.contact_pairs_with(c).any(|pair| {
            let o = if pair.collider1 == c { pair.collider2 } else { pair.collider1 };
            pair.has_any_active_contact() && w.colliders.get(o).and_then(|x| x.parent()).and_then(|h| w.bodies.get(h)).is_some_and(|x| x.is_fixed())
        })
    })
}

/// Riding along: every `every` s the speed, the bike's lean, the rider's mode and the holds' pull; at the end how much
/// the trunk and the hands moved against the bike (rms of their speed against the bike's at their place, m/s).
fn ride(kind: Kind, kmh: f32, secs: f32, brake: f32, steer: Option<(f32, f32)>, every: f32) {
    let mut s = Sim::new(1024);
    body::ground(&mut s.world, 400.0, material::ASPHALT);
    let v = s.add_vehicle(kind, 0.0, 0.0, 0.0, kmh / 3.6).unwrap();
    let c = person(&mut s, Vector::new(3.0, 0.0, 0.0));
    assert!(s.ride(c, v), "could not seat the rider");
    let (mut sq_trunk, mut sq_hand, mut n) = (0.0f64, 0.0f64, 0u32);
    let mut axes = [[0.0f64; 3]; 2];
    let mut flips = [0u32; 2];
    let mut last = [0.0f32; 2];
    let mut was = [Vector::ZERO; 24];
    let mut primed = false;
    let (mut us, mut nus) = (0.0f64, 0u32);
    let mut worst_stretch = 0.0f32;
    for k in 0..(secs / DT) as usize {
        let t = k as f32 * DT;
        if brake > 0.0 && (t - brake).abs() < DT * 0.5 {
            let vh = s.vehicle(v).unwrap();
            vh.brake = 1.0;
            vh.cruise = -1.0;
        }
        if let Some((a, at)) = steer {
            if (t - at).abs() < DT * 0.5 {
                // (its rider steers for a new heading, a radians to its left)
                s.vehicle(v).unwrap().heading += a;
            }
        }
        let t0 = Instant::now();
        s.step(1);
        if t > 1.0 {
            us += t0.elapsed().as_secs_f64() * 1e6;
            nus += 1;
        }
        let vh = s.vehicles[v as usize].as_ref().unwrap();
        let b = &s.world.w.bodies[vh.body];
        let (bp, ba) = (*b.position(), b.angvel());
        let cr = s.creatures[c as usize].as_ref().unwrap();
        let riding = cr.nerves.mode == Mode::Ride;
        let stretch = s.rides.first().map_or(0.0, |r| r.stretch);
        if riding && t > 1.0 && !primed {
            for i in 0..cr.senses.n {
                was[i] = bp.inverse_transform_point(s.world.w.bodies[cr.bodies[i]].translation());
            }
            primed = true;
        } else if riding && t > 1.0 {
            worst_stretch = worst_stretch.max(stretch);
            for (i, d) in cr.plan.parts.iter().enumerate() {
                // (its speed against the bike: how its place on the bike moved over the step)
                let local = bp.inverse_transform_point(s.world.w.bodies[cr.bodies[i]].translation());
                let lv = (local - was[i]) / DT;
                was[i] = local;
                let rel = lv.length_squared() as f64;
                let slot = match d.role { Role::Pelvis => 0, Role::Head => 1, _ => 2 };
                if slot < 2 {
                    for a in 0..3 {
                        axes[slot][a] += (lv[a] * lv[a]) as f64;
                    }
                    // (how often its sideways speed changes sign: twice its sway's frequency)
                    if lv.y * last[slot] < 0.0 {
                        flips[slot] += 1;
                    }
                    last[slot] = lv.y;
                }
                match d.role {
                    Role::Pelvis | Role::Spine | Role::Chest | Role::Head => sq_trunk += rel,
                    Role::Hand => sq_hand += rel,
                    _ => {}
                }
            }
            n += 1;
        }
        if k % ((every / DT) as usize).max(1) == 0 {
            let up = bp.rotation * Vector::Y;
            let fwd = bp.rotation * Vector::Z;
            let lean = up.cross(Vector::Y).dot(fwd).asin().to_degrees();
            let pel = cr.senses.parts[0].pos;
            let local = bp.inverse_transform_point(pel);
            // (PULLS=1: each hold's pull, simulated on its holds)
            if std::env::var("PULLS").is_ok() {
                if let Some(r) = s.rides.first() {
                    let pl = r.pulls(&s.world, cr, vh);
                    let f: Vec<String> = pl.iter().map(|p| format!("({:5.1} {:5.1} {:5.1})", p.x * 100.0, p.y * 100.0, p.z * 100.0)).collect();
                    println!("        pulls cm: seat {} hands {} {} feet {} {}", f[0], f[1], f[2], f[3], f[4]);
                }
            }
            println!(
                "{t:5.2} s  {:5.1} km/h  at ({:6.2} {:6.2}) steer {:5.2} turn {:5.2} lean {lean:5.1} deg  pitch {:5.1}  | {} {:.2} s  holds pulled {:4.1} cm  pelvis on the bike ({:5.2} {:5.2} {:5.2})  crank {:4.2}",
                vh.speed(&s.world) * 3.6, bp.translation.x, bp.translation.z, vh.steer, ba.y, fwd.y.asin().to_degrees(),
                MODES[cr.nerves.mode as usize], cr.nerves.mode_t, stretch * 100.0, local.x, local.y, local.z, vh.crank
            );
        }
    }
    let rms = |sq: f64, k: u32| if k > 0 { (sq / k as f64).sqrt() } else { 0.0 };
    for (i, name) in ["pelvis", "head"].iter().enumerate() {
        println!(
            "{name}: against the bike rms across {:.3}, up {:.3}, along {:.3} m/s; its speed up turns {:.1} times a second",
            rms(axes[i][0], n), rms(axes[i][1], n), rms(axes[i][2], n), flips[i] as f32 / (n as f32 * DT).max(1e-3) * 0.5
        );
    }
    println!(
        "riding: the trunk's speed against the bike rms {:.3} m/s, the hands' {:.3} m/s; the holds pulled at most {:.1} cm; a step {:.1} us natively",
        rms(sq_trunk, n * 4),
        rms(sq_hand, n * 2),
        worst_stretch * 100.0,
        us / nus.max(1) as f64
    );
}

#[derive(Default, Debug)]
struct Out {
    hit: bool,
    impact_kmh: f32,
    first: String,
    /// the head on the car: where (the car's frame: x across, y up, z along) and how fast against it
    head_on_car: Option<(Vector, f32)>,
    head_ground: Option<f32>,
    thrown: f32,
    peak_v: f32,
    airborne: f32,
    off_at: f32,
    loose_at: f32,
    end_mode: &'static str,
    conscious: f32,
    bike_down: bool,
    /// the car's most tilt (deg) and the bike's lowest point (m: under the ground < 0)
    car_tilt: f32,
    bike_low: f32,
    us_step: f32,
}

/// A crash: `into` the bike rides at `kmh` into the side of a parked saloon (square on, its front wheel `at` m ahead of
/// the car's middle: -0.6 the back door, 0.4 the front door, 1.5 the front wing); else a saloon at `car` km/h strikes the
/// rider crossing its way at `kmh`, the middle of the car's front `at` m ahead of the bike's middle.
fn crash(kind: Kind, kmh: f32, into: bool, car_kmh: f32, at: f32, film: Option<&str>) -> Out {
    let mut s = Sim::new(1024);
    body::ground(&mut s.world, 400.0, material::ASPHALT);
    let vb = kmh / 3.6;
    let front = if kind == Kind::Bicycle { 0.86 } else { 0.94 };
    // (the bike comes along +z; a parked car stands across its way 2 s on, its side 0.9 m from its middle)
    let lead = 2.0;
    let (bike, car) = if into {
        let car = s.add_vehicle(Kind::Saloon, -at, vb * lead + front + 0.89, std::f32::consts::FRAC_PI_2, 0.0).unwrap();
        s.vehicle(car).unwrap().cruise = -1.0;
        s.vehicle(car).unwrap().brake = 1.0;
        (s.add_vehicle(kind, 0.0, 0.0, 0.0, vb).unwrap(), car)
    } else {
        // (the bike crosses towards +x, the car comes along +z and meets the bike's middle 2 s on)
        let vc = car_kmh / 3.6;
        let bike = s.add_vehicle(kind, -vb * lead - at, 0.0, std::f32::consts::FRAC_PI_2, vb).unwrap();
        let car = s.add_vehicle(Kind::Saloon, 0.0, -2.3 - 0.06 - vc * lead, 0.0, vc).unwrap();
        s.vehicle(car).unwrap().brake_after = 0.0;
        (bike, car)
    };
    let c = person(&mut s, Vector::new(5.0, 0.0, 5.0));
    assert!(s.ride(c, bike), "could not seat the rider");
    let mut o = Out::default();
    let (mut t_hit, mut com_hit, mut last_touch) = (-1.0f32, Vector::ZERO, -1.0f32);
    let mut film = film.map(|p| std::fs::File::create(p).expect("film: cannot write there"));
    let (mut us, mut nus) = (0.0f64, 0u32);
    o.off_at = -1.0;
    o.loose_at = -1.0;
    o.bike_low = f32::MAX;
    let mut bike_was = Vector::ZERO;
    for k in 0..(16.0 / DT) as usize {
        let t = k as f32 * DT;
        let t0 = Instant::now();
        s.step(1);
        if t_hit >= 0.0 && t < t_hit + 3.0 {
            us += t0.elapsed().as_secs_f64() * 1e6;
            nus += 1;
        }
        let (cbody, cpose, cvel, cang, ccom) = {
            let vh = s.vehicles[car as usize].as_ref().unwrap();
            let b = &s.world.w.bodies[vh.body];
            (vh.body, *b.position(), b.linvel(), b.angvel(), b.center_of_mass())
        };
        let bk = s.vehicles[bike as usize].as_ref().unwrap();
        let bbody = bk.body;
        if o.loose_at < 0.0 && s.rides.first().is_some_and(|r| !r.still()) {
            o.loose_at = t;
        }
        let cr = s.creatures[c as usize].as_ref().unwrap();
        let head = (0..cr.senses.n).find(|&i| cr.plan.parts[i].role == Role::Head).unwrap_or(0);
        if o.off_at < 0.0 && cr.nerves.mode != Mode::Ride {
            o.off_at = t;
        }
        // ---- the hit: the car touching the bike or the rider
        let mut touch = false;
        if t_hit < 0.0 {
            if let Some(p) = touching(&s.world.w, bbody, cbody) {
                t_hit = t;
                com_hit = cr.senses.com;
                o.hit = true;
                let rel = bike_was - cvel;
                o.impact_kmh = rel.length() * 3.6;
                o.first = format!("bike {:.2} up", p.y);
            }
        }
        for i in 0..cr.senses.n {
            if let Some(p) = touching(&s.world.w, cr.bodies[i], cbody) {
                touch = true;
                if t_hit < 0.0 {
                    t_hit = t;
                    com_hit = cr.senses.com;
                    o.hit = true;
                    o.impact_kmh = (cr.senses.vel - cvel).length() * 3.6;
                    o.first = format!("{} {:.2} up", cr.plan.parts[i].name, p.y);
                }
                if i == head && o.head_on_car.is_none() {
                    let car_v = cvel + cang.cross(p - ccom);
                    o.head_on_car = Some((cpose.inverse_transform_point(p), (cr.senses.parts[head].vel - car_v).length()));
                }
            }
        }
        if touch {
            last_touch = t;
        }
        bike_was = s.world.w.bodies[bbody].linvel();
        o.car_tilt = o.car_tilt.max((cpose.rotation * Vector::Y).y.clamp(-1.0, 1.0).acos().to_degrees());
        let bp = *s.world.w.bodies[bbody].position();
        let low = [0.6f32, -0.6, 0.0].iter().map(|&z| bp.transform_point(Vector::new(0.0, 0.0, z)).y).fold(f32::MAX, f32::min);
        o.bike_low = o.bike_low.min(low);
        if t_hit >= 0.0 {
            o.peak_v = o.peak_v.max(cr.senses.vel.length());
            if cr.senses.contact == 0 && last_touch < t - DT && cr.nerves.mode != Mode::Ride {
                o.airborne += DT;
            }
            if o.head_ground.is_none() && on_ground(&s.world.w, cr.bodies[head]) {
                o.head_ground = Some(cr.senses.parts[head].vel.length());
            }
            if let Some(f) = film.as_mut() {
                if t < t_hit + 3.0 && k % 5 == 0 {
                    use std::io::Write;
                    let parts: Vec<String> = cr.senses.parts[..cr.senses.n].iter().map(|p| format!("[{:.3},{:.3},{:.3},{:.3},{:.3},{:.3}]", p.pos.x, p.pos.y, p.pos.z, p.com.x, p.com.y, p.com.z)).collect();
                    let parents: Vec<String> = cr.plan.parts.iter().map(|d| d.parent.to_string()).collect();
                    // (the car's outline across the bike's way: its side, seen along the bike's way; the bike's frame)
                    let outline: Vec<String> = if into {
                        [(-0.89, 0.18), (-0.89, 0.72), (-0.78, 1.42), (0.78, 1.42), (0.89, 0.72), (0.89, 0.18)]
                            .iter()
                            .map(|&(x, y)| cpose.transform_point(Vector::new(x, y, 0.0)))
                            .map(|p| format!("[{:.3},{:.3}]", p.z, p.y))
                            .collect()
                    } else {
                        [(2.3, 0.0), (2.3, 0.55), (2.22, 0.76), (1.15, 0.95), (0.23, 1.42), (-1.2, 1.45), (-1.2, 0.3), (2.3, 0.3)]
                            .iter()
                            .map(|&(z, y)| cpose.transform_point(Vector::new(0.0, y, z)))
                            .map(|p| format!("[{:.3},{:.3}]", p.z, p.y))
                            .collect()
                    };
                    // (the bike's side: its wheels' middles, and a line from the back wheel by the seat and the bars to the front)
                    let bpose = *s.world.w.bodies[bbody].position();
                    let (r, half) = if kind == Kind::Bicycle { (0.34, 0.52) } else { (0.30, 0.64) };
                    let side = |z: f32, y: f32| { let p = bpose.transform_point(Vector::new(0.0, y, z)); format!("[{:.3},{:.3}]", p.z, p.y) };
                    let bike = format!(
                        "{{\"r\":{r},\"wheels\":[{},{}],\"lines\":[{},{},{},{},{}]}}",
                        side(-half, r), side(half, r), side(-half, r), side(-0.25, if kind == Kind::Bicycle { 0.95 } else { 0.8 }),
                        side(0.3, if kind == Kind::Bicycle { 1.03 } else { 1.04 }), side(half, r), side(-half, r)
                    );
                    writeln!(f, "{{\"t\":{:.3},\"mode\":\"{}\",\"car\":[{}],\"bike\":{},\"parents\":[{}],\"parts\":[{}]}}",
                        t - t_hit, MODES[cr.nerves.mode as usize], outline.join(","), bike, parents.join(","), parts.join(",")).unwrap();
                }
            }
            if t > t_hit + 8.0 {
                break;
            }
        } else if t > 6.0 {
            break;
        }
    }
    let cr = s.creatures[c as usize].as_ref().unwrap();
    o.end_mode = MODES[cr.nerves.mode as usize];
    o.conscious = cr.nerves.state.conscious;
    o.bike_down = s.vehicles[bike as usize].as_ref().unwrap().down;
    if o.hit {
        // (along the way it was going: the bike's way into the car, the car's when the car strikes)
        let d = cr.senses.com - com_hit;
        o.thrown = if into { d.z } else { d.z };
    }
    o.us_step = if nus > 0 { (us / nus as f64) as f32 } else { 0.0 };
    o
}

fn line(o: &Out) -> String {
    if !o.hit {
        return "missed".into();
    }
    let head = match o.head_on_car {
        Some((p, v)) => format!("({:5.2} {:4.2} {:5.2}) at {:4.1} m/s", p.x, p.y, p.z, v),
        None => "-".repeat(30),
    };
    format!(
        "car tilts {:4.1} deg, the bike's bottom {:5.2} m | hit at {:4.1} km/h, first the {:14} | simulated {:5.2} s, off {:5.2} s | head on the car {head} | thrown {:5.1} m, {:.1} s in the air, at most {:4.1} m/s | head on the ground {} | ends {} ({:.1}), bike {}",
        o.car_tilt, o.bike_low, o.impact_kmh, o.first, o.loose_at, o.off_at, o.thrown, o.airborne, o.peak_v,
        o.head_ground.map_or("-".to_string(), |v| format!("{v:4.1} m/s")), o.end_mode, o.conscious, if o.bike_down { "down" } else { "up" }
    )
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let _ = SETS.set(args.iter().filter_map(|a| a.strip_prefix("set:")).filter_map(|kv| kv.split_once('=')).map(|(k, v)| (k.to_string(), v.parse().unwrap_or(0.0))).collect());
    let arg = |k: &str| args.iter().find_map(|a| a.strip_prefix(&format!("{k}="))).map(|v| v.to_string());
    let num = |k: &str, d: f32| arg(k).and_then(|v| v.parse().ok()).unwrap_or(d);
    let kind = if args.iter().any(|a| a == "moto") { Kind::Motorbike } else { Kind::Bicycle };
    let kmh = num("kmh", if kind == Kind::Motorbike { 40.0 } else { 18.0 });
    let film = arg("film");
    if args.iter().any(|a| a == "into") {
        let o = crash(kind, kmh, true, 0.0, num("at", 0.4), film.as_deref());
        println!("{}", line(&o));
        println!("a step while thrown (3 s): {:.1} us natively", o.us_step);
        return;
    }
    if args.iter().any(|a| a == "struck") {
        let o = crash(kind, kmh, false, num("car", 40.0), num("at", 0.0), film.as_deref());
        println!("{}", line(&o));
        println!("a step while thrown (3 s): {:.1} us natively", o.us_step);
        return;
    }
    if args.iter().any(|a| a == "battery") {
        // (each at three places; the mean of each, and the pedestrians' reference throws beside the struck)
        let refs = [(20.0f32, 2.6f32), (30.0, 5.8), (40.0, 10.2), (50.0, 16.0)];
        for kind in [Kind::Bicycle, Kind::Motorbike] {
            let name = if kind == Kind::Bicycle { "bicycle" } else { "motorbike" };
            let speeds: &[f32] = if kind == Kind::Bicycle { &[10.0, 15.0, 20.0, 25.0] } else { &[20.0, 30.0, 40.0, 50.0, 60.0] };
            for &kmh in speeds {
                let (mut thrown, mut head_v, mut nh, mut roof, mut over, mut out) = (0.0f32, 0.0f32, 0, 0, 0, 0);
                for at in [-0.6f32, 0.4, 1.5] {
                    let o = crash(kind, kmh, true, 0.0, at, None);
                    println!("{name:9} into a saloon's side at {kmh:3.0} km/h, {at:4.1} m along: {}", line(&o));
                    thrown += o.thrown;
                    if let Some((p, v)) = o.head_on_car {
                        head_v += v;
                        nh += 1;
                        roof += (p.y > 1.2) as u32;
                    }
                    over += (o.thrown > 1.8) as u32;
                    out += (o.conscious < 0.3) as u32;
                }
                println!("  {name} into the side at {kmh:.0} km/h: thrown {:.1} m on, over the car in {over} of 3; head on the car in {nh} (the roof's edge or above in {roof}) at {:.1} m/s; out cold at the end {out}", thrown / 3.0, head_v / nh.max(1) as f32);
            }
            let ride_kmh = if kind == Kind::Bicycle { 15.0 } else { 25.0 };
            for (car, refd) in refs {
                let (mut thrown, mut head_v, mut nh, mut out) = (0.0f32, 0.0f32, 0, 0);
                for at in [-0.4f32, 0.0, 0.4] {
                    let o = crash(kind, ride_kmh, false, car, at, None);
                    println!("{name:9} at {ride_kmh:.0} km/h struck by a saloon at {car:3.0} km/h, {at:4.1} m along: {}", line(&o));
                    thrown += o.thrown;
                    if let Some((_, v)) = o.head_on_car {
                        head_v += v;
                        nh += 1;
                    }
                    out += (o.conscious < 0.3) as u32;
                }
                println!("  {name} struck at {car:.0} km/h: thrown {:.1} m (a pedestrian's reference {refd} m); head on the car in {nh} at {:.1} m/s; out cold at the end {out}", thrown / 3.0, head_v / nh.max(1) as f32);
            }
        }
        return;
    }
    let steer = arg("turn").and_then(|v| v.split_once('@').and_then(|(a, b)| Some((a.parse().ok()?, b.parse().ok()?))));
    ride(kind, kmh, num("secs", 10.0), num("brake", 0.0), steer, num("every", 0.5));
}
