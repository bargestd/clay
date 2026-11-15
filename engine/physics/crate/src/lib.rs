// engine/physics: the engine's physics for any game (engine/physics/README.md). A Rapier world at a fixed 120 Hz with
// materials, breakable joints and events (world.rs, body.rs); creatures with muscles and a nervous system; vehicles
// with crumple zones; a wasm API for a worker (api.rs). A game that hosts this crate inside its own wasm uses the Rust
// API (sim.rs) and builds without the `wasm` feature.
pub mod body;
pub mod creature;
pub mod material;
pub mod ride;
pub mod sim;
pub mod vehicle;
pub mod world;

#[cfg(feature = "wasm")]
pub mod api;

pub use rapier3d;
