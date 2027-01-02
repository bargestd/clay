//! The shake, of as many kinds as the game's maker has made. Of each kind one number from 0 to 1 says how badly (each knock adds to it or lifts it,
//! and it runs out by itself), its square is how far the view is turned, along three smooth noises. So a small knock is hardly seen, a big one
//! is, and neither ever jumps: a view thrown about by chance from one frame to the next reads as a fault of the picture, and differs with the
//! frame rate. Only turned, never moved: a camera against a wall does not go through it. The pad's two motors go by the same number. Kinds that
//! shake at once are added up.
use wasm_bindgen::prelude::*;

/// numbers a kind: the most the view is turned (rad: round, up and down, over), how fast it swings (a second), how fast while it is held, how
/// long the hardest lasts (s), how much of the pad's strong motor and of its weak one (1: as the plain kind)
pub const KIND: usize = 8;
/// what a knock is that names no kind, and what a new kind starts as
const PLAIN: [f32; KIND] = [0.028, 0.036, 0.026, 11.0, 7.0, 1.0, 1.0, 1.0];
/// kinds at once: a bound for one that is told too many
const MOST: usize = 256;

#[derive(Clone)]
struct One {
    k: [f32; KIND],
    /// of the blows, and what is held
    level: f32,
    held: f32,
    hold_to: f32,
    t: f32,
}
impl One {
    fn new(k: [f32; KIND]) -> One {
        One { k, level: 0.0, held: 0.0, hold_to: 0.0, t: 0.0 }
    }
}

