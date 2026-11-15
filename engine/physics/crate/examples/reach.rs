// Holding on (senses reach_around, behave reach_hold and teeter, the creature's hand holds, balance's edges): a person
// standing near a wall, a rail or a post shoved towards it, or at a ledge shoved towards the drop. What it reports: what
// touched the wall or the thing first, how hard the head met it, whether a hand held on and for how long, whether it
// teetered, and how it ended (stood again, or down; over the ledge or not).
//   cargo run --release --offline --example reach [-- wall|rail|post|ledge ns=120 d=0.8 side=front|left gap=0.1
//     h=2 off film=path set:key=value]
//   cargo run --release --offline --example reach -- battery [wall|rail|post|ledge]   (on against off, every case)
// `off`: hold.on and teeter.on 0 (the ground's catch only, and steps wherever balance says).
use engine_physics::body::{self, BodyDesc};
use engine_physics::creature::human::*;
use engine_physics::creature::nerves::Mode;
use engine_physics::creature::plan::Role;
use engine_physics::creature::Creature;
use engine_physics::material;
use engine_physics::sim::Sim;
use engine_physics::world::{DT, P_BOX, P_CAPSULE};
use rapier3d::prelude::*;

const MODES: [&str; 8] = ["stand", "fall", "air", "ground", "limp", "get up", "move", "ride"];

static SETS: std::sync::OnceLock<Vec<(String, f32)>> = std::sync::OnceLock::new();
static TRACE: std::sync::OnceLock<bool> = std::sync::OnceLock::new();

#[derive(Clone, Copy, PartialEq)]
enum Thing {
    Wall,
    Rail,
    Post,
    Ledge,
}

#[derive(Clone, Copy)]
struct Case {
    thing: Thing,
    /// the shove (N s) at the chest, towards the thing
    ns: f32,
    /// how far the thing stands from the body's middle (m; a ledge: how far the toes are from its edge)
    d: f32,
    /// the thing ahead of the body (0) or to its left (1)
    side: u8,
    /// a ledge's height (m)
    h: f32,
    on: bool,
}

#[derive(Default)]
struct Out {
    /// what of the body touched the thing first, and how fast the head met it (m/s)
    first: &'static str,
    head: Option<f32>,
    /// how long a hand held on (s), and how long it teetered or pushed off a wall (s)
    held: f32,
    teetered: f32,
    pushed: f32,
    /// it fell (left standing), went over the ledge, and how it ended
    fell: bool,
    over: bool,
    end: &'static str,
    up_again: bool,
    us: f32,
}

fn fixed_box(s: &mut Sim, half: Vector, at: Vector) -> RigidBodyHandle {
    let it = body::spawn(&mut s.world, BodyDesc { prims: vec![body::prim(P_BOX, [half.x, half.y, half.z, 0.0])], material: material::CONCRETE, fixed: true, pos: at, ..Default::default() }).unwrap();
    s.world.item_body(it).unwrap()
}

