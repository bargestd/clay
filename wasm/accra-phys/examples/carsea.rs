// Cars, a bus, a quad and a motorbike driven into the sea (src/water/cars.rs), on a beach that falls 1 in 8 to six metres and off a quay three metres
// over it: how she floats, how the nose goes, how long she stays up, when the engine dies, and whoever drives getting out and up.
// `cargo run --release --example carsea [model names]`
use accra_phys::layout::*;
use accra_phys::Game;

fn input(g: &Game, k: usize, v: f32) { unsafe { *(g.input_ptr() as *mut f32).add(k) = v }; }
fn json(p: &str) -> serde_json::Value { serde_json::from_str(&std::fs::read_to_string(p).unwrap()).unwrap() }
fn ground(x: f64) -> f64 { (-x / 8.0).clamp(-6.0, 3.0) }
const ROLES: [&str; 10] = ["sedan", "hatch", "suv", "pickup", "van", "bus", "truck", "moto", "bicycle", "quad"];

fn main() {
    let root = concat!(env!("CARGO_MANIFEST_DIR"), "/../../public/data/v1/npc/");
    let vj = json(&format!("{root}vehicles.json"));
    let list = vj["models"].as_array().unwrap();
    let mut models: Vec<f32> = Vec::new();
    let mut roles = Vec::new();
    for x in list {
        let f = |v: &serde_json::Value, d: f32| v.as_f64().map(|x| x as f32).unwrap_or(d);
        let role = ROLES.iter().position(|r| x["role"].as_str().or(x["name"].as_str()) == Some(r)).unwrap_or(0);
        roles.push(role);
        let (wh, s) = (&x["wheels"][0], &x["cabin"]["seat"]);
        models.extend([role as f32, f(&x["len"], 4.4), f(&x["wid"], 1.9), f(&x["hgt"], 1.45), f(&wh["axles"][0], 1.3), f(&wh["axles"][1], -1.3), f(&wh["r"], 0.31),
            f(&wh["track"], 0.75), f(&s[0], 0.0), f(&s[1], 0.0), f(&s[2], 0.0), if s.is_array() { 1.0 } else { 0.0 }]);
        let b = x["cabin"]["box"].as_array();
        models.extend((0..7).map(|k| b.filter(|b| b.len() == 7).map(|b| b[k].as_f64().unwrap() as f32).unwrap_or(0.0)));
    }
    let only: Vec<String> = std::env::args().skip(1).collect();
    // (one of each role, unless they are named)
    let pick: Vec<usize> = (0..list.len()).filter(|&i| if only.is_empty() { roles.iter().position(|r| *r == roles[i]) == Some(i) } else { only.iter().any(|o| list[i]["name"] == **o) }).collect();
    let all: Vec<serde_json::Value> = ["clips.json", "clips.game.json"].iter().flat_map(|f| json(&format!("{root}{f}"))["clips"].as_array().unwrap().clone()).collect();
    let at = |n: &str| all.iter().position(|x| x["name"] == n).map_or(-1, |i| i as i32);
    let mut bad = 0;
    for mi in pick {
        for quay in [false, true] {
            let mut g = Game::new();
            g.set_anim(&std::fs::read(format!("{root}clips.bin")).unwrap(), &std::fs::read(format!("{root}clips.game.bin")).unwrap(), &[]);
            g.set_gaits(at("idle") as u32, at("walk") as u32, at("jog") as u32, at("run") as u32, at("runFast") as u32);
            g.set_seat_pose(&vj["driver"]["poses"]["rig"].as_array().unwrap().iter().map(|x| x.as_f64().unwrap() as f32).collect::<Vec<_>>());
            g.set_models(&models);
            g.sea_flat(0.0);
            for k in 0..25u32 {
                let (cx, cz) = ((k % 5) as f64 * 500.0 - 1000.0, (k / 5) as f64 * 500.0 - 1000.0);
                let n = 129usize;
                g.chunk_begin(k + 1, cx, cz, true);
                let h: Vec<f32> = (0..n * n).map(|i| { let x = cx - 250.0 + (i % n) as f64 * 3.90625; (if quay { if x < 1.0 { 3.0 } else { -6.0 } } else { ground(x) }) as f32 }).collect();
                g.chunk_heightfield(n as u32, n as u32, 3.90625, -250.0, 250.0, &h);
                g.chunk_end();
            }
            // (heading: +x, seaward)
            let from = -34.0;
            let slot = g.vehicle_spawn(mi as u32, from, 3.3, 0.0, std::f32::consts::FRAC_PI_2);
            g.player_spawn(from, 3.0, -3.0, 0.0);
            for _ in 0..60 { g.step(false); }
            g.enter_vehicle(slot, true);
            println!("{} {}", list[mi]["name"].as_str().unwrap_or("?"), if quay { "off a quay 3 m up" } else { "down a beach" });
            let (mut t, mut wet, mut under, mut out, mut turned) = (0.0f32, f32::NAN, f32::NAN, f32::NAN, 0.0f32);
            let high = models[mi * 19 + 3];
            while t < 100.0 && (under.is_nan() || t < under + 22.0) {
                // (stood in the shallows, whoever drives gets out as anyone does)
                if !quay && !wet.is_nan() && t > wet + 40.0 && g.possessed() >= 0 { g.exit_vehicle(false); }
                input(&g, IN_THROTTLE, if wet.is_nan() || t < wet + 6.0 { 1.0 } else { 0.0 });
                g.step(true);
                t += 1.0 / 120.0;
                g.vehicle_pos(slot);
                let p = [g.scratch(0), g.scratch(1), g.scratch(2)];
                g.vehicle_velocity(slot);
                let v = ((g.scratch(0).powi(2) + g.scratch(1).powi(2) + g.scratch(2).powi(2)) as f32).sqrt();
                g.vehicle_motion(slot);
                let roll = g.scratch(3) as f32;
                if !wet.is_nan() && roles[mi] < 7 { turned = turned.max(roll); }
                if wet.is_nan() && p[1] < -0.3 { wet = t; println!("  in at {:.0} km/h", v * 3.6); }
                if under.is_nan() && !wet.is_nan() && p[1] < -(high as f64) - 0.3 { under = t; println!("  under after {:.0} s, {:.0} m out", t - wet, p[0]); }
                if std::env::var("CARDBG").is_ok() && !out.is_nan() && t < out + 3.0 && (t * 120.0) as i32 % 20 == 0 {
                    let c = g.person(g.player()).unwrap();
                    println!("      {:.2} s after: {:?} from her foot, under {:.2}", t - out, [c.pos.x as f64 - p[0], c.pos.y as f64 - p[1], c.pos.z as f64 - p[2]].map(|v| (v * 100.0).round() / 100.0), g.swim_state()[2]);
                }
                if out.is_nan() && g.possessed() < 0 { out = t; println!("  the driver is out {:.1} s after she was in", t - wet); }
                if !wet.is_nan() && ((t - wet) * 120.0) as i32 % 1200 == 0 {
                    let s = g.swim_state();
                    println!("   {:3.0} s: her foot {:+.2} m, {:4.1} km/h, tipped {:3.0} deg, water in her {:.0}%, you {}", t - wet, p[1], v * 3.6, roll.to_degrees(), g.car_water(slot) * 100.0,
                        if g.possessed() >= 0 { "at the wheel".into() } else { format!("{} ({:+.2} under)", ["dry", "wading", "at the surface", "under", "on the bed", "diving", "holding", "climbing"].get(s[0] as usize).unwrap_or(&"down"), s[2]) });
                }
                if std::env::var("COST").is_ok() && !wet.is_nan() && ((t - wet) * 120.0) as i32 == 600 { println!("      a step of her in the water: {:.2} us", g.cars_wet_cost(slot)); }
                if !p.iter().all(|x| x.is_finite()) || v > 60.0 { bad += 1; println!("  WRONG: thrown at {v:.0} m/s"); break; }
            }
            if turned > 100f32.to_radians() { bad += 1; println!("  WRONG: she went over ({:.0} deg)", turned.to_degrees()); }
            let s = g.swim_state();
            if under.is_nan() && roles[mi] < 7 { println!("  (still up after {:.0} s)", t - wet); }
            if wet.is_nan() { println!("  (never got deep)"); }
            else if out.is_nan() { bad += 1; println!("  WRONG: the driver never got out"); }
            else if !(s[0] == 2.0 || s[0] == 1.0) || s[2] > 0.8 { bad += 1; println!("  WRONG: the driver is not at the surface at the end ({:?})", s); }
        }
    }
    println!("{}", if bad == 0 { "all well".to_string() } else { format!("{bad} wrong") });
}
