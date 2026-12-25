// The craft in a rolling sea and its surf, minutes on end: driven through it, thrown, turned over, got on again, and every number the game is told
// looked at each step: none may go wrong (a sum with no answer in it: one silences the sound for good, and moves on from thing to thing).
// `cargo run --release --example craftsea [kind]`
use accra_phys::layout::*;
use accra_phys::water::sea::*;
use accra_phys::Game;
use accra_sea::craft_table as table;
use accra_sea::waves::{COPIES, LAYER};

fn input(g: &Game, k: usize, v: f32) { unsafe { *(g.input_ptr() as *mut f32).add(k) = v }; }
fn json(p: &str) -> serde_json::Value { serde_json::from_str(&std::fs::read_to_string(p).unwrap()).unwrap() }
/// land west of x = 0, the bed east of it, 1 in 30 down to seven metres
fn ground(x: f64) -> f64 { (-x / 30.0).clamp(-7.0, 5.0) }
const N: usize = 128;

fn tell(g: &mut Game, t: f64, high: f64) {
    let i = unsafe { std::slice::from_raw_parts_mut(g.sea_inbox(), HEAD) };
    i[KIND] = WAVES as f64;
    i[AT] = t;
    i[TIDE] = 0.0;
    i[LIFT] = 0.0;
    i[SURF..SURF + 8].copy_from_slice(&[high, 1200.0 + t, 0.0, 0.0, -60.0, 1.0, -1.0, -1.0]);
    i[WIND..WIND + 6].copy_from_slice(&[0.94, 0.34, 1.0 / 107.0, 0.1, 1.0, (30.0 + t) % 240.0]);
    let o = OPEN + 3;
    (i[OPEN], i[OPEN + 1], i[OPEN + 2]) = (4.0, 0.0, 0.0);
    for k in 0..COPIES {
        let p = [0.13 + k as f64 * 0.21 - t * 0.011 * (k as f64 + 1.0), 0.71 - k as f64 * 0.13 + t * 0.007 * k as f64, 1.0 / 5f64.sqrt(), 0.0];
        i[o + k * 4..o + k * 4 + 4].copy_from_slice(&p);
    }
    for k in 0..4 {
        let (a, tile) = (0.4 + k as f64 * 0.7, [160.0, 73.0, 31.0, 13.0][k]);
        let l = [a.cos(), a.sin(), 1.0 / tile, [0.45, 0.22, 0.09, 0.03][k] * high, 0.3 - t * (9.81 * tile / 8.0 / 6.283f64).sqrt() / tile, 0.6];
        i[o + COPIES * 4 + k * LAYER..o + COPIES * 4 + (k + 1) * LAYER].copy_from_slice(&l);
    }
    i[INLAND] = 0.0;
    i[BLOCK_N] = 0.0;
    g.sea_told();
}

fn half(v: f32) -> u16 {
    // (enough of one for metres)
    if v == 0.0 { return 0; }
    let b = v.to_bits();
    let (s, e, m) = ((b >> 16) & 0x8000, ((b >> 23) & 255) as i32 - 112, (b >> 13) & 0x3ff);
    if e <= 0 { s as u16 } else { (s | ((e as u32) << 10) | m) as u16 }
}

