// A native test of how the player's sedan drives, brakes and takes a hit (Kobina, 5 Nov 2026: tyre marks on plain
// asphalt, "decelerate to 0 m/s in 3 secs ... make this settable", "when I hit another car ... the car just starts
// spinning or summersaulting violently, even pressing the brakes while driving causes the car to start spinning or
// veering off"). On flat ground two kilometres across:
//   - the pull away and a cruise, and a steady turn: how often a tyre slides hard enough to mark (skid over 0.18);
//   - S held from 30 to 120 km/h, straight and with the wheel turned, and the handbrake: how long to a stop, how far
//     it turned and drifted sideways on the way, its hardest skid;
//   - into a parked car of the game's head on, at its corner and into its side at 50 km/h, and into a street car (taken
//     by the blow) at 40 and 60: its fastest roll, pitch and yaw after the blow, how high it rose, how far it was tipped,
//     how far its heading went round in the two seconds after.
// `cargo run --release --example handling [-- set:key=value ...]`
use accra_phys::layout::*;
use accra_phys::traffic::*;
use accra_phys::tune::{set_tune, DEFS};
use accra_phys::Game;
use std::f32::consts::FRAC_PI_2;

fn set(g: &mut Game, i: usize, v: f32) { unsafe { *(g.input_ptr() as *mut f32).add(i) = v; } }
fn out(g: &Game, i: usize) -> f32 { unsafe { *g.out_ptr().add(i) } }

const SEDAN: [f32; 19] = [0.0, 4.518, 1.996, 1.449, 1.36, -1.24, 0.31, 0.745, 0.17, 0.55, -0.37, 1.0, 0.93, -1.45, 0.36, -0.8, 0.93, 1.379, 0.76];

fn world() -> Game {
    let mut g = Game::new();
    g.set_models(&SEDAN);
    // (one ground of 2 km: the surface grid knows only its middle 500 m, which does not matter to the skids)
    g.chunk_begin(1, 0.0, 0.0, true);
    let n = 129usize;
    g.chunk_heightfield(n as u32, n as u32, 15.625, -1000.0, 1000.0, &vec![0.0; n * n]);
    g.chunk_end();
    let (mut pos, mut nrm) = (Vec::new(), Vec::new());
    for i in 0..=20 { for j in 0..=8 { for k in 0..=10 {
        let (x, y, z) = (-2.26 + 4.52 * i as f32 / 20.0, 0.3 + 1.1 * j as f32 / 8.0, -1.0 + 2.0 * k as f32 / 10.0);
        if i == 0 || i == 20 || j == 8 || k == 0 || k == 10 { pos.extend_from_slice(&[x, y, z]); nrm.extend_from_slice(&[0.0, 1.0, 0.0]); }
    }}}
    let nv = pos.len() / 3;
    g.set_mesh(0, &pos, &nrm, &[], &vec![0u8; nv]);
    g
}

/// the hardest skid of the player's car's tyres in the last snapshot
fn skid(g: &mut Game) -> f32 {
    g.write();
    let r = VEH_OFF;
    (0..4).map(|w| out(g, r + 25 + w)).fold(0.0, f32::max)
}

fn press(g: &mut Game, thr: f32, brk: f32, steer: f32, hand: f32) {
    set(g, IN_THROTTLE, thr);
    set(g, IN_BRAKE, brk);
    set(g, IN_STEER, steer);
    set(g, IN_HANDBRAKE, hand);
}

/// up to `kmh` along +x from x0, then held there for `hold` s; the share of steps with a tyre marking on the way
fn speed_up(g: &mut Game, me: i32, kmh: f32, hold: f32) -> (f32, f32) {
    let (mut marks, mut steps, mut worst) = (0, 0, 0.0f32);
    let mut held = 0.0;
    for k in 0..(40.0 * 120.0) as usize {
        let sp = g.vehicle_speed(me) * 3.6;
        press(g, if sp < kmh { 1.0 } else { (kmh - sp + 1.0).clamp(0.0, 0.4) }, 0.0, 0.0, 0.0);
        g.step(k % 2 == 0);
        g.ev_clear();
        let s = skid(g);
        worst = worst.max(s);
        steps += 1;
        if s > 0.18 { marks += 1; }
        if sp >= kmh - 1.0 { held += 1.0 / 120.0; }
        if held >= hold { break; }
    }
    (marks as f32 / steps as f32, worst)
}

