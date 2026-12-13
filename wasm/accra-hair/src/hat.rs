//! A hat's rule over the hair, bit for bit with src/human/hair/hat.ts: hatOverHair (overRim, underHat, rimDistance,
//! crownDistance, column). f64 as JavaScript's numbers, the hat's own numbers as the page sent them (centre, rim
//! centre, rim normal: f64; radii and rim distances: f32); Math.atan2 and Math.acos the page's own (js.rs), Math.round
//! and Math.min/max JavaScript's, `%` IEEE's remainder as JavaScript's is; stores into the roots and the cards f32.
use crate::js::{acos, atan2, hypot3, max, min, round, PI};

/// hat.ts PRESS (m), INSIDE (m)
const PRESS: f64 = 0.03;
const INSIDE: f64 = 0.004;
const FREE: u8 = 0;
const HIDDEN: u8 = 1;
const PRESSED: u8 = 2;

/// hat.ts HatVolume
pub struct Hat {
    pub centre: [f64; 3],
    pub rim_centre: [f64; 3],
    pub rim_normal: [f64; 3],
    pub rows: f64,
    pub cols: f64,
    pub radius: Vec<f32>,
    pub rim: Vec<f32>,
}

/// a Float32Array's element at a JavaScript number index: undefined (NaN) off its end or at a fraction or NaN
#[inline]
fn at(a: &[f32], i: f64) -> f64 {
    if i >= 0.0 && i.fract() == 0.0 && i < a.len() as f64 {
        a[i as usize] as f64
    } else {
        f64::NAN
    }
}

impl Hat {
    /// column: the longitude of an offset from the centre as a fractional column
    #[inline]
    fn column(&self, dx: f64, dz: f64) -> f64 {
        let ph = atan2(dx, dz);
        (((ph / (2.0 * PI)) * self.cols) % self.cols + self.cols) % self.cols
    }
    /// rimDistance: the rim's distance from the centre at a point's longitude
    fn rim_distance(&self, p: &[f64; 3]) -> f64 {
        let c = self.column(p[0] - self.centre[0], p[2] - self.centre[2]);
        let j = c.floor();
        let t = c - j;
        at(&self.rim, j % self.cols) * (1.0 - t) + at(&self.rim, (j + 1.0) % self.cols) * t
    }
    /// crownDistance: the crown's inner distance from the centre towards a point (−1 where it has none)
    fn crown_distance(&self, p: &[f64; 3]) -> f64 {
        let (dx, dy, dz) = (p[0] - self.centre[0], p[1] - self.centre[1], p[2] - self.centre[2]);
        let r = crate::js::or1(hypot3(dx, dy, dz));
        let i = min(self.rows - 1.0, max(0.0, ((acos(max(-1.0, min(1.0, dy / r))) / PI) * self.rows).floor()));
        let j = round(self.column(dx, dz)) % self.cols;
        at(&self.radius, i * self.cols + j)
    }
    /// overRim: a point's height over the rim's plane (positive into the crown)
    #[inline]
    fn over_rim(&self, p: &[f64; 3]) -> f64 {
        let (n, c) = (&self.rim_normal, &self.rim_centre);
        (p[0] - c[0]) * n[0] + (p[1] - c[1]) * n[1] + (p[2] - c[2]) * n[2]
    }
    /// underHat: HIDDEN above the rim; PRESSED in the band under it (the moved point into `out`); FREE
    fn under_hat(&self, p: &[f64; 3], out: &mut [f64; 3]) -> u8 {
        *out = *p;
        let h = self.over_rim(p);
        if h > 0.0 {
            return HIDDEN;
        }
        if h <= -PRESS {
            return FREE;
        }
        let (dx, dy, dz) = (p[0] - self.centre[0], p[1] - self.centre[1], p[2] - self.centre[2]);
        let r = hypot3(dx, dy, dz);
        let rim = self.rim_distance(p);
        if r <= rim || r == 0.0 {
            return FREE;
        }
        let w = 1.0 + h / PRESS;
        let k = (r + (rim - r) * w) / r;
        out[0] = self.centre[0] + dx * k;
        out[1] = self.centre[1] + dy * k;
        out[2] = self.centre[2] + dz * k;
        PRESSED
    }

    /// hatOverHair: the head's strands rooted over the rim's plane put at the head's centre (`roots` 4 a strand), the
    /// cards' vertices inside the crown or pressed under its rim (`cards` 3 a vertex), in place. [hidden, inside,
    /// pressed]
    pub fn over_hair(&self, roots: Option<&mut [f32]>, cards: Option<&mut [f32]>) -> [u32; 3] {
        let (mut hidden, mut inside, mut pressed) = (0u32, 0u32, 0u32);
        if let Some(roots) = roots {
            let mut r = 0;
            while r + 3 < roots.len() {
                let p = [roots[r] as f64, roots[r + 1] as f64, roots[r + 2] as f64];
                // (`overRim(...) <= 0` skips; NaN does not)
                if !(self.over_rim(&p) <= 0.0) {
                    roots[r] = self.centre[0] as f32;
                    roots[r + 1] = self.centre[1] as f32;
                    roots[r + 2] = self.centre[2] as f32;
                    hidden += 1;
                }
                r += 4;
            }
        }
        if let Some(cards) = cards {
            let mut q = [0.0f64; 3];
            let mut v = 0;
            // (a subarray past the end reads undefined: the last partial vertex's missing numbers NaN)
            let rd = |c: &[f32], i: usize| c.get(i).map_or(f64::NAN, |&x| x as f64);
            while v < cards.len() {
                let p = [rd(cards, v), rd(cards, v + 1), rd(cards, v + 2)];
                let rule = self.under_hat(&p, &mut q);
                if rule == PRESSED {
                    for k in 0..3 {
                        if let Some(x) = cards.get_mut(v + k) {
                            *x = q[k] as f32;
                        }
                    }
                    pressed += 1;
                    v += 3;
                    continue;
                }
                if rule != HIDDEN {
                    v += 3;
                    continue;
                }
                let cd = self.crown_distance(&p);
                let (dx, dy, dz) = (p[0] - self.centre[0], p[1] - self.centre[1], p[2] - self.centre[2]);
                let r = hypot3(dx, dy, dz);
                if cd <= INSIDE || r <= cd - INSIDE || r == 0.0 {
                    v += 3;
                    continue;
                }
                let k = (cd - INSIDE) / r;
                let np = [self.centre[0] + dx * k, self.centre[1] + dy * k, self.centre[2] + dz * k];
                for k in 0..3 {
                    if let Some(x) = cards.get_mut(v + k) {
                        *x = np[k] as f32;
                    }
                }
                inside += 1;
                v += 3;
            }
        }
        let _ = FREE;
        [hidden, inside, pressed]
    }
}
