// A native test of the street's cars and people in the physics (traffic.rs), the street-life worker played by this
// file: it writes a near list twenty times a second as wasm/accra-sim game.rs does, and reads the commands back.
//   - a car of the street's standing across the road, driven into at 40 km/h: it is taken (a vehicle of its own, dented,
//     sliding off with its share of the blow), the player's car slows as for a car of its mass, not a wall;
//   - the same car nudged at walking pace: not taken, the player's car stops against it;
//   - someone of the street's in the road, driven into at 30 km/h: knocked down as the game's people are, up again, and
//     handed back to the street where they stand;
//   - the player on foot walks into a standing street car (it stops them) and is run into by a moving one (knocked down);
//   - a car with nobody at the wheel stays where it stopped (it used to reverse with its brake held);
//   - the obstacles the street is told of: the player's car first.
// `cargo run --release --example handover`
use accra_phys::layout::*;
use accra_phys::traffic::*;
use accra_phys::Game;

fn set(g: &mut Game, i: usize, v: f32) { unsafe { *(g.input_ptr() as *mut f32).add(i) = v; } }
fn out(g: &Game, i: usize) -> f32 { unsafe { *g.out_ptr().add(i) } }

/// the street worker's side: one car and one person it says are near, moved as it would move them
struct Street { car: Option<[f32; 5]>, person: Option<[f32; 4]>, car_prev: [f32; 3], person_prev: [f32; 2] }

impl Street {
    /// car: east, north, yaw (three's), speed along its heading; person: east, north, yaw
    fn write(&mut self, g: &mut Game) {
        let near = unsafe { std::slice::from_raw_parts_mut(g.traffic_near_ptr(), NEAR_LEN) };
        near[0] = 0.0;
        near[1] = 0.0;
        if let Some(c) = self.car {
            let o = NV_OFF;
            near[o..o + NV_REC].copy_from_slice(&[7.0, 1234.0, c[0], c[1], 0.0, c[2], self.car_prev[0], self.car_prev[1], 0.0, self.car_prev[2], c[3], 0.0, 1.2e6, 0.0, 0.0, 0.0]);
            near[0] = 1.0;
        }
        if let Some(p) = self.person {
            let o = NP_OFF;
            let look = [7.0, 1.0, 1.1e6, 2.2e6, 3.3e6, 4.4e6, 5.5e6, 0.0, 6.6e6, 0.1];
            near[o..o + 12].copy_from_slice(&[11.0, 4321.0, p[0], p[1], 0.0, p[2], self.person_prev[0], self.person_prev[1], 0.0, p[2], 1.3, 0.0]);
            near[o + 12] = look[1];
            near[o + 13] = look[0];
            near[o + 14..o + 22].copy_from_slice(&look[2..10]);
            near[o + 22] = 0.0;
            near[1] = 1.0;
        }
        g.traffic_arrive();
    }
}

fn cmds(g: &mut Game) -> Vec<[f32; CMD_REC]> {
    let c = unsafe { std::slice::from_raw_parts(g.traffic_cmd_ptr(), g.traffic_cmd_len()) };
    let v = c.chunks_exact(CMD_REC).map(|r| r.try_into().unwrap()).collect();
    g.traffic_cmd_clear();
    v
}

