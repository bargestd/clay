// A kerb as the city and the playground make one, a triangle mesh (the ground's kind, its inner edges fixed) over a
// heightfield, walked up: whether the person stays on the ground on top of it (Kobina, 30 Oct 2026: "climbing a curb
// is still a jump"; in the playground a walker on a kerb's pavement played the falling clip and crawled along at
// 0.3 m/s). Wound inwards and outwards, put in as statics.rs puts a ground mesh in (turned to face up), or as given
// (`raw`). `cargo run --release --example kerbmesh [-- trace] [raw]`
#[path = "climb.rs"]
#[allow(dead_code)]
mod climb;

use accra_phys::character::Character;
use accra_phys::world::{groups, Phys, DT, G_ALL, G_GROUND};
use rapier3d::prelude::*;

fn main() {
    let (anim, gaits) = climb::load();
    let trace = std::env::args().any(|a| a == "trace");
    let raw = std::env::args().any(|a| a == "raw");
    // (wound as the playground winds it, its faces inward, and outward)
    for out in [false, true] {
    println!("faces {}:", if out { "outward" } else { "inward (the playground's)" });
    for h in [0.1f32, 0.2, 0.3] {
        for pace in [1.4f32, 2.9, 5.2] {
            let mut ph = Phys::new();
            ph.w.colliders.insert(ColliderBuilder::cuboid(500.0, 1.0, 500.0).translation(Vector::new(0.0, -1.0, 0.0)).friction(1.0).collision_groups(groups(G_GROUND, G_ALL)).build());
            // (the playground's prism: along x from -6 to 6, the kerb's face at z = 0, its pavement 6 m deep to z = -6)
            let prof = [(0.0f32, 0.0f32), (0.0, h), (-6.0, h), (-6.0, 0.0)];
            let mut v = Vec::new();
            for x in [-6.0f32, 6.0] { for (z, y) in prof { v.push(Vector::new(x, y, z)); } }
            let n = prof.len() as u32;
            let mut t: Vec<[u32; 3]> = Vec::new();
            for k in 1..n - 1 { t.push([0, k + 1, k]); t.push([n, n + k, n + k + 1]); }
            for k in 0..n { let (a, b) = (k, (k + 1) % n); t.push([a, b, n + b]); t.push([a, n + b, n + a]); }
            if out { for x in t.iter_mut() { x.swap(1, 2); } }
            // (as statics.rs puts a ground mesh in: turned to face up first, unless `raw`)
            if !raw { accra_phys::statics::orient_up(&v, &mut t); }
            let c = ColliderBuilder::trimesh_with_flags(v, t, TriMeshFlags::FIX_INTERNAL_EDGES).unwrap().friction(1.0).collision_groups(groups(G_GROUND, G_ALL)).build();
            ph.w.colliders.insert(c);
            let mut c = Character::new(&mut ph, 0, 0, Vector::new(0.0, 0.0, 2.0), std::f32::consts::PI);
            let (mut air_max, mut air_t, mut up_at) = (0.0f32, 0.0f32, None);
            let mut air = 0.0f32;
            for k in 0..(4.0 / DT) as usize {
                c.step(&mut ph, &anim, &gaits, Vector::new(0.0, 0.0, -pace));
                ph.step();
                c.cut = false;
                if c.pos.y > h - 0.03 && up_at.is_none() { up_at = Some(k as f32 * DT); }
                air = if c.grounded { 0.0 } else { air + DT };
                if up_at.is_some() { air_max = air_max.max(air); if !c.grounded { air_t += DT; } }
                if trace && h == 0.2 && pace == 1.4 && k % 6 == 0 { println!("  {:.2} z {:.2} y {:.3} g {} vz {:.2}", k as f32 * DT, c.pos.z, c.pos.y, c.grounded, c.vel.z); }
            }
            println!("{h:.1} m at {pace:.1} m/s: up at {}, then off the ground {air_t:.2} s in all, {air_max:.2} s at once; on at z {:.1}",
                up_at.map(|t| format!("{t:.2} s")).unwrap_or("never".into()), c.pos.z);
        }
    }
    }
}
