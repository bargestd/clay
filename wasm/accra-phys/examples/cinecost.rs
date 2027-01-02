// What the cinematic view costs a physics step: a car driven through a yard of 400 boxes. `cargo run --release -p accra-phys --example cinecost`
use accra_phys::{camera::{Camera, Film, CINE}, vehicle::{Drive, Vehicle}, world::{groups, Phys, DT, G_ALL, G_BUILDING, G_GROUND}};
use rapier3d::prelude::*;
fn main() {
    let mut ph = Phys::new();
    ph.w.colliders.insert(ColliderBuilder::cuboid(3000.0, 1.0, 3000.0).translation(Vector::new(0.0, -1.0, 0.0)).collision_groups(groups(G_GROUND, G_ALL)).build());
    for i in 0..400 {
        let (x, z) = ((i % 20) as f32 * 30.0 - 285.0, (i / 20) as f32 * 30.0 - 285.0);
        ph.w.colliders.insert(ColliderBuilder::cuboid(6.0, 4.0, 6.0).translation(Vector::new(x, 4.0, z)).collision_groups(groups(G_BUILDING, G_ALL)).build());
    }
    let mut v = Vehicle::new(&mut ph, 0, 0, 4.518, 1.996, 1.449, 1.36, -1.24, 0.31, 0.745, Vector::new(-250.0, 0.3, 0.0), 0.0, Some(&[0.93, -1.45, 0.36, -0.8, 0.93, 1.379, 0.76]));
    let (mut c, mut shown, mut all, mut worst) = (Camera::new(), 0, 0.0f64, 0.0f64);
    while c.kind != CINE { c.next(); }
    let n = (60.0 / DT) as usize;
    for i in 0..n {
        v.drive = Drive { throttle: if v.speed < 9.0 { 1.0 } else { 0.0 }, ..Drive::default() };
        v.step(&mut ph);
        ph.step();
        let b = &ph.w.bodies[v.body];
        let f = Film { at: b.translation() + Vector::new(0.0, 0.72, 0.0), way: b.rotation() * Vector::X, vel: b.linvel(), half: [2.26, 0.72, 1.0], body: v.body };
        let t = std::time::Instant::now();
        let on = c.step_cine(&ph, None, &f, 0.0);
        let us = t.elapsed().as_secs_f64() * 1e6;
        all += us;
        if i > 10 { worst = worst.max(us); }
        shown += on as u32;
        assert!(c.pos.y.is_finite());
    }
    println!("filmed {:.0} % of {:.0} s, {} cuts; {:.2} us a step, the longest (a cut) {worst:.0} us", shown as f32 * 100.0 / n as f32, n as f32 * DT, c.cuts, all / n as f64);
}
