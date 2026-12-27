//! Areas that notice who comes in and who goes out (docs/ENGINE-GAPS.md; the editor's Area entities, world.json `areas`):
//! a circle or an outline on the map, from a height to a height, and who it notices. The game worker asks it ten times a
//! second (src/workers/kit.ts) and hands what it says to the graphs.
//!
//! Cost: a grid of 64 m cells says which areas may hold a place, so a look costs what is near, not how many areas the city
//! has: a cell looked up for each of the game's people and vehicles (24 at most), and nothing at all with no areas.
use crate::{Game, CHR_CAP, VEH_CAP};
use rapier3d::prelude::*;
use std::collections::HashMap;
use wasm_bindgen::prelude::*;

const CELL: f64 = 64.0;
/// who an area notices, a bit each
pub const PLAYER: u32 = 1;
pub const PEOPLE: u32 = 2;
pub const VEHICLES: u32 = 4;
/// an answer: the area, 1 in or 0 out, the vehicle and the person (-1 none), 1 the player's doing
pub const SAY: usize = 5;

struct Area {
    who: u32,
    low: f32,
    high: f32,
    /// a circle's radius (its middle the one point), or 0: an outline of points (x, z)
    r: f64,
    pts: Vec<[f64; 2]>,
}
impl Area {
    fn holds(&self, x: f64, y: f64, z: f64) -> bool {
        if y < self.low as f64 || y > self.high as f64 {
            return false;
        }
        if self.r > 0.0 {
            let c = self.pts[0];
            return (x - c[0]).powi(2) + (z - c[1]).powi(2) <= self.r * self.r;
        }
        let (mut inside, mut j) = (false, self.pts.len() - 1);
        for i in 0..self.pts.len() {
            let (a, b) = (self.pts[i], self.pts[j]);
            if (a[1] > z) != (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0] {
                inside = !inside;
            }
            j = i;
        }
        inside
    }
}

#[wasm_bindgen]
#[derive(Default)]
pub struct Areas {
    all: Vec<Area>,
    grid: HashMap<(i32, i32), Vec<u32>>,
    /// who is where: the area and the one in it (a person's slot, a vehicle's past them), last time and now
    was: Vec<(u32, u16)>,
    now: Vec<(u32, u16)>,
    said: Vec<f32>,
}

const CAR: u16 = 1000;

#[wasm_bindgen]
impl Areas {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Areas {
        Areas::default()
    }
    /// All of them anew: an area after another, its who, lowest and highest height, radius (0: an outline), how many points,
    /// then each point's x and z (three.js). Who is in one now is noticed again.
    pub fn set(&mut self, d: &[f64]) {
        self.all.clear();
        self.grid.clear();
        self.was.clear();
        let mut o = 0;
        while o + 5 <= d.len() {
            let n = d[o + 4] as usize;
            if o + 5 + n * 2 > d.len() {
                break;
            }
            let pts: Vec<[f64; 2]> = d[o + 5..o + 5 + n * 2].chunks_exact(2).map(|p| [p[0], p[1]]).collect();
            let a = Area { who: d[o] as u32, low: d[o + 1] as f32, high: d[o + 2] as f32, r: d[o + 3], pts };
            o += 5 + n * 2;
            let k = self.all.len() as u32;
            // (one that is no shape stays in its place, holding nobody: the numbers are the page's)
            if (a.r > 0.0 && n == 1) || (a.r <= 0.0 && n >= 3) {
                let (mut lo, mut hi) = ([f64::MAX; 2], [f64::MIN; 2]);
                for p in &a.pts {
                    for i in 0..2 {
                        lo[i] = lo[i].min(p[i] - a.r);
                        hi[i] = hi[i].max(p[i] + a.r);
                    }
                }
                let c = |v: f64| (v / CELL).floor() as i32;
                for i in c(lo[0])..=c(hi[0]) {
                    for j in c(lo[1])..=c(hi[1]) {
                        self.grid.entry((i, j)).or_default().push(k);
                    }
                }
            }
            self.all.push(a);
        }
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
        self.now.clear();
        for k in 0..CHR_CAP {
            let Some(Some(c)) = g.chars.get(k) else { continue };
            let mine = k as i32 == g.player;
            // (at the wheel they are where the vehicle is)
            let p = match mine.then(|| g.vehicles.get(g.possessed.max(0) as usize)).flatten() {
                Some(Some(v)) if g.possessed >= 0 => g.ph.w.bodies[v.body].translation(),
                _ => c.ragdoll.as_ref().map(|r| g.ph.w.bodies[r.bodies[0]].translation()).unwrap_or(c.pos),
            };
            self.mark(g, p, if mine { PLAYER } else { PEOPLE }, k as u16);
        }
        for k in 0..VEH_CAP {
            if let Some(Some(v)) = g.vehicles.get(k) {
                self.mark(g, g.ph.w.bodies[v.body].translation(), VEHICLES, CAR + k as u16);
            }
        }
        for (from, to, in_) in [(&self.was, &self.now, 0.0), (&self.now, &self.was, 1.0)] {
            for e in from.iter().filter(|e| !to.contains(e)) {
                let (car, who) = if e.1 >= CAR { ((e.1 - CAR) as f32, -1.0) } else { (-1.0, e.1 as f32) };
                let me = if e.1 >= CAR { car as i32 == g.possessed } else { who as i32 == g.player };
                self.said.extend_from_slice(&[e.0 as f32, in_, car, who, me as u32 as f32]);
            }
        }
        std::mem::swap(&mut self.was, &mut self.now);
        (self.said.len() / SAY) as u32
    }
    pub fn said_ptr(&self) -> *const f32 {
        self.said.as_ptr()
    }
}
impl Areas {
    fn mark(&mut self, g: &Game, p: Vector, who: u32, id: u16) {
        let (x, y, z) = (p.x as f64 + g.ph.ox, p.y as f64, p.z as f64 - g.ph.oy);
        let Some(l) = self.grid.get(&((x / CELL).floor() as i32, (z / CELL).floor() as i32)) else { return };
        for &k in l {
            let a = &self.all[k as usize];
            if a.who & who != 0 && a.holds(x, y, z) {
                self.now.push((k, id));
            }
        }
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
        assert!(a.all[1].holds(205.0, 0.0, 15.0) && !a.all[1].holds(215.0, 0.0, 15.0) && !a.all[1].holds(205.0, 9.0, 15.0));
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
