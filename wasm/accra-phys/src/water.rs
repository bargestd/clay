//! The water the game's people, boats and cars are in: how high it stands at a place, the ground under it, which way it
//! leans and which way it runs, at the physics' own time (docs/research/water-play/PLAN.md, point 3). World metres, the
//! game's axes: x east, z south, y up.
//!
//! `at` is the whole answer; `level` the height alone, for who already knows the ground (a hull asks it at many places).
//!
//! It is the water that is drawn: the sea as the page has just drawn it (water/sea.rs), on each preset that preset's own, and the lakes,
//! lagoons and rivers (water/inland.rs).
pub mod boulder;
pub mod cars;
pub mod inland;
pub mod people;
pub mod sea;
pub mod sideways;

use crate::world::{groups, Phys, G_CHAR, G_GROUND};
use rapier3d::prelude::*;

/// The water at a place
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct At {
    /// its surface, and the ground under it (m over the mean sea)
    pub level: f32,
    pub bed: f32,
    /// how much the surface rises a metre east and a metre south
    pub slope_x: f32,
    pub slope_z: f32,
    /// the way the water itself goes, m/s east and south
    pub flow_x: f32,
    pub flow_z: f32,
    /// how broken it is (0 to 1: a breaker's white water), and how high the surf's wave stands there over the still sea, m
    pub broken: f32,
    pub surf: f32,
    /// whether it is the sea's
    pub sea: bool,
}

impl At {
    pub fn depth(&self) -> f32 {
        self.level - self.bed
    }
    /// the surface's way up
    pub fn up(&self) -> Vector {
        Vector::new(-self.slope_x, 1.0, -self.slope_z).normalize()
    }
    pub fn flow(&self) -> Vector {
        Vector::new(self.flow_x, 0.0, self.flow_z)
    }
}

/// how far down a bed is looked for; where the ground is not held as collision the bed is taken to be this far down
const DEEP: f32 = 60.0;
/// the surface's slope is taken over this far, m
const OVER: f64 = 0.35;

pub struct Water {
    /// the still sea's level (m over its mean)
    pub tide: f32,
    /// the page has not told of any sea: a flat one at `tide` everywhere (the native checks; a page only once it is asked for, `Game::sea_flat`)
    flat: bool,
    sea: Option<Box<sea::Sea>>,
    inland: Option<Box<inland::Inland>>,
    /// what of it is in the cars that are in it
    pub cars: cars::Cars,
    /// a test's boulder
    pub boulder: Option<rapier3d::prelude::RigidBodyHandle>,
}

impl Default for Water {
    fn default() -> Self {
        Water { tide: 0.0, flat: cfg!(not(target_arch = "wasm32")), sea: None, inland: None, cars: cars::Cars::default(), boulder: None }
    }
}

/// what stands at a place before the ground is asked for
struct Here {
    level: f32,
    sea: Option<sea::Place>,
    /// an inland water's own current
    run: [f64; 2],
}

impl Water {
    fn here(&self, x: f64, z: f64) -> Option<Here> {
        if let Some((level, _, run)) = self.inland.as_ref().and_then(|w| w.at(x, z)) {
            let own = self.sea.as_ref().map_or(0.0, |s| s.ripple(x, z));
            return Some(Here { level: level + own as f32, sea: None, run });
        }
        match &self.sea {
            Some(s) if s.reaches(x, z) => {
                let p = s.place(x, z);
                Some(Here { level: p.level as f32, sea: Some(p), run: [0.0; 2] })
            }
            None if self.flat => Some(Here { level: self.tide, sea: None, run: [0.0; 2] }),
            _ => None,
        }
    }

