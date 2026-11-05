// A native test of road rage (gesture.rs, rage.rs) with the real clips (public/data/v1/npc: people.bin, rage.bin, put
// together as the game worker does):
//   - a person jumps back from a point ahead (the startle carries them about two metres back, facing it);
//   - shakes a fist while walking (they walk as far as without it; the arm is the gesture's);
//   - a shove's pose is faded in, held and faded out;
//   - the pose at the wheel: the hips on the seat, the head over them, the car's pitch in the body;
//   - through the game: the player's car passing someone of the game's at 30 km/h a metre from its side (a near miss),
//     and someone of the street's (taken to react, startled, handed back once they have); the player at the wheel
//     written as a person in their seat; the player on foot bumping into someone.
// `cargo run --release --example rage`
use accra_phys::anim::{Anim, Local, HAND_R, HEAD, HIPS};
use accra_phys::character::{Character, Gaits};
use accra_phys::gesture::{near_miss, Gesture, Move};
use accra_phys::layout::*;
use accra_phys::rage::{EV_BUMP, EV_NEARMISS};
use accra_phys::traffic::*;
use accra_phys::world::{groups, Phys, DT, G_ALL, G_GROUND};
use accra_phys::Game;
use rapier3d::prelude::*;
use std::time::Instant;

struct Pack { halves: Vec<u16>, frames: usize, skeletons: usize, heads: Vec<f32>, clips: Vec<f32>, names: Vec<String>, meta: Vec<f32>, seat: Vec<f32> }

/// people.bin and rage.bin as one block of clips, as src/workers/game.worker.ts setAnim makes it
fn pack() -> Pack {
    let root = concat!(env!("CARGO_MANIFEST_DIR"), "/../../public/data/v1/npc/");
    let pj: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(format!("{root}people.json")).unwrap()).unwrap();
    let rj: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(format!("{root}rage.json")).unwrap()).unwrap();
    let vj: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(format!("{root}vehicles.json")).unwrap()).unwrap();
    let bin = std::fs::read(format!("{root}people.bin")).unwrap();
    let rb = std::fs::read(format!("{root}rage.bin")).unwrap();
    let frames = pj["frames"].as_u64().unwrap() as usize;
    let skeletons = pj["skeletons"].as_u64().unwrap() as usize;
    let nb = pj["nb"].as_u64().unwrap() as usize;
    let w = nb * 3 + nb * (skeletons - 1);
    let off = pj["anim"].as_u64().unwrap() as usize;
    let rclips = rj["clips"].as_array().unwrap();
    let extra = rclips.iter().map(|c| (c["row"].as_u64().unwrap() + c["len"].as_u64().unwrap()) as usize).max().unwrap();
    let mut halves = vec![0u16; (frames + extra) * w * 4];
    for (i, c) in bin[off..off + frames * w * 8].chunks_exact(2).enumerate() {
        halves[i] = u16::from_le_bytes([c[0], c[1]]);
    }
    let rig = nb * 12;
    for f in 0..extra {
        for k in 0..rig {
            let o = (f * rig + k) * 2;
            halves[(frames + f) * w * 4 + k] = u16::from_le_bytes([rb[o], rb[o + 1]]);
        }
    }
    let heads: Vec<f32> = pj["bones"].as_array().unwrap().iter().flat_map(|b| b["head"].as_array().unwrap().iter().map(|x| x.as_f64().unwrap() as f32).collect::<Vec<_>>()).collect();
    let mut clips = Vec::new();
    let mut names = Vec::new();
    for c in pj["clips"].as_array().unwrap() {
        clips.extend_from_slice(&[c["row"].as_f64().unwrap() as f32, c["len"].as_f64().unwrap() as f32, c["stride"].as_f64().unwrap() as f32]);
        names.push(c["name"].as_str().unwrap().to_string());
    }
    let first = names.len();
    let mut meta = Vec::new();
    for (i, c) in rclips.iter().enumerate() {
        clips.extend_from_slice(&[(c["row"].as_u64().unwrap() as usize + frames) as f32, c["len"].as_f64().unwrap() as f32, c["stride"].as_f64().unwrap() as f32]);
        names.push(c["name"].as_str().unwrap().to_string());
        let mut r = [0.0f32; 22];
        r[0] = (first + i) as f32;
        r[1] = c["whole"].as_bool().unwrap() as u32 as f32;
        r[2] = c["seated"].as_bool().unwrap() as u32 as f32;
        r[3] = c["hold"].as_f64().unwrap_or(0.0) as f32;
        if let Some(p) = c["path"].as_array() {
            for (k, x) in p.iter().enumerate() {
                r[4 + k] = x.as_f64().unwrap() as f32;
            }
        }
        meta.extend_from_slice(&r);
    }
    let seat = vj["driver"]["poses"]["rig"].as_array().unwrap().iter().map(|x| x.as_f64().unwrap() as f32).collect();
    Pack { halves, frames: frames + extra, skeletons, heads, clips, names, meta, seat }
}

