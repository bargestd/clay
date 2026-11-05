// A native test of a person on their feet against what the city puts in their way (Kobina, 25 Oct 2026: "trying to
// climb the side walk from the pavement barely works, the curb is always an obstacle which doesn't happen in real
// life", "jumping doesn't work; no crawling either", "hill climbing physics and animation. when I'm climbing a steep hill
// humans use their hands as aid"), with the real clips (public/data/v1/npc):
//   - kerbs of 10 to 30 cm, square to the way they walk and at 30 degrees to it, walked and run at: whether they get
//     up, how long it takes, how fast they went on;
//   - slopes of 15 to 55 degrees walked up: the speed, how far up, whether the hands came down;
//   - a jump standing and running: how high, how long in the air, how far.
// `cargo run --release --example climb`
use accra_phys::anim::{Anim, HAND_L, HAND_R, HIPS, NB};
use accra_phys::character::{Character, Gaits, Moves};
use accra_phys::world::{groups, Phys, DT, G_ALL, G_GROUND};
use rapier3d::prelude::*;

pub fn load() -> (Anim, Gaits) {
    let root = concat!(env!("CARGO_MANIFEST_DIR"), "/../../public/data/v1/npc/");
    let meta: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(format!("{root}people.json")).unwrap()).unwrap();
    let bin = std::fs::read(format!("{root}people.bin")).unwrap();
    let frames = meta["frames"].as_u64().unwrap() as usize;
    let skeletons = meta["skeletons"].as_u64().unwrap() as usize;
    let nb = meta["nb"].as_u64().unwrap() as usize;
    assert_eq!(nb, NB);
    let w = nb * 3 + nb * (skeletons - 1);
    let off = meta["anim"].as_u64().unwrap() as usize;
    let halves: Vec<u16> = bin[off..off + frames * w * 8].chunks_exact(2).map(|c| u16::from_le_bytes([c[0], c[1]])).collect();
    let heads: Vec<f32> = meta["bones"].as_array().unwrap().iter().flat_map(|b| b["head"].as_array().unwrap().iter().map(|x| x.as_f64().unwrap() as f32).collect::<Vec<_>>()).collect();
    let clips_json = meta["clips"].as_array().unwrap();
    let mut clips: Vec<f32> = clips_json.iter().flat_map(|c| [c["row"].as_f64().unwrap() as f32, c["len"].as_f64().unwrap() as f32, c["stride"].as_f64().unwrap() as f32]).collect();
    let name = |n: &str| clips_json.iter().position(|c| c["name"] == n).unwrap();
    // the body's moves (moves.bin: the rig's columns a frame, widened to the people's rows as the game worker does)
    let mj: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(format!("{root}moves.json")).unwrap()).unwrap();
    let mb = std::fs::read(format!("{root}moves.bin")).unwrap();
    let mc = mj["clips"].as_array().unwrap();
    let extra = mc.iter().map(|c| c["row"].as_u64().unwrap() + c["len"].as_u64().unwrap()).max().unwrap() as usize;
    let mut all = halves.clone();
    all.resize((frames + extra) * w * 4, 0);
    let rig = nb * 12;
    for f in 0..extra {
        for k in 0..rig {
            all[(frames + f) * w * 4 + k] = u16::from_le_bytes([mb[(f * rig + k) * 2], mb[(f * rig + k) * 2 + 1]]);
        }
    }
    let first = clips_json.len();
    for c in mc {
        clips.extend_from_slice(&[(c["row"].as_u64().unwrap() as usize + frames) as f32, c["len"].as_f64().unwrap() as f32, c["stride"].as_f64().unwrap() as f32]);
    }
    let anim = Anim::new(&all, frames + extra, skeletons, &heads, &clips);
    let mv = |n: &str| mc.iter().position(|c| c["name"] == n).map(|i| first + i);
    let air = |n: &str| mc.iter().find(|c| c["name"] == n).map(|c| {
        let (a, len) = (c["air"].as_array().unwrap(), c["len"].as_f64().unwrap() as f32);
        (a[0].as_f64().unwrap() as f32 / len, a[1].as_f64().unwrap() as f32 / len)
    }).unwrap();
    let moves = Moves {
        shoved: None,
        up_back: mv("getUpBack"),
        up_front: mv("getUpFront"),
        jump: mv("jump").map(|c| (c, air("jump").0, air("jump").1)),
        run_jump: mv("runJump").map(|c| (c, air("runJump").0, air("runJump").1)),
        falling: mv("falling"),
        landing: mv("landing"),
        crawl: mv("crawl"),
        scramble: mv("scramble"),
        ..Moves::default()
    };
    let gaits = Gaits { idle: name("idle"), moving: [name("walk"), name("jog"), name("run"), name("runFast")], moves };
    (anim, gaits)
}

