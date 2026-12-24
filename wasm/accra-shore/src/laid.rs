//! What has gone into the water, waiting to be laid on the ripples' square (src/render/shore/ripples.ts, High and Ultra): the rings
//! of the splash sheets, each at its own moment, cut into the squares of 16 cells it reaches, for the graphics card to write.
use wasm_bindgen::prelude::*;

/// floats an instance of a splash sheet (splash.rs), and words a square laid (ripples.wgsl's blob)
const INST: usize = 12;
const WORDS: usize = 8;
/// most that wait: more in one moment are not seen apart
const WAIT: usize = 256;

/// where it went in (m), when (s), how strong, how wide (m), how foamy
#[derive(Clone, Copy)]
struct Ring { x: f64, z: f64, t: f64, strong: f64, wide: f64, foam: f64 }

#[wasm_bindgen]
pub struct Laid { wait: Vec<Ring>, out: Vec<u32>, most: usize }

#[wasm_bindgen]
impl Laid {
    /// `most`: squares written in one frame
    #[wasm_bindgen(constructor)]
    pub fn new(most: usize) -> Laid { Laid { wait: Vec::with_capacity(WAIT), out: vec![0; most * WORDS], most } }
    /// the rings of a sheet, about (ox, oz), their times less `epoch`
    pub fn put(&mut self, a: &[f32], ox: f64, oz: f64, epoch: f64) {
        for r in a.chunks_exact(INST).take(WAIT - self.wait.len()) {
            let v = |k: usize| r[k] as f64;
            self.wait.push(Ring { x: v(0) + ox, z: v(2) + oz, t: v(3) + epoch, strong: v(4), wide: v(5), foam: v(8) });
        }
    }
    pub fn waiting(&self) -> usize { self.wait.len() }
    /// what has gone in by `now`, on a square of `n` cells of `cell` m with its corner at (x, z): how many squares of 16 cells
    pub fn lay(&mut self, now: f64, x: f64, z: f64, n: usize, cell: f64) -> usize {
        let last = (n / 16) as f64 - 1.0;
        let mut m = 0;
        for k in (0..self.wait.len()).rev() {
            let r = self.wait[k];
            if r.t > now { continue; }
            let (ax, az) = ((r.x - x) / cell, (r.z - z) / cell);
            // (held, so that one alone never writes more than a frame may: else it would block the rest for ever)
            let wide = ((r.wide * 0.6) / cell).max(1.6).min(23.0);
            let reach = wide * 2.4;
            let from = |a: f64| ((a - reach) / 16.0).floor().max(0.0);
            let to = |a: f64| ((a + reach) / 16.0).floor().min(last);
            let (i0, i1, j0, j1) = (from(ax), to(ax), from(az), to(az));
            let many = (i1 - i0 + 1.0).max(0.0) as usize * (j1 - j0 + 1.0).max(0.0) as usize;
            // (the rest with the next frame)
            if m + many > self.most { break; }
            self.wait.remove(k);
            if many == 0 { continue; }
            for j in j0 as u32..=j1 as u32 { for i in i0 as u32..=i1 as u32 {
                let o = &mut self.out[m * WORDS..(m + 1) * WORDS];
                for (k, v) in [ax, az, wide, 0.12 * r.strong * r.wide.sqrt(), r.foam].into_iter().enumerate() { o[k] = (v as f32).to_bits(); }
                o[6] = i * 16;
                o[7] = j * 16;
                m += 1;
            } }
        }
        m
    }
    pub fn read(&self) -> *const u32 { self.out.as_ptr() }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn ring(x: f32, z: f32, t: f32, wide: f32) -> [f32; 12] { [x, 0.0, z, t, 1.0, wide, 0.0, 0.0, 0.5, 0.0, 0.0, 0.0] }
    #[test]
    fn each_at_its_moment_and_never_stuck() {
        let mut l = Laid::new(64);
        // a foot in the middle, one a second later, one wide as a house, one off the square
        for r in [ring(12.8, 12.8, 1.0, 0.1), ring(3.0, 3.0, 2.0, 0.1), ring(12.8, 12.8, 1.0, 40.0), ring(-90.0, 0.0, 1.0, 0.2)] { l.put(&r, 0.0, 0.0, 0.0); }
        let a = l.lay(1.5, 0.0, 0.0, 256, 0.1);
        println!("{a} squares, {} wait", l.waiting());
        // (the wide one takes all a frame may write: the foot beside it waits one frame, the later one for its moment)
        assert!(a == 64 && l.waiting() == 2);
        let squares: Vec<(u32, u32)> = l.out.chunks_exact(8).take(a).map(|o| (o[6], o[7])).collect();
        assert!(squares.iter().all(|s| s.0 < 256 && s.1 < 256 && s.0 % 16 == 0 && s.1 % 16 == 0));
        let b = l.lay(1.52, 0.0, 0.0, 256, 0.1);
        assert!((1..=4).contains(&b) && l.waiting() == 1);
        assert!(l.lay(1.99, 0.0, 0.0, 256, 0.1) == 0 && l.waiting() == 1);
        assert!(l.lay(2.5, 0.0, 0.0, 256, 0.1) >= 1 && l.waiting() == 0);
        // more than a frame may lay: the rest follows
        for k in 0..300 { l.put(&ring(8.0 + 0.8 * (k % 16) as f32, 12.8, 3.0, 0.1), 0.0, 0.0, 0.0); }
        assert!(l.waiting() == 256);
        let mut frames = 0;
        while l.waiting() > 0 && frames < 50 { assert!(l.lay(3.0, 0.0, 0.0, 256, 0.1) <= 64); frames += 1; }
        println!("256 at once: {frames} frames");
        assert!(l.waiting() == 0);
    }
}
