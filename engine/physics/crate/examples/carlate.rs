// (check) a saloon added to a world that has already run: is it quarantined (its state not finite) on its first step?
use engine_physics::body;
use engine_physics::sim::Sim;
use engine_physics::vehicle::Kind;
fn main() {
    for (settle, speed, x) in [(0u32, 0.0f32, 0.0f32), (480, 0.0, 0.0), (480, 11.1, 0.0), (240, 0.0, 0.0), (120, 0.0, 0.0), (60, 0.0, 0.0), (480, 0.0, 30.0), (1, 0.0, 0.0), (2, 0.0, 0.0)] {
        let mut s = Sim::new(1024);
        body::ground(&mut s.world, 400.0, 0);
        s.step(settle);
        let car = s.add_vehicle(Kind::Saloon, x, 24.0, 0.0, speed).unwrap();
        s.step(1);
        let b = &s.world.w.bodies[s.vehicles[car as usize].as_ref().unwrap().body];
        println!("settle {settle} speed {speed} x {x}: enabled {} at {:?}", b.is_enabled(), b.translation());
    }
}
