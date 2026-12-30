//! What unit 002's lamps light at night (docs/research/train, step 4; Kobina, 29 Dec 2026: "build the doors, lights and sounds"): the track before it by its
//! two head lamps, dipped or full; its tail lamps; and the ground beside it by its saloon's windows and by each doorway as far as that stands open. Written a
//! frame as the moving lights of the game's own light system (wasm/accra-lights `REC`: the order of the twenty numbers is there). Nothing by day.
use crate::pesa::{self, Body};
use crate::solid::{add, mul, unit, V3};

pub const REC: usize = 20; const NIGHT: f32 = 1.0; const HEADLAMP: f32 = 2.0; const NO_GLOW: f32 = 16.0; const TAIL: f32 = 32.0;
/// candela, reach (m), tan of how far it is aimed down, tan of the half spread across and up: dipped, full. (EN 15153-1 asks 12,000 to 16,000 cd a lamp
/// dipped and 40,000 to 70,000 full; lifted about four times by eye, for the game's night does not open its eye to the dark as a driver's does. The aims are mine)
const BEAM: [[f32; 5]; 2] = [[60_000.0, 140.0, 0.030, 0.42, 0.24], [220_000.0, 320.0, 0.010, 0.26, 0.17]];
/// halogen behind glass; the saloon's tubes; red (linear)
const HALOGEN: V3 = [1.30, 0.96, 0.62]; const TUBE: V3 = [1.10, 0.99, 0.85]; const RED: V3 = [2.6, 0.12, 0.06];
/// where the saloon's windows let light out: two lights a side, each for half the car (one a bay cost 2 ms beside the train, 29 Dec 2026: each pixel of the
/// ground walked all of them)
const BAYS: [f32; 2] = [3.6, 14.0];

pub struct Lamps { /** where they are seen from (three's) */ pub eye: V3, pub o: Vec<f32>, head: V3, tail: V3 }
impl Default for Lamps { fn default() -> Self { Self::new() } }
impl Lamps {
    pub fn new() -> Lamps {
        let at = |c: [f32; 3]| { let (mut lo, mut hi) = (0.0f32, 1.4f32); for _ in 0..20 { let m = 0.5 * (lo + hi); let q = Body::nose(m, c[1]); if pesa::round(Body::plain(q[0], q[1])) < c[0] { lo = m } else { hi = m } } let q = Body::nose(lo, c[1]); use crate::skin::Surface; add(Body.at(q[0], q[1]), [0.03, 0.0, 0.0]) };
        Lamps { eye: [0.0; 3], o: Vec::with_capacity(REC * 40), head: mul(add(at(pesa::LAMPS[1]), at(pesa::LAMPS[2])), 0.5), tail: at(pesa::LAMPS[0]) }
    }
    pub fn begin(&mut self) { self.o.clear(); }
    /// a car stood by `w` (three's matrix). `front`: 0 dark, 1 dipped, 2 full, 3 its tail lamps; `lit`: its saloon's; `ways`: its doorways, left and right, 0 to 1
    pub fn car(&mut self, w: &[f32; 16], red: bool, front: u32, lit: bool, ways: [f32; 2]) {
        let p = |q: V3| -> V3 { [0, 1, 2].map(|k| w[k] * q[0] + w[4 + k] * q[2] - w[8 + k] * q[1] + w[12 + k]) };
        let v = |q: V3| -> V3 { [0, 1, 2].map(|k| w[k] * q[0] + w[4 + k] * q[2] - w[8 + k] * q[1]) };
        let eye = self.eye; let mut put = |at: V3, reach: f32, way: V3, a: f32, c: V3, cd: f32, b: f32, r: f32, up: f32, flag: f32, far: f32, half: f32| { if self.o.len() + REC <= self.o.capacity() { let (q, d) = (p(at), v(way)); self.o.extend_from_slice(&[q[0], q[1], q[2], reach, d[0], d[1], d[2], a, c[0] * cd, c[1] * cd, c[2] * cd, b, r, up, flag, far, half, 0.0, 0.0, 0.0]); } };
        if front == 1 || front == 2 { let b = BEAM[front as usize - 1]; for s in [1.0f32, -1.0] { put([self.head[0], self.head[1] * s, self.head[2]], b[1], [1.0, 0.0, 0.0], b[2], HALOGEN, b[0], 1.0 / b[3], 0.09, 1.0 / b[4], HEADLAMP, 0.0, 0.0); } }
        else if front == 3 { put([self.tail[0], 0.0, self.tail[2]], 9.0, [1.0, 0.0, 0.0], 0.0872, RED, 16.0, 0.766, self.tail[1] * 0.8, self.tail[1], TAIL, 0.0, 0.0); }
        if !lit { return; }
        // (seen from low down, the ground on the far side is behind the train)
        let d = [0, 1, 2].map(|k| eye[k] - w[12 + k]); let (y, z) = (-(d[0] * w[8] + d[1] * w[9] + d[2] * w[10]), d[0] * w[4] + d[1] * w[5] + d[2] * w[6]);
        for (k, s) in [(0usize, 1.0f32), (1, -1.0)] {
            if y * s < -1.6 && z < 5.0 { continue; }
            for (j, x) in BAYS.iter().enumerate() { let cd = if red && k == 1 && j == 0 { 90.0 } else { 210.0 }; put([*x, 1.36 * s, 2.45], 7.5, unit([0.0, 0.80 * s, -0.60]), 0.10, TUBE, cd, 0.75, 0.6, 0.0, NIGHT + NO_GLOW, 140.0, 0.0); }
            if ways[k] > 0.02 { put([9.38, 1.34 * s, 2.95], 8.0, unit([0.0, 0.62 * s, -0.78]), 0.20, TUBE, 330.0 * ways[k], 0.80, 0.5, 0.0, NIGHT + NO_GLOW, 140.0, 0.0); }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn lit() {
        let mut l = Lamps::new(); println!("head lamps {:?}, tail lamps {:?}", l.head, l.tail); let w = [1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0];
        assert!(l.head[0] > 19.5 && l.head[0] < 21.5 && l.head[1] > 0.5 && l.head[1] < 1.4 && l.head[2] > 1.4 && l.head[2] < 1.95);
        for _ in 0..2 { l.begin(); l.car(&w, false, 2, true, [1.0, 1.0]); l.car(&w, true, 3, true, [1.0, 0.0]); assert_eq!(l.o.len() / REC, 2 + 6 + 1 + 5); assert!(l.o.iter().all(|v| v.is_finite())); }
        l.begin(); l.car(&w, false, 0, false, [1.0; 2]); assert!(l.o.is_empty());
    }
}
