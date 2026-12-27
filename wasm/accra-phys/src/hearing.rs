//! What stands between the ear and a sound, and how shut in the ear is (docs/ENGINE-GAPS.md, "Sound indoors and behind
//! walls"): rays through the buildings and walls of the collision world. The game worker asks (src/workers/kit.ts) and the
//! audio thread dulls and echoes by the answers (wasm/accra-audio room.rs).
//!
//! Cost: the room round the ear is one ray a call, 24 ways in turn, so a whole look takes 24 calls; a sound is two rays.
//! The caller spreads them (Quality.hearing: rays a tick).
use crate::world::{groups, G_ALL, G_BUILDING, G_GROUND, G_PROP};
use crate::Game;
use rapier3d::prelude::*;
use wasm_bindgen::prelude::*;

const WAYS: usize = 24;
/// a room's walls are looked for this far (m): a hall, not a square
const FAR: f32 = 24.0;

#[wasm_bindgen]
pub struct Hearing {
    way: [Vector; WAYS],
    /// how far it was the last time each way was looked (FAR: nothing)
    dist: [f32; WAYS],
    at: usize,
}
impl Default for Hearing {
    fn default() -> Self {
        Self::new()
    }
}

#[wasm_bindgen]
impl Hearing {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Hearing {
        // (evenly round the upper part of a ball, down to a little under level: the ground is no wall. Taken every seventh,
        // so the first few already look all round)
        let mut way = [Vector::Y; WAYS];
        for k in 0..WAYS {
            let i = (k * 7) % WAYS;
            let y = 1.0 - (i as f32 + 0.5) / WAYS as f32 * 1.1;
            let a = i as f32 * 2.399_963;
            let r = (1.0 - y * y).sqrt();
            way[k] = Vector::new(r * a.cos(), y, r * a.sin());
        }
        Hearing { way, dist: [FAR; WAYS], at: 0 }
    }
    /// one more way looked, from the ear (three.js)
    pub fn listen(&mut self, g: &Game, x: f64, y: f64, z: f64) {
        let ear = g.ph.to_phys(x, -z, y);
        let k = self.at;
        self.at = (k + 1) % WAYS;
        self.dist[k] = g.ph.w.cast_ray(&Ray::new(ear, self.way[k]), FAR, true, stops()).map_or(FAR, |(_, t)| t);
    }
    /// how shut in the ear is: 0 out in the open, 1 a room all round
    pub fn shut(&self) -> f32 {
        // (a roof counts for more than a wall: a yard has walls)
        let (mut s, mut all) = (0.0, 0.0);
        for (w, d) in self.way.iter().zip(&self.dist) {
            let k = 0.4 + w.y.max(0.0);
            all += k;
            if *d < FAR {
                s += k;
            }
        }
        ((s / all - 0.55) / 0.35).clamp(0.0, 1.0)
    }
    /// how big the room is: the mean way to its walls (m)
    pub fn size(&self) -> f32 {
        self.dist.iter().sum::<f32>() / WAYS as f32
    }
    /// how much of a sound at a place is kept from the ear: 0 nothing between, 0.6 it comes over or round, 1 all behind walls
    pub fn behind(&self, g: &Game, x: f64, y: f64, z: f64, sx: f64, sy: f64, sz: f64) -> f32 {
        let (ear, from) = (g.ph.to_phys(x, -z, y), g.ph.to_phys(sx, -sz, sy));
        if !blocked(g, ear, from) {
            return 0.0;
        }
        if blocked(g, ear, from + Vector::Y * 6.0) { 1.0 } else { 0.6 }
    }
}
fn stops<'a>() -> QueryFilter<'a> {
    QueryFilter::default().exclude_sensors().groups(groups(G_ALL, G_BUILDING | G_PROP | G_GROUND))
}
fn blocked(g: &Game, a: Vector, b: Vector) -> bool {
    let d = b - a;
    let far = d.length();
    // (short of the sound itself: a thing that sounds is often a solid one, and what stands on the ground is on it)
    far > 1.5 && g.ph.w.cast_ray(&Ray::new(a, d / far), far - 1.0, true, stops()).is_some()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn wall(g: &mut Game, half: Vector, at: Vector) {
        g.ph.w.insert_collider(ColliderBuilder::cuboid(half.x, half.y, half.z).translation(at).collision_groups(groups(G_BUILDING, G_ALL)), None);
    }

    #[test]
    fn a_room_shuts_in_and_a_wall_keeps_out() {
        let mut g = Game::new();
        let mut h = Hearing::new();
        let look = |h: &mut Hearing, g: &Game| (0..WAYS).for_each(|_| h.listen(g, 0.0, 1.5, 0.0));
        // a wall 3 m off along x, 3 m high: the near side of it only
        wall(&mut g, Vector::new(0.1, 1.5, 5.0), Vector::new(3.0, 1.5, 0.0));
        g.ph.step();
        look(&mut h, &g);
        assert_eq!(h.shut(), 0.0, "one wall is no room");
        assert_eq!(h.behind(&g, 0.0, 1.5, 0.0, -10.0, 1.5, 0.0), 0.0);
        assert_eq!(h.behind(&g, 0.0, 1.5, 0.0, 10.0, 1.5, 0.0), 0.6, "over the wall");
        // three more and a roof
        wall(&mut g, Vector::new(0.1, 1.5, 5.0), Vector::new(-3.0, 1.5, 0.0));
        wall(&mut g, Vector::new(3.0, 1.5, 0.1), Vector::new(0.0, 1.5, 5.0));
        wall(&mut g, Vector::new(3.0, 1.5, 0.1), Vector::new(0.0, 1.5, -5.0));
        wall(&mut g, Vector::new(3.0, 0.1, 5.0), Vector::new(0.0, 3.0, 0.0));
        g.ph.step();
        look(&mut h, &g);
        assert!(h.shut() > 0.95, "{}", h.shut());
        assert!((1.5..6.0).contains(&h.size()), "{}", h.size());
        assert_eq!(h.behind(&g, 0.0, 1.5, 0.0, 10.0, 1.5, 0.0), 1.0);
    }
}
