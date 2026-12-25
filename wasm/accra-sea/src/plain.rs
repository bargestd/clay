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
const RUN: f64 = 12.0;
/// the film at its back, m (plainSurf.ts: 5 cm to its edge)
const FILM: f64 = 0.05;
const STRIDE: usize = 8;
/// the columns either way of the eye's that say how steep the field is (30 m, as wasm/accra-shore runs.rs ROUND)
const NEAR: usize = 19;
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
        let mut steep = (0.0f64, 0.0f64);
        for j in 0..COLS {
            let p = self.coast.sample(self.mid + (j as f64 - (COLS / 2) as f64) * PITCH);
            let [front, speed, foam] = surf.wash(p[0] as f64, -p[1] as f64);
            // (the sheet draws its front where the coast field says it is so far up, and the field does not rise a metre a metre: by the way walked alone the
            // water at Labadi stood up to two metres past the sand it had wetted, 25 Dec 2026)
            let up = |s: f64| self.coast.up_at(p[0] as f64 + p[2] as f64 * s, p[1] as f64 + p[3] as f64 * s);
            let mut s = front;
            for _ in 0..5 {
                let off = front - up(s);
                if off.is_nan() { s = front; break; }
                s = (s + off / 0.85).clamp(-4.0, RUN - 0.5);
                if off.abs() < 0.02 { break; }
            }
            let rise = up(s) - up(s - 1.0);
            let (tip, speed, foam) = (s as f32, (speed / if rise.is_nan() { 1.0 } else { rise.clamp(0.5, 1.5) }) as f32, foam as f32);
            if j.abs_diff(COLS / 2) <= NEAR { let k = (up(6.0) - up(0.0)) / 6.0; if !k.is_nan() { steep = (steep.0 + k, steep.1 + 1.0); } }
            self.high[j] = tip.max(self.high[j] - HIGH_FALL * dt);
            b[at + j * STRIDE..at + (j + 1) * STRIDE].copy_from_slice(&[p[0], p[1], p[2], p[3], tip, speed, self.high[j], foam]);
            for (i, o) in b[nodes + j * NODES * 2..nodes + (j + 1) * NODES * 2].chunks_exact_mut(2).enumerate() {
                let s = read::FOOT + i as f32 * pitch;
                let film = if s < tip { FILM as f32 * ((tip - s) / 1.0).min(1.0) } else { 0.0 };
                o[0] = film.max(-s * read::SLOPE).max(0.0);
                o[1] = if s < tip { speed } else { 0.0 };
            }
        }
        b[read::STEEP] = if steep.1 > 0.0 { (steep.0 / steep.1).clamp(0.5, 1.5) as f32 } else { 0.0 };
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::coast::Field;
    use crate::read::water_at;

    /// a straight shore, the sea to the south of z = 0 (the field: m from the waterline, more than 0 on land)
    fn shore() -> Coast { rising(1.0) }
    /// the same, its field rising `k` m a metre up the beach
    fn rising(k: f64) -> Coast {
        let (w, h, res) = (80usize, 40usize, 15.625);
        let (x0, y1) = (-(w as f64) * res / 2.0, h as f64 * res / 2.0);
        // (a texel's middle is at z = (j + 0.5) x res - y1; land where z is less than 0)
        let dw = (0..h).flat_map(|j| (0..w).map(move |_| (-((j as f64 + 0.5) * res - y1) * k) as f32)).collect();
        Coast::new(Some(Field { x0, y1, res, w: w as f64, h: h as f64, rows: (0..h).map(|j| [0, w as i32, (j * w) as i32]).collect(), dw }))
    }

    /// the edge handed out lies where the sheet draws it: where the field has as much as the wash runs up, however steep the field is there
    #[test]
    fn the_edge_is_where_the_sheet_has_it() {
        for k in [0.73, 0.9, 1.0, 1.1] {
            let (mut s, mut f, mut most, mut far) = (Surf::new(), Film::new(rising(k)), 0.0f64, 0.0f64);
            s.on = 1.0;
            s.tide = 0.25;
            for _ in 0..600 {
                s.step(1.0 / 30.0, 0.0, -20.0);
                f.make(&s, 0.0, 20.0);
                assert!((f.block[read::STEEP] as f64 - k).abs() < 1e-3);
                for c in f.block[read::HEADER..read::HEADER + COLS * STRIDE].chunks_exact(STRIDE).skip(20).take(COLS - 40) {
                    let c: Vec<f64> = c.iter().map(|v| *v as f64).collect();
                    let front = s.wash(c[0], -c[1])[0];
                    most = most.max((f.coast.up_at(c[0] + c[2] * c[4], c[1] + c[3] * c[4]) - front).abs());
                    far = far.max((c[4] - front).abs());
                }
            }
            println!("a field that rises {k}: the edge at most {:.0} mm off it, up to {far:.2} m from where it was put before", most * 1000.0);
            assert!(most < 0.02, "{k}: {most}");
        }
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