fn world() -> Game {
    let mut g = Game::new();
    g.set_models(&[0.0, 4.518, 1.996, 1.449, 1.36, -1.24, 0.31, 0.745, 0.17, 0.55, -0.37, 1.0, 0.93, -1.45, 0.36, -0.8, 0.93, 1.379, 0.76]);
    g.chunk_begin(1, 0.0, 0.0, true);
    let n = 65usize;
    g.chunk_heightfield(n as u32, n as u32, 7.8125, -250.0, 250.0, &vec![0.0; n * n]);
    g.chunk_end();
    // the car's model as points over a box its size (front at +x), for its dents
    let (mut pos, mut nrm) = (Vec::new(), Vec::new());
    for i in 0..=20 { for j in 0..=8 { for k in 0..=10 {
        let (x, y, z) = (-2.26 + 4.52 * i as f32 / 20.0, 0.3 + 1.1 * j as f32 / 8.0, -1.0 + 2.0 * k as f32 / 10.0);
        if i == 0 || i == 20 || j == 8 || k == 0 || k == 10 { pos.extend_from_slice(&[x, y, z]); nrm.extend_from_slice(&[0.0, 1.0, 0.0]); }
    }}}
    let nv = pos.len() / 3;
    g.set_mesh(0, &pos, &nrm, &[], &vec![0u8; nv]);
    // the people's clips (public/data/v1/npc), as the person test reads them
    let root = concat!(env!("CARGO_MANIFEST_DIR"), "/../../public/data/v1/npc/");
    let meta: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(format!("{root}people.json")).unwrap()).unwrap();
    let bin = std::fs::read(format!("{root}people.bin")).unwrap();
    let frames = meta["frames"].as_u64().unwrap() as usize;
    let skeletons = meta["skeletons"].as_u64().unwrap() as usize;
    let nb = meta["nb"].as_u64().unwrap() as usize;
    let w = nb * 3 + nb * (skeletons - 1);
    let off = meta["anim"].as_u64().unwrap() as usize;
    let halves: Vec<u16> = bin[off..off + frames * w * 8].chunks_exact(2).map(|c| u16::from_le_bytes([c[0], c[1]])).collect();
    let heads: Vec<f32> = meta["bones"].as_array().unwrap().iter().flat_map(|b| b["head"].as_array().unwrap().iter().map(|x| x.as_f64().unwrap() as f32).collect::<Vec<_>>()).collect();
    let clips_json = meta["clips"].as_array().unwrap();
    let clips: Vec<f32> = clips_json.iter().flat_map(|c| [c["row"].as_f64().unwrap() as f32, c["len"].as_f64().unwrap() as f32, c["stride"].as_f64().unwrap() as f32]).collect();
    let name = |n: &str| clips_json.iter().position(|c| c["name"] == n).unwrap() as u32;
    g.set_anim(&halves, frames as u32, skeletons as u32, &heads, &clips);
    g.set_gaits(name("idle"), name("walk"), name("jog"), name("run"), name("runFast"));
    g.set_skeletons(&[0; 16]);
    g
}