fn game() -> Game {
    let root = concat!(env!("CARGO_MANIFEST_DIR"), "/../../public/data/v1/npc/");
    let mut g = Game::new();
    let names: Vec<String> = ["clips.json", "clips.game.json"].iter().flat_map(|f| json(&format!("{root}{f}"))["clips"].as_array().unwrap().iter().map(|c| c["name"].as_str().unwrap().to_string()).collect::<Vec<_>>()).collect();
    g.set_anim(&std::fs::read(format!("{root}clips.bin")).unwrap(), &std::fs::read(format!("{root}clips.game.bin")).unwrap(), &[]);
    let at = |n: &str| names.iter().position(|x| x == n).unwrap() as u32;
    g.set_gaits(at("idle"), at("walk"), at("jog"), at("run"), at("runFast"));
    let vj = json(&format!("{root}vehicles.json"));
    g.set_seat_pose(&vj["driver"]["poses"]["rig"].as_array().unwrap().iter().map(|x| x.as_f64().unwrap() as f32).collect::<Vec<_>>());
    g.set_models(&vec![0.0; 19]);
    for k in 0..COPIES {
        let h: Vec<f32> = (0..N * N).map(|q| {
            let (x, y) = ((q % N) as f32 / N as f32 * 6.2832, (q / N) as f32 / N as f32 * 6.2832);
            (1..9).map(|m| ((m as f32 * x + (m * 3 % 7) as f32 * y + (k * m) as f32).sin()) / m as f32).sum::<f32>() * 0.5
        }).collect();
        g.sea_noise(k, N, &h);
    }
    // (the shore along x = 0: more than 0 on land)
    let d: Vec<u16> = (0..400 * 400).map(|q| half(300.0 - ((q % 400) as f32 + 0.5) * 2.0)).collect();
    g.sea_shore(-300.0, -400.0, 2.0, 400, &d);
    g.sea_calm(-300.0, -400.0, 2.0, 400, 1.0, &vec![0u16; 400 * 400]);
    for k in 0..25u32 {
        let (cx, cz) = ((k % 5) as f64 * 500.0 - 1000.0, (k / 5) as f64 * 500.0 - 1000.0);
        let n = 65usize;
        g.chunk_begin(k + 1, cx, cz, true);
        let h: Vec<f32> = (0..n * n).map(|i| ground(cx - 250.0 + (i % n) as f64 * 7.8125) as f32).collect();
        g.chunk_heightfield(n as u32, n as u32, 7.8125, -250.0, 250.0, &h);
        g.chunk_end();
    }
    g
}

/// the first number of the snapshot, or of the events, that is no number
fn wrong(g: &Game) -> Option<String> {
    let s = unsafe { std::slice::from_raw_parts(g.out_ptr(), SNAP_LEN) };
    if let Some(k) = s.iter().position(|v| !v.is_finite()) {
        let v = if (VEH_OFF..CHR_OFF).contains(&k) { format!("vehicle {} number {}", (k - VEH_OFF) / VEH_REC, (k - VEH_OFF) % VEH_REC) } else { format!("place {k}") };
        return Some(format!("the snapshot's {v}"));
    }
    let e = unsafe { std::slice::from_raw_parts(g.ev_ptr(), g.ev_len()) };
    e.iter().position(|v| !v.is_finite()).map(|k| format!("event {:?}", &e[k / EV_REC * EV_REC..(k / EV_REC + 1) * EV_REC]))
}

