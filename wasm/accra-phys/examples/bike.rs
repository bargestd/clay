// Riding the game's bicycles (vehicle.rs ROLE_BIKE, ride.rs), as the game worker sets them up: the people's clips, the
// drivers' seat pose, the models and their `bike` numbers from vehicles.json. For each bike, on flat ground: on it
// (walked to, then got on), pedalled from standing (0 to 15 km/h, the top speed, Shift's), its lean and turn in a
// held right turn, coasting (the cranks stand still), braking to a stop (the left foot comes down); all the while how
// far each foot is from its pedal and each hand from its grip (ride.rs puts them there), and a step's cost riding.
// `cargo run --release --example bike [-- --npc=models/lowpoly-stage/v1/npc] [bike-city ...]`
use accra_phys::layout::*;
use accra_phys::Game;
use std::time::Instant;

const ROLES: [&str; 9] = ["sedan", "hatch", "suv", "pickup", "trotro", "truck", "bus", "moto", "bicycle"];

fn json(p: &str) -> serde_json::Value {
    serde_json::from_str(&std::fs::read_to_string(p).unwrap()).unwrap()
}

fn input(g: &Game, k: usize, v: f32) {
    unsafe { *(g.input_ptr() as *mut f32).add(k) = v };
}

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let base = concat!(env!("CARGO_MANIFEST_DIR"), "/../../");
    let npc = args.iter().find_map(|a| a.strip_prefix("--npc=")).map(|p| format!("{base}{p}/")).unwrap_or(format!("{base}public/data/v1/npc/"));
    let root = format!("{base}public/data/v1/npc/");
    let (pj, vj) = (json(&format!("{root}people.json")), json(&format!("{npc}vehicles.json")));
    let pb = std::fs::read(format!("{root}people.bin")).unwrap();
    let frames = pj["frames"].as_u64().unwrap() as usize;
    let sk = pj["skeletons"].as_u64().unwrap() as usize;
    let nb = pj["nb"].as_u64().unwrap() as usize;
    let w = nb * 3 + nb * (sk - 1);
    let off = pj["anim"].as_u64().unwrap() as usize;
    let halves: Vec<u16> = pb[off..off + frames * w * 8].chunks_exact(2).map(|c| u16::from_le_bytes([c[0], c[1]])).collect();
    let heads: Vec<f32> = pj["bones"].as_array().unwrap().iter().flat_map(|b| b["head"].as_array().unwrap().iter().map(|x| x.as_f64().unwrap() as f32).collect::<Vec<_>>()).collect();
    let (mut clips, mut names) = (Vec::new(), Vec::new());
    for c in pj["clips"].as_array().unwrap() {
        clips.extend_from_slice(&[c["row"].as_f64().unwrap() as f32, c["len"].as_f64().unwrap() as f32, c["stride"].as_f64().unwrap() as f32]);
        names.push(c["name"].as_str().unwrap().to_string());
    }
    let only: Vec<&String> = args.iter().filter(|a| !a.starts_with("--")).collect();
    for (mi, m) in vj["models"].as_array().unwrap().iter().enumerate() {
        if m.get("bike").is_none() {
            continue;
        }
        let name = m["name"].as_str().unwrap();
        if !only.is_empty() && !only.iter().any(|o| *o == name) {
            continue;
        }
        let mut g = Game::new();
        g.set_anim(&halves, frames as u32, sk as u32, &heads, &clips);
        let at = |n: &str| names.iter().position(|x| x == n).map(|i| i as u32).unwrap();
        g.set_gaits(at("idle"), at("walk"), at("jog"), at("run"), at("runFast"));
        g.set_seat_pose(&vj["driver"]["poses"]["rig"].as_array().unwrap().iter().map(|x| x.as_f64().unwrap() as f32).collect::<Vec<_>>());
        let (mut models, mut bikes) = (Vec::new(), Vec::new());
        for x in vj["models"].as_array().unwrap() {
            let f = |v: &serde_json::Value, d: f32| v.as_f64().map(|x| x as f32).unwrap_or(d);
            let role = ROLES.iter().position(|r| x["role"].as_str().or(x["name"].as_str()) == Some(r)).unwrap_or(0) as f32;
            let (wh, s) = (&x["wheels"][0], &x["cabin"]["seat"]);
            models.extend([role, f(&x["len"], 4.4), f(&x["wid"], 1.9), f(&x["hgt"], 1.45), f(&wh["axles"][0], 1.3), f(&wh["axles"][1], -1.3), f(&wh["r"], 0.31),
                f(&wh["track"], 0.75), f(&s[0], 0.0), f(&s[1], 0.0), f(&s[2], 0.0), if s.is_array() { 1.0 } else { 0.0 }]);
            let b = x["cabin"]["box"].as_array();
            models.extend((0..7).map(|k| b.filter(|b| b.len() == 7).map(|b| b[k].as_f64().unwrap() as f32).unwrap_or(0.0)));
            let mut rec = [0.0f32; 20];
            if let Some(b) = x.get("bike") {
                let v = |k: &str| b[k].as_array().unwrap().iter().map(|x| x.as_f64().unwrap() as f32).collect::<Vec<_>>();
                rec[..6].copy_from_slice(&v("head"));
                rec[6..10].copy_from_slice(&v("crank"));
                rec[10] = b["pedal"].as_f64().unwrap() as f32;
                rec[11..14].copy_from_slice(&v("saddle"));
                rec[14..17].copy_from_slice(&v("grip"));
                rec[17] = b["ratio"].as_f64().unwrap() as f32;
                rec[18] = b["lean"].as_f64().unwrap() as f32;
                rec[19] = 1.0;
            }
            bikes.extend(rec);
        }
        g.set_models(&models);
        g.set_bikes(&bikes);
        g.chunk_begin(1, 0.0, 0.0, true);
        let n = 129usize;
        g.chunk_heightfield(n as u32, n as u32, 7.8125, -500.0, 500.0, &vec![0.0; n * n]);
        g.chunk_end();
        let slot = g.vehicle_spawn(mi as u32, 0.0, 0.0, 0.0, std::f32::consts::FRAC_PI_2);
        // (`--far`: four metres back from its left side, as the drive playground's board scene puts them)
        if args.iter().any(|a| a == "--far") {
            g.player_spawn(0.0, 0.0, -4.0, 0.0);
        } else {
            g.player_spawn(0.4, 0.0, -0.8, std::f32::consts::FRAC_PI_2);
        }
        for _ in 0..60 {
            g.step(false);
        }
        assert!(g.enter_vehicle(slot, false), "{name}: could not get on");
        if args.iter().any(|a| a == "--debug") {
            for k in 0..8 {
                for _ in 0..60 {
                    g.step(false);
                }
                g.char_pos(g.player_char());
                println!("  {:.1} s after F: on it {}, the player at {:.2} {:.2} {:.2}", (k + 1) as f32 * 0.5, g.possessed() == slot, g.scratch(0), g.scratch(1), g.scratch(2));
            }
        }
        let mut worst = [0.0f64; 4];
        let mut t = 0.0f32;
        let step = |g: &mut Game, t: &mut f32, k: usize, worst: &mut [f64; 4]| {
            for _ in 0..k {
                g.step(false);
                *t += 1.0 / 120.0;
                if *t > 2.0 && g.pg_ride_gap() {
                    if std::env::args().any(|a| a == "--debug") && g.scratch(0) > 0.2 {
                        println!("    t {:.2}: left foot {:.3} m off, speed {:.1} km/h, lean {:.2}", *t, g.scratch(0), g.vehicle_speed(0) * 3.6, g.scratch(4));
                    }
                    for j in 0..4 {
                        worst[j] = worst[j].max(g.scratch(j));
                    }
                }
            }
        };
        step(&mut g, &mut t, 240, &mut worst);
        if g.pg_ride_gap() && args.iter().any(|a| a == "--debug") {
            println!("  standing on it: feet {:.3} {:.3}, hands {:.3} {:.3}, trunk {:.1} deg", g.scratch(0), g.scratch(1), g.scratch(2), g.scratch(3), g.scratch(6).to_degrees());
        }
        let kmh = |g: &Game, s: i32| g.vehicle_speed(s) * 3.6;
        // pedalled from standing
        input(&g, IN_THROTTLE, 1.0);
        let (mut to15, t0) = (f32::NAN, t);
        let mut c0 = f64::NAN;
        for _ in 0..30 * 120 {
            step(&mut g, &mut t, 1, &mut worst);
            if to15.is_nan() && kmh(&g, slot) >= 15.0 {
                to15 = t - t0;
            }
            if c0.is_nan() && t - t0 > 1.0 && g.pg_ride_gap() {
                c0 = g.scratch(5);
            }
        }
        let top = kmh(&g, slot);
        if g.pg_ride_gap() && args.iter().any(|a| a == "--debug") {
            println!("  pedalling: feet {:.3} {:.3}, hands {:.3} {:.3}, trunk {:.1} deg (bent {:.2} rad)", g.scratch(0), g.scratch(1), g.scratch(2), g.scratch(3), g.scratch(6).to_degrees(), g.scratch(7));
        }
        input(&g, IN_HELD, B_SPRINT as f32);
        step(&mut g, &mut t, 20 * 120, &mut worst);
        let sprint = kmh(&g, slot);
        input(&g, IN_HELD, 0.0);
        // a held right turn at speed
        input(&g, IN_STEER, 0.5);
        step(&mut g, &mut t, 3 * 120, &mut worst);
        g.pg_ride_gap();
        let (lean, turn_kmh) = (g.scratch(4).to_degrees(), kmh(&g, slot));
        input(&g, IN_STEER, 0.0);
        step(&mut g, &mut t, 2 * 120, &mut worst);
        // coasting: the cranks stand still
        input(&g, IN_THROTTLE, 0.0);
        g.pg_ride_gap();
        let ca = g.scratch(5);
        step(&mut g, &mut t, 120, &mut worst);
        g.pg_ride_gap();
        let coast_turn = (g.scratch(5) - ca).abs();
        let coast_kmh = kmh(&g, slot);
        // braked to a stop: the left foot down
        input(&g, IN_BRAKE, 1.0);
        let (mut stop, t1) = (f32::NAN, t);
        for _ in 0..8 * 120 {
            step(&mut g, &mut t, 1, &mut worst);
            if stop.is_nan() && kmh(&g, slot).abs() < 0.5 {
                stop = t - t1;
            }
            if std::env::args().any(|a| a == "--debug") && ((t - t1) * 120.0).round() as i32 % 30 == 0 && g.pg_ride_gap() {
                println!("    stopping {:.2} s: {:.2} km/h, lean {:.3}, left foot {:.3}", t - t1, kmh(&g, slot), g.scratch(4), g.scratch(0));
            }
        }
        input(&g, IN_BRAKE, 0.0);
        g.pg_ride_gap();
        let foot_down = g.scratch(0);
        let upset = g.vehicle_upset(slot);
        // a step's cost riding (pedalled, turning)
        input(&g, IN_THROTTLE, 1.0);
        input(&g, IN_STEER, 0.3);
        step(&mut g, &mut t, 240, &mut worst);
        let clock = Instant::now();
        for _ in 0..1200 {
            g.step(false);
        }
        let us = clock.elapsed().as_secs_f64() * 1e6 / 1200.0;
        let _ = c0;
        println!("{name:10} 0-15 km/h {to15:.1} s, top {top:.1} km/h, sprinting {sprint:.1}; held right turn: lean {lean:.0} deg at {turn_kmh:.1} km/h; \
coasting 1 s from {coast_kmh:.1} km/h: cranks turned {coast_turn:.3} rad; stopped in {stop:.1} s, upright {}, left foot {foot_down:.3} m from the ground's place",
            !upset);
        println!("           feet from their pedals at most {:.3} / {:.3} m, hands from their grips {:.3} / {:.3} m; a step riding {us:.1} us",
            worst[0], worst[1], worst[2], worst[3]);
    }
}
