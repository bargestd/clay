// A car the player leaves held still once they are far from it, and let go again when they come back (traffic.rs
// park_far: Kobina, 31 Oct 2026, "came back for the car I brought but it was gone"): a car on a flat ground, the player
// walked 300 m off (its ground still there here: the game's goes with the collision ring), then put back beside it.
// `cargo run --release --example parked`
use accra_phys::Game;

fn main() {
    let mut g = Game::new();
    g.set_models(&[0.0, 4.4, 1.9, 1.45, 1.3, -1.3, 0.31, 0.75, 0.0, 0.5, -0.35, 1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0]);
    g.chunk_begin(1, 0.0, 0.0, true);
    let n = 129usize;
    g.chunk_heightfield(n as u32, n as u32, 7.8125, -500.0, 500.0, &vec![0.0; n * n]);
    g.chunk_end();
    let car = g.vehicle_spawn(0, 0.0, 0.0, 0.0, 0.0);
    g.player_spawn(3.0, 0.0, 0.0, 0.0);
    let pos = |g: &mut Game| {
        g.vehicle_pos(car);
        (g.scratch(0), g.scratch(1), g.scratch(2))
    };
    for _ in 0..240 {
        g.step(true);
    }
    let at0 = pos(&mut g);
    println!("left: frozen {}, at {:.2?}", g.vehicle_frozen(car), at0);
    g.player_spawn(300.0, 0.0, 0.0, 0.0);
    for _ in 0..240 {
        g.step(true);
    }
    println!("300 m off: frozen {}, at {:.2?}", g.vehicle_frozen(car), pos(&mut g));
    g.player_spawn(4.0, 0.0, 0.0, 0.0);
    for _ in 0..240 {
        g.step(true);
    }
    let at1 = pos(&mut g);
    println!("back beside it: frozen {}, at {:.2?} (moved {:.3} m)", g.vehicle_frozen(car), at1, ((at1.0 - at0.0).powi(2) + (at1.1 - at0.1).powi(2) + (at1.2 - at0.2).powi(2)).sqrt());
}
