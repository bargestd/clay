//! Unit 002's doors (docs/research/train, step 4; Kobina, 29 Dec 2026: "build the doors"): the four doorways, each opened on its own once the driver has
//! released its side; the cabs' outer doors, which swing in; the door of dark glass between each cab and its saloon; the red car's toilet, which slides
//! into its wall. Their rules, how far each stands open, and which one a line of sight is on. The leaves themselves are pesa.rs's (outside), cab.rs's and
//! saloon.rs's (inside); the shaders turn them (src/rail/pesa.ts, pesaDesk.ts, pesaSaloon.ts) about the same hinges as `HINGE` here.
//! A car's axes: x to its cab, y to its left, z up. "Left" is a car's own left: the red car is turned about, so its left is the train's right.
use crate::solid::V3;

/// what can be pressed or pushed: a doorway's button or leaf left and right, the cab's outer doors left and right, the cab's inner door, the toilet's
pub const WAY_L: usize = 0; pub const WAY_R: usize = 1; pub const CAB_L: usize = 2; pub const CAB_R: usize = 3; pub const INNER: usize = 4; pub const TOILET: usize = 5; pub const N: usize = 6;
pub const NAMES: [&str; N] = ["Door, left", "Door, right", "Cab door, left", "Cab door, right", "Door to the cab", "Toilet door"];
/// numbers a car in the block the page reads: the six above (0 shut to 1 open), then each doorway's lamp (0 dark, 1 released, 2 closing)
pub const OUT: usize = 8;
/// how long each takes to go all the way (s)
const TIME: [f32; N] = [2.4, 2.4, 0.95, 0.95, 0.85, 1.7];
/// a swinging door's hinge (x, |y|) and how far it turns (rad): the cab's outer, its inner (whose y is to the right). The shaders hold the same
pub const HINGE: [[f32; 3]; 2] = [[18.12, 1.385, 1.36], [18.03, 0.322, 1.57]];
const SLIDE: f32 = 0.86;

/// what a press did
pub const NOTHING: u32 = 0; pub const OPENS: u32 = 1; pub const SHUTS: u32 = 2; pub const LOCKED: u32 = 3;
/// what happened, for the sounds (a bit each, over drive::event's)
pub mod event { pub const PRESS: u32 = 1 << 12; pub const SWING: u32 = 1 << 13; pub const SLAM: u32 = 1 << 14; pub const SLIDE: u32 = 1 << 15; pub const LEAVES: u32 = 1 << 16; }

#[derive(Default)]
pub struct Doors { /** by car, then door */ pub open: [[f32; N]; 2], pub(crate) want: [[bool; N]; 2], pub out: [f32; OUT * 2] }
impl Doors {
    /// the train's side a car's doorway is on, as the driver in `cab` calls it (0 left, 1 right)
    fn side(car: usize, way: usize, cab: u32) -> usize { if car as u32 == cab { way } else { 1 - way } }
    /// how far the widest doorway of the driver's side stands open
    pub fn widest(&self, side: usize, cab: u32) -> f32 { (0..2).map(|c| self.open[c][Self::side(c, side, cab)]).fold(0.0, f32::max) }
    /// every doorway of a side asked to open, or none of it
    pub fn all(&mut self, side: usize, cab: u32, on: bool) { for c in 0..2 { self.want[c][Self::side(c, side, cab)] = on; } }
    /// a cab's outer door is not shut: the train takes no power
    pub fn cab_open(&self) -> bool { self.open.iter().any(|c| c[CAB_L] + c[CAB_R] > 0.0) }
    pub fn shut_cabs(&mut self) { for c in &mut self.want { c[CAB_L] = false; c[CAB_R] = false; } }
    pub fn shut_all(&mut self) { self.open = Default::default(); self.want = Default::default(); }
    /// a hand on a door. `state`: the driver's two sides (0 locked, 1 released, 2 closing)
    pub fn press(&mut self, car: usize, d: usize, state: [u32; 2], cab: u32, speed: f32, events: &mut u32) -> u32 {
        if car > 1 || d >= N || (d == TOILET && car == 0) { return NOTHING; }
        if d <= WAY_R { *events |= event::PRESS; }
        if (d <= WAY_R && state[Self::side(car, d, cab)] != 1) || ((d == CAB_L || d == CAB_R) && speed > 0.3) { return LOCKED; }
        let w = !self.want[car][d]; self.want[car][d] = w;
        *events |= if d <= WAY_R { event::LEAVES } else if d == TOILET { event::SLIDE } else if w { event::SWING } else { 0 };
        if w { OPENS } else { SHUTS }
    }
    /// `dt` on. `state` as above; `hold`: the leaves wait (the driver's warning before they move)
    pub fn step(&mut self, dt: f32, state: [u32; 2], hold: bool, cab: u32, blink: bool, events: &mut u32) {
        for c in 0..2 { for d in 0..N {
            let to = if self.want[c][d] { 1.0 } else { 0.0 }; let was = self.open[c][d];
            if d <= WAY_R { let s = state[Self::side(c, d, cab)]; self.out[c * OUT + N + d] = if s == 1 { 1.0 } else if s == 2 && blink { 2.0 } else { 0.0 }; if hold { continue; } }
            let o = &mut self.open[c][d]; *o += (to - *o).clamp(-dt / TIME[d], dt / TIME[d]);
            if *o == 0.0 && was > 0.0 && d > WAY_R { *events |= event::SLAM; }
        } self.out[c * OUT..c * OUT + N].copy_from_slice(&self.open[c]); }
    }