fn main() {
    let p = pack();
    let anim0 = Anim::new(&p.halves, p.frames, p.skeletons, &p.heads, &p.clips);
    let mut anim = anim0;
    anim.moves.resize(anim.clips.len(), Move::default());
    for r in p.meta.chunks_exact(22) {
        let mut path = [0.0; 18];
        path.copy_from_slice(&r[4..22]);
        anim.moves[r[0] as usize] = Move { whole: r[1] > 0.5, seated: r[2] > 0.5, hold: r[3], path };
    }
    let clip = |n: &str| p.names.iter().position(|x| x == n).unwrap();
    let gaits = Gaits { idle: clip("idle"), moving: [clip("walk"), clip("jog"), clip("run"), clip("runFast")], ..Gaits::default() };
    let ground = |ph: &mut Phys| {
        ph.w.colliders.insert(ColliderBuilder::cuboid(500.0, 1.0, 500.0).translation(Vector::new(0.0, -1.0, 0.0)).friction(1.0).collision_groups(groups(G_GROUND, G_ALL)).build());
    };

    // ---- a jump back from what is ahead
    let mut ph = Phys::new();
    ground(&mut ph);
    let mut c = Character::new(&mut ph, 0, 0, Vector::ZERO, 0.3);
    for _ in 0..30 { c.step(&mut ph, &anim, &gaits, Vector::ZERO); ph.step(); }
    let p0 = c.pos;
    c.play(Gesture::new(&anim, clip("startle"), 0.0, Some(Vector::new(0.0, 0.0, 4.0))), false);
    let t = Instant::now();
    let mut n = 0;
    while c.gesturing() && n < 600 { c.step(&mut ph, &anim, &gaits, Vector::ZERO); ph.step(); n += 1; }
    let d = c.pos - p0;
    println!("startle: {:.2} s, carried {:.2} m (along -z {:.2}: away from what it faced), facing {:.0} deg (0: the point ahead), feet on the ground {}; {:.1} us a step",
        n as f32 * DT, Vector::new(d.x, 0.0, d.z).length(), -d.z, c.heading.to_degrees(), c.grounded, t.elapsed().as_secs_f64() * 1e6 / n as f64);

    // ---- a fist shaken while walking, against walking
    let walk = |gesture: bool| {
        let mut ph = Phys::new();
        ground(&mut ph);
        let mut c = Character::new(&mut ph, 0, 0, Vector::ZERO, 0.0);
        for _ in 0..120 { c.step(&mut ph, &anim, &gaits, Vector::new(0.0, 0.0, 1.4)); ph.step(); }
        if gesture { c.play(Gesture::new(&anim, clip("rageFist"), 0.0, Some(Vector::new(5.0, 0.0, 5.0))), false); }
        let p0 = c.pos;
        let mut hand = 0.0f32;
        for _ in 0..240 {
            c.step(&mut ph, &anim, &gaits, Vector::new(0.0, 0.0, 1.4));
            ph.step();
            hand = hand.max(c.pose.pos[HAND_R].y);
        }
        ((c.pos - p0).length(), hand)
    };
    let (d0, h0) = walk(false);
    let (d1, h1) = walk(true);
    println!("rageFist walking: {d1:.2} m in 2 s (without: {d0:.2}); the right hand's highest {h1:.2} m (without: {h0:.2})");

    // ---- a shove: the pose in, held, out
    let mut ph = Phys::new();
    ground(&mut ph);
    let mut c = Character::new(&mut ph, 0, 0, Vector::ZERO, 0.0);
    for _ in 0..30 { c.step(&mut ph, &anim, &gaits, Vector::ZERO); ph.step(); }
    let g = Gesture::new(&anim, clip("shove"), 0.0, None);
    let (mut n, mut full) = (0, 0);
    c.play(g, false);
    while c.gesturing() && n < 600 {
        if c.gesture.as_ref().is_some_and(|g| g.weight() >= 1.0) { full += 1; }
        c.step(&mut ph, &anim, &gaits, Vector::ZERO);
        ph.step();
        n += 1;
    }
    println!("shove: {:.2} s in all, the pose whole for {:.2} s", n as f32 * DT, full as f32 * DT);

    // ---- the pose at the wheel, level and pitched 10 degrees nose up
    let seat: Local = anim.local_of(&p.seat);
    let mut ph = Phys::new();
    let mut c = Character::new(&mut ph, 0, 0, Vector::ZERO, 0.0);
    let hip = Vector::new(10.0, 0.55, 3.0);
    for pitch in [0.0f32, 10.0] {
        let turn = Rotation::from_rotation_y(0.4) * Rotation::from_rotation_x(-pitch.to_radians());
        c.sit(&anim, &seat, hip, turn);
        let at = |b: usize| c.root + Rotation::from_rotation_y(c.yaw) * c.pose.pos[b];
        let (h, head) = (at(HIPS), at(HEAD));
        println!("at the wheel, pitched {pitch:.0} deg: hips {:.3} m from the seat point; head {:.2} m over the hips, {:.2} m ahead of them; yaw {:.1} deg (0.4 rad = 22.9)",
            (h - hip).length(), head.y - h.y, (head - h).dot(Rotation::from_rotation_y(c.yaw) * Vector::Z), c.yaw.to_degrees());
    }
    println!("seated pose's own hips joint: {:?} (the drivers' pose has it at the origin)", seat.hips);
    // the seated rage: its hands kept under the roof (no higher than the head's joint)
    c.play(Gesture::new(&anim, clip("seatRage"), 0.0, None), false);
    let (mut over, mut up) = (f32::MIN, f32::MIN);
    while let Some(g) = c.gesture.as_mut() {
        g.step(DT);
        if g.done() {
            c.gesture = None;
            break;
        }
        c.sit(&anim, &seat, hip, Rotation::IDENTITY);
        let hand = c.pose.pos[HAND_R].y.max(c.pose.pos[accra_phys::anim::HAND_L].y);
        over = over.max(hand - c.pose.pos[HEAD].y);
        up = up.max(hand - c.pose.pos[HIPS].y);
    }
    println!("seatRage at the wheel: the hands up to {up:.2} m over the hips, at most {over:.3} m over the head's joint (0: held to it)");

    // ---- near_miss
    let v = Vector::new(10.0, 0.0, 0.0);
    println!("near_miss: 1 m off the flank {:?}, touching {:?}, 3 m off {:?}, slow {:?}",
        near_miss(Vector::new(0.0, 0.0, 2.0), Vector::ZERO, v, (2.25, 1.0), 1.5, 6.0), near_miss(Vector::new(0.0, 0.0, 1.05), Vector::ZERO, v, (2.25, 1.0), 1.5, 6.0),
        near_miss(Vector::new(0.0, 0.0, 4.0), Vector::ZERO, v, (2.25, 1.0), 1.5, 6.0), near_miss(Vector::new(0.0, 0.0, 2.0), Vector::ZERO, v * 0.3, (2.25, 1.0), 1.5, 6.0));

    game(&p);
}

