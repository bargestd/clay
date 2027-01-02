//! What the area the player is in sets of the camera: how far back it follows, how much higher, tipped up or down, seeing wider or closer, shaken
//! all the while, or stood at a place and turned after them. Of two areas at once the one come into last has it. What is set comes and
//! goes over a while (`ease`), but for a camera stood somewhere, which is a cut.
//!
//! Cost: a look ten times a second (accra-areas: what is near, not how many there are), none with no areas.
use accra_areas::{Areas, PLAYER};
use wasm_bindgen::prelude::*;

/// numbers an area: how far back (times what it is), how much higher (m), tipped (rad, up +), wider (degrees), shaken (0 .. 1), how long it takes (s),
/// stood at a place (1), and that place (three.js, m)
pub const VIEW: usize = 10;
const EVERY: f32 = 0.1;

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct View {
    pub back: f32,
    pub up: f32,
    pub tip: f32,
    pub wide: f32,
    pub shake: f32,
}
pub const PLAIN: View = View { back: 1.0, up: 0.0, tip: 0.0, wide: 0.0, shake: 0.0 };
#[derive(Clone, Copy)]
struct Set {
    v: View,
    ease: f32,
    stand: Option<[f64; 3]>,
}

#[wasm_bindgen]
pub struct Places {
    areas: Areas,
    sets: Vec<Set>,
    inside: Vec<u32>,
    wait: f32,
    now: View,
    ease: f32,
}
impl Default for Places {
    fn default() -> Self {
        Places { areas: Areas::default(), sets: vec![], inside: vec![], wait: 0.0, now: PLAIN, ease: 1.0 }
    }
}
fn toward(a: &mut f32, b: f32, k: f32) {
    *a += (b - *a) * k;
    if (b - *a).abs() < 1e-4 {
        *a = b;
    }
}

#[wasm_bindgen]
impl Places {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Places {
        Places::default()
    }
    /// all of them anew: the areas (accra-areas Areas::set), and VIEW numbers each
    pub fn set(&mut self, areas: &[f64], views: &[f64]) {
        self.areas.set(areas);
        self.inside.clear();
        self.wait = 0.0;
        self.sets = views
            .chunks_exact(VIEW)
            .map(|d| {
                let f = |k: usize| d[k] as f32;
                Set { v: View { back: f(0).clamp(0.2, 5.0), up: f(1), tip: f(2), wide: f(3), shake: f(4) }, ease: f(5).max(0.0), stand: (d[6] > 0.5).then(|| [d[7], d[8], d[9]]) }
            })
            .collect();
    }
    /// `dt` s later with the player there (three.js); false: nothing is set by any area
    pub fn step(&mut self, x: f64, y: f64, z: f64, dt: f32) -> bool {
        if self.sets.is_empty() && self.now == PLAIN {
            return false;
        }
        self.wait -= dt;
        if self.wait <= 0.0 {
            self.wait = EVERY;
            self.areas.mark(x, y, z, PLAYER, 0);
            let inside = &mut self.inside;
            self.areas.told(|k, came, _| {
                inside.retain(|i| *i != k);
                if came {
                    inside.push(k);
                }
            });
        }
        let to = self.last().map(|s| {
            self.ease = s.ease;
            s.v
        });
        let (to, k) = (to.unwrap_or(PLAIN), if self.ease > 0.0 { 1.0 - (-3.0 * dt / self.ease).exp() } else { 1.0 });
        let n = &mut self.now;
        for (a, b) in [(&mut n.back, to.back), (&mut n.up, to.up), (&mut n.tip, to.tip), (&mut n.wide, to.wide), (&mut n.shake, to.shake)] {
            toward(a, b, k);
        }
        self.now != PLAIN || self.last().is_some_and(|s| s.stand.is_some())
    }
    pub fn wide(&self) -> f32 {
        self.now.wide
    }
    pub fn shake(&self) -> f32 {
        self.now.shake
    }
}
impl Places {
    fn last(&self) -> Option<Set> {
        self.inside.last().and_then(|k| self.sets.get(*k as usize)).copied()
    }
    pub fn now(&self) -> View {
        self.now
    }
    /// where the area has the camera stand
    pub fn stand(&self) -> Option<[f64; 3]> {
        self.last().and_then(|s| s.stand)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn two() -> Places {
        let mut p = Places::new();
        let sq = |x0: f64, x1: f64| [1.0, -5.0, 5.0, 0.0, 4.0, x0, 0.0, x1, 0.0, x1, 20.0, x0, 20.0];
        // (one that follows from farther and wider; over its east half one with the camera stood)
        p.set(&[sq(0.0, 40.0), sq(20.0, 40.0)].concat(), &[2.0, 1.0, 0.0, 15.0, 0.4, 0.5, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 1.0, 30.0, 6.0, -4.0]);
        p
    }
    fn stay(p: &mut Places, x: f64, secs: f32) -> bool {
        (0..(secs * 120.0) as usize).fold(false, |_, _| p.step(x, 0.0, 10.0, 1.0 / 120.0))
    }
    #[test]
    fn comes_and_goes_softly() {
        let mut p = two();
        assert!(!stay(&mut p, -10.0, 0.5));
        assert!(stay(&mut p, 10.0, 0.2));
        assert!(p.now.back > 1.05 && p.now.back < 1.9, "{:?}", p.now);
        stay(&mut p, 10.0, 3.0);
        assert!((p.now.back - 2.0).abs() < 1e-3 && (p.now.wide - 15.0).abs() < 1e-3);
        assert!(!stay(&mut p, -10.0, 4.0));
        assert_eq!(p.now, PLAIN);
    }
    #[test]
    fn the_last_come_into_has_it() {
        let mut p = two();
        stay(&mut p, 10.0, 1.0);
        assert!(p.stand().is_none());
        stay(&mut p, 30.0, 0.2);
        assert_eq!(p.stand(), Some([30.0, 6.0, -4.0]));
        stay(&mut p, 10.0, 0.2);
        assert!(p.stand().is_none() && p.last().is_some());
    }
    #[test]
    fn none_is_nothing() {
        let mut p = Places::new();
        assert!(!p.step(0.0, 0.0, 0.0, 0.01));
    }
}
