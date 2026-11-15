// A person struck by a car (vehicle.rs): standing, walking or running across its way (or facing it, or with its back
// to it), a saloon or a van at 20 to 50 km/h, braking hard as it strikes. What it reports: where the car first touched
// the person, where the head came down on the car (in the car's side view, and the wrap-around distance, the length up
// its front from the ground to there, as Euro NCAP measures it) and how fast against it, how far the body was thrown and
// where it came to rest against the stopped car, how hard its head met the ground, how it ended.
//   cargo run --release --offline --example carhit [-- one van kmh=40 pose=stand|walk|run face=side|front|back
//     at=0 brake=0 tier film=path set:key=value]
//   cargo run --release --offline --example carhit -- brakes [van kmh=40]   (the car alone, braked hard)
// Without `one`: the battery, 20 to 50 km/h, standing, walking and running across the car's way, each struck at three
// places across the car's front; the mean of each and the reference figures beside them.
use engine_physics::body;
use engine_physics::creature::clip::ClipUse;
use engine_physics::creature::human::*;
use engine_physics::creature::nerves::Want;
use engine_physics::creature::plan::Role;
use engine_physics::creature::Creature;
use engine_physics::material;
use engine_physics::sim::Sim;
use engine_physics::vehicle::Kind;
use engine_physics::world::DT;
use rapier3d::prelude::*;
use std::time::Instant;

const MODES: [&str; 7] = ["stand", "fall", "air", "ground", "limp", "get up", "move"];

fn load_clips(s: &mut Sim) {
    let dir = concat!(env!("CARGO_MANIFEST_DIR"), "/../../../public/data/v1/engine");
    let json = std::fs::read_to_string(format!("{dir}/clips.json")).expect("clips.json: run engine/physics/tools/clip_bake.mjs");
    let bin = std::fs::read(format!("{dir}/clips.bin")).expect("clips.bin");
    s.clips = engine_physics::creature::clip::from_bake(&json, &bin).expect("clips.json and clips.bin do not match");
}

#[derive(Clone, Copy)]
struct Case {
    kind: Kind,
    kmh: f32,
    /// 0 standing, 1 walking, 2 running
    pose: u8,
    /// the way it faces against the car's: 0 side-on (crossing), 1 facing it, 2 its back to it
    face: u8,
    /// where across the car's front it is struck (m, + the car's left)
    at: f32,
    /// the driver brakes this long after the hit (s; < 0 never)
    brake: f32,
    tier: bool,
}

/// set:key=value on the command line, for every person struck
static SETS: std::sync::OnceLock<Vec<(String, f32)>> = std::sync::OnceLock::new();

#[derive(Default, Debug)]
struct Out {
    hit: bool,
    impact_kmh: f32,
    first_part: &'static str,
    first_y: f32,
    /// the head on the car: where (the car's frame: back from its front, up), the wrap-around distance, the head's speed
    /// against the car there (m/s), and whether it was glass
    head_on_car: Option<(f32, f32, f32, f32, bool)>,
    /// the head on the ground after the hit: its speed (m/s)
    head_ground: Option<f32>,
    /// thrown from where it was struck to where it lay (m, along the car's way), and how far it lay ahead of the car's
    /// front once both stopped (m; < 0 under or behind it)
    thrown: f32,
    ahead: f32,
    peak_v: f32,
    airborne: f32,
    /// how long its legs were over its head (the pelvis 35 cm or more over it): on the car, and after
    inverted_on: f32,
    inverted_off: f32,
    end_mode: &'static str,
    conscious: f32,
    us_step: f32,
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
                    let c1 = &w.colliders[pair.collider1];
                    return Some(c1.position().transform_point(p.local_p1));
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

/// the saloon's and the van's front in side view, from the ground at the bumper up: (back from the front, up) at each
/// corner, for the wrap-around distance
fn front_profile(kind: Kind) -> &'static [(f32, f32)] {
    match kind {
        Kind::Saloon => &[(0.0, 0.0), (0.0, 0.55), (0.08, 0.76), (1.15, 0.95), (2.07, 1.42), (3.5, 1.45)],
        Kind::Van => &[(0.0, 0.0), (0.0, 0.62), (0.1, 1.1), (0.5, 1.2), (0.95, 2.05), (1.0, 2.2), (4.9, 2.2)],
        // (two-wheelers strike no one here: examples/ride.rs)
        Kind::Bicycle | Kind::Motorbike => &[(0.0, 0.0), (0.0, 1.0)],
    }
}

