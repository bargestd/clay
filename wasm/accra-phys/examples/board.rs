// Getting into a car's driver's seat and out of it by Mixamo's clips (board.rs), as the game worker sets it up: the
// people's clips and the moves pack's (tools/npc/moves_bake.mjs carIn, carOut) as one block, the drivers' seat pose,
// the model's numbers and its driver's door from vehicles.json. For each model asked: how long in and out take, the
// door's latch and slam, that the player ends at the wheel (and out, on their feet beside the car), and what a step
// costs while it plays (the walk to the door included) against as many steps standing after it.
// With `--jack=1|2|3` the car has its driver at the wheel and the player takes it from them (board.rs jacks: 1 they get
// out and run, 2 pulled out, 3 thrown down): when they come out, how they are (on their feet, down, getting up), how far
// from the car they are after it, and whether getting in started the engine (EV_ENTER's 1: it was left running).
// `cargo run --release --example board [-- [--jack=2] sedan lp-bmw-m3-e46 ...]`
use accra_phys::layout::*;
use accra_phys::Game;
use std::time::Instant;

const MOVES: [&str; 12] = ["shoved", "getUpBack", "getUpFront", "jump", "runJump", "falling", "landing", "crawl", "scramble", "carIn", "carOut", "ladderUp"];
const ROLES: [&str; 8] = ["sedan", "hatch", "suv", "pickup", "trotro", "truck", "bus", "moto"];

/// a model's length and width (vehicles.json)
fn model_size(name: &str) -> (f32, f32) {
    let root = concat!(env!("CARGO_MANIFEST_DIR"), "/../../public/data/v1/npc/");
    let vj = json(&format!("{root}vehicles.json"));
    let m = vj["models"].as_array().unwrap().iter().find(|m| m["name"] == name).cloned().unwrap_or_default();
    (m["len"].as_f64().unwrap_or(4.4) as f32, m["wid"].as_f64().unwrap_or(1.9) as f32)
}
fn names_len(name: &str) -> f32 { model_size(name).0 }
fn names_wid(name: &str) -> f32 { model_size(name).1 }

fn json(p: &str) -> serde_json::Value {
    serde_json::from_str(&std::fs::read_to_string(p).unwrap()).unwrap()
}

