//! How far up the beach the last waves came, near the camera, and how wet the sand is there yet: what the sand's window
//! holds where it looks, said in a few numbers for the sand past it (src/render/shore/washRibbon.ts, sandGlsl.ts `sdStill`).
//! On the page, from the sea block (docs/research/sea-shore/CONTRACT.md).
//!
//! Cost: one call where the block has moved on (32 a second at most), two looks at every fourth column.
use crate::read;
use wasm_bindgen::prelude::*;

/// what wet sand keeps of it falls to a third in so long (s), as sandGlsl.ts `swW`
const DRIES: f64 = 90.0;
/// how fast feet take back the sand the waves have planed, once they come less far (m up the beach a second)
const TRODDEN: f64 = 0.004;
/// no water: a height no beach has
const NONE: f64 = -100.0;
/// the columns this far along the shore from the one nearest the camera are the ones averaged (m)
const ROUND: f64 = 30.0;

#[wasm_bindgen]
pub struct Runs {
    block: Vec<f32>,
    /// the last waves' furthest places, each farther up than the one after it, and when each was there
    came: [f64; 3],
    at: [f64; 3],
    /// the lowest the edge has been since it last turned
    low: f64,
    /// when the last step was
    then: f64,
    /// tip, high, came 3, wet 3, how far up the sand lies planed
    out: [f64; 9],
}

#[wasm_bindgen]
impl Runs {
    /// `n`: the floats of the block's header and columns
    #[wasm_bindgen(constructor)]
    pub fn new(n: usize) -> Runs {
        Runs { block: vec![0.0; n], came: [NONE; 3], at: [0.0; 3], low: f64::INFINITY, then: 0.0, out: [NONE, NONE, NONE, NONE, NONE, 0.0, 0.0, 0.0, NONE] }
    }
    /// where the block's header and columns are written
    pub fn room(&mut self) -> *mut f32 { self.block.as_mut_ptr() }
    /// nine 64-bit floats: the edge now and the furthest it was lately (m up the beach), the last waves' places, how wet
    /// the sand is at each, how far up the waves have planed it
    pub fn out(&self) -> *const f64 { self.out.as_ptr() }
    /// the block in the room, seen from (x, z): whether its water comes within `reach` m (the numbers are told either way:
    /// the beach is seen from further off than its window is drawn)
    pub fn step(&mut self, x: f64, z: f64, reach: f64) -> bool {
        let b = &self.block;
        if b.len() < read::HEADER { return false; }
        let (n, stride, at) = (b[read::COLUMNS] as usize, b[read::STRIDE] as usize, b[read::AT_COLUMNS] as usize);
        let Some(columns) = b.get(at..at + n * stride) else { return false };
        let off = |q: &[f32]| { let (dx, dz) = (q[0] as f64 - x, q[1] as f64 - z); dx * dx + dz * dz };
        let some = || columns.chunks_exact(stride.max(8)).step_by(4);
        let near = some().map(off).fold(f64::INFINITY, f64::min);
        let (mut tip, mut high, mut k) = (0.0, 0.0, 0.0);
        for q in some().filter(|q| off(q) < near + ROUND * ROUND) { tip += q[4] as f64; high += q[6] as f64; k += 1.0; }
        if k > 0.0 {
            // (on the ground's own measure: from the mean waterline, not from where the tide has it now)
            let up = b[read::TIDE] as f64 / 0.06;
            let t = b[read::TIME] as f64;
            self.mark(tip / k + up, high / k + up, t);
        }
        near <= (reach + 24.0) * (reach + 24.0)
    }
}

