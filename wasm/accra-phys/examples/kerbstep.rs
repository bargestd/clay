// How a person is drawn going up and down a kerb (Kobina, 30 Oct 2026: "climbing a curb is still a jump, instead of a
// step climb movement"). The capsule's own step-up is examples/climb.rs; this is what is drawn over it: the root (the
// hips go with it) and each ankle against the ground under it, every step, walked, jogged and sprinted at kerbs of 10 to
// 30 cm, square and at 30 degrees, up from the road and down off the kerb's far side.
//   - rise: how long the drawn root takes from 10 % to 90 % of the step (a hop is about 0.1 s; a step is a stride);
//   - peak: the root's fastest climb or drop (m/s);
//   - sunk: the deepest the lower ankle went into the ground under its sole (the highest from heel to toe), below its
//     standing height, past what the clip does on the level at that pace (m);
//   - float: the highest the lower foot went over the ground under its sole, past the clip's own on the level (m);
//   - air: whether the falling clip was played (the body more than 0.15 s off the ground).
// `cargo run --release --example kerbstep [-- trace=0.2-0-2.9]`
#[path = "climb.rs"]
#[allow(dead_code)]
mod climb;

use accra_phys::anim::{FOOT_L, FOOT_R};
use accra_phys::character::Character;
use accra_phys::world::{groups, Phys, DT, G_ALL, G_GROUND};
use rapier3d::prelude::*;