/// drives the player's car east along north = 0 up to `kmh`, the street worker writing every sixth step; returns what
/// happened: taken (the step), the player's speed before and just after, the taken car's speed just after
fn crash(kmh: f32, car_at: f32) {
    let mut g = world();
    let me = g.vehicle_spawn(0, 0.0, 0.0, 0.0, std::f32::consts::FRAC_PI_2);
    g.possess(me);
    // (a car of the street's standing across the road, facing north: three's yaw pi)
    let mut st = Street { car: Some([car_at, 0.0, std::f32::consts::PI, 0.0, 0.0]), person: None, car_prev: [car_at, 0.0, std::f32::consts::PI], person_prev: [0.0; 2] };
    let (mut taken, mut v_before, mut v_after, mut other_after, mut dents) = (-1i64, 0.0f32, 0.0f32, 0.0f32, 0);
    let mut stopped_at = None;
    for k in 0..(12.0 * 120.0) as usize {
        if k % 6 == 0 { st.write(&mut g); }
        let sp = g.vehicle_speed(me) * 3.6;
        set(&mut g, IN_THROTTLE, if sp < kmh && taken < 0 && k < 1200 { 1.0 } else { 0.0 });
        set(&mut g, IN_BRAKE, if taken >= 0 && k as i64 > taken + 60 { 1.0 } else { 0.0 });
        let before = g.vehicle_speed(me);
        g.step(k % 2 == 0);
        let ev = unsafe { std::slice::from_raw_parts(g.ev_ptr(), g.ev_len()) };
        for e in ev.chunks_exact(EV_REC) { if e[0] == 7.0 { dents += 1; } }
        g.ev_clear();
        for c in cmds(&mut g) {
            if c[0] == CMD_TAKE_CAR {
                taken = k as i64;
                v_before = before;
                g.vehicle_velocity(me);
                v_after = (g.scratch(0).powi(2) + g.scratch(2).powi(2)).sqrt() as f32;
                st.car = None;                       // (the street leaves it out from now on)
            }
        }
        if taken >= 0 && k as i64 == taken + 1 {
            // the other is the next vehicle slot
            for s in 0..VEH_CAP as i32 {
                if s != me && g.vehicle_valid(s) && g.vehicle_velocity(s) {
                    other_after = (g.scratch(0).powi(2) + g.scratch(2).powi(2)).sqrt() as f32;
                }
            }
        }
        if taken >= 0 && stopped_at.is_none() {
            for s in 0..VEH_CAP as i32 {
                if s != me && g.vehicle_valid(s) && k as i64 > taken + 30 && g.vehicle_velocity(s) && g.scratch(0).abs() + g.scratch(2).abs() < 0.1 {
                    g.vehicle_pos(s);
                    stopped_at = Some(((k as i64 - taken) as f32 / 120.0, g.scratch(0), -g.scratch(2)));
                }
            }
        }
        if std::env::var("TRACE").is_ok() && taken >= 0 && (k as i64 - taken) % 60 == 0 {
            for s in 0..VEH_CAP as i32 {
                if s != me && g.vehicle_valid(s) && g.vehicle_velocity(s) {
                    let (vx, vz) = (g.scratch(0), g.scratch(2));
                    g.vehicle_pos(s);
                    println!("    t+{:.1} s: taken car at ({:.1}, {:.1}, {:.2}) velocity ({vx:.2}, {vz:.2}) forward speed {:.2} upset {}", (k as i64 - taken) as f32 / 120.0, g.scratch(0), -g.scratch(2), g.scratch(1), g.vehicle_speed(s), g.vehicle_upset(s));
                }
            }
        }
    }
    let counts = g.traffic_counts();
    if taken >= 0 {
        println!("{kmh:.0} km/h into a street car: taken; the player's car {:.1} -> {:.1} km/h (a wall would stop it), the street car off at {:.1} km/h; \
                  dent events {dents}; taken cars held {}; it came to rest {}",
            v_before * 3.6, v_after * 3.6, other_after * 3.6, counts >> 16,
            stopped_at.map(|s| format!("after {:.1} s at ({:.1}, {:.1})", s.0, s.1, s.2)).unwrap_or("not yet".into()));
    } else {
        g.vehicle_pos(me);
        println!("{kmh:.0} km/h into a street car: not taken; the player's car stopped at x {:.2} (the street car's side at {:.2}), dent events {dents}, colliders in use {}",
            g.scratch(0), car_at - 1.0, counts & 255);
    }
}