    /// the door a line of sight is on (a car's axes), or none: (which, how far)
    pub fn pick(&self, car: usize, from: V3, d: V3, reach: f32) -> Option<(usize, f32)> {
        let o = &self.open[car]; let mut best: Option<(usize, f32)> = None;
        let mut hit = |k: usize, a: V3, v: V3, lo: V3, hi: V3| { if let Some(t) = through(a, v, lo, hi) { if t < reach && best.is_none_or(|b| t < b.1) { best = Some((k, t)); } } };
        let out = from[1].abs() > 1.45 || from[0] < 0.0 || from[2] > 3.9; let cab = from[0] > 18.0;
        for (k, s) in [(0usize, 1.0f32), (1, -1.0)] {
            if out && from[1] * s < 1.45 { continue; }                    // (from outside, the side one stands on)
            if !cab || out { let t = smooth(0.2, 1.0, o[k]) * 0.68; let y = [1.30, 1.52]; let b = |x0: f32, x1: f32, z0: f32, z1: f32| ([x0, (y[0] * s).min(y[1] * s), z0], [x1, (y[0] * s).max(y[1] * s), z1]);
                for (x0, x1) in [(8.68 - t, 9.38 - t), (9.38 + t, 10.08 + t)] { let (lo, hi) = b(x0, x1, 0.60, 3.02); if out || o[k] < 0.5 { hit(WAY_L + k, from, d, lo, hi); } }
                if !out { let (lo, hi) = ([8.50, (1.26 * s).min(1.38 * s), 1.75], [8.61, (1.26 * s).max(1.38 * s), 1.97]); hit(WAY_L + k, from, d, lo, hi); } }
            if cab || out { let h = HINGE[0]; let a = h[2] * smooth(0.0, 1.0, o[CAB_L + k]); let (p, v) = (turned([from[0], from[1] * s, from[2]], h[0], h[1], a), turned([d[0], d[1] * s, d[2]], 0.0, 0.0, a)); hit(CAB_L + k, p, v, [18.11, 1.30, 1.44], [18.64, 1.45, 3.10]); }
        }
        if !out {
            { let h = HINGE[1]; let a = h[2] * smooth(0.0, 1.0, o[INNER]); let (p, v) = (turned(from, h[0], -h[1], a), turned(d, 0.0, 0.0, a)); hit(INNER, p, v, [17.95, -0.325, 1.45], [18.09, 0.325, 3.22]); }
            if car == 1 { let t = SLIDE * smooth(0.0, 1.0, o[TOILET]); hit(TOILET, from, d, [4.93 - t, -0.17, 0.62], [5.83 - t.min(0.72), -0.08, 2.73]); }
        }
        best
    }
}
fn smooth(a: f32, b: f32, x: f32) -> f32 { let t = ((x - a) / (b - a)).clamp(0.0, 1.0); t * t * (3.0 - 2.0 * t) }
/// a place as it is to a door that has turned by `a` about (x, y), from the side to ahead or from ahead to the middle
fn turned(p: V3, x: f32, y: f32, a: f32) -> V3 { let (s, c) = a.sin_cos(); let q = [p[0] - x, p[1] - y]; [q[0] * c - q[1] * s + x, q[0] * s + q[1] * c + y, p[2]] }
fn through(a: V3, d: V3, lo: V3, hi: V3) -> Option<f32> {
    let (mut t0, mut t1) = (0.02f32, 1e9f32);
    for k in 0..3 { let i = 1.0 / if d[k].abs() < 1e-7 { 1e-7 } else { d[k] }; let (x, y) = ((lo[k] - a[k]) * i, (hi[k] - a[k]) * i); t0 = t0.max(x.min(y)); t1 = t1.min(x.max(y)); }
    if t0 <= t1 { Some(t0) } else { None }
}

