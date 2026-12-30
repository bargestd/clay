//! The driver's hands and eye (Kobina, 29 Dec 2026: "I'm yet to be able to drive the train and somethings are in ts instead of rust"; it was src/rail/cab.ts).
//! What a key or the mouse does to the desk's controls, what is under the pointer, and the view from the seat. The page hands over the browser's events and
//! puts the camera where this says. The keys drive from outside the train as well as from the seat; the mouse works the desk only in the seat.
//! A held W goes from brake to power in one press: it rests at off for a moment on the way, so letting go there leaves the train rolling.
//! Cost: a step is a few dozen operations and one pick on the desk; nothing allocated but the words, and those only when something was touched.
use crate::desk::{Desk, EYE};
use crate::drive::{ctl::*, help, Drive, RANGE};
use crate::solid::{unit, V3};

/// the keys, by the browser's names; a key is spoken of by its place here
pub const KEYS: [&str; 25] = ["KeyW", "KeyS", "KeyA", "KeyD", "KeyR", "KeyH", "KeyB", "Minus", "Equal", "Backspace", "KeyC", "KeyT", "KeyE", "KeyG", "KeyQ", "KeyX", "Digit1", "Digit2", "Digit3", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "KeyI", "KeyN"];
const W: u32 = 0; const S: u32 = 1; const A: u32 = 2; const D: u32 = 3;
/// the arrows (Kobina, 29 Dec 2026: "i want to be able to use arrow keys. it's easier"): up and down are W and S; left and right turn the head.
/// Stood, a new press of down sets it going backwards, and then down goes and up stops, till up is pressed standing: as a car's do in a game. W and S are
/// always the lever itself, whichever way the direction is set
const UP: u32 = 19; const DOWN: u32 = 20; const LEFT: u32 = 21; const RIGHT: u32 = 22;
/// what is held down while its key is
const HELD: [(usize, usize); 7] = [(12, HORN_HI), (13, HORN_LO), (14, VIGIL), (15, SAND), (16, DOOR_L), (17, DOOR_SHUT), (18, DOOR_R)];
/// what the page has to do for a key
pub mod does { pub const NOTHING: u32 = 0; pub const TAKEN: u32 = 1; pub const SEAT: u32 = 2; pub const ENDS: u32 = 3; pub const RERAIL: u32 = 4; }
/// how fast a held key moves the power lever (of its half, a second): off the side it is on, then on to the other; the rest at off (s)
const OFF: f32 = 2.4; const ON: f32 = 0.85; const REST: f32 = 0.3;

pub struct Hands {
    pub seated: bool, /** the control under the pointer, the one held (-1: none) */ pub under: i32, pub held: i32,
    pub yaw: f32, pub pitch: f32, pub fov: f32, lean: f32, rest: f32, /** the arrows drive backwards */ back: bool, look: bool, keys: u32, last: f32, point: [f32; 2],
    /** the car's place (three's matrix), written by the page */ pub car: [f32; 16], /** the eye's (three's matrix), then its field of view */ pub view: [f32; 17],
    /** the control last touched, till it is told (-1: none) */ pub said: i32,
}
impl Default for Hands { fn default() -> Self { Hands { seated: false, under: -1, held: -1, yaw: 0.0, pitch: -0.30, fov: 62.0, lean: 0.0, rest: 0.0, back: false, look: false, keys: 0, last: 0.0, point: [9.0; 2], car: [0.0; 16], view: [0.0; 17], said: -1 } } }

fn flips(c: usize) -> f32 { if c == VALVE || c == BLIND { -1.0 } else { 1.0 } }

impl Hands {
    pub fn sit(&mut self, on: bool) { self.seated = on; self.under = -1; self.held = -1; self.look = false; self.point = [9.0; 2]; if on { self.yaw = 0.0; self.pitch = -0.30; self.fov = 62.0; } }
    /// a control put somewhere, a switch to its nearest step
    pub fn put(&mut self, d: &mut Drive, c: usize, v: f32) { let r = RANGE[c]; d.c[c] = if r[2] > 0.0 { (v / r[2]).round() * r[2] } else { v }.clamp(r[0], r[1]); self.said = c as i32; }
    fn step_by(&mut self, d: &mut Drive, c: usize, by: f32, round: bool) { let v = d.c[c] + by; self.put(d, c, if round && v > RANGE[c][1] { RANGE[c][0] } else { v }); }