fn ground() -> Phys {
    let mut ph = Phys::new();
    ph.w.colliders.insert(ColliderBuilder::cuboid(500.0, 1.0, 500.0).translation(Vector::new(0.0, -1.0, 0.0)).friction(1.0).collision_groups(groups(G_GROUND, G_ALL)).build());
    ph
}

fn main() {
    let (anim, gaits) = load();
    println!("kerbs (a block from 3 m on, 20 m deep), walked into from standing 1 m short:");
    println!("{:>6} {:>8} {:>9} | {:>8} {:>8} {:>10}", "high", "angle", "pace m/s", "up at s", "on top", "after 4 s");
    for h in [0.1f32, 0.15, 0.2, 0.25, 0.3] {
        for angle in [0.0f32, 30.0] {
            for pace in [1.4f32, 2.9, 5.2] {
                let mut ph = ground();
                let rot = Rotation::from_rotation_y(angle.to_radians());
                ph.w.colliders.insert(ColliderBuilder::cuboid(10.0, h * 0.5, 10.0).position(Pose::from_parts(Vector::new(3.0 + 10.0 / angle.to_radians().cos(), h * 0.5, 0.0), rot)).friction(1.0).collision_groups(groups(G_GROUND, G_ALL)).build());
                let mut c = Character::new(&mut ph, 0, 0, Vector::new(2.0, 0.0, 0.0), std::f32::consts::FRAC_PI_2);
                let mut up = None;
                let dbg = std::env::var("KDBG").ok() == Some(format!("{h}-{angle}-{pace}"));
                for k in 0..(4.0 / DT) as usize {
                    c.step(&mut ph, &anim, &gaits, Vector::new(pace, 0.0, 0.0));
                    ph.step();
                    if dbg && k % 6 == 0 && k < 200 { println!("    {:.2}s x {:.3} y {:.3} z {:.3} g {} v {:.2},{:.2}", k as f32 * DT, c.pos.x, c.pos.y, c.pos.z, c.grounded, c.vel.x, c.vel.z); }
                    if up.is_none() && c.pos.y > h - 0.03 { up = Some(k as f32 * DT); }
                }
                println!("{:>5.2}m {:>6.0}° {:>9.1} | {:>8} {:>8} {:>8.1} m", h, angle, pace, up.map(|t| format!("{t:.2}")).unwrap_or("never".into()),
                    c.pos.y > h - 0.03, c.pos.x - 2.0);
            }
        }
    }
    println!("slopes walked up (a ramp from 2 m on), 5 s at 2.9 m/s asked:");
    for deg in [15.0f32, 25.0, 35.0, 45.0, 55.0] {
        let mut ph = ground();
        let a = deg.to_radians();
        ph.w.colliders.insert(ColliderBuilder::cuboid(30.0, 0.5, 10.0).position(Pose::from_parts(Vector::new(2.0 + 30.0 * a.cos(), 30.0 * a.sin() - 0.5 * a.cos(), 0.0), Rotation::from_rotation_z(a))).friction(1.0).collision_groups(groups(G_GROUND, G_ALL)).build());
        let mut c = Character::new(&mut ph, 0, 0, Vector::new(1.0, 0.0, 0.0), std::f32::consts::FRAC_PI_2);
        // (how near the slope the lower hand comes, over the last 2 s: its height over the slope's surface beneath it)
        let mut near = f32::MAX;
        for k in 0..(5.0 / DT) as usize {
            c.step(&mut ph, &anim, &gaits, Vector::new(2.9, 0.0, 0.0));
            ph.step();
            if k as f32 * DT > 3.0 {
                for h in [HAND_L, HAND_R] {
                    let w = c.root + Rotation::from_rotation_y(c.yaw) * c.pose.pos[h];
                    // (the ramp's top runs up from x = 2 - 0.5 sin a: the box is placed by its middle, half a metre under it)
                    let surf = ((w.x - 2.0 + 0.5 * a.sin()).max(0.0)) * a.tan();
                    near = near.min(w.y - surf);
                }
            }
        }
        println!("  {deg:>3.0}°: {:.1} m up the slope, {:.1} m up, grounded {}, the lower hand {:.2} m over the slope at its nearest", (c.pos.x - 2.0) / a.cos(), c.pos.y, c.grounded, near);
    }
    println!("jumps on the level, from standing and from a run (5.2 m/s):");
    for pace in [0.0f32, 5.2] {
        let mut ph = ground();
        let mut c = Character::new(&mut ph, 0, 0, Vector::ZERO, std::f32::consts::FRAC_PI_2);
        for _ in 0..120 { c.step(&mut ph, &anim, &gaits, Vector::new(pace, 0.0, 0.0)); ph.step(); }
        let x0 = c.pos.x;
        let ok = c.jump(&gaits);
        let (mut top, mut t_air, mut landed) = (0.0f32, 0.0f32, None);
        for k in 0..240 {
            c.step(&mut ph, &anim, &gaits, Vector::new(pace, 0.0, 0.0));
            ph.step();
            top = top.max(c.pos.y);
            if !c.grounded { t_air = k as f32 * DT; } else if landed.is_none() && k > 5 { landed = Some(c.pos.x - x0); }
        }
        println!("  at {pace:.1} m/s: jumped {ok}, {top:.2} m up, {t_air:.2} s in the air, {:.2} m along", landed.unwrap_or(f32::NAN));
    }
    println!("a jump onto a 0.6 m wall's top, running at it (2.9 m/s), jumping 1 m short:");
    {
        let mut ph = ground();
        ph.w.colliders.insert(ColliderBuilder::cuboid(5.0, 0.3, 5.0).translation(Vector::new(8.0, 0.3, 0.0)).friction(1.0).collision_groups(groups(G_GROUND, G_ALL)).build());
        let mut c = Character::new(&mut ph, 0, 0, Vector::ZERO, std::f32::consts::FRAC_PI_2);
        let mut jumped = false;
        for _ in 0..360 {
            if !jumped && c.pos.x > 2.0 { jumped = c.jump(&gaits); }
            c.step(&mut ph, &anim, &gaits, Vector::new(2.9, 0.0, 0.0));
            ph.step();
        }
        println!("  jumped {jumped}; now at x {:.1}, y {:.2} (on top: {})", c.pos.x, c.pos.y, c.pos.y > 0.55);
    }
    println!("crawling (Ctrl) on the level, 4 s: ");
    {
        let mut ph = ground();
        let mut c = Character::new(&mut ph, 0, 0, Vector::ZERO, std::f32::consts::FRAC_PI_2);
        c.crawl = true;
        let mut hip = 0.0f32;
        for _ in 0..480 { c.step(&mut ph, &anim, &gaits, Vector::new(2.9, 0.0, 0.0)); ph.step(); hip = c.pose.pos[HIPS].y; }
        println!("  {:.1} m, hips at {:.2} m", c.pos.x, hip);
    }
}