fn set(g: &mut Game, i: usize, v: f32) { unsafe { *(g.input_ptr() as *mut f32).add(i) = v; } }
fn out(g: &Game, i: usize) -> f32 { unsafe { *g.out_ptr().add(i) } }
fn events(g: &mut Game) -> Vec<[f32; EV_REC]> {
    let e = unsafe { std::slice::from_raw_parts(g.ev_ptr(), g.ev_len()) }.chunks_exact(EV_REC).map(|r| r.try_into().unwrap()).collect();
    g.ev_clear();
    e
}
fn cmds(g: &mut Game) -> Vec<[f32; CMD_REC]> {
    let c = unsafe { std::slice::from_raw_parts(g.traffic_cmd_ptr(), g.traffic_cmd_len()) }.chunks_exact(CMD_REC).map(|r| r.try_into().unwrap()).collect();
    g.traffic_cmd_clear();
    c
}

/// the street worker's side: someone standing at (east, north)
fn street_person(g: &mut Game, at: Option<(f32, f32)>) {
    let near = unsafe { std::slice::from_raw_parts_mut(g.traffic_near_ptr(), NEAR_LEN) };
    near[0] = 0.0;
    near[1] = 0.0;
    if let Some((e, n)) = at {
        let o = NP_OFF;
        near[o..o + 12].copy_from_slice(&[11.0, 4321.0, e, n, 0.0, 0.0, e, n, 0.0, 0.0, 1.3, 0.0]);
        near[o + 12] = 1.0;
        near[o + 13] = 7.0;
        near[o + 14..o + 22].copy_from_slice(&[1.1e6, 2.2e6, 3.3e6, 4.4e6, 5.5e6, 0.0, 6.6e6, 0.1]);
        near[1] = 1.0;
    }
    g.traffic_arrive();
}

