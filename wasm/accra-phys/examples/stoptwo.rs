// A native test of the stop on two wheels (Kobina, 5 Nov 2026: "it takes 6 seconds to come to zero even from 50km/h"):
// the okada and a bicycle at speed, S held, ridden, on the flat: how long to a stop (to 0.3 m/s).
// `cargo run --release --example stoptwo`
use accra_phys::vehicle::{Drive, Vehicle};
use accra_phys::world::{groups, Phys, DT, G_ALL, G_GROUND};
use rapier3d::prelude::*;

fn main() {
    // okada (role 7) and a bicycle (role 8): their sizes as drive.rs and bike.rs make them
    for (role, kmh, len, wid, hgt, af, ar, r) in [(7u32, 50.0f32, 1.95, 0.75, 1.1, 0.65, -0.62, 0.3), (8, 25.0, 1.75, 0.6, 1.1, 0.55, -0.5, 0.34)] {
        let mut ph = Phys::new();
        ph.w.colliders.insert(ColliderBuilder::cuboid(3000.0, 1.0, 3000.0).translation(Vector::new(0.0, -1.0, 0.0)).friction(1.0).collision_groups(groups(G_GROUND, G_ALL)).build());
        let mut v = Vehicle::new(&mut ph, 0, role, len, wid, hgt, af, ar, r, 0.0, Vector::new(0.0, 0.3, 0.0), 0.0, None);
        v.ridden = true;
        let mut k = 0;
        while v.speed * 3.6 < kmh && k < 120 * 40 {
            v.drive = Drive { throttle: 1.0, ..Drive::default() };
            v.step(&mut ph);
            ph.step();
            k += 1;
        }
        let v0 = v.speed;
        let mut t = 0.0;
        while v.speed > 0.3 && t < 15.0 {
            v.drive = Drive { brake: 1.0, ..Drive::default() };
            v.step(&mut ph);
            ph.step();
            t += DT;
        }
        println!("role {role}: from {:.0} km/h, S held: {}{t:.2} s, fallen {}", v0 * 3.6, if v.speed > 0.3 { "not stopped in " } else { "" }, v.fallen);
    }
}
