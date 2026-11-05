// What a person on their feet costs a step (character.rs Character::step, the world's own step not counted): eight
// standing, and eight walking at 1.4 m/s and jogging at 2.9 across the level and over kerbs. Medians of 9 x 1,200 steps
// after one to warm up. `cargo run --release --example stepcost`
#[path = "climb.rs"]
#[allow(dead_code)]
mod climb;

use accra_phys::character::Character;
use accra_phys::world::{groups, Phys, G_ALL, G_GROUND};
use rapier3d::prelude::*;

fn main() {
    let (anim, gaits) = climb::load();
    for (name, pace, kerbs) in [("standing", 0.0f32, false), ("walking", 1.4, false), ("jogging", 2.9, false), ("jogging over kerbs", 2.9, true)] {
        let mut ph = Phys::new();
        ph.w.colliders.insert(ColliderBuilder::cuboid(5000.0, 1.0, 50.0).translation(Vector::new(0.0, -1.0, 0.0)).collision_groups(groups(G_GROUND, G_ALL)).build());
        if kerbs {
            // (a 15 cm kerb every 6 m, 3 m deep: up and down one about every second at a jog)
            for k in 0..800 {
                ph.w.colliders.insert(ColliderBuilder::cuboid(1.5, 0.075, 50.0).translation(Vector::new(4.0 + k as f32 * 6.0, 0.075, 0.0)).collision_groups(groups(G_GROUND, G_ALL)).build());
            }
        }
        let mut people: Vec<Character> = (0..8).map(|i| Character::new(&mut ph, 0, 0, Vector::new(0.0, 0.0, -14.0 + i as f32 * 4.0), std::f32::consts::FRAC_PI_2)).collect();
        ph.step();
        let want = Vector::new(pace, 0.0, 0.0);
        let mut times = Vec::new();
        for round in 0..10 {
            let mut spent = 0.0f64;
            for _ in 0..1200 {
                let t = std::time::Instant::now();
                for c in people.iter_mut() {
                    c.step(&mut ph, &anim, &gaits, want);
                    c.cut = false;
                }
                spent += t.elapsed().as_secs_f64();
                ph.step();
            }
            if round > 0 {
                times.push(spent * 1e6 / 1200.0 / 8.0);
            }
        }
        times.sort_by(|a, b| a.partial_cmp(b).unwrap());
        println!("{name:>20}: {:.2} us a person a step ({:.2} .. {:.2})", times[4], times[0], times[8]);
    }
}
