// A street walker carrying a load on their head, hit by a car (Kobina, 30 Oct 2026: "the NPCs who are carrying things,
// fall with their things stuck on their heads"): the load leaves the head as a body of its own (traffic.rs drop_loads),
// from where it sat, lands and lies on the ground; the person is drawn without it from then on and handed back to the
// street without it (CMD_GIVE_PERSON's flag). The same walker with no load drops nothing.
// `cargo run --release --example headload`
#[path = "knock.rs"]
#[allow(dead_code)]
mod knock;

use accra_phys::layout::*;
use accra_phys::traffic::*;
use rapier3d::prelude::*;

/// the bit of a street look that is a head load
const LOOK_LOAD: u32 = 64 << 9;

fn main() {
    for loaded in [true, false] {
        let (mut g, rig) = knock::world();
        // (variant 0 carries a basin: its middle 1.9 m up in the rest pose, 0.25 m round and 0.11 high)
        g.set_loads(&[0.0, 1.9, 0.0, 0.25, 0.11, 0.25]);
        let me = g.vehicle_spawn(0, 0.0, 0.0, 0.0, std::f32::consts::FRAC_PI_2);
        g.possess(me);
        let look = if loaded { 7 | LOOK_LOAD } else { 7 } as f32;
        let x0 = 24.0f32;
        let (mut street, mut slot) = (true, -1i32);
        let (mut load_at, mut load_lands, mut drawn_with, mut give_flag) = (None::<(f32, Vector)>, None::<f32>, None::<bool>, None::<f32>);
        let mut head_at_drop = Vector::ZERO;
        let mut lowest = f32::MAX;
        for k in 0..(30.0 * 120.0) as usize {
            if k % 6 == 0 && street {
                let near = unsafe { std::slice::from_raw_parts_mut(g.traffic_near_ptr(), NEAR_LEN) };
                near[0] = 0.0;
                near[1] = 1.0;
                let o = NP_OFF;
                near[o..o + 12].copy_from_slice(&[11.0, 4321.0, x0, 0.0, 0.0, 0.0, x0, 0.0, 0.0, 0.0, 1.3, 0.0]);
                near[o + 12..o + 22].copy_from_slice(&[1.0, look, 1.1e6, 2.2e6, 3.3e6, 4.4e6, 5.5e6, 0.0, 6.6e6, 0.1]);
                near[o + 22] = 0.0;
                g.traffic_arrive();
            }
            // the car at 30 km/h into them, then braking
            let sp = g.vehicle_speed(me) * 3.6;
            let braking = slot >= 0;
            knock_set(&mut g, IN_THROTTLE, if braking { 0.0 } else { ((30.0 - sp) / 30.0 * 4.0).clamp(0.0, 1.0) });
            knock_set(&mut g, IN_BRAKE, if braking { 1.0 } else { 0.0 });
            g.step(k % 2 == 0);
            g.write();
            let ev = unsafe { std::slice::from_raw_parts(g.ev_ptr(), g.ev_len()) };
            for e in ev.chunks_exact(EV_REC) {
                if e[0] == 2.0 && slot < 0 {
                    slot = e[1] as i32;
                    street = false;
                }
            }
            g.ev_clear();
            let c = unsafe { std::slice::from_raw_parts(g.traffic_cmd_ptr(), g.traffic_cmd_len()) };
            for r in c.chunks_exact(CMD_REC) {
                if r[0] == CMD_TAKE_PERSON {
                    street = false;
                }
                if r[0] == CMD_GIVE_PERSON {
                    give_flag = Some(r[7]);
                }
            }
            g.traffic_cmd_clear();
            if slot < 0 {
                continue;
            }
            // the person as drawn: their look's load bit, their head
            let mut bones = Vec::new();
            let state = knock::bones(&g, &rig, slot, &mut bones);
            for n in 0..knock::out(&g, S_NCHR) as usize {
                let r = CHR_OFF + n * CHR_REC;
                if knock::out(&g, r + 8) as i32 == slot && state == Some(1.0) && drawn_with.is_none() {
                    drawn_with = Some((knock::out(&g, r + 10) as u32) & LOOK_LOAD != 0);
                }
            }
            // the loose loads
            for n in 0..knock::out(&g, S_NBOX) as usize {
                let o = BOX_OFF + n * BOX_REC;
                if knock::out(&g, o + 7) != 3.0 {
                    continue;
                }
                let p = Vector::new(knock::out(&g, o), knock::out(&g, o + 1), knock::out(&g, o + 2));
                if load_at.is_none() {
                    load_at = Some((k as f32 / 120.0, p));
                    head_at_drop = bones.get(4).copied().unwrap_or(Vector::ZERO);
                }
                lowest = lowest.min(p.y);
                if std::env::var("TRACE").is_ok() && k % 6 == 0 && load_at.is_some_and(|(t, _)| (k as f32 / 120.0) < t + 1.0) {
                    println!("    {:.2} load {:.2},{:.2},{:.2} | hips {:.2},{:.2},{:.2} head {:.2},{:.2},{:.2}", k as f32 / 120.0, p.x, p.y, p.z,
                        bones[0].x, bones[0].y, bones[0].z, bones[4].x, bones[4].y, bones[4].z);
                }
                // (lying still on the ground: its middle a few centimetres up, not moving)
                if load_lands.is_none() && p.y < 0.4 && k % 12 == 0 {
                    load_lands = Some(k as f32 / 120.0);
                }
            }
        }
        println!("{}:", if loaded { "carrying a load" } else { "carrying nothing" });
        match load_at {
            Some((t, p)) => println!("  the load left the head at {t:.2} s, {:.2} m from the head bone (its middle sits ~0.2 m over it); on the ground by {}; lowest {:.2} m",
                (p - head_at_drop).length(), load_lands.map(|t| format!("{t:.2} s")).unwrap_or("never".into()), lowest),
            None => println!("  no load came off"),
        }
        println!("  down, drawn with the load still: {}; handed back with flag {}", drawn_with.map(|b| b.to_string()).unwrap_or("-".into()),
            give_flag.map(|f| f.to_string()).unwrap_or("(not handed back)".into()));
    }
}

fn knock_set(g: &mut accra_phys::Game, i: usize, v: f32) {
    unsafe { *(g.input_ptr() as *mut f32).add(i) = v; }
}