/// the wrap-around distance to a point (back from the front, up) on the car: the length along its profile to the
/// profile's nearest point to it
fn wrap_around(kind: Kind, at: (f32, f32)) -> f32 {
    let pr = front_profile(kind);
    let (mut best, mut best_d, mut run) = (0.0f32, f32::INFINITY, 0.0f32);
    for w in pr.windows(2) {
        let (a, b) = (Vec2::new(w[0].0, w[0].1), Vec2::new(w[1].0, w[1].1));
        let seg = b - a;
        let len = seg.length();
        let u = ((Vec2::new(at.0, at.1) - a).dot(seg) / (len * len).max(1e-6)).clamp(0.0, 1.0);
        let d = (a + seg * u - Vec2::new(at.0, at.1)).length();
        if d < best_d {
            best_d = d;
            best = run + len * u;
        }
        run += len;
    }
    best
}

fn front_of(kind: Kind) -> f32 {
    match kind {
        Kind::Saloon => 2.3,
        Kind::Van => 2.5,
        Kind::Bicycle => 0.86,
        Kind::Motorbike => 0.94,
    }
}

fn run(cs: Case, film: Option<&str>) -> Out {
    let mut s = Sim::new(4096);
    body::ground(&mut s.world, 400.0, material::ASPHALT);
    load_clips(&mut s);
    // (it faces: side-on crossing towards +x, facing the car (which comes along +z), or its back to it)
    let heading = match cs.face {
        0 => std::f32::consts::FRAC_PI_2,
        1 => std::f32::consts::PI,
        _ => 0.0,
    };
    // (crossing, it starts back along its way so it is at speed when the car comes)
    let back = match (cs.pose, cs.face) {
        (0, _) => 0.0,
        (_, 0) => if cs.pose == 1 { 6.0 } else { 16.0 },
        _ => 0.0,
    };
    let start = if cs.face == 0 { Vector::new(cs.at - back, 0.0, 0.0) } else { Vector::new(cs.at, 0.0, if cs.face == 1 { back } else { -back }) };
    let id = s.add_creature(|w, id| Creature::spawn(w, id, human(HumanSpec { height: REF_HEIGHT, mass: REF_MASS, female: 0.0, strength: 1.0 }), start, heading, Vector::ZERO)).unwrap();
    for (k, v) in SETS.get().map_or(&[][..], |x| &x[..]) {
        s.creature(id).unwrap().nerves.params.set_key(k, *v);
    }
    if cs.pose > 0 && cs.face == 0 {
        let using = if cs.pose == 2 { ClipUse::Run } else { ClipUse::Walk };
        let clip = s.clips.iter().position(|c| c.using == using && c.looped).unwrap();
        let c = s.creature(id).unwrap();
        c.nerves.want = Some(Want::new(clip, heading));
        c.tier_kinematic = cs.tier;
    }
    let v = cs.kmh / 3.6;
    let front = front_of(cs.kind);
    let mut car: Option<u32> = None;
    let mut o = Out::default();
    let (mut t_hit, mut com_hit, mut last_touch) = (-1.0f32, Vector::ZERO, -1.0f32);
    let (mut pel_was, mut vel) = (start, Vector::ZERO);
    let mut film = film.map(|p| std::fs::File::create(p).expect("film: cannot write there"));
    let (mut us, mut n_us) = (0.0f64, 0u32);
    let end = 30.0f32;
    for k in 0..(end / DT) as usize {
        let t = k as f32 * DT;
        // (the car set off so it reaches the person 1.5 s on: where the person will be across its way then)
        // (its speed from where its pelvis went, eased over a stride: a kinematic walker's senses keep none, and its
        // pelvis sways and jumps as it goes kinematic)
        let pel = s.creatures[id as usize].as_ref().unwrap().senses.parts[0].pos;
        vel += ((pel - pel_was) / DT - vel) * (DT / 0.5);
        pel_was = pel;
        if car.is_none() && t >= 2.5 {
            let com = pel;
            let lead = if cs.face == 0 && cs.pose > 0 && vel.x > 0.3 { (cs.at - com.x) / vel.x } else if cs.face != 0 || cs.pose == 0 { 1.5 } else { 99.0 };
            if lead <= 1.5 {
                let z0 = com.z - 0.2 - front - v * lead.max(0.0);
                car = s.add_vehicle(cs.kind, 0.0, z0, 0.0, v);
                // (its driver brakes `brake` s after it strikes someone)
                if let Some(vh) = car.and_then(|c| s.vehicle(c)) {
                    vh.brake_after = cs.brake;
                }
            }
        }
        let t0 = Instant::now();
        s.step(1);
        if t_hit >= 0.0 && t < t_hit + 3.0 {
            us += t0.elapsed().as_secs_f64() * 1e6;
            n_us += 1;
        }
        let Some(cid) = car else { continue };
        let (cbody, cpose, cvel, cangvel, ccom) = {
            let vh = s.vehicles[cid as usize].as_ref().unwrap();
            let b = &s.world.w.bodies[vh.body];
            (vh.body, *b.position(), b.linvel(), b.angvel(), b.center_of_mass())
        };
        let c = s.creatures[id as usize].as_ref().unwrap();
        let head = (0..c.senses.n).find(|&i| c.plan.parts[i].role == Role::Head).unwrap_or(0);
        // ---- the hit
        let mut touch = false;
        for i in 0..c.senses.n {
            if let Some(p) = touching(&s.world.w, c.bodies[i], cbody) {
                touch = true;
                if t_hit < 0.0 {
                    t_hit = t;
                    com_hit = c.senses.com;
                    o.hit = true;
                    o.impact_kmh = cvel.length() * 3.6;
                    o.first_part = c.plan.parts[i].name;
                    o.first_y = p.y;
                }
                if i == head && o.head_on_car.is_none() {
                    let local = cpose.inverse_transform_point(p);
                    let side = (front - local.z, local.y);
                    let car_v = cvel + cangvel.cross(p - ccom);
                    let rel = (c.senses.parts[head].vel - car_v).length();
                    // (glass: the collider it touches is the windscreen's)
                    let glass = s.world.w.bodies[c.bodies[head]].colliders().iter().any(|&hc| {
                        s.world.w.narrow_phase.contact_pairs_with(hc).any(|pair| {
                            let oc = if pair.collider1 == hc { pair.collider2 } else { pair.collider1 };
                            pair.has_any_active_contact()
                                && s.world.w.colliders.get(oc).is_some_and(|x| x.parent() == Some(cbody) && (x.friction() - material::get(material::GLASS).friction).abs() < 1e-4)
                        })
                    });
                    o.head_on_car = Some((side.0, side.1, wrap_around(cs.kind, side), rel, glass));
                }
            }
        }
        if touch {
            last_touch = t;
        }
        if t_hit >= 0.0 {
            let c = s.creatures[id as usize].as_ref().unwrap();
            o.peak_v = o.peak_v.max(c.senses.vel.length());
            if c.senses.contact == 0 && last_touch < t - DT {
                o.airborne += DT;
            }
            if c.senses.parts[0].pos.y - c.senses.parts[head].pos.y > 0.35 {
                if last_touch >= t - 0.1 { o.inverted_on += DT } else { o.inverted_off += DT }
            }
            if o.head_ground.is_none() && last_touch >= 0.0 && on_ground(&s.world.w, c.bodies[head]) {
                o.head_ground = Some(c.senses.parts[head].vel.length());
            }
            if let Some(f) = film.as_mut() {
                if t < t_hit + 3.0 && k % 5 == 0 {
                    use std::io::Write;
                    let parts: Vec<String> = c.senses.parts[..c.senses.n].iter().map(|p| format!("[{:.3},{:.3},{:.3},{:.3},{:.3},{:.3}]", p.pos.x, p.pos.y, p.pos.z, p.com.x, p.com.y, p.com.z)).collect();
                    let parents: Vec<String> = c.plan.parts.iter().map(|d| d.parent.to_string()).collect();
                    // (the car's outline in side view: its front's profile, then the roof's end down to the ground)
                    let pr = front_profile(cs.kind);
                    let last = pr[pr.len() - 1];
                    let outline: Vec<String> = pr.iter().copied().chain([(last.0, 0.3), (0.0, 0.3)])
                        .map(|(b, y)| cpose.transform_point(Vector::new(0.0, y, front - b)))
                        .map(|p| format!("[{:.3},{:.3}]", p.z, p.y)).collect();
                    writeln!(f, "{{\"t\":{:.3},\"mode\":\"{}\",\"car\":[{}],\"parents\":[{}],\"parts\":[{}]}}",
                        t - t_hit, MODES[c.nerves.mode as usize], outline.join(","), parents.join(","), parts.join(",")).unwrap();
                }
            }
            if t > t_hit + 8.0 {
                break;
            }
        } else if t > 12.0 {
            break;
        }
    }
    let c = s.creatures[id as usize].as_ref().unwrap();
    o.end_mode = MODES[c.nerves.mode as usize];
    o.conscious = c.nerves.state.conscious;
    if o.hit {
        o.thrown = c.senses.com.z - com_hit.z;
        let vh = s.vehicles[car.unwrap() as usize].as_ref().unwrap();
        let car_front = s.world.w.bodies[vh.body].position().transform_point(Vector::new(0.0, 0.0, front));
        o.ahead = c.senses.com.z - car_front.z;
    }
    o.us_step = if n_us > 0 { (us / n_us as f64) as f32 } else { 0.0 };
    o
}