fn main() {
    let (anim, gaits) = climb::load();
    let trace = std::env::args().find_map(|a| a.strip_prefix("trace=").map(str::to_string));
    // (the ankles' height standing still, over the ground: the idle's first frame)
    let rest = {
        let mut ph = Phys::new();
        ph.w.colliders.insert(ColliderBuilder::cuboid(50.0, 1.0, 50.0).translation(Vector::new(0.0, -1.0, 0.0)).collision_groups(groups(G_GROUND, G_ALL)).build());
        let mut c = Character::new(&mut ph, 0, 0, Vector::ZERO, 0.0);
        for _ in 0..60 {
            c.step(&mut ph, &anim, &gaits, Vector::ZERO);
            ph.step();
        }
        let t = Rotation::from_rotation_y(c.yaw);
        ((c.root + t * c.pose.pos[FOOT_L]).y + (c.root + t * c.pose.pos[FOOT_R]).y) * 0.5
    };
    println!("ankles standing: {rest:.3} m over the ground");
    println!("{:>5} {:>4} {:>4} {:>4} | {:>6} {:>6} {:>6} {:>6} {:>4}", "high", "deg", "pace", "way", "rise s", "peak", "sunk", "float", "air");
    let (mut worst_peak, mut worst_sunk, mut worst_float) = (0.0f32, 0.0f32, 0.0f32);
    let mut base = [(0.0f32, 0.0f32); 3];
    // (on the level, what the clips themselves do at each pace: their flight and their own sinking are not the kerb's)
    for h in [0.0f32, 0.1, 0.15, 0.2, 0.25, 0.3] {
        for angle in [0.0f32, 30.0] {
            for pace in [1.4f32, 2.9, 5.2] {
                let mut ph = Phys::new();
                ph.w.colliders.insert(ColliderBuilder::cuboid(500.0, 1.0, 500.0).translation(Vector::new(0.0, -1.0, 0.0)).friction(1.0).collision_groups(groups(G_GROUND, G_ALL)).build());
                // a raised block 3 m deep from 3 m on: up its near edge, down its far one
                let rot = Rotation::from_rotation_y(angle.to_radians());
                let deep = 3.0;
                if h > 0.0 { ph.w.colliders.insert(ColliderBuilder::cuboid(deep * 0.5, h * 0.5, 10.0).position(Pose::from_parts(Vector::new(3.0 + deep * 0.5 / angle.to_radians().cos(), h * 0.5, 0.0), rot)).friction(1.0).collision_groups(groups(G_GROUND, G_ALL)).build()); }
                let mut c = Character::new(&mut ph, 0, 0, Vector::new(1.0, 0.0, 0.0), std::f32::consts::FRAC_PI_2);
                let key = format!("{h}-{angle}-{pace}");
                let tr = trace.as_deref() == Some(key.as_str());
                let filter = QueryFilter::default().groups(groups(G_ALL, G_GROUND));
                let ground = |ph: &Phys, p: Vector| ph.w.cast_ray(&Ray::new(Vector::new(p.x, 2.0, p.z), -Vector::Y), 4.0, true, filter).map(|(_, t)| 2.0 - t).unwrap_or(0.0);
                // (per way: when the root passed 10 % and 90 % of the step, its fastest move, the worst sinking and floating)
                let mut way = [(None::<f32>, None::<f32>, 0.0f32, 0.0f32, 0.0f32, false); 2];
                let mut last_root = c.root.y;
                let mut air = 0.0f32;
                let secs = 1.5 + (2.0 + deep + 3.0) / pace;
                for k in 0..(secs / DT) as usize {
                    c.step(&mut ph, &anim, &gaits, Vector::new(pace, 0.0, 0.0));
                    ph.step();
                    // (the snapshot clears a cut once it has it: lib.rs write)
                    c.cut = false;
                    let t = k as f32 * DT;
                    if k < 30 {
                        last_root = c.root.y;
                        continue;
                    }
                    // (which edge it is at: the first half of the block's depth, up; past it, down)
                    let along = c.pos.x - 3.0;
                    let w = if along < deep * 0.5 { 0 } else { 1 };
                    let rv = (c.root.y - last_root) / DT;
                    last_root = c.root.y;
                    air = if c.grounded { 0.0 } else { air + DT };
                    let turn = Rotation::from_rotation_y(c.yaw);
                    let mut lo = f32::MAX;
                    let mut gs = [0.0f32; 2];
                    let mut ys = [0.0f32; 2];
                    let fwd = turn * Vector::Z;
                    for (i, f) in [FOOT_L, FOOT_R].into_iter().enumerate() {
                        let p = c.root + turn * c.pose.pos[f];
                        // (the highest ground under the sole, heel to toe: a foot may stand on a kerb's edge)
                        let g = ground(&ph, p).max(ground(&ph, p + fwd * 0.12)).max(ground(&ph, p - fwd * 0.06));
                        gs[i] = g;
                        ys[i] = p.y;
                        lo = lo.min(p.y - g - rest);
                    }
                    let e = &mut way[w];
                    let frac = if h == 0.0 { 0.0 } else if w == 0 { c.root.y / h } else { 1.0 - c.root.y / h };
                    if e.0.is_none() && frac > 0.1 { e.0 = Some(t); }
                    if e.1.is_none() && frac > 0.9 { e.1 = Some(t); }
                    e.2 = if rv.abs() > e.2.abs() { rv } else { e.2 };
                    // (the lower foot is the one standing: it should be on the ground, neither in it nor over it)
                    e.3 = e.3.min(lo);
                    e.4 = e.4.max(lo);
                    e.5 |= air > 0.15;
                    if tr {
                        println!("  {t:.3} x {:.2} pos {:.3} root {:.3} rv {rv:+.2} | L {:.3} over {:.3} | R {:.3} over {:.3} | g {}", c.pos.x, c.pos.y, c.root.y, ys[0], gs[0], ys[1], gs[1], c.grounded);
                    }
                }
                if h == 0.0 {
                    if angle == 0.0 {
                        let k = [1.4f32, 2.9, 5.2].iter().position(|&p| p == pace).unwrap();
                        base[k] = (way[0].3.min(way[1].3), way[0].4.max(way[1].4));
                        println!("{:>4.2}m {:>4.0} {:>4.1} {:>4} | {:>6} {:>+6.2} {:>6.3} {:>6.3} {:>4}  (the level: the clips' own)", h, angle, pace, "-", "-", way[0].2.abs().max(way[1].2.abs()), -base[k].0.min(0.0), base[k].1.max(0.0), way[0].5 | way[1].5);
                    }
                    continue;
                }
                let b = base[[1.4f32, 2.9, 5.2].iter().position(|&p| p == pace).unwrap()];
                for e in way.iter_mut() {
                    e.3 -= b.0.min(0.0);
                    e.4 -= b.1.max(0.0);
                }
                for (w, e) in way.iter().enumerate() {
                    let rise = match (e.0, e.1) { (Some(a), Some(b)) => format!("{:.2}", b - a), _ => "-".into() };
                    println!("{:>4.2}m {:>4.0} {:>4.1} {:>4} | {:>6} {:>+6.2} {:>6.3} {:>6.3} {:>4}", h, angle, pace, if w == 0 { "up" } else { "down" }, rise, e.2, -e.3.min(0.0), e.4.max(0.0), e.5);
                    worst_peak = worst_peak.max(e.2.abs());
                    worst_sunk = worst_sunk.max(-e.3);
                    worst_float = worst_float.max(e.4);
                }
            }
        }
    }
    println!("worst: peak {worst_peak:.2} m/s, sunk {worst_sunk:.3} m, float {worst_float:.3} m");
}