/// an okada of the street's (a rider on it) riding north across the road at 20 km/h, driven into by the player's car at
/// `kmh`: whether its rider came off (a person of the game's, down) and where they went, whether the bike went over
fn okada(kmh: f32) {
    let mut g = world();
    let mut m = vec![0.0, 4.518, 1.996, 1.449, 1.36, -1.24, 0.31, 0.745, 0.17, 0.55, -0.37, 1.0, 0.93, -1.45, 0.36, -0.8, 0.93, 1.379, 0.76];
    m.extend_from_slice(&[7.0, 1.998, 0.786, 1.738, 0.7, -0.57, 0.3, 0.0275, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0]);
    g.set_models(&m);
    g.set_riders(&[0, 2]);
    let me = g.vehicle_spawn(0, 0.0, 0.0, 0.0, std::f32::consts::FRAC_PI_2);
    g.possess(me);
    // (riding north: three's yaw pi; the street moves it 20 km/h up the road, timed to cross the car's path as it comes)
    let (x, v) = (40.0f32, 20.0 / 3.6);
    let mut north = -6.0f32;
    let mut st = Street { car: None, person: None, car_prev: [x, north, std::f32::consts::PI], person_prev: [0.0; 2] };
    let (mut taken, mut rider, mut thrown, mut bike) = (None, -1, None::<(f32, f32, f32)>, None::<(bool, f32)>);
    for k in 0..(12.0 * 120.0) as usize {
        if k % 6 == 0 && taken.is_none() {
            // (it sets off once the car is 25 m short of its line, so they meet)
            g.vehicle_pos(me);
            if g.scratch(0) as f32 > x - 2.3 - (kmh / 3.6) * (6.0 / v) || north > -6.0 { north += v * 0.05; }
            let prev = st.car.map(|c| [c[0], c[1], c[2]]).unwrap_or([x, north, std::f32::consts::PI]);
            st.car_prev = prev;
            st.car = Some([x, north, std::f32::consts::PI, v, 0.0]);
            // (the street's model index: the okada's)
            st.write(&mut g);
            let near = unsafe { std::slice::from_raw_parts_mut(g.traffic_near_ptr(), NEAR_LEN) };
            near[NV_OFF + 11] = 1.0;
            g.traffic_arrive();
        }
        let sp = g.vehicle_speed(me) * 3.6;
        set(&mut g, IN_THROTTLE, if sp < kmh && taken.is_none() { 1.0 } else { 0.0 });
        set(&mut g, IN_BRAKE, if taken.is_some() && sp > 1.0 { 1.0 } else { 0.0 });
        if std::env::var("OTRACE").is_ok() && k % 30 == 0 { g.vehicle_pos(me); println!("    {:.2}s car x {:.1} {:.0} km/h, bike north {:.1}", k as f32 / 120.0, g.scratch(0), sp, north); }
        g.step(k % 2 == 0);
        let ev = unsafe { std::slice::from_raw_parts(g.ev_ptr(), g.ev_len()) };
        for e in ev.chunks_exact(EV_REC) { if e[0] == 2.0 && rider < 0 { rider = e[1] as i32; } }
        g.ev_clear();
        for c in cmds(&mut g) { if c[0] == CMD_TAKE_CAR { taken = Some(k as f32 / 120.0); st.car = None; } }
        if let Some(t) = taken {
            if (k as f32 / 120.0 - t - 3.0).abs() < 0.005 {
                if rider >= 0 && g.char_pos(rider) { thrown = Some((g.scratch(0) as f32, -g.scratch(2) as f32, g.scratch(1) as f32)); }
                for s in 0..VEH_CAP as i32 {
                    if s != me && g.vehicle_valid(s) && g.vehicle_is_bike(s) { bike = Some((g.vehicle_upset(s), g.vehicle_speed(s))); }
                }
            }
        }
    }
    println!("an okada crossing at 20 km/h, driven into at {kmh:.0} km/h: taken at {taken:?} s; its rider {} (3 s on: at east {:.1}, north {:.1}, hips' feet {:.2} m up); the bike over {:?} (going {:.1} m/s)",
        if rider >= 0 { format!("thrown off, person {rider}") } else { "still on".into() }, thrown.map(|t| t.0).unwrap_or(f32::NAN), thrown.map(|t| t.1).unwrap_or(f32::NAN),
        thrown.map(|t| t.2).unwrap_or(f32::NAN), bike.map(|b| b.0), bike.map(|b| b.1).unwrap_or(f32::NAN));
}