impl Runs {
    /// the edge as it is now against the waves before it: one that comes farther up than an older one wipes that one out
    fn mark(&mut self, tip: f64, high: f64, t: f64) {
        let (c, at) = (&mut self.came, &mut self.at);
        if c[0] <= -99.0 { *c = [tip, tip.max(high), NONE]; *at = [t, t - 20.0, 0.0]; self.low = tip; }
        self.low = self.low.min(tip);
        // (it has turned and runs up again: another wave, unless the last one was barely past)
        if tip < c[0] && tip > self.low + 0.4 && c[0] - self.low > 0.8 {
            if !(c[1] > -99.0 && c[1] - c[0] < 0.5) { c[2] = c[1]; at[2] = at[1]; }
            c[1] = c[0];
            at[1] = at[0];
            c[0] = tip;
            at[0] = t;
            self.low = tip;
        }
        if tip >= c[0] { c[0] = tip; at[0] = t; self.low = tip; }
        while c[1] > -99.0 && c[0] >= c[1] { c[1] = c[2]; at[1] = at[2]; c[2] = NONE; }
        self.out[0] = tip;
        self.out[1] = high;
        self.out[8] = (self.out[8] - TRODDEN * (t - self.then).clamp(0.0, 1.0)).max(tip).max(high);
        self.then = t;
        for i in 0..3 {
            self.out[2 + i] = c[i];
            self.out[5 + i] = if c[i] > -99.0 { 0.95 * ((at[i] - t) / DRIES).exp() } else { 0.0 };
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    /// waves of these heights, 8 s each, up and back from 2 m; the numbers after the last
    fn after(heights: &[f64]) -> [f64; 9] {
        let mut r = Runs::new(read::HEADER + 8);
        r.block[read::VERSION] = 1.0;
        r.block[read::COLUMNS] = 1.0;
        r.block[read::STRIDE] = 8.0;
        r.block[read::AT_COLUMNS] = read::HEADER as f32;
        for i in 0..heights.len() * 80 {
            let (h, f) = (heights[i / 80], (i % 80) as f64 / 80.0);
            r.block[read::TIME] = i as f32 * 0.1;
            r.block[read::HEADER + 4] = (2.0 + (h - 2.0) * (f * std::f64::consts::PI).sin()) as f32;
            r.block[read::HEADER + 6] = r.block[read::HEADER + 6].max(r.block[read::HEADER + 4]);
            assert!(r.step(0.0, 0.0, 25.0));
        }
        r.out
    }
    #[test]
    fn a_smaller_wave_leaves_the_bigger_ones_mark() {
        let o = after(&[12.0, 9.0, 6.0]);
        assert!((o[2] - 6.0).abs() < 0.1 && (o[3] - 9.0).abs() < 0.1 && (o[4] - 12.0).abs() < 0.1, "{o:?}");
        assert!(o[5] > o[6] && o[6] > o[7] && o[7] > 0.7, "{o:?}");
    }
    #[test]
    fn a_bigger_wave_wipes_out_the_smaller_ones() {
        let o = after(&[6.0, 9.0, 12.0]);
        assert!((o[2] - 12.0).abs() < 0.1 && o[3] < -99.0 && o[4] < -99.0 && o[6] == 0.0, "{o:?}");
    }
    #[test]
    fn the_planed_sand_goes_by_the_biggest_wave() {
        let o = after(&[6.0, 12.0, 6.0, 6.0]);
        assert!(o[8] > 11.8 && o[8] < 12.01, "{o:?}");
        // (feet have it back only slowly: a tenth of a metre in 25 s; `high` is the test's own and never falls)
        let mut r = Runs::new(read::HEADER + 8);
        for i in 0..250 { r.mark(6.0, if i == 0 { 12.0 } else { 6.0 }, i as f64 * 0.1); }
        assert!((r.out[8] - 11.9).abs() < 0.01, "{:?}", r.out);
    }
    #[test]
    fn far_off_it_is_told_and_no_window_drawn() {
        let mut r = Runs::new(read::HEADER + 8);
        r.block[read::COLUMNS] = 1.0;
        r.block[read::STRIDE] = 8.0;
        r.block[read::AT_COLUMNS] = read::HEADER as f32;
        r.block[read::HEADER + 4] = 7.0;
        assert!(!r.step(500.0, 0.0, 25.0));
        assert_eq!(r.out[0], 7.0);
    }
}