fn line(cs: &Case, o: &Out) -> String {
    if !o.hit {
        return "missed".into();
    }
    let head = match o.head_on_car {
        Some((z, y, wad, rel, glass)) => format!("{} {:.2} back {:.2} up (wrap {:.2}) at {:4.1} m/s", if glass { "glass" } else { "body " }, z, y, wad, rel),
        None => "-".repeat(40),
    };
    let _ = cs;
    format!(
        "hit at {:4.1} km/h on the {:9} {:.2} up | head on the car: {:44} | thrown {:5.1} m, {:5.1} m ahead of the car, {:.1} s in the air, at most {:4.1} m/s | legs over its head {:.2} s on the car, {:.2} after | head on the ground {} | ends {} ({:.1})",
        o.impact_kmh, o.first_part, o.first_y, head, o.thrown, o.ahead, o.airborne, o.peak_v, o.inverted_on, o.inverted_off,
        o.head_ground.map_or("-".to_string(), |v| format!("{v:4.1} m/s")), o.end_mode, o.conscious
    )
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let _ = SETS.set(args.iter().filter_map(|a| a.strip_prefix("set:")).filter_map(|kv| kv.split_once('=')).map(|(k, v)| (k.to_string(), v.parse().unwrap_or(0.0))).collect());
    let arg = |k: &str| args.iter().find_map(|a| a.strip_prefix(&format!("{k}="))).map(|v| v.to_string());
    let num = |k: &str, d: f32| arg(k).and_then(|v| v.parse().ok()).unwrap_or(d);
    let kind = if args.iter().any(|a| a == "van") { Kind::Van } else { Kind::Saloon };
    let pose = match arg("pose").as_deref() {
        Some("walk") => 1,
        Some("run") => 2,
        _ => 0,
    };
    let face = match arg("face").as_deref() {
        Some("front") => 1,
        Some("back") => 2,
        _ => 0,
    };
    let base = Case { kind, kmh: num("kmh", 40.0), pose, face, at: num("at", 0.0), brake: num("brake", 0.0), tier: args.iter().any(|a| a == "tier") };
    if args.iter().any(|a| a == "brakes") {
        // (the car alone: up to speed, then braked hard; how quickly it stops)
        let mut s = Sim::new(256);
        body::ground(&mut s.world, 400.0, material::ASPHALT);
        let v0 = base.kmh / 3.6;
        let id = s.add_vehicle(kind, 0.0, 0.0, 0.0, v0).unwrap();
        for k in 0..(8.0 / DT) as usize {
            let t = k as f32 * DT;
            if (t - 2.0).abs() < DT * 0.5 {
                let v = s.vehicle(id).unwrap();
                v.brake = 1.0;
                v.cruise = -1.0;
            }
            s.step(1);
            if k % 12 == 0 {
                let v = s.vehicles[id as usize].as_ref().unwrap();
                let b = &s.world.w.bodies[v.body];
                println!("{t:4.2} speed {:5.2} at ({:5.2} {:5.3} {:6.2}) pitch {:5.2} deg", v.speed(&s.world), b.translation().x, b.translation().y, b.translation().z, (b.position().rotation * Vector::Z).y.asin().to_degrees());
            }
        }
        return;
    }
    if args.iter().any(|a| a == "one") {
        let o = run(base, arg("film").as_deref());
        println!("{}", line(&base, &o));
        println!("a step while struck and thrown (3 s): {:.1} us natively", o.us_step);
        return;
    }
    println!("{} at 20 to 50 km/h, braking as it strikes", if kind == Kind::Van { "a van" } else { "a saloon" });
    for kmh in [20.0f32, 30.0, 40.0, 50.0] {
        let (mut wad, mut nw, mut thrown, mut head_v, mut nh, mut glass, mut ground_v, mut ng, mut n) = (0.0f32, 0, 0.0f32, 0.0f32, 0, 0, 0.0f32, 0, 0);
        let (mut inv_on, mut inv_off, mut out) = (0.0f32, 0.0f32, 0);
        for (pose, face) in [(0u8, 0u8), (0, 1), (0, 2), (1, 0), (2, 0)] {
            for at in [-0.4f32, 0.0, 0.4] {
                let cs = Case { kmh, pose, face, at, ..base };
                let o = run(cs, None);
                let name = ["standing", "walking", "running"][pose as usize].to_string() + ["side-on", ", facing", ", back"][face as usize];
                println!("{kmh:3.0} km/h {name:18} {at:5.1}  {}", line(&cs, &o));
                if o.hit {
                    n += 1;
                    thrown += o.thrown;
                    inv_on += o.inverted_on;
                    inv_off += o.inverted_off;
                    out += (o.conscious < 0.3) as u32;
                    if let Some((_, _, w, rel, g)) = o.head_on_car {
                        wad += w;
                        nw += 1;
                        head_v += rel;
                        nh += 1;
                        glass += g as u32;
                    }
                    if let Some(gv) = o.head_ground {
                        ground_v += gv;
                        ng += 1;
                    }
                }
            }
        }
        let m = |a: f32, k: i32| if k > 0 { format!("{:.1}", a / k as f32) } else { "-".into() };
        println!(
            "  {kmh:.0} km/h: {n} struck; head on the car in {nh} (glass {glass}), wrap {} m, at {} m/s against it; thrown {} m; head on the ground in {ng} at {} m/s; legs over the head {:.2} s on the car, {:.2} after; out cold at the end {out}",
            m(wad, nw), m(head_v, nh), m(thrown, n), m(ground_v, ng), inv_on / n.max(1) as f32, inv_off / n.max(1) as f32
        );
    }
}