fn main() {
    crash(40.0, 45.0);
    crash(5.0, 12.0);
    okada(40.0);
    okada(20.0);

    // ---- someone of the street's in the road, driven into at 30 km/h
    {
        let mut g = world();
        let me = g.vehicle_spawn(0, 0.0, 0.0, 0.0, std::f32::consts::FRAC_PI_2);
        g.possess(me);
        let mut st = Street { car: None, person: Some([40.0, 0.0, 0.0, 0.0]), car_prev: [0.0; 3], person_prev: [40.0, 0.0] };
        let (mut took, mut down, mut up, mut gave) = (None, None, None, None);
        let mut person = -1;
        for k in 0..(20.0 * 120.0) as usize {
            if k % 6 == 0 { st.write(&mut g); }
            let sp = g.vehicle_speed(me) * 3.6;
            set(&mut g, IN_THROTTLE, if sp < 30.0 && took.is_none() { 1.0 } else { 0.0 });
            set(&mut g, IN_BRAKE, if took.is_some() { 1.0 } else { 0.0 });
            g.step(k % 2 == 0);
            let t = k as f32 / 120.0;
            let ev = unsafe { std::slice::from_raw_parts(g.ev_ptr(), g.ev_len()) };
            for e in ev.chunks_exact(EV_REC) {
                if e[0] == 2.0 && down.is_none() { down = Some(t); person = e[1] as i32; }
                if e[0] == 3.0 && up.is_none() { up = Some(t); }
            }
            g.ev_clear();
            for c in cmds(&mut g) {
                if c[0] == CMD_TAKE_PERSON { took = Some(t); st.person = None; }
                if c[0] == CMD_GIVE_PERSON { gave = Some((t, c[3], c[4], c[6])); }
            }
        }
        // what the snapshot says of them (its slot and look) while the game has them
        println!("30 km/h into someone of the street's: taken at {:.2} s, down event {:?} (person {person}), up {:?}, handed back {}; \
                  their look in the record kept: {}; people left in the game {}",
            took.unwrap_or(-1.0), down, up,
            gave.map(|g| format!("at {:.1} s where they stood ({:.1}, {:.1}), facing {:.2}", g.0, g.1, g.2, g.3)).unwrap_or("never".into()),
            out(&g, CHR_OFF + 9) == 0.0, g.char_valid(person));
    }
    // and its record while held: look carried in the snapshot
    {
        let mut g = world();
        let me = g.vehicle_spawn(0, 0.0, 0.0, 0.0, std::f32::consts::FRAC_PI_2);
        g.possess(me);
        let mut st = Street { car: None, person: Some([25.0, 0.0, 0.0, 0.0]), car_prev: [0.0; 3], person_prev: [25.0, 0.0] };
        let mut rec = None;
        for k in 0..(6.0 * 120.0) as usize {
            if k % 6 == 0 { st.write(&mut g); }
            let th = if g.vehicle_speed(me) * 3.6 < 30.0 { 1.0 } else { 0.0 };
            set(&mut g, IN_THROTTLE, th);
            g.step(k % 2 == 0);
            g.ev_clear();
            if cmds(&mut g).iter().any(|c| c[0] == CMD_TAKE_PERSON) { st.person = None; }
            g.write();
            if out(&g, S_NCHR) > 0.0 && rec.is_none() {
                rec = Some((out(&g, CHR_OFF + 8), out(&g, CHR_OFF + 9), out(&g, CHR_OFF + 10), out(&g, CHR_OFF + 11), out(&g, CHR_OFF + 12)));
            }
        }
        println!("  the taken person's record: slot, street, look, height, top colour = {:?}", rec);
    }

    // ---- the player on foot: a standing street car in the way, then a moving one
    {
        let mut g = world();
        g.player_spawn(0.0, 0.0, 0.0, std::f32::consts::FRAC_PI_2);
        let mut st = Street { car: Some([6.0, 0.0, std::f32::consts::PI, 0.0, 0.0]), person: None, car_prev: [6.0, 0.0, std::f32::consts::PI], person_prev: [0.0; 2] };
        let mut x = 0.0f32;
        for k in 0..(5.0 * 120.0) as usize {
            if k % 6 == 0 { st.write(&mut g); }
            set(&mut g, IN_MOVE_Y, 1.0);
            g.step(k % 2 == 0);
            g.ev_clear();
            if g.char_pos(g.player_char()) { x = g.scratch(0) as f32; }
        }
        set(&mut g, IN_MOVE_Y, 0.0);
        print!("on foot, walking east into a street car standing across the way (its near side at x 5.0): stopped at x {x:.2}");
        // a street car coming at them from the north at 6 m/s
        let mut y = 25.0f32;
        let mut knocked = None;
        for k in 0..(6.0 * 120.0) as usize {
            if k % 6 == 0 {
                let prev = [x, y, std::f32::consts::PI];
                y -= 6.0 * 0.05;
                st.car_prev = prev;
                st.car = Some([x, y, std::f32::consts::PI, 6.0, 0.0]);
                st.write(&mut g);
            }
            g.step(k % 2 == 0);
            let ev = unsafe { std::slice::from_raw_parts(g.ev_ptr(), g.ev_len()) };
            for e in ev.chunks_exact(EV_REC) { if e[0] == 2.0 && knocked.is_none() { knocked = Some((k as f32 / 120.0, e[2])); } }
            g.ev_clear();
        }
        println!("; a street car driven into them at 6 m/s: knocked down {:?} (time, the vehicle: -1 a street car's)", knocked);
    }

    // ---- the player on foot and someone of the street's standing in the way: walked into (stopped), sprinted into
    {
        for (label, sprint) in [("walking", false), ("sprinting", true)] {
            let mut g = world();
            g.player_spawn(0.0, 0.0, 0.0, std::f32::consts::FRAC_PI_2);
            let mut st = Street { car: None, person: Some([6.0, 0.0, 0.0, 0.0]), car_prev: [0.0; 3], person_prev: [6.0, 0.0] };
            let (mut x, mut took, mut down) = (0.0f32, None, None);
            for k in 0..(5.0 * 120.0) as usize {
                if k % 6 == 0 { st.write(&mut g); }
                set(&mut g, IN_MOVE_Y, 1.0);
                set(&mut g, IN_HELD, if sprint { B_SPRINT as f32 } else { 0.0 });
                g.step(k % 2 == 0);
                let ev = unsafe { std::slice::from_raw_parts(g.ev_ptr(), g.ev_len()) };
                for e in ev.chunks_exact(EV_REC) { if e[0] == 2.0 && down.is_none() { down = Some((k as f32 / 120.0, e[2])); } }
                g.ev_clear();
                for c in cmds(&mut g) { if c[0] == CMD_TAKE_PERSON { took = Some(k as f32 / 120.0); st.person = None; } }
                if g.char_pos(g.player_char()) && took.is_none() { x = g.scratch(0) as f32; }
            }
            println!("on foot, {label} east into someone of the street's standing at x 6.0: the player stopped at x {x:.2}; taken {:?}, down {:?} (by -1: the player)", took, down);
        }
    }

    // ---- the player's car leaning on a standing street car at walking pace (too gentle to take it as a crash): taken
    // after a moment and pushed along; and on foot, F beside a standing street car: in it
    {
        let mut g = world();
        let me = g.vehicle_spawn(0, 0.0, 0.0, 0.0, std::f32::consts::FRAC_PI_2);
        g.possess(me);
        let mut st = Street { car: Some([8.0, 0.0, std::f32::consts::FRAC_PI_2 + std::f32::consts::PI, 0.0, 0.0]), person: None, car_prev: [8.0, 0.0, std::f32::consts::FRAC_PI_2 + std::f32::consts::PI], person_prev: [0.0; 2] };
        let mut took = None;
        for k in 0..(8.0 * 120.0) as usize {
            if k % 6 == 0 { st.write(&mut g); }
            let th = if g.vehicle_speed(me) * 3.6 < 5.0 { 0.6 } else { 0.0 };
            set(&mut g, IN_THROTTLE, th);
            g.step(k % 2 == 0);
            g.ev_clear();
            for c in cmds(&mut g) { if c[0] == CMD_TAKE_CAR && took.is_none() { took = Some(k as f32 / 120.0); st.car = None; } }
        }
        let other = (0..VEH_CAP as i32).find(|&s| s != me && g.vehicle_valid(s));
        let moved = other.map(|s| { g.vehicle_pos(s); g.scratch(0) - 8.0 }).unwrap_or(0.0);
        println!("the player's car leaning on a standing street car at 5 km/h: taken {:?} s in; pushed {moved:.1} m along since", took);
    }
    {
        let mut g = world();
        g.player_spawn(0.0, 0.0, 0.0, std::f32::consts::FRAC_PI_2);
        let mut st = Street { car: Some([3.0, 2.0, std::f32::consts::PI, 0.0, 0.0]), person: None, car_prev: [3.0, 2.0, std::f32::consts::PI], person_prev: [0.0; 2] };
        for k in 0..240 {
            if k % 6 == 0 { st.write(&mut g); }
            g.step(k % 2 == 0);
            g.ev_clear();
        }
        let slot = g.nearest_vehicle(2.5);
        let entered = g.enter_vehicle(slot, true);
        let took = cmds(&mut g).iter().any(|c| c[0] == CMD_TAKE_CAR);
        println!("on foot, F beside a standing street car: the nearest vehicle {slot} (the street told: {took}), in it {entered}, driving it {}", g.possessed() == slot);
    }

    // ---- nobody at the wheel: a car left on the flat stays where it stopped (and, for comparison, the drive it had
    // before: the brake and the handbrake held, which is S held: it reversed)
    {
        let mut g = world();
        let v = g.vehicle_spawn(0, 0.0, 0.0, 0.0, 0.0);
        g.possess(v);
        for k in 0..240 { g.step(k % 2 == 0); }
        g.vehicle_pos(v);
        let (x0, z0) = (g.scratch(0), g.scratch(2));
        set(&mut g, IN_BRAKE, 1.0);
        set(&mut g, IN_HANDBRAKE, 1.0);
        for k in 0..(5.0 * 120.0) as usize { g.step(k % 2 == 0); }
        g.vehicle_pos(v);
        print!("the old drive of a car nobody drove (brake and handbrake held), 5 s: moved {:.2} m; ", ((g.scratch(0) - x0).powi(2) + (g.scratch(2) - z0).powi(2)).sqrt());
    }
    {
        let mut g = world();
        let v = g.vehicle_spawn(0, 0.0, 0.0, 0.0, 0.0);
        for k in 0..240 { g.step(k % 2 == 0); }
        g.vehicle_pos(v);
        let (x0, z0) = (g.scratch(0), g.scratch(2));
        for k in 0..(5.0 * 120.0) as usize { g.step(k % 2 == 0); }
        g.vehicle_pos(v);
        println!("a car nobody drives, 5 s on the flat: moved {:.3} m", ((g.scratch(0) - x0).powi(2) + (g.scratch(2) - z0).powi(2)).sqrt());
    }

    // ---- the obstacles: the player's car first
    {
        let mut g = world();
        let me = g.vehicle_spawn(0, 10.0, 0.0, -20.0, std::f32::consts::FRAC_PI_2);
        g.possess(me);
        for k in 0..60 { g.step(k % 2 == 0); }
        let n = g.traffic_obstacles();
        let o = unsafe { std::slice::from_raw_parts(g.traffic_obs_ptr(), OB_LEN) };
        println!("obstacles {n}: the first at east {:.2} north {:.2}, facing ({:.2}, {:.2}), half {:.2} x {:.2}, kind {}", o[4], o[5], o[7], o[8], o[9], o[10], o[13]);
    }
}
