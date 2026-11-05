// Killed, and blood (injury.rs; Kobina, 1 Nov 2026: "some impacts should kill them but they get back up"; "add blood
// ooze when vehicle strongly hits NPC or drives on them"). The street's one person, standing, struck head-on by the
// player's sedan held at 20 to 80 km/h and braked 0.25 s after (knock.rs's street and car), over eight places along
// the road (each a different moment, a different roll): how many were killed, how many bled and how long after the
// blow the blood came, how many were on their feet 15 s on (none killed should be). Then run over: struck at 12 km/h
// by a car that never brakes and drives on over them. Last, the street told: a killed person handed back as gone.
// `-- cost`: what the run-over check costs a step while someone lies on the ground by the car (kill.runOver on and off
// in turns, 9 rounds of 1,200 steps each).
// `cargo run --release --example kill [-- cost]`
#[path = "knock.rs"]
#[allow(dead_code)]
mod knock;

use accra_phys::layout::*;
use accra_phys::traffic::*;

struct Out { killed: bool, bled: Option<f32>, amount: f32, up: bool, gone: bool }

fn run(kmh: f32, x_off: f32, brake: bool) -> Option<Out> {
    let (mut g, _) = knock::world();
    let me = g.vehicle_spawn(0, 0.0, 0.0, 0.0, std::f32::consts::FRAC_PI_2);
    g.possess(me);
    let x0 = 6.0 + kmh * 0.6 + x_off;
    let p = knock::Person { at: [x0, 0.0], prev: [x0, 0.0], yaw: 0.0 };
    let mut street = true;
    let (mut slot, mut took) = (-1i32, 0usize);
    let mut o = Out { killed: false, bled: None, amount: 0.0, up: false, gone: false };
    for k in 0..(26.0 * 120.0) as usize {
        if k % 6 == 0 && street {
            knock::write(&mut g, Some(&p));
        }
        let sp = g.vehicle_speed(me) * 3.6;
        let braking = brake && slot >= 0 && k > took + 30;
        knock::set(&mut g, IN_THROTTLE, if braking { 0.0 } else { ((kmh - sp) / kmh.max(4.0) * 4.0).clamp(0.0, 1.0) });
        knock::set(&mut g, IN_BRAKE, if braking { 1.0 } else if sp > kmh + 1.0 { 0.3 } else { 0.0 });
        // (once it has come to a stop, the player drives off a long way: out of sight, the killed go)
        if k > took + 15 * 120 && slot >= 0 {
            g.possess(-1);
        }
        g.step(k % 2 == 0);
        g.write();
        let ev = unsafe { std::slice::from_raw_parts(g.ev_ptr(), g.ev_len()) }.to_vec();
        for e in ev.chunks_exact(EV_REC) {
            if e[0] == 2.0 && slot < 0 {
                slot = e[1] as i32;
                took = k;
                street = false;
            }
            if e[0] == 12.0 {
                o.killed = true;
            }
            if e[0] == 13.0 && o.bled.is_none() {
                o.bled = Some((k - took) as f32 / 120.0);
                o.amount = e[2];
            }
        }
        g.ev_clear();
        let c = unsafe { std::slice::from_raw_parts(g.traffic_cmd_ptr(), g.traffic_cmd_len()) }.to_vec();
        for r in c.chunks_exact(CMD_REC) {
            if r[0] == CMD_TAKE_PERSON {
                street = false;
            }
            if r[0] == CMD_GIVE_PERSON && r[7] == 2.0 {
                o.gone = true;
            }
        }
        g.traffic_cmd_clear();
        if slot >= 0 && k == took + 15 * 120 {
            o.up = !g.char_down(slot);
        }
    }
    (slot >= 0).then_some(o)
}