/// a game with the clips, the seat pose and the vehicle models set as src/workers/game.worker.ts sets them
fn game() -> (Game, Vec<String>) {
    let root = concat!(env!("CARGO_MANIFEST_DIR"), "/../../public/data/v1/npc/");
    let (pj, mj, vj) = (json(&format!("{root}people.json")), json(&format!("{root}moves.json")), json(&format!("{root}vehicles.json")));
    let (pb, mb) = (std::fs::read(format!("{root}people.bin")).unwrap(), std::fs::read(format!("{root}moves.bin")).unwrap());
    // (the road rage's clips before the moves', as the worker has them: the stagger a push gives is one)
    let (rj, rb) = (json(&format!("{root}rage.json")), std::fs::read(format!("{root}rage.bin")).unwrap());
    let frames = pj["frames"].as_u64().unwrap() as usize;
    let sk = pj["skeletons"].as_u64().unwrap() as usize;
    let nb = pj["nb"].as_u64().unwrap() as usize;
    let w = nb * 3 + nb * (sk - 1);
    let off = pj["anim"].as_u64().unwrap() as usize;
    let rclips = rj["clips"].as_array().unwrap();
    let rframes = rclips.iter().map(|c| (c["row"].as_u64().unwrap() + c["len"].as_u64().unwrap()) as usize).max().unwrap();
    let mclips = mj["clips"].as_array().unwrap();
    let mframes = mclips.iter().map(|c| (c["row"].as_u64().unwrap() + c["len"].as_u64().unwrap()) as usize).max().unwrap();
    let extra = rframes + mframes;
    let mut halves = vec![0u16; (frames + extra) * w * 4];
    for (i, c) in pb[off..off + frames * w * 8].chunks_exact(2).enumerate() {
        halves[i] = u16::from_le_bytes([c[0], c[1]]);
    }
    let rig = nb * 12;
    for (bin, n, at) in [(&rb, rframes, frames), (&mb, mframes, frames + rframes)] {
        for f in 0..n {
            for k in 0..rig {
                let o = (f * rig + k) * 2;
                halves[(at + f) * w * 4 + k] = u16::from_le_bytes([bin[o], bin[o + 1]]);
            }
        }
    }
    let heads: Vec<f32> = pj["bones"].as_array().unwrap().iter().flat_map(|b| b["head"].as_array().unwrap().iter().map(|x| x.as_f64().unwrap() as f32).collect::<Vec<_>>()).collect();
    let (mut clips, mut names) = (Vec::new(), Vec::new());
    for c in pj["clips"].as_array().unwrap() {
        clips.extend_from_slice(&[c["row"].as_f64().unwrap() as f32, c["len"].as_f64().unwrap() as f32, c["stride"].as_f64().unwrap() as f32]);
        names.push(c["name"].as_str().unwrap().to_string());
    }
    let first_rage = names.len();
    for (cs, at) in [(rclips, frames), (mclips, frames + rframes)] {
        for c in cs {
            clips.extend_from_slice(&[(c["row"].as_u64().unwrap() as usize + at) as f32, c["len"].as_f64().unwrap() as f32, c["stride"].as_f64().unwrap() as f32]);
            names.push(c["name"].as_str().unwrap().to_string());
        }
    }
    let mut g = Game::new();
    g.set_anim(&halves, (frames + extra) as u32, sk as u32, &heads, &clips);
    let at = |n: &str| names.iter().position(|x| x == n).map(|i| i as i32).unwrap_or(-1);
    g.set_gaits(at("idle") as u32, at("walk") as u32, at("jog") as u32, at("run") as u32, at("runFast") as u32);
    let clip = |n: &str| mclips.iter().find(|c| c["name"] == n);
    let mut air = Vec::new();
    for n in ["jump", "runJump"] {
        let c = clip(n).unwrap();
        let (a, l) = (c["air"].as_array().unwrap(), c["len"].as_f64().unwrap() as f32);
        air.extend_from_slice(&[a[0].as_f64().unwrap() as f32 / l, a[1].as_f64().unwrap() as f32 / l]);
    }
    for n in ["carIn", "carOut"] {
        let c = clip(n).expect("the moves pack has no car clips: node tools/npc/moves_bake.mjs");
        let l = c["len"].as_f64().unwrap() as f32;
        air.extend(c["marks"].as_array().unwrap().iter().map(|m| m.as_f64().unwrap() as f32 / l));
    }
    g.set_moves(&MOVES.map(at), &air);
    let mut meta = vec![0.0f32; rclips.len() * 22];
    for (i, c) in rclips.iter().enumerate() {
        let b = |k: &str| c[k].as_bool().unwrap_or(false) as u32 as f32;
        meta[i * 22..i * 22 + 4].copy_from_slice(&[(first_rage + i) as f32, b("whole"), b("seated"), c["hold"].as_f64().unwrap_or(0.0) as f32]);
        if let Some(p) = c["path"].as_array().filter(|p| p.len() == 18) {
            for (j, x) in p.iter().enumerate() {
                meta[i * 22 + 4 + j] = x.as_f64().unwrap() as f32;
            }
        }
    }
    g.set_rage(&meta);
    g.set_seat_pose(&vj["driver"]["poses"]["rig"].as_array().unwrap().iter().map(|x| x.as_f64().unwrap() as f32).collect::<Vec<_>>());
    // (the models and their doors, as modelTable and doorTable make them)
    let (mut models, mut doors, mut mnames) = (Vec::new(), Vec::new(), Vec::new());
    for m in vj["models"].as_array().unwrap() {
        let f = |v: &serde_json::Value, d: f32| v.as_f64().map(|x| x as f32).unwrap_or(d);
        let role = ROLES.iter().position(|r| m["role"].as_str().or(m["name"].as_str()) == Some(r)).unwrap_or(0) as f32;
        let wh = &m["wheels"][0];
        let s = &m["cabin"]["seat"];
        let mut r = vec![role, f(&m["len"], 4.4), f(&m["wid"], 1.9), f(&m["hgt"], 1.45), f(&wh["axles"][0], 1.3), f(&wh["axles"][1], -1.3), f(&wh["r"], 0.31),
            f(&wh["track"], 0.75), f(&s[0], 0.0), f(&s[1], 0.0), f(&s[2], 0.0), if s.is_array() { 1.0 } else { 0.0 }];
        let b = m["cabin"]["box"].as_array();
        r.extend((0..7).map(|k| b.filter(|b| b.len() == 7).map(|b| b[k].as_f64().unwrap() as f32).unwrap_or(0.0)));
        models.extend(r);
        let d = m["panels"].get(0).and_then(|d| d.as_array()).map(|d| d.iter().map(|x| x.as_f64().unwrap_or(0.0) as f32).collect::<Vec<_>>());
        let mut rec = [0.0f32; 30];
        let gw = m["grips"]["wheel"].as_array().filter(|w| w.len() == 7 && !std::env::args().any(|a| a == "--nogrips"));
        if let Some(w) = gw {
            for (j, x) in w.iter().enumerate() {
                rec[22 + j] = x.as_f64().unwrap() as f32;
            }
            rec[29] = 1.0;
        }
        if let Some(d) = d.filter(|d| d[0] == 0.0 && d[4] != 0.0 && d[6].abs() > 0.9) {
            rec[..5].copy_from_slice(&[d[1], d[3], d[4], if d[8] > 0.0 { d[8] } else { 0.0 }, 1.0]);
            let s = &m["steps"];
            if let Some(y) = s["y"].as_array().filter(|y| !y.is_empty()) {
                let g = |v: &serde_json::Value| v.as_f64().unwrap_or(0.0) as f32;
                rec[5..11].copy_from_slice(&[g(&s["sill"]), g(&s["back"]), g(&s["x"][0]), g(&s["x"][1]), g(&s["z"]), y.len().min(4) as f32]);
                for (j, v) in y.iter().take(4).enumerate() {
                    rec[11 + j] = g(v);
                }
            }
            if let Some(h) = m["grips"]["doors"][0].as_array().filter(|h| h.len() == 6) {
                for (j, x) in h.iter().enumerate() {
                    rec[15 + j] = x.as_f64().unwrap() as f32;
                }
                rec[21] = 1.0;
            }
        }
        doors.extend(rec);
        mnames.push(m["name"].as_str().unwrap().to_string());
    }
    g.set_models(&models);
    g.set_doors(&doors);
    g.chunk_begin(1, 0.0, 0.0, true);
    let n = 65usize;
    g.chunk_heightfield(n as u32, n as u32, 7.8125, -250.0, 250.0, &vec![0.0; n * n]);
    g.chunk_end();
    (g, mnames)
}

