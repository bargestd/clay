//! The sea block (read.rs) of Low and Medium. Their sheet has no wash of its own to simulate: a film runs up the sand after each
//! wave and back (src/render/water/plainSurf.ts surfAt, `s` off the tide's own waterline under half a metre), and this is that
//! same film as numbers, along the stretch of shore round the camera, for the sand, the prints and whoever wades. Made only when
//! it is asked for.
use crate::coast::{Coast, Moved, TABLE_STEP};
use crate::read;
use crate::swell::Surf;

pub const COLS: usize = 128;
const NODES: usize = 16;
/// from column to column along the shore, m (two entries of the coast's table)
const PITCH: f64 = 2.0 * TABLE_STEP;
/// further up than the longest film reaches, m
const RUN: f64 = 10.0;
/// the film at its back, m (plainSurf.ts: 5 cm to its edge)
const FILM: f64 = 0.05;
const STRIDE: usize = 8;
pub const BLOCK: usize = read::HEADER + COLS * (STRIDE + NODES * 2);
/// how the furthest reach falls back, m a second (as chain.rs)
const HIGH_FALL: f32 = 0.1;

pub struct Film {
    pub coast: Coast,
    pub block: Vec<f32>,
    high: [f32; COLS],
    /// the middle column's place along the coast's table, m; the surf's clock when it was last made
    mid: f64,
    time: f64,
}

impl Film {
    pub fn new(coast: Coast) -> Self { Film { coast, block: vec![0.0; BLOCK], high: [0.0; COLS], mid: 0.0, time: f64::NAN } }

    /// the block for the waves as they are now, the camera at (x, z)
    pub fn make(&mut self, surf: &Surf, x: f64, z: f64) {
        let shift = surf.up();
        if (shift - self.coast.shift).abs() > 0.005 { self.coast.shift = shift; }
        match self.coast.follow(x, z) {
            Moved::Slid(by) => self.mid += by,
            Moved::Reset => { self.high = [0.0; COLS]; self.mid = 0.0; }
            Moved::No => {}
        }
        let b = &mut self.block[..];
        b[read::VERSION] = if self.coast.traced() { 1.0 } else { 0.0 };
        if !self.coast.traced() { return; }
        // (the columns stand still on the shore and are handed on along it: what was wet stays where it was)
        let go = ((self.coast.nearest_arc(x, z) - self.mid) / PITCH).round() as i64;
        if go != 0 {
            let n = go.unsigned_abs() as usize;
            if n >= COLS { self.high = [0.0; COLS]; }
            else if go > 0 { self.high.copy_within(n.., 0); self.high[COLS - n..].fill(0.0); }
            else { self.high.copy_within(..COLS - n, n); self.high[..n].fill(0.0); }
            self.mid += go as f64 * PITCH;
        }
        let dt = if self.time.is_nan() { 0.0 } else { (surf.time - self.time).clamp(0.0, 1.0) as f32 };
        self.time = surf.time;
        let (at, nodes) = (read::HEADER, read::HEADER + COLS * STRIDE);
        for (k, v) in [(read::TIME, surf.time as f32), (read::COLUMNS, COLS as f32), (read::STRIDE, STRIDE as f32), (read::NODES, NODES as f32), (read::AT_COLUMNS, at as f32),
            (read::AT_NODES, nodes as f32), (read::TIDE, surf.tide as f32), (read::RUN_UP, RUN as f32)] { b[k] = v; }
        let pitch = (RUN as f32 - read::FOOT) / (NODES - 1) as f32;
        for j in 0..COLS {
            let p = self.coast.sample(self.mid + (j as f64 - (COLS / 2) as f64) * PITCH);
            let [tip, speed, foam] = surf.wash(p[0] as f64, -p[1] as f64).map(|v| v as f32);
            self.high[j] = tip.max(self.high[j] - HIGH_FALL * dt);
            b[at + j * STRIDE..at + (j + 1) * STRIDE].copy_from_slice(&[p[0], p[1], p[2], p[3], tip, speed, self.high[j], foam]);
            for (i, o) in b[nodes + j * NODES * 2..nodes + (j + 1) * NODES * 2].chunks_exact_mut(2).enumerate() {
                let s = read::FOOT + i as f32 * pitch;
                let film = if s < tip { FILM as f32 * ((tip - s) / 1.0).min(1.0) } else { 0.0 };
                o[0] = film.max(-s * read::SLOPE).max(0.0);
                o[1] = if s < tip { speed } else { 0.0 };
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::coast::Field;
    use crate::read::water_at;

    /// a straight shore, the sea to the south of z = 0 (the field: m from the waterline, more than 0 on land)
    fn shore() -> Coast {
        let (w, h, res) = (80usize, 40usize, 15.625);
        let (x0, y1) = (-(w as f64) * res / 2.0, h as f64 * res / 2.0);
        // (a texel's middle is at z = (j + 0.5) x res - y1; land where z is less than 0)
        let dw = (0..h).flat_map(|j| (0..w).map(move |_| -((j as f64 + 0.5) * res - y1) as f32)).collect();
        Coast::new(Some(Field { x0, y1, res, w: w as f64, h: h as f64, rows: (0..h).map(|j| [0, w as i32, (j * w) as i32]).collect(), dw }))
    }

    #[test]
    fn surf_film_block() {
        let mut s = Surf::new();
        s.on = 1.0;
        let mut f = Film::new(shore());
        for tide in [-0.4, 0.0, 0.4] {
            s.tide = tide;
            let (mut lo, mut hi, mut most) = (f32::MAX, f32::MIN, 0.0f32);
            let mut last = f32::NAN;
            for k in 0..1200 {
                s.step(1.0 / 30.0, 0.0, -20.0);
                f.make(&s, 0.0, 20.0);
                // (a place on the tide's own waterline, and what the reader says of it)
                let up = s.up() as f32;
                let q = water_at(&f.block, 3.0, -up).expect("the shore is there");
                assert!(q.s.abs() < 0.05, "the still waterline is {} m off at tide {tide}", q.s);
                assert!((q.level - tide as f32 - q.depth).abs() < 0.02);
                if k > 60 && !last.is_nan() { most = most.max((q.tip - last).abs()); }
                last = q.tip;
                lo = lo.min(q.tip); hi = hi.max(q.tip);
                assert!(q.high >= q.tip - 1e-4);
            }
            println!("tide {tide:+.1}: the film's edge from {lo:.2} to {hi:.2} m up the sand, at most {most:.2} m in a thirtieth of a second");
            assert!(lo >= -0.01 && hi > 2.0 && hi < RUN as f32 && most < 0.35, "{lo} {hi} {most}");
        }
        // (walking along the shore the columns stay where they are)
        let was = water_at(&f.block, 40.0, 0.0).unwrap().high;
        f.make(&s, 60.0, 20.0);
        assert!((water_at(&f.block, 40.0, 0.0).unwrap().high - was).abs() < 0.05);
    }
}
