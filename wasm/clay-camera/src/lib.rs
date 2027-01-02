//! What is done to a camera after it has been put where it is to be, whoever put it there: the shake of crashes, blasts and hard landings
//! (`Shake`), what the area the player is in sets (`Places`), and how hard the thing one is in was just knocked (`Felt`). It knows no game: the
//! page shakes whatever camera draws the picture (src/camera/shake.ts), the game's physics asks `Places` and `Felt` (accra-phys).
//!
//! Cost: nothing with nothing to shake and no areas; else a few dozen sums a frame. No allocation after `set`.
mod felt;
mod places;
mod shake;
pub use felt::Felt;
pub use places::{Places, View, PLAIN, VIEW};
pub use shake::Shake;
