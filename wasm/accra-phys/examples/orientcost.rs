// What turning a ground mesh to face up costs (statics.rs orient_up) against building its collider with the inner
// edges fixed, for a piece of 1,500 triangles (src/gen/collide.ts PIECE): a sheet of strips like a pavement's, half of
// them wound inwards. Medians of 21. `cargo run --release --example orientcost`
use accra_phys::statics::orient_up;
use rapier3d::prelude::*;

fn main() {
    // 750 quads: 25 strips of 30, each strip its own piece, every other one wound downwards (12 of the 25)
    let mut v = Vec::new();
    let mut t: Vec<[u32; 3]> = Vec::new();
    for s in 0..25 {
        let z0 = s as f32 * 2.0;
        let base = v.len() as u32;
        for i in 0..=30 {
            v.push(Vector::new(i as f32, 0.15 + 0.01 * (i % 3) as f32, z0));
            v.push(Vector::new(i as f32, 0.15, z0 + 1.5));
        }
        for i in 0..30u32 {
            let (a, b, c, d) = (base + 2 * i, base + 2 * i + 1, base + 2 * i + 2, base + 2 * i + 3);
            let (mut p, mut q) = ([a, b, c], [c, b, d]);
            if s % 2 == 1 { p.swap(1, 2); q.swap(1, 2); }
            t.push(p);
            t.push(q);
        }
    }
    let mut ot = Vec::new();
    let mut bt = Vec::new();
    for _ in 0..21 {
        let mut tt = t.clone();
        let a = std::time::Instant::now();
        let n = orient_up(&v, &mut tt);
        ot.push(a.elapsed().as_secs_f64() * 1e3);
        assert_eq!(n, 720);
        let a = std::time::Instant::now();
        let c = ColliderBuilder::trimesh_with_flags(v.clone(), tt, TriMeshFlags::FIX_INTERNAL_EDGES).unwrap().build();
        bt.push(a.elapsed().as_secs_f64() * 1e3);
        std::hint::black_box(c);
    }
    ot.sort_by(|a, b| a.partial_cmp(b).unwrap());
    bt.sort_by(|a, b| a.partial_cmp(b).unwrap());
    println!("{} triangles: turning {:.3} ms, the collider {:.3} ms (medians of 21)", t.len(), ot[10], bt[10]);
}
