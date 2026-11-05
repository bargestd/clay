// A native test of a street person touched by the player's car at low speed (Kobina, 25 Oct 2026: "When I hit an NPC
// even with a tiny touch while driving they fly vertically upwards very fast"). The street worker is played by this
// file as handover.rs plays it (a near list twenty times a second); the car is held at 2, 5, 10 and 20 km/h and braked
// a quarter of a second after the touch, into someone standing or walking towards it at 1.3 m/s, head-on (on the car's
// centre line) or glancing (1.15 m off it: the car's side brushes them). For each: whether they were taken, the fastest
// any of their bones went up, how high their hips went and how high the whole body left the ground, and how far the
// hips were thrown along the ground in the 3 s after. Bones are read from the snapshot as the page draws them.
// Then the slow touches (the same day: a car slower than 5.4 km/h drove through someone standing): 2 km/h into them,
// braked or never braked; the car parked with its nose in someone's sensor, then pulling away into them at 2 km/h; and
// someone walking into the parked car (not taken: a parked car knocks nobody). For those, how far the car went on after
// the touch, how low the hips went, how far they were pushed, and how far the car's nose came past their hips.
// Last, what a game step costs (`-- cost`): the player's okada at 30 km/h between two rows of street people (sixteen,
// 3 m either side, touching nobody) and eight of the game's standing, a step and a snapshot, medians of 9 rounds of
// 1,200 steps.
// `cargo run --release --example knock [-- cost]`
use accra_phys::layout::*;
use accra_phys::traffic::*;
use accra_phys::Game;
use rapier3d::prelude::*;

pub fn set(g: &mut Game, i: usize, v: f32) { unsafe { *(g.input_ptr() as *mut f32).add(i) = v; } }
pub fn out(g: &Game, i: usize) -> f32 { unsafe { *g.out_ptr().add(i) } }

/// the street's one person: east, north, three's yaw, and where they were at the last list
pub struct Person { pub at: [f32; 2], pub prev: [f32; 2], pub yaw: f32 }

pub fn write(g: &mut Game, p: Option<&Person>) {
    let near = unsafe { std::slice::from_raw_parts_mut(g.traffic_near_ptr(), NEAR_LEN) };
    near[0] = 0.0;
    near[1] = 0.0;
    if let Some(p) = p {
        let o = NP_OFF;
        let look = [7.0, 1.0, 1.1e6, 2.2e6, 3.3e6, 4.4e6, 5.5e6, 0.0, 6.6e6, 0.1];
        near[o..o + 12].copy_from_slice(&[11.0, 4321.0, p.at[0], p.at[1], 0.0, p.yaw, p.prev[0], p.prev[1], 0.0, p.yaw, 1.3, 0.0]);
        near[o + 12] = look[1];
        near[o + 13] = look[0];
        near[o + 14..o + 22].copy_from_slice(&look[2..10]);
        near[o + 22] = 0.0;
        near[1] = 1.0;
    }
    g.traffic_arrive();
}

/// sixteen street people standing in two rows along the road (east) from `x` on, 4 m apart, 3 m either side of its middle
fn crowd(g: &mut Game, x: f32) {
    let near = unsafe { std::slice::from_raw_parts_mut(g.traffic_near_ptr(), NEAR_LEN) };
    near[0] = 0.0;
    near[1] = 16.0;
    for i in 0..16 {
        let o = NP_OFF + i * NP_REC;
        let (e, n) = (x - 12.0 + (i / 2) as f32 * 4.0, if i % 2 == 0 { 3.0 } else { -3.0 });
        near[o..o + 12].copy_from_slice(&[i as f32, 4000.0 + i as f32, e, n, 0.0, 0.0, e, n, 0.0, 0.0, 1.3, 0.0]);
        near[o + 12..o + 22].copy_from_slice(&[1.0, 7.0, 1.1e6, 2.2e6, 3.3e6, 4.4e6, 5.5e6, 0.0, 6.6e6, 0.1]);
        near[o + 22] = 0.0;
    }
    g.traffic_arrive();
}

fn cost() {
    let (mut g, _) = world();
    let me = g.vehicle_spawn(7, 0.0, 0.0, 0.0, std::f32::consts::FRAC_PI_2);
    g.possess(me);
    for i in 0..8 {
        g.char_spawn(0, 0, -20.0 + i as f64 * 3.0, -12.0, 0.0, 0.0);
    }
    let mut times = Vec::new();
    for round in 0..10 {
        let t = std::time::Instant::now();
        for k in 0..1200 {
            if k % 6 == 0 {
                let x = if g.vehicle_pos(me) { g.scratch(0) as f32 } else { 0.0 };
                crowd(&mut g, x);
            }
            let sp = g.vehicle_speed(me);
            set(&mut g, IN_THROTTLE, if sp < 8.3 { 0.6 } else { 0.0 });
            g.step(k % 2 == 0);
            g.write();
            g.ev_clear();
            g.traffic_cmd_clear();
        }
        // (the first round warms up)
        if round > 0 {
            times.push(t.elapsed().as_secs_f64() * 1e6 / 1200.0);
        }
    }
    times.sort_by(|a, b| a.partial_cmp(b).unwrap());
    let people = out(&g, S_NCHR) as usize;
    let down = (0..people).filter(|n| out(&g, CHR_OFF + n * CHR_REC + 6) != 0.0).count();
    assert!(people == 8 && down == 0, "someone was taken or knocked: {people} people, {down} down");
    println!("cost: a step and a snapshot, the okada at 30 km/h past 16 street people and 8 of the game's standing: {:.2} us (median of 9 x 1,200; {:.2} .. {:.2})",
        times[4], times[0], times[8]);
}