fn cost() {
    let (mut g, _) = knock::world();
    let me = g.vehicle_spawn(0, 0.0, 0.0, 0.0, std::f32::consts::FRAC_PI_2);
    g.possess(me);
    let p = knock::Person { at: [20.0, 0.0], prev: [20.0, 0.0], yaw: 0.0 };
    let key = accra_phys::tune::DEFS.iter().position(|d| d.key == "kill.runOver").unwrap() as u32;
    let (mut down, mut street) = (false, true);
    for k in 0..(6.0 * 120.0) as usize {
        if k % 6 == 0 && street {
            knock::write(&mut g, Some(&p));
        }
        let sp = g.vehicle_speed(me) * 3.6;
        knock::set(&mut g, IN_THROTTLE, if down || sp > 30.0 { 0.0 } else { 0.6 });
        knock::set(&mut g, IN_BRAKE, if down { 1.0 } else { 0.0 });
        g.step(k % 2 == 0);
        g.write();
        if unsafe { std::slice::from_raw_parts(g.ev_ptr(), g.ev_len()) }.chunks_exact(EV_REC).any(|e| e[0] == 2.0) {
            down = true;
            street = false;
        }
        g.ev_clear();
        g.traffic_cmd_clear();
    }
    assert!(down, "nobody was struck");
    let (mut on, mut off) = (Vec::new(), Vec::new());
    for round in 0..20 {
        let check = round % 2 == 0;
        accra_phys::tune::set_tune(key, if check { 1.0 } else { 0.0 });
        let t = std::time::Instant::now();
        for k in 0..1200 {
            g.step(k % 2 == 0);
            g.write();
            g.ev_clear();
            g.traffic_cmd_clear();
        }
        let us = t.elapsed().as_secs_f64() * 1e6 / 1200.0;
        if round >= 2 {
            if check { on.push(us) } else { off.push(us) }
        }
    }
    on.sort_by(|a, b| a.partial_cmp(b).unwrap());
    off.sort_by(|a, b| a.partial_cmp(b).unwrap());
    println!("cost: a step with someone down by the car: run-over check on {:.2} us, off {:.2} us (medians of 9 x 1,200)", on[4], off[4]);
}

fn main() {
    if std::env::args().any(|a| a == "cost") {
        cost();
        return;
    }
    println!("{:>6} | {:>7} {:>7} {:>16} {:>9}", "km/h", "killed", "bled", "blood after (s)", "up at 15s");
    for kmh in [20.0f32, 30.0, 40.0, 50.0, 60.0, 70.0, 80.0] {
        let (mut n, mut killed, mut bled, mut up, mut after, mut bad) = (0, 0, 0, 0, Vec::new(), 0);
        for i in 0..8 {
            let Some(o) = run(kmh, i as f32 * 0.37, true) else { continue };
            n += 1;
            killed += o.killed as u32;
            up += o.up as u32;
            if let Some(t) = o.bled {
                bled += 1;
                after.push(t);
            }
            if o.killed && o.up {
                bad += 1;
            }
        }
        let a = if after.is_empty() { "-".to_string() } else { format!("{:.1} .. {:.1}", after.iter().cloned().fold(f32::MAX, f32::min), after.iter().cloned().fold(0.0, f32::max)) };
        println!("{kmh:>6.0} | {killed:>3}/{n:<3} {bled:>3}/{n:<3} {a:>16} {up:>5}/{n:<3}{}", if bad > 0 { "  KILLED BUT UP" } else { "" });
    }
    for (label, kmh) in [("struck at 12 km/h, driven on over them", 12.0f32), ("struck at 25 km/h, driven on over them", 25.0)] {
        let r = run(kmh, 0.0, false);
        match r {
            Some(o) => println!("{label}: killed {}, bled {} (amount {:.2}, {:.1} s after), up at 15 s {}, the street told they are gone {}",
                o.killed, o.bled.is_some(), o.amount, o.bled.unwrap_or(0.0), o.up, o.gone),
            None => println!("{label}: not struck"),
        }
    }
}