    pub fn key(&mut self, d: &mut Drive, k: u32, down: bool) -> u32 {
        if k as usize >= KEYS.len() { return does::NOTHING; }
        if !down { self.keys &= !(1 << k); if let Some(h) = HELD.iter().find(|h| h.0 == k as usize) { d.c[h.1] = 0.0; } return does::TAKEN; }
        self.keys |= 1 << k; self.rest = 0.0;
        if let Some(h) = HELD.iter().find(|h| h.0 == k as usize) { d.c[h.1] = 1.0; self.said = h.1 as i32; return does::TAKEN; }
        // (a hand on a lever takes over from the automatic driver)
        if k <= D || k == UP || k == DOWN { d.help &= !help::DRIVER; }
        match KEYS[k as usize] {
            "KeyI" => { self.said = if d.ignition() { START } else { STOP } as i32; } "KeyN" => if d.off != 0 { return does::RERAIL; },
            "KeyC" => return does::SEAT, "KeyT" => return does::ENDS,
            // (forward or back, never left at none; not while it rolls)
            "KeyR" => if d.v.abs() < 0.05 { let r = d.c[REVERSER]; self.put(d, REVERSER, if r > 0.5 { -1.0 } else { 1.0 }); self.back = d.c[REVERSER] < 0.0; } else { self.said = REVERSER as i32; },
            "ArrowUp" if self.back && d.v.abs() < 0.05 => { self.back = false; self.put(d, REVERSER, 1.0); }
            "ArrowDown" if !self.back && d.v.abs() < 0.05 => { self.back = true; self.put(d, REVERSER, -1.0); }
            "KeyH" => self.step_by(d, HEAD, 1.0, true), "Minus" => self.step_by(d, HOLD, -5.0, false), "Equal" => self.step_by(d, HOLD, 5.0, false),
            "KeyB" => { let b = d.c[BLIND]; self.put(d, BLIND, if b > 0.95 { 0.0 } else if b > 0.45 { 1.0 } else { 0.5 }); }
            "Backspace" => { let e = d.c[EMERGENCY]; self.put(d, EMERGENCY, 1.0 - e); }
            _ => {}
        }
        does::TAKEN
    }
    /// every key and button let go (the page lost the keyboard)
    pub fn blur(&mut self, d: &mut Drive) { for (k, c) in HELD { if self.keys & 1 << k != 0 { d.c[c] = 0.0; } } self.keys = 0; self.up(d); }

