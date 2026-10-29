// An animal standing on its own, every half second: its mode, how it is tilted, how high its body is, which paws carry
// it, and each leg's joints against their targets. For finding why the animals keep falling.
//   cargo run --release --offline --example animal [-- kind=dog|goat|cow mass= secs=20 every=0.5 quiet push=s:N set:key=value]
use engine_physics::body;
use engine_physics::creature::animal::{quadruped, Animal};
use engine_physics::creature::nerves::Mode;
use engine_physics::creature::pose::{local, motor_angles};
use engine_physics::creature::Creature;
use engine_physics::material;
use engine_physics::sim::Sim;
use engine_physics::world::DT;
use rapier3d::prelude::*;

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let arg = |k: &str| args.iter().find_map(|a| a.strip_prefix(&format!("{k}="))).map(|v| v.to_string());
    let num = |k: &str, d: f32| arg(k).and_then(|v| v.parse().ok()).unwrap_or(d);
    let kind = match arg("kind").as_deref() {
        Some("goat") => Animal::Goat,
        Some("cow") => Animal::Cow,
        _ => Animal::Dog,
    };
    let mass = num("mass", match kind { Animal::Dog => 30.0, Animal::Goat => 45.0, Animal::Cow => 550.0 });
    let secs = num("secs", 20.0);
    let every = (num("every", 0.5) / DT).max(1.0) as usize;
    let quiet = args.iter().any(|a| a == "quiet");
    let mut s = Sim::new(4096);
    body::ground(&mut s.world, 100.0, material::CONCRETE);
    let id = s.add_creature(|w, id| Creature::spawn(w, id, quadruped(kind, mass), Vector::ZERO, 0.0, Vector::ZERO)).unwrap();
    {
        let c = s.creature(id).unwrap();
        for kv in args.iter().filter_map(|a| a.strip_prefix("set:")) {
            if let Some((k, v)) = kv.split_once('=') {
                c.nerves.params.set_key(k, v.parse().unwrap_or(0.0));
            }
        }
    }
    let push: Option<(f32, f32)> = arg("push").and_then(|v| {
        let (a, b) = v.split_once(':')?;
        Some((a.parse().ok()?, b.parse().ok()?))
    });
    let steps = (secs / DT) as usize;
    let mut last = Mode::Stand;
    let (mut falls, mut stood_for, mut up_now) = (0, 0.0f32, 0.0f32);
    for k in 0..steps {
        let t = k as f32 * DT;
        if let Some((at, j)) = push {
            if (t - at).abs() < DT * 0.5 {
                let Some(Some(c)) = s.creatures.get_mut(id as usize) else { break };
                let p = c.senses.parts[1].com;
                // (roll=1: also flipped onto its back, as a car might leave it)
                let dir = if args.iter().any(|a| a == "roll=1") { Vector::new(j, 0.0, 0.0) } else { Vector::new(j, 0.0, 0.0) };
                c.push(&mut s.world, 1, dir, p);
                if args.iter().any(|a| a == "roll=1") {
                    let b1 = c.bodies[1];
                    if let Some(b) = s.world.w.bodies.get_mut(b1) {
                        b.apply_torque_impulse(Vector::new(0.0, 0.0, -j * 0.6), true);
                    }
                }
                println!("{t:6.2}s  pushed {j} N s sideways at the thorax");
            }
        }
        s.step(1);
        let c = s.creature(id).unwrap();
        let n = &c.nerves;
        if n.mode != last {
            println!("{t:6.2}s  {:?} -> {:?}  (tilt {:.2}, height {:.2}, paws {:04b})", last, n.mode, c.senses.tilt, c.senses.height, paws(c));
            if n.mode == Mode::Fall {
                falls += 1;
            }
            last = n.mode;
        }
        if n.mode == Mode::Stand {
            up_now += DT;
            stood_for = stood_for.max(up_now);
        } else {
            up_now = 0.0;
        }
        if !quiet && k % every == 0 {
            let sn = &c.senses;
            let mut line = format!(
                "{t:6.2}  {:<6} tilt {:.2}  pitch {:+.2}  com y {:.2} (h {:.2})  paws {:04b}  v {:.2} |",
                format!("{:?}", n.mode),
                sn.tilt,
                (sn.parts[0].rot * Vector::Z).y.asin(),
                sn.com.y,
                sn.height,
                paws(c),
                sn.vel.length()
            );
            for limb in c.plan.limbs.arms.iter().chain(c.plan.limbs.legs.iter()) {
                for &i in limb.iter() {
                    let p = c.plan.parts[i].parent as usize;
                    let now = motor_angles(local(sn.parts[p].rot, sn.parts[i].rot));
                    let tg = motor_angles(c.motor.target[i]);
                    line += &format!(" {:+.0}>{:+.0}", now[0].to_degrees(), tg[0].to_degrees());
                }
                line += " |";
            }
            println!("{line}");
        }
    }
    let c = s.creature(id).unwrap();
    println!("{kind:?} {mass} kg: {falls} falls in {secs} s, longest stand {stood_for:.1} s, ended {:?} tilt {:.2} height {:.0}% of standing", c.nerves.mode, c.senses.tilt, c.senses.height / c.nerves.stand_com * 100.0);
}

/// which paws carry it: fore left, fore right, hind left, hind right
fn paws(c: &Creature) -> u32 {
    let mut b = 0;
    for (k, limb) in c.plan.limbs.arms.iter().chain(c.plan.limbs.legs.iter()).enumerate() {
        if let Some(&f) = limb.last() {
            if c.senses.support & (1 << f) != 0 {
                b |= 1 << (3 - k);
            }
        }
    }
    b
}