pub fn world() -> (Game, Vec<Vector>) {
    let mut g = Game::new();
    g.set_models(&[0.0, 4.518, 1.996, 1.449, 1.36, -1.24, 0.31, 0.745, 0.17, 0.55, -0.37, 1.0, 0.93, -1.45, 0.36, -0.8, 0.93, 1.379, 0.76]);
    g.chunk_begin(1, 0.0, 0.0, true);
    let n = 65usize;
    g.chunk_heightfield(n as u32, n as u32, 7.8125, -250.0, 250.0, &vec![0.0; n * n]);
    g.chunk_end();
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
    let rig = heads.chunks_exact(3).map(|h| Vector::new(h[0], h[1], h[2])).collect();
    (g, rig)
}

/// the bones of the person in slot `slot` as the snapshot has them (world, physics), and whether they are down
pub fn bones(g: &Game, rig: &[Vector], slot: i32, into: &mut Vec<Vector>) -> Option<f32> {
    into.clear();
    for n in 0..out(g, S_NCHR) as usize {
        let r = CHR_OFF + n * CHR_REC;
        if out(g, r + 8) as i32 != slot {
            continue;
        }
        let root = Vector::new(out(g, r), out(g, r + 1), out(g, r + 2));
        let turn = Rotation::from_rotation_y(out(g, r + 3));
        for (b, h) in rig.iter().enumerate() {
            let o = r + CHR_HEAD + b * 12;
            let row = |i: usize| Vector::new(out(g, o + i * 4), out(g, o + i * 4 + 1), out(g, o + i * 4 + 2));
            let p = Vector::new(row(0).dot(*h), row(1).dot(*h), row(2).dot(*h)) + Vector::new(out(g, o + 3), out(g, o + 7), out(g, o + 11));
            into.push(root + turn * p);
        }
        return Some(out(g, r + 6));
    }
    None
}

struct Result { taken: Option<f32>, car_at: f32, up_v: f32, hips_v: f32, hips_h: f32, air: f32, throw: f32, flat_v: f32, car_on: f32, hips_lo: f32, nose: f32 }

#[derive(Clone, Copy, PartialEq)]
enum Way {
    /// the car driven into them at its speed
    Drive,
    /// the car parked with its nose 0.1 m into their sensor for 1.5 s, then pulling away into them at its speed
    PullAway,
    /// the car parked; they walk into it
    Parked,
    /// as Drive, never braked: it keeps creeping on into them
    Creep,
}