    /// the pointer at a place in the view (-1 to 1 each way), `py` its height on the page (px)
    pub fn down(&mut self, d: &mut Drive, desk: &Desk, x: f32, y: f32, py: f32) {
        if !self.seated { return; } self.point = [x, y]; self.last = py; self.under = self.pick(desk); self.held = self.under;
        if self.held < 0 { self.look = true; return; }
        let c = self.held as usize; let [lo, hi, step] = RANGE[c]; self.said = c as i32;
        if step < 0.0 { d.c[c] = 1.0; } else if step > 0.0 && c != HOLD && c != REVERSER { let v = d.c[c]; self.put(d, c, if v >= hi { lo } else { v + step }); }
    }
    /// moved: `dx`, `dy` px since the last, the view `high` px high
    #[allow(clippy::too_many_arguments)]
    pub fn moved(&mut self, d: &mut Drive, x: f32, y: f32, py: f32, dx: f32, dy: f32, high: f32) {
        if !self.seated { return; } self.point = [x, y];
        if self.look { let k = self.fov.to_radians() / high.max(1.0); self.yaw = (self.yaw + dx * k).clamp(-2.6, 2.6); self.pitch = (self.pitch + dy * k).clamp(-1.25, 0.9); return; }
        if self.held < 0 { return; }
        let c = self.held as usize; let [lo, hi, step] = RANGE[c]; let up = self.last - py;
        if step == 0.0 { self.last = py; if c == POWER { d.help &= !help::DRIVER; } let v = d.c[c]; self.put(d, c, v + flips(c) * up * (hi - lo) / 300.0); }
        else if (c == HOLD || c == REVERSER) && up.abs() > if c == HOLD { 8.0 } else { 26.0 } { self.last = py; let v = d.c[c]; self.put(d, c, v + up.signum() * step); }
    }
    pub fn up(&mut self, d: &mut Drive) {
        let c = self.held; self.held = -1; self.look = false; if c < 0 { return; } let c = c as usize;
        if RANGE[c][2] < 0.0 { d.c[c] = 0.0; } else if c == POWER && d.c[c].abs() < 0.07 { self.put(d, c, 0.0); }
    }
    /// the wheel a notch up (1) or down (-1): the control under the pointer, else the view nearer or wider
    pub fn wheel(&mut self, d: &mut Drive, by: f32) {
        if !self.seated { return; } if self.under < 0 { self.fov = (self.fov * (1.0 - by * 0.05)).clamp(18.0, 80.0); return; }
        let c = self.under as usize; let [lo, hi, step] = RANGE[c]; if step >= 0.0 { let v = d.c[c]; self.put(d, c, v + by * flips(c) * if step > 0.0 { step } else { (hi - lo) * 0.025 }); }
    }

    /// the way the eye is turned in the car (three's axes: the car's own forward is x), as the columns right, up, back
    fn turned(&self) -> [V3; 3] { let (s, c) = (self.yaw - std::f32::consts::FRAC_PI_2).sin_cos(); let (sb, cb) = self.pitch.sin_cos(); [[c, 0.0, -s], [s * sb, cb, c * sb], [s * cb, -sb, c * cb]] }
    fn eye(&self) -> V3 { [EYE[0] - self.lean, EYE[2] - self.lean.abs() * 0.15, -EYE[1]] }
    /// the control a line from the eye through the pointer is on
    pub fn pick(&self, desk: &Desk) -> i32 {
        let [x, y] = self.point; if x.abs() > 1.0 || y.abs() > 1.0 { return -1; }
        let t = (self.fov.to_radians() * 0.5).tan(); let a = self.turned(); let q = [x * t * self.wide(), y * t]; let e = self.eye();
        let v = unit([0, 1, 2].map(|k| a[0][k] * q[0] + a[1][k] * q[1] - a[2][k])); desk.pick([e[0], -e[2], e[1]], [v[0], -v[2], v[1]], &[])
    }
    fn wide(&self) -> f32 { self.view[16].max(0.1) }
    /// the control at a place in the view, for a look at where things are
    pub fn at(&mut self, desk: &Desk, x: f32, y: f32) -> i32 { let was = self.point; self.point = [x, y]; let k = self.pick(desk); self.point = was; k }