#[wasm_bindgen]
pub struct Shake {
    /// (the first is the plain one)
    all: Vec<One>,
    out: [f32; 5],
}
impl Default for Shake {
    fn default() -> Shake {
        Shake { all: vec![One::new(PLAIN)], out: [0.0; 5] }
    }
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
    /// the kinds there are, `KIND` numbers each, from number 1 on (0 is the plain one). What shakes now goes on where its kind is still there
    pub fn kinds(&mut self, v: &[f32]) {
        let n = (v.len() / KIND).min(MOST);
        self.all.truncate(n + 1);
        for (i, c) in v.chunks_exact(KIND).take(n).enumerate() {
            let mut k = PLAIN;
            for (a, b) in k.iter_mut().zip(c) {
                if b.is_finite() {
                    *a = b.max(0.0);
                }
            }
            k[5] = k[5].max(0.05);
            match self.all.get_mut(i + 1) {
                Some(o) => o.k = k,
                None => self.all.push(One::new(k)),
            }
        }
    }
    /// (a kind that is not there shakes as the plain one)
    fn of(&mut self, kind: usize) -> &mut One {
        let i = if kind < self.all.len() { kind } else { 0 };
        &mut self.all[i]
    }
    /// a blow on top of what shakes already (0 .. 1)
    pub fn add(&mut self, kind: usize, s: f32) {
        let o = self.of(kind);
        o.level = (o.level + s.max(0.0)).min(1.0);
    }
    /// a blow as hard as this, where it does not shake harder already: the same one told of again adds nothing
    pub fn least(&mut self, kind: usize, s: f32) {
        let o = self.of(kind);
        o.level = o.level.max(s.min(1.0));
    }
    /// a blow so far off (m): whole beside it, a quarter at `reach`, and nothing to speak of at three times that
    pub fn near(&mut self, kind: usize, s: f32, far: f32, reach: f32) {
        let k = far / reach.max(0.1);
        self.add(kind, s / (1.0 + 3.0 * k * k));
    }
    /// shaken all the while (0 .. 1), until it is told 0
    pub fn hold(&mut self, kind: usize, s: f32) {
        self.of(kind).hold_to = s.clamp(0.0, 1.0);
    }
    /// still at once: the view was put somewhere else
    pub fn still(&mut self) {
        for o in &mut self.all {
            o.level = 0.0;
            o.held = 0.0;
        }
    }
    /// `dt` s later; false: nothing shakes, and there is nothing to read
    pub fn step(&mut self, dt: f32) -> bool {
        let (mut any, mut out) = (false, [0.0f32; 5]);
        for o in &mut self.all {
            if o.level <= 0.0 && o.held <= 0.0 && o.hold_to <= 0.0 {
                continue;
            }
            // (1.35 is ln(1.35 / 0.35): the hardest blow is over after just as long as its kind says)
            o.level = (o.level - 1.35 / o.k[5] * dt * (0.35 + o.level)).max(0.0);
            o.held += (o.hold_to - o.held) * (dt * 3.0).min(1.0);
            if o.hold_to == 0.0 && o.held < 0.004 {
                o.held = 0.0;
            }
            if o.level <= 0.0 && o.held <= 0.0 {
                // (the next starts from the noises' beginning: their numbers stay small however long the game runs)
                o.t = 0.0;
                continue;
            }
            any = true;
            let (a, h) = (o.level * o.level, o.held * o.held * 0.5);
            o.t = (o.t + dt * if a > h { o.k[3] } else { o.k[4] }) % 4096.0;
            for k in 0..3 {
                // (a second, quicker one in it: one alone sways like a boat)
                let n = noise(o.t, k as u32) * 0.75 + noise(o.t * 1.9, k as u32 + 7) * 0.35;
                out[k] += n * o.k[k] * (a + h).min(1.0);
            }
            out[3] += (o.level * 1.1).min(1.0) * o.level * o.k[6];
            out[4] += (o.level * 0.8 + o.held * 0.6).min(1.0) * o.k[7];
        }
        out[3] = out[3].min(1.0);
        out[4] = out[4].min(1.0);
        self.out = out;
        any
    }
    /// round, up and down, over (rad); then the pad's strong motor and its weak one (0 .. 1)
    pub fn out(&self) -> *const f32 {
        self.out.as_ptr()
    }
    pub fn level(&self) -> f32 {
        self.all.iter().map(|o| o.level.max(o.held)).fold(0.0, f32::max)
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
        s.add(0, 1.0);
        let (most, _) = run(&mut s, 0.5, 120.0);
        assert!(most > 0.008 && most < 0.03, "{most}");
        run(&mut s, 1.5, 120.0);
        assert!(!s.step(0.01) && s.out == [0.0; 5], "over in two seconds");
    }
    #[test]
    fn a_small_one_is_far_less() {
        let (mut a, mut b) = (Shake::new(), Shake::new());
        a.add(0, 1.0);
        b.add(0, 0.3);
        assert!(run(&mut b, 0.3, 120.0).0 < run(&mut a, 0.3, 120.0).0 * 0.2);
    }
    #[test]
    fn it_never_jumps_at_either_rate() {
        for fps in [60.0, 120.0] {
            let mut s = Shake::new();
            s.add(0, 1.0);
            let (most, jump) = run(&mut s, 1.0, fps);
            // (a swing takes some frames even at 60)
            assert!(jump < most * if fps > 100.0 { 0.45 } else { 0.8 }, "{fps}: {jump} of {most}");
        }
    }
    #[test]
    fn far_off_is_less_and_told_twice_is_once() {
        let mut s = Shake::new();
        s.near(0, 1.0, 20.0, 20.0);
        assert!((s.level() - 0.25).abs() < 1e-5);
        s.least(0, 0.5);
        s.least(0, 0.5);
        assert_eq!(s.level(), 0.5);
    }
    #[test]
    fn held_until_it_is_let_go() {
        let mut s = Shake::new();
        s.hold(0, 0.6);
        run(&mut s, 5.0, 60.0);
        assert!(s.step(0.016) && s.out[4] > 0.2 && s.out[3] == 0.0, "the weak motor alone");
        s.hold(0, 0.0);
        run(&mut s, 3.0, 60.0);
        assert!(!s.step(0.016));
    }
    #[test]
    fn a_kind_is_what_its_numbers_say() {
        let mut s = Shake::new();
        // (a slow, long one that only rolls, and a short one)
        s.kinds(&[0.0, 0.0, 0.1, 3.0, 3.0, 4.0, 0.0, 1.0, 0.02, 0.02, 0.0, 14.0, 9.0, 0.3, 1.0, 1.0]);
        s.add(1, 1.0);
        run(&mut s, 2.0, 120.0);
        assert!(s.out[0] == 0.0 && s.out[1] == 0.0 && s.out[2] != 0.0 && s.out[3] == 0.0, "{:?}", s.out);
        run(&mut s, 2.1, 120.0);
        assert!(!s.step(0.01), "over in its four seconds");
        s.add(2, 1.0);
        run(&mut s, 0.32, 120.0);
        assert!(!s.step(0.01), "and this in a third of one");
        // (taken away while it shakes: still, and one asked for that is not there is the plain one)
        s.add(2, 1.0);
        s.kinds(&[]);
        assert!(!s.step(0.01));
        s.add(9, 0.5);
        assert!(s.step(0.01));
    }
}
