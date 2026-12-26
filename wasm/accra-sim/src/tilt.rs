//! How the ground lies under those on foot, for their shadows (src/npc/materials.ts lifeTilt). A shadow was laid level at its owner's feet: on
//! a slope its uphill end was under the ground, cut off along a line; on the beach, with the sun over the sea, nearly all of it (25 Dec 2026).
//!
//! Who goes along a road has the slope of the ground right under them (foot.rs), or from the road's own heights, a deck's too. Whoever is off the roads (the beach, a market, a yard, a stall)
//! stands on the ground the worker samples: it is asked for four heights round each (`tilt_begin`, `tilt_commit`), once where they stand and again
//! for every stride or so they go, ASK of them a step at the most. Nobody farther off than NEAR has any: a shadow's end is a pixel or two there.
//!
//! In the snapshot it takes no room of its own: it is whole turns added to both headings of the record, which only ever go through a sine and a
//! cosine. 31 steps of a fiftieth each way, a rise of 0.3 a metre either way at the most.
use crate::ped::{K_HAWK, K_STRAY, K_WALK};
use crate::Sim;
use core::f32::consts::{PI, TAU};

/// how far from the eye (m)
const NEAR: f32 = 70.0;
/// a step of the slope as it is sent, and how many there are each way (materials.ts lifeTilt: keep in step)
const RISE: f32 = 0.02;
const EACH: i32 = 15;
/// how far apart the heights are, either side of them (m), and how far they go before they are asked for again
const REACH: f32 = 1.2;
const STRIDE: f32 = 0.7;
/// how many the worker is asked for a step
const ASK: usize = 24;

/// everybody's slope as it is sent (whole turns, rad), where it was measured, and what the worker is asked for
pub struct Tilts {
    pub sent: Vec<f32>,
    ax: Vec<f32>,
    ay: Vec<f32>,
    who: Vec<u32>,
    pub(crate) x: Vec<f32>,
    pub(crate) y: Vec<f32>,
    pub(crate) z: Vec<f32>,
    from: usize,
}

impl Tilts {
    pub fn new(cap: usize) -> Tilts {
        let q = || vec![0.0; ASK * 4];
        Tilts { sent: vec![0.0; cap], ax: vec![f32::MAX; cap], ay: vec![f32::MAX; cap], who: Vec::with_capacity(ASK), x: q(), y: q(), z: q(), from: 0 }
    }
}

/// a rise of `ex` a metre to the east and `ey` to the north, as whole turns (rad)
fn turns(ex: f32, ey: f32) -> f32 {
    // (as good as level: nothing, so the flat city's shadows are as they were)
    if !(ex.is_finite() && ey.is_finite()) || ex.abs().max(ey.abs()) < RISE * 0.6 {
        return 0.0;
    }
    // (the page's axes: x east, z south)
    let q = |v: f32| ((v / RISE).round() as i32).clamp(-EACH, EACH) + EACH;
    let n = 2 * EACH + 1;
    (q(ex) * n + q(-ey) - (n * n / 2)) as f32 * TAU
}

/// a heading with the slope on it: `h` brought to within half a turn (a hair less: the page takes the turns off by rounding), and the shift it took
#[inline]
pub fn onto(h: f32, sent: f32) -> f32 {
    let r = h - TAU * (h / TAU + 0.5).floor();
    r.clamp(0.002 - PI, PI - 0.002) + sent
}