fn run(cs: Case, film: Option<&str>) -> Out {
    let mut s = Sim::new(1024);
    body::ground(&mut s.world, 100.0, material::CONCRETE);
    // (the body faces +z; "ahead" is +z, "left" is +x)
    let toward = if cs.side == 0 { Vector::Z } else { Vector::X };
    let across = if cs.side == 0 { Vector::X } else { Vector::Z };
    let mut feet = Vector::ZERO;
    let thing = match cs.thing {
        // (a wall 4 m wide, 2.5 m tall, 0.2 m thick, its face `d` from the body's middle)
        Thing::Wall => fixed_box(&mut s, across * 2.0 + Vector::Y * 1.25 + toward * 0.1, toward * (cs.d + 0.1) + Vector::Y * 1.25),
        // (a rail 1.0 m up, 5 cm thick, 4 m long, on posts; its middle `d` from the body's middle)
        Thing::Rail => {
            let at = toward * cs.d + Vector::Y * 1.0;
            let rot = if cs.side == 0 { Rotation::from_rotation_z(std::f32::consts::FRAC_PI_2) } else { Rotation::from_rotation_x(std::f32::consts::FRAC_PI_2) };
            let it = body::spawn(&mut s.world, BodyDesc { prims: vec![body::prim(P_CAPSULE, [2.0, 0.025, 0.0, 0.0])], material: material::STEEL, fixed: true, pos: at, rot, ..Default::default() }).unwrap();
            for e in [-1.9f32, 1.9] {
                fixed_box(&mut s, Vector::new(0.03, 0.5, 0.03), toward * cs.d + across * e + Vector::Y * 0.5);
            }
            s.world.item_body(it).unwrap()
        }
        // (a post 8 cm thick, 2.5 m tall, `d` from the body's middle)
        Thing::Post => {
            let it = body::spawn(&mut s.world, BodyDesc { prims: vec![body::prim(P_CAPSULE, [1.2, 0.04, 0.0, 0.0])], material: material::STEEL, fixed: true, pos: toward * cs.d + Vector::Y * 1.25, ..Default::default() }).unwrap();
            s.world.item_body(it).unwrap()
        }
        // (a platform `h` tall whose edge is `d` ahead of the toes; the body stands on it)
        Thing::Ledge => {
            let toes = 0.152 * REF_HEIGHT * (1.0 - 0.25);
            let edge = toes + cs.d;
            feet = Vector::Y * cs.h;
            fixed_box(&mut s, Vector::new(3.0, cs.h * 0.5, 3.0), Vector::new(0.0, cs.h * 0.5, edge - 3.0))
        }
    };
    let id = s.add_creature(|w, id| Creature::spawn(w, id, human(HumanSpec::default()), feet, 0.0, Vector::ZERO)).unwrap();
    {
        let c = s.creature(id).unwrap();
        if !cs.on {
            c.nerves.params.set_key("hold.on", 0.0);
            c.nerves.params.set_key("teeter.on", 0.0);
        }
        for (k, v) in SETS.get().map_or(&[][..], |x| &x[..]) {
            c.nerves.params.set_key(k, *v);
        }
    }
    let mut o = Out::default();
    let mut film = film.map(|p| std::fs::File::create(p).expect("film: cannot write there"));
    let (mut us, mut nus) = (0.0f64, 0u32);
    let shove_at = 1.5f32;
    let (mut touched, mut was_held) = (false, false);
    let mut fell_t = -1.0f32;
    for k in 0..(9.0 / DT) as usize {
        let t = k as f32 * DT;
        if (t - shove_at).abs() < DT * 0.5 {
            let c = s.creatures[id as usize].as_mut().unwrap();
            let chest = (0..c.senses.n).find(|&i| c.plan.parts[i].role == Role::Chest).unwrap();
            let at = c.senses.parts[chest].com;
            let push = if cs.thing == Thing::Ledge { Vector::Z } else { toward };
            c.push(&mut s.world, chest, push * cs.ns, at);
        }
        let t0 = std::time::Instant::now();
        s.step(1);
        if t > shove_at {
            us += t0.elapsed().as_secs_f64() * 1e6;
            nus += 1;
        }
        let c = s.creatures[id as usize].as_ref().unwrap();
        if t <= shove_at {
            continue;
        }
        let head = (0..c.senses.n).find(|&i| c.plan.parts[i].role == Role::Head).unwrap();
        // ---- what touched the thing
        for i in 0..c.senses.n {
            let Some(b) = s.world.w.bodies.get(c.bodies[i]) else { continue };
            let touching = b.colliders().iter().any(|&col| {
                s.world.w.narrow_phase.contact_pairs_with(col).any(|pair| {
                    let other = if pair.collider1 == col { pair.collider2 } else { pair.collider1 };
                    pair.has_any_active_contact() && s.world.w.colliders.get(other).and_then(|x| x.parent()) == Some(thing) && cs.thing != Thing::Ledge
                })
            });
            if touching {
                if !touched {
                    touched = true;
                    o.first = c.plan.parts[i].name;
                }
                if i == head && o.head.is_none() {
                    o.head = Some(c.senses.parts[head].vel.length());
                }
            }
        }
        if TRACE.get().copied().unwrap_or(false) && k % 6 == 0 && t < shove_at + 3.0 {
            let hold = |h: Option<engine_physics::creature::senses::Hold>| h.map_or("-".to_string(), |h| format!("{}{:.2}@{:.2}", if h.grip { "G" } else { "W" }, h.dist, h.at.y));
            let hands: Vec<bool> = c.plan.limbs.arms.iter().map(|a| c.senses.contact & (1 << a[2]) != 0).collect();
            println!(
                "{:4.2} {:6} {:5.2}s layers {:6} holds {} {} hands on {:?} tilt {:4.2} v {:4.2} wall_for {:4.2} cp_in {:5.2} urg {:4.2} edge {}",
                t - shove_at, MODES[c.nerves.mode as usize], c.nerves.mode_t, c.nerves.layers, hold(c.senses.holds[0]), hold(c.senses.holds[1]), hands, c.senses.tilt, c.senses.vel.length(), c.nerves.wall_for, c.nerves.balance.cp_in, c.nerves.balance.urgency, c.nerves.balance.edge
            );
        }
        if c.hand_hold.iter().any(|h| h.is_some()) {
            o.held += DT;
            was_held = true;
        }
        if c.nerves.layers & 32768 != 0 {
            o.teetered += DT;
        }
        if c.nerves.layers & 16384 != 0 {
            o.pushed += DT;
        }
        if fell_t < 0.0 && matches!(c.nerves.mode, Mode::Fall | Mode::Ground | Mode::Limp | Mode::Air) {
            fell_t = t;
            o.fell = true;
        }
        if cs.thing == Thing::Ledge && c.senses.com.y < cs.h * 0.5 {
            o.over = true;
        }
        if let Some(f) = film.as_mut() {
            if t < shove_at + 3.0 && k % 5 == 0 {
                use std::io::Write;
                let parts: Vec<String> = c.senses.parts[..c.senses.n].iter().map(|p| format!("[{:.3},{:.3},{:.3},{:.3},{:.3},{:.3}]", p.pos.x, p.pos.y, p.pos.z, p.com.x, p.com.y, p.com.z)).collect();
                let parents: Vec<String> = c.plan.parts.iter().map(|d| d.parent.to_string()).collect();
                // (the thing in side view, [z, y]: a wall's face, a rail's or post's place, a ledge's edge and drop)
                let outline = match cs.thing {
                    Thing::Wall if cs.side == 0 => format!("[[{0:.3},0],[{0:.3},2.5],[{1:.3},2.5],[{1:.3},0]]", cs.d, cs.d + 0.2),
                    Thing::Rail | Thing::Post if cs.side == 0 => format!("[[{0:.3},0],[{0:.3},{1:.3}],[{2:.3},{1:.3}],[{2:.3},0]]", cs.d - 0.03, if cs.thing == Thing::Rail { 1.03 } else { 2.5 }, cs.d + 0.03),
                    Thing::Ledge => {
                        let edge = 0.152 * REF_HEIGHT * 0.75 + cs.d;
                        format!("[[{0:.3},{1:.3}],[{2:.3},{1:.3}],[{2:.3},0],[{0:.3},0]]", edge - 6.0, cs.h, edge)
                    }
                    _ => "[]".into(),
                };
                writeln!(f, "{{\"t\":{:.3},\"mode\":\"{}\",\"car\":{},\"parents\":[{}],\"parts\":[{}]}}",
                    t - shove_at, MODES[c.nerves.mode as usize], outline, parents.join(","), parts.join(",")).unwrap();
            }
        }
    }
    let c = s.creatures[id as usize].as_ref().unwrap();
    o.end = MODES[c.nerves.mode as usize];
    o.up_again = o.fell && matches!(c.nerves.mode, Mode::Stand | Mode::GetUp);
    let _ = was_held;
    o.us = if nus > 0 { (us / nus as f64) as f32 } else { 0.0 };
    o
}

