//! The wash over the sand (docs/research/sea-shore/03-interaction.md 4.2, 4.3): the prints the sea runs over go, by the sea's
//! own water. The page hands this worker the sea block (docs/research/sea-shore/CONTRACT.md) some eight times a second; the
//! sand's window is wiped on the page from the same block by the same rule (src/render/shore/washRibbon.ts), so a print
//! that is drawn again is as far gone here as it was there.
//!
//! The rule: water at `u` m/s takes a print down by exp(-dt max(|u|, 0.2) / 2.5): a third of it is left after 3 s at 1 m/s.
//!
//! Cost: a mark kept, one look at the block (`water_at`); no water in reach, one compare a mark.
use crate::read::{self, water_at, Water};
use crate::touches::Touches;
use wasm_bindgen::prelude::*;

#[derive(Default)]
pub struct Wash {
    pub(crate) block: Vec<f32>,
    /// the sea's clock at the last wash
    was: f32,
    /// the ground the wash can reach (x0, z0, x1, z1)
    reach: [f32; 4],
}

/// how much of a print a stretch of `dt` seconds under this water leaves (the page's shader has the same line)
#[inline]
pub fn taken(depth: f32, speed: f32, dt: f32) -> f32 {
    let film = (depth / 0.03).clamp(0.0, 1.0);
    (-dt * speed.abs().max(0.2) / 2.5 * film * film * (3.0 - 2.0 * film)).exp()
}

impl Wash {
    /// the water at a place in the world, if the sea has told of any there
    pub fn at(&self, x: f32, z: f32) -> Option<Water> {
        let r = &self.reach;
        if x < r[0] || z < r[1] || x > r[2] || z > r[3] { return None; }
        water_at(&self.block, x, z)
    }
}

#[wasm_bindgen]
impl Touches {
    /// where the sea block's `n` floats are to be written
    pub fn sea_room(&mut self, n: usize) -> *mut f32 {
        self.wash.block.resize(n, 0.0);
        self.wash.block.as_mut_ptr()
    }
    /// The block in the room is the water at `now` (this worker's clock): what it runs over goes. How many prints went, or
    /// went by half
    pub fn washed(&mut self, now: f32) -> usize {
        let w = &mut self.wash;
        let b = &w.block;
        if b.len() < read::HEADER || b[read::VERSION] < 1.0 { w.reach = [0.0; 4]; return 0; }
        let dt = (b[read::TIME] - w.was).clamp(0.0, 1.0);
        w.was = b[read::TIME];
        let (c, stride, at) = (b[read::COLUMNS] as usize, b[read::STRIDE] as usize, b[read::AT_COLUMNS] as usize);
        let mut r = [f32::INFINITY, f32::INFINITY, -f32::INFINITY, -f32::INFINITY];
        for q in b[at..at + c * stride].chunks_exact(stride) {
            r = [r[0].min(q[0]), r[1].min(q[1]), r[2].max(q[0]), r[3].max(q[1])];
        }
        let far = b[read::RUN_UP] + 2.0;
        w.reach = [r[0] - far, r[1] - far, r[2] + far, r[3] + far];
        if dt <= 0.0 { return 0; }
        let (ox, oz) = (self.ox as f32, self.oz as f32);
        let mut gone = 0;
        for m in self.marks.kept() {
            let Some(q) = w.at(m.x + ox, m.z + oz) else { continue };
            if q.depth <= 0.0 { continue; }
            let was = m.keep;
            m.keep *= taken(q.depth, q.speed, dt);
            gone += ((was >= 0.5 && m.keep < 0.5) || (was >= 0.05 && m.keep < 0.05)) as usize;
        }
        // (a track laid by hand is walked again: prints.rs `back`)
        for m in self.marks.laid() {
            let Some(q) = w.at(m.x + ox, m.z + oz) else { continue };
            if q.depth <= 0.0 { continue; }
            m.keep *= taken(q.depth, q.speed, dt);
            if m.keep < 0.3 { m.keep = 1.0; m.born = now; gone += 1; }
        }
        gone
    }
    /// how deep the water is over a square from (x0, z0), `n` x `n` places `cell` m apart, as last told (0: none there)
    pub fn deeps(&self, x0: f64, z0: f64, cell: f32, n: usize) -> Vec<f32> {
        let mut v = Vec::with_capacity(n * n);
        for j in 0..n {
            for i in 0..n {
                v.push(self.wash.at((x0 + (i as f32 * cell) as f64) as f32, (z0 + (j as f32 * cell) as f64) as f32).map_or(0.0, |q| q.depth.max(0.0)));
            }
        }
        v
    }
    /// the water at a world place as last told: depth (m; 0 none), speed, its surface's height
    pub fn water(&self, x: f32, z: f32) -> Vec<f32> {
        self.wash.at(x, z).map_or(vec![0.0; 3], |q| vec![q.depth, q.speed, q.level])
    }
}

