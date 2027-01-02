//! Areas that notice who comes in and who goes out (docs/ENGINE-GAPS.md; the editor's Area entities, world.json `areas`):
//! a circle or an outline on the map, from a height to a height, and who it notices. The game worker asks it ten times a
//! second (src/workers/kit.ts) and hands what it says to the graphs.
//!
//! Cost: a grid of 64 m cells says which areas may hold a place, so a look costs what is near, not how many areas the city
//! has: a cell looked up for each of the game's people and vehicles (24 at most), and nothing at all with no areas.
use crate::{Game, CHR_CAP, VEH_CAP};
use accra_areas::{PEOPLE, PLAYER, VEHICLES};
use rapier3d::prelude::*;
use wasm_bindgen::prelude::*;

/// an answer: the area, 1 in or 0 out, the vehicle and the person (-1 none), 1 the player's doing
pub const SAY: usize = 5;

#[wasm_bindgen]
#[derive(Default)]
pub struct Areas {
    /// (a person by their slot, a vehicle by its own past them)
    all: accra_areas::Areas,
    said: Vec<f32>,
}

const CAR: u32 = 1000;

#[wasm_bindgen]
impl Areas {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Areas {
        Areas::default()
    }
    /// All of them anew (accra-areas Areas::set). Who is in one now is noticed again.
    pub fn set(&mut self, d: &[f64]) {
        self.all.set(d);
    }
    pub fn count(&self) -> u32 {
        self.all.len() as u32
    }
    /// who came in and who went out since the last look: how many answers, SAY floats each at `said_ptr`
    pub fn look(&mut self, g: &Game) -> u32 {
        self.said.clear();
        if self.all.is_empty() {
            return 0;
        }
        for k in 0..CHR_CAP {
            let Some(Some(c)) = g.chars.get(k) else { continue };
            let mine = k as i32 == g.player;
            // (at the wheel they are where the vehicle is)
            let p = match mine.then(|| g.vehicles.get(g.possessed.max(0) as usize)).flatten() {
                Some(Some(v)) if g.possessed >= 0 => g.ph.w.bodies[v.body].translation(),
                _ => c.ragdoll.as_ref().map(|r| g.ph.w.bodies[r.bodies[0]].translation()).unwrap_or(c.pos),
            };
            self.mark(g, p, if mine { PLAYER } else { PEOPLE }, k as u32);
        }
        for k in 0..VEH_CAP {
            if let Some(Some(v)) = g.vehicles.get(k) {
                self.mark(g, g.ph.w.bodies[v.body].translation(), VEHICLES, CAR + k as u32);
            }
        }
        let said = &mut self.said;
        self.all.told(|area, came, id| {
            let (car, who) = if id >= CAR { ((id - CAR) as f32, -1.0) } else { (-1.0, id as f32) };
            let me = if id >= CAR { car as i32 == g.possessed } else { who as i32 == g.player };
            said.extend_from_slice(&[area as f32, came as u32 as f32, car, who, me as u32 as f32]);
        });
        (self.said.len() / SAY) as u32
    }
    pub fn said_ptr(&self) -> *const f32 {
        self.said.as_ptr()
    }
}
impl Areas {
    fn mark(&mut self, g: &Game, p: Vector, who: u32, id: u32) {
        self.all.mark(p.x as f64 + g.ph.ox, p.y as f64, p.z as f64 - g.ph.oy, who, id);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn in_once_and_out_once() {
        let mut g = Game::new();
        let mut a = Areas::new();
        // a ring of 5 m about (100, -50), and an L whose notch holds nobody
        a.set(&[1.0, -5.0, 5.0, 5.0, 1.0, 100.0, -50.0, 7.0, -5.0, 5.0, 0.0, 6.0, 200.0, 0.0, 220.0, 0.0, 220.0, 10.0, 210.0, 10.0, 210.0, 20.0, 200.0, 20.0]);
        assert_eq!(a.count(), 2);
        assert!(a.all.holds(1, 205.0, 0.0, 15.0) && !a.all.holds(1, 215.0, 0.0, 15.0) && !a.all.holds(1, 205.0, 9.0, 15.0));
        assert_eq!(a.look(&g), 0);
        g.player_spawn(100.0, 0.0, -48.0, 0.0);
        assert_eq!(a.look(&g), 1);
        assert_eq!(a.said, [0.0, 1.0, -1.0, g.player() as f32, 1.0]);
        assert_eq!(a.look(&g), 0, "said once");
        g.player_spawn(100.0, 0.0, -20.0, 0.0);
        assert_eq!(a.look(&g), 1);
        assert_eq!(a.said[1], 0.0);
        g.player_spawn(215.0, 0.0, 15.0, 0.0);
        assert_eq!(a.look(&g), 0, "the notch of the L");
        // (nobody but the player is noticed by the ring)
        g.player_spawn(500.0, 0.0, 0.0, 0.0);
        g.char_spawn(0, 0, 100.0, 0.0, -50.0, 0.0);
        assert_eq!(a.look(&g), 0);
    }
}