    /// The water at (x, z), or none where the ground stands above it
    pub fn at(&self, ph: &Phys, x: f64, z: f64) -> Option<At> {
        let h = self.here(x, z)?;
        let bed = bed(ph, x, z, h.level)?;
        let depth = h.level - bed;
        // (ground at the water's own height is dry: a ray that starts on it finds it at once)
        if depth <= 0.0 {
            return None;
        }
        let mut o = At { level: h.level, bed, sea: h.sea.is_some() || self.flat, ..At::default() };
        let still = |x: f64, z: f64| self.level(ph, x, z).unwrap_or(h.level);
        (o.slope_x, o.slope_z) = ((still(x + OVER, z) - h.level) / OVER as f32, (still(x, z + OVER) - h.level) / OVER as f32);
        let flow = match (&h.sea, &self.sea) {
            (Some(p), Some(s)) => {
                (o.broken, o.surf) = (p.broken as f32, p.surf as f32);
                // (no water on the sand there now: the wash has run back)
                if p.washed >= 1.0 && p.film <= 0.004 {
                    return None;
                }
                s.flow(p, x, z, depth as f64)
            }
            _ => h.run,
        };
        (o.flow_x, o.flow_z) = (flow[0] as f32, flow[1] as f32);
        Some(o)
    }

    /// Its surface alone at (x, z): what would be there were the ground low enough. None: no water anywhere near
    pub fn level(&self, _ph: &Phys, x: f64, z: f64) -> Option<f32> {
        self.here(x, z).map(|h| h.level)
    }

    /// the level a hull can lie in: none on sand the wash has left bare (`level` gives the sand's own height there, and a jet ski run up the beach was wet
    /// by it and threw spray among the tables, 25 Dec 2026)
    pub fn wets(&self, x: f64, z: f64) -> Option<f32> {
        self.here(x, z).filter(|h| !h.sea.as_ref().is_some_and(|p| p.washed >= 1.0 && p.film <= 0.004)).map(|h| h.level)
    }

    /// a step of the physics: the sea goes on
    pub fn step(&mut self, ph: &Phys) {
        if let Some(s) = &mut self.sea {
            s.go(ph.time);
            self.tide = s.tide as f32;
        }
    }
    /// what of the sea the page is to tell, with the player at (x, z) (S_SEA)
    pub fn wants(&self, x: f64, z: f64) -> u8 {
        self.sea.as_ref().map_or(0, |s| s.wants(x, z))
    }
    /// whether there is any water to ask of
    pub fn any(&self) -> bool {
        self.flat || self.inland.is_some() || self.sea.as_ref().is_some_and(|s| s.kind != sea::NONE)
    }
    pub(crate) fn sea(&mut self) -> &mut sea::Sea {
        self.sea.get_or_insert_with(Default::default)
    }
    pub(crate) fn set_inland(&mut self, v: &[f64]) {
        self.inland = (!v.is_empty()).then(|| Box::new(inland::Inland::read(v)));
    }
    pub(crate) fn set_flat(&mut self, level: Option<f32>) {
        self.flat = level.is_some();
        if let Some(l) = level { self.tide = l; }
    }
}

/// The ground under water that stands at `level`: none where the ground is above it. A jetty or a deck over the water is not
/// its bed: the look starts at the surface.
pub fn bed(ph: &Phys, x: f64, z: f64, level: f32) -> Option<f32> {
    let o = ph.to_phys(x, -z, level as f64);
    let only = QueryFilter::default().groups(groups(G_CHAR, G_GROUND));
    // (a ray straight down on a seam of the ground's grid goes between its two halves: then again a finger's breadth aside)
    let ray = |from: f32, by: f32| ph.w.cast_ray(&Ray::new(Vector::new(o.x + by, from, o.z + by * 0.7), -Vector::Y), DEEP + from - level, true, only).map(|(_, t)| from - t);
    let down = |from: f32| ray(from, 0.0).or_else(|| ray(from, 0.017));
    match down(level) {
        Some(y) => Some(y),
        // (nothing under it: the ground is above the water, or no ground is held here)
        None => down(level + DEEP).is_none().then_some(level - DEEP),
    }
}