/// A wash where no sea runs (the shore's playground on the presets that have none yet, and the tests): a wave every 8.5 s
/// up the sand and back, each its own height, along the columns given (x, z of the waterline and the way up the beach)
#[wasm_bindgen]
pub struct StandIn { b: Vec<f32>, cols: usize }
const NODES: usize = 64;
#[wasm_bindgen]
impl StandIn {
    #[wasm_bindgen(constructor)]
    pub fn new(cols: &[f32]) -> StandIn {
        let n = cols.len() / 4;
        let mut b = vec![0.0; read::HEADER + n * 8 + n * NODES * 2];
        b[read::VERSION] = 1.0;
        b[read::COLUMNS] = n as f32;
        b[read::STRIDE] = 8.0;
        b[read::NODES] = NODES as f32;
        b[read::AT_COLUMNS] = read::HEADER as f32;
        b[read::AT_NODES] = (read::HEADER + n * 8) as f32;
        b[read::RUN_UP] = 22.0;
        for (k, c) in cols.chunks_exact(4).enumerate() {
            b[read::HEADER + k * 8..read::HEADER + k * 8 + 4].copy_from_slice(c);
            b[read::HEADER + k * 8 + 6] = -4.0;
        }
        StandIn { b, cols: n }
    }
    pub fn len(&self) -> usize { self.b.len() }
    pub fn block(&self) -> *const f32 { self.b.as_ptr() }
    /// the water at `t` s, a metre between two columns
    pub fn step(&mut self, t: f32) {
        const T: f32 = 8.5;
        let dt = (t - self.b[read::TIME]).clamp(0.0, 1.0);
        self.b[read::TIME] = t;
        let (cols, nodes) = self.b[read::HEADER..].split_at_mut(self.cols * 8);
        for (k, c) in cols.chunks_exact_mut(8).enumerate() {
            let a = k as f32;
            let on = t / T + 0.1 * (a * 0.031).sin() + 0.04 * (a * 0.17).sin();
            let (n, f) = (on.floor(), on - on.floor());
            let high = 3.2 + 2.2 * (n * 2.4).sin() + 0.7 * (a * 0.11 + n * 1.7).sin() + 0.35 * (a * 0.37 - n).sin();
            // (up in a third of the time, back in the rest)
            let (up, rate) = if f < 0.35 { let q = f / 0.35; (q * (2.0 - q), (2.0 - 2.0 * q) / (0.35 * T)) } else { let q = (f - 0.35) / 0.65; (1.0 - q * q, -2.0 * q / (0.65 * T)) };
            let run = high + 1.5;
            c[4] = -1.5 + run * up;
            c[5] = run * rate;
            c[6] = (c[6] - 0.1 * dt).max(c[4]);
            c[7] = (c[7] - 0.45 * dt * c[7]).max(if c[5] > 0.3 { 0.9 } else { 0.0 });
            for i in 0..NODES {
                let s = read::FOOT + (22.0 - read::FOOT) * i as f32 / (NODES - 1) as f32;
                let q = ((c[4] - s) / (c[4] - read::FOOT)).clamp(0.0, 1.0);
                nodes[(k * NODES + i) * 2] = 0.25 * q * q;
                nodes[(k * NODES + i) * 2 + 1] = if q > 0.0 { c[5] * (1.0 - 0.5 * q) } else { 0.0 };
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use accra_touch::{kind, Writer, BY_GAME, FOOT};

    /// a shore along x at z = 5300, the beach going up to the north (z less)
    fn shore() -> StandIn { StandIn::new(&(0..160).flat_map(|k| [9000.0 + k as f32, 5300.0, 0.0, -1.0]).collect::<Vec<f32>>()) }

    #[test]
    fn the_wash_takes_what_it_runs_over_and_no_more() {
        let mut t = Touches::new(64);
        let sq: Vec<f32> = (0..32).map(|_| 1.4).collect();
        let sh: Vec<f32> = (0..16).flat_map(|k| [k as f32, 1.0, 1.0, 1.0, 1.0, 1.0]).collect();
        t.prints(64, 900.0, &sq, &sh);
        let mut w = Writer::new(BY_GAME);
        w.window(9080.0, 5300.0, 60.0, 64);
        // feet from under the water up the beach, one a metre
        for k in 0..14 { w.push(9080.0, 5302.0 - k as f64, Touch { kind: kind(FOOT, 0.28, 0, 0, 1), press: 55.0, ..Touch::default() }); }
        let (p, n) = w.sheet();
        let r = t.room(n + 1);
        unsafe { std::ptr::copy_nonoverlapping(p, r, (n + 1) * 8) };
        t.take(0.0);
        t.fresh();
        let mut s = shore();
        let (mut most, mut gone) = (f32::MIN, 0);
        for k in 0..240 {
            s.step(k as f32 * 0.125);
            let q = &s.b[read::HEADER + 80 * 8..];
            most = most.max(q[4]);
            let to = t.sea_room(s.len());
            unsafe { std::ptr::copy_nonoverlapping(s.block(), to, s.len()) };
            gone += t.washed(k as f32 * 0.125);
        }
        let keep: Vec<(f32, f32)> = t.marks.kept().map(|m| (5300.0 - (m.z as f64 + t.oz) as f32, m.keep)).collect();
        assert!(gone > 4, "{gone}");
        for (up, k) in &keep {
            if *up > most + 0.01 { assert_eq!(*k, 1.0, "dry at {up} m, the water came to {most}"); }
            if *up < 0.5 { assert!(*k < 0.05, "still {k} of it at {up} m"); }
        }
        // the water under the sea's edge, up the beach from it, and away from any shore
        assert!(t.water(9080.0, 5310.0)[0] > 0.5 && t.water(9080.0, 5280.0)[0] == 0.0 && t.water(12000.0, 5300.0)[0] == 0.0);
    }
    use accra_touch::Touch;
}
