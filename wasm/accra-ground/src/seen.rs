//! Whether water can be in view (src/render/gpuocean/scenes.ts): asked of the sea and of the inland water once a frame each,
//! so that neither is drawn, nor its waves run, while the camera looks at land alone. The ground under a 16 x 9 grid of
//! screen rays is walked from the camera out to where each ray comes down to sea level, closer together near the camera,
//! until some of it is water. Coarse, and that is enough: a miss only delays the water by a frame or two as the camera
//! turns, for the rays jitter from frame to frame. In TypeScript until 22 Dec 2026, when the coast field was added to it.
use crate::terrain::Terrain;
use crate::{GroundTerrain, TerrainRef};
use wasm_bindgen::prelude::*;

const ACROSS: usize = 16;
const UP: usize = 9;
const STEPS: usize = 16;
/// what the page writes for a frame: the inverse projection and the camera's matrix (three's, column by column), the
/// camera's place, the jitter
const CAM: usize = 16 + 16 + 3 + 2;

/// the inland water's looks on a coarse grid (water.worker.ts `look`): 0 none, else 1 + the look's index
#[derive(Default)]
struct Looks {
    grid: Vec<u8>,
    w: f64,
    h: f64,
    cell: f64,
    x0: f64,
    y1: f64,
    /// how much of each look is in view (each sum rounded as a 32-bit float)
    sum: Vec<f64>,
}

impl Looks {
    #[inline]
    fn at(&self, x: f64, z: f64) -> usize {
        let i = ((x - self.x0) / self.cell).floor();
        let j = ((self.y1 + z) / self.cell).floor();
        if i < 0.0 || j < 0.0 || i >= self.w || j >= self.h { 0 } else { self.grid[j as usize * self.w as usize + i as usize] as usize }
    }
}

#[wasm_bindgen]
pub struct WaterSeen {
    t: TerrainRef,
    cam: [f64; CAM],
    /// inside the sea's extent (src/render/water/seaExtent.ts), a bit a cell of the ring heightmap; empty: everywhere
    extent: Vec<u64>,
    looks: Looks,
}

/// the walk itself: `at` is given points along each ray (world x, z and the way from the camera along the ground) until it
/// returns true; rays at or above the horizon reach all the way out to `range`
#[inline]
fn sweep(c: &[f64; CAM], range: f64, mut at: impl FnMut(f64, f64, f64) -> bool) -> bool {
    // (from the screen to the world in one matrix: world = camera's x inverse projection)
    let mut m = [0.0f64; 16];
    for col in 0..4 {
        for row in 0..4 {
            m[col * 4 + row] = (0..4).map(|k| c[16 + k * 4 + row] * c[col * 4 + k]).sum();
        }
    }
    let (px, py, pz, jx, jy) = (c[32], c[33], c[34], c[35], c[36]);
    for a in 0..ACROSS {
        let u = (a as f64 + 0.5 + jx) / ACROSS as f64 * 2.0 - 1.0;
        for b in 0..UP {
            let v = (b as f64 + 0.5 + jy) / UP as f64 * 2.0 - 1.0;
            let on = |r: usize| m[r] * u + m[4 + r] * v + m[8 + r] * 0.5 + m[12 + r];
            let w = 1.0 / on(3);
            let (x, y, z) = (on(0) * w - px, on(1) * w - py, on(2) * w - pz);
            // (along the ground: the ray's way down and across, whatever its length)
            let len = (x * x + y * y + z * z).sqrt();
            let flat = (x * x + z * z).sqrt();
            let (dx, dz) = if flat > 0.0 { (x / flat, z / flat) } else { (0.0, 0.0) };
            let down = y / len;
            let reach = if down < -1e-4 { (py / -y * flat).min(range) } else { range };
            for k in 1..=STEPS {
                let q = k as f64 / STEPS as f64;
                let d = reach * (q * q);
                if at(px + dx * d, pz + dz * d, d) { return true; }
            }
        }
    }
    false
}

#[wasm_bindgen]
impl WaterSeen {
    #[wasm_bindgen(constructor)]
    pub fn new(t: &GroundTerrain) -> WaterSeen { WaterSeen { t: t.inner(), cam: [0.0; CAM], extent: Vec::new(), looks: Looks::default() } }

    /// where the page writes the frame's camera (CAM numbers)
    pub fn cam_ptr(&self) -> *const f64 { self.cam.as_ptr() }

    /// the sea's extent on the ring heightmap's grid: 1 inside (empty: everywhere)
    pub fn extent(&mut self, mask: &[u8]) {
        self.extent = mask.chunks(64).map(|c| c.iter().enumerate().fold(0u64, |a, (k, &v)| a | (((v == 1) as u64) << k))).collect();
    }

    /// whether the sea can be in view within `range` m. Below sea level on the ring heightmap and inside the extent is sea,
    /// and so is the shore itself, up to `wash` m up the beach from its waterline: the ring's cells are as wide as a beach
    pub fn sea(&self, range: f64, wash: f64) -> bool {
        let t = &*self.t.borrow();
        self.sea_at(t, self.cam[32], self.cam[34], wash) || sweep(&self.cam, range, |x, z, _| self.sea_at(t, x, z, wash))
    }

    /// the inland water's coarse grid of looks, and how many looks there are
    #[allow(clippy::too_many_arguments)]
    pub fn inland(&mut self, grid: Vec<u8>, w: u32, h: u32, cell: f64, x0: f64, y1: f64, looks: usize) {
        assert!(grid.len() == (w * h) as usize);
        self.looks = Looks { grid, w: w as f64, h: h as f64, cell, x0, y1, sum: vec![0.0; looks] };
    }
    /// how much of each look was in view at the last `inland_seen` (`inland`'s count of numbers)
    pub fn looks_ptr(&self) -> *const f64 { self.looks.sum.as_ptr() }

    /// whether inland water can be in view within `range` m: how much of each look, near water counting for more
    pub fn inland_seen(&mut self, range: f64) -> bool {
        let mut sum = std::mem::take(&mut self.looks.sum);
        sum.fill(0.0);
        let looks = &self.looks;
        let mut add = |x: f64, z: f64, n: f64| {
            let l = looks.at(x, z);
            if l > 0 { if let Some(s) = sum.get_mut(l - 1) { *s = (*s + n) as f32 as f64; } }
        };
        add(self.cam[32], self.cam[34], 4.0);
        sweep(&self.cam, range, |x, z, d| { add(x, z, 1.0 / (1.0 + d / 800.0)); false });
        let any = sum.iter().any(|&s| s > 0.0);
        self.looks.sum = sum;
        any
    }
}

impl WaterSeen {
    #[inline]
    fn sea_at(&self, t: &Terrain, x: f64, z: f64, wash: f64) -> bool {
        let r = &t.ring;
        let (fi, fj) = (((x - r.x0) / r.res).floor(), ((r.y1 + z) / r.res).floor());
        // (the ring heightmap covers everything: past its edge its last cell stands for the rest, outside the extent)
        let (w, h) = (r.w as f64, r.h as f64);
        let q = fj.max(0.0).min(h - 1.0) as usize * r.w as usize + fi.max(0.0).min(w - 1.0) as usize;
        if t.off + r.data[q] as f64 * t.step < 0.0
            && (self.extent.is_empty() || (fi >= 0.0 && fj >= 0.0 && fi < w && fj < h && self.extent[q >> 6] >> (q & 63) & 1 == 1)) { return true; }
        t.coast.as_ref().is_some_and(|c| c.distance(x, z) < wash)
    }
}
