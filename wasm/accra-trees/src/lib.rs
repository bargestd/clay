//! Accra Flight's own tree generator (Kobina, 11 Dec 2026: "make the generator our own ... rust based"). A native
//! command bakes every species into the game's files (src/bin/treebake.rs); the library is kept free of I/O so a wasm
//! build can regrow a species live in the editor later. The research and the plan: docs/research/trees.
pub mod branch;
pub mod eden;
pub mod ez;
pub mod grow;
pub mod math;
pub mod mesh;
pub mod pack;
pub mod paint;
pub mod palm;
pub mod species;
#[cfg(target_arch = "wasm32")]
pub mod web;
