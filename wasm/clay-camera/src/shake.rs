//! The shake: one number from 0 to 1 says how badly (each knock adds to it or lifts it, and it runs out by itself), its square is how far the
//! view is turned, along three smooth noises. So a small knock is hardly seen, a big one is, and neither ever jumps: a view thrown about by chance from
//! one frame to the next reads as a fault of the picture, and differs with the frame rate. Only turned, never moved: a camera against a
//! wall does not go through it. The pad's two motors go by the same number.
use wasm_bindgen::prelude::*;

/// the most the view is turned (rad): round, up and down, over
const MOST: [f32; 3] = [0.028, 0.036, 0.026];
/// how fast the noises run (swings a second), and how fast the shake runs out (a second)
const FAST: f32 = 11.0;
const OUT: f32 = 1.35;
/// past a second of it, as one that is held (an area's): slower, a rumble and not a blow
const SLOW: f32 = 7.0;

#[wasm_bindgen]
#[derive(Default)]
pub struct Shake {
    /// of the blows, and what is held
    level: f32,
    held: f32,
    hold_to: f32,
    t: f32,
    out: [f32; 5],
}

/// (0 at 0: a shake starts from where the view is, and not with a jump)
fn hash(n: i32, k: u32) -> f32 {
    if n == 0 {
        return 0.0;
    }
    let mut x = (n as u32).wrapping_mul(0x9e37_79b1) ^ k.wrapping_mul(0x85eb_ca77);
    x ^= x >> 15;
    x = x.wrapping_mul(0x2c1b_3c6d);
    x ^= x >> 12;
    x = x.wrapping_mul(0x297a_2d39);
    x ^= x >> 15;
    x as f32 / u32::MAX as f32 * 2.0 - 1.0
}
/// a smooth noise, -1 to 1, a value a whole number
fn noise(t: f32, k: u32) -> f32 {
    let i = t.floor();
    let f = t - i;
    let s = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    let (a, b) = (hash(i as i32, k), hash(i as i32 + 1, k));
    a + (b - a) * s
}

#[wasm_bindgen]
impl Shake {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Shake {
        Shake::default()
    }
    /// a blow on top of what shakes already (0 .. 1)
    pub fn add(&mut self, s: f32) {
        self.level = (self.level + s.max(0.0)).min(1.0);
    }
    /// a blow as hard as this, where it does not shake harder already: the same one told of again adds nothing
    pub fn least(&mut self, s: f32) {
        self.level = self.level.max(s.min(1.0));
    }
    /// a blow so far off (m): whole beside it, a quarter at `reach`, and nothing to speak of at three times that
    pub fn near(&mut self, s: f32, far: f32, reach: f32) {
        let k = far / reach.max(0.1);
        self.add(s / (1.0 + 3.0 * k * k));
    }
    /// shaken all the while (0 .. 1), until it is told 0
    pub fn hold(&mut self, s: f32) {
        self.hold_to = s.clamp(0.0, 1.0);
    }
    /// still at once: the view was put somewhere else
    pub fn still(&mut self) {
        self.level = 0.0;
        self.held = 0.0;
    }
    /// `dt` s later; false: nothing shakes, and there is nothing to read
    pub fn step(&mut self, dt: f32) -> bool {
        self.level = (self.level - OUT * dt * (0.35 + self.level)).max(0.0);
        self.held += (self.hold_to - self.held) * (dt * 3.0).min(1.0);
        if self.hold_to == 0.0 && self.held < 0.004 {
            self.held = 0.0;
        }
        if self.level <= 0.0 && self.held <= 0.0 {
            // (the next starts from the noises' beginning: their numbers stay small however long the game runs)
            self.t = 0.0;
            self.out = [0.0; 5];
            return false;
        }
        let (a, h) = (self.level * self.level, self.held * self.held * 0.5);
        self.t = (self.t + dt * if a > h { FAST } else { SLOW }) % 4096.0;
        for (k, most) in MOST.iter().enumerate() {
            // (a second, quicker one in it: one alone sways like a boat)
            let n = noise(self.t, k as u32) * 0.75 + noise(self.t * 1.9, k as u32 + 7) * 0.35;
            self.out[k] = n * most * (a + h).min(1.0);
        }
        self.out[3] = (self.level * 1.1).min(1.0) * self.level;
        self.out[4] = (self.level * 0.8 + self.held * 0.6).min(1.0);
        true
    }
    /// round, up and down, over (rad); then the pad's strong motor and its weak one (0 .. 1)
    pub fn out(&self) -> *const f32 {
        self.out.as_ptr()
    }
    pub fn level(&self) -> f32 {
        self.level.max(self.held)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn run(s: &mut Shake, secs: f32, fps: f32) -> (f32, f32) {
        let (mut most, mut jump, mut was) = (0.0f32, 0.0f32, [0.0f32; 5]);
        for _ in 0..(secs * fps) as usize {
            s.step(1.0 / fps);
            for k in 0..3 {
                most = most.max(s.out[k].abs());
                jump = jump.max((s.out[k] - was[k]).abs());
            }
            was = s.out;
        }
        (most, jump)
    }
    #[test]
    fn a_blow_is_seen_and_ends() {
        let mut s = Shake::new();
        assert!(!s.step(0.01));
        s.add(1.0);
        let (most, _) = run(&mut s, 0.5, 120.0);
        assert!(most > 0.008 && most < 0.03, "{most}");
        run(&mut s, 1.5, 120.0);
        assert!(!s.step(0.01) && s.out == [0.0; 5], "over in two seconds");
    }
    #[test]
    fn a_small_one_is_far_less() {
        let (mut a, mut b) = (Shake::new(), Shake::new());
        a.add(1.0);
        b.add(0.3);
        assert!(run(&mut b, 0.3, 120.0).0 < run(&mut a, 0.3, 120.0).0 * 0.2);
    }
    #[test]
    fn it_never_jumps_at_either_rate() {
        for fps in [60.0, 120.0] {
            let mut s = Shake::new();
            s.add(1.0);
            let (most, jump) = run(&mut s, 1.0, fps);
            // (a swing takes some frames even at 60)
            assert!(jump < most * if fps > 100.0 { 0.45 } else { 0.8 }, "{fps}: {jump} of {most}");
        }
    }
    #[test]
    fn far_off_is_less_and_told_twice_is_once() {
        let mut s = Shake::new();
        s.near(1.0, 20.0, 20.0);
        assert!((s.level - 0.25).abs() < 1e-5);
        s.least(0.5);
        s.least(0.5);
        assert_eq!(s.level, 0.5);
    }
    #[test]
    fn held_until_it_is_let_go() {
        let mut s = Shake::new();
        s.hold(0.6);
        run(&mut s, 5.0, 60.0);
        assert!(s.step(0.016) && s.out[4] > 0.2 && s.out[3] == 0.0, "the weak motor alone");
        s.hold(0.0);
        run(&mut s, 3.0, 60.0);
        assert!(!s.step(0.016));
    }
}