struct Stop { t: f32, turned: f32, side: f32, skid: f32, yaw_rate: f32, stopped: bool }

/// S (or the handbrake) held from `kmh` with the wheel at `steer`: to a stop
fn brake_from(kmh: f32, steer: f32, hand: bool) -> Stop {
    let mut g = world();
    let me = g.vehicle_spawn(0, -900.0, 0.0, 0.0, FRAC_PI_2);
    g.possess(me);
    speed_up(&mut g, me, kmh, 0.5);
    g.vehicle_motion(me);
    let h0 = g.scratch(4) as f32;
    g.vehicle_pos(me);
    let (x0, z0) = (g.scratch(0) as f32, g.scratch(2) as f32);
    let (f, r) = ((h0.cos(), -h0.sin()), (h0.sin(), h0.cos()));
    let mut s = Stop { t: 0.0, turned: 0.0, side: 0.0, skid: 0.0, yaw_rate: 0.0, stopped: false };
    for k in 0..(12.0 * 120.0) as usize {
        press(&mut g, 0.0, if hand { 0.0 } else { 1.0 }, steer, if hand { 1.0 } else { 0.0 });
        g.step(k % 2 == 0);
        g.ev_clear();
        let sk = skid(&mut g);
        s.skid = s.skid.max(sk);
        if std::env::var("BRKV").is_ok() && kmh == 80.0 && steer == 0.0 && !hand && k % 30 == 29 {
            g.write();
            println!("    t {:.3}: speed {:.2} m/s, gear {}, rpm {:.0}", (k + 1) as f32 / 120.0, g.vehicle_speed(me), out(&g, VEH_OFF + 18), out(&g, VEH_OFF + 17));
        }
        if std::env::var("BRK").is_ok() && sk > 0.05 {
            println!("    t {:.3}: speed {:.1} km/h, skids {:.2} {:.2} {:.2} {:.2}", (k + 1) as f32 / 120.0, g.vehicle_speed(me) * 3.6,
                out(&g, VEH_OFF + 25), out(&g, VEH_OFF + 26), out(&g, VEH_OFF + 27), out(&g, VEH_OFF + 28));
        }
        g.vehicle_motion(me);
        s.yaw_rate = s.yaw_rate.max(g.scratch(1).abs() as f32);
        let mut d = g.scratch(4) as f32 - h0;
        while d > std::f32::consts::PI { d -= std::f32::consts::TAU; }
        while d < -std::f32::consts::PI { d += std::f32::consts::TAU; }
        s.turned = d.to_degrees();
        g.vehicle_pos(me);
        let (dx, dz) = (g.scratch(0) as f32 - x0, g.scratch(2) as f32 - z0);
        let _ = f;
        s.side = dx * r.0 + dz * r.1;
        s.t = (k + 1) as f32 / 120.0;
        g.vehicle_velocity(me);
        if (g.scratch(0).powi(2) + g.scratch(2).powi(2)).sqrt() < 0.3 {
            s.stopped = true;
            break;
        }
    }
    s
}

/// a steady turn at `kmh` with the wheel at `steer` for four seconds: the share of steps marking
fn turn_at(kmh: f32, steer: f32) -> (f32, f32) {
    let mut g = world();
    let me = g.vehicle_spawn(0, -900.0, 0.0, 0.0, FRAC_PI_2);
    g.possess(me);
    speed_up(&mut g, me, kmh, 0.5);
    let (mut marks, mut worst) = (0, 0.0f32);
    let n = 4 * 120;
    for k in 0..n {
        let sp = g.vehicle_speed(me) * 3.6;
        press(&mut g, if sp < kmh { 0.6 } else { 0.1 }, 0.0, steer, 0.0);
        g.step(k % 2 == 0);
        g.ev_clear();
        let s = skid(&mut g);
        worst = worst.max(s);
        if s > 0.18 { marks += 1; }
        if std::env::var("TURN").is_ok() && k % 60 == 59 {
            g.vehicle_motion(me);
            let yaw = g.scratch(1);
            g.write();
            println!("    t {:.1}: speed {:.1} km/h, yaw {:.2} rad/s, skids {:.2} {:.2} {:.2} {:.2}", (k + 1) as f32 / 120.0, g.vehicle_speed(me) * 3.6, yaw,
                out(&g, VEH_OFF + 25), out(&g, VEH_OFF + 26), out(&g, VEH_OFF + 27), out(&g, VEH_OFF + 28));
        }
    }
    (marks as f32 / n as f32, worst)
}