#[cfg(test)]
mod tests {
    use super::*;
    /// a look straight at each door from where one stands finds it, shut and open; from the wrong side it does not
    #[test]
    fn picked() {
        let mut d = Doors::default(); let see = |d: &Doors, car: usize, a: V3, b: V3| d.pick(car, a, [b[0] - a[0], b[1] - a[1], b[2] - a[2]], 5.0).map(|b| b.0);
        assert_eq!(see(&d, 0, [9.2, 3.5, 2.0], [9.2, 1.4, 1.8]), Some(WAY_L)); assert_eq!(see(&d, 0, [9.2, -3.5, 2.0], [9.2, -1.4, 1.8]), Some(WAY_R)); assert_eq!(see(&d, 0, [9.2, 0.2, 2.2], [8.555, 1.33, 1.86]), Some(WAY_L));
        assert_eq!(see(&d, 1, [18.4, 3.5, 2.6], [18.4, 1.4, 2.2]), Some(CAB_L)); assert_eq!(see(&d, 1, [18.9, 0.0, 2.6], [18.4, -1.35, 2.2]), Some(CAB_R)); assert_eq!(see(&d, 1, [16.5, 0.0, 2.6], [18.0, 0.0, 2.4]), Some(INNER)); assert_eq!(see(&d, 1, [18.9, 0.0, 2.6], [18.0, 0.1, 2.4]), Some(INNER));
        assert_eq!(see(&d, 1, [5.4, 0.7, 2.2], [5.4, -0.14, 1.9]), Some(TOILET)); assert_eq!(see(&d, 0, [5.4, 0.7, 2.2], [5.4, -0.14, 1.9]), Some(WAY_R).filter(|_| false)); assert_eq!(see(&d, 0, [14.0, 3.5, 2.0], [14.0, 1.4, 2.0]), None);
        d.open = [[1.0; N]; 2];
        assert_eq!(see(&d, 1, [18.9, 0.5, 2.6], [18.40, -0.30, 2.4]), Some(INNER)); assert_eq!(see(&d, 1, [18.9, 0.0, 2.6], [18.17, 1.12, 2.2]), Some(CAB_L)); assert_eq!(see(&d, 1, [16.5, 0.05, 2.6], [18.0, 0.05, 2.4]), None);
    }
    /// each doorway opens by its own button once released, not before; the cab's not while it runs
    #[test]
    fn pressed() {
        let mut d = Doors::default(); let mut e = 0; assert_eq!(d.press(0, WAY_L, [0, 0], 0, 0.0, &mut e), LOCKED); assert_eq!(d.press(0, WAY_L, [1, 0], 0, 0.0, &mut e), OPENS); assert_eq!(d.press(1, WAY_L, [1, 0], 0, 0.0, &mut e), LOCKED); assert_eq!(d.press(1, WAY_R, [1, 0], 0, 0.0, &mut e), OPENS);
        assert_eq!(d.press(0, CAB_L, [0; 2], 0, 9.0, &mut e), LOCKED); assert_eq!(d.press(0, TOILET, [0; 2], 0, 0.0, &mut e), NOTHING); assert_eq!(d.press(1, TOILET, [0; 2], 0, 9.0, &mut e), OPENS);
        for _ in 0..400 { d.step(1.0 / 120.0, [1, 0], false, 0, false, &mut e); } assert!(d.open[0][WAY_L] == 1.0 && d.open[1][WAY_R] == 1.0 && d.open[0][WAY_R] == 0.0 && d.widest(0, 0) == 1.0 && d.widest(1, 0) == 0.0 && d.out[OUT + TOILET] == 1.0 && d.out[N] == 1.0);
    }
}
