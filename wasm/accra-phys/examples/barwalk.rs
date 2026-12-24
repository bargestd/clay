// The beaches' bars walked in the physics (22 Dec 2026): the way in, the counter, behind it, the kitchen, up the stair, the
// balcony and the upper room, over each bar's own collision as the game sorts it (floors with their inner edges fixed and
// turned to face up, walls plain) and the terrain, at a walk, a jog and a run and a little to either side of the way. It is
// the game's character, but no page: nothing of the stands, people or streets. What it was written for: Anchor House's ramp,
// as ground, caught the player at the floor's edge in about half of all walks.
//   tools/look/beachcheck.py --walks=<walks.json>, tools/look/beachsolids.py <walks.json> <folder>, then
//   cargo run --release --example barwalk -- <folder> [bar ...]
#[path = "climb.rs"]
#[allow(dead_code)]
mod climb;
use accra_phys::character::Character;
use accra_phys::world::{groups, Phys, DT, G_ALL, G_BUILDING, G_GROUND};
use rapier3d::prelude::*;

fn read(p: &str) -> Vec<f32> {
    std::fs::read(p).unwrap().chunks_exact(4).map(|b| f32::from_le_bytes([b[0], b[1], b[2], b[3]])).collect()
}

fn main() {
    let a: Vec<String> = std::env::args().skip(1).collect();
    let mut bars: Vec<String> = std::fs::read_dir(&a[0]).unwrap().filter_map(|e| e.unwrap().file_name().to_str()?.strip_suffix("-w.f32").map(String::from)).collect();
    bars.sort();
    if a.len() > 1 { bars.retain(|b| a[1..].contains(b)); }
    let (anim, gaits) = climb::load();
    let (mut ok, mut bad) = (0, 0);
    for b in &bars {
        let mesh = |k: &str| -> Vec<Vector> { read(&format!("{}/{b}-{k}.f32", a[0])).chunks_exact(3).map(|p| Vector::new(p[0], p[1], p[2])).collect() };
        let (mut floor, wall, land) = (mesh("g"), mesh("s"), mesh("t"));
        floor.extend(land);
        let tris = |v: &[Vector]| -> Vec<[u32; 3]> { (0..v.len() as u32 / 3).map(|i| [i * 3, i * 3 + 1, i * 3 + 2]).collect() };
        let mut ft = tris(&floor);
        accra_phys::statics::orient_up(&floor, &mut ft);
        let ground = ColliderBuilder::trimesh_with_flags(floor, ft, TriMeshFlags::FIX_INTERNAL_EDGES).unwrap().friction(1.0).collision_groups(groups(G_GROUND, G_ALL)).build();
        let solid = ColliderBuilder::trimesh_with_flags(wall.clone(), tris(&wall), TriMeshFlags::empty()).unwrap().friction(0.6).collision_groups(groups(G_BUILDING, G_ALL)).build();
        let way = read(&format!("{}/{b}-w.f32", a[0]));
        let all: Vec<(Vector, bool)> = way.chunks_exact(4).map(|p| (Vector::new(p[0], p[1], p[2]), p[3] > 0.5)).collect();
        let pts: Vec<(Vector, bool)> = all.iter().enumerate().filter(|(i, p)| p.1 || i % 6 == 0).map(|(_, p)| *p).collect();
        let (mut n, mut stops) = (0, Vec::new());
        for pace in [1.4f32, 2.9, 5.2] {
            for off in [-0.12f32, 0.0, 0.12] {
                let mut ph = Phys::new();
                ph.w.colliders.insert(ground.clone());
                ph.w.colliders.insert(solid.clone());
                let mut c = Character::new(&mut ph, 0, 0, pts[0].0 + Vector::new(off, 0.15, off), 0.0);
                let mut stopped = None;
                for (to, end) in &pts {
                    let mut t = 0.0;
                    loop {
                        let d = Vector::new(to.x + off - c.pos.x, 0.0, to.z - off - c.pos.z);
                        if d.length() < if *end { 0.3 } else { 0.4 } { break; }
                        // (slower as he nears a turn: a player does)
                        c.step(&mut ph, &anim, &gaits, d.normalize() * pace.min(1.2 + d.length() * 3.0));
                        ph.step();
                        t += DT;
                        if t > 6.0 { break; }
                    }
                    if t > 6.0 || (c.pos.y - to.y).abs() > 0.6 { stopped = Some((c.pos, *to)); break; }
                    // (he stands a moment where he was going)
                    if *end { for _ in 0..30 { c.step(&mut ph, &anim, &gaits, Vector::ZERO); ph.step(); } }
                }
                n += 1;
                if let Some(s) = stopped { stops.push((pace, off, s)); }
            }
        }
        ok += n - stops.len();
        bad += stops.len();
        println!("{} {b}: {} of {n}", if stops.is_empty() { "ok  " } else { "STOP" }, n - stops.len());
        for (pace, off, (at, to)) in stops {
            println!("     {pace} m/s, {off} aside: at {:.2}, {:.2}, {:.2} on the way to {:.2}, {:.2}, {:.2}", at.x, at.y, at.z, to.x, to.y, to.z);
        }
    }
    println!("{ok} walks went all the way, {bad} did not");
}