struct Hit { roll: f32, pitch: f32, yaw: f32, rise: f32, tip: f32, turned: f32, upset: bool, after: f32 }

fn watch(g: &mut Game, me: i32, k_hit: usize, k: usize, y0: f32, h_hit: &mut Option<f32>, h: &mut Hit) {
    if k < k_hit { return; }
    g.vehicle_motion(me);
    let (r, y, p, tip, hd) = (g.scratch(0) as f32, g.scratch(1) as f32, g.scratch(2) as f32, g.scratch(3) as f32, g.scratch(4) as f32);
    h.roll = h.roll.max(r.abs());
    h.yaw = h.yaw.max(y.abs());
    h.pitch = h.pitch.max(p.abs());
    h.tip = h.tip.max(tip.to_degrees());
    let h0 = *h_hit.get_or_insert(hd);
    let mut d = hd - h0;
    while d > std::f32::consts::PI { d -= std::f32::consts::TAU; }
    while d < -std::f32::consts::PI { d += std::f32::consts::TAU; }
    if k <= k_hit + 240 { h.turned = h.turned.max(d.abs().to_degrees()); }
    g.vehicle_pos(me);
    h.rise = h.rise.max(g.scratch(1) as f32 - y0);
    h.upset |= g.vehicle_upset(me);
}

/// the player's car at `kmh` into a parked car of the game's standing at (30, `side`) facing `heading` (clockwise from
/// north), the brakes on half a second after the blow
fn into_parked(kmh: f32, side: f32, heading: f32) -> Hit {
    let mut g = world();
    let me = g.vehicle_spawn(0, -60.0, 0.0, 0.0, FRAC_PI_2);
    g.possess(me);
    let other = g.vehicle_spawn(0, 30.0, 0.0, -side as f64, heading);
    let mut h = Hit { roll: 0.0, pitch: 0.0, yaw: 0.0, rise: 0.0, tip: 0.0, turned: 0.0, upset: false, after: 0.0 };
    let mut k_hit = usize::MAX;
    let mut h_hit = None;
    for k in 0..(10.0 * 120.0) as usize {
        let sp = g.vehicle_speed(me) * 3.6;
        press(&mut g, if k_hit == usize::MAX && sp < kmh { 1.0 } else { 0.0 }, if k > k_hit.saturating_add(60) { 1.0 } else { 0.0 }, 0.0, 0.0);
        g.step(k % 2 == 0);
        let ev = unsafe { std::slice::from_raw_parts(g.ev_ptr(), g.ev_len()) };
        for e in ev.chunks_exact(EV_REC) {
            if e[0] == 1.0 && e[1] as i32 == me && e[7] > 2.0 && k_hit == usize::MAX { k_hit = k; }
        }
        g.ev_clear();
        watch(&mut g, me, k_hit, k, 0.0, &mut h_hit, &mut h);
        if k == k_hit.saturating_add(1) {
            g.vehicle_velocity(other);
            h.after = ((g.scratch(0).powi(2) + g.scratch(2).powi(2)).sqrt() * 3.6) as f32;
        }
    }
    h
}

/// the street worker's side: one car standing across the road
fn street_write(g: &mut Game, car: Option<[f32; 3]>) {
    let near = unsafe { std::slice::from_raw_parts_mut(g.traffic_near_ptr(), NEAR_LEN) };
    near[0] = 0.0;
    near[1] = 0.0;
    if let Some(c) = car {
        let o = NV_OFF;
        near[o..o + NV_REC].copy_from_slice(&[7.0, 1234.0, c[0], c[1], 0.0, c[2], c[0], c[1], 0.0, c[2], 0.0, 0.0, 1.2e6, 0.0, 0.0, 0.0]);
        near[0] = 1.0;
    }
    g.traffic_arrive();
}