fn game(p: &Pack) {
    let clip = |n: &str| p.names.iter().position(|x| x == n).unwrap() as u32;
    let world = || {
        let mut g = Game::new();
        g.set_models(&[0.0, 4.518, 1.996, 1.449, 1.36, -1.24, 0.31, 0.745, 0.17, 0.55, -0.37, 1.0, 0.93, -1.45, 0.36, -0.8, 0.93, 1.379, 0.76]);
        g.chunk_begin(1, 0.0, 0.0, true);
        let n = 65usize;
        g.chunk_heightfield(n as u32, n as u32, 7.8125, -250.0, 250.0, &vec![0.0; n * n]);
        g.chunk_end();
        g.set_anim(&p.halves, p.frames as u32, p.skeletons as u32, &p.heads, &p.clips);
        g.set_gaits(clip("idle"), clip("walk"), clip("jog"), clip("run"), clip("runFast"));
        g.set_rage(&p.meta);
        g.set_seat_pose(&p.seat);
        g.set_skeletons(&[0; 16]);
        g
    };
    // the player's car east along north = 0 at 30 km/h; someone of the game's 2 m north of its line (a metre off its
    // side), and someone of the street's 2 m south
    let mut g = world();
    let other = g.char_spawn(0, 0, 25.0, 0.0, -2.0, 0.0);
    let me = g.vehicle_spawn(0, 0.0, 0.0, 0.0, std::f32::consts::FRAC_PI_2);
    g.player_spawn(-20.0, 0.0, 30.0, 0.0);
    g.enter_vehicle(me, true);
    let (mut seen_game, mut seen_street, mut taken, mut given, mut seated) = (None, None, -1i32, None, None::<(f32, f32)>);
    let mut startled_at = 0.0;
    for k in 0..(14.0 * 120.0) as usize {
        if k % 6 == 0 { street_person(&mut g, if taken < 0 { Some((40.0, -2.0)) } else { None }); }
        let sp = g.vehicle_speed(me) * 3.6;
        set(&mut g, IN_THROTTLE, if sp < 30.0 && k < 1100 { 1.0 } else { 0.0 });
        set(&mut g, IN_BRAKE, if k >= 1100 { 1.0 } else { 0.0 });
        if k % 120 == 0 && k <= 1200 { g.vehicle_pos(me); print!("[{:.0} s: {:.1} m, {:.0} km/h] ", k as f32 * DT, g.scratch(0), sp); }
        if k == 1201 { println!(); }
        g.step(k % 2 == 0);
        g.write();
        if k == 300 {
            // the player at the wheel as a person in their seat (state 3), its hips where the seat is
            for i in 0..out(&g, S_NCHR) as usize {
                let o = CHR_OFF + i * CHR_REC;
                if out(&g, o + 6) == 3.0 { seated = Some((out(&g, o + 1), out(&g, o + 3))); }
            }
        }
        for e in events(&mut g) {
            if e[0] == EV_NEARMISS {
                if e[1] as i32 == other { seen_game = Some((k as f32 * DT, e[3] * 3.6, e[7])); } else {
                    seen_street = Some((k as f32 * DT, e[3] * 3.6, e[7]));
                    taken = e[1] as i32;
                    g.char_gesture(taken, clip("startle"), 0.0, e[4] as f64, e[5] as f64, e[6] as f64, true, false);
                    startled_at = k as f32 * DT;
                }
            }
        }
        for c in cmds(&mut g) {
            if c[0] == CMD_GIVE_PERSON { given = Some((k as f32 * DT, c[3], c[4])); }
        }
    }
    println!("game: a near miss for someone of the game's {:?} (s, km/h, gap m); someone of the street's {:?}, taken into slot {taken}, startled at {startled_at:.2} s, handed back {:?} (s, east, north: they stood at 40, -2)",
        seen_game, seen_street, given);
    println!("game: the player at the wheel written as a person in their seat: {:?} (hips' height m, yaw rad)", seated);
    // the player on foot walking into someone standing, twice
    let mut g = world();
    g.player_spawn(0.0, 0.0, 0.0, std::f32::consts::FRAC_PI_2);
    g.step(true);
    // (forward is the follow camera's view along the ground: someone stands 3 m along it)
    g.camera_forward();
    let (fx, fz) = (g.scratch(0), g.scratch(2));
    let l = (fx * fx + fz * fz).sqrt();
    g.char_spawn(0, 0, 3.0 * fx / l, 0.0, 3.0 * fz / l, 0.0);
    let mut bumps = Vec::new();
    for k in 0..(4.0 * 120.0) as usize {
        set(&mut g, IN_MOVE_Y, 1.0);
        g.step(k % 2 == 0);
        for e in events(&mut g) {
            if e[0] == EV_BUMP { bumps.push((k as f32 * DT, e[1] as i32, e[2] as i32, e[3])); }
        }
    }
    println!("game: the player walking into someone: bumps {:?} (s, who, by, m/s)", bumps);
    // they argue at the player (aimed at where the player stands), and the player walks off: the argument ends once the
    // player is LEAVE (5 m) away, not when its 10 s run out
    {
        let mut g = world();
        g.player_spawn(0.0, 0.0, 0.0, std::f32::consts::FRAC_PI_2);
        g.step(true);
        g.camera_forward();
        let (fx, fz) = (g.scratch(0), g.scratch(2));
        let l = (fx * fx + fz * fz).sqrt();
        let who = g.char_spawn(0, 0, 1.5 * fx / l, 0.0, 1.5 * fz / l, 0.0);
        for k in 0..60 { g.step(k % 2 == 0); }
        let me = g.player_char();
        g.char_pos(me);
        g.char_gesture(who, clip("rageArgue"), 10.0, g.scratch(0), g.scratch(1), g.scratch(2), true, false);
        let mut ended = None;
        for k in 0..(8.0 * 120.0) as usize {
            set(&mut g, IN_MOVE_Y, if k > 120 { -1.0 } else { 0.0 });
            g.step(k % 2 == 0);
            if ended.is_none() && !g.char_gesturing(who) {
                g.char_pos(me);
                let (mx, mz) = (g.scratch(0), g.scratch(2));
                g.char_pos(who);
                let d = ((mx - g.scratch(0)).powi(2) + (mz - g.scratch(2)).powi(2)).sqrt();
                ended = Some((k as f32 * DT, d));
            }
        }
        println!("game: arguing at the player, who walks away after 1 s: ended at {:?} (s, m apart)", ended);
    }
    // the worst case: every people slot taken (the player and seven more), the seven arguing, against none arguing
    let cost = |rage: bool| {
        let mut g = world();
        g.player_spawn(0.0, 0.0, 0.0, 0.0);
        let mut who = Vec::new();
        for k in 0..7 {
            who.push(g.char_spawn(0, 0, 3.0 + k as f64 * 1.5, 0.0, 4.0, 0.0));
        }
        for _ in 0..120 { g.step(true); }
        if rage {
            for &w in &who { g.char_gesture(w, clip("rageArgue"), 30.0, 0.0, 0.0, 0.0, true, false); }
        }
        let t = Instant::now();
        for k in 0..1200 { g.step(k % 2 == 0); g.write(); }
        t.elapsed().as_secs_f64() * 1e3 / 1200.0
    };
    let (off, on) = (cost(false), cost(true));
    let (off2, on2) = (cost(false), cost(true));
    println!("cost: a step and a snapshot with 8 people, 7 of them arguing: {:.3} / {:.3} ms; none arguing: {:.3} / {:.3} ms", on, on2, off, off2);
}
