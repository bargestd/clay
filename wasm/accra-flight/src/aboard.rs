//! On foot in the jet and round it: where a body fits, how far its head must stay from the curved wall, where it ducks, which seat or door is at hand. In the model's own axes (x to its left, aft of the nose,
//! up), so it holds wherever the jet stands and while it flies. Kobina, 1 Jan 2027: "walking to the edge of the plane, you almost fall out": a body was a point, and the wall leans in over it.
//! What it is held against is the real cabin: wasm/accra-airport/tests/aboard.rs goes to every place one can reach and measures how near the eye comes to anything.
use std::f32::consts::PI;
pub const FLOOR: f32 = 2.32; const EYE: f32 = 1.60; const DOOR: f32 = 4.786;
/// at hand: nothing, the captain's seat, the first officer's, the door
pub const NONE: f32 = 0.0; pub const LEFT: f32 = 1.0; pub const RIGHT: f32 = 2.0; pub const LEVER: f32 = 3.0;
/// x, aft, floor, yaw (0 looks aft, pi to the nose), pitch, the eye over the floor, what is at hand
#[derive(Clone)]
pub struct Aboard { pub o: [f32; 7], pub door: bool }
impl Default for Aboard { fn default() -> Self { Aboard { o: [0.0, 9.0, FLOOR, 0.0, 0.0, EYE, 0.0], door: true } } }
fn ease(a: f32, b: f32, v: f32) -> f32 { let t = ((v - a) / (b - a)).clamp(0.0, 1.0); t * t * (3.0 - 2.0 * t) }
/// half the lining's width at a height (wasm/accra-airport plane/mod.rs `lining`)
fn lining(z: f32) -> f32 { let t = (z - 2.84) / 1.42; 1.272 * (1.0 - t * t).max(0.0).sqrt() }
/// how high the eye is over the floor there: it stoops on the flight deck, under the panel overhead, in the door, and under a wing
pub fn eye(x: f32, aft: f32, up: f32) -> f32 {
    if x > 0.0 && (aft - DOOR).abs() < 0.6 && up > 1.0 { return EYE - 0.15 * ease(0.30, 0.56, x) * (1.0 - ease(1.45, 1.95, x)); }
    if up > 1.5 { return EYE - 0.24 * (1.0 - ease(3.30, 3.85, aft)) - 0.11 * (1.0 - ease(2.80, 3.15, aft)); }
    let r = x.abs(); let (front, back) = (13.2 + 0.58 * r, 23.2 + 0.05 * r); EYE - 0.42 * ease(front - 0.8, front, aft) * (1.0 - ease(back, back + 0.8, aft)) * (1.0 - ease(12.0, 12.8, r))
}
impl Aboard {
    /// the floor under a place, from one that is as high as `up`; none: a body does not fit
    pub fn floor(&self, x: f32, aft: f32, up: f32) -> Option<f32> {
        let gap = (aft - DOOR).abs();
        // the stairs let down from the door
        if self.door && x > 1.28 && x < 3.05 && gap < 0.34 { let t = ((x - 1.28) / 1.65).clamp(0.0, 1.0); return (up > 0.35 || x > 2.6).then_some(FLOOR * (1.0 - t)); }
        if up > 1.5 {
            if self.door && x > 0.0 && x <= 1.28 && gap < 0.28 { return Some(FLOOR); }
            let half = if aft < 2.74 { 0.0 } else if aft < 3.16 { /* between the two seats, up to the pedestal */ 0.045 } else if aft < 3.42 { 0.16 } else if aft < 4.40 { 0.11 } else if aft < 5.16 { lining(FLOOR + EYE + 0.06) - 0.22 } else if aft < 24.70 { 0.15 } else { 0.0 };
            return (half > 0.0 && x.abs() <= half).then_some(FLOOR);
        }
        // the ground: not under the body, nor into the wheels and the flaps' fairings
        let r = x.abs(); let body = aft > -0.6 && aft < 30.6 && r < 1.75; let gear = aft > 14.6 && aft < 22.2 && r < 4.6; let foot = self.door && x < 3.2 && x > 0.0 && gap < 0.62;
        (!body && !gear && !(foot && gap > 0.34)).then_some(0.0)
    }
    pub fn put(&mut self, x: f32, aft: f32, up: f32, yaw: f32, pitch: f32) { self.o = [x, aft, up, yaw, pitch, eye(x, aft, up), 0.0]; self.hand(); }
    pub fn turn(&mut self, yaw: f32, pitch: f32) { self.o[3] = (self.o[3] + yaw).rem_euclid(2.0 * PI); self.o[4] = (self.o[4] + pitch).clamp(-1.45, 1.45); self.hand(); }
    /// a step to one's right and ahead (m), slid along what it meets
    pub fn stride(&mut self, right: f32, ahead: f32) {
        let n = (right.hypot(ahead) / 0.03).ceil().clamp(1.0, 40.0); let (s, c) = self.o[3].sin_cos(); let (dx, da) = ((s * ahead + c * right) / n, (c * ahead - s * right) / n);
        for _ in 0..n as usize { let [x, a, up, ..] = self.o;
            // (out of a seat, or from where nobody can stand: to the aisle first)
            if up > 1.5 && self.floor(x, a, up).is_none() { self.o[0] -= x.signum() * 0.03f32.min(x.abs()); if x.abs() < 0.04 { self.o[1] = a.clamp(2.75, 24.6); } self.o[2] = FLOOR; continue; }
            // (straight on; else along one wall or the other; else a little aside, to find a narrow way)
            let (most, aside) = (0.25 * dx.hypot(da), if up > 1.5 && x.abs() > 0.02 && self.floor(0.0, a + da, up).is_some() { -x.signum() * da.abs().min(x.abs()) } else { 0.0 });
            for (ex, ea) in [(dx, da), (dx, 0.0), (0.0, da), (aside, 0.0)] { if ex.hypot(ea) < most { continue; } if let Some(f) = self.floor(x + ex, a + ea, up) { if f - up < 0.4 && (up - f < 0.4) { self.o[0] = x + ex; self.o[1] = a + ea; self.o[2] = f; break; } } } }
        let [x, a, up, ..] = self.o; self.o[5] = eye(x, a, up); self.hand();
    }
    fn hand(&mut self) { let [x, a, up, yaw, ..] = self.o; self.o[6] = if up < 1.5 { NONE } else if a < 3.60 { if x * 2.0 + yaw.sin() > -0.3 { LEFT } else { RIGHT } } else if x > 0.25 && (a - DOOR).abs() < 0.45 && yaw.sin() > 0.3 { LEVER } else { NONE }; }
    /// out of a seat: stood behind it, looking the way one looked
    pub fn rise(&mut self, left: bool, look: [f32; 2]) { self.put(if left { 0.12 } else { -0.12 }, 3.20, FLOOR, PI + look[0], look[1]); }
}