/// the car at `kmh` into someone `side` metres off its centre line, standing or walking towards it
fn run(kmh: f32, side: f32, walk: f32, way: Way) -> Result {
    let (mut g, rig) = world();
    let me = g.vehicle_spawn(0, 0.0, 0.0, 0.0, std::f32::consts::FRAC_PI_2);
    g.possess(me);
    // (far enough ahead that the car is at its speed when it gets there, near enough that a creeping car gets there;
    // walking, they come west along the line. The car's nose is 2.26 m ahead of its middle, a sensor 0.32 m round)
    let x0 = match way { Way::Drive | Way::Creep => 6.0 + kmh * 0.6, Way::PullAway => 2.26 + 0.32 - 0.1, Way::Parked => 8.0 };
    let mut p = Person { at: [x0, side], prev: [x0, side], yaw: if walk > 0.0 { -std::f32::consts::FRAC_PI_2 } else { 0.0 } };
    let mut street = true;
    let mut res = Result { taken: None, car_at: 0.0, up_v: 0.0, hips_v: 0.0, hips_h: 0.0, air: 0.0, throw: 0.0, flat_v: 0.0, car_on: 0.0, hips_lo: 9.0, nose: -9.0 };
    let (mut car_x0, mut car_x) = (0.0f32, 0.0f32);
    let (mut slot, mut took_k, mut start) = (-1i32, 0usize, Vector::ZERO);
    let (mut now, mut last): (Vec<Vector>, Vec<Vector>) = (Vec::new(), Vec::new());
    let mut last_hips = Vector::ZERO;
    for k in 0..(16.0 * 120.0) as usize {
        if k % 6 == 0 && street {
            p.prev = p.at;
            if walk > 0.0 && k > 120 {
                p.at[0] -= walk * 0.05;
            }
            write(&mut g, Some(&p));
        }
        let sp = g.vehicle_speed(me) * 3.6;
        let braking = slot >= 0 && k > took_k + 30 && way != Way::Creep;
        // (held at its speed: a little throttle under it, none over; parked, nothing pressed, which holds it)
        let parked = way == Way::Parked || (way == Way::PullAway && k < 180);
        set(&mut g, IN_THROTTLE, if braking || parked { 0.0 } else { ((kmh - sp) / kmh.max(4.0) * 4.0).clamp(0.0, 1.0) });
        set(&mut g, IN_BRAKE, if braking { 1.0 } else if sp > kmh + 1.0 && !parked { 0.3 } else { 0.0 });
        g.step(k % 2 == 0);
        car_x = if g.vehicle_pos(me) { g.scratch(0) as f32 } else { car_x };
        g.write();
        let ev = unsafe { std::slice::from_raw_parts(g.ev_ptr(), g.ev_len()) };
        for e in ev.chunks_exact(EV_REC) {
            if e[0] == 2.0 && slot < 0 {
                slot = e[1] as i32;
                took_k = k;
                res.taken = Some(k as f32 / 120.0);
                res.car_at = sp;
                car_x0 = car_x;
                street = false;
            }
        }
        g.ev_clear();
        let c = unsafe { std::slice::from_raw_parts(g.traffic_cmd_ptr(), g.traffic_cmd_len()) };
        if c.chunks_exact(CMD_REC).any(|r| r[0] == CMD_TAKE_PERSON) {
            street = false;
        }
        g.traffic_cmd_clear();
        if slot < 0 || k > took_k + 360 {
            continue;
        }
        let Some(state) = bones(&g, &rig, slot, &mut now) else { continue };
        let hips = now[0];
        if k == took_k {
            start = hips;
        } else if !last.is_empty() && state == 1.0 {
            for (a, b) in now.iter().zip(last.iter()) {
                res.up_v = res.up_v.max((a.y - b.y) * 120.0);
            }
            res.hips_v = res.hips_v.max((hips.y - last_hips.y) * 120.0);
            res.flat_v = res.flat_v.max(Vector::new(hips.x - last_hips.x, 0.0, hips.z - last_hips.z).length() * 120.0);
            res.hips_h = res.hips_h.max(hips.y);
            res.air = res.air.max(now.iter().map(|b| b.y).fold(f32::MAX, f32::min));
        }
        if state == 1.0 {
            res.throw = Vector::new(hips.x - start.x, 0.0, hips.z - start.z).length();
            res.hips_lo = res.hips_lo.min(hips.y);
        }
        // (how far the car's nose went past their hips: the car is east of its start, the snapshot's x is east)
        res.car_on = res.car_on.max(car_x - car_x0);
        res.nose = res.nose.max(car_x + 2.26 - hips.x);
        std::mem::swap(&mut now, &mut last);
        last_hips = hips;
    }
    res
}

fn main() {
    if std::env::args().any(|a| a == "cost") {
        cost();
        return;
    }
    println!("the player's sedan into a street person (braked 0.25 s after the touch); hips stand 0.94 m up");
    println!("{:>6} {:>9} {:>8} | {:>7} {:>9} | {:>12} {:>9} | {:>8} {:>10} | {:>7} {:>11}", "km/h", "where", "person", "taken", "car km/h",
        "up m/s bone", "up hips", "hips max", "body off", "throw", "flat max");
    for (where_, side) in [("head-on", 0.0f32), ("glancing", 1.15)] {
        for (who, walk) in [("standing", 0.0f32), ("walking", 1.3)] {
            for kmh in [2.0f32, 5.0, 10.0, 20.0] {
                let r = run(kmh, side, walk, Way::Drive);
                match r.taken {
                    Some(t) => println!("{kmh:>6.0} {where_:>9} {who:>8} | {t:>6.2}s {:>9.1} | {:>12.1} {:>9.1} | {:>7.2}m {:>9.2}m | {:>6.2}m {:>9.1}m/s",
                        r.car_at, r.up_v, r.hips_v, r.hips_h, r.air, r.throw, r.flat_v),
                    None => println!("{kmh:>6.0} {where_:>9} {who:>8} | not taken (the car passed through their sensor)"),
                }
            }
        }
    }
    println!("slow touches: {:>26} | {:>7} {:>9} | {:>7} {:>9} {:>7} {:>13}", "", "taken", "car km/h", "car on", "hips low", "throw", "nose by hips");
    for (label, kmh, side, walk, way) in [
        ("2 km/h head-on into them", 2.0f32, 0.0f32, 0.0f32, Way::Drive),
        ("2 km/h glancing", 2.0, 1.15, 0.0, Way::Drive),
        ("parked touching them, pulls away at 2", 2.0, 0.0, 0.0, Way::PullAway),
        ("2 km/h head-on, never braked", 2.0, 0.0, 0.0, Way::Creep),
        ("parked, they walk into it at 1.3 m/s", 0.0, 0.0, 1.3, Way::Parked),
    ] {
        let r = run(kmh, side, walk, way);
        match r.taken {
            Some(t) => println!("  {label:>38} | {t:>6.2}s {:>9.1} | {:>6.2}m {:>8.2}m {:>6.2}m {:>+12.2}m", r.car_at, r.car_on, r.hips_lo, r.throw, r.nose),
            None => println!("  {label:>38} | not taken"),
        }
    }
}
