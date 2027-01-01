//! The mall's lift: the one every building has (wasm/accra-rooms lift.rs), in the block's own axes (cinema.rs).
use super::{cinema::tv, fit::Piece, Mall};
pub use accra_rooms::lift::*;
use wasm_bindgen::prelude::*;
// (the cinema's halls have -3 and down)
const _: () = assert!(LANDING < -3 - super::cinema::HALLS as i32);

impl Mall {
    /// the lift and its doors a step on, before the leaves themselves (doors.rs `doors`)
    pub(crate) fn lift_step(&mut self, dt: f32, who: &[f32]) { if let Some(p) = self.upper.lift.step(dt, &mut self.leaves, who) { self.heard_happen(super::hear::LIFT, 0.0, 1.0, p[0], p[1], p[2]); } }
}
#[wasm_bindgen]
impl Mall {
    /// the button someone's eye rests on within reach (east, north, up; the way they look), or -1: `CALL` on
    pub fn lift_aim(&self, x: f32, y: f32, z: f32, dx: f32, dy: f32, dz: f32) -> i32 { self.upper.lift.aim(&self.leaves, x, y, z, dx, dy, dz) }
    /// what a hand near it presses without looking for it: the call button by its doors; inside, the other floor's. -1: nothing
    pub fn lift_near(&self, x: f32, y: f32, z: f32) -> i32 { self.upper.lift.near(x, y, z) }
    pub fn lift_press(&mut self, i: usize) { if self.upper.lift.is() && i <= ALARM { self.upper.lift.press(i); if i == ALARM { if let Some(o) = self.leaves.iter().find(|q| q.shop == CAR).map(|q| q.o) { self.heard_happen(super::hear::BELL, 0.0, 1.0, o[0], o[1], o[2] + 1.5); } } } }
    /// the cabin's floor under someone who rides in it, or `z` as they gave it
    pub fn lift_floor(&self, x: f32, y: f32, z: f32) -> f32 { let (t, v) = tv(x, y); self.upper.lift.under(t, v, z).unwrap_or(z) }
    /// what lights up: how many, one's shape and whether it goes with the cabin, and which burn now
    pub fn lift_signs(&self) -> usize { self.upper.lift.signs.len() }
    pub fn lift_sign(&mut self, i: usize) -> Piece { Piece::of(std::mem::take(&mut self.upper.lift.signs[i].1)) }
    pub fn lift_sign_rides(&self, i: usize) -> bool { self.upper.lift.signs[i].0 }
    pub fn lift_lit(&self) -> u32 { self.upper.lift.lit() }
    /// has what `lift_movers` tells changed since this was last asked
    pub fn lift_stirs(&mut self) -> bool { self.upper.lift.stirs(&self.leaves) }
    /// what of it moves and stands in one's way, for the game's physics (wasm/accra-phys movers.rs MOVER_REC, the mall's place in the city added): the cabin's floor, which
    /// carries, each landing's doors and the cabin's own while they are shut
    pub fn lift_movers(&self, east: f64, north: f64, up: f64) -> Vec<f64> { self.upper.lift.movers(&self.leaves, east, north, up) }
    /// where its cabin's floor is, and its two levels
    pub fn lift_state(&self) -> Vec<f32> { let l = &self.upper.lift; vec![l.at, l.z[0], l.z[1], l.speed(), l.opens() as u8 as f32] }
}