fn out(g: &Game, i: usize) -> f32 {
    unsafe { *g.out_ptr().add(i) }
}

fn press(g: &mut Game, bits: f32) {
    unsafe { *(g.input_ptr() as *mut f32).add(IN_PRESSED) = bits };
}

/// a step and a snapshot, its time (s), and the events it sent
fn step(g: &mut Game, k: usize, evs: &mut Vec<[f32; EV_REC]>) -> f64 {
    let t = Instant::now();
    g.step(k % 2 == 0);
    g.write();
    let dt = t.elapsed().as_secs_f64();
    let ev = unsafe { std::slice::from_raw_parts(g.ev_ptr(), g.ev_len()) };
    for e in ev.chunks_exact(EV_REC) {
        evs.push(e.try_into().unwrap());
    }
    g.ev_clear();
    press(g, 0.0);
    dt
}

fn main() {
    let jack: u32 = std::env::args().find_map(|a| a.strip_prefix("--jack=").and_then(|v| v.parse().ok())).unwrap_or(0);
    let asked: Vec<String> = std::env::args().skip(1).filter(|a| !a.starts_with("--")).collect();
    let (_, names) = game();
    let list: Vec<String> = if asked.is_empty() { vec!["sedan".into(), "lp-bmw-m3-e46".into(), "lp-cadillac-escalade".into(), "lp-sprinter-minibus".into()] } else { asked };
    for name in list {
        let Some(m) = names.iter().position(|n| *n == name) else { println!("{name}: no such model"); continue };
        let (mut g, _) = game();
        let car = g.vehicle_spawn(m as u32, 0.0, 0.0, 0.0, std::f32::consts::FRAC_PI_2);
        // (--from=x,z: somewhere else to start from, three's axes from the car's middle: the far side is +z)
        let from: Option<(f64, f64)> = std::env::args().find_map(|a| a.strip_prefix("--from=").and_then(|v| v.split_once(',')).and_then(|(x, z)| Some((x.parse().ok()?, z.parse().ok()?))));
        let (fx, fz) = from.unwrap_or((-1.0, -4.0));
        g.player_spawn(fx, 0.0, fz, 0.0);
        if jack > 0 {
            // (the drivers as the page has them: src/npc/driver.ts DRIVERS, people.json's order and skeletons)
            let root = concat!(env!("CARGO_MANIFEST_DIR"), "/../../public/data/v1/npc/");
            let vs = json(&format!("{root}people.json"))["variants"].as_array().unwrap().clone();
            let idx = |n: &str| vs.iter().position(|v| v["name"] == n).map(|i| i as u8).unwrap_or(255);
            g.set_skeletons(&vs.iter().map(|v| v["skel"].as_u64().unwrap_or(0) as u8).collect::<Vec<_>>());
            g.set_drivers(&[idx("lp_m_tee"), idx("lp_f_casual")]);
            g.vehicle_set_driver(car as u32, true);
            let k = (0..).find(|&k| accra_phys::tune::tune_info().split("},{").nth(k).is_some_and(|d| d.contains("veh.jackHow"))).unwrap();
            accra_phys::tune::set_tune(k as u32, jack as f32);
        }
        let mut evs = Vec::new();
        for k in 0..240 {
            step(&mut g, k, &mut evs);
        }
        // ---- in: F (a press: bit 2 of IN_PRESSED, src/game/input.ts), timed to the wheel
        evs.clear();
        let (mut steps, mut k0, mut busy, mut idle) = (0usize, 240usize, Vec::new(), Vec::new());
        g.enter_vehicle(car, false);
        let mut door_max = 0.0f32;
        // (the driver: the person other than the player, their state as each step writes it)
        let them = |g: &Game| (0..out(g, S_NCHR) as usize).map(|i| CHR_OFF + i * CHR_REC).find(|&o| out(g, o + 9) > 1.5);
        let mut seen: Vec<(f32, f32)> = Vec::new();
        // (the walk to the door: the nearest it came to the car's footprint, the worst angle between where they face and
        // where they go while going, until the door's latch)
        let (hl, hw) = (names_len(&name) * 0.5, names_wid(&name) * 0.5);
        let (mut walk_t, mut nearest, mut askew, mut prev, mut moved) = (0.0f32, f32::MAX, 0.0f32, None::<(f32, f32)>, false);
        while !evs.iter().any(|e| e[0] == 4.0) && steps < 120 * 15 {
            busy.push(step(&mut g, k0, &mut evs));
            if walk_t == 0.0 {
                let (x, z, yaw) = (out(&g, CHR_OFF), out(&g, CHR_OFF + 2), out(&g, CHR_OFF + 3));
                let (cx, cz) = (out(&g, VEH_OFF), out(&g, VEH_OFF + 2));
                let (dx, dz) = ((x - cx).abs() - hl, (z - cz).abs() - hw);
                nearest = nearest.min(if dx > 0.0 || dz > 0.0 { (dx.max(0.0).powi(2) + dz.max(0.0).powi(2)).sqrt() } else { dx.max(dz) });
                if let Some((px, pz)) = prev {
                    let (vx, vz) = ((x - px) * 120.0, (z - pz) * 120.0);
                    let sp = (vx * vx + vz * vz).sqrt();
                    if sp > 0.5 { moved = true; } else if moved { walk_t = steps as f32 / 120.0; }
                    if sp > 0.6 && steps > 48 && walk_t == 0.0 {
                        let mut e = vx.atan2(vz) - yaw;
                        while e > std::f32::consts::PI { e -= std::f32::consts::TAU; }
                        while e < -std::f32::consts::PI { e += std::f32::consts::TAU; }
                        askew = askew.max(e.abs().to_degrees());
                    }
                }
                if std::env::var("WALK").is_ok() && steps % 15 == 0 {
                    let (px, pz) = prev.unwrap_or((x, z));
                    println!("    t {:.2}: at ({x:.2}, {z:.2}) yaw {:.0} going {:.0} deg at {:.2} m/s", steps as f32 / 120.0, yaw.to_degrees(), (x - px).atan2(z - pz).to_degrees(), ((x - px).powi(2) + (z - pz).powi(2)).sqrt() * 120.0);
                }
                prev = Some((x, z));
            }
            door_max = door_max.max(out(&g, VEH_OFF + 31));
            if let Some(o) = them(&g) {
                if seen.last().is_none_or(|l| l.1 != out(&g, o + 6)) {
                    seen.push((steps as f32 / 120.0, out(&g, o + 6)));
                }
            }
            steps += 1;
            k0 += 1;
        }
        let t_in = steps as f32 / 120.0;
        if from.is_some() {
            println!("{name}: from ({fx}, {fz}): walked to the door in {walk_t:.2} s, nearest the car's footprint {nearest:.2} m, facing off its way by up to {askew:.0} deg");
        }
        let doors_in: Vec<f32> = evs.iter().filter(|e| e[0] == 11.0).map(|e| e[2]).collect();
        let running = evs.iter().find(|e| e[0] == 4.0).map(|e| e[2]).unwrap_or(-1.0);
        let driving = out(&g, S_MODE) == 2.0;
        // (the hands on the model's steering wheel: how far each is from where it holds it, straight and turned)
        let (mut gaps, mut seated) = (Vec::new(), Vec::new());
        for steer in [0.0f32, 1.0, -1.0] {
            unsafe { *(g.input_ptr() as *mut f32).add(IN_STEER) = steer };
            for _ in 0..90 {
                seated.push(step(&mut g, k0, &mut evs));
                k0 += 1;
            }
            if g.pg_rim_gap() {
                gaps.push(format!("{:.3}/{:.3}", g.scratch(0), g.scratch(1)));
            }
        }
        unsafe { *(g.input_ptr() as *mut f32).add(IN_STEER) = 0.0 };
        seated.sort_by(|a, b| a.partial_cmp(b).unwrap());
        println!("  the hands from the rim (left/right, m; straight, full right, full left): {}; a step at the wheel {:.2} us (median of {})",
            if gaps.is_empty() { "no wheel".into() } else { gaps.join(", ") }, seated[seated.len() / 2] * 1e6, seated.len());
        for k in 0..480 {
            step(&mut g, k0, &mut evs);
            if let Some(o) = them(&g) {
                if seen.last().is_none_or(|l| l.1 != out(&g, o + 6)) {
                    seen.push((t_in + k as f32 / 120.0, out(&g, o + 6)));
                }
            }
            k0 += 1;
        }
        if jack > 0 {
            let at = them(&g).map(|o| (out(&g, o), out(&g, o + 1), out(&g, o + 2)));
            println!("{name}: jack {jack}: the driver's states (s, 0 on foot 1 down 2 getting up 3 seated) {seen:?}; 4 s after the player is in, at {at:?} (the car's middle 0, 0); EV_ENTER's running {running}");
        }
        // (--drive=s: driven on for s seconds and stopped first, away from where they got in)
        let drive: f32 = std::env::args().find_map(|a| a.strip_prefix("--drive=").and_then(|v| v.parse().ok())).unwrap_or(0.0);
        if drive > 0.0 {
            for k in 0..((drive + 4.0) * 120.0) as usize {
                let p = g.input_ptr() as *mut f32;
                let going = (k as f32) < drive * 120.0;
                let moving = g.vehicle_speed(g.possessed()) > 0.3;
                unsafe { *p.add(IN_THROTTLE) = if going { 1.0 } else { 0.0 }; *p.add(IN_BRAKE) = if !going && moving { 1.0 } else { 0.0 }; }
                step(&mut g, k0, &mut evs);
                k0 += 1;
            }
            let p = g.input_ptr() as *mut f32;
            unsafe { *p.add(IN_THROTTLE) = 0.0; *p.add(IN_BRAKE) = 0.0; }
        }
        let (car_x, car_z) = (out(&g, VEH_OFF), out(&g, VEH_OFF + 2));
        // ---- out: the clip back to the feet
        evs.clear();
        g.exit_vehicle(false);
        steps = 0;
        let mut on_foot = 0.0;
        let (mut cam_far, mut focus_far, mut low) = (0.0f32, 0.0f32, f32::MAX);
        while steps < 120 * 15 {
            busy.push(step(&mut g, k0, &mut evs));
            steps += 1;
            k0 += 1;
            cam_far = cam_far.max(((out(&g, S_CAM) - car_x).powi(2) + (out(&g, S_CAM + 2) - car_z).powi(2)).sqrt());
            focus_far = focus_far.max(((out(&g, S_FOCUS_X) - car_x).powi(2) + (out(&g, S_FOCUS_Z) - car_z).powi(2)).sqrt());
            low = low.min(out(&g, CHR_OFF + 1));
            if out(&g, S_MODE) == 1.0 && out(&g, CHR_OFF + 6) == 0.0 && evs.iter().filter(|e| e[0] == 11.0).count() >= 2 && out(&g, VEH_OFF + 31) == 0.0 {
                on_foot = steps as f32 / 120.0;
                break;
            }
        }
        let doors_out: Vec<f32> = evs.iter().filter(|e| e[0] == 11.0).map(|e| e[2]).collect();
        if drive > 0.0 {
            println!("{name}: driven {:.0} m from where they got in, then out: the camera at most {cam_far:.1} m from the car, the focus {focus_far:.1} m, the person's feet as low as {low:.2} m, {}",
                (car_x * car_x + car_z * car_z).sqrt(), if on_foot > 0.0 { format!("on foot in {on_foot:.2} s") } else { "not on foot".into() });
        }
        let (px, pz) = (out(&g, CHR_OFF), out(&g, CHR_OFF + 2));
        // ---- standing, the same number of steps, for the cost against
        for _ in 0..busy.len() {
            idle.push(step(&mut g, k0, &mut evs));
            k0 += 1;
        }
        let med = |v: &mut Vec<f64>| {
            v.sort_by(|a, b| a.partial_cmp(b).unwrap());
            v[v.len() / 2] * 1e6
        };
        println!("{name}: in {t_in:.2} s (door to {door_max:.2}, sounds {doors_in:?} = latch 1, slam 0), driving {driving}; out {on_foot:.2} s, sounds {doors_out:?}, on foot at {px:.2}, {pz:.2} (the car's middle 0, 0, the driver's side -z)");
        println!("  a step while getting in or out {:.2} us, standing {:.2} us (medians of {} steps)", med(&mut busy), med(&mut idle), idle.len());
    }
}
