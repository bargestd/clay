//! What the street's simulation is told of the train and its stations, so that its people can board (wasm/accra-sim board.rs; Kobina, 30 Dec 2026: "then passengers boarding"):
//! where a passenger sits and how high the train's floor is, and a plan of a station's floors with what is in the way. Each asked for once; nothing of it runs in a frame.
use crate::saloon::{floor_at, seats};
use crate::station::GATES;
use crate::stationwork::{floor, StationWork};
use wasm_bindgen::prelude::*;

/// how far a person's middle keeps off what stands there (m); the plan's squares, and what it covers: x each way, y from the platform's edge
const ROUND: f32 = 0.31; const CELL: f32 = 0.25; const WIDE: f32 = 33.0; const DEEP: f32 = 34.0;
/// a sitter's hips before their bench's foot and to each side of its middle (public/textures/seats.bin, measured), and how high it is
const HIPS: f32 = 0.33; const APART: f32 = 0.25; const SEAT: f32 = 0.49;
/// numbers a place takes, and the floor's samples (a car's x, every quarter metre from its joint)
const PLACE: usize = 6; const FLOORS: usize = 80;

/// Where passengers sit, two to each of Kobina's benches: how many, then of each its car (1 the red), x, y to the left, the floor under it, which way it looks (1 the cab), the seat's height; then the floor
#[wasm_bindgen] pub fn rider_places() -> Vec<f32> {
    let mut o = vec![0.0]; for car in 0..2 { for s in seats(car == 1).iter().filter(|s| s.kind == 0) { for k in [-1.0f32, 1.0] { o.extend([car as f32, s.p[0] + s.f * HIPS, s.p[1] + k * APART, s.p[2], s.f, SEAT]); } } }
    o[0] = ((o.len() - 1) / PLACE) as f32; o.extend((0..FLOORS).map(|k| floor_at(k as f32 * 0.25))); o
}
#[wasm_bindgen]
impl StationWork {
    /// The station for its passengers: its middle at `e`, `n`, `u`, turned `a`; `key` its own; `busy` how full it is (0 to 1). Then the gates' line and each lane's middle, how many sliding doors and
    /// where, the plan's columns, rows, first corner and square, and of each square the floor's height, or 99 where nobody can stand
    pub fn plan(&self, e: f32, n: f32, u: f32, a: f32, key: u32, hour: f32, share: f32) -> Vec<f32> {
        let mut o = vec![key as f32, e, n, u, a, self.busy(hour) * share, GATES]; o.extend(self.lanes_at()); let s = self.slides(); o.push(s.len() as f32); o.extend(s.concat());
        let (w, h) = ((WIDE * 2.0 / CELL) as usize, (DEEP / CELL) as usize); o.extend([w as f32, h as f32, -WIDE, 0.0, CELL]);
        for j in 0..h { for i in 0..w { let (x, y) = (-WIDE + (i as f32 + 0.5) * CELL, (j as f32 + 0.5) * CELL); let free = y > 0.45 && !self.stands_in(x, y, ROUND); o.push(if free { floor(x, y, self.half()) } else { 99.0 }); } }
        o
    }
}
#[cfg(test)] mod tests { use super::*;
    #[test] fn places() { let p = rider_places(); let n = p[0] as usize; assert_eq!(p.len(), 1 + n * PLACE + FLOORS); assert_eq!(n, 88, "two on each of 44 benches"); for q in p[1..1 + n * PLACE].chunks(PLACE) { assert!(q[1] > 0.5 && q[1] < 18.0 && q[2].abs() < 1.2 && (floor_at(q[1]) - q[3]).abs() < 0.4, "{q:?}"); } }
}
