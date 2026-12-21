//! Fallen leaves that pile, rot and blow. Two modules are built from here: the playground's street (street.rs,
//! playground/leaves.html) and, with the feature `game`, the game's leaves under its plants (game.rs). Both run the same
//! leaf (leaf.rs), pictures (paint.rs) and levels (lod.rs).
pub mod air; pub mod leaf; pub mod lod; pub mod math; pub mod paint; pub mod sim; pub mod species; pub mod world;
#[cfg(feature = "game")] pub mod game;
#[cfg(not(feature = "game"))] mod street;
