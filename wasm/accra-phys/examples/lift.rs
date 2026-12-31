// A person in a lift (Chale City Mall's, 30 Dec 2026: once its doors had closed behind them the player could not move): the mall's own baked solids round its
// shaft, the cabin and its doors as movers, walked in, doors shut, carried up, walked out. The solids: two files of triangles, nine f32 each (floor.f32, wall.f32).
// `cargo run --release --example lift -- <folder>`
use accra_phys::character::Character;
use accra_phys::movers::Movers;
use accra_phys::world::{groups, Phys, DT, G_ALL, G_BUILDING, G_GROUND};
use rapier3d::prelude::*;
#[path = "climb.rs"]
#[allow(dead_code)]
mod climb;

const S: f64 = std::f64::consts::FRAC_1_SQRT_2;
/// along the way in and across it, as the mall counts, to east and north
fn en(t: f64, v: f64) -> (f64, f64) { ((t - v) * S, (t + v) * S) }
fn told(at: f64, v: f64, low: bool, high: bool, car: bool) -> Vec<f64> {
    let mut o = vec![]; let mut put = |t: f64, z: f64, h: [f64; 3], v: f64, k: f64| { let p = en(t, -11.75); o.extend([p.0, p.1, z, h[0], h[1], h[2], 2.356194490192345, v, k]); };
    put(-3.484, at + 0.0125 - 0.06, [1.018, 0.06, 1.03], v, 2.0);
    for (t, z, v, shut) in [(-4.532, -0.86, 0.0, low), (-4.532, 4.7, 0.0, high), (-4.499, at, v, car)] { put(t, z + 1.05, [0.61, 1.05, 0.02], v, if shut { 1.0 } else { 0.0 }); }
    o
}
fn main() {
    let dir = std::env::args().nth(1).expect("the folder of floor.f32 and wall.f32"); let (anim, gaits) = climb::load(); let mut ph = Phys::new(); let mut m = Movers::default();
    for (f, g) in [("floor", G_GROUND), ("wall", G_BUILDING)] {
        let b = std::fs::read(format!("{dir}/{f}.f32")).unwrap(); let v: Vec<f32> = b.chunks_exact(4).map(|c| f32::from_le_bytes(c.try_into().unwrap())).collect();
        let p: Vec<Vector> = v.chunks_exact(3).map(|c| { let q = ph.to_phys(c[0] as f64, -c[2] as f64, c[1] as f64); Vector::new(q.x, q.y, q.z) }).collect(); let i: Vec<[u32; 3]> = (0..p.len() as u32 / 3).map(|k| [3 * k, 3 * k + 1, 3 * k + 2]).collect();
        ph.w.colliders.insert(ColliderBuilder::trimesh_with_flags(p, i, TriMeshFlags::FIX_INTERNAL_EDGES).unwrap().friction(0.9).collision_groups(groups(g, G_ALL)).build());
    }
    let at = |ph: &Phys, t: f64, v: f64, z: f64| { let (e, n) = en(t, v); ph.to_phys(e, n, z) };
    let from = at(&ph, -6.2, -11.75, -0.8); let mut c = vec![Some(Character::new(&mut ph, 0, 0, from, 0.0))]; let o = ph.to_phys(0.0, 0.0, 0.0);
    let way = |t: f32, v: f32| { let s = S as f32; Vector::new((t - v) * s, 0.0, -(t + v) * s) };
    let tv = |p: Vector| { let (e, n) = ((p.x - o.x) as f64, -(p.z - o.z) as f64); ((e + n) * S, (n - e) * S, p.y - o.y) };
    let (mut z, mut speed) = (-0.86f64, 0.0f64); let mut go = |ph: &mut Phys, c: &mut Vec<Option<Character>>, name: &str, s: f32, dir: Vector, shut: bool, to: f64, z: &mut f64| {
        let n = (s / DT) as usize; for k in 0..n {
            speed = if (to - *z).abs() < 1e-6 { 0.0 } else { 1.15 }; if k % 2 == 0 { m.set(ph, &told(*z, speed, *z > 0.0 || shut, *z < 4.6 || shut, shut)); } *z = (*z + speed * DT as f64).min(to);
            m.step(ph, c); c[0].as_mut().unwrap().step(ph, &anim, &gaits, dir * 1.4); ph.step();
            if k % (n / 6).max(1) == 0 || k == n - 1 { let q = c[0].as_ref().unwrap(); let (t, v, y) = tv(q.pos); println!("{name:>22} {:>5.2} s  t {t:.2} v {v:.2} up {y:.3} lift {:.3} grounded {} speed {:.2}", k as f32 * DT, *z, q.grounded, q.vel.length()); }
        }
    };
    go(&mut ph, &mut c, "in", 1.5, way(1.0, 0.0), false, -0.86, &mut z); go(&mut ph, &mut c, "doors shut, stand", 0.6, Vector::ZERO, true, -0.86, &mut z); go(&mut ph, &mut c, "shut, further in", 1.0, way(1.0, 0.0), true, -0.86, &mut z);
    go(&mut ph, &mut c, "back to the doors", 1.5, way(-1.0, -0.3), true, -0.86, &mut z); go(&mut ph, &mut c, "away from them", 1.0, way(1.0, 0.0), true, -0.86, &mut z); go(&mut ph, &mut c, "up", 5.2, Vector::ZERO, true, 4.7, &mut z); go(&mut ph, &mut c, "up, further in", 0.6, way(1.0, 0.0), false, 4.7, &mut z); go(&mut ph, &mut c, "to the middle", 0.55, way(0.0, 1.0), false, 4.7, &mut z); go(&mut ph, &mut c, "up, out", 2.5, way(-1.0, 0.0), false, 4.7, &mut z);
}
