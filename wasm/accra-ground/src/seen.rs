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
/// the squares the sea's place is told in (m)
const LEAF: f64 = 64.0;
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
    /// the squares of `sea_boxes` with some sea or shore in them: how many across, theirs in rows
    leaves: (usize, Vec<bool>),
    /// those of the ones being found (`sea_boxes`), row by row
    found: Vec<bool>,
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
    pub fn new(t: &GroundTerrain) -> WaterSeen { WaterSeen { t: t.inner(), cam: [0.0; CAM], extent: Vec::new(), looks: Looks::default(), leaves: (0, Vec::new()), found: Vec::new() } }

    /// where the page writes the frame's camera (CAM numbers)
    pub fn cam_ptr(&self) -> *const f64 { self.cam.as_ptr() }

    /// the sea's extent on the ring heightmap's grid: 1 inside (empty: everywhere)
    pub fn extent(&mut self, mask: &[u8]) {
        self.found.clear();
        self.extent = mask.chunks(64).map(|c| c.iter().enumerate().fold(0u64, |a, (k, &v)| a | (((v == 1) as u64) << k))).collect();
    }

    /// whether the sea can be in view within `range` m. Below sea level on the ring heightmap and inside the extent is sea,
    /// and so is the shore itself, up to `wash` m up the beach from its waterline: the ring's cells are as wide as a beach
    pub fn sea(&self, range: f64, wash: f64) -> bool {
        let t = &*self.t.borrow();
        self.sea_at(t, self.cam[32], self.cam[34], wash) || sweep(&self.cam, range, |x, z, _| self.sea_at(t, x, z, wash))
    }

    /// Where the sea and its shore can show, as boxes (min x, y, z, max x, y, z; three's axes), for whether any of it is seen
    /// (src/render/gpuocean/seaSeen.ts; Quality.seaHide): squares of LEAF m wherever some of one is sea or shore as `sea` has them, four in one as far as they go, to
    /// 512 m. As high as the waves and the swash stand, and a little wider.
    /// The whole map is a tenth of a second: it is done in `parts` calls, one a frame, and nothing is told before the last
    pub fn sea_boxes(&mut self, wash: f64, parts: usize) -> Option<Vec<f32>> {
        const PAD: f64 = 1.5;
        let held = self.t.clone();
        let t = &*held.borrow();
        let r = &t.ring;
        let (x0, z0) = (r.x0, -r.y1);
        let mut n = [(r.w as f64 * r.res / LEAF).ceil() as usize, (r.h as f64 * r.res / LEAF).ceil() as usize];
        let mut on = std::mem::take(&mut self.found);
        let from = on.len() / n[0].max(1);
        // (every cell of the heightmap in it, and the shore's distance at nine places: between them it changes by no more than the way there)
        let steps = (LEAF / r.res).ceil().max(3.0) as usize;
        for j in from..n[1].min(from + n[1].div_ceil(parts.max(1))) { for i in 0..n[0] {
            on.push((0..steps * steps).any(|k| {
                let at = |q: usize| (q as f64 + 0.5) / steps as f64 * LEAF;
                self.sea_at(t, x0 + i as f64 * LEAF + at(k % steps), z0 + j as f64 * LEAF + at(k / steps), wash + LEAF / steps as f64)
            }));
        } }
        if on.len() < n[0] * n[1] { self.found = on; return None; }
        self.leaves = (n[0], on.clone());
        let (wide, high) = (n[0] as f64 * LEAF, n[1] as f64 * LEAF);
        let mut out = Vec::new();
        let mut size = LEAF;
        loop {
            let up = [n[0].div_ceil(2), n[1].div_ceil(2)];
            let mut more = vec![false; up[0] * up[1]];
            for j in 0..up[1] { for i in 0..up[0] {
                let four = [(0, 0), (1, 0), (0, 1), (1, 1)].map(|(a, b)| (i * 2 + a, j * 2 + b));
                let is = four.map(|(a, b)| a < n[0] && b < n[1] && on[b * n[0] + a]);
                if size < 512.0 && is == [true; 4] { more[j * up[0] + i] = true; continue; }
                for ((a, b), _) in four.iter().zip(is).filter(|(_, s)| *s) {
                    let (x, z) = (*a as f64 * size, *b as f64 * size);
                    // (at the map's edge the sea goes on, to the horizon)
                    let lo = |v: f64| if v <= 0.0 { -1e5 } else { v - PAD };
                    let hi = |v: f64, end: f64| if v >= end { 1e5 } else { v + PAD };
                    out.extend([x0 + lo(x), -3.0, z0 + lo(z), x0 + hi(x + size, wide), 8.0, z0 + hi(z + size, high)].map(|v| v as f32));
                }
            } }
            if size >= 512.0 { return Some(out); }
            (on, n, size) = (more, up, size * 2.0);
        }
    }

    /// whether the camera is in one of those boxes, over it, or in a square beside one (off the map too): there it is not asked, the water is seen
    pub fn by_the_sea(&self) -> bool {
        let r = self.t.borrow();
        let (n, on) = (self.leaves.0 as i64, &self.leaves.1);
        let (i, j) = (((self.cam[32] - r.ring.x0) / LEAF).floor() as i64, ((self.cam[34] + r.ring.y1) / LEAF).floor() as i64);
        let m = if n > 0 { on.len() as i64 / n } else { 0 };
        (j - 1..=j + 1).any(|b| (i - 1..=i + 1).any(|a| a < 0 || b < 0 || a >= n || b >= m || on[(b * n + a) as usize]))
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