    /// a frame on: the levers the keys move, then the eye (`wide`: the view's width over its height; `acc` m/s2, what it leans to)
    pub fn step(&mut self, d: &mut Drive, desk: &Desk, dt: f32, wide: f32, acc: f32) {
        self.view[16] = wide; let on = |k: u32| (self.keys >> k & 1) as f32;
        let (p, v, turn) = ((on(W) - on(S) + (on(UP) - on(DOWN)) * if self.back { -1.0 } else { 1.0 }).clamp(-1.0, 1.0), on(D) - on(A), on(LEFT) - on(RIGHT));
        if self.seated && turn != 0.0 { self.yaw = (self.yaw + turn * dt * 1.3).clamp(-2.6, 2.6); }
        if p != 0.0 { if self.rest > 0.0 { self.rest -= dt; } else {
            let a = d.c[POWER]; let b = a + p * dt * if a * p < 0.0 { OFF } else { ON }; let past = a * b < 0.0 || (a != 0.0 && b.abs() < 0.01); if past { self.rest = REST; } self.put(d, POWER, if past { 0.0 } else { b }); } }
        // (asked to go, it lets the train brake off too)
        if p > 0.0 && d.help & help::READY != 0 && d.c[VALVE] > 0.0 { d.c[VALVE] = (d.c[VALVE] - dt).max(0.0); }
        if v != 0.0 { let to = (d.c[VALVE] + v * dt * 0.6).min(0.88); self.put(d, VALVE, to); }
        if !self.seated { return; }
        self.lean += (acc.clamp(-1.6, 1.6) * 0.022 - self.lean) * (dt * 4.0).min(1.0);
        let (a, e, m) = (self.turned(), self.eye(), &self.car); let turn = |q: V3| [0, 1, 2].map(|k| m[k] * q[0] + m[4 + k] * q[1] + m[8 + k] * q[2]);
        for (k, c) in a.iter().enumerate() { let q = turn(*c); self.view[k * 4..k * 4 + 3].copy_from_slice(&q); self.view[k * 4 + 3] = 0.0; }
        let p = turn(e); for k in 0..3 { self.view[12 + k] = p[k] + m[12 + k]; } self.view[15] = 1.0;
        if self.held >= 0 { self.under = self.held; } else if !self.look { self.under = self.pick(desk); }
    }
    /// how a control stands, in a word
    pub fn word(c: usize, v: f32) -> String {
        let pc = |x: f32| format!("{:.0} %", x * 100.0);
        match c {
            POWER => if v > 0.04 { format!("power {}", pc(v)) } else if v < -0.04 { format!("brake {}", pc(-v)) } else { "off".into() }
            VALVE => if v > 0.93 { "emergency".into() } else if v < 0.05 { "released".into() } else { format!("brake {}", pc((v / 0.85).min(1.0))) }
            REVERSER => ["reverse", "none", "forward"][(v + 1.0).clamp(0.0, 2.0) as usize].into(), HOLD => if v > 0.0 { format!("{v:.0} km/h") } else { "off".into() }
            HEAD => ["off", "low", "high"][v.clamp(0.0, 2.0) as usize].into(), WIPER => ["off", "slow", "fast"][v.clamp(0.0, 2.0) as usize].into(), DIM | BLIND => pc(v),
            _ => if RANGE[c][2] > 0.0 { if v > 0.5 { "on".into() } else { "off".into() } } else { String::new() }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::drive::{out, Line, DT};
    fn stood() -> (Drive, Desk, Hands) { let mut d = Drive::new(); d.line = Line::new(0.0, 10.0, &vec![0.0; 900], &vec![0.0; 900], &vec![120.0; 900], &[4000.0], &[0.0]); d.stand(500.0, 0); d.ready(); d.c[POWER] = -1.0; (d, Desk::make(0, false), Hands::default()) }
    fn go(h: &mut Hands, d: &mut Drive, k: &Desk, s: f32) { for _ in 0..(s * 60.0) as usize { d.step(); d.step(); h.step(d, k, 2.0 * DT, 1.6, d.out[out::ACC]); } }
    /// what failed on 29 Dec 2026: W held, once, and it goes; from outside, from cold, with a door open; S held brings it to a stand
    #[test]
    fn w_goes_s_stops() {
        for how in 0..5 {
            let (mut d, k, mut h) = stood(); h.sit(how == 1); d.help |= help::READY;
            if how == 2 { let (s, l) = (d.s, std::mem::take(&mut d.line)); d = Drive::new(); d.line = l; d.help |= help::READY; d.stand(s, 0); }
            if how == 3 { d.c[DOOR_L] = 1.0; go(&mut h, &mut d, &k, 4.0); d.c[DOOR_L] = 0.0; assert_eq!(d.lock(), 5); }
            if how == 4 { d.c[EMERGENCY] = 1.0; d.c[VALVE] = 0.5; go(&mut h, &mut d, &k, 3.0); assert_eq!(d.lock(), 4); }
            let (go_on, stop) = if how % 2 == 0 { (W, S) } else { (UP, DOWN) }; assert_eq!(h.key(&mut d, go_on, true), does::TAKEN); let mut t = 0.0; while d.out[out::KMH] < 10.0 && t < 90.0 { go(&mut h, &mut d, &k, 0.5); t += 0.5; } println!("way {how}: 10 km/h after {t} s, lock {}", d.lock()); assert!(t < [9.0, 9.0, 45.0, 25.0, 25.0][how], "way {how}: {t} s, lock {}", d.lock());
            h.key(&mut d, go_on, false); h.key(&mut d, stop, true); go(&mut h, &mut d, &k, 12.0); assert_eq!(d.v, 0.0);
        }
    }
    /// "only that I can't reverse" (Kobina, 29 Dec 2026): from the end of the line, by R and by the down arrow
    #[test]
    fn goes_back() {
        let (mut d, k, mut h) = stood(); d.help |= help::READY; d.stand(d.line.end()[1] as f64, 0); go(&mut h, &mut d, &k, 1.0); let s = d.s; h.key(&mut d, 4, true); h.key(&mut d, 4, false); h.key(&mut d, W, true); go(&mut h, &mut d, &k, 12.0); h.key(&mut d, W, false);
        println!("by R: {:.1} m, {:.1} km/h, direction {}, lock {}, lever {}", d.s - s, d.out[out::KMH], d.c[REVERSER], d.lock(), d.c[POWER]); assert!(d.s < s - 10.0);
        // by the arrows alone: up stops it, up again goes forward; down stops it (held on, it stays stopped), down again goes back
        h.key(&mut d, UP, true); go(&mut h, &mut d, &k, 14.0); assert!(d.v == 0.0 && d.c[REVERSER] < 0.0); h.key(&mut d, UP, false); let s = d.s;
        h.key(&mut d, UP, true); go(&mut h, &mut d, &k, 6.0); h.key(&mut d, UP, false); assert!(d.s > s + 2.0, "{}", d.s - s);
        h.key(&mut d, DOWN, true); go(&mut h, &mut d, &k, 14.0); h.key(&mut d, DOWN, false); assert!(d.v == 0.0 && d.c[REVERSER] > 0.0); let s = d.s;
        h.key(&mut d, DOWN, true); go(&mut h, &mut d, &k, 9.0); assert!(d.s < s - 5.0, "{}", d.s - s);
    }
    /// let go at off it rolls; the desk's own locks still hold without the help
    #[test]
    fn rests_at_off() {
        let (mut d, k, mut h) = stood(); h.key(&mut d, W, true); let mut t = 0; while d.c[POWER] < 0.0 && t < 200 { go(&mut h, &mut d, &k, 0.02); t += 1; } h.key(&mut d, W, false); go(&mut h, &mut d, &k, 1.0); assert_eq!(d.c[POWER], 0.0);
        d.c[PARK_ON] = 1.0; go(&mut h, &mut d, &k, 0.2); d.c[PARK_ON] = 0.0; h.key(&mut d, W, true); go(&mut h, &mut d, &k, 15.0); assert!(d.v == 0.0 && d.lock() == 6);
    }
    /// the eye looks along the car, and the pointer in the middle of a control finds it
    #[test]
    fn looks_ahead() {
        let (mut d, k, mut h) = stood(); h.car = [1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 5.0, 6.0, 7.0, 1.0]; h.sit(true); h.pitch = 0.0; go(&mut h, &mut d, &k, 0.1);
        assert!((h.view[8] + 1.0).abs() < 1e-5 && (h.view[12] - 5.0 - EYE[0]).abs() < 1e-4, "{:?}", h.view); h.pitch = -0.5; h.yaw = 0.0; let mut seen = 0; for i in 0..40 { for j in 0..24 { if h.at(&k, i as f32 / 20.0 - 1.0, j as f32 / 12.0 - 1.0) >= 0 { seen += 1; } } } assert!(seen > 20, "{seen}");
    }
}
