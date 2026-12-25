//! Who stands in the wash, and how high the water is there: what the sea's pass needs to draw feet under it (src/render/shore/waders.ts,
//! `waders` in src/render/gpuocean/composite.ts). The wash is drawn as the ground there and the sea block's depth on it, so it is told so.
//!
//! Cost: a copy of the block a frame (90 KB) and one look at it a wader, eight at most, only while someone is by the water.
use crate::read;
use wasm_bindgen::prelude::*;

const MOST: usize = 8;

#[wasm_bindgen]
pub struct Wade {
    block: Vec<f32>,
    /// five each: x, the ground there, z, the sea's own level there (its waves: m over the mean sea; under the ground, none), how far
    /// round it holds (m)
    at: [f32; MOST * 5],
    /// four each: x, the water's level, z, how far round it holds (0: nobody)
    out: [f32; MOST * 4],
}

#[wasm_bindgen]
impl Wade {
    /// `n`: the floats of the sea block
    #[wasm_bindgen(constructor)]
    pub fn new(n: usize) -> Wade { Wade { block: vec![0.0; n], at: [0.0; MOST * 5], out: [0.0; MOST * 4] } }
    pub fn room(&mut self) -> *mut f32 { self.block.as_mut_ptr() }
    pub fn at(&mut self) -> *mut f32 { self.at.as_mut_ptr() }
    pub fn out(&self) -> *const f32 { self.out.as_ptr() }
    /// the first `n` of those told: how many of them stand in water, theirs first in `out`, the rest nought
    pub fn step(&mut self, n: usize) -> usize {
        let mut k = 0;
        for q in self.at.chunks_exact(5).take(n.min(MOST)) {
            let wash = read::water_at(&self.block, q[0], q[2]).filter(|w| w.s > read::FOOT).map_or(0.0, |w| w.depth);
            let level = (q[1] + wash).max(q[3]);
            // (a film a pixel thick is wet sand, no water to stand in)
            if level - q[1] < 0.004 { continue; }
            self.out[k * 4..k * 4 + 4].copy_from_slice(&[q[0], level, q[2], q[4]]);
            k += 1;
        }
        self.out[k * 4..].fill(0.0);
        k
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    /// a straight shore along x, the water 0.1 m deep on it to 5 m up
    fn block() -> Vec<f32> {
        let (c, n) = (4usize, 8usize);
        let mut b = vec![0.0f32; read::HEADER + c * 8 + c * n * 2];
        b[read::VERSION] = 1.0;
        b[read::COLUMNS] = c as f32; b[read::STRIDE] = 8.0; b[read::NODES] = n as f32;
        b[read::AT_COLUMNS] = read::HEADER as f32; b[read::AT_NODES] = (read::HEADER + c * 8) as f32; b[read::RUN_UP] = 22.0;
        for j in 0..c { b[read::HEADER + j * 8..read::HEADER + j * 8 + 8].copy_from_slice(&[j as f32, 0.0, 0.0, -1.0, 5.0, 0.0, 6.0, 0.0]); }
        for q in b[read::HEADER + c * 8..].chunks_exact_mut(2) { q[0] = 0.1; }
        b
    }
    #[test]
    fn feet_are_wet_only_in_water() {
        let mut w = Wade::new(block().len());
        w.block.copy_from_slice(&block());
        // on dry sand; in the wash; out where a wave stands over the bed
        w.at[..15].copy_from_slice(&[1.0, 0.4, -8.0, -1.0, 0.9, 1.0, 0.1, -2.0, -1.0, 0.9, 2.0, -0.6, 10.0, 0.2, 2.0]);
        assert_eq!(w.step(3), 2);
        assert!((w.out[1] - 0.2).abs() < 1e-5 && w.out[3] == 0.9, "{:?}", w.out);
        assert!((w.out[5] - 0.2).abs() < 1e-5 && w.out[7] == 2.0, "{:?}", w.out);
        assert!(w.out[8..].iter().all(|v| *v == 0.0));
    }
}