/// the player's car at `kmh` into a street car standing across the road at (30, `side`)
fn into_street(kmh: f32, side: f32) -> Hit {
    let mut g = world();
    let me = g.vehicle_spawn(0, -60.0, 0.0, 0.0, FRAC_PI_2);
    g.possess(me);
    let mut car = Some([30.0, side, std::f32::consts::PI]);
    let mut h = Hit { roll: 0.0, pitch: 0.0, yaw: 0.0, rise: 0.0, tip: 0.0, turned: 0.0, upset: false, after: 0.0 };
    let mut k_hit = usize::MAX;
    let mut h_hit = None;
    for k in 0..(10.0 * 120.0) as usize {
        if k % 6 == 0 { street_write(&mut g, car); }
        let sp = g.vehicle_speed(me) * 3.6;
        press(&mut g, if k_hit == usize::MAX && sp < kmh { 1.0 } else { 0.0 }, if k > k_hit.saturating_add(60) { 1.0 } else { 0.0 }, 0.0, 0.0);
        g.step(k % 2 == 0);
        let ev = unsafe { std::slice::from_raw_parts(g.ev_ptr(), g.ev_len()) };
        for e in ev.chunks_exact(EV_REC) {
            if e[0] == 1.0 && e[1] as i32 == me && e[7] > 2.0 && k_hit == usize::MAX { k_hit = k; }
        }
        g.ev_clear();
        let c = unsafe { std::slice::from_raw_parts(g.traffic_cmd_ptr(), g.traffic_cmd_len()) };
        if c.chunks_exact(CMD_REC).any(|r| r[0] == CMD_TAKE_CAR) { car = None; }
        g.traffic_cmd_clear();
        watch(&mut g, me, k_hit, k, 0.0, &mut h_hit, &mut h);
    }
    h
}

/// the cost of a step of the game with the player's car driven through a bend, braked and driven again (median of the
/// steps' times, us), `rounds` times in turns with the new behaviour on and with it off (old: traction control, ABS and
/// the shift's dip off, every crash share 1, marks from 0.6 m/s sideways is not a switch so stays)
fn cost(rounds: usize) {
    use std::time::Instant;
    let keys = ["veh.traction", "veh.abs", "veh.shiftDip", "veh.hitSpin", "veh.hitTip", "veh.hitLift"];
    let idx: Vec<u32> = keys.iter().map(|k| DEFS.iter().position(|d| d.key == *k).unwrap() as u32).collect();
    let mut on = Vec::new();
    let mut off = Vec::new();
    for r in 0..rounds * 2 {
        let new = r % 2 == 0;
        for (i, k) in idx.iter().enumerate() {
            set_tune(*k, if new { DEFS[*k as usize].def } else if i < 3 { 0.0 } else { 1.0 });
        }
        let mut g = world();
        let me = g.vehicle_spawn(0, -900.0, 0.0, 0.0, FRAC_PI_2);
        g.possess(me);
        let mut t = Vec::with_capacity(4000);
        for k in 0..(30 * 120) {
            let ph = (k / 600) % 3;
            press(&mut g, if ph == 0 { 1.0 } else { 0.0 }, if ph == 1 { 1.0 } else { 0.0 }, if ph == 2 { 0.6 } else { 0.0 }, 0.0);
            let t0 = Instant::now();
            g.step(k % 2 == 0);
            let dt = t0.elapsed().as_secs_f64() * 1e6;
            g.ev_clear();
            if k > 2000 { t.push(dt); }
        }
        t.sort_by(|a, b| a.partial_cmp(b).unwrap());
        (if new { &mut on } else { &mut off }).push(t[t.len() / 2]);
    }
    for k in idx { set_tune(k, DEFS[k as usize].def); }
    println!("a step with the car driven (median us, {rounds} rounds each, in turns): new {:?}, old behaviour {:?}",
        on.iter().map(|x| (x * 100.0).round() / 100.0).collect::<Vec<_>>(), off.iter().map(|x| (x * 100.0).round() / 100.0).collect::<Vec<_>>());
}

