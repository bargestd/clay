// Riding the beaches' quad bike (vehicle.rs ROLE_QUAD, ride.rs), set up as the game worker does it, on the road and on
// sand: it stands on its wheels, is walked to and got on, its pace, its brakes and reverse, full lock held at four
// speeds without going over, the hands and feet on their places all the while, off it again; a step's cost. Then the
// beach's own (wasm/accra-sim rides.rs, its near list written here): one for hire is there to take with F, one somebody is
// riding is not; a ridden one driven into throws its rider, a man or a woman as they rode.
// `cargo run --release --example quad`
use accra_phys::layout::*;
use accra_phys::traffic::*;
use accra_phys::Game;
use std::time::Instant;

const ROLES: [&str; 10] = ["sedan", "hatch", "suv", "pickup", "trotro", "truck", "bus", "moto", "bicycle", "quad"];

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
    let mut bad = 0;
    let only: Vec<&String> = args.iter().filter(|a| !a.starts_with("--")).collect();
    for (mi, m) in vj["models"].as_array().unwrap().iter().enumerate() {
        if m.get("quad").is_none() {
            continue;
        }
        let name = m["name"].as_str().unwrap();
        if !only.is_empty() && !only.iter().any(|o| *o == name) {
            continue;
        }
        for road in [true, false] {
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
            if let Some(q) = x.get("quad") {
                let v = |k: &str| q[k].as_array().unwrap().iter().map(|x| x.as_f64().unwrap() as f32).collect::<Vec<_>>();
                let f = v("foot");
                rec[..6].copy_from_slice(&v("head"));
                rec[6..11].copy_from_slice(&[f[0] + 0.085, f[1] - 0.075, 0.0, 0.0, -f[2]]);
                rec[11..14].copy_from_slice(&v("saddle"));
                rec[14..17].copy_from_slice(&v("grip"));
                rec[17..20].copy_from_slice(&[1.0, q["lean"].as_f64().unwrap() as f32, 1.0]);
            }
            bikes.extend(rec);
        }
        g.set_models(&models);
        g.set_bikes(&bikes);
        for k in 0..25u32 {
            let n = 65usize;
            g.chunk_begin(k + 1, (k % 5) as f64 * 500.0 - 1000.0, (k / 5) as f64 * 500.0 - 1000.0, true);
            g.chunk_heightfield(n as u32, n as u32, 7.8125, -250.0, 250.0, &vec![0.0; n * n]);
            if road {
                g.chunk_roads(&[-250.0, 0.0, 250.0, 0.0, 260.0, 2.0]);
            }
            g.chunk_end();
        }
        let mut fail = |ok: bool, what: &str| {
            if !ok {
                bad += 1;
                println!("  WRONG: {what}");
            }
        };
        let slot = g.vehicle_spawn(mi as u32, 0.0, 0.3, 0.0, 0.0);
        g.player_spawn(0.4, 0.0, -2.5, 0.0);
        let run = |g: &mut Game, s: f32| for _ in 0..(s * 120.0) as usize { g.step(false) };
        run(&mut g, 1.0);
        g.vehicle_pos(slot);
        println!("{name} on {}: stands at {:.3} m", if road { "the road" } else { "sand" }, g.scratch(1));
        fail(g.scratch(1).abs() < 0.03, "its wheels are not on the ground at rest");
        assert!(g.enter_vehicle(slot, false), "could not get on");
        run(&mut g, 4.0);
        fail(g.possessed() == slot, "not on it 4 s after F");
        let gap = |g: &mut Game| if g.pg_ride_gap() { (0..4).map(|k| g.scratch(k)).fold(0.0, f64::max) } else { 9.0 };
        let mut worst = gap(&mut g);
        // from standing: 0 to 30, the top speed
        let (mut t, mut to30) = (0.0f32, f32::NAN);
        input(&g, IN_THROTTLE, 1.0);
        while t < 14.0 {
            g.step(false);
            t += 1.0 / 120.0;
            if to30.is_nan() && g.vehicle_speed(slot) * 3.6 >= 30.0 { to30 = t }
        }
        let top = g.vehicle_speed(slot) * 3.6;
        worst = worst.max(gap(&mut g));
        input(&g, IN_THROTTLE, 0.0);
        input(&g, IN_BRAKE, 1.0);
        let mut stop = 0.0f32;
        while g.vehicle_speed(slot) > 0.3 && stop < 9.0 {
            g.step(false);
            stop += 1.0 / 120.0;
        }
        run(&mut g, 3.0);
        let back = g.vehicle_speed(slot) * 3.6;
        input(&g, IN_BRAKE, 0.0);
        run(&mut g, 2.0);
        println!("  0-30 in {to30:.1} s, top {top:.0} km/h, stops in {stop:.1} s, reverses at {back:.0} km/h");
        fail(to30 < 4.0 && top > 45.0 && top < 90.0 && stop < 4.0 && back < -5.0, "its pace");
        // full lock held at each speed: how sharply it turns, how far it tips, whether it goes over
        for kmh in [10.0f32, 20.0, 35.0, 55.0] {
            g.vehicle_reset(slot as u32);
            run(&mut g, 1.5);
            input(&g, IN_THROTTLE, 1.0);
            let mut t = 0.0;
            while g.vehicle_speed(slot) * 3.6 < kmh && t < 12.0 {
                g.step(false);
                t += 1.0 / 120.0;
            }
            input(&g, IN_STEER, 1.0);
            let (mut tip, mut yaw, mut n) = (0.0f64, 0.0f64, 0);
            for i in 0..360 {
                input(&g, IN_THROTTLE, if g.vehicle_speed(slot) * 3.6 < kmh { 0.8 } else { 0.0 });
                g.step(false);
                g.vehicle_motion(slot);
                tip = tip.max(g.scratch(3));
                if i > 120 { yaw += g.scratch(1).abs(); n += 1; }
            }
            worst = worst.max(gap(&mut g));
            let (v, yaw) = (g.vehicle_speed(slot), yaw / n as f64);
            println!("  full lock from {kmh:.0} km/h: {:.0} deg/s, radius {:.1} m, holds {:.0} km/h, tips {:.0} deg", yaw.to_degrees(), v as f64 / yaw.max(0.01), v * 3.6, tip.to_degrees());
            fail(tip < 0.45 && g.possessed() == slot, "it goes over in a turn");
            input(&g, IN_STEER, 0.0);
            input(&g, IN_THROTTLE, 0.0);
            run(&mut g, 2.0);
        }
        println!("  hands and feet at most {:.1} mm from the grips and boards", worst * 1000.0);
        fail(worst < 0.02, "a hand or a foot off its place");
        let t0 = Instant::now();
        run(&mut g, 10.0);
        println!("  a step ridden: {:.1} us", t0.elapsed().as_secs_f64() * 1e6 / 1200.0);
        // off it
        input(&g, IN_BRAKE, 0.0);
        g.exit_vehicle(false);
        run(&mut g, 3.0);
        fail(g.possessed() < 0, "did not get off");
        g.vehicle_pos(slot);
        let (x, z) = (g.scratch(0), g.scratch(2));
        g.char_pos(g.player_char());
        let d = ((g.scratch(0) - x).powi(2) + (g.scratch(2) - z).powi(2)).sqrt();
        println!("  off it {d:.2} m away");
        fail(d > 0.6 && d < 1.6, "where they get off");
        // ---- the beach's: F by one for hire and by a ridden one; a ridden one struck
        g.vehicle_remove(slot as u32);
        g.set_drivers(&[4, 9]);
        let near = |g: &mut Game, id: f32, x: f32, z: f32, flags: f32| {
            let n = unsafe { std::slice::from_raw_parts_mut(g.traffic_near_ptr(), NEAR_LEN) };
            n[0] = 1.0;
            n[1] = 0.0;
            // (east, north, up, yaw, the same a step ago, speed, model, paint, flags)
            n[NV_OFF..NV_OFF + NV_REC].copy_from_slice(&[id, 77.0, x, -z, 0.0, 0.0, x, -z, 0.0, 0.0, 0.0, mi as f32, 1.2e6, flags, 0.0, 0.0]);
            g.traffic_arrive();
        };
        const RIDE: f32 = (1u32 << 22) as f32;
        g.char_pos(g.player_char());
        let (px, pz) = (g.scratch(0) as f32, g.scratch(2) as f32);
        for (id, take) in [(RIDE, false), (RIDE + (1u32 << 21) as f32, true)] {
            for _ in 0..10 { near(&mut g, id, px + 1.4, pz, 0.0); for _ in 0..6 { g.step(false); } }
            let got = g.nearest_vehicle(2.5);
            println!("  F by {}: {}", if take { "one for hire" } else { "one somebody is riding" }, if got >= 0 { "taken" } else { "nothing" });
            fail((got >= 0) == take, "what F takes");
            if got >= 0 {
                fail(g.enter_vehicle(got, false), "cannot get on it");
                g.traffic_cmd_clear();
                unsafe { *g.traffic_near_ptr() = 0.0 };
                g.traffic_arrive();
                let mut t = 0.0;
                while g.possessed() != got && t < 12.0 { run(&mut g, 0.25); t += 0.25; }
                println!("  on it in {t:.1} s (from the far side)");
                fail(g.possessed() == got, "not on the one for hire");
                g.exit_vehicle(false);
                run(&mut g, 2.0);
                g.vehicle_remove(got as u32);
            }
        }
        for (flags, who, want) in [(0.0f32, "man", 4.0f32), (8.0, "woman", 9.0)] {
            let car = g.vehicle_spawn(0, 0.0, 0.3, 60.0, 0.0);
            run(&mut g, 0.5);
            g.possess(car);
            g.vehicle_motion(car);
            let (mut thrown, mut id) = (None, -1i32);
            for k in 0..1500 {
                if k % 6 == 0 && id < 0 { near(&mut g, RIDE, 0.0, 35.0, flags); }
                input(&g, IN_THROTTLE, if g.vehicle_speed(car) * 3.6 < 35.0 && id < 0 { 1.0 } else { 0.0 });
                input(&g, IN_BRAKE, if id >= 0 { 1.0 } else { 0.0 });
                g.step(true);
                if std::env::var("TRACE").is_ok() && k % 120 == 0 { g.vehicle_pos(car); println!("    {k}: car {:.1} {:.1} {:.1}, {:.0} km/h, on {}, colliders {}", g.scratch(0), g.scratch(1), g.scratch(2), g.vehicle_speed(car) * 3.6, g.possessed(), g.traffic_counts() & 255); }
                for e in unsafe { std::slice::from_raw_parts(g.ev_ptr(), g.ev_len()) }.chunks_exact(EV_REC) { if e[0] == 2.0 && id < 0 { id = e[1] as i32; } }
                g.ev_clear();
                if id >= 0 && thrown.is_none() {
                    g.write();
                    let o = unsafe { std::slice::from_raw_parts(g.out_ptr(), g.out_len()) };
                    thrown = Some(o[CHR_OFF..CHR_OFF + CHR_REC * CHR_CAP].chunks_exact(CHR_REC).map(|c| c[4]).filter(|v| *v == want).count());
                }
            }
            println!("  a {who}'s driven into at 35 km/h: {}", if id < 0 { "still on it".into() } else { format!("thrown, person {id}, {} drawn as a {who}", thrown.unwrap_or(0)) });
            fail(thrown == Some(1), "its rider thrown as themselves");
            input(&g, IN_BRAKE, 0.0);
            g.traffic_cmd_clear();
            unsafe { *g.traffic_near_ptr() = 0.0 };
            g.traffic_arrive();
            for s in 0..VEH_CAP as u32 { g.vehicle_remove(s); }
            run(&mut g, 0.5);
        }
        }
    }
    println!("{}", if bad == 0 { "OK".into() } else { format!("{bad} WRONG") });
    std::process::exit((bad > 0) as i32);
}