/// what the page tells (src/game/seaFeed.ts, by way of the game worker)
mod told {
    use super::sea;
    use crate::Game;
    use wasm_bindgen::prelude::*;
    #[wasm_bindgen]
    impl Game {
        /// where a telling is written (sea.rs HEAD 64-bit floats, then the wash's block of 32-bit ones), before `sea_told`
        pub fn sea_inbox(&mut self) -> *mut f64 { self.water.sea().inbox.as_mut_ptr() }
        pub fn sea_block(&mut self) -> *mut f32 { self.water.sea().block.as_mut_ptr() }
        /// how long each is
        pub fn sea_sizes() -> Vec<u32> { vec![sea::HEAD as u32, sea::BLOCK as u32] }
        pub fn sea_told(&mut self) { self.water.sea().told(); }
        /// one of the five fields of the swell's noise, once
        pub fn sea_noise(&mut self, k: usize, size: usize, heights: &[f32]) { self.water.sea().noise(k, size, heights); }
        /// how the page draws its waves leaning: choppiness, the lean of tall crests (east, south), 1 over their height, their number a metre
        pub fn sea_lean(&mut self, chop: f64, x: f64, z: f64, amp: f64, k: f64) { self.water.sea().side.lean = super::sideways::Lean { chop, x, z, amp, k }; }
        /// the beaches, when they change (accra-sea bed.rs Beach::read)
        pub fn sea_beach(&mut self, row: &[f64]) { self.water.sea().beach(row); }
        /// a window of the page's fields round the player, half floats: how far off the shore (less than 0 at sea), how sheltered. The first
        /// texel's own corner (world x, z), a texel's size, how many in a row, what they are taken times. No texels: none
        pub fn sea_shore(&mut self, x0: f64, z0: f64, res: f64, w: usize, d: &[u16]) { let s = &mut self.water.sea().shore; if d.is_empty() { s.clear() } else { s.set(x0, z0, res, w, 1.0, d) } }
        pub fn sea_calm(&mut self, x0: f64, z0: f64, res: f64, w: usize, by: f32, d: &[u16]) { let s = &mut self.water.sea().calm; if d.is_empty() { s.clear() } else { s.set(x0, z0, res, w, by, d) } }
        /// the city's lakes, lagoons and rivers (inland.rs Inland::read)
        pub fn waters(&mut self, v: &[f64]) { self.water.set_inland(v); }
        /// a flat sea at `level` everywhere, for a test page with no sea of its own
        pub fn sea_flat(&mut self, level: f32) { self.water.set_flat(Some(level)); }
        /// the same for many places at once (x, z each), eight numbers a place (level NaN: none), after the physics' own time
        pub fn waters_here(&self, xz: &[f64]) -> Vec<f32> {
            let mut o = vec![self.ph.time as f32];
            for p in xz.chunks_exact(2) {
                o.extend(self.water.at(&self.ph, p[0], p[1]).map_or([f32::NAN; 8], |a| [a.level, a.bed, a.slope_x, a.slope_z, a.flow_x, a.flow_z, a.broken, a.surf]));
            }
            o
        }
        /// the water at a world place (x, z): level, bed, slope x and z, flow x and z, broken, the surf's height; empty: none (tests, the editor)
        pub fn water_here(&self, x: f64, z: f64) -> Vec<f32> {
            self.water.at(&self.ph, x, z).map_or(Vec::new(), |a| vec![a.level, a.bed, a.slope_x, a.slope_z, a.flow_x, a.flow_z, a.broken, a.surf])
        }
    }
}

/// for the native checks (examples/): the water at a world place, as the game's people have it
#[cfg(not(target_arch = "wasm32"))]
impl crate::Game {
    pub fn water_at(&self, x: f64, z: f64) -> Option<At> {
        self.water.at(&self.ph, x, z)
    }
    pub fn water_sea(&mut self) -> &mut sea::Sea {
        self.water.sea()
    }
}