fn line(o: &Out) -> String {
    format!(
        "first {:12} head {} | held {:4.2} s, teetered {:4.2} s, pushed off {:4.2} s | {}{} ends {}",
        if o.first.is_empty() { "-" } else { o.first },
        o.head.map_or("-       ".to_string(), |v| format!("{v:4.1} m/s")),
        o.held,
        o.teetered,
        o.pushed,
        if o.fell { "fell" } else { "stood" },
        if o.over { ", over the edge" } else { "" },
        o.end
    )
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let _ = SETS.set(args.iter().filter_map(|a| a.strip_prefix("set:")).filter_map(|kv| kv.split_once('=')).map(|(k, v)| (k.to_string(), v.parse().unwrap_or(0.0))).collect());
    let arg = |k: &str| args.iter().find_map(|a| a.strip_prefix(&format!("{k}="))).map(|v| v.to_string());
    let num = |k: &str, d: f32| arg(k).and_then(|v| v.parse().ok()).unwrap_or(d);
    let has = |k: &str| args.iter().any(|a| a == k);
    let _ = TRACE.set(has("trace"));
    let thing = if has("rail") { Thing::Rail } else if has("post") { Thing::Post } else if has("ledge") { Thing::Ledge } else { Thing::Wall };
    let side = if arg("side").as_deref() == Some("left") { 1 } else { 0 };
    if has("battery") {
        let things: Vec<Thing> = if has("rail") || has("post") || has("ledge") || has("wall") { vec![thing] } else { vec![Thing::Wall, Thing::Rail, Thing::Post, Thing::Ledge] };
        for th in things {
            let name = match th { Thing::Wall => "wall", Thing::Rail => "rail", Thing::Post => "post", Thing::Ledge => "ledge" };
            let (ds, nss, sides): (&[f32], &[f32], &[u8]) = match th {
                Thing::Wall => (&[0.5, 0.8, 1.1], &[60.0, 100.0, 150.0, 200.0], &[0, 1]),
                Thing::Rail | Thing::Post => (&[0.4, 0.6], &[60.0, 100.0, 150.0, 200.0], &[0, 1]),
                Thing::Ledge => (&[0.03, 0.1, 0.2], &[30.0, 60.0, 90.0, 120.0, 150.0], &[0]),
            };
            for on in [true, false] {
                let (mut n, mut fell, mut head, mut nh, mut held, mut over, mut up, mut first_hand, mut teetered) = (0, 0, 0.0f32, 0, 0, 0, 0, 0, 0);
                for &side in sides {
                    for &d in ds {
                        for &ns in nss {
                            let cs = Case { thing: th, ns, d, side, h: num("h", 2.0), on };
                            let o = run(cs, None);
                            println!("{name} {} {} d {d:.2} {ns:3.0} N s: {}", if on { "on " } else { "off" }, if side == 0 { "ahead" } else { "left " }, line(&o));
                            n += 1;
                            fell += o.fell as u32;
                            over += o.over as u32;
                            up += o.up_again as u32;
                            held += (o.held > 0.0) as u32;
                            teetered += (o.teetered > 0.0) as u32;
                            first_hand += o.first.starts_with("hand") as u32;
                            if let Some(v) = o.head.filter(|&v| v > 1.5) {
                                head += v;
                                nh += 1;
                            }
                        }
                    }
                }
                println!(
                    "  {name}, holding on {}: {n} shoves; fell {fell} (up again by 9 s {up}){}; a hand first on it {first_hand}, held on {held}; head on it harder than 1.5 m/s in {nh}, at {} m/s",
                    if on { "on" } else { "off" },
                    if th == Thing::Ledge { format!(", over the edge {over}, teetered {teetered}") } else { String::new() },
                    if nh > 0 { format!("{:.1}", head / nh as f32) } else { "-".into() }
                );
            }
        }
        return;
    }
    let cs = Case { thing, ns: num("ns", 120.0), d: num("d", if thing == Thing::Ledge { 0.1 } else { 0.8 }), side, h: num("h", 2.0), on: !has("off") };
    let o = run(cs, arg("film").as_deref());
    println!("{}", line(&o));
    println!("a step after the shove: {:.1} us natively", o.us);
}