fn main() {
    if std::env::args().any(|a| a == "--cost") {
        cost(5);
        return;
    }
    for a in std::env::args().skip(1) {
        if let Some(kv) = a.strip_prefix("set:") {
            let (k, v) = kv.split_once('=').expect("set:key=value");
            let i = DEFS.iter().position(|d| d.key == k).unwrap_or_else(|| panic!("no tunable {k}"));
            set_tune(i as u32, v.parse().unwrap());
        }
    }
    {
        // the pull away, W held from a stand: the times to 20, 50 and 100 km/h, the hardest push (g), the jerk (the
        // largest change of the push in a step, g/s) and the push's lowest through each gear change
        let mut g = world();
        let me = g.vehicle_spawn(0, -900.0, 0.0, 0.0, FRAC_PI_2);
        g.possess(me);
        for k in 0..240 { press(&mut g, 0.0, 0.0, 0.0, 0.0); g.step(k % 2 == 0); g.ev_clear(); }
        let (mut t20, mut t50, mut t100, mut peak, mut jerk, mut prev, mut low, mut gear) = (0.0, 0.0, 0.0, 0.0f32, 0.0f32, 0.0f32, 9.0f32, 1.0f32);
        let mut lows = Vec::new();
        let mut v0 = 0.0f32;
        for k in 0..(20 * 120) {
            press(&mut g, 1.0, 0.0, 0.0, 0.0);
            g.step(k % 2 == 0);
            g.ev_clear();
            let v = g.vehicle_speed(me);
            let a = (v - v0) / (1.0 / 120.0) / 9.81;
            v0 = v;
            let t = (k + 1) as f32 / 120.0;
            if t > 0.05 { jerk = jerk.max((a - prev).abs() * 120.0); }
            prev = a;
            peak = peak.max(a);
            g.write();
            let gr = out(&g, VEH_OFF + 18);
            if gr != gear { if gear >= 1.0 { lows.push(low); } low = 9.0; gear = gr; }
            low = low.min(a);
            if t20 == 0.0 && v * 3.6 >= 20.0 { t20 = t; }
            if t50 == 0.0 && v * 3.6 >= 50.0 { t50 = t; }
            if t100 == 0.0 && v * 3.6 >= 100.0 { t100 = t; break; }
        }
        println!("pull away: 0-20 {t20:.2} s, 0-50 {t50:.2} s, 0-100 {t100:.2} s; hardest push {peak:.2} g, worst jerk {jerk:.1} g/s; lowest push before each change {:?}",
            lows.iter().map(|x| (x * 100.0).round() / 100.0).collect::<Vec<_>>());
    }
    println!("driving: share of steps a tyre marks (skid > 0.18), hardest skid");
    for kmh in [50.0, 100.0] {
        let mut g = world();
        let me = g.vehicle_spawn(0, -900.0, 0.0, 0.0, FRAC_PI_2);
        g.possess(me);
        let (m, w) = speed_up(&mut g, me, kmh, 3.0);
        println!("  pull away to {kmh:.0} km/h and cruise 3 s: marks {:.1} % of steps, worst skid {w:.2}", m * 100.0);
    }
    for (kmh, st) in [(30.0, 1.0), (50.0, 0.5), (50.0, 1.0)] {
        let (m, w) = turn_at(kmh, st);
        println!("  a steady turn at {kmh:.0} km/h, wheel {st:.1}: marks {:.1} % of steps, worst skid {w:.2}", m * 100.0);
    }
    // the braking's shape: S held from 50 and 100 km/h, the deceleration (g, over a tenth of a second) at moments of
    // the hold; and a tap of S (0.5 s) from 80 km/h: the speed it took off
    for kmh in [50.0f32, 100.0] {
        let mut g = world();
        let me = g.vehicle_spawn(0, -900.0, 0.0, 0.0, FRAC_PI_2);
        g.possess(me);
        speed_up(&mut g, me, kmh, 0.5);
        let mut v = vec![g.vehicle_speed(me)];
        for k in 0..(5 * 120) {
            press(&mut g, 0.0, 1.0, 0.0, 0.0);
            g.step(k % 2 == 0);
            g.ev_clear();
            v.push(g.vehicle_speed(me));
            if g.vehicle_speed(me) < 0.3 { break; }
        }
        let at = |t: f32| { let k = ((t * 120.0) as usize).min(v.len() - 13); (v[k] - v[k + 12]) / 0.1 / 9.81 };
        println!("braking's shape from {kmh:.0} km/h (g): at 0.2 s {:.2}, 0.5 s {:.2}, 1 s {:.2}, 1.5 s {:.2}, 2 s {:.2}, 2.5 s {:.2}; stopped in {:.2} s",
            at(0.2), at(0.5), at(1.0), at(1.5), at(2.0), at(2.5), (v.len() - 1) as f32 / 120.0);
    }
    {
        let mut g = world();
        let me = g.vehicle_spawn(0, -900.0, 0.0, 0.0, FRAC_PI_2);
        g.possess(me);
        speed_up(&mut g, me, 80.0, 0.5);
        let v0 = g.vehicle_speed(me);
        for k in 0..(2 * 120) {
            press(&mut g, 0.0, if k < 60 { 1.0 } else { 0.0 }, 0.0, 0.0);
            g.step(k % 2 == 0);
            g.ev_clear();
        }
        println!("a tap of S (0.5 s) at 80 km/h: down to {:.1} km/h a second and a half after", g.vehicle_speed(me) * 3.6);
        let _ = v0;
    }
    println!("braking: to a stop (s), heading turned (deg), sideways (m), hardest skid, fastest yaw (rad/s)");
    for (kmh, steer, hand, what) in [(30.0, 0.0, false, "S"), (50.0, 0.0, false, "S"), (80.0, 0.0, false, "S"), (100.0, 0.0, false, "S"), (120.0, 0.0, false, "S"),
        (50.0, 0.2, false, "S, wheel 0.2"), (60.0, 1.0, false, "S, wheel 1"), (30.0, 1.0, false, "S, wheel 1"),
        (50.0, 0.0, true, "handbrake"), (80.0, 0.0, true, "handbrake"), (50.0, 1.0, true, "handbrake, wheel 1"),
        (50.0, 1.0, false, "S, wheel 1"), (50.0, 0.4, false, "S, wheel 0.4")] {
        let s = brake_from(kmh, steer, hand);
        println!("  {what} from {kmh:.0} km/h: {}{:.2} s, turned {:.1}, sideways {:.2}, skid {:.2}, yaw {:.2}",
            if s.stopped { "" } else { "not stopped in " }, s.t, s.turned, s.side, s.skid, s.yaw_rate);
    }
    println!("hits: fastest roll / pitch / yaw (rad/s), rose (m), tipped (deg), heading turned in 2 s (deg), upset");
    for (what, h) in [
        ("50 km/h head on into a parked car", into_parked(50.0, 0.0, -FRAC_PI_2)),
        ("50 km/h into a parked car's corner (1.2 m over)", into_parked(50.0, 1.2, -FRAC_PI_2)),
        ("50 km/h into a parked car's side", into_parked(50.0, 0.0, 0.0)),
        ("50 km/h into the back of a parked car, 1 m over", into_parked(50.0, 1.0, FRAC_PI_2)),
        ("40 km/h into a street car's side", into_street(40.0, 0.0)),
        ("60 km/h into a street car's side", into_street(60.0, 0.0)),
        ("60 km/h into a street car's front corner", into_street(60.0, 1.6)),
    ] {
        println!("  {what}: roll {:.2}, pitch {:.2}, yaw {:.2}, rose {:.2}, tipped {:.1}, turned {:.1}, upset {}{}",
            h.roll, h.pitch, h.yaw, h.rise, h.tip, h.turned, h.upset, if h.after > 0.0 { format!(", the other off at {:.1} km/h", h.after) } else { String::new() });
    }
}
