// A native test of a person on their feet against what the city puts in their way (Kobina, 25 Oct 2026: "trying to
// climb the side walk from the pavement barely works, the curb is always an obstacle which doesn't happen in real
// life", "jumping doesn't work; no crawling either", "hill climbing physics and animation. when I'm climbing a steep hill
// humans use their hands as aid"), with the real clips (public/data/v1/npc):
//   - kerbs of 10 to 30 cm, square to the way they walk and at 30 degrees to it, walked and run at: whether they get
//     up, how long it takes, how fast they went on;
//   - slopes of 15 to 55 degrees walked up: the speed, how far up, whether the hands came down;
//   - a jump standing and running: how high, how long in the air, how far.
// `cargo run --release --example climb`
use accra_phys::anim::{Anim, HAND_L, HAND_R, HIPS};
use accra_phys::character::{Character, Gaits, Moves};
use accra_phys::world::{groups, Phys, DT, G_ALL, G_GROUND};
use rapier3d::prelude::*;

mod pack;

pub fn load() -> (Anim, Gaits) {
    let p = pack::pack();
    let leap = |n: &str| p.find(n).map(|c| (c, p.air(n)[0], p.air(n)[1]));
    let moves = Moves {
        shoved: None,
        up_back: p.find("getUpBack"),
        up_front: p.find("getUpFront"),
        jump: leap("jump"),
        run_jump: leap("runJump"),
        falling: p.find("falling"),
        landing: p.find("landing"),
        crawl: p.find("crawl"),
        scramble: p.find("scramble"),
        ..Moves::default()
    };
    let gaits = Gaits { idle: p.at("idle"), moving: [p.at("walk"), p.at("jog"), p.at("run"), p.at("runFast")], moves };
    (p.anim(), gaits)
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