impl Sim {
    /// The slopes of those who go along a road, an eighth of them a step
    pub(crate) fn step_tilts(&mut self) {
        let (cam, phase) = (self.cam, self.step_no & 7);
        for i in (phase as usize..self.p.hi).step_by(8) {
            let p = &self.p;
            if !p.alive[i] || !matches!(p.kind[i], K_WALK | K_STRAY | K_HAWK) {
                continue;
            }
            self.tl.ax[i] = f32::MAX;
            let (dx, dy) = (p.x[i] - cam.x, p.y[i] - cam.y);
            self.tl.sent[i] = if p.kind[i] == K_HAWK || dx * dx + dy * dy > NEAR * NEAR { 0.0 } else {
                // (the ground right under them where it is known: foot.rs)
                if let Some((ex, ey)) = self.ft.rise(i, p.x[i], p.y[i], self.step_no) {
                    self.tl.sent[i] = turns(ex, ey);
                    continue;
                }
                let (e, s) = (p.e[i] as usize, p.s[i]);
                let a = self.g.at(e, s);
                let q = (p.x[i] - a.x) * -a.ty + (p.y[i] - a.y) * a.tx;
                let along = (self.g.z_at(e, s + 1.0, q).0 - self.g.z_at(e, s - 1.0, q).0) * 0.5;
                let across = (self.g.z_at(e, s, q + 0.7).0 - self.g.z_at(e, s, q - 0.7).0) / 1.4;
                turns(along * a.tx - across * a.ty, along * a.ty + across * a.tx)
            };
        }
    }

    /// Who off the roads has gone far enough from where their ground was last measured: how many heights are wanted (`tilt_x`, `tilt_y`: east, north)
    pub(crate) fn tilts_wanted(&mut self) -> usize {
        self.tl.who.clear();
        let (cam, hi) = (self.cam, self.p.hi);
        // (from where it left off, so nobody waits for good behind the first of a crowd)
        for k in 0..hi {
            let i = (self.tl.from + k) % hi;
            let (p, t) = (&self.p, &mut self.tl);
            if !p.alive[i] || matches!(p.kind[i], K_WALK | K_STRAY | K_HAWK) {
                continue;
            }
            let (x, y) = (p.x[i], p.y[i]);
            if (x - cam.x).powi(2) + (y - cam.y).powi(2) > NEAR * NEAR || (x - t.ax[i]).abs().max((y - t.ay[i]).abs()) < STRIDE {
                continue;
            }
            let n = t.who.len();
            if n == ASK {
                t.from = i;
                break;
            }
            for (c, (ox, oy)) in [(REACH, 0.0), (-REACH, 0.0), (0.0, REACH), (0.0, -REACH)].into_iter().enumerate() {
                t.x[n * 4 + c] = x + ox;
                t.y[n * 4 + c] = y + oy;
            }
            (t.ax[i], t.ay[i]) = (x, y);
            t.who.push(i as u32);
        }
        self.tl.who.len() * 4
    }

    /// the ground has changed: everyone's again
    pub(crate) fn tilts_again(&mut self) { self.tl.ax.fill(f32::MAX) }

    /// their heights are written (`tilt_z`)
    pub(crate) fn tilts_given(&mut self) {
        let t = &mut self.tl;
        for (n, &i) in t.who.iter().enumerate() {
            let z = &t.z[n * 4..n * 4 + 4];
            t.sent[i as usize] = turns((z[0] - z[1]) / (2.0 * REACH), (z[2] - z[3]) / (2.0 * REACH));
        }
        t.who.clear();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// as the page reads it (materials.ts lifeTilt)
    fn read(w: f32) -> (f32, f32) {
        let k = (w * 0.159_154_94 + 0.5).floor() + 480.0;
        (((k / 31.0).floor() - 15.0) * 0.02, (k % 31.0 - 15.0) * 0.02)
    }

    #[test]
    fn the_page_reads_what_was_sent() {
        for (ex, ey) in [(0.0f32, 0.0f32), (0.1, 0.0), (0.0, 0.1), (-0.3, 0.3), (0.3, -0.3), (0.07, -0.21), (0.9, 0.0)] {
            let t = turns(ex, ey);
            for h in [-9.4f32, -3.141_592_7, -1.0, 0.0, 0.5, 3.141_592_7, 6.5, 40.0] {
                let w = onto(h, t);
                let (x, z) = read(w);
                assert!((x - ex.clamp(-0.3, 0.3)).abs() < 0.0101 && (z + ey.clamp(-0.3, 0.3)).abs() < 0.0101, "{ex} {ey} at {h}: {x} {z}");
                assert!((w.sin() - h.sin()).abs() < 0.004 && (w.cos() - h.cos()).abs() < 0.004, "{h} turned to {w}");
            }
        }
        assert_eq!((turns(0.01, -0.01), turns(f32::NAN, 0.0)), (0.0, 0.0));
    }
}