fn main() {
    let only: Vec<u32> = std::env::args().skip(1).filter_map(|a| a.parse().ok()).collect();
    let mut bad = 0;
    // `far [kind]`: put, with the player, where the physics knows nothing of the water yet (the page tells of it some frames later): is she had over?
    if std::env::args().any(|a| a == "far") {
        // (the open sea off Labadi as the page tells of it is some 0.7 of these waves)
        const HIGH: f64 = 1.0;
        for kind in [4u32, 5, 0, 8] {
            if !only.is_empty() && !only.contains(&kind) { continue; }
            for (late, head) in [(-1.0f64, 1.2f32), (-1.0, 0.2), (-1.0, 2.2), (0.05, 1.2), (0.3, 0.2), (0.8, 2.2)] {
                let mut g = game();
                tell(&mut g, 0.0, HIGH);
                let window = |g: &mut Game| {
                    let d: Vec<u16> = (0..400 * 400).map(|q| half(-300.0 - ((q % 400) as f32 + 0.5) * 2.0)).collect();
                    g.sea_shore(500.0, -400.0, 2.0, 400, &d);
                    g.sea_calm(500.0, -400.0, 2.0, 400, 1.0, &vec![0u16; 400 * 400]);
                };
                // (less than nothing: it is known from the first)
                if late < 0.0 { window(&mut g); }
                let slot = g.craft_put(kind, 0, 900.0, -6.0, 0.0, head, true);
                let (mut t, mut up, mut high, mut off) = (0.0f64, 1.0f32, 0.0f64, None);
                while t < 12.0 {
                    if t >= late {
                        if t - late < 0.009 { window(&mut g); }
                        tell(&mut g, t, HIGH);
                    }
                    g.step(t == 0.0);
                    g.write();
                    g.ev_clear();
                    if off.is_none() && g.possessed() < 0 { off = Some(t); }
                    let s = unsafe { std::slice::from_raw_parts(g.out_ptr(), SNAP_LEN) };
                    let o = VEH_OFF + slot.max(0) as usize * VEH_REC;
                    if std::env::var("TRACE").is_ok() && (t * 120.0).round() as i32 % 30 == 0 {
                        println!("  {t:5.2} s: her at {:.2} {:.2} {:.2}, up {:.2}, water {:?}", s[o], s[o + 1], s[o + 2], 1.0 - 2.0 * (s[o + 3] * s[o + 3] + s[o + 5] * s[o + 5]), g.boat_of(slot).map(|b| b.water));
                    }
                    up = up.min(1.0 - 2.0 * (s[o + 3] * s[o + 3] + s[o + 5] * s[o + 5]));
                    if t > late { high = high.max(s[o + 1] as f64); }
                    t += 1.0 / 120.0;
                }
                let ok = off.is_none() && up > 0.6 && high < 3.0;
                if !ok { bad += 1; }
                println!("{:12} told of the water after {late:.2} s: {}, least upright {up:.2}, {high:.1} m high at most {}", table::kind(kind).unwrap().name,
                    off.map_or("aboard all along".into(), |t| format!("OFF HER at {t:.1} s")), if ok { "" } else { "WRONG" });
            }
        }
        println!("{}", if bad == 0 { "all right".to_string() } else { format!("{bad} WRONG") });
        return;
    }
    // `sit [kind]`: aboard and nothing done, three minutes among the breakers from each of eight sides: is she had over, what is in her, where she goes
    if std::env::args().any(|a| a == "sit") {
        for kind in [5u32, 4, 0, 8] {
            if !only.is_empty() && !only.contains(&kind) { continue; }
            for (high, x0) in [(0.8f64, 30.0f64), (0.8, 60.0), (1.2, 40.0), (1.0, 290.0), (2.0, 290.0)] {
                print!("{:12} waves {high:.1} m, {x0:2} m out:", table::kind(kind).unwrap().name);
                for k in 0..8 {
                    let mut g = game();
                    tell(&mut g, 0.0, high);
                    let slot = g.craft_put(kind, 0, x0, 0.0, 0.0, k as f64 as f32 * std::f32::consts::FRAC_PI_4 + 0.2, true);
                    let (mut t, mut full) = (0.0f64, 0.0f32);
                    while t < 180.0 && (g.possessed() >= 0 || t < 1.0) {
                        tell(&mut g, t, high);
                        g.step(t == 0.0);
                        g.step(false);
                        g.write();
                        g.ev_clear();
                        full = full.max(g.boat_of(slot).map_or(0.0, |b| b.water));
                        t += 2.0 / 120.0;
                    }
                    g.vehicle_pos(slot);
                    print!(" [{}{:.0} l, {:+.0} {:+.0}]", if t < 180.0 { format!("OVER {t:.0} s, ") } else { String::new() }, full * 1000.0, g.scratch(0) - x0, g.scratch(2));
                }
                println!();
            }
        }
        return;
    }
    // `offon [kind]`: off her with F out at sea, six seconds in the water, F again, twelve times a wave's height: is she got back onto, and after how long
    if std::env::args().any(|a| a == "offon") {
        let mut bad = 0;
        for kind in [4u32, 5, 0] {
            if !only.is_empty() && !only.contains(&kind) { continue; }
            for high in [0.4f64, 0.8, 1.4] {
                let (mut back, mut slow, mut why) = (0, 0.0f64, Vec::new());
                for k in 0..12 {
                    let mut g = game();
                    let from = k as f64 * 2.3;
                    let mut t = 0.0f64;
                    // (how long it took, when `till` came)
                    let mut run = |g: &mut Game, secs: f64, till: &dyn Fn(&Game) -> bool| -> Option<f64> {
                        let start = t;
                        while t < start + secs {
                            tell(g, from + t, high);
                            g.step(t == 0.0);
                            g.write();
                            g.ev_clear();
                            t += 1.0 / 120.0;
                            if till(g) { return Some(t - start); }
                        }
                        None
                    };
                    tell(&mut g, from, high);
                    let slot = g.craft_put(kind, 0, 60.0 + k as f64 * 4.0, 0.0, k as f64 * 3.0, k as f32 * 0.9, true);
                    run(&mut g, 3.0, &|_| false);
                    let gap = |g: &mut Game| { let p = g.player(); let h = g.person(p).map(|c| c.hips()).unwrap(); g.vehicle_pos(slot); [h.x as f64 - g.scratch(0), h.y as f64 - g.scratch(1), h.z as f64 - g.scratch(2)] };
                    let out = g.exit_vehicle(false);
                    run(&mut g, 6.4, &|_| false);
                    let d = gap(&mut g);
                    let (near, state) = (g.nearest_vehicle(2.5), g.person(g.player()).map(|c| format!("{:?} {:?}", c.state, c.swim.doing)).unwrap());
                    let began = g.enter_vehicle(near, false);
                    if let Some(took) = run(&mut g, 25.0, &|g| g.possessed() == slot) { back += 1; slow = slow.max(took); } else { bad += 1; why.push(format!("out {out}, then at {d:.1?} from her, {state}; nearest {near} (she is {slot}), began {began}; at the end {:.1?}, {:?}", gap(&mut g), g.person(g.player()).map(|c| format!("{:?} {:?}", c.state, c.swim.doing)))); }
                }
                println!("{:12} waves {high:.1} m: back on her {back} of 12, the slowest after {slow:.1} s", table::kind(kind).unwrap().name);
                for w in why { println!("    {w}"); }
            }
        }
        println!("{bad} WRONG");
        return;
    }
    // `ashore [kind]`: straight at the beach through the breakers with the throttle held, twelve times a wave's height: who comes off, where, and why
    if std::env::args().any(|a| a == "ashore") {
        for kind in [4u32, 5, 0, 8] {
            if !only.is_empty() && !only.contains(&kind) { continue; }
            for high in [0.4f64, 0.7, 1.0] {
                let (mut lost, mut why) = (0, Vec::new());
                for k in 0..12 {
                    let mut g = game();
                    let from = k as f64 * 2.3;
                    tell(&mut g, from, high);
                    let slot = g.craft_put(kind, 0, 60.0, 0.0, k as f64 * 3.0, 1.5 * std::f32::consts::PI, true);
                    let (mut t, mut still, mut was) = (0.0f64, 0.0f32, String::new());
                    let (mut log, mut told, mut last) = (Vec::new(), false, 0.0f64);
                    while t < 40.0 && still < 2.0 {
                        tell(&mut g, from + t, high);
                        input(&g, IN_THROTTLE, if t > 0.5 { 1.0 } else { 0.0 });
                        let v0 = g.vehicle_speed(slot);
                        g.step(t == 0.0);
                        g.write();
                        g.ev_clear();
                        t += 1.0 / 120.0;
                        g.vehicle_pos(slot);
                        let (x, y, v) = (g.scratch(0), g.scratch(1), g.vehicle_speed(slot));
                        if g.possessed() < 0 { lost += 1; why.push(was); break; }
                        let q = g.hull_turn(slot);
                        let b = g.boat_of(slot).unwrap();
                        was = format!("{x:.0} m out at {:.0} km/h (a step before {:.0}), {:.1} g, bow {:+.0} deg, up {:.2}, {:.2} m over the bed", v * 3.6, v0 * 3.6, b.jolt, (q * rapier3d::prelude::Vector::X).y.asin().to_degrees(), (q * rapier3d::prelude::Vector::Y).y, y - ground(x));
                        if std::env::var("TRACE").is_ok() {
                            log.push(format!("      {t:.3} s: {was}, beds {:.2}, wet {:.2}, up at {:.2} m/s", b.beds, b.wet, (y - last) * 120.0));
                            if y - ground(x) > 2.0 && x < 6.0 && !told { told = true; println!("  ride {k}, waves {high}:"); for l in log.iter().rev().take(70).rev() { println!("{l}"); } }
                        }
                        last = y;
                        still = if v.abs() < 0.2 && t > 3.0 { still + 1.0 / 120.0 } else { 0.0 };
                    }
                }
                println!("{:12} waves {high:.1} m: {lost} of 12 off her", table::kind(kind).unwrap().name);
                for w in why { println!("    {w}"); }
            }
        }
        return;
    }
    for kind in [5u32, 4, 0, 8, 6, 7] {
        if !only.is_empty() && !only.contains(&kind) { continue; }
        for (high, x0) in [(0.8f64, 40.0f64), (0.8, 120.0), (2.0, 60.0)] {
            let mut g = game();
            tell(&mut g, 0.0, high);
            let (mut aboard, mut off, mut deep, mut t) = (0u32, 0u32, 0.0f32, 0.0f64);
            let mut found = None;
            let mut kinds = std::collections::BTreeMap::new();
            'run: for k in 0..12 {
                let slot = g.craft_put(kind, 0, x0, -6.0, k as f64 * 8.0, 1.2 + k as f32 * 1.1, true);
                for i in 0..(22 * 120) {
                    // (at the end of the ride turned over by hand: who is on her goes into the water, and swims)
                    if i == 14 * 120 { g.pg_roll(slot, 3.0); }
                    if i % 2 == 0 { tell(&mut g, t, high); }
                    input(&g, IN_THROTTLE, if i > 120 { 1.0 } else { 0.0 });
                    input(&g, IN_MOVE_Y, if i > 120 { 1.0 } else { 0.0 });
                    input(&g, IN_STEER, if i > 900 { if k % 2 == 0 { 0.8 } else { -0.8 } } else { 0.0 });
                    g.step(i == 0);
                    t += 1.0 / 120.0;
                    g.write();
                    if g.possessed() >= 0 { aboard += 1 } else { off += 1 }
                    if let Some(w) = wrong(&g) { found = Some(format!("{w}, ride {k} at {:.2} s, {}", i as f32 / 120.0, if g.possessed() >= 0 { "aboard" } else { "off her" })); break 'run; }
                    let s = unsafe { std::slice::from_raw_parts(g.out_ptr(), SNAP_LEN) };
                    deep = deep.max((s[VEH_OFF + 1]).abs());
                    let e: Vec<f32> = unsafe { std::slice::from_raw_parts(g.ev_ptr(), g.ev_len()) }.to_vec();
                    for c in e.chunks_exact(EV_REC) {
                        *kinds.entry(c[0] as i32).or_insert(0) += 1;
                        // (who is heard: src/game/sound.ts asks where they are)
                        if g.char_pos(g.player()) && !(0..3).all(|k| g.scratch(k).is_finite()) { found = Some(format!("the place of person {} of event {c:?}", c[1])); break 'run; }
                    }
                    // (and each step, down or not)
                    if g.char_pos(g.player()) && !(0..3).all(|k| g.scratch(k).is_finite()) { found = Some(format!("the player's place at {:.2} s", i as f32 / 120.0)); break 'run; }
                    g.ev_clear();
                }
            }
            if found.is_some() { bad += 1; }
            println!("{:28} waves {high:.1} m, {x0:3} m out: aboard {:5.1} s, off her {:5.1} s; {}", table::kind(kind).unwrap().name, aboard as f32 / 120.0, off as f32 / 120.0, found.map_or("every number right".into(), |f| format!("WRONG: {f}")));
            println!("    events, how many of each kind: {kinds:?}; {deep:.1} m up or down at most");
        }
    }
    println!("{}", if bad == 0 { "all right".to_string() } else { format!("{bad} WRONG") });
}
